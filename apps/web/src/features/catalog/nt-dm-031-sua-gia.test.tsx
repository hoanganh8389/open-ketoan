// [2026-12-24 10:55 AM Võ Hoàng] NGHIEM-THU — NT-DM-031 (góp ý 24/12): DM14 lưới giá có nút Sửa giá + Lịch sử giá ngay trên thanh (không cần tích dòng);
//   bảng tự động không có Sửa giá / Lịch sử giá; hộp Lịch sử giá vẽ giá cũ → giá mới, nguồn (đóng góp)
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '@bizcity/web-shell/i18n';
import { installUiKit } from '@/lib/uiKitHost';
import { BO_CHU_APP } from '@/i18n/chu';
import { PriceRowsPanel } from './PriceRowsPanel';
import { LichSuGiaBan, type DongLichSuGia } from './LichSuGiaBan';

installUiKit();
const DONG = { sku: 'A1', name: 'Sữa A', groupCode: null, isMain: false, isActive: true, noSale: false, unit: 'Hộp', ratio: 1, isDefault: true, price: 100000, isDefaultUnit: false, companyPrice: null };
const ve = (node: JSX.Element, seed: (qc: QueryClient) => void) => {
  const qc = new QueryClient();
  seed(qc);
  return renderToStaticMarkup(<MemoryRouter><QueryClientProvider client={qc}><I18nProvider initial={BO_CHU_APP}>{node}</I18nProvider></QueryClientProvider></MemoryRouter>);
};

describe('NT-DM-031 — DM14 Sửa giá luôn hiện + Lịch sử giá', () => {
  it('bảng giá thường: thanh có Sửa giá và Lịch sử giá khi chưa tích dòng', () => {
    const h = ve(<PriceRowsPanel code="CTY" name="Bảng giá công ty" canWrite />, (qc) => qc.setQueryData<unknown>(['price-rows', 'CTY'], { code: 'CTY', isCompany: true, companyCode: 'CTY', rows: [DONG] }));
    expect(h).toContain('Sửa giá');
    expect(h).toContain('Lịch sử giá');
  });

  it('không có quyền ghi: không có Sửa giá, vẫn xem được Lịch sử giá', () => {
    const h = ve(<PriceRowsPanel code="CTY" name="Bảng giá công ty" canWrite={false} />, (qc) => qc.setQueryData<unknown>(['price-rows', 'CTY'], { code: 'CTY', isCompany: true, companyCode: 'CTY', rows: [DONG] }));
    expect(h).not.toContain('>Sửa giá<');
    expect(h).toContain('Lịch sử giá');
  });

  it('bảng tự động: không Sửa giá, không Lịch sử giá', () => {
    const h = ve(<PriceRowsPanel code="TU-DONG" name="Bảng giá tự động" canWrite={false} isAuto />, (qc) => qc.setQueryData<unknown>(['price-rows', 'TU-DONG'], { code: 'TU-DONG', isCompany: false, companyCode: 'CTY', rows: [DONG] }));
    expect(h).not.toContain('Lịch sử giá');
  });

  it('hộp Lịch sử giá: giá cũ → giá mới, nguồn theo chữ', () => {
    const rows: DongLichSuGia[] = [{ at: '2026-12-24T03:00:00.000Z', by: 'Kế toán A', sku: 'A1', name: 'Sữa A', unit: 'Hộp', before: 100000, after: 120000, source: 'excel' }];
    const h = ve(<LichSuGiaBan code="CTY" name="Bảng giá công ty" onClose={() => undefined} />, (qc) => qc.setQueryData<unknown>(['price-history', 'CTY', ''], rows));
    expect(h).toContain('Lịch sử giá — Bảng giá công ty');
    expect(h).toContain('Kế toán A');
    expect(h).toContain('Nhập Excel');
    expect(h).toContain('Giá cũ');
  });
});
