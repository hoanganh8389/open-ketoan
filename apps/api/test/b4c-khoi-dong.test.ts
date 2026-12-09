// [2026-12-10 12:39 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13 B4c-1 (B4-PARITY §3): tiêm lỗi P12 lúc khởi động và sẵn sàng, qua createKetoanServer (đường UAR).
/**
 * P12 mục 7 — lock hỏng / lệch: `createKetoanServer({ profile: 'production' })` dừng bằng UAR_LOCK_UNREADABLE / UAR_LOCK_DRIFT
 *   TRƯỚC khi lắp server (uar-lock-check chỉ thử hai ca này ở mức hàm checkKetoanLock; ở đây đi trọn đường khởi động của app).
 * P12 mục 8 — readiness hỏng: một phép kiểm L1 mức error (tiêm bằng registerDiagnostics, chỉ trong tiến trình test này) ⇒ readiness của lõi
 *   trả 503 `NOT_READY`, `checks['app:ketoan.l1'] = 'fail'` (route công khai không lộ chi tiết; `handle.readiness()` nêu mã); thay bằng bản đạt ⇒ 200 `ready`.
 * Chạy được ở cả hai lượt b4-parity (tệp tự dựng server UAR, không qua appForTest).
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { computeLock, type ServerHandle } from '@bizcity/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrate.js';
import { createKetoanServer, KetoanLockError, ketoanUarInputs } from '../src/main-uar.js';
import { registerDiagnostics } from '../src/modules/system/diagnostics.js';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'b4c-khoi-dong-'));
const code = async (p: Promise<unknown>): Promise<string> =>
  p.then(() => 'không ném', (e: unknown) => (e instanceof KetoanLockError ? `${e.code} ${e.details.join(' | ')}` : `lỗi khác: ${String(e)}`));

const INJECTED = 'TEST_B4C_L1_HONG';
const injectL1 = (count: number) => registerDiagnostics([{
  code: INJECTED, layer: 'L1', level: 'error', scoped: false, closeRef: 'none', title: 'B4c-1: phép kiểm L1 tiêm lỗi', fix: 'chỉ dùng trong test',
  run: async () => ({ examined: 1, count, sample: count ? ['tiêm lỗi B4c-1'] : [] }),
}]);

let handle: ServerHandle | undefined;
beforeAll(async () => { await runMigrations(() => {}); }); // CSDL test mới: như setupTenant, để readiness có sổ đủ migration và trigger
afterAll(async () => {
  injectL1(0); // sổ phép kiểm không có hàm gỡ: để lại bản đạt cho bước kiểm cuối tệp
  await handle?.close(); // close() của lõi đóng luôn pool CSDL dùng chung — để cuối
  rmSync(TMP, { recursive: true, force: true });
});

describe('B4c-1 · P12 khởi động và sẵn sàng trên đường UAR', () => {
  it('mục 7: production với lock hỏng ⇒ UAR_LOCK_UNREADABLE; lock lệch ⇒ UAR_LOCK_DRIFT nêu digest — dừng trước khi lắp server', async () => {
    const lockFile = path.join(TMP, 'bizcity.lock.json');
    writeFileSync(lockFile, '{ hỏng');
    expect(await code(createKetoanServer({ profile: 'production', logger: false, events: false, lockFile }))).toMatch(/^UAR_LOCK_UNREADABLE/);

    const lock = await computeLock(await ketoanUarInputs()) as { modules: { key: string; version: string }[] };
    expect(lock.modules.length).toBeGreaterThan(0);
    lock.modules[0]!.version = '9.9.9-lech';
    writeFileSync(lockFile, JSON.stringify(lock));
    expect(await code(createKetoanServer({ profile: 'production', logger: false, events: false, lockFile }))).toMatch(/^UAR_LOCK_DRIFT .*digest/);
    expect(JSON.parse(readFileSync(lockFile, 'utf8')).modules[0].version).toBe('9.9.9-lech'); // không tự sửa lock
  });

  it('mục 8: kiểm L1 mức error ⇒ 503 NOT_READY, ketoan.l1 hỏng và nêu mã; thay bằng bản đạt ⇒ 200 ready', async () => {
    handle = await createKetoanServer({ profile: 'dev', logger: false, events: false });
    await handle.start({ port: 0, host: '127.0.0.1' });
    const ready = () => handle!.app.inject({ method: 'GET', url: '/api/v1/system/health/ready' });

    const ok1 = await ready();
    expect(ok1.statusCode, ok1.body).toBe(200);

    injectL1(1);
    const bad = await ready();
    expect(bad.statusCode, bad.body).toBe(503);
    const body = bad.json() as { ok: boolean; error: { code: string; details: { checks: Record<string, string> } } };
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe('NOT_READY');
    expect(body.error.details.checks['app:ketoan.l1']).toBe('fail'); // route công khai: chỉ trạng thái, không lộ chi tiết
    const r = await handle.readiness(); // chi tiết cho người vận hành
    expect(r.ok).toBe(false);
    expect(r.checks['app:ketoan.l1']).toMatch(/^fail: .*TEST_B4C_L1_HONG/);

    injectL1(0);
    const ok2 = await ready();
    expect(ok2.statusCode, ok2.body).toBe(200);
    expect((ok2.json() as { data: { status: string } }).data.status).toBe('ready');
  });
});
