// [2026-12-22 02:17 PM Võ Hoàng] S047-50 — thẻ hiện trạng thái và lý do lấy từ máy chủ (tài liệu Store Day lane 2): màn đặt trạng thái cho thẻ của mình; chip có chữ, lý do + bước tiếp đọc được, không chỉ dùng màu (đóng góp)
/**
 * Trạng thái của một thẻ màn (vd "Đã đóng · Chưa chuyển", "Đã chuyển · Chờ ghi sổ", "Chưa xác định kết quả · Tải lại").
 * Nguồn là máy chủ: màn nhận lý do theo khuôn BL-30 (`code`, `message`, `hint`, `help_code`) rồi đặt cho thẻ của nó.
 * Thanh thẻ vẽ chip chữ; lý do, bước tiếp và mã ở chú thích và chữ cho trình đọc màn hình. Đóng thẻ thì trạng thái bỏ theo.
 * Không thêm nút ghi sổ nào: chip chỉ báo, việc được phép vẫn do màn và máy chủ quyết.
 */
import { createElement, useEffect, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router-dom';

export type MucTrangThai = 'chan' | 'canh-bao' | 'thong-tin' | 'xong';
export interface TrangThaiThe { nhan: string; lyDo?: string; buocTiep?: string; /** Mã lý do / mã trợ giúp của máy chủ. */ ma?: string; muc?: MucTrangThai }
/** Lý do máy chủ trả (khuôn BL-30). */
export interface LyDoMayChu { code: string; message?: string; hint?: string; help_code?: string }

/** Lý do máy chủ ⇒ trạng thái thẻ: lý do = `message`, bước tiếp = `hint`, mã = `code`; không đặt nhãn thì nhãn là mã. */
export function trangThaiTuLyDo(r: LyDoMayChu, nhan?: string, muc: MucTrangThai = 'canh-bao'): TrangThaiThe {
  return { nhan: nhan ?? r.code, lyDo: r.message, buocTiep: r.hint, ma: r.code, muc };
}

let bang: ReadonlyMap<string, TrangThaiThe> = new Map();
const nghe = new Set<() => void>();
/** Đặt (hoặc bỏ, khi `tt` không có) trạng thái của thẻ theo đường dẫn màn. */
export function datTrangThaiThe(pathname: string, tt: TrangThaiThe | undefined) {
  if (!tt && !bang.has(pathname)) return;
  const m = new Map(bang);
  if (tt) m.set(pathname, tt); else m.delete(pathname);
  bang = m;
  nghe.forEach((f) => f());
}
export function docTrangThaiThe(pathname: string): TrangThaiThe | undefined { return bang.get(pathname); }
/** Trạng thái mọi thẻ (thanh thẻ dùng). */
export function useTrangThaiCacThe(): ReadonlyMap<string, TrangThaiThe> {
  return useSyncExternalStore((f) => { nghe.add(f); return () => { nghe.delete(f); }; }, () => bang, () => bang);
}
/** Màn trong thẻ đặt trạng thái cho chính thẻ của nó (đường dẫn lấy từ địa chỉ của thẻ); màn gỡ thì bỏ. */
export function useTrangThaiTheNay(tt: TrangThaiThe | undefined) {
  const p = useLocation().pathname;
  const k = JSON.stringify(tt ?? null);
  useEffect(() => { datTrangThaiThe(p, tt); return () => datTrangThaiThe(p, undefined); }, [p, k]); // eslint-disable-line react-hooks/exhaustive-deps
}

const MAU: Record<MucTrangThai, string> = { chan: 'badge-bad', 'canh-bao': 'badge-warn', 'thong-tin': 'badge-info', xong: 'badge-ok' };
const AN = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const;
/** Chip trên thẻ: nhãn chữ + (lý do — bước tiếp (mã)) ở chú thích và chữ ẩn cho trình đọc màn hình. */
export function ChipTrangThaiThe({ tt }: { tt?: TrangThaiThe }) {
  if (!tt) return null;
  const why = `${[tt.lyDo, tt.buocTiep].filter(Boolean).join(' — ')}${tt.ma ? ` (${tt.ma})` : ''}`.trim();
  return createElement('span', { className: `badge ${MAU[tt.muc ?? 'thong-tin']} ws-tab-khoa ws-tab-tt`, title: why || undefined },
    tt.nhan, why ? createElement('span', { className: 'ws-tab-sr', style: AN }, why) : null);
}
