/** GET /api/v1/m/nhan-su/danh-muc — chi nhánh trong phạm vi người gọi, hôm nay, quyền từng nút cho màn NSU02 / NSU03. */
// [2026-12-30 06:22 AM Nguyễn Văn Thủy] VFER-D1 — dữ liệu khởi tạo của MỌI màn nhân sự (không có hồ sơ nhân viên): cổng = đã đăng nhập (core:signed-in, như action cá nhân);
//   trước gác nhan-su:employee-read nên quản lý shop mở Chấm công / Đơn từ / Chi CTV bằng quyền của màn mà màn nào cũng báo thiếu quyền (quét 30/12: 284 màn) (đóng góp)
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): danh mục cho màn nhân sự (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { danhMuc } from '../service.js';

export default defineAction({
  id: 'nhan-su.danh-muc.get', title: 'Danh mục cho màn nhân sự', tags: ['Nhân sự'],
  permission: 'core:signed-in', effect: 'read', idempotency: 'none',
  input: z.object({}),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/danh-muc' }, mcp: false, ai: 'deny' },
  handler: async (ctx) => danhMuc(ctx),
});
