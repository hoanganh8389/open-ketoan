// @bizcity-layer P module-sdk
// [2026-12-30 12:25 PM Johnny Chu - Chu Hoàng Anh] VONG-DOI — Rule Contract approval.lifecycle@1 (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-30 02:29 PM Johnny Chu - Chu Hoàng Anh] APPROVAL-FLOW — làm gọn: cấp duyệt khai trong code (tệp quyền), database chỉ lưu BẬT / TẮT
//   quy trình và từng cấp; bỏ tên tự đặt, vai trò, chi nhánh, cấp tự thêm (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-30 03:31 PM Johnny Chu - Chu Hoàng Anh] APPROVAL-FLOW — thêm `amounts`: đơn vị sửa hạn mức tiền từng cấp (tệp quyền chỉ là giá trị khởi tạo) (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-31 10:20 PM Johnny Chu - Chu Hoàng Anh] NGUOI-LAP-KHONG-DUYET — thêm `selfApprove`: đơn vị nhỏ chủ động cho người lập tự duyệt
/**
 * QUY TRÌNH DUYỆT (approval.lifecycle@1) — phần đơn vị được chỉnh, lưu ở database:
 *
 *   on      = quy trình của loại chứng từ đang bật (tắt ⇒ chỉ còn Trình duyệt → Duyệt cuối)
 *   levels  = { <mã cấp>: bật / tắt } — cấp không có trong bản lưu thì theo mặc định (bật)
 *   amounts = { <mã cấp>: hạn mức } — cấp chỉ áp khi phiếu từ số tiền này; 0 = mọi phiếu; không có ⇒ theo tệp quyền
 *   selfApprove = đơn vị cho người lập / người sửa cuối tự duyệt; không có ⇒ chặn (chỉ loại chứng từ có luật này)
 *
 * Các cấp (mã, quyền, ngưỡng tiền) khai trong code: `groups[].approvalFlows[].levels` ở modules/phan-quyen/permissions/<module>.json.
 * Ai duyệt một cấp: người được tích dòng quyền của cấp đó (màn Vai trò) tại chi nhánh của phiếu.
 */
import { z } from 'zod';
import type { RuleContract, Treatment } from './types.js';

export const approvalLifecycleParams = z.object({
  on: z.boolean(),
  levels: z.record(z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/), z.boolean()),
  amounts: z.record(z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/), z.number().int().min(0).max(1e15)).optional(),
  selfApprove: z.boolean().optional(),
}).strict();
export type ApprovalLifecycleParams = z.infer<typeof approvalLifecycleParams>;

/** Một cấp khai trong code. `minAmount` = chỉ cần khi phiếu từ số tiền này. */
export interface LevelDecl { key: string; minAmount?: number }
export interface ApprovalLifecycleInput { amount: number; levels: LevelDecl[] }
export interface ApprovalLifecycleOutput { levels: string[] }

/** Cấp có áp cho phiếu này không (thuần). */
export const levelApplies = (p: ApprovalLifecycleParams, l: LevelDecl, amount: number): boolean => {
  const min = p.amounts?.[l.key] ?? l.minAmount;
  return p.on && (p.levels[l.key] ?? true) && (!min || (Number.isFinite(amount) && amount >= min));
};

export const evaluateApprovalLifecycle = (p: ApprovalLifecycleParams, x: ApprovalLifecycleInput): ApprovalLifecycleOutput =>
  ({ levels: x.levels.filter((l) => levelApplies(p, l, x.amount)).map((l) => l.key) });

const decl: LevelDecl[] = [{ key: 'level-1' }, { key: 'level-2', minAmount: 50_000_000 }];
export const approvalLifecycleVectors: Array<{ name: string; params: ApprovalLifecycleParams; input: ApprovalLifecycleInput; output: ApprovalLifecycleOutput }> = [
  { name: 'dưới ngưỡng: chỉ cấp 1', params: { on: true, levels: {} }, input: { amount: 10_000_000, levels: decl }, output: { levels: ['level-1'] } },
  { name: 'từ ngưỡng: cả hai cấp', params: { on: true, levels: {} }, input: { amount: 50_000_000, levels: decl }, output: { levels: ['level-1', 'level-2'] } },
  { name: 'tắt một cấp', params: { on: true, levels: { 'level-1': false } }, input: { amount: 60_000_000, levels: decl }, output: { levels: ['level-2'] } },
  { name: 'đơn vị đổi hạn mức cấp 2 thành 100 triệu', params: { on: true, levels: {}, amounts: { 'level-2': 100_000_000 } }, input: { amount: 60_000_000, levels: decl }, output: { levels: ['level-1'] } },
  { name: 'tắt quy trình: không cấp nào', params: { on: false, levels: {} }, input: { amount: 60_000_000, levels: decl }, output: { levels: [] } },
];

export const approvalLifecycle: RuleContract<ApprovalLifecycleParams, ApprovalLifecycleInput, ApprovalLifecycleOutput> = {
  id: 'approval.lifecycle@1',
  domain: 'approval',
  title: 'Quy trình duyệt (bật / tắt)',
  params: approvalLifecycleParams,
  publishChecks: () => [],
  window: () => ({}),
  evaluate: evaluateApprovalLifecycle,
  explain: (_p, o) => (o.levels.length ? `${o.levels.length} cấp duyệt → Duyệt cuối` : 'Trình duyệt → Duyệt cuối'),
  treatment: (): Treatment[] => [],
  describe: () => ({
    params: [
      { name: 'on', type: 'boolean', required: true, doc: 'Bật quy trình (tắt ⇒ chỉ còn Duyệt cuối)' },
      { name: 'levels', type: 'record<string, boolean>', required: true, doc: 'Bật / tắt từng cấp; cấp không có ⇒ bật' },
      { name: 'amounts', type: 'record<string, number>', required: false, doc: 'Hạn mức tiền từng cấp (0 = mọi phiếu); không có ⇒ theo tệp quyền' },
      { name: 'selfApprove', type: 'boolean', required: false, doc: 'Cho người lập / người sửa cuối tự duyệt; không có ⇒ chặn' },
    ],
    spec: {
      input: '{ amount: number; levels: { key, minAmount? }[] } — tổng tiền phiếu, các cấp khai trong code',
      steps: ['ngưỡng = amounts[key] ?? minAmount; giữ cấp khi quy trình bật, cấp bật, và (ngưỡng 0 / không có hoặc amount ≥ ngưỡng); giữ thứ tự khai'],
      output: '{ levels: string[] }',
    },
    vectors: approvalLifecycleVectors,
  }),
};
