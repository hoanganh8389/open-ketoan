// [2026-12-22 11:45 AM Nguyễn Văn Thủy] HT12-CHUAN — P1-2: test phân công theo cây (gồm shop mới, chọn lẻ, loại trừ, kế hoạch lưu) (đóng góp)
import { describe, expect, it } from 'vitest';
import { bam, chonTuGan, dungCay, keHoach, phuBoi, tomTat, trangThaiNut } from '../web/lib/cay-phan-cong';

// Miền Bắc → Hà Nội → Shop 106/107/108; Miền Bắc → Hà Nam (lá); Miền Trung (lá)
const dv = (id: string, code: string, name: string, cha: string | null) => ({ id, code, name, orgUnitCode: cha, isActive: true });
const { nut, goc } = dungCay([
  dv('1', 'MB', 'Miền Bắc', null), dv('2', 'HN', 'Hà Nội', 'MB'), dv('3', 'S106', 'Shop 106', 'HN'), dv('4', 'S107', 'Shop 107', 'HN'),
  dv('5', 'S108', 'Shop 108', 'HN'), dv('6', 'HNA', 'Hà Nam', 'MB'), dv('7', 'MT', 'Miền Trung', null),
]);

describe('phân công theo cây', () => {
  it('dựng cây theo mã cha, cấp đúng', () => {
    expect(goc).toEqual(['1', '7']);
    expect(nut.get('2')!.con).toEqual(['3', '4', '5']);
    expect(nut.get('3')!.cap).toBe(2);
  });

  it('chọn nút có con = gồm shop mới; con hiện "theo" cha; cha ông một phần', () => {
    const c = bam(nut, new Map(), '2');
    expect([...c]).toEqual([['2', 'cay']]);
    expect(phuBoi(nut, c, '5')).toBe('2');
    expect(trangThaiNut(nut, c, '5')).toBe('chon');
    expect(trangThaiNut(nut, c, '1')).toBe('mot-phan');
    expect(tomTat(nut, c)).toBe('Hà Nội (gồm shop mới)');
  });

  it('chọn cha bỏ các chọn lẻ bên dưới', () => {
    const c = bam(nut, bam(nut, new Map(), '3'), '2');
    expect([...c]).toEqual([['2', 'cay']]);
  });

  it('loại trừ Shop 108 dưới Hà Nội → Hà Nội tách thành Shop 106 + 107', () => {
    const truoc = bam(nut, bam(nut, new Map(), '2'), '6');
    const sau = bam(nut, truoc, '5');
    expect([...sau].sort()).toEqual([['3', 'le'], ['4', 'le'], ['6', 'le']]);
  });

  it('loại trừ sâu hai cấp: Miền Bắc gồm shop mới, bỏ Shop 108 → Hà Nam lá, Hà Nội tách', () => {
    const sau = bam(nut, bam(nut, new Map(), '1'), '5');
    expect([...sau].sort()).toEqual([['3', 'le'], ['4', 'le'], ['6', 'le']]);
  });

  it('kế hoạch lưu: thu hồi dòng bỏ, gán dòng mới, không đụng dòng cả đơn vị', () => {
    const hienCo = [
      { id: 'a1', scopeType: 'org_unit', scopeId: '2' }, { id: 'a2', scopeType: 'branch', scopeId: '7' }, { id: 'a3', scopeType: 'tenant', scopeId: null },
    ];
    expect([...chonTuGan(hienCo)]).toEqual([['2', 'cay'], ['7', 'le']]);
    const k = keHoach(hienCo, bam(nut, chonTuGan(hienCo), '5'));
    expect(k.thuHoi).toEqual(['a1']);
    expect(k.gan).toEqual([{ type: 'branch', id: '3' }, { type: 'branch', id: '4' }]);
  });
});
