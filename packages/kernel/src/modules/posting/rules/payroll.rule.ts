// @bizcity-layer K kernel/posting
// [2026-12-09 02:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-044 — K-030-3 B3: luật định khoản bảng lương (docType payroll) theo 00-MASTER-PLAN §5; tài khoản tra qua AccountResolver khoá payroll.*
/**
 * Luật định khoản BẢNG LƯƠNG (payroll). Module nhân sự gửi số tiền đã tính theo từng nhân viên; Kernel chọn tài khoản:
 *
 *   lương phải trả        Nợ payroll_expense_<costGroup>  / Có payroll_payable        (gross)
 *   BH người lao động     Nợ payroll_payable              / Có payroll_ins_<quỹ>     (bhxh, bhyt, bhtn)
 *   BH + KPCĐ doanh nghiệp Nợ payroll_expense_<costGroup> / Có payroll_ins_<quỹ>, payroll_kpcd
 *   thuế TNCN khấu trừ    Nợ payroll_payable              / Có payroll_pit
 *   tạm ứng trừ lương     Nợ payroll_payable              / Có payroll_advance
 *   khoản trừ khác        Nợ payroll_payable              / Có tài khoản Có của lý do (loại journal)
 *
 *   chiều nhân viên (dims.employee = mã DM04): phía payable; tạm ứng thì cả hai phía.
 *   chiều bộ phận (dims.department = orgUnitCode): phía chi phí, khi dòng có orgUnitCode.
 *   đối tượng (Q044-9): Có BH / BHTN / BHYT ← remitTo.insurance, Có KPCĐ ← remitTo.union, Có TNCN ← remitTo.tax, Có tạm ứng ←
 *   advancePartnerCode của dòng, Có khoản trừ khác ← otherDeductions[].partnerCode. Không có mã thì để trống; tài khoản bắt buộc đối tượng thì sổ cái từ chối (không đoán).
 *   một bút toán cho cả bảng; cặp trùng hoàn toàn (tài khoản + chiều) thì cộng dồn.
 *
 * Thiếu khoá → lỗi định khoản gộp (assertComplete), không đoán tài khoản. Số dư payable theo nhân viên sau bút toán = Σ net.
 */
import { fromCents, toCents, type PayrollDocument } from '@ketoan/contracts';
import { Errors } from '@bizcity/platform/core/errors';
import type { DraftLine } from '../../ledger/ledger.types.js';
import type { RuleContext } from './sale.rule.js';
import type { PostingPart } from './stock.rule.js';

const COST_LABEL: Record<PayrollDocument['lines'][number]['costGroup'], string> = {
  production: 'chi phí nhân công trực tiếp',
  production_overhead: 'chi phí sản xuất chung (nhân viên phân xưởng)',
  selling: 'chi phí bán hàng (nhân viên)',
  admin: 'chi phí quản lý (nhân viên)',
};

const INS_LABEL = { bhxh: 'BHXH phải nộp', bhyt: 'BHYT phải nộp', bhtn: 'BHTN phải nộp' } as const;

type Dims = Record<string, string>;

interface Pair { debit: string; credit: string; debitDims: Dims; creditDims: Dims; creditPartner: string | null; description: string; cents: number }

export function buildPayrollParts(doc: PayrollDocument, ctx: RuleContext): PostingPart[] {
  const r = ctx.resolver;
  const payable = r.defaultAccount('payroll_payable', 'tài khoản phải trả người lao động');
  const pit = r.defaultAccount('payroll_pit', 'tài khoản thuế TNCN phải nộp');
  const ins = {
    bhxh: r.defaultAccount('payroll_ins_bhxh', INS_LABEL.bhxh),
    bhyt: r.defaultAccount('payroll_ins_bhyt', INS_LABEL.bhyt),
    bhtn: r.defaultAccount('payroll_ins_bhtn', INS_LABEL.bhtn),
  };
  const needKpcd = doc.lines.some((l) => l.employerContrib.kpcd > 0);
  const kpcd = needKpcd ? r.defaultAccount('payroll_kpcd', 'tài khoản kinh phí công đoàn') : '';
  const needAdvance = doc.lines.some((l) => (l.advance ?? 0) > 0);
  const advance = needAdvance ? r.defaultAccount('payroll_advance', 'tài khoản tạm ứng') : '';
  const expense = new Map<string, string>();
  for (const g of new Set(doc.lines.map((l) => l.costGroup))) expense.set(g, r.defaultAccount(`payroll_expense_${g}`, COST_LABEL[g]));
  const otherCredit = new Map<string, string>();
  for (const code of new Set(doc.lines.flatMap((l) => (l.otherDeductions ?? []).map((d) => d.reasonCode)))) {
    const reason = r.reason(code, 'payroll');
    if (reason.kind !== 'journal') throw Errors.posting(`Lý do ${reason.code} là loại "${reason.kind}", khoản trừ lương cần lý do loại "journal" có tài khoản Có`);
    if (!reason.credit_account) throw Errors.posting(`Lý do ${reason.code} chưa khai tài khoản Có`);
    otherCredit.set(code, reason.credit_account);
  }
  r.assertComplete();
  // [2026-12-09 06:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-044 — K-030-3 B3 (Q044-9): đối tượng nhận khoản phải nộp / tạm ứng tra từ ctx.partners (postingService tra mã trước)
  const pid = (code: string | undefined) => (code ? ctx.partners?.get(code) ?? null : null);
  const remit = { insurance: pid(doc.remitTo?.insurance), union: pid(doc.remitTo?.union), tax: pid(doc.remitTo?.tax) };

  const pairs = new Map<string, Pair>();
  const add = (debit: string, credit: string, amount: number, debitDims: Dims, creditDims: Dims, description: string, creditPartner: string | null = null) => {
    const cents = toCents(amount);
    if (cents === 0) return;
    const key = [debit, credit, JSON.stringify(debitDims), JSON.stringify(creditDims), creditPartner ?? '', description].join('|');
    const cur = pairs.get(key);
    if (cur) cur.cents += cents;
    else pairs.set(key, { debit, credit, debitDims, creditDims, creditPartner, description, cents });
  };

  for (const l of doc.lines) {
    const emp: Dims = { employee: l.employeeCode };
    const cost: Dims = l.orgUnitCode ? { department: l.orgUnitCode } : {};
    const exp = expense.get(l.costGroup)!;
    add(exp, payable, l.gross, cost, emp, 'Lương phải trả');
    for (const f of ['bhxh', 'bhyt', 'bhtn'] as const) {
      add(payable, ins[f], l.employeeContrib[f], emp, {}, `${f.toUpperCase()} người lao động đóng`, remit.insurance);
      add(exp, ins[f], l.employerContrib[f], cost, {}, `${f.toUpperCase()} doanh nghiệp đóng`, remit.insurance);
    }
    add(exp, kpcd, l.employerContrib.kpcd, cost, {}, 'Kinh phí công đoàn', remit.union);
    add(payable, pit, l.pit, emp, {}, 'Thuế TNCN khấu trừ', remit.tax);
    add(payable, advance, l.advance ?? 0, emp, emp, 'Trừ tạm ứng', pid(l.advancePartnerCode));
    // [2026-12-11 11:35 AM khanhtd] PHASE-044 — B4: khoản trừ khác gắn đối tượng của dòng (partnerCode) vào dòng Có — 338x / 1388 của hệ thống tài khoản mẫu bắt buộc đối tượng (đóng góp, chờ Nhóm Lõi duyệt)
    for (const d of l.otherDeductions ?? []) add(payable, otherCredit.get(d.reasonCode)!, d.amount, emp, {}, `Khoản trừ ${d.reasonCode}`, pid(d.partnerCode));
  }

  const lines: DraftLine[] = [];
  let pairNo = 0;
  for (const p of pairs.values()) {
    pairNo += 1;
    const amount = fromCents(p.cents);
    const side = (accountCode: string, debit: number, credit: number, dims: Dims, partnerId: string | null = null): DraftLine => ({
      accountCode, debit, credit, pairNo, part: 'other', partnerId, description: p.description, ...(Object.keys(dims).length ? { dims } : {}),
    });
    lines.push(side(p.debit, amount, 0, p.debitDims), side(p.credit, 0, amount, p.creditDims, p.creditPartner));
  }
  return [{ lines }];
}
