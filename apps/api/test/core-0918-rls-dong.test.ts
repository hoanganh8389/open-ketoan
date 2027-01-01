// [2026-12-28 11:03 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — RLS lõi đóng khi thiếu đơn vị: canh các đường của app chạy NGOÀI yêu cầu
/**
 * Từ lõi 0.9.18, kết nối không gắn đơn vị không thấy và không ghi được dòng của đơn vị nào. Đường chạy ngoài yêu cầu mà quên gắn đơn vị
 * thì không báo lỗi khi đọc (chỉ ra 0 dòng), nên phải canh bằng kết quả thật. Mã sản phẩm ở đây dùng pool thật; chỉ câu đối chiếu dùng
 * kết nối kiểm tra (test/db-kiem.ts).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { metrics } from '@bizcity/platform/core/metrics';
import { db as dbSanPham } from '@bizcity/platform/db/client';
import { collectLedgerMetrics } from '@ketoan/kernel/modules/ledger/ledger.metrics';
import { collectTenantMetrics } from '@ketoan/kernel/modules/documents/posting.metrics';
import { db } from '../src/db/client.js';
import { env } from '../src/config/env.js';
import { dongBoNenMoiDonVi, vaiTroNen } from '../src/modules/access/tenant-role.service.js';
import { call, saleDoc, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let tenantId = '';
beforeAll(async () => {
  ctx = await setupTenant();
  tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  expect((await call(ctx, 'POST', '/api/v1/documents', saleDoc())).body.data.status).toBe('posted');
});
afterAll(async () => { await ctx.app.close(); });

describe.runIf(!!env.DB_SET_ROLE)('Lõi 0.9.18 — RLS đóng, app vẫn chạy đủ (vai trò ketoan_app)', () => {
  it('hàm RLS trên CSDL đã nâng là bản đóng: pool của sản phẩm không gắn đơn vị thấy 0 dòng', async () => {
    expect((await sql<{ v: boolean }>`SELECT bizcity_tenant_visible(${tenantId}::bigint) AS v`.execute(dbSanPham)).rows[0]!.v).toBe(false);
    expect(await dbSanPham.selectFrom('ledger_entries').select('id').where('tenant_id', '=', tenantId).execute()).toEqual([]);
  });

  it('tạo đơn vị (seed): trigger của bảng tenants ghi đủ đơn vị tính và loại kho', async () => {
    const dem = async (bang: 'unit_names' | 'warehouse_types') =>
      Number((await sql<{ n: string }>`SELECT count(*) AS n FROM ${sql.table(bang)} WHERE tenant_id = ${tenantId}`.execute(db)).rows[0]!.n);
    expect(await dem('unit_names')).toBeGreaterThan(0);
    expect(await dem('warehouse_types')).toBeGreaterThan(0);
  });

  // [2026-12-31 06:55 PM Johnny Chu - Chu Hoàng Anh] VAI-TRO-NEN-DUYET — đơn vị đang dùng không tự đổi quyền; chỉ đơn vị chưa có vai trò nền mới được tạo lúc khởi động
  it('khởi động: đơn vị chưa có vai trò nền thì ghi được đủ vai, không cảnh báo', async () => {
    const moi = await sql<{ id: string }>`INSERT INTO tenants (code, name) VALUES (${`rls${Date.now()}`}, 'Đơn vị chưa có vai trò') RETURNING id::text`.execute(db);
    const id = moi.rows[0]!.id;
    const canhBao: unknown[] = [];
    await (await dongBoNenMoiDonVi({ warn: (o) => { if ((o as { tenantId?: string }).tenantId === id) canhBao.push(o); }, info: () => undefined })).nen;
    expect(canhBao).toEqual([]);
    const r = await sql<{ n: number; bam: string | null }>`SELECT (SELECT count(*)::int FROM tenant_roles WHERE tenant_id = ${id} AND created_by = 'system:vai-tro-nen') AS n,
      (SELECT settings->>'vaiTroNen' FROM tenants WHERE id = ${id}) AS bam`.execute(db);
    expect(r.rows[0]!.n).toBe(vaiTroNen().length);
    expect(r.rows[0]!.bam).toBeTruthy();
  });

  it('số đo gộp mọi đơn vị không lặng lẽ về 0', async () => {
    const dat: Record<string, number> = {};
    const giu = (ten: string, g: { set: (l: never, v: number) => void }) => { const cu = g.set.bind(g); g.set = (l, v) => { dat[`${ten}:${JSON.stringify(l)}`] = v; cu(l, v); }; return () => { g.set = cu; }; };
    const tra = [giu('su-viec', metrics.ledgerEvents as never), giu('don-vi', metrics.tenants as never)];
    try { await collectLedgerMetrics(); await collectTenantMetrics(); } finally { for (const f of tra) f(); }
    expect(dat['su-viec:{"status":"posted"}']).toBeGreaterThan(0);
    expect(['small', 'medium', 'large'].reduce((s, b) => s + (dat[`don-vi:{"band":"${b}"}`] ?? 0), 0)).toBeGreaterThan(0);
  });
});
