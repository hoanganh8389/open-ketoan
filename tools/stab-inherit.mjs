#!/usr/bin/env node
// [2026-12-16 11:32 PM Johnny Chu - Chu Hoàng Anh] STAB-P3 INHERIT (lane I) — cổng kế thừa của app: chạy bất biến lõi trên cấu hình open-ketoan với lõi GHIM,
//   ghi lượt vào sổ bằng chứng của app (@bizcity/testing/evidence ⇒ run_id thật). Không tải mã từ thư viện, không chép test lõi.
//   Lõi ghim: phiên bản trong node_modules/@bizcity/platform + băm sha256 của artifact (dist/core/actions.js) + integrity tgz trong package-lock.
//
//   node tools/stab-inherit.mjs                       chạy cổng (cần CSDL thử: DATABASE_URL tên chứa "test"); thoát 1 nếu đỏ
//   node tools/stab-inherit.mjs --fake-regression     vá TẠM lõi đã cài (bỏ kiểm quyền ở runAction), chạy cổng, trả lõi về nguyên;
//                                                     thoát 0 CHỈ KHI cổng bắt được (đỏ đúng test). Chỉ dùng trên máy / CSDL thử cách ly.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { recordCommand } from '@bizcity/testing/evidence';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CORE = path.join(ROOT, 'node_modules', '@bizcity', 'platform');
const ARTIFACT = path.join(CORE, 'dist', 'core', 'actions.js');
const TEST = 'test/stab-inherit-si02.test.ts';
const CHECK = 'if (!auth.permissions.has(def.permission)'; // [2026-12-25 10:25 PM Johnny Chu - Chu Hoàng Anh] L1-10 — khớp tiền tố: từ lõi 0.9.13 câu kiểm quyền có thêm vế ghế (`&& !(def.seat ...)`)
const fake = process.argv.includes('--fake-regression');
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');

export function pin() {
  const version = JSON.parse(readFileSync(path.join(CORE, 'package.json'), 'utf8')).version;
  const lock = JSON.parse(readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8'));
  const entry = lock.packages?.['node_modules/@bizcity/platform'] ?? {};
  return { package: '@bizcity/platform', version, resolved: entry.resolved ?? null, integrity: entry.integrity ?? null, artifact: 'dist/core/actions.js', artifact_sha256: sha(ARTIFACT) };
}

async function gate(label) {
  const dir = mkdtempSync(path.join(tmpdir(), 'stab-p3-'));
  const junit = path.join(dir, 'junit.xml');
  try {
    const p = pin();
    const res = await recordCommand({
      argv: [process.execPath, path.join(ROOT, 'node_modules', 'vitest', 'vitest.mjs'), 'run', TEST, '--reporter=junit', `--outputFile=${junit}`],
      cwd: path.join(ROOT, 'apps', 'api'), root: path.join(ROOT, '.bizcity', 'evidence'), repo: 'open-ketoan', kind: 'conformance',
      scope: { mode: 'partial', name: `stab-inherit:si02${label ? `:${label}` : ''}`, checks: ['trust.authorization'] },
      reportFile: junit, toolVersion: 'stab-inherit@0.1.0', coreVersion: p.version, echo: false,
    });
    return { ...res, pin: p };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  if (!existsSync(ARTIFACT)) { console.log(`✗ chưa cài lõi ghim (${path.relative(ROOT, ARTIFACT)}) — chạy npm ci`); process.exit(2); }
  const show = (r) => `lượt ${r.run_id} ${r.status}${r.counts ? ` · ${JSON.stringify(r.counts)}` : ''}${r.reason ? ` · ${r.reason.code}` : ''}`;
  if (!fake) {
    const r = await gate('');
    console.log(`lõi ghim ${r.pin.package}@${r.pin.version} · artifact ${r.pin.artifact_sha256.slice(0, 16)} · ${show(r)}`);
    process.exit(r.status === 'PASS' && !r.evidenceError ? 0 : 1);
  }
  const src = readFileSync(ARTIFACT, 'utf8');
  if (src.split(CHECK).length !== 2) { console.log(`✗ không thấy đúng một chỗ kiểm quyền "${CHECK}" trong lõi ghim — đổi điểm vá`); process.exit(2); }
  const backup = `${ARTIFACT}.stab-p3-bak`; const original = sha(ARTIFACT);
  copyFileSync(ARTIFACT, backup);
  let r;
  try {
    writeFileSync(ARTIFACT, src.replace(CHECK, 'if (false && !auth.permissions.has(def.permission)'));
    r = await gate('fake-regression');
  } finally {
    copyFileSync(backup, ARTIFACT); rmSync(backup, { force: true });
  }
  const restored = sha(ARTIFACT) === original;
  const caught = r.status === 'FAIL';
  console.log(`hồi quy giả (bỏ kiểm quyền trong runAction): ${show(r)} — ${caught ? 'CỔNG BẮT ĐƯỢC' : 'CỔNG LỌT'} · lõi trả về nguyên: ${restored ? 'có' : 'KHÔNG'}`);
  process.exit(caught && restored ? 0 : 1);
}
