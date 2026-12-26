// @bizcity-layer K kernel/subledgers/inventory
// [2026-12-19 04:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W3c: TRANSFER_COUNTER_UNRESOLVED — phiếu chuyển một đầu chưa xác định bên kia chặn khoá kỳ (D048-9 = c)
// [2026-11-10 09:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-032 — B2c-2 (S032-35): phép kiểm trỏ điều kiện khoá sổ closeRef (RULE-SELF-DIAGNOSTICS §2b, PHASE-032 · 70 §3a)
// [2026-11-02 08:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-022 — W2: kiểm L3 kho — COGS_STALE (chứng từ kho đổi sau phiếu giá vốn tháng), STOCK_ADJUST_NO_REASON (điều chỉnh kho thiếu lý do); cùng mã với lane DG-STK-1, DG-STK-2.
/**
 * Kho — CHỈ ĐỌC, mức warn (R-VNC-10). Phiếu giá vốn tháng: khoá cogs:<chi nhánh>:<YYYY-MM> (costing.service).
 * SQL chép sang lane diagnostics (tests/conformance/diagnostics/inventory.diag.mjs). Đổi một bên thì đổi bên kia (R-DIAG-9).
 */
import { sql } from 'kysely';
import { SCREENS } from '@ketoan/contracts';
import { sqlCounts, type DiagCheck, type DiagScope } from '@bizcity/platform/system/diagnostics';
// [2026-12-19 07:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — P0: INTERNAL_UNIT_UNRESOLVED đọc chính sách đơn vị công nợ
import { internalUnitPolicy } from '../posting/internal-unit.js';
import { getSetting } from '@bizcity/platform/core/settings';

const SAMPLE = 20;
/** Số ngày hàng đang chuyển được treo trước khi cảnh báo (W4b, registry bizcity-settings). */
const TRANSIT_STALE_KEY = 'bizcity.kho.transit_stale_days';
const branchCond = (s: DiagScope, t: string) => (s.branchId ? sql`AND ${sql.ref(`${t}.branch_id`)} = ${s.branchId}` : sql``);
const ymRange = (s: DiagScope, col: string) => sql`${s.from ? sql`AND ${sql.ref(col)} >= to_char(${s.from}::date, 'YYYY-MM')` : sql``} ${s.to ? sql`AND ${sql.ref(col)} <= to_char(${s.to}::date, 'YYYY-MM')` : sql``}`;

// [2026-12-21 10:00 AM Nguyễn Văn Thủy] HT — giá vốn trên từng phiếu: lần tính lấy theo vết ghi đè của lượt tính (cogs_fill_trace + costing_runs), vẫn nhận phiếu giá vốn tháng cũ (đóng góp)
/** Lần tính giá vốn theo (chi nhánh, tháng): lúc mới nhất — lượt tính ghi giá vốn lên phiếu của chi nhánh, hoặc bút toán phiếu giá vốn tháng (cách cũ). */
const cogsRuns = (s: DiagScope) => sql`
  SELECT branch_id, ym, max(at) AS at FROM (
    SELECT a.branch_id, right(a.doc_key, 7) AS ym, e.created_at AS at
      FROM accounting_events a JOIN ledger_entries e ON e.event_id = a.id AND e.status = 'posted' AND NOT e.is_reversal
     WHERE a.tenant_id = ${s.tenantId} AND a.doc_type = 'cogs' AND a.status = 'posted' ${branchCond(s, 'a')}
    UNION ALL
    SELECT t.branch_id, to_char(make_date(r.year, r.month, 1), 'YYYY-MM'), t.created_at
      FROM cogs_fill_trace t JOIN costing_runs r ON r.id = t.run_id
     WHERE t.tenant_id = ${s.tenantId} ${branchCond(s, 't')}) x
   GROUP BY 1, 2`;

// [2026-11-03 07:17 PM Johnny Chu - Chu Hoàng Anh] ADR-0020 — trụ cột 7: INVENTORY_LEDGER_MISMATCH (DG-STK-3, F22-STK-11): sổ chi tiết kho ↔ số dư TK hàng tồn kho theo (chi nhánh, mặt hàng)
/**
 * Giá trị sổ kho và số dư sổ cái tới ngày cuối phạm vi, theo (chi nhánh, mặt hàng). Sổ kho định giá như sổ chi tiết hàng
 * (giá trị chứng từ, hoặc số lượng × đơn giá vốn tháng; chuyển đến lấy nhóm giá của bên gửi — cùng công thức valuedMovements
 * của module kho). TK hàng tồn kho = TK kho của ACC41 (khoá inventory) và TK của các loại kho
 * ([2026-12-04 11:40 AM Nguyễn Văn Thủy] DM10 — bỏ nhóm hạch toán (đóng góp)). Cặp còn dòng chưa định giá bị
 * bỏ qua (đã có bảng kiểm "chưa tính giá vốn"); dòng sổ cái không gắn mặt hàng gom vào mã rỗng. Lệch ≥ 1 đồng thì báo.
 */
const ledgerVsStock = (s: DiagScope) => {
  const to = s.to ? sql`${s.to}::date` : sql`current_date`;
  return sql`
    WITH acc AS (SELECT account_code AS code FROM posting_defaults WHERE tenant_id = ${s.tenantId} AND key = 'inventory' AND account_code <> ''
                 UNION SELECT a.code FROM warehouse_types t JOIN accounts a ON a.tenant_id = t.tenant_id AND a.code = t.account_prefix AND a.is_posting WHERE t.tenant_id = ${s.tenantId} AND t.account_prefix <> '' AND t.deleted_at IS NULL),
         gl AS (SELECT l.branch_id, coalesce(l.product_sku, '') AS sku, sum(l.debit - l.credit) AS v FROM ledger_lines l
                 WHERE l.tenant_id = ${s.tenantId} AND l.account_code IN (SELECT code FROM acc) AND l.posting_date <= ${to} ${branchCond(s, 'l')}
                 GROUP BY 1, 2),
         mv AS (SELECT m.branch_id, m.sku, sum(coalesce(m.amount, round(m.qty * c.unit_cost))) AS v, bool_or(m.amount IS NULL AND c.unit_cost IS NULL) AS uncosted
                  FROM inventory_movements m JOIN branches b ON b.id = m.branch_id LEFT JOIN branches cb ON cb.id = m.counter_branch_id
                  LEFT JOIN LATERAL (SELECT c0.unit_cost FROM inventory_costs c0 WHERE c0.tenant_id = m.tenant_id AND c0.sku = m.sku
                   AND c0.year = EXTRACT(YEAR FROM m.doc_date)::int AND c0.month = EXTRACT(MONTH FROM m.doc_date)::int
                   AND c0.cost_group = CASE WHEN m.kind = 'transfer_in' AND cb.id IS NOT NULL THEN coalesce(cb.accounting_unit_id, 0) ELSE coalesce(b.accounting_unit_id, 0) END
                   AND c0.wh_type IN ('', COALESCE(CASE WHEN m.kind = 'transfer_in' THEN (SELECT w2.type_code FROM inventory_movements m2 JOIN warehouses w2 ON w2.tenant_id = m2.tenant_id AND w2.code = m2.warehouse_code
                                                 WHERE m2.tenant_id = m.tenant_id AND m2.event_id = m.event_id AND m2.line_no = m.line_no AND m2.kind = 'transfer_out' LIMIT 1) END,
                          (SELECT w1.type_code FROM warehouses w1 WHERE w1.tenant_id = m.tenant_id AND w1.code = m.warehouse_code), ''))
                   ORDER BY c0.wh_type DESC LIMIT 1) c ON true
                 WHERE m.tenant_id = ${s.tenantId} AND m.doc_date <= ${to} ${branchCond(s, 'm')}
                 GROUP BY 1, 2)
    SELECT coalesce(gl.branch_id, mv.branch_id) AS branch_id, coalesce(gl.sku, mv.sku) AS sku, coalesce(gl.v, 0) AS gv, coalesce(mv.v, 0) AS sv,
           coalesce(mv.uncosted, false) AS uncosted
      FROM gl FULL JOIN mv ON mv.branch_id = gl.branch_id AND mv.sku = gl.sku`;
};

/**
 * [2026-12-19 04:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W3c (D048-9 = c): chi nhánh bên kia của dòng chuyển kho (alias `cb`, trên dòng kho alias `m`). Dùng chung cho
 * phiếu giá vốn tháng (costing.service), TRANSFER_COUNTER_UNRESOLVED và periodCloseGaps — đổi ở đây là đổi cả ba.
 * Thứ tự tra: counter_branch_id (nối lúc nạp) → mã bên kia trong sự việc (đầu nhận: fromBranchCode; đầu xuất: toBranchCode) theo
 * branches.code, rồi branches.external_ref → chi nhánh của đầu kia cùng extra.transferGroup. Không ra → cb rỗng: dòng chưa xác định.
 * Không sửa inventory_movements: khai ánh xạ ở danh mục chi nhánh rồi tính lại giá vốn là đủ (PHASE-048 · 17 §3.2).
 */
export const TRANSFER_OTHER_CODE = sql`(SELECT NULLIF(CASE WHEN e0.payload->>'leg' = 'in' THEN e0.payload->>'fromBranchCode' ELSE e0.payload->>'toBranchCode' END, '')
    FROM accounting_events e0 WHERE e0.id = m.event_id)`;
const TRANSFER_PAIR_BRANCH = sql`(SELECT e1.branch_id FROM accounting_events e0
      JOIN accounting_events e1 ON e1.tenant_id = e0.tenant_id AND e1.doc_type = 'transfer' AND e1.status = 'posted' AND e1.branch_id <> e0.branch_id
                               AND (e1.payload #>> '{extra,transferGroup}') = (e0.payload #>> '{extra,transferGroup}')
     WHERE e0.id = m.event_id AND (e0.payload #>> '{extra,transferGroup}') <> '' ORDER BY e1.id LIMIT 1)`;
export const TRANSFER_COUNTER_JOIN = sql`LEFT JOIN LATERAL (
      SELECT x.id, x.code, x.name, x.accounting_unit_id FROM branches x WHERE x.id = m.counter_branch_id
      UNION ALL
      (SELECT x.id, x.code, x.name, x.accounting_unit_id FROM branches x
        WHERE m.counter_branch_id IS NULL AND m.kind IN ('transfer_out', 'transfer_in') AND x.tenant_id = m.tenant_id
          AND (x.code = ${TRANSFER_OTHER_CODE} OR x.external_ref = ${TRANSFER_OTHER_CODE} OR x.id = ${TRANSFER_PAIR_BRANCH})
        ORDER BY (x.code = ${TRANSFER_OTHER_CODE}) IS TRUE DESC, (x.external_ref = ${TRANSFER_OTHER_CODE}) IS TRUE DESC, x.code LIMIT 1)
      LIMIT 1) cb ON true`;
/**
 * [[2026-12-19 07:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 —] P0: ngày quyết định đơn vị công nợ của dòng chuyển (alias m) = ngày đầu xuất sớm nhất cùng extra.transferGroup,
 * không có nhóm thì ngày của chính sự việc. Lần nhận sau khi đổi cơ cấu vẫn theo cặp của lần xuất gốc. Dùng chung giá vốn tháng và
 * INTERNAL_UNIT_UNRESOLVED.
 */
export const TRANSFER_REF_DATE = sql`(SELECT COALESCE((SELECT min(e2.doc_date) FROM accounting_events e2
      WHERE e2.tenant_id = e0.tenant_id AND e2.doc_type = 'transfer' AND e2.status <> 'cancelled'
        AND NULLIF(e0.payload #>> '{extra,transferGroup}', '') IS NOT NULL
        AND e2.payload #>> '{extra,transferGroup}' = e0.payload #>> '{extra,transferGroup}'
        AND COALESCE(e2.payload ->> 'leg', '') <> 'in'), e0.doc_date)
    FROM accounting_events e0 WHERE e0.id = m.event_id)`;
/** Dòng chuyển chưa xác định chi nhánh bên kia (cần TRANSFER_COUNTER_JOIN trong câu). */
export const TRANSFER_UNRESOLVED = sql`(m.kind IN ('transfer_out', 'transfer_in') AND cb.id IS NULL)`;
const unresolvedTransfers = (s: DiagScope) => sql`
  SELECT m.branch_id, m.doc_date, m.event_id, ${TRANSFER_OTHER_CODE} AS other
    FROM inventory_movements m ${TRANSFER_COUNTER_JOIN}
   WHERE m.tenant_id = ${s.tenantId} AND m.kind IN ('transfer_out', 'transfer_in') AND m.counter_branch_id IS NULL AND m.qty <> 0
     ${branchCond(s, 'm')} ${s.from ? sql`AND m.doc_date >= ${s.from}` : sql``} ${s.to ? sql`AND m.doc_date <= ${s.to}` : sql``}
     AND cb.id IS NULL`;

export const INVENTORY_DIAGNOSTICS: DiagCheck[] = [
  {
    code: 'INVENTORY_LEDGER_MISMATCH', closeRef: 'PC-009', layer: 'L3', level: 'warn', scoped: true,
    remedy: {
      steps: [
        { text: 'Mở đối chiếu kho ↔ sổ cái của kỳ (GET /api/v1/inventory/reconcile?period=YYYY-MM), xem trạng thái từng dòng trong mẫu', role: 'vitri_ke_toan_truong' },
        { text: 'Mã rỗng: bút toán tay vào tài khoản kho không gắn mặt hàng — huỷ phiếu đó, ghi lại bằng chứng từ kho có mặt hàng', role: 'vitri_ke_toan_tong_hop' },
        { text: 'Có mã: tìm chứng từ có ngày hạch toán khác ngày chứng từ, hoặc mặt hàng ghi vào tài khoản kho khác nhóm hạch toán; sửa ở nguồn rồi tính lại giá vốn (ACC49)', screen: SCREENS.ACC49, role: 'vitri_ke_toan_truong' },
      ],
      owner: 'vitri_ke_toan_truong', verify: { code: 'INVENTORY_LEDGER_MISMATCH' }, forbid: ['Không lập phiếu điều chỉnh kho để làm khớp số'],
    },
    title: 'Sổ chi tiết kho khớp số dư tài khoản hàng tồn kho (theo chi nhánh, mặt hàng)',
    fix: 'Tổng Nợ bằng tổng Có nhưng giá trị tồn theo sổ chi tiết khác số dư tài khoản kho: báo cáo kho và bảng cân đối không cùng một số. Mẫu: <chi nhánh>:<mã hàng> (mã rỗng = bút toán kho không gắn mặt hàng).',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM (${ledgerVsStock(s)}) x WHERE NOT x.uncosted`,
      sql`SELECT b.code || ':' || x.sku AS key, count(*) OVER ()::int AS total
            FROM (${ledgerVsStock(s)}) x JOIN branches b ON b.id = x.branch_id
           WHERE NOT x.uncosted AND abs(x.gv - x.sv) >= 1
           ORDER BY b.code, x.sku LIMIT ${SAMPLE}`),
  },
  {
    code: 'COGS_STALE', closeRef: 'PC-005', layer: 'L3', level: 'warn', scoped: true,
    remedy: {
      steps: [
        { text: 'Tính lại giá vốn tháng / chi nhánh trong mẫu', screen: SCREENS.ACC49, role: 'vitri_ke_toan_truong' },
        { text: 'Kết chuyển lại tháng đó nếu đã kết chuyển', screen: SCREENS.ACC6, role: 'vitri_ke_toan_truong' },
      ],
      owner: 'vitri_ke_toan_truong', verify: { code: 'COGS_STALE' },
    },
    title: 'Phiếu giá vốn tháng không lỗi thời (không có chứng từ kho của tháng được nhận / sửa sau lần tính)',
    fix: 'Có phiếu nhập / xuất của tháng được nhận hoặc sửa sau khi đã tính giá vốn: đơn giá và giá vốn tháng đó đã cũ. Mẫu: <chi nhánh>:<YYYY-MM>.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM (${cogsRuns(s)}) c WHERE true ${ymRange(s, 'c.ym')}`,
      sql`SELECT b.code || ':' || c.ym AS key, count(*) OVER ()::int AS total
            FROM (${cogsRuns(s)}) c JOIN branches b ON b.id = c.branch_id
           WHERE true ${ymRange(s, 'c.ym')}
             AND EXISTS (SELECT 1 FROM inventory_movements m JOIN accounting_events ev ON ev.id = m.event_id
                          WHERE m.tenant_id = ${s.tenantId} AND m.branch_id = c.branch_id AND to_char(m.doc_date, 'YYYY-MM') = c.ym AND ev.received_at > c.at)
           ORDER BY c.ym, b.code LIMIT ${SAMPLE}`),
  },
  {
    code: 'STOCK_ADJUST_NO_REASON', closeRef: 'PC-004', layer: 'L3', level: 'warn', scoped: true,
    remedy: {
      steps: [
        { text: 'Mở phiếu điều chỉnh kho theo khoá trong mẫu', screen: SCREENS.ACC14 },
        { text: 'Ghi lý do (kiểm kê, hư hỏng…) kèm biên bản ở hệ thống nguồn, gửi lại', role: 'creator' },
        { text: 'Chọn lý do có tài khoản đối ứng', screen: SCREENS.ACC18, role: 'vitri_ke_toan_truong' },
      ],
      owner: 'vitri_ke_toan_tong_hop', verify: { code: 'STOCK_ADJUST_NO_REASON' },
    },
    title: 'Phiếu điều chỉnh kho (tăng / giảm) có lý do',
    fix: 'Chênh lệch kiểm kê không ghi lý do thì không có cơ sở hạch toán, dễ bị loại khi thanh tra. Mẫu: khoá chứng từ.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(DISTINCT m.event_id)::int AS n FROM inventory_movements m
           WHERE m.tenant_id = ${s.tenantId} AND m.kind IN ('adjust_in', 'adjust_out') ${branchCond(s, 'm')}
             ${s.from ? sql`AND m.doc_date >= ${s.from}` : sql``} ${s.to ? sql`AND m.doc_date <= ${s.to}` : sql``}`,
      sql`SELECT a.doc_key AS key, count(*) OVER ()::int AS total FROM accounting_events a
           WHERE a.id IN (SELECT m.event_id FROM inventory_movements m
                           WHERE m.tenant_id = ${s.tenantId} AND m.kind IN ('adjust_in', 'adjust_out') AND coalesce(m.reason_code, '') = '' ${branchCond(s, 'm')}
                             ${s.from ? sql`AND m.doc_date >= ${s.from}` : sql``} ${s.to ? sql`AND m.doc_date <= ${s.to}` : sql``})
           ORDER BY a.doc_date, a.doc_key LIMIT ${SAMPLE}`),
  },
  // [2026-11-06 10:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-029 — E6 đợt 1 (S029-13, 30 §6): ITEM_CODE_CASE_DUP, UNIT_BASE_INVALID thay mục 6b / 7 chạy tay của doi-chieu-ke-toan.sql (danh mục, không theo ngày)
  {
    code: 'ITEM_CODE_CASE_DUP', closeRef: 'PC-001', layer: 'L3', level: 'warn', scoped: false,
    remedy: { steps: [{ text: 'Mở danh mục mặt hàng, tìm các mã trong mẫu (khác nhau chỉ ở hoa / thường hoặc khoảng trắng)', screen: SCREENS.DM10 }, { text: 'Cùng một hàng: gộp mã (giữ lịch sử, mã cũ thành bí danh) — không xoá, không đổi tay', screen: SCREENS.DM10, role: 'vitri_ke_toan_tong_hop' }, { text: 'Thật sự khác hàng: đổi mã một bên cho khác hẳn', screen: SCREENS.DM10, role: 'vitri_ke_toan_tong_hop' }], owner: 'vitri_ke_toan_tong_hop', verify: { code: 'ITEM_CODE_CASE_DUP' } },
    title: 'Mã hàng không trùng nhau khi bỏ khoảng trắng và không phân biệt hoa / thường',
    fix: 'Hai mã chỉ khác hoa / thường hoặc khoảng trắng (vd "sua01" và "SUA01 ") dễ bị nguồn ngoài, người nhập hiểu là một: tồn kho, giá vốn chia ra hai dòng. Cùng một hàng thì gộp mã; khác hàng thì đặt mã khác hẳn.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM products p WHERE p.tenant_id = ${s.tenantId}`,
      sql`SELECT x.k AS key, count(*) OVER ()::int AS total FROM (
            SELECT upper(btrim(p.sku)) AS k FROM products p WHERE p.tenant_id = ${s.tenantId} GROUP BY 1 HAVING count(*) > 1) x
           ORDER BY x.k LIMIT ${SAMPLE}`),
  },
  {
    code: 'UNIT_BASE_INVALID', closeRef: 'PC-001', layer: 'L3', level: 'warn', scoped: false,
    remedy: { steps: [{ text: 'Mở mặt hàng trong mẫu, thẻ Đơn vị tính', screen: SCREENS.DM10 }, { text: 'Đặt đúng một ĐVT gốc tỉ lệ 1 (ĐVT tồn kho nhỏ nhất) và nhiều nhất một ĐVT mua mặc định', screen: SCREENS.DM10, role: 'vitri_ke_toan_tong_hop' }], owner: 'vitri_ke_toan_tong_hop', verify: { code: 'UNIT_BASE_INVALID' } },
    title: 'Mặt hàng có khai ĐVT thì có đúng một ĐVT gốc tỉ lệ 1 và không quá một ĐVT mua mặc định',
    fix: 'Thiếu ĐVT gốc tỉ lệ 1 (hoặc có hai) thì số lượng quy đổi về tồn kho không xác định; hai ĐVT mua mặc định thì phiếu nhập tự chọn ĐVT khác nhau mỗi lần. Sửa khai báo ĐVT của mặt hàng.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(DISTINCT u.sku)::int AS n FROM product_units u WHERE u.tenant_id = ${s.tenantId}`,
      sql`SELECT x.sku AS key, count(*) OVER ()::int AS total FROM (
            SELECT u.sku FROM product_units u WHERE u.tenant_id = ${s.tenantId} GROUP BY u.sku
            HAVING count(*) FILTER (WHERE u.ratio = 1) <> 1 OR count(*) FILTER (WHERE u.is_purchase_default) > 1) x
           ORDER BY x.sku LIMIT ${SAMPLE}`),
  },
  // [2026-12-19 04:38 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W3c: TRANSFER_COUNTER_UNRESOLVED (L3, error — khoá kỳ bị chặn, R-DIAG-4)
  {
    code: 'TRANSFER_COUNTER_UNRESOLVED', closeRef: 'PC-008', layer: 'L3', level: 'error', scoped: true,
    remedy: {
      steps: [
        { text: 'Khai chi nhánh bên kia (mã trong mẫu) ở Cơ cấu tổ chức, hoặc ghi mã đó vào "mã tham chiếu ngoài" của chi nhánh đã có', screen: SCREENS.DM02, role: 'vitri_ke_toan_truong' },
        { text: 'Hoặc hệ thống nguồn gửi lại phiếu (phiên bản mới) với mã chi nhánh đúng', role: 'creator' },
        { text: 'Tính lại giá vốn tháng đó', screen: SCREENS.ACC49, role: 'vitri_ke_toan_truong' },
      ],
      owner: 'vitri_ke_toan_truong', verify: { code: 'TRANSFER_COUNTER_UNRESOLVED' },
      forbid: ['Không lập phiếu điều chỉnh kho để thay cho phiếu chuyển'],
    },
    title: 'Phiếu chuyển kho một đầu xác định được chi nhánh bên kia',
    fix: 'Phiếu chuyển một đầu (POS, hệ thống ngoài) mang mã chi nhánh bên kia không có trong danh mục (hoặc không mang mã): số lượng đã vào kho nhưng giá trị chưa được định khoản ở phiếu giá vốn tháng, vì chưa biết là chuyển trong cùng đơn vị hạch toán hay sang đơn vị khác (D048-9). Mẫu: <chi nhánh>:<YYYY-MM>:<mã bên kia, ? nếu không có>:<khoá chứng từ>. Khai chi nhánh hoặc mã tham chiếu ngoài rồi tính lại giá vốn.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(DISTINCT m.event_id)::int AS n FROM inventory_movements m
           WHERE m.tenant_id = ${s.tenantId} AND m.kind IN ('transfer_out', 'transfer_in') ${branchCond(s, 'm')}
             ${s.from ? sql`AND m.doc_date >= ${s.from}` : sql``} ${s.to ? sql`AND m.doc_date <= ${s.to}` : sql``}`,
      sql`SELECT b.code || ':' || to_char(min(u.doc_date), 'YYYY-MM') || ':' || coalesce(u.other, '?') || ':' || a.doc_key AS key, count(*) OVER ()::int AS total
            FROM (${unresolvedTransfers(s)}) u JOIN branches b ON b.id = u.branch_id JOIN accounting_events a ON a.id = u.event_id
           GROUP BY b.code, u.other, a.doc_key
           ORDER BY min(u.doc_date), a.doc_key LIMIT ${SAMPLE}`),
  },
  // [2026-12-19 06:16 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4b (S048-13b): TRANSFER_IN_TRANSIT_STALE — phiếu chuyển còn chờ nhận quá N ngày (D048-8 = A1, chữ chốt 17 §2.4)
  {
    code: 'TRANSFER_IN_TRANSIT_STALE', closeRef: 'PC-008', layer: 'L3', level: 'warn', scoped: true,
    remedy: {
      steps: [
        { text: 'Mở Kho → Phiếu chuyển kho (KHO01), lọc "Còn chờ nhận", tìm phiếu trong mẫu' },
        { text: 'Hàng đã tới: kho nhận ghi nhận tiếp phần còn lại', role: 'creator' },
        { text: 'Hàng không tới đủ: lập biên bản chênh lệch với đúng nguyên nhân (thiếu từ nơi gửi, trả về, hao hụt, bồi thường, hao hụt định mức)', role: 'vitri_ke_toan_truong' },
      ],
      owner: 'vitri_ke_toan_truong', verify: { code: 'TRANSFER_IN_TRANSIT_STALE' },
      forbid: ['Không lập phiếu điều chỉnh kho để xoá phần đang chuyển'],
    },
    title: 'Hàng đang chuyển giữa kho không treo quá hạn (khoá bizcity.kho.transit_stale_days, mặc định 30 ngày)',
    fix: 'Phiếu chuyển đã xuất nhưng kho nhận chưa nhận đủ sau N ngày: phần còn lại nằm trên hàng đang chuyển (D048-8 = A1). Nhận tiếp hoặc lập biên bản chênh lệch; không tự sinh phiếu trả.',
    run: async (trx, s) => {
      const days = Math.max(1, Math.trunc(Number((await getSetting(trx, s.tenantId, TRANSIT_STALE_KEY)).value) || 30));
      const cutoff = sql`(${s.to ? sql`${s.to}::date` : sql`current_date`} - ${days}::int)`;
      const rows = sql`SELECT r.*, a.branch_id, a.doc_date FROM bizcity_transfer_reconciliation(${s.tenantId}, ${cutoff} - 730, ${cutoff}) r
          JOIN accounting_events a ON a.tenant_id = ${s.tenantId} AND a.doc_key = r.out_doc_key`;
      return sqlCounts(trx,
        sql`SELECT count(*)::int AS n FROM (${rows}) x WHERE x.doc_date <= ${cutoff} ${branchCond(s, 'x')}`,
        sql`SELECT b.code || ':' || x.out_doc_key || ':con ' || trim(to_char(x.pending_qty, 'FM999999999990.####')) AS key, count(*) OVER ()::int AS total
              FROM (${rows}) x JOIN branches b ON b.id = x.branch_id
             WHERE x.doc_date <= ${cutoff} AND x.pending_qty > 0 ${branchCond(s, 'x')}
             ORDER BY x.doc_date, x.out_doc_key LIMIT ${SAMPLE}`);
    },
  },
  // [2026-12-19 07:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — P0: INTERNAL_UNIT_UNRESOLVED (L3, error — khoá kỳ bị chặn, R-DIAG-4); chỉ khi chính sách đơn vị công nợ là mapping
  {
    code: 'INTERNAL_UNIT_UNRESOLVED', closeRef: 'PC-008', layer: 'L3', level: 'error', scoped: true,
    remedy: {
      steps: [
        { text: 'Khai đơn vị công nợ nội bộ cho chi nhánh trong mẫu (hoặc cho cấp cha của nó) ở Cơ cấu tổ chức, đúng ngày hiệu lực', screen: SCREENS.DM02, role: 'vitri_ke_toan_truong' },
        { text: 'Tính lại giá vốn tháng đó', screen: SCREENS.ACC49, role: 'vitri_ke_toan_truong' },
      ],
      owner: 'vitri_ke_toan_truong', verify: { code: 'INTERNAL_UNIT_UNRESOLVED' },
      forbid: ['Không coi hai chi nhánh chưa khai là cùng đơn vị', 'Không lập phiếu tay vào tài khoản nội bộ thay cho phiếu chuyển'],
    },
    title: 'Dòng chuyển kho giữa hai chi nhánh xác định được đơn vị công nợ nội bộ của cả hai bên',
    fix: 'Đơn vị đã bật chính sách đơn vị công nợ theo ánh xạ (bizcity.ke_toan.internal_unit_boundary = mapping) mà một bên chưa thuộc đơn vị công nợ nào tại ngày đầu xuất: phiếu giá vốn tháng không định khoản dòng đó (unresolvedUnits). Khai ánh xạ rồi tính lại.',
    run: async (trx, s) => {
      const pol = await internalUnitPolicy(trx, s.tenantId, s.to ?? new Date().toISOString().slice(0, 10));
      if (pol.policy !== 'mapping') return { examined: 0, count: 0, sample: [] };
      const rows = sql`SELECT m.branch_id, m.event_id, cb.id AS cid, ${TRANSFER_REF_DATE} AS d
          FROM inventory_movements m ${TRANSFER_COUNTER_JOIN}
         WHERE m.tenant_id = ${s.tenantId} AND m.kind IN ('transfer_out', 'transfer_in') AND m.qty <> 0 AND cb.id IS NOT NULL
           ${branchCond(s, 'm')} ${s.from ? sql`AND m.doc_date >= ${s.from}` : sql``} ${s.to ? sql`AND m.doc_date <= ${s.to}` : sql``}`;
      return sqlCounts(trx,
        sql`SELECT count(DISTINCT x.event_id)::int AS n FROM (${rows}) x WHERE x.d >= ${pol.validFrom}::date`,
        sql`SELECT b.code || ':' || to_char(x.d, 'YYYY-MM-DD') || ':' || c.reason || ':' || a.doc_key AS key, count(*) OVER ()::int AS total
              FROM (SELECT DISTINCT branch_id, event_id, cid, d FROM (${rows}) y WHERE y.d >= ${pol.validFrom}::date) x
              CROSS JOIN LATERAL bizcity_internal_pair_classify(${s.tenantId}, x.branch_id, x.cid, x.d) c
              JOIN branches b ON b.id = x.branch_id JOIN accounting_events a ON a.id = x.event_id
             WHERE c.state = 'unresolved'
             ORDER BY x.d, a.doc_key LIMIT ${SAMPLE}`);
    },
  },
  // [2026-12-19 10:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — P0: INTERNAL_UNIT_DECISION_DRIFT (L3, error — khoá kỳ bị chặn); bút toán đã ghi theo một quyết định mà chính sách / ánh xạ / ngày xuất gốc nay cho kết quả khác
  {
    code: 'INTERNAL_UNIT_DECISION_DRIFT', closeRef: 'PC-008', layer: 'L3', level: 'error', scoped: true,
    remedy: {
      steps: [
        { text: 'Mở phiếu trong mẫu, so đơn vị công nợ lúc ghi sổ với khai báo hiện nay', screen: SCREENS.ACC14, role: 'vitri_ke_toan_tong_hop' },
        { text: 'Khai báo đúng thì định khoản lại phiếu (hệ thống đảo bút toán cũ rồi ghi bản mới); khai báo sai thì sửa khai báo', screen: SCREENS.ACC14, role: 'vitri_ke_toan_truong' },
      ],
      owner: 'vitri_ke_toan_truong', verify: { code: 'INTERNAL_UNIT_DECISION_DRIFT' },
      forbid: ['Không lập phiếu tay để chuyển số giữa tài khoản đang chuyển và tài khoản nội bộ'],
    },
    title: 'Phiếu chuyển kho, chuyển tiền đã ghi sổ đúng đơn vị công nợ nội bộ theo khai báo tại ngày nghiệp vụ',
    fix: 'Phiếu ghi sổ trước khi khai lùi ngày chính sách / ánh xạ, hoặc đầu nhận tới trước đầu xuất: tài khoản đã chọn không còn khớp quyết định tại ngày xuất gốc. Định khoản lại phiếu.',
    run: async (trx, s) => {
      const pol = await internalUnitPolicy(trx, s.tenantId, s.to ?? new Date().toISOString().slice(0, 10));
      if (pol.policy !== 'mapping') return { examined: 0, count: 0, sample: [] };
      const rows = sql`SELECT a.id, a.branch_id, a.doc_key, a.unit_decision ->> 'state' AS was, (a.unit_decision ->> 'fromBranchId')::bigint AS f, (a.unit_decision ->> 'toBranchId')::bigint AS t,
            COALESCE((SELECT min(e2.doc_date) FROM accounting_events e2 WHERE e2.tenant_id = a.tenant_id AND e2.doc_type = 'transfer' AND e2.status <> 'cancelled'
                AND NULLIF(a.payload #>> '{extra,transferGroup}', '') IS NOT NULL AND e2.payload #>> '{extra,transferGroup}' = a.payload #>> '{extra,transferGroup}'
                AND COALESCE(e2.payload ->> 'leg', '') <> 'in'), a.doc_date) AS d
          FROM accounting_events a
         WHERE a.tenant_id = ${s.tenantId} AND a.status = 'posted' AND a.unit_decision IS NOT NULL AND a.doc_type IN ('transfer', 'cash_transfer')
           AND EXISTS (SELECT 1 FROM ledger_entries le WHERE le.event_id = a.id AND le.status = 'posted' AND NOT le.is_reversal AND le.doc_type <> 'cogs') -- bút toán giá vốn trên phiếu tính theo quyết định lúc tính giá, không trôi (21/12)
           ${s.branchId ? sql`AND a.branch_id = ${s.branchId}` : sql``} ${s.from ? sql`AND a.doc_date >= ${s.from}` : sql``} ${s.to ? sql`AND a.doc_date <= ${s.to}` : sql``}`;
      return sqlCounts(trx,
        sql`SELECT count(*)::int AS n FROM (${rows}) x WHERE x.d >= ${pol.validFrom}::date`,
        sql`SELECT b.code || ':' || to_char(x.d, 'YYYY-MM-DD') || ':' || x.was || '→' || c.state || ':' || x.doc_key AS key, count(*) OVER ()::int AS total
              FROM (${rows}) x CROSS JOIN LATERAL bizcity_internal_pair_classify(${s.tenantId}, x.f, x.t, x.d) c JOIN branches b ON b.id = x.branch_id
             WHERE x.d >= ${pol.validFrom}::date AND c.state <> x.was ORDER BY x.d, x.doc_key LIMIT ${SAMPLE}`);
    },
  },
];