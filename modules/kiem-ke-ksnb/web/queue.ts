// [2026-12-30 09:35 AM kiennt] NT-KHO-020 — hàng đợi số đếm khi mất mạng: chỉ bỏ lần đếm máy chủ đã nhận, báo khi máy đầy bộ nhớ (đóng góp)
export type QueuedCount = {
  clientId: string; sku: string; how: 'dem' | 'cong' | 'lai' | 'khong-thay'; outer: number; loose: number; photos: string[]; note: string; at: string; device: string;
  // [2026-12-31 11:05 AM kiennt] NT-HT-007 — khu vực đang đếm ở app /m; không có = không chia khu vực (đóng góp)
  area?: string;
};
const qKey = (actor: string, code: string) => `kiem-ke-ksnb:hang-doi:${actor}:${code}`;
export function readQueue(actor: string, code: string): QueuedCount[] {
  try { return JSON.parse(localStorage.getItem(qKey(actor, code)) ?? '[]') as QueuedCount[]; } catch { return []; } // nuot-loi: bộ nhớ máy hỏng → coi như hàng đợi trống
}
// [2026-12-30 03:43 PM kiennt] NT-KHO-020 — nhãn Đã đồng bộ ở KK03 (đóng góp)
/** Số lần đếm của người này còn nằm trên máy, kể cả của nhiệm vụ không còn trong danh sách. */
export function pendingCount(actor: string): number {
  try {
    const p = qKey(actor, '');
    return Object.keys(localStorage).filter((k) => k.startsWith(p)).reduce((a, k) => a + readQueue(actor, k.slice(p.length)).length, 0);
  } catch { return 0; } // nuot-loi: trình duyệt chặn bộ nhớ → không có hàng đợi
}
/** Lưu hàng đợi xuống máy; false = máy đầy / chặn bộ nhớ, số đếm chỉ còn ở trang đang mở. */
export function writeQueue(actor: string, code: string, q: QueuedCount[]): boolean {
  try {
    if (q.length) localStorage.setItem(qKey(actor, code), JSON.stringify(q)); else localStorage.removeItem(qKey(actor, code));
    return true;
  } catch { return false; } // nuot-loi: trả false để màn báo người đếm
}
/** Gộp hàng đợi trên máy với phần đang giữ ở trang, mỗi lần đếm một lần. */
export function mergeQueue(stored: QueuedCount[], held: QueuedCount[]): QueuedCount[] {
  const seen = new Set(stored.map((x) => x.clientId));
  return [...stored, ...held.filter((x) => !seen.has(x.clientId))];
}
/** Bỏ đúng các lần đếm đã gửi; lần đếm vừa ghi thêm trong lúc đang gửi thì giữ lại. */
export function dropSent(q: QueuedCount[], sent: readonly QueuedCount[]): QueuedCount[] {
  const ids = new Set(sent.map((x) => x.clientId));
  return q.filter((x) => !ids.has(x.clientId));
}
