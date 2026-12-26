// [2026-12-23 11:00 PM Võ Hoàng] NT-DM-032 (chốt 23/12 mục 9) — cảnh báo giá bán thấp hơn giá nhập ở DM14: so hai mốc, chữ mốc, hộp hỏi lại Vẫn ghi / Xem lại,
//   dòng nhắc ở trình nhập Excel; khoá chữ có đủ cả Việt và Anh (đóng góp)
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider, useT } from '@bizcity/web-shell/i18n';
import { installUiKit } from '@/lib/uiKitHost';
import { BO_CHU_APP } from '@/i18n/chu';
import { CHU_KETOAN } from '@/i18n/ketoan';
import { PriceRowsPanel } from './PriceRowsPanel';
import { chuMoc, dongDuoiGiaNhap, duoiMoc, khoaMoc, type MocGiaNhap } from './canhBaoGiaNhap';
import { HopDuoiGiaNhap, NhacDuoiGiaNhap } from './HopDuoiGiaNhap';

installUiKit();
const ve = (node: JSX.Element) => renderToStaticMarkup(<MemoryRouter><QueryClientProvider client={new QueryClient()}><I18nProvider initial={BO_CHU_APP}>{node}</I18nProvider></QueryClientProvider></MemoryRouter>);
const M: MocGiaNhap = { sku: 'A1', unit: 'Hộp', avgCost: 120_000, avgPeriod: '11/2026', lastPurchase: 118_000, lastPurchaseAt: '2026-12-12' };
const moc = new Map([[khoaMoc('A1', 'Hộp'), M], [khoaMoc('B2', 'Lon'), { ...M, sku: 'B2', unit: 'Lon', avgCost: null, avgPeriod: null, lastPurchase: 10_000 }]]);

describe('NT-DM-032 — so giá bán với giá nhập', () => {
  it('thấp hơn mốc nào thì báo mốc đó; bằng / cao hơn / giá trống thì không báo', () => {
    expect(duoiMoc(115_000, M)).toEqual({ von: true, mua: true });
    expect(duoiMoc(119_000, M)).toEqual({ von: true, mua: false });
    expect(duoiMoc(120_000, M)).toBeNull();
    expect(duoiMoc(null, M)).toBeNull();
    expect(duoiMoc(1, undefined)).toBeNull();
    expect(duoiMoc(0, M)).toEqual({ von: true, mua: true });
  });

  it('lọc các dòng thấp hơn; mốc null không xét', () => {
    const ds = dongDuoiGiaNhap([{ sku: 'A1', unit: 'Hộp', price: 119_000 }, { sku: 'B2', unit: 'Lon', price: 9_000 }, { sku: 'B2', unit: 'Lon', price: 11_000 }, { sku: 'C3', unit: 'Cái', price: 1 }, { sku: 'A1', unit: 'Hộp', price: null }], moc);
    expect(ds.map((d) => [d.sku, d.price, d.duoi])).toEqual([['A1', 119_000, { von: true, mua: false }], ['B2', 9_000, { von: false, mua: true }]]);
  });

  it('chữ mốc: giá vốn BQ (kỳ) / giá mua lần cuối (ngày)', () => {
    let chu = '';
    const Do = () => { const { t } = useT(); chu = chuMoc(t, M, { von: true, mua: true }); return null; };
    ve(<Do />);
    expect(chu).toBe('giá vốn BQ 120.000 (kỳ 11/2026) / giá mua lần cuối 118.000 (12/12/2026)');
  });

  it('hộp hỏi lại: số dòng, mã, giá mới, mốc, nút Vẫn ghi / Xem lại', () => {
    const h = ve(<HopDuoiGiaNhap dong={dongDuoiGiaNhap([{ sku: 'A1', unit: 'Hộp', price: 115_000 }], moc)} onGhi={() => undefined} onXemLai={() => undefined} />);
    expect(h).toContain('1 dòng thấp hơn giá nhập');
    expect(h).toContain('A1');
    expect(h).toContain('115.000');
    expect(h).toContain('giá mua lần cuối 118.000 (12/12/2026)');
    expect(h).toContain('Vẫn ghi');
    expect(h).toContain('Xem lại');
    expect(h).toContain('Chỉ cảnh báo');
  });

  it('dòng nhắc ở trình nhập Excel', () => {
    expect(ve(<NhacDuoiGiaNhap so={3} />)).toContain('3 dòng có giá thấp hơn giá nhập');
  });

  it('lưới xem (chưa sửa) không thêm cột giá vốn', () => {
    const qc = new QueryClient();
    qc.setQueryData<unknown>(['price-rows', 'CTY'], { code: 'CTY', isCompany: true, companyCode: 'CTY', rows: [{ sku: 'A1', name: 'Sữa A', groupCode: null, isMain: false, isActive: true, noSale: false, unit: 'Hộp', ratio: 1, isDefault: true, price: 100000, isDefaultUnit: false, companyPrice: null }] });
    const h = renderToStaticMarkup(<MemoryRouter><QueryClientProvider client={qc}><I18nProvider initial={BO_CHU_APP}><PriceRowsPanel code="CTY" name="Bảng giá công ty" canWrite /></I18nProvider></QueryClientProvider></MemoryRouter>);
    expect(h).toContain('Sửa giá');
    expect(h).not.toContain('Giá vốn BQ');
  });

  it('khoá chữ price.below_cost.* có ở cả khối Việt và khối Anh', () => {
    const goc = CHU_KETOAN as unknown as Record<string, Record<string, string>>;
    const khoi = Object.values(goc).filter((k) => typeof k === 'object' && k && 'price.below_cost.title' in k);
    expect(khoi.length).toBe(2);
    const khoa = (k: Record<string, string>) => Object.keys(k).filter((x) => x.startsWith('price.below_cost.')).sort();
    expect(khoa(khoi[0]!)).toEqual(khoa(khoi[1]!));
    expect(khoa(khoi[0]!).length).toBe(14);
  });
});
