/**
 * [2026-12-09 09:00 AM Nguyễn Văn Thủy] HT — theo 0224: còn 4 mục đích mua, dịch vụ trỏ MUA-DV-QL, Hàng hoá nhóm TK kho 15 (đóng góp)
 * [2026-12-04 Nguyễn Văn Thủy] HD — Loại hàng (kind = type) mang tính chất + mục đích gợi ý, KHÔNG mang tài khoản (0201) (đóng góp)
 *   - 7 loại hàng chuẩn có tính chất + mục đích mua vào gợi ý sau khi mở màn Quy tắc hạch toán (gieo mục đích).
 *   - Lưu tính chất / theo dõi mã định danh / mục đích; mục đích sai chiều (mua vào ↔ xuất) bị chặn đúng ô.
 *   - Mặt hàng MỚI thuộc loại có "theo dõi mã định danh" nhận mặc định đó; gửi rõ false thì giữ false.
 *   - [2026-12-05 09:40 AM Nguyễn Văn Thủy] KHAI MỘT CHỖ: có mục đích chờ phân bổ thì có loại hàng trỏ tới nó; hoá đơn NCC trả mục đích theo loại hàng của dòng đã ghép.
 *   - [2026-12-05 02:40 PM Nguyễn Văn Thủy] Mục đích → nhóm TK kho (0210): CCDC nhập kho vào kho 1531, hàng hoá vào kho 156; sai nhóm bị chặn.
 *   - [2026-12-05 03:10 PM Nguyễn Văn Thủy] Mục đích do người dùng chọn, không tự đổi: lệch mục đích của loại hàng chỉ nhắc (purpose_type_mismatch, không chặn).
 *   - [2026-12-05 11:50 AM Nguyễn Văn Thủy] Universal Item Master: dịch vụ không nhập kho (T06); thẻ CCDC lọc theo mặt hàng cho ACC95 (truy vết người giữ).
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
    expect(by.get('DICH-VU')).toMatchObject({ nature: 'service', purchasePurposeCode: 'MUA-DV-QL' }); // 0224: còn 4 mục đích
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
    // [2026-12-08 01:30 AM Nguyễn Văn Thủy] DM — bỏ loại hàng: chờ phân bổ là NHÓM CỐ ĐỊNH cấp 1 (0222 group_role prepaid) trỏ MUA-CPTT (đóng góp)
    const nhom = (await call(ctx, 'GET', '/api/v1/item-classes/group')).body.data as { groupRole?: string | null; purchasePurposeCode?: string | null }[];
    expect(nhom.find((x) => x.groupRole === 'prepaid')?.purchasePurposeCode).toBe('MUA-CPTT');
  });

  it('hoá đơn NCC: mọi dòng đã ghép cùng loại → trả mục đích của loại; lẫn loại → null', async () => {
    await call(ctx, 'PUT', '/api/v1/partners/NCC-LH', { name: 'NCC thử loại hàng', kind: 'supplier' });
    await call(ctx, 'PUT', '/api/v1/item-classes/type/LH-DV?new=1', { name: 'Loại dịch vụ thử', nature: 'service', purchasePurposeCode: 'MUA-DV-QL' });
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
  // [2026-12-08 11:40 AM Nguyễn Văn Thủy] MH — mọi chứng từ mua là nhập kho, kể cả dịch vụ (bắt tồn dịch vụ, xuất dùng sau) — không còn chặn (đóng góp)
  it('dịch vụ cũng nhập kho: phiếu nhập có mặt hàng loại dịch vụ không bị chặn', async () => {
    await call(ctx, 'PUT', '/api/v1/partners/NCC-LH', { name: 'NCC thử loại hàng', kind: 'supplier' });
    const codes = async (sku: string) => ((await call(ctx, 'POST', '/api/v1/purchase/analyze', { kind: 'receipt', docDate: '2026-10-22', branchCode: 'CN01', partnerCode: 'NCC-LH',
      priceIncludesVat: false, orderDiscount: {}, outsideOrder: { reason: 'thử' },
      lines: [{ lineKey: 'a', sku, name: sku, unit: 'Hộp', qty: 1, price: 100_000, taxCode: 'V08', lineType: 'buy' }] })).body.data.checks as { code: string }[]).map((c) => c.code);
    expect(await codes('LH-SP3')).not.toContain('service_no_stock');
    expect(await codes('LH-SP1')).not.toContain('service_no_stock');
  }, 60_000);

  it('thẻ CCDC trỏ về mặt hàng: lọc được theo mã hàng (khối "Đang dùng" ở ACC95)', async () => {
    const tk242 = ((await call(ctx, 'GET', '/api/v1/posting/purposes')).body.data as { code: string; accountCode: string }[]).find((x) => x.code === 'MUA-CCDC')?.accountCode;
    if (!tk242) return;
    const r = await call(ctx, 'POST', '/api/v1/assets', { code: 'CC-LH1', name: 'Máy thử', kind: 'tool', branchCode: 'CN01', startDate: '2026-10-01', sku: 'LH-SP1',
      originalCost: 6_000_000, usefulLifeMonths: 12, depreciationAccount: tk242, expenseAccount: '6424' });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(((await call(ctx, 'GET', '/api/v1/assets?sku=LH-SP1')).body.data as { code: string }[]).map((x) => x.code)).toEqual(['CC-LH1']);
    expect((await call(ctx, 'GET', '/api/v1/assets?sku=LH-SP2')).body.data).toEqual([]);
  }, 60_000);
  it('kho không quyết định TK (tài liệu 45): hàng hoá vào kho nào cũng được; CCDC nhập kho (153) lệch TK kho của ACC41 (1561) thì chặn rõ', async () => {
    const md = (await call(ctx, 'GET', '/api/v1/posting/purposes')).body.data as { code: string; stockGroup: string | null }[];
    expect(md.find((x) => x.code === 'MUA-HH')?.stockGroup).toBe('15'); // 0224: Hàng hoá vào mọi TK kho 15…
    const loaiKho = ((await call(ctx, 'GET', '/api/v1/warehouse-types')).body.data as { types: { code: string }[] }).types;
    if (!loaiKho.some((x) => x.code === 'KCCDC') || !md.some((x) => x.code === 'MUA-CCDC-KHO')) return; // đơn vị thử không có TK 1531
    expect((await call(ctx, 'POST', '/api/v1/warehouses', { code: 'CN01-CC', branchCode: 'CN01', name: 'Kho công cụ', typeCode: 'KCCDC' })).status).toBe(201);
    expect((await call(ctx, 'POST', '/api/v1/warehouses', { code: 'CN01-HH2', branchCode: 'CN01', name: 'Kho hàng 2', typeCode: 'KHH' })).status).toBe(201);
    await call(ctx, 'PUT', '/api/v1/partners/NCC-LH', { name: 'NCC thử loại hàng', kind: 'supplier' });
    const codes = async (purposeCode: string, warehouseCode: string) => ((await call(ctx, 'POST', '/api/v1/purchase/analyze', { kind: 'receipt', docDate: '2026-10-22', branchCode: 'CN01',
      partnerCode: 'NCC-LH', purposeCode, warehouseCode, priceIncludesVat: false, orderDiscount: {}, outsideOrder: { reason: 'thử' },
      lines: [{ lineKey: 'a', sku: 'LH-SP1', name: 'LH-SP1', unit: 'Hộp', qty: 1, price: 100_000, taxCode: 'V08', lineType: 'buy' }] })).body.data.checks as { code: string }[]).map((c) => c.code);
    expect(await codes('MUA-CCDC-KHO', 'CN01-HH2')).toContain('purpose_stock_account');
    expect(await codes('MUA-CCDC-KHO', 'CN01-CC')).toContain('purpose_stock_account');
    expect(await codes('MUA-HH', 'CN01-CC')).not.toContain('purpose_stock_account');
    expect(await codes('MUA-HH', 'CN01-HH2')).not.toContain('purpose_stock_account');
    // mục đích do người dùng chọn: lệch mục đích gợi ý của NHÓM hàng chỉ nhắc (không chặn), không tự đổi.
    // [2026-12-08 01:30 AM Nguyễn Văn Thủy] DM — LH-SP1 đã có thẻ CCDC ở bước trước → tự vào nhóm cố định CCDC (0222); gợi ý theo nhóm (đóng góp)
    const mdSp1 = ((await call(ctx, 'GET', '/api/v1/catalog/products/LH-SP1')).body.data as { purchasePurposeCode?: string | null }).purchasePurposeCode;
    expect(mdSp1).toBe('MUA-CCDC-KHO');
    expect(await codes('MUA-HH', 'CN01-HH2')).toContain('purpose_type_mismatch');
    expect(await codes('MUA-CCDC-KHO', 'CN01-CC')).not.toContain('purpose_type_mismatch');
  }, 60_000);
});
