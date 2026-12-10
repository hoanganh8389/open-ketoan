// [2026-12-10 05:56 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-9h-2b: cột Tiến độ — bản chung bizcity-platform ↔ logic cũ ra cùng README (không cần CSDL, không cần npm install)
//   node --test scripts/tien-do-phase.test.mjs     (đặt BIZCITY_PLATFORM_DIR nếu bizcity-platform không ở ../bizcity-platform)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { legacyCompute, platformTool } from './tien-do-phase.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const README = fs.readFileSync(path.join(ROOT, 'docs/phases/README.md'), 'utf8');
const phaseDir = path.join(ROOT, 'docs/phases');
const PHASES = fs.readdirSync(phaseDir).filter((x) => /^PHASE-\d{3}-/.test(x)).map((d) => ({ dir: d, text: fs.readFileSync(path.join(phaseDir, d, 'README.md'), 'utf8') }));

/** Hai bộ tiến độ: tất định từ mọi mã việc khai ở README phase (để chắc có dòng đổi), và bảng điểm thật nếu đã chạy selfcheck. */
function progressSets() {
  const ids = new Set(PHASES.flatMap((p) => [...(p.text.match(/^> \*\*Việc lộ trình:\*\*(.*)$/m)?.[1] ?? '').matchAll(/\b\d+\.\d+b?\b/g)].map((m) => m[0])));
  const sets = [['tất định', new Map([...ids].map((id, k) => [id, (k * 37) % 101]))]];
  const sb = path.join(ROOT, 'tests/conformance/output/latest/scoreboard.json');
  if (fs.existsSync(sb)) { const r = JSON.parse(fs.readFileSync(sb, 'utf8')).roadmap; if (r?.items) sets.push(['bảng điểm thật', new Map(r.items.map((i) => [i.id, i.progress]))]); }
  return sets;
}

test('logic cũ đổi đúng cột Tiến độ, không đụng dòng khác', () => {
  const [, progress] = progressSets()[0];
  const { out, changes } = legacyCompute(README, PHASES, progress);
  assert.ok(changes.length > 0);
  const a = README.split('\n'), b = out.split('\n');
  assert.equal(a.length, b.length);
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { const x = a[i].split(' | '), y = b[i].split(' | '); x.splice(5, 1); y.splice(5, 1); assert.deepEqual(y, x); }
});

const tool = platformTool();
test('bản chung và logic cũ ra cùng README và cùng danh sách thay đổi', { skip: fs.existsSync(tool) ? false : `chưa có bizcity-platform tools/tien-do-phase.mjs ở ${tool}` }, async () => {
  const P = await import(pathToFileURL(tool));
  const cfg = P.loadConfig(JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/phases/tien-do.config.json'), 'utf8')));
  for (const [name, progress] of progressSets()) {
    const want = legacyCompute(README, PHASES, progress);
    const got = P.computeColumn(README, P.phasePercents(PHASES, progress, cfg), cfg);
    assert.equal(got.out, want.out, name);
    assert.deepEqual(got.changes, want.changes, name);
  }
});
