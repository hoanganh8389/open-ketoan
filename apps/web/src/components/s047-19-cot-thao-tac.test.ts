// [2026-12-22 04:00 PM Võ Hoàng] S047-19 — lát A: nhận cột thao tác theo cờ / key cho cùng kết quả ghim như so tiêu đề "Chức năng" trước đây, ở mọi bảng đang có (đóng góp)
import { describe, expect, it } from 'vitest';
import { laCotChucNang, type Column } from './DataGrid';
import { cotChoLoi } from './bang-luoi/LuoiLoi';

type C = Column<unknown>;
const cu = (c: C) => c.header === 'Chức năng';
// Cột cuối đang hiện của các bảng thật (quét mã 22/12): key, tiêu đề, có ghim sẵn chưa
const THAT: C[] = [
  { key: 'action', header: 'Chức năng' }, // ChungTuPage MH11
  { key: 'cn', header: 'Chức năng' }, // HangChuaGhep, xuatBang.test
  { key: 'chuc-nang', header: 'Chức năng' }, // PartnersPage
  { key: 'chucNang', header: 'Chức năng', ghim: 'phai' }, // HoaDonNccPage
  { key: '_cn', header: 'Chức năng', ghim: 'phai' }, // BangGon
  { key: 'nut', header: '' }, // IntakeScorePage, LoiHeThongPage, QuyTacHachToanPage… — không ghim
  { key: 'nut', header: 'Chức năng', ghim: 'phai' }, // ChinhSachPage (ghim sẵn)
  { key: 'route', header: 'Chức năng' }, // LoiHeThongPage — cột giữa, không phải cột thao tác
];

describe('S047-19 lát A — cột thao tác của DataGrid', () => {
  it('ở cột cuối đang hiện của các bảng thật, cách ghim giống hệt cách so tiêu đề cũ', () => {
    for (const c of THAT.filter((x) => x.key !== 'route')) {
      const cols: C[] = [{ key: 'ma', header: 'Mã' }, c];
      const ghim = (cols2: C[]) => cotChoLoi(cols2).at(-1)!.ghim;
      const ghimCu = c.ghim ?? (cu(c) ? 'phai' : undefined);
      expect(ghim(cols), c.key).toBe(ghimCu);
    }
  });
  it('dịch tiêu đề (tiếng Anh) không đổi cách ghim', () => {
    for (const c of THAT.filter((x) => x.key !== 'route' && !x.ghim)) {
      const en: C = { ...c, header: c.header ? 'Actions' : '' };
      expect(laCotChucNang(en), c.key).toBe(laCotChucNang(c));
    }
  });
  it('cờ thaoTac thắng key: bảng khai rõ thì theo khai', () => {
    expect(laCotChucNang({ key: 'nut', header: '', thaoTac: true })).toBe(true);
    expect(laCotChucNang({ key: 'cn', header: 'Chi nhánh', thaoTac: false })).toBe(false);
  });
  it('cột route tiêu đề "Chức năng" ở giữa bảng lỗi hệ thống không bị nhận là cột thao tác', () => {
    expect(laCotChucNang({ key: 'route', header: 'Chức năng' })).toBe(false);
  });
});
