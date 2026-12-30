// [2026-12-20 09:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-23: lập một lần tiền về = phiếu chuyển tiền trong chi nhánh + liên kết tới từng bill (chữ chốt 27 §3)
import { defineAction, Errors, roundMoney, sql, z } from '@bizcity/module-sdk';
import { LEDGER } from '@ketoan/ledger-port';
import { pendingBills, statementLines } from '../store.js';

export default defineAction({
  id: 'doi-soat-qr.batch.save', title: 'Lập lần tiền về của bill QR', tags: ['Đối soát bill QR'],
  permission: 'doi-soat-qr:reconcile-create', effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN', 'PERIOD_LOCKED', 'POSTING_FAILED'],
  input: z.object({
    branchCode: z.string().trim().min(1).max(32),
    // [2026-12-24 05:06 AM Nguyễn Văn Thủy] BL-18 — ghép với một dòng báo có: ngày và tài khoản lấy theo dòng sao kê; tổng bill = báo có + phí (đóng góp)
    statementLineId: z.string().regex(/^\d{1,18}$/).optional(),
    fee: z.number().min(0, 'Phí không được âm').max(1e12).default(0),
    moneyDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    toBankCode: z.string().trim().max(32).optional(),
    note: z.string().trim().max(500).default(''),
    docKeys: z.array(z.string().min(1).max(160)).min(1, 'Chọn ít nhất một bill').max(2000),
  }),
  output: z.object({ id: z.string(), docKey: z.string(), total: z.number(), fee: z.number(), received: z.number(), billCount: z.number() }),
  expose: { http: { method: 'POST', path: '/lan' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'doi-soat-qr.batch', objectId: (_i, o) => String((o as { id?: string }).id ?? '') || undefined },
  branchOf: async (_ctx, i) => i.branchCode,
  // Nộp sổ NGOÀI ctx.data.module (vai trò module không có quyền bảng lõi); cả action vẫn là một giao dịch.
  handler: async (ctx, i) => {
   const lan = await ctx.data.module(async (tx) => {
    // BL-18: dòng báo có (khoá dòng để hai người không ghép cùng một dòng).
    const dong = i.statementLineId ? (await statementLines(tx, { id: i.statementLineId, lock: true }))[0] : undefined;
    if (i.statementLineId && !dong) throw Errors.notFound(`dòng sao kê ${i.statementLineId}`);
    if (dong && dong.direction !== 'in') throw Errors.validation('Chỉ ghép bill với dòng báo có');
    if (dong && dong.batchId) throw Errors.conflict(`Dòng sao kê ${dong.txnRef} đã ghép ở lần ${dong.batchId}`);
    if (dong && i.toBankCode && i.toBankCode !== dong.bankCode) throw Errors.validation(`Dòng sao kê thuộc tài khoản ${dong.bankCode}`);
    if (!dong && i.fee) throw Errors.validation('Phí chỉ ghi khi ghép với dòng sao kê');
    const moneyDate = dong?.bookedOn ?? i.moneyDate;
    const toBankCode = dong?.bankCode ?? i.toBankCode;
    if (!moneyDate) throw Errors.validation('Nhập ngày tiền về');
    if (!toBankCode) throw Errors.validation('Chọn tài khoản ngân hàng nhận');
    const keys = [...new Set(i.docKeys)];
    const bills = await pendingBills(tx, { branches: [i.branchCode], keys });
    if (bills.length !== keys.length) throw Errors.conflict('Có bill không còn chờ (đã đối soát, đã huỷ hoặc thuộc chi nhánh khác) — tải lại danh sách');
    const last = bills.reduce((m, b) => (b.docDate > m ? b.docDate : m), '');
    if (moneyDate < last) throw Errors.validation(`Ngày tiền về không được trước ngày bill muộn nhất (${last})`);
    const total = roundMoney(bills.reduce((s, b) => s + b.amount, 0));
    if (total <= 0) throw Errors.validation('Tổng các bill đã chọn phải lớn hơn 0');
    const fee = roundMoney(i.fee);
    if (dong && roundMoney(dong.amount + fee) !== total) {
      throw Errors.validation(`Tổng bill ${total.toLocaleString('vi-VN')} phải bằng báo có ${dong.amount.toLocaleString('vi-VN')} cộng phí ${fee.toLocaleString('vi-VN')}`);
    }
    const from = bills.find((b) => b.fromMethodCode)?.fromMethodCode;
    if (!from) throw Errors.validation('Chưa có hình thức thanh toán nào dùng tiền đang chuyển — khai ở Hình thức thanh toán (DM05) rồi lưu lại');

    const id = (await sql<{ id: string }>`
      INSERT INTO mod_doi_soat_qr.batches (tenant_id, branch_code, money_date, to_bank_code, note, total, bill_count, created_by, statement_line_id, fee)
      VALUES (${ctx.tenant.id}, ${i.branchCode}, ${moneyDate}, ${toBankCode}, ${i.note || (dong ? `Sao kê ${dong.txnRef}` : '')}, ${total}, ${bills.length}, ${ctx.actor.name || ctx.actor.id}, ${dong?.id ?? null}, ${fee})
      RETURNING id::text AS id`.execute(tx)).rows[0]!.id;
    for (const b of bills) {
      await sql`INSERT INTO mod_doi_soat_qr.batch_lines (batch_id, tenant_id, doc_key, doc_no, doc_date, partner_code, amount)
        VALUES (${id}::bigint, ${ctx.tenant.id}, ${b.docKey}, ${b.docNo}, ${b.docDate}, ${b.partnerCode}, ${b.amount})
        ON CONFLICT (tenant_id, doc_key) WHERE active DO NOTHING`.execute(tx);
    }
    const mine = (await sql<{ n: number }>`SELECT count(*)::int AS n FROM mod_doi_soat_qr.batch_lines WHERE batch_id = ${id}::bigint`.execute(tx)).rows[0]!.n;
    if (mine !== bills.length) throw Errors.conflict('Người khác vừa đối soát một trong các bill này — tải lại danh sách');

    return { id, total, fee, from, count: bills.length, moneyDate, toBankCode, note: i.note || (dong ? `Sao kê ${dong.txnRef}` : '') };
   });
    const { id, total, fee, from, count, moneyDate, toBankCode, note } = lan;
    const received = roundMoney(total - fee); // tiền thật vào tài khoản
    const docKey = `doi-soat-qr:lan:${id}`;
    await ctx.port(LEDGER).submit({
      docKey, docType: 'cash_transfer', version: 1, branchCode: i.branchCode, toBranchCode: i.branchCode, docNo: `DSQR-${id}`, docDate: moneyDate,
      description: note || `Tiền về của ${count} bill QR`, fromMethodCode: from, toBankCode, status: 'received',
      sourceSystem: 'doi-soat-qr', sourceRef: { type: 'doi-soat-qr.batch', id, label: `DSQR-${id}` }, totals: { total: received },
      // [2026-12-27 08:03 PM Johnny Chu - Chu Hoàng Anh] BL-18 — UAT43: phí ngân hàng trừ trên dòng báo có vào chi phí theo khoá bank_fee (chủ chốt 27/12; luật L1-13 của phiếu chuyển tiền): tiền đang chuyển giảm đủ tổng bill
      ...(fee ? { fee } : {}),
    });
    await ctx.data.module((tx) => sql`UPDATE mod_doi_soat_qr.batches SET doc_key = ${docKey} WHERE id = ${id}::bigint`.execute(tx));
    return { id, docKey, total, fee, received, billCount: count };
  },
});
