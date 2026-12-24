/** Logic thuần của TI16: kế thừa theo cấp trên, điền đề xuất tối thiểu, lựa chọn, lọc. */
import { describe, expect, it } from 'vitest';
import { NGAY_BAT_DAU, datDong, dienDeXuat, docDiaChi, hieuLuc, locDong, luaChon, type DongDonVi } from '../web/lib/don-vi-cong-no';

const r = (code: string, parentCode: string | null, goiY: string | null, suggestedReason = 'company', them: Partial<DongDonVi> = {}) =>
  ({ code, parentCode, suggestedUnitCode: goiY, suggestedReason, basis: 'none', unitCode: null, versions: [], warehouses: [], findings: [], ...them }) as unknown as DongDonVi;
const CAY = [r('S1', 'CN', 'CN', 'parent-branch'), r('HO', null, 'HO'), r('CN', 'HO', 'CN', 'branch-tax-id'), r('S0', 'HO', 'HO'), r('PNK', 'HO', null, 'other-legal-entity')];

describe('TI16', () => {
  it('điền đề xuất chỉ khai chỗ cấp trên không cho sẵn, dù dòng con đứng trước cha', () => {
    const n = dienDeXuat(CAY, {});
    expect(n).toEqual({ HO: 'HO', CN: 'CN', PNK: null });
    expect(Object.fromEntries(hieuLuc(CAY, n))).toEqual({ HO: 'HO', CN: 'CN', S1: 'CN', S0: 'HO', PNK: null });
  });
  it('không ghi đè dòng đã khai hoặc đang sửa', () => {
    const daKhai = CAY.map((x) => (x.code === 'CN' ? { ...x, basis: 'direct', unitCode: 'HO' } : x));
    expect(dienDeXuat(daKhai, { HO: 'HO' })).toEqual({ HO: 'HO' });   // PNK theo HO từ dòng đang sửa: hiện ở "Khác đề xuất"
    expect(locDong(daKhai, 'khac-de-xuat', { HO: 'HO' }, hieuLuc(daKhai, { HO: 'HO' })).map((x) => x.code)).toEqual(['S1', 'CN', 'PNK']);
  });
  it('nhiều gốc không phân biệt được: để nguyên chưa khai', () => {
    const hai = [r('A', null, null, 'many-roots'), r('B', null, null, 'many-roots')];
    expect(dienDeXuat(hai, {})).toEqual({});
    expect(locDong(hai, 'chua-khai', {}, hieuLuc(hai, {}))).toHaveLength(2);
  });
  it('chọn lại đúng như đã lưu thì hết dòng đang sửa', () => {
    const x = r('CN', 'HO', 'CN', 'branch-tax-id', { basis: 'direct', unitCode: 'CN' });
    expect(datDong(datDong({}, x, null), x, 'CN')).toEqual({});
  });
  it('chỉ cho chọn đơn vị tự là đơn vị công nợ, và chính dòng đó', () => {
    const hl = hieuLuc(CAY, dienDeXuat(CAY, {}));
    expect(luaChon(CAY[0]!, hl).sort()).toEqual(['CN', 'HO', 'S1']);
  });
  it('cha con bị vòng không treo', () => {
    expect(hieuLuc([r('X', 'Y', null), r('Y', 'X', null)], {}).get('X')).toBeUndefined();
  });
  // [2026-12-24 09:17 PM kiennt] BL-15 — liên kết từ hồ sơ đơn vị (đóng góp)
  it('UAT27 mở từ hồ sơ đơn vị: lọc sẵn chưa khai đúng ngày; địa chỉ trống hoặc lạ thì như mặc định', () => {
    expect(docDiaChi('?loc=chua-khai&ngay=2026-12-24')).toEqual({ loc: 'chua-khai', ngay: '2026-12-24' });
    expect(docDiaChi('')).toEqual({ loc: 'tat-ca', ngay: NGAY_BAT_DAU });
    expect(docDiaChi('?loc=abc&ngay=24/12/2026')).toEqual({ loc: 'tat-ca', ngay: NGAY_BAT_DAU });
  });
});
