/**
 * [2026-12-04 06:43 PM Nguyễn Văn Thủy] MH22 — phân loại hoá đơn mua hàng / dịch vụ nhận đúng chữ tiếng Việt có dấu (đóng góp)
 *   - "Điện năng", "Cước", "Phí" ở đầu / giữa tên dòng → dịch vụ (trước đây \b không nhận chữ có dấu nên xếp nhầm mua hàng).
 *   - Tên hàng thường (sữa) → mua hàng; có dòng đã nhận diện mã → mua hàng; người dùng đã chọn → theo người dùng.
 */
import { describe, expect, it } from 'vitest';
import { phanLoaiHoaDon } from '../src/phan-he/mua-hang/xu-ly-hoa-don.js';

const hd = (ten: string[], sku = '', data: Record<string, unknown> = {}) => ({ data, lines: ten.map((nccName) => ({ nccName, sku })) }) as never;

describe('Phân loại hoá đơn đầu vào', () => {
  it('chữ có dấu ở đầu tên dòng → dịch vụ', () => {
    expect(phanLoaiHoaDon(hd(['Điện năng tiêu thụ tháng 11', 'Tiền điện bậc 2']), false).phanLoai).toBe('dich_vu');
    expect(phanLoaiHoaDon(hd(['Cước vận chuyển']), false).phanLoai).toBe('dich_vu');
    expect(phanLoaiHoaDon(hd(['Điện KD-DV']), false).phanLoai).toBe('dich_vu');
    expect(phanLoaiHoaDon(hd(['Điện thoại Samsung A15']), false).phanLoai).toBe('hang');
    expect(phanLoaiHoaDon(hd(['Phí dịch vụ quản lý']), false).phanLoai).toBe('dich_vu');
  });
  it('tên hàng thường, có mã hàng, người dùng chọn', () => {
    expect(phanLoaiHoaDon(hd(['Sữa bột Colosbaby 800g']), false).phanLoai).toBe('hang');
    expect(phanLoaiHoaDon(hd(['Cước vận chuyển'], 'SP001'), false).phanLoai).toBe('hang');
    // dòng đã ghép mã dịch vụ (nhóm Dịch vụ) vẫn là hoá đơn dịch vụ
    expect(phanLoaiHoaDon(hd(['Cước vận chuyển'], 'DV000001'), false, new Set(['DV000001'])).phanLoai).toBe('dich_vu');
    expect(phanLoaiHoaDon(hd(['Cước vận chuyển'], 'SP001'), false, new Set(['DV000001'])).phanLoai).toBe('hang');
    expect(phanLoaiHoaDon(hd(['Cước vận chuyển'], '', { phanLoai: 'hang' }), false)).toEqual({ phanLoai: 'hang', tuChon: true });
  });
  it('chữ chỉ chứa từ khoá bên trong một từ khác không tính', () => {
    expect(phanLoaiHoaDon(hd(['Thuêxyz']), false).phanLoai).toBe('hang');
  });
});
