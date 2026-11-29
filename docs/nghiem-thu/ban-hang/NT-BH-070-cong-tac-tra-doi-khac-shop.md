<!-- [2026-11-29 02:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-070: công tắc cho / không cho trả, đổi hàng khác shop (BH17) + danh sách shop không nhận; báo cáo thêm cột Shop bán gốc (đóng góp) -->
<!-- [2026-11-29 05:45 PM Võ Hoàng] NGHIEM-THU — NT-BH-070: Hoàng chốt H1–H4 (29/11) — T3 đổi: bị chặn thì gửi yêu cầu trả / đổi khác shop, kế toán trưởng duyệt (đóng góp) -->
# NT-BH-070 · Công tắc trả / đổi hàng khác shop

| | |
|---|---|
| Phân hệ | Bán hàng — module `pos`: BH17 Cài đặt bán hàng, máy bán (hộp Hoàn hàng / Đổi hàng), BH14 Phiếu trả hàng máy POS, BH13 Đơn bán máy POS |
| Mục được giao | Checklist 28/11 tab Banhang-CTKM dòng 41: "Cấu hình phân quyền: cho phép đổi trả khác shop hoặc không được khác shop" |
| Ngày tạo | 29/11/2026 |
| Trạng thái | **Chờ nghiệm thu** — đã chốt 29/11/2026 (Võ Hoàng): T1–T4 ở §4, H1–H4 ở §6 (T3 đổi theo H2) |
| Căn cứ | Đề xuất `docs123/docs/module-pos/103-DE-XUAT-GIAO-HANG-POS-CONG-NO-TRA-KHAC-SHOP.md` §3, §4.1 A; NT-BH-030 Q1 (trả khác shop cùng MST, ghi sổ ở shop nhận — chốt 18/11) | (đề xuất — tệp ở nhánh code)

## 1. Hiện trạng

- NT-BH-030 Q1: máy bán **luôn** cho trả / đổi hàng của shop khác khi hai shop cùng MST chi nhánh. Khác MST / chưa khai MST thì chặn (`POS_RETURN_OTHER_SHOP`, cause `TAX_CODE_DIFFERENT` / `TAX_CODE_MISSING`).
- Khởi động máy bán (`GET /pos/bootstrap`) gửi `returnPolicy.crossShop` cố định `same_tax_code`.
- BH17 chưa có chỗ bật / tắt. Không chặn được riêng một shop (ví dụ shop nhỏ ít tiền két).
- BH14 có cột "Cửa hàng bán" nhưng không lọc / gom được theo shop bán gốc để chấm doanh số.

## 2. Cách làm

1. **BH17 → khối ① Máy bán tại quầy** thêm:
   - công tắc **"Cho trả / đổi hàng khác shop (cùng MST)"** — mặc định **Bật** (như hiện nay);
   - bảng **"Shop không nhận trả / đổi hàng của shop khác"** — đánh dấu từng cửa hàng.
   Khoá cấu hình: `bizcity.pos.return_cross_shop` (đúng / sai), `bizcity.pos.return_cross_shop_off_shops` (mảng mã cửa hàng). Ghi qua đường cài đặt chung của Core (quyền `settings:write`, có lịch sử ai đổi, lúc nào).
2. **Máy chủ** (một luật cho trả và đổi — T2): shop nhận khác shop bán của đơn gốc thì
   - công tắc **Tắt** → chặn mọi shop;
   - công tắc **Bật** mà shop nhận nằm trong danh sách → chặn shop đó;
   - còn lại → xét MST như NT-BH-030 (khác MST vẫn chặn kể cả khi công tắc bật).
   Chặn: `POS_RETURN_OTHER_SHOP` cause **`CROSS_SHOP_OFF`** (mã lỗi có sẵn, không thêm mã mới; `details.approvable = true`), câu báo **"Đơn mua ở CN01 (Chi nhánh 01) — cửa hàng này không nhận trả / đổi hàng của cửa hàng khác, mời khách ra CN01 hoặc bấm "Gửi yêu cầu trả / đổi khác shop" chờ kế toán trưởng duyệt"** (tên lấy ở danh mục chi nhánh, không có thì chỉ mã). Áp ở: còn trả được (`blockers` OTHER_SHOP + `crossShop.needApproval`), lập phiếu trả, đổi hàng.
   **Yêu cầu trả / đổi khác shop (H2):** thu ngân chọn dòng, ghi lý do, bấm **"Gửi yêu cầu trả / đổi khác shop"** — dùng lại luồng yêu cầu trả quá hạn (`POST /pos/return-approvals`, yêu cầu mang `kind = cross_shop`; các kiểm khác — MST, hoá đơn, số lượng, quà — vẫn phải qua). Người có quyền **Duyệt trả quá hạn** (`pos:return-approve`, mặc định kế toán trưởng) duyệt / từ chối ở BH14 thẻ **Yêu cầu cần duyệt** (cột Loại). Duyệt xong máy bán trả / đổi được **đúng đơn đó, đúng các dòng đã duyệt, một lần** (phiếu kèm `approvalId`; dùng xong yêu cầu thành "đã dùng"). Yêu cầu trả quá hạn thường không dùng được để vượt công tắc. Yêu cầu khác shop đã duyệt phủ cả phần quá hạn (nếu có).
3. **Khởi động máy bán**: `returnPolicy.crossShop` = `same_shop` khi shop của vé không nhận trả hàng shop khác; còn lại `same_tax_code`.
4. **Sổ không đổi** (T4): phiếu trả vẫn ghi ở shop nhận (giảm doanh thu, kho, tiền ở shop nhận — NT-BH-030 Q1).
5. **Báo cáo** (T4):
   - **BH14 Phiếu trả hàng máy POS**: cột **"Shop bán gốc"**; lọc **Shop bán gốc** và **"Chỉ phiếu trả khác shop"**; ô tổng **"Trả khác shop"**; thẻ **"Theo shop bán gốc"** gom phiếu trả theo shop bán gốc × shop nhận (số phiếu, tiền hoàn, thuế giảm) để chấm doanh số theo shop bán.
   - **BH13 Đơn bán máy POS**: cột **"Đã hoàn"** và **"Trả ở shop"** của từng đơn; ô tổng "Đã hoàn" ghi rõ tính theo shop bán gốc (gồm phiếu trả ở shop khác), thêm ô **"Trong đó trả ở shop khác"**.
6. **BH11** (phiếu trả lập tay của kế toán) **không** bị công tắc này chặn (H2: không dùng làm ngoại lệ — BH11 chỉ chọn được phiếu bán BH10 cùng cửa hàng làm phiếu gốc).

## 3. Các bước nghiệm thu (thử trên máy local)

1. CN01, CN02, CN03 cùng MST. Bán 1 đơn ở CN01 (máy bán).
2. BH17: công tắc Bật, danh sách trống → máy bán CN02 mở hộp Hoàn hàng đơn CN01: hoàn được.
3. BH17: đánh dấu CN03 (giữ Bật) → máy bán CN02 vẫn hoàn / đổi được; máy bán CN03 hiện "Đơn mua ở CN01 (…) — cửa hàng này không nhận trả / đổi hàng của cửa hàng khác, mời khách ra CN01 hoặc bấm "Gửi yêu cầu trả / đổi khác shop" …", không có nút Hoàn / Đổi, có nút **Gửi yêu cầu trả / đổi khác shop**.
4. BH17: Tắt công tắc → máy bán CN02 cũng bị chặn đúng câu trên (trả và đổi). Máy bán CN01 vẫn hoàn đơn của chính mình.
4a. Máy bán CN02 gửi yêu cầu trả / đổi khác shop → BH14 thẻ Yêu cầu cần duyệt: Loại "Trả / đổi khác shop", kế toán trưởng Duyệt → máy bán bấm Kiểm tra lại → "Đã duyệt trả / đổi khác shop", Xác nhận hoàn được; mở lại đơn → phải gửi yêu cầu mới.
5. BH11 vẫn lập / duyệt được phiếu trả.
6. BH14: có cột Shop bán gốc, lọc theo shop bán gốc, thẻ Theo shop bán gốc. BH13: cột Đã hoàn / Trả ở shop.

## 4. Đã chốt (29/11/2026, Võ Hoàng)

| # | Câu hỏi | Chốt |
|---|---|---|
| T1 | Công tắc đặt ở cấp nào? | (a) Một công tắc chung ở BH17, mặc định **Bật** (như hiện nay: cho trả khác shop cùng MST) + danh sách shop **không nhận** trả hàng shop khác (ví dụ khai CN03 → CN02 nhận được, CN03 bị chặn). Tắt công tắc = không shop nào nhận |
| T2 | Đổi hàng khác shop đi theo cùng công tắc? | (a) Một công tắc cho cả **trả** và **đổi** |
| T3 | Đã tắt mà khách vẫn mang ra shop khác? | ~~(a) Chặn hẳn; ngoại lệ BH11~~ → **đổi theo H2 (§6)**: chặn trả / đổi thẳng, câu nêu shop bán gốc kèm hướng dẫn; thu ngân gửi **yêu cầu trả / đổi khác shop**, kế toán trưởng duyệt thì trả / đổi được đơn đó, một lần. BH11 không bị công tắc chặn nhưng không dùng làm ngoại lệ |
| T4 | Báo cáo của đơn trả khác shop tính cho shop nào? | (a) Sổ giữ nguyên (giảm doanh thu ghi ở shop nhận, chốt 18/11). Báo cáo bán / trả thêm cột **"Shop bán gốc"** + cách xem / lọc theo shop bán gốc để chấm doanh số |

## 5. Số liệu mong đợi (test)

Cửa hàng CN01, CN02, CN03 cùng MST; CN04 khác MST. Đơn mẫu ở CN01: SUA400 2 × 324.000 + TA01 215.000 = 863.000.

| Ca | Mong đợi | Test |
|---|---|---|
| Mặc định (chưa khai): CN02 trả TA01 của đơn CN01 | Được, phiếu trả 215.000 ở CN02; bootstrap CN02 `crossShop = same_tax_code` | `apps/api/test/nt-bh-070-tra-khac-shop.test.ts` | (đề xuất — tệp ở nhánh code)
| Bật + danh sách [CN03]: CN02 trả / CN03 trả | CN02 được; CN03 bị chặn 409 `POS_RETURN_OTHER_SHOP` cause `CROSS_SHOP_OFF`, `orderBranch = CN01`, câu "Đơn mua ở CN01 — … mời khách ra CN01"; còn trả được ở CN03: `blockers = [OTHER_SHOP]` cùng câu; bootstrap CN03 `same_shop`, CN02 `same_tax_code`; không sinh chứng từ | như trên |
| Tắt: CN02 trả / đổi; CN01 trả đơn của chính mình | CN02 trả bị chặn `CROSS_SHOP_OFF` (`approvable`); đổi hàng (`POST /exchanges`) bị chặn, không ghi phiếu trả lẫn đơn mới; CN01 trả được | như trên |
| H2 — Tắt: CN02 gửi yêu cầu trả TA01 (đơn còn hạn) | 201 `kind = cross_shop`, `late = false`, tiền 215.000; kèm `approvalId` khi chờ duyệt → 409 `POS_RETURN_APPROVAL_STATE` "Yêu cầu trả / đổi khác shop … chưa được duyệt"; gửi lần hai → báo đã có yêu cầu; người gửi tự duyệt → 403 | như trên |
| H2 — KTT duyệt | Không kèm `approvalId` vẫn chặn; khác dòng → `POS_RETURN_APPROVAL_MISMATCH`; đúng dòng → 201 phiếu trả 215.000 ở CN02 (`approval.note`); dùng lại → `POS_RETURN_APPROVAL_STATE` (đã dùng) | như trên |
| H2 — đổi hàng | Yêu cầu `doi_tru` 1 hộp SUA400, duyệt → `POST /exchanges` kèm `approvalId` 201: trả 324.000, đơn mới 2 gói tã 430.000 | như trên |
| H2 — yêu cầu trả quá hạn thường | Duyệt khi công tắc bật; tắt công tắc rồi lập phiếu kèm yêu cầu đó → `POS_RETURN_APPROVAL_MISMATCH` (không vượt công tắc) | như trên |
| H2 / H3 hàm | `crossApproved` bỏ qua công tắc nhưng vẫn xét MST; câu kèm tên shop "Đơn mua ở CN01 (Cầu Giấy) — …" | `modules/pos/test/tra-khac-shop.test.ts` | (đề xuất — tệp ở nhánh code)
| Tắt mà shop nhận khác MST (CN04) | Báo `CROSS_SHOP_OFF` (công tắc xét trước MST) | `modules/pos/test/tra-khac-shop.test.ts` | (đề xuất — tệp ở nhánh code)
| Bật lại, danh sách trống | CN02 trả được như cũ | `apps/api/test/nt-bh-070-tra-khac-shop.test.ts` | (đề xuất — tệp ở nhánh code)
| BH11 khi công tắc tắt | Lập + duyệt phiếu trả theo phiếu bán gốc được | như trên |
| BH14 lọc `orderBranches=CN01&crossOnly=1` | Chỉ phiếu trả ở shop khác của đơn CN01; `meta.sums.crossShop` = tiền hoàn trả khác shop; `meta.byOrigin` có dòng CN01 → CN02 | như trên |
| BH13 đơn CN01 đã trả ở CN02 | Đơn có `returned = 215.000`, `returnedAt = ['CN02']`; `meta.sums.returnedOtherShop = 215.000` | như trên |
| Đọc khoá: giá trị lạ (chuỗi, số) | Công tắc → Bật; danh sách → bỏ phần tử không phải mã cửa hàng, bỏ trùng, xếp theo mã | `modules/pos/test/tra-khac-shop.test.ts` | (đề xuất — tệp ở nhánh code)

## 6. Đã chốt thêm (29/11/2026, Võ Hoàng)

| Mã | Chốt |
|---|---|
| H1 | Giữ: shop không nhận vẫn tra thấy đơn shop cùng MST để hiện câu nêu shop bán gốc / gửi yêu cầu |
| H2 | **Không** dùng ngoại lệ BH11. **T3 đổi**: shop bị chặn (tắt công tắc hoặc nằm trong danh sách) thì thu ngân bấm **"Gửi yêu cầu trả / đổi khác shop"** — dùng lại luồng duyệt trả quá hạn; kế toán trưởng duyệt xong shop đó trả / đổi được đơn đó (chỉ đơn đó, một lần). Câu báo khi bị chặn nêu shop bán gốc kèm hướng dẫn gửi yêu cầu |
| H3 | Giữ mã shop, thêm tên cửa hàng khi lấy được (danh mục chi nhánh) |
| H4 | Hiệu lực ngay như các cài đặt BH17 khác |

Bản chọn tạm trước khi chốt (để tra lại):

| Mã | Chọn tạm | Phương án khác | Lý do chọn |
|---|---|---|---|
| H1 | Shop không nhận trả hàng shop khác **vẫn tra thấy** đơn của shop cùng MST (theo mã phiếu / SĐT) để máy bán hiện câu "Đơn mua ở CN01 … mời khách ra CN01" | (b) tra theo mã / SĐT chỉ lấy đơn của chính shop (đề xuất 103 §3.3) — thu ngân chỉ thấy "không tìm thấy đơn" | T3 muốn câu báo nêu rõ shop bán gốc; không thấy đơn thì thu ngân không biết khách mua ở đâu |
| H2 | **BH11 không chọn được đơn máy POS làm phiếu gốc** (NT-BH-046: phiếu gốc là phiếu bán BH10 cùng cửa hàng). Ngoại lệ T3 "kế toán lập tay ở BH11" hiện chỉ làm được cho phiếu bán BH10 | (b) kế toán tạm bỏ shop khỏi danh sách / bật công tắc ở BH17 rồi máy bán trả, xong khai lại; (c) việc riêng: BH11 chọn đơn máy POS của shop cùng MST làm phiếu gốc; (d) T3(b) yêu cầu trả khác shop chờ duyệt | Ngoài phạm vi phiếu này (đụng module `phieu-ban` và luật NT-BH-046). Chờ Hoàng chọn (b) hay mở việc (c) |
| H3 | Câu báo dùng **mã** cửa hàng (CN01) như câu chốt | (b) thêm tên cửa hàng ("CN01 — Cầu Giấy") | Đúng câu Hoàng chốt; tên đã hiện ở máy bán (đơn gốc) |
| H4 | Đổi công tắc có hiệu lực ngay cho mọi lần tra / lập phiếu sau đó (không theo ngày hiệu lực); máy bán đang mở hộp hoàn thì khi bấm Hoàn bị máy chủ chặn với câu như trên | (b) theo ngày hiệu lực của cài đặt | Cài đặt BH17 khác cũng có hiệu lực ngay |

## 7. Kết quả chạy (29/11/2026, máy local)

| Lệnh / thử | Kết quả |
|---|---|
| `apps/api` `npx vitest run test/nt-bh-070-tra-khac-shop.test.ts` | 6/6 (thêm ca H2: gửi yêu cầu → chờ → duyệt → trả / đổi, một lần) |
| `apps/api` trả hàng / quản trị / báo cáo POS / BH11 cũ: `nt-bh-005`, `008`, `019`, `024`, `030`, `038`, `043`, `046`, `055` | 66/66 |
| `modules/pos` `npx vitest run` | 207/207 (thêm `tra-khac-shop.test.ts` 10 ca) |
| open-pos `react` `npx vitest run` | 1022/1023 — ca hỏng `CategorySalesPage` "chọn nhóm cha…" quá 5 giây khi chạy cả bộ (chạy riêng 3/3), không liên quan; thêm ca hộp hoàn khác shop gửi yêu cầu → duyệt → hoàn |
| `npx bizcity module check pos` | ĐẠT |
| `bash scripts/kiem-chuan.sh` | ĐẠT |
| `npm run typecheck` | 4 lỗi có sẵn trên `dev` (TraChinhSachPage, nt-bh-054, nt-bh-057, xuat-dieu-chinh), không lỗi mới |

Thử bằng giao diện (docker local, máy bán shop2 = CN02 / shop3 = CN03): báo cáo `docs123/docs/module-pos/104-KET-QUA-THU-070.md` — 9/9 nhóm đạt. (đề xuất — tệp ở nhánh code)

| Ca | Phần mềm |
|---|---|
| Mặc định, shop3 hoàn đơn CN02BT10079 | Hoàn được, phiếu CN03.B00001 50.000 |
| BH17 Bật + CN03 không nhận; shop3 mở đơn CN02 | Khung đỏ "Đơn mua ở CN02 — cửa hàng này không nhận trả / đổi hàng của cửa hàng khác, mời khách ra CN02", nút Đổi hàng / Xác nhận hoàn khoá |
| BH17 Bật + CN02 không nhận; shop3 mở đơn CN02 | Nhận được (danh sách tính theo shop nhận) |
| BH17 Tắt; shop3 / shop2 | shop3 bị chặn như trên; shop2 hoàn đơn của chính mình được; đổi hàng ở CN03 → 409 `CROSS_SHOP_OFF`; BH11 lập + duyệt phiếu trả được |
| H2: BH17 Bật + CN03 không nhận; shop3 mở đơn CN02BT10078 | Câu "Đơn mua ở CN02 (Shop 2 …) — … mời khách ra CN02 hoặc bấm "Gửi yêu cầu trả / đổi khác shop" …", chỉ có nút **Gửi yêu cầu trả / đổi khác shop**; gửi → "chờ kế toán trưởng duyệt"; BH14 thẻ Yêu cầu cần duyệt: Loại "Trả / đổi khác shop", tài khoản kế toán trưởng Duyệt; shop3 mở lại: "Đã duyệt trả / đổi khác shop", Xác nhận hoàn → phiếu CN03.B00002 100.000; mở lại lần nữa: đã hoàn hết, lại phải gửi yêu cầu |
| BH14 / BH13 | Cột Shop nhận trả / Shop bán gốc / Trả khác shop, lọc shop bán gốc, thẻ Theo shop bán gốc (CN02→CN03 Có 1 phiếu 50.000); BH13 Đã hoàn 50.000, Trả ở shop CN03, "Trong đó trả ở shop khác" 50.000 |
