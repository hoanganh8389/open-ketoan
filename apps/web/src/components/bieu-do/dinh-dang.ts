// [2026-12-12 Nguyễn Văn Thủy] BIEU-DO — định dạng số cho thẻ biểu đồ: tiền gọn (₫ 847 Tr, ₫ 23,72 tỷ, ₫ 258K), số kiểu Việt Nam (đóng góp)
const vi = (v: number, d = 0) => v.toLocaleString('vi-VN', { minimumFractionDigits: 0, maximumFractionDigits: d });

/** Số kiểu Việt Nam: 3.284 · 12,4. */
export const so = (v: number | null | undefined, d = 0) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : vi(v, d));

/** Tiền gọn, tách phần số và đơn vị để in đơn vị nhỏ hơn như mẫu: { so: '23,72', dv: 'tỷ' }. */
export function tienTach(v: number): { so: string; dv: string } {
  const a = Math.abs(v);
  if (a >= 1e9) return { so: vi(v / 1e9, 2), dv: 'tỷ' };
  if (a >= 1e6) return { so: vi(v / 1e6, a >= 1e8 ? 0 : 1), dv: 'Tr' };
  if (a >= 1e3) return { so: vi(v / 1e3, a >= 1e5 ? 0 : 1), dv: 'K' };
  return { so: vi(v), dv: '' };
}
/** "₫ 847 Tr". */
export const tien = (v: number | null | undefined) => {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  const t = tienTach(v);
  return `₫ ${t.so}${t.dv === 'K' ? 'K' : t.dv ? ` ${t.dv}` : ''}`;
};
/** "+18,4%" / "−11,2%". */
export const phanTram = (v: number | null | undefined, dau = true) => (v === null || v === undefined ? '—' : `${dau && v > 0 ? '+' : v < 0 ? '−' : ''}${vi(Math.abs(v), 1)}%`);
/** dd/mm/yyyy từ yyyy-mm-dd. */
export const ngayVN = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
/** Hai chữ đầu của tên (ô màu cạnh tên nhãn). */
export const chuDau = (ten: string) => {
  const t = ten.replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).filter(Boolean);
  return ((t[0]?.[0] ?? '') + (t.length > 1 ? t[1]![0] : t[0]?.[1] ?? '')).toUpperCase() || '?';
};
/** Bảng màu nhãn / kênh / vùng theo đúng thứ tự của mẫu (không đổi màu khi đổi lọc: màu theo thứ hạng hiện trên thẻ). */
export const MAU = ['#0F766E', '#0891B2', '#7C3AED', '#DB2777', '#CA8A04', '#64748B'] as const;

/** Ngày tồn: quá 999 ngày (hàng gần như không bán) hiện "> 999" cho dễ đọc. */
export const ngayTon = (v: number | null | undefined) => (v === null || v === undefined ? '—' : v > 999 ? '> 999' : so(v));
