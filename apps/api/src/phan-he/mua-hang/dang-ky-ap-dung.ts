// @bizcity-layer D modules/mua-hang
// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ5 tài liệu 30: ĐĂNG KÝ ÁP DỤNG HỢP ĐỒNG CỦA ĐƠN VỊ (đóng góp)
/**
 * HO lập hợp đồng khung (giá trị, chi nhánh áp dụng, chính sách, hạn mức tối đa mỗi đơn vị). Từng chi nhánh / shop đăng ký áp dụng
 * (bảng contract_applications, 0189): giá trị phân bổ, hạn mức công nợ + kỳ (tuần / tháng / theo số dư), hạn thanh toán, chính sách chọn
 * trong khung, thời gian áp dụng. Nháp → Gửi duyệt → HO Duyệt · Từ chối (về Nháp) · Huỷ. Sao chép từ đơn vị khác chỉ lấy cấu hình.
 * Kiểm: hợp đồng loại có đăng ký áp dụng, đang Nháp / Hiệu lực; đơn vị trong danh sách chi nhánh của hợp đồng; tổng phân bổ ≤ giá trị
 * (Hạn mức cứng → chặn, Dự kiến → cảnh báo); hạn mức ≤ khung HO; chính sách thuộc hợp đồng; thời gian trong hiệu lực hợp đồng.
 * Phạm vi chi nhánh của người dùng: lớp quyền chi nhánh kiểm branchCode trong thân / chi nhánh của bản ghi (đăng ký ở index.ts).
 */
import { sql } from 'kysely';
import { z } from 'zod';
import { CONTRACT_TYPE_DEFAULTS } from '@ketoan/contracts';
import type { Db } from '../../db/client.js';
import { Errors } from '../../core/errors.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6.1: tách hạn mức — công nợ (dư nợ) · mua hàng theo kỳ · đặt hàng; thực hiện hợp đồng = giá trị hạn mức cứng của hợp đồng (đóng góp)
export const PURCHASE_PERIODS = { week: 'Tuần', month: 'Tháng', quarter: 'Quý' } as const;

export const applicationInput = z.object({
  id: z.string().regex(/^\d+$/).optional(),
  contractCode: z.string().trim().min(1).max(64),
  branchCode: z.string().trim().min(1, 'Chọn đơn vị đăng ký').max(64),
  allocatedValue: z.number().min(0).nullish(),
  /** Hạn mức công nợ: dư nợ phải trả của đơn vị theo hợp đồng. */
  creditLimit: z.number().min(0).nullish(),
  /** Hạn mức mua hàng theo kỳ: tổng giá trị nhập trong kỳ. */
  purchaseLimit: z.number().min(0).nullish(),
  purchasePeriod: z.enum(['week', 'month', 'quarter']).default('month'),
  /** Hạn mức đặt hàng: đơn đặt chưa nhận + chờ duyệt. */
  orderLimit: z.number().min(0).nullish(),
  paymentTermDays: z.number().int().min(0).max(3650).nullish(),
  policyCodes: z.array(z.string().trim().min(1).max(64)).max(200).default([]),
  validFrom: day.nullish(),
  validTo: day.nullish(),
  note: z.string().trim().max(1000).default(''),
  /** Đăng ký nguồn khi Sao chép từ đơn vị (chỉ ghi nhận nguồn). */
  copiedFrom: z.string().trim().max(64).default(''),
});
export type ApplicationInput = z.infer<typeof applicationInput>;

export interface ApplicationRow {
  id: string; contractCode: string; branchCode: string; branchName: string; allocatedValue: number | null; creditLimit: number | null; purchaseLimit: number | null; purchasePeriod: string; orderLimit: number | null;
  paymentTermDays: number | null; policyCodes: string[]; validFrom: string | null; validTo: string | null; note: string; copiedFrom: string; status: string;
  createdBy: string; createdAt: string; submittedBy: string; approvedBy: string; approvedAt: string | null; rejectReason: string; cancelReason: string;
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const d10 = (v: unknown) => (v ? String(v).slice(0, 10) : null);
const toRow = (r: Record<string, unknown>, names: Map<string, string>): ApplicationRow => ({
  id: String(r.id), contractCode: String(r.contract_code), branchCode: String(r.branch_code), branchName: names.get(String(r.branch_code)) ?? '',
  allocatedValue: num(r.allocated_value), creditLimit: num(r.credit_limit), purchaseLimit: num(r.purchase_limit), purchasePeriod: String(r.purchase_period ?? 'month'), orderLimit: num(r.order_limit), paymentTermDays: num(r.payment_term_days),
  policyCodes: Array.isArray(r.policy_codes) ? (r.policy_codes as string[]) : [], validFrom: d10(r.valid_from), validTo: d10(r.valid_to), note: String(r.note ?? ''),
  copiedFrom: String(r.copied_from ?? ''), status: String(r.status), createdBy: String(r.created_by_name || r.created_by || ''), createdAt: new Date(r.created_at as string).toISOString(),
  submittedBy: String(r.submitted_by ?? ''), approvedBy: String(r.approved_by ?? ''), approvedAt: r.approved_at ? new Date(r.approved_at as string).toISOString() : null,
  rejectReason: String(r.reject_reason ?? ''), cancelReason: String(r.cancel_reason ?? ''),
});

/** Đăng ký của một hợp đồng hoặc của các đơn vị (phạm vi chi nhánh); mới nhất trước. */
export async function listApplications(trx: Db, tenantId: string, f: { contractCode?: string; branchCodes?: readonly string[] | null; status?: string }): Promise<ApplicationRow[]> {
  let q = trx.selectFrom('contract_applications').selectAll().where('tenant_id', '=', tenantId);
  if (f.contractCode) q = q.where('contract_code', '=', f.contractCode);
  if (f.branchCodes) q = f.branchCodes.length ? q.where('branch_code', 'in', [...f.branchCodes]) : q.where('id', '=', '0');
  if (f.status) q = q.where('status', '=', f.status);
  const rows = await q.orderBy('id', 'desc').limit(2000).execute();
  const names = new Map((await trx.selectFrom('branches').select(['code', 'name']).where('tenant_id', '=', tenantId).execute()).map((b) => [b.code, b.name]));
  return rows.map((r) => toRow(r as unknown as Record<string, unknown>, names));
}

async function hopDong(trx: Db, tenantId: string, code: string) {
  const c = await trx.selectFrom('dimensions').select(['extra']).where('tenant_id', '=', tenantId).where('kind', '=', 'contract').where('code', '=', code).executeTakeFirst();
  if (!c) throw Errors.notFound(`hợp đồng ${code}`);
  const x = c.extra as Record<string, unknown>;
  const type = String(x.type ?? 'goods_supplier');
  const loai = await trx.selectFrom('dimensions').select(['extra']).where('tenant_id', '=', tenantId).where('kind', '=', 'contract_type').where('code', '=', type).executeTakeFirst();
  const co = (loai?.extra as { hasApplications?: boolean } | undefined)?.hasApplications ?? CONTRACT_TYPE_DEFAULTS.find((t) => t.code === type)?.flags.hasApplications ?? false;
  return { x, co };
}

/** Lập / sửa đăng ký nháp. Trả cảnh báo (vd vượt giá trị dự kiến) — không chặn. */
export async function saveApplication(trx: Db, tenantId: string, actor: { id: string; name: string }, b: ApplicationInput) {
  const { x, co } = await hopDong(trx, tenantId, b.contractCode);
  const status = String(x.status ?? 'active');
  if (!co) throw Errors.validation(`Loại của hợp đồng ${b.contractCode} không có đăng ký áp dụng theo đơn vị (bật ở Danh mục › Loại hợp đồng)`);
  if (!['draft', 'active'].includes(status)) throw Errors.validation(`Hợp đồng ${b.contractCode} không ở Nháp / Đang hiệu lực — không đăng ký áp dụng`);
  const br = await trx.selectFrom('branches').select(['code']).where('tenant_id', '=', tenantId).where('code', '=', b.branchCode).executeTakeFirst();
  if (!br) throw Errors.validation(`Đơn vị ${b.branchCode} không có trong cơ cấu tổ chức`);
  const dsCn = Array.isArray(x.branchCodes) ? (x.branchCodes as string[]) : [];
  if (dsCn.length && !dsCn.includes(b.branchCode)) throw Errors.validation(`Đơn vị ${b.branchCode} không nằm trong chi nhánh áp dụng của hợp đồng (${dsCn.join(', ')}) — HO thêm vào hợp đồng trước`);
  const start = typeof x.startDate === 'string' ? x.startDate : null;
  const end = typeof x.endDate === 'string' ? x.endDate : null;
  if (b.validFrom && b.validTo && b.validTo < b.validFrom) throw Errors.validation('Áp dụng đến phải từ ngày áp dụng từ trở đi');
  if (b.validFrom && start && b.validFrom < start) throw Errors.validation(`Áp dụng từ trước ngày hiệu lực hợp đồng (${start})`);
  if (b.validTo && end && b.validTo > end) throw Errors.validation(`Áp dụng đến sau ngày hết hiệu lực hợp đồng (${end})`);
  // [2026-11-30 12:30 AM Nguyễn Văn Thủy] HD — GĐ11: hạn mức đơn vị không vượt hạn mức công nợ CẢ HỢP ĐỒNG (một ô ở Điều khoản); khung cũ "tối đa mỗi đơn vị" vẫn áp nếu đã khai (đóng góp)
  const hmHd = await trx.selectFrom('purchase_policies').select(['rule']).where('tenant_id', '=', tenantId).where('kind', '=', 'credit_limit').where('is_active', '=', true)
    .where(sql<boolean>`scope->>'contractCode' = ${b.contractCode}`).execute();
  const capHd = hmHd.map((p) => Number((p.rule as { limit?: number } | null)?.limit ?? 0)).filter((n) => n > 0).sort((a, z) => z - a)[0] ?? null;
  const max = typeof x.branchCreditMax === 'number' ? x.branchCreditMax : capHd;
  if (max !== null && (b.creditLimit ?? 0) > max) throw Errors.validation(`Hạn mức công nợ của đơn vị vượt hạn mức ${typeof x.branchCreditMax === 'number' ? 'tối đa mỗi đơn vị (khung HO)' : 'công nợ cả hợp đồng'}: tối đa ${max.toLocaleString('vi-VN')} đ`);
  if (b.policyCodes.length) {
    const pol = await trx.selectFrom('purchase_policies').select(['code', 'scope']).where('tenant_id', '=', tenantId).where('code', 'in', b.policyCodes).execute();
    const ngoai = b.policyCodes.filter((c) => (pol.find((p) => p.code === c)?.scope as { contractCode?: string } | undefined)?.contractCode !== b.contractCode);
    if (ngoai.length) throw Errors.validation(`Chính sách không thuộc khung hợp đồng ${b.contractCode}: ${ngoai.join(', ')}`);
  }
  const warnings: string[] = [];
  const value = typeof x.value === 'number' ? x.value : 0;
  if (value > 0 && b.allocatedValue) {
    let q = trx.selectFrom('contract_applications').select((eb) => eb.fn.sum<string>('allocated_value').as('s')).where('tenant_id', '=', tenantId)
      .where('contract_code', '=', b.contractCode).where('status', 'in', ['draft', 'pending', 'approved']);
    if (b.id) q = q.where('id', '<>', b.id);
    const tong = Number((await q.executeTakeFirst())?.s ?? 0) + b.allocatedValue;
    if (tong > value) {
      const msg = `Tổng phân bổ các đơn vị ${tong.toLocaleString('vi-VN')} đ vượt giá trị hợp đồng ${value.toLocaleString('vi-VN')} đ`;
      if (x.valueMode === 'cap') throw Errors.validation(`${msg} (hợp đồng hạn mức cứng)`);
      warnings.push(`${msg} (giá trị dự kiến — chỉ cảnh báo)`);
    }
  }
  const vals = {
    allocated_value: b.allocatedValue ?? null, credit_limit: b.creditLimit ?? null, purchase_limit: b.purchaseLimit ?? null, purchase_period: b.purchasePeriod, order_limit: b.orderLimit ?? null, payment_term_days: b.paymentTermDays ?? null,
    policy_codes: JSON.stringify([...new Set(b.policyCodes)]), valid_from: b.validFrom ?? null, valid_to: b.validTo ?? null, note: b.note,
  };
  const now = new Date().toISOString();
  if (b.id) {
    const cur = await trx.selectFrom('contract_applications').select(['status', 'contract_code', 'branch_code']).where('tenant_id', '=', tenantId).where('id', '=', b.id).executeTakeFirst();
    if (!cur || cur.contract_code !== b.contractCode) throw Errors.notFound(`đăng ký ${b.id}`);
    if (cur.status !== 'draft') throw Errors.conflict('Chỉ sửa đăng ký ở trạng thái Nháp (đã duyệt muốn đổi: huỷ rồi đăng ký lại)');
    if (cur.branch_code !== b.branchCode) throw Errors.validation('Không đổi đơn vị của đăng ký đã lập — lập đăng ký mới cho đơn vị kia');
    await trx.updateTable('contract_applications').set({ ...vals, updated_at: now }).where('tenant_id', '=', tenantId).where('id', '=', b.id).execute();
    return { id: b.id, warnings };
  }
  const dup = await trx.selectFrom('contract_applications').select(['id', 'status']).where('tenant_id', '=', tenantId).where('contract_code', '=', b.contractCode)
    .where('branch_code', '=', b.branchCode).where('status', '<>', 'cancelled').executeTakeFirst();
  if (dup) throw Errors.conflict(`Đơn vị ${b.branchCode} đã có đăng ký áp dụng hợp đồng ${b.contractCode} — mở đăng ký đó để sửa`);
  const r = await trx.insertInto('contract_applications').values({ tenant_id: tenantId, contract_code: b.contractCode, branch_code: b.branchCode, ...vals,
    copied_from: b.copiedFrom, created_by: actor.id, created_by_name: actor.name }).returning('id').executeTakeFirstOrThrow();
  return { id: String(r.id), warnings };
}

// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6.1 tài liệu 30: TỰ SINH đăng ký từ khung HO — mỗi chi nhánh áp dụng của hợp đồng chưa có đăng ký → lập Nháp
// kế thừa hạn thanh toán, hiệu lực, hạn mức tối đa của HO (giảm thao tác; đơn vị sửa rồi gửi duyệt) (đóng góp)
export async function generateApplications(trx: Db, tenantId: string, actor: { id: string; name: string }, contractCode: string) {
  const { x, co } = await hopDong(trx, tenantId, contractCode);
  if (!co) throw Errors.validation(`Loại của hợp đồng ${contractCode} không có đăng ký áp dụng theo đơn vị`);
  const dsCn = Array.isArray(x.branchCodes) ? (x.branchCodes as string[]) : [];
  if (!dsCn.length) throw Errors.validation('Hợp đồng chưa ghi Chi nhánh áp dụng — chọn chi nhánh ở bước Thông tin hợp đồng rồi sinh đăng ký');
  const da = new Set((await trx.selectFrom('contract_applications').select('branch_code').where('tenant_id', '=', tenantId).where('contract_code', '=', contractCode)
    .where('status', '<>', 'cancelled').execute()).map((r) => r.branch_code));
  const created: string[] = [];
  for (const cn of dsCn.filter((c) => !da.has(c))) {
    await saveApplication(trx, tenantId, actor, applicationInput.parse({ contractCode, branchCode: cn, paymentTermDays: typeof x.paymentTermDays === 'number' ? x.paymentTermDays : null,
      creditLimit: typeof x.branchCreditMax === 'number' ? x.branchCreditMax : null, validFrom: typeof x.startDate === 'string' ? x.startDate : null,
      validTo: typeof x.endDate === 'string' ? x.endDate : null, note: 'Sinh từ khung HO', copiedFrom: 'HO' }));
    created.push(cn);
  }
  return { created, skipped: dsCn.filter((c) => da.has(c)) };
}

export type ApplicationTransition = 'submit' | 'approve' | 'reject' | 'cancel';
const TU: Record<ApplicationTransition, string[]> = { submit: ['draft'], approve: ['pending'], reject: ['pending'], cancel: ['draft', 'pending', 'approved'] };
const DEN: Record<ApplicationTransition, string> = { submit: 'pending', approve: 'approved', reject: 'draft', cancel: 'cancelled' };
const NHAN: Record<string, string> = { draft: 'Nháp', pending: 'Chờ duyệt', approved: 'Đã duyệt', cancelled: 'Đã huỷ' };

export async function transitionApplication(trx: Db, tenantId: string, actor: { id: string; name: string; isOwner: boolean; canApprove: boolean }, id: string, act: ApplicationTransition, reason = '') {
  const a = await trx.selectFrom('contract_applications').selectAll().where('tenant_id', '=', tenantId).where('id', '=', id).executeTakeFirst();
  if (!a) throw Errors.notFound(`đăng ký ${id}`);
  const ten = `${a.contract_code} / ${a.branch_code}`;
  if (!TU[act].includes(a.status)) throw Errors.conflict(`Đăng ký ${ten} đang ở trạng thái ${NHAN[a.status] ?? a.status} — không thực hiện được`);
  if ((act === 'reject' || act === 'cancel') && !reason.trim()) throw Errors.validation(act === 'reject' ? 'Nhập lý do từ chối' : 'Nhập lý do huỷ');
  if (act === 'cancel' && a.status === 'approved' && !actor.canApprove) throw Errors.forbidden('Huỷ đăng ký đã duyệt cần quyền duyệt hợp đồng');
  if (act === 'approve' && !actor.isOwner && a.submitted_by_id === actor.id) throw Errors.validation('Không tự duyệt đăng ký mình gửi — nhờ người có quyền duyệt khác');
  if (act === 'approve') {
    const { x } = await hopDong(trx, tenantId, a.contract_code);
    if ((x.status ?? 'active') !== 'active') throw Errors.conflict(`Hợp đồng ${a.contract_code} chưa Đang hiệu lực — duyệt hợp đồng trước rồi mới duyệt đăng ký của đơn vị`);
  }
  const now = new Date().toISOString();
  const set = act === 'submit' ? { submitted_by: actor.name, submitted_by_id: actor.id, submitted_at: now, reject_reason: '' }
    : act === 'approve' ? { approved_by: actor.name, approved_at: now }
    : act === 'reject' ? { reject_reason: reason.trim() }
    : { cancel_reason: reason.trim() };
  await trx.updateTable('contract_applications').set({ ...set, status: DEN[act], updated_at: now }).where('tenant_id', '=', tenantId).where('id', '=', id).execute();
  return { id, contractCode: a.contract_code, branchCode: a.branch_code, from: a.status, to: DEN[act] };
}
