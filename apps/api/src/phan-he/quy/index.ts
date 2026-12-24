// @bizcity-layer D modules/quy
/** Phân hệ QUỸ: thu chi tiền mặt, ngân hàng, đề nghị thanh toán. */
import type { ApiModule } from '../types.js';
import { LEDGER } from '../loi.js';
import { voucherRoutes } from '../../kernel/public.js';
import { paymentRequestRoutes } from './payment-requests/payment-request.routes.js';
// [2026-12-24 06:50 AM Nguyễn Văn Thủy] S048-20 — Q2 lập phiếu chuyển tiền nội bộ (cấp vốn / trả nợ nội bộ) ngay trên màn (đóng góp)
import { chuyenTienNoiBoRoutes } from './chuyen-tien-noi-bo.js';
// [2026-11-09 04:50 PM kiennt] PHASE-028 — giai đoạn 3.2 (80 D-AUTH-19): phân hệ đăng ký quyền lập / sửa cho loại chứng từ của mình ở cửa nạp (khai ở permissions[] của manifest; documents:write kéo theo)
import { registerDocumentType } from '@bizcity/platform/core/auth';
// [2026-11-13 07:30 PM kiennt] PHAN-QUYEN — bản thử: màn hình + thao tác phân hệ Quỹ (đóng góp)
// [2026-11-09 05:55 PM kiennt] PHASE-028 — giai đoạn 3.2b: đủ bộ thao tác xem / lập / huỷ (/ xuất) cho từng loại chứng từ của phân hệ
registerDocumentType('cash_transfer', { read: 'quy:fund-transfer-read', create: 'quy:fund-transfer-create', cancel: 'quy:fund-transfer-cancel' });
registerDocumentType('customer_payment', { read: 'quy:customer-receipt-read', create: 'quy:customer-receipt-create', cancel: 'quy:customer-receipt-cancel' });
registerDocumentType('supplier_payment', { read: 'quy:supplier-payment-read', create: 'quy:supplier-payment-create', cancel: 'quy:supplier-payment-cancel' });

export const quy: ApiModule = { key: 'quy', label: 'Quỹ', routes: [...LEDGER, voucherRoutes, paymentRequestRoutes, chuyenTienNoiBoRoutes] };
