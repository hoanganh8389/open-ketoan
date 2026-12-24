// [2026-12-24 11:30 AM kiennt] NT-HT-007 — GĐ3: CTKM trên điện thoại — 4 bước trên cùng form BH18 (old-types), thêm mã bằng quét, thân bản nháp, duyệt và phát hành (đóng góp)
/**
 * ============================================================================================================================
 * CTKM TRÊN ĐIỆN THOẠI — dùng nguyên mô hình thuần của BH18 (modules/pos/web/screens/khuyen-mai/old-types.ts): cùng form 8 loại,
 * cùng oldToParams (kiểm + dựng params của khuôn), cùng mã TGS_<MMYY>_<NN>. Ở đây chỉ phần riêng của điện thoại:
 *  - chia lỗi theo 4 bước để nút "Tiếp" chặn đúng bước (lỗi bước 4 = phần còn lại của oldToParams);
 *  - thêm mã quét vào đúng bảng của loại (điền dòng trống đầu tiên, mã đã có thì không thêm trùng); sửa / bỏ dòng theo vị trí;
 *  - danh sách chương trình từ sổ chính sách + bản nháp của chi nhánh đang làm, trạng thái như thẻ CTKM của BH18;
 *  - thân lệnh POST /api/v1/m/pos/promo/drafts như PolicyForm; duyệt + phát hành theo đúng 3 bước của Drafts.approveAndPublish.
 * Không gọi React. Khoá bằng nt-ht-007-ctkm.test.ts.
 * ============================================================================================================================
 */
import { KIND_BY_CONTRACT, liveVersion, noteOf, paramsAt, rowStatus, type Status } from '../../../../../modules/pos/web/screens/khuyen-mai/model';
import { OLD_TYPE, emptyCk, emptyFixed, emptyQty, emptyUnit, oldFromParams, oldToParams, reasonOf, splitReason, type HsdCols, type OldForm, type OldType, type UnitRow } from '../../../../../modules/pos/web/screens/khuyen-mai/old-types';

export { OLD_TYPES, emptyOld, nextPolicyCode, type OldForm, type OldType } from '../../../../../modules/pos/web/screens/khuyen-mai/old-types';

export type Buoc = 1 | 2 | 3 | 4;

// [2026-12-24 02:49 PM kiennt] NT-HT-007 — dòng của bảng sửa theo vị trí (một mã có thể có nhiều mức Từ SL), nhiều combo mua – tặng (đóng góp)
/** Bảng mặt hàng của từng loại ở bước 4: 'mua' = hàng được giảm / hàng mua / pool, 'qua' = quà tặng. */
export type Bang = 'mua' | 'qua';
const KEY_BANG: Record<OldType, Partial<Record<Bang, 'ckRows' | 'fixedRows' | 'buyRows' | 'giftRows' | 'poolRows' | 'lowRows'>>> = {
  ck: { mua: 'ckRows' }, fixed: { mua: 'fixedRows' }, batch: { mua: 'fixedRows' },
  bxgy: { mua: 'buyRows', qua: 'giftRows' }, order_gift: { qua: 'giftRows' },
  voucher: {}, pool: { mua: 'poolRows' }, lowest: { mua: 'lowRows' },
};
/** Dòng của mọi bảng gộp lại: ô nào loại đó không có thì trống. */
export type DongBang = UnitRow & Partial<HsdCols> & { qty?: string; fromQty?: string; pct?: string; amount?: string; maxDiscount?: string; price?: string; xuatVat?: boolean };
/** Chỗ của bảng: bảng + combo thứ mấy (0 = combo đầu; chỉ Mua X tặng Y có combo sau). */
export type Cho = { b: Bang; c?: number };

export const bangCua = (t: OldType): Bang[] => (Object.keys(KEY_BANG[t]) as Bang[]);
const mauDong = (t: OldType, b: Bang): DongBang => (b === 'qua' || t === 'bxgy' ? emptyQty() : t === 'ck' ? emptyCk() : t === 'fixed' || t === 'batch' ? emptyFixed() : emptyUnit());

function docDong(f: OldForm, { b, c = 0 }: Cho): DongBang[] {
  if (c > 0) return f.moreCombos[c - 1]?.[b === 'mua' ? 'buyRows' : 'giftRows'] ?? [];
  const k = KEY_BANG[f.type][b];
  return k ? f[k] : [];
}
/** Bỏ hết dòng thì để lại một dòng trống (bảng BH18 luôn có ít nhất một dòng). */
function ghiDong(f: OldForm, { b, c = 0 }: Cho, ds: DongBang[]): OldForm {
  const rows = ds.length ? ds : [mauDong(f.type, b)];
  if (c > 0) return { ...f, moreCombos: f.moreCombos.map((x, i) => (i === c - 1 ? { ...x, [b === 'mua' ? 'buyRows' : 'giftRows']: rows } : x)) };
  const k = KEY_BANG[f.type][b];
  return k ? { ...f, [k]: rows } : f;
}

/** Dòng đã có mã kèm vị trí trong bảng (form BH18 mở sẵn dòng trống). */
export const dongBang = (f: OldForm, cho: Cho): { r: DongBang; i: number }[] => docDong(f, cho).map((r, i) => ({ r, i })).filter((x) => x.r.sku.trim());

/** Thêm mã vào bảng: đã có ⇒ giữ nguyên (trả cờ trung); điền dòng trống đầu tiên, hết dòng trống ⇒ thêm dòng mới. */
export function themMaBang(f: OldForm, cho: Cho, sku: string): { f: OldForm; trung: boolean } {
  const ma = sku.trim();
  if (!ma || !KEY_BANG[f.type][cho.b]) return { f, trung: false };
  const rows = docDong(f, cho);
  if (rows.some((r) => r.sku.trim().toUpperCase() === ma.toUpperCase())) return { f, trung: true };
  const i = rows.findIndex((r) => !r.sku.trim());
  return { f: ghiDong(f, cho, i >= 0 ? rows.map((r, j) => (j === i ? { ...r, sku: ma } : r)) : [...rows, { ...mauDong(f.type, cho.b), sku: ma }]), trung: false };
}

export const suaDong = (f: OldForm, cho: Cho, i: number, p: Partial<DongBang>): OldForm => ghiDong(f, cho, docDong(f, cho).map((r, j) => (j === i ? { ...r, ...p } : r)));
export const boDong = (f: OldForm, cho: Cho, i: number): OldForm => ghiDong(f, cho, docDong(f, cho).filter((_, j) => j !== i));

/** Mọi mã đang có trong form (tra tên, ĐVT). */
export const maTrongForm = (f: OldForm): string[] => {
  const cho: Cho[] = [...bangCua(f.type).map((b) => ({ b })), ...(f.type === 'bxgy' ? f.moreCombos.flatMap((_, i): Cho[] => [{ b: 'mua', c: i + 1 }, { b: 'qua', c: i + 1 }]) : [])];
  return [...new Set(cho.flatMap((x) => dongBang(f, x).map((d) => d.r.sku.trim())))].sort();
};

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
  return { key: f.key.trim(), ruleContract: o.contract, params: o.params, effectiveFrom: apTu(f), branchCodes: tatCaCn ? [] : f.branchCodes, reason: reasonOf(f) || undefined, quota: o.quota, submit: guiDuyet };
}

export const tenLoai = (t: OldType) => OLD_TYPE[t].label;

export interface BanNhap { id: string; key: string; ruleContract: string; params: Record<string, unknown>; branchCodes: string[]; effectiveFrom: string; reason: string; quota?: { perBranch?: number; perCustomer?: number } | null; status: 'draft' | 'pending' | 'approved' | 'published' | 'rejected'; createdByName: string; updatedAt: string; publishedVersion: number | null; rejectReason?: string }

// [2026-12-24 02:49 PM kiennt] NT-HT-007 — danh sách theo trạng thái (Đang chạy / Sắp chạy / Nháp / Đã hết), mở bản nháp để sửa tiếp (đóng góp)
// [2026-12-24 02:52 PM kiennt] NT-HT-007 — số lẻ đọc từ máy chủ ("2.5") đổi sang dấu phẩy: ô nhập coi dấu chấm là phân nhóm nghìn, để nguyên thì 2,5% thành 25% (đóng góp)
const O_SO = new Set(['qty', 'fromQty', 'pct', 'amount', 'maxDiscount', 'price', 'minQty', 'unitRatio', 'vcValue', 'vcMax', 'vcMinOrder', 'minOrderTotal', 'poolPct', 'legalCapPct', 'lowRequired', 'lowGift']);
export function phayLe<T>(x: T): T {
  if (Array.isArray(x)) return x.map(phayLe) as T;
  if (!x || typeof x !== 'object') return x;
  return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, typeof v === 'string' && O_SO.has(k) && /^\d+\.\d+$/.test(v) ? v.replace('.', ',') : phayLe(v)])) as T;
}

/** Bản nháp → form; null = nội dung không thuộc 8 loại của form (chỉ có ở máy tính). */
export const tuNhap = (d: BanNhap, nay: string): OldForm | null =>
  phayLe(oldFromParams(d.ruleContract, d.params, { key: d.key, reason: d.reason, branchCodes: d.branchCodes, quota: d.quota ?? null, today: nay, effectiveFrom: d.effectiveFrom > nay ? d.effectiveFrom : nay }));
/** Sửa tiếp được trên điện thoại: bản nháp hoặc bị từ chối (đang chờ duyệt thì để người duyệt xử lý). */
export const suaDuocNhap = (d: BanNhap) => d.status === 'draft' || d.status === 'rejected';

export interface BanCs { version: number; effectiveFrom: string | null; effectiveTo: string | null; status?: string; scope?: { branchCodes?: string[] }; reason: string | null; publishedAt?: string }
export interface SoCs { policyKey: string; ruleContract: string; versions: BanCs[]; current: number | null }
export interface CtCs { policyKey: string; params: Record<string, unknown> | null; scope?: { branchCodes?: string[] } }
export type NhomCt = 'chay' | 'sap' | 'het';
export interface ChuongTrinh { key: string; ten: string; form: OldForm; tu: string; den: string; tt: Status; nhom: NhomCt; branchCodes: string[]; ban: number; duyetLuc?: string }
const NHOM: Record<Status, NhomCt> = { running: 'chay', upcoming: 'sap', ended: 'het', stopped: 'het' };

/** Mã chưa có nội dung ở lượt đọc hôm nay (sắp chạy, đã hết) → đọc thêm theo mã tại ngày của bản mới nhất. */
export const maDocThem = (so: SoCs[], coNay: CtCs[], nay: string): { key: string; at: string }[] => {
  const co = new Set(coNay.filter((x) => x.params).map((x) => x.policyKey));
  return so.filter((p) => KIND_BY_CONTRACT[p.ruleContract] && p.versions.length && !co.has(p.policyKey)).map((p) => ({ key: p.policyKey, at: paramsAt(p.versions.at(-1)!, nay) }));
};

/** Sổ chính sách + nội dung → chương trình áp cho chi nhánh `cn`; nội dung không thuộc 8 loại thì bỏ như BH18. Mới áp trước. */
export function chuongTrinhCua(so: SoCs[], noiDung: CtCs[], cn: string, nay: string): ChuongTrinh[] {
  const nd = new Map(noiDung.filter((x) => x.params).map((x) => [x.policyKey, x.params!]));
  return so.flatMap((p): ChuongTrinh[] => {
    const params = nd.get(p.policyKey);
    const cuoi = p.versions.at(-1);
    if (!KIND_BY_CONTRACT[p.ruleContract] || !params || !cuoi) return [];
    const chay = liveVersion(p.versions, nay);
    const hien = chay ?? p.versions.find((v) => v.version === p.current) ?? cuoi;
    const branchCodes = hien.scope?.branchCodes ?? [];
    if (branchCodes.length && !branchCodes.includes(cn)) return [];
    const ghiChu = noteOf(p.versions, hien.version);
    const form = phayLe(oldFromParams(p.ruleContract, params, { key: p.policyKey, reason: ghiChu, branchCodes, today: nay }));
    if (!form) return [];
    const han = params as { validFrom?: string; validTo?: string };
    const tt = rowStatus({ live: chay, last: cuoi, params: han }, nay);
    return [{ key: p.policyKey, ten: splitReason(ghiChu).name || p.policyKey, form, tu: han.validFrom ?? hien.effectiveFrom ?? '', den: han.validTo ?? cuoi.effectiveTo ?? '', tt, nhom: NHOM[tt], branchCodes, ban: hien.version, duyetLuc: hien.publishedAt }];
  }).sort((a, b) => b.tu.localeCompare(a.tu) || a.key.localeCompare(b.key));
}

/** "24/12 – 31/12/2026" (cùng năm thì bỏ năm ở ngày đầu); không có ngày kết thúc thì `khongHan`. */
export function khoangNgay(tu: string, den: string, khongHan: string): string {
  const d = (x: string, nam = true) => `${x.slice(8, 10)}/${x.slice(5, 7)}${nam ? `/${x.slice(0, 4)}` : ''}`;
  if (!tu) return den ? `… – ${d(den)}` : khongHan;
  return den ? `${d(tu, tu.slice(0, 4) !== den.slice(0, 4))} – ${d(den)}` : `${d(tu)} – ${khongHan}`;
}

/** Bản nháp liên quan cửa hàng: áp mọi cửa hàng hoặc có chi nhánh đang làm; mới sửa trước. */
export const banCuaShop = (ds: BanNhap[], cn: string) => ds.filter((d) => d.status !== 'published' && (!d.branchCodes.length || d.branchCodes.includes(cn))).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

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
