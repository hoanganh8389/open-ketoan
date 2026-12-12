// [2026-12-10 05:12 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13 B4c-3 (B4-PARITY §3, mục 3–4): outbox và bộ giao sự kiện khi tiến trình chết / dựng lại; chỉ test, không đổi mã app
/**
 * B4c-3 — sự kiện sau ghi sổ, chạy trên cả đường cũ (buildApp) và UAR (createKetoanServer) qua setupTenant() › appForTest().
 *
 * Một subscriber dò (`test.b4c3-probe`, nghe `bizcity.ledger.entry.posted`) ghi dấu vết bằng chính giao dịch giao: phát sự kiện
 * `test.b4c3.seen` cùng subject, KHÔNG dedupeKey — xử lý hai lần sẽ để lại hai dòng. Đếm dòng đó = số lần xử lý đã commit.
 *
 *   1. Chết giữa lúc giao (mục 4): subscriber đã ghi dấu vết rồi đứng ở `pg_sleep` trong giao dịch giao; từ kết nối khác
 *      `pg_cancel_backend` (như statement_timeout) hoặc `pg_terminate_backend` (tiến trình / mạng chết). Mong đợi: dấu vết bị huỷ,
 *      việc giao còn `pending` (đếm một lần thử, chưa `consumed_at`), sổ không đổi; lượt giao sau ⇒ xử lý đúng một lần; lượt nữa ⇒ không gì.
 *   2. Chết sau commit, trước khi giao (mục 3): ghi chứng từ khi không có bộ giao nền (appForTest dựng với events: false, như tiến trình
 *      đã ghi sổ rồi chết trước khi giao). Dựng bộ giao nền `startEventRuntime` của lõi — chính hàm main.ts (đường cũ) và
 *      createServer({ events: true }).start() (UAR) gọi — ⇒ việc tồn được giao đúng một lần, không ghi sổ lần hai.
 * Bảng sổ chỉ đọc; không UPDATE / DELETE việc giao.
 */
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/db/client.js';
import { env } from '../src/config/env.js';
import { defineSubscriber, dispatchOnce, registerSubscribers, startEventRuntime } from '../src/core/events.js';
import { saleDoc, setupTenant, testRuntime, type TestCtx } from './helpers.js';

const PROBE = 'test.b4c3-probe';
const SEEN = 'test.b4c3.seen';
let ctx: TestCtx;
let tenantId = '';
/** Subject đang bị "giữ" trong giao dịch giao (subscriber đứng ở pg_sleep); null = xử lý bình thường. */
let giu: string | null = null;

const probe = defineSubscriber({
  id: PROBE,
  module: 'bizcity.platform',
  on: ['bizcity.ledger.entry.posted'],
  retry: { maxAttempts: 5, baseDelayMs: 1, maxDelayMs: 1 },
  async handle(c, evt) {
    await c.emit(SEEN, { eventId: evt.id }, { subject: evt.subject });
    if (giu === evt.subject) await sql`SELECT pg_sleep(30)`.execute(c.tx);
  },
});

const post = (payload: unknown, key: string) =>
  ctx.app.inject({ method: 'POST', url: '/api/v1/documents', payload: payload as never, headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': key } });

/** Dấu vết của một chứng từ: sổ (chỉ đọc), số lần subscriber dò đã xử lý (commit), việc giao của subscriber dò. */
async function dauVet(docKey: string) {
  const r = (await sql<{ docs: string; entries: string; posted_evt: string; seen: string }>`
    SELECT (SELECT count(*) FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key = ${docKey} AND status = 'posted') AS docs,
           (SELECT count(*) FROM ledger_entries e JOIN accounting_events a ON a.id = e.event_id WHERE a.tenant_id = ${tenantId} AND a.doc_key = ${docKey}) AS entries,
           (SELECT count(*) FROM event_outbox WHERE tenant_id = ${tenantId} AND subject = ${docKey} AND type = 'bizcity.ledger.entry.posted') AS posted_evt,
           (SELECT count(*) FROM event_outbox WHERE tenant_id = ${tenantId} AND subject = ${docKey} AND type = ${SEEN}) AS seen`.execute(db)).rows[0]!;
  const giao = await sql<{ status: string; attempts: number; consumed: boolean; last_error: string | null }>`
    SELECT d.status, d.attempts, d.consumed_at IS NOT NULL AS consumed, d.last_error
      FROM event_deliveries d JOIN event_outbox o ON o.id = d.event_id
     WHERE d.consumer = ${PROBE} AND o.tenant_id = ${tenantId} AND o.subject = ${docKey}`.execute(db);
  return { docs: Number(r.docs), entries: Number(r.entries), postedEvt: Number(r.posted_evt), seen: Number(r.seen), giao: giao.rows };
}

async function ghiChungTu(docKey: string, so: number) {
  const r = await post(saleDoc({ docKey, docNo: `B4C3-${so}`, invoice: undefined }), `b4c3-${randomUUID()}`);
  expect(r.statusCode, r.body).toBeLessThan(300);
  expect(r.json().data?.status, r.body).toBe('posted');
  const v = await dauVet(docKey);
  expect(v.docs).toBe(1);
  expect(v.entries).toBeGreaterThan(0);
  expect(v.postedEvt).toBe(1);
  expect(v.seen, 'chưa có bộ giao ⇒ chưa xử lý').toBe(0);
  expect(v.giao.map((g) => g.status)).toEqual(['pending']);
  return v;
}

const giaoMotLuot = () => dispatchOnce({ consumers: [PROBE], tenantId, limit: 100 });
const cho = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

beforeAll(async () => {
  registerSubscribers([probe]);
  ctx = await setupTenant();
  tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
});
afterAll(async () => { await ctx?.app.close(); });

describe(`B4c-3 — outbox và bộ giao sự kiện khi tiến trình chết (đường ${testRuntime()})`, () => {
  for (const [ten, cach, so] of [
    ['huỷ câu lệnh (như statement_timeout)', 'pg_cancel_backend', 1],
    ['ngắt kết nối CSDL (pg_terminate_backend)', 'pg_terminate_backend', 2],
  ] as const) {
    it(`${ten} giữa lúc giao ⇒ dấu vết bị huỷ, việc giao còn chờ; lượt sau xử lý đúng một lần`, async () => {
      const docKey = `b4c3:${cach}`;
      const truoc = await ghiChungTu(docKey, so);

      const tay = new pg.Client({ connectionString: env.DATABASE_URL });
      await tay.connect();
      giu = docKey;
      try {
        const dangGiao = giaoMotLuot();
        let pid: number | undefined;
        for (let i = 0; i < 200 && pid === undefined; i++) {
          const r = await tay.query<{ pid: number }>(
            `SELECT pid FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid() AND state = 'active'
                AND query ILIKE 'SELECT pg_sleep(30)%' AND backend_xid IS NOT NULL`,
          );
          pid = r.rows[0]?.pid;
          if (pid === undefined) await cho(25);
        }
        expect(pid, 'subscriber phải đứng giữa giao dịch giao, đã ghi dấu vết (có backend_xid)').toBeDefined();
        const ok = (await tay.query<{ ok: boolean }>(`SELECT ${cach}($1) AS ok`, [pid])).rows[0]!.ok;
        expect(ok, `${cach} phải tới được kết nối của bộ giao`).toBe(true);
        const r = await dangGiao;
        expect(r, 'lượt giao bị tiêm lỗi ⇒ một lần thử hỏng, không done').toMatchObject({ done: 0, failed: 1, dead: 0 });
      } finally {
        giu = null;
        await tay.end().catch(() => {});
      }

      const loi = await dauVet(docKey);
      expect(loi.seen, 'dấu vết ghi trong giao dịch giao phải bị huỷ').toBe(0);
      expect(loi.giao).toHaveLength(1);
      expect(loi.giao[0]).toMatchObject({ status: 'pending', attempts: 1, consumed: false });
      expect(loi.giao[0]!.last_error, 'lỗi phải được ghi lại để người vận hành xem').toBeTruthy();
      expect({ docs: loi.docs, entries: loi.entries, postedEvt: loi.postedEvt }, 'sổ không đổi').toEqual({ docs: truoc.docs, entries: truoc.entries, postedEvt: truoc.postedEvt });

      // App vẫn phục vụ sau lỗi.
      const song = await ctx.app.inject({ method: 'GET', url: '/api/v1/system/health/ready' });
      expect(song.statusCode, song.body).toBe(200);

      await cho(20); // hạn thử lại 1 ms
      expect(await giaoMotLuot()).toMatchObject({ done: 1, failed: 0, dead: 0 });
      const sau = await dauVet(docKey);
      expect(sau.seen, 'xử lý đúng một lần').toBe(1);
      expect(sau.giao[0]).toMatchObject({ status: 'done', attempts: 2, consumed: true });

      expect(await giaoMotLuot()).toMatchObject({ done: 0, failed: 0 });
      const lan3 = await dauVet(docKey);
      expect(lan3.seen, 'lượt giao nữa ⇒ không xử lý lại').toBe(1);
      expect({ docs: lan3.docs, entries: lan3.entries, postedEvt: lan3.postedEvt }).toEqual({ docs: truoc.docs, entries: truoc.entries, postedEvt: truoc.postedEvt });
    });
  }

  it('chết sau commit, trước khi giao ⇒ dựng lại bộ giao nền thì việc tồn được giao đúng một lần, không ghi sổ lần hai', async () => {
    const docKey = 'b4c3:dung-lai';
    const truoc = await ghiChungTu(docKey, 3);

    const im = { info() {}, warn() {}, error() {}, debug() {}, trace() {}, fatal() {}, child() { return im; } };
    const dung = startEventRuntime(im as never);
    try {
      let v = await dauVet(docKey);
      for (let i = 0; i < 100 && v.giao[0]?.status !== 'done'; i++) { await cho(100); v = await dauVet(docKey); }
      expect(v.giao[0], 'bộ giao nền phải giao việc tồn').toMatchObject({ status: 'done', attempts: 1, consumed: true });
      await cho(2_500); // thêm hai vòng dispatcher (1 s / vòng): không giao lại
    } finally {
      await dung();
    }
    const sau = await dauVet(docKey);
    expect(sau.seen, 'xử lý đúng một lần').toBe(1);
    expect(sau.giao).toHaveLength(1);
    expect({ docs: sau.docs, entries: sau.entries, postedEvt: sau.postedEvt }, 'không ghi sổ lần hai').toEqual({ docs: truoc.docs, entries: truoc.entries, postedEvt: truoc.postedEvt });
  });
});
