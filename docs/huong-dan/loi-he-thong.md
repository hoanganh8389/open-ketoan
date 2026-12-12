# Lỗi hệ thống (HT20)
<!-- [2026-12-11 08:19 PM Johnny Chu - Chu Hoàng Anh] DOC-NO-HE-THONG — hướng dẫn trong app cho màn Lỗi hệ thống (SC-DOC-6, #807). -->

Màn này gom các lỗi xảy ra trên máy chủ thành **mục lỗi**, chia theo phân hệ. Dùng để biết chỗ nào đang hỏng, mở chi tiết một lần lỗi, và
đánh dấu mục nào cần sửa. Mở ở **Hệ thống → Lỗi hệ thống**.

Ai làm được gì:
- Mọi người đã đăng nhập: xem danh sách, **Tra mã**, **Sửa lỗi này**, **Bỏ qua**, **Mở lại**.
- Người có quyền **cấu hình hệ thống** (`settings:write`): thêm **Quét ngay**, công tắc **Tự sửa**, **Dựng lại ngay**.

## Một mục lỗi là gì

Máy quét đọc log máy chủ mỗi 60 giây. Các lần lỗi **giống nhau** (cùng phân hệ, mã lỗi, chức năng và câu báo; số trong câu báo coi như nhau)
gộp thành một mục. Mỗi mục có số lần, lần đầu, lần cuối và mã tra cứu của lần gần nhất.

Hai loại:

| Loại | Là gì | Thường làm gì |
|---|---|---|
| **Phần mềm** | HTTP 5xx, log mức error / fatal — code sai | Cần sửa code: bấm **Sửa lỗi này** |
| **Từ chối** | HTTP 4xx có mã lỗi (`VALIDATION_ERROR`, `CONFLICT`…) — thường do dữ liệu nhập | Không sửa code. Xem câu báo đã đủ rõ chưa; nếu thật ra là chặn nhầm thì bấm **Sửa lỗi này** |

## Đọc màn hình

- **Thanh trên cùng**: công tắc **Tự sửa**, lần quét gần nhất (bao lâu trước, bao nhiêu lần lỗi mới), trạng thái **Dựng lại**.
  Dòng quét báo "lỗi khi đọc Loki" nghĩa là máy chủ chưa đọc được log: khai địa chỉ Loki ở **Cấu hình hệ thống (HT13)**.
- **Kết nối**: cron máy chủ (chấm xanh khi vừa ghé trong 2 phút) và các máy sửa lỗi đang dùng khoá kết nối.
- **Nhật ký sửa**: 20 lần sửa gần nhất — máy nào sửa, sửa gì, mục lỗi nào, commit nào trên nhánh `dev`.
- **Bốn ô số**: lỗi phần mềm cần sửa · mục được yêu cầu sửa · kiểu từ chối hôm nay · đã sửa hôm nay. Bấm một ô để lọc bảng theo ô đó.
- **Bảng mục lỗi**: thẻ theo phân hệ, ô chọn **Loại** và **Trạng thái**. Mặc định chỉ hiện lỗi phần mềm chưa xong.
  Màn tự làm mới mỗi 30 giây.

## Trạng thái của một mục

**Mới** → **Được yêu cầu sửa** → **Đang sửa** → **Đã sửa** (kèm commit), hoặc **Bỏ qua**. Mục đã sửa mà lỗi xảy ra lại sau lúc sửa hiện
**Tái phát**. Dòng "giữ tới hh:mm" nghĩa là một máy sửa lỗi đang giữ mục đó, máy khác né để không sửa trùng.

## Các nút trên một dòng

| Nút | Làm gì |
|---|---|
| **Tra mã** | Mở Bàn điều tra (DEV02) ở thẻ mới với lần lỗi gần nhất: câu báo, chức năng, vết xử lý. Xem [Bàn điều tra](ban-dieu-tra.md) |
| **Sửa lỗi này** | Đánh dấu **Được yêu cầu sửa** — người phụ trách phân hệ hoặc lịch tự sửa xử lý trước |
| **Bỏ qua** | Không phải lỗi cần sửa (vd người dùng nhập sai, câu báo đã rõ). Có thể ghi lý do |
| **Mở lại** | Đưa mục **Đã sửa** / **Bỏ qua** về **Mới** |

## Tự sửa và Dựng lại (người quản trị)

- **Tự sửa** (mặc định tắt): bật để lịch tự sửa chạy trên máy của đội phát triển được kéo lỗi về, sửa, kiểm chuẩn rồi đẩy nhánh `dev`.
  Chỉ áp dụng cho bản cài **dev**; bản test / chính thức luôn đi qua PR có người duyệt. Bỏ tick khi muốn "đóng băng", vd trước buổi demo.
- **Quét ngay**: đọc log ngay, không đợi 60 giây.
- **Dựng lại ngay**: yêu cầu máy chủ kéo code mới nhất của nhánh `dev` và dựng lại (sao lưu CSDL trước). Mất khoảng 2–5 phút, người đang
  dùng có thể bị gián đoạn. Cần cron trên máy chủ đang chạy; khi chưa có, trạng thái đứng ở "Đang chờ máy chủ nhận". Bấm **xem log** để đọc
  kết quả lần dựng lại gần nhất.

## Khi không thấy gì

| Thấy | Nghĩa là |
|---|---|
| "Chưa ghi nhận lỗi nào" | Máy quét chưa thấy lỗi nào, hoặc chưa đọc được log (xem dòng quét ở thanh trên) |
| "Quét lỗi: chưa chạy" | Máy chủ vừa khởi động; chờ một phút |
| "Không có mục khớp bộ lọc" | Có lỗi nhưng bộ lọc đang ẩn; chọn **Mọi loại** / **Mọi trạng thái** |

Cài đặt máy chủ, khoá kết nối cho máy sửa lỗi, bảng phân hệ ↔ người phụ trách và quy trình sửa một lỗi:
`docs/ops/TU-DONG-SUA-LOI.md`.
