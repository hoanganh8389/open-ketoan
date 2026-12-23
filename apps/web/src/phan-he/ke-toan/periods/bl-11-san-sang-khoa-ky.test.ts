// [2026-12-22 11:30 AM kiennt] BL-11 — test UAT56 phía màn ACC2: đơn vị bị chặn nêu đúng việc, nút khoá tắt có lý do (đóng góp)
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { lyDoKhongKhoa, locTrangThai, tomTat, type DonViSanSang, type SanSangKy } from './san-sang-khoa-ky';
import { BangSanSang } from './SanSangKhoaKy';

const PT: DonViSanSang = {
  code: 'PT', name: 'CN Phú Thọ', unit: 'DV-PT', status: 'bi_chan',
  blockers: [{ key: 'capLech', label: 'Cặp nội bộ lệch thật', detail: 'với DV-HO: 1 chứng từ lệch, 10.000.000', link: '/app/tra-cuu/kiem-soat-noi-bo?the=cap&chiLech=1' }],
  warnings: [], unknown: [{ key: 'hoSo', label: 'Hồ sơ ngoại lệ', detail: 'Chưa có nguồn: hồ sơ ngoại lệ chưa làm (BL-05)', link: '' }],
};
const NA: DonViSanSang = {
  code: 'NA', name: 'CN Nghệ An', unit: 'DV-NA', status: 'khoa_duoc', blockers: [],
  warnings: [{ key: 'benKiaChuaKhoa', label: 'Bên kia chưa khoá', detail: 'Còn số nội bộ với DV-HO chưa khoá kỳ', link: '' }], unknown: [],
};
const HO: DonViSanSang = { ...NA, code: 'HO', name: 'Văn phòng', unit: 'DV-HO', status: 'da_khoa', warnings: [] };
const DATA: SanSangKy = { year: 2026, month: 11, units: [PT, NA, HO], totals: { blocked: 1, ready: 1, locked: 1 } };

describe('BL-11 — khối "Đơn vị nào khoá được kỳ" (ACC2)', () => {
  it('UAT56 lý do nút Khoá: Phú Thọ bị chặn nêu việc; Nghệ An bấm được; người không có quyền khoá bị từ chối', () => {
    expect(lyDoKhongKhoa(PT, true, true)).toBe('Còn việc chặn: Cặp nội bộ lệch thật');
    expect(lyDoKhongKhoa(NA, true, true)).toBeNull();
    expect(lyDoKhongKhoa(NA, false, true)).toContain('kế toán trưởng');
    expect(lyDoKhongKhoa(HO, true, true)).toBe('Đơn vị đã khoá kỳ này');
    expect(lyDoKhongKhoa(NA, true, false)).toContain('kiểm chuẩn');
  });

  it('UAT56 lọc theo trạng thái, tìm theo mã / tên; câu tóm tắt', () => {
    expect(locTrangThai(DATA.units, 'bi_chan').map((u) => u.code)).toEqual(['PT']);
    expect(locTrangThai(DATA.units, 'tat_ca', 'nghệ').map((u) => u.code)).toEqual(['NA']);
    expect(tomTat(DATA.totals)).toBe('1 đơn vị khoá được · 1 bị chặn · 1 đã khoá');
  });

  it('UAT56 bảng mở sẵn ở "Bị chặn", hiện đúng việc chặn, liên kết xử lý và mục chưa có nguồn', () => {
    const html = renderToStaticMarkup(createElement(BangSanSang, { data: DATA, coQuyen: true, gateReady: true, dangKhoa: null, onKhoa: () => {} }));
    expect(html).toContain('CN Phú Thọ');
    expect(html).toContain('Bị chặn');
    expect(html).toContain('Cặp nội bộ lệch thật');
    expect(html).toContain('với DV-HO');
    expect(html).toContain('kiem-soat-noi-bo?the=cap&amp;chiLech=1');
    expect(html).toContain('Chưa có nguồn');
    expect(html).not.toContain('CN Nghệ An'); // đang lọc "Bị chặn"
    expect(html).toContain('title="Còn việc chặn: Cặp nội bộ lệch thật"');
  });
});
