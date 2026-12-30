// @bizcity-layer K kernel/subledgers/inventory
// [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
// [2026-10-30 09:58 AM Johnny Chu - Chu Hoàng Anh] PHASE-002 — nhãn lớp @bizcity-layer, đồ thị phụ thuộc mốc, bản nháp API module-sdk.
// [2026-10-30 07:06 PM Johnny Chu - Chu Hoàng Anh] PHASE-004 — một cửa ghi sổ: eventStore cho phiếu tay, kết chuyển, khấu hao, giá vốn.
// [2026-10-30 07:46 PM Johnny Chu - Chu Hoàng Anh] PHASE-006 — transactional outbox, subscriber, đồng hồ, correlation_id.
// [2026-10-30 09:03 PM Johnny Chu - Chu Hoàng Anh] PHASE-005 — chính sách kế toán có phiên bản + ngày hiệu lực (ADR-0009).
// [2026-11-01 04:39 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — dời từ apps/api/src/modules/inventory/costing.service.ts sang packages/kernel (@bizcity/kernel, D010-7 chặng 3); import Platform qua @bizcity/platform
// [2026-11-04 01:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — G2: tính giá theo ĐỊNH DANH mặt hàng (item_id, 0066) — đổi mã giữa tháng không tách đơn giá; mã trên dòng giá vốn = mã hiện hành
// [2026-12-19 04:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W3c (D048-9 = c): chi nhánh bên kia của phiếu chuyển một đầu tra theo mã / external_ref; chưa xác định thì không định khoản, trả unresolvedTransfers
// [2026-11-10 02:00 PM Nguyễn Văn Thủy] PHASE-026 — phiếu giá vốn tháng áp bảng quy tắc định khoản (nghiệp vụ, hàng tặng, chiều chuyển kho) (đóng góp)
/**
 * Tính giá vốn bình quân gia quyền theo tháng và ghi sổ giá vốn hàng xuất.
 *
 * Bước 1 — tính đơn giá (inventory_costs), cho từng nhóm tính giá (= đơn vị hạch toán của chi nhánh), mặt hàng:
 *
 *              GT tồn đầu + GT nhập mua − GT trả NCC + GT điều chỉnh tăng có giá + GT nhận từ nhóm khác
 *   Đơn giá = ─────────────────────────────────────────────────────────────────────────────────────────
 *              SL tồn đầu + SL nhập mua − SL trả NCC + SL điều chỉnh tăng có giá + SL nhận từ nhóm khác
 *
 *   - ĐƠN GIÁ NHẬP TỪ EXCEL (giai đoạn chạy song song, migration 0061): mã hàng có trong bảng giá vốn tháng nhập từ tệp
 *     (Mã hàng, Tên hàng, Giá vốn) dùng đúng đơn giá đó cho MỌI nhóm tính giá — mỗi mã một giá, hàng chính hay khuyến
 *     mãi như nhau; mã không có trong tệp tính như dưới. Giá đã nhập lưu ở inventory_costs (cost_source = 'import')
 *     và được giữ khi tính lại tháng đó; nhập tệp mới thì thay toàn bộ giá đã nhập của tháng.
 *   - Tồn đầu = tồn cuối tháng trước của chính bảng này; tồn đầu số lượng ≤ 0 thì coi như không có.
 *   - Hàng xuất THEO GIÁ BÁN (bán nội bộ cho chi nhánh khác — lý do có cờ costAtSalePrice) bị trừ khỏi cả tử
 *     (theo giá bán) và mẫu (số lượng) trước khi chia; giá vốn của nó đã ghi sổ cùng phiếu bán.
 *   - Hàng trả nhà cung cấp: theo thành tiền − thuế trên phiếu (mặc định) hoặc định giá theo giá vốn đầu tháng — chọn ở công thức giá vốn
 *     (0153), không theo lý do (lý do chỉ là nhãn). Định giá theo đầu tháng: tiền trả 0 → 0; đơn giá trả ≤ đơn giá tồn đầu → SL × đơn giá tồn đầu;
 *     tiền trả ≤ GT tồn đầu → tiền trả; SL trả ≤ SL tồn đầu → GT tồn đầu; còn lại → GT tồn đầu + (SL trả − SL tồn đầu) × đơn giá trả.
 *     Tồn kho trên sổ vẫn giảm theo tiền trên phiếu trả.
 *   - Nhập điều chỉnh tăng: tính vào tử, mẫu hay không — chọn ở công thức giá vốn.
 *   - Quà KM người tiêu dùng nhận kèm phiếu mua (inventory_movements.exclude_cost) không tính vào tử, mẫu mà vào PHẦN TỒN QUÀ
 *     giá 0 của mã (inventory_costs.gift_qty, mang sang tháng sau). Dòng bán hàng tặng khách lấy từ phần quà trước (giá vốn 0),
 *     hết mới lấy hàng thường theo đơn giá. Quà KM người bán (chia giá) vẫn tính (SL tăng, tiền 0 → đơn giá giảm).
 *   - So sánh đơn giá trả với đơn giá tồn đầu: dùng đơn giá tồn đầu chung của nhóm (cùng một đơn giá cho mọi kho).
 *   - KHÁCH TRẢ HÀNG (PHASE-032 B3, R-INV-4): phiếu trả nối chứng từ bán gốc qua originalDocKey.
 *       bán gốc cùng tháng            → như cũ: trừ vào lượng xuất, hoàn theo đơn giá tháng (= đơn giá lúc bán);
 *       bán gốc tháng trước            → nhập lại theo ĐƠN GIÁ THÁNG BÁN GỐC (inventory_costs của tháng đó), và vào công thức
 *                                         đơn giá tháng trả như một dòng nhập (giá trị tồn theo đơn giá tháng khớp số dư TK kho);
 *       không có gốc / gốc chưa tính giá → đơn giá bình quân TỒN ĐẦU kỳ trả (Q032-5 mặc định tạm), cũng như một dòng nhập.
 *     Tháng bán gốc tính lại sau đó thì phiếu trả không tự đổi: tính lại tháng trả (giá vốn cũ, COGS_STALE).
 *   - Mẫu số ≤ 0 → đơn giá dương gần nhất của các tháng trước (không có thì 0).
 *   - Chuyển kho giữa hai chi nhánh cùng nhóm không làm đổi đơn giá. Hàng nhận từ nhóm khác chưa có giá
 *     được định giá theo đơn giá của nhóm gửi (tính nhóm gửi trước, rồi tính lại nhóm nhận).
 *   - Tồn cuối số lượng = tồn đầu + mọi lần vào / ra trong tháng; giá trị tồn cuối = số lượng × đơn giá.
 *   Tháng trước chưa tính mà có phát sinh từ trước → tính lần lượt các tháng còn thiếu.
 *   - KHOÁ MẶT HÀNG = item_id (PHASE-024 G2, R-ITEM-1): mọi dòng kho của một định danh — kể cả dòng mang mã cũ trước khi
 *     đổi mã — gom về MỘT dòng giá vốn (nhóm, định danh, tháng); inventory_costs.sku = mã hiện hành của định danh lúc tính,
 *     inventory_costs.item_id = định danh. Giá nhập từ Excel ghi theo mã → tra về định danh tại ngày cuối tháng. Dòng kho
 *     chưa có item_id (không còn sau 0066) vẫn khoá theo mã.
 *
 * Bước 2 — PHIẾU GIÁ VỐN (chốt 22/10/2026, thay cách ghi đè dòng chờ trên từng phiếu của 20/10): phiếu bán, hoàn,
 * chuyển kho, điều chỉnh, xuất điều chỉnh KHÔNG mang dòng giá vốn nữa. Tính giá vốn (tự tính hay nhập Excel) sinh mỗi
 * (chi nhánh, tháng) MỘT chứng từ "Giá vốn hàng xuất" — liệt kê TỪNG MÃ HÀNG (mỗi mã × cặp tài khoản một dòng, số tiền =
 * |SL| × đơn giá) — tính lại thì đảo bút toán cũ, ghi bút toán mới. Dòng chờ giá vốn còn sót trên phiếu đã định khoản
 * trước đây (ledger_lines.cost_fill) được đưa về 0 (overwriteCostPairs) để không tính trùng.
 * docKey cogs:<chi nhánh>:<YYYY-MM>, ngày cuối tháng (khoá cũ cogs:<internal|tax>:… huỷ); luôn cả tháng. Định khoản:
 *   bán            : Nợ TK giá vốn (hoặc CP khuyến mãi, TK chi phí của lý do) / Có TK kho
 *   khách trả      : Nợ TK kho / Có TK giá vốn
 *   chuyển đi      : Nợ TK hàng đang chuyển (1579; khác đơn vị hạch toán: 13681) / Có TK kho
 *   chuyển đến     : Nợ TK kho / Có TK hàng đang chuyển — theo đơn giá của nhóm GỬI để TK trung gian về 0
 *   điều chỉnh giảm: Nợ TK đối ứng của lý do (1381…) / Có TK kho;  điều chỉnh tăng: ngược lại
 * Tính lại: bút toán cũ được ghi số âm rồi ghi bút toán mới. Không cần xoá, ghi lại bút toán bán hàng.
 * Lần hàng xuất mà hệ thống nguồn đã gửi kèm giá vốn thì đã ghi sổ cùng chứng từ gốc, ở đây bỏ qua.
 */
import { COST_FORMULAS, OPENING_STOCK_COUNTER, fromCents, returnValueAtOpening, toCents, ULID_RE } from '@ketoan/contracts';
import { sql } from 'kysely';
import { db, type Db } from '@bizcity/platform/db/client';
import { env } from '@bizcity/platform/config/env';
import { Errors } from '@bizcity/platform/core/errors';
// [2026-11-22 11:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-040 — B10b (S040-23): bỏ mật khẩu viết sẵn trong mã (SC-SEC-5) — khuôn CK-3
import { checkConfigPassword } from '@bizcity/platform/core/security/tool-password';
import { writeAudit } from '@bizcity/platform/core/audit';
import type { AuthContext } from '@bizcity/platform/core/auth';
import { eventStore } from '../documents/event-store.js';
import { registerStockPostedHook } from '../documents/document.service.js';
import { partnerRepository } from '@ketoan/legacy/masterdata/partner.repository';
import { postingConfigRepository } from '../posting-config/posting-config.repository.js';
import { AccountResolver } from '../posting/account-resolver.js';
import { stripPairTags } from '../posting/pair-tags.js';
import { EntryBuilder } from '../posting/entry-builder.js';
import { sameTx, type ActionTx } from '@bizcity/platform/core/actions';
import { loaiKhoGiuHo } from './kho-giu-ho.js';
import { TRANSFER_COUNTER_JOIN as counterBranchJoin, TRANSFER_OTHER_CODE, TRANSFER_REF_DATE, TRANSFER_UNRESOLVED as UNRESOLVED } from './inventory.diagnostics.js';
// [2026-12-19 07:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — P0: cùng / khác đơn vị công nợ nội bộ theo chính sách (không còn suy từ nhóm giá vốn khi bật mapping)
import { classifyInternalPairs, receivingCounterAccount, type UnitDecision } from '../posting/internal-unit.js';

interface Period { year: number; month: number }
const label = (p: Period) => `${p.year}-${String(p.month).padStart(2, '0')}`;
const prevOf = (p: Period): Period => (p.month === 1 ? { year: p.year - 1, month: 12 } : { year: p.year, month: p.month - 1 });
const cmp = (a: Period, b: Period) => a.year * 12 + a.month - (b.year * 12 + b.month);
const firstDay = (p: Period) => `${label(p)}-01`;
const lastDay = (p: Period) => new Date(Date.UTC(p.year, p.month, 0)).toISOString().slice(0, 10);
export function parsePeriod(s: string): Period {
  const m = /^(\d{4})-(\d{2})$/.exec(s);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) throw Errors.validation('Kỳ dạng YYYY-MM');
  return { year: Number(m[1]), month: Number(m[2]) };
}

/** Khoá dòng giá vốn: (nhóm tính giá, khoá mặt hàng). Khoá mặt hàng = item_id; dòng chưa có item_id → mã ([2026-11-04 01:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-024 — G2). */
const key = (group: string, ikey: string) => `${group}|${ikey}`;
// [2026-11-17 12:00 AM Nguyễn Văn Thủy] HT — GIÁ VỐN TÁCH THEO LOẠI KHO (0155): loại kho bỏ chọn "tính chung" thì nhóm tính giá = đơn vị hạch toán + "~" + mã
// loại kho. Nhóm tính giá trong code là chuỗi "<đơn vị>" hoặc "<đơn vị>~<loại kho>"; lưu inventory_costs.cost_group + wh_type (đóng góp)
const baseGroup = (g: string | null) => (g ?? '').split('~')[0]!;
const typeOfGroup = (g: string) => g.split('~')[1] ?? '';
/** Loại kho của dòng kho m (alias cwt) khi loại đó tính riêng. */
const whJoin = (sep: string[]) => sql`LEFT JOIN warehouses cw ON cw.tenant_id = m.tenant_id AND cw.code = m.warehouse_code
      LEFT JOIN warehouse_types cwt ON cwt.tenant_id = m.tenant_id AND cwt.code = cw.type_code AND cwt.code = ANY(${sep}::text[])`;
/** Loại kho của dòng chuyển đối ứng (cùng phiếu, cùng dòng, chiều kia) khi loại đó tính riêng (alias ctw). */
const counterWhJoin = (sep: string[]) => sql`LEFT JOIN LATERAL (
        SELECT t2.code FROM inventory_movements m2
          JOIN warehouses w2 ON w2.tenant_id = m2.tenant_id AND w2.code = m2.warehouse_code
          JOIN warehouse_types t2 ON t2.tenant_id = m2.tenant_id AND t2.code = w2.type_code AND t2.code = ANY(${sep}::text[])
         WHERE m.kind IN ('transfer_in', 'transfer_out') AND m2.tenant_id = m.tenant_id AND m2.event_id = m.event_id AND m2.line_no = m.line_no
           AND m2.kind = CASE m.kind WHEN 'transfer_in' THEN 'transfer_out' ELSE 'transfer_in' END LIMIT 1) ctw ON true`;
// [2026-12-19 04:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W3c: chi nhánh bên kia (alias cb) tra theo counter_branch_id → mã / external_ref → đầu kia cùng transferGroup (inventory.diagnostics)
const GRP = sql`(COALESCE(b.accounting_unit_id, 0)::text || COALESCE('~' || cwt.code, ''))`;
const CGRP = sql`(COALESCE(cb.accounting_unit_id, 0)::text || COALESCE('~' || ctw.code, ''))`;
/** Nhóm tính giá của một dòng inventory_costs (không bí danh). */
const STORED_GRP = sql`(cost_group::text || CASE WHEN wh_type <> '' THEN '~' || wh_type ELSE '' END)`;

const isItemId = (k: string) => ULID_RE.test(k);
/** Mã hiện hành của các định danh (mã sku đang mở; mặt hàng đã xoá → mã gần nhất). */
async function codesNow(trx: Db, tenantId: string, keys: Iterable<string>): Promise<Map<string, string>> {
  const ids = [...new Set([...keys].filter(isItemId))];
  if (!ids.length) return new Map();
  const r = await sql<{ item_id: string; code: string }>`
    SELECT DISTINCT ON (item_id) item_id, code FROM item_codes
     WHERE tenant_id = ${tenantId} AND kind = 'sku' AND item_id = ANY(${ids}::text[])
     ORDER BY item_id, (valid_to IS NULL) DESC, valid_from DESC`.execute(trx);
  return new Map(r.rows.map((x) => [x.item_id, x.code]));
}
/** Mã (Excel, API) → khoá mặt hàng tại một ngày: định danh nếu mã có trong danh mục, không thì chính mã đó. */
async function keysOfSkus(trx: Db, tenantId: string, skus: string[], day: string): Promise<Map<string, string>> {
  if (!skus.length) return new Map();
  const r = await sql<{ sku: string; item_id: string | null }>`
    SELECT s AS sku, bizcity_item_at(${tenantId}, s, ${day}::date) AS item_id FROM unnest(${skus}::text[]) s`.execute(trx);
  return new Map(r.rows.map((x) => [x.sku, x.item_id ?? x.sku]));
}
const round4 = (v: number) => Math.round(v * 10000) / 10000;

interface CostRow {
  group: string;
  /** Khoá mặt hàng: item_id (hoặc mã khi dòng kho chưa có item_id). */
  ikey: string;
  /** Mã hiện hành để hiển thị / ghi inventory_costs.sku. */
  sku: string;
  openingQty: number;
  openingValue: number;
  inQty: number;
  inValue: number;
  unitCost: number;
  outQty: number;
  closingQty: number;
  /** Phần tồn quà KM người tiêu dùng (giá 0): đầu kỳ, nhập, xuất tặng. */
  giftOpening: number;
  giftIn: number;
  giftOut: number;
  /** [2026-11-17 12:00 AM Nguyễn Văn Thủy] HT — dòng chảy trong kỳ theo loại (0152) (đóng góp) */
  d: FlowDetail;
  /** ĐGBQ đầu kỳ nhập từ Excel. */
  importUnit?: number;
}
// [2026-11-17 12:00 AM Nguyễn Văn Thủy] HT — CÔNG THỨC GIÁ VỐN TUỲ CHỌN (0153): mỗi lần tính chọn một bộ lựa chọn (đóng góp)
export interface CostFormula {
  /** Giá nhập: net = chưa VAT, đã trừ CK; before_discount = chưa VAT, chưa trừ CK; with_vat = gồm VAT, đã trừ CK. */
  price: 'net' | 'before_discount' | 'with_vat';
  /** Cộng chi phí mua hàng phân bổ. */
  costAlloc: boolean;
  /** Trừ thưởng / chiết khấu nhãn hàng phân bổ. */
  rebateAlloc: boolean;
  /** Hàng trả NCC: theo giá trị phiếu / định giá theo tồn đầu. Không theo lý do (lý do chỉ là nhãn). Mặc định theo sổ của bản cài (BOOK_MODE). */
  purchaseReturn: 'doc' | 'opening';
  /** Nhận từ chi nhánh khác: theo phiếu (không có giá thì giá vốn bên gửi) / luôn giá vốn bên gửi. */
  transferIn: 'doc' | 'sender';
  /** Nhập điều chỉnh tính vào giá. */
  adjustIn: boolean;
}
const DEFAULT_FORMULA: Omit<CostFormula, 'purchaseReturn'> = { price: 'net', costAlloc: true, rebateAlloc: true, transferIn: 'doc', adjustIn: true };
/** Lựa chọn của công thức; thiếu "hàng trả NCC" (hoặc kiểu cũ theo lý do) thì theo sổ của bản cài: nội bộ = theo phiếu, thuế = theo tồn đầu. */
export const formulaOf = (o: unknown): CostFormula => {
  const f = { ...DEFAULT_FORMULA, ...((o && typeof o === 'object' ? o : {}) as Partial<CostFormula>) };
  const pr = f.purchaseReturn as string;
  return { ...f, purchaseReturn: pr === 'opening' || pr === 'doc' ? pr : COST_FORMULAS[env.BOOK_MODE].purchaseReturn };
};

interface FlowDetail {
  purchaseQty: number; purchaseValue: number; returnQty: number; returnValue: number; adjInQty: number; adjInValue: number;
  tInQty: number; tInValue: number; tOutQty: number; saleQty: number; saleReturnQty: number; adjOutQty: number;
  /** Chi phí mua hàng phân bổ vào mã (tăng giá vốn) / thưởng, chiết khấu nhãn hàng phân bổ (giảm giá vốn, số dương). */
  costAlloc: number; rebateAlloc: number;
  /** Chênh lệch hàng trả NCC = giá trị trên phiếu trả − giá trị trừ khỏi công thức (dương: phiếu trả lớn hơn). */
  returnDiff: number;
}
const emptyDetail = (): FlowDetail => ({ purchaseQty: 0, purchaseValue: 0, returnQty: 0, returnValue: 0, adjInQty: 0, adjInValue: 0, tInQty: 0, tInValue: 0, tOutQty: 0, saleQty: 0, saleReturnQty: 0, adjOutQty: 0, costAlloc: 0, rebateAlloc: 0, returnDiff: 0 });

/** Tổng hợp hàng vào / ra trong tháng theo (nhóm, mặt hàng, loại, nhóm bên kia). */
async function monthFlows(trx: Db, tenantId: string, p: Period, sep: string[] = []) {
  const res = await sql<{ grp: string; ikey: string; sku: string; kind: string; reason: string | null; priced: boolean; excl: boolean; cgrp: string | null; qty: string; amount: string; valued_qty: string; unvalued_qty: string; alloc: string; tax: string; disc: string }>`
    SELECT ${GRP} AS grp, COALESCE(m.item_id, m.sku) AS ikey, MAX(m.sku) AS sku, m.kind, m.reason_code AS reason, m.priced_at_sale AS priced, m.exclude_cost AS excl,
           CASE WHEN cb.id IS NULL THEN NULL ELSE ${CGRP} END AS cgrp,
           SUM(m.qty) AS qty,
           COALESCE(SUM(m.amount), 0) AS amount,
           SUM(CASE WHEN m.amount IS NULL THEN 0 ELSE m.qty END) AS valued_qty,
           SUM(CASE WHEN m.amount IS NULL THEN m.qty ELSE 0 END) AS unvalued_qty,
           COALESCE(SUM(CASE WHEN m.qty = 0 THEN m.amount ELSE 0 END), 0) AS alloc,
           COALESCE(SUM(CASE WHEN m.qty = 0 THEN 0 ELSE m.tax_amount END), 0) AS tax,
           COALESCE(SUM(CASE WHEN m.qty = 0 THEN 0 ELSE m.discount_amount END), 0) AS disc
      FROM inventory_movements m
      JOIN branches b ON b.id = m.branch_id
      ${counterBranchJoin}
      ${whJoin(sep)}
      ${counterWhJoin(sep)}
     WHERE m.tenant_id = ${tenantId}
       AND m.doc_date BETWEEN ${firstDay(p)}::date AND ${lastDay(p)}::date
     GROUP BY 1, 2, 4, 5, 6, 7, 8`.execute(trx);
  return res.rows.map((r) => ({ group: r.grp, ikey: r.ikey, sku: r.sku, kind: r.kind, reason: r.reason, pricedAtSale: r.priced, excludeCost: r.excl, counterGroup: r.cgrp, qty: Number(r.qty), amount: Number(r.amount), valuedQty: Number(r.valued_qty), unvaluedQty: Number(r.unvalued_qty), alloc: Number(r.alloc), tax: Number(r.tax), disc: Number(r.disc) }));
}

/** Giá trị hàng trả nhà cung cấp đưa vào công thức đơn giá, định giá theo tồn đầu. */
export const returnValue = returnValueAtOpening;

/**
 * [2026-11-17 12:00 AM Nguyễn Văn Thủy] HT — Hàng trả NCC theo phiếu, có trần (sổ nội bộ): SL trả = SL tồn đầu + SL nhập → lấy hết giá trị đang có;
 * khác: tiền trên phiếu ≤ giá trị đang có → tiền trên phiếu, lớn hơn → giá trị đang có. Không có hàng nào để so → tiền trên phiếu (đóng góp)
 */
export function returnValueCapped(qty: number, amount: number, r: { openingQty: number; openingValue: number; inQty: number; inValue: number }): number {
  const availQ = (r.openingQty > 0 ? r.openingQty : 0) + r.inQty;
  const availV = (r.openingQty > 0 ? r.openingValue : 0) + r.inValue;
  if (availQ <= 0 || availV <= 0) return amount;
  if (Math.abs(qty - availQ) < 1e-6) return Math.round(availV);
  return amount <= availV ? amount : Math.round(availV);
}

/** Đơn giá đã nhập từ Excel của một tháng (theo khoá mặt hàng). */
async function importedUnits(trx: Db, tenantId: string, p: Period): Promise<Map<string, number>> {
  const res = await sql<{ k: string; unit_cost: string }>`
    SELECT DISTINCT ON (COALESCE(item_id, sku)) COALESCE(item_id, sku) AS k, COALESCE((detail->>'importUnit')::numeric, unit_cost) AS unit_cost FROM inventory_costs
     WHERE tenant_id = ${tenantId} AND year = ${p.year} AND month = ${p.month} AND cost_source = 'import'
     ORDER BY COALESCE(item_id, sku), cost_group`.execute(trx);
  return new Map(res.rows.map((r) => [r.k, Number(r.unit_cost)]));
}

/**
 * Tính đơn giá một tháng và ghi inventory_costs. Trả về đơn giá theo (nhóm, mặt hàng).
 * `imports`: đơn giá nhập từ Excel theo KHOÁ mặt hàng (đã tra từ mã; thay toàn bộ giá đã nhập của tháng); bỏ trống thì giữ giá đã nhập trước đó.
 */
/** Kết quả tính một tháng: đơn giá theo (nhóm, mã) + SL hàng tặng khách lấy từ phần quà giá 0 theo (chứng từ, mã). */
/** Một dòng chênh lệch hàng trả NCC của một chi nhánh (dương: phiếu trả lớn hơn giá trị trừ khỏi công thức). */
interface ReturnDiffLine { sku: string; amount: number }

interface MonthResult {
  rows: Map<string, CostRow>;
  giftCovered: Map<string, number>;
  // [2026-11-10 11:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-032 — B3 (S032-17, R-INV-4): khách trả hàng của lần bán tháng trước nhập lại theo đơn giá tháng bán gốc; không có gốc theo bình quân tồn đầu kỳ trả (Q032-5 tạm)
  /** Đơn giá hoàn của phiếu khách trả không cùng tháng bán gốc, theo (chứng từ trả, khoá mặt hàng). Cùng tháng thì không có — dùng đơn giá tháng. */
  returnUnits: Map<string, number>;
  /** [2026-11-17] Chênh lệch hàng trả NCC theo (nhóm, mặt hàng): giá trị phiếu trả − giá trị trừ khỏi công thức. */
  returnDiffs: Map<string, number>;
}

async function computeMonth(trx: Db, tenantId: string, p: Period, imports?: Map<string, number>, formula: CostFormula = formulaOf({}), sep: string[] = []): Promise<MonthResult> {
  const imported = imports ?? (await importedUnits(trx, tenantId, p));
  const prev = prevOf(p);
  const prevRows = await trx.selectFrom('inventory_costs').selectAll()
    .where('tenant_id', '=', tenantId).where('year', '=', prev.year).where('month', '=', prev.month).execute();
  const lastUnits = await sql<{ cost_group: string; k: string; unit_cost: string }>`
    SELECT DISTINCT ON (cost_group, wh_type, COALESCE(item_id, sku)) ${STORED_GRP} AS cost_group, COALESCE(item_id, sku) AS k, unit_cost FROM inventory_costs
     WHERE tenant_id = ${tenantId} AND unit_cost > 0 AND (year * 12 + month) < ${p.year * 12 + p.month}
     ORDER BY cost_group, wh_type, COALESCE(item_id, sku), year DESC, month DESC`.execute(trx);
  const fallback = new Map(lastUnits.rows.map((r) => [key(r.cost_group, r.k), Number(r.unit_cost)]));

  const rows = new Map<string, CostRow>();
  const row = (group: string, ikey: string, sku = ikey) => {
    let r = rows.get(key(group, ikey));
    if (!r) {
      r = { group, ikey, sku, openingQty: 0, openingValue: 0, inQty: 0, inValue: 0, unitCost: 0, outQty: 0, closingQty: 0, giftOpening: 0, giftIn: 0, giftOut: 0, d: emptyDetail() };
      rows.set(key(group, ikey), r);
    }
    return r;
  };
  for (const pr of prevRows) {
    const r = row(String(pr.cost_group) + (pr.wh_type ? `~${pr.wh_type}` : ''), pr.item_id ?? pr.sku, pr.sku);
    // Tồn đầu tính đơn giá = tồn cuối tháng trước trừ phần quà giá 0 (quà mang sang riêng).
    r.giftOpening = Number(pr.gift_qty ?? 0);
    r.openingQty = Number(pr.closing_qty) - r.giftOpening;
    r.openingValue = Number(pr.closing_value);
  }
  // [2026-11-17 12:00 AM Nguyễn Văn Thủy] HT — nhập Excel = ĐGBQ ĐẦU KỲ: giá trị tồn đầu = SL tồn đầu × đơn giá nhập, rồi bình quân với chứng từ trong kỳ (đóng góp)
  for (const r of rows.values()) {
    const fixed = imported.get(r.ikey);
    if (fixed === undefined) continue;
    r.importUnit = round4(fixed);
    if (r.openingQty > 0) r.openingValue = Math.round(r.openingQty * fixed);
  }

  const flows = await monthFlows(trx, tenantId, p, sep);
  // Hàng nhận từ nhóm khác chưa có giá: định giá ở lượt 2 theo đơn giá nhóm gửi.
  const pendingExternal: { group: string; ikey: string; sku: string; counterGroup: string; qty: number }[] = [];
  // Hàng trả nhà cung cấp: định giá theo tồn đầu sau khi gom đủ (số dương).
  const returns = new Map<string, { qty: number; amount: number }>();
  // Giá trị một dòng mua / trả NCC theo công thức: phần hàng (bỏ phân bổ) + VAT / CK nếu chọn; phân bổ cộng / trừ theo công tắc.
  const goods = (f: { amount: number; alloc: number; tax: number; disc: number }) =>
    f.amount - f.alloc + (formula.price === 'with_vat' ? f.tax : 0) + (formula.price === 'before_discount' ? f.disc : 0);
  for (const f of flows) {
    const r = row(f.group, f.ikey, f.sku);
    r.closingQty += f.qty;
    const external = f.counterGroup !== null && f.counterGroup !== f.group;
    if (f.kind === 'sale' && f.pricedAtSale) {
      // Bán theo giá bán: trừ khỏi cả tử và mẫu của công thức đơn giá.
      r.inQty += f.qty;
      r.inValue += f.amount;
      r.d.saleQty += -f.qty;
      continue;
    }
    switch (f.kind) {
      case 'purchase':
        // Quà KM người tiêu dùng nhận kèm phiếu mua: vào tồn nhưng không vào đơn giá (không kéo giá vốn hàng bán xuống).
        if (f.excludeCost) { r.giftIn += f.qty; break; }
        r.inQty += f.qty;
        r.inValue += goods(f) + (formula.costAlloc ? f.alloc : 0);
        r.d.purchaseQty += f.qty;
        r.d.purchaseValue += goods(f);
        if (formula.costAlloc) r.d.costAlloc += f.alloc; // [2026-11-17 12:00 AM Nguyễn Văn Thủy] HT — chi phí mua hàng phân bổ (vận chuyển…) tách cột riêng (đóng góp)
        break;
      case 'purchase_return': {
        // [2026-11-17 12:00 AM Nguyễn Văn Thủy] HT — hàng trả NCC gom lại, định giá sau khi đủ tồn đầu + nhập trong kỳ (trần, chênh lệch) (đóng góp)
        const k = key(f.group, f.ikey);
        const cur = returns.get(k) ?? { qty: 0, amount: 0 };
        cur.qty += -f.qty;
        cur.amount += -goods(f);
        if (f.alloc) { r.inValue += formula.rebateAlloc ? f.alloc : 0; if (formula.rebateAlloc) r.d.rebateAlloc += -f.alloc; }
        returns.set(k, cur);
        break;
      }
      case 'adjust_in':
        if (!formula.adjustIn) break;
        r.inQty += f.valuedQty;
        r.inValue += f.amount;
        r.d.adjInQty += f.valuedQty;
        r.d.adjInValue += f.amount;
        break;
      case 'transfer_in':
        r.d.tInQty += f.qty;
        if (external && formula.transferIn === 'sender') {
          pendingExternal.push({ group: f.group, ikey: f.ikey, sku: f.sku, counterGroup: f.counterGroup!, qty: f.qty });
        } else if (external) {
          r.d.tInValue += f.amount;
          r.inQty += f.valuedQty;
          r.inValue += f.amount;
          if (f.unvaluedQty) pendingExternal.push({ group: f.group, ikey: f.ikey, sku: f.sku, counterGroup: f.counterGroup!, qty: f.unvaluedQty });
        }
        break;
      case 'transfer_out':
        r.d.tOutQty += -f.qty;
        if (external) r.outQty += -f.qty;
        break;
      default: // sale, sale_return, adjust_out
        r.outQty += -f.qty;
        if (f.kind === 'sale') r.d.saleQty += -f.qty;
        else if (f.kind === 'sale_return') r.d.saleReturnQty += f.qty;
        else r.d.adjOutQty += -f.qty;
    }
  }

  // Hàng trả NCC (số dương). Sổ thuế: định giá theo tồn đầu. Sổ nội bộ: thành tiền − thuế trên phiếu, không vượt giá trị đang có
  // (tồn đầu + nhập trong kỳ); trả hết số đang có thì lấy hết giá trị. Chênh lệch = tiền trên phiếu − giá trị trừ, ghi ở phiếu giá vốn.
  const returnDiffs = new Map<string, number>();
  for (const [k, ret] of returns) {
    const r = rows.get(k)!;
    if (!ret.qty && !ret.amount) continue;
    const rv = formula.purchaseReturn === 'opening' ? returnValue(ret.qty, ret.amount, r.openingQty, r.openingValue) : returnValueCapped(ret.qty, ret.amount, r);
    r.inQty -= ret.qty;
    r.inValue -= rv;
    r.d.returnQty += ret.qty;
    r.d.returnValue += rv;
    const diff = Math.round(ret.amount - rv);
    if (diff) { r.d.returnDiff += diff; returnDiffs.set(k, diff); }
  }

  // [2026-11-10 11:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-032 — B3 (S032-17, R-INV-4): khách trả hàng của lần bán tháng trước nhập lại theo đơn giá tháng bán gốc; không có gốc theo bình quân tồn đầu kỳ trả (Q032-5 tạm)
  const returnUnits = new Map<string, number>();
  const cur = p.year * 12 + p.month;
  const saleReturns = await sql<{ event_id: string; grp: string; ikey: string; qty: string; origin_ym: number | null }>`
    SELECT m.event_id::text, ${GRP} AS grp, COALESCE(m.item_id, m.sku) AS ikey, SUM(m.qty) AS qty,
           (EXTRACT(YEAR FROM o.doc_date) * 12 + EXTRACT(MONTH FROM o.doc_date))::int AS origin_ym
      FROM inventory_movements m
      JOIN branches b ON b.id = m.branch_id
      ${whJoin(sep)}
      JOIN accounting_events e ON e.id = m.event_id
      LEFT JOIN accounting_events o ON o.tenant_id = e.tenant_id AND o.doc_key = e.payload->>'originalDocKey' AND o.status = 'posted'
     WHERE m.tenant_id = ${tenantId} AND m.kind = 'sale_return' AND m.amount IS NULL
       AND m.doc_date BETWEEN ${firstDay(p)}::date AND ${lastDay(p)}::date
     GROUP BY m.event_id, 2, 3, 5 HAVING SUM(m.qty) > 0`.execute(trx);
  const others = saleReturns.rows.filter((x) => x.origin_ym === null || Number(x.origin_ym) < cur);
  const originYms = [...new Set(others.map((x) => x.origin_ym).filter((v): v is number => v !== null).map(Number))];
  const originUnits = new Map<string, number>();
  if (originYms.length) {
    const ou = await sql<{ cost_group: string; k: string; ym: number; unit_cost: string }>`
      SELECT ${STORED_GRP} AS cost_group, COALESCE(item_id, sku) AS k, (year * 12 + month) AS ym, unit_cost FROM inventory_costs
       WHERE tenant_id = ${tenantId} AND (year * 12 + month) = ANY(${originYms}::int[])`.execute(trx);
    for (const x of ou.rows) originUnits.set(`${key(x.cost_group, x.k)}|${Number(x.ym)}`, Number(x.unit_cost));
  }
  for (const x of others) {
    const r = rows.get(key(x.grp, x.ikey));
    if (!r) continue;
    const q = Number(x.qty);
    const atOrigin = x.origin_ym === null ? undefined : originUnits.get(`${key(x.grp, x.ikey)}|${Number(x.origin_ym)}`);
    // Không có gốc (hoặc gốc chưa có đơn giá): bình quân tồn đầu kỳ trả; không có tồn đầu thì đơn giá gần nhất trước đó.
    const atOpening = r.openingQty > 0 ? r.openingValue / r.openingQty : fallback.get(key(x.grp, x.ikey));
    const unit = atOrigin ?? atOpening;
    if (unit === undefined) continue; // không có giá nào để hoàn: như cũ (đơn giá tháng trả)
    r.outQty += q; // bỏ phần đã trừ vào lượng xuất ở trên: hàng trả khác tháng là một dòng nhập
    r.inQty += q;
    r.inValue += Math.round(q * unit);
    returnUnits.set(`${x.event_id}|${x.ikey}`, round4(unit));
  }

  // Mã hàng có trong bảng giá nhập mà tháng này không phát sinh: vẫn giữ một dòng (nhóm 0) để không mất giá đã nhập.
  const seen = new Set([...rows.values()].map((r) => r.ikey));
  for (const k of imported.keys()) if (!seen.has(k)) row('0', k);
  // ĐGBQ cuối kỳ = (tồn đầu $ + nhập trong kỳ $) / (SL tương ứng). Không có SL: lấy ĐGBQ đầu kỳ nhập Excel, rồi đơn giá gần nhất.
  const unitOf = (r: CostRow) => {
    const fixed = imported.get(r.ikey);
    const oq = r.openingQty > 0 ? r.openingQty : 0;
    const ov = r.openingQty > 0 ? r.openingValue : 0;
    const q = oq + r.inQty;
    return q > 0 ? round4((ov + r.inValue) / q) : fixed !== undefined ? round4(fixed) : fallback.get(key(r.group, r.ikey)) ?? 0;
  };
  for (const r of rows.values()) r.unitCost = unitOf(r);
  if (pendingExternal.length) {
    for (const x of pendingExternal) {
      const sender = rows.get(key(x.counterGroup, x.ikey));
      const unit = sender?.unitCost ?? fallback.get(key(x.counterGroup, x.ikey)) ?? 0;
      const r = row(x.group, x.ikey, x.sku);
      r.inQty += x.qty;
      r.inValue += Math.round(x.qty * unit);
      r.d.tInValue += Math.round(x.qty * unit);
    }
    for (const r of rows.values()) r.unitCost = unitOf(r);
  }
  // Hàng tặng khách xuất ra: lấy từ phần quà giá 0 trước (theo ngày chứng từ), hết phần quà mới lấy hàng thường.
  const giftCovered = new Map<string, number>();
  const giftSales = await sql<{ event_id: string; grp: string; ikey: string; qty: string }>`
    SELECT m.event_id::text, ${GRP} AS grp, COALESCE(m.item_id, m.sku) AS ikey, SUM(m.qty) AS qty
      FROM inventory_movements m JOIN branches b ON b.id = m.branch_id ${whJoin(sep)}
     WHERE m.tenant_id = ${tenantId} AND m.kind = 'sale' AND m.is_gift
       AND m.doc_date BETWEEN ${firstDay(p)}::date AND ${lastDay(p)}::date
     GROUP BY m.event_id, 2, 3, m.doc_date HAVING SUM(m.qty) < 0
     ORDER BY m.doc_date, m.event_id`.execute(trx);
  for (const g of giftSales.rows) {
    const r = rows.get(key(g.grp, g.ikey));
    if (!r) continue;
    const avail = r.giftOpening + r.giftIn - r.giftOut;
    const take = Math.min(avail, -Number(g.qty));
    if (take <= 0) continue;
    r.giftOut += take;
    r.outQty -= take; // phần lấy từ quà không phải hàng thường xuất
    giftCovered.set(`${g.event_id}|${g.ikey}`, (giftCovered.get(`${g.event_id}|${g.ikey}`) ?? 0) + take);
  }
  for (const r of rows.values()) r.closingQty += r.openingQty + r.giftOpening;

  // Mã trên dòng giá vốn = mã hiện hành của định danh (mã cũ của tháng trước / trước khi đổi mã không còn xuất hiện).
  const now = await codesNow(trx, tenantId, [...rows.values()].map((r) => r.ikey));
  for (const r of rows.values()) r.sku = now.get(r.ikey) ?? r.sku;
  // Giá nhập lần cuối (đến hết kỳ) theo (nhóm, mặt hàng).
  const lastBuy = await sql<{ grp: string; ikey: string; u: string }>`
    SELECT DISTINCT ON (1, 2) ${GRP} AS grp, COALESCE(m.item_id, m.sku) AS ikey, (m.amount / m.qty) AS u
      FROM inventory_movements m JOIN branches b ON b.id = m.branch_id ${whJoin(sep)}
     WHERE m.tenant_id = ${tenantId} AND m.kind = 'purchase' AND m.amount IS NOT NULL AND m.qty > 0 AND NOT m.exclude_cost AND m.doc_date <= ${lastDay(p)}::date
     ORDER BY 1, 2, m.doc_date DESC, m.id DESC`.execute(trx);
  const lastUnit = new Map(lastBuy.rows.map((x) => [key(x.grp, x.ikey), round4(Number(x.u))]));
  await trx.deleteFrom('inventory_costs').where('tenant_id', '=', tenantId).where('year', '=', p.year).where('month', '=', p.month).execute();
  const values = [...rows.values()]
    .filter((r) => r.openingQty || r.inQty || r.outQty || r.closingQty || r.giftOpening || r.giftIn || imported.has(r.ikey))
    .map((r) => ({
      cost_source: imported.has(r.ikey) ? 'import' : 'computed',
      tenant_id: tenantId,
      cost_group: baseGroup(r.group),
      wh_type: typeOfGroup(r.group),
      year: p.year,
      month: p.month,
      sku: r.sku,
      item_id: isItemId(r.ikey) ? r.ikey : null,
      opening_qty: r.openingQty,
      opening_value: Math.round(r.openingValue),
      in_qty: r.inQty,
      in_value: Math.round(r.inValue),
      unit_cost: r.unitCost,
      out_qty: r.outQty,
      closing_qty: r.closingQty,
      // Phần quà giá 0 nằm trong tồn cuối nhưng không có giá trị.
      gift_qty: round4(Math.max(0, r.giftOpening + r.giftIn - r.giftOut)),
      closing_value: r.closingQty - (r.giftOpening + r.giftIn - r.giftOut) > 0 ? Math.round((r.closingQty - (r.giftOpening + r.giftIn - r.giftOut)) * r.unitCost) : 0,
      detail: JSON.stringify({
        ...r.d,
        openingUnit: r.openingQty > 0 ? round4(r.openingValue / r.openingQty) : r.importUnit ?? 0,
        ...(r.importUnit !== undefined ? { importUnit: r.importUnit } : {}),
        periodUnit: r.inQty > 0 ? round4(r.inValue / r.inQty) : 0,
        lastPurchaseUnit: lastUnit.get(key(r.group, r.ikey)) ?? 0,
      }),
    }));
  for (let i = 0; i < values.length; i += 1000) await trx.insertInto('inventory_costs').values(values.slice(i, i + 1000)).execute();
  return { rows, giftCovered, returnUnits, returnDiffs };
}

/** Các tháng còn thiếu (chưa tính) trước tháng p, kể từ tháng có phát sinh sớm nhất. */
async function missingMonthsBefore(trx: Db, tenantId: string, p: Period): Promise<Period[]> {
  const first = await sql<{ d: string | null }>`
    SELECT MIN(doc_date)::text AS d FROM inventory_movements WHERE tenant_id = ${tenantId}`.execute(trx);
  if (!first.rows[0]?.d) return [];
  const earliest = parsePeriod(first.rows[0].d.slice(0, 7));
  const out: Period[] = [];
  for (let m = prevOf(p); cmp(m, earliest) >= 0; m = prevOf(m)) {
    const has = await trx.selectFrom('inventory_costs').select('id').where('tenant_id', '=', tenantId).where('year', '=', m.year).where('month', '=', m.month).limit(1).executeTakeFirst();
    if (has) break;
    out.unshift(m);
  }
  return out;
}

interface CogsMovement {
  eventId: string;
  branchId: string;
  branchCode: string;
  branchName: string;
  group: string;
  kind: string;
  sku: string;
  /** Khoá mặt hàng (item_id; hoặc mã khi dòng kho chưa có item_id). */
  ikey: string;
  reasonCode: string | null;
  isGift: boolean;
  counterBranchId: string | null;
  counterCode: string | null;
  counterName: string | null;
  counterGroup: string | null;
  qty: number;
  /** Kho của dòng xuất nhập (TK kho theo loại kho). */
  warehouseCode: string;
  /** Mục đích xuất của phiếu điều chỉnh kho (purposeCode trên chứng từ). */
  purposeCode: string | null;
  /** TK đối ứng kế toán chọn trên phiếu kho (extra.counterAccount, ưu tiên hơn TK của mục đích) (0220). */
  counterAccount?: string | null;
  // [2026-12-19 04:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W3c
  /** Dòng chuyển chưa xác định chi nhánh bên kia (D048-9): không định khoản, báo ở unresolvedTransfers. */
  unresolved?: boolean;
  /** Mã chi nhánh bên kia ghi trong sự việc (phiếu một đầu), có khi không có trong danh mục. */
  otherCode?: string | null;
  // [2026-12-19 07:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — P0
  /** Ngày quyết định đơn vị công nợ của dòng chuyển: ngày đầu xuất của nhóm transferGroup (lần nhận sau giữ cặp của lần xuất gốc). */
  refDate?: string | null;
  /** Quyết định cùng / khác đơn vị công nợ khi chính sách là mapping; không có = cách cũ theo nhóm giá vốn. */
  unitDecision?: UnitDecision;
  /** NT-BH-133: TK giá vốn chọn trên dòng phiếu bán (extra.lineAccounts[lineKey].cogs — quà của chương trình hạch toán thủ công). */
  lineCogs?: string | null;
}

async function unvaluedMovements(trx: Db, tenantId: string, p: Period | null, sep: string[] = [], eventId?: string): Promise<CogsMovement[]> {
  const res = await sql<{ event_id: string; branch_id: string; code: string; name: string; grp: string; kind: string; sku: string; ikey: string; reason_code: string | null; is_gift: boolean; counter_branch_id: string | null; ccode: string | null; cname: string | null; cgrp: string | null; qty: string; wh: string; purpose: string | null; cacc: string | null; unresolved: boolean; other: string | null; ref_date: string | null; lcogs: string | null }>`
    SELECT m.event_id::text, m.branch_id, b.code, b.name, ${GRP} AS grp, m.kind, m.sku, COALESCE(m.item_id, m.sku) AS ikey, m.reason_code, m.is_gift, COALESCE(m.warehouse_code, '') AS wh,
           cb.id AS counter_branch_id, cb.code AS ccode, cb.name AS cname,
           CASE WHEN cb.id IS NULL THEN NULL ELSE ${CGRP} END AS cgrp,
           SUM(m.qty) AS qty, NULLIF(ev.payload->>'purposeCode', '') AS purpose, NULLIF(ev.payload->'extra'->>'counterAccount', '') AS cacc,
           ${UNRESOLVED} AS unresolved,
           CASE WHEN m.kind IN ('transfer_out', 'transfer_in') THEN ${TRANSFER_OTHER_CODE} END AS other,
           CASE WHEN m.kind IN ('transfer_out', 'transfer_in') THEN to_char(${TRANSFER_REF_DATE}, 'YYYY-MM-DD') END AS ref_date,
           -- NT-BH-133: TK giá vốn chọn trên dòng (theo khoá dòng; dòng tách "<khoá>~2" / "<khoá>-2" dùng của dòng gốc)
           NULLIF(COALESCE(ev.payload->'extra'->'lineAccounts'->(ev.payload->'lines'->(m.line_no - 1)->>'lineKey'),
                           ev.payload->'extra'->'lineAccounts'->regexp_replace(ev.payload->'lines'->(m.line_no - 1)->>'lineKey', '[~-][0-9]+$', ''))->>'cogs', '') AS lcogs
      FROM inventory_movements m
      JOIN branches b ON b.id = m.branch_id
      ${counterBranchJoin}
      LEFT JOIN accounting_events ev ON ev.id = m.event_id
      ${whJoin(sep)}
      ${counterWhJoin(sep)}
     WHERE m.tenant_id = ${tenantId} AND m.amount IS NULL
       AND m.kind IN ('sale', 'sale_return', 'transfer_out', 'transfer_in', 'adjust_out', 'adjust_in')
       AND ${p ? sql`m.doc_date BETWEEN ${firstDay(p)}::date AND ${lastDay(p)}::date` : sql`TRUE`} ${eventId ? sql`AND m.event_id = ${eventId}::bigint` : sql``}
     GROUP BY m.event_id, m.branch_id, b.code, b.name, 5, m.kind, m.sku, 8, m.reason_code, m.is_gift, 11, cb.id, cb.code, cb.name, 15, 17, 18, 19, 20, 21, 22
     HAVING SUM(m.qty) <> 0`.execute(trx);
  return res.rows.map((r) => ({ eventId: r.event_id, branchId: r.branch_id, branchCode: r.code, branchName: r.name, group: r.grp, kind: r.kind, sku: r.sku, ikey: r.ikey, reasonCode: r.reason_code, isGift: r.is_gift, counterBranchId: r.counter_branch_id, counterCode: r.ccode, counterName: r.cname, counterGroup: r.cgrp, qty: Number(r.qty), warehouseCode: r.wh, purposeCode: r.purpose, counterAccount: r.cacc, unresolved: r.unresolved, otherCode: r.other, refDate: r.ref_date, lineCogs: r.lcogs }));
}

export interface CostingResult {
  /** [2026-11-17] Lần tính giá vốn đã lưu (mỗi chi nhánh một lần). */
  runIds?: string[];
  period: string;
  monthsComputed: string[];
  items: number;
  /** status/docNo/total: phiếu GV tháng (phần còn lại); filled/filledTotal: số cặp dòng chờ giá vốn đã ghi đè, tổng tiền sau ghi đè. */
  branches: { branchCode: string; status: 'posted' | 'empty'; docNo?: string; total: number; filled: number; filledTotal: number }[];
  total: number;
  /** Tháng có dùng giá nhập từ Excel: số mã đã nhập; mã có xuất trong tháng mà không có trong tệp (đang tính bình quân). */
  imported: { count: number; missing: string[]; missingCount: number } | null;
  /** [2026-12-14] NT-DM-024: kết quả ghi lại bảng giá tự động sau khi tính (lỗi thì error, lượt tính giá vốn vẫn giữ); không có = chưa đăng ký. */
  autoPrice?: { saved: number; removed: number } | { error: string };
  // [2026-12-19 04:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W3c
  /** Dòng chuyển chưa xác định chi nhánh bên kia (D048-9 = c): lượng đã vào kho, giá trị CHƯA định khoản; khoá kỳ bị chặn tới khi khai ánh xạ. */
  unresolvedTransfers: { eventId: string; branchCode: string; kind: string; otherCode: string | null; sku: string; qty: number }[];
  // [2026-12-19 07:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — P0
  /** Dòng chuyển mà chính sách đơn vị công nợ (mapping) chưa phân loại được: giá trị CHƯA định khoản, khoá kỳ bị chặn (INTERNAL_UNIT_UNRESOLVED). */
  unresolvedUnits?: { eventId: string; branchCode: string; counterCode: string | null; kind: string; reason: string; date: string; sku: string; qty: number }[];
}

// [2026-12-14 12:00 PM Võ Hoàng] NGHIEM-THU — NT-DM-024: tính giá vốn kỳ mới xong thì ghi lại bảng giá tự động (giá = giá vốn × (1 + % lãi) × thuế).
// Bảng giá ở danh mục (apps/api) nên Kernel chỉ giữ một chỗ đăng ký (cùng khuôn registerItemsActivatedHook). Chạy trong giao dịch tính giá vốn,
// sau điểm lưu (SAVEPOINT): lỗi chỉ huỷ phần bảng giá, lượt tính giá vốn vẫn ghi (đóng góp)
export type AfterCostingHook = (trx: ActionTx, auth: AuthContext) => Promise<{ saved: number; removed: number }>;
let afterCosting: AfterCostingHook | undefined;
export function registerAfterCostingHook(fn: AfterCostingHook | undefined): void { afterCosting = fn; }
async function chayAfterCosting(trx: ActionTx, auth: AuthContext): Promise<CostingResult['autoPrice']> {
  if (!afterCosting) return undefined;
  await sql`SAVEPOINT gia_tu_dong_sau_gia_von`.execute(trx);
  try {
    const r = await afterCosting(trx, auth);
    await sql`RELEASE SAVEPOINT gia_tu_dong_sau_gia_von`.execute(trx);
    return { saved: r.saved, removed: r.removed };
  } catch (e) {
    await sql`ROLLBACK TO SAVEPOINT gia_tu_dong_sau_gia_von`.execute(trx);
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

/** Một dòng bảng giá vốn nhập từ Excel. */
export interface CostImportRow { sku: string; unitCost: number; name?: string }

/**
 * [2026-11-17 12:00 AM Nguyễn Văn Thủy] HT — Kiểm tra tệp giá vốn bình quân đầu kỳ (không ghi): từng dòng — mã có trong danh mục, giá là số ≥ 0;
 * mã lặp nhiều dòng thì dòng sau báo lặp (lấy dòng đầu); mã đã có giá nhập của tháng → "Cập nhật", chưa có → "Thêm mới" (đóng góp)
 */
export async function checkCostImport(auth: AuthContext, period: string, rows: { row: number; sku?: string; name?: string; unitCost?: string | number | null }[]) {
  const p = parsePeriod(period);
  const skus = [...new Set(rows.map((r) => String(r.sku ?? '').trim()).filter(Boolean))];
  const known = new Set(skus.length ? (await sql<{ sku: string }>`SELECT sku FROM products WHERE tenant_id = ${auth.tenantId} AND sku = ANY(${skus}::text[])`.execute(db)).rows.map((r) => r.sku) : []);
  const had = new Set((await sql<{ sku: string }>`SELECT DISTINCT sku FROM inventory_costs WHERE tenant_id = ${auth.tenantId} AND year = ${p.year} AND month = ${p.month} AND cost_source = 'import'`.execute(db)).rows.map((r) => r.sku));
  const seen = new Set<string>();
  const out = rows.map((r) => {
    const sku = String(r.sku ?? '').trim();
    const raw = r.unitCost;
    const n = typeof raw === 'number' ? raw : raw === null || raw === undefined || String(raw).trim() === '' ? NaN : Number(String(raw).replace(/\s/g, ''));
    const errors: string[] = [];
    if (!sku) errors.push('Thiếu mã hàng');
    else if (!known.has(sku)) errors.push(`Mã ${sku} không có trong danh mục mặt hàng`);
    if (!Number.isFinite(n)) errors.push('Giá vốn không phải số');
    else if (n < 0) errors.push('Giá vốn âm');
    if (sku && seen.has(sku)) errors.push('Mã lặp — lấy dòng đầu');
    if (sku) seen.add(sku);
    return { row: r.row, sku, action: (errors.length ? 'error' : had.has(sku) ? 'update' : 'create') as 'create' | 'update' | 'error', errors, values: { sku, name: r.name ?? '', unitCost: Number.isFinite(n) ? String(n) : String(raw ?? '') } };
  });
  return { created: out.filter((x) => x.action === 'create').length, updated: out.filter((x) => x.action === 'update').length, failed: out.filter((x) => x.action === 'error').length, rows: out };
}

export const costingService = {
  /**
   * Tính giá vốn một tháng và ghi sổ giá vốn hàng xuất.
   * `imported`: bảng giá vốn tháng nhập từ Excel (thay toàn bộ giá đã nhập của tháng; mã trùng lấy giá khác 0 xuất hiện nhiều nhất).
   * `clearImport`: bỏ giá đã nhập, quay về tính bình quân cho mọi mã.
   */
  async run(auth: AuthContext, input: { period: string; imported?: CostImportRow[]; clearImport?: boolean; from?: string; to?: string; costCenter?: string; scope?: { kind: 'node' | 'shop'; code: string }; separateTypes?: string[] }): Promise<CostingResult> {
    return db.transaction().execute((trx) => costingService.runIn(trx, auth, input));
  },

  // [2026-11-03 10:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 6 (action theo lô): đơn giá + ghi sổ giá vốn mọi chi nhánh trong một giao dịch (trước: 2+ giao dịch nối nhau — lỗi ở một chi nhánh
  // để lại đơn giá và các chi nhánh trước đã ghi)
  async runIn(trx: ActionTx, auth: AuthContext, input: { period: string; imported?: CostImportRow[]; clearImport?: boolean; from?: string; to?: string; costCenter?: string; scope?: { kind: 'node' | 'shop'; code: string }; separateTypes?: string[] }): Promise<CostingResult> {
    const p = parsePeriod(input.period);
    // [2026-11-17 12:00 AM Nguyễn Văn Thủy] HT — phạm vi chọn trên cây cơ cấu (nút bất kỳ hoặc một shop): đặt làm điểm tính giá vốn rồi tính (0151) (đóng góp)
    // Công thức: không chọn khi tính — lấy công thức đang áp dụng cho tháng (apply_from lớn nhất <= tháng); chưa có thì mặc định trong mã.
    const fr = (await sql<{ code: string; name: string; options: unknown }>`
      SELECT code, name, options FROM costing_formulas WHERE tenant_id = ${auth.tenantId}
         AND apply_from <> '' AND apply_from <= ${input.period} ORDER BY apply_from DESC LIMIT 1`.execute(trx)).rows[0];
    const formula = formulaOf(fr?.options);
    const formulaInfo = { code: fr?.code ?? 'MD', name: fr?.name ?? 'Mặc định (giá Net)', formula };
    // [2026-11-17 12:00 AM Nguyễn Văn Thủy] HT — loại kho tính giá vốn riêng (bỏ chọn ở ô Loại kho tính chung) (đóng góp)
    // [2026-11-20 12:00 AM kiennt] NT-KHO-004 — loại kho không thuộc sở hữu (giữ hộ) luôn tính riêng: tồn giữ hộ (giá trị 0) không kéo đơn giá kho của đơn vị (đóng góp)
    const sepChon = [...new Set((input.separateTypes ?? []).map((x) => x.trim().toUpperCase()).filter(Boolean))].sort();
    const sep = [...new Set([...sepChon, ...(await loaiKhoGiuHo(trx, auth.tenantId)).map((x) => x.toUpperCase())])].sort();
    if (input.scope) {
      const r = await sql<{ code: string | null }>`SELECT bizcity_set_cost_scope(${auth.tenantId}, ${input.scope.kind}, ${input.scope.code}) AS code`.execute(trx);
      const code = r.rows[0]?.code;
      if (!code) throw Errors.validation(`Không đặt được phạm vi tính giá vốn ${input.scope.code}`);
      input = { ...input, costCenter: code };
    }
    // Khoảng ngày chứng từ được cập nhật giá vốn: trong tháng đang tính (giá vốn là giá của tháng), mặc định cả tháng.
    const from = input.from ?? firstDay(p);
    const to = input.to ?? lastDay(p);
    if (from < firstDay(p) || to > lastDay(p) || from > to) throw Errors.validation(`Khoảng ngày cập nhật phải nằm trong tháng ${label(p)} (từ ${firstDay(p)} đến ${lastDay(p)})`);
    let imports: Map<string, number> | undefined;
    if (input.clearImport) imports = new Map();
    else if (input.imported?.length) {
      // Một mã lặp nhiều dòng (tệp xuất từ thẻ kho: mỗi lần nhập / xuất một dòng): lấy giá khác 0 xuất hiện NHIỀU NHẤT
      // (bằng nhau thì giá gặp sau); mã chỉ có giá 0 thì giá 0.
      const votes = new Map<string, Map<number, number>>();
      for (const r of input.imported) {
        const sku = r.sku.trim();
        if (!sku || !Number.isFinite(r.unitCost) || r.unitCost < 0) continue;
        const v = votes.get(sku) ?? new Map<number, number>();
        const k = round4(r.unitCost) || -1; // -1: giá 0
        const n = (v.get(k) ?? 0) + 1;
        v.delete(k); // đưa xuống cuối: bằng số lần thì giá gặp sau thắng
        v.set(k, n);
        votes.set(sku, v);
      }
      imports = new Map();
      for (const [sku, v] of votes) {
        let best = 0;
        let bestN = 0;
        for (const [unit, n] of v) if (unit > 0 && n >= bestN) { best = unit; bestN = n; }
        imports.set(sku, best);
      }
      if (!imports.size) throw Errors.validation('Tệp không có dòng nào có Mã hàng và Giá vốn hợp lệ');
      // Mã trong tệp → định danh tại ngày cuối tháng (mã cũ của mặt hàng đã đổi mã vẫn nhận ra).
      const ks = await keysOfSkus(db, auth.tenantId, [...imports.keys()], lastDay(p));
      imports = new Map([...imports].map(([sku, unit]) => [ks.get(sku) ?? sku, unit]));
    }
    // Bước 1: đơn giá (một giao dịch, gồm các tháng trước còn thiếu).
    const { units, giftCovered, returnUnits, returnDiffs, months, items, imported } = await sameTx(trx, async (trx) => {
      const months = [...(await missingMonthsBefore(trx, auth.tenantId, p)), p];
      let rows = new Map<string, CostRow>();
      let giftCovered = new Map<string, number>();
      let returnUnits = new Map<string, number>();
      let returnDiffs = new Map<string, number>();
      for (const m of months) ({ rows, giftCovered, returnUnits, returnDiffs } = await computeMonth(trx, auth.tenantId, m, m === p ? imports : undefined, formula, sep));
      const fixed = imports ?? (await importedUnits(trx, auth.tenantId, p));
      let imported: CostingResult['imported'] = null;
      if (fixed.size) {
        const missing = [...new Set([...rows.values()].filter((r) => r.outQty > 0 && !fixed.has(r.ikey)).map((r) => r.sku))].sort();
        imported = { count: fixed.size, missing: missing.slice(0, 50), missingCount: missing.length };
      }
      if (imports) await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: input.clearImport ? 'costing.import.clear' : 'costing.import', objectType: 'period', objectId: label(p), after: { skus: imports.size } });
      return { units: new Map([...rows].map(([k, r]) => [k, r.unitCost])), giftCovered, returnUnits, returnDiffs, months: months.map(label), items: rows.size, imported };
    });

    // Bước 2: ghi sổ giá vốn từng chi nhánh, mỗi chi nhánh một giao dịch.
    const all = await unvaluedMovements(trx, auth.tenantId, p, sep);
    // [2026-12-19 04:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W3c: dòng chuyển chưa xác định bên kia không vào phiếu giá vốn (D048-9 = c), trả về để người dùng khai ánh xạ.
    // [2026-12-19 07:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — P0: chính sách mapping → quyết định cùng / khác đơn vị công nợ theo ánh xạ tại ngày đầu xuất; chưa phân loại được thì bỏ khỏi phiếu.
    const transfers = all.filter((m) => !m.unresolved && m.counterBranchId && m.refDate);
    const decisions = await classifyInternalPairs(trx, auth.tenantId, transfers.map((m, i) => ({ key: String(i), fromBranchId: m.branchId, toBranchId: m.counterBranchId, date: m.refDate! })));
    transfers.forEach((m, i) => { const d = decisions.get(String(i)); if (d?.policy === 'mapping') m.unitDecision = d; });
    const unresolvedUnits = all.filter((m) => m.unitDecision?.state === 'unresolved')
      .map((m) => ({ eventId: m.eventId, branchCode: m.branchCode, counterCode: m.counterCode, kind: m.kind, reason: m.unitDecision!.reason, date: m.unitDecision!.date, sku: m.sku, qty: m.qty }));
    const movements = all.filter((m) => !m.unresolved && m.unitDecision?.state !== 'unresolved');
    const unresolvedTransfers = all.filter((m) => m.unresolved)
      .map((m) => ({ eventId: m.eventId, branchCode: m.branchCode, kind: m.kind, otherCode: m.otherCode ?? null, sku: m.sku, qty: m.qty }));
    const byBranch = new Map<string, CogsMovement[]>();
    for (const m of movements) byBranch.set(m.branchId, [...(byBranch.get(m.branchId) ?? []), m]);
    // Chi nhánh đã có chứng từ giá vốn tháng này mà nay không còn gì để ghi: vẫn chạy để đảo bút toán cũ.
    // Mẫu khớp cả khoá mới (cogs:<chi nhánh>:<kỳ>) lẫn khoá cũ (cogs:<internal|tax>:<chi nhánh>:<kỳ>).
    const prior = await trx.selectFrom('accounting_events as d').innerJoin('branches as b', 'b.id', 'd.branch_id')
      .select(['d.branch_id', 'b.code', 'b.name']).where('d.tenant_id', '=', auth.tenantId).where('d.doc_type', '=', 'cogs')
      .where('d.doc_key', 'like', `cogs:%:${label(p)}`).where('d.status', '=', 'posted').execute();
    for (const r of prior) if (!byBranch.has(r.branch_id)) byBranch.set(r.branch_id, []);
    // Chi nhánh có dòng chờ giá vốn đã có số tiền mà nay không còn hàng cần định giá: vẫn chạy để đưa về 0.
    const slotBranches = await sql<{ branch_id: string; code: string; name: string }>`
      SELECT DISTINCT l.branch_id::text, b.code, b.name FROM ledger_lines l JOIN branches b ON b.id = l.branch_id
       WHERE l.tenant_id = ${auth.tenantId} AND l.cost_fill IS NOT NULL AND (l.debit <> 0 OR l.credit <> 0)
         AND l.posting_date BETWEEN ${firstDay(p)}::date AND ${lastDay(p)}::date`.execute(trx);
    for (const r of slotBranches.rows) if (!byBranch.has(r.branch_id)) byBranch.set(r.branch_id, []);
    const branchInfo = new Map([...prior, ...slotBranches.rows].map((r) => [r.branch_id, { code: r.code, name: r.name }]));
    for (const m of movements) branchInfo.set(m.branchId, { code: m.branchCode, name: m.branchName });
    // Chênh lệch hàng trả NCC: chia cho các chi nhánh có phiếu trả của mã đó theo tiền trên phiếu (chi nhánh cuối nhận phần lẻ).
    const diffsByBranch = new Map<string, ReturnDiffLine[]>();
    if (returnDiffs.size) {
      const rr = await sql<{ branch_id: string; code: string; name: string; grp: string; ikey: string; sku: string; amount: string }>`
        SELECT m.branch_id::text, b.code, b.name, ${GRP} AS grp, COALESCE(m.item_id, m.sku) AS ikey, MAX(m.sku) AS sku, SUM(-m.amount) AS amount
          FROM inventory_movements m JOIN branches b ON b.id = m.branch_id ${whJoin(sep)}
         WHERE m.tenant_id = ${auth.tenantId} AND m.kind = 'purchase_return' AND m.qty <> 0
           AND m.doc_date BETWEEN ${firstDay(p)}::date AND ${lastDay(p)}::date
         GROUP BY 1, 2, 3, 4, 5 ORDER BY 4, 5, 1`.execute(trx);
      const byKey = new Map<string, typeof rr.rows>();
      for (const x of rr.rows) byKey.set(key(x.grp, x.ikey), [...(byKey.get(key(x.grp, x.ikey)) ?? []), x]);
      for (const [k, diff] of returnDiffs) {
        const list = byKey.get(k) ?? [];
        const sum = list.reduce((s, x) => s + Number(x.amount), 0);
        let left = diff;
        list.forEach((x, i) => {
          const part = i === list.length - 1 ? left : sum ? Math.round((diff * Number(x.amount)) / sum) : 0;
          left -= part;
          if (!part) return;
          branchInfo.set(x.branch_id, { code: x.code, name: x.name });
          if (!byBranch.has(x.branch_id)) byBranch.set(x.branch_id, []);
          diffsByBranch.set(x.branch_id, [...(diffsByBranch.get(x.branch_id) ?? []), { sku: x.sku, amount: part }]);
        });
      }
    }

    // [2026-11-17 12:00 AM Nguyễn Văn Thủy] HT — chọn chi nhánh trên Cơ cấu tổ chức: đơn giá vẫn tính chung một lượt (chuyển hàng giữa chi nhánh khớp giá),
    // chỉ ra phiếu giá vốn cho shop thuộc chi nhánh đã chọn (đóng góp)
    if (input.costCenter) {
      const keep = new Set((await sql<{ id: string }>`SELECT b.id::text FROM branches b JOIN accounting_units u ON u.id = b.accounting_unit_id
        WHERE b.tenant_id = ${auth.tenantId} AND u.code = ${input.costCenter}`.execute(trx)).rows.map((r) => r.id));
      if (!keep.size) throw Errors.validation(`Chi nhánh ${input.costCenter} chưa có shop nào trên Cơ cấu tổ chức`);
      for (const id of [...byBranch.keys()]) if (!keep.has(String(id))) byBranch.delete(id);
    }
    const branches: CostingResult['branches'] = [];
    const trace: CogsTrace[] = [];
    for (const [branchId, list] of byBranch) {
      const info = branchInfo.get(branchId)!;
      branches.push(await sameTx(trx, (trx) => postBranch(trx, auth, { period: p, from, to, branchId, branchCode: info.code, units, giftCovered, returnUnits, movements: list, returnDiffs: diffsByBranch.get(branchId) ?? [], trace })));
    }
    branches.sort((a, b) => a.branchCode.localeCompare(b.branchCode));
    const runIds = await recordRuns(trx, auth, { p, from, to, costCenter: input.costCenter, branches, imported: imported?.count ?? 0, formula: formulaInfo, separateTypes: sepChon, trace }); // lịch sử ghi đúng lựa chọn của người dùng; loại kho giữ hộ luôn tính riêng ngầm (NT-KHO-004)
    const autoPrice = await chayAfterCosting(trx, auth);
    return { runIds, period: label(p), monthsComputed: months, items, branches, total: fromCents(branches.reduce((s, b) => s + toCents(b.total) + toCents(b.filledTotal), 0)), imported, ...(autoPrice ? { autoPrice } : {}), unresolvedTransfers, ...(unresolvedUnits.length ? { unresolvedUnits } : {}) };
  },

  /** Bảng đơn giá vốn của một tháng. */
  async list(auth: AuthContext, q: { period: string; search?: string }) {
    const p = parsePeriod(q.period);
    const rows = await sql<{ cost_group: string; unit_code: string | null; unit_name: string | null; sku: string; item_id: string | null; name: string | null; opening_qty: string; opening_value: string; in_qty: string; in_value: string; unit_cost: string; out_qty: string; closing_qty: string; closing_value: string; gift_qty: string; cost_source: string }>`
      SELECT c.cost_group::text, u.code AS unit_code, u.name AS unit_name, c.sku, c.item_id,
             (SELECT m.name FROM inventory_movements m WHERE m.tenant_id = c.tenant_id AND m.name <> ''
               AND ((c.item_id IS NOT NULL AND m.item_id = c.item_id) OR (c.item_id IS NULL AND m.sku = c.sku)) ORDER BY m.doc_date DESC LIMIT 1) AS name,
             c.opening_qty, c.opening_value, c.in_qty, c.in_value, c.unit_cost, c.out_qty, c.closing_qty, c.closing_value, c.gift_qty, c.cost_source, c.detail, c.wh_type
        FROM inventory_costs c
        LEFT JOIN accounting_units u ON u.id = c.cost_group
       WHERE c.tenant_id = ${auth.tenantId} AND c.year = ${p.year} AND c.month = ${p.month}
         ${q.search ? sql`AND c.sku ILIKE ${'%' + q.search + '%'}` : sql``}
       ORDER BY c.cost_group, c.sku, c.wh_type`.execute(db);
    return rows.rows.map((r) => ({
      costGroup: r.unit_code ?? '(chưa gán đơn vị)',
      costGroupName: r.unit_name ?? '',
      sku: r.sku,
      itemId: r.item_id,
      name: r.name ?? '',
      openingQty: Number(r.opening_qty),
      openingValue: Number(r.opening_value),
      inQty: Number(r.in_qty),
      inValue: Number(r.in_value),
      unitCost: Number(r.unit_cost),
      outQty: Number(r.out_qty),
      closingQty: Number(r.closing_qty),
      closingValue: Number(r.closing_value),
      /** Tồn quà KM người tiêu dùng (giá 0) nằm trong tồn cuối. */
      giftQty: Number(r.gift_qty),
      costSource: r.cost_source as 'computed' | 'import',
      /** Loại kho tính giá riêng; rỗng = tính chung. */
      whType: (r as unknown as { wh_type?: string }).wh_type ?? '',
      detail: (r as unknown as { detail?: Record<string, number> }).detail ?? {},
    }));
  },
};

// [2026-11-17 12:00 AM Nguyễn Văn Thủy] HT — lưu LẦN TÍNH GIÁ VỐN theo chi nhánh (0150): mốc cơ cấu (id + uid của nút), kỳ, khoảng ngày, tổng, phiếu,
// bảng đơn giá các mã của chi nhánh tại lần tính (đóng góp)
async function recordRuns(trx: Db, auth: AuthContext, a: { p: Period; from: string; to: string; costCenter?: string; branches: CostingResult['branches']; imported: number; formula: { code: string; name: string; formula: CostFormula }; separateTypes: string[]; trace?: CogsTrace[] }): Promise<string[]> {
  // Điểm tính giá vốn = đơn vị (branches) gắn với đơn vị hạch toán (0174).
  const centers = (await sql<{ id: string; code: string; name: string; org_uid: string | null }>`
    SELECT u.id::text, u.code, u.name, sb.uid AS org_uid FROM accounting_units u LEFT JOIN branches sb ON sb.id = u.branch_id
     WHERE u.tenant_id = ${auth.tenantId}
       AND ${a.costCenter ? sql`u.code = ${a.costCenter}` : sql`EXISTS (SELECT 1 FROM inventory_costs c WHERE c.tenant_id = u.tenant_id AND c.cost_group = u.id AND c.year = ${a.p.year} AND c.month = ${a.p.month})`}`.execute(trx)).rows;
  const shop = new Map((await sql<{ code: string; unit: string | null }>`SELECT b.code, b.accounting_unit_id::text AS unit FROM branches b WHERE b.tenant_id = ${auth.tenantId}`.execute(trx)).rows.map((r) => [r.code, r.unit]));
  // Shop chưa gắn cơ cấu / đơn vị hạch toán (nhóm 0): vẫn ghi một lần tính để lịch sử không trống.
  if (!a.costCenter && (await sql`SELECT 1 FROM inventory_costs WHERE tenant_id = ${auth.tenantId} AND cost_group = 0 AND year = ${a.p.year} AND month = ${a.p.month} LIMIT 1`.execute(trx)).rows.length) {
    centers.push({ id: '0', code: '', name: 'Chưa gắn cơ cấu', org_uid: '' });
  }
  const ids: string[] = [];
  for (const ct of centers) {
    const mine = a.branches.filter((b) => (shop.get(b.branchCode) ?? '0') === ct.id);
    const total = fromCents(mine.reduce((s, b) => s + toCents(b.total) + toCents(b.filledTotal), 0));
    const items = Number((await sql<{ n: string }>`SELECT COUNT(*) AS n FROM inventory_costs WHERE tenant_id = ${auth.tenantId} AND cost_group = ${ct.id} AND year = ${a.p.year} AND month = ${a.p.month}`.execute(trx)).rows[0]!.n);
    const vouchers = mine.filter((b) => b.docNo).map((b) => ({ branchCode: b.branchCode, docNo: b.docNo, total: b.total + b.filledTotal }));
    const run = await sql<{ id: string }>`
      INSERT INTO costing_runs (tenant_id, org_uid, center_code, center_name, year, month, date_from, date_to, items, total, imported, vouchers, run_by, formula_code, formula_name, formula, separate_types)
      VALUES (${auth.tenantId}, ${ct.org_uid ?? ''}, ${ct.code}, ${ct.name}, ${a.p.year}, ${a.p.month}, ${a.from}::date, ${a.to}::date,
              ${items}, ${total}, ${a.imported}, ${JSON.stringify(vouchers)}::jsonb, ${auth.actorName || auth.actor}, ${a.formula.code}, ${a.formula.name}, ${JSON.stringify(a.formula.formula)}::jsonb, ${a.separateTypes}::text[]) RETURNING id::text`.execute(trx);
    const runId = run.rows[0]!.id;
    await sql`INSERT INTO costing_run_lines (tenant_id, run_id, sku, item_id, opening_qty, opening_value, in_qty, in_value, unit_cost, out_qty, closing_qty, closing_value, gift_qty, cost_source, detail, wh_type)
      SELECT tenant_id, ${runId}::bigint, sku, item_id, opening_qty, opening_value, in_qty, in_value, unit_cost, out_qty, closing_qty, closing_value, COALESCE(gift_qty, 0), cost_source, detail, wh_type
        FROM inventory_costs WHERE tenant_id = ${auth.tenantId} AND cost_group = ${ct.id} AND year = ${a.p.year} AND month = ${a.p.month}`.execute(trx);
    // [2026-12-21 10:00 AM Nguyễn Văn Thủy] HT — vết phiếu đã ghi / ghi đè giá vốn ở lần tính này (lần tính cuối của phiếu = lần lớn nhất) (đóng góp)
    const codes = new Set(mine.map((b) => b.branchCode));
    const tr = (a.trace ?? []).filter((t) => codes.has(t.branchCode));
    for (let i = 0; i < tr.length; i += 2000) {
      const part = tr.slice(i, i + 2000);
      await sql`INSERT INTO cogs_fill_trace (tenant_id, run_id, branch_id, event_id, entry_id, mode, amount_before, amount_after, actor)
        SELECT ${auth.tenantId}::bigint, ${runId}::bigint, x.b::bigint, x.e::bigint, x.n::bigint, x.m, x.f::numeric, x.t::numeric, ${auth.actorName || auth.actor}
          FROM unnest(${part.map((t) => t.branchId)}::text[], ${part.map((t) => t.eventId)}::text[], ${part.map((t) => t.entryId)}::text[], ${part.map((t) => t.mode)}::text[],
                      ${part.map((t) => String(t.before))}::text[], ${part.map((t) => String(t.after))}::text[]) AS x(b, e, n, m, f, t)`.execute(trx);
    }
    ids.push(runId);
  }
  return ids;
}

export const costingFormulas = {
  async list(auth: AuthContext) {
    const rows = await sql<{ code: string; name: string; options: unknown; apply_from: string; note: string; updated_by: string; updated_at: Date }>`
      SELECT code, name, options, apply_from, note, updated_by, updated_at FROM costing_formulas WHERE tenant_id = ${auth.tenantId}
       ORDER BY apply_from DESC, code`.execute(db);
    return rows.rows.map((r) => ({ code: r.code, name: r.name, options: formulaOf(r.options), applyFrom: r.apply_from, note: r.note, updatedBy: r.updated_by, updatedAt: new Date(r.updated_at).toISOString() }));
  },
  /**
   * [2026-11-17 12:00 AM Nguyễn Văn Thủy] HT — Đổi công thức giá vốn: công thức mới áp dụng TỪ một tháng trở đi (tháng trước giữ công thức cũ).
   * Cần mật khẩu; không áp vào tháng đã khoá sổ (có khoá ở tháng đó hoặc sau). Cùng tháng áp dụng thì thay công thức cũ của tháng đó (đóng góp)
   */
  async saveIn(trx: Db, auth: AuthContext, i: { name: string; options: Partial<CostFormula>; applyFrom: string; password: string; note?: string }) {
    await checkConfigPassword(trx, auth.tenantId, i.password, 'đổi công thức giá vốn', 'costingPassword', ['COSTING_FORMULA_PASSWORD', 'RESTORE_DEFAULT_PASSWORD', 'CATALOG_WIPE_PASSWORD']);
    const y = Number(i.applyFrom.slice(0, 4)), m = Number(i.applyFrom.slice(5, 7));
    const locked = (await sql<{ y: number; m: number }>`
      SELECT p.year AS y, p.month AS m FROM period_locks l JOIN fiscal_periods p ON p.id = l.period_id
       WHERE l.tenant_id = ${auth.tenantId} AND (p.year * 12 + p.month) >= ${y * 12 + m} ORDER BY p.year DESC, p.month DESC LIMIT 1`.execute(trx)).rows[0];
    if (locked) throw Errors.validation(`Tháng ${String(locked.m).padStart(2, '0')}/${locked.y} đã khoá sổ — chỉ áp dụng công thức mới từ tháng sau tháng khoá sổ cuối cùng`);
    const options = formulaOf(i.options);
    const code = `CT${i.applyFrom.replace('-', '')}`;
    await sql`UPDATE costing_formulas SET apply_from = '' WHERE tenant_id = ${auth.tenantId} AND apply_from = ${i.applyFrom} AND code <> ${code}`.execute(trx);
    await sql`INSERT INTO costing_formulas (tenant_id, code, name, options, apply_from, note, updated_by)
      VALUES (${auth.tenantId}, ${code}, ${i.name}, ${JSON.stringify(options)}::jsonb, ${i.applyFrom}, ${i.note ?? ''}, ${auth.actorName || auth.actor})
      ON CONFLICT (tenant_id, code) DO UPDATE SET name = EXCLUDED.name, options = EXCLUDED.options, apply_from = EXCLUDED.apply_from, note = EXCLUDED.note, updated_by = EXCLUDED.updated_by, updated_at = now()`.execute(trx);
    return { code, applyFrom: i.applyFrom, options };
  },
};

export const costingRuns = {
  /** Các lần tính giá vốn của một chi nhánh (hoặc mọi chi nhánh), lọc theo ngày tính. */
  async list(auth: AuthContext, q: { costCenter?: string; from?: string; to?: string }) {
    const rows = await sql<{ id: string; org_uid: string; center_code: string; center_name: string; year: number; month: number; date_from: string; date_to: string; items: number; total: string; imported: number; vouchers: unknown; run_by: string; run_at: Date; formula_code: string; formula_name: string; formula: unknown; separate_types: string[] }>`
      SELECT id::text, org_uid, center_code, center_name, year, month, date_from::text, date_to::text, items, total, imported, vouchers, run_by, run_at, formula_code, formula_name, formula, separate_types FROM costing_runs
       WHERE tenant_id = ${auth.tenantId} ${q.costCenter ? sql`AND center_code = ${q.costCenter}` : sql``}
         ${q.from ? sql`AND run_at >= ${q.from}::date` : sql``} ${q.to ? sql`AND run_at < ${q.to}::date + 1` : sql``}
       ORDER BY run_at DESC LIMIT 500`.execute(db);
    return rows.rows.map((r) => ({ id: r.id, orgUid: r.org_uid, centerCode: r.center_code, centerName: r.center_name, period: `${r.year}-${String(r.month).padStart(2, '0')}`,
      from: r.date_from, to: r.date_to, items: r.items, total: Number(r.total), imported: r.imported, vouchers: r.vouchers, runBy: r.run_by, runAt: new Date(r.run_at).toISOString(), formulaCode: r.formula_code, formulaName: r.formula_name, formula: formulaOf(r.formula), separateTypes: r.separate_types ?? [] }));
  },
  // [2026-12-21 10:00 AM Nguyễn Văn Thủy] HT — ACC49 bấm một mã hàng: mọi chứng từ có mã đó trong kỳ và phạm vi của lần tính, kèm giá vốn đang ghi trên phiếu
  // (bút toán giá vốn của phiếu, dòng cost_fill) và lần tính cuối đã ghi / ghi đè phiếu đó (cogs_fill_trace) (đóng góp)
  /** Chứng từ của một mã hàng trong kỳ, phạm vi của lần tính. */
  async documents(auth: AuthContext, id: string, sku: string) {
    const run = (await sql<{ center_code: string; year: number; month: number }>`SELECT center_code, year, month FROM costing_runs WHERE tenant_id = ${auth.tenantId} AND id = ${id}::bigint`.execute(db)).rows[0];
    if (!run) throw Errors.notFound('Lần tính giá vốn');
    const p: Period = { year: run.year, month: run.month };
    const rows = await sql<{ event_id: string; doc_type: string; doc_no: string; doc_date: string; status: string; branch_code: string; branch_name: string; kind: string; qty: string; amount: string | null; cogs: string | null; cogs_entry: string | null; last_run: string | null; last_mode: string | null; last_at: Date | null }>`
      WITH scope AS (
        SELECT b.id FROM branches b LEFT JOIN accounting_units u ON u.id = b.accounting_unit_id
         WHERE b.tenant_id = ${auth.tenantId} AND ${run.center_code ? sql`u.code = ${run.center_code}` : sql`b.accounting_unit_id IS NULL`}
      ), mv AS (
        SELECT m.event_id, m.branch_id, m.kind, SUM(m.qty) AS qty, SUM(m.amount) AS amount
          FROM inventory_movements m
         WHERE m.tenant_id = ${auth.tenantId} AND m.branch_id IN (SELECT id FROM scope)
           AND (m.sku = ${sku} OR m.item_id = bizcity_item_at(${auth.tenantId}, ${sku}, ${lastDay(p)}::date))
           AND m.doc_date BETWEEN ${firstDay(p)}::date AND ${lastDay(p)}::date
         GROUP BY 1, 2, 3
      )
      SELECT mv.event_id::text, ev.doc_type, ev.doc_no, ev.doc_date::text, ev.status, b.code AS branch_code, b.name AS branch_name, mv.kind, mv.qty, mv.amount,
             c.cogs, c.entry_id AS cogs_entry, t.run_id::text AS last_run, t.mode AS last_mode, t.created_at AS last_at
        FROM mv JOIN accounting_events ev ON ev.id = mv.event_id JOIN branches b ON b.id = mv.branch_id
        LEFT JOIN LATERAL (
          SELECT SUM(l.debit) AS cogs, MAX(e.id)::text AS entry_id FROM ledger_entries e JOIN ledger_lines l ON l.entry_id = e.id
           WHERE e.tenant_id = ${auth.tenantId} AND e.event_id = mv.event_id AND e.branch_id = mv.branch_id AND e.doc_type = 'cogs'
             AND e.status = 'posted' AND NOT e.is_reversal AND l.cost_fill = 'debit' AND (l.product_sku = ${sku} OR l.item_id = bizcity_item_at(${auth.tenantId}, ${sku}, ${lastDay(p)}::date))
        ) c ON true
        LEFT JOIN LATERAL (
          SELECT x.run_id, x.mode, x.created_at FROM cogs_fill_trace x
           WHERE x.tenant_id = ${auth.tenantId} AND x.event_id = mv.event_id AND x.branch_id = mv.branch_id ORDER BY x.run_id DESC, x.id DESC LIMIT 1
        ) t ON true
       ORDER BY ev.doc_date, ev.doc_no, b.code`.execute(db);
    return rows.rows.map((r) => ({
      eventId: r.event_id, docType: r.doc_type, docNo: r.doc_no, docDate: r.doc_date, status: r.status, branchCode: r.branch_code, branchName: r.branch_name,
      kind: r.kind, qty: Number(r.qty), amount: r.amount === null ? null : Number(r.amount), cogs: r.cogs === null ? null : Number(r.cogs),
      lastRunId: r.last_run, lastMode: r.last_mode, lastAt: r.last_at ? new Date(r.last_at).toISOString() : null,
    }));
  },
  /** Bảng đơn giá các mã hàng của một lần tính. */
  async lines(auth: AuthContext, id: string) {
    const rows = await sql<{ sku: string; item_id: string | null; name: string | null; opening_qty: string; opening_value: string; in_qty: string; in_value: string; unit_cost: string; out_qty: string; closing_qty: string; closing_value: string; gift_qty: string; cost_source: string; detail: Record<string, number>; wh_type: string }>`
      SELECT l.wh_type, l.sku, l.item_id, p.name, l.opening_qty, l.opening_value, l.in_qty, l.in_value, l.unit_cost, l.out_qty, l.closing_qty, l.closing_value, l.gift_qty, l.cost_source, l.detail
        FROM costing_run_lines l LEFT JOIN products p ON p.tenant_id = l.tenant_id AND p.sku = l.sku
       WHERE l.tenant_id = ${auth.tenantId} AND l.run_id = ${id}::bigint ORDER BY l.sku, l.wh_type`.execute(db);
    return rows.rows.map((r) => ({ sku: r.sku, itemId: r.item_id, name: r.name ?? '', openingQty: Number(r.opening_qty), openingValue: Number(r.opening_value), inQty: Number(r.in_qty), inValue: Number(r.in_value),
      unitCost: Number(r.unit_cost), outQty: Number(r.out_qty), closingQty: Number(r.closing_qty), closingValue: Number(r.closing_value), giftQty: Number(r.gift_qty), costSource: r.cost_source, detail: r.detail ?? {}, whType: r.wh_type }));
  },
};

// [2026-12-21 10:00 AM Nguyễn Văn Thủy] HT — giá vốn nằm trên từng phiếu (thay phiếu giá vốn tháng 22/10): mỗi phiếu có kho xuất / nhập chưa định giá
// có MỘT bút toán giá vốn gắn vào chính sự việc của phiếu (event_id = phiếu, doc_type 'cogs', các dòng cost_fill). Tính lại: cùng cấu trúc cặp
// (tài khoản, đối tượng, mã) thì GHI ĐÈ số tiền qua ledger_fill_cost_lines (0091), không đảo; khác cấu trúc thì đảo riêng bút toán đó rồi ghi mới.
// Phiếu lập điều chỉnh / huỷ: lõi đảo mọi bút toán còn hiệu lực của phiếu, gồm cả bút toán giá vốn. Mỗi lần tính ghi vết cogs_fill_trace (0263) (đóng góp)
/** Vết một phiếu trong một lần tính (ghi vào cogs_fill_trace sau khi có mã lần tính). */
export interface CogsTrace { branchId: string; branchCode: string; eventId: string; entryId: string; mode: 'fill' | 'post' | 'repost'; before: number; after: number }

type EventHead = { id: string; version: number; doc_no: string; doc_date: string; doc_type: string };

async function postBranch(
  trx: Db,
  auth: AuthContext,
  a: { period: Period; from: string; to: string; branchId: string; branchCode: string; units: Map<string, number>; giftCovered: Map<string, number>; returnUnits: Map<string, number>; movements: CogsMovement[]; returnDiffs: ReturnDiffLine[]; trace: CogsTrace[]; docsOnly?: boolean },
): Promise<CostingResult['branches'][number]> {
  const p = a.period;
  const docKey = `cogs:${a.branchCode}:${label(p)}`;
  // docsOnly: ghi sổ một phiếu (giá vốn ước tính) — không đụng phiếu tháng, dòng chờ cũ, không ghi audit lần tính.
  const existing = a.docsOnly ? undefined : await eventStore.lock(trx, auth.tenantId, docKey);
  const cfg = await postingConfigRepository.loadPostingConfig(trx, auth.tenantId, [...new Set([...a.movements.map((m) => m.sku), ...a.returnDiffs.map((d) => d.sku)])], { asOf: lastDay(p), actor: auth.actor });
  // Phiếu giá vốn tháng cũ (cách 22/10) hoặc phiếu chênh lệch lần trước: đảo; lần này ghi lại nếu còn chênh lệch trả NCC.
  const reversed = existing && existing.status !== 'cancelled' ? await eventStore.reverseActive(trx, auth, existing.id, cfg.accounts, 'Tính lại giá vốn') : 0;
  for (const legacyKey of a.docsOnly ? [] : ['internal', 'tax'].map((x) => `cogs:${x}:${a.branchCode}:${label(p)}`)) {
    const legacy = await eventStore.lock(trx, auth.tenantId, legacyKey);
    if (!legacy || legacy.status === 'cancelled') continue;
    const n = await eventStore.reverseActive(trx, auth, legacy.id, cfg.accounts, 'Tính lại giá vốn');
    await eventStore.cancel(trx, auth, legacy, { message: 'Thay bằng giá vốn trên từng phiếu', reversed: n });
  }

  // Dòng chờ giá vốn còn sót trên bút toán CHÍNH của phiếu (định khoản trước 22/10, có số tiền): đưa về 0 — giá vốn nay ở bút toán giá vốn riêng của phiếu.
  const slotRows = await sql<{ entry_id: string; pair_no: number }>`
    SELECT l.entry_id::text, l.pair_no
      FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id
     WHERE ${a.docsOnly ? sql`FALSE` : sql`TRUE`} AND l.tenant_id = ${auth.tenantId} AND l.branch_id = ${a.branchId} AND l.cost_fill = 'debit' AND l.debit <> 0 AND e.doc_type <> 'cogs'
       AND l.posting_date BETWEEN ${firstDay(p)}::date AND ${lastDay(p)}::date
       AND e.status = 'posted' AND NOT e.is_reversal`.execute(trx);

  const resolver = new AccountResolver(cfg);
  const partnerCache = new Map<string, string>();
  const branchPartner = async (code: string, name: string) => {
    if (!partnerCache.has(code)) partnerCache.set(code, await partnerRepository.upsert(trx, auth.tenantId, { code: `CN-${code}`, name: name || `Chi nhánh ${code}` }, 'internal'));
    return partnerCache.get(code)!;
  };
  const reasonFor = (code: string | null, fallbackKey: string) => (code && cfg.reasons.has(code) ? cfg.reasons.get(code)! : resolver.reason(undefined, fallbackKey));
  const own = await branchPartner(a.branchCode, '');

  const addMovement = async (b: EntryBuilder, m: CogsMovement) => {
    // Chuyển đến: định giá theo nhóm GỬI để tài khoản hàng đang chuyển của hai bên triệt tiêu nhau.
    const unitGroup = m.kind === 'transfer_in' && m.counterGroup !== null ? m.counterGroup : m.group;
    // Khách trả hàng khác tháng bán gốc: đơn giá hoàn đã tính ở computeMonth (PHASE-032 B3).
    const unit = (m.kind === 'sale_return' ? a.returnUnits.get(`${m.eventId}|${m.ikey}`) : undefined) ?? a.units.get(key(unitGroup, m.ikey)) ?? 0;
    // Hàng tặng khách lấy từ phần quà KM người tiêu dùng: giá vốn 0 cho phần đó.
    const fromGift = m.kind === 'sale' && m.isGift && m.qty < 0 ? Math.min(Math.abs(m.qty), a.giftCovered.get(`${m.eventId}|${m.ikey}`) ?? 0) : 0;
    // Số 0 vẫn giữ cặp (costKey): chưa có giá thì ghi 0, lần tính sau ghi đè.
    const amount = Math.round((Math.abs(m.qty) - fromGift) * unit);
    const productSku = m.sku;
    const group = resolver.groupForSku(m.sku);
    // [2026-11-13 12:00 AM Nguyễn Văn Thủy] HT — TK kho theo loại kho của kho xuất / nhập (ưu tiên hơn TK kho của quy tắc) (đóng góp)
    const wh = resolver.warehouseAccount(m.warehouseCode, a.branchCode);
    const inventory = wh ?? group.inventory_account;
    const out = m.qty < 0;
    const costKey = `cost:${m.kind}${m.isGift ? ':gift' : ''}`;
    const lockInv = (debitIsInventory: boolean) => (wh ? (debitIsInventory ? { whDebit: true } : { whCredit: true }) : {});
    switch (m.kind) {
      case 'sale':
      case 'sale_return': {
        const reason = reasonFor(m.reasonCode, m.kind);
        // NT-BH-133: quà của chương trình hạch toán thủ công → TK giá vốn chọn trên dòng.
        const cogs = m.lineCogs ? resolver.chosenAccount(m.lineCogs, 'TK giá vốn quà của chương trình khuyến mại') : resolver.cogsAccount(reason, group, m.isGift);
        const tags = { biz: m.kind, reason: m.reasonCode, gift: m.isGift, ...lockInv(!out) };
        if (out) b.add({ tags, costKey, part: 'cogs', productSku, debitAccount: cogs, creditAccount: inventory, amount, description: m.isGift ? 'Giá vốn hàng khuyến mãi' : 'Giá vốn hàng bán' });
        else b.add({ tags, costKey, part: 'cogs', productSku, debitAccount: inventory, creditAccount: cogs, amount, description: 'Nhập lại kho hàng khách trả' });
        break;
      }
      case 'transfer_out':
      case 'transfer_in': {
        // Cùng đơn vị hạch toán (khác loại kho tính riêng vẫn là cùng đơn vị): qua hàng đang chuyển.
        // [2026-12-19 07:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — P0: chính sách mapping thì theo quyết định đơn vị công nợ; cost_group (mặc định) giữ nguyên cách cũ theo nhóm giá vốn.
        const same = m.unitDecision ? m.unitDecision.state === 'same' : m.counterGroup === null || baseGroup(m.counterGroup) === baseGroup(m.group);
        const transit = same
          ? resolver.counterOr(undefined, 'goods_in_transit', 'tài khoản hàng đang chuyển giữa các chi nhánh')
          : resolver.counterOr(undefined, 'internal_receivable_goods', 'tài khoản phải thu nội bộ hàng', 'internal_receivable');
        const other = m.counterCode ? await branchPartner(m.counterCode, m.counterName ?? '') : own;
        const tags = { biz: 'transfer', reason: m.reasonCode, leg: m.kind === 'transfer_out' ? 'out' as const : 'in' as const, sameUnit: same, ...lockInv(m.kind === 'transfer_in') };
        if (m.kind === 'transfer_out') b.add({ tags, costKey, part: 'goods', productSku, debitAccount: transit, creditAccount: inventory, amount, debitPartnerId: other, description: 'Xuất chuyển kho (theo giá vốn)' });
        else b.add({ tags, costKey, part: 'goods', productSku, debitAccount: inventory, creditAccount: receivingCounterAccount(resolver, m.unitDecision, transit), amount, creditPartnerId: other, description: 'Nhập chuyển kho (theo giá vốn)' });
        break;
      }
      case 'adjust_out':
      case 'adjust_in': {
        const increase = m.kind === 'adjust_in';
        // [2026-11-15 12:00 AM Nguyễn Văn Thủy] HT — TK đối ứng theo Mục đích xuất của phiếu, không có thì thừa / thiếu chờ xử lý (đóng góp)
        // [2026-12-07 06:00 PM Nguyễn Văn Thủy] HT — TK đối ứng kế toán chọn trên phiếu thắng TK của mục đích (đóng góp)
        // [2026-12-30 06:22 PM Nguyễn Văn Thủy] TON-DAU — cân tồn đầu kỳ: đối ứng chính TK hàng tồn (giá trị đã có ở số dư đầu kỳ) (đóng góp)
        const counter = m.counterAccount === OPENING_STOCK_COUNTER ? inventory : m.counterAccount ? resolver.chosenAccount(m.counterAccount, 'TK đối ứng trên phiếu kho') : m.purposeCode ? resolver.purposeAccount(m.purposeCode, increase)
          : increase ? resolver.counterOr(undefined, 'stock_surplus', 'tài khoản hàng thừa chờ xử lý') : resolver.counterOr(undefined, 'stock_shortage', 'tài khoản hàng thiếu chờ xử lý');
        const tags = { biz: increase ? 'stock_increase' : 'stock_decrease', reason: m.reasonCode, ...lockInv(increase) };
        if (increase) b.add({ tags, costKey, part: 'goods', productSku, debitAccount: inventory, creditAccount: counter, amount, creditPartnerId: own, description: 'Điều chỉnh tăng kho (theo giá vốn)' });
        else b.add({ tags, costKey, part: 'goods', productSku, debitAccount: counter, creditAccount: inventory, amount, debitPartnerId: own, description: 'Điều chỉnh giảm kho (theo giá vốn)' });
        break;
      }
    }
  };
  // Đối tượng chỉ giữ ở phía tài khoản theo dõi đối tượng.
  const finish = (b: EntryBuilder) => {
    const lines = stripPairTags(b.toLines());
    for (const l of lines) {
      const acc = cfg.accounts.get(l.accountCode);
      if (!acc || !(acc.track_partner || acc.is_debt || acc.normal_side === 'both')) l.partnerId = null;
    }
    return lines;
  };

  // Từng phiếu: dựng các cặp giá vốn.
  const byEvent = new Map<string, CogsMovement[]>();
  // Kho giữ hộ (NT-KHO-004) chỉ theo dõi số lượng: không có dòng giá vốn trên phiếu.
  const giuHo = new Set((await loaiKhoGiuHo(trx, auth.tenantId)).map((x) => x.toUpperCase()));
  const laGiuHo = (g: string) => { const t = g.split('~')[1]; return t !== undefined && giuHo.has(t.toUpperCase()); };
  for (const m of a.movements) if (!laGiuHo(m.group)) byEvent.set(m.eventId, [...(byEvent.get(m.eventId) ?? []), m]);
  const planned: { eventId: string; lines: ReturnType<typeof finish> }[] = [];
  for (const [eventId, list] of byEvent) {
    const b = new EntryBuilder();
    for (const m of list) await addMovement(b, m);
    planned.push({ eventId, lines: finish(b) });
  }
  // Chênh lệch trả NCC (không gắn một phiếu): vẫn ở phiếu tháng của chi nhánh.
  const diff = new EntryBuilder();
  for (const d of a.returnDiffs) {
    const acc = resolver.counterOr(undefined, 'purchase_return_diff', 'tài khoản chênh lệch hàng trả nhà cung cấp');
    const inventory = resolver.groupForSku(d.sku).inventory_account;
    const tags = { biz: 'purchase_return_diff', reason: null };
    if (d.amount > 0) diff.add({ tags, part: 'goods', productSku: d.sku, debitAccount: inventory, creditAccount: acc, amount: d.amount, description: 'Chênh lệch hàng trả nhà cung cấp (giá trả lớn hơn giá trị tính giá vốn)' });
    else diff.add({ tags, part: 'goods', productSku: d.sku, debitAccount: acc, creditAccount: inventory, amount: -d.amount, description: 'Chênh lệch hàng trả nhà cung cấp (giá trả nhỏ hơn giá trị tính giá vốn)' });
  }
  resolver.assertComplete();

  // Dòng chờ cũ trên bút toán chính về 0.
  const clear = slotRows.rows.map((r) => ({ entryId: r.entry_id, pairNo: Number(r.pair_no), amount: 0 }));
  const cleared = clear.length ? await eventStore.overwriteCostPairs(trx, auth.tenantId, clear, cfg.accounts) : 0;
  if (cleared) await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'costing.clear_slots', objectType: 'branch', objectId: `${a.branchCode}:${label(p)}`, after: { pairs: cleared } });

  // Bút toán giá vốn đang có của các phiếu.
  const ids = planned.map((x) => x.eventId);
  const heads = new Map<string, EventHead>();
  const cur = new Map<string, { entryId: string; lines: { pair_no: number; account_code: string; partner_id: string | null; product_sku: string | null; cost_fill: string; debit: string; credit: string }[] }[]>();
  for (let i = 0; i < ids.length; i += 5000) {
    const part = ids.slice(i, i + 5000);
    for (const h of (await sql<EventHead>`SELECT id::text, version, doc_no, doc_date::text, doc_type FROM accounting_events WHERE id = ANY(${part}::bigint[]) AND status = 'posted'`.execute(trx)).rows) heads.set(h.id, h);
    const rows = (await sql<{ event_id: string; entry_id: string; pair_no: number; account_code: string; partner_id: string | null; product_sku: string | null; cost_fill: string; debit: string; credit: string }>`
      SELECT e.event_id::text, e.id::text AS entry_id, l.pair_no, l.account_code, l.partner_id::text, l.product_sku, l.cost_fill, l.debit, l.credit
        FROM ledger_entries e JOIN ledger_lines l ON l.entry_id = e.id
       WHERE e.tenant_id = ${auth.tenantId} AND e.branch_id = ${a.branchId} AND e.event_id = ANY(${part}::bigint[]) AND e.doc_type = 'cogs'
         AND e.status = 'posted' AND e.reverses_entry_id IS NULL AND NOT e.is_reversal
       ORDER BY e.id, l.pair_no, l.cost_fill DESC`.execute(trx)).rows;
    for (const r of rows) {
      const list = cur.get(r.event_id) ?? [];
      let en = list.find((x) => x.entryId === r.entry_id);
      if (!en) { en = { entryId: r.entry_id, lines: [] }; list.push(en); }
      en.lines.push(r);
      cur.set(r.event_id, list);
    }
  }
  const sig = (acc: string, partner: string | null, sku: string | null, side: string) => `${side}|${acc}|${partner ?? ''}|${sku ?? ''}`;
  const pairSig = (ls: { pairNo: number; side: string; acc: string; partner: string | null; sku: string | null }[]) => {
    const m = new Map<number, string[]>();
    for (const l of ls) m.set(l.pairNo, [...(m.get(l.pairNo) ?? []), sig(l.acc, l.partner, l.sku, l.side)]);
    return new Map([...m].map(([n, s]) => [n, s.sort().join('#')]));
  };

  let total = 0;
  let filled = 0;
  let filledTotal = 0;
  let changed = 0; // cặp giá vốn đổi số khi ghi đè (kết chuyển đã chạy thì thành lỗi thời: nhật ký costing.fill)
  let posted = 0;
  const fills: { entryId: string; pairNo: number; amount: number }[] = [];
  for (const { eventId, lines } of planned) {
    const head = heads.get(eventId);
    if (!head || !lines.length) continue;
    const amount = fromCents(lines.reduce((s, l) => s + toCents(l.debit), 0));
    const have = cur.get(eventId) ?? [];
    const want = pairSig(lines.map((l) => ({ pairNo: l.pairNo, side: l.costFill ?? '', acc: l.accountCode, partner: l.partnerId ?? null, sku: l.productSku ?? null })));
    const one = have.length === 1 ? have[0]! : undefined;
    const got = one ? pairSig(one.lines.map((l) => ({ pairNo: l.pair_no, side: l.cost_fill, acc: l.account_code, partner: l.partner_id, sku: l.product_sku }))) : undefined;
    // Cùng cấu trúc: ghép cặp theo chữ ký, ghi đè số tiền.
    if (one && got && got.size === want.size) {
      const byKey = new Map([...got].map(([n, s]) => [s, n]));
      const map = [...want].map(([n, s]) => ({ n, to: byKey.get(s) }));
      if (map.every((x) => x.to !== undefined) && new Set(map.map((x) => x.to)).size === map.length) {
        const before = fromCents(one.lines.reduce((s, l) => s + toCents(Number(l.debit)), 0));
        for (const x of map) {
          const dl = lines.find((l) => l.pairNo === x.n && l.costFill === 'debit')!;
          fills.push({ entryId: one.entryId, pairNo: x.to!, amount: dl.debit });
        }
        a.trace.push({ branchId: a.branchId, branchCode: a.branchCode, eventId, entryId: one.entryId, mode: 'fill', before, after: amount });
        if (before !== amount) changed++;
        filled += 1;
        filledTotal += amount;
        continue;
      }
    }
    // Khác cấu trúc (đổi tài khoản, thêm / bớt mã) hoặc chưa có: đảo bút toán giá vốn cũ của phiếu, ghi mới.
    const before = have.reduce((s, h) => s + fromCents(h.lines.reduce((x, l) => x + toCents(Number(l.debit)), 0)), 0);
    for (const h of have) await eventStore.reverseEntry(trx, auth, h.entryId, cfg.accounts, 'Tính lại giá vốn (đổi cấu trúc dòng)');
    const entry = await eventStore.post(trx, auth, { id: head.id, version: head.version }, {
      branchId: a.branchId, docType: 'cogs', docNo: head.doc_no, docDate: head.doc_date, postingDate: head.doc_date,
      description: `Giá vốn ${head.doc_no}`, lines, policyVersion: cfg.policyVersion,
    }, cfg.accounts);
    a.trace.push({ branchId: a.branchId, branchCode: a.branchCode, eventId, entryId: entry.id, mode: have.length ? 'repost' : 'post', before, after: amount });
    posted += 1;
    total += amount;
  }
  if (fills.length) await eventStore.overwriteCostPairs(trx, auth.tenantId, fills, cfg.accounts);

  if (changed) await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'costing.fill', objectType: 'branch', objectId: `${a.branchCode}:${label(p)}`, after: { entries: changed } });
  if (a.docsOnly) return { branchCode: a.branchCode, status: posted + filled ? 'posted' : 'empty', total, filled, filledTotal };
  // Phiếu tháng: chỉ còn chênh lệch trả NCC.
  const diffLines = finish(diff);
  let docNo: string | undefined;
  if (diffLines.length) {
    const diffTotal = fromCents(diffLines.reduce((s, l) => s + toCents(l.debit), 0));
    docNo = `GV ${String(p.month).padStart(2, '0')}/${p.year} ${a.branchCode}`;
    const description = `Chênh lệch hàng trả nhà cung cấp tháng ${String(p.month).padStart(2, '0')}/${p.year}`;
    const ev = await eventStore.saveVersion(trx, auth, existing, {
      docKey, docType: 'cogs', docNo,
      fields: { branch_id: a.branchId, doc_date: lastDay(p), total: diffTotal, payload: JSON.stringify({ period: label(p), branchCode: a.branchCode, description, method: 'binh-quan-thang' }) },
    });
    const entry = await eventStore.post(trx, auth, ev, { branchId: a.branchId, docType: 'cogs', docNo, docDate: lastDay(p), postingDate: lastDay(p), description, lines: diffLines, policyVersion: cfg.policyVersion }, cfg.accounts);
    await eventStore.markPosted(trx, auth, { ...ev, docKey, docType: 'cogs', docNo, entryIds: [entry.id], reversed, total: diffTotal, policyVersion: cfg.policyVersion });
    total += diffTotal;
  } else if (existing && existing.status !== 'cancelled') {
    await eventStore.cancel(trx, auth, existing, { message: 'Giá vốn nay nằm trên từng phiếu', reversed });
  }
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'costing.run', objectType: 'branch', objectId: `${a.branchCode}:${label(p)}`, after: { posted, filled, total: fromCents(toCents(total) + toCents(filledTotal)) } });
  const docs = posted + filled;
  return { branchCode: a.branchCode, status: docs || docNo ? 'posted' : 'empty', docNo: docs ? `${docs} phiếu` + (docNo ? ` + ${docNo}` : '') : docNo, total, filled, filledTotal };
}

// [2026-12-21 10:00 AM Nguyễn Văn Thủy] HT — ghi sổ phiếu: bút toán giá vốn ƯỚC TÍNH ngay trên phiếu theo đơn giá của lần tính gần nhất (tháng của phiếu trở về trước);
// chưa có giá thì ghi 0. Tính giá vốn tháng sẽ ghi đè. Phiếu không còn dòng kho chưa định giá ở chi nhánh nào thì đảo bút toán giá vốn còn lại ở đó (đóng góp)
export async function estimateDocumentCogs(trx: Db, auth: AuthContext, eventId: string): Promise<void> {
  const sep = (await loaiKhoGiuHo(trx, auth.tenantId)).map((x) => x.toUpperCase()).sort();
  const all = (await unvaluedMovements(trx, auth.tenantId, null, sep, eventId)).filter((m) => !m.unresolved);
  const transfers = all.filter((m) => m.counterBranchId && m.refDate);
  if (transfers.length) {
    const decisions = await classifyInternalPairs(trx, auth.tenantId, transfers.map((m, i) => ({ key: String(i), fromBranchId: m.branchId, toBranchId: m.counterBranchId, date: m.refDate! })));
    transfers.forEach((m, i) => { const d = decisions.get(String(i)); if (d?.policy === 'mapping') m.unitDecision = d; });
  }
  const movements = all.filter((m) => m.unitDecision?.state !== 'unresolved');
  const ev = (await sql<{ doc_date: string }>`SELECT doc_date::text FROM accounting_events WHERE id = ${eventId}::bigint`.execute(trx)).rows[0];
  const branchIds = new Set(movements.map((m) => m.branchId));
  // Bút toán giá vốn còn ở chi nhánh không còn dòng kho chưa định giá: đảo.
  const stale = (await sql<{ id: string; branch_id: string }>`
    SELECT id::text, branch_id::text FROM ledger_entries WHERE tenant_id = ${auth.tenantId} AND event_id = ${eventId}::bigint AND doc_type = 'cogs'
       AND status = 'posted' AND reverses_entry_id IS NULL AND NOT is_reversal`.execute(trx)).rows.filter((r) => !branchIds.has(r.branch_id));
  if (!movements.length && !stale.length) return;
  if (!ev) return;
  const p = parsePeriod(ev.doc_date.slice(0, 7));
  if (stale.length) {
    const cfg = await postingConfigRepository.loadPostingConfig(trx, auth.tenantId, [], { asOf: lastDay(p), actor: auth.actor });
    for (const r of stale) await eventStore.reverseEntry(trx, auth, r.id, cfg.accounts, 'Phiếu không còn hàng cần giá vốn');
  }
  if (!movements.length) return;
  // Đơn giá lần tính gần nhất của (nhóm, mặt hàng), tháng của phiếu trở về trước; loại kho tính riêng thì theo loại kho đó.
  const keys = [...new Set(movements.flatMap((m) => [m.group, m.counterGroup ?? m.group]))];
  const ikeys = [...new Set(movements.map((m) => m.ikey))];
  const units = new Map<string, number>();
  const rows = (await sql<{ grp: string; k: string; unit_cost: string }>`
    SELECT DISTINCT ON (1, 2) ${STORED_GRP} AS grp, COALESCE(item_id, sku) AS k, unit_cost FROM inventory_costs
     WHERE tenant_id = ${auth.tenantId} AND (year * 12 + month) <= ${p.year * 12 + p.month} AND COALESCE(item_id, sku) = ANY(${ikeys}::text[])
     ORDER BY 1, 2, year DESC, month DESC`.execute(trx)).rows;
  for (const r of rows) if (keys.includes(r.grp)) units.set(key(r.grp, r.k), Number(r.unit_cost));
  const byBranch = new Map<string, CogsMovement[]>();
  for (const m of movements) byBranch.set(m.branchId, [...(byBranch.get(m.branchId) ?? []), m]);
  for (const [branchId, list] of byBranch) {
    await postBranch(trx, auth, { period: p, from: firstDay(p), to: lastDay(p), branchId, branchCode: list[0]!.branchCode, units, giftCovered: new Map(), returnUnits: new Map(), movements: list, returnDiffs: [], trace: [], docsOnly: true });
  }
}
registerStockPostedHook(estimateDocumentCogs);

// [2026-12-21 10:00 AM Nguyễn Văn Thủy] HT — giá vốn của một phiếu: từng cặp dòng (mã, Nợ / Có, số tiền), lịch sử lần tính / sửa tay; sửa tay ghi đè không đảo;
// ước tính giá vốn cho phiếu đang lập (đơn giá lần tính gần nhất) (đóng góp)
export const documentCogs = {
  async get(auth: AuthContext, eventId: string) {
    const lines = (await sql<{ entry_id: string; pair_no: number; branch_code: string; sku: string | null; name: string | null; debit_account: string; credit_account: string; amount: string; qty: string | null; posting_date: string }>`
      SELECT e.id::text AS entry_id, d.pair_no, b.code AS branch_code, d.product_sku AS sku, d.product_name AS name, d.account_code AS debit_account, c.account_code AS credit_account, d.debit AS amount,
             (SELECT ABS(SUM(m.qty)) FROM inventory_movements m WHERE m.event_id = e.event_id AND m.branch_id = e.branch_id AND m.sku = d.product_sku AND m.amount IS NULL) AS qty,
             e.posting_date::text
        FROM ledger_entries e JOIN branches b ON b.id = e.branch_id
        JOIN ledger_lines d ON d.entry_id = e.id AND d.cost_fill = 'debit'
        JOIN ledger_lines c ON c.entry_id = e.id AND c.pair_no = d.pair_no AND c.cost_fill = 'credit'
       WHERE e.tenant_id = ${auth.tenantId} AND e.event_id = ${eventId}::bigint AND e.doc_type = 'cogs'
         AND e.status = 'posted' AND NOT e.is_reversal AND e.reverses_entry_id IS NULL
       ORDER BY b.code, d.product_sku, d.pair_no`.execute(db)).rows;
    const history = (await sql<{ run_id: string | null; mode: string; amount_before: string; amount_after: string; actor: string; note: string; created_at: Date; branch_code: string }>`
      SELECT t.run_id::text, t.mode, t.amount_before, t.amount_after, t.actor, t.note, t.created_at, b.code AS branch_code
        FROM cogs_fill_trace t JOIN branches b ON b.id = t.branch_id
       WHERE t.tenant_id = ${auth.tenantId} AND t.event_id = ${eventId}::bigint ORDER BY t.id DESC LIMIT 200`.execute(db)).rows;
    return {
      lines: lines.map((r) => ({ entryId: r.entry_id, pairNo: r.pair_no, branchCode: r.branch_code, sku: r.sku, name: r.name ?? '', debitAccount: r.debit_account, creditAccount: r.credit_account,
        amount: Number(r.amount), qty: r.qty === null ? null : Number(r.qty), unitCost: r.qty && Number(r.qty) ? Math.round((Number(r.amount) / Number(r.qty)) * 100) / 100 : null, postingDate: r.posting_date })),
      history: history.map((h) => ({ runId: h.run_id, mode: h.mode, before: Number(h.amount_before), after: Number(h.amount_after), actor: h.actor, note: h.note, at: new Date(h.created_at).toISOString(), branchCode: h.branch_code })),
    };
  },

  /** Sửa tay giá vốn trên phiếu: ghi đè số tiền từng cặp (không đảo), ghi vết 'manual'. Lần tính giá vốn sau vẫn ghi đè. */
  async edit(trx: Db, auth: AuthContext, eventId: string, input: { lines: { entryId: string; pairNo: number; amount: number }[]; note?: string }) {
    if (!input.lines.length) throw Errors.validation('Chưa có dòng giá vốn nào để sửa');
    if (input.lines.some((l) => !Number.isFinite(l.amount) || l.amount < 0)) throw Errors.validation('Giá vốn phải là số không âm');
    const own = (await sql<{ id: string; branch_id: string; total: string; cost_key: string }>`
      SELECT id::text, branch_id::text, total, (SELECT code FROM branches b WHERE b.id = ledger_entries.branch_id) || ':' || to_char(posting_date, 'YYYY-MM') AS cost_key FROM ledger_entries WHERE tenant_id = ${auth.tenantId} AND event_id = ${eventId}::bigint AND doc_type = 'cogs'
         AND status = 'posted' AND NOT is_reversal AND reverses_entry_id IS NULL`.execute(trx)).rows;
    const ids = new Set(own.map((e) => e.id));
    if (input.lines.some((l) => !ids.has(l.entryId))) throw Errors.validation('Dòng giá vốn không thuộc phiếu này');
    const cfg = await postingConfigRepository.loadPostingConfig(trx, auth.tenantId, [], { actor: auth.actor });
    const n = await eventStore.overwriteCostPairs(trx, auth.tenantId, input.lines, cfg.accounts);
    const after = new Map((await sql<{ id: string; total: string }>`SELECT id::text, total FROM ledger_entries WHERE id = ANY(${[...ids]}::bigint[])`.execute(trx)).rows.map((r) => [r.id, Number(r.total)]));
    for (const e of own) {
      if (!input.lines.some((l) => l.entryId === e.id)) continue;
      await sql`INSERT INTO cogs_fill_trace (tenant_id, run_id, branch_id, event_id, entry_id, mode, amount_before, amount_after, actor, note)
        VALUES (${auth.tenantId}::bigint, NULL, ${e.branch_id}::bigint, ${eventId}::bigint, ${e.id}::bigint, 'manual', ${Number(e.total)}, ${after.get(e.id) ?? 0}, ${auth.actorName || auth.actor}, ${input.note ?? ''})`.execute(trx);
      if (Number(e.total) !== (after.get(e.id) ?? 0)) await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'costing.fill', objectType: 'branch', objectId: e.cost_key, after: { manual: e.id } });
    }
    await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'costing.manual_edit', objectType: 'accounting_event', objectId: eventId, after: { pairs: n, note: input.note ?? '' } });
    return { changed: n };
  },

  /** Ước tính giá vốn cho phiếu đang lập: đơn giá lần tính gần nhất (tháng của ngày phiếu trở về trước) của nhóm tính giá chi nhánh. */
  async estimate(auth: AuthContext, input: { branchCode: string; date: string; lines: { sku: string; qty: number }[] }) {
    const p = parsePeriod(input.date.slice(0, 7));
    const br = (await sql<{ grp: string }>`SELECT COALESCE(accounting_unit_id, 0)::text AS grp FROM branches WHERE tenant_id = ${auth.tenantId} AND code = ${input.branchCode}`.execute(db)).rows[0];
    if (!br) throw Errors.validation(`Không có chi nhánh ${input.branchCode}`);
    const skus = [...new Set(input.lines.map((l) => l.sku).filter(Boolean))];
    const rows = skus.length ? (await sql<{ sku: string; unit_cost: string; ym: number }>`
      WITH s AS MATERIALIZED (SELECT u.sku, COALESCE(bizcity_item_at(${auth.tenantId}, u.sku, ${input.date}::date), u.sku) AS k FROM unnest(${skus}::text[]) AS u(sku))
      SELECT DISTINCT ON (s.sku) s.sku, c.unit_cost, (c.year * 12 + c.month) AS ym
        FROM s
        JOIN inventory_costs c ON c.tenant_id = ${auth.tenantId} AND c.cost_group::text = ${br.grp} AND c.wh_type = ''
             AND COALESCE(c.item_id, c.sku) = s.k -- [2026-12-25 08:40 PM Nguyễn Văn Thủy] T07-NAP — định danh tính một lần mỗi mã (đóng góp)
             AND (c.year * 12 + c.month) <= ${p.year * 12 + p.month}
       ORDER BY s.sku, c.year DESC, c.month DESC`.execute(db)).rows : [];
    const unit = new Map(rows.map((r) => [r.sku, { unit: Number(r.unit_cost), period: `${Math.floor((r.ym - 1) / 12)}-${String(((r.ym - 1) % 12) + 1).padStart(2, '0')}` }]));
    return input.lines.map((l) => {
      const u = unit.get(l.sku);
      return { sku: l.sku, qty: l.qty, unitCost: u?.unit ?? 0, amount: Math.round(Math.abs(l.qty) * (u?.unit ?? 0)), fromPeriod: u?.period ?? null };
    });
  },
};
