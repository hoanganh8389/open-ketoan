# NT-BH-153 · Đơn Open CRM chờ đóng ngày mới ghi sổ
<!-- [2027-01-01 10:42 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — tạo phiếu nháp cùng chốt thiết kế; số liệu dựng, không phải số thật -->

| | |
|---|---|
| Phân hệ | Bán hàng, Kế toán tổng hợp |
| Màn hình | ACC14, BH31 (đợt 5); đợt 1–4 kiểm qua API |
| Bộ phận yêu cầu | Chủ dự án |
| Ngày tạo | 01/01/2027 |
| Trạng thái | Nháp |
| Trụ cột / tiêu chí | không |
| Thiết kế | [NGUON-CRM-STORE-DAY](../../dac-ta-nghiep-vu/van-hanh-chuoi/NGUON-CRM-STORE-DAY.md) |

## 1. Mục đích quản trị

Đơn bán qua Open CRM vào thẳng Kế toán, nhưng sổ cái chỉ đổi sau khi có người kiểm đủ đơn, đúng khách và đóng ngày. Người dùng: kế toán công nợ (chọn khách), cửa hàng trưởng (đóng ngày), kế toán trưởng (mở lại). Dùng cuối mỗi ngày.

## 2. Khai báo trước

- Chi nhánh `CN01`; mặt hàng `SP01`, thuế 8 %, giá vốn 200.000đ, tồn 10.
- Khách `KH0007`, số 0900000001.
- Nguồn Open CRM bật cho `CN01` từ 05/01/2027. Loại chứng từ thử ở cả chế độ duyệt và tự động.
- Cùng chi nhánh có quầy POS, chế độ ghi sổ theo chốt ngày.

## 3. Các bước thao tác

1. 05/01: Open CRM gửi đơn A (COD, khách `KH0007`).
2. 05/01: gửi đơn B, mã khách `CAKE-01X`, số 0900000001.
3. Kế toán công nợ chọn `KH0007` cho đơn B.
4. Open CRM gửi bảng kê 05/01. Cửa hàng trưởng đóng phần ngày Open CRM; kế toán chuyển sổ.
5. 06/01: gửi phiếu thu đơn A. Đóng ngày 06/01, chuyển sổ.

## 4. Số liệu đầu vào

| Chứng từ | Ngày | Trước thuế | Thuế | Tổng | Đã thu |
|---|---|---|---|---|---|
| Đơn A, 1 `SP01` | 05/01 | 300.000 | 24.000 | 324.000 | 0 |
| Đơn B, 2 `SP01` | 05/01 | 600.000 | 48.000 | 648.000 | 0 |
| Phiếu thu A, chuyển khoản | 06/01 | | | 324.000 | |

## 5. Kết quả mong đợi

**Trên chứng từ / màn hình:**

| Mục | Mong đợi |
|---|---|
| Sau bước 1 | A chờ, `SD-HOLD`; 0 bút toán; tồn `SP01` ở sổ vẫn 10 |
| Sau bước 2 | B chờ, `KH-HOLD`, gợi ý `KH0007`; không có đối tượng mới; chưa đóng được ngày |
| Sau bước 3 | B còn `SD-HOLD` |
| Sau bước 4 | A, B đã ghi; tồn 7; nợ `KH0007` là 972.000 |
| Phiếu thu, trước khi đóng 06/01 | Chờ; nợ vẫn 972.000 |
| Sau bước 5 | Nợ 648.000 |
| Ngày quầy POS 05/01 | Không đổi trạng thái, không thêm chứng từ |

**Bút toán** (số tài khoản theo cấu hình của sổ):

| Nợ | Có | Số tiền | Ghi chú |
|---|---|---|---|
| 131 | 511 | 900.000 | A, B, đề ngày 05/01 |
| 131 | 3331 | 72.000 | A, B |
| 632 | 156 | 600.000 | 3 đơn vị × 200.000 |
| 112 | 131 | 324.000 | Phiếu thu A, đề ngày 06/01 |

**Báo cáo phải thấy:** trước khi đóng 05/01, báo cáo doanh thu ghi "chưa gồm 2 đơn, 972.000đ của Open CRM đang chờ"; sau khi đóng, doanh thu 05/01 tăng 900.000.

**Sai số làm tròn chấp nhận:** 0đ.

## 6. Trường hợp lệch chuẩn

| # | Làm thế này | Phần mềm phải |
|---|---|---|
| 1 | Bảng kê có 3 đơn, đã nhận 2 | Không cho đóng, nêu mã đơn thiếu |
| 2 | Bảng kê ghi B bản 2, đang giữ bản 1 | Không cho đóng, nêu B cần gửi lại |
| 3 | Gửi đơn C 100.000đ đề 05/01 sau khi đã đóng | Chờ, `SD-LATE`; sổ không đổi; ngày cần kiểm lại |
| 4 | Kế toán bấm ghi lẻ đơn A khi chưa đóng ngày | Từ chối, chỉ sang đóng ngày |
| 5 | Gửi lại đơn A cùng phiên bản | Không thêm gì, vẫn trả mã chờ |
| 6 | Cùng phiên bản, đổi 1đ | 409, giữ bản cũ |
| 7 | Gửi đơn khi nguồn chưa bật, hoặc đề 04/01 | Từ chối, không lưu |
| 8 | Hẹn tắt khi còn đơn chờ | Đơn cũ giữ nguyên, đóng ngày được; đơn ngày sau bị từ chối |
| 9 | Huỷ đơn A đã ghi sổ | Vào "Chờ huỷ", không tự đảo bút toán |
| 10 | Cửa hàng trưởng đóng ngày quầy | Không đơn Open CRM nào vào sổ |
| 11 | Khoá của sổ khác gửi, xem hoặc đóng | Không thấy, không làm được |
| 12 | Phiếu thu tới trước đơn | Ghi thành trả trước; đơn vào sổ thì tự ghép |

## 7. Kết quả chạy

| | |
|---|---|
| Ngày chạy | Chưa chạy. Mã có đợt 1, 2 (giữ chờ, bật / tắt, hỏi phễu); đóng ngày theo bảng kê và chọn khách chưa có |
| Bản code (commit) | |
| Test tự động | `apps/api/test/nguon-crm-*.test.ts` cho phần đợt 1, 2; CRM-03, 10, 11, 12 chưa viết |
| Tiêu chí lên mức | không đổi mức |

## 8. Biên bản nghiệm thu

| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|

## 9. Lịch sử thay đổi

| Ngày | Thay đổi |
|---|---|
| 01/01/2027 | Tạo phiếu nháp. Chờ trả lời Q-CRM-1, Q-CRM-2 |
| 02/01/2027 | Có API bật / tắt và hỏi phễu (bước 2 của phần Khai báo trước, ca lệch 7, 8, 11); chỉ bật được ở bản thử |
| 02/01/2027 | Chủ dự án chốt: ngày của Open CRM đóng riêng; khách mới không trùng ai thì tự tạo lúc ghi sổ |
