/**
 * Giá vốn bình quân tháng + báo cáo kho. Kịch bản (một nhóm tính giá: CN01 và CN02 cùng chưa gán đơn vị):
 *   09/2026  CN01 nhập 10 hộp × 70.000                         → đơn giá tháng 9 = 70.000
 *   10/2026  CN01 nhập 10 hộp × 76.000; chuyển 5 hộp sang CN02 (chưa có giá);
 *            CN02 bán 3, CN01 bán 2 (chưa có giá vốn); CN02 kiểm kê thiếu 1 (chưa có giá)
 *            đơn giá tháng 10 = (700.000 + 760.000) / (10 + 10) = 73.000; tồn cuối 14 hộp = 1.022.000
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let tenantId: string;

const post = (doc: unknown) => call(ctx, 'POST', '/api/v1/documents', doc);
const purchase = (key: string, date: string, qty: number, amount: number) => ({
  docType: 'purchase', docKey: key, branchCode: 'CN01', docNo: key, docDate: date,
  partner: { code: 'NCC-01', name: 'Nhà cung cấp 01' },
  lines: [{ lineKey: 'l1', sku: 'SUA01', name: 'Sữa bột 900g', unit: 'Hộp', qty, amountBeforeTax: amount, taxCode: 'V08', taxAmount: 0 }],
  totals: { beforeTax: amount, tax: 0, total: amount },
});
const sale = (key: string, branch: string, qty: number) => ({
  docType: 'sale', docKey: key, branchCode: branch, docNo: key, docDate: '2026-10-04',
  lines: [{ lineKey: 'l1', sku: 'SUA01', name: 'Sữa bột 900g', unit: 'Hộp', qty, amountBeforeTax: qty * 100000, taxCode: 'R08', taxAmount: qty * 8000 }],
  payments: [{ methodCode: 'TM', amount: qty * 108000 }],
  totals: { beforeTax: qty * 100000, tax: qty * 8000, total: qty * 108000 },
});

async function balance(account: string, branch?: string) {
  const res = await sql<{ v: string | null }>`
    SELECT SUM(l.debit - l.credit) AS v FROM ledger_lines l JOIN branches br ON br.id = l.branch_id
     WHERE l.tenant_id = ${tenantId} AND l.account_code = ${account} ${branch ? sql`AND br.code = ${branch}` : sql``}`.execute(db);
  return Number(res.rows[0]?.v ?? 0);
}

beforeAll(async () => {
  ctx = await setupTenant();
  tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
  await call(ctx, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Cửa hàng 02' });
  for (const d of [
    purchase('NM-09', '2026-09-05', 10, 700000),
    purchase('NM-10', '2026-10-02', 10, 760000),
    { docType: 'transfer', docKey: 'CK-10', branchCode: 'CN01', toBranchCode: 'CN02', docNo: 'CK-10', docDate: '2026-10-03', status: 'received', lines: [{ lineKey: 'l1', sku: 'SUA01', qty: 5, amount: 0 }], totals: { total: 0 } },
    sale('BAN-CN02', 'CN02', 3),
    sale('BAN-CN01', 'CN01', 2),
    { docType: 'stock_adjustment', docKey: 'KK-10', branchCode: 'CN02', docNo: 'KK-10', docDate: '2026-10-20', direction: 'decrease', lines: [{ lineKey: 'l1', sku: 'SUA01', qty: 1, amount: 0 }], totals: { total: 0 } },
  ]) {
    const r = await post(d);
    expect(r.body.data.status, JSON.stringify(r.body)).toBe('posted');
  }
});
afterAll(async () => {
  await ctx.app.close();
});

describe('Tính giá vốn bình quân tháng', () => {
  it('tính luôn tháng 9 còn thiếu, đơn giá tháng 10 = 73.000, ghi sổ từng chi nhánh', async () => {
    const res = await call(ctx, 'POST', '/api/v1/inventory/costing', { period: '2026-10' });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const r = res.body.data;
    expect(r.monthsComputed).toEqual(['2026-09', '2026-10']);
    // [2026-12-21 10:00 AM Nguyễn Văn Thủy] HT — giá vốn trên từng phiếu: mỗi phiếu một bút toán giá vốn gắn vào phiếu, không còn phiếu giá vốn tháng (đóng góp)
    expect(r.branches).toEqual([
      // Ghi sổ phiếu đã có bút toán giá vốn ước tính (chưa có giá: 0); tính giá vốn ghi đè số tiền, không ghi bút toán mới.
      { branchCode: 'CN01', status: 'posted', docNo: '2 phiếu', total: 0, filled: 2, filledTotal: 146000 + 365000 },
      { branchCode: 'CN02', status: 'posted', docNo: '3 phiếu', total: 0, filled: 3, filledTotal: 365000 + 219000 + 73000 },
    ]);
    // CN01: bút toán giá vốn của phiếu bán 2 (6321 / 1561) và của chân xuất chuyển kho 5 (1579 / 1561), dòng nào cũng mang mã, đánh dấu cost_fill.
    const gv = await sql<{ account: string; debit: string; credit: string; sku: string | null }>`
      SELECT l.account_code AS account, l.debit, l.credit, l.product_sku AS sku
        FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id JOIN branches b ON b.id = e.branch_id
       WHERE e.tenant_id = ${tenantId} AND b.code = 'CN01' AND e.doc_type = 'cogs' AND e.status = 'posted' AND NOT e.is_reversal AND l.cost_fill IS NOT NULL
       ORDER BY l.line_no`.execute(db);
    expect(gv.rows.map((x) => [x.account, Number(x.debit), Number(x.credit), x.sku])).toHaveLength(4);
    expect(gv.rows.map((x) => [x.account, Number(x.debit), Number(x.credit), x.sku])).toEqual(expect.arrayContaining([
      ['6321', 146000, 0, 'SUA01'], ['1561', 0, 146000, 'SUA01'], ['1579', 365000, 0, 'SUA01'], ['1561', 0, 365000, 'SUA01'],
    ]));
    // Bút toán giá vốn nằm dưới chính phiếu bán (event_id = phiếu); không còn phiếu giá vốn tháng.
    const sold = await sql<{ v: string }>`
      SELECT SUM(l.debit) AS v FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id JOIN accounting_events d ON d.id = e.event_id
       WHERE d.tenant_id = ${tenantId} AND d.doc_key = 'BAN-CN01' AND e.doc_type = 'cogs' AND l.account_code = '6321'`.execute(db);
    expect(Number(sold.rows[0]!.v)).toBe(146000);
    const month = await sql`SELECT 1 FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key LIKE 'cogs:%' AND status = 'posted'`.execute(db);
    expect(month.rows).toHaveLength(0);

    const costs = await call(ctx, 'GET', '/api/v1/inventory/costs?period=2026-10');
    expect(costs.body.data).toEqual([expect.objectContaining({ sku: 'SUA01', openingQty: 10, openingValue: 700000, inQty: 10, inValue: 760000, unitCost: 73000, outQty: 6, closingQty: 14, closingValue: 1022000 })]);
  });

  it('sổ sau khi tính: giá vốn 6321, hàng đang chuyển về 0, tồn kho khớp bảng giá vốn', async () => {
    expect(await balance('6321', 'CN01')).toBe(146000);
    expect(await balance('6321', 'CN02')).toBe(219000);
    expect(await balance('1381', 'CN02')).toBe(73000);
    expect(await balance('1579')).toBe(0);
    expect(await balance('1561')).toBe(1022000);
  });

  it('tính lại: ghi đè số tiền bút toán giá vốn của từng phiếu, không đảo; vết ghi lần tính', async () => {
    const entries = async () => Number((await sql<{ n: string }>`SELECT COUNT(*) AS n FROM ledger_entries WHERE tenant_id = ${tenantId} AND doc_type = 'cogs'`.execute(db)).rows[0]!.n);
    const before = await entries();
    const res = await call(ctx, 'POST', '/api/v1/inventory/costing', { period: '2026-10' });
    expect(res.body.data.monthsComputed).toEqual(['2026-10']);
    expect(res.body.data.branches.map((b: any) => b.status)).toEqual(['posted', 'posted']);
    expect(await balance('1561')).toBe(1022000);
    expect(await balance('6321')).toBe(365000);
    expect(res.body.data.branches.map((b: any) => [b.filled, b.total])).toEqual([[2, 0], [3, 0]]);
    expect(await entries()).toBe(before); // không sinh bút toán đảo
    const tr = await sql<{ mode: string; n: string }>`SELECT mode, COUNT(*) AS n FROM cogs_fill_trace WHERE tenant_id = ${tenantId} GROUP BY mode ORDER BY mode`.execute(db);
    expect(tr.rows.map((x) => [x.mode, Number(x.n)])).toEqual([['fill', 10]]); // hai lần tính × 5 phiếu (theo chi nhánh)
  });

  it('dòng chờ giá vốn chỉ ở bút toán giá vốn của phiếu; dòng sổ vẫn không sửa tay được', async () => {
    const slots = await sql<{ n: string }>`SELECT COUNT(*) AS n FROM ledger_lines l JOIN ledger_entries e ON e.id = l.entry_id WHERE l.tenant_id = ${tenantId} AND l.cost_fill IS NOT NULL AND e.doc_type <> 'cogs'`.execute(db);
    expect(Number(slots.rows[0]!.n)).toBe(0);
    const plain = await sql<{ id: string }>`SELECT id FROM ledger_lines WHERE tenant_id = ${tenantId} AND cost_fill IS NULL LIMIT 1`.execute(db);
    await expect(db.transaction().execute(async (trx) => {
      await sql`SELECT set_config('ketoan.cost_overwrite', 'on', true)`.execute(trx);
      await sql`UPDATE ledger_lines SET debit = debit + 1 WHERE id = ${plain.rows[0]!.id}`.execute(trx);
    })).rejects.toThrow(/chỉ được thêm/);
  });
});

describe('Báo cáo kho', () => {
  it('nhập xuất tồn tháng 10 của CN02', async () => {
    const res = await call(ctx, 'GET', '/api/v1/inventory/stock-movement?from=2026-10-01&to=2026-10-31&branchCodes=CN02');
    expect(res.body.data.rows).toEqual([
      expect.objectContaining({ branchCode: 'CN02', sku: 'SUA01', openingQty: 0, inQty: 5, inValue: 365000, outQty: 4, outValue: 292000, closingQty: 1, closingValue: 73000, uncosted: 0, purchaseQty: 0, cogsQty: 3, cogsValue: 219000 }),
    ]);
  });

  it('gom theo phân loại hàng: nhập xuất tồn, mua hàng, giá vốn; gom theo nhà cung cấp chỉ có mua hàng', async () => {
    await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: 'SUA01', brandCode: 'ABB', brandName: 'Abbott' }] });
    const brand = (await call(ctx, 'GET', '/api/v1/inventory/stock-summary?from=2026-10-01&to=2026-10-31&groupBy=brand')).body.data;
    expect(brand.purchaseOnly).toBe(false);
    expect(brand.rows).toEqual([expect.objectContaining({
      key: 'ABB', label: 'Abbott', skuCount: 1, openingQty: 10, openingValue: 700000,
      // [2026-12-05 10:26 PM Johnny Chu - Chu Hoàng Anh] DON-LOI-804 — #804: NT-KHO-005 (76fa7c1) tách chuyển kho khỏi nhập / xuất và bỏ trùng chuyển kho nội bộ trong tổng: 5 hộp chuyển CN01 → CN02 không còn tính vào nhập 15 / xuất 11; tồn cuối giữ nguyên (700000 + 760000 − 438000 = 1022000)
      inQty: 10, inValue: 760000, outQty: 6, outValue: 438000,
      closingQty: 14, closingValue: 1022000, purchaseQty: 10, purchaseValue: 760000, cogsQty: 5, cogsValue: 365000,
    })]);
    const byBranch = (await call(ctx, 'GET', '/api/v1/inventory/stock-summary?from=2026-10-01&to=2026-10-31&groupBy=branch')).body.data.rows;
    expect(byBranch.map((r: { key: string; closingQty: number }) => [r.key, r.closingQty])).toEqual([['CN01', 13], ['CN02', 1]]);
    const sup = (await call(ctx, 'GET', '/api/v1/inventory/stock-summary?from=2026-10-01&to=2026-10-31&groupBy=supplier')).body.data;
    expect(sup.purchaseOnly).toBe(true);
    expect(sup.rows).toEqual([expect.objectContaining({ key: 'NCC-01', label: 'Nhà cung cấp 01', purchaseQty: 10, purchaseValue: 760000, openingQty: 0 })]);
  });

  it('sổ chi tiết hàng hoá CN01: tồn đầu từ tháng 9, từng lần vào / ra, tồn cuối', async () => {
    const res = await call(ctx, 'GET', '/api/v1/inventory/item-ledger?sku=SUA01&from=2026-10-01&to=2026-10-31&branchCodes=CN01');
    const d = res.body.data;
    expect(d.opening).toEqual({ qty: 10, value: 700000 });
    expect(d.rows.map((r: any) => [r.kindLabel, r.inQty - r.outQty, r.inValue - r.outValue])).toEqual([
      ['Mua hàng (kiêm nhập kho)', 10, 760000],
      ['Chuyển kho — xuất chuyển đi', -5, -365000],
      ['Bán hàng (kiêm xuất kho)', -2, -146000],
    ]);
    expect(d.closing).toEqual({ qty: 13, value: 949000 });
  });

  it('danh sách mặt hàng để chọn: tìm theo mã, mã đã có phát sinh kho', async () => {
    const all = await call(ctx, 'GET', '/api/v1/inventory/items?search=sua');
    expect(all.status).toBe(200);
    expect(all.body.data.map((x: any) => x.sku)).toContain('SUA01');
    const one = await call(ctx, 'GET', '/api/v1/inventory/items?search=SUA01&limit=5');
    expect(one.body.data.every((x: any) => x.sku.includes('SUA01') || x.name.toLowerCase().includes('sua01'))).toBe(true);
  });

  // [2026-11-11 Nguyễn Văn Thủy] ô chọn hàng có cột Tồn; thẻ chỉ số danh mục mặt hàng (đóng góp)
  it('ô chọn hàng trả tồn hiện tại (theo chi nhánh nếu gửi); đếm mã còn / hết / âm kho', async () => {
    const sua = (await call(ctx, 'GET', '/api/v1/inventory/items?search=SUA01&limit=5')).body.data.find((x: any) => x.sku === 'SUA01');
    expect(typeof sua.stock).toBe('number');
    const khac = (await call(ctx, 'GET', '/api/v1/inventory/items?search=SUA01&limit=5&branchCode=KHONG-CO')).body.data.find((x: any) => x.sku === 'SUA01');
    expect(khac.stock).toBeNull();
    const c = await call(ctx, 'GET', '/api/v1/inventory/stock-counts');
    expect(c.status).toBe(200);
    expect(c.body.data.inStock + c.body.data.out + c.body.data.negative).toBeGreaterThan(0);
    expect(c.body.data.inStock + c.body.data.out + c.body.data.negative).toBeGreaterThanOrEqual(sua.stock > 0 ? 1 : 0);
    expect((await call(ctx, 'GET', '/api/v1/inventory/stock-counts?branchCode=KHONG-CO')).body.data).toMatchObject({ inStock: 0, out: 0, negative: 0 });
  });

  it('nhật ký mua hàng: tiền hàng vào cột hàng hoá', async () => {
    const res = await call(ctx, 'GET', '/api/v1/reports/purchase-journal?from=2026-10-01&to=2026-10-31');
    expect(res.status).toBe(200);
    expect(res.body.data.totals).toEqual({ goods: 760000, materials: 0, tools: 0, other: 0, total: 760000 });
  });
});

describe('Báo cáo hàng hoá: lãi gộp, chuyển kho, kết quả theo cửa hàng', () => {
  it('lãi gộp theo mặt hàng, chi nhánh: giá vốn = số lượng × đơn giá vốn tháng', async () => {
    const byItem = (await call(ctx, 'GET', '/api/v1/reports/gross-profit?from=2026-10-01&to=2026-10-31&groupBy=product')).body.data;
    expect(byItem.rows).toEqual([expect.objectContaining({ key: 'SUA01', qty: 5, revenue: 500000, cost: 365000, gross: 135000, margin: 27, uncosted: 0 })]);
    const byBranch = (await call(ctx, 'GET', '/api/v1/reports/gross-profit?from=2026-10-01&to=2026-10-31&groupBy=branch')).body.data.rows;
    expect(byBranch.map((r: { key: string; revenue: number; cost: number }) => [r.key, r.revenue, r.cost])).toEqual([['CN01', 200000, 146000], ['CN02', 300000, 219000]]);
  });

  it('bảng kê chuyển kho: xuất CN01 → nhận CN02, đã nhận đủ', async () => {
    const d = (await call(ctx, 'GET', '/api/v1/reports/stock-transfers?from=2026-10-01&to=2026-10-31')).body.data;
    expect(d.rows).toEqual([expect.objectContaining({ docNo: 'CK-10', fromBranch: 'CN01', toBranch: 'CN02', sku: 'SUA01', outQty: 5, inQty: 5, pendingQty: 0, outValue: 365000, status: 'received' })]);
    expect((await call(ctx, 'GET', '/api/v1/reports/stock-transfers?from=2026-10-01&to=2026-10-31&status=pending')).body.data.rows).toHaveLength(0);
  });

  it('kết quả kinh doanh theo chi nhánh từ sổ cái: doanh thu, giá vốn, lãi gộp', async () => {
    const d = (await call(ctx, 'GET', '/api/v1/reports/profit-by-department?from=2026-10-01&to=2026-10-31&by=branch')).body.data;
    expect(d.rows.find((r: { key: string }) => r.key === 'CN02')).toMatchObject({ revenue: 300000, cogs: 219000, gross: 81000 });
    expect(d.totals).toMatchObject({ revenue: 500000, netRevenue: 500000 });
    const byDep = (await call(ctx, 'GET', '/api/v1/reports/profit-by-department?from=2026-10-01&to=2026-10-31')).body.data;
    expect(byDep.rows.map((r: { key: string; name: string }) => [r.key, r.name])).toEqual([['', '(chưa gắn bộ phận)']]);
  });
});

// Chạy cuối cùng: thêm phiếu nhập làm đổi đơn giá tháng 10 (các báo cáo bên trên dựa trên số liệu gốc).
describe('Tính lại khi đơn giá đổi', () => {
  it('đơn giá đổi (thêm phiếu nhập cùng tháng) rồi tính lại: phiếu giá vốn ghi số mới, số dư ngày khớp dòng sổ', async () => {
    const r = await post(purchase('NM-10B', '2026-10-02', 10, 820000));
    expect(r.body.data.status, JSON.stringify(r.body)).toBe('posted');
    await call(ctx, 'POST', '/api/v1/inventory/costing', { period: '2026-10' });
    // Đơn giá mới = (700.000 + 760.000 + 820.000) / 30 = 76.000 → CN01 bán 2 = 152.000.
    expect(await balance('6321', 'CN01')).toBe(152000);
    expect(await balance('1579')).toBe(0);
    const daily = await sql<{ v: string | null }>`
      SELECT SUM(debit - credit) AS v FROM ledger_balances_daily WHERE tenant_id = ${tenantId} AND account_code = '6321'`.execute(db);
    expect(Number(daily.rows[0]!.v)).toBe(await balance('6321'));
  });
});

// [2026-11-17 Nguyễn Văn Thủy] nhập Excel = ĐGBQ ĐẦU KỲ: tồn đầu × giá nhập, bình quân với chứng từ trong kỳ ra ĐGBQ cuối kỳ (đóng góp)
// Tháng 10: tồn đầu 10, nhập trong kỳ 20 = 1.580.000 → ĐGBQ cuối kỳ = (10 × giá nhập + 1.580.000) / 30.
describe('Nhập ĐGBQ đầu kỳ từ Excel', () => {
  it('kiểm tra tệp (không ghi): mã lạ, giá không phải số, giá âm, mã lặp báo lỗi từng dòng', async () => {
    const res = await call(ctx, 'POST', '/api/v1/inventory/costing/import-check', { period: '2026-10', rows: [
      { row: 2, sku: 'SUA01', unitCost: '70000' }, { row: 3, sku: 'KHONG-CO', unitCost: '1' }, { row: 4, sku: 'SUA01', unitCost: '1' },
      { row: 5, sku: '', unitCost: 'abc' }, { row: 6, sku: 'SUA01', unitCost: -5 },
    ] });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const r = res.body.data.rows;
    expect(r[0]).toMatchObject({ row: 2, sku: 'SUA01', errors: [] });
    expect(r[0].action).not.toBe('error');
    expect(r[1].errors[0]).toContain('không có trong danh mục');
    expect(r[2].errors).toContain('Mã lặp — lấy dòng đầu');
    expect(r[3].errors).toEqual(['Thiếu mã hàng', 'Giá vốn không phải số']);
    expect(r[4].errors).toContain('Giá vốn âm');
    expect(res.body.data).toMatchObject({ failed: 4 });
  });
  const run = (body: object) => call(ctx, 'POST', '/api/v1/inventory/costing', { period: '2026-10', ...body });
  it('mã có trong tệp: tồn đầu theo giá nhập rồi bình quân với chứng từ trong kỳ; mã trùng lấy giá khác 0', async () => {
    const res = await run({ imported: [{ sku: 'SUA01', unitCost: 0, name: 'Sữa bột 900g' }, { sku: 'SUA01', unitCost: 80000.5 }, { sku: 'KHAC01', unitCost: 1000 }] });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.data.imported).toEqual({ count: 2, missing: [], missingCount: 0 });
    expect(await balance('6321', 'CN01')).toBe(158667); // 2 × (800.005 + 1.580.000) / 30 = 2 × 79.333,5
    expect(await balance('6321', 'CN02')).toBeCloseTo(238001, -1); // 3 × 79.333,5 (làm tròn theo từng phiếu)
    const costs = (await call(ctx, 'GET', '/api/v1/inventory/costs?period=2026-10')).body.data;
    expect(costs.find((c: any) => c.sku === 'SUA01')).toMatchObject({ unitCost: 79333.5, costSource: 'import', openingValue: 800005, detail: expect.objectContaining({ importUnit: 80000.5, openingUnit: 80000.5 }) });
    expect(costs.find((c: any) => c.sku === 'KHAC01')).toMatchObject({ unitCost: 1000, costSource: 'import', outQty: 0 });
  });

  it('tính lại không kèm tệp: giữ ĐGBQ đầu kỳ đã nhập', async () => {
    await run({});
    expect(await balance('6321', 'CN01')).toBe(158667);
  });

  it('tệp thiếu mã có xuất trong tháng: báo danh sách, mã đó tính bình quân', async () => {
    const res = await run({ imported: [{ sku: 'KHAC01', unitCost: 1000 }] });
    expect(res.body.data.imported).toEqual({ count: 1, missing: ['SUA01'], missingCount: 1 });
    expect(await balance('6321', 'CN01')).toBe(152000);
  });

  it('bỏ giá đã nhập: quay về tính bình quân cho mọi mã', async () => {
    const res = await run({ clearImport: true });
    expect(res.body.data.imported).toBeNull();
    const costs = (await call(ctx, 'GET', '/api/v1/inventory/costs?period=2026-10')).body.data;
    expect(costs.every((c: any) => c.costSource === 'computed')).toBe(true);
    expect(await balance('6321', 'CN01')).toBe(152000);
  });
  it('tệp xuất từ thẻ kho (mã lặp nhiều dòng, giá khác nhau): lấy giá khác 0 xuất hiện nhiều nhất', async () => {
    const rows = [0, 625000, 434442.8361, 434442.8361, 434442.8361, 625000].map((unitCost) => ({ sku: 'SUA01', unitCost }));
    await run({ imported: rows });
    const costs = (await call(ctx, 'GET', '/api/v1/inventory/costs?period=2026-10')).body.data;
    expect(costs.find((c: any) => c.sku === 'SUA01')).toMatchObject({ unitCost: 197480.9333, costSource: 'import' }); // (4.344.428 + 1.580.000) / 30
    expect(await balance('6321', 'CN01')).toBe(394962);
    await run({ clearImport: true });
  });
  it('phiếu giá vốn luôn tính cả tháng (khoảng ngày trong tháng vẫn nhận nhưng không chia phiếu); khoảng ngoài tháng báo lỗi', async () => {
    const res = await run({ imported: [{ sku: 'SUA01', unitCost: 90000 }], from: '2026-10-10', to: '2026-10-31' });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(await balance('6321', 'CN01')).toBe(165333); // 2 × (900.000 + 1.580.000) / 30 — cả tháng
    expect(await balance('1381', 'CN02')).toBe(82667);
    expect((await run({ from: '2026-09-25', to: '2026-10-31' })).status).toBe(400);
    await run({ clearImport: true });
    expect(await balance('1381', 'CN02')).toBe(76000);
  });
});

// [2026-11-17 Nguyễn Văn Thủy] công thức giá vốn tuỳ chọn (0153) (đóng góp)
describe('Công thức giá vốn cố định, đổi thì áp dụng từ một tháng', () => {
  it('sai mật khẩu bị chặn; công thức mới áp từ tháng chọn, tháng trước giữ công thức cũ; lịch sử ghi công thức', async () => {
    const body = { name: 'Gồm VAT, bỏ chi phí', options: { costAlloc: false, price: 'with_vat' }, applyFrom: '2026-10' };
    expect((await call(ctx, 'POST', '/api/v1/inventory/costing-formulas', { ...body, password: 'sai' })).status).toBe(403);
    const save = await call(ctx, 'POST', '/api/v1/inventory/costing-formulas', { ...body, password: 'Thuy!@#' });
    expect(save.status, JSON.stringify(save.body)).toBe(200);
    const list = (await call(ctx, 'GET', '/api/v1/inventory/costing-formulas')).body.data;
    expect(list.find((f: any) => f.applyFrom === '2026-10')).toMatchObject({ code: 'CT202610', name: 'Gồm VAT, bỏ chi phí', options: { costAlloc: false, price: 'with_vat', rebateAlloc: true } });
    expect((await call(ctx, 'POST', '/api/v1/inventory/costing', { period: '2026-10' })).status).toBe(200);
    expect((await call(ctx, 'GET', '/api/v1/inventory/costing-runs')).body.data[0]).toMatchObject({ formulaCode: 'CT202610', formula: { costAlloc: false, price: 'with_vat' } });
    expect((await call(ctx, 'POST', '/api/v1/inventory/costing', { period: '2026-09' })).status).toBe(200);
    expect((await call(ctx, 'GET', '/api/v1/inventory/costing-runs')).body.data[0]).toMatchObject({ formulaCode: 'MD', formula: { price: 'net', costAlloc: true } });
    // về công thức mặc định cho tháng 10
    await call(ctx, 'POST', '/api/v1/inventory/costing-formulas', { name: 'Mặc định (giá Net)', options: {}, applyFrom: '2026-10', password: 'Thuy!@#' });
    await call(ctx, 'POST', '/api/v1/inventory/costing', { period: '2026-10' });
  });
});
