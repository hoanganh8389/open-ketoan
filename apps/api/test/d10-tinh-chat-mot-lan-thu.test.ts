// [2026-12-25 07:57 PM Johnny Chu - Chu Hoàng Anh] D10-TINH-CHAT — test tính chất D10: một lần thu gửi n lần qua nhiều cửa chỉ làm tiền tăng một lần (audit ERP10K #9)
/**
 * Tính chất P-D10 (Silk `cash.one-collection-one-entry`, BL-03, L1-C12):
 *   với MỌI lần thu c (một `collectionId`, số tiền A) và MỌI chuỗi n lần gửi (2 ≤ n ≤ 5) gồm phiếu bán thu ngay, các phiếu thu khác nhau,
 *   gửi lại đúng chứng từ đã gửi (hết giờ) và gửi đồng thời, theo MỌI thứ tự:
 *     - tiền mặt ròng (Nợ − Có TK 111) trên sổ của mọi chứng từ mang c đúng bằng A — không 0, không 2A;
 *     - khi phiếu bán đã có trong chuỗi, công nợ 131 của khách qua các chứng từ đó về 0 (doanh thu ghi, tiền chỉ một lần).
 * Ca sinh bằng PRNG có hạt giống (không thêm gói): D10_SEED (mặc định 20261225), D10_CASES (mặc định 12).
 * Đỏ thì thông điệp in hạt giống, số ca và chuỗi gửi để chạy lại đúng ca đó. Oracle là bút toán trên sổ, không dùng luật của cửa nạp.
 * Dữ liệu giả lập.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb } from '../src/db/client.js';
import { call, saleDoc, setupTenant, type TestCtx } from './helpers.js';

const SEED = Number(process.env.D10_SEED ?? 20261225);
const CASES = Number(process.env.D10_CASES ?? 12);
const A = 400_000;
const partner = { code: '0900000410', name: 'Khách giả lập P-D10' };

/** mulberry32 — PRNG nhỏ, tất định theo hạt giống. */
function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const sale = (key: string, cid: string) => ({
  ...saleDoc({
    docKey: key, docNo: key, partner, invoice: undefined,
    lines: [{ lineKey: 'l1', sku: 'PD10', name: 'Hàng giả lập', unit: 'Cái', qty: 1, amountBeforeTax: A, taxCode: 'R00', taxAmount: 0 }],
    payments: [], totals: { beforeTax: A, tax: 0, total: A },
  }),
  payments: [{ methodCode: 'TM', amount: A, reference: `PT-${key}`, collectionId: cid }],
});
const receipt = (key: string, saleKey: string, cid: string) => ({
  docType: 'customer_payment', docKey: key, docNo: key, branchCode: 'CN01', docDate: '2026-10-05', partner, methodCode: 'TM', collectionId: cid,
  lines: [{ lineKey: 'l1', amount: A, invoiceDocKey: saleKey }], totals: { total: A },
});

type Step = { kind: 'sale' | 'receipt' | 'resend'; key: string; doc: unknown; together: boolean };

/** Một chuỗi gửi: một phiếu bán, 1–3 phiếu thu khác nhau, có thể gửi lại một chứng từ đã gửi; thứ tự và nhóm gửi đồng thời ngẫu nhiên. */
function plan(r: () => number, i: number): { cid: string; keys: string[]; steps: Step[]; hasSale: boolean } {
  const cid = `PD10-${SEED}-${i}`;
  const saleKey = `${cid}-S`;
  const hasSale = r() < 0.85;
  const docs: Step[] = [];
  if (hasSale) docs.push({ kind: 'sale', key: saleKey, doc: sale(saleKey, cid), together: false });
  const nReceipts = 1 + Math.floor(r() * 3);
  for (let k = 0; k < nReceipts; k++) { const key = `${cid}-R${k}`; docs.push({ kind: 'receipt', key, doc: receipt(key, saleKey, cid), together: false }); }
  if (docs.length < 2) { const key = `${cid}-R9`; docs.push({ kind: 'receipt', key, doc: receipt(key, saleKey, cid), together: false }); }
  docs.sort(() => r() - 0.5);
  const steps = docs.slice(0, 5);
  if (steps.length < 5 && r() < 0.6) { const again = steps[Math.floor(r() * steps.length)]!; steps.push({ ...again, kind: 'resend' }); }
  for (const s of steps) s.together = r() < 0.4;
  return { cid, keys: [...new Set(steps.map((s) => s.key))], steps, hasSale };
}

let ctx: TestCtx;
beforeAll(async () => { ctx = await setupTenant(); }, 300_000);
afterAll(async () => { await ctx.app.close(); await closeDb(); });

const send = (doc: unknown) => call(ctx, 'POST', '/api/v1/documents', doc);

/** Nợ − Có theo tiền tố tài khoản trên các bút toán đã ghi (không tính bút toán đảo) của các chứng từ nêu theo docKey. */
async function net(prefix: string, keys: string[]): Promise<number> {
  let total = 0;
  for (const key of keys) {
    const list = await call(ctx, 'GET', `/api/v1/documents?search=${encodeURIComponent(key)}`);
    const found = list.body.data.find((d: any) => d.docKey === key);
    if (!found) continue;
    const one = await call(ctx, 'GET', `/api/v1/documents/${found.id}`);
    expect(one.status, JSON.stringify(one.body)).toBe(200);
    for (const e of one.body.data.entries.filter((x: any) => x.status === 'posted' && !x.isReversal)) {
      for (const l of e.lines) if (String(l.accountCode).startsWith(prefix)) total += Number(l.debit) - Number(l.credit);
    }
  }
  return total;
}

describe('P-D10 — một lần thu gửi nhiều lần qua nhiều cửa: tiền tăng đúng một lần', () => {
  it(`P-D10 tiền mặt của mọi chứng từ cùng mã lần thu = một lần thu (hạt giống ${SEED}, ${CASES} ca)`, async () => {
    const r = prng(SEED);
    for (let i = 0; i < CASES; i++) {
      const p = plan(r, i);
      const trace = `hạt giống ${SEED} · ca ${i} · chuỗi ${p.steps.map((s) => `${s.kind}:${s.key}${s.together ? '*' : ''}`).join(' → ')} (* = gửi đồng thời với bước kề)`;
      // Các bước đánh dấu `together` liền nhau được gửi cùng lúc; còn lại gửi lần lượt.
      for (let j = 0; j < p.steps.length;) {
        const batch = [p.steps[j]!];
        while (batch[0]!.together && j + batch.length < p.steps.length && p.steps[j + batch.length]!.together) batch.push(p.steps[j + batch.length]!);
        const res = await Promise.all(batch.map((s) => send(s.doc)));
        for (const x of res) expect(x.status, `${trace}\n${JSON.stringify(x.body)}`).toBeLessThan(500);
        j += batch.length;
      }
      expect(await net('111', p.keys), `tiền mặt — ${trace}`).toBe(A);
      if (p.hasSale) expect(await net('131', p.keys), `công nợ khách — ${trace}`).toBe(0);
    }
  }, 600_000);
});
