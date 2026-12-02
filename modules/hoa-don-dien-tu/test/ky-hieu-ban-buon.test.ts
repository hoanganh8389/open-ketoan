// [2026-12-02 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-079 §2.4: ký hiệu hoá đơn bán buôn hiệu lực theo chi nhánh → sổ → ký hiệu chung (đóng góp)
import { describe, expect, it } from 'vitest';
import { SO_TRONG, effectiveFor, type ChiNhanhFields, type SoFields } from '../api/domain/cai-dat.js';

const so: SoFields = { ...SO_TRONG, trangThai: 'dang-dung', templateCode: '1/001', invoiceSeries: 'C26TLE', invoiceSeriesWholesale: 'C26TBB' };
const cn = (over: Partial<ChiNhanhFields> = {}): ChiNhanhFields => ({
  templateCode: '', invoiceSeries: '', invoiceSeriesWholesale: '', portalEnabled: false, portalAccount: '', portalSupplierId: '', active: true, ...over,
});

describe('NT-BH-079 — ký hiệu hoá đơn bán buôn (THUE03)', () => {
  it('chi nhánh chưa khai → ký hiệu bán buôn của sổ; khai riêng → của chi nhánh; mẫu số giữ nguyên', () => {
    expect(effectiveFor('CN01', so, null)).toMatchObject({ templateCode: '1/001', invoiceSeries: 'C26TLE', invoiceSeriesWholesale: 'C26TBB', wholesaleSeriesFrom: 'so' });
    expect(effectiveFor('CN05', so, cn({ invoiceSeriesWholesale: ' C26TBN ' }))).toMatchObject({ invoiceSeries: 'C26TLE', invoiceSeriesWholesale: 'C26TBN', wholesaleSeriesFrom: 'chi-nhanh' });
  });
  it('sổ và chi nhánh đều trống ký hiệu bán buôn → dùng ký hiệu chung của chi nhánh (hoặc của sổ)', () => {
    const so0 = { ...so, invoiceSeriesWholesale: '' };
    expect(effectiveFor('CN01', so0, null)).toMatchObject({ invoiceSeriesWholesale: 'C26TLE', wholesaleSeriesFrom: 'chung' });
    expect(effectiveFor('CN02', so0, cn({ invoiceSeries: 'C26TCN' }))).toMatchObject({ invoiceSeries: 'C26TCN', invoiceSeriesWholesale: 'C26TCN', wholesaleSeriesFrom: 'chung' });
  });
});
