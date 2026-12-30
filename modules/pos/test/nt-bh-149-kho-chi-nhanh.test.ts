// [2026-12-26 09:35 AM Võ Hoàng] NGHIEM-THU — NT-BH-149: hàm thuần cảnh báo chi nhánh từ 2 kho đang dùng mà không có kho mặc định (đóng góp)
import { describe, expect, it } from 'vitest';
import { BAD_WAREHOUSE_NOT_SET, saleWarehouseIssue } from '../api/domain/kho-chi-nhanh.js';

const w = (code: string, is_default: boolean | null = false, is_active: boolean | null = true) => ({ code, is_default, is_active });

describe('NT-BH-149 — saleWarehouseIssue', () => {
  it('0 hoặc 1 kho đang dùng → không cảnh báo (máy bán lấy kho duy nhất)', () => {
    expect(saleWarehouseIssue([])).toBeNull();
    expect(saleWarehouseIssue([w('A')])).toBeNull();
    expect(saleWarehouseIssue([w('A'), w('B', false, false)])).toBeNull();
  });
  it('≥ 2 kho đang dùng, có kho mặc định đang dùng → không cảnh báo', () => {
    expect(saleWarehouseIssue([w('A', true), w('B'), w('C')])).toBeNull();
  });
  it('≥ 2 kho đang dùng, không kho mặc định (hoặc kho mặc định đã ngừng) → cảnh báo nêu số kho và mã kho', () => {
    expect(saleWarehouseIssue([w('B'), w('A')])).toBe(
      'chi nhánh có 2 kho đang dùng (A, B) nhưng chưa có kho mặc định — tồn bán chưa lọc theo kho; kế toán tích "Mặc định" cho kho bán ở Danh mục kho');
    expect(saleWarehouseIssue([w('A', true, false), w('B'), w('C', null, null)])).toContain('2 kho đang dùng (B, C)');
  });
  it('lý do chưa khai kho KTL', () => {
    expect(BAD_WAREHOUSE_NOT_SET).toContain('chưa khai kho KTL');
  });
});
