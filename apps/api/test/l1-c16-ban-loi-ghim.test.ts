// [2026-12-26 09:30 AM Johnny Chu - Chu Hoàng Anh] L1-C16-C17 — ca L1-C16: bản lõi open-silk đang ghim đạt bộ kiểm ghim và không phá hợp đồng app đang dùng
/**
 * L1-C16 "Bộ kiểm phát hành của open-silk đạt, không phá hợp đồng cũ" — phần kiểm được ở phía app, trên đúng bản lõi đang ghim:
 *   1. `scripts/kiem-ghim-loi.mjs`: 7 gói `@bizcity/*` trỏ tarball phát hành, cùng một bản; lock cùng bản, cùng địa chỉ; gói cài trong
 *      node_modules đúng bản, integrity khớp lock.
 *   2. Hợp đồng app đang dùng: mọi tên import thời chạy (không phải `import type`) từ 7 gói lõi trong apps/, modules/, packages/
 *      vẫn được gói đang cài xuất ra. Một tên lõi xoá hoặc đổi mà app còn dùng ⇒ đỏ, kèm tệp đầu tiên dùng tên đó.
 * Phần chạy ở open-silk (Trust, be-mat, api-surface với người dùng open-ketoan, chữ ký bản kê) ghi ở PR phát hành của lõi.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '../../..');
const CORE = /^@bizcity\/(cli|contracts|module-sdk|platform|server|web-shell|testing)(\/|$)/;
const ghim = () => Object.entries(JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')).dependencies as Record<string, string>)
  .filter(([n]) => n.startsWith('@bizcity/'));

describe('L1-C16 bản lõi đang ghim', () => {
  it('L1-C16 bộ kiểm ghim lõi đạt: 7 gói cùng một bản phát hành, lock và node_modules khớp', () => {
    const out = execFileSync(process.execPath, [path.join(ROOT, 'scripts/kiem-ghim-loi.mjs'), '--goc', ROOT, '--json'], { encoding: 'utf8' });
    const kq = JSON.parse(out) as { version: string; fail: number; rows: Array<{ muc: string; kq: string; chiTiet: string }> };
    expect(kq.rows.length).toBeGreaterThan(0);
    expect(kq.rows.filter((r) => r.kq === 'KHÔNG ĐẠT')).toEqual([]);
    expect(kq.fail).toBe(0);
    const vers = new Set(ghim().map(([, v]) => /\/v([^/]+)\//.exec(v)?.[1]));
    expect(vers.size).toBe(1);
  });

  it('L1-C16 không phá hợp đồng cũ: mọi tên app import thời chạy từ lõi vẫn được bản đang ghim xuất ra', async () => {
    const files = execFileSync('git', ['ls-files', 'apps', 'modules', 'packages'], { cwd: ROOT, encoding: 'utf8' }).split('\n')
      .filter((f) => /\.(ts|tsx|mts|mjs)$/.test(f) && !f.includes('/dist/') && !f.endsWith('.d.ts'));
    const RE = /import\s+(type\s+)?\{([^}]*)\}\s+from\s+'(@bizcity\/[^']+)'/g;
    const want = new Map<string, Map<string, string>>();
    for (const f of files) {
      for (const m of readFileSync(path.join(ROOT, f), 'utf8').matchAll(RE)) {
        if (m[1] || !CORE.test(m[3]!)) continue;
        for (const raw of m[2]!.split(',')) {
          const n = raw.trim().split(/\s+as\s+/)[0]!.trim();
          if (!n || n.startsWith('type ')) continue;
          if (!want.has(m[3]!)) want.set(m[3]!, new Map());
          if (!want.get(m[3]!)!.has(n)) want.get(m[3]!)!.set(n, f);
        }
      }
    }
    expect(want.size).toBeGreaterThan(50);
    const thieu: string[] = [];
    let du = 0;
    for (const [spec, names] of want) {
      const mod = (await import(spec)) as Record<string, unknown>;
      for (const [n, f] of names) if (n in mod) du++; else thieu.push(`${spec} › ${n} (${f})`);
    }
    expect(thieu).toEqual([]);
    expect(du).toBeGreaterThan(400);
  }, 180_000);
});
