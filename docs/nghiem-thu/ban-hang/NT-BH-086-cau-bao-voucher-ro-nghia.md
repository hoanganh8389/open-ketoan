# NT-BH-086 · Câu báo voucher rõ nghĩa: giảm % quá 100, hai mã cùng đợt trong một đơn
<!-- [2026-12-04 10:55 AM khanhtd] NGHIEM-THU — tạo phiếu từ kết quả test lại voucher (bàn giao BH21 04/12), V-3 và V-4 (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — Voucher (`modules/voucher`) |
| Màn hình | BH21 Voucher; máy bán (bước thanh toán nhập mã); BH10 phiếu bán |
| Bộ phận yêu cầu | Bán hàng (test lại luồng voucher sau bàn giao) |
| Ngày tạo | 04/12/2026 |
| Trạng thái | **Chờ nghiệm thu** — đã chốt 04/12/2026 (Khánh chốt; Võ Hoàng giao toàn quyền BH19 / BH21 ngày 04/12) <!-- [2026-12-04 11:50 AM khanhtd] NGHIEM-THU — đã code, test tự động đạt (đóng góp) --> |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị

Khi bị chặn, người dùng đọc câu báo phải biết **sai gì, làm gì tiếp** (R-REV-17). Hai câu báo của voucher đang chặn đúng nhưng nói sai hoặc khó hiểu:

1. Kế toán lưu đợt **giảm %** với phần trăm lớn hơn 100: câu báo hiện tên trường kỹ thuật `discountPercent: không được lớn hơn 100`. Cùng form, khi **thiếu** phần trăm thì câu báo đúng tiếng Việt.
2. Thu ngân nhập **hai mã cùng một đợt** "mỗi khách tối đa 1" vào **một đơn** của khách chưa dùng mã nào: câu báo "Khách đã dùng 1 voucher của đợt …" làm thu ngân tưởng khách đã dùng mã ở lần mua trước.

Phiếu này chỉ đổi **câu báo**. Luật chặn giữ nguyên: vẫn chặn, cùng mã lỗi.

## 2. Khai báo trước

- Khách A, khách B có SĐT; mặt hàng 100.000đ có giá ở bảng giá công ty và có tồn ở CN01.
- Đợt "Hè 50K": TGS phát, mệnh giá 50.000, **mỗi khách tối đa 1**, sinh lô mã không SĐT.

## 3. Các bước thao tác

1. BH21 → **Thêm đợt** → loại giảm **%**, nhập **150**, giảm tối đa 20.000 → **Ghi**.
2. Máy bán CN01, khách B, giỏ 2 × 100.000 → nhập **hai mã** của đợt "Hè 50K" → Thanh toán.
3. Khách A đã dùng một mã đợt "Hè 50K" ở đơn trước → đơn mới nhập mã thứ hai của đợt → Thanh toán.

## 4. Số liệu đầu vào

| Bước | Dữ liệu |
|---|---|
| 1 | Giảm 150 %, tối đa 20.000 |
| 2 | Khách B, mã HE…1 và HE…2 cùng đơn, đơn 200.000 |
| 3 | Khách A đã dùng HE…0 ở đơn trước; đơn mới mã HE…3 |

## 5. Kết quả mong đợi

| Bước | Kết quả | Mã lỗi (`details.reason`) |
|---|---|---|
| 1 | Không lưu. Câu báo: **"Phần trăm giảm tối đa 100 (vd 10 = giảm 10 %)"**; không hiện tên trường `discountPercent` | (lỗi kiểm dữ liệu, như "thiếu phần trăm") |
| 1b | Giảm % nhập 0 hoặc để trống: giữ câu đang có "Voucher giảm % phải nhập phần trăm giảm (lớn hơn 0, tối đa 100)" | như cũ |
| 2 | Chặn mã thứ hai. Câu báo: **"Đơn này đã có 1 mã của đợt Hè 50K — mỗi khách tối đa 1, bỏ bớt mã HE…2"** | `VOUCHER_USED` (giữ nguyên) |
| 3 | Chặn như cũ, câu giữ nghĩa "đã dùng ở đơn trước": "Khách đã dùng 1 voucher của đợt Hè 50K — mỗi khách tối đa 1" | `VOUCHER_USED` (giữ nguyên) |

Khách vừa đã dùng mã ở đơn trước vừa nhập thêm mã trong đơn này: câu báo nói đủ cả hai số (đã dùng trước + có trong đơn này).

## 6. Mặc định đã áp / ngoài phạm vi

- **Không thêm mã lỗi mới**: giữ `VOUCHER_USED`, nên không đổi danh mục mã lỗi của lõi (V-05 của bàn giao).
- Câu báo tiếng Việt của kiểm dữ liệu do **lõi open-silk** dịch (thay câu riêng của module bằng câu chung kèm tên trường). Không sửa lõi: phép kiểm "≤ 100" chuyển từ khuôn kiểm sang phép kiểm nghiệp vụ của module (`campaignProblems`), cùng chỗ với phép kiểm "thiếu phần trăm".
- Hai chương trình tích điểm "theo tiền" cùng áp thì cộng dồn điểm: **không thuộc phiếu này**, chờ kế toán trả lời.

## 7. Nơi sửa

| Tệp | Đổi |
|---|---|
| `modules/voucher/api/domain/voucher.ts` | Khuôn kiểm `discountPercent` bỏ giới hạn 100; `campaignProblems` thêm câu "> 100"; `checkCode` nhận số mã có trong đơn này riêng với số đã dùng trước để chọn câu báo |
| `modules/voucher/api/actions/order-quote.ts` | Truyền riêng số mã cùng đợt trong đơn này |
| `modules/voucher/test/voucher.test.ts` | Ca câu báo mới |
| `apps/api/test/nt-bh-086-cau-bao-voucher.test.ts` | Test tái hiện qua API: đỏ trước khi sửa (bước 1, 2), xanh sau khi sửa |

## 8. Kết quả nghiệm thu

| Bước | Ngày | Đạt / Không | Ghi chú |
|---|---|---|---|
| 1 | 04/12/2026 | Đạt (test API) | 150 % → 400, câu "Phần trăm giảm tối đa 100 (vd 10 = giảm 10 %)", không có `discountPercent`; biên 100 % lưu được. Còn xem câu hiện trên form BH21 |
| 1b | 04/12/2026 | Đạt (test API) | Thiếu % và 0 % → câu cũ "phải nhập phần trăm giảm" |
| 2 | 04/12/2026 | Đạt (test API) | `VOUCHER_USED`, "Đơn này đã có 1 mã của đợt Hè 50K — mỗi khách tối đa 1, bỏ bớt mã …". Còn xem câu hiện ở máy bán |
| 3 | 04/12/2026 | Đạt (test API) | Giữ "Khách đã dùng 1 voucher của đợt Hè 50K — mỗi khách tối đa 1" |
