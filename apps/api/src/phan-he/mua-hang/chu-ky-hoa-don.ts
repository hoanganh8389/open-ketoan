// @bizcity-layer D modules/mua-hang
// [2026-12-04 07:30 PM Nguyễn Văn Thủy] MH22 — kiểm chữ ký số trong XML hoá đơn điện tử (TT78): người bán (DSCKS/NBan) và cơ quan thuế (DSCKS/CQT) (đóng góp)
/**
 * KIỂM CHỮ KÝ SỐ HOÁ ĐƠN ĐIỆN TỬ (XMLDSig, chứng thư X.509 trong KeyInfo):
 *   1. Toàn vẹn   tính lại mã băm phần được ký (C14N đúng chuẩn qua xml-crypto) + kiểm chữ ký RSA/ECDSA trên SignedInfo
 *                 → khớp = nội dung không bị sửa từ lúc ký
 *   2. Phạm vi    chữ ký người bán phải phủ phần dữ liệu hoá đơn (DLHDon) — ký một phần nhỏ không được coi là hợp lệ
 *   3. Chứng thư  ai ký (CN), MST / CCCD trong chứng thư, tổ chức cấp, hiệu lực; còn hạn tại thời điểm ký (SigningTime)
 *                 chứng thư người bán phải mang MST người bán (bỏ qua đuôi chi nhánh khi so)
 * KHÔNG kiểm (ghi rõ "chưa kiểm" ở kết quả): chuỗi tin cậy tới CA gốc quốc gia và tình trạng thu hồi (CRL/OCSP) — cần mạng
 * tới nhà cung cấp chữ ký số. Không bao giờ báo "hợp lệ" khi chưa kiểm được phần mật mã.
 */
import { X509Certificate, createHash, constants as cryptoConst, publicDecrypt } from 'node:crypto';
import { DOMParser, type Document, type Element } from '@xmldom/xmldom';
import { SignedXml } from 'xml-crypto';

export interface ChuKySo {
  /** Mật mã đúng: mã băm + chữ ký khớp. */
  toanVen: boolean;
  /** Chữ ký phủ phần dữ liệu hoá đơn (DLHDon). */
  phuHoaDon: boolean;
  lyDo?: string;
  /** Loại lỗi khi không đạt: noi_dung = mã băm lệch (nội dung bị sửa sau khi ký); chu_ky_sai = giá trị chữ ký không khớp
   *  khoá trong chứng thư; chua_xac_minh = không kiểm được (thuật toán/định dạng lạ) — không kết luận là sai. */
  loaiLoi?: 'noi_dung' | 'chu_ky_sai' | 'chua_xac_minh';
  nguoiKy: string;
  /** MST (hoặc CCCD/CMND) đọc trong chứng thư. */
  maSo: string | null;
  noiCap: string;
  hieuLucTu: string | null;
  hieuLucDen: string | null;
  thoiDiemKy: string | null;
  /** Chứng thư còn hạn tại thời điểm ký (null = không có thời điểm ký để so). */
  conHanKhiKy: boolean | null;
  /** MST trong chứng thư trùng MST cần so (người bán / không áp với CQT). */
  khopMaSo: boolean | null;
}
export interface KetQuaChuKy {
  /** 2: chấp nhận DigestInfo RSA thiếu tham số NULL (RFC 4055/8017), phân loại lỗi. Kết quả bản cũ được kiểm lại. */
  /** 3: cùng lượt đọc XML bổ sung dòng KKKNT (data.kkknt) cho hoá đơn cũ. */
  phienBan: 3;
  kiemLuc: string;
  nguoiBan: ChuKySo | null;
  cqt: ChuKySo | null;
  /** Lỗi đọc XML / không tìm thấy phần chữ ký. */
  loi?: string;
}

const DSIG = 'http://www.w3.org/2000/09/xmldsig#';
const pem = (b64: string) => `-----BEGIN CERTIFICATE-----\n${b64.replace(/\s+/g, '').match(/.{1,64}/g)!.join('\n')}\n-----END CERTIFICATE-----\n`;
const gocMst = (s: string) => s.replace(/\s/g, '').split('-')[0] ?? '';
const iso = (d: string | undefined | null) => { if (!d) return null; const t = new Date(d); return Number.isNaN(t.getTime()) ? null : t.toISOString(); };

/** Đọc giá trị trong chuỗi subject của chứng thư ("CN=…\nUID=MST:0101…"). */
function docSubject(s: string, khoa: string): string {
  const m = s.split('\n').map((x) => x.trim()).find((x) => x.toUpperCase().startsWith(`${khoa.toUpperCase()}=`));
  return m ? m.slice(khoa.length + 1).trim() : '';
}
/** MST / CCCD trong chứng thư số Việt Nam: UID=MST:…, CMND:…, CCCD:… hoặc OID 0.9.2342.19200300.100.1.1. */
function maSoTrongChungThu(c: X509Certificate): string | null {
  const s = `${c.subject}\n${c.subjectAltName ?? ''}`;
  const m = /(?:MST|MNS|MDN)\s*[:=]?\s*([0-9]{10}(?:-[0-9]{3})?)/i.exec(s) ?? /(?:CCCD|CMND|CMT|HC)\s*[:=]?\s*([0-9]{9,12})/i.exec(s) ?? /\b([0-9]{10}(?:-[0-9]{3})?)\b/.exec(docSubject(c.subject, 'UID'));
  return m ? m[1]! : null;
}

/** Thời điểm ký: SignatureProperty/SigningTime trong Object của chữ ký (định dạng các nhà cung cấp hoá đơn dùng). */
function thoiDiemKy(sig: Element): string | null {
  const els = sig.getElementsByTagName('*');
  for (let i = 0; i < els.length; i++) {
    const e = els[i]!;
    if (e.localName === 'SigningTime' || e.localName === 'SigningTimeUTC') return iso(e.textContent?.trim());
  }
  return null;
}

export const PHIEN_BAN_CHU_KY = 3;

// [2026-12-03 05:40 PM Nguyễn Văn Thủy] MH22 — một số thiết bị ký (token/HSM của nhà cung cấp hoá đơn) mã hoá DigestInfo
// không kèm tham số NULL sau mã thuật toán băm. RFC 4055 §5 / RFC 8017 §9.2 yêu cầu bên kiểm chấp nhận CẢ HAI dạng,
// nhưng OpenSSL (Node) chỉ nhận dạng có NULL → báo sai oan. Kiểm lại bằng giải mã RSA và so mã băm SignedInfo (đóng góp)
const BAM: Record<string, { ten: string; oid: string }> = {
  'http://www.w3.org/2000/09/xmldsig#rsa-sha1': { ten: 'sha1', oid: '06052b0e03021a' },
  'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256': { ten: 'sha256', oid: '0609608648016503040201' },
  'http://www.w3.org/2001/04/xmldsig-more#rsa-sha384': { ten: 'sha384', oid: '0609608648016503040202' },
  'http://www.w3.org/2001/04/xmldsig-more#rsa-sha512': { ten: 'sha512', oid: '0609608648016503040203' },
};
function len(n: number) { return n.toString(16).padStart(2, '0'); }
/** DigestInfo DER: SEQUENCE { SEQUENCE { OID [, NULL] }, OCTET STRING hash } — trả cả hai dạng. */
function digestInfo(oid: string, bam: Buffer): string[] {
  const h = `04${len(bam.length)}${bam.toString('hex')}`;
  return [`${oid}0500`, oid].map((alg) => { const a = `30${len(alg.length / 2)}${alg}`; const b = a + h; return `30${len(b.length / 2)}${b}`; });
}
function kiemRsaDuPhong(sx: SignedXml, doc: Document, sig: Element, pemCert: string): boolean | null {
  const alg = sig.getElementsByTagNameNS(DSIG, 'SignatureMethod')[0]?.getAttribute('Algorithm') ?? '';
  const b = BAM[alg];
  const sv = sig.getElementsByTagNameNS(DSIG, 'SignatureValue')[0]?.textContent?.replace(/\s+/g, '');
  if (!b || !sv) return null;
  if (new X509Certificate(pemCert).publicKey.asymmetricKeyType !== 'rsa') return null; // ECDSA… chưa hỗ trợ đường dự phòng
  let giai: Buffer;
  try { giai = publicDecrypt({ key: pemCert, padding: cryptoConst.RSA_PKCS1_PADDING }, Buffer.from(sv, 'base64')); } catch { return false; } // khoá RSA mà giải không ra khối đệm PKCS#1 → chữ ký sai
  const canon = (sx as unknown as { getCanonSignedInfoXml(d: unknown): string }).getCanonSignedInfoXml(doc);
  const bam = createHash(b.ten).update(canon).digest();
  return digestInfo(b.oid, bam).includes(giai.toString('hex'));
}

function kiemMotChuKy(xml: string, doc: Document, sig: Element, phanDuLieuId: string | null, maSoCanKhop: string | null): ChuKySo {
  const kq: ChuKySo = { toanVen: false, phuHoaDon: false, nguoiKy: '', maSo: null, noiCap: '', hieuLucTu: null, hieuLucDen: null, thoiDiemKy: thoiDiemKy(sig), conHanKhiKy: null, khopMaSo: null };
  // Chứng thư trong KeyInfo.
  const certEl = sig.getElementsByTagNameNS(DSIG, 'X509Certificate')[0];
  const b64 = certEl?.textContent?.trim();
  if (!b64) { kq.lyDo = 'Chữ ký không kèm chứng thư số (X509Certificate)'; return kq; }
  let cert: X509Certificate;
  try { cert = new X509Certificate(pem(b64)); } catch { kq.lyDo = 'Chứng thư số trong chữ ký không đọc được'; return kq; }
  kq.nguoiKy = docSubject(cert.subject, 'CN') || docSubject(cert.subject, 'O');
  kq.noiCap = docSubject(cert.issuer, 'CN') || docSubject(cert.issuer, 'O');
  kq.maSo = maSoTrongChungThu(cert);
  kq.hieuLucTu = iso(cert.validFrom);
  kq.hieuLucDen = iso(cert.validTo);
  if (kq.thoiDiemKy && kq.hieuLucTu && kq.hieuLucDen) kq.conHanKhiKy = kq.thoiDiemKy >= kq.hieuLucTu && kq.thoiDiemKy <= kq.hieuLucDen;
  if (maSoCanKhop) kq.khopMaSo = kq.maSo ? gocMst(kq.maSo) === gocMst(maSoCanKhop) : false;
  // Mật mã: mã băm từng Reference + chữ ký trên SignedInfo, dùng đúng chứng thư trong KeyInfo.
  try {
    const sx = new SignedXml({ publicCert: pem(b64) });
    sx.loadSignature(sig as unknown as Parameters<SignedXml['loadSignature']>[0]);
    try {
      kq.toanVen = sx.checkSignature(xml);
      if (!kq.toanVen) kq.loaiLoi = 'noi_dung'; // mã băm phần được ký lệch (xml-crypto trả false ở bước Reference)
    } catch (e) {
      // Bước Reference đã qua (mã băm khớp), chỉ bước SignatureValue báo sai → kiểm lại theo RFC (DigestInfo hai dạng).
      if (!/signature value .* is incorrect/s.test((e as Error).message)) throw e;
      const ok = kiemRsaDuPhong(sx, doc, sig, pem(b64));
      kq.toanVen = ok === true;
      if (!kq.toanVen) kq.loaiLoi = ok === false ? 'chu_ky_sai' : 'chua_xac_minh';
    }
    const uris = sx.getReferences().map((r) => String(r.uri ?? '').replace(/^#/, ''));
    kq.phuHoaDon = phanDuLieuId ? uris.includes(phanDuLieuId) : uris.some((u) => u === '');
    if (kq.loaiLoi === 'noi_dung') kq.lyDo = 'Nội dung hoá đơn không khớp chữ ký — có thể đã bị sửa sau khi ký';
    else if (kq.loaiLoi === 'chu_ky_sai') kq.lyDo = 'Giá trị chữ ký không khớp chứng thư số kèm theo';
    else if (kq.loaiLoi === 'chua_xac_minh') kq.lyDo = 'Chưa xác minh được chữ ký (thuật toán ký chưa hỗ trợ)';
    else if (!kq.phuHoaDon) kq.lyDo = 'Chữ ký không phủ phần dữ liệu hoá đơn';
  } catch (e) {
    kq.toanVen = false;
    kq.loaiLoi = 'chua_xac_minh';
    kq.lyDo = `Chưa xác minh được chữ ký: ${(e as Error).message.replace(/[A-Za-z0-9+/=]{40,}/g, '…').slice(0, 160)}`;
  }
  return kq;
}

/** Kiểm chữ ký người bán + cơ quan thuế trong một XML hoá đơn. `mstNguoiBan` để so với chứng thư người bán. */
export function kiemChuKyHoaDon(xml: string, mstNguoiBan: string): KetQuaChuKy {
  const kq: KetQuaChuKy = { phienBan: 3, kiemLuc: new Date().toISOString(), nguoiBan: null, cqt: null };
  let doc: Document;
  try { doc = new DOMParser().parseFromString(xml, 'text/xml'); } catch (e) { return { ...kq, loi: `XML không đọc được: ${(e as Error).message.slice(0, 200)}` }; }
  const tat = (ten: string) => { const ra: Element[] = []; const els = doc.getElementsByTagName('*'); for (let i = 0; i < els.length; i++) if (els[i]!.localName === ten) ra.push(els[i]!); return ra; };
  const dl = tat('DLHDon')[0];
  const dlId = dl?.getAttribute('Id') || dl?.getAttribute('ID') || dl?.getAttribute('id') || null;
  const ds = tat('DSCKS')[0];
  if (!ds) return { ...kq, loi: 'XML không có phần chữ ký số (DSCKS)' };
  const chuKyTrong = (ten: string) => { const nhom = Array.from(ds.childNodes).find((n) => (n as Element).localName === ten) as Element | undefined; return nhom ? nhom.getElementsByTagNameNS(DSIG, 'Signature')[0] ?? null : null; };
  const nb = chuKyTrong('NBan');
  const cqt = chuKyTrong('CQT');
  if (nb) kq.nguoiBan = kiemMotChuKy(xml, doc, nb as Element, dlId, mstNguoiBan || null);
  if (cqt) kq.cqt = kiemMotChuKy(xml, doc, cqt as Element, null, null);
  if (kq.cqt) kq.cqt.phuHoaDon = kq.cqt.toanVen; // CQT ký trên hoá đơn đã có chữ ký người bán: phạm vi theo Reference của CQT
  return kq;
}
