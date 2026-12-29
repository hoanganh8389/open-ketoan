// [2026-12-23 12:17 PM Võ Hoàng] S047-44 — rào lệch bản chép: bizcity.lint.json khai `copies` cho tệp app mà lõi đã chép (DOT-3E), dấu băm khớp bản trên nhánh, mảnh lõi có thật (đóng góp)
//   chạy cùng npm run test:web (không cần CSDL); LINT-006 chạy ở bizcity-platform tools/lint.mjs, hook pre-push chỉ báo
import { expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const policy = JSON.parse(fs.readFileSync(path.join(ROOT, 'bizcity.lint.json'), 'utf8'));
// Cùng cách băm với LINT-006 (bizcity-platform tools/lib/lint-rules.mjs `copyDigest`): CRLF / LF coi như nhau.
const digest = (text: string) => `sha256:${createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex')}`;
// Tệp app lõi đã chép thành mảnh web-shell (PHASE-046 DOT-3E, S047-45 / 47 / 48): sửa ở lõi, app không tự sửa lệch.
const CAN = {
  'apps/web/src/components/DataGrid.tsx': '@bizcity/web-shell/data-grid',
  'apps/web/src/components/ui.tsx': '@bizcity/web-shell/form-kit',
  'apps/web/src/components/NgayInput.tsx': '@bizcity/web-shell/filter-kit',
  'apps/web/src/components/filters.tsx': '@bizcity/web-shell/scope-selector',
  'apps/web/src/lib/format.ts': '@bizcity/web-shell/format',
};

it('S047-44: copies khai đủ năm tệp DOT-3E, mỗi tệp một mảnh lõi', () => {
  expect(Array.isArray(policy.copies), 'bizcity.lint.json chưa có "copies" — LINT-006 không có gì để so').toBe(true);
  expect(Object.fromEntries(policy.copies.map((c: { path: string; core: string }) => [c.path, c.core]))).toEqual(CAN);
  expect(new Set(policy.copies.map((c: { path: string }) => c.path)).size, 'một tệp chỉ khai một lần').toBe(policy.copies.length);
});

it('S047-44: tệp khai có thật và nằm trong phạm vi quét (thiếu ⇒ LINT-006 BỊ CHẶN)', () => {
  for (const c of (policy.copies ?? []) as { path: string; core: string; digest: string }[]) {
    expect(fs.existsSync(path.join(ROOT, c.path)), `${c.path} không còn — bỏ mục hoặc sửa đường dẫn`).toBe(true);
    expect((policy.paths as string[]).some((p) => c.path.startsWith(p.replace('*', c.path.split('/')[1] ?? '').replace(/\/$/, '') + '/')), `${c.path} ngoài "paths"`).toBe(true);
  }
});

// Lệch so với dấu đã duyệt là việc của LINT-006 (nấc shadow, chỉ báo): test chỉ in ra, không đỏ — không biến cảnh báo thành chặn.
it('S047-44: dấu băm đúng khuôn; tệp lệch bản đã duyệt thì in ra như LINT-006', () => {
  for (const c of (policy.copies ?? []) as { path: string; core: string; digest: string }[]) {
    expect(c.digest, c.path).toMatch(/^sha256:[0-9a-f]{64}$/);
    if (c.digest !== digest(fs.readFileSync(path.join(ROOT, c.path), 'utf8'))) console.warn(`${c.path} lệch bản đã duyệt — sửa ở ${c.core} (lõi), hoặc ghi dấu mới trong PR có người duyệt`);
  }
});

it.skipIf(!fs.existsSync(path.join(ROOT, 'node_modules/@bizcity/web-shell/src')))('S047-44: mảnh lõi có ở bản @bizcity/web-shell đang ghim', () => {
  for (const c of (policy.copies ?? []) as { path: string; core: string; digest: string }[]) {
    const ten = c.core.replace('@bizcity/web-shell/', '');
    expect(['tsx', 'ts'].some((d) => fs.existsSync(path.join(ROOT, 'node_modules/@bizcity/web-shell/src', `${ten}.${d}`))), `${c.core} không có ở web-shell đang ghim`).toBe(true);
  }
});
