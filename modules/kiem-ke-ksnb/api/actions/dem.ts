/**
 * Màn Đếm trên điện thoại (KK03 nhiệm vụ của tôi, KK04 quét và đếm, KK05 đếm lần hai). Kiểm kê mù: không lệnh nào ở đây trả tồn sổ,
 * giá trị hay số đếm lần một khi đếm lần hai (BR-01). Chỉ người được giao mới đọc / ghi được.
 */
// [2026-12-19 10:57 AM kiennt] NT-KHO-020 — lệnh màn Đếm (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
// [2026-12-22 03:45 PM kiennt] NT-KHO-020 — trần ảnh lấy từ domain/photo (RS-02) (đóng góp)
import { MAX_PHOTO_CHARS } from '../domain/photo.js';
import * as sv from '../service.js';
import { hasSeat } from '../seat.js';
import { branchOfTask } from '../store.js';

const code = z.string().trim().min(1).max(64);
const out = z.record(z.string(), z.unknown());
const tags = ['Kiểm kê — đếm'];
const photo = z.string().max(MAX_PHOTO_CHARS);
/** Chi nhánh của yêu cầu đọc: người có vai trò gán tại chi nhánh chỉ được cộng quyền đếm khi lệnh đọc có tham số chi nhánh (phạm vi đọc). */
const branchCodes = z.string().trim().max(500).optional();
const branchCode = z.string().trim().max(32).optional();

export const demTasks = defineAction({
  id: 'kiem-ke-ksnb.dem.tasks', title: 'Nhiệm vụ đếm của tôi', tags,
  permission: 'kiem-ke-ksnb:count-entry-create', effect: 'read', idempotency: 'none', errors: ['FORBIDDEN'],
  input: z.object({ branchCodes }), output: out,
  expose: { http: { method: 'GET', path: '/dem' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => sv.demTasks(ctx, [...new Set((i.branchCodes ?? '').split(',').map((b) => b.trim()).filter(Boolean))]),
});

export const demGet = defineAction({
  id: 'kiem-ke-ksnb.dem.get', title: 'Danh sách đếm của một nhiệm vụ (không có tồn sổ)', tags,
  permission: 'kiem-ke-ksnb:count-entry-create', effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ code, branchCode }), output: out,
  expose: { http: { method: 'GET', path: '/dem/:code' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => sv.demGet(ctx, i.code, i.branchCode),
});

export const demGhi = defineAction({
  id: 'kiem-ke-ksnb.dem.ghi', title: 'Ghi số đếm (gửi một hoặc nhiều lần đếm)', tags,
  permission: 'kiem-ke-ksnb:count-entry-create', effect: 'write', seat: 'optional', sideEffects: ['documents'], idempotency: 'required', errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({
    code,
    items: z.array(z.object({
      clientId: z.string().trim().min(8).max(80), sku: z.string().trim().min(1).max(64),
      how: z.enum(['dem', 'cong', 'lai', 'khong-thay']).default('dem'),
      outer: z.coerce.number().finite().min(0, 'Số thùng phải ≥ 0').default(0), loose: z.coerce.number().finite().min(0, 'Số lẻ phải ≥ 0').default(0),
      photos: z.array(photo).max(3).default([]), note: z.string().trim().max(500).default(''),
      // [2026-12-31 11:05 AM kiennt] NT-HT-007 — khu vực đang đếm; trống = không chia khu vực (đóng góp)
      area: z.string().trim().max(60).transform((s) => s.replace(/\s+/g, ' ')).default(''),
      at: z.string().datetime({ offset: true }).optional(), device: z.string().trim().max(60).optional(),
    })).min(1).max(200),
  }),
  output: out,
  expose: { http: { method: 'POST', path: '/dem/:code/ghi' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'kiem-ke-ksnb.nhiem-vu', objectId: (i) => i.code },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfTask(tx, i.code)),
  handler: async (ctx, i) => { await hasSeat(ctx, 'kiem-ke-ksnb:count-entry-create'); return sv.demGhi(ctx, i.code, i.items); },
});

export const demNgoai = defineAction({
  id: 'kiem-ke-ksnb.dem.ngoai', title: 'Ghi hàng ngoài danh sách', tags,
  permission: 'kiem-ke-ksnb:count-entry-create', effect: 'write', seat: 'optional', sideEffects: ['documents'], idempotency: 'required', errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({
    code, clientId: z.string().trim().min(8).max(80), barcode: z.string().trim().max(64).default(''), name: z.string().trim().max(500).default(''),
    qty: z.coerce.number().finite().min(0).nullable().default(null), note: z.string().trim().max(500).default(''), photos: z.array(photo).max(3).default([]),
    device: z.string().trim().max(60).optional(),
  }),
  output: out,
  expose: { http: { method: 'POST', path: '/dem/:code/ngoai' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'kiem-ke-ksnb.nhiem-vu', objectId: (i) => i.code },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfTask(tx, i.code)),
  handler: async (ctx, i) => { await hasSeat(ctx, 'kiem-ke-ksnb:count-entry-create'); return sv.demNgoai(ctx, i.code, { clientId: i.clientId, code: i.barcode, name: i.name, qty: i.qty, note: i.note, photos: i.photos, device: i.device }); },
});

export const demNop = defineAction({
  id: 'kiem-ke-ksnb.dem.nop', title: 'Nộp kết quả đếm', tags,
  permission: 'kiem-ke-ksnb:count-entry-create', effect: 'write', seat: 'optional', sideEffects: ['documents'], idempotency: 'required', errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ code, device: z.string().trim().max(60).optional() }), output: out,
  expose: { http: { method: 'POST', path: '/dem/:code/nop' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'kiem-ke-ksnb.nhiem-vu', objectId: (i) => i.code },
  branchOf: async (ctx, i) => ctx.data.module((tx) => branchOfTask(tx, i.code)),
  handler: async (ctx, i) => { await hasSeat(ctx, 'kiem-ke-ksnb:count-entry-create'); return sv.demNop(ctx, i.code, i.device); },
});

export const demTraMa = defineAction({
  id: 'kiem-ke-ksnb.dem.tra-ma', title: 'Tra mã quét trong nhiệm vụ đếm', tags,
  permission: 'kiem-ke-ksnb:count-entry-create', effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ code, q: z.string().trim().min(1).max(128), branchCode }), output: out,
  expose: { http: { method: 'GET', path: '/dem/:code/tra-ma' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => sv.demTraMa(ctx, i.code, i.q),
});

// [2026-12-31 02:27 PM kiennt] NT-HT-007 — thẻ Đã kiểm và chi tiết phiếu đã nộp ở app /m (đóng góp)
export const demDaNop = defineAction({
  id: 'kiem-ke-ksnb.dem.da-nop', title: 'Phiếu đã nộp của tôi (chỉ xem)', tags,
  permission: 'kiem-ke-ksnb:count-entry-create', effect: 'read', idempotency: 'none', errors: ['FORBIDDEN'],
  input: z.object({ branchCodes }), output: out,
  expose: { http: { method: 'GET', path: '/dem-da-nop' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => sv.demDaNop(ctx, [...new Set((i.branchCodes ?? '').split(',').map((b) => b.trim()).filter(Boolean))]),
});

export const demDaNopGet = defineAction({
  id: 'kiem-ke-ksnb.dem.da-nop-get', title: 'Số đã đếm của một phiếu đã nộp (không có tồn sổ)', tags,
  permission: 'kiem-ke-ksnb:count-entry-create', effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ code, branchCode }), output: out,
  expose: { http: { method: 'GET', path: '/dem-da-nop/:code' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => sv.demDaNopGet(ctx, i.code, i.branchCode),
});

export default [demTasks, demGet, demGhi, demNgoai, demNop, demTraMa, demDaNop, demDaNopGet];
