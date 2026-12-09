// [2026-12-09 kiennt] NT-MH-052 — lấy lại từ nhánh giao diện khung (NT-MH-039 / NT-MH-048), lần gộp dev 08/12 làm rơi phần phiếu mua gắn vào (đóng góp)
// [2026-12-02 01:37 PM kiennt] NT-MH-039 — ô gắn thêm của thanh mép phải: màn đang mở (vd phiếu mua) gắn một bảng riêng vào thanh (đóng góp)
// [2026-12-04 kiennt] NT-MH-048 — một màn gắn được nhiều nút (cùng `nhom`), mỗi nút có biểu tượng riêng (vd phiếu mua: Trợ lý mua hàng + Lịch sử phiếu) (đóng góp)
/**
 * Ô GẮN THÊM CỦA THANH MÉP PHẢI
 *  - Màn gọi `useOGanThem({ id, nhan, huy, icon, nhom })` khi đang hiện → thanh mép phải có thêm nút (đứng đầu thanh).
 *  - Bấm nút: thanh mở bảng, đưa chỗ chứa (HTMLElement) cho màn qua giá trị trả về → màn dùng createPortal vẽ nội dung vào đó.
 *  - Bảng đóng: giá trị trả về là null (màn không vẽ gì). Màn ẩn / đóng: tự gỡ nút.
 *  - Một màn gắn nhiều nút: đặt cùng `nhom` (mặc định nhom = id). Nhiều màn cùng gắn: hiện các nút cùng nhóm với nút gắn sau cùng,
 *    theo thứ tự gắn.
 */
import { useEffect, useSyncExternalStore } from 'react';
import type { LucideIcon } from 'lucide-react';

export interface OGanThem { id: string; nhan: string; huy?: { text: string; tone: 'bad' | 'warn' | 'info' } | null; /** Biểu tượng nút (mặc định: bảng kiểm). */ icon?: LucideIcon; /** Các nút cùng nhóm hiện cùng lúc. */ nhom?: string }

let ds: OGanThem[] = [];
let hien: OGanThem[] = [];
const cho = new Map<string, HTMLElement>();
const subs = new Set<() => void>();
const nhomOf = (d: OGanThem) => d.nhom ?? d.id;
const tinhHien = () => { const cuoi = ds[ds.length - 1]; hien = cuoi ? ds.filter((d) => nhomOf(d) === nhomOf(cuoi)) : []; };
const bao = () => subs.forEach((f) => f());
const dangKy = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

/** Thanh mép phải đọc: các nút đang gắn (nhóm gắn sau cùng, theo thứ tự gắn). */
export function useOGanThemHien(): OGanThem[] {
  return useSyncExternalStore(dangKy, () => hien);
}
/** Thanh mép phải báo chỗ chứa của bảng đang mở (null khi đóng). */
export function datChoChua(id: string, el: HTMLElement | null) {
  if (el) { if (cho.get(id) === el) return; cho.set(id, el); } else { if (!cho.has(id)) return; cho.delete(id); }
  bao();
}

/** Màn gắn nút vào thanh mép phải khi `o` khác null; trả về chỗ chứa khi bảng đang mở. */
export function useOGanThem(o: OGanThem | null): HTMLElement | null {
  const id = o?.id ?? '';
  const nhan = o?.nhan ?? '';
  const huy = o?.huy ? `${o.huy.tone}:${o.huy.text}` : '';
  const co = Boolean(o);
  // Gắn / gỡ theo id (giữ thứ tự gắn); đổi nhãn / số kiểm tra thì sửa tại chỗ.
  useEffect(() => {
    if (!co) return undefined;
    ds = [...ds.filter((d) => d.id !== id), { id, nhan, huy: o?.huy ?? null, icon: o?.icon, nhom: o?.nhom }];
    tinhHien(); bao();
    return () => { ds = ds.filter((d) => d.id !== id); tinhHien(); bao(); };
  }, [id, co]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!co) return;
    const i = ds.findIndex((d) => d.id === id);
    if (i < 0) return;
    ds = ds.map((d, k) => (k === i ? { id, nhan, huy: o?.huy ?? null, icon: o?.icon, nhom: o?.nhom } : d));
    tinhHien(); bao();
  }, [id, co, nhan, huy, o?.icon, o?.nhom]); // eslint-disable-line react-hooks/exhaustive-deps
  return useSyncExternalStore(dangKy, () => (o ? cho.get(id) ?? null : null));
}

// [2026-12-09 kiennt] NT-MH-052 — màn gắn bảng tự mở / thu bảng của mình (vd phiếu mua: Gửi duyệt còn cảnh báo → mở Trợ lý mua hàng) (đóng góp)
/** Mở bảng gắn thêm `id` trên thanh mép phải. */
export function moOGanThem(id: string) { window.dispatchEvent(new CustomEvent('rail:gan-mo', { detail: id })); }
/** Thu bảng gắn thêm `id` (đang mở bảng khác thì thôi). */
export function dongOGanThem(id: string) { window.dispatchEvent(new CustomEvent('rail:gan-dong', { detail: id })); }
