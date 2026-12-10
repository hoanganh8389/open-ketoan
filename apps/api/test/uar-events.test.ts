// [2026-12-08 06:35 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-22: worker / sự kiện chạy thật trên đường UAR (B3-UAR-ENTRY §11).
/**
 * Đường cũ (main.ts) gọi startEventRuntime sau listen. Đường UAR: lõi gọi CÙNG hàm của @bizcity/platform trong handle.start() khi `events: true`.
 * Test mở cổng thật (port 0) và chứng minh:
 *   - subscriber mà assembleApp đăng ký trên đường UAR trùng đúng danh sách của đường cũ;
 *   - `events: false` (bộ đối soát B4): tiến trình UAR KHÔNG giao — sự kiện còn `pending`;
 *   - mặc định (`events: true`): dispatcher của tiến trình UAR giao, không gọi dispatchOnce bằng tay — kể cả sự kiện đang chờ từ trước;
 *   - handle.close() dừng vòng sự kiện rồi đóng (trạng thái STOPPED), không treo.
 * Thứ tự quan trọng: close() của lõi đóng pool CSDL dùng chung, nên bản `events: false` mở trước và chỉ đóng ở cuối.
 */
import type { ServerHandle } from '@bizcity/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/db/client.js';
import { defineSubscriber, emitEvent, listSubscribers, registerSubscribers, type EventEnvelope } from '../src/core/events.js';
import { buildApp } from '../src/app.js';
import { createKetoanServer } from '../src/main-uar.js';
import { setupTenant } from './helpers.js';

let tenantId = '';
let off: ServerHandle | undefined;
let on: ServerHandle | undefined;
let legacySubs: string[] = [];

const seen: { id: string; subject: string }[] = [];
const probe = defineSubscriber({
  id: 'test.uar-probe',
  module: 'test',
  on: ['test.uar.pinged'],
  async handle(_c, evt: EventEnvelope) { seen.push({ id: evt.id, subject: evt.subject }); },
});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// [2026-12-10 05:19 PM Johnny Chu - Chu Hoàng Anh] TEST-UAR-EVENTS — điều kiện chờ được là hàm async (đọc CSDL), không chỉ mảng trong bộ nhớ
const waitFor = async (pred: () => boolean | Promise<boolean>, ms: number) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await pred()) return true; await sleep(100); }
  return pred();
};
const emit = (subject: string) =>
  db.transaction().execute((trx) => emitEvent(trx, { tenantId, type: 'test.uar.pinged', subject, source: 'test', actor: { kind: 'system', id: 'test' } }));
const delivery = (subject: string) =>
  db.selectFrom('event_deliveries as d').innerJoin('event_outbox as o', 'o.id', 'd.event_id')
    .select(['d.status', 'd.attempts']).where('d.consumer', '=', probe.id).where('o.subject', '=', subject).executeTakeFirstOrThrow();

const queued = `uar-off-${Date.now()}`;

beforeAll(async () => {
  const ctx = await setupTenant();
  tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
  const legacy = await buildApp();
  await legacy.ready();
  legacySubs = listSubscribers().map((s) => s.id).sort();
  await legacy.close();
  registerSubscribers([probe]);
}, 120_000);
afterAll(async () => {
  await on?.close();
  await off?.close();
});

describe('S045-22 · sự kiện chạy thật trên đường UAR', () => {
  it('events: false ⇒ tiến trình UAR không giao; sự kiện còn pending (bộ đối soát B4 chỉ một dispatcher)', async () => {
    off = await createKetoanServer({ logger: false, profile: 'dev', events: false });
    await off.start({ port: 0, host: '127.0.0.1' });
    await emit(queued);
    await sleep(3_000);
    expect(seen.some((s) => s.subject === queued)).toBe(false);
    expect(await delivery(queued)).toMatchObject({ status: 'pending', attempts: 0 });
  }, 120_000);

  it('subscriber của app trên đường UAR trùng đường cũ', () => {
    const now = listSubscribers().map((s) => s.id).filter((id) => id !== probe.id).sort();
    expect(legacySubs.length).toBeGreaterThan(0);
    expect(now).toEqual(legacySubs);
  });

  it('mặc định: dispatcher của tiến trình UAR giao — sự kiện mới và sự kiện đang chờ — không gọi dispatchOnce bằng tay', async () => {
    on = await createKetoanServer({ logger: false, profile: 'dev' });
    await on.start({ port: 0, host: '127.0.0.1' });
    const fresh = `uar-on-${Date.now()}`;
    await emit(fresh);
    // [2026-12-10 05:19 PM Johnny Chu - Chu Hoàng Anh] TEST-UAR-EVENTS — chập chờn ở 0.4.0 / 0.4.1: dispatcher lõi gọi handle() TRONG giao dịch và đặt
    //   `done` khi giao dịch đó commit; `seen` có phần tử TRƯỚC commit ⇒ máy nặng đọc ngay thấy `pending`. Chờ trạng thái trong CSDL; trần 60 giây cho máy nặng.
    const allDone = async () => (await Promise.all([queued, fresh].map(delivery))).every((d) => d.status === 'done');
    expect(await waitFor(allDone, 60_000)).toBe(true);
    expect([queued, fresh].every((x) => seen.some((s) => s.subject === x))).toBe(true);
    for (const x of [queued, fresh]) expect(await delivery(x)).toMatchObject({ status: 'done', attempts: 1 });
  }, 120_000);

  it('close(): dừng vòng sự kiện rồi đóng, trạng thái STOPPED', async () => {
    await on!.close();
    expect(on!.status().state).toBe('STOPPED');
  }, 30_000);
});
