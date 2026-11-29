// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ1 tài liệu 30: Loại hợp đồng là danh mục cấu hình (đóng góp)
/**
 * - Đơn vị mới: mở danh mục là có đủ bộ loại nạp sẵn (HD01…HD99, có Sàn TMĐT), cờ đúng.
 * - Thêm loại riêng, sửa cờ / tên; hợp đồng mang loại mới vào sổ chứng từ với doc_type contract.<mã>, tiêu đề theo tên loại.
 * - Hợp đồng mua hàng (goods_supplier) giữ doc_type purchase.contract như cũ.
 * - Lệch chuẩn: mã loại sai kiểu danh mục (kind lạ) bị từ chối.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { closeDb, db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let tid = '';
beforeAll(async () => {
  ctx = await setupTenant();
  tid = String((await sql<{ id: string }>`SELECT id FROM tenants WHERE code = ${ctx.tenantCode}`.execute(db)).rows[0]!.id);
});
afterAll(async () => { await ctx.app.close(); await closeDb(); });

const soChungTu = async (code: string) => (await sql<{ doc_type: string; title: string }>`SELECT doc_type, title FROM business_documents WHERE tenant_id = ${tid} AND doc_ref = ${'hop-dong.contract:' + code}`.execute(db)).rows[0];

describe('Loại hợp đồng (DM19)', () => {
  it('có sẵn bộ loại nạp sẵn, gồm Sàn TMĐT và Mua lẻ (hồ sơ nội bộ)', async () => {
    const r = await call(ctx, 'GET', '/api/v1/dimensions/contract_type');
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const list = r.body.data as { code: string; name: string; extra: Record<string, unknown> }[];
    expect(list.length).toBeGreaterThanOrEqual(13);
    const by = new Map(list.map((t) => [t.code, t]));
    expect(by.get('goods_supplier')?.extra.ma).toBe('HD01');
    expect(by.get('goods_supplier')?.extra.hasItems).toBe(true);
    expect(by.get('ecommerce')?.extra.partnerKind).toBe('platform');
    expect(by.get('retail')?.extra.isRecord).toBe(true);
    expect(by.get('rent')?.extra.hasDeposit).toBe(true);
    // Gọi lại không nạp trùng.
    const r2 = await call(ctx, 'GET', '/api/v1/dimensions/contract_type');
    expect((r2.body.data as unknown[]).length).toBe(list.length);
  });

  it('thêm loại riêng; hợp đồng loại đó vào sổ chứng từ đúng doc_type và tiêu đề theo tên loại', async () => {
    const t = await call(ctx, 'PUT', '/api/v1/dimensions/contract_type/thue_kho', { name: 'Thuê kho bãi', extra: { ma: 'HD13', group: 'expense', partnerKind: 'landlord', hasSchedule: true, hasDeposit: true, docs: ['Chi phí thuê'], fields: ['Địa chỉ kho'] } });
    expect(t.status, JSON.stringify(t.body)).toBeLessThan(300);
    const h = await call(ctx, 'PUT', '/api/v1/dimensions/contract/HD-KHO-01', { name: 'Thuê kho Phú Thọ', extra: { type: 'thue_kho', signedDate: '2026-11-01', value: 120_000_000 } });
    expect(h.status, JSON.stringify(h.body)).toBeLessThan(300);
    const d = await soChungTu('HD-KHO-01');
    expect(d?.doc_type).toBe('contract.thue_kho');
    expect(d?.title).toBe('Hợp đồng thuê kho bãi');
  });

  it('hợp đồng Sàn TMĐT và hợp đồng mua hàng: doc_type đúng (mua hàng vẫn purchase.contract)', async () => {
    await call(ctx, 'PUT', '/api/v1/dimensions/contract/HD-SAN-01', { name: 'Gian hàng Shopee', extra: { type: 'ecommerce' } });
    expect((await soChungTu('HD-SAN-01'))?.doc_type).toBe('contract.ecommerce');
    expect((await soChungTu('HD-SAN-01'))?.title).toBe('Hợp đồng sàn TMĐT, Ecom, livestream');
    await call(ctx, 'PUT', '/api/v1/dimensions/contract/HD-MUA-01', { name: 'Mua sữa', extra: { type: 'goods_supplier' } });
    expect((await soChungTu('HD-MUA-01'))?.doc_type).toBe('purchase.contract');
  });

  it('lệch chuẩn: kind lạ bị từ chối', async () => {
    const r = await call(ctx, 'GET', '/api/v1/dimensions/khong_co');
    expect(r.status).toBe(400);
  });
});
