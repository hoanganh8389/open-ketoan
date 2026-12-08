#!/usr/bin/env node
// [2026-12-08 08:32 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-18 (NT-UAR-5): dựng bộ phát hành Open-Kế Toán độc lập — bộ cài không mã nguồn, ảnh Docker,
//   release-manifest.json, sbom.cdx.json, SHA256SUMS. Thiết kế: docs/phases/PHASE-045-UAR-05B-TACH-RUNTIME/B6-GOI-PHAT-HANH.md
//
//   node scripts/phat-hanh/dong-goi.mjs <bản> [thư mục ra] [--build] [--khong-anh] [--cho-phep-ban-khac]
//     <bản>        phải khớp "version" của package.json gốc (trừ --cho-phep-ban-khac: diễn tập nâng cấp giữa hai bản dựng từ cùng mã)
//     thư mục ra   mặc định dist-release/<bản>; phải trống hoặc chưa có
//     --build      docker build hai ảnh open-ketoan-{api,web}:<bản> kèm nhãn OCI version / revision trước khi lưu
//     --khong-anh  không lưu ảnh (test / xem thử bộ cài); manifest ghi noImages — bộ này KHÔNG cài được
//   Không ghi giờ vào manifest / SBOM; bộ cài đóng tar với giờ = giờ commit ⇒ cùng commit thì cùng sha256.
import { execFileSync, spawn } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGzip } from 'node:zlib';
import {
  IMAGES, KIT_DIRS, MANIFEST, MANIFEST_SCHEMA, SBOM, SUMS, buildSbom, checkRelease, imageFile, imageName, kitCompose, kitDir, kitFile,
  imageIdOfSave, migrations, sha256, sha256File, sumsText, tarGz,
} from './lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const pos = args.filter((a) => !a.startsWith('--'));
const ver = pos[0];
if (!ver || !/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(ver)) { console.error('Dùng: node scripts/phat-hanh/dong-goi.mjs <bản> [thư mục ra] [--build] [--khong-anh]'); process.exit(2); }
const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
if (pkg.version !== ver && !flag('--cho-phep-ban-khac')) { console.error(`Bản ${ver} ≠ "version" của package.json (${pkg.version}). Nâng package.json trước, hoặc --cho-phep-ban-khac khi diễn tập.`); process.exit(2); }
const out = path.resolve(pos[1] ?? path.join(ROOT, 'dist-release', ver));
if (existsSync(out) && readdirSync(out).length) { console.error(`Thư mục ra ${out} không trống`); process.exit(2); }
mkdirSync(out, { recursive: true });

const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();
const commit = git('rev-parse', 'HEAD');
const dirty = git('status', '--porcelain', '--untracked-files=no');
if (dirty && !flag('--cho-phep-ban-khac')) { console.error(`Cây làm việc có thay đổi chưa commit — bộ phát hành phải dựng từ đúng một commit:\n${dirty}`); process.exit(2); }
const mtime = Number(git('log', '-1', '--format=%ct'));
const read = (f) => readFileSync(path.join(ROOT, f));
const docker = (...a) => execFileSync('docker', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();

// ---------------------------------------------------------------- ảnh
const images = [];
if (!flag('--khong-anh')) {
  for (const [svc, df] of Object.entries(IMAGES)) {
    const name = imageName(svc, ver);
    if (flag('--build')) {
      console.log(`→ docker build ${name}`);
      execFileSync('docker', ['build', '-f', df, '-t', name, '--label', `org.opencontainers.image.version=${ver}`, '--label', `org.opencontainers.image.revision=${commit}`,
        '--label', 'org.opencontainers.image.title=open-ketoan-' + svc, '.'], { cwd: ROOT, stdio: 'inherit' });
    }
    try { docker('image', 'inspect', '--format', '{{.Id}}', name); } catch { console.error(`Chưa có ảnh ${name}: chạy kèm --build, hoặc docker build -f ${df} -t ${name} .`); process.exit(1); }
    const file = imageFile(svc, ver);
    console.log(`→ docker save ${name} → ${file}`);
    await new Promise((resolve, reject) => {
      const p = spawn('docker', ['save', name], { stdio: ['ignore', 'pipe', 'inherit'] });
      const w = createWriteStream(path.join(out, file));
      p.stdout.pipe(createGzip({ level: 6 })).pipe(w);
      w.on('finish', resolve); w.on('error', reject);
      p.on('exit', (c) => (c === 0 ? null : reject(new Error(`docker save thoát ${c}`))));
    });
    // [2026-12-08 09:24 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-18: image ID lấy từ bản lưu docker save, không từ inspect (kho containerd)
    // Image ID = digest cấu hình ghi trong bản lưu: là ID máy cài thấy sau docker load. Không lấy `docker image inspect .Id` —
    // kho ảnh containerd (Docker Desktop) trả digest danh sách manifest, khác ID sau khi nạp.
    const id = await imageIdOfSave(path.join(out, file));
    if (!id) { console.error(`${file}: không đọc được image ID trong bản lưu`); process.exit(1); }
    images.push({ service: svc, name, id, file, sha256: await sha256File(path.join(out, file)) });
  }
}

// ---------------------------------------------------------------- manifest (không giờ, không danh sách tệp đính kèm — phần đó thêm ở bản ngoài)
const coreUrl = pkg.dependencies?.['@bizcity/platform'] ?? JSON.parse(read('apps/api/package.json')).dependencies?.['@bizcity/platform'] ?? null;
const base = {
  schema: MANIFEST_SCHEMA, name: 'open-ketoan', version: ver, commit,
  core: { '@bizcity/platform': coreUrl },
  images: images.map(({ service, name, id, file, sha256: h }) => ({ service, name, id, file, sha256: h })),
  ...(images.length ? {} : { noImages: true }),
  migrations: migrations(path.join(ROOT, 'db/migrations')),
  install: { compose: 'docker-compose.yml', script: 'cai-dat.sh', upgrade: 'nang-cap.sh', health: '/api/v1/system/health/ready' },
};

// ---------------------------------------------------------------- bộ cài
const kitSrc = path.join(ROOT, 'scripts/phat-hanh/kit');
const kitEntries = [
  { name: 'docker-compose.yml', body: Buffer.from(kitCompose(read('docker-compose.yml').toString('utf8'), ver)) },
  { name: '.env.example', body: read('.env.example') },
  { name: 'cai-dat.sh', body: readFileSync(path.join(kitSrc, 'cai-dat.sh')), mode: 0o755 },
  { name: 'nang-cap.sh', body: readFileSync(path.join(kitSrc, 'nang-cap.sh')), mode: 0o755 },
  { name: 'scripts/sao-luu.sh', body: read('scripts/sao-luu.sh'), mode: 0o755 },
  { name: 'README.md', body: Buffer.from(readFileSync(path.join(kitSrc, 'README.md'), 'utf8').replaceAll('{{BAN}}', ver)) },
  { name: 'VERSION', body: Buffer.from(`${ver}\n`) },
];
const kitList = kitEntries.map((e) => ({ file: e.name, sha256: sha256(e.body) })).sort((a, b) => a.file.localeCompare(b.file));
const manifest = { ...base, kit: [...kitList, { file: MANIFEST, sha256: null }].sort((a, b) => a.file.localeCompare(b.file)) };
const root = kitDir(ver);
const tar = tarGz([
  { name: root, dir: true },
  ...KIT_DIRS.flatMap((d) => d.split('/').map((_, i, a) => ({ name: `${root}/${a.slice(0, i + 1).join('/')}`, dir: true }))),
  { name: `${root}/scripts`, dir: true },
  ...kitEntries.map((e) => ({ ...e, name: `${root}/${e.name}` })),
  { name: `${root}/${MANIFEST}`, body: Buffer.from(JSON.stringify(manifest, null, 2) + '\n') },
].filter((e, i, a) => a.findIndex((x) => x.name === e.name) === i), mtime);
writeFileSync(path.join(out, kitFile(ver)), tar);

// ---------------------------------------------------------------- SBOM
const lock = JSON.parse(read('package-lock.json').toString('utf8'));
writeFileSync(path.join(out, SBOM), JSON.stringify(buildSbom(lock, { name: 'open-ketoan', version: ver }), null, 2) + '\n');

// ---------------------------------------------------------------- manifest ngoài + SHA256SUMS
const files = [];
for (const f of [kitFile(ver), SBOM, ...images.map((i) => i.file)]) files.push({ file: f, sha256: await sha256File(path.join(out, f)) });
files.sort((a, b) => a.file.localeCompare(b.file));
writeFileSync(path.join(out, MANIFEST), JSON.stringify({ ...manifest, files }, null, 2) + '\n');
writeFileSync(path.join(out, SUMS), sumsText([...files, { file: MANIFEST, sha256: await sha256File(path.join(out, MANIFEST)) }]));

const r = await checkRelease(out, { lock });
for (const x of r.problems) console.error(`  ✗ ${x}`);
console.log(`${r.ok ? 'ĐẠT' : 'KHÔNG ĐẠT'} — bộ phát hành ${ver} ở ${out}${images.length ? '' : ' (không ảnh: không cài được, chỉ để xem / test)'}`);
process.exit(r.ok ? 0 : 1);
