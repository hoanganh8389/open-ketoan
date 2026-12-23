// [2026-12-21 11:48 AM Johnny Chu - Chu Hoàng Anh] HQ-NHANH — thử bộ chọn test hồi quy trên một repo giả (chữ chốt docs/ops/HOI-QUY-TRUOC-KHI-DAY.md §5)
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chonTestHoiQuy, tienToRoute } from './chon-test-hoi-quy.mjs';

function repoGia(t) {
  const root = mkdtempSync(path.join(tmpdir(), 'chon-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const viet = (rel, s) => { mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); writeFileSync(path.join(root, rel), s); };
  viet('apps/api/src/app.ts', "import { catalogRoutes } from './modules/catalog/routes.js';\nimport './modules/sales/routes.js';\n");
  viet('apps/api/src/modules/catalog/service.ts', 'export const listItems = () => [];\n');
  viet('apps/api/src/modules/catalog/routes.ts', "import { listItems } from './service.js';\napp.get('/api/v1/catalog/items', listItems);\n");
  viet('apps/api/src/modules/sales/routes.ts', "app.get('/api/v1/sales/orders', () => []);\n");
  viet('apps/api/test/helpers.ts', "import { buildApp } from '../src/app.js';\n");
  viet('apps/api/test/catalog-unit.test.ts', "import { listItems } from '../src/modules/catalog/service.js';\n");
  viet('apps/api/test/catalog-http.test.ts', "import { call } from './helpers.js';\ncall('GET', '/api/v1/catalog/items');\n");
  viet('apps/api/test/sales-http.test.ts', "import { call } from './helpers.js';\ncall('GET', '/api/v1/sales/orders');\ncall('GET', `/api/v1/catalog/items?x=1`);\n");
  viet('apps/api/test/pos-http.test.ts', "import { call } from './helpers.js';\ncall('POST', '/api/v1/m/pos/orders', {});\n");
  viet('apps/api/test/khac.test.ts', "import { call } from './helpers.js';\ncall('GET', '/api/v1/catalogue');\n");
  viet('modules/pos/bizcity.module.json', JSON.stringify({ key: 'pos' }));
  viet('modules/pos/api/admin.ts', "export const route = '/orders';\n");
  viet('packages/kernel/package.json', JSON.stringify({ name: '@ketoan/kernel' }));
  viet('packages/kernel/src/index.ts', "export * from './post.js';\n");
  viet('packages/kernel/src/post.ts', 'export const post = () => 1;\n');
  viet('apps/api/test/kernel-post.test.ts', "import { post } from '@ketoan/kernel';\n");
  return root;
}

test('tiền tố route: /api/v1/<nhóm>; m/<key> và addins/<id> giữ hai đoạn; chuỗi động không đoán', () => {
  assert.deepEqual([...tienToRoute("'/api/v1/catalog/items' \"/api/v1/m/pos/orders\" `/api/v1/addins/zalo/x` `/api/v1/m/${k}`")].sort(),
    ['/api/v1/addins/zalo', '/api/v1/catalog', '/api/v1/m/pos']);
});

test('đổi service: chọn test import trực tiếp + test gọi route của routes.ts import nó; không đi qua hub app.ts / helpers.ts', (t) => {
  const r = chonTestHoiQuy(repoGia(t), ['apps/api/src/modules/catalog/service.ts']);
  assert.deepEqual(r.tests, ['test/catalog-http.test.ts', 'test/catalog-unit.test.ts', 'test/sales-http.test.ts']);
  assert.equal(r.tong, 3); assert.equal(r.motPhan, false); assert.deepEqual(r.rong, []);
  assert.ok(!r.tests.includes('test/khac.test.ts'), '/api/v1/catalogue không phải /api/v1/catalog');
});

test('module nạp động: tệp trong modules/<key>/ chọn test gọi /api/v1/m/<key>', (t) => {
  const r = chonTestHoiQuy(repoGia(t), ['modules/pos/api/admin.ts']);
  assert.deepEqual(r.tests, ['test/pos-http.test.ts']);
});

test('đổi chính tệp test ⇒ chạy nó; đổi Kernel ⇒ chọn theo import và báo rộng; đổi hub ⇒ chọn tệp import thẳng nó và báo rộng', (t) => {
  const root = repoGia(t);
  assert.deepEqual(chonTestHoiQuy(root, ['apps/api/test/khac.test.ts']).tests, ['test/khac.test.ts']);
  const k = chonTestHoiQuy(root, ['packages/kernel/src/post.ts']);
  assert.deepEqual(k.tests, ['test/kernel-post.test.ts']);
  assert.equal(k.rong.length, 1); assert.match(k.rong[0].why, /Kernel/);
  const h = chonTestHoiQuy(root, ['apps/api/test/helpers.ts']);
  assert.deepEqual(h.tests, ['test/catalog-http.test.ts', 'test/khac.test.ts', 'test/pos-http.test.ts', 'test/sales-http.test.ts'], 'tệp import thẳng hub');
  assert.equal(h.rong[0].file, 'apps/api/test/helpers.ts');
});

test('quá max: chạy phần ưu tiên (gần trước, tệp test tập trung trước), báo một phần', (t) => {
  const r = chonTestHoiQuy(repoGia(t), ['apps/api/src/modules/catalog/service.ts'], { max: 2 });
  assert.equal(r.tong, 3); assert.equal(r.motPhan, true);
  assert.deepEqual(r.tests, ['test/catalog-http.test.ts', 'test/catalog-unit.test.ts'], 'sales-http dùng hai nhóm route ⇒ xếp sau');
});

test('tệp không có trong đồ thị (đã xoá, không phải mã) ⇒ không chọn gì', (t) => {
  const r = chonTestHoiQuy(repoGia(t), ['apps/api/src/khong-co.ts', '']);
  assert.deepEqual(r.tests, []); assert.equal(r.tong, 0);
});
