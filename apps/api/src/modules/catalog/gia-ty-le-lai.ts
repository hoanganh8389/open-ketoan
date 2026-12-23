// @bizcity-layer M data/masterdata
// [2026-12-11 06:00 PM Nguyễn Văn Thủy] GIABAN — #20b GIÁ BÁN THEO TỶ LỆ LÃI: khai % lãi trên cây nhóm hàng (ngành / nhãn / nhóm, 0234); xem trước giá đề xuất
// của một bảng giá = giá vốn bình quân (kỳ đã tính gần nhất) × tỷ lệ quy đổi × (1 + % lãi) × (1 + thuế suất đầu ra), làm tròn lên 1.000 đ. Không tự ghi:
// người dùng chọn dòng rồi Áp dụng bằng lệnh ghi giá của bảng giá (savePriceRows) — giá vẫn khai một nơi. Thứ tự ưu tiên: ô đã có giá cố định không chọn sẵn;
// bảng giá chi nhánh: ô trống mà bảng giá công ty đã có giá thì đang lấy giá công ty → không chọn sẵn (đóng góp)
import { sql } from 'kysely';
import { toNumber, type Db } from '../../db/client.js';
import { Errors } from '../../core/errors.js';
import { writeAudit } from '../../core/audit.js';
import { addTombstones } from './catalog.service.js';

const LOAI = ['industry', 'brand', 'group'] as const;
type Loai = (typeof LOAI)[number];
const TEN_LOAI: Record<Loai, string> = { industry: 'ngành', brand: 'nhãn', group: 'nhóm' };

// [2026-12-14 06:00 PM Võ Hoàng] NGHIEM-THU — NT-DM-025 (đặc tả giá bán cố định 14/12): giá bán cố định = ROUND(giá vốn ĐVT × (1 + % lãi) / 500) × 500,
// làm tròn GẦN NHẤT 500 đ, điểm giữa làm tròn lên (half-up); KHÔNG nhân thuế GTGT (thay công thức cũ × (1 + thuế), làm tròn lên 1.000 đ) (đóng góp)
/** Làm tròn gần nhất bội 500 đ, điểm giữa làm tròn lên (506.250 → 506.500; 495.110 → 495.000; 495.330 → 495.500). */
export const tron500 = (v: number) => Math.floor(Math.round(v * 100) / 50000 + 0.5) * 500;
// [2026-12-14 10:30 PM Võ Hoàng] NGHIEM-THU — NT-DM-025 chốt Q1 (14/12): bảng giá bán là giá ĐÃ GỒM THUẾ (máy bán, product_prices) — giá bán cố định
// nhân thêm (1 + thuế suất đầu ra của mặt hàng) để lãi thực (trên giá chưa thuế) đúng bằng % khai; thuế 0 / không khai thuế thì đúng số của đặc tả (đóng góp)
/** Giá bán cố định (đã gồm thuế) của một ĐVT: giá vốn ĐVT gốc × hệ số quy đổi × (1 + % lãi / 100) × (1 + thuế / 100), làm tròn gần nhất 500 đ. */
export const giaCoDinh = (costBase: number, ratio: number, pct: number, tax = 0) => tron500((costBase * ratio * (100 + pct) * (100 + tax)) / 10000);

export async function listMarkups(trx: Db, tenantId: string) {
  const r = await trx.selectFrom('item_classes').select(['kind', 'code', 'name', 'parent_code', 'is_active', 'sale_markup_pct'])
    .where('tenant_id', '=', tenantId).where('kind', 'in', [...LOAI]).orderBy('kind').orderBy('code').execute();
  return r.map((x) => ({ kind: x.kind as Loai, code: x.code, name: x.name, parentCode: x.parent_code, isActive: x.is_active, pct: x.sale_markup_pct === null ? null : toNumber(x.sale_markup_pct) }));
}

export async function saveMarkups(trx: Db, tenantId: string, actor: string, rows: { kind: Loai; code: string; pct: number | null }[]) {
  const before = new Map((await listMarkups(trx, tenantId)).map((x) => [`${x.kind}|${x.code}`, x.pct]));
  const thieu = rows.filter((x) => !before.has(`${x.kind}|${x.code}`));
  if (thieu.length) throw Errors.validation(`Không có trong cây nhóm hàng: ${thieu.slice(0, 5).map((x) => `${TEN_LOAI[x.kind]} ${x.code}`).join(', ')}`);
  let doi = 0;
  for (const x of rows) {
    if ((before.get(`${x.kind}|${x.code}`) ?? null) === x.pct) continue;
    await trx.updateTable('item_classes').set({ sale_markup_pct: x.pct === null ? null : String(x.pct) })
      .where('tenant_id', '=', tenantId).where('kind', '=', x.kind).where('code', '=', x.code).execute();
    doi++;
  }
  if (doi) await writeAudit(trx, { tenantId, actor, action: 'catalog.sale_markup', objectType: 'item_class', objectId: 'ty-le-lai',
    before: Object.fromEntries(rows.map((x) => [`${x.kind}:${x.code}`, before.get(`${x.kind}|${x.code}`) ?? null])), after: Object.fromEntries(rows.map((x) => [`${x.kind}:${x.code}`, x.pct])) });
  // [2026-12-12 11:30 PM Nguyễn Văn Thủy] GIABAN — đổi % lãi thì ghi lại bảng giá tự động (đóng góp)
  if (doi) await capNhatGiaTuDong(trx, tenantId, actor);
  return { changed: doi };
}

/** Giá vốn bình quân hiện tại theo ĐVT gốc: kỳ đã tính gần nhất của từng mã (mọi nhóm tính giá, kho thường) — giá trị tồn / số lượng tồn,
 *  không tồn thì bình quân đơn giá. sku có thì chỉ lấy một mã (form khai mặt hàng). */
// [2026-12-15 03:00 PM Võ Hoàng] NGHIEM-THU — NT-DM-028: groups có thì chỉ các nhóm tính giá đó (giá vốn của một chi nhánh) (đóng góp)
export async function vonBinhQuan(trx: Db, tenantId: string, sku?: string, groups?: string[]) {
  const chiMa = sku ? sql`AND sku = ${sku}` : sql``;
  const nhom = (cot: string) => (groups ? sql`AND ${sql.ref(cot)}::text IN (${sql.join(groups.length ? groups : ['-'])})` : sql``);
  return new Map((await sql<{ sku: string; y: number; m: number; cost: string }>`
    WITH k AS (SELECT sku, max(year * 12 + month) AS p FROM inventory_costs WHERE tenant_id = ${tenantId} AND wh_type = '' AND unit_cost > 0 ${chiMa} ${nhom('cost_group')} GROUP BY sku)
    SELECT c.sku, max(c.year) AS y, max(c.month) AS m,
           (CASE WHEN sum(c.closing_qty) > 0 THEN sum(c.closing_value) / sum(c.closing_qty) ELSE avg(c.unit_cost) END)::text AS cost
      FROM inventory_costs c JOIN k ON k.sku = c.sku AND c.year * 12 + c.month = k.p
     WHERE c.tenant_id = ${tenantId} AND c.wh_type = '' AND c.unit_cost > 0 ${nhom('c.cost_group')}
     GROUP BY c.sku`.execute(trx)).rows.map((x) => [x.sku, { cost: toNumber(x.cost), ky: `${String(x.m).padStart(2, '0')}/${x.y}` }]));
}

// [2026-12-15 10:00 AM Võ Hoàng] NGHIEM-THU — NT-DM-027 (kế toán 15/12, thay NT-DM-025 chốt Q2): giá làm gốc cho giá bán cố định = GIÁ MUA NCC —
// cao nhất trong mọi dòng giá mua còn hiệu lực của mã (mọi NCC, mọi chi nhánh, cả giá chung), quy về ĐVT gốc, chưa thuế; mã chưa có giá mua NCC thì
// giá vốn bình quân kỳ đã tính gần nhất; không có cả hai thì cảnh báo, giữ giá cũ. Nguồn trả kèm để màn ghi rõ "lấy từ đâu" và mở MH38 (đóng góp)
/** Nguồn của giá làm gốc: giá mua NCC (dòng giá cao nhất) hoặc giá vốn bình quân. */
export type NguonGia =
  | { kind: 'ncc'; partnerCode: string | null; partnerName: string; branchCode: string; unit: string; price: number; incVat: boolean; rows: number }
  | { kind: 'von'; period: string; branchCode?: string };
export interface GiaGoc { cost: number; ky: string; from: string; source: NguonGia }
const vnd = (n: number) => Math.round(n).toLocaleString('vi-VN'); // i18n: miễn — số trong câu nguồn giá máy chủ trả (API tiếng Việt cố định)

/** Một dòng giá mua NCC còn hiệu lực, đã quy về ĐVT gốc, chưa thuế (cost). */
type DongGiaMua = { sku: string; cost: number; branchCode: string; source: Extract<NguonGia, { kind: 'ncc' }> };
/** Mọi dòng giá mua NCC đang dùng, có giá > 0, còn hiệu lực hôm nay (mọi NCC, mọi đơn vị khai giá). */
async function dongGiaMua(trx: Db, tenantId: string, skus?: string[]): Promise<DongGiaMua[]> {
  const chiMa = skus ? sql`AND s.sku IN (${sql.join(skus)})` : sql``;
  const r = await sql<{ sku: string; partner_code: string | null; partner_name: string | null; branch_code: string; unit: string; price: string; inc: boolean; ratio: string; rate: string | null }>`
    SELECT s.sku, s.partner_code, pa.name AS partner_name, s.branch_code, s.unit, s.price::text, s.price_includes_vat AS inc, u.ratio::text,
           COALESCE(ts.rate, ti.rate, tp.rate)::text AS rate
      FROM supplier_products s
      JOIN product_units u ON u.tenant_id = s.tenant_id AND u.sku = s.sku AND u.unit = s.unit
      JOIN products p ON p.tenant_id = s.tenant_id AND p.sku = s.sku
      LEFT JOIN partners pa ON pa.tenant_id = s.tenant_id AND pa.code = s.partner_code
      LEFT JOIN tax_codes ts ON ts.tenant_id = s.tenant_id AND ts.code = NULLIF(s.tax_code, '')
      LEFT JOIN tax_codes ti ON ti.tenant_id = s.tenant_id AND ti.code = p.tax_in_code
      LEFT JOIN tax_codes tp ON tp.tenant_id = s.tenant_id AND tp.code = p.tax_out_code
     WHERE s.tenant_id = ${tenantId} AND s.is_active AND s.price IS NOT NULL AND s.price > 0
       AND (s.valid_from IS NULL OR s.valid_from <= current_date) AND (s.valid_to IS NULL OR s.valid_to >= current_date) ${chiMa}`.execute(trx);
  return r.rows.map((x) => {
    const thue = toNumber(x.rate ?? '0'), gia = toNumber(x.price), ratio = toNumber(x.ratio) || 1;
    return { sku: x.sku, cost: (x.inc ? gia / (1 + thue / 100) : gia) / ratio, branchCode: x.branch_code ?? '',
      source: { kind: 'ncc', partnerCode: x.partner_code, partnerName: x.partner_name ?? '', branchCode: x.branch_code ?? '', unit: x.unit, price: gia, incVat: x.inc, rows: 0 } };
  });
}

/** Dòng cao nhất của từng mã trong các dòng cho trước; rows = số dòng của mã; spread = cao nhất / thấp nhất − 1 (%). */
function caoNhat(dong: DongGiaMua[]) {
  const out = new Map<string, { cost: number; min: number; source: Extract<NguonGia, { kind: 'ncc' }> }>();
  const dem = new Map<string, number>();
  for (const x of dong) {
    dem.set(x.sku, (dem.get(x.sku) ?? 0) + 1);
    const cu = out.get(x.sku);
    if (!cu) out.set(x.sku, { cost: x.cost, min: x.cost, source: { ...x.source } });
    else {
      cu.min = Math.min(cu.min, x.cost);
      if (x.cost > cu.cost) Object.assign(cu, { cost: x.cost, source: { ...x.source } });
    }
  }
  for (const [sku, v] of out) v.source.rows = dem.get(sku) ?? 1;
  return out;
}

/** Giá mua NCC cao nhất của từng mã (ĐVT gốc, chưa thuế): mọi NCC, mọi chi nhánh, dòng đang dùng, có giá > 0, còn hiệu lực hôm nay. */
export async function giaMuaNccCaoNhat(trx: Db, tenantId: string, skus?: string[]) {
  return new Map([...caoNhat(await dongGiaMua(trx, tenantId, skus))].map(([sku, v]) => [sku, { cost: v.cost, source: v.source }]));
}

/** Câu nguồn hiện cho người dùng, vd "giá mua NCC NCC01 Vinamilk · CN CN02: 300.000 / Thùng (gồm thuế) — cao nhất trong 3 giá mua". */
export function tenNguon(s: NguonGia): string {
  if (s.kind === 'von') return `giá vốn bình quân kỳ ${s.period}${s.branchCode ? ` · CN ${s.branchCode}` : ''}`;
  const ncc = s.partnerCode ? `NCC ${s.partnerCode}${s.partnerName ? ` ${s.partnerName}` : ''}` : 'giá mua chung (mọi NCC)';
  return `giá mua ${ncc} · ${s.branchCode ? `CN ${s.branchCode}` : 'mọi chi nhánh'}: ${vnd(s.price)} / ${s.unit}${s.incVat ? ' (gồm thuế)' : ''}${s.rows > 1 ? ` — cao nhất trong ${s.rows} giá mua` : ''}`;
}

/** Giá làm gốc cho giá bán cố định: giá mua NCC cao nhất, chưa có thì giá vốn bình quân. from = câu nguồn, source = nguồn để mở màn gốc. */
export async function giaVonApGia(trx: Db, tenantId: string, skus?: string[]) {
  const out = new Map<string, GiaGoc>();
  for (const [sku, m] of await giaMuaNccCaoNhat(trx, tenantId, skus)) out.set(sku, { cost: m.cost, ky: '', from: tenNguon(m.source), source: m.source });
  if (skus && skus.every((s) => out.has(s))) return out;
  const von = await vonBinhQuan(trx, tenantId, skus?.length === 1 ? skus[0] : undefined);
  for (const [sku, v] of von) {
    if (out.has(sku) || (skus && !skus.includes(sku))) continue;
    const source: NguonGia = { kind: 'von', period: v.ky };
    out.set(sku, { ...v, from: tenNguon(source), source });
  }
  return out;
}

// [2026-12-15 03:00 PM Võ Hoàng] NGHIEM-THU — NT-DM-028 (chốt 15/12): GIÁ BÁN TỰ ĐỘNG THEO CHI NHÁNH. Chi nhánh = đơn vị đang dùng có tên cấp
// "Chi nhánh" ở sơ đồ tổ chức (như cay-tuong-thich: cửa hàng thuộc chi nhánh gần nhất phía trên). Giá làm gốc của một chi nhánh, theo thứ tự:
//   1. giá mua NCC khai cho chính chi nhánh hoặc đơn vị bên dưới (cao nhất);  2. chưa có thì khai ở cấp trên gần nhất (vd Miền);
//   3. rồi giá khai ở Công ty (đơn vị khai trống / gốc cây);  4. rồi giá vốn bình quân của các nhóm tính giá trong chi nhánh;
//   không có gì thì cảnh báo, giữ giá cũ. Các giá NCC ở mức được dùng chênh nhau trên 15% thì cảnh báo (vẫn ghi theo giá cao nhất) (đóng góp)
export const CHENH_GIA_NCC_PCT = 15;
export type PhamViGiaTuDong = 'company' | 'branch';
type DonVi = { id: string; code: string; name: string; parent: string | null; label: string; levelName: string; active: boolean; unit: string | null };
const boDau = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').trim().toLowerCase();
export interface ChiNhanh { code: string; name: string; /** Tên cấp ở DM16 (Miền, Tỉnh, Chi nhánh…) — NT-DM-030. */ level: string; /** Mã của đơn vị + các đơn vị bên dưới (trừ nhánh con đã có bảng riêng). */ subtree: string[]; /** Mã các cấp trên, gần trước; gốc cây cuối. */ up: string[]; groups: string[] }

// [2026-12-23 10:35 AM Võ Hoàng] NGHIEM-THU — NT-DM-030 (chốt 23/12): đơn vị có bảng giá tự động riêng = đơn vị đang dùng ở MỘT HAY NHIỀU cấp đã tích
//   (tên cấp DM16: Miền, Vùng, Tỉnh, Chi nhánh…), không còn cứng chữ "Chi nhánh". Cấp lồng nhau được: shop lấy bảng của đơn vị gần nhất phía trên
//   (khung nhìn branch_prices 0251). Không truyền levels thì đọc cấp đã lưu ở bảng tự động toàn công ty (0266) (đóng góp)
/** Các đơn vị (đang dùng) có bảng giá tự động riêng theo cấp đã tích, kèm cây con, chuỗi cấp trên, nhóm tính giá vốn. */
export async function chiNhanhCuaDonVi(trx: Db, tenantId: string, levels?: readonly string[]): Promise<ChiNhanh[]> {
  const cap = new Set((levels ?? (await docCapGia(trx, tenantId))).map(boDau).filter(Boolean));
  const ds = (await sql<{ id: string; code: string; name: string; unit_parent_id: string | null; level_label: string; is_active: boolean; accounting_unit_id: string | null }>`
    SELECT id::text, code, name, unit_parent_id::text, level_label, is_active, accounting_unit_id::text FROM branches WHERE tenant_id = ${tenantId}`.execute(trx)).rows
    .map((r): DonVi => ({ id: r.id, code: r.code, name: r.name, parent: r.unit_parent_id, label: boDau(r.level_label ?? ''), levelName: (r.level_label ?? '').trim(), active: r.is_active, unit: r.accounting_unit_id }));
  const byId = new Map(ds.map((d) => [d.id, d]));
  const con = new Map<string, DonVi[]>();
  for (const d of ds) if (d.parent) con.set(d.parent, [...(con.get(d.parent) ?? []), d]);
  // Cấp lồng nhau: cây con dừng ở đơn vị con có bảng riêng (vd Miền không gộp giá nhập / giá vốn của Tỉnh đã có bảng riêng) — NT-DM-030
  const coBang = (d: DonVi) => d.active && cap.has(d.label);
  const cay = (d: DonVi): DonVi[] => { const out = [d]; for (let i = 0; i < out.length && i < 100_000; i++) out.push(...(con.get(out[i]!.id) ?? []).filter((c) => !coBang(c))); return out; };
  return ds.filter(coBang).sort((a, b) => a.code.localeCompare(b.code)).map((cn) => {
    const sub = cay(cn);
    const up: string[] = [];
    for (let x = cn.parent ? byId.get(cn.parent) : undefined, n = 0; x && n < 40; x = x.parent ? byId.get(x.parent) : undefined, n++) up.push(x.code);
    return { code: cn.code, name: cn.name, level: cn.levelName, subtree: sub.map((d) => d.code), up, groups: [...new Set(sub.filter((d) => d.active).map((d) => d.unit ?? '0'))] };
  });
}

/** Giá làm gốc cho bảng tự động của một chi nhánh; spread = các mã có giá NCC (ở mức được dùng) chênh quá CHENH_GIA_NCC_PCT. */
export async function giaGocChiNhanh(trx: Db, tenantId: string, cn: ChiNhanh, skus?: string[], dong?: DongGiaMua[]) {
  const tatCa = dong ?? (await dongGiaMua(trx, tenantId, skus));
  // Các mức: [cây con của chi nhánh], [cấp trên 1], …, [gốc cây + khai trống (Công ty)].
  const goc = cn.up.length ? cn.up[cn.up.length - 1]! : '';
  const muc: Set<string>[] = [new Set(cn.subtree), ...cn.up.slice(0, -1).map((c) => new Set([c])), new Set([goc, ''])];
  const tenMuc = (i: number) => (i === 0 ? 'chi nhánh' : i === muc.length - 1 ? 'Công ty' : `cấp trên ${cn.up[i - 1]}`);
  const out = new Map<string, GiaGoc>();
  const spread: { sku: string; pct: number; min: number; max: number; level: string }[] = [];
  const conLai = new Set(tatCa.map((x) => x.sku));
  muc.forEach((m, i) => {
    const o = caoNhat(tatCa.filter((x) => conLai.has(x.sku) && m.has(x.branchCode)));
    for (const [sku, v] of o) {
      conLai.delete(sku);
      out.set(sku, { cost: v.cost, ky: '', from: tenNguon(v.source), source: v.source });
      const pct = v.min > 0 ? (v.cost / v.min - 1) * 100 : 0;
      if (pct > CHENH_GIA_NCC_PCT + 1e-9) spread.push({ sku, pct: Math.round(pct * 10) / 10, min: v.min, max: v.cost, level: tenMuc(i) });
    }
  });
  if (!skus || !skus.every((s) => out.has(s))) {
    for (const [sku, v] of await vonBinhQuan(trx, tenantId, skus?.length === 1 ? skus[0] : undefined, cn.groups)) {
      if (out.has(sku) || (skus && !skus.includes(sku))) continue;
      const source: NguonGia = { kind: 'von', period: v.ky, branchCode: cn.code };
      out.set(sku, { ...v, from: tenNguon(source), source });
    }
  }
  return { von: out, spread };
}

// [2026-12-16 10:15 AM Võ Hoàng] NGHIEM-THU — NT-DM-028 (góp ý 16/12): DM10 thẻ Giá bán — giá làm gốc của MỘT mã theo từng chi nhánh (cùng luồng
//   giaGocChiNhanh dùng khi ghi bảng TU-DONG-<chi nhánh>) để màn ghi rõ mỗi dòng "Giá bán cố định · CN …" lấy gốc từ đâu. Một giá toàn quốc → rỗng (đóng góp)
export interface GiaGocCn { branchCode: string; name: string; cost: number | null; period: string; source: NguonGia | null }
export async function giaGocMotMaTheoChiNhanh(trx: Db, tenantId: string, sku: string): Promise<{ scope: PhamViGiaTuDong; rows: GiaGocCn[] }> {
  const scope = await docPhamViGia(trx, tenantId);
  if (scope !== 'branch') return { scope, rows: [] };
  const dong = await dongGiaMua(trx, tenantId, [sku]);
  const rows: GiaGocCn[] = [];
  for (const cn of await chiNhanhCuaDonVi(trx, tenantId)) {
    const v = (await giaGocChiNhanh(trx, tenantId, cn, [sku], dong)).von.get(sku);
    rows.push({ branchCode: cn.code, name: cn.name, cost: v ? v.cost : null, period: v?.ky ?? '', source: v?.source ?? null });
  }
  return { scope, rows };
}

/** Phạm vi giá bán tự động (cài đặt chung, lưu ở bảng tự động toàn công ty — 0251). Chưa có bảng = company. */
export async function docPhamViGia(trx: Db, tenantId: string): Promise<PhamViGiaTuDong> {
  const r = (await sql<{ auto_scope: string }>`
    SELECT auto_scope FROM price_lists WHERE tenant_id = ${tenantId} AND is_auto AND auto_branch_code = ''`.execute(trx)).rows[0];
  return r?.auto_scope === 'branch' ? 'branch' : 'company';
}

// [2026-12-23 10:35 AM Võ Hoàng] NGHIEM-THU — NT-DM-030: các cấp có bảng giá tự động riêng (0266); bản cũ chưa lưu cấp = "Chi nhánh" như 0251 (đóng góp)
export const CAP_MAC_DINH = 'Chi nhánh';
/** Tên cấp đã tích (giữ chữ như DM16). Chưa lưu = [Chi nhánh]. */
export async function docCapGia(trx: Db, tenantId: string): Promise<string[]> {
  const r = (await sql<{ auto_levels: string[] | null }>`
    SELECT auto_levels FROM price_lists WHERE tenant_id = ${tenantId} AND is_auto AND auto_branch_code = ''`.execute(trx)).rows[0];
  const ds = (r?.auto_levels ?? []).map((x) => x.trim()).filter(Boolean);
  return ds.length ? ds : [CAP_MAC_DINH];
}

export interface DongDeXuat {
  sku: string; name: string; unit: string; ratio: number; isDefault: boolean;
  /** Giá vốn bình quân của ĐVT này (đã nhân tỷ lệ quy đổi), kỳ lấy giá vốn MM/YYYY. */
  cost: number | null; costPeriod: string; /** Nguồn giá làm gốc: giá mua NCC … / giá vốn bình quân kỳ … (NT-DM-027). */ costFrom: string; costSource: NguonGia | null; pct: number | null; pctFrom: string; taxRate: number;
  suggested: number | null; price: number | null; companyPrice: number | null; preselect: boolean; reason: string;
}

// [2026-12-12 11:30 PM Nguyễn Văn Thủy] GIABAN — % lãi áp cho một mã: % khai trên mặt hàng, trống thì nhóm → nhãn → ngành (đóng góp)
type MaLai = { own_pct: string | null; group_code: string | null; brand_code: string | null; industry_code: string | null };
function layLai(pct: Map<string, { pct: number; name: string }>, x: MaLai): { pct: number; from: string } | undefined {
  if (x.own_pct !== null) return { pct: toNumber(x.own_pct), from: 'mặt hàng' };
  const y = ([['group', x.group_code], ['brand', x.brand_code], ['industry', x.industry_code]] as [Loai, string | null][])
    .map(([k, c]) => (c ? { k, c, v: pct.get(`${k}|${c}`) } : undefined)).find((z) => z?.v);
  return y ? { pct: y.v!.pct, from: `${TEN_LOAI[y.k]} ${y.v!.name || y.c}` } : undefined;
}

/** Xem trước giá đề xuất theo tỷ lệ lãi cho một bảng giá. Chỉ đọc. */
export async function previewMarkupPrices(trx: Db, tenantId: string, code: string): Promise<{ code: string; isCompany: boolean; rows: DongDeXuat[] }> {
  const list = await trx.selectFrom('price_lists').select(['code', 'is_company']).where('tenant_id', '=', tenantId).where('code', '=', code).executeTakeFirst();
  if (!list) throw Errors.notFound(`bảng giá ${code}`);
  const company = await trx.selectFrom('price_lists').select('code').where('tenant_id', '=', tenantId).where('is_company', '=', true).executeTakeFirst();
  const pct = new Map((await listMarkups(trx, tenantId)).filter((x) => x.pct !== null).map((x) => [`${x.kind}|${x.code}`, { pct: x.pct!, name: x.name }]));
  const thue = new Map((await trx.selectFrom('tax_codes').select(['code', 'rate']).where('tenant_id', '=', tenantId).execute()).map((x) => [x.code, toNumber(x.rate)]));
  // [2026-12-15 03:00 PM Võ Hoàng] NGHIEM-THU — NT-DM-028: bảng tự động của chi nhánh → giá làm gốc của chi nhánh đó (đóng góp)
  const cnMa = (await sql<{ auto_branch_code: string }>`SELECT auto_branch_code FROM price_lists WHERE tenant_id = ${tenantId} AND code = ${code}`.execute(trx)).rows[0]?.auto_branch_code ?? '';
  const cn = cnMa ? (await chiNhanhCuaDonVi(trx, tenantId)).find((c) => c.code === cnMa) : undefined;
  const von = cn ? (await giaGocChiNhanh(trx, tenantId, cn)).von : await giaVonApGia(trx, tenantId);
  const r = await sql<{ sku: string; name: string; own_pct: string | null; group_code: string | null; brand_code: string | null; industry_code: string | null; tax_out_code: string | null;
    unit: string; ratio: string; is_default: boolean; price: string | null; company_price: string | null }>`
    SELECT u.sku, p.name, p.sale_markup_pct::text AS own_pct, p.group_code, p.brand_code, p.industry_code, p.tax_out_code, u.unit, u.ratio::text, u.is_default, pp.price::text, cp.price::text AS company_price
      FROM product_units u
      JOIN products p ON p.tenant_id = u.tenant_id AND p.sku = u.sku AND p.is_active AND NOT p.no_sale
      LEFT JOIN product_prices pp ON pp.tenant_id = u.tenant_id AND pp.price_list_code = ${code} AND pp.sku = u.sku AND pp.unit = u.unit
      LEFT JOIN product_prices cp ON cp.tenant_id = u.tenant_id AND cp.price_list_code = ${company?.code ?? ''} AND cp.sku = u.sku AND cp.unit = u.unit
     WHERE u.tenant_id = ${tenantId}
     ORDER BY u.sku, u.ratio`.execute(trx);
  const rows = r.rows.map((x): DongDeXuat => {
    const lay = layLai(pct, x);
    const ratio = toNumber(x.ratio) || 1;
    const v = von.get(x.sku);
    const tax = thueCua(thue, x.tax_out_code);
    const cost = v ? Math.round(v.cost * ratio) : null;
    const price = x.price === null ? null : toNumber(x.price), companyPrice = x.company_price === null ? null : toNumber(x.company_price);
    const suggested = v && lay ? giaCoDinh(v.cost, ratio, lay.pct, tax) : null; // [2026-12-14 10:30 PM Võ Hoàng] NT-DM-025 — × (1 + thuế), tròn 500 đ (đóng góp)
    const reason = !lay ? 'Chưa khai tỷ lệ lãi cho mặt hàng / nhóm / nhãn / ngành của mã' : cost === null ? 'Chưa khai giá mua NCC và chưa có giá vốn bình quân'
      : price !== null ? 'Đã có giá cố định — chỉ ghi đè khi chọn' : !list.is_company && companyPrice !== null ? 'Đang lấy giá bảng giá công ty — chỉ ghi khi chọn' : '';
    return { sku: x.sku, name: x.name, unit: x.unit, ratio, isDefault: x.is_default, cost, costPeriod: v?.ky ?? '', costFrom: v?.from ?? '', costSource: v?.source ?? null, pct: lay?.pct ?? null,
      pctFrom: lay?.from ?? '', taxRate: tax, suggested, price, companyPrice,
      preselect: suggested !== null && price === null && (list.is_company || companyPrice === null) && suggested !== price, reason };
  });
  return { code: list.code, isCompany: list.is_company, rows };
}

// [2026-12-11 10:00 PM Nguyễn Văn Thủy] GIABAN — lãi thực tế của một ngành / nhãn / nhóm để khai % có căn cứ: mỗi mã đang bán có giá công ty
// (ĐVT bán chính) và giá vốn → lãi thực = giá bán chưa thuế ÷ giá vốn − 1. Biểu đồ phân bố + danh sách mã lãi thấp nhất ở màn Tỷ lệ lãi (đóng góp)
export interface DongLaiThuc { sku: string; name: string; unit: string; cost: number | null; price: number | null; taxRate: number; markup: number | null }
export async function markupInsight(trx: Db, tenantId: string, kind: Loai, code: string) {
  const ds = await listMarkups(trx, tenantId);
  const node = ds.find((x) => x.kind === kind && x.code === code);
  if (!node) throw Errors.notFound(`${TEN_LOAI[kind]} ${code}`);
  // % đang áp cho cấp này: tự khai, không thì lấy cấp trên (nhóm → nhãn → ngành).
  const cha = (k: Loai, c: string | null) => (c ? ds.find((x) => x.kind === k && x.code === c) : undefined);
  const chuoi = [node, ...(kind === 'group' ? [cha('brand', node.parentCode)] : []), ...(kind !== 'industry' ? [cha('industry', kind === 'group' ? cha('brand', node.parentCode)?.parentCode ?? null : node.parentCode)] : [])];
  const ap = chuoi.find((x) => x && x.pct !== null);
  const company = await trx.selectFrom('price_lists').select('code').where('tenant_id', '=', tenantId).where('is_company', '=', true).executeTakeFirst();
  const thue = new Map((await trx.selectFrom('tax_codes').select(['code', 'rate']).where('tenant_id', '=', tenantId).execute()).map((x) => [x.code, toNumber(x.rate)]));
  const von = await vonBinhQuan(trx, tenantId);
  const cot = kind === 'group' ? sql.ref('p.group_code') : kind === 'brand' ? sql.ref('p.brand_code') : sql.ref('p.industry_code');
  const r = await sql<{ sku: string; name: string; unit: string; ratio: string; tax_out_code: string | null; price: string | null }>`
    SELECT p.sku, p.name, u.unit, u.ratio::text, p.tax_out_code, pp.price::text
      FROM products p
      JOIN product_units u ON u.tenant_id = p.tenant_id AND u.sku = p.sku AND u.is_default
      LEFT JOIN product_prices pp ON pp.tenant_id = p.tenant_id AND pp.price_list_code = ${company?.code ?? ''} AND pp.sku = p.sku AND pp.unit = u.unit
     WHERE p.tenant_id = ${tenantId} AND p.is_active AND NOT p.no_sale AND ${cot} = ${code}
     ORDER BY p.sku`.execute(trx);
  const rows = r.rows.map((x): DongLaiThuc => {
    const v = von.get(x.sku);
    const tax = x.tax_out_code ? (thue.get(x.tax_out_code) ?? 0) : 0;
    const cost = v ? Math.round(v.cost * (toNumber(x.ratio) || 1)) : null;
    const price = x.price === null ? null : toNumber(x.price);
    const markup = cost && price ? Math.round(((price / (1 + tax / 100)) / cost - 1) * 1000) / 10 : null;
    return { sku: x.sku, name: x.name, unit: x.unit, cost, price, taxRate: tax, markup };
  });
  return { kind, code, name: node.name, pct: node.pct, applied: ap ? { pct: ap.pct!, from: `${TEN_LOAI[ap.kind]} ${ap.name}` } : null, rows };
}

// [2026-12-12 11:30 PM Nguyễn Văn Thủy] GIABAN — BẢNG GIÁ TỰ ĐỘNG (0240, yêu cầu tester 12/12): phần mềm tự ghi giá = giá vốn bình quân × quy đổi ĐVT
// × (1 + % lãi) × (1 + thuế đầu ra), làm tròn lên 1.000 đ; % lãi của mặt hàng → nhóm → nhãn → ngành. Hàng chính không vào (luôn giá công ty).
// Mã chưa có giá vốn hoặc chưa khai % thì bỏ khỏi bảng (bán hàng lấy giá công ty). Không gõ tay ở bảng này. (đóng góp)
// [2026-12-14 11:50 AM Võ Hoàng] NGHIEM-THU — NT-DM-024 (kế toán chốt 14/12): hàng chính CŨNG vào bảng giá tự động — máy bán dùng khi mã chưa có giá
// công ty (khung nhìn 0245); mã chưa có giá vốn thì lấy giá mua NCC (giaVonApGia) — lưu mặt hàng mới là có ngay dòng giá tự động (đóng góp)
export const MA_BANG_TU_DONG = 'TU-DONG';

// [2026-12-23 10:35 AM Võ Hoàng] NGHIEM-THU — NT-DM-030 (góp ý 23/12): ghi chú bảng tự động trước đây chỉ ghi lúc TẠO bảng → bảng tạo trước 14/12 còn câu của
//   công thức cũ (UAT: "× (1 + thuế), làm tròn lên 1.000 đ") trong khi giá đã tính theo công thức mới. Mỗi lần ghi lại giá, ghi chú là câu
//   phần mềm từng tự ghi thì thay bằng câu của công thức đang chạy; ghi chú người dùng tự sửa giữ nguyên (đóng góp)
export const GHI_CHU_TOAN_QUOC = 'Giá bán cố định — phần mềm tự ghi: giá vốn × (1 + % lãi) × (1 + thuế bán ra), làm tròn gần nhất 500 đ';
export const ghiChuDonVi = (cn: Pick<ChiNhanh, 'code' | 'level'>) =>
  `Giá bán cố định của ${cn.level || 'đơn vị'} ${cn.code} — phần mềm tự ghi: giá nhập NCC của ${cn.level ? cn.level.toLowerCase() : 'đơn vị'} (chưa có thì cấp trên, Công ty, giá vốn bình quân) × (1 + % lãi) × (1 + thuế bán ra), làm tròn gần nhất 500 đ`;
/** Ghi chú do phần mềm tự ghi (mọi bản từng có), không phải chữ người dùng gõ. */
export const laGhiChuTuDong = (note: string | null | undefined) => {
  const n = (note ?? '').trim();
  return n === '' || n.startsWith('Phần mềm tự ghi: giá vốn') || /^Giá bán cố định( của [^—]+)? — phần mềm tự ghi:/.test(n);
};
async function chuanGhiChu(trx: Db, tenantId: string, code: string, note: string | null, dung: string) {
  if (note !== dung && laGhiChuTuDong(note)) await sql`UPDATE price_lists SET note = ${dung}, updated_at = now() WHERE tenant_id = ${tenantId} AND code = ${code}`.execute(trx);
}

export async function bangGiaTuDong(trx: Db, tenantId: string): Promise<string> {
  // [2026-12-15 03:00 PM Võ Hoàng] NGHIEM-THU — NT-DM-028: nhiều bảng tự động (mỗi chi nhánh một) — bảng toàn công ty là auto_branch_code rỗng (đóng góp)
  const co = (await sql<{ code: string; note: string | null }>`SELECT code, note FROM price_lists WHERE tenant_id = ${tenantId} AND is_auto AND auto_branch_code = ''`.execute(trx)).rows[0];
  if (co) { await chuanGhiChu(trx, tenantId, co.code, co.note, GHI_CHU_TOAN_QUOC); return co.code; }
  await trx.insertInto('price_lists').values({ tenant_id: tenantId, code: MA_BANG_TU_DONG, name: 'Bảng giá tự động (theo tỷ lệ lãi)', is_auto: true,
    note: GHI_CHU_TOAN_QUOC }).onConflict((oc) => oc.columns(['tenant_id', 'code']).doNothing()).execute();
  const lai = await trx.selectFrom('price_lists').select(['code', 'is_auto']).where('tenant_id', '=', tenantId).where('code', '=', MA_BANG_TU_DONG).executeTakeFirst();
  if (!lai?.is_auto) throw Errors.conflict(`Mã bảng giá ${MA_BANG_TU_DONG} đang dùng cho bảng giá khác — đổi mã bảng giá đó để phần mềm tạo bảng giá tự động`);
  return lai.code;
}

/** Bảng tự động của một chi nhánh (tạo nếu chưa có, bật Đang dùng). Mã TU-DONG-<mã chi nhánh>. */
async function bangGiaTuDongChiNhanh(trx: Db, tenantId: string, cn: ChiNhanh): Promise<string> {
  const co = (await sql<{ code: string; is_active: boolean; note: string | null }>`
    SELECT code, is_active, note FROM price_lists WHERE tenant_id = ${tenantId} AND is_auto AND auto_branch_code = ${cn.code}`.execute(trx)).rows[0];
  if (co) {
    await chuanGhiChu(trx, tenantId, co.code, co.note, ghiChuDonVi(cn));
    if (!co.is_active) await sql`UPDATE price_lists SET is_active = true, updated_at = now() WHERE tenant_id = ${tenantId} AND code = ${co.code}`.execute(trx);
    return co.code;
  }
  const code = `${MA_BANG_TU_DONG}-${cn.code}`;
  const trung = await trx.selectFrom('price_lists').select('code').where('tenant_id', '=', tenantId).where('code', '=', code).executeTakeFirst();
  if (trung) throw Errors.conflict(`Mã bảng giá ${code} đang dùng cho bảng giá khác — đổi mã bảng giá đó để phần mềm tạo bảng giá tự động của chi nhánh ${cn.code}`);
  await sql`INSERT INTO price_lists (tenant_id, code, name, is_auto, auto_branch_code, note)
    VALUES (${tenantId}, ${code}, ${`Bảng giá tự động — ${cn.name}`}, true, ${cn.code},
            ${ghiChuDonVi(cn)})`.execute(trx);
  return code;
}

// [2026-12-14 06:00 PM Võ Hoàng] NGHIEM-THU — NT-DM-025 (đặc tả giá bán cố định 14/12): (1) công thức giaCoDinh — không nhân thuế, tròn gần nhất 500 đ;
// (2) mã thiếu giá vốn / giá vốn 0 / thiếu % lãi / hệ số quy đổi không hợp lệ → GIỮ giá hợp lệ cũ + cảnh báo (trước đây xoá dòng); chỉ bỏ dòng khi mặt hàng
// ngừng theo dõi / không bán hoặc ĐVT đã gỡ; (3) lịch sử từng ô: giá cũ, giá mới, giá vốn, % lãi, thời điểm, trạng thái (nhật ký catalog.price_list.auto) (đóng góp)
// [2026-12-16 09:10 AM Võ Hoàng] NGHIEM-THU — NT-DM-028 (góp ý 16/12): mã lý do ổn định để màn gom nhóm / dịch (không so bằng chữ), kèm tên hàng, chi nhánh, số chênh (đóng góp)
/** Mã lý do cảnh báo của bảng tự động: thiếu giá gốc · giá gốc 0 · thiếu % lãi · % lãi âm · hệ số ĐVT sai · giá NCC chênh quá ngưỡng. */
export type MaCanhBaoGia = 'thieu-goc' | 'goc-0' | 'thieu-lai' | 'lai-am' | 'he-so' | 'chenh-ncc';
export interface CanhBaoGia { sku: string; unit: string; reason: string; keptPrice: number | null; code: MaCanhBaoGia; name?: string;
  /** NT-DM-028: bảng tự động của chi nhánh có cảnh báo (trống = bảng toàn công ty). */ list?: string; branchCode?: string;
  /** Cảnh báo chênh giá NCC: % chênh, giá thấp / cao nhất (ĐVT gốc, chưa thuế), mức giá được dùng. */ spread?: { pct: number; min: number; max: number; level: string } }
export interface DoiGia { sku: string; unit: string; old: number | null; new: number; cost: number; pct: number; tax: number; costFrom: string; costSource: NguonGia }
/** Thuế suất đầu ra (%) của mã thuế mặt hàng; mã là số ("10") thì dùng luôn; không khai = 0. */
const thueCua = (thue: Map<string, number>, code: string | null) => (code ? (thue.get(code) ?? (Number.isFinite(Number(code)) ? Number(code) : 0)) : 0);

/** Mã + ĐVT của các mặt hàng đang bán (để ghi bảng tự động). */
type DongMa = MaLai & { sku: string; name: string; unit: string; ratio: string; tax_out_code: string | null; is_default: boolean };

/** Ghi một bảng tự động từ giá làm gốc cho trước. Không đổi thì không ghi. cn = mã chi nhánh của bảng (trống = bảng toàn công ty). */
async function ghiBangTuDong(trx: Db, tenantId: string, actor: string, code: string, ctx: { rows: DongMa[]; pct: Map<string, { pct: number; name: string }>; thue: Map<string, number> },
  von: Map<string, GiaGoc>, skus: string[] | undefined, cn = '', them: CanhBaoGia[] = []) {
  const chiMa = (cot: string) => (skus ? sql`AND ${sql.ref(cot)} IN (${sql.join(skus)})` : sql``);
  const cu = new Map((await sql<{ sku: string; unit: string; price: string | null }>`
    SELECT sku, unit, price::text FROM product_prices WHERE tenant_id = ${tenantId} AND price_list_code = ${code} ${chiMa('sku')}`.execute(trx)).rows
    .map((x) => [`${x.sku}|${x.unit}`, x.price === null ? null : toNumber(x.price)]));
  const conBan = new Set<string>();
  const doi: DoiGia[] = [];
  const warnings: CanhBaoGia[] = [...them];
  for (const x of ctx.rows) {
    const k = `${x.sku}|${x.unit}`;
    conBan.add(k);
    const lay = layLai(ctx.pct, x), v = von.get(x.sku), ratio = toNumber(x.ratio);
    const [ma, reason]: [MaCanhBaoGia | '', string] = !v ? ['thieu-goc', 'Thiếu giá mua NCC và giá vốn bình quân (chưa khai giá mua, chưa tính giá vốn kỳ nào)'] : !(v.cost > 0) ? ['goc-0', 'Giá làm gốc bằng 0']
      : !lay ? ['thieu-lai', 'Chưa khai tỷ lệ lãi yêu cầu (mặt hàng / nhóm / nhãn / ngành)'] : lay.pct < 0 ? ['lai-am', 'Tỷ lệ lãi âm'] : !(ratio > 0) ? ['he-so', 'Hệ số quy đổi ĐVT không hợp lệ'] : ['', ''];
    if (ma) { warnings.push({ sku: x.sku, name: x.name, unit: x.unit, code: ma, reason: (cn ? `CN ${cn}: ` : '') + reason, keptPrice: cu.get(k) ?? null, ...(cn ? { list: code, branchCode: cn } : {}) }); continue; }
    const tax = thueCua(ctx.thue, x.tax_out_code);
    const gia = giaCoDinh(v!.cost, ratio, lay!.pct, tax);
    if (cu.get(k) !== gia) doi.push({ sku: x.sku, unit: x.unit, old: cu.get(k) ?? null, new: gia, cost: Math.round(v!.cost * ratio), pct: lay!.pct, tax, costFrom: v!.from, costSource: v!.source });
  }
  const now = new Date();
  for (const d of doi) {
    await trx.insertInto('product_prices').values({ tenant_id: tenantId, price_list_code: code, sku: d.sku, unit: d.unit, price: String(d.new), updated_at: now })
      .onConflict((oc) => oc.columns(['tenant_id', 'price_list_code', 'sku', 'unit']).doUpdateSet({ price: String(d.new), updated_at: now })).execute();
  }
  // Bỏ dòng chỉ khi mặt hàng ngừng theo dõi / không bán, hoặc ĐVT đã gỡ — thiếu giá vốn / % lãi thì giữ giá cũ (cảnh báo).
  const bo = [...cu.keys()].filter((k) => !conBan.has(k));
  for (const k of bo) {
    const [sku, unit] = k.split('|') as [string, string];
    await trx.deleteFrom('product_prices').where('tenant_id', '=', tenantId).where('price_list_code', '=', code).where('sku', '=', sku).where('unit', '=', unit).execute();
  }
  await addTombstones(trx, tenantId, 'price', bo.map((k) => `${code}|${k}`));
  if (doi.length || bo.length) {
    await trx.updateTable('price_lists').set({ updated_at: now }).where('tenant_id', '=', tenantId).where('code', '=', code).execute();
    await writeAudit(trx, { tenantId, actor, action: 'catalog.price_list.auto', objectType: 'price_list', objectId: code,
      before: { prices: doi.slice(0, 2000).map((d) => ({ sku: d.sku, unit: d.unit, price: d.old })) },
      after: { status: warnings.length ? 'ghi-mot-phan' : 'thanh-cong', saved: doi.length, removed: bo.length, skus: skus?.slice(0, 50) ?? 'all',
        changes: doi.slice(0, 2000), removedRows: bo.slice(0, 500), warnings: warnings.slice(0, 500) } });
  }
  return { saved: doi.length, removed: bo.length, warnings };
}

/** Ghi lại bảng giá tự động (bảng giá bán cố định); skus có thì chỉ các mã đó (lưu mặt hàng), không thì toàn bộ. Chạy lại bao nhiêu lần cũng ra cùng kết quả.
 *  NT-DM-028: phạm vi theo chi nhánh thì ghi thêm bảng của từng chi nhánh; bảng chi nhánh không còn dùng thì tắt Đang dùng. */
export async function capNhatGiaTuDong(trx: Db, tenantId: string, actor: string, skus?: string[]) {
  if (skus && !skus.length) return { code: '', saved: 0, removed: 0, warnings: [] as CanhBaoGia[], scope: 'company' as PhamViGiaTuDong, lists: [] as { code: string; branchCode: string; name: string; saved: number; removed: number }[], national: { code: '', saved: 0, removed: 0 } };
  const code = await bangGiaTuDong(trx, tenantId);
  const pct = new Map((await listMarkups(trx, tenantId)).filter((x) => x.pct !== null).map((x) => [`${x.kind}|${x.code}`, { pct: x.pct!, name: x.name }]));
  const thue = new Map((await trx.selectFrom('tax_codes').select(['code', 'rate']).where('tenant_id', '=', tenantId).execute()).map((x) => [x.code, toNumber(x.rate)]));
  const chiMa = (cot: string) => (skus ? sql`AND ${sql.ref(cot)} IN (${sql.join(skus)})` : sql``);
  const rows = (await sql<DongMa>`
    SELECT u.sku, p.name, p.sale_markup_pct::text AS own_pct, p.group_code, p.brand_code, p.industry_code, p.tax_out_code, u.unit, u.ratio::text, u.is_default
      FROM product_units u
      JOIN products p ON p.tenant_id = u.tenant_id AND p.sku = u.sku AND p.is_active AND NOT p.no_sale
     WHERE u.tenant_id = ${tenantId} ${chiMa('u.sku')}`.execute(trx)).rows;
  const ctx = { rows, pct, thue };
  const toanQuoc = await ghiBangTuDong(trx, tenantId, actor, code, ctx, await giaVonApGia(trx, tenantId, skus), skus);
  const scope = await docPhamViGia(trx, tenantId);
  const levels = scope === 'branch' ? await docCapGia(trx, tenantId) : [];
  const cns = scope === 'branch' ? await chiNhanhCuaDonVi(trx, tenantId, levels) : [];
  const lists: { code: string; branchCode: string; name: string; level: string; saved: number; removed: number }[] = [];
  const warnings = [...toanQuoc.warnings];
  if (cns.length) {
    const dong = await dongGiaMua(trx, tenantId, skus);
    const donVi = new Map(rows.filter((x) => x.is_default).map((x) => [x.sku, x]));
    for (const cn of cns) {
      const bang = await bangGiaTuDongChiNhanh(trx, tenantId, cn);
      const { von, spread } = await giaGocChiNhanh(trx, tenantId, cn, skus, dong);
      const chenh: CanhBaoGia[] = spread.filter((s) => donVi.has(s.sku)).map((s) => ({ sku: s.sku, name: donVi.get(s.sku)!.name, unit: donVi.get(s.sku)!.unit, keptPrice: null, code: 'chenh-ncc', list: bang, branchCode: cn.code,
        spread: { pct: s.pct, min: Math.round(s.min), max: Math.round(s.max), level: s.level },
        reason: `${cn.level || 'CN'} ${cn.code}: giá nhập NCC (${s.level}) chênh ${s.pct}% — thấp nhất ${vnd(s.min)}, cao nhất ${vnd(s.max)} / ĐVT gốc; vẫn ghi theo giá cao nhất, kiểm lại dòng giá ở MH38` }));
      const kq = await ghiBangTuDong(trx, tenantId, actor, bang, ctx, von, skus, cn.code, chenh);
      lists.push({ code: bang, branchCode: cn.code, name: cn.name, level: cn.level, saved: kq.saved, removed: kq.removed });
      warnings.push(...kq.warnings);
    }
  }
  // Bảng chi nhánh không còn dùng (đổi về một giá toàn quốc, hoặc đơn vị thôi là chi nhánh): tắt Đang dùng, giữ dữ liệu để bật lại.
  const dangDung = cns.map((c) => c.code);
  await sql`UPDATE price_lists SET is_active = false, updated_at = now()
     WHERE tenant_id = ${tenantId} AND is_auto AND auto_branch_code <> '' AND is_active
       AND NOT (auto_branch_code IN (${sql.join(dangDung.length ? dangDung : [''])}))`.execute(trx);
  return { code, saved: toanQuoc.saved + lists.reduce((s, l) => s + l.saved, 0), removed: toanQuoc.removed + lists.reduce((s, l) => s + l.removed, 0), warnings, scope, levels, lists,
    national: { code, saved: toanQuoc.saved, removed: toanQuoc.removed } };
}

// [2026-12-15 03:00 PM Võ Hoàng] NGHIEM-THU — NT-DM-028: đổi cài đặt chung phạm vi giá bán tự động (ô chọn ở DM14) — ghi cờ ở bảng toàn công ty,
// nhật ký trước / sau, rồi ghi lại giá tự động ngay trong cùng giao dịch (theo chi nhánh: tạo / điền bảng từng chi nhánh) (đóng góp)
// [2026-12-23 10:36 AM Võ Hoàng] NGHIEM-THU — NT-DM-030: theo đơn vị → nhận các cấp đã tích (levels; không gửi = giữ cấp đang lưu, mặc định Chi nhánh);
//   cấp phải có ít nhất một đơn vị đang dùng; nhật ký trước / sau gồm cả cấp (đóng góp)
export async function datPhamViGia(trx: Db, tenantId: string, actor: string, scope: PhamViGiaTuDong, levels?: readonly string[]) {
  const code = await bangGiaTuDong(trx, tenantId);
  const truoc = await docPhamViGia(trx, tenantId);
  const capTruoc = await docCapGia(trx, tenantId);
  const cap = scope === 'branch' ? [...new Map((levels ?? capTruoc).map((x) => x.trim()).filter(Boolean).map((x) => [boDau(x), x])).values()] : capTruoc;
  if (scope === 'branch') {
    if (!cap.length) throw Errors.validation('Chọn ít nhất một cấp tổ chức có bảng giá riêng (vd Miền, Tỉnh, Chi nhánh)');
    const dv = await chiNhanhCuaDonVi(trx, tenantId, cap);
    const thieu = cap.filter((c) => !dv.some((d) => boDau(d.level) === boDau(c)));
    if (thieu.length) throw Errors.validation(`Chưa có đơn vị đang dùng nào ở cấp ${thieu.map((c) => `"${c}"`).join(', ')} (tên cấp ở DM16 Sơ đồ tổ chức) — khai tên cấp cho đơn vị trước hoặc bỏ tích cấp đó`);
  }
  const doiCap = scope === 'branch' && (cap.length !== capTruoc.length || cap.some((c, i) => c !== capTruoc[i]));
  if (truoc !== scope || doiCap) {
    await sql`UPDATE price_lists SET auto_scope = ${scope}, auto_levels = ${cap}::text[], updated_at = now() WHERE tenant_id = ${tenantId} AND code = ${code}`.execute(trx);
    await writeAudit(trx, { tenantId, actor, action: 'catalog.price_list.auto_scope', objectType: 'price_list', objectId: code, before: { scope: truoc, levels: capTruoc }, after: { scope, levels: cap } });
  }
  return capNhatGiaTuDong(trx, tenantId, actor);
}
