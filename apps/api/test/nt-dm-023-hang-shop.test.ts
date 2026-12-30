// [2026-12-26 05:15 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * [2026-12-11 08:00 AM kiennt] NT-DM-023 — hạng shop tự khai, trọng số phân bổ; chọn hạng cho đơn vị loại Cửa hàng; không hạng = trọng số 1;
 * báo cáo shop theo hạng; chỉ kế toán trưởng (docs/nghiem-thu/danh-muc/NT-DM-023-hang-shop-he-so-chi-phi.md) (đóng góp)
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, nguoiViTri, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
const ok = async (method: 'GET' | 'POST' | 'PUT' | 'PATCH', url: string, body?: unknown, status = method === 'POST' && url === '/api/v1/co-cau/units' ? 201 : 200, c = ctx) => {
  const r = await call(c, method, url, body);
  expect(r.status, `${method} ${url}: ${JSON.stringify(r.body)}`).toBe(status);
  return r.body.data;
};
const unit = (code: string, parentCode: string, levelLabel: string) => ok('POST', '/api/v1/co-cau/units', { code, name: `Đơn vị ${code}`, parentCode, levelLabel });
interface Dong { code: string; theoHang: Record<string, number>; khongHang: number; soShop: number; tongTrongSo: number }
const baoCao = async () => (await ok('GET', '/api/v1/hang-shop/bao-cao')) as { dong: Dong[]; shop: { code: string }[]; loaiTru: { code: string }[] };
const dongCua = async (code: string) => (await baoCao()).dong.find((d) => d.code === code);
const gan = (codes: string[], tierCode: string | null) => ok('POST', '/api/v1/hang-shop/gan', { codes, tierCode });

beforeAll(async () => {
  ctx = await setupTenant();
  await unit('HO23', '', 'Công ty');
  await unit('BAC23', 'HO23', 'Chi nhánh');
  await unit('NAM23', 'HO23', 'Chi nhánh');
  for (let i = 1; i <= 8; i++) await unit(`BAC-0${i}`, 'BAC23', 'Cửa hàng');
  for (let i = 1; i <= 6; i++) await unit(`NAM-0${i}`, 'NAM23', 'Cửa hàng');
  await unit('KHO-TONG23', 'HO23', 'Kho tổng');
  await unit('ONLINE23', 'HO23', 'Cửa hàng');
});
afterAll(async () => { await ctx.app.close(); });

describe('NT-DM-023 hạng shop và trọng số phân bổ', () => {
  it('A. chưa khai hạng: mọi shop trọng số 1; online tích "không nhận phân bổ" và kho tổng không có trong báo cáo', async () => {
    await ok('POST', '/api/v1/hang-shop/gan', { codes: ['ONLINE23'], noCostAllocation: true });
    expect(await dongCua('BAC23')).toMatchObject({ khongHang: 8, soShop: 8, tongTrongSo: 8 });
    expect(await dongCua('NAM23')).toMatchObject({ khongHang: 6, soShop: 6, tongTrongSo: 6 });
    expect(await dongCua('HO23')).toMatchObject({ soShop: 14, tongTrongSo: 14 });
    const bc = await baoCao();
    expect(bc.shop.some((s) => s.code === 'ONLINE23' || s.code === 'KHO-TONG23')).toBe(false);
    expect(bc.loaiTru.map((x) => x.code)).toContain('ONLINE23');
    const u = ((await ok('GET', '/api/v1/co-cau')).units as { code: string; shopTierCode: string | null; shopWeight: number; noCostAllocation: boolean }[]);
    expect(u.find((x) => x.code === 'ONLINE23')).toMatchObject({ shopTierCode: null, shopWeight: 1, noCostAllocation: true });
  });

  it('B. tự khai hạng, gán cho shop: số liệu khớp ví dụ tài liệu (Bắc 9 + 1 không hạng, Nam 8,5, HO 18,5)', async () => {
    await ok('PUT', '/api/v1/hang-shop/THUONG', { name: 'Thường', weight: 1, sortOrder: 1 });
    await ok('PUT', '/api/v1/hang-shop/PLUS', { name: 'Plus', weight: 1.5, sortOrder: 2 });
    await ok('PUT', '/api/v1/hang-shop/PREMIUM', { name: 'Premium', weight: 2, sortOrder: 3 });
    await gan(['BAC-01', 'BAC-02', 'BAC-03', 'BAC-04', 'NAM-01', 'NAM-02', 'NAM-03'], 'THUONG');
    await gan(['BAC-05', 'BAC-06', 'NAM-04'], 'PLUS');
    await gan(['BAC-07', 'NAM-05', 'NAM-06'], 'PREMIUM');
    expect(await dongCua('BAC23')).toMatchObject({ theoHang: { THUONG: 4, PLUS: 2, PREMIUM: 1 }, khongHang: 1, tongTrongSo: 10 });
    expect(await dongCua('NAM23')).toMatchObject({ theoHang: { THUONG: 3, PLUS: 1, PREMIUM: 2 }, khongHang: 0, tongTrongSo: 8.5 });
    expect(await dongCua('HO23')).toMatchObject({ theoHang: { THUONG: 7, PLUS: 3, PREMIUM: 3 }, khongHang: 1, tongTrongSo: 18.5 });
    const ds = (await ok('GET', '/api/v1/hang-shop')) as { code: string; soShop: number }[];
    expect(ds.map((x) => [x.code, x.soShop])).toEqual([['THUONG', 7], ['PLUS', 3], ['PREMIUM', 3]]);
    // Lịch sử của đơn vị có dòng đổi hạng.
    const ls = (await ok('GET', '/api/v1/co-cau/history?type=branch&code=BAC-05')) as { changes: string[] }[];
    expect(ls.some((l) => l.changes.includes('Hạng shop: (trống) → PLUS'))).toBe(true);
  });

  it('đổi trọng số PLUS 1,5 → 1,6: báo cáo tính lại, nhật ký ghi cũ → mới', async () => {
    await ok('PUT', '/api/v1/hang-shop/PLUS', { name: 'Plus', weight: 1.6, sortOrder: 2 });
    expect((await dongCua('BAC23'))?.tongTrongSo).toBe(10.2);
    const nk = (await ok('GET', '/api/v1/hang-shop/nhat-ky')) as { code: string; action: string; changes: string[] }[];
    expect(nk[0]).toMatchObject({ code: 'PLUS', action: 'Sửa' });
    expect(nk[0]!.changes).toContain('Trọng số: 1.5 → 1.6');
  });

  it('bỏ hạng của shop: về trọng số 1', async () => {
    await gan(['BAC-05'], null);
    expect(await dongCua('BAC23')).toMatchObject({ theoHang: { PLUS: 1 }, khongHang: 2, tongTrongSo: 4 + 1.6 + 2 + 2 });
  });

  it('trường hợp lệch chuẩn', async () => {
    const loi = async (method: 'PUT' | 'POST', url: string, body: unknown, status: number, chu: RegExp) => {
      const r = await call(ctx, method, url, body);
      expect(r.status, JSON.stringify(r.body)).toBe(status);
      expect(JSON.stringify(r.body)).toMatch(chu);
    };
    await loi('PUT', '/api/v1/hang-shop/X0', { name: 'X', weight: 0 }, 400, /lớn hơn 0/);
    await loi('PUT', '/api/v1/hang-shop/X0', { name: 'X', weight: -1 }, 400, /lớn hơn 0/);
    await loi('POST', '/api/v1/hang-shop/gan', { codes: ['BAC23'], tierCode: 'PLUS' }, 400, /Chỉ đơn vị loại Cửa hàng/);
    await loi('PUT', '/api/v1/hang-shop/PREMIUM', { name: 'Premium', weight: 2, isActive: false }, 409, /đang có 3 shop/);
    await loi('POST', '/api/v1/hang-shop/xoa', { code: 'PREMIUM' }, 409, /đang có 3 shop/);
    await loi('POST', '/api/v1/hang-shop/gan', { codes: ['BAC-08'], tierCode: 'KHONGCO' }, 400, /không có/);
    // Mã không phân biệt hoa thường: "plus" là sửa hạng PLUS, không tạo hạng mới.
    await ok('PUT', '/api/v1/hang-shop/plus', { name: 'Plus', weight: 1.6, sortOrder: 2 });
    expect(((await ok('GET', '/api/v1/hang-shop')) as unknown[]).length).toBe(3);
    // Hạng không ai mang: xoá được.
    await ok('PUT', '/api/v1/hang-shop/TAM', { name: 'Tạm', weight: 3 });
    await ok('POST', '/api/v1/hang-shop/xoa', { code: 'TAM' });
    expect(((await ok('GET', '/api/v1/hang-shop')) as { code: string }[]).some((x) => x.code === 'TAM')).toBe(false);
  });

  it('chỉ kế toán trưởng: kế toán thường không xem, không sửa được; vẫn xem được hạng ở Cơ cấu tổ chức', async () => {
    const kt = await nguoiViTri(ctx, 'vitri_ke_toan_cong_no'); // kế toán thường (vị trí không giữ ke-toan:store-tier-*; KTTH nền có quyền này)
    expect((await call(kt, 'GET', '/api/v1/hang-shop')).status).toBe(403);
    expect((await call(kt, 'PUT', '/api/v1/hang-shop/MOI', { name: 'Mới', weight: 1 })).status).toBe(403);
    expect((await call(kt, 'POST', '/api/v1/hang-shop/gan', { codes: ['BAC-08'], tierCode: 'PLUS' })).status).toBe(403);
    const u = (await ok('GET', '/api/v1/co-cau', undefined, 200, kt)).units as { code: string; shopTierCode: string | null }[];
    expect(u.find((x) => x.code === 'BAC-07')?.shopTierCode).toBe('PREMIUM');
    const ktt = await nguoiViTri(ctx, 'vitri_ke_toan_truong');
    expect((await call(ktt, 'GET', '/api/v1/hang-shop')).status).toBe(200);
    expect((await call(ktt, 'POST', '/api/v1/hang-shop/gan', { codes: ['BAC-08'], tierCode: 'PLUS' })).status).toBe(200);
  });
});
