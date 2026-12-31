#!/usr/bin/env node
// @bizcity-layer P scripts
// [2026-12-31 05:59 PM Johnny Chu - Chu Hoàng Anh] APR100-C1 — đóng gói module cài được trên host khác, không sửa mã module
// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
/**
 * Đóng gói phần máy chủ của một module thành gói cài được trên host Open Backend khác (APR100 C1).
 *   node scripts/dong-goi-module.mjs <khoá> --ra <thư mục> --cli <packages/cli của open-backend>
 * Cần dựng trước: `npm run build` ở packages/ledger-port và ở module.
 * Gói gồm manifest, dist (chỉ .js), migrations, settings.registry.json, package.json gọn, module.mjs (bộ cài của lõi nạp tệp này).
 * @ketoan/ledger-port là gói riêng của repo này, host khác không có ⇒ chép vào vendor/ và đổi đường nạp. Khoá cổng so theo tên nên bản chép vẫn khớp cổng của host.
 * CHƯA gồm web/ (màn hình dùng @ketoan/ui-kit do vỏ web của open-ketoan lắp). Thư viện khai ở manifest chép riêng sang <ra>/libraries.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VENDOR = [{ name: '@ketoan/ledger-port', dist: path.join(ROOT, 'packages/ledger-port/dist') }];
const chiJs = (s) => !/\.(ts|map|tsbuildinfo)$/.test(s);

const [key, ...rest] = process.argv.slice(2);
const co = (n) => { const i = rest.indexOf(`--${n}`); return i < 0 ? undefined : rest[i + 1]; };
const ra = co('ra'); const cli = co('cli');
if (!/^[a-z][a-z0-9-]*$/.test(key ?? '') || !ra || !cli) { console.error('Dùng: node scripts/dong-goi-module.mjs <khoá> --ra <thư mục> --cli <packages/cli của open-backend>'); process.exit(2); }
const mod = path.join(ROOT, 'modules', key);
for (const p of [path.join(mod, 'dist/api/index.js'), ...VENDOR.map((v) => v.dist)]) if (!existsSync(p)) { console.error(`Thiếu ${path.relative(ROOT, p)} — chạy npm run build trước`); process.exit(1); }

const out = path.resolve(ra);
const tam = path.join(out, '.tam');
rmSync(tam, { recursive: true, force: true });
mkdirSync(tam, { recursive: true });
for (const f of ['bizcity.module.json', 'settings.registry.json', 'migrations']) if (existsSync(path.join(mod, f))) cpSync(path.join(mod, f), path.join(tam, f), { recursive: true });
// Tệp quyền + vòng đời duyệt nằm ở module phan-quyen; mã dựng đọc '../../phan-quyen/permissions/<khoá>.json' tính từ dist/api ⇒ đặt ngay trong gói.
const quyen = path.join('phan-quyen/permissions', `${key}.json`);
if (existsSync(path.join(ROOT, 'modules', quyen))) cpSync(path.join(ROOT, 'modules', quyen), path.join(tam, quyen));
cpSync(path.join(mod, 'dist'), path.join(tam, 'dist'), { recursive: true, filter: chiJs });
// Host của open-ketoan tự chạy migration; bộ cài của lõi chạy theo trường migrations của module.
writeFileSync(path.join(tam, 'module.mjs'), `import { fileURLToPath } from 'node:url';
import def from './dist/api/index.js';
export default { ...def, migrations: new URL('./migrations/', import.meta.url), dir: fileURLToPath(new URL('.', import.meta.url)) };
`);

const manifest = JSON.parse(readFileSync(path.join(mod, 'bizcity.module.json'), 'utf8'));
const pkg = JSON.parse(readFileSync(path.join(mod, 'package.json'), 'utf8'));
writeFileSync(path.join(tam, 'package.json'), `${JSON.stringify({ name: pkg.name, version: pkg.version, type: 'module', license: 'GPL-2.0-or-later', peerDependencies: pkg.peerDependencies }, null, 2)}\n`);

const js = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? js(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []));
for (const v of VENDOR) {
  const dich = path.join(tam, 'vendor', v.name.split('/')[1]);
  let dung = 0;
  for (const f of js(path.join(tam, 'dist'))) {
    const cu = readFileSync(f, 'utf8');
    const moi = cu.replace(new RegExp(`(from\\s+|import\\s*\\(?\\s*)(['"])${v.name}(/[a-z-]+)?\\2`, 'g'), (_, a, q, sub) => {
      dung += 1;
      const rel = path.relative(path.dirname(f), path.join(dich, `${sub ? sub.slice(1) : 'index'}.js`)).split(path.sep).join('/');
      return `${a}${q}${rel.startsWith('.') ? rel : `./${rel}`}${q}`;
    });
    if (moi !== cu) writeFileSync(f, moi);
  }
  if (!dung) continue;
  cpSync(v.dist, dich, { recursive: true, filter: chiJs });
  // zod của host nằm sau SDK công khai: gói module không được đòi host cài thêm zod.
  for (const f of js(dich)) writeFileSync(f, readFileSync(f, 'utf8').replace(/import \{ z \} from ['"]zod['"]/g, "import { z } from '@bizcity/module-sdk'"));
}
const sot = js(tam).filter((f) => /from\s+['"](@ketoan\/|zod['"])/.test(readFileSync(f, 'utf8')));
if (sot.length) { console.error(`Còn nạp gói host không có (@ketoan/*, zod): ${sot.map((f) => path.relative(tam, f)).join(', ')}`); process.exit(1); }

const { packModule } = await import(pathToFileURL(path.join(path.resolve(cli), 'src/module-pack.mjs')).href);
const commit = execFileSync('git', ['-C', ROOT, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const r = packModule(tam, { out, sourceCommit: commit });
if (r.errors.length) { console.error(r.errors.join('\n')); process.exit(1); }
for (const l of manifest.libraries ?? []) cpSync(path.join(ROOT, 'libraries', l.id, 'library.json'), path.join(out, 'libraries', l.id, 'library.json'));
rmSync(tam, { recursive: true, force: true });
console.log(`${r.artifact.file} · ${r.files} tệp · ${r.artifact.sha256}`);
