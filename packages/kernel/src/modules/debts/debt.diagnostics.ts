// @bizcity-layer K kernel/subledgers/debts
// [2026-12-20 07:09 PM Johnny Chu - Chu Hoàng Anh] UIU-10 — phép kiểm công nợ theo quy tắc của Silk accounting.debt-reconciliation (R01, R03, R04), mức cảnh báo
/**
 * Ba kiểm chỉ đọc trên sổ công nợ; bản song song ở tests/conformance/diagnostics/quy-tac-silk.diag.mjs (R-DIAG-9).
 *   DEBT_LINE_NO_PARTNER      dòng sổ trên tài khoản bắt buộc đối tượng mà không có đối tượng
 *   DEBT_ALLOCATION_MISMATCH  số đã đối trừ khác tổng các lần đối trừ, hoặc ghép khác đối tượng / tài khoản / cùng một bên
 *   DEBT_AUTO_ORDER           một lượt tự đối trừ bỏ qua khoản đến hạn trước
 */
import { sql } from 'kysely';
import { sqlCounts, type DiagCheck, type DiagScope } from '@bizcity/platform/system/diagnostics';
import { SCREENS } from '@ketoan/contracts';

const SAMPLE = 20;
const upTo = (s: DiagScope, col: string) => (s.to ? sql`AND ${sql.ref(col)} <= ${s.to}::date` : sql``);
const inBranch = (s: DiagScope, col: string) => (s.branchId ? sql`AND ${sql.ref(col)} = ${s.branchId}` : sql``);

/** Dòng của bút toán còn hiệu lực trên tài khoản bắt buộc đối tượng (track_partner hoặc is_debt — cùng điều kiện với validateLines). */
const partnerLines = (s: DiagScope) => sql`
      FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id
      JOIN accounts a ON a.tenant_id = l.tenant_id AND a.code = l.account_code AND (a.track_partner OR a.is_debt)
     WHERE l.tenant_id = ${s.tenantId} AND e.status = 'posted' AND NOT e.is_reversal
       ${s.from ? sql`AND l.posting_date >= ${s.from}::date` : sql``} ${upTo(s, 'l.posting_date')} ${inBranch(s, 'l.branch_id')}`;

/**
 * Một lượt tự đối trừ = các dòng is_auto cùng created_at (một giao dịch), ghi chú để trống (autoAllocate).
 * Phiếu thanh toán nêu đích danh chứng từ (settleAgainst) cũng mang is_auto nhưng luôn có ghi chú: người lập đã chọn chứng từ nên không xét thứ tự hạn.
 */
const autoItems = (s: DiagScope) => sql`
    SELECT DISTINCT a.created_at AS at, i.id, i.tenant_id, i.partner_id, i.account_code, i.side, i.due_date, i.doc_no
      FROM debt_allocations a JOIN debt_items i ON i.id IN (a.debit_item_id, a.credit_item_id)
     WHERE a.tenant_id = ${s.tenantId} AND a.is_auto AND a.note = '' ${upTo(s, 'i.doc_date')} ${inBranch(s, 'i.branch_id')}`;

export const DEBT_DIAGNOSTICS: DiagCheck[] = [
  {
    code: 'DEBT_LINE_NO_PARTNER', closeRef: 'PC-013', layer: 'L3', level: 'warn', scoped: true,
    remedy: {
      steps: [
        { text: 'Mở chứng từ theo số bút toán trong mẫu, gắn đối tượng cho dòng công nợ rồi ghi sổ lại', screen: SCREENS.ACC14, role: 'vitri-ke-toan-tong-hop' },
        { text: 'Tài khoản vừa bật theo dõi đối tượng: rà các bút toán trước ngày bật', role: 'vitri-ke-toan-truong' },
      ],
      owner: 'vitri-ke-toan-tong-hop', verify: { code: 'DEBT_LINE_NO_PARTNER' }, forbid: ['Không sửa thẳng dòng sổ trong CSDL'],
    },
    title: 'Dòng sổ trên tài khoản theo dõi công nợ đều có đối tượng',
    fix: 'Dòng công nợ không có đối tượng thì không lên sổ công nợ và biên bản đối chiếu, tổng theo đối tượng thiếu so với số dư tài khoản. Mẫu: <số bút toán>:<tài khoản>.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n ${partnerLines(s)}`,
      sql`SELECT x.key, count(*) OVER ()::int AS total FROM (SELECT DISTINCT e.entry_no || ':' || l.account_code AS key ${partnerLines(s)} AND l.partner_id IS NULL) x
           ORDER BY x.key LIMIT ${SAMPLE}`),
  },
  {
    code: 'DEBT_ALLOCATION_MISMATCH', closeRef: 'PC-013', layer: 'L3', level: 'warn', scoped: true,
    remedy: {
      steps: [
        { text: 'Mở màn đối trừ công nợ của chứng từ trong mẫu, so số đã đối trừ với từng lần đối trừ', screen: SCREENS.CN01, role: 'vitri-ke-toan-tong-hop' },
        { text: 'Ghép sai đối tượng hoặc tài khoản: gỡ lần đối trừ đó, đối trừ lại; khác tài khoản thì lập bút toán', screen: SCREENS.CN01, role: 'vitri-ke-toan-tong-hop' },
        { text: 'Gỡ rồi mà số vẫn lệch: báo nhóm Lõi kèm mã tra cứu', role: 'vitri-ke-toan-truong' },
      ],
      owner: 'vitri-ke-toan-tong-hop', verify: { code: 'DEBT_ALLOCATION_MISMATCH' },
    },
    title: 'Số đã đối trừ của khoản công nợ bằng tổng các lần đối trừ, mỗi lần ghép một khoản Nợ với một khoản Có cùng đối tượng, cùng tài khoản',
    fix: 'Số còn nợ và tuổi nợ của chứng từ sai. Mẫu: <số chứng từ>:<tài khoản>:lech-tong | khac-doi-tuong | khac-tai-khoan | cung-mot-ben.',
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM debt_items i WHERE i.tenant_id = ${s.tenantId} ${upTo(s, 'i.doc_date')} ${inBranch(s, 'i.branch_id')}`,
      sql`SELECT y.key, count(*) OVER ()::int AS total FROM (
            SELECT i.doc_no || ':' || i.account_code || ':lech-tong' AS key
              FROM debt_items i LEFT JOIN LATERAL (SELECT sum(a.amount) AS amt FROM debt_allocations a WHERE i.id IN (a.debit_item_id, a.credit_item_id)) t ON true
             WHERE i.tenant_id = ${s.tenantId} ${upTo(s, 'i.doc_date')} ${inBranch(s, 'i.branch_id')} AND i.settled_amount <> coalesce(t.amt, 0)
            UNION
            SELECT i.doc_no || ':' || i.account_code || CASE WHEN i.partner_id <> c.partner_id THEN ':khac-doi-tuong' WHEN i.account_code <> c.account_code THEN ':khac-tai-khoan' ELSE ':cung-mot-ben' END
              FROM debt_allocations a JOIN debt_items i ON i.id = a.debit_item_id JOIN debt_items c ON c.id = a.credit_item_id
             WHERE a.tenant_id = ${s.tenantId} ${upTo(s, 'i.doc_date')} ${inBranch(s, 'i.branch_id')}
               AND (i.partner_id <> c.partner_id OR i.account_code <> c.account_code OR i.side <> 'debit' OR c.side <> 'credit')) y
           ORDER BY y.key LIMIT ${SAMPLE}`),
  },
  {
    code: 'DEBT_AUTO_ORDER', closeRef: 'PC-013', layer: 'L3', level: 'warn', scoped: true,
    remedy: {
      steps: [
        { text: 'Mở màn đối trừ công nợ của đối tượng: chứng từ bên trái dấu > đến hạn sau mà đã được trừ, chứng từ bên phải đến hạn trước mà còn nợ', screen: SCREENS.CN01, role: 'vitri-ke-toan-tong-hop' },
        { text: 'Gỡ lượt tự đối trừ rồi chạy lại Tự đối trừ', screen: SCREENS.CN01, role: 'vitri-ke-toan-tong-hop' },
      ],
      owner: 'vitri-ke-toan-tong-hop', verify: { code: 'DEBT_AUTO_ORDER' },
    },
    title: 'Tự đối trừ trừ khoản đến hạn trước rồi mới tới khoản đến hạn sau',
    fix: 'Khoản cũ còn treo trong khi khoản mới đã được trừ: tuổi nợ và nhắc nợ sai. Mẫu: <chứng từ đã trừ>><chứng từ bị bỏ qua>.',
    // Khoản bị bỏ qua: có trước lượt tự đối trừ, từ đó tới nay không đổi (updated_at cũ hơn lượt) và vẫn còn nợ ⇒ lúc chạy lượt đó nó đã còn nợ.
    run: (trx, s) => sqlCounts(trx,
      sql`SELECT count(*)::int AS n FROM (${autoItems(s)}) d`,
      sql`SELECT y.key, count(*) OVER ()::int AS total FROM (
            SELECT DISTINCT d.doc_no || '>' || o.doc_no AS key FROM (${autoItems(s)}) d
              JOIN debt_items o ON o.tenant_id = d.tenant_id AND o.partner_id = d.partner_id AND o.account_code = d.account_code AND o.side = d.side
               AND o.due_date < d.due_date AND o.amount > o.settled_amount AND o.updated_at < d.at) y
           ORDER BY y.key LIMIT ${SAMPLE}`),
  },
];
