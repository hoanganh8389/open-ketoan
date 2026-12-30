// @bizcity-layer K kernel/posting
// [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
// [2026-10-30 09:58 AM Johnny Chu - Chu Hoàng Anh] PHASE-002 — nhãn lớp @bizcity-layer, đồ thị phụ thuộc mốc, bản nháp API module-sdk.
// [2026-11-01 04:39 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — dời từ apps/api/src/modules/posting/rules/sale.rule.ts sang packages/kernel (@bizcity/kernel, D010-7 chặng 3); import Platform qua @bizcity/platform
// [2026-11-10 02:00 PM Nguyễn Văn Thủy] PHASE-026 — gắn nhãn cặp (nghiệp vụ, hàng tặng, chương trình, hình thức) để áp bảng quy tắc định khoản (đóng góp)
/**
 * Luật định khoản HOÁ ĐƠN BÁN HÀNG.
 *
 * Với mỗi dòng hàng (lý do mặc định: xuất bán):
 *   Tiền hàng : Nợ TK đối ứng (131…)       / Có TK doanh thu      = tiền trước thuế (đã trừ chiết khấu)
 *   Thuế      : Nợ TK đối ứng              / Có TK thuế đầu ra    = tiền thuế của dòng
 *   Giá vốn   : Nợ TK giá vốn (hoặc CP KM) / Có TK kho            = giá vốn của dòng; chưa có thì ghi sẵn số 0
 *               (dòng chờ giá vốn), tính giá vốn cuối tháng ghi đè số tiền — không đảo bút toán
 * Với mỗi khoản thanh toán (không phải ghi nợ) — một bút toán RIÊNG như phiếu thu tiền khách:
 *   Thu tiền  : Nợ TK tiền của hình thức   / Có TK của lý do thu (TTBHK: 131…) = số tiền
 *   số chứng từ = số phiếu thu (reference), lý do = lý do thu mặc định.
 *
 * Lý do có cờ costAtSalePrice (bán cho chi nhánh khác — XCN): giá vốn ghi ngay, bằng TIỀN HÀNG (giá bán),
 * và không tính vào đơn giá vốn bình quân của tháng.
 *
 * Chiết khấu không ghi riêng (đã trừ trong tiền hàng). Dòng tiền âm tự đổi bên.
 * Đối tượng gắn vào phía TK đối ứng (công nợ).
 */
import type { SaleDocument } from '@ketoan/contracts';
import type { DraftLine } from '../../ledger/ledger.types.js';
import type { AccountResolver } from '../account-resolver.js';
import { EntryBuilder } from '../entry-builder.js';
import type { PostingPart } from './stock.rule.js'; import { companySide, shopMoneyAccount } from '../company-receipt.js'; // [2026-12-20 11:56 AM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-21: 13681 gắn nơi nhận tiền, thêm phía công ty
import type { RuleTags } from '../pair-tags.js';

/** Nhãn của các cặp sinh từ một dòng hàng: nghiệp vụ, lý do chứng từ, hàng tặng, chương trình của dòng (policyRef). */
export function lineTags(biz: string, reasonCode: string | undefined, line: { isGift?: boolean; policyRef?: { key: string } }): RuleTags {
  return { biz, reason: reasonCode ?? null, gift: Boolean(line.isGift), program: line.policyRef?.key ?? null };
}

// [2026-12-18 03:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-133: TK chọn trên dòng phiếu bán — extra.lineAccounts[lineKey] = { discount, discountAmount, cogs } (chương trình khuyến mại hạch toán thủ công);
//   dòng tách lô của máy bán (khoá "<khoá>~2") / tách hoá đơn ("<khoá>-2") dùng TK của dòng gốc (đóng góp)
// [2026-12-24 10:05 PM Nguyễn Văn Thủy] BAN-BUON — chứng từ Bán buôn (BH32): TK trên dòng (phải thu, doanh thu, giá vốn) → TK của lý do bán buôn (ACC41 › Hoá đơn bán buôn) → TK chung; cả nhánh bán nội bộ (đóng góp; Thủy được giao sửa lõi)
export type SaleLineAccounts = { discount?: string; discountAmount?: number; cogs?: string; debit?: string; revenue?: string };
export function saleLineAccountsOf(extra: unknown): (lineKey: string | undefined) => SaleLineAccounts {
  const m = (extra && typeof extra === 'object' ? (extra as { lineAccounts?: unknown }).lineAccounts : undefined) as Record<string, Record<string, unknown>> | undefined;
  if (!m || typeof m !== 'object') return () => ({});
  const s = (x: unknown) => (typeof x === 'string' && x.trim() ? x.trim() : undefined);
  return (k) => {
    const r = k ? m[k] ?? m[k.replace(/[~-]\d+$/, '')] : undefined;
    if (!r || typeof r !== 'object') return {};
    const amt = Number(r.discountAmount);
    return { discount: s(r.discount), cogs: s(r.cogs), debit: s(r.debit), revenue: s(r.revenue), ...(Number.isFinite(amt) && amt >= 0 ? { discountAmount: amt } : {}) };
  };
}

export interface RuleContext {
  resolver: AccountResolver;
  partnerId: string | null;
  /** Ngữ cảnh phiếu kho (chuyển kho, điều chỉnh kho). */
  stock?: StockContext;
  // [2026-11-02 08:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-011 — 3.15: đối tượng theo dòng của manual_journal
  /** Phiếu kế toán module lập (manual_journal): mã đối tượng của dòng → id (postingService tra trước). */
  partners?: Map<string, string>; recordedCollections?: ReadonlySet<string>; // [2026-12-21 11:45 AM Johnny Chu - Chu Hoàng Anh] BL-03 — lần thu / hoàn đã ghi tiền ở chứng từ khác: không sinh dòng tiền
}

export interface BranchRef {
  id: string;
  code: string;
  /** Đối tượng đại diện cho chi nhánh. */
  partnerId: string;
}

/** Ngữ cảnh chi nhánh của chứng từ liên quan nhiều chi nhánh (chuyển kho, chuyển tiền, thu hộ, trả hộ). */
export interface StockContext {
  branchId: string;
  branchCode: string;
  /** Đối tượng đại diện cho chi nhánh (dùng trên tài khoản nội bộ theo dõi đối tượng). */
  branchPartnerId: string;
  toBranchId?: string;
  toBranchPartnerId?: string;
  /** Hai chi nhánh cùng đơn vị hạch toán. */
  sameAccountingUnit?: boolean;
  /** Các chi nhánh khác được nhắc trên chứng từ, theo mã (thu hộ, trả hộ). */
  refs?: Map<string, BranchRef>;
}

/**
 * Hoá đơn bán → các phần bút toán: một bút toán hàng (tiền hàng, thuế, giá vốn; lý do xuất của hoá đơn) và
 * mỗi khoản thu tiền một bút toán riêng như phiếu thu tiền khách: số chứng từ = số phiếu thu, lý do = lý do thu
 * mặc định (TTBHK), Có tài khoản ngầm định của lý do thu (không có thì tài khoản đối ứng của hoá đơn).
 */
export function buildSaleParts(doc: SaleDocument, ctx: RuleContext): PostingPart[] {
  const { resolver, partnerId } = ctx;
  const reason = resolver.reason(doc.reasonCode, 'sale');
  // [2026-11-15 05:01 PM Nguyễn Văn Thủy] HACH-TOAN — bán nội bộ cho chi nhánh khác (lý do có cờ giá vốn theo giá bán): công nợ / doanh thu / giá vốn nội bộ của quy tắc (đóng góp)
  const internal = Boolean((reason.flags as Record<string, unknown> | null)?.costAtSalePrice);
  const counter = resolver.reasonAccount(reason, 'counter_account') ?? (internal ? resolver.defaultAccount('internal_receivable_goods', 'tài khoản phải thu nội bộ hàng') : resolver.counterAccount(reason)); // BAN-BUON: TK phải thu của lý do bán buôn trước
  const payReason = resolver.defaultReason('receipt');
  const parts: PostingPart[] = [{ lines: buildSaleGoods(doc, ctx, reason, counter) }];
  for (const pay of doc.payments) {
    // [2026-12-20 11:32 PM Johnny Chu - Chu Hoàng Anh] BL-03 — lần thu đã ghi tiền ở phiếu thu: không sinh dòng tiền lẫn phần công ty đi kèm
    if (pay.collectionId && ctx.recordedCollections?.has(pay.collectionId)) continue;
    const { account, isReceivable, partnerId: holder } = resolver.paymentAccount(pay.methodCode);
    if (isReceivable || !account) continue; // ghi nợ: để nguyên trên TK đối ứng
    const b = new EntryBuilder(); const h = ctx.holders?.get(pay.methodCode);
    b.add({
      part: 'payment',
      debitAccount: shopMoneyAccount(resolver, h, account),
      creditAccount: counter,
      amount: pay.amount,
      // Phía tài khoản tiền: đối tượng nhận hộ của hình thức (QR, thẻ vào tài khoản công ty → 13681 chi tiết công ty),
      // không có thì gắn khách (ví dụ voucher ghi vào 1388). Tài khoản không theo dõi đối tượng thì sổ số dư bỏ qua.
      debitPartnerId: holder ?? partnerId,
      creditPartnerId: partnerId,
      description: `Thu tiền (${pay.methodCode})`,
      tags: { biz: 'sale', reason: doc.reasonCode ?? null, method: pay.methodCode },
    });
    parts.push({
      lines: b.toLines(),
      docNo: pay.reference || doc.docNo,
      reasonCode: payReason?.code,
      description: `Thu tiền bán hàng ${doc.docNo}`,
      noInvoice: true,
      docType: 'customer_payment',
    });
    parts.push(...companySide(resolver, h, pay.amount, 'in', { docNo: pay.reference || doc.docNo, reasonCode: payReason?.code, noInvoice: true, docType: 'customer_payment' }));
  }
  resolver.assertComplete();
  return parts;
}

function buildSaleGoods(doc: SaleDocument, ctx: RuleContext, reason: ReturnType<RuleContext['resolver']['reason']>, counter: string): DraftLine[] {
  const { resolver, partnerId } = ctx;
  const atSalePrice = Boolean((reason.flags as Record<string, unknown> | null)?.costAtSalePrice);
  const b = new EntryBuilder();

  // [2026-12-15 12:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-125: phiếu số đuôi Z (không hoá đơn) thuế 0 → không sinh cặp thuế 0 đồng (không dòng 33311) (đóng góp)
  const khongHoaDon = doc.docNo.endsWith('Z');
  const chon = saleLineAccountsOf(doc.extra);
  for (const line of doc.lines) {
    const group = resolver.groupForSku(line.sku);
    const tags = lineTags('sale', doc.reasonCode, line);
    const la = chon(line.lineKey);
    // BAN-BUON: TK sửa trên dòng → TK của lý do bán buôn → TK chung (nội bộ / thường)
    const lineCounter = la.debit ? resolver.chosenAccount(la.debit, 'TK phải thu trên dòng') : counter;
    const revenue = la.revenue ? resolver.chosenAccount(la.revenue, 'TK doanh thu trên dòng') : resolver.reasonAccount(reason, 'revenue_account')
      ?? (atSalePrice ? resolver.defaultAccount('internal_revenue', 'tài khoản doanh thu bán hàng nội bộ') : resolver.revenueAccount(reason, group));
    b.add({
      tags,
      part: 'goods',
      productSku: line.sku,
      debitAccount: lineCounter,
      creditAccount: revenue,
      amount: line.amountBeforeTax,
      debitPartnerId: partnerId,
      taxCode: line.taxCode,
      description: 'Doanh thu bán hàng',
    });
    // [2026-12-18 03:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-133: chương trình khuyến mại hạch toán thủ công (BH18) — phần giảm của chương trình ghi riêng Nợ TK giảm giá đã chọn / Có doanh thu
    //   (doanh thu theo giá trước giảm); phải thu không đổi. Không chọn TK → như cũ, giảm trừ thẳng trong doanh thu (đóng góp)
    const giam = la.discount && line.discount > 0 ? Math.min(line.discount, la.discountAmount ?? line.discount) : 0;
    if (giam > 0 && !atSalePrice) b.add({
      tags: { ...tags, discount: true },
      part: 'goods',
      productSku: line.sku,
      debitAccount: resolver.chosenAccount(la.discount!, 'TK giảm giá của chương trình khuyến mại'),
      creditAccount: revenue,
      amount: giam,
      taxCode: line.taxCode,
      description: 'Giảm giá theo chương trình khuyến mại',
    });
    if (!(khongHoaDon && !line.taxAmount)) b.add({
      tags,
      part: 'tax',
      productSku: line.sku,
      debitAccount: lineCounter,
      creditAccount: resolver.outputTaxAccount(line.taxCode, doc.docDate),
      amount: line.taxAmount,
      debitPartnerId: partnerId,
      taxCode: line.taxCode,
      description: 'Thuế GTGT đầu ra',
    });
    const cost = atSalePrice ? line.amountBeforeTax : line.cost;
    // Giá vốn KHÔNG ghi trên phiếu bán (22/10/2026): tính giá vốn tháng sinh một phiếu giá vốn riêng liệt kê từng mã
    // hàng (costing.service). Chỉ ghi ở đây khi hệ thống nguồn đã gửi sẵn giá vốn (vd. giá vốn nội bộ theo giá bán).
    if (cost !== undefined && cost !== 0) {
      const wh = resolver.warehouseAccount(line.warehouseCode, doc.branchCode);
      b.add({
        tags: wh ? { ...tags, whCredit: true } : tags,
        part: 'cogs',
        productSku: line.sku,
        // NT-BH-133: giá vốn gửi sẵn trên phiếu cũng theo TK giá vốn quà chọn ở chương trình (như phiếu giá vốn tháng)
        debitAccount: la.cogs ? resolver.chosenAccount(la.cogs, 'TK giá vốn trên dòng') : atSalePrice ? (resolver.reasonAccount(reason, 'expense_account') ?? resolver.defaultAccount('internal_cogs', 'tài khoản giá vốn hàng bán nội bộ')) : resolver.cogsAccount(reason, group, line.isGift),
        creditAccount: wh ?? group.inventory_account,
        amount: cost,
        description: atSalePrice ? 'Giá vốn hàng bán nội bộ (theo giá bán)' : line.isGift ? 'Giá vốn hàng khuyến mãi' : 'Giá vốn hàng bán',
      });
    }
  }
  return b.toLines();
}
