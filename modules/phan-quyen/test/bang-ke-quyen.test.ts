// [2026-12-29 08:30 PM Nguyễn Văn Thủy] BANG-KE-QUYEN — xuất rồi nhập lại không đổi; sửa ô 1 / 0 ra đúng thay đổi; vai trò nền chỉ báo lệch (đóng góp)
import { describe, expect, it } from 'vitest';
import { cotCua, docBangKe, taoBangKe, type TepQuyen } from '../web/lib/bang-ke-quyen';
import type { MatrixData, MatrixRole } from '../web/lib/matrix';

const tep: TepQuyen[] = [{
  module: 'mua-hang', label: 'Mua hàng', groups: [{
    key: 'order', label: 'Đơn mua hàng', permissions: [
      { key: 'mua-hang:order-read', action: 'read', label: 'Xem' },
      { key: 'mua-hang:order-create', action: 'create', label: 'Thêm' },
      { key: 'mua-hang:order-update', action: 'update', label: 'Sửa' },
      { key: 'mua-hang:order-approve', action: 'approve', label: 'Duyệt' },
      { key: 'mua-hang:order-approve-final', action: 'approve-final', label: 'Duyệt cấp 2' },
      { key: 'mua-hang:order-print', action: 'print', label: 'In' },
    ],
  }],
}];
const role = (id: string, code: string): MatrixRole => ({ id, code, label: code, kind: 'job', isActive: true, baseRole: null, system: false });
const m: MatrixData = {
  permissions: tep[0]!.groups[0]!.permissions.map((p) => ({ key: p.key, label: p.label, module: 'mua-hang', risk: 'low', resource: null, operation: null })),
  roles: [role('tenant:a', 'r-mua-hang'), role('tenant:b', 'vitri_ktt')],
  cells: {
    'tenant:a': { allow: ['mua-hang:order-read', 'mua-hang:order-create', 'mua-hang:order-approve'], deny: [] },
    'tenant:b': { allow: ['mua-hang:order-read'], deny: [] },
  },
};

describe('bảng kê quyền vị trí', () => {
  it('loại việc theo action', () => {
    expect(cotCua('approve-final')).toBe('Duyệt');
    expect(cotCua('supplier-payment-cancel')).toBe('Xoá');
    expect(cotCua('payroll-read')).toBe('Tìm');
    expect(cotCua('calculate')).toBe('Sửa');
    expect(cotCua('import')).toBe('Thêm');
  });
  it('xuất rồi nhập lại: không thay đổi; cột Duyệt có một phần là ~', () => {
    const sh = taoBangKe(tep, m, '29/12/2026');
    const dong = sh.rows.find((r) => r[1] === 'mua-hang.order')!;
    // vai a: In Sửa Thêm Tìm Xoá Xuất Duyệt
    expect(dong.slice(4, 11)).toEqual([0, 0, 1, 1, '', '', '~']);
    expect(docBangKe(sh.rows, tep, m)).toEqual({ vai: [], loi: [] });
  });
  it('tích 1 ở Duyệt và 0 ở Thêm ⇒ bật đủ hai mã duyệt, tắt mã thêm; vai trò nền gắn cờ', () => {
    const sh = taoBangKe(tep, m, '29/12/2026');
    const i = sh.rows.findIndex((r) => r[1] === 'mua-hang.order');
    const r = [...sh.rows[i]!];
    r[4 + 6] = 1; r[4 + 2] = 0; // vai a: Duyệt = 1, Thêm = 0
    r[11 + 1] = 1; // vai nền: Sửa = 1
    const rows = sh.rows.map((x, k) => (k === i ? r : x));
    const kq = docBangKe(rows, tep, m);
    expect(kq.loi).toEqual([]);
    const a = kq.vai.find((v) => v.role.code === 'r-mua-hang')!;
    expect(a.nen).toBe(false);
    expect([...a.want]).toEqual([['mua-hang:order-create', false], ['mua-hang:order-approve', true], ['mua-hang:order-approve-final', true]]);
    expect(kq.vai.find((v) => v.role.code === 'vitri_ktt')!.nen).toBe(true);
  });
  it('ô lạ và việc không có ⇒ báo, không ghi', () => {
    const sh = taoBangKe(tep, m, '29/12/2026');
    const i = sh.rows.findIndex((r) => r[1] === 'mua-hang.order');
    const r = [...sh.rows[i]!];
    r[4 + 4] = 1; r[4 + 0] = 'có';
    const kq = docBangKe(sh.rows.map((x, k) => (k === i ? r : x)), tep, m);
    expect(kq.loi.length).toBe(2);
    expect(kq.vai).toEqual([]);
  });
});
