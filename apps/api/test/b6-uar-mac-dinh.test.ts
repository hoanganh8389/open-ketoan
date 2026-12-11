// [2026-12-11 01:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-15 B6-2: runtime mặc định trong Docker là UAR; KETOAN_RUNTIME=cu là đường lùi.
/**
 * B6-2 (B3-UAR-ENTRY §12). Chạy ĐÚNG tệp docker/api-entrypoint.sh bằng `sh`, với một lệnh `node` giả đứng đầu PATH chỉ in ra tham số nó nhận —
 * đo tệp nào thật sự được khởi động, không khởi động API.
 *   1. không đặt KETOAN_RUNTIME ⇒ dist/main-uar.js;
 *   2. KETOAN_RUNTIME=uar ⇒ dist/main-uar.js;
 *   3. KETOAN_RUNTIME=cu ⇒ dist/main.js (đường lùi);
 *   4. giá trị lạ ⇒ dừng mã 64, nêu hai giá trị hợp lệ, không khởi động gì;
 *   5. docker-compose.yml chuyển KETOAN_RUNTIME vào dịch vụ api (thiếu dòng này thì đặt biến trong .env không có tác dụng);
 *   6. `npm start` / `npm run dev` của apps/api gọi main-uar; `start:cu` / `dev:cu` giữ runtime cũ;
 *   7. hai tệp khởi động có trong bản dựng (tsconfig.build.json không loại tệp nào trong hai tệp).
 */
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const ENTRYPOINT = path.join(ROOT, 'docker/api-entrypoint.sh');
const coSh = spawnSync('sh', ['-c', 'exit 0']).status === 0;

let dir = '';
beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'b62-'));
  // tệp LF thuần: ảnh Docker cũng bỏ \r trước khi chạy (api.Dockerfile)
  writeFileSync(path.join(dir, 'entrypoint.sh'), readFileSync(ENTRYPOINT, 'utf8').replace(/\r\n/g, '\n'));
  writeFileSync(path.join(dir, 'node'), '#!/bin/sh\necho "NODE_GIA $*"\n');
  chmodSync(path.join(dir, 'node'), 0o755);
});
afterAll(() => { if (dir) rmSync(dir, { recursive: true, force: true }); });

function chay(runtime: string | undefined): { status: number | null; stdout: string; stderr: string } {
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.KETOAN_RUNTIME;
  if (runtime !== undefined) env.KETOAN_RUNTIME = runtime;
  // `node` giả đứng trước `node` thật: đặt PATH bên trong sh để dùng đúng dấu phân cách của sh trên mọi hệ điều hành
  const r = spawnSync('sh', ['-c', 'PATH="$PWD:$PATH" exec sh ./entrypoint.sh'], { cwd: dir, env, encoding: 'utf8' });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

describe.skipIf(!coSh)('B6-2 — docker/api-entrypoint.sh chọn runtime', () => {
  it('không đặt KETOAN_RUNTIME ⇒ chạy UAR (dist/main-uar.js)', () => {
    const r = chay(undefined);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('NODE_GIA dist/main-uar.js');
    expect(r.stdout).toContain('runtime uar');
  });

  it('KETOAN_RUNTIME=uar ⇒ dist/main-uar.js', () => {
    const r = chay('uar');
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('NODE_GIA dist/main-uar.js');
  });

  it('KETOAN_RUNTIME=cu ⇒ runtime cũ (dist/main.js) — đường lùi', () => {
    const r = chay('cu');
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('NODE_GIA dist/main.js');
    expect(r.stdout).not.toContain('main-uar');
  });

  it.each(['UAR', 'old', 'main', ' '])('giá trị lạ %j ⇒ dừng mã 64, không khởi động gì', (v) => {
    const r = chay(v);
    expect(r.status).toBe(64);
    expect(r.stdout).not.toContain('NODE_GIA');
    expect(r.stderr).toContain("'uar'");
    expect(r.stderr).toContain("'cu'");
  });
});

describe('B6-2 — cấu hình quanh tệp khởi động', () => {
  it('docker-compose.yml chuyển KETOAN_RUNTIME vào dịch vụ api, mặc định uar', () => {
    const compose = readFileSync(path.join(ROOT, 'docker-compose.yml'), 'utf8').replace(/\r\n/g, '\n');
    const api = compose.slice(compose.indexOf('\n  api:\n'), compose.indexOf('\n  web:\n'));
    expect(api).toContain('KETOAN_RUNTIME: ${KETOAN_RUNTIME:-uar}');
  });

  it('npm start / npm run dev chạy UAR; start:cu / dev:cu là đường lùi về runtime cũ', () => {
    const { scripts } = JSON.parse(readFileSync(path.join(ROOT, 'apps/api/package.json'), 'utf8')) as { scripts: Record<string, string> };
    expect(scripts.start).toBe('node dist/main-uar.js');
    expect(scripts.dev).toContain('src/main-uar.ts');
    expect(scripts['start:cu']).toBe('node dist/main.js');
    expect(scripts['dev:cu']).toContain('src/main.ts');
  });

  it('hai tệp khởi động đều thuộc bản dựng (đường lùi còn dùng được)', () => {
    for (const f of ['main.ts', 'main-uar.ts']) expect(existsSync(path.join(ROOT, 'apps/api/src', f)), f).toBe(true);
    const build = JSON.parse(readFileSync(path.join(ROOT, 'apps/api/tsconfig.build.json'), 'utf8')) as { exclude?: string[] };
    for (const x of build.exclude ?? []) expect(x).not.toMatch(/main(-uar)?\.ts$/);
  });
});
