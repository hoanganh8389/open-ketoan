#!/usr/bin/env node
// [2026-10-30 09:40 PM Johnny Chu - Chu Hoàng Anh] R-SIG — công cụ in dấu thay đổi đúng khuôn, đúng giờ địa phương, đúng cú pháp chú thích của tệp.
/**
 * In một dòng dấu thay đổi R-SIG (docs/rules/RULE-SIGNATURE.md) để dán vào chỗ đổi — đúng giờ địa phương, đúng cú pháp chú thích.
 *
 *   node scripts/ky-dau.mjs PHASE-011 "defineModule: ctx.data, ctx.events cho module"                 # dạng // (TS / JS)
 *   node scripts/ky-dau.mjs PHASE-011 "bảng mod_hop_dong_schedules" --file db/migrations/0042_x.sql   # dạng -- (SQL)
 *   BIZCITY_STAMP_AUTHOR="Nguyễn Văn A" node scripts/ky-dau.mjs PHASE-011 "…"                          # người chỉ đạo khác (R-SIG-7)
 *
 * Người mặc định: Johnny Chu - Chu Hoàng Anh (chủ dự án). Không bao giờ đặt tên agent / model (R-SIG-4).
 *
 * [2026-12-10 05:44 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-9h-2 (Q046-18 = a): vỏ gọi bản chung bizcity-platform `tools/ky-dau.mjs`
 *   (BIZCITY_PLATFORM_DIR, mặc định ../bizcity-platform), truyền người mặc định của repo. Không có platform / bản cũ chưa có
 *   công cụ ⇒ chạy logic cũ dưới đây (stampLocal). Lệnh gõ không đổi. scripts/ky-dau.test.mjs so hai đường cùng một giờ.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const OWNER = 'Johnny Chu - Chu Hoàng Anh';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const platformTool = () => path.join(path.resolve(process.env.BIZCITY_PLATFORM_DIR ?? path.join(ROOT, '..', 'bizcity-platform')), 'tools/ky-dau.mjs');

/** Logic cũ (trước 9h-2), dùng khi chưa có bản chung. Ném Error khi đầu vào sai. */
export function stampLocal({ code, desc, file = '', author = OWNER, now = new Date() }) {
  if (!code || !desc) throw new Error('Dùng: node scripts/ky-dau.mjs <MÃ phase / luật> "<mô tả>" [--file <tệp>]');
  if (/\b(claude|copilot|codex|cursor|gpt|chatgpt|gemini|openai|anthropic)\b/i.test(author)) throw new Error('Người trong dấu là người chỉ đạo thay đổi, không phải agent / model (R-SIG-4).');
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: true,
  }).formatToParts(now).map((x) => [x.type, x.value]));
  const body = `[${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute} ${p.dayPeriod.toUpperCase()} ${author}] ${code} — ${desc}`;
  return /\.sql$/.test(file) ? `-- ${body}`
    : /\.md$/.test(file) ? `<!-- ${body} -->`
    : /\.(sh|ya?ml|conf)$|Dockerfile/.test(file) ? `# ${body}`
    : `// ${body}`;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const tool = platformTool();
  if (fs.existsSync(tool)) {
    // BIZCITY_STAMP_AUTHOR (R-SIG-7) đi qua môi trường, bản chung cho nó thắng --author.
    const r = spawnSync(process.execPath, [tool, '--author', OWNER, ...args], { stdio: 'inherit' });
    process.exit(r.status ?? 1);
  }
  const fileAt = args.indexOf('--file');
  const file = fileAt >= 0 ? args[fileAt + 1] ?? '' : '';
  const rest = fileAt >= 0 ? args.filter((_, i) => i !== fileAt && i !== fileAt + 1) : args;
  const [code, ...desc] = rest;
  try {
    console.log(stampLocal({ code, desc: desc.join(' '), file, author: process.env.BIZCITY_STAMP_AUTHOR?.trim() || OWNER }));
  } catch (e) {
    console.error(e.message);
    process.exit(2);
  }
}
