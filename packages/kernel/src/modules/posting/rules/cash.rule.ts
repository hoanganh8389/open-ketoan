// @bizcity-layer K kernel/posting
// [2026-12-24 05:01 AM Johnny Chu - Chu Hoàng Anh] KHUNG-ERP — duyệt S048-20 trả nợ nội bộ (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
// [2026-12-24 05:01 AM Nguyễn Văn Thủy] S048-20 — sửa chú thích cũ: tài khoản chuyển tiền khác đơn vị theo mục đích (cấp tiền / trả nợ), không theo lý do (đóng góp)
// [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
// [2026-10-30 09:58 AM Johnny Chu - Chu Hoàng Anh] PHASE-002 — nhãn lớp @bizcity-layer, đồ thị phụ thuộc mốc, bản nháp API module-sdk.
// [2026-11-01 04:39 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — dời từ apps/api/src/modules/posting/rules/cash.rule.ts sang packages/kernel (@bizcity/kernel, D010-7 chặng 3); import Platform qua @bizcity/platform
/**
 * Luật định khoản PHIẾU TIỀN. Tài khoản tiền mỗi phía lấy theo hình thức thanh toán (TM → 1111, CK → 112…).
 *
 * Chuyển tiền (lý do chi = reasonCode, lý do thu = toReasonCode; lý do có cờ postToLedger = false — CPCT, TPCT
 * chép từ HTsoft — coi như không chọn, dùng lý do mặc định "chuyển tiền giữa chi nhánh"):
 *   TK tiền mỗi phía: mã tài khoản ngân hàng (fromBankCode / toBankCode) → TK của ngân hàng; không có → theo hình thức.
 *   Khác chi nhánh — mỗi chi nhánh một bút toán; nơi CHUYỂN ghi ngay, nơi NHẬN ghi khi status = received:
 *     Qua tiền đang chuyển (cùng đơn vị hạch toán, mặc định):
 *       Nơi chuyển: Nợ 11319 (đối tượng nơi nhận) / Có TK tiền phía chuyển
 *       Nơi nhận:   Nợ TK tiền phía nhận / Có 11319 (đối tượng nơi chuyển)
 *     Khác đơn vị công nợ nội bộ — tài khoản theo MỤC ĐÍCH của phiếu (internalPurpose, PHASE-048 · 24 §2), không theo lý do:
 *       Cấp tiền (funding, hoặc không gửi — như trước):
 *         Nơi chuyển: Nợ 13681 phải thu nội bộ (nơi nhận) / Có TK tiền;  Nơi nhận: Nợ TK tiền / Có 33681 phải trả nội bộ (nơi chuyển)
 *       Trả nợ nội bộ đang có (settlement):
 *         Nơi chuyển: Nợ 33681 phải trả nội bộ (nơi nhận) / Có TK tiền;  Nơi nhận: Nợ TK tiền / Có 13681 phải thu nội bộ (nơi chuyển)
 *     Lý do chi / thu (kể cả TBNH "Thu tiền BH các CN khác") chỉ là nhãn, không đổi tài khoản (nghiệp vụ 24 §4). Cùng đơn vị: mục đích
 *     không đổi gì, vẫn qua tiền đang chuyển.
 *   Cùng chi nhánh (nộp tiền quỹ vào ngân hàng, rút tiền…): Nợ TK tiền phía nhận / Có TK tiền phía chuyển.
 *
 * Thu tiền khách hàng (lý do mặc định: thu tiền khách hàng; TK đối ứng = lý do.counter_account → "receivable"):
 *   Khoản trả cho công nợ cùng chi nhánh: Nợ TK tiền / Có TK phải thu (theo khách)
 *   THU HỘ công nợ của chi nhánh B, lập phiếu tại A:
 *     tại A: Nợ TK tiền            / Có TK phải trả nội bộ (33681, đối tượng chi nhánh B)
 *     tại B: Nợ TK phải thu nội bộ (13681, đối tượng chi nhánh A) / Có TK phải thu (theo khách)
 *   Thu thừa (tổng phiếu > tổng phân bổ): Nợ TK tiền / Có TK phải thu, tại chi nhánh lập phiếu.
 *
 * Trả tiền nhà cung cấp là ảnh đối xứng (TK đối ứng = lý do.counter_account → "payable"):
 *   cùng chi nhánh: Nợ TK phải trả (theo NCC) / Có TK tiền
 *   TRẢ HỘ cho B, lập phiếu tại A: tại A Nợ 13681 (chi nhánh B) / Có TK tiền; tại B Nợ TK phải trả (NCC) / Có 33681 (chi nhánh A)
 *   trả thừa: Nợ TK phải trả / Có TK tiền, tại chi nhánh lập phiếu (một lần).
 */
import type { CashTransferDocument, CustomerPaymentDocument, SupplierPaymentDocument } from '@ketoan/contracts';
import { Errors } from '@bizcity/platform/core/errors';
import { EntryBuilder } from '../entry-builder.js';
import type { RuleContext } from './sale.rule.js';
import type { PostingPart } from './stock.rule.js';
import { assertUnitResolved, internalTransferPair } from '../internal-unit.js'; import { companySide, shopMoneyAccount } from '../company-receipt.js'; // [2026-12-20 11:56 AM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-21: 13681 gắn nơi nhận tiền, thêm phía công ty
function cashAccount(ctx: RuleContext, methodCode: string): string {
  const { account, isReceivable } = ctx.resolver.paymentAccount(methodCode);
  if (isReceivable) throw Errors.posting(`Hình thức ${methodCode} là ghi nợ, không phải tiền: không dùng cho phiếu tiền`);
  return account;
}

export function buildCashTransferParts(doc: CashTransferDocument, ctx: RuleContext): PostingPart[] {
  const { resolver } = ctx;
  const b = ctx.stock;
  if (!b?.toBranchId) throw Errors.posting('Thiếu chi nhánh nhận của phiếu chuyển tiền');
  const from = doc.fromBankCode ? resolver.bankAccount(doc.fromBankCode) : cashAccount(ctx, doc.fromMethodCode);
  const to = doc.toBankCode ? resolver.bankAccount(doc.toBankCode) : cashAccount(ctx, doc.toMethodCode);
  const amount = Math.abs(doc.totals.total);
  // [2026-12-25 10:55 AM Johnny Chu - Chu Hoàng Anh] L1-13 — phí ngân hàng giữ lại khi tiền về (BL-18 / UAT43): nơi chuyển mất tiền về + phí, phí vào chi phí theo khoá bank_fee (không ghi số tài khoản trong mã)
  const fee = Math.abs(doc.fee ?? 0);
  const feeAccount = fee ? resolver.defaultAccount('bank_fee', 'tài khoản chi phí phí ngân hàng') : '';

  if (b.toBranchId === b.branchId) {
    resolver.assertComplete();
    const e = new EntryBuilder();
    if (from !== to) e.add({ part: 'payment', debitAccount: to, creditAccount: from, amount, description: 'Chuyển tiền nội bộ chi nhánh' }); // cùng tài khoản tiền: không có gì đổi chỗ trên sổ
    if (fee) e.add({ part: 'payment', debitAccount: feeAccount, creditAccount: from, amount: fee, description: 'Phí ngân hàng' });
    const lines = e.toLines();
    return lines.length ? [{ lines }] : [];
  }

  // [2026-11-15 05:01 PM Nguyễn Văn Thủy] HACH-TOAN — TK trung gian theo Quy tắc hạch toán, lý do không đổi tài khoản (đóng góp)
  // Cùng đơn vị hạch toán: qua tiền đang chuyển; khác đơn vị: phải thu nội bộ (nơi chuyển) / phải trả nội bộ (nơi nhận).
  // [2026-12-19 07:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — P0: chưa phân loại được đơn vị công nợ nội bộ (chính sách mapping) → không ghi bút toán suy đoán, sự việc chờ định khoản lại
  assertUnitResolved(b.unitDecision, doc.branchCode, doc.toBranchCode);
  // [2026-12-24 05:01 AM Nguyễn Văn Thủy] S048-20 — trả nợ nội bộ (internalPurpose = settlement): bên trả Nợ phải trả, bên nhận Có phải thu; không gửi = cấp tiền như cũ (đóng góp)
  const pair: [string, string] = b.sameAccountingUnit
    ? [resolver.defaultAccount('cash_in_transit', 'tài khoản tiền đang chuyển giữa các chi nhánh'), resolver.defaultAccount('cash_in_transit', 'tài khoản tiền đang chuyển giữa các chi nhánh')]
    : internalTransferPair(resolver, doc.internalPurpose);
  resolver.assertComplete();

  const parts: PostingPart[] = [
    { branchId: b.branchId, lines: new EntryBuilder().add({ part: 'payment', debitAccount: pair[0], creditAccount: from, amount: amount + fee, debitPartnerId: b.toBranchPartnerId, description: `Chuyển tiền cho ${doc.toBranchCode}` }).toLines() },
  ];
  if (doc.status === 'received') {
    parts.push({
      branchId: b.toBranchId,
      reasonCode: doc.toReasonCode || undefined,
      lines: (() => { // L1-13: phí ngân hàng ghi ở nơi nhận, cùng đối ứng với tiền về
        const e = new EntryBuilder().add({ part: 'payment', debitAccount: to, creditAccount: pair[1], amount, creditPartnerId: b.branchPartnerId, description: `Nhận tiền từ ${doc.branchCode}` });
        if (fee) e.add({ part: 'payment', debitAccount: feeAccount, creditAccount: pair[1], amount: fee, creditPartnerId: b.branchPartnerId, description: 'Phí ngân hàng' });
        return e.toLines();
      })(),
    });
  }
  return parts;
}

/** Thu tiền khách / trả tiền nhà cung cấp, kể cả thu hộ / trả hộ chi nhánh khác. */
export function buildPaymentParts(doc: CustomerPaymentDocument | SupplierPaymentDocument, ctx: RuleContext): PostingPart[] {
  const { resolver, partnerId } = ctx;
  const b = ctx.stock;
  if (!b) throw Errors.posting('Thiếu ngữ cảnh chi nhánh của phiếu');
  const customer = doc.docType === 'customer_payment';
  // receipt = tiền vào (thu tiền khách; nhà cung cấp trả lại tiền); ngược lại là tiền ra (trả NCC; chi trả tiền khách).
  const receipt = doc.direction ? doc.direction === 'in' : customer;
  const reason = resolver.reason(doc.reasonCode, doc.docType);
  const counter = customer ? resolver.counterAccount(reason) : resolver.counterOr(reason, 'payable', 'tài khoản phải trả nhà cung cấp');
  const what = customer ? (receipt ? 'Thu tiền khách hàng' : 'Chi trả tiền khách hàng') : receipt ? 'Nhà cung cấp trả lại tiền' : 'Trả tiền nhà cung cấp';
  const h = customer ? ctx.holders?.get(doc.methodCode) : undefined; const cash = shopMoneyAccount(resolver, h, cashAccount(ctx, doc.methodCode)); const cashPartner = h && !h.own ? h.partnerId : partnerId;
  const builders = new Map<string, EntryBuilder>();
  const at = (branchId: string) => {
    if (!builders.has(branchId)) builders.set(branchId, new EntryBuilder());
    return builders.get(branchId)!;
  };
  // [2026-11-10 02:00 PM Nguyễn Văn Thủy] PHASE-026 — nhãn chọn quy tắc định khoản của phiếu thu / chi (đóng góp)
  const tags = { biz: doc.docType, reason: doc.reasonCode ?? null, method: doc.methodCode };
  const sameBranch = (amount: number, description: string) =>
    receipt
      ? at(b.branchId).add({ tags, part: 'payment', debitAccount: cash, creditAccount: counter, amount, debitPartnerId: cashPartner, creditPartnerId: partnerId, description })
      : at(b.branchId).add({ tags, part: 'payment', debitAccount: counter, creditAccount: cash, amount, debitPartnerId: partnerId, creditPartnerId: cashPartner, description });

  let allocated = 0;
  for (const line of doc.lines) {
    allocated += line.amount;
    const target = line.branchCode ? b.refs?.get(line.branchCode) : undefined;
    if (!target || target.id === b.branchId) {
      sameBranch(line.amount, line.description ?? what);
      continue;
    }
    const ir = resolver.defaultAccount('internal_receivable', 'tài khoản phải thu nội bộ');
    const ip = resolver.defaultAccount('internal_payable', 'tài khoản phải trả nội bộ');
    if (receipt) {
      at(b.branchId).add({ part: 'payment', debitAccount: cash, creditAccount: ip, amount: line.amount, debitPartnerId: cashPartner, creditPartnerId: target.partnerId, description: `Thu hộ ${target.code}` });
      at(target.id).add({ part: 'payment', debitAccount: ir, creditAccount: counter, amount: line.amount, debitPartnerId: b.branchPartnerId, creditPartnerId: partnerId, description: `${b.branchCode} thu hộ` });
    } else {
      at(b.branchId).add({ part: 'payment', debitAccount: ir, creditAccount: cash, amount: line.amount, debitPartnerId: target.partnerId, creditPartnerId: cashPartner, description: `Trả hộ ${target.code}` });
      at(target.id).add({ part: 'payment', debitAccount: counter, creditAccount: ip, amount: line.amount, debitPartnerId: partnerId, creditPartnerId: b.branchPartnerId, description: `${b.branchCode} trả hộ` });
    }
  }
  const rest = doc.totals.total - allocated;
  if (rest > 0.004) sameBranch(rest, `${what}: phần chưa phân bổ, ghi vào công nợ ${customer ? 'khách' : 'nhà cung cấp'}`);

  const company = companySide(resolver, h, Math.max(doc.totals.total, allocated), receipt ? 'in' : 'out');
  resolver.assertComplete();
  return [...[...builders].map(([branchId, eb]) => ({ branchId, lines: eb.toLines() })), ...company];
}
