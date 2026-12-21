// @bizcity-layer K kernel/intake
// [2026-11-07 03:57 PM Johnny Chu - Chu Hoàng Anh] PHASE-029 — gói K3 đợt 1 (PHASE-030, D030-16): sự việc tự lập luôn ghi created_by (auth.actor khi không truyền)
// [2026-10-30 07:06 PM Johnny Chu - Chu Hoàng Anh] PHASE-004 — một cửa ghi sổ: eventStore cho phiếu tay, kết chuyển, khấu hao, giá vốn.
// [2026-10-30 07:46 PM Johnny Chu - Chu Hoàng Anh] PHASE-006 — transactional outbox, subscriber, đồng hồ, correlation_id.
// [2026-10-30 09:03 PM Johnny Chu - Chu Hoàng Anh] PHASE-005 — chính sách kế toán có phiên bản + ngày hiệu lực (ADR-0009).
// [2026-11-01 04:39 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — dời từ apps/api/src/modules/documents/event-store.ts sang packages/kernel (@bizcity/kernel, D010-7 chặng 3); import Platform qua @bizcity/platform
/**
 * Cửa ghi sổ cho sự việc do Kernel tự lập (phiếu kế toán tay, số dư đầu kỳ, kết chuyển, khấu hao / phân bổ, giá vốn).
 * Chứng từ nhận từ nguồn ngoài đi postDocumentIn() (luật định khoản); các dịch vụ trên tự dựng dòng Nợ / Có nên không
 * qua luật, nhưng phải đi chung chuỗi phiên bản này để sổ truy vết được (STD-DOM-1, -11; AP-1, AP-5):
 *
 *   lock(docKey) → reverseActive() → saveVersion() → post() → markPosted()      (hoặc cancel() khi không còn số)
 *
 * - Bút toán luôn gắn (sự việc, phiên bản): post() tự điền sourceDocumentId / sourceVersion.
 * - markPosted() đặt posted_version = phiên bản vừa ghi, ghi posting_log và phát bizcity.ledger.entry.posted — chung một chỗ.
 * - cancel() phát bizcity.ledger.entry.reversed khi có bút toán bị đảo.
 * - Ngoài modules/{ledger,posting,documents} không gọi ledgerService (SC-KERNEL-3, R-LEDGER-4).
 */
import type { Db } from '@bizcity/platform/db/client';
import type { Account } from '@ketoan/legacy/db-types';
import type { AuthContext } from '@bizcity/platform/core/auth';
import { ledgerRepository } from '../ledger/ledger.repository.js';
import { ledgerService } from '../ledger/ledger.service.js';
import type { DraftEntry } from '../ledger/ledger.types.js';
import { documentRepository } from './document.repository.js';
import { logPosting } from './document.service.js';
import { emitKernelEvent } from './kernel-events.js';

type Accounts = Map<string, Account>;
type EventRow = NonNullable<Awaited<ReturnType<typeof documentRepository.findByKeyForUpdate>>>;

/** Nội dung một phiên bản sự việc (các cột của accounting_events đổi theo phiên bản). */
export interface EventVersionFields {
  branch_id: string;
  doc_date: string;
  total: number;
  payload: string;
  partner_id?: string | null;
}

export const eventStore = {
  /** Khoá dòng sự việc theo docKey tới hết giao dịch; chưa có thì trả undefined. */
  lock(trx: Db, tenantId: string, docKey: string) {
    return documentRepository.findByKeyForUpdate(trx, tenantId, docKey);
  },

  /** Đảo (ghi số âm) mọi bút toán còn hiệu lực của sự việc. Trả số bút toán đã đảo. */
  async reverseActive(trx: Db, auth: AuthContext, eventId: string, accounts: Accounts, reason: string): Promise<number> {
    const active = await ledgerRepository.findActiveEntriesBySource(trx, auth.tenantId, eventId);
    for (const e of active) await ledgerService.reverse(trx, auth.tenantId, auth.actor, e.id, accounts, reason);
    return active.length;
  },

  // [2026-12-21 10:00 AM Nguyễn Văn Thủy] HT — đảo MỘT bút toán (bút toán giá vốn của phiếu khi tính lại đổi cấu trúc dòng); bút toán chính của phiếu giữ nguyên (đóng góp)
  /** Đảo một bút toán còn hiệu lực. */
  async reverseEntry(trx: Db, auth: AuthContext, entryId: string, accounts: Accounts, reason: string): Promise<void> {
    await ledgerService.reverse(trx, auth.tenantId, auth.actor, entryId, accounts, reason);
  },

  /**
   * Lưu phiên bản mới: sự việc đã có thì cất phiên bản cũ (accounting_event_versions) rồi ghi đè, phiên bản + 1;
   * chưa có thì thêm, phiên bản 1. Không đụng sổ.
   */
  async saveVersion(
    trx: Db,
    auth: AuthContext,
    existing: EventRow | undefined,
    v: { docKey: string; docType: string; docNo: string; sourceSystem?: string; createdBy?: string; fields: EventVersionFields },
  ): Promise<{ id: string; version: number }> {
    const version = (existing?.version ?? 0) + 1;
    if (existing) {
      await documentRepository.archiveVersion(trx, existing.id, existing.version, existing.payload, existing.received_at);
      await documentRepository.update(trx, existing.id, { ...v.fields, version, received_at: new Date() });
      return { id: existing.id, version };
    }
    const created = await documentRepository.insert(trx, {
      tenant_id: auth.tenantId, source_system: v.sourceSystem ?? 'manual', doc_key: v.docKey, doc_type: v.docType, doc_no: v.docNo,
      // Người tạo bắt buộc (0081, D030-16): sự việc Kernel tự lập (khấu hao, giá vốn, khoá sổ…) ghi người / khoá đã chạy tác vụ.
      invoice_no: null, partner_id: null, created_by: v.createdBy || auth.actor, ...v.fields, version,
    });
    return { id: created.id, version };
  },

  /** Ghi một bút toán của phiên bản `version` của sự việc. */
  post(
    trx: Db,
    auth: AuthContext,
    event: { id: string; version: number },
    entry: Omit<DraftEntry, 'sourceDocumentId' | 'sourceVersion' | 'isReversal' | 'reversesEntryId'>,
    accounts: Accounts,
  ): Promise<{ id: string; entryNo: string }> {
    return ledgerService.post(trx, auth.tenantId, auth.actor, { ...entry, sourceDocumentId: event.id, sourceVersion: event.version }, accounts);
  },

  /** Chốt phiên bản đã vào sổ: status posted, posted_version = version, một dòng posting_log, sự kiện entry.posted. */
  async markPosted(
    trx: Db,
    auth: AuthContext,
    v: { id: string; version: number; docKey: string; docType: string; docNo: string; entryIds: string[]; reversed?: number; total?: number | null; action?: 'post' | 'repost'; policyVersion?: number | null },
  ): Promise<void> {
    await documentRepository.update(trx, v.id, { status: 'posted', posted_at: new Date(), posted_version: v.version, error_code: null, error_message: null });
    await logPosting(trx, {
      tenantId: auth.tenantId, eventId: v.id, docType: v.docType, docNo: v.docNo, version: v.version,
      action: v.action ?? (v.version > 1 ? 'repost' : 'post'), entryIds: v.entryIds, reversed: v.reversed ?? 0, total: v.total, actor: auth.actor, policyVersion: v.policyVersion ?? null,
    });
    await emitKernelEvent(trx, auth, 'bizcity.ledger.entry.posted', v.docKey, {
      docKey: v.docKey, docType: v.docType, docNo: v.docNo, version: v.version, entryIds: v.entryIds, reversed: v.reversed ?? 0, total: v.total ?? null,
    });
  },

  /** Huỷ sự việc (người gọi đã đảo hết bút toán): status cancelled + posting_log. */
  async cancel(trx: Db, auth: AuthContext, row: EventRow, v: { message: string; reversed?: number }): Promise<void> {
    await documentRepository.update(trx, row.id, { status: 'cancelled', error_message: v.message });
    await logPosting(trx, {
      tenantId: auth.tenantId, eventId: row.id, docType: row.doc_type, docNo: row.doc_no, version: row.version,
      action: 'cancel', reversed: v.reversed ?? 0, message: v.message, actor: auth.actor,
    });
    if (v.reversed) {
      await emitKernelEvent(trx, auth, 'bizcity.ledger.entry.reversed', row.doc_key, {
        docKey: row.doc_key, docType: row.doc_type, docNo: row.doc_no, version: row.version, reversed: v.reversed, reason: 'cancel',
      });
    }
  },

  /**
   * Ngoại lệ đóng danh sách của RULE-LEDGER: ghi đè số tiền cặp dòng chờ giá vốn (cost_fill), không đảo bút toán.
   * Chỉ tính giá vốn (modules/inventory/costing.service.ts) được gọi.
   */
  overwriteCostPairs(trx: Db, tenantId: string, pairs: { entryId: string; pairNo: number; amount: number }[], accounts: Accounts): Promise<number> {
    return ledgerService.overwriteCostPairs(trx, tenantId, pairs, accounts);
  },
};
