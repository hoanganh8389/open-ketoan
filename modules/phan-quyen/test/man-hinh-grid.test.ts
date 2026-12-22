// [2026-11-14 05:30 PM kiennt] PHASE-028 — HT12 lưới theo màn hình đăng ký (đóng góp)
/** Lưới theo sổ đăng ký màn: thẻ theo phân hệ, mỗi màn một dòng, mức Cơ bản, vai trò Hạn chế. Dữ liệu giả. */
import { describe, expect, it } from 'vitest';
import { buildScreenGrid, keysOf, levelOf, levelWant, planRestriction, TAB_CHUNG, type ManHinhDef } from '../web/lib/man-hinh-grid';
import type { MatrixPermission, RoleDetail } from '../web/lib/matrix';

const p = (key: string, label: string, module = 'core'): MatrixPermission => ({ key, label, module, risk: 'low', resource: null, operation: null });
const perms = [
  p('catalog:read', 'Xem danh mục'), p('documents:write', 'Lập / sửa / huỷ chứng từ'),
  p('kho:stock-count-read', 'Xem kiểm kê kho', 'kho'), p('kho:stock-count-create', 'Thêm biên bản kiểm kê', 'kho'), p('kho:stock-count-update', 'Sửa biên bản kiểm kê', 'kho'),
  p('kho:stock-count-record', 'Ghi nhận chênh lệch kiểm kê', 'kho'),
  p('he-thong:unit-create', 'Thêm đơn vị tính', 'he-thong'), p('he-thong:unit-delete', 'Xoá đơn vị tính', 'he-thong'),
  p('quy:receipt-voucher-read', 'Xem phiếu thu', 'quy'),
];
const tt = (quyen: string, nhan: string, loai: 'xem' | 'ghi' | 'huy' | 'xuat' = 'ghi') => ({ quyen, nhan, loai });
const screens: ManHinhDef[] = [
  { key: 'kho.kiem-ke', ma: 'KHO02', nhom: 'Kho', nhan: 'Kiểm kê kho', duongDan: '/kho/kiem-ke', thaoTac: {
    read: tt('kho:stock-count-read', 'Xem', 'xem'), create: tt('kho:stock-count-create', 'Thêm'), update: tt('kho:stock-count-update', 'Sửa'),
    ghiNhan: tt('kho:stock-count-record', 'Ghi nhận chênh lệch'), lo: tt('kho:khong-co-trong-so', 'Lạ'),
  } },
  { key: 'he-thong.don-vi-tinh', ma: 'DM15', nhom: 'Danh mục', nhan: 'Đơn vị tính', duongDan: '/danh-muc/don-vi-tinh', thaoTac: {
    create: tt('he-thong:unit-create', 'Thêm'), delete: tt('he-thong:unit-delete', 'Xoá', 'huy'),
  } },
];

describe('buildScreenGrid', () => {
  const g = buildScreenGrid(screens, perms);
  it('thẻ theo menu, mỗi màn một dòng; nút riêng ở cột Khác với tên nút', () => {
    expect(g.tabs.map((t) => t.key)).toEqual(['Kho', 'Danh mục', TAB_CHUNG]);
    const kk = g.groups.get('Kho')![0]!.rows[0]!;
    expect(kk.ma).toBe('KHO02');
    expect(Object.fromEntries(Object.entries(kk.cells).map(([c, ps]) => [c, ps.map((x) => x.key)]))).toEqual({
      xem: ['kho:stock-count-read'], them: ['kho:stock-count-create'], sua: ['kho:stock-count-update'], khac: ['kho:stock-count-record'],
    });
    expect(kk.cells.khac![0]!.label).toBe('Ghi nhận chênh lệch');
    expect(g.groups.get('Danh mục')![0]!.rows[0]!.cells.xoa!.map((x) => x.key)).toEqual(['he-thong:unit-delete']);
  });
  it('quyền không thuộc màn nào vào Quyền chung; mỗi quyền hiện đúng một lần', () => {
    const all = g.tabs.flatMap((t) => (g.groups.get(t.key) ?? []).flatMap((x) => x.rows.flatMap(keysOf)));
    expect(all.sort()).toEqual(perms.map((x) => x.key).sort());
    expect((g.groups.get(TAB_CHUNG) ?? []).flatMap((x) => x.rows.flatMap(keysOf))).toContain('quy:receipt-voucher-read');
  });
  it('tìm theo mã màn', () => {
    const s = buildScreenGrid(screens, perms, 'dm15');
    expect(s.groups.get('Kho')).toEqual([]);
    expect(s.groups.get('Danh mục')![0]!.rows).toHaveLength(1);
  });
});

describe('mức Cơ bản', () => {
  const row = buildScreenGrid(screens, perms).groups.get('Kho')![0]!.rows[0]!;
  const on = (ks: string[]) => (k: string) => ks.includes(k);
  it('đọc mức', () => {
    expect(levelOf(row, on([]))).toBe('khong');
    expect(levelOf(row, on(['kho:stock-count-read']))).toBe('chi-xem');
    expect(levelOf(row, on(keysOf(row)))).toBe('day-du');
    expect(levelOf(row, on(['kho:stock-count-read', 'kho:stock-count-create']))).toBe('tuy-chinh');
  });
  it('vai trò Hạn chế: "Cấm ghi, giữ xem" = cấm mọi thứ trừ Xem', () => {
    const w = new Map(levelWant(row, 'chi-xem', true));
    expect(w.get('kho:stock-count-read')).toBe(false);
    expect(w.get('kho:stock-count-create')).toBe(true);
    expect(levelOf(row, (k) => w.get(k)!, true)).toBe('chi-xem');
  });
});

describe('planRestriction', () => {
  const rule = (id: string, permission: string) => ({ id, permission, effect: 'deny' as const, note: null, active: true });
  const detail: RoleDetail = { id: '1', code: 'r', label: 'R', kind: 'restriction', baseRole: null, isActive: true, version: 1,
    rules: [rule('a', 'kho:stock-count-read'), rule('b', 'quy:*')] };
  it('tick → thêm Cấm, bỏ tick → gỡ Cấm đích danh; Cấm theo mẫu thì báo chặn', () => {
    const plan = planRestriction(detail, new Map([['kho:stock-count-create', true], ['kho:stock-count-read', false], ['quy:receipt-voucher-read', false]]));
    expect(plan.ops).toEqual([{ kind: 'remove', rule: detail.rules[0] }, { kind: 'deny', permission: 'kho:stock-count-create' }]);
    expect(plan.blocked.map((b) => b.permission)).toEqual(['quy:receipt-voucher-read']);
  });
});

describe('Chỉ xem gồm Xuất', () => {
  it('Xem + Xuất = Chỉ xem', () => {
    const s: ManHinhDef[] = [{ key: 'q.pt', ma: 'X', nhom: 'Quỹ', nhan: 'Phiếu thu', duongDan: '/', thaoTac: {
      read: tt('quy:receipt-voucher-read', 'Xem', 'xem'), create: tt('kho:stock-count-create', 'Thêm'), export: tt('catalog:read', 'Xuất', 'xuat') } }];
    const r = buildScreenGrid(s, perms).groups.get('Quỹ')![0]!.rows[0]!;
    expect(levelOf(r, (k) => k !== 'kho:stock-count-create')).toBe('chi-xem');
  });
});
