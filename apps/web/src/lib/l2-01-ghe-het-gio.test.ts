// [2026-12-22 11:25 AM Võ Hoàng] L2-01 — test UAT63 + EX10: ghế uỷ quyền hết giờ thì tự rời về ghế kế toán chi nhánh, có thông báo; thẻ còn xem được thành "Chỉ xem" (đóng góp)
import { describe, expect, it, vi } from 'vitest';
import { tuMan, type ManThu as ManHinhDto } from './ghe.fixture';
import { apGioHet, coGheVuaHet, denLucCoGio, gheDangNgoi, gioHetGanNhat, gioHetGhe, gioMayChu, henGioHet, NGAY_MS, roiGhe, thongBaoRoiGhe, xetTheTheoGhe, type GheDto, type NguoiQuyen } from './ghe';

const ghe = (p: Partial<GheDto> & Pick<GheDto, 'id'>): GheDto => ({
  vaiTro: 'accountant', vaiTroDonVi: null, ten: null, loai: 'vai-tro', phamVi: { kieu: 'branch', ma: 'CNPT', ten: 'CN Phú Thọ', chiNhanh: ['CNPT'] },
  tuNgay: '2026-12-01', denNgay: null, trangThai: 'hieu-luc', lyDo: null, ...p,
});
/** Hà: vai trò chính Người xem; Kế toán chi nhánh @ CN Phú Thọ (không đặt ngày hết); Quản lý chi nhánh @ CN Phú Thọ uỷ quyền tới hết 19/12. */
const CHINH = ghe({ id: 'chinh', vaiTro: 'viewer', phamVi: { kieu: 'tenant', ma: null, ten: null, chiNhanh: null }, tuNgay: null });
const KE_TOAN_CN = ghe({ id: '11', ten: 'Kế toán chi nhánh' });
const QUAN_LY_UQ = ghe({ id: '12', vaiTro: null, vaiTroDonVi: '7', ten: 'Quản lý chi nhánh', tuNgay: '2026-12-19', denNgay: '2026-12-19' });
const DS = [CHINH, KE_TOAN_CN, QUAN_LY_UQ];
/** 00:00 ngày 20/12/2026 giờ Việt Nam. */
const NUA_DEM_20 = Date.parse('2026-12-20T00:00:00+07:00');
const nhan = (g: GheDto) => `${g.ten ?? g.vaiTro} @ ${g.phamVi.ten ?? 'cả đơn vị'}`;

describe('L2-01 — giờ hết của ghế', () => {
  it('UAT63 lõi chưa có giờ phút: giờ hết = 00:00 giờ Việt Nam ngày sau "đến ngày"', () => {
    expect(gioHetGhe(QUAN_LY_UQ)).toBe(NUA_DEM_20);
    expect(gioHetGhe(KE_TOAN_CN)).toBeNull(); // không đặt ngày hết: không bao giờ tự rời
    expect(gioHetGhe(CHINH)).toBeNull();
  });

  it('UAT63 máy chủ trả giờ phút (lõi 0.9.9, `denLuc`): dùng đúng giờ đó, không theo ngày', () => {
    expect(gioHetGhe({ ...QUAN_LY_UQ, denLuc: '2026-12-19T18:00:00+07:00' })).toBe(Date.parse('2026-12-19T18:00:00+07:00'));
  });

  it('UAT63 thanh trên nêu giờ hết: có giờ phút thật thì nêu giờ, chỉ có ngày thì nêu ngày', () => {
    expect(denLucCoGio({ ...QUAN_LY_UQ, denLuc: '2026-12-19T18:00:00+07:00' })).toBe(true);
    expect(denLucCoGio({ ...QUAN_LY_UQ, denLuc: new Date(NUA_DEM_20).toISOString() })).toBe(false); // máy chủ 0.9.8: 00:00 ngày sau
    expect(denLucCoGio(QUAN_LY_UQ)).toBe(false);
  });

  it('UAT63 giờ bây giờ lấy theo máy chủ, không tin đồng hồ máy: chỉ cộng thời gian đã trôi trên máy kể từ lúc nhận', () => {
    const nhanLuc = Date.parse('2030-01-01T00:00:00Z'); // đồng hồ máy lệch hẳn 3 năm
    expect(gioMayChu('2026-12-19T17:59:00+07:00', nhanLuc, nhanLuc + 30_000)).toBe(Date.parse('2026-12-19T17:59:30+07:00'));
    expect(gioMayChu(undefined, nhanLuc, nhanLuc + 5)).toBe(nhanLuc + 5); // máy chủ cũ không trả giờ: đành dùng giờ máy
  });

  it('UAT63 giờ hết gần nhất trong các ghế đang hiệu lực (ghế đã hết hạn, ghế không hạn không tính)', () => {
    expect(gioHetGanNhat(DS)).toBe(NUA_DEM_20);
    expect(gioHetGanNhat([CHINH, KE_TOAN_CN])).toBeNull();
    expect(gioHetGanNhat([{ ...QUAN_LY_UQ, trangThai: 'het-han' }])).toBeNull();
  });
});

describe('L2-01 — bộ hẹn giờ theo mẫu watchEnd của lõi', () => {
  it('UAT63 tới giờ hết (+250 ms) thì gọi, không sớm hơn', () => {
    vi.useFakeTimers();
    try {
      const het = vi.fn();
      henGioHet(5_000, het);
      vi.advanceTimersByTime(5_000);
      expect(het).not.toHaveBeenCalled();
      vi.advanceTimersByTime(250);
      expect(het).toHaveBeenCalledTimes(1);
    } finally { vi.useRealTimers(); }
  });

  it('UAT63 chờ lâu chia từng ngày (bộ hẹn giờ trình duyệt không giữ được nhiều ngày)', () => {
    const goi: number[] = [];
    const het = vi.fn();
    const hang: (() => void)[] = [];
    henGioHet(2.5 * NGAY_MS, het, { set: (fn, ms) => { goi.push(ms); hang.push(fn); return hang.length; }, clear: () => undefined });
    while (hang.length) hang.shift()!();
    expect(goi).toEqual([NGAY_MS, NGAY_MS, 0.5 * NGAY_MS + 250]);
    expect(het).toHaveBeenCalledTimes(1);
  });

  it('UAT63 đã quá giờ (máy ngủ, mở lại) thì gọi ngay; huỷ rồi thì không gọi', () => {
    vi.useFakeTimers();
    try {
      const het = vi.fn();
      henGioHet(-60_000, het);
      vi.advanceTimersByTime(250);
      expect(het).toHaveBeenCalledTimes(1);
      const het2 = vi.fn();
      const huy = henGioHet(1_000, het2);
      huy();
      vi.advanceTimersByTime(NGAY_MS);
      expect(het2).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); }
  });
});

describe('L2-01 — tự rời ghế, thông báo, nút duyệt (UAT63, EX10)', () => {
  it('UAT63 10:00 ngồi ghế uỷ quyền; tới giờ hết ghế đó thành hết hạn, tự về ghế kế toán chi nhánh', () => {
    expect(gheDangNgoi(DS, 'CNPT', '12')?.id).toBe('12');
    const truocGio = apGioHet(DS, NUA_DEM_20 - 1);
    expect(truocGio).toBe(DS); // chưa tới giờ: không đổi gì
    const sauGio = apGioHet(DS, NUA_DEM_20);
    expect(sauGio.find((g) => g.id === '12')!.trangThai).toBe('het-han');
    expect(gheDangNgoi(sauGio, 'CNPT', '12')?.id).toBe('11');
  });

  it('UAT63 nhận ra lần tự rời ghế để báo; tự đổi ghế bằng tay thì không báo', () => {
    const sauGio = apGioHet(DS, NUA_DEM_20);
    expect(roiGhe(QUAN_LY_UQ, KE_TOAN_CN, sauGio)).toEqual({ cu: sauGio.find((g) => g.id === '12'), moi: KE_TOAN_CN });
    expect(roiGhe(QUAN_LY_UQ, KE_TOAN_CN, DS)).toBeNull(); // ghế cũ còn hiệu lực: người dùng tự đổi
    expect(roiGhe(undefined, KE_TOAN_CN, sauGio)).toBeNull(); // lần tải đầu
    expect(roiGhe(QUAN_LY_UQ, KE_TOAN_CN, [CHINH, KE_TOAN_CN])).toBeNull(); // ghế cũ không còn trong danh sách (người khác đăng nhập)
  });

  it('UAT63 thông báo nêu ghế cũ, giờ hết, ghế mới; phiếu dở vẫn còn', () => {
    const sauGio = apGioHet(DS, NUA_DEM_20);
    const r = roiGhe(QUAN_LY_UQ, KE_TOAN_CN, sauGio)!;
    expect(thongBaoRoiGhe(r, nhan, NUA_DEM_20 + 400)).toEqual({ key: 'bang:ghe.roi.bao', args: { cu: 'Quản lý chi nhánh @ CN Phú Thọ', gio: '20/12/2026 00:00', moi: 'Kế toán chi nhánh @ CN Phú Thọ' } });
    // Ghế bị thu hồi (không có giờ hết): nêu giờ phát hiện
    expect(thongBaoRoiGhe({ cu: { ...KE_TOAN_CN, trangThai: 'thu-hoi' }, moi: CHINH }, nhan, Date.parse('2026-12-19T10:05:00+07:00')).args!.gio).toBe('19/12/2026 10:05');
  });

  it('EX10 ghế vừa hết thì nạp lại quyền (ẩn nút duyệt); không đổi thì không nạp', () => {
    expect(coGheVuaHet(DS, apGioHet(DS, NUA_DEM_20))).toBe(true);
    expect(coGheVuaHet(DS, DS)).toBe(false);
    expect(coGheVuaHet(DS, DS.filter((g) => g.id !== '12'))).toBe(true); // máy chủ không còn trả ghế đó
  });

  it('EX10 thẻ duyệt mở từ ghế uỷ quyền: còn quyền xem ⇒ "Chỉ xem", mất quyền xem ⇒ khoá', () => {
    const MAN: ManHinhDto[] = [
      { key: 'kho.chuyen-kho', ma: 'KH09', nhom: 'kho', nhan: 'Chuyển kho', duongDan: '/kho/chuyen-kho', thaoTac: { xem: { quyen: 'kho:transfer-read', nhan: 'Xem', loai: 'xem' }, duyet: { quyen: 'kho:chuyen-kho-duyet', nhan: 'Duyệt', loai: 'ghi' } } },
      { key: 'cong-no.noi-bo', ma: 'M10', nhom: 'cn', nhan: 'Công nợ nội bộ', duongDan: '/cong-no/noi-bo', thaoTac: { xem: { quyen: 'cong-no:noi-bo-xem', nhan: 'Xem', loai: 'xem' } } },
    ];
    // Sau khi nạp lại quyền: ghế kế toán chi nhánh chỉ xem được Chuyển kho, không duyệt; không xem được Công nợ nội bộ.
    const nguoi: NguoiQuyen = { permissions: ['catalog:read'], theoChiNhanh: { CNPT: ['kho:transfer-read'] } };
    const moTu = { ghe: '12', nhan: 'Quản lý chi nhánh @ CN Phú Thọ', chiNhanh: 'CNPT' };
    const sauGio = apGioHet(DS, NUA_DEM_20);
    const [duyet, congNo] = xetTheTheoGhe({
      the: [{ pathname: '/kho/chuyen-kho', label: 'Duyệt CK2600142', moTu }, { pathname: '/cong-no/noi-bo', label: 'Công nợ nội bộ', moTu }],
      screens: MAN.map(tuMan), nguoi, gheNgoi: KE_TOAN_CN, nhanGheNgoi: nhan(KE_TOAN_CN), chiNhanh: 'CNPT',
      gheKhac: sauGio.filter((g) => g.id !== '11').map((g) => ({ ghe: g, nhan: nhan(g) })),
    });
    expect(duyet!.tinhTrang).toBe('chi-xem');
    expect(congNo!.tinhTrang).toBe('khoa');
    expect(congNo!.gheMo).toBeUndefined(); // ghế uỷ quyền đã hết: không gợi ý đổi về ghế đó
  });
});
