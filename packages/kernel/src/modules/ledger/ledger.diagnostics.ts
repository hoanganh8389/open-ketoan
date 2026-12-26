// @bizcity-layer K kernel/ledger
// [2026-11-10 09:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-032 — B2c-2 (S032-35): phép kiểm trỏ điều kiện khoá sổ closeRef (RULE-SELF-DIAGNOSTICS §2b, PHASE-032 · 70 §3a)
// [2026-11-02 07:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-022 — W1: remedy có cấu trúc cho từng kiểm (bizcity_remedy@1, R-FIX-1).
// [2026-10-30 10:29 AM Johnny Chu - Chu Hoàng Anh] PHASE-003 — tự chẩn đoán L1 / L3, diagnostic_runs, khoá kỳ chặn khi sổ lỗi (PHASES 2.10).
// [2026-10-30 07:06 PM Johnny Chu - Chu Hoàng Anh] PHASE-004 — một cửa ghi sổ: eventStore cho phiếu tay, kết chuyển, khấu hao, giá vốn.
// [2026-10-30 09:03 PM Johnny Chu - Chu Hoàng Anh] PHASE-005 — chính sách kế toán có phiên bản + ngày hiệu lực (ADR-0009).
// [2026-10-31 08:34 PM Johnny Chu - Chu Hoàng Anh] PHASE-012 — LEDGER_TRIGGERS hiểu schema như DG-DB-2: trigger chỉ đọc trên khung nhìn bizcity_read.* (0043)
// [2026-11-01 04:39 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — dời từ apps/api/src/modules/ledger/ledger.diagnostics.ts sang packages/kernel (@bizcity/kernel, D010-7 chặng 3); import Platform qua @bizcity/platform
/**
 * Kiểm toàn vẹn sổ của Kernel (L3) và lớp bảo vệ sổ (L1) — đăng ký vào bộ chẩn đoán của Platform (modules/system/diagnostics.ts)
 * lúc lắp ráp. SQL chép từ lane diagnostics của bộ kiểm chuẩn (tests/conformance/diagnostics/ledger.diag.mjs, install.diag.mjs),
 * thêm điều kiện đơn vị + khoảng ngày + chi nhánh. Đổi một bên thì đổi bên kia: SC-DIAG-1 kiểm hai nơi cùng bộ mã (R-DIAG-9).
 *
 * Ngày xét: bút toán theo posting_date, sự việc theo doc_date (= ngày hạch toán, bizcity_ledger_intake@1 §3).
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { sql, type RawBuilder } from 'kysely';
import { MIGRATIONS_DIR } from '@bizcity/platform/db/paths';
import { sqlCounts, type DiagCheck, type DiagScope } from '@bizcity/platform/system/diagnostics';
import { internalUnitPolicy } from '../posting/internal-unit.js';
import { SCREENS, STOP_THE_LINE_STEP } from '@ketoan/contracts';
const SAMPLE = 20;
/** Sự việc Kernel tự sinh (kết chuyển, giá vốn, khấu hao): ghi sổ qua eventStore (PHASES 2.1). */
const INTERNAL = ['closing', 'cogs', 'depreciation'];
/** Phiếu kho tổng tiền 0 (chuyển kho, điều chỉnh kho) không có bút toán: giá trị ghi ở phiếu giá vốn tháng — không phải lỗi. */
const STOCK_ZERO = ['transfer', 'stock_adjustment'];

/** Điều kiện đơn vị + phạm vi trên bảng alias `t` có cột ngày `date` và (tuỳ) cột chi nhánh. */
// [2026-11-10 10:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-029 — S029-25 đợt 1: các lần người lập tự duyệt (dấu workflow.sod.self_approve trong notes.audit[] của bằng chứng)
/** Một dòng mỗi lần tự duyệt trong kỳ: key = <loại>:<mã chứng từ>. notes.audit lớn bị lược thành đối tượng {omitted} → bỏ qua. */
function selfApproved(s: DiagScope): RawBuilder<unknown> {
  const notes = sql`a.after_data->'notes'->'audit'`;
  return sql`(SELECT (n->>'objectType') || ':' || coalesce(n->>'objectId', '?') AS key, a.created_at
      FROM audit_logs a CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(${notes}) = 'array' THEN ${notes} ELSE '[]'::jsonb END) n
     WHERE a.tenant_id = ${s.tenantId} AND a.result_ok AND n->>'action' = 'workflow.sod.self_approve'
       ${s.from ? sql`AND a.created_at::date >= ${s.from}::date` : sql``} ${s.to ? sql`AND a.created_at::date <= ${s.to}::date` : sql``})`;
}

function scoped(s: DiagScope, t: string, date: string, branch: string | null = 'branch_id'): RawBuilder<boolean> {
  const parts: RawBuilder<unknown>[] = [sql`${sql.ref(`${t}.tenant_id`)} = ${s.tenantId}`];
  if (s.from) parts.push(sql`${sql.ref(`${t}.${date}`)} >= ${s.from}`);
  if (s.to) parts.push(sql`${sql.ref(`${t}.${date}`)} <= ${s.to}`);
  if (s.branchId && branch) parts.push(sql`${sql.ref(`${t}.${branch}`)} = ${s.branchId}`);
  return sql<boolean>`(${sql.join(parts, sql` AND `)})`;
}

const internal = sql.join(INTERNAL);
/** POLICY_VERSION: phạm vi + điều kiện sai — câu SQL cố định, không ghép giá trị (cùng chữ với lane DG-POL-1). */
const policyScope = sql<boolean>`NOT e.is_reversal AND a.source_system <> 'manual'
             AND e.created_at >= (SELECT min(p.created_at) FROM posting_policy_versions p WHERE p.tenant_id = e.tenant_id)`;
const policyBad = sql<boolean>`(e.policy_version IS NULL OR NOT EXISTS (
               SELECT 1 FROM posting_policy_versions v
                WHERE v.tenant_id = e.tenant_id AND v.version = e.policy_version AND v.effective_from <= e.posting_date
                  AND NOT EXISTS (SELECT 1 FROM posting_policy_versions v2
                                   WHERE v2.tenant_id = e.tenant_id AND v2.effective_from <= e.posting_date AND v2.created_at <= e.created_at
                                     AND (v2.effective_from, v2.version) > (v.effective_from, v.version))))`;
const valued = sql<boolean>`NOT (a.total = 0 AND a.doc_type IN (${sql.join(STOCK_ZERO)}))`;
/** Sự việc `a` có bút toán hiệu lực phát sinh trên tài khoản thuế GTGT đầu vào của đơn vị (loại thuế đầu vào + ngầm định tax_input, tax_input_fixed_asset — NT-DM-012). */
const inputTaxPosted = sql<boolean>`EXISTS (SELECT 1 FROM ledger_entries e JOIN ledger_lines l ON l.entry_id = e.id
  WHERE e.event_id = a.id AND e.status = 'posted' AND NOT e.is_reversal AND l.debit <> l.credit
    AND l.account_code IN (SELECT tc.account_code FROM tax_codes tc WHERE tc.tenant_id = a.tenant_id AND tc.direction = 'input' AND tc.account_code IS NOT NULL
                           UNION SELECT d.account_code FROM posting_defaults d WHERE d.tenant_id = a.tenant_id AND d.key IN ('tax_input', 'tax_input_fixed_asset')))`;

// [2026-11-06 10:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-029 — E6: cặp (thuế đầu vào trên sổ, thuế trên sổ hoá đơn) của từng sự việc đã ghi sổ có hoá đơn
/** Mỗi sự việc trong phạm vi có cả bút toán thuế đầu vào và hoá đơn đầu vào còn hiệu lực: `so` = thuế ròng trên sổ, `hd` = thuế ròng trên hoá đơn. */
const vatInputPairs = (s: DiagScope) => sql`
  SELECT a.doc_key, a.doc_date, so.amt AS so, hd.amt AS hd
    FROM accounting_events a
    JOIN (SELECT e.event_id, sum(l.debit - l.credit) AS amt
            FROM ledger_entries e JOIN ledger_lines l ON l.entry_id = e.id
           WHERE e.tenant_id = ${s.tenantId}
             AND l.account_code IN (SELECT tc.account_code FROM tax_codes tc WHERE tc.tenant_id = ${s.tenantId} AND tc.direction = 'input' AND tc.account_code IS NOT NULL
                                    UNION SELECT d.account_code FROM posting_defaults d WHERE d.tenant_id = ${s.tenantId} AND d.key IN ('tax_input', 'tax_input_fixed_asset'))
           GROUP BY e.event_id) so ON so.event_id = a.id
    JOIN (SELECT i.event_id, sum(i.total_tax * i.sign) AS amt FROM tax_invoices i
           WHERE i.tenant_id = ${s.tenantId} AND i.direction = 'input' AND i.status IN ('valid', 'adjusted')
           GROUP BY i.event_id) hd ON hd.event_id = a.id
   WHERE ${scoped(s, 'a', 'doc_date')} AND a.status = 'posted'`;

export const LEDGER_DIAGNOSTICS: DiagCheck[] = [
  {
    code: 'LEDGER_BALANCED', closeRef: 'PC-016', layer: 'L3', level: 'error', scoped: true,
    remedy: { steps: [STOP_THE_LINE_STEP, { text: 'Trigger cân Nợ = Có đã bị vượt: kiểm LEDGER_TRIGGERS', role: 'operator' }], owner: 'core_team', verify: { code: 'LEDGER_BALANCED' }, stopTheLine: true },
    title: 'Mỗi bút toán: tổng Nợ = tổng Có',
    fix: 'Bút toán lệch làm sai bảng cân đối. Trigger cân Nợ = Có đã bị vượt qua — báo nhóm Lõi, không tự sửa sổ.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM ledger_entries e WHERE ${scoped(s, 'e', 'posting_date')}`,
      sql`SELECT e.entry_no AS key, count(*) OVER ()::int AS total
            FROM ledger_entries e JOIN ledger_lines l ON l.entry_id = e.id
           WHERE ${scoped(s, 'e', 'posting_date')}
           GROUP BY e.id, e.entry_no HAVING sum(l.debit) <> sum(l.credit)
           ORDER BY e.id LIMIT ${SAMPLE}`),
  },
  {
    code: 'LEDGER_BALANCES_DAILY', closeRef: 'PC-016', layer: 'L3', level: 'error', scoped: true,
    remedy: { steps: [STOP_THE_LINE_STEP, { text: 'Không khoá kỳ khi còn lỗi này', role: 'vitri_ke_toan_truong' }, { text: 'Nhóm Lõi dựng lại số dư ngày từ dòng sổ', role: 'core_team' }], owner: 'core_team', verify: { code: 'LEDGER_BALANCES_DAILY' }, stopTheLine: true, forbid: ['Không sửa tay bảng số dư'] },
    title: 'Số dư ngày (ledger_balances_daily) = tổng dòng sổ theo chi nhánh, tài khoản, ngày',
    fix: 'Báo cáo đọc số dư ngày sẽ lệch sổ chi tiết. Dựng lại số dư ngày bằng lệnh của nhóm Lõi (ngoại lệ RULE-LEDGER), có bằng chứng.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM (SELECT DISTINCT l.branch_id, l.account_code, l.posting_date FROM ledger_lines l WHERE ${scoped(s, 'l', 'posting_date')}) x`,
      sql`WITH l AS (SELECT l.branch_id, l.account_code, l.posting_date, sum(l.debit) d, sum(l.credit) c FROM ledger_lines l
                      WHERE ${scoped(s, 'l', 'posting_date')} GROUP BY 1, 2, 3),
               b AS (SELECT b.branch_id, b.account_code, b.posting_date, sum(b.debit) d, sum(b.credit) c FROM ledger_balances_daily b
                      WHERE ${scoped(s, 'b', 'posting_date')} GROUP BY 1, 2, 3)
          SELECT concat_ws(':', branch_id, account_code, posting_date) AS key, count(*) OVER ()::int AS total
            FROM l FULL JOIN b USING (branch_id, account_code, posting_date)
           WHERE coalesce(l.d, 0) <> coalesce(b.d, 0) OR coalesce(l.c, 0) <> coalesce(b.c, 0)
           LIMIT ${SAMPLE}`),
  },
  {
    code: 'LEDGER_REVERSED_ONCE', closeRef: 'PC-002', layer: 'L3', level: 'error', scoped: true,
    remedy: { steps: [STOP_THE_LINE_STEP, { text: 'Mở chứng từ theo số bút toán trong mẫu, xem nhật ký định khoản', screen: SCREENS.ACC14 }], owner: 'core_team', verify: { code: 'LEDGER_REVERSED_ONCE' }, stopTheLine: true },
    title: 'Bút toán đã đảo có đúng một bút toán đảo; bút toán đảo trỏ về bút toán đã đảo',
    fix: 'Đảo hai lần hoặc đảo trỏ sai làm số phát sinh bị trừ thừa / thiếu. Báo nhóm Lõi kèm số bút toán.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM ledger_entries e WHERE ${scoped(s, 'e', 'posting_date')} AND (e.status = 'reversed' OR e.reverses_entry_id IS NOT NULL)`,
      sql`SELECT key, count(*) OVER ()::int AS total FROM (
            SELECT e.entry_no AS key FROM ledger_entries e
             WHERE ${scoped(s, 'e', 'posting_date')} AND e.status = 'reversed'
               AND (SELECT count(*) FROM ledger_entries r WHERE r.reverses_entry_id = e.id) <> 1
            UNION ALL
            SELECT r.entry_no FROM ledger_entries r LEFT JOIN ledger_entries o ON o.id = r.reverses_entry_id
             WHERE ${scoped(s, 'r', 'posting_date')} AND r.reverses_entry_id IS NOT NULL AND (o.id IS NULL OR o.status <> 'reversed')
          ) x LIMIT ${SAMPLE}`),
  },
  {
    code: 'LEDGER_ORPHAN', closeRef: 'PC-016', layer: 'L3', level: 'error', scoped: true,
    remedy: { steps: [STOP_THE_LINE_STEP, { text: 'Lập biên bản với ban kiểm soát kèm số bút toán trong mẫu', role: 'owner' }], owner: 'core_team', verify: { code: 'LEDGER_ORPHAN' }, stopTheLine: true, forbid: ['Không xoá bút toán'] },
    title: 'Mọi bút toán trỏ về một sự việc (accounting_events) có thật',
    fix: 'Bút toán không có sự việc thì không truy được chứng từ gốc, không đảo đúng được khi sửa. Báo nhóm Lõi (câu 1: không sự việc, không bút toán).',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM ledger_entries e WHERE ${scoped(s, 'e', 'posting_date')}`,
      sql`SELECT e.entry_no AS key, count(*) OVER ()::int AS total FROM ledger_entries e
           WHERE ${scoped(s, 'e', 'posting_date')}
             AND (e.event_id IS NULL OR NOT EXISTS (SELECT 1 FROM accounting_events a WHERE a.id = e.event_id))
           LIMIT ${SAMPLE}`),
  },
  {
    code: 'EVENT_POSTED_VERSION', closeRef: 'PC-002', layer: 'L3', level: 'error', scoped: true,
    remedy: { steps: [STOP_THE_LINE_STEP, { text: 'Định khoản lại chứng từ trong mẫu ở Định khoản tự động (bút toán cũ ghi số âm, ghi bút toán mới)', screen: SCREENS.ACC14, role: 'vitri_ke_toan_tong_hop' }, { text: 'Còn lỗi sau khi định khoản lại: gửi nhóm Lõi mã tra cứu' }], owner: 'vitri_ke_toan_tong_hop', verify: { code: 'EVENT_POSTED_VERSION' }, stopTheLine: true },
    title: 'Sự việc đã ghi sổ có posted_version = version',
    fix: 'Sổ đang phản ánh phiên bản cũ của chứng từ. Định khoản lại chứng từ ở ACC14 (Chờ định khoản) hoặc gửi lại bản mới nhất.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM accounting_events a WHERE ${scoped(s, 'a', 'doc_date')} AND a.status = 'posted' AND a.doc_type NOT IN (${internal})`,
      sql`SELECT a.doc_key AS key, count(*) OVER ()::int AS total FROM accounting_events a
           WHERE ${scoped(s, 'a', 'doc_date')} AND a.status = 'posted' AND a.doc_type NOT IN (${internal})
             AND a.posted_version IS DISTINCT FROM a.version
           LIMIT ${SAMPLE}`),
  },
  {
    code: 'EVENT_HAS_ENTRY', closeRef: 'PC-002', layer: 'L3', level: 'warn', scoped: true,
    remedy: { steps: [{ text: 'Mở chứng từ trong mẫu ở Định khoản tự động, xem nhật ký định khoản', screen: SCREENS.ACC14 }, { text: 'Định khoản lại', screen: SCREENS.ACC14, role: 'vitri_ke_toan_tong_hop' }, { text: 'Lặp lại: báo nhóm Lõi kèm mã tra cứu' }], owner: 'vitri_ke_toan_tong_hop', verify: { code: 'EVENT_HAS_ENTRY' } },
    title: 'Sự việc đã ghi sổ có ít nhất một bút toán hiệu lực',
    fix: 'Chứng từ báo "đã ghi sổ" nhưng không còn bút toán hiệu lực (vd mọi dòng tiền bằng 0, hoặc đã đảo hết). Mở chứng từ ở ACC14 để xem. Không tính phiếu chuyển kho / điều chỉnh kho tổng tiền 0: giá trị của chúng ghi ở phiếu giá vốn tháng.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM accounting_events a WHERE ${scoped(s, 'a', 'doc_date')} AND a.status = 'posted' AND ${valued}`,
      sql`SELECT a.doc_key AS key, count(*) OVER ()::int AS total FROM accounting_events a
           WHERE ${scoped(s, 'a', 'doc_date')} AND a.status = 'posted' AND ${valued}
             AND NOT EXISTS (SELECT 1 FROM ledger_entries e WHERE e.event_id = a.id AND e.status = 'posted' AND NOT e.is_reversal)
           LIMIT ${SAMPLE}`),
  },
  {
    code: 'EVENT_PENDING_AGE', closeRef: 'PC-003', layer: 'L3', level: 'warn', scoped: true,
    remedy: { steps: [{ text: 'Mở Định khoản tự động, thẻ Chờ / Lỗi', screen: SCREENS.ACC14 }, { text: 'Xem trước bút toán; thiếu cấu hình thì bổ sung lý do / tài khoản', screen: SCREENS.ACC18, role: 'vitri_ke_toan_truong' }, { text: 'Định khoản, hoặc huỷ có lý do (nguồn báo xoá thì huỷ)', screen: SCREENS.ACC14, role: 'vitri_ke_toan_tong_hop' }], owner: 'vitri_ke_toan_tong_hop', verify: { code: 'EVENT_PENDING_AGE' } },
    title: 'Không có sự việc chờ định khoản / lỗi quá 3 ngày',
    fix: 'Chứng từ chưa vào sổ thì báo cáo thiếu số. Xử lý ở ACC14 (Chờ định khoản): sửa thiếu sót rồi định khoản, hoặc huỷ.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM accounting_events a WHERE ${scoped(s, 'a', 'doc_date')} AND a.status IN ('pending', 'error')`,
      sql`SELECT a.doc_key AS key, count(*) OVER ()::int AS total FROM accounting_events a
           WHERE ${scoped(s, 'a', 'doc_date')} AND a.status IN ('pending', 'error') AND a.received_at < now() - interval '3 days'
           ORDER BY a.received_at LIMIT ${SAMPLE}`),
  },
  {
    // [2026-10-31 05:07 PM Johnny Chu - Chu Hoàng Anh] R-REV — TAX_INPUT_NO_INVOICE (K0, chỉ đọc): thuế đầu vào đã vào sổ mà chưa có hoá đơn quá 30 ngày (REVIEW-2026-10-31-THUY việc h, bước 1).
    // Tài khoản thuế đầu vào lấy từ cấu hình của đơn vị (loại thuế đầu vào + ngầm định tax_input), không viết số tài khoản.
    code: 'TAX_INPUT_NO_INVOICE', closeRef: 'PC-011', layer: 'L3', level: 'warn', scoped: true,
    remedy: { steps: [{ text: 'Mở Bổ sung thông tin thuế, lọc "Chưa có hoá đơn"', screen: SCREENS.ACC78 }, { text: 'Có hoá đơn: nhập số / ký hiệu / ngày, rồi định khoản lại', screen: SCREENS.ACC78, role: 'vitri_ke_toan_tong_hop' }, { text: 'Không có hoá đơn: báo kế toán trưởng, bỏ đánh dấu được khấu trừ', screen: SCREENS.ACC78, role: 'vitri_ke_toan_truong' }], owner: 'vitri_ke_toan_tong_hop', verify: { code: 'TAX_INPUT_NO_INVOICE' } },
    title: 'Thuế GTGT đầu vào đã ghi sổ có hoá đơn trong sổ hoá đơn (chờ hoá đơn không quá 30 ngày)',
    fix: 'Phiếu mua chưa có số hoá đơn mà thuế đã vào tài khoản thuế đầu vào: bảng kê mua vào sẽ thiếu so với sổ. Nhận hoá đơn thì nhập số / ký hiệu / ngày hoá đơn vào phiếu (sổ hoá đơn tự ghi). Quá hạn mà không có hoá đơn: báo kế toán trưởng — thuế chưa đủ điều kiện khấu trừ.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM accounting_events a WHERE ${scoped(s, 'a', 'doc_date')} AND a.status = 'posted' AND ${inputTaxPosted}`,
      sql`SELECT a.doc_key AS key, count(*) OVER ()::int AS total FROM accounting_events a
           WHERE ${scoped(s, 'a', 'doc_date')} AND a.status = 'posted' AND ${inputTaxPosted} AND a.doc_date < current_date - 30
             AND NOT EXISTS (SELECT 1 FROM tax_invoices i WHERE i.event_id = a.id)
           ORDER BY a.doc_date LIMIT ${SAMPLE}`),
  },
  // [2026-11-06 10:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-029 — E6 đợt 1 (S029-13, 30 §6): sổ đăng ký đối chiếu — VAT_INPUT_INVOICE_MATCH, LEDGER_ROUNDING thay mục 3 / 5 chạy tay của doi-chieu-ke-toan.sql
  {
    // Cộng ròng mọi bút toán của sự việc (gốc bị đảo + bút toán đảo triệt tiêu nhau) → số thuế hiện hành trên sổ; hoá đơn thay thế / huỷ không tính.
    code: 'VAT_INPUT_INVOICE_MATCH', closeRef: 'PC-011', layer: 'L3', level: 'warn', scoped: true,
    remedy: { steps: [{ text: 'Mở Bổ sung thông tin thuế, tìm chứng từ trong mẫu', screen: SCREENS.ACC78 }, { text: 'Thuế trên hoá đơn đúng: sửa chứng từ (dòng thuế / loại thuế) rồi định khoản lại', screen: SCREENS.ACC14, role: 'vitri_ke_toan_tong_hop' }, { text: 'Thuế trên sổ đúng: sửa số thuế của hoá đơn trong sổ hoá đơn', screen: SCREENS.ACC78, role: 'vitri_ke_toan_tong_hop' }], owner: 'vitri_ke_toan_tong_hop', verify: { code: 'VAT_INPUT_INVOICE_MATCH' }, forbid: ['Không lập phiếu kế toán tay vào tài khoản thuế để làm khớp số'] },
    title: 'Thuế GTGT đầu vào trên sổ khớp thuế trên sổ hoá đơn của cùng chứng từ (lệch không quá 0,5 đồng)',
    fix: 'Chứng từ đã có hoá đơn nhưng số thuế đầu vào ghi sổ khác số thuế trên hoá đơn: bảng kê mua vào và tài khoản thuế đầu vào không cùng một số. Thường do sửa số thuế ở một bên mà không sửa bên kia, hoặc chọn sai loại thuế trên dòng.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM (${vatInputPairs(s)}) x`,
      sql`SELECT x.doc_key AS key, count(*) OVER ()::int AS total FROM (${vatInputPairs(s)}) x
           WHERE abs(x.so - x.hd) > 0.5 ORDER BY x.doc_date, x.doc_key LIMIT ${SAMPLE}`),
  },
  {
    code: 'LEDGER_ROUNDING', closeRef: 'PC-016', layer: 'L3', level: 'warn', scoped: true,
    remedy: { steps: [{ text: 'Mở chứng từ của bút toán trong mẫu, làm tròn đơn giá / thành tiền về đồng ở nguồn', screen: SCREENS.ACC14, role: 'vitri_ke_toan_tong_hop' }, { text: 'Nguồn ngoài (POS, kết nối) gửi số lẻ xu: báo người tích hợp làm tròn trước khi gửi' }], owner: 'vitri_ke_toan_tong_hop', verify: { code: 'LEDGER_ROUNDING' } },
    title: 'Dòng sổ cái ghi số tiền tròn đồng (sổ ghi đồng Việt Nam)',
    fix: 'Dòng sổ có số lẻ dưới một đồng: tổng trên báo cáo, tờ khai và bảng kê lệch nhau vài đồng sau khi cộng. Làm tròn ở chứng từ nguồn rồi định khoản lại; không làm tròn bằng phiếu tay.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id WHERE ${scoped(s, 'e', 'posting_date')}`,
      sql`SELECT e.entry_no AS key, count(*) OVER ()::int AS total FROM ledger_entries e
           WHERE ${scoped(s, 'e', 'posting_date')}
             AND EXISTS (SELECT 1 FROM ledger_lines l WHERE l.entry_id = e.id AND (l.debit <> round(l.debit) OR l.credit <> round(l.credit)))
           ORDER BY e.posting_date, e.entry_no LIMIT ${SAMPLE}`),
  },
  {
    // ADR-0009, C-9: bút toán dựng theo luật định khoản ghi đúng phiên bản chính sách áp cho ngày hạch toán.
    code: 'POLICY_VERSION', closeRef: 'PC-002', layer: 'L3', level: 'warn', scoped: true,
    remedy: { steps: [{ text: 'Định khoản lại chứng từ trong mẫu', screen: SCREENS.ACC14, role: 'vitri_ke_toan_tong_hop' }, { text: 'Báo nhóm Lõi: có đường định khoản không đọc chính sách theo ngày hạch toán' }], owner: 'vitri_ke_toan_tong_hop', verify: { code: 'POLICY_VERSION' } },
    title: 'Bút toán định khoản theo luật ghi đúng phiên bản chính sách kế toán của ngày hạch toán',
    fix: 'Bút toán thiếu policy_version hoặc theo bản không áp cho ngày hạch toán của nó: có đường định khoản không đi loadPostingConfig({ asOf }). Định khoản lại chứng từ ở ACC14 và báo nhóm Lõi (ADR-0009).',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM ledger_entries e JOIN accounting_events a ON a.id = e.event_id
           WHERE ${scoped(s, 'e', 'posting_date')} AND ${policyScope}`,
      sql`SELECT e.entry_no AS key, count(*) OVER ()::int AS total FROM ledger_entries e JOIN accounting_events a ON a.id = e.event_id
           WHERE ${scoped(s, 'e', 'posting_date')} AND ${policyScope} AND ${policyBad}
           ORDER BY e.id LIMIT ${SAMPLE}`),
  },
  {
    code: 'INTERNAL_EVENT_VERSION', closeRef: 'PC-002', layer: 'L3', level: 'warn', scoped: true,
    remedy: { steps: [{ text: 'Chạy lại kết chuyển / tính giá vốn / khấu hao của kỳ trong mẫu', screen: SCREENS.ACC6, role: 'vitri_ke_toan_truong' }, { text: 'Còn lỗi: báo nhóm Lõi kèm mã tra cứu' }], owner: 'vitri_ke_toan_truong', verify: { code: 'INTERNAL_EVENT_VERSION' } },
    title: 'Sự việc nội bộ (kết chuyển, giá vốn, khấu hao) có posted_version = version',
    fix: 'Sự việc nội bộ đã vào sổ mà posted_version lệch phiên bản: có đường ghi không đi eventStore.markPosted() (R-LEDGER-4). Chạy lại kết chuyển / tính giá vốn / khấu hao của kỳ đó và báo nhóm Lõi.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM accounting_events a WHERE ${scoped(s, 'a', 'doc_date')} AND a.status = 'posted' AND a.doc_type IN (${internal})`,
      sql`SELECT a.doc_key AS key, count(*) OVER ()::int AS total FROM accounting_events a
           WHERE ${scoped(s, 'a', 'doc_date')} AND a.status = 'posted' AND a.doc_type IN (${internal})
             AND a.posted_version IS DISTINCT FROM a.version
           LIMIT ${SAMPLE}`),
  },
  // [2026-11-05 08:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-029 — W1: ba mã chẩn đoán truy vết chứng từ gốc (DOC-01 / DOC-03 / DOC-04), mức warn — dữ liệu cũ có thể thiếu event_version; lane SQL DG-DOC-1..3
  {
    code: 'ENTRY_NO_VERSION', closeRef: 'PC-002', layer: 'L3', level: 'warn', scoped: true,
    remedy: { steps: [{ text: 'Mở chứng từ trong mẫu ở Định khoản tự động, định khoản lại để bút toán mới mang phiên bản chứng từ', screen: SCREENS.ACC14, role: 'vitri_ke_toan_tong_hop' }, { text: 'Lặp lại: báo nhóm Lõi kèm mã tra cứu' }], owner: 'vitri_ke_toan_tong_hop', verify: { code: 'ENTRY_NO_VERSION' } },
    title: 'Bút toán gắn sự việc có ghi phiên bản chứng từ đã tạo ra nó (event_version)',
    fix: 'Bút toán không biết nó sinh từ phiên bản nào của chứng từ nên không truy vết đúng phiên bản được (DOC-01 / DOC-03). Thường là bút toán ghi trước khi có cột phiên bản: định khoản lại chứng từ để bút toán mới mang phiên bản. Mọi đường ghi mới phải truyền sourceVersion (SC-DOC-7).',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM ledger_entries e WHERE ${scoped(s, 'e', 'posting_date')} AND e.event_id IS NOT NULL`,
      sql`SELECT e.entry_no AS key, count(*) OVER ()::int AS total FROM ledger_entries e
           WHERE ${scoped(s, 'e', 'posting_date')} AND e.event_id IS NOT NULL AND e.event_version IS NULL
           LIMIT ${SAMPLE}`),
  },
  {
    code: 'ENTRY_VERSION_UNKNOWN', closeRef: 'PC-002', layer: 'L3', level: 'warn', scoped: true,
    remedy: { steps: [{ text: 'Mở chứng từ của bút toán trong mẫu ở Định khoản tự động: phiên bản không còn nội dung lưu', screen: SCREENS.ACC14 }, { text: 'Báo nhóm Lõi kèm mã tra cứu — nội dung phiên bản cũ không được mất (DOC-06)', role: 'owner' }], owner: 'core_team', verify: { code: 'ENTRY_VERSION_UNKNOWN' } },
    title: 'Phiên bản chứng từ của bút toán còn nội dung lưu (hiện hành hoặc ở accounting_event_versions)',
    fix: 'Bút toán trỏ phiên bản chứng từ mà không còn nội dung để xem (không phải bản hiện hành, không có ở accounting_event_versions): lịch sử chứng từ bị mất, không giải thích được vì sao có bút toán này (DOC-03 / DOC-06). Báo nhóm Lõi, không tự sửa.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM ledger_entries e WHERE ${scoped(s, 'e', 'posting_date')} AND e.event_id IS NOT NULL AND e.event_version IS NOT NULL`,
      sql`SELECT e.entry_no AS key, count(*) OVER ()::int AS total FROM ledger_entries e JOIN accounting_events a ON a.id = e.event_id
           WHERE ${scoped(s, 'e', 'posting_date')} AND e.event_version IS NOT NULL AND e.event_version <> a.version
             AND NOT EXISTS (SELECT 1 FROM accounting_event_versions v WHERE v.event_id = a.id AND v.version = e.event_version)
           LIMIT ${SAMPLE}`),
  },
  {
    code: 'EVENT_ENTRIES_STALE', closeRef: 'PC-002', layer: 'L3', level: 'warn', scoped: true,
    remedy: { steps: [{ text: 'Mở chứng từ trong mẫu ở Định khoản tự động, xem nhật ký định khoản và định khoản lại', screen: SCREENS.ACC14, role: 'vitri_ke_toan_tong_hop' }, { text: 'Lặp lại: báo nhóm Lõi kèm mã tra cứu' }], owner: 'vitri_ke_toan_tong_hop', verify: { code: 'EVENT_ENTRIES_STALE' } },
    title: 'Bút toán đang hiệu lực của sự việc đã ghi sổ thuộc đúng phiên bản đã ghi nhận (posted_version)',
    fix: 'Sự việc báo ghi sổ phiên bản N nhưng còn bút toán hiệu lực của phiên bản khác: sổ lẫn hai phiên bản (DOC-04). Định khoản lại chứng từ ở ACC14 để bút toán cũ được đảo.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM accounting_events a WHERE ${scoped(s, 'a', 'doc_date')} AND a.status = 'posted' AND ${valued}`,
      sql`SELECT a.doc_key AS key, count(*) OVER ()::int AS total FROM accounting_events a
           WHERE ${scoped(s, 'a', 'doc_date')} AND a.status = 'posted' AND ${valued} AND a.posted_version IS NOT NULL
             AND EXISTS (SELECT 1 FROM ledger_entries e WHERE e.event_id = a.id AND e.status = 'posted' AND NOT e.is_reversal
                          AND e.event_version IS NOT NULL AND e.event_version <> a.posted_version)
           LIMIT ${SAMPLE}`),
  },
  // [2026-11-09 07:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-004 — S004-15a (D004-13): sửa đầu bút toán NGOÀI ứng dụng = dòng nhật ký của trigger 0089 (_source = db) không có dòng của ứng dụng (_source = app) cùng _txid; level error nên vào bảng kiểm khoá kỳ như mọi lỗi L3
  {
    code: 'LEDGER_HEADER_EDIT_UNATTRIBUTED', closeRef: 'PC-016', layer: 'L3', level: 'error', scoped: true,
    remedy: { steps: [{ text: 'Mở lịch sử chứng từ của bút toán trong mẫu: xem cột đổi, giá trị trước / sau, vai trò và giờ sửa', screen: SCREENS.ACC14 }, { text: 'Hỏi người sửa lý do; sửa sai thì định khoản lại chứng từ để bút toán về đúng nội dung', screen: SCREENS.ACC14, role: 'vitri_ke_toan_truong' }, { text: 'Không khoá kỳ khi còn lỗi này, trừ khi kế toán trưởng ghi lý do', role: 'vitri_ke_toan_truong' }], owner: 'vitri_ke_toan_truong', verify: { code: 'LEDGER_HEADER_EDIT_UNATTRIBUTED' } },
    title: 'Mọi lần sửa đầu bút toán đi qua ứng dụng, hoặc đã được kế toán trưởng xác nhận',
    fix: 'Đầu bút toán (số chứng từ, số hoá đơn, lý do, đối tượng, diễn giải, dấu vân tay, phiên bản sự việc, tên đối tượng) bị UPDATE thẳng bằng SQL, không qua đường E2 của ứng dụng. Mở bút toán trong mẫu, hỏi người sửa (vai trò trong nhật ký), sửa lại nếu sai; kế toán trưởng ghi lý do nếu cần khoá kỳ.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM audit_logs a JOIN ledger_entries e ON e.id::text = a.object_id AND e.tenant_id = a.tenant_id
           WHERE ${scoped(s, 'e', 'posting_date')} AND a.action = 'ledger.entry.header_update' AND a.after_data->>'_source' = 'db'`,
      sql`SELECT x.key, count(*) OVER ()::int AS total FROM (
            SELECT DISTINCT e.entry_no AS key, e.posting_date
              FROM audit_logs a JOIN ledger_entries e ON e.id::text = a.object_id AND e.tenant_id = a.tenant_id
             WHERE ${scoped(s, 'e', 'posting_date')} AND a.action = 'ledger.entry.header_update' AND a.after_data->>'_source' = 'db'
               AND NOT EXISTS (SELECT 1 FROM audit_logs b WHERE b.tenant_id = a.tenant_id AND b.object_id = a.object_id AND b.action = a.action
                                AND b.after_data->>'_source' = 'app' AND b.after_data->>'_txid' = a.after_data->>'_txid')
               -- [2026-11-09 11:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-004 — S004-16 (D004-16): lần đã được kế toán trưởng xác nhận (bằng chứng action core.ledger.header-edit-ack) không còn chặn khoá kỳ
               AND NOT EXISTS (SELECT 1 FROM audit_logs k WHERE k.tenant_id = a.tenant_id AND k.action = 'core.ledger.header-edit-ack' AND k.result_ok
                                AND k.object_id = a.object_id AND k.after_data->'input'->>'txid' = a.after_data->>'_txid')
          ) x ORDER BY x.posting_date, x.key LIMIT ${SAMPLE}`),
  },
  // [2026-11-10 10:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-029 — S029-25 đợt 1 (RV-R1-11, R-WF-17): người lập tự duyệt ghi sổ (sod: warn) — cảnh báo, chưa chặn
  {
    // [2026-11-11 01:45 AM Johnny Chu - Chu Hoàng Anh] PHASE-032 — R-DIAG-10: LEDGER_SELF_APPROVED (S029-25) thiếu closeRef → PC-022, nhắc hằng ngày
    code: 'LEDGER_SELF_APPROVED', closeRef: 'PC-022', cadence: ['day'], stage: 'pre', layer: 'L3', level: 'warn', scoped: true,
    remedy: { steps: [{ text: 'Mở chứng từ trong mẫu, xem người lập và người duyệt; không đúng quy chế thì bỏ duyệt và giao người khác duyệt lại', screen: SCREENS.ACC14 }, { text: 'Khi đơn vị đủ người, đề nghị bật chặn tách nhiệm (người duyệt khác người lập)', role: 'vitri_ke_toan_truong' }], owner: 'vitri_ke_toan_truong', verify: { code: 'LEDGER_SELF_APPROVED' } },
    title: 'Chứng từ ghi sổ được duyệt bởi người khác người lập (tách nhiệm)',
    fix: 'Người lập tự duyệt và ghi sổ chứng từ của mình (mua hàng, phiếu kế toán). Hệ thống chưa chặn (quyết định 2026-11-10), chỉ ghi dấu: kế toán trưởng rà các lần này.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM ${selfApproved(s)} x`,
      sql`SELECT x.key, count(*) OVER ()::int AS total FROM (SELECT DISTINCT ON (y.key) y.key, y.created_at FROM ${selfApproved(s)} y ORDER BY y.key, y.created_at DESC) x
           ORDER BY x.created_at DESC LIMIT ${SAMPLE}`),
  },
  {
    code: 'LEDGER_TRIGGERS', closeRef: 'PC-016', layer: 'L1', level: 'error', scoped: false,
    remedy: { steps: [STOP_THE_LINE_STEP, { text: 'Vận hành chạy lại migration để dựng lại trigger', role: 'operator' }, { text: 'Tra nhật ký CSDL ai / lúc nào tắt trigger, lập biên bản (R-KER-3)', role: 'owner' }, { text: 'Chạy lại toàn bộ tự chẩn đoán L3' }], owner: 'operator', verify: { code: 'LEDGER_TRIGGERS' }, stopTheLine: true },
    title: 'Trigger bảo vệ sổ (chỉ thêm, cân Nợ = Có, chặn TRUNCATE) còn đủ, đang bật và không còn cờ thoát',
    fix: 'Sổ đang mất lớp bảo vệ: có thể sửa / xoá bút toán. Không ghi sổ tiếp; chạy lại migration (db-migrate) và tìm ai đã tắt trigger hoặc đưa lại cờ thoát vào trigger (R-KER-3).',
    async run(trx) {
      const want = await declaredTriggers();
      // [2026-11-08 04:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-004 — S004-12 (D004-9): cột bypass dò trigger còn nhắc cờ thoát allow_ledger_purge (đã gỡ ở 0086); migration sau này vô tình đưa cờ trở lại thì đỏ ngay
      const rows = await sql<{ name: string; table: string; enabled: string; bypass: boolean }>`
        SELECT t.tgname AS name, CASE WHEN n.nspname = 'public' THEN c.relname ELSE n.nspname || '.' || c.relname END AS "table", t.tgenabled AS enabled,
               pg_get_triggerdef(t.oid) LIKE '%allow_ledger_purge%' AS bypass
          FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE NOT t.tgisinternal AND n.nspname NOT IN ('pg_catalog', 'information_schema')`.execute(trx);
      const have = new Map(rows.rows.map((r) => [`${r.table}.${r.name}`, r.enabled]));
      const bad = want.filter((k) => !have.has(k) || have.get(k) === 'D').map((k) => (have.has(k) ? `tắt:${k}` : `thiếu:${k}`));
      for (const r of rows.rows) if (r.bypass) bad.push(`cờ thoát:${r.table}.${r.name}`);
      return { examined: want.length, count: bad.length, sample: bad };
    },
  },
];

let triggerCache: string[] | null = null;

/** `<bảng>.<trigger>` khai trong db/migrations (CREATE TRIGGER … ON …) — cùng cách đọc với DG-DB-2; bảng ngoài public ghi `schema.bảng`. */
async function declaredTriggers(): Promise<string[]> {
  if (triggerCache) return triggerCache;
  // [2026-11-18 Nguyễn Văn Thủy] đọc theo thứ tự: DROP TABLE / DROP TRIGGER ở migration sau gỡ trigger (bảng đã gom về lõi) — như gates.lib.mjs (đóng góp)
  const out = new Set<string>();
  const tbl = (schema: string | undefined, table: string) => (!schema || schema === 'public' ? table : `${schema}.${table}`);
  for (const f of (await readdir(MIGRATIONS_DIR)).filter((x) => x.endsWith('.sql')).sort()) {
    const text = (await readFile(path.join(MIGRATIONS_DIR, f), 'utf8')).replace(/--[^\n]*/g, '');
    const events = [
      ...[...text.matchAll(/CREATE\s+(?:OR\s+REPLACE\s+)?(?:CONSTRAINT\s+)?TRIGGER\s+(\w+)[\s\S]*?\bON\s+(?:(\w+)\.)?(\w+)/gi)].map((m) => ({ at: m.index ?? 0, op: 'add', key: `${tbl(m[2], m[3]!)}.${m[1]}` })),
      ...[...text.matchAll(/DROP\s+TRIGGER\s+(?:IF\s+EXISTS\s+)?(\w+)\s+ON\s+(?:(\w+)\.)?(\w+)/gi)].map((m) => ({ at: m.index ?? 0, op: 'drop', key: `${tbl(m[2], m[3]!)}.${m[1]}` })),
      ...[...text.matchAll(/DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?((?:\w+\.)?\w+(?:\s*,\s*(?:\w+\.)?\w+)*)/gi)]
        .flatMap((m) => m[1]!.split(',').map((t) => ({ at: m.index ?? 0, op: 'table', key: `${t.trim().replace(/^public\./, '')}.` }))),
    ].sort((a, b) => a.at - b.at);
    for (const e of events) {
      if (e.op === 'add') out.add(e.key);
      else if (e.op === 'drop') out.delete(e.key);
      else for (const k of [...out]) if (k.startsWith(e.key) && !k.slice(e.key.length).includes('.')) out.delete(k);
    }
  }
  return (triggerCache = [...out]);
}

// [2026-12-19 05:53 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-10: đối soát cặp đơn vị hạch toán 136 / 336 (hàm 0257, chữ chốt PHASE-048 · 18)
/** Khoá tài khoản nội bộ (cấu hình hiện hành + mọi phiên bản chính sách) — cùng chữ với 0257, không viết số tài khoản. */
const INTERNAL_KEYS = sql.join(['internal_receivable', 'internal_receivable_goods', 'internal_payable']);
const internalAccounts = (tenantId: number | string) => sql`(
    SELECT d.account_code AS code FROM posting_defaults d WHERE d.tenant_id = ${tenantId} AND d.key IN (${INTERNAL_KEYS}) AND d.account_code <> ''
    UNION
    SELECT x ->> 'account_code' FROM posting_policy_versions v
      CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(v.snapshot -> 'defaults') = 'array' THEN v.snapshot -> 'defaults' ELSE '[]'::jsonb END) x
     WHERE v.tenant_id = ${tenantId} AND x ->> 'key' IN (${INTERNAL_KEYS}) AND COALESCE(x ->> 'account_code', '') <> '')`;
/** Mẫu: `<A>↔<B>:lech <chênh>` (cặp lệch / một phía) và `<đơn vị>:khong-doi-tuong` (dòng nội bộ không gắn đối tượng chi nhánh). */
// [2026-12-19 11:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — P0: căn cứ đơn vị theo chính sách tại cuối phạm vi (mapping | cost_group); mapping báo thêm đơn vị chưa xác định
const internalPairSamples = (s: DiagScope, basis: string) => {
  const to = s.to ? sql`${s.to}::date` : sql`current_date`;
  return sql`SELECT r.unit_code || '↔' || r.counter_unit_code || ':lech ' || trim(to_char(r.diff, 'FM999999999999990.##')) AS key, 0 AS ord
        FROM (SELECT d.unit_code, d.counter_unit_code, d.state, CASE WHEN d.net_diff <> 0 THEN d.net_diff ELSE d.receivable_diff END AS diff FROM bizcity_internal_pair_detail(${s.tenantId}, ${to}, ${basis}) d) r WHERE r.state IN ('mismatch', 'one_sided')
      UNION
      SELECT r.unit_code || '↔' || r.counter_unit_code || ':chua-xac-dinh', 0
        FROM bizcity_internal_pair_detail(${s.tenantId}, ${to}, ${basis}) r WHERE r.state = 'unresolved'
      UNION
      SELECT DISTINCT COALESCE(u.code, '') || ':khong-doi-tuong', 1
        FROM ledger_lines l
        JOIN branches b ON b.id = l.branch_id LEFT JOIN accounting_units u ON u.id = b.accounting_unit_id
        LEFT JOIN partners p ON p.id = l.partner_id
       WHERE l.tenant_id = ${s.tenantId} AND l.posting_date <= ${to} AND (p.id IS NULL OR p.kind <> 'internal')
         AND EXISTS (SELECT 1 FROM ${internalAccounts(s.tenantId)} a WHERE l.account_code LIKE a.code || '%')`;
};

// Đặt cuối tệp (không chèn giữa mảng): dấu vân SC-SIG-2 của baseline gắn số dòng các dấu cũ phía dưới.
LEDGER_DIAGNOSTICS.push({
  // [2026-12-19 05:53 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-10: cặp đơn vị hạch toán lệch số dư nội bộ (cảnh báo, không chặn khoá kỳ — một phía chưa ghi là chuyện thường)
  code: 'INTERNAL_PAIR_MISMATCH', closeRef: 'PC-013', layer: 'L3', level: 'warn', scoped: true,
  remedy: { steps: [{ text: 'Mở Sổ chi tiết công nợ, lọc đối tượng chi nhánh (CN-…) của hai đơn vị trong mẫu, so từng chứng từ hai phía', screen: SCREENS.ACC40, role: 'vitri_ke_toan_tong_hop' }, { text: 'Một phía chưa ghi (tiền / hàng đang đi): chờ phía kia nhận; ghi sai thì sửa chứng từ gốc và định khoản lại', screen: SCREENS.ACC14, role: 'vitri_ke_toan_tong_hop' }, { text: 'Dòng nội bộ không gắn đối tượng chi nhánh: sửa chứng từ cho đúng đối tượng, kế toán trưởng duyệt', screen: SCREENS.ACC14, role: 'vitri_ke_toan_truong' }], owner: 'vitri_ke_toan_truong', verify: { code: 'INTERNAL_PAIR_MISMATCH' }, forbid: ['Không lập phiếu kế toán tay chỉ để làm khớp số hai phía'] },
  title: 'Công nợ nội bộ giữa hai đơn vị hạch toán khớp nhau (phải thu ở đơn vị này = phải trả ở đơn vị kia)',
  fix: 'Số dư tài khoản nội bộ ở sổ đơn vị A theo đối tượng chi nhánh của B cộng với số dư ở sổ B theo đối tượng chi nhánh của A phải bằng 0. Lệch thường do một phía chưa ghi hoặc ghi sai đối tượng; báo cáo hợp nhất sẽ không loại trừ hết số nội bộ.',
  run: async (trx, s) => {
    const { policy } = await internalUnitPolicy(trx, String(s.tenantId), s.to ?? new Date().toISOString().slice(0, 10));
    return sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM bizcity_internal_pair_detail(${s.tenantId}, ${s.to ? sql`${s.to}::date` : sql`current_date`}, ${policy}) d WHERE d.state <> 'same_unit'`,
      sql`SELECT x.key, count(*) OVER ()::int AS total FROM (${internalPairSamples(s, policy)}) x ORDER BY x.ord, x.key LIMIT ${SAMPLE}`);
  },
});

// [2026-12-19 08:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-9: khoản đối trừ lập theo phiên bản cũ của chứng từ được trả (to_version 0258, chữ chốt PHASE-048 · 20)
/** Khoản đối trừ còn hiệu lực, hai chiều (chứng từ tiền → chứng từ được trả), có liên kết settles đã ghim phiên bản. */
const pinnedSettlements = (s: DiagScope) => sql`
    SELECT x.src_key, x.tgt_key, l.to_version AS pinned, x.tgt_version AS current, a.created_at < x.tgt_received AS before_current
      FROM debt_allocations a
      JOIN debt_items di ON di.id = a.debit_item_id JOIN accounting_events d ON d.id = di.event_id
      JOIN debt_items ci ON ci.id = a.credit_item_id JOIN accounting_events c ON c.id = ci.event_id
      CROSS JOIN LATERAL (VALUES (d.id, d.doc_type, d.doc_key, di.branch_id, c.doc_key, c.version, c.received_at), (c.id, c.doc_type, c.doc_key, ci.branch_id, d.doc_key, d.version, d.received_at))
        x(src_id, src_type, src_key, src_branch, tgt_key, tgt_version, tgt_received)
      JOIN document_links l ON l.tenant_id = a.tenant_id AND l.role = 'settles' AND l.to_version IS NOT NULL
       AND l.from_ref = bizcity_ledger_doc_ref(x.src_type, x.src_id) AND l.to_ref = 'ledger.event:' || x.tgt_key
     WHERE ${scoped(s, 'a', 'alloc_date', null)} ${s.branchId ? sql`AND x.src_branch = ${s.branchId}` : sql``}`;

LEDGER_DIAGNOSTICS.push({
  code: 'DOC_LINK_VERSION_STALE', closeRef: 'PC-013', layer: 'L3', level: 'warn', scoped: true,
  remedy: {
    steps: [
      { text: 'Mở chứng từ được thanh toán trong mẫu (bên phải dấu →), so số tiền bản hiện hành với phiên bản lúc đối trừ', screen: SCREENS.ACC40, role: 'vitri_ke_toan_tong_hop' },
      { text: 'Khoản đối trừ không còn đúng thì gỡ rồi đối trừ lại theo bản hiện hành', screen: SCREENS.ACC40, role: 'vitri_ke_toan_tong_hop' },
    ],
    owner: 'vitri_ke_toan_tong_hop', verify: { code: 'DOC_LINK_VERSION_STALE' },
    forbid: ['Không sửa to_version trong CSDL để hết cảnh báo'],
  },
  title: 'Khoản đối trừ công nợ lập theo phiên bản hiện hành của chứng từ được thanh toán',
  fix: 'Chứng từ được thanh toán đã ra phiên bản mới sau khi đối trừ: khoản đối trừ vẫn đứng nhưng dựa trên nội dung cũ. So lại số tiền; cần thì gỡ và đối trừ lại.',
  run: (trx, s) => sqlCounts(trx,
    sql`SELECT count(*)::int AS n FROM (${pinnedSettlements(s)}) p`,
    sql`SELECT y.key, count(*) OVER ()::int AS total FROM (
          SELECT DISTINCT p.src_key || '→' || p.tgt_key || ':v' || p.pinned || '/v' || p.current AS key
            FROM (${pinnedSettlements(s)}) p WHERE p.before_current AND p.pinned < p.current) y
         ORDER BY y.key LIMIT ${SAMPLE}`),
});
