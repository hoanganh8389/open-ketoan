// [2026-12-21 11:35 PM Nguyễn Văn Thủy] HT12-CHUAN — test bảng quyền (đóng góp)
// [2026-12-30 02:42 PM Nguyễn Văn Thủy] APPROVAL-FLOW — bảng phẳng 7 cột: action = cột, việc riêng là dòng con (đóng góp)
/** Bảng quyền dựng từ tệp quyền. Dữ liệu giả. */
import { describe, expect, it } from 'vitest';
import { COT_CHUAN, dungBangQuyen, khoaCot, khoaDong, khoaKhoi, KHOI_BAO_CAO, KHOI_KHAC, trangThai } from '../web/lib/bang-quyen';
import { tuDanhMuc } from '../web/lib/permission-rows';
import type { MatrixPermission } from '../web/lib/matrix';

const q = (key: string, action: string, label: string) => ({ key, action, label, risk: 'low' });
const files = [
  { module: 'kho', label: 'Kho', groups: [{ key: 'transfer', label: 'Phiếu chuyển kho', permissions: [
    q('kho:transfer-read', 'read', 'Xem phiếu chuyển kho'), q('kho:transfer-create', 'create', 'Lập phiếu chuyển kho'), q('kho:transfer-cancel', 'delete', 'Huỷ phiếu chuyển kho'),
    q('kho:transfer-receive', 'approve', 'Nhận hàng'), q('kho:transfer-approve-issue', 'approve', 'Duyệt xuất')] }] },
  { module: 'mua-hang', label: 'Mua hàng', groups: [{ key: 'receipt', label: 'Phiếu nhập mua', permissions: [
    q('mua-hang:receipt-confirm', 'approve', 'Duyệt cấp 1'), q('mua-hang:receipt-post', 'approve', 'Duyệt cuối, ghi sổ')] }] },
  { module: 'ke-toan', label: 'Kế toán', groups: [{ key: 'report-general-ledger', label: 'Sổ cái', permissions: [
    q('ke-toan:report-general-ledger-read', 'read', 'Xem'), q('ke-toan:report-general-ledger-print', 'print', 'In'), q('ke-toan:report-general-ledger-export', 'export', 'Xuất')] }] },
];
const perms: MatrixPermission[] = [...files.flatMap((f) => f.groups.flatMap((g) => g.permissions.map((p) => ({ key: p.key, label: p.label, module: f.module, risk: 'low' as const, resource: null, operation: null })))),
  { key: 'pos:ca-mo', label: 'Mở ca', module: 'pos', risk: 'low', resource: null, operation: null }];
const { dong } = tuDanhMuc(files);

describe('dungBangQuyen', () => {
  const bang = dungBangQuyen(dong, perms);
  const kho = bang.find((k) => k.nhan === 'Kho')!;

  it('mọi khối đủ 7 cột cố định', () => {
    expect(kho.cot.map((c) => c.label)).toEqual(['Xem', 'Thêm', 'Sửa', 'Xoá', 'Duyệt', 'In', 'Xuất']);
    expect(COT_CHUAN).toHaveLength(7);
  });

  it('dòng chính + việc riêng thành dòng con, tick đúng cột của action', () => {
    expect(kho.dong.map((d) => [d.con ?? false, d.nhan, Object.keys(d.o).join(',')])).toEqual([
      [false, 'Phiếu chuyển kho', 'read,create,delete'], [true, 'Nhận hàng', 'approve'], [true, 'Duyệt xuất', 'approve']]);
  });

  it('nhóm toàn việc riêng: dòng chính chỉ có tên, các cấp duyệt là dòng con', () => {
    const mua = bang.find((k) => k.nhan === 'Mua hàng')!;
    expect(mua.dong.map((d) => [d.tieuDe ?? false, d.con ?? false, d.nhan])).toEqual([[true, false, 'Phiếu nhập mua'], [false, true, 'Duyệt cấp 1'], [false, true, 'Duyệt cuối, ghi sổ']]);
  });

  it('báo cáo gom thành cây; quyền chưa khai vào Quyền khác', () => {
    const bc = bang.find((k) => k.nhan === KHOI_BAO_CAO)!;
    expect(bc.dong.map((d) => [d.laNhom ?? false, d.cap, d.nhan])).toEqual([[true, 0, 'Kế toán'], [false, 1, 'Sổ cái']]);
    expect(bang.find((k) => k.nhan === KHOI_KHAC)!.dong.map((d) => d.nhan)).toEqual(['Mở ca']);
  });

  it('chọn nhanh: dòng, khối, cột', () => {
    expect(khoaKhoi(kho)).toContain('kho:transfer-receive');
    expect(khoaCot(kho, 'approve')).toEqual(['kho:transfer-receive', 'kho:transfer-approve-issue']);
    expect(trangThai(khoaDong(kho.dong[0]!), (k) => k === 'kho:transfer-read')).toBe('mot-phan');
  });

  it('tìm không dấu giữ dòng con theo cha; lọc "chỉ hiện quyền đã cấp"', () => {
    expect(dungBangQuyen(dong, perms, { q: 'chuyen kho' })[0]!.dong).toHaveLength(3);
    expect(dungBangQuyen(dong, perms, { q: 'nhan hang' })[0]!.dong.map((d) => d.nhan)).toEqual(['Phiếu chuyển kho', 'Nhận hàng']);
    expect(dungBangQuyen(dong, perms, { chiCo: (k) => k === 'mua-hang:receipt-post' }).map((k) => [k.nhan, k.dong.length])).toEqual([['Mua hàng', 2]]);
  });
});
