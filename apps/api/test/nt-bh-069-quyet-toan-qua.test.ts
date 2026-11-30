// [2026-11-29 01:30 PM Võ Hoàng] NGHIEM-THU — test tích hợp phiếu NT-BH-069 quyết toán quà theo khách / từng lần nhận (đóng góp)
/**
 * NT-BH-069 — báo cáo BH25 qua máy chủ thật (`GET /api/v1/m/pos/reports/gift-settlement`): chi tiết từng lần nhận (quà trả lại là dòng âm),
 * tổng hợp theo khách / chương trình, giá bán lẻ + giá vốn tháng (tạm tính), lọc SĐT, 403 khi thiếu pos:report.
 * Dữ liệu ở pos-chi-phi-km-mau.ts. Số theo docs/nghiem-thu/ban-hang/NT-BH-069-quyet-toan-qua-theo-khach.md §4.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS, M, PHONE, PREV, PREV_FROM, PREV_RET, PREV_TO, QUA, TODAY, seedChiPhiKm, type Seed } from './pos-chi-phi-km-mau.js';

describe.skipIf(!HAS)('NT-BH-069 — quyết toán quà theo khách / từng lần nhận (máy chủ)', () => {
  let s: Seed;
  const get = async (q: string, who = () => s.ctx) => s.app.inject({ method: 'GET', url: `${M}/reports/gift-settlement?${q}`, headers: { authorization: `Bearer ${who().token}` } });
  const data = async (q: string) => { const r = await get(q); expect(r.statusCode, r.body).toBe(200); return r.json() as { data: Record<string, unknown>[]; meta: Record<string, any> }; };

  beforeAll(async () => { s = await seedChiPhiKm('nt-bh-069'); });
  afterAll(async () => { await s?.app.close(); await s?.ctx.app.close(); });

  it('chi tiết tháng trước: O1 +2 (50.000 / 40.000), O2 đổi điểm +1, phiếu trả −1 (đơn gốc O1)', async () => {
    const r = await data(`from=${PREV_FROM}&to=${PREV_TO}`);
    expect(r.data.map((x) => [x.date, x.refCode, x.kind, x.customerCode, x.phone, x.programKey, x.sku, x.qty, x.retailValue, x.cost, x.provisional, x.originalCode])).toEqual([
      [PREV, s.codes[s.o1], 'sale', PHONE, PHONE, 'KM-068', QUA, 2, 50_000, 40_000, false, ''],
      [PREV, s.codes[s.o2], 'sale', PHONE, PHONE, '@diem-qua', QUA, 1, 25_000, 20_000, false, ''],
      [PREV_RET, 'TR068', 'return', PHONE, PHONE, 'KM-068', QUA, -1, -25_000, -20_000, false, s.codes[s.o1]],
    ].sort((a, b) => String(a[0]).localeCompare(String(b[0])) || String(a[1]).localeCompare(String(b[1]))));
    expect(r.data[0]).toMatchObject({ customerName: 'Chị Lan', programName: 'KM-068', unitCost: 20_000, costMonth: PREV.slice(0, 7) });
    expect(r.meta.totals).toMatchObject({ times: 2, customers: 1, qtyNet: 2, retailValue: 50_000, cost: 40_000, provisional: 0 });
  });

  it('tổng hợp theo khách: K068 2 lần · nhận 3 · trả 1 · thực nhận 2 · 50.000 · 40.000; theo chương trình', async () => {
    expect((await data(`from=${PREV_FROM}&to=${PREV_TO}&view=summary&groupBy=customer`)).data)
      .toEqual([expect.objectContaining({ key: PHONE, label: 'Chị Lan', extra: PHONE, times: 2, qtyIn: 3, qtyBack: 1, qtyNet: 2, retailValue: 50_000, cost: 40_000 })]);
    const p = (await data(`from=${PREV_FROM}&to=${PREV_TO}&view=summary&groupBy=program`)).data;
    expect(p.find((x) => x.key === 'KM-068')).toMatchObject({ times: 1, qtyIn: 2, qtyBack: 1, qtyNet: 1, cost: 20_000 });
    expect(p.find((x) => x.key === '@diem-qua')).toMatchObject({ label: 'Đổi điểm — quà', times: 1, qtyNet: 1, cost: 20_000 });
  });

  it('kỳ tới hôm nay: đơn khách lẻ tháng này tạm tính theo giá vốn tháng trước; lọc SĐT chỉ ra quà của khách đó', async () => {
    const r = await data(`from=${PREV_FROM}&to=${TODAY}`);
    expect(r.data.find((x) => x.refCode === s.codes[s.o3])).toMatchObject({ customerName: 'Khách lẻ', cost: 20_000, provisional: true, costMonth: PREV.slice(0, 7) });
    expect(r.meta.totals).toMatchObject({ provisional: 1 });
    const f = await data(`from=${PREV_FROM}&to=${TODAY}&customer=${PHONE}`);
    expect(f.data.map((x) => x.refCode).sort()).toEqual([s.codes[s.o1], s.codes[s.o2], 'TR068'].sort());
    const loy = await data(`from=${PREV_FROM}&to=${TODAY}&source=loyalty`);
    expect(loy.data.map((x) => x.refCode)).toEqual([s.codes[s.o2]]);
  });

  it('thiếu pos:report → 403', async () => {
    expect((await get(`from=${PREV_FROM}&to=${PREV_TO}`, () => s.staff)).statusCode).toBe(403);
  });
});
