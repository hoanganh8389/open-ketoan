// [2026-12-07 10:30 PM Võ Hoàng] O-NGAY — test ô nhập ngày / giờ / ngày giờ dd/mm/yyyy, 24 giờ: đọc, viết, kiểm, tự chèn dấu, lịch tháng (đóng góp)
import { describe, expect, it } from 'vitest';
import {
  congNgay, congThang, docGio, docNgay, docNgayGio, duHinh, goTuChen, kiemGioiHan, laNamNhuan, oLichThang, trongKhoang,
  vietGio, vietNgay, vietNgayGio,
} from './ngayNhap';

const ok = (value: string) => ({ ok: true, value });

describe('O-NGAY — viết giá trị ISO ra chữ dd/mm/yyyy, HH:mm', () => {
  it('ngày', () => {
    expect(vietNgay('2026-12-01')).toBe('01/12/2026');
    expect(vietNgay('2026-02-28')).toBe('28/02/2026');
    expect(vietNgay('')).toBe('');
    expect(vietNgay(undefined)).toBe('');
    expect(vietNgay('2026-12-01T08:30')).toBe('01/12/2026');
  });
  it('giờ 24 giờ', () => {
    expect(vietGio('08:05')).toBe('08:05');
    expect(vietGio('23:59:00')).toBe('23:59');
    expect(vietGio('')).toBe('');
  });
  it('ngày giờ', () => {
    expect(vietNgayGio('2026-12-01T17:45')).toBe('01/12/2026 17:45');
    expect(vietNgayGio('2026-12-01')).toBe('01/12/2026');
    expect(vietNgayGio('')).toBe('');
  });
});

describe('O-NGAY — đọc ngày người gõ → yyyy-mm-dd', () => {
  it('dd/mm/yyyy, d/m/yyyy, dấu - . và gõ liền 8 chữ số', () => {
    expect(docNgay('01/12/2026')).toEqual(ok('2026-12-01'));
    expect(docNgay('1/12/2026')).toEqual(ok('2026-12-01'));
    expect(docNgay('1/2/2026')).toEqual(ok('2026-02-01'));
    expect(docNgay('01-12-2026')).toEqual(ok('2026-12-01'));
    expect(docNgay('01.12.2026')).toEqual(ok('2026-12-01'));
    expect(docNgay('01122026')).toEqual(ok('2026-12-01'));
    expect(docNgay(' 31/12/2026 ')).toEqual(ok('2026-12-31'));
  });
  it('dán ISO yyyy-mm-dd', () => {
    expect(docNgay('2026-12-01')).toEqual(ok('2026-12-01'));
  });
  it('trống → ""', () => {
    expect(docNgay('')).toEqual(ok(''));
    expect(docNgay('   ')).toEqual(ok(''));
  });
  it('đang gõ: năm chưa đủ 4 chữ số / chưa gõ năm → chưa nhận (không bắn năm 2020 khi đang gõ 2026)', () => {
    expect(docNgay('01/12/20').ok).toBe(false);
    expect(docNgay('01/12/202').ok).toBe(false);
    expect(docNgay('01/12').ok).toBe(false);
    expect(docNgay('011226').ok).toBe(false);
  });
  it('rời ô (chot): năm 2 chữ số → 20yy, thiếu năm → năm nay', () => {
    expect(docNgay('1/12/26', { chot: true })).toEqual(ok('2026-12-01'));
    expect(docNgay('011226', { chot: true })).toEqual(ok('2026-12-01'));
    expect(docNgay('1/12', { chot: true, homNay: '2027-03-05' })).toEqual(ok('2027-12-01'));
    expect(docNgay('0112', { chot: true, homNay: '2027-03-05' })).toEqual(ok('2027-12-01'));
    expect(docNgay('01/12/202', { chot: true }).ok).toBe(false);
  });
  it('năm nhuận: 29/02 chỉ có ở năm nhuận', () => {
    expect(laNamNhuan(2024)).toBe(true);
    expect(laNamNhuan(2026)).toBe(false);
    expect(laNamNhuan(1900)).toBe(false);
    expect(laNamNhuan(2000)).toBe(true);
    expect(docNgay('29/02/2024')).toEqual(ok('2024-02-29'));
    expect(docNgay('29/02/2000')).toEqual(ok('2000-02-29'));
    expect(docNgay('29/02/2026')).toEqual({ ok: false, loi: 'Tháng 02/2026 có 28 ngày' });
    expect(docNgay('29/02/1900').ok).toBe(false);
  });
  it('ngày không có thật → không nhận', () => {
    expect(docNgay('31/04/2026').ok).toBe(false);
    expect(docNgay('32/01/2026').ok).toBe(false);
    expect(docNgay('00/01/2026').ok).toBe(false);
    expect(docNgay('15/13/2026')).toEqual({ ok: false, loi: 'Tháng từ 1 đến 12' });
    expect(docNgay('15/00/2026').ok).toBe(false);
    expect(docNgay('abc').ok).toBe(false);
    expect(docNgay('12/31/2026').ok).toBe(false); // kiểu Mỹ mm/dd → tháng 31 không có
    expect(docNgay('2026-02-30').ok).toBe(false);
    expect(docNgay('1/1/0999').ok).toBe(false);
  });
  it('viết rồi đọc lại khớp (dd/mm/yyyy ⇄ ISO)', () => {
    for (const iso of ['2026-01-01', '2026-12-31', '2024-02-29', '1999-07-15']) expect(docNgay(vietNgay(iso))).toEqual(ok(iso));
  });
});

describe('O-NGAY — đọc giờ 24 giờ → HH:mm', () => {
  it('HH:mm, H:mm, 4 chữ số, 8h30', () => {
    expect(docGio('08:30')).toEqual(ok('08:30'));
    expect(docGio('8:30')).toEqual(ok('08:30'));
    expect(docGio('0830')).toEqual(ok('08:30'));
    expect(docGio('8h30')).toEqual(ok('08:30'));
    expect(docGio('17:45')).toEqual(ok('17:45'));
    expect(docGio('00:00')).toEqual(ok('00:00'));
    expect(docGio('23:59')).toEqual(ok('23:59'));
    expect(docGio('')).toEqual(ok(''));
  });
  it('rời ô: 8 → 08:00, 830 → 08:30, 8h → 08:00', () => {
    expect(docGio('8').ok).toBe(false);
    expect(docGio('8', { chot: true })).toEqual(ok('08:00'));
    expect(docGio('830', { chot: true })).toEqual(ok('08:30'));
    expect(docGio('8h', { chot: true })).toEqual(ok('08:00'));
  });
  it('giờ / phút ngoài khoảng, AM/PM → không nhận', () => {
    expect(docGio('24:00')).toEqual({ ok: false, loi: 'Giờ từ 00 đến 23' });
    expect(docGio('12:60')).toEqual({ ok: false, loi: 'Phút từ 00 đến 59' });
    expect(docGio('8:30 PM').ok).toBe(false);
  });
});

describe('O-NGAY — đọc ngày giờ → yyyy-mm-ddTHH:mm', () => {
  it('dd/mm/yyyy HH:mm, gõ liền 12 chữ số, dán ISO', () => {
    expect(docNgayGio('01/12/2026 08:30')).toEqual(ok('2026-12-01T08:30'));
    expect(docNgayGio('011220260830')).toEqual(ok('2026-12-01T08:30'));
    expect(docNgayGio('2026-12-01T08:30')).toEqual(ok('2026-12-01T08:30'));
    expect(docNgayGio('')).toEqual(ok(''));
  });
  it('thiếu giờ: đang gõ chưa nhận, rời ô → 00:00', () => {
    expect(docNgayGio('01/12/2026').ok).toBe(false);
    expect(docNgayGio('01/12/2026', { chot: true })).toEqual(ok('2026-12-01T00:00'));
  });
  it('ngày hoặc giờ sai → không nhận', () => {
    expect(docNgayGio('30/02/2026 08:00').ok).toBe(false);
    expect(docNgayGio('01/12/2026 25:00').ok).toBe(false);
  });
});

describe('O-NGAY — min / max', () => {
  it('ngày', () => {
    expect(kiemGioiHan('date', '2026-12-01', '2026-12-01', '2026-12-31')).toBeNull();
    expect(kiemGioiHan('date', '2026-11-30', '2026-12-01')).toBe('Không trước 01/12/2026');
    expect(kiemGioiHan('date', '2027-01-01', undefined, '2026-12-31')).toBe('Không sau 31/12/2026');
    expect(kiemGioiHan('date', '', '2026-12-01')).toBeNull();
    expect(kiemGioiHan('date', '2026-11-30', '')).toBeNull();
  });
  it('giờ, ngày giờ (min chỉ có ngày thì so phần ngày)', () => {
    expect(kiemGioiHan('time', '07:59', '08:00')).toBe('Không trước 08:00');
    expect(kiemGioiHan('time', '08:00', '08:00', '17:00')).toBeNull();
    expect(kiemGioiHan('datetime-local', '2026-12-01T08:00', '2026-12-01')).toBeNull();
    expect(kiemGioiHan('datetime-local', '2026-12-01T08:00', '2026-12-01T09:00')).toBe('Không trước 01/12/2026 09:00');
  });
  it('lịch: ngày ngoài khoảng không bấm được', () => {
    expect(trongKhoang('2026-12-05', '2026-12-01', '2026-12-31')).toBe(true);
    expect(trongKhoang('2026-11-30', '2026-12-01')).toBe(false);
    expect(trongKhoang('2027-01-01', undefined, '2026-12-31')).toBe(false);
  });
});

describe('O-NGAY — gõ tự chèn dấu', () => {
  it('ngày: chèn / sau ngày, sau tháng; gõ liền 8 chữ số', () => {
    expect(goTuChen('date', '0', '01')).toBe('01/');
    expect(goTuChen('date', '01/', '01/1')).toBe('01/1');
    expect(goTuChen('date', '01/1', '01/12')).toBe('01/12/');
    expect(goTuChen('date', '01/12/202', '01/12/2026')).toBe('01/12/2026');
    expect(goTuChen('date', '', '01122026')).toBe('01/12/2026');
    expect(goTuChen('date', '1/1', '1/12')).toBe('1/12/');
  });
  it('ngày: người gõ thêm dấu / ngay sau dấu đã tự chèn → giữ một dấu', () => {
    expect(goTuChen('date', '01/', '01//')).toBe('01/');
  });
  it('xoá lùi không chèn lại', () => {
    expect(goTuChen('date', '01/', '01')).toBe('01');
    expect(goTuChen('date', '01/12/', '01/12')).toBe('01/12');
  });
  it('bỏ chữ cái', () => {
    expect(goTuChen('date', '', 'a1')).toBe('1');
  });
  it('giờ: 08 → 08:, 0830 → 08:30', () => {
    expect(goTuChen('time', '0', '08')).toBe('08:');
    expect(goTuChen('time', '', '0830')).toBe('08:30');
    expect(goTuChen('time', '08:', '08::')).toBe('08:');
  });
  it('ngày giờ: đủ ngày thêm dấu cách, rồi giờ', () => {
    expect(goTuChen('datetime-local', '01/12/202', '01/12/2026')).toBe('01/12/2026 ');
    expect(goTuChen('datetime-local', '01/12/2026 0', '01/12/2026 08')).toBe('01/12/2026 08:');
    expect(goTuChen('datetime-local', '', '011220260830')).toBe('01/12/2026 08:30');
  });
  it('đủ hình mới báo đỏ khi đang gõ', () => {
    expect(duHinh('date', '31/02/2026')).toBe(true);
    expect(duHinh('date', '31/02/202')).toBe(false);
    expect(duHinh('time', '25:00')).toBe(true);
    expect(duHinh('datetime-local', '01/12/2026 08:3')).toBe(false);
  });
});

describe('O-NGAY — lịch tháng: tuần bắt đầu thứ Hai', () => {
  it('tháng 12/2026 bắt đầu thứ Ba → ô đầu là thứ Hai 30/11', () => {
    const o = oLichThang(2026, 12);
    expect(o).toHaveLength(42);
    expect(o[0]).toEqual({ iso: '2026-11-30', d: 30, trongThang: false });
    expect(o[1]).toEqual({ iso: '2026-12-01', d: 1, trongThang: true });
    expect(o.filter((x) => x.trongThang)).toHaveLength(31);
  });
  it('tháng bắt đầu đúng thứ Hai (02/2027) → ô đầu là ngày 1; tháng bắt đầu Chủ nhật (11/2026) → lùi 6 ô', () => {
    expect(oLichThang(2027, 2)[0]!.iso).toBe('2027-02-01');
    expect(oLichThang(2026, 11)[6]!.iso).toBe('2026-11-01');
  });
  it('đi ngày / tháng / năm', () => {
    expect(congNgay('2026-12-31', 1)).toBe('2027-01-01');
    expect(congNgay('2024-03-01', -1)).toBe('2024-02-29');
    expect(congThang('2026-01-31', 1)).toBe('2026-02-28');
    expect(congThang('2024-01-31', 1)).toBe('2024-02-29');
    expect(congThang('2026-12-15', 1)).toBe('2027-01-15');
    expect(congThang('2024-02-29', 12)).toBe('2025-02-28');
    expect(congThang('2026-01-10', -1)).toBe('2025-12-10');
  });
});
