// @bizcity-layer M data/masterdata
/**
 * Danh mục hàng chuẩn (22/10/2026): mặt hàng + đơn vị tính / tỉ lệ quy đổi + bảng giá công ty / chi nhánh khai ở phần
 * mềm kế toán; hệ thống bán hàng kéo về qua luồng thay đổi (feed*) để hiển thị và bán.
 *
 *   getProduct / saveProduct   trọn một mặt hàng: thông tin, cờ trạng thái, đơn vị tính, giá ở mọi bảng giá
 *   listPriceLists / savePriceList / deletePriceList / setPriceListBranches
 *   feedMeta / feedProducts / feedPrices    luồng thay đổi cho hệ thống bán hàng (con trỏ updated_at + id)
 *   importCatalog              nạp dữ liệu ban đầu từ hệ thống bán hàng (chạy một lần lúc chuyển sang khai ở đây)
 *
 * Luật dữ liệu:
 *   - Mỗi mặt hàng có đúng MỘT đơn vị tỉ lệ 1 (đơn vị nhỏ nhất) và tối đa một đơn vị bán chính.
 *   - Đổi đơn vị tính / giá của mặt hàng thì chạm products.updated_at → luồng mặt hàng mang theo trọn bộ đơn vị tính.
 *   - Xoá (mặt hàng, dòng giá, bảng giá) ghi dấu xoá vào catalog_trash (catalog 'tombstone.<loại>', 0160) để hệ thống bán hàng xoá theo.
 */
import { mucDichTheoNhom, nhomLaDichVu } from './muc-dich-nhom.js';
import { sql } from 'kysely';
import { toNumber, type Db } from '../../db/client.js';
import { Errors } from '../../core/errors.js';
import { writeAudit } from '../../core/audit.js';
import type { AuthContext } from '../../core/auth.js';
import { applyItemGate } from '../products/item.hints.js';
import { CATALOG_HINTS, catalogFinding, laMaZ, type CatalogFinding } from '@ketoan/contracts';
import { codeRuleOf, maTienToHopNhom, parentFromSku, tienToNhom } from './sku-rule.js';

// ----------------------------------------------------------------------------------------------- kiểu dữ liệu

export interface UnitInput { unit: string; ratio: number; isDefault?: boolean; isPurchaseDefault?: boolean; weightKg?: number | null; note?: string }
// [2026-11-30 11:17 AM kiennt] NT-DM-020 — thời hạn sử dụng: số + đơn vị (ngày / tháng 30 ngày / năm 365 ngày) + mốc tính (NSX / ngày nhập) (đóng góp)
export interface ShelfLifeInput { value: number; unit: 'day' | 'month' | 'year'; basis: 'mfg' | 'receipt' }
export interface PriceInput { priceListCode: string; unit: string; price: number | null; isDefaultUnit?: boolean; note?: string }
export interface ProductInput {
  name?: string; unit?: string; note?: string;
  groupCode?: string | null; industryCode?: string | null; brandCode?: string | null; typeCode?: string | null;
  /** Không còn dùng (bỏ nhóm hạch toán 04/12/2026): nhận để tương thích, bỏ qua. */
  postingGroupCode?: string | null; taxOutCode?: string | null; taxInCode?: string | null; exciseRate?: number | null;
  isActive?: boolean;
  barcode?: string; imageUrl?: string; description?: string; weightKg?: number | null; origin?: string;
  isMain?: boolean; isUnder24m?: boolean; noSale?: boolean; exportAdjust?: boolean; isKct?: boolean; trackIdentifier?: boolean;
  /** Mã hàng cha (họ mã 1 cấp); null = không có. Tạo mới mà không gửi → tự gợi ý theo mã (mã 9 số + đuôi, trừ T). */
  parentSku?: string | null;
  /** Biến thể (item_variant_kinds.code). Căn cứ duy nhất để tách hàng nội bộ, sang thuế; không suy từ mã. */
  variantCode?: string;
  /** Gửi lên thuế (0093). Biến thể Nội bộ luôn false (CSDL ép). [2026-11-09 07:30 PM Nguyễn Văn Thủy] PHASE-026 — ô Gửi lên thuế (0093) */
  sendToTax?: boolean;
  /** Khai thuế (0246): true = khai thuế, false = không khai thuế; mã đuôi Z luôn false (CSDL ép). [2026-12-14 10:53 PM Võ Hoàng] NGHIEM-THU — NT-DM-026 (đóng góp) */
  declareTax?: boolean;
  /** Thời hạn sử dụng (0194): null = bỏ khai. [2026-11-30 11:17 AM kiennt] NT-DM-020 (đóng góp) */
  shelfLife?: ShelfLifeInput | null;
  /** Tỷ lệ lãi yêu cầu (%) trên giá vốn — giá ở bảng giá tự động; null = lấy nhóm → nhãn → ngành. [2026-12-12 11:30 PM Nguyễn Văn Thủy] GIABAN (0242) (đóng góp) */
  saleMarkupPct?: number | null;
  units?: UnitInput[];
  prices?: PriceInput[];
}

type ProductRow = {
  sku: string; name: string; unit: string; note: string; group_code: string | null; industry_code: string | null; brand_code: string | null; type_code: string | null;
  tax_out_code: string | null; tax_in_code: string | null; excise_rate: string | null; is_active: boolean;
  barcode: string; image_url: string; description: string; weight_kg: string | null; origin: string;
  is_main: boolean; is_under_24m: boolean; no_sale: boolean; export_adjust: boolean; is_kct: boolean; track_identifier: boolean; updated_at: Date; parent_sku: string | null;
  is_draft: boolean; draft_codes: string[];
  variant_code?: string; // [2026-11-07 05:40 PM Nguyễn Văn Thủy] PHASE-026 — mã số cha – con GĐ 1: ô Biến thể (0078) (đóng góp)
  has_movements?: boolean; // [2026-11-10 09:00 AM Nguyễn Văn Thủy] PHASE-026 — khoá ô Gửi lên thuế khi mặt hàng đã có nhập xuất (đóng góp)
  send_to_tax?: boolean; // [2026-11-09 07:30 PM Nguyễn Văn Thủy] PHASE-026 — ô Gửi lên thuế (0093) (đóng góp)
  declare_tax?: boolean; // [2026-12-14 10:53 PM Võ Hoàng] NGHIEM-THU — NT-DM-026: ô Khai thuế (0246) (đóng góp)
  shelf_life_value?: number | null; shelf_life_unit?: string | null; shelf_life_basis?: string | null; // [2026-11-30 11:17 AM kiennt] NT-DM-020 (đóng góp)
  sale_markup_pct?: string | null; // [2026-12-12 11:30 PM Nguyễn Văn Thủy] GIABAN — tỷ lệ lãi yêu cầu (0242) (đóng góp)
};

/** Thời hạn sử dụng của dòng products → object API (thiếu một cột = không khai). */
export const shelfLifeOf = (p: { shelf_life_value?: number | null; shelf_life_unit?: string | null; shelf_life_basis?: string | null }): ShelfLifeInput | null =>
  p.shelf_life_value && p.shelf_life_unit && p.shelf_life_basis ? { value: Number(p.shelf_life_value), unit: p.shelf_life_unit as ShelfLifeInput['unit'], basis: p.shelf_life_basis as ShelfLifeInput['basis'] } : null;

const num = (v: string | null | undefined) => (v === null || v === undefined ? null : Number(v));

export function productDto(p: ProductRow) {
  return {
    sku: p.sku, name: p.name, unit: p.unit, note: p.note,
    groupCode: p.group_code, industryCode: p.industry_code, brandCode: p.brand_code, typeCode: p.type_code,
    taxOutCode: p.tax_out_code, taxInCode: p.tax_in_code, exciseRate: num(p.excise_rate), isActive: p.is_active,
    barcode: p.barcode, imageUrl: p.image_url, description: p.description, weightKg: num(p.weight_kg), origin: p.origin,
    isMain: p.is_main, isUnder24m: p.is_under_24m, noSale: p.no_sale, exportAdjust: p.export_adjust, isKct: p.is_kct, trackIdentifier: p.track_identifier,
    parentSku: p.parent_sku, updatedAt: p.updated_at, isDraft: p.is_draft, draftCodes: p.draft_codes, variantCode: p.variant_code, sendToTax: p.send_to_tax ?? true, declareTax: p.declare_tax ?? true, hasMovements: p.has_movements ?? false,
    shelfLife: shelfLifeOf(p), saleMarkupPct: num(p.sale_markup_pct),
  };
}

const PRODUCT_COLS = [
  'sku', 'name', 'unit', 'note', 'group_code', 'industry_code', 'brand_code', 'type_code', 'tax_out_code', 'tax_in_code', 'excise_rate',
  'is_active', 'barcode', 'image_url', 'description', 'weight_kg', 'origin', 'is_main', 'is_under_24m', 'no_sale', 'export_adjust', 'is_kct', 'track_identifier', 'updated_at', 'parent_sku',
  'is_draft', 'draft_codes', // [2026-11-03 12:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — S024-28: mặt hàng nháp (0061)
  'shelf_life_value', 'shelf_life_unit', 'shelf_life_basis', // [2026-11-30 11:17 AM kiennt] NT-DM-020 — thời hạn sử dụng (0194) (đóng góp)
  'sale_markup_pct', // [2026-12-12 11:30 PM Nguyễn Văn Thủy] GIABAN — tỷ lệ lãi yêu cầu (0242) (đóng góp)
] as const;

/** Mã VAT ra mang nghĩa "không chịu thuế GTGT" — cờ is_kct suy từ mã VAT ra, không khai riêng. */
const KCT_OUT_CODES = new Set(['KCT', 'R00K']);

/** Trường của ProductInput → cột products (chỉ trường có gửi). */
function productPatch(b: ProductInput): Record<string, unknown> {
  const map: [keyof ProductInput, string, (v: unknown) => unknown][] = [
    ['name', 'name', (v) => v], ['unit', 'unit', (v) => v], ['note', 'note', (v) => v],
    ['groupCode', 'group_code', (v) => v || null], ['industryCode', 'industry_code', (v) => v || null], ['brandCode', 'brand_code', (v) => v || null], ['typeCode', 'type_code', (v) => v || null],
    // [2026-12-04 11:40 AM Nguyễn Văn Thủy] DM10 — bỏ ghi nhóm hạch toán (đóng góp)
    ['taxOutCode', 'tax_out_code', (v) => v || null], ['taxInCode', 'tax_in_code', (v) => v || null],
    ['exciseRate', 'excise_rate', (v) => (v === null || v === undefined ? null : v)], ['isActive', 'is_active', (v) => v],
    ['barcode', 'barcode', (v) => v ?? ''], ['imageUrl', 'image_url', (v) => v ?? ''], ['description', 'description', (v) => v ?? ''],
    ['weightKg', 'weight_kg', (v) => (v === null || v === undefined ? null : v)], ['origin', 'origin', (v) => v ?? ''],
    ['isMain', 'is_main', (v) => v], ['isUnder24m', 'is_under_24m', (v) => v], ['noSale', 'no_sale', (v) => v], ['exportAdjust', 'export_adjust', (v) => v],
    ['isKct', 'is_kct', (v) => v], ['trackIdentifier', 'track_identifier', (v) => v], ['parentSku', 'parent_sku', (v) => (typeof v === 'string' && v.trim() ? v.trim() : null)],
    ['saleMarkupPct', 'sale_markup_pct', (v) => (v === null || v === undefined ? null : String(v))], // [2026-12-12 11:30 PM Nguyễn Văn Thủy] GIABAN (0242) (đóng góp)
    ['declareTax', 'declare_tax', (v) => Boolean(v)], // [2026-12-14 10:53 PM Võ Hoàng] NGHIEM-THU — NT-DM-026: ô Khai thuế (0246); mã đuôi Z CSDL ép false (đóng góp)
  ];
  const out: Record<string, unknown> = {};
  for (const [k, col, f] of map) if (b[k] !== undefined) out[col] = f(b[k]);
  if (b.taxOutCode !== undefined) out.is_kct = KCT_OUT_CODES.has(String(b.taxOutCode ?? ''));
  // [2026-11-30 11:17 AM kiennt] NT-DM-020 — 3 cột thời hạn ghi cùng nhau (CSDL ép cùng có / cùng trống) (đóng góp)
  if (b.shelfLife !== undefined) Object.assign(out, b.shelfLife ? { shelf_life_value: b.shelfLife.value, shelf_life_unit: b.shelfLife.unit, shelf_life_basis: b.shelfLife.basis } : { shelf_life_value: null, shelf_life_unit: null, shelf_life_basis: null });
  return out;
}

/** Kiểm tra bộ đơn vị tính: đúng một đơn vị tỉ lệ 1, tối đa một đơn vị bán chính, không trùng tên. */
export const MAX_DVT = 10;
/** Tên hàng tối đa 50 ký tự (quy định đặt tên mặt hàng). */
export const MAX_TEN_HANG = 50;
// [2026-11-19 Nguyễn Văn Thủy] quy tắc đơn vị tính có mã (ITEM-BLOCK-014…018, docs/nghiep-vu/25); checkUnits giữ câu chữ cho nơi gọi cũ (đóng góp)
export function unitRule(units: UnitInput[]): { code: string; vars: Record<string, string | number> } | null {
  if (!units.length) return { code: 'ITEM-BLOCK-014', vars: { detail: 'chưa có đơn vị tính nào (cần đơn vị nhỏ nhất, tỉ lệ 1)' } };
  // [2026-11-12 Nguyễn Văn Thủy] mỗi mặt hàng tối đa 10 đơn vị tính (đóng góp)
  if (units.length > MAX_DVT) return { code: 'ITEM-BLOCK-017', vars: { max: MAX_DVT, count: units.length } };
  const names = new Set<string>();
  for (const u of units) {
    const n = u.unit.trim().toLowerCase();
    if (!n) return { code: 'ITEM-BLOCK-015', vars: { detail: 'tên đơn vị tính không được để trống' } };
    if (names.has(n)) return { code: 'ITEM-BLOCK-015', vars: { detail: `đơn vị "${u.unit}" bị trùng` } };
    names.add(n);
    if (!(u.ratio > 0)) return { code: 'ITEM-BLOCK-016', vars: { unit: u.unit } };
  }
  const base = units.filter((u) => Number(u.ratio) === 1);
  if (base.length !== 1) return { code: 'ITEM-BLOCK-014', vars: { detail: base.length ? `chỉ được một đơn vị tỉ lệ 1 (đang có: ${base.map((u) => u.unit).join(', ')})` : 'chưa có đơn vị tỉ lệ 1 (đơn vị nhỏ nhất)' } };
  if (units.filter((u) => u.isDefault).length > 1) return { code: 'ITEM-BLOCK-018', vars: { detail: 'chỉ được một đơn vị bán chính' } };
  if (units.filter((u) => u.isPurchaseDefault).length > 1) return { code: 'ITEM-BLOCK-018', vars: { detail: 'chỉ được một đơn vị mua mặc định' } };
  return null;
}
export function checkUnits(units: UnitInput[]): string | null {
  const r = unitRule(units);
  return r ? catalogFinding(r.code, r.vars).title : null;
}

/** Phát hiện có ô (field) theo khai báo quy tắc — để giao diện tô đỏ đúng ô. */
const ruleFinding = (code: string, vars: Record<string, string | number> = {}): CatalogFinding => catalogFinding(code, vars, CATALOG_HINTS[code]?.field ? { field: CATALOG_HINTS[code]!.field } : {});
/** Mã quy tắc trả 409 (trùng với dữ liệu đã có) thay vì 400. */
const CONFLICT_RULES = new Set(['ITEM-BLOCK-005', 'ITEM-BLOCK-006', 'ITEM-BLOCK-013']);
/**
 * Dừng lưu với MỌI điều chưa đạt (không dừng ở lỗi đầu): message liệt kê câu + mã, details.findings cho giao diện
 * (danh sách ✓ / ✗, tô đỏ ô), nhật ký kiểm ghi từ details.findings.
 */
export function ruleError(findings: CatalogFinding[]) {
  const msg = findings.length === 1 ? `${findings[0]!.title} (${findings[0]!.code})` : `${findings.length} điều chưa đạt: ${findings.map((f) => `${f.title} (${f.code})`).join(' · ')}`;
  return findings.some((f) => CONFLICT_RULES.has(f.code)) ? Errors.conflict(msg, { findings }) : Errors.validation(msg, { findings });
}

// [2026-11-18 Nguyễn Văn Thủy] dấu xoá danh mục ở catalog_trash (0160, bỏ catalog_tombstones) (đóng góp)
type TombEntity = 'product' | 'unit' | 'price' | 'price_list' | 'group';
async function tombstone(trx: Db, tenantId: string, entity: TombEntity, keys: string[], replacedByItemId?: string) {
  if (!keys.length) return;
  await addTombstones(trx, tenantId, entity, keys, replacedByItemId);
}
/** Ghi dấu xoá (luồng danh mục báo hệ thống bán hàng xoá theo); đổi / gộp mã kèm định danh mặt hàng thay thế. */
export async function addTombstones(trx: Db, tenantId: string, entity: TombEntity, keys: string[], replacedByItemId?: string): Promise<void> {
  if (!keys.length) return;
  const payload = JSON.stringify(replacedByItemId ? { replacedByItemId } : {});
  await trx.insertInto('catalog_trash').values(keys.map((key) => ({ tenant_id: tenantId, catalog: `tombstone.${entity}`, row_key: key, label: key, payload, deleted_by: 'system' }))).execute();
}

// ----------------------------------------------------------------------------------------------- họ mã (mã cha – mã con)

async function parentUnits(trx: Db, tenantId: string, sku: string): Promise<UnitInput[]> {
  const rows = await trx.selectFrom('product_units').selectAll().where('tenant_id', '=', tenantId).where('sku', '=', sku).orderBy('ratio').execute();
  return rows.map((u) => ({ unit: u.unit, ratio: Number(u.ratio), isDefault: u.is_default, isPurchaseDefault: u.is_purchase_default, weightKg: num(u.weight_kg), note: u.note }));
}

/**
 * Bộ ĐVT cho mã con mới tạo: mã con chưa khai (hoặc chỉ khai ĐVT nhỏ nhất) → lấy trọn bộ của mã cha, kể cả ĐVT bán chính / mua mặc
 * định (đơn vị nhỏ nhất theo tên mã con nếu khác). Mã con đã khai nhiều ĐVT → giữ của mã con, chỉ thêm ĐVT mã cha còn thiếu (trừ tỉ lệ 1)
 * và lấy ĐVT mua mặc định của mã cha nếu mã con chưa chọn.
 */
export function inheritUnits(own: UnitInput[] | undefined, parent: UnitInput[]): UnitInput[] | undefined {
  if (!parent.length) return own;
  const mine = (own ?? []).filter((u) => u.unit.trim());
  const key = (s: string) => s.trim().toLowerCase();
  if (mine.length <= 1) {
    const base = mine[0];
    const rest = parent.filter((u) => Number(u.ratio) !== 1 && (!base || key(u.unit) !== key(base.unit)));
    const pBase = parent.find((u) => Number(u.ratio) === 1);
    const b0 = base ? { ...base, ratio: 1, isDefault: pBase?.isDefault ?? base.isDefault, isPurchaseDefault: pBase?.isPurchaseDefault ?? base.isPurchaseDefault } : pBase;
    return [...(b0 ? [b0] : []), ...rest.map((u) => ({ ...u }))];
  }
  const have = new Set(mine.map((u) => key(u.unit)));
  const add = parent.filter((u) => Number(u.ratio) !== 1 && !have.has(key(u.unit))).map((u) => ({ ...u, isDefault: false, isPurchaseDefault: false }));
  const out = [...mine, ...add];
  const buy = parent.find((u) => u.isPurchaseDefault);
  if (buy && !out.some((u) => u.isPurchaseDefault)) for (const u of out) if (key(u.unit) === key(buy.unit)) u.isPurchaseDefault = true;
  return out;
}

// ----------------------------------------------------------------------------------------------- một mặt hàng

export async function getProduct(trx: Db, tenantId: string, sku: string) {
  const p = await trx.selectFrom('products').select([...PRODUCT_COLS, sql<string>`variant_code`.as('variant_code'), sql<boolean>`send_to_tax`.as('send_to_tax'), sql<boolean>`declare_tax`.as('declare_tax'), sql<boolean>`EXISTS (SELECT 1 FROM inventory_movements m WHERE m.tenant_id = products.tenant_id AND m.sku = products.sku)`.as('has_movements')]).where('tenant_id', '=', tenantId).where('sku', '=', sku).executeTakeFirst();
  if (!p) throw Errors.notFound(`mặt hàng ${sku}`);
  const [units, prices, md] = await Promise.all([
    trx.selectFrom('product_units').selectAll().where('tenant_id', '=', tenantId).where('sku', '=', sku).orderBy('ratio').orderBy('unit').execute(),
    trx.selectFrom('product_prices').selectAll().where('tenant_id', '=', tenantId).where('sku', '=', sku).execute(),
    mucDichTheoNhom(trx, tenantId, [sku]),
  ]);
  return {
    ...productDto(p as ProductRow),
    // [2026-12-08 01:30 AM Nguyễn Văn Thủy] DM — mục đích mua gợi ý theo nhóm hàng gần nhất có khai (0222), thay loại hàng (đóng góp)
    purchasePurposeCode: md.get(sku)?.md ?? null, purposeGroupName: md.get(sku)?.nhom ?? null,
    units: units.map((u) => ({ unit: u.unit, ratio: Number(u.ratio), isDefault: u.is_default, isPurchaseDefault: u.is_purchase_default, weightKg: num(u.weight_kg), note: u.note })),
    prices: prices.map((r) => ({ priceListCode: r.price_list_code, unit: r.unit, price: num(r.price), isDefaultUnit: r.is_default_unit, note: r.note })),
  };
}

/** Tên để so trùng: gộp khoảng trắng, không phân biệt hoa thường. */
export const normName = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

/** Mặt hàng khác đang mang tên này (so như normName), kể cả mặt hàng đã ngừng. null = tên chưa ai dùng. */
export async function sameNameProduct(trx: Db, tenantId: string, name: string, exceptSku = ''): Promise<{ sku: string; name: string; isActive: boolean } | null> {
  const n = normName(name);
  if (!n) return null;
  const r = await sql<{ sku: string; name: string; is_active: boolean }>`
    SELECT sku, name, is_active FROM products
     WHERE tenant_id = ${tenantId} AND sku <> ${exceptSku}
       AND lower(regexp_replace(trim(name), '\\s+', ' ', 'g')) = ${n}
     ORDER BY is_active DESC, sku LIMIT 1`.execute(trx);
  const x = r.rows[0];
  return x ? { sku: x.sku, name: x.name, isActive: x.is_active } : null;
}

/**
 * Lưu trọn một mặt hàng. units gửi kèm = THAY cả bộ đơn vị tính; prices gửi kèm = ghi các ô giá gửi lên (price null =
 * xoá ô giá đó). Dòng giá của đơn vị không còn trong bộ đơn vị tính bị xoá theo.
 */
// [2026-12-30 06:40 PM Nguyễn Văn Thủy] MA-Z — mã đuôi Z (hàng không hoá đơn) chỉ người có quyền cài đặt toàn đơn vị (settings:write) tạo mới (docs/nghiep-vu/72) (đóng góp)
export const QUYEN_TAO_MA_Z = 'settings:write';
export const MSG_MA_Z_QUAN_TRI = 'Mã đuôi Z (hàng không hoá đơn) do bộ phận IT / quản trị danh mục tạo';
export async function saveProduct(trx: Db, tenantId: string, actor: string, sku: string, b: ProductInput, opts: { isNew?: boolean; source?: string; quiet?: boolean; checkName?: boolean; by?: string; taoMaZ?: boolean } = {}) {
  const exists = await trx.selectFrom('products').select(['id', 'name']).where('tenant_id', '=', tenantId).where('sku', '=', sku).executeTakeFirst();
  if (!exists && laMaZ(sku) && !opts.taoMaZ) throw Errors.forbidden(MSG_MA_Z_QUAN_TRI); // MA-Z — tạo mới mã Z phải được phép rõ (taoMaZ)
  // [2026-11-19 Nguyễn Văn Thủy] kiểm hết một lượt, gom mọi điều chưa đạt (mã quy tắc + ô) rồi mới báo (docs/nghiep-vu/25) (đóng góp)
  // [2026-12-21 06:30 PM Võ Hoàng] NGHIEM-THU — NT-KHO-018 D-MA-2: mã mới không có khoảng trắng ở mọi chế độ (trước chỉ chặn gián tiếp qua luật chữ đầu / cuối, chế độ free bỏ luật đó) (đóng góp)
  if (opts.isNew && /\s/.test(sku)) throw Errors.validation('Mã hàng không được có khoảng trắng', { findings: [{ code: 'VALIDATION_ERROR', field: 'sku', title: 'Mã hàng có khoảng trắng' }] });
  const loi: CatalogFinding[] = [];
  if (opts.isNew && exists) loi.push(ruleFinding('ITEM-BLOCK-006', { sku }));
  if (opts.checkName && ((!exists && !(b.name ?? '').trim()) || (b.name !== undefined && !b.name.trim()))) loi.push(ruleFinding('ITEM-BLOCK-003'));
  // [2026-11-10 03:00 PM Nguyễn Văn Thủy] PHASE-026 — tên mặt hàng không trùng (đóng góp): kiểm khi thêm mới hoặc đổi tên, qua màn / Excel / thêm sản phẩm con.
  // Dữ liệu cũ đã trùng tên vẫn sửa được các ô khác (không đổi tên thì không kiểm). Nạp từ hệ thống bán hàng không kiểm.
  if (b.name !== undefined && (!exists || normName(exists.name) !== normName(b.name)) && b.name.trim().length > MAX_TEN_HANG) {
    loi.push(ruleFinding('ITEM-BLOCK-004', { max: MAX_TEN_HANG, len: b.name.trim().length }));
  }
  if (opts.checkName && b.name !== undefined && (!exists || normName(exists.name) !== normName(b.name))) {
    const same = await sameNameProduct(trx, tenantId, b.name, sku);
    if (same) loi.push(ruleFinding('ITEM-BLOCK-005', { name: same.name, other: `${same.sku}${same.isActive ? '' : ' (đã ngừng theo dõi)'}` }));
  }
  if (b.units) {
    // Tên ĐVT theo đúng cách viết trong danh mục ĐVT ("hộp" → "Hộp"); tên mới giữ nguyên, CSDL tự thêm vào danh mục.
    const known = new Map((await trx.selectFrom('unit_names').select('name').where('tenant_id', '=', tenantId).execute()).map((r) => [r.name.toLowerCase(), r.name]));
    b = { ...b, units: b.units.map((u) => { const n = u.unit.replace(/\s+/g, ' ').trim(); return { ...u, unit: known.get(n.toLowerCase()) ?? n }; }) };
    if (b.prices) b = { ...b, prices: b.prices.map((pr) => ({ ...pr, unit: b.units!.find((u) => u.unit.toLowerCase() === pr.unit.trim().toLowerCase())?.unit ?? pr.unit })) };
    const ur = unitRule(b.units!);
    // [2026-12-23 03:40 PM Nguyễn Văn Thủy] LOI-HDSD-#38 — dịch vụ (nhóm vai trò Dịch vụ) không khai đơn vị tính thì không chặn, khớp lời ghi trên form (đóng góp)
    const dvKhongDvt = ur && !b.units!.length && await nhomLaDichVu(trx, tenantId, b.groupCode ?? (exists ? (await trx.selectFrom('products').select('group_code').where('tenant_id', '=', tenantId).where('sku', '=', sku).executeTakeFirst())?.group_code : undefined));
    if (ur && !dvKhongDvt) loi.push(ruleFinding(ur.code, ur.vars));
  }
  for (const [kind, v] of [['group', b.groupCode], ['industry', b.industryCode], ['brand', b.brandCode], ['type', b.typeCode]] as const) {
    if (!v) continue;
    const found = await trx.selectFrom('item_classes').select('code').where('tenant_id', '=', tenantId).where('kind', '=', kind).where('code', '=', v).executeTakeFirst();
    if (!found) loi.push(ruleFinding('ITEM-BLOCK-009', { label: ({ group: 'Nhóm hàng', industry: 'Ngành hàng', brand: 'Nhãn hàng', type: 'Loại hàng' } as const)[kind], code: v }));
  }
  // [2026-11-12 Nguyễn Văn Thủy] mã cha suy theo mã (trigger 0112), không nhận từ người dùng; mã con tạo mới kế thừa ĐVT của mã cha (đóng góp)
  b = { ...b, parentSku: undefined };
  // [2026-11-12 Nguyễn Văn Thủy] mã mới: mã chính không có chữ đầu / cuối; mã biến thể = mã cha thêm chữ, phải có mã cha trước, nhóm theo mã cha (đóng góp)
  // [2026-12-21 06:00 PM Võ Hoàng] NGHIEM-THU — NT-KHO-018 D-MA-2: đơn vị giữ mã nguồn (code_rule = free) thì mặt hàng mới không suy mã cha từ dáng mã, không áp luật chữ đầu / cuối (đóng góp)
  const giuMaNguon = opts.isNew && (await codeRuleOf(trx, tenantId)) === 'free';
  const ps = giuMaNguon ? null : parentFromSku(sku);
  const parentRow = ps ? await trx.selectFrom('products').select(['sku', 'group_code', 'industry_code', 'brand_code', 'parent_sku']).where('tenant_id', '=', tenantId).where('sku', '=', ps).executeTakeFirst() : undefined;
  // Luật mã chỉ áp cho mặt hàng theo cây nhóm hàng (form / Excel luôn gửi nhóm); đường đồng bộ khác không có nhóm thì giữ mã nguồn.
  if (opts.isNew && !giuMaNguon && (b.groupCode || parentRow)) {
    if (ps && !parentRow) loi.push(ruleFinding('ITEM-BLOCK-008', { sku, detail: `chưa có mã cha ${ps} — khai mã cha trước` }));
    // [2026-11-20 kiennt] NT-DM-013 — phần cuối nhận cả chữ số: câu báo ghi "ký tự" (đóng góp)
    if (ps && sku.length - ps.length > 2) loi.push(ruleFinding('ITEM-BLOCK-008', { sku, detail: `chỉ thêm tối đa 2 ký tự quanh mã cha ${ps}` }));
    // [2026-11-21 kiennt] NT-DM-018 — mã biến thể MỚI chỉ thêm ở cuối mã cha; mã có chữ đầu đã có từ trước giữ nguyên (đóng góp)
    if (ps && !sku.toUpperCase().startsWith(ps)) loi.push(ruleFinding('ITEM-BLOCK-008', { sku, detail: `chỉ thêm ở cuối mã cha ${ps}, không thêm chữ ở đầu` }));
    // [2026-12-08 01:30 AM Nguyễn Văn Thủy] DM — mã tiền tố của loại hàng (CCDC000001, DV000001-A…) không theo luật mã nhóm hàng (0222) (đóng góp)
    // [2026-12-21 06:00 PM Võ Hoàng] NGHIEM-THU — NT-KHO-018 D-MA-3: chỉ miễn khi nhóm là nhóm mã linh động và mã mang đúng tiền tố nhóm (đóng góp)
    if (!ps && !maTienToHopNhom(sku, await tienToNhom(trx, tenantId, b.groupCode)) && (/[A-Z]$/i.test(sku) || (/^[A-Z]/i.test(sku) && !/^[A-Z][0-9]{8}$/i.test(sku)))) loi.push(ruleFinding('ITEM-BLOCK-007', { sku }));
  }
  // [2026-12-12 11:30 PM Nguyễn Văn Thủy] GIABAN — bảng giá tự động phần mềm tự ghi: bỏ các ô giá của bảng này gửi lên (0242) (đóng góp)
  if (b.prices?.length) {
    const auto = new Set((await trx.selectFrom('price_lists').select('code').where('tenant_id', '=', tenantId).where('is_auto', '=', true).execute()).map((l) => l.code));
    if (auto.size) b = { ...b, prices: b.prices.filter((pr) => !auto.has(pr.priceListCode)) };
  }
  // Giá bán: bảng giá phải có, ĐVT của giá phải có trong bộ ĐVT gửi lên (hoặc đang lưu) — kiểm trước khi ghi.
  if (b.prices?.length) {
    const lists = new Set((await trx.selectFrom('price_lists').select('code').where('tenant_id', '=', tenantId).execute()).map((l) => l.code));
    const unitSet = new Set(b.units ? b.units.map((u) => u.unit.trim()) : (await trx.selectFrom('product_units').select('unit').where('tenant_id', '=', tenantId).where('sku', '=', sku).execute()).map((u) => u.unit));
    for (const pr of b.prices) {
      if (!lists.has(pr.priceListCode)) { loi.push(ruleFinding('ITEM-BLOCK-011', { detail: `bảng giá ${pr.priceListCode} chưa có` })); break; }
      if (!unitSet.has(pr.unit)) { loi.push(ruleFinding('ITEM-BLOCK-011', { detail: `đơn vị "${pr.unit}" chưa có trong đơn vị tính của mặt hàng` })); break; }
    }
  }
  if (loi.length) throw ruleError(loi);
  if (parentRow) b = { ...b, groupCode: parentRow.group_code, industryCode: parentRow.industry_code, brandCode: parentRow.brand_code };
  if (!exists && parentRow) {
    b = { ...b, units: inheritUnits(b.units, await parentUnits(trx, tenantId, parentRow.sku)) };
    const ur = b.units ? unitRule(b.units) : null;
    if (ur) throw ruleError([ruleFinding(ur.code, ur.vars)]);
  }
  // [2026-12-04 Nguyễn Văn Thủy] HD — mặt hàng MỚI không gửi "theo dõi mã định danh" → lấy mặc định của loại hàng (0201) (đóng góp)
  if (!exists && b.trackIdentifier === undefined && b.typeCode) {
    const t = await trx.selectFrom('item_classes').select('track_identifier').where('tenant_id', '=', tenantId).where('kind', '=', 'type').where('code', '=', b.typeCode).executeTakeFirst();
    if (t?.track_identifier) b = { ...b, trackIdentifier: true };
  }
  const now = new Date();
  const patch: Record<string, unknown> = { ...productPatch(b), updated_at: now, updated_by: opts.by || actor };
  // Đơn vị nhỏ nhất (tỉ lệ 1) là ĐVT của mặt hàng.
  if (b.units) patch.unit = b.units.find((u) => Number(u.ratio) === 1)!.unit.trim();
  if (!exists) {
    await trx.insertInto('products').values({ tenant_id: tenantId, sku, name: b.name ?? '', unit: (patch.unit as string) ?? b.unit ?? '', source_system: opts.source ?? 'manual', created_by: opts.by || actor }).execute();
  }
  await trx.updateTable('products').set(patch).where('tenant_id', '=', tenantId).where('sku', '=', sku).execute();
  // Mã biến thể luôn cùng nhóm với mã cha: đổi nhóm mã cha thì các mã biến thể đổi theo.
  if (!ps && b.groupCode !== undefined) {
    await trx.updateTable('products').set({ group_code: b.groupCode, industry_code: b.industryCode ?? null, brand_code: b.brandCode ?? null, updated_at: now })
      .where('tenant_id', '=', tenantId).where('parent_sku', '=', sku).where('group_code', 'is distinct from', b.groupCode ?? null).execute();
  }
  // [2026-11-12 Nguyễn Văn Thủy] Biến thể / Gửi lên thuế không nhận từ người dùng: trigger products_variant_fill suy theo mã (0111), đuôi Z = không gửi thuế (đóng góp)
  // Hàng KCT (thuế bán ra KCT / R00K) chưa khai thuế mua vào → V13K (không chịu thuế đầu vào), không để phiếu mua tự lấy 8%.
  await trx.updateTable('products').set({ tax_in_code: 'V13K' }).where('tenant_id', '=', tenantId).where('sku', '=', sku).where('tax_in_code', 'is', null).where('tax_out_code', 'in', [...KCT_OUT_CODES]).execute();

  if (b.units) {
    const keep = b.units.map((u) => u.unit.trim());
    const gone = await trx.selectFrom('product_units').select('unit').where('tenant_id', '=', tenantId).where('sku', '=', sku).where('unit', 'not in', keep).execute();
    if (gone.length) {
      await trx.deleteFrom('product_units').where('tenant_id', '=', tenantId).where('sku', '=', sku).where('unit', 'not in', keep).execute();
      const dropped = await trx.deleteFrom('product_prices').where('tenant_id', '=', tenantId).where('sku', '=', sku).where('unit', 'not in', keep)
        .returning(['price_list_code', 'unit']).execute();
      await tombstone(trx, tenantId, 'unit', gone.map((g) => `${sku}|${g.unit}`));
      await tombstone(trx, tenantId, 'price', dropped.map((d) => `${d.price_list_code}|${sku}|${d.unit}`));
    }
    for (const u of b.units) {
      const values = { ratio: String(u.ratio), is_default: Boolean(u.isDefault), is_purchase_default: Boolean(u.isPurchaseDefault), weight_kg: u.weightKg === null || u.weightKg === undefined ? null : String(u.weightKg), note: u.note ?? '', updated_at: now };
      await trx.insertInto('product_units').values({ tenant_id: tenantId, sku, unit: u.unit.trim(), ...values })
        .onConflict((oc) => oc.columns(['tenant_id', 'sku', 'unit']).doUpdateSet(values)).execute();
    }
  }

  if (b.prices?.length) {
    const lists = new Set((await trx.selectFrom('price_lists').select('code').where('tenant_id', '=', tenantId).execute()).map((l) => l.code));
    const units = new Set((await trx.selectFrom('product_units').select('unit').where('tenant_id', '=', tenantId).where('sku', '=', sku).execute()).map((u) => u.unit));
    for (const pr of b.prices) {
      if (!lists.has(pr.priceListCode)) throw ruleError([ruleFinding('ITEM-BLOCK-011', { detail: `bảng giá ${pr.priceListCode} chưa có` })]);
      if (!units.has(pr.unit)) throw ruleError([ruleFinding('ITEM-BLOCK-011', { detail: `đơn vị "${pr.unit}" chưa có trong đơn vị tính của mặt hàng` })]);
    }
    for (const pr of b.prices) {
      const where = (q: any) => q.where('tenant_id', '=', tenantId).where('price_list_code', '=', pr.priceListCode).where('sku', '=', sku).where('unit', '=', pr.unit);
      if ((pr.price === null || pr.price === undefined) && !pr.isDefaultUnit) {
        const del = await where(trx.deleteFrom('product_prices')).returning('id').execute();
        if (del.length) await tombstone(trx, tenantId, 'price', [`${pr.priceListCode}|${sku}|${pr.unit}`]);
        continue;
      }
      const values = { price: pr.price === null || pr.price === undefined ? null : String(pr.price), is_default_unit: Boolean(pr.isDefaultUnit), note: pr.note ?? '', updated_at: now };
      await trx.insertInto('product_prices').values({ tenant_id: tenantId, price_list_code: pr.priceListCode, sku, unit: pr.unit, ...values })
        .onConflict((oc) => oc.columns(['tenant_id', 'price_list_code', 'sku', 'unit']).doUpdateSet(values)).execute();
    }
  }
  // Gate A ([2026-11-03 12:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — S024-28): còn lỗi chặn → nháp; vừa đủ → kích hoạt + bể chờ kiểm lại (mọi đường lưu đi qua đây).
  await applyItemGate(trx, { tenantId, actor, actorName: actor, kind: 'user', role: 'owner', permissions: new Set<string>() } as unknown as AuthContext, sku);
  if (opts.quiet) return null; // nạp hàng loạt: không ghi nhật ký từng mặt hàng, không đọc lại
  await writeAudit(trx, { tenantId, actor, action: exists ? 'catalog.product.save' : 'catalog.product.create', objectType: 'product', objectId: sku, after: b });
  return getProduct(trx, tenantId, sku);
}

/** Xoá mặt hàng chưa có nhập xuất (kèm đơn vị tính, giá) và báo hệ thống bán hàng xoá theo. */
/** Mặt hàng đã có nhập xuất chưa: theo mã hiện tại hoặc theo định danh (kể cả mã cũ trước khi đổi). [2026-11-10 09:00 AM Nguyễn Văn Thủy] PHASE-026 — khoá ô Gửi lên thuế khi mặt hàng đã có nhập xuất (đóng góp) */
export async function hasMovements(trx: Db, tenantId: string, sku: string): Promise<boolean> {
  const r = await sql<{ x: number }>`
    SELECT 1 AS x FROM inventory_movements m
     WHERE m.tenant_id = ${tenantId}
       AND (m.sku = ${sku} OR m.item_id = (SELECT c.item_id FROM item_codes c WHERE c.tenant_id = ${tenantId} AND c.kind = 'sku' AND c.code = ${sku} AND c.valid_to IS NULL LIMIT 1))
     LIMIT 1`.execute(trx);
  return r.rows.length > 0;
}

export async function deleteProduct(trx: Db, tenantId: string, actor: string, sku: string) {
  const before = await trx.selectFrom('products').selectAll().where('tenant_id', '=', tenantId).where('sku', '=', sku).executeTakeFirst();
  if (!before) throw Errors.notFound(`mặt hàng ${sku}`);
  const used = await trx.selectFrom('inventory_movements').select('sku').where('tenant_id', '=', tenantId).where('sku', '=', sku).limit(1).executeTakeFirst();
  if (used) throw ruleError([ruleFinding('ITEM-BLOCK-013', { sku })]);
  await trx.deleteFrom('product_prices').where('tenant_id', '=', tenantId).where('sku', '=', sku).execute();
  await trx.deleteFrom('product_units').where('tenant_id', '=', tenantId).where('sku', '=', sku).execute();
  await trx.deleteFrom('products').where('id', '=', before.id).execute();
  await tombstone(trx, tenantId, 'product', [sku]);
  await writeAudit(trx, { tenantId, actor, action: 'product.delete', objectType: 'product', objectId: sku, before });
}

// ----------------------------------------------------------------------------------------------- bảng giá

/**
 * Lưới giá của một bảng giá: MỌI mặt hàng × đơn vị tính (kể cả ô chưa khai giá, để điền), kèm giá bảng giá công ty để so.
 */
export async function listPriceRows(trx: Db, tenantId: string, code: string) {
  const list = await trx.selectFrom('price_lists').select(['code', 'is_company']).where('tenant_id', '=', tenantId).where('code', '=', code).executeTakeFirst();
  if (!list) throw Errors.notFound(`bảng giá ${code}`);
  const company = await trx.selectFrom('price_lists').select('code').where('tenant_id', '=', tenantId).where('is_company', '=', true).executeTakeFirst();
  const r = await sql<{
    sku: string; name: string; group_code: string | null; is_main: boolean; is_active: boolean; no_sale: boolean;
    unit: string; ratio: string; is_default: boolean; price: string | null; is_default_unit: boolean | null; company_price: string | null;
  }>`
    SELECT u.sku, p.name, p.group_code, p.is_main, p.is_active, p.no_sale, u.unit, u.ratio, u.is_default,
           pp.price, pp.is_default_unit, cp.price AS company_price
      FROM product_units u
      JOIN products p ON p.tenant_id = u.tenant_id AND p.sku = u.sku
      LEFT JOIN product_prices pp ON pp.tenant_id = u.tenant_id AND pp.price_list_code = ${code} AND pp.sku = u.sku AND pp.unit = u.unit
      LEFT JOIN product_prices cp ON cp.tenant_id = u.tenant_id AND cp.price_list_code = ${company?.code ?? ''} AND cp.sku = u.sku AND cp.unit = u.unit
     WHERE u.tenant_id = ${tenantId}
     ORDER BY u.sku, u.ratio`.execute(trx);
  return {
    code: list.code, isCompany: list.is_company, companyCode: company?.code ?? null,
    rows: r.rows.map((x) => ({
      sku: x.sku, name: x.name, groupCode: x.group_code, isMain: x.is_main, isActive: x.is_active, noSale: x.no_sale,
      unit: x.unit, ratio: Number(x.ratio), isDefault: x.is_default,
      price: num(x.price), isDefaultUnit: Boolean(x.is_default_unit), companyPrice: num(x.company_price),
    })),
  };
}

/** Ghi nhiều ô giá của một bảng giá (price null = bỏ giá ô đó). Ô phải đúng đơn vị tính đang có của mặt hàng. */
// [2026-12-14 06:20 PM Võ Hoàng] NGHIEM-THU — NT-DM-025 (luồng khai giá DM14 14/12): ghi nguyên tử cả lô (một lỗi → không ghi ô nào); expected = giá người dùng
// đã xem lúc kiểm tra — ô bị sửa đồng thời sau lúc xem thì báo lệch, không ghi; lịch sử giá cũ / mới / nguồn nhập (sửa giá | excel) trong nhật ký (đóng góp)
export async function savePriceRows(trx: Db, tenantId: string, actor: string, code: string, rows: { sku: string; unit: string; price: number | null; expected?: number | null }[], source: 'sua-gia' | 'excel' | 'khac' = 'khac') {
  const list = await trx.selectFrom('price_lists').select(['code', 'is_auto']).where('tenant_id', '=', tenantId).where('code', '=', code).executeTakeFirst();
  if (!list) throw Errors.notFound(`bảng giá ${code}`);
  if (list.is_auto) throw Errors.conflict('Bảng giá tự động do phần mềm tự ghi theo tỷ lệ lãi — không gõ giá tay; đổi tỷ lệ lãi ở mặt hàng hoặc nhóm hàng'); // [2026-12-12 11:30 PM Nguyễn Văn Thủy] GIABAN (đóng góp)
  if (!rows.length) return { saved: 0, removed: 0 };
  const skus = [...new Set(rows.map((x) => x.sku))];
  const has = new Set((await trx.selectFrom('product_units').select(['sku', 'unit']).where('tenant_id', '=', tenantId).where('sku', 'in', skus).execute()).map((u) => `${u.sku}|${u.unit}`));
  const bad = rows.filter((x) => !has.has(`${x.sku}|${x.unit}`));
  if (bad.length) throw Errors.validation(`Đơn vị chưa có ở mặt hàng: ${bad.slice(0, 5).map((x) => `${x.sku}/${x.unit}`).join(', ')}${bad.length > 5 ? '…' : ''}`);
  const dup = new Set<string>(); const trung = rows.filter((x) => { const k = `${x.sku}|${x.unit}`; if (dup.has(k)) return true; dup.add(k); return false; });
  if (trung.length) throw Errors.validation(`Trùng ô giá trong cùng lần ghi: ${trung.slice(0, 5).map((x) => `${x.sku}/${x.unit}`).join(', ')}`);
  const cuRows = await trx.selectFrom('product_prices').select(['sku', 'unit', 'price']).where('tenant_id', '=', tenantId).where('price_list_code', '=', code).where('sku', 'in', skus).execute();
  const cu = new Map(cuRows.map((x) => [`${x.sku}|${x.unit}`, x.price === null ? null : toNumber(x.price)]));
  const lech = rows.filter((x) => x.expected !== undefined && (cu.get(`${x.sku}|${x.unit}`) ?? null) !== x.expected);
  if (lech.length) throw Errors.conflict(`Giá đã bị sửa sau lúc kiểm tra: ${lech.slice(0, 5).map((x) => `${x.sku}/${x.unit} (lúc xem ${x.expected ?? 'trống'}, nay ${cu.get(`${x.sku}|${x.unit}`) ?? 'trống'})`).join(', ')} — tải lại và kiểm tra lại`);
  const now = new Date();
  let saved = 0;
  const removed: string[] = [];
  for (const x of rows) {
    const where = (q: any) => q.where('tenant_id', '=', tenantId).where('price_list_code', '=', code).where('sku', '=', x.sku).where('unit', '=', x.unit);
    if (x.price === null) {
      // Ô có chọn ĐVT bán chính riêng của bảng giá thì giữ dòng, chỉ bỏ giá.
      const del = await where(trx.deleteFrom('product_prices')).where('is_default_unit', '=', false).returning('id').execute();
      if (del.length) removed.push(`${code}|${x.sku}|${x.unit}`);
      else await where(trx.updateTable('product_prices')).set({ price: null, updated_at: now }).execute();
      continue;
    }
    await trx.insertInto('product_prices').values({ tenant_id: tenantId, price_list_code: code, sku: x.sku, unit: x.unit, price: String(x.price), updated_at: now })
      .onConflict((oc) => oc.columns(['tenant_id', 'price_list_code', 'sku', 'unit']).doUpdateSet({ price: String(x.price), updated_at: now })).execute();
    saved++;
  }
  if (removed.length) await tombstone(trx, tenantId, 'price', removed);
  await writeAudit(trx, { tenantId, actor, action: 'catalog.price_list.prices', objectType: 'price_list', objectId: code,
    before: { prices: rows.slice(0, 2000).map((x) => ({ sku: x.sku, unit: x.unit, price: cu.get(`${x.sku}|${x.unit}`) ?? null })) },
    after: { source, saved, removed: removed.length, rows: rows.slice(0, 2000).map(({ sku, unit, price }) => ({ sku, unit, price })) } });
  return { saved, removed: removed.length };
}

export async function listPriceLists(trx: Db, tenantId: string) {
  const [lists, branches, counts] = await Promise.all([
    trx.selectFrom('price_lists').selectAll().where('tenant_id', '=', tenantId).orderBy('is_company', 'desc').orderBy('code').execute(),
    trx.selectFrom('price_list_branches').selectAll().where('tenant_id', '=', tenantId).execute(),
    trx.selectFrom('product_prices').select(['price_list_code', (eb) => eb.fn.countAll<string>().as('n')]).where('tenant_id', '=', tenantId).where('price', 'is not', null).groupBy('price_list_code').execute(),
  ]);
  const n = new Map(counts.map((c) => [c.price_list_code, Number(c.n)]));
  // [2026-12-15 03:00 PM Võ Hoàng] NGHIEM-THU — NT-DM-028: bảng tự động của chi nhánh (autoBranchCode) + phạm vi giá tự động (autoScope, đọc ở bảng toàn công ty) — cột 0251 (đóng góp)
  // [2026-12-23 10:36 AM Võ Hoàng] NGHIEM-THU — NT-DM-030: + autoLevels — các cấp tổ chức có bảng giá tự động riêng (0266; chưa lưu = Chi nhánh) (đóng góp)
  const them = (l: object) => l as { auto_branch_code?: string; auto_scope?: string; auto_levels?: string[] | null };
  const capCua = (l: object) => { const c = (them(l).auto_levels ?? []).filter(Boolean); return c.length ? c : ['Chi nhánh']; };
  return lists.map((l) => ({
    code: l.code, name: l.name, isCompany: l.is_company, isAuto: l.is_auto, isActive: l.is_active, note: l.note, updatedAt: l.updated_at,
    ...(l.is_auto ? { autoBranchCode: them(l).auto_branch_code ?? '', autoScope: them(l).auto_scope === 'branch' ? 'branch' : 'company', ...(them(l).auto_branch_code ? {} : { autoLevels: capCua(l) }) } : {}),
    branchCodes: branches.filter((b) => b.price_list_code === l.code).map((b) => b.branch_code).sort(),
    pricedRows: n.get(l.code) ?? 0,
  }));
}

export async function savePriceList(trx: Db, tenantId: string, actor: string, code: string, b: { name: string; isCompany?: boolean; isActive?: boolean; note?: string }) {
  const values = { name: b.name, is_company: Boolean(b.isCompany), is_active: b.isActive ?? true, note: b.note ?? '', updated_at: new Date() };
  // [2026-12-12 11:30 PM Nguyễn Văn Thủy] GIABAN — bảng giá tự động không làm bảng giá công ty (0242) (đóng góp)
  if (values.is_company && (await trx.selectFrom('price_lists').select('is_auto').where('tenant_id', '=', tenantId).where('code', '=', code).executeTakeFirst())?.is_auto) throw Errors.conflict('Bảng giá tự động không làm bảng giá công ty được');
  if (values.is_company) await trx.updateTable('price_lists').set({ is_company: false, updated_at: new Date() }).where('tenant_id', '=', tenantId).where('code', '!=', code).where('is_company', '=', true).execute();
  await trx.insertInto('price_lists').values({ tenant_id: tenantId, code, ...values }).onConflict((oc) => oc.columns(['tenant_id', 'code']).doUpdateSet(values)).execute();
  await writeAudit(trx, { tenantId, actor, action: 'catalog.price_list.save', objectType: 'price_list', objectId: code, after: b });
}

export async function deletePriceList(trx: Db, tenantId: string, actor: string, code: string) {
  const l = await trx.selectFrom('price_lists').selectAll().where('tenant_id', '=', tenantId).where('code', '=', code).executeTakeFirst();
  if (!l) throw Errors.notFound(`bảng giá ${code}`);
  if (l.is_company) throw Errors.conflict('Không xoá được bảng giá công ty: chọn bảng giá khác làm bảng giá công ty trước');
  if (l.is_auto) throw Errors.conflict('Bảng giá tự động không xoá — muốn thôi dùng thì bỏ chọn Đang dùng'); // [2026-12-12 11:30 PM Nguyễn Văn Thủy] GIABAN (đóng góp)
  const assigned = await trx.selectFrom('price_list_branches').select('branch_code').where('tenant_id', '=', tenantId).where('price_list_code', '=', code).limit(1).executeTakeFirst();
  if (assigned) throw Errors.conflict(`Bảng giá ${code} đang áp cho chi nhánh ${assigned.branch_code}: gỡ chi nhánh trước`);
  await trx.deleteFrom('product_prices').where('tenant_id', '=', tenantId).where('price_list_code', '=', code).execute();
  await trx.deleteFrom('price_lists').where('id', '=', l.id).execute();
  await tombstone(trx, tenantId, 'price_list', [code]);
  await writeAudit(trx, { tenantId, actor, action: 'catalog.price_list.delete', objectType: 'price_list', objectId: code, before: l });
}

/** Gán các chi nhánh cho bảng giá (chi nhánh đang ở bảng giá khác thì chuyển sang). */
export async function setPriceListBranches(trx: Db, tenantId: string, actor: string, code: string, branchCodes: string[]) {
  const l = await trx.selectFrom('price_lists').select('code').where('tenant_id', '=', tenantId).where('code', '=', code).executeTakeFirst();
  if (!l) throw Errors.notFound(`bảng giá ${code}`);
  const known = new Set((await trx.selectFrom('branches').select('code').where('tenant_id', '=', tenantId).execute()).map((b) => b.code));
  const bad = branchCodes.filter((c) => !known.has(c));
  if (bad.length) throw Errors.validation(`Chi nhánh chưa có: ${bad.join(', ')}`);
  const now = new Date();
  await trx.deleteFrom('price_list_branches').where('tenant_id', '=', tenantId).where('price_list_code', '=', code).where('branch_code', 'not in', branchCodes.length ? branchCodes : ['']).execute();
  for (const bc of branchCodes) {
    await trx.insertInto('price_list_branches').values({ tenant_id: tenantId, branch_code: bc, price_list_code: code, updated_at: now })
      .onConflict((oc) => oc.columns(['tenant_id', 'branch_code']).doUpdateSet({ price_list_code: code, updated_at: now })).execute();
  }
  await trx.updateTable('price_lists').set({ updated_at: now }).where('tenant_id', '=', tenantId).where('code', '=', code).execute();
  await writeAudit(trx, { tenantId, actor, action: 'catalog.price_list.branches', objectType: 'price_list', objectId: code, after: { branchCodes } });
}

// ----------------------------------------------------------------------------------------------- luồng thay đổi

/** Con trỏ luồng: thời điểm + id cuối đã đọc (cùng thời điểm thì so id). Dạng "<ISO>|<id>". */
export interface Cursor { at: string; id: string }
export const parseCursor = (s?: string): Cursor => {
  const [at, id] = (s ?? '').split('|');
  return { at: at && !Number.isNaN(Date.parse(at)) ? at : '1970-01-01T00:00:00Z', id: id && /^\d+$/.test(id) ? id : '0' };
};
const cursorOf = (at: Date | string, id: string) => `${new Date(at).toISOString()}|${id}`;

/** Nhóm hàng (đủ cây), bảng giá, gán bảng giá – chi nhánh, mục đã xoá từ một thời điểm. Gọn, trả hết mỗi lần. */
export async function feedMeta(trx: Db, tenantId: string, since?: string) {
  const at = parseCursor(since).at;
  const [groups, lists, branches, tomb] = await Promise.all([
    trx.selectFrom('item_classes').select(['code', 'name', 'parent_code', 'sku_code', 'is_active', 'updated_at']).where('tenant_id', '=', tenantId).where('kind', '=', 'group').orderBy('code').execute(),
    listPriceLists(trx, tenantId),
    trx.selectFrom('price_list_branches').select(['branch_code', 'price_list_code']).where('tenant_id', '=', tenantId).execute(),
    trx.selectFrom('catalog_trash').select(['catalog', 'row_key', 'deleted_at', 'payload']).where('tenant_id', '=', tenantId).where('catalog', 'like', 'tombstone.%')
      .where('deleted_at', '>', new Date(at)).orderBy('deleted_at').execute(),
  ]);
  return {
    serverTime: new Date().toISOString(),
    groups: groups.map((g) => ({ code: g.code, name: g.name, parentCode: g.parent_code, skuCode: g.sku_code, isActive: g.is_active })),
    priceLists: lists.map(({ branchCodes: _b, pricedRows: _n, ...l }) => l),
    branches: branches.map((b) => ({ branchCode: b.branch_code, priceListCode: b.price_list_code })),
    // [2026-11-05 01:10 PM Nguyễn Văn Thủy] PHASE-026 — S026-22: mã bị bỏ vì đổi / gộp trỏ tới định danh thay thế (đóng góp)
    tombstones: tomb.map((t) => ({ entity: t.catalog.slice('tombstone.'.length), key: t.row_key, deletedAt: t.deleted_at,
      replacedByItemId: ((t.payload ?? {}) as { replacedByItemId?: string }).replacedByItemId ?? null })),
  };
}

/** Mặt hàng đổi sau con trỏ (kèm trọn bộ đơn vị tính, thuế suất ra). limit dòng mỗi lượt, next = con trỏ lượt sau. */
export async function feedProducts(trx: Db, tenantId: string, after?: string, limit = 1000) {
  const c = parseCursor(after);
  const rows = await trx.selectFrom('products as p')
    .leftJoin('tax_codes as t', (j) => j.onRef('t.tenant_id', '=', 'p.tenant_id').onRef('t.code', '=', 'p.tax_out_code'))
    .select(['p.id', ...PRODUCT_COLS.map((k) => `p.${k}` as const), 't.rate as tax_rate', sql<string>`p.variant_code`.as('variant_code'), sql<boolean>`p.send_to_tax`.as('send_to_tax'), sql<boolean>`p.declare_tax`.as('declare_tax')])
    .where('p.tenant_id', '=', tenantId)
    .where((eb) => eb.or([eb('p.updated_at', '>', new Date(c.at)), eb.and([eb('p.updated_at', '=', new Date(c.at)), eb('p.id', '>', c.id)])]))
    .orderBy('p.updated_at').orderBy('p.id').limit(limit).execute();
  const skus = rows.map((r) => r.sku);
  const units = skus.length ? await trx.selectFrom('product_units').selectAll().where('tenant_id', '=', tenantId).where('sku', 'in', skus).orderBy('ratio').execute() : [];
  const bySku = new Map<string, typeof units>();
  for (const u of units) bySku.set(u.sku, [...(bySku.get(u.sku) ?? []), u]);
  // [2026-11-05 01:10 PM Nguyễn Văn Thủy] PHASE-026 — S026-22: nguồn đổi mang định danh, hệ ngoài lưu itemId thay vì mã (đóng góp)
  const ids = skus.length ? await sql<{ code: string; item_id: string; parent_item_id: string | null }>`
    SELECT c.code, c.item_id, i.parent_item_id FROM item_codes c JOIN items i ON i.item_id = c.item_id
     WHERE c.tenant_id = ${tenantId} AND c.kind = 'sku' AND c.valid_to IS NULL AND c.code = ANY(${skus}::text[])`.execute(trx) : { rows: [] as { code: string; item_id: string; parent_item_id: string | null }[] };
  const idBySku = new Map(ids.rows.map((x) => [x.code, x]));
  const last = rows[rows.length - 1];
  return {
    items: rows.map((r) => ({
      ...productDto(r as unknown as ProductRow),
      itemId: idBySku.get(r.sku)?.item_id ?? null,
      parentItemId: idBySku.get(r.sku)?.parent_item_id ?? null,
      taxRate: r.tax_rate === null || r.tax_rate === undefined ? null : Number(r.tax_rate),
      units: (bySku.get(r.sku) ?? []).map((u) => ({ unit: u.unit, ratio: Number(u.ratio), isDefault: u.is_default, weightKg: num(u.weight_kg), note: u.note })),
    })),
    next: last ? cursorOf(last.updated_at, last.id) : after ?? cursorOf(c.at, c.id),
    more: rows.length === limit,
  };
}

/** Dòng giá đổi sau con trỏ. */
export async function feedPrices(trx: Db, tenantId: string, after?: string, limit = 5000) {
  const c = parseCursor(after);
  const rows = await trx.selectFrom('product_prices').selectAll()
    .where('tenant_id', '=', tenantId)
    .where((eb) => eb.or([eb('updated_at', '>', new Date(c.at)), eb.and([eb('updated_at', '=', new Date(c.at)), eb('id', '>', c.id)])]))
    .orderBy('updated_at').orderBy('id').limit(limit).execute();
  const last = rows[rows.length - 1];
  return {
    items: rows.map((r) => ({ priceListCode: r.price_list_code, sku: r.sku, unit: r.unit, price: num(r.price), isDefaultUnit: r.is_default_unit, note: r.note })),
    next: last ? cursorOf(last.updated_at, last.id) : after ?? cursorOf(c.at, c.id),
    more: rows.length === limit,
  };
}

// ----------------------------------------------------------------------------------------------- nạp dữ liệu ban đầu

export interface ImportInput {
  products?: (ProductInput & { sku: string })[];
  priceLists?: { code: string; name: string; isCompany?: boolean; isActive?: boolean; note?: string }[];
  branches?: { branchCode: string; priceListCode: string }[];
  prices?: (PriceInput & { sku: string })[];
  groupSkuCodes?: { code: string; skuCode: string }[];
}

/**
 * Nạp dữ liệu từ hệ thống bán hàng (lần chuyển sang khai ở phần mềm kế toán). Ghi đè theo khoá; mặt hàng chưa có thì
 * thêm. Bỏ qua (không lỗi) mã phân loại / đơn vị / bảng giá / chi nhánh chưa có — trả danh sách bỏ qua để xem lại.
 */
export async function importCatalog(trx: Db, tenantId: string, actor: string, b: ImportInput, opts: { taoMaZ?: boolean } = {}) {
  const skipped: string[] = [];
  const now = new Date();
  for (const l of b.priceLists ?? []) await savePriceList(trx, tenantId, actor, l.code, l);
  for (const g of b.groupSkuCodes ?? []) {
    await trx.updateTable('item_classes').set({ sku_code: g.skuCode, updated_at: now }).where('tenant_id', '=', tenantId).where('kind', '=', 'group').where('code', '=', g.code).execute();
  }
  const groups = new Set((await trx.selectFrom('item_classes').select('code').where('tenant_id', '=', tenantId).where('kind', '=', 'group').execute()).map((g) => g.code));
  // [2026-12-30 06:40 PM Nguyễn Văn Thủy] MA-Z — mã đuôi Z chưa có: chỉ người có quyền quản trị danh mục (settings:write) nạp được, còn lại bỏ qua kèm lý do (đóng góp)
  const zMoi = opts.taoMaZ ? new Set<string>() : new Set((b.products ?? []).map((p) => p.sku).filter((s) => laMaZ(s)));
  if (zMoi.size) for (const r of await trx.selectFrom('products').select('sku').where('tenant_id', '=', tenantId).where('sku', 'in', [...zMoi]).execute()) zMoi.delete(r.sku);
  for (const p of b.products ?? []) {
    if (zMoi.has(p.sku)) { skipped.push(`${p.sku}: ${MSG_MA_Z_QUAN_TRI}`); continue; }
    if (p.groupCode && !groups.has(p.groupCode)) { skipped.push(`${p.sku}: nhóm hàng ${p.groupCode} chưa có — bỏ nhóm`); p.groupCode = null; }
    p.industryCode = undefined; p.brandCode = undefined; p.typeCode = undefined; // giữ phân loại đang có ở phần mềm kế toán
    if (p.units && checkUnits(p.units)) {
      skipped.push(`${p.sku}: ${checkUnits(p.units)} — bỏ đơn vị tính`);
      p.units = undefined;
    }
    const { prices: _ignored, ...rest } = p;
    await saveProduct(trx, tenantId, actor, p.sku, rest, { source: 'import', quiet: true, taoMaZ: true });
  }
  if (b.prices?.length) {
    const lists = new Set((await trx.selectFrom('price_lists').select('code').where('tenant_id', '=', tenantId).execute()).map((l) => l.code));
    const units = await trx.selectFrom('product_units').select(['sku', 'unit']).where('tenant_id', '=', tenantId).where('sku', 'in', [...new Set(b.prices.map((x) => x.sku))]).execute();
    const has = new Set(units.map((u) => `${u.sku}|${u.unit}`));
    for (const pr of b.prices) {
      if (!lists.has(pr.priceListCode) || !has.has(`${pr.sku}|${pr.unit}`)) { skipped.push(`giá ${pr.priceListCode}/${pr.sku}/${pr.unit}: thiếu bảng giá hoặc đơn vị`); continue; }
      const values = { price: pr.price === null || pr.price === undefined ? null : String(pr.price), is_default_unit: Boolean(pr.isDefaultUnit), note: pr.note ?? '', updated_at: now };
      await trx.insertInto('product_prices').values({ tenant_id: tenantId, price_list_code: pr.priceListCode, sku: pr.sku, unit: pr.unit, ...values })
        .onConflict((oc) => oc.columns(['tenant_id', 'price_list_code', 'sku', 'unit']).doUpdateSet(values)).execute();
    }
  }
  if (b.branches?.length) {
    const known = new Set((await trx.selectFrom('branches').select('code').where('tenant_id', '=', tenantId).execute()).map((x) => x.code));
    for (const a of b.branches) {
      if (!known.has(a.branchCode)) { skipped.push(`chi nhánh ${a.branchCode} chưa có`); continue; }
      await trx.insertInto('price_list_branches').values({ tenant_id: tenantId, branch_code: a.branchCode, price_list_code: a.priceListCode, updated_at: now })
        .onConflict((oc) => oc.columns(['tenant_id', 'branch_code']).doUpdateSet({ price_list_code: a.priceListCode, updated_at: now })).execute();
    }
  }
  await writeAudit(trx, { tenantId, actor, action: 'catalog.import', objectType: 'catalog', objectId: `${b.products?.length ?? 0} mặt hàng`, after: { products: b.products?.length ?? 0, prices: b.prices?.length ?? 0, priceLists: b.priceLists?.length ?? 0, branches: b.branches?.length ?? 0 } });
  return {
    products: b.products?.length ?? 0, prices: b.prices?.length ?? 0, priceLists: b.priceLists?.length ?? 0, branches: b.branches?.length ?? 0,
    skipped: skipped.slice(0, 200), skippedCount: skipped.length,
  };
}

/** Mã hàng đã có chưa (ô nhập mã khi thêm mặt hàng). */
export async function skuExists(trx: Db, tenantId: string, sku: string) {
  const r = await sql<{ n: number }>`SELECT 1 AS n FROM products WHERE tenant_id = ${tenantId} AND sku = ${sku} LIMIT 1`.execute(trx);
  return r.rows.length > 0;
}
