# 35 — Xử lý hoá đơn đầu vào (MH22) làm lại: dễ dùng, một nút ra chứng từ

<!-- [2026-12-03 06:30 PM Nguyễn Văn Thủy] MH22 — kế hoạch làm lại màn Xử lý hoá đơn đầu vào theo video yêu cầu (đóng góp) -->

Nguồn yêu cầu: video quay màn mẫu (~20 phút, 02/12/2026) — kéo hoá đơn từ cơ quan thuế → danh sách xử lý hoá đơn →
mở xem bản thể hiện + kết quả kiểm tra → **một nút** lập chứng từ (mua hàng / mua dịch vụ / chi tiền) → hoá đơn đánh dấu
"Đã lập", có link sang chứng từ. Nhận xét người dùng: màn MH22 hiện tại "nhìn rất kinh khủng" — nhiều nút ngang hàng, hai hàng
chip đếm, 25 cột, không có cột "đã lập chứng từ", không lập được chứng từ dịch vụ.

Nguyên tắc: bắt chước bố cục và cách dùng, KHÔNG ghi tên phần mềm mẫu trên giao diện; giữ đặc thù đã có (nhận diện mã hàng NCC,
đối soát phiếu nhập, cầu nối hoá đơn, hoá đơn liên quan, MST nhận hoá đơn). Không menu ⋯ — nút có chữ. Giá chưa thuế là chuẩn.

## Hiện trạng (đã có, giữ)

| Có sẵn | Ở đâu |
|---|---|
| Danh sách hoá đơn NCC + tình trạng đối soát phiếu nhập | `apps/api/src/phan-he/mua-hang/hoa-don.ts` `listInvoices` |
| Nhập XML / Excel / quét AI / gõ tay; cầu nối gửi hoá đơn từ cổng thuế | `hoa-don-xml.ts`, `cau-noi.ts`, web `hoa-don/*` |
| Nhận diện mã hàng NCC → mã bên mình, học cách ghi | `matchLines`, `BangDongHoaDon` |
| Trạng thái trên cổng thuế (gốc / thay thế / điều chỉnh / bị thay thế / bị huỷ), chuỗi liên quan | `data.gdt`, `lien-quan-hoa-don.ts` |
| Lập phiếu nhập từ hoá đơn | MH11 `?tu-hoa-don=<id>` |
| Chứng từ nghiệp vụ khác / phiếu chi / UNC nhận `initial` điền sẵn, dòng có ô số / ký hiệu / ngày hoá đơn + thuế | `ManualVoucherForm`, `CashVoucherForm` |
| Chi phí trả trước (242) + phân bổ | Tài sản › ACC23 `/tai-san/chi-phi-tra-truoc` |

## Đích đến (theo video)

### A. Danh sách "Xử lý hoá đơn đầu vào"
1. **Thanh trên gọn một hàng**: kỳ (Tháng này / Tháng trước / Quý này / Đầu năm tới nay / Tuỳ chọn), ô tìm (số HĐ, NCC, MST),
   NCC; bên phải: **Lấy hoá đơn ▾** (Nhập XML, Nhập Excel, Quét ảnh / PDF, Thêm tay), **Tuỳ chọn lập chứng từ**,
   Bảng nhận diện mã, MST nhận hoá đơn, Xuất Excel.
2. **Thẻ kết nối cơ quan thuế** (thay dòng chữ đỏ): trạng thái cầu nối + lần chạy / lần tới + số hoá đơn đã về; bấm mở
   **Lịch sử nhận hoá đơn theo ngày** (mục C).
3. **Một hàng thẻ trạng thái** (thay hai hàng chip): Tất cả · Chưa lập chứng từ · Đã lập · Cần xử lý (chưa nhận diện mã /
   lệch phiếu nhập) · Không hợp lệ · Bị thay thế / huỷ — mỗi thẻ có số đếm.
4. **Cột mặc định** (cột khác vẫn bật được ở "Cột"): Kiểm tra (Hợp lệ / Không hợp lệ / Cần xem) · Mẫu số – Ký hiệu · Ngày HĐ ·
   Số HĐ (link) · Nhà cung cấp · MST · Tiền hàng · Thuế GTGT · Tổng thanh toán · Phân loại (Mua hàng / Mua dịch vụ) ·
   Trạng thái HĐ (Mới / Thay thế / Điều chỉnh / Bị thay thế / Bị điều chỉnh / Bị huỷ) · Lập chứng từ (Đã lập / Chưa lập) ·
   Chứng từ hạch toán (link) · **Chức năng**: nút `Lập chứng từ ▾` (chưa lập) hoặc `Xem` (đã lập). Dòng tổng.
5. **Khung chi tiết dưới lưới**: dòng hàng của hoá đơn đang chọn (Mã hàng, Tên hàng, ĐVT, SL, Đơn giá, Thành tiền, CK, %
   thuế) — không cần mở hộp.

### B. Hộp "Chi tiết hoá đơn đầu vào"
- **Trái**: bản thể hiện (PDF / bản xem cổng thuế; chưa có → Tải lên + link / mã tra cứu).
- **Phải**: **Kết quả kiểm tra** theo thẻ, mỗi thẻ ✓ / ⚠ / ✗ (chỉ ghi điều phần mềm thật sự kiểm được — chưa kiểm được thì
  ghi "chưa kiểm", không giả):
  - Người mua: MST thuộc danh sách MST nhận hoá đơn; tên người mua có trên hoá đơn.
  - Người bán: MST, tên khớp NCC trong danh mục.
  - Thông tin chung: mẫu số, ký hiệu, số, ngày, mã cơ quan thuế (HĐ có mã), tiền tệ.
  - Hàng hoá: đủ tên / ĐVT / SL / đơn giá / thành tiền; thuế suất hợp lệ (0/5/8/10/KCT/KKKNT).
  - Tính toán: cộng dòng = tổng tiền hàng; thuế từng dòng; tổng thanh toán = tiền hàng + thuế − CK.
  - Cơ quan thuế: trạng thái trên cổng thuế, tình trạng xử lý; HĐ thay thế / bị thay thế (thẻ hoá đơn gốc ↔ thay thế).
  - Nhận diện mã hàng bên mình (đặc thù): n / m dòng đã nhận diện; đối soát phiếu nhập.
- Thẻ dưới: Hàng hoá (bảng nhận diện như cũ) · Đối soát phiếu nhập · Tệp đính kèm.
- **Chân hộp**: ‹ › (hoá đơn trước / sau theo danh sách đang lọc), Đóng, Tải xuống, `Lập chứng từ ▾`.

### C. Lịch sử nhận hoá đơn theo ngày
Bảng theo ngày hoá đơn: Số HĐ đã về phần mềm · Hợp lệ · Không hợp lệ · Đã lập chứng từ · Chưa lập · Bị thay thế / huỷ · Trùng
(cầu nối báo) — kèm tình trạng từng cầu nối. Số "tổng HĐ trên cơ quan thuế / chưa tải được" lấy theo cầu nối báo về (heartbeat
`counts.notDownloaded`), không bịa theo ngày khi cầu nối chưa báo.

### D. Lập chứng từ theo mục đích — làm lại 05/12/2026 (bỏ hộp tuỳ chọn và tự khởi tạo nháp)
Nút **Lập chứng từ** → hộp nhỏ chỉ có danh sách **mục đích mua** (ACC41), mục đích gợi ý tô đậm: lần trước của NCC → hoá đơn có
dòng từ 30 triệu thì *Tài sản cố định* → hàng hoá / dịch vụ theo phân loại. Bấm một mục đích → **mở màn chứng từ của mục đích đó,
điền sẵn từ hoá đơn, chưa ghi** — người dùng xem, sửa, bấm Ghi như lập phiếu thường (không nhắc lại thông tin ở hai nơi):

| Mục đích | Màn mở ra | Điền sẵn |
|---|---|---|
| Nhập kho (hàng hoá, NVL, CCDC nhập kho) | Phiếu nhập mua MH11 | ngày HĐ, chi nhánh / kho (lần trước của chi nhánh → kho mặc định), NCC, dòng chi tiết theo HĐ (dòng chưa ghép mã theo mã tạm, tài liệu 39), lý do nhập ngoài đơn |
| Tài sản cố định / CCDC xuất dùng / Chi phí chờ phân bổ | Thẻ tài sản (ACC28…) | tên, ngày ghi tăng, nguyên giá (thuế không khấu trừ thì cộng thuế), TK nguyên giá / chờ phân bổ của mục đích, chi nhánh, bộ phận, mã hàng nếu 1 dòng |
| Chi phí khác | Chứng từ nghiệp vụ khác | Nợ TK mục đích, thuế / Có phải trả (ACC41), số / ký hiệu / MST hoá đơn trên dòng, bộ phận mặc định |

**Thẻ tài sản từ hoá đơn** (US-PBCP-08a — thẻ là chứng từ chính): bấm Ghi thẻ = cùng một giao dịch lập chứng từ ghi tăng
Nợ TK của thẻ, thuế GTGT (TSCĐ tự vào 1332) / Có phải trả, mang số hoá đơn, rồi thẻ trỏ về dòng đầu chứng từ đó và ghi lịch sử
ghi tăng — không phải lập thẻ rồi mới hạch toán. API: `POST /api/v1/assets` kèm `ghiTang { docDate, description, partnerCode, lines }`.

Tên hàng / gộp dòng / thuế không khấu trừ theo **Thiết lập › Tuỳ chọn lập chứng từ** (mục E). Không lập thanh toán ở đây: kế toán
công nợ trả tiền NCC ở Tiền mặt / Tiền gửi. Mục đích nhớ theo NCC, kho theo chi nhánh. Menu ▾ còn: Sửa hoá đơn / chọn mã hàng · Đánh dấu đã hạch toán.

**Nhận "Đã lập"**: hoá đơn có phiếu nhập cùng số (như cũ) HOẶC có chứng từ (nghiệp vụ khác / phiếu chi / UNC) mà dòng ghi đúng
số hoá đơn + MST người bán (hoặc cùng NCC) HOẶC đánh dấu đã hạch toán. Cột "Chứng từ hạch toán" liệt kê mọi chứng từ đó.

**Phân loại Mua hàng / Mua dịch vụ** tự suy: có dòng đã nhận diện ra mặt hàng (kho) → Mua hàng; không có dòng nào nhận diện
và NCC chưa từng có phiếu nhập → Mua dịch vụ; người dùng đổi được (lưu `data.phanLoai`).

### E. Tuỳ chọn lập chứng từ (Thiết lập ▾, lưu theo đơn vị)
- Tên dòng: theo tên hàng trên hoá đơn / theo danh mục.
- Hạch toán từng dòng / tổng tiền hàng; mỗi hoá đơn 1 chứng từ / gộp.
- Thuế GTGT: được khấu trừ (1331) / tính vào chi phí.
- Mẫu diễn giải (thẻ [Tên dịch vụ] [Tên NCC] [Số hoá đơn] [Ngày hoá đơn]).
- 04/12/2026 bỏ: TK chi phí / TK công nợ mặc định (TK theo mục đích + ACC41), phương thức thanh toán, "Hỏi lại mỗi khi lập".

### F. Chi phí trả trước từ hoá đơn
Chứng từ mua dịch vụ hạch toán Nợ 242 → sau khi ghi gợi ý "Tạo chi phí trả trước" mở ACC23 điền sẵn tên, số tiền, ngày, chứng từ
gốc; người dùng khai số kỳ, phân bổ theo bộ phận / cửa hàng.

## Giai đoạn

| GĐ | Nội dung | Ghi chú |
|---|---|---|
| 1 | A (danh sách mới) + D (lập chứng từ mua dịch vụ / phiếu chi / UNC / đánh dấu) + máy chủ nhận "Đã lập", phân loại, kiểm tra hợp lệ | ĐÃ LÀM 03/12 (local) |
| 2 | B (hộp chi tiết hai cột + thẻ kết quả kiểm tra, ‹ ›) + E (tuỳ chọn lập chứng từ) | ĐÃ LÀM 03/12 (local) |
| 3 | C (lịch sử nhận theo ngày) | ĐÃ LÀM 03/12 (local) — đếm theo hoá đơn trên phần mềm; số theo ngày trên cổng thuế chờ cầu nối báo |

Mã nguồn: máy chủ `apps/api/src/phan-he/mua-hang/xu-ly-hoa-don.ts` (kiểm tra, phân loại, chứng từ hạch toán, đánh dấu, tuỳ chọn —
mục cấu hình `purchaseInvoicePosting`), API `GET/PUT /api/v1/purchase/invoices/posting-options`, `POST /api/v1/purchase/invoices/:id/mark`;
web `hoa-don/HoaDonNccPage.tsx`, `ChiTietHoaDon.tsx`, `MenuLapChungTu.tsx`, `LapChungTuHoaDon.tsx`, `TinhTrangCauNoi.tsx` (thẻ kết nối + lịch sử),
nút kèm menu dùng chung `components/NutMenu.tsx`.
| 4 | F (chi phí trả trước từ hoá đơn) | sau khi GĐ 1–3 được duyệt |
| 5 | Lập hàng loạt (chọn nhiều hoá đơn → gộp / tách chứng từ) | sau |

## Góp ý kế toán 04/12/2026 (đã làm)

| # | Góp ý | Cách xử lý |
|---|---|---|
| 1 | Chiết khấu / giảm giá cả hoá đơn phải chia tay vào giá | Phiếu nhập › nút **Phân bổ chiết khấu**: theo giá trị hoặc số lượng, điền sẵn CK trên hoá đơn, xem trước, phần lẻ dồn dòng lớn nhất (`chung-tu/PhanBoChietKhau.tsx`) |
| 2 | "Lươn" tự lấy sang "Lươn Nướng Sốt Teriyaki", không cảnh báo tạo mã mới | Tên hoá đơn khác tên mặt hàng (`tenKhacXa`, ngưỡng `TEN_KHOP_TOI_THIEU` 0,5) thì **không tự nhận** mã đã dạy / đã khai — gợi ý cờ `tenKhac` + nút **Đúng là cùng hàng** / **Tạo mã mới**. Xác nhận → bảng nhận diện nguồn `xac_nhan`, lần sau tự nhận. Cách ghi dạy trước 04/12 coi là chưa xác nhận. Dòng tự nhận chấm lại mỗi lần đọc hoá đơn |
| 3 | Sửa ĐVT mặt hàng, chọn lại mã vẫn ra ĐVT cũ; F5 mất phần khai báo | Lưu mặt hàng làm mới đệm ĐVT mua hàng; bảng khai báo luôn lấy ĐVT mới; hộp hoá đơn giữ bản đang sửa ở máy — mở lại hỏi **Khôi phục** |
| 4 | Thuế 8% kéo vào phiếu ra V08 | `taxCodeOfRate` trả loại đang dùng (8, KCT…); mã cũ của mặt hàng / dòng giá tự đổi (`maThueMoi`) |
| 5 | Không chép xuống dòng dưới | Nút **Chép xuống dòng dưới ▾** ở chứng từ nghiệp vụ khác (TK, đối tượng, loại thuế, thông tin HĐ, diễn giải, chiều phân tích) và phiếu nhập (thuế suất, đơn giá, CK %) |
| 6 | Không thấy hoá đơn gốc khi hạch toán | Khung **Hoá đơn gốc** (bản thể hiện + dòng hàng) dính trái, phiếu lùi phải: tự mở khi lập chứng từ từ hoá đơn; phiếu nhập có nút **Xem hoá đơn gốc** (`hoa-don/KhungHoaDonGoc.tsx`) |
| 7 | Tuỳ chọn tên mặt hàng / gộp dòng cho cả mua hàng | Tuỳ chọn lập chứng từ áp cho phiếu nhập lập từ hoá đơn (tên theo hoá đơn / danh mục, gộp dòng cùng mã-giá-thuế); bấm Lập chứng từ mua hàng cũng hỏi tuỳ chọn khi bật "Hỏi lại" |

## Không làm / chưa làm
- Kiểm chữ ký số, tình trạng hoạt động của người bán, ngành nghề kinh doanh: cần nguồn dữ liệu cơ quan thuế — hiện "chưa kiểm".
- Mua thêm lượt hoá đơn, hộp thư nhận hoá đơn riêng: không thuộc phạm vi.

## Bổ sung 03/12/2026 — kỳ, bộ lọc, KKKNT, đọc PDF / ảnh bằng AI

- **Kỳ**: danh sách kỳ chung của phần mềm + Từ ngày – Đến ngày. Nhớ kỳ đã chọn ở trình duyệt; lần đầu tự lấy tháng có hoá đơn mới nhất
  (`GET /purchase/invoices/latest-date`). Kỳ trống mà có hoá đơn ở ngày khác → gợi ý "Xem tháng MM/YYYY".
- **Bộ lọc** (một nút): loại hàng / dịch vụ, trạng thái hoá đơn, kết quả kiểm tra, có PDF, nguồn, khoảng tổng tiền.
- **KKKNT ≠ KCT**: dòng ghi KKKNT (không kê khai, tính nộp thuế) lưu ở `data.kkknt` (số dòng sau chuẩn hoá), hiện đúng nhãn, lập chứng từ mã KKKN.
  Hoá đơn cũ bổ sung khi mở (đọc lại XML cùng lượt kiểm chữ ký, `phienBan` 3).
- **Đọc PDF / ảnh bằng AI** (NCC gửi email, cổng thuế chưa có) — dùng chung Cấu hình AI HT21 (khoá, hạn mức tháng, nhật ký `ai-nhan-dien`, `doiTuong: hoa-don`):
  - `POST /purchase/invoices/ai/doc` → khung `hoa_don_ai@1` → NCC theo MST (chưa có: tạo khi ghi), kiểm người mua, kiểm **đã có** (MST bán + ký hiệu + số), nhận diện mã hàng.
    Tệp đã đọc (cùng băm) trong 6 tháng: dùng lại, không tốn lượt AI.
  - Modal xem lại: bản gốc bên trái, mọi ô điền sẵn; ô sửa so với AI viền vàng và được ghi lại (`suaLai`) để AI đọc đúng hơn.
  - `ai/ghi`: hoá đơn nguồn "AI đọc PDF / ảnh" + đính tệp gốc + `data.aiScan` (bản AI đọc). `ai/gan-tep`: hoá đơn đã có → chỉ đính tệp.
  - XML cơ quan thuế về sau: tự đối chiếu với bản AI đọc → `data.doiChieuAi` (khớp / lệch từng chỗ) ở Kết quả kiểm tra.
  - Màn nhập XML: PDF / ảnh không kèm XML → chuyển sang AI đọc (không còn "chưa nhập").
  - Bỏ dịch vụ ngoài `INVOICE_AI_URL`. "Thêm hoá đơn gõ tay" → "Nhập thủ công". Excel nhận thuế suất KKKNT.
