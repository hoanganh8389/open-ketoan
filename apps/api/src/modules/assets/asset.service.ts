// @bizcity-layer D modules/tai-san
/**
 * Tài sản cố định, công cụ dụng cụ, chi phí chờ phân bổ.
 *
 *  - Loại tài sản và thẻ tài sản: thêm, sửa, xoá (chỉ xoá được thẻ chưa trích tháng nào), nhập hàng loạt.
 *  - Phân bổ chi phí: một thẻ chia số trích cho nhiều dòng (tỷ lệ %, chi nhánh chịu chi phí, TK chi phí,
 *    khoản mục, bộ phận, hợp đồng). Không có dòng: dùng TK chi phí / khoản mục / bộ phận trên thẻ.
 *  - Sự kiện: đánh giá lại (đổi nguyên giá, giá trị tính khấu hao, luỹ kế, số tháng còn lại, mức tháng),
 *    điều chuyển (đổi chi nhánh, tháng điều chuyển chia số trích theo ngày cho hai nơi), kiểm kê.
 *    Sự kiện không tự ghi sổ cái: bút toán (nếu có) lập bằng phiếu kế toán.
 *  - run(): tính khấu hao / phân bổ một tháng, ghi sổ nhật ký chung mỗi chi nhánh một chứng từ
 *    "Khấu hao, phân bổ" (docKey depreciation:<chi nhánh>:<YYYY-MM>, ngày cuối tháng):
 *        Nợ TK chi phí (kèm khoản mục, bộ phận, hợp đồng)  /  Có TK hao mòn 214x hoặc chờ phân bổ 242x
 *    Kế toán sửa tay được số trích một tháng (kèm lý do).
 *    Tháng thiếu: tháng trước (sau mốc luỹ kế chuyển sổ) chưa trích mà lẽ ra có số. catchUp: tính lần lượt từng tháng
 *    thiếu và DỒN vào tháng đang tính; dòng trích của tháng ghi covers_from = tháng thiếu đầu tiên đã dồn, bút toán
 *    có dòng riêng "trích bổ sung". Tính lại tháng đó thì phần dồn được tính lại theo lựa chọn mới.
 *    Tính lại một tháng: bút toán cũ ghi số âm, số trích từng thẻ của tháng đó tính lại từ đầu.
 *  - register(): sổ tài sản / bảng tính khấu hao, phân bổ theo khoảng ngày.
 * Ghi tăng tài sản (Nợ 211 / Có 331, xuất CCDC dùng Nợ 242 / Có 153) và ghi giảm (Nợ 214, 811 / Có 211)
 * lập bằng phiếu kế toán; thẻ tài sản lo phần trích hằng tháng và lịch sử tài sản.
 */
import { fromCents, toCents } from '@ketoan/contracts';
import { sql, type Insertable } from 'kysely';
import type { AssetDepreciationsTable } from '@ketoan/legacy/db-types';
import { db, toNumber, type Db } from '../../db/client.js';
import { Errors } from '../../core/errors.js';
import { writeAudit } from '../../core/audit.js';
import type { AuthContext } from '../../core/auth.js';
import { accountRepository, documentService, eventStore, voucherService } from '../../kernel/public.js';
import type { DraftLine } from '../../kernel/public.js';
import {
  addDays, chargeFor, effectiveAt, firstChargePeriod, firstDayOf, fromIndex, lastDayOf, monthIndex, periodLabel, periodOf, scheduleAfter, splitByDays, splitByPercent,
  type DepreciableAsset, type Period, type Revaluation,
} from './depreciation.js';
import { sameTx, type ActionTx } from '@bizcity/platform/core/actions';
import { assignSerialItemTx, registerSerialsTx, serialsByIdTx } from '@bizcity/platform/core/item-serials';
import { defineSubscriber } from '../../core/events.js';
import { MAX_TEN_HANG, saveProduct, sameNameProduct } from '../catalog/catalog.service.js';
import { nextPrefixSku, nextSku, tienToNhom } from '../catalog/sku-rule.js';

export type AssetKind = 'fixed_asset' | 'tool' | 'prepaid';
export const KIND_LABEL: Record<AssetKind, string> = { fixed_asset: 'Tài sản cố định', tool: 'Công cụ dụng cụ', prepaid: 'Chi phí chờ phân bổ' };
export const EVENT_LABEL: Record<string, string> = { revaluation: 'Đánh giá lại', transfer: 'Điều chuyển', audit: 'Kiểm kê', increase: 'Hạch toán ghi tăng', decrease: 'Hạch toán ghi giảm / thanh lý', issue: 'Cấp phát', recall: 'Thu hồi' };
// [2026-12-04 10:00 PM Nguyễn Văn Thủy] HD — tình trạng khi thu hồi (0206, tài liệu 40 B5) (đóng góp)
export const RECALL_CONDITION: Record<string, string> = { good: 'Dùng tốt, tái sử dụng', repair: 'Hỏng, cần sửa chữa', dispose: 'Đề nghị thanh lý' };
export const AUDIT_RESULT: Record<string, string> = { ok: 'Còn, đang dùng tốt', damaged: 'Hỏng, cần sửa chữa', unused: 'Không dùng đến', missing: 'Thiếu, không tìm thấy' };

export interface CategoryInput {
  code: string; name: string; kind: AssetKind; assetAccount?: string | null; depreciationAccount: string; expenseAccount: string; usefulLifeMonths?: number | null; allocationMethod?: 'daily' | 'monthly'; parentCode?: string | null; isActive?: boolean;
}
export interface AllocationInput { percent: number; branchCode?: string | null; expenseAccount: string; costItemCode?: string | null; departmentCode?: string | null; contractCode?: string | null }
export interface AssetInput {
  code: string; name: string; kind: AssetKind; categoryCode?: string | null; branchCode: string; unit?: string; quantity?: number;
  acquiredDate?: string | null; startDate: string; originalCost: number; depreciableAmount?: number | null; usefulLifeMonths: number; monthlyAmount?: number | null;
  taxMonthlyAmount?: number | null; openingAccumulated?: number; openingAsOf?: string | null; openingRemainingMonths?: number | null; allocationMethod?: 'daily' | 'monthly';
  assetAccount?: string | null; depreciationAccount: string; expenseAccount: string;
  costItemCode?: string | null; departmentCode?: string | null; contractCode?: string | null; contractSeq?: number | null; toolGroupCode?: string | null; usagePurposeCode?: string | null; specs?: { name: string; value: string }[]; allocations?: AllocationInput[];
  status?: 'in_use' | 'stopped' | 'disposed'; disposedDate?: string | null; note?: string;
  /** [2026-12-04 09:35 PM Nguyễn Văn Thủy] HD — ghi tăng từ chứng từ mua: dòng sổ cái nguồn (sự kiện + số dòng) và mặt hàng (0205, tài liệu 40 B4) (đóng góp) */
  source?: { eventId: string; lineNo: number } | null; sku?: string | null;
}
export interface EventInput {
  kind: 'revaluation' | 'transfer' | 'audit' | 'issue' | 'recall';
  /** [2026-12-04 10:00 PM Nguyễn Văn Thủy] HD — cấp phát: người / bộ phận giữ, vị trí; thu hồi: tình trạng (đóng góp) */
  employeeCode?: string | null; departmentCode?: string | null; location?: string | null; condition?: 'good' | 'repair' | 'dispose';
  date: string;
  docNo?: string;
  note?: string;
  /** Đánh giá lại: chênh lệch (tăng +, giảm −) và thời gian còn lại. */
  costDelta?: number; depreciableDelta?: number | null; accumulatedDelta?: number; remainingMonths?: number | null; monthlyAmount?: number | null;
  /** Điều chuyển. */
  toBranchCode?: string;
  /** Kiểm kê. */
  result?: 'ok' | 'damaged' | 'unused' | 'missing'; actualQuantity?: number | null;
}

export function parsePeriod(s: string): Period {
  const m = /^(\d{4})-(\d{2})$/.exec(s);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) throw Errors.validation('Kỳ dạng YYYY-MM');
  return { year: Number(m[1]), month: Number(m[2]) };
}

const cents = (v: string | number | null | undefined) => toCents(toNumber(v ?? 0));
const centsOrNull = (v: string | number | null | undefined) => (v === null || v === undefined ? null : toCents(toNumber(v)));

export interface CalcRow {
  start_date: string; original_cost: string; depreciable_amount: string | null; useful_life_months: number; monthly_amount: string | null;
  opening_accumulated: string; opening_as_of: string | null; opening_remaining_months: number | null; status: string; disposed_date: string | null; allocation_method?: string | null;
}
export const calcOf = (r: CalcRow, revaluations: Revaluation[] = []): DepreciableAsset => ({
  startDate: r.start_date,
  originalCost: cents(r.original_cost),
  depreciableAmount: centsOrNull(r.depreciable_amount),
  usefulLifeMonths: r.useful_life_months,
  monthlyAmount: centsOrNull(r.monthly_amount),
  openingAccumulated: cents(r.opening_accumulated),
  openingAsOf: r.opening_as_of,
  openingRemainingMonths: r.opening_remaining_months,
  status: r.status,
  disposedDate: r.disposed_date,
  allocationMethod: r.allocation_method ?? 'daily',
  revaluations,
});

export const revaluationOf = (e: { event_date: string; payload: Record<string, unknown> }): Revaluation => ({
  date: e.event_date,
  costDelta: cents(e.payload.costDelta as number),
  depreciableDelta: cents((e.payload.depreciableDelta ?? e.payload.costDelta) as number),
  accumulatedDelta: cents(e.payload.accumulatedDelta as number),
  monthlyAmount: centsOrNull(e.payload.monthlyAmount as number | null),
  remainingMonths: (e.payload.remainingMonths as number | null) ?? null,
});

/**
 * Các lần đánh giá lại của một tài sản, đã tính mức tháng khi chỉ khai số tháng còn lại:
 * mức = phần còn lại tại tháng đánh giá ÷ số tháng. `sumBefore(i)`: số đã trích (xu) trước tháng i.
 */
export function buildRevaluations(a: CalcRow, events: { kind: string; event_date: string | Date; payload: Record<string, unknown> }[], sumBefore: (i: number) => number): Revaluation[] {
  const revals: Revaluation[] = [];
  for (const e of events.filter((x) => x.kind === 'revaluation')) {
    const r = revaluationOf({ event_date: String(e.event_date), payload: e.payload });
    if (r.remainingMonths && r.monthlyAmount === null) {
      const before = calcOf(a, revals);
      const eff = effectiveAt({ ...before, revaluations: [...revals, { ...r, remainingMonths: null }] }, periodOf(r.date));
      const left = eff.depreciable - eff.opening - sumBefore(monthIndex(periodOf(r.date)));
      r.monthlyAmount = Math.max(Math.round(left / r.remainingMonths / 100) * 100, 0);
    }
    revals.push(r);
  }
  return revals;
}

/** Kiểm tra tài khoản: có trong danh mục, là tài khoản chi tiết, đang dùng. */
async function accountProblems(trx: Db, tenantId: string, codes: (string | null | undefined)[], accounts?: Awaited<ReturnType<typeof accountRepository.mapByCode>>) {
  const map = accounts ?? (await accountRepository.mapByCode(trx, tenantId));
  const problems: string[] = [];
  for (const c of codes) {
    if (!c) continue;
    const a = map.get(c);
    if (!a) problems.push(`Tài khoản ${c} không có trong danh mục`);
    else if (!a.is_posting) problems.push(`Tài khoản ${c} là tài khoản tổng hợp, hãy chọn tài khoản chi tiết`);
    else if (!a.is_active) problems.push(`Tài khoản ${c} đã ngừng sử dụng`);
  }
  return problems;
}
async function assertAccounts(trx: Db, tenantId: string, codes: (string | null | undefined)[]) {
  const problems = await accountProblems(trx, tenantId, codes);
  if (problems.length) throw Errors.validation('Tài khoản chưa đúng', problems);
}

/** Danh mục dùng khi kiểm tra một loạt thẻ (nạp một lần). */
async function loadLookups(trx: Db, tenantId: string) {
  const [branches, categories, accounts, extra] = await Promise.all([
    trx.selectFrom('branches').select(['id', 'code']).where('tenant_id', '=', tenantId).execute(),
    trx.selectFrom('asset_categories').select(['id', 'code']).where('tenant_id', '=', tenantId).execute(),
    accountRepository.mapByCode(trx, tenantId),
    trx.selectFrom('dimensions').select(['kind', 'code']).where('tenant_id', '=', tenantId).where('kind', 'in', ['tool_group', 'usage_purpose']).execute(),
  ]);
  return {
    branches: new Map(branches.map((b) => [b.code, b.id])), categories: new Map(categories.map((c) => [c.code, c.id])), accounts,
    toolGroups: new Set(extra.filter((d) => d.kind === 'tool_group').map((d) => d.code)),
    usagePurposes: new Set(extra.filter((d) => d.kind === 'usage_purpose').map((d) => d.code)),
  };
}
type Lookups = Awaited<ReturnType<typeof loadLookups>>;

/** Kiểm tra một thẻ và dựng dòng ghi bảng; trả lỗi thay vì ném để nhập hàng loạt báo đủ mọi dòng sai. */
async function buildAssetRow(trx: Db, tenantId: string, input: AssetInput, lk: Lookups) {
  const problems: string[] = [];
  const warnings: string[] = [];
  const branchId = lk.branches.get(input.branchCode);
  if (!branchId) problems.push(`Chi nhánh ${input.branchCode} không có trong danh mục`);
  const categoryId = input.categoryCode ? lk.categories.get(input.categoryCode) : null;
  if (input.categoryCode && !categoryId) problems.push(`Loại tài sản ${input.categoryCode} không có trong danh mục`);
  if (input.toolGroupCode && !lk.toolGroups.has(input.toolGroupCode)) problems.push(`Nhóm công cụ dụng cụ ${input.toolGroupCode} không có trong danh mục`);
  if (input.usagePurposeCode && !lk.usagePurposes.has(input.usagePurposeCode)) problems.push(`Mục đích sử dụng ${input.usagePurposeCode} không có trong danh mục`);
  const depreciable = input.depreciableAmount ?? input.originalCost;
  if ((input.openingAccumulated ?? 0) > depreciable + 0.5) {
    warnings.push(`Luỹ kế đầu ${fmt(input.openingAccumulated ?? 0)} vượt giá trị tính khấu hao ${fmt(depreciable)} (lố ${fmt((input.openingAccumulated ?? 0) - depreciable)}): không trích thêm; kiểm tra và điều chỉnh bằng Đánh giá lại kèm phiếu kế toán`);
  }
  if (input.status !== 'disposed' && input.openingAsOf && input.openingRemainingMonths === 0 && (input.openingAccumulated ?? 0) < depreciable - 0.5) {
    warnings.push(`Hết số tháng nhưng còn ${fmt(depreciable - (input.openingAccumulated ?? 0))} chưa trích: tháng đầu tiên sẽ trích nốt toàn bộ`);
  }
  if ((input.openingAccumulated ?? 0) > 0 && !input.openingAsOf) problems.push('Có luỹ kế đầu thì phải ghi luỹ kế tính tới ngày nào');
  if (input.status === 'disposed' && !input.disposedDate) problems.push('Thẻ đã ghi giảm phải có ngày ghi giảm');
  if (input.kind === 'fixed_asset' && !input.assetAccount) problems.push('Tài sản cố định phải có tài khoản nguyên giá (211x, 213x)');
  // [2026-12-14 05:50 PM Nguyễn Văn Thủy] UXMH — 0244 kỳ thanh toán phải có trong lịch của hợp đồng (đóng góp)
  if (input.contractSeq && input.contractCode && !(await trx.selectFrom('contract_schedules').select('id').where('tenant_id', '=', tenantId).where('contract_code', '=', input.contractCode).where('seq', '=', input.contractSeq).executeTakeFirst())) problems.push(`Hợp đồng ${input.contractCode} không có kỳ thanh toán số ${input.contractSeq}`);
  const allocations = input.allocations ?? [];
  if (allocations.length) {
    const total = allocations.reduce((s, a) => s + Number(a.percent), 0);
    if (Math.abs(total - 100) > 0.001) problems.push(`Tổng tỷ lệ phân bổ phải bằng 100% (đang ${total}%)`);
    for (const a of allocations) if (a.branchCode && !lk.branches.has(a.branchCode)) problems.push(`Chi nhánh chịu chi phí ${a.branchCode} không có trong danh mục`);
  }
  problems.push(...(await accountProblems(trx, tenantId, [input.assetAccount, input.depreciationAccount, input.expenseAccount, ...allocations.map((a) => a.expenseAccount)], lk.accounts)));
  const row = {
    code: input.code.trim(), name: input.name.trim(), kind: input.kind, category_id: categoryId ?? null, branch_id: branchId ?? '0',
    unit: input.unit ?? '', quantity: input.quantity ?? 1, track_mode: (input.quantity ?? 1) > 1 ? 'quantity' : 'unit', acquired_date: input.acquiredDate || null, start_date: input.startDate,
    original_cost: input.originalCost, depreciable_amount: input.depreciableAmount && input.depreciableAmount !== input.originalCost ? input.depreciableAmount : null,
    useful_life_months: input.usefulLifeMonths, monthly_amount: input.monthlyAmount || null, tax_monthly_amount: input.taxMonthlyAmount ?? null,
    opening_accumulated: input.openingAccumulated ?? 0, opening_as_of: input.openingAsOf || null, opening_remaining_months: input.openingRemainingMonths ?? null,
    asset_account: input.assetAccount || null, depreciation_account: input.depreciationAccount, expense_account: input.expenseAccount,
    cost_item_code: input.costItemCode || null, department_code: input.departmentCode || null, contract_code: input.contractCode || null,
    // [2026-12-14 05:50 PM Nguyễn Văn Thủy] UXMH — 0244 kỳ thanh toán của hợp đồng; bỏ hợp đồng thì bỏ luôn kỳ (đóng góp)
    contract_seq: input.contractCode ? input.contractSeq ?? null : null,
    tool_group_code: input.toolGroupCode || null, usage_purpose_code: input.usagePurposeCode || null,
    ...(input.specs !== undefined ? { specs: JSON.stringify(input.specs.filter((s) => s.value)) } : {}),
    status: input.status ?? 'in_use', disposed_date: input.disposedDate || null, note: input.note ?? '',
    allocation_method: input.allocationMethod ?? 'daily',
  };
  const allocRows = allocations.map((a, i) => ({
    line_no: i + 1, percent: a.percent, branch_id: a.branchCode ? lk.branches.get(a.branchCode) ?? null : null, expense_account: a.expenseAccount,
    cost_item_code: a.costItemCode || null, department_code: a.departmentCode || null, contract_code: a.contractCode || null,
  }));
  return { row, allocRows, problems, warnings };
}

const fmt = (n: number) => Math.round(n).toLocaleString('vi-VN');

async function saveAllocations(trx: Db, assetId: string, rows: Awaited<ReturnType<typeof buildAssetRow>>['allocRows']) {
  await trx.deleteFrom('asset_allocations').where('asset_id', '=', assetId).execute();
  if (rows.length) await trx.insertInto('asset_allocations').values(rows.map((r) => ({ ...r, asset_id: assetId }))).execute();
}

interface AssetListRow extends CalcRow {
  id: string; source_doc_no: string | null; so_sach: string | null; sku: string | null; seri_item_id: string; track_mode: string; holder_employee_code: string | null; holder_department_code: string | null; holder_location: string | null; code: string; name: string; kind: string; category_code: string | null; category_name: string | null; branch_code: string; branch_name: string;
  unit: string; quantity: string; acquired_date: string | null; tax_monthly_amount: string | null;
  asset_account: string | null; depreciation_account: string; expense_account: string;
  cost_item_code: string | null; department_code: string | null; contract_code: string | null; contract_seq: number | null; tool_group_code: string | null; usage_purpose_code: string | null; specs: { name: string; value: string }[] | null; has_photo: boolean; note: string; posted: string; last_period: string | null; reval_acc: string; reval_cost: string;
}

export const assetService = {
  /* ---------------- Loại tài sản ---------------- */
  async listCategories(auth: AuthContext) {
    const rows = await db.selectFrom('asset_categories').selectAll().where('tenant_id', '=', auth.tenantId).orderBy('kind').orderBy('code').execute();
    return rows.map((r) => ({ code: r.code, name: r.name, kind: r.kind, kindLabel: KIND_LABEL[r.kind as AssetKind], assetAccount: r.asset_account, depreciationAccount: r.depreciation_account, expenseAccount: r.expense_account, usefulLifeMonths: r.useful_life_months, allocationMethod: r.allocation_method ?? 'daily', parentCode: r.parent_code, isActive: r.is_active }));
  },

  async saveCategory(auth: AuthContext, input: CategoryInput, existingCode?: string) {
    return db.transaction().execute((trx) => assetService.saveCategoryIn(trx, auth, input, existingCode));
  },

  // [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): bản *In chạy trong giao dịch của action (defineAction); bản cũ giữ chữ ký, tự mở giao dịch
  async saveCategoryIn(trx: ActionTx, auth: AuthContext, input: CategoryInput, existingCode?: string) {
    return sameTx(trx, async (trx) => {
      const code = (existingCode ?? input.code).trim();
      // Loại cha (đã có loại con) khai tài khoản tổng hợp; loại thường khai tài khoản chi tiết.
      const isGroup = Boolean(existingCode && (await trx.selectFrom('asset_categories').select('id').where('tenant_id', '=', auth.tenantId).where('parent_code', '=', code).executeTakeFirst()));
      if (isGroup) {
        const map = await accountRepository.mapByCode(trx, auth.tenantId);
        const missing = [input.assetAccount, input.depreciationAccount, input.expenseAccount].filter((c): c is string => Boolean(c) && !map.has(c!));
        if (missing.length) throw Errors.validation('Tài khoản chưa đúng', missing.map((c) => `Tài khoản ${c} không có trong danh mục`));
      } else await assertAccounts(trx, auth.tenantId, [input.assetAccount, input.depreciationAccount, input.expenseAccount]);
      const parent = input.parentCode?.trim() || null;
      if (parent) {
        if (parent === code) throw Errors.validation('Loại cha không được là chính nó');
        if (!(await trx.selectFrom('asset_categories').select('id').where('tenant_id', '=', auth.tenantId).where('code', '=', parent).executeTakeFirst())) throw Errors.validation(`Loại cha ${parent} không có trong danh mục`);
      }
      const values = { name: input.name.trim(), kind: input.kind, asset_account: input.assetAccount || null, depreciation_account: input.depreciationAccount, expense_account: input.expenseAccount, useful_life_months: input.usefulLifeMonths || null, allocation_method: input.allocationMethod ?? 'daily', parent_code: parent, is_active: input.isActive ?? true };
      if (existingCode) {
        const r = await trx.updateTable('asset_categories').set(values).where('tenant_id', '=', auth.tenantId).where('code', '=', existingCode).executeTakeFirst();
        if (!Number(r.numUpdatedRows)) throw Errors.notFound(`loại tài sản ${existingCode}`);
      } else {
        const dup = await trx.selectFrom('asset_categories').select('id').where('tenant_id', '=', auth.tenantId).where('code', '=', input.code.trim()).executeTakeFirst();
        if (dup) throw Errors.conflict(`Mã loại tài sản ${input.code} đã có`);
        await trx.insertInto('asset_categories').values({ tenant_id: auth.tenantId, code: input.code.trim(), ...values }).execute();
      }
      await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: existingCode ? 'asset_category.update' : 'asset_category.create', objectType: 'asset_category', objectId: existingCode ?? input.code, after: input });
      return { code: existingCode ?? input.code.trim() };
    });
  },

  async removeCategory(auth: AuthContext, code: string) {
    return db.transaction().execute((trx) => assetService.removeCategoryIn(trx, auth, code));
  },

  // [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): bản *In chạy trong giao dịch của action (defineAction); bản cũ giữ chữ ký, tự mở giao dịch
  async removeCategoryIn(trx: ActionTx, auth: AuthContext, code: string) {
    return sameTx(trx, async (trx) => {
      const before = await trx.selectFrom('asset_categories').selectAll().where('tenant_id', '=', auth.tenantId).where('code', '=', code).executeTakeFirst();
      if (!before) throw Errors.notFound(`loại tài sản ${code}`);
      const child = await trx.selectFrom('asset_categories').select('code').where('tenant_id', '=', auth.tenantId).where('parent_code', '=', code).executeTakeFirst();
      if (child) throw Errors.conflict(`Loại ${code} có loại con (${child.code}): xoá loại con trước`);
      const used = await trx.selectFrom('assets').select('code').where('tenant_id', '=', auth.tenantId).where('category_id', '=', before.id).executeTakeFirst();
      if (used) throw Errors.conflict(`Loại ${code} đang dùng ở thẻ ${used.code}: bỏ tích "Theo dõi" để ngừng dùng`);
      await trx.deleteFrom('asset_categories').where('id', '=', before.id).execute();
      await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'asset_category.delete', objectType: 'asset_category', objectId: code, before });
      return { code };
    });
  },

  /* ---------------- Thẻ tài sản ---------------- */
  async list(auth: AuthContext, q: { kind?: AssetKind; search?: string; code?: string; sku?: string }) {
    const res = await sql<AssetListRow>`
      SELECT a.id, a.code, a.name, a.kind, c.code AS category_code, c.name AS category_name, b.code AS branch_code, b.name AS branch_name,
             a.unit, a.quantity, a.acquired_date::text, a.start_date::text, a.original_cost, a.depreciable_amount, a.useful_life_months, a.monthly_amount, a.tax_monthly_amount,
             a.opening_accumulated, a.opening_as_of::text, a.opening_remaining_months, a.asset_account, a.depreciation_account, a.expense_account,
             a.cost_item_code, a.department_code, a.contract_code, a.contract_seq, a.tool_group_code, a.usage_purpose_code, a.specs, (a.photo IS NOT NULL) AS has_photo, a.status, a.disposed_date::text, a.allocation_method, a.note, a.source_doc_no, a.sku, a.seri_item_id, a.track_mode, a.holder_employee_code, a.holder_department_code, a.holder_location,
             COALESCE((SELECT SUM(d.amount) FROM asset_depreciations d WHERE d.asset_id = a.id), 0) AS posted,
             (SELECT to_char(make_date(d.year, d.month, 1), 'YYYY-MM') FROM asset_depreciations d
               WHERE d.asset_id = a.id AND d.amount IS NOT NULL ORDER BY d.year DESC, d.month DESC LIMIT 1) AS last_period,
             COALESCE((SELECT SUM((e.payload->>'accumulatedDelta')::numeric) FROM asset_events e WHERE e.asset_id = a.id AND e.kind = 'revaluation'), 0) AS reval_acc,
             COALESCE((SELECT SUM((e.payload->>'costDelta')::numeric) FROM asset_events e WHERE e.asset_id = a.id AND e.kind = 'revaluation'), 0) AS reval_cost,
             -- [2026-12-05 05:50 PM Nguyễn Văn Thủy] HD — T03: nguyên giá theo sổ hiện nay của dòng nguồn (bút toán còn hiệu lực). Nguồn là phiếu giá vốn tháng
             -- (gộp theo mã) → khớp mã hàng + TK; nguồn khác → khớp đúng dòng. Tính lại giá vốn / sửa chứng từ thì thẻ thấy lệch (đóng góp)
             -- [2026-12-09 kiennt] NT-MH-053 — thẻ từ dòng chờ ghi tăng (một dòng nhiều thẻ): nguyên giá theo phiếu ghi tăng riêng, không so với dòng nguồn (đóng góp)
             CASE WHEN a.source_event_id IS NULL OR EXISTS (SELECT 1 FROM asset_events x WHERE x.asset_id = a.id AND x.kind = 'increase' AND x.payload ? 'postingDocKey') THEN NULL ELSE COALESCE((
               SELECT SUM(l2.debit) FROM (
                 SELECT l0.account_code, l0.product_sku, l0.line_no, e0.doc_type, e0.event_id
                   FROM bizcity_read.ledger_lines l0 JOIN bizcity_read.ledger_entries e0 ON e0.id = l0.entry_id
                  WHERE e0.tenant_id = a.tenant_id AND e0.event_id = a.source_event_id AND l0.line_no = a.source_line_no AND l0.debit > 0
                  ORDER BY e0.id DESC LIMIT 1) s0
               JOIN bizcity_read.ledger_entries e2 ON e2.event_id = s0.event_id AND e2.tenant_id = a.tenant_id AND e2.status = 'posted' AND NOT e2.is_reversal
               JOIN bizcity_read.ledger_lines l2 ON l2.entry_id = e2.id AND l2.account_code = s0.account_code AND l2.debit > 0
                AND (CASE WHEN s0.doc_type = 'cogs' THEN COALESCE(l2.product_sku, '') = COALESCE(s0.product_sku, '') ELSE l2.line_no = s0.line_no END)), 0) END AS so_sach
        FROM assets a
        JOIN branches b ON b.id = a.branch_id
        LEFT JOIN asset_categories c ON c.id = a.category_id
       WHERE a.tenant_id = ${auth.tenantId}
         ${q.kind ? sql`AND a.kind = ${q.kind}` : sql``}
         ${q.code ? sql`AND a.code = ${q.code}` : sql``}
         ${q.sku ? sql`AND a.sku = ${q.sku}` : sql``}
         ${q.search ? sql`AND (a.code ILIKE ${'%' + q.search + '%'} OR a.name ILIKE ${'%' + q.search + '%'})` : sql``}
       ORDER BY a.kind, a.code`.execute(db);
    const ids = res.rows.map((r) => r.id);
    const allocs = ids.length
      ? await db.selectFrom('asset_allocations as l').leftJoin('branches as b', 'b.id', 'l.branch_id').select(['l.asset_id', 'l.line_no', 'l.percent', 'b.code as branch_code', 'l.expense_account', 'l.cost_item_code', 'l.department_code', 'l.contract_code']).where('l.asset_id', 'in', ids).orderBy('l.line_no').execute()
      : [];
    return res.rows.map((r) => {
      const cost = toNumber(r.original_cost) + toNumber(r.reval_cost);
      const depreciable = (r.depreciable_amount === null ? toNumber(r.original_cost) : toNumber(r.depreciable_amount)) + toNumber(r.reval_cost);
      const accumulated = toNumber(r.opening_accumulated) + toNumber(r.reval_acc) + toNumber(r.posted);
      return {
        code: r.code, name: r.name, kind: r.kind, kindLabel: KIND_LABEL[r.kind as AssetKind], categoryCode: r.category_code, categoryName: r.category_name,
        branchCode: r.branch_code, branchName: r.branch_name, unit: r.unit, quantity: toNumber(r.quantity), acquiredDate: r.acquired_date, startDate: r.start_date,
        originalCost: toNumber(r.original_cost), currentCost: cost, depreciableAmount: r.depreciable_amount === null ? null : toNumber(r.depreciable_amount),
        usefulLifeMonths: r.useful_life_months, monthlyAmount: r.monthly_amount === null ? null : toNumber(r.monthly_amount), taxMonthlyAmount: r.tax_monthly_amount === null ? null : toNumber(r.tax_monthly_amount),
        openingAccumulated: toNumber(r.opening_accumulated), openingAsOf: r.opening_as_of, openingRemainingMonths: r.opening_remaining_months,
        assetAccount: r.asset_account, depreciationAccount: r.depreciation_account, expenseAccount: r.expense_account,
        costItemCode: r.cost_item_code, departmentCode: r.department_code, contractCode: r.contract_code, contractSeq: r.contract_seq, toolGroupCode: r.tool_group_code, usagePurposeCode: r.usage_purpose_code, specs: r.specs ?? [], hasPhoto: r.has_photo, status: r.status,
        disposedDate: r.disposed_date, allocationMethod: r.allocation_method ?? 'daily', note: r.note, sourceDocNo: r.source_doc_no, nguyenGiaSo: r.so_sach === null ? null : toNumber(r.so_sach), sku: r.sku, seriItemId: r.seri_item_id, trackMode: r.track_mode, holderEmployeeCode: r.holder_employee_code, holderDepartmentCode: r.holder_department_code, holderLocation: r.holder_location, accumulated: fromCents(toCents(accumulated)), remaining: fromCents(toCents(depreciable - accumulated)), lastPeriod: r.last_period,
        allocations: allocs.filter((l) => l.asset_id === r.id).map((l) => ({ percent: toNumber(l.percent), branchCode: l.branch_code, expenseAccount: l.expense_account, costItemCode: l.cost_item_code, departmentCode: l.department_code, contractCode: l.contract_code })),
      };
    });
  },

  async create(auth: AuthContext, input: AssetInput) {
    return db.transaction().execute((trx) => assetService.createIn(trx, auth, input));
  },

  // [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): bản *In chạy trong giao dịch của action (defineAction); bản cũ giữ chữ ký, tự mở giao dịch
  async createIn(trx: ActionTx, auth: AuthContext, input: AssetInput) {
    return sameTx(trx, async (trx) => {
      const dup = await trx.selectFrom('assets').select('id').where('tenant_id', '=', auth.tenantId).where('code', '=', input.code.trim()).executeTakeFirst();
      if (dup) throw Errors.conflict(`Mã tài sản ${input.code} đã có`);
      const b = await buildAssetRow(trx, auth.tenantId, input, await loadLookups(trx, auth.tenantId));
      if (b.problems.length) throw Errors.validation('Thẻ tài sản chưa đúng', b.problems);
      const nguon = await nguonThe(trx, auth.tenantId, input, auth.actorName);
      // [2026-12-09 kiennt] NT-MH-053 — thẻ lập từ dòng chờ ghi tăng: đọc dòng TRƯỚC khi ghi thẻ (sau khi ghi, số còn lại đã trừ thẻ này) (đóng góp)
      const cho = input.source ? (await ungVienGhiTang(trx, auth.tenantId, input.kind, { eventId: input.source.eventId, lineNo: input.source.lineNo })).find((u) => u.choGhiTang) : undefined;
      let ghiTang: { docKey: string; docNo: string; id: string } | null = null;
      if (cho) {
        const tkNo = input.kind === 'fixed_asset' ? b.row.asset_account : b.row.depreciation_account;
        if (!tkNo || tkNo.startsWith(DAU_TK_CHO)) throw Errors.validation(`Thẻ ${KIND_LABEL[input.kind].toLowerCase()} chưa có TK ${input.kind === 'fixed_asset' ? 'nguyên giá (211x, 213x)' : 'chờ phân bổ (242x)'} — chọn nhóm tài sản hoặc khai TK trên thẻ (không dùng TK chờ ghi tăng ${cho.account})`);
        const dien = `Ghi tăng ${KIND_LABEL[input.kind].toLowerCase()} ${b.row.code} ${b.row.name} — từ ${cho.docNo}`.slice(0, 500);
        const ct = await voucherService.createIn(trx, auth, {
          docType: 'manual', branchCode: cho.branchCode, docDate: input.acquiredDate || input.startDate, description: dien, counterparty: '', reference: cho.docNo, sourceRef: nguonTaiSan(input.kind, b.row.code),
          lines: [{ debitAccount: tkNo, creditAccount: cho.account, amount: fromCents(toCents(input.originalCost)), description: dien }],
        } as Parameters<typeof voucherService.createIn>[2]);
        ghiTang = { docKey: ct.docKey, docNo: ct.docNo, id: String(ct.id) };
      }
      const cotNguon = cho && ghiTang ? { ...nguon, source_event_id: ghiTang.id, source_line_no: null, source_doc_no: cho.docNo } : nguon;
      // [2026-12-10 03:59 PM Johnny Chu - Chu Hoàng Anh] ADR-0017 — K3: thẻ theo dõi từng cái = một chiếc ở lõi; có mặt hàng ⇒ lõi cấp seri_item_id (khoá ngoại 0229 bắt buộc)
      const seri = await capDonViLoi(trx, auth.tenantId, auth.actor, b.row.track_mode, nguon.item_id);
      const r = await trx.insertInto('assets').values({ tenant_id: auth.tenantId, ...b.row, ...cotNguon, ...seri }).returning('id').executeTakeFirstOrThrow();
      await saveAllocations(trx, r.id, b.allocRows);
      await dongBoDonViLoi(trx, auth.tenantId, auth.actor, r.id);
      // [2026-12-08 01:30 AM Nguyễn Văn Thủy] DM — tài sản THAM CHIẾU nhóm cố định của danh mục hàng hoá, dịch vụ (0222 group_role): thẻ CCDC / TSCĐ /
      //   chờ phân bổ trỏ mặt hàng CHƯA có nhóm → gắn nhóm cố định cùng vai trò (TK 213 → TSCĐ vô hình); đã có nhóm giữ nguyên (đóng góp)
      if (nguon.sku) {
        const vaiTro = input.kind === 'fixed_asset' && String(input.assetAccount ?? '').startsWith('213') ? 'intangible_asset' : input.kind;
        await sql`UPDATE products p SET group_code = (SELECT c.code FROM item_classes c WHERE c.tenant_id = p.tenant_id AND c.kind = 'group' AND c.group_role = ${vaiTro})
          WHERE p.tenant_id = ${auth.tenantId} AND p.sku = ${nguon.sku} AND p.group_code IS NULL`.execute(trx);
      }
      // [2026-12-07 Nguyễn Văn Thủy] GHI TĂNG TỪ CHỨNG TỪ MUA là một phiếu ghi tăng ở sổ chứng từ chung (0213): dòng asset_events loại increase mang số chứng từ
      //   nguồn → sổ chứng từ có phiếu "Ghi tăng tài sản", nối về phiếu kế toán nguồn (và qua đó chứng từ mua hàng) ở Hành trình HT18. Nhiều thẻ từ
      //   cùng một chứng từ mua = một phiếu ghi tăng nhiều dòng. Trước đây chỉ lập thẻ, sổ chứng từ không thấy (đóng góp)
      if (cho && ghiTang) {
        await trx.insertInto('asset_events').values({
          tenant_id: auth.tenantId, asset_id: r.id, kind: 'increase', event_date: input.acquiredDate || input.startDate, doc_no: ghiTang.docNo,
          payload: JSON.stringify({ eventId: cho.eventId, lineNo: cho.lineNo, total: input.originalCost, choGhiTang: true, postingDocKey: ghiTang.docKey, postingEventId: ghiTang.id }),
          note: `Ghi tăng từ chứng từ chờ ghi tăng ${cho.docNo} (Có ${cho.account})`, created_by: auth.actorName,
        }).execute();
      } else if (nguon.source_event_id) {
        await trx.insertInto('asset_events').values({
          tenant_id: auth.tenantId, asset_id: r.id, kind: 'increase', event_date: input.acquiredDate ?? input.startDate, doc_no: nguon.source_doc_no ?? '',
          payload: JSON.stringify({ eventId: nguon.source_event_id, lineNo: nguon.source_line_no, total: input.originalCost }), note: `Ghi tăng từ chứng từ ${nguon.source_doc_no ?? ''}`.trim(), created_by: auth.actorName,
        }).execute();
      }
      await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'asset.create', objectType: 'asset', objectId: b.row.code, after: input });
      return { code: b.row.code, warnings: b.warnings };
    });
  },

  async update(auth: AuthContext, code: string, input: AssetInput) {
    return db.transaction().execute((trx) => assetService.updateIn(trx, auth, code, input));
  },

  // [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): bản *In chạy trong giao dịch của action (defineAction); bản cũ giữ chữ ký, tự mở giao dịch
  async updateIn(trx: ActionTx, auth: AuthContext, code: string, input: AssetInput) {
    return sameTx(trx, async (trx) => {
      const cur = await trx.selectFrom('assets').selectAll().where('tenant_id', '=', auth.tenantId).where('code', '=', code).executeTakeFirst();
      if (!cur) throw Errors.notFound(`tài sản ${code}`);
      const b = await buildAssetRow(trx, auth.tenantId, { ...input, code }, await loadLookups(trx, auth.tenantId));
      if (b.problems.length) throw Errors.validation('Thẻ tài sản chưa đúng', b.problems);
      // [2026-12-09 kiennt] NT-MH-053 — thẻ đã có phiếu ghi tăng từ TK chờ ghi tăng: nguyên giá, TK ghi tăng, ngày ghi tăng phải khớp phiếu đó (đóng góp)
      const gt = await phieuGhiTangCho(trx, cur.id);
      if (gt) {
        const tk = (x: { kind: string; asset_account: string | null; depreciation_account: string | null }) => (x.kind === 'fixed_asset' ? x.asset_account : x.depreciation_account);
        if (Math.abs(gt.total - Number(b.row.original_cost)) >= 0.005 || tk(cur) !== tk(b.row) || gt.ngay !== (b.row.acquired_date || b.row.start_date))
          throw Errors.conflict(`Thẻ ${code} đã có phiếu ghi tăng từ TK chờ ghi tăng — không sửa nguyên giá, TK ghi tăng, ngày ghi tăng được. Xoá thẻ (huỷ ghi tăng) rồi lập lại`);
      }
      // [2026-12-14 03:00 PM Nguyễn Văn Thủy] CPTT — thẻ chi phí chờ phân bổ theo hợp đồng đã ghi sổ phân bổ: không đổi hợp đồng / kỳ / giá trị /
      // ngày bắt đầu / số kỳ (số đã ghi sẽ lệch lịch) — Bỏ ghi sổ các tháng đó ở ACC31 trước, sửa xong ghi sổ lại (có truy vết)
      if (cur.contract_code) {
        const daGhi = await trx.selectFrom('asset_depreciations').select(sql<number | null>`max(year * 100 + month)`.as('den')).where('asset_id', '=', cur.id).where('amount', 'is not', null).where('amount', '<>', '0').executeTakeFirst();
        const doi = [
          cur.contract_code !== b.row.contract_code || (cur.contract_seq ?? null) !== (b.row.contract_seq ?? null) ? 'hợp đồng / kỳ thanh toán' : '',
          Math.abs(Number(cur.original_cost) - Number(b.row.original_cost)) >= 0.005 ? 'giá trị phân bổ' : '',
          String(cur.start_date ?? '') !== String(b.row.start_date ?? '') ? 'ngày bắt đầu phân bổ' : '',
          Number(cur.useful_life_months) !== Number(b.row.useful_life_months) ? 'số kỳ phân bổ' : '',
        ].filter(Boolean);
        if (daGhi?.den && doi.length) throw Errors.conflict(`Thẻ ${code} đã ghi sổ phân bổ đến tháng ${String(daGhi.den).slice(4, 6)}/${String(daGhi.den).slice(0, 4)} — không đổi ${doi.join(', ')} được. Bỏ ghi sổ các tháng đó ở ACC31 trước, sửa xong ghi sổ lại`);
      }
      // [2026-12-04 09:55 PM Nguyễn Văn Thủy] HD — sửa thẻ: đổi / bỏ mặt hàng (DM10) của thẻ; nguồn chứng từ không đổi (đóng góp)
      const hang = input.sku === undefined ? {} : input.sku ? await nguonThe(trx, auth.tenantId, { ...input, source: null }) : { sku: null, item_id: null };
      await trx.updateTable('assets').set({ ...b.row, ...hang, updated_at: new Date() }).where('id', '=', cur.id).execute();
      await dongBoDonViLoi(trx, auth.tenantId, auth.actor, cur.id); // [2026-12-10 03:59 PM Johnny Chu - Chu Hoàng Anh] ADR-0017 — K3: đổi / bỏ mặt hàng, đổi cách theo dõi ⇒ đơn vị ở lõi theo thẻ
      await saveAllocations(trx, cur.id, b.allocRows);
      await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'asset.update', objectType: 'asset', objectId: code, before: cur, after: input });
      return { code, warnings: b.warnings };
    });
  },

  async remove(auth: AuthContext, code: string) {
    return db.transaction().execute((trx) => assetService.removeIn(trx, auth, code));
  },

  // [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): bản *In chạy trong giao dịch của action (defineAction); bản cũ giữ chữ ký, tự mở giao dịch
  async removeIn(trx: ActionTx, auth: AuthContext, code: string) {
    return sameTx(trx, async (trx) => {
      const cur = await trx.selectFrom('assets').select(['id']).where('tenant_id', '=', auth.tenantId).where('code', '=', code).executeTakeFirst();
      if (!cur) throw Errors.notFound(`tài sản ${code}`);
      const used = await trx.selectFrom('asset_depreciations').select('id').where('asset_id', '=', cur.id).where('amount', '<>', '0').executeTakeFirst();
      if (used) throw Errors.conflict('Tài sản đã có tháng trích khấu hao / phân bổ: không xoá được. Ghi giảm (thanh lý) hoặc tạm ngừng thay cho xoá.');
      // [2026-12-09 kiennt] NT-MH-053 — thẻ lập từ dòng chờ ghi tăng: huỷ (đảo) phiếu Nợ TK nguyên giá / Có 2411, dòng quay lại danh sách chờ ghi tăng (đóng góp)
      const gt = await phieuGhiTangCho(trx, cur.id);
      if (gt) await documentService.cancelIn(trx, auth, gt.docKey, `Xoá thẻ ${code} — huỷ ghi tăng`);
      await trx.deleteFrom('assets').where('id', '=', cur.id).execute();
      await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'asset.delete', objectType: 'asset', objectId: code });
      return { code };
    });
  },

  /**
   * Nhập hàng loạt thẻ tài sản (chuyển sổ, nhập từ Excel). Kiểm tra hết rồi mới ghi: có dòng sai thì không ghi
   * dòng nào và trả danh sách lỗi theo dòng. Mã đã có: cập nhật nếu thẻ chưa trích tháng nào, ngược lại báo lỗi.
   * createBranches: chi nhánh chưa có thì tạo (tên = mã) thay vì báo lỗi.
   */
  async importMany(auth: AuthContext, q: { assets: AssetInput[]; createBranches?: boolean; dryRun?: boolean }) {
    return db.transaction().execute((trx) => assetService.importManyIn(trx, auth, q));
  },

  // [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): bản *In chạy trong giao dịch của action (defineAction); bản cũ giữ chữ ký, tự mở giao dịch
  async importManyIn(trx: ActionTx, auth: AuthContext, q: { assets: AssetInput[]; createBranches?: boolean; dryRun?: boolean }) {
    return sameTx(trx, async (trx) => {
      if (q.createBranches && !q.dryRun) {
        const codes = [...new Set(q.assets.flatMap((a) => [a.branchCode, ...(a.allocations ?? []).map((l) => l.branchCode ?? '')]).filter(Boolean))];
        const have = new Set((await trx.selectFrom('branches').select('code').where('tenant_id', '=', auth.tenantId).execute()).map((b) => b.code));
        const missing = codes.filter((c) => !have.has(c));
        if (missing.length) await trx.insertInto('branches').values(missing.map((c) => ({ tenant_id: auth.tenantId, code: c, name: `Chi nhánh ${c}` }))).execute();
      }
      const lk = await loadLookups(trx, auth.tenantId);
      const existing = new Map((await trx.selectFrom('assets').select(['id', 'code']).where('tenant_id', '=', auth.tenantId).execute()).map((a) => [a.code, a.id]));
      const used = new Set((await sql<{ code: string }>`SELECT DISTINCT a.code FROM assets a JOIN asset_depreciations d ON d.asset_id = a.id AND d.amount <> 0 WHERE a.tenant_id = ${auth.tenantId}`.execute(trx)).rows.map((r) => r.code));
      const errors: { row: number; code: string; problems: string[] }[] = [];
      const warnings: { row: number; code: string; warnings: string[] }[] = [];
      const seen = new Set<string>();
      const built = [];
      for (const [i, input] of q.assets.entries()) {
        const b = await buildAssetRow(trx, auth.tenantId, input, lk);
        // Kiểm tra trước khi tự tạo chi nhánh: chi nhánh chưa có không tính là lỗi.
        if (q.dryRun && q.createBranches) b.problems = b.problems.filter((x) => !/^Chi nhánh( chịu chi phí)? .* không có trong danh mục$/.test(x));
        if (seen.has(b.row.code)) b.problems.push('Trùng mã với dòng khác trong tệp');
        seen.add(b.row.code);
        if (used.has(b.row.code)) b.problems.push('Mã đã có và đã trích khấu hao: sửa trên thẻ, không nhập đè');
        if (b.problems.length) errors.push({ row: i + 1, code: b.row.code, problems: b.problems });
        if (b.warnings.length) warnings.push({ row: i + 1, code: b.row.code, warnings: b.warnings });
        built.push(b);
      }
      if (errors.length || q.dryRun) return { created: 0, updated: 0, errors, warnings, dryRun: Boolean(q.dryRun) };
      let created = 0;
      let updated = 0;
      for (const b of built) {
        const id = existing.get(b.row.code);
        if (id) {
          await trx.updateTable('assets').set({ ...b.row, updated_at: new Date() }).where('id', '=', id).execute();
          await dongBoDonViLoi(trx, auth.tenantId, auth.actor, id); // [2026-12-10 03:59 PM Johnny Chu - Chu Hoàng Anh] ADR-0017 — K3: nhập đè đổi số lượng ⇒ cách theo dõi đổi
          await saveAllocations(trx, id, b.allocRows);
          updated += 1;
        } else {
          const r = await trx.insertInto('assets').values({ tenant_id: auth.tenantId, ...b.row }).returning('id').executeTakeFirstOrThrow();
          await saveAllocations(trx, r.id, b.allocRows);
          await dongBoDonViLoi(trx, auth.tenantId, auth.actor, r.id); // [2026-12-10 04:18 PM Johnny Chu - Chu Hoàng Anh] ADR-0017 — K3: thẻ unit nhập mới vào lõi
          created += 1;
        }
      }
      await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'asset.import', objectType: 'asset', objectId: `${q.assets.length}`, after: { created, updated } });
      return { created, updated, errors, warnings };
    });
  },

  /* ---------------- Sự kiện: đánh giá lại, điều chuyển, kiểm kê ---------------- */
  async listEvents(auth: AuthContext, q: { kind?: string; assetCode?: string; from?: string; to?: string }) {
    const rows = await sql<{ id: string; kind: string; event_date: string; doc_no: string; payload: Record<string, unknown>; note: string; created_by: string; code: string; name: string; asset_kind: string; branch_code: string }>`
      SELECT e.id, e.kind, e.event_date::text, e.doc_no, e.payload, e.note, e.created_by, a.code, a.name, a.kind AS asset_kind, b.code AS branch_code
        FROM asset_events e JOIN assets a ON a.id = e.asset_id JOIN branches b ON b.id = a.branch_id
       WHERE e.tenant_id = ${auth.tenantId}
         ${q.kind ? sql`AND e.kind = ${q.kind}` : sql``}
         ${q.assetCode ? sql`AND a.code = ${q.assetCode}` : sql``}
         ${q.from ? sql`AND e.event_date >= ${q.from}::date` : sql``}
         ${q.to ? sql`AND e.event_date <= ${q.to}::date` : sql``}
       ORDER BY e.event_date DESC, e.id DESC`.execute(db);
    return rows.rows.map((r) => ({
      id: r.id, kind: r.kind, kindLabel: EVENT_LABEL[r.kind] ?? r.kind, date: r.event_date, docNo: r.doc_no, note: r.note, createdBy: r.created_by,
      assetCode: r.code, assetName: r.name, assetKind: r.asset_kind, branchCode: r.branch_code, ...r.payload,
      resultLabel: r.kind === 'audit' ? AUDIT_RESULT[String(r.payload.result)] ?? '' : undefined,
    }));
  },

  async addEvent(auth: AuthContext, code: string, input: EventInput) {
    return db.transaction().execute((trx) => assetService.addEventIn(trx, auth, code, input));
  },

  // [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): bản *In chạy trong giao dịch của action (defineAction); bản cũ giữ chữ ký, tự mở giao dịch
  async addEventIn(trx: ActionTx, auth: AuthContext, code: string, input: EventInput) {
    return sameTx(trx, async (trx) => {
      const a = await trx.selectFrom('assets').selectAll().where('tenant_id', '=', auth.tenantId).where('code', '=', code).executeTakeFirst();
      if (!a) throw Errors.notFound(`tài sản ${code}`);
      if (input.date < String(a.start_date) && input.kind !== 'audit') throw Errors.validation('Ngày sự kiện trước ngày bắt đầu sử dụng tài sản');
      if (a.status === 'disposed' && a.disposed_date && input.date >= String(a.disposed_date)) throw Errors.validation('Tài sản đã ghi giảm trước ngày này');
      let payload: Record<string, unknown> = {};
      if (input.kind === 'revaluation') {
        if (!input.costDelta && !input.accumulatedDelta && !input.depreciableDelta && !input.remainingMonths && !input.monthlyAmount) throw Errors.validation('Đánh giá lại phải có ít nhất một thay đổi');
        payload = { costDelta: input.costDelta ?? 0, depreciableDelta: input.depreciableDelta ?? input.costDelta ?? 0, accumulatedDelta: input.accumulatedDelta ?? 0, remainingMonths: input.remainingMonths ?? null, monthlyAmount: input.monthlyAmount ?? null };
      } else if (input.kind === 'transfer') {
        const to = input.toBranchCode ? await trx.selectFrom('branches').select(['id', 'code']).where('tenant_id', '=', auth.tenantId).where('code', '=', input.toBranchCode).executeTakeFirst() : null;
        if (!to) throw Errors.validation(`Chi nhánh nhận ${input.toBranchCode ?? ''} không có trong danh mục`);
        if (to.id === a.branch_id) throw Errors.validation('Chi nhánh nhận trùng chi nhánh đang dùng');
        const later = await trx.selectFrom('asset_events').select('id').where('asset_id', '=', a.id).where('kind', '=', 'transfer').where('event_date', '>', input.date).executeTakeFirst();
        if (later) throw Errors.validation('Đã có lần điều chuyển sau ngày này');
        const from = await trx.selectFrom('branches').select('code').where('id', '=', a.branch_id).executeTakeFirstOrThrow();
        payload = { fromBranchId: a.branch_id, fromBranchCode: from.code, toBranchId: to.id, toBranchCode: to.code };
        await trx.updateTable('assets').set({ branch_id: to.id, updated_at: new Date() }).where('id', '=', a.id).execute();
      } else if (input.kind === 'issue' || input.kind === 'recall') {
        // [2026-12-04 10:00 PM Nguyễn Văn Thủy] HD — cấp phát / thu hồi: đổi người giữ, không bút toán; theo thứ tự ngày (đóng góp)
        const later = await trx.selectFrom('asset_events').select('id').where('asset_id', '=', a.id).where('kind', 'in', ['issue', 'recall']).where('event_date', '>', input.date).executeTakeFirst();
        if (later) throw Errors.validation('Đã có lần cấp phát / thu hồi sau ngày này');
        const truoc = { employeeCode: a.holder_employee_code, departmentCode: a.holder_department_code, location: a.holder_location };
        if (input.kind === 'issue') {
          if (!input.employeeCode && !input.departmentCode) throw Errors.validation('Cấp phát: chọn người giữ hoặc bộ phận giữ', { findings: [{ code: 'VALIDATION_ERROR', field: 'employeeCode', title: 'Chọn người giữ hoặc bộ phận' }] });
          if (input.employeeCode) { const nv = await trx.selectFrom('dimensions').select('code').where('tenant_id', '=', auth.tenantId).where('kind', '=', 'employee').where('code', '=', input.employeeCode).executeTakeFirst(); if (!nv) throw Errors.validation(`Nhân viên ${input.employeeCode} không có trong danh mục`); }
          const sau = { employeeCode: input.employeeCode || null, departmentCode: input.departmentCode || null, location: input.location || null };
          payload = { from: truoc, to: sau };
          await trx.updateTable('assets').set({ holder_employee_code: sau.employeeCode, holder_department_code: sau.departmentCode, holder_location: sau.location, updated_at: new Date() }).where('id', '=', a.id).execute();
        } else {
          if (!a.holder_employee_code && !a.holder_department_code) throw Errors.validation('Thẻ chưa cấp phát cho ai — không có gì để thu hồi');
          payload = { from: truoc, condition: input.condition ?? 'good' };
          await trx.updateTable('assets').set({ holder_employee_code: null, holder_department_code: null, holder_location: null, updated_at: new Date() }).where('id', '=', a.id).execute();
        }
      } else {
        if (!input.result || !AUDIT_RESULT[input.result]) throw Errors.validation('Kiểm kê phải có kết quả');
        payload = { result: input.result, actualQuantity: input.actualQuantity ?? null, bookQuantity: toNumber(a.quantity) };
      }
      const r = await trx.insertInto('asset_events').values({ tenant_id: auth.tenantId, asset_id: a.id, kind: input.kind, event_date: input.date, doc_no: input.docNo ?? '', payload: JSON.stringify(payload), note: input.note ?? '', created_by: auth.actor }).returning('id').executeTakeFirstOrThrow();
      await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: `asset.${input.kind}`, objectType: 'asset', objectId: code, after: { ...input, payload } });
      return { id: r.id };
    });
  },

  async removeEvent(auth: AuthContext, id: string) {
    return db.transaction().execute((trx) => assetService.removeEventIn(trx, auth, id));
  },

  // [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): bản *In chạy trong giao dịch của action (defineAction); bản cũ giữ chữ ký, tự mở giao dịch
  async removeEventIn(trx: ActionTx, auth: AuthContext, id: string) {
    return sameTx(trx, async (trx) => {
      const e = await trx.selectFrom('asset_events').selectAll().where('tenant_id', '=', auth.tenantId).where('id', '=', id).executeTakeFirst();
      if (!e) throw Errors.notFound('sự kiện tài sản');
      if (e.kind === 'transfer') {
        const later = await trx.selectFrom('asset_events').select('id').where('asset_id', '=', e.asset_id).where('kind', '=', 'transfer').where('event_date', '>=', String(e.event_date)).where('id', '<>', e.id).executeTakeFirst();
        if (later) throw Errors.validation('Chỉ xoá được lần điều chuyển gần nhất');
        for (const p of (e.payload.postings ?? []) as { docKey: string; docNo: string }[]) {
          const d = await trx.selectFrom('accounting_events').select('status').where('tenant_id', '=', auth.tenantId).where('doc_key', '=', p.docKey).executeTakeFirst();
          if (d?.status === 'posted') throw Errors.conflict(`Lần điều chuyển đã hạch toán ở phiếu ${p.docNo}: huỷ phiếu trước rồi mới xoá`);
        }
        await trx.updateTable('assets').set({ branch_id: String(e.payload.fromBranchId), updated_at: new Date() }).where('id', '=', e.asset_id).execute();
      }
      if (e.kind === 'issue' || e.kind === 'recall') {
        const later = await trx.selectFrom('asset_events').select('id').where('asset_id', '=', e.asset_id).where('kind', 'in', ['issue', 'recall']).where('event_date', '>=', String(e.event_date)).where('id', '<>', e.id).executeTakeFirst();
        if (later) throw Errors.validation('Chỉ xoá được lần cấp phát / thu hồi gần nhất');
        const f = (e.payload.from ?? {}) as { employeeCode?: string | null; departmentCode?: string | null; location?: string | null };
        await trx.updateTable('assets').set({ holder_employee_code: f.employeeCode ?? null, holder_department_code: f.departmentCode ?? null, holder_location: f.location ?? null, updated_at: new Date() }).where('id', '=', e.asset_id).execute();
      }
      await trx.deleteFrom('asset_events').where('id', '=', e.id).execute();
      await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'asset.event.delete', objectType: 'asset_event', objectId: id, before: e });
      return { id };
    });
  },

  /** Sửa tay số trích một tháng (amount null = bỏ số sửa tay, dùng lại số máy tính). Tính lại tháng để áp dụng. */
  async setOverride(auth: AuthContext, code: string, q: { period: string; amount: number | null; reason?: string }) {
    return db.transaction().execute((trx) => assetService.setOverrideIn(trx, auth, code, q));
  },

  // [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): bản *In chạy trong giao dịch của action (defineAction); bản cũ giữ chữ ký, tự mở giao dịch
  async setOverrideIn(trx: ActionTx, auth: AuthContext, code: string, q: { period: string; amount: number | null; reason?: string }) {
    const p = parsePeriod(q.period);
    return sameTx(trx, async (trx) => {
      const a = await trx.selectFrom('assets').select('id').where('tenant_id', '=', auth.tenantId).where('code', '=', code).executeTakeFirst();
      if (!a) throw Errors.notFound(`tài sản ${code}`);
      // [2026-12-06 10:00 PM Nguyễn Văn Thủy] VD — số sửa tay là cột của asset_depreciations (0212, bỏ bảng asset_depreciation_overrides);
      // tháng chưa tính có dòng amount NULL chỉ giữ số sửa tay (đóng góp)
      if (q.amount !== null) {
        if (!q.reason?.trim()) throw Errors.validation('Sửa tay số trích phải ghi lý do');
        const ov = { override_amount: q.amount, override_reason: q.reason.trim(), override_by: auth.actor, override_at: new Date() };
        await trx.insertInto('asset_depreciations').values({ tenant_id: auth.tenantId, asset_id: a.id, year: p.year, month: p.month, amount: null, ...ov })
          .onConflict((oc) => oc.columns(['asset_id', 'year', 'month']).doUpdateSet(ov)).execute();
      } else {
        await trx.updateTable('asset_depreciations').set({ override_amount: null, override_reason: '', override_by: '', override_at: null })
          .where('asset_id', '=', a.id).where('year', '=', p.year).where('month', '=', p.month).execute();
        await trx.deleteFrom('asset_depreciations').where('asset_id', '=', a.id).where('year', '=', p.year).where('month', '=', p.month).where('amount', 'is', null).execute();
      }
      await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'asset.override', objectType: 'asset', objectId: code, after: q });
      return { code, period: q.period, amount: q.amount };
    });
  },

  /* ---------------- Tính khấu hao, phân bổ ---------------- */
  async run(auth: AuthContext, q: { period: string; catchUp?: boolean }) {
    return db.transaction().execute((trx) => assetService.runIn(trx, auth, q));
  },

  // [2026-11-03 04:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 3 (SC-ACT-1): bản *In chạy trong giao dịch của action (defineAction); bản cũ giữ chữ ký, tự mở giao dịch
  async runIn(trx: ActionTx, auth: AuthContext, q: { period: string; catchUp?: boolean }) {
    const p = parsePeriod(q.period);
    const result = await sameTx(trx, (trx) => runPeriod(trx, auth, p, Boolean(q.catchUp)));
    return { period: periodLabel(p), ...result };
  },

  // [2026-12-14 05:00 PM Nguyễn Văn Thủy] CPTT — Bỏ ghi sổ một tháng (như chứng từ mua): đảo bút toán, chứng từ KH tháng sang Huỷ (sổ chứng từ asset.depreciation
  //   theo trạng thái sự kiện), xoá số trích của tháng (giữ số sửa tay). Tháng sau đã ghi sổ thì chặn — bỏ ghi từ tháng sau về trước (đóng góp)
  async unpostIn(trx: ActionTx, auth: AuthContext, q: { period: string }) {
    const p = parsePeriod(q.period);
    return sameTx(trx, async (trx) => {
      await chanKySau(trx, auth.tenantId, p, 'bỏ ghi sổ');
      const accounts = await accountRepository.mapByCode(trx, auth.tenantId);
      const evs = await trx.selectFrom('accounting_events').select(['doc_key', 'doc_no']).where('tenant_id', '=', auth.tenantId).where('doc_type', '=', 'depreciation')
        .where('doc_key', 'like', `depreciation:%:${periodLabel(p)}`).where('status', '<>', 'cancelled').execute();
      if (!evs.length) throw Errors.validation(`Tháng ${String(p.month).padStart(2, '0')}/${p.year} chưa ghi sổ khấu hao, phân bổ`);
      for (const e of evs) {
        const ex = await eventStore.lock(trx, auth.tenantId, e.doc_key);
        if (!ex) continue;
        const reversed = await eventStore.reverseActive(trx, auth, ex.id, accounts, 'Bỏ ghi sổ khấu hao, phân bổ');
        await eventStore.cancel(trx, auth, ex, { message: 'Bỏ ghi sổ khấu hao, phân bổ', reversed });
      }
      await trx.updateTable('asset_depreciations').set({ amount: null, covers_from: null, event_id: null })
        .where('tenant_id', '=', auth.tenantId).where('year', '=', p.year).where('month', '=', p.month).where('override_amount', 'is not', null).execute();
      await trx.deleteFrom('asset_depreciations').where('tenant_id', '=', auth.tenantId).where('year', '=', p.year).where('month', '=', p.month).where('override_amount', 'is', null).execute();
      await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'asset_depreciation.unpost', objectType: 'asset_depreciation', objectId: periodLabel(p), after: { docNos: evs.map((e) => e.doc_no) } });
      return { period: periodLabel(p), docNos: evs.map((e) => e.doc_no) };
    });
  },

  /** Sổ tài sản / bảng tính khấu hao, phân bổ trong khoảng ngày (theo tháng). */
  async register(auth: AuthContext, q: { from: string; to: string; kind?: AssetKind; branchCodes?: string[] }) {
    const fromIdx = q.from.slice(0, 7);
    const toIdx = q.to.slice(0, 7);
    const res = await sql<{
      id: string; branch_id: string; code: string; name: string; kind: string; category_name: string | null; branch_code: string; unit: string; quantity: string; start_date: string; useful_life_months: number;
      original_cost: string; opening_accumulated: string; asset_account: string | null; depreciation_account: string; expense_account: string; status: string; disposed_date: string | null; acquired_date: string | null; opening_as_of: string | null;
      before: string; within: string; overrides: string; cost_adj_before: string; cost_adj_within: string; acc_adj_before: string; acc_adj_within: string;
    }>`
      SELECT a.id, a.branch_id, a.code, a.name, a.kind, c.name AS category_name, b.code AS branch_code, a.unit, a.quantity, a.start_date::text, a.useful_life_months,
             a.original_cost, a.opening_accumulated, a.asset_account, a.depreciation_account, a.expense_account, a.status, a.disposed_date::text, a.allocation_method, a.acquired_date::text, a.opening_as_of::text,
             COALESCE((SELECT SUM(d.amount) FROM asset_depreciations d WHERE d.asset_id = a.id AND to_char(make_date(d.year, d.month, 1), 'YYYY-MM') < ${fromIdx}), 0) AS before,
             COALESCE((SELECT SUM(d.amount) FROM asset_depreciations d WHERE d.asset_id = a.id AND to_char(make_date(d.year, d.month, 1), 'YYYY-MM') BETWEEN ${fromIdx} AND ${toIdx}), 0) AS within,
             (SELECT COUNT(*) FROM asset_depreciations o WHERE o.asset_id = a.id AND o.override_amount IS NOT NULL AND to_char(make_date(o.year, o.month, 1), 'YYYY-MM') BETWEEN ${fromIdx} AND ${toIdx}) AS overrides,
             COALESCE((SELECT SUM((e.payload->>'costDelta')::numeric) FROM asset_events e WHERE e.asset_id = a.id AND e.kind = 'revaluation' AND e.event_date < ${q.from}::date), 0) AS cost_adj_before,
             COALESCE((SELECT SUM((e.payload->>'costDelta')::numeric) FROM asset_events e WHERE e.asset_id = a.id AND e.kind = 'revaluation' AND e.event_date BETWEEN ${q.from}::date AND ${q.to}::date), 0) AS cost_adj_within,
             COALESCE((SELECT SUM((e.payload->>'accumulatedDelta')::numeric) FROM asset_events e WHERE e.asset_id = a.id AND e.kind = 'revaluation' AND e.event_date < ${q.from}::date), 0) AS acc_adj_before,
             COALESCE((SELECT SUM((e.payload->>'accumulatedDelta')::numeric) FROM asset_events e WHERE e.asset_id = a.id AND e.kind = 'revaluation' AND e.event_date BETWEEN ${q.from}::date AND ${q.to}::date), 0) AS acc_adj_within
        FROM assets a
        JOIN branches b ON b.id = a.branch_id
        LEFT JOIN asset_categories c ON c.id = a.category_id
       WHERE a.tenant_id = ${auth.tenantId}
         AND a.start_date <= ${q.to}::date
         ${q.kind ? sql`AND a.kind = ${q.kind}` : sql``}
       ORDER BY a.kind, a.code`.execute(db);
    // [2026-12-17 08:30 PM kiennt] NT-KT-002 — Sổ tài sản theo sổ cái (người dùng chốt 17/12) (đóng góp):
    //   cột Chi nhánh = nơi đang dùng tại ngày cuối kỳ (theo điều chuyển; CCDC / chi phí trả trước đổi nơi từ ngày 1 tháng sau);
    //   lọc chi nhánh: "Trích trong kỳ" = đúng phần đã ghi sổ cho chi nhánh đó (cùng quy tắc chia của ACC31, kể cả dòng phân bổ chỉ định chi nhánh);
    //   thẻ điều chuyển trong kỳ hiện ở cả hai nơi, mỗi nơi phần của mình; nguyên giá / luỹ kế chỉ hiện ở nơi đang dùng tại cuối kỳ.
    const ids = res.rows.map((r) => r.id);
    const [evRows, ruleRows, depRows, branchRows] = await Promise.all([
      ids.length ? db.selectFrom('asset_events').select(['asset_id', 'kind', 'event_date', 'payload']).where('asset_id', 'in', ids).where('kind', '=', 'transfer').orderBy('event_date').orderBy('id').execute() : Promise.resolve([]),
      ids.length && q.branchCodes?.length ? db.selectFrom('asset_allocations').select(['asset_id', 'percent', 'branch_id']).where('asset_id', 'in', ids).orderBy('line_no').execute() : Promise.resolve([]),
      ids.length && q.branchCodes?.length ? db.selectFrom('asset_depreciations').select(['asset_id', 'year', 'month', 'amount']).where('asset_id', 'in', ids).where('amount', 'is not', null).execute() : Promise.resolve([]),
      db.selectFrom('branches').select(['id', 'code']).where('tenant_id', '=', auth.tenantId).execute(),
    ]);
    const maCn = new Map(branchRows.map((b) => [String(b.id), b.code]));
    const loc = q.branchCodes?.length ? new Set(q.branchCodes) : null;
    const t = { originalCost: 0, opening: 0, charge: 0, adjust: 0, closing: 0, remaining: 0 };
    const rows = res.rows
      .filter((r) => !(r.disposed_date && r.disposed_date < q.from && toNumber(r.within) === 0))
      .flatMap((r) => {
        const segments = doanChiNhanh(r.kind, String(r.branch_id), evRows.filter((e) => e.asset_id === r.id));
        const noiCuoiKy = maCn.get([...segments].reverse().find((s) => s.from <= q.to)?.branchId ?? String(r.branch_id)) ?? r.branch_code;
        let charge = cents(r.within);
        let oNoiDung = true;
        let chiaNote = '';
        if (loc) {
          oNoiDung = loc.has(noiCuoiKy);
          const rules = ruleRows.filter((l) => l.asset_id === r.id);
          let phan = 0;
          const noiKhac = new Map<string, number>();
          for (const d of depRows) {
            if (d.asset_id !== r.id) continue;
            const ky = `${d.year}-${String(d.month).padStart(2, '0')}`;
            if (ky < fromIdx || ky > toIdx) continue;
            for (const [cn, c] of chiaChiNhanhThang(cents(d.amount), { year: d.year, month: d.month } as Period, r, segments, rules)) {
              const ma = maCn.get(cn) ?? '';
              if (loc.has(ma)) phan += c; else noiKhac.set(ma, (noiKhac.get(ma) ?? 0) + c);
            }
          }
          if (!oNoiDung && phan === 0) return [];
          if (phan !== charge) chiaNote = `Phần của chi nhánh đang lọc; phần còn lại ghi sổ ở ${[...noiKhac].filter(([, c]) => c).map(([m]) => m).join(', ') || 'nơi khác'}`;
          charge = phan;
        }
        const cost = oNoiDung ? cents(r.original_cost) + cents(r.cost_adj_before) + cents(r.cost_adj_within) : 0;
        const opening = oNoiDung ? cents(r.opening_accumulated) + cents(r.before) + cents(r.acc_adj_before) : 0;
        const adjust = oNoiDung ? cents(r.acc_adj_within) : 0;
        // Luỹ kế cuối kỳ của thẻ = đầu kỳ + toàn bộ số trích trong kỳ (mọi nơi) + điều chỉnh — không theo phần đang lọc.
        const closing = oNoiDung ? opening + cents(r.within) + adjust : 0;
        t.originalCost += cost; t.opening += opening; t.charge += charge; t.adjust += adjust; t.closing += closing; t.remaining += cost - closing;
        return [{
          code: r.code, name: r.name, kind: r.kind, kindLabel: KIND_LABEL[r.kind as AssetKind], categoryName: r.category_name ?? '', branchCode: noiCuoiKy,
          unit: r.unit, quantity: oNoiDung ? toNumber(r.quantity) : 0, acquiredDate: r.acquired_date, startDate: r.start_date, usefulLifeMonths: r.useful_life_months,
          assetAccount: r.asset_account ?? '', depreciationAccount: r.depreciation_account, expenseAccount: r.expense_account,
          status: r.status, disposedDate: r.disposed_date, overridden: Number(r.overrides) > 0,
          increased: r.start_date >= q.from,
          // [2026-11-26 07:00 PM Nguyễn Văn Thủy] TSCD — #64 tab Test: không trích trong kỳ vì KH luỹ kế đã gồm tới ngày trong / sau kỳ → nói lý do ngay trên dòng (đóng góp)
          chargeNote: !oNoiDung ? `Đã điều chuyển sang ${noiCuoiKy}; chỉ hiện phần trích của chi nhánh đang lọc`
            : chiaNote || (charge === 0 && r.opening_as_of && r.opening_as_of >= q.from && toNumber(r.opening_accumulated) > 0
            ? `Luỹ kế đã tính tới ${r.opening_as_of.split('-').reverse().join('/')} — trích từ tháng sau` : ''),
          decreased: Boolean(r.disposed_date && r.disposed_date >= q.from && r.disposed_date <= q.to),
          originalCost: fromCents(cost), costAdjust: fromCents(oNoiDung ? cents(r.cost_adj_within) : 0), opening: fromCents(opening), charge: fromCents(charge), adjust: fromCents(adjust), closing: fromCents(closing), remaining: fromCents(cost - closing),
        }];
      });
    return { rows, totals: { originalCost: fromCents(t.originalCost), opening: fromCents(t.opening), charge: fromCents(t.charge), adjust: fromCents(t.adjust), closing: fromCents(t.closing), remaining: fromCents(t.remaining) } };
  },

  /**
   * Phần chờ phân bổ còn lại của các thẻ công cụ / chi phí chờ phân bổ tại hết ngày `asOf`,
   * tách phần sẽ phân bổ trong 12 tháng tới (ngắn hạn) và phần sau đó (dài hạn), theo tài khoản 242x.
   */
  async prepaidSplit(trx: Db, tenantId: string, asOf: string) {
    const res = await sql<CalcRow & { depreciation_account: string; posted: string }>`
      SELECT a.depreciation_account, a.start_date::text, a.original_cost, a.depreciable_amount, a.useful_life_months, a.monthly_amount, a.opening_accumulated,
             a.opening_as_of::text, a.opening_remaining_months, a.status, a.disposed_date::text, a.allocation_method,
             COALESCE(SUM(d.amount) FILTER (WHERE make_date(d.year, d.month, 1) <= ${asOf}::date), 0) AS posted
        FROM assets a
        LEFT JOIN asset_depreciations d ON d.asset_id = a.id
       WHERE a.tenant_id = ${tenantId} AND a.kind <> 'fixed_asset' AND a.start_date <= ${asOf}::date
       GROUP BY a.id`.execute(trx);
    const p: Period = periodOf(asOf);
    const byAccount = new Map<string, { short: number; long: number }>();
    for (const r of res.rows) {
      const calc = calcOf(r);
      const posted = cents(r.posted);
      const remaining = (calc.depreciableAmount ?? calc.originalCost) - calc.openingAccumulated - posted;
      if (remaining <= 0 || (calc.disposedDate && calc.disposedDate <= asOf)) continue;
      const next12 = scheduleAfter(calc, p, posted, 12).reduce((s, x) => s + x, 0);
      const cur = byAccount.get(r.depreciation_account) ?? { short: 0, long: 0 };
      cur.short += Math.min(next12, remaining);
      cur.long += Math.max(remaining - next12, 0);
      byAccount.set(r.depreciation_account, cur);
    }
    return byAccount;
  },
};

/* ------------------------------------------------------------------ tính một tháng cho một bộ sổ */

/**
 * [2026-12-17 08:30 PM kiennt] NT-KT-002 — đoạn chi nhánh của thẻ theo các lần điều chuyển (tách từ runPeriod để Sổ tài sản ACC85 chia đúng như sổ cái) (đóng góp):
 *   TSCĐ đổi nơi từ ngày điều chuyển; CCDC / chi phí trả trước đổi nơi từ ngày 1 tháng sau (BR-08c.1). Không điều chuyển: một đoạn = chi nhánh trên thẻ.
 */
type SuKienChuyen = { kind: string; event_date: unknown; payload: unknown };
function doanChiNhanh(kind: string, branchId: string, evs: SuKienChuyen[]): { from: string; branchId: string }[] {
  const transfers = evs.filter((e) => e.kind === 'transfer');
  const pl = (e: SuKienChuyen) => (e.payload ?? {}) as { fromBranchId?: unknown; toBranchId?: unknown };
  const mocChuyen = (d: string) => (kind === 'fixed_asset' ? d : firstDayOf(fromIndex(monthIndex(periodOf(d)) + 1)));
  return transfers.length
    ? [{ from: '0001-01-01', branchId: String(pl(transfers[0]!).fromBranchId) }, ...transfers.map((t) => ({ from: mocChuyen(String(t.event_date).slice(0, 10)), branchId: String(pl(t).toBranchId) }))]
    : [{ from: '0001-01-01', branchId }];
}

/**
 * [2026-12-17 08:30 PM kiennt] NT-KT-002 — số trích một tháng của một thẻ chia cho chi nhánh chịu chi phí, cùng quy tắc runPeriod ghi sổ (đóng góp):
 *   chia theo đoạn chi nhánh (splitByDays) rồi theo dòng phân bổ (splitByPercent; dòng có chi nhánh thì chi nhánh dòng thay chi nhánh đoạn).
 */
function chiaChiNhanhThang(value: number, p: Period, a: { start_date: string; disposed_date: string | null }, segments: { from: string; branchId: string }[], rules: { percent: unknown; branch_id: string | null }[]): Map<string, number> {
  const out = new Map<string, number>();
  if (!value) return out;
  const pStart = firstDayOf(p);
  const usedFrom = a.start_date > pStart ? a.start_date : pStart;
  const usedTo = a.disposed_date && a.disposed_date <= lastDayOf(p) ? addDays(a.disposed_date, -1) : lastDayOf(p);
  for (const [segBranch, segCents] of splitByDays(value, p, usedFrom, usedTo, segments)) {
    if (!segCents) continue;
    const lineRules = rules.length ? rules.map((l) => ({ percent: toNumber(l.percent as string), branchId: l.branch_id ?? segBranch })) : [{ percent: 100, branchId: segBranch }];
    splitByPercent(segCents, lineRules.map((l) => l.percent)).forEach((c, i) => { if (c) out.set(lineRules[i]!.branchId, (out.get(lineRules[i]!.branchId) ?? 0) + c); });
  }
  return out;
}

interface PostLine { branchId: string; expense: string; credit: string; costItem: string | null; department: string | null; contract: string | null; cents: number; kind: string; catchUp?: boolean }

// [2026-12-14 03:00 PM Nguyễn Văn Thủy] CPTT — xemTruoc: tính đúng như khi ghi sổ (cùng công thức, cùng số dồn) nhưng dừng trước bước xoá / ghi —
//   ACC31 "Xem trước" và ACC23 "Dự kiến trong kỳ" dùng chung số này (tài liệu Chi phí chờ phân bổ theo hợp đồng, mục 03) (đóng góp)
export async function runPeriod(trx: Db, auth: AuthContext, p: Period, catchUp = false, xemTruoc = false) {
  const idx = monthIndex(p);
  const assets = await sql<CalcRow & {
    id: string; code: string; name: string; kind: string; branch_id: string; depreciation_account: string; expense_account: string;
    cost_item_code: string | null; department_code: string | null; contract_code: string | null; contract_seq: number | null;
    source_event_id: string | null; source_doc_no: string | null;
  }>`
    SELECT a.id, a.code, a.name, a.kind, a.branch_id, a.start_date::text, a.original_cost, a.depreciable_amount, a.useful_life_months, a.monthly_amount,
           a.opening_accumulated, a.opening_as_of::text, a.opening_remaining_months, a.status, a.disposed_date::text, a.allocation_method, a.depreciation_account, a.expense_account,
           a.cost_item_code, a.department_code, a.contract_code, a.contract_seq, a.source_event_id, a.source_doc_no
      FROM assets a
     WHERE a.tenant_id = ${auth.tenantId} AND a.start_date <= ${lastDayOf(p)}::date
     ORDER BY a.code`.execute(trx);
  const ids = assets.rows.map((a) => a.id);
  const [posted, events, allocations, overrides, branchRows] = ids.length
    ? await Promise.all([
        trx.selectFrom('asset_depreciations').select(['asset_id', 'year', 'month', 'amount', 'covers_from']).where('asset_id', 'in', ids).where('amount', 'is not', null).execute(),
        trx.selectFrom('asset_events').select(['asset_id', 'kind', 'event_date', 'payload']).where('asset_id', 'in', ids).where('kind', 'in', ['revaluation', 'transfer']).orderBy('event_date').orderBy('id').execute(),
        trx.selectFrom('asset_allocations').selectAll().where('asset_id', 'in', ids).orderBy('line_no').execute(),
        trx.selectFrom('asset_depreciations').select(['asset_id', 'override_amount as amount']).where('year', '=', p.year).where('month', '=', p.month).where('asset_id', 'in', ids).where('override_amount', 'is not', null).execute(),
        trx.selectFrom('branches').select(['id', 'code']).where('tenant_id', '=', auth.tenantId).execute(),
      ])
    : [[], [], [], [], await trx.selectFrom('branches').select(['id', 'code']).where('tenant_id', '=', auth.tenantId).execute()];
  const branchCode = new Map(branchRows.map((b) => [b.id, b.code]));
  const postedBy = new Map<string, Map<number, number>>();
  for (const r of posted) {
    const m = postedBy.get(r.asset_id) ?? new Map<number, number>();
    m.set(r.year * 12 + r.month - 1, cents(r.amount));
    postedBy.set(r.asset_id, m);
  }
  const overrideBy = new Map(overrides.map((o) => [o.asset_id, cents(o.amount)]));
  // Tháng đã được dòng "trích bổ sung" của một tháng sau bao gồm (trừ tháng đang tính: sẽ tính lại).
  const coveredBy = new Map<string, Set<number>>();
  for (const r of posted) {
    const at = r.year * 12 + r.month - 1;
    if (r.covers_from === null || at === idx) continue;
    const s = coveredBy.get(r.asset_id) ?? new Set<number>();
    for (let i = r.covers_from; i < at; i++) s.add(i);
    coveredBy.set(r.asset_id, s);
  }

  // [2026-12-15 09:00 AM Nguyễn Văn Thủy] CPTT — tình huống 05: thẻ chi phí chờ phân bổ theo hợp đồng mà chứng từ nguồn (Nợ 242) đã huỷ / không còn hiệu lực
  //   → tháng chưa ghi của thẻ đó không ghi sổ, báo đỏ để xử lý (lập lại chứng từ nguồn hoặc ghi giảm thẻ) trước khi chạy tiếp; tháng đã ghi giữ nguyên số (đóng góp)
  const canNguon = assets.rows.filter((a) => a.contract_code && a.source_event_id);
  const conHieuLuc = new Set(canNguon.length
    ? (await sql<{ event_id: string }>`SELECT DISTINCT e.event_id::text AS event_id FROM bizcity_read.ledger_entries e
         WHERE e.tenant_id = ${auth.tenantId}::bigint AND e.status = 'posted' AND NOT e.is_reversal
           AND e.event_id::text IN (${sql.join(canNguon.map((a) => String(a.source_event_id)))})`.execute(trx)).rows.map((r) => r.event_id)
    : []);
  const nguonHuy: { assetCode: string; docNo: string | null }[] = [];
  const missing: { assetCode: string; firstMissing: string; months: number }[] = [];
  const items: { a: (typeof assets.rows)[number]; cents: number; overridden: boolean; catchUp: number; coversFrom: number | null; nhanh: Map<string, number> }[] = [];
  const lines: PostLine[] = [];
  for (const a of assets.rows) {
    const months = postedBy.get(a.id) ?? new Map<number, number>();
    if (a.contract_code && a.source_event_id && !conHieuLuc.has(String(a.source_event_id)) && !months.has(idx)) { nguonHuy.push({ assetCode: a.code, docNo: a.source_doc_no }); continue; }
    const sumBefore = (i: number) => [...months.entries()].filter(([k]) => k < i).reduce((s, [, v]) => s + v, 0);
    const evs = events.filter((e) => e.asset_id === a.id);
    const calc = calcOf(a, buildRevaluations(a, evs, sumBefore));
    const taxMonthly: number | null = null;
    // Tháng thiếu: chưa có dòng trích, chưa được dồn ở tháng sau, và theo công thức lẽ ra có số trích.
    const covered = coveredBy.get(a.id) ?? new Set<number>();
    const gaps: number[] = [];
    let pending = 0;
    for (let i = monthIndex(firstChargePeriod(calc)); i < idx; i++) {
      if (months.has(i) || covered.has(i)) continue;
      const c = chargeFor(calc, fromIndex(i), sumBefore(i) + pending, taxMonthly);
      if (c > 0) { gaps.push(i); pending += c; }
    }
    const caught = catchUp ? pending : 0;
    if (!catchUp && gaps.length) missing.push({ assetCode: a.code, firstMissing: periodLabel(fromIndex(gaps[0]!)), months: gaps.length });
    const computed = chargeFor(calc, p, sumBefore(idx) + caught, taxMonthly) + caught;
    const ov = overrideBy.get(a.id);
    const value = ov ?? computed;
    items.push({ a, cents: value, overridden: ov !== undefined, catchUp: ov !== undefined ? 0 : caught, coversFrom: ov === undefined && caught > 0 ? gaps[0]! : null, nhanh: new Map<string, number>() });
    if (value <= 0) continue;

    // Điều chuyển trong tháng: TSCĐ chia theo số ngày dùng ở mỗi chi nhánh. CCDC / chi phí trả trước (TK 242): tháng điều chuyển vẫn phân bổ cho nơi cũ,
    // từ tháng sau mới phân bổ cho nơi nhận (BR-08c.1 tài liệu kế toán) — mốc điều chuyển dời về ngày 1 tháng sau.
    // [2026-12-09 09:00 AM Nguyễn Văn Thủy] TS — điều chuyển CCDC theo kỳ (đóng góp)
    const segments = doanChiNhanh(a.kind, a.branch_id, evs);
    const pStart = firstDayOf(p);
    const usedFrom = a.start_date > pStart ? a.start_date : pStart;
    const usedTo = a.disposed_date && a.disposed_date <= lastDayOf(p) ? addDays(a.disposed_date, -1) : lastDayOf(p);
    const rules = allocations.filter((l) => l.asset_id === a.id);
    for (const [segBranch, segCents] of splitByDays(value, p, usedFrom, usedTo, segments)) {
      if (!segCents) continue;
      const lineRules = rules.length
        ? rules.map((l) => ({ percent: toNumber(l.percent), branchId: l.branch_id ?? segBranch, expense: l.expense_account, costItem: l.cost_item_code, department: l.department_code, contract: l.contract_code }))
        : [{ percent: 100, branchId: segBranch, expense: a.expense_account, costItem: a.cost_item_code, department: a.department_code, contract: a.contract_code }];
      const parts = splitByPercent(segCents, lineRules.map((l) => l.percent));
      const caughtShare = ov === undefined && caught && value ? caught / value : 0;
      lineRules.forEach((l, i) => {
        if (!parts[i]) return;
        // [2026-12-23 10:40 PM Nguyễn Văn Thủy] LOI-HDSD-#59 — nhớ chi nhánh nhận số của thẻ trong tháng (CCDC điều chuyển: tháng điều chuyển vẫn ở nơi cũ) để xem trước gắn đúng chứng từ (đóng góp)
        const it = items[items.length - 1]!;
        it.nhanh.set(String(l.branchId), (it.nhanh.get(String(l.branchId)) ?? 0) + parts[i]!);
        // Phần dồn của các tháng trước tách dòng riêng để diễn giải rõ ("trích bổ sung").
        const share = Math.round((parts[i]! * caughtShare) / 100) * 100;
        const current = parts[i]! - share;
        if (current) lines.push({ branchId: l.branchId, expense: l.expense, credit: a.depreciation_account, costItem: l.costItem, department: l.department, contract: l.contract, cents: current, kind: a.kind });
        if (share) lines.push({ branchId: l.branchId, expense: l.expense, credit: a.depreciation_account, costItem: l.costItem, department: l.department, contract: l.contract, cents: share, kind: a.kind, catchUp: true });
      });
    }
  }

  if (xemTruoc) {
    const daGhiThang = (id: string) => postedBy.get(id)?.get(idx) ?? 0;
    const ct = await trx.selectFrom('accounting_events').select(['branch_id', 'doc_no']).where('tenant_id', '=', auth.tenantId).where('doc_type', '=', 'depreciation')
      .where('doc_key', 'like', `depreciation:%:${periodLabel(p)}`).where('status', '<>', 'cancelled').execute();
    const ctCn = new Map(ct.map((r) => [String(r.branch_id), r.doc_no]));
    // [2026-12-23 10:40 PM Nguyễn Văn Thủy] LOI-HDSD-#59 — chi nhánh của dòng = chi nhánh nhận phần lớn số tháng này (theo đoạn điều chuyển), không phải chi nhánh hiện tại của thẻ (đóng góp)
    const cnChinh = (c: (typeof items)[number]) => [...c.nhanh.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? String(c.a.branch_id);
    return {
      items: items.filter((c) => c.cents > 0 || c.overridden || daGhiThang(c.a.id) > 0).map((c) => ({
        code: c.a.code, name: c.a.name, kind: c.a.kind, branchCode: branchCode.get(cnChinh(c)) ?? branchCode.get(c.a.branch_id) ?? '', contractCode: c.a.contract_code, contractSeq: c.a.contract_seq,
        amount: fromCents(c.cents), catchUp: fromCents(c.catchUp), overridden: c.overridden, posted: fromCents(daGhiThang(c.a.id)),
        postedDocNo: ctCn.get(cnChinh(c)) ?? null, expenseAccount: c.a.expense_account, creditAccount: c.a.depreciation_account,
      })),
      // [2026-12-23 10:40 PM Nguyễn Văn Thủy] LOI-HDSD-#58 — mọi chứng từ khấu hao của tháng (mỗi chi nhánh một chứng từ) cho dòng Tình trạng (đóng góp)
      docNos: ct.map((r) => r.doc_no).filter(Boolean).sort(),
      missing, nguonHuy, catchUpTotal: fromCents(items.reduce((s, c) => s + c.catchUp, 0)), total: fromCents(items.reduce((s, c) => s + c.cents, 0)),
    };
  }
  // Kiểm soát kỳ sau: thẻ ĐÃ GHI tháng này, số tính lại khác số đã ghi, mà thẻ đó đã ghi sổ tháng sau → chặn (luỹ kế kỳ sau sẽ lệch). Ghi lại với số y cũ, hoặc ghi bù tháng thiếu, vẫn được.
  const anhHuong = items.filter((c) => postedBy.get(c.a.id)?.has(idx) && postedBy.get(c.a.id)!.get(idx) !== c.cents && [...postedBy.get(c.a.id)!.keys()].some((k) => k > idx));
  if (anhHuong.length) {
    const sau = Math.max(...anhHuong.flatMap((c) => [...postedBy.get(c.a.id)!.keys()]));
    throw Errors.validation(`Thẻ ${anhHuong.slice(0, 5).map((c) => c.a.code).join(', ')}${anhHuong.length > 5 ? '…' : ''} đã ghi sổ tới tháng ${periodLabel(fromIndex(sau)).slice(5)}/${periodLabel(fromIndex(sau)).slice(0, 4)} — số tháng ${String(p.month).padStart(2, '0')}/${p.year} thay đổi sẽ làm lệch luỹ kế kỳ sau; bỏ ghi sổ lần lượt từ tháng sau về trước rồi ghi lại`);
  }
  // Tính lại tháng: xoá số trích cũ của tháng, ghi lại; giữ số sửa tay (cột override_*, 0212) của mọi tài sản trong tháng.
  const keptOv = new Map((await trx.selectFrom('asset_depreciations').select(['asset_id', 'override_amount', 'override_reason', 'override_by', 'override_at'])
    .where('tenant_id', '=', auth.tenantId).where('year', '=', p.year).where('month', '=', p.month).where('override_amount', 'is not', null).execute())
    .map((o) => [o.asset_id, { override_amount: o.override_amount, override_reason: o.override_reason, override_by: o.override_by, override_at: o.override_at }]));
  await trx.deleteFrom('asset_depreciations').where('tenant_id', '=', auth.tenantId).where('year', '=', p.year).where('month', '=', p.month).execute();
  const toInsert = items.filter((i) => i.cents > 0 || i.overridden);
  const rowsIn: Insertable<AssetDepreciationsTable>[] = toInsert.map((i) => ({ tenant_id: auth.tenantId, asset_id: i.a.id, year: p.year, month: p.month, amount: fromCents(i.cents), covers_from: i.coversFrom, event_id: null, ...(keptOv.get(i.a.id) ?? {}) }));
  for (const id of toInsert.map((i) => i.a.id)) keptOv.delete(id);
  // Tài sản có số sửa tay nhưng tháng này không tính (chưa / không còn trong danh sách): giữ dòng chỉ có số sửa tay.
  for (const [assetId, ov] of keptOv) rowsIn.push({ tenant_id: auth.tenantId, asset_id: assetId, year: p.year, month: p.month, amount: null, covers_from: null, event_id: null, ...ov });
  if (rowsIn.length) await trx.insertInto('asset_depreciations').values(rowsIn).execute();

  const accounts = await accountRepository.mapByCode(trx, auth.tenantId);
  const byBranch = new Map<string, PostLine[]>();
  for (const l of lines) byBranch.set(l.branchId, [...(byBranch.get(l.branchId) ?? []), l]);
  // Chi nhánh từng có chứng từ khấu hao tháng này nhưng nay không còn số trích: vẫn phải đảo bút toán cũ.
  const prior = await trx.selectFrom('accounting_events').select('branch_id')
    .where('tenant_id', '=', auth.tenantId).where('doc_type', '=', 'depreciation').where('doc_key', 'like', `depreciation:%:${periodLabel(p)}`).execute();
  for (const r of prior) if (!byBranch.has(r.branch_id)) byBranch.set(r.branch_id, []);

  const branches = [];
  for (const [branchId, ls] of byBranch) {
    branches.push(await postBranch(trx, auth, { p, branchId, branchCode: branchCode.get(branchId) ?? branchId, lines: ls, accounts }));
  }
  branches.sort((a, b) => a.branchCode.localeCompare(b.branchCode));
  const out = items.filter((c) => c.cents > 0 || c.overridden).map((c) => ({ code: c.a.code, name: c.a.name, kind: c.a.kind, branchCode: branchCode.get(c.a.branch_id) ?? '', amount: fromCents(c.cents), catchUp: fromCents(c.catchUp), overridden: c.overridden, expenseAccount: c.a.expense_account, creditAccount: c.a.depreciation_account }));
  return { items: out, branches, missing, nguonHuy, catchUpTotal: fromCents(items.reduce((s, c) => s + c.catchUp, 0)), catchUpAssets: items.filter((c) => c.coversFrom !== null).length, total: fromCents(items.reduce((s, c) => s + c.cents, 0)) };
}

async function postBranch(
  trx: Db,
  auth: AuthContext,
  a: { p: Period; branchId: string; branchCode: string; lines: PostLine[]; accounts: Awaited<ReturnType<typeof accountRepository.mapByCode>> },
) {
  const label = periodLabel(a.p);
  const docKey = `depreciation:${a.branchCode}:${label}`;
  const existing = await eventStore.lock(trx, auth.tenantId, docKey);
  const reversed = existing ? await eventStore.reverseActive(trx, auth, existing.id, a.accounts, 'Tính lại khấu hao, phân bổ') : 0;

  // Gộp theo (TK chi phí, TK ghi Có, khoản mục, bộ phận, hợp đồng).
  const groups = new Map<string, { expense: string; credit: string; costItem: string | null; department: string | null; contract: string | null; cents: number; kinds: Set<string>; catchUp: boolean }>();
  for (const l of a.lines) {
    const k = [l.expense, l.credit, l.costItem ?? '', l.department ?? '', l.contract ?? '', l.catchUp ? 'bs' : ''].join('|');
    const g = groups.get(k) ?? { expense: l.expense, credit: l.credit, costItem: l.costItem, department: l.department, contract: l.contract, cents: 0, kinds: new Set<string>(), catchUp: Boolean(l.catchUp) };
    g.cents += l.cents;
    g.kinds.add(l.kind);
    groups.set(k, g);
  }
  const mm = `${String(a.p.month).padStart(2, '0')}/${a.p.year}`;
  const draft: DraftLine[] = [];
  let pairNo = 0;
  for (const g of groups.values()) {
    if (g.cents <= 0) continue;
    pairNo += 1;
    const amount = fromCents(g.cents);
    const what = g.kinds.has('fixed_asset') && g.kinds.size === 1 ? 'Khấu hao TSCĐ' : g.kinds.has('fixed_asset') ? 'Khấu hao, phân bổ' : 'Phân bổ chi phí';
    const description = g.catchUp ? `${what} trích bổ sung các tháng trước chưa trích (ghi vào tháng ${mm})` : `${what} tháng ${mm}`;
    const dims: Record<string, string> = {};
    if (g.costItem) dims.costItem = g.costItem;
    if (g.department) dims.department = g.department;
    if (g.contract) dims.contract = g.contract;
    draft.push({ accountCode: g.expense, debit: amount, credit: 0, pairNo, part: 'other', description, dims });
    draft.push({ accountCode: g.credit, debit: 0, credit: amount, pairNo, part: 'other', description });
  }

  if (!draft.length) {
    if (existing) await eventStore.cancel(trx, auth, existing, { message: 'Tính lại: tháng này không còn số trích', reversed });
    return { branchCode: a.branchCode, status: 'empty' as const, total: 0 };
  }
  const total = fromCents(draft.reduce((s, l) => s + toCents(l.debit), 0));
  const docNo = `KH ${mm} ${a.branchCode}`;
  const docDate = lastDayOf(a.p);
  const description = `Khấu hao TSCĐ, phân bổ CCDC và chi phí chờ phân bổ tháng ${mm}`;
  const ev = await eventStore.saveVersion(trx, auth, existing, {
    docKey, docType: 'depreciation', docNo,
    fields: { branch_id: a.branchId, doc_date: docDate, total, payload: JSON.stringify({ period: label, branchCode: a.branchCode, description, method: 'duong-thang' }) },
  });
  const version = ev.version;
  const entry = await eventStore.post(trx, auth, ev, { branchId: a.branchId, docType: 'depreciation', docNo, docDate, postingDate: docDate, description, lines: draft }, a.accounts);
  await eventStore.markPosted(trx, auth, { ...ev, docKey, docType: 'depreciation', docNo, entryIds: [entry.id], reversed, total, action: existing ? 'repost' : 'post' });
  await writeAudit(trx, { tenantId: auth.tenantId, actor: auth.actor, action: 'depreciation.run', objectType: 'source_document', objectId: docKey, after: { version, total } });
  return { branchCode: a.branchCode, status: 'posted' as const, docNo, total };
}

// [2026-12-04 10:20 PM Nguyễn Văn Thủy] HD — B6: nhận cả dòng xuất kho (đối ứng TK kho 15x) mục đích Xuất dùng làm CCDC / Chuyển hàng thành TSCĐ (đóng góp)
// [2026-12-04 09:35 PM Nguyễn Văn Thủy] HD — ghi tăng từ chứng từ mua (tài liệu 40 B4): ứng viên = dòng Nợ 211 / 213 / 242 của chứng từ đã ghi sổ, đối ứng phải trả / tiền /
// tạm ứng, chưa có thẻ trỏ tới. Lập thẻ không ghi sổ lại (giá trị đã ghi ở chứng từ mua); một dòng một thẻ (chỉ mục duy nhất 0205) (đóng góp)
/**
 * [2026-12-09 kiennt] NT-MH-053 — CHỜ GHI TĂNG (đóng góp): dòng Nợ TK chờ ghi tăng (đầu 2411 "Mua sắm TSCĐ" — phiếu mua cách "Chờ ghi tăng" hoặc phiếu
 *   kế toán tay Nợ 2411 / Có phải trả, tiền) hiện ở cả ba loại thẻ. Lập thẻ dần đến hết số còn lại của dòng; mỗi thẻ lập một phiếu kế toán
 *   Nợ TK nguyên giá / chờ phân bổ của thẻ / Có TK chờ ghi tăng, ngày = ngày ghi tăng trên thẻ. Xoá thẻ thì huỷ (đảo) phiếu đó.
 *   Dòng Nợ 211 / 213 / 242 (Ghi tăng ngay) như cũ: một dòng một lần lập, không sinh bút toán.
 */
const DAU_TK_CHO = '2411';
const DAU_TK: Record<AssetKind, string> = { fixed_asset: `^(211|213|${DAU_TK_CHO})`, tool: `^(242|${DAU_TK_CHO})`, prepaid: `^(242|${DAU_TK_CHO})` };
/** amount: số còn được lập thẻ (dòng chờ ghi tăng: tiền dòng trừ nguyên giá các thẻ đã lập; dòng khác: tiền dòng). */
export interface UngVienGhiTang { eventId: string; lineNo: number; docNo: string; docDate: string; docType: string; branchCode: string; account: string; amount: number; lineAmount: number; choGhiTang: boolean; description: string; sku: string | null; productName: string | null; partnerName: string | null; qty: number | null; unit: string | null }
/**
 * Nguyên giá đã ghi tăng từ một dòng chờ ghi tăng (e, l): cộng các lần ghi tăng (asset_events increase có postingDocKey) trỏ dòng đó.
 * Một dòng nhiều thẻ nên thẻ KHÔNG trỏ dòng 2411 qua source_event_id / source_line_no (chỉ mục assets_nguon_duy_nhat: một dòng nguồn một thẻ) —
 * thẻ trỏ phiếu ghi tăng của chính nó; dòng 2411 nằm ở payload (eventId, lineNo) của lần ghi tăng. Xoá thẻ thì lần ghi tăng xoá theo (cascade).
 */
const daGhiTang = (den?: string) => sql`COALESCE((SELECT SUM((x.payload->>'total')::numeric) FROM asset_events x
  WHERE x.tenant_id = e.tenant_id AND x.kind = 'increase' AND x.payload ? 'postingDocKey' AND x.payload->>'eventId' = e.event_id::text
    AND (x.payload->>'lineNo')::int = l.line_no ${den ? sql`AND x.event_date <= ${den}::date` : sql``}), 0)`;
const daLapTuDong = daGhiTang();

// [2026-12-14 08:00 PM Nguyễn Văn Thủy] CPTT — lọc nguồn theo NCC (kỳ thanh toán hợp đồng: chỉ chứng từ Nợ 242 của chính bên cho thuê) (đóng góp)
export async function ungVienGhiTang(trx: Db, tenantId: string, kind: AssetKind, f: { eventId?: string; lineNo?: number; partnerCode?: string } = {}): Promise<UngVienGhiTang[]> {
  const r = await sql<{ event_id: string; line_no: number; doc_no: string; doc_date: string; doc_type: string; branch_code: string; account_code: string; debit: string; da_lap: string; description: string; product_sku: string | null; product_name: string | null; partner_name: string | null }>`
    SELECT e.event_id::text, l.line_no, e.doc_no, e.doc_date::text, e.doc_type, b.code AS branch_code, l.account_code, l.debit::text, ${daLapTuDong}::text AS da_lap, COALESCE(NULLIF(l.description, ''), e.description, '') AS description,
           NULLIF(l.product_sku, '') AS product_sku, l.product_name, e.partner_name
      FROM bizcity_read.ledger_lines l JOIN bizcity_read.ledger_entries e ON e.id = l.entry_id JOIN branches b ON b.id = e.branch_id
     WHERE e.tenant_id = ${tenantId}::bigint AND e.status = 'posted' AND NOT e.is_reversal AND l.debit > 0 AND l.account_code ~ ${DAU_TK[kind]}
       AND EXISTS (SELECT 1 FROM bizcity_read.ledger_lines c WHERE c.entry_id = l.entry_id AND c.pair_no = l.pair_no AND c.credit > 0 AND c.account_code ~ '^(331|111|112|141|338|15)')
       AND (CASE WHEN l.account_code LIKE ${DAU_TK_CHO + '%'} THEN l.debit > ${daLapTuDong}
            ELSE NOT EXISTS (SELECT 1 FROM assets a WHERE a.tenant_id = e.tenant_id AND a.source_event_id = e.event_id AND (a.source_line_no = l.line_no OR a.source_line_no IS NULL)) END)
       -- [2026-12-23 09:50 PM Nguyễn Văn Thủy] LOI-HDSD-#20 — bỏ phiếu ghi tăng / ghi giảm lập từ nút Hạch toán của chính một thẻ (asset_events.payload.eventId
       -- = phiếu đó): phiếu đã gắn thẻ, lập thêm thẻ là trùng, phân bổ hai lần (đóng góp)
       AND NOT EXISTS (SELECT 1 FROM asset_events x WHERE x.tenant_id = e.tenant_id AND x.kind IN ('increase', 'decrease') AND NOT x.payload ? 'postingDocKey' AND x.payload->>'eventId' = e.event_id::text)
       ${f.eventId ? sql`AND e.event_id = ${f.eventId}::bigint AND l.line_no = ${f.lineNo ?? -1}` : sql``}
       ${f.partnerCode ? sql`AND (SELECT p.id FROM partners p WHERE p.tenant_id = e.tenant_id AND p.code = ${f.partnerCode}) IN (e.partner_id, l.partner_id, (SELECT c2.partner_id FROM bizcity_read.ledger_lines c2 WHERE c2.entry_id = l.entry_id AND c2.pair_no = l.pair_no AND c2.credit > 0 LIMIT 1))` : sql``}
     ORDER BY e.doc_date DESC, e.doc_no, l.line_no LIMIT 500`.execute(trx);
  const dong = await dongPhieuMua(trx, tenantId, [...new Set(r.rows.map((x) => x.event_id))]);
  return r.rows.map((x) => {
    const m = khopDongMua(dong.get(x.event_id) ?? [], x.product_sku, x.description);
    return { eventId: x.event_id, lineNo: x.line_no, docNo: x.doc_no, docDate: x.doc_date.slice(0, 10), docType: x.doc_type, branchCode: x.branch_code, account: x.account_code,
      choGhiTang: x.account_code.startsWith(DAU_TK_CHO), lineAmount: Number(x.debit),
      amount: x.account_code.startsWith(DAU_TK_CHO) ? fromCents(toCents(Number(x.debit) - Number(x.da_lap))) : Number(x.debit), description: x.description, sku: x.product_sku ?? m?.sku ?? null, productName: x.product_name ?? m?.name ?? null, partnerName: x.partner_name,
      qty: m && Number(m.qty) > 0 ? Number(m.qty) : null, unit: m?.unit || null };
  });
}

/**
 * [2026-12-17 08:30 PM kiennt] NT-KT-002 — dòng hàng của phiếu mua sinh ra bút toán (links.eventId) để Lập thẻ từ chứng từ điền sẵn số lượng, đơn vị tính (đóng góp).
 *   Sổ cái không giữ số lượng; dòng sổ của phiếu mua ghi diễn giải "<mã hàng> <tên> — <mục đích>" nên khớp theo mã hàng.
 */
type DongMua = { sku?: string; name?: string; unit?: string; qty?: number | string; lineType?: string };
async function dongPhieuMua(trx: Db, tenantId: string, eventIds: string[]): Promise<Map<string, DongMua[]>> {
  const out = new Map<string, DongMua[]>();
  if (!eventIds.length) return out;
  const r = await sql<{ event_id: string; lines: DongMua[] | null }>`
    SELECT l->>'eventId' AS event_id, d.data->'lines' AS lines
      FROM purchase_documents d CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(d.links) = 'array' THEN d.links ELSE '[]'::jsonb END) l
     WHERE d.tenant_id = ${tenantId} AND l->>'eventId' IN (${sql.join(eventIds)})`.execute(trx);
  for (const x of r.rows) out.set(x.event_id, (Array.isArray(x.lines) ? x.lines : []).filter((l) => !l.lineType || l.lineType === 'buy'));
  return out;
}
function khopDongMua(lines: DongMua[], sku: string | null, description: string): DongMua | null {
  if (sku) { const m = lines.filter((l) => l.sku === sku); if (m.length === 1) return m[0]!; }
  const theoDienGiai = lines.filter((l) => l.sku && description.startsWith(`${l.sku} `));
  if (theoDienGiai.length === 1) return theoDienGiai[0]!;
  return lines.length === 1 ? lines[0]! : null;
}

/** [2026-12-09 kiennt] NT-MH-053 — docKey phiếu ghi tăng (Nợ TK nguyên giá / Có TK chờ ghi tăng) của thẻ; null = thẻ không lập từ dòng chờ ghi tăng (đóng góp) */
async function phieuGhiTangCho(trx: Db, assetId: string): Promise<{ docKey: string; ngay: string; total: number } | null> {
  const r = await sql<{ k: string; d: string; t: string }>`SELECT payload->>'postingDocKey' AS k, event_date::text AS d, payload->>'total' AS t FROM asset_events
     WHERE asset_id = ${assetId} AND kind = 'increase' AND payload ? 'postingDocKey' ORDER BY id DESC LIMIT 1`.execute(trx);
  const x = r.rows[0];
  return x ? { docKey: x.k, ngay: x.d.slice(0, 10), total: Number(x.t) } : null;
}

/**
 * [2026-12-09 kiennt] NT-MH-053 — SỐ DƯ CHỜ GHI TĂNG đến ngày (đóng góp): từng dòng Nợ TK chờ ghi tăng (đầu 2411, đối ứng phải trả / tiền) đã ghi sổ đến
 *   ngày, trừ nguyên giá các thẻ đã ghi tăng đến ngày; chỉ dòng còn lại > 0. ledgerBalance = số dư Nợ TK đầu 2411 trên Sổ cái cùng ngày — lệch với tổng
 *   còn lại nghĩa là có bút toán 2411 không qua thẻ (phiếu kế toán tay kết chuyển, XDCB…), kế toán rà ở Sổ cái.
 */
export async function soDuChoGhiTang(trx: Db, tenantId: string, q: { to: string; branchCodes?: string[] }) {
  const cn = q.branchCodes?.length ? sql`AND b.code IN (${sql.join(q.branchCodes)})` : sql``;
  const r = await sql<{ event_id: string; line_no: number; doc_no: string; doc_date: string; branch_code: string; account_code: string; debit: string; da_lap: string; description: string; partner_name: string | null; product_sku: string | null; product_name: string | null }>`
    SELECT e.event_id::text, l.line_no, e.doc_no, e.doc_date::text, b.code AS branch_code, l.account_code, l.debit::text,
           ${daGhiTang(q.to)}::text AS da_lap, NULLIF(l.product_sku, '') AS product_sku, l.product_name,
           COALESCE(NULLIF(l.description, ''), e.description, '') AS description, e.partner_name
      FROM bizcity_read.ledger_lines l JOIN bizcity_read.ledger_entries e ON e.id = l.entry_id JOIN branches b ON b.id = e.branch_id
     WHERE e.tenant_id = ${tenantId}::bigint AND e.status = 'posted' AND NOT e.is_reversal AND l.debit > 0 AND l.account_code LIKE ${DAU_TK_CHO + '%'}
       AND e.doc_date <= ${q.to}::date ${cn}
       AND EXISTS (SELECT 1 FROM bizcity_read.ledger_lines c WHERE c.entry_id = l.entry_id AND c.pair_no = l.pair_no AND c.credit > 0 AND c.account_code ~ '^(331|111|112|141|338|15)')
     ORDER BY e.doc_date, e.doc_no, l.line_no`.execute(trx);
  // [2026-12-17 09:30 PM kiennt] NT-KT-002 — kèm mã hàng, tên, SL, ĐVT của dòng phiếu mua để nút Lập thẻ ở báo cáo này cũng điền sẵn (đóng góp)
  const dong = await dongPhieuMua(trx, tenantId, [...new Set(r.rows.map((x) => x.event_id))]);
  const rows = r.rows.map((x) => {
    const m = khopDongMua(dong.get(x.event_id) ?? [], x.product_sku, x.description);
    return { eventId: x.event_id, lineNo: x.line_no, docNo: x.doc_no, docDate: x.doc_date.slice(0, 10), branchCode: x.branch_code, account: x.account_code,
      description: x.description, partnerName: x.partner_name, lineAmount: Number(x.debit), increased: Number(x.da_lap), remaining: fromCents(toCents(Number(x.debit) - Number(x.da_lap))),
      sku: x.product_sku ?? m?.sku ?? null, productName: x.product_name ?? m?.name ?? null, qty: m && Number(m.qty) > 0 ? Number(m.qty) : null, unit: m?.unit || null };
  }).filter((x) => x.remaining > 0.005);
  const sd = await sql<{ n: string | null }>`
    SELECT SUM(d.debit - d.credit)::text AS n FROM bizcity_read.ledger_balances_daily d JOIN branches b ON b.id = d.branch_id
     WHERE d.tenant_id = ${tenantId}::bigint AND d.account_code LIKE ${DAU_TK_CHO + '%'} AND d.posting_date <= ${q.to}::date ${cn}`.execute(trx);
  const total = fromCents(rows.reduce((t, x) => t + toCents(x.remaining), 0));
  return { to: q.to, rows, total, ledgerBalance: Number(sd.rows[0]?.n ?? 0) };
}

/** Cột nguồn của thẻ mới: kiểm dòng sổ còn là ứng viên (đã ghi sổ, đúng TK theo loại thẻ, chưa có thẻ); mặt hàng (nếu có) phải có trong DM10. */
/** trx của app luôn là giao dịch đang mở (sameTx) — lõi nhận Transaction theo kiểu CSDL của lõi. */
const coreTx = (trx: Db) => trx as unknown as Parameters<typeof registerSerialsTx>[0];

/**
 * [2026-12-10 04:18 PM Johnny Chu - Chu Hoàng Anh] ADR-0017 — K3 (open-silk ADR-0017 §3, Q-70-9 phương án A): thẻ theo dõi từng cái (`unit`) là MỘT chiếc ⇒ định danh ở lõi (`item_serials`, cùng
 *   `seri_item_id`); khoá ngoại 0229 (`assets.core_serial_id`, kiểm cuối giao dịch) chặn thẻ unit thiếu dòng lõi. Thẻ theo số lượng không vào lõi.
 *   Lập thẻ unit có mặt hàng: lõi cấp ID (trả `seri_item_id` để ghi vào thẻ). Thẻ chưa gắn mặt hàng: ID mặc định của cột, `dongBoDonViLoi` đăng ký sau.
 */
async function capDonViLoi(trx: Db, tenantId: string, actor: string, trackMode: string | undefined, itemId: string | null | undefined): Promise<{ seri_item_id?: string }> {
  if ((trackMode ?? 'unit') !== 'unit' || !itemId) return {};
  const [s] = await registerSerialsTx(coreTx(trx), tenantId, actor, [{ item_id: itemId }]);
  return { seri_item_id: s!.seriItemId };
}

/**
 * [2026-12-10 04:18 PM Johnny Chu - Chu Hoàng Anh] ADR-0017 — K3: sau mỗi lần ghi thẻ, đơn vị ở lõi khớp thẻ. Chưa có dòng lõi ⇒ đăng ký giữ ID thẻ (chưa gắn / mặt hàng đã mất ⇒ cách ly, như 0229).
 *   Có rồi ⇒ mặt hàng ở lõi theo thẻ: đổi / bỏ mặt hàng ở thẻ là điều chỉnh có chủ đích của người sửa thẻ (reassign).
 */
async function dongBoDonViLoi(trx: Db, tenantId: string, actor: string, assetId: string) {
  const a = await trx.selectFrom('assets').select(['seri_item_id', 'track_mode', 'item_id']).where('id', '=', assetId).executeTakeFirstOrThrow();
  if (a.track_mode !== 'unit') return;
  const hang = a.item_id && (await sql<{ ok: number }>`SELECT 1 AS ok FROM items WHERE tenant_id = ${tenantId} AND item_id = ${a.item_id}`.execute(trx)).rows.length ? a.item_id : null;
  const cur = (await serialsByIdTx(coreTx(trx), tenantId, [a.seri_item_id])).get(a.seri_item_id);
  if (!cur) await registerSerialsTx(coreTx(trx), tenantId, actor, [hang ? { seri_item_id: a.seri_item_id, item_id: hang } : { seri_item_id: a.seri_item_id }], { adoptExisting: true, allowMissingItem: !hang });
  else if (cur.itemId !== hang) await assignSerialItemTx(coreTx(trx), tenantId, actor, a.seri_item_id, hang, { reassign: true });
}

async function nguonThe(trx: Db, tenantId: string, input: AssetInput, actor?: string) {
  const out: { source_event_id?: string; source_line_no?: number; source_doc_no?: string; sku?: string; item_id?: string | null } = {};
  if (input.source) {
    // [2026-12-09 kiennt] NT-MH-053 — hai người cùng lập thẻ từ một dòng chờ ghi tăng: khoá theo dòng để người sau thấy số còn lại đã giảm (đóng góp)
    await sql`SELECT pg_advisory_xact_lock(hashtext(${`tai-san.ghi-tang:${tenantId}:${input.source.eventId}:${input.source.lineNo}`}))`.execute(trx);
    const uv = await ungVienGhiTang(trx, tenantId, input.kind, { eventId: input.source.eventId, lineNo: input.source.lineNo });
    if (!uv.length) throw Errors.conflict('Dòng chứng từ này không còn ghi tăng được: đã có thẻ, chứng từ chưa ghi sổ / đã huỷ, hoặc tài khoản không đúng loại thẻ');
    const u = uv[0]!;
    if (u.choGhiTang) {
      if (input.originalCost - u.amount > 0.5) throw Errors.validation(`Dòng ${u.docNo} còn ${u.amount.toLocaleString('vi-VN')} đ chờ ghi tăng, thẻ nhập nguyên giá ${input.originalCost.toLocaleString('vi-VN')} đ — giảm nguyên giá hoặc chia thẻ`);
      const ngay = input.acquiredDate || input.startDate;
      if (ngay < u.docDate) throw Errors.validation(`Ngày ghi tăng ${ngay} trước ngày chứng từ mua ${u.docDate} (${u.docNo}) — sửa Ngày ghi tăng trên thẻ`);
    }
    Object.assign(out, { source_event_id: input.source.eventId, source_line_no: input.source.lineNo, source_doc_no: uv[0]!.docNo });
  }
  if (input.sku) {
    const p = await trx.selectFrom('products').select(['sku', 'item_id']).where('tenant_id', '=', tenantId).where('sku', '=', input.sku).executeTakeFirst();
    if (!p) throw Errors.validation(`Mã hàng ${input.sku} không có trong danh mục mặt hàng`);
    Object.assign(out, { sku: p.sku, item_id: p.item_id });
  }
  // [2026-12-09 09:00 AM Nguyễn Văn Thủy] TS — thẻ KHÔNG bắt buộc gắn mặt hàng (người dùng chốt 09/12): CCDC / TSCĐ là bảng riêng, định danh bằng seri_item_id;
  //   không tự tạo mã trong danh mục hàng hoá nữa (hangNgamCuaThe thôi gọi). Thẻ gom theo tên ở phân hệ (đóng góp)
  void actor;
  return out;
}

/**
 * [2026-12-08 07:30 PM Nguyễn Văn Thủy] TS — KHAI MỘT NƠI (tài liệu 48): kế toán khai CCDC / TSCĐ ngay ở phân hệ của nó, không vào danh mục hàng hoá.
 *   Thẻ chưa chọn mặt hàng → phần mềm tự tham chiếu: dùng lại mặt hàng cùng tên (cùng model nhiều thẻ), chưa có thì tự tạo mặt hàng trong nhóm cố định
 *   cùng vai trò (CCDC / TSCĐ / TSCĐ vô hình / chi phí trả trước), mã sinh theo tiền tố nhóm, không bán. Mặt hàng chỉ để tham chiếu item_id (đóng góp)
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function hangNgamCuaThe(trx: Db, tenantId: string, actor: string, input: AssetInput): Promise<{ sku?: string; item_id?: string | null }> {
  const ten = input.name.replace(/\s+/g, ' ').trim().slice(0, MAX_TEN_HANG).trim();
  if (!ten) return {};
  const same = await sameNameProduct(trx, tenantId, ten);
  const daCo = async (sku: string) => {
    const p = await trx.selectFrom('products').select(['sku', 'item_id']).where('tenant_id', '=', tenantId).where('sku', '=', sku).executeTakeFirst();
    return p ? { sku: p.sku, item_id: p.item_id } : {};
  };
  if (same) return daCo(same.sku);
  const vaiTro = input.kind === 'fixed_asset' && String(input.assetAccount ?? '').startsWith('213') ? 'intangible_asset' : input.kind;
  const nhom = await trx.selectFrom('item_classes').select('code').where('tenant_id', '=', tenantId).where('kind', '=', 'group').where('group_role', '=', vaiTro).executeTakeFirst();
  if (!nhom) return {}; // đơn vị chưa có nhóm cố định (chưa chạy 0222): thẻ vẫn ghi, chưa gắn mặt hàng
  const tt = await tienToNhom(trx, tenantId, nhom.code);
  const sku = (tt ? await nextPrefixSku(trx, tenantId, tt) : await nextSku(trx, tenantId, nhom.code)).sku;
  await saveProduct(trx, tenantId, actor, sku, { name: ten, unit: input.unit?.trim() || 'Cái', groupCode: nhom.code, noSale: true }, { isNew: true, source: 'tai-san', quiet: true });
  return daCo(sku);
}

/**
 * [2026-12-08 10:00 PM Nguyễn Văn Thủy] TS — phiếu mua (CCDC / TSCĐ / chờ phân bổ) ghi sổ xong: thẻ khai trên dòng nối về chứng từ kế toán nguồn
 *   + phiếu Ghi tăng ở sổ chứng từ (HT18), không hạch toán lại (tài liệu 48) (đóng góp)
 */
export async function ganTheChungTuMua(trx: Db, tenantId: string, actor: string, d: { docNo: string; docDate: string; lines: { assetCodes?: string[] }[] }, eventId: string) {
  const ma = [...new Set(d.lines.flatMap((l) => l.assetCodes ?? []))];
  if (!ma.length) return;
  const the = await trx.updateTable('assets').set({ source_event_id: eventId, source_line_no: null, source_doc_no: d.docNo, updated_at: new Date() })
    .where('tenant_id', '=', tenantId).where('code', 'in', ma).where((eb) => eb.or([eb('source_event_id', 'is', null), eb('source_event_id', '<>', eventId)])).returning(['id', 'original_cost']).execute();
  if (the.length) await trx.insertInto('asset_events').values(the.map((t) => ({ tenant_id: tenantId, asset_id: t.id, kind: 'increase', event_date: d.docDate, doc_no: d.docNo,
    payload: JSON.stringify({ eventId, lineNo: null, total: Number(t.original_cost) }), note: `Ghi tăng theo chứng từ mua ${d.docNo}`, created_by: actor }))).execute();
}

/** [2026-12-08 10:30 PM Nguyễn Văn Thủy] TS — nghe phiếu mua ghi sổ có thẻ khai trên dòng → nối thẻ về chứng từ mua + phiếu Ghi tăng. Giao lại không ghi trùng (đóng góp) */
export const theTuPhieuMuaSubscriber = defineSubscriber({
  id: 'tai-san.asset-cards-from-purchase', module: 'tai-san', on: ['mua-hang.receipt.asset-cards-posted'],
  handle: async (ctx, evt) => {
    const d = evt.data as { docNo: string; docDate: string; eventId: string; codes: string[] };
    if (!d.codes?.length) return;
    await ganTheChungTuMua(ctx.tx as unknown as Db, ctx.tenantId, 'subscriber:tai-san.asset-cards-from-purchase', { docNo: d.docNo, docDate: d.docDate, lines: [{ assetCodes: d.codes }] }, d.eventId);
  },
});

/** [2026-12-14 03:00 PM Nguyễn Văn Thủy] CPTT — xem trước một tháng: số sẽ ghi khi chạy (cùng hàm tính), số đã ghi của tháng, chứng từ tháng (đóng góp) */
export interface XemTruocDong { code: string; name: string; kind: string; branchCode: string; contractCode: string | null; contractSeq: number | null; amount: number; catchUp: number; overridden: boolean; posted: number; postedDocNo: string | null; expenseAccount: string; creditAccount: string }
export async function xemTruocThang(trx: Db, auth: AuthContext, p: Period, catchUp = false): Promise<{ items: XemTruocDong[]; missing: { assetCode: string; firstMissing: string; months: number }[]; nguonHuy: { assetCode: string; docNo: string | null }[]; catchUpTotal: number; total: number; docNos?: string[] }> {
  return (await runPeriod(trx, auth, p, catchUp, true)) as unknown as { items: XemTruocDong[]; missing: { assetCode: string; firstMissing: string; months: number }[]; nguonHuy: { assetCode: string; docNo: string | null }[]; catchUpTotal: number; total: number; docNos?: string[] };
}

/** [2026-12-14 05:00 PM Nguyễn Văn Thủy] CPTT — kiểm soát kỳ sau: tháng sau đã ghi sổ khấu hao / phân bổ thì không ghi lại / bỏ ghi tháng trước (số luỹ kế kỳ sau sẽ lệch) (đóng góp) */
async function chanKySau(trx: Db, tenantId: string, p: Period, viec: string) {
  const sau = await trx.selectFrom('asset_depreciations as d').select(['d.year', 'd.month']).where('d.tenant_id', '=', tenantId).where('d.amount', 'is not', null)
    .where(sql<boolean>`d.year * 12 + d.month > ${p.year * 12 + p.month}`)
    .where(sql<boolean>`EXISTS (SELECT 1 FROM asset_depreciations n WHERE n.asset_id = d.asset_id AND n.year = ${p.year} AND n.month = ${p.month} AND n.amount > 0)`)
    .orderBy('d.year', 'desc').orderBy('d.month', 'desc').executeTakeFirst();
  if (sau) throw Errors.validation(`Tháng ${String(sau.month).padStart(2, '0')}/${sau.year} đã ghi sổ khấu hao, phân bổ — muốn ${viec} tháng ${String(p.month).padStart(2, '0')}/${p.year} thì bỏ ghi sổ lần lượt từ tháng ${String(sau.month).padStart(2, '0')}/${sau.year} về trước`);
}

/** [2026-12-16 Nguyễn Văn Thủy] PDCKT — chứng từ gốc của bút toán tài sản tự sinh: mở thẳng màn tài sản, không lẫn vào Phiếu điều chỉnh kế toán (đóng góp) */
export function nguonTaiSan(kind: string | null | undefined, code: string) {
  const path = kind === 'tool' ? '/tai-san/cong-cu' : kind === 'prepaid' ? '/tai-san/chi-phi-tra-truoc' : '/tai-san/tscd';
  return { type: 'tai-san', label: `${KIND_LABEL[(kind ?? 'fixed_asset') as AssetKind] ?? 'Tài sản'} ${code}`, url: `${path}?ma=${encodeURIComponent(code)}` };
}
