#!/usr/bin/env node
// [2026-12-22 Nguyễn Văn Thủy] KHUNG-ERP — khoá quyền khai một nơi (Sổ chức năng); permissions[] của manifest là bản SINH, không sửa tay (đóng góp)
/**
 * SINH QUYỀN — Sổ chức năng là nơi khai khoá quyền (nhãn, vai trò mặc định, rủi ro). Lệnh này chép sang `permissions[]` của từng
 * `bizcity.module.json` (lõi / SDK vẫn nạp quyền từ manifest như cũ). Sửa quyền ở sổ rồi chạy lại; cổng quyền (Q11) chặn khi lệch.
 *
 *   npm run sinh:quyen          ghi lại manifest
 *   node scripts/sinh-quyen.mjs --kiem   chỉ kiểm, lệch thì exit 1
 *
 * Nơi khai một khoá: thao tác đầu tiên dùng khoá có `moTa` + `ruiRo` (+ `vaiTro`), hoặc mục trong _quyen-nen.json. Chỗ khác chỉ ghi `quyen`.
 */
import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SO = path.join(ROOT, 'modules/phan-quyen/so-chuc-nang');
const doc = (p) => JSON.parse(readFileSync(p, 'utf8'));

/** module key → đường dẫn manifest (phân hệ cũ + module SDK). */
export function manifestTheoModule() {
  const out = new Map();
  for (const goc of ['apps/api/src/phan-he', 'modules']) {
    for (const d of readdirSync(path.join(ROOT, goc))) {
      const p = path.join(ROOT, goc, d, 'bizcity.module.json');
      if (existsSync(p)) out.set(doc(p).key ?? d, p);
    }
  }
  return out;
}

/** Mọi chỗ khai khoá trong sổ: { key, label, risk, roles?, noi }. */
export function khaiTrongSo() {
  const ds = [];
  const them = (o, noi) => { if (o.moTa !== undefined || o.ruiRo !== undefined || o.vaiTro !== undefined) ds.push({ key: o.quyen ?? o.key, label: o.moTa, risk: o.ruiRo, roles: o.vaiTro, noi }); };
  for (const f of readdirSync(SO).filter((x) => x.endsWith('.json') && !x.startsWith('_')).sort()) {
    for (const c of doc(path.join(SO, f)).chucNang ?? []) for (const [op, t] of Object.entries(c.thaoTac ?? {})) them(t, `${f} · ${c.id}.${op}`);
  }
  for (const q of doc(path.join(SO, '_quyen-nen.json')).quyen ?? []) them(q, `_quyen-nen.json · ${q.key}`);
  return ds;
}

/** permissions[] sinh cho từng module (giữ thứ tự cũ của manifest, khoá mới nối sau). */
export function sinh() {
  const mf = manifestTheoModule();
  const theoModule = new Map([...mf.keys()].map((k) => [k, []]));
  for (const k of khaiTrongSo()) {
    const ds = theoModule.get(k.key.split(':')[0]);
    if (ds) ds.push({ key: k.key, label: k.label, ...(k.roles ? { roles: k.roles } : {}), risk: k.risk });
  }
  const out = new Map();
  for (const [m, ds] of theoModule) {
    const cu = (doc(mf.get(m)).permissions ?? []).map((p) => p.key);
    const thu = (k) => { const i = cu.indexOf(k); return i < 0 ? cu.length : i; };
    out.set(m, { tep: mf.get(m), permissions: [...ds].sort((a, b) => thu(a.key) - thu(b.key)) });
  }
  return out;
}

/** Module có permissions[] lệch bản sinh. */
export function lech() {
  const ds = [];
  for (const [m, { tep, permissions }] of sinh()) {
    const cu = doc(tep).permissions ?? [];
    if (JSON.stringify(cu) !== JSON.stringify(permissions)) ds.push({ module: m, tep: path.relative(ROOT, tep).replaceAll('\\', '/') });
  }
  return ds;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--kiem')) {
    const ds = lech();
    for (const x of ds) console.log(`  ✘ ${x.tep}: permissions[] lệch Sổ chức năng`);
    console.log(ds.length ? '✘ chạy: npm run sinh:quyen' : '✔ manifest khớp Sổ chức năng');
    process.exit(ds.length ? 1 : 0);
  }
  let n = 0;
  for (const [, { tep, permissions }] of sinh()) {
    const m = doc(tep);
    if (JSON.stringify(m.permissions ?? []) === JSON.stringify(permissions)) continue;
    const goc = readFileSync(tep, 'utf8');
    if (m.permissions || permissions.length) m.permissions = permissions;
    writeFileSync(tep, JSON.stringify(m, null, 2) + (goc.endsWith('\n') ? '\n' : ''));
    n++;
  }
  console.log(`Đã sinh permissions[] cho ${n} manifest từ Sổ chức năng`);
}
