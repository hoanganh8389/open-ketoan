/**
 * Nhiệm vụ kiểm kê (KK01 kế hoạch, KK02 tạo / giao, KK06 chốt và đối chiếu, KK07 biên bản chênh lệch).
 * Đường dẫn dưới /api/v1/m/kiem-ke-ksnb.
 */
// [2026-12-19 10:57 AM kiennt] NT-KHO-020 — lệnh nhiệm vụ kiểm kê (đóng góp)
import { defineAction, z, type ActionContext } from '@bizcity/module-sdk';
import { branchCodes, pickedBranches } from '../branches.js';
import * as sv from '../service.js';
import { hasSeat } from '../seat.js';
import { branchOfTask } from '../store.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
const code = z.string().trim().min(1).max(64);
const person = z.object({ id: z.string().trim().min(1).max(64), name: z.string().trim().max(200).default('') });
const status = z.enum(['nhap', 'da-giao', 'dang-dem', 'cho-dem-2', 'cho-chot', 'da-chot', 'da-lap-bb', 'hoan-thanh', 'da-huy']);
const out = z.record(z.string(), z.unknown());
const tags = ['Kiểm kê — nhiệm vụ'];
// [2026-12-30 08:46 AM kiennt] NT-KHO-020 — lệnh đọc khai tham số chi nhánh để người được gán theo chi nhánh đọc được (đóng góp)
const branchCode = z.string().trim().max(32).optional();
const byTask = (ctx: ActionContext, c: string) => ctx.data.module((tx) => branchOfTask(tx, c));

export const danhMucGet = defineAction({
  id: 'kiem-ke-ksnb.danh-muc.get', title: 'Danh mục chung của kiểm kê / KSNB', tags,
  permission: 'kiem-ke-ksnb:count-task-read', effect: 'read', idempotency: 'none', errors: ['FORBIDDEN'],
  input: z.object({ branchCodes: z.string().trim().max(500).optional() }), output: out,
  expose: { http: { method: 'GET', path: '/danh-muc' }, mcp: false, ai: 'deny' },
  handler: async (ctx) => sv.danhMuc(ctx),
});

export const nhiemVuList = defineAction({
  id: 'kiem-ke-ksnb.nhiem-vu.list', title: 'Danh sách nhiệm vụ kiểm kê', tags,
  permission: 'kiem-ke-ksnb:count-task-read', effect: 'read', idempotency: 'none', errors: ['FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({ from: day.optional(), to: day.optional(), branchCodes, branchCode: z.string().trim().max(32).optional(), status: status.optional() }),
  output: out,
  expose: { http: { method: 'GET', path: '/nhiem-vu' }, mcp: true, ai: 'read' },
  handler: async (ctx, i) => sv.listNhiemVu(ctx, { ...i, branches: pickedBranches(i) }),
});

export const nhiemVuGet = defineAction({
  id: 'kiem-ke-ksnb.nhiem-vu.get', title: 'Xem nhiệm vụ kiểm kê (dòng, đối chiếu, nhật ký)', tags,
  permission: 'kiem-ke-ksnb:count-task-read', effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ code, branchCode }), output: out,
  expose: { http: { method: 'GET', path: '/nhiem-vu/:code' }, mcp: true, ai: 'read' },
  handler: async (ctx, i) => sv.getNhiemVu(ctx, i.code, i.branchCode),
});

export const nhiemVuSave = defineAction({
  id: 'kiem-ke-ksnb.nhiem-vu.save', title: 'Lưu nháp / giao nhiệm vụ kiểm kê', tags,
  permission: 'kiem-ke-ksnb:count-task-manage', effect: 'write', seat: 'optional', sideEffects: ['documents'], idempotency: 'required', errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({
    code: code.optional(), version: z.coerce.number().int().optional(),
    branchCode: z.string().trim().min(1, 'Chưa chọn chi nhánh').max(32), warehouseCode: z.string().trim().max(64).default(''),
    kind: z.enum(['luan-phien', 'toan-bo', 'dot-xuat']).default('luan-phien'), countDate: day,
    dueAt: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/, 'Hạn hoàn thành không đúng dạng'),
    note: z.string().trim().max(2000).default(''), counters: z.array(person).max(20).default([]),
    skus: z.array(z.object({ sku: z.string().trim().min(1).max(64), risk: z.enum(['A', 'B', 'C']).optional(), reason: z.string().trim().max(200).optional() })).max(1000).default([]),
    assign: z.boolean().default(false),
    toShop: z.boolean().default(false),
  }),
  output: out,
  expose: { http: { method: 'POST', path: '/nhiem-vu' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'kiem-ke-ksnb.nhiem-vu', objectId: (_i, o) => String(((o as { task?: { code?: string } }).task?.code) ?? '') || undefined },
  branchOf: async (_ctx, i) => i.branchCode,
  handler: async (ctx, i) => { await hasSeat(ctx, 'kiem-ke-ksnb:count-task-manage'); return sv.luuNhiemVu(ctx, i); },
});

export const nhiemVuCancel = defineAction({
  id: 'kiem-ke-ksnb.nhiem-vu.cancel', title: 'Huỷ nhiệm vụ kiểm kê', tags,
  permission: 'kiem-ke-ksnb:count-task-manage', effect: 'write', seat: 'optional', sideEffects: ['documents'], idempotency: 'required', errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ code, reason: z.string().trim().max(1000).default('') }), output: out,
  expose: { http: { method: 'POST', path: '/nhiem-vu/:code/cancel' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'kiem-ke-ksnb.nhiem-vu', objectId: (i) => i.code },
  branchOf: async (ctx, i) => byTask(ctx, i.code),
  handler: async (ctx, i) => { await hasSeat(ctx, 'kiem-ke-ksnb:count-task-manage'); return sv.huyNhiemVu(ctx, i.code, i.reason); },
});

export const deXuatGet = defineAction({
  id: 'kiem-ke-ksnb.nhiem-vu.de-xuat', title: 'Đề xuất SKU kiểm kê theo rủi ro', tags,
  permission: 'kiem-ke-ksnb:count-task-manage', effect: 'read', idempotency: 'none', errors: ['FORBIDDEN'],
  input: z.object({ branchCode: z.string().trim().min(1).max(32), warehouseCode: z.string().trim().max(64).default(''), exceptCode: z.string().trim().max(64).optional() }),
  output: out,
  expose: { http: { method: 'GET', path: '/de-xuat' }, mcp: true, ai: 'read' },
  handler: async (ctx, i) => sv.deXuat(ctx, i.branchCode, i.warehouseCode, i.exceptCode || undefined),
});

export const traSkuGet = defineAction({
  id: 'kiem-ke-ksnb.nhiem-vu.tra-sku', title: 'Tra mặt hàng để thêm vào nhiệm vụ', tags,
  permission: 'kiem-ke-ksnb:count-task-manage', effect: 'read', idempotency: 'none', errors: ['FORBIDDEN'],
  input: z.object({ branchCode: z.string().trim().min(1).max(32), q: z.string().trim().min(1).max(200), exceptCode: z.string().trim().max(64).optional() }),
  output: out,
  expose: { http: { method: 'GET', path: '/tra-sku' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => sv.traSku(ctx, i.branchCode, i.q, i.exceptCode || undefined),
});

export const nguoiDemList = defineAction({
  id: 'kiem-ke-ksnb.nguoi-dem.list', title: 'Người có quyền đếm tại chi nhánh (HT12)', tags,
  permission: 'kiem-ke-ksnb:count-task-manage', effect: 'read', idempotency: 'none', errors: ['FORBIDDEN'],
  input: z.object({ branchCode: z.string().trim().min(1).max(32) }), output: out,
  expose: { http: { method: 'GET', path: '/nguoi-dem' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => sv.nguoiDem(ctx, i.branchCode),
});

export const dem2Assign = defineAction({
  id: 'kiem-ke-ksnb.nhiem-vu.dem2', title: 'Chọn người đếm lần hai', tags,
  permission: 'kiem-ke-ksnb:count-task-manage', effect: 'write', seat: 'optional', sideEffects: ['documents'], idempotency: 'required', errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ code, counter: person }), output: out,
  expose: { http: { method: 'POST', path: '/nhiem-vu/:code/dem2' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'kiem-ke-ksnb.nhiem-vu', objectId: (i) => i.code },
  branchOf: async (ctx, i) => byTask(ctx, i.code),
  handler: async (ctx, i) => { await hasSeat(ctx, 'kiem-ke-ksnb:count-task-manage'); return sv.giaoDem2(ctx, i.code, i.counter); },
});

export const traLaiAct = defineAction({
  id: 'kiem-ke-ksnb.nhiem-vu.tra-lai', title: 'Trả lại dòng để đếm bổ sung', tags,
  permission: 'kiem-ke-ksnb:count-task-manage', effect: 'write', seat: 'optional', sideEffects: ['documents'], idempotency: 'required', errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ code, skus: z.array(z.string().trim().min(1).max(64)).max(1000), reason: z.string().trim().max(1000).default('') }), output: out,
  expose: { http: { method: 'POST', path: '/nhiem-vu/:code/tra-lai' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'kiem-ke-ksnb.nhiem-vu', objectId: (i) => i.code },
  branchOf: async (ctx, i) => byTask(ctx, i.code),
  handler: async (ctx, i) => { await hasSeat(ctx, 'kiem-ke-ksnb:count-task-manage'); return sv.traLai(ctx, i.code, i.skus, i.reason); },
});

export const chotAct = defineAction({
  id: 'kiem-ke-ksnb.nhiem-vu.chot', title: 'Chốt kết quả kiểm kê', tags,
  permission: 'kiem-ke-ksnb:count-task-manage', effect: 'write', seat: 'optional', sideEffects: ['documents'], idempotency: 'required', errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ code }), output: out,
  expose: { http: { method: 'POST', path: '/nhiem-vu/:code/chot' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'kiem-ke-ksnb.nhiem-vu', objectId: (i) => i.code },
  branchOf: async (ctx, i) => byTask(ctx, i.code),
  handler: async (ctx, i) => { await hasSeat(ctx, 'kiem-ke-ksnb:count-task-manage'); return sv.chot(ctx, i.code); },
});

const reportRow = z.object({ cause: z.string().trim().max(200).optional(), expl: z.string().trim().max(2000).optional(), handle: z.string().trim().max(200).optional() });

export const bienBanSave = defineAction({
  id: 'kiem-ke-ksnb.bien-ban.save', title: 'Lưu biên bản chênh lệch kiểm kê', tags,
  permission: 'kiem-ke-ksnb:count-task-manage', effect: 'write', seat: 'optional', sideEffects: ['documents'], idempotency: 'required', errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ code, rows: z.record(z.string(), reportRow).default({}) }), output: out,
  expose: { http: { method: 'POST', path: '/nhiem-vu/:code/bien-ban' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'kiem-ke-ksnb.nhiem-vu', objectId: (i) => i.code },
  branchOf: async (ctx, i) => byTask(ctx, i.code),
  handler: async (ctx, i) => { await hasSeat(ctx, 'kiem-ke-ksnb:count-task-manage'); return sv.luuBienBan(ctx, i.code, i.rows); },
});

export const bienBanGui = defineAction({
  id: 'kiem-ke-ksnb.bien-ban.gui', title: 'Gửi đề xuất điều chỉnh (gắn biên bản kiểm kê KHO02 nháp)', tags,
  permission: 'kiem-ke-ksnb:count-task-manage', effect: 'write', seat: 'optional', sideEffects: ['documents'], idempotency: 'required', errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ code, proposal: z.object({ id: z.string().trim().min(1).max(64), docNo: z.string().trim().min(1).max(64) }) }), output: out,
  expose: { http: { method: 'POST', path: '/nhiem-vu/:code/bien-ban/gui' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'kiem-ke-ksnb.nhiem-vu', objectId: (i) => i.code },
  branchOf: async (ctx, i) => byTask(ctx, i.code),
  handler: async (ctx, i) => { await hasSeat(ctx, 'kiem-ke-ksnb:count-task-manage'); return sv.guiBienBan(ctx, i.code, i.proposal); },
});

export const anhGet = defineAction({
  id: 'kiem-ke-ksnb.anh.get', title: 'Ảnh và nhật ký của một dòng kiểm kê', tags,
  permission: 'kiem-ke-ksnb:count-task-read', effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ code, branchCode, sku: z.string().trim().min(1).max(64) }), output: out,
  expose: { http: { method: 'GET', path: '/nhiem-vu/:code/anh' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => sv.anhDong(ctx, i.code, i.sku, i.branchCode),
});

export default [danhMucGet, nhiemVuList, nhiemVuGet, nhiemVuSave, nhiemVuCancel, deXuatGet, traSkuGet, nguoiDemList, dem2Assign, traLaiAct, chotAct, bienBanSave, bienBanGui, anhGet];
