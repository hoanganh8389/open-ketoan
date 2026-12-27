// [2026-12-27 11:55 AM Johnny Chu - Chu Hoàng Anh] BL-05-B2 — action hồ sơ ngoại lệ (UAT35–UAT37): mở, danh sách, chi tiết, làm một bước
/**
 *   POST /api/v1/m/tra-cuu/ho-so            tra-cuu.ho-so.mo     mở hồ sơ thiếu hàng cho một phiếu chuyển kho còn hàng chờ nhận
 *   GET  /api/v1/m/tra-cuu/ho-so            tra-cuu.ho-so.list   danh sách (lọc đang mở), trong phạm vi chi nhánh người xem
 *   GET  /api/v1/m/tra-cuu/ho-so/:id        tra-cuu.ho-so.get    chi tiết: trạng thái, điều còn thiếu để đóng, ba vai, lịch sử, số còn lệch
 *   POST /api/v1/m/tra-cuu/ho-so/:id/buoc   tra-cuu.ho-so.buoc   giao, nhận, giải trình, kiểm lại, đóng, mở lại, bình luận
 */
import { defineAction, Errors, workspaceWhere, z, type ActionContext } from '@bizcity/module-sdk';
import { chiNhanhCua, getHoSo, lamMotBuoc, listHoSo, moHoSo, P_LAM, P_QUAN_LY, P_XEM } from '../ho-so.js';
import type { Lenh } from '../domain/ho-so-ngoai-le.js';

const tags = ['Hồ sơ ngoại lệ'];

/**
 * Action ghi khai ghế (SC-ACT-3): chặn người không có ghế nào làm được việc này. Cùng khuôn seatReaches của module pos: bizcity_read.branches
 * chưa có id nên chưa đặt `where` vào truy vấn theo mã chi nhánh; nơi ghi theo mã vẫn do branchOf (hook quyen-chi-nhanh của app) giữ.
 */
async function coGhe(ctx: ActionContext, permission: `${string}:${string}`): Promise<void> {
  if ((await workspaceWhere(ctx, permission, { branch: 'branch_id' })).empty) throw Errors.forbidden(`Bạn không có ghế nào làm được việc này (${permission})`);
}
const Id = z.string().trim().regex(/^\d{1,18}$/, 'Mã hồ sơ là số');
const Out = z.record(z.string(), z.unknown());
/** Chi nhánh đang làm việc: người có quyền theo chi nhánh gửi kèm để lớp phân quyền cộng quyền tại chi nhánh đó. */
const Bc = z.string().trim().min(1).max(32).optional().describe('Chi nhánh đang làm việc (người có quyền theo chi nhánh)');

const mo = defineAction({
  id: 'tra-cuu.ho-so.mo', title: 'Mở hồ sơ ngoại lệ thiếu hàng chuyển kho', tags,
  permission: P_QUAN_LY, effect: 'write', seat: 'optional', sideEffects: ['documents'], idempotency: 'required', errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ transferId: z.string().trim().regex(/^\d{1,18}$/, 'Mã phiếu chuyển kho là số') }), output: Out,
  expose: { http: { method: 'POST', path: '/ho-so' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'tra-cuu.ho-so', objectId: (i) => `kho.transfer:${i.transferId}` },
  handler: async (ctx, { transferId }) => { await coGhe(ctx, P_QUAN_LY); return moHoSo(ctx, transferId); },
});

const list = defineAction({
  id: 'tra-cuu.ho-so.list', title: 'Danh sách hồ sơ ngoại lệ', tags,
  permission: P_XEM, effect: 'read', idempotency: 'none', errors: ['VALIDATION_ERROR'],
  input: z.object({ dangMo: z.enum(['true', 'false']).optional(), branchCode: z.string().trim().min(1).max(32).optional().describe('Chi nhánh đang làm việc (người có quyền theo chi nhánh)') }), output: Out,
  expose: { http: { method: 'GET', path: '/ho-so' }, mcp: false, ai: 'read' },
  branchOf: async (_ctx, i) => i.branchCode ?? null,
  handler: async (ctx, { dangMo, branchCode }) => listHoSo(ctx, dangMo === undefined ? undefined : dangMo === 'true', branchCode),
});

const get = defineAction({
  id: 'tra-cuu.ho-so.get', title: 'Chi tiết hồ sơ ngoại lệ', tags,
  permission: P_XEM, effect: 'read', idempotency: 'none', errors: ['NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: Id, branchCode: Bc }), output: Out,
  expose: { http: { method: 'GET', path: '/ho-so/:id' }, mcp: false, ai: 'read' },
  branchOf: async (ctx, i) => chiNhanhCua(ctx, i.id, i.branchCode),
  handler: async (ctx, { id }) => getHoSo(ctx, id),
});

/** Ghế = vai trò ở một phạm vi, cùng khuôn ghế của việc lõi (core.task.create). */
const Seat = z.object({ role: z.string().trim().min(1).max(60), scope: z.object({ type: z.enum(['tenant', 'branch', 'warehouse', 'org_unit']), id: z.string().regex(/^\d{1,18}$/).optional() }) });
const Buoc = z.discriminatedUnion('buoc', [
  z.object({ buoc: z.literal('giao'), seat: Seat, han: z.string().datetime({ offset: true }) }),
  z.object({ buoc: z.literal('nhan') }),
  z.object({ buoc: z.literal('giai_trinh'), noiDung: z.string().max(4000), bangChung: z.array(z.string().max(500)).max(50) }),
  z.object({ buoc: z.literal('kiem') }),
  z.object({ buoc: z.literal('dong') }),
  z.object({ buoc: z.literal('mo_lai'), lyDo: z.string().max(2000) }),
  z.object({ buoc: z.literal('binh_luan'), noiDung: z.string().max(4000) }),
]);

const buoc = defineAction({
  id: 'tra-cuu.ho-so.buoc', title: 'Làm một bước trên hồ sơ ngoại lệ', tags,
  permission: P_LAM, effect: 'write', seat: 'optional', sideEffects: ['documents'], idempotency: 'required', errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({ id: Id, branchCode: Bc, lenh: Buoc }), output: Out,
  expose: { http: { method: 'POST', path: '/ho-so/:id/buoc' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'tra-cuu.ho-so', objectId: (i) => i.id },
  branchOf: async (ctx, i) => chiNhanhCua(ctx, i.id, i.branchCode),
  handler: async (ctx, { id, lenh }) => {
    await coGhe(ctx, P_LAM);
    const l: Lenh = lenh.buoc === 'giao'
      ? { buoc: 'giao', han: lenh.han, ghe: { vaiTro: lenh.seat.role, phamVi: lenh.seat.scope.id ? `${lenh.seat.scope.type}:${lenh.seat.scope.id}` : lenh.seat.scope.type } }
      : lenh;
    return lamMotBuoc(ctx, id, l);
  },
});

export const hoSoActions = [mo, list, get, buoc];
