#!/usr/bin/env node
// [2026-12-10 04:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — UIF-U2 (tài liệu 72): cổng sổ nợ UIF — chặn TĂNG so với bizcity.uif-no.json
/**
 * Chạy bộ kiểm open-silk `tools/kiem-uif-ung-dung.mjs --app <repo>` và so từng tệp với sổ nợ `bizcity.uif-no.json`.
 * Tệp có số chỗ (AC-2 bảng theo loại, AC-3 ghi thẳng trạng thái / người giữ vật phẩm, AC-7 chép runtime lõi) LỚN HƠN
 * sổ nợ ⇒ KHÔNG ĐẠT. Giảm thì đạt. Cổng có / không (AC-1, AC-5, AC-6) chưa chặn ở đây — việc U4–U6 của tài liệu 72.
 *
 * Tìm bộ kiểm: OPENSILK_DIR (thư mục repo open-silk), rồi `../open-silk` cạnh repo này. Không có, hoặc bản cũ hơn
 * UIF-U1 (open-silk #595 — bản cũ đếm nhầm bảng ghép mã `supplier_items`) ⇒ BỎ QUA. Bỏ qua không phải đạt.
 *
 *   node scripts/kiem-so-no-uif.mjs          # thoát 0 = đạt hoặc bỏ qua (dòng đầu ghi rõ), 1 = tăng, 2 = bộ kiểm hỏng
 *   node scripts/kiem-so-no-uif.mjs --json
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LEDGER = 'bizcity.uif-no.json';
const CHECKER = path.join('tools', 'kiem-uif-ung-dung.mjs');
const U1_MARK = 'AC3_MAPPING_TABLE';

/** Tìm bộ kiểm; trả { file } hoặc { skip: lý do }. */
export function findChecker(root, env = process.env) {
  const tried = [];
  for (const dir of [env.OPENSILK_DIR, path.resolve(root, '..', 'open-silk')].filter(Boolean)) {
    const file = path.join(dir, CHECKER);
    tried.push(dir);
    if (!existsSync(file)) continue;
    if (!readFileSync(file, 'utf8').includes(U1_MARK)) return { skip: `bộ kiểm ở ${dir} cũ hơn UIF-U1 (open-silk #595) — kéo main của open-silk rồi chạy lại` };
    return { file };
  }
  return { skip: `không có bộ kiểm open-silk (${CHECKER.split(path.sep).join('/')}) — đặt OPENSILK_DIR hoặc để repo open-silk cạnh repo này; đã tìm: ${tried.join(', ')}` };
}

/** "✗ AC-3 [...] — ...: 9 vi phạm; TĂNG/MỚI ở a.ts: 4 (sổ nợ 3); b.ts: 1 (sổ nợ 0)" ⇒ [{ rule, file, n, debt }]. */
export function parseIncreases(out) {
  const res = [];
  for (const line of out.split('\n')) {
    const m = /^✗ (AC-\d+) .*?TĂNG\/MỚI ở (.+)$/.exec(line.trim());
    if (!m) continue;
    for (const part of m[2].split('; ')) {
      const p = /^(.+?): (\d+) \(sổ nợ (\d+)\)$/.exec(part.trim());
      if (p) res.push({ rule: m[1], file: p[1], n: Number(p[2]), debt: Number(p[3]) });
    }
  }
  return res;
}

/** → { status: 'pass' | 'fail' | 'skip' | 'error', message, increases[], notes[] } */
export function kiemSoNoUif(root = ROOT, env = process.env) {
  if (!existsSync(path.join(root, LEDGER))) return { status: 'skip', message: `không có ${LEDGER} ở gốc repo`, increases: [], notes: [] };
  const found = findChecker(root, env);
  if (found.skip) return { status: 'skip', message: found.skip, increases: [], notes: [] };
  const r = spawnSync(process.execPath, [found.file, '--app', root], { encoding: 'utf8', env });
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  const summary = out.split('\n').find((l) => l.startsWith('kiem-uif-ung-dung:'));
  if (!summary) return { status: 'error', message: `bộ kiểm không in dòng tổng (thoát ${r.status}): ${out.slice(0, 300)}`, increases: [], notes: [] };
  const increases = parseIncreases(out);
  const notes = out.split('\n').map((l) => l.trim()).filter((l) => /^[✗·] AC-[156]\./.test(l)).map((l) => `chưa chặn (U4–U6): ${l.slice(0, 150)}`);
  return increases.length
    ? { status: 'fail', message: `${increases.length} tệp vượt ${LEDGER} — chỗ mới đi qua recordItemSteps / sổ loại của lõi; chỗ không phải vòng đời vật phẩm thì báo bộ kiểm open-silk, không ghi thêm vào sổ nợ`, increases, notes }
    : { status: 'pass', message: `không tệp nào vượt ${LEDGER} (${summary.replace('kiem-uif-ung-dung: ', '').split(' · ')[0]})`, increases, notes };
}

function main() {
  const res = kiemSoNoUif();
  if (process.argv.includes('--json')) { console.log(JSON.stringify(res, null, 2)); }
  else {
    const mark = { pass: '✔', fail: '✘', skip: '·', error: '✘' }[res.status];
    console.log(`${mark} sổ nợ UIF: ${res.status === 'skip' ? 'BỎ QUA (không phải đạt) — ' : ''}${res.message}`);
    for (const x of res.increases) console.log(`      ${x.file}  ${x.rule}: ${x.n} chỗ, sổ nợ ${x.debt}`);
    for (const n of res.notes) console.log(`      · ${n}`);
  }
  process.exit(res.status === 'fail' ? 1 : res.status === 'error' ? 2 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
