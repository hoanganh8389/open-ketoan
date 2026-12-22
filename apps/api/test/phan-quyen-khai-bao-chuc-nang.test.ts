/**
 * [2026-12-21 10:20 PM Nguyễn Văn Thủy] HT12-CHUAN — P0-4 / K7: kiểm khai báo chức năng (docs/dac-ta-nghiep-vu/khong-gian-lam-viec/CHUAN-KHAI-BAO-CHUC-NANG.md) (đóng góp)
 *
 * 1. Mỗi `extensions.screens[]` (phân hệ cũ + module mới) đúng chuẩn: khoá duy nhất toàn hệ thống, có `xem`, quyền khai ở `permissions[]`
 *    của CHÍNH manifest đó, đúng tiền tố module, `kind` thuộc danh sách, báo cáo chỉ có thao tác loại `xuat` (kéo theo reports:read).
 * 2. Mọi đường dẫn trên menu đều có khai báo (hoặc quyền ở menu, hoặc ngoại lệ có lý do) — chạy `modules/phan-quyen/test/kiem-ke-quyen.mjs --kiem`.
 *    Thêm màn mới mà quên khai báo → đỏ ngay ở đây.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const KINDS = ['chung-tu', 'bao-cao', 'danh-muc', 'tien-ich', 'thiet-lap', 'bieu-do'];

interface Op { permission: string; label: string; kind: string }
interface Screen { key: string; label: string; path?: string; kind?: string; operations: Record<string, Op> }
interface Manifest { key: string; permissions?: { key: string }[]; extensions?: { screens?: Screen[] } }

const manifests = (): { file: string; m: Manifest }[] => [
  ...readdirSync(path.join(ROOT, 'apps/api/src/phan-he')).map((d) => path.join(ROOT, 'apps/api/src/phan-he', d, 'bizcity.module.json')),
  ...readdirSync(path.join(ROOT, 'modules')).map((d) => path.join(ROOT, 'modules', d, 'bizcity.module.json')),
].filter(existsSync).map((file) => ({ file: path.relative(ROOT, file), m: JSON.parse(readFileSync(file, 'utf8')) as Manifest }));

describe('Khai báo chức năng (extensions.screens[])', () => {
  it('đúng chuẩn trong từng manifest', () => {
    const loi: string[] = [];
    const keys = new Map<string, string>();
    for (const { file, m } of manifests()) {
      const perms = new Set((m.permissions ?? []).map((p) => p.key));
      for (const s of m.extensions?.screens ?? []) {
        if (keys.has(s.key)) loi.push(`${file}: chức năng ${s.key} trùng với ${keys.get(s.key)}`);
        keys.set(s.key, file);
        if (!s.operations.xem) loi.push(`${file}: ${s.key} thiếu thao tác xem`);
        if (s.kind && !KINDS.includes(s.kind)) loi.push(`${file}: ${s.key} kind "${s.kind}" lạ`);
        for (const [k, o] of Object.entries(s.operations)) {
          if (!perms.has(o.permission)) loi.push(`${file}: ${s.key}.${k} trỏ quyền ${o.permission} chưa khai ở permissions[]`);
          if (!o.permission.startsWith(`${m.key}:`)) loi.push(`${file}: ${s.key}.${k} quyền ${o.permission} sai tiền tố ${m.key}:`);
          if (s.kind === 'bao-cao' && o.kind !== 'xuat') loi.push(`${file}: báo cáo ${s.key}.${k} phải có kind "xuat" (kéo theo reports:read)`);
        }
      }
    }
    expect(loi).toEqual([]);
  });

  it('mọi đường dẫn menu đều đã khai báo quyền (modules/phan-quyen/test/kiem-ke-quyen.mjs --kiem)', () => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'modules/phan-quyen/test/kiem-ke-quyen.mjs'), '--kiem'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 });
    expect(r.status, `${r.stdout?.slice(-3000)}\n${r.stderr?.slice(-2000)}`).toBe(0);
  }, 300_000);
});
