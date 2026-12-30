/** Dashboard kiểm soát nội bộ (KSNB01 tổng quan, KSNB02 cửa hàng, KSNB03 giao dịch gốc theo mặt hàng, KSNB04 chứng từ và nhật ký). Chỉ đọc. */
// [2026-12-19 10:57 AM kiennt] NT-KHO-020 — lệnh đọc dashboard KSNB (đóng góp)
import { defineAction, Errors, z, type ErrorCode } from '@bizcity/module-sdk';
import { branchCodes, pickedBranches } from '../branches.js';
import * as sv from '../service.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
const out = z.record(z.string(), z.unknown());
const tags = ['KSNB — dashboard'];
// [2026-12-30 08:46 AM kiennt] NT-KHO-020 — tham số chi nhánh cho người được gán theo chi nhánh; phải trùng chi nhánh đang xem (đóng góp)
const branchCode = z.string().trim().max(32).optional();
const R = { permission: 'kiem-ke-ksnb:control-read' as const, effect: 'read' as const, idempotency: 'none' as const, errors: ['FORBIDDEN', 'VALIDATION_ERROR', 'NOT_FOUND'] as ErrorCode[] };

export const tongQuan = defineAction({
  id: 'kiem-ke-ksnb.ksnb.tong-quan', title: 'KSNB — tổng quan chỉ số các cửa hàng', tags, ...R,
  input: z.object({ from: day, to: day, branchCodes, branchCode: z.string().trim().max(32).optional(), area: z.string().trim().max(64).optional(), group: z.string().trim().max(64).optional() }), output: out,
  expose: { http: { method: 'GET', path: '/ksnb/tong-quan' }, mcp: true, ai: 'read' },
  handler: async (ctx, i) => sv.tongQuan(ctx, { ...i, branches: pickedBranches(i) }),
});

export const cuaHang = defineAction({
  id: 'kiem-ke-ksnb.ksnb.cua-hang', title: 'KSNB — chi tiết một cửa hàng', tags, ...R,
  input: z.object({ branch: z.string().trim().min(1).max(32), branchCode, from: day, to: day }), output: out,
  expose: { http: { method: 'GET', path: '/ksnb/cua-hang/:branch' }, mcp: true, ai: 'read' },
  handler: async (ctx, i) => {
    if (i.branchCode && i.branchCode !== i.branch) throw Errors.forbidden(`Đang xem cửa hàng ${i.branch}, không phải ${i.branchCode}`);
    return sv.cuaHang(ctx, i.branch, i);
  },
});

export const giaoDich = defineAction({
  id: 'kiem-ke-ksnb.ksnb.giao-dich', title: 'KSNB — giao dịch gốc theo mặt hàng', tags, ...R,
  input: z.object({ branchCode: z.string().trim().min(1).max(32), sku: z.string().trim().min(1).max(64), from: day, to: day }), output: out,
  expose: { http: { method: 'GET', path: '/ksnb/giao-dich' }, mcp: true, ai: 'read' },
  handler: async (ctx, i) => sv.giaoDich(ctx, i.branchCode, i.sku, i),
});

export const chungTu = defineAction({
  id: 'kiem-ke-ksnb.ksnb.chung-tu', title: 'KSNB — chứng từ và nhật ký', tags, ...R,
  input: z.object({ ref: z.string().trim().min(1).max(200), branchCode }), output: out,
  expose: { http: { method: 'GET', path: '/ksnb/chung-tu/:ref' }, mcp: true, ai: 'read' },
  handler: async (ctx, i) => sv.chungTu(ctx, i.ref, i.branchCode),
});

// [2026-12-30 02:37 PM kiennt] NT-KHO-020 — tab Phiếu kiểm kê của KSNB01: mọi phiếu và số đếm; không mở cho trợ lý (đóng góp)
export const phieuDem = defineAction({
  id: 'kiem-ke-ksnb.ksnb.phieu-dem', title: 'KSNB — phiếu kiểm kê và số đếm của các cửa hàng', tags, ...R,
  input: z.object({ from: day.optional(), to: day.optional(), branchCodes, branchCode }), output: out,
  expose: { http: { method: 'GET', path: '/ksnb/phieu-dem' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => sv.phieuDem(ctx, { from: i.from, to: i.to, branches: pickedBranches(i) }),
});

export default [tongQuan, cuaHang, giaoDich, chungTu, phieuDem];
