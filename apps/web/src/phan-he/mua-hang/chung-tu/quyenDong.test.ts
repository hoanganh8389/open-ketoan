// [2026-12-16 09:05 AM Võ Hoàng] PHASE-047 MH-12 — test quyền thao tác dòng MH11 (đóng góp)
import { describe, expect, it } from 'vitest';
import { nutChinh, nutPhu, type QuyenMH11 } from './quyenDong';

const du: QuyenMH11 = { them: true, sua: true, duyet: true, boDuyet: true, huy: true, traTien: true };
const xem: QuyenMH11 = { them: false, sua: false, duyet: false, boDuyet: false, huy: false, traTien: false };
const nhap = { kind: 'receipt', status: 'draft', lapNhap: false, traDuoc: false };

describe('MH-12 — nút chính theo quyền', () => {
  it('đủ quyền: giữ hành vi cũ (Lập phiếu nhập > Trả tiền > Xem phiếu đã ghi / huỷ > Sửa)', () => {
    expect(nutChinh({ ...nhap, kind: 'order', status: 'approved', lapNhap: true }, du)).toBe('lap-nhap');
    expect(nutChinh({ ...nhap, status: 'approved', traDuoc: true }, du)).toBe('tra-tien');
    expect(nutChinh({ ...nhap, status: 'approved' }, du)).toBe('xem');
    expect(nutChinh({ ...nhap, status: 'cancelled' }, du)).toBe('xem');
    expect(nutChinh(nhap, du)).toBe('sua');
    expect(nutChinh({ ...nhap, status: 'pending_approval' }, du)).toBe('sua');
  });
  it('chỉ quyền xem: mọi dòng chỉ còn Xem', () => {
    expect(nutChinh({ ...nhap, kind: 'order', status: 'approved', lapNhap: true }, xem)).toBe('xem');
    expect(nutChinh({ ...nhap, status: 'approved', traDuoc: true }, xem)).toBe('xem');
    expect(nutChinh(nhap, xem)).toBe('xem');
  });
  it('thiếu đúng một quyền thì chỉ việc đó lùi về Xem', () => {
    expect(nutChinh(nhap, { ...du, sua: false })).toBe('xem');
    expect(nutChinh({ ...nhap, status: 'approved', traDuoc: true }, { ...du, traTien: false })).toBe('xem');
    expect(nutChinh({ ...nhap, kind: 'order', status: 'approved', lapNhap: true }, { ...du, them: false })).toBe('xem');
  });
});

describe('MH-12 — nút phụ và hàng loạt theo quyền', () => {
  // [2026-12-30 11:02 AM Nguyễn Văn Thủy] VFER-D1 — không còn Huỷ: nút xoá chỉ khi chưa duyệt cuối; đã ghi sổ chỉ Lập điều chỉnh (đóng góp)
  it('đủ quyền: nháp Ghi sổ / Xoá; đã ghi sổ chỉ Lập điều chỉnh (không huỷ, không xoá)', () => {
    expect(nutPhu(nhap, du)).toEqual({ nhanBan: true, ghiSo: true, dieuChinh: false, huy: true });
    expect(nutPhu({ kind: 'receipt', status: 'approved' }, du)).toEqual({ nhanBan: true, ghiSo: false, dieuChinh: true, huy: false });
    expect(nutPhu({ kind: 'order', status: 'approved' }, du).dieuChinh).toBe(false);
    expect(nutPhu({ kind: 'payment', status: 'draft' }, du).nhanBan).toBe(false);
    expect(nutPhu({ kind: 'receipt', status: 'cancelled' }, du).huy).toBe(false);
  });
  it('phiếu đang / đã được điều chỉnh', () => {
    expect(nutPhu({ kind: 'receipt', status: 'approved', adjustedBy: { posted: false } }, du)).toEqual({ nhanBan: true, ghiSo: false, dieuChinh: false, huy: false });
    expect(nutPhu({ kind: 'receipt', status: 'cancelled', adjustedBy: { posted: true } }, du).dieuChinh).toBe(false);
  });
  it('chỉ quyền xem: không nút ghi nào', () => {
    expect(nutPhu(nhap, xem)).toEqual({ nhanBan: false, ghiSo: false, dieuChinh: false, huy: false });
    expect(nutPhu({ kind: 'receipt', status: 'approved' }, xem)).toEqual({ nhanBan: false, ghiSo: false, dieuChinh: false, huy: false });
  });
  it('mỗi quyền gác đúng một nút', () => {
    expect(nutPhu(nhap, { ...du, duyet: false })).toEqual({ nhanBan: true, ghiSo: false, dieuChinh: false, huy: true });
    expect(nutPhu(nhap, { ...du, huy: false }).huy).toBe(false);
    expect(nutPhu(nhap, { ...du, them: false }).nhanBan).toBe(false);
    expect(nutPhu({ kind: 'receipt', status: 'approved' }, { ...du, sua: false }).dieuChinh).toBe(false);
  });
});
