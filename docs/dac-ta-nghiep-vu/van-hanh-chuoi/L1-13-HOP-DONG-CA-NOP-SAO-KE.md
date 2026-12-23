# L1-13 · Hợp đồng mã ca trên phiếu nộp tiền và dòng sao kê — bàn giao cho lane 3 và lane 4

<!-- [2026-12-23 01:59 PM Johnny Chu - Chu Hoàng Anh] L1-13 — tài liệu bàn giao: trường, định danh, chống trùng, lỗi, bộ dữ liệu mẫu; hành vi đo ở cửa nạp thật trên main b471aca2a + lõi open-silk 0.9.11 -->

Lane 1 giữ L1-13. Người dùng: **lane 3** (BL-07 nối ca bán với phiếu nộp, BL-18 sao kê và ghép bill QR), **lane 4** (BL-08 tập kỳ vọng). Tài liệu này **không** nối phiếu với ca và **không** nhập sao kê: hai việc đó là BL-07 và BL-18.

Nguồn sự thật:

| Thứ | Ở đâu | Phiên bản |
|---|---|---|
| Trường `shiftCode` của phiếu nộp | lõi `@bizcity/contracts` › `cashTransferSchema` (open-silk #867) | 0.9.11, app ghim từ #2489 |
| Một dòng sao kê | lõi `@bizcity/contracts` › `bankStatementLineSchema` (open-silk #867) | 0.9.11 |
| Một lần thu một hiệu lực | `collectionId` — [BL-03-DE-XUAT](BL-03-DE-XUAT.md), PR #2362 | hợp đồng nạp 1.9.0 |
| Hành vi đo được | `apps/api/test/l1-13-ma-ca-phieu-nop.test.ts` (cửa nạp thật `POST /api/v1/documents`) | main `b471aca2a` |

## 1. Phiếu nộp tiền của ca (`cash_transfer`)

Phiếu nộp tiền ca = chuyển tiền mặt quầy (`fromMethodCode`) sang ngân hàng (`toMethodCode`), thường cùng chi nhánh.

| Trường | Bắt buộc | Luật (lõi) | Ghi chú cho người gửi |
|---|---|---|---|
| `docKey` | có | ≥ 3 ký tự; định danh phiếu trong **một đơn vị** | do open-pos cấp, không đổi khi sửa phiếu |
| `version` | không (mặc định 1) | số nguyên; muốn sửa phiếu đã nhận thì **tăng** | xem §3 |
| `shiftCode` | **không** | chuỗi đã bỏ khoảng trắng hai đầu, 1–64 ký tự | phiếu cũ không có trường này vẫn nhận; lõi **không** kiểm ca có thật |
| `totals.total` | có | số dương | số tiền nộp thực tế |

Đề xuất cách đặt mã ca (lõi không ép): `<mã cửa hàng>-<yyyymmdd ngày kinh doanh>-<mã ca>`, ví dụ `CH01-20261220-C2`. Ngày kinh doanh theo lịch và mốc cắt của cửa hàng (STORE-DAY, BL-30), không theo ngày máy chủ.

## 2. Một dòng sao kê (`bankStatementLineSchema`, khuôn chặt)

| Trường | Luật |
|---|---|
| `bankCode` | 1–32 ký tự, tài khoản ngân hàng của công ty |
| `txnRef` | 1–64 ký tự, mã giao dịch của ngân hàng |
| `bookedOn` | ngày ISO |
| `direction` | `in` hoặc `out` |
| `amount` | **dương**; dấu nằm ở `direction` |
| `description`, `counterpartyName`, `counterpartyAccount` | không bắt buộc |

- Định danh một dòng là **`bankCode` + `txnRef`**: app nhập sao kê **phải từ chối** cặp đã có (lõi nói rõ; cửa nhập chưa có — BL-18).
- Khuôn chặt: trường lạ bị từ chối. Dòng sao kê **không** mang mã ca; ghép với ca / bill là việc của app.

## 3. Định danh và chống trùng (đo ở cửa nạp thật)

| Tình huống | Kết quả đo 23/12 | Bất biến |
|---|---|---|
| Phiếu mới | `200`, `status: posted` | một bản ghi |
| Gửi lại y hệt (cùng `docKey` + `version`) | `200`, `status: unchanged` | không ghi thêm |
| **Cùng `version`, khác nội dung** (đổi mã ca, hay đổi số tiền) | `200`, `status: unchanged` — **bản đầu giữ nguyên, nội dung mới bị bỏ qua** | không ghi thêm. Bên gửi **không** biết thay đổi bị bỏ — xem §6 câu 1 |
| `version` cao hơn | `200`, `posted`; bản ghi mang nội dung mới, bản cũ vào lịch sử (hợp đồng nạp §7, test này không đo) | đảo + ghi mới, không xoá |
| `version` thấp hơn bản đang có | `409 CONFLICT` | không đổi |
| `shiftCode` rỗng (chỉ khoảng trắng) hoặc > 64 ký tự | `400 VALIDATION_ERROR`, `details` nêu `shiftCode` | không lưu gì |
| Hai đơn vị cùng `docKey` và mã ca | hai bản ghi độc lập | không lẫn tenant |

Một **lần thu** (không phải một phiếu) chỉ ghi tiền một lần nhờ `collectionId` (BL-03): phiếu bán và phiếu thu cùng `collectionId` ⇒ tiền vào sổ một lần. Sao kê là **đối soát**, không phải cửa ghi sổ: một dòng báo có khớp một lần thu không được tạo bút toán tiền thứ hai.

## 4. Lane 3 dùng thế nào (đề xuất, BL-07 / BL-18 quyết)

- **BL-07 nối ca:** đọc phiếu nộp theo `shiftCode`; mã ca không tìm thấy ⇒ phiếu ở trạng thái "chưa nối" (không từ chối nhận, không tự gán ca). Phiếu cũ không mã ca ⇒ "chưa nối", cần người gán.
- **Số thực nhận vs kỳ vọng:** chênh mỗi ca là **một** phát hiện riêng; +100.000 ở ca này và −100.000 ở ca kia không bù nhau (BL-30 U30-04).
- **BL-18 sao kê:** nhập từng dòng, từ chối cặp `bankCode`+`txnRef` trùng; ghép với lần thu theo `collectionId` / bill; một lần thu nhiều lần báo có (thu một phần) là nhiều dòng, tổng không vượt lần thu.
- Trạng thái nên có cho BL-30 đọc (`StoreDaySourcePort.findings`, hợp đồng `store-day@0-nhap`): `cho` (QR còn hạn, mang `waitingUntil`), `khop`, `lech` (mỗi dòng một phát hiện), `qua-han`.

## 5. Bộ dữ liệu mẫu (giả lập) và tổng kỳ vọng

Đơn vị T1, cửa hàng CH01, ngày kinh doanh 20/12/2026, giờ VN.

| # | Nguồn | Dữ liệu | Kỳ vọng |
|---|---|---|---|
| F1 | Ca C1 bán tiền mặt 3.500.000; phiếu nộp `CH01-20261220-C1` 3.500.000 | khớp | 0 phát hiện |
| F2 | Ca C2 bán tiền mặt 2.000.000; phiếu nộp `CH01-20261220-C2` 1.900.000 | thiếu 100.000 | 1 phát hiện −100.000 ở C2 |
| F3 | Ca C3 không gửi phiếu nộp | im lặng | C3 là **thiếu nguồn**, không phải 0 |
| F4 | Bill QR 600.000 (`collectionId` Q-1), sao kê báo có 600.000 `NH-A`/`FT001` | khớp | tiền ghi **một** lần (phiếu bán), sao kê chỉ đối soát |
| F5 | Bill QR 400.000 (`collectionId` Q-2), sao kê báo có 250.000 + 150.000 (`FT002`, `FT003`) | thu hai phần | khớp đủ; không vượt 400.000 |
| F6 | Dòng `NH-A`/`FT001` gửi lại | trùng định danh | bị từ chối, tổng không đổi |
| F7 | Bill QR 300.000 còn hạn báo có, chưa có dòng sao kê | chờ | `cho` tới hạn, quá hạn ⇒ phát hiện |
| F8 | Đơn vị T2 cùng `CH01-20261220-C1`, cùng `docKey` | khác đơn vị | độc lập với T1 |

Tổng tiền mặt nộp T1/CH01/20-12: 3.500.000 + 1.900.000 = **5.400.000**; tổng QR đã khớp: 600.000 + 400.000 = **1.000.000**; còn chờ: **300.000**.

## 6. Chờ chủ quyết

1. **Cùng phiên bản, khác nội dung** (§3): giữ `unchanged` như hợp đồng nạp 1.x hiện viết, hay trả lỗi xung đột nội dung (ví dụ `409` + mã riêng) để bên gửi biết phải tăng `version`? Đổi nằm ở Kernel (`document.service.ts`) và đụng mọi bên gửi, cần bản hợp đồng nạp mới — không tự đổi.
2. Có chốt cách đặt mã ca ở §1 làm chuẩn cho open-pos không.

## 7. Đã chứng minh / chưa

- Đã chứng minh ở cửa nạp thật: §3 (9 ca test, `l1-13-ma-ca-phieu-nop.test.ts`) và khuôn dòng sao kê §2.
- **Chưa:** nối đúng ca (nửa sau của L1-C14, BL-07); nhập sao kê và từ chối dòng trùng (BL-18); bộ dữ liệu §5 chưa chạy được vì hai việc trên chưa có cửa. Không ghi L1-C14 đạt.
