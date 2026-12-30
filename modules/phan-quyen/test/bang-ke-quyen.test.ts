// [2026-12-29 08:30 PM Nguyễn Văn Thủy] BANG-KE-QUYEN — xuất rồi nhập lại không đổi (đóng góp)
// [2026-12-30 03:50 PM Nguyễn Văn Thủy] HT12 — vai trò nền xuất trước; nhập đọc một cột vai trò ra tick (đóng góp)
// [2026-12-30 02:43 PM Nguyễn Văn Thủy] APPROVAL-FLOW — khuôn phẳng: dòng con là việc riêng, ô ✓ / trống / · (đóng góp)
import { describe, expect, it } from 'vitest';
import { cotCua, cotTuChon, cotVaiTro, docCotVai, ngoaiTep, taoBangKe, type TepQuyen } from '../web/lib/bang-ke-quyen';
import type { MatrixData, MatrixRole } from '../web/lib/matrix';

const tep: TepQuyen[] = [{
  module: 'mua-hang', label: 'Mua hàng', groups: [{
    key: 'order', label: 'Đơn mua hàng', permissions: [
      { key: 'mua-hang:order-read', action: 'read', label: 'Xem' },
      { key: 'mua-hang:order-create', action: 'create', label: 'Thêm' },
      { key: 'mua-hang:order-approve', action: 'approve', label: 'Duyệt' },
      { key: 'mua-hang:order-approve-final', action: 'approve', label: 'Duyệt cấp 2' },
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
// cột đầu là vai trò nền vitri_ktt; vai a (r-mua-hang) ngay sau: Xem Thêm Sửa Xoá Duyệt In Xuất
const A = 4 + 7;

describe('Excel phân quyền', () => {
  it('cột theo action', () => {
    expect(cotCua('approve')).toBe('Duyệt');
    expect(cotCua('delete')).toBe('Xoá');
    expect(cotCua('read')).toBe('Xem');
  });
  it('dòng chính + dòng con; ô ✓ / trống / ·; xuất rồi nhập lại không đổi', () => {
    const sh = taoBangKe(tep, m, '30/12/2026');
    const chinh = sh.rows.find((r) => r[1] === 'mua-hang.order')!;
    expect(chinh.slice(A, A + 7)).toEqual(['✓', '✓', '·', '·', '✓', '', '·']);
    const con = sh.rows.find((r) => r[1] === 'mua-hang:order-approve-final')!;
    expect(con[3]).toBe('– Duyệt cấp 2');
    expect(con.slice(A, A + 7)).toEqual(['·', '·', '·', '·', '', '·', '·']);
    expect(sh.rows.flatMap((r) => r.slice(A)).some((x) => x === 0 || x === 1)).toBe(false);
    expect(sh.rows[3]![4]).toBe('vitri_ktt [vitri_ktt]');
    const kq = docCotVai(sh.rows, tep, 'r-mua-hang');
    expect(kq.loi).toEqual([]);
    expect(kq.tick.filter(([, v]) => v).map(([k]) => k).sort()).toEqual(['mua-hang:order-approve', 'mua-hang:order-create', 'mua-hang:order-read']);
  });
  it('tích ✓ dòng Duyệt cấp 2, bỏ ✓ ở Thêm ⇒ tick đúng; tệp nhiều vai trò mà không rõ mã thì không tự lấy cột đầu', () => {
    const sh = taoBangKe(tep, m, '30/12/2026');
    const rows = sh.rows.map((x) => [...x]);
    const i = rows.findIndex((r) => r[1] === 'mua-hang:order-approve-final');
    const j = rows.findIndex((r) => r[1] === 'mua-hang.order');
    rows[i]![A + 4] = '✓'; rows[j]![A + 1] = '';
    const t = new Map(docCotVai(rows, tep, 'r-mua-hang').tick);
    expect(t.get('mua-hang:order-create')).toBe(false);
    expect(t.get('mua-hang:order-approve-final')).toBe(true);
    // [2026-12-30 10:51 PM Johnny Chu - Chu Hoàng Anh] HT12-NHAP-COT
    for (const ma of [undefined, 'r-vai-moi']) {
      const kq = docCotVai(rows, tep, ma);
      expect(kq.tick).toEqual([]);
      expect(kq.loi.join()).toMatch(/chọn cột/);
    }
    const cot = cotVaiTro(rows);
    expect(cot.map((c) => c.ma)).toEqual(['vitri_ktt', 'r-mua-hang']);
    expect(cotTuChon(cot)).toBeUndefined();
    expect(cotTuChon(cot, 'r-mua-hang')?.ma).toBe('r-mua-hang');
    expect(new Map(docCotVai(rows, tep, 'vitri_ktt').tick).get('mua-hang:order-create')).toBe(false);
  });
  it('tệp một vai trò: lấy cột đó dù mã khác; quyền không có dòng trong tệp được nêu ra', () => {
    const sh = taoBangKe(tep, { ...m, roles: [m.roles[0]!] }, '30/12/2026');
    const kq = docCotVai(sh.rows, tep, 'r-vai-moi');
    expect(kq.cot).toBe('r-mua-hang [r-mua-hang]');
    const loi = { key: 'periods:lock', label: 'Khoá kỳ' };
    expect(ngoaiTep([...m.permissions, loi], kq).map((p) => p.key)).toEqual(['periods:lock']);
    // dòng bị xoá khỏi tệp cũng là "không nói tới"
    const thieu = docCotVai(sh.rows.filter((r) => r[1] !== 'mua-hang:order-approve-final'), tep);
    expect(ngoaiTep(m.permissions, thieu).map((p) => p.key)).toEqual(['mua-hang:order-approve-final']);
  });
  it('ô lạ báo lỗi, tích vào ô · bị bỏ qua', () => {
    const sh = taoBangKe(tep, m, '30/12/2026');
    const rows = sh.rows.map((x) => [...x]);
    const j = rows.findIndex((r) => r[1] === 'mua-hang.order');
    rows[j]![A + 2] = '✓'; rows[j]![A + 5] = '1';
    const kq = docCotVai(rows, tep, 'r-mua-hang');
    expect(kq.loi.join('\n')).toMatch(/không có việc này/);
    expect(kq.loi.join('\n')).toMatch(/chỉ tích ✓/);
  });
});
