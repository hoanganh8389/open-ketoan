// [2026-12-30 09:34 AM kiennt] NT-KHO-020 — tham số lọc chi nhánh của các lệnh danh sách (đóng góp)
import { z } from '@bizcity/module-sdk';

/** Một hoặc nhiều mã chi nhánh, cách nhau dấu phẩy. Không gửi: máy chủ lấy mọi chi nhánh người đó được gán. */
export const branchCodes = z.string().trim().max(2000).optional();
/** Gộp `branchCodes` và `branchCode` (liên kết cũ gửi một mã); trống = không chọn. */
export const pickedBranches = (i: { branchCodes?: string; branchCode?: string }): string[] =>
  [...new Set([...(i.branchCodes ?? '').split(','), i.branchCode ?? ''].map((x) => x.trim()).filter(Boolean))];
