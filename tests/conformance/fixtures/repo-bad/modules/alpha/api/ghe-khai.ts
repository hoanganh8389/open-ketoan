// [2026-12-24 10:34 PM Johnny Chu - Chu Hoàng Anh] YC-L1-BL23-1-D8 — mẫu cho SC-ACT-3: action ghi khai / không khai seat
import { defineAction, z } from '@bizcity/module-sdk';

export const coGheBatBuoc = defineAction({
  id: 'alpha.ghe.bat-buoc', title: 'Ghi theo nơi của ghế', permission: 'alpha:write', effect: 'write', seat: 'required',
  input: z.object({}), handler: async () => ({}),
});
export const coGheTuyChon = defineAction({
  id: 'alpha.ghe.tuy-chon', title: 'Ghi, ghế tuỳ chọn', permission: 'alpha:write', effect: 'write', seat: 'optional',
  input: z.object({}), handler: async () => ({}),
});
export const gheSai = defineAction({
  id: 'alpha.ghe.sai', title: 'Giá trị ghế lạ', permission: 'alpha:write', effect: 'write', seat: 'oops',
  input: z.object({}), handler: async () => ({}),
});
export const thieuGhe = defineAction({
  id: 'alpha.ghe.thieu', title: 'Ghi mà không khai ghế', permission: 'alpha:write', effect: 'write',
  input: z.object({}), handler: async () => ({}),
});
export const chiDoc = defineAction({
  id: 'alpha.ghe.doc', title: 'Đọc không cần ghế', permission: 'alpha:read', effect: 'read',
  input: z.object({}), handler: async () => ({}),
});
export const gheTrongThan = defineAction({
  id: 'alpha.ghe.trong-than', title: 'Chữ seat chỉ nằm trong thân handler', permission: 'alpha:write', effect: 'write',
  input: z.object({}), handler: async () => ({ seat: 'required' }),
});
export const theoMau = (['mo', 'dong'] as const).map((k) => defineAction({
  id: `alpha.ghe.mau-${k}`, title: 'Id dựng từ mẫu', permission: 'alpha:write', effect: 'write',
  input: z.object({}), handler: async () => ({}),
}));
