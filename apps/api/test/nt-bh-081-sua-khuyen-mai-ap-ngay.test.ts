/**
 * NT-BH-081 — BH18: sửa khuyến mại đang chạy thì bản mới áp từ hôm nay (dùng được luôn); danh sách hiện trạng thái + tên theo bản đang
 * chạy. Hàm thuần của màn (modules/pos/web/screens/khuyen-mai/model.ts) + một ca qua sổ đăng ký thật: bản sửa áp hôm nay được
 * POST /api/v1/policies/evaluate dùng ngay; ngày hôm qua vẫn theo bản cũ.
 */
// [2026-12-03 11:20 AM Võ Hoàng] NGHIEM-THU — test phiếu NT-BH-081 (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, setupTenant, type TestCtx } from './helpers.js';

type V = { version: number; effectiveFrom: string | null; effectiveTo: string | null; status?: string; reason: string | null };
type Model = {
  editEffectiveFrom(lastEffectiveFrom: string | null | undefined, today: string): string;
  liveVersion<T extends V>(versions: readonly T[], today: string): T | null;
  noteOf(versions: readonly V[], upTo: number): string;
  rowStatus(x: { live: V | null; last: V; params: { validFrom?: string; validTo?: string } }, today: string): string;
};
const MODEL = new URL('../../../modules/pos/web/screens/khuyen-mai/model.ts', import.meta.url).href;
let M: Model;
let ctx: TestCtx;

const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** Hôm nay theo giờ Việt Nam (Core lấy ngày theo múi giờ đơn vị). */
const TODAY = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

beforeAll(async () => { M = (await import(MODEL)) as Model; ctx = await setupTenant(); });
afterAll(async () => { await ctx.app.close(); });

// Sổ đăng ký của TGS_1226_01 trên máy local 03/12 (§1 phiếu): bản 1 chạy 02/12–03/12; bản 2..6 khoảng rỗng; bản 7 chờ áp từ 04/12.
const D = '2026-12-03';
const TGS: V[] = [
  { version: 1, effectiveFrom: '2026-12-02', effectiveTo: '2026-12-03', reason: 'Bán sỉ thử 079 giảm 10%' },
  ...[2, 3, 4, 5, 6].map((version) => ({ version, effectiveFrom: '2026-12-04', effectiveTo: '2026-12-03', reason: 'Bán sỉ thử 079 giảm 1000000% — giảm 1000000%' })),
  { version: 7, effectiveFrom: '2026-12-04', effectiveTo: null, reason: 'Bán sỉ thử 079 giảm 1000000% — giảm 1000000%' },
];

describe('NT-BH-081 — hàm thuần BH18', () => {
  it('C1: sửa chương trình đang chạy → áp hôm nay; bản mới nhất còn chờ áp ngày sau → giữ ngày đó (không viết lại quá khứ)', () => {
    expect(M.editEffectiveFrom('2026-12-02', D)).toBe(D);
    expect(M.editEffectiveFrom(D, D)).toBe(D);
    expect(M.editEffectiveFrom(null, D)).toBe(D);
    expect(M.editEffectiveFrom('2026-12-04', D)).toBe('2026-12-04');
  });

  it('C3: trạng thái theo bản đang chạy hôm nay — TGS_1226_01 ngày 03/12 là Đang chạy (trước: Sắp chạy)', () => {
    const live = M.liveVersion(TGS, D);
    expect(live?.version).toBe(1);
    expect(M.rowStatus({ live, last: TGS.at(-1)!, params: {} }, D)).toBe('running');
    // 04/12: bản 7 chạy, cửa sổ chiến dịch 01/11 – 31/12
    const live4 = M.liveVersion(TGS, '2026-12-04');
    expect(live4?.version).toBe(7);
    expect(M.rowStatus({ live: live4, last: TGS.at(-1)!, params: { validFrom: '2026-11-01', validTo: '2026-12-31' } }, '2026-12-04')).toBe('running');
    // chương trình mới áp từ ngày mai: chưa có bản chạy hôm nay → Sắp chạy
    const fresh: V[] = [{ version: 1, effectiveFrom: '2026-12-04', effectiveTo: null, reason: 'Mới' }];
    expect(M.liveVersion(fresh, D)).toBeNull();
    expect(M.rowStatus({ live: null, last: fresh[0]!, params: {} }, D)).toBe('upcoming');
    // cửa sổ chiến dịch của bản đang chạy đã hết → Đã hết; bản cuối là bản ngừng → Đã ngừng
    expect(M.rowStatus({ live, last: TGS.at(-1)!, params: { validTo: '2026-12-01' } }, D)).toBe('ended');
    const stopped: V[] = [{ version: 1, effectiveFrom: '2026-11-01', effectiveTo: '2026-11-30', reason: 'A' }, { version: 2, effectiveFrom: '2026-12-01', effectiveTo: null, reason: 'Ngừng khuyến mại từ 2026-12-01' }];
    expect(M.rowStatus({ live: M.liveVersion(stopped, D), last: stopped[1]!, params: { validTo: '2026-11-30' } }, D)).toBe('stopped');
  });

  it('C4: tên theo bản đang chạy; bản ngừng / không lý do lấy bản trước (trước: luôn tên bản 1)', () => {
    expect(M.noteOf(TGS, 1)).toBe('Bán sỉ thử 079 giảm 10%');
    expect(M.noteOf(TGS, 7)).toBe('Bán sỉ thử 079 giảm 1000000% — giảm 1000000%');
    const vs: V[] = [{ version: 1, effectiveFrom: null, effectiveTo: null, reason: 'Tên A' }, { version: 2, effectiveFrom: null, effectiveTo: null, reason: 'Ngừng khuyến mại từ 2026-12-01' }, { version: 3, effectiveFrom: null, effectiveTo: null, reason: null }];
    expect(M.noteOf(vs, 3)).toBe('Tên A');
  });
});

describe('NT-BH-081 — qua sổ đăng ký thật', () => {
  const evaluate = async (key: string, docDate: string) => {
    const r = await call(ctx, 'POST', '/api/v1/policies/evaluate', { docDate, lines: [{ lineKey: 'a', sku: 'A', qty: 1, price: 100_000 }], policies: [{ key }] });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    return r.body.data as { applied: { policyRef: { key: string; version: number } }[]; discounts: { amount: number }[] };
  };
  const publish = (key: string, pct: number, effectiveFrom: string, reason: string) =>
    call(ctx, 'POST', '/api/v1/policies', { key, ruleContract: 'sale.promo.price_lines@2', params: { basis: 'qty', lines: [{ sku: 'A', pct }] }, effectiveFrom, reason });

  it('C1 + C2: chương trình chạy từ hôm qua, sửa áp hôm nay → hôm nay dùng bản mới ngay; hôm qua vẫn bản cũ', async () => {
    const yesterday = addDays(TODAY, -1);
    expect((await publish('KM-081', 10, yesterday, 'Giảm 10% — bản đầu')).status).toBe(201);
    expect((await evaluate('KM-081', TODAY)).discounts[0]?.amount).toBe(10_000);

    const eff = M.editEffectiveFrom(yesterday, TODAY);
    expect(eff).toBe(TODAY);
    const r = await publish('KM-081', 15, eff, 'Giảm 15% — sửa trong ngày');
    expect(r.status, JSON.stringify(r.body)).toBe(201);

    const now = await evaluate('KM-081', TODAY);
    expect(now.applied[0]?.policyRef.version).toBe(2);
    expect(now.discounts[0]?.amount).toBe(15_000);
    const before = await evaluate('KM-081', yesterday);
    expect(before.applied[0]?.policyRef.version).toBe(1);
    expect(before.discounts[0]?.amount).toBe(10_000);

    const reg = await call(ctx, 'GET', '/api/v1/policy-registry', { q: 'KM-081' });
    const vs = (reg.body.data.items as { policyKey: string; versions: V[] }[]).find((p) => p.policyKey === 'KM-081')!.versions;
    expect(M.liveVersion(vs, TODAY)?.version).toBe(2);
    expect(M.noteOf(vs, 2)).toBe('Giảm 15% — sửa trong ngày');
  });

  it('bản chờ áp ngày sau: sổ đăng ký không nhận bản áp sớm hơn → màn giữ ngày của bản chờ', async () => {
    const later = addDays(TODAY, 2);
    expect((await publish('KM-081-CHO', 10, later, 'Chờ áp')).status).toBe(201);
    expect((await publish('KM-081-CHO', 20, TODAY, 'Thử áp sớm')).status).toBe(400);
    expect(M.editEffectiveFrom(later, TODAY)).toBe(later);
    expect((await publish('KM-081-CHO', 20, M.editEffectiveFrom(later, TODAY), 'Sửa bản chờ')).status).toBe(201);
  });
});
