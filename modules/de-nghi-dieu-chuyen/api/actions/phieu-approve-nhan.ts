/**
 * POST /api/v1/m/de-nghi-dieu-chuyen/phieu/:id/duyet-nhan — shop NHẬN duyệt đề nghị chuyển về mình (máy bán), cùng ba bước prepare / record /
 * abort như `phieu.approve`. Khác: quyền `de-nghi-dieu-chuyen:request-receiver-approve` và branchOf = chi nhánh NHẬN (nhân viên chỉ duyệt được đề nghị
 * chuyển về shop của mình). Phiếu KHO01 vẫn do màn gọi `POST /api/v1/kho/transfers` bằng phiên người duyệt (cần kho:transfer-create tại shop
 * nhận); khuôn phiếu mang `deNghiId` — lớp phân quyền chi nhánh kiểm đề nghị rồi tính yêu cầu ở shop nhận.
 */
// [2026-12-09 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-107: shop nhận duyệt đề nghị điều chuyển trên máy bán (đóng góp)
import { defineAction, z } from '@bizcity/module-sdk';
import { P_DUYET_NHAN, duyetDeNghi } from '../service.js';
import { toBranchOfClaim } from '../store.js';

export default defineAction({
  id: 'de-nghi-dieu-chuyen.phieu.approve-nhan', title: 'Shop nhận duyệt đề nghị điều chuyển (lập phiếu chuyển kho KHO01)', tags: ['Đề nghị điều chuyển'],
  permission: P_DUYET_NHAN, effect: 'write', sideEffects: ['documents'], idempotency: 'required',
  errors: ['VALIDATION_ERROR', 'CONFLICT', 'NOT_FOUND', 'FORBIDDEN'],
  input: z.object({
    id: z.string().trim().min(1).max(32), branchCode: z.string().trim().max(32).optional(), step: z.enum(['prepare', 'record', 'abort']).default('prepare'), note: z.string().trim().max(500).optional(),
    transfer: z.object({ id: z.string().trim().max(32), docNo: z.string().trim().max(64), status: z.string().trim().max(32).optional() }).optional(),
  }),
  output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'POST', path: '/phieu/:id/duyet-nhan' }, mcp: false, ai: 'deny' },
  evidence: { objectType: 'de-nghi-dieu-chuyen.phieu', objectId: (i) => i.id },
  branchOf: async (ctx, i) => ctx.data.module((tx) => toBranchOfClaim(tx, i.id, i.branchCode)),
  handler: async (ctx, { id, branchCode: _b, ...i }) => duyetDeNghi(ctx, id, { ...i, asReceiver: true }),
});
