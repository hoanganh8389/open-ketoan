// @bizcity-layer M data/masterdata
// [2026-12-08 01:30 AM Nguyễn Văn Thủy] DM — MỤC ĐÍCH MUA GỢI Ý THEO NHÓM HÀNG (0222): danh mục hàng hoá, dịch vụ (cây nhóm hàng) là nơi
//   duy nhất phân loại mặt hàng — nhóm gần nhất (từ nhóm của mặt hàng đi lên) có khai mục đích mua thì mặt hàng nhận mục đích đó.
//   Dữ liệu cũ chỉ có loại hàng (type_code, bỏ dùng) thì lấy theo loại để không mất gợi ý. (đóng góp)
import { sql } from 'kysely';
import type { Db } from '../../db/client.js';

export interface MucDichMa { sku: string; md: string | null; nhom: string | null }

/** Mục đích mua gợi ý của từng mã: theo nhóm hàng (nhóm gần nhất có mục đích), không có thì theo loại hàng cũ. */
export async function mucDichTheoNhom(trx: Db, tenantId: string, skus: string[]): Promise<Map<string, MucDichMa>> {
  const ds = [...new Set(skus.filter(Boolean))];
  if (!ds.length) return new Map();
  const r = await sql<{ sku: string; md: string | null; nhom: string | null }>`
    WITH RECURSIVE len AS (
      SELECT p.sku, g.code, g.name, g.parent_code, g.purchase_purpose_code, 0 AS d
        FROM products p JOIN item_classes g ON g.tenant_id = p.tenant_id AND g.kind = 'group' AND g.code = p.group_code
       WHERE p.tenant_id = ${tenantId} AND p.sku = ANY(${ds})
      UNION ALL
      SELECT l.sku, g.code, g.name, g.parent_code, g.purchase_purpose_code, l.d + 1
        FROM len l JOIN item_classes g ON g.tenant_id = ${tenantId} AND g.kind = 'group' AND g.code = l.parent_code
       WHERE l.purchase_purpose_code IS NULL AND l.d < 20
    )
    SELECT p.sku,
           COALESCE((SELECT l.purchase_purpose_code FROM len l WHERE l.sku = p.sku AND l.purchase_purpose_code IS NOT NULL ORDER BY l.d LIMIT 1), t.purchase_purpose_code) AS md,
           COALESCE((SELECT l.name FROM len l WHERE l.sku = p.sku AND l.purchase_purpose_code IS NOT NULL ORDER BY l.d LIMIT 1), t.name) AS nhom
      FROM products p LEFT JOIN item_classes t ON t.tenant_id = p.tenant_id AND t.kind = 'type' AND t.code = p.type_code
     WHERE p.tenant_id = ${tenantId} AND p.sku = ANY(${ds})`.execute(trx);
  return new Map(r.rows.map((x) => [x.sku, x]));
}

// [2026-12-23 03:40 PM Nguyễn Văn Thủy] LOI-HDSD-#38 — nhóm hàng (hoặc nhóm cha) vai trò Dịch vụ: đơn vị tính không bắt buộc (đóng góp)
/** Nhóm hàng thuộc cây nhóm vai trò Dịch vụ (group_role service). */
export async function nhomLaDichVu(trx: Db, tenantId: string, groupCode: string | null | undefined): Promise<boolean> {
  if (!groupCode) return false;
  const r = await sql<{ n: number }>`
    WITH RECURSIVE len AS (
      SELECT g.parent_code, g.group_role, 0 AS d FROM item_classes g WHERE g.tenant_id = ${tenantId} AND g.kind = 'group' AND g.code = ${groupCode}
      UNION ALL
      SELECT g.parent_code, g.group_role, l.d + 1 FROM len l JOIN item_classes g ON g.tenant_id = ${tenantId} AND g.kind = 'group' AND g.code = l.parent_code WHERE l.d < 20
    )
    SELECT count(*)::int AS n FROM len WHERE group_role = 'service'`.execute(trx);
  return (r.rows[0]?.n ?? 0) > 0;
}

/** Mã thuộc cây nhóm vai trò Dịch vụ (group_role service) hoặc loại hàng cũ tính chất dịch vụ → không có tồn kho. Trả sku → tên nhóm. */
export async function maDichVu(trx: Db, tenantId: string, skus: string[]): Promise<Map<string, string>> {
  const ds = [...new Set(skus.filter(Boolean))];
  if (!ds.length) return new Map();
  const r = await sql<{ sku: string; ten: string }>`
    WITH RECURSIVE len AS (
      SELECT p.sku, g.name, g.parent_code, g.group_role, 0 AS d
        FROM products p JOIN item_classes g ON g.tenant_id = p.tenant_id AND g.kind = 'group' AND g.code = p.group_code
       WHERE p.tenant_id = ${tenantId} AND p.sku = ANY(${ds})
      UNION ALL
      SELECT l.sku, g.name, g.parent_code, g.group_role, l.d + 1
        FROM len l JOIN item_classes g ON g.tenant_id = ${tenantId} AND g.kind = 'group' AND g.code = l.parent_code
       WHERE l.d < 20
    )
    SELECT sku, name AS ten FROM len WHERE group_role = 'service'
    UNION
    SELECT p.sku, t.name FROM products p JOIN item_classes t ON t.tenant_id = p.tenant_id AND t.kind = 'type' AND t.code = p.type_code
     WHERE p.tenant_id = ${tenantId} AND p.sku = ANY(${ds}) AND t.nature = 'service'`.execute(trx);
  return new Map(r.rows.map((x) => [x.sku, x.ten]));
}
