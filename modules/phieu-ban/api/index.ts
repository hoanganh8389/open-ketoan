/** Phiếu bán nhập tay (BH10 / BH11, phiếu NT-BH-015) — phần máy chủ. Mọi action khai ở đây VÀ trong bizcity.module.json (`actions`). */
// [2026-11-13 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-015: đăng ký action phiếu bán / trả nhập tay (đóng góp)
import { defineModule } from '@bizcity/module-sdk';
import manifest from '../bizcity.module.json' with { type: 'json' };
import docApprove from './actions/doc-approve.js';
// [2026-12-30 01:30 PM Nguyễn Văn Thủy] VONG-DOI — Trình duyệt / làm khâu / hộp trình duyệt (đóng góp)
import docTrinh from './actions/doc-trinh.js';
import docKhau from './actions/doc-khau.js';
import docTrinhDuyet from './actions/doc-trinh-duyet.js';
import docSplitZ from './actions/doc-split-z.js';
import docCreate from './actions/doc-create.js';
import docDelete from './actions/doc-delete.js';
import docGet from './actions/doc-get.js';
import docList from './actions/doc-list.js';
import docReturnable from './actions/doc-returnable.js';
// [2026-11-26 07:45 PM Võ Hoàng] NGHIEM-THU — NT-BH-046: phiếu gốc cho BH11 (đóng góp)
import docReturnSources from './actions/doc-return-sources.js';
import docUnapprove from './actions/doc-unapprove.js';
import docCancel from './actions/doc-cancel.js';
import docAdjustHistory from './actions/doc-lich-su-dieu-chinh.js';
import docUpdate from './actions/doc-update.js';
// [2026-12-17 10:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-130 P3: phát hành hoá đơn BH10 (đóng góp)
import docEinvoiceIssue from './actions/doc-einvoice-issue.js';
import docEinvoiceResult from './actions/doc-einvoice-result.js';
// [2026-12-17 11:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-130 P4: hỏi trước điểm cho màn BH10 (đóng góp)
import docLoyaltyQuote from './actions/doc-loyalty-quote.js';
import quoteGet from './actions/quote-get.js';
// [2026-11-17 Võ Hoàng] NGHIEM-THU — NT-BH-023: action đơn đặt hàng (đóng góp)
import orderList from './actions/order-list.js';
import orderGet from './actions/order-get.js';
import orderHistory from './actions/order-history.js';
import orderSettings from './actions/order-settings.js';
import orderCreate from './actions/order-create.js';
import orderUpdate from './actions/order-update.js';
import orderImport from './actions/order-import.js';
import orderSend from './actions/order-send.js';
import orderApprove from './actions/order-approve.js';
import orderReject from './actions/order-reject.js';
import orderDeliver from './actions/order-deliver.js';
import orderClose from './actions/order-close.js';
import orderCancel from './actions/order-cancel.js';
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-031: số liệu phiếu theo kênh cho báo cáo bán theo kênh (đóng góp)
import channelSummary from './actions/channel-summary.js';
// [2026-11-19 Võ Hoàng] NGHIEM-THU — NT-BH-034: phiếu theo khách cho báo cáo khách hàng (đóng góp)
import customerDocs from './actions/customer-docs.js';
// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-032: chuyến giao, copy đơn (đóng góp)
import shipmentCreate from './actions/shipment-create.js';
import shipmentStatus from './actions/shipment-status.js';
import orderCopy from './actions/order-copy.js';
// [2026-11-21 Võ Hoàng] NGHIEM-THU — NT-BH-035 §3.1: kiểm voucher cho BH10 (đóng góp)
import voucherCheck from './actions/voucher-check.js';
// [2026-11-25 Võ Hoàng] NGHIEM-THU — NT-BH-041: Lập chuyển kho cho đơn thiếu hàng, Giữ lại hàng (đóng góp)
import orderTransferSources from './actions/order-transfer-sources.js';
import orderTransferCreate from './actions/order-transfer-create.js';
import orderHold from './actions/order-hold.js';
// [2026-11-29 11:53 PM Võ Hoàng] NGHIEM-THU — NT-BH-071: lần mua đầu / gần nhất theo khách cho báo cáo khách hàng (đóng góp)
import customerFirstLast from './actions/customer-first-last.js';

export default defineModule({ manifest, actions: [docList, docGet, docCreate, docUpdate, docDelete, docApprove, docTrinh, docKhau, docTrinhDuyet, docSplitZ, docUnapprove, docCancel, docAdjustHistory, docEinvoiceIssue, docEinvoiceResult, docLoyaltyQuote, docReturnable, docReturnSources, quoteGet,
  orderList, orderGet, orderHistory, orderSettings, orderCreate, orderUpdate, orderImport, orderSend, orderApprove, orderReject, orderDeliver, orderClose, orderCancel, channelSummary, customerDocs,
  shipmentCreate, shipmentStatus, orderCopy, voucherCheck, orderTransferSources, orderTransferCreate, orderHold, customerFirstLast], subscribers: [] });
