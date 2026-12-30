// @bizcity-layer P module-sdk
// [2026-12-30 12:25 PM Johnny Chu - Chu Hoàng Anh] VONG-DOI — Rule Contract approval.lifecycle@1: vòng đời của một loại chứng từ = danh sách khâu có thứ tự
//   (tên tự đặt, mã quyền, bật / tắt, ngưỡng tiền, chi nhánh); bổ sung cạnh approval.levels@1, không đổi cái cũ (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
/**
 * VÒNG ĐỜI CHỨNG TỪ (approval.lifecycle@1). Tham số là các khâu GIỮA "Lập & trình duyệt" và "Duyệt cuối" (hai khâu đầu / cuối luôn có):
 *
 *   steps[]     = { key, label, permission, enabled, minAmount?, branchCodes? } theo thứ tự chạy
 *   finalLabel  = tên khâu cuối (mặc định của phân hệ: "Duyệt cuối" / "Duyệt cuối, ghi sổ")
 *
 * Khâu áp cho một phiếu (evaluate): enabled, (không minAmount hoặc tổng tiền ≥ minAmount), (không branchCodes hoặc chi nhánh phiếu thuộc danh sách).
 * Ai làm một khâu: người giữ vai trò được tích `permission` tại chi nhánh của phiếu (HT12) — không có bảng "người duyệt" riêng.
 * Lưu bằng khung chính sách: mã VONGDOI.<LOẠI> (chung) / VONGDOI.<LOẠI>.<CHI NHÁNH> (riêng thắng chung), có bản, hiệu lực, lý do.
 */
import { z } from 'zod';
import type { RuleContract, Treatment } from './types.js';

const step = z.object({
  /** Mã khâu, duy nhất trong vòng đời (khâu có sẵn của phân hệ giữ mã của phân hệ; khâu thêm: chữ thường, số, gạch). */
  key: z.string().trim().regex(/^[a-z0-9][a-z0-9-]{0,39}$/, 'Mã khâu: chữ thường, số, dấu gạch, tối đa 40 ký tự'),
  label: z.string().trim().min(1).max(80),
  /** Mã quyền (mã phê duyệt) — ai có quyền này tại chi nhánh phiếu thì làm được khâu. */
  permission: z.string().trim().min(1).max(64),
  enabled: z.boolean(),
  /** Chỉ áp khi tổng tiền phiếu ≥ ngưỡng (vượt hạn mức mới phải duyệt). */
  minAmount: z.number().finite().min(0).optional(),
  /** Chỉ áp cho các chi nhánh này (trống = mọi chi nhánh). */
  branchCodes: z.array(z.string().trim().min(1).max(40)).max(200).optional(),
}).strict();

export const approvalLifecycleParams = z.object({
  steps: z.array(step).max(20),
  finalLabel: z.string().trim().min(1).max(80).optional(),
}).strict();
export type ApprovalLifecycleParams = z.infer<typeof approvalLifecycleParams>;
export type KhauVongDoi = ApprovalLifecycleParams['steps'][number];
export interface ApprovalLifecycleInput { amount: number; branchCode?: string | null }
export interface ApprovalLifecycleOutput { steps: { key: string; label: string; permission: string }[]; count: number }

/** Khâu có áp cho phiếu này không (thuần). */
export const khauApCho = (s: KhauVongDoi, x: ApprovalLifecycleInput): boolean =>
  s.enabled
  && (s.minAmount === undefined || s.minAmount <= 0 || (Number.isFinite(x.amount) && x.amount >= s.minAmount))
  && (!s.branchCodes?.length || (!!x.branchCode && s.branchCodes.includes(x.branchCode)));

export function evaluateApprovalLifecycle(p: ApprovalLifecycleParams, x: ApprovalLifecycleInput): ApprovalLifecycleOutput {
  const steps = p.steps.filter((s) => khauApCho(s, x)).map((s) => ({ key: s.key, label: s.label, permission: s.permission }));
  return { steps, count: steps.length };
}

export function approvalLifecyclePublishChecks(p: ApprovalLifecycleParams): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  const seen = new Set<string>();
  p.steps.forEach((s, i) => {
    if (seen.has(s.key)) issues.push({ path: `steps.${i}.key`, message: `Khâu ${i + 1}: mã "${s.key}" trùng khâu trước` });
    seen.add(s.key);
  });
  return issues;
}

const mau: ApprovalLifecycleParams = {
  steps: [
    { key: 'check', label: 'Kiểm đơn', permission: 'mua-hang:order-check', enabled: true },
    { key: 'final', label: 'GĐCN duyệt thêm', permission: 'mua-hang:order-approve-final', enabled: true, minAmount: 50_000_000 },
    { key: 'ktt', label: 'Kế toán trưởng xem', permission: 'mua-hang:order-approve', enabled: false },
    { key: 'cn-rieng', label: 'Kiểm riêng chi nhánh', permission: 'mua-hang:order-check', enabled: true, branchCodes: ['CN01'] },
  ],
};
const ra = (...k: [string, string, string][]): ApprovalLifecycleOutput => ({ steps: k.map(([key, label, permission]) => ({ key, label, permission })), count: k.length });

export const approvalLifecycleVectors = [
  { name: 'dưới ngưỡng: chỉ khâu luôn áp', params: mau, input: { amount: 10_000_000, branchCode: 'CN02' }, output: ra(['check', 'Kiểm đơn', 'mua-hang:order-check']) },
  { name: 'bằng ngưỡng: thêm khâu vượt hạn mức', params: mau, input: { amount: 50_000_000, branchCode: 'CN02' }, output: ra(['check', 'Kiểm đơn', 'mua-hang:order-check'], ['final', 'GĐCN duyệt thêm', 'mua-hang:order-approve-final']) },
  { name: 'khâu riêng chi nhánh', params: mau, input: { amount: 0, branchCode: 'CN01' }, output: ra(['check', 'Kiểm đơn', 'mua-hang:order-check'], ['cn-rieng', 'Kiểm riêng chi nhánh', 'mua-hang:order-check']) },
  { name: 'tắt hết: không khâu giữa (Trình duyệt → Duyệt cuối)', params: { steps: mau.steps.map((s) => ({ ...s, enabled: false })) }, input: { amount: 1, branchCode: 'CN01' }, output: ra() },
] satisfies Array<{ name: string; params: ApprovalLifecycleParams; input: ApprovalLifecycleInput; output: ApprovalLifecycleOutput }>;

export const approvalLifecycle: RuleContract<ApprovalLifecycleParams, ApprovalLifecycleInput, ApprovalLifecycleOutput> = {
  id: 'approval.lifecycle@1',
  domain: 'approval',
  title: 'Vòng đời chứng từ (các khâu trình duyệt)',
  params: approvalLifecycleParams,
  publishChecks: approvalLifecyclePublishChecks,
  window: () => ({}),
  evaluate: evaluateApprovalLifecycle,
  explain: (_p, o) => (o.count ? `${o.count} khâu: ${o.steps.map((s) => s.label).join(' → ')} → Duyệt cuối` : 'Không khâu giữa: Trình duyệt → Duyệt cuối'),
  treatment: (): Treatment[] => [],
  describe: () => ({
    params: [
      { name: 'steps', type: 'array (0..20) of { key, label, permission, enabled, minAmount?, branchCodes? }', required: true, doc: 'Các khâu giữa, theo thứ tự chạy' },
      { name: 'steps[].key', type: 'string', required: true, doc: 'Mã khâu, duy nhất' },
      { name: 'steps[].label', type: 'string', required: true, doc: 'Tên khâu do đơn vị đặt' },
      { name: 'steps[].permission', type: 'string', required: true, doc: 'Mã quyền — vai trò có quyền này làm được khâu' },
      { name: 'steps[].enabled', type: 'boolean', required: true, doc: 'Bật / tắt khâu' },
      { name: 'steps[].minAmount', type: 'number ≥ 0', required: false, doc: 'Chỉ áp khi tổng tiền ≥ ngưỡng' },
      { name: 'steps[].branchCodes', type: 'array of string', required: false, doc: 'Chỉ áp cho các chi nhánh này' },
      { name: 'finalLabel', type: 'string', required: false, doc: 'Tên khâu cuối' },
    ],
    spec: {
      input: '{ amount: number; branchCode?: string } — tổng tiền phiếu (đ), chi nhánh phiếu',
      steps: ['giữ khâu enabled, đạt ngưỡng (amount ≥ minAmount nếu có), đúng chi nhánh (nếu có branchCodes); giữ nguyên thứ tự'],
      output: '{ steps[{ key, label, permission }], count }',
    },
    vectors: approvalLifecycleVectors,
  }),
};
