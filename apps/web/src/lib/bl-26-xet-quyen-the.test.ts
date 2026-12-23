// [2026-12-21 04:00 PM Võ Hoàng] BL-26 — test UAT69: thẻ xét lại quyền theo ghế đang ngồi; thẻ khoá thì không dựng màn, nêu lý do (đóng góp)
import { describe, expect, it } from 'vitest';
import { tuMan, type ManThu as ManHinhDto } from './ghe.fixture';
import { theBiKhoa, xetTheTheoGhe, type GheDto, type NguoiQuyen } from './ghe';

const ghe = (p: Partial<GheDto> & Pick<GheDto, 'id'>): GheDto => ({
  vaiTro: null, vaiTroDonVi: '5', ten: 'Thủ kho', loai: 'vai-tro', phamVi: { kieu: 'warehouse', ma: 'KHO-109', ten: 'Kho 109', chiNhanh: ['K109'] },
  tuNgay: '2026-12-20', denNgay: null, trangThai: 'hieu-luc', lyDo: null, ...p,
});
/** Bình: thủ kho Kho 106 tới 19/12, từ 20/12 thủ kho Kho 109. */
const THU_KHO_109 = ghe({ id: '21' });
const THU_KHO_106_HET = ghe({ id: '20', phamVi: { kieu: 'warehouse', ma: 'KHO-106', ten: 'Kho 106', chiNhanh: ['K106'] }, tuNgay: '2026-07-01', denNgay: '2026-12-19', trangThai: 'het-han' });
const THU_KHO_106_CON = { ...THU_KHO_106_HET, denNgay: null, trangThai: 'hieu-luc' as const };
const VUNG = ghe({ id: '30', ten: 'Kế toán kho miền', phamVi: { kieu: 'org_unit', ma: 'MB', ten: 'Miền Bắc', chiNhanh: ['K106', 'K109'] } });

const nguoi: NguoiQuyen = { permissions: ['catalog:read'], theoChiNhanh: { K106: ['kho:transfer-read', 'kho:transfer-create'], K109: ['kho:transfer-read', 'kho:transfer-create'] } };
const MAN: ManHinhDto[] = [
  { key: 'kho.chuyen-kho', ma: 'KH09', nhom: 'kho', nhan: 'Chuyển kho', duongDan: '/kho/chuyen-kho', thaoTac: { xem: { quyen: 'kho:transfer-read', nhan: 'Xem', loai: 'xem' }, lap: { quyen: 'kho:transfer-create', nhan: 'Lập', loai: 'ghi' } } },
  { key: 'tl.luong', ma: 'TL01', nhom: 'tl', nhan: 'Tiền lương', duongDan: '/tien-luong', thaoTac: { xem: { quyen: 'tl:xem', nhan: 'Xem', loai: 'xem' } } },
];
const nhan = (g: GheDto) => `${g.ten} @ ${g.phamVi.ten}`;
const xet = (o: { the: Parameters<typeof xetTheTheoGhe>[0]['the']; gheNgoi: GheDto; chiNhanh: string; ghe: GheDto[] }) =>
  xetTheTheoGhe({ the: o.the, screens: MAN.map(tuMan), nguoi, gheNgoi: o.gheNgoi, chiNhanh: o.chiNhanh, gheKhac: o.ghe.filter((g) => g.id !== o.gheNgoi.id).map((g) => ({ ghe: g, nhan: nhan(g) })), nhanGheNgoi: nhan(o.gheNgoi) });

describe('BL-26 — thẻ xét lại quyền khi đổi ghế', () => {
  it('UAT69 Bình chuyển sang Kho 109: thẻ mở từ ghế Kho 106 khoá, nêu lý do', () => {
    const [d] = xet({ the: [{ pathname: '/kho/chuyen-kho', label: 'Phiếu CK2600142', moTu: { ghe: '20', nhan: 'Thủ kho @ Kho 106', chiNhanh: 'K106' } }], gheNgoi: THU_KHO_109, chiNhanh: 'K109', ghe: [THU_KHO_109, THU_KHO_106_HET] });
    expect(d!.tinhTrang).toBe('khoa');
    expect(d!.viSao).toEqual({ key: 'bang:ghe.vi_sao.ngoai_pham_vi', args: { cn: 'K106', ghe: 'Thủ kho @ Kho 109' } });
    expect(d!.gheMo).toBeUndefined(); // ghế Kho 106 đã hết hạn: không có ghế nào để đổi sang
    expect(theBiKhoa(d!)).toBe(true); // khoá ⇒ thân thẻ không dựng màn, không tải số liệu
  });

  it('UAT69 còn ghế khác hiệu lực ở chi nhánh của thẻ: khoá, chỉ ra ghế để "Đổi ghế và mở"', () => {
    const [d] = xet({ the: [{ pathname: '/kho/chuyen-kho', label: 'Phiếu CK2600142', moTu: { ghe: '20', nhan: 'Thủ kho @ Kho 106', chiNhanh: 'K106' } }], gheNgoi: THU_KHO_109, chiNhanh: 'K109', ghe: [THU_KHO_109, THU_KHO_106_CON] });
    expect(d!.tinhTrang).toBe('can-ghe-khac');
    expect(d!.gheMo).toMatchObject({ ghe: { id: '20' }, chiNhanh: 'K106' });
    expect(theBiKhoa(d!)).toBe(true);
  });

  it('UAT69 ghế đang ngồi vẫn gồm chi nhánh của thẻ (ghế vùng): không khoá', () => {
    const [d] = xet({ the: [{ pathname: '/kho/chuyen-kho', label: 'Chuyển kho', moTu: { ghe: '20', nhan: 'Thủ kho @ Kho 106', chiNhanh: 'K106' } }], gheNgoi: VUNG, chiNhanh: 'K109', ghe: [VUNG] });
    expect(theBiKhoa(d!)).toBe(false);
    expect(d!.tinhTrang).toBe('dung-tiep');
  });

  it('UAT69 mất quyền xem màn ở chi nhánh đang làm: khoá dù thẻ mở ở cùng chi nhánh', () => {
    const [d] = xet({ the: [{ pathname: '/tien-luong', label: 'Tiền lương', moTu: { ghe: '21', nhan: 'Thủ kho @ Kho 109', chiNhanh: 'K109' } }], gheNgoi: THU_KHO_109, chiNhanh: 'K109', ghe: [THU_KHO_109] });
    expect(d!.tinhTrang).toBe('khoa');
    expect(d!.viSao.key).toBe('bang:ghe.vi_sao.khoa');
    expect(theBiKhoa(d!)).toBe(true);
  });

  it('thẻ nhớ từ trước BL-26 (chưa biết mở từ ghế nào) và còn quyền: không khoá oan', () => {
    const [d] = xet({ the: [{ pathname: '/kho/chuyen-kho', label: 'Chuyển kho' }], gheNgoi: THU_KHO_109, chiNhanh: 'K109', ghe: [THU_KHO_109] });
    expect(theBiKhoa(d!)).toBe(false);
  });

  it('thẻ chỉ còn xem (mất quyền ghi): vẫn mở, không khoá — máy chủ vẫn chặn ghi', () => {
    const chiXem: NguoiQuyen = { permissions: ['catalog:read'], theoChiNhanh: { K109: ['kho:transfer-read'] } };
    const [d] = xetTheTheoGhe({ the: [{ pathname: '/kho/chuyen-kho', label: 'Chuyển kho', moTu: { ghe: '21', nhan: 'x', chiNhanh: 'K109' } }], screens: MAN.map(tuMan), nguoi: chiXem, gheNgoi: THU_KHO_109, chiNhanh: 'K109', gheKhac: [], nhanGheNgoi: 'Thủ kho @ Kho 109' });
    expect(d!.tinhTrang).toBe('chi-xem');
    expect(theBiKhoa(d!)).toBe(false);
  });
});
