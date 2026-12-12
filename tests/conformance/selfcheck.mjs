#!/usr/bin/env node
// [2026-11-02 12:10 AM Johnny Chu - Chu Hoàng Anh] PHASE-020 — --certify: một lệnh chứng nhận module / Kernel: ba cổng (tĩnh + CSDL + runtime) và tuân thủ VN theo rulepack chọn theo phiên bản + ngày hiệu lực; báo cáo bizcity_vn_conformance_report@1, JUnit, CERTIFICATE.md (VNCONF-003 W1a).
// [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
// [2026-10-29 11:31 PM Johnny Chu - Chu Hoàng Anh] PHASE-001 — lộ trình máy đọc bám Phase, ma trận mảng × Phase.
// [2026-10-30 01:11 PM Johnny Chu - Chu Hoàng Anh] CONG-BO — tuyên bố tối thượng, 7 nguyên tắc AP, ba lớp kiểm soát, ma trận tuân thủ, kiểm nâng cấp migration.
/**
 * Bộ kiểm chuẩn Bizcity Core — MỘT lệnh, HAI lane chạy song song, MỘT bảng điểm.
 *
 *   node tests/conformance/selfcheck.mjs                      kiểm cả repo (selfcheck; diagnostics nếu có CSDL)
 *   node tests/conformance/selfcheck.mjs --module modules/x   kiểm một module trước khi cài (CONF-MAN + CONF-STATIC)
 *   node tests/conformance/selfcheck.mjs --self-test          bộ kiểm tự kiểm trên fixtures (kiểm người kiểm)
 *
 * Không cần npm install. Chi tiết: tests/conformance/README.md.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createContext } from './lib/context.mjs';
import { ruleCoverage } from './lib/coverage.mjs';
import { openDb } from './lib/db.mjs';
import { discover, SUITE_DIR } from './lib/discover.mjs';
import { validate } from './lib/jsonschema.mjs';
import { renderConsole, renderEvidence, renderHtml, renderMarkdown } from './lib/render.mjs';
import { createRepo, moduleOf } from './lib/repo.mjs';
import { evaluateRoadmap, ROADMAP_FILE } from './lib/roadmap.mjs';
import { evaluateCompliance, COMPLIANCE_FILE } from './lib/compliance.mjs';
import { buildScoreboard } from './lib/scoreboard.mjs';
import { spawnSync } from 'node:child_process';
import { buildReport, evaluate, loadKit, PROFILE_DEFAULT, PROFILE_SCHEMA, renderCertificate, renderJUnit, REPORT_SCHEMA, today } from './lib/certify.mjs';
import { runVitest } from './lib/runtime.mjs';

// [2026-12-11 09:50 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-6: worker song song + baseline bánh cóc lấy từ khung lõi `@bizcity/testing/conformance` (open-silk #643, Q046-3); app giữ check,
//   baseline, ngữ cảnh (lib/ngu-canh-loi.mjs), phán, bảng điểm, certify. Nạp lười: chỉ làn diagnostics thì không cần gói dev (máy vận hành).
let loi = null;
async function napLoi() {
  if (loi) return loi;
  try {
    loi = await import('@bizcity/testing/conformance');
  } catch (e) {
    throw new Error(`Bộ kiểm cần khung của lõi (@bizcity/testing, devDependency) — chạy npm ci trước (Q046-3). ${e?.message ?? e}`);
  }
  return loi;
}
const NGU_CANH_LOI = new URL('./lib/ngu-canh-loi.mjs', import.meta.url).href;

const ROOT = path.resolve(SUITE_DIR, '../..');
const BASELINE = path.join(SUITE_DIR, 'baseline.json');
const LOCK = path.join(SUITE_DIR, 'locks/migrations.lock.json');
const HELP = `
Dùng: node tests/conformance/selfcheck.mjs [tuỳ chọn]

  --lane <all|selfcheck|diagnostics>   lane chạy (mặc định all; diagnostics tự bỏ qua nếu chưa chỉ CSDL)
  --only <mã,tiền tố>                  chỉ chạy check khớp, vd --only SC-KERNEL,DG-LEDGER-1
  --module <thư mục>                   kiểm một module (manifest + tĩnh), báo cáo vào <thư mục>/.bizcity/
  --psql "<lệnh psql>"                 CSDL cho diagnostics, vd "docker exec -i ketoan-db-1 psql -U ketoan -d ketoan"
  --jobs <n>                           số worker (mặc định = số lõi, tối đa 8)
  --out <thư mục>                      nơi ghi kết quả (mặc định tests/conformance/output)
  --strict                             nợ đã hết mà chưa dọn khỏi baseline cũng tính KHÔNG ĐẠT (CI dùng)
  --update-baseline                    ghi nợ hiện tại vào baseline.json (chỉ bớt; thêm phải có người duyệt)
  --update-lock                        khoá băm migration hiện có (khi phát hành)
  --self-test                          chạy bộ kiểm trên fixtures và so với kết quả mong đợi
  --list                               liệt kê check
  --verbose                            in mọi phát hiện
  --json                               in bảng điểm JSON ra stdout
  --certify                            CHỨNG NHẬN: chạy đủ hai lane + đánh giá tuân thủ VN theo rulepack (chọn theo hồ sơ, phiên bản, ngày hiệu lực);
                                       ghi vn-conformance-report.json, vn-junit.xml, CERTIFICATE.md. Với --module: kiểm module VÀ Core nó cài vào
  --profile <tệp.json>                 hồ sơ đơn vị giả lập (bizcity_vn_profile@1; mặc định packages/vn-rulepacks/profiles/default.json)
  --as-of <YYYY-MM-DD>                 ngày đánh giá / ngày giao dịch giả định (đè as_of của hồ sơ)
  --runtime                            thêm lane runtime: chạy đúng các tệp vitest mà ca rulepack dẫn (cần DATABASE_URL = CSDL test)
  --require-certified                  mã thoát 1 nếu chưa CERTIFIED (mặc định: COMPATIBLE cũng là 0)
`;

function parseArgs(argv) {
  const a = { lane: 'all', jobs: Math.min(8, os.availableParallelism?.() ?? os.cpus().length), out: path.join(SUITE_DIR, 'output') };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const v = () => argv[++i];
    if (k === '--lane') a.lane = v();
    else if (k === '--only') a.only = v().split(',').map((s) => s.trim()).filter(Boolean);
    else if (k === '--module') a.module = v();
    else if (k === '--psql') a.psql = v();
    else if (k === '--jobs') a.jobs = Number(v()) || 1;
    else if (k === '--out') a.out = path.resolve(v());
    else if (k === '--strict') a.strict = true;
    else if (k === '--update-baseline') a.updateBaseline = true;
    else if (k === '--update-lock') a.updateLock = true;
    else if (k === '--self-test') a.selfTest = true;
    else if (k === '--list') a.list = true;
    else if (k === '--verbose') a.verbose = true;
    else if (k === '--json') a.json = true;
    else if (k === '--certify') a.certify = true;
    else if (k === '--profile') a.profile = v();
    else if (k === '--as-of') a.asOf = v();
    else if (k === '--runtime') a.runtime = true;
    else if (k === '--require-certified') a.requireCertified = true;
    else if (k === '-h' || k === '--help') a.help = true;
    else { console.error(`Không hiểu tuỳ chọn: ${k}`); process.exit(2); }
  }
  return a;
}

/** Chạy một tập check trên một gốc. Selfcheck → worker pool; diagnostics → luồng chính (I/O CSDL). Hai lane chạy đồng thời. */
async function runChecks(checks, { root, core, mode, args, db }) {
  const self = checks.filter((c) => c.lane === 'selfcheck');
  const diag = checks.filter((c) => c.lane === 'diagnostics');

  // [2026-12-11 09:50 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-6: worker của lõi dựng ngữ cảnh app qua NGU_CANH_LOI (gốc Core đi trong args.core)
  const { runPool } = self.length ? await napLoi() : { runPool: async () => [] };
  const selfP = runPool(self.map((c) => ({ file: c.file, id: c.id, root, mode, args: { strict: !!args.strict, core }, contextModule: NGU_CANH_LOI })), { size: args.jobs })
    .then((rs) => rs.map((r, i) => ({ check: self[i], ...r })));

  const diagP = (async () => {
    if (!diag.length) return [];
    const ctx = createContext({ root, core, mode, args, db });
    return Promise.all(diag.map(async (check) => {
      // Không có CSDL: bỏ qua check cần CSDL; check 'planned' vẫn chạy để bảng điểm tính độ sẵn sàng.
      if (!db.available && check.enforce !== 'planned') return { check, ok: true, skip: db.reason, ms: 0 };
      const t = Date.now();
      try { return { check, ok: true, result: await check.run(ctx), ms: Date.now() - t }; }
      catch (e) { return { check, ok: false, error: String(e?.message ?? e), ms: Date.now() - t }; }
    }));
  })();

  const [a, b] = await Promise.all([selfP, diagP]);
  return [...a, ...b];
}

/** Gắn trạng thái cho từng check: pass / debt / warn / fail / error / planned / skip. */
function judge(raw, baseline, { useBaseline }) {
  return raw.map(({ check, ok, result, error, skip, ms }) => {
    const meta = { ...check }; delete meta.run;
    const r = { ...meta, file: path.relative(ROOT, check.file).split(path.sep).join('/'), ms, findings: [], examined: 0, notes: [] };
    if (skip) return { ...r, status: 'skip', skip };
    if (!ok) return { ...r, status: 'error', error };
    Object.assign(r, { examined: result.examined ?? 0, findings: result.findings ?? [], metrics: result.metrics, notes: result.notes ?? [], readiness: result.readiness, unitBy: result.unitBy, affected: result.affected });
    for (const f of r.findings) f.module = moduleOf(f.file);
    if (check.enforce === 'planned') return { ...r, status: 'planned' };
    const { fixed } = r.lane === 'selfcheck' && useBaseline ? loi.applyBaseline(r.id, r.findings, baseline) : { fixed: [] }; // [2026-12-11 09:50 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-6: baseline của lõi (đã nạp khi có check selfcheck)
    if (r.lane !== 'selfcheck' || !useBaseline) for (const f of r.findings) f.known = false;
    r.fixed = fixed;
    if (r.lane === 'diagnostics' && !r.examined && !r.findings.length) r.notes.push('CSDL không có dòng nào để xét — đạt rỗng, chưa chứng minh gì');
    if (!r.findings.length) return { ...r, status: 'pass' };
    if (check.enforce === 'info') return { ...r, status: 'warn' };
    if (r.findings.some((f) => !f.known)) return { ...r, status: 'fail' };
    return { ...r, status: 'debt' };
  });
}

function write(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof data === 'string' ? data : JSON.stringify(data, null, 2) + '\n');
}

function readJson(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } }

/**
 * Ghi output: latest/ (đè), runs/<runId>/ (giữ 20 lần), history.jsonl (xu hướng).
 * Lần chạy một phần (--only / --lane) chỉ ghi runs/<runId>-mot-phan/, không đụng latest/ và history để xu hướng còn so được.
 */
function persist(outDir, sb, results, partial) {
  const files = {
    'scoreboard.json': sb,
    'selfcheck.json': { contract: 'bizcity_check_result@1', runId: sb.runId, lane: 'selfcheck', results: results.filter((r) => r.lane === 'selfcheck') },
    'diagnostics.json': { contract: 'bizcity_check_result@1', runId: sb.runId, lane: 'diagnostics', results: results.filter((r) => r.lane === 'diagnostics') },
    'SCOREBOARD.md': renderMarkdown(sb),
    'scoreboard.html': renderHtml(sb),
    'evidence.txt': renderEvidence(sb),
  };
  for (const [name, data] of Object.entries(files)) {
    if (!partial) write(path.join(outDir, 'latest', name), data);
    write(path.join(outDir, 'runs', partial ? `${sb.runId}-mot-phan` : sb.runId, name), data);
  }
  if (partial) return path.join(outDir, 'runs', `${sb.runId}-mot-phan`);
  fs.appendFileSync(path.join(outDir, 'history.jsonl'), JSON.stringify({ runId: sb.runId, at: sb.at, mode: sb.mode, verdict: sb.verdict, scores: Object.fromEntries(Object.entries(sb.scores).map(([k, v]) => [k, v.score])), counts: sb.counts }) + '\n');
  const runs = fs.readdirSync(path.join(outDir, 'runs')).sort();
  for (const old of runs.slice(0, Math.max(0, runs.length - 20))) fs.rmSync(path.join(outDir, 'runs', old), { recursive: true, force: true });
  return path.join(outDir, 'latest');
}

/**
 * Báo cáo cổng cài đặt (CONFORMANCE §3): <module>/.bizcity/check-report.json gắn sourceHash.
 * Core (Phase 4) từ chối cài khi băm lệch — sửa một dòng code sau khi kiểm là phải kiểm lại.
 */
function writeModuleReport(root, sb, results) {
  const repo = createRepo(root, { exclude: [] });
  const h = createHash('sha256');
  for (const f of repo.files()) h.update(`${f}\0`).update(repo.hash(f)).update('\0');
  const manifest = repo.exists('bizcity.module.json') ? repo.json('bizcity.module.json') : {};
  write(path.join(root, '.bizcity', 'check-report.json'), {
    contract: 'bizcity_check_report@1',
    module: manifest.id ?? null,
    version: manifest.version ?? null,
    sourceHash: `sha256:${h.digest('hex')}`,
    core: { standard: sb.standard },
    result: sb.verdict,
    checks: results.map((r) => ({ id: r.id, conf: r.conf ?? [], result: r.status === 'planned' ? 'not-run' : ['pass', 'warn'].includes(r.status) ? 'pass' : 'fail', ...(r.findings.length ? { findings: r.findings.length } : {}) })),
    note: 'CONF-RUN, CONF-UPG (chạy trên Core thật) chưa có ở bộ kiểm tĩnh — Phase 4.',
    ranAt: sb.at,
  });
}

async function selfTest(all, args) {
  const fx = path.join(SUITE_DIR, 'fixtures');
  const expect = readJson(path.join(fx, 'expect.json'));
  const schema = readJson(path.join(SUITE_DIR, 'schema/check.schema.json'));
  let bad = 0;
  const say = (ok, msg) => { if (!ok) bad++; console.log(`  ${ok ? '✔' : '✘'} ${msg}`); };

  console.log('── Khuôn check (bizcity_check@1)');
  for (const c of all) {
    const { run, file, ...meta } = c;
    const errs = validate(schema, meta);
    say(!errs.length && typeof run === 'function', `${c.id}${errs.length ? ': ' + errs.map((e) => `${e.path} ${e.message}`).join('; ') : ''}`);
  }
  const ids = all.map((c) => c.id);
  say(new Set(ids).size === ids.length, 'mã check không trùng');

  console.log('── Bộ kiểm JSON Schema');
  for (const t of expect.jsonschema) {
    const n = validate(t.schema, t.data).length;
    say((n === 0) === t.valid, `${t.name}: ${n ? `${n} lỗi` : 'hợp lệ'} (mong ${t.valid ? 'hợp lệ' : 'lỗi'})`);
  }

  for (const target of expect.targets) {
    console.log(`── ${target.mode === 'module' ? 'Module' : 'Repo'} mẫu: ${target.root}`);
    const checks = all.filter((c) => c.lane === 'selfcheck' && target.checks[c.id]);
    const raw = await runChecks(checks, { root: path.join(fx, target.root), core: ROOT, mode: target.mode, args: { ...args, jobs: args.jobs }, db: { available: false } });
    for (const { check, ok, result, error } of raw) {
      const want = target.checks[check.id];
      const n = ok ? result.findings.length : -1;
      const keys = ok ? result.findings.map((f) => f.key ?? f.message) : [];
      const okCount = ok && (want.findings == null || n === want.findings) && (want.min == null || n >= want.min);
      const okKeys = !want.keys || want.keys.every((k) => keys.some((x) => String(x).includes(k)));
      say(okCount && okKeys, `${check.id}: ${ok ? `${n} phát hiện` : `lỗi ${error.split('\n')[0]}`} (mong ${want.findings ?? `≥${want.min}`}${want.keys ? `, có ${want.keys.join(', ')}` : ''})`);
      if (!(okCount && okKeys) && ok) for (const f of result.findings) console.log(`      ${f.file ?? ''}:${f.line ?? ''} ${f.message}`);
    }
  }
  console.log(`\nKẾT QUẢ TỰ KIỂM: ${bad ? `KHÔNG ĐẠT (${bad} sai)` : 'ĐẠT'}`);
  return bad ? 1 : 0;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) { console.log(HELP); return 0; }
  const started = Date.now();
  const all = await discover();

  if (args.list) {
    for (const c of all) console.log(`${c.id.padEnd(12)} ${c.lane.padEnd(11)} ${c.gate.padEnd(11)} ${c.enforce.padEnd(8)} ${c.title}`);
    return 0;
  }
  if (args.selfTest) return selfTest(all, args);

  if (args.updateLock) {
    const repo = createRepo(ROOT);
    const files = Object.fromEntries(repo.list('db/migrations').filter((f) => f.endsWith('.sql')).map((f) => [f, repo.hash(`db/migrations/${f}`)]));
    write(LOCK, { contract: 'bizcity_migration_lock@1', note: 'Băm (LF) các migration đã phát hành. Tệp trong đây không được sửa — R-DB-1. Cập nhật: --update-lock khi phát hành.', updatedAt: new Date().toISOString().slice(0, 10), files });
    console.log(`Đã khoá ${Object.keys(files).length} migration → ${path.relative(ROOT, LOCK)}`);
    return 0;
  }

  const mode = args.module ? 'module' : 'repo';
  const root = args.module ? path.resolve(args.module) : ROOT;
  let checks = all.filter((c) => (c.targets ?? ['repo']).includes(mode) || c.lane === 'diagnostics');
  if (mode === 'module') checks = checks.filter((c) => c.lane === 'selfcheck');
  if (args.lane !== 'all') checks = checks.filter((c) => c.lane === args.lane);
  if (args.only) checks = checks.filter((c) => args.only.some((o) => c.id === o || c.id.startsWith(o)));
  if (!checks.length) { console.error('Không có check nào khớp.'); return 2; }
  if (args.certify && (args.only || args.lane !== 'all')) { console.error('--certify cần chạy đủ mọi check (bỏ --only / --lane).'); return 2; }

  const db = checks.some((c) => c.lane === 'diagnostics') || args.certify
    ? await openDb({ psql: args.psql ?? process.env.BIZCITY_PSQL, url: process.env.DATABASE_URL, root: ROOT })
    : { available: false, reason: 'không chạy lane diagnostics' };

  const baseline = readJson(BASELINE);
  const raw = await runChecks(checks, { root, core: ROOT, mode, args, db });
  const results = judge(raw, baseline, { useBaseline: mode === 'repo' });

  if (args.updateBaseline) {
    if (args.only || args.lane !== 'all') { console.error('--update-baseline cần chạy đủ mọi check (bỏ --only / --lane).'); return 2; }
    const next = (await napLoi()).buildBaseline(results, baseline); // [2026-12-11 09:50 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-6
    const before = Object.values(baseline?.checks ?? {}).reduce((a, c) => a + c.debts.length, 0);
    const after = Object.values(next.checks).reduce((a, c) => a + c.debts.length, 0);
    write(BASELINE, next);
    console.log(`baseline: ${before} → ${after} mục nợ (${path.relative(ROOT, BASELINE)}). Thêm nợ mới phải có người duyệt nhóm Lõi.`);
    return 0;
  }

  const at = new Date();
  const runId = at.toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-');
  const outDir = mode === 'module' ? path.join(root, '.bizcity') : args.out;
  const previous = readJson(path.join(outDir, 'latest', 'scoreboard.json'));
  const coverage = mode === 'repo' && !args.only ? ruleCoverage(createRepo(ROOT), all) : null;
  const sb = buildScoreboard({
    results, coverage, standard: createRepo(ROOT).json('docs/standard/bizcity-standard.json'), previous,
    run: { runId, at: at.toISOString(), mode, target: path.relative(ROOT, root).split(path.sep).join('/') || '.', strict: !!args.strict, db: db.available ? db.label : null, durationMs: Date.now() - started },
  });
  // Lộ trình chỉ tính ở lần chạy đầy đủ trên repo: tín hiệu cần kết quả của mọi check.
  const roadmap = createRepo(ROOT).json(ROADMAP_FILE);
  if (mode === 'repo' && !args.only && roadmap) {
    try {
      sb.roadmap = evaluateRoadmap({ roadmap, results, standard: createRepo(ROOT).json('docs/standard/bizcity-standard.json'), coverage, repo: createRepo(ROOT) });
      const prevRm = previous?.roadmap?.overall;
      sb.scores.roadmap = { score: sb.roadmap.overall, grade: null, delta: prevRm == null ? null : sb.roadmap.overall - prevRm };
    } catch (e) {
      console.error(`Không tính được lộ trình: ${e.message}`);
    }
  }
  // Ma trận tuân thủ (bizcity_compliance@1 §2): cũng cần kết quả mọi check; tín hiệu DG-* là null khi bỏ qua lane diagnostics.
  const compliance = createRepo(ROOT).json(COMPLIANCE_FILE);
  if (mode === 'repo' && !args.only && compliance) {
    try {
      sb.compliance = evaluateCompliance({ matrix: compliance, results, standard: createRepo(ROOT).json('docs/standard/bizcity-standard.json'), coverage, repo: createRepo(ROOT) });
      const prevC = previous?.compliance?.score;
      sb.scores.compliance = { score: sb.compliance.score, grade: null, delta: prevC == null ? null : sb.compliance.score - prevC };
    } catch (e) {
      console.error(`Không tính được ma trận tuân thủ: ${e.message}`);
    }
  }

  const partial = !!args.only || args.lane !== 'all';
  const where = persist(outDir, sb, results, partial);
  if (mode === 'module' && !partial) writeModuleReport(root, sb, results);
  if (args.json) process.stdout.write(JSON.stringify(sb, null, 2) + '\n');
  else {
    console.log(renderConsole(sb, results, { verbose: args.verbose }));
    console.log(`Bảng điểm${partial ? ' (chạy một phần, không ghi latest/)' : ''}: ${path.relative(process.cwd(), path.join(where, 'SCOREBOARD.md'))} · ${path.relative(process.cwd(), path.join(where, 'scoreboard.html'))}`);
  }
  if (args.certify) {
    const code = await certify({ args, mode, root, all, results, sb, where, db, baseline });
    await db.close?.();
    return code;
  }
  await db.close?.();
  return sb.verdict === 'pass' ? 0 : 1;
}

/**
 * --certify: một lệnh, ba cổng + tuân thủ VN (PHASE-020, R-VNC-3/4/7/8).
 *   Cổng 1 (tương thích + bảo mật): lane selfcheck trên đích (module hoặc repo) — fail/error là KHÔNG ĐẠT.
 *   Cổng 2 (bất biến kế toán): lane diagnostics trên CSDL test (bỏ qua nếu chưa chỉ CSDL — chứng chỉ ghi rõ).
 *   Cổng 3 (chạy thật): --runtime chạy đúng các tệp vitest mà ca rulepack dẫn (R-VNC-7, qua cửa thật).
 *   Tuân thủ VN: chọn rulepack theo hồ sơ + phiên bản + ngày hiệu lực, đánh giá ca từ bằng chứng ba cổng, fail closed.
 * Với --module: module đi cổng 1; Core nó cài vào chạy thêm lane selfcheck + diagnostics để làm bằng chứng cho ca.
 * Tier: certified (ba cổng đạt, VN PASS) · compatible (cổng đạt, VN REVIEW_REQUIRED) · fail.
 */
async function certify({ args, mode, root, all, results, sb, where, db, baseline }) {
  const core = createRepo(ROOT);
  const say = (m) => console.log(`  ${m}`);
  console.log('\n── CHỨNG NHẬN (--certify)');

  // Hồ sơ đơn vị giả lập.
  const profileFile = args.profile ? path.resolve(args.profile) : path.join(ROOT, PROFILE_DEFAULT);
  const profile = readJson(profileFile);
  if (!profile) { console.error(`Không đọc được hồ sơ ${profileFile}`); return 2; }
  const pErr = validate(core.json(PROFILE_SCHEMA), profile);
  if (pErr.length) { console.error(`Hồ sơ ${path.relative(ROOT, profileFile)} sai khuôn bizcity_vn_profile@1: ${pErr.map((e) => `${e.path} ${e.message}`).join('; ')}`); return 2; }
  profile.as_of = args.asOf ?? profile.as_of ?? today();
  say(`hồ sơ: ${profile.name ?? path.relative(ROOT, profileFile)} · ${profile.accounting_regime} · năm tài chính từ ${profile.fiscal_year_start} · ${profile.entity_type} · as_of ${profile.as_of}`);

  // Bằng chứng từ Core: khi kiểm module, chạy thêm Core (repo) để ca có bằng chứng SC-* / DG-*.
  let coreResults = results;
  if (mode === 'module') {
    const coreChecks = all.filter((c) => (c.targets ?? ['repo']).includes('repo') || c.lane === 'diagnostics');
    const raw = await runChecks(coreChecks, { root: ROOT, core: ROOT, mode: 'repo', args, db });
    coreResults = judge(raw, baseline, { useBaseline: true });
    const bad = coreResults.filter((r) => ['fail', 'error'].includes(r.status));
    say(`Core (repo) làm nền: ${coreResults.length} check, ${bad.length ? bad.length + ' KHÔNG ĐẠT: ' + bad.map((r) => r.id).join(', ') : 'không check nào đỏ'}`);
  }
  const checks = new Map(coreResults.map((r) => [r.id, r.status]));
  for (const r of results) if (!checks.has(r.id)) checks.set(r.id, r.status);

  // Lane runtime: chỉ các tệp vitest mà ca dẫn.
  const kit = loadKit(core);
  const testFiles = kit.rulepacks.flatMap((p) => p._cases.flatMap((k) => (k.scenario?.verified_by ?? []).filter((v) => v.endsWith('.test.ts'))));
  let runtime = { ran: false, reason: 'không bật --runtime', tests: new Map() };
  if (args.runtime) {
    runtime = await runVitest(testFiles, { root: ROOT, log: say });
    say(runtime.ran ? `lane runtime: ${runtime.summary} (${runtime.ms} ms)` : `lane runtime bỏ qua: ${runtime.reason}`);
  }

  // Đánh giá tuân thủ VN. Lớp Cấu hình: chỉ bằng chứng build — kiểm DG-* của lớp này đọc cấu hình các đơn vị trong CSDL test,
  // không nói gì về mã (hồ sơ ở đây là giả lập). Trên bản cài, Kernel dùng chúng với hồ sơ thật (core.conformance.run).
  // [2026-11-02 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-020 — --certify: lớp Cấu hình chỉ tính bằng chứng build (buildOnlyLayers)
  const evaluation = evaluate({ kit, profile, evidence: { checks, tests: runtime.tests, runtime: runtime.ran }, buildOnlyLayers: ['configuration'] });
  const diag = coreResults.filter((r) => r.lane === 'diagnostics');
  const diagRan = diag.some((r) => !['skip', 'planned'].includes(r.status));
  const gates = [
    { name: '1. Tương thích + bảo mật', what: `lane selfcheck trên ${mode === 'module' ? 'module' : 'repo'} (CONF-MAN, CONF-STATIC, CONF-MIG, SC-SEC-*)`, ok: sb.verdict === 'pass', detail: `${sb.counts.pass} đạt · ${sb.counts.debt} nợ cũ · ${sb.counts.fail + sb.counts.error} đỏ` },
    { name: '2. Bất biến kế toán', what: 'lane diagnostics (DG-LEDGER-*, DG-EVENT-*, DG-DB-2, DG-SEC-1, DG-PLAN-5) trên CSDL test', ok: diagRan && !diag.some((r) => ['fail', 'error'].includes(r.status)), skipped: diagRan ? null : (db.reason ?? 'chưa chỉ CSDL'), detail: diagRan ? `${diag.filter((r) => r.status === 'pass').length} đạt · ${diag.filter((r) => r.status === 'warn').length} cảnh báo` : '' },
    { name: '3. Chạy thật (runtime)', what: 'vitest các tệp mà ca rulepack dẫn, qua cửa thật (R-VNC-7)', ok: runtime.ran && ![...runtime.tests.values()].some((s) => s !== 'pass'), skipped: runtime.ran ? null : runtime.reason, detail: runtime.ran ? runtime.summary : '' },
  ];
  const gatesOk = gates.every((g) => g.ok || g.skipped);
  const gitSha = (() => { const r = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }); return /^[0-9a-f]{40}/.test(r.stdout ?? '') ? r.stdout.trim() : '0'.repeat(40); })();
  const manifest = mode === 'module' && createRepo(root).exists('bizcity.module.json') ? createRepo(root).json('bizcity.module.json') : null;
  const target = mode === 'module' ? { kind: 'plugin', package: manifest?.id ?? path.basename(root), version: manifest?.version ?? '0.0.0' } : { kind: 'kernel', package: '@ketoan/kernel', version: core.json('packages/kernel/package.json')?.version ?? '0.0.0' };
  const exclusions = [];
  if (!diagRan) exclusions.push({ scope: 'lane diagnostics', reason: `bỏ qua — ${db.reason ?? 'chưa chỉ CSDL'}; ca kind diagnostics ra NOT_TESTED` });
  if (!runtime.ran) exclusions.push({ scope: 'lane runtime', reason: `bỏ qua — ${runtime.reason}; ca dẫn test vitest ra NOT_TESTED` });
  const report = buildReport({ kit, profile, evaluation, run: { runId: `${sb.runId}-cert`, at: sb.at, gitSha, db: db.available ? db.label : null }, target, exclusions });
  const rErr = validate(core.json(REPORT_SCHEMA), report);
  if (rErr.length) { console.error(`Báo cáo sinh ra sai khuôn bizcity_vn_conformance_report@1 (lỗi bộ kiểm): ${rErr.slice(0, 5).map((e) => `${e.path} ${e.message}`).join('; ')}`); return 2; }

  const tier = !gatesOk || report.result === 'FAIL' ? 'fail' : report.result === 'PASS' ? 'certified' : 'compatible';
  const cert = renderCertificate({ report, evaluation, tier, gates, profile });
  for (const [name, data] of [['vn-conformance-report.json', report], ['vn-junit.xml', renderJUnit(report, evaluation)], ['CERTIFICATE.md', cert]]) {
    write(path.join(where, name), data);
  }

  for (const g of gates) say(`${g.ok ? '✔' : g.skipped ? '·' : '✘'} ${g.name}: ${g.ok ? 'ĐẠT' : g.skipped ? 'bỏ qua — ' + g.skipped : 'KHÔNG ĐẠT'}${g.detail ? ' (' + g.detail + ')' : ''}`);
  const cnt = (s) => evaluation.cases.filter((c) => c.status === s).length;
  say(`tuân thủ VN: ${report.result} — ${cnt('PASS')} PASS · ${cnt('FAIL')} FAIL · ${cnt('ERROR')} ERROR · ${cnt('REVIEW_REQUIRED')} REVIEW_REQUIRED · ${cnt('NOT_TESTED')} NOT_TESTED · ${cnt('NOT_APPLICABLE')} N/A · ${report.reviewer_status}`);
  for (const r of evaluation.resolution.rows) if (r.blocked) say(`  ◔ ${r.pack.id}@${r.pack.version}: ${r.blocked}`);
  console.log(`\nKẾT LUẬN: ${tier === 'certified' ? '🟢 CERTIFIED — ' + report.label : tier === 'compatible' ? '🟡 COMPATIBLE — tương thích kỹ thuật; tuân thủ VN: ' + report.label : '🔴 FAIL — chưa được công nhận tương thích'}`);
  console.log(`Chứng chỉ: ${path.relative(process.cwd(), path.join(where, 'CERTIFICATE.md'))} · báo cáo: vn-conformance-report.json · JUnit: vn-junit.xml`);
  if (tier === 'fail') return 1;
  if (tier === 'compatible' && args.requireCertified) return 1;
  return 0;
}

main().then((code) => { process.exitCode = code; }, (e) => { console.error(e); process.exitCode = 2; });
