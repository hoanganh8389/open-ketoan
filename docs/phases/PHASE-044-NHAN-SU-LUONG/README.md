# PHASE-044 — Nhân sự – tiền lương: module `nhan-su` và chứng từ `payroll` của Kernel
<!-- [2026-12-05 08:34 AM Johnny Chu - Chu Hoàng Anh] PHASE-044 — chỉ đạo: một module `nhan-su` (Q030-1), thêm chứng từ `payroll` vào Kernel (K-030-3); khanhtd soạn (R-SIG-7) -->
<!-- [2026-12-05 08:34 AM khanhtd] PHASE-044 — W0: mở phase nhân sự – lương theo S030-16; Q030-1 chủ dự án chốt một module `nhan-su` (khanhtd chuyển lời 2026-12-05); chữ chốt khuôn chứng từ `payroll` (K-030-3) theo R-FLOW-2 (đóng góp) -->
> **Việc lộ trình:** — (mở rộng S030-16 `modules/nhan-su`, P2; lộ trình đã dự kiến Nhân sự là phân hệ mẫu viết theo `bizcity_module@1`)
> **Phân hệ:** tong-hop · cong-no
> **Checklist công bố:** —
> **Trạng thái:** 🟡 **W0 — PR tài liệu chốt thiết kế, chờ chủ dự án duyệt.** Chưa có dòng code nào.
> **Mức Kernel:** W0 K0 (tài liệu). B1–B2 K0 (chỉ `modules/nhan-su/`). **B3 K2–K3** (thêm `docType` `payroll` vào cửa nạp, luật định khoản, lý do trong gói nền, có thể có migration).
> **Nền:** [PHASE-030 · 55 Blueprint nhân sự – lương](../PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/55-BP-NHAN-SU-LUONG.md) · [PHASE-030 · 10 §4 K-030-3, K-030-6](../PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/10-DOI-CHIEU-ERP-VN.md) · [bizcity_ledger_intake@1](../../contracts/BIZCITY-LEDGER-INTAKE-v1.md) · [ADR-0024](../../adr/ADR-0024-phan-he-nam-o-modules-phan-he-dong-bang.md) · thư viện [vn.tham-so-phap-ly](../../../libraries/vn.tham-so-phap-ly/README.md)
> **Phụ thuộc:** S030-12 (kế toán trưởng xác nhận công thức lương – BH – TNCN và tài khoản) chặn B3 ghi sổ thật; không chặn B1–B2.
> **Người làm chính:** khanhtd (module `nhan-su`) · Nhóm Lõi duyệt B3 (Kernel)

| Tệp | Một câu |
|---|---|
| [00-MASTER-PLAN](00-MASTER-PLAN.md) | quyết định D044-*, khuôn chứng từ `payroll`, cách định khoản, phương án đã loại, bước thắng nhỏ, câu hỏi mở |
| [10-NGHIEP-VU-CHI-TIET](10-NGHIEP-VU-CHI-TIET.md) | bản mô tả nghiệp vụ chuỗi bán lẻ → bước B2–B11, bộ tính B2, tham số thư viện còn thiếu, câu hỏi Q044-6..8 <!-- [2026-12-09 10:07 AM khanhtd] PHASE-044 — thêm tệp 10 (đóng góp) --> |
| [40-MASTER-CHECKLIST](40-MASTER-CHECKLIST.md) | việc `S044-*`, nhật ký |

## Trả lời ngắn

| Câu hỏi | Trả lời |
|---|---|
| Một module hay ba? | **Một module `modules/nhan-su/`** (Q030-1, chủ dự án chốt 2026-12-05). Phần tính lương là hàm thuần ở `modules/nhan-su/domain/src/luong.ts`. |
| Có thêm loại chứng từ vào Kernel không? | **Có:** `docType` `payroll` (K-030-3), một sự việc cho một chi nhánh trong một tháng. Module gửi số tiền theo từng nhân viên, Kernel tự định khoản, module không gửi số tài khoản. |
| Sao không dùng `manual_journal` có sẵn? | `manual_journal` không kiểm được lương thực lĩnh, không chặn được hai bảng lương trùng kỳ, và mỗi tổ hợp nhóm chi phí × quỹ bảo hiểm phải khai một lý do riêng (≥ 20 lý do). Xem [00 §3](00-MASTER-PLAN.md). |
| Chi lương, nộp bảo hiểm, nộp thuế TNCN đi đâu? | Dùng phiếu chi / uỷ nhiệm chi có sẵn, lý do `CNV01` / `CNV02` có trong gói nền. Kernel không cần thêm loại mới. |
| Tỷ lệ bảo hiểm, giảm trừ, bậc thuế lấy ở đâu? | Thư viện `vn.tham-so-phap-ly` (đã có khoá `BHXH_*`, `BHYT_*`, `BHTN_*`, `HE_SO_TRAN_*`, `LUONG_CO_SO`, `LUONG_TOI_THIEU_VUNG_*`) đọc theo ngày. Không viết số cứng trong code. |
