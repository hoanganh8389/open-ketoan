// [2026-12-03 06:00 PM Nguyễn Văn Thủy] MH22 — kỳ như các màn khác (đầu tháng đến nay, cả tháng, quý, năm… + từ ngày – đến ngày),
// mở màn nhớ kỳ lần trước, lần đầu tự lấy tháng có hoá đơn mới nhất; một nút Bộ lọc gọn cho các điều kiện ít dùng (đóng góp)
/**
 * KỲ + BỘ LỌC MH22
 *   Kỳ      chọn sẵn (dùng chung danh sách kỳ của phần mềm) hoặc gõ từ ngày – đến ngày (tự thành "Tuỳ chọn")
 *           nhớ ở trình duyệt: kỳ chọn sẵn thì lần sau tính lại theo hôm nay; khoảng ngày tự gõ thì giữ nguyên
 *   Bộ lọc  loại (hàng / dịch vụ), trạng thái hoá đơn, kết quả kiểm tra, có PDF, nguồn, khoảng tổng tiền — mỗi điều kiện một dòng
 */
import { useEffect, useRef, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { PERIOD_PRESETS, presetOf } from '@/lib/format';
import { SOURCE_LABEL, type InvoiceRow } from './api';
import { NgayInput } from '@/components/NgayInput';

/* ------------------------------------------------------------------ kỳ */

const KHOA_KY = 'ketoan.mh22.ky';
export interface Ky { from: string; to: string }
const pad = (n: number) => String(n).padStart(2, '0');
/** Cả tháng chứa ngày d (yyyy-mm-dd); tháng hiện tại thì tới hôm nay. */
export function thangCua(d: string): Ky {
  const [y, m] = d.split('-').map(Number) as [number, number];
  const dau = `${y}-${pad(m)}-01`;
  const cuoi = `${y}-${pad(m)}-${pad(new Date(y, m, 0).getDate())}`;
  const hom = PERIOD_PRESETS.find((p) => p.key === 'this-month')!.range();
  return hom[0] === dau ? { from: hom[0], to: hom[1] } : { from: dau, to: cuoi };
}
/** Kỳ đã nhớ: kỳ chọn sẵn tính lại theo hôm nay; khoảng tự gõ giữ nguyên. null = chưa từng chọn. */
export function kyDaNho(): Ky | null {
  try {
    const v = JSON.parse(localStorage.getItem(KHOA_KY) ?? 'null') as { preset?: string; from?: string; to?: string } | null;
    const p = v?.preset ? PERIOD_PRESETS.find((x) => x.key === v.preset) : undefined;
    if (p) { const [from, to] = p.range(); return { from, to }; }
    return v?.from && v.to ? { from: v.from, to: v.to } : null;
  } catch { return null; } // nuot-loi: không đọc được bộ nhớ trình duyệt → coi như chưa chọn, tự lấy tháng có hoá đơn mới nhất
}
// [2026-12-15 01:25 AM Võ Hoàng] PHASE-047 S047-32 — xuất nhoKy: MH22 dùng ô kỳ chung của ThanhDanhSach mà vẫn nhớ kỳ đã chọn (đóng góp)
export function nhoKy(k: Ky) {
  const preset = presetOf(k.from, k.to);
  try { localStorage.setItem(KHOA_KY, JSON.stringify(preset ? { preset } : k)); } catch { /* nuot-loi: chế độ riêng tư — lần sau tự chọn lại */ }
}

export function ChonKy({ ky, onChange }: { ky: Ky; onChange: (k: Ky) => void }) {
  const doi = (k: Ky) => { nhoKy(k); onChange(k); };
  const preset = presetOf(ky.from, ky.to);
  return (
    <div className="hd-ky-nhom" title="Kỳ theo ngày hoá đơn">
      <select className="select input hd-ky" value={preset} onChange={(e) => { const p = PERIOD_PRESETS.find((x) => x.key === e.target.value); if (p) { const [from, to] = p.range(); doi({ from, to }); } }}>
        {/* [2026-12-14 11:22 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-19: dấu để dòng tóm tắt bỏ qua ô này */}
        <option value="" data-khong-tom-tat="">Tuỳ chọn</option>
        {PERIOD_PRESETS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
      </select>
      <NgayInput className="input hd-ngay" value={ky.from} max={ky.to || undefined} onChange={(e) => e.target.value && doi({ ...ky, from: e.target.value })} title="Từ ngày hoá đơn" />
      <span className="muted">–</span>
      <NgayInput className="input hd-ngay" value={ky.to} min={ky.from || undefined} onChange={(e) => e.target.value && doi({ ...ky, to: e.target.value })} title="Đến ngày hoá đơn" />
    </div>
  );
}

/* ------------------------------------------------------------------ bộ lọc thêm */

export interface BoLoc { loai: string; ttHd: string; kiem: string; tep: string; nguon: string; tienTu: string; tienDen: string }
export const BO_LOC_TRONG: BoLoc = { loai: '', ttHd: '', kiem: '', tep: '', nguon: '', tienTu: '', tienDen: '' };

const tthaiOf = (r: InvoiceRow) => Number(((r.data?.gdt ?? {}) as { tthai?: unknown }).tthai);
const so = (s: string) => { const n = Number(s.replace(/[.\s]/g, '').replace(',', '.')); return s.trim() && Number.isFinite(n) ? n : null; };

export function hopBoLoc(r: InvoiceRow, b: BoLoc): boolean {
  if (b.loai && r.phanLoai !== b.loai) return false;
  if (b.ttHd) {
    const t = tthaiOf(r); const huy = r.status === 'cancelled' || [4, 5, 6].includes(t);
    const k = huy ? 'bi' : t === 2 ? 'thay_the' : t === 3 ? 'dieu_chinh' : 'moi';
    if (k !== b.ttHd) return false;
  }
  if (b.kiem && r.kiemTra !== b.kiem) return false;
  if (b.tep === 'co_pdf' && !r.pdf) return false;
  if (b.tep === 'chua_pdf' && r.pdf) return false;
  if (b.nguon && r.source !== b.nguon) return false;
  const tu = so(b.tienTu), den = so(b.tienDen);
  if (tu !== null && Number(r.total) < tu) return false;
  if (den !== null && Number(r.total) > den) return false;
  return true;
}
const soDieuKien = (b: BoLoc) => Object.values(b).filter((v) => v.trim()).length;

const DONG: { k: keyof BoLoc; ten: string; chon: [string, string][] }[] = [
  { k: 'loai', ten: 'Loại', chon: [['hang', 'Hàng hoá'], ['dich_vu', 'Dịch vụ']] },
  { k: 'ttHd', ten: 'Trạng thái HĐ', chon: [['moi', 'Hoá đơn mới'], ['thay_the', 'Hoá đơn thay thế'], ['dieu_chinh', 'Hoá đơn điều chỉnh'], ['bi', 'Bị thay thế / điều chỉnh / huỷ']] },
  { k: 'kiem', ten: 'Kiểm tra', chon: [['hop_le', 'Hợp lệ'], ['can_xem', 'Cần xem'], ['khong_hop_le', 'Không hợp lệ']] },
  { k: 'tep', ten: 'Bản PDF', chon: [['co_pdf', 'Có PDF người bán'], ['chua_pdf', 'Chưa có PDF']] },
  { k: 'nguon', ten: 'Nguồn', chon: Object.entries(SOURCE_LABEL).map(([k, v]) => [k, k === 'api' ? 'Cơ quan thuế / XML' : v]) },
];

export function NutBoLoc({ value, onChange }: { value: BoLoc; onChange: (b: BoLoc) => void }) {
  const [mo, setMo] = useState(false);
  const goc = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!mo) return;
    const dong = (e: MouseEvent) => { if (goc.current && !goc.current.contains(e.target as Node)) setMo(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMo(false); };
    document.addEventListener('mousedown', dong); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', dong); document.removeEventListener('keydown', esc); };
  }, [mo]);
  const n = soDieuKien(value);
  const dat = (k: keyof BoLoc, v: string) => onChange({ ...value, [k]: v });
  return (
    <div className="hd-boloc" ref={goc}>
      <button type="button" className={`btn btn-sm${n ? ' hd-boloc-co' : ''}`} aria-expanded={mo} onClick={() => setMo((x) => !x)} title="Lọc thêm: loại, trạng thái hoá đơn, kiểm tra, PDF, nguồn, khoảng tiền">
        <SlidersHorizontal size={14} /> Bộ lọc{n ? <span className="hd-boloc-so">{n}</span> : null}
      </button>
      {mo && (
        <div className="hd-boloc-hop" role="dialog" aria-label="Bộ lọc hoá đơn">
          {DONG.map((d) => (
            <label key={d.k} className="hd-boloc-dong"><span>{d.ten}</span>
              <select className="select input" value={value[d.k]} onChange={(e) => dat(d.k, e.target.value)}>
                <option value="">Tất cả</option>
                {d.chon.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
              </select>
            </label>
          ))}
          <div className="hd-boloc-dong"><span>Tổng tiền</span>
            <span className="hd-boloc-tien">
              <input className="input" inputMode="numeric" placeholder="Từ" value={value.tienTu} onChange={(e) => dat('tienTu', e.target.value)} />
              <span className="muted">–</span>
              <input className="input" inputMode="numeric" placeholder="Đến" value={value.tienDen} onChange={(e) => dat('tienDen', e.target.value)} />
            </span>
          </div>
          <div className="hd-boloc-chan">
            <button type="button" className="btn btn-sm" disabled={!n} title={n ? 'Bỏ mọi điều kiện lọc thêm' : 'Chưa có điều kiện nào'} onClick={() => onChange(BO_LOC_TRONG)}>Bỏ lọc</button>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => setMo(false)}>Xong</button>
          </div>
        </div>
      )}
    </div>
  );
}
