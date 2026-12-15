// [2026-12-08 08:32 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-18 (NT-UAR-5): thư viện của bộ phát hành độc lập — tar / gzip tối thiểu, băm, SBOM CycloneDX
//   từ package-lock.json, manifest ketoan_release_manifest@1, phép kiểm bộ phát hành. Chỉ dùng thư viện có sẵn của Node (không thêm phụ thuộc).
//   Thiết kế: docs/phases/PHASE-045-UAR-05B-TACH-RUNTIME/B6-GOI-PHAT-HANH.md
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { createGunzip, gunzipSync, gzipSync } from 'node:zlib';

export const MANIFEST = 'release-manifest.json';
export const SUMS = 'SHA256SUMS';
export const SBOM = 'sbom.cdx.json';
export const MANIFEST_SCHEMA = 'ketoan_release_manifest@1';
/** Hai ảnh của bản cài: dịch vụ compose → tệp Dockerfile. db-migrate dùng chung ảnh api. */
export const IMAGES = { api: 'docker/api.Dockerfile', web: 'docker/web.Dockerfile' };
export const imageName = (svc, ver) => `open-ketoan-${svc}:${ver}`;
export const imageFile = (svc, ver) => `open-ketoan-${svc}-${ver}.image.tar.gz`;
export const kitDir = (ver) => `open-ketoan-${ver}`;
export const kitFile = (ver) => `${kitDir(ver)}.tar.gz`;
/** Tệp bắt buộc trong bộ cài (đường dẫn trong thư mục open-ketoan-<bản>/). */
export const KIT_FILES = ['docker-compose.yml', '.env.example', 'cai-dat.sh', 'nang-cap.sh', 'scripts/sao-luu.sh', 'README.md', MANIFEST];
export const KIT_DIRS = ['db/seeds', 'logs', 'backups'];

export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
export async function sha256File(file) {
  const h = createHash('sha256');
  for await (const c of createReadStream(file)) h.update(c);
  return h.digest('hex');
}

// ---------------------------------------------------------------- tar (ustar) + gzip, dựng lại được
const octal = (n, len) => n.toString(8).padStart(len - 1, '0') + '\0';
function header(name, size, mode, mtime, type) {
  if (Buffer.byteLength(name) > 100) throw new Error(`tên quá dài cho tar: ${name}`);
  const h = Buffer.alloc(512);
  h.write(name, 0, 'utf8');
  h.write(octal(mode, 8), 100); h.write(octal(0, 8), 108); h.write(octal(0, 8), 116);
  h.write(octal(size, 12), 124); h.write(octal(mtime, 12), 136);
  h.write('        ', 148); h.write(type, 156);
  h.write('ustar\0', 257); h.write('00', 263);
  let sum = 0; for (const b of h) sum += b;
  h.write(octal(sum, 7) + ' ', 148);
  return h;
}

/**
 * Tar + gzip một danh sách tệp. Thứ tự cố định (theo tên), giờ cố định (`mtime`, giây), chủ 0:0,
 * gzip không ghi tên / giờ và byte hệ điều hành đặt 3 ⇒ cùng đầu vào thì cùng byte trên mọi máy.
 * entries: [{ name, body?: Buffer, mode?: number, dir?: true }]
 */
export function tarGz(entries, mtime) {
  const parts = [];
  for (const e of [...entries].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    if (e.dir) { parts.push(header(e.name.replace(/\/?$/, '/'), 0, 0o755, mtime, '5')); continue; }
    const body = e.body ?? Buffer.alloc(0);
    parts.push(header(e.name, body.length, e.mode ?? 0o644, mtime, '0'), body, Buffer.alloc((512 - (body.length % 512)) % 512));
  }
  parts.push(Buffer.alloc(1024));
  const gz = gzipSync(Buffer.concat(parts), { level: 9 });
  gz[9] = 3; // byte OS của đầu gzip (không thuộc CRC): cố định "Unix"
  return gz;
}

function parseTar(tar, onEntry) {
  let longName = null;
  for (let off = 0; off + 512 <= tar.length;) {
    const h = tar.subarray(off, off + 512);
    if (h.every((b) => b === 0)) break;
    const str = (a, b) => h.subarray(a, b).toString('utf8').replace(/\0.*$/s, '');
    const size = parseInt(str(124, 136).trim() || '0', 8);
    const type = str(156, 157) || '0';
    const prefix = str(345, 500);
    let name = longName ?? (prefix ? `${prefix}/${str(0, 100)}` : str(0, 100));
    longName = null;
    const body = tar.subarray(off + 512, off + 512 + size);
    off += 512 + Math.ceil(size / 512) * 512;
    if (type === 'L') { longName = body.toString('utf8').replace(/\0.*$/s, ''); continue; }
    if (onEntry({ name, type, mode: parseInt(str(100, 108).trim() || '0', 8), body }) === false) return;
  }
}

/** Mọi mục trong .tar.gz: [{ name, type ('0' tệp, '5' thư mục), mode, body }]. */
export function readTarGz(file) {
  const out = [];
  parseTar(gunzipSync(readFileSync(file)), (e) => { out.push({ ...e, body: Buffer.from(e.body) }); });
  return out;
}

/**
 * Đọc một tệp trong .tar.gz rất lớn (ảnh `docker save`) mà không nạp cả tệp: giải nén theo dòng,
 * giữ bộ đệm tới khi gặp `inner`. Trả Buffer hoặc null.
 */
export function readOneFromTarGzStream(file, inner) {
  return new Promise((resolve, reject) => {
    let buf = Buffer.alloc(0);
    let need = 512, mode = 'header', name = '', size = 0, done = false;
    const gun = createGunzip();
    const finish = (v) => { if (!done) { done = true; resolve(v); src.destroy(); gun.destroy(); } };
    const src = createReadStream(file);
    src.on('error', reject); gun.on('error', (e) => (done ? null : reject(e)));
    gun.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      while (!done && buf.length >= need) {
        if (mode === 'header') {
          const h = buf.subarray(0, 512); buf = buf.subarray(512);
          if (h.every((b) => b === 0)) return finish(null);
          name = h.subarray(0, 100).toString('utf8').replace(/\0.*$/s, '');
          size = parseInt(h.subarray(124, 136).toString('utf8').replace(/\0.*$/s, '').trim() || '0', 8);
          mode = 'body'; need = Math.ceil(size / 512) * 512;
          if (name !== inner && need > 0) mode = 'skip';
          if (need === 0) { if (name === inner) return finish(Buffer.alloc(0)); mode = 'header'; need = 512; }
        } else {
          const body = buf.subarray(0, size); buf = buf.subarray(need);
          if (mode === 'body' && name === inner) return finish(Buffer.from(body));
          mode = 'header'; need = 512;
        }
      }
    });
    gun.on('end', () => finish(null));
    src.pipe(gun);
  });
}

/** Image ID (sha256:…) của ảnh trong tệp `docker save` đã gzip: đọc manifest.json của bản lưu. */
export async function imageIdOfSave(file) {
  const m = await readOneFromTarGzStream(file, 'manifest.json');
  if (!m) return null;
  const cfg = JSON.parse(m.toString('utf8'))?.[0]?.Config ?? '';
  const hex = /([0-9a-f]{64})(\.json)?$/.exec(cfg)?.[1];
  return hex ? `sha256:${hex}` : null;
}

// ---------------------------------------------------------------- SBOM CycloneDX 1.5 từ package-lock.json
const pkgName = (p, e) => e.name ?? p.slice(p.lastIndexOf('node_modules/') + 'node_modules/'.length);
const purl = (name, ver) => `pkg:npm/${name.startsWith('@') ? `%40${name.slice(1)}` : name}@${ver}`;
const runtime = (e) => !e.dev && !e.devOptional && !e.link;

/** Đường dẫn trong lock mà `dep` của gói tại `from` phân giải tới (theo luật node_modules lồng nhau). */
function resolveIn(pk, from, dep) {
  let base = from;
  for (;;) {
    const cand = base ? `${base}/node_modules/${dep}` : `node_modules/${dep}`;
    if (pk[cand]) return pk[cand].link ? null : cand;
    if (!base) return null;
    const i = base.lastIndexOf('/node_modules/');
    base = i >= 0 ? base.slice(0, i) : (base.startsWith('node_modules/') ? '' : '');
  }
}

/** SBOM: mọi gói chạy thật (không dev, không liên kết workspace), băm `integrity`, giấy phép, đồ thị phụ thuộc. Không ghi giờ. */
export function buildSbom(lock, { name, version }) {
  const pk = lock.packages ?? {};
  const byRef = new Map();
  const deps = new Map();
  const rootRef = purl(name, version);
  for (const [p, e] of Object.entries(pk)) {
    if (!p.includes('node_modules/') || !runtime(e) || !e.version) continue;
    const n = pkgName(p, e);
    const ref = purl(n, e.version);
    if (!byRef.has(ref)) {
      const c = { type: 'library', 'bom-ref': ref, name: n, version: e.version, purl: ref };
      if (e.license) c.licenses = [{ expression: String(e.license) }];
      const m = /^sha512-(.+)$/.exec(e.integrity ?? '');
      if (m) c.hashes = [{ alg: 'SHA-512', content: Buffer.from(m[1], 'base64').toString('hex') }];
      if (e.resolved) c.externalReferences = [{ type: 'distribution', url: e.resolved }];
      byRef.set(ref, c);
    }
    const set = deps.get(ref) ?? new Set();
    for (const d of Object.keys({ ...(e.dependencies ?? {}), ...(e.optionalDependencies ?? {}) })) {
      const to = resolveIn(pk, p, d);
      if (to && runtime(pk[to]) && pk[to].version) set.add(purl(pkgName(to, pk[to]), pk[to].version));
    }
    deps.set(ref, set);
  }
  // Gốc phụ thuộc trực tiếp vào gói chạy thật mà các workspace (apps/*, packages/*, modules/*) và gốc repo khai.
  const top = new Set();
  for (const [p, e] of Object.entries(pk)) {
    if (p.includes('node_modules/')) continue;
    for (const d of Object.keys({ ...(e.dependencies ?? {}), ...(e.optionalDependencies ?? {}) })) {
      const to = resolveIn(pk, p, d);
      if (to && runtime(pk[to]) && pk[to].version) top.add(purl(pkgName(to, pk[to]), pk[to].version));
    }
  }
  const components = [...byRef.values()].sort((a, b) => a['bom-ref'].localeCompare(b['bom-ref']));
  return {
    bomFormat: 'CycloneDX', specVersion: '1.5', version: 1,
    metadata: { component: { type: 'application', 'bom-ref': rootRef, name, version, purl: rootRef } },
    components,
    dependencies: [{ ref: rootRef, dependsOn: [...top].sort() },
      ...components.map((c) => ({ ref: c['bom-ref'], dependsOn: [...(deps.get(c['bom-ref']) ?? [])].sort() }))],
  };
}

/** Gói chạy thật của lock (để đối chiếu SBOM): tập purl. */
export function runtimePurls(lock) {
  const s = new Set();
  for (const [p, e] of Object.entries(lock.packages ?? {})) if (p.includes('node_modules/') && runtime(e) && e.version) s.add(purl(pkgName(p, e), e.version));
  return s;
}

// ---------------------------------------------------------------- migration, SHA256SUMS
export function migrations(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().map((file) => ({ file, sha256: sha256(readFileSync(path.join(dir, file))) }));
}
export const sumsText = (entries) => [...entries].sort((a, b) => a.file.localeCompare(b.file)).map((e) => `${e.sha256} *${e.file}`).join('\n') + '\n';
export function parseSums(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const m = /^([0-9a-f]{64}) [ *](.+)$/.exec(line);
    out.push(m ? { sha256: m[1], file: m[2] } : { bad: line });
  }
  return out;
}

// ---------------------------------------------------------------- compose của bộ cài
/** Compose của repo → compose của bộ cài: mỗi khối `build:` (context + dockerfile) thay bằng `image:` gắn bản. */
export function kitCompose(src, ver) {
  let out = src.replace(/^(\s+)build:\s*\n\1  context: \.\s*\n\1  dockerfile: (docker\/[a-z]+\.Dockerfile)\s*\n/gm, (_m, ind, df) => {
    const svc = Object.entries(IMAGES).find(([, f]) => f === df)?.[0];
    if (!svc) throw new Error(`compose: không biết ảnh cho ${df}`);
    return `${ind}image: ${imageName(svc, ver)}\n`;
  });
  if (/^\s+build:/m.test(out)) throw new Error('compose: còn khối build: chưa thay (khuôn khác context: . / dockerfile: docker/*.Dockerfile)');
  out = `# open-ketoan ${ver} — compose của bộ cài (sinh từ docker-compose.yml của repo bởi scripts/phat-hanh/dong-goi.mjs; không sửa tay)\n${out}`;
  return out;
}

// ---------------------------------------------------------------- kiểm bộ phát hành
/**
 * Kiểm một thư mục phát hành. opts.lock: package-lock.json để đối chiếu SBOM (khi kiểm trong repo); opts.skipImages: bỏ kiểm image ID.
 * Trả { ok, problems: string[], manifest }.
 */
export async function checkRelease(dir, opts = {}) {
  const problems = [];
  const p = (s) => problems.push(s);
  const at = (f) => path.join(dir, f);
  if (!existsSync(at(SUMS))) return { ok: false, problems: [`thiếu ${SUMS}`] };
  if (!existsSync(at(MANIFEST))) return { ok: false, problems: [`thiếu ${MANIFEST}`] };
  const sums = parseSums(readFileSync(at(SUMS), 'utf8'));
  for (const s of sums) if (s.bad) p(`${SUMS}: dòng sai khuôn "${s.bad}"`);
  const listed = new Map(sums.filter((s) => !s.bad).map((s) => [s.file, s.sha256]));
  for (const [f, h] of listed) {
    if (!existsSync(at(f))) { p(`${f}: có trong ${SUMS} nhưng thiếu tệp`); continue; }
    const got = await sha256File(at(f));
    if (got !== h) p(`${f}: sha256 không khớp ${SUMS} (${got.slice(0, 12)}… ≠ ${h.slice(0, 12)}…)`);
  }
  let manifest;
  try { manifest = JSON.parse(readFileSync(at(MANIFEST), 'utf8')); } catch (e) { return { ok: false, problems: [...problems, `${MANIFEST}: không đọc được (${e.message})`] }; }
  if (manifest.schema !== MANIFEST_SCHEMA) p(`${MANIFEST}: schema ${manifest.schema} ≠ ${MANIFEST_SCHEMA}`);
  const ver = manifest.version;
  if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(ver ?? '')) p(`${MANIFEST}: phiên bản "${ver}" sai khuôn`);
  for (const f of [MANIFEST, SBOM, kitFile(ver)]) if (!listed.has(f)) p(`${SUMS} thiếu ${f}`);
  for (const a of manifest.files ?? []) {
    if (!listed.has(a.file)) p(`${a.file}: manifest có nhưng ${SUMS} không có`);
    else if (listed.get(a.file) !== a.sha256) p(`${a.file}: sha256 trong manifest khác ${SUMS}`);
  }
  for (const f of listed.keys()) if (f !== MANIFEST && !(manifest.files ?? []).some((a) => a.file === f)) p(`${f}: có trong ${SUMS} nhưng manifest không khai`);
  // Bộ cài: đủ tệp, compose không còn build:, manifest bên trong trùng manifest ngoài
  let entries = null;
  if (existsSync(at(kitFile(ver)))) {
    try { entries = readTarGz(at(kitFile(ver))); } catch (e) { p(`${kitFile(ver)}: không giải nén được (${e.message})`); }
  }
  if (entries) {
    const names = new Set(entries.map((e) => e.name.replace(/\/$/, '')));
    const root = kitDir(ver);
    for (const f of KIT_FILES) if (!names.has(`${root}/${f}`)) p(`bộ cài thiếu ${root}/${f}`);
    for (const d of KIT_DIRS) if (!names.has(`${root}/${d}`)) p(`bộ cài thiếu thư mục ${root}/${d}`);
    const compose = entries.find((e) => e.name === `${root}/docker-compose.yml`)?.body.toString('utf8') ?? '';
    if (/^\s+build:/m.test(compose)) p('docker-compose.yml của bộ cài còn khối build:');
    for (const svc of Object.keys(IMAGES)) if (compose && !compose.includes(`image: ${imageName(svc, ver)}`)) p(`docker-compose.yml của bộ cài không dùng ảnh ${imageName(svc, ver)}`);
    const inner = entries.find((e) => e.name === `${root}/${MANIFEST}`)?.body;
    let innerMan = null;
    try { innerMan = inner ? JSON.parse(inner.toString('utf8')) : null; } catch { p(`bộ cài: ${MANIFEST} bên trong không đọc được`); }
    if (innerMan && JSON.stringify({ ...innerMan, files: undefined }) !== JSON.stringify({ ...manifest, files: undefined })) p('manifest trong bộ cài khác manifest đính kèm');
    for (const k of manifest.kit ?? []) {
      const e = entries.find((x) => x.name === `${root}/${k.file}`);
      if (!e) p(`bộ cài thiếu ${k.file} (manifest khai)`);
      else if (k.file !== MANIFEST && sha256(e.body) !== k.sha256) p(`bộ cài: ${k.file} khác sha256 manifest khai`);
    }
  }
  // Ảnh: tệp có, image ID trong bản lưu khớp manifest
  for (const im of manifest.images ?? []) {
    if (!existsSync(at(im.file))) { p(`thiếu ảnh ${im.file}`); continue; }
    if (opts.skipImages) continue;
    const id = await imageIdOfSave(at(im.file)).catch((e) => `lỗi đọc: ${e.message}`);
    if (id !== im.id) p(`${im.file}: image ID ${id} ≠ manifest ${im.id}`);
  }
  if ((manifest.images ?? []).length !== Object.keys(IMAGES).length && !manifest.noImages) p(`manifest khai ${(manifest.images ?? []).length} ảnh, cần ${Object.keys(IMAGES).length}`);
  // SBOM: đọc được; khi có lock thì đủ mọi gói chạy thật
  if (existsSync(at(SBOM))) {
    let sbom;
    try { sbom = JSON.parse(readFileSync(at(SBOM), 'utf8')); } catch { p(`${SBOM}: không đọc được`); }
    if (sbom) {
      if (sbom.bomFormat !== 'CycloneDX') p(`${SBOM}: không phải CycloneDX`);
      if (sbom.metadata?.component?.version !== ver) p(`${SBOM}: phiên bản ứng dụng ${sbom.metadata?.component?.version} ≠ ${ver}`);
      if (opts.lock) {
        const have = new Set((sbom.components ?? []).map((c) => c.purl));
        const miss = [...runtimePurls(opts.lock)].filter((x) => !have.has(x));
        if (miss.length) p(`${SBOM}: thiếu ${miss.length} gói chạy thật của package-lock.json (vd ${miss.slice(0, 3).join(', ')})`);
      }
    }
  }
  return { ok: problems.length === 0, problems, manifest };
}

export const fileSize = (f) => statSync(f).size;
