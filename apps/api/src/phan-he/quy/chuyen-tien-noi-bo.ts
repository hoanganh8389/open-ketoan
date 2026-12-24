// @bizcity-layer D modules/quy
// [2026-12-24 06:50 AM Nguyễn Văn Thủy] S048-20 — Q2 lập phiếu chuyển tiền nội bộ ngay trên màn: mục đích Cấp vốn / Trả nợ nội bộ, ghi qua cửa ghi sổ của lõi (đóng góp)
/**
 * LẬP PHIẾU CHUYỂN TIỀN NỘI BỘ (Q2) — kế toán lập ngay trên màn, không chỉ nhận từ hệ thống bán hàng.
 *
 *   POST /api/v1/quy/phieu-chuyen-tien   { key, docDate, branchCode, fromBankCode?, toBranchCode, toBankCode?, amount, internalPurpose, description, received }
 *
 *   - Quyền riêng `quy:internal-transfer-create` (documents:write kéo theo); chi nhánh chuyển nằm ở `branchCode` nên phạm vi chi nhánh
 *     của tài khoản áp như mọi lệnh ghi (quyen-chi-nhanh.ts).
 *   - Chứng từ `cash_transfer` qua `postDocumentIn` của lõi (cùng đường với POST /api/v1/documents), luật định khoản cash.rule.ts:
 *     khác đơn vị công nợ nội bộ thì theo mục đích (funding: 13681 / 33681; settlement: 33681 / 13681), cùng đơn vị qua tiền đang chuyển.
 *   - Tài khoản tiền: trống = tiền mặt (TM); có mã tài khoản ngân hàng = tiền gửi ngân hàng đó.
 *   - received = nơi nhận đã nhận tiền (ghi cả hai bên); không thì chờ kế toán xác nhận ở thẻ Chờ xác nhận.
 *   - Chống trùng: khoá `key` của form (sinh khi mở form); gửi lại cùng khoá trả phiếu đã lập, không ghi lần hai. Số phiếu CTNByyNNNNN.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction, mountActions, sameTx, type AnyActionDef } from '@bizcity/platform/core/actions';
import { zodIssueTexts } from '@bizcity/platform/core/http';
import { ingestDocumentSchema, roundMoney, type IngestDocument } from '@ketoan/contracts';
import type { Db } from '../../db/client.js';
import type { AuthContext } from '../../core/auth.js';
import { Errors } from '../../core/errors.js';
import { assertDateRules } from '../../core/date-rules.js';
import { perm } from '../../modules/access/permissions.js';
import { documentNumbers, documentStatusIn, postDocumentIn } from '../../kernel/public.js';

const tags = ['Quỹ'];
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
const maTk = z.string().trim().max(64).optional().or(z.literal('')).transform((x) => x || undefined);

export const phieuChuyenTienSchema = z.object({
  key: z.string().trim().regex(/^[A-Za-z0-9-]{8,64}$/, 'Khoá phiếu không hợp lệ'),
  docDate: day,
  /** Chi nhánh chuyển tiền. */
  branchCode: z.string().trim().min(1, 'Chọn chi nhánh chuyển').max(32),
  /** Tài khoản ngân hàng chuyển; trống = tiền mặt. */
  fromBankCode: maTk,
  toBranchCode: z.string().trim().min(1, 'Chọn chi nhánh nhận').max(32),
  toBankCode: maTk,
  amount: z.number().positive('Số tiền phải lớn hơn 0'),
  internalPurpose: z.enum(['funding', 'settlement']),
  description: z.string().trim().max(500).default(''),
  /** Nơi nhận đã nhận tiền: ghi luôn bút toán nơi nhận. */
  received: z.boolean().default(false),
});
export type PhieuChuyenTienInput = z.input<typeof phieuChuyenTienSchema>;

const MUC_DICH: Record<'funding' | 'settlement', string> = { funding: 'Cấp vốn', settlement: 'Trả nợ nội bộ' };

export async function lapPhieuChuyenTien(trx: Db, auth: AuthContext, input: PhieuChuyenTienInput) {
  const d = phieuChuyenTienSchema.parse(input);
  const docKey = `quy:ct:${d.key}`;
  const had = await documentStatusIn(trx, auth.tenantId, docKey);
  if (had && had.status !== 'cancelled') {
    const cu = (await sql<{ doc_no: string }>`SELECT doc_no FROM accounting_events WHERE tenant_id = ${auth.tenantId} AND doc_key = ${docKey}`.execute(trx)).rows[0]?.doc_no ?? '';
    return { docKey, docNo: cu, status: had.status, duplicate: true };
  }
  const br = (await sql<{ code: string; name: string }>`SELECT code, name FROM branches WHERE tenant_id = ${auth.tenantId} AND code IN (${d.branchCode}, ${d.toBranchCode})`.execute(trx)).rows;
  const tu = br.find((b) => b.code === d.branchCode);
  const den = br.find((b) => b.code === d.toBranchCode);
  if (!tu) throw Errors.validation(`Không có chi nhánh ${d.branchCode}`, { fields: { branchCode: 'Chi nhánh không có' } });
  if (!den) throw Errors.validation(`Không có chi nhánh ${d.toBranchCode}`, { fields: { toBranchCode: 'Chi nhánh không có' } });
  if (d.branchCode === d.toBranchCode && (d.fromBankCode ?? '') === (d.toBankCode ?? '')) {
    throw Errors.validation('Cùng chi nhánh thì tài khoản chuyển và tài khoản nhận phải khác nhau', { fields: { toBankCode: 'Trùng tài khoản chuyển' } });
  }
  const banks = [d.fromBankCode, d.toBankCode].filter((x): x is string => Boolean(x));
  if (banks.length) {
    const co = new Set((await sql<{ code: string }>`SELECT code FROM bank_accounts WHERE tenant_id = ${auth.tenantId} AND code = ANY(${banks}::text[])`.execute(trx)).rows.map((r) => r.code));
    for (const [k, v] of [['fromBankCode', d.fromBankCode], ['toBankCode', d.toBankCode]] as const) {
      if (v && !co.has(v)) throw Errors.validation(`Không có tài khoản ngân hàng ${v}`, { fields: { [k]: 'Tài khoản ngân hàng không có' } });
    }
  }
  await assertDateRules(trx, auth, 'lập', [d.docDate]);
  const docNo = `CTNB${d.docDate.slice(2, 4)}${String(await documentNumbers.next(trx, auth.tenantId, 'quy:chuyen-tien-noi-bo', Number(d.docDate.slice(0, 4)))).padStart(5, '0')}`;
  const raw = {
    docType: 'cash_transfer', docKey, version: 1, docNo, docDate: d.docDate, sourceSystem: 'erp',
    branchCode: d.branchCode, toBranchCode: d.toBranchCode,
    fromMethodCode: d.fromBankCode ? 'CK' : 'TM', toMethodCode: d.toBankCode ? 'CK' : 'TM',
    ...(d.fromBankCode ? { fromBankCode: d.fromBankCode } : {}), ...(d.toBankCode ? { toBankCode: d.toBankCode } : {}),
    status: d.received ? 'received' : 'sent', internalPurpose: d.internalPurpose,
    description: d.description || `${MUC_DICH[d.internalPurpose]}: ${tu.code} chuyển ${den.code}`,
    totals: { total: roundMoney(d.amount) },
  };
  const parsed = ingestDocumentSchema.safeParse(raw);
  if (!parsed.success) throw Errors.validation('Phiếu chuyển tiền không đúng khuôn', zodIssueTexts(parsed.error));
  const r = await postDocumentIn(trx, auth, parsed.data as IngestDocument);
  return { docKey, docNo, status: r.status, duplicate: false };
}

const anyOut = z.custom<object>((v) => typeof v === 'object' && v !== null);
export const chuyenTienNoiBoActions: AnyActionDef[] = [
  defineAction({
    id: 'quy.internal-transfer.create', title: 'Lập phiếu chuyển tiền nội bộ (cấp vốn / trả nợ nội bộ) — ghi sổ ngay; gửi lại cùng khoá không ghi lần hai', tags,
    get permission() { return perm('quy:internal-transfer-create'); }, effect: 'write', sideEffects: ['documents', 'ledger'], idempotency: 'natural',
    errors: ['NOT_FOUND', 'CONFLICT', 'FORBIDDEN', 'VALIDATION_ERROR', 'PERIOD_LOCKED', 'POSTING_FAILED'],
    input: phieuChuyenTienSchema, output: anyOut,
    expose: { http: { method: 'POST', path: '/api/v1/quy/phieu-chuyen-tien' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'cash_transfer', objectId: (i) => String((i as { key?: string }).key ?? '') },
    handler: (ctx, input) => sameTx(ctx.data.tx, (trx) => lapPhieuChuyenTien(trx, ctx.legacyAuth, input as PhieuChuyenTienInput)),
  }) as AnyActionDef,
];

export async function chuyenTienNoiBoRoutes(app: FastifyInstance): Promise<void> {
  mountActions(app, chuyenTienNoiBoActions);
}
