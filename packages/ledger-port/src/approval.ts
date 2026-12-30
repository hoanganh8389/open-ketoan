// @bizcity-layer P ledger-port
// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-12-30 01:50 AM Johnny Chu - Chu Hoàng Anh] TRINH-DUYET — cổng cấp duyệt chung cho module (giao quyền: Nguyễn Văn Thủy đóng dấu thay).
//   Một khung trình duyệt cho mọi loại chứng từ: số cấp phải duyệt = chính sách approval.levels@1 `DUYET.<LOẠI>[.<CHI NHÁNH>]`
//   (theo số tiền, nâng cấp theo số lượng / vị trí người lập). Module không đọc bảng chính sách: hỏi qua ctx.port(APPROVAL).
import { definePort, providePort, type PortCall } from '@bizcity/platform/core/ports';

export interface ApprovalAsk { amount: number; quantity?: number; branchCode?: string | null; at?: string }
export interface ApprovalLevels { count: number; levels: { permission: string }[]; policyKey: string; version: number }

/** Những gì module gọi qua ctx.port(APPROVAL). */
export interface ApprovalPort {
  /** Số cấp phải duyệt cho chứng từ loại `type` (mã loại workflow, vd `nhan-su.bang-luong`); null = chưa phát hành chính sách. Người lập = người gọi. */
  levels(type: string, x: ApprovalAsk): Promise<ApprovalLevels | null>;
  // [2026-12-30 01:20 PM Johnny Chu - Chu Hoàng Anh] VONG-DOI — vòng đời chung cho module: khâu áp cho phiếu, khâu đang chờ theo vết (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
  // [2026-12-30 02:06 PM Johnny Chu - Chu Hoàng Anh] APPROVAL-FLOW — đổi tên sang tiếng Anh; 02:31 PM gọn: ai duyệt = quyền của cấp (module tự kiểm bằng ctx.can) (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
  /** Quy trình duyệt của phiếu loại `type` (khai `approvalFlows` ở tệp quyền): cấp áp dụng, cấp đang chờ theo vết (null = tới Duyệt cuối). */
  flow(type: string, x: { amount: number; trail: FlowTrailEntry[] }): Promise<FlowState>;
}
/** Vết: 'submit' = trình duyệt, 'edit' = sửa phiếu (chạy lại), còn lại = mã cấp đã duyệt. */
export interface FlowTrailEntry { step: string; by?: string; at?: string }
export interface FlowLevelState { key: string; label: string; permission: string }
export interface FlowState {
  /** Đang trình duyệt (lần gần nhất của vết là 'submit'). */
  submitted: boolean;
  levels: (FlowLevelState & { done: boolean })[];
  /** Cấp đang chờ; null = tới Duyệt cuối. */
  pending: FlowLevelState | null;
  final: { label: string; permission: string; posts: boolean };
  submit: { label: string; permission: string };
}
export type FlowBackend = (tenantId: string, type: string, x: { amount: number; trail: FlowTrailEntry[] }) => Promise<FlowState>;
export const APPROVAL = definePort<ApprovalPort>('approval');

/** Phần thật do app cấp (modules/access/trinh-duyet.ts · capDuyet), đọc chính sách bằng kết nối của app — giao dịch của module (vai CSDL riêng) không thấy policy_registry. */
export type ApprovalBackend = (tenantId: string, type: string, x: ApprovalAsk & { nguoiLap: string | null }) => Promise<ApprovalLevels | null>;

/** Loại chứng từ phải thuộc module gọi (tiền tố `<module>.`). */
export function approvalPortFor(b: ApprovalBackend, c: PortCall, fb?: FlowBackend): ApprovalPort {
  const mod = c.actionId.split('.')[0]!;
  return {
    levels: async (type, x) => {
      if (!type.startsWith(`${mod}.`)) throw new Error(`Module ${mod} không hỏi cấp duyệt loại chứng từ ${type} của module khác`);
      return b(c.tenantId, type, { ...x, nguoiLap: c.auth?.actor ?? null });
    },
    flow: async (type, x) => {
      if (!type.startsWith(`${mod}.`)) throw new Error(`Module ${mod} không hỏi quy trình duyệt loại chứng từ ${type} của module khác`);
      if (!fb) throw new Error('Cổng quy trình duyệt chưa được app cấp');
      return fb(c.tenantId, type, x);
    },
  };
}

/** App gọi một lần lúc khởi động. */
export function provideApprovalPort(b: ApprovalBackend, fb?: FlowBackend): void { providePort(APPROVAL, (c) => approvalPortFor(b, c, fb)); }
