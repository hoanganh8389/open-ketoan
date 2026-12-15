/**
 * NT-BH-096 (M1) — GET /api/v1/policies thêm tham số tuỳ chọn `key`: chỉ mã đó, bản phủ ngày `at` theo hiệu lực sổ, KHÔNG lọc theo thời gian
 * Từ / Đến trong nội dung → màn BH18 đọc được nội dung bản mới nhất của chương trình đã ngừng / hết hạn. Không có `key` → như cũ (máy bán,
 * plugin): không có chương trình đã ngừng, etag tính như cũ và không đổi giữa các lần gọi.
 */
// [2026-12-07 10:09 AM Võ Hoàng] NGHIEM-THU — test phiếu NT-BH-096 (M1): đọc chính sách theo mã bỏ qua thời gian trong nội dung (đóng góp)
import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
beforeAll(async () => { ctx = await setupTenant(); });
afterAll(async () => { await ctx.app.close(); });

const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** Hôm nay theo giờ Việt Nam (Core lấy ngày theo múi giờ đơn vị). */
const TODAY = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

type Item = { policyKey: string; policyId: string; version: number; contentHash: string; params: Record<string, unknown> | null; effectiveFrom: string | null; effectiveTo: string | null };
type ListOut = { asOf: string; etag: string; items: Item[] };
const list = async (q: Record<string, string>) => {
  const r = await call(ctx, 'GET', `/api/v1/policies?${new URLSearchParams(q).toString()}`);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.data as ListOut;
};
/** etag theo công thức cũ (trước khi có `key`): băm tập (mã chính sách, bản, băm nội dung) đã sắp xếp. */
const etagOf = (items: Item[]) => createHash('sha256').update(items.map((i) => `${i.policyId}@${i.version}#${i.contentHash}`).sort().join('|')).digest('hex').slice(0, 32);

describe('NT-BH-096 — đọc chính sách theo mã (chương trình đã ngừng)', () => {
  const KEY = 'KM-096-NGUNG';
  const RUN = 'KM-096-CHAY';
  const lines = { basis: 'qty', lines: [{ sku: 'A', pct: 10 }] };
  const publish = (key: string, params: Record<string, unknown>, effectiveFrom: string, reason: string) =>
    call(ctx, 'POST', '/api/v1/policies', { key, ruleContract: 'sale.promo.price_lines@2', params, effectiveFrom, reason });

  it('phát hành bản 1 (đang chạy) rồi bản 2 "ngừng" (Đến ngày < hôm nay, áp từ hôm nay); thêm một chương trình đang chạy', async () => {
    const from = addDays(TODAY, -5);
    let r = await publish(KEY, { ...lines, validFrom: from, validTo: addDays(TODAY, 30) }, from, 'Giảm 10% — bản đầu');
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    // như nút Ngừng của BH18 (stopParams): nội dung giữ nguyên, Đến ngày = hôm qua, bản áp từ hôm nay
    r = await publish(KEY, { ...lines, validFrom: from, validTo: addDays(TODAY, -1) }, TODAY, `Ngừng khuyến mại từ ${TODAY}`);
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    r = await publish(RUN, { ...lines, validFrom: from, validTo: addDays(TODAY, 30) }, from, 'Đang chạy');
    expect(r.status, JSON.stringify(r.body)).toBe(201);
  });

  it('GET không key: không có chương trình đã ngừng (như cũ); etag theo công thức cũ, không đổi giữa hai lần gọi', async () => {
    const a = await list({ domain: 'sale', at: TODAY });
    expect(a.items.map((i) => i.policyKey)).not.toContain(KEY);
    expect(a.items.map((i) => i.policyKey)).toContain(RUN);
    expect(a.etag).toBe(etagOf(a.items));
    // gọi có key ở giữa không làm đổi gì
    await list({ domain: 'sale', key: KEY, at: TODAY });
    const b = await list({ domain: 'sale', at: TODAY });
    expect(b.etag).toBe(a.etag);
    expect(b.items).toEqual(a.items);
  });

  it('GET có key: một dòng, đúng bản 2 (bản mới nhất), có params', async () => {
    const r = await list({ domain: 'sale', key: KEY, at: TODAY });
    expect(r.items).toHaveLength(1);
    const it0 = r.items[0]!;
    expect(it0.policyKey).toBe(KEY);
    expect(it0.version).toBe(2);
    expect(it0.effectiveFrom).toBe(TODAY);
    expect(it0.params).toMatchObject({ validTo: addDays(TODAY, -1), lines: [{ sku: 'A', pct: 10 }] });
  });

  it('GET có key: ngày at vẫn chọn bản theo hiệu lực sổ — hôm qua là bản 1', async () => {
    const r = await list({ domain: 'sale', key: KEY, at: addDays(TODAY, -1) });
    expect(r.items.map((i) => i.version)).toEqual([1]);
  });

  it('GET có key chương trình đang chạy: chỉ mã đó; mã không có → rỗng', async () => {
    expect((await list({ domain: 'sale', key: RUN })).items.map((i) => i.policyKey)).toEqual([RUN]);
    expect((await list({ domain: 'sale', key: 'KM-096-KHONG-CO' })).items).toEqual([]);
  });
});
