// [2026-12-22 09:55 AM Nguyễn Văn Thủy] HT12-CHUAN — P1-3: test so sánh quyền (khác biệt, chỉ hiện khác nhau, ô nhân viên, nguồn, CSV) (đóng góp)
import { describe, expect, it } from 'vitest';
import { csvSoSanh, dungSoSanh, nguonNhanVien, oNhanVien, oNhom, type CotSoSanh } from '../web/lib/so-sanh';
import type { MatrixPermission } from '../web/lib/matrix';

const p = (key: string, label: string): MatrixPermission => ({ key, label, module: key.split(':')[0]!, risk: 'low', resource: null, operation: null });
const perms = [p('kho:transfer-read', 'Xem'), p('kho:transfer-create', 'Lập'), p('kho:transfer-receive', 'Nhận hàng')];
const screens = [{ key: 'kho.chuyen-kho', ma: 'KHO01', nhom: 'Kho', nhan: 'Phiếu chuyển kho', duongDan: '/kho/chuyen-kho', thaoTac: {
  read: { quyen: 'kho:transfer-read', nhan: 'Xem', loai: 'xem' as const }, create: { quyen: 'kho:transfer-create', nhan: 'Thêm', loai: 'ghi' as const },
  receive: { quyen: 'kho:transfer-receive', nhan: 'Nhận hàng', loai: 'ghi' as const } } }];
const m = { cells: { 'system:accountant': { allow: ['kho:transfer-read', 'kho:transfer-create'], deny: [] }, 'tenant:9': { allow: ['kho:transfer-read'], deny: ['kho:transfer-receive'] } } };
const cot: CotSoSanh[] = [
  { id: 'system:accountant', nhan: 'Kế toán', tuCach: 'Mặc định', o: oNhom(m, 'system:accountant') },
  { id: 'tenant:9', nhan: 'Thu ngân', tuCach: 'Công việc', o: oNhom(m, 'tenant:9') },
];

describe('so sánh quyền', () => {
  it('nhóm theo Khối / Chức năng, đếm khác biệt, gồm cả quyền riêng', () => {
    const n = dungSoSanh(screens, perms, cot);
    expect(n.map((x) => [x.nhan, x.soKhac, x.dong.length])).toEqual([['Kho / Phiếu chuyển kho', 2, 3]]);
    expect(n[0]!.dong.map((d) => [d.nhan, d.o])).toEqual([['Xem', ['allow', 'allow']], ['Thêm', ['allow', 'none']], ['Nhận hàng', ['none', 'deny']]]);
  });
  it('Chỉ hiện khác nhau bỏ dòng giống nhau', () => {
    expect(dungSoSanh(screens, perms, cot, { chiKhac: true })[0]!.dong.map((d) => d.nhan)).toEqual(['Thêm', 'Nhận hàng']);
  });
  it('ô nhân viên: Có theo quyền hiệu lực (kể cả mẫu *), Cấm theo luật Cấm', () => {
    const o = oNhanVien({ userId: '1', primaryRole: 'viewer', roles: [], allow: [], deny: ['kho:transfer-receive'], permissions: ['kho:transfer-read', 'pos:*'] });
    expect([o('kho:transfer-read'), o('kho:transfer-receive'), o('kho:transfer-create'), o('pos:ca-mo')]).toEqual(['allow', 'deny', 'none', 'allow']);
  });
  it('nguồn quyền: nhóm nào Cho, nhóm nào Cấm', () => {
    expect(nguonNhanVien('kho:transfer-receive', cot)).toEqual({ cho: [], cam: ['Thu ngân'] });
    expect(nguonNhanVien('kho:transfer-create', cot)).toEqual({ cho: ['Kế toán'], cam: [] });
  });
  it('CSV có BOM, dòng Tư cách và Có / Cấm / —', () => {
    const s = csvSoSanh(dungSoSanh(screens, perms, cot), cot);
    expect(s.startsWith('\uFEFF')).toBe(true);
    expect(s).toContain('"Tư cách","Mặc định","Công việc"');
    expect(s).toContain('"   Nhận hàng","—","Cấm"');
  });
});
