// [2026-12-20 09:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-23: lập một lần tiền về = phiếu chuyển tiền trong chi nhánh + liên kết tới từng bill (chữ chốt 27 §3)
import { defineAction, Errors, roundMoney, sql, z } from '@bizcity/module-sdk';
import { LEDGER } from '@ketoan/ledger-port';
import { pendingBills } from '../store.js';

export default defineAction({
  id: 'doi-soat-qr.batch.save', title: 'Lập lần tiền về của bill QR', tags: ['Đối soát bill QR'],
  permission: 'doi-soat-qr:reconcile-create', effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'FORBIDDEN', 'PERIOD_LOCKED', 'POSTING_FAILED'],
  input: z.object({
    branchCode: z.string().trim().min(1).max(32),
    moneyDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    toBankCode: z.string().trim().min(1, 'Chọn tài khoản ngân hàng nhận').max(32),
    note: z.string().trim().max(500).default(''),
    docKeys: z.array(z.string().min(1).max(160)).min(1, 'Chọn ít nhất một bill').max(2000),
  }),
  output: z.object({ id: z.string(), docKey: z.string(), total: z.number(), billCount: z.number() }),
  expose: { http: { method: 'POST', path: '/lan' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'doi-soat-qr.batch', objectId: (_i, o) => String((o as { id?: string }).id ?? '') || undefined },
  branchOf: async (_ctx, i) => i.branchCode,
  // Nộp sổ NGOÀI ctx.data.module (vai trò module không có quyền bảng lõi); cả action vẫn là một giao dịch.
  handler: async (ctx, i) => {
   const lan = await ctx.data.module(async (tx) => {
    const keys = [...new Set(i.docKeys)];
    const bills = await pendingBills(tx, { branches: [i.branchCode], keys });
    if (bills.length !== keys.length) throw Errors.conflict('Có bill không còn chờ (đã đối soát, đã huỷ hoặc thuộc chi nhánh khác) — tải lại danh sách');
    const last = bills.reduce((m, b) => (b.docDate > m ? b.docDate : m), '');
    if (i.moneyDate < last) throw Errors.validation(`Ngày tiền về không được trước ngày bill muộn nhất (${last})`);
    const total = roundMoney(bills.reduce((s, b) => s + b.amount, 0));
    if (total <= 0) throw Errors.validation('Tổng các bill đã chọn phải lớn hơn 0');
    const from = bills.find((b) => b.fromMethodCode)?.fromMethodCode;
    if (!from) throw Errors.validation('Chưa có hình thức thanh toán nào dùng tiền đang chuyển — khai ở Hình thức thanh toán (DM05) rồi lưu lại');

    const id = (await sql<{ id: string }>`
      INSERT INTO mod_doi_soat_qr.batches (tenant_id, branch_code, money_date, to_bank_code, note, total, bill_count, created_by)
      VALUES (${ctx.tenant.id}, ${i.branchCode}, ${i.moneyDate}, ${i.toBankCode}, ${i.note}, ${total}, ${bills.length}, ${ctx.actor.name || ctx.actor.id})
      RETURNING id::text AS id`.execute(tx)).rows[0]!.id;
    for (const b of bills) {
      await sql`INSERT INTO mod_doi_soat_qr.batch_lines (batch_id, tenant_id, doc_key, doc_no, doc_date, partner_code, amount)
        VALUES (${id}::bigint, ${ctx.tenant.id}, ${b.docKey}, ${b.docNo}, ${b.docDate}, ${b.partnerCode}, ${b.amount})
        ON CONFLICT (tenant_id, doc_key) WHERE active DO NOTHING`.execute(tx);
    }
    const mine = (await sql<{ n: number }>`SELECT count(*)::int AS n FROM mod_doi_soat_qr.batch_lines WHERE batch_id = ${id}::bigint`.execute(tx)).rows[0]!.n;
    if (mine !== bills.length) throw Errors.conflict('Người khác vừa đối soát một trong các bill này — tải lại danh sách');

    return { id, total, from, count: bills.length };
   });
    const { id, total, from, count } = lan;
    const docKey = `doi-soat-qr:lan:${id}`;
    await ctx.port(LEDGER).submit({
      docKey, docType: 'cash_transfer', version: 1, branchCode: i.branchCode, toBranchCode: i.branchCode, docNo: `DSQR-${id}`, docDate: i.moneyDate,
      description: i.note || `Tiền về của ${count} bill QR`, fromMethodCode: from, toBankCode: i.toBankCode, status: 'received',
      sourceSystem: 'doi-soat-qr', sourceRef: { type: 'doi-soat-qr.batch', id, label: `DSQR-${id}` }, totals: { total },
    });
    await ctx.data.module((tx) => sql`UPDATE mod_doi_soat_qr.batches SET doc_key = ${docKey} WHERE id = ${id}::bigint`.execute(tx));
    return { id, docKey, total, billCount: count };
  },
});
