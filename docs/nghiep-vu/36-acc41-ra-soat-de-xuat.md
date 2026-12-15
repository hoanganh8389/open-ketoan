# 36. ACC41 — rà soát cấu trúc và đề xuất giao diện Quy tắc hạch toán
<!-- [2026-12-04 Nguyễn Văn Thủy] HD — rà soát ACC41 trước khi làm lại giao diện; chưa đổi logic ghi sổ (đóng góp) -->

Phạm vi: rà soát ACC41 và quan hệ với DM10, DM20, ACC1. **Chưa đổi** logic ghi sổ, chính sách kế toán, dữ liệu.

## 1. Hiện trạng

### 1.1. Khung hạch toán

- **12 nghiệp vụ cố định trong mã nguồn** (`packages/kernel/src/modules/posting-config/scheme.ts`, `SCHEME`): khung Nợ / Có bất biến, người dùng **không thêm được nghiệp vụ**, chỉ đổi tài khoản.
- Mỗi dòng sổ lấy tài khoản từ **đúng một nguồn** (cột "Lấy theo" ở chế độ Chi tiết):

| Nguồn | Bảng | Nơi khai |
|---|---|---|
| Tài khoản chỉ định | `posting_defaults` (22 khoá) | ACC41 |
| Theo hình thức thanh toán | `payment_methods.account_code` | Hình thức thanh toán |
| Theo loại kho | `warehouse_types.account_prefix` (trống → khoá `inventory`) | DM18 Loại kho |
| Theo loại thuế | `tax_codes.account_code` (trống → khoá `tax_input` / `tax_output`) | Loại thuế |
| Theo mục đích | `stock_purposes` | ACC41 |
| Theo lý do | `posting_reasons` (trên ACC41 chỉ 2 lý do chênh lệch két) | ACC41 |

- **CCDC, TSCĐ, chi phí chờ phân bổ**: tài khoản trên loại tài sản (`asset_categories`, ACC37) và từng thẻ (`assets`) — **ngoài ACC41**. Sự kiện tài sản đã tách sẵn: `transfer` (đổi người / nơi quản lý) khác `increase` / `decrease` / `revaluation` (đổi giá trị).
- **Nhóm hạch toán mặt hàng**: đã bỏ khỏi mặt hàng ngày 04/12/2026 (commit A1); ghi sổ không dùng từ 15/11.

### 1.2. Nghiệp vụ → chứng từ dùng

| Nhóm | Nghiệp vụ (mã) | Chứng từ (docType) |
|---|---|---|
| Mua hàng | Mua hàng (`purchase`), Trả hàng NCC (`purchase_return`) | phiếu nhập mua, trả hàng, nhận quà, thưởng / CK sau mua (MH11) |
| Bán hàng | Bán hàng (`sale`), Bán nội bộ (`sale_internal`), Hàng bán trả lại (`sale_return`) | phiếu bán POS / BH10, BH11 |
| Kho | Chuyển kho (`transfer`), Xuất kho không bán (`stock_out`), Nhập kho khác (`stock_in`) | KHO01, phiếu điều chỉnh kho (BH06, xuất / nhận quà) |
| Tiền và công nợ | Thu tiền khách, Trả tiền NCC, Chuyển tiền, Chênh lệch két máy bán | ACC51 / ACC52, sổ ca POS |

### 1.3. Phiên bản chính sách (`posting_policy_versions`, ADR-0009)

- Bản chụp gồm: lý do, nhóm hạch toán, tài khoản ngầm định, hình thức thanh toán, loại thuế, tài khoản ngân hàng.
- **Thiếu `stock_purposes` và `warehouse_types`** → đổi tài khoản của mục đích / loại kho rồi định khoản lại chứng từ cũ thì chứng từ cũ lấy tài khoản mới. Có từ 0140, không do đợt này. Sửa là đổi logic chính sách → **chờ duyệt**.

### 1.4. Không khớp / nhiều quy tắc

- Không có trường hợp nhiều quy tắc cùng khớp: mỗi dòng sổ đúng một nguồn.
- Thiếu tài khoản, mục đích không có / sai chiều → `AccountResolver` ghi vào `missing` → chứng từ không ghi sổ, báo lỗi định khoản (cơ chế hiện hữu). Không tự chọn tài khoản.

### 1.5. Mục đích mua hàng (migration 0201, **chưa lên dev**)

- 8 mục đích `MUA-*` có tài khoản, cờ nhập kho, hạch toán tiếp, ràng buộc; **chưa có chứng từ nào dùng** → còn sửa thiết kế được mà không ảnh hưởng dữ liệu.
- Nhược điểm đúng như góp ý: tên trộn **mục đích sử dụng** (CCDC) với **cách tiếp nhận** (nhập kho / xuất dùng ngay) → mỗi tình huống mới thêm một mục đích.

## 2. Đối chiếu đề xuất với hệ thống

| Đề xuất | Hiện trạng | Kết luận |
|---|---|---|
| Đổi tên hiển thị "Quy tắc hạch toán", giữ ACC41, route | Mã nguồn đã gọi Quy tắc hạch toán | Làm |
| Trái: nhóm nghiệp vụ; phải: bảng | Chế độ Chi tiết đã có danh sách nghiệp vụ bên trái | Làm: gom 12 nghiệp vụ vào 4 nhóm thật (mục 1.2) |
| Nhóm CCDC, TSCĐ, Chi phí và phân bổ | Tài khoản ở ACC37, không ở ACC41 | Hiện **liên kết** sang ACC37, không tạo quy tắc giả |
| Nhóm Nghiệp vụ khác | Không có | Không hiện |
| Nút "Thêm quy tắc", ô Mã / Nhóm nghiệp vụ | Khung cố định; thêm được = rule engine mới | **Không làm** (trái mục "không tạo rule engine song song") |
| Phương thức xác định tài khoản | Có sẵn (nguồn ở 1.1), thuộc khung, không chọn | Hiện thành cột; **không cho đổi** |
| — Theo nhóm hạch toán mặt hàng | Đã bỏ 04/12 | **Không đưa lại** |
| — Theo khoản mục chi phí, Theo chứng từ gốc | Chưa có cơ chế | Chưa làm (đổi logic ghi sổ) |
| — Không phát sinh bút toán | Chỉ loại kho giữ hộ (`owned = false`) | Hiện đúng chỗ đó |
| Trạng thái áp dụng | Khoá tài khoản không có bật / tắt | Hiện **Đủ / Thiếu tài khoản** |
| Modal 600–700px, cao theo nội dung | `Modal` dùng chung rộng 1240px, cao tối thiểu 460px | Thêm cỡ **nhỏ** cho `Modal` (chỉ giao diện) |
| Nghiệp vụ tiếp theo chỉ gợi ý, không tự ghi sổ | `follow_up` mới khai, chưa dùng | Đồng ý — bước B: tạo **bản nháp / việc cần làm**, không ghi sổ |
| Một item_id nhiều mục đích | Mục đích chọn theo **dòng chứng từ** (bước B); loại hàng chỉ gợi ý | Đã đúng hướng |

## 3. Đề xuất giao diện ACC41

```
Quy tắc hạch toán  ACC41                                  [Chi tiết] [Xuất] [Nhập Excel] [Hướng dẫn]
┌───────────────────┬────────────────────────────────────────────────────────────────────────────┐
│ NHÓM NGHIỆP VỤ    │ Mua hàng                                               [Tìm…]              │
│ ▸ Mua hàng     2  │ Nghiệp vụ            Xác định tài khoản         Hạch toán tiếp  Trạng thái │
│   Bán hàng     3  │ Mua hàng             Chỉ định · Loại kho · Thuế  —              Đủ         │
│   Kho          3  │ Trả hàng NCC         Chỉ định · Loại kho · Thuế  —              Đủ         │
│   Tiền, công nợ 4 │ ── Mục đích mua hàng ──────────────────────────────────────────────────── │
│ ───────────────── │ Hàng hóa             Loại kho                    Nhập kho       Đang dùng  │
│ Mục đích          │ Công cụ dụng cụ      1531 / 242                  Ghi tăng CCDC  Đang dùng  │
│ Lý do             │ …                                                                         │
│ ───────────────── │                                                                            │
│ CCDC, TSCĐ → ACC37│                                                                            │
└───────────────────┴────────────────────────────────────────────────────────────────────────────┘
```

- Bảng mặc định 4 cột: **Nghiệp vụ · Xác định tài khoản · Hạch toán tiếp · Trạng thái**. Tài khoản Nợ / Có chi tiết: bật **Chi tiết** hoặc mở dòng.
- Bấm đúp một nghiệp vụ → modal nhỏ: các dòng Nợ / Có, mỗi dòng nguồn + tài khoản; đổi được tài khoản ở dòng "Chỉ định"; dòng nguồn khác có liên kết sang danh mục của nó.
- Mục đích (mua hàng, xuất / nhập kho khác) nằm trong nhóm tương ứng, không tách thẻ riêng.
- Giữ tìm kiếm, Xuất / Nhập Excel hiện có.

## 4. Mục đích mua hàng — đề xuất tách khái niệm

| Khái niệm | Ở đâu | Ví dụ |
|---|---|---|
| Mục đích sử dụng | Danh mục ngắn (ACC41) | Để bán · Nguyên vật liệu · Công cụ dụng cụ · Tài sản cố định · Chi phí trả trước · Chi phí bán hàng · Chi phí QLDN |
| Hình thức tiếp nhận | Suy theo mục đích, chọn trên dòng khi có hai cách | CCDC: Nhập kho (1531) hoặc Đưa vào sử dụng (242) |
| Hạch toán tiếp | Suy ra, gợi ý, không tự ghi sổ | Ghi tăng CCDC, Ghi tăng TSCĐ |
| Tài khoản | Kết quả, theo mục đích + hình thức | — |

Gộp "CCDC nhập kho" và "CCDC xuất dùng" thành **một** mục đích "Công cụ dụng cụ" có hai hình thức tiếp nhận → danh mục còn 7 dòng, không phình theo tình huống. Áp dụng tương tự nếu sau này có mục đích khác có hai cách tiếp nhận.

## 5. Cần xác nhận

1. Không đưa lại "Theo nhóm hạch toán mặt hàng" (đã bỏ 04/12) — **giữ quyết định bỏ**?
2. Không có nút "Thêm quy tắc / nghiệp vụ" (khung cố định) — chỉ đổi tài khoản, thêm mục đích, lý do?
3. Mục đích mua hàng theo mục 4 (gộp CCDC, thêm hình thức tiếp nhận) — sửa lại 0201 trước khi lên dev?
4. Đưa `stock_purposes`, `warehouse_types` vào bản chụp chính sách (mục 1.3) — đổi logic chính sách, cần duyệt riêng.

## 6. Thứ tự làm sau khi duyệt

1. Giao diện ACC41 theo mục 3 + `Modal` cỡ nhỏ (chỉ giao diện).
2. Mục đích theo mục 4 (sửa 0201 khi còn ở nhánh).
3. Phiên bản chính sách (mục 1.3) — nhánh riêng.
4. Bước B: chứng từ mua chọn **mục đích trên phiếu** (04/12/2026: mọi dòng theo phiếu, không chọn theo dòng).
