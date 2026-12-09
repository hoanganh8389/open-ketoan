# PHASE-044 · 40 — Checklist
<!-- [2026-12-05 08:34 AM Johnny Chu - Chu Hoàng Anh] PHASE-044 — chỉ đạo: một module `nhan-su` (Q030-1), thêm chứng từ `payroll` vào Kernel (K-030-3); khanhtd soạn (R-SIG-7) -->
<!-- [2026-12-05 08:34 AM khanhtd] PHASE-044 — việc con S044-1..7, nhật ký (đóng góp) -->

Ký hiệu: ☐ chưa · 🟡 đang · ✅ xong · ⛔ chờ người ngoài nhóm.

## Việc

| ID | Việc | Đợt | Ưu tiên | Code? | Trạng thái |
|---|---|---|---|---|---|
| S044-1 | README, [00](00-MASTER-PLAN.md), checklist; khuôn `payroll` §4 vào [bizcity_ledger_intake@1](../../contracts/BIZCITY-LEDGER-INTAKE-v1.md) dạng đề xuất; ghi Q030-1 đã chốt ở PHASE-030 | W0 | P2 | không | 🟡 2026-12-05 |
| S044-2 | Chủ dự án duyệt D044-1..8; Nhóm Lõi trả Q044-1, Q044-2 | W0 | P2 | không | ⛔ chủ dự án · Nhóm Lõi |
| S044-3 | B1 — `npx bizcity module new nhan-su`; hồ sơ nhân viên (mã ở Danh mục nhân viên DM04) <!-- [2026-12-07 08:45 AM khanhtd] PHASE-044 — DM04 thay partners (đóng góp) -->, người phụ thuộc, hợp đồng lao động; quyền `nhan-su:*`; bản đồ lỗi; golden T030-NSU-1, T030-NSU-2 | W1 | P2 | có | ☐ |
| S044-4 | B2 — bộ tính lương thuần `modules/nhan-su/api/domain/luong.ts` (thu nhập theo công, làm thêm / làm đêm, BH theo trần, đoàn phí, TNCN 5 bậc tính từ bảng bậc, thực lĩnh, trần thu hồi 30%), tham số đọc thư viện `vn.tham-so-phap-ly`; HĐLĐ thêm phụ cấp tính BHXH, hồ sơ thêm đoàn viên / cư trú; màn bảng lương tính thử (công nhập tay tạm); golden theo [10 §2](10-NGHIEP-VU-CHI-TIET.md) <!-- [2026-12-09 10:07 AM khanhtd] PHASE-044 — B2 chi tiết theo bản mô tả nghiệp vụ (đóng góp) --> | W2 | P2 | có | ☐ |
| S044-5 | B3 — Kernel: `payroll` vào khuôn cửa nạp (`@ketoan/contracts`), `payroll.rule.ts`, khoá `payroll.*` của `AccountResolver`, danh sách loại cần duyệt, test định khoản và test chặn trùng kỳ; dấu R-SIG; sau S044-2 | W3 | P2 | có | ☐ |
| S044-6 | B4 — trạng thái bảng lương draft → computed → approved → posted → paid; gửi `ctx.ledger.submit`; sửa bảng = tăng `version` | W4 | P2 | có | ☐ |
| S044-7 | B5 — lập phiếu chi lương (`CNV01`), nộp BH (`CNV02`), nộp TNCN từ bảng lương; đối chiếu số dư 334 theo nhân viên = 0 sau khi chi | W5 | P2 | có | ☐ |
| S044-8 | B6 — ca, lịch làm việc, mã công, đơn từ (nghỉ, quên chấm, OT, hỗ trợ cửa hàng khác), tổng hợp công, chốt công → đầu vào lương thay công nhập tay ([10 §1](10-NGHIEP-VU-CHI-TIET.md)) <!-- [2026-12-09 10:07 AM khanhtd] PHASE-044 — S044-8..13 từ bản mô tả nghiệp vụ (đóng góp) --> | W6 | P2 | có | ☐ |
| S044-9 | B7 — quỹ phép năm (cộng dồn theo tháng, phép tồn, thanh toán phép chưa nghỉ) | W7 | P3 | có | ☐ |
| S044-10 | B8 — đợt thưởng, lương tháng 13, trích trước 335 và hoàn nhập | W7 | P3 | có | ☐ |
| S044-11 | B9 — thuế TNCN: bảng kê, dữ liệu tờ khai tháng / quý, chứng từ khấu trừ, quyết toán năm; vãng lai 10%, không cư trú 20%, lương net → gross | W8 | P2 | có | ☐ |
| S044-12 | B10 — nghỉ việc: hồ sơ offboarding, bảng quyết toán (lương đến ngày nghỉ, phép, trợ cấp thôi việc), hạn 14 ngày làm việc | W8 | P3 | có | ☐ |
| S044-13 | B11 — lương năng suất, hoa hồng: quỹ cửa hàng từ doanh số POS, chia theo hệ số × công | W9 | P3 | có | ☐ |

## Nhật ký

- 2026-12-09 — Nhận bản mô tả nghiệp vụ chuỗi bán lẻ (khanhtd); đối chiếu ở [10](10-NGHIEP-VU-CHI-TIET.md), thêm S044-8..13, Q044-6..8. <!-- [2026-12-09 10:07 AM khanhtd] PHASE-044 — nhật ký (đóng góp) -->
- 2026-12-05 — W0: chủ dự án chốt Q030-1 (một module `nhan-su`, khanhtd chuyển lời). Mở phase, viết chữ chốt khuôn `payroll`.
