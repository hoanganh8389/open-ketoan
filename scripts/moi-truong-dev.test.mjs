// [2026-11-25 08:41 PM Johnny Chu - Chu Hoàng Anh] FLOW — STD-12: thử phần thuần của moi-truong-dev — so đỏ mới với main, phiên bản Node, gói cũ
import test from 'node:test';
import assert from 'node:assert/strict';
import { AI_SKIP_ENV, aiAttributionLines, aiSkipRequested, cungBanCi, findAiCommits, installStale, newReds, nodeOk, stripAiAttribution, tomTatLeanCode, tomTatLint, HOI_QUY_MAX_TEP, jsonCuoi, ketLuanLuotNhanh, lenhHoiQuy, tepMaDoi, tepTestHong, tomTatHoiQuy, MIGRATION_DIRS, tomTatMigration, tomTatSilk } from './moi-truong-dev.mjs';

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

// [2026-12-16 09:59 PM Johnny Chu - Chu Hoàng Anh] UIU-06b — hồi quy theo ca ở hook: chọn tệp, lệnh giống hệt ở nền và nhánh, đọc kết quả gate
// [2026-12-21 11:48 AM Johnny Chu - Chu Hoàng Anh] HQ-NHANH — tepMaDoi trả đường dẫn repo; lệnh vitest run theo tệp test; đọc tệp hỏng từ JUnit; kết luận lượt nhánh
test('tệp mã nhánh đổi: chỉ mã nguồn, bỏ docs / dist, đường dẫn repo, không trùng', () => {
  assert.deepEqual(tepMaDoi(['apps/api/src/a.ts', 'docs/x.md', 'packages/accounting-contracts/src/b.ts', 'apps/api/src/a.ts', 'apps/web/dist/c.js', 'README.md', 'scripts\\d.mjs', '']),
    ['apps/api/src/a.ts', 'packages/accounting-contracts/src/b.ts']);
  assert.deepEqual(tepMaDoi(['scripts/moi-truong-dev.mjs', 'tools/x.mjs', 'apps/web/src/y.tsx']), [], 'test API không với tới ⇒ không có tệp để so');
  assert.deepEqual(tepMaDoi(['modules/mua-hang/domain/src/z.ts']), ['modules/mua-hang/domain/src/z.ts']);
  assert.ok(HOI_QUY_MAX_TEP >= 50);
});
test('lệnh hồi quy: vitest run theo tệp test (không còn related) hoặc cả bộ; JUnit trong .bizcity/junit theo tên lượt', () => {
  const r = lenhHoiQuy(['test/a.test.ts']);
  assert.equal(r.name, 'vitest-chon'); assert.equal(r.junit, '.bizcity/junit/vitest-chon.xml');
  assert.deepEqual(r.argv.slice(0, 7), ['npm', 'exec', '-w', '@ketoan/api', '--', 'vitest', 'run']);
  assert.ok(!r.argv.includes('related'));
  assert.ok(r.argv.includes('--outputFile.junit=../../.bizcity/junit/vitest-chon.xml')); assert.equal(r.argv.at(-1), 'test/a.test.ts');
  const hong = lenhHoiQuy(['test/b.test.ts'], 'vitest-hong');
  assert.equal(hong.junit, '.bizcity/junit/vitest-hong.xml'); assert.equal(hong.argv.at(-1), 'test/b.test.ts');
  const full = lenhHoiQuy(null);
  assert.equal(full.name, 'vitest-full'); assert.ok(full.argv.includes('run') && !full.argv.includes('related'));
});
test('tệp test hỏng đọc từ JUnit của vitest: failure / error theo classname, không trùng', () => {
  const xml = '<testsuites><testsuite name="test/a.test.ts">'
    + '<testcase classname="test/a.test.ts" name="đạt" time="1"></testcase>'
    + '<testcase classname="test/a.test.ts" name="hỏng" time="1"><failure message="x">bad</failure></testcase>'
    + '<testcase classname="test/a.test.ts" name="hỏng 2" time="1"><failure/></testcase></testsuite>'
    + '<testsuite name="test/b.test.ts"><testcase classname="test/b.test.ts" name="đạt" time="1"/>'
    + '<testcase classname="test/c.test.ts" name="lỗi nạp" time="0"><error message="Cannot find module"/></testcase>'
    + '<testcase classname="test/d.test.ts" name="bỏ qua" time="0"><skipped/></testcase></testsuite></testsuites>';
  assert.deepEqual(tepTestHong(xml), ['test/a.test.ts', 'test/c.test.ts']);
  assert.deepEqual(tepTestHong(''), []);
});
test('lượt nhánh: đạt hết ⇒ không cần lượt nền; 0 ca ⇒ không phải đạt; hỏng ⇒ so với nền; không đọc được ⇒ unknown', () => {
  assert.equal(ketLuanLuotNhanh({ status: 'PASS', exit_code: 0, counts: { total: 7, failed: 0 } }), 'pass');
  assert.equal(ketLuanLuotNhanh({ status: 'PASS', exit_code: 0, counts: { total: 0, failed: 0 } }), 'empty');
  assert.equal(ketLuanLuotNhanh({ status: 'UNKNOWN', exit_code: 0 }), 'empty', 'thoát 0 không có báo cáo ca ⇒ 0 ca');
  assert.equal(ketLuanLuotNhanh({ status: 'FAIL', exit_code: 1, counts: { total: 7, failed: 2 } }), 'fail');
  assert.equal(ketLuanLuotNhanh({ status: 'ERROR', exit_code: 1 }), 'unknown');
  assert.equal(ketLuanLuotNhanh(null), 'unknown');
});
test('kết quả gate: REGRESSION chặn và nêu ca MỚI; CLEAR đạt nhưng vẫn liệt kê hỏng sẵn; UNKNOWN / hỏng JSON chỉ báo', () => {
  const g = (status, extra = {}) => JSON.stringify({ status, base_commit: 'abcdef123456', baseline_reused: true, comparison: { new: [], existing: ['x › cũ'], fixed: [] }, reasons: [], ...extra });
  const reg = tomTatHoiQuy(g('REGRESSION', { comparison: { new: ['y › mới'], existing: ['x › cũ'], fixed: [] } }));
  assert.equal(reg.status, 'fail'); assert.deepEqual(reg.lines, ['MỚI hỏng   y › mới', 'hỏng sẵn   x › cũ']);
  const clear = tomTatHoiQuy(g('CLEAR'));
  assert.equal(clear.status, 'pass'); assert.match(clear.message, /hỏng sẵn 1/); assert.deepEqual(clear.lines, ['hỏng sẵn   x › cũ']);
  assert.equal(tomTatHoiQuy(g('UNKNOWN', { comparison: null, reasons: ['no merge-base'] })).status, 'warn');
  assert.equal(tomTatHoiQuy('không phải JSON').status, 'warn');
});
test('kết quả gate lẫn đầu ra của --setup (npm) trên stdout: đọc khối JSON cuối', () => {
  const json = JSON.stringify({ status: 'CLEAR', base_commit: 'abc', comparison: { new: [], existing: [], fixed: [] } }, null, 2);
  const out = `added 812 packages {\n> tsc -p tsconfig.json\n${json}\n`;
  assert.deepEqual(JSON.parse(jsonCuoi(out)).status, 'CLEAR');
  assert.equal(tomTatHoiQuy(out).status, 'pass');
  assert.equal(tomTatHoiQuy(out.replace(/\r?\n/g, '\r\n')).status, 'pass');
  assert.equal(jsonCuoi('{"a":1}'), '{"a":1}');
});

// [2026-12-17 12:57 PM Johnny Chu - Chu Hoàng Anh] UIU-07b — tóm tắt migrate meta ở hook: chỉ báo, không đọc được thì BỎ QUA (không phải đạt)
test('UIU-07b tomTatMigration: khớp ⇒ pass có số nhắc; lỗi ⇒ warn liệt kê; hỏng / lệnh lỗi ⇒ skip', () => {
  const check = (errors = [], warnings = []) => ({ kind: 'check', dir: 'db/migrations', files: 3, errors, warnings, irreversible: [], unreleased: [] });
  const ok = tomTatMigration('noise\n' + JSON.stringify({ ok: true, command: 'migrate meta', data: { results: [check([], ['w1']), check()] } }));
  assert.equal(ok.status, 'pass');
  assert.match(ok.message, /2 thư mục, 6 tệp — khớp \(1 nhắc/);
  const errs = Array.from({ length: 10 }, (_, i) => `0${100 + i}_x.sql: released in 0.1.0 but its content changed`);
  const bad = tomTatMigration(JSON.stringify({ ok: false, command: 'migrate meta', error: { code: 'UIU_MIGRATION_META_INVALID', message: '10 problem(s)', details: { results: [{ kind: 'write' }, check(errs)] } } }));
  assert.equal(bad.status, 'warn');
  assert.match(bad.message, /^10 chỗ lệch/);
  assert.equal(bad.lines.length, 9);
  assert.equal(bad.lines.at(-1), '… còn 2');
  assert.equal(tomTatMigration('không phải json').status, 'skip');
  const usage = tomTatMigration(JSON.stringify({ ok: false, error: { code: 'CLI_USAGE', message: 'no migration folder\nmore' } }));
  assert.deepEqual([usage.status, usage.message], ['skip', 'không đọc được kết quả migrate meta — no migration folder']);
  assert.ok(MIGRATION_DIRS.includes('db/migrations') && MIGRATION_DIRS.every((d) => /migrations$/.test(d)));
});

// [2026-12-18 09:05 PM Johnny Chu - Chu Hoàng Anh] SCG-5 — (open-silk PHASE-009 UIU-05c) Silk Completion Gate qua tool run: chỉ NOT_BUSINESS / COVERED là đạt; MISSING / INVALID / UNKNOWN chưa đạt; không đọc được là BỎ QUA
test('SCG-5 tomTatSilk: đạt / chưa đạt / BỎ QUA, kèm lỗi và nhắc của công cụ', () => {
  const env = (status, d = {}) => 'tiếng ồn\n' + JSON.stringify({ ok: true, command: 'tool run', data: { status, pin: { commit: 'd4570b763ced4e39' }, output: JSON.stringify(d) } });
  assert.deepEqual(tomTatSilk(env('NOT_BUSINESS')), { status: 'pass', message: 'NOT_BUSINESS @ d4570b76', lines: [] });
  assert.equal(tomTatSilk(env('COVERED', { warnings: ['REUSE_WITHOUT_EVIDENCE'] })).lines[0], 'REUSE_WITHOUT_EVIDENCE');
  for (const st of ['MISSING', 'INVALID', 'UNKNOWN']) assert.equal(tomTatSilk(env(st)).status, 'warn', st);
  const bad = tomTatSilk(env('INVALID', { problems: ['NO-OP phải kèm lý do'], unknowns: ['o/r:x.y'] }));
  assert.match(bad.message, /^INVALID @ d4570b76 — CHƯA ĐẠT/); assert.deepEqual(bad.lines, ['NO-OP phải kèm lý do', 'o/r:x.y']);
  const off = tomTatSilk(JSON.stringify({ ok: false, error: { code: 'UIU_TOOL_UNAVAILABLE', message: 'không có bản Platform\nchi tiết' } }));
  assert.equal(off.status, 'skip'); assert.match(off.message, /UIU_TOOL_UNAVAILABLE: không có bản Platform$/);
  assert.equal(tomTatSilk('không phải json').status, 'skip');
});
