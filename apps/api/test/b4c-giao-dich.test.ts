// [2026-12-10 09:02 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13 B4c-2 (B4-PARITY §3, mục 1–2): tiêm lỗi CSDL giữa giao dịch ghi sổ; chỉ test, không đổi mã app
/**
 * B4c-2 — lỗi trong giao dịch ghi sổ, chạy trên cả đường cũ (buildApp) và UAR (createKetoanServer) qua setupTenant() › appForTest().
 *
 * Cách tiêm: một kết nối riêng giữ `LOCK TABLE ledger_entries IN SHARE MODE` ⇒ lệnh ghi chứng từ (POST /api/v1/documents) đã ghi
 * dòng chứng từ rồi đứng chờ ở bước chèn bút toán — tức đang ở GIỮA giao dịch, có ghi dở. Khi đó, từ kết nối thứ ba:
 *   1. `pg_cancel_backend`   — huỷ câu lệnh; cùng mã lỗi 57014 (query_canceled) với `statement_timeout` hết giờ;
 *   2. `pg_terminate_backend` — ngắt hẳn kết nối của app (CSDL khởi động lại / mạng đứt giữa chừng).
 * Mong đợi (P12): phần ghi dở bị huỷ hết — 0 dòng chứng từ, 0 bút toán, 0 outbox, không `posted`; app vẫn phục vụ; gửi lại CÙNG
 * Idempotency-Key và cùng chứng từ ⇒ ghi đúng một lần (một chứng từ, bút toán như đối chứng, một sự kiện `bizcity.ledger.entry.posted`);
 * gửi lại lần nữa ⇒ sổ không đổi.
 * Ngắt kết nối cần lõi có L-202 (open-silk #587, phát hành 0.8.0-beta.16 — bản ghim cùng PR này): lõi cũ hơn ⇒ sổ vẫn đúng nhưng
 * `Connection terminated unexpectedly` thành uncaughtException (vitest báo lỗi tệp; máy chủ thật thoát tiến trình).
 * Bảng bị khoá chỉ trong lúc tiêm, vài trăm mili giây; các tệp test chạy tuần tự (fileParallelism: false) nên không chặn tệp khác.
 */
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/db/client.js';
import { env } from '../src/config/env.js';
import { saleDoc, setupTenant, testRuntime, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let tenantId = '';

const post = (payload: unknown, key: string) =>
  ctx.app.inject({ method: 'POST', url: '/api/v1/documents', payload: payload as never, headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': key } });

/** Dấu vết của một chứng từ trong sổ (chỉ đọc). */
async function dauVet(docKey: string) {
  const r = (await sql<{ docs: string; posted: string; entries: string; outbox: string }>`
    SELECT (SELECT count(*) FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key = ${docKey}) AS docs,
           (SELECT count(*) FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key = ${docKey} AND status = 'posted') AS posted,
           (SELECT count(*) FROM ledger_entries e JOIN accounting_events a ON a.id = e.event_id WHERE a.tenant_id = ${tenantId} AND a.doc_key = ${docKey}) AS entries,
           (SELECT count(*) FROM event_outbox WHERE tenant_id = ${tenantId} AND subject = ${docKey}) AS outbox`.execute(db)).rows[0]!;
  return { docs: Number(r.docs), posted: Number(r.posted), entries: Number(r.entries), outbox: Number(r.outbox) };
}

/**
 * Chạy lệnh ghi trong lúc `ledger_entries` bị khoá; khi lệnh đã đứng chờ khoá (giữa giao dịch) thì `tiem(pid)` từ kết nối khác,
 * rồi nhả khoá. Trả phản hồi của lệnh ghi và mã lỗi Postgres của lệnh tiêm.
 */
async function ghiKhiBiTiem(payload: unknown, key: string, cach: 'pg_cancel_backend' | 'pg_terminate_backend') {
  const khoa = new pg.Client({ connectionString: env.DATABASE_URL });
  const tay = new pg.Client({ connectionString: env.DATABASE_URL });
  await khoa.connect();
  await tay.connect();
  try {
    await khoa.query('BEGIN');
    await khoa.query('LOCK TABLE ledger_entries IN SHARE MODE');
    const khoaPid = (await khoa.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')).rows[0]!.pid;
    const dangGhi = post(payload, key);
    let pid: number | undefined;
    for (let i = 0; i < 200 && pid === undefined; i++) {
      const r = await tay.query<{ pid: number }>(
        `SELECT pid FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND $1 = ANY(pg_blocking_pids(pid)) AND query ILIKE '%ledger_entries%'`,
        [khoaPid],
      );
      pid = r.rows[0]?.pid;
      if (pid === undefined) await new Promise((ok) => setTimeout(ok, 25));
    }
    expect(pid, 'lệnh ghi phải đứng chờ khoá ledger_entries (giữa giao dịch)').toBeDefined();
    // Giữa giao dịch thật: giao dịch của app đã có mã giao dịch (backend_xid) ⇔ đã ghi dữ liệu chưa commit trước bước chèn bút toán.
    const xid = (await tay.query<{ xid: string | null }>('SELECT backend_xid::text AS xid FROM pg_stat_activity WHERE pid = $1', [pid])).rows[0]?.xid;
    expect(xid, 'giao dịch của app phải đã ghi dở (có backend_xid) lúc bị tiêm').toBeTruthy();
    const ok = (await tay.query<{ ok: boolean }>(`SELECT ${cach}($1) AS ok`, [pid])).rows[0]!.ok;
    expect(ok, `${cach} phải tới được tiến trình của app`).toBe(true);
    const res = await dangGhi;
    return res;
  } finally {
    await khoa.query('ROLLBACK').catch(() => {});
    await khoa.end().catch(() => {});
    await tay.end().catch(() => {});
  }
}

beforeAll(async () => {
  ctx = await setupTenant();
  tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
});
afterAll(async () => { await ctx?.app.close(); });

describe(`B4c-2 — lỗi CSDL giữa giao dịch ghi sổ (đường ${testRuntime()})`, () => {
  let doiChung = { docs: 0, posted: 0, entries: 0, outbox: 0 };

  it('đối chứng: ghi bình thường một chứng từ ⇒ posted, có bút toán, đúng một sự kiện outbox', async () => {
    const doc = saleDoc({ docKey: 'b4c2:doi-chung', docNo: 'B4C2-0', invoice: undefined });
    const r = await post(doc, `b4c2-${randomUUID()}`);
    expect(r.statusCode, r.body).toBeLessThan(300);
    expect(r.json().data?.status, r.body).toBe('posted');
    doiChung = await dauVet('b4c2:doi-chung');
    expect(doiChung.docs).toBe(1);
    expect(doiChung.posted).toBe(1);
    expect(doiChung.entries).toBeGreaterThan(0);
    expect(doiChung.outbox).toBe(1);
  });

  for (const [ten, cach, so] of [
    ['huỷ câu lệnh (như statement_timeout, mã 57014)', 'pg_cancel_backend', 1],
    ['ngắt kết nối CSDL (pg_terminate_backend)', 'pg_terminate_backend', 2],
  ] as const) {
    it(`${ten} giữa lúc ghi ⇒ không còn gì ghi dở; gửi lại cùng khoá ⇒ ghi đúng một lần`, async () => {
      const docKey = `b4c2:${cach}`;
      const doc = saleDoc({ docKey, docNo: `B4C2-${so}`, invoice: undefined });
      const key = `b4c2-${cach}-${randomUUID()}`;

      const loi = await ghiKhiBiTiem(doc, key, cach);
      expect(loi.statusCode, `lệnh bị tiêm lỗi phải báo lỗi, không báo thành công: ${loi.body}`).toBeGreaterThanOrEqual(500);
      expect(await dauVet(docKey), 'phần ghi dở phải bị huỷ hết').toEqual({ docs: 0, posted: 0, entries: 0, outbox: 0 });

      // App vẫn phục vụ sau lỗi (pool bỏ kết nối hỏng, không treo).
      const song = await ctx.app.inject({ method: 'GET', url: '/api/v1/system/health/ready' });
      expect(song.statusCode, song.body).toBe(200);

      const lai = await post(doc, key);
      expect(lai.statusCode, lai.body).toBeLessThan(300);
      expect(lai.json().data?.status, lai.body).toBe('posted');
      const sau = await dauVet(docKey);
      expect(sau, 'gửi lại ⇒ ghi đúng một lần, như đối chứng').toEqual(doiChung);

      const lan3 = await post(doc, key);
      expect(lan3.statusCode, lan3.body).toBeLessThan(300);
      expect(await dauVet(docKey), 'gửi lại lần nữa ⇒ sổ không đổi').toEqual(doiChung);
    });
  }
});
