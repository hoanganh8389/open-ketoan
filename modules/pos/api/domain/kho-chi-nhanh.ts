// [2026-12-26 09:15 AM Võ Hoàng] NGHIEM-THU — NT-BH-149: cảnh báo chi nhánh từ 2 kho đang dùng mà không có kho mặc định (kho bán rỗng → tồn bán không lọc theo kho) (đóng góp)
/**
 * Hàm thuần về kho của chi nhánh cho máy bán (NT-BH-149). Danh mục kho (DM12) đã chặn ghi trạng thái này; hàm này để cảnh báo dữ liệu
 * cũ còn sai mà không làm hỏng màn đọc: `/m/pos/gift-warehouse` trả `saleWarehouseIssue`.
 */

export type BranchWarehouseRow = { code: string; is_default: boolean | null; is_active: boolean | null };

/** Chi nhánh có ≥ 2 kho đang dùng mà không có kho mặc định đang dùng → câu cảnh báo; ổn → null. Đang dùng = is_active khác false (như saleWarehouseOf). */
export function saleWarehouseIssue(rows: readonly BranchWarehouseRow[]): string | null {
  const active = rows.filter((w) => w.is_active !== false);
  if (active.length < 2 || active.some((w) => w.is_default === true)) return null;
  const list = active.map((w) => w.code).sort();
  return `chi nhánh có ${list.length} kho đang dùng (${list.join(', ')}) nhưng chưa có kho mặc định — tồn bán chưa lọc theo kho; kế toán tích "Mặc định" cho kho bán ở Danh mục kho`;
}

/** Lý do khi cửa hàng chưa khai kho KTL ở khoá `bizcity.pos.return_bad_warehouses`. */
export const BAD_WAREHOUSE_NOT_SET = 'chưa khai kho KTL cho cửa hàng (BH17 Cài đặt bán hàng)';
