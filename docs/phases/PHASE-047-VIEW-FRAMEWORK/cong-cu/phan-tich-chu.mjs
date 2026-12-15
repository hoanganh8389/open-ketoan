#!/usr/bin/env node
// [2026-12-14 09:37 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-23: đếm cụm từ lặp trong kết quả i18n-check, để biết chữ nào nên vào từ điển chung
//   node phan-tich-chu.mjs <tệp JSON của "i18n-check measure --out"> [số cụm in ra, mặc định 40]
// Cuối bảng in độ phủ của từ điển chung theo cum-tu.json và các cụm lặp ≥ 5 lần chưa được xếp.
import { readFileSync } from 'node:fs';

const [, , file, top = '40'] = process.argv;
if (!file) { console.error('dùng: phan-tich-chu.mjs <measure.json> [số cụm]'); process.exit(2); }
const { findings, commit } = JSON.parse(readFileSync(file, 'utf8'));
const all = (Array.isArray(findings) ? findings : Object.values(findings).flat()).filter((f) => f.rule === 'I18N-TEXT-JSX');
const norm = (s) => s.toLowerCase().replace(/[\s:…*.]+$/, '').trim();
const count = (key) => {
  const m = new Map();
  for (const f of all) m.set(key(f), (m.get(key(f)) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]);
};
const sum = (rows) => rows.reduce((s, r) => s + r[1], 0);
const words = count((f) => norm(f.anchor));
const files = count((f) => f.path);
const often = words.filter((w) => w[1] >= 5);
console.log(`commit ${String(commit).slice(0, 9)} · ${all.length} chỗ · ${words.length} cụm từ · ${files.length} tệp`);
console.log(`lặp ≥ 5 lần: ${often.length} cụm, ${sum(often)} chỗ · chỉ 1 lần: ${words.filter((w) => w[1] === 1).length} cụm · dài ≥ 60: ${all.filter((f) => f.anchor.length >= 60).length} chỗ`);
for (const n of [20, 100, 200]) console.log(`${n} tệp nhiều nhất: ${sum(files.slice(0, n))} chỗ`);
for (const [w, n] of words.slice(0, Number(top))) console.log(`${String(n).padStart(5)}  ${w}`);

// [2026-12-14 11:46 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-23: độ phủ của từ điển chung
const { cum } = JSON.parse(readFileSync(new URL('./cum-tu.json', import.meta.url), 'utf8'));
const loai = (dich) => (dich === undefined ? 'CHƯA XẾP' : !Array.isArray(dich) ? dich : dich.length > 1 ? 'nhiều nghĩa' : dich[0].startsWith('ketoan:') ? 'ketoan' : 'lõi (shell)');
const phu = new Map();
for (const [w, n] of often) { const l = loai(cum[w]); const c = phu.get(l) ?? [0, 0]; phu.set(l, [c[0] + 1, c[1] + n]); }
console.log('\ncụm lặp ≥ 5 lần theo cum-tu.json:');
for (const [l, [c, n]] of [...phu].sort((a, b) => b[1][1] - a[1][1])) console.log(`  ${l}: ${c} cụm, ${n} chỗ`);
for (const [w, n] of often) if (cum[w] === undefined) console.log(`  chưa xếp: ${w} (${n})`);
