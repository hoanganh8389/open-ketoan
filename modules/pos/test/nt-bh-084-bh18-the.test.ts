// [2026-12-03 09:05 PM Võ Hoàng] NGHIEM-THU — NT-BH-084: thẻ BH18 theo quyền, thứ tự khai báo trước báo cáo sau, thẻ mở từ địa chỉ (đóng góp)
// [2026-12-07 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-099 B1: 8 thẻ thu còn 3 — giữ nghĩa quyền C5 (BH24 / BH25 chỉ với pos:report) và đường cũ C4 / C6 theo chỗ mới (đóng góp)
import { describe, expect, it } from 'vitest';
import { QUYEN_BAO_CAO, QUYEN_KIEM_SOAT, QUYEN_KM, baoCaoDuocXem, diaChiViTri, theDuocXem, viTriTuDiaChi } from '../web/screens/khuyen-mai/the-bh18.js';

const co = (...q: string[]) => (p: string) => q.includes(p);

describe('NT-BH-084 (theo NT-BH-099) — BH18 thẻ theo quyền, mở từ địa chỉ', () => {
  it('C5: quyền không đổi — chỉ báo cáo máy bán thấy Chi phí KM + Quyết toán quà; chỉ khuyến mại không thấy hai báo cáo đó; không quyền không thẻ', () => {
    expect(theDuocXem(co(QUYEN_BAO_CAO)).map((t) => t.key)).toEqual(['bao-cao']);
    expect(baoCaoDuocXem(co(QUYEN_BAO_CAO)).map((b) => b.key)).toEqual(['chi-phi-km', 'quyet-toan-qua']);
    expect(baoCaoDuocXem(co(QUYEN_KM)).map((b) => b.key)).not.toContain('chi-phi-km');
    // [2026-12-07 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-100 (D4): quyền kiểm soát xem thêm thẻ Báo cáo (chỉ báo cáo Nhật ký thay đổi CTKM) (đóng góp)
    expect(theDuocXem(co(QUYEN_KIEM_SOAT)).map((t) => t.key)).toEqual(['tong-quan', 'bao-cao']);
    expect(baoCaoDuocXem(co(QUYEN_KIEM_SOAT)).map((b) => b.key)).toEqual(['nhat-ky-ctkm']);
    expect(theDuocXem(co())).toEqual([]);
  });

  it('C4: đường cũ BH24 / BH25 mở Báo cáo tương ứng; ?the= cũ mở chỗ mới; không được xem → thẻ đầu được xem', () => {
    const tat = co(QUYEN_KM, QUYEN_BAO_CAO);
    expect(viTriTuDiaChi('/app/pos/chi-phi-km', '', tat)).toEqual({ the: 'bao-cao', baoCao: 'chi-phi-km', loc: '' });
    expect(viTriTuDiaChi('/app/pos/quyet-toan-qua/', '?x=1', tat)).toEqual({ the: 'bao-cao', baoCao: 'quyet-toan-qua', loc: '' });
    expect(viTriTuDiaChi('/app/pos/khuyen-mai', '?the=nhap', tat)).toEqual({ the: 'ctkm', baoCao: null, loc: 'pending' });
    expect(viTriTuDiaChi('/app/pos/khuyen-mai', '?the=la', tat)?.the).toBe('ctkm');
    // chỉ quyền khuyến mại: ?the=chi-phi-km → Báo cáo, báo cáo đầu được xem
    expect(viTriTuDiaChi('/app/pos/khuyen-mai', '?the=chi-phi-km', co(QUYEN_KM))).toEqual({ the: 'bao-cao', baoCao: 'theo-ct', loc: '' });
    expect(viTriTuDiaChi('/app/pos/khuyen-mai', '', co(QUYEN_BAO_CAO))).toEqual({ the: 'bao-cao', baoCao: 'chi-phi-km', loc: '' });
    expect(viTriTuDiaChi('/app/pos/khuyen-mai', '', co())).toBeNull();
  });

  it('C6: địa chỉ — Chi phí KM / Quyết toán quà giữ đường BH24 / BH25; chỗ khác ?the= (+ ?bao-cao= / ?trang-thai=); giữ tham số khác', () => {
    expect(diaChiViTri({ the: 'ctkm', baoCao: null, loc: '' })).toBe('/app/pos/khuyen-mai?the=ctkm');
    expect(diaChiViTri({ the: 'ctkm', baoCao: null, loc: 'pending' }, '?the=tong-quan')).toBe('/app/pos/khuyen-mai?the=ctkm&trang-thai=pending');
    expect(diaChiViTri({ the: 'bao-cao', baoCao: 'chi-phi-km', loc: '' }, '?the=ctkm&ct=TGS_01')).toBe('/app/pos/chi-phi-km?ct=TGS_01');
    expect(diaChiViTri({ the: 'bao-cao', baoCao: 'quyet-toan-qua', loc: '' })).toBe('/app/pos/quyet-toan-qua');
    expect(diaChiViTri({ the: 'bao-cao', baoCao: 'han-muc', loc: '' })).toBe('/app/pos/khuyen-mai?the=bao-cao&bao-cao=han-muc');
    expect(diaChiViTri({ the: 'tong-quan', baoCao: null, loc: '' })).toBe('/app/pos/khuyen-mai?the=tong-quan');
  });
});
