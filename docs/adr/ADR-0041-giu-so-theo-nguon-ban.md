# ADR-0041 · Giữ sổ theo nguồn bán: mỗi nguồn một phạm vi, nguồn không quầy có phần ngày riêng
<!-- [2027-01-01 10:42 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — ADR-0041: mở cổng Store Day cho nhiều nguồn, Open CRM là nguồn đầu tiên giữ toàn bộ -->

- **Trạng thái:** Đề xuất. Có hiệu lực khi chủ dự án gộp PR chứa tệp này vào `main` (R-FLOW-2, R-FLOW-7). Đợt 1, 2 có mã (cổng theo nguồn, phần ngày, bật / tắt và hỏi phễu qua API), tắt ở mọi sổ, chỉ bật được ở bản thử; đợt 3 tới 6 chưa có mã. <!-- [2027-01-02 05:51 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — đợt 2 có mã --> <!-- [2027-01-02 01:42 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — đợt 1 có mã -->
- **Ngày:** 2027-01-01 · **Người quyết:** Johnny Chu – Chu Hoàng Anh · **Mức Kernel:** K2 (đổi hành vi ghi sổ cho chứng từ mới của một nguồn mới; chứng từ đã ghi và nguồn đang chạy không đổi).
- **Luật, hợp đồng:** [R-KER](../rules/RULE-KERNEL.md), [R-FLOW](../rules/RULE-FLOW.md), [`bizcity_ledger_intake@1`](../contracts/BIZCITY-LEDGER-INTAKE-v1.md) (không đổi), [`bizcity_retail_source@1`](../contracts/BIZCITY-RETAIL-SOURCE-v1.md).
- **Nền:** [ADR-0039](ADR-0039-moi-so-la-mot-phap-nhan.md), [ADR-0040](ADR-0040-document-framework-lean.md), [BL-30-CONG-GHI-SO](../dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-CONG-GHI-SO.md).
- **Chi tiết, ví dụ số, chia đợt:** [NGUON-CRM-STORE-DAY](../dac-ta-nghiep-vu/van-hanh-chuoi/NGUON-CRM-STORE-DAY.md).

## Bối cảnh

Chủ dự án quyết ngày 2027-01-01: đơn của Open CRM là đơn độc lập, nối thẳng sang Open-Kế toán, qua phễu Store Day trước khi ghi sổ, như với Open Kiot.

Cổng hiện có không làm được việc đó:

- Giữ **một** phạm vi cho cả ứng dụng, khai sau đè khai trước, và chưa nơi nào ngoài bộ thử khai.
- Coi đơn trả thiếu và phiếu thu là bán nợ tại quầy nên ghi ngay. Đơn CRM phần lớn là COD, tức gần như đơn nào cũng đi vòng qua cổng.
- Một dòng ngày cho mỗi chi nhánh. Chung dòng thì ký ngày quầy sẽ kéo đơn CRM vào sổ, còn đơn CRM muộn sẽ dừng chuyển sổ của quầy.
- Chưa khai phạm vi thì cho qua. Với nguồn mà yêu cầu duy nhất là "không vào sổ trước khi đóng ngày", mặc định đó là sai.

## Quyết định

1. **Phạm vi theo nguồn.** Kernel giữ danh sách; mỗi nguồn khai tiền tố theo loại chứng từ, luật giữ và phần ngày. Một chứng từ thuộc đúng một nguồn. Tiền tố chồng nhau thì không khởi động.
2. **Luật giữ thuộc về nguồn,** không suy từ nội dung chứng từ. `counter-policy` là luật quầy hôm nay. `all` giữ mọi loại đã khai, kể cả đơn nợ, phiếu thu và đơn muộn. `cake` dùng `all`.
3. **Nguồn không quầy có phần ngày riêng** trong `store_days`. Quầy (POS, Kiot) là phần ngày rỗng, hành vi như cũ.
4. **Nguồn `all` đóng khi không chắc.** Chưa bật, ngoài chi nhánh hay ngoài khoảng ngày ⇒ từ chối và không lưu. Đã bật mà cấu hình lỗi ⇒ giữ chờ và báo. Không trường hợp nào cho qua.
5. **Với nguồn `all`, cổng xét trước chế độ duyệt,** và xét khách trước cổng. Lần chuyển sổ sau khi đóng ngày là lần duyệt.
6. **Khách có dấu trùng mà chưa khớp chắc thì chờ** ở mã `KH-HOLD`, không tạo, không sửa danh mục. Khách mới không trùng số điện thoại hay mã số thuế với ai thì tự tạo lúc ghi sổ (chủ dự án chốt 2027-01-02, Q-CRM-2). Áp cho nguồn `all` trước. <!-- [2027-01-02 12:45 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — chủ dự án trả lời Q-CRM-1, Q-CRM-2 -->
7. **Chỉ người có quyền đóng ngày ở Kế toán mới mở được đường vào sổ.** Nguồn chỉ gửi chứng từ và bảng kê.
8. **Tắt là đặt ngày cuối,** không phải xoá phạm vi. Chứng từ đang chờ không bao giờ được nhả ra chế độ tự động.

## Hệ quả

**Được:** một cơ chế cho mọi nguồn; thêm nguồn là thêm một mục khai; đơn CRM không có đường vào sổ sớm; quầy và CRM không chặn nhau.

**Mất:** doanh thu, công nợ và tồn kho ở sổ của đơn CRM trễ tới lúc đóng ngày; chi nhánh có cả hai phải ký hai lần; có chứng từ chờ thì không lùi được về bản mã cũ nếu chưa đóng hết ngày.

**Phải làm:** một migration thêm hai cột và đổi một chỉ mục duy nhất; bốn điểm gọi trong `packages/kernel/src/modules/documents/document.service.ts`; bộ thử so từng byte cho POS và Kiot (R-KER-5); mục "Thay đổi định khoản" trong CHANGELOG ghi "không đổi bút toán của nguồn đang chạy".

**Không đổi:** khuôn cửa nạp, luật định khoản, bảng sổ cái, trigger bảo vệ, khoá kỳ, tên các mã lỗi Store Day đã chốt 24/12.

## Phương án đã cân nhắc

| Phương án | Vì sao không chọn |
|---|---|
| Thêm `cake.` vào phạm vi một hàm hiện có | Đơn COD và phiếu thu vẫn lọt; kéo theo bật `pos:` khi `chotNgay` chưa đổi |
| Đổi `postsNowByPolicy` cho mọi nguồn | Đổi chính sách quầy chủ đã chốt 24/12 |
| Dựa vào chế độ duyệt như Open Kiot hôm nay | Kế toán bấm một nút là vào sổ, ngày chưa đóng; đặt "tự động" thì vào ngay |
| Chung một dòng ngày với quầy | Ký quầy kéo đơn CRM vào sổ; CRM muộn dừng chuyển sổ của quầy |
| Bắt CRM dùng chi nhánh riêng | Tách kho chỉ để tách chữ ký; vẫn làm được nếu cửa hàng muốn |
| Hàng chờ riêng ở CRM, gửi sau khi đóng ngày | Kế toán không thấy chứng từ để đối chiếu; cơ chế đóng ngày thứ hai |
| Bảng mới cho bảng kê | Một cột trên phần ngày là đủ cho nguồn không quầy; xem lại khi nhận biên bản ca của Kiot |
