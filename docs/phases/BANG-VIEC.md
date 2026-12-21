# Bảng việc
<!-- [2026-11-03 11:52 PM Johnny Chu - Chu Hoàng Anh] FLOW — tệp sinh (R-FLOW-8): node scripts/bang-viec.mjs --write; không sửa tay -->

> **Tệp sinh tự động** từ `docs/phases/*/40-MASTER-CHECKLIST.md` và [CLAIMS.md](CLAIMS.md) — **không sửa tay**. Đổi trạng thái: sửa checklist / CLAIMS rồi chạy `node scripts/bang-viec.mjs --write` trong cùng PR (SC-FLOW-3). Luật: [R-FLOW-8](../rules/RULE-FLOW.md). Màn kanban chỉ đọc: GitHub Pages của repo.

| Cột | Số việc |
|---|---|
| Đang làm | 34 |
| Chờ merge | 0 |
| Bị chặn | 36 |
| Chưa ai nhận | 223 |
| Chờ đủ tín hiệu | 99 |
| Hoãn | 5 |
| Xong | 466 |
| **Tổng** | **863** |

## Theo phân hệ (R-FLOW-10)

| Phân hệ | Xong | Chờ đủ tín hiệu | Đang làm | Còn lại | Tổng |
|---|---|---|---|---|---|
| danh-muc | 20 | 18 | 0 | 50 | 88 |
| mua-hang | 65 | 6 | 0 | 38 | 109 |
| kho | 64 | 26 | 0 | 94 | 184 |
| ban-hang | 65 | 6 | 0 | 40 | 111 |
| quy | 0 | 0 | 0 | 1 | 1 |
| chung-tu | 84 | 6 | 0 | 32 | 122 |
| cong-no | 0 | 3 | 33 | 1 | 37 |
| tong-hop | 59 | 21 | 33 | 39 | 152 |
| thue | 14 | 2 | 0 | 12 | 28 |
| he-thong | 214 | 42 | 0 | 71 | 327 |
| *(chưa gắn phân hệ)* | 51 | 4 | 1 | 13 | 69 |

## Đang làm (34)

| Mã | Phase | Phân hệ | Việc | Ưu tiên | Người giữ · nhánh |
|---|---|---|---|---|---|
| [S044-5](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L15) | PHASE-044 | tong-hop · cong-no | B3 — Kernel: payroll vào khuôn cửa nạp (@ketoan/contracts), payroll.rule.ts, khoá payroll. của AccountResolve… | P2 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-6](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L16) | PHASE-044 | tong-hop · cong-no | B4 — trạng thái bảng lương draft → computed → approved → posted → paid; gửi ctx.ledger.submit; sửa bảng = tăn… | P2 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-7](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L17) | PHASE-044 | tong-hop · cong-no | B5 — lập phiếu chi lương (CNV01), nộp BH (CNV02), nộp TNCN từ bảng lương; đối chiếu số dư 334 theo nhân viên … | P2 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-8](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L18) | PHASE-044 | tong-hop · cong-no | B6 — ca, lịch làm việc, mã công, đơn từ (nghỉ, quên chấm, OT, hỗ trợ cửa hàng khác), tổng hợp công, chốt công… | P2 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-9](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L19) | PHASE-044 | tong-hop · cong-no | B7 — quỹ phép năm (cộng dồn theo tháng, phép tồn, thanh toán phép chưa nghỉ) | P3 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-10](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L20) | PHASE-044 | tong-hop · cong-no | B8 — đợt thưởng, lương tháng 13, trích trước 335 và hoàn nhập | P3 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-11](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L21) | PHASE-044 | tong-hop · cong-no | B9 — thuế TNCN: bảng kê, dữ liệu tờ khai tháng / quý, chứng từ khấu trừ, quyết toán năm; vãng lai 10%, không … | P2 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-12](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L22) | PHASE-044 | tong-hop · cong-no | B10 — nghỉ việc: hồ sơ offboarding, bảng quyết toán (lương đến ngày nghỉ, phép, trợ cấp thôi việc), hạn 14 ng… | P3 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-13](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L23) | PHASE-044 | tong-hop · cong-no | B11 — lương năng suất, hoa hồng: quỹ cửa hàng từ doanh số POS, chia theo hệ số × công | P3 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-14](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L24) | PHASE-044 | tong-hop · cong-no | G01 — một ủy nhiệm chi gộp cho cả bảng lương, kèm bảng kê từng người (Q4); giữ chiều nhân viên trên 33411 từn… | P1 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-15](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L25) | PHASE-044 | tong-hop · cong-no | G02 — duyệt lệnh chi lương hai người, người lập không duyệt (Workflow lõi) | P1 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-16](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L26) | PHASE-044 | tong-hop · cong-no | G03 — kiểm số tài khoản: thiếu STK chặn chi chuyển khoản; đổi STK phải được duyệt, chặn chi 3 ngày sau khi đổi | P1 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-17](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L27) | PHASE-044 | tong-hop · cong-no | G04 — dữ liệu D02-LT báo tăng / giảm / điều chỉnh mức đóng (xuất tệp chờ mẫu QĐ 366 ⛔) | P1 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-18](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L28) | PHASE-044 | tong-hop · cong-no | G05 — số phải nộp BH theo mã đơn vị BHXH từng tỉnh × tháng (Q2: chi nhánh cùng tỉnh nộp chung) | P1 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-19](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L29) | PHASE-044 | tong-hop · cong-no | G06 — in 02-LĐTL có cột ký nhận, phiếu lương từng người (in / PDF, HR gửi) | P1 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-20](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L30) | PHASE-044 | tong-hop · cong-no | G07 — tạm ứng nhiều người một lần; chặn vượt công đã làm × lương ngày, chặn người có quyết định nghỉ việc | P1 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-21](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L31) | PHASE-044 | tong-hop · cong-no | G08 — tờ khai 05/KK-TNCN theo chỉ tiêu (Q1), lưu lần nộp; XML chờ XSD TT 89/2026 ⛔ | P2 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-22](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L32) | PHASE-044 | tong-hop · cong-no | G09 — phân bổ thuế chi nhánh khác tỉnh, PL 05-1/PBT-KK-TNCN | P2 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-23](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L33) | PHASE-044 | tong-hop · cong-no | G10 — khoá kỳ đã kê khai, khai bổ sung 01/KHBS; đối chiếu 3335 trước khoá sổ | P2 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-24](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L34) | PHASE-044 | tong-hop · cong-no | G11 — đối chiếu C12-TS với số dư 3383x / 3384 / 3386 | P2 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-25](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L35) | PHASE-044 | tong-hop · cong-no | G12 — ốm đau, thai sản: BHXH trả thay lương (Nợ 3383 / Có 334) | P2 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-26](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L36) | PHASE-044 | tong-hop · cong-no | G13 — trạng thái chuyển khoản, giao dịch bị trả về, danh sách lương treo | P2 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-27](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L37) | PHASE-044 | tong-hop · cong-no | G14 — nhắc hạn nộp BH, thuế; cảnh báo trả lương chậm (thông báo lõi) | P2 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-28](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L38) | PHASE-044 | tong-hop · cong-no | G15 — báo cáo quỹ lương, biến động lương, bảng trích bảo hiểm, danh sách NPT | P2 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-29](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L39) | PHASE-044 | tong-hop · cong-no | G16 — chứng từ khấu trừ thuế điện tử (chờ mẫu ⛔) | P2 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-30](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L40) | PHASE-044 | tong-hop · cong-no | G17 — dòng truy lĩnh / truy thu kỳ sau cho bảng đã khoá | P2 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-31](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L41) | PHASE-044 | tong-hop · cong-no | G18 — 05/QTT-TNCN + phụ lục 05-1, 05-2, 05-3/BK; XML chờ XSD ⛔ | P3 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-32](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L42) | PHASE-044 | tong-hop · cong-no | G19 — chia lương nhân viên luân chuyển theo giờ công từng cửa hàng | P3 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-33](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L43) | PHASE-044 | tong-hop · cong-no | G20 — lương net → gross | P3 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-34](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L44) | PHASE-044 | tong-hop · cong-no | G21 — khấu trừ 10% chi ngoài bảng lương (cộng tác viên, thuê ngoài) | P3 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-35](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L45) | PHASE-044 | tong-hop · cong-no | G22 — tệp đăng ký MST, NPT thay nhân viên; trạng thái đăng ký NPT (mẫu tệp ⛔) | P3 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-36](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L46) | PHASE-044 | tong-hop · cong-no | G23 — tệp chi lương theo mẫu ngân hàng (Q3: chọn ngân hàng sau ⛔) | P3 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S044-37](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L47) | PHASE-044 | tong-hop · cong-no | G24 — chi phí nhân sự / doanh thu; tách phiếu nộp đoàn phí (Q044-10); chỉ tiêu [23], [36], [45] | P3 | khanhtd (phiên Claude, nhan-su-luong-b4) · `feat/phase-044-b4-b11` |
| [S047-45](PHASE-047-VIEW-FRAMEWORK/40-MASTER-CHECKLIST.md#L57) | PHASE-047 | — | SUC-01 · = S046-9c — GRID: lõi thêm G1 vừa chiều cao không giật, G2 chỗ cắm khi trống + nhãn dòng tổng khi xu… | P0 | H-Joyy (phiên Claude, s047-45-luoi) · `feat/s047-45-luoi-loi` |

## Chờ merge (0)

—

## Bị chặn (36)

| Mã | Phase | Phân hệ | Việc | Ưu tiên | Người giữ · nhánh |
|---|---|---|---|---|---|
| [S001-6](PHASE-001-CHOT-CHUAN/40-MASTER-CHECKLIST.md#L16) | PHASE-001 | he-thong | Luật R-KER / R-SEC / R-REL / R-DIAG, SECURITY.md, CHANGELOG.md | — | — |
| [S002-1](PHASE-002-AUDIT-PHAN-LOP/40-MASTER-CHECKLIST.md#L11) | PHASE-002 | he-thong | Rà REUSE-MAP với người phụ trách từng phân hệ | — | — |
| [S007-7](PHASE-007-CO-LAP-DON-VI-RLS/40-MASTER-CHECKLIST.md#L19) | PHASE-007 | he-thong | Bản cài thật: API chạy bằng ketoanapp | — | — |
| [S008-4](PHASE-008-SAO-LUU-PITR/40-MASTER-CHECKLIST.md#L16) | PHASE-008 | he-thong | Xác nhận thời hạn lưu trữ | — | — |
| [S009-5](PHASE-009-MCP-GHI/40-MASTER-CHECKLIST.md#L18) | PHASE-009 | chung-tu · he-thong | Khoá mcp… có phạm vi | — | — |
| [S014-5](PHASE-014-CLI-TEMPLATE-CA-CHUAN/40-MASTER-CHECKLIST.md#L15) | PHASE-014 | he-thong | Ca chuẩn Hợp đồng 3/3 | — | — |
| [S015-3](PHASE-015-CELL-WORDPRESS/40-MASTER-CHECKLIST.md#L13) | PHASE-015 | he-thong | Đề xuất H-1..H-6 cho Hub / Cell | — | — |
| [S018-18](PHASE-018-GIAM-SAT-VAN-HANH/40-MASTER-CHECKLIST.md#L35) | PHASE-018 | he-thong | SLI / SLO, đo tải theo Q018-5, kịch bản sập, lint cấu hình giám sát trong CI | P2 | — |
| [S018-19](PHASE-018-GIAM-SAT-VAN-HANH/40-MASTER-CHECKLIST.md#L36) | PHASE-018 | he-thong | API tóm tắt sức khoẻ có phân quyền + widget CEO 4 chỉ số — ca T018-7 | P3 | — |
| [S020-15](PHASE-020-KIEM-CHUAN-PHAP-LY-VN/40-MASTER-CHECKLIST.md#L33) | PHASE-020 | thue · tong-hop | Người duyệt kế toán / thuế rà registry đợt đầu (LEGAL-SOURCE-REGISTRY §3); ký ADR-0009 cùng lúc | P0 | — |
| [S023-5](PHASE-023-THE-TAI-KHOAN/40-MASTER-CHECKLIST.md#L16) | PHASE-023 | danh-muc | Tệp giải nghĩa data/giai-nghia-tai-khoan/vn-tt99.json: 30 tài khoản (D023-5), nháp theo Q023-1; căn cứ trỏ do… | P0 | — |
| [S024-9](PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/40-MASTER-CHECKLIST.md#L20) | PHASE-024 | danh-muc · kho | Migration K3: itemid ở ledgerlines, inventorymovements, inventorycosts, productunits, productprices; điền ngư… | P0 | — |
| [S024-19](PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/40-MASTER-CHECKLIST.md#L30) | PHASE-024 | danh-muc · kho | bizcitymasterdata@2 (Versioned Master Data Contract): khuôn chung; partnercodes, branchcodes; mã ngoài theo n… | P0 | — |
| [S029-5](PHASE-029-CHUAN-HOA-CHUNG-TU-GOC-TRUY-VET/40-MASTER-CHECKLIST.md#L14) | PHASE-029 | chung-tu | ctx.ledger.submit tự saveVersion + liên kết ledger; payloadVersion ở GET /documents/:id | P0 | — |
| [S029-8](PHASE-029-CHUAN-HOA-CHUNG-TU-GOC-TRUY-VET/40-MASTER-CHECKLIST.md#L17) | PHASE-029 | chung-tu | Nâng chẩn đoán lên error khi bản đo trên bản cài thật = 0 | P2 | — |
| [S029-23](PHASE-029-CHUAN-HOA-CHUNG-TU-GOC-TRUY-VET/40-MASTER-CHECKLIST.md#L33) | PHASE-029 | chung-tu | Người / nhân viên tách người dùng | P2 | — |
| [S029-26](PHASE-029-CHUAN-HOA-CHUNG-TU-GOC-TRUY-VET/40-MASTER-CHECKLIST.md#L36) | PHASE-029 | chung-tu | Quan hệ người dùng ↔ nhân viên trong báo cáo bán hàng / KPI | P2 | — |
| [S029-32](PHASE-029-CHUAN-HOA-CHUNG-TU-GOC-TRUY-VET/40-MASTER-CHECKLIST.md#L20) | PHASE-029 | chung-tu | Cấu hình đợt 2: route ghi riêng → setSetting; valueType cho module; chặn đọc thô tenants.settings; xuất / nhậ… | P1 | — |
| [S030-12](PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/40-MASTER-CHECKLIST.md#L19) | PHASE-030 | mua-hang · kho · ban-hang | Kế toán trưởng trả Q030-3 (ngân sách), xác nhận công thức TS03 theo ngày, lương – BH – TNCN và giá trị tham s… | P0 | — |
| [S030-13](PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/40-MASTER-CHECKLIST.md#L20) | PHASE-030 | mua-hang · kho · ban-hang | Nhóm Lõi trả Q030-2 (lô ở Kernel), xếp K-030-1..6 vào phase Kernel; golden vào bizcitymodule@1 (PR chốt thiết… | P0 | — |
| [S030-14](PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/40-MASTER-CHECKLIST.md#L21) | PHASE-030 | mua-hang · kho · ban-hang | Chủ dự án trả Q030-1 (nhân sự một hay ba module), Q030-4 (giao hàng tách) | P1 | — |
| [S030-20](PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/40-MASTER-CHECKLIST.md#L27) | PHASE-030 | mua-hang · kho · ban-hang | Chuẩn chứng từ 16: nhóm Lõi duyệt bizcitydocument@1 1.4.0-draft (defineDocument, hai con trỏ, policy, locks, … | P0 | — |
| [S030-27](PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/40-MASTER-CHECKLIST.md#L34) | PHASE-030 | mua-hang · kho · ban-hang | Theo dõi cầu nối Workflow ↔ PHASE-028 (19 §3): PHASE-028 nhận authorize trên tài nguyên chứng từ + điều kiện … | P1 | — |
| [S030-28](PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/40-MASTER-CHECKLIST.md#L35) | PHASE-030 | mua-hang · kho · ban-hang | bizcityaction@1 1.4.0: các bước §4 là cổng, kiểu GateResult trong packages/contracts, error.details.gates, ct… | P0 | — |
| [S031-3](PHASE-031-POLICY-REGISTRY-RULE-CONTRACTS/40-MASTER-CHECKLIST.md#L12) | PHASE-031 | mua-hang · ban-hang | Nhóm Lõi trả Q031-4, Q031-6; duyệt phần K2 (cửa nạp, Guard) | P0 | — |
| [S031-14](PHASE-031-POLICY-REGISTRY-RULE-CONTRACTS/40-MASTER-CHECKLIST.md#L23) | PHASE-031 | mua-hang · ban-hang | Kế toán trưởng xác nhận bảng reasonCode theo loại kết quả (Q031-5) | P0 | — |
| [S031-27](PHASE-031-POLICY-REGISTRY-RULE-CONTRACTS/40-MASTER-CHECKLIST.md#L36) | PHASE-031 | mua-hang · ban-hang | ~~Đổi số migration W2a 0080 → 0082~~ — rút: phiên PHASE-029 (K3) sửa trùng 0080 bằng cách đổi số của K3 (0081… | P0 | — |
| [S037-16](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L25) | PHASE-037 | danh-muc · mua-hang · kho · ban-hang | Phân bổ nguồn (receiptorigin hoặc gộp valuationlayersources), thứ tự lấy nguồn khi xuất, ánh xạ dòng nguồn bề… | P0 | — |
| [S037-34](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L44) | PHASE-037 | thue | Hướng dẫn (docs/huong-dan/), cập nhật docs/nghiep-vu/11, docs/core/03; đưa văn bản về khuyến mại vào danh mục… | P1 | — |
| [S040-20](PHASE-040-DOCUMENT-CONTINUITY-TIEN-DO-TRU-COT/40-MASTER-CHECKLIST.md#L29) | PHASE-040 | he-thong | Chủ tài khoản: mở lại GitHub Actions (Q040-3); bật bảo vệ main — PR + 1 người duyệt, check bắt buộc sau khi C… | P0 | — |
| [S044-2](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L12) | PHASE-044 | tong-hop · cong-no | Chủ dự án duyệt D044-1..8; Nhóm Lõi trả Q044-1, Q044-2 | P2 | — |
| [S045-10](PHASE-045-UAR-05B-TACH-RUNTIME/40-MASTER-CHECKLIST.md#L19) | PHASE-045 | he-thong · tong-hop | UAR-05A: open-cake chạy qua Runner, đạt parity | P0 | — |
| [S046-3](PHASE-046-APP-MONG/40-MASTER-CHECKLIST.md#L14) | PHASE-046 | he-thong · tong-hop | Đợt 1: xoá runtime cũ cùng PHASE-045 B6 (S045-15): main.ts, observability, metrics.routes, module.actions, db… | P0 | — |
| [S046-6](PHASE-046-APP-MONG/40-MASTER-CHECKLIST.md#L17) | PHASE-046 | he-thong · tong-hop | Đợt 3a: khung selfcheck lên lõi (packages/conformance), app giữ check N làm plugin + baseline.json | P2 | — |
| [S046-8](PHASE-046-APP-MONG/40-MASTER-CHECKLIST.md#L19) | PHASE-046 | he-thong · tong-hop | Đợt 3c: bộ triển khai + sao lưu chung vào templates/ lõi; vỏ gọi ở đường cũ | P2 | — |
| [S048-20](PHASE-048-DOCUMENT-FRAMEWORK-LEAN/40-MASTER-CHECKLIST.md#L33) | PHASE-048 | chung-tu · kho | Trả nợ nội bộ ở phiếu chuyển tiền: bên trả Nợ 33681 / Có tiền, bên nhận Nợ tiền / Có 13681; sửa chú thích cũ … | P1 | — |

## Chưa ai nhận (223)

| Mã | Phase | Phân hệ | Việc | Ưu tiên | Người giữ · nhánh |
|---|---|---|---|---|---|
| [S001-11](PHASE-001-CHOT-CHUAN/40-MASTER-CHECKLIST.md#L21) | PHASE-001 | he-thong | CSDL dev áp 0030–0037 | — | — |
| [S005-7](PHASE-005-CHINH-SACH-CO-PHIEN-BAN/40-MASTER-CHECKLIST.md#L19) | PHASE-005 | chung-tu | Q-2: kế toán chọn "bản mới nhất" khi định khoản lại (quyền settings:write, lý do, bằng chứng) | — | — |
| [S011-7](PHASE-011-MODULE-SDK/40-MASTER-CHECKLIST.md#L18) | PHASE-011 | he-thong | Extension chạy thật: slot, hook, ctx.actions.call | — | — |
| [S013-3](PHASE-013-UI-KIT-CHUYEN-MODULE/40-MASTER-CHECKLIST.md#L21) | PHASE-013 | he-thong | Đợt 1: quy → modules/quy/ (đường thử đầu tiên; phân định lõi / phân hệ, tương thích đường dẫn, dữ liệu) | — | — |
| [S013-4](PHASE-013-UI-KIT-CHUYEN-MODULE/40-MASTER-CHECKLIST.md#L22) | PHASE-013 | he-thong | Đợt 2: tai-san, kho, ban-hang → modules/ (mã miền ở apps/api/src/modules/ cần phân định) | — | — |
| [S013-5](PHASE-013-UI-KIT-CHUYEN-MODULE/40-MASTER-CHECKLIST.md#L23) | PHASE-013 | he-thong | Đợt 3: thue → modules/thue/ | — | — |
| [S013-6](PHASE-013-UI-KIT-CHUYEN-MODULE/40-MASTER-CHECKLIST.md#L24) | PHASE-013 | he-thong | Đợt 4: ke-toan → modules/ke-toan/ | — | — |
| [S013-7](PHASE-013-UI-KIT-CHUYEN-MODULE/40-MASTER-CHECKLIST.md#L25) | PHASE-013 | he-thong | Đợt 5: mua-hang → modules/mua-hang/ (người đóng góp giữ chỗ; bộ nạp 25 TH là bài kiểm trước / sau) | — | — |
| [S013-8](PHASE-013-UI-KIT-CHUYEN-MODULE/40-MASTER-CHECKLIST.md#L26) | PHASE-013 | he-thong | Đợt 6: giao diện lõi (he-thong, api, danh-muc, dev) — đổi tên / dời khỏi phan-he/ theo Q1 của ADR | — | — |
| [S013-9](PHASE-013-UI-KIT-CHUYEN-MODULE/40-MASTER-CHECKLIST.md#L27) | PHASE-013 | he-thong | Phép kiểm SC-MOD-4: không thêm tệp mới vào phan-he/ (ratchet); tiêu chí 3.9 đo bằng số tệp còn lại — cần chữ … | — | — |
| [S013-10](PHASE-013-UI-KIT-CHUYEN-MODULE/40-MASTER-CHECKLIST.md#L28) | PHASE-013 | he-thong | G4: route dùng chung (LEDGER, GOODS) đăng ký ở lõi, route phân hệ trả về chủ (12-CHOT) | — | — |
| [S013-11](PHASE-013-UI-KIT-CHUYEN-MODULE/40-MASTER-CHECKLIST.md#L29) | PHASE-013 | he-thong | G3: mẫu in khai qua printTemplates của module web, lõi web không import mẫu in phân hệ | — | — |
| [S013-12](PHASE-013-UI-KIT-CHUYEN-MODULE/40-MASTER-CHECKLIST.md#L30) | PHASE-013 | he-thong | G5: web phân hệ không import trang lõi — openCoreScreen (danh sách đóng), bộ lọc dùng chung vào ui-kit | — | — |
| [S013-13](PHASE-013-UI-KIT-CHUYEN-MODULE/40-MASTER-CHECKLIST.md#L31) | PHASE-013 | he-thong | G2: khung nhìn bizcityread cho kho, giá vốn, dòng bán, hoá đơn, đầu chứng từ (ADR-0026) | — | — |
| [S013-14](PHASE-013-UI-KIT-CHUYEN-MODULE/40-MASTER-CHECKLIST.md#L32) | PHASE-013 | he-thong | Tài sản vào Kernel (phương án A): apps/api/src/modules/assets → Kernel, tai-san chỉ còn giao diện module — ch… | — | — |
| [S014-3](PHASE-014-CLI-TEMPLATE-CA-CHUAN/40-MASTER-CHECKLIST.md#L13) | PHASE-014 | he-thong | Lane runtime CONF-RUN / CONF-UPG | — | — |
| [S014-6](PHASE-014-CLI-TEMPLATE-CA-CHUAN/40-MASTER-CHECKLIST.md#L16) | PHASE-014 | he-thong | Standard 1.0.0 | — | — |
| [S015-1](PHASE-015-CELL-WORDPRESS/40-MASTER-CHECKLIST.md#L11) | PHASE-015 | he-thong | adapters/cell: khoá 1API, bốn bước, PKCE | — | — |
| [S015-2](PHASE-015-CELL-WORDPRESS/40-MASTER-CHECKLIST.md#L12) | PHASE-015 | he-thong | Cầu MCP /api/v1/cell/mcp, web chat, core.notify.send | — | — |
| [S015-4](PHASE-015-CELL-WORDPRESS/40-MASTER-CHECKLIST.md#L14) | PHASE-015 | he-thong | adapters/wordpress + ledger-php-sdk | — | — |
| [S015-5](PHASE-015-CELL-WORDPRESS/40-MASTER-CHECKLIST.md#L15) | PHASE-015 | he-thong | Dịch vụ AI qua Cell: đọc hoá đơn, gợi ý lý do | — | — |
| [S016-1](PHASE-016-TAI-LON-ADAPTER/40-MASTER-CHECKLIST.md#L11) | PHASE-016 | he-thong | Hàng đợi trước định khoản (eventinbox), partition sổ cái theo năm | — | — |
| [S016-2](PHASE-016-TAI-LON-ADAPTER/40-MASTER-CHECKLIST.md#L12) | PHASE-016 | he-thong | Benchmark tải có báo cáo | — | — |
| [S016-3](PHASE-016-TAI-LON-ADAPTER/40-MASTER-CHECKLIST.md#L13) | PHASE-016 | he-thong | adapters/redis (đệm có huỷ theo phiên bản cấu hình, rate-limit) | — | — |
| [S016-4](PHASE-016-TAI-LON-ADAPTER/40-MASTER-CHECKLIST.md#L14) | PHASE-016 | he-thong | adapters/nats chuyển tiếp outbox | — | — |
| [S016-5](PHASE-016-TAI-LON-ADAPTER/40-MASTER-CHECKLIST.md#L15) | PHASE-016 | he-thong | adapters/oidc (Keycloak), Kong khi cần | — | — |
| [S016-6](PHASE-016-TAI-LON-ADAPTER/40-MASTER-CHECKLIST.md#L16) | PHASE-016 | he-thong | Helm chart infrastructure/helm/ | — | — |
| [S017-1](PHASE-017-BETA-HE-SINH-THAI/40-MASTER-CHECKLIST.md#L11) | PHASE-017 | he-thong | Module CRM do người ngoài viết chỉ bằng SDK | — | — |
| [S017-2](PHASE-017-BETA-HE-SINH-THAI/40-MASTER-CHECKLIST.md#L12) | PHASE-017 | he-thong | Module kho tách khỏi lõi | — | — |
| [S017-3](PHASE-017-BETA-HE-SINH-THAI/40-MASTER-CHECKLIST.md#L13) | PHASE-017 | he-thong | release.yml: cổng R-REL-4, tag ký, SBOM, kênh stable / LTS | — | — |
| [S017-4](PHASE-017-BETA-HE-SINH-THAI/40-MASTER-CHECKLIST.md#L14) | PHASE-017 | he-thong | 2 developer ngoài nhóm cài và viết module | — | — |
| [S017-5](PHASE-017-BETA-HE-SINH-THAI/40-MASTER-CHECKLIST.md#L15) | PHASE-017 | he-thong | Registry gói định khoản / module / kỹ năng có chữ ký | — | — |
| [S018-4](PHASE-018-GIAM-SAT-VAN-HANH/40-MASTER-CHECKLIST.md#L16) | PHASE-018 | he-thong | Đo mốc trên máy chủ thật: p50/p95/p99, pool, bộ nhớ, 5xx, R-KER-9 (a)–(d) — ca T018-1 | P0 | — |
| [S018-21](PHASE-018-GIAM-SAT-VAN-HANH/40-MASTER-CHECKLIST.md#L38) | PHASE-018 | he-thong | Giám sát (Loki, Tempo, Prometheus, Grafana) BẬT MẶC ĐỊNH ở bản cài Docker: include: trong docker-compose.yml,… | P1 | — |
| [S020-7](PHASE-020-KIEM-CHUAN-PHAP-LY-VN/40-MASTER-CHECKLIST.md#L25) | PHASE-020 | thue · tong-hop | Lane runtime: runner đọc rulepack / ca, chọn rulepack 4 bước (R-VNC-4), chạy ca kind: runtime qua cổng công k… | P0 | — |
| [S020-8](PHASE-020-KIEM-CHUAN-PHAP-LY-VN/40-MASTER-CHECKLIST.md#L26) | PHASE-020 | thue · tong-hop | C01 golden: test C01.4 (cùng docKey hai đơn vị); chốt G4 (Q020-3); mọi ca C01 có bằng chứng — ca T020-4 | P0 | — |
| [S020-9](PHASE-020-KIEM-CHUAN-PHAP-LY-VN/40-MASTER-CHECKLIST.md#L27) | PHASE-020 | thue · tong-hop | C08: ca runtime cho vai trò module / RBAC; C08.4, C08.6 chờ ADR-0011 (G3) — ca T020-5 | P0 | — |
| [S020-10](PHASE-020-KIEM-CHUAN-PHAP-LY-VN/40-MASTER-CHECKLIST.md#L28) | PHASE-020 | thue · tong-hop | C02: fixture vàng TT99 (hệ thống tài khoản, chuyển chế độ); đề xuất năng lực năm tài chính / chế độ kế toán c… | P0 | — |
| [S020-12](PHASE-020-KIEM-CHUAN-PHAP-LY-VN/40-MASTER-CHECKLIST.md#L30) | PHASE-020 | thue · tong-hop | CI gate: bước VN trong conformance.yml; FAIL / ERROR P0 chặn; evidence/; docs/compliance/RELEASE-CHECKLIST.md… | P0 | — |
| [S020-13](PHASE-020-KIEM-CHUAN-PHAP-LY-VN/40-MASTER-CHECKLIST.md#L31) | PHASE-020 | thue · tong-hop | Adapter POS mẫu + tài liệu dev cộng đồng (xét packages/vn-conformance — D020-1) | P1 | — |
| [S020-14](PHASE-020-KIEM-CHUAN-PHAP-LY-VN/40-MASTER-CHECKLIST.md#L32) | PHASE-020 | thue · tong-hop | report.html + trang chứng nhận plugin (nhãn D020-6) | P1 | — |
| [S020-25](PHASE-020-KIEM-CHUAN-PHAP-LY-VN/40-MASTER-CHECKLIST.md#L34) | PHASE-020 | thue · tong-hop | D020-11 (a)(b)(c): HT06 "Kiểm sổ" gọn — lượt kiểm lưu kết quả tự chẩn đoán cả sổ vào báo cáo (report.health, … | — | — |
| [S020-26](PHASE-020-KIEM-CHUAN-PHAP-LY-VN/40-MASTER-CHECKLIST.md#L35) | PHASE-020 | thue · tong-hop | D020-11 (d): "Thử với sổ mẫu" — tạo một đơn vị mẫu riêng có sẵn chứng từ (dùng bộ dữ liệu mẫu đang có), chuyể… | — | — |
| [S020-27](PHASE-020-KIEM-CHUAN-PHAP-LY-VN/40-MASTER-CHECKLIST.md#L36) | PHASE-020 | thue · tong-hop | D020-11 (a): quy trình phát hành — Bizcity (người duyệt kế toán / thuế, S020-15) rà căn cứ từng rulepack rồi … | — | — |
| [S021-17](PHASE-021-TRAM-TIEN-KIEM-DAU-VAO/40-MASTER-CHECKLIST.md#L28) | PHASE-021 | chung-tu | Thực tập sinh thử thật trên dữ liệu demo (ba chứng từ hỏng mẫu), biên bản evidence/W3-<ngày>.md | P1 | — |
| [S021-21](PHASE-021-TRAM-TIEN-KIEM-DAU-VAO/40-MASTER-CHECKLIST.md#L32) | PHASE-021 | chung-tu | Trang bài học đủ ví dụ sai / đúng / vì sao cho mọi mã; kế toán trưởng đọc lại câu chữ | P1 | — |
| [S022-10](PHASE-022-GIA-DINH-LOI-DANH-GIA-THEO-VAI/40-MASTER-CHECKLIST.md#L22) | PHASE-022 | tong-hop | Kiểm mới W2 đợt sau: TAXBOOKMATCH, MANUALSENSITIVE, COSTUNITSPIKE, YEARENDOPEN, DEBT, DEPOSITAGED, TRANSFERUN… | P1 | — |
| [S022-19](PHASE-022-GIA-DINH-LOI-DANH-GIA-THEO-VAI/40-MASTER-CHECKLIST.md#L31) | PHASE-022 | tong-hop | RV-R1-06: khay Mã tra cứu hiện nút "Cách khắc phục" (RemedyView) (nút bật / tắt + RemedyView compact dưới dòn… | P2 | — |
| [S022-20](PHASE-022-GIA-DINH-LOI-DANH-GIA-THEO-VAI/40-MASTER-CHECKLIST.md#L32) | PHASE-022 | tong-hop | RV-R1-06: ghi bước lỗi vào span OTel (bizcity.error.step trong TRACEATTRIBUTES + OBSERVABILITY §1.1) — chờ PH… | P3 | — |
| [S023-4](PHASE-023-THE-TAI-KHOAN/40-MASTER-CHECKLIST.md#L15) | PHASE-023 | danh-muc | Hợp đồng bizcityaccountcard@1 (docs/contracts/BIZCITY-ACCOUNT-CARD-v1.md + schema), packages/contracts/src/ac… | P0 | — |
| [S023-6](PHASE-023-THE-TAI-KHOAN/40-MASTER-CHECKLIST.md#L17) | PHASE-023 | danh-muc | Check SC-ACC-1 (DOCS): đủ trường, soDu khớp normalside gói nền, both có viSaoLuongTinh, trackpartner có viSao… | P0 | — |
| [S023-7](PHASE-023-THE-TAI-KHOAN/40-MASTER-CHECKLIST.md#L18) | PHASE-023 | danh-muc | Action đọc core.account.card (accounts:read; lớp 3 theo ledger:read): dư Nợ / dư Có tách theo đối tượng tại n… | P0 | — |
| [S023-8](PHASE-023-THE-TAI-KHOAN/40-MASTER-CHECKLIST.md#L19) | PHASE-023 | danh-muc | Web: thẻ ở ACC1 (ngăn phải), AccountPicker nhãn + một câu, form ACC1 giải thích ô lưỡng tính — ca T023-3 | P0 | — |
| [S023-9](PHASE-023-THE-TAI-KHOAN/40-MASTER-CHECKLIST.md#L20) | PHASE-023 | danh-muc | Sổ chi tiết tài khoản, cân đối phát sinh: dòng tóm tắt; tài khoản both hai cột dư theo đối tượng | P0 | — |
| [S023-10](PHASE-023-THE-TAI-KHOAN/40-MASTER-CHECKLIST.md#L21) | PHASE-023 | danh-muc | remedy.why (mở rộng bizcityremedy@1 1.1): khai ở validateLines (đối tượng, tổng hợp, ngừng dùng), ACCOUNTWRON… | P0 | — |
| [S023-11](PHASE-023-THE-TAI-KHOAN/40-MASTER-CHECKLIST.md#L22) | PHASE-023 | danh-muc | Chế độ học: khoá bizcity.ui.learningmode (registry, theo người dùng), chữ T xem trước bằng định khoản thử tro… | P1 | — |
| [S023-12](PHASE-023-THE-TAI-KHOAN/40-MASTER-CHECKLIST.md#L23) | PHASE-023 | danh-muc | Trang Học theo vai: 3 bài (thu ngân · kế toán viên · kế toán trưởng) trên tenant mẫu, chấm ngay; gợi ý theo b… | P1 | — |
| [S023-13](PHASE-023-THE-TAI-KHOAN/40-MASTER-CHECKLIST.md#L24) | PHASE-023 | danh-muc | 🟡 2026-11-02: danh mục luật ở packages/contracts/src/catalog-hint.ts (TS, máy đọc); còn tài liệu hợp đồng + … | P0 | — |
| [S023-18](PHASE-023-THE-TAI-KHOAN/40-MASTER-CHECKLIST.md#L29) | PHASE-023 | danh-muc | Ghi nhận cảnh báo hiện ở thẻ đối tượng / tài khoản và Bàn đánh giá vai kiểm soát; bizcitycatalogwarnacktotal{… | P1 | — |
| [S024-10](PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/40-MASTER-CHECKLIST.md#L21) | PHASE-024 | danh-muc · kho | kiem-nang-cap.sh: so tồn theo mã trước / sau nâng cấp; DG-ITEM-3 = 0 sau điền ngược — ca T024-6 | P0 | — |
| [S024-12](PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/40-MASTER-CHECKLIST.md#L23) | PHASE-024 | danh-muc · kho | Costing theo itemid; bizcitycosting; costingitemsunpriced | P1 | — |
| [S024-13](PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/40-MASTER-CHECKLIST.md#L24) | PHASE-024 | danh-muc · kho | Diagnostics DG-ITEM-1..5, STOCKLEDGERMATCH theo item, remedy; chặn khoá kỳ với 1 / 3 / 4 — ca T024-7 | P0 | — |
| [S024-14](PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/40-MASTER-CHECKLIST.md#L25) | PHASE-024 | danh-muc · kho | Ca giả định F24-ITEM- (danh mục PHASE-022, lane scenario): mã lạ, mã trùng hiệu lực, đổi mã có dòng sổ, gộp m… | P0 | — |
| [S024-15](PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/40-MASTER-CHECKLIST.md#L26) | PHASE-024 | danh-muc · kho | Số đo bizcityitem, bizcitypostingmapping, bizcitypostingdefaultgroupfallbacktotal, bizcityinventorynegativeit… | P0 | — |
| [S024-17](PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/40-MASTER-CHECKLIST.md#L28) | PHASE-024 | danh-muc · kho | Web: HT09 Quy định, thẻ mặt hàng (3 lớp), validator trong form + nhập Excel, đổi mã / gộp mã có xem trước, tr… | P0 | — |
| [S024-18](PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/40-MASTER-CHECKLIST.md#L29) | PHASE-024 | danh-muc · kho | Hướng dẫn: docs/huong-dan/mat-hang.md (mã có phiên bản, phân loại, gộp), quy-dinh-du-lieu-hang-hoa.md; docs/a… | P1 | — |
| [S024-20](PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/40-MASTER-CHECKLIST.md#L31) | PHASE-024 | danh-muc · kho | Hạng thay đổi 0–3 + Impact + Gate A (hạng 3): core.<entity>.impact, reclassify (mô phỏng → duyệt → kích hoạt)… | P0 | — |
| [S024-21](PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/40-MASTER-CHECKLIST.md#L32) | PHASE-024 | danh-muc · kho | Tài khoản: phiên bản hệ thống tài khoản + ánh xạ + chứng từ chuyển số dư (nối ADR-0013); báo cáo nhiều kỳ đọc… | P1 | — |
| [S024-22](PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/40-MASTER-CHECKLIST.md#L33) | PHASE-024 | danh-muc · kho | HT09 → "Quy định dữ liệu danh mục"; thẻ khách hàng / chi nhánh cùng khuôn; hộp thoại "Thay đổi" tự xếp hạng | P1 | — |
| [S024-24](PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/40-MASTER-CHECKLIST.md#L35) | PHASE-024 | danh-muc · kho | why + rule trong lỗi / remedy cho IN-ITEM-, DG-ITEM-, trigger bất biến; SC-FIX-2 | P0 | — |
| [S024-25](PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/40-MASTER-CHECKLIST.md#L36) | PHASE-024 | danh-muc · kho | Manifest conformsTo (bizcitymodule@1 1.5) bật ca chạy máy; module check in bảng tuân thủ; template starter có… | P0 | — |
| [S024-26](PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/40-MASTER-CHECKLIST.md#L37) | PHASE-024 | danh-muc · kho | HT09 cho CEO (hậu quả tiền, ai làm), hộp thoại "Thay đổi" tự xếp hạng, hướng dẫn 1 trang | P1 | — |
| [S024-30](PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/40-MASTER-CHECKLIST.md#L41) | PHASE-024 | danh-muc · kho | Số đo nháp / bể theo tuổi, alert, Bàn đánh giá | P1 | — |
| [S024-31](PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/40-MASTER-CHECKLIST.md#L42) | PHASE-024 | danh-muc · kho | MCP đọc core.findings.explain, core.intake.get, core.item.get | P1 | — |
| [S024-32](PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/40-MASTER-CHECKLIST.md#L43) | PHASE-024 | danh-muc · kho | UI theo bản mẫu hai-cong.html | P1 | — |
| [S024-33](PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/40-MASTER-CHECKLIST.md#L44) | PHASE-024 | danh-muc · kho | Bỏ suy tài khoản kho từ tiền tố ở packages/kernel/src/modules/posting/rules/stock.rule.ts:55 (startsWith('15'… | P0 | — |
| [S025-5](PHASE-025-ACCOUNTING-CONTINUITY/40-MASTER-CHECKLIST.md#L10) | PHASE-025 | tong-hop · kho | Bảng valuationlayers, valuationlayersources, costallocations (chỉ thêm, RLS, trigger) | P0 | — |
| [S025-6](PHASE-025-ACCOUNTING-CONTINUITY/40-MASTER-CHECKLIST.md#L11) | PHASE-025 | tong-hop · kho | Engine bình quân ghi lớp bể + phân bổ; tổng phân bổ = giá vốn ghi sổ — ca T025-2 | P0 | — |
| [S025-7](PHASE-025-ACCOUNTING-CONTINUITY/40-MASTER-CHECKLIST.md#L12) | PHASE-025 | tong-hop · kho | costingmethod trong postingpolicyversions; FIFO, bình quân liên hoàn, đích danh; phân bổ lại khi có phiếu ghi… | P1 | — |
| [S025-8](PHASE-025-ACCOUNTING-CONTINUITY/40-MASTER-CHECKLIST.md#L13) | PHASE-025 | tong-hop · kho | documentlineid ổn định giữa phiên bản chứng từ (eventid, linekey); originallineid trên dòng trả / huỷ | P0 | — |
| [S025-9](PHASE-025-ACCOUNTING-CONTINUITY/40-MASTER-CHECKLIST.md#L14) | PHASE-025 | tong-hop · kho | Cổng C trong bizcityfindings@1; mã CT-MD/INV/COST/REV/ACC/REC/PER/LIN- có vì sao, cách sửa, căn cứ | P0 | — |
| [S025-10](PHASE-025-ACCOUNTING-CONTINUITY/40-MASTER-CHECKLIST.md#L15) | PHASE-025 | tong-hop · kho | Engine Gate C: theo sự kiện sau ghi sổ, theo kỳ (đêm / trước khoá); continuitychecks chỉ thêm — ca T025-4 | P0 | — |
| [S025-11](PHASE-025-ACCOUNTING-CONTINUITY/40-MASTER-CHECKLIST.md#L16) | PHASE-025 | tong-hop · kho | Khoá kỳ đòi Gate C không còn mã chặn (R-CONT-6) — ca T025-5 | P0 | — |
| [S025-12](PHASE-025-ACCOUNTING-CONTINUITY/40-MASTER-CHECKLIST.md#L17) | PHASE-025 | tong-hop · kho | SC-CONT-1: không có API / action ghi trạng thái "đạt" của mã CT- (R-CONT-7) | P1 | — |
| [S025-13](PHASE-025-ACCOUNTING-CONTINUITY/40-MASTER-CHECKLIST.md#L18) | PHASE-025 | tong-hop · kho | Màn Dòng sự kiện của kỳ + checklist một sự kiện | P1 | — |
| [S025-14](PHASE-025-ACCOUNTING-CONTINUITY/40-MASTER-CHECKLIST.md#L19) | PHASE-025 | tong-hop · kho | Màn Sẵn sàng khoá kỳ (6 điều kiện, thanh tiến độ, nút khoá kỳ có điều kiện) — ca T025-6 | P0 | — |
| [S025-15](PHASE-025-ACCOUNTING-CONTINUITY/40-MASTER-CHECKLIST.md#L20) | PHASE-025 | tong-hop · kho | Bàn đánh giá: % giá vốn giải thích được, số sự kiện đạt; số đo bizcitycontinuity | P1 | — |
| [S025-16](PHASE-025-ACCOUNTING-CONTINUITY/40-MASTER-CHECKLIST.md#L23) | PHASE-025 | tong-hop · kho | Hướng dẫn: "Hành trình mặt hàng", "Sẵn sàng khoá kỳ"; bài học từng mã CT- | P1 | — |
| [S025-17](PHASE-025-ACCOUNTING-CONTINUITY/40-MASTER-CHECKLIST.md#L21) | PHASE-025 | tong-hop · kho | Mặc định bình quân gia quyền tháng cho mọi đơn vị: costingmethod = weightedperiod khi tạo đơn vị / chưa khai … | P1 | — |
| [S025-18](PHASE-025-ACCOUNTING-CONTINUITY/40-MASTER-CHECKLIST.md#L22) | PHASE-025 | tong-hop · kho | Khoá kỳ đọc Gate C (20 §6): CT- vào runDiagnostics + close-checks; phân mức toàn vẹn (chặn trừ khi chấp nhận)… | P0 | — |
| [S026-5](PHASE-026-MASTER-DATA-GOVERNANCE/40-MASTER-CHECKLIST.md#L16) | PHASE-026 | danh-muc | itemclasses.path + kiểm vòng; quan hệ cha–con có hiệu lực; báo cáo kho gom theo cấp bất kỳ — ca T026-G3 | P0 | — |
| [S026-6](PHASE-026-MASTER-DATA-GOVERNANCE/40-MASTER-CHECKLIST.md#L23) | PHASE-026 | danh-muc | tenantgroups, thành viên + vai (ho / warehouse / store / legalentity), MST tỉnh; danh mục nhóm nhận về đơn vị… | P1 | — |
| [S026-7](PHASE-026-MASTER-DATA-GOVERNANCE/40-MASTER-CHECKLIST.md#L24) | PHASE-026 | danh-muc | Cặp chứng từ liên đơn vị + intercompanyrefs; giá chuyển theo bên gửi; báo cáo nhóm loại trừ; mã CT-IC- — ca T… | P1 | — |
| [S026-8](PHASE-026-MASTER-DATA-GOVERNANCE/40-MASTER-CHECKLIST.md#L17) | PHASE-026 | danh-muc | Nhóm hạch toán theo ngày; chartversions, accountmappings, phiếu chuyển số dư (ADR-0018) — ca T026-G6 | P0 | — |
| [S026-9](PHASE-026-MASTER-DATA-GOVERNANCE/40-MASTER-CHECKLIST.md#L18) | PHASE-026 | danh-muc | Bốn lớp thay đổi ở Gate A (changeClass trong phản hồi validate / save); nháp cho đối tượng; lớp 3 bắt buộc xe… | P0 | — |
| [S026-12](PHASE-026-MASTER-DATA-GOVERNANCE/40-MASTER-CHECKLIST.md#L21) | PHASE-026 | danh-muc | MasterDataFrame bốn thẻ, gắn vào form mặt hàng, đối tượng, tài khoản, chi nhánh, kho; trang Trung tâm dữ liệu… | P0 | — |
| [S026-13](PHASE-026-MASTER-DATA-GOVERNANCE/40-MASTER-CHECKLIST.md#L25) | PHASE-026 | danh-muc | Truy vết đối tượng (/lineage/partners/:id) và tài khoản (/lineage/accounts/:code); thẻ Truy vết cho hai loại … | P1 | — |
| [S026-17](PHASE-026-MASTER-DATA-GOVERNANCE/40-MASTER-CHECKLIST.md#L26) | PHASE-026 | danh-muc | Nhập Excel đối tượng (hiện chỉ có partners/upsert); mapping chính sách theo phạm vi nhóm | P1 | — |
| [S026-18](PHASE-026-MASTER-DATA-GOVERNANCE/40-MASTER-CHECKLIST.md#L28) | PHASE-026 | danh-muc | Phân tích tác động hàng loạt (đổi cây nhóm, đổi chế độ); trợ lý AI hướng dẫn kế toán từ thư viện mã; bộ kiểm … | P2 | — |
| [S027-6](PHASE-027-CORE-KE-TOAN-CHO-DEV/40-MASTER-CHECKLIST.md#L11) | PHASE-027 | he-thong | Q027-1 giải thích theo vai + SC-ERR-2 | P1 | — |
| [S027-7](PHASE-027-CORE-KE-TOAN-CHO-DEV/40-MASTER-CHECKLIST.md#L12) | PHASE-027 | he-thong | Q027-2 sổ tay theo action bizcitysotay@1 + SC-SOTAY-1..5, làm thử mua-hang | P1 | — |
| [S027-8](PHASE-027-CORE-KE-TOAN-CHO-DEV/40-MASTER-CHECKLIST.md#L13) | PHASE-027 | he-thong | Q027-3 quy tắc cho skill | P2 | — |
| [S027-9](PHASE-027-CORE-KE-TOAN-CHO-DEV/40-MASTER-CHECKLIST.md#L14) | PHASE-027 | he-thong | Q027-4 cổng phát hành (CI xanh, bảo vệ main, SBOM) | P1 | — |
| [S028-11](PHASE-028-CORE-AUTHORIZATION-PLUGIN-ROLE-EDITOR/40-MASTER-CHECKLIST.md#L20) | PHASE-028 | he-thong | W6: S-5..S-n vào pillar VII tru-cot.json, SC-AUTH-01..12 | P1 | — |
| [S029-6](PHASE-029-CHUAN-HOA-CHUNG-TU-GOC-TRUY-VET/40-MASTER-CHECKLIST.md#L15) | PHASE-029 | chung-tu | Migration người sửa / lý do cho phiên bản sự việc; IN-DOC-REASON (warn) | P1 | — |
| [S029-7](PHASE-029-CHUAN-HOA-CHUNG-TU-GOC-TRUY-VET/40-MASTER-CHECKLIST.md#L16) | PHASE-029 | chung-tu | module check bắt module nộp sổ không qua W2a; DG-DOC- lane SQL | P1 | — |
| [S029-11](PHASE-029-CHUAN-HOA-CHUNG-TU-GOC-TRUY-VET/40-MASTER-CHECKLIST.md#L21) | PHASE-029 | chung-tu | Chứng từ documents + documentmeta (mô hình posts / postmeta), ctx.documents.transition, quan hệ có đóng hiệu … | P1 | — |
| [S029-12](PHASE-029-CHUAN-HOA-CHUNG-TU-GOC-TRUY-VET/40-MASTER-CHECKLIST.md#L22) | PHASE-029 | chung-tu | Xoá an toàn ở CSDL: thu hồi DELETE, hàm xoá đọc mdreferences, bỏ CASCADE, ngừng dùng cho bảng thiếu cột | P0 | — |
| [S029-14](PHASE-029-CHUAN-HOA-CHUNG-TU-GOC-TRUY-VET/40-MASTER-CHECKLIST.md#L24) | PHASE-029 | chung-tu | Kiểm đường ghi ngoài action mang tenant / actor / nguồn / correlation (ECP-02) | P2 | — |
| [S029-15](PHASE-029-CHUAN-HOA-CHUNG-TU-GOC-TRUY-VET/40-MASTER-CHECKLIST.md#L25) | PHASE-029 | chung-tu | Ánh xạ định danh ngoài, con trỏ đồng bộ, nhật ký từng lần kéo, đối chiếu theo cửa sổ | P1 | — |
| [S029-16](PHASE-029-CHUAN-HOA-CHUNG-TU-GOC-TRUY-VET/40-MASTER-CHECKLIST.md#L26) | PHASE-029 | chung-tu | Sổ KPI có phiên bản; dòng báo cáo tài chính thành định nghĩa có phiên bản | P2 | — |
| [S029-18](PHASE-029-CHUAN-HOA-CHUNG-TU-GOC-TRUY-VET/40-MASTER-CHECKLIST.md#L28) | PHASE-029 | chung-tu | Bảng điểm 17 trụ cột theo bằng chứng (signal, foundation), HT10 theo bốn nhóm | P0 | — |
| [S029-20](PHASE-029-CHUAN-HOA-CHUNG-TU-GOC-TRUY-VET/40-MASTER-CHECKLIST.md#L30) | PHASE-029 | chung-tu | Gộp đối tượng theo khuôn 0068 | P1 | — |
| [S029-21](PHASE-029-CHUAN-HOA-CHUNG-TU-GOC-TRUY-VET/40-MASTER-CHECKLIST.md#L31) | PHASE-029 | chung-tu | SDK: module đăng ký chẩn đoán / luật kiểm; manifest objects / fields / rules / diagnostics | P1 | — |
| [S029-22](PHASE-029-CHUAN-HOA-CHUNG-TU-GOC-TRUY-VET/40-MASTER-CHECKLIST.md#L32) | PHASE-029 | chung-tu | Khoá checksum migration 0034 → hiện tại; migrate.ts ghi checksum | P1 | — |
| [S029-24](PHASE-029-CHUAN-HOA-CHUNG-TU-GOC-TRUY-VET/40-MASTER-CHECKLIST.md#L34) | PHASE-029 | chung-tu | Mã hoá bí mật kết nối khi lưu; phân loại dữ liệu nhạy cảm | P1 | — |
| [S029-27](PHASE-029-CHUAN-HOA-CHUNG-TU-GOC-TRUY-VET/40-MASTER-CHECKLIST.md#L37) | PHASE-029 | chung-tu | Báo cáo tài chính, cân đối phát sinh, tuổi nợ đi thẳng tới bút toán | P2 | — |
| [S029-28](PHASE-029-CHUAN-HOA-CHUNG-TU-GOC-TRUY-VET/40-MASTER-CHECKLIST.md#L41) | PHASE-029 | chung-tu | Khớp danh mục sự kiện với hợp đồng (module.enabled / disabled, sự kiện chưa phát); hạn idempotency vào regist… | P2 | — |
| [S030-10](PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/40-MASTER-CHECKLIST.md#L17) | PHASE-030 | mua-hang · kho · ban-hang | Ca chạy được apps/api/test/golden/T030-MH.test.ts (mua hàng đã có mã) + T030-CORE-1..6; chứng minh khuôn; dòn… | P0 | — |
| [S030-11](PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/40-MASTER-CHECKLIST.md#L18) | PHASE-030 | mua-hang · kho · ban-hang | Chuyển blueprint P0 về docs/nghiep-vu/ban-hang/, docs/nghiep-vu/kho/; cập nhật docs/nghiep-vu/08-mua-hang.md … | P0 | — |
| [S030-15](PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/40-MASTER-CHECKLIST.md#L22) | PHASE-030 | mua-hang · kho · ban-hang | Seed khoá tham số pháp lý VN vào vn-rulepacks (danh sách khoá + legalRef từ Erp-vn data/legalparams.xml, giá … | P1 | — |
| [S030-16](PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/40-MASTER-CHECKLIST.md#L23) | PHASE-030 | mua-hang · kho · ban-hang | Mở phase code từng module theo ADR-0024: modules/ban-hang, modules/kho (P0); modules/tam-ung, modules/ngan-ha… | — | — |
| [S030-17](PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/40-MASTER-CHECKLIST.md#L24) | PHASE-030 | mua-hang · kho · ban-hang | 70-REFLECT sau module đầu tiên: khuôn thiếu mục nào; ca nào không viết được bằng bất biến sổ | P2 | — |
| [S030-21](PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/40-MASTER-CHECKLIST.md#L28) | PHASE-030 | mua-hang · kho · ban-hang | Bộ chuẩn 17: luật R-MSTD-1..12 vào docs/rules/ + CANON §3; họ finding DOC-, PARAM-, <MODULE>- vào bizcityfind… | P0 | — |
| [S030-23](PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/40-MASTER-CHECKLIST.md#L30) | PHASE-030 | mua-hang · kho · ban-hang | Bỏ đảo thừa (19 §2): phiếu mua đã duyệt sửa qua bản điều chỉnh (không cancelIn), phiếu chi kèm giữ docKey, kh… | P0 | — |
| [S030-24](PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/40-MASTER-CHECKLIST.md#L31) | PHASE-030 | mua-hang · kho · ban-hang | Cổng nhận sự việc G1–G5: trước hết G5 (cùng phiên bản khác băm → CONFLICT có mã; force lưu bản cũ); trường so… | P0 | — |
| [S030-25](PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/40-MASTER-CHECKLIST.md#L32) | PHASE-030 | mua-hang · kho · ban-hang | Golden T030-DOC-1..9, T030-AUTH-1..5 (19 §5) | P1 | — |
| [S030-26](PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/40-MASTER-CHECKLIST.md#L33) | PHASE-030 | mua-hang · kho · ban-hang | Chẩn đoán tuyến nguồn → sổ DG-DOC-CHAIN-1..5 trên bảng sẵn có (19 §6) | P1 | — |
| [S030-29](PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/40-MASTER-CHECKLIST.md#L36) | PHASE-030 | mua-hang · kho · ban-hang | bizcityevidence@1 mở rộng = sổ cổng (21 §2): cột gates, source, basisused (migration ≥ 0076); ghi cả lần bị c… | P0 | — |
| [S030-33](PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/40-MASTER-CHECKLIST.md#L40) | PHASE-030 | mua-hang · kho · ban-hang | Golden T030-GATE-1..4 (21 §5) | P1 | — |
| [S030-34](PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/40-MASTER-CHECKLIST.md#L41) | PHASE-030 | mua-hang · kho · ban-hang | HT09 mở sang luật nhập chứng từ ENTRY- (điều kiện theo loại / lý do / nhóm tài khoản / bên; yêu cầu chiều phâ… | P1 | — |
| [S030-35](PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/40-MASTER-CHECKLIST.md#L42) | PHASE-030 | mua-hang · kho · ban-hang | Bộ chuyển đổi lfood-legal-params@1 (120 tham số Erp-vn, chủ dự án xuất 06/11) → vn-rulepacks; thuế suất GTGT … | P1 | — |
| [S032-9](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L18) | PHASE-032 | kho | Cửa nạp: lô trên dòng lotNo / expDate (có, 0098); còn originalLineRef (open-silk #815, gồm dòng transfer — nh… | P0 | — |
| [S032-11](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L20) | PHASE-032 | kho | Chữ chốt W2: khuôn valuationlayers, valuationlayersources, costallocations, costingruns; CostingResult; tham … | P0 | — |
| [S032-12](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L21) | PHASE-032 | kho | Migration bốn bảng (chỉ thêm, trigger supersededby / journalentryid một lần, không cột account); SC-INV-1 / S… | P0 | — |
| [S032-13](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L22) | PHASE-032 | kho | Engine bình quân tháng trên lớp (periodpool): hàm thuần packages/contracts/src/costing/average.ts; costing.ru… | P0 | — |
| [S032-14](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L23) | PHASE-032 | kho | T032-P1 parity trên fixture + bản sao dữ liệu thật (ẩn danh): đơn giá 4 lẻ, giá trị xuất từng dòng, tồn cuối,… | P0 | — |
| [S032-15](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L24) | PHASE-032 | kho | Rule Contract core.costing.method@1 (weightedaverageperiod · fifo · specificidentification; spec, vectors), đ… | P0 | — |
| [S032-16](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L25) | PHASE-032 | kho | FIFO + đích danh trên lớp (receipt, lotid → itemlots.id); hàm thuần fifo.ts, specific.ts; opening cho kỳ chuy… | P0 | — |
| [S032-18](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L27) | PHASE-032 | kho | Chuyển kho giữ giá trị (chuyển lớp), cặp chứng từ liên đơn vị + core.intercompany.pricing@1 — T032-G6, G7 | P1 | — |
| [S032-19](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L28) | PHASE-032 | kho | stockcount docType (K-030-4) + core.inventory.count.snapshot; chênh → stockadjustment theo lý do; T032-G5 | P1 | — |
| [S032-20](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L29) | PHASE-032 | kho | Cổng: CT-INV-001..004, DG-CLOSE-1 / 2; Sẵn sàng khoá kỳ đọc costingruns (R-INV-7), chấp nhận có lý do; đối so… | P0 | — |
| [S032-21](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L30) | PHASE-032 | kho | Golden chặn phát hành T032-G8 (đổi SKU), T032-G9 (đổi phương pháp, kỳ chuyển đổi, trả hàng chéo năm) vào CI c… | P0 | — |
| [S032-22](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L31) | PHASE-032 | kho | Lineage qua lớp: bizcitylineage@1 0.4.0 thêm nút lot, layer, allocation, run; CostExplain theo phương pháp; m… | P1 | — |
| [S032-23](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L32) | PHASE-032 | kho | Màn Kho › Lô & hạn dùng; ô chọn lô trong @bizcity/ui-kit (gợi ý, lý do khác gợi ý, cảnh báo); POS dùng pick-l… | P1 | — |
| [S032-24](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L33) | PHASE-032 | kho | Màn Tính giá vốn theo lần tính (lớp, phân bổ, mã kiểm, so sánh, settle); Sẵn sàng khoá kỳ phần giá vốn; hướng… | P1 | — |
| [S032-25](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L34) | PHASE-032 | kho | Skill open-ketoan-standard C1 / C2 cập nhật trạng thái thật (FIFO ✅ khi W3 xong; lô ✅ khi W1); docs/core/ hướ… | P2 | — |
| [S032-26](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L35) | PHASE-032 | kho | Sổ đăng ký phép kiểm một chỗ: mã PC-001..023, nhịp (ngày · tuần · kỳ), mức theo nhịp, remedy, chủ việc; ánh x… | P0 | — |
| [S032-28](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L37) | PHASE-032 | kho | Khoá kỳ kéo theo mọi chi nhánh cùng nhóm tính giá (PC-015); không khoá lẻ một chi nhánh khi giá vốn là của nh… | P0 | — |
| [S032-29](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L38) | PHASE-032 | kho | sourceDigest lúc kiểm, kiểm lại trong cùng giao dịch khoá (PC-021); đầu kỳ = snapshot cuối kỳ trước, mở lại k… | P0 | — |
| [S032-32](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L41) | PHASE-032 | kho | Chốt tuần (mềm): kế toán đánh dấu Đã xem tuần — mọi việc của tuần có người nhận hoặc lý do; không khoá dữ liệ… | P1 | — |
| [S032-33](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L42) | PHASE-032 | kho | Bảng điểm tháng: tổng các tuần + phép kiểm chỉ chạy ở kỳ + kết quả khoá; lưu cùng nhật ký khoá làm hồ sơ bằng… | P1 | — |
| [S032-34](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L43) | PHASE-032 | kho | Ma trận thời gian tiêu chí × tuần / tháng (60 §10): đọc bản chụp S032-31 / 33, mốc M0..M4 từ checklist; GET /… | P1 | — |
| [S032-37](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L46) | PHASE-032 | kho | SDK defineCheck + extensions.checks của bizcitymodule@1 (R-DIAG-15) | P1 | — |
| [S032-38](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L47) | PHASE-032 | kho | Bảng "trường cần để kiểm" theo loại chứng từ ở bizcityledgerintake@1; trạng thái "không kiểm được" trên bàn (… | P1 | — |
| [S035-4](PHASE-035-HT11-MODULES-MUC-DAT/40-MASTER-CHECKLIST.md#L13) | PHASE-035 | he-thong | B2 — apps/api/src/modules/system/modules.routes.ts: GET /api/v1/system/modules (sổ + mức ô D035-2 + việc kèm … | P0 | — |
| [S035-5](PHASE-035-HT11-MODULES-MUC-DAT/40-MASTER-CHECKLIST.md#L14) | PHASE-035 | he-thong | B3 — apps/web/src/features/system/ModulesPage.tsx (HT11, ?xem=<key>, lọc chưa đạt / người làm / ưu tiên, dùng… | P0 | — |
| [S035-6](PHASE-035-HT11-MODULES-MUC-DAT/40-MASTER-CHECKLIST.md#L15) | PHASE-035 | he-thong | B4 — SC-MODS-1 (chặn: phủ 100 % phan-he/ và mã màn menu.ts), SC-MODS-2 (việc có modules[]; baseline phase ≤ 0… | P0 | — |
| [S035-7](PHASE-035-HT11-MODULES-MUC-DAT/40-MASTER-CHECKLIST.md#L16) | PHASE-035 | he-thong | B6 — docs/huong-dan/modules-muc-dat.md; nếp rà hằng tuần (00 §5) vào AGENTS.md + RULE-FLOW; in HT11 cùng HT10 | P1 | — |
| [S035-8](PHASE-035-HT11-MODULES-MUC-DAT/40-MASTER-CHECKLIST.md#L17) | PHASE-035 | he-thong | B5 — thẻ Việc <phân hệ> hôm nay (kho, mua hàng, bán hàng, quỹ, công nợ, thuế, tài sản, danh mục): component c… | P1 | — |
| [S036-10](PHASE-036-THIET-LAP-NHANH-DU-LIEU-MAU/40-MASTER-CHECKLIST.md#L20) | PHASE-036 | he-thong | B7 — nghiệm thu T036-1..8 trên CSDL sạch, ảnh màn, cập nhật docs/huong-dan/ | P1 | — |
| [S037-3](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L12) | PHASE-037 | danh-muc · mua-hang · kho · ban-hang | Rà mã cũ thành bảng tác động: excludecost, giftqty, "lấy quà giá 0 trước", lineType, mã nhóm 8, sale.promo.co… | P0 | — |
| [S037-4](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L13) | PHASE-037 | danh-muc | Khuôn bizcitycombo@1 (zod, kiểu, JSON Schema), ca mẫu hợp lệ / không hợp lệ | P0 | — |
| [S037-5](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L14) | PHASE-037 | danh-muc | Sổ combo trên Policy Registry: core.combo.definition@1, bảng combo, combocodes, RLS, trigger bản đã phát hành… | P0 | — |
| [S037-6](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L15) | PHASE-037 | danh-muc | Màn Combo (hai thẻ Mua · Bán, dòng thời gian phiên bản, không nút tạo mặt hàng); phân giải mã combo / mã vạch… | P0 | — |
| [S037-7](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L16) | PHASE-037 | mua-hang | Năm nguồn quà ở khuôn chung; ánh xạ lineType (giftseller · giftconsumer) → commercialRole + giftSource, dữ li… | P0 | — |
| [S037-8](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L17) | PHASE-037 | mua-hang | Chính sách core.combo.gifttreatment@1 (định giá · ghi tồn · lên thuế) + màn Nguồn quà & cách xử lý | P0 | — |
| [S037-9](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L18) | PHASE-037 | danh-muc · mua-hang · kho · ban-hang | Mở rộng khuôn chứng từ: comboInstances[], comboInstanceId, comboLineRef, commercialRole, giftSource, receiptS… | P0 | — |
| [S037-10](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L19) | PHASE-037 | mua-hang | Rule Contract purchase.promogift@1 (spec, vectors) cho mặt mua | P0 | — |
| [S037-11](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L20) | PHASE-037 | danh-muc · mua-hang · kho · ban-hang | Phiếu nhận / đơn mua theo combo: chọn combo ra dòng hàng thật, lưu lần thực hiện cùng giao dịch chứng từ; 3+1… | P0 | — |
| [S037-12](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L21) | PHASE-037 | chung-tu | Mã kiểm IN-COMBO-001..011 ở cửa nạp + thư viện mã (căn cứ, cách sửa, màn sửa); mức theo R-GATE-9 | P0 | — |
| [S037-13](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L22) | PHASE-037 | kho | Thẻ Nguồn combo ở Hành trình mặt hàng (chỉ đọc) | P1 | — |
| [S037-14](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L23) | PHASE-037 | kho | Quà giữ hộ: nhập vào phân kho KNB, không vào tồn của công ty; phiếu phát hộ / hoàn trả; bán bị giữ IN-COMBO-0… | P0 | — |
| [S037-15](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L24) | PHASE-037 | kho | Tách bộ (core.combo.unbundle), chuyển phân kho giữ nguồn, đổi mục đích dùng (core.combo.repurpose) có căn cứ | P0 | — |
| [S037-17](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L26) | PHASE-037 | kho | Chạy song song đường cũ (excludecost / giftqty) và đường nguồn; báo cáo lệch theo (mặt hàng, tháng) | P0 | — |
| [S037-18](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L27) | PHASE-037 | ban-hang | core.combo.suggest + GET /combos/suggest; máy bán và phiếu bán BH10 gõ mã hàng thấy combo 3, 5, 12… | P0 | — |
| [S037-19](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L28) | PHASE-037 | ban-hang | Mặt bán doclap: giải ra dòng hàng thật có comboInstanceId; itemId cho sale.promo.combo@1; bán kèm tặng ≠ tặng… | P0 | — |
| [S037-20](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L29) | PHASE-037 | ban-hang | Hạn mức mặt bán; hết combo bán rời (IN-COMBO-009), nhả giữ chỗ; không chứng từ phá combo | P0 | — |
| [S037-21](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L30) | PHASE-037 | ban-hang | Mặt bán apdungtheo / tudieuchinh: inheritsFrom, kiểm khớp lúc phát hành, lời nhắc khi bản nguồn đổi | P0 | — |
| [S037-22](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L31) | PHASE-037 | ban-hang | Hạn mức theo nguồn quà (tính từ sổ), khoá khi ghi, IN-COMBO-008, CT-COMBO-005; hành vi ngoại tuyến | P0 | — |
| [S037-23](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L32) | PHASE-037 | ban-hang | Bộ ca K1..K12 thành dữ liệu dùng chung cho Core và máy bán; phá thử; chạy bóng một kỳ | P0 | — |
| [S037-24](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L33) | PHASE-037 | danh-muc · mua-hang · kho · ban-hang | Truy vết một mạch core.combo.trace: hoá đơn NCC → phiếu nhận → combo → mặt hàng → lô → phân kho → giá vốn → b… | P1 | — |
| [S037-25](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L34) | PHASE-037 | danh-muc · mua-hang · kho · ban-hang | Báo cáo: nhập theo combo của nhà cung cấp; kho quà theo mặt hàng × nguồn × phân kho; đã nhận – đã phát; bán t… | P1 | — |
| [S037-26](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L35) | PHASE-037 | tong-hop | Điều kiện khoá sổ CT-COMBO-006 (combo còn dòng chưa quyết định sở hữu / giá trị / thuế) vào sổ điều kiện khoá… | P0 | — |
| [S037-27](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L36) | PHASE-037 | kho | Phép đối soát CT-COMBO-001..004 (bảo toàn lượng, độ phủ nguồn, tồn theo phân kho, giá trị phân bổ đầu vào) | P0 | — |
| [S037-28](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L37) | PHASE-037 | he-thong | Đa đơn vị (RLS), đồng thời, gửi lại, tải: 10.000 bộ / 100.000 dòng / nhiều chi nhánh | P0 | — |
| [S037-29](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L38) | PHASE-037 | ban-hang | Trả hàng theo combo: khách trả cả bộ / một phần, trả nhà cung cấp phần quà; về đúng nguồn, lô, phân bổ gốc | P0 | — |
| [S037-30](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L39) | PHASE-037 | he-thong | Phép kiểm tĩnh SC-COMBO-1..3 + ca tự kiểm | P0 | — |
| [S037-31](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L40) | PHASE-037 | kho | Chuyển từ excludecost / giftqty: ngày hiệu lực theo đơn vị, không tính lại kỳ đã khoá, dòng không truy được g… | P0 | — |
| [S037-32](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L41) | PHASE-037 | danh-muc · mua-hang · kho · ban-hang | Chuyển hết mã nhóm 8 sang combo (D037-14, 00 §10): liệt kê, bảng thành phần (Thủy), tạo combo + combocodes, c… | P0 | — |
| [S037-33](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L43) | PHASE-037 | he-thong | Cờ theo đơn vị (combocontractv1, comboinheritv1), chạy bóng, số đo costdiff, qtydiff, độ phủ truy vết | P0 | — |
| [S037-35](PHASE-037-COMBO-IDENTITY-PHAN-KHO-KHUYEN-MAI/40-MASTER-CHECKLIST.md#L42) | PHASE-037 | danh-muc · mua-hang · kho · ban-hang | Phân kho chính phankhoid = 0: mỗi chi nhánh đúng một phân kho chính đang dùng (isdefault), phân giải ở biên A… | P0 | — |
| [S038-15](PHASE-038-NHAT-KY-LOI-CO-DINH/40-MASTER-CHECKLIST.md#L29) | PHASE-038 | — | Promtail (hết hỗ trợ 2026-03-02) → Grafana Alloy; sửa cảnh báo / dashboard dùng số đo Promtail | — | — |
| [S039-14](PHASE-039-NHIEU-CSDL-SITE-REGISTRY/40-MASTER-CHECKLIST.md#L23) | PHASE-039 | he-thong | B5 — khoá bản quyền biz-… (D039-17): gắn khoá cho site, hỏi trạng thái ở bizcity-llm-router (bộ đệm 1 giờ), d… | P1 | — |
| [S039-20](PHASE-039-NHIEU-CSDL-SITE-REGISTRY/40-MASTER-CHECKLIST.md#L29) | PHASE-039 | he-thong | B7 — nghiệm thu T039-1..14 trên máy sạch; phối hợp Site Manager (repo bizcity-open-setup) tạo site thật | P0 | — |
| [S040-10](PHASE-040-DOCUMENT-CONTINUITY-TIEN-DO-TRU-COT/40-MASTER-CHECKLIST.md#L19) | PHASE-040 | he-thong | B9 — đếm bảng hai chế độ trong kiem-nang-cap.sh; sửa báo cáo 135 → 134; T040-34 | P0 | — |
| [S040-11](PHASE-040-DOCUMENT-CONTINUITY-TIEN-DO-TRU-COT/40-MASTER-CHECKLIST.md#L20) | PHASE-040 | chung-tu | B4 — họ IN-DOC- (00 §6) vào intake-findings.ts, kiểm trùng, có căn cứ; trang tra mã | P0 | — |
| [S040-12](PHASE-040-DOCUMENT-CONTINUITY-TIEN-DO-TRU-COT/40-MASTER-CHECKLIST.md#L21) | PHASE-040 | chung-tu | B4 — thống kê HT19: gom theo mã · loại chứng từ · phân hệ · bước · tuần; thẻ "Lỗi hay gặp"; T040-29..31 | P0 | — |
| [S040-13](PHASE-040-DOCUMENT-CONTINUITY-TIEN-DO-TRU-COT/40-MASTER-CHECKLIST.md#L22) | PHASE-040 | mua-hang | B5 — số HĐ + applies trên mọi phiếu chuỗi mua (00 §4.1); nhắc thiếu HĐ — @Thuy2k | P0 | — |
| [S040-14](PHASE-040-DOCUMENT-CONTINUITY-TIEN-DO-TRU-COT/40-MASTER-CHECKLIST.md#L23) | PHASE-040 | mua-hang | B5 — dải chuỗi trên đầu phiếu mua (HĐ · PO · NCC · bước trước / sau), ghi đè có căn cứ — @Thuy2k | P0 | — |
| [S040-15](PHASE-040-DOCUMENT-CONTINUITY-TIEN-DO-TRU-COT/40-MASTER-CHECKLIST.md#L24) | PHASE-040 | mua-hang | B6 — màn hợp đồng từng bước A → K, lập chứng từ kế tiếp từ chứng từ trước; T040-2 — @Thuy2k | P0 | — |
| [S040-16](PHASE-040-DOCUMENT-CONTINUITY-TIEN-DO-TRU-COT/40-MASTER-CHECKLIST.md#L25) | PHASE-040 | mua-hang | B6 — bảng sẵn sàng thanh lý theo hợp đồng; IN-DOC-CLOSE-OPEN-ITEMS; T040-14 — @Thuy2k | P0 | — |
| [S040-17](PHASE-040-DOCUMENT-CONTINUITY-TIEN-DO-TRU-COT/40-MASTER-CHECKLIST.md#L26) | PHASE-040 | ban-hang | B7 — saleprograms → pricing.saleprogram; applies từ đơn / phiếu bán / đơn POS; Doc 26 §3, §6; T040-15; chạy l… | P0 | — |
| [S040-18](PHASE-040-DOCUMENT-CONTINUITY-TIEN-DO-TRU-COT/40-MASTER-CHECKLIST.md#L27) | PHASE-040 | chung-tu | B8 — trạng thái kế toán suy ra trên HT18; chẩn đoán mồ côi nguồn, hoàn tất thiếu sổ, tệp đổi băm, docref ≠ do… | P1 | — |
| [S040-19](PHASE-040-DOCUMENT-CONTINUITY-TIEN-DO-TRU-COT/40-MASTER-CHECKLIST.md#L28) | PHASE-040 | he-thong | B9 — review R2 (quá hạn từ sau PHASE-034) dùng bộ chấm B2; biên bản docs/reviews/REVIEW-R2-.md | P0 | — |
| [S040-21](PHASE-040-DOCUMENT-CONTINUITY-TIEN-DO-TRU-COT/40-MASTER-CHECKLIST.md#L30) | PHASE-040 | kho · quy · ban-hang | Sau phase — đưa vào sổ các dòng ☐ "sau phase" ở 10 §2 | P1 | — |
| [S045-7](PHASE-045-UAR-05B-TACH-RUNTIME/40-MASTER-CHECKLIST.md#L16) | PHASE-045 | he-thong · tong-hop | B1b: đợt B bước 2 (module đổi chữ sang cổng ledger); đổi tên gói @bizcity/kernel, @bizcity/mua-hang-domain và… | P0 | — |
| [S045-23](PHASE-045-UAR-05B-TACH-RUNTIME/40-MASTER-CHECKLIST.md#L32) | PHASE-045 | he-thong · tong-hop | Đăng nhập, người dùng, vai về lõi (việc B14 của open-silk thiết kế 50): gắn AUTHACTIONS / USERADMINACTIONS / … | P0 | — |
| [S045-24](PHASE-045-UAR-05B-TACH-RUNTIME/40-MASTER-CHECKLIST.md#L33) | PHASE-045 | he-thong · tong-hop | Vá tạm: Đăng xuất thu hồi phiên ở máy chủ — route POST /api/v1/auth/logout tăng sessionversion (cơ chế của lo… | P1 | — |
| [S045-25](PHASE-045-UAR-05B-TACH-RUNTIME/40-MASTER-CHECKLIST.md#L34) | PHASE-045 | he-thong · tong-hop | UIF: đối chiếu sổ nợ (bizcity.uif-no.json ghi 8 chỗ, claim UIF-CANON ghi 18) ⇒ KT-2 sáu test đường vàng trên … | P1 | — |
| [S046-10](PHASE-046-APP-MONG/40-MASTER-CHECKLIST.md#L21) | PHASE-046 | he-thong · tong-hop | Đợt 4: tách T; phân hệ thành ModuleDef; đảo chủ 26 bảng nền (diễn tập trên bản sao CSDL, đối soát 0 lệch) | P2 | — |
| [S047-20](PHASE-047-VIEW-FRAMEWORK/40-MASTER-CHECKLIST.md#L32) | PHASE-047 | — | i18n: Bán hàng VI/EN, đủ tiêu chí 100 §6, gồm phép thử bút toán hai ngôn ngữ | P1 | — |
| [S047-21](PHASE-047-VIEW-FRAMEWORK/40-MASTER-CHECKLIST.md#L33) | PHASE-047 | — | i18n: Mua hàng VI/EN theo từng màn, đi cùng lát S047-4 / S047-15 | P2 | — |
| [S047-25](PHASE-047-VIEW-FRAMEWORK/40-MASTER-CHECKLIST.md#L37) | PHASE-047 | — | i18n: thành phần chung (components, layout, ui-kit) hết chữ thẳng: 1 453 chỗ ở app | P1 | — |
| [S047-26](PHASE-047-VIEW-FRAMEWORK/40-MASTER-CHECKLIST.md#L38) | PHASE-047 | — | i18n: khuôn templates/starter-module có danh mục chữ vi / en | P1 | — |
| [S047-27](PHASE-047-VIEW-FRAMEWORK/40-MASTER-CHECKLIST.md#L39) | PHASE-047 | — | i18n: các phân hệ còn lại, mỗi phân hệ hai PR (đưa ra danh mục, rồi bản en) | P3 | — |
| [S047-46](PHASE-047-VIEW-FRAMEWORK/40-MASTER-CHECKLIST.md#L58) | PHASE-047 | — | SUC-02 · = S046-9e (phần danh sách) — LIST: ThanhDanhSach thành adapter của list-actions (ActionDef[]); lõi t… | P1 | — |
| [S047-48](PHASE-047-VIEW-FRAMEWORK/40-MASTER-CHECKLIST.md#L60) | PHASE-047 | — | SUC-04 · = S046-9d — DIALOG + ô nhập: Modal / Field / NumInput / Money / NgayInput sang form-kit / filter-kit… | P1 | — |
| [S047-49](PHASE-047-VIEW-FRAMEWORK/40-MASTER-CHECKLIST.md#L61) | PHASE-047 | — | SUC-05 — DOCUMENT: một phiếu thử (mua / bán / quỹ) sang document-kit + LineGrid; chuyển trạng thái chứng từ d… | P2 | — |
| [S047-50](PHASE-047-VIEW-FRAMEWORK/40-MASTER-CHECKLIST.md#L62) | PHASE-047 | — | SUC-06 · = S046-9b · 9f · 9g — SHELL: PageHeader, khung menu / thẻ / cửa sổ sang nav-kit / dock-kit; @ketoan/… | P2 | — |
| [S047-51](PHASE-047-VIEW-FRAMEWORK/40-MASTER-CHECKLIST.md#L63) | PHASE-047 | — | SUC-07 — Ghim bản lõi đã phát hành sau mỗi lát; open-cake dùng lại ≥ 1 năng lực rút lên (đầu tiên DataGrid ch… | P2 | — |
| [S047-52](PHASE-047-VIEW-FRAMEWORK/40-MASTER-CHECKLIST.md#L64) | PHASE-047 | — | SUC-08 — Đo Framework Adoption (độ phủ dùng lại, bản trùng, độ lệch bản chép, độ nặng adapter) vào Evidence L… | P2 | — |
| [S047-53](PHASE-047-VIEW-FRAMEWORK/40-MASTER-CHECKLIST.md#L65) | PHASE-047 | — | SUC-09 — Gỡ bản trùng đã chứng minh, hồi quy đủ ma trận, phát hành, đóng phase theo PHASE-008 §5 (PHASE-008, … | P2 | — |

## Chờ đủ tín hiệu (99)

| Mã | Phase | Phân hệ | Việc | Ưu tiên | Người giữ · nhánh |
|---|---|---|---|---|---|
| [S001-2](PHASE-001-CHOT-CHUAN/40-MASTER-CHECKLIST.md#L12) | PHASE-001 | he-thong | CI ci.yml + conformance.yml | — | — |
| [S001-8](PHASE-001-CHOT-CHUAN/40-MASTER-CHECKLIST.md#L18) | PHASE-001 | he-thong | Kiểm migration sạch + nâng cấp | — | — |
| [S002-3](PHASE-002-AUDIT-PHAN-LOP/40-MASTER-CHECKLIST.md#L13) | PHASE-002 | he-thong | A-17..A-26 thành việc có người nhận (mỗi chỗ SC-MOD-2: action Core thay thế hay chuyển bảng về module) | — | — |
| [S003-14](PHASE-003-ACTION-BANG-CHUNG-MCP-DOC/40-MASTER-CHECKLIST.md#L24) | PHASE-003 | he-thong | Prometheus + Grafana + cảnh báo | — | — |
| [S004-18](PHASE-004-MOT-CUA-GHI-SO/40-MASTER-CHECKLIST.md#L31) | PHASE-004 | chung-tu | Đo lệch tài khoản mặc định giữa resolveAccounts của mua hàng và AccountResolver của Kernel (8 vai trò, 25 tìn… | — | — |
| [S005-5](PHASE-005-CHINH-SACH-CO-PHIEN-BAN/40-MASTER-CHECKLIST.md#L17) | PHASE-005 | chung-tu | Màn Cấu hình định khoản: lịch sử bản, phát hành | — | — |
| [S008-2](PHASE-008-SAO-LUU-PITR/40-MASTER-CHECKLIST.md#L14) | PHASE-008 | he-thong | Diễn tập PITR tới một thời điểm, đo RTO / RPO, biên bản ở docs/audits/ | — | — |
| [S008-3](PHASE-008-SAO-LUU-PITR/40-MASTER-CHECKLIST.md#L15) | PHASE-008 | he-thong | Lịch kiểm khôi phục định kỳ (R-BAK) | — | — |
| [S011-2](PHASE-011-MODULE-SDK/40-MASTER-CHECKLIST.md#L13) | PHASE-011 | he-thong | @bizcity/module-sdk: defineModule, ctx | — | — |
| [S011-4](PHASE-011-MODULE-SDK/40-MASTER-CHECKLIST.md#L15) | PHASE-011 | he-thong | Registry quyền mở theo module, màn Phân quyền nhóm theo module | — | — |
| [S013-2](PHASE-013-UI-KIT-CHUYEN-MODULE/40-MASTER-CHECKLIST.md#L12) | PHASE-013 | he-thong | Chuyển phan-he/ → modules/; SC-MOD-2 hết nợ | — | — |
| [S014-1](PHASE-014-CLI-TEMPLATE-CA-CHUAN/40-MASTER-CHECKLIST.md#L11) | PHASE-014 | he-thong | @bizcity/cli: doctor, migrate, module new / check, events replay, evidence / ledger verify | — | — |
| [S014-7](PHASE-014-CLI-TEMPLATE-CA-CHUAN/40-MASTER-CHECKLIST.md#L17) | PHASE-014 | he-thong | Thêm preset dịch vụ, sản xuất | — | — |
| [S014-9](PHASE-014-CLI-TEMPLATE-CA-CHUAN/40-MASTER-CHECKLIST.md#L20) | PHASE-014 | he-thong | W2 Chỗ nạp module SDK phía web: modules/<key>/web/index.tsx (defineWebModule) → route, menu, quyền | — | — |
| [S014-14](PHASE-014-CLI-TEMPLATE-CA-CHUAN/40-MASTER-CHECKLIST.md#L25) | PHASE-014 | he-thong | FLOW-2 Bảng việc sinh từ main (R-FLOW-8): cột Việc ở CLAIMS.md, scripts/bang-viec.mjs, BANG-VIEC.md + bang-vi… | — | — |
| [S020-11](PHASE-020-KIEM-CHUAN-PHAP-LY-VN/40-MASTER-CHECKLIST.md#L29) | PHASE-020 | thue · tong-hop | C03 vat-vn + C04 einvoice-vn phạm vi hẹp: registry rà đến điều-khoản-điểm; mock nhà cung cấp hoá đơn; knownex… | P0 | — |
| [S020-17](PHASE-020-KIEM-CHUAN-PHAP-LY-VN/40-MASTER-CHECKLIST.md#L17) | PHASE-020 | thue · tong-hop | selfcheck.mjs --certify: một lệnh ba cổng + tuân thủ VN (lib/certify.mjs, lib/runtime.mjs, profile.schema.jso… | P0 | — |
| [S021-4](PHASE-021-TRAM-TIEN-KIEM-DAU-VAO/40-MASTER-CHECKLIST.md#L15) | PHASE-021 | chung-tu | Trả lời hai câu hỏi mở ở 10-HIEN-TRANG §3 (Kernel chặn ĐVT / mã hàng / kho? khoá theo ngày ở cửa nạp?) → chốt… | P0 | — |
| [S022-7](PHASE-022-GIA-DINH-LOI-DANH-GIA-THEO-VAI/40-MASTER-CHECKLIST.md#L19) | PHASE-022 | tong-hop | Giao diện dùng remedy: dải cảnh báo (PHASE-020), màn Toàn vẹn (PHASE-019), Trạm tiền kiểm (PHASE-021) hiện bư… | P1 | — |
| [S022-12](PHASE-022-GIA-DINH-LOI-DANH-GIA-THEO-VAI/40-MASTER-CHECKLIST.md#L24) | PHASE-022 | tong-hop | Bộ chạy apps/api/test/fault-scenarios.test.ts (inject → expect → fix → afterFix) + scenario-board.json + self… | P0 | — |
| [S022-15](PHASE-022-GIA-DINH-LOI-DANH-GIA-THEO-VAI/40-MASTER-CHECKLIST.md#L27) | PHASE-022 | tong-hop | Biên bản in (PDF) theo vai, kèm các lần xác nhận cảnh báo — ca T022-9 | P1 | — |
| [S022-16](PHASE-022-GIA-DINH-LOI-DANH-GIA-THEO-VAI/40-MASTER-CHECKLIST.md#L28) | PHASE-022 | tong-hop | Tài liệu dùng: trang hướng dẫn "Bàn đánh giá" + "Kiểm chuẩn" trong nút "? Hướng dẫn"; DIAGNOSTICS cột remedy | P1 | — |
| [S023-3](PHASE-023-THE-TAI-KHOAN/40-MASTER-CHECKLIST.md#L14) | PHASE-023 | danh-muc | Chủ duyệt D023-1..8, trả lời Q023-1..4 | P0 | — |
| [S023-14](PHASE-023-THE-TAI-KHOAN/40-MASTER-CHECKLIST.md#L25) | PHASE-023 | danh-muc | Action đọc core.<entity>.validate cho account, partner, reason, posting-group, payment-method, tax-code, ware… | P0 | — |
| [S023-15](PHASE-023-THE-TAI-KHOAN/40-MASTER-CHECKLIST.md#L26) | PHASE-023 | danh-muc | Web <WhyPanel> + <SaveWithWarnings> (ghi nhận lý do → catalog.warn.ack); gắn 8 màn; nhập Excel cột "Vì sao" —… | P0 | — |
| [S023-16](PHASE-023-THE-TAI-KHOAN/40-MASTER-CHECKLIST.md#L27) | PHASE-023 | danh-muc | Danh mục luật khởi đầu 20 §4 (~40), kế toán trưởng duyệt phần kế toán; số đo bizcitycatalogwarnacktotal{code} | P0 | — |
| [S023-19](PHASE-023-THE-TAI-KHOAN/40-MASTER-CHECKLIST.md#L30) | PHASE-023 | danh-muc | Bỏ tên tiếng Anh của tài khoản (D023-9, 00 §9): migration 0147 chép nameen sang accountsnameenluu rồi xoá cột… | P2 | — |
| [S024-4](PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/40-MASTER-CHECKLIST.md#L15) | PHASE-024 | danh-muc · kho | Hợp đồng bizcityitemmaster@1 (docs/contracts/BIZCITY-ITEM-MASTER-v1.md + schema), packages/contracts/src/item… | P0 | — |
| [S024-5](PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/40-MASTER-CHECKLIST.md#L16) | PHASE-024 | danh-muc · kho | Migration: items, itemcodes (chỉ thêm), itemclassification (theo ngày), RLS; điền từ products (song song, pro… | P0 | — |
| [S024-6](PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/40-MASTER-CHECKLIST.md#L17) | PHASE-024 | danh-muc · kho | Item Resolver (kernel/masterdata/item-resolver.ts) + đệm theo phiên bản danh mục + span intake.item.resolve —… | P0 | — |
| [S024-7](PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/40-MASTER-CHECKLIST.md#L18) | PHASE-024 | danh-muc · kho | Trạm tiền kiểm L3: IN-ITEM-001..008 + remedy; bỏ ensureProducts, khoá bizcity.item.autocreate (registry setti… | P0 | — |
| [S024-16](PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/40-MASTER-CHECKLIST.md#L27) | PHASE-024 | danh-muc · kho | SC-ITEM-1..3 + ca tự kiểm fixtures/repo-bad | P0 | — |
| [S024-28](PHASE-024-ITEM-MASTER-PHAN-LOAI-HACH-TOAN/40-MASTER-CHECKLIST.md#L39) | PHASE-024 | danh-muc · kho | Trạng thái draft / active / retired cho items, partners; "Lưu nháp" khi còn ✘; nháp không vào ô chọn / báo cáo | P0 | — |
| [S025-1](PHASE-025-ACCOUNTING-CONTINUITY/40-MASTER-CHECKLIST.md#L6) | PHASE-025 | tong-hop · kho | ADR-0021, RULE-CONTINUITY (R-CONT-0..9), CANON §0.1 ba trụ cột | P0 | — |
| [S025-2](PHASE-025-ACCOUNTING-CONTINUITY/40-MASTER-CHECKLIST.md#L7) | PHASE-025 | tong-hop · kho | Tài liệu phase 00 / 10 / 20 / 30, bản mẫu mockups/continuity.html | P0 | — |
| [S026-1](PHASE-026-MASTER-DATA-GOVERNANCE/40-MASTER-CHECKLIST.md#L6) | PHASE-026 | danh-muc | ADR-0022, CANON §0.2 (nền móng + tám trụ cột), tài liệu phase 00 / 10 / 20 / 30, bản mẫu | P0 | — |
| [S026-2](PHASE-026-MASTER-DATA-GOVERNANCE/40-MASTER-CHECKLIST.md#L8) | PHASE-026 | danh-muc | Golden Tests T026-G1..G7 có tên, chạy như một cổng (kiem-chuan.sh), thất bại chặn phát hành | P0 | — |
| [S026-4](PHASE-026-MASTER-DATA-GOVERNANCE/40-MASTER-CHECKLIST.md#L10) | PHASE-026 | danh-muc | entitycodes cho đối tượng / chi nhánh / kho / đơn vị tính / lý do; guard chỉ thêm, chặn chồng; trigger đồng b… | P0 | — |
| [S026-10](PHASE-026-MASTER-DATA-GOVERNANCE/40-MASTER-CHECKLIST.md#L19) | PHASE-026 | danh-muc | API GET /api/v1/master-data/:type/:id/history; thẻ Lịch sử | P0 | — |
| [S026-11](PHASE-026-MASTER-DATA-GOVERNANCE/40-MASTER-CHECKLIST.md#L20) | PHASE-026 | danh-muc | Chỉ mục tham chiếu mdreferences + GET …/impact; thẻ Tác động + xem trước khi đổi mã / nhóm / ngừng | P0 | — |
| [S026-14](PHASE-026-MASTER-DATA-GOVERNANCE/40-MASTER-CHECKLIST.md#L27) | PHASE-026 | danh-muc | Benchmark 1.000.000 mặt hàng × 300 chi nhánh; đồng bộ theo câu lệnh cho đường nạp lô; EXCLUDE USING gist; số … | P2 | — |
| [S026-15](PHASE-026-MASTER-DATA-GOVERNANCE/40-MASTER-CHECKLIST.md#L22) | PHASE-026 | danh-muc | SC-PILLAR-1: tiêu chí dat phải có bằng chứng tồn tại (tệp test / check / migration); engine ghi source = chec… | P1 | — |
| [S028-8](PHASE-028-CORE-AUTHORIZATION-PLUGIN-ROLE-EDITOR/40-MASTER-CHECKLIST.md#L17) | PHASE-028 | he-thong | W3 đợt 2: khoá danh sách 17 route ghi thô (SC-AUTH-03), shadow core/authz, requireScope() — chữ chốt ADR-0027… | P1 | — |
| [S028-9](PHASE-028-CORE-AUTHORIZATION-PLUGIN-ROLE-EDITOR/40-MASTER-CHECKLIST.md#L18) | PHASE-028 | he-thong | W4: Role Editor UI — module modules/phan-quyen/, mã màn HT12 (Q028-1 chốt), ma trận quyền × vai trò — chữ chố… | P1 | — |
| [S028-10](PHASE-028-CORE-AUTHORIZATION-PLUGIN-ROLE-EDITOR/40-MASTER-CHECKLIST.md#L19) | PHASE-028 | he-thong | W5: đợt 1 — quyền theo chi nhánh ở cửa nạp + luồng mẫu chuyển kho hai chiều (chữ chốt ADR-0027 Phụ lục A, W5 … | P1 | — |
| [S028-13](PHASE-028-CORE-AUTHORIZATION-PLUGIN-ROLE-EDITOR/40-MASTER-CHECKLIST.md#L22) | PHASE-028 | he-thong | Vá F2: khoá API không mang quyền người tạo không có (scopePermissions ở core/auth.ts) | P0 | — |
| [S028-15](PHASE-028-CORE-AUTHORIZATION-PLUGIN-ROLE-EDITOR/40-MASTER-CHECKLIST.md#L24) | PHASE-028 | he-thong | Vá F4 (phần ký): ô kế toán trưởng / giám đốc và huỷ chữ ký người khác kiểm theo quyền (periods:lock, payments… | P0 | — |
| [S028-16](PHASE-028-CORE-AUTHORIZATION-PLUGIN-ROLE-EDITOR/40-MASTER-CHECKLIST.md#L25) | PHASE-028 | he-thong | Thu hồi có hiệu lực ngay ở mọi bản API: kiểm phiên không đệm (checkSession, một truy vấn khoá chính users ⋈ t… | P0 | — |
| [S028-17](PHASE-028-CORE-AUTHORIZATION-PLUGIN-ROLE-EDITOR/40-MASTER-CHECKLIST.md#L26) | PHASE-028 | he-thong | Vá F8: vé SSO dùng một lần; phiên mở từ vé sống WPSSOTTLHOURS (mặc định 2) — chờ dòng Module POS · W1 phần Co… | P1 | — |
| [S028-19](PHASE-028-CORE-AUTHORIZATION-PLUGIN-ROLE-EDITOR/40-MASTER-CHECKLIST.md#L28) | PHASE-028 | he-thong | Phạm vi kho ở lần gán và ở cửa nạp (D-AUTH-25, chữ chốt đề xuất 80 §3.3); GET /api/v1/warehouses có id; HT12 … | P1 | — |
| [S028-20](PHASE-028-CORE-AUTHORIZATION-PLUGIN-ROLE-EDITOR/40-MASTER-CHECKLIST.md#L29) | PHASE-028 | he-thong | HT12 giao diện theo khuôn đã có (chỉ gọi API sẵn có): nút "Dùng mẫu" dựng vai trò Công việc từ thư viện TGS (… | P2 | — |
| [S028-22](PHASE-028-CORE-AUTHORIZATION-PLUGIN-ROLE-EDITOR/40-MASTER-CHECKLIST.md#L31) | PHASE-028 | he-thong | Quyền theo loại chứng từ (D-AUTH-19) + quyền kéo theo (D-AUTH-24): sổ đăng ký registerDocumentType, 5 phân hệ… | P1 | — |
| [S028-23](PHASE-028-CORE-AUTHORIZATION-PLUGIN-ROLE-EDITOR/40-MASTER-CHECKLIST.md#L32) | PHASE-028 | he-thong | HT12 màn "Sửa vai trò" dạng bảng chức năng × thao tác (Xem / Thêm–sửa / Huỷ / Xuất Excel / Khác), thẻ Danh mụ… | P2 | — |
| [S029-19](PHASE-029-CHUAN-HOA-CHUNG-TU-GOC-TRUY-VET/40-MASTER-CHECKLIST.md#L29) | PHASE-029 | chung-tu | Thuộc tính có hiệu lực (tên, MST, địa chỉ) cho đối tượng / chi nhánh / kho; ảnh chụp tên đối tượng trên dòng … | P0 | — |
| [S029-25](PHASE-029-CHUAN-HOA-CHUNG-TU-GOC-TRUY-VET/40-MASTER-CHECKLIST.md#L35) | PHASE-029 | chung-tu | Bật SoD ở luồng duyệt; duyệt phiếu Kernel kiểm người lập ≠ người duyệt; sửa bizcitydocument@1 §5.1 | P1 | — |
| [S030-2](PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/40-MASTER-CHECKLIST.md#L9) | PHASE-030 | mua-hang · kho · ban-hang | Mockup mockups/thu-vien-nghiep-vu.html — trang Thư viện nghiệp vụ là màn đầu tiên (chủ dự án duyệt hướng 2026… | P0 | — |
| [S030-9](PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/40-MASTER-CHECKLIST.md#L16) | PHASE-030 | mua-hang · kho · ban-hang | Khuôn golden test 60 + danh sách 73 ca; nhóm Lõi duyệt khuôn | P0 | — |
| [S030-18](PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/40-MASTER-CHECKLIST.md#L25) | PHASE-030 | mua-hang · kho · ban-hang | Kinh nghiệm cốt lõi 15: phân tầng 20 cơ chế, STD-030-1..12, K-030-7..12, P-030-1..8, phản mẫu A1–A12; nhóm Lõ… | P0 | — |
| [S030-30](PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/40-MASTER-CHECKLIST.md#L37) | PHASE-030 | mua-hang · kho · ban-hang | Q030-5 = B: bản niêm phong của bằng chứng. S030-30a ✅ ADR-0030 + bizcityevidence@1 1.2.0-draft (STD-EVD-4 có … | P1 | — |
| [S030-32](PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/40-MASTER-CHECKLIST.md#L39) | PHASE-030 | mua-hang · kho · ban-hang | Màn HT11 Bàn điều hành chứng từ & cổng (6 khối, lọc, đi sâu, tab Cổng ở chứng từ) — bản mẫu #cong | P1 | — |
| [S031-32](PHASE-031-POLICY-REGISTRY-RULE-CONTRACTS/40-MASTER-CHECKLIST.md#L41) | PHASE-031 | mua-hang · ban-hang | RV-R1-04 phần dữ liệu cũ: đo bản retired có effectiveto NULL trên bản sao thật rồi quyết định đóng (§16 mục 6) | P2 | — |
| [S032-4](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L13) | PHASE-032 | kho | Hướng dẫn tính giá vốn (docs/huong-dan/tinh-gia-von.md), căn cứ (can-cu/04), nghiệp vụ (11) thêm mục Kiến trú… | P1 | — |
| [S032-6](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L15) | PHASE-032 | kho | Kế toán trưởng trả Q032-1 (phạm vi nhóm tính giá), Q032-5 (hoàn không có gốc); nhóm Lõi trả Q032-2 (nhịp FIFO… | P0 | — |
| [S032-7](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L16) | PHASE-032 | kho | Chữ chốt W1 (R-FLOW-2): migration lô (số bằng so-tiep-theo), minor bizcityledgerintake@1 (lotRef, originalLin… | P0 | — |
| [S032-8](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L17) | PHASE-032 | kho | Lô = itemlots + inventorylotmoves (có, 0098, D032-15). Còn: cột status + trigger chỉ đổi qua action có lý do;… | P0 | — |
| [S032-10](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L19) | PHASE-032 | kho | Chọn lô: mặc định hạn sớm trước + GET /api/v1/lots/suggest (có, 0098). Còn: chính sách core.inventory.lotpick… | P0 | — |
| [S032-17](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L26) | PHASE-032 | kho | Giá trị theo từng phiếu chuyển từ costallocations (nhận từ S048-17, PHASE-048 · 16) ; đảo chiều hoàn đúng phâ… | P0 | — |
| [S032-27](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L36) | PHASE-032 | kho | Hộp việc hằng ngày: chạy chẩn đoán L3 hiện có lúc 01:00 (bizcity.clock.daily, cạnh kiểm chuẩn đêm), lưu lượt,… | P0 | — |
| [S032-30](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L39) | PHASE-032 | kho | Mức HARD hẹp / REVIEW có lý do gắn sourceDigest theo 60 §6; sửa R-DIAG-4 cho nhóm HARD — sau khi chủ dự án tr… | P0 | — |
| [S032-31](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L40) | PHASE-032 | kho | Bảng điểm tuần: mỗi (tuần, kỳ, phạm vi) một bản chụp chỉ thêm từ diagnosticruns + đối chiếu (chỉ số §9 của 60… | P0 | — |
| [S032-35](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L44) | PHASE-032 | kho | Trường mới của DiagCheck (closeRef, cadence, stage, severityAtClose, owner, scopeBy); gắn closeRef cho mọi ch… | P0 | — |
| [S032-36](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L45) | PHASE-032 | kho | Khoá thử hôm nay đủ năm bước (R-DIAG-14): periods/check + giá vốn tính tạm + closing/preview + kiểm sau kết c… | P0 | — |
| [S032-39](PHASE-032-INVENTORY-ENGINE-GIA-VON-KHO/40-MASTER-CHECKLIST.md#L48) | PHASE-032 | kho | Bàn làm việc kế toán năm thẻ từ HT08 (Việc hôm nay · Khoá thử hôm nay · Kết quả từng tuần, tháng · Sổ theo dõ… | P1 | — |
| [S035-3](PHASE-035-HT11-MODULES-MUC-DAT/40-MASTER-CHECKLIST.md#L12) | PHASE-035 | he-thong | B1 — docs/standard/modules.json (bizcitymodules@1, 12 × 8, ô liệt kê việc hiện có); R-FLOW-10 vào RULE-FLOW; … | P0 | — |
| [S036-8b](PHASE-036-THIET-LAP-NHANH-DU-LIEU-MAU/40-MASTER-CHECKLIST.md#L18) | PHASE-036 | he-thong | B6 — Lấy lại bản trước từ defaultdatabackups; org-units/restore-defaults theo cùng khuôn; đơn vị trắng đổi nú… | P1 | — |
| [S039-8](PHASE-039-NHIEU-CSDL-SITE-REGISTRY/40-MASTER-CHECKLIST.md#L17) | PHASE-039 | he-thong | B2 — bộ đệm trong bộ nhớ thêm khoá site (theo kết quả S039-3) + phép kiểm tĩnh chặn bộ đệm theo đơn vị thiếu … | P0 | — |
| [S039-11](PHASE-039-NHIEU-CSDL-SITE-REGISTRY/40-MASTER-CHECKLIST.md#L20) | PHASE-039 | he-thong | B4 — Site Provisioner: kttemplate, vai trò riêng kt<slug>owner / app (D039-19), CREATE DATABASE … TEMPLATE, đ… | P0 | — |
| [S039-12](PHASE-039-NHIEU-CSDL-SITE-REGISTRY/40-MASTER-CHECKLIST.md#L21) | PHASE-039 | he-thong | B4 — CLI bizcity site create / list / suspend / resume / drop / adopt (adopt: đưa bản cài một công ty vào cụm… | P1 | — |
| [S040-23](PHASE-040-DOCUMENT-CONTINUITY-TIEN-DO-TRU-COT/40-MASTER-CHECKLIST.md#L32) | PHASE-040 | he-thong | B10b — tầng 0: SC-SEC-5 + SC-CON-7, SC-API-3, SC-KERNEL-7, SC-SEC-2, SC-AUTH-03 | P0 | — |
| [S040-24](PHASE-040-DOCUMENT-CONTINUITY-TIEN-DO-TRU-COT/40-MASTER-CHECKLIST.md#L33) | PHASE-040 | he-thong | B10c — ranh giới: SC-DOC-7, SC-MOD-2, SC-ACT-1, -2, SC-API-2, SC-EVD-1, SC-LAYER-1, -2, DG-POLICY-1 tự kiểm —… | P1 | — |
| [S040-25](PHASE-040-DOCUMENT-CONTINUITY-TIEN-DO-TRU-COT/40-MASTER-CHECKLIST.md#L34) | PHASE-040 | he-thong | B10d — SC-DATA-3, SC-SIG-1, -2, SC-UI-1, SC-DOC-6, SC-DATA-1; đóng B10 khi main ĐẠT | P1 | — |
| [S044-1](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L11) | PHASE-044 | tong-hop · cong-no | README, 00, checklist; khuôn payroll §4 vào bizcityledgerintake@1 dạng đề xuất; ghi Q030-1 đã chốt ở PHASE-030 | P2 | — |
| [S044-3](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L13) | PHASE-044 | tong-hop · cong-no | B1 — npx bizcity module new nhan-su; hồ sơ nhân viên (mã ở Danh mục nhân viên DM04) , người phụ thuộc, hợp đồ… | P2 | — |
| [S044-4](PHASE-044-NHAN-SU-LUONG/40-MASTER-CHECKLIST.md#L14) | PHASE-044 | tong-hop · cong-no | B2 — bộ tính lương thuần modules/nhan-su/api/domain/luong.ts (thu nhập theo công, làm thêm / làm đêm, BH theo… | P2 | — |
| [S045-1](PHASE-045-UAR-05B-TACH-RUNTIME/40-MASTER-CHECKLIST.md#L10) | PHASE-045 | he-thong · tong-hop | W0: README, 00 Đặc tả, checklist; đối chiếu main ea7daad2 / dev db6b5218; giữ chỗ B0 | P0 | — |
| [S045-4](PHASE-045-UAR-05B-TACH-RUNTIME/40-MASTER-CHECKLIST.md#L13) | PHASE-045 | he-thong · tong-hop | B0: api-surface.json (route, action, MCP, quyền, sự kiện, job) và accounting-baseline.json (số dư theo tenant… | P0 | — |
| [S045-11](PHASE-045-UAR-05B-TACH-RUNTIME/40-MASTER-CHECKLIST.md#L20) | PHASE-045 | he-thong · tong-hop | B3: entrypoint UAR thử song song, khối runner trong bizcity.app.json, bizcity.lock.json sinh ra; runtime cũ v… | P0 | — |
| [S045-13](PHASE-045-UAR-05B-TACH-RUNTIME/40-MASTER-CHECKLIST.md#L22) | PHASE-045 | he-thong · tong-hop | B4: đối soát P01–P12 runtime cũ ↔ UAR, tiêm lỗi; AT-27 {tong-hop} — lane R làm thay lane I (chủ dự án 2026-12… | P0 | — |
| [S045-15](PHASE-045-UAR-05B-TACH-RUNTIME/40-MASTER-CHECKLIST.md#L24) | PHASE-045 | he-thong · tong-hop | B6: RC, canary, chuyển mặc định, gỡ runtime cũ khi không còn caller; bàn giao Open-Setup | P0 | — |
| [S046-5](PHASE-046-APP-MONG/40-MASTER-CHECKLIST.md#L16) | PHASE-046 | he-thong · tong-hop | Đợt 2: access + auth → action lõi; notify, settings-values, settings-overview; web ThongBao, ConfigCenter, Tr… | P1 | — |
| [S046-9](PHASE-046-APP-MONG/40-MASTER-CHECKLIST.md#L20) | PHASE-046 | he-thong · tong-hop | Đợt 3e/f: gói UI web qua web-shell, công cụ quy trình, công cụ đo tiết kiệm (devtools và site provisioning tá… | P2 | — |
| [S046-12](PHASE-046-APP-MONG/40-MASTER-CHECKLIST.md#L23) | PHASE-046 | he-thong · tong-hop | Đợt 3d lượt A (KE-HOACH-TACH-C-API): presence, lỗi trình duyệt, action sự kiện / bằng chứng / mã phát hiện, x… | P1 | — |
| [S046-14](PHASE-046-APP-MONG/40-MASTER-CHECKLIST.md#L25) | PHASE-046 | he-thong · tong-hop | Đợt 3d lượt C: hướng dẫn, mẫu in, soi lược đồ — 663 dòng; lõi nhận chủ bốn bảng helpcards, helpplaces, printp… | P2 | — |
| [S046-15](PHASE-046-APP-MONG/40-MASTER-CHECKLIST.md#L26) | PHASE-046 | he-thong · tong-hop | Đợt 3d lượt D: tạo site + lệnh site, DevTools + công cụ — 2 243 dòng; OpenTelemetry thành phụ thuộc tùy chọn | P2 | — |
| [S047-4](PHASE-047-VIEW-FRAMEWORK/40-MASTER-CHECKLIST.md#L16) | PHASE-047 | — | Mua hàng thành mẫu (60 §1): MH01 + phiếu mua sang thành phần chung, giữ hành vi | P1 | — |
| [S047-19](PHASE-047-VIEW-FRAMEWORK/40-MASTER-CHECKLIST.md#L31) | PHASE-047 | — | i18n: 52 chỗ so bằng chữ hiển thị đổi sang mã, đọc được giá trị cũ; mỗi chỗ có test trước / sau (100 §5) | P1 | — |
| [S047-23](PHASE-047-VIEW-FRAMEWORK/40-MASTER-CHECKLIST.md#L35) | PHASE-047 | — | i18n: từ điển chung ketoan, bắt đầu từ 461 cụm lặp ≥ 5 lần, khoá theo nghĩa (120 §3) | P1 | — |
| [S047-44](PHASE-047-VIEW-FRAMEWORK/40-MASTER-CHECKLIST.md#L56) | PHASE-047 | — | SUC-08a — Rào lệch bản chép (chỉ cảnh báo): đổi tệp app mà lõi đã chép (components/DataGrid.tsx, ui.tsx Modal… | P0 | — |
| [S048-8](PHASE-048-DOCUMENT-FRAMEWORK-LEAN/40-MASTER-CHECKLIST.md#L18) | PHASE-048 | chung-tu · kho | Sự việc chỉ đúng phiên bản phiếu: sourceRef.version ở khuôn nạp (D048-7, D048-10 = A, 21) | P1 | — |

## Hoãn (5)

| Mã | Phase | Phân hệ | Việc | Ưu tiên | Người giữ · nhánh |
|---|---|---|---|---|---|
| [S004-15b](PHASE-004-MOT-CUA-GHI-SO/40-MASTER-CHECKLIST.md#L28) | PHASE-004 | chung-tu | Cảnh báo (phần 2): số đo bizcityledgerheadereditunattributedtotal + luật cảnh báo alerts.yml; D004-13. K1 | — | — |
| [S019-19](PHASE-019-BAN-DIEU-TRA-NHA-PHAT-TRIEN/40-MASTER-CHECKLIST.md#L28) | PHASE-019 | he-thong | Công cụ MCP chỉ đọc cho máy dev — agent tự tra trace (D019-8 (2)) | P3 | — |
| [S029-34](PHASE-029-CHUAN-HOA-CHUNG-TU-GOC-TRUY-VET/40-MASTER-CHECKLIST.md#L43) | PHASE-029 | chung-tu | RV-R1-08: cửa nạp từ chối cùng phiên bản khác nội dung (409 CONFLICT + VERSIONCONTENTMISMATCH); force kèm lý … | P1 | — |
| [S048-16](PHASE-048-DOCUMENT-FRAMEWORK-LEAN/40-MASTER-CHECKLIST.md#L29) | PHASE-048 | chung-tu · kho | Đề xuất bậc 4 lên open-silk: originalLineRef cấp dòng ở khuôn nạp | P1 | — |
| [S048-17](PHASE-048-DOCUMENT-FRAMEWORK-LEAN/40-MASTER-CHECKLIST.md#L30) | PHASE-048 | chung-tu · kho | Giá trị theo từng phiếu chuyển: đề xuất cho Inventory Engine (PHASE-032) ghi giá vốn vào inventorymovements.a… | P1 | — |

## Xong (466)

Chỉ đếm; xem từng việc ở checklist của phase.
