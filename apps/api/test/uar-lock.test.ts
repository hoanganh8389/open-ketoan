// [2026-12-07 11:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-11 phần 3: lock bizcity_app_lock@1 của open-ketoan (B3-UAR-ENTRY §8).
/**
 * ① Tham số lock = tham số chạy: ketoanUarInputs() trả app, nguồn migration của app và ĐỦ module SDK của bản cài; createKetoanServer() dùng
 *    chính hàm đó (không tự khai migration riêng).
 * ② Cơ chế khoá trên bản sao tạm (không cần build cả repo): lock tự khớp; sửa mã module, thêm tệp vào thư mục module (vd dist mới build),
 *    đổi một migration, module biến mất, sửa tay lock ⇒ verifyLock nêu đúng mục lệch. Đây là phép bin dùng ở scripts/uar-lock.mjs --check.
 * Lock thật là sản phẩm của bước build / phát hành (băm module gồm dist/), không commit — xem scripts/uar-lock.mjs.
 */
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeLock, lockDigest, verifyLock } from '@bizcity/server';
import { afterAll, describe, expect, it } from 'vitest';
import { ketoanUarInputs } from '../src/main-uar.js';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const TMP = mkdtempSync(path.join(os.tmpdir(), 'uar-lock-'));
afterAll(() => rmSync(TMP, { recursive: true, force: true }));

describe('S045-11 · lock bizcity_app_lock@1', () => {
  it('① ketoanUarInputs = tham số chạy: app open-ketoan, migration db/migrations, đủ module SDK đúng phiên bản', async () => {
    const i = await ketoanUarInputs();
    const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as { version: string };
    expect(i.app).toEqual({ id: 'open-ketoan', version: pkg.version });
    expect(i.migrations.map((m) => ({ name: m.name, dir: path.resolve(m.dir) }))).toEqual([{ name: 'app', dir: path.resolve(ROOT, 'db', 'migrations') }]);
    const keys = readdirSync(path.join(ROOT, 'modules')).filter((k) => existsSync(path.join(ROOT, 'modules', k, 'bizcity.module.json'))).sort();
    expect(keys.length).toBeGreaterThanOrEqual(11);
    expect(i.modules.map((m) => m.manifest.key).sort()).toEqual(keys);
    for (const m of i.modules) {
      expect(path.resolve(m.dir!)).toBe(path.resolve(ROOT, 'modules', m.manifest.key));
      const man = JSON.parse(readFileSync(path.join(m.dir!, 'bizcity.module.json'), 'utf8')) as { version: string };
      expect(m.manifest.version).toBe(man.version);
    }
    // khối runner (khai báo, lõi chưa đọc) không được lệch tham số chạy
    const app = JSON.parse(readFileSync(path.join(ROOT, 'bizcity.app.json'), 'utf8')) as { runner?: { migrations?: { name: string; dir: string }[]; distribution?: unknown } };
    expect(app.runner?.distribution).toBeNull();
    expect(app.runner?.migrations?.map((m) => ({ name: m.name, dir: path.resolve(ROOT, m.dir) }))).toEqual(i.migrations.map((m) => ({ name: m.name, dir: path.resolve(m.dir) })));
    // một nguồn: createKetoanServer đưa đúng inputs.migrations cho lõi, không khai lại
    const src = readFileSync(path.join(ROOT, 'apps/api/src/main-uar.ts'), 'utf8');
    const create = src.slice(src.indexOf('export async function createKetoanServer'));
    expect(create).toMatch(/const inputs = await ketoanUarInputs\(opts\.modulesDir\);/);
    expect(create).toMatch(/migrations: inputs\.migrations,/);
    expect(create).not.toMatch(/MIGRATIONS_DIR/);
  });

  it('② cơ chế khoá: tự khớp; sửa mã / thêm tệp module, đổi migration, mất module, sửa tay lock ⇒ lệch nêu đúng mục', async () => {
    const mods = path.join(TMP, 'modules'); const mig = path.join(TMP, 'migrations');
    mkdirSync(mods, { recursive: true }); mkdirSync(mig, { recursive: true });
    for (const k of ['tra-cuu', 'thu-vien']) cpSync(path.join(ROOT, 'modules', k), path.join(mods, k), { recursive: true, filter: (s) => !s.split(path.sep).includes('node_modules') });
    const sqls = readdirSync(path.join(ROOT, 'db', 'migrations')).filter((f) => f.endsWith('.sql')).slice(0, 2);
    for (const f of sqls) cpSync(path.join(ROOT, 'db', 'migrations', f), path.join(mig, f));
    const manifestOf = (k: string) => JSON.parse(readFileSync(path.join(mods, k, 'bizcity.module.json'), 'utf8')) as { key: string; version: string };
    const input = (keys = ['tra-cuu', 'thu-vien']) => ({
      app: { id: 'open-ketoan', version: '0.0.0-test' },
      migrations: [{ name: 'app', dir: mig }],
      modules: keys.map((k) => ({ manifest: { key: manifestOf(k).key, version: manifestOf(k).version }, requires: { modules: {} }, dir: path.join(mods, k) })),
    });
    const lock = await computeLock(input());
    expect(lock.modules.map((m) => m.key)).toEqual(['thu-vien', 'tra-cuu']);
    expect(lock.migrations.filter((m) => m.source === 'app').map((m) => m.file)).toEqual(sqls);
    expect(lock.digest).toBe(lockDigest(lock));
    expect(verifyLock(lock, await computeLock(input()))).toEqual([]);

    // sửa mã module
    const entry = path.join(mods, 'tra-cuu', 'bizcity.module.json');
    const before = readFileSync(entry, 'utf8');
    writeFileSync(entry, before.replace(/\n?$/, '\n '));
    expect((verifyLock(lock, await computeLock(input()))).join('\n')).toMatch(/tra-cuu/);
    writeFileSync(entry, before);
    expect(verifyLock(lock, await computeLock(input()))).toEqual([]);

    // thêm tệp vào thư mục module (vd dist/ mới build) ⇒ băm đổi
    const added = path.join(mods, 'thu-vien', 'build-moi', 'moi.js');
    mkdirSync(path.dirname(added), { recursive: true });
    writeFileSync(added, 'export {};\n');
    expect((verifyLock(lock, await computeLock(input()))).join('\n')).toMatch(/thu-vien/);
    rmSync(path.dirname(added), { recursive: true, force: true });
    expect(verifyLock(lock, await computeLock(input()))).toEqual([]);

    // đổi một migration đã khoá
    appendFileSync(path.join(mig, sqls[0]!), '\n-- đột biến\n');
    expect((verifyLock(lock, await computeLock(input()))).join('\n')).toContain(sqls[0]!);
    cpSync(path.join(ROOT, 'db', 'migrations', sqls[0]!), path.join(mig, sqls[0]!));
    expect(verifyLock(lock, await computeLock(input()))).toEqual([]);

    // module đã khoá biến mất
    expect((verifyLock(lock, await computeLock(input(['tra-cuu'])))).join('\n')).toMatch(/thu-vien locked but not present/);

    // sửa tay lock (không tính lại digest)
    const tampered = JSON.parse(JSON.stringify(lock)) as typeof lock;
    tampered.modules[0]!.version = '9.9.9';
    expect(verifyLock(tampered, await computeLock(input())).join('\n')).toMatch(/digest/);
  });
});
