// [2026-12-08 08:32 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-18 (NT-UAR-5): test bộ phát hành độc lập — dựng lại được (cùng sha256), compose bộ cài không còn build:,
//   kiem-goi bắt từng kiểu hỏng (sửa byte, thiếu tệp, tệp lạ, manifest lệch, SBOM thiếu gói), SBOM từ lock (bỏ dev / liên kết, phân giải lồng), đọc image ID của docker save.
//   Chạy: node --test scripts/phat-hanh/phat-hanh.test.mjs   (không cần Docker, không cần CSDL)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  MANIFEST, SBOM, SUMS, buildSbom, checkRelease, imageIdOfSave, kitCompose, kitDir, kitFile, readTarGz, runtimePurls, sha256, sha256File, sumsText, tarGz,
} from './lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TOOL = path.join(ROOT, 'scripts/phat-hanh/dong-goi.mjs');
const KIEM = path.join(ROOT, 'scripts/phat-hanh/kiem-goi.mjs');
const VER = '9.9.9-thu.1';
const tmp = (p) => mkdtempSync(path.join(tmpdir(), p));
const dong = (out) => spawnSync(process.execPath, [TOOL, VER, out, '--khong-anh', '--cho-phep-ban-khac'], { cwd: ROOT, encoding: 'utf8' });
const lock = JSON.parse(readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8'));

let A, B;
test('dựng hai lần từ cùng nguồn ⇒ cùng sha256 bộ cài, SBOM, manifest; kiem-goi ĐẠT', () => {
  A = tmp('okt-goi-a-'); B = tmp('okt-goi-b-');
  const ra = dong(A); assert.equal(ra.status, 0, ra.stdout + ra.stderr);
  const rb = dong(B); assert.equal(rb.status, 0, rb.stdout + rb.stderr);
  assert.equal(readFileSync(path.join(A, SUMS), 'utf8'), readFileSync(path.join(B, SUMS), 'utf8'));
  const k = spawnSync(process.execPath, [KIEM, A, '--json'], { encoding: 'utf8' });
  assert.equal(k.status, 0, k.stdout);
  assert.equal(JSON.parse(k.stdout).version, VER);
});

test('bộ cài: đủ tệp + thư mục chỗ gắn; compose dùng ảnh gắn bản, không còn build:; tệp .sh có quyền chạy và xuống dòng LF', () => {
  const e = readTarGz(path.join(A, kitFile(VER)));
  const names = e.map((x) => x.name);
  for (const f of ['docker-compose.yml', '.env.example', 'cai-dat.sh', 'nang-cap.sh', 'scripts/sao-luu.sh', 'README.md', 'VERSION', MANIFEST]) assert.ok(names.includes(`${kitDir(VER)}/${f}`), f);
  for (const d of ['db/seeds/', 'logs/', 'backups/']) assert.ok(names.includes(`${kitDir(VER)}/${d}`), d);
  const compose = e.find((x) => x.name.endsWith('/docker-compose.yml')).body.toString('utf8');
  assert.doesNotMatch(compose, /^\s+build:/m);
  assert.match(compose, new RegExp(`image: open-ketoan-api:${VER.replace(/\./g, '\\.')}`));
  assert.match(compose, new RegExp(`image: open-ketoan-web:${VER.replace(/\./g, '\\.')}`));
  for (const s of e.filter((x) => x.name.endsWith('.sh'))) {
    assert.equal(s.mode & 0o111, 0o111, `${s.name} phải có quyền chạy`);
    assert.ok(!s.body.includes('\r'), `${s.name} có CR — bash trên Linux sẽ hỏng`);
  }
  assert.match(e.find((x) => x.name.endsWith('/README.md')).body.toString('utf8'), new RegExp(`Open-Kế Toán ${VER.replace(/\./g, '\\.')}`));
});

const hong = async (sua) => {
  const d = tmp('okt-goi-hong-');
  execFileSync(process.platform === 'win32' ? 'cmd' : 'cp', process.platform === 'win32' ? ['/c', 'xcopy', '/e', '/q', '/y', A, d + '\\'] : ['-r', `${A}/.`, d]);
  await sua(d);
  const r = await checkRelease(d, { lock });
  rmSync(d, { recursive: true, force: true });
  return r;
};
const resum = async (d) => {
  const ls = readFileSync(path.join(d, SUMS), 'utf8').split('\n').filter(Boolean).map((l) => l.split(' *')[1]);
  writeFileSync(path.join(d, SUMS), sumsText(await Promise.all(ls.map(async (f) => ({ file: f, sha256: await sha256File(path.join(d, f)) })))));
};

test('kiem-goi bắt từng kiểu hỏng và nêu đúng tệp', async () => {
  let r = await hong((d) => appendFileSync(path.join(d, kitFile(VER)), 'x'));
  assert.ok(!r.ok && r.problems.some((p) => p.startsWith(`${kitFile(VER)}: sha256 không khớp`)), r.problems.join('\n'));
  r = await hong((d) => unlinkSync(path.join(d, SBOM)));
  assert.ok(r.problems.some((p) => p === `${SBOM}: có trong ${SUMS} nhưng thiếu tệp`), r.problems.join('\n'));
  r = await hong(async (d) => { writeFileSync(path.join(d, 'la.txt'), 'x'); appendFileSync(path.join(d, SUMS), `${sha256(Buffer.from('x'))} *la.txt\n`); });
  assert.ok(r.problems.some((p) => p === `la.txt: có trong ${SUMS} nhưng manifest không khai`), r.problems.join('\n'));
  r = await hong(async (d) => {
    const m = JSON.parse(readFileSync(path.join(d, MANIFEST), 'utf8')); m.commit = '0'.repeat(40);
    writeFileSync(path.join(d, MANIFEST), JSON.stringify(m, null, 2) + '\n'); await resum(d);
  });
  assert.ok(r.problems.includes('manifest trong bộ cài khác manifest đính kèm'), r.problems.join('\n'));
  r = await hong(async (d) => {
    const s = JSON.parse(readFileSync(path.join(d, SBOM), 'utf8')); const bo = s.components.shift();
    writeFileSync(path.join(d, SBOM), JSON.stringify(s)); await resum(d);
    const m = JSON.parse(readFileSync(path.join(d, MANIFEST), 'utf8')); m.files.find((f) => f.file === SBOM).sha256 = await sha256File(path.join(d, SBOM));
    writeFileSync(path.join(d, MANIFEST), JSON.stringify(m, null, 2) + '\n'); await resum(d);
    assert.ok(bo.purl);
  });
  assert.ok(r.problems.some((p) => /sbom\.cdx\.json: thiếu 1 gói chạy thật/.test(p)), r.problems.join('\n'));
});

test('SBOM: đủ mọi gói chạy thật của package-lock.json, không gói dev; mỗi thành phần có purl + băm', () => {
  const s = JSON.parse(readFileSync(path.join(A, SBOM), 'utf8'));
  assert.equal(s.bomFormat, 'CycloneDX'); assert.equal(s.specVersion, '1.5'); assert.equal(s.metadata.component.version, VER);
  const have = new Set(s.components.map((c) => c.purl));
  assert.deepEqual([...runtimePurls(lock)].filter((x) => !have.has(x)), []);
  const dev = Object.entries(lock.packages).find(([p, e]) => p.includes('node_modules/') && e.dev && !Object.values(lock.packages).some((x) => x !== e && !x.dev && x.version === e.version && x.name === e.name));
  if (dev) assert.ok(![...have].some((x) => x.endsWith(`/${dev[0].split('node_modules/').pop()}@${dev[1].version}`)), `gói dev ${dev[0]} lọt vào SBOM`);
  assert.ok(s.components.every((c) => c.purl.startsWith('pkg:npm/')));
  assert.ok(s.components.filter((c) => c.hashes).length > s.components.length * 0.9, 'phần lớn gói có băm integrity');
});

test('buildSbom trên lock nhỏ: bỏ dev / devOptional / liên kết workspace; phân giải node_modules lồng; đồ thị gốc → gói trực tiếp', () => {
  const l = { packages: {
    '': { dependencies: { a: '1' } },
    'apps/api': { dependencies: { b: '1', '@x/ws': '*' } },
    'node_modules/a': { version: '1.0.0', dependencies: { c: '1' }, integrity: `sha512-${Buffer.from('a').toString('base64')}`, license: 'MIT' },
    'node_modules/b': { version: '2.0.0', dependencies: { c: '2' } },
    'node_modules/b/node_modules/c': { version: '2.0.0' },
    'node_modules/c': { version: '1.0.0' },
    'node_modules/d': { version: '1.0.0', dev: true },
    'node_modules/e': { version: '1.0.0', devOptional: true },
    'node_modules/@x/ws': { resolved: 'packages/ws', link: true },
  } };
  const s = buildSbom(l, { name: 'okt', version: '1.0.0' });
  assert.deepEqual(s.components.map((c) => c.purl), ['pkg:npm/a@1.0.0', 'pkg:npm/b@2.0.0', 'pkg:npm/c@1.0.0', 'pkg:npm/c@2.0.0']);
  const dep = Object.fromEntries(s.dependencies.map((d) => [d.ref, d.dependsOn]));
  assert.deepEqual(dep['pkg:npm/okt@1.0.0'], ['pkg:npm/a@1.0.0', 'pkg:npm/b@2.0.0']);
  assert.deepEqual(dep['pkg:npm/a@1.0.0'], ['pkg:npm/c@1.0.0']);
  assert.deepEqual(dep['pkg:npm/b@2.0.0'], ['pkg:npm/c@2.0.0'], 'b dùng bản c lồng của nó');
  assert.deepEqual(s.components[0].licenses, [{ expression: 'MIT' }]);
  assert.equal(s.components[0].hashes[0].content, Buffer.from('a').toString('hex'));
  assert.equal(buildSbom({ packages: { 'node_modules/@s/p': { version: '1.0.0' } } }, { name: 'o', version: '1' }).components[0].purl, 'pkg:npm/%40s/p@1.0.0');
});

test('tarGz: cùng mục khác thứ tự ⇒ cùng byte; đọc lại đúng nội dung, quyền, thư mục', () => {
  const e = [{ name: 'g/b.sh', body: Buffer.from('echo b\n'), mode: 0o755 }, { name: 'g', dir: true }, { name: 'g/a.txt', body: Buffer.from('a') }];
  const x = tarGz(e, 1_700_000_000), y = tarGz([...e].reverse(), 1_700_000_000);
  assert.equal(sha256(x), sha256(y));
  assert.notEqual(sha256(x), sha256(tarGz(e, 1_700_000_001)), 'giờ là một phần của bản dựng');
  const d = tmp('okt-tar-'); writeFileSync(path.join(d, 't.tgz'), x);
  const r = readTarGz(path.join(d, 't.tgz'));
  assert.deepEqual(r.map((z) => [z.name, z.type, z.mode]), [['g/', '5', 0o755], ['g/a.txt', '0', 0o644], ['g/b.sh', '0', 0o755]]);
  assert.equal(r[2].body.toString(), 'echo b\n');
});

test('imageIdOfSave: đọc manifest.json của bản docker save (khuôn OCI blobs/ và khuôn cũ <id>.json)', async () => {
  const id = 'ab'.repeat(32);
  const d = tmp('okt-anh-');
  for (const [cfg, f] of [[`blobs/sha256/${id}`, 'oci.tgz'], [`${id}.json`, 'cu.tgz']]) {
    writeFileSync(path.join(d, f), tarGz([{ name: 'blobs/sha256/x', body: Buffer.alloc(3000, 1) }, { name: 'manifest.json', body: Buffer.from(JSON.stringify([{ Config: cfg, RepoTags: ['a:1'] }])) }], 0));
    assert.equal(await imageIdOfSave(path.join(d, f)), `sha256:${id}`, f);
  }
  writeFileSync(path.join(d, 'khong.tgz'), tarGz([{ name: 'x', body: Buffer.from('1') }], 0));
  assert.equal(await imageIdOfSave(path.join(d, 'khong.tgz')), null);
});

test('kitCompose: khuôn build lạ ⇒ báo lỗi, không lặng lẽ để lại build:', () => {
  assert.throws(() => kitCompose('services:\n  x:\n    build:\n      context: ./khac\n', '1.0.0'), /còn khối build:/);
  assert.throws(() => kitCompose('services:\n  x:\n    build:\n      context: .\n      dockerfile: docker/la.Dockerfile\n', '1.0.0'), /không biết ảnh/);
});

test('kịch bản trong bộ cài: bash -n không lỗi cú pháp', { skip: spawnSync('bash', ['--version']).status !== 0 && 'không có bash' }, () => {
  for (const f of ['cai-dat.sh', 'nang-cap.sh']) {
    const r = spawnSync('bash', ['-n', path.join(ROOT, 'scripts/phat-hanh/kit', f)], { encoding: 'utf8' });
    assert.equal(r.status, 0, `${f}: ${r.stderr}`);
  }
});
