// @bizcity-layer D modules/ke-toan
// [2026-12-24 02:40 PM Johnny Chu - Chu Hoàng Anh] BL-30 — API Store Day: xem ngày, đóng, mở lại, chuyển sổ, tra lần chuyển (hợp đồng store-day-transfer@0-nhap cho Lane 2)
/**
 *   GET  /api/v1/ke-toan/store-day?branchCode=&date=       bản đọc: trạng thái, lịch sử, mốc dữ liệu, chứng từ pending / posted / error, các lần chuyển
 *   POST /api/v1/ke-toan/store-day/close                 đóng ngày (mô hình BL-30: nguồn · kiểm · người ký · phiên bản), so `expectedRev`, `watermark`
 *   POST /api/v1/ke-toan/store-day/reopen                mở lại (quyền riêng + lý do); dừng lần chuyển chưa xong; không mở kỳ
 *   POST /api/v1/ke-toan/store-day/transfer              cấp (và chạy, mặc định) lần chuyển của quyết định hiện hành; gửi lại = chạy phần còn thiếu
 *   GET  /api/v1/ke-toan/store-day/transfer/:id          tra lần chuyển theo mã (mất kết nối: đọc kết quả thật trước khi thử lại)
 * Đóng ngày là QUYẾT ĐỊNH, chuyển sổ là GHI (STORE-DAY §7 dòng 2). Mọi kiểm ở máy chủ, lúc thực hiện; giao diện chỉ hiển thị.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { sql } from 'kysely';
import { defineAction, mountActions, sameTx, type AnyActionDef } from '@bizcity/platform/core/actions';
import { AppError, Errors } from '../../../core/errors.js';
import type { AuthContext } from '../../../core/auth.js';
import type { Db } from '../../../db/client.js';
import { perm } from '../../../modules/access/permissions.js';
import {
  getStoreDayTransfer, grantStoreDayTransfer, lockStoreDay, readStoreDay, runStoreDayTransfer, saveStoreDay, stopStoreDayTransfers,
  storeDayDocs, storeDayScopeOf, storeDayTransfers, storeDayWatermark,
} from '@ketoan/kernel';
import { getSetting, settingsRegistry } from '@bizcity/platform/core/settings';
import { apply, decideClose, qrWaitHoursOf, withQrWait, QR_WAIT_DEFAULT_HOURS, type DayRecord, type Finding, type Versions } from './store-day.js';
import type { StoreDayRef } from './contract.js';
import { storeDaySource } from './nguon.js';
import { registerSubscribers } from '../../../core/events.js';
import { storeDayDutySubscriber } from './theo-nghia-vu.js';

export const STORE_DAY_TRANSFER_CONTRACT = 'store-day-transfer@0-nhap' as const;
const tags = ['Kế toán: Store Day (đóng ngày, chuyển sổ)'];
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
const shop = z.string().trim().min(1).max(32);
const anyOut = z.custom<object>((v) => typeof v === 'object' && v !== null);
/** Phiên bản luật của bước đóng; đổi khi luật đóng đổi (so lúc kiểm ↔ lúc ký). */
const RULE_VERSION = 'store-day@0-nhap';

// [2026-12-24 08:05 PM Johnny Chu - Chu Hoàng Anh] BL-30-CHT — cửa hàng trưởng chỉ đóng / xem / chuyển ngày của chi nhánh mình (STORE-DAY §7 dòng 14). Tên `branchCode` để lớp phạm vi chi nhánh (quyen-chi-nhanh) nhận ra chi nhánh của yêu cầu và cộng quyền của vai trò gán tại đó; kiểm lại ở đây để header chi nhánh đang làm không thay được chi nhánh trong thân lệnh.
async function branchIdOf(trx: Db, auth: AuthContext, code: string): Promise<string> {
  const scope = (auth as { branchScope?: readonly string[] | null }).branchScope;
  if (scope && !scope.includes(code)) throw Errors.forbidden(`Bạn không làm việc ở chi nhánh ${code} — chỉ ở: ${scope.join(', ') || '(chưa giao)'} (BRANCH_OUT_OF_SCOPE)`);
  const r = (await sql<{ id: string }>`SELECT id::text AS id FROM branches WHERE tenant_id = ${auth.tenantId} AND code = ${code}`.execute(trx)).rows[0];
  if (!r) throw Errors.validation(`Không có chi nhánh ${code}`, { field: 'branchCode' });
  return r.id;
}

// [2026-12-24 06:40 PM Johnny Chu - Chu Hoàng Anh] BL-30-SUA — đọc nguồn MỘT chỗ cho bản đọc và lệnh đóng; khoản QR đang chờ lấy hạn theo khoá cấu hình (STORE-DAY §7 dòng 6)
export const QR_WAIT_KEY = 'bizcity.pos.qr_wait_hours';
async function qrWaitHours(trx: Db, tenantId: string): Promise<number> {
  // Khoá do module POS khai; đơn vị tắt module POS thì không có khoá — dùng mặc định (không có chứng từ POS để chờ)
  if (!settingsRegistry().has(QR_WAIT_KEY)) return QR_WAIT_DEFAULT_HOURS;
  return qrWaitHoursOf((await getSetting(trx, tenantId, QR_WAIT_KEY)).value);
}
async function readSource(trx: Db, tenantId: string, ref: StoreDayRef) {
  const port = storeDaySource();
  const hours = await qrWaitHours(trx, tenantId);
  const [expected, receivedKeys, findings, portMark] = port
    ? await Promise.all([port.expected(ref), port.receivedKeys(ref), port.findings(ref), port.watermark(ref)])
    : [[], new Set<string>(), [] as Finding[], ''];
  return { expected, receivedKeys, findings: withQrWait(findings, hours), portMark, qrWaitHours: hours };
}

const toRecord = (key: string, r: Awaited<ReturnType<typeof readStoreDay>>): DayRecord => r
  ? { key, state: r.state, rev: r.rev, needsReevaluation: r.needsReevaluation, checks: r.checks as DayRecord['checks'], decisions: r.decisions as unknown as DayRecord['decisions'] }
  : { key, state: 'chua-dong', rev: 0, needsReevaluation: false, checks: [{ no: 1, cause: 'dau' }], decisions: [] };

/** Bản đọc cho Lane 2 (BL-30-CONG-GHI-SO §6). Không suy "đã ghi sổ" từ "đã đóng". */
export async function storeDayView(trx: Db, auth: AuthContext, branch: string, date: string) {
  const branchId = await branchIdOf(trx, auth, branch);
  const scope = await storeDayScopeOf(trx, auth.tenantId);
  const rec = await readStoreDay(trx, auth.tenantId, branchId, date);
  const ref = { tenant: auth.tenantId, store: branch, businessDate: date };
  const { expected, receivedKeys, findings, portMark, qrWaitHours: qrHours } = await readSource(trx, auth.tenantId, ref);
  const watermark = await storeDayWatermark(trx, auth.tenantId, branchId, date, portMark);
  // [2026-12-24 06:10 PM Johnny Chu - Chu Hoàng Anh] BL-30 — kiểm trước cho người ký: cùng decideClose và cùng cổng nguồn với lệnh đóng (không lệch giữa màn và máy chủ); quyền do runtime kiểm lúc ký
  const versions: Versions = { rule: RULE_VERSION, authz: 'live', dataWatermark: watermark };
  const pre = decideClose({ ...ref, expected, receivedKeys, findings, now: new Date().toISOString(), signer: { id: auth.actor, canClose: true }, checkedAt: versions, signingAt: versions });
  const transfers = rec ? await storeDayTransfers(trx, auth.tenantId, rec.id) : [];
  const state = rec?.state ?? 'chua-dong';
  const reasons: { code: string; message: string; hint: string; help_code: string }[] = [];
  const r = (code: string, message: string, hint: string) => reasons.push({ code, message, hint, help_code: `store_day_${code.toLowerCase()}` });
  if (!scope) r('STORE_DAY_OFF', 'Đơn vị không áp Store Day (POS ghi sổ ngay)', 'Không cần đóng ngày để ghi sổ.');
  if (state !== 'da-dong') r('STORE_DAY_NOT_CLOSED', `Ngày ${date} ${state === 'da-mo-lai' ? 'đã mở lại' : 'chưa đóng'}`, 'Đóng ngày trước, rồi chuyển sổ.');
  if (rec?.needsReevaluation) r('STORE_DAY_DECISION_STALE', `Ngày ${date} có dữ liệu đến muộn sau khi đóng: cần kiểm lại`, 'Kiểm lại và đóng lại ngày, rồi chuyển sổ.');
  return {
    contract: STORE_DAY_TRANSFER_CONTRACT, tenant: auth.tenantId, branch, businessDate: date,
    inScope: Boolean(scope && !scope.exceptBranches.includes(branch)), exceptBranch: Boolean(scope?.exceptBranches.includes(branch)),
    state, rev: rec?.rev ?? 0, needsReevaluation: rec?.needsReevaluation ?? false, watermark,
    canTransfer: reasons.length === 0, reasons,
    canClose: pre.allowed && (state !== 'da-dong' || Boolean(rec?.needsReevaluation)), closeReasons: pre.reasons,
    source: pre.source, check: { state: pre.check.state, blocking: pre.check.blocking.length, waiting: pre.check.waiting.length },
    qrWaitHours: qrHours,
    checks: rec?.checks ?? [{ no: 1, cause: 'dau' }], history: rec?.decisions ?? [],
    docs: await storeDayDocs(trx, auth.tenantId, branchId, date),
    transfers,
  };
}

const closeInput = z.object({
  branchCode: shop, date: day,
  expectedRev: z.number().int().min(0).describe('rev người ký đang nhìn thấy; lệch ⇒ REV_CONFLICT'),
  watermark: z.string().max(64).optional().describe('mốc dữ liệu lúc kiểm (GET store-day); lệch mốc lúc ký ⇒ EVIDENCE_STALE'),
});
const reopenInput = z.object({ branchCode: shop, date: day, expectedRev: z.number().int().min(0), reason: z.string().trim().max(500).default('') });
const transferInput = z.object({ branchCode: shop, date: day, run: z.boolean().default(true).describe('false = chỉ cấp lần chuyển (Được phép chuyển), chưa ghi'),
  limit: z.number().int().min(1).max(500).optional().describe('ghi tối đa n chứng từ lượt này; còn pending > 0 thì gọi lại') });

const refuse = (x: { code: string; message: string; hint: string; help_code: string }) =>
  x.code === 'SIGNER_NOT_AUTHORIZED' || x.code === 'REOPEN_NOT_AUTHORIZED' ? new AppError('FORBIDDEN', `${x.message} (${x.code})`, 403, { storeDay: x }) : Errors.conflict(`${x.message} (${x.code})`, { storeDay: x });

async function close(trx: Db, auth: AuthContext, i: z.infer<typeof closeInput>) {
  const branchId = await branchIdOf(trx, auth, i.branchCode);
  const row = await lockStoreDay(trx, auth.tenantId, branchId, i.date);
  const rec = toRecord(`${auth.tenantId}|${i.branchCode}|${i.date}`, await readStoreDay(trx, auth.tenantId, branchId, i.date));
  const ref = { tenant: auth.tenantId, store: i.branchCode, businessDate: i.date };
  const { expected, receivedKeys, findings, portMark } = await readSource(trx, auth.tenantId, ref);
  const mark = await storeDayWatermark(trx, auth.tenantId, branchId, i.date, portMark);
  const now = new Date().toISOString();
  const signingAt: Versions = { rule: RULE_VERSION, authz: 'live', dataWatermark: mark };
  const checkedAt: Versions = { ...signingAt, dataWatermark: i.watermark ?? mark };
  // Quyền pos:close-day đã được runtime kiểm ĐÚNG LÚC gọi (không cache); tới đây là có quyền.
  const decision = decideClose({ ...ref, expected, receivedKeys, findings, now, signer: { id: auth.actor, canClose: true }, checkedAt, signingAt });
  const res = apply(rec, { type: 'close', by: auth.actor, expectedRev: i.expectedRev, decision });
  if (!res.ok) throw refuse(res.reason);
  if (!res.noop) await saveStoreDay(trx, row.id, res.record);
  return { noop: Boolean(res.noop), decision: { allowed: decision.allowed, source: decision.source, check: { state: decision.check.state, blocking: decision.check.blocking.length, waiting: decision.check.waiting.length }, opensPeriod: false, locksPeriod: false } };
}

async function reopen(trx: Db, auth: AuthContext, i: z.infer<typeof reopenInput>) {
  const branchId = await branchIdOf(trx, auth, i.branchCode);
  const row = await lockStoreDay(trx, auth.tenantId, branchId, i.date);
  const rec = toRecord(`${auth.tenantId}|${i.branchCode}|${i.date}`, await readStoreDay(trx, auth.tenantId, branchId, i.date));
  // Quyền pos:close-day-reopen do runtime kiểm lúc gọi; mô hình kiểm lý do và trạng thái.
  const res = apply(rec, { type: 'reopen', by: auth.actor, expectedRev: i.expectedRev, canReopen: true, reason: i.reason, at: new Date().toISOString() });
  if (!res.ok) throw refuse(res.reason);
  await saveStoreDay(trx, row.id, res.record);
  const stopped = await stopStoreDayTransfers(trx, row.id, `Mở lại ngày: ${i.reason}`);
  return { stoppedTransfers: stopped, opensPeriod: false };
}

async function transfer(trx: Db, auth: AuthContext, i: z.infer<typeof transferInput>) {
  const branchId = await branchIdOf(trx, auth, i.branchCode);
  const id = await grantStoreDayTransfer(trx, auth, branchId, i.date);
  return i.run ? runStoreDayTransfer(trx, auth, id, { limit: i.limit }) : getStoreDayTransfer(trx, auth.tenantId, id);
}

export const storeDayActions: AnyActionDef[] = [
  defineAction({
    id: 'ke-toan.store-day.close', title: 'Đóng ngày cửa hàng (Store Day): quyết định, chưa ghi sổ', tags,
    get permission() { return perm('pos:close-day'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: closeInput, output: anyOut, expose: { http: { method: 'POST', path: '/api/v1/ke-toan/store-day/close' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'store_day' },
    handler: (ctx, i) => sameTx(ctx.data.tx, async (trx) => ({ ...(await close(trx, ctx.legacyAuth, i)), view: await storeDayView(trx, ctx.legacyAuth, i.branchCode, i.date) })),
  }),
  defineAction({
    id: 'ke-toan.store-day.reopen', title: 'Mở lại ngày đã đóng (quyền riêng, bắt buộc lý do; không mở kỳ)', tags,
    get permission() { return perm('pos:close-day-reopen'); }, effect: 'write', sideEffects: ['documents'], idempotency: 'natural',
    input: reopenInput, output: anyOut, expose: { http: { method: 'POST', path: '/api/v1/ke-toan/store-day/reopen' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'store_day' },
    handler: (ctx, i) => sameTx(ctx.data.tx, async (trx) => ({ ...(await reopen(trx, ctx.legacyAuth, i)), view: await storeDayView(trx, ctx.legacyAuth, i.branchCode, i.date) })),
  }),
  defineAction({
    id: 'ke-toan.store-day.transfer', title: 'Chuyển sổ ngày đã đóng: cấp và chạy lần chuyển (gửi lại = chạy phần còn thiếu)', tags,
    permission: 'documents:write', effect: 'write', sideEffects: ['ledger'], idempotency: 'natural',
    input: transferInput, output: anyOut, expose: { http: { method: 'POST', path: '/api/v1/ke-toan/store-day/transfer' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'store_day_transfer' },
    handler: (ctx, i) => sameTx(ctx.data.tx, async (trx) => (await transfer(trx, ctx.legacyAuth, i))!),
  }),
  defineAction({
    id: 'ke-toan.store-day.get', title: 'Bản đọc Store Day: trạng thái, lịch sử, chứng từ chờ / đã ghi / lỗi, lần chuyển', tags,
    permission: 'documents:read', effect: 'read', idempotency: 'none',
    input: z.object({ branchCode: shop, date: day }), output: anyOut, expose: { http: { method: 'GET', path: '/api/v1/ke-toan/store-day' }, mcp: false, ai: 'read' },
    handler: (ctx, i) => sameTx(ctx.data.tx, (trx) => storeDayView(trx, ctx.legacyAuth, i.branchCode, i.date)),
  }),
  defineAction({
    id: 'ke-toan.store-day.transfer-get', title: 'Tra lần chuyển sổ theo mã', tags,
    permission: 'documents:read', effect: 'read', idempotency: 'none',
    input: z.object({ id: z.string().regex(/^\d+$/) }), output: anyOut, expose: { http: { method: 'GET', path: '/api/v1/ke-toan/store-day/transfer/:id' }, mcp: false, ai: 'read' },
    handler: (ctx, i) => sameTx(ctx.data.tx, async (trx) => {
      const t = await getStoreDayTransfer(trx, ctx.legacyAuth.tenantId, i.id);
      if (!t) throw Errors.notFound('lần chuyển sổ');
      return t;
    }),
  }),
];

export async function storeDayRoutes(app: FastifyInstance): Promise<void> {
  mountActions(app, storeDayActions);
  // [2026-12-24 09:00 PM Johnny Chu - Chu Hoàng Anh] BL-30-HOITU-L1 — nghe nghĩa vụ lõi pos.close-day khi phân hệ Kế toán bật (đăng ký lại cùng định nghĩa: không lỗi)
  registerSubscribers([storeDayDutySubscriber]);
}
