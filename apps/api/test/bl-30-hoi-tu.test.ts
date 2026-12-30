// [2026-12-24 09:15 PM Johnny Chu - Chu Hoàng Anh] BL-30-HOITU-L1 — hội tụ đóng ngày về nghĩa vụ lõi pos.close-day: ký ⇒ chuyển sổ, dữ liệu muộn ⇒ kiểm lại, mở lại ⇒ dừng (BL-30-HOI-TU-LANE-2 §2, §4 bước 4)
/**
 * Chạy API + PostgreSQL thật, đi trọn đường của lõi: lập nghĩa vụ (`core.duty.sync`), kiểm, ký, mở lại qua HTTP `/api/v1/workspace/duties/*`;
 * sự kiện `core.duty.*` đi qua outbox thật (`dispatchOnce`) tới subscriber của Kernel. Không mock Kernel, lõi hay CSDL.
 * Nghĩa vụ `pos.close-day` thật do POS khai (BA-G3-1, Lane 2). Khi chưa có, test khai một nghĩa vụ mẫu cùng tên: ghế `owner`, phép kiểm
 * lấy dấu `docKey@version` các chứng từ POS của chi nhánh × ngày (hợp đồng cho nghĩa vụ thật: dữ liệu muộn phải đổi dấu này). Dữ liệu giả.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { sql } from 'kysely';
import { registerStoreDayScope } from '@ketoan/kernel';
import { defineDuty, findDuty } from '@bizcity/platform/core/workspace/registry';
import { db } from '../src/db/client.js';
import { dispatchOnce, emitEvent } from '../src/core/events.js';
import { posStoreDayScope } from '../src/phan-he/ke-toan/dong-ngay/pham-vi.js';
import { CLOSE_DAY_DUTY } from '../src/phan-he/ke-toan/dong-ngay/theo-nghia-vu.js';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { bill, chuanBi, ev, SD, tenantIdOf } from './bl-30-khung.js';

const NGAY_HT = '2026-10-14';
let C: TestCtx; let tenant = '';
const bid: Record<string, string> = {};
let seat = '';
let duty = '';

if (!findDuty(CLOSE_DAY_DUTY)) {
  defineDuty({
    type: CLOSE_DAY_DUTY, ruleVersion: 1, titleKey: 'pos:close_day', seatRole: 'owner',
    permission: 'documents:read', signPermission: 'pos:close-day', reopenPermission: 'pos:close-day-reopen',
    expected: async (ctx) => (ctx.tenantId === tenant && ctx.businessDate === NGAY_HT ? [{ place: { type: 'branch' as const, id: bid.CN01! } }] : []),
    check: async (ctx, d) => {
      const r = (await sql<{ k: string; n: number }>`SELECT coalesce(string_agg(doc_key || '@' || version, ',' ORDER BY doc_key), '') AS k, count(*)::int AS n
        FROM accounting_events WHERE tenant_id = ${ctx.tenantId} AND branch_id = ${d.place.type === 'branch' ? d.place.id ?? null : null} AND doc_date = ${d.businessDate} AND doc_key LIKE 'pos:%'`.execute(ctx.tx)).rows[0]!;
      return { result: 'match', findings: [],
        sources: [{ key: 'pos.bills', state: 'complete', asOf: new Date().toISOString(), version: createHash('sha256').update(r.k).digest('hex').slice(0, 16), expected: r.n, actual: r.n }] };
    },
  });
}

const ok = <R>(r: { status: number; body: { data: R } }) => { expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBeLessThan(300); return r.body.data; };
const giao = async () => { let n = 0; for (let i = 0; i < 10; i++) { const r = await dispatchOnce({ consumers: ['ke-toan.store-day-duty'], tenantId: tenant, limit: 50 }); n += r.done; if (r.failed || r.dead) throw new Error(`giao lỗi: ${JSON.stringify(r)}`); if (!r.done) break; } return n; };
const ngay = async () => (await call(C, 'GET', `${SD}?branchCode=CN01&date=${NGAY_HT}`)).body.data as { state: string; rev: number; needsReevaluation: boolean; history: { type: string; via?: string; dutyDecision?: string }[]; transfers: { status: string; posted: number; total: number }[] };
const kiemVaKy = async () => {
  const c = ok(await call<{ data: Record<string, unknown> }>(C, 'POST', `/api/v1/workspace/duties/${duty}/check`, { seat }));
  const revision = (c as { run?: { revision?: number } }).run?.revision ?? (c as { revision?: number }).revision;
  return ok(await call(C, 'POST', `/api/v1/workspace/duties/${duty}/sign`, { seat, revision }));
};
const quyetDinhCuoi = async () => (await sql<{ kind: string }>`SELECT kind FROM workspace_decisions WHERE duty_id = ${duty} ORDER BY id DESC LIMIT 1`.execute(db)).rows[0]?.kind;

beforeAll(async () => {
  registerStoreDayScope(posStoreDayScope);
  C = await setupTenant(); tenant = await tenantIdOf(C); await chuanBi(C, tenant);
  for (const b of ok(await call<{ data: { id: string; code: string }[] }>(C, 'GET', '/api/v1/branches'))) bid[b.code] = String(b.id);
  for (const n of [801, 802, 803]) ok(await call(C, 'POST', '/api/v1/documents', bill(n, { branch: 'CN01', date: NGAY_HT })));
  ok(await call(C, 'POST', '/api/v1/documents', bill(804, { branch: 'CN02', date: NGAY_HT })));
  ok(await call(C, 'POST', '/api/v1/workspace/duties/sync', { businessDate: NGAY_HT }));
  duty = (await sql<{ id: string }>`SELECT id::text AS id FROM workspace_duties WHERE tenant_id = ${tenant} AND duty_type = ${CLOSE_DAY_DUTY}
    AND business_date = ${NGAY_HT} AND place_type = 'branch' AND place_id = ${bid.CN01!}`.execute(db)).rows[0]?.id ?? '';
  seat = ok(await call<{ data: { current: string | null } }>(C, 'GET', '/api/v1/workspace')).current ?? '';
}, 120_000);
afterAll(() => registerStoreDayScope(undefined));

describe('BL-30-HOITU-L1 — Kernel nghe nghĩa vụ lõi pos.close-day', () => {
  it('trước khi ký: chứng từ POS của ngày nằm chờ ở Kernel (SD-HOLD), có đúng một nghĩa vụ cho CN01', async () => {
    expect(duty).not.toBe('');
    expect(seat).not.toBe('');
    for (const n of [801, 802, 803, 804]) expect((await ev(tenant, `pos:${n === 804 ? 'CN02' : 'CN01'}:HD00${n}`)).status).toBe('pending');
    expect((await ngay()).state).toBe('chua-dong');
  });

  it('ký nghĩa vụ ⇒ ngày ở Kernel đã đóng theo quyết định của lõi, lần chuyển ghi đủ chứng từ CN01; CN02 vẫn chờ', async () => {
    await kiemVaKy();
    expect(await quyetDinhCuoi()).toBe('signed');
    expect(await giao()).toBeGreaterThan(0);
    const d = await ngay();
    expect(d.state).toBe('da-dong');
    expect(d.history.at(-1)).toMatchObject({ type: 'close', via: CLOSE_DAY_DUTY });
    expect(d.transfers[0]).toMatchObject({ status: 'da-ghi-du', posted: 3, total: 3 });
    for (const n of [801, 802, 803]) expect((await ev(tenant, `pos:CN01:HD00${n}`)).status).toBe('posted');
    expect((await ev(tenant, 'pos:CN02:HD00804')).status).toBe('pending');
  });

  it('cùng quyết định ký đến lần nữa (bản sao sự kiện, mã khác) không tạo quyết định thứ hai, không lần chuyển thứ hai', async () => {
    const truoc = await ngay();
    const e = (await sql<{ subject: string; data: Record<string, unknown>; actor_id: string }>`SELECT subject, data, actor_id FROM event_outbox
      WHERE tenant_id = ${tenant} AND type = 'core.duty.signed' ORDER BY occurred_at DESC LIMIT 1`.execute(db)).rows[0]!;
    await db.transaction().execute((trx) => emitEvent(trx, { tenantId: tenant, type: 'core.duty.signed', source: 'core', subject: e.subject, data: e.data, actor: { kind: 'user', id: e.actor_id } }));
    expect(await giao()).toBe(1);
    const sau = await ngay();
    expect(sau.rev).toBe(truoc.rev);
    expect(sau.history.length).toBe(truoc.history.length);
    expect(sau.transfers.length).toBe(truoc.transfers.length);
  });

  it('dữ liệu muộn của ngày đã ký ⇒ ngày bắt đánh giá lại, nghĩa vụ lõi "cần kiểm lại"; ký lại ⇒ ngày đóng lại, lần chuyển mới', async () => {
    ok(await call(C, 'POST', '/api/v1/documents', bill(805, { branch: 'CN01', date: NGAY_HT })));
    expect((await ngay()).needsReevaluation).toBe(true);
    await giao();
    expect(await quyetDinhCuoi()).toBe('recheck');
    const rev = (await ngay()).rev;
    await kiemVaKy();
    await giao();
    const d = await ngay();
    expect(d.state).toBe('da-dong');
    expect(d.needsReevaluation).toBe(false);
    expect(d.rev).toBe(rev + 1);
    expect(d.transfers.length).toBe(2);
  });

  it('mở lại nghĩa vụ ⇒ ngày ở Kernel đã mở lại; chứng từ mới của ngày lại nằm chờ', async () => {
    ok(await call(C, 'POST', `/api/v1/workspace/duties/${duty}/reopen`, { seat, reason: 'Kiểm lại két cuối ngày' }));
    await giao();
    const d = await ngay();
    expect(d.state).toBe('da-mo-lai');
    expect(d.history.at(-1)).toMatchObject({ type: 'reopen', via: CLOSE_DAY_DUTY });
    ok(await call(C, 'POST', '/api/v1/documents', bill(806, { branch: 'CN01', date: NGAY_HT })));
    expect((await ev(tenant, 'pos:CN01:HD00806')).status).toBe('pending');
  });
});
