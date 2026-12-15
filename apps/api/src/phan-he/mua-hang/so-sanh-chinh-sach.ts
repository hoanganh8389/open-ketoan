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

export async function soSanhChinhSach(trx: Db, tenantId: string, q: { side: 'purchase' | 'sale'; brand?: string; at: string }) {
  const branches = await trx.selectFrom('branches').select(['code', 'name']).where('tenant_id', '=', tenantId).where('is_active', '=', true).orderBy('code').execute();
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
