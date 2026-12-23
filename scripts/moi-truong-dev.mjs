#!/usr/bin/env node
// [2026-11-25 08:41 PM Johnny Chu - Chu Hoàng Anh] FLOW — STD-12 (chữ chốt ở dòng giữ chỗ STD-12, #661): môi trường dev một lệnh + chặn trước khi đẩy. Chủ chỉ đạo 2026-11-25:
//   "selfcheck máy contributor và agent tự động cài các công cụ hỗ trợ dev có env ổn để selfcheck". Không phụ thuộc gói ngoài (chạy được trước npm install).
/**
 * MÔI TRƯỜNG DEV — kiểm và dựng những gì contributor / trợ lý AI cần để selfcheck, test và các công cụ bản đồ lỗi chạy được.
 *
 *   node scripts/moi-truong-dev.mjs                 # chỉ KIỂM, in bảng ✔ / ✘ + cách sửa (không đổi gì)
 *   node scripts/moi-truong-dev.mjs --sua           # sửa những gì sửa tự động được: npm install, build gói, clone / kéo ../bizcity-platform,
 *                                                   #   docker compose up -d db, cài hook pre-push. Không bao giờ đụng CSDL `ketoan`, không xoá gì.
 *   node scripts/moi-truong-dev.mjs --nhanh         # kiểm nhanh (không mạng, không docker, không selfcheck) — hook SessionStart của agent
 *   node scripts/moi-truong-dev.mjs --truoc-khi-day # hook pre-push: nhan-viec kiem + selfcheck, CHỈ chặn kiểm đỏ MỚI so với origin/main
 *                                                   #   + chặn commit mới mang dòng attribution AI (R-NO-AI-ATTRIBUTION, NO-AI-TRAILER)
 *                                                   #   + Silk CHỈ NHẮC: PR chạm nghiệp vụ đã có quyết định Silk chưa (bizcity_silk_thread@1 §5c)
 *                                                   #   + Lean Code CHỈ BÁO: nợ mới / tăng ở tệp đổi (bizcity_code_quality@1 §5a) — in ra, không chặn
 *                                                   #   + OpenSilk Lint CHỈ BÁO: phát hiện mới ở tệp đổi (bizcity_lint@1, luật shadow) — in ra, không chặn
 *                                                   #   + hồi quy theo ca: chọn tệp test liên quan (scripts/chon-test-hoi-quy.mjs), chạy ở nhánh; có ca hỏng thì
 *                                                   #     so riêng các tệp hỏng với điểm rẽ (bizcity-evidence gate); ca MỚI hỏng ⇒ chặn (docs/ops/HOI-QUY-TRUOC-KHI-DAY.md)
 *   node scripts/moi-truong-dev.mjs --hoi-quy      # npm run kiem:hoi-quy — như trên nhưng CẢ bộ test API (lâu; chạy tay trước PR)
 *   node scripts/moi-truong-dev.mjs --hoi-quy --lien-quan  # chỉ test liên quan tệp mã đổi — đúng bước hồi quy của hook, chạy riêng
 *   node scripts/moi-truong-dev.mjs --lint          # OpenSilk Lint quét CẢ repo (npm run lint:opensilk); thoát 1 khi KHÔNG ĐẠT / BỊ CHẶN / CHƯA ĐO
 *   node scripts/moi-truong-dev.mjs --bo-dong-ai    # xoá dòng attribution AI khỏi các commit chưa đẩy của nhánh hiện tại
 *
 * So với origin/main: chạy selfcheck trên một worktree tạm của origin/main (đệm theo SHA ở .git/bizcity/), so tập dấu vân tay `fp` của các phát hiện
 * thuộc kiểm đỏ. Đỏ có sẵn trên main không chặn — chỉ phần nhánh này làm thêm. `git push --no-verify` vẫn bỏ qua được: người duyệt đòi khối bằng chứng (R-REV-17).
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { kiemSoNoUif } from './kiem-so-no-uif.mjs';
import { chonTestHoiQuy } from './chon-test-hoi-quy.mjs'; // [2026-12-21 11:48 AM Johnny Chu - Chu Hoàng Anh] HQ-NHANH — bộ chọn test thay vitest related

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WIN = process.platform === 'win32';
const PLATFORM_URL = 'https://github.com/hoanganh8389/bizcity-platform.git';

/* ── phần thuần (có test ở moi-truong-dev.test.mjs) ── */

/** "22.12.0" ≥ ">=22.12"? */
export function nodeOk(version, engines = '>=22.12') {
  const need = (/(\d+)\.(\d+)/.exec(engines) ?? [0, 22, 12]).slice(1).map(Number);
  const have = version.replace(/^v/, '').split('.').map(Number);
  return have[0] > need[0] || (have[0] === need[0] && have[1] >= need[1]);
}

// [2026-12-12 03:16 PM Johnny Chu - Chu Hoàng Anh] NODE-CI — CI chạy bản chính ở .nvmrc; máy dev khác bản chính thì kết quả test có thể khác CI
/** Cùng bản chính với .nvmrc? Không đọc được .nvmrc ⇒ không kết luận (đúng). */
export function cungBanCi(version, nvmrc) {
  const need = /^\s*v?(\d+)/.exec(nvmrc ?? '');
  return !need || version.replace(/^v/, '').split('.')[0] === need[1];
}

/** Dấu vân tay của phát hiện thuộc kiểm đỏ (status fail) trong selfcheck.json. */
export function redPrints(selfcheck) {
  const out = new Map();
  for (const r of selfcheck?.results ?? []) {
    if (r.status !== 'fail' && r.status !== 'error') continue;
    const fps = (r.findings ?? []).map((f) => f.fp ?? `${r.id}|${f.file ?? ''}|${f.key ?? f.message ?? ''}`);
    out.set(r.id, { title: r.title, fps: new Set(fps.length ? fps : [`${r.id}|(lỗi chạy check)`]), findings: r.findings ?? [] });
  }
  return out;
}

/** Dấu vân tay của MỌI phát hiện (mọi trạng thái, kể cả nợ cũ ở baseline) — để không tính lại những gì main đã có. */
const fpOf = (id, f) => f.fp ?? `${id}|${f.file ?? ''}|${f.key ?? f.message ?? ''}`;
export function allPrints(selfcheck) {
  const s = new Set();
  for (const r of selfcheck?.results ?? []) for (const f of r.findings ?? []) s.add(fpOf(r.id, f));
  return s;
}

/** Kiểm đỏ MỚI của nhánh so với main: phát hiện thuộc kiểm đỏ ở nhánh mà main chưa có (ở bất kỳ trạng thái nào), hoặc kiểm lỗi khi chạy. */
export function newReds(mainSc, headSc) {
  const known = allPrints(mainSc), mainRed = redPrints(mainSc);
  const out = [];
  for (const [id, h] of redPrints(headSc)) {
    const fresh = h.findings.filter((f) => !known.has(fpOf(id, f)));
    if (!h.findings.length && !mainRed.has(id)) out.push({ id, title: h.title, findings: [{ message: 'kiểm lỗi khi chạy' }] });
    else if (fresh.length) out.push({ id, title: h.title, findings: fresh });
  }
  return out;
}

/** Thư mục cài gói cũ hơn khoá gói? (node_modules/.package-lock.json do npm ghi sau mỗi lần cài) */
export function installStale(lockMtime, installedMtime) {
  return installedMtime == null || lockMtime > installedMtime + 1000;
}

// [2026-12-10 08:37 PM Johnny Chu - Chu Hoàng Anh] NO-AI-TRAILER — R-NO-AI-ATTRIBUTION (CLAUDE.md): dòng ghi công của trợ lý AI trong commit.
// Người thật làm đồng tác giả thì giữ được; Signed-off-by (DCO) không tính.
const AI_NAME = /\b(claude|anthropic|copilot|codex|cursor|chatgpt|openai|gpt-?\d|gemini|devin|aider|windsurf|codeium)\b/i;
/** Các dòng attribution AI trong thông điệp commit: `Co-Authored-By:` mang tên / email trợ lý AI, hoặc dòng "Generated with / by …" của agent. */
export function aiAttributionLines(message) {
  return String(message ?? '').split(/\r?\n/).map((l) => l.trim()).filter((l) =>
    (/^co-authored-by:/i.test(l) && AI_NAME.test(l))
    || /^(🤖\s*)?generated (with|by) .*(claude|ai\b|copilot|codex|cursor|chatgpt|gemini)/i.test(l));
}

/** Thông điệp commit bỏ các dòng attribution AI (giữ mọi dòng khác, kể cả Signed-off-by), không để dòng trống thừa ở cuối. */
export function stripAiAttribution(message) {
  const bad = new Set(aiAttributionLines(message));
  const kept = String(message ?? '').split(/\r?\n/).filter((l) => !bad.has(l.trim()));
  while (kept.length && kept[kept.length - 1].trim() === '') kept.pop();
  return `${kept.join('\n')}\n`;
}

/** Đầu ra `git log --format=%H%x1f%s%x1f%B%x1e` → các commit có dòng attribution AI: [{ sha, subject, lines }]. */
export function findAiCommits(logOutput) {
  return String(logOutput ?? '').split('\x1e').map((rec) => rec.replace(/^\s+/, '')).filter(Boolean).map((rec) => {
    const [sha = '', subject = '', body = ''] = rec.split('\x1f');
    return { sha: sha.trim(), subject: subject.trim(), lines: aiAttributionLines(body) };
  }).filter((c) => c.sha && c.lines.length > 0);
}

// [2026-12-10 10:33 PM Johnny Chu - Chu Hoàng Anh] PHASE-005 — LCQ-04 bước 2 (giữ chỗ #1330; chủ chốt 2026-12-10: chế độ CHỈ BÁO, chạy thử khoảng một tuần trước khi bàn chặn — RULE-QUALITY-GATE).
/** Tóm tắt kết quả `code-quality-check check --json` cho hook. Không bao giờ chặn: status 'pass' | 'warn' (có nợ mới / tăng) | 'skip' (chặn / chưa đo / đọc lỗi — không phải đạt). */
export function tomTatLeanCode(out) {
  let j;
  try { j = JSON.parse(String(out ?? '').slice(String(out ?? '').indexOf('{'))); } catch { return { status: 'skip', message: 'không đọc được kết quả code-quality-check', lines: [] }; }
  const d = j.delta ?? {};
  const counts = `mới ${d.new ?? 0} · tăng ${d.worsened ?? 0} · dời ${d.moved ?? 0} · trả ${d.retired ?? 0}`;
  const lines = (j.errors ?? []).slice(0, 10).map((e) => `${e.rule}: ${e.message}`);
  if ((j.errors ?? []).length > 10) lines.push(`… còn ${j.errors.length - 10}`);
  if (j.verdict === 'PASS') return { status: 'pass', message: `không có nợ mới ở tệp đổi (${counts})${d.retired ? ' — trả được nợ: chạy debt --shrink trên quét đủ' : ''}`, lines: [] };
  if (j.verdict === 'FAIL') return { status: 'warn', message: `${(d.new ?? 0) + (d.worsened ?? 0)} nợ mới / tăng ở tệp đổi (${counts}) — sửa cho gọn, không sửa sổ nợ`, lines };
  return { status: 'skip', message: `${j.verdict === 'BLOCKED' ? 'bị chặn' : 'chưa đo'} — ${lines[0] ?? 'không rõ lý do'}`, lines: lines.slice(1) };
}

// [2026-12-15 05:58 PM Johnny Chu - Chu Hoàng Anh] LINT-14 — OpenSilk Lint (bizcity_lint@1, bizcity-platform PHASE-010) tự chạy ở hook: CHỈ BÁO như Lean Code; luật đều shadow, đưa lên chặn cần fixture + bằng chứng PR + chữ chốt (RFC LINT §promotion).
/** Tóm tắt `lint.mjs check --json` cho hook. Không bao giờ chặn: status 'pass' | 'warn' (phát hiện mới / không đạt) | 'skip' (bị chặn / chưa đo / đọc lỗi — không phải đạt). */
export function tomTatLint(out) {
  let j;
  try { j = JSON.parse(String(out ?? '').slice(String(out ?? '').indexOf('{'))); } catch { return { status: 'skip', message: 'không đọc được kết quả lint.mjs', lines: [] }; }
  const diags = j.diagnostics ?? [];
  const lines = diags.slice(0, 10).map((d) => `${d.ruleId} ${d.file}${d.line ? `:${d.line}` : ''}  ${d.message}`);
  if (diags.length > 10) lines.push(`… còn ${diags.length - 10}`);
  const errs = (j.errors ?? []).map((e) => `${e.rule}: ${e.message}`);
  if (j.verdict === 'PASS' && !j.new) return { status: 'pass', message: 'không có phát hiện mới ở tệp đổi (semantic chưa chạy)', lines: [] };
  if (j.verdict === 'PASS' || j.verdict === 'FAIL') return { status: 'warn', message: `${j.new ?? diags.length} phát hiện mới ở tệp đổi — xem, sửa hoặc ghi lý do vào PR (luật shadow, không chặn)`, lines: [...errs.slice(0, 5), ...lines] };
  return { status: 'skip', message: `${j.verdict === 'BLOCKED' ? 'bị chặn' : 'chưa đo'} — ${errs[0] ?? 'không rõ lý do'}`, lines: errs.slice(1, 6) };
}

// [2026-12-11 12:13 AM Johnny Chu - Chu Hoàng Anh] NO-AI-TRAILER-SKIP — máy nào --bo-dong-ai không tự sửa được: BO_QUA_KIEM_DONG_AI=1 git push
// chỉ bỏ đúng kiểm dòng ghi công AI (vẫn in commit vi phạm thành cảnh báo), mọi kiểm khác vẫn chặn như cũ — khác git push --no-verify
export const AI_SKIP_ENV = 'BO_QUA_KIEM_DONG_AI';
/** Người đẩy có xin bỏ qua kiểm dòng ghi công AI không: chỉ đúng giá trị '1'. */
export function aiSkipRequested(env = process.env) {
  return String(env?.[AI_SKIP_ENV] ?? '').trim() === '1';
}

// [2026-12-16 09:59 PM Johnny Chu - Chu Hoàng Anh] UIU-06b — hồi quy theo từng ca ở hook (open-silk PHASE-009, chủ chốt 16/12): `bizcity-evidence gate` (@bizcity/testing ≥ 0.9.4) chạy CÙNG một lệnh
//   vitest ở điểm rẽ khỏi main (worktree tách, dùng lại lượt nền nếu đã có) và ở nhánh, so ca hỏng: MỚI ⇒ chặn; hỏng sẵn vẫn liệt kê, không chặn; UNKNOWN chỉ báo.
export const HOI_QUY_MAX_TEP = 100;
const MA_NGUON = /\.(ts|tsx|mts|cts|js|mjs|cjs)$/;
// [2026-12-16 10:59 PM Johnny Chu - Chu Hoàng Anh] UIU-06b — chỉ tệp test API với tới được (apps/api, packages, modules); scripts/ tools/ apps/web… không có ca nào ⇒ lượt nền 0 ca, gate UNKNOWN (gặp khi đẩy chính nhánh UIU-06b)
const TOI_DUOC = /^(apps\/api|packages|modules)\//;
// [2026-12-21 11:48 AM Johnny Chu - Chu Hoàng Anh] HQ-NHANH — tepMaDoi trả đường dẫn repo (đầu vào của bộ chọn); lenhHoiQuy nhận TỆP TEST (vitest run), không còn vitest related
/** Tệp mã nhánh đổi mà test API với tới (đường dẫn repo, dạng posix, đã sắp). */
export function tepMaDoi(names) {
  return [...new Set(names.map((n) => n.trim().replace(/\\/g, '/')).filter((n) => MA_NGUON.test(n) && TOI_DUOC.test(n) && !/(^|\/)(docs|node_modules|dist)\//.test(n)))].sort();
}
/** Lệnh vitest của bước hồi quy: `vitest run <tệp test…>` (tính từ apps/api), hoặc cả bộ (tests = null). JUnit ghi vào .bizcity/junit/ (gitignore). */
export function lenhHoiQuy(tests, name = tests ? 'vitest-chon' : 'vitest-full') {
  const junit = `.bizcity/junit/${name}.xml`;
  return { junit, name,
    argv: ['npm', 'exec', '-w', '@ketoan/api', '--', 'vitest', 'run', '--reporter=default', '--reporter=junit', `--outputFile.junit=../../${junit}`, ...(tests ?? [])] };
}
/** Tệp test có ca hỏng / lỗi trong báo cáo JUnit của vitest (classname = tệp, tính từ apps/api). */
export function tepTestHong(xml) {
  const out = new Set();
  for (const block of String(xml ?? '').split('<testcase').slice(1)) {
    const end = block.search(/<\/testcase>|^[^>]*\/>/);
    const body = end < 0 ? block : block.slice(0, end + 12);
    const cls = /classname="([^"]+)"/.exec(block)?.[1];
    if (cls && /<(failure|error)\b/.test(body)) out.add(cls.replace(/\\/g, '/'));
  }
  return [...out].sort();
}
/** Kết luận lượt nhánh (manifest bizcity_verification_run@1) ⇒ 'pass' (có ca, đạt hết) | 'empty' (0 ca) | 'fail' (có ca hỏng) | 'unknown'. */
export function ketLuanLuotNhanh(m) {
  if (!m) return 'unknown';
  const total = m.counts?.total ?? (m.exit_code === 0 ? 0 : null);
  if (total === 0) return 'empty';
  if (m.status === 'PASS' && total > 0 && !m.counts?.failed) return 'pass';
  if (m.status === 'FAIL') return 'fail';
  return 'unknown';
}
/** Gói workspace mà test API cần bản dựng (exports không có điều kiện 'development') — giống job test của CI. */
export const HOI_QUY_DUNG_GOI = 'npm run build -w @ketoan/contracts && npm run build -w @bizcity/mua-hang-domain';
/** Khối JSON cuối của stdout gate (từ dòng cuối chỉ có `{`) — @bizcity/testing 0.9.4 để đầu ra của --setup lẫn vào stdout. */
export function jsonCuoi(out) {
  const lines = String(out ?? '').split(/\r?\n/);
  const i = lines.map((l) => l.trim()).lastIndexOf('{');
  return i < 0 ? String(out ?? '') : lines.slice(i).join('\n');
}
/** Kết quả JSON của gate ⇒ { status: pass | fail | warn, message, lines }. Không đọc được ⇒ warn (không phải đạt). */
export function tomTatHoiQuy(json) {
  let r; try { r = JSON.parse(jsonCuoi(json)); } catch { return { status: 'warn', message: 'không đọc được kết quả gate (UNKNOWN)', lines: [] }; }
  const c = r.comparison ?? { new: [], existing: [], fixed: [] };
  const lines = [...c.new.map((x) => `MỚI hỏng   ${x}`), ...c.existing.map((x) => `hỏng sẵn   ${x}`), ...c.fixed.map((x) => `hết hỏng   ${x}`), ...(r.reasons ?? []).map((x) => `? ${x}`)];
  const nen = `nền ${r.baseline_reused ? 'dùng lại' : 'chạy mới'} @ ${String(r.base_commit ?? '?').slice(0, 8)}`;
  if (r.status === 'CLEAR') return { status: 'pass', message: `không có ca MỚI hỏng (${nen}; hỏng sẵn ${c.existing.length}, hết hỏng ${c.fixed.length})`, lines };
  if (r.status === 'REGRESSION') return { status: 'fail', message: `${c.new.length} ca MỚI hỏng do nhánh này (${nen})`, lines };
  return { status: 'warn', message: 'UNKNOWN — không so được (xem ?); cho đẩy nhưng CHƯA ĐẠT', lines };
}

// ── [2026-12-17 12:57 PM Johnny Chu - Chu Hoàng Anh] UIU-07b ──
// Siêu dữ liệu migration (open-silk 0.9.5 `bizcity migrate meta`): mỗi thư mục migration có migrations.meta.json — since, reversible, sha256 lúc phát hành.
// modules/nhan-su chưa có: cả thư mục đang thuộc dòng giữ chỗ PHASE-044 (khanhtd) — thêm khi dòng đó trả chỗ.
// CHỈ BÁO ở hook như Lean Code / Lint (chuyển sang chặn cần chữ chốt riêng). `npm run kiem:migration` chạy tay.
// [2026-12-19 10:57 AM kiennt] NT-KHO-018 — thêm modules/kiem-ke-ksnb/migrations (đóng góp)
export const MIGRATION_DIRS = ["db/migrations","db/control-migrations","modules/de-nghi-dieu-chuyen/migrations","modules/hoa-don-dien-tu/migrations","modules/kiem-ke-ksnb/migrations","modules/loyalty/migrations","modules/phieu-ban/migrations","modules/pos/migrations"];
/** Tóm tắt `bizcity migrate meta --json`. status 'pass' | 'warn' (có lỗi — không chặn) | 'skip' (không đọc được — không phải đạt). */
export function tomTatMigration(out) {
  const line = String(out ?? '').split(/\r?\n/).reverse().find((l) => l.trim().startsWith('{'));
  let j = null;
  try { j = line ? JSON.parse(line) : null; } catch { /* không đọc được ⇒ BỎ QUA */ }
  const results = (j?.ok ? j.data?.results : j?.error?.details?.results)?.filter((r) => r.kind === 'check');
  if (!results) return { status: 'skip', message: `không đọc được kết quả migrate meta${j?.error?.message ? ` — ${j.error.message.split('\n')[0]}` : ''}`, lines: [] };
  const errs = results.flatMap((r) => r.errors);
  const warns = results.reduce((n, r) => n + r.warnings.length, 0);
  const files = results.reduce((n, r) => n + r.files, 0);
  if (!errs.length) return { status: 'pass', message: `${results.length} thư mục, ${files} tệp — khớp (${warns} nhắc: tệp không đảo được chưa phát hành chưa có kế hoạch duyệt / sửa có lý do)`, lines: [] };
  return { status: 'warn', message: `${errs.length} chỗ lệch — thêm tệp mới: npm run kiem:migration -- --write --since <bản sắp phát hành>; tệp đã phát hành không sửa, thêm tệp mới`, lines: [...errs.slice(0, 8), ...(errs.length > 8 ? [`… còn ${errs.length - 8}`] : [])] };
}

/* ── chạy lệnh ── */
function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { cwd: opts.cwd ?? ROOT, encoding: 'utf8', shell: WIN && /^(npm|npx|docker)$/.test(cmd), timeout: opts.timeout ?? 600_000, stdio: opts.inherit ? 'inherit' : 'pipe' });
  return { ok: r.status === 0, out: `${r.stdout ?? ''}${r.stderr ?? ''}`.trim(), status: r.status };
}
const mtime = (p) => { try { return statSync(p).mtimeMs; } catch { return null; } };
function newest(dir) {
  let t = 0;
  if (!existsSync(dir)) return t;
  for (const f of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    t = Math.max(t, f.isDirectory() ? newest(p) : (mtime(p) ?? 0));
  }
  return t;
}
const platformDir = () => path.resolve(process.env.BIZCITY_PLATFORM_DIR ?? path.join(ROOT, '..', 'bizcity-platform'));

/** Lean Code ở hook: repo có bizcity.code-quality.json ⇒ chạy bộ so nợ của bizcity-platform trên tệp đổi so với `base`. Thiếu gì thì BỎ QUA (không phải đạt). */
function kiemLeanCode(base) {
  const policyPath = path.join(ROOT, 'bizcity.code-quality.json');
  if (!existsSync(policyPath)) return { status: 'skip', message: 'repo chưa có bizcity.code-quality.json', lines: [] };
  const tool = path.join(platformDir(), 'tools', 'code-quality-check.mjs');
  if (!existsSync(tool)) return { status: 'skip', message: `thiếu ${path.relative(ROOT, tool)} — node scripts/moi-truong-dev.mjs --sua`, lines: [] };
  let toolsDir = 'tools/lean-code';
  try { toolsDir = JSON.parse(readFileSync(policyPath, 'utf8')).tools_dir ?? toolsDir; } catch { /* chính sách hỏng: bộ so sẽ báo */ }
  if (!existsSync(path.join(ROOT, toolsDir, 'node_modules', 'eslint'))) return { status: 'skip', message: `chưa cài công cụ — npm ci --prefix ${toolsDir} (hoặc --sua)`, lines: [] };
  const r = run(process.execPath, [tool, 'check', '--repo', ROOT, '--changed', base, '--json'], { timeout: 180_000 });
  return tomTatLeanCode(r.out);
}

// [2026-12-15 05:58 PM Johnny Chu - Chu Hoàng Anh] LINT-14 — OpenSilk Lint ở hook: repo có bizcity.lint.json ⇒ quét tệp đổi so với `base`. Thiếu gì thì BỎ QUA (không phải đạt).
function kiemLint(base) {
  if (!existsSync(path.join(ROOT, 'bizcity.lint.json'))) return { status: 'skip', message: 'repo chưa có bizcity.lint.json', lines: [] };
  const tool = path.join(platformDir(), 'tools', 'lint.mjs');
  if (!existsSync(tool)) return { status: 'skip', message: `thiếu ${path.relative(ROOT, tool)} — node scripts/moi-truong-dev.mjs --sua`, lines: [] };
  const r = run(process.execPath, [tool, 'check', '--repo', ROOT, '--changed', base, '--json'], { timeout: 180_000 });
  return tomTatLint(r.out);
}

// [2026-12-14 07:45 PM Johnny Chu - Chu Hoàng Anh] MAT-12 — cổng Silk CHỈ NHẮC: thay đổi chạm nghiệp vụ đã có quyết định CREATE / EVOLVE / REUSE / NO-OP chưa.
// [2026-12-18 09:05 PM Johnny Chu - Chu Hoàng Anh] SCG-5 — (open-silk PHASE-009 UIU-05c) Silk Completion Gate qua `bizcity tool run silk.gate` (@bizcity/cli ≥ 0.9.6): công cụ ở commit Platform ĐÃ GHIM, không còn gọi bản ../bizcity-platform đặt cạnh.
//   Chủ chốt 18/12 (Q-SCG-2): CHỈ NHẮC. NOT_BUSINESS / COVERED ⇒ pass; MISSING / INVALID / UNKNOWN ⇒ warn CHƯA ĐẠT; không chạy được ⇒ skip (BỎ QUA, không phải đạt).
const SILK_DAT = new Set(['NOT_BUSINESS', 'COVERED']);
/** Tóm tắt `bizcity tool run silk.gate --json`. status 'pass' | 'warn' (chưa đạt — không chặn) | 'skip' (không đọc được — không phải đạt). */
export function tomTatSilk(out) {
  const line = String(out ?? '').split(/\r?\n/).reverse().find((l) => l.trim().startsWith('{'));
  let j = null;
  try { j = line ? JSON.parse(line) : null; } catch { /* không đọc được ⇒ BỎ QUA */ }
  if (!j?.ok || typeof j.data?.status !== 'string') return { status: 'skip', message: `không chạy được silk.gate${j?.error ? ` — ${j.error.code}: ${String(j.error.message).split('\n')[0]}` : ''}`, lines: [] };
  let d = {};
  try { d = JSON.parse(j.data.output); } catch { d = {}; }
  const lines = [...(d.problems ?? []), ...(d.unknowns ?? []), ...(d.warnings ?? [])];
  const at = `@ ${String(j.data.pin?.commit ?? '?').slice(0, 8)}`;
  if (SILK_DAT.has(j.data.status)) return { status: 'pass', message: `${j.data.status} ${at}`, lines };
  return { status: 'warn', message: `${j.data.status} ${at} — CHƯA ĐẠT. Ghi "Silk: CREATE|EVOLVE|REUSE <id>" hoặc "Silk: NO-OP — <lý do>" trong commit hoặc mô tả PR`, lines };
}
function kiemSilk(base) {
  const bin = path.join(ROOT, 'node_modules', '@bizcity', 'cli', 'bin', 'bizcity.mjs');
  if (!existsSync(bin)) return { status: 'skip', message: 'chưa cài @bizcity/cli — npm ci', lines: [] };
  const r = run(process.execPath, [bin, 'tool', 'run', 'silk.gate', '--base', base, '--json'], { timeout: 180_000 });
  return tomTatSilk(r.out);
}

// [2026-12-16 10:05 PM Johnny Chu - Chu Hoàng Anh] UIU-06b — dựng gói test như CI (nhánh + nền); chạy gate; thiếu @bizcity/testing / không có tệp mã đổi / quá nhiều tệp ⇒ BỎ QUA (không phải đạt).
function kiemMigration() {
  const bin = path.join(ROOT, 'node_modules', '@bizcity', 'cli', 'bin', 'bizcity.mjs');
  if (!existsSync(bin)) return { status: 'skip', message: 'chưa cài @bizcity/cli — npm ci', lines: [] };
  const r = run(process.execPath, [bin, 'migrate', 'meta', '--dir', MIGRATION_DIRS.join(','), '--json'], { timeout: 120_000 });
  return tomTatMigration(r.out);
}

// [2026-12-21 11:48 AM Johnny Chu - Chu Hoàng Anh] HQ-NHANH — chọn test bằng scripts/chon-test-hoi-quy.mjs; chạy nhánh trước, chỉ so với lượt nền khi nhánh có ca hỏng
//   (nhánh không hỏng ca nào thì không thể có ca MỚI hỏng). Chữ chốt: docs/ops/HOI-QUY-TRUOC-KHI-DAY.md §3.
function kiemHoiQuy(base, full = false) {
  const ev = path.join(ROOT, 'node_modules', '@bizcity', 'testing', 'bin', 'bizcity-evidence.mjs');
  if (!existsSync(ev)) return { status: 'skip', message: 'chưa có @bizcity/testing ≥ 0.9.4 (npm ci)', lines: [] };
  let chon = null;
  if (!full) {
    const mb = run('git', ['merge-base', 'HEAD', base]);
    const doi = tepMaDoi(mb.ok ? run('git', ['diff', '--name-only', '--diff-filter=d', mb.out]).out.split('\n') : []);
    if (!doi.length) return { status: 'skip', message: `nhánh không đổi tệp mã mà test API với tới (apps/api, packages, modules) so với ${base} — không có ca nào để so`, lines: [] };
    if (doi.length > HOI_QUY_MAX_TEP) return { status: 'skip', message: `${doi.length} tệp mã đổi (> ${HOI_QUY_MAX_TEP}) — chạy tay: npm run kiem:hoi-quy`, lines: [] };
    chon = chonTestHoiQuy(ROOT, doi);
    if (!chon.tests.length) return { status: 'skip', message: 'không có tệp test nào liên quan tệp mã đổi — 0 ca để so', lines: dongRong(chon) };
  }
  const ghiChu = chon ? [`chạy ${chon.tests.length}/${chon.tong} tệp test liên quan${chon.motPhan ? ' (MỘT PHẦN — chạy đủ trước PR: npm run kiem:hoi-quy)' : ''}`, ...dongRong(chon)] : [];
  const dung = spawnSync(HOI_QUY_DUNG_GOI, { cwd: ROOT, shell: true, encoding: 'utf8', timeout: 600_000, stdio: ['ignore', 'pipe', 'pipe'] });
  if (dung.status !== 0) return { status: 'warn', message: `dựng gói test lỗi (${HOI_QUY_DUNG_GOI}) — UNKNOWN, CHƯA ĐẠT`, lines: `${dung.stdout ?? ''}${dung.stderr ?? ''}`.trim().split('\n').slice(-5) };
  const cmd = lenhHoiQuy(chon ? chon.tests : null);
  console.log(`   hồi quy: chạy ${chon ? `${chon.tests.length} tệp test` : 'cả bộ test API'} ở nhánh…`);
  const r1 = spawnSync(process.execPath, [ev, 'run', '--name', cmd.name, '--report-file', cmd.junit, '--', ...cmd.argv],
    { cwd: ROOT, encoding: 'utf8', timeout: full ? undefined : 1_800_000, stdio: ['ignore', 'pipe', 'pipe'] });
  const id = [...String(r1.stderr ?? '').matchAll(/bằng chứng: (\d{8}T\S+)/g)].at(-1)?.[1];
  const kl = ketLuanLuotNhanh(id ? docManifest(id) : null);
  if (kl === 'pass') return { status: 'pass', message: `${soCa(id)} ca đạt ở nhánh — không có ca hỏng, không cần lượt nền (lượt ${id})`, lines: ghiChu };
  if (kl === 'empty') return { status: 'skip', message: 'không có test nào liên quan tệp mã đổi — 0 ca để so', lines: ghiChu };
  // Có ca hỏng (hoặc không đọc được lượt nhánh) ⇒ so với điểm rẽ, chỉ trên tệp test hỏng nếu đọc được JUnit.
  let hong = [];
  try { hong = kl === 'fail' ? tepTestHong(readFileSync(path.join(ROOT, cmd.junit), 'utf8')) : []; } catch { hong = []; } // nuot-loi: thiếu JUnit ⇒ so trên mọi tệp đã chạy
  const cmp = hong.length ? lenhHoiQuy(hong, 'vitest-hong') : cmd;
  console.log(`   hồi quy: nhánh có ca hỏng${hong.length ? ` ở ${hong.length} tệp` : ''} — so với lượt nền ở điểm rẽ khỏi ${base}…`);
  const setup = `npm ci --prefer-offline --no-audit --no-fund && ${HOI_QUY_DUNG_GOI}`;
  const r = spawnSync(process.execPath, [ev, 'gate', '--base', base, '--name', cmp.name, '--report-file', cmp.junit, '--setup', setup, '--json', '--', ...cmp.argv],
    { cwd: ROOT, encoding: 'utf8', timeout: full ? undefined : 1_800_000, stdio: ['ignore', 'pipe', 'inherit'] });
  const hq = tomTatHoiQuy(r.stdout ?? '');
  if (hq.status !== 'fail' && khongCoCa(r.stdout)) return { status: 'skip', message: 'không có test nào liên quan tệp mã đổi — 0 ca để so', lines: ghiChu };
  const chapChon = hq.status === 'pass' && hong.length && !hq.lines.some((l) => /^(MỚI hỏng|hỏng sẵn)/.test(l));
  return { ...hq, lines: [...ghiChu, ...(chapChon ? [`hỏng ở lượt đầu (${hong.join(', ')}), đạt khi chạy lại — có thể chập chờn`] : []), ...hq.lines] };
}
const dongRong = (chon) => chon.rong.map((x) => `rộng: ${x.file} — ${x.why}; phần chọn được không phủ hết, chạy đủ trước PR`);
function docManifest(id) {
  try { return JSON.parse(readFileSync(path.join(ROOT, '.bizcity', 'evidence', 'runs', id, 'manifest.json'), 'utf8')); } catch { return null; } // nuot-loi: thiếu manifest ⇒ không kết luận
}
// [2026-12-16 10:59 PM Johnny Chu - Chu Hoàng Anh] UIU-06b — lượt nền 0 ca (gate báo UNKNOWN) cũng là "không có gì để so", không phải đạt
/** Lượt mới hoặc lượt nền (sổ .bizcity/evidence) có 0 ca ⇒ không có gì để so. Không đọc được ⇒ false (giữ kết luận của gate). */
function khongCoCa(json) {
  let g; try { g = JSON.parse(jsonCuoi(json)); } catch { return false; } // nuot-loi: không đọc được ⇒ giữ kết luận của gate
  const nen = (g.reasons ?? []).join(' ').match(/baseline run (\S+) is UNKNOWN/)?.[1];
  return [g.candidate, nen].filter(Boolean).some((id) => soCa(id) === 0);
}
/** Số ca của một lượt; lệnh thoát 0 mà không có báo cáo ca ⇒ 0; không đọc được ⇒ null. */
function soCa(id) {
  const m = docManifest(id);
  return m ? m.counts?.total ?? (m.exit_code === 0 ? 0 : null) : null;
}
const inHoiQuy = (hq) => {
  console.log(`${{ pass: '✔', fail: '✘', warn: '!', skip: '·' }[hq.status]} hồi quy theo ca (vitest, bizcity-evidence): ${hq.status === 'skip' ? 'BỎ QUA (không phải đạt) — ' : ''}${hq.message}`);
  for (const l of hq.lines.slice(0, 20)) console.log(`      ${l.length > 150 ? `${l.slice(0, 149)}…` : l}`);
  if (hq.lines.length > 20) console.log(`      … còn ${hq.lines.length - 20}`);
};

/* ── các mục kiểm ── */
const PKGS = [
  { name: '@ketoan/contracts', dir: 'packages/accounting-contracts' },
  { name: '@bizcity/mua-hang-domain', dir: 'modules/mua-hang/domain' },
];

function checks({ quick }) {
  const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const list = [];
  const add = (id, title, ok, fix, sua, level = 'chặn') => list.push({ id, title, ok, fix, sua, level });

  add('E1', `Node ${pkg.engines?.node ?? '>=22.12'} (đang ${process.version})`, nodeOk(process.version, pkg.engines?.node), 'cài Node 22 LTS mới nhất (nodejs.org hoặc nvm / fnm), mở lại terminal', null);
  // [2026-12-12 03:16 PM Johnny Chu - Chu Hoàng Anh] NODE-CI — chỉ cảnh báo: Node mới hơn vẫn dùng được, nhưng CI không kiểm trên bản đó
  const nvmrcFile = path.join(ROOT, '.nvmrc');
  const nvmrc = existsSync(nvmrcFile) ? readFileSync(nvmrcFile, 'utf8').trim() : '';
  add('E1b', `Node cùng bản chính với CI (${nvmrc || '?'}, đang ${process.version})`, cungBanCi(process.version, nvmrc), 'dùng Node theo .nvmrc (nvm use / fnm use); đỏ hay chết worker chỉ thấy ở máy này thì thử lại trên đúng bản đó', null, 'cảnh báo');

  const git = run('git', ['config', 'user.name']);
  add('E2', 'git có user.name và remote origin', git.ok && git.out.length > 0 && run('git', ['remote', 'get-url', 'origin']).ok, 'git config user.name "<tên>" ; git remote add origin <url repo>', null);

  const lock = mtime(path.join(ROOT, 'package-lock.json'));
  const inst = mtime(path.join(ROOT, 'node_modules', '.package-lock.json'));
  add('E3', 'Gói đã cài và khớp package-lock.json', !installStale(lock ?? 0, inst), 'npm install', () => run('npm', ['install'], { inherit: true }));

  for (const p of PKGS) {
    const dist = path.join(ROOT, p.dir, 'dist');
    const stale = !existsSync(dist) || newest(path.join(ROOT, p.dir, 'src')) > newest(dist);
    add(`E4:${p.name}`, `${p.name} đã build và mới hơn mã nguồn (typecheck không báo lỗi giả)`, !stale, `npm run build -w ${p.name}`, () => run('npm', ['run', 'build', '-w', p.name], { inherit: true }));
  }

  const pd = platformDir();
  const hasTools = existsSync(path.join(pd, 'tools', 'failure-check.mjs')) && existsSync(path.join(pd, 'tools', 'loi.mjs'));
  add('E5', `bizcity-platform ở ${path.relative(ROOT, pd) || pd} (failure-check, loi — AGENTS.md "Màn có ghi dữ liệu")`, hasTools,
    `git clone ${PLATFORM_URL} ${pd}`, () => (existsSync(pd) ? run('git', ['-C', pd, 'pull', '--ff-only'], { inherit: true }) : run('git', ['clone', PLATFORM_URL, pd], { inherit: true })));
  if (hasTools && !quick) {
    run('git', ['-C', pd, 'fetch', '-q', 'origin'], { timeout: 30_000 });
    const behind = run('git', ['-C', pd, 'rev-list', '--count', 'HEAD..origin/main']);
    const n = Number(behind.out) || 0;
    add('E5b', `bizcity-platform mới nhất (đang sau origin/main ${n} commit)`, n === 0, `git -C ${pd} pull --ff-only`, () => run('git', ['-C', pd, 'pull', '--ff-only'], { inherit: true }), 'cảnh báo');
  }

  // .env cho docker compose (giống scripts/cai-nhanh.sh): chưa có → chép .env.example + bí mật ngẫu nhiên; đã có → KHÔNG ghi đè, chỉ thêm biến còn trống.
  const envPath = path.join(ROOT, '.env');
  const envText = existsSync(envPath) ? readFileSync(envPath, 'utf8') : null;
  const has = (k) => new RegExp(`^${k}=.+`, 'm').test(envText ?? '');
  add('E8', '.env có JWT_SECRET và DB_APP_PASSWORD (docker compose cần) — tệp chỉ ở máy, git bỏ qua', envText != null && has('JWT_SECRET') && has('DB_APP_PASSWORD'),
    'bash scripts/cai-nhanh.sh, hoặc --sua (sinh bí mật ngẫu nhiên, không ghi đè .env đã có)', () => {
      const rnd = (n) => randomBytes(64).toString('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, n);
      let t = envText ?? readFileSync(path.join(ROOT, '.env.example'), 'utf8');
      const set = (k, v) => { t = new RegExp(`^${k}=.*$`, 'm').test(t) ? t.replace(new RegExp(`^${k}=.*$`, 'm'), `${k}=${v}`) : `${t.replace(/\n?$/, '\n')}${k}=${v}\n`; };
      if (envText == null) set('JWT_SECRET', rnd(48));
      if (!has('DB_APP_PASSWORD')) set('DB_APP_PASSWORD', rnd(32));
      writeFileSync(envPath, t);
      console.log(`   ${envText == null ? 'tạo .env từ .env.example, sinh JWT_SECRET + DB_APP_PASSWORD' : 'thêm DB_APP_PASSWORD'} (giá trị không in ra)`);
    });

  if (!quick) {
    const d = run('docker', ['compose', 'ps', '--status', 'running', '--services'], { timeout: 20_000 });
    // An toàn dữ liệu: compose của repo đặt tên dự án cố định ("name: ketoan"), nên mọi bản sao / worktree dùng CHUNG container db và volume dữ liệu.
    // `up` trên container đã có có thể TẠO LẠI nó bằng cấu hình của bản sao này → chỉ `up` khi chưa có container nào; đã có thì chỉ `start`.
    const existing = run('docker', ['compose', 'ps', '-a', '-q', 'db'], { timeout: 20_000 }).out.split(/\s+/).filter(Boolean)[0];
    add('E6', 'PostgreSQL (dịch vụ db của docker compose) đang chạy — cần cho npm test, không cần cho selfcheck', d.ok && /\bdb\b/.test(d.out),
      existing ? `docker start ${existing.slice(0, 12)} (container đã có — không tạo lại; test tự dùng CSDL ketoan_test, không bao giờ ketoan)` : 'docker compose up -d db (test tự dùng CSDL ketoan_test, không bao giờ ketoan)',
      () => (existing ? run('docker', ['start', existing], { inherit: true }) : run('docker', ['compose', 'up', '-d', 'db'], { inherit: true })), 'cảnh báo');
  }

  // [2026-12-10 10:33 PM Johnny Chu - Chu Hoàng Anh] PHASE-005 — LCQ-04 bước 2: công cụ Lean Code (chỉ dev, ngoài workspace — bizcity-platform ADR-0002) cho dòng chỉ báo ở hook trước khi đẩy
  const lcqPolicy = path.join(ROOT, 'bizcity.code-quality.json');
  if (existsSync(lcqPolicy)) {
    let lcqDir = 'tools/lean-code';
    try { lcqDir = JSON.parse(readFileSync(lcqPolicy, 'utf8')).tools_dir ?? lcqDir; } catch { /* để bộ so báo */ }
    const lcqLock = mtime(path.join(ROOT, lcqDir, 'package-lock.json'));
    const lcqInst = mtime(path.join(ROOT, lcqDir, 'node_modules', '.package-lock.json'));
    add('E9', `Công cụ Lean Code ở ${lcqDir} đã cài và khớp lockfile (hook trước khi đẩy in nợ mới — chỉ báo)`, !installStale(lcqLock ?? 0, lcqInst),
      `npm ci --prefix ${lcqDir}`, () => run('npm', ['ci', '--prefix', lcqDir, '--no-audit', '--no-fund'], { inherit: true }), 'cảnh báo');
  }

  const hooks = run('git', ['config', '--get', 'core.hooksPath']);
  add('E7', 'Hook pre-push của repo đã bật (chặn kiểm đỏ mới trước khi đẩy)', hooks.out === '.githooks', 'git config core.hooksPath .githooks', () => run('git', ['config', 'core.hooksPath', '.githooks']));
  return list;
}

/* ── selfcheck so với main ── */
// [2026-12-07 12:50 AM Nguyễn Văn Thủy] FLOW — SO-CHUAN: dựng lại dist của @ketoan/contracts (packages/accounting-contracts) từ nguồn của chính bản sắp kiểm.
//   SC-ERR-1 / SC-ERR-2 / SC-FIND-1 đọc danh mục qua dist (lib/core-data.mjs); dist không nằm trong git nên đổi nhánh / worktree tạm thì dist là của nhánh khác
//   hoặc không có ⇒ đỏ giả (dist cũ) hay xanh giả (không có dist). Dựng bằng tsc của repo chính (đã cài); lỗi kiểu vẫn ra tệp (tsc mặc định không noEmitOnError) (đóng góp)
function dungHopDong(cwd) {
  const tsc = path.join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
  const proj = path.join(cwd, 'packages', 'accounting-contracts', 'tsconfig.json');
  if (!existsSync(tsc) || !existsSync(proj)) return;
  const r = run(process.execPath, [tsc, '-p', proj], { cwd, timeout: 300_000 });
  if (!r.ok && !existsSync(path.join(cwd, 'packages', 'accounting-contracts', 'dist', 'index.js'))) console.log(`   ! không dựng được packages/accounting-contracts/dist ở ${cwd} — kiểm dữ liệu lõi có thể sai:\n${r.out.split('\n').slice(0, 5).join('\n')}`);
}
function selfcheckJson(cwd, outDir) {
  rmSync(outDir, { recursive: true, force: true });
  dungHopDong(cwd); // SO-CHUAN
  // [2026-12-02 11:30 PM Nguyễn Văn Thủy] FLOW — HOOK-NEN: worktree tạm đọc gói lõi đã cài ở repo chính (xem tests/conformance/lib/core-data.mjs) (đóng góp)
  process.env.BIZCITY_CORE_NODE_MODULES = path.join(ROOT, 'node_modules');
  run(process.execPath, ['tests/conformance/selfcheck.mjs', '--out', outDir], { cwd, timeout: 300_000 });
  try { return JSON.parse(readFileSync(path.join(outDir, 'latest', 'selfcheck.json'), 'utf8')); } catch { return null; }
}
// [2026-11-25 10:12 PM Nguyễn Văn Thủy] FLOW — DAY-DEV: so đỏ mới với nhánh gốc của lần đẩy (main, hoặc dev khi chỉ đẩy vào dev) (đóng góp)
function mainSelfcheck(base = 'main') {
  run('git', ['fetch', '-q', 'origin', base], { timeout: 60_000 });
  const sha = run('git', ['rev-parse', `origin/${base}`]).out;
  const cacheDir = path.join(run('git', ['rev-parse', '--git-common-dir']).out || '.git', 'bizcity');
  // HOOK-NEN: đổi tên đệm (v2) — kết quả đệm cũ tính sai kiểm dữ liệu lõi trên worktree thiếu node_modules
  // SO-CHUAN: v3 — v2 tính trên dist của nhánh khác / không có dist (đóng góp)
  const cache = path.resolve(ROOT, cacheDir, `selfcheck-main-v3-${sha.slice(0, 12)}.json`);
  if (existsSync(cache)) return { sha, sc: JSON.parse(readFileSync(cache, 'utf8')) };
  // SO-CHUAN: worktree tạm nằm TRONG repo (.bizcity-tmp/, bỏ qua ở .gitignore) để Node / tsc tìm thấy gói đã cài ở node_modules của repo chính
  //   khi dựng và nạp dist — để ở thư mục tạm của máy thì không tìm được thư viện nào (đóng góp)
  const wt = path.join(ROOT, '.bizcity-tmp', `${base}-${sha.slice(0, 12)}-${process.pid}`);
  mkdirSync(path.dirname(wt), { recursive: true });
  run('git', ['worktree', 'add', '--detach', '-q', wt, sha]);
  try {
    // HOOK-NEN: bộ đọc dữ liệu lõi của nhánh hiện tại (biết đọc gói đã cài ở repo chính); nhánh gốc cũ chưa có bản này
    // SO-CHUAN: chép cả chỉ mục tệp repo.mjs (đọc gói lõi qua BIZCITY_CORE_NODE_MODULES khi bản tạm không có node_modules) (đóng góp)
    for (const lib of ['core-data.mjs', 'repo.mjs']) {
      const loader = path.join(ROOT, 'tests', 'conformance', 'lib', lib);
      if (existsSync(loader)) copyFileSync(loader, path.join(wt, 'tests', 'conformance', 'lib', lib));
    }
    const sc = selfcheckJson(wt, path.join(wt, '.selfcheck-out'));
    if (sc) { mkdirSync(path.dirname(cache), { recursive: true }); writeFileSync(cache, JSON.stringify(sc)); }
    return { sha, sc };
  } finally {
    run('git', ['worktree', 'remove', '--force', wt]);
    try { rmdirSync(path.dirname(wt)); } catch { /* nuot-loi: còn worktree tạm của lần đẩy khác đang chạy — để nguyên thư mục */ }
  }
}
function compareWithMain(base = 'main') {
  const { sha, sc: mainSc } = mainSelfcheck(base);
  const headSc = selfcheckJson(ROOT, path.join(tmpdir(), `bizcity-head-${process.pid}`));
  if (!mainSc || !headSc) return { ok: false, sha, error: 'không chạy được selfcheck (xem node tests/conformance/selfcheck.mjs)' };
  const fresh = newReds(mainSc, headSc);
  return { ok: fresh.length === 0, sha, fresh, headRed: redPrints(headSc).size, mainRed: redPrints(mainSc).size };
}

/** Hook pre-push: git đưa các dòng "<ref máy> <sha máy> <ref xa> <sha xa>" vào stdin. Chỉ đẩy vào refs/heads/dev (không xoá nhánh) → true.
 *  Chạy tay (không có stdin) → false: kiểm đủ như đẩy main. [2026-11-25 10:12 PM Nguyễn Văn Thủy] FLOW — DAY-DEV (đóng góp) */
// [2026-12-10 08:37 PM Johnny Chu - Chu Hoàng Anh] NO-AI-TRAILER — stdin của hook chỉ đọc được một lần: đọc một chỗ, dùng cho cả DAY-DEV lẫn kiểm commit
let pushRefsCache = null;
function pushRefs() {
  if (pushRefsCache) return pushRefsCache;
  pushRefsCache = [];
  if (process.stdin.isTTY) return pushRefsCache;
  let raw = '';
  try { raw = readFileSync(0, 'utf8'); } catch { return pushRefsCache; } // nuot-loi: không đọc được stdin → coi như chạy tay, kiểm đủ
  pushRefsCache = raw.split('\n').map((l) => l.trim().split(/\s+/)).filter((x) => x.length === 4);
  return pushRefsCache;
}
function dayChiVaoDev() {
  const refs = pushRefs();
  return refs.length > 0 && refs.every(([lr, ls, rr]) => rr === 'refs/heads/dev' && lr !== '(delete)' && !/^0+$/.test(ls));
}

/** [2026-12-10 08:37 PM Johnny Chu - Chu Hoàng Anh] NO-AI-TRAILER — commit sắp đẩy (chưa có trên nhánh nào của origin) mang dòng attribution AI → chặn.
 *  Chỉ xét commit MỚI: gộp main vào nhánh không bị chặn vì lịch sử cũ đã có trên origin. Chạy tay (không stdin) → xét HEAD. */
function kiemCommitAi() {
  const tips = pushRefs().filter(([lr, ls]) => lr !== '(delete)' && !/^0+$/.test(ls)).map(([, ls]) => ls);
  const r = run('git', ['log', '--format=%H%x1f%s%x1f%B%x1e', ...(tips.length ? tips : ['HEAD']), '--not', '--remotes=origin'], { timeout: 60_000 });
  if (!r.ok) return { ok: true, skip: true, message: `không đọc được git log (${r.out.split('\n')[0]})` };
  const bad = findAiCommits(r.out);
  return { ok: bad.length === 0, bad };
}

function printChecks(list) {
  for (const c of list) console.log(`  ${c.ok ? '✔' : c.level === 'cảnh báo' ? '!' : '✘'} ${c.id.padEnd(30)} ${c.title}${c.ok ? '' : `\n      sửa: ${c.fix}${c.sua ? '   (tự sửa: --sua)' : ''}`}`);
}

function main() {
  const args = process.argv.slice(2);
  // [2026-12-10 08:37 PM Johnny Chu - Chu Hoàng Anh] NO-AI-TRAILER — --loc-dong-ai: bộ lọc thông điệp (stdin → stdout) cho git filter-branch
  if (args.includes('--loc-dong-ai')) { process.stdout.write(stripAiAttribution(readFileSync(0, 'utf8'))); return; }
  // --bo-dong-ai: xoá dòng attribution AI khỏi các commit CHƯA có trên origin của nhánh hiện tại (không đụng commit đã đẩy, giữ nguyên merge)
  if (args.includes('--bo-dong-ai')) {
    if (!run('git', ['diff', '--quiet', 'HEAD']).ok) { console.log('✘ còn thay đổi chưa commit — commit hoặc stash trước'); process.exit(1); }
    const n = findAiCommits(run('git', ['log', '--format=%H%x1f%s%x1f%B%x1e', 'HEAD', '--not', '--remotes=origin']).out).length;
    if (!n) { console.log('✔ không có commit mới nào mang dòng attribution AI'); return; }
    const filter = `node "${path.join(ROOT, 'scripts', 'moi-truong-dev.mjs').replace(/\\/g, '/')}" --loc-dong-ai`;
    const r = spawnSync('git', ['filter-branch', '-f', '--msg-filter', filter, '--', 'HEAD', '--not', '--remotes=origin'],
      { cwd: ROOT, encoding: 'utf8', env: { ...process.env, FILTER_BRANCH_SQUELCH_WARNING: '1' } });
    if (r.status !== 0) { console.log(`✘ git filter-branch lỗi:\n${`${r.stdout}${r.stderr}`.trim().split('\n').slice(-5).join('\n')}`);
      // [2026-12-11 12:13 AM Johnny Chu - Chu Hoàng Anh] NO-AI-TRAILER-SKIP — không tự sửa được thì chỉ lối bỏ qua
      console.log(`  không sửa được trên máy này → đẩy bằng: ${AI_SKIP_ENV}=1 git push (chỉ bỏ kiểm dòng ghi công AI)`);
      process.exit(1);
    }
    console.log(`✔ đã bỏ dòng attribution AI ở ${n} commit (bản cũ còn ở refs/original/ tới khi xoá) — đẩy lại bình thường`);
    return;
  }
  if (args.includes('--truoc-khi-day')) {
    console.log('== trước khi đẩy (STD-12) ==');
    // [2026-11-25 10:12 PM Nguyễn Văn Thủy] FLOW — DAY-DEV: chỉ đẩy vào `dev` (máy thử, lịch tự sửa lỗi — docs/ops/TU-DONG-SUA-LOI.md) → miễn kiểm giữ chỗ
    // (R-FLOW-1 / 3) và "đứng sau main" (R-FLOW-5); selfcheck so đỏ mới với origin/dev. Có ref nào khác `dev` (main, test, nhánh tính năng) → kiểm đủ như cũ (đóng góp)
    const choDev = dayChiVaoDev();
    if (choDev) console.log('   chỉ đẩy vào dev (máy thử): miễn giữ chỗ R-FLOW-1 / 3 và R-FLOW-5 "đứng sau main"; selfcheck so với origin/dev');
    if (choDev) process.env.NHAN_VIEC_SO_VOI = 'origin/dev'; // DAY-DEV: R-FLOW-2 / 3 chỉ xét tệp nhánh đổi so với dev
    const k = run(process.execPath, ['scripts/nhan-viec.mjs', 'kiem'], { timeout: 120_000 });
    const kLines = k.out.split('\n').filter((l) => /✔|✘|▲/.test(l));
    // dòng tổng kết "✘ N chỗ chưa đạt" của nhan-viec đếm cả mục đã miễn → khi đẩy dev chỉ xét từng mục
    const mien = (l) => choDev && /✘\s+R-FLOW-(1|3)\b|✘\s+R-FLOW-5\s+nhánh đứng sau|✘\s+\d+\s+chỗ chưa đạt/.test(l);
    console.log(kLines.map((l) => (mien(l) ? `${l.replace('✘', '·')} (miễn khi đẩy dev)` : l)).map((l) => (l.length > 160 ? `${l.slice(0, 159)}…` : l)).join('\n'));
    if (choDev) k.ok = !kLines.some((l) => /✘/.test(l) && !mien(l));
    const cmp = compareWithMain(choDev ? 'dev' : 'main');
    if (cmp.error) console.log(`✘ ${cmp.error}`);
    else {
      console.log(`selfcheck: nhánh ${cmp.headRed} kiểm đỏ · origin/${choDev ? 'dev' : 'main'} (${cmp.sha.slice(0, 8)}) ${cmp.mainRed} kiểm đỏ · ĐỎ MỚI do nhánh này: ${cmp.fresh.length}`);
      for (const f of cmp.fresh) {
        console.log(`  ✘ ${f.id} ${f.title}`);
        for (const x of f.findings.slice(0, 5)) console.log(`      ${x.file ? `${x.file}${x.line ? `:${x.line}` : ''}  ` : ''}${x.message ?? ''}`);
        if (f.findings.length > 5) console.log(`      … còn ${f.findings.length - 5}`);
      }
    }
    // [2026-12-10 04:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — UIF-U2: sổ nợ UIF không được tăng; thiếu bộ kiểm open-silk ⇒ in BỎ QUA, không chặn, không tính là đạt
    const uif = kiemSoNoUif(ROOT);
    console.log(`${{ pass: '✔', fail: '✘', skip: '·', error: '✘' }[uif.status]} sổ nợ UIF: ${uif.status === 'skip' ? 'BỎ QUA (không phải đạt) — ' : ''}${uif.message}`);
    for (const x of uif.increases) console.log(`      ${x.file}  ${x.rule}: ${x.n} chỗ, sổ nợ ${x.debt}`);
    // [2026-12-10 08:37 PM Johnny Chu - Chu Hoàng Anh] NO-AI-TRAILER — commit mới mang Co-Authored-By / "Generated with" của trợ lý AI → chặn (R-NO-AI-ATTRIBUTION)
    const ai = kiemCommitAi();
    // [2026-12-11 12:13 AM Johnny Chu - Chu Hoàng Anh] NO-AI-TRAILER-SKIP — BO_QUA_KIEM_DONG_AI=1: in cảnh báo, không chặn
    const aiBoQua = !ai.skip && !ai.ok && aiSkipRequested();
    if (aiBoQua) {
      console.log(`! dòng ghi công AI trong commit: ${ai.bad.length} commit mới mang dòng attribution của trợ lý AI — BỎ QUA theo ${AI_SKIP_ENV}=1 (không chặn, không phải đạt)`);
      for (const c of ai.bad.slice(0, 10)) console.log(`      ${c.sha.slice(0, 8)} ${c.subject.slice(0, 70)}`);
      if (ai.bad.length > 10) console.log(`      … còn ${ai.bad.length - 10}`);
      ai.ok = true;
    } else if (ai.skip) console.log(`· dòng ghi công AI trong commit: BỎ QUA (không phải đạt) — ${ai.message}`);
    else if (ai.ok) console.log('✔ dòng ghi công AI trong commit: không có (R-NO-AI-ATTRIBUTION)');
    else {
      console.log(`✘ dòng ghi công AI trong commit: ${ai.bad.length} commit mới mang dòng attribution của trợ lý AI (R-NO-AI-ATTRIBUTION, CLAUDE.md)`);
      for (const c of ai.bad.slice(0, 10)) console.log(`      ${c.sha.slice(0, 8)} ${c.subject.slice(0, 70)}\n        ${c.lines.join(' · ').slice(0, 140)}`);
      if (ai.bad.length > 10) console.log(`      … còn ${ai.bad.length - 10}`);
      console.log('      sửa: commit cuối → git commit --amend (xoá dòng đó); nhiều commit → node scripts/moi-truong-dev.mjs --bo-dong-ai rồi đẩy lại');
      console.log(`      không tự sửa được trên máy này → ${AI_SKIP_ENV}=1 git push (chỉ bỏ kiểm này, các kiểm khác vẫn chặn)`);
      console.log('      chặn tận gốc: ~/.claude/settings.json có "attribution": { "commit": "", "pr": "" } (repo đã đặt sẵn trong .claude/settings.json)');
    }
    // [2026-12-10 10:33 PM Johnny Chu - Chu Hoàng Anh] PHASE-005 — LCQ-04 bước 2: Lean Code CHỈ BÁO — không vào `ok` (chuyển sang chặn cần chữ chốt riêng, RULE-QUALITY-GATE)
    const lcq = kiemLeanCode(choDev ? 'origin/dev' : 'origin/main');
    console.log(`${{ pass: '✔', warn: '!', skip: '·' }[lcq.status]} Lean Code (chỉ báo, không chặn): ${lcq.status === 'skip' ? 'BỎ QUA (không phải đạt) — ' : ''}${lcq.message}`);
    for (const l of lcq.lines) console.log(`      ${l.length > 150 ? `${l.slice(0, 149)}…` : l}`);
    const lint = kiemLint(choDev ? 'origin/dev' : 'origin/main');
    console.log(`${{ pass: '✔', warn: '!', skip: '·' }[lint.status]} OpenSilk Lint (chỉ báo, không chặn): ${lint.status === 'skip' ? 'BỎ QUA (không phải đạt) — ' : ''}${lint.message}`);
    for (const l of lint.lines) console.log(`      ${l.length > 150 ? `${l.slice(0, 149)}…` : l}`);
    const mig = kiemMigration(); // [2026-12-17 12:57 PM Johnny Chu - Chu Hoàng Anh] UIU-07b — chỉ báo
    console.log(`${{ pass: '✔', warn: '!', skip: '·' }[mig.status]} Migration theo bản (chỉ báo, không chặn): ${mig.status === 'skip' ? 'BỎ QUA (không phải đạt) — ' : ''}${mig.message}`);
    for (const l of mig.lines) console.log(`      ${l.length > 150 ? `${l.slice(0, 149)}…` : l}`);
    const silk = kiemSilk(choDev ? 'origin/dev' : 'origin/main'); // [2026-12-18 09:05 PM Johnny Chu - Chu Hoàng Anh] SCG-5 — Silk Completion Gate qua tool run
    console.log(`${{ pass: '✔', warn: '!', skip: '·' }[silk.status]} Silk Completion Gate (chỉ nhắc, không chặn): ${silk.status === 'skip' ? 'BỎ QUA (không phải đạt) — ' : ''}${silk.message}`);
    for (const l of silk.lines) console.log(`      ${l.length > 150 ? `${l.slice(0, 149)}…` : l}`);
    // [2026-12-16 09:59 PM Johnny Chu - Chu Hoàng Anh] UIU-06b — hồi quy theo ca: chỉ REGRESSION chặn
    const hq = kiemHoiQuy(choDev ? 'origin/dev' : 'origin/main');
    inHoiQuy(hq);
    // [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — cổng quyền: tệp quyền sai khuôn / mã chưa khai / quyền mồ côi → CHẶN (đóng góp)
    const cq = run(process.execPath, ['scripts/cong-quyen.mjs', '--base', choDev ? 'origin/dev' : 'origin/main'], { timeout: 120_000 });
    console.log(cq.out.trimEnd().split('\n').map((l) => (l.length > 160 ? `${l.slice(0, 159)}…` : l)).join('\n'));
    const ok = k.ok && cmp.ok && ai.ok && !['fail', 'error'].includes(uif.status) && hq.status !== 'fail' && cq.ok;
    console.log(ok ? 'ĐẠT — đẩy được. Dán khối bằng chứng vào PR: node scripts/cham-pr.mjs --mau-bang-chung' : 'CHẶN — sửa các mục ✘ rồi đẩy lại (R-FLOW-5, R-REV-17). Đỏ có sẵn trên main không tính.');
    process.exit(ok ? 0 : 1);
  }
  if (args.includes('--hoi-quy')) { // [2026-12-16 09:59 PM Johnny Chu - Chu Hoàng Anh] UIU-06b — npm run kiem:hoi-quy: cả bộ test API qua gate
    const bi = args.indexOf('--base');
    const hq = kiemHoiQuy(bi >= 0 && args[bi + 1] ? args[bi + 1] : 'origin/main', !args.includes('--lien-quan')); // [2026-12-16 10:36 PM Johnny Chu - Chu Hoàng Anh] UIU-06b — --lien-quan: đúng phạm vi của hook
    inHoiQuy(hq);
    process.exit(hq.status === 'fail' ? 1 : 0);
  }
  if (args.includes('--lint')) {
    // [2026-12-15 05:58 PM Johnny Chu - Chu Hoàng Anh] LINT-14 — quét cả repo, in nguyên kết quả của lint.mjs; thiếu bizcity-platform ⇒ thoát 2 (không bao giờ coi là đạt)
    const tool = path.join(platformDir(), 'tools', 'lint.mjs');
    if (!existsSync(tool)) { console.log(`✘ thiếu ${path.relative(ROOT, tool)} — node scripts/moi-truong-dev.mjs --sua (hoặc đặt BIZCITY_PLATFORM_DIR)`); process.exit(2); }
    const r = spawnSync(process.execPath, [tool, 'check', '--repo', ROOT, ...args.filter((a) => a !== '--lint')], { cwd: ROOT, stdio: 'inherit', timeout: 600_000 });
    process.exit(r.status ?? 1);
  }
  const quick = args.includes('--nhanh');
  let list = checks({ quick });
  if (args.includes('--sua')) {
    for (const c of list.filter((x) => !x.ok && x.sua)) { console.log(`→ ${c.id}: ${c.fix}`); c.sua(); }
    list = checks({ quick });
  }
  console.log(`Môi trường dev — ${path.basename(ROOT)}${quick ? ' (kiểm nhanh)' : ''}`);
  printChecks(list);
  const blocking = list.filter((c) => !c.ok && c.level === 'chặn');
  if (!quick && !args.includes('--khong-selfcheck') && !blocking.some((c) => c.id === 'E1')) {
    const r = run(process.execPath, ['tests/conformance/selfcheck.mjs'], { timeout: 300_000 });
    console.log(`  · selfcheck: ${(r.out.split('\n').find((l) => /đạt ·/.test(l)) ?? 'không đọc được kết quả').trim()} — đỏ có sẵn trên main không tính; trước khi đẩy hook chỉ chặn đỏ MỚI`);
  }
  if (blocking.length) console.log(`MÔI TRƯỜNG: CHƯA ỔN — ${blocking.length} mục ✘. ${blocking.some((c) => c.sua) ? 'Chạy: node scripts/moi-truong-dev.mjs --sua' : ''}`);
  else console.log('MÔI TRƯỜNG: ỔN — selfcheck, test, failure-check, loi chạy được.');
  process.exit(quick ? 0 : blocking.length ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
// [2026-12-13 01:44 PM Johnny Chu - Chu Hoàng Anh] DUONG-CONTRACTS — trỏ đúng thư mục packages/accounting-contracts (đã đổi tên)
