/** Khai báo module nhân sự khớp mã: bảng, cổng, ghim thư viện, chạy được khi máy chủ không có sổ kế toán (APR100 B1, B3). */
// [2026-12-31 12:52 PM Johnny Chu - Chu Hoàng Anh] APR100-B1/B3 — PM-01, PM-02, PM-03, PM-08: đỏ trên khai báo cũ (thiếu 5 bảng, không ghim thư viện, không khai suy giảm)
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { manifestFieldErrors } from '@bizcity/module-sdk';
import { planModules } from '@bizcity/platform/core/module-plan';
import { LEDGER } from '@ketoan/ledger-port';
import { APPROVAL } from '@ketoan/ledger-port/approval';

const DIR = fileURLToPath(new URL('./', import.meta.url));
const json = (f: string) => JSON.parse(readFileSync(path.join(DIR, f), 'utf8'));
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = path.join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const manifest = json('bizcity.module.json');
const lib = json('../../libraries/vn.tham-so-phap-ly/library.json');
const text = (sub: string, ext: string) => walk(path.join(DIR, sub)).filter((f) => f.endsWith(ext)).map((f) => readFileSync(f, 'utf8')).join('\n');

/** Năng lực nền do lõi tự có: mọi năng lực manifest cần, trừ phần sổ. Lõi 0.9.18 chưa tự khai các năng lực này ở hostDescription(). */
const CORE = manifest.requires.capabilities.filter((c: string) => !c.startsWith('ledger.'));
const host = (ports: string[], over = {}) => ({ capabilities: CORE, ports, libraries: new Map([[lib.id, { version: lib.version, contentHash: lib.contentHash }]]), ...over });
const plan = (ports: string[], over = {}) => planModules([{ manifest }], host(ports, over));

describe('khai báo module nhân sự', () => {
  it('bảng khai = bảng migration tạo; mọi bảng mã đụng tới đều đã khai', () => {
    const sqlText = text('migrations', '.sql');
    const created = new Set([...sqlText.matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:mod_nhan_su\.)?([a-z_0-9]+)\s*\(/gi)].map((m) => m[1]));
    const used = new Set([...text('api', '.ts').matchAll(/mod_nhan_su\.([a-z][a-z0-9_]*[a-z0-9])\b(?!_)/g)].map((m) => m[1]));
    const declared: string[] = manifest.data.tables;
    expect(new Set(declared).size).toBe(declared.length);
    expect([...created].sort()).toEqual([...declared].sort());
    expect([...used].filter((t) => !declared.includes(t!))).toEqual([]);
  });

  it('thư viện pháp lý ghim đúng bản đang có trong kho; host có bản khác thì không cài', () => {
    expect(manifest.libraries).toEqual([{ id: lib.id, at: 'docDate', required: true, version: lib.version, contentHash: lib.contentHash }]);
    const other = new Map([[lib.id, { version: lib.version, contentHash: `sha256:${'0'.repeat(64)}` }]]);
    expect(plan([LEDGER.name, APPROVAL.name], { libraries: other }).errors.join()).toMatch(/LIBRARY_PIN_MISMATCH/);
    expect(plan([LEDGER.name, APPROVAL.name], { libraries: new Map() }).errors.join()).toMatch(/LIBRARY_MISSING/);
  });

  it('các trường 1.8 của manifest hợp lệ; cổng sổ khai đúng tên và gói mang cổng nằm trong dependencies', () => {
    expect(manifestFieldErrors(manifest)).toEqual([]);
    expect(manifest.ports.requires.map((p: { name: string }) => p.name)).toEqual([LEDGER.name, APPROVAL.name]);
    // mọi cổng mã gọi (ctx.port(X)) đều nằm trong khai báo
    expect([...new Set([...text('api', '.ts').matchAll(/ctx\.port\((\w+)\)/g)].map((m) => m[1]))].sort()).toEqual(['APPROVAL', 'LEDGER']);
    expect(json('package.json').dependencies['@ketoan/ledger-port']).toBe(json('../../packages/ledger-port/package.json').version);
  });

  it('có sổ: cài đủ, không suy giảm. Không có sổ: vẫn cài, phần sổ bị chặn', () => {
    const co = plan([LEDGER.name, APPROVAL.name]);
    expect([co.errors, co.order.length, co.degraded]).toEqual([[], 1, []]);
    const khong = plan([APPROVAL.name]);
    expect([khong.errors, khong.order.length]).toEqual([[], 1]);
    expect(khong.degraded[0]!.reasons.map((r) => `${r.need}:${r.mode}`).sort()).toEqual(['ledger.cancel:block', 'ledger.query:block', 'ledger.submit:block', 'ledger:block']);
    // cổng duyệt là bắt buộc: duyệt hợp đồng, bảng lương hỏi số cấp ở đây — thiếu thì từ chối cài, không âm thầm bỏ cấp duyệt
    expect(plan([LEDGER.name]).errors.join()).toMatch(/cần cổng "approval".*CAPABILITY_MISSING/);
  });
});
