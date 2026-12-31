// @bizcity-layer D modules/mua-hang
// [2026-10-31 10:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-012 — nhập xuất tồn + báo cáo hàng hoá lấy từ GOODS (loi.ts), không import báo cáo của ke-toan (SC-MOD-1)
/** Phân hệ MUA HÀNG: nhà cung cấp, mua hàng, trả hàng nhà cung cấp, công nợ phải trả (chứng từ mua đi qua lõi chứng từ). */
import type { ApiModule } from '../types.js';
import { GOODS, LEDGER } from '../loi.js';
import { purchaseRoutes } from './routes.js';
import { stockRoutes } from './ton-max-routes.js';
import { invoiceRoutes } from './hoa-don-routes.js';
// [2026-12-02 12:00 PM Nguyễn Văn Thủy] HD — tài liệu 32: AI nhận diện hợp đồng + HT21 Cấu hình AI (đóng góp)
import { aiRoutes } from './ai/ai-routes.js';
// [2026-12-30 08:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-150: sổ kho theo chứng từ cho website shop local (đóng góp)
import { soKhoChungTuRoutes } from './so-kho-chung-tu.js';
import { dangKyChiNhanhBanGhi, theoBang } from '../../modules/access/quyen-chi-nhanh.js';
// [2026-11-09 04:50 PM kiennt] PHASE-028 — giai đoạn 3.2 (80 D-AUTH-19): phân hệ đăng ký quyền lập / sửa cho loại chứng từ của mình ở cửa nạp (khai ở permissions[] của manifest; documents:write kéo theo)
import { registerDocumentType } from '@bizcity/platform/core/auth';
// [2026-11-09 05:55 PM kiennt] PHASE-028 — giai đoạn 3.2b: đủ bộ thao tác xem / lập / huỷ (/ xuất) cho từng loại chứng từ của phân hệ
registerDocumentType('purchase', { read: 'mua-hang:purchase-voucher-read', create: 'mua-hang:purchase-voucher-create', cancel: 'mua-hang:purchase-voucher-cancel' });
registerDocumentType('purchase_return', { read: 'mua-hang:supplier-return-read', create: 'mua-hang:supplier-return-create', cancel: 'mua-hang:supplier-return-cancel' });
// [2026-11-17 04:10 PM khanhtd] NT-HT-003 — GĐ3 (H7): lệnh theo mã phiếu mua / phiếu đăng ký tồn max tra chi nhánh của bản ghi (người bị giới hạn chi nhánh không chạm phiếu chi nhánh khác)
dangKyChiNhanhBanGhi({ url: /^\/api\/v1\/purchase\/(documents|real-cost)\/:id(\/.*)?$/, tra: theoBang('purchase_documents') });
dangKyChiNhanhBanGhi({ url: /^\/api\/v1\/stock\/max-requests\/:id(\/.*)?$/, tra: theoBang('stock_max_requests') });
// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ5 tài liệu 30: đăng ký áp dụng hợp đồng — lệnh theo mã đăng ký kiểm chi nhánh của đăng ký (đóng góp)
// [2026-12-20 11:34 AM Johnny Chu - Chu Hoàng Anh] PHASE-028 — S028-31: đánh dấu xong / huỷ / mở lại đề nghị chuyển hàng theo chi nhánh xuất (bên lập đề nghị)
dangKyChiNhanhBanGhi({ url: /^\/api\/v1\/stock\/transfer-requests\/:id(\/.*)?$/, tra: theoBang('transfer_requests', 'from_branch') });
// [2026-12-20 12:57 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — S028-32: dòng giá mua riêng của chi nhánh; giá chung (không chi nhánh) giữ như cũ
dangKyChiNhanhBanGhi({ url: /^\/api\/v1\/purchase\/supplier-products\/:id$/, tra: theoBang('supplier_products') });
dangKyChiNhanhBanGhi({ url: /^\/api\/v1\/purchase\/contract-applications\/:id(\/.*)?$/, tra: theoBang('contract_applications') });

export const muaHang: ApiModule = { key: 'mua-hang', label: 'Mua hàng', routes: [...LEDGER, ...GOODS, purchaseRoutes, stockRoutes, invoiceRoutes, aiRoutes, soKhoChungTuRoutes] };
