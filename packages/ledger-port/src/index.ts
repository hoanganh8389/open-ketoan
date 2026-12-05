// @bizcity-layer P ledger-port
// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-12-05 12:07 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 đợt B bước 1 — cổng sổ của kế toán (PHASE-004 · 50 §2 đợt B, Q-P4-1).
//   Lõi open-silk 0.8 bỏ bí danh ctx.ledger và kiểu sổ khỏi @bizcity/contracts; open-ketoan giữ cổng của mình: module gọi ctx.port(LEDGER).
//   Trong lúc chuyển: app gọi provideLedgerPort(…) ⇒ lõi chuyển mọi ctx.ledger.* sang cổng này (cầu nối findPort('ledger') ở core/actions).
//   Luật như bản của lõi trước đây: chỉ action ghi được nộp / huỷ / đối trừ; docKey phải mang tiền tố "<module>:" (ownDocument).
import { z } from 'zod';
import { definePort, providePort, type PortCall } from '@bizcity/platform/core/ports';
import { ownDocument } from '@bizcity/platform/core/actions';
import { Errors } from '@bizcity/platform/core/errors';
import type { AuthContext } from '@bizcity/platform/core/auth';
import type { Db } from '@bizcity/platform/db/client';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/,'Ngày dạng YYYY-MM-DD');
/** Câu hỏi đọc sổ (ledger.query, BIZCITY-DATA §7): hỏi theo MÃ — module không thấy bảng ledger_*. Chép từ @bizcity/contracts 0.8.0-beta.2. */
export const ledgerQueryGroupSchema = z.enum(['account', 'partner', 'branch']);
export type LedgerQueryGroup = z.infer<typeof ledgerQueryGroupSchema>; // [2026-12-06 01:18 AM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — đợt B bước 3a: Kernel lấy kiểu sổ ở đây
export const ledgerQuerySchema = z.object({
  to: isoDate,
  from: isoDate.optional(),
  accounts: z.array(z.string().regex(/^\d{1,10}$/)).max(50).optional(),
  partnerCode: z.string().min(1).max(64).optional(),
  branchCodes: z.array(z.string().min(1).max(64)).max(100).optional(),
  dimension: z.record(z.string().min(1).max(64), z.string().min(1).max(128)).optional(),
  sku: z.string().min(1).max(64).optional(),
  groupBy: z.array(ledgerQueryGroupSchema).max(3).optional(),
});
export type LedgerQuery = z.infer<typeof ledgerQuerySchema>;
export interface LedgerQueryRow { accountCode?: string; partnerCode?: string | null; branchCode?: string; opening: number; debit: number; credit: number; closing: number }
/** Kết quả nộp một chứng từ (cùng khuôn IngestResult của lõi). */
export interface IngestResult {
  docKey: string; version: number; status: 'posted' | 'unchanged' | 'error' | 'pending';
  entryIds?: string[]; kept?: number; updated?: number; reversed?: number; error?: { code: string; message: string }; intakeId?: string;
}
export interface LedgerDocStatus { docKey: string; version: number; status: string; postedVersion: number | null; cancelRequested: boolean; errorMessage: string | null }

/** Những gì module gọi qua ctx.port(LEDGER). Cùng chữ ký ctx.ledger cũ. */
export interface LedgerPort {
  query(q: LedgerQuery): Promise<LedgerQueryRow[]>;
  submit(doc: Record<string, unknown> & { docKey: string; docType: string }): Promise<IngestResult>;
  cancel(docKey: string, reason: string): Promise<{ requested: boolean; reversed: number; cancelled?: boolean }>;
  get(docKey: string): Promise<LedgerDocStatus | null>;
  allocateDebt(input: { partnerCode: string; from: string; to: string; amount: number }): Promise<{ allocated: number }>;
}
/** Khoá cổng — tên "ledger" (cầu nối ctx.ledger của lõi tìm đúng tên này). */
export const LEDGER = definePort<LedgerPort>('ledger');

/** Phần thật do Kernel kế toán cấp (cùng các hàm trước đây truyền cho registerLedgerReader / Submitter / CancelGate). */
export interface LedgerBackend {
  read(tx: Db, tenantId: string, q: LedgerQuery): Promise<LedgerQueryRow[]>;
  submit(tx: Db, auth: AuthContext, doc: Record<string, unknown>): Promise<IngestResult>;
  cancel(tx: Db, auth: AuthContext, docKey: string, reason: string): Promise<{ requested: boolean; reversed: number; cancelled?: boolean }>;
  get(tx: Db, tenantId: string, docKey: string): Promise<LedgerDocStatus | null>;
  allocate(tx: Db, tenantId: string, input: { partnerCode: string; from: string; to: string; amount: number }, actor: string): Promise<{ allocated: number }>;
}

/** Bản cổng cho một lời gọi: module = tiền tố mã action. */
export function ledgerPortFor(b: LedgerBackend, c: PortCall): LedgerPort {
  const mod = c.actionId.split('.')[0]!;
  const writeOnly = (what: string) => { if (c.effect !== 'write') throw new Error(`Action đọc ${c.actionId} không được ${what} (chỉ trong action ghi)`); };
  const who = (): AuthContext => { if (!c.auth) throw Errors.unauthorized(); return c.auth; };
  return {
    query: (q) => b.read(c.tx, c.tenantId, q),
    submit: async (doc) => { writeOnly('nộp chứng từ'); return b.submit(c.tx, who(), ownDocument(mod, doc, 'module')); },
    cancel: async (docKey, reason) => { writeOnly('huỷ chứng từ'); const a = who(); ownDocument(mod, { docKey }, 'module'); return b.cancel(c.tx, a, docKey, reason); },
    get: async (docKey) => { ownDocument(mod, { docKey }, 'module'); return b.get(c.tx, c.tenantId, docKey); },
    allocateDebt: async (input) => {
      writeOnly('đối trừ công nợ'); const a = who();
      ownDocument(mod, { docKey: input.from }, 'module'); ownDocument(mod, { docKey: input.to }, 'module');
      return b.allocate(c.tx, c.tenantId, input, a.actor);
    },
  };
}

/** App gọi một lần lúc khởi động. */
export function provideLedgerPort(b: LedgerBackend): void { providePort(LEDGER, (c) => ledgerPortFor(b, c)); }
