/** Dùng chung cho các màn quản trị bán lẻ (NT-BH-008): bảng tham số kỳ / chi nhánh, gọi API module, nhãn trạng thái. */
import { useState, type ReactNode } from 'react';
import { BranchCheckList, FilterLayout, PeriodField, useApi, useQuery } from '@bizcity/ui-kit';

export const M = '/api/v1/m/pos';

const vnToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export type Range = { from: string; to: string; branches: string };

/** Tham số đang sửa (bảng bên trái) và tham số đã áp (bấm Tìm kiếm) — như màn báo cáo Core. Mặc định: hôm nay, mọi chi nhánh. */
export function useRange(extra: Record<string, string> = {}) {
  const today = vnToday();
  const [draft, setDraft] = useState<Range & Record<string, string>>({ from: today, to: today, branches: '', ...extra });
  const [applied, setApplied] = useState(draft);
  return { draft, setDraft, applied, apply: () => setApplied(draft) };
}

/** Khung trang danh sách / báo cáo: bảng tham số (kỳ, chi nhánh, ô riêng của màn) + nội dung. */
// [2026-12-07 10:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-097 G1: `ghim` (luôn ghim bảng lọc bên trái) + `side` (số liệu tổng dưới nút Tìm kiếm) cho các thẻ BH18; màn khác không truyền → như cũ (đóng góp)
export function RangeLayout({ r, id, children, more, ghim, side }: { r: ReturnType<typeof useRange>; id: string; children: ReactNode; more?: ReactNode; ghim?: boolean; side?: ReactNode }) {
  return (
    <FilterLayout
      ghim={ghim}
      side={side}
      onSearch={r.apply}
      boThamSo={{ value: r.draft, onApply: ((v: Range) => r.setDraft({ ...r.draft, ...v })) as never, id }}
      filters={(
        <>
          <PeriodField from={r.draft.from} to={r.draft.to} onChange={(from, to) => r.setDraft({ ...r.draft, from, to })} />
          <BranchCheckList value={r.draft.branches} onChange={(branches) => r.setDraft({ ...r.draft, branches })} />
          {more}
        </>
      )}
    >
      {children}
    </FilterLayout>
  );
}

/** Một số liệu tổng ở cột trái (NT-BH-097): nhãn, số, màu cảnh báo, chú thích rê chuột, bấm được nếu có `onClick`. */
export type SideStat = { key: string; label: string; value: number | null | undefined; tone?: 'ok' | 'warn' | 'bad' | 'info'; hint?: string; sub?: string; onClick?: () => void; active?: boolean };
const TONE_COLOR: Record<string, string> = { bad: '#e5484d', warn: '#f0901d', info: '#3b82c4', ok: 'var(--brand-500, #2f7d5b)' };
const fmtStat = (v: number | null | undefined) => (v === null || v === undefined ? '…' : new Intl.NumberFormat('vi-VN').format(v));

/**
 * Số liệu tổng xếp dọc ở cột trái (NT-BH-097 G1): thay hàng thẻ ngang chiếm nửa màn; vừa bảng lọc 240px.
 * Viền trái theo màu cảnh báo như thẻ số liệu của Core; số đỏ khi tone `bad` và khác 0.
 */
export function SideStats({ items, title }: { items: SideStat[]; title?: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {title && <b style={{ fontSize: 12, color: 'var(--ink-700)' }}>{title}</b>}
      {items.map((k) => (
        <button key={k.key} type="button" title={k.hint ?? k.label} onClick={k.onClick} disabled={!k.onClick}
          style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 0, width: '100%', padding: '4px 8px', border: '1px solid var(--line)', borderLeft: `4px solid ${TONE_COLOR[k.tone ?? 'ok']}`,
            borderRadius: 6, background: k.active ? 'var(--brand-50, #eef6f1)' : 'var(--surface)', color: 'var(--ink-900)', font: 'inherit', textAlign: 'left', cursor: k.onClick ? 'pointer' : 'default' }}>
          <small style={{ fontSize: 11.5, color: 'var(--ink-500)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>{k.label}</small>
          <b style={{ fontSize: 15, fontVariantNumeric: 'tabular-nums', color: k.tone === 'bad' && k.value ? '#d93036' : undefined }}>{fmtStat(k.value)}</b>
          {k.sub && <em style={{ fontStyle: 'normal', fontSize: 11, color: 'var(--ink-500)' }}>{k.sub}</em>}
        </button>
      ))}
    </div>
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

export const time = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
export const vnd = (n: number | null | undefined) => (n === null || n === undefined ? '' : new Intl.NumberFormat('vi-VN').format(n));
