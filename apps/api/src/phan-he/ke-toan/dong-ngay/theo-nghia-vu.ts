// @bizcity-layer D modules/ke-toan
// [2026-12-24 09:00 PM Johnny Chu - Chu Hoàng Anh] BL-30-HOITU-L1 — hội tụ đóng ngày về nghĩa vụ lõi pos.close-day (BL-30-HOI-TU-LANE-2 §2, việc L1-H1 + L1-H2)
/**
 * Kernel nghe quyết định của nghĩa vụ lõi `pos.close-day` (một nghĩa vụ mỗi chi nhánh × ngày kinh doanh, POS khai):
 *   core.duty.signed     ⇒ ngày ở Kernel thành "đã đóng" (ghi quyết định kèm mã quyết định của lõi), cấp và chạy lần chuyển
 *   core.duty.reopened   ⇒ ngày thành "đã mở lại", dừng lần chuyển chưa xong
 *   core.duty.recheck    ⇒ ngày đã đóng bị bắt đánh giá lại, dừng lần chuyển chưa xong (chữ ký cũ không còn đủ để ghi sổ)
 *   ke-toan.store-day.late (Kernel phát khi ngày đã đóng nhận dữ liệu muộn / huỷ chứng từ) ⇒ reevaluateDuties: lõi giữ chữ ký,
 *     đưa nghĩa vụ sang "cần kiểm lại"; ký lại ⇒ lần chuyển mới
 * Lần chuyển ghi theo lô; còn chứng từ chờ thì phát tiếp `ke-toan.store-day.transfer-continue` cho lô sau (mỗi lô một giao dịch ngắn).
 * Đơn vị chưa đăng ký phạm vi Store Day (cổng tắt) hoặc chi nhánh ghi ngay: không làm gì — Kernel không giữ chứng từ nào để chuyển.
 * Người ghi trên nhật ký ghi sổ là người ký nghĩa vụ; quyền ký do lõi kiểm lúc ký (`pos:close-day`, ghế theo chi nhánh).
 */
import { sql } from 'kysely';
import { defineSubscriber, type EventEnvelope, type SubscriberContext } from '../../../core/events.js';
import type { AuthContext } from '../../../core/auth.js';
import type { Db } from '../../../db/client.js';
import { reevaluateDuties } from '@bizcity/platform/entity/workspace-duty';
import { grantStoreDayTransfer, lockStoreDay, readStoreDay, runStoreDayTransfer, saveStoreDay, stopStoreDayTransfers, storeDayScopeOf } from '@ketoan/kernel';

/** Kiểu nghĩa vụ đóng ngày cửa hàng (BA-G3-1). Tên không đổi sau khi phát hành. */
export const CLOSE_DAY_DUTY = 'pos.close-day';
/** = STORE_DAY_LATE_EVENT của Kernel (packages/kernel/src/modules/store-day/gate.ts). */
export const STORE_DAY_LATE = 'ke-toan.store-day.late';
export const STORE_DAY_CONTINUE = 'ke-toan.store-day.transfer-continue';
/** Số chứng từ ghi mỗi lô (một giao dịch giao sự kiện). */
export const TRANSFER_BATCH = 200;
const ID = 'ke-toan.store-day-duty';
const SUPERSEDED = new Set(['STORE_DAY_DECISION_STALE', 'STORE_DAY_NOT_CLOSED']);

interface DutyEventData { type: string; place?: { type: string; id?: string }; businessDate: string; duty: string; decision: string; revision: number; inputHash: string }

function signerAuth(tenantId: string, actor: string): AuthContext {
  return { tenantId, actor, actorName: `Nghĩa vụ ${CLOSE_DAY_DUTY}`, kind: 'user', role: null, roles: [], permissions: new Set() } as AuthContext;
}

/** Chi nhánh của nghĩa vụ, khi Store Day đang áp cho chi nhánh đó; ngoài ra null (không làm gì). */
async function placeOf(trx: Db, tenantId: string, d: DutyEventData): Promise<{ branchId: string } | null> {
  if (d.type !== CLOSE_DAY_DUTY || d.place?.type !== 'branch' || !d.place.id) return null;
  const scope = await storeDayScopeOf(trx, tenantId);
  if (!scope) return null;
  const b = (await sql<{ code: string }>`SELECT code FROM branches WHERE tenant_id = ${tenantId} AND id = ${d.place.id}`.execute(trx)).rows[0];
  if (!b || scope.exceptBranches.includes(b.code)) return null;
  return { branchId: d.place.id };
}

async function runBatch(ctx: SubscriberContext, auth: AuthContext, transferId: string): Promise<void> {
  const v = await runStoreDayTransfer(ctx.tx as unknown as Db, auth, transferId, { limit: TRANSFER_BATCH });
  // Chỉ phát tiếp khi còn chứng từ CHỜ (lỗi thì dừng, người xem ở màn Store Day): số chờ giảm mỗi lô nên khoá chống trùng không lặp.
  if (v.status !== 'dung' && v.pending > 0) {
    await ctx.emit(STORE_DAY_CONTINUE, { transferId, actor: auth.actor }, { subject: `store-day-transfer:${transferId}`, dedupeKey: `store-day-continue:${transferId}:${v.pending}` });
  }
}

async function onSigned(ctx: SubscriberContext, evt: EventEnvelope, d: DutyEventData): Promise<void> {
  const trx = ctx.tx as unknown as Db;
  const at = await placeOf(trx, ctx.tenantId, d);
  if (!at) return;
  const row = await lockStoreDay(trx, ctx.tenantId, at.branchId, d.businessDate);
  const rec = await readStoreDay(trx, ctx.tenantId, at.branchId, d.businessDate);
  const decisions = rec?.decisions ?? [];
  // Giao lại cùng quyết định: không ghi quyết định thứ hai; đã đóng sạch (vd đóng ở API BL-30): không tăng rev, lần chuyển hiện hành vẫn dùng được.
  const seen = decisions.some((x) => x.dutyDecision === d.decision);
  if (!seen && !(row.trang_thai === 'da-dong' && !row.can_kiem_lai)) {
    const rev = row.rev + 1;
    await saveStoreDay(trx, row.id, {
      state: 'da-dong', rev, needsReevaluation: false, checks: rec?.checks ?? [{ no: 1, cause: 'dau' }],
      decisions: [...decisions, { rev, type: 'close', by: evt.actor.id, at: evt.occurredAt, via: CLOSE_DAY_DUTY, duty: d.duty, dutyDecision: d.decision, dutyRevision: d.revision, inputHash: d.inputHash, opensPeriod: false }],
    });
  }
  const auth = signerAuth(ctx.tenantId, evt.actor.id);
  await runBatch(ctx, auth, await grantStoreDayTransfer(trx, auth, at.branchId, d.businessDate));
}

async function onReopenedOrRecheck(ctx: SubscriberContext, evt: EventEnvelope, d: DutyEventData, kind: 'reopened' | 'recheck'): Promise<void> {
  const trx = ctx.tx as unknown as Db;
  const at = await placeOf(trx, ctx.tenantId, d);
  if (!at) return;
  const row = await lockStoreDay(trx, ctx.tenantId, at.branchId, d.businessDate);
  const rec = await readStoreDay(trx, ctx.tenantId, at.branchId, d.businessDate);
  if (!rec || row.trang_thai !== 'da-dong') return;
  const decisions = rec.decisions;
  if (decisions.some((x) => x.dutyDecision === d.decision)) return;
  if (kind === 'reopened') {
    const rev = row.rev + 1;
    await saveStoreDay(trx, row.id, { state: 'da-mo-lai', rev, needsReevaluation: rec.needsReevaluation, checks: rec.checks,
      decisions: [...decisions, { rev, type: 'reopen', by: evt.actor.id, at: evt.occurredAt, reason: `Mở lại nghĩa vụ ${CLOSE_DAY_DUTY}`, via: CLOSE_DAY_DUTY, duty: d.duty, dutyDecision: d.decision, opensPeriod: false }] });
    await stopStoreDayTransfers(trx, row.id, `Mở lại nghĩa vụ ${CLOSE_DAY_DUTY} (quyết định ${d.decision})`);
    return;
  }
  if (!rec.needsReevaluation) await saveStoreDay(trx, row.id, { state: rec.state, rev: rec.rev, needsReevaluation: true,
    checks: [...rec.checks, { no: rec.checks.length + 1, cause: 'kiem-lai-nghia-vu', at: evt.occurredAt }],
    decisions: [...decisions, { rev: rec.rev, type: 'recheck', by: evt.actor.id, at: evt.occurredAt, via: CLOSE_DAY_DUTY, duty: d.duty, dutyDecision: d.decision }] });
  await stopStoreDayTransfers(trx, row.id, `Nghĩa vụ ${CLOSE_DAY_DUTY} cần kiểm lại (quyết định ${d.decision})`);
}

export const storeDayDutySubscriber = defineSubscriber({
  id: 'ke-toan.store-day-duty', module: 'ke-toan',
  on: ['core.duty.signed', 'core.duty.reopened', 'core.duty.recheck', STORE_DAY_LATE, STORE_DAY_CONTINUE],
  handle: async (ctx, evt) => {
    if (evt.type === STORE_DAY_LATE) {
      const d = evt.data as { branchId: string; businessDate: string; dayPart?: string };
      // [2027-01-02 01:35 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — phần ngày của nguồn không quầy không thuộc nghĩa vụ pos.close-day; nghĩa vụ riêng là đợt 5
      if (d.dayPart) return;
      await reevaluateDuties(ctx.tx as unknown as Db, ctx.tenantId, { businessDate: d.businessDate, type: CLOSE_DAY_DUTY, place: { type: 'branch', id: d.branchId } }, `subscriber:${ID}`);
      return;
    }
    if (evt.type === STORE_DAY_CONTINUE) {
      const d = evt.data as { transferId: string; actor: string };
      try {
        await runBatch(ctx, signerAuth(ctx.tenantId, d.actor), d.transferId);
      } catch (e) {
        // Lần chuyển đã bị dừng (mở lại, kiểm lại, quyết định mới) giữa hai lô: lô sau không còn việc, không thử lại.
        if (SUPERSEDED.has((e as { details?: { storeDay?: { code?: string } } }).details?.storeDay?.code ?? '')) return;
        throw e;
      }
      return;
    }
    const d = evt.data as unknown as DutyEventData;
    if (evt.type === 'core.duty.signed') return onSigned(ctx, evt, d);
    return onReopenedOrRecheck(ctx, evt, d, evt.type === 'core.duty.reopened' ? 'reopened' : 'recheck');
  },
});
