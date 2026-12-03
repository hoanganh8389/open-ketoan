// [2026-12-03 12:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-082: form BH18 / BH19 / BH21 chia phần dọc như MH29 — hàm chọn cửa hàng dùng chung (Tất cả tích hết, bỏ được
// từng cái, tích đủ lại tự về Tất cả, bỏ Tất cả là bỏ hết) và mục tuỳ chọn chưa tích không ra tham số gửi đi (đóng góp)
import { describe, expect, it } from 'vitest';
import { NHAY_MS, NHAY_NHIP, cuaHangDangTich, loiChonCuaHang, nhayDo, tichCuaHang, tichTatCa, type ChonCuaHangValue } from '@bizcity/ui-kit';
import { emptyOld, oldToParams, type OldForm } from '../web/screens/khuyen-mai/old-types.js';

const ALL = ['CH01', 'CH02', 'CH03'];

describe('NT-BH-082 — chọn cửa hàng (C3 / C4)', () => {
  it('tích Tất cả → mọi cửa hàng con hiện tích; gửi đi = tất cả (danh sách rỗng như cũ)', () => {
    const v = tichTatCa(true);
    expect(v).toEqual({ all: true, codes: [] });
    expect(cuaHangDangTich(v, ALL)).toEqual(ALL);
    expect(loiChonCuaHang(v)).toBeNull();
  });

  it('đang Tất cả mà bỏ một cửa hàng → Tất cả tự bỏ, còn đúng các cửa hàng đang tích', () => {
    const v = tichCuaHang(tichTatCa(true), ['CH02'], false, ALL);
    expect(v).toEqual({ all: false, codes: ['CH01', 'CH03'] });
    expect(cuaHangDangTich(v, ALL)).toEqual(['CH01', 'CH03']);
  });

  it('tích đủ lại mọi cửa hàng → Tất cả tự tích', () => {
    const bo = tichCuaHang(tichTatCa(true), ['CH02'], false, ALL);
    expect(tichCuaHang(bo, ['CH02'], true, ALL)).toEqual({ all: true, codes: [] });
    // tích từng cái từ rỗng tới đủ cũng tự về Tất cả
    let v: ChonCuaHangValue = tichTatCa(false);
    for (const c of ALL.slice(0, 2)) v = tichCuaHang(v, [c], true, ALL);
    expect(v).toEqual({ all: false, codes: ['CH01', 'CH02'] });
    expect(tichCuaHang(v, ['CH03'], true, ALL).all).toBe(true);
  });

  it('bỏ Tất cả → bỏ hết, báo chưa chọn cửa hàng nào', () => {
    const v = tichTatCa(false);
    expect(v).toEqual({ all: false, codes: [] });
    expect(cuaHangDangTich(v, ALL)).toEqual([]);
    expect(loiChonCuaHang(v)).toMatch(/ít nhất một cửa hàng/);
  });

  it('bỏ cửa hàng cuối cùng → không còn cửa hàng nào (không tự về Tất cả)', () => {
    let v: ChonCuaHangValue = { all: false, codes: ['CH01'] };
    v = tichCuaHang(v, ['CH01'], false, ALL);
    expect(v).toEqual({ all: false, codes: [] });
  });

  it('mã cửa hàng ngoài danh sách (đã ngừng) được giữ khi tích / bỏ cửa hàng khác; danh sách trống thì không tự về Tất cả', () => {
    const v = tichCuaHang({ all: false, codes: ['CU99'] }, ['CH01'], true, ALL);
    expect(v).toEqual({ all: false, codes: ['CU99', 'CH01'] });
    expect(tichCuaHang({ all: false, codes: [] }, ['X'], true, [])).toEqual({ all: false, codes: ['X'] });
  });

  it('khuôn gửi đi BH18 không đổi: Tất cả = branchCodes [], không tích Tất cả = đúng danh sách', () => {
    const gui = (v: ChonCuaHangValue) => (v.all ? [] : v.codes);
    expect(gui(tichTatCa(true))).toEqual([]);
    expect(gui(tichCuaHang(tichTatCa(true), ['CH01'], false, ALL))).toEqual(['CH02', 'CH03']);
  });
});

describe('NT-BH-082 — mục tuỳ chọn có ô tích (C2)', () => {
  const base = (): OldForm => ({ ...emptyOld('ck', '2026-12-03'), key: 'TGS_1203_01', name: 'Thử', ckRows: [{ ...emptyOld('ck', '2026-12-03').ckRows[0]!, sku: 'A001', pct: '10' }] });

  it('chưa tích: giá trị đã nhập (ngày, giờ, thứ) KHÔNG ra tham số gửi đi', () => {
    const f: OldForm = { ...base(), dateOn: false, validFrom: '2026-12-05', validTo: '2026-12-31', timeOn: false, timeFrom: '08:00', timeTo: '10:00', weekdaysOn: false, weekdays: [2, 4] };
    const out = oldToParams(f);
    const s = JSON.stringify(out.params);
    expect(s).not.toMatch(/timeFrom|timeTo|weekdays|validTo|2026-12-05/);
    expect(out.problems.filter((x) => /khoảng thời gian|khung giờ|ngày trong tuần/.test(x))).toEqual([]);
  });

  it('đã tích: cùng giá trị đó ra tham số', () => {
    const f: OldForm = { ...base(), dateOn: true, validFrom: '2026-12-05', validTo: '2026-12-31', timeOn: true, timeFrom: '08:00', timeTo: '10:00', weekdaysOn: true, weekdays: [4, 2] };
    const s = JSON.stringify(oldToParams(f).params);
    expect(s).toMatch(/"timeFrom":"08:00"/);
    expect(s).toMatch(/"weekdays":\[2,4\]/);
    expect(s).toMatch(/"validTo":"2026-12-31"/);
  });

  it('bấm vùng chưa mở: ô tích nháy đỏ xen kẽ khoảng 1 giây', () => {
    expect(NHAY_NHIP * NHAY_MS).toBeGreaterThanOrEqual(900);
    expect(NHAY_NHIP * NHAY_MS).toBeLessThanOrEqual(1200);
    const nhip = Array.from({ length: NHAY_NHIP }, (_, i) => nhayDo(NHAY_NHIP - i));
    expect(nhip.filter(Boolean).length).toBe(NHAY_NHIP / 2);
    expect(nhayDo(0)).toBe(false);
  });
});
