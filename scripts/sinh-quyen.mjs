#!/usr/bin/env node
// [2026-12-23 12:40 AM Johnny Chu - Chu Hoàng Anh] KHUNG-ERP — duyệt tệp khung phân quyền (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — quyền khai một nơi (tệp quyền); permissions[] của manifest là bản SINH, không sửa tay (đóng góp)
/**
 * ============================================================================================================================
 * SINH QUYỀN — tệp quyền (modules/phan-quyen/permissions/<module>.json) là nơi khai quyền (nhãn, vai trò mặc định, rủi ro).
 * Lệnh này chép sang `permissions[]` của từng `bizcity.module.json` (lõi / SDK vẫn nạp quyền từ manifest). Sửa quyền ở tệp quyền
 * rồi chạy lại; cổng quyền (P4) chặn khi manifest lệch.
 *
 *   npm run sinh:quyen                  ghi lại manifest
 *   node scripts/sinh-quyen.mjs --kiem  chỉ kiểm, lệch thì exit 1
 * ============================================================================================================================
 */
import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SO = path.join(ROOT, 'modules/phan-quyen/permissions');
const doc = (p) => JSON.parse(readFileSync(p, 'utf8'));

/** module key → đường dẫn manifest (phân hệ cũ + module SDK). */
export function manifestsByModule() {
  const out = new Map();
  for (const goc of ['apps/api/src/phan-he', 'modules']) {
    for (const d of readdirSync(path.join(ROOT, goc))) {
      const p = path.join(ROOT, goc, d, 'bizcity.module.json');
      if (existsSync(p)) out.set(doc(p).key ?? d, p);
    }
  }
  return out;
}

/** Mọi quyền khai trong tệp quyền: { key, label, risk, roles?, operation?, noi }. */
export function declaredPermissions() {
  const ds = [];
  for (const f of readdirSync(SO).filter((x) => x.endsWith('.json') && !x.startsWith('_')).sort()) {
    for (const g of doc(path.join(SO, f)).groups ?? []) for (const p of g.permissions ?? []) ds.push({ key: p.key, label: p.label, risk: p.risk, roles: p.roles, operation: p.operation, noi: `${f} · ${g.key}` });
  }
  return ds;
}

/** permissions[] sinh cho từng module (giữ thứ tự cũ của manifest, khoá mới nối sau). */
export function sinh() {
  const mf = manifestsByModule();
  const theoModule = new Map([...mf.keys()].map((k) => [k, []]));
  for (const k of declaredPermissions()) {
    const ds = theoModule.get(k.key.split(':')[0]);
    if (ds) ds.push({ key: k.key, label: k.label, ...(k.roles ? { roles: k.roles } : {}), risk: k.risk, ...(k.operation ? { operation: k.operation } : {}) }); // [2026-12-27 12:45 PM Johnny Chu - Chu Hoàng Anh] BL-16 — operation (approve ⇒ hạn mức theo lần gán)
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
export function outOfSync() {
  const ds = [];
  for (const [m, { tep, permissions }] of sinh()) {
    const cu = doc(tep).permissions ?? [];
    if (JSON.stringify(cu) !== JSON.stringify(permissions)) ds.push({ module: m, tep: path.relative(ROOT, tep).replaceAll('\\', '/') });
  }
  return ds;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--kiem')) {
    const ds = outOfSync();
    for (const x of ds) console.log(`  ✘ ${x.tep}: permissions[] lệch tệp quyền`);
    console.log(ds.length ? '✘ chạy: npm run sinh:quyen' : '✔ manifest khớp tệp quyền');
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
  console.log(`Đã sinh permissions[] cho ${n} manifest từ tệp quyền`);
}
