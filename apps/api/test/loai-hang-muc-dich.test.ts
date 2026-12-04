/**
 * [2026-12-04 Nguyễn Văn Thủy] HD — Loại hàng (kind = type) mang tính chất + mục đích gợi ý, KHÔNG mang tài khoản (0201) (đóng góp)
 *   - 7 loại hàng chuẩn có tính chất + mục đích mua vào gợi ý sau khi mở màn Quy tắc hạch toán (gieo mục đích).
 *   - Lưu tính chất / theo dõi mã định danh / mục đích; mục đích sai chiều (mua vào ↔ xuất) bị chặn đúng ô.
 *   - Mặt hàng MỚI thuộc loại có "theo dõi mã định danh" nhận mặc định đó; gửi rõ false thì giữ false.
 *   - [2026-12-05 09:40 AM Nguyễn Văn Thủy] KHAI MỘT CHỖ: có mục đích chờ phân bổ thì có loại hàng trỏ tới nó; hoá đơn NCC trả mục đích theo loại hàng của dòng đã ghép.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
beforeAll(async () => {
  ctx = await setupTenant();
  await call(ctx, 'GET', '/api/v1/posting/scheme'); // gieo mục đích + mặc định loại hàng
});
afterAll(async () => { await ctx.app.close(); });

type TypeRow = { code: string; nature: string | null; trackIdentifier: boolean; purchasePurposeCode: string | null; issuePurposeCode: string | null };
const types = async () => (await call(ctx, 'GET', '/api/v1/item-classes/type')).body.data as TypeRow[];

describe('Loại hàng — tính chất + mục đích gợi ý', () => {
  it('loại hàng chuẩn có tính chất và mục đích mua vào gợi ý', async () => {
    const t = await types();
    const by = new Map(t.map((x) => [x.code, x]));
    if (!by.has('HANG-BAN')) return; // đơn vị thử không nạp bộ loại hàng chuẩn
    expect(by.get('HANG-BAN')).toMatchObject({ nature: 'goods', purchasePurposeCode: 'MUA-HH' });
    expect(by.get('DICH-VU')).toMatchObject({ nature: 'service', purchasePurposeCode: 'MUA-DV-BH' });
    expect(by.get('TAI-SAN')).toMatchObject({ purchasePurposeCode: 'MUA-TSCD' });
  });

  it('lưu tính chất + mục đích; mục đích sai chiều bị chặn đúng ô', async () => {
    const bad = await call(ctx, 'PUT', '/api/v1/item-classes/type/LH-THU?new=1', { name: 'Loại thử', nature: 'goods', purchasePurposeCode: 'HUY', issuePurposeCode: 'MUA-HH' });
    expect(bad.status).toBe(400);
    const fields = (bad.body.error?.details?.findings ?? []).map((f: { field: string }) => f.field);
    expect(fields).toEqual(expect.arrayContaining(['purchasePurposeCode', 'issuePurposeCode']));

    const okR = await call(ctx, 'PUT', '/api/v1/item-classes/type/LH-THU?new=1', { name: 'Loại thử', nature: 'goods', trackIdentifier: true, purchasePurposeCode: 'MUA-HH', issuePurposeCode: 'HUY' });
    expect(okR.status, JSON.stringify(okR.body)).toBe(200);
    expect((await types()).find((x) => x.code === 'LH-THU')).toMatchObject({ nature: 'goods', trackIdentifier: true, purchasePurposeCode: 'MUA-HH', issuePurposeCode: 'HUY' });
    // nhóm hàng (kind khác) gửi kèm trường loại hàng → bỏ qua, không lỗi
    expect((await call(ctx, 'PUT', '/api/v1/item-classes/brand/NH-THU?new=1', { name: 'Nhãn thử', nature: 'service' })).status).toBe(200);
  });

  it('mặt hàng mới thuộc loại theo dõi mã định danh → mặc định theo dõi; gửi rõ false thì giữ false', async () => {
    const a = await call(ctx, 'PUT', '/api/v1/catalog/products/LH-SP1?new=1', { name: 'Hàng loại thử 1', unit: 'Hộp', taxInCode: 'V08', typeCode: 'LH-THU' });
    expect(a.status, JSON.stringify(a.body)).toBe(200);
    expect((await call(ctx, 'GET', '/api/v1/catalog/products/LH-SP1')).body.data).toMatchObject({ typeCode: 'LH-THU', trackIdentifier: true });
    const b = await call(ctx, 'PUT', '/api/v1/catalog/products/LH-SP2?new=1', { name: 'Hàng loại thử 2', unit: 'Hộp', taxInCode: 'V08', typeCode: 'LH-THU', trackIdentifier: false });
    expect(b.status, JSON.stringify(b.body)).toBe(200);
    expect((await call(ctx, 'GET', '/api/v1/catalog/products/LH-SP2')).body.data).toMatchObject({ trackIdentifier: false });
  });

  it('có mục đích chờ phân bổ (MUA-CPTT) thì có loại hàng trỏ tới nó (Chi phí trả trước)', async () => {
    const md = (await call(ctx, 'GET', '/api/v1/posting/purposes')).body.data as { code: string }[];
    if (!md.some((x) => x.code === 'MUA-CPTT')) return; // đơn vị thử không có TK 242
    expect((await types()).find((x) => x.purchasePurposeCode === 'MUA-CPTT')).toBeTruthy();
  });

  it('hoá đơn NCC: mọi dòng đã ghép cùng loại → trả mục đích của loại; lẫn loại → null', async () => {
    await call(ctx, 'PUT', '/api/v1/partners/NCC-LH', { name: 'NCC thử loại hàng', kind: 'supplier' });
    await call(ctx, 'PUT', '/api/v1/item-classes/type/LH-DV?new=1', { name: 'Loại dịch vụ thử', nature: 'service', purchasePurposeCode: 'MUA-DV-BH' });
    expect((await call(ctx, 'PUT', '/api/v1/catalog/products/LH-SP3?new=1', { name: 'Dịch vụ thử', unit: 'Hộp', taxInCode: 'V08', typeCode: 'LH-DV' })).status).toBe(200);
    const dong = (sku: string, n: number) => ({ nccSku: sku, nccName: sku, nccUnit: 'Hộp', qty: 1, price: 100_000, amount: 100_000, taxAmount: 8_000, taxRate: 8, sku, unit: 'Hộp', lineNo: n, matchSource: 'manual' });
    const hd = async (no: string, ls: Record<string, unknown>[]) => {
      const r = await call(ctx, 'POST', '/api/v1/purchase/invoices', { partnerCode: 'NCC-LH', form: '1', series: 'C26LH', no, date: '2026-10-20', sellerTaxCode: '0108888888',
        totalBeforeTax: ls.length * 100_000, totalTax: ls.length * 8_000, total: ls.length * 108_000, source: 'excel', lines: ls });
      expect(r.status, JSON.stringify(r.body)).toBe(201);
      return (await call(ctx, 'GET', `/api/v1/purchase/invoices/${r.body.data.id}`)).body.data as { mucDichHang: string | null };
    };
    expect((await hd('701', [dong('LH-SP1', 1), dong('LH-SP2', 2)])).mucDichHang).toBe('MUA-HH');
    expect((await hd('702', [dong('LH-SP1', 1), dong('LH-SP3', 2)])).mucDichHang).toBeNull();
  });
});
