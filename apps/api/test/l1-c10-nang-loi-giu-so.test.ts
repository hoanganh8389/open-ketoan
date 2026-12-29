// [2026-12-26 11:40 PM Johnny Chu - Chu Hoàng Anh] L1-C10 — chữ ca theo chủ chốt Q-L1-C10 (a): nâng lõi không làm đỏ thêm ca, lịch sử sổ không đổi
/**
 * L1-C10 "Nâng lõi không làm đỏ thêm ca nào so với main ngay trước khi nâng; lịch sử sổ không đổi".
 *   - Phần "không đỏ thêm" đo bằng bộ đầy đủ (G0-NEN-DO.md §4): lượt trên commit nâng lõi 0.9.15 so với nền lõi 0.9.14.
 *   - Phần "lịch sử sổ không đổi" đo ở đây, trên CSDL thật: sổ có bút toán ghi qua cửa nạp `/api/v1/documents`, chạy lại
 *     migration của lõi đang ghim (bước nâng lõi trên CSDL đang chạy) ⇒ không áp lại migration nào, mọi dòng sổ giữ nguyên từng byte.
 */
import { readFileSync } from 'node:fs';
import { sql } from 'kysely';
import { beforeAll, describe, expect, it } from 'vitest';
import { runMigrations } from '@bizcity/platform/db/migrate';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { bill, chuanBi, so, tenantIdOf } from './bl-30-khung.js';

let A: TestCtx; let tenantA = '';

/** Dấu vân tay sổ của đơn vị: số dòng + md5 toàn bộ cột của bút toán và dòng sổ, theo id. */
async function vanTaySo(tenant: string) {
  const r = await sql<{ e: string; l: string; me: string | null; ml: string | null }>`
    SELECT (SELECT count(*) FROM ledger_entries WHERE tenant_id = ${tenant}) AS e,
           (SELECT count(*) FROM ledger_lines l JOIN ledger_entries le ON le.id = l.entry_id WHERE le.tenant_id = ${tenant}) AS l,
           (SELECT md5(string_agg(row_to_json(le)::text, '|' ORDER BY le.id)) FROM ledger_entries le WHERE le.tenant_id = ${tenant}) AS me,
           (SELECT md5(string_agg(row_to_json(l)::text, '|' ORDER BY l.id)) FROM ledger_lines l JOIN ledger_entries le ON le.id = l.entry_id
              WHERE le.tenant_id = ${tenant}) AS ml`.execute(db);
  return r.rows[0]!;
}
const soMigration = async () => Number((await sql<{ n: string }>`SELECT count(*)::text AS n FROM schema_migrations`.execute(db)).rows[0]!.n);

beforeAll(async () => {
  A = await setupTenant(); tenantA = await tenantIdOf(A); await chuanBi(A, tenantA);
  // Ghi sổ ngay (như đơn vị đã chọn "ngay"), để sổ có bút toán thật trước bước nâng lõi.
  await sql`UPDATE tenants SET settings = jsonb_set(settings, '{pos}', coalesce(settings->'pos', '{}'::jsonb) || '{"posting_mode": "ngay"}'::jsonb) WHERE id = ${tenantA}`.execute(db);
  for (const n of [1, 2, 3]) {
    const r = await call(A, 'POST', '/api/v1/documents', bill(n, { total: 100000 * n }));
    expect(r.body.data?.status, JSON.stringify(r.body).slice(0, 600)).toBe('posted');
  }
});

describe('L1-C10 · nâng lõi giữ lịch sử sổ (CSDL thật)', () => {
  it('L1-C10: lõi chạy trong test đúng bản đang ghim ở package.json gốc', () => {
    const goc = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')) as { dependencies: Record<string, string> };
    const ghim = /\/v(\d+\.\d+\.\d+)\//.exec(goc.dependencies['@bizcity/platform'] ?? '')?.[1];
    const chay = (JSON.parse(readFileSync(new URL('../../../node_modules/@bizcity/platform/package.json', import.meta.url), 'utf8')) as { version: string }).version;
    expect(ghim, 'package.json gốc phải ghim @bizcity/platform theo bản phát hành').toMatch(/^\d+\.\d+\.\d+$/);
    expect(chay).toBe(ghim);
  });

  it('L1-C10: chạy lại migration của lõi đang ghim trên CSDL có sổ ⇒ không áp lại gì, sổ giữ nguyên từng byte', async () => {
    const truoc = await vanTaySo(tenantA);
    const tongTruoc = await so(tenantA);
    expect(tongTruoc.entries).toBeGreaterThanOrEqual(3);
    expect(tongTruoc.revenue).toBeGreaterThan(0);
    const migTruoc = await soMigration();

    const apLan1 = await runMigrations(() => {});
    const apLan2 = await runMigrations(() => {});
    expect(apLan1, 'CSDL đã ở bản mới nhất: không migration nào được áp lại').toEqual([]);
    expect(apLan2).toEqual([]);

    expect(await soMigration()).toBe(migTruoc);
    expect(await vanTaySo(tenantA)).toEqual(truoc);
    expect(await so(tenantA)).toEqual(tongTruoc);
  });
});
