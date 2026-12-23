// @bizcity-layer M data/masterdata
// [2026-12-23 11:30 PM Nguyễn Văn Thủy] TRIEN-KHAI-DM — số cấp nhóm hàng + số ký tự mã hoá từng cấp theo đơn vị (khoá bizcity.item.group_levels) (đóng góp)
/**
 * CẤP NHÓM HÀNG CỦA ĐƠN VỊ — cây "Danh mục hàng hoá, dịch vụ" (DM11) có bao nhiêu cấp, mỗi cấp mã hoá mấy ký tự, tên từng cấp.
 *   Mặc định như TGS: 3 cấp Ngành 2 · Nhãn 3 · Nhóm 1. Đơn vị khác (vd chuỗi siêu thị) khai 5 cấp 2 · 2 · 2 · 2 · 2.
 *   Mã hàng = mã đủ các cấp + 3 số thứ tự: 3 cấp 2·3·1 → 9 số (như cũ), 5 cấp 2·2·2·2·2 → 13 số.
 *   Độ dài mã hàng 10–12 số bị cấm vì trùng dáng mã biến thể (mã cha 9 số + đuôi 1–3 ký tự).
 * Lưu: setting_values, khoá bizcity.item.group_levels, giá trị là chuỗi JSON { lens, names }. Ghi qua công cụ triển khai (trien-khai.ts).
 */
import { getSetting, registerCoreSetting } from '@bizcity/platform/core/settings';
import type { Db } from '../../db/client.js';

export interface CapNhom { lens: number[]; names: string[] }
export const KHOA_CAP_NHOM = 'bizcity.item.group_levels';
export const CAP_NHOM_MAC_DINH: CapNhom = { lens: [2, 3, 1], names: ['Ngành hàng', 'Nhãn hàng', 'Nhóm hàng'] };
/** Mặt hàng hoá luôn gắn nhóm cấp cuối (3 cấp → cấp 3, 5 cấp → cấp 5); nhóm mã linh động không tính. */
export const capToiThieu = (c: CapNhom) => c.lens.length;
// [2026-12-23 12:30 PM Nguyễn Văn Thủy] TRIEN-KHAI-DM — mã hàng = mã đủ các cấp nhóm + 3 số thứ tự (3 cấp 2·3·1 → 9 số như cũ, 5 cấp 2·2·2·2·2 → 13 số) (đóng góp)
/** Số chữ số thứ tự cuối mã hàng. */
export const SO_THU_TU = 3;
/** Độ dài mã hàng theo cấp nhóm: tổng mã hoá các cấp + số thứ tự. */
export const doDaiMa = (c: CapNhom) => c.lens.reduce((s, n) => s + n, 0) + SO_THU_TU;

registerCoreSetting({
  key: KHOA_CAP_NHOM, label: 'Cấp nhóm hàng (số cấp, ký tự mã hoá từng cấp)', owner: 'core', class: 'B', scopes: ['tenant'],
  storage: 'setting_values', valueType: 'string', default: JSON.stringify(''), permission: 'settings:write',
});

/** Lỗi của một khai báo cấp nhóm (null = hợp lệ). */
export function loiCapNhom(c: CapNhom): string | null {
  if (c.lens.length < 3 || c.lens.length > 8) return 'Cây nhóm hàng có từ 3 đến 8 cấp';
  if (c.names.length !== c.lens.length) return 'Mỗi cấp cần một tên';
  if (c.lens.some((n) => !Number.isInteger(n) || n < 1 || n > 4)) return 'Mỗi cấp mã hoá từ 1 đến 4 ký tự';
  const dai = doDaiMa(c);
  if (dai !== 9 && (dai < 13 || dai > 20)) return `Mã hàng = mã các cấp + ${SO_THU_TU} số thứ tự, phải dài 9 số hoặc 13–20 số (10–12 số trùng dáng mã biến thể) — đang ${dai} số`;
  if (c.names.some((x) => !x.trim() || x.trim().length > 40)) return 'Tên cấp không để trống, tối đa 40 ký tự';
  return null;
}

/** Đọc chuỗi JSON đã lưu; hỏng / trống → mặc định. */
export function docCapNhom(raw: unknown): CapNhom {
  try {
    const v = typeof raw === 'string' && raw ? (JSON.parse(raw) as CapNhom) : null;
    if (v && Array.isArray(v.lens) && Array.isArray(v.names) && !loiCapNhom(v)) return { lens: v.lens.map(Number), names: v.names.map(String) };
  } catch { /* nuot-loi: giá trị hỏng — dùng mặc định, màn triển khai sẽ ghi lại */ }
  return CAP_NHOM_MAC_DINH;
}

export async function capNhomOf(trx: Db, tenantId: string): Promise<CapNhom> {
  return docCapNhom((await getSetting(trx, tenantId, KHOA_CAP_NHOM)).value);
}

/** Độ dài mã đầy đủ (cộng dồn) tới từng cấp: [2, 4, 6, 8, 10] với 2 · 2 · 2 · 2 · 2. */
export const doDaiCongDon = (c: CapNhom) => c.lens.map((_, i) => c.lens.slice(0, i + 1).reduce((s, n) => s + n, 0));
