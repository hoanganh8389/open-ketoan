// [2026-12-03 05:00 PM Nguyễn Văn Thủy] HD — quy tắc "theo dõi chi tiết theo" dùng chung (bắt buộc / ít nhất một trong nhóm / không bắt buộc) (đóng góp)
import { describe, expect, it } from 'vitest';
import { cauBaoThieu, chieuCuaTaiKhoan, chuanQuyTacChiTiet, kiemChiTietDong, mucChieu } from '@ketoan/contracts';

const tk = (p: Record<string, unknown>) => ({ code: '11210016', trackDepartment: false, trackContract: false, trackCostItem: false, trackCapitalSource: false, ...p });

describe('quy tắc chi tiết tài khoản', () => {
  it('không khai mức = bắt buộc (giữ hành vi cũ)', () => {
    const a = tk({ trackCapitalSource: true });
    expect(mucChieu(a, 'capitalSource')).toBe('bat_buoc');
    const r = kiemChiTietDong([a], () => false);
    expect(cauBaoThieu(r[0]!)).toEqual(['tài khoản 11210016 bắt buộc phải chọn nguồn vốn']);
  });

  it('ít nhất một trong nhóm: chọn một là đạt, chưa chọn thì báo cả nhóm', () => {
    const a = tk({ trackDepartment: true, trackContract: true, detailRule: { department: 'mot_trong', contract: 'mot_trong' } });
    expect(kiemChiTietDong([a], (k) => k === 'contract')).toEqual([]);
    const r = kiemChiTietDong([a], () => false);
    expect(cauBaoThieu(r[0]!)).toEqual(['tài khoản 11210016 phải chọn ít nhất một trong: bộ phận, hợp đồng']);
  });

  it('không bắt buộc: không chặn nhưng vẫn là chiều theo dõi (màn hiện cột)', () => {
    const a = tk({ trackCostItem: true, detailRule: { costItem: 'tuy_chon' } });
    expect(kiemChiTietDong([a], () => false)).toEqual([]);
    expect(chieuCuaTaiKhoan(a).tatCa).toEqual(['costItem']);
  });

  it('nhóm "ít nhất một" chỉ có một chiều thì là bắt buộc', () => {
    const a = tk({ trackDepartment: true, trackContract: true, detailRule: { department: 'mot_trong' } });
    expect(chieuCuaTaiKhoan(a).batBuoc.sort()).toEqual(['contract', 'department']);
  });

  it('chiều đơn vị chưa khai danh mục thì chưa chặn; tài khoản trùng chỉ báo một lần; đọc cột CSDL', () => {
    const a = { code: '642', track_cost_item: true, detail_rule: {} };
    expect(kiemChiTietDong([a, a], () => false, () => false)).toEqual([]);
    expect(kiemChiTietDong([a, a], () => false)).toHaveLength(1);
  });

  it('làm sạch bảng mức: bỏ khoá lạ và mức mặc định', () => {
    expect(chuanQuyTacChiTiet({ department: 'mot_trong', contract: 'bat_buoc', xyz: 'tuy_chon', costItem: 'sai' })).toEqual({ department: 'mot_trong' });
  });
});
