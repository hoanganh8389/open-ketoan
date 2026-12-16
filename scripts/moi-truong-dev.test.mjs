// [2026-11-25 08:41 PM Johnny Chu - Chu Hoàng Anh] FLOW — STD-12: thử phần thuần của moi-truong-dev — so đỏ mới với main, phiên bản Node, gói cũ
import test from 'node:test';
import assert from 'node:assert/strict';
import { AI_SKIP_ENV, aiAttributionLines, aiSkipRequested, cungBanCi, findAiCommits, installStale, newReds, nodeOk, stripAiAttribution, tomTatLeanCode, tomTatLint } from './moi-truong-dev.mjs';

const sc = (...rs) => ({ results: rs });
const r = (id, status, fps) => ({ id, title: id, status, findings: fps.map((fp) => ({ fp, file: fp.split('|')[1], message: fp })) });

test('đỏ có sẵn trên main không chặn; chỉ phát hiện mới của nhánh bị chặn', () => {
  const main = sc(r('SC-UI-1', 'fail', ['SC-UI-1|a.tsx|x', 'SC-UI-1|b.tsx|y']), r('SC-DOC-4', 'fail', ['SC-DOC-4|d.md|z']));
  const head = sc(r('SC-UI-1', 'fail', ['SC-UI-1|a.tsx|x', 'SC-UI-1|b.tsx|y', 'SC-UI-1|moi.tsx|w']), r('SC-DOC-4', 'fail', ['SC-DOC-4|d.md|z']), r('SC-UI-2', 'fail', ['SC-UI-2|f.tsx|f.tsx']));
  const got = newReds(main, head);
  assert.deepEqual(got.map((x) => [x.id, x.findings.map((f) => f.fp)]), [['SC-UI-1', ['SC-UI-1|moi.tsx|w']], ['SC-UI-2', ['SC-UI-2|f.tsx|f.tsx']]]);
});

test('nhánh sửa bớt đỏ hoặc giữ nguyên thì không có đỏ mới', () => {
  const main = sc(r('SC-UI-1', 'fail', ['SC-UI-1|a.tsx|x', 'SC-UI-1|b.tsx|y']));
  assert.deepEqual(newReds(main, sc(r('SC-UI-1', 'fail', ['SC-UI-1|a.tsx|x']))), []);
  assert.deepEqual(newReds(main, sc(r('SC-UI-1', 'pass', []))), []);
  assert.deepEqual(newReds(main, sc(r('SC-X-1', 'debt', ['SC-X-1|a|b']))), []);
});

test('kiểm là nợ cũ (debt) trên main, nhánh thêm một phát hiện → chỉ phát hiện đó bị chặn', () => {
  const main = sc(r('SC-UI-2', 'debt', ['SC-UI-2|a.tsx|a.tsx', 'SC-UI-2|b.tsx|b.tsx']));
  const head = sc(r('SC-UI-2', 'fail', ['SC-UI-2|a.tsx|a.tsx', 'SC-UI-2|b.tsx|b.tsx', 'SC-UI-2|moi.tsx|moi.tsx']));
  assert.deepEqual(newReds(main, head).map((x) => x.findings.map((f) => f.fp)), [['SC-UI-2|moi.tsx|moi.tsx']]);
});

test('kiểm lỗi khi chạy ở nhánh mà main không lỗi thì chặn', () => {
  assert.equal(newReds(sc(), sc({ id: 'SC-Y-1', title: 'y', status: 'error', findings: [] })).length, 1);
});

test('phiên bản Node theo engines', () => {
  assert.equal(nodeOk('v22.12.0', '>=22.12'), true);
  assert.equal(nodeOk('v24.1.0', '>=22.12'), true);
  assert.equal(nodeOk('v22.11.9', '>=22.12'), false);
  assert.equal(nodeOk('v20.18.0', '>=22.12'), false);
});

// [2026-12-12 03:16 PM Johnny Chu - Chu Hoàng Anh] NODE-CI — test so bản chính của Node với .nvmrc
test('Node cùng bản chính với CI (.nvmrc)', () => {
  assert.equal(cungBanCi('v22.24.0', '22'), true);
  assert.equal(cungBanCi('v24.15.0', '22'), false);
  assert.equal(cungBanCi('v22.12.0', 'v22.12.0\n'), true);
  assert.equal(cungBanCi('v24.15.0', ''), true);
});

test('gói cài cũ hơn package-lock thì cần npm install', () => {
  assert.equal(installStale(5000, null), true);
  assert.equal(installStale(10_000, 2000), true);
  assert.equal(installStale(2000, 10_000), false);
});

// [2026-12-10 08:37 PM Johnny Chu - Chu Hoàng Anh] NO-AI-TRAILER — dòng attribution AI trong commit (R-NO-AI-ATTRIBUTION)
test('Co-Authored-By của trợ lý AI bị bắt; người thật và Signed-off-by thì không', () => {
  const msg = 'feat: x\n\nthân\n\nSigned-off-by: Nguyễn Văn A <a@x.vn>\nCo-Authored-By: Trần B <b@x.vn>\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\nco-authored-by: GitHub Copilot <copilot@github.com>';
  assert.deepEqual(aiAttributionLines(msg), ['Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>', 'co-authored-by: GitHub Copilot <copilot@github.com>']);
  assert.deepEqual(aiAttributionLines('fix: y\n\nCo-Authored-By: Trần B <b@x.vn>'), []);
});

test('dòng "Generated with" của agent bị bắt; chữ Claude trong thân bài thì không', () => {
  assert.deepEqual(aiAttributionLines('docs: z\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)'), ['🤖 Generated with [Claude Code](https://claude.com/claude-code)']);
  assert.deepEqual(aiAttributionLines('docs: hướng dẫn cài Claude Code cho dev\n\nCLAUDE.md nói rõ cách dùng'), []);
});

test('bỏ dòng attribution AI, giữ Signed-off-by và người thật, không để dòng trống thừa', () => {
  const msg = 'feat: x\n\nthân\n\nSigned-off-by: A <a@x.vn>\nCo-Authored-By: Trần B <b@x.vn>\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\n';
  assert.equal(stripAiAttribution(msg), 'feat: x\n\nthân\n\nSigned-off-by: A <a@x.vn>\nCo-Authored-By: Trần B <b@x.vn>\n');
  assert.equal(stripAiAttribution('feat: y\n\nCo-Authored-By: Claude <noreply@anthropic.com>\n'), 'feat: y\n');
});

test('đọc git log: chỉ commit có dòng AI được trả về', () => {
  const log = 'aaa1\x1ffeat: một\x1ffeat: một\n\nCo-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>\n\x1e\nbbb2\x1ffix: hai\x1ffix: hai\n\nSigned-off-by: A <a@x.vn>\n\x1e\n';
  assert.deepEqual(findAiCommits(log), [{ sha: 'aaa1', subject: 'feat: một', lines: ['Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>'] }]);
  assert.deepEqual(findAiCommits(''), []);
});

// [2026-12-10 10:33 PM Johnny Chu - Chu Hoàng Anh] PHASE-005 — LCQ-04 bước 2: tóm tắt Lean Code ở hook — chỉ báo, chặn / chưa đo / đọc lỗi thành BỎ QUA chứ không thành đạt
test('Lean Code ở hook: ĐẠT, nợ mới thành cảnh báo, BỊ CHẶN / hỏng thành bỏ qua', () => {
  const j = (verdict, errors = [], delta = {}) => JSON.stringify({ verdict, errors, delta: { new: 0, worsened: 0, moved: 0, retired: 0, excepted: 0, ...delta } });
  assert.equal(tomTatLeanCode(j('PASS')).status, 'pass');
  assert.match(tomTatLeanCode(j('PASS', [], { retired: 2 })).message, /debt --shrink/);
  const w = tomTatLeanCode(j('FAIL', [{ rule: 'R-STD-LCQ-1', level: 'fail', message: 'nợ mới eslint:complexity a.ts:1 (12)' }], { new: 1 }));
  assert.equal(w.status, 'warn');
  assert.match(w.message, /^1 nợ mới/);
  assert.deepEqual(w.lines, ['R-STD-LCQ-1: nợ mới eslint:complexity a.ts:1 (12)']);
  const b = tomTatLeanCode(j('BLOCKED', [{ rule: 'R-STD-LCQ-8', level: 'blocked', message: 'chưa có sổ nợ' }]));
  assert.equal(b.status, 'skip');
  assert.match(b.message, /bị chặn — R-STD-LCQ-8: chưa có sổ nợ/);
  assert.equal(tomTatLeanCode('lỗi gì đó').status, 'skip');
  assert.equal(tomTatLeanCode('  ℹ dòng trước\n' + j('PASS')).status, 'pass');
});

// [2026-12-11 12:13 AM Johnny Chu - Chu Hoàng Anh] NO-AI-TRAILER-SKIP — chỉ đúng '1' mới bỏ qua kiểm dòng ghi công AI
test('bỏ qua kiểm dòng AI: chỉ BO_QUA_KIEM_DONG_AI=1', () => {
  assert.equal(AI_SKIP_ENV, 'BO_QUA_KIEM_DONG_AI');
  assert.equal(aiSkipRequested({ BO_QUA_KIEM_DONG_AI: '1' }), true);
  assert.equal(aiSkipRequested({ BO_QUA_KIEM_DONG_AI: ' 1 ' }), true);
  for (const v of [undefined, '', '0', 'true', 'yes', '11']) assert.equal(aiSkipRequested({ BO_QUA_KIEM_DONG_AI: v }), false, String(v));
  assert.equal(aiSkipRequested({}), false);
  assert.equal(aiSkipRequested(undefined), false);
});

// [2026-12-15 05:58 PM Johnny Chu - Chu Hoàng Anh] LINT-14 — OpenSilk Lint ở hook chỉ báo: đạt / cảnh báo / bỏ qua, không bao giờ chặn
test('tóm tắt OpenSilk Lint cho hook', () => {
  const j = (verdict, diagnostics = [], errors = []) => JSON.stringify({ verdict, commit: 'abc', errors, new: diagnostics.length, semantic: 'NOT_RUN', diagnostics });
  const p = tomTatLint(j('PASS'));
  assert.equal(p.status, 'pass');
  assert.match(p.message, /semantic chưa chạy/);
  const d = { ruleId: 'LINT-004', file: 'apps/api/src/a.ts', line: 12, message: 'DELETE không thấy tenant_id' };
  const w = tomTatLint(j('PASS', [d]));
  assert.equal(w.status, 'warn');
  assert.match(w.message, /^1 phát hiện mới/);
  assert.deepEqual(w.lines, ['LINT-004 apps/api/src/a.ts:12  DELETE không thấy tenant_id']);
  assert.equal(tomTatLint(j('FAIL', [d], [{ rule: 'LINT-004', level: 'error', message: 'mới' }])).status, 'warn');
  const b = tomTatLint(j('BLOCKED', [], [{ rule: 'LINT-GATE', level: 'blocked', message: 'chưa có sổ nợ' }]));
  assert.equal(b.status, 'skip');
  assert.match(b.message, /bị chặn — LINT-GATE: chưa có sổ nợ/);
  assert.match(tomTatLint(j('NOT_MEASURED')).message, /^chưa đo/);
  assert.equal(tomTatLint('thiếu TypeScript').status, 'skip');
  assert.equal(tomTatLint('dòng trước\n' + j('PASS')).status, 'pass');
  const many = tomTatLint(j('PASS', Array.from({ length: 12 }, () => d)));
  assert.equal(many.lines.length, 11);
  assert.equal(many.lines.at(-1), '… còn 2');
});
