// [2026-12-03 09:05 PM Võ Hoàng] NGHIEM-THU — NT-BH-084: thẻ BH18 theo quyền, thứ tự khai báo trước báo cáo sau, thẻ mở từ địa chỉ (đóng góp)
import { describe, expect, it } from 'vitest';
import { QUYEN_BAO_CAO, QUYEN_KIEM_SOAT, QUYEN_KM, THE_BH18, diaChiThe, theDuocXem, theTuDiaChi } from '../web/screens/khuyen-mai/the-bh18.js';

const co = (...q: string[]) => (p: string) => q.includes(p);

describe('NT-BH-084 — BH18 các thẻ', () => {
  it('C2: khai báo trước, báo cáo sau; BH24 / BH25 ở cuối', () => {
    // [2026-12-04 10:55 AM Võ Hoàng] NGHIEM-THU — NT-BH-085 K1: thẻ Kiểm soát sau 3 thẻ khai báo, trước báo cáo (đóng góp)
    expect(THE_BH18.map((t) => t.key)).toEqual(['km', 'han-muc', 'nhap', 'kiem-soat', 'bao-cao-km', 'bao-cao', 'chi-phi-km', 'quyet-toan-qua']);
    const kb = THE_BH18.map((t) => t.khaiBao);
    expect(kb.lastIndexOf(true)).toBeLessThan(kb.indexOf(false));
  });

  it('C5: thẻ theo quyền — đủ hai quyền thấy 7 thẻ, chỉ báo cáo thấy 2, chỉ khuyến mại thấy 5, không quyền thì không thẻ', () => {
    expect(theDuocXem(co(QUYEN_KM, QUYEN_BAO_CAO))).toHaveLength(7);
    expect(theDuocXem(co(QUYEN_KM, QUYEN_BAO_CAO, QUYEN_KIEM_SOAT))).toHaveLength(8);
    expect(theDuocXem(co(QUYEN_KIEM_SOAT)).map((t) => t.key)).toEqual(['kiem-soat']);
    expect(theDuocXem(co(QUYEN_BAO_CAO)).map((t) => t.key)).toEqual(['chi-phi-km', 'quyet-toan-qua']);
    expect(theDuocXem(co(QUYEN_KM)).map((t) => t.key)).not.toContain('chi-phi-km');
    expect(theDuocXem(co())).toEqual([]);
  });

  it('C4: đường cũ BH24 / BH25 mở đúng thẻ; ?the= mở thẻ; thẻ không được xem → thẻ đầu được xem', () => {
    const tat = theDuocXem(co(QUYEN_KM, QUYEN_BAO_CAO));
    expect(theTuDiaChi('/app/pos/chi-phi-km', '', tat)).toBe('chi-phi-km');
    expect(theTuDiaChi('/app/pos/quyet-toan-qua/', '?x=1', tat)).toBe('quyet-toan-qua');
    expect(theTuDiaChi('/app/pos/khuyen-mai', '?the=nhap', tat)).toBe('nhap');
    expect(theTuDiaChi('/app/pos/khuyen-mai', '?the=la', tat)).toBe('km');
    expect(theTuDiaChi('/app/pos/khuyen-mai', '?the=chi-phi-km', theDuocXem(co(QUYEN_KM)))).toBe('km');
    expect(theTuDiaChi('/app/pos/khuyen-mai', '', theDuocXem(co(QUYEN_BAO_CAO)))).toBe('chi-phi-km');
    expect(theTuDiaChi('/app/pos/khuyen-mai', '', [])).toBeNull();
  });

  it('C6: địa chỉ thẻ — BH24 / BH25 giữ đường cũ, thẻ khác ?the=, thẻ đầu không ghi; giữ tham số khác', () => {
    expect(diaChiThe('km')).toBe('/app/pos/khuyen-mai');
    expect(diaChiThe('nhap', '?the=km')).toBe('/app/pos/khuyen-mai?the=nhap');
    expect(diaChiThe('chi-phi-km', '?the=nhap&ct=TGS_01')).toBe('/app/pos/chi-phi-km?ct=TGS_01');
    expect(diaChiThe('quyet-toan-qua')).toBe('/app/pos/quyet-toan-qua');
    expect(diaChiThe('kiem-soat')).toBe('/app/pos/khuyen-mai?the=kiem-soat');
  });
});
