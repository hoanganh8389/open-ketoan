// [2026-12-13 01:35 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-8 lát 3c-2a: sao lưu bằng hàm của lõi, kể cả khi đang có người ghi.
//   Cần TEST_PG_CONTAINER = container PostgreSQL của CSDL test (chạy pg_dump trong đó). Không có ⇒ SKIP, không phải đạt.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chaySaoLuu, docThamSo } from '../src/cli/sao-luu.js';
import { db } from '../src/db/client.js';
// @ts-expect-error tệp công cụ thử viết bằng JS thuần (tiến trình con nạp trực tiếp)
import congCu, { coCongCu } from './fixtures/docker-pg-tools.mjs';

const TOOLS = fileURLToPath(new URL('./fixtures/docker-pg-tools.mjs', import.meta.url));
const thu = mkdtempSync(path.join(tmpdir(), 'okt-sao-luu-'));

describe('sao lưu bằng lõi — tham số', () => {
  it('lệnh lạ, thiếu tệp, số bản giữ sai ⇒ dùng sai', () => {
    expect(() => docThamSo(['xoa'], {})).toThrow(/tao \| kiem/);
    expect(() => docThamSo(['kiem'], {})).toThrow(/đúng một tệp/);
    expect(() => docThamSo(['tao', '--giu', '0'], {})).toThrow(/từ 1/);
    expect(() => docThamSo(['tao', '--dir'], {})).toThrow(/cần giá trị/);
    expect(docThamSo(['tao'], { BACKUP_DIR: thu, BACKUP_KEEP: '3' })).toMatchObject({ dir: path.resolve(thu), giu: 3 });
  });
});

describe.skipIf(!coCongCu())('sao lưu bằng lõi — chạy thật', () => {
  beforeAll(async () => {
    await sql`CREATE SCHEMA thu_sao_luu`.execute(db);
    await sql`CREATE TABLE thu_sao_luu.dong (id int PRIMARY KEY)`.execute(db);
    await sql`INSERT INTO thu_sao_luu.dong SELECT generate_series(1, 5)`.execute(db);
  });
  afterAll(async () => {
    await sql`DROP SCHEMA IF EXISTS thu_sao_luu CASCADE`.execute(db);
    rmSync(thu, { recursive: true, force: true });
  });

  it('đang có người ghi vẫn tạo được; bản sao kiểm đạt, khôi phục thử khớp số dòng; tệp bị sửa thì bị từ chối', { timeout: 600_000 }, async () => {
    const ghiChen = { ...congCu, dumpAt: async (c: string, f: string, s: string) => { await sql`INSERT INTO thu_sao_luu.dong VALUES (6)`.execute(db); await congCu.dumpAt(c, f, s); } };
    const tao = await chaySaoLuu(['tao', '--dir', thu], { tools: ghiChen });
    const tep = String(tao.tep);
    expect(path.basename(tep)).toMatch(/^ketoan-\d{8}-\d{6}\.dump$/);
    const manifest = JSON.parse(readFileSync(`${tep}.manifest.json`, 'utf8'));
    expect(manifest.rows['thu_sao_luu.dong']).toBe(5);

    const kiem = await chaySaoLuu(['kiem', '--moi-nhat', '--dir', thu]);
    expect(kiem).toMatchObject({ tep, dong: tao.dong, bang: tao.bang });

    const kp = await chaySaoLuu(['khoi-phuc-thu', tep], { toolsModule: TOOLS });
    expect(kp).toMatchObject({ dong: tao.dong, bang: tao.bang, daXoaCsdlTam: true });

    const hong = path.join(thu, 'hong.dump');
    const buf = readFileSync(tep); buf[Math.floor(buf.length / 2)]! ^= 0xff;
    writeFileSync(hong, buf);
    writeFileSync(`${hong}.manifest.json`, readFileSync(`${tep}.manifest.json`));
    await expect(chaySaoLuu(['kiem', hong])).rejects.toMatchObject({ code: 'UAR_BACKUP_INVALID' });
  });
});
