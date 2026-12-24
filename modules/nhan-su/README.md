# Nhân sự (`nhan-su`)

<!-- [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): nghiệp vụ hồ sơ nhân viên, hợp đồng lao động (đóng góp) -->
<!-- [2026-12-09 12:20 PM khanhtd] PHASE-044 — B2 (S044-4): bảng lương tính thử — nghiệp vụ, action, màn NSU04, test (đóng góp) -->
<!-- [2026-12-11 04:10 PM khanhtd] PHASE-044 — B4–B5 (S044-6, S044-7): duyệt, ghi sổ bảng lương, tạm ứng, chi lương, nộp cơ quan (đóng góp) -->
<!-- [2026-12-12 03:10 PM khanhtd] PHASE-044 — B6 (S044-8): ca, bảng công, đơn từ, chốt công, bảng lương lấy công đã chốt (đóng góp) -->
<!-- [2026-12-12 07:00 PM khanhtd] PHASE-044 — B7: sổ phép năm, phiếu điều chỉnh phép, chốt phép năm (đóng góp) -->
<!-- [2026-12-11 11:50 AM khanhtd] PHASE-044 — trả lời kế toán trưởng 2026-12-11: giới hạn làm thêm, mốc BH 14 ngày, 33411 / 3382 (đóng góp) -->
<!-- [2026-12-13 02:45 PM khanhtd] PHASE-044 — B8: đợt thưởng, lương tháng 13, thuế tháng gộp, trích trước / hoàn nhập 335 (đóng góp) -->
<!-- [2026-12-13 07:30 PM khanhtd] PHASE-044 — B9: thuế không cư trú / vãng lai, cam kết, uỷ quyền, bảng kê, quyết toán năm (đóng góp) -->
<!-- [2026-12-14 04:45 PM khanhtd] PHASE-044 — B10: nghỉ việc, bàn giao, bảng quyết toán nghỉ việc (đóng góp) -->
<!-- [2026-12-14 07:20 PM khanhtd] PHASE-044 — B11: quỹ lương năng suất cửa hàng, khoản NANG_SUAT_CH trên bảng lương (đóng góp) -->

Module nhân sự – lương của PHASE-044 ([kế hoạch](../../docs/phases/PHASE-044-NHAN-SU-LUONG/00-MASTER-PLAN.md)). Đợt B1: hồ sơ nhân viên và hợp đồng lao động. Đợt B2: bảng lương tính thử. Đợt B4: duyệt (phân tách nhiệm vụ), ghi sổ bảng lương (`payroll`). Đợt B5: tạm ứng, chi lương, nộp BH / KPCĐ / thuế (`manual_journal`). Đợt B6: chấm công, ca, đơn từ; bảng lương lấy công từ bảng công đã chốt. Đợt B7: sổ phép năm theo §9 bản mô tả nghiệp vụ. Đợt B8: đợt thưởng, lương tháng 13, trích trước / hoàn nhập theo §10. Đợt B9: thuế TNCN theo §6 — không cư trú, vãng lai, bảng kê, quyết toán năm. Đợt B10: nghỉ việc và quyết toán nghỉ việc theo §11. Đợt B11: lương năng suất cửa hàng theo §4.3.

## Nghiệp vụ

- **Hồ sơ nhân viên** (`mod_nhan_su.employees`, `dependents`): mã nhân viên **trùng mã Danh mục nhân viên DM04** của Core (`dimensions` kind `employee`). Mã này là chiều nhân viên trên sổ (141, …). Module không tự ghi DM04: màn thêm mã vào DM04 qua `PUT /api/v1/dimensions/:kind/:code` (kind `employee`) bằng phiên người dùng (quyền `catalog:write`), rồi mới lưu hồ sơ.
  - Bắt buộc: mã, họ tên, ngày vào làm, chi nhánh, vùng lương. CCCD (12 số) hoặc MST (10 / 12 số) sai dạng → chặn; để trống → nhắc.
  - Trùng mã / CCCD / MST với hồ sơ khác → chặn. MST người phụ thuộc trùng với nhân viên khác trong cùng kỳ → cảnh báo.
  - Không xoá hồ sơ (ECP-13), chỉ ngừng dùng / dùng lại. Mã không đổi sau khi lập.
  - CCCD, MST, số tài khoản không hiện ở danh sách, không ghi log, không vào sổ.
- **Hợp đồng lao động** (`mod_nhan_su.contracts`): thử việc / xác định thời hạn / không xác định thời hạn. Luồng: bản nháp → kế toán trưởng duyệt → đang hiệu lực → chấm dứt. Bản nháp huỷ được (giữ bản ghi). Hợp đồng đã duyệt không sửa được, phải lập hợp đồng mới.
  - Kiểm theo thư viện `vn.tham-so-phap-ly` tại ngày bắt đầu hợp đồng: lương cơ bản ≥ lương tối thiểu vùng, thử việc trong hạn của mức công việc, hợp đồng xác định thời hạn ≤ 36 tháng. Căn cứ (phiên bản thư viện, tham số) lưu ở `contracts.checks`.
  - Chặn hợp đồng xác định thời hạn lần thứ ba; chặn chồng thời gian với hợp đồng khác. Sắp hết hạn trong 30 ngày → nhắc.
  - Khi duyệt, kiểm lại toàn bộ luật tại thời điểm duyệt; lệch phiên bản → `CONFLICT`.

- **Bảng lương tính thử** (`mod_nhan_su.payroll_runs`, `payroll_lines`): một bảng cho một kỳ × một chi nhánh (mỗi cặp một bảng chưa huỷ). Chưa ghi sổ, chưa duyệt.
  - Lập bảng: lấy nhân viên đang dùng của chi nhánh có hợp đồng đã duyệt giao với kỳ (nhiều hợp đồng thì lấy hợp đồng bắt đầu muộn nhất), mặc định đủ công, tính ngay.
  - Nhập theo dòng: công hưởng lương, nghỉ không lương, giờ làm thêm (ngày thường / nghỉ tuần / lễ), giờ đêm, khoản khoán / thưởng / ăn ca, tạm ứng, thu hồi, trừ khác. **Tính lại** là tính lại cả bảng với dữ liệu hiện hành; dòng nào có lỗi chặn thì không ghi gì.
  - Lương, phụ cấp tính đóng BHXH (`contracts.ins_allowance`), có đóng bảo hiểm lấy từ hợp đồng. Đoàn viên, cư trú (`employees.union_member`, `tax_resident`), người phụ thuộc lấy từ hồ sơ.
  - Tham số pháp lý đọc ở thư viện `vn.tham-so-phap-ly` tại **ngày cuối kỳ** (bảng mã ở `PAY_PARAM_CODES`); thiếu mã → `NS_LIB_PARAM_MISSING`. Chính sách đơn vị chưa có ở thư viện (đoàn phí, ngưỡng ngày không đóng BH, mức miễn ăn ca, trần thu hồi) người lập nhập ([00 §8.3](../../docs/phases/PHASE-044-NHAN-SU-LUONG/00-MASTER-PLAN.md)). Cả hai lưu vào bảng lương làm căn cứ.
  - Miễn thuế tiền làm thêm (Q044-6, kế toán trưởng chốt 2026-12-16): chỉ phần trả cao hơn giờ thường; cài đặt `bizcity.nhan_su.pit_ot_exempt` = `library` thì theo `TNCN_MIEN_LAM_THEM_BAN_DEM` của thư viện. Cách đã dùng lưu ở `params.otExempt` của bảng; màn ghi rõ. <!-- [2026-12-16 08:49 AM khanhtd] PHASE-044 — Q044-6 (đóng góp) -->
  - Kế toán trưởng chốt 2026-12-11: chỉ miễn thuế giờ làm thêm trong giới hạn BLLĐ 2019 (ngày: ≤ 50% giờ chuẩn và tổng ≤ 12 giờ, nghỉ tuần / lễ ≤ 12 giờ; tháng 40 giờ; năm 200 / 300 giờ theo `policy.otYearCap`). Vượt giới hạn chỉ nhắc (`NS_LUONG_OT_CAP`, `NS_LUONG_OT_DAY_CAP`, `NS_LUONG_OT_YEAR_CAP`), phần vượt tính thuế. Giờ đã làm trong năm cộng từ các bảng lương chưa huỷ trước kỳ.
  - Mốc 14 ngày đóng BH: đủ tháng thì nghỉ không lương ≥ 14 ngày không đóng; hợp đồng không phủ cả tháng (vào / nghỉ giữa tháng) thì đóng khi công hưởng lương ≥ 14 ngày.
  - Lương phải trả hạch toán 33411, KPCĐ 3382: cấu hình ở khoá ACC41, không viết trong mã.
  - Cách khấu trừ (B9): cư trú lũy tiến; không cư trú 20% trên thu nhập chịu thuế, không giảm trừ; hợp đồng dưới 3 tháng 10% mỗi lần chi từ ngưỡng (cam kết của năm → 0). Huỷ bảng nháp thay cho xoá.

- **Duyệt và ghi sổ bảng lương** (B4, [api/duyet-luong.ts](api/duyet-luong.ts)): nháp → gửi duyệt (khoá bảng) → duyệt 1 hoặc 2 cấp (cài đặt `bizcity.nhan_su.approval_levels`) → ghi sổ → đã chi lương. Trả lại đưa bảng về nháp; bỏ ghi sổ (khi chưa có phiếu chi / nộp) huỷ chứng từ trong sổ và đưa bảng về nháp, ghi sổ lại là phiên bản kế tiếp cùng `docKey`.
  - Phân tách nhiệm vụ (`NS_BL_SOD`, 403): người tính lại lần cuối và người gửi duyệt không được duyệt; hai cấp phải là hai người.
  - Trạng thái, quyền, số cấp duyệt, bắt lý do do **Workflow của lõi** quyết (CANON R-WF-15 — module không tự viết logic duyệt): luồng khai ở Sổ chức năng ([modules/phan-quyen/permissions/nhan-su.json](../phan-quyen/permissions/nhan-su.json), chức năng `nhan-su.*` · `vongDoi`), cầu nối [api/quy-trinh.ts](api/quy-trinh.ts). Lõi chặn người tính lại lần cuối; người gửi duyệt và người duyệt cấp 1 do module chặn thêm (lõi chưa có tách nhiệm nhiều vai — [obs-0005](../../docs/learning/obs-0005.json)). <!-- [2026-12-14 04:30 PM khanhtd] PHASE-044 — Framework-First: duyệt đi Workflow lõi (đóng góp) -->
  - Ghi sổ dựng chứng từ `payroll` ([api/domain/so-sach.ts](api/domain/so-sach.ts)): nhóm chi phí theo hồ sơ (`cost_group`), đoàn phí / thu hồi / khoản trừ khác theo lý do loại `journal` ở cài đặt, đối tượng nhận BH / KPCĐ / thuế ở cài đặt `remit_*`. Thiếu lý do → `NS_SO_REASON_MISSING`. `advance` gửi 0 vì tạm ứng đã ghi Nợ 334 lúc chi.
  - Nhóm lương bảo mật (`employees.confidential`): người không có quyền `nhan-su:confidential-salary-read` thấy tên, không thấy số.
- **Chi lương, nộp cơ quan** (B5, [api/chi-luong.ts](api/chi-luong.ts), bảng `payroll_payments`): mỗi phiếu là một chứng từ `manual_journal` một dòng theo lý do loại `journal` (Nợ 334 / 338x / 3335 — Có tiền mặt hoặc ngân hàng, kế toán khai ở lý do; chi tiền mặt và chuyển khoản là hai lý do). Lý do mặc định ở cài đặt, người lập chọn lý do khác được. Không dùng `supplier_payment`: luật trả nhà cung cấp luôn ghi Nợ tài khoản phải trả NCC, không theo lý do.
  - Tạm ứng lương: chỉ khi bảng kỳ đó còn nháp (`NS_CHI_RUN_LOCKED`); phiếu mang `employee` nên 334 theo dõi từng người; bảng lương trừ tạm ứng đã chi khi tính.
  - <!-- [2026-12-16 09:32 AM khanhtd] PHASE-044 — G03 / G07 (đóng góp) --> Tạm ứng nhiều người (G07, `nhan-su.chi-luong.tam-ung-nhieu`): kiểm hết rồi mới ghi, một dòng sai thì không lập phiếu nào. Trần trong kỳ = công hưởng lương tới ngày chi (bảng công kỳ đó, [api/cham-cong.ts](api/cham-cong.ts) `workedUntil`) × (lương HĐ + phụ cấp tính BHXH) / công chuẩn — [api/domain/tam-ung.ts](api/domain/tam-ung.ts) (`NS_CHI_ADV_OVER_WORKED`, `NS_CHI_ADV_NO_TIMESHEET`, `NS_CHI_ADV_NO_CONTRACT`); hồ sơ nghỉ việc đã duyệt → `NS_CHI_TERMINATED`.
  - Số tài khoản (G03, [api/so-tai-khoan.ts](api/so-tai-khoan.ts), bảng `employee_bank_changes`): sửa số ở hồ sơ đã có = yêu cầu chờ duyệt (vòng đời `nhan-su.doi-stk` ở Sổ chức năng, quyền `nhan-su:bank-account-approve`, người gửi không tự duyệt `NS_STK_SOD`, một yêu cầu chờ `NS_STK_PENDING`); duyệt mới ghi số vào hồ sơ và `bank_changed_on`. Phiếu tạm ứng / chi lương có `method` (`bank` mặc định / `cash`): chuyển khoản cần số tài khoản (`NS_CHI_BANK_MISSING`) và ngày đổi số không nằm trong số ngày chặn trước ngày chi (`NS_CHI_BANK_HOLD`, cài đặt `bizcity.nhan_su.bank_change_hold_days`, mặc định 3).
  - <!-- [2026-12-16 02:39 PM khanhtd] PHASE-044 — G02 (S044-15): lệnh chi lương duyệt hai cấp (đóng góp) --> Chi lương chỉ qua **lệnh chi** (G02, [api/lenh-chi.ts](api/lenh-chi.ts), [api/store-lenh-chi.ts](api/store-lenh-chi.ts), bảng `payroll_orders` / `payroll_order_lines`, migration `0012`): lập từ bảng đã ghi sổ (số chi mỗi dòng ≤ còn phải chi = thực lĩnh − tạm ứng − đã chi, `NS_CHI_OVERPAID`; một bảng một lệnh đang mở `NS_LC_OPEN`; một người một dòng `NS_LC_DUP`); số tài khoản chép vào dòng lúc lập; dòng tiền mặt bắt buộc lý do (`NS_LC_CASH_NOTE`, `NS_LC_CASH_REASON`). Duyệt hai cấp qua Workflow lõi `nhan-su.lenh-chi` (Sổ chức năng) (`levels`: kế toán trưởng `nhan-su:payment-order-approve` → chủ đơn vị `nhan-su:payment-order-approve-final`, `sod`; module chặn thêm một người duyệt cả hai cấp — `NS_LC_SOD`). "Ghi đã chuyển" kiểm lại còn phải chi và số tài khoản (`NS_LC_BANK_CHANGED`), rồi ghi mỗi người một phiếu `payroll_payments` (G01 — một chứng từ gộp có chiều nhân viên trên dòng — chờ lõi, obs-0006); chi đủ mọi người → bảng "đã chi lương". Bảng có lệnh đang mở thì không bỏ ghi sổ (`NS_LC_OPEN`).
  - <!-- [2026-12-16 03:45 PM khanhtd] PHASE-044 — G04 / G05 (S044-17, S044-18): nộp BH theo đơn vị BHXH, D02-LT (đóng góp) --> Nộp BH theo **đơn vị BHXH** (G05, [api/bao-hiem.ts](api/bao-hiem.ts), [api/store-bh.ts](api/store-bh.ts), [api/domain/bao-hiem.ts](api/domain/bao-hiem.ts), bảng `insurance_units` / `insurance_unit_branches` / `insurance_remits`, cột `payroll_payments.remit_id`, migration `0013`): mỗi tỉnh một mã đơn vị, một chi nhánh tối đa một đơn vị (`NS_BH_BRANCH_TAKEN`, `NS_BH_UNIT_DUP`). Phải nộp của đơn vị × kỳ = BHXH + BHYT + BHTN còn phải nộp của các bảng lương tháng đã ghi sổ thuộc chi nhánh của đơn vị; hạn = cuối tháng của kỳ. Một phiếu nộp gộp các quỹ; ghi sổ mỗi chi nhánh một chứng từ `manual_journal` (mỗi quỹ một dòng, đối tượng = cơ quan của đơn vị) vì lõi chưa có chi nhánh theo dòng bút toán (obs-0006); số nộp chia về từng bảng (`payroll_payments.remit_id`, các dòng cùng chi nhánh chung `doc_key`). Huỷ = huỷ cả phiếu; huỷ lẻ ở NSU05 bị chặn (`NS_BH_GROUPED`); chi nhánh đã thuộc đơn vị không nộp BH lẻ theo bảng (`NS_BH_USE_UNIT`). **D02-LT** (G04): tăng / giảm / điều chỉnh mức đóng theo luật chốt 16/12/2026 ([NT-NS-001](../../docs/nghiem-thu/nhan-su/NT-NS-001-chi-luong-p1.md) bước 7); xuất Excel cột chung, tệp đúng mẫu QĐ 366 chờ mẫu.
  - Nộp BHXH / BHYT / BHTN / KPCĐ (gồm đoàn phí) / thuế TNCN theo số còn phải nộp của bảng, nộp từng phần được; đối tượng nhận lấy ở cài đặt và phải có sẵn ở danh mục đối tượng.
  - Huỷ phiếu = huỷ chứng từ trong sổ (đảo bút toán), giữ bản ghi. Đối chiếu 334: so số còn phải chi với số dư sổ theo chiều nhân viên của tài khoản người xem nhập.
  - Gọi sổ đứng ngoài `ctx.data.module` (vai trò CSDL của module không đọc được bảng nhân) nhưng cùng giao dịch của runtime: sổ từ chối thì cả action huỷ.
- **Chấm công** (B6, [api/cham-cong.ts](api/cham-cong.ts), bảng `shifts`, `timesheets`, `timesheet_days`, `leave_requests`; luật thuần [api/domain/cham-cong.ts](api/domain/cham-cong.ts)):
  - Bảng công một kỳ × một chi nhánh (mỗi cặp một bảng chưa huỷ, `NS_CC_EXISTS`). Mỗi nhân viên có hợp đồng đã duyệt một dòng mỗi ngày trong thời gian hợp đồng. Mã mặc định theo lịch của bảng: X ngày thường, N nghỉ tuần, L ngày lễ.
  - Mã công theo bảng 2.3 bản mô tả nghiệp vụ: X / X/2 / P / L / R / HT hưởng lương (`paidDays`); RO / Ô / TS / V không lương (`unpaidDays`, ngưỡng không đóng BH); N không tính. Trần: công hưởng lương ≤ công chuẩn + ngày lễ (`holidayDays`). Chia nửa ngày bằng `half_code`. Loại làm thêm (thường / nghỉ tuần / lễ) suy từ lịch, không từ mã.
  - Công chuẩn mặc định = số ngày trong tháng − ngày nghỉ hằng tuần (lễ vẫn tính); người lập sửa được (Q044-8).
  - Đơn từ: phép năm / việc riêng có lương / không lương / ốm / thai sản / hỗ trợ cửa hàng khác / làm thêm / quên chấm công. Chờ duyệt → duyệt / từ chối; huỷ được cả đơn đã duyệt. Duyệt ghi vào ngày công của bảng đang mở (`source = request`); huỷ gỡ ra. Người lập không tự duyệt (`NS_DT_SOD`). Kỳ đã chốt công thì chặn (`NS_DT_TIMESHEET_CLOSED`). Đơn duyệt trước khi lập bảng công được ghi lúc lập bảng.
  - Chốt công: không còn đơn chờ duyệt, nhân viên khớp hợp đồng, mọi ngày đúng luật, không ai vượt công chuẩn + ngày lễ. Mở lại (lý do) chỉ khi bảng lương kỳ đó còn nháp (`NS_CC_RUN_LOCKED`).
  - Bảng lương: kỳ có bảng công đã chốt thì công chuẩn, công, làm thêm, giờ đêm lấy từ bảng công (ô nhập tay bị bỏ qua); `payroll_runs.timesheet_id` / `timesheet_closed_at` ghi lần chốt đã dùng. Gửi duyệt bị chặn khi bảng công chưa chốt (`NS_BL_TIMESHEET_OPEN`) hoặc đã chốt lại sau lần tính (`NS_BL_TIMESHEET_STALE`). Kỳ không có bảng công: nhập tay như B2.
  - Ngày ngoài hợp đồng của người vào / nghỉ giữa tháng chưa tính vào ngưỡng không đóng BH (chờ kế toán trưởng).
- **Phép năm** (B7, [api/phep-nam.ts](api/phep-nam.ts), bảng `leave_entries`, cột `employees.annual_leave_base`; luật thuần [api/domain/phep-nam.ts](api/domain/phep-nam.ts)):
  - Được hưởng cả năm = phép cơ bản 12 / 14 / 16 (hồ sơ nhân viên, Điều 113 BLLĐ) + 1 ngày mỗi đủ 5 năm từ ngày vào làm (Điều 114).
  - Sổ phép không nhập tay. Chốt công một kỳ sinh một dòng cộng dồn (tháng đủ điều kiện: công hưởng lương + ốm + thai sản ≥ 50% công chuẩn; luỹ kế = được hưởng × số tháng đủ điều kiện / 12, làm tròn 0,01) và một dòng đã nghỉ (số công P). Số dư sau kỳ âm thì không chốt (`NS_PN_OVER_BALANCE`). Mở lại công huỷ hai dòng; chặn khi kỳ sau cùng năm đã chốt (`NS_CC_LATER_CLOSED`) hoặc năm đã chốt phép (`NS_PN_YEAR_CLOSED`).
  - Đơn phép năm: lập và duyệt chặn khi số ngày xin (bỏ nghỉ tuần, lễ theo lịch bảng công; chưa lập bảng công thì nghỉ Chủ nhật) vượt số dư trừ đơn phép khác chưa chốt công (`NS_PN_OVER_BALANCE`).
  - Phiếu điều chỉnh (số dư đầu, sửa sai): ±, ≤ 60, bước 0,5, có lý do; người lập ≠ người duyệt (`NS_PN_SOD`); phiếu trừ / huỷ phiếu cộng không làm số dư âm.
  - Chốt năm theo chi nhánh: cần bảng công tháng 12 đã chốt (`NS_PN_YEAR_OPEN`), không còn phiếu chờ duyệt (`NS_PN_ADJUST_PENDING`); số dư cuối năm thành phép tồn năm sau, hết hạn theo `bizcity.nhan_su.leave_carry_expiry` (mặc định 03-31). Nghỉ trong tháng kết thúc trước hạn trừ phép tồn trước; quá hạn phần tồn còn lại mất. Mở lại chốt năm khi phép tồn chưa được dùng (`NS_PN_CARRY_USED`).
  - Chưa làm: chính sách phép theo nhóm, giai đoạn hạn chế phép, người tối thiểu của ca, gộp phép 3 năm, thanh toán phép chưa nghỉ (B8 / B10), giới hạn ốm / thai sản tính phép theo luật.
- **Thưởng, lương tháng 13** (B8, [api/thuong.ts](api/thuong.ts), [api/store-th.ts](api/store-th.ts), migration `0007_thuong.sql`: cột `payroll_runs.kind` / `bonus_kind` / `basis` / `exempt_category` / `accrual_year` / `release_*`, bảng `bonus_accruals`; luật thuần [api/domain/thuong.ts](api/domain/thuong.ts)):
  - Đợt thưởng là một `payroll_runs` có `kind = 'bonus'`, đi chung luồng tính → gửi duyệt → duyệt → ghi sổ → chi của bảng lương. Ràng buộc "một bảng còn hiệu lực mỗi kỳ × chi nhánh" chỉ áp cho `kind = 'salary'`.
  - Thuế tháng (trả lời kế toán trưởng 2026-12-11): mỗi bảng / đợt tính thuế trên tổng thu nhập chịu thuế cả tháng (gồm bảng khác cùng kỳ đã gửi duyệt trở đi) trừ thuế bảng khác đã khấu trừ; kết quả ở `result.monthTax`. Bảng khác đổi sau lần tính → `NS_BL_TAX_STALE`; bảng đã làm căn cứ cho bảng sau → `NS_BL_TAX_DEPENDENT`. Năm loại thưởng không tính thuế ở `EXEMPT_CATEGORIES`.
  - Ghi sổ: Kernel chỉ nhận một chứng từ `payroll` còn hiệu lực mỗi kỳ × chi nhánh, nên đợt thưởng nộp mỗi nhân viên một `manual_journal` (`nhan-su:thuong:<run>:<nhân viên>`, đầu phiếu `employee` cho chiều nhân viên của 33411) theo lý do `reason_bonus` / `reason_bonus_pit`; lương 13 / thưởng Tết kèm phiếu hoàn nhập 335 (`reason_release_13`, đối tượng `accrual_partner`).
  - Trích trước: một phiếu mỗi kỳ × chi nhánh × loại (`reason_accrual_13`, đối tượng `accrual_partner` vì 335 theo dõi đối tượng); gợi ý lương 13 = Σ lương cơ bản cuối tháng ÷ 12.
  - Chưa làm: thưởng theo tỷ lệ thời gian làm việc (nhập tay số từng người), nhiều nguồn chi (chi phí / quỹ 3531) trong một đơn vị.
- **Thuế TNCN** (B9, [api/thue-tncn.ts](api/thue-tncn.ts), [api/store-qt.ts](api/store-qt.ts), migration `0008_thue_tncn.sql`: bảng `employee_tax_years`, `pit_settlements`, `pit_settlement_lines`; luật thuần [api/domain/thue-tncn.ts](api/domain/thue-tncn.ts)):
  - Cách khấu trừ `taxMethod` (domain/luong.ts) chọn theo hồ sơ cư trú và thời hạn hợp đồng của dòng; tham số `TNCN_THUE_SUAT_KHONG_CU_TRU`, `TNCN_TY_LE_VANG_LAI`, `TNCN_NGUONG_KHAU_TRU_VANG_LAI` ở thư viện. Thuế tháng: không cư trú gộp tháng theo 20%; vãng lai tính riêng từng bảng / đợt (không vào kiểm `NS_BL_TAX_STALE`).
  - Bảng kê tháng / quý: dòng của bảng đã ghi sổ; giảm trừ mỗi tháng một lần; tổng theo cách khấu trừ.
  - Quyết toán năm (một bản / năm, cả đơn vị — người có phạm vi chi nhánh bị 403): thu nhập chịu thuế cả năm, giảm trừ bản thân 12 tháng, người phụ thuộc theo tháng, bậc năm = bậc tháng × 12 (ví dụ §10.3 hoàn 684.260). Ghi sổ mỗi người thiếu / thừa một `manual_journal` (`nhan-su:quyet-toan:<bản>:<nhân viên>`) theo `reason_pit_settle_due` / `reason_pit_settle_refund`, đối tượng `remit_tax`; chênh lệch bù trừ vào số còn phải chi và thuế phải nộp của bảng lương tháng kỳ bù trừ ([api/chi-luong.ts](api/chi-luong.ts)). Đổi sau lần tính → `NS_QT_STALE`; bỏ ghi sổ khi kỳ bù trừ đã chi / nộp → `NS_QT_APPLIED`.
  - Chưa làm: lương net → gross, tờ khai XML, chứng từ khấu trừ điện tử, kiểm thu nhập nơi khác của người uỷ quyền.
- **Nghỉ việc** (B10, [api/nghi-viec.ts](api/nghi-viec.ts), [api/store-nv.ts](api/store-nv.ts), migration `0009_nghi_viec.sql`: bảng `terminations`, cột `payroll_runs.termination_id`, `kind = 'termination'`; luật thuần [api/domain/nghi-viec.ts](api/domain/nghi-viec.ts)):
  - Hồ sơ: `draft` —duyệt (khác người lập, `NS_NV_SOD`)→ `approved` (hợp đồng `terminated`, `ended_on` = ngày làm việc cuối) —đóng→ `closed`; nháp huỷ được. Thời hạn báo trước theo Điều 35 (cảnh báo `NS_NV_NOTICE_SHORT`), hạn thanh toán 14 ngày làm việc (Điều 48, chỉ trừ Chủ nhật), danh sách kiểm bàn giao / thu hồi trong `checklist`.
  - Lương đến ngày nghỉ ở bảng lương tháng (quy tắc BH 14 ngày đã có từ B2). Bảng quyết toán là `payroll_runs` `kind = 'termination'` một dòng: tiền phép chưa nghỉ (sổ phép tới ngày nghỉ × lương HĐ / công chuẩn — ví dụ §11.3: 807.692), trợ cấp thôi việc (Điều 46, NĐ 145 Điều 8: thời gian từ ngày vào làm − BHTN − đã chi; phần luật `exempt`, phần vượt chịu thuế), bồi thường nghỉ trái luật (`otherDeductions`), thiếu hụt có biên bản (`recovery`); thuế gộp tháng qua `applyMonthTax`. Đi chung luồng gửi duyệt / duyệt / ghi sổ / bỏ ghi sổ / chi của [api/duyet-luong.ts](api/duyet-luong.ts).
  - Ghi sổ: mỗi nhân viên một `manual_journal` (`nhan-su:nghi-viec:<bảng>:<nhân viên>`, đầu phiếu `employee`) theo `reason_term_leave`, `reason_severance`, `reason_bonus_pit` (đối tượng `remit_tax`), `reason_recovery`, `reason_term_comp`.
  - Đóng hồ sơ: bàn giao xong (`NS_NV_CHECKLIST_OPEN`), bảng lương tháng nghỉ đã ghi sổ (`NS_NV_SALARY_OPEN`), bảng quyết toán đã chi (`NS_NV_SETTLE_OPEN`); xong thì ngừng dùng hồ sơ nhân viên.
  - Chưa làm: đọc thời gian đóng BHTN từ dữ liệu BHXH (người lập nhập theo sổ), báo giảm lao động, khoá tài khoản POS tự động, báo cáo tỷ lệ / lý do nghỉ việc, kéo dài hạn 30 ngày.

- **Lương năng suất** (B11, [api/nang-suat.ts](api/nang-suat.ts), [api/store-ns.ts](api/store-ns.ts), migration `0010_nang_suat.sql`: bảng `productivity_funds`, `productivity_fund_lines`; luật thuần [api/domain/nang-suat.ts](api/domain/nang-suat.ts)):
  - Quỹ kỳ × cửa hàng: `draft` —duyệt (khác người lập / sửa cuối, `NS_NSU_SOD`)→ `approved` —bỏ duyệt (lý do)→ `draft`; nháp huỷ được. Quỹ = tỷ lệ × doanh thu được tính (≤ trần % chỉ tiêu) × hệ số hao hụt × hệ số khách hàng bí mật, chỉ khi đạt ngưỡng; chia theo hệ số chức danh × (công thực tế + giờ hỗ trợ / giờ làm việc ngày), phần lẻ vào dòng trọng số lớn nhất (ví dụ §8: 27.000.000 × 48 / 144 = 9.000.000).
  - Dòng gợi ý từ bảng công đã chốt (`NS_NSU_TIMESHEET_OPEN` khi còn mở) và chức danh ở quỹ trước; người cửa hàng khác chỉ nhận theo giờ (`NS_NSU_SUPPORT_DAYS`).
  - Không có chứng từ sổ riêng: [api/bang-luong.ts](api/bang-luong.ts) `withProdItem` thay khoản `NANG_SUAT_CH` của dòng bằng tổng số chia của các quỹ đã duyệt trong kỳ (chịu thuế, không đóng BH); gửi duyệt bảng lương chặn `NS_BL_PROD_DRAFT` / `NS_BL_PROD_STALE`; duyệt / bỏ duyệt quỹ chặn `NS_NSU_RUN_LOCKED` khi bảng lương có người trong quỹ đã gửi duyệt.
  - Doanh thu, chỉ tiêu nhập theo báo cáo (bắt buộc `source`): Core chưa có cửa đọc doanh số theo cửa hàng / nhân viên cho module — đề xuất năng lực Core, không import phân hệ bán hàng.
  - Chưa làm: đọc doanh số từ POS, hao hụt từ kho; hoa hồng cá nhân theo doanh số nhân viên; bảng quy đổi tỷ lệ hao hụt / điểm khách hàng bí mật ra hệ số; báo cáo chi phí lương / doanh thu.

Luật thuần ở [api/domain/rules.ts](api/domain/rules.ts) và bộ tính lương [api/domain/luong.ts](api/domain/luong.ts); SQL ở [api/store.ts](api/store.ts); nghiệp vụ ở [api/service.ts](api/service.ts) và [api/bang-luong.ts](api/bang-luong.ts).

## Action

| Action | HTTP | Quyền |
|---|---|---|
| `nhan-su.danh-muc.get` | `GET /api/v1/m/nhan-su/danh-muc` | `nhan-su:employee-read` |
| `nhan-su.nhan-vien.list` | `GET /api/v1/m/nhan-su/nhan-vien` | `nhan-su:employee-read` |
| `nhan-su.nhan-vien.get` | `GET /api/v1/m/nhan-su/nhan-vien/:id` | `nhan-su:employee-read` |
| `nhan-su.nhan-vien.save` | `POST /api/v1/m/nhan-su/nhan-vien` | `nhan-su:employee-create` (sửa: thêm `nhan-su:employee-update`) |
| `nhan-su.nhan-vien.ngung` | `POST /api/v1/m/nhan-su/nhan-vien/:id/ngung` | `nhan-su:employee-update` |
| `nhan-su.hop-dong.list` | `GET /api/v1/m/nhan-su/hop-dong` | `nhan-su:labor-contract-read` |
| `nhan-su.hop-dong.save` | `POST /api/v1/m/nhan-su/hop-dong` | `nhan-su:labor-contract-create` |
| `nhan-su.hop-dong.duyet` | `POST /api/v1/m/nhan-su/hop-dong/:id/duyet` | `nhan-su:labor-contract-approve` |
| `nhan-su.hop-dong.huy` | `POST /api/v1/m/nhan-su/hop-dong/:id/huy` | `nhan-su:labor-contract-cancel` |
| `nhan-su.bang-luong.list` | `GET /api/v1/m/nhan-su/bang-luong` | `nhan-su:payroll-read` |
| `nhan-su.bang-luong.get` | `GET /api/v1/m/nhan-su/bang-luong/:id` | `nhan-su:payroll-read` |
| `nhan-su.bang-luong.lap` | `POST /api/v1/m/nhan-su/bang-luong` | `nhan-su:payroll-create` |
| `nhan-su.bang-luong.tinh` | `POST /api/v1/m/nhan-su/bang-luong/:id/tinh` | `nhan-su:payroll-create` |
| `nhan-su.bang-luong.huy` | `POST /api/v1/m/nhan-su/bang-luong/:id/huy` | `nhan-su:payroll-cancel` |
| `nhan-su.bang-luong.gui-duyet` | `POST /api/v1/m/nhan-su/bang-luong/:id/gui-duyet` | `nhan-su:payroll-create` |
| `nhan-su.bang-luong.tra-lai` | `POST /api/v1/m/nhan-su/bang-luong/:id/tra-lai` | `nhan-su:payroll-approve` |
| `nhan-su.bang-luong.duyet` | `POST /api/v1/m/nhan-su/bang-luong/:id/duyet` | `nhan-su:payroll-approve` |
| `nhan-su.bang-luong.ghi-so` | `POST /api/v1/m/nhan-su/bang-luong/:id/ghi-so` | `nhan-su:payroll-approve` |
| `nhan-su.bang-luong.bo-ghi-so` | `POST /api/v1/m/nhan-su/bang-luong/:id/bo-ghi-so` | `nhan-su:payroll-unapprove` |
| `nhan-su.chi-luong.list` | `GET /api/v1/m/nhan-su/chi-luong` | `nhan-su:salary-payment-read` |
| `nhan-su.chi-luong.con-phai-chi` | `GET /api/v1/m/nhan-su/bang-luong/:id/con-phai-chi` | `nhan-su:salary-payment-read` |
| `nhan-su.chi-luong.doi-chieu` | `GET /api/v1/m/nhan-su/bang-luong/:id/doi-chieu` | `nhan-su:salary-payment-read` |
| `nhan-su.chi-luong.tam-ung` | `POST /api/v1/m/nhan-su/tam-ung` | `nhan-su:salary-payment-create` |
| `nhan-su.don-vi-bhxh.list` | `GET /api/v1/m/nhan-su/don-vi-bhxh` | `nhan-su:salary-payment-read` |
| `nhan-su.don-vi-bhxh.save` | `POST /api/v1/m/nhan-su/don-vi-bhxh` | `nhan-su:insurance-unit-update` |
| `nhan-su.nop-bh.phai-nop` | `GET /api/v1/m/nhan-su/nop-bh/phai-nop` | `nhan-su:salary-payment-read` |
| `nhan-su.nop-bh.nop` | `POST /api/v1/m/nhan-su/nop-bh` | `nhan-su:salary-payment-create` |
| `nhan-su.nop-bh.list` | `GET /api/v1/m/nhan-su/nop-bh` | `nhan-su:salary-payment-read` |
| `nhan-su.nop-bh.xem` | `GET /api/v1/m/nhan-su/nop-bh/:id` | `nhan-su:salary-payment-read` |
| `nhan-su.nop-bh.huy` | `POST /api/v1/m/nhan-su/nop-bh/:id/huy` | `nhan-su:salary-payment-cancel` |
| `nhan-su.nop-bh.d02` | `GET /api/v1/m/nhan-su/nop-bh/d02` | `nhan-su:payroll-read` |
| `nhan-su.lenh-chi.goi-y` | `GET /api/v1/m/nhan-su/bang-luong/:id/lenh-chi-goi-y` | `nhan-su:salary-payment-read` |
| `nhan-su.lenh-chi.lap` | `POST /api/v1/m/nhan-su/bang-luong/:id/lenh-chi` | `nhan-su:salary-payment-create` |
| `nhan-su.lenh-chi.list` | `GET /api/v1/m/nhan-su/lenh-chi` | `nhan-su:salary-payment-read` |
| `nhan-su.lenh-chi.xem` | `GET /api/v1/m/nhan-su/lenh-chi/:id` | `nhan-su:salary-payment-read` |
| `nhan-su.lenh-chi.sua` | `PUT /api/v1/m/nhan-su/lenh-chi/:id` | `nhan-su:salary-payment-create` |
| `nhan-su.lenh-chi.gui-duyet` | `POST /api/v1/m/nhan-su/lenh-chi/:id/gui-duyet` | `nhan-su:salary-payment-create` |
| `nhan-su.lenh-chi.duyet` | `POST /api/v1/m/nhan-su/lenh-chi/:id/duyet` | `nhan-su:payment-order-approve` (cấp 2 cần thêm `nhan-su:payment-order-approve-final`) |
| `nhan-su.lenh-chi.tra-lai` | `POST /api/v1/m/nhan-su/lenh-chi/:id/tra-lai` | `nhan-su:payment-order-approve` |
| `nhan-su.lenh-chi.huy` | `POST /api/v1/m/nhan-su/lenh-chi/:id/huy` | `nhan-su:salary-payment-create` |
| `nhan-su.lenh-chi.da-chuyen` | `POST /api/v1/m/nhan-su/lenh-chi/:id/da-chuyen` | `nhan-su:salary-payment-create` |
| `nhan-su.chi-luong.nop` | `POST /api/v1/m/nhan-su/bang-luong/:id/nop` | `nhan-su:salary-payment-create` |
| `nhan-su.chi-luong.huy` | `POST /api/v1/m/nhan-su/chi-luong/:id/huy` | `nhan-su:salary-payment-cancel` |
| `nhan-su.cai-dat.get` | `GET /api/v1/m/nhan-su/cai-dat` | `nhan-su:payroll-read` |
| `nhan-su.ca.list` | `GET /api/v1/m/nhan-su/ca` | `nhan-su:timesheet-read` |
| `nhan-su.ca.save` | `POST /api/v1/m/nhan-su/ca` | `nhan-su:timesheet-create` |
| `nhan-su.bang-cong.list` | `GET /api/v1/m/nhan-su/bang-cong` | `nhan-su:timesheet-read` |
| `nhan-su.bang-cong.get` | `GET /api/v1/m/nhan-su/bang-cong/:id` | `nhan-su:timesheet-read` |
| `nhan-su.bang-cong.lap` | `POST /api/v1/m/nhan-su/bang-cong` | `nhan-su:timesheet-create` |
| `nhan-su.bang-cong.sua` | `POST /api/v1/m/nhan-su/bang-cong/:id/sua` | `nhan-su:timesheet-create` |
| `nhan-su.bang-cong.ngay` | `POST /api/v1/m/nhan-su/bang-cong/:id/ngay` | `nhan-su:timesheet-create` |
| `nhan-su.bang-cong.chot` | `POST /api/v1/m/nhan-su/bang-cong/:id/chot` | `nhan-su:timesheet-approve` |
| `nhan-su.bang-cong.mo-lai` | `POST /api/v1/m/nhan-su/bang-cong/:id/mo-lai` | `nhan-su:timesheet-approve` |
| `nhan-su.bang-cong.huy` | `POST /api/v1/m/nhan-su/bang-cong/:id/huy` | `nhan-su:timesheet-approve` |
| `nhan-su.don-tu.list` | `GET /api/v1/m/nhan-su/don-tu` | `nhan-su:timesheet-read` |
| `nhan-su.don-tu.lap` | `POST /api/v1/m/nhan-su/don-tu` | `nhan-su:timesheet-create` |
| `nhan-su.don-tu.duyet` | `POST /api/v1/m/nhan-su/don-tu/:id/duyet` | `nhan-su:timesheet-approve` |
| `nhan-su.don-tu.tu-choi` | `POST /api/v1/m/nhan-su/don-tu/:id/tu-choi` | `nhan-su:timesheet-approve` |
| `nhan-su.don-tu.huy` | `POST /api/v1/m/nhan-su/don-tu/:id/huy` | `nhan-su:timesheet-create` |
| `nhan-su.phep-nam.list` | `GET /api/v1/m/nhan-su/phep-nam` | `nhan-su:annual-leave-read` |
| `nhan-su.phep-nam.get` | `GET /api/v1/m/nhan-su/phep-nam/:employeeId` | `nhan-su:annual-leave-read` |
| `nhan-su.phep-nam.chot` | `POST /api/v1/m/nhan-su/phep-nam/chot-nam` | `nhan-su:annual-leave-approve` |
| `nhan-su.phep-nam.mo-lai` | `POST /api/v1/m/nhan-su/phep-nam/mo-lai-nam` | `nhan-su:annual-leave-approve` |
| `nhan-su.phieu-phep.list` | `GET /api/v1/m/nhan-su/phieu-phep` | `nhan-su:annual-leave-read` |
| `nhan-su.phieu-phep.lap` | `POST /api/v1/m/nhan-su/phieu-phep` | `nhan-su:annual-leave-create` |
| `nhan-su.phieu-phep.duyet` | `POST /api/v1/m/nhan-su/phieu-phep/:id/duyet` | `nhan-su:annual-leave-approve` |
| `nhan-su.phieu-phep.huy` | `POST /api/v1/m/nhan-su/phieu-phep/:id/huy` | `nhan-su:annual-leave-create` (phiếu đã duyệt: `nhan-su:annual-leave-approve`) |
| `nhan-su.thuong.list` | `GET /api/v1/m/nhan-su/thuong` | `nhan-su:bonus-read` |
| `nhan-su.thuong.get` | `GET /api/v1/m/nhan-su/thuong/:id` | `nhan-su:bonus-read` |
| `nhan-su.thuong.lap` | `POST /api/v1/m/nhan-su/thuong` | `nhan-su:bonus-create` |
| `nhan-su.thuong.tinh` | `POST /api/v1/m/nhan-su/thuong/:id/tinh` | `nhan-su:bonus-create` |
| `nhan-su.thuong.gui-duyet` | `POST /api/v1/m/nhan-su/thuong/:id/gui-duyet` | `nhan-su:bonus-create` |
| `nhan-su.thuong.huy` | `POST /api/v1/m/nhan-su/thuong/:id/huy` | `nhan-su:bonus-create` |
| `nhan-su.thuong.tra-lai` | `POST /api/v1/m/nhan-su/thuong/:id/tra-lai` | `nhan-su:bonus-approve` |
| `nhan-su.thuong.duyet` | `POST /api/v1/m/nhan-su/thuong/:id/duyet` | `nhan-su:bonus-approve` |
| `nhan-su.thuong.ghi-so` | `POST /api/v1/m/nhan-su/thuong/:id/ghi-so` | `nhan-su:bonus-approve` |
| `nhan-su.thuong.bo-ghi-so` | `POST /api/v1/m/nhan-su/thuong/:id/bo-ghi-so` | `nhan-su:bonus-approve` |
| `nhan-su.trich-truoc.list` | `GET /api/v1/m/nhan-su/trich-truoc` | `nhan-su:bonus-read` |
| `nhan-su.trich-truoc.goi-y` | `GET /api/v1/m/nhan-su/trich-truoc/goi-y` | `nhan-su:bonus-read` |
| `nhan-su.trich-truoc.lap` | `POST /api/v1/m/nhan-su/trich-truoc` | `nhan-su:bonus-create` |
| `nhan-su.trich-truoc.huy` | `POST /api/v1/m/nhan-su/trich-truoc/:id/huy` | `nhan-su:bonus-approve` |
| `nhan-su.thue-nam.list` | `GET /api/v1/m/nhan-su/thue-nam` | `nhan-su:personal-income-tax-read` |
| `nhan-su.thue-nam.save` | `POST /api/v1/m/nhan-su/thue-nam` | `nhan-su:personal-income-tax-create` |
| `nhan-su.thue-tncn.bang-ke` | `GET /api/v1/m/nhan-su/thue-tncn/bang-ke` | `nhan-su:personal-income-tax-read` |
| `nhan-su.to-khai-tncn.xem` <!-- [2026-12-16 04:17 PM khanhtd] PHASE-044 — G08 (đóng góp) --> | `GET /api/v1/m/nhan-su/thue-tncn/to-khai` | `nhan-su:personal-income-tax-read` |
| `nhan-su.to-khai-tncn.nop` | `POST /api/v1/m/nhan-su/thue-tncn/to-khai` | `nhan-su:personal-income-tax-approve` |
| `nhan-su.to-khai-tncn.huy` | `POST /api/v1/m/nhan-su/thue-tncn/to-khai/:id/huy` | `nhan-su:personal-income-tax-approve` |
| `nhan-su.quyet-toan.list` | `GET /api/v1/m/nhan-su/quyet-toan` | `nhan-su:personal-income-tax-read` |
| `nhan-su.quyet-toan.get` | `GET /api/v1/m/nhan-su/quyet-toan/:id` | `nhan-su:personal-income-tax-read` |
| `nhan-su.quyet-toan.lap` | `POST /api/v1/m/nhan-su/quyet-toan` | `nhan-su:personal-income-tax-create` |
| `nhan-su.quyet-toan.tinh` | `POST /api/v1/m/nhan-su/quyet-toan/:id/tinh` | `nhan-su:personal-income-tax-create` |
| `nhan-su.quyet-toan.huy` | `POST /api/v1/m/nhan-su/quyet-toan/:id/huy` | `nhan-su:personal-income-tax-create` |
| `nhan-su.quyet-toan.ghi-so` | `POST /api/v1/m/nhan-su/quyet-toan/:id/ghi-so` | `nhan-su:personal-income-tax-approve` |
| `nhan-su.quyet-toan.bo-ghi-so` | `POST /api/v1/m/nhan-su/quyet-toan/:id/bo-ghi-so` | `nhan-su:personal-income-tax-approve` |
| `nhan-su.nghi-viec.ban-giao` | `POST /api/v1/m/nhan-su/nghi-viec/:id/ban-giao` | `nhan-su:termination-create` |
| `nhan-su.nghi-viec.dong` | `POST /api/v1/m/nhan-su/nghi-viec/:id/dong` | `nhan-su:termination-approve` |
| `nhan-su.nghi-viec.duyet` | `POST /api/v1/m/nhan-su/nghi-viec/:id/duyet` | `nhan-su:termination-approve` |
| `nhan-su.nghi-viec.get` | `GET /api/v1/m/nhan-su/nghi-viec/:id` | `nhan-su:termination-read` |
| `nhan-su.nghi-viec.huy` | `POST /api/v1/m/nhan-su/nghi-viec/:id/huy` | `nhan-su:termination-create` |
| `nhan-su.nghi-viec.lap` | `POST /api/v1/m/nhan-su/nghi-viec` | `nhan-su:termination-create` |
| `nhan-su.nghi-viec.list` | `GET /api/v1/m/nhan-su/nghi-viec` | `nhan-su:termination-read` |
| `nhan-su.nghi-viec.quyet-toan-bo-ghi-so` | `POST /api/v1/m/nhan-su/nghi-viec/quyet-toan/:id/bo-ghi-so` | `nhan-su:termination-approve` |
| `nhan-su.nghi-viec.quyet-toan-duyet` | `POST /api/v1/m/nhan-su/nghi-viec/quyet-toan/:id/duyet` | `nhan-su:termination-approve` |
| `nhan-su.nghi-viec.quyet-toan-ghi-so` | `POST /api/v1/m/nhan-su/nghi-viec/quyet-toan/:id/ghi-so` | `nhan-su:termination-approve` |
| `nhan-su.nghi-viec.quyet-toan-gui-duyet` | `POST /api/v1/m/nhan-su/nghi-viec/quyet-toan/:id/gui-duyet` | `nhan-su:termination-create` |
| `nhan-su.nghi-viec.quyet-toan-huy` | `POST /api/v1/m/nhan-su/nghi-viec/quyet-toan/:id/huy` | `nhan-su:termination-create` |
| `nhan-su.nghi-viec.quyet-toan-lap` | `POST /api/v1/m/nhan-su/nghi-viec/:id/quyet-toan` | `nhan-su:termination-create` |
| `nhan-su.nghi-viec.quyet-toan-tinh` | `POST /api/v1/m/nhan-su/nghi-viec/quyet-toan/:id/tinh` | `nhan-su:termination-create` |
| `nhan-su.nghi-viec.quyet-toan-tra-lai` | `POST /api/v1/m/nhan-su/nghi-viec/quyet-toan/:id/tra-lai` | `nhan-su:termination-approve` |
| `nhan-su.nghi-viec.sua` | `POST /api/v1/m/nhan-su/nghi-viec/:id` | `nhan-su:termination-create` |
| `nhan-su.nang-suat.list` | `GET /api/v1/m/nhan-su/nang-suat` | `nhan-su:productivity-pay-read` |
| `nhan-su.nang-suat.get` | `GET /api/v1/m/nhan-su/nang-suat/:id` | `nhan-su:productivity-pay-read` |
| `nhan-su.nang-suat.lap` | `POST /api/v1/m/nhan-su/nang-suat` | `nhan-su:productivity-pay-create` |
| `nhan-su.nang-suat.sua` | `POST /api/v1/m/nhan-su/nang-suat/:id` | `nhan-su:productivity-pay-create` |
| `nhan-su.nang-suat.duyet` | `POST /api/v1/m/nhan-su/nang-suat/:id/duyet` | `nhan-su:productivity-pay-approve` |
| `nhan-su.nang-suat.bo-duyet` | `POST /api/v1/m/nhan-su/nang-suat/:id/bo-duyet` | `nhan-su:productivity-pay-approve` |
| `nhan-su.nang-suat.huy` | `POST /api/v1/m/nhan-su/nang-suat/:id/huy` | `nhan-su:productivity-pay-create` |

Mọi action ghi cần `Idempotency-Key`. Không action ghi nào mở cho MCP / AI.

## Sự kiện

Chưa phát, chưa nghe sự kiện nào. Ghi sổ qua `ctx.port(LEDGER)`: `payroll` (bảng lương), `manual_journal` (tạm ứng, chi lương, nộp cơ quan, đợt thưởng, trích trước, quyết toán thuế năm, quyết toán nghỉ việc).

## Màn

| Mã | Đường dẫn | Màn |
|---|---|---|
| NSU02 | `/app/nhan-su/nhan-vien` (đường cũ `/app/nhan-su`) | Hồ sơ nhân viên ([bản đồ lỗi](web/screens/NhanVienForm.failure-map.json)) |
| NSU03 | `/app/nhan-su/hop-dong` | Hợp đồng lao động ([bản đồ lỗi](web/screens/HopDongForm.failure-map.json)) |
| NSU04 | `/app/nhan-su/bang-luong` | Bảng lương tính thử ([bản đồ lỗi lập bảng](web/screens/BangLuongLapForm.failure-map.json), [bản đồ lỗi nhập công / tính lại](web/screens/BangLuongForm.failure-map.json)); in 02-LĐTL có ký nhận, phiếu lương từng người (`web/in-luong.ts`, G06) <!-- [2026-12-16 04:07 PM khanhtd] PHASE-044 — G06 (đóng góp) --> |
| NSU05 | `/app/nhan-su/chi-luong` | Chi lương, nộp BH / thuế ([bản đồ lỗi phiếu](web/screens/ChiLuongForm.failure-map.json), [bản đồ lỗi lệnh chi](web/screens/LenhChiForm.failure-map.json)) |
| NSU14 | `/app/nhan-su/so-tai-khoan` | Đổi số tài khoản nhận lương |
| NSU15 | `/app/nhan-su/tam-ung` | Tạm ứng lương |
| NSU16 | `/app/nhan-su/lenh-chi` | Duyệt lệnh chi lương |
| NSU17 | `/app/nhan-su/nop-bh` | Nộp BH theo đơn vị BHXH, D02-LT ([bản đồ lỗi](web/screens/NopBhForm.failure-map.json)); đơn vị BHXH khai ở NSU09 ([bản đồ lỗi](web/screens/DonViBhxhForm.failure-map.json)) |
| NSU06 | `/app/nhan-su/cham-cong` | Bảng công, ca làm việc ([bản đồ lỗi bảng công](web/screens/ChamCongForm.failure-map.json), [bản đồ lỗi ca](web/screens/CaForm.failure-map.json)) |
| NSU07 | `/app/nhan-su/don-tu` | Đơn từ ([bản đồ lỗi](web/screens/DonTuForm.failure-map.json)) |
| NSU08 | `/app/nhan-su/phep-nam` | Phép năm ([bản đồ lỗi phiếu điều chỉnh](web/screens/PhieuPhepForm.failure-map.json), [bản đồ lỗi chốt năm](web/screens/ChotNamPhepForm.failure-map.json)) |
| NSU10 | `/app/nhan-su/thuong` | Thưởng, lương tháng 13, trích trước ([bản đồ lỗi đợt thưởng](web/screens/ThuongForm.failure-map.json), [bản đồ lỗi trích trước](web/screens/TrichTruocForm.failure-map.json)) |
| NSU11 | `/app/nhan-su/thue-tncn` | Thuế TNCN, tờ khai 05/KK-TNCN theo quý (G08), quyết toán năm ([bản đồ lỗi cam kết / uỷ quyền](web/screens/ThueNamForm.failure-map.json), [bản đồ lỗi quyết toán](web/screens/QuyetToanForm.failure-map.json), [bản đồ lỗi ghi nhận nộp tờ khai](web/screens/ToKhaiNopForm.failure-map.json)) |
| NSU12 | `/app/nhan-su/nghi-viec` | Nghỉ việc, quyết toán nghỉ việc ([bản đồ lỗi](web/screens/NghiViecForm.failure-map.json)) |
| NSU13 | `/app/nhan-su/nang-suat` | Lương năng suất cửa hàng ([bản đồ lỗi](web/screens/NangSuatForm.failure-map.json)) |
| NSU09 | `/app/nhan-su/cai-dat` | Cài đặt nhân sự – lương ([bản đồ lỗi](web/screens/CaiDatForm.failure-map.json)) |

## Kiểm thử

- `modules/nhan-su/test/rules.test.ts`: luật thuần.
- `modules/nhan-su/test/luong.test.ts`: bộ tính lương, golden theo ví dụ §8, §10.3, §11.3 của bản mô tả nghiệp vụ; ghép tham số từ mã thư viện.
- `apps/api/test/nhan-su-b1.test.ts`: tích hợp trên CSDL test. Phủ DM04, trùng mã / CCCD, phiên bản, lương tối thiểu, thử việc, duyệt và quyền, chồng thời gian, hợp đồng lần ba, chấm dứt, ngừng dùng.
- `apps/api/test/nhan-su-b2.test.ts`: bảng lương trên CSDL test. Phủ lập bảng, chính sách sai, kỳ trùng, khớp golden §8 qua API, lỗi theo dòng, phiên bản, không cư trú, dòng lạ, huỷ và quyền.
- `modules/nhan-su/test/so-sach.test.ts`: dựng chứng từ bảng lương / phiếu chi, số phải chi / phải nộp.
- `apps/api/test/nhan-su-b4-b5.test.ts`: tạm ứng, gửi duyệt khoá bảng, trả lại, phân tách nhiệm vụ 2 cấp, che dòng bảo mật, ghi sổ thiếu cài đặt, 334 từng người, bỏ ghi sổ và ghi lại phiên bản 2, chi từng người / chi hết, đối chiếu 334, nộp từng phần / nộp vượt, sổ từ chối thì không lưu phiếu, huỷ phiếu và quyền.
- `modules/nhan-su/test/cham-cong.test.ts`: lịch kỳ, công chuẩn, mã mặc định, kiểm ngày công, tổng hợp công, đơn từ, giờ ca.
- `apps/api/test/nhan-su-b6.test.ts`: ca, đơn trước khi có bảng công, trùng đơn, phân tách nhiệm vụ đơn, lập bảng công theo hợp đồng, sửa ngày (lỗi trỏ ô), đơn làm thêm duyệt / huỷ, chốt (quyền, đơn chờ), bảng lương lấy công đã chốt, mở lại / chốt lại chặn gửi duyệt, mở lại khi bảng lương đã gửi duyệt, đơn chạm kỳ đã chốt.
- `modules/nhan-su/test/phep-nam.test.ts`: phép được hưởng, thâm niên, tháng đủ điều kiện, cộng dồn (ví dụ §9.1), phép tồn dùng trước và hết hạn, hạn tồn, số ngày đơn phép, phiếu điều chỉnh.
- `modules/nhan-su/test/thuong.test.ts`: kiểm đầu đợt thưởng, gợi ý lương 13, thuế tháng gộp (ví dụ §10.3), năm loại miễn thuế, chứng từ ghi sổ từng người.
- `modules/nhan-su/test/thue-tncn.test.ts`: không cư trú 20%, vãng lai 10% / ngưỡng / cam kết, thuế tháng theo cách khấu trừ, quyết toán năm (ví dụ §10.3 hoàn 684.260), bảng kê quý.
- `apps/api/test/nhan-su-b9.test.ts`: bảng lương có người không cư trú / HĐ dưới 3 tháng, cam kết, uỷ quyền, bảng kê quý, quyết toán ghi sổ (3335, 33411 theo nhân viên), bù trừ kỳ lương sau, `NS_QT_STALE`, `NS_QT_APPLIED`, quyền.
- `apps/api/test/nhan-su-b8.test.ts`: trích trước 335, đợt lương 13 sau bảng lương (thuế tháng, `NS_BL_TAX_STALE`, `NS_BL_TAX_DEPENDENT`), ghi sổ + hoàn nhập (33411, 335 về 0), bỏ ghi sổ, chi thưởng, quyền.
- `apps/api/test/nhan-su-b7.test.ts`: phiếu điều chỉnh (kiểm đầu vào, quyền, tự duyệt, trừ âm), đơn phép vượt số dư kể cả đơn chưa chốt, chốt công cộng / trừ phép và chặn số dư âm, mở lại công huỷ dòng, kỳ sau đã chốt, chốt năm (tháng 12 chưa chốt, quyền, chốt hai lần), năm đã chốt chặn điều chỉnh và mở lại công, phép tồn hết hạn, mở lại chốt năm.
- `modules/nhan-su/test/nghi-viec.test.ts`: ví dụ §11.3 (phép 807.692, thực lĩnh 5.384.615), thời hạn báo trước theo loại HĐ, làm tròn năm trợ cấp, trợ cấp vượt luật chịu thuế, bồi thường, hạn 14 ngày làm việc, phiếu ghi sổ.
- `apps/api/test/nhan-su-b10.test.ts`: lập hồ sơ (hạn, trùng), cảnh báo báo trước, quyền / tự duyệt, duyệt chấm dứt hợp đồng, quyết toán ghi sổ (33411 theo nhân viên, thiếu lý do), trợ cấp 7 năm không thuế, phần vượt chịu thuế, khấu trừ vượt, đóng hồ sơ (bàn giao, lương tháng, chi) và ngừng dùng nhân viên.
- `modules/nhan-su/test/nang-suat.test.ts`: ví dụ §8 (27.000.000 × 48 / 144 = 9.000.000), ngưỡng 90%, trần 150%, hệ số điều chỉnh, hỗ trợ theo giờ, phần lẻ, kiểm đầu vào.
- `apps/api/test/nhan-su-b11.test.ts`: lập quỹ (nguồn, người hỗ trợ nhập công, dòng gợi ý, trùng), duyệt (quyền, tự duyệt, chưa ai có công), bảng lương nhận `NANG_SUAT_CH` (quỹ nháp / lệch số chặn gửi duyệt), bỏ duyệt khi bảng lương đã gửi duyệt, người hỗ trợ nhận ở bảng lương cửa hàng mình.
