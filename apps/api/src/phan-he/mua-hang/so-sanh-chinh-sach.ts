// @bizcity-layer D modules/mua-hang
// [2026-12-12 12:30 AM Nguyễn Văn Thủy] SSCS — MH39 SO SÁNH CHÍNH SÁCH GIỮA CÁC CHI NHÁNH (yêu cầu mục 9): chính sách mua (purchase_policies) hoặc
// chính sách bán (khuyến mại đã phát hành, sổ chính sách domain sale) đang hiệu lực tại một ngày, lọc theo nhãn hàng; mỗi dòng ghi chi nhánh nào được áp
// (trống = mọi chi nhánh) và số riêng từng chi nhánh (hạn mức công nợ, chỉ tiêu cấp hàng). Màn so khớp: dòng nào chi nhánh này có mà chi nhánh kia không /
// số khác nhau là "khác biệt". Lọc theo nhãn: chính sách khai nhãn; khai mã → nhãn của mã; chỉ khai NCC → NCC đó có bán mã của nhãn; không khai gì → chung (đóng góp)
import { sql } from 'kysely';
import { scopeBranches } from '@bizcity/mua-hang-domain';
import type { Db } from '../../db/client.js';
import { listPolicies as dsChinhSachBan } from '../../modules/system/rule-contracts/policy-service.js';
import { getRuleContract } from '../../modules/system/rule-contracts/index.js';
import { listPolicies } from './store.js';

export interface DongSoSanh {
  key: string; name: string; kind: string; kindTitle?: string;
  partnerCode?: string; contractCode?: string; brandCode?: string; skuCount: number;
  /** Chi nhánh được áp; [] = mọi chi nhánh. */
  branches: string[];
  /** Số riêng từng chi nhánh (hạn mức công nợ, chỉ tiêu cấp hàng) — khác nhau là khác biệt. */
  values?: Record<string, number>;
  validFrom?: string | null; validTo?: string | null;
  /** Chính sách mua: nội dung để màn tóm tắt bằng câu (ruleText). */
  rule?: Record<string, unknown>; scope?: Record<string, unknown>;
}

/** Mọi giá trị chuỗi của khoá `sku` / `giftSku` và mảng `skus` trong nội dung (khuôn khuyến mại khác nhau đặt mã ở chỗ khác nhau). */
function maTrong(v: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(v)) v.forEach((x) => maTrong(x, out));
  else if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      if ((k === 'sku' || k === 'giftSku') && typeof x === 'string' && x) out.add(x);
      else if (k === 'skus' && Array.isArray(x)) x.forEach((s) => typeof s === 'string' && s && out.add(s));
      else maTrong(x, out);
    }
  }
  return out;
}

// [2026-12-29 05:36 PM Nguyễn Văn Thủy] VFER-G3B — branchCodes: phạm vi chi nhánh người xem (tầng quyền ép), chỉ so sánh trong phạm vi (đóng góp)
export async function soSanhChinhSach(trx: Db, tenantId: string, q: { side: 'purchase' | 'sale'; brand?: string; at: string; branchCodes?: string[] }) {
  let qb = trx.selectFrom('branches').select(['code', 'name']).where('tenant_id', '=', tenantId).where('is_active', '=', true);
  if (q.branchCodes?.length) qb = qb.where('code', 'in', q.branchCodes);
  const branches = await qb.orderBy('code').execute();
  let rows: (DongSoSanh & { skus: string[]; brands: string[]; caDon: boolean })[] = [];
  if (q.side === 'purchase') {
    const ds = (await listPolicies(trx, tenantId)).filter((p) => p.isActive && (!p.validFrom || p.validFrom <= q.at) && (!p.validTo || p.validTo >= q.at));
    rows = ds.map((p) => {
      const r = (p.rule ?? {}) as Record<string, unknown>;
      const so = (p.kind === 'credit_limit' || p.kind === 'supply_target') && r.branches && typeof r.branches === 'object' ? (r.branches as Record<string, number>) : undefined;
      const skus = [...maTrong({ scope: { skus: p.scope.sku ? [p.scope.sku] : [] }, items: r.items })];
      return {
        key: p.code, name: p.name, kind: p.kind, partnerCode: p.scope.partnerCode, contractCode: p.scope.contractCode, brandCode: p.scope.brandCode, skuCount: skus.length,
        branches: scopeBranches(p.scope), ...(so ? { values: so } : {}), validFrom: p.validFrom ?? null, validTo: p.validTo ?? null,
        rule: r, scope: p.scope as unknown as Record<string, unknown>, skus, brands: p.scope.brandCode ? [p.scope.brandCode] : [], caDon: false,
      };
    });
  } else {
    const ds = (await dsChinhSachBan(trx, tenantId, { at: q.at, domain: 'sale' })).items;
    rows = ds.filter((i) => i.params).map((i) => {
      const p = i.params as Record<string, unknown>;
      const sc = (p.scope ?? {}) as { brandCodes?: string[]; groupCodes?: string[] };
      const skus = [...maTrong(p)];
      return {
        key: i.policyKey, name: typeof p.name === 'string' && p.name ? p.name : i.policyKey, kind: i.ruleContract, kindTitle: getRuleContract(i.ruleContract)?.title ?? i.ruleContract,
        skuCount: skus.length, branches: (i.scope as { branchCodes?: string[] }).branchCodes ?? [],
        validFrom: typeof p.validFrom === 'string' ? p.validFrom : i.effectiveFrom ?? null, validTo: typeof p.validTo === 'string' ? p.validTo : i.effectiveTo ?? null,
        skus, brands: sc.brandCodes ?? [], caDon: !skus.length && !(sc.brandCodes?.length) && !(sc.groupCodes?.length),
      };
    });
  }
  if (q.brand) {
    const tatCa = [...new Set(rows.flatMap((r) => r.skus))];
    const nhanCua = new Map(tatCa.length ? (await trx.selectFrom('products').select(['sku', 'brand_code']).where('tenant_id', '=', tenantId).where('sku', 'in', tatCa).execute()).map((x) => [x.sku, x.brand_code]) : []);
    const ncc = [...new Set(rows.filter((r) => !r.brands.length && !r.skus.length && r.partnerCode).map((r) => r.partnerCode!))];
    const nccCoNhan = new Set(ncc.length ? (await sql<{ partner_code: string }>`
      SELECT DISTINCT sp.partner_code FROM supplier_products sp JOIN products p ON p.tenant_id = sp.tenant_id AND p.sku = sp.sku
       WHERE sp.tenant_id = ${tenantId} AND sp.partner_code = ANY(${ncc}) AND p.brand_code = ${q.brand}`.execute(trx)).rows.map((x) => x.partner_code) : []);
    rows = rows.filter((r) => r.brands.length ? r.brands.includes(q.brand!) : r.skus.length ? r.skus.some((s) => nhanCua.get(s) === q.brand)
      : r.partnerCode ? nccCoNhan.has(r.partnerCode) : true);
  }
  return { at: q.at, side: q.side, branches, rows: rows.map(({ skus: _s, brands: _b, caDon: _c, ...r }) => r) };
}

// [2026-12-16 Nguyễn Văn Thủy] SSCS2 — MH39 thẻ Bán hàng: hiệu quả từng chương trình khuyến mại theo chi nhánh (thiết kế MH39 · So sánh chính sách bán hàng) (đóng góp)
//   doanh thu kỳ khuyến mại / kỳ gốc (bán − trả lại, trước thuế) và chiết khấu đã giảm trên mã hàng của chương trình (mã khai, hoặc nhãn / nhóm khai),
//   chỉ chi nhánh được áp chương trình (không khai chi nhánh = mọi chi nhánh có bán). Lãi gộp tăng thêm do màn tính theo biên lãi gộp người dùng chọn.
// [2026-12-29 05:36 PM Nguyễn Văn Thủy] VFER-G3B — branchCodes: phạm vi chi nhánh người xem (tầng quyền ép), chỉ so sánh trong phạm vi (đóng góp)
export async function hieuQuaKhuyenMai(trx: Db, tenantId: string, q: { key: string; kFrom: string; kTo: string; bFrom: string; bTo: string; branchCodes?: string[] }) {
  const ds = (await dsChinhSachBan(trx, tenantId, { at: q.kTo, domain: 'sale' })).items;
  const i = ds.find((x) => x.policyKey === q.key) ?? (await dsChinhSachBan(trx, tenantId, { at: q.kFrom, domain: 'sale' })).items.find((x) => x.policyKey === q.key);
  if (!i) return { key: q.key, rows: [] as { branch: string; name: string; km: number; goc: number; ck: number; slKm: number; slGoc: number }[] };
  const p = (i.params ?? {}) as Record<string, unknown>;
  const sc = (p.scope ?? {}) as { brandCodes?: string[]; groupCodes?: string[] };
  const skus = [...maTrong(p)]; const brands = sc.brandCodes ?? []; const groups = sc.groupCodes ?? [];
  const cn = (i.scope as { branchCodes?: string[] }).branchCodes ?? [];
  const hang = skus.length ? sql`l.sku = ANY(${skus}::text[])`
    : brands.length || groups.length ? sql`EXISTS (SELECT 1 FROM products pr WHERE pr.tenant_id = l.tenant_id AND pr.sku = l.sku AND (pr.brand_code = ANY(${brands}::text[]) OR pr.group_code = ANY(${groups}::text[])))`
    : sql`true`;
  const res = await sql<{ branch: string; name: string; km: string; goc: string; ck: string; sl_km: string; sl_goc: string }>`
    SELECT br.code AS branch, MAX(br.name) AS name,
           COALESCE(SUM(l.amount_before_tax * l.sign) FILTER (WHERE l.doc_date BETWEEN ${q.kFrom}::date AND ${q.kTo}::date), 0) AS km,
           COALESCE(SUM(l.amount_before_tax * l.sign) FILTER (WHERE l.doc_date BETWEEN ${q.bFrom}::date AND ${q.bTo}::date), 0) AS goc,
           COALESCE(SUM(l.discount * l.sign) FILTER (WHERE l.doc_date BETWEEN ${q.kFrom}::date AND ${q.kTo}::date), 0) AS ck,
           COALESCE(SUM(l.qty * l.sign) FILTER (WHERE l.doc_date BETWEEN ${q.kFrom}::date AND ${q.kTo}::date), 0) AS sl_km,
           COALESCE(SUM(l.qty * l.sign) FILTER (WHERE l.doc_date BETWEEN ${q.bFrom}::date AND ${q.bTo}::date), 0) AS sl_goc
      FROM sales_lines l JOIN branches br ON br.id = l.branch_id JOIN accounting_events d ON d.id = l.event_id
     WHERE l.tenant_id = ${tenantId} AND (d.payload #>> '{extra,exportAdjust}') IS DISTINCT FROM 'true'
       AND ((l.doc_date BETWEEN ${q.kFrom}::date AND ${q.kTo}::date) OR (l.doc_date BETWEEN ${q.bFrom}::date AND ${q.bTo}::date))
       AND ${hang} ${cn.length ? sql`AND br.code = ANY(${cn}::text[])` : sql``} ${q.branchCodes?.length ? sql`AND br.code = ANY(${q.branchCodes}::text[])` : sql``}
     GROUP BY br.code ORDER BY br.code`.execute(trx);
  return { key: q.key, rows: res.rows.map((r) => ({ branch: r.branch, name: r.name, km: Number(r.km), goc: Number(r.goc), ck: Number(r.ck), slKm: Number(r.sl_km), slGoc: Number(r.sl_goc) })) };
}

// [2026-12-16 Nguyễn Văn Thủy] SSCS2 — MH39 thẻ Bán hàng (đặc tả mục 5): mọi chương trình khuyến mại hiệu lực giao kỳ khuyến mại, mỗi chương trình số theo từng chi nhánh (đóng góp)
//   doanh thu = dòng không phải quà, trước thuế, bán − trả; doanh thu gốc quy đổi = gốc × L_KM / L_gốc; chi phí KM = chiết khấu trên dòng + giá vốn quà;
//   biên lãi gộp = 1 − giá vốn / doanh thu mã chương trình kỳ gốc (chưa có giá vốn → tạm 25%); lãi gộp tăng thêm = (KM − gốc quy đổi) × biên − chi phí KM.
const soNgay = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000) + 1;
export async function soSanhKhuyenMai(trx: Db, tenantId: string, q: { kmFrom: string; kmTo: string; baseFrom: string; baseTo: string; group?: string; branchCodes?: string[] }) {
  const lKm = soNgay(q.kmFrom, q.kmTo); const lGoc = Math.max(1, soNgay(q.baseFrom, q.baseTo));
  const gom = new Map<string, Awaited<ReturnType<typeof dsChinhSachBan>>['items'][number]>();
  for (const at of [q.kmTo, q.kmFrom]) for (const i of (await dsChinhSachBan(trx, tenantId, { at, domain: 'sale' })).items) if (i.params && !gom.has(i.policyKey)) gom.set(i.policyKey, i);
  const policies = [];
  for (const i of gom.values()) {
    const p = i.params as Record<string, unknown>;
    const sc = (p.scope ?? {}) as { brandCodes?: string[]; groupCodes?: string[] };
    const skus = [...maTrong(p)]; const brands = sc.brandCodes ?? []; const groups = sc.groupCodes ?? [];
    const vFrom = typeof p.validFrom === 'string' ? p.validFrom : i.effectiveFrom ?? null; const vTo = typeof p.validTo === 'string' ? p.validTo : i.effectiveTo ?? null;
    if ((vFrom && vFrom > q.kmTo) || (vTo && vTo < q.kmFrom)) continue;
    // [2026-12-16 09:20 PM Nguyễn Văn Thủy] NHOM — ô nhóm hàng dạng cây chung chọn nhiều nhóm (đóng góp)
    const dsNhom = q.group ? q.group.split(',').filter(Boolean) : [];
    if (dsNhom.length && !groups.some((g) => dsNhom.includes(g))) {
      if (!skus.length) continue;
      const co = await sql<{ n: string }>`SELECT count(*) AS n FROM products WHERE tenant_id = ${tenantId} AND sku = ANY(${skus}::text[]) AND group_code = ANY(${dsNhom}::text[])`.execute(trx);
      if (!Number(co.rows[0]?.n)) continue;
    }
    const cn = (i.scope as { branchCodes?: string[] }).branchCodes ?? [];
    const hang = skus.length ? sql`l.sku = ANY(${skus}::text[])`
      : brands.length || groups.length ? sql`EXISTS (SELECT 1 FROM products pr WHERE pr.tenant_id = l.tenant_id AND pr.sku = l.sku AND (pr.brand_code = ANY(${brands}::text[]) OR pr.group_code = ANY(${groups}::text[])))`
      : sql`true`;
    const km = sql`l.doc_date BETWEEN ${q.kmFrom}::date AND ${q.kmTo}::date`; const goc = sql`l.doc_date BETWEEN ${q.baseFrom}::date AND ${q.baseTo}::date`;
    const res = await sql<{ code: string; name: string; dt_km: string; dt_goc: string; ck: string; qua: string; von_goc: string; don: string }>`
      SELECT br.code, MAX(br.name) AS name,
             COALESCE(SUM(l.amount_before_tax * l.sign) FILTER (WHERE ${km} AND NOT l.is_gift), 0) AS dt_km,
             COALESCE(SUM(l.amount_before_tax * l.sign) FILTER (WHERE ${goc} AND NOT l.is_gift), 0) AS dt_goc,
             COALESCE(SUM(l.discount * l.sign) FILTER (WHERE ${km}), 0) AS ck,
             COALESCE(SUM(COALESCE(l.cost, 0) * l.sign) FILTER (WHERE ${km} AND l.is_gift), 0) AS qua,
             COALESCE(SUM(COALESCE(l.cost, 0) * l.sign) FILTER (WHERE ${goc} AND NOT l.is_gift), 0) AS von_goc,
             COUNT(DISTINCT l.event_id) FILTER (WHERE ${km}) AS don
        FROM sales_lines l JOIN branches br ON br.id = l.branch_id JOIN accounting_events d ON d.id = l.event_id
       WHERE l.tenant_id = ${tenantId} AND d.status <> 'cancelled' AND (d.payload #>> '{extra,exportAdjust}') IS DISTINCT FROM 'true'
         AND ((${km}) OR (${goc})) AND ${hang} ${cn.length ? sql`AND br.code = ANY(${cn}::text[])` : sql``} ${q.branchCodes?.length ? sql`AND br.code = ANY(${q.branchCodes}::text[])` : sql``}
       GROUP BY br.code ORDER BY br.code`.execute(trx);
    const units = res.rows.map((r) => {
      const revenueKm = Math.round(Number(r.dt_km)); const revenueBase = Math.round(Number(r.dt_goc)); const quyDoi = Math.round((revenueBase * lKm) / lGoc);
      const cost = Math.round(Number(r.ck) + Number(r.qua)); const von = Number(r.von_goc);
      const margin = revenueBase > 0 && von > 0 ? 1 - von / revenueBase : 0.25;
      return { code: r.code, name: r.name, revenueKm, revenueBase, baseScaled: quyDoi, cost, margin, noCost: !(revenueBase > 0 && von > 0),
        grossUplift: Math.round((revenueKm - quyDoi) * margin - cost), growthPct: quyDoi ? ((revenueKm - quyDoi) / quyDoi) * 100 : null, orders: Number(r.don) };
    }).filter((u) => u.revenueKm || u.revenueBase);
    const sum = (k: 'revenueKm' | 'revenueBase' | 'baseScaled' | 'cost' | 'grossUplift') => units.reduce((s, u) => s + u[k], 0);
    policies.push({ policyKey: i.policyKey, name: typeof p.name === 'string' && p.name ? p.name : i.policyKey, ruleContract: i.ruleContract,
      type: getRuleContract(i.ruleContract)?.title ?? i.ruleContract, validFrom: vFrom, validTo: vTo, nUnits: units.length, lowData: units.filter((u) => u.orders > 0).length < 3,
      revenueKm: sum('revenueKm'), revenueBase: sum('revenueBase'), cost: sum('cost'), grossUplift: sum('grossUplift'),
      growthPct: sum('baseScaled') ? ((sum('revenueKm') - sum('baseScaled')) / sum('baseScaled')) * 100 : null, units });
  }
  return { level: 'branch' as const, lKm, lGoc, policies };
}
