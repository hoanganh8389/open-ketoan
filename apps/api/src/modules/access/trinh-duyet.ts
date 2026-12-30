// @bizcity-layer P permissions
// [2026-12-29 08:55 PM Johnny Chu - Chu Hoàng Anh] TRINH-DUYET — khung trình duyệt chung cho mọi chứng từ; 10:14 PM thêm `khau` cho vòng đời không chia cấp (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
/**
 * ============================================================================================================================
 * TRÌNH DUYỆT CHỨNG TỪ — MỘT KHUNG CHO MỌI LOẠI
 * ----------------------------------------------------------------------------------------------------------------------------
 *   Vòng đời      khai ở modules/phan-quyen/permissions/<module>.json (groups[].workflow): trạng thái Nháp → Chờ duyệt → Đã duyệt,
 *                 bước duyệt có `levels` = các cấp theo thứ tự, mỗi cấp một MÃ QUYỀN (ai có quyền của cấp = người duyệt cấp đó;
 *                 giao người bằng vai trò ở HT12 — không có ô "ký duyệt" riêng).
 *   Cấp cần       chính sách approval.levels@1 của khung chính sách (bizcity_policy@1), mã DUYET.<LOẠI> (chung) và
 *                 DUYET.<LOẠI>.<CHI NHÁNH> (riêng chi nhánh): các dải tiền → những cấp phải duyệt. Phát hành có bản, hiệu lực, lý do
 *                 qua POST /api/v1/policies (settings:write). Chưa phát hành ⇒ phân hệ dùng mặc định của mình.
 *   API           GET /api/v1/trinh-duyet — mọi loại chứng từ có vòng đời + bước gửi / duyệt + chính sách cấp duyệt đang hiệu lực (HT12).
 *   Phân hệ       lúc Gửi duyệt gọi `capDuyet(...)` → số cấp cần (levelsRequired của vòng đời lõi); bước duyệt của lõi (`plan`)
 *                 tự đòi đúng quyền cấp kế tiếp và chặn người lập tự duyệt (sod).
 *   Thêm một loại (mẫu: Yêu cầu thanh toán CN05 — phan-he/quy/payment-requests, levelsFor):
 *     1. Tệp quyền của phân hệ: group.workflow có bước gửi duyệt + bước duyệt `levels: [{permission}, …]` (cấp theo thứ tự).
 *     2. Lúc Gửi duyệt: `levels_required = (await capDuyet(trx, tenant, '<type>', { amount, branchCode }))?.count ?? <mặc định>`.
 *     3. Bước duyệt gọi `workflowOf('<type>').plan(...)` như CN05. Xong: loại tự hiện ở HT12 · Trình duyệt, đặt cấp theo số tiền được ngay.
 * ============================================================================================================================
 */
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import type { Db } from '../../db/client.js';
import { listPolicies } from '../system/rule-contracts/policy-service.js';
import { approvalLevels, evaluateApprovalLevels, type ApprovalLevelsParams } from '../system/rule-contracts/approval-levels.js';
import { allWorkflows, workflowOf, type WorkflowSummary } from './workflows.js';
import { vaiCuaNguoi } from './quyen-chi-nhanh.js';

/** Mã chính sách cấp duyệt của một loại chứng từ (chung hoặc riêng một chi nhánh). */
export const maChinhSachDuyet = (type: string, branchCode?: string | null): string =>
  `DUYET.${type}${branchCode ? `.${branchCode}` : ''}`.toUpperCase();

export interface CapDuyet { count: number; levels: { permission: string }[]; policyKey: string; version: number }

/**
 * Số cấp phải duyệt của một chứng từ theo chính sách đang hiệu lực tại `at`: bản riêng chi nhánh trước, không có thì bản chung.
 * null = loại chứng từ chưa phát hành chính sách cấp duyệt (phân hệ dùng mặc định của mình).
 */
// [2026-12-30 01:11 AM Johnny Chu - Chu Hoàng Anh] VFER-D8 — `quantity` (PD-004), `nguoiLap` (`user:<id>` người lập — tra vị trí, PD-002) cho luật nâng cấp `raise` (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
export async function capDuyet(trx: Db, tenantId: string, type: string, x: { amount: number; quantity?: number; nguoiLap?: string | null; branchCode?: string | null; at?: string }): Promise<CapDuyet | null> {
  const { items } = await listPolicies(trx, tenantId, { at: x.at, domain: 'approval' });
  const rieng = x.branchCode ? items.find((p) => p.policyKey === maChinhSachDuyet(type, x.branchCode)) : undefined;
  const p = rieng ?? items.find((i) => i.policyKey === maChinhSachDuyet(type));
  if (!p?.params) return null;
  const params = p.params as ApprovalLevelsParams;
  const creatorRoles = x.nguoiLap && params.raise?.some((r) => r.creatorRoles?.length) ? await vaiCuaNguoi(tenantId, x.nguoiLap) : undefined;
  const r = evaluateApprovalLevels(params, { amount: x.amount, quantity: x.quantity, creatorRoles });
  if (r.indeterminate) return null;
  return { count: r.count, levels: r.levels, policyKey: p.policyKey, version: p.version };
}

export interface LoaiTrinhDuyet {
  type: string; label: string; module: string;
  /** Bước gửi duyệt (mã quyền người trình) và bước duyệt nhiều cấp (mã quyền từng cấp, theo thứ tự). */
  guiDuyet: { title: string; permissions: string[] } | null;
  duyet: { key: string; title: string; levels: string[] } | null;
  /** Vòng đời không chia cấp (vd Mua hàng: kiểm đơn → duyệt → GĐCN duyệt thêm): các khâu duyệt / kiểm theo thứ tự khai, mỗi khâu một mã quyền. */
  khau: { title: string; permissions: string[] }[];
  /** Chính sách cấp duyệt đang hiệu lực: chung (branchCode null) và riêng từng chi nhánh. */
  chinhSach: { policyKey: string; branchCode: string | null; version: number; effectiveFrom: string | null; params: ApprovalLevelsParams | null }[];
}

const laGuiDuyet = (k: string, title: string) => /submit|gui-duyet/.test(k) || /gửi duyệt/i.test(title);
/** Bước là một khâu duyệt / kiểm (không tính trả lại, huỷ, bỏ duyệt, ghi sổ). */
const laKhau = (k: string) => /^(check|escalate|confirm|invoice-check|approve|duyet|chot)$/.test(k);

/** Mã quyền từng cấp của bước nhiều cấp (theo thứ tự, có thể lặp). */
const capCua = (type: string, key: string): string[] =>
  (workflowOf(type).spec.transitions[key]?.levels ?? []).flatMap((l) => (typeof l.permission === 'string' ? [l.permission] : Object.values(l.permission ?? {}) as string[]));

/** Mọi loại chứng từ có vòng đời, kèm bước gửi / duyệt và chính sách cấp duyệt đang hiệu lực (HT12 · Trình duyệt chứng từ). */
export async function dsTrinhDuyet(trx: Db, tenantId: string): Promise<LoaiTrinhDuyet[]> {
  const { items } = await listPolicies(trx, tenantId, { domain: 'approval' });
  return allWorkflows().map((w: WorkflowSummary) => {
    const gui = w.steps.find((s) => laGuiDuyet(s.key, s.title));
    const nhieuCap = w.steps.find((s) => s.levels > 0);
    const goc = maChinhSachDuyet(w.type);
    return {
      type: w.type, label: w.label, module: w.module,
      guiDuyet: gui ? { title: gui.title, permissions: gui.permissions } : null,
      // [2026-12-30 02:18 AM Johnny Chu - Chu Hoàng Anh] TRINH-DUYET — mỗi cấp một mã quyền theo đúng thứ tự vòng đời, giữ quyền lặp (bảng lương duyệt 2 lần cùng quyền) — danh sách quyền của bước đã gộp trùng (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
      duyet: nhieuCap ? { key: nhieuCap.key, title: nhieuCap.title, levels: capCua(w.type, nhieuCap.key) } : null,
      khau: nhieuCap ? [] : w.steps.filter((s) => laKhau(s.key)).map((s) => ({ title: s.title, permissions: s.permissions })),
      chinhSach: items.filter((p) => p.ruleContract === approvalLevels.id && (p.policyKey === goc || p.policyKey.startsWith(`${goc}.`)))
        .map((p) => ({ policyKey: p.policyKey, branchCode: p.policyKey === goc ? null : (p.scope.branchCodes?.[0] ?? p.policyKey.slice(goc.length + 1)), version: p.version, effectiveFrom: p.effectiveFrom, params: p.params as ApprovalLevelsParams | null })),
    };
  });
}

/** GET /api/v1/trinh-duyet — HT12 · Trình duyệt chứng từ. */
export const trinhDuyetActions = [defineAction({
  id: 'access.trinh-duyet.list', title: 'Trình duyệt chứng từ: loại, bước gửi / duyệt, cấp duyệt theo số tiền', tags: ['Phân quyền'],
  description: 'Mọi loại chứng từ có vòng đời: bước gửi duyệt, các cấp duyệt (mã quyền theo thứ tự), chính sách approval.levels@1 đang hiệu lực (DUYET.<LOẠI>[.<CHI NHÁNH>]). Phát hành chính sách qua POST /api/v1/policies.',
  permission: 'catalog:read', effect: 'read', idempotency: 'none', input: z.object({}), output: z.record(z.string(), z.unknown()),
  expose: { http: { method: 'GET', path: '/api/v1/trinh-duyet' }, mcp: false, ai: 'deny' },
  handler: async (ctx) => ({ items: await dsTrinhDuyet(ctx.data.tx, ctx.tenant.id) }),
})];
