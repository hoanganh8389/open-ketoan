// [2026-12-21 03:50 PM Võ Hoàng] BL-23 — test UAT66 (ghế không dùng được: hiện, có lý do, không chọn được) và UAT67 (tình trạng từng thẻ trước khi đổi ghế) (đóng góp)
import { describe, expect, it } from 'vitest';
import { tuMan, type ManThu as ManHinhDto } from './ghe.fixture';
import { gheChonDuoc, gheDangNgoi, quyenTai, tinhTrangThe, type GheDto, type NguoiQuyen } from './ghe';

const ghe = (p: Partial<GheDto> & Pick<GheDto, 'id' | 'trangThai'>): GheDto => ({
  vaiTro: 'accountant', vaiTroDonVi: null, ten: null, loai: 'vai-tro', phamVi: { kieu: 'branch', ma: 'CN02', ten: 'CN Phú Thọ', chiNhanh: ['CN02'] },
  tuNgay: '2026-07-01', denNgay: null, lyDo: null, ...p,
});
const CHINH = ghe({ id: 'chinh', vaiTro: 'viewer', phamVi: { kieu: 'tenant', ma: null, ten: null, chiNhanh: null }, trangThai: 'hieu-luc', tuNgay: null });
const KT_CN02 = ghe({ id: '11', trangThai: 'hieu-luc' });
const DUYET_CN03 = ghe({ id: '12', vaiTro: null, ten: 'Duyệt thay', phamVi: { kieu: 'branch', ma: 'CN03', ten: 'CN Lâm Thao', chiNhanh: ['CN03'] }, trangThai: 'hieu-luc' });

/** Người xem toàn đơn vị; Kế toán ở CN02 (lập, sửa phiếu chuyển kho); Duyệt thay ở CN03 (xem + duyệt công nợ); CN02 bị Cấm huỷ. */
const nguoi: NguoiQuyen = {
  permissions: ['catalog:read', 'kho:transfer-read'],
  theoChiNhanh: { CN02: ['kho:transfer-create', 'kho:transfer-update', 'kho:transfer-cancel', 'cong-no:xem'], CN03: ['cong-no:xem', 'cong-no:duyet'] },
  camTheoChiNhanh: { CN02: ['kho:*-cancel'] },
};
const man = (duongDan: string, key: string, thaoTac: Record<string, [string, 'xem' | 'ghi' | 'huy' | 'xuat']>): ManHinhDto =>
  ({ key, ma: key, nhom: 'thu', nhan: key, duongDan, thaoTac: Object.fromEntries(Object.entries(thaoTac).map(([k, [quyen, loai]]) => [k, { quyen, nhan: ({ lap: 'Lập', sua: 'Sửa' } as Record<string, string>)[k] ?? k, loai }])) });
const MAN: ManHinhDto[] = [
  man('/kho/chuyen-kho', 'kho.chuyen-kho', { xem: ['kho:transfer-read', 'xem'], lap: ['kho:transfer-create', 'ghi'], sua: ['kho:transfer-update', 'ghi'] }),
  man('/cong-no/noi-bo', 'cong-no.noi-bo', { xem: ['cong-no:xem', 'xem'], duyet: ['cong-no:duyet', 'ghi'] }),
  man('/danh-muc/hang', 'dm.hang', { xem: ['catalog:read', 'xem'] }),
];
const THE = [
  { pathname: '/kho/chuyen-kho', label: 'Chuyển kho' },
  { pathname: '/cong-no/noi-bo', label: 'Công nợ nội bộ' },
  { pathname: '/danh-muc/hang', label: 'Mặt hàng' },
  { pathname: '/tien-ich/la', label: 'Màn chưa đăng ký' },
];

describe('BL-23 — ghế', () => {
  it('UAT66 ghế hết hạn, chưa tới ngày, thu hồi, vai trò ngừng: không chọn được, có lý do', () => {
    for (const [trangThai, lyDo] of [['het-han', null], ['chua-toi', null], ['thu-hoi', 'Chuyển công tác'], ['vai-tro-ngung', null]] as const) {
      const g = ghe({ id: 'x', trangThai, lyDo, denNgay: '2026-12-19', tuNgay: '2026-12-24' });
      const r = gheChonDuoc(g);
      expect(r.duoc, trangThai).toBe(false);
      expect(r.lyDo?.key, trangThai).toBe(`bang:ghe.ly_do.${trangThai.replace(/-/g, '_')}`);
    }
    expect(gheChonDuoc(ghe({ id: 'x', trangThai: 'thu-hoi', lyDo: 'Chuyển công tác' })).lyDo?.args).toMatchObject({ ly_do: 'Chuyển công tác' });
    expect(gheChonDuoc(KT_CN02)).toEqual({ duoc: true });
    expect(gheChonDuoc(ghe({ id: 'h', loai: 'han-che', trangThai: 'hieu-luc' })).duoc).toBe(false); // vai trò Hạn chế chỉ trừ quyền, không phải ghế để ngồi
  });

  it('ghế đang ngồi: ghế đã chọn nếu còn hiệu lực và gồm chi nhánh đang làm; không thì ghế theo chi nhánh; không có thì vai trò chính', () => {
    const ds = [CHINH, KT_CN02, DUYET_CN03];
    expect(gheDangNgoi(ds, 'CN03', '12')?.id).toBe('12');
    expect(gheDangNgoi(ds, 'CN02', '12')?.id).toBe('11'); // ghế đã chọn không gồm CN02
    expect(gheDangNgoi(ds, 'CN01', '')?.id).toBe('chinh');
    expect(gheDangNgoi([CHINH, { ...KT_CN02, trangThai: 'het-han' }], 'CN02', '11')?.id).toBe('chinh');
  });

  it('quyền tại chi nhánh = toàn đơn vị + thêm tại chi nhánh − Cấm tại chi nhánh (cùng công thức can())', () => {
    expect(quyenTai(nguoi, 'CN02')('kho:transfer-create')).toBe(true);
    expect(quyenTai(nguoi, 'CN02')('kho:transfer-cancel')).toBe(false); // Cấm thắng
    expect(quyenTai(nguoi, 'CN03')('kho:transfer-create')).toBe(false);
    expect(quyenTai(nguoi, '')('catalog:read')).toBe(true);
  });

  it('UAT67 trước khi chuyển CN02 → CN03, từng thẻ: dùng tiếp, chỉ xem, cần ghế khác, khoá', () => {
    const kq = tinhTrangThe({ the: THE, screens: MAN.map(tuMan), nguoi, chiNhanhDich: 'CN03', gheKhac: [{ ghe: KT_CN02, nhan: 'Kế toán @ CN Phú Thọ' }] });
    const tt = Object.fromEntries(kq.map((x) => [x.pathname, x.tinhTrang]));
    expect(tt).toEqual({
      '/kho/chuyen-kho': 'chi-xem',        // CN03 còn xem (toàn đơn vị), mất lập / sửa
      '/cong-no/noi-bo': 'dung-tiep',      // CN03 xem + duyệt
      '/danh-muc/hang': 'dung-tiep',
      '/tien-ich/la': 'dung-tiep',         // màn chưa đăng ký quyền: không biết trước, máy chủ vẫn chặn
    });
    expect(kq.find((x) => x.pathname === '/kho/chuyen-kho')!.viSao).toMatchObject({ key: 'bang:ghe.vi_sao.mat_ghi', args: { thao_tac: 'Lập, Sửa' } });
    expect(kq.find((x) => x.pathname === '/tien-ich/la')!.viSao.key).toBe('bang:ghe.vi_sao.chua_dang_ky');
  });

  it('UAT67 chuyển CN03 → CN01: thẻ chỉ có ở ghế khác thì "cần ghế khác" (nêu ghế), không ghế nào có thì "khoá"', () => {
    const kq = tinhTrangThe({ the: THE, screens: MAN.map(tuMan), nguoi, chiNhanhDich: 'CN01', gheKhac: [{ ghe: DUYET_CN03, nhan: 'Duyệt thay @ CN Lâm Thao' }] });
    const cn = kq.find((x) => x.pathname === '/cong-no/noi-bo')!;
    expect(cn.tinhTrang).toBe('can-ghe-khac');
    expect(cn.viSao).toMatchObject({ key: 'bang:ghe.vi_sao.can_ghe_khac', args: { ghe: 'Duyệt thay @ CN Lâm Thao' } });
    const khongAi = tinhTrangThe({ the: THE, screens: MAN.map(tuMan), nguoi, chiNhanhDich: 'CN01', gheKhac: [] }).find((x) => x.pathname === '/cong-no/noi-bo')!;
    expect(khongAi.tinhTrang).toBe('khoa');
    expect(khongAi.viSao.key).toBe('bang:ghe.vi_sao.khoa');
  });

  it('UAT67 sau khi chuyển, tình trạng đúng như đã báo: báo trước cho CN03 trùng quyền thật ở CN03', () => {
    const truoc = tinhTrangThe({ the: THE, screens: MAN.map(tuMan), nguoi, chiNhanhDich: 'CN03', gheKhac: [] });
    const coThat = quyenTai(nguoi, 'CN03');
    for (const x of truoc) {
      const m = MAN.find((y) => y.duongDan === x.pathname);
      if (!m) continue;
      const xem = coThat(m.thaoTac.xem!.quyen), ghi = Object.values(m.thaoTac).filter((a) => a.loai !== 'xem').map((a) => coThat(a.quyen));
      const that = !xem ? 'khoa' : ghi.length && ghi.every((g) => !g) ? 'chi-xem' : 'dung-tiep';
      expect(x.tinhTrang, x.pathname).toBe(that);
    }
  });
});
