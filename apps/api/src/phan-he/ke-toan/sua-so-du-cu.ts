// @bizcity-layer D modules/ke-toan
// [2026-11-27 12:05 PM Nguyễn Văn Thủy] SO-DU — sửa dữ liệu một lần khi khởi động: phiếu số dư đầu kỳ cũ lệch Nợ / Có mà phần lệch
// ghi vào tài khoản THẬT (vd 1111 → tiền mặt ra Dư Có) được ghi lại bản điều chỉnh, phần lệch chuyển sang TK trung gian 999 (đóng góp)
// [2026-12-06 04:05 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-12a: tách thành planOpeningRepair (chỉ đọc) + applyOpeningRepair (người duyệt, lý do, chữ ký kế hoạch, audit cấp lô); không còn chạy lúc khởi động
/**
 * Sửa phiếu số dư đầu kỳ CŨ — thao tác bảo trì, không chạy khi khởi động (S045-12, UAR-05B §B3):
 *  - `planOpeningRepair`: chỉ đọc. Phiếu doc_type 'opening' đang ghi sổ, có balancingAccount không phải 9xx (hoặc là 911) và Nợ ≠ Có
 *    (phiếu cân thì không ảnh hưởng, bỏ qua). Trả danh sách + chữ ký nội dung (băm danh sách và số tiền).
 *  - `applyOpeningRepair`: ghi sổ. Cần người duyệt (chủ đơn vị / kế toán trưởng CỦA đơn vị đó), lý do, và chữ ký kế hoạch đã xem; kế hoạch
 *    đổi từ lúc xem thì từ chối. Sửa bằng đúng đường Sửa → Ghi lại của ACC15 (đảo bút toán cũ + ghi mới, qua Kernel), người sửa = người duyệt.
 *  - Lỗi một phiếu (vd kỳ đã khoá) ghi vào kết quả, không chặn phiếu khác. Lặp lại an toàn: phiếu đã sửa mất balancingAccount.
 *  - Mỗi lần apply ghi một dòng audit_logs cấp lô (`maintenance.opening_repair`).
 */
import { createHash } from 'node:crypto';
import { sql } from 'kysely';
import { db } from '../../db/client.js';
import { rolePermissions, type AuthContext } from '../../core/auth.js';
import { writeAudit } from '../../core/audit.js';
import { trongDonVi } from '../../modules/auth/trong-don-vi.js';
import { voucherService } from '../../kernel/public.js';

type Log = { info: (m: string) => void; warn: (m: string) => void };

const cents = (v: unknown) => Math.round(Number(v || 0) * 100);

// [2026-12-26 02:20 PM Nguyễn Văn Thủy] HT12-CHUAN — kế toán trưởng là vai trò nền vitri_ke_toan_truong (gán toàn đơn vị, còn hiệu lực), không còn vai trò hệ thống chief_accountant (đóng góp)
/** Ai được duyệt sửa số dư đầu kỳ (Q045-10): chủ đơn vị, hoặc người giữ vai trò nền Kế toán trưởng toàn đơn vị của chính đơn vị. */
export const OPENING_REPAIR_APPROVER_ROLES = ['owner'] as const;
export const OPENING_REPAIR_APPROVER_BASE_ROLE = 'vitri_ke_toan_truong';

export interface OpeningRepairItem {
  eventId: string;
  tenantId: string;
  docNo: string;
  /** Tiền, đơn vị xu. */
  debitCents: number;
  creditCents: number;
  /** Nợ − Có, đơn vị xu (khác 0). */
  diffCents: number;
  balancingAccount: string;
}

export interface OpeningRepairPlan {
  items: OpeningRepairItem[];
  /** Chữ ký nội dung kế hoạch (sha256 hex): đổi bất cứ phiếu / số tiền nào là đổi chữ ký. Kế hoạch rỗng cũng có chữ ký. */
  digest: string;
}

export class OpeningRepairError extends Error {
  constructor(readonly code: 'APPROVER_INVALID' | 'REASON_REQUIRED' | 'TENANT_REQUIRED' | 'PLAN_CHANGED' | 'PLAN_EMPTY', message: string) {
    super(message);
    this.name = 'OpeningRepairError';
  }
}

export function openingRepairDigest(items: readonly OpeningRepairItem[]): string {
  const rows = [...items]
    .map((i) => `${i.tenantId}|${i.eventId}|${i.docNo}|${i.debitCents}|${i.creditCents}|${i.balancingAccount}`)
    .sort();
  return createHash('sha256').update(rows.join('\n')).digest('hex');
}

/** Chỉ đọc: danh sách phiếu sẽ sửa (mọi đơn vị, hoặc một `tenantId`). Dry-run và apply dùng chung hàm này. */
export async function planOpeningRepair(tenantId?: string): Promise<OpeningRepairPlan> {
  // [2026-12-28 11:38 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — lệnh bảo trì chạy ngoài yêu cầu: đọc lần lượt TỪNG đơn vị, không mở phạm vi mọi đơn vị (RLS đóng, thiếu đơn vị thì ra 0 phiếu mà không báo lỗi)
  const donVi = tenantId ? [tenantId] : (await sql<{ id: string }>`SELECT id::text FROM tenants ORDER BY id`.execute(db)).rows.map((t) => t.id);
  const items: OpeningRepairItem[] = [];
  for (const id of donVi) items.push(...await trongDonVi(id, () => phieuCanSua(id)));
  return { items, digest: openingRepairDigest(items) };
}

async function phieuCanSua(tenantId: string): Promise<OpeningRepairItem[]> {
  const rows = await sql<{ id: string; tenant_id: string; doc_no: string; payload: any }>`
    SELECT id, tenant_id, doc_no, payload FROM accounting_events
    WHERE doc_type = 'opening' AND status = 'posted'
      AND coalesce(payload->>'balancingAccount', '') <> ''
      AND (payload->>'balancingAccount' !~ '^9' OR payload->>'balancingAccount' ~ '^911')
      AND tenant_id = ${tenantId}
    ORDER BY id`.execute(db);
  const items: OpeningRepairItem[] = [];
  for (const r of rows.rows) {
    const p = r.payload ?? {};
    const lines: any[] = Array.isArray(p.lines) ? p.lines : [];
    const no = lines.reduce((s, l) => s + cents(l.debit), 0);
    const co = lines.reduce((s, l) => s + cents(l.credit), 0);
    if (no === co) continue;
    items.push({ eventId: String(r.id), tenantId: String(r.tenant_id), docNo: r.doc_no, debitCents: no, creditCents: co, diffCents: no - co, balancingAccount: String(p.balancingAccount) });
  }
  return items;
}

export interface OpeningRepairApply {
  /** Bắt buộc: apply chỉ chạy trên MỘT đơn vị để người duyệt thuộc đúng đơn vị đó. */
  tenantId: string;
  approvedBy: string;
  reason: string;
  /** Chữ ký của kế hoạch người duyệt đã xem (từ dry-run). */
  planDigest: string;
}

export interface OpeningRepairResult {
  planDigest: string;
  fixed: string[];
  failed: { docNo: string; error: string }[];
}

export async function applyOpeningRepair(log: Log, o: OpeningRepairApply): Promise<OpeningRepairResult> {
  if (!o.tenantId) throw new OpeningRepairError('TENANT_REQUIRED', 'Sửa số dư đầu kỳ cần chỉ rõ đơn vị (--tenant).');
  if (!o.reason?.trim()) throw new OpeningRepairError('REASON_REQUIRED', 'Cần nêu lý do sửa số dư đầu kỳ (--reason).');
  return trongDonVi(o.tenantId, () => suaTrongDonVi(log, o));
}

async function suaTrongDonVi(log: Log, o: OpeningRepairApply): Promise<OpeningRepairResult> {
  const who = await sql<{ id: string; full_name: string; role: string }>`SELECT id, full_name, role FROM users WHERE id = ${o.approvedBy} AND tenant_id = ${o.tenantId}`.execute(db);
  const u = who.rows[0];
  const ktt = u && !(OPENING_REPAIR_APPROVER_ROLES as readonly string[]).includes(u.role)
    ? (await sql<{ n: number }>`SELECT count(*)::int AS n FROM user_role_assignments a JOIN tenant_roles r ON r.id = a.tenant_role_id AND r.tenant_id = a.tenant_id
         WHERE a.tenant_id = ${o.tenantId} AND a.user_id = ${o.approvedBy} AND r.code = ${OPENING_REPAIR_APPROVER_BASE_ROLE} AND r.is_active
           AND a.scope_type = 'tenant' AND a.revoked_at IS NULL AND (a.valid_to IS NULL OR a.valid_to >= current_date)`.execute(db)).rows[0]?.n ?? 0
    : 0;
  if (!u || (!(OPENING_REPAIR_APPROVER_ROLES as readonly string[]).includes(u.role) && !ktt)) {
    throw new OpeningRepairError('APPROVER_INVALID', 'Người duyệt phải là chủ đơn vị hoặc kế toán trưởng của chính đơn vị này.');
  }
  const plan = await planOpeningRepair(o.tenantId);
  if (plan.digest !== o.planDigest) throw new OpeningRepairError('PLAN_CHANGED', 'Kế hoạch đã đổi từ lúc xem (chữ ký lệch): chạy lại dry-run, xem rồi duyệt lại.');
  if (!plan.items.length) throw new OpeningRepairError('PLAN_EMPTY', 'Không có phiếu số dư đầu kỳ nào cần sửa.');

  const role = u.role as NonNullable<AuthContext['role']>;
  const auth: AuthContext = { tenantId: o.tenantId, actor: `user:${u.id}`, actorName: u.full_name, kind: 'user', role, roles: [role], permissions: rolePermissions(role) };
  const fixed: string[] = [];
  const failed: { docNo: string; error: string }[] = [];
  for (const item of plan.items) {
    try {
      const ev = await sql<{ payload: any }>`SELECT payload FROM accounting_events WHERE id = ${item.eventId} AND tenant_id = ${o.tenantId}`.execute(db);
      const { balancingAccount, ...input } = ev.rows[0]!.payload ?? {};
      await voucherService.updateOpening(auth, item.eventId, { ...input, docNo: item.docNo });
      fixed.push(item.docNo);
      log.info(`Số dư đầu kỳ ${item.docNo}: phần lệch chuyển từ TK ${balancingAccount} sang TK trung gian 999`);
    } catch (e) {
      failed.push({ docNo: item.docNo, error: (e as Error).message });
      log.warn(`Số dư đầu kỳ ${item.docNo}: chưa sửa được (${(e as Error).message}) — mở phiếu ở ACC15, bấm Sửa → Ghi lại`);
    }
  }
  await writeAudit(db, {
    tenantId: o.tenantId, actor: `user:${u.id}`, action: 'maintenance.opening_repair', objectType: 'tenant', objectId: o.tenantId,
    after: { reason: o.reason.trim(), planDigest: plan.digest, planned: plan.items.length, fixed: fixed.length, failed: failed.length },
  });
  return { planDigest: plan.digest, fixed, failed };
}

// [2026-12-06 04:15 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-12b: lệnh bảo trì chạy trực tiếp (không thêm tệp mới vào phan-he/, Q045-12)
//   npx tsx --conditions=development apps/api/src/phan-he/ke-toan/sua-so-du-cu.ts opening-repair [--tenant <id>] [--json]                       dry-run (mặc định)
//   npx tsx --conditions=development apps/api/src/phan-he/ke-toan/sua-so-du-cu.ts opening-repair --apply --tenant <id> --approved-by <userId> --reason "<lý do>" --plan-digest <chữ ký>
function flags(argv: string[]): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (!a.startsWith('--')) continue;
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[a.slice(2)] = true;
    else { out[a.slice(2)] = next; i++; }
  }
  return out;
}

export async function openingRepairCli(argv: string[], out: (m: string) => void = console.log, err: (m: string) => void = console.error): Promise<number> {
  if (argv[0] !== 'opening-repair') { err('Dùng: opening-repair [--tenant <id>] [--json] | opening-repair --apply --tenant <id> --approved-by <userId> --reason "<lý do>" --plan-digest <chữ ký>'); return 2; }
  const f = flags(argv.slice(1));
  const json = f.json === true;
  const str = (k: string) => (typeof f[k] === 'string' ? (f[k] as string) : '');
  try {
    if (f.apply !== true) {
      const plan = await planOpeningRepair(str('tenant') || undefined);
      if (json) out(JSON.stringify({ mode: 'dry-run', ...plan }));
      else {
        out(`DRY-RUN — không ghi sổ. ${plan.items.length} phiếu số dư đầu kỳ cần sửa.`);
        for (const i of plan.items) out(`  đơn vị ${i.tenantId}  ${i.docNo}  Nợ ${(i.debitCents / 100).toFixed(2)}  Có ${(i.creditCents / 100).toFixed(2)}  lệch ${(i.diffCents / 100).toFixed(2)}  TK cân đối cũ ${i.balancingAccount}  → đảo bút toán cũ, ghi lại, phần lệch sang 999`);
        out(`Chữ ký kế hoạch: ${plan.digest}`);
        if (plan.items.length) out('Để ghi sổ: thêm --apply --tenant <id> --approved-by <userId> --reason "<lý do>" --plan-digest <chữ ký trên>');
      }
      return 0;
    }
    const r = await applyOpeningRepair({ info: out, warn: err }, { tenantId: str('tenant'), approvedBy: str('approved-by'), reason: str('reason'), planDigest: str('plan-digest') });
    if (json) out(JSON.stringify({ mode: 'apply', ...r })); else out(`Đã sửa ${r.fixed.length} phiếu, ${r.failed.length} phiếu chưa sửa được.`);
    return r.failed.length ? 1 : 0;
  } catch (e) {
    err(e instanceof OpeningRepairError ? `${e.code}: ${e.message}` : (e as Error).message);
    return 1;
  }
}

import path from 'node:path';
import { fileURLToPath } from 'node:url';
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { DEFAULT_SITE_ID, withSite } = await import('@bizcity/platform/db/site');
  const { closeDb } = await import('../../db/client.js');
  const code = await withSite(DEFAULT_SITE_ID, () => openingRepairCli(process.argv.slice(2)));
  await closeDb();
  process.exit(code);
}
