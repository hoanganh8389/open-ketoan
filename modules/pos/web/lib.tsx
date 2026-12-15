/** Dùng chung cho các màn quản trị bán lẻ (NT-BH-008): bảng tham số kỳ / chi nhánh, gọi API module, nhãn trạng thái. */
import { createContext, useContext, useState, type ReactNode } from 'react';
import { BranchCheckList, BranchTreeCheck, FilterLayout, PeriodField, useApi, useBoLoc, useQuery } from '@ketoan/ui-kit';
import { nhanMucChon, type MucChon } from './screens/khuyen-mai/muc-chon';

export const M = '/api/v1/m/pos';

export const vnToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export type Range = { from: string; to: string; branches: string };

// [2026-12-15 07:46 AM Võ Hoàng] PHASE-047 — S047-37: kỳ mặc định của màn danh sách = tháng hiện tại (BIZCITY-EXTENSION §3g) — `useRange({ ...kyThang(), ...ô lọc })` (đóng góp)
/** Kỳ tháng hiện tại theo giờ Việt Nam: từ ngày 1 tới hôm nay. */
export const kyThang = (): { from: string; to: string } => { const d = vnToday(); return { from: `${d.slice(0, 8)}01`, to: d }; };

/** Tham số đang sửa (bảng bên trái) và tham số đã áp (bấm Tìm kiếm) — như màn báo cáo Core. Mặc định: hôm nay, mọi chi nhánh. */
export function useRange(extra: Record<string, string> = {}) {
  const today = vnToday();
  const [draft, setDraft] = useState<Range & Record<string, string>>({ from: today, to: today, branches: '', ...extra });
  const [applied, setApplied] = useState(draft);
  // [2026-12-14 09:25 AM Võ Hoàng] NGHIEM-THU — NT-BH-123: `go` = đổi bộ lọc và tìm ngay (nút "xem ngày này" của cảnh báo BH27) (đóng góp)
  const go = (p: Partial<Range> & Record<string, string>) => { const n = { ...draft, ...p }; setDraft(n); setApplied(n); };
  return { draft, setDraft, applied, apply: () => setApplied(draft), go };
}

// [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-35: bố cục chung như MH11 (ThanhDanhSach qua ui-kit) — nối useRange với thanh danh sách (đóng góp)
/**
 * Nối `useRange` với `ThanhDanhSach`: Kỳ / Chi nhánh đổi là lọc ngay (`r.go`); ô lọc riêng của màn (`macDinh` = khoá + giá trị mặc định)
 * nằm trong ngăn Bộ lọc, bấm Lọc mới áp. Dùng: `const t = useLocThanh(r, {...}); <ThanhDanhSach ky={t.ky} chiNhanh={t.chiNhanh} boLoc={t.bl.boLoc(<…/>)} />`.
 */
export function useLocThanh<T extends Record<string, string>>(r: ReturnType<typeof useRange>, macDinh: T) {
  const a = r.applied;
  const dangAp = Object.fromEntries(Object.keys(macDinh).map((k) => [k, a[k] ?? macDinh[k]])) as T;
  const bl = useBoLoc(dangAp, (v) => r.go(v), macDinh);
  return {
    bl,
    ky: { from: a.from, to: a.to, onChange: (from: string, to: string) => r.go({ from, to }) },
    chiNhanh: { value: a.branches, onChange: (branches: string) => r.go({ branches }) },
  };
}

/** Khung trang danh sách / báo cáo: bảng tham số (kỳ, chi nhánh, ô riêng của màn) + nội dung. */
// [2026-12-07 10:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-097 G1: `ghim` (luôn ghim bảng lọc bên trái) + `side` (số liệu tổng dưới nút Tìm kiếm) cho các thẻ BH18; màn khác không truyền → như cũ (đóng góp)
// [2026-12-07 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-099 B5: ô đầu bảng lọc (vd ô chọn Báo cáo của thẻ Báo cáo BH18) qua ngữ cảnh — màn báo cáo không phải sửa (đóng góp)
/** Ô đặt trên cùng bảng lọc của mọi RangeLayout bên trong (thẻ Báo cáo BH18 đặt ô chọn báo cáo). Ngoài Provider → không có gì. */
export const DauBangLoc = createContext<ReactNode>(null);

export function RangeLayout({ r, id, children, more, ghim, side, tenCot }: { r: ReturnType<typeof useRange>; id: string; children: ReactNode; more?: ReactNode; ghim?: boolean; side?: ReactNode; tenCot?: string }) {
  const dau = useContext(DauBangLoc);
  // [2026-12-07 01:27 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B7: thẻ BH18 (`ghim`) → cột trái chỉ có ô chọn + số tổng dạng chữ; bộ lọc ở thanh ngang (Tìm kiếm · In · Tất cả bộ lọc) (đóng góp)
  // [2026-12-07 03:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8: Kỳ + Chi nhánh lên đầu cột trái (cùng giá trị bảng lọc, Tìm kiếm mới áp); ngăn kéo chỉ còn ô lọc riêng (đóng góp)
  const kyCn = (
    <>
      <PeriodField from={r.draft.from} to={r.draft.to} onChange={(from, to) => r.setDraft({ ...r.draft, from, to })} />
      {ghim ? (
        <ChiNhanhGon value={r.draft.branches} onChange={(branches) => r.setDraft({ ...r.draft, branches })} />
      ) : <BranchCheckList value={r.draft.branches} onChange={(branches) => r.setDraft({ ...r.draft, branches })} />}
    </>
  );
  return (
    <FilterLayout
      // NT-BH-099 B8 (8, 9): Kỳ + Chi nhánh là ô lọc đầu cột trái (khung chung đặt Tìm kiếm · In · Bộ lọc khác ngay dưới, bỏ thanh lọc ngang)
      cotTrai={ghim ? <>{dau}{side}</> : undefined}
      locTrai={ghim ? kyCn : undefined}
      {...(ghim ? { tenCotTrai: tenCot ?? 'Chọn xem' } : {})}
      onSearch={r.apply}
      boThamSo={{ value: r.draft, onApply: ((v: Range) => r.setDraft({ ...r.draft, ...v })) as never, id }}
      filters={(
        <>
          {!ghim && dau}
          {!ghim && kyCn}
          {more}
        </>
      )}
    >
      {children}
    </FilterLayout>
  );
}

/** Chi nhánh ở cột trái (NT-BH-099 B8): một dòng "Chi nhánh: Tất cả / n chi nhánh", bấm mở danh sách tích chọn (luôn dựng, chỉ ẩn). */
function ChiNhanhGon({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [mo, setMo] = useState(false);
  const n = value && value !== '-' ? value.split(',').filter(Boolean).length : 0;
  const tomTat = value === '-' ? 'chưa chọn' : n ? `${n} chi nhánh` : 'Tất cả';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <button type="button" className="btn btn-sm" aria-expanded={mo} onClick={() => setMo((x) => !x)} title={n ? value : 'Bấm để chọn chi nhánh'}
        style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
        <span>Chi nhánh: <b>{tomTat}</b></span><span>{mo ? '▴' : '▾'}</span>
      </button>
      {/* NT-BH-099 B8 (12): cây theo sơ đồ tổ chức, chỉ chi nhánh trong phạm vi người dùng */}
      <div style={mo ? undefined : { display: 'none' }}><BranchTreeCheck value={value} onChange={onChange} /></div>
    </div>
  );
}

// [2026-12-07 04:20 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8 (5): bớt chữ trên màn — đoạn giải thích dài thành chú thích rê chuột (đóng góp)
/** Chú thích rê chuột thay đoạn giải thích dài: chỉ hiện "ⓘ nhãn", rê chuột xem đủ. */
// [2026-12-07 07:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8 (14): nút Dừng nền đỏ chữ trắng dùng chung (form chương trình, danh sách + chi tiết CTKM) (đóng góp)
/** Kiểu nút Dừng: nền đỏ (var(--bad)), chữ trắng — đặt cùng lớp `btn btn-danger`. */
export const KIEU_NUT_DUNG = { background: 'var(--bad)', borderColor: 'var(--bad)', color: '#fff' } as const;

export function GoiY({ text, nhan = 'Cách tính' }: { text: string; nhan?: string }) {
  return <span className="muted" title={text} style={{ cursor: 'help', fontSize: 12 }}>ⓘ {nhan}</span>;
}

/** Một số liệu tổng ở cột trái (NT-BH-097): nhãn, số, màu cảnh báo, chú thích rê chuột, bấm được nếu có `onClick`. */
export type SideStat = { key: string; label: string; value: number | null | undefined; tone?: 'ok' | 'warn' | 'bad' | 'info'; hint?: string; sub?: string; onClick?: () => void; active?: boolean };
const TONE_COLOR: Record<string, string> = { bad: '#e5484d', warn: '#f0901d', info: '#3b82c4', ok: 'var(--brand-500, #2f7d5b)' };
const fmtStat = (v: number | null | undefined) => (v === null || v === undefined ? '…' : new Intl.NumberFormat('vi-VN').format(v));

// [2026-12-07 01:27 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B7: số tổng là dòng chữ gọn "nhãn … số" (không khung thẻ); màu cảnh báo chỉ ở chữ số (đóng góp)
/** Số liệu tổng ở cột trái: mỗi dòng "nhãn …… số", không khung; số đỏ / cam theo `tone`; rê chuột xem cách tính. */
export function SideStats({ items, title }: { items: SideStat[]; title?: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {title && <b style={{ fontSize: 12, color: 'var(--ink-700)' }}>{title}</b>}
      {items.map((k) => (
        <div key={k.key} title={k.hint ?? k.label} onClick={k.onClick} role={k.onClick ? 'button' : undefined}
          style={{ display: 'flex', alignItems: 'baseline', gap: 6, fontSize: 12.5, lineHeight: '20px', cursor: k.onClick ? 'pointer' : 'default', fontWeight: k.active ? 600 : undefined }}>
          <span style={{ color: 'var(--ink-600, #555)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{k.label}</span>
          <span style={{ flex: 1, borderBottom: '1px dotted var(--line, #ccc)', transform: 'translateY(-3px)', minWidth: 8 }} />
          <b style={{ fontVariantNumeric: 'tabular-nums', color: k.value && (k.tone === 'bad' || k.tone === 'warn') ? TONE_COLOR[k.tone] : undefined }}>{fmtStat(k.value)}</b>
          {k.sub && <em style={{ fontStyle: 'normal', fontSize: 11, color: 'var(--ink-500)' }}>{k.sub}</em>}
        </div>
      ))}
    </div>
  );
}

export type { MucChon } from './screens/khuyen-mai/muc-chon';
/** Ô chọn xổ xuống (ngăn Bộ lọc của thanh danh sách, cột trái báo cáo): mục có cảnh báo tô chữ đỏ / cam. */
// [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-35: `ngang` — nhãn và ô chọn trên một dòng (đặt ở `trai` của ThanhDanhSach); không truyền → như cũ (đóng góp)
// [2026-12-15 07:46 AM Võ Hoàng] PHASE-047 — S047-37: bỏ `ngang`: ô chọn không đặt trên thanh nữa (§3g) — dùng trong ngăn Bộ lọc (`value` / `onChange` nối `bl.nhap` / `bl.dat`) hoặc cột trái báo cáo (đóng góp)
export function ChonMuc({ label, value, items, onChange, title }: { label: string; value: string; items: MucChon[]; onChange: (key: string) => void; title?: string }) {
  const cur = items.find((m) => m.key === value);
  const mau = (m?: MucChon) => (m && m.count && (m.tone === 'bad' || m.tone === 'warn') ? TONE_COLOR[m.tone] : undefined);
  return (
    <label className="rp-field" title={title ?? cur?.hint} style={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 2 }}>
      <span style={{ fontWeight: 600, fontSize: 12 }}>{label}</span>
      <select className="select input" value={value} onChange={(e) => onChange(e.target.value)} style={{ color: mau(cur), width: '100%' }}>
        {items.map((m) => <option key={m.key} value={m.key} title={m.hint} style={{ color: mau(m) ?? 'var(--ink-900, #111)' }}>{nhanMucChon(m)}</option>)}
      </select>
    </label>
  );
}

/** Ô nhập trong bảng tham số (cùng lớp CSS ô của Core). */
export function SideInput({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <label className="rp-field">
      <span>{label}</span>
      <input className="input" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export type Page<T> = { data: T; meta?: { total?: number; sums?: Record<string, number> } };

/** Đọc có meta (tổng của cả kết quả lọc). Tham số rỗng không gửi. */
export function usePage<T>(key: string, path: string, query: Record<string, string | number>) {
  const api = useApi();
  const q = Object.fromEntries(Object.entries(query).filter(([, v]) => v !== '' && v !== undefined));
  return useQuery({ queryKey: ['pos-admin', key, q], queryFn: () => api.getPage<T>(`${M}${path}`, q) as Promise<Page<T>> });
}

export const ORDER_STATUS: Record<string, { label: string; tone: string }> = {
  completed: { label: 'Hoàn tất', tone: 'ok' }, awaiting_payment: { label: 'Chờ trả tiền', tone: 'warn' }, cancelled: { label: 'Đã huỷ', tone: 'gray' },
};
export const DOC_STATUS: Record<string, { label: string; tone: string }> = {
  posted: { label: 'Đã ghi sổ', tone: 'ok' }, pending: { label: 'Chờ duyệt', tone: 'warn' }, pending_cancel: { label: 'Chờ huỷ', tone: 'warn' },
  failed: { label: 'Lỗi ghi sổ', tone: 'bad' }, held: { label: 'Đang giữ', tone: 'warn' },
};
// [2026-11-25 06:30 PM Võ Hoàng] NT-BH-034 — badge "Quà" dùng chung cho dòng hàng tặng (BH13, hồ sơ khách) (đóng góp)
/** Dấu dòng quà (hàng tặng 0đ theo khuyến mại / đổi điểm) — nổi bật trong bảng dòng hàng. */
export function GiftBadge() {
  return <span className="badge badge-info" title="Hàng tặng (quà) — 0đ theo khuyến mại hoặc đổi điểm">🎁 Quà</span>;
}

export function Badge({ map, value }: { map: Record<string, { label: string; tone: string }>; value: string }) {
  const m = map[value] ?? { label: value || '—', tone: 'gray' };
  return <span className={`badge badge-${m.tone}`}>{m.label}</span>;
}

// [2026-12-07 11:40 AM Võ Hoàng] NGHIEM-THU — NT-BH-098 H2: ngày dd/mm/yyyy, ngày giờ dd/mm/yyyy HH:mm theo giờ Việt Nam (cùng luật hàm date / dateTime của Core — module không import apps/web) (đóng góp)
const VN_MS = 7 * 3600 * 1000;
const p2 = (n: number) => String(n).padStart(2, '0');
/** Phần ngày giờ giờ Việt Nam: `YYYY-MM-DD` giữ nguyên ngày; có giờ không múi giữ nguyên chữ số; có múi (`Z`, `+07:00`) đổi về giờ Việt Nam. */
function phanVN(v: string | null | undefined): { y: number; m: number; d: number; hh: number; mi: number; gio: boolean } | null {
  if (!v) return null;
  const s = String(v).trim();
  const a = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (a) return { y: +a[1]!, m: +a[2]!, d: +a[3]!, hh: 0, mi: 0, gio: false };
  const b = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(s);
  if (b) return { y: +b[1]!, m: +b[2]!, d: +b[3]!, hh: +b[4]!, mi: +b[5]!, gio: true };
  if (!/^\d{4}-\d{2}-\d{2}T/.test(s)) return null;
  const t = new Date(s).getTime();
  if (!Number.isFinite(t)) return null;
  const x = new Date(t + VN_MS);
  return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate(), hh: x.getUTCHours(), mi: x.getUTCMinutes(), gio: true };
}
/** Ngày dd/mm/yyyy (giờ Việt Nam); không phải ngày → giữ nguyên chữ. */
export const ngay = (v: string | null | undefined): string => { const p = phanVN(v); return p ? `${p2(p.d)}/${p2(p.m)}/${p.y}` : (v ?? ''); };
/** Ngày giờ dd/mm/yyyy HH:mm (giờ Việt Nam, 24 giờ, không giây); chỉ có ngày → dd/mm/yyyy. */
export const time = (iso: string | null | undefined): string => {
  const p = phanVN(iso);
  if (!p) return iso ?? '';
  return p.gio ? `${p2(p.d)}/${p2(p.m)}/${p.y} ${p2(p.hh)}:${p2(p.mi)}` : `${p2(p.d)}/${p2(p.m)}/${p.y}`;
};
/** Kỳ cho tiêu đề Excel / dòng chú thích: "01/12/2026 – 07/12/2026"; thiếu một đầu thì chỉ ghi đầu có. */
export const ky = (from?: string | null, to?: string | null): string => [from, to].filter(Boolean).map((x) => ngay(x)).join(' – ');
export const vnd = (n: number | null | undefined) => (n === null || n === undefined ? '' : new Intl.NumberFormat('vi-VN').format(n));
