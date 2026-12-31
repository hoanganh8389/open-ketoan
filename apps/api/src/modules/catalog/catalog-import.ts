// @bizcity-layer M data/masterdata
/**
 * NHẬP EXCEL MẶT HÀNG (DM10): kiểm tra từng dòng TRƯỚC khi ghi, báo rõ dòng lỗi; bấm ghi thì chỉ ghi dòng đúng.
 *   - Mã hàng là khoá: chưa có → thêm mới (bắt buộc Tên hàng, ĐVT); đã có → cập nhật, ô trống giữ nguyên.
 *   - Nhóm / ngành / nhãn / loại hàng: ghi mã hoặc đúng tên trong danh mục; nhóm hạch toán, mã VAT phải có sẵn.
 *   - ĐVT chính của mặt hàng đã có: đổi được khi mã CHƯA có nhập xuất (NT-DM-034 — giá theo ĐVT cũ chuyển sang ĐVT mới);
 *     mã đã có nhập xuất thì không đổi qua Excel (đổi ở form mặt hàng).
 *   - Mỗi dòng ghi riêng (lỗi một dòng không làm hỏng dòng khác), dùng chung saveProduct với form DM10.
 *   - Xem trước: mỗi dòng trả `values` (thông tin sẽ ghi, phân loại hiện "mã — tên") và với mã đã có trả `before` (đang có).
 */
import { inSavepoint, type ActionTx } from '@bizcity/platform/core/actions';
import { writeAudit } from '../../core/audit.js';
import { laMaZ } from '@ketoan/contracts';
import { MSG_MA_Z_QUAN_TRI, saveProduct, shelfLifeOf, type ProductInput, type ShelfLifeInput, type UnitInput } from './catalog.service.js';
import { codeRuleOf, laMaTienTo, maTienToHopNhom, parentFromSku } from './sku-rule.js';
import { capNhomOf, capToiThieu, doDaiMa } from './cap-nhom.js';
import { sql } from 'kysely';

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export interface ImportRow {
  row: number; sku: string; name?: string; unit?: string; note?: string;
  groupCode?: string; industryCode?: string; brandCode?: string; typeCode?: string;
  postingGroupCode?: string; taxOutCode?: string; taxInCode?: string; vatRate?: string; isActive?: string;
  // [2026-11-20 kiennt] NT-DM-014 — mã hoá từng cấp (như tệp Xuất DM11) và barcode (đóng góp)
  industrySku?: string; brandSku?: string; groupSku?: string; barcode?: string;
  // [2026-12-29 03:05 PM Nguyễn Văn Thủy] NHAP-DAU-KY — mặt hàng đã có mà ĐVT trống (sinh từ chứng từ) thì tệp khai được ĐVT; cột Quy đổi ĐVT "Thùng=24; Lốc=6" thêm / sửa ĐVT quy đổi, giữ ĐVT khác đang có (đóng góp)
  quyDoi?: string;
  // [2026-11-30 11:17 AM kiennt] NT-DM-020 — thời hạn sử dụng ("2 tháng", "3 ngày", "1 năm"; "Không" = bỏ khai) + mốc tính (NSX / Ngày nhập) (đóng góp)
  shelfLife?: string; shelfLifeBasis?: string;
}
/** Thông tin hiển thị một mặt hàng (bước xem trước): cùng khoá với cột Excel, giá trị là chữ để hiện. */
export type ShowValues = Partial<Record<Exclude<keyof ImportRow, 'row'>, string>>;
export interface RowResult { row: number; sku: string; action: 'create' | 'update' | 'error'; errors: string[]; values: ShowValues; before?: ShowValues }

const CLASS = [['groupCode', 'group', 'Nhóm hàng'], ['industryCode', 'industry', 'Ngành hàng'], ['brandCode', 'brand', 'Nhãn hàng'], ['typeCode', 'type', 'Loại hàng']] as const;
// [2026-11-17 09:11 PM kiennt] NT-DM-003 E2 — nhận "Chờ duyệt" (cột Trạng thái của tệp xuất DM10: đang hoạt động, còn nháp) (đóng góp)
const YES = new Set(['có', 'co', 'x', '1', 'true', 'yes', 'đang theo dõi', 'theo dõi', 'đang hoạt động', 'hoạt động', 'chờ duyệt', 'cho duyet']);
const NO = new Set(['không', 'khong', '0', 'false', 'no', 'ngừng', 'ngung', 'ngừng hoạt động', 'ngừng theo dõi']);
// [2026-11-12 Nguyễn Văn Thủy] cột Thuế suất GTGT (%) như form: KCT / 0 / 5 / 8 / 10 → cặp mã thuế ra / vào (đóng góp)
// [2026-11-19 kiennt] NT-DM-012 — thuế suất → loại thuế cố định (một loại cho bán và mua); mã cũ đổi sang loại tương ứng, chưa xác định thì báo lỗi (đóng góp)
const VAT: Record<string, string> = { kct: 'KCT', '0': '0', '5': '5', '8': '8', '10': '10', kkkn: 'KKKN' };
const low = (s: string) => s.trim().toLowerCase();
// [2026-11-30 11:17 AM kiennt] NT-DM-020 — đọc / hiện thời hạn sử dụng; tháng = 30 ngày, năm = 365 ngày (đóng góp)
const DV_HSD: Record<string, ShelfLifeInput['unit']> = { 'ngày': 'day', ngay: 'day', day: 'day', days: 'day', d: 'day', 'tháng': 'month', thang: 'month', month: 'month', months: 'month', m: 'month', 'năm': 'year', nam: 'year', year: 'year', years: 'year', y: 'year' };
const TEN_DV_HSD: Record<ShelfLifeInput['unit'], string> = { day: 'ngày', month: 'tháng', year: 'năm' };
const MOC_HSD: Record<string, ShelfLifeInput['basis']> = { nsx: 'mfg', 'ngày sản xuất': 'mfg', 'ngay san xuat': 'mfg', 'sản xuất': 'mfg', mfg: 'mfg', 'ngày nhập': 'receipt', 'ngay nhap': 'receipt', 'ngày nhập hàng': 'receipt', 'ngay nhap hang': 'receipt', 'nhập hàng': 'receipt', 'nhập': 'receipt', receipt: 'receipt' };
export const docThoiHan = (v: string): { value: number; unit: ShelfLifeInput['unit'] } | 'clear' | null => {
  const t = low(v);
  // i18n: miễn — chữ người dùng gõ trong tệp Excel, là dữ liệu nhập
  if (NO.has(t) || t === '-' || t === 'bỏ') return 'clear';
  const m = /^(\d+)\s*([\p{L}]+)$/u.exec(t);
  const unit = m ? DV_HSD[m[2]!] : undefined;
  const value = m ? Number(m[1]) : NaN;
  return unit && Number.isInteger(value) && value > 0 && value <= 36500 ? { value, unit } : null;
};
const hienThoiHan = (x: ShelfLifeInput | null) => (x ? `${x.value} ${TEN_DV_HSD[x.unit]}` : '');
const hienMoc = (x: ShelfLifeInput | null) => (x ? (x.basis === 'mfg' ? 'NSX' : 'Ngày nhập') : '');

// [2026-11-03 11:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 6 (action theo lô): cả tệp một giao dịch, mỗi dòng một SAVEPOINT
// [2026-12-04 11:40 AM Nguyễn Văn Thủy] DM10 — bỏ nhóm hạch toán: cột / trường cũ nhận nhưng bỏ qua, không kiểm, không ghi (đóng góp)
export async function importProducts(trx: ActionTx, tenantId: string, actor: string, rows: ImportRow[], dryRun: boolean, by?: string, opts: { taoMaZ?: boolean } = {}) {
  // [2026-12-30 07:00 PM Nguyễn Văn Thủy] MA-Z — opts.taoMaZ: người giữ settings:write mới được tạo mã đuôi Z mới; người khác dòng đó bị bỏ qua kèm lý do (đóng góp)
  const [products, classes, taxes] = await Promise.all([
    trx.selectFrom('products').select(['sku', 'name', 'unit', 'note', 'group_code', 'industry_code', 'brand_code', 'type_code', 'tax_out_code', 'tax_in_code', 'is_active', 'barcode', 'shelf_life_value', 'shelf_life_unit', 'shelf_life_basis'])
      .where('tenant_id', '=', tenantId).execute(),
    trx.selectFrom('item_classes').select(['kind', 'code', 'name', 'parent_code', 'sku_code', 'flexible_code', 'group_role']).where('tenant_id', '=', tenantId).execute(),
    trx.selectFrom('tax_codes').select(['code', 'direction', 'is_active', 'is_legacy', 'replaced_by']).where('tenant_id', '=', tenantId).execute(),
  ]);
  const existing = new Map(products.map((p) => [p.sku, p.unit]));
  // [2026-12-21 06:00 PM Võ Hoàng] NGHIEM-THU — NT-KHO-018 D-MA-2: đơn vị giữ mã nguồn (code_rule = free) — mặt hàng mới không áp luật mã 9 số / nhóm cấp 3, không suy mã biến thể từ dáng mã (đóng góp)
  const giuMaNguon = (await codeRuleOf(trx, tenantId)) === 'free';
  // [2026-12-24 12:30 AM Nguyễn Văn Thủy] TRIEN-KHAI-DM — mặt hàng mới phải chọn tới cấp cuối theo cài đặt cấp nhóm (3 cấp → cấp 3, 5 cấp → cấp 5) (đóng góp)
  const capNhom = await capNhomOf(trx, tenantId);
  const capMin = capToiThieu(capNhom);
  const maCha = (sku: string) => (giuMaNguon && !existing.has(sku) ? null : parentFromSku(sku));
  const className = new Map(classes.map((c) => [`${c.kind}|${c.code}`, c.name]));
  // [2026-11-27 kiennt] NT-DM-019 — màn kiểm tra hiện MÃ NHƯ DM11 (mã ngành / nhãn / nhóm dùng ghép mã hàng — sku_code), không hiện mã nội bộ
  // tự đánh số (vd "11 — Sữa bột" thay vì "2 — Sữa bột"). Ngành / nhãn lưu ở loại riêng thì lấy sku_code của nút cùng mã trên cây nhóm hàng;
  // mục không có mã DM11 (mã tự đặt như NH-IMP) thì hiện mã như cũ (đóng góp)
  const classSku = new Map(classes.filter((c) => c.sku_code).map((c) => [`${c.kind}|${c.code}`, c.sku_code!]));
  const maHien = (kind: string, c: string) => classSku.get(`${kind}|${c}`) ?? classSku.get(`group|${c}`) ?? c;
  const showClass = (kind: string, c: string | null | undefined) => (c ? `${maHien(kind, c)} — ${className.get(`${kind}|${c}`) ?? ''}`.replace(/ — $/, '') : '');
  const beforeOf = new Map(products.map((p) => [p.sku, {
    sku: p.sku, name: p.name, unit: p.unit, note: p.note, groupCode: showClass('group', p.group_code), industryCode: showClass('industry', p.industry_code),
    brandCode: showClass('brand', p.brand_code), typeCode: showClass('type', p.type_code),
    taxOutCode: p.tax_out_code ?? '', taxInCode: p.tax_in_code ?? '', isActive: p.is_active ? 'Có' : 'Không', barcode: p.barcode ?? '',
    shelfLife: hienThoiHan(shelfLifeOf(p)), shelfLifeBasis: hienMoc(shelfLifeOf(p)),
  } satisfies ShowValues]));
  const hsdCu = new Map(products.map((p) => [p.sku, shelfLifeOf(p)]));
  /** Mã (loại cố định hoặc mã cũ) → loại thuế cố định; mã cũ chưa xác định loại → lỗi. */
  const loaiThue = (raw: string): { code?: string; error?: string } => {
    const t = taxes.find((x) => x.code === raw);
    if (!t) return { error: `Thuế "${raw}" không có — ghi KCT, 0, 5, 8, 10 hoặc KKKN` };
    if (!t.is_legacy) return t.is_active ? { code: t.code } : { error: `Loại thuế ${raw} đang ngừng` };
    return t.replaced_by ? { code: t.replaced_by } : { error: `Mã thuế cũ ${raw} chưa xác định được loại thuế theo quy định — ghi KCT, 0, 5, 8, 10 hoặc KKKN` };
  };
  // Tra mã phân loại: đúng mã, hoặc đúng tên (không phân biệt hoa thường) nếu tên chỉ ứng với một mã.
  const findClass = (kind: string, v: string, only?: (code: string) => boolean): string | null => {
    const list = classes.filter((c) => c.kind === kind && (!only || only(c.code)));
    // [2026-11-17 09:11 PM kiennt] NT-DM-003 E2 — đường dẫn tên các cấp "Sữa bột / Vinamilk / Sữa bột trẻ em" (cột Nhóm hàng của tệp xuất DM10):
    //   đi từ nhóm gốc xuống theo tên từng cấp; sai một cấp thì không thấy (đóng góp)
    if (v.includes(' / ')) {
      const segs = v.split(' / ').map((x) => low(x)).filter(Boolean);
      let cha: string | null = null; let hit: string | null = null;
      for (const seg of segs) {
        const con = list.filter((c) => (c.parent_code ?? null) === cha && low(c.name) === seg);
        if (con.length !== 1) { hit = null; break; }
        hit = con[0]!.code; cha = hit;
      }
      if (hit) return hit;
    }
    const byCode = list.find((c) => c.code === v) ?? list.find((c) => low(c.code) === low(v));
    if (byCode) return byCode.code;
    const byName = list.filter((c) => low(c.name) === low(v));
    return byName.length === 1 ? byName[0]!.code : null;
  };

  // [2026-11-12 Nguyễn Văn Thủy] quy tắc mã như form: mã chính không có chữ đầu / cuối, nhóm cấp 3; mã biến thể = mã cha (đã có
  // hoặc có ở dòng khác trong tệp) thêm tối đa 2 chữ, nhóm theo mã cha. Ghi mã chính trước rồi mới ghi mã biến thể (đóng góp)
  const groupBy = new Map(classes.filter((c) => c.kind === 'group').map((c) => [c.code, c]));
  const levelOf = (code: string): number => {
    let n = 0; let c = groupBy.get(code); const seenG = new Set<string>();
    while (c && !seenG.has(c.code)) { seenG.add(c.code); if (c.parent_code || !/^nhóm hàng$/i.test(c.name.trim())) n++; c = c.parent_code ? groupBy.get(c.parent_code) : undefined; }
    return n;
  };
  const chainOfG = (code: string) => { const out: string[] = []; let c = groupBy.get(code); while (c && !out.includes(c.code)) { out.unshift(c.code); c = c.parent_code ? groupBy.get(c.parent_code) : undefined; } return out.filter((x) => !/^nhóm hàng$/i.test(groupBy.get(x)!.name.trim())); };
  const isKind = (kind: string, code: string | undefined) => Boolean(code && classes.some((c) => c.kind === kind && c.code === code));
  const inFile = new Set(rows.map((r) => (r.sku ?? '').trim().toUpperCase()).filter(Boolean));
  const seen = new Map<string, number>();
  // [2026-12-08 01:30 AM Nguyễn Văn Thủy] DM — nhóm MÃ LINH ĐỘNG (Dịch vụ, TSCĐ, CCDC… — 0222): mã = ghép tiền tố nhóm linh động + 6 số, để trống
  //   mã thì tự cấp (chạy tiếp mã đang có + mã đã cấp trong tệp); không bắt nhóm tới cấp 3, không áp luật mã số ngành / nhãn / nhóm (đóng góp)
  const tienTo = (g: string | undefined) => { if (!g) return null; const up: typeof classes = []; for (let x = groupBy.get(g), n = 0; x && n < 50; x = x.parent_code ? groupBy.get(x.parent_code) : undefined, n++) up.unshift(x); return up.filter((x) => x.flexible_code && x.sku_code).map((x) => x.sku_code).join('') || null; };
  const soCuoi = new Map<string, number>();
  const capMa = (prefix: string) => {
    if (!soCuoi.has(prefix)) {
      const re = new RegExp(`^${prefix}([0-9]{6})$`);
      const ma = [...products.map((p) => p.sku), ...rows.map((x) => (x.sku ?? '').trim().toUpperCase())].map((x) => re.exec(x)?.[1]).filter(Boolean).map(Number);
      soCuoi.set(prefix, ma.length ? Math.max(...ma) : 0);
    }
    const n = soCuoi.get(prefix)! + 1;
    soCuoi.set(prefix, n);
    return prefix + String(n).padStart(6, '0');
  };
  // Nhóm của dòng trước khi cấp mã: cột Nhóm hàng (tên / đường dẫn / mã), không có thì cột Ngành hàng (nhóm cấp 1, vd "Dịch vụ").
  const nhomTruoc = (r: ImportRow) => {
    const v = r.groupCode?.trim(); if (v) return findClass('group', v) ?? undefined;
    const n = r.industryCode?.trim(); if (!n) return undefined;
    const ds = [...groupBy.values()].filter((c) => low(c.name) === low(n) || c.code === n);
    return ds.length === 1 ? ds[0]!.code : undefined;
  };
  // [2026-12-30 02:48 PM Võ Hoàng] NGHIEM-THU — NT-DM-034: mã đã có mà tệp ghi ĐVT chính khác — đổi được khi mã chưa có nhập xuất (cùng định nghĩa
  //   hasMovements của nút Xoá mặt hàng: dòng ở inventory_movements theo mã hoặc định danh, kể cả mã cũ); giá theo ĐVT cũ chuyển sang ĐVT mới (đóng góp)
  const maDoi = [...new Set(rows.filter((r) => { const k = (r.sku ?? '').trim(); const u = r.unit?.trim(); const cu = existing.get(k); return Boolean(k && u && cu && low(u) !== low(cu)); })
    .map((r) => (r.sku ?? '').trim()))];
  const coNhapXuat = new Set(maDoi.length ? (await sql<{ sku: string }>`
    SELECT c.sku FROM unnest(${maDoi}::text[]) AS c(sku)
     WHERE EXISTS (SELECT 1 FROM inventory_movements m WHERE m.tenant_id = ${tenantId}
       AND (m.sku = c.sku OR m.item_id = (SELECT ic.item_id FROM item_codes ic WHERE ic.tenant_id = ${tenantId} AND ic.kind = 'sku' AND ic.code = c.sku AND ic.valid_to IS NULL LIMIT 1)))`.execute(trx)).rows.map((x) => x.sku) : []);
  const giaDoi = maDoi.length ? await trx.selectFrom('product_prices').select(['sku', 'unit', 'price_list_code', 'price', 'is_default_unit', 'note']).where('tenant_id', '=', tenantId).where('sku', 'in', maDoi).execute() : [];
  // ĐVT đang có của các mã khai Quy đổi ĐVT hoặc đổi ĐVT chính (giữ nguyên khi thêm ĐVT quy đổi mới).
  const maQd = [...new Set([...rows.filter((r) => r.quyDoi?.trim()).map((r) => (r.sku ?? '').trim()), ...maDoi])].filter(Boolean);
  const dvtCoSan = maQd.length ? await trx.selectFrom('product_units').select(['sku', 'unit', 'ratio', 'is_default', 'is_purchase_default']).where('tenant_id', '=', tenantId).where('sku', 'in', maQd).execute() : [];
  const checked = rows.map((r) => {
    const errors: string[] = [];
    let sku = (r.sku ?? '').trim();
    const tt0 = tienTo(nhomTruoc(r));
    if (!sku && tt0 && r.name?.trim()) sku = capMa(tt0);
    const input: ProductInput & Record<string, unknown> = {};
    if (!sku) errors.push('Thiếu mã hàng');
    else if (/\s/.test(sku)) errors.push(`Mã hàng "${sku}" có khoảng trắng`);
    else if (sku.length > 64) errors.push('Mã hàng dài quá 64 ký tự');
    if (sku && seen.has(sku)) errors.push(`Trùng mã hàng với dòng ${seen.get(sku)} trong tệp`);
    else if (sku) seen.set(sku, r.row);
    const ps = sku ? maCha(sku) : null;
    if (sku && !existing.has(sku) && !giuMaNguon) {
      if (ps) {
        if (!existing.has(ps) && !inFile.has(ps)) errors.push(`Mã cha ${ps} chưa có — khai mã cha trước (hoặc thêm dòng mã cha vào tệp)`);
        // [2026-11-20 kiennt] NT-DM-013 — phần cuối nhận cả chữ số: câu báo ghi "ký tự" (đóng góp)
        if (sku.length - ps.length > (laMaTienTo(ps) ? 3 : 2)) errors.push(`Mã biến thể chỉ thêm tối đa 2 ký tự quanh mã cha ${ps}`);
        // [2026-11-21 kiennt] NT-DM-018 — mã biến thể mới chỉ thêm ở cuối mã cha (đóng góp)
        if (!sku.toUpperCase().startsWith(ps)) errors.push(`Mã biến thể mới chỉ thêm ở cuối mã cha ${ps} (không thêm chữ ở đầu)`);
      // [2026-12-21 06:00 PM Võ Hoàng] NGHIEM-THU — NT-KHO-018 D-MA-3: mã dáng linh động chỉ miễn khi khớp tiền tố nhóm mã linh động của dòng (đóng góp)
      } else if (!maTienToHopNhom(sku, tienTo(nhomTruoc(r))) && (/[A-Z]$/i.test(sku) || (/^[A-Z]/i.test(sku) && !/^[A-Z][0-9]{8}$/i.test(sku)))) {
        errors.push('Mã hàng mới không được có chữ ở đầu hoặc cuối (mã biến thể phải giữ nguyên mã cha đã có)');
      }
    }
    const isNew = !existing.has(sku);
    const name = r.name?.trim() ?? '';
    const unit = r.unit?.trim() ?? '';
    if (isNew && laMaZ(sku) && !opts.taoMaZ) errors.push(MSG_MA_Z_QUAN_TRI); // [2026-12-30 07:00 PM Nguyễn Văn Thủy] MA-Z — tạo mã Z mới cần quyền quản trị danh mục (đóng góp)
    if (isNew && !name) errors.push('Mặt hàng mới phải có Tên hàng');
    // [2026-12-31 04:30 PM Nguyễn Văn Thủy] DM — mã dịch vụ / chi phí không ĐVT (như thêm nhanh trên phiếu mua): ĐVT kiểm sau khi biết nhóm của dòng (đóng góp)
    if (name.length > 50 && (isNew || !products.some((p) => p.sku === sku && p.name === name))) errors.push(`Tên hàng tối đa 50 ký tự (đang ${name.length})`);
    const dvtCu = existing.get(sku) ?? '';
    const doiDvt = !isNew && Boolean(unit && dvtCu && low(unit) !== low(dvtCu));
    // Bộ ĐVT đang có của mã (đổi ĐVT chính: bỏ ĐVT cũ, ĐVT mới tỉ lệ 1 nhận cờ bán / mua mặc định của ĐVT cũ).
    let coSanMa: UnitInput[] = isNew ? [] : dvtCoSan.filter((u) => u.sku === sku).map((u) => ({ unit: u.unit, ratio: Number(u.ratio), isDefault: u.is_default, isPurchaseDefault: u.is_purchase_default }));
    if (doiDvt && coNhapXuat.has(sku)) errors.push(`ĐVT "${unit}" khác ĐVT đang có "${dvtCu}" — mã đã có nhập xuất nên không đổi ĐVT chính qua Excel, đổi ở form mặt hàng`);
    else if (doiDvt) {
      const cu = coSanMa.find((u) => low(u.unit) === low(dvtCu));
      if (coSanMa.some((u) => low(u.unit) === low(unit) && u.ratio !== 1)) errors.push(`ĐVT "${unit}" đang là ĐVT quy đổi của mã — không dùng làm ĐVT chính được`);
      coSanMa = [{ unit, ratio: 1, isDefault: cu?.isDefault ?? true, isPurchaseDefault: cu?.isPurchaseDefault ?? true }, ...coSanMa.filter((u) => low(u.unit) !== low(dvtCu) && low(u.unit) !== low(unit))];
      input.units = coSanMa;
      const gia = giaDoi.filter((g) => g.sku === sku && low(g.unit) === low(dvtCu));
      if (gia.length) input.prices = gia.map((g) => ({ priceListCode: g.price_list_code, unit, price: g.price === null ? null : Number(g.price), isDefaultUnit: g.is_default_unit, note: g.note }));
    }
    if (name) input.name = name;
    const dvtGoc = isNew || !dvtCu || doiDvt ? unit : dvtCu;
    if ((isNew || !dvtCu) && unit) input.units = [{ unit, ratio: 1, isDefault: true, isPurchaseDefault: true }];
    if (r.quyDoi?.trim()) {
      const them: { unit: string; ratio: number }[] = [];
      for (const p of r.quyDoi.split(/[;\n]/).map((x) => x.trim()).filter(Boolean)) {
        const m = p.match(/^(.+?)\s*[=:]\s*([0-9]+(?:[.,][0-9]+)?)$/);
        const tl = m ? Number(m[2]!.replace(',', '.')) : NaN;
        if (!m || !(tl > 0)) { errors.push(`Quy đổi "${p}" ghi dạng Thùng=24`); continue; }
        if (tl === 1 || low(m[1]!.trim()) === low(dvtGoc)) { errors.push(`Quy đổi "${p}": ĐVT quy đổi phải khác ĐVT chính và tỉ lệ khác 1`); continue; }
        them.push({ unit: m[1]!.trim(), ratio: tl });
      }
      if (!dvtGoc) errors.push('Khai Quy đổi ĐVT thì cần ĐVT chính');
      else if (them.length && !errors.length) {
        const ds = new Map<string, UnitInput>(coSanMa.map((u) => [low(u.unit), u]));
        if (!ds.has(low(dvtGoc))) ds.set(low(dvtGoc), { unit: dvtGoc, ratio: 1, isDefault: true, isPurchaseDefault: true });
        for (const t of them) ds.set(low(t.unit), { ...(ds.get(low(t.unit)) ?? {}), unit: ds.get(low(t.unit))?.unit ?? t.unit, ratio: t.ratio });
        input.units = [...ds.values()];
      }
    }
    if (r.note?.trim()) input.note = r.note.trim();
    // [2026-11-20 kiennt] NT-DM-014 — cột Barcode (trống = giữ nguyên) (đóng góp)
    if (r.barcode?.trim()) { if (r.barcode.trim().length > 500) errors.push('Barcode tối đa 500 ký tự'); else input.barcode = r.barcode.trim(); }
    // [2026-11-20 kiennt] NT-DM-014 L1 — ghép nhóm hàng theo cây Ngành → Nhãn → Nhóm của cùng dòng (tên, mã nội bộ hoặc mã hoá):
    //   nhãn tra dưới đúng ngành, nhóm tra dưới đúng nhãn; không thấy → lỗi, không tự gán sang nhánh khác (đóng góp)
    const iv = r.industryCode?.trim() ?? ''; const isku = r.industrySku?.trim() ?? '';
    const bv = r.brandCode?.trim() ?? ''; const bsku = r.brandSku?.trim() ?? '';
    const gv = r.groupCode?.trim() ?? ''; const gsku = r.groupSku?.trim() ?? '';
    const con = (cha: string | null) => [...groupBy.values()].filter((c) => (c.parent_code ?? null) === cha);
    const goc = () => { const r0 = con(null); const vo = r0.filter((c) => /^nhóm hàng$/i.test(c.name.trim())); return vo.length === 1 && r0.length === 1 ? con(vo[0]!.code) : r0; };
    const khop = (ds: typeof classes, ten: string, ma: string) => ds.filter((c) => (!ten || c.code === ten || low(c.code) === low(ten) || low(c.name) === low(ten)) && (!ma || (c.sku_code ?? '').toUpperCase() === ma.toUpperCase()));
    const ten = (c: string) => groupBy.get(c)?.name ?? c;
    let nganh: string | undefined; let nhan: string | undefined; let ngoaiCay = false;
    if (iv || isku) {
      const k = khop(goc(), iv, isku);
      if (k.length === 1) nganh = k[0]!.code;
      else if (iv && findClass('industry', iv)) { input.industryCode = findClass('industry', iv)!; ngoaiCay = true; }
      else errors.push(`Ngành hàng "${iv || isku}" chưa có trong cây nhóm hàng`);
    }
    if ((bv || bsku) && !errors.length) {
      const k = nganh ? khop(con(nganh), bv, bsku) : khop(goc().flatMap((c) => con(c.code)), bv, bsku);
      if (k.length === 1) { nhan = k[0]!.code; nganh ??= k[0]!.parent_code ?? undefined; }
      else if (bv && findClass('brand', bv) && !groupBy.has(findClass('brand', bv)!)) { input.brandCode = findClass('brand', bv)!; ngoaiCay = true; }
      else if (k.length > 1) errors.push(`Có ${k.length} nhãn "${bv || bsku}" ở các ngành khác nhau — ghi thêm cột Ngành hàng`);
      else errors.push(`Nhãn hàng "${bv || bsku}" không có${nganh ? ` dưới ngành ${ten(nganh)}` : ' trong cây nhóm hàng'}`);
    }
    if ((gv || gsku) && !errors.length) {
      const cha = nhan ?? nganh;
      const duoi = (code: string) => { const ch = chainOfG(code); return (!nganh || ch[0] === nganh) && (!nhan || ch[1] === nhan); };
      // Đường dẫn "Ngành / Nhãn / Nhóm" (cột Nhóm hàng của tệp xuất) hoặc mã nội bộ: tra như cũ rồi kiểm nằm đúng nhánh.
      const c = gv.includes(' / ') || (!gsku && groupBy.has(gv)) || !cha || ngoaiCay
        ? findClass('group', gv || gsku, cha && !ngoaiCay ? duoi : undefined)
        : (() => { const k = khop([...groupBy.values()].filter((x) => x.code !== cha && duoi(x.code)), gv, gsku); return k.length === 1 ? k[0]!.code : null; })();
      if (c) input.groupCode = c;
      else if (cha && !ngoaiCay && (findClass('group', gv || gsku) || gsku)) {
        errors.push(`Nhóm hàng "${gv || gsku}" không có dưới ${nhan ? `nhãn ${ten(nhan)}${nganh ? ` (ngành ${ten(nganh)})` : ''}` : `ngành ${ten(nganh!)}`} — sửa cột Nhóm hàng / Ngành / Nhãn cho khớp danh mục`);
      } else errors.push(`Nhóm hàng "${gv || gsku}" chưa có trong danh mục`);
    } else if (!errors.length && !ngoaiCay && tienTo(nhan ?? nganh)) {
      // [2026-12-08 01:30 AM Nguyễn Văn Thủy] DM — chỉ ghi ngành / nhãn thuộc cây MÃ LINH ĐỘNG (vd Ngành = Dịch vụ): nhóm = nút sâu nhất đã ghi (đóng góp)
      input.groupCode = nhan ?? nganh;
    } else if (!errors.length && !ngoaiCay) {
      // Chỉ ghi ngành / nhãn (không nhóm): ghi ngành / nhãn theo cây cho mặt hàng đã có.
      if (nganh && isKind('industry', nganh)) input.industryCode = nganh;
      if (nhan && isKind('brand', nhan)) input.brandCode = nhan;
    }
    const g = input.groupCode as string | undefined;
    if (isNew && !unit && !(g && (() => { let x = groupBy.get(g); for (let n = 0; x?.parent_code && n < 50; n++) x = groupBy.get(x.parent_code); return x?.group_role === 'service'; })())) errors.push('Mặt hàng mới phải có ĐVT');
    if (!existing.has(sku) && !ps) {
      if (!g && !r.groupCode?.trim()) errors.push(giuMaNguon ? 'Mặt hàng mới phải có Nhóm hàng' : 'Mặt hàng mới phải có Nhóm hàng (tới nhóm cấp 3)');
      else if (g && !giuMaNguon && !tienTo(g) && levelOf(g) < capMin) errors.push(`Nhóm hàng "${groupBy.get(g)?.name ?? g}" mới là nhóm cấp ${levelOf(g)} — phải chọn tới nhóm cấp ${capMin}`);
    }
    // [2026-11-20 kiennt] NT-DM-014 L1 — mã mới 9 số: 6 số đầu (ngành 2 + nhãn 3 + nhóm 1) phải khớp đoạn mã đã khai của nhóm (đóng góp)
    // [2026-12-23 12:30 PM Nguyễn Văn Thủy] TRIEN-KHAI-DM — mã theo cấp nhóm của đơn vị: đủ mã các cấp + 3 số thứ tự (9 số với 3 cấp 2·3·1, 13 số với 5 cấp 2·2·2·2·2) (đóng góp)
    if (!existing.has(sku) && !ps && !giuMaNguon && g && !tienTo(g) && new RegExp(`^[0-9]{${doDaiMa(capNhom)}}$`).test(sku)) {
      const segs = chainOfG(g).slice(0, capMin).map((c) => groupBy.get(c)?.sku_code ?? '');
      const lens = capNhom.lens;
      if (segs.length === capMin && segs.every((x, i) => new RegExp(`^[0-9]{${lens[i]}}$`).test(x)) && !sku.startsWith(segs.join(''))) {
        errors.push(`Mã hàng ${sku} không khớp đoạn mã của nhóm ${groupBy.get(g)?.name ?? g} (${segs.join(' · ')}) — mã phải bắt đầu bằng ${segs.join('')}`);
      }
    }
    if (ps) delete input.groupCode; // mã biến thể: nhóm theo mã cha
    else if (g && !input.industryCode && !input.brandCode) {
      // ngành / nhãn tự theo nhóm như form
      const ch = chainOfG(g);
      if (isKind('industry', ch[0])) input.industryCode = ch[0];
      if (isKind('brand', ch[1])) input.brandCode = ch[1];
    }
    const vr = r.vatRate?.trim().toLowerCase().replace(/%$/, '').trim();
    if (vr) {
      // Thuế suất / loại thuế cố định (KCT, 0, 5, 8, 10, KKKN) hoặc mã cũ có loại tương ứng; một loại ghi cho cả bán và mua.
      const k = loaiThue(VAT[vr] ?? r.vatRate!.trim().toUpperCase());
      if (k.error) errors.push(k.error);
      else { input.taxOutCode = k.code; input.taxInCode = k.code; }
    }
    // [2026-11-30 04:20 PM kiennt] NT-DM-021 — thuế suất GTGT không bắt buộc (bỏ lỗi NT-DM-003 E3); mã chính mới chưa khai thì cột hiện "Chưa khai" để kế toán thấy (đóng góp)
    const chuaKhaiThue = Boolean(sku && isNew && !ps && !input.taxOutCode && !r.taxOutCode?.trim() && !vr);
    for (const [key, label] of [['taxOutCode', 'Mã VAT ra'], ['taxInCode', 'Mã VAT vào']] as const) {
      const v = r[key]?.trim();
      if (v) { const k = loaiThue(v); if (k.code) input[key] = k.code; else errors.push(`${label}: ${k.error}`); }
    }
    // [2026-11-30 11:17 AM kiennt] NT-DM-020 — Thời hạn sử dụng + HSD tính từ: trống = giữ nguyên; chỉ ghi mốc thì đổi mốc của thời hạn đang có (đóng góp)
    {
      const th = r.shelfLife?.trim() ?? ''; const mc = r.shelfLifeBasis?.trim() ?? '';
      const cu = isNew ? null : hsdCu.get(sku) ?? null;
      const moc = mc ? MOC_HSD[low(mc)] : undefined;
      if (mc && !moc) errors.push(`HSD tính từ "${mc}" không hiểu — ghi NSX hoặc Ngày nhập`);
      if (th) {
        const x = docThoiHan(th);
        if (x === null) errors.push(`Thời hạn sử dụng "${th}" không hiểu — ghi số + ngày / tháng / năm, vd "3 ngày", "2 tháng", "1 năm" (Không = bỏ khai)`);
        else if (x === 'clear') input.shelfLife = null;
        else input.shelfLife = { ...x, basis: moc ?? cu?.basis ?? 'mfg' };
      } else if (moc) {
        if (cu) input.shelfLife = { ...cu, basis: moc };
        else errors.push('Có HSD tính từ nhưng chưa có Thời hạn sử dụng — ghi thêm cột Thời hạn sử dụng');
      }
    }
    const act = r.isActive?.trim();
    if (act) { if (YES.has(low(act))) input.isActive = true; else if (NO.has(low(act))) input.isActive = false; else errors.push(`Theo dõi "${act}" không hiểu — ghi Có / Không`); }
    if (!isNew && !errors.length && Object.keys(input).length === 0) errors.push('Không có thông tin nào để cập nhật');
    // Hiển thị: giá trị đã tra được (phân loại "mã — tên"), không tra được thì giữ chữ trong tệp.
    const values: ShowValues = { sku, name, unit, note: r.note?.trim() ?? '', taxOutCode: (input.taxOutCode as string | undefined) ?? r.taxOutCode?.trim() ?? '', taxInCode: (input.taxInCode as string | undefined) ?? r.taxInCode?.trim() ?? '',
      isActive: input.isActive === undefined ? act ?? '' : input.isActive ? 'Có' : 'Không', barcode: r.barcode?.trim() ?? '',
      shelfLife: input.shelfLife === undefined ? r.shelfLife?.trim() ?? '' : input.shelfLife === null ? 'Không' : hienThoiHan(input.shelfLife),
      shelfLifeBasis: input.shelfLife ? hienMoc(input.shelfLife) : r.shelfLifeBasis?.trim() ?? '' };
    for (const [key, kind] of CLASS) values[key] = input[key] ? showClass(kind, input[key] as string) : r[key]?.trim() ?? '';
    if (isNew && !errors.length && !values.isActive) values.isActive = 'Có';
    if (chuaKhaiThue) values.vatRate = 'Chưa khai — POS không bán được; phiếu bán / mua phải chọn thuế tay';
    return { row: r.row, sku, isNew, isVariant: Boolean(ps), input, errors, values, before: isNew ? undefined : beforeOf.get(sku), doiTu: doiDvt ? dvtCu : null };
  });
  // Mã cha trong tệp bị lỗi → mã biến thể của nó cũng không ghi được.
  const bad = new Set(checked.filter((c) => c.errors.length).map((c) => c.sku.toUpperCase()));
  for (const c of checked) { const ps = maCha(c.sku); if (c.isNew && ps && !existing.has(ps) && bad.has(ps) && !c.errors.length) c.errors.push(`Dòng mã cha ${ps} đang lỗi`); }
  const order = [...checked].sort((a, b) => Number(a.isVariant) - Number(b.isVariant));

  const results: RowResult[] = [];
  for (const c of order) {
    const show = { values: c.values, ...(c.before ? { before: c.before } : {}) };
    if (c.errors.length || dryRun) { results.push({ row: c.row, sku: c.sku, action: c.errors.length ? 'error' : c.isNew ? 'create' : 'update', errors: c.errors, ...show }); continue; }
    const x = await inSavepoint(trx, async (t) => {
      const kq = await saveProduct(t, tenantId, actor, c.sku, c.input, { isNew: c.isNew, source: 'excel', quiet: true, checkName: true, by, taoMaZ: opts.taoMaZ });
      // NT-DM-034: giá mua NCC và mã NCC ghép đang ghi ĐVT cũ chuyển sang ĐVT chính mới (bỏ qua dòng sẽ trùng khoá).
      const moi = c.input.units?.find((u) => u.ratio === 1)?.unit;
      if (c.doiTu && moi) {
        await sql`UPDATE supplier_products s SET unit = ${moi} WHERE s.tenant_id = ${tenantId} AND s.sku = ${c.sku} AND s.unit = ${c.doiTu}
          AND NOT EXISTS (SELECT 1 FROM supplier_products o WHERE o.tenant_id = s.tenant_id AND COALESCE(o.partner_code, '') = COALESCE(s.partner_code, '') AND o.sku = s.sku
            AND o.unit = ${moi} AND COALESCE(o.valid_from, DATE '1900-01-01') = COALESCE(s.valid_from, DATE '1900-01-01') AND o.branch_code IS NOT DISTINCT FROM s.branch_code)`.execute(t);
        await sql`UPDATE supplier_item_aliases SET unit = ${moi} WHERE tenant_id = ${tenantId} AND sku = ${c.sku} AND unit = ${c.doiTu}`.execute(t);
      }
      return kq;
    });
    results.push(x.ok ? { row: c.row, sku: c.sku, action: c.isNew ? 'create' : 'update', errors: [], ...show } : { row: c.row, sku: c.sku, action: 'error', errors: [errorText(x.error)], ...show });
  }
  results.sort((a, b) => a.row - b.row);
  const count = (a: RowResult['action']) => results.filter((x) => x.action === a).length;
  const summary = { created: count('create'), updated: count('update'), failed: count('error') };
  if (!dryRun && (summary.created || summary.updated)) {
    await writeAudit(trx, { tenantId, actor, action: 'catalog.product.import', objectType: 'product', objectId: `${summary.created + summary.updated} mặt hàng`, after: { ...summary, skus: results.filter((x) => x.action !== 'error').map((x) => x.sku).slice(0, 50) } });
  }
  return { dryRun, ...summary, rows: results };
}
