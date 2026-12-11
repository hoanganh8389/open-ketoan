#!/usr/bin/env node
// [2026-12-08 06:55 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13 B4a (B4-PARITY §1): chạy cả bộ test API trên đường cũ và đường UAR, so từng ca.
/**
 * Hai lượt, cùng mã, mỗi lượt một CSDL test TẠO MỚI (tên phải chứa "_test_b4_"; bộ so xoá / tạo lại đúng hai CSDL đó, không chạm CSDL khác):
 *   cũ: apps/api/vitest.cu.config.ts    — setupTenant() dựng app bằng buildApp() (B6-3: vitest.config.ts nay mặc định UAR)
 *   UAR: apps/api/vitest.uar.config.ts  — setupTenant() dựng app bằng createKetoanServer() (test/helpers.ts › appForTest)
 * Cùng setup.ts (bất biến sổ sau mỗi tệp) ở cả hai lượt. So theo khoá `<tệp> › <tên đầy đủ của ca>`:
 *   hồi quy        = đạt ở đường cũ, không đạt (hỏng / thiếu) ở UAR  ⇒ thoát 1
 *   chỉ đạt ở UAR  = hỏng ở cũ, đạt ở UAR (ghi lại, không chặn)
 *   canh           = test/b4-duong-chay.test.ts phải đạt ở cả hai lượt, không thì lượt UAR không đi qua UAR ⇒ thoát 1
 *   chưa phủ       = tệp gọi buildApp(<tham số>) (vd modulesDir) — lượt UAR vẫn dựng đường cũ cho phần đó; buildApp() không tham số
 *                    chạy UAR qua plugin ketoan-test-uar của vitest.config.ts (B6-3, apps/api/test/app-uar.ts)
 *
 *   node scripts/b4-parity.mjs                         # cả bộ; DATABASE_URL (máy chủ test) mặc định postgres://ketoan:ketoan@localhost:5434/
 *   node scripts/b4-parity.mjs --files test/a.test.ts test/b.test.ts   # một phần (thử nhanh)
 *   node scripts/b4-parity.mjs --out <tệp.json>        # mặc định docs/phases/PHASE-045-UAR-05B-TACH-RUNTIME/evidence/b4a-parity.json
 *   node scripts/b4-parity.mjs --so-lai <cu.json> <uar.json>   # chỉ so lại hai báo cáo vitest JSON đã có (không chạy test)
 */
import { spawnSync, execSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const API = path.join(ROOT, 'apps', 'api');
const SENTINEL = 'test/b4-duong-chay.test.ts';
const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const filesArg = (() => { const i = argv.indexOf('--files'); if (i < 0) return []; const out = []; for (const a of argv.slice(i + 1)) { if (a.startsWith('--')) break; out.push(a); } return out; })();
const OUT = path.resolve(ROOT, opt('--out') ?? 'docs/phases/PHASE-045-UAR-05B-TACH-RUNTIME/evidence/b4a-parity.json');

const server = new URL(process.env.DATABASE_URL || 'postgres://ketoan:ketoan@localhost:5434/ketoan_test');
const dbUrl = (name) => { const u = new URL(server); u.pathname = `/${name}`; return u.toString(); };
const DBS = { cu: 'ketoan_test_b4_cu', uar: 'ketoan_test_b4_uar' };

async function freshDb(name) {
  if (!/_test_b4_/.test(name)) throw new Error(`từ chối xoá CSDL ${name}: chỉ CSDL có "_test_b4_"`);
  const { default: pg } = await import('pg');
  const admin = new pg.Client({ connectionString: dbUrl('postgres') });
  await admin.connect();
  try {
    await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await admin.query(`CREATE DATABASE "${name}"`);
  } finally { await admin.end(); }
}

function runVitest(which, db, tmp) {
  const json = path.join(tmp, `${which}.json`);
  const cfg = which === 'uar' ? 'vitest.uar.config.ts' : 'vitest.cu.config.ts'; // [2026-12-11 11:23 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-15 B6-3: đường cũ có tệp cấu hình riêng
  // [2026-12-09 01:40 AM Johnny Chu - Chu Hoàng Anh] S045-13 — mỗi lượt một DATA_DIR mới: nhật ký chạy của lõi (run-log, vd số đếm thư viện) ghi tệp theo mã đơn vị;
  //   CSDL mới cấp lại cùng mã đơn vị ⇒ dùng chung ./data thì lượt sau đọc cả dòng của lượt trước (lần chạy đầu: thu-vien-su-dung hồi quy giả).
  const dataDir = path.join(tmp, `${which}-data`); mkdirSync(dataDir, { recursive: true });
  const t0 = Date.now();
  const r = spawnSync('npx', ['vitest', 'run', '--config', cfg, '--reporter=json', `--outputFile=${json}`, '--reporter=dot', ...filesArg], {
    cwd: API, stdio: ['ignore', 'inherit', 'inherit'], shell: process.platform === 'win32', env: { ...process.env, DATABASE_URL: dbUrl(db), DATA_DIR: dataDir },
  });
  return { json, exit: r.status, ms: Date.now() - t0 };
}

/** Báo cáo JSON của vitest ⇒ Map<khoá, trạng thái> + lỗi cấp tệp. */
function parse(file) {
  const rep = JSON.parse(readFileSync(file, 'utf8'));
  const cases = new Map(); const fileErrors = [];
  for (const f of rep.testResults ?? []) {
    const rel = path.relative(API, f.name).split(path.sep).join('/');
    if (f.status === 'failed' && !(f.assertionResults ?? []).length) fileErrors.push({ file: rel, message: String(f.message ?? '').slice(0, 500) });
    // [2026-12-11 12:57 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13 B4d: tên ca có thể nêu đường chạy ("(đường cu)" / "(đường uar)", các test B4c / S045-4) — bỏ khỏi khoá so,
    //   không thì cùng một ca ở hai lượt thành hai khoá khác nhau và bị báo "hồi quy: missing" (B4a lần 3: 7 ca).
    for (const a of f.assertionResults ?? []) cases.set(`${rel} › ${String(a.fullName).replace(/ ?(đường (cu|uar))/g, '')}`, a.status);
  }
  const count = (s) => [...cases.values()].filter((v) => v === s).length;
  return { cases, fileErrors, total: cases.size, passed: count('passed'), failed: count('failed'), skipped: cases.size - count('passed') - count('failed') };
}

function uncovered() {
  const dir = path.join(API, 'test');
  return readdirSync(dir).filter((f) => f.endsWith('.test.ts')).filter((f) => /\bbuildApp\s*\(\s*[^)\s]/.test(readFileSync(path.join(dir, f), 'utf8'))).map((f) => `test/${f}`).sort();
}

const tmp = mkdtempSync(path.join(os.tmpdir(), 'b4-parity-'));
const started = new Date().toISOString();
let runs;
const soLai = argv.indexOf('--so-lai');
if (soLai >= 0) {
  runs = { cu: { json: path.resolve(argv[soLai + 1]), exit: null, ms: null }, uar: { json: path.resolve(argv[soLai + 2]), exit: null, ms: null } };
} else {
  runs = {};
  for (const which of ['cu', 'uar']) {
    console.log(`\n== B4a · lượt ${which} trên CSDL ${DBS[which]} (tạo mới)`);
    await freshDb(DBS[which]);
    runs[which] = runVitest(which, DBS[which], tmp);
  }
}
const cu = parse(runs.cu.json); const uar = parse(runs.uar.json);
const ok = (m, k) => m.cases.get(k) === 'passed';
const regressions = [...cu.cases.keys()].filter((k) => ok(cu, k) && !ok(uar, k)).map((k) => ({ case: k, uar: uar.cases.get(k) ?? 'missing' }));
const onlyUar = [...uar.cases.keys()].filter((k) => ok(uar, k) && cu.cases.has(k) && !ok(cu, k));
const sentinelKeys = [...uar.cases.keys()].filter((k) => k.startsWith(`${SENTINEL} ›`));
const sentinelOk = sentinelKeys.length > 0 && sentinelKeys.every((k) => ok(cu, k) && ok(uar, k));
const commit = (() => { try { return execSync('git rev-parse HEAD', { cwd: ROOT }).toString().trim(); } catch { return null; } })();
const dirty = (() => { try { return execSync('git status --porcelain -- apps modules packages scripts', { cwd: ROOT }).toString().trim().length > 0; } catch { return null; } })();
const summary = (r, m) => ({ total: m.total, passed: m.passed, failed: m.failed, skipped: m.skipped, file_errors: m.fileErrors, exit_code: r.exit, duration_ms: r.ms });
const report = {
  schema: 'phase-045-b4a-parity@1',
  commit, source_dirty: dirty, started, finished: new Date().toISOString(),
  scope: filesArg.length ? { files: filesArg } : 'full',
  runs: { cu: { config: 'apps/api/vitest.config.ts', db: DBS.cu, ...summary(runs.cu, cu) }, uar: { config: 'apps/api/vitest.uar.config.ts', db: DBS.uar, ...summary(runs.uar, uar) } },
  sentinel: { file: SENTINEL, ok: sentinelOk, cases: sentinelKeys.length },
  regressions, only_pass_on_uar: onlyUar,
  uncovered_files: { rule: 'tệp test gọi buildApp(<tham số>) — lượt UAR vẫn dựng đường cũ cho phần đó (buildApp() không tham số chạy UAR từ B6-3)', files: uncovered() },
  verdict: sentinelOk && regressions.length === 0 ? 'PASS' : 'FAIL',
};
writeFileSync(OUT, `${JSON.stringify(report, null, 1)}\n`);
console.log(`\n== B4a: ${report.verdict} — cũ ${cu.passed}/${cu.total} đạt, UAR ${uar.passed}/${uar.total} đạt; hồi quy ${regressions.length}; canh ${sentinelOk ? 'đạt' : 'KHÔNG ĐẠT'}; chưa phủ ${report.uncovered_files.files.length} tệp`);
for (const r of regressions.slice(0, 40)) console.log(`  hồi quy: ${r.case} (UAR: ${r.uar})`);
console.log(`Ghi ${path.relative(ROOT, OUT)}`);
process.exit(report.verdict === 'PASS' ? 0 : 1);
