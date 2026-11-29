// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ2 tài liệu 30: một màn hợp đồng cho mọi loại (đóng góp)
/**
 * - Ghi hợp đồng loại khác mua hàng (thuê, hợp tác kinh doanh, sàn TMĐT) qua cùng API; trường mới lưu / đọc đúng.
 * - Danh sách mặc định (MH29) chỉ hợp đồng mua; type=all ra mọi loại; type=<mã> một loại.
 * - Lệch chuẩn: thiếu đối tác theo loại, loại không có, loại đang ẩn, đổi loại hợp đồng đã ghi, đơn vị ký không có.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
beforeAll(async () => {
  ctx = await setupTenant();
  await call(ctx, 'PUT', '/api/v1/partners/CHU-NHA-1', { name: 'Chủ nhà Phú Thọ' });
  await call(ctx, 'PUT', '/api/v1/partners/SAN-SHOPEE', { name: 'Shopee' });
  await call(ctx, 'PUT', '/api/v1/partners/NCC-HD2', { name: 'NCC hợp đồng 2', isSupplier: true });
});
afterAll(async () => { await ctx.app.close(); await closeDb(); });

const ghi = (code: string, contract: Record<string, unknown>, isNew = true) => call(ctx, 'PUT', '/api/v1/purchase/contracts', { code, isNew, contract });

describe('Hợp đồng mọi loại (ACC25 = MH29 chung)', () => {
  it('ghi hợp đồng thuê mặt bằng có cọc, gia hạn, điều khoản khác, thông tin riêng; đọc lại đúng', async () => {
    const r = await ghi('HD-THUE-01', { type: 'rent', partnerCode: 'CHU-NHA-1', signedDate: '2026-11-01', startDate: '2026-11-01', endDate: '2027-10-31', value: 240_000_000,
      deposit: 40_000_000, autoRenew: true, renewNoticeDays: 30, owner: 'Kế toán tổng hợp', valueMode: 'cap',
      otherTerms: [{ title: 'Sửa chữa', content: 'Bên thuê tự sửa chữa nhỏ dưới 5 triệu' }], custom: { 'Địa điểm thuê': '12 Hùng Vương, Việt Trì' } });
    expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
    const d = await call(ctx, 'GET', '/api/v1/purchase/contracts/detail?code=HD-THUE-01');
    expect(d.status, JSON.stringify(d.body)).toBe(200);
    const c = d.body.data.contract;
    expect(c).toMatchObject({ type: 'rent', deposit: 40_000_000, autoRenew: true, renewNoticeDays: 30, owner: 'Kế toán tổng hợp', valueMode: 'cap' });
    expect(c.otherTerms[0].title).toBe('Sửa chữa');
    expect(c.custom['Địa điểm thuê']).toBe('12 Hùng Vương, Việt Trì');
    expect(c.name).toBe('Thuê nhà, mặt bằng Chủ nhà Phú Thọ');
  });

  it('hợp đồng hợp tác kinh doanh (đối tác "Bất kỳ") ghi được không cần đối tác; sàn TMĐT có đối tác', async () => {
    expect((await ghi('HD-HTKD-01', { type: 'partnership' })).status).toBeLessThan(300);
    expect((await ghi('HD-SAN-01', { type: 'ecommerce', partnerCode: 'SAN-SHOPEE', custom: { 'Nền tảng': 'Shopee' } })).status).toBeLessThan(300);
  });

  it('danh sách: mặc định chỉ hợp đồng mua; type=all mọi loại; type=rent một loại', async () => {
    expect((await ghi('HD-MUA-02', { partnerCode: 'NCC-HD2' })).status).toBeLessThan(300);
    const mac = (await call(ctx, 'GET', '/api/v1/purchase/contracts')).body.data as { code: string; type: string }[];
    expect(mac.map((c) => c.code)).toContain('HD-MUA-02');
    expect(mac.every((c) => c.type === 'goods_supplier')).toBe(true);
    const tatCa = (await call(ctx, 'GET', '/api/v1/purchase/contracts?type=all')).body.data as { code: string }[];
    expect(tatCa.map((c) => c.code)).toEqual(expect.arrayContaining(['HD-THUE-01', 'HD-HTKD-01', 'HD-SAN-01', 'HD-MUA-02']));
    const thue = (await call(ctx, 'GET', '/api/v1/purchase/contracts?type=rent')).body.data as { code: string }[];
    expect(thue.map((c) => c.code)).toEqual(['HD-THUE-01']);
  });

  it('lệch chuẩn: thiếu đối tác theo loại, loại không có, đổi loại, đơn vị ký không có', async () => {
    const r1 = await ghi('HD-THUE-02', { type: 'rent' });
    expect(r1.status).toBe(400);
    expect(JSON.stringify(r1.body)).toContain('bên cho thuê');
    const r2 = await ghi('HD-X-01', { type: 'khong_co_loai', partnerCode: 'NCC-HD2' });
    expect(r2.status).toBe(400);
    const r3 = await ghi('HD-THUE-01', { type: 'service', partnerCode: 'CHU-NHA-1' }, false);
    expect(r3.status).toBe(409);
    const r4 = await ghi('HD-MUA-03', { partnerCode: 'NCC-HD2', signingUnit: 'KHONG-CO-CN' });
    expect(r4.status).toBe(400);
    expect(JSON.stringify(r4.body)).toContain('Đơn vị ký');
  });

  it('lệch chuẩn: loại đang ẩn không lập hợp đồng mới', async () => {
    await call(ctx, 'GET', '/api/v1/dimensions/contract_type');
    const an = await call(ctx, 'PUT', '/api/v1/dimensions/contract_type/marketing', { name: 'Truyền thông, marketing', isActive: false, extra: { ma: 'HD07', group: 'expense', partnerKind: 'supplier' } });
    expect(an.status, JSON.stringify(an.body)).toBeLessThan(300);
    const r = await ghi('HD-MKT-01', { type: 'marketing', partnerCode: 'NCC-HD2' });
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain('đang ẩn');
  });
});
