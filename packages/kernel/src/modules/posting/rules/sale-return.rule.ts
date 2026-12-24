// @bizcity-layer K kernel/posting
// [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
// [2026-10-30 09:58 AM Johnny Chu - Chu Hoàng Anh] PHASE-002 — nhãn lớp @bizcity-layer, đồ thị phụ thuộc mốc, bản nháp API module-sdk.
// [2026-11-01 04:39 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — dời từ apps/api/src/modules/posting/rules/sale-return.rule.ts sang packages/kernel (@bizcity/kernel, D010-7 chặng 3); import Platform qua @bizcity/platform
// [2026-11-10 02:00 PM Nguyễn Văn Thủy] PHASE-026 — gắn nhãn cặp (nghiệp vụ, hàng tặng, chương trình, hình thức) để áp bảng quy tắc định khoản (đóng góp)
/**
 * Luật định khoản HÀNG BÁN TRẢ LẠI (kể cả hoá đơn điều chỉnh giảm).
 *
 * Với mỗi dòng hàng (lý do mặc định: nhập trả hàng bán):
 *   Giảm doanh thu: Nợ TK hàng bán trả lại (5213…) / Có TK đối ứng (131…)   = tiền trước thuế
 *   Giảm thuế     : Nợ TK thuế đầu ra (33311)      / Có TK đối ứng          = tiền thuế
 *   Nhập lại kho  : Nợ TK kho                      / Có TK giá vốn          = giá vốn (nếu có)
 * Trả tiền lại khách — mỗi khoản một bút toán RIÊNG như phiếu chi trả tiền hàng bán trả lại:
 *   Nợ TK của lý do trả tiền (CNBL: 131…) / Có TK tiền của hình thức;
 *   số chứng từ = số phiếu chi (reference), lý do = lý do có cờ default "sale_refund" (CNBL).
 *
 * Số tiền trong chứng từ là số DƯƠNG (số hàng trả); dấu do luật quyết định.
 */
import type { SaleReturnDocument } from '@ketoan/contracts';
import type { DraftLine } from '../../ledger/ledger.types.js';
import { EntryBuilder } from '../entry-builder.js';
import { lineTags, type RuleContext } from './sale.rule.js';
import type { PostingPart } from './stock.rule.js'; import { companySide, shopMoneyAccount } from '../company-receipt.js'; // [2026-12-20 11:56 AM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-21: 13681 gắn nơi nhận tiền, thêm phía công ty

export function buildSaleReturnParts(doc: SaleReturnDocument, ctx: RuleContext): PostingPart[] {
  const { resolver, partnerId } = ctx;
  const reason = resolver.reason(doc.reasonCode, 'sale_return');
  const counter = resolver.counterAccount(reason);
  const payReason = resolver.defaultReason('sale_refund');
  const parts: PostingPart[] = [{ lines: buildReturnGoods(doc, ctx, reason, counter) }];

  for (const pay of doc.payments) {
    // [2026-12-20 11:32 PM Johnny Chu - Chu Hoàng Anh] BL-03 — lần hoàn đã ghi ở phiếu chi trả khách: không ghi tiền lần nữa
    if (pay.collectionId && ctx.recordedCollections?.has(pay.collectionId)) continue;
    const { account, isReceivable, partnerId: holder } = resolver.paymentAccount(pay.methodCode);
    if (isReceivable || !account) continue;
    const b = new EntryBuilder(); const h = ctx.holders?.get(pay.methodCode);
    b.add({
      part: 'payment',
      debitAccount: counter,
      creditAccount: shopMoneyAccount(resolver, h, account),
      amount: Math.abs(pay.amount),
      debitPartnerId: partnerId,
      // Tài khoản của hình thức thanh toán: đối tượng nhận hộ nếu có, không thì khách (ví dụ voucher 1388).
      creditPartnerId: holder ?? partnerId,
      description: `Trả tiền khách (${pay.methodCode})`,
      tags: { biz: 'sale_return', reason: doc.reasonCode ?? null, method: pay.methodCode },
    });
    parts.push({
      lines: b.toLines(),
      docNo: pay.reference || doc.docNo,
      reasonCode: payReason?.code,
      description: `Trả tiền hàng bán trả lại ${doc.docNo}`,
      noInvoice: true,
      docType: 'customer_payment',
    });
    parts.push(...companySide(resolver, h, Math.abs(pay.amount), 'out', { docNo: pay.reference || doc.docNo, reasonCode: payReason?.code, noInvoice: true, docType: 'customer_payment' }));
  }

  resolver.assertComplete();
  return parts;
}

function buildReturnGoods(doc: SaleReturnDocument, ctx: RuleContext, reason: ReturnType<RuleContext['resolver']['reason']>, counter: string): DraftLine[] {
  const { resolver, partnerId } = ctx;
  const b = new EntryBuilder();
  for (const line of doc.lines) {
    const group = resolver.groupForSku(line.sku);
    const amount = Math.abs(line.amountBeforeTax);
    const tax = Math.abs(line.taxAmount);
    const tags = lineTags('sale_return', doc.reasonCode, line);
    b.add({
      tags,
      part: 'goods',
      productSku: line.sku,
      debitAccount: resolver.salesReturnAccount(reason, group),
      creditAccount: counter,
      amount,
      creditPartnerId: partnerId,
      taxCode: line.taxCode,
      description: 'Hàng bán bị trả lại',
    });
    b.add({
      tags,
      part: 'tax',
      productSku: line.sku,
      debitAccount: resolver.outputTaxAccount(line.taxCode, doc.docDate),
      creditAccount: counter,
      amount: tax,
      creditPartnerId: partnerId,
      taxCode: line.taxCode,
      description: 'Giảm thuế GTGT đầu ra',
    });
    // Giá vốn hàng trả KHÔNG ghi trên phiếu hoàn (22/10/2026) — vào phiếu giá vốn tháng; chỉ ghi khi nguồn gửi sẵn.
    if (line.cost !== undefined && line.cost !== 0) {
      const wh = resolver.warehouseAccount(line.warehouseCode, doc.branchCode);
      b.add({
        tags: wh ? { ...tags, whDebit: true } : tags,
        part: 'cogs',
        productSku: line.sku,
        debitAccount: wh ?? group.inventory_account,
        creditAccount: resolver.cogsAccount(reason, group, line.isGift),
        amount: Math.abs(line.cost),
        description: 'Nhập lại kho hàng trả',
      });
    }
  }
  return b.toLines();
}
