// [2026-12-24 11:30 AM kiennt] NT-HT-007 — GĐ3: CTKM trên điện thoại — 4 bước trên cùng form BH18 (old-types), thêm mã bằng quét, thân bản nháp, duyệt và phát hành (đóng góp)
/**
 * ============================================================================================================================
 * CTKM TRÊN ĐIỆN THOẠI — dùng nguyên mô hình thuần của BH18 (modules/pos/web/screens/khuyen-mai/old-types.ts): cùng form 8 loại,
 * cùng oldToParams (kiểm + dựng params của khuôn), cùng mã TGS_<MMYY>_<NN>. Ở đây chỉ phần riêng của điện thoại:
 *  - chia lỗi theo 4 bước để nút "Tiếp" chặn đúng bước (lỗi bước 4 = phần còn lại của oldToParams);
 *  - thêm mã quét vào đúng bảng của loại (điền dòng trống đầu tiên, mã đã có thì không thêm trùng);
 *  - thân lệnh POST /api/v1/m/pos/promo/drafts như PolicyForm; duyệt + phát hành theo đúng 3 bước của Drafts.approveAndPublish.
 * Không gọi React. Khoá bằng nt-ht-007-ctkm.test.ts.
 * ============================================================================================================================
 */
import { OLD_TYPE, oldToParams, type OldForm, type OldType, type UnitRow } from '../../../../../modules/pos/web/screens/khuyen-mai/old-types';

export { OLD_TYPES, emptyOld, nextPolicyCode, oldToParams, reasonOf, type OldForm, type OldType } from '../../../../../modules/pos/web/screens/khuyen-mai/old-types';

export type Buoc = 1 | 2 | 3 | 4;

/** Bảng mặt hàng của từng loại ở bước 4: 'mua' = hàng được giảm / hàng mua / pool, 'qua' = quà tặng. */
export type Bang = 'mua' | 'qua';
const KEY_BANG: Record<OldType, Partial<Record<Bang, keyof OldForm>>> = {
  ck: { mua: 'ckRows' }, fixed: { mua: 'fixedRows' }, batch: { mua: 'fixedRows' },
  bxgy: { mua: 'buyRows', qua: 'giftRows' }, order_gift: { qua: 'giftRows' },
  voucher: {}, pool: { mua: 'poolRows' }, lowest: { mua: 'lowRows' },
};
export const bangCua = (t: OldType): Bang[] => (Object.keys(KEY_BANG[t]) as Bang[]);
export const khoaBang = (t: OldType, b: Bang) => KEY_BANG[t][b];

/** Dòng của một bảng (chỉ dòng đã có mã — form BH18 mở sẵn 5 dòng trống). */
export function dongBang(f: OldForm, b: Bang): (UnitRow & Record<string, unknown>)[] {
  const k = KEY_BANG[f.type][b];
  return k ? (f[k] as (UnitRow & Record<string, unknown>)[]).filter((r) => r.sku.trim()) : [];
}

/** Thêm mã vào bảng: đã có ⇒ giữ nguyên (trả cờ trung); điền dòng trống đầu tiên, hết dòng trống ⇒ thêm dòng mới theo dòng mẫu. */
export function themMaBang(f: OldForm, b: Bang, sku: string, mau: () => UnitRow): { f: OldForm; trung: boolean } {
  const k = KEY_BANG[f.type][b];
  const ma = sku.trim();
  if (!k || !ma) return { f, trung: false };
  const rows = f[k] as UnitRow[];
  if (rows.some((r) => r.sku.trim().toUpperCase() === ma.toUpperCase())) return { f, trung: true };
  const i = rows.findIndex((r) => !r.sku.trim());
  const moi = i >= 0 ? rows.map((r, j) => (j === i ? { ...r, sku: ma } : r)) : [...rows, { ...mau(), sku: ma }];
  return { f: { ...f, [k]: moi }, trung: false };
}

/** Sửa / bỏ một dòng theo mã. Bỏ hết thì để lại một dòng trống (bảng BH18 luôn có ít nhất một dòng). */
export function suaDongBang(f: OldForm, b: Bang, sku: string, p: Record<string, unknown> | null, mau: () => UnitRow): OldForm {
  const k = KEY_BANG[f.type][b];
  if (!k) return f;
  const rows = f[k] as UnitRow[];
  const moi = p ? rows.map((r) => (r.sku.trim() === sku ? { ...r, ...p } : r)) : rows.filter((r) => r.sku.trim() !== sku);
  return { ...f, [k]: moi.length ? moi : [mau()] };
}

/** Ngày bắt đầu áp gửi máy chủ: "Từ ngày" của khoảng thời gian nếu muộn hơn ngày áp — như PolicyForm. */
export const apTu = (f: OldForm) => (f.dateOn && f.validFrom && f.validFrom > f.effectiveFrom ? f.validFrom : f.effectiveFrom);

/** Lỗi theo bước. Bước 1–3 tự kiểm các ô của bước; bước 4 = mọi lỗi còn lại của oldToParams (khuôn của loại). */
export function loiBuoc(f: OldForm, tatCaCn: boolean): Record<Buoc, string[]> {
  const b1: string[] = [];
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$/.test(f.key.trim())) b1.push('ma');
  if (!f.name.trim()) b1.push('ten');
  const b2: string[] = [];
  if (f.dateOn && !f.validFrom) b2.push('tu_ngay');
  if (f.dateOn && f.validFrom && f.validTo && f.validTo < f.validFrom) b2.push('den_truoc_tu');
  if (f.timeOn && (!f.timeFrom || !f.timeTo || f.timeFrom === f.timeTo)) b2.push('khung_gio');
  if (f.weekdaysOn && !f.weekdays.length) b2.push('thu');
  if (!f.retail && !f.wholesale && !f.so) b2.push('loai_don');
  if (f.channelMode === 'pick' && !f.channels.length) b2.push('kenh');
  if (!/^\d*$/.test(f.maxUsage.trim())) b2.push('so_don');
  const b3: string[] = [];
  if (!tatCaCn && !f.branchCodes.length) b3.push('chi_nhanh');
  if (!/^\d*$/.test(f.perCustomer.trim())) b3.push('moi_khach');
  const o = oldToParams(f);
  return { 1: b1, 2: b2, 3: b3, 4: b1.length || b2.length || b3.length ? [] : o.problems };
}

/** Thân lệnh tạo / sửa bản nháp — như PolicyForm (submit = Gửi duyệt). Tất cả cửa hàng ⇒ branchCodes rỗng. */
export function thanCtkm(f: OldForm, tatCaCn: boolean, guiDuyet: boolean) {
  const o = oldToParams(f);
  const ly = [f.name.trim(), f.description.trim()].filter(Boolean).join(' — ').slice(0, 500);
  return { key: f.key.trim(), ruleContract: o.contract, params: o.params, effectiveFrom: apTu(f), branchCodes: tatCaCn ? [] : f.branchCodes, reason: ly || undefined, quota: o.quota, submit: guiDuyet };
}

export const tenLoai = (t: OldType) => OLD_TYPE[t].label;

export interface BanNhap { id: string; key: string; ruleContract: string; params: Record<string, unknown>; branchCodes: string[]; effectiveFrom: string; reason: string; status: 'draft' | 'pending' | 'approved' | 'published' | 'rejected'; createdByName: string; updatedAt: string; publishedVersion: number | null }

/** Bản nháp liên quan cửa hàng: áp mọi cửa hàng hoặc có chi nhánh đang làm; mới sửa trước. */
export const banCuaShop = (ds: BanNhap[], cn: string) => ds.filter((d) => !d.branchCodes.length || d.branchCodes.includes(cn)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

interface GoiApi { post<T>(url: string, body?: unknown): Promise<T> }
/** Duyệt + phát hành: module ghi "đã duyệt" → sổ chính sách (/api/v1/policies) → ghi bản đã phát hành — đúng thứ tự của BH18. */
export async function duyetPhatHanh(api: GoiApi, d: BanNhap): Promise<number> {
  const M = '/api/v1/m/pos';
  const x = d.status === 'approved' ? d : await api.post<BanNhap>(`${M}/promo/drafts/${d.id}/approve`, {});
  const pub = await api.post<{ version: number }>('/api/v1/policies', {
    key: x.key, ruleContract: x.ruleContract, params: x.params, effectiveFrom: x.effectiveFrom,
    ...(x.branchCodes.length ? { scope: { branchCodes: x.branchCodes } } : {}), ...(x.reason ? { reason: x.reason } : {}),
  });
  await api.post(`${M}/promo/drafts/${d.id}/published`, { version: pub.version });
  return pub.version;
}
