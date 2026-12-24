// [2026-12-20 09:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-23: bỏ một lần tiền về — huỷ phiếu chuyển tiền (bút toán đảo), bill trở lại danh sách chờ
import { defineAction, Errors, sql, z } from '@bizcity/module-sdk';
import { LEDGER } from '@ketoan/ledger-port';
import { branchOfBatch } from '../store.js';

export default defineAction({
  id: 'doi-soat-qr.batch.cancel', title: 'Bỏ lần tiền về của bill QR', tags: ['Đối soát bill QR'],
  permission: 'doi-soat-qr:reconcile-create', effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN', 'PERIOD_LOCKED'],
  input: z.object({ id: z.string().trim().max(32), reason: z.string().trim().min(1, 'Ghi lý do bỏ').max(500) }),
  output: z.object({ id: z.string(), status: z.string() }),
  expose: { http: { method: 'POST', path: '/lan/:id/bo' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'doi-soat-qr.batch', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfBatch(tx, i.id)),
  handler: async (ctx, i) => {
   const docKey = await ctx.data.module(async (tx) => {
    if (!(await branchOfBatch(tx, i.id))) throw Errors.notFound(`lần tiền về ${i.id}`);
    const b = (await sql<{ status: string; doc_key: string }>`SELECT status, doc_key FROM mod_doi_soat_qr.batches WHERE id = ${i.id}::bigint FOR UPDATE`.execute(tx)).rows[0]!;
    if (b.status !== 'active') throw Errors.conflict('Lần tiền về này đã bỏ');
    await sql`UPDATE mod_doi_soat_qr.batches SET status = 'cancelled', cancel_reason = ${i.reason}, cancelled_by = ${ctx.actor.name || ctx.actor.id}, cancelled_at = now() WHERE id = ${i.id}::bigint`.execute(tx);
    await sql`UPDATE mod_doi_soat_qr.batch_lines SET active = false WHERE batch_id = ${i.id}::bigint`.execute(tx);
    return b.doc_key;
   });
    await ctx.port(LEDGER).cancel(docKey, i.reason);
    return { id: i.id, status: 'cancelled' };
  },
});
