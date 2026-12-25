# Kết quả kiểm thật H2-1 + H2-2 (phiên làm việc)

Chạy lúc 2026-12-23 16:11 UTC bằng `kiem-h2-phien-that.mjs`: app web thật + API thật trên CSDL test, dữ liệu giả. 43 đạt · 0 không đạt · 0 bỏ qua (bỏ qua không phải đạt).

| Mã | Phép kiểm | Kết quả |
|---|---|---|
| H2-E2E-01a | Người A đã xem danh sách người dùng (dữ liệu A có trong bộ nhớ đệm) | Đạt |
| H2-E2E-01b | Đăng xuất: bộ nhớ đệm không còn dữ liệu của A | Đạt |
| H2-E2E-01c | Người B vào cùng máy: bộ nhớ đệm và màn không có dữ liệu của A | Đạt |
| H2-E2E-01d | B mở thẳng màn người dùng (B không có quyền): không thấy dữ liệu A còn sót | Đạt |
| H2-E2E-01e | Không lỗi JavaScript | Đạt |
| H2-E2E-02a | Yêu cầu gửi dưới CN01 (header x-chi-nhanh) | Đạt |
| H2-E2E-02b | Đổi sang CN02 khi đang chờ: câu trả lời CN01 về muộn không tới tay người gọi (AbortError) | Đạt |
| H2-E2E-02c | Yêu cầu sau khi đổi đi dưới CN02 và nhận dữ liệu bình thường | Đạt |
| H2-E2E-02d | Màn danh mục (react-query): đổi chi nhánh khi đang tải ⇒ hỏi lại dưới chi nhánh mới, màn vẫn có dữ liệu | Đạt |
| H2-E2E-02e | Đổi ghế (giữ chi nhánh) khi đang chờ: câu trả lời cũ không tới tay người gọi | Đạt |
| H2-E2E-02f | Không lỗi JavaScript | Đạt |
| H2-E2E-03a | Đăng xuất khi đang tải: bộ nhớ đệm và màn đăng nhập không có dữ liệu người dùng | Đạt |
| H2-E2E-03b | Yêu cầu đang bay không trả dữ liệu cho người gọi | Đạt |
| H2-E2E-03c | Lệnh đăng xuất vẫn tới máy chủ (đường /auth/* không bị cắt) | Đạt |
| H2-E2E-03d | Không bật khay lỗi vì huỷ (không phải lỗi máy chủ) | Đạt |
| H2-E2E-03e | Không lỗi JavaScript | Đạt |
| H2-E2E-04a | Ghi đã tới máy chủ rồi đổi chi nhánh: người gọi nhận AbortError (không báo thành công giả) | Đạt |
| H2-E2E-04b | Không tự gửi lại (đúng 1 lần gửi với khoá chống gửi lặp đó) | Đạt |
| H2-E2E-04c | Tra máy chủ: bản ghi ĐÃ có (huỷ mạng không huỷ ghi đã tới máy chủ) | Đạt |
| H2-E2E-04d | Ghi chưa tới máy chủ rồi đổi chi nhánh: người gọi nhận AbortError, máy chủ KHÔNG có bản ghi, không tự gửi lại | Đạt |
| H2-E2E-04e | Tra lại bằng khoá cũ (cùng thân): máy chủ phát lại kết quả đã ghi, không ghi lần hai | Đạt |
| H2-E2E-04g | Đang làm mới vé (sau 401) thì đổi chi nhánh: không gửi lại lệnh ghi dưới chi nhánh mới, người gọi nhận AbortError, máy chủ không có bản ghi | Đạt |
| H2-E2E-04f | Không lỗi JavaScript | Đạt |
| H2-E2E-05a | Người gọi huỷ: yêu cầu của người đó dừng ngay (AbortError, không chờ câu trả lời) | Đạt |
| H2-E2E-05b | Huỷ của một người gọi không cắt yêu cầu khác của cùng ngữ cảnh | Đạt |
| H2-E2E-05c | Có tín hiệu người gọi (chưa huỷ) mà đổi chi nhánh: vẫn bị cắt | Đạt |
| H2-E2E-05d | Không lỗi JavaScript | Đạt |
| H2-E2E-06a | Giả lập trình duyệt thiếu AbortSignal.any: app vẫn đăng nhập, vẽ được màn | Đạt |
| H2-E2E-06b | Thiếu AbortSignal.any, không có tín hiệu người gọi: đổi chi nhánh vẫn cắt | Đạt |
| H2-E2E-06c | Thiếu AbortSignal.any, CÓ tín hiệu người gọi (như react-query): đổi chi nhánh vẫn cắt, câu trả lời cũ không tới | Đạt |
| H2-E2E-06d | Thiếu AbortSignal.any: người gọi tự huỷ vẫn dừng được | Đạt |
| H2-E2E-06e | Thiếu AbortSignal.any: màn danh mục vẫn tải dữ liệu | Đạt |
| H2-E2E-06f | Không lỗi JavaScript | Đạt |
| H2-E2E-07a | Cờ máy (localStorage) tắt: không có phiên, không tín hiệu phiên | Đạt |
| H2-E2E-07b | Cờ tắt: phiên lõi không gọi /api/v1/workspace (màn Bàn làm việc tự gọi qua lib/api.ts không tính) | Đạt |
| H2-E2E-07c | Cờ tắt: đổi chi nhánh không cắt yêu cầu (hành vi như trước H2) | Đạt |
| H2-E2E-07d | Cờ tắt: màn danh mục chạy bình thường | Đạt |
| H2-E2E-07e | Không lỗi JavaScript | Đạt |
| H2-E2E-07f | Bỏ cờ (máy khác / tải lại không cờ): phiên bật lại, phiên lõi gọi /api/v1/workspace | Đạt |
| H2-E2E-07g | Cờ lúc dựng VITE_TAT_PHIEN_LAM_VIEC=1: không phiên, không gọi /api/v1/workspace, app chạy | Đạt |
| H2-E2E-08- | Trước khi thu hồi: C (kế toán trưởng) ghi được — để chắc lần từ chối sau là do thu hồi | Đạt |
| H2-E2E-08a | Thu hồi quyền (đổi vai về chỉ xem) khi màn đang mở: lệnh ghi kế tiếp bị máy chủ từ chối | Đạt |
| H2-E2E-08b | Không lỗi JavaScript | Đạt |
