/** Cảnh báo kiểm soát nội bộ (KSNB05): danh sách, nhận xử lý → yêu cầu giải trình → giải trình → kết luận, tạo thủ công, quét cận hạn. */
// [2026-12-19 10:57 AM kiennt] NT-KHO-020 — lệnh xử lý cảnh báo (đóng góp)
// [2026-12-22 03:45 PM kiennt] NT-KHO-020 — RS-03: xem cảnh báo cần control-read; cửa hàng đọc bằng lệnh riêng quyền giai-trinh; không mở cho trợ lý (đóng góp)
import { defineAction, z, type ActionContext, type ErrorCode } from '@bizcity/module-sdk';
import { branchCodes, pickedBranches } from '../branches.js';
import * as sv from '../service.js';
import { hasSeat } from '../seat.js';
import { branchOfAlert } from '../store.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
const code = z.string().trim().min(1).max(64);
const out = z.record(z.string(), z.unknown());
const tags = ['KSNB — cảnh báo'];
const level = z.enum(['cao', 'trung-binh', 'ra-soat']);
const byAlert = (ctx: ActionContext, c: string) => ctx.data.module((tx) => branchOfAlert(tx, c));
const W = { effect: 'write' as const, seat: 'optional' as const, sideEffects: ['documents' as const], idempotency: 'required' as const, errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'] as ErrorCode[] };

export const canhBaoList = defineAction({
  id: 'kiem-ke-ksnb.canh-bao.list', title: 'Danh sách cảnh báo KSNB', tags,
  permission: 'kiem-ke-ksnb:control-read', effect: 'read', idempotency: 'none', errors: ['FORBIDDEN', 'VALIDATION_ERROR'],
  input: z.object({
    branchCodes, branchCode: z.string().trim().max(32).optional(), status: z.enum(['moi', 'dang-xac-minh', 'cho-giai-trinh', 'da-ket-luan']).optional(), level: level.optional(),
    kind: z.enum(['kk-vuot-nguong', 'nghi-that-thoat', 'can-han', 'huy-kiem-ke', 'thu-cong']).optional(), from: day.optional(), to: day.optional(),
  }),
  output: out,
  expose: { http: { method: 'GET', path: '/canh-bao' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => sv.listCanhBao(ctx, { ...i, branches: pickedBranches(i) }),
});

export const canhBaoCuaToi = defineAction({
  id: 'kiem-ke-ksnb.canh-bao.cua-toi', title: 'Cảnh báo cửa hàng phải / đã giải trình (KSNB06)', tags,
  permission: 'kiem-ke-ksnb:alert-explain', effect: 'read', idempotency: 'none', errors: ['FORBIDDEN'],
  input: z.object({ branchCodes: z.string().trim().max(500).optional() }), output: out,
  expose: { http: { method: 'GET', path: '/canh-bao-cua-toi' }, mcp: false, ai: 'deny' },
  handler: async (ctx) => sv.canhBaoCuaToi(ctx),
});

export const canhBaoGet = defineAction({
  id: 'kiem-ke-ksnb.canh-bao.get', title: 'Xem cảnh báo (lịch sử xử lý)', tags,
  permission: 'kiem-ke-ksnb:control-read', effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ code, branchCode: z.string().trim().max(32).optional() }), output: out,
  expose: { http: { method: 'GET', path: '/canh-bao/:code' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => sv.getCanhBao(ctx, i.code, i.branchCode),
});

export const canhBaoCuaToiGet = defineAction({
  id: 'kiem-ke-ksnb.canh-bao.cua-toi-get', title: 'Cửa hàng xem cảnh báo cần giải trình', tags,
  permission: 'kiem-ke-ksnb:alert-explain', effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ code, branchCode: z.string().trim().max(32).optional() }), output: out,
  expose: { http: { method: 'GET', path: '/canh-bao-cua-toi/:code' }, mcp: false, ai: 'deny' },
  handler: async (ctx, i) => sv.getCanhBaoCuaToi(ctx, i.code, i.branchCode),
});

const version = z.coerce.number().int().optional();

export const canhBaoNhan = defineAction({
  id: 'kiem-ke-ksnb.canh-bao.nhan', title: 'Nhận xử lý cảnh báo', tags, permission: 'kiem-ke-ksnb:alert-handle', ...W,
  input: z.object({ code, version }), output: out,
  expose: { http: { method: 'POST', path: '/canh-bao/:code/nhan' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'kiem-ke-ksnb.canh-bao', objectId: (i) => i.code },
  branchOf: async (ctx, i) => byAlert(ctx, i.code),
  handler: async (ctx, i) => { await hasSeat(ctx, 'kiem-ke-ksnb:alert-handle'); return sv.buocCanhBao(ctx, i.code, 'nhan', i); },
});

export const canhBaoYeuCau = defineAction({
  id: 'kiem-ke-ksnb.canh-bao.yeu-cau', title: 'Yêu cầu cửa hàng giải trình', tags, permission: 'kiem-ke-ksnb:alert-handle', ...W,
  input: z.object({ code, version, note: z.string().trim().max(2000).default('') }), output: out,
  expose: { http: { method: 'POST', path: '/canh-bao/:code/yeu-cau' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'kiem-ke-ksnb.canh-bao', objectId: (i) => i.code },
  branchOf: async (ctx, i) => byAlert(ctx, i.code),
  handler: async (ctx, i) => { await hasSeat(ctx, 'kiem-ke-ksnb:alert-handle'); return sv.buocCanhBao(ctx, i.code, 'yeu-cau', i); },
});

export const canhBaoGiaiTrinh = defineAction({
  id: 'kiem-ke-ksnb.canh-bao.giai-trinh', title: 'Gửi giải trình cảnh báo', tags, permission: 'kiem-ke-ksnb:alert-explain', ...W,
  input: z.object({ code, version, note: z.string().trim().max(4000).default('') }), output: out,
  expose: { http: { method: 'POST', path: '/canh-bao/:code/giai-trinh' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'kiem-ke-ksnb.canh-bao', objectId: (i) => i.code },
  branchOf: async (ctx, i) => byAlert(ctx, i.code),
  handler: async (ctx, i) => { await hasSeat(ctx, 'kiem-ke-ksnb:alert-explain'); return sv.buocCanhBao(ctx, i.code, 'giai-trinh', i); },
});

export const canhBaoKetLuan = defineAction({
  id: 'kiem-ke-ksnb.canh-bao.ket-luan', title: 'Kết luận cảnh báo', tags, permission: 'kiem-ke-ksnb:alert-handle', ...W,
  input: z.object({ code, version, conclusion: z.enum(['vi-pham', 'khong-vi-pham', 'loi-quy-trinh']).optional(), reason: z.string().trim().max(4000).default('') }), output: out,
  expose: { http: { method: 'POST', path: '/canh-bao/:code/ket-luan' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'kiem-ke-ksnb.canh-bao', objectId: (i) => i.code },
  branchOf: async (ctx, i) => byAlert(ctx, i.code),
  handler: async (ctx, i) => { await hasSeat(ctx, 'kiem-ke-ksnb:alert-handle'); return sv.buocCanhBao(ctx, i.code, 'ket-luan', i); },
});

export const canhBaoGhiChu = defineAction({
  id: 'kiem-ke-ksnb.canh-bao.ghi-chu', title: 'Thêm ghi chú xác minh', tags, permission: 'kiem-ke-ksnb:alert-handle', ...W,
  input: z.object({ code, note: z.string().trim().max(2000).default('') }), output: out,
  expose: { http: { method: 'POST', path: '/canh-bao/:code/ghi-chu' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'kiem-ke-ksnb.canh-bao', objectId: (i) => i.code },
  branchOf: async (ctx, i) => byAlert(ctx, i.code),
  handler: async (ctx, i) => { await hasSeat(ctx, 'kiem-ke-ksnb:alert-handle'); return sv.ghiChuCanhBao(ctx, i.code, i.note); },
});

export const canhBaoTao = defineAction({
  id: 'kiem-ke-ksnb.canh-bao.tao', title: 'Tạo cảnh báo thủ công', tags, permission: 'kiem-ke-ksnb:alert-handle', ...W,
  input: z.object({
    branchCode: z.string().trim().min(1, 'Chưa chọn cửa hàng').max(32), object: z.string().trim().max(500).default(''), level: level.default('trung-binh'),
    rule: z.string().trim().max(500).default(''), sku: z.string().trim().max(64).optional(), docRef: z.string().trim().max(200).optional(), note: z.string().trim().max(2000).optional(),
  }),
  output: out,
  expose: { http: { method: 'POST', path: '/canh-bao' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'kiem-ke-ksnb.canh-bao', objectId: (_i, o) => String(((o as { alert?: { code?: string } }).alert?.code) ?? '') || undefined },
  branchOf: async (_ctx, i) => i.branchCode,
  handler: async (ctx, i) => { await hasSeat(ctx, 'kiem-ke-ksnb:alert-handle'); return sv.taoCanhBao(ctx, i); },
});

export const canhBaoQuet = defineAction({
  id: 'kiem-ke-ksnb.canh-bao.quet', title: 'Quét cảnh báo hàng cận hạn', tags, permission: 'kiem-ke-ksnb:alert-handle', ...W,
  input: z.object({}), output: out,
  expose: { http: { method: 'POST', path: '/canh-bao/quet' }, mcp: false, ai: 'deny' },
  handler: async (ctx) => { await hasSeat(ctx, 'kiem-ke-ksnb:alert-handle'); return sv.quetCanhBao(ctx); },
});

export default [canhBaoList, canhBaoCuaToi, canhBaoCuaToiGet, canhBaoGet, canhBaoNhan, canhBaoYeuCau, canhBaoGiaiTrinh, canhBaoKetLuan, canhBaoGhiChu, canhBaoTao, canhBaoQuet];
