// [2026-12-03 06:40 PM Nguyễn Văn Thủy] MH22 — ĐỌC PDF / ẢNH HOÁ ĐƠN BẰNG AI: chọn (hoặc kéo thả) nhiều tệp NCC gửi qua email → AI đọc từng tệp → xem lại
// cạnh bản gốc, mọi ô đã điền sẵn → Ghi (tạo NCC mới nếu cần) hoặc, hoá đơn đã có trên phần mềm, đính tệp vào hoá đơn đó (đóng góp)
/**
 * Mỗi tệp một thẻ bên trái (đang đọc / xong / lỗi). Bên phải: bản gốc + thông tin AI đọc (sửa được) + dòng hàng đã nhận diện mã theo NCC.
 * Phần mềm tự: tìm NCC theo MST (chưa có → tạo khi ghi), kiểm trùng với hoá đơn đã có (cùng MST bán + ký hiệu + số), kiểm người mua,
 * báo chỗ AI không chắc. Ghi xong: tệp gốc đính vào hoá đơn, bản AI đọc lưu kèm để đối chiếu khi XML cơ quan thuế về.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { FileUp, ScanLine } from 'lucide-react';
import { invoiceLabel, type InvoiceLine } from '@bizcity/mua-hang-domain';
import { Modal } from '@/components/ui';
import { NgayInput } from '@/components/NgayInput';
import { PartnerPicker } from '@/components/pickers';
import { errorText } from '@/lib/api';
import { vnd } from '../du-lieu';
import { BangDongHoaDon } from './BangDongHoaDon';
import { SOURCE_LABEL, invoiceApi, type DeXuatHoaDonAi, type InvoiceInput, type KetQuaDocAi, type Prepared } from './api';

const toBase64 = (f: File) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] ?? ''); r.onerror = rej; r.readAsDataURL(f); });
const DOC_DUOC = /\.(pdf|png|jpe?g|webp|gif)$/i;
const so = (s: string) => { const n = Number(String(s).replace(/\./g, '').replace(',', '.').replace(/[^\d.-]/g, '')); return Number.isFinite(n) ? n : 0; };

interface Hd {
  de: DeXuatHoaDonAi;
  form: Prepared;
  ncc: string;
  /** Chưa có NCC theo MST: tạo NCC mới khi ghi (bỏ chọn thì phải chọn NCC có sẵn). */
  taoNcc: boolean;
  xong?: { loai: 'ghi' | 'gan'; text: string; id: string };
  loi?: string;
  dangGhi?: boolean;
}
interface Tep { key: string; file: File; url: string; base64?: string; trangThai: 'cho' | 'dang' | 'xong' | 'loi'; loi?: string; kq?: KetQuaDocAi; hd: Hd[] }

const TRUONG: { k: keyof Prepared; ten: string; so?: boolean; rong?: number }[] = [
  { k: 'form', ten: 'Mẫu số' }, { k: 'series', ten: 'Ký hiệu' }, { k: 'no', ten: 'Số hoá đơn' }, { k: 'date', ten: 'Ngày' },
  { k: 'sellerTaxCode', ten: 'MST người bán' }, { k: 'sellerName', ten: 'Tên người bán', rong: 2 }, { k: 'buyerTaxCode', ten: 'MST người mua' },
  { k: 'totalBeforeTax', ten: 'Tiền hàng', so: true }, { k: 'totalTax', ten: 'Tiền thuế', so: true }, { k: 'total', ten: 'Tổng thanh toán', so: true },
];

export function DocHoaDonAi({ tepBanDau = [], onClose, onDone, onMoHoaDon }: { tepBanDau?: File[]; onClose: () => void; onDone: () => void; onMoHoaDon?: (id: string) => void }) {
  const [teps, setTeps] = useState<Tep[]>([]);
  const [chon, setChon] = useState(0);
  const [keo, setKeo] = useState(false);
  const [bao, setBao] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const hangDoi = useRef(false);
  const dsRef = useRef<Tep[]>([]);
  dsRef.current = teps;

  const sua = (key: string, f: (t: Tep) => Tep) => setTeps((ds) => ds.map((t) => (t.key === key ? f(t) : t)));
  const suaHd = (key: string, i: number, f: (h: Hd) => Hd) => sua(key, (t) => ({ ...t, hd: t.hd.map((h, j) => (j === i ? f(h) : h)) }));

  const them = (files: File[]) => {
    const moi = files.filter((f) => DOC_DUOC.test(f.name) || /^image\/|pdf/.test(f.type)).map((f, i) => ({ key: `${Date.now()}-${i}-${f.name}`, file: f, url: URL.createObjectURL(f), trangThai: 'cho' as const, hd: [] }));
    const bo = files.length - moi.length;
    if (!dsRef.current.length) setChon(0);
    setTeps((ds) => [...ds, ...moi]);
    setBao(bo ? `${bo} tệp không phải PDF / ảnh nên bỏ qua — tệp XML dùng "Nhập hoá đơn điện tử (XML)"` : '');
  };
  useEffect(() => { if (tepBanDau.length) them(tepBanDau); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  useEffect(() => () => { for (const t of dsRef.current) URL.revokeObjectURL(t.url); }, []);

  // Đọc lần lượt từng tệp (một lượt AI một lúc).
  useEffect(() => {
    if (hangDoi.current) return;
    const t = teps.find((x) => x.trangThai === 'cho');
    if (!t) return;
    hangDoi.current = true;
    void (async () => {
      sua(t.key, (x) => ({ ...x, trangThai: 'dang' }));
      try {
        if (t.file.size > 18 * 1024 * 1024) throw new Error('Tệp quá 18 MB');
        const base64 = await toBase64(t.file);
        const kq = await invoiceApi.aiDoc({ ten: t.file.name, mime: t.file.type || (t.file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'), base64 });
        sua(t.key, (x) => ({ ...x, base64, kq, trangThai: 'xong', hd: kq.hoaDon.map((de) => ({ de, form: { ...de.prepared, partnerCode: de.ncc?.code ?? '' }, ncc: de.ncc?.code ?? '', taoNcc: !de.ncc && !de.nccUngVien.length })) }));
      } catch (e) {
        sua(t.key, (x) => ({ ...x, trangThai: 'loi', loi: e instanceof Error && !('code' in e) ? e.message : errorText(e) }));
      } finally { hangDoi.current = false; setTeps((ds) => [...ds]); }
    })();
  }, [teps]);

  const t = teps[chon];
  const conGhi = teps.flatMap((x) => x.hd.map((h, i) => ({ x, h, i }))).filter(({ h }) => !h.xong && !h.de.daCo && !h.de.nguoiMuaSai);

  const ghi = async (x: Tep, i: number) => {
    const h = x.hd[i]!;
    if (!h.ncc && !h.taoNcc) { suaHd(x.key, i, (y) => ({ ...y, loi: 'Chọn nhà cung cấp, hoặc tích "Tạo NCC mới theo MST"' })); return; }
    suaHd(x.key, i, (y) => ({ ...y, dangGhi: true, loi: undefined }));
    const ai = h.de.prepared;
    const suaLai = TRUONG.filter((f) => String(ai[f.k] ?? '') !== String(h.form[f.k] ?? '')).map((f) => ({ truong: f.ten, aiDoc: String(ai[f.k] ?? ''), dungLa: String(h.form[f.k] ?? '') }));
    const { duplicateOf: _d, warnings: _w, ...f } = h.form;
    const invoice = { ...f, partnerCode: h.ncc, source: 'ai', note: h.de.doc.ghiChu.length ? `AI lưu ý: ${h.de.doc.ghiChu.join('; ')}`.slice(0, 1000) : '',
      data: { kkknt: h.form.lines.filter((l) => l.kkknt).map((l) => l.lineNo), sellerAddress: h.de.doc.nguoiBan.diaChi, buyerName: h.de.doc.nguoiMua.ten, mccqt: h.de.doc.maCqt, currency: h.de.doc.tienTe,
        discountLines: h.de.doc.chietKhau.map((c) => ({ name: c.ten, amount: c.tien, taxRate: c.thueSuat })) } } as unknown as InvoiceInput;
    try {
      const r = await invoiceApi.aiGhi({ ref: x.kq?.ref ?? '', bam: x.kq?.bam ?? '', invoice, nccMoi: h.ncc ? null : { ten: h.form.sellerName || h.de.doc.nguoiBan.ten, mst: h.form.sellerTaxCode, diaChi: h.de.doc.nguoiBan.diaChi },
        tep: { ten: x.file.name, mime: x.file.type || 'application/pdf', base64: x.base64! }, banAiDoc: { ...Object.fromEntries(TRUONG.map((f) => [f.k, ai[f.k] ?? ''])), soDong: ai.lines.length }, suaLai });
      suaHd(x.key, i, (y) => ({ ...y, dangGhi: false, xong: { loai: 'ghi', id: r.id, text: `Đã ghi hoá đơn ${r.label}${r.nccMoi ? ` · tạo NCC mới ${r.partnerCode}` : ''}` } }));
      onDone();
    } catch (e) { suaHd(x.key, i, (y) => ({ ...y, dangGhi: false, loi: errorText(e) })); }
  };
  const ganTep = async (x: Tep, i: number) => {
    const h = x.hd[i]!;
    suaHd(x.key, i, (y) => ({ ...y, dangGhi: true, loi: undefined }));
    try {
      const r = await invoiceApi.aiGanTep({ invoiceId: h.de.daCo!.id, ref: x.kq?.ref ?? '', tep: { ten: x.file.name, mime: x.file.type || 'application/pdf', base64: x.base64! } });
      suaHd(x.key, i, (y) => ({ ...y, dangGhi: false, xong: { loai: 'gan', id: r.id, text: `Đã đính tệp vào hoá đơn ${r.label}` } }));
      onDone();
    } catch (e) { suaHd(x.key, i, (y) => ({ ...y, dangGhi: false, loi: errorText(e) })); }
  };
  const ghiTatCa = async () => { for (const { x, i } of conGhi) await ghi(dsRef.current.find((y) => y.key === x.key)!, i); };

  const dangDoc = teps.some((x) => x.trangThai === 'cho' || x.trangThai === 'dang');
  return (
    <Modal wide title="Đọc PDF / ảnh hoá đơn (AI)" onClose={onClose}
      footer={<>
        {conGhi.length > 1 && <button type="button" className="btn btn-primary" disabled={dangDoc} title={dangDoc ? 'Đợi AI đọc xong các tệp' : 'Ghi mọi hoá đơn mới đã đọc'} onClick={() => void ghiTatCa()}>Ghi tất cả ({conGhi.length})</button>}
        <button type="button" className="btn" onClick={onClose}>Đóng</button>
      </>}>
      <div className={`full dai-khung${keo ? ' dang-tha' : ''}`} onDragOver={(e) => { e.preventDefault(); setKeo(true); }} onDragLeave={() => setKeo(false)}
        onDrop={(e) => { e.preventDefault(); setKeo(false); if (e.dataTransfer.files.length) them([...e.dataTransfer.files]); }}>
        <div className="dai-trai">
          <button type="button" className="btn btn-sm btn-primary" onClick={() => input.current?.click()}><FileUp size={14} /> Chọn PDF / ảnh…</button>
          <input ref={input} type="file" hidden multiple accept="application/pdf,image/*" onChange={(e) => { if (e.target.files?.length) them([...e.target.files]); e.target.value = ''; }} />
          <div className="dai-goi-y">hoặc kéo thả tệp NCC gửi qua email vào đây</div>
          {bao && <div className="alert alert-warn dai-goi-y">{bao}</div>}
          {teps.map((x, k) => (
            <button key={x.key} type="button" className={`dai-tep${k === chon ? ' dang' : ''}`} onClick={() => setChon(k)} title={x.file.name}>
              <span className="dai-tep-ten">{x.file.name}</span>
              <span className={`badge ${x.trangThai === 'loi' ? 'badge-bad' : x.trangThai === 'xong' ? (x.hd.every((h) => h.xong) && x.hd.length ? 'badge-ok' : x.hd.some((h) => h.de.daCo) ? 'badge-warn' : 'badge-info') : 'badge-gray'}`}>
                {x.trangThai === 'cho' ? 'Chờ đọc' : x.trangThai === 'dang' ? 'Đang đọc…' : x.trangThai === 'loi' ? 'Lỗi' : !x.hd.length ? 'Không thấy hoá đơn' : x.hd.every((h) => h.xong) ? 'Đã xong' : x.hd.some((h) => h.de.daCo) ? 'Đã có' : 'Xem lại'}
              </span>
            </button>
          ))}
        </div>
        {!t ? (
          <div className="dai-trong"><ScanLine size={36} /><div>Chọn hoặc kéo thả PDF / ảnh hoá đơn. AI đọc và điền sẵn mọi thông tin; bạn chỉ xem lại rồi bấm Ghi.</div>
            <div className="muted">Hoá đơn đã có trên phần mềm (cổng thuế về trước) thì phần mềm báo, chỉ cần đính tệp vào.</div></div>
        ) : (
          <div className="dai-giua">
            <div className="dai-ban-goc">
              {/pdf/i.test(t.file.type) || /\.pdf$/i.test(t.file.name) ? <iframe title="Bản gốc" src={`${t.url}#navpanes=0&view=FitH`} /> : <img alt="Bản gốc" src={t.url} />}
            </div>
            <div className="dai-xem-lai">
              {t.trangThai === 'dang' || t.trangThai === 'cho' ? <div className="dai-trong">AI đang đọc hoá đơn…</div>
                : t.trangThai === 'loi' ? <div className="alert alert-bad">{t.loi}</div>
                : !t.hd.length ? <div className="alert alert-warn">AI không thấy hoá đơn nào trong tệp này.</div>
                : t.hd.map((h, i) => <TheXemLai key={i} t={t} h={h} nhieu={t.hd.length > 1} onSua={(f) => suaHd(t.key, i, f)} onGhi={() => void ghi(t, i)} onGan={() => void ganTep(t, i)} onMo={onMoHoaDon} />)}
              {t.kq?.tuBoNho && <div className="muted dai-nho">Tệp này đã đọc trước đó — dùng lại kết quả, không tốn lượt AI.</div>}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

function TheXemLai({ t, h, nhieu, onSua, onGhi, onGan, onMo }: { t: Tep; h: Hd; nhieu: boolean; onSua: (f: (h: Hd) => Hd) => void; onGhi: () => void; onGan: () => void; onMo?: (id: string) => void }) {
  const ai = h.de.prepared;
  const dat = (k: keyof Prepared, v: string | number) => onSua((y) => ({ ...y, form: { ...y.form, [k]: v } }));
  const suaDong = (lines: InvoiceLine[]) => onSua((y) => ({ ...y, form: { ...y.form, lines } }));
  const daCo = h.de.daCo;
  const khoa = Boolean(h.xong);
  const canhBao = useMemo(() => [...h.de.prepared.warnings], [h.de.prepared.warnings]);
  return (
    <div className="dai-hd">
      {nhieu && <div className="dai-hd-tieu-de">Hoá đơn {invoiceLabel(h.form)}</div>}
      {h.xong && <div className="alert alert-ok">{h.xong.text} {onMo && <button type="button" className="btn btn-xs" onClick={() => onMo(h.xong!.id)}>Mở hoá đơn</button>}</div>}
      {daCo && !h.xong && (
        <div className="alert alert-warn">
          <b>Hoá đơn này đã có trên phần mềm:</b> {daCo.label} · {SOURCE_LABEL[daCo.source as keyof typeof SOURCE_LABEL] ?? daCo.source} · tổng {vnd(daCo.total)}.
          {daCo.lech.length ? <div>Khác với bản này: {daCo.lech.join('; ')}.</div> : <div>Thông tin khớp với bản đã có.</div>}
          <div className="dai-nut">
            <button type="button" className="btn btn-sm btn-primary" disabled={h.dangGhi} title={h.dangGhi ? 'Đang đính tệp — đợi giây lát' : 'Đính PDF / ảnh này vào hoá đơn đã có, không tạo hoá đơn mới'} onClick={onGan}>Đính tệp này vào hoá đơn đã có</button>
            {onMo && <button type="button" className="btn btn-sm" onClick={() => onMo(daCo.id)}>Mở hoá đơn đã có</button>}
          </div>
        </div>
      )}
      {h.de.nguoiMuaSai && <div className="alert alert-bad">{h.de.nguoiMuaSai}</div>}
      {(h.de.doc.doTinCay !== 'cao' || h.de.doc.ghiChu.length > 0) && !khoa && (
        <div className="alert alert-warn dai-ai-luu-y">
          <b>{h.de.doc.doTinCay === 'thap' ? 'Bản chụp khó đọc — kiểm kỹ từng số.' : h.de.doc.doTinCay === 'trung_binh' ? 'AI chưa chắc chắn ở vài chỗ.' : 'AI lưu ý:'}</b> {h.de.doc.ghiChu.join('; ')}
        </div>
      )}
      <div className="dai-luoi">
        <label className="dai-o dai-o-2"><span>Nhà cung cấp</span>
          {h.ncc || !h.taoNcc
            ? <PartnerPicker kind="supplier" value={h.ncc} disabled={khoa} onChange={(v) => onSua((y) => ({ ...y, ncc: v, taoNcc: false, form: { ...y.form, partnerCode: v } }))} placeholder="Chọn NCC…" />
            : <div className="dai-ncc-moi">NCC mới: <b>{h.form.sellerName || h.de.doc.nguoiBan.ten}</b> · MST {h.form.sellerTaxCode} — tạo khi ghi
              {!khoa && <button type="button" className="btn btn-xs" onClick={() => onSua((y) => ({ ...y, taoNcc: false }))}>Chọn NCC có sẵn</button>}</div>}
          {!h.ncc && !h.taoNcc && !khoa && !h.de.nccUngVien.length && <button type="button" className="btn btn-xs" style={{ marginTop: 3 }} onClick={() => onSua((y) => ({ ...y, taoNcc: true }))}>Tạo NCC mới theo MST</button>}
          {!!h.de.nccUngVien.length && !h.ncc && <span className="muted" style={{ fontSize: 12 }}>MST trùng nhiều đối tượng: {h.de.nccUngVien.map((x) => x.code).join(', ')} — chọn một</span>}
        </label>
        {TRUONG.map((f) => {
          const goc = String(ai[f.k] ?? ''); const v = String(h.form[f.k] ?? '');
          return (
            <label key={f.k} className={`dai-o${f.rong ? ' dai-o-2' : ''}${goc !== v ? ' dai-da-sua' : ''}`} title={goc !== v ? `AI đọc: ${goc || '(trống)'}` : undefined}><span>{f.ten}</span>
              {f.k === 'date'
                ? <NgayInput className="input" disabled={khoa} title={khoa ? 'Hoá đơn đã ghi — sửa ở màn chi tiết hoá đơn (Mở hoá đơn)' : undefined} value={v} onChange={(e) => dat(f.k, e.target.value)} />
                : <input className={`input${f.so ? ' num' : ''}`} type="text" disabled={khoa} title={khoa ? 'Hoá đơn đã ghi — sửa ở màn chi tiết hoá đơn (Mở hoá đơn)' : undefined} value={f.so ? (v ? Number(v).toLocaleString('vi-VN') : '') : v}
                  onChange={(e) => dat(f.k, f.so ? so(e.target.value) : f.k === 'series' ? e.target.value.toUpperCase() : e.target.value)} />}
            </label>
          );
        })}
      </div>
      {!!canhBao.length && !khoa && !daCo && <div className="mh-warn dai-canh-bao">{canhBao.join(' · ')}</div>}
      <BangDongHoaDon lines={h.form.lines} partnerCode={h.ncc} docDate={h.form.date} readOnly={khoa || Boolean(daCo)} onChange={suaDong} />
      {h.loi && <div className="alert alert-bad">{h.loi}</div>}
      {!khoa && !daCo && (
        <div className="dai-nut dai-nut-ghi">
          <button type="button" className="btn btn-primary" disabled={h.dangGhi || Boolean(h.de.nguoiMuaSai) || !t.base64} title={h.de.nguoiMuaSai ? 'Người mua không phải đơn vị mình' : 'Ghi hoá đơn, đính kèm tệp gốc'} onClick={onGhi}>{h.dangGhi ? 'Đang ghi…' : 'Ghi hoá đơn'}</button>
          <span className="muted">Ô viền vàng là ô bạn đã sửa so với AI đọc — phần mềm ghi lại để AI đọc đúng hơn lần sau.</span>
        </div>
      )}
    </div>
  );
}
