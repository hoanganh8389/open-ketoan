// [2026-12-12 Nguyễn Văn Thủy] BIEU-DO — BH29 báo cáo biểu đồ bán hàng: API riêng /api/v1/bieu-do/* (đóng góp)
/**
 * Dữ liệu ở CN01, kỳ 28 ngày tới 31/10 (04/10–31/10): 3 hoá đơn (khách A mua 2 lần) + 1 phiếu trả lại; kỳ trước (06/09–03/10): 1 hoá đơn.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb } from '../src/db/client.js';
import { call, saleDoc, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
const post = (doc: unknown) => call(ctx, 'POST', '/api/v1/documents', doc);
const dong = (sku: string, qty: number, tien: number) => ({ lineKey: sku, sku, name: sku, unit: 'Hộp', qty, amountBeforeTax: tien, taxCode: 'R08', taxAmount: Math.round(tien * 0.08) });
const hd = (so: string, ngay: string, kh: string, lines: ReturnType<typeof dong>[]) => {
  const t = lines.reduce((s, l) => s + l.amountBeforeTax, 0), x = lines.reduce((s, l) => s + l.taxAmount, 0);
  return saleDoc({ docKey: `pos:CN01:${so}`, docNo: so, docDate: ngay, invoice: undefined, partner: { code: kh, name: kh }, lines, payments: [{ methodCode: 'TM', amount: t + x }], totals: { beforeTax: t, tax: x, total: t + x } });
};
const Q = '/api/v1/bieu-do/ban-hang?ky=28-ngay&den=2026-10-31';
type Khoi = Record<string, any>;
const lay = async (qs = '') => { const r = await call<{ data: { ky: Khoi; phamVi: Khoi; khoi: Khoi } }>(ctx, 'GET', `${Q}${qs}`); expect(r.status, JSON.stringify(r.body)).toBe(200); return r.body.data; };

beforeAll(async () => {
  ctx = await setupTenant();
  for (const d of [
    hd('BD01', '2026-10-05', 'KH-A', [dong('SUA01', 2, 400000), dong('SUA02', 1, 100000)]),
    hd('BD02', '2026-10-20', 'KH-A', [dong('SUA01', 1, 200000)]),
    hd('BD03', '2026-10-31', 'KH-B', [dong('SUA02', 3, 300000)]),
    hd('BD00', '2026-09-20', 'KH-B', [dong('SUA01', 1, 200000)]),
  ]) expect((await post(d)).body.data.status).toBe('posted');
  const ret = await post({ docType: 'sale_return', docKey: 'pos:CN01:BDTL1', version: 1, branchCode: 'CN01', docNo: 'BDTL1', docDate: '2026-10-21', originalDocKey: 'pos:CN01:BD02',
    partner: { code: 'KH-A', name: 'KH-A' }, lines: [dong('SUA01', 1, 200000)], refunds: [{ methodCode: 'TM', amount: 216000 }], totals: { beforeTax: 200000, tax: 16000, total: 216000 } });
  expect(ret.body.data?.status, JSON.stringify(ret.body)).toBe('posted');
}, 120_000);
afterAll(async () => { await ctx.app.close(); await closeDb(); });

describe('BH29 biểu đồ bán hàng', () => {
  it('kỳ 28 ngày tới 31/10: 04/10–31/10, kỳ trước 06/09–03/10, cùng kỳ năm trước', async () => {
    const d = await lay();
    expect(d.ky).toMatchObject({ tu: '2026-10-04', den: '2026-10-31', soNgay: 28, truocTu: '2026-09-06', truocDen: '2026-10-03', namTruocTu: '2025-10-04' });
    expect(Object.keys(d.khoi).sort()).toEqual(['cuaHang', 'hoanThanh', 'kenhBan', 'kpi', 'luanChuyen', 'nhanHang', 'tomTat', 'vung', 'xuHuong']);
    for (const [k, v] of Object.entries(d.khoi)) expect((v as Khoi).loi, k).toBeUndefined();
  });

  it('KPI và tóm tắt: doanh thu thuần 1.000.000 − trả 200.000 = 800.000; SP 7 − 1 = 6; 3 đơn bán; so kỳ trước 200.000', async () => {
    const { khoi } = await lay();
    expect(khoi.tomTat.doanhThu).toBe(800000);
    expect(khoi.tomTat.tangGiam).toBe(300); // (800.000 − 200.000) / 200.000
    expect(khoi.kpi.doanhThuNgay.giaTri).toBe(Math.round(800000 / 28));
    expect(khoi.kpi.spNgay.giaTri).toBe(0.2);
    expect(khoi.kpi.aov.giaTri).toBe(Math.round(1000000 / 3));
    expect(khoi.tomTat.keHoachDoanhThu.mau).toBe(true);
  });

  it('xu hướng: 28 điểm theo ngày, ngày 05/10 có 3 SP, ngày 21/10 trả lại −1; kỳ trước canh theo thứ tự ngày', async () => {
    const { khoi } = await lay();
    expect(khoi.xuHuong.theo).toBe('ngay');
    expect(khoi.xuHuong.diem).toHaveLength(28);
    expect(khoi.xuHuong.diem.find((x: Khoi) => x.nhan === '05/10').nay).toBe(3);
    expect(khoi.xuHuong.diem.find((x: Khoi) => x.nhan === '21/10').nay).toBe(-1);
    expect(khoi.xuHuong.diem.reduce((s: number, x: Khoi) => s + x.truoc, 0)).toBe(1);
  });

  // [2026-12-31 02:42 AM Nguyễn Văn Thủy] VFER-V6 — test theo công thức sửa đổi 16/12: khách quay lại = khách có SĐT mua > 2 đơn ÷ khách có SĐT; khối kênh bán trả kỳ + cửa hàng (đóng góp)
  it('hoàn thành đơn: tỷ lệ trả 200.000 / 1.000.000 = 20%; khách quay lại theo khách có SĐT mua > 2 đơn (KH-A chỉ 2 đơn) = 0; giao đúng hạn là số mẫu', async () => {
    const { khoi } = await lay();
    expect(khoi.hoanThanh.tyLeTra.giaTri).toBe(20);
    expect(khoi.hoanThanh.khachQuayLai.giaTri).toBe(0);
    expect(khoi.hoanThanh.khachQuayLai.soQuayLai).toBe(0);
    expect(khoi.hoanThanh.otd.mau).toBe(true);
  });

  it('cửa hàng: CN01 đứng đầu; đổi chỉ số sang số SP chỉ tính lại khối cửa hàng', async () => {
    const d = await lay('&khoi=cuaHang&chiSo=so-sp');
    expect(Object.keys(d.khoi)).toEqual(['cuaHang']);
    expect(d.khoi.cuaHang.chiSo).toBe('so-sp');
    expect(d.khoi.cuaHang.dau[0]).toMatchObject({ hang: 1, ma: 'CN01' });
    expect(d.khoi.cuaHang.dau[0].giaTri).toBe(Math.round(6 / 28));
  });

  it('kênh bán: trả kỳ và cửa hàng trong phạm vi (số đơn theo kênh lấy từ báo cáo bán hàng theo kênh)', async () => {
    const { khoi } = await lay('&khoi=kenhBan');
    expect(khoi.kenhBan).toMatchObject({ tu: '2026-10-04', den: '2026-10-31', soNgay: 28, cuaHang: null });
  });

  it('lọc theo đơn vị: phạm vi CN01 vẫn ra số; đơn vị không có trong cơ cấu → báo lỗi; khối lạ → báo lỗi', async () => {
    const d = await lay('&donVi=CN01&khoi=tomTat');
    expect(d.phamVi.donVi.code).toBe('CN01');
    expect(d.khoi.tomTat.doanhThu).toBe(800000);
    expect((await call(ctx, 'GET', `${Q}&donVi=KHONG-CO`)).status).toBe(400);
    expect((await call(ctx, 'GET', `${Q}&khoi=abc`)).status).toBe(400);
  });

  it('kỳ hôm nay xem theo giờ; kỳ năm gom theo tuần', async () => {
    expect((await call<{ data: { khoi: Khoi } }>(ctx, 'GET', '/api/v1/bieu-do/ban-hang?ky=hom-nay&den=2026-10-31&khoi=xuHuong')).body.data.khoi.xuHuong.theo).toBe('gio');
    expect((await call<{ data: { khoi: Khoi } }>(ctx, 'GET', '/api/v1/bieu-do/ban-hang?ky=nam&den=2026-10-31&khoi=xuHuong')).body.data.khoi.xuHuong.theo).toBe('tuan');
  });

  it('bộ lọc: có danh sách cấp cơ cấu, đơn vị (CN01), nhãn và nhóm hàng', async () => {
    const r = await call<{ data: Khoi }>(ctx, 'GET', '/api/v1/bieu-do/bo-loc');
    expect(r.status).toBe(200);
    expect(r.body.data.donVi.some((x: Khoi) => x.ma === 'CN01')).toBe(true);
    expect(Array.isArray(r.body.data.cap)).toBe(true);
    expect(Array.isArray(r.body.data.nhan)).toBe(true);
    expect(Array.isArray(r.body.data.nhom)).toBe(true);
  });
});
