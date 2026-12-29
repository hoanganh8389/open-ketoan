// [2026-12-08 06:22 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-17: test thuần của cổng NT-UAR-4 (không cần CSDL, không cần npm install)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { docGhim, ghimLoi, kiemPrNangLoi, kiemTinh, REPO_LOI } from './kiem-ghim-loi.mjs';

const U = (v) => `https://github.com/hoanganh8389/open-silk/releases/download/v${v}/bizcity-platform-${v}.tgz`;
const goc = (v = '0.8.0-beta.11') => ({ tep: 'package.json', pkg: { name: 'r', dependencies: { '@bizcity/platform': U(v) } } });

test('ghimLoi: chỉ nhận URL phát hành open-silk, ở cả dependencies / devDependencies', () => {
  assert.deepEqual(ghimLoi({ dependencies: { '@bizcity/platform': U('1'), zod: '4.6.7' }, devDependencies: { '@bizcity/x': U('1') } }), { '@bizcity/platform': U('1'), '@bizcity/x': U('1') });
  assert.deepEqual(ghimLoi({ dependencies: { '@ketoan/vn-rulepacks': '0.3.0' } }), {});
});

test('kiemTinh: module khai peer "*" và gốc ghim ⇒ đạt', () => {
  assert.deepEqual(kiemTinh([goc(), { tep: 'modules/pos/package.json', pkg: { peerDependencies: { '@bizcity/platform': '*' } } }]), []);
});

test('kiemTinh: module còn ghim URL lõi ⇒ lỗi; templates/** được miễn', () => {
  const loi = kiemTinh([
    goc(),
    { tep: 'modules/pos/package.json', pkg: { dependencies: { '@bizcity/platform': U('0.8.0-beta.11') } } },
    { tep: 'templates/starter-module/package.json', pkg: { dependencies: { '@bizcity/platform': U('0.8.0-beta.11') } } },
  ]);
  assert.equal(loi.length, 1);
  assert.match(loi[0], /^modules\/pos\/package\.json: @bizcity\/platform ghim URL lõi/);
});

test('kiemTinh: peer @bizcity/* không có ghim ở gốc ⇒ lỗi; trừ gói là workspace trong repo', () => {
  const loi = kiemTinh([goc(), { tep: 'packages/kernel/package.json', pkg: { name: '@ketoan/kernel', peerDependencies: { '@bizcity/server': '*' } } }]);
  assert.equal(loi.length, 1);
  assert.match(loi[0], /peer @bizcity\/server không có ghim/);
  assert.deepEqual(kiemTinh([goc(), { tep: 'packages/kernel/package.json', pkg: { name: '@ketoan/kernel' } }, { tep: 'apps/api/package.json', pkg: { peerDependencies: { '@ketoan/kernel': '*' } } }]), []);
});

test('kiemPrNangLoi: ghim gốc đổi ⇒ đếm tệp nghiệp vụ; ghim không đổi ⇒ không áp', () => {
  const doi = ['package.json', 'package-lock.json', 'modules/pos/api/x.ts', 'apps/web/src/phan-he/kho/A.tsx', 'packages/kernel/src/i.ts', 'apps/api/src/main.ts'];
  assert.deepEqual(kiemPrNangLoi({ a: U('1') }, { a: U('2') }, doi), ['modules/pos/api/x.ts', 'apps/web/src/phan-he/kho/A.tsx', 'packages/kernel/src/i.ts']);
  assert.deepEqual(kiemPrNangLoi({ a: U('1') }, { a: U('2') }, ['package.json', 'package-lock.json']), []);
  assert.deepEqual(kiemPrNangLoi({ a: U('1') }, { a: U('1') }, doi), []);
});

// [2026-12-27 10:36 PM Johnny Chu - Chu Hoàng Anh] OBM-G5 — repo lõi đổi tên open-silk → open-backend: cả hai tên được nhận, repo khác không
const UB = (v, pkg = 'platform', repo = 'hoanganh8389/open-backend') => `https://github.com/${repo}/releases/download/v${v}/bizcity-${pkg}-${v}.tgz`;

test('docGhim: open-silk và open-backend cùng đọc ra tag / gói / bản', () => {
  assert.deepEqual(docGhim(U('0.9.17')), { tag: '0.9.17', short: 'platform', ver: '0.9.17' });
  assert.deepEqual(docGhim(UB('0.9.18', 'web-shell')), { tag: '0.9.18', short: 'web-shell', ver: '0.9.18' });
  assert.deepEqual(REPO_LOI, ['open-silk', 'open-backend']);
});

test('docGhim / ghimLoi: repo khác, fork, tên gần giống, http, không phải tarball ⇒ không nhận', () => {
  for (const v of [
    UB('0.9.18', 'platform', 'someone/open-backend'),
    UB('0.9.18', 'platform', 'hoanganh8389/open-backend-fork'),
    UB('0.9.18', 'platform', 'hoanganh8389/open-silky'),
    UB('0.9.18', 'platform', 'hoanganh8389/open-core'),
    UB('0.9.18').replace('https://', 'http://'),
    'github:hoanganh8389/open-backend',
    '^0.9.18',
  ]) {
    assert.equal(docGhim(v), null, v);
    assert.deepEqual(ghimLoi({ dependencies: { '@bizcity/platform': v } }), v.startsWith('http://') ? { '@bizcity/platform': v } : {}, v);
  }
});

test('kiemTinh: module ghim URL open-backend cũng bị bắt như open-silk', () => {
  const loi = kiemTinh([goc(), { tep: 'modules/pos/package.json', pkg: { dependencies: { '@bizcity/platform': UB('0.9.18') } } }]);
  assert.equal(loi.length, 1);
  assert.match(loi[0], /^modules\/pos\/package\.json: @bizcity\/platform ghim URL lõi/);
  assert.deepEqual(kiemPrNangLoi({ a: U('0.9.17') }, { a: UB('0.9.18') }, ['modules/pos/api/x.ts']), ['modules/pos/api/x.ts']);
});
