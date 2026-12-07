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
| S044-4 | B2 — `modules/nhan-su/domain/src/luong.ts` thuần (BH theo trần, TNCN 5 bậc, giảm trừ theo tháng hiệu lực), tham số đọc thư viện `vn.tham-so-phap-ly`; màn bảng lương tính thử; golden T030-LUONG-* | W2 | P2 | có | ☐ |
| S044-5 | B3 — Kernel: `payroll` vào khuôn cửa nạp (`@ketoan/contracts`), `payroll.rule.ts`, khoá `payroll.*` của `AccountResolver`, danh sách loại cần duyệt, test định khoản và test chặn trùng kỳ; dấu R-SIG; sau S044-2 | W3 | P2 | có | ☐ |
| S044-6 | B4 — trạng thái bảng lương draft → computed → approved → posted → paid; gửi `ctx.ledger.submit`; sửa bảng = tăng `version` | W4 | P2 | có | ☐ |
| S044-7 | B5 — lập phiếu chi lương (`CNV01`), nộp BH (`CNV02`), nộp TNCN từ bảng lương; đối chiếu số dư 334 theo nhân viên = 0 sau khi chi | W5 | P2 | có | ☐ |

## Nhật ký

- 2026-12-05 — W0: chủ dự án chốt Q030-1 (một module `nhan-su`, khanhtd chuyển lời). Mở phase, viết chữ chốt khuôn `payroll`.
