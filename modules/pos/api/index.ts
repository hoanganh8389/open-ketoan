/** Module pos — phía máy chủ của máy bán POS (kế hoạch module POS). Mọi action khai ở đây VÀ trong bizcity.module.json (`actions`). */
import { defineModule } from '@bizcity/module-sdk';
import manifest from '../bizcity.module.json' with { type: 'json' };
import adminDashboard from './actions/admin-dashboard.js';
import adminOrders from './actions/admin-orders.js';
import adminReturns from './actions/admin-returns.js';
import adminSettings from './actions/admin-settings.js';
import saleSettingsRead from './actions/sale-settings-read.js'; // [2026-12-23 11:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-139: đọc hẹp cài đặt bán hàng cho website (đóng góp)
import adminShiftJournal from './actions/admin-shift-journal.js';
import adminShifts from './actions/admin-shifts.js';
// [2026-12-24 05:06 AM Nguyễn Văn Thủy] BL-07 — đối chiếu ca với phiếu nộp, ghi số thực nhận (đóng góp)
import adminShiftReconcile from './actions/admin-shift-reconcile.js';
import adminShiftDepositReceive from './actions/admin-shift-deposit-receive.js';
import { chotNgayClose, chotNgayDetail, chotNgayDetailCuaHang, chotNgayList, chotNgayListCuaHang, chotNgayViec, chotNgayViecCuaHang } from './actions/chot-ngay.js'; // [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — chốt ngày (đóng góp) · [2026-12-29 12:05 PM Johnny Chu - Chu Hoàng Anh] L2-02 — ba action xem cho người đóng ngày
import dataCompleteness from './data-completeness.js'; // [2026-12-21 05:00 PM kiennt] BL-08 — độ đủ dữ liệu từng cửa hàng (đóng góp)
import './dong-ngay.js'; // [2026-12-25 04:58 PM Võ Hoàng] BA-G3-1 — nghĩa vụ lõi pos.close-day (tắt mặc định) (đóng góp)
import bootstrapGet from './actions/bootstrap-get.js';
import catalogBarcode from './actions/catalog-barcode.js';
import catalogSearch from './actions/catalog-search.js';
import catalogSnapshot from './actions/catalog-snapshot.js';
import customerLookup from './actions/customer-lookup.js';
import customerOrders from './actions/customer-orders.js';
// [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-108: công nợ khách ở máy bán (đóng góp)
import customerDebt from './actions/customer-debt.js';
import customerDebtCollect from './actions/customer-debt-collect.js';
import customerSearch from './actions/customer-search.js';
import exchangeCreate from './actions/exchange-create.js';
import orderCancel from './actions/order-cancel.js';
import orderCreate from './actions/order-create.js';
import orderGet from './actions/order-get.js';
import orderInvoiceBuyer from './actions/order-invoice-buyer.js';
import orderMoveToZ from './actions/order-move-to-z.js';
// [2026-11-30 09:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-073: màn Đơn giao của máy bán — danh sách, đổi trạng thái (đóng góp)
import deliveryList from './actions/delivery-list.js';
import deliveryUpdate from './actions/delivery-update.js';
import orderQrConfirm from './actions/order-qr-confirm.js';
import orderQrRenew from './actions/order-qr-renew.js';
import orderLookup from './actions/order-lookup.js';
import orderReturnable from './actions/order-returnable.js';
import returnCreate from './actions/return-create.js';
import reportDashboard from './actions/report-dashboard.js';
import reportOrders from './actions/report-orders.js';
import returnList from './actions/return-list.js';
import sequenceReserve from './actions/sequence-reserve.js';
import shiftClose from './actions/shift-close.js';
import shiftCurrent from './actions/shift-current.js';
import shiftOpen from './actions/shift-open.js';
import stockAll from './actions/stock-all.js';
import stockGet from './actions/stock-get.js';
import stockOthers from './actions/stock-others.js'; // NT-BH-106
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-025: nháp / duyệt / hạn mức / báo cáo khuyến mại (đóng góp)
import promoDraftList from './actions/promo-draft-list.js';
import promoDraftGet from './actions/promo-draft-get.js';
import promoDraftCreate from './actions/promo-draft-create.js';
import promoDraftUpdate from './actions/promo-draft-update.js';
import promoDraftOverlaps from './actions/promo-draft-overlaps.js';
import promoDraftApprove from './actions/promo-draft-approve.js';
import promoDraftPublished from './actions/promo-draft-published.js';
import promoDraftReject from './actions/promo-draft-reject.js';
import promoDraftImport from './actions/promo-draft-import.js';
import promoStopLog from './actions/promo-stop-log.js';
import promoQuota, { promoLimits } from './actions/promo-quota.js';
import promoReport from './actions/promo-report.js';
import promoReportOrders from './actions/promo-report-orders.js';
import phieuBanPromoUse from './subscribers/phieu-ban-promo-use.js';
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-027 số bill thiếu, NT-BH-028 kho quà, NT-BH-029 kiểm khách mới (đóng góp)
import reportMissingCodes from './actions/report-missing-codes.js';
import giftWarehouseGet from './actions/gift-warehouse-get.js';
import stockBook from './actions/stock-book.js';
import stockPending from './actions/stock-pending.js';
import billZModeGet from './actions/bill-z-mode-get.js';
import customerCheck from './actions/customer-check.js';
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-030: yêu cầu trả quá hạn — gửi, xem, duyệt, từ chối, danh sách quản trị (đóng góp)
import returnApprovalCreate from './actions/return-approval-create.js';
import returnApprovalGet from './actions/return-approval-get.js';
import returnApprovalApprove from './actions/return-approval-approve.js';
import returnApprovalReject from './actions/return-approval-reject.js';
import adminReturnApprovals from './actions/admin-return-approvals.js';
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-031: danh mục kênh bán hàng + báo cáo bán theo kênh (đóng góp)
import channelList from './actions/channel-list.js';
import channelCreate from './actions/channel-create.js';
import channelUpdate from './actions/channel-update.js';
import channelStop from './actions/channel-stop.js';
import channelResume from './actions/channel-resume.js';
import reportChannels from './actions/report-channels.js';
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-032: dòng đơn máy bán cho copy đơn của phieu-ban (đóng góp)
import orderLines from './actions/order-lines.js';
// [2026-11-19 Võ Hoàng] NGHIEM-THU — NT-BH-034: báo cáo khách hàng (đóng góp)
import reportCustomers from './actions/report-customers.js';
import reportCustomerDetail from './actions/report-customer-detail.js';
// [2026-11-29 11:56 PM Võ Hoàng] NGHIEM-THU — NT-BH-071: thẻ Khách × mặt hàng của BH23 (đóng góp)
import reportCustomerItems from './actions/report-customer-items.js';
// [2026-11-25 11:55 PM Võ Hoàng] NGHIEM-THU — NT-BH-043: năm báo cáo bán hàng máy POS gom ở máy chủ (đóng góp)
import reportSalesLines from './actions/report-sales-lines.js';
import reportSalesSummary from './actions/report-sales-summary.js';
import reportCollections from './actions/report-collections.js';
import reportByCategory from './actions/report-by-category.js';
import reportDaily from './actions/report-daily.js';
// [2026-12-12 05:20 PM Võ Hoàng] NGHIEM-THU — NT-BH-053: thẻ kho máy POS đọc sổ kho kế toán (đóng góp)
import reportStockCard from './actions/report-stock-card.js';
// [2026-11-29 01:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-068 / NT-BH-069: chi phí khuyến mại theo chương trình, quyết toán quà (đóng góp)
import reportPromoCost from './actions/report-promo-cost.js';
import reportGiftSettlement from './actions/report-gift-settlement.js';
// [2026-11-30 03:33 PM Võ Hoàng] NGHIEM-THU — NT-BH-076: cảnh báo cửa hàng bất thường (BH26, quyền pos:report) (đóng góp)
import reportStoreAlerts from './actions/report-store-alerts.js';
// [2026-12-01 11:55 AM Võ Hoàng] NGHIEM-THU — NT-BH-077: đơn mất mạng chờ duyệt — danh sách, duyệt (đóng góp)
import adminOfflineReviews from './actions/admin-offline-reviews.js';
import offlineReviewApprove from './actions/offline-review-approve.js';
// [2026-12-04 10:55 AM Võ Hoàng] NGHIEM-THU — NT-BH-085: BH18 thẻ Kiểm soát (quyền pos:promo-control) (đóng góp)
import reportPromoControl from './actions/report-promo-control.js';
// [2026-12-04 01:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-087: danh sách nhân viên quà tay / giảm tay (xem: pos:promo-control; sửa: pos:manual-promo-grant) (đóng góp)
import manualPromoStaff from './actions/manual-promo-staff.js';
import manualPromoStaffSave from './actions/manual-promo-staff-save.js';
// [2026-12-04 02:53 PM Võ Hoàng] NGHIEM-THU — NT-BH-088: hạn mức số lượng / ngân sách CTKM — máy bán đọc còn lại (pos:sell), BH18 xem + nhật ký (catalog:read), sửa ngay (settings:write) (đóng góp)
import promoLimitsSave from './actions/promo-limits-save.js';
import promoLimitsLog from './actions/promo-limits-log.js';
// [2026-12-04 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-092: xử lý cảnh báo khuyến mại — đổi trạng thái (pos:promo-alert-handle), lịch sử (pos:promo-control) (đóng góp)
import promoAlertUpdate from './actions/promo-alert-update.js';
import promoAlertLog from './actions/promo-alert-log.js';
// [2026-12-07 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-100: kiểm tặng thừa / dòng giá 0 của phiếu bán (BH10 form + lúc duyệt), nhật ký thay đổi CTKM (đóng góp)
import promoGiftCheck from './actions/promo-gift-check.js';
import promoChangeLog from './actions/promo-change-log.js';
// [2026-12-10 Võ Hoàng] NGHIEM-THU — NT-BH-109: đơn online chờ ở máy bán + khoá bot (đóng góp)
import onlineList from './actions/online-list.js';
import onlineCreate from './actions/online-create.js';
import onlineBom from './actions/online-bom.js';
import onlineBotCatalog from './actions/online-bot-catalog.js';
import onlineShop from './actions/online-shop.js';
import onlineBotApi from './actions/online-bot-api.js';
import { requireOnlineOrders } from './settings.js';
// [2026-12-11 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-110: hàng chờ phát hành hoá đơn (BH27) — khoá công tắc trong từng action (đóng góp)
import einvoiceHold from './actions/einvoice-hold.js';
// [2026-12-11 11:44 AM Võ Hoàng] NGHIEM-THU — NT-BH-116: màn Điều chuyển cho đơn tạm (BH28) — cùng cổng công tắc Đơn online (đóng góp)
import transferSuggest from './actions/transfer-suggest.js';
// [2026-12-21 04:55 PM Võ Hoàng] NGHIEM-THU — NT-BH-134: màn BH30 Đơn online ở kế toán — chỉ đọc, cùng cổng công tắc Đơn online (đóng góp)
import onlineBrowse from './actions/online-browse.js';

/** NT-BH-109: mọi action đơn online chạy khi BH17 bật "Đơn online" (open-ketoan một nhánh cho mọi đơn vị — đơn vị không dùng thì tắt). */
function onlineGate<A extends { handler: (ctx: never, input: never) => unknown }>(a: A): A {
  const run = a.handler as unknown as (ctx: Parameters<typeof requireOnlineOrders>[0], input: unknown) => Promise<unknown>;
  return { ...a, handler: async (ctx: Parameters<typeof requireOnlineOrders>[0], input: unknown) => { await requireOnlineOrders(ctx); return run(ctx, input); } } as unknown as A;
}

export default defineModule({
  manifest,
  actions: [
    bootstrapGet, sequenceReserve, orderCreate, orderGet, orderLookup, orderCancel, orderReturnable,
    returnCreate, returnList, exchangeCreate, customerSearch, customerLookup, customerOrders,
    catalogSnapshot, catalogSearch, catalogBarcode, stockGet,
    shiftCurrent, shiftOpen, shiftClose, reportOrders, reportDashboard,
    adminOrders, adminReturns, adminShifts, adminDashboard, adminSettings, saleSettingsRead, adminShiftJournal, dataCompleteness, adminShiftReconcile, adminShiftDepositReceive,
    orderQrConfirm, orderQrRenew, customerDebt, customerDebtCollect, orderInvoiceBuyer, orderMoveToZ, stockAll, stockOthers,
    deliveryList, deliveryUpdate,
    promoDraftList, promoDraftGet, promoDraftCreate, promoDraftUpdate, promoDraftOverlaps, promoDraftApprove, promoDraftPublished, promoDraftReject, promoDraftImport, promoStopLog, promoQuota, promoReport, promoReportOrders,
    reportMissingCodes, giftWarehouseGet, stockBook, stockPending, billZModeGet, customerCheck,
    returnApprovalCreate, returnApprovalGet, returnApprovalApprove, returnApprovalReject, adminReturnApprovals,
    channelList, channelCreate, channelUpdate, channelStop, channelResume, reportChannels, orderLines,
    reportCustomers, reportCustomerDetail, reportCustomerItems,
    reportSalesLines, reportSalesSummary, reportCollections, reportByCategory, reportDaily, reportStockCard,
    reportPromoCost, reportGiftSettlement, reportStoreAlerts,
    adminOfflineReviews, offlineReviewApprove, reportPromoControl, manualPromoStaff, manualPromoStaffSave,
    promoLimits, promoLimitsSave, promoLimitsLog, promoAlertUpdate, promoAlertLog, promoGiftCheck, promoChangeLog,
    ...[onlineList, onlineCreate, onlineBom, onlineBotCatalog, ...onlineShop, ...onlineBotApi, transferSuggest, ...onlineBrowse].map(onlineGate),
    ...einvoiceHold,
    chotNgayList, chotNgayDetail, chotNgayClose, chotNgayViec,
    chotNgayListCuaHang, chotNgayDetailCuaHang, chotNgayViecCuaHang,
  ],
  subscribers: [phieuBanPromoUse],
});
