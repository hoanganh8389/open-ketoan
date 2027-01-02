// @bizcity-layer D modules/ke-toan
// [2027-01-02 05:38 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — API nguồn bán không quầy: hỏi phễu, bật, tắt theo chi nhánh (NGUON-CRM-STORE-DAY §8, §13)
/**
 *   GET  /api/v1/retail/sources/:source                      phễu: active · closing · off (khoá của nguồn hỏi được, documents:write)
 *   POST /api/v1/ke-toan/retail-sources/:source/enable       bật cho một chi nhánh (settings:write, bắt buộc lý do)
 *   POST /api/v1/ke-toan/retail-sources/:source/disable      đặt ngày cuối cho một chi nhánh (settings:write, bắt buộc lý do)
 * Sổ được hỏi / được đổi là sổ của người gọi (khoá API hoặc phiên); không tham số nào chọn được sổ khác.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { defineAction, mountActions, sameTx, type ActionContext, type AnyActionDef } from '@bizcity/platform/core/actions';
import { workspaceWhere } from '@bizcity/module-sdk';
import { batNguon, hoiPheu, laNgay, tatNguon, type NoiGhi } from './khoang-ngay.js';

const tags = ['Kế toán: nguồn bán không quầy'];
const ngay = z.string().refine(laNgay, 'Ngày có thật, dạng YYYY-MM-DD');
const source = z.string().trim().regex(/^[a-z][a-z0-9-]{0,31}$/, 'Mã nguồn: chữ thường, số, dấu gạch').describe('mã nguồn, vd cake');
const branchCode = z.string().trim().min(1).max(32);
const reason = z.string().trim().min(3, 'Nêu lý do').max(500);
const lyDoOut = z.object({ message: z.string(), hint: z.string(), help_code: z.string() });
const pheuOut = z.object({
  source: z.string(), funnel: z.enum(['active', 'closing', 'off']), holds: z.array(z.string()), branches: z.array(z.string()), since: z.string().nullable(),
  windows: z.array(z.object({ branchCode: z.string(), from: z.string(), until: z.string().nullable() })), reason: z.string().nullable(), reasonDetail: lyDoOut.nullable(),
});
const doiOut = z.object({ changed: z.boolean(), source: pheuOut });

/** Chi nhánh mà ghế của người gọi mang quyền cài đặt; người chỉ quản CN01 không bật được CN02. */
const noiGhi = async (ctx: ActionContext): Promise<NoiGhi> => ({ branches: ctx.branchScope, where: (await workspaceWhere(ctx, 'settings:write', { branch: 'id' })).where });

export const retailSourceActions: AnyActionDef[] = [
  defineAction({
    id: 'ke-toan.retail-source.status', title: 'Hỏi phễu của một nguồn bán: đang nhận, đang đóng dần hay tắt', tags,
    permission: 'documents:write', effect: 'read', idempotency: 'none',
    input: z.object({ source }), output: pheuOut, expose: { http: { method: 'GET', path: '/api/v1/retail/sources/:source' }, mcp: false, ai: 'read' },
    handler: (ctx, i) => sameTx(ctx.data.tx, (trx) => hoiPheu(trx, ctx.legacyAuth.tenantId, i.source)),
  }),
  defineAction({
    id: 'ke-toan.retail-source.enable', title: 'Bật nguồn bán không quầy cho một chi nhánh: chứng từ của nguồn chờ đóng ngày mới ghi sổ', tags,
    permission: 'settings:write', effect: 'write', seat: 'optional', sideEffects: ['settings'], idempotency: 'natural',
    input: z.object({ source, branchCode, from: ngay.optional().describe('ngày bắt đầu nhận; sớm nhất hôm nay, trống = ngày mai'), reason }),
    output: doiOut, expose: { http: { method: 'POST', path: '/api/v1/ke-toan/retail-sources/:source/enable' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'tenant', objectId: () => 'retail_sources' },
    handler: (ctx, i) => sameTx(ctx.data.tx, async (trx) => ({ changed: await batNguon(trx, ctx.legacyAuth, await noiGhi(ctx), i), source: await hoiPheu(trx, ctx.legacyAuth.tenantId, i.source) })),
  }),
  defineAction({
    id: 'ke-toan.retail-source.disable', title: 'Tắt nguồn bán ở một chi nhánh bằng ngày cuối; chứng từ đang chờ vẫn chờ đóng ngày', tags,
    permission: 'settings:write', effect: 'write', seat: 'optional', sideEffects: ['settings'], idempotency: 'natural',
    input: z.object({ source, branchCode, until: ngay.optional().describe('ngày cuối còn nhận; trống = sớm nhất được phép'), reason }),
    output: doiOut, expose: { http: { method: 'POST', path: '/api/v1/ke-toan/retail-sources/:source/disable' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'tenant', objectId: () => 'retail_sources' },
    handler: (ctx, i) => sameTx(ctx.data.tx, async (trx) => ({ changed: await tatNguon(trx, ctx.legacyAuth, await noiGhi(ctx), i), source: await hoiPheu(trx, ctx.legacyAuth.tenantId, i.source) })),
  }),
];

export async function retailSourceRoutes(app: FastifyInstance): Promise<void> {
  mountActions(app, retailSourceActions);
}
