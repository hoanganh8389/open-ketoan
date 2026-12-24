// [2026-12-21 11:35 PM Nguyễn Văn Thủy] HT12-CHUAN — test bảng quyền kiểu Taxnet + xuất / nhập JSON (đóng góp)
/** Bảng quyền dựng từ khai báo chức năng. Dữ liệu giả. */
import { describe, expect, it } from 'vitest';
import { dungBangQuyen, khoaCot, khoaDong, khoaKhoi, KHOI_BAO_CAO, KHOI_KHAC, trangThai } from '../web/lib/bang-quyen';
import type { MatrixPermission } from '../web/lib/matrix';

const p = (key: string, label: string, risk: 'low' | 'high' = 'low'): MatrixPermission => ({ key, label, module: key.split(':')[0]!, risk, resource: null, operation: null });
const perms = [
  p('kho:transfer-read', 'Xem phiếu chuyển kho'), p('kho:transfer-create', 'Lập phiếu chuyển kho'), p('kho:transfer-cancel', 'Huỷ', 'high'),
  p('kho:transfer-receive', 'Nhận hàng'), p('kho:transfer-approve-issue', 'Duyệt xuất'),
  p('ke-toan:report-general-ledger-read', 'Sổ cái — xem'), p('ke-toan:report-general-ledger-print', 'Sổ cái — in'), p('ke-toan:report-general-ledger-export', 'Sổ cái — xuất'),
  p('pos:ca-mo', 'Mở ca'),
];
const screens = [
  { key: 'kho.chuyen-kho', ma: 'KHO01', nhom: 'Kho', nhan: 'Phiếu chuyển kho', duongDan: '/kho/chuyen-kho', thaoTac: {
    read: { quyen: 'kho:transfer-read', nhan: 'Xem', loai: 'xem' as const }, create: { quyen: 'kho:transfer-create', nhan: 'Thêm', loai: 'ghi' as const },
    cancel: { quyen: 'kho:transfer-cancel', nhan: 'Huỷ', loai: 'huy' as const }, receive: { quyen: 'kho:transfer-receive', nhan: 'Nhận hàng', loai: 'ghi' as const },
    approveIssue: { quyen: 'kho:transfer-approve-issue', nhan: 'Duyệt xuất', loai: 'ghi' as const } } },
  { key: 'ke-toan.cn-bao-cao-so-cai', ma: 'ACC88', nhom: 'Kế toán', nhan: 'Sổ cái', duongDan: '/bao-cao/so-cai', loai: 'bao-cao', cha: 'Báo cáo tổng hợp', thaoTac: {
    read: { quyen: 'ke-toan:report-general-ledger-read', nhan: 'Xem', loai: 'xuat' as const }, print: { quyen: 'ke-toan:report-general-ledger-print', nhan: 'In', loai: 'xuat' as const },
    export: { quyen: 'ke-toan:report-general-ledger-export', nhan: 'Xuất Excel', loai: 'xuat' as const } } },
];

describe('dungBangQuyen', () => {
  const bang = dungBangQuyen(screens, perms);
  const kho = bang.find((k) => k.nhan === 'Kho')!;
  const bc = bang.find((k) => k.nhan === KHOI_BAO_CAO)!;

  it('khối phân hệ chỉ hiện cột có dùng, thao tác lạ thành quyền riêng dưới dòng', () => {
    expect(kho.cot.map((c) => c.key)).toEqual(['read', 'create', 'delete']);
    const d = kho.dong[0]!;
    expect(Object.keys(d.o)).toEqual(['read', 'create', 'delete']);
    expect(d.rieng.map((r) => r.nhan)).toEqual(['Nhận hàng', 'Duyệt xuất']);
  });

  it('báo cáo gom thành cây: phân hệ → nhóm cha → báo cáo, cột Xem · In · Xuất', () => {
    expect(bc.cot.map((c) => c.key)).toEqual(['read', 'print', 'export']);
    expect(bc.dong.map((d) => [d.laNhom ?? false, d.cap, d.nhan])).toEqual([[true, 0, 'Kế toán'], [true, 1, 'Báo cáo tổng hợp'], [false, 2, 'Sổ cái']]);
  });

  it('quyền chưa gắn chức năng vào khối Quyền khác (không mất quyền khi xem)', () => {
    expect(bang.find((k) => k.nhan === KHOI_KHAC)!.dong.map((d) => d.nhan)).toEqual(['Mở ca']);
  });

  it('chọn nhanh tick đủ mọi quyền (kể cả quyền rủi ro cao); trạng thái một phần', () => {
    expect(khoaDong(kho.dong[0]!)).toContain('kho:transfer-cancel');
    expect(khoaKhoi(kho)).toContain('kho:transfer-cancel');
    expect(khoaCot(kho, 'delete')).toEqual(['kho:transfer-cancel']);
    const on = (k: string) => k === 'kho:transfer-read';
    expect(trangThai(khoaDong(kho.dong[0]!), on)).toBe('mot-phan');
  });

  it('tìm không dấu và lọc "chỉ hiện quyền đã cấp"', () => {
    expect(dungBangQuyen(screens, perms, { q: 'chuyen kho' }).map((k) => k.nhan)).toEqual(['Kho']);
    expect(dungBangQuyen(screens, perms, { chiCo: (k) => k === 'ke-toan:report-general-ledger-print' }).map((k) => k.nhan)).toEqual([KHOI_BAO_CAO]);
  });
});
