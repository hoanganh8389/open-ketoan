// @bizcity-layer M data/masterdata
// [2026-12-23 11:00 PM Võ Hoàng] NT-DM-032 — mốc giá nhập để cảnh báo giá bán thấp hơn giá nhập ở DM14 (chỉ cảnh báo, vẫn ghi) (đóng góp)
/**
 * GET /api/v1/catalog/price-lists/:code/cost-refs?skus=a,b
 * Hai mốc giá nhập của từng (mã, ĐVT), quy về ĐVT của dòng giá (giá theo ĐVT gốc × tỷ lệ quy đổi product_units.ratio), chưa thuế:
 *   1. avgCost — giá vốn bình quân kỳ đã tính gần nhất: dùng lại vonBinhQuan (gia-ty-le-lai.ts) — đúng nguồn của giá bán tự động.
 *   2. lastPurchase — giá mua lần cuối: dòng nhập mua (inventory_movements kind 'purchase', không phải quà, SL > 0, giá trị > 0) mới nhất của mã,
 *      giá trị ÷ SL theo ĐVT nhỏ nhất. Cùng nguồn với nhánh "hàng nhập từ nguồn khác" của priceHistory (phan-he/mua-hang/analysis.ts) và giá nhập
 *      gần nhất của nguon-ban-hang.ts; priceHistory không gọi được từ đây (danh mục lớp M không import phân hệ lớp D — SC-LAYER-2) và chạy từng mã,
 *      nên viết một câu theo lô trên cùng bảng. Phiếu nhập của phân hệ mua hàng đã duyệt cũng ghi dòng biến động kho này.
 * Mốc tính cho cả công ty (mọi chi nhánh, mọi nhóm tính giá) — bảng giá chi nhánh cũng so với mốc này. Không có mốc thì trả null; mã không có mốc nào thì bỏ.
 */
import { sql } from 'kysely';
import { toNumber, type Db } from '../../db/client.js';
import { Errors } from '../../core/errors.js';
import { vonBinhQuan } from './gia-ty-le-lai.js';

export interface MocGiaNhap { sku: string; unit: string; avgCost: number | null; avgPeriod: string | null; lastPurchase: number | null; lastPurchaseAt: string | null }

const tron2 = (v: number) => Math.round(v * 100) / 100;

/** Giá mua lần cuối theo ĐVT nhỏ nhất (chưa thuế) của từng mã: dòng nhập mua mới nhất. */
export async function giaMuaLanCuoi(trx: Db, tenantId: string, skus?: string[]) {
  const chiMa = skus ? sql`AND m.sku IN (${sql.join(skus.length ? skus : ['-'])})` : sql``;
  const r = await sql<{ sku: string; d: string; gia: string }>`
    SELECT DISTINCT ON (m.sku) m.sku, m.doc_date::text AS d, (m.amount / m.qty)::text AS gia
      FROM inventory_movements m
     WHERE m.tenant_id = ${tenantId} AND m.kind = 'purchase' AND m.is_gift = false AND m.qty > 0 AND m.amount > 0 ${chiMa}
     ORDER BY m.sku, m.doc_date DESC, m.id DESC`.execute(trx);
  return new Map(r.rows.map((x) => [x.sku, { cost: toNumber(x.gia), at: x.d.slice(0, 10) }]));
}

export async function mocGiaNhap(trx: Db, tenantId: string, code: string, skus?: string[]): Promise<MocGiaNhap[]> {
  const list = await trx.selectFrom('price_lists').select('code').where('tenant_id', '=', tenantId).where('code', '=', code).executeTakeFirst();
  if (!list) throw Errors.notFound(`bảng giá ${code}`);
  if (skus && !skus.length) return [];
  const von = await vonBinhQuan(trx, tenantId, skus?.length === 1 ? skus[0] : undefined);
  const mua = await giaMuaLanCuoi(trx, tenantId, skus);
  const coMoc = [...new Set([...von.keys(), ...mua.keys()])].filter((s) => !skus || skus.includes(s));
  if (!coMoc.length) return [];
  const dvt = await trx.selectFrom('product_units').select(['sku', 'unit', 'ratio']).where('tenant_id', '=', tenantId).where('sku', 'in', coMoc).orderBy('sku').orderBy('ratio').execute();
  return dvt.map((u) => {
    const ratio = toNumber(u.ratio) || 1;
    const v = von.get(u.sku); const m = mua.get(u.sku);
    return { sku: u.sku, unit: u.unit, avgCost: v ? tron2(v.cost * ratio) : null, avgPeriod: v?.ky ?? null, lastPurchase: m ? tron2(m.cost * ratio) : null, lastPurchaseAt: m?.at ?? null };
  });
}
