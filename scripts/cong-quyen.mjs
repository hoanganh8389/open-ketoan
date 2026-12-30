#!/usr/bin/env node
// [2026-12-29 09:27 AM Johnny Chu - Chu Hoàng Anh] HT12-CHUAN — duyệt sửa tệp khung: vai trò hệ thống chỉ owner + staff, gác máy chủ cho quyền chỉ ở màn (P11, screenOnly), chuyển chi nhánh = gán nơi mới + thu hồi lần gán toàn đơn vị (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-23 12:40 AM Johnny Chu - Chu Hoàng Anh] KHUNG-ERP — duyệt tệp khung phân quyền (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-26 02:33 PM Johnny Chu - Chu Hoàng Anh] HT12-CHUAN — duyệt bỏ vai trò hệ thống đời đầu, quyền theo vai trò nền (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-30 02:35 PM Nguyễn Văn Thủy] APPROVAL-FLOW — action chỉ nhận 7 cột chuẩn của bảng phân quyền; cấp duyệt (approvalFlows) phải là dòng quyền action approve của nhóm (đóng góp)
// [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — cổng gác quyền: tệp quyền là nơi khai duy nhất, mọi lần đẩy đều quét (đóng góp)
// [2026-12-22 08:10 PM Nguyễn Văn Thủy] KHUNG-ERP — quét route API + màn giao diện: mã quyền dùng phải được khai, quyền khai phải có chỗ dùng (đóng góp)
/**
 * ============================================================================================================================
 * CỔNG QUYỀN — chạy trước mỗi lần đẩy (hook pre-push). Đỏ = chặn.
 * ----------------------------------------------------------------------------------------------------------------------------
 *   node scripts/cong-quyen.mjs            quét, in vết thay đổi so với origin/main
 *   node scripts/cong-quyen.mjs --base X   so với ref X
 *   node scripts/cong-quyen.mjs --json     kết quả JSON
 *
 * NƠI KHAI: modules/phan-quyen/permissions/<module>.json — module → groups[] → permissions[] (+ workflow của nhóm).
 * NƠI DÙNG: route API (requirePermission(perm('…')), permission: '…' của action, route-guards.ts, việc Bàn làm việc),
 *           màn giao diện (apps/web/src/screens: actions → permission), vòng đời (transitions.permission).
 *
 * Luật (hướng dẫn: docs/standard/phan-quyen/DANG-KY-CHUC-NANG.md):
 *   P1 khuôn: tệp đúng module có manifest; nhóm / mã / hành động là tiếng Anh chữ thường gạch nối; nhãn tiếng Việt; rủi ro hợp lệ;
 *      quyền rủi ro cao không được quyền lõi kéo theo (impliedBy);
 *   P2 không trùng: một mã khai đúng một lần; nhóm không trùng trong module; vòng đời không trùng type;
 *   P3 vòng đời: đúng khuôn workflow của lõi; mỗi bước gác bằng mã đã khai (quyền lõi dùng chung chỉ nhắc);
 *   P4 manifest: permissions[] của bizcity.module.json khớp bản sinh (npm run sinh:quyen) — không sửa tay;
 *   P5 route API dùng mã quyền module chưa khai → đỏ;
 *   P6 màn giao diện (src/screens) / menu module dùng mã chưa khai → đỏ;
 *   P7 quyền khai mà không route / màn / vòng đời nào dùng → đỏ (quyền mồ côi: gắn vào route hoặc bỏ khai);
 *      quyền khai TRƯỚC cho việc đang làm ghi "reservedFor": "<mã việc>" → chỉ cảnh báo, kèm mã việc (dùng rồi thì bỏ trường);
 *   P9 vai trò nền (modules/phan-quyen/vai-tro-nen.json): mã vitri_… không trùng, có tên / nhóm, mọi mã quyền trong permissions[] phải đã khai;
 *   P11 quyền chỉ dùng ở giao diện, máy chủ không chặn: quyền MỚI (chưa có ở base) → chặn; quyền cũ → cảnh báo;
 *       miễn quyền xem khai "screenOnly": "<lý do>" (dữ liệu tham chiếu / kho dữ liệu dùng chung đã gác ở route của nó, hoặc màn tĩnh);
 *   P10 mỗi quyền khai phải có ít nhất một vị trí nền nắm (trực tiếp / qua impliedBy), trừ apiOnly và reservedFor;
 *   P8 nhóm sửa / thêm so với base phải ghi owner.technical (người chịu trách nhiệm); bật ký duyệt (_config.json
 *      "requireApproval") thì phải có approval { by, date }.
 * Route không gác quyền: kiểm chuẩn SC-ACT (R-API-6) đã chặn.
 * ============================================================================================================================
 */
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = 'modules/phan-quyen/permissions';
const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : 'origin/main';
const JSON_OUT = argv.includes('--json');

const RISK = new Set(['low', 'medium', 'high']);
const IMPLIED = new Set(['documents:read', 'documents:write', 'reports:read']);
const KEBAB = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
// Âm tiết tiếng Việt hay gặp trong mã cũ — chặn để mã luôn tiếng Anh.
const VIET = new Set(['xem', 'lap', 'sua', 'xoa', 'huy', 'duyet', 'xuat', 'nhap', 'phieu', 'chung', 'tu', 'bao', 'cao', 'hang', 'tien', 'thu', 'chi', 'cong', 'no',
  'so', 'ke', 'toan', 'ban', 'mua', 'don', 'gia', 'hoa', 'thue', 'tai', 'san', 'nhan', 'vien', 'luong', 'cn', 'danh', 'muc', 'tong', 'hop', 'chuyen', 'kiem', 'ton', 'dieu', 'chinh']);
const viet = (s) => s.split(/[-:]/).find((w) => VIET.has(w));
const rd = (p) => JSON.parse(readFileSync(path.join(ROOT, p), 'utf8'));
const rel = (p) => path.relative(ROOT, p).replace(/\\/g, '/');
const git = (...a) => spawnSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 });
function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir)) {
    if (f === 'node_modules' || f === 'dist' || f.startsWith('.')) continue;
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}

const loi = [];
const canh = [];
const red = (luat, chu, noi = '') => loi.push({ luat, chu, noi });

// ---- nạp tệp quyền + lõi
const { PERMISSIONS: CORE } = await import(pathToFileURL(path.join(ROOT, 'node_modules/@bizcity/platform/dist/core/auth.js')).href);
// Quyền lõi = của nền tảng + bộ quyền kế toán dùng chung (packages/ketoan-legacy/src/authz-ke-toan.ts: catalog, ledger, payments, periods).
const core = new Set([...CORE, ...[...readFileSync(path.join(ROOT, 'packages/ketoan-legacy/src/authz-ke-toan.ts'), 'utf8').matchAll(/key: '([a-z-]+:[a-z-]+)'/g)].map((m) => m[1])]);
const { manifestsByModule, outOfSync } = await import(new URL('./sinh-quyen.mjs', import.meta.url).href);
const modules = manifestsByModule();
const files = readdirSync(path.join(ROOT, DIR)).filter((f) => f.endsWith('.json') && !f.startsWith('_')).sort();
const config = existsSync(path.join(ROOT, DIR, '_config.json')) ? rd(`${DIR}/_config.json`) : {};
const decl = new Map(); // key → { file, group, p }
const groups = [];
const workflows = new Map();

// ---- P1, P2 khuôn + trùng
/** 7 cột của bảng phân quyền (Xem · Thêm · Sửa · Xoá · Duyệt · In · Xuất). */
const COT = new Set(['read', 'create', 'update', 'delete', 'approve', 'print', 'export']);
const flows = [];
for (const f of files) {
  const j = rd(`${DIR}/${f}`);
  const where = (x) => `${f}${x ? ` · ${x}` : ''}`;
  if (j.module !== f.replace(/\.json$/, '')) red('P1', `"module" phải là "${f.replace(/\.json$/, '')}"`, where());
  if (!modules.has(j.module)) red('P1', `module "${j.module}" không có bizcity.module.json`, where());
  if (!j.label) red('P1', 'thiếu label (tên module tiếng Việt)', where());
  const gk = new Set();
  for (const g of j.groups ?? []) {
    groups.push({ ...g, module: j.module, file: f });
    if (!KEBAB.test(g.key ?? '') || viet(g.key)) red('P1', `nhóm "${g.key}": tiếng Anh, chữ thường, gạch nối`, where(g.key));
    if (gk.has(g.key)) red('P2', `nhóm "${g.key}" trùng`, where(g.key));
    gk.add(g.key);
    if (!g.label) red('P1', 'nhóm thiếu label', where(g.key));
    if (!['branch', 'tenant'].includes(g.scope)) red('P1', 'scope phải là branch | tenant', where(g.key));
    for (const v of g.approvalFlows ?? []) flows.push({ v, at: where(`${g.key} · ${v.type}`) });
    if (!g.permissions?.length && !g.workflow) red('P1', 'nhóm không có quyền cũng không có vòng đời', where(g.key));
    for (const p of g.permissions ?? []) {
      const at = where(`${g.key} · ${p.key}`);
      const [m, a] = String(p.key).split(':');
      if (m !== j.module || !KEBAB.test(a ?? '')) red('P1', `mã phải dạng "${j.module}:<resource>-<action>" tiếng Anh, chữ thường, gạch nối`, at);
      else if (viet(a)) red('P1', `mã "${p.key}" còn chữ tiếng Việt ("${viet(a)}") — dùng tiếng Anh`, at);
      if (!COT.has(p.action)) red('P1', `action "${p.action}" phải là một trong 7 cột: ${[...COT].join(', ')} (việc riêng = dòng quyền riêng, chọn cột gần nghĩa)`, at);
      if (String(p.label ?? '').length > 60) red('P1', `nhãn dài ${String(p.label).length} ký tự — viết gọn ≤ 60`, at);
      if (!p.label) red('P1', 'thiếu label (tên quyền tiếng Việt hiện ở HT12)', at);
      if (!RISK.has(p.risk)) red('P1', 'risk phải là low | medium | high', at);
      // [2026-12-26 02:18 PM Nguyễn Văn Thủy] HT12-CHUAN — bỏ trường roles: quyền mặc định theo vị trí chỉ khai ở vai-tro-nen.json (đóng góp)
      if (p.roles !== undefined) red('P1', 'không khai roles trong tệp quyền — Chủ đơn vị tự có mọi quyền; vị trí nào có quyền thì khai ở modules/phan-quyen/vai-tro-nen.json', at);
      if (p.impliedBy !== undefined && !IMPLIED.has(p.impliedBy)) red('P1', 'impliedBy phải là documents:read | documents:write | reports:read', at);
      if (p.impliedBy && p.risk === 'high') red('P1', 'quyền rủi ro cao không được quyền lõi kéo theo (bỏ impliedBy)', at);
      if (p.requires !== undefined && !core.has(p.requires)) red('P1', `requires "${p.requires}" không phải quyền lõi`, at);
      if (p.apiOnly !== undefined && p.apiOnly !== true) red('P1', 'apiOnly chỉ nhận true (quyền chỉ cấp cho khoá API)', at);
      if (p.reservedFor !== undefined && !/^[A-Z][A-Z0-9]*(-[A-Z0-9]+)+$/.test(String(p.reservedFor))) red('P1', 'reservedFor phải là mã việc (vd BA-G3-1)', at);
      // [2026-12-27 07:45 AM Nguyễn Văn Thủy] HT12-CHUAN — screenOnly: chỉ cho quyền xem, phải nêu lý do (đóng góp)
      if (p.screenOnly !== undefined && (p.action !== 'read' || String(p.screenOnly).trim().length < 20)) red('P1', 'screenOnly chỉ cho quyền xem (action read) và phải nêu lý do (≥ 20 ký tự)', at);
      if (decl.has(p.key)) red('P2', `mã "${p.key}" khai hai nơi`, `${decl.get(p.key).where}, ${at}`);
      else decl.set(p.key, { where: at, module: j.module, group: g.key, p });
    }
  }
}

// ---- P3 vòng đời
const { parseWorkflow } = await import(pathToFileURL(path.join(ROOT, 'node_modules/@bizcity/platform/dist/core/workflow.js')).href);
const usedBy = new Map(); // key → Set(nơi dùng)
const use = (k, noi) => (usedBy.get(k) ?? usedBy.set(k, new Set()).get(k)).add(noi);
// ---- P1 quy trình duyệt: cấp / Duyệt cuối là dòng quyền đã khai, cột Duyệt
for (const { v, at } of flows) {
  for (const q of [...(v.levels ?? []).map((l) => l.permission), v.final?.permission]) {
    const d = decl.get(q);
    if (!d && !core.has(q)) red('P1', `quy trình ${v.type}: quyền "${q}" chưa khai`, at);
    else if (d && d.p.action !== 'approve') red('P1', `quy trình ${v.type}: "${q}" phải có action approve (cột Duyệt)`, at);
    else if (d) use(q, `quy trình ${v.type}`);
  }
}

for (const g of groups.filter((x) => x.workflow)) {
  const at = `${g.file} · ${g.key}`;
  let w;
  try { const { note: _n, ...spec } = g.workflow; w = parseWorkflow(JSON.stringify(spec), at); } catch (e) { red('P3', `vòng đời sai khuôn: ${String(e.message ?? e).split('\n')[0]}`, at); continue; }
  if (workflows.has(w.type)) red('P3', `vòng đời "${w.type}" khai hai nơi`, `${workflows.get(w.type)}, ${at}`);
  workflows.set(w.type, at);
  for (const [step, t] of Object.entries(w.spec.transitions)) {
    for (const q of new Set([t.permission, t.owner, ...(t.levels ?? []).map((l) => l.permission)].flatMap((x) => (x && typeof x === 'object' ? Object.values(x) : x ? [x] : [])))) {
      if (decl.has(q)) use(q, `vòng đời ${w.type}`);
      else if (core.has(q)) canh.push({ luat: 'P3', chu: `bước "${step}" gác bằng quyền lõi "${q}" — nên khai quyền riêng để HT12 tách được`, noi: at });
      else red('P3', `bước "${step}" gác bằng "${q}" chưa khai`, at);
    }
  }
}
// [2026-12-30 11:30 AM Johnny Chu - Chu Hoàng Anh] HT12-CHUAN — P12 TRÌNH DUYỆT (khung gốc mọi chứng từ): Ghi nháp → Trình duyệt → các khâu → Duyệt cuối (có hạch toán = ghi sổ).
//   a) không có bước Trả lại (bước sau thấy sai thì không duyệt; sửa phiếu thì quy trình chạy lại từ đầu);
//   b) không Huỷ / Xoá sau Duyệt cuối (sai thì Lập điều chỉnh);
//   c) Duyệt cuối không đi thẳng từ Nháp (phải Trình duyệt) — tạm CẢNH BÁO tới khi test / công cụ nạp bỏ đường tắt.
//   a, b: vòng đời mới / vừa sửa ⇒ CHẶN; vòng đời cũ ⇒ cảnh báo để trả dần (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
const p12 = []; // { key, at, chu, chan }
for (const g of groups.filter((x) => x.workflow?.states?.draft)) {
  const at = `${g.file} · ${g.key}`; const key = `${g.module}/${g.key}`;
  const st = g.workflow.states ?? {}; const tr = g.workflow.transitions ?? {};
  const cuoi = new Set(Object.entries(st).filter(([, x]) => x.group === 'approved' || x.group === 'done').map(([k]) => k));
  const huy = new Set(Object.entries(st).filter(([, x]) => x.group === 'cancelled').map(([k]) => k));
  for (const [buoc, t] of Object.entries(tr)) {
    const from = [].concat(t.from ?? []);
    if (buoc === 'return' || buoc === 'tra-lai') p12.push({ key, at, chan: true, chu: `còn bước "${buoc}" (Trả lại) — bỏ: bước sau thấy sai thì không duyệt, sửa phiếu thì quy trình chạy lại từ đầu` });
    if (huy.has(t.to) && from.some((x) => cuoi.has(x))) p12.push({ key, at, chan: true, chu: `bước "${buoc}" huỷ / xoá được sau Duyệt cuối (${from.filter((x) => cuoi.has(x)).join(', ')}) — đã duyệt cuối thì chỉ Lập điều chỉnh` });
    if (cuoi.has(t.to) && from.includes('draft') && buoc !== 'override') p12.push({ key, at, chan: false, chu: `bước "${buoc}" duyệt cuối thẳng từ Nháp — phải Trình duyệt trước` });
  }
}

for (const p of walk(path.join(ROOT, 'apps/api/src')).concat(walk(path.join(ROOT, 'modules'))).filter((x) => x.endsWith('.workflow.yaml'))) {
  red('P3', 'tệp *.workflow.yaml không còn dùng — khai "workflow" ở nhóm quyền', rel(p));
}

// ---- P4 manifest
for (const x of outOfSync()) red('P4', 'permissions[] lệch tệp quyền — không sửa tay manifest, chạy npm run sinh:quyen', x.tep);

// ---- P5, P6 quét nơi dùng
const MOD_RE = [...modules.keys()].sort((a, b) => b.length - a.length).map((m) => m.replace(/-/g, '\\-')).join('|');
// Ngữ cảnh dùng quyền trên dòng: requirePermission / perm / can / .has / permission(s): / actions: { … permission … }.
const CTX = /requirePermission|registerDocumentType|\bperm\(|\bcan\(|\.has\(|permission|Permission|PERMISSION/;
const LIT = new RegExp(`['"\`]((?:${MOD_RE}):[a-z][a-z0-9-]*)['"\`]`, 'g');
const scan = (luat, list, label) => {
  for (const f of list) {
    const text = readFileSync(f, 'utf8');
    for (const [i, line] of text.split('\n').entries()) {
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) continue; // chú thích
      // [2026-12-26 03:34 PM Nguyễn Văn Thủy] HT12-CHUAN — API gác qua hằng (P_XEM = '<mã>', P = { blXem: '<mã>' }) vẫn tính là dùng; chỉ báo đỏ khi dòng có ngữ cảnh quyền (đóng góp)
      if (!CTX.test(line)) { if (label === 'API') for (const m of line.matchAll(LIT)) if (decl.has(m[1])) use(m[1], `API ${rel(f)}`); continue; } // không bắt khoá dải số chứng từ 'kho:transfer'…
      for (const m of line.matchAll(LIT)) {
        const k = m[1];
        if (decl.has(k)) use(k, `${label} ${rel(f)}`);
        else if (!/\*/.test(k)) red(luat, `dùng mã quyền "${k}" chưa khai ở ${DIR}/${k.split(':')[0]}.json`, `${rel(f)}:${i + 1}`);
      }
    }
  }
};
const code = (dir) => walk(path.join(ROOT, dir)).filter((p) => /\.(ts|tsx|mts)$/.test(p) && !/\.test\.|\.fixture\.|[\\/]test[\\/]/.test(p));
scan('P5', [...code('apps/api/src'), ...readdirSync(path.join(ROOT, 'modules')).flatMap((m) => code(`modules/${m}/api`))], 'API');
scan('P6', [...code('apps/web/src'), ...readdirSync(path.join(ROOT, 'modules')).flatMap((m) => code(`modules/${m}/web`))], 'Web');

// ---- P11 chỉ gác ở giao diện (cảnh báo): màn / nút ẩn theo quyền nhưng không route API / vòng đời nào chặn bằng mã đó
// [2026-12-26 03:08 PM Nguyễn Văn Thủy] HT12-CHUAN — khai là phải dùng ở MÁY CHỦ: ẩn nút không phải phân quyền (đóng góp)
// In / Xuất Excel chạy ở trình duyệt: nút print / export khai ở src/screens được gác chung (useInXuatMan) — không tính.
const inXuat = new Set(readdirSync(path.join(ROOT, 'apps/web/src/screens')).flatMap((f) => [...readFileSync(path.join(ROOT, 'apps/web/src/screens', f), 'utf8').matchAll(/^\s*(?:print|export): \{ permission: '([^']+)'/gm)].map((m) => m[1])));
const chiWeb = [];
for (const [k, noi] of usedBy) if (!inXuat.has(k) && !decl.get(k)?.p.screenOnly && [...noi].every((x) => x.startsWith('Web '))) chiWeb.push(k);
for (const [k, d] of decl) if (d.p.screenOnly && [...(usedBy.get(k) ?? [])].some((x) => !x.startsWith('Web '))) canh.push({ luat: 'P11', chu: `quyền "${k}" đã được máy chủ dùng — bỏ trường screenOnly`, noi: d.where });
if (argv.includes('--chi-web')) { for (const k of chiWeb.sort()) console.log(k, [...usedBy.get(k)].map((x) => x.slice(4)).join(' ')); process.exit(0); }
if (chiWeb.length) {
  const theoModule = {};
  for (const k of chiWeb) theoModule[k.split(':')[0]] = (theoModule[k.split(':')[0]] ?? 0) + 1;
  canh.push({ luat: 'P11', chu: `${chiWeb.length} quyền chỉ gác ở giao diện, máy chủ chưa chặn (${Object.entries(theoModule).map(([m, n]) => `${m} ${n}`).join(', ')}) — gắn perm('<mã>') vào route của màn đó`, noi: '' });
}

// ---- P7 quyền mồ côi
for (const [k, d] of decl) {
  if (usedBy.has(k)) { if (d.p.reservedFor) canh.push({ luat: 'P7', chu: `quyền "${k}" đã được dùng — bỏ trường reservedFor (${d.p.reservedFor})`, noi: d.where }); }
  else if (d.p.reservedFor) canh.push({ luat: 'P7', chu: `quyền "${k}" khai trước cho ${d.p.reservedFor}, chưa route / màn nào dùng`, noi: d.where });
  else red('P7', `quyền "${k}" khai mà không route / màn / vòng đời nào dùng — gắn vào route hoặc bỏ khai`, d.where);
}

// ---- P9 vai trò nền
// [2026-12-26 02:18 PM Nguyễn Văn Thủy] HT12-CHUAN — một tệp nền cho các vị trí: mã không trùng, quyền phải đã khai (đóng góp)
{
  const NEN = 'modules/phan-quyen/vai-tro-nen.json';
  const ma = new Set();
  for (const [i, v] of (rd(NEN).items ?? []).entries()) {
    const at = `${NEN} · ${v.code ?? `#${i}`}`;
    if (!/^vitri_[a-z0-9]+(_[a-z0-9]+)*$/.test(v.code ?? '')) red('P9', 'mã vai trò nền phải dạng vitri_<tên_không_dấu>', at);
    if (ma.has(v.code)) red('P9', `mã "${v.code}" khai hai lần`, at);
    ma.add(v.code);
    if (!v.label || !v.group) red('P9', 'thiếu label / group (tên vị trí và nhóm hiện ở HT12)', at);
    if (!Array.isArray(v.permissions)) { red('P9', 'thiếu permissions[] (danh sách mã quyền của vị trí)', at); continue; }
    for (const k of v.permissions) if (!decl.has(k) && !core.has(k)) red('P9', `mã quyền "${k}" chưa khai ở tệp quyền nào`, at);
  }
  // ---- P10 khai là phải có người dùng: mỗi quyền phải có ít nhất một vị trí nền nắm (trực tiếp, hoặc qua quyền lõi impliedBy mà vị trí có).
  // [2026-12-26 03:05 PM Nguyễn Văn Thủy] HT12-CHUAN — quyền không vị trí nào có = chỉ Chủ đơn vị làm được, thường là quên giao (đóng góp)
  //   Miễn: apiOnly (chỉ cấp cho khoá API / cầu nối), reservedFor (khai trước cho việc đang làm).
  const nam = new Set((rd(NEN).items ?? []).flatMap((v) => v.permissions ?? []));
  for (const [k, d] of decl) {
    if (nam.has(k) || d.p.apiOnly || d.p.reservedFor || (d.p.impliedBy && nam.has(d.p.impliedBy))) continue;
    red('P10', `quyền "${k}" chưa vị trí nền nào có — thêm vào vị trí phù hợp ở ${NEN} (chỉ cho khoá API thì ghi "apiOnly": true)`, d.where);
  }
}

// ---- P8 vết so với base
const vet = { base: BASE, them: [], sua: [], bo: [] };
const coBase = git('rev-parse', '--verify', '--quiet', BASE).status === 0;
const cu = new Map();
let baseCo = false;
if (coBase) {
  const ls = git('ls-tree', '--name-only', `${BASE}:${DIR}`);
  baseCo = ls.status === 0;
  for (const f of baseCo ? ls.stdout.split('\n').filter((x) => x.endsWith('.json') && !x.startsWith('_')) : []) {
    const r = git('show', `${BASE}:${DIR}/${f}`);
    // [2026-12-26 02:18 PM Nguyễn Văn Thủy] HT12-CHUAN — so vết bỏ qua roles (trường đã cấm ở P1): gỡ roles không tính là sửa nhóm (đóng góp)
    if (r.status === 0) for (const g of JSON.parse(r.stdout).groups ?? []) cu.set(`${f.replace(/\.json$/, '')}/${g.key}`, JSON.stringify({ ...g, permissions: (g.permissions ?? []).map(({ roles: _r, ...p }) => p) }));
  }
}
if (baseCo) {
  const now = new Map(groups.map((g) => { const { module, file: _f, ...x } = g; return [`${module}/${g.key}`, { g, s: JSON.stringify(x) }]; }));
  for (const [k, { g, s }] of now) { if (!cu.has(k)) vet.them.push(g); else if (cu.get(k) !== s) vet.sua.push(g); }
  for (const k of cu.keys()) if (!now.has(k)) vet.bo.push({ key: k });
  for (const g of [...vet.them, ...vet.sua]) {
    if (!g.owner?.technical) red('P8', 'nhóm thêm / sửa phải ghi owner.technical (người chịu trách nhiệm)', `${g.file} · ${g.key}`);
    if (config.requireApproval && !(g.approval?.by && g.approval?.date)) red('P8', 'đang bật ký duyệt: cần approval { by, date }', `${g.file} · ${g.key}`);
  }
  // [2026-12-26 06:43 PM Nguyễn Văn Thủy] HT12-CHUAN — gác cổng: quyền MỚI khai (chưa có ở base) mà máy chủ không dùng ⇒ CHẶN; quyền cũ chỉ cảnh báo (P11) để trả dần (đóng góp)
  // P12: vòng đời mới / vừa sửa vi phạm a, b ⇒ chặn; còn lại cảnh báo gộp
  // [2026-12-30 02:36 PM Nguyễn Văn Thủy] APPROVAL-FLOW — P12 chỉ xét nhóm có vòng đời mới / vừa đổi (sửa nhãn, action của quyền không tính) (đóng góp)
  const wfCu = (k) => { const s0 = cu.get(k); return s0 ? JSON.stringify(JSON.parse(s0).workflow ?? null) : null; };
  const moiSua = new Set([...vet.them, ...vet.sua].filter((g) => wfCu(`${g.module}/${g.key}`) !== JSON.stringify(g.workflow ?? null)).map((g) => `${g.module}/${g.key}`));
  for (const x of p12) if (x.chan && moiSua.has(x.key)) red('P12', x.chu, x.at);
  p12.splice(0, p12.length, ...p12.filter((x) => !(x.chan && moiSua.has(x.key))));
  const coTuTruoc = new Set([...cu.values()].flatMap((s) => (JSON.parse(s).permissions ?? []).map((p) => p.key)));
  for (const k of chiWeb) if (!coTuTruoc.has(k)) red('P11', `quyền mới "${k}" chỉ gác ở giao diện — máy chủ phải chặn bằng chính mã này (requirePermission / coMotTrong / route-guards / action), ẩn nút không phải phân quyền`, decl.get(k)?.where ?? '');
} else canh.push({ luat: 'P8', chu: coBase ? `${BASE} chưa có ${DIR} — lần đầu, bỏ qua vết` : `không có ref ${BASE} — bỏ qua vết (git fetch)`, noi: '' });

if (p12.length) {
  const dem = {}; for (const x of p12) { const m = x.key.split('/')[0]; dem[m] = (dem[m] ?? 0) + 1; }
  canh.push({ luat: 'P12', chu: `${p12.length} chỗ vòng đời chưa theo Trình duyệt (${Object.entries(dem).map(([m, n]) => `${m} ${n}`).join(', ')}) — Ghi nháp → Trình duyệt → Duyệt cuối, không Trả lại, không Huỷ sau duyệt cuối`, noi: '' });
}

// ---- in
const tong = { modules: files.length, groups: groups.length, permissions: decl.size, workflows: workflows.size };
if (JSON_OUT) {
  console.log(JSON.stringify({ ok: !loi.length, errors: loi, warnings: canh, changes: { base: BASE, added: vet.them.map((g) => `${g.module}/${g.key}`), changed: vet.sua.map((g) => `${g.module}/${g.key}`), removed: vet.bo.map((g) => g.key) }, totals: tong }, null, 2));
} else {
  console.log(`== Cổng quyền == ${tong.modules} module · ${tong.groups} nhóm · ${tong.permissions} quyền · ${tong.workflows} vòng đời`);
  if (baseCo) {
    console.log(`vết so với ${BASE}: thêm ${vet.them.length} · sửa ${vet.sua.length} · bỏ ${vet.bo.length}`);
    for (const [dau, ds] of [['+', vet.them], ['~', vet.sua]]) for (const g of ds.slice(0, 30)) console.log(`  ${dau} ${g.module}/${g.key} ${g.label} · ${g.owner?.technical || '(chưa ghi người phụ trách)'}`);
    for (const g of vet.bo.slice(0, 30)) console.log(`  - ${g.key}`);
  }
  for (const x of canh) console.log(`  ! ${x.luat} ${x.chu}${x.noi ? ` — ${x.noi}` : ''}`);
  for (const x of loi.slice(0, 80)) console.log(`  ✘ ${x.luat} ${x.chu}${x.noi ? ` — ${x.noi}` : ''}`);
  if (loi.length > 80) console.log(`  … còn ${loi.length - 80}`);
  console.log(loi.length ? `✘ cổng quyền: ${loi.length} lỗi — sửa ở ${DIR}/ (hướng dẫn docs/standard/phan-quyen/DANG-KY-CHUC-NANG.md)` : '✔ cổng quyền: đạt');
}
process.exit(loi.length ? 1 : 0);
