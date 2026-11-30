// [2026-11-29 01:30 PM Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-068 chi phí khuyến mại theo chương trình (đóng góp)
/**
 * NT-BH-068 — báo cáo BH24 qua máy chủ thật (`GET /api/v1/m/pos/reports/promo-cost`): số đơn, doanh thu, tiền giảm, quà × giá vốn tháng
 * (tạm tính khi tháng chưa tính), đổi điểm, theo cửa hàng / chứng từ, theo tháng, so hai kỳ, đối chiếu sổ, 403 khi thiếu pos:report.
 * Dữ liệu ở pos-chi-phi-km-mau.ts. Số theo docs/nghiem-thu/ban-hang/NT-BH-068-chi-phi-khuyen-mai-theo-chuong-trinh.md §4.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS, M, PREV_FROM, PREV_TO, THIS_FROM, TODAY, seedChiPhiKm, type Seed } from './pos-chi-phi-km-mau.js';

describe.skipIf(!HAS)('NT-BH-068 — chi phí khuyến mại theo chương trình (máy chủ)', () => {
  let s: Seed;
  const get = async (q: string, who = () => s.ctx) => s.app.inject({ method: 'GET', url: `${M}/reports/promo-cost?${q}`, headers: { authorization: `Bearer ${who().token}` } });
  const data = async (q: string) => { const r = await get(q); expect(r.statusCode, r.body).toBe(200); return r.json() as { data: Record<string, unknown>[]; meta: Record<string, any> }; };

  beforeAll(async () => { s = await seedChiPhiKm('nt-bh-068'); });
  afterAll(async () => { await s?.app.close(); await s?.ctx.app.close(); });

  it('tháng trước: KM-068 1 đơn · 1 quà (2 − 1 trả) · giá vốn 20.000; KM-068-CK giảm 30.000; đổi điểm quà 20.000, voucher 20.000; tổng 2 đơn · 600.000 · 90.000', async () => {
    const r = await data(`from=${PREV_FROM}&to=${PREV_TO}`);
    const row = (k: string) => r.data.find((x) => x.key === k);
    expect(row('KM-068')).toMatchObject({ kind: 'promo', orders: 1, revenue: 300_000, giftQty: 1, giftCost: 20_000, cost: 20_000, ratio: 6.7, provisional: 0 });
    expect(row('KM-068-CK')).toMatchObject({ orders: 1, revenue: 300_000, discount: 30_000, cost: 30_000, ratio: 10 });
    expect(row('@diem-qua')).toMatchObject({ kind: 'loyalty', name: 'Đổi điểm — quà', orders: 1, giftQty: 1, pointsValue: 20_000, cost: 20_000 });
    expect(row('@diem-voucher')).toMatchObject({ kind: 'loyalty', orders: 1, pointsValue: 20_000, cost: 20_000 });
    expect(r.meta.totals).toMatchObject({ orders: 2, revenue: 600_000, cost: 90_000, ratio: 15 });
  });

  it('kỳ tới hôm nay: KM-068 2 đơn · 2 quà · 40.000 · tạm tính 1 (tháng này chưa tính giá vốn)', async () => {
    const r = await data(`from=${PREV_FROM}&to=${TODAY}&kinds=promo&program=KM-068`);
    expect(r.data.map((x) => x.key).sort()).toEqual(['KM-068', 'KM-068-CK']);
    expect(r.data.find((x) => x.key === 'KM-068')).toMatchObject({ orders: 2, revenue: 600_000, giftQty: 2, giftCost: 40_000, provisional: 1, uncosted: 0 });
  });

  it('theo cửa hàng / chứng từ: CN01; đơn O1 +2 (40.000), phiếu trả −1 (−20.000, đơn gốc O1)', async () => {
    expect((await data(`from=${PREV_FROM}&to=${PREV_TO}&view=shop&key=KM-068`)).data).toEqual([expect.objectContaining({ branchCode: 'CN01', orders: 1, giftQty: 1, giftCost: 20_000 })]);
    const docs = (await data(`from=${PREV_FROM}&to=${PREV_TO}&view=doc&key=KM-068&branch=CN01`)).data;
    expect(docs.map((d) => [d.refCode, d.kind, d.giftQty, d.giftCost, d.originalCode])).toEqual([[s.codes[s.o1], 'sale', 2, 40_000, ''], ['TR068', 'return', -1, -20_000, s.codes[s.o1]]]);
  });

  it('theo tháng: KM-068 × CN01 tháng trước 20.000, tháng này 20.000; so hai kỳ: chênh 0', async () => {
    const p = await data(`from=${PREV_FROM}&to=${TODAY}&view=period&period=month&metric=cost&program=KM-068`);
    const [m1, m2] = [PREV_FROM.slice(0, 7), TODAY.slice(0, 7)];
    expect(p.meta.periods).toEqual([m1, m2]);
    expect(p.data.find((x) => x.key === 'KM-068')).toMatchObject({ branchCode: 'CN01', values: { [m1]: 20_000, [m2]: 20_000 }, total: 40_000 });
    const c = await data(`from=${PREV_FROM}&to=${PREV_TO}&view=compare&from2=${THIS_FROM}&to2=${TODAY}`);
    expect(c.data.find((x) => x.key === 'KM-068')).toMatchObject({ orders1: 1, orders2: 1, cost1: 20_000, cost2: 20_000, costDiff: 0, costPct: 0 });
    expect(c.data.find((x) => x.key === 'KM-068-CK')).toMatchObject({ cost1: 30_000, cost2: 0, costDiff: -30_000, costPct: -100 });
  });

  it('đối chiếu sổ: TK gõ vào → phát sinh trong kỳ (đầu số), cạnh số của báo cáo; TK sai → 400', async () => {
    const r = await data(`from=${PREV_FROM}&to=${PREV_TO}&giftAccounts=156&discountAccounts=511`);
    const rec = r.meta.reconcile;
    expect(rec.gift).toMatchObject({ accounts: ['156'], report: 40_000 });
    expect(rec.gift.rows.length).toBeGreaterThan(0);
    expect(rec.gift.rows.every((x: { account: string }) => x.account.startsWith('156'))).toBe(true);
    expect(rec.discount).toMatchObject({ accounts: ['511'], report: 50_000 });
    expect(rec.discount.credit).toBeGreaterThan(0);
    expect((await get(`from=${PREV_FROM}&to=${PREV_TO}&giftAccounts=abc`)).statusCode).toBe(400);
  });

  it('thiếu pos:report → 403', async () => {
    expect((await get(`from=${PREV_FROM}&to=${PREV_TO}`, () => s.staff)).statusCode).toBe(403);
  });
});
