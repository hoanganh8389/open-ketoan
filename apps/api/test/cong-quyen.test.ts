/**
 * [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — cổng quyền trong bộ test (đóng góp)
 * [2026-12-22 08:30 PM Nguyễn Văn Thủy] KHUNG-ERP — danh mục quyền lúc chạy = tệp quyền + quyền lõi; cổng quét route đạt (đóng góp)
 *
 * 1. Mọi quyền module đang chạy (registry quyền của app) khai ở modules/phan-quyen/permissions, và ngược lại.
 * 2. scripts/cong-quyen.mjs đạt (luật P1–P8, xem đầu tệp đó) — cũng chạy ở hook trước khi đẩy.
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { tenantRoleService } from '../src/modules/access/tenant-role.service.js';
import { allPermissions } from '../src/modules/access/permissions.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

let app: FastifyInstance;
beforeAll(async () => { app = await buildApp(); await app.ready(); });
afterAll(async () => { await app?.close(); });

describe('Cổng quyền', () => {
  it('quyền module đang chạy = quyền khai ở tệp quyền (nhãn, rủi ro khớp)', () => {
    const running = new Map(tenantRoleService.catalog().filter((p) => p.module && allPermissions().some((d) => d.module === p.module)).map((p) => [p.key, p]));
    const declared = new Map(allPermissions().map((p) => [p.key, p]));
    expect([...declared.keys()].filter((k) => !running.has(k)), 'khai mà app không nạp (module tắt trong môi trường test?)').toEqual([]);
    expect([...running.keys()].filter((k) => !declared.has(k)), 'app nạp mà tệp quyền chưa khai').toEqual([]);
    expect([...declared.values()].filter((d) => running.get(d.key)?.label !== d.label || running.get(d.key)?.risk !== d.risk).map((d) => d.key)).toEqual([]);
  });

  it('tệp quyền đạt cổng (node scripts/cong-quyen.mjs)', () => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/cong-quyen.mjs')], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 });
    expect(r.status, `${r.stdout?.slice(-4000)}\n${r.stderr?.slice(-2000)}`).toBe(0);
  }, 120_000);
});
