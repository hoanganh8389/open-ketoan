// [2026-12-24 05:06 AM Nguyễn Văn Thủy] BL-18 — nhập dòng sao kê; cặp tài khoản + mã giao dịch đã có thì từ chối, không ghi đè (đóng góp)
import { bankStatementLineSchema } from '@bizcity/contracts';
import { defineAction, sql, z } from '@bizcity/module-sdk';

export default defineAction({
  id: 'doi-soat-qr.statement.import', title: 'Nhập dòng sao kê ngân hàng', tags: ['Đối soát bill QR'],
  permission: 'doi-soat-qr:statement-import', effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'FORBIDDEN'],
  input: z.object({ lines: z.array(bankStatementLineSchema).min(1, 'Chưa có dòng sao kê').max(5000) }),
  output: z.object({ inserted: z.number(), rejected: z.array(z.object({ bankCode: z.string(), txnRef: z.string(), reason: z.string() })) }),
  expose: { http: { method: 'POST', path: '/sao-ke' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'doi-soat-qr.statement' },
  handler: async (ctx, i) => ctx.data.module(async (tx) => {
    let inserted = 0;
    const rejected: { bankCode: string; txnRef: string; reason: string }[] = [];
    const seen = new Set<string>();
    for (const l of i.lines) {
      const k = `${l.bankCode}\u0000${l.txnRef}`;
      if (seen.has(k)) { rejected.push({ bankCode: l.bankCode, txnRef: l.txnRef, reason: 'Trùng trong tệp' }); continue; }
      seen.add(k);
      const r = await sql`
        INSERT INTO mod_doi_soat_qr.statement_lines (tenant_id, bank_code, txn_ref, booked_on, direction, amount, description, counterparty_name, counterparty_account, created_by)
        VALUES (${ctx.tenant.id}, ${l.bankCode}, ${l.txnRef}, ${l.bookedOn}, ${l.direction}, ${l.amount}, ${l.description ?? ''}, ${l.counterpartyName ?? ''}, ${l.counterpartyAccount ?? ''}, ${ctx.actor.name || ctx.actor.id})
        ON CONFLICT (tenant_id, bank_code, txn_ref) DO NOTHING`.execute(tx);
      if (Number(r.numAffectedRows ?? 0) > 0) inserted++;
      else rejected.push({ bankCode: l.bankCode, txnRef: l.txnRef, reason: 'Đã có dòng này' });
    }
    return { inserted, rejected };
  }),
});
