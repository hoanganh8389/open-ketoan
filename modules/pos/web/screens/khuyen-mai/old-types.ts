/**
 * BH18 theo mẫu plugin chính sách cũ (tgs_selling_policy) — phần thuần: các LOẠI CHƯƠNG TRÌNH plugin cũ đang cho tạo (ACTIVE_POLICY_TYPES = 1, 2, 4,
 * 5, 10, 12, 13, 14, 15), form 2 thẻ "Thông tin chương trình" / "Khuyến mãi theo mặt hàng" ↔ `params` của khuôn Core (Core kiểm lại khi phát hành).
 * Loại cũ chưa có khuôn (12 JSON thủ công của IT) không hiện; loại mới của màn (bậc, combo món, flash sale, hạn mức…) ẨN khỏi Thêm.
 * Không gọi API, không React — test ở modules/pos/test/khuyen-mai-du-nhu-cu.test.ts.
 * 07/12 (NT-BH-096): bỏ hẳn form KmForm — `PolicyForm` là giao diện duy nhất; chương trình / nháp không chuyển được sang 8 loại cũ thì ẩn khỏi
 * danh sách BH18 (`hienTrenBh18`), vẫn ở sổ chính sách, máy bán vẫn áp nếu còn hạn.
 */
// [2026-12-07 10:09 AM Võ Hoàng] NGHIEM-THU — NT-BH-096 (M3): bỏ KmForm, chú thích theo một giao diện duy nhất (đóng góp)
// [2026-11-27 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-049 (S-CD-14, S-CD-16, S-CD-17): form chính sách như plugin cũ — 7 loại cũ, bảng nhiều dòng mọi loại (đóng góp)
import { list, num } from './model';

// [2026-12-18 10:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-133: trường khách chương trình được bắt buộc (cùng danh sách khuôn Core `requireCustomer`; chưa có CCCD) (đóng góp)
export const KHACH_FIELDS = ['phone', 'name', 'address', 'taxCode', 'email', 'birthday'] as const;
export type KhachField = (typeof KHACH_FIELDS)[number];
export const KHACH_FIELD_LABEL: Record<KhachField, string> = { phone: 'Số điện thoại', name: 'Tên khách', address: 'Địa chỉ', taxCode: 'Mã số thuế', email: 'Email', birthday: 'Ngày sinh' };

/** Loại chương trình theo plugin cũ (mã số = selling_policy_type cũ). */
// [2026-12-24 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-143/NT-BH-144: combo bộ sản phẩm nhiều mức giảm % hoặc tiền (pool_combo@3); loại mới "Combo giá cố định" (combo@2) (đóng góp)
export type OldType = 'ck' | 'bxgy' | 'fixed' | 'batch' | 'voucher' | 'pool' | 'order_gift' | 'lowest' | 'combo_fixed';
export const OLD_TYPES: { id: OldType; oldId: number; label: string; contract: string; hint: string }[] = [
  { id: 'ck', oldId: 5, label: 'Chiết khấu', contract: 'sale.promo.price_lines@2', hint: 'Mỗi mã một dòng: từ số lượng, chiết khấu % hoặc tiền / đơn vị, tối đa (đ)' },
  { id: 'bxgy', oldId: 2, label: 'Mua X tặng Y', contract: 'sale.promo.buy_x_get_y@2', hint: 'Bảng hàng mua (mỗi mã đủ số lượng của dòng) → bảng quà; nhiều quà thì khách chọn 1' },
  { id: 'fixed', oldId: 1, label: 'Giảm giá cố định', contract: 'sale.promo.price_lines@2', hint: 'Mỗi mã một dòng: từ số lượng, giá mới' },
  // [2026-11-29 02:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-064: hiện lại loại 4 "Theo lô hàng" — khuôn price_lines@2 có lọc lô (lotFilter.lotNos) (đóng góp)
  { id: 'batch', oldId: 4, label: 'Theo lô hàng', contract: 'sale.promo.price_lines@2', hint: 'Mỗi dòng: mã, số lô (nhiều lô cách dấu phẩy), giá mới — chỉ phần hàng xuất từ các lô đó được giá mới (máy chủ tự chọn lô hạn gần trước)' },
  { id: 'voucher', oldId: 10, label: 'Voucher / Mã giảm giá', contract: 'sale.promo.order_discount@1', hint: 'Khách đọc mã: giảm % (có trần) hoặc tiền, đơn tối thiểu, tối đa mỗi khách' },
  { id: 'pool', oldId: 13, label: 'Combo bộ sản phẩm', contract: 'sale.promo.pool_combo@3', hint: 'Mua đủ N mã khác nhau trong pool giảm % hoặc tiền mỗi sản phẩm (nhiều mức); chưa đủ thì giảm theo số lượng từng mã' },
  { id: 'order_gift', oldId: 14, label: 'Quà tặng theo giá trị đơn hàng', contract: 'sale.promo.order_gift@2', hint: 'Đơn đạt "Tổng giá trị đơn hàng ≥" tặng quà (nhân theo bội số); nhiều quà thì khách chọn 1' },
  { id: 'lowest', oldId: 15, label: 'Mua đủ sản phẩm, tặng sản phẩm giá thấp nhất', contract: 'sale.promo.cheapest_free@1', hint: 'Mua đủ số lượng bất kỳ trong danh sách, món giá thấp nhất được tặng' },
  // NT-BH-144: loại mới — plugin cũ không có (oldId 0); giá trọn bộ phân bổ xuống từng dòng thật, combo không phải mặt hàng (R-COMBO).
  { id: 'combo_fixed', oldId: 0, label: 'Combo giá cố định', contract: 'sale.promo.combo@2', hint: 'Mỗi bộ: các mã + số lượng, giá trọn bộ; giỏ đủ bộ thì tính giá bộ, chênh lệch chia vào từng dòng theo tỉ lệ tiền' },
];
export const OLD_TYPE: Record<OldType, (typeof OLD_TYPES)[number]> = Object.fromEntries(OLD_TYPES.map((t) => [t.id, t])) as never;
/** Loại cũ không hiện ở màn mới và lý do — ghi ở phiếu NT-BH-049 §6. */
export const OLD_HIDDEN = [
  { oldId: 12, label: 'Trường hợp đặc biệt (IT)', why: 'JSON thủ công của IT, không dùng ở kế toán' },
];

/** Dòng mặt hàng chung: mã, đơn vị (tên + tỉ lệ về đơn vị nhỏ nhất). */
export type UnitRow = { sku: string; unitName: string; unitRatio: string };
// [2026-11-29 02:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-064: lọc HSD trên từng dòng như hsd_filter plugin cũ, thêm "còn ≤ N ngày" (đóng góp)
/** Lọc lô / HSD của dòng: '' mọi HSD · days còn ≤ N ngày · month tháng HSD (MM/YYYY) · year năm HSD · lot số lô cụ thể. */
export type HsdMode = '' | 'days' | 'month' | 'year' | 'lot';
export type HsdCols = { hsdMode: HsdMode; hsdValue: string };
export const HSD_MODES: { v: HsdMode; label: string; ph: string }[] = [
  { v: '', label: 'Mọi HSD', ph: '' }, { v: 'days', label: 'HSD còn ≤ N ngày', ph: 'vd 30' }, { v: 'month', label: 'Theo tháng/năm HSD', ph: 'MM/YYYY' },
  { v: 'year', label: 'Theo năm HSD', ph: 'YYYY' }, { v: 'lot', label: 'Lô cụ thể', ph: 'số lô, cách dấu phẩy' },
];
// [2026-12-15 01:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: ô Xuất VAT trên dòng mặt hàng / quà của chính sách bán (false = bỏ tích, không hoá đơn) —
// thay cột Mã Z của NT-BH-121; lưu params.noVatItems (mặt hàng) / params.noVatGifts (quà); zGifts cũ đọc như quà bỏ tích (đóng góp)
export const XUAT_VAT_PERMISSION = 'thue:vat-flag-clear';
export const MSG_XUAT_VAT_KHONG_QUYEN = 'Bạn không có quyền thay đổi Xuất VAT. Vui lòng liên hệ quản trị hệ thống.';
export const TIP_XUAT_VAT_CS = 'Xuất VAT — tích (mặc định): mặt hàng có hoá đơn, kê khai GTGT. Bỏ tích: không xuất hoá đơn; đơn / phiếu bán áp chương trình kế thừa (vẫn sửa được trên đơn khi có quyền). Sửa chương trình không đổi đơn đã lưu.';
type VatCol = { xuatVat?: boolean };
export type CkRow = UnitRow & HsdCols & VatCol & { fromQty: string; pct: string; amount: string; maxDiscount: string };
export type FixedRow = UnitRow & HsdCols & VatCol & { fromQty: string; price: string };
// [2026-11-29 06:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-067 (F1): dòng hàng mua của Mua X tặng Y có lọc HSD / lô (như hsd_filter dòng mua của plugin cũ); quà không lọc (chọn tạm T1) (đóng góp)
// [2026-12-12 Võ Hoàng] NGHIEM-THU — NT-BH-121: quà không lên hoá đơn → nay là ô Xuất VAT bỏ tích (NT-BH-124) (đóng góp)
export type QtyRow = UnitRow & Partial<HsdCols> & VatCol & { qty: string };
/** NT-BH-143: mức giảm theo SL — % HOẶC tiền mỗi sản phẩm (đơn vị nhỏ nhất), một trong hai. */
export type PoolTier = { minQty: string; pct: string; amount?: string };
/** NT-BH-143: mức combo — đủ N mã khác nhau, giảm % HOẶC tiền mỗi sản phẩm. */
export type PoolComboTier = { minDistinct: string; pct: string; amount?: string };
/** NT-BH-144: một bộ của Combo giá cố định. */
export type ComboBundle = { code: string; name: string; price: string; maxTimes: string; rows: QtyRow[] };

export type OldForm = {
  type: OldType;
  key: string; name: string; description: string;
  /** Áp dụng đồng thời cùng các chương trình khác (bỏ tích = áp riêng). */
  allowStack: boolean;
  dateOn: boolean; validFrom: string; validTo: string;
  timeOn: boolean; timeFrom: string; timeTo: string;
  weekdaysOn: boolean; weekdays: number[];
  retail: boolean; wholesale: boolean; so: boolean;
  // [2026-11-29 01:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-065: kênh bán — Tất cả / Chỉ offline / Chỉ online / Chọn kênh (đóng góp)
  /** Kênh bán được áp: all = mọi kênh; offline / online = theo loại kênh (Kênh bán hàng); pick = các mã trong `channels`. */
  channelMode: 'all' | 'offline' | 'online' | 'pick'; channels: string[];
  /** Tổng giá trị đơn hàng ≥ (loại quà theo giá trị đơn: ngưỡng tặng). */
  minOrderTotal: string;
  /** Số lượng đơn hàng được áp dụng — mỗi cửa hàng (0 / trống = không giới hạn). */
  maxUsage: string;
  memberLevels: string; birthday: '' | 'day' | 'week' | 'month';
  branchCodes: string[];
  scopeMode: 'all' | 'group'; groupCodes: string[];
  ckRows: CkRow[]; fixedRows: FixedRow[];
  buyRows: QtyRow[]; giftRows: QtyRow[];
  // [2026-11-29 01:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-063: Mua X tặng Y nhiều combo — combo 1 là buyRows / giftRows, combo 2.. ở đây (đóng góp)
  /** Combo thứ 2 trở đi (plugin cũ: nhiều rule mua – tặng trong một chương trình). */
  moreCombos: { buyRows: QtyRow[]; giftRows: QtyRow[] }[];
  // [2026-11-29 06:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-067 (F1): quà theo giá trị đơn — lọc HSD / lô của hàng tính tổng đơn (đóng góp)
  /** Lọc HSD / lô hàng tính tổng đơn (loại Quà tặng theo giá trị đơn); Mọi HSD = không lọc. */
  orderHsd: HsdCols;
  vcCodes: string; vcType: 'percent' | 'fixed'; vcValue: string; vcMax: string; vcMinOrder: string; vcPerCustomer: string;
  poolRows: UnitRow[]; poolTiers: PoolTier[]; poolComboTiers: PoolComboTier[];
  /** NT-BH-144: các bộ của Combo giá cố định (xét theo thứ tự). */
  bundles: ComboBundle[];
  // [2026-12-18 10:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-133: combo bộ sản phẩm chỉ áp một cách tính; thông tin khách bắt buộc của chương trình (đóng góp)
  /** Chỉ áp một cách tính (ô tích): '' = như cũ (combo trước, chưa đủ thì bậc SL); qty = chỉ bậc SL; combo = chỉ quy tắc combo. */
  poolOnly: '' | 'qty' | 'combo';
  /** Bắt buộc nhập thông tin khách (ô tích) + các trường bắt buộc. */
  khachOn: boolean; khachFields: KhachField[];
  /** Hạch toán thủ công (ô tích): TK giảm giá / TK giá vốn quà; bỏ tích = theo Quy tắc hạch toán. */
  tkOn: boolean; tkDiscount: string; tkGiftCogs: string;
  lowRequired: string; lowGift: string; lowRows: UnitRow[];
  /** Ngày áp (bản phát hành); Core cần. */
  effectiveFrom: string;
  /** Nâng cao (Core có, plugin cũ không có ô): ưu tiên, trần NĐ81, lượt mỗi khách. */
  // [2026-12-25 10:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-144 (chốt 25/12): bỏ trần 50 % mặc định — trống = không giới hạn (ghi null), số = trần đó; bỏ ô "Miễn trần" (đóng góp)
  priority: number; legalCapPct: string; perCustomer: string;
};

export const emptyUnit = (): UnitRow => ({ sku: '', unitName: '', unitRatio: '' });
export const emptyCk = (): CkRow => ({ ...emptyUnit(), hsdMode: '', hsdValue: '', fromQty: '1', pct: '', amount: '', maxDiscount: '' });
export const emptyFixed = (): FixedRow => ({ ...emptyUnit(), hsdMode: '', hsdValue: '', fromQty: '1', price: '' });

/** Ô lọc HSD → lotFilter của khuôn; undefined = không lọc; sai → ghi lỗi, trả null. */
export function lotFilterOf(r: HsdCols, label: string, problems: string[]): Record<string, unknown> | undefined | null {
  const v = (r.hsdValue ?? '').trim();
  switch (r.hsdMode ?? '') {
    case '': return undefined;
    case 'days': { const n = Number(v); if (!v || !Number.isInteger(n) || n < 0 || n > 3650) { problems.push(`${label}: HSD còn ≤ N ngày — nhập số nguyên 0–3650`); return null; } return { expWithinDays: n }; }
    case 'month': {
      const a = /^(\d{1,2})\/(\d{4})$/.exec(v), b = /^(\d{4})-(\d{2})$/.exec(v);
      if (!a && !b) { problems.push(`${label}: tháng HSD dạng MM/YYYY`); return null; }
      const mm = a ? a[1]! : b![2]!, yy = a ? a[2]! : b![1]!;
      const n = Number(mm); if (n < 1 || n > 12) { problems.push(`${label}: tháng HSD 1–12`); return null; }
      return { expMonth: `${yy}-${String(n).padStart(2, '0')}` };
    }
    case 'year': if (!/^\d{4}$/.test(v)) { problems.push(`${label}: năm HSD dạng YYYY`); return null; } return { expYear: v };
    case 'lot': { const lots = list(v); if (!lots.length) { problems.push(`${label}: chưa nhập số lô`); return null; } return { lotNos: [...new Set(lots)] }; }
  }
}
/** lotFilter của khuôn → ô lọc HSD của form. */
export function hsdOf(lf: Record<string, unknown> | undefined): HsdCols {
  if (!lf) return { hsdMode: '', hsdValue: '' };
  if (Array.isArray(lf.lotNos) && lf.lotNos.length) return { hsdMode: 'lot', hsdValue: (lf.lotNos as string[]).join(', ') };
  if (lf.expWithinDays != null) return { hsdMode: 'days', hsdValue: String(lf.expWithinDays) };
  if (typeof lf.expMonth === 'string') return { hsdMode: 'month', hsdValue: `${lf.expMonth.slice(5, 7)}/${lf.expMonth.slice(0, 4)}` };
  if (typeof lf.expYear === 'string') return { hsdMode: 'year', hsdValue: lf.expYear };
  return { hsdMode: '', hsdValue: '' };
}
export const emptyQty = (): QtyRow => ({ ...emptyUnit(), qty: '1' });
export const emptyBundle = (n = 1): ComboBundle => ({ code: `BO${n}`, name: '', price: '', maxTimes: '', rows: [emptyQty(), emptyQty()] });
const rows5 = <T,>(f: () => T) => [f(), f(), f(), f(), f()];

export function emptyOld(type: OldType, today: string): OldForm {
  return {
    type, key: '', name: '', description: '', allowStack: false,
    dateOn: false, validFrom: today, validTo: '', timeOn: false, timeFrom: '', timeTo: '', weekdaysOn: false, weekdays: [],
    retail: true, wholesale: false, so: false, channelMode: 'all', channels: [], minOrderTotal: '0', maxUsage: '0', memberLevels: '', birthday: '', branchCodes: [],
    scopeMode: 'all', groupCodes: [],
    ckRows: rows5(emptyCk), fixedRows: rows5(emptyFixed), buyRows: [emptyQty()], giftRows: [emptyQty()], moreCombos: [], orderHsd: { hsdMode: '', hsdValue: '' },
    vcCodes: '', vcType: 'percent', vcValue: '', vcMax: '', vcMinOrder: '', vcPerCustomer: '1',
    poolRows: [emptyUnit()], poolTiers: [{ minQty: '2', pct: '', amount: '' }], poolComboTiers: [{ minDistinct: '2', pct: '', amount: '' }], bundles: [emptyBundle(1)], poolOnly: '', khachOn: false, khachFields: [], tkOn: false, tkDiscount: '', tkGiftCogs: '',
    lowRequired: '4', lowGift: '1', lowRows: [emptyUnit()],
    effectiveFrom: today, priority: 0, legalCapPct: '', perCustomer: '',
  };
}

type Params = Record<string, unknown>;
const used = <T extends { sku: string }>(rows: T[]) => rows.filter((r) => r.sku.trim());
const ratioOf = (r: UnitRow) => { const n = num(r.unitRatio); return n && n > 0 ? n : 1; };

/** Form kiểu cũ → khuôn + params + hạn mức. Lỗi rõ theo ô (Core còn kiểm lại khi phát hành). */
export function oldToParams(f: OldForm): { contract: string; params: Params; quota: { perBranch?: number; perCustomer?: number } | null; problems: string[] } {
  const problems: string[] = [];
  const need = (v: number | undefined, label: string, opt: { int?: boolean; min?: number; gt0?: boolean } = {}) => {
    if (v === undefined || Number.isNaN(v) || v < (opt.min ?? 0) || (opt.gt0 && !(v > 0)) || (opt.int && !Number.isInteger(v))) { problems.push(`${label}: chưa nhập hoặc sai`); return undefined; }
    return v;
  };
  const opt = (s: string) => (s.trim() ? num(s) : undefined);
  // ── thẻ Thông tin chương trình ──
  const common: Params = { priority: f.priority || 0, exclusive: !f.allowStack };
  common.legalCapPct = f.legalCapPct.trim() ? need(num(f.legalCapPct), 'Trần khuyến mại (%)') : null;
  const c: Params = {};
  if (f.weekdaysOn) { if (!f.weekdays.length) problems.push('Đã tích "ngày trong tuần" nhưng chưa chọn thứ nào'); else c.weekdays = [...f.weekdays].sort(); }
  if (f.timeOn) {
    if (!f.timeFrom || !f.timeTo) problems.push('Đã tích "khung giờ" nhưng chưa nhập đủ Từ / Đến');
    else if (f.timeFrom === f.timeTo) problems.push('Giờ kết thúc trùng giờ bắt đầu');
    else { c.timeFrom = f.timeFrom; c.timeTo = f.timeTo; }
  }
  const types = [f.retail && 'retail', f.wholesale && 'wholesale', f.so && 'so'].filter(Boolean) as string[];
  if (!types.length) problems.push('Chọn ít nhất một loại đơn được áp (bán lẻ / bán buôn / SO)');
  else if (types.length < 3) c.orderTypes = types;
  Object.assign(c, channelParams(f, problems));
  const minOrder = opt(f.minOrderTotal);
  if (minOrder !== undefined && (Number.isNaN(minOrder) || minOrder < 0)) problems.push('Tổng giá trị đơn hàng: số ≥ 0');
  if (f.type !== 'order_gift' && minOrder && minOrder > 0) c.minOrderAmount = minOrder;
  if (f.birthday === 'month') c.birthdayMonth = true;
  if (f.birthday === 'day' || f.birthday === 'week') c.birthdayScope = f.birthday;
  if (list(f.memberLevels).length) c.memberLevels = list(f.memberLevels);
  if (f.dateOn) {
    if (!f.validFrom) problems.push('Đã tích "khoảng thời gian" nhưng chưa nhập ngày Từ');
    if (f.validFrom) common.validFrom = f.validFrom;
    if (f.validTo) common.validTo = f.validTo;
    if (f.validFrom && f.validTo && f.validTo < f.validFrom) problems.push('Đến ngày trước Từ ngày');
  }
  const scope = f.scopeMode === 'group' ? (f.groupCodes.length ? { scope: { groupCodes: [...new Set(f.groupCodes)] } } : (problems.push('Phạm vi "Theo nhóm hàng" nhưng chưa chọn nhóm'), {})) : {};
  // ── thẻ Khuyến mãi theo mặt hàng ──
  let own: Params = {};
  const contract = OLD_TYPE[f.type].contract;
  const dupSku = (rows: { sku: string }[], what: string) => {
    const s = rows.map((r) => r.sku.trim());
    const d = s.filter((x, i) => s.indexOf(x) !== i);
    if (d.length) problems.push(`${what}: mã ${[...new Set(d)].join(', ')} khai trùng`);
  };
  switch (f.type) {
    case 'ck':
    case 'fixed':
    case 'batch': {
      const rows = f.type === 'ck' ? used(f.ckRows) : used(f.fixedRows);
      if (!rows.length) problems.push('Chưa nhập mã SKU nào ở bảng "Cách tính chương trình"');
      const bySku = new Map<string, (CkRow | FixedRow)[]>();
      for (const r of rows) bySku.set(r.sku.trim(), [...(bySku.get(r.sku.trim()) ?? []), r]);
      const lines = [...bySku.entries()].map(([s, rs]) => {
        const units = new Set(rs.map((r) => `${r.unitName.trim()}|${ratioOf(r)}`));
        if (units.size > 1) problems.push(`${s}: các dòng của cùng một mã phải cùng đơn vị`);
        const froms = rs.map((r, i) => need(num(r.fromQty || '1'), `${s} dòng ${i + 1}: từ SL`, { gt0: true }) ?? 1);
        if (new Set(froms).size !== froms.length) problems.push(`${s}: hai dòng trùng "Từ SL"`);
        // NT-BH-064: lọc lô / HSD theo mã (mọi dòng của một mã phải cùng bộ lọc); loại "Theo lô hàng" bắt buộc số lô.
        if (f.type === 'batch' && rs.some((r) => !(r.hsdValue ?? '').trim())) problems.push(`${s}: loại "Theo lô hàng" phải nhập số lô`);
        const lfs = rs.map((r) => (f.type === 'batch' ? { ...r, hsdMode: 'lot' as const } : r)).map((r) => lotFilterOf(r, s, problems));
        if (new Set(lfs.map((x) => JSON.stringify(x ?? null))).size > 1) problems.push(`${s}: các dòng của cùng một mã phải cùng lọc HSD / lô`);
        const lot = lfs[0] ? { lotFilter: lfs[0] } : {};
        const way = (r: CkRow | FixedRow, i: number): Params => {
          if (f.type === 'fixed' || f.type === 'batch') return { unitPrice: need(num((r as FixedRow).price), `${s} dòng ${i + 1}: giá mới`) };
          const k = r as CkRow;
          const hasPct = k.pct.trim() !== '' && num(k.pct) !== 0, hasAmt = k.amount.trim() !== '' && num(k.amount) !== 0;
          if (hasPct === hasAmt) { problems.push(`${s} dòng ${i + 1}: nhập Chiết khấu % HOẶC Chiết khấu đ (một trong hai)`); return {}; }
          const w: Params = hasPct ? { pct: need(num(k.pct), `${s}: chiết khấu %`, { gt0: true }) } : { amountPerUnit: need(num(k.amount), `${s}: chiết khấu đ`, { gt0: true }) };
          if (hasPct && (num(k.pct) ?? 0) > 100) problems.push(`${s}: chiết khấu % tối đa 100`);
          if (k.maxDiscount.trim() && num(k.maxDiscount) !== 0) w.maxDiscount = need(num(k.maxDiscount), `${s}: tối đa (đ)`, { gt0: true });
          return w;
        };
        const r0 = rs[0]!;
        const unit = ratioOf(r0) !== 1 && r0.unitName.trim() ? { unit: { name: r0.unitName.trim(), ratio: ratioOf(r0) } } : {};
        if (rs.length === 1 && froms[0] === 1) {
          const w = way(r0, 0);
          return { sku: s, ...w, ...unit, ...lot };
        }
        const order = rs.map((r, i) => ({ r, i, min: froms[i]! })).sort((a, b) => a.min - b.min);
        const tiers = order.map(({ r, i, min }) => ({ min, ...way(r, i) }));
        return { sku: s, tiers, ...unit, ...lot };
      });
      own = { basis: 'qty', lines, ...scope };
      break;
    }
    case 'bxgy': {
      // NT-BH-063: mỗi combo một bộ hàng mua + quà; combo không có dòng nào thì bỏ (combo 1 bắt buộc).
      const all = [{ buyRows: f.buyRows, giftRows: f.giftRows }, ...f.moreCombos];
      const filled = all.map((c, k) => ({ k, buy: used(c.buyRows), gift: used(c.giftRows) })).filter((c, i) => i === 0 || c.buy.length || c.gift.length);
      const tag = (k: number) => (filled.length > 1 ? `Combo ${k + 1} — ` : '');
      const built = filled.map(({ k, buy, gift }) => {
        if (!buy.length) problems.push(`${tag(k)}Chưa nhập hàng mua`);
        if (!gift.length) problems.push(`${tag(k)}Chưa nhập quà tặng`);
        dupSku(buy, `${tag(k)}Hàng mua`); dupSku(gift, `${tag(k)}Quà tặng`);
        return {
          // NT-BH-067 (F1): lọc HSD / lô của mã mua → buy.items[].lotFilter.
          buy: { items: buy.map((r, i) => {
            const lf = lotFilterOf({ hsdMode: r.hsdMode ?? '', hsdValue: r.hsdValue ?? '' }, `${tag(k)}Hàng mua ${r.sku.trim()}`, problems);
            return { sku: r.sku.trim(), qty: (need(num(r.qty), `${tag(k)}Hàng mua dòng ${i + 1}: số lượng`, { gt0: true }) ?? 1) * ratioOf(r), ...(lf ? { lotFilter: lf } : {}) };
          }), mode: 'each' as const },
          get: { options: gift.map((r, i) => ({ sku: r.sku.trim(), qty: (need(num(r.qty), `${tag(k)}Quà dòng ${i + 1}: số lượng`, { gt0: true }) ?? 1) * ratioOf(r) })), choose: 1 },
        };
      });
      if (built.length > 1) {
        const seen = new Map<string, number>();
        built.forEach((c, k) => c.buy.items.forEach((x) => { const was = seen.get(x.sku); if (was !== undefined && was !== k) problems.push(`Mã mua ${x.sku} có ở cả combo ${was + 1} và combo ${k + 1}`); seen.set(x.sku, k); }));
      }
      own = { ...built[0]!, ...(built.length > 1 ? { combos: built } : {}), repeat: true, ...scope };
      break;
    }
    case 'voucher': {
      const codes = list(f.vcCodes);
      if (!codes.length) problems.push('Chưa nhập mã giảm giá (khách đọc mã)');
      else c.couponCodes = codes;
      const value = need(num(f.vcValue), 'Giá trị giảm', { gt0: true });
      if (f.vcType === 'percent' && value !== undefined && value > 100) problems.push('Giảm % tối đa 100');
      const max = opt(f.vcMax);
      own = { tiers: [{ minOrder: need(num(f.vcMinOrder || '0'), 'Đơn tối thiểu') ?? 0, ...(f.vcType === 'percent' ? { pct: value } : { amount: value }), ...(max ? { maxDiscount: max } : {}) }] };
      break;
    }
    case 'pool': {
      const rows = used(f.poolRows);
      if (!rows.length) problems.push('Pool chưa có mã SKU');
      dupSku(rows, 'Pool');
      // NT-BH-133: chỉ áp một cách tính → mục kia không gửi, không kiểm (như ô tuỳ chọn bỏ tích).
      // NT-BH-143: nhiều mức, mỗi mức % HOẶC tiền mỗi sản phẩm (đơn vị nhỏ nhất) → pool_combo@3 (qtyTiers / comboTiers).
      const useQty = f.poolOnly !== 'combo', useCombo = f.poolOnly !== 'qty';
      const filled = (t: { pct: string; amount?: string }, k: string) => k.trim() || t.pct.trim() || (t.amount ?? '').trim();
      const wayOf = (t: { pct: string; amount?: string }, label: string): Params => {
        const hasPct = t.pct.trim() !== '' && num(t.pct) !== 0, hasAmt = (t.amount ?? '').trim() !== '' && num(t.amount ?? '') !== 0;
        if (hasPct === hasAmt) { problems.push(`${label}: nhập % giảm HOẶC giảm đ mỗi SP (một trong hai)`); return {}; }
        if (hasPct) { const v = need(num(t.pct), `${label}: % giảm`, { gt0: true }); if (v !== undefined && v > 100) problems.push(`${label}: % giảm tối đa 100`); return { pct: v }; }
        return { amountPerUnit: need(num(t.amount ?? ''), `${label}: giảm đ mỗi SP`, { gt0: true }) };
      };
      const asc = <T extends Params>(xs: T[], k: string, what: string) => {
        const out = [...xs].sort((a, b) => Number(a[k] ?? 0) - Number(b[k] ?? 0));
        const v = out.map((x) => x[k]);
        if (new Set(v).size !== v.length) problems.push(`${what}: hai mức trùng nhau`);
        return out;
      };
      const qtyTiers = !useQty ? [] : asc(f.poolTiers.filter((t) => filled(t, t.minQty)).map((t, i) => ({ min: need(num(t.minQty), `Mức SL ${i + 1}: từ SL`, { gt0: true }), ...wayOf(t, `Mức SL ${i + 1}`) })), 'min', 'Mức theo số lượng');
      const comboTiers = !useCombo ? [] : asc(f.poolComboTiers.filter((t) => filled(t, t.minDistinct)).map((t, i) => ({ minDistinct: need(num(t.minDistinct), `Mức combo ${i + 1}: số SP khác nhau`, { int: true, min: 1 }), ...wayOf(t, `Mức combo ${i + 1}`) })), 'minDistinct', 'Mức combo');
      comboTiers.forEach((t, i) => { if (rows.length && Number(t.minDistinct) > rows.length) problems.push(`Mức combo ${i + 1}: ${t.minDistinct} SP khác nhau nhưng pool chỉ có ${rows.length} mã`); });
      own = { skus: rows.map((r) => r.sku.trim()), qtyTiers, comboTiers, ...(f.poolOnly ? { only: f.poolOnly } : {}) };
      if (f.poolOnly === 'qty' && !qtyTiers.length) problems.push('Chỉ theo số lượng: khai ít nhất một mức giảm theo số lượng');
      else if (f.poolOnly === 'combo' && !comboTiers.length) problems.push('Chỉ theo combo: khai ít nhất một mức combo');
      else if (!comboTiers.length && !qtyTiers.length) problems.push('Khai ít nhất một mức combo hoặc một mức giảm theo số lượng');
      break;
    }
    case 'combo_fixed': {
      // NT-BH-144: mỗi bộ — mã, tên, giá trọn bộ, tối đa bộ / đơn, các dòng mã + SL + ĐVT (tỉ lệ về đơn vị nhỏ nhất).
      const bs = f.bundles.filter((b) => b.code.trim() || b.name.trim() || b.price.trim() || used(b.rows).length);
      if (!bs.length) problems.push('Chưa khai bộ combo nào');
      const codes = bs.map((b) => b.code.trim().toUpperCase());
      const dupC = codes.filter((x, i) => x && codes.indexOf(x) !== i);
      if (dupC.length) problems.push(`Mã bộ ${[...new Set(dupC)].join(', ')} khai trùng`);
      const bundles = bs.map((b, k) => {
        const tag = `Bộ ${k + 1}${b.code.trim() ? ` (${b.code.trim()})` : ''}`;
        if (!b.code.trim()) problems.push(`${tag}: chưa nhập mã bộ`);
        else if (b.code.trim().length > 32) problems.push(`${tag}: mã bộ tối đa 32 ký tự`);
        if (!b.name.trim()) problems.push(`${tag}: chưa nhập tên bộ`);
        const rs = used(b.rows);
        if (!rs.length) problems.push(`${tag}: chưa có mã SKU nào`);
        if (rs.length > 20) problems.push(`${tag}: tối đa 20 mã`);
        dupSku(rs, tag);
        const price = need(num(b.price), `${tag}: giá bộ`, { gt0: true });
        const max = b.maxTimes.trim() ? need(num(b.maxTimes), `${tag}: tối đa bộ / đơn`, { int: true, min: 1 }) : undefined;
        const items = rs.map((r, i) => {
          const ratio = num(r.unitRatio);
          if (r.unitName.trim() && !r.unitRatio.trim()) problems.push(`${tag} dòng ${i + 1}: chưa tra được ĐVT "${r.unitName.trim()}" của ${r.sku.trim()} — chọn lại ở cột Đơn vị`);
          else if (r.unitName.trim() && !(ratio && ratio > 0)) problems.push(`${tag} dòng ${i + 1}: tỉ lệ ĐVT ${r.unitName.trim()} sai`);
          const unit = r.unitName.trim() && ratio && ratio > 0 && ratio !== 1 ? { unit: { name: r.unitName.trim(), ratio } } : {};
          return { sku: r.sku.trim(), qty: need(num(r.qty), `${tag} dòng ${i + 1}: số lượng`, { gt0: true }) ?? 1, ...unit };
        });
        return { code: b.code.trim(), name: b.name.trim(), items, price, ...(max ? { maxTimes: max } : {}) };
      });
      if (bundles.length > 50) problems.push('Tối đa 50 bộ trong một chương trình');
      own = { bundles };
      break;
    }
    case 'order_gift': {
      const gift = used(f.giftRows);
      if (!gift.length) problems.push('Chưa nhập quà');
      dupSku(gift, 'Quà');
      const threshold = minOrder && minOrder > 0 ? minOrder : 0;
      // NT-BH-067 (F1): lọc HSD / lô hàng tính tổng đơn → lotFilter của chương trình.
      const olf = lotFilterOf(f.orderHsd, 'Lọc HSD / lô hàng tính tổng đơn', problems);
      own = { ...(olf ? { lotFilter: olf } : {}),
        tiers: [{ minOrder: threshold, gifts: gift.map((r, i) => ({ sku: r.sku.trim(), qty: (need(num(r.qty), `Quà dòng ${i + 1}: số lượng tặng`, { gt0: true }) ?? 1) * ratioOf(r) })) }],
        multiply: threshold > 0, ...(gift.length > 1 ? { choose: 1 } : {}), ...scope,
      };
      break;
    }
    case 'lowest': {
      const rows = used(f.lowRows);
      if (!rows.length) problems.push('Chưa có SKU đủ điều kiện');
      dupSku(rows, 'Danh sách SKU');
      const req = need(num(f.lowRequired), 'Số lượng cần mua', { int: true, min: 2 });
      const gift = need(num(f.lowGift), 'Số lượng quà mỗi lượt', { int: true, min: 1 });
      if (req !== undefined && gift !== undefined && gift >= req) problems.push('Số quà mỗi lượt phải nhỏ hơn số lượng cần mua');
      own = { skus: rows.map((r) => r.sku.trim()), buyQty: req, freeQty: gift, repeat: true };
      break;
    }
  }
  if (Object.keys(c).length) common.conditions = c;
  // NT-BH-133: thông tin khách bắt buộc (ô tích) → requireCustomer.
  if (f.khachOn) {
    const fs = KHACH_FIELDS.filter((x) => f.khachFields.includes(x));
    if (!fs.length) problems.push('Đã tích "Bắt buộc nhập thông tin khách hàng" nhưng chưa chọn trường nào');
    else common.requireCustomer = fs;
  }
  // NT-BH-133: hạch toán thủ công → accounts (TK giảm giá / TK giá vốn quà).
  if (f.tkOn) {
    const tk = (v: string, label: string) => { const x = v.trim(); if (x && !/^[0-9A-Za-z]{3,20}$/.test(x)) problems.push(`${label}: số tài khoản 3–20 ký tự chữ số`); return x; };
    const d = tk(f.tkDiscount, 'TK giảm giá'), g = tk(f.tkGiftCogs, 'TK giá vốn quà');
    if (!d && !g) problems.push('Đã tích "Hạch toán thủ công" nhưng chưa chọn tài khoản nào');
    else common.accounts = { ...(d ? { discount: d } : {}), ...(g ? { giftCogs: g } : {}) };
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$/.test(f.key.trim())) problems.push('Mã chương trình: 2–64 ký tự chữ, số, dấu chấm, gạch (vd TGS_1126_01)');
  if (!f.name.trim()) problems.push('Chưa nhập tên chương trình');
  if (!f.effectiveFrom) problems.push('Chưa có ngày bắt đầu áp');
  const usage = opt(f.maxUsage), perC = opt(f.vcPerCustomer && f.type === 'voucher' ? f.vcPerCustomer : f.perCustomer);
  if (usage !== undefined && (Number.isNaN(usage) || usage < 0 || !Number.isInteger(usage))) problems.push('Số lượng đơn hàng được áp dụng: số nguyên ≥ 0');
  if (perC !== undefined && (Number.isNaN(perC) || perC < 0 || !Number.isInteger(perC))) problems.push('Tối đa mỗi khách: số nguyên ≥ 0');
  const quota = { ...(usage ? { perBranch: usage } : {}), ...(perC ? { perCustomer: perC } : {}) };
  // NT-BH-124: dòng bỏ tích Xuất VAT → noVatGifts (quà, mọi combo) / noVatItems (hàng mua / được giảm); không ghi zGifts nữa.
  const nv = khongVatOf(f);
  if (nv.gifts.length) own = { ...own, noVatGifts: nv.gifts };
  if (nv.items.length) own = { ...own, noVatItems: nv.items };
  return { contract, params: { ...common, ...own }, quota: Object.keys(quota).length ? quota : null, problems };
}

/** Tên + mô tả ↔ lý do phát hành (một ô của Core): "Tên — Mô tả". */
/** NT-BH-124: mã bỏ tích Xuất VAT của form, bỏ trùng — quà (combo 1 + combo 2..) và mặt hàng (hàng mua / dòng chiết khấu / giá mới) theo loại. */
export function khongVatOf(f: Pick<OldForm, 'type' | 'giftRows' | 'buyRows' | 'ckRows' | 'fixedRows' | 'moreCombos'> & Partial<Pick<OldForm, 'bundles'>>): { gifts: string[]; items: string[] } {
  const pick = (rows: readonly (UnitRow & VatCol)[]) => [...new Set(rows.filter((r) => r.xuatVat === false && r.sku.trim()).map((r) => r.sku.trim()))];
  const gifts = f.type === 'bxgy' || f.type === 'order_gift' ? [...f.giftRows, ...(f.type === 'bxgy' ? f.moreCombos.flatMap((c) => c.giftRows) : [])] : [];
  const items = f.type === 'bxgy' ? [...f.buyRows, ...f.moreCombos.flatMap((c) => c.buyRows)] : f.type === 'ck' ? f.ckRows : f.type === 'fixed' || f.type === 'batch' ? f.fixedRows
    : f.type === 'combo_fixed' ? (f.bundles ?? []).flatMap((b) => b.rows) : [];
  return { gifts: pick(gifts), items: pick(items) };
}

export const reasonOf = (f: Pick<OldForm, 'name' | 'description'>) => [f.name.trim(), f.description.trim()].filter(Boolean).join(' — ').slice(0, 500);
export function splitReason(r: string): { name: string; description: string } {
  const i = r.indexOf(' — ');
  return i < 0 ? { name: r, description: '' } : { name: r.slice(0, i), description: r.slice(i + 3) };
}

const s = (v: unknown) => (v === undefined || v === null ? '' : String(v));
// NT-BH-143/144: số lẻ đưa lại ô form theo cách gõ của màn (dấu phẩy thập phân) — `num` coi dấu chấm là phân cách nghìn ("0.5" → 5).
// Mở lại chương trình: mọi ô số của mọi loại đi qua `so` (không chỉ ô combo) — 0.5 → "0,5", 12.5 → "12,5", 1000000 → "1000000"; chuỗi giữ nguyên.
export const so = (v: unknown) => (typeof v === 'number' ? String(v).replace('.', ',') : s(v));
/**
 * Chương trình đã có (khuôn + params) → form kiểu cũ. Khuôn / nội dung form kiểu cũ không biểu diễn được (bậc khác loại, mua any / all…) → null:
 * NT-BH-096 — không mở form nào (KmForm đã bỏ), chương trình ẩn khỏi danh sách BH18 (`hienTrenBh18`).
 */
export function oldFromParams(contract: string, p: Params, meta: { key: string; reason?: string; branchCodes?: string[]; quota?: { perBranch?: number; perCustomer?: number } | null; today: string; effectiveFrom?: string }): OldForm | null {
  const cond = (p.conditions ?? {}) as Record<string, unknown>;
  const scope = (p.scope ?? {}) as { skus?: string[]; groupCodes?: string[]; brandCodes?: string[] };
  if (scope.skus?.length || scope.brandCodes?.length) return null;
  let type: OldType;
  const lines = (p.lines ?? []) as Record<string, unknown>[];
  const ways = lines.flatMap((l) => ((l.tiers as Record<string, unknown>[] | undefined) ?? [l]));
  switch (contract) {
    case 'sale.promo.price_lines@2':
      if (!lines.length) return null;
      // NT-BH-064: giá mới + mọi dòng lọc theo số lô = loại "Theo lô hàng".
      if (ways.every((w) => w.unitPrice != null) && lines.every((l) => ((l.lotFilter as { lotNos?: unknown[] } | undefined)?.lotNos?.length ?? 0) > 0)) type = 'batch';
      else if (ways.every((w) => w.unitPrice != null)) type = 'fixed';
      else if (ways.every((w) => w.unitPrice == null && (w.pct != null || w.amountPerUnit != null))) type = 'ck';
      else return null;
      break;
    case 'sale.promo.buy_x_get_y@2': if (((p.buy ?? {}) as { mode?: string }).mode !== 'each') return null; type = 'bxgy'; break;
    case 'sale.promo.order_discount@1': {
      const tiers = (p.tiers ?? []) as unknown[];
      if (!(cond.couponCodes as string[] | undefined)?.length || tiers.length !== 1 || (p.skus as string[] | undefined)?.length) return null;
      type = 'voucher'; break;
    }
    // NT-BH-143: pool @2 mở vào form nhiều mức, lưu lại thành @3 (Core cho bản mới đổi khuôn).
    case 'sale.promo.pool_combo@2': case 'sale.promo.pool_combo@3': type = 'pool'; break;
    case 'sale.promo.combo@2': if (!((p.bundles ?? []) as unknown[]).length) return null; type = 'combo_fixed'; break;
    case 'sale.promo.order_gift@2': if (((p.tiers ?? []) as unknown[]).length !== 1) return null; type = 'order_gift'; break;
    case 'sale.promo.cheapest_free@1': type = 'lowest'; break;
    default: return null;
  }
  const f = emptyOld(type, meta.today);
  const nd = splitReason(meta.reason ?? '');
  const types = (cond.orderTypes as string[] | undefined) ?? ['retail', 'wholesale', 'so'];
  Object.assign(f, {
    key: meta.key, name: nd.name, description: nd.description, allowStack: p.exclusive !== true,
    dateOn: Boolean(p.validFrom || p.validTo), validFrom: so(p.validFrom) || meta.today, validTo: so(p.validTo),
    timeOn: Boolean(cond.timeFrom || cond.timeTo), timeFrom: so(cond.timeFrom), timeTo: so(cond.timeTo),
    weekdaysOn: Boolean((cond.weekdays as number[] | undefined)?.length), weekdays: (cond.weekdays as number[] | undefined) ?? [],
    retail: types.includes('retail'), wholesale: types.includes('wholesale'), so: types.includes('so'),
    ...channelForm(cond),
    minOrderTotal: so(cond.minOrderAmount ?? 0), maxUsage: so(meta.quota?.perBranch ?? 0), perCustomer: so(meta.quota?.perCustomer ?? ''),
    memberLevels: ((cond.memberLevels as string[] | undefined) ?? []).join(', '),
    birthday: cond.birthdayMonth ? 'month' : ((cond.birthdayScope as OldForm['birthday'] | undefined) ?? ''),
    branchCodes: meta.branchCodes ?? [], scopeMode: scope.groupCodes?.length ? 'group' : 'all', groupCodes: scope.groupCodes ?? [],
    priority: Number(p.priority ?? 0), legalCapPct: so(p.legalCapPct),
    effectiveFrom: meta.effectiveFrom ?? meta.today,
  });
  const unitOf = (l: Record<string, unknown>) => { const u = l.unit as { name?: string; ratio?: number } | undefined; return { unitName: so(u?.name), unitRatio: u?.ratio && u.ratio !== 1 ? so(u.ratio) : '' }; };
  const pad = <T,>(rows: T[], mk: () => T) => (rows.length ? rows : [mk()]);
  if (type === 'ck') {
    f.ckRows = pad(lines.flatMap((l) => {
      const ts = (l.tiers as Record<string, unknown>[] | undefined) ?? [{ ...l, min: 1 }];
      return ts.map((t) => ({ sku: so(l.sku), ...unitOf(l), ...hsdOf(l.lotFilter as Record<string, unknown> | undefined), fromQty: so(t.min ?? 1), pct: so(t.pct), amount: so(t.amountPerUnit), maxDiscount: so(t.maxDiscount ?? (l.tiers ? '' : l.maxDiscount)) }));
    }), emptyCk);
  }
  if (type === 'fixed' || type === 'batch') {
    f.fixedRows = pad(lines.flatMap((l) => {
      const ts = (l.tiers as Record<string, unknown>[] | undefined) ?? [{ ...l, min: 1 }];
      return ts.map((t) => ({ sku: so(l.sku), ...unitOf(l), ...hsdOf(l.lotFilter as Record<string, unknown> | undefined), fromQty: so(t.min ?? 1), price: so(t.unitPrice) }));
    }), emptyFixed);
  }
  if (type === 'bxgy') {
    // NT-BH-067 (F1): mã mua có lọc lô → ô Lọc HSD / lô của dòng.
    type Item = { sku: string; qty?: number; lotFilter?: Record<string, unknown> };
    const b = (p.buy ?? {}) as { items?: Item[] }, g = (p.get ?? {}) as { options?: { sku: string; qty: number }[] };
    const buyRow = (x: Item): QtyRow => ({ ...emptyUnit(), sku: x.sku, qty: so(x.qty ?? 1), ...(x.lotFilter ? hsdOf(x.lotFilter) : {}) });
    f.buyRows = pad((b.items ?? []).map(buyRow), emptyQty);
    f.giftRows = pad((g.options ?? []).map((x) => ({ ...emptyUnit(), sku: x.sku, qty: so(x.qty) })), emptyQty);
    // NT-BH-063: combo 2.. (combos[0] trùng buy / get)
    const combos = (Array.isArray(p.combos) ? p.combos : []) as { buy?: { items?: Item[] }; get?: { options?: { sku: string; qty: number }[] } }[];
    f.moreCombos = combos.slice(1).map((c) => ({
      buyRows: pad((c.buy?.items ?? []).map(buyRow), emptyQty),
      giftRows: pad((c.get?.options ?? []).map((x) => ({ ...emptyUnit(), sku: x.sku, qty: so(x.qty) })), emptyQty),
    }));
  }
  if (type === 'voucher') {
    const t = ((p.tiers ?? []) as Record<string, unknown>[])[0] ?? {};
    Object.assign(f, {
      vcCodes: ((cond.couponCodes as string[] | undefined) ?? []).join(', '), vcType: t.pct != null ? 'percent' : 'fixed', vcValue: so(t.pct ?? t.amount),
      vcMax: so(t.maxDiscount), vcMinOrder: so(t.minOrder ?? ''), vcPerCustomer: so(meta.quota?.perCustomer ?? ''),
    });
  }
  if (type === 'pool') {
    f.poolRows = pad(((p.skus ?? []) as string[]).map((x) => ({ ...emptyUnit(), sku: x })), emptyUnit);
    f.poolTiers = pad(((p.qtyTiers ?? []) as { min: number; pct?: number; amountPerUnit?: number }[]).map((t) => ({ minQty: so(t.min), pct: so(t.pct), amount: so(t.amountPerUnit) })), () => ({ minQty: '', pct: '', amount: '' }));
    // @2: một mức combo `combo { minDistinct, pct }`; @3: comboTiers.
    const cb = p.combo as { minDistinct?: number; pct?: number } | undefined;
    const cts = (Array.isArray(p.comboTiers) ? p.comboTiers : cb ? [cb] : []) as { minDistinct?: number; pct?: number; amountPerUnit?: number }[];
    f.poolComboTiers = pad(cts.map((t) => ({ minDistinct: so(t.minDistinct), pct: so(t.pct), amount: so(t.amountPerUnit) })), () => ({ minDistinct: '2', pct: '', amount: '' }));
    f.poolOnly = p.only === 'qty' || p.only === 'combo' ? p.only : '';
  }
  if (type === 'combo_fixed') {
    type Item = { sku: string; qty: number; unit?: { name: string; ratio: number } };
    const bs = (p.bundles ?? []) as { code: string; name: string; price: number; maxTimes?: number; items: Item[] }[];
    f.bundles = bs.map((b) => ({ code: so(b.code), name: so(b.name), price: so(b.price), maxTimes: so(b.maxTimes),
      rows: pad(b.items.map((x) => ({ sku: x.sku, unitName: so(x.unit?.name), unitRatio: so(x.unit?.ratio), qty: so(x.qty) })), emptyQty) }));
  }
  if (type === 'order_gift') {
    const t = ((p.tiers ?? []) as { minOrder: number; gifts: { sku: string; qty: number }[] }[])[0]!;
    f.minOrderTotal = so(t.minOrder);
    f.orderHsd = hsdOf(p.lotFilter as Record<string, unknown> | undefined);
    f.giftRows = pad(t.gifts.map((x) => ({ ...emptyUnit(), sku: x.sku, qty: so(x.qty) })), emptyQty);
  }
  // NT-BH-133: thông tin khách bắt buộc.
  const rc = Array.isArray(p.requireCustomer) ? KHACH_FIELDS.filter((x) => (p.requireCustomer as unknown[]).includes(x)) : [];
  if (rc.length) { f.khachOn = true; f.khachFields = rc; }
  const acc = (p.accounts ?? null) as { discount?: string; giftCogs?: string } | null;
  if (acc && (acc.discount || acc.giftCogs)) { f.tkOn = true; f.tkDiscount = acc.discount ?? ''; f.tkGiftCogs = acc.giftCogs ?? ''; }
  // NT-BH-124: ô Xuất VAT bỏ tích theo noVatGifts (+ zGifts cũ) / noVatItems của chương trình.
  const list = (x: unknown) => new Set(Array.isArray(x) ? x.map(String) : []);
  const ng = new Set([...list(p.zGifts), ...list(p.noVatGifts)]);
  const ni = list(p.noVatItems);
  const mark = <R extends UnitRow & VatCol>(rows: R[], s0: ReadonlySet<string>): R[] => (s0.size ? rows.map((r) => (r.sku && s0.has(r.sku) ? { ...r, xuatVat: false } : r)) : rows);
  f.giftRows = mark(f.giftRows, ng);
  f.buyRows = mark(f.buyRows, ni);
  f.ckRows = mark(f.ckRows, ni);
  f.fixedRows = mark(f.fixedRows, ni);
  f.moreCombos = f.moreCombos.map((c) => ({ ...c, giftRows: mark(c.giftRows, ng), buyRows: mark(c.buyRows, ni) }));
  f.bundles = f.bundles.map((b) => ({ ...b, rows: mark(b.rows, ni) }));
  if (type === 'lowest') {
    f.lowRows = pad(((p.skus ?? []) as string[]).map((x) => ({ ...emptyUnit(), sku: x })), emptyUnit);
    f.lowRequired = so(p.buyQty); f.lowGift = so(p.freeQty ?? 1);
  }
  return f;
}

// [2026-12-07 10:09 AM Võ Hoàng] NGHIEM-THU — NT-BH-096 (M4): chương trình / nháp không chuyển được sang 8 loại cũ thì ẩn khỏi danh sách (đóng góp)
/**
 * Có hiện ở danh sách BH18 (thẻ Khuyến mại, thẻ Nháp / chờ duyệt) không: có nội dung và chuyển được sang form kiểu cũ (`oldFromParams` khác
 * null). Không có nội dung (chưa đọc được) hoặc khuôn / nội dung form không biểu diễn được → ẩn (vẫn ở sổ chính sách, máy bán vẫn áp nếu còn hạn).
 */
export function hienTrenBh18(contract: string, params: Params | null | undefined, today: string): boolean {
  if (!params) return false;
  return oldFromParams(contract, params, { key: '', today }) !== null;
}

/** Dán từ Excel (Tab / ; / ,) vào bảng của loại — cột theo thứ tự bảng; dòng tiêu đề (cột 1 không phải mã) tự bỏ. */
export const PASTE_COLS: Record<OldType, string> = {
  ck: 'Mã SKU | Từ SL | Chiết khấu % | Chiết khấu đ | Tối đa (đ)',
  fixed: 'Mã SKU | Từ SL | Giá mới',
  batch: 'Mã SKU | Từ SL | Giá mới | Số lô',
  bxgy: 'Mã SKU | Số lượng',
  voucher: '',
  pool: 'Mã SKU',
  combo_fixed: 'Mã bộ | Tên bộ | Giá bộ | Mã SKU | ĐVT | Số lượng',
  order_gift: 'Mã SKU quà | Số lượng tặng',
  lowest: 'Mã SKU',
};
export function parsePaste(text: string): string[][] {
  const out = String(text ?? '').split(/\r?\n/).map((r) => r.trim()).filter(Boolean).map((r) => r.split(/\t|;/).map((x) => x.trim()));
  if (out.length && out[0]![0] && /^(m[ãa]|sku|stt)/i.test(out[0]![0]) ) out.shift();
  return out.filter((c) => c[0]);
}

// [2026-12-24 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-143/NT-BH-144: dán Excel bảng mức (pool) và các bộ (Combo giá cố định) (đóng góp)
/** Cột dán của bảng mức pool (NT-BH-143). */
export const PASTE_COLS_POOL_TIERS = 'Từ SL | % giảm | Giảm đ mỗi SP';
export const PASTE_COLS_POOL_COMBO = 'Từ số SP khác nhau | % giảm | Giảm đ mỗi SP';
export const PASTE_COLS_BUNDLE = 'Mã SKU | ĐVT | Số lượng';
/** Dán bảng số: bỏ dòng tiêu đề (cột 1 không phải số). */
export function parsePasteSo(text: string): string[][] {
  const out = String(text ?? '').split(/\r?\n/).map((r) => r.trim()).filter(Boolean).map((r) => r.split(/\t|;/).map((x) => x.trim()));
  return out.filter((c) => c[0] && /^[0-9]/.test(c[0]));
}
/** Dán bảng mức "Từ | % | đ" → dòng mức (giữ chuỗi như gõ). */
export function tiersFromPaste(text: string): { min: string; pct: string; amount: string }[] {
  return parsePasteSo(text).map((c) => ({ min: c[0] ?? '', pct: c[1] ?? '', amount: c[2] ?? '' }));
}
/**
 * Dán cả chương trình Combo giá cố định: "Mã bộ | Tên bộ | Giá bộ | Mã SKU | ĐVT | Số lượng" — gom theo Mã bộ (giữ thứ tự xuất hiện);
 * Tên / Giá bộ lấy ô đầu tiên khác trống của bộ. Đơn vị: tên ĐVT, tỉ lệ để trống (form tự tra theo mã + tên ĐVT).
 */
export function bundlesFromPaste(text: string): ComboBundle[] {
  const out = new Map<string, ComboBundle>();
  const rows = String(text ?? '').split(/\r?\n/).map((r) => r.trim()).filter(Boolean).map((r) => r.split(/\t|;/).map((x) => x.trim()));
  // Dòng tiêu đề: cột Số lượng (6) không phải số.
  if (rows.length && !/^[0-9]/.test(rows[0]![5] ?? '1')) rows.shift();
  for (const c of rows) {
    const code = (c[0] ?? '').trim(); if (!code) continue;
    const b = out.get(code.toUpperCase()) ?? { code, name: '', price: '', maxTimes: '', rows: [] };
    if (!b.name && c[1]) b.name = c[1];
    if (!b.price && c[2]) b.price = c[2];
    if (c[3]) b.rows.push({ sku: c[3], unitName: c[4] ?? '', unitRatio: '', qty: c[5] || '1' });
    out.set(code.toUpperCase(), b);
  }
  return [...out.values()].map((b) => ({ ...b, rows: b.rows.length ? b.rows : [emptyQty()] }));
}
/** Dán bảng hàng của một bộ: "Mã SKU | ĐVT | Số lượng". */
export function bundleRowsFromPaste(text: string): QtyRow[] {
  return parsePaste(text).map((c) => ({ sku: c[0] ?? '', unitName: c[1] ?? '', unitRatio: '', qty: c[2] || '1' }));
}

// [2026-11-28 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-049: mã chương trình tự sinh khi Thêm — TGS_<MMYY>_<NN> như plugin cũ (VD TGS_1126_01), vẫn sửa được (đóng góp)
/** Mã kế tiếp của tháng `today` (YYYY-MM-DD): TGS_<MMYY>_<NN>, NN = số lớn nhất đang có của tháng đó + 1 (2 chữ số, quá 99 thì dài hơn). */
export function nextPolicyCode(keys: readonly string[], today: string): string {
  const mmyy = `${today.slice(5, 7)}${today.slice(2, 4)}`;
  const re = new RegExp(`^TGS_${mmyy}_([0-9]+)$`, 'i');
  const max = keys.reduce((m, k) => { const x = re.exec(k.trim()); return x ? Math.max(m, Number(x[1])) : m; }, 0);
  return `TGS_${mmyy}_${String(max + 1).padStart(2, '0')}`;
}

// [2026-11-29 01:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-065: điều kiện kênh bán ⇄ form (chương trình cũ không có điều kiện = Tất cả) (đóng góp)
/** Form → `conditions.channelKinds` / `conditions.channels`. Chọn kênh mà không chọn mã nào → báo lỗi. */
export function channelParams(f: Pick<OldForm, 'channelMode' | 'channels'>, problems: string[]): { channelKinds?: string[]; channels?: string[] } {
  if (f.channelMode === 'offline' || f.channelMode === 'online') return { channelKinds: [f.channelMode] };
  if (f.channelMode === 'pick') {
    const codes = [...new Set(f.channels.map((x) => x.trim()).filter(Boolean))];
    if (!codes.length) { problems.push('Đã chọn "Chọn kênh" nhưng chưa tích kênh bán nào'); return {}; }
    return { channels: codes };
  }
  return {};
}

/** `conditions` → ô kênh bán của form. */
export function channelForm(cond: Record<string, unknown>): Pick<OldForm, 'channelMode' | 'channels'> {
  const codes = (cond.channels as string[] | undefined) ?? [];
  if (codes.length) return { channelMode: 'pick', channels: codes };
  const kinds = (cond.channelKinds as string[] | undefined) ?? [];
  if (kinds.length === 1 && (kinds[0] === 'online' || kinds[0] === 'offline')) return { channelMode: kinds[0], channels: [] };
  return { channelMode: 'all', channels: [] };
}

// [2026-12-07 04:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8 (6): nút Dừng ở thanh nút form thay ô tích "Hủy/dừng chương trình" — cùng cách dừng (kết thúc hôm qua) (đóng góp)
/** Form của bản dừng: chương trình kết thúc hôm qua (`homQua`); Từ ngày sau hôm qua thì kéo về hôm qua. Như ô tích "Hủy/dừng chương trình" cũ. */
export function formDung(f: OldForm, homQua: string): OldForm {
  return { ...f, dateOn: true, validTo: homQua, validFrom: f.validFrom && f.validFrom <= homQua ? f.validFrom : homQua };
}

/** Hiện nút Dừng: đang sửa chương trình đã phát hành (`editing`) và chưa dừng / hết (Đến ngày trước hôm nay). */
export function coTheDung(f: OldForm, editing: boolean, homNay: string): boolean {
  return editing && !(f.dateOn && f.validTo !== '' && f.validTo < homNay);
}
