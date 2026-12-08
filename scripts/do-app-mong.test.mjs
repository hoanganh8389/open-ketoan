// [2026-12-08 12:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-11: test thuần của cổng đo app mỏng (không cần CSDL, không cần npm install)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { demDong, do_, mauRegex, napBang, phanLoai } from './do-app-mong.mjs';

test('mẫu: ** nhiều thư mục (kể cả không), * trong một tên, {a,b} một trong', () => {
  assert.ok(mauRegex('a/**').test('a/b/c.ts'));
  assert.ok(mauRegex('a/**/x.ts').test('a/x.ts'));
  assert.ok(mauRegex('a/**/x.ts').test('a/b/c/x.ts'));
  assert.ok(!mauRegex('a/*.ts').test('a/b/c.ts'), '* không qua /');
  assert.ok(mauRegex('a/{b,c}.ts').test('a/c.ts'));
  assert.ok(!mauRegex('a/{b,c}.ts').test('a/d.ts'));
  assert.ok(mauRegex('s/{cham-pr*,x.sh}').test('s/cham-pr.lib.mjs'), '* lồng trong {}');
  assert.ok(!mauRegex('a/b.ts').test('a/bxts'), 'dấu chấm là chữ, không phải ký tự bất kỳ');
});

const BANG = {
  khu: [{ id: 'api', goc: ['src/**'], bo: ['src/phan-he/**'] }],
  quy_tac: [
    { mau: 'src/core/main.ts', nhom: 'L' },
    { mau: 'src/core/**', nhom: 'G' },
  ],
};

test('quy tắc khớp đầu tiên thắng; không khớp ⇒ ?; ngoài khu hoặc trong bo ⇒ null', () => {
  const b = napBang(BANG);
  assert.equal(phanLoai('src/core/main.ts', b).nhom, 'L');
  assert.equal(phanLoai('src/core/app.ts', b).nhom, 'G');
  assert.equal(phanLoai('src/khac.ts', b).nhom, '?');
  assert.equal(phanLoai('src/phan-he/kho.ts', b), null);
  assert.equal(phanLoai('docs/a.md', b), null);
});

test('nhóm lạ trong bảng ⇒ báo lỗi ngay khi nạp', () => {
  assert.throws(() => napBang({ khu: [], quy_tac: [{ mau: 'x', nhom: 'X' }] }), /nhóm "X"/);
});

test('đếm dòng: dòng cuối không xuống dòng vẫn tính; tệp nhị phân và tệp rỗng = 0', () => {
  assert.equal(demDong(Buffer.from('a\nb\n')), 2);
  assert.equal(demDong(Buffer.from('a\nb')), 2);
  assert.equal(demDong(Buffer.from('')), 0);
  assert.equal(demDong(Buffer.from([97, 0, 10])), 0);
});

test('đo: cộng theo khu × nhóm, tổng khớp', () => {
  const b = napBang(BANG);
  const noiDung = { 'src/core/main.ts': 'x\ny\n', 'src/core/app.ts': 'z\n', 'src/khac.ts': 'q', 'src/phan-he/kho.ts': 'k\nk\nk\n' };
  const kq = do_(Object.keys(noiDung), b, (t) => Buffer.from(noiDung[t]));
  assert.deepEqual([kq.khu.api.L, kq.khu.api.G, kq.khu.api['?'], kq.khu.api.tong], [2, 1, 1, 4]);
  assert.equal(kq.tep.length, 3, 'tệp trong bo không đếm');
});

test('bảng thật phan-loai.json nạp được, mỗi khu có số W0 để so', () => {
  const bang = JSON.parse(readFileSync(new URL('../docs/phases/PHASE-046-APP-MONG/phan-loai.json', import.meta.url), 'utf8'));
  const b = napBang(bang);
  assert.ok(b.quyTac.length > 50);
  for (const k of bang.khu) assert.ok(bang.w0[k.id], `thiếu w0.${k.id}`);
});
