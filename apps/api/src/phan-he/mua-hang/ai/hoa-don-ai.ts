// @bizcity-layer D modules/mua-hang
// [2026-12-03 06:30 PM Nguyễn Văn Thủy] MH22 — ĐỌC HOÁ ĐƠN ĐẦU VÀO BẰNG AI (PDF / ảnh NCC gửi qua email, cổng thuế chưa có): dùng chung cấu hình +
// khoá AI ở HT21 (hạn mức tháng, nhật ký ai-nhan-dien), trả đề xuất để người dùng xem lại rồi mới ghi; ghi thì đính tệp gốc + lưu bản AI đọc
// (data.aiScan) để sau đối chiếu với XML cơ quan thuế (đóng góp)
/**
 * Luồng:
 *   docHoaDonAi   tệp → (đã đọc tệp này trong 6 tháng: dùng lại) → AI theo khung hoa_don_ai@1 → chuẩn hoá → mỗi hoá đơn trong tệp:
 *                 NCC theo MST (có / đề xuất tạo mới) · người mua có đúng đơn vị · đã có trên phần mềm chưa (cùng MST bán + ký hiệu + số)
 *                 · nhận diện mã hàng theo bảng đã học của NCC
 *   ghiHoaDonAi   người dùng đã xem / sửa → tạo NCC nếu cần → ghi hoá đơn (nguồn "AI") + đính tệp gốc + data.aiScan + nhật ký ô đã sửa
 *   ganTepHoaDon  hoá đơn đã có (vd cổng thuế về trước): chỉ đính tệp PDF / ảnh vào
 *   doiChieuAiXml XML cơ quan thuế về sau cho hoá đơn đã nhập bằng AI: so ký hiệu, ngày, MST, tiền, số dòng → data.doiChieuAi
 */
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { invoiceLabel, normalizeParsed, type ParsedInvoice, type SupplierInvoice } from '@bizcity/mua-hang-domain';
import { appendRunLog, readRunLog } from '@bizcity/platform/core/run-log';
import { sql } from 'kysely';
import type { Db } from '../../../db/client.js';
import { Errors } from '../../../core/errors.js';
import { writeAudit } from '../../../core/audit.js';
import { partnerRepository } from '../../../modules/partners/partner.repository.js';
import { layKetNoi } from './cau-hinh.js';
import { MIME_DOC_DUOC, goiAi, layJson, type KetQuaAi, type TepGui } from './nha-cung-cap.js';
import { chu, mstChuan, ngay, so } from './khung-hop-dong.js';
import { LUONG, daDungThang } from './nhan-dien.js';
import { importInvoices, invoiceInputSchema, prepareInvoices, saveInvoice, type InvoiceInput } from '../hoa-don.js';
import { kiemNguoiMua, mstNhan } from '../mst-nhan-hoa-don.js';
import { addAttachment } from '../ncc.js';
import { logEvents } from '../log.js';

export const KHUNG_HOA_DON = 'hoa_don_ai@1';
type J = Record<string, unknown>;

/* ------------------------------------------------------------------ câu lệnh */

function cauLenh(): string {
  return `Bạn là kế toán Việt Nam đọc hoá đơn GTGT / hoá đơn bán hàng điện tử (Nghị định 123, Thông tư 78) từ ảnh chụp hoặc PDF.
Trả về ĐÚNG MỘT đối tượng JSON, không chữ nào khác, theo khuôn:
{"hoa_don":[{
  "mau_so":"1", "ky_hieu":"C26TAA", "so":"123", "ngay":"YYYY-MM-DD", "ma_cqt":"", "tien_te":"VND", "hinh_thuc_tt":"",
  "nguoi_ban":{"ten":"","mst":"","dia_chi":""},
  "nguoi_mua":{"ten":"","mst":"","dia_chi":""},
  "dong":[{"ma":"","ten":"","dvt":"","so_luong":0,"don_gia":0,"chiet_khau":0,"thanh_tien":0,"thue_suat":"8%","tien_thue":0,"tinh_chat":"hang"}],
  "tong":{"tien_hang":0,"chiet_khau":0,"tien_thue":0,"tong_thanh_toan":0},  (tien_hang = Cộng tiền hàng chưa thuế đã trừ chiết khấu, như in trên hoá đơn)
  "gia_gom_thue":false,
  "do_tin_cay":"cao",
  "ghi_chu":[]
}]}
Quy tắc:
- Chỉ ghi điều nhìn thấy trên hoá đơn; không có thì để chuỗi rỗng hoặc 0. Không đoán, không bịa.
- Số tiền là số thuần (không dấu chấm phân cách nghìn, không chữ "đ"). Trên hoá đơn Việt Nam dấu chấm thường là phân cách nghìn, dấu phẩy là thập phân.
- "ky_hieu" là ký hiệu hoá đơn 6–7 ký tự (vd C26TAA); "mau_so" là ký hiệu mẫu số (1 = GTGT, 2 = bán hàng…). "ma_cqt" = mã của cơ quan thuế nếu in trên hoá đơn.
- "thue_suat" ghi đúng như hoá đơn: "0%", "5%", "8%", "10%", "KCT" (không chịu thuế) hoặc "KKKNT" (không kê khai, tính nộp thuế). Hoá đơn chỉ ghi một thuế suất ở phần tổng thì áp cho mọi dòng.
- "tinh_chat": "hang" (hàng hoá, dịch vụ), "khuyen_mai" (hàng tặng, không thu tiền), "chiet_khau" (dòng chiết khấu thương mại, ghi số dương), "ghi_chu" (dòng chỉ là ghi chú).
- "don_gia" là đơn giá CHƯA thuế; nếu hoá đơn ghi giá đã gồm thuế (vd hoá đơn bán hàng xăng dầu) thì đặt "gia_gom_thue": true.
- Một tệp có nhiều hoá đơn thì trả nhiều phần tử trong "hoa_don". Không phải hoá đơn thì trả {"hoa_don":[]}.
- "do_tin_cay": "cao" / "trung_binh" / "thap" theo độ rõ của bản chụp. "ghi_chu": liệt kê chỗ mờ, khó đọc, số không chắc chắn (ngắn gọn, tiếng Việt).`;
}

/* ------------------------------------------------------------------ chuẩn hoá kết quả AI */

export interface HoaDonAiDoc {
  parsed: ParsedInvoice;
  nguoiBan: { ten: string; mst: string; diaChi: string };
  nguoiMua: { ten: string; mst: string };
  maCqt: string; tienTe: string; hinhThucTt: string;
  doTinCay: 'cao' | 'trung_binh' | 'thap';
  ghiChu: string[];
  /** Số dòng (1…) ghi KKKNT. */
  kkknt: number[];
  chietKhau: { ten: string; tien: number; thueSuat: number | null }[];
}
const thueSuat = (v: unknown): number | null => { const m = /(\d+(?:[.,]\d+)?)\s*%?/.exec(chu(v)); return m && !/KCT|KKKN/i.test(chu(v)) ? Number(m[1]!.replace(',', '.')) : null; };

export function chuanHoaHoaDonAi(raw: J): HoaDonAiDoc[] {
  const ds = Array.isArray(raw.hoa_don) ? (raw.hoa_don as J[]) : raw.so || raw.dong ? [raw] : [];
  return ds.map((h) => {
    const ban = (h.nguoi_ban ?? {}) as J; const mua = (h.nguoi_mua ?? {}) as J; const tong = (h.tong ?? {}) as J;
    const dongs = Array.isArray(h.dong) ? (h.dong as J[]) : [];
    const lines: ParsedInvoice['lines'] = []; const kkknt: number[] = []; const chietKhau: HoaDonAiDoc['chietKhau'] = [];
    for (const d of dongs) {
      const tc = chu(d.tinh_chat); const ten = chu(d.ten);
      if (tc === 'ghi_chu') continue;
      if (tc === 'chiet_khau') { chietKhau.push({ ten, tien: Math.abs(so(d.thanh_tien) ?? 0), thueSuat: thueSuat(d.thue_suat) }); continue; }
      const tien = so(d.thanh_tien); let sl = so(d.so_luong) ?? 0; const gia = so(d.don_gia) ?? 0;
      if (!sl && !tien) continue;
      if (!sl) sl = 1;
      lines.push({ nccSku: chu(d.ma).slice(0, 100), nccName: ten.slice(0, 500), nccUnit: chu(d.dvt).slice(0, 50), qty: sl, price: gia || (tien && sl ? Math.abs(tien / sl) : 0),
        discountAmount: so(d.chiet_khau) ?? 0, ...(tien !== null ? { amount: tien } : {}), taxRate: thueSuat(d.thue_suat), ...(so(d.tien_thue) !== null ? { taxAmount: so(d.tien_thue)! } : {}),
        isGift: tc === 'khuyen_mai', ...(/KKKN/i.test(chu(d.thue_suat)) ? { kkknt: true } : {}) });
      if (/KKKN/i.test(chu(d.thue_suat))) kkknt.push(lines.length);
    }
    const ck = chietKhau.reduce((s, x) => s + x.tien, 0);
    const parsed: ParsedInvoice = {
      form: chu(h.mau_so).slice(0, 10), series: chu(h.ky_hieu).toUpperCase().slice(0, 20), no: chu(h.so).replace(/\s/g, '').slice(0, 20), date: ngay(h.ngay) ?? undefined,
      sellerTaxCode: mstChuan(ban.mst), sellerName: chu(ban.ten).slice(0, 500), buyerTaxCode: mstChuan(mua.mst), priceIncludesVat: h.gia_gom_thue === true,
      ...(so(tong.tien_hang) !== null ? { totalBeforeTax: so(tong.tien_hang)! } : {}),
      ...(so(tong.chiet_khau) !== null || ck ? { totalDiscount: so(tong.chiet_khau) ?? ck } : {}),
      ...(so(tong.tien_thue) !== null ? { totalTax: so(tong.tien_thue)! } : {}),
      ...(so(tong.tong_thanh_toan) !== null ? { total: so(tong.tong_thanh_toan)! } : {}),
      lines,
    };
    const tin = chu(h.do_tin_cay);
    return {
      parsed, nguoiBan: { ten: chu(ban.ten), mst: mstChuan(ban.mst), diaChi: chu(ban.dia_chi).slice(0, 500) }, nguoiMua: { ten: chu(mua.ten), mst: mstChuan(mua.mst) },
      maCqt: chu(h.ma_cqt).slice(0, 64), tienTe: chu(h.tien_te) || 'VND', hinhThucTt: chu(h.hinh_thuc_tt).slice(0, 100),
      doTinCay: tin === 'thap' || tin === 'trung_binh' ? tin : 'cao',
      ghiChu: (Array.isArray(h.ghi_chu) ? h.ghi_chu : []).map(chu).filter(Boolean).slice(0, 10),
      kkknt, chietKhau,
    };
  });
}

/* ------------------------------------------------------------------ đọc */

export const docHoaDonInput = z.object({
  ten: z.string().trim().min(1).max(200),
  mime: z.string().trim().max(120),
  base64: z.string().min(1),
  /** Bỏ qua kết quả đã có của cùng tệp, đọc lại bằng AI. */
  lamLai: z.boolean().default(false),
});
export type DocHoaDonInput = z.infer<typeof docHoaDonInput>;

interface DongNhatKyHd {
  loai: 'nhan-dien' | 'ap-dung' | 'dung-lai'; doiTuong: 'hoa-don'; trangThai?: 'xong' | 'loi';
  nguoi: string; nguoiId: string; tep?: { ten: string; mime: string; kb: number }[]; bam?: string;
  nhaCungCap?: string; moHinh?: string; tokenVao?: number; tokenRa?: number; ms?: number; lanGoi?: number;
  ketQua?: J; loi?: string; ref?: string; hoaDon?: string; suaLai?: { truong: string; aiDoc: string; dungLa: string }[];
}

export interface DeXuatHoaDon {
  doc: HoaDonAiDoc;
  /** NCC theo MST người bán: đã có (code) hoặc null (đề xuất tạo mới khi ghi). */
  ncc: { code: string; name: string } | null;
  nccUngVien: { code: string; name: string }[];
  /** Hoá đơn đã có trên phần mềm (cùng MST bán + ký hiệu + số). */
  daCo: { id: string; label: string; total: number; source: string; partnerCode: string; lech: string[] } | null;
  nguoiMuaSai: string | null;
  /** Dòng đã nhận diện mã + cảnh báo cộng dòng (theo NCC đã có). */
  prepared: Awaited<ReturnType<typeof prepareInvoices>>[number];
}

const tepTu = (i: DocHoaDonInput): TepGui => ({ ten: i.ten, mime: i.mime.toLowerCase() === 'image/jpg' ? 'image/jpeg' : i.mime.toLowerCase(), base64: i.base64.replace(/^data:[^,]*,/, '').replace(/\s+/g, '') });
const bamTep = (t: TepGui) => createHash('sha256').update(t.mime).update('\0').update(Buffer.from(t.base64, 'base64')).digest('hex');

async function timNcc(trx: Db, tenantId: string, mst: string): Promise<{ ncc: DeXuatHoaDon['ncc']; ungVien: DeXuatHoaDon['nccUngVien'] }> {
  if (!mst) return { ncc: null, ungVien: [] };
  const rows = await trx.selectFrom('partners').select(['code', 'name', 'kind', 'tax_code']).where('tenant_id', '=', tenantId).where('tax_code', 'in', [mst, mst.replace('-', '')]).orderBy('code').execute();
  const ncc = rows.filter((r) => r.kind === 'supplier');
  const chon = ncc.length === 1 ? ncc[0] : rows.length === 1 ? rows[0] : undefined;
  return { ncc: chon ? { code: chon.code, name: chon.name } : null, ungVien: chon ? [] : rows.map((r) => ({ code: r.code, name: r.name })) };
}

/** Hoá đơn đã có: cùng MST người bán (bỏ đuôi chi nhánh) + ký hiệu + số, còn hiệu lực. */
async function timDaCo(trx: Db, tenantId: string, p: ParsedInvoice) {
  if (!p.no) return null;
  const goc = (p.sellerTaxCode ?? '').split('-')[0] ?? '';
  let q = trx.selectFrom('supplier_invoices').select(['id', 'invoice_series', 'invoice_no', 'invoice_date', 'total', 'total_tax', 'source', 'partner_code']).where('tenant_id', '=', tenantId).where('status', '=', 'active')
    .where(sql<boolean>`ltrim(invoice_no, '0') = ltrim(${p.no}, '0')`);
  if (p.series) q = q.where(sql<boolean>`lower(invoice_series) = lower(${p.series})`);
  if (goc) q = q.where(sql<string>`split_part(seller_tax_code, '-', 1)`, '=', goc);
  const r = await q.executeTakeFirst();
  if (!r) return null;
  const lech: string[] = [];
  const tien = (x: unknown) => Number(x ?? 0).toLocaleString('vi-VN');
  if (p.total !== undefined && Math.abs(Number(r.total) - p.total) > 10) lech.push(`tổng thanh toán đã có ${tien(r.total)}, bản này ${tien(p.total)}`);
  if (p.totalTax !== undefined && Math.abs(Number(r.total_tax) - p.totalTax) > 10) lech.push(`tiền thuế đã có ${tien(r.total_tax)}, bản này ${tien(p.totalTax)}`);
  const d0 = r.invoice_date as unknown; const ngayCo = d0 instanceof Date ? `${d0.getFullYear()}-${String(d0.getMonth() + 1).padStart(2, '0')}-${String(d0.getDate()).padStart(2, '0')}` : String(r.invoice_date).slice(0, 10);
  if (p.date && p.date !== ngayCo) lech.push(`ngày đã có ${ngayCo.split('-').reverse().join('/')}, bản này ${p.date.split('-').reverse().join('/')}`);
  return { id: String(r.id), label: invoiceLabel({ series: r.invoice_series, no: r.invoice_no }), total: Number(r.total), source: r.source, partnerCode: r.partner_code, lech };
}

export async function docHoaDonAi(trx: Db, tenantId: string, actor: { id: string; name: string }, input: DocHoaDonInput) {
  const { cfg, ketNoi } = await layKetNoi(trx, tenantId, actor.name);
  const tep = tepTu(input);
  if (!(MIME_DOC_DUOC as readonly string[]).includes(tep.mime)) throw Errors.validation(`AI chỉ đọc PDF, PNG, JPG, WEBP, GIF — "${tep.ten}" không đọc được${/heic/i.test(tep.mime) ? ' (ảnh HEIC chụp từ iPhone: chuyển sang JPG)' : ''}`);
  const kb = Math.round(Buffer.byteLength(tep.base64, 'base64') / 1024);
  if (kb / 1024 > cfg.gioiHanMb) throw Errors.validation(`Tệp ${(kb / 1024).toFixed(1)} MB vượt giới hạn ${cfg.gioiHanMb} MB một lượt (Cấu hình AI)`);
  const h = bamTep(tep);
  const tepLog = [{ ten: tep.ten, mime: tep.mime, kb }];

  let ketQua: J | null = null; let ref = ''; let tuBoNho = false; let moHinh = cfg.moHinh;
  if (!input.lamLai) {
    const cu = (await readRunLog<DongNhatKyHd>(LUONG, { tenantId, since: new Date(Date.now() - 183 * 86_400_000) })).reverse()
      .find((r) => r.data.doiTuong === 'hoa-don' && r.data.loai === 'nhan-dien' && r.data.trangThai === 'xong' && r.data.bam === h && r.data.ketQua);
    if (cu) { ketQua = cu.data.ketQua!; ref = cu.id; tuBoNho = true; moHinh = cu.data.moHinh ?? moHinh; await appendRunLog<DongNhatKyHd>(LUONG, tenantId, { loai: 'dung-lai', doiTuong: 'hoa-don', nguoi: actor.name, nguoiId: actor.id, ref: cu.id, bam: h, tep: tepLog }); }
  }
  if (!ketQua) {
    const dung = await daDungThang(tenantId);
    if (dung >= cfg.gioiHanThang) throw Errors.validation(`Đã dùng hết ${cfg.gioiHanThang} lượt nhận diện AI của tháng — tăng giới hạn ở Hệ thống › Cấu hình AI (HT21)`);
    const mst = await mstNhan(trx, tenantId);
    const noiDung = `Đọc hoá đơn trong tệp "${tep.ten}". Bên mua thường là đơn vị có MST ${[...new Set([mst.tenantTaxCode, ...mst.list].filter(Boolean))].join(', ') || '(chưa khai)'} — dùng để phân biệt người bán / người mua, nhưng vẫn ghi đúng MST in trên hoá đơn.`;
    let raw: KetQuaAi | null = null; let lanGoi = 0; let tokenVao = 0; let tokenRa = 0; let ms = 0;
    try {
      for (const them of ['', '\n\nLƯU Ý: lần trước bạn trả về không phải JSON hợp lệ. Chỉ trả về ĐÚNG MỘT đối tượng JSON, không chữ nào khác.']) {
        lanGoi++;
        raw = await goiAi(ketNoi, { heThong: cauLenh(), noiDung: noiDung + them, tep: [tep], moHinh: cfg.moHinh, mucSuyNghi: cfg.mucSuyNghi });
        tokenVao += raw.tokenVao; tokenRa += raw.tokenRa; ms += raw.ms;
        ketQua = layJson(raw.text);
        if (ketQua) break;
      }
      if (!ketQua) throw Errors.validation('AI trả kết quả không đúng khuôn JSON hai lần — thử lại, hoặc chọn mô hình khác ở Cấu hình AI (HT21)');
    } catch (e) {
      await appendRunLog<DongNhatKyHd>(LUONG, tenantId, { loai: 'nhan-dien', doiTuong: 'hoa-don', trangThai: 'loi', nguoi: actor.name, nguoiId: actor.id, tep: tepLog, bam: h, nhaCungCap: cfg.nhaCungCap, moHinh: cfg.moHinh, tokenVao, tokenRa, ms, lanGoi, loi: (e as Error).message.slice(0, 1000) });
      throw e;
    }
    moHinh = raw?.moHinh ?? cfg.moHinh;
    const e = await appendRunLog<DongNhatKyHd>(LUONG, tenantId, { loai: 'nhan-dien', doiTuong: 'hoa-don', trangThai: 'xong', nguoi: actor.name, nguoiId: actor.id, tep: tepLog, bam: h, nhaCungCap: cfg.nhaCungCap, moHinh, tokenVao, tokenRa, ms, lanGoi, ketQua });
    ref = e.id;
  }

  const ds = chuanHoaHoaDonAi(ketQua!);
  const hoaDon: DeXuatHoaDon[] = [];
  for (const d of ds) {
    const { ncc, ungVien } = await timNcc(trx, tenantId, d.nguoiBan.mst);
    const [prepared] = await prepareInvoices(trx, tenantId, ncc?.code ?? '', [d.parsed]);
    const daCo = await timDaCo(trx, tenantId, d.parsed);
    const nguoiMuaSai = await kiemNguoiMua(trx, tenantId, d.nguoiMua.mst || undefined);
    hoaDon.push({ doc: d, ncc, nccUngVien: ungVien, daCo, nguoiMuaSai, prepared: { ...prepared!, warnings: prepared!.warnings.filter((w) => !w.startsWith('Đã có hoá đơn')) } });
  }
  await logEvents(tenantId, [{ event: 'invoice_scanned', docNo: ds.map((d) => invoiceLabel({ series: d.parsed.series ?? '', no: d.parsed.no })).join(', '), user: actor.name, data: { fileName: tep.ten, invoices: ds.length, ai: ref, tuBoNho } }]);
  return { ref, bam: h, tuBoNho, moHinh, hoaDon };
}

/* ------------------------------------------------------------------ NCC theo MST (dùng chung AI + Excel) */

/** NCC theo MST người bán: có (một) → dùng; chưa có → tạo NCC mã = MST; MST trùng nhiều đối tượng → báo chọn. */
export async function layHoacTaoNcc(trx: Db, tenantId: string, actorName: string, ncc: { ten: string; mst: string; diaChi?: string }, nguon: string): Promise<{ code: string; moi: boolean }> {
  const mst = mstChuan(ncc.mst);
  if (!mst) throw Errors.validation('Thiếu MST người bán để tìm / tạo nhà cung cấp');
  await sql`SELECT pg_advisory_xact_lock(hashtext(${`partner-tax:${tenantId}:${mst}`}))`.execute(trx);
  const co = await timNcc(trx, tenantId, mst);
  if (co.ncc) return { code: co.ncc.code, moi: false };
  if (co.ungVien.length) throw Errors.validation(`MST ${mst} đã có ở đối tượng ${co.ungVien.map((x) => x.code).join(', ')} — chọn NCC đó`);
  if (await partnerRepository.findByCode(trx, tenantId, mst)) throw Errors.validation(`Mã ${mst} đã được dùng — chọn NCC có sẵn`);
  await partnerRepository.upsert(trx, tenantId, { code: mst, name: ncc.ten || mst, taxCode: mst, address: ncc.diaChi || undefined }, 'supplier');
  await writeAudit(trx, { tenantId, actor: actorName, action: 'partner.create', objectType: 'partner', objectId: mst, after: { source: nguon, name: ncc.ten, taxCode: mst } });
  return { code: mst, moi: true };
}

// [2026-12-03 07:30 PM Nguyễn Văn Thủy] MH22 — nhập Excel không cần chọn NCC trước: mỗi hoá đơn tự tìm NCC theo cột MST người bán, chưa có thì tạo khi ghi;
// kiểm trùng theo MST bán + ký hiệu + số (đóng góp)
/** Chuẩn bị hoá đơn Excel theo MST người bán từng hoá đơn (không chọn NCC). */
export async function chuanBiTheoMst(trx: Db, tenantId: string, invoices: ParsedInvoice[]) {
  const out = [];
  for (const p of invoices) {
    const mst = mstChuan(p.sellerTaxCode);
    const { ncc, ungVien } = await timNcc(trx, tenantId, mst);
    const [pr] = await prepareInvoices(trx, tenantId, ncc?.code ?? '', [p]);
    const daCo = await timDaCo(trx, tenantId, { ...p, sellerTaxCode: mst });
    const warnings = pr!.warnings.filter((w) => !w.startsWith('Đã có hoá đơn'));
    if (!mst) warnings.push('Thiếu MST người bán — chọn NCC ở trên hoặc thêm cột MST người bán');
    else if (ungVien.length) warnings.push(`MST ${mst} trùng nhiều đối tượng (${ungVien.map((x) => x.code).join(', ')}) — chọn NCC ở trên rồi đọc lại`);
    if (daCo) warnings.push(`Đã có hoá đơn ${daCo.label} — ghi sẽ bỏ qua`);
    out.push({ ...pr!, partnerCode: ncc?.code ?? '', nccTen: ncc?.name ?? '', nccMoi: !ncc && mst && !ungVien.length ? { mst, ten: p.sellerName || '' } : null, ...(daCo ? { duplicateOf: daCo.id } : {}), warnings });
  }
  return out;
}

export const ghiTheoMstInput = z.object({ list: z.array(z.object({ invoice: z.record(z.string(), z.unknown()), nccMoi: z.object({ mst: z.string().max(20), ten: z.string().max(500).default('') }).nullable().default(null) })).min(1).max(500) });
/** Ghi hoá đơn Excel đã chuẩn bị theo MST: tạo NCC còn thiếu rồi ghi như Nhập Excel (trùng bỏ qua). */
export async function ghiTheoMst(trx: Db, tenantId: string, actorName: string, input: z.infer<typeof ghiTheoMstInput>) {
  const list: InvoiceInput[] = []; const nccTao: string[] = []; const loi: { label: string; reason: string }[] = [];
  for (const x of input.list) {
    let pc = String(x.invoice.partnerCode ?? '');
    const label = invoiceLabel({ series: String(x.invoice.series ?? ''), no: String(x.invoice.no ?? '') });
    if (!pc && x.nccMoi) {
      try { const r = await layHoacTaoNcc(trx, tenantId, actorName, x.nccMoi, 'hoa-don-excel'); pc = r.code; if (r.moi) nccTao.push(r.code); } catch (e) { loi.push({ label, reason: (e as Error).message }); continue; }
    }
    if (!pc) { loi.push({ label, reason: 'chưa biết nhà cung cấp' }); continue; }
    const p = invoiceInputSchema.safeParse({ ...x.invoice, partnerCode: pc, source: 'excel' });
    if (!p.success) { loi.push({ label, reason: p.error.issues.slice(0, 2).map((i) => `${i.path.join('.')} ${i.message}`).join('; ') }); continue; }
    list.push(p.data);
  }
  const r = list.length ? await importInvoices(trx, tenantId, actorName, list) : { saved: [], skipped: [] };
  return { saved: r.saved, skipped: [...r.skipped, ...loi], nccTao };
}

/* ------------------------------------------------------------------ ghi */

export const ghiHoaDonAiInput = z.object({
  ref: z.string().max(100).default(''),
  bam: z.string().max(100).default(''),
  /** Hoá đơn sau khi người dùng xem / sửa (khuôn như Thêm hoá đơn; partnerCode trống = tạo NCC mới). */
  invoice: z.record(z.string(), z.unknown()),
  /** Chưa có NCC: tạo NCC mới theo thông tin AI đọc (người dùng đã xem). */
  nccMoi: z.object({ ten: z.string().trim().min(1).max(500), mst: z.string().trim().min(1).max(20), diaChi: z.string().trim().max(500).default('') }).nullable().default(null),
  tep: z.object({ ten: z.string().trim().min(1).max(200), mime: z.string().trim().max(120), base64: z.string().min(1) }),
  /** Bản AI đọc (để đối chiếu sau): đầu hoá đơn + tổng + số dòng. */
  banAiDoc: z.record(z.string(), z.unknown()).prefault({}),
  suaLai: z.array(z.object({ truong: z.string().max(200), aiDoc: z.string().max(1000), dungLa: z.string().max(1000) })).max(200).default([]),
});
export type GhiHoaDonAiInput = z.infer<typeof ghiHoaDonAiInput>;

export async function ghiHoaDonAi(trx: Db, tenantId: string, actor: { id: string; name: string }, input: GhiHoaDonAiInput): Promise<{ id: string; label: string; partnerCode: string; nccMoi: boolean }> {
  let partnerCode = String((input.invoice as { partnerCode?: string }).partnerCode ?? '');
  let nccMoi = false;
  if (!partnerCode) {
    if (!input.nccMoi) throw Errors.validation('Chọn nhà cung cấp, hoặc để phần mềm tạo NCC mới theo MST người bán');
    const r = await layHoacTaoNcc(trx, tenantId, actor.name, input.nccMoi, 'hoa-don-ai');
    partnerCode = r.code; nccMoi = r.moi;
  }
  const inv0 = input.invoice as unknown as InvoiceInput;
  const daCo = await timDaCo(trx, tenantId, { no: inv0.no, series: inv0.series, sellerTaxCode: inv0.sellerTaxCode, lines: [] } as ParsedInvoice);
  if (daCo) throw Errors.conflict(`Đã có hoá đơn ${daCo.label} trên phần mềm — dùng "Đính tệp vào hoá đơn đã có"`);
  const data = { ...((inv0.data ?? {}) as J), fileName: input.tep.ten, aiScan: { khung: KHUNG_HOA_DON, ref: input.ref, bam: input.bam, luc: new Date().toISOString(), banAiDoc: input.banAiDoc, soOSua: input.suaLai.length } };
  const p = invoiceInputSchema.safeParse({ ...inv0, partnerCode, source: 'ai', data });
  if (!p.success) throw Errors.validation(p.error.issues.slice(0, 3).map((i) => `${i.path.join('.')} ${i.message}`).join('; '));
  const saved = await saveInvoice(trx, tenantId, actor.name, p.data);
  await addAttachment(trx, tenantId, actor.name, { ownerType: 'invoice', ownerId: saved.id!, kind: 'hoa_don', fileName: input.tep.ten, mime: input.tep.mime, dataBase64: input.tep.base64.replace(/^data:[^,]*,/, ''), note: 'Bản AI đọc' });
  const label = invoiceLabel(saved);
  await appendRunLog<DongNhatKyHd>(LUONG, tenantId, { loai: 'ap-dung', doiTuong: 'hoa-don', nguoi: actor.name, nguoiId: actor.id, ref: input.ref, hoaDon: saved.id!, ...(input.suaLai.length ? { suaLai: input.suaLai } : {}) });
  await logEvents(tenantId, [{ event: 'invoice_created', docNo: label, user: actor.name, data: { partnerCode, source: 'ai', ai: input.ref, nccMoi } }]);
  return { id: saved.id!, label, partnerCode, nccMoi };
}

export const ganTepInput = z.object({ invoiceId: z.string().min(1).max(40), ref: z.string().max(100).default(''), tep: z.object({ ten: z.string().trim().min(1).max(200), mime: z.string().trim().max(120), base64: z.string().min(1) }) });
/** Hoá đơn đã có: chỉ đính thêm tệp PDF / ảnh (vd NCC gửi email sau khi cổng thuế đã có). */
export async function ganTepHoaDon(trx: Db, tenantId: string, actor: { id: string; name: string }, input: z.infer<typeof ganTepInput>) {
  const inv = await trx.selectFrom('supplier_invoices').select(['id', 'invoice_series', 'invoice_no']).where('tenant_id', '=', tenantId).where('id', '=', input.invoiceId).executeTakeFirst();
  if (!inv) throw Errors.notFound('hoá đơn NCC');
  await addAttachment(trx, tenantId, actor.name, { ownerType: 'invoice', ownerId: input.invoiceId, kind: 'hoa_don', fileName: input.tep.ten, mime: input.tep.mime, dataBase64: input.tep.base64.replace(/^data:[^,]*,/, ''), note: 'Tệp NCC gửi' });
  if (input.ref) await appendRunLog<DongNhatKyHd>(LUONG, tenantId, { loai: 'ap-dung', doiTuong: 'hoa-don', nguoi: actor.name, nguoiId: actor.id, ref: input.ref, hoaDon: input.invoiceId });
  return { id: input.invoiceId, label: invoiceLabel({ series: inv.invoice_series, no: inv.invoice_no }) };
}

/* ------------------------------------------------------------------ đối chiếu khi XML về sau */

/** Hoá đơn nhập bằng AI, nay có XML cơ quan thuế: so đầu hoá đơn + tiền + số dòng; trả kết quả để lưu data.doiChieuAi. */
export function doiChieuAiXml(cu: Pick<SupplierInvoice, 'series' | 'no' | 'date' | 'sellerTaxCode' | 'totalBeforeTax' | 'totalTax' | 'total' | 'lines'>, xml: ParsedInvoice) {
  const n = normalizeParsed(xml);
  const lech: string[] = [];
  const tien = (x: number) => x.toLocaleString('vi-VN');
  if ((cu.series || '').toUpperCase() !== (n.series || '').toUpperCase()) lech.push(`ký hiệu: AI đọc ${cu.series || '(trống)'}, XML ${n.series}`);
  if (cu.date !== n.date) lech.push(`ngày: AI đọc ${cu.date}, XML ${n.date}`);
  if ((cu.sellerTaxCode || '') !== (n.sellerTaxCode || '')) lech.push(`MST người bán: AI đọc ${cu.sellerTaxCode}, XML ${n.sellerTaxCode}`);
  if (Math.abs(cu.totalBeforeTax - n.totalBeforeTax) > 10) lech.push(`tiền hàng: AI đọc ${tien(cu.totalBeforeTax)}, XML ${tien(n.totalBeforeTax)}`);
  if (Math.abs(cu.totalTax - n.totalTax) > 10) lech.push(`tiền thuế: AI đọc ${tien(cu.totalTax)}, XML ${tien(n.totalTax)}`);
  if (Math.abs(cu.total - n.total) > 10) lech.push(`tổng thanh toán: AI đọc ${tien(cu.total)}, XML ${tien(n.total)}`);
  if (cu.lines.length !== n.lines.length) lech.push(`số dòng: AI đọc ${cu.lines.length}, XML ${n.lines.length}`);
  return { luc: new Date().toISOString(), khop: !lech.length, lech };
}
