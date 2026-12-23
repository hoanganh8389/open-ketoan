// [2026-12-21 11:52 PM Võ Hoàng] BL-22 — tuỳ chọn cá nhân trên máy chủ: chọn nguồn (máy chủ trước, dữ liệu cũ của máy đẩy lên một lần), bộ chuyển của "Bộ lọc của tôi",
//   gộp thẻ khôi phục từ máy chủ với thẻ đang mở (L2-C02) (đóng góp)
import { describe, expect, it, vi } from 'vitest';
import { sharedViewsOff } from '@bizcity/web-shell/saved-views-model';
import { boLocMayChu, chonNguon, gopThe, KHOA_BO_LOC, type TuyChonMayChu } from './tuy-chon-may-chu';

const mayChuGia = (dau: Record<string, unknown> = {}) => {
  const m: Record<string, unknown> = { ...dau };
  const mc: TuyChonMayChu & { m: Record<string, unknown> } = {
    m,
    doc: vi.fn(async (prefix: string) => Object.fromEntries(Object.entries(m).filter(([k]) => k.startsWith(prefix)))),
    ghi: vi.fn(async (key: string, value: unknown) => { m[key] = value; }),
  };
  return mc;
};
const khoGia = (dau: Record<string, string> = {}) => {
  const m = { ...dau };
  return { m, getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => { m[k] = v; }, removeItem: (k: string) => { delete m[k]; } };
};
const rongMang = (v: string[]) => v.length === 0;

describe('BL-22 — chọn nguồn: máy chủ trước, máy chỉ là bộ đệm (L2-C02)', () => {
  it('L2-C02 máy chủ có giá trị ⇒ dùng máy chủ, không đẩy dữ liệu máy lên (kể cả mảng rỗng: người dùng đã bỏ hết ghim)', () => {
    expect(chonNguon(['a'], ['b'], rongMang)).toEqual({ gia: ['a'], dayLen: false });
    expect(chonNguon([], ['b'], rongMang)).toEqual({ gia: [], dayLen: false });
  });
  it('L2-C02 máy chủ chưa có, máy có dữ liệu cũ ⇒ dùng dữ liệu máy và đẩy lên một lần', () => {
    expect(chonNguon(undefined, ['b'], rongMang)).toEqual({ gia: ['b'], dayLen: true });
  });
  it('L2-C02 cả hai chưa có, hoặc máy chỉ có giá trị rỗng ⇒ không đẩy gì', () => {
    expect(chonNguon<string[]>(undefined, undefined, rongMang)).toEqual({ gia: undefined, dayLen: false });
    expect(chonNguon(undefined, [], rongMang)).toEqual({ gia: [], dayLen: false });
  });
});

describe('BL-22 — "Bộ lọc của tôi" đọc / ghi máy chủ (L2-C02)', () => {
  const GOC = 'ketoan.views.t1.u1';
  const cu = { 'views.mua-hang.chung-tu': { 'mua-hang.chung-tu': { views: [{ name: 'Nháp', search: 'f.status.eq=draft' }] } },
    'views.ke-toan.so-cai': { 'ke-toan.so-cai': { views: [{ name: 'Quý 4', search: 'f.ky.eq=Q4' }] } } };

  it('L2-C02 máy chủ đã có ⇒ trả đúng giá trị máy chủ, không đọc bộ nhớ máy', async () => {
    const mc = mayChuGia({ [KHOA_BO_LOC]: { x: { views: [] } } });
    const kho = khoGia({ [GOC]: JSON.stringify(cu) });
    const r = await boLocMayChu(mc, kho, GOC)('core.me.meta.list', { prefix: KHOA_BO_LOC });
    expect(r).toEqual({ values: { [KHOA_BO_LOC]: { x: { views: [] } } } });
    expect(mc.ghi).not.toHaveBeenCalled();
    expect(kho.m[GOC]).toBeDefined();
  });

  it('L2-C02 máy chủ chưa có ⇒ gộp bộ lọc cũ của mọi màn trên máy, đẩy lên máy chủ, xoá bản cũ của máy', async () => {
    const mc = mayChuGia();
    const kho = khoGia({ [GOC]: JSON.stringify(cu), khac: '1' });
    const r = await boLocMayChu(mc, kho, GOC)('core.me.meta.list', { prefix: KHOA_BO_LOC });
    const gop = { ...cu['views.mua-hang.chung-tu'], ...cu['views.ke-toan.so-cai'] };
    expect(r).toEqual({ values: { [KHOA_BO_LOC]: gop } });
    expect(mc.m[KHOA_BO_LOC]).toEqual(gop);
    expect(kho.m[GOC]).toBeUndefined();
    expect(kho.m.khac).toBe('1');
  });

  it('L2-C02 ghi ⇒ ghi máy chủ đúng khoá; bộ lọc dùng chung vẫn ẩn (BL-28)', async () => {
    const mc = mayChuGia();
    const call = boLocMayChu(mc, khoGia(), GOC);
    await call('core.me.meta.set', { key: KHOA_BO_LOC, value: { y: 1 } });
    expect(mc.ghi).toHaveBeenCalledWith(KHOA_BO_LOC, { y: 1 });
    expect(sharedViewsOff(await call('core.views.shared.list', { screen: 'x' }).catch((e: unknown) => e))).toBe(true);
  });

  it('L2-C02 nhiều thẻ cùng mở: màn A lưu bằng bản chụp cũ không xoá bộ lọc màn B vừa lưu ở thẻ khác', async () => {
    const mc = mayChuGia({ [KHOA_BO_LOC]: { a: { views: [] } } });
    const cuA = (await boLocMayChu(mc, khoGia(), GOC, 'a')('core.me.meta.list', { prefix: KHOA_BO_LOC }) as { values: Record<string, unknown> }).values[KHOA_BO_LOC] as Record<string, unknown>;
    await boLocMayChu(mc, khoGia(), GOC, 'b')('core.me.meta.set', { key: KHOA_BO_LOC, value: { a: { views: [] }, b: { views: [{ name: 'B', search: 'q=b' }] } } });
    await boLocMayChu(mc, khoGia(), GOC, 'a')('core.me.meta.set', { key: KHOA_BO_LOC, value: { ...cuA, a: { views: [{ name: 'A', search: 'q=a' }] } } });
    expect(mc.m[KHOA_BO_LOC]).toEqual({ a: { views: [{ name: 'A', search: 'q=a' }] }, b: { views: [{ name: 'B', search: 'q=b' }] } });
  });

  it('L2-C02 máy chủ lỗi ⇒ trả lỗi cho lõi (hiện "không đọc được"), không lặng lẽ dùng bản máy', async () => {
    const mc = mayChuGia();
    mc.doc = vi.fn(async () => { throw Object.assign(new Error('mất kết nối'), { code: 'GATEWAY_UNAVAILABLE', status: 503 }); });
    await expect(boLocMayChu(mc, khoGia({ [GOC]: JSON.stringify(cu) }), GOC)('core.me.meta.list', { prefix: KHOA_BO_LOC })).rejects.toMatchObject({ code: 'GATEWAY_UNAVAILABLE' });
  });
});

describe('BL-22 — thẻ khôi phục từ máy chủ (L2-C02)', () => {
  const t = (pathname: string) => ({ pathname, search: '' });
  it('L2-C02 máy mới: thẻ của máy chủ trước, thẻ vừa mở trên máy này giữ ở cuối, không trùng', () => {
    expect(gopThe([t('/a'), t('/b')], [t('/b'), t('/c')], 20).map((x) => x.pathname)).toEqual(['/a', '/b', '/c']);
  });
  it('L2-C02 quá trần ⇒ giữ thẻ đang mở trên máy này, bớt thẻ của máy chủ', () => {
    const mc = Array.from({ length: 20 }, (_, i) => t(`/m${i}`));
    const r = gopThe(mc, [t('/dang-xem')], 20);
    expect(r).toHaveLength(20);
    expect(r.at(-1)!.pathname).toBe('/dang-xem');
    expect(r.map((x) => x.pathname)).not.toContain('/m19');
  });
});
