// [2026-12-23 10:08 AM Võ Hoàng] S047-20 — PR hai: chữ Bán hàng hiện đúng vi (không đổi một chữ) và en, không lộ mã khoá (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '@bizcity/web-shell/i18n';
import { boChu, BO_CHU_APP } from '@/i18n/chu';
import { CHU_BAN_HANG } from './ban-hang-messages';
import { TheCuaHang, TheHoanThanh, TheLuanChuyen, TheNhanHang, TheTomTat, TheVung } from './bieu-do/the';
import type { KhoiBanHang } from './bieu-do/api';

const ve = (n: ReactNode, en = false) => renderToStaticMarkup(
  <MemoryRouter><QueryClientProvider client={new QueryClient()}><I18nProvider initial={en ? boChu('en') : BO_CHU_APP}>{n}</I18nProvider></QueryClientProvider></MemoryRouter>);
const khong = () => undefined;
const thamSo = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

// Dữ liệu giả cho các thẻ BH29.
const tomTat: KhoiBanHang['tomTat'] = {
  tu: '2026-12-01', den: '2026-12-28', doanhThu: 120_000_000, tangGiam: 5, keHoachDoanhThu: { giaTri: 150_000_000, mau: true },
  loiNhuan: 30_000_000, bien: 25, chenhBien: 1.5, keHoachLoiNhuan: { giaTri: 40_000_000, mau: true }, giaVon: 90_000_000,
};
const cuaHang: KhoiBanHang['cuaHang'] = {
  chiSo: 'doanh-thu', tong: 3, keHoachMau: true,
  dau: [{ hang: 1, ma: 'CH1', ten: 'Cửa hàng A', phu: 'Miền Bắc', giaTri: 5_000_000, dtNgay: 5_000_000, spNgay: 12, soKeHoach: null, yoy: 3 }],
  cham: [{ hang: 3, ma: 'CH3', ten: 'Cửa hàng C', phu: '', giaTri: 100_000, dtNgay: 100_000, spNgay: 1, soKeHoach: null, yoy: -40 }],
};
const nhanHang: KhoiBanHang['nhanHang'] = {
  dong: [{ ma: 'N1', ten: 'Nhãn một', soMa: 12, spNgay: 4.5, tyTrong: 60, yoy: 2 }],
  khac: { soNhan: 4, soMa: 9, spNgay: 1.2, tyTrong: 10 },
};
const hoanThanh: KhoiBanHang['hoanThanh'] = {
  otd: { giaTri: 92, mucTieu: 95, chenh: -1, mau: true }, tyLeTra: { giaTri: 1.2, chenh: null },
  chuKy: { giaTri: 3.5, chenh: 0.5, mau: true }, khachQuayLai: { giaTri: 30, chenh: 2, soKhach: 10, soQuayLai: 3 },
  upt: { giaTri: 2.1, chenh: 0.1, soSp: 21, soDon: 10 }, nps: { giaTri: 0, chenh: 0, mau: true },
};
const vung: KhoiBanHang['vung'] = { capNhan: 'Miền', dong: [{ ma: 'MB', ten: 'Miền Bắc', doanhThu: 80_000_000, soCuaHang: 7, yoy: 4 }] };
const luanChuyen: KhoiBanHang['luanChuyen'] = {
  theo: 'nhom', tong: 2,
  o: [
    { ma: 'G1', ten: 'Nhóm một', vongQuay: 12, ngayTon: 30, tonGiaTri: 5_000_000, soMa: 8, loai: 'nhanh', muc: 'tot' },
    { ma: 'G2', ten: 'Nhóm hai', vongQuay: 0.2, ngayTon: 900, tonGiaTri: 9_000_000, soMa: 3, loai: 'ton-dong', muc: 'ton-dong' },
  ],
};

const cacThe = (
  <>
    <TheTomTat t={tomTat} kyNhan="28 ngày" />
    <TheCuaHang d={cuaHang} chiSo="doanh-thu" onChiSo={khong} dangTai={false} />
    <TheNhanHang d={nhanHang} />
    <TheLuanChuyen d={luanChuyen} theo="nhom" onTheo={khong} dangTai={false} />
    <TheHoanThanh d={hoanThanh} />
    <TheVung d={vung} />
  </>
);

// Thẻ luân chuyển nhớ trạng thái mở trên máy: mở sẵn để thấy hết chữ.
const cu = (globalThis as { localStorage?: unknown }).localStorage;
beforeAll(() => { (globalThis as { localStorage?: unknown }).localStorage = { getItem: () => '1', setItem: khong }; });
afterAll(() => { (globalThis as { localStorage?: unknown }).localStorage = cu; });

describe('S047-20 — vùng chữ banhang', () => {
  it('bản en có đúng bộ khoá và tham số của bản vi, không ô trống', () => {
    const vi = CHU_BAN_HANG.vi as Record<string, string>;
    const en = CHU_BAN_HANG.en as Record<string, string>;
    expect(Object.keys(en).sort()).toEqual(Object.keys(vi).sort());
    for (const k of Object.keys(vi)) {
      expect(vi[k]!.trim(), k).not.toBe('');
      expect(en[k]!.trim(), k).not.toBe('');
      expect(thamSo(en[k]!), k).toEqual(thamSo(vi[k]!));
    }
  });
  it('bộ chữ của app có vùng banhang cho cả vi và en', () => {
    expect(boChu('vi').catalogs.vi?.banhang).toBe(CHU_BAN_HANG.vi);
    expect(boChu('en').catalogs.en?.banhang).toBe(CHU_BAN_HANG.en);
  });
});

describe('S047-20 — thẻ BH29 hiện đúng chữ vi và en', () => {
  it('tiếng Việt: chữ trên thẻ giữ nguyên như trước khi đưa ra danh mục', () => {
    const h = ve(cacThe);
    for (const chu of [
      'Tóm tắt kỳ 28 ngày', 'Tổng doanh thu', 'kế hoạch kỳ', 'Lợi nhuận gộp', 'Biên LN', 'Cơ cấu doanh thu', 'LN 25%', 'Giá vốn 75%',
      'Tốc độ bán theo cửa hàng', 'Cửa hàng chậm — cần can thiệp', 'Hiển thị 2/3 cửa hàng', 'Xem tất cả →', 'DT/ngày', 'SL/ngày',
      'Tốc độ bán theo nhãn hàng', '12 mã hàng', '4 nhãn khác', 'Tỷ trọng DT',
      'Tốc độ luân chuyển hàng hóa theo nhóm', 'Luân chuyển nhanh', 'Hàng tồn đọng', 'Tốt', 'Tồn đọng', 'Đề xuất xả hàng', 'Tồn kho:', 'Vòng quay', 'Ngày tồn',
      'Hoàn thành đơn hàng', 'Giao đúng hạn', 'Mục tiêu: 95%', '1 điểm so kỳ trước', 'Tỷ lệ trả hàng', 'Kỳ trước không có số', 'Chu kỳ bán', 'UPT (SP / giao dịch)',
      'Top vùng địa lý', '7 cửa hàng',
    ]) expect(h, chu).toContain(chu);
    expect(h).not.toContain('banhang:');
  });
  it('tiếng Anh: chữ đã dịch, không lộ mã khoá, không còn câu tiếng Việt của thẻ', () => {
    const h = ve(cacThe, true);
    for (const chu of [
      'Period summary 28 ngày', 'Total revenue', 'of period plan', 'Gross profit', 'Margin', 'Revenue mix', 'GP 25%', 'Cost 75%',
      'Sales velocity by store', 'Slow stores — action needed', 'Showing 2/3 stores', 'See all →', 'Rev/day', 'Qty/day',
      'Sales velocity by brand', '12 item codes', '4 other brands', 'Revenue share',
      'Stock turnover by group', 'Fast moving', 'Dead stock', 'Good', 'Suggest clearance', 'Stock:', 'Turnover', 'Days in stock',
      'Order fulfilment', 'On-time delivery', 'Target: 95%', '1 points vs previous period', 'Return rate', 'No figures for the previous period', 'Sales cycle',
      'Top regions', '7 stores',
    ]) expect(h, chu).toContain(chu);
    expect(h).not.toContain('banhang:');
    for (const viet of ['Tổng doanh thu', 'Tốc độ bán theo cửa hàng', 'Hoàn thành đơn hàng', 'Top vùng địa lý', 'Đề xuất xả hàng']) expect(h, viet).not.toContain(viet);
  });
});
