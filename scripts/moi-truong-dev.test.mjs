// [2026-11-25 08:41 PM Johnny Chu - Chu Hoàng Anh] FLOW — STD-12: thử phần thuần của moi-truong-dev — so đỏ mới với main, phiên bản Node, gói cũ
import test from 'node:test';
import assert from 'node:assert/strict';
import { AI_SKIP_ENV, aiAttributionLines, aiSkipRequested, findAiCommits, installStale, newReds, nodeOk, stripAiAttribution } from './moi-truong-dev.mjs';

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

// [2026-12-11 12:13 AM Johnny Chu - Chu Hoàng Anh] NO-AI-TRAILER-SKIP — chỉ đúng '1' mới bỏ qua kiểm dòng ghi công AI
test('bỏ qua kiểm dòng AI: chỉ BO_QUA_KIEM_DONG_AI=1', () => {
  assert.equal(AI_SKIP_ENV, 'BO_QUA_KIEM_DONG_AI');
  assert.equal(aiSkipRequested({ BO_QUA_KIEM_DONG_AI: '1' }), true);
  assert.equal(aiSkipRequested({ BO_QUA_KIEM_DONG_AI: ' 1 ' }), true);
  for (const v of [undefined, '', '0', 'true', 'yes', '11']) assert.equal(aiSkipRequested({ BO_QUA_KIEM_DONG_AI: v }), false, String(v));
  assert.equal(aiSkipRequested({}), false);
  assert.equal(aiSkipRequested(undefined), false);
});
