/**
 * [2026-12-08 11:40 AM Nguyễn Văn Thủy] MH — từ 08/12 mọi dòng mua vào kho; xuất dùng từ phiếu nhập (đóng góp)
 * [2026-12-07 Nguyễn Văn Thủy] VD — mục đích từng dòng của phiếu nhập: dòng CCDC dùng ngay không vào kho, Nợ TK của mục đích (242…),
 * TK dòng chỉ được chọn trong nhóm của mục đích (đóng góp)
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, nguoiDuyet, setupTenant, type TestCtx } from './helpers.js';
import { dispatchOnce } from '../src/core/events.js';

let t: TestCtx;
let tid = '';
const NCC = 'NCC-MDD';
const SKU = 'MDD-SP01';
const ack = { warnAck: { reason: 'thử sổ chứng từ', codes: ['ITEM-HINT-001', 'ITEM-HINT-003'] } };

const lienKet = async (id: string) => (await sql<{ to_ref: string; role: string }>`SELECT to_ref, role FROM document_links
  WHERE tenant_id = ${tid}::bigint AND from_ref = ${'mua-hang.document:' + id} AND role <> 'ledger' ORDER BY 1, 2`.execute(db)).rows;

const nhapDuyet = async (no: string, date: string) => {
  const s = await call(t, 'POST', '/api/v1/purchase/documents', {
    kind: 'receipt', docDate: date, branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {}, purposeCode: 'MUA-HH',
    invoice: { no, date }, outsideOrder: { reason: 'thử' },
    lines: [{ lineKey: 'a', sku: SKU, name: 'Hàng thử', unit: 'Hộp', qty: 10, price: 100_000, taxCode: 'V08', lineType: 'buy' }],
  });
  expect(s.status, JSON.stringify(s.body)).toBe(201);
  const id = String(s.body.data.id);
  await call(t, 'POST', `/api/v1/purchase/documents/${id}/submit`, {});
  const a = await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`, {});
  expect(a.status, JSON.stringify(a.body).slice(0, 600)).toBe(200);
  return id;
};
const traDuyet = async (body: Record<string, unknown>) => {
  const s = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'payment', docDate: '2026-10-25', branchCode: 'CN01', partnerCode: NCC, lines: [], ...body });
  expect(s.status, JSON.stringify(s.body)).toBe(201);
  const id = String(s.body.data.id);
  await call(t, 'POST', `/api/v1/purchase/documents/${id}/submit`, {});
  const a = await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`, {});
  expect(a.status, JSON.stringify(a.body).slice(0, 600)).toBe(200);
  return id;
};

beforeAll(async () => {
  t = await setupTenant();
  tid = String((await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id);
  await call(t, 'POST', '/api/v1/warehouses', { code: 'K-MDD', branchCode: 'CN01', name: 'Kho thử', isDefault: true });
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC thử mục đích dòng', kind: 'supplier' });
  const p = await call(t, 'PUT', `/api/v1/catalog/products/${SKU}?new=1`, { name: 'Hàng thử', unit: 'Hộp', taxInCode: 'V08', taxOutCode: 'R08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true, isPurchaseDefault: true }], ...ack });
  expect(p.status, JSON.stringify(p.body)).toBe(200);
  await call(t, 'GET', '/api/v1/posting/purposes'); // gieo mục đích mua mặc định
}, 60_000);
afterAll(async () => { await t.app.close(); });

const tong = async (p: string, cot: 'debit' | 'credit') => Number((await sql<{ v: string | null }>`SELECT SUM(${sql.ref(cot)}) AS v FROM ledger_balances_daily
  WHERE tenant_id = ${tid}::bigint AND account_code LIKE ${p + '%'}`.execute(db)).rows[0]?.v ?? 0);

// [2026-12-08 11:40 AM Nguyễn Văn Thủy] MH — đổi theo chốt 08/12: MỌI CHỨNG TỪ MUA LÀ NHẬP KHO (kể cả CCDC, dịch vụ); mục đích chỉ ghi việc dùng.
//   Dùng ngay → phiếu xuất kho theo mục đích xuất (XDUNG-CCDC: Nợ 242 / Có kho), phiếu nhập mua là chứng từ cha (đóng góp)
const ton = async () => Number((await sql<{ q: string }>`SELECT COALESCE(SUM(qty), 0)::text AS q FROM inventory_movements WHERE tenant_id = ${tid}::bigint AND sku = ${SKU}`.execute(db)).rows[0]!.q);
const lapDuyet = async (body: Record<string, unknown>) => {
  const s = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'receipt', branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {}, outsideOrder: { reason: 'thử' }, ...body });
  expect(s.status, JSON.stringify(s.body)).toBe(201);
  const id = String(s.body.data.id);
  await call(t, 'POST', `/api/v1/purchase/documents/${id}/submit`, {});
  const a = await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`, {});
  expect(a.status, JSON.stringify(a.body).slice(0, 800)).toBe(200);
  return id;
};

describe('Mua hàng luôn nhập kho — mục đích chỉ ghi việc dùng, xuất dùng từ phiếu nhập', () => {
  let idCcdc = '';
  it('dòng CCDC và dòng hàng hoá đều vào kho (Nợ TK kho), tồn tăng đủ', async () => {
    const k242 = await tong('242', 'debit'), k156 = await tong('156', 'debit'), t0 = await ton();
    idCcdc = await lapDuyet({ docDate: '2026-10-05', invoice: { no: 'MDD-01', date: '2026-10-05' }, lines: [
      { lineKey: 'a', sku: SKU, name: 'Hàng thử', unit: 'Hộp', qty: 10, price: 100_000, taxCode: 'V08', lineType: 'buy' },
      { lineKey: 'b', sku: SKU, name: 'Kệ trưng bày', unit: 'Hộp', qty: 1, price: 2_000_000, taxCode: 'V08', lineType: 'buy', purposeCode: 'MUA-CCDC' }, // mục đích dòng cũ — bỏ qua
    ] });
    expect(await tong('242', 'debit') - k242).toBe(0);
    expect(await tong('156', 'debit') - k156).toBe(3_000_000);
    expect(await ton() - t0).toBe(11);
  }, 120_000);

  it('xuất dùng từ phiếu nhập: phiếu xuất kho theo mục đích XDUNG-CCDC → Nợ 242 / Có kho; phiếu nhập mua là chứng từ cha', async () => {
    const k242 = await tong('242', 'debit'), t0 = await ton();
    const x = await call(t, 'POST', '/api/v1/kho/phieu-xuat', { key: 'xdung-mdd-0001', docDate: '2026-10-06', branchCode: 'CN01', purposeCode: 'XDUNG-CCDC',
      parentRef: `mua-hang.document:${idCcdc}`, lines: [{ lineKey: 'l1', sku: SKU, name: 'Kệ trưng bày', unit: 'Hộp', qty: 1 }] });
    expect([200, 201], JSON.stringify(x.body)).toContain(x.status);
    expect(await ton() - t0).toBe(0); // NT-KHO-010: chờ duyệt
    // Sửa phiếu chờ (không gửi lại chứng từ cha): vẫn giữ phiếu nhập mua là chứng từ cha.
    const sua = await call(t, 'POST', '/api/v1/kho/phieu-xuat', { key: 'xdung-mdd-0001', sua: true, docDate: '2026-10-06', branchCode: 'CN01', purposeCode: 'XDUNG-CCDC',
      description: 'Sửa diễn giải', lines: [{ lineKey: 'l1', sku: SKU, name: 'Kệ trưng bày', unit: 'Hộp', qty: 1 }] });
    expect(sua.status, JSON.stringify(sua.body)).toBe(200);
    const kt = await nguoiDuyet(t);
    const dy = await call(kt, 'POST', '/api/v1/kho/phieu-xuat/duyet', { docKey: x.body.data.docKey });
    expect(dy.status, JSON.stringify(dy.body)).toBe(200);
    expect(await ton() - t0).toBe(-1);
    void k242; // giá trị Nợ 242 có khi chạy giá vốn bình quân cuối kỳ
    const l = await sql<{ to_ref: string }>`SELECT to_ref FROM document_links WHERE tenant_id = ${tid}::bigint AND from_ref = ${'kho.xuat:kho:xk:xdung-mdd-0001'} AND role = 'source'`.execute(db);
    expect(l.rows.map((r) => r.to_ref)).toEqual([`mua-hang.document:${idCcdc}`]);
    const sai = await call(t, 'POST', '/api/v1/kho/phieu-xuat', { key: 'xdung-mdd-0002', docDate: '2026-10-06', branchCode: 'CN01', purposeCode: 'XDUNG-CCDC',
      parentRef: 'mua-hang.document:999999999', lines: [{ lineKey: 'l1', sku: SKU, qty: 1 }] });
    expect(sai.status).toBe(400);
  }, 120_000);

  // [2026-12-08 02:30 PM Nguyễn Văn Thủy] MH — mục đích đầu phiếu không qua kho / dịch vụ: cùng form mua hàng, không phân kho, không ghi kho,
  //   Nợ TK của mục đích (gợi ý) — sửa được từng dòng (đóng góp)
  it('mục đích dịch vụ ở đầu phiếu: không vào kho, không phân kho, Nợ TK mục đích; dòng sửa TK thì theo TK dòng', async () => {
    const k156 = await tong('156', 'debit'), k331 = await tong('331', 'credit'), k133 = await tong('133', 'debit'), k642 = await tong('642', 'debit'), k641 = await tong('641', 'debit'), t0 = await ton();
    const id = await lapDuyet({ docDate: '2026-10-07', invoice: { no: 'MDD-03', date: '2026-10-07' }, purposeCode: 'MUA-DV-QL', warehouseCode: 'K-MDD', lines: [
      { lineKey: 'a', sku: SKU, name: 'Phí vận chuyển', unit: 'Hộp', qty: 1, price: 1_000_000, taxCode: 'V08', lineType: 'buy' },
      { lineKey: 'b', sku: SKU, name: 'Phí quảng cáo', unit: 'Hộp', qty: 1, price: 500_000, taxCode: 'V08', lineType: 'buy', account: '64178' },
    ] });
    expect(await tong('156', 'debit') - k156).toBe(0);
    expect(await ton() - t0).toBe(0);
    expect(await tong('642', 'debit') - k642).toBe(1_000_000);
    expect(await tong('641', 'debit') - k641).toBe(500_000);
    expect(await tong('133', 'debit') - k133).toBe(120_000);
    expect(await tong('331', 'credit') - k331).toBe(1_620_000);
    const g = await call(t, 'GET', `/api/v1/purchase/documents/${id}`);
    expect(JSON.stringify(g.body)).not.toContain('K-MDD');
  }, 120_000);

  // [2026-12-08 10:00 PM Nguyễn Văn Thủy] TS — mục đích CCDC dùng ngay: thẻ khai ngay trên dòng phiếu mua; chưa đủ thẻ thì không duyệt,
  //   duyệt xong thẻ nối về chứng từ mua + phiếu ghi tăng (tài liệu 48) (đóng góp)
  it('CCDC dùng ngay: dòng chưa khai thẻ thì không duyệt; khai đủ 3 thẻ (mỗi chiếc một thẻ) thì duyệt, thẻ nối về phiếu mua', async () => {
    const dong = (codes?: string[]) => [{ lineKey: 'a', sku: SKU, name: 'Máy khoan', unit: 'Hộp', qty: 3, price: 800_000, taxCode: 'V08', lineType: 'buy', ...(codes ? { assetCodes: codes } : {}) }];
    const s0 = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'receipt', branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {}, outsideOrder: { reason: 'thử' },
      docDate: '2026-10-08', invoice: { no: 'MDD-04', date: '2026-10-08' }, purposeCode: 'MUA-CCDC', lines: dong() });
    expect(s0.status, JSON.stringify(s0.body)).toBe(201);
    const id0 = String(s0.body.data.id);
    await call(t, 'POST', `/api/v1/purchase/documents/${id0}/submit`, {});
    const a0 = await call(t, 'POST', `/api/v1/purchase/documents/${id0}/approve`, {});
    expect(a0.status).not.toBe(200);
    expect(JSON.stringify(a0.body)).toContain('chưa khai');
    // [2026-12-09 09:00 AM Nguyễn Văn Thủy] TS — mỗi cái một thẻ: mua 3 cái mà khai một thẻ số lượng 3 → vẫn chặn (đóng góp)
    const gop = await call(t, 'POST', '/api/v1/assets', { code: 'CC90009', name: 'Máy khoan', kind: 'tool', branchCode: 'CN01', unit: 'Cái', quantity: 3, startDate: '2026-10-08', originalCost: 2_400_000,
      usefulLifeMonths: 12, depreciationAccount: '24218', expenseAccount: '64278' });
    expect(gop.status, JSON.stringify(gop.body)).toBe(201);
    const s1 = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'receipt', branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {}, outsideOrder: { reason: 'thử' },
      docDate: '2026-10-08', invoice: { no: 'MDD-04B', date: '2026-10-08' }, purposeCode: 'MUA-CCDC', lines: dong(['CC90009']) });
    expect(s1.status, JSON.stringify(s1.body)).toBe(201);
    await call(t, 'POST', `/api/v1/purchase/documents/${String(s1.body.data.id)}/submit`, {});
    const a1 = await call(t, 'POST', `/api/v1/purchase/documents/${String(s1.body.data.id)}/approve`, {});
    expect(a1.status).not.toBe(200);
    expect(JSON.stringify(a1.body)).toContain('mỗi thẻ một cái');
    const ma = ['CC90001', 'CC90002', 'CC90003'];
    for (const code of ma) {
      const c = await call(t, 'POST', '/api/v1/assets', { code, name: 'Máy khoan', kind: 'tool', branchCode: 'CN01', unit: 'Cái', quantity: 1, startDate: '2026-10-08', originalCost: 800_000,
        usefulLifeMonths: 12, depreciationAccount: '24218', expenseAccount: '64278' });
      expect(c.status, JSON.stringify(c.body)).toBe(201);
    }
    const id = await lapDuyet({ docDate: '2026-10-08', invoice: { no: 'MDD-05', date: '2026-10-08' }, purposeCode: 'MUA-CCDC', lines: dong(ma) });
    // Tài sản nhận sự kiện mua-hang.receipt.asset-cards-posted (không ghi bảng tài sản từ phân hệ mua — SC-MOD-2)
    await dispatchOnce({ consumers: ['tai-san.asset-cards-from-purchase'], limit: 100 });
    const so = (await sql<{ doc_no: string }>`SELECT doc_no FROM purchase_documents WHERE id = ${id}::bigint`.execute(db)).rows[0]!.doc_no;
    expect(so).not.toBe('');
    const the = await sql<{ code: string; source_doc_no: string | null; n: string }>`SELECT a.code, a.source_doc_no, (SELECT COUNT(*) FROM asset_events e WHERE e.asset_id = a.id AND e.kind = 'increase')::text AS n
      FROM assets a WHERE a.tenant_id = ${tid}::bigint AND a.code IN ('CC90001', 'CC90002', 'CC90003') ORDER BY 1`.execute(db);
    expect(the.rows.map((r) => [r.source_doc_no, r.n])).toEqual(ma.map(() => [so, '1']));
  }, 120_000);

  // [2026-12-09 09:00 AM Nguyễn Văn Thủy] HT — cột TK trên lưới: dòng nhập kho chọn TK kho 1562, TK công nợ 3319, TK thuế 1332 → bút toán theo TK đã chọn;
  //   để thả: không khoá nhóm TK, không chặn duyệt (đóng góp)
  it('cột TK trên lưới: TK kho / TK công nợ / TK thuế chọn trên dòng thắng TK gợi ý (để thả, kế toán tự chọn)', async () => {
    const k1562 = await tong('1562', 'debit'), c3319 = await tong('3319', 'credit'), k1332 = await tong('1332', 'debit'), k1561 = await tong('1561', 'debit');
    await lapDuyet({ docDate: '2026-10-12', invoice: { no: 'MDD-TK1', date: '2026-10-12' }, lines: [
      { lineKey: 'a', sku: SKU, name: 'Hàng thử', unit: 'Hộp', qty: 10, price: 100_000, taxCode: 'V08', lineType: 'buy', account: '1562', accounts: { payable: '3319', tax: '1332' } },
      { lineKey: 'b', sku: SKU, name: 'Hàng thử', unit: 'Hộp', qty: 1, price: 50_000, taxCode: 'V08', lineType: 'buy' },
    ] });
    expect(await tong('1562', 'debit') - k1562).toBe(1_000_000);
    expect(await tong('1332', 'debit') - k1332).toBe(80_000);
    expect(await tong('3319', 'credit') - c3319).toBe(1_080_000);
    expect(await tong('1561', 'debit') - k1561).toBe(50_000);
  }, 120_000);

  // [2026-12-13 Nguyễn Văn Thủy] UXMH — chứng từ mua dịch vụ, chi phí (phiếu nhập mục đích chi phí): không chọn phiếu nhập → ghi sổ như chi phí;
  //   chọn phiếu nhập hàng đã ghi sổ (phanBoVao) → thành tiền vào giá nhập (Nợ kho / Có 331), không vào TK chi phí (đóng góp)
  it('chứng từ dịch vụ, chi phí: ghi sổ độc lập; chọn phân bổ thì vào giá nhập kho của phiếu nhập hàng', async () => {
    const pn = await nhapDuyet('MDD-CP1', '2026-10-09');
    const k156 = await tong('156', 'debit'), k642 = await tong('642', 'debit');
    const dv = { lineKey: 'a', sku: SKU, name: 'Cước vận chuyển', unit: 'Hộp', qty: 1, price: 200_000, taxCode: 'V08', lineType: 'buy' };
    await lapDuyet({ docDate: '2026-10-09', invoice: { no: 'MDD-CP2', date: '2026-10-09' }, purposeCode: 'MUA-DV-QL', lines: [dv] });
    expect(await tong('642', 'debit') - k642).toBe(200_000);
    expect(await tong('156', 'debit') - k156).toBe(0);
    const cp = await lapDuyet({ docDate: '2026-10-09', invoice: { no: 'MDD-CP3', date: '2026-10-09' }, purposeCode: 'MUA-DV-QL', phanBoVao: [pn], lines: [dv] });
    expect(await lienKet(cp)).toContainEqual({ to_ref: 'mua-hang.document:' + pn, role: 'attachesTo' });
    expect(await tong('642', 'debit') - k642).toBe(200_000);
    expect(await tong('156', 'debit') - k156).toBe(200_000);
  }, 120_000);

  // [2026-12-13 Nguyễn Văn Thủy] UXMH — phân bổ tay một chứng từ chi phí cho nhiều phiếu nhập; tổng lệch thì chặn ghi sổ (đóng góp)
  it('chứng từ chi phí phân bổ tay cho 2 phiếu nhập: đúng tổng thì ghi sổ, lệch tổng thì chặn', async () => {
    const p1 = await nhapDuyet('MDD-PT1', '2026-10-10'), p2 = await nhapDuyet('MDD-PT2', '2026-10-10');
    const k156 = await tong('156', 'debit');
    const dv = { lineKey: 'a', sku: SKU, name: 'Cước', unit: 'Hộp', qty: 1, price: 200_000, taxCode: 'V08', lineType: 'buy' };
    const lech = await call(t, 'POST', '/api/v1/purchase/documents', { kind: 'receipt', branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false, orderDiscount: {}, docDate: '2026-10-10', invoice: { no: 'MDD-PT3', date: '2026-10-10' }, purposeCode: 'MUA-DV-QL', phanBoVao: [p1, p2], phanBoTay: { [p1]: 150_000, [p2]: 40_000 }, lines: [dv] });
    expect(lech.status, JSON.stringify(lech.body)).toBe(201);
    expect((await call(t, 'POST', `/api/v1/purchase/documents/${lech.body.data.id}/approve`)).status).not.toBe(200);
    const ok = await lapDuyet({ docDate: '2026-10-10', invoice: { no: 'MDD-PT4', date: '2026-10-10' }, purposeCode: 'MUA-DV-QL', phanBoVao: [p1, p2], phanBoTay: { [p1]: 150_000, [p2]: 50_000 }, lines: [dv] });
    expect(ok).toBeTruthy();
    expect(await tong('156', 'debit') - k156).toBe(200_000);
  }, 120_000);
});
void lienKet; void nhapDuyet; void traDuyet;
