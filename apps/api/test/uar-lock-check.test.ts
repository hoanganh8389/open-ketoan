// [2026-12-08 01:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-20: kiểm lock phía app ở hồ sơ production / dev (B3-UAR-ENTRY §9).
/**
 * checkKetoanLock trên bản sao module / migration tạm (không cần build cả repo):
 *   production: thiếu ⇒ UAR_LOCK_MISSING; hỏng ⇒ UAR_LOCK_UNREADABLE; sửa mã module / migration / sửa tay lock ⇒ UAR_LOCK_DRIFT nêu đúng mục; khớp ⇒ pass.
 *   dev: thiếu ⇒ skip; lệch ⇒ warn, không ném.
 * createKetoanServer({ profile: 'production' }) với lock thiếu ⇒ ném UAR_LOCK_MISSING TRƯỚC khi lắp server (không mở cổng, không chạm sổ).
 */
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeLock } from '@bizcity/server';
import { afterAll, describe, expect, it } from 'vitest';
import { checkKetoanLock, KetoanLockError, resolveKetoanProfile } from '../src/uar-lock-check.js';
import { createKetoanServer } from '../src/main-uar.js';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const TMP = mkdtempSync(path.join(os.tmpdir(), 'uar-lock-check-'));
afterAll(() => rmSync(TMP, { recursive: true, force: true }));

const mods = path.join(TMP, 'modules'); const mig = path.join(TMP, 'migrations');
mkdirSync(mods, { recursive: true }); mkdirSync(mig, { recursive: true });
for (const k of ['tra-cuu', 'thu-vien']) cpSync(path.join(ROOT, 'modules', k), path.join(mods, k), { recursive: true, filter: (s) => !s.split(path.sep).includes('node_modules') });
const sqls = readdirSync(path.join(ROOT, 'db', 'migrations')).filter((f) => f.endsWith('.sql')).slice(0, 2);
for (const f of sqls) cpSync(path.join(ROOT, 'db', 'migrations', f), path.join(mig, f));
const version = (k: string) => (JSON.parse(readFileSync(path.join(mods, k, 'bizcity.module.json'), 'utf8')) as { version: string }).version;
const inputs = {
  app: { id: 'open-ketoan', version: '0.0.0-test' },
  migrations: [{ name: 'app', dir: mig }],
  modules: ['tra-cuu', 'thu-vien'].map((k) => ({ manifest: { key: k, version: version(k) }, requires: { modules: {} }, dir: path.join(mods, k) })),
};
const lockFile = path.join(TMP, 'bizcity.lock.json');
const code = async (p: Promise<unknown>): Promise<string> => p.then(() => 'không ném', (e: unknown) => (e instanceof KetoanLockError ? `${e.code} ${e.details.join(' | ')}` : `lỗi khác: ${String(e)}`));

describe('S045-20 · kiểm lock phía app', () => {
  it('hồ sơ: cùng quy tắc với lõi', () => {
    const old = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = 'production'; expect(resolveKetoanProfile()).toBe('production');
      process.env.NODE_ENV = 'test'; expect(resolveKetoanProfile()).toBe('dev');
      expect(resolveKetoanProfile('production')).toBe('production');
    } finally { process.env.NODE_ENV = old; }
  });

  it('production: thiếu / hỏng ⇒ dừng; khớp ⇒ pass; sửa mã module, migration, sửa tay lock ⇒ UAR_LOCK_DRIFT nêu đúng mục', async () => {
    const prod = (file = lockFile) => checkKetoanLock({ profile: 'production', inputs, file });
    expect(await code(prod(path.join(TMP, 'khong-co.json')))).toMatch(/^UAR_LOCK_MISSING/);
    writeFileSync(lockFile, '{ hỏng');
    expect(await code(prod())).toMatch(/^UAR_LOCK_UNREADABLE/);

    writeFileSync(lockFile, JSON.stringify(await computeLock(inputs)));
    expect(await prod()).toMatchObject({ status: 'pass', drift: [] });

    const entry = path.join(mods, 'tra-cuu', 'bizcity.module.json'); const before = readFileSync(entry, 'utf8');
    writeFileSync(entry, `${before} `);
    expect(await code(prod())).toMatch(/^UAR_LOCK_DRIFT .*tra-cuu/);
    writeFileSync(entry, before);

    appendFileSync(path.join(mig, sqls[0]!), '\n-- đột biến\n');
    expect(await code(prod())).toContain(sqls[0]!);
    cpSync(path.join(ROOT, 'db', 'migrations', sqls[0]!), path.join(mig, sqls[0]!));
    expect(await prod()).toMatchObject({ status: 'pass' });

    const l = JSON.parse(readFileSync(lockFile, 'utf8')) as { modules: { version: string }[] };
    l.modules[0]!.version = '9.9.9'; writeFileSync(lockFile, JSON.stringify(l));
    expect(await code(prod())).toMatch(/^UAR_LOCK_DRIFT .*digest/);
  });

  it('dev: thiếu ⇒ skip; lệch ⇒ warn, không dừng', async () => {
    const dev = (file: string) => checkKetoanLock({ profile: 'dev', inputs, file });
    expect(await dev(path.join(TMP, 'khong-co.json'))).toMatchObject({ status: 'skip' });
    const r = await dev(lockFile); // lock đã sửa tay ở ca trên
    expect(r.status).toBe('warn');
    expect(r.drift.join('\n')).toMatch(/digest/);
  });

  it('createKetoanServer ở production với lock thiếu ⇒ dừng bằng UAR_LOCK_MISSING trước khi lắp server', async () => {
    const old = process.env.BIZCITY_LOCK_FILE;
    process.env.BIZCITY_LOCK_FILE = path.join(TMP, 'khong-co-trong-anh.json');
    try {
      expect(await code(createKetoanServer({ profile: 'production', logger: false }))).toMatch(/^UAR_LOCK_MISSING/);
    } finally {
      if (old === undefined) delete process.env.BIZCITY_LOCK_FILE; else process.env.BIZCITY_LOCK_FILE = old;
    }
  });
});
