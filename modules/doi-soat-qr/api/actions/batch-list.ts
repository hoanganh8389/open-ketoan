// [2026-12-20 09:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-23: các lần tiền về; đánh dấu bill đã đổi sau khi đối soát (27 §3.6)
import { defineAction, sql, z } from '@bizcity/module-sdk';

export default defineAction({
  id: 'doi-soat-qr.batch.list', title: 'Các lần tiền về của bill QR', tags: ['Đối soát bill QR'],
  permission: 'doi-soat-qr:reconcile-read', effect: 'read', idempotency: 'none',
  input: z.object({ branchCode: z.string().trim().max(32).optional() }),
  output: z.object({ items: z.array(z.record(z.string(), z.unknown())), count: z.number() }),
  expose: { http: { method: 'GET', path: '/lan' }, mcp: true, ai: 'read' },
  handler: async (ctx, i) => ctx.data.module(async (tx) => {
    const scope = ctx.branchScope;
    const asked = i.branchCode ? [i.branchCode] : null;
    const branches = scope ? (asked ? asked.filter((b) => scope.includes(b)) : [...scope]) : asked;
    const items = (await sql`
      SELECT b.id::text AS id, b.branch_code AS "branchCode", to_char(b.money_date, 'YYYY-MM-DD') AS "moneyDate", b.to_bank_code AS "toBankCode", b.note,
             b.total::float8 AS total, b.bill_count AS "billCount", b.status, b.created_by AS "createdBy",
             -- [2026-12-24 05:06 AM Nguyễn Văn Thủy] BL-18 — phí, dòng sao kê đã ghép, lý do bỏ ghép (dấu vết) (đóng góp)
             b.fee::float8 AS fee, (b.total - b.fee)::float8 AS received, b.statement_line_id::text AS "statementLineId",
             (SELECT s.txn_ref FROM mod_doi_soat_qr.statement_lines s WHERE s.id = b.statement_line_id) AS "txnRef",
             COALESCE(b.cancel_reason, '') AS "cancelReason", b.cancelled_by AS "cancelledBy",
             (SELECT count(*)::int FROM mod_doi_soat_qr.batch_lines l
               WHERE l.batch_id = b.id AND l.active
                 AND l.amount <> COALESCE((SELECT sum(v.amount) FROM bizcity_read.money_in_transit v WHERE v.tenant_id = l.tenant_id AND v.doc_key = l.doc_key), 0)) AS "changedBills"
        FROM mod_doi_soat_qr.batches b
       WHERE true ${branches ? sql`AND b.branch_code = ANY(${[...branches]}::text[])` : sql``}
       ORDER BY b.money_date DESC, b.id DESC LIMIT 1000`.execute(tx)).rows as Record<string, unknown>[];
    return { items, count: items.length };
  }),
});
