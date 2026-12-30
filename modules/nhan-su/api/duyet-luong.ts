/**
 * Duyệt, khoá và ghi sổ bảng lương (PHASE-044 B4, S044-6).
 *
 * Luồng: draft —gửi duyệt→ submitted —duyệt (1 hoặc 2 cấp)→ approved —ghi sổ→ posted —(chi đủ, B5)→ paid.
 *        submitted / approved —trả lại→ draft;  posted —bỏ ghi sổ→ draft (huỷ chứng từ trong sổ: đảo bút toán).
 * - Phân tách nhiệm vụ (D044-7, 00 §8.1): người tính lại lần cuối và người gửi duyệt không được duyệt; 2 cấp thì hai người duyệt khác nhau.
 * - Bảng đã gửi duyệt bị khoá: muốn sửa phải trả lại về nháp. Bảng đã ghi sổ chỉ sửa được bằng bỏ ghi sổ (khi chưa chi lương), tính lại,
 *   duyệt lại, ghi sổ lại — cùng docKey, phiên bản tăng (Kernel ghi phiên bản mới sau chứng từ đã huỷ).
 * - Ghi sổ: dựng chứng từ payroll (domain/so-sach.ts) rồi ctx.port(LEDGER).submit trong cùng giao dịch với đổi trạng thái; Kernel từ chối
 *   (khoá tài khoản thiếu, đối tượng thiếu, kỳ khoá) thì không gì được ghi.
 */
// [2026-12-11 09:40 AM khanhtd] PHASE-044 — B4 (S044-6): gửi duyệt, trả lại, duyệt có phân tách nhiệm vụ, ghi sổ, bỏ ghi sổ bảng lương (đóng góp)
// [2026-12-11 02:20 PM khanhtd] PHASE-044 — B8 (S044-10): dùng chung cho đợt thưởng; thuế tháng gộp phải còn đúng khi gửi duyệt; hoàn nhập 335 khi ghi sổ đợt thưởng (đóng góp)
// [2026-12-14 11:40 AM khanhtd] PHASE-044 — B10 (S044-12): dùng chung cho bảng quyết toán nghỉ việc (kind = termination) — mỗi nhân viên một phiếu kế toán (đóng góp)
import { Errors, type ActionContext } from '@bizcity/module-sdk';
import { LEDGER } from '@ketoan/ledger-port';
import { chiTietBangLuong } from './bang-luong.js';
import { liveTimesheet } from './store-cc.js';
import { approvalLevels, postingSettings, settingText, soCapDuyet } from './cai-dat.js';
import { buildPaymentDoc, buildPayrollDoc, checkPayrollDoc, checkPostingSettings, payrollDocKey, type LineResult } from './domain/so-sach.js';
import { BONUS_KINDS, bonusDocNo, bonusLineDocKey, buildBonusDocs, checkBonusPosting, releaseDocKey, releaseDue, sameMonthBasis, type MonthTax } from './domain/thuong.js';
import { accrualBalance } from './store-th.js';
import { buildTermDocs, checkTermPosting, termDocNo, termLineDocKey } from './domain/nghi-viec.js';
import { buildCtvDocs, checkCtvPosting, ctvDocNo, ctvLineDocKey, ctvRunDocKey } from './domain/chi-ctv.js';
import { periodEnd } from './domain/luong.js';
import { assertBranch, oneBlock, throwIfBlocked } from './service.js';
import { RUN_FLOW, planStep, runDoc, runSubject } from './quy-trinh.js';
import { dependentRuns, getRun, postingLines, priorTaxOf, runLines, setRunState, type RunKind, type RunRow, type Tx } from './store.js';
import { activePaymentCount } from './store-chi.js';
import { openOrderOf } from './store-lenh-chi.js';
import { approvedProdPay, openFund } from './store-ns.js';
import { PROD_ITEM } from './domain/nang-suat.js';
import { assertNotDeclared } from './to-khai.js';
import { benefitDocKey, benefitDocs } from './tra-thay.js';
import { benefitsOfRun, markBenefitsPosted, releaseBenefits } from './store-tt.js';
import { costSplitDocs, costSplitKeys } from './chia-luong.js';
import { cancelSplits, insertSplits } from './store-chia.js';

/** `kind` trống = bảng lương tháng; action đợt thưởng truyền 'bonus' (quyền nhan-su:thuong-*). */
type VersionIn = { id: string; version: number; kind?: RunKind };
type LedgerDoc = ReturnType<typeof buildPayrollDoc> | ReturnType<typeof buildBonusDocs>[number] | ReturnType<typeof buildTermDocs>[number];

/** Tên loại bảng trong câu báo. */
export const KIND_WORD: Record<RunKind, string> = { salary: 'bảng lương', bonus: 'đợt thưởng', termination: 'bảng quyết toán nghỉ việc', contractor: 'bảng chi cộng tác viên' };

/**
 * Đọc + khoá bảng, kiểm chi nhánh; lõi (Workflow, vòng đời ở modules/phan-quyen/permissions/nhan-su.json) quyết định chuyển `verb` có được không; rồi kiểm phiên bản.
 * Trả bước của lõi (đích, cấp vừa duyệt).
 */
// [2026-12-14 03:55 PM khanhtd] PHASE-044 — Framework-First: trạng thái / quyền / cấp duyệt / lý do do Workflow lõi quyết, bỏ danh sách trạng thái viết tay (đóng góp)
async function lockRun(ctx: ActionContext, tx: Tx, i: VersionIn, verb: string, o: { reason?: string; sodCode?: string } = {}) {
  const run = await getRun(tx, i.id, true);
  if (!run || run.kind !== (i.kind ?? 'salary')) throw Errors.notFound(`${KIND_WORD[i.kind ?? 'salary']} ${i.id}`);
  assertBranch(ctx, run.branch_code);
  const step = planStep(ctx, RUN_FLOW[run.kind], verb, runDoc(run), { subject: runSubject(run), ...o });
  if (i.version !== run.row_version) throw Errors.conflict(`Bảng lương kỳ ${run.period} vừa được người khác sửa — tải lại`, { cause: 'version' });
  return { run, step };
}

const stale = (run: RunRow) => Errors.conflict(`Bảng lương kỳ ${run.period} vừa được người khác sửa — tải lại`, { cause: 'version' });
/** Phân tách nhiệm vụ: FORBIDDEN (người này không có quyền với bước này của bảng này). Mã NS_BL_SOD nằm trong câu báo. */
const sod = (title: string) => Errors.forbidden(`${title} [NS_BL_SOD]`);

/**
 * Bảng công của kỳ (B6): chưa chốt thì không gửi duyệt; đã chốt lại / huỷ sau lần tính gần nhất thì phải tính lại.
 * Kỳ không có bảng công: công nhập tay như B2.
 */
// [2026-12-12 10:40 AM khanhtd] PHASE-044 — B6 (S044-8): chặn gửi duyệt khi bảng công chưa chốt hoặc đã đổi sau lần tính (đóng góp)
async function assertTimesheetCurrent(tx: Tx, run: RunRow) {
  const t = await liveTimesheet(tx, run.period, run.branch_code);
  if (t && t.status !== 'closed') {
    throw oneBlock('timesheet', 'NS_BL_TIMESHEET_OPEN', `Bảng công kỳ ${run.period} chi nhánh ${run.branch_code} chưa chốt — chốt công rồi tính lại bảng lương trước khi gửi duyệt`);
  }
  const used = run.timesheet_closed_at ? new Date(run.timesheet_closed_at).getTime() : null;
  const now = t?.closed_at ? new Date(t.closed_at).getTime() : null;
  if ((t?.id ?? null) !== run.timesheet_id || used !== now) {
    throw oneBlock('timesheet', 'NS_BL_TIMESHEET_STALE', `Bảng công kỳ ${run.period} đã chốt lại / đổi sau lần tính gần nhất — bấm Tính lại rồi gửi duyệt`);
  }
}

/**
 * Thuế tháng gộp (Q044-7, B8): bảng khác cùng kỳ vừa gửi duyệt / trả lại sau lần tính của bảng này thì thuế đã khấu trừ sai — tính lại.
 */
// [2026-12-11 02:20 PM khanhtd] PHASE-044 — B8: chặn gửi duyệt khi căn cứ thuế tháng đã đổi (đóng góp)
async function assertMonthTaxCurrent(tx: Tx, run: RunRow) {
  const lines = await runLines(tx, run.id);
  const prior = await priorTaxOf(tx, lines.map((l) => l.employee_id), run.period, run.id);
  // Vãng lai khấu trừ riêng từng lần chi, không gộp tháng (B9)
  const off = lines.find((l) => (l.result as { taxMethod?: string }).taxMethod !== 'casual' && !sameMonthBasis((l.result as { monthTax?: MonthTax }).monthTax, prior.get(l.employee_id) ?? { taxable: 0, insurance: 0, pit: 0, runs: [] }));
  if (off) {
    throw oneBlock('lines', 'NS_BL_TAX_STALE', `${off.employee_code} ${off.employee_name}: kỳ ${run.period} có bảng lương / đợt thưởng khác vừa gửi duyệt hoặc trả lại sau lần tính — bấm Tính lại để thuế tính trên tổng thu nhập của tháng`);
  }
}

/**
 * Lương năng suất (B11): quỹ của cửa hàng kỳ này còn nháp thì chưa gửi duyệt (thiếu đầu vào); số NANG_SUAT_CH trên dòng khác số chia của các
 * quỹ đã duyệt (quỹ vừa duyệt / bỏ duyệt sau lần tính) thì tính lại.
 */
// [2026-12-14 05:15 PM khanhtd] PHASE-044 — B11 (S044-13): chặn gửi duyệt bảng lương khi quỹ năng suất còn nháp hoặc đã đổi sau lần tính (đóng góp)
async function assertProdCurrent(tx: Tx, run: RunRow) {
  const open = await openFund(tx, run.period, run.branch_code);
  if (open?.status === 'draft') {
    throw oneBlock('prod', 'NS_BL_PROD_DRAFT', `Quỹ năng suất kỳ ${run.period} cửa hàng ${run.branch_code} còn nháp — duyệt hoặc huỷ quỹ (NSU13) rồi tính lại bảng lương`);
  }
  const lines = await runLines(tx, run.id);
  const want = await approvedProdPay(tx, run.period, lines.map((l) => l.employee_id));
  const off = lines.find((l) => {
    const items = ((l.inputs as { items?: { code: string; amount: number }[] } | null)?.items ?? []).filter((it) => it.code === PROD_ITEM);
    return items.reduce((a, it) => a + Number(it.amount), 0) !== (want.get(l.employee_id)?.amount ?? 0);
  });
  if (off) {
    throw oneBlock('lines', 'NS_BL_PROD_STALE', `${off.employee_code} ${off.employee_name}: quỹ năng suất kỳ ${run.period} vừa duyệt / bỏ duyệt sau lần tính — bấm Tính lại`);
  }
}

/** Bảng khác đã tính thuế tháng có cộng bảng này: trả lại / bỏ ghi sổ bảng này thì thuế của bảng kia sai — xử lý bảng kia trước. */
async function assertNoDependents(tx: Tx, run: RunRow, what: string) {
  const deps = await dependentRuns(tx, run.id);
  if (deps.length) {
    const names = deps.map((d) => (d.kind === 'salary' ? 'bảng lương tháng' : `${KIND_WORD[d.kind]} "${d.title}"`)).join(', ');
    throw Errors.conflict(`Không ${what} được: ${names} cùng kỳ ${run.period} đã tính thuế cộng cả bảng này — trả lại / bỏ ghi sổ ${deps.length > 1 ? 'các bảng đó' : 'bảng đó'} trước`,
      { findings: [{ code: 'NS_BL_TAX_DEPENDENT', title: `Có bảng khác cùng kỳ tính thuế dựa trên bảng này: ${names}`, level: 'block' }] });
  }
}

export async function guiDuyet(ctx: ActionContext, i: VersionIn) {
  const macDinh = await approvalLevels(ctx);
  await ctx.data.module(async (tx) => {
    const { run } = await lockRun(ctx, tx, i, 'gui-duyet');
    // [2026-12-30 01:50 AM Nguyễn Văn Thủy] TRINH-DUYET — số cấp theo chính sách chung của loại bảng, số tiền = thực lĩnh (đóng góp)
    const levels = await soCapDuyet(ctx, RUN_FLOW[run.kind].spec.type, { amount: Number((run.totals as { net?: number }).net ?? 0), branchCode: run.branch_code }, macDinh);
    if (!Number((run.totals as { count?: number }).count ?? 0)) throw Errors.validation('Bảng lương không có dòng nào — không gửi duyệt');
    if (run.kind === 'salary') { await assertTimesheetCurrent(tx, run); await assertProdCurrent(tx, run); }
    await assertMonthTaxCurrent(tx, run);
    const n = await setRunState(tx, run.id, i.version, ['draft'], {
      status: 'submitted', submitted_by: ctx.actor.id, submitted_at: 'now', approval_levels: levels, approved1_by: null, approved1_at: null, returned_reason: null,
    }, ctx.actor.id);
    if (!n) throw stale(run);
  });
  return chiTietBangLuong(ctx, i.id);
}

export async function traLai(ctx: ActionContext, i: VersionIn & { reason: string }) {
  await ctx.data.module(async (tx) => {
    const { run } = await lockRun(ctx, tx, i, 'tra-lai', { reason: i.reason });
    await assertNoDependents(tx, run, 'trả lại');
    const n = await setRunState(tx, run.id, i.version, ['submitted', 'approved'], {
      status: 'draft', returned_reason: i.reason, approved1_by: null, approved1_at: null, approved_by: null, approved_at: null,
    }, ctx.actor.id);
    if (!n) throw stale(run);
  });
  return chiTietBangLuong(ctx, i.id);
}

export async function duyetBangLuong(ctx: ActionContext, i: VersionIn) {
  await ctx.data.module(async (tx) => {
    // Lõi: trạng thái, quyền, số cấp (approval_levels), người tính lại lần cuối không được duyệt (sod → NS_BL_SOD).
    const { run, step } = await lockRun(ctx, tx, i, 'duyet', { sodCode: 'NS_BL_SOD' });
    const me = ctx.actor.id;
    // D044-7 rộng hơn sod của lõi (chỉ so người lập): người gửi duyệt và người duyệt cấp 1 cũng không được duyệt tiếp — obs-0005.
    if (me === run.submitted_by) throw sod('Bạn là người gửi duyệt bảng lương này — người khác phải duyệt (phân tách nhiệm vụ)');
    if (step.to === 'approved1') {
      if (!(await setRunState(tx, run.id, i.version, ['submitted'], { approved1_by: me, approved1_at: 'now' }, me))) throw stale(run);
      return;
    }
    if (me === run.approved1_by) throw sod('Bạn đã duyệt cấp 1 — người duyệt cấp 2 phải là người khác');
    if (!(await setRunState(tx, run.id, i.version, ['submitted'], { status: 'approved', approved_by: me, approved_at: 'now' }, me))) throw stale(run);
  });
  return chiTietBangLuong(ctx, i.id);
}

/**
 * Ghi sổ bảng đã duyệt: gửi chứng từ payroll (phiên bản = lần gửi trước + 1). Phần dữ liệu module chạy trong ctx.data.module (vai trò CSDL của
 * module); gọi sổ đứng ngoài khối đó nhưng cùng giao dịch của runtime — sổ từ chối thì cả action huỷ (mẫu modules/phieu-ban/api/order-service.ts).
 */
// [2026-12-11 02:40 PM khanhtd] PHASE-044 — B4: tách gọi sổ ra ngoài ctx.data.module (vai trò module không đọc được bảng nhân của trigger sổ) (đóng góp)
export async function ghiSo(ctx: ActionContext, i: VersionIn) {
  const settings = await postingSettings(ctx);
  const bonusSet = i.kind === 'bonus'
    ? { reasonBonus: await settingText(ctx, 'reasonBonus'), reasonBonusPit: await settingText(ctx, 'reasonBonusPit'), remitTax: settings.remitTax,
      release: await settingText(ctx, 'reasonRelease13'), partner335: await settingText(ctx, 'accrualPartner') }
    : null;
  const termSet = i.kind === 'termination'
    ? { reasonTermLeave: await settingText(ctx, 'reasonTermLeave'), reasonSeverance: await settingText(ctx, 'reasonSeverance'), reasonTermComp: await settingText(ctx, 'reasonTermComp'),
      reasonBonusPit: await settingText(ctx, 'reasonBonusPit'), reasonRecovery: settings.reasonRecovery, remitTax: settings.remitTax }
    : null;
  // [2026-12-18 12:07 PM khanhtd] PHASE-044 — G21 / NT-NS-011: bảng chi cộng tác viên — lý do chi phí, lý do thuế (trống = lý do thuế trên thưởng) (đóng góp)
  const ctvSet = i.kind === 'contractor'
    ? { reasonContractor: await settingText(ctx, 'reasonContractor'), reasonPit: (await settingText(ctx, 'reasonContractorPit')) ?? (await settingText(ctx, 'reasonBonusPit')), remitTax: settings.remitTax }
    : null;
  // [2026-12-17 03:04 PM khanhtd] PHASE-044 — G12 / NT-NS-006: bảng lương tháng gửi kèm phiếu trợ cấp BHXH trả thay của (kỳ, chi nhánh) (đóng góp)
  const benefitSet = (i.kind ?? 'salary') === 'salary' ? { reason: await settingText(ctx, 'reasonBhxhBenefit'), remitInsurance: settings.remitInsurance } : null;
  // [2026-12-18 03:47 PM khanhtd] PHASE-044 — G19 / NT-NS-013: bảng lương tháng gửi kèm cặp phiếu chuyển chi phí sang cửa hàng được hỗ trợ (đóng góp)
  const splitSet = (i.kind ?? 'salary') === 'salary' ? { reasonOut: await settingText(ctx, 'reasonCostSplitOut'), reasonIn: await settingText(ctx, 'reasonCostSplitIn'),
    reasonInsOut: await settingText(ctx, 'reasonCostSplitInsOut'), reasonInsIn: await settingText(ctx, 'reasonCostSplitInsIn') } : null;
  const { run, docs, release, benefits, splits } = await ctx.data.module(async (tx) => {
    const { run } = await lockRun(ctx, tx, i, 'ghi-so');
    const rows = await postingLines(tx, run.id);
    const version = run.ledger_version + 1;
    let docs: LedgerDoc[];
    if (ctvSet) {
      // [2026-12-21 08:20 PM khanhtd] PHASE-044 — G21 / NT-NS-011: lý do người lập chọn ở bảng thay lý do cài đặt (đóng góp)
      const set = { ...ctvSet, reasonContractor: run.reason_code ?? ctvSet.reasonContractor };
      const src = {
        runId: run.id, period: run.period, branchCode: run.branch_code, docDate: periodEnd(run.period), version, title: run.title ?? '',
        lines: rows.map((r) => ({ employeeId: r.employee_id, employeeCode: r.employee_code, employeeName: r.employee_name, gross: Number((r.result as { gross: number }).gross), pit: Number((r.result as { pit: number }).pit) })),
      };
      throwIfBlocked('Chưa khai đủ cài đặt ghi sổ bảng chi cộng tác viên — xem Cài đặt nhân sự – lương (NSU09)', checkCtvPosting(src, set));
      docs = buildCtvDocs(src, set);
    } else if (termSet) {
      // Quyết toán nghỉ việc: mỗi nhân viên một phiếu kế toán — phép, trợ cấp thôi việc, thuế, thiếu hụt, bồi thường (bản mô tả §11.4)
      type TermResult = { pit: number; recovery: number; otherDeductions: number; termination?: { leaveAmount: number; severancePaid: number } };
      const src = {
        runId: run.id, period: run.period, branchCode: run.branch_code, docDate: periodEnd(run.period), version,
        lines: rows.map((r) => {
          const x = r.result as unknown as TermResult;
          return { employeeId: r.employee_id, employeeCode: r.employee_code, employeeName: r.employee_name, leave: Number(x.termination?.leaveAmount ?? 0),
            severance: Number(x.termination?.severancePaid ?? 0), pit: Number(x.pit), recovery: Number(x.recovery), compensation: Number(x.otherDeductions) };
        }),
      };
      throwIfBlocked('Chưa khai đủ cài đặt ghi sổ quyết toán nghỉ việc — xem Cài đặt nhân sự – lương (NSU09)', checkTermPosting(src, termSet));
      docs = buildTermDocs(src, termSet);
    } else if (bonusSet) {
      // Đợt thưởng: mỗi nhân viên một phiếu kế toán (Kernel chỉ nhận một chứng từ payroll / chi nhánh × kỳ — Q044-2)
      const src = {
        runId: run.id, period: run.period, branchCode: run.branch_code, docDate: periodEnd(run.period), version, title: run.title ?? '', kindLabel: BONUS_KINDS[run.bonus_kind!],
        lines: rows.map((r) => ({ employeeId: r.employee_id, employeeCode: r.employee_code, employeeName: r.employee_name, gross: Number((r.result as { gross: number }).gross), pit: Number((r.result as { pit: number }).pit) })),
      };
      throwIfBlocked('Chưa khai đủ cài đặt ghi sổ đợt thưởng — xem Cài đặt nhân sự – lương (NSU09)', checkBonusPosting(src, bonusSet));
      docs = buildBonusDocs(src, bonusSet);
    } else {
      const src = {
        runId: run.id, period: run.period, branchCode: run.branch_code, docDate: periodEnd(run.period), version,
        lines: rows.map((r) => ({ employeeCode: r.employee_code, costGroup: r.cost_group, orgUnitCode: r.org_unit_code, partnerCode: r.partner_code, result: r.result as unknown as LineResult })),
      };
      throwIfBlocked('Chưa khai đủ cài đặt ghi sổ bảng lương — xem Cài đặt nhân sự – lương (NSU09)', checkPostingSettings(src, settings));
      const doc = buildPayrollDoc(src, settings);
      throwIfBlocked('Bảng lương lệch phép cộng — tính lại bảng', checkPayrollDoc(doc));
      docs = [doc];
    }
    const benefits = run.kind === 'salary' && benefitSet
      ? await benefitDocs(tx, run, new Set(rows.map((r) => r.employee_id)), benefitSet, periodEnd(run.period)) : { rows: [], docs: [] };
    const splits = run.kind === 'salary' && splitSet ? await costSplitDocs(tx, run, rows, splitSet, periodEnd(run.period)) : null;
    // Đợt lương 13 / thưởng Tết có năm hưởng: hoàn nhập toàn bộ số đã trích còn lại (Nợ 335 / Có chi phí) — bản mô tả §10.4 dòng 2
    let release: ReturnType<typeof buildPaymentDoc> | null = null;
    if (bonusSet && run.accrual_year) {
      const b = await accrualBalance(tx, run.branch_code, run.bonus_kind!, run.accrual_year, run.id);
      const due = releaseDue(b.accrued, b.released);
      if (due > 0) {
        if (!bonusSet.release) {
          throw oneBlock('settings.reasonRelease13', 'NS_TH_RELEASE_REASON', `Đã trích trước ${due} cho ${BONUS_KINDS[run.bonus_kind!]} năm ${run.accrual_year} mà chưa khai lý do hoàn nhập (Nợ 335 / Có chi phí lương) — khai ở Cài đặt nhân sự – lương (NSU09)`);
        }
        release = buildPaymentDoc({
          docKey: releaseDocKey(run.id), docNo: `HN-${bonusDocNo(run.period, run.branch_code, run.id)}`.slice(0, 64), branchCode: run.branch_code, payDate: periodEnd(run.period),
          reasonCode: bonusSet.release, amount: due, version: run.release_version + 1, partnerCode: bonusSet.partner335,
          description: `Hoàn nhập trích trước ${BONUS_KINDS[run.bonus_kind!]} năm ${run.accrual_year} khi ghi sổ đợt "${run.title}"`,
        });
      }
    }
    return { run, docs, release, benefits, splits };
  });
  const what = KIND_WORD[run.kind];
  let ledgerStatus: string | null = null;
  for (const doc of [...docs, ...(release ? [release] : []), ...benefits.docs, ...(splits?.docs ?? [])]) {
    if (doc.version > 1) {
      const st = await ctx.port(LEDGER).get(doc.docKey);
      if (st && st.status !== 'cancelled') throw Errors.conflict(`Chứng từ ${doc.docNo} trong sổ đang ở trạng thái "${st.status}" — chờ huỷ xong ở Trạm chứng từ (ACC14) rồi ghi sổ lại`);
    }
    const res = await ctx.port(LEDGER).submit(doc);
    if (res.status === 'error') {
      throw Errors.validation(`Sổ không nhận ${doc === release ? 'chứng từ hoàn nhập trích trước' : benefits.docs.includes(doc as never) ? 'phiếu trợ cấp BHXH trả thay' : splits?.docs.includes(doc as never) ? 'phiếu chuyển chi phí nhân viên luân chuyển' : what} (${doc.docNo}): ${res.error?.message ?? 'lỗi định khoản'} — sửa ở Quy tắc hạch toán (ACC41) / lý do (ACC18) / cài đặt rồi ghi sổ lại`,
        { findings: [{ code: res.error?.code ?? 'NS_SO_REJECTED', title: res.error?.message ?? `Sổ không nhận ${what}`, level: 'block' }] });
    }
    ledgerStatus ??= res.status;
  }
  await ctx.data.module(async (tx) => {
    const n = await setRunState(tx, run.id, i.version, ['approved'], {
      status: 'posted', doc_key: run.kind === 'bonus' ? `nhan-su:thuong:${run.id}` : run.kind === 'termination' ? `nhan-su:nghi-viec:${run.id}` : run.kind === 'contractor' ? ctvRunDocKey(run.id) : payrollDocKey(run.id),
      doc_no: run.kind === 'bonus' ? bonusDocNo(run.period, run.branch_code, run.id) : run.kind === 'termination' ? termDocNo(run.period, run.branch_code, run.id)
        : run.kind === 'contractor' ? ctvDocNo(run.period, run.branch_code, run.id) : docs[0]!.docNo,
      ledger_version: run.ledger_version + 1,
      ledger_status: ledgerStatus, posted_by: ctx.actor.id, posted_at: 'now',
      ...(release ? { release_amount: release.totals.total, release_doc_key: release.docKey, release_version: release.version } : { release_amount: 0 }),
    }, ctx.actor.id);
    if (!n) throw stale(run);
    if ((await markBenefitsPosted(tx, benefits.rows.map((b) => b.id), run.id)) !== benefits.rows.length) {
      throw Errors.conflict(`Trợ cấp BHXH trả thay kỳ ${run.period} vừa được người khác sửa — tải lại rồi ghi sổ`, { cause: 'version' });
    }
    if (splits) await insertSplits(tx, ctx.tenant.id, run.id, run.branch_code, splits.rows, splits.versions, ctx.actor.id);
  });
  return chiTietBangLuong(ctx, i.id);
}

/** Bỏ ghi sổ (bảng chưa chi lương): huỷ chứng từ trong sổ (đảo bút toán; chế độ chờ duyệt → chờ huỷ ở ACC14), bảng về nháp. */
export async function boGhiSo(ctx: ActionContext, i: VersionIn & { reason: string }) {
  const { run, keys } = await ctx.data.module(async (tx) => {
    const { run } = await lockRun(ctx, tx, i, 'bo-ghi-so', { reason: i.reason });
    await assertNoDependents(tx, run, 'bỏ ghi sổ');
    // [2026-12-16 04:17 PM khanhtd] PHASE-044 — G08: quý đã nộp tờ khai 05/KK-TNCN thì không bỏ ghi sổ (đóng góp)
    await assertNotDeclared(tx, run.period);
    // [2026-12-16 01:56 PM khanhtd] PHASE-044 — G02: bảng còn lệnh chi chưa chuyển thì không bỏ ghi sổ (đóng góp)
    const order = await openOrderOf(tx, run.id);
    if (order) throw oneBlock('id', 'NS_LC_OPEN', `Bảng lương kỳ ${run.period} đang có lệnh chi ${order.doc_no} chưa chuyển — huỷ / trả lại lệnh đó trước`);
    const paid = await activePaymentCount(tx, run.id);
    if (paid) {
      throw Errors.conflict(`${KIND_WORD[run.kind].replace(/^./, (c) => c.toUpperCase())} kỳ ${run.period} đã có ${paid} phiếu chi / nộp — huỷ các phiếu đó trước, hoặc điều chỉnh ở kỳ sau bằng truy lĩnh / truy thu`,
        { findings: [{ code: 'NS_BL_HAS_PAYMENTS', title: 'Bảng đã có phiếu chi / nộp', level: 'block' }] });
    }
    const lines = run.kind === 'salary' ? [] : await postingLines(tx, run.id);
    const keys = run.kind === 'bonus' ? lines.map((l) => bonusLineDocKey(run.id, l.employee_id))
      : run.kind === 'termination' ? lines.map((l) => termLineDocKey(run.id, l.employee_id))
      : run.kind === 'contractor' ? lines.map((l) => ctvLineDocKey(run.id, l.employee_id)) : [run.doc_key!];
    // [2026-12-17 03:04 PM khanhtd] PHASE-044 — G12 / NT-NS-006: bỏ ghi sổ bảng lương tháng huỷ luôn phiếu trợ cấp BHXH trả thay đã gửi kèm (đóng góp)
    if (run.kind === 'salary') keys.push(...(await benefitsOfRun(tx, run.id)).map((b) => benefitDocKey(b.id)));
    // [2026-12-18 03:47 PM khanhtd] PHASE-044 — G19 / NT-NS-013: huỷ luôn cặp phiếu chuyển chi phí nhân viên luân chuyển (đóng góp)
    if (run.kind === 'salary') keys.push(...(await costSplitKeys(tx, run.id)));
    return { run, keys };
  });
  let state = run.ledger_status;
  for (const key of keys) {
    const res = await ctx.port(LEDGER).cancel(key, i.reason);
    state = res.cancelled ? 'cancelled' : res.requested ? 'cancel_requested' : state;
  }
  if (Number(run.release_amount) > 0 && run.release_doc_key) await ctx.port(LEDGER).cancel(run.release_doc_key, i.reason);
  await ctx.data.module(async (tx) => {
    const n = await setRunState(tx, run.id, i.version, ['posted'], {
      status: 'draft', returned_reason: i.reason, release_amount: 0, ledger_status: state,
      approved1_by: null, approved1_at: null, approved_by: null, approved_at: null, submitted_by: null, submitted_at: null,
    }, ctx.actor.id);
    if (!n) throw stale(run);
    if (run.kind === 'salary') { await releaseBenefits(tx, run.id); await cancelSplits(tx, run.id); }
  });
  return chiTietBangLuong(ctx, i.id);
}
