// [2026-12-22 05:00 PM Nguyễn Văn Thủy] HT12-CHUAN — một chỗ ghi nhóm quyền: tạo / sửa theo lô 200 luật (giới hạn của lõi), dùng chung cho Thêm, Nhân bản, Dùng mẫu, Quyền riêng (đóng góp)
/** Ghi nhóm quyền qua API vai trò của lõi. Lõi nhận tối đa 200 luật mỗi lần gọi ⇒ cắt lô. Lý do nhật ký do màn tự đặt. */
import { rolePath } from './matrix';

interface Api { post<T>(url: string, body: unknown): Promise<T>; patch<T>(url: string, body: unknown): Promise<T> }
export interface LuatMoi { permission: string; effect: 'allow' | 'deny' }
const LO = 200;
const catLo = <T>(ds: readonly T[]): T[][] => Array.from({ length: Math.ceil(ds.length / LO) }, (_, i) => ds.slice(i * LO, (i + 1) * LO));

/** Thêm / gỡ luật (và đổi tên) của một nhóm có sẵn. */
/** `xn`: mật khẩu khi máy chủ đòi (thêm quyền nhạy cảm lúc đơn vị bật Bắt nhập mật khẩu). */
export interface XacNhan { confirmPassword?: string }
export async function suaNhom(api: Api, code: string, x: { label?: string; them?: LuatMoi[]; go?: string[]; reason: string }, xn: XacNhan = {}): Promise<void> {
  const them = catLo(x.them ?? []);
  const go = catLo(x.go ?? []);
  const lan = Math.max(them.length, go.length, x.label ? 1 : 0);
  for (let i = 0; i < lan; i++) {
    await api.patch(rolePath(code), {
      ...(i === 0 && x.label ? { label: x.label } : {}),
      ...(them[i]?.length ? { addRules: them[i] } : {}),
      ...(go[i]?.length ? { removeRules: go[i]!.map((ruleId) => ({ ruleId, reason: x.reason })) } : {}),
      reason: x.reason,
      ...xn,
    });
  }
}

/** Tạo nhóm Công việc không vai trò nền, Cho đúng các quyền `co`. */
export async function taoNhom(api: Api, x: { code: string; label: string; co: readonly string[]; reason: string }, xn: XacNhan = {}): Promise<void> {
  const luat = x.co.map((permission) => ({ permission, effect: 'allow' as const }));
  await api.post('/api/v1/roles', { code: x.code, label: x.label, kind: 'job', rules: luat.slice(0, LO), reason: x.reason, ...xn });
  if (luat.length > LO) await suaNhom(api, x.code, { them: luat.slice(LO), reason: x.reason }, xn);
}

/** Quyền riêng của một tài khoản = một nhóm ẩn mã `r-rieng-<id bỏ gạch>` (32 ký tự hex ⇒ vừa 40 ký tự của mã nhóm), không hiện ở danh sách phân quyền. */
export const maRieng = (userId: string): string => `r-rieng-${userId.replace(/-/g, '').toLowerCase()}`.slice(0, 40);
export const laRieng = (code: string): boolean => code.startsWith('r-rieng-');
