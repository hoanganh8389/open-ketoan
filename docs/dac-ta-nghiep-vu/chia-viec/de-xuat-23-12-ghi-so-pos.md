# Đề xuất 23/12 · Ghi sổ chứng từ máy bán: tạm "Ngay khi bán" tới khi đủ điều kiện ghi sau chốt ngày
<!-- [2026-12-23 11:04 PM Võ Hoàng] NGHIEM-THU — đề xuất gửi Lane 1 / Thủy về ghi sổ POS sau chốt ngày, theo chốt 23/12 mục 6a-A (đóng góp) -->

**Gửi:** Lane 1 (hoanganh8389, chủ BL-30) · Nguyễn Văn Thủy (tác giả KHUNG-ERP 22/12) · **Từ:** Võ Hoàng · **Ngày:** 23/12/2026
**Trạng thái:** Đề xuất. Võ Hoàng đã chốt 23/12 mục 6a-A. Phiếu này **chỉ đổi cài đặt**, không sửa mã, không đổi BL-30 hay BH31.

## 1. Vấn đề người dùng thấy

Ở cửa hàng, chứng từ bán chỉ được ghi sổ khi có người bấm **Chốt ngày** ở BH31. Màn BH31 do quản lý cửa hàng hoặc quản lý khu vực duyệt, thường không bấm ngay trong ngày. Trong lúc chờ:

- báo cáo tồn ở các màn kho / kế toán **chưa trừ** hàng đã bán lẻ, nên lệch với tồn máy bán;
- doanh thu, tiền theo sổ chưa có;
- người dùng hiểu là "phải chốt ca ngày trên POS mới duyệt được chứng từ", thấy không hợp lý.

## 2. Hiện trạng (dẫn mã trên `main`)

| # | Điều | Dẫn |
|---|---|---|
| 1 | KHUNG-ERP 22/12 (Thủy): POS ghi sổ theo cài đặt `bizcity.pos.posting_mode`. **Mặc định `chot-ngay`**: chứng từ vào hàng chờ `mod_pos.cho_ghi_so` theo cửa hàng × ngày; chốt ngày mới nộp sổ | `modules/pos/api/ghi-so.ts:1-8`, `:17-30`; mặc định ở `modules/pos/settings.registry.json` (khoá `bizcity.pos.posting_mode`, `default: "chot-ngay"`) |
| 2 | Luật cố định: đơn ghi nợ, thu nợ luôn ghi ngay; ngày đã chốt thì chứng từ đến muộn ghi ngay; huỷ khi còn chờ không sinh bút toán | `ghi-so.ts:4-6`; `docs/nghiep-vu/68-pos-ghi-so-sau-chot-ngay.md` §2 |
| 3 | BH31 **chặn** chốt khi còn ca chưa đóng hoặc còn ngày trước chưa chốt; cảnh báo đơn mất mạng chờ duyệt, hoá đơn chưa phát hành, chứng từ lỗi | `ghi-so.ts:72-91` (`kiemChotNgay`) |
| 4 | Quyền `pos:close-day` mặc định owner / kế toán trưởng / kế toán; cửa hàng trưởng phải được cấp thêm ở HT12 | `modules/pos/bizcity.module.json` (khoá `pos:close-day`); doc 68 §4 |
| 5 | Tồn bán hàng của máy bán, chốt ca, kiểm tồn, BH28 **đã trừ** đơn đang chờ | doc 68 §2; `modules/pos/api/catalog.ts:96` (`stockOf`) |
| 6 | **Màn Kho và báo cáo kho kế toán đọc tồn từ sổ** → ngày chưa chốt thì chưa trừ phần bán lẻ | doc 68 §6 gạch 3 (ghi rõ là "chưa làm") |
| 7 | Tự chốt theo giờ, mở lại ngày qua phiếu điều chỉnh: chưa làm | doc 68 §6 |
| 8 | Cài đặt có sẵn ở BH17 › ② Ghi sổ chứng từ bán: "Máy bán POS ghi sổ" (Sau khi chốt ngày / Ngay khi bán) và "Cửa hàng vẫn ghi ngay" (tích từng cửa hàng) | `modules/pos/web/screens/CaiDatPage.tsx:285`; khoá `bizcity.pos.posting_now_shops` |

## 3. Đối chiếu Store Day (Lane 2 · `store-day-lane-2.md`)

| Yêu cầu Store Day | Hiện trạng `chot-ngay` | Khớp? |
|---|---|---|
| Chỉ chuyển chứng từ thuộc phiên bản ngày **đã kiểm**, người có quyền **duyệt, khoá, cho phép chuyển** (đầu tài liệu) | Bấm Chốt ngày là kiểm + nộp sổ trong một bước; không có phiên bản ngày, không tách "đóng" và "chuyển" | Một phần |
| Thẻ trạng thái **Nguồn · Kiểm · Đóng · Chuyển · Ghi**, nêu thiếu quầy nào, ai xử lý (§1) | BH31 có danh sách ngày, số chứng từ chờ / lỗi / huỷ, mục chặn / cảnh báo; chưa có độ đủ nguồn theo quầy × ca (BL-08) | Chưa |
| Mốc cắt ngày theo cửa hàng, ca qua nửa đêm (L1-C18) | Ngày theo `business_date` của đơn; chưa có mốc cắt theo cửa hàng | Chưa |
| Ghi lại không trùng, ghi một phần tra được (§4 điều 3, ca 09) | Nộp từng chứng từ có `SAVEPOINT`, lỗi giữ lại kèm người lập; docKey cố định | Một phần |
| "Không mặc định cho ghi ngay" khi thiếu thông tin — **với chứng từ thuộc chính sách Store Day**; chứng từ ngoài chính sách "giữ quy trình hiện hành" (§4) | Store Day (BL-30) **chưa nối luồng thật** (lane-1, dòng BL-30 🟡 23/12: "mô hình thuần + hợp đồng nháp store-day@0-nhap… chưa nối luồng thật") → POS chưa thuộc chính sách Store Day | — |
| Báo cáo không báo "đã ghi sổ" khi chưa có bút toán (§1) | Báo cáo kho đọc sổ, nên **không thấy** phần đang chờ — người dùng đọc là "tồn sai" | Lệch cách hiển thị |

**Kết luận:** `chot-ngay` đang là một bản Store Day rút gọn bật sẵn trước khi BL-30 và các điều kiện máy chủ (§4 "Điều kiện phía máy chủ trước khi bật thật") đủ bằng chứng. Store Day tắt mặc định tới khi đủ bằng chứng; chế độ này nên theo cùng nguyên tắc.

## 4. Đề xuất

### 4.1 Làm ngay (chỉ đổi cài đặt, không sửa mã)

- Ở BH17 › ② Ghi sổ chứng từ bán: **Máy bán POS ghi sổ = "Ngay khi bán"** cho đơn vị đang chạy thật (TGS, Ớt Chuông).
- Không đổi mặc định trong `settings.registry.json` ở phiếu này (đổi mặc định là đổi mã, để Lane 1 quyết cùng BL-30).
- BH31 vẫn dùng được để xem / kiểm cuối ngày; ngày không có chứng từ chờ thì không phải chốt.
- Trước khi đổi: kiểm hàng chờ `mod_pos.cho_ghi_so` còn chứng từ `cho` / `loi` không. Còn thì **chốt hết các ngày đó ở BH31 trước**, rồi mới đổi cài đặt (chứng từ đã vào hàng chờ không tự ghi khi đổi chế độ).

Ví dụ (giả): cửa hàng CH01 còn 3 ngày chờ (20/12: 412 chứng từ, 21/12: 398, 22/12: 405). Kế toán chốt lần lượt 20 → 21 → 22 ở BH31, xử lý chứng từ lỗi, rồi đổi cài đặt. Từ 23/12 đơn bán ghi sổ ngay; ACC83 Tổng hợp tồn kho trừ ngay.

### 4.2 Điều kiện bật lại "Sau khi chốt ngày"

Đề nghị Lane 1 / Thủy xác nhận, bật lại khi **đủ cả**:

1. **Báo cáo kho tính cả chứng từ chờ** (doc 68 §6): ACC82, ACC83, MH25 có cột hoặc dòng "Bán lẻ chờ chốt" lấy từ `mod_pos.cho_ghi_so`, để tồn kế toán đọc được khớp tồn máy bán khi chưa chốt — hoặc ghi rõ trên báo cáo "chưa gồm N chứng từ bán chờ chốt ngày".
2. **Tự chốt theo giờ** (doc 68 §6): hết ngày (vd 23:30 theo mốc cắt cửa hàng) không có mục chặn thì máy chủ tự chốt; có mục chặn thì đẩy việc cho người phụ trách trên Bàn làm việc.
3. **Thẻ trạng thái Nguồn / Kiểm / Đóng / Chuyển / Ghi** trên BH31 theo `store-day-lane-2.md` §1 (Lane 2 làm thành phần, Lane 1 cấp dữ liệu), không một dấu xanh chung.
4. Phân quyền rõ: ai đóng ngày (cửa hàng trưởng / quản lý khu vực), ai cho chuyển sổ (kế toán) — tách khỏi một quyền `pos:close-day` như hiện nay.
5. Ca nghiệm thu `store-day-lane-2.md` §5 (01, 02, 06, 08, 09, 12) có bằng chứng trên bản thật.

### 4.3 Không làm trong đề xuất này

- Không đổi BL-30, BH31, `ghi-so.ts`, quyền `pos:close-day`.
- Không đổi luật "đơn ghi nợ / thu nợ ghi ngay".
- Không tự chuyển việc của Lane 1 sang lane khác (theo `store-day-lane-2.md` §2).

## 5. Kiểm sau khi đổi cài đặt

| # | Kiểm | Mong đợi |
|---|---|---|
| K1 | Bán 1 đơn ở CH01 sau khi đổi | Phiếu bán có trên sổ ngay (ACC14 theo cài đặt "Lên sổ" hiện hành); ACC83 trừ tồn ngay |
| K2 | `mod_pos.cho_ghi_so` của CH01 | Không thêm dòng mới |
| K3 | BH31 | Các ngày cũ đã chốt; ngày mới không có chứng từ chờ |
| K4 | Tồn máy bán so với ACC83 cùng mặt hàng, cùng giờ | Bằng nhau (trừ chứng từ lỗi ghi sổ, nếu có, phải hiện ở BH31) |

## 6. Câu cần Lane 1 / Thủy trả lời

1. Đồng ý tạm đặt "Ngay khi bán" cho đơn vị chạy thật tới khi đủ §4.2 không?
2. Có muốn đổi luôn **mặc định** trong `settings.registry.json` thành `ngay` (đơn vị mới không vướng) không? Nếu có, Lane 1 làm PR riêng.
3. Điều kiện §4.2 nào nằm trong BL-30, điều nào cần mở việc mới (báo cáo kho tính chứng từ chờ, tự chốt theo giờ)?
