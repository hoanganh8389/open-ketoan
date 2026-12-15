# 18. Bảng lương (`payroll`)
<!-- [2026-12-09 07:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-044 — K-030-3 B3: trang hướng dẫn docType payroll; viết theo packages/kernel/src/modules/posting/rules/payroll.rule.ts, documents/document.service.ts (assertPayroll, payrollTotalsProblems), apps/api/test/payroll-kernel.test.ts -->

Module nhân sự (`modules/nhan-su`) gửi **một bảng lương cho một chi nhánh trong một kỳ**. Module tính lương; Kernel kiểm số, chọn tài khoản rồi ghi sổ. Thiết kế: [PHASE-044 · 00 §4–§5](../phases/PHASE-044-NHAN-SU-LUONG/00-MASTER-PLAN.md). Khuôn: [BIZCITY-LEDGER-INTAKE-v1 §4.1](../contracts/BIZCITY-LEDGER-INTAKE-v1.md).

**Module không gửi số tài khoản.** Mỗi dòng chỉ mang số tiền của một nhân viên và nhóm chi phí của người đó.

## 1. Kế toán chuẩn bị (một lần)

1. **Nhân viên** có ở Danh mục nhân viên (DM04). Bảng lương không tự thêm nhân viên.
2. **Tài khoản** ở Quy tắc hạch toán (ACC41), nghiệp vụ "Bảng lương". Đơn vị mới đã có sẵn từ gói nền `vn-tt99-nen` 1.2.0; đơn vị cũ được migration `0250` chép khi có tài khoản.

   | Khoá | Nghĩa | Gói nền |
   |---|---|---|
   | `payroll_payable` | Phải trả người lao động | 33411 |
   | `payroll_expense_production` · `_production_overhead` · `_selling` · `_admin` | Chi phí lương theo nhóm chi phí | 622 · 6271 · 64111 · 64211 |
   | `payroll_ins_bhxh` · `_bhyt` · `_bhtn` | Bảo hiểm phải nộp | 33831 · 3384 · 3386 |
   | `payroll_kpcd` | Kinh phí công đoàn (chỉ khi có số) | 3382 |
   | `payroll_pit` | Thuế TNCN phải nộp | 3335 |
   | `payroll_advance` | Tạm ứng trừ lương (chỉ khi có số) | 1411 |

   Đọc / sửa: `GET /api/v1/posting/defaults`, `PUT /api/v1/posting/defaults`.
3. **Đối tượng nhận khoản phải nộp** (cơ quan BHXH, công đoàn, cơ quan thuế) có ở danh mục đối tượng. Trong hệ thống tài khoản mẫu, 338x và 3335 bắt buộc chọn đối tượng.

## 2. Module gửi bảng lương

Gửi qua cổng sổ của module (`ctx.port(LEDGER).submit`), hoặc `POST /api/v1/documents` khi thử bằng tay.

Mẫu: [vi-du-module/bang-luong.json](vi-du-module/bang-luong.json)

| Trường | Ghi chú |
|---|---|
| `period` | `YYYY-MM`, cùng tháng với `docDate` |
| `remitTo{insurance, union, tax}` | Mã đối tượng nhận BH, KPCĐ, thuế TNCN. Kernel gắn vào dòng Có tương ứng |
| `lines[].employeeCode` | Mã DM04, không trùng giữa hai dòng |
| `lines[].costGroup` | `production` · `production_overhead` · `selling` · `admin` |
| `lines[].employeeContrib`, `employerContrib` | BH người lao động đóng; BH + KPCĐ doanh nghiệp đóng |
| `lines[].pit`, `advance`, `otherDeductions[]` | Thuế TNCN, tạm ứng trừ lương, khoản trừ khác theo lý do loại `journal`; mỗi khoản trừ có `partnerCode` (1.8.0, tuỳ chọn) = đối tượng của dòng Có |
| `lines[].advancePartnerCode` | Đối tượng của tạm ứng, khi có `advance` và tài khoản tạm ứng bắt buộc đối tượng |
| `lines[].net` | Thực lĩnh = `gross` − BH người lao động − `pit` − `advance` − khoản trừ khác |
| `totals` | `gross`, `employerContrib`, `net` = cộng các dòng; `total` = `gross` + `employerContrib` |

Sửa bảng lương: gửi lại cùng `docKey`, `version` tăng — sổ tự đảo bút toán cũ rồi ghi lại. Huỷ: `POST /api/v1/documents/cancel`.

## 3. Bút toán Kernel dựng

Cả bảng là **một** bút toán:

| Nghiệp vụ | Nợ | Có |
|---|---|---|
| Lương phải trả | chi phí theo nhóm (chiều bộ phận nếu có `orgUnitCode`) | 334 (chiều nhân viên) |
| BH người lao động | 334 (chiều nhân viên) | 3383 · 3384 · 3386 (đối tượng `remitTo.insurance`) |
| BH + KPCĐ doanh nghiệp | chi phí theo nhóm | 3383 · 3384 · 3386 · 3382 |
| Thuế TNCN | 334 | 3335 (đối tượng `remitTo.tax`) |
| Tạm ứng trừ lương | 334 | 141 (chiều nhân viên, đối tượng `advancePartnerCode`) |
| Khoản trừ khác | 334 | tài khoản Có của lý do |

Sau bút toán, số dư 334 của từng nhân viên bằng thực lĩnh.

## 4. Bị từ chối khi

| Tình huống | Kết quả |
|---|---|
| Thực lĩnh một dòng sai | `IN-SUM-007`, chỉ ra `lines[i].net` |
| Tổng không khớp cộng dòng | `IN-SUM-001` |
| Kỳ khác tháng ngày chứng từ; nhân viên chưa có ở DM04 hoặc lặp lại | `VALIDATION_ERROR` |
| Gửi `partner`, `invoice`, `payments` hay trường lạ | `VALIDATION_ERROR` (khuôn đóng) |
| Đã có bảng lương còn hiệu lực cùng chi nhánh × kỳ | `CONFLICT` — huỷ bảng cũ hoặc gửi phiên bản mới của bảng cũ |
| Thiếu khoá tài khoản | lỗi định khoản nêu tên khoá, chứng từ ở trạng thái `error` |
| Tài khoản bắt buộc đối tượng mà thiếu mã ở `remitTo` / `advancePartnerCode` | sổ chặn: "Tài khoản … bắt buộc phải chọn đối tượng" |
| Mã đối tượng không có trong danh mục | từ chối, nêu mã (không tự thêm) |

## 5. Kiểm trước khi viết code

`POST /api/v1/intake/preflight` với `{ "document": <bảng lương>, "post": false }` trả các phát hiện (gồm `IN-SUM-007`) mà không ghi gì.

## Căn cứ và giới hạn

- Kernel không tính lương, không tính bảo hiểm hay thuế: chỉ kiểm phép cộng và định khoản. Bộ tính ở `modules/nhan-su/api/domain/`.
- Trả lương, nộp BH, nộp thuế là phiếu chi riêng (PHASE-044 B5), không nằm trong bảng lương.
- Thưởng, trích trước 335 (B8) chưa có trong khuôn này.
