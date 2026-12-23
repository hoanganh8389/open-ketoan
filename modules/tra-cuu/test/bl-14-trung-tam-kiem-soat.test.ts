// [2026-12-21 10:30 PM kiennt] BL-14 — logic thuần trung tâm kiểm soát chuỗi: năm số phải hành động bằng số dòng màn đích (UAT23), địa chỉ giữ bộ lọc, cây đơn vị (đóng góp)
import { describe, expect, it } from 'vitest';
import type { CapDonVi, DoiSoatCap, DongCho, HangCho } from '../web/lib/kiem-soat-noi-bo';
import { cayHien, daiDoDu, docThamSo, duLieuToi, locCap, locHang, MAC_DINH, ngayDoDu, soHanhDong, viThamSo, type DoDuNgay, type DonVi } from '../web/lib/trung-tam-kiem-soat';

const cho = (docNo: string, pendingValue: number | null) => ({ docNo, pendingValue, sku: 'A', outDate: '2026-12-01' }) as DongCho;
const cap = (unitCode: string, status: string, exceptionCount = 0) => ({ unitCode, counterUnitCode: 'Z', status, exceptionCount }) as CapDonVi;
const hang: HangCho = { rows: [cho('CK1', 500_000), cho('CK2', null), cho('CK3', null)], totals: { pendingLines: 3, pendingValue: 500_000, pendingUnvalued: 2 } };
const doiSoat = { rows: [cap('A', 'lech_that', 2), cap('B', 'khop_con_mo'), cap('C', 'lech_that', 1)], totals: {} } as unknown as DoiSoatCap;
const doDu: DoDuNgay = {
  date: '2026-12-18', expected: 3, sent: 2, missingCount: 1, revenue: 9, missing: [{ code: 'CH07', name: 'CH Tam Dương' }],
  stores: [
    { code: 'CH07', name: 'CH Tam Dương', status: 'missing', lastReceivedAt: '2026-12-17T14:40:00.000Z' },
    { code: 'CH01', name: 'CH Việt Trì', status: 'sent', lastReceivedAt: '2026-12-19T00:30:00.000Z' },
  ],
};
const dv = (code: string, parent: string | null): DonVi => ({ code, name: code, parent, own: {}, total: {} } as DonVi);

describe('BL-14 năm số phải hành động (FR23)', () => {
  const so = soHanhDong({ doDu, hang, cap: doiSoat, khongAiLam: { items: [{}, {}] } });
  const by = (k: string) => so.find((x) => x.key === k)!;

  it('UAT23 mỗi số bằng số dòng của màn đích với cùng bộ lọc', () => {
    expect(by('chuaGia').value).toBe(locHang(hang.rows, { ...MAC_DINH, chuaGia: '1' }).length);
    expect(by('chuaGia').value).toBe(2);
    expect(by('chuaGia').den).toMatchObject({ the: 'hang', chuaGia: '1' });
    expect(by('lech').value).toBe(locCap(doiSoat.rows, { ...MAC_DINH, chiLech: '1' }).length);
    expect(by('lech').value).toBe(2);
    expect(by('lech').note).toContain('3 chứng từ lệch');
    expect(by('lech').den).toMatchObject({ the: 'cap', chiLech: '1' });
    expect(by('chuaGui').value).toBe(doDu.missing.length);
    expect(by('chuaGui').note).toContain('CH Tam Dương');
    expect(by('chuaGui').href).toBe('/app/pos/ca-ban');
    expect(by('khongAi').value).toBe(2);
    expect(by('khongAi').href).toBe('/app/phan-quyen/vai-tro?tab=nguoi-dung');
  });

  it('UAT23 nguồn chưa có thì nói rõ, không hiện 0: hồ sơ ngoại lệ chờ BL-05; thiếu quyền; chưa cài bán lẻ', () => {
    expect(by('hoSo').value).toBeNull();
    expect(by('hoSo').note).toContain('Chưa có nguồn');
    const s2 = soHanhDong({ doDu: 'absent', hang: null, cap: null, khongAiLam: 'denied' });
    expect(s2.find((x) => x.key === 'khongAi')).toMatchObject({ value: null, note: 'Không được cấp quyền' });
    expect(s2.find((x) => x.key === 'chuaGui')).toBeUndefined();
    expect(s2.find((x) => x.key === 'chuaGia')!.value).toBeNull();
  });
});

describe('BL-14 địa chỉ giữ bộ lọc, dải độ đủ, cây đơn vị', () => {
  it('UAT22 Quay lại giữ phạm vi, kỳ, trang: bộ lọc ghi lên địa chỉ rồi đọc lại đúng như cũ; giá trị mặc định không ghi', () => {
    const f = { ...MAC_DINH, from: '2026-12-01', to: '2026-12-19', branchCodes: 'CH1,CH2', unit: 'MB', kpi: 'tien', page: '3', the: 'cap' as const, chiLech: '1' };
    const q = viThamSo(f);
    expect(docThamSo(q, MAC_DINH)).toEqual(f);
    expect(viThamSo({ ...MAC_DINH, from: '2026-12-01', to: '2026-12-19' })).toBe('from=2026-12-01&to=2026-12-19');
    expect(docThamSo('?the=la&page=-1', MAC_DINH)).toMatchObject({ the: 'hang', page: '1' });
  });

  it('UAT21 dải vàng nêu số cửa hàng chưa gửi và nói số tổng chưa gồm các nơi đó; ngày xét là hôm qua nếu kỳ tới hôm nay', () => {
    expect(daiDoDu(doDu)).toContain('2 trên 3 cửa hàng');
    expect(daiDoDu(doDu)).toContain('chưa gồm 1 cửa hàng chưa gửi');
    expect(daiDoDu({ ...doDu, missingCount: 0, missing: [], sent: 3 })).toBeNull();
    expect(ngayDoDu('2026-12-19', '2026-12-19')).toBe('2026-12-18');
    expect(ngayDoDu('2026-11-30', '2026-12-19')).toBe('2026-11-30');
  });

  it('UAT24 cây: cha trước con, thụt theo cấp; cấp chưa mở thì ẩn con; cửa hàng hiện giờ gửi cuối, cấp trên đếm nơi chưa gửi', () => {
    const units = [dv('HO', null), dv('MB', 'HO'), dv('CH07', 'MB'), dv('CH01', 'MB'), dv('MN', 'HO')];
    expect(cayHien(units, new Set(['HO'])).map((r) => `${r.u.code}:${r.depth}`)).toEqual(['HO:0', 'MB:1', 'MN:1']);
    expect(cayHien(units, new Set(['HO', 'MB'])).map((r) => r.u.code)).toEqual(['HO', 'MB', 'CH01', 'CH07', 'MN']);
    expect(duLieuToi(units[2]!, units, doDu)).toEqual({ text: '17/12 21:40', warn: true });
    expect(duLieuToi(units[3]!, units, doDu)).toEqual({ text: '19/12 07:30', warn: false });
    expect(duLieuToi(units[1]!, units, doDu)).toEqual({ text: '1 chưa gửi', warn: true });
    expect(duLieuToi(units[4]!, units, doDu)).toEqual({ text: '', warn: false });
  });
});
