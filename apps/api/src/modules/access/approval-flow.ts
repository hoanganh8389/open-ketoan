// @bizcity-layer P permissions
// [2026-12-30 12:25 PM Johnny Chu - Chu Hoàng Anh] VONG-DOI — động cơ quy trình duyệt dùng chung cho mọi loại chứng từ (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-30 02:31 PM Johnny Chu - Chu Hoàng Anh] APPROVAL-FLOW — làm gọn: các cấp khai trong tệp quyền (mỗi cấp = một dòng quyền, cột Duyệt);
//   đơn vị chỉ bật / tắt quy trình và từng cấp (database, approval.lifecycle@1); ai duyệt = ai được tích dòng quyền của cấp.
//   Bỏ: tên cấp tự đặt, chọn vai trò, bản riêng chi nhánh, cấp tự thêm, ngày hiệu lực (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
/**
 * ============================================================================================================================
 * APPROVAL FLOW — một động cơ cho mọi loại chứng từ
 * ----------------------------------------------------------------------------------------------------------------------------
 *   Luồng      Ghi nháp → Trình duyệt → các cấp đang áp (theo thứ tự) → Duyệt cuối (có hạch toán thì đồng thời ghi sổ).
 *              Sửa phiếu chưa Duyệt cuối → về Nháp, chạy lại từ đầu. Không Trả lại, không Huỷ sau Duyệt cuối.
 *   Khai báo   modules/phan-quyen/permissions/<module>.json › groups[].approvalFlows[] (lõi, chỉ lập trình sửa):
 *              { type, label, defaultOn, submit, levels[{ key, permission, minAmount? }], final{ permission, posts } }.
 *              Tên cấp = `label` của cấp, trống thì nhãn dòng quyền của cấp.
 *   Đơn vị     bật / tắt (HT12 › Quy trình duyệt) — chính sách APPROVAL_FLOW.<LOẠI>, params { on, levels{ key: bool } }.
 *   Ai duyệt   người có quyền của cấp tại chi nhánh phiếu (vai trò được tích dòng đó) — không cấu hình người / bộ phận.
 *   Vết        [{ step: 'submit' | 'edit' | <mã cấp>, by, at }] lưu trên phiếu.
 *   API        GET /api/v1/approval-flows · PUT /api/v1/approval-flows/:type { on, levels, amounts, selfApprove, reason } · GET /api/v1/approval-flows/people?permission=
 * ============================================================================================================================
 */
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { settingsToday } from '@bizcity/platform/core/settings';
import type { Db } from '../../db/client.js';
import { Errors } from '../../core/errors.js';
import { workspaceWhere } from '@bizcity/module-sdk';
import { listPolicies, publishPolicy } from '../system/rule-contracts/policy-service.js';
import { approvalLifecycle, levelApplies, type ApprovalLifecycleParams } from '../system/rule-contracts/approval-lifecycle.js';
import { permissionDef, permissionFiles } from './permissions.js';

/** Một cấp: khai trong code; `on` = đơn vị đang bật. */
/** `minAmount` = hạn mức đang áp (đơn vị sửa được); `defaultMinAmount` = giá trị khởi tạo ở tệp quyền. */
export interface FlowLevel { key: string; label: string; permission: string; minAmount?: number; defaultMinAmount?: number; on: boolean }
export interface FlowFinal { label: string; permission: string; posts: boolean }
export interface Flow {
  type: string; label: string; module: string; moduleLabel: string;
  defaultOn: boolean;
  /** Quy trình đang bật (tắt ⇒ Trình duyệt → Duyệt cuối). */
  on: boolean;
  /** Đơn vị đã chỉnh (false = đang theo mặc định). */
  saved: boolean;
  submit: { label: string; permission: string };
  levels: FlowLevel[];
  final: FlowFinal;
  // [2026-12-31 10:20 PM Johnny Chu - Chu Hoàng Anh] NGUOI-LAP-KHONG-DUYET — chỉ có ở loại chứng từ máy chủ chặn người lập tự duyệt
  /** true = đơn vị cho người lập / người sửa cuối tự duyệt; false = chặn (mặc định); không có = loại này không áp luật. */
  selfApprove?: boolean;
}
/** Loại chứng từ chặn người lập tự duyệt (thi hành ở phan-he/mua-hang/nguoi-lap.ts). Hợp đồng, chính sách mua có luật riêng. */
const CHAN_TU_DUYET = new Set(['mua-hang.order', 'mua-hang.receipt', 'mua-hang.cost', 'mua-hang.return', 'mua-hang.exchange', 'mua-hang.rebate']);
type Decl = Omit<Flow, 'on' | 'saved' | 'levels' | 'selfApprove'> & { levels: Omit<FlowLevel, 'on'>[] };

const labelOf = (permission: string, fallback: string) => permissionDef(permission)?.label ?? fallback;
let cache: Map<string, Decl> | null = null;
/** Các loại chứng từ khai ở tệp quyền (đọc một lần). */
function decls(): Map<string, Decl> {
  if (cache) return cache;
  cache = new Map();
  for (const f of permissionFiles()) for (const g of f.groups) for (const v of g.approvalFlows ?? []) {
    cache.set(v.type, {
      type: v.type, label: v.label, module: f.module, moduleLabel: f.label, defaultOn: v.defaultOn ?? false,
      submit: { label: 'Lập', permission: v.submit },
      levels: (v.levels ?? []).map((l, i) => ({ key: l.key, permission: l.permission, label: l.label ?? labelOf(l.permission, `Duyệt cấp ${i + 1}`), ...(l.minAmount ? { minAmount: l.minAmount } : {}) })),
      final: { label: v.final.label ?? (v.final.posts ? 'Duyệt cuối, ghi sổ' : 'Duyệt cuối'), permission: v.final.permission, posts: v.final.posts },
    });
  }
  return cache;
}
export const flowDecl = (type: string): Decl | undefined => decls().get(type);
export const flowDecls = (): Decl[] => [...decls().values()];

/** Mã chính sách bật / tắt của một loại. */
export const flowPolicyKey = (type: string): string => `APPROVAL_FLOW.${type}`.toUpperCase();

/** Phần đơn vị đã lưu (null = chưa chỉnh). */
async function savedSwitch(trx: Db, tenantId: string, type: string): Promise<ApprovalLifecycleParams | null> {
  const { items } = await listPolicies(trx, tenantId, { domain: 'approval' });
  const p = items.find((x) => x.policyKey === flowPolicyKey(type) && x.ruleContract === approvalLifecycle.id && x.params);
  const r = approvalLifecycle.params.safeParse(p?.params);
  return r.success ? r.data : null;
}

/** Quy trình của một loại tại đơn vị: khai báo trong code + bật / tắt của đơn vị. */
export async function resolveFlow(trx: Db, tenantId: string, type: string): Promise<Flow> {
  const d = flowDecl(type);
  if (!d) throw Errors.notFound(`quy trình duyệt "${type}"`);
  const s = await savedSwitch(trx, tenantId, type);
  const on = s ? s.on : d.defaultOn;
  // [2026-12-30 03:31 PM Johnny Chu - Chu Hoàng Anh] APPROVAL-FLOW — hạn mức đơn vị đã sửa thắng giá trị khởi tạo (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
  return { ...d, on, saved: !!s, ...(CHAN_TU_DUYET.has(type) ? { selfApprove: s?.selfApprove ?? false } : {}), levels: d.levels.map((l) => {
    const { minAmount: goc, ...rest } = l;
    const min = s?.amounts?.[l.key] ?? goc;
    return { ...rest, on: s?.levels[l.key] ?? true, ...(min ? { minAmount: min } : {}), ...(goc ? { defaultMinAmount: goc } : {}) };
  }) };
}

/** Các cấp áp cho một phiếu (quy trình bật, cấp bật, đạt ngưỡng tiền), giữ thứ tự. */
export const applicableLevels = (f: Flow, amount: number): FlowLevel[] =>
  f.levels.filter((l) => levelApplies({ on: f.on, levels: { [l.key]: l.on } }, l, amount));

// ── Vết trên phiếu ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** Một dòng vết: 'submit' = trình duyệt, 'edit' = sửa phiếu (chạy lại), còn lại = mã cấp đã duyệt. */
export interface TrailEntry { step: string; by?: string; at?: string }
/** Đọc vết đã lưu (nhận cả dạng cũ `{ buoc: 'trinh' | 'sua' | <mã> }`). */
export function readTrail(raw: unknown): TrailEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((e) => {
    const o = e as { step?: string; buoc?: string; by?: string; at?: string };
    const s = o.step ?? (o.buoc === 'trinh' ? 'submit' : o.buoc === 'sua' ? 'edit' : o.buoc);
    return s ? [{ step: s, ...(o.by ? { by: o.by } : {}), ...(o.at ? { at: o.at } : {}) }] : [];
  });
}
/** Vết kể từ lần trình duyệt / sửa gần nhất. */
export function currentRound<T extends TrailEntry>(trail: T[]): T[] {
  let i = -1;
  trail.forEach((v, j) => { if (v.step === 'submit' || v.step === 'edit') i = j; });
  return trail.slice(i + 1);
}
export const isSubmitted = (trail: TrailEntry[]): boolean => {
  let last: string | null = null;
  for (const v of trail) if (v.step === 'submit' || v.step === 'edit') last = v.step;
  return last === 'submit';
};
/** Cấp đang chờ: cấp áp dụng đầu tiên chưa có vết lần này; null = tới Duyệt cuối. */
export function pendingLevel<T extends { key: string }>(applicable: T[], trail: TrailEntry[]): T | null {
  const done = new Set(currentRound(trail).map((v) => v.step));
  return applicable.find((k) => !done.has(k.key)) ?? null;
}

/** Trạng thái quy trình của một phiếu theo vết (cổng APPROVAL của module dùng). */
export async function flowState(trx: Db, tenantId: string, type: string, x: { amount: number; trail: TrailEntry[] }) {
  const f = await resolveFlow(trx, tenantId, type);
  const ap = applicableLevels(f, x.amount);
  const pending = pendingLevel(ap, x.trail);
  const done = new Set(currentRound(x.trail).map((e) => e.step));
  return {
    submitted: isSubmitted(x.trail),
    levels: ap.map((k) => ({ key: k.key, label: k.label, permission: k.permission, done: done.has(k.key) })),
    pending: pending ? { key: pending.key, label: pending.label, permission: pending.permission } : null,
    final: f.final, submit: f.submit,
  };
}

// ── HT12 · Quy trình duyệt ─────────────────────────────────────────────────────────────────────────────────────────────
export async function listFlows(trx: Db, tenantId: string): Promise<Flow[]> {
  const out: Flow[] = [];
  for (const d of flowDecls()) out.push(await resolveFlow(trx, tenantId, d.type));
  return out.sort((a, b) => a.moduleLabel.localeCompare(b.moduleLabel) || a.label.localeCompare(b.label));
}

export const approvalFlowActions = [
  // [2026-12-30 03:07 PM Johnny Chu - Chu Hoàng Anh] APPROVAL-FLOW — Người dùng liên quan của một cấp: ai đang có quyền đó, vai trò gì, ở đâu (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
  defineAction({
    id: 'access.approval-flow.people', title: 'Quy trình duyệt: người dùng đang có quyền của một cấp', tags: ['Phân quyền'],
    description: 'Danh sách người dùng đang có mã quyền (ở ít nhất một chi nhánh), kèm vai trò và nơi làm việc. Dùng cho nút Người dùng liên quan ở HT12 › Quy trình duyệt.',
    permission: 'users:write', effect: 'read', idempotency: 'none', input: z.object({ permission: z.string().trim().min(3).max(120) }), output: z.record(z.string(), z.unknown()),
    expose: { http: { method: 'GET', path: '/api/v1/approval-flows/people' }, mcp: false, ai: 'deny' },
    handler: async (ctx, input) => {
      const [{ accessFor }, { nguoiCoQuyen }] = await Promise.all([import('./permission-routes.js'), import('./document-people.js')]);
      return { items: await nguoiCoQuyen(ctx.legacyAuth, input.permission, accessFor) };
    },
  }),
  defineAction({
    id: 'access.approval-flow.list', title: 'Quy trình duyệt: các loại chứng từ và cấp duyệt', tags: ['Phân quyền'],
    description: 'Mọi loại chứng từ có quy trình duyệt: Lập → các cấp (tên = dòng quyền, ngưỡng tiền) → Duyệt cuối; quy trình và từng cấp đang bật hay tắt.',
    permission: 'catalog:read', effect: 'read', idempotency: 'none', input: z.object({}), output: z.record(z.string(), z.unknown()),
    expose: { http: { method: 'GET', path: '/api/v1/approval-flows' }, mcp: false, ai: 'deny' },
    handler: async (ctx) => ({ items: await listFlows(ctx.data.tx, ctx.tenant.id) }),
  }),
  defineAction({
    id: 'access.approval-flow.publish', title: 'Bật / tắt quy trình duyệt của một loại chứng từ', tags: ['Phân quyền'],
    description: 'Lưu bật / tắt quy trình và từng cấp của một loại chứng từ (approval.lifecycle@1, mã APPROVAL_FLOW.<LOẠI>). Các cấp khai trong code, không thêm / bớt ở đây.',
    permission: 'settings:write', effect: 'write', seat: 'optional', sideEffects: ['settings'], idempotency: 'natural',
    input: z.object({ type: z.string().trim().min(1).max(60), on: z.boolean(), levels: z.record(z.string(), z.boolean()).default({}),
      amounts: z.record(z.string(), z.number().int().min(0).max(1e15)).default({}), selfApprove: z.boolean().optional(), reason: z.string().trim().min(3, 'Ghi lý do thay đổi').max(500) }),
    output: z.record(z.string(), z.unknown()),
    expose: { http: { method: 'PUT', path: '/api/v1/approval-flows/:type' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'policy', objectId: (input) => flowPolicyKey(input.type) },
    handler: async (ctx, input) => {
      // [2026-12-30 05:34 PM Johnny Chu - Chu Hoàng Anh] APPROVAL-FLOW — khai ghế (SC-ACT-3): quy trình duyệt là cấu hình cả đơn vị ⇒ cần quyền cài đặt toàn đơn vị (như core.role.base-sync) (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
      await workspaceWhere(ctx, 'settings:write', { branch: 'branch_id' });
      if (!ctx.legacyAuth.permissions.has('settings:write')) throw Errors.forbidden('Quy trình duyệt là cấu hình của cả đơn vị — cần quyền cài đặt toàn đơn vị');
      const d = flowDecl(input.type);
      if (!d) throw Errors.notFound(`quy trình duyệt "${input.type}"`);
      const la = [...Object.keys(input.levels), ...Object.keys(input.amounts)].filter((k) => !d.levels.some((l) => l.key === k));
      if (la.length) throw Errors.validation(`${d.label} không có cấp ${la.join(', ')}`);
      const cu = await resolveFlow(ctx.data.tx, ctx.tenant.id, input.type);
      // [2026-12-31 10:20 PM Johnny Chu - Chu Hoàng Anh] NGUOI-LAP-KHONG-DUYET — không gửi ⇒ giữ như đang lưu
      if (input.selfApprove !== undefined && cu.selfApprove === undefined) throw Errors.validation(`${d.label} không có cài đặt người lập tự duyệt`);
      const selfApprove = input.selfApprove ?? cu.selfApprove;
      const amounts = Object.fromEntries(d.levels.flatMap((l) => { const v = input.amounts[l.key] ?? cu.levels.find((x) => x.key === l.key)?.minAmount ?? 0; return v !== (l.minAmount ?? 0) ? [[l.key, v]] : []; }));
      const params: ApprovalLifecycleParams = { on: input.on, levels: Object.fromEntries(d.levels.map((l) => [l.key, input.levels[l.key] ?? true])), ...(Object.keys(amounts).length ? { amounts } : {}), ...(selfApprove ? { selfApprove } : {}) };
      await publishPolicy(ctx.data.tx, { tenantId: ctx.tenant.id, actor: ctx.legacyAuth.actor }, {
        key: flowPolicyKey(input.type), ruleContract: approvalLifecycle.id, params, effectiveFrom: settingsToday(), reason: input.reason,
      });
      return resolveFlow(ctx.data.tx, ctx.tenant.id, input.type) as unknown as Record<string, unknown>;
    },
  }),
];
