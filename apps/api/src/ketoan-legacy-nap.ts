// @bizcity-layer P apps/api
// Đổi nguồn lõi 0.7 (open-core tools/doi-nguon/ketoan-0.7.mjs, S004-W2-2): nạp kiểu bảng kế toán vào Database (khu cách ly ketoan-legacy).
import '@bizcity/platform/ketoan-legacy/db-types';
import '@ketoan/contracts'; // S004-W2-8: gói kế toán (= @bizcity/accounting-contracts) đăng ký luật nhắc / mã đầu vào / căn cứ VN vào lõi TRƯỚC mọi mã khác
import { installKetoanLegacy } from '@bizcity/platform/ketoan-legacy/index';

installKetoanLegacy(); // vai / quyền, khoá open-pos okti_, cổng MASTERDATA, BOOK_MODE, bậc accounting_unit…
