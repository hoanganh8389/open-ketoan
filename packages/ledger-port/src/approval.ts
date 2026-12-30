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
  /** Vòng đời của phiếu loại `type` (khai `vongDoi` ở tệp quyền): khâu áp dụng, khâu đang chờ theo vết `data.duyet` (null = tới Duyệt cuối). */
  vongDoi(type: string, x: { amount: number; branchCode?: string | null; vet: { buoc: string }[] }): Promise<VongDoiPhieu>;
}
export interface VongDoiPhieu {
  /** Lần gần nhất của vết là 'trinh' (đang trình), không phải 'sua' / chưa trình. */
  dangTrinh: boolean;
  khau: { key: string; label: string; permission: string; xong: boolean }[];
  dangCho: { key: string; label: string; permission: string } | null;
  cuoi: { label: string; permission: string; ghiSo: boolean };
  lap: { label: string; permission: string };
}
export type VongDoiBackend = (tenantId: string, type: string, x: { amount: number; branchCode?: string | null; vet: { buoc: string }[] }) => Promise<VongDoiPhieu>;
export const APPROVAL = definePort<ApprovalPort>('approval');

/** Phần thật do app cấp (modules/access/trinh-duyet.ts · capDuyet), đọc chính sách bằng kết nối của app — giao dịch của module (vai CSDL riêng) không thấy policy_registry. */
export type ApprovalBackend = (tenantId: string, type: string, x: ApprovalAsk & { nguoiLap: string | null }) => Promise<ApprovalLevels | null>;

/** Loại chứng từ phải thuộc module gọi (tiền tố `<module>.`). */
export function approvalPortFor(b: ApprovalBackend, c: PortCall, vd?: VongDoiBackend): ApprovalPort {
  const mod = c.actionId.split('.')[0]!;
  return {
    levels: async (type, x) => {
      if (!type.startsWith(`${mod}.`)) throw new Error(`Module ${mod} không hỏi cấp duyệt loại chứng từ ${type} của module khác`);
      return b(c.tenantId, type, { ...x, nguoiLap: c.auth?.actor ?? null });
    },
    vongDoi: async (type, x) => {
      if (!type.startsWith(`${mod}.`)) throw new Error(`Module ${mod} không hỏi vòng đời loại chứng từ ${type} của module khác`);
      if (!vd) throw new Error('Cổng vòng đời chưa được app cấp');
      return vd(c.tenantId, type, x);
    },
  };
}

/** App gọi một lần lúc khởi động. */
export function provideApprovalPort(b: ApprovalBackend, vd?: VongDoiBackend): void { providePort(APPROVAL, (c) => approvalPortFor(b, c, vd)); }
