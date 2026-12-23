// [2026-12-22 07:40 PM Nguyễn Văn Thủy] HT12-CHUAN — một chỗ đọc nhật ký thay đổi quyền: thẻ Nhật ký + cột Người tạo / Ngày sửa / Người sửa của hai bảng (đóng góp)
/** Nhật ký thay đổi quyền của lõi (GET /api/v1/roles/history, mới nhất trước) và lần tạo / sửa gần nhất của từng nhóm, từng tài khoản. */

export interface LichSuDong {
  at: string; hid: string; kind: string; actor: string | { id?: string; name?: string; displayName?: string; email?: string } | null;
  user_id: string | null; role: string | null; prev_role: string | null; scope_type: string | null; scope_id: string | null;
  permission: string | null; effect: string | null; reason: string | null;
}
interface Api { get<T>(url: string): Promise<T> }

/** Lõi trả tối đa 200 dòng mỗi lần ⇒ đọc nối theo con trỏ, tối đa 1000 dòng gần nhất. */
export async function docLichSu(api: Api): Promise<LichSuDong[]> {
  const ds: LichSuDong[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < 5; i++) {
    const r: { data: LichSuDong[]; meta?: { nextCursor: string | null } } = await api.get(`/api/v1/roles/history?limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
    ds.push(...r.data);
    cursor = r.meta?.nextCursor ?? null;
    if (!cursor) break;
  }
  return ds;
}
export const KHOA_LICH_SU = ['phan-quyen', 'history'] as const;

/** Tên người làm: tên hiển thị, hoặc mã `user:<id>` / số → tra tên tài khoản. */
export function tenNguoi(a: LichSuDong['actor'] | string | null | undefined, users: readonly { id: string; fullName: string }[] = []): string {
  if (!a) return '';
  if (typeof a !== 'string') return a.displayName ?? a.name ?? a.email ?? tenNguoi(a.id, users);
  const so = /(\d+)$/.exec(a)?.[1];
  return (so && users.find((u) => String(u.id) === so)?.fullName) || a;
}

export interface LanDoi { luc: string; ai: LichSuDong['actor'] }
/** Lần tạo / sửa gần nhất theo mã nhóm và theo tài khoản (nhật ký đã xếp mới nhất trước). */
export function lanDoi(ds: readonly LichSuDong[]): { taoNhom: Map<string, LanDoi>; suaNhom: Map<string, LanDoi>; suaTk: Map<string, LanDoi> } {
  const taoNhom = new Map<string, LanDoi>();
  const suaNhom = new Map<string, LanDoi>();
  const suaTk = new Map<string, LanDoi>();
  for (const x of ds) {
    const l = { luc: x.at, ai: x.actor };
    if (x.role && x.kind === 'role_created') taoNhom.set(x.role, l);
    if (x.role && !x.user_id && !suaNhom.has(x.role)) suaNhom.set(x.role, l);
    if (x.user_id && !suaTk.has(String(x.user_id))) suaTk.set(String(x.user_id), l);
  }
  return { taoNhom, suaNhom, suaTk };
}

export const gio = (s: string | null | undefined): string =>
  s ? new Date(s).toLocaleString('vi-VN', { hour12: false, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
