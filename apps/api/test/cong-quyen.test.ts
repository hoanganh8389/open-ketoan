/**
 * [2026-12-22 Nguyễn Văn Thủy] KHUNG-ERP — cổng quyền trong bộ test: danh mục quyền khớp mã + Sổ chức năng đạt cổng (đóng góp)
 *
 * 1. _danh-muc-quyen.json là ảnh chụp danh mục khoá quyền THẬT (lõi + kế toán + permissions[] mọi manifest). Thêm / bỏ khoá ở mã mà
 *    không sinh lại → đỏ. Sinh lại: GHI_DANH_MUC=1 node ../../node_modules/vitest/vitest.mjs run test/cong-quyen.test.ts
 * 2. scripts/cong-quyen.mjs đạt (luật Q1–Q9, xem đầu tệp đó) — cũng chạy ở hook trước khi đẩy.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { tenantRoleService } from '../src/modules/access/tenant-role.service.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const TEP = path.join(ROOT, 'modules/phan-quyen/so-chuc-nang/_danh-muc-quyen.json');

let app: FastifyInstance;
beforeAll(async () => { app = await buildApp(); await app.ready(); });
afterAll(async () => { await app?.close(); });

describe('Cổng quyền', () => {
  it('danh mục quyền (_danh-muc-quyen.json) khớp mã', () => {
    const that = tenantRoleService.catalog().map(({ key, label, module, risk }) => ({ key, label, module, risk })).sort((a, b) => a.key.localeCompare(b.key));
    const cu = JSON.parse(readFileSync(TEP, 'utf8')) as { ghiChu: string; quyen: typeof that };
    if (process.env.GHI_DANH_MUC === '1') {
      writeFileSync(TEP, `{\n  "ghiChu": ${JSON.stringify(cu.ghiChu)},\n  "quyen": [\n${that.map((q) => `    ${JSON.stringify(q)}`).join(',\n')}\n  ]\n}\n`);
      return;
    }
    const k = (ds: typeof that) => ds.map((q) => q.key);
    expect(k(cu.quyen).filter((x) => !k(that).includes(x)), 'khoá đã bỏ ở mã — sinh lại danh mục').toEqual([]);
    expect(k(that).filter((x) => !k(cu.quyen).includes(x)), 'khoá mới ở mã — sinh lại danh mục (GHI_DANH_MUC=1)').toEqual([]);
  });

  it('Sổ chức năng đạt cổng (node scripts/cong-quyen.mjs)', () => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/cong-quyen.mjs')], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 });
    expect(r.status, `${r.stdout?.slice(-4000)}\n${r.stderr?.slice(-2000)}`).toBe(0);
  }, 120_000);
});
