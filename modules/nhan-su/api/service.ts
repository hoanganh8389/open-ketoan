/**
 * Nghiệp vụ B1 của module nhan-su (PHASE-044): hồ sơ nhân viên, người phụ thuộc, hợp đồng lao động.
 *
 * - Nhân viên nhận diện bằng mã Danh mục nhân viên DM04 (chiều `employee` trên dòng sổ). Module không ghi được danh mục của Core
 *   (ctx.actions.call chỉ gọi action đọc): màn thêm mã vào DM04 bằng phiên người dùng (`PUT /api/v1/dimensions/employee/:code`, quyền
 *   catalog:write) rồi mới lưu hồ sơ; máy chủ kiểm lại mã có trong DM04, thiếu thì chặn NS_NV_DM04_MISSING.
 *   Hồ sơ là gốc của DM04 (2026-12-16): sau khi lưu / ngừng dùng, màn đẩy tên + trạng thái dùng sang DM04 (web/dm04.ts).
 * - Hồ sơ không xoá, chỉ ngừng dùng (ECP-13). Mã không đổi sau khi lập.
 * - Hợp đồng: draft → running (duyệt) → terminated; draft → cancelled. Đã duyệt thì không sửa — lập hợp đồng mới.
 * - Tham số pháp lý đọc ở thư viện vn.tham-so-phap-ly tại ngày bắt đầu hợp đồng; thư viện không có giá trị thì chặn, không lấy mặc định.
 */
// [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): nghiệp vụ hồ sơ nhân viên, hợp đồng lao động (đóng góp)
import { Errors, workspaceWhere, type ActionContext } from '@bizcity/module-sdk';
import { holidays } from './cai-dat.js';
import {
  FIXED_TERM_PARAM, MIN_WAGE_PARAM, PROBATION_PARAM, canTransit, checkContract, checkContractShape, checkEmployee, expiringSoon, monthsOverlap,
  type ContractIn, type ContractParams, type EmployeeIn, type Finding, type ProbationLevel,
} from './domain/rules.js';
import {
  branches, contractNoTaken, dependentTaxClash, dependentsOf, dm04, employeeByCode, getContract, getEmployee, insertContract, insertEmployee,
  listContracts, listEmployees, otherContracts, replaceDependents, sameIdentity, setActive, setContractStatus, toContract, toEmployee, updateContract,
  updateEmployee, type EmployeeValues, type Tx,
} from './store.js';
import { requestBankChange } from './so-tai-khoan.js';
import { khiDungLai, khiThoiLam } from './thoi-lam.js';
import { setEmployeeZone } from './store-vh.js';
import { assertRegionWage, resolveZone, type RegionWages } from './vung-luong.js';

export const LIB = 'vn.tham-so-phap-ly';
export const P = {
  nvXem: 'nhan-su:employee-read', nvLap: 'nhan-su:employee-create', nvSua: 'nhan-su:employee-update',
  hdXem: 'nhan-su:labor-contract-read', hdLap: 'nhan-su:labor-contract-create', hdDuyet: 'nhan-su:labor-contract-approve', hdHuy: 'nhan-su:labor-contract-cancel',
  blXem: 'nhan-su:payroll-read', blLap: 'nhan-su:payroll-create', blHuy: 'nhan-su:payroll-cancel',
  // [2026-12-11 10:55 AM khanhtd] PHASE-044 — B4–B11: quyền duyệt / ghi sổ, lương bảo mật, chi lương, chấm công, phép, thưởng, thuế, nghỉ việc, năng suất (đóng góp)
  blDuyet: 'nhan-su:payroll-approve', blBoDuyet: 'nhan-su:payroll-unapprove', baoMat: 'nhan-su:confidential-salary-read',
  chiXem: 'nhan-su:salary-payment-read', chiLap: 'nhan-su:salary-payment-create', chiHuy: 'nhan-su:salary-payment-cancel',
  ccXem: 'nhan-su:timesheet-read', ccLap: 'nhan-su:timesheet-create', ccDuyet: 'nhan-su:timesheet-approve',
  pnXem: 'nhan-su:annual-leave-read', pnLap: 'nhan-su:annual-leave-create', pnDuyet: 'nhan-su:annual-leave-approve',
  thXem: 'nhan-su:bonus-read', thLap: 'nhan-su:bonus-create', thDuyet: 'nhan-su:bonus-approve',
  // [2026-12-13 06:05 PM khanhtd] PHASE-044 — B9: quyền thuế TNCN — xem bảng kê / quyết toán, lập (cam kết, uỷ quyền, tính quyết toán), ghi sổ quyết toán (đóng góp)
  tncnXem: 'nhan-su:personal-income-tax-read', tncnLap: 'nhan-su:personal-income-tax-create', tncnDuyet: 'nhan-su:personal-income-tax-approve',
  nvViecXem: 'nhan-su:termination-read', nvViecLap: 'nhan-su:termination-create', nvViecDuyet: 'nhan-su:termination-approve',
  // [2026-12-14 05:35 PM khanhtd] PHASE-044 — B11: quyền duyệt / bỏ duyệt quỹ năng suất (đóng góp)
  nsXem: 'nhan-su:productivity-pay-read', nsLap: 'nhan-su:productivity-pay-create', nsDuyet: 'nhan-su:productivity-pay-approve',
  // [2026-12-16 09:32 AM khanhtd] PHASE-044 — G03: quyền duyệt đổi số tài khoản nhận lương (đóng góp)
  stkDuyet: 'nhan-su:bank-account-approve',
  // [2026-12-16 01:56 PM khanhtd] PHASE-044 — G02: quyền duyệt lệnh chi cấp 1 (kế toán trưởng), cấp 2 (chủ đơn vị / giám đốc tài chính) (đóng góp)
  lcDuyet: 'nhan-su:payment-order-approve', lcDuyet2: 'nhan-su:payment-order-approve-final',
  // [2026-12-16 03:19 PM khanhtd] PHASE-044 — G05: quyền khai đơn vị BHXH (mã đơn vị, cơ quan nhận, chi nhánh) (đóng góp)
  dvBhSua: 'nhan-su:insurance-unit-update',
  // [2026-12-17 11:40 AM khanhtd] PHASE-044 — G14 / NT-NS-002: quyền khai danh mục vùng lương, đợt trả lương (đóng góp)
  cdSua: 'nhan-su:setting-update',
} as const;

// [2026-12-09 10:50 AM khanhtd] PHASE-044 — B2 (S044-4): đoàn viên, cư trú, phụ cấp tính BHXH; xuất hàm dùng chung cho bảng lương (đóng góp)
const blocks = <T extends { level: string }>(f: T[]) => f.filter((x) => x.level === 'block');
const warns = (f: Finding[]) => f.filter((x) => x.level === 'warn');
export function throwIfBlocked(message: string, f: { level: string; title: string }[]) {
  const b = blocks(f);
  if (b.length) throw Errors.validation(b.length === 1 ? b[0]!.title : message, { findings: f });
}
export const oneBlock = (field: string, code: string, title: string) => Errors.validation(title, { findings: [{ field, code, title, level: 'block' }] });

export const vnToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

/** Phạm vi chi nhánh của người gọi giao với bộ lọc; null = mọi chi nhánh. */
// [2026-12-29 10:35 PM Nguyễn Văn Thủy] VFER-G3B — một chỗ tách tham số branchCodes ('A,B' → mảng; trống = null) thay 10 bản chép (đóng góp)
export const chiNhanhHoi = (branchCodes?: string): string[] | null => (branchCodes ? branchCodes.split(',').map((s) => s.trim()).filter(Boolean) : null);
export function scopeOf(ctx: ActionContext, asked: string[] | null): readonly string[] | null {
  const scope = ctx.branchScope;
  if (!scope) return asked;
  return asked ? asked.filter((b) => scope.includes(b)) : [...scope];
}
export function assertBranch(ctx: ActionContext, branch: string) {
  if (ctx.branchScope && !ctx.branchScope.includes(branch)) throw Errors.forbidden(`Không có quyền với nhân viên của chi nhánh ${branch}`);
}

/** Một tham số số của thư viện tại ngày `at`. Không có giá trị (thư viện tắt / chưa có khoảng hiệu lực) → chặn, không đoán. */
async function param(ctx: ActionContext, code: string, at: string, field: string): Promise<{ value: number; version: string }> {
  const r = await ctx.libraries.validate('vn.tham-so-phap-ly', code, { at, field: `nhan-su.hop-dong#${field}` });
  const v = r?.value;
  if (!r || typeof v !== 'number' || !Number.isFinite(v)) {
    throw oneBlock(field, 'NS_LIB_PARAM_MISSING', `Thư viện ${LIB} chưa có giá trị ${code} tại ngày ${at} — kiểm tra ở Kho thư viện (HT14)`);
  }
  return { value: v, version: r.library.version };
}

/** Lương tối thiểu bốn vùng tại ngày `at`; vùng nào thư viện chưa có thì null, chỗ dùng tự chặn. Gọi ngoài ctx.data.module. */
export async function regionWages(ctx: ActionContext, at: string): Promise<RegionWages> {
  return Promise.all(MIN_WAGE_PARAM.map((code) => param(ctx, code, at, 'wageRegion').then((x) => x.value, () => null)));
}

/** Tham số kiểm hợp đồng tại ngày bắt đầu + bản ghi căn cứ (lưu vào contracts.checks). */
async function contractParams(ctx: ActionContext, c: ContractIn, wageRegion: number): Promise<{ p: ContractParams; checks: Record<string, unknown> }> {
  const minCode = MIN_WAGE_PARAM[wageRegion - 1]!;
  const min = await param(ctx, minCode, c.startDate, 'baseSalary');
  const p: ContractParams = { minWage: min.value, holidays: await holidays(ctx) }; // [2026-12-24 04:30 PM khanhtd] PHASE-044 — E3: thử việc mức "khác" đếm ngày làm việc bỏ ngày lễ, Tết (đóng góp)
  const used: Record<string, number> = { [minCode]: min.value };
  if (c.kind === 'probation' && c.probationLevel) {
    const code = PROBATION_PARAM[c.probationLevel as ProbationLevel];
    p.probationMaxDays = (await param(ctx, code, c.startDate, 'endDate')).value;
    used[code] = p.probationMaxDays;
  }
  if (c.kind === 'fixed_term') {
    p.fixedTermMaxMonths = (await param(ctx, FIXED_TERM_PARAM, c.startDate, 'endDate')).value;
    used[FIXED_TERM_PARAM] = p.fixedTermMaxMonths;
  }
  return { p, checks: { library: LIB, libraryVersion: min.version, at: c.startDate, params: used } };
}

// ── Danh mục cho màn ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function danhMuc(ctx: ActionContext) {
  return ctx.data.module(async (tx) => {
    const all = await branches(tx);
    const scope = ctx.branchScope;
    return {
      branches: scope ? all.filter((b) => scope.includes(b.code)) : all,
      today: vnToday(),
      can: {
        nvLap: ctx.can(P.nvLap), nvSua: ctx.can(P.nvSua), hdLap: ctx.can(P.hdLap), hdDuyet: ctx.can(P.hdDuyet), hdHuy: ctx.can(P.hdHuy),
        blLap: ctx.can(P.blLap), blHuy: ctx.can(P.blHuy), blDuyet: ctx.can(P.blDuyet), blBoDuyet: ctx.can(P.blBoDuyet), baoMat: ctx.can(P.baoMat),
        chiLap: ctx.can(P.chiLap), chiHuy: ctx.can(P.chiHuy), ccLap: ctx.can(P.ccLap), ccDuyet: ctx.can(P.ccDuyet), pnLap: ctx.can(P.pnLap),
        thLap: ctx.can(P.thLap), thDuyet: ctx.can(P.thDuyet), tncnXem: ctx.can(P.tncnXem), tncnLap: ctx.can(P.tncnLap), tncnDuyet: ctx.can(P.tncnDuyet), allBranches: !ctx.branchScope, nvViecLap: ctx.can(P.nvViecLap), nvViecDuyet: ctx.can(P.nvViecDuyet),
        nsLap: ctx.can(P.nsLap), nsDuyet: ctx.can(P.nsDuyet), settings: ctx.can('settings:write'),
        dm04Write: ctx.can('catalog:write'),
      },
    };
  });
}

// ── Hồ sơ nhân viên ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function dsNhanVien(ctx: ActionContext, i: { q?: string; branchCodes?: string; active?: 'true' | 'false' | 'all' }) {
  const asked = chiNhanhHoi(i.branchCodes);
  return ctx.data.module(async (tx) => {
    const rows = await listEmployees(tx, { q: i.q, branches: scopeOf(ctx, asked), active: i.active === 'all' ? undefined : i.active !== 'false' });
    // Danh sách không trả CCCD / MST / tài khoản ngân hàng: chỉ màn chi tiết (một hồ sơ) mới có.
    const items = rows.map((r) => { const e = toEmployee(r); return { ...e, idNumber: null, personalTaxCode: null, socialInsuranceNo: null, bankAccount: null, birthDate: null }; });
    return { items, count: items.length };
  });
}

export async function chiTietNhanVien(ctx: ActionContext, id: string) {
  return ctx.data.module(async (tx) => {
    const r = await getEmployee(tx, id);
    if (!r) throw Errors.notFound(`hồ sơ nhân viên ${id}`);
    assertBranch(ctx, r.branch_code);
    const today = vnToday();
    const contracts = (await listContracts(tx, { employeeId: id, branches: null })).map((c) => ({ ...toContract(c), expiringSoon: expiringSoon({ status: c.status, endDate: c.end_date }, today) }));
    return { ...toEmployee(r), dependents: await dependentsOf(tx, id), contracts };
  });
}

export type SaveEmployeeInput = EmployeeIn & { id?: string; version?: number };

const clean = (s: string | null | undefined) => (s && s.trim() ? s.trim() : null);

// [2026-12-16 10:22 PM khanhtd] PHASE-044 — nhập Excel: tách thân hàm lưu thành hàm nhận tx để trình nhập chạy từng dòng trong SAVEPOINT (đóng góp)
export async function luuNhanVien(ctx: ActionContext, i: SaveEmployeeInput) {
  const wages = i.id ? await regionWages(ctx, vnToday()) : undefined;
  return ctx.data.module((tx) => luuNhanVienTx(ctx, tx, i, { wages }));
}

/** Thân của luuNhanVien trong giao dịch có sẵn. `dm04Sap`: mã chưa có ở DM04 vẫn cho qua (trình nhập chạy thử — màn thêm DM04 trước khi ghi thật). `wages`: lương tối thiểu các vùng, bắt buộc khi đổi vùng của hồ sơ đã có. */
export async function luuNhanVienTx(ctx: ActionContext, tx: Tx, i: SaveEmployeeInput, opt: { dm04Sap?: boolean; wages?: RegionWages } = {}) {
  const findings = checkEmployee(i, vnToday());
  throwIfBlocked('Hồ sơ nhân viên chưa đúng — xem các ô được đánh dấu', findings);
  assertBranch(ctx, i.branchCode);
  if (i.id && !ctx.can(P.nvSua)) throw Errors.forbidden('Cần quyền sửa hồ sơ nhân viên (nhan-su:employee-update)');
  {
    const v: EmployeeValues = {
      code: i.code.trim(), fullName: i.fullName.trim(), branchCode: i.branchCode.trim(), hireDate: i.hireDate, wageRegion: i.wageRegion,
      idNumber: clean(i.idNumber), personalTaxCode: clean(i.personalTaxCode), socialInsuranceNo: clean(i.socialInsuranceNo),
      bankAccount: clean(i.bankAccount), bankName: clean(i.bankName), status: i.status, note: (i.note ?? '').trim(),
      unionMember: i.unionMember ?? false, taxResident: i.taxResident ?? true, kind: i.kind ?? 'staff',
      costGroup: i.costGroup ?? 'admin', orgUnitCode: clean(i.orgUnitCode), confidential: i.confidential ?? false, partnerCode: clean(i.partnerCode),
      annualLeaveBase: i.annualLeaveBase ?? 12, birthDate: clean(i.birthDate), jobTitle: clean(i.jobTitle),
    };
    const allBranches = await branches(tx);
    if (!allBranches.some((b) => b.code === v.branchCode)) throw oneBlock('branchCode', 'NS_NV_BRANCH_UNKNOWN', `Không có chi nhánh ${v.branchCode} trong danh mục`);

    let id = i.id ?? null;
    let cur: Awaited<ReturnType<typeof getEmployee>> = null;
    if (id) {
      cur = await getEmployee(tx, id, true);
      if (!cur) throw Errors.notFound(`hồ sơ nhân viên ${id}`);
      assertBranch(ctx, cur.branch_code);
      if (i.birthDate === undefined) v.birthDate = cur.birth_date;
      if (i.jobTitle === undefined) v.jobTitle = cur.job_title;
      if (cur.code !== v.code) throw oneBlock('code', 'NS_NV_CODE_IMMUTABLE', `Không đổi mã nhân viên ${cur.code} — mã đã dùng trên sổ và Danh mục nhân viên`);
      if (i.version !== cur.row_version) throw Errors.conflict(`Hồ sơ ${cur.code} vừa được người khác sửa — tải lại rồi sửa tiếp`, { cause: 'version' });
      // [2026-12-18 12:04 PM khanhtd] PHASE-044 — G21 / NT-NS-011: hồ sơ đã có hợp đồng lao động không đổi sang cộng tác viên (đóng góp)
      if (v.kind === 'contractor' && cur.kind !== 'contractor' && (await listContracts(tx, { employeeId: id, branches: null })).some((c) => c.status !== 'cancelled')) {
        throw oneBlock('kind', 'NS_CTV_HAS_CONTRACT', `Hồ sơ ${cur.code} đã có hợp đồng lao động — không đổi sang cộng tác viên; lập hồ sơ cộng tác viên riêng nếu là người làm thuê ngoài`);
      }
    } else {
      const dm = await dm04(tx, v.code);
      if (!dm && !opt.dm04Sap) throw oneBlock('code', 'NS_NV_DM04_MISSING', `Mã ${v.code} chưa có trong Danh mục nhân viên (DM04) — thêm vào danh mục trước rồi lưu hồ sơ`);
      if (dm && !dm.isActive) throw oneBlock('code', 'NS_NV_DM04_INACTIVE', `Mã ${v.code} đang ngừng dùng ở Danh mục nhân viên (DM04)`);
      const dup = await employeeByCode(tx, v.code);
      if (dup) throw Errors.conflict(`Đã có hồ sơ nhân viên mã ${v.code} (${dup.full_name})`, { findings: [{ field: 'code', code: 'NS_NV_CODE_TAKEN', title: `Đã có hồ sơ mã ${v.code}`, level: 'block' }] });
    }
    // [2026-12-17 11:50 AM khanhtd] PHASE-044 — G14 / NT-NS-002: chọn mục danh mục vùng → vùng pháp lý theo mục (đóng góp)
    const zone = await resolveZone(tx, i.wageZoneCode, v.wageRegion, cur?.wage_zone_id ?? null);
    v.wageRegion = zone.region;
    if (cur && cur.wage_region !== zone.region) await assertRegionWage(tx, { employeeId: cur.id }, zone.region, opt.wages ?? [], vnToday(), 'wageRegion');
    const same = await sameIdentity(tx, id, v.idNumber, v.personalTaxCode);
    const idClash = same.find((s) => v.idNumber && s.id_number === v.idNumber);
    const taxClash = same.find((s) => v.personalTaxCode && s.personal_tax_code === v.personalTaxCode);
    const clash: Finding[] = [];
    if (idClash) clash.push({ field: 'idNumber', code: 'NS_NV_ID_TAKEN', title: `Số CCCD đã thuộc hồ sơ ${idClash.code} (${idClash.full_name})`, level: 'block' });
    if (taxClash) clash.push({ field: 'personalTaxCode', code: 'NS_NV_TAX_TAKEN', title: `MST cá nhân đã thuộc hồ sơ ${taxClash.code} (${taxClash.full_name})`, level: 'block' });
    if (clash.length) throw Errors.conflict(clash[0]!.title, { findings: clash });

    // [2026-12-16 09:32 AM khanhtd] PHASE-044 — G03: hồ sơ đã có — đổi số tài khoản / ngân hàng thành yêu cầu chờ duyệt, hồ sơ giữ số cũ (đóng góp)
    let bankChange: Awaited<ReturnType<typeof requestBankChange>> = null;
    if (cur) {
      bankChange = await requestBankChange(tx, ctx.tenant.id, cur, { account: v.bankAccount, bank: v.bankName }, ctx.actor.id);
      v.bankAccount = cur.bank_account; v.bankName = cur.bank_name;
    }
    if (id) {
      if (!(await updateEmployee(tx, id, i.version!, v, ctx.actor.id))) throw Errors.conflict(`Hồ sơ ${v.code} vừa được người khác sửa — tải lại rồi sửa tiếp`, { cause: 'version' });
    } else {
      id = await insertEmployee(tx, ctx.tenant.id, v, ctx.actor.id);
    }
    await setEmployeeZone(tx, id, zone.zoneId);
    await replaceDependents(tx, ctx.tenant.id, id, i.dependents, ctx.actor.id);

    // Người phụ thuộc đã được nhân viên khác đăng ký giảm trừ trùng tháng → cảnh báo (một người phụ thuộc chỉ giảm trừ cho một người / kỳ).
    const taxes = i.dependents.map((d) => clean(d.taxCode)).filter((x): x is string => !!x);
    const others = await dependentTaxClash(tx, id, taxes);
    i.dependents.forEach((d, k) => {
      const hit = others.find((o) => o.tax_code === clean(d.taxCode) && monthsOverlap(d, { fromMonth: o.from_month, toMonth: o.to_month }));
      if (hit) findings.push({ field: `dependents[${k}].taxCode`, code: 'NS_NPT_TAX_SHARED', title: `Người phụ thuộc dòng ${k + 1} đã được nhân viên ${hit.employee_code} đăng ký giảm trừ trùng thời gian`, level: 'warn' });
    });
    const saved = await getEmployee(tx, id);
    if (bankChange) findings.push({ field: 'bankAccount', code: 'NS_STK_SUBMITTED', title: `Số tài khoản mới chờ duyệt — hồ sơ giữ số cũ tới khi người khác duyệt (yêu cầu ${bankChange.id})`, level: 'warn' });
    return { employee: { ...toEmployee(saved!), dependents: await dependentsOf(tx, id) }, warnings: warns(findings), bankChange };
  }
}

export async function ngungNhanVien(ctx: ActionContext, i: { id: string; version: number; active: boolean }) {
  return ctx.data.module(async (tx) => {
    const cur = await getEmployee(tx, i.id, true);
    if (!cur) throw Errors.notFound(`hồ sơ nhân viên ${i.id}`);
    assertBranch(ctx, cur.branch_code);
    if (!(await setActive(tx, i.id, i.version, i.active, ctx.actor.id))) throw Errors.conflict(`Hồ sơ ${cur.code} vừa được người khác sửa — tải lại`, { cause: 'version' });
    // [2026-12-22 01:57 PM khanhtd] PHASE-044 — NT-NS-017: ngừng dùng → chờ thu hồi quyền + khoá từ hôm nay; dùng lại → chờ cấp lại (đóng góp)
    if (i.active) await khiDungLai(tx, i.id, ctx.actor.id);
    else await khiThoiLam(tx, i.id, vnToday(), ctx.actor.id);
    return toEmployee((await getEmployee(tx, i.id))!);
  });
}

// ── Hợp đồng lao động ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function dsHopDong(ctx: ActionContext, i: { employeeId?: string; status?: 'draft' | 'running' | 'terminated' | 'cancelled'; branchCodes?: string; q?: string }) {
  const asked = chiNhanhHoi(i.branchCodes);
  return ctx.data.module(async (tx) => {
    const today = vnToday();
    const items = (await listContracts(tx, { employeeId: i.employeeId, status: i.status, branches: scopeOf(ctx, asked), q: i.q }))
      .map((c) => ({ ...toContract(c), expiringSoon: expiringSoon({ status: c.status, endDate: c.end_date }, today) }));
    return { items, count: items.length };
  });
}

export type SaveContractInput = ContractIn & { id?: string; version?: number; employeeId: string; contractNo: string; note?: string };

// [2026-12-16 10:22 PM khanhtd] PHASE-044 — nhập Excel: tách thân hàm lưu thành hàm nhận tx để trình nhập chạy từng dòng trong SAVEPOINT (đóng góp)
export async function luuHopDong(ctx: ActionContext, i: SaveContractInput) {
  const prep = await chuanBiHopDong(ctx, i);
  return ctx.data.module((tx) => luuHopDongTx(ctx, tx, i, prep));
}

export type HopDongPrep = { region: number; p: ContractParams; checks: Record<string, unknown> };

/** Phần đọc NGOÀI ctx.data.module của luuHopDong: thư viện tham số pháp lý chỉ đọc được bằng vai trò API. */
export async function chuanBiHopDong(ctx: ActionContext, i: SaveContractInput): Promise<HopDongPrep> {
  throwIfBlocked('Hợp đồng chưa đúng — xem các ô được đánh dấu', checkContractShape(i));
  // Thư viện đọc NGOÀI ctx.data.module: trong khối, giao dịch chạy bằng vai trò mod_nhan_su_rw, không đọc được bảng cấu hình thư viện của Core.
  const region = await ctx.data.module(async (tx) => (await getEmployee(tx, i.employeeId))?.wage_region);
  if (region === undefined) throw oneBlock('employeeId', 'NS_HD_EMPLOYEE_UNKNOWN', `Không có hồ sơ nhân viên ${i.employeeId}`);
  return { region, ...(await contractParams(ctx, i, region)) };
}

/** Thân của luuHopDong trong giao dịch có sẵn. */
export async function luuHopDongTx(ctx: ActionContext, tx: Tx, i: SaveContractInput, { region, p, checks }: HopDongPrep) {
  {
    const emp = await getEmployee(tx, i.employeeId, true); // khoá hồ sơ: hai hợp đồng cùng nhân viên lưu / duyệt lần lượt
    if (!emp) throw oneBlock('employeeId', 'NS_HD_EMPLOYEE_UNKNOWN', `Không có hồ sơ nhân viên ${i.employeeId}`);
    if (emp.wage_region !== region) throw Errors.conflict(`Vùng lương của nhân viên ${emp.code} vừa đổi — tải lại rồi lưu`, { cause: 'version' });
    assertBranch(ctx, emp.branch_code);
    // [2026-12-18 12:04 PM khanhtd] PHASE-044 — G21 / NT-NS-011: cộng tác viên không có hợp đồng lao động (đóng góp)
    if (emp.kind === 'contractor') throw oneBlock('employeeId', 'NS_CTV_CONTRACT', `${emp.code} là hồ sơ cộng tác viên / thuê ngoài — không lập hợp đồng lao động; trả tiền qua bảng chi cộng tác viên (NSU19)`);
    if (!emp.is_active) throw oneBlock('employeeId', 'NS_HD_EMPLOYEE_INACTIVE', `Nhân viên ${emp.code} đang ngừng dùng — không lập hợp đồng mới`);
    const contractNo = i.contractNo.trim();
    if (i.id) {
      const cur = await getContract(tx, i.id, true);
      if (!cur) throw Errors.notFound(`hợp đồng ${i.id}`);
      const t = canTransit(cur.status, 'sua');
      if (!t.ok) throw Errors.conflict(t.why, { cause: 'state', status: cur.status });
      if (cur.employee_id !== i.employeeId) throw oneBlock('employeeId', 'NS_HD_EMPLOYEE_IMMUTABLE', 'Không đổi nhân viên của hợp đồng — huỷ bản nháp rồi lập hợp đồng mới');
      if (i.version !== cur.row_version) throw Errors.conflict(`Hợp đồng ${cur.contract_no} vừa được người khác sửa — tải lại rồi sửa tiếp`, { cause: 'version' });
    }
    if (await contractNoTaken(tx, contractNo, i.id ?? null)) {
      throw Errors.conflict(`Số hợp đồng ${contractNo} đã có`, { findings: [{ field: 'contractNo', code: 'NS_HD_NO_TAKEN', title: `Số hợp đồng ${contractNo} đã có`, level: 'block' }] });
    }
    const findings = checkContract(i, p, await otherContracts(tx, i.employeeId, i.id ?? null));
    throwIfBlocked('Hợp đồng chưa đúng luật lao động — xem các ô được đánh dấu', findings);
    const values = {
      employeeId: i.employeeId, contractNo, kind: i.kind, probationLevel: i.kind === 'probation' ? i.probationLevel ?? null : null, startDate: i.startDate,
      endDate: i.endDate || null, baseSalary: i.baseSalary, insAllowance: i.insAllowance ?? 0, insured: i.insured, note: (i.note ?? '').trim(), checks,
      salaryType: i.salaryType ?? 'gross', insSalary: i.salaryType === 'net' ? i.insSalary ?? null : null, // G20
    };
    let id = i.id ?? null;
    if (id) {
      if (!(await updateContract(tx, id, i.version!, values, ctx.actor.id))) throw Errors.conflict(`Hợp đồng ${contractNo} vừa được người khác sửa — tải lại`, { cause: 'version' });
    } else {
      id = await insertContract(tx, ctx.tenant.id, values, ctx.actor.id);
    }
    return { contract: toContract((await getContract(tx, id))!), warnings: warns(findings) };
  }
}

/** Duyệt: kiểm lại toàn bộ luật với tham số và hợp đồng khác tại thời điểm duyệt (bản nháp có thể đã cũ). */
export async function duyetHopDong(ctx: ActionContext, i: { id: string; version: number }) {
  const toIn = (r: { kind: ContractIn['kind']; probation_level: ContractIn['probationLevel']; start_date: string; end_date: string | null; base_salary: string; ins_allowance: string; insured: boolean; salary_type: 'gross' | 'net'; ins_salary: string | null }): ContractIn =>
    ({ kind: r.kind, probationLevel: r.probation_level, startDate: r.start_date, endDate: r.end_date, baseSalary: Number(r.base_salary), insAllowance: Number(r.ins_allowance), insured: r.insured,
      salaryType: r.salary_type, insSalary: r.ins_salary === null ? null : Number(r.ins_salary) }); // G20
  // Tham số thư viện lấy ngoài khối module (xem luuHopDong); trong khối khoá rồi kiểm lại bản nháp / vùng lương chưa đổi.
  const snap = await ctx.data.module(async (tx) => {
    const h = await getContract(tx, i.id);
    return h ? { c: h, region: (await getEmployee(tx, h.employee_id))?.wage_region ?? 1 } : null;
  });
  if (!snap) throw Errors.notFound(`hợp đồng ${i.id}`);
  const { p, checks } = await contractParams(ctx, toIn(snap.c), snap.region);
  return ctx.data.module(async (tx) => {
    const emp = await getEmployee(tx, snap.c.employee_id, true);
    const cur = await getContract(tx, i.id, true);
    if (!emp || !cur) throw Errors.notFound(`hợp đồng ${i.id}`);
    assertBranch(ctx, emp.branch_code);
    const t = canTransit(cur.status, 'duyet');
    if (!t.ok) throw Errors.conflict(t.why, { cause: 'state', status: cur.status });
    if (i.version !== cur.row_version || cur.row_version !== snap.c.row_version || emp.wage_region !== snap.region) {
      throw Errors.conflict(`Hợp đồng ${cur.contract_no} vừa được người khác sửa — tải lại rồi duyệt`, { cause: 'version' });
    }
    if (!emp.is_active) throw oneBlock('employeeId', 'NS_HD_EMPLOYEE_INACTIVE', `Nhân viên ${emp.code} đang ngừng dùng — không duyệt hợp đồng`);
    const c = toIn(cur);
    throwIfBlocked('Hợp đồng chưa đúng luật lao động — không duyệt được', checkContract(c, p, await otherContracts(tx, cur.employee_id, cur.id)));
    if (!(await setContractStatus(tx, i.id, i.version, { status: 'running', checks, approvedBy: ctx.actor.id }, ctx.actor.id))) {
      throw Errors.conflict(`Hợp đồng ${cur.contract_no} vừa được người khác sửa — tải lại`, { cause: 'version' });
    }
    return toContract((await getContract(tx, i.id))!);
  });
}

/** Huỷ bản nháp (draft → cancelled) hoặc chấm dứt hợp đồng đang hiệu lực (running → terminated, cần ngày chấm dứt). Lý do bắt buộc. */
export async function huyHopDong(ctx: ActionContext, i: { id: string; version: number; reason: string; endedOn?: string }) {
  return ctx.data.module(async (tx) => {
    const cur = await getContract(tx, i.id, true);
    if (!cur) throw Errors.notFound(`hợp đồng ${i.id}`);
    assertBranch(ctx, cur.branch_code);
    if (i.version !== cur.row_version) throw Errors.conflict(`Hợp đồng ${cur.contract_no} vừa được người khác sửa — tải lại`, { cause: 'version' });
    if (cur.status === 'draft') {
      await setContractStatus(tx, i.id, i.version, { status: 'cancelled', endedReason: i.reason }, ctx.actor.id);
    } else {
      const t = canTransit(cur.status, 'cham-dut');
      if (!t.ok) throw Errors.conflict(t.why, { cause: 'state', status: cur.status });
      if (!i.endedOn) throw oneBlock('endedOn', 'NS_HD_ENDED_ON_REQUIRED', 'Chấm dứt hợp đồng đang hiệu lực cần ngày chấm dứt');
      if (i.endedOn < cur.start_date) throw oneBlock('endedOn', 'NS_HD_ENDED_ON_ORDER', `Ngày chấm dứt trước ngày bắt đầu hợp đồng (${cur.start_date})`);
      await setContractStatus(tx, i.id, i.version, { status: 'terminated', endedOn: i.endedOn, endedReason: i.reason }, ctx.actor.id);
    }
    return toContract((await getContract(tx, i.id))!);
  });
}

/** Chi nhánh của bản ghi cho `branchOf` (Core so với phạm vi chi nhánh người gọi). */
export async function branchOfEmployee(tx: Tx, id: string): Promise<string | undefined> {
  return (await getEmployee(tx, id))?.branch_code;
}
export async function branchOfContract(tx: Tx, id: string): Promise<string | undefined> {
  return (await getContract(tx, id))?.branch_code;
}

/**
 * Action ghi khai ghế (SC-ACT-3, STD-ACT-11): chặn người không có ghế nào làm được việc này. Cùng khuôn module trace3 / tra-cuu:
 * nơi ghi theo mã chi nhánh vẫn do branchOf (hook quyen-chi-nhanh) giữ. Khoá API (cầu nối POS) không có ghế: lõi xét quyền cả đơn vị.
 */
export async function coGhe(ctx: ActionContext, permission: `${string}:${string}`): Promise<void> {
  if ((await workspaceWhere(ctx, permission, { branch: 'branch_id' })).empty) throw Errors.forbidden(`Bạn không có ghế nào làm được việc này (${permission})`);
}
