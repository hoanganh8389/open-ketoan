# NT-BH-118 · Thông tin hoá đơn nháp từ máy bán (khi hoá đơn chờ kế toán phát hành)
<!-- [2026-12-11 03:29 PM Võ Hoàng] NGHIEM-THU — NT-BH-118: tạo phiếu theo yêu cầu 11/12 (Ớt Chuông: bán nhanh, ít thao tác; thông tin hoá đơn là nháp, kế toán chốt + gửi thuế) (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — máy bán POS (module `pos`), màn **BH27 Hoá đơn chờ phát hành**; máy bán Ớt Chuông (tgs_pos nhánh `ot-chuong`) |
| Bộ phận yêu cầu | Bán hàng — Võ Hoàng, 11/12/2026 |
| Ngày tạo | 11/12/2026 |
| Trạng thái | **Đang làm** — code + test trên máy local, chờ Hoàng thử |
| Liên quan | [NT-BH-110](NT-BH-110-hoa-don-cho-phat-hanh.md) (hàng chờ phát hành), [NT-BH-034](NT-BH-034-hoa-don-tai-quay-bao-cao-khach.md) (luật bắt buộc người mua — luồng TGS giữ nguyên), [NT-BH-010](NT-BH-010-pos-hoa-don-dien-tu.md) |
| Trụ cột / tiêu chí | Chỉ khi công tắc BH17 "Hoá đơn POS chờ kế toán phát hành" **bật**. Tắt (TGS): máy bán, luật bắt buộc và màn hoá đơn như cũ. |

## 1. Hiện trạng (trước phiếu)

- Bật công tắc NT-BH-110: máy bán không phát hành, nhưng **không còn chỗ ghi thông tin hoá đơn khách muốn** (hộp "Hoá đơn VAT" sau thanh toán bị ẩn); hàng chờ BH27 **không nhận** người mua từ đơn (chỉ kế toán gõ lại).
- Máy bán vẫn còn màn / nút gửi thuế, gửi Viettel ("Kiểm tra gửi thuế", nút ở chi tiết đơn, chốt ca, trả hàng).
- Có MST thì hộp hoá đơn sau thanh toán **bắt buộc Địa chỉ** (luật NT-BH-034, `taxBuyerRequirement` của POS cũ) — Ớt Chuông thấy chậm.

## 2. Cách làm

1. **Máy bán (công tắc bật)**:
   - bỏ hẳn màn "Kiểm tra gửi thuế" và mọi nút gửi thuế / Viettel / hoá đơn điều chỉnh; không hộp hoá đơn sau thanh toán;
   - ô khách có nút **Hoá đơn (nháp)**: MST, tên công ty, địa chỉ, email, tên người mua — **không ô nào bắt buộc**, ghi chú "Thông tin hoá đơn (nháp) — kế toán phát hành"; gửi kèm đơn (`einvoiceDraft`).
2. **Máy chủ**: đơn vào hàng chờ kèm **người mua nháp** = khách của đơn (tên, SĐT — bỏ nhãn "Khách lẻ"), thông tin hoá đơn ô khách (NT-BH-034), đè bằng ô hoá đơn nháp. Không kiểm bắt buộc lúc bán; MST sai khuôn vẫn ghi (nháp).
3. **BH27**:
   - cột MST và "Người mua (nháp)": đủ để phát hành, hoặc ⚠ câu thiếu (vd "Đã nhập mã số thuế — phải nhập Địa chỉ");
   - hộp Sửa có thêm ô Tên công ty; ô gõ mới **gộp** vào người mua nháp (ô để trống giữ nguyên);
   - **Phát hành** kiểm luật người mua (NT-BH-034: MST 10 / 12 / 13 số; có MST → tên + địa chỉ; căn cước 12 số → email). Đơn chưa đủ không gửi, kết quả báo từng đơn kèm ô (`field`); khách lẻ không ghi gì vẫn phát hành.

## 3. Ca kiểm (`apps/api/test/nt-bh-118-hoa-don-nhap-may-ban.test.ts`)

| Ca | Nội dung | Kết quả |
|---|---|---|
| T1 | Công tắc tắt: đơn kèm hoá đơn nháp bán như cũ, không vào hàng chờ | ✅ |
| T2 | Bật: có MST, thiếu địa chỉ vẫn bán; người mua nháp vào hàng chờ; BH27 báo thiếu Địa chỉ; khách lẻ không cảnh báo | ✅ |
| T3 | Phát hành chặn đơn thiếu địa chỉ (field address, không phát sự kiện), khách lẻ vẫn gửi; kế toán bổ sung địa chỉ (gộp nháp) → phát hành được, sự kiện mang người mua | ✅ |
| T4 | MST sai khuôn vẫn bán; phát hành báo ô Mã số thuế | ✅ |
| T5 | Khách theo SĐT mang MST ở ô khách → người mua nháp gồm tên, SĐT, MST, địa chỉ | ✅ |

## 4. Chờ chốt

- Không.
