// [2026-12-10 09:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-9h-1: bảng việc bộ sinh chung ↔ board.lib phải ra cùng tệp (không cần CSDL, không cần npm install)
//   node --test scripts/bang-viec.test.mjs     (đặt BIZCITY_PLATFORM_DIR nếu bizcity-platform không ở ../bizcity-platform)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as B from '../tests/conformance/checks/flow/board.lib.mjs';
import { CLAIMS_FILE, parseClaims } from '../tests/conformance/checks/flow/flow.lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/phases/bang-viec.config.json'), 'utf8'));
const platformDir = path.resolve(process.env.BIZCITY_PLATFORM_DIR ?? path.join(ROOT, '..', 'bizcity-platform'));
const hasPlatform = fs.existsSync(path.join(platformDir, 'tools/lib/task-board.mjs'));

test('cấu hình chép đúng hằng số của board.lib (sửa một bên thì sửa cả bên kia tới 9h-3)', () => {
  assert.equal(CFG.checklist, B.CHECKLIST_RE.source);
  assert.equal(CFG.readme, B.README_RE.source);
  assert.equal(CFG.taskId, B.TASK_ID_RE.source);
  assert.deepEqual(CFG.status, B.STATUS_SYMBOLS);
  assert.deepEqual(CFG.columns, B.COLUMNS);
  assert.deepEqual(CFG.modules.keys, B.MODULE_KEYS);
  assert.deepEqual(CFG.facets.labels, B.FACETS);
  assert.deepEqual(CFG.out, { md: B.BOARD_MD, json: B.BOARD_JSON });
  assert.equal(CFG.claims.file, CLAIMS_FILE);
  // Luật mặt: mỗi tiêu đề mẫu ra cùng mặt theo cấu hình và theo facetOf.
  const facet = (t) => CFG.facets.rules.find((r) => new RegExp(r.pattern).test(t.toLowerCase()))?.facet ?? CFG.facets.default;
  const titles = ['SC-FLOW-3 kiểm', 'Bàn làm việc kế toán', 'Hướng dẫn nhập', 'API module mới', 'Giá vốn FIFO', 'Báo cáo tồn kho', 'Danh mục mã hàng', 'Phiếu nhập mua'];
  for (const t of titles) assert.equal(facet(t), B.facetOf(t), t);
});

test('bộ sinh chung ra hai tệp giống từng byte board.lib trên chính repo này', { skip: hasPlatform ? false : `chưa có bizcity-platform chế độ B ở ${platformDir}` }, async () => {
  const read = (rel) => { try { return fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n'); } catch { return null; } };
  const files = fs.readdirSync(path.join(ROOT, 'docs/phases'), { withFileTypes: true }).filter((d) => d.isDirectory())
    .flatMap((d) => [`docs/phases/${d.name}/40-MASTER-CHECKLIST.md`, `docs/phases/${d.name}/README.md`])
    .filter((f) => (B.CHECKLIST_RE.test(f) || B.README_RE.test(f)) && read(f) != null).sort().map((f) => ({ path: f, text: read(f) }));
  const { items } = B.parseAllChecklists(files);
  const board = B.buildBoard(items, parseClaims(read(CLAIMS_FILE) ?? '').rows);
  const { modeB } = await import(pathToFileURL(path.join(platformDir, 'tools/bang-viec.mjs')));
  const r = modeB(ROOT, CFG);
  assert.ok(items.length > 0);
  assert.equal(r.out[B.BOARD_MD], B.renderMd(board));
  assert.equal(r.out[B.BOARD_JSON], B.renderJson(board));
});
