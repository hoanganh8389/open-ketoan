// [2026-12-22 04:08 PM Võ Hoàng] S047-19 — lát C: CK ghi tay 'Trên phiếu' đọc qua laCkTrenPhieu; phiếu có CK trên đơn và CKTT ghi tay — mã CTKM của dòng, bản đông kết và bút toán giữ nguyên (so ảnh chụp mã cũ / mã mới) (đóng góp)
import { writeFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CK_TREN_PHIEU, ctkmCuaDong, laCkTrenPhieu, type PromoRow } from '@bizcity/mua-hang-domain';
import { call, setupTenant, type TestCtx } from './helpers.js';

describe('S047-19 lát C — hàm đọc chung', () => {
  it('nhận giá trị đã lưu, không nhận mã chính sách', () => {
    expect(CK_TREN_PHIEU).toBe('Trên phiếu'); // dữ liệu cũ mang đúng giá trị này — không được đổi
    expect(laCkTrenPhieu({ policy: 'Trên phiếu' })).toBe(true);
    for (const p of ['CK-01', '', undefined, null, 'trên phiếu']) expect(laCkTrenPhieu({ policy: p })).toBe(false);
  });
  it('mã CTKM của dòng bỏ CK ghi tay như trước, giữ mã chính sách', () => {
    const rows = [
      { key: '1', status: 'applied', kind: 'trade_discount', policy: 'Trên phiếu', name: '', text: '' },
      { key: '2', status: 'applied', kind: 'payment_discount', policy: 'CKTT-01', name: '', text: '' },
      { key: '3', status: 'applied', kind: 'item_discount', policy: 'CK-A', name: '', text: '', sku: 'A', lineKey: 'L1' },
    ] as PromoRow[];
    expect(ctkmCuaDong(rows, { lineKey: 'L1', sku: 'A', lineType: 'buy' })).toEqual(['CKTT-01', 'CK-A']);
  });
});

let t: TestCtx;
const NCC = 'NCC-S04719C';
beforeAll(async () => {
  t = await setupTenant();
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC thử S047-19 lát C', kind: 'supplier' });
  await call(t, 'POST', '/api/v1/warehouses', { code: 'S19C-K', branchCode: 'CN01', name: 'Kho thử S047-19 C', isDefault: true });
  for (const sku of ['S19C-A', 'S19C-B']) await call(t, 'PUT', `/api/v1/catalog/products/${sku}?new=true`, { name: `Hàng thử ${sku}`, unit: 'Hộp', taxInCode: 'V08' });
}, 120_000);
afterAll(async () => { await t.app.close(); });

describe('S047-19 lát C — phiếu nhập có CK ghi tay trên phiếu', () => {
  it('lưu, duyệt: không ghi "Trên phiếu" làm mã CTKM; bút toán như trước', async () => {
    const dong = (sku: string, qty: number, price: number) => ({ lineKey: sku, sku, name: sku, unit: 'Hộp', qty, price, taxCode: 'V08', lineType: 'buy' });
    const r = await call(t, 'POST', '/api/v1/purchase/documents', {
      kind: 'receipt', outsideOrder: { reason: 'Phép thử S047-19 lát C' }, docDate: '2026-10-05', branchCode: 'CN01', warehouseCode: 'S19C-K', partnerCode: NCC, priceIncludesVat: false,
      orderDiscount: { amount: 50_000 }, cktt: { pct: 2 }, lines: [dong('S19C-A', 10, 100_000), dong('S19C-B', 5, 60_000)],
    });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const ok = await call(t, 'POST', `/api/v1/purchase/documents/${r.body.data.id}/approve`);
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    const d = (await call(t, 'GET', `/api/v1/purchase/documents/${r.body.data.id}`)).body.data as { doc: { lines: { sku: string; ctkm?: string[] }[]; frozen?: unknown; links: { role: string; eventId: string }[]; totals: unknown }; analysis: { calc: { trace: { policy: string; kind: string; amount?: number }[]; orderDiscount: number; payable: number } } };
    expect(d.doc.lines.flatMap((l) => l.ctkm ?? [])).not.toContain('Trên phiếu');
    const trace = d.analysis.calc.trace.filter((x) => x.kind === 'trade_discount' || x.kind === 'payment_discount');
    expect(trace.map((x) => x.policy)).toEqual(['Trên phiếu', 'Trên phiếu']); // vết giữ nguyên giá trị đã lưu
    const butToan = [];
    for (const l of d.doc.links) butToan.push({ role: l.role, entries: (await call(t, 'GET', `/api/v1/documents/${l.eventId}`)).body.data.entries });
    expect(butToan.length).toBeGreaterThan(0);
    const anh = { ctkm: d.doc.lines.map((l) => [l.sku, l.ctkm ?? []]), frozen: d.doc.frozen ?? null, totals: d.doc.totals, trace, orderDiscount: d.analysis.calc.orderDiscount, payable: d.analysis.calc.payable, butToan };
    // So trước / sau: S04719_SNAPSHOT=<tệp> ghi ảnh chụp để so hai lần chạy (mã cũ / mã mới)
    if (process.env.S04719_SNAPSHOT) writeFileSync(process.env.S04719_SNAPSHOT, JSON.stringify(anh, null, 1));
  });
});
