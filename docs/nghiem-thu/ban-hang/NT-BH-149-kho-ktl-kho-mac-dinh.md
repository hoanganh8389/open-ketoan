# NT-BH-149 · Kho KTL của cửa hàng cho máy bán local + chi nhánh nhiều kho phải có kho mặc định
<!-- [2026-12-26 08:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-149: chi nhánh mới nhiều kho (kho bán mặc định, KKM, KTL, kho phụ); máy bán local (website ghi đơn) cần biết trước kho KTL; Võ Hoàng chốt 26/12 (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng: module `pos` (action đọc `pos.gift-warehouse.get`); Danh mục kho DM12 (lõi `apps/api/src/modules/warehouses`) |
| Bộ phận yêu cầu | Bán hàng: Võ Hoàng, 26/12/2026 |
| Ngày tạo | 26/12/2026 |
| Trạng thái | **Chờ nghiệm thu**. Đã chốt 26/12/2026 (Võ Hoàng); code và test thử trên máy local |
| Liên quan | [NT-BH-024](NT-BH-024-tra-hang-dot-2.md) (kho KTL nhận hàng trả lỗi, khoá `bizcity.pos.return_bad_warehouses`), [NT-BH-028](NT-BH-028-qua-theo-kho-khuyen-mai.md) (kho quà KKM, action `pos.gift-warehouse.get`), NT-BH-023 Q11 (kho bán = kho mặc định) |
| Trụ cột / tiêu chí | không. Không thêm quyền (giữ `catalog:read` cho action đọc, `catalog:write` cho ghi kho), không migration, không ghi sổ |

## 1. Hiện trạng (rà 26/12)

- Cửa hàng hiện có **một kho**. Chi nhánh mới sẽ có **nhiều kho**: kho bán (kho mặc định), kho quà KKM, kho hàng lỗi KTL, có thể thêm kho phụ.
- Máy bán **local** (website ghi đơn, kế toán nhận qua hàng chờ gửi) phải biết trước kho KTL của chi nhánh để khi kế toán không trả lời được vẫn ghi đúng kho cho hàng trả lỗi. Hiện kho KTL chỉ đọc được ở đường trả hàng của kế toán (`return-service.ts` `badWarehouseOf`), cầu nối không kéo về được.
- Kho bán của máy bán = kho mặc định đang dùng; chi nhánh không có kho mặc định mà chỉ có **một** kho đang dùng thì lấy kho đó. Chi nhánh **từ 2 kho đang dùng trở lên mà không có kho mặc định** → kho bán rỗng → tồn bán **không lọc theo kho** (cộng cả kho quà, kho lỗi). Danh mục kho hiện cho lưu trạng thái này.

## 2. Cách làm (đã chốt 26/12)

**Câu 1 — kho KTL trả qua `/m/pos/gift-warehouse`** (không thêm khoá vào danh sách cài đặt an toàn của máy bán):
- Phản hồi thêm trường (trường cũ giữ nguyên, cầu nối cũ không vỡ):
  - `badWarehouse`: mã kho KTL của cửa hàng, hoặc `null`;
  - `badWarehouseIssue`: lý do khi `null` (chưa khai / không thuộc cửa hàng / đã ngừng dùng / là kho bán mặc định); `null` khi dùng được;
  - `saleWarehouseIssue`: cảnh báo khi chi nhánh có từ 2 kho đang dùng mà chưa có kho mặc định; `null` khi ổn.
- Kho KTL lấy từ khoá `bizcity.pos.return_bad_warehouses` (dạng `<mã cửa hàng>=<mã kho>`, mỗi cửa hàng một dòng) và **qua đúng các bước kiểm của trả hàng** (dùng chung hàm `badWarehouseOf`): thuộc cửa hàng, đang dùng, không phải kho bán mặc định. Không dùng được → `null` + lý do, **không báo lỗi**.
- Quyền như cũ: `catalog:read`.

**Câu 2 — chi nhánh có từ 2 kho đang dùng phải có kho mặc định:**
- Luật: sau khi ghi, chi nhánh nào có **≥ 2 kho đang dùng** thì phải có **ít nhất một kho mặc định đang dùng**. Kho quà KKM, kho KTL cũng tính là kho đang dùng.
- Kiểm ở mọi chỗ làm đổi số kho đang dùng / cờ mặc định của chi nhánh: **Thêm kho**, **Sửa kho** (bỏ tích Mặc định, bỏ tích Theo dõi, đổi chi nhánh — kiểm cả chi nhánh cũ và chi nhánh mới), **Xoá kho**, **Tạo nhanh bộ kho**.
- Sửa kho chỉ đổi tên / địa chỉ / ghi chú… (không đụng Mặc định, Theo dõi, chi nhánh) thì **không kiểm**, để dữ liệu cũ đang sai vẫn sửa được chỗ khác.
- <!-- [2026-12-26 10:15 AM Võ Hoàng] NGHIEM-THU — NT-BH-149: Võ Hoàng duyệt 26/12 tự tích Mặc định cho kho bán khi Tạo nhanh (đóng góp) --> **Tạo nhanh bộ kho** (Võ Hoàng duyệt 26/12): chi nhánh chưa có kho mặc định mà lần tạo này có tạo kho bán (loại ưu tiên của nghiệp vụ Bán hàng, mặc định KHH) → kho bán vừa tạo được tích **Mặc định** (kho bán = kho mặc định). Không tạo kho bán mà chi nhánh sẽ có ≥ 2 kho đang dùng không có kho mặc định → chặn, báo tích Mặc định cho kho bán trước. Không sửa kho đã có.
- Câu báo: `Chi nhánh <mã> sẽ có <n> kho đang dùng (<danh sách>) nhưng không có kho mặc định — tích "Mặc định" cho kho bán của chi nhánh (kho máy bán trừ tồn) rồi lưu lại`.
- Dữ liệu cũ đang sai **không tự sửa**, không làm hỏng màn đọc: máy bán / cầu nối thấy cảnh báo ở `saleWarehouseIssue`; kế toán sửa ở DM12.

## 3. Kiểm thử nghiệm thu

Chi nhánh `14900`. Khoá `bizcity.pos.return_bad_warehouses` = `["14900=149-KTL"]`.

| # | Tình huống | Kết quả mong đợi |
|---|---|---|
| 1 | Kho 149-BAN (mặc định), 149-KTL (loại KTL, đang dùng); gọi `GET /m/pos/gift-warehouse?branch=14900` | `saleWarehouse` = `149-BAN`, `badWarehouse` = `149-KTL`, `badWarehouseIssue` = `null`, `saleWarehouseIssue` = `null`; trường cũ (`branch`, `giftWarehouse`, `issue`) như trước |
| 2 | Khoá chưa khai cho 14900 | `badWarehouse` = `null`, `badWarehouseIssue` nêu chưa khai kho KTL |
| 3 | Khoá trỏ kho của chi nhánh khác | `null` + "không thuộc cửa hàng" |
| 4 | Kho KTL đã ngừng dùng | `null` + "đã ngừng dùng" |
| 5 | Khoá trỏ kho bán mặc định | `null` + "là kho bán mặc định" |
| 6 | Người không có `catalog:read` | 403 như cũ |
| 7 | Chi nhánh có 1 kho không tích Mặc định; thêm kho thứ 2 không tích Mặc định | Chặn 400, câu báo nêu chi nhánh, 2 kho, bảo tích "Mặc định"; không ghi kho mới |
| 8 | Như #7 nhưng kho thứ 2 tích Mặc định | Ghi được |
| 9 | Chi nhánh 3 kho đang dùng, 1 mặc định: bỏ tích Mặc định / bỏ tích Theo dõi kho mặc định | Chặn 400; dữ liệu giữ nguyên |
| 10 | Chuyển kho mặc định (chưa có dòng nhập xuất) sang chi nhánh khác, chi nhánh cũ còn 2 kho đang dùng | Chặn 400 (kiểm chi nhánh cũ) |
| 11 | Xoá kho mặc định khi chi nhánh còn 2 kho đang dùng | Chặn 400 |
| 12 | Ngừng dùng kho không mặc định → chi nhánh còn 1 kho | Ghi được (1 kho thì không bắt buộc mặc định) |
| 13 | Dữ liệu cũ sai (2 kho đang dùng, không mặc định, ghi thẳng): sửa tên một kho | Ghi được; `gift-warehouse` trả `saleWarehouseIssue` cảnh báo |
| 14 | Tạo nhanh bộ kho KHH + KKM + KTL cho chi nhánh chưa có kho | Tạo 3 kho, kho KHH vừa tạo là **Mặc định** |
| 15 | Tạo nhanh KKM + KTL cho chi nhánh đang có 1 kho KHH không tích Mặc định | Chặn 400, bảo tích Mặc định cho kho bán trước; không tạo kho nào |

## 4. Kết quả chạy

| | |
|---|---|
| Ngày chạy | 26/12/2026, thử trên máy local (CSDL test riêng) |
| Bản code (commit) | nhánh `feat/nt-bh-149-kho-ktl-mac-dinh` |
| Test tự động | `apps/api/test/nt-bh-149-kho-ktl-mac-dinh.test.ts`, `modules/pos/test/nt-bh-149-kho-chi-nhanh.test.ts` |

| # | Mong đợi | Phần mềm | Chênh |
|---|---|---|---|
| 1 | badWarehouse 149-KTL, hai cảnh báo null, trường cũ như trước | đúng (so khớp nguyên phản hồi) | 0 |
| 2–5 | null + lý do, không lỗi | đúng 4 lý do | 0 |
| 6 | quyền catalog:read; khoá cầu nối documents:write đọc được | đúng; không khoá → 401 | 0 |
| 7–12 | chặn 400 kèm câu báo; 1 kho / kho ngừng dùng thì được | đúng | 0 |
| 13 | sửa tên được; saleWarehouseIssue cảnh báo; tích Mặc định thì hết | đúng | 0 |
| 14–15 | tạo nhanh: KHH mới là mặc định / chặn không tạo kho nào | đúng | 0 |

- `apps/api/test/nt-bh-149-kho-ktl-mac-dinh.test.ts`: 8/8 đạt; tắt lệnh chặn thì 3 ca đỏ (thử đột biến). `modules/pos/test/nt-bh-149-kho-chi-nhanh.test.ts`: 4/4 đạt; cả bộ test module pos 63 tệp / 522 ca đạt.
- 114 tệp test API có tạo kho / máy bán chạy lại: 108 đạt; đỏ có sẵn trên dev (chạy lại trên bản dev chưa sửa cũng đỏ): NT-BH-004 (2 ca), NT-BH-019 (1), NT-BH-079 (1), posting-modes (1). `nt-bh-095-xdc-kho-goi-y.test.ts`: chi nhánh CN03 hai kho không mặc định đổi sang dựng thẳng dữ liệu cũ (DM12 không còn cho lưu) → 4/4 đạt.
- `nt-bh-093-ton-kho-chua-phan-kho.test.ts` (Nguyễn Văn Thủy nhường tạm 26/12): chỉ đổi phần dựng CN03 hai kho không mặc định sang lệnh SQL, ca kiểm giữ nguyên → 8/8 đạt.
- Dữ liệu mẫu `db/seeds/kho.jsonl` (32 chi nhánh, 44 kho): không chi nhánh nào vi phạm.
- Chưa chặn ở: xoá phân kho tại Cơ cấu tổ chức DM16 (`co-cau.ts`, dòng giữ chỗ BL-15 đang giữ) và nạp dữ liệu mặc định của Kernel (`default-data.service.ts`, chỉ Nhóm Lõi).

## 5. Biên bản nghiệm thu

| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|

## 6. Lịch sử thay đổi

| Ngày | Thay đổi |
|---|---|
| 26/12/2026 | Tạo phiếu, Võ Hoàng chốt nghiệp vụ |
| 26/12/2026 | Võ Hoàng duyệt tự tích Mặc định khi Tạo nhanh bộ kho; test NT-BH-093 sửa phần dựng dữ liệu |
