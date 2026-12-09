# PHASE-044 · 10 — Nghiệp vụ chi tiết: chuỗi bán lẻ → các bước của module `nhan-su`
<!-- [2026-12-09 10:07 AM khanhtd] PHASE-044 — đối chiếu bản mô tả nghiệp vụ nhân sự – chấm công – lương – TNCN (chuỗi bán lẻ, khanhtd gửi 2026-12-09) với module: chia bước B2–B11, chỗ thư viện còn thiếu, câu hỏi Q044-6..8 (đóng góp) -->

Nguồn: bản "Mô tả chi tiết nghiệp vụ phân hệ Nhân sự – Chấm công, Tiền lương, Thuế TNCN – Chuỗi bán lẻ" (khanhtd gửi 2026-12-09, cập nhật luật đến 12/2026). Tệp này không chép lại bản mô tả. Nó chỉ ghi từng phần đi vào bước nào, và chỗ nào còn phải hỏi.

## 1. Năm nghiệp vụ nối tiếp → bước

Thứ tự chạy cuối kỳ là ràng buộc cứng: chốt công → chốt doanh số / KPI → tính lương → duyệt → khoá → chi lương và hạch toán → kê khai thuế, bảo hiểm. Bảng lương đã khoá không sửa; điều chỉnh đi kỳ sau bằng dòng truy lĩnh / truy thu.

| Phần của bản mô tả | Bước | Ghi chú |
|---|---|---|
| §1 dữ liệu gốc: hồ sơ, HĐLĐ, vùng lương, người phụ thuộc | B1 (S044-3) | Đã làm. Còn thiếu: chức danh, phụ cấp tính BHXH theo HĐLĐ, cờ đoàn viên, tình trạng cư trú. Bổ sung ở B2 (migration `0002`). |
| §4.1–4.2 khoản lương, khấu trừ, §8 ví dụ end-to-end | **B2 (S044-4)** | Bộ tính thuần + bảng lương tính thử. Công nhập tay (tạm) cho tới khi có B6. |
| §4.5 hạch toán, §8.5 bút toán | B3 (S044-5) | Kernel `payroll`. Thêm khoản đoàn phí (Có 3382 / 3388) và trích trước 335 vào khuôn §4 của [00](00-MASTER-PLAN.md). |
| §4.4 bước 6–7: duyệt 2 cấp, khoá | B4 (S044-6) | Người chạy không duyệt; nhóm lương bảo mật (lương quản lý cấp cao) chỉ trưởng C&B / giám đốc nhân sự xem. |
| §5 trả lương, nộp BH, KPCĐ | B5 (S044-7) | Tạm ứng lương ghi Nợ 334 (không dùng 141). Lương treo giữ trên 334. |
| §2–3 ca, lịch, chấm công, đơn từ, mã công, tổng hợp công | B6 (S044-8) | Thay công nhập tay. Kết nối máy chấm công / app GPS là connector, làm sau. |
| §9 phép năm | B7 (S044-9) | Quỹ phép cộng dồn theo tháng, trừ khi đơn duyệt; thanh toán phép chưa nghỉ là khoản lương riêng. |
| §10 thưởng, lương tháng 13 | B8 (S044-10) | Đợt thưởng (bonus run), trích trước 335 hằng tháng, hoàn nhập chênh lệch. |
| §6 thuế TNCN: tờ khai, chứng từ khấu trừ, quyết toán năm | B9 (S044-11) | Khấu trừ tháng làm ở B2; B9 là kê khai và quyết toán. Vãng lai 10%, không cư trú 20%, lương net → gross. |
| §11 nghỉ việc, quyết toán | B10 (S044-12) | Hạn 14 ngày làm việc, trợ cấp thôi việc trừ thời gian đã đóng BHTN. |
| §4.3 lương năng suất, hoa hồng từ POS | B11 (S044-13) | Cần doanh số theo mã nhân viên bán từ POS — hỏi qua cửa đọc của phân hệ bán hàng, không import phân hệ khác. |

Kết nối ngân hàng (file / API lệnh chi), cổng BHXH, cổng thuế qua I-VAN: connector, ngoài PHASE-044.

## 2. Bộ tính B2 (hàm thuần, không chạm CSDL)

Đặt ở `modules/nhan-su/api/domain/` như luật B1 (khuôn starter), không ở `domain/src/`.

1. **Thu nhập:** lương cơ bản và phụ cấp × công hưởng lương / công chuẩn; làm thêm giờ = đơn giá giờ × giờ × hệ số theo loại (ngày thường, nghỉ tuần, lễ tết); làm đêm +30%, làm thêm ban đêm +20%; đơn giá giờ = (lương cơ bản + phụ cấp tính BHXH) / công chuẩn / giờ làm việc ngày; các khoản khoán (ăn ca, điện thoại) và thưởng, truy lĩnh nhập theo kỳ.
2. **Bảo hiểm:** lương đóng = lương HĐLĐ + phụ cấp tính BHXH (không theo công); BHXH, BHYT ≤ hệ số trần × lương cơ sở; BHTN ≤ hệ số trần × lương tối thiểu vùng; tháng không làm, không hưởng lương từ ngưỡng ngày trở lên thì không đóng. Phần doanh nghiệp gồm KPCĐ.
3. **Đoàn phí:** đoàn viên: tỷ lệ × lương đóng BHXH, tối đa tỷ lệ × lương cơ sở. Không giảm trừ khi tính thuế.
4. **TNCN (cư trú, HĐLĐ ≥ 3 tháng):** thu nhập chịu thuế = tổng thu nhập − ăn ca trong mức miễn − phần làm thêm / làm đêm được miễn; thu nhập tính thuế = chịu thuế − giảm trừ bản thân − giảm trừ người phụ thuộc × số người − BH phần người lao động. Thuế tính từ bảng bậc của thư viện (không nhập tay hằng số 0,5 / 3,5 / 9,5 / 14,5).
5. **Thực lĩnh** = tổng thu nhập − BH người lao động − đoàn phí − thuế − khấu trừ; chuyển khoản = thực lĩnh − tạm ứng. Thu hồi bồi thường mỗi tháng ≤ 30% lương thực trả sau BH và thuế (Điều 102 BLLĐ). Thực lĩnh âm → chặn; dưới lương tối thiểu vùng → nhắc.
6. **Kiểm tổng:** chi phí doanh nghiệp = tổng thu nhập + phần trích doanh nghiệp; số dư 334 từng người sau chi = 0.

Golden test: ví dụ §8 (cửa hàng trưởng vùng I, thực lĩnh 28.203.340, chuyển khoản 23.203.340, chi phí 35.393.600), §10.3 (tháng chi lương tháng 13: thuế 1.868.520; quyết toán năm hoàn 684.260), §11.3 (quyết toán nghỉ việc 5.384.615).

## 3. Tham số: thư viện đã có / còn thiếu

Đã có ở `vn.tham-so-phap-ly`: `BHXH_NLD`, `BHYT_NLD`, `BHTN_NLD`, `BHXH_DN_*`, `BHYT_DN`, `BHTN_DN`, `TY_LE_KPCD`, `HE_SO_TRAN_BHXH`, `HE_SO_TRAN_BHTN`, `LUONG_CO_SO`, `LUONG_TOI_THIEU_VUNG_*`, `TNCN_BAC_*_DEN`, `TNCN_THUE_SUAT_*`, `TNCN_GIAM_TRU_*`, `TNCN_MIEN_LAM_THEM_BAN_DEM`, `LAM_THEM_*`, `LAM_DEM_THEM`, `LAM_THEM_DEM_THEM`, `GIO_LAM_VIEC_NGAY`, `GIOI_HAN_LAM_THEM_*`, `PHEP_NAM_*`.

Còn thiếu (B2 nhận làm tham số đầu vào của kỳ lương, ghi rõ nguồn trên màn; thêm vào thư viện là việc riêng của chủ thư viện):

| Thiếu | Dùng cho | Đề xuất |
|---|---|---|
| Số ngày không làm, không hưởng lương thì không đóng BH tháng đó (14) | §4.2, §11.1 | khoá mới `BHXH_NGAY_KHONG_DONG` |
| Đoàn phí 1%, trần 10% lương cơ sở | §4.2 | quy chế công đoàn, không phải luật thuế — cấu hình của đơn vị |
| Mức miễn thuế tiền ăn giữa ca | §4.1 | kế toán thuế xác nhận (bản mô tả tự ghi "kế toán thuế xác nhận ngưỡng") |
| Trần thu hồi bồi thường 30% | §4.2 | khoá mới `BOI_THUONG_TOI_DA_THANG` |

## 4. Câu hỏi mới

| Mã | Câu hỏi | Đề xuất | Ai trả lời |
|---|---|---|---|
| Q044-6 | **Bản mô tả và thư viện vênh nhau về miễn thuế làm thêm giờ.** §4.1 / §8.3 chỉ miễn phần trả cao hơn giờ thường (ví dụ: thuế 274.260). Thư viện có `TNCN_MIEN_LAM_THEM_BAN_DEM = 1` từ 2026-01-01 ("miễn toàn bộ tiền lương làm đêm, làm thêm giờ", Luật 109/2025/QH15) → cùng ví dụ ra thuế 236.260. | Bộ tính theo thư viện (có phiên bản, có căn cứ); test cả hai cách. Kế toán trưởng xác nhận cách nào đúng cho kỳ 2026. | kế toán trưởng · kế toán thuế |
| Q044-7 | Tháng có thưởng / truy lĩnh: thuế tính trên tổng các lần chi trong tháng (§6.4 bước 3) — bảng lương và đợt thưởng chung một tháng thì đợt sau tính lại thuế của cả tháng? | Có: đợt sau tính trên tổng tháng, trừ số đã khấu trừ ở đợt trước | kế toán thuế |
| Q044-8 | §3.3 ghi công chuẩn 23, §8 dùng công chuẩn 26 cho cùng người, cùng kỳ. | Theo §8 (26, nghỉ 1 ngày / tuần); công chuẩn lấy từ lịch làm việc ở B6 | HR – C&B |
