// @bizcity-layer K kernel/subledgers/inventory
// [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
// [2026-10-30 09:58 AM Johnny Chu - Chu Hoàng Anh] PHASE-002 — nhãn lớp @bizcity-layer, đồ thị phụ thuộc mốc, bản nháp API module-sdk.
// [2026-11-01 04:39 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — dời từ apps/api/src/modules/inventory/inventory-movement.repository.ts sang packages/kernel (@bizcity/kernel, D010-7 chặng 3); import Platform qua @bizcity/platform
// [2026-11-10 06:30 PM Nguyễn Văn Thủy] PHASE-026 — ghi xong dòng hàng thì phân lô (lot.service.ts, 0098) (đóng góp)
// [2026-11-21 11:06 AM Võ Hoàng] NT-BH-035 — dòng có định danh trỏ mặt hàng loại dịch vụ (item_classification.kind = 'service' tại ngày chứng từ) không sinh thẻ kho → không tồn, không giá vốn; tra một câu mỗi chứng từ (K1, đóng góp)
// [2026-12-18 09:18 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-3: ghi line_key (lineKey của dòng khuôn nạp) vào inventory_movements — danh tính dòng ổn định giữa phiên bản (ADR-0040, migration 0255)
/**
 * Hàng vào / ra kho (inventory_movements): trải phẳng dòng hàng của chứng từ đang hiệu lực,
 * mỗi dòng một lần hàng vào hoặc ra một chi nhánh. Nguồn của nhập xuất tồn và giá vốn bình quân.
 * Luôn phản ánh phiên bản mới nhất: xoá dòng cũ của chứng từ rồi ghi lại.
 *
 * Quy ước dấu: qty dương = hàng vào kho, âm = hàng ra kho; amount cùng dấu với qty.
 *   sale            : ra,  amount = −giá vốn (nếu nguồn đã có, không thì NULL: chờ tính giá vốn)
 *   sale_return     : vào, amount = +giá vốn (nếu có)
 *   purchase        : vào, amount = tiền hàng trước thuế (giá nhập)
 *   purchase_return : ra,  amount = −tiền hàng trước thuế
 *   transfer        : ra ở chi nhánh xuất; vào ở chi nhánh nhận khi đã xác nhận nhận hàng
 *   stock_adjustment: vào (tăng) hoặc ra (giảm)
 * Phiếu tiền (chuyển tiền, thu, trả) không có hàng: không ghi gì.
 * Mặt hàng dịch vụ (NT-BH-035): dòng có định danh (itemId của dòng, không có thì định danh của mã tại ngày chứng từ — cùng cách trigger
 * gắn item_id) mà phân loại tại ngày chứng từ là `service` → không ghi dòng kho (doanh thu / thuế của dòng vẫn định khoản như cũ).
 * Dòng không ra định danh / chưa phân loại → như cũ. Không suy từ mã hàng. Thẻ kho cũ không sửa: chỉ áp khi chứng từ ghi (lại).
 */
import type { IngestDocument } from '@ketoan/contracts';
import type { Db } from '@bizcity/platform/db/client';
import { defaultWarehouseCache } from '@ketoan/legacy/masterdata/default-warehouse';
import { sql } from 'kysely';
import { allocateLots, type LotDoc } from './lot.service.js';

type MovementRow = {
  tenant_id: string;
  event_id: string;
  branch_id: string;
  doc_type: string;
  doc_date: string;
  line_no: number;
  /** lineKey của dòng khuôn nạp (0255, PHASE-048); line_no chỉ là thứ tự. */
  line_key: string | null;
  kind: string;
  sku: string;
  name: string;
  unit: string;
  warehouse_code: string;
  qty: number;
  amount: number | null;
  counter_branch_id: string | null;
  reason_code: string | null;
  is_gift: boolean;
  exclude_cost: boolean;
  priced_at_sale: boolean;
  tax_amount?: number;
  discount_amount?: number;
};

const abs = Math.abs;
/** Giá trị 0 nghĩa là nguồn chưa có giá vốn → NULL để bước tính giá vốn định giá. */
const valued = (v: number | undefined, sign: 1 | -1): number | null => (v === undefined || v === 0 ? null : sign * abs(v));

/**
 * Chỉ số (0-based) các dòng của chứng từ là mặt hàng dịch vụ tại ngày chứng từ (NT-BH-035). Một câu cho cả chứng từ: định danh của dòng
 * (itemId, không có thì bizcity_item_at theo mã tại ngày) → bản phân loại có hiệu lực tại ngày, kind = 'service'.
 */
async function serviceLineIndexes(db: Db, tenantId: string, date: string, lines: readonly { sku?: string; itemId?: string }[]): Promise<Set<number>> {
  if (!lines.length) return new Set();
  const ids = lines.map((l) => l.itemId ?? '');
  const skus = lines.map((l) => l.sku ?? '');
  // [2026-12-25 08:05 PM Nguyễn Văn Thủy] T07-NAP — định danh của dòng tính MỘT lần mỗi dòng (CTE MATERIALIZED) rồi mới tra phân loại:
  //   khi thống kê bảng phân loại cũ (vừa nạp danh mục lớn), kế hoạch cũ gọi bizcity_item_at cho từng dòng phân loại × từng dòng phiếu
  //   (phiếu cân tồn 949 dòng: 166 s → ~2 s) (đóng góp)
  const r = await sql<{ i: string }>`
    WITH x AS MATERIALIZED (
      SELECT u.i, COALESCE(NULLIF(u.item_id, ''), CASE WHEN u.sku <> '' THEN bizcity_item_at(${tenantId}::bigint, u.sku, ${date}::date) END) AS iid
        FROM unnest(${ids}::text[], ${skus}::text[]) WITH ORDINALITY AS u(item_id, sku, i)
    )
    SELECT x.i::text AS i
      FROM x
      JOIN LATERAL (
        SELECT c.kind FROM item_classification c
         WHERE c.tenant_id = ${tenantId}::bigint
           AND c.item_id = x.iid
           AND c.valid_from <= ${date}::date AND (c.valid_to IS NULL OR ${date}::date < c.valid_to)
         ORDER BY c.valid_from DESC LIMIT 1
      ) k ON TRUE
     WHERE x.iid IS NOT NULL AND k.kind = 'service'`.execute(db);
  return new Set(r.rows.map((x) => Number(x.i) - 1));
}

export const inventoryMovementRepository = {
  async removeForDocument(db: Db, eventId: string): Promise<void> {
    await db.deleteFrom('inventory_movements').where('event_id', '=', eventId).execute();
  },

  async saveForDocument(
    db: Db,
    args: { tenantId: string; branchId: string; toBranchId?: string; eventId: string; doc: IngestDocument; pricedAtSale?: boolean },
  ): Promise<void> {
    const { doc } = args;
    await inventoryMovementRepository.removeForDocument(db, args.eventId);
    const date = doc.docDate.slice(0, 10);
    const base = { tenant_id: args.tenantId, event_id: args.eventId, doc_type: doc.docType, doc_date: date, reason_code: doc.reasonCode ?? null };
    const rows: MovementRow[] = [];
    const service = await serviceLineIndexes(db, args.tenantId, date, (doc as { lines?: { sku?: string; itemId?: string }[] }).lines ?? []);
    const push = (
      i: number,
      l: { sku: string; name: string; unit: string; lineKey?: string; warehouseCode?: string; isGift?: boolean; excludeFromCost?: boolean; taxAmount?: number; discount?: number },
      branchId: string,
      kind: string,
      qty: number,
      amount: number | null,
      counterBranchId: string | null = null,
    ) => {
      if (!l.sku || service.has(i)) return;
      // [2026-11-17 10:08 AM Nguyễn Văn Thủy] GIA-VON — thuế, chiết khấu của dòng mua / trả NCC (cùng dấu amount) cho công thức giá vốn tuỳ chọn (0153) (đóng góp)
      const sg = (kind === 'purchase' || kind === 'purchase_return') && amount ? Math.sign(amount) : 0;
      rows.push({ ...base, branch_id: branchId, line_no: i + 1, line_key: l.lineKey || null, kind, sku: l.sku, name: l.name, unit: l.unit, warehouse_code: l.warehouseCode ?? '', qty, amount, counter_branch_id: counterBranchId, is_gift: Boolean(l.isGift), exclude_cost: Boolean(l.excludeFromCost), priced_at_sale: false,
        tax_amount: sg * Math.abs(Number(l.taxAmount ?? 0)), discount_amount: sg * Math.abs(Number(l.discount ?? 0)) });
    };

    switch (doc.docType) {
      case 'sale':
        if (args.pricedAtSale) {
          // Bán theo giá bán (nội bộ): giá vốn = tiền hàng, đã ghi sổ cùng phiếu, không tính vào đơn giá bình quân.
          doc.lines.forEach((l, i) => push(i, l, args.branchId, 'sale', -abs(l.qty), -abs(l.amountBeforeTax)));
          for (const r of rows) r.priced_at_sale = true;
        } else doc.lines.forEach((l, i) => push(i, l, args.branchId, 'sale', -abs(l.qty), valued(l.cost, -1)));
        break;
      case 'sale_return':
        doc.lines.forEach((l, i) => push(i, l, args.branchId, 'sale_return', abs(l.qty), valued(l.cost, 1)));
        break;
      case 'purchase':
        doc.lines.forEach((l, i) => push(i, l, args.branchId, 'purchase', l.qty, l.amountBeforeTax));
        break;
      case 'purchase_return':
        doc.lines.forEach((l, i) => push(i, l, args.branchId, 'purchase_return', -abs(l.qty), -abs(l.amountBeforeTax)));
        break;
      case 'transfer':
        if (doc.leg) {
          // Phiếu một đầu: chỉ thẻ kho của chi nhánh phiếu; chi nhánh bên kia (nếu biết) để định giá hàng nhận theo bên gửi.
          const out = doc.leg === 'out';
          doc.lines.forEach((l, i) => push(i, l, args.branchId, out ? 'transfer_out' : 'transfer_in', out ? -abs(l.qty) : abs(l.qty), valued(l.amount, out ? -1 : 1), args.toBranchId ?? null));
          break;
        }
        doc.lines.forEach((l, i) => {
          push(i, l, args.branchId, 'transfer_out', -abs(l.qty), valued(l.amount, -1), args.toBranchId ?? null);
          // Phía nhận: kho của dòng là kho XUẤT (chi nhánh gửi) — không mang sang; nhận vào toWarehouseCode, trống = kho mặc định
          // của chi nhánh nhận. Cùng chi nhánh (chuyển giữa hai kho): hai dòng cùng chi nhánh, khác kho.
          if (doc.status === 'received' && args.toBranchId) push(i, { ...l, warehouseCode: l.toWarehouseCode }, args.toBranchId, 'transfer_in', abs(l.qty), valued(l.amount, 1), args.branchId);
        });
        break;
      case 'stock_adjustment': {
        doc.lines.forEach((l, i) => {
          const inc = doc.direction === 'mixed' ? l.qty > 0 : doc.direction === 'increase';
          push(i, l, args.branchId, inc ? 'adjust_in' : 'adjust_out', inc ? abs(l.qty) : -abs(l.qty), valued(l.amount, inc ? 1 : -1));
        });
        break;
      }
    }
    // Mọi dòng phải thuộc một phân kho: không ghi kho → kho mặc định của chi nhánh (của từng phía với phiếu chuyển).
    const defWh = defaultWarehouseCache(db, args.tenantId);
    for (const r of rows) if (!r.warehouse_code) r.warehouse_code = await defWh(String(r.branch_id));
    for (let i = 0; i < rows.length; i += 1000) {
      await db.insertInto('inventory_movements').values(rows.slice(i, i + 1000)).execute();
    }
    // Lô: hàng vào theo số lô / hạn dùng của dòng; hàng ra tự động hạn sớm trước; trả hàng về đúng lô đã bán.
    if (rows.length) await allocateLots(db, args.tenantId, args.eventId, doc as unknown as LotDoc);
  },
};
