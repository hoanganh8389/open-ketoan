// @bizcity-layer M data/masterdata
// [2026-11-03 12:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — S024-28 (ADR-0019, Gate A): khung "Vì sao" cho mặt hàng — thiếu ĐVT gốc / thiếu nhóm hạch toán (chặn → nháp), dùng nhóm mặc định (cảnh báo mềm)
/**
 * Đánh giá một bản khai báo mặt hàng (đã gộp với bản đang có) — chỉ đọc. Còn mức block → mặt hàng lưu NHÁP (products.is_draft),
 * chưa dùng được trên chứng từ (IN-ITEM-009); chỉ còn warn → đang dùng sau khi ghi lý do (D023-6).
 */
import { sql } from 'kysely';
import { catalogFinding, type CatalogFinding } from '@ketoan/contracts';
import type { Db } from '../../db/client.js';
import type { AuthContext } from '../../core/auth.js';
import { reviewFindings } from '@ketoan/legacy/catalog-warn';

/**
 * Mặt hàng vừa kích hoạt → bể chờ kiểm lại (Gate B, Kernel). Danh mục (lớp M) không import Kernel: hàm do phần lắp ráp đăng ký
 * (app.ts → recheckInboxForSkus của @ketoan/kernel), chưa đăng ký thì không làm gì.
 */
// [2026-11-03 12:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — S024-29: móc kích hoạt mặt hàng → bể chờ (đảo chiều phụ thuộc M → K)
export type ItemsActivatedHook = (trx: Db, auth: AuthContext, skus: readonly string[]) => Promise<{ checked: number; cleared: number }>;
let onItemsActivated: ItemsActivatedHook = async () => ({ checked: 0, cleared: 0 });
export function registerItemsActivatedHook(fn: ItemsActivatedHook): void {
  onItemsActivated = fn;
}

export interface ItemDraft {
  sku: string;
  /** [2026-11-19 Nguyễn Văn Thủy] thuế suất bán ra, mã vạch — không gửi (undefined) = không kiểm (đóng góp) */
  taxOutCode?: string | null;
  barcode?: string | null;
  unit?: string | null;
  /** Nhóm hàng khi kiểm trước lúc ghi (mã dịch vụ không bắt ĐVT); không gửi = lấy nhóm đang lưu. */
  groupCode?: string | null;
  postingGroupCode?: string | null;
  /** Đơn vị tính gốc TRƯỚC lần sửa này (để nhắc ITEM-HINT-003); không gửi = không so. */
  previousUnit?: string | null;
}

/** Mặt hàng đã có dòng nhập xuất chưa (theo định danh, hoặc theo mã khi dòng chưa có item_id). */
async function hasMovements(db: Db, tenantId: string, sku: string): Promise<boolean> {
  const r = await sql<{ x: number }>`
    SELECT 1 AS x FROM inventory_movements m
     WHERE m.tenant_id = ${tenantId}
       AND (m.sku = ${sku} OR m.item_id = bizcity_item_at(${tenantId}, ${sku}, CURRENT_DATE))
     LIMIT 1`.execute(db);
  return r.rows.length > 0;
}

/** Nhóm của mã (groupCode gửi kèm khi chưa ghi, không thì nhóm đang lưu) nằm trong cây vai trò Dịch vụ (group_role service). */
async function laDichVu(db: Db, tenantId: string, sku: string, groupCode?: string | null): Promise<boolean> {
  const r = await sql<{ x: number }>`
    WITH RECURSIVE len AS (
      SELECT g.code, g.parent_code, g.group_role, 0 AS d FROM item_classes g
       WHERE g.tenant_id = ${tenantId} AND g.kind = 'group'
         AND g.code = COALESCE(${groupCode ?? null}::text, (SELECT p.group_code FROM products p WHERE p.tenant_id = ${tenantId} AND p.sku = ${sku}))
      UNION ALL
      SELECT g.code, g.parent_code, g.group_role, l.d + 1 FROM len l
        JOIN item_classes g ON g.tenant_id = ${tenantId} AND g.kind = 'group' AND g.code = l.parent_code
       WHERE l.d < 20
    )
    SELECT 1 AS x FROM len WHERE group_role = 'service' LIMIT 1`.execute(db);
  return r.rows.length > 0;
}

export async function itemHints(db: Db, tenantId: string, d: ItemDraft): Promise<CatalogFinding[]> {
  const out: CatalogFinding[] = [];
  // [2026-12-11 11:30 PM Nguyễn Văn Thủy] DM10 — mã thuộc cây nhóm Dịch vụ không bắt ĐVT (không tồn kho) (đóng góp)
  if (!d.unit?.trim() && !(await laDichVu(db, tenantId, d.sku, d.groupCode))) out.push(catalogFinding('ITEM-BLOCK-001', { sku: d.sku }, { field: 'unit' }));
  // [2026-11-04 03:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-026 — S026-3 (R-ITEM-3): đổi ĐVT gốc của mặt hàng đã có nhập xuất → nhắc "biến thể khác = mặt hàng mới"
  const from = d.previousUnit?.trim() ?? '';
  const to = d.unit?.trim() ?? '';
  if (from && to && from !== to && (await hasMovements(db, tenantId, d.sku))) {
    out.push(catalogFinding('ITEM-HINT-003', { sku: d.sku, from, to }, { field: 'unit' }));
  }
  if (d.taxOutCode !== undefined && !d.taxOutCode) out.push(catalogFinding('ITEM-HINT-004', { sku: d.sku }, { field: 'taxOutCode' }));
  if (d.barcode !== undefined && !(d.barcode ?? '').trim()) out.push(catalogFinding('ITEM-HINT-005', { sku: d.sku }, { field: 'barcode' }));
  // [2026-11-12 Nguyễn Văn Thủy] bỏ nhắc / chặn nhóm hạch toán: mặt hàng không khai nhóm hạch toán nữa (tài khoản theo ACC41) (đóng góp)
  return reviewFindings(db, tenantId, out); // [2026-11-03 11:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — HT09: áp bản duyệt luật nhắc của đơn vị
}

/** Mã lỗi chặn (để ghi products.draft_codes). */
export const blockCodes = (f: readonly CatalogFinding[]) => f.filter((x) => x.level === 'block').map((x) => x.code);

/**
 * Áp trạng thái Gate A cho một mặt hàng ĐÃ GHI (mọi đường lưu: sửa nhanh, form đầy đủ, nhập Excel, ĐVT thùng của mua hàng):
 * còn lỗi chặn → nháp; hết → đang dùng; vừa từ nháp sang đang dùng → bể chờ tiền kiểm lại các mục có mã này (R-GATE-6).
 */
export async function applyItemGate(trx: Db, auth: AuthContext, sku: string, opts: { previousUnit?: string | null } = {}): Promise<{ findings: CatalogFinding[]; isDraft: boolean; wasDraft: boolean; recheck: { checked: number; cleared: number } }> {
  const row = await trx.selectFrom('products').select(['unit', 'posting_group_code', 'is_draft']).where('tenant_id', '=', auth.tenantId).where('sku', '=', sku).executeTakeFirstOrThrow();
  const findings = await itemHints(trx, auth.tenantId, { sku, unit: row.unit, postingGroupCode: row.posting_group_code, previousUnit: opts.previousUnit });
  const blocks = blockCodes(findings);
  const isDraft = blocks.length > 0;
  await trx.updateTable('products').set({ is_draft: isDraft, draft_codes: blocks }).where('tenant_id', '=', auth.tenantId).where('sku', '=', sku).execute();
  const recheck = row.is_draft && !isDraft ? await onItemsActivated(trx, auth, [sku]) : { checked: 0, cleared: 0 };
  return { findings, isDraft, wasDraft: row.is_draft, recheck };
}

/**
 * Bản hàng loạt của applyItemGate (đồng bộ từ hệ thống bán hàng, sửa mặt hàng – tài khoản): cùng luật chặn (ITEM-BLOCK-001 / 002),
 * chỉ ghi dòng đổi trạng thái; mặt hàng vừa kích hoạt → bể chờ kiểm lại. Trả mã đang nháp sau khi áp.
 */
export async function applyItemGateBulk(trx: Db, auth: AuthContext, skus: readonly string[]): Promise<{ drafts: string[]; activated: string[]; recheck: { checked: number; cleared: number } }> {
  const none = { drafts: [], activated: [], recheck: { checked: 0, cleared: 0 } };
  if (!skus.length) return none;
  const rows = await trx.selectFrom('products').select(['sku', 'unit', 'posting_group_code', 'is_draft', 'draft_codes']).where('tenant_id', '=', auth.tenantId).where('sku', 'in', [...new Set(skus)]).execute();
  const drafts: string[] = [];
  const activated: string[] = [];
  for (const r of rows) {
    const codes = !r.unit.trim() ? ['ITEM-BLOCK-001'] : [];
    const isDraft = codes.length > 0;
    if (isDraft) drafts.push(r.sku);
    if (r.is_draft && !isDraft) activated.push(r.sku);
    if (r.is_draft !== isDraft || (r.draft_codes ?? []).join() !== codes.join()) {
      await trx.updateTable('products').set({ is_draft: isDraft, draft_codes: codes }).where('tenant_id', '=', auth.tenantId).where('sku', '=', r.sku).execute();
    }
  }
  const recheck = activated.length ? await onItemsActivated(trx, auth, activated) : none.recheck;
  return { drafts, activated, recheck };
}
