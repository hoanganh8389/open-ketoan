// @bizcity-layer K kernel/posting
// [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
// [2026-10-30 09:58 AM Johnny Chu - Chu Hoàng Anh] PHASE-002 — nhãn lớp @bizcity-layer, đồ thị phụ thuộc mốc, bản nháp API module-sdk.
// [2026-11-01 04:39 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — dời từ apps/api/src/modules/posting/rules/purchase.rule.ts sang packages/kernel (@bizcity/kernel, D010-7 chặng 3); import Platform qua @bizcity/platform
// [2026-11-10 02:00 PM Nguyễn Văn Thủy] PHASE-026 — gắn nhãn cặp (nghiệp vụ, hàng tặng, chương trình, hình thức) để áp bảng quy tắc định khoản (đóng góp)
// [2026-12-09 09:00 AM Nguyễn Văn Thủy] HT — TK kế toán chọn trên từng dòng (extra.lineAccounts: TK kho, TK công nợ, TK thuế — cột TK của lưới chứng từ mua) thắng TK gợi ý (đóng góp)
/**
 * Luật định khoản NHẬP MUA HÀNG và TRẢ HÀNG NHÀ CUNG CẤP.
 *
 * Nhập mua, với mỗi dòng hàng (lý do mặc định: nhập mua hàng):
 *   Tiền hàng : Nợ TK kho (1561…)        / Có TK phải trả NCC (3312…)   = tiền trước thuế (đã trừ chiết khấu)
 *               (lý do có tài khoản chi phí → mua thẳng vào chi phí: Nợ TK chi phí thay cho TK kho)
 *   Thuế      : Nợ TK thuế đầu vào (1331) / Có TK phải trả NCC           = tiền thuế của dòng
 * Trả tiền ngay (hình thức không phải ghi nợ): mỗi khoản một bút toán RIÊNG, loại chứng từ "thanh toán nhà cung cấp",
 * số = mã phiếu chi (như phiếu thanh toán NCC tách khỏi phiếu nhập):
 *   Nợ TK phải trả NCC / Có TK tiền của hình thức.
 *
 * Trả hàng nhà cung cấp là ảnh ngược: Nợ TK phải trả NCC / Có TK kho, Có TK thuế đầu vào;
 * nhà cung cấp trả lại tiền: Nợ TK tiền / Có TK phải trả NCC. Số tiền trong chứng từ là số DƯƠNG.
 *
 * Nhập mua không sinh dòng giá vốn: giá trị hàng nhập vào kho chính là tiền hàng.
 * Đối tượng (nhà cung cấp) gắn vào phía tài khoản phải trả.
 */
import type { PurchaseDocument, PurchaseReturnDocument } from '@ketoan/contracts';
import type { DraftLine } from '../../ledger/ledger.types.js';
import type { PostingPart } from './stock.rule.js';
import { EntryBuilder } from '../entry-builder.js';
import { lineTags, type RuleContext } from './sale.rule.js';

// [2026-11-15 12:00 AM Nguyễn Văn Thủy] HT — tài khoản chỉ theo Quy tắc hạch toán (loại kho → TK kho của quy tắc); phiếu không mang tài khoản (đóng góp)
export function buildPurchaseParts(doc: PurchaseDocument, ctx: RuleContext): PostingPart[] {
  const { resolver, partnerId } = ctx;
  const reason = resolver.reason(doc.reasonCode, 'purchase');
  const BIZ = 'purchase';
  const payable = resolver.counterOr(reason, 'payable', 'tài khoản phải trả nhà cung cấp');
  const b = new EntryBuilder();
  const chon = lineAccountsOf(doc.extra);

  for (const line of doc.lines) {
    const group = resolver.groupForSku(line.sku);
    // TK kho: TK theo loại kho của kho trên dòng → TK kho của quy tắc; kế toán chọn trên dòng thì lấy TK đã chọn.
    const wh = resolver.warehouseAccount(line.warehouseCode, doc.branchCode);
    const c = chon(line.lineKey);
    const tkKho = c.debit ? resolver.chosenAccount(c.debit, 'TK kho trên dòng') : wh ?? group.inventory_account;
    const tkNo = c.credit ? resolver.chosenAccount(c.credit, 'TK công nợ trên dòng') : payable;
    const tags = { ...lineTags(BIZ, doc.reasonCode, line), ...(wh ? { whDebit: true } : {}) };
    b.add({
      tags,
      part: 'goods',
      productSku: line.sku,
      debitAccount: tkKho,
      creditAccount: tkNo,
      amount: line.amountBeforeTax,
      creditPartnerId: partnerId,
      taxCode: line.taxCode,
      description: 'Nhập mua hàng',
    });
    b.add({
      tags,
      part: 'tax',
      productSku: line.sku,
      debitAccount: c.tax ? resolver.chosenAccount(c.tax, 'TK thuế GTGT trên dòng') : resolver.inputTaxAccount(line.taxCode, line.taxAmount, { date: doc.docDate, goodsAccount: tkKho }),
      creditAccount: tkNo,
      amount: line.taxAmount,
      creditPartnerId: partnerId,
      taxCode: line.taxCode,
      description: 'Thuế GTGT đầu vào',
    });
  }

  const parts: PostingPart[] = [{ lines: b.toLines() }];
  for (const pay of doc.payments) {
    const { account, isReceivable, partnerId: holder } = resolver.paymentAccount(pay.methodCode);
    if (isReceivable || !account) continue; // ghi nợ: để nguyên trên TK phải trả
    const p = new EntryBuilder();
    p.add({
      part: 'payment',
      debitAccount: payable,
      creditAccount: account,
      amount: pay.amount,
      debitPartnerId: partnerId,
      creditPartnerId: holder ?? partnerId,
      description: `Trả tiền nhà cung cấp (${pay.methodCode})`,
      tags: { biz: BIZ, reason: doc.reasonCode ?? null, method: pay.methodCode },
    });
    parts.push({ lines: p.toLines(), docNo: pay.reference || doc.docNo, description: `Trả tiền nhập mua ${doc.docNo}`, noInvoice: true, docType: 'supplier_payment' });
  }

  resolver.assertComplete();
  return parts;
}

/** TK kế toán chọn trên dòng: extra.lineAccounts[lineKey] = { debit, credit, tax }; dòng tách theo hoá đơn (khoá "<khoá>-2"…) dùng TK của dòng gốc. */
function lineAccountsOf(extra: unknown): (lineKey: string | undefined) => { debit?: string; credit?: string; tax?: string } {
  const m = (extra && typeof extra === 'object' ? (extra as { lineAccounts?: unknown }).lineAccounts : undefined) as Record<string, { debit?: unknown; credit?: unknown; tax?: unknown }> | undefined;
  if (!m || typeof m !== 'object') return () => ({});
  const s = (x: unknown) => (typeof x === 'string' && x ? x : undefined);
  return (k) => {
    const r = k ? m[k] ?? m[k.replace(/-\d+$/, '')] : undefined;
    return r ? { debit: s(r.debit), credit: s(r.credit), tax: s(r.tax) } : {};
  };
}

export function buildPurchaseReturnParts(doc: PurchaseReturnDocument, ctx: RuleContext): PostingPart[] {
  const { resolver, partnerId } = ctx;
  const reason = resolver.reason(doc.reasonCode, 'purchase_return');
  const BIZ = 'purchase_return';
  const payable = resolver.counterOr(reason, 'payable', 'tài khoản phải trả nhà cung cấp');
  const b = new EntryBuilder();
  const chon = lineAccountsOf(doc.extra);

  for (const line of doc.lines) {
    const group = resolver.groupForSku(line.sku);
    const wh = resolver.warehouseAccount(line.warehouseCode, doc.branchCode);
    const tags = lineTags(BIZ, doc.reasonCode, line);
    // Trả hàng: TK kho (Có), TK công nợ (Nợ), TK thuế (Có) kế toán chọn trên dòng thắng TK gợi ý.
    const c = chon(line.lineKey);
    const tkNo = c.credit ? resolver.chosenAccount(c.credit, 'TK công nợ trên dòng') : payable;
    b.add({
      tags: wh ? { ...tags, whCredit: true } : tags,
      part: 'goods',
      productSku: line.sku,
      debitAccount: tkNo,
      creditAccount: c.debit ? resolver.chosenAccount(c.debit, 'TK kho trên dòng') : wh ?? group.inventory_account,
      amount: Math.abs(line.amountBeforeTax),
      debitPartnerId: partnerId,
      taxCode: line.taxCode,
      description: 'Trả hàng nhà cung cấp',
    });
    b.add({
      tags,
      part: 'tax',
      productSku: line.sku,
      debitAccount: tkNo,
      creditAccount: c.tax ? resolver.chosenAccount(c.tax, 'TK thuế GTGT trên dòng') : resolver.inputTaxAccount(line.taxCode, line.taxAmount, { date: doc.docDate }),
      amount: Math.abs(line.taxAmount),
      debitPartnerId: partnerId,
      taxCode: line.taxCode,
      description: 'Giảm thuế GTGT đầu vào',
    });
  }

  const parts: PostingPart[] = [{ lines: b.toLines() }];
  for (const pay of doc.payments) {
    const { account, isReceivable, partnerId: holder } = resolver.paymentAccount(pay.methodCode);
    if (isReceivable || !account) continue;
    const p = new EntryBuilder();
    p.add({
      part: 'payment',
      debitAccount: account,
      creditAccount: payable,
      amount: Math.abs(pay.amount),
      debitPartnerId: holder ?? partnerId,
      creditPartnerId: partnerId,
      description: `Nhà cung cấp trả lại tiền (${pay.methodCode})`,
      tags: { biz: BIZ, reason: doc.reasonCode ?? null, method: pay.methodCode },
    });
    parts.push({ lines: p.toLines(), docNo: pay.reference || doc.docNo, description: `Nhà cung cấp trả lại tiền ${doc.docNo}`, noInvoice: true, docType: 'supplier_payment' });
  }

  resolver.assertComplete();
  return parts;
}
