// [2026-12-24 09:17 PM kiennt] BL-15 — hồ sơ theo ngày, lịch đổi, ảnh hưởng khi đổi cấp: chữ hiện đúng nguồn, đúng số (đóng góp)
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import type { ReactElement } from 'react';
import { KhoiAnhHuong, type AnhHuong } from './AnhHuongDoiCap';
import { BangHoSo, DanhSachLich, chuLich, chuNguon, duongTI16, type HoSo, type LichDoi } from './HoSoDonVi';

const ve = (x: ReactElement) => renderToStaticMarkup(<MemoryRouter>{x}</MemoryRouter>);
const PT = { code: 'PT', name: 'Phú Thọ' }, VP = { code: 'VP', name: 'Vĩnh Phúc' }, CTY = { code: 'CTY', name: 'Công ty' };
const lich: LichDoi = { code: 'TD', name: 'CH Tam Dương', quanHe: 'cha', tu: 'PT', den: 'VP', ngay: '2027-01-01', nguoi: 'Kiên' };
const hs = (o: Partial<HoSo> = {}): HoSo => ({
  code: 'TD', name: 'CH Tam Dương', date: '2027-01-01', homNay: '2026-12-24', duong: [CTY, VP, { code: 'TD', name: 'CH Tam Dương' }], quanLy: { cha: VP, tu: '2027-01-01', den: null },
  giaVon: { nhom: VP, nguon: 'ke-thua', tuDonVi: VP, hienTai: false, duKien: true }, congNo: { donVi: null, nguon: 'chua-khai', tuDonVi: null, tu: null },
  thue: { mst: '0312345678', nguon: 'ke-thua', tuDonVi: CTY, tu: '1900-01-01' }, lich: [lich], ...o });
const ah = (o: Partial<AnhHuong> = {}): AnhHuong => ({ code: 'SD', ngay: '2027-01-01', soDonVi: 1, chan: null, gioiHan: true, matPhamVi: [], themPhamVi: [], viecMo: { tong: 0, ds: [] }, hangDangDi: { soPhieu: 0, soLuong: 0, ds: [] }, thayDoi: [], ...o });

describe('BL-15 — hồ sơ đơn vị', () => {
  it('UAT25 hiện nơi thuộc từ ngày nào, theo ai; nhóm giá vốn ngày tới ghi là dự kiến', () => {
    const h = ve(<BangHoSo d={hs()} khaiDuoc />);
    for (const x of ['Vĩnh Phúc (VP)', 'Công ty / Vĩnh Phúc / CH Tam Dương', 'từ 01/01/2027', 'dự kiến theo cơ cấu đã lên lịch', 'Theo Công ty (CTY)']) expect(h).toContain(x);
    expect(h).not.toContain('01/01/1900');
    const cu = ve(<BangHoSo d={hs({ date: '2026-01-01', giaVon: { nhom: PT, nguon: 'tai-cho', tuDonVi: null, hienTai: true, duKien: false } })} khaiDuoc />);
    expect(cu).toContain('chưa lưu nhóm giá vốn theo ngày');
  });
  it('UAT27 chưa khai đơn vị công nợ: có đường mở danh sách chưa khai, chỉ với người khai được', () => {
    expect(ve(<BangHoSo d={hs()} khaiDuoc />)).toContain(duongTI16('2027-01-01').replace('&', '&amp;'));
    expect(ve(<BangHoSo d={hs()} khaiDuoc={false} />)).not.toContain('don-vi-cong-no');
    expect(chuNguon('khong-thuoc', null)).not.toBe(chuNguon('chua-khai', null));
  });
  it('lịch đổi: đọc được từ đâu sang đâu; người chỉ xem không có nút huỷ', () => {
    expect(chuLich(lich)).toBe('Từ 01/01/2027 đổi nơi thuộc: PT → VP');
    expect(chuLich({ ...lich, den: null })).toContain('cấp cao nhất');
    expect(chuLich({ ...lich, quanHe: 'mst', tu: null, den: '0312345678-001' })).toBe('Từ 01/01/2027 đổi mã số thuế: trống → 0312345678-001');
    expect(ve(<DanhSachLich ds={[lich]} canWrite onHuy={() => undefined} dangHuy={false} />)).toContain('Huỷ lịch');
    expect(ve(<DanhSachLich ds={[lich]} canWrite={false} onHuy={() => undefined} dangHuy={false} />)).not.toContain('Huỷ lịch');
  });
});

describe('BL-15 — ảnh hưởng khi đổi cấp', () => {
  it('UAT26 nêu người hết quyền, phiếu và số hàng đang đi, lý do không đổi được', () => {
    const an = { ten: 'An', vaiTro: 'Quản lý vùng', tai: 'Phú Thọ', hanChe: false };
    const h = ve(<KhoiAnhHuong d={ah({ chan: 'chọn ngày hiệu lực là mùng 1', matPhamVi: [an], hangDangDi: { soPhieu: 1, soLuong: 1037, ds: [{ docNo: 'CK01', ngay: '2026-12-24', tu: 'KPT', den: 'SD', soLuong: 1037 }] } })} />);
    for (const x of ['1 người hết quyền', 'An · Quản lý vùng, gán tại Phú Thọ', '1 phiếu chuyển kho chưa nhận đủ, còn 1.037', 'CK01 ngày 24/12/2026 · KPT → SD', 'mùng 1', 'đơn vị tại ngày xuất']) expect(h).toContain(x);
    expect(h).not.toContain('có thêm quyền');
  });
  it('không ảnh hưởng gì thì nói rõ; giới hạn đang tắt thì nói chưa ai bị chặn; danh sách bị cắt thì báo còn bao nhiêu', () => {
    expect(ve(<KhoiAnhHuong d={ah()} />)).toContain('Không đổi quyền');
    expect(ve(<KhoiAnhHuong d={ah({ gioiHan: false, matPhamVi: [{ ten: 'An', vaiTro: 'QL', tai: 'PT', hanChe: false }] })} />)).toContain('đang tắt');
    expect(ve(<KhoiAnhHuong d={ah({ viecMo: { tong: 250, ds: [{ docNo: 'CK01', action: 'Nhận hàng', branchCode: 'SD', path: '/' }] } })} />)).toContain('và 249 dòng nữa');
  });
});
