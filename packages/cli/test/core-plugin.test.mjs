// [2026-12-13 01:17 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-7: lệnh kế toán chạy qua CLI lõi
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { commands } from '../../../bizcity.cli.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const CORE = path.join(ROOT, 'node_modules/@bizcity/cli/bin/bizcity.mjs');
const bz = (...args) => spawnSync(process.execPath, [CORE, ...args], { cwd: ROOT, encoding: 'utf8' });

test('CLI lõi nhận mọi lệnh kế toán, không lệnh nào trùng lệnh lõi', () => {
  const r = bz('ketoan', 'help');
  assert.ok(!/shadows a core command|unknown command/.test(r.stderr), r.stderr);
  assert.match(r.stdout + r.stderr, /module accounting-check|accounting-check/);
});

test('lệnh có cờ mang giá trị đi nguyên tới script app', () => {
  const r = bz('library', 'list');
  assert.equal(r.status, 0, r.stderr);
  const f = bz('flow', 'check', '--sku', 'SUA400', '--period', 'khong-phai-ky');
  assert.equal(f.status, 2, f.stdout + f.stderr);
  assert.match(f.stderr, /cần --sku/);
});

test('mọi tên lệnh khai ở tệp cắm đều có mặt', () => {
  for (const n of ['ketoan module check', 'ketoan migrate', 'ledger verify', 'explain', 'skills install']) assert.ok(commands[n], n);
});
