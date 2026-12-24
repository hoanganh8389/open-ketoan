// [2026-12-20 09:35 PM Johnny Chu - Chu Hoàng Anh] BL-03 — ca tái hiện D10: cùng một lần thu đến từ phiếu bán (sale.payments) và phiếu thu (customer_payment)
/**
 * BL-03 · D10 (L1-C12): một lần thu chỉ ghi tiền một lần khi đến từ hai cửa (docs/silk/cash.one-collection-one-entry.silk.md).
 * Định danh là `collectionId` do bên nhận tiền cấp. Ca đối chứng: máy đo đọc đúng sổ, hai lần trả thật cùng số tiền vẫn được nhận.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setSetting } from '@bizcity/platform/core/settings';
import { closeDb, db } from '../src/db/client.js';
import { call, saleDoc, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
beforeAll(async () => { ctx = await setupTenant(); });
afterAll(async () => { await ctx.app.close(); await closeDb(); });

const AMOUNT = 400_000;
const partner = { code: '0900000400', name: 'Khách giả lập D10' };

const sale = (key: string, total: number, paid: number, ref: string) => saleDoc({
  docKey: key, docNo: key, partner, invoice: undefined,
  lines: [{ lineKey: 'l1', sku: 'BL03', name: 'Hàng giả lập', unit: 'Cái', qty: 1, amountBeforeTax: total, taxCode: 'R00', taxAmount: 0 }],
  payments: paid ? [{ methodCode: 'TM', amount: paid, reference: ref }] : [],
  totals: { beforeTax: total, tax: 0, total },
});
const receipt = (key: string, saleKey: string, ref: string) => ({
  docType: 'customer_payment', docKey: key, docNo: ref, branchCode: 'CN01', docDate: '2026-10-05', partner, methodCode: 'TM',
  lines: [{ lineKey: 'l1', amount: AMOUNT, invoiceDocKey: saleKey }], totals: { total: AMOUNT },
});

const send = (doc: unknown) => call(ctx, 'POST', '/api/v1/documents', doc);
const posted = async (doc: unknown) => {
  const r = await send(doc);
  expect(r.body.data?.status, JSON.stringify(r.body)).toBe('posted');
};

/** Tiền mặt ròng (Nợ − Có nhóm 111) trên sổ của các chứng từ nêu theo docKey. Chứng từ không được nhận / đang chờ thì góp 0. */
async function cashFor(...keys: string[]): Promise<number> {
  let total = 0;
  for (const key of keys) {
    const list = await call(ctx, 'GET', `/api/v1/documents?search=${encodeURIComponent(key)}`);
    const found = list.body.data.find((d: any) => d.docKey === key);
    if (!found) continue;
    const one = await call(ctx, 'GET', `/api/v1/documents/${found.id}`);
    expect(one.status, JSON.stringify(one.body)).toBe(200);
    for (const e of one.body.data.entries.filter((x: any) => x.status === 'posted' && !x.isReversal)) {
      for (const l of e.lines) if (String(l.accountCode).startsWith('111')) total += Number(l.debit) - Number(l.credit);
    }
  }
  return total;
}

describe('BL-03 — đối chứng', () => {
  it('phiếu bán thu ngay 400.000 ghi tiền đúng một lần (máy đo đọc đúng sổ)', async () => {
    await posted(sale('C0-SALE', AMOUNT, AMOUNT, 'TXN-C0'));
    expect(await cashFor('C0-SALE')).toBe(AMOUNT);
  });

  it('hai lần trả hợp lệ cùng 400.000 cho một bill 1.000.000 đều được nhận', async () => {
    await posted(sale('C1-SALE', 1_000_000, 0, ''));
    await posted(receipt('C1-R1', 'C1-SALE', 'TXN-C1-A'));
    await posted(receipt('C1-R2', 'C1-SALE', 'TXN-C1-B'));
    expect(await cashFor('C1-SALE', 'C1-R1', 'C1-R2')).toBe(2 * AMOUNT);
  });

  it('trả 400.000 lúc bán rồi trả tiếp 400.000 khác (mã giao dịch khác) đều được nhận', async () => {
    await posted(sale('C2-SALE', 1_000_000, AMOUNT, 'TXN-C2-A'));
    await posted(receipt('C2-R', 'C2-SALE', 'TXN-C2-B'));
    expect(await cashFor('C2-SALE', 'C2-R')).toBe(2 * AMOUNT);
  });
});

// [2026-12-20 11:33 PM Johnny Chu - Chu Hoàng Anh] BL-03 — luật mã lần thu
const paid = (key: string, total: number, amount: number, cid?: string, methodCode = 'TM') => ({
  ...sale(key, total, 0, ''), payments: [{ methodCode, amount, reference: `PT-${key}`, ...(cid ? { collectionId: cid } : {}) }],
});
const got = (key: string, saleKey: string, cid?: string, amount = AMOUNT) => ({
  ...receipt(key, saleKey, key), ...(cid ? { collectionId: cid } : {}),
  lines: [{ lineKey: 'l1', amount, invoiceDocKey: saleKey }], totals: { total: amount },
});
/** Số dư công nợ của khách trên TK 131 qua các chứng từ nêu. */
async function receivableFor(...keys: string[]): Promise<number> {
  let total = 0;
  for (const key of keys) {
    const list = await call(ctx, 'GET', `/api/v1/documents?search=${encodeURIComponent(key)}`);
    const found = list.body.data.find((d: any) => d.docKey === key);
    if (!found) continue;
    const one = await call(ctx, 'GET', `/api/v1/documents/${found.id}`);
    for (const e of one.body.data.entries.filter((x: any) => x.status === 'posted' && !x.isReversal)) {
      for (const l of e.lines) if (String(l.accountCode).startsWith('131')) total += Number(l.debit) - Number(l.credit);
    }
  }
  return total;
}
const codes = async (doc: unknown): Promise<string[]> => {
  const r = await call(ctx, 'POST', '/api/v1/intake/preflight', { document: doc });
  return (r.body.data?.findings ?? []).map((f: any) => f.code);
};

// [2026-12-24 11:17 AM Johnny Chu - Chu Hoàng Anh] L1-C12 — mã ca trong tên để scoreboard tính (test chạy CSDL thật)
describe('BL-03 — D10 (L1-C12): cùng một lần thu đến từ hai cửa', () => {
  it('phiếu bán rồi phiếu thu cùng mã lần thu: tiền ghi một lần, phiếu thu giữ chờ và chỉ tới phiếu đã ghi', async () => {
    await posted(paid('D10a-SALE', AMOUNT, AMOUNT, 'CID-A'));
    const r = await send(got('D10a-R', 'D10a-SALE', 'CID-A'));
    expect(r.body.data.status, JSON.stringify(r.body)).toBe('pending');
    expect(r.body.data.error.code).toBe('IN-BIZ-008');
    expect(r.body.data.error.message).toContain('D10a-SALE');
    expect(await cashFor('D10a-SALE', 'D10a-R')).toBe(AMOUNT);
    expect(await receivableFor('D10a-SALE', 'D10a-R')).toBe(0);
    expect(await codes(got('D10a-R', 'D10a-SALE', 'CID-A'))).toContain('IN-BIZ-008');
  });

  it('phiếu thu đến trước phiếu bán: phiếu bán vẫn ghi doanh thu, không ghi tiền lần nữa, công nợ về 0', async () => {
    await posted(got('D10b-R', 'D10b-SALE', 'CID-B'));
    await posted(paid('D10b-SALE', AMOUNT, AMOUNT, 'CID-B'));
    expect(await cashFor('D10b-SALE', 'D10b-R')).toBe(AMOUNT);
    expect(await cashFor('D10b-SALE')).toBe(0);
    expect(await receivableFor('D10b-SALE', 'D10b-R')).toBe(0);
  });

  it('hai cửa gửi đồng thời: tiền ghi một lần', async () => {
    for (const n of [1, 2, 3]) {
      await Promise.all([send(paid(`D10c${n}-SALE`, AMOUNT, AMOUNT, `CID-C${n}`)), send(got(`D10c${n}-R`, `D10c${n}-SALE`, `CID-C${n}`))]);
      expect(await cashFor(`D10c${n}-SALE`, `D10c${n}-R`)).toBe(AMOUNT);
    }
  });

  it('gửi lại (hết giờ) và phiên bản mới của cùng chứng từ giữ mã của nó', async () => {
    const doc = paid('D10d-SALE', AMOUNT, AMOUNT, 'CID-D');
    await posted(doc);
    expect((await send(doc)).body.data.status).toBe('unchanged');
    await posted({ ...doc, version: 2, description: 'sửa diễn giải' });
    expect(await cashFor('D10d-SALE')).toBe(AMOUNT);
    expect((await send(got('D10d-R', 'D10d-SALE', 'CID-D'))).body.data.status).toBe('pending');
  });

  it('huỷ chứng từ đang giữ thì mã được nhả, cửa kia ghi lại được', async () => {
    await posted(paid('D10e-SALE', AMOUNT, AMOUNT, 'CID-E'));
    const c = await call(ctx, 'POST', '/api/v1/documents/cancel', { docKey: 'D10e-SALE', reason: 'lập sai' });
    expect(c.status, JSON.stringify(c.body)).toBe(200);
    await posted(got('D10e-R', 'D10e-SALE', 'CID-E'));
    expect(await cashFor('D10e-SALE', 'D10e-R')).toBe(AMOUNT);
  });

  it('hoàn một phần có mã riêng, chiều chi: không nhả mã lần thu gốc', async () => {
    await posted(paid('D10f-SALE', AMOUNT, AMOUNT, 'CID-F'));
    await posted({ ...got('D10f-HOAN', 'D10f-SALE', 'CID-F-HOAN', 100_000), direction: 'out' });
    expect(await cashFor('D10f-SALE', 'D10f-HOAN')).toBe(AMOUNT - 100_000);
    expect((await send(got('D10f-R', 'D10f-SALE', 'CID-F'))).body.data.status).toBe('pending');
  });

  it('cùng mã nhưng lệch số tiền, hoặc hai phiếu bán khác nhau: giữ chờ, không chọn bên', async () => {
    await posted(paid('D10g-SALE', AMOUNT, AMOUNT, 'CID-G'));
    for (const doc of [got('D10g-R', 'D10g-SALE', 'CID-G', 300_000), paid('D10g-SALE2', AMOUNT, AMOUNT, 'CID-G')]) {
      const r = await send(doc);
      expect(r.body.data.status, JSON.stringify(r.body)).toBe('pending');
      expect(r.body.data.error.code).toBe('IN-BIZ-009');
    }
    expect(await cashFor('D10g-SALE', 'D10g-R', 'D10g-SALE2')).toBe(AMOUNT);
  });

  it('thiếu mã mà cùng bill, hình thức, số tiền: vẫn ghi và nhắc; đơn vị bật nghiêm thì giữ chờ', async () => {
    await posted(sale('D10h-SALE', AMOUNT, AMOUNT, 'TXN-H'));
    expect(await codes(got('D10h-R', 'D10h-SALE'))).toContain('IN-BIZ-010');
    await posted(got('D10h-R', 'D10h-SALE'));
    expect(await cashFor('D10h-SALE', 'D10h-R')).toBe(2 * AMOUNT);
    const tenant = await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow();
    await db.transaction().execute((trx) => setSetting(trx, { tenantId: tenant.id, actor: 'test', can: () => true }, 'bizcity.intake.collection_check', { value: 'strict', reason: 'kiểm chế độ nghiêm' }));
    await posted(sale('D10i-SALE', AMOUNT, AMOUNT, 'TXN-I'));
    const r = await send(got('D10i-R', 'D10i-SALE'));
    expect(r.body.data.status, JSON.stringify(r.body)).toBe('pending');
    expect(await cashFor('D10i-SALE', 'D10i-R')).toBe(AMOUNT);
  });
});
