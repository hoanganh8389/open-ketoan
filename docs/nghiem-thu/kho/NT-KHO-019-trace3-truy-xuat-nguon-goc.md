# NT-KHO-019 · Trace 3: tạo UID, in tem và truy xuất nguồn gốc hàng phân phối
<!-- [2026-12-27 05:57 PM khanhtd] NGHIEM-THU — tạo phiếu Nháp kèm đặc tả module; chưa có mã nguồn (đóng góp) -->
<!-- [2026-12-27 06:05 PM khanhtd] NGHIEM-THU — chốt Q1: doanh nghiệp là nhà phân phối; đổi luồng chính từ "cấp UID" sang "nhận UID có sẵn trên hàng" (đóng góp) -->
<!-- [2026-12-27 06:25 PM khanhtd] NGHIEM-THU — ghi câu trả lời: hàng nhập không có tem UID; người dùng chủ động tạo UID theo lô, đợt nhập hoặc mặt hàng, chọn đơn vị tính; quét tùy chọn; GS1 / Trace3 tùy chọn (đóng góp) -->
<!-- [2026-12-27 06:31 PM khanhtd] NGHIEM-THU — chốt C1, C2, C4 (trụ cột: không); phiếu Đã chốt (đóng góp) -->

| | |
|---|---|
| Phân hệ | kho (module mới `modules/trace3` — đề xuất, chưa tạo; ADR-0024) |
| Màn hình | 3 màn, xem mục 3 (mã màn cấp khi dựng module) |
| Bộ phận yêu cầu | Kho (nghiệm thu); Kho và Mua hàng cùng sử dụng |
| Ngày tạo | 27/12/2026 |
| Trạng thái | Đã chốt (27/12/2026) |
| Trụ cột / tiêu chí | không |

**Thuật ngữ.** UID: mã riêng của từng đơn vị hàng. **UID nội bộ**: do phần mềm này tạo, chỉ tra được trong phần mềm. **UID VNUID**: do nền tảng VNUID cấp qua cổng Trace3 của VnChain. GTIN: mã sản phẩm GS1. GCP: tiền tố GS1 cấp cho một doanh nghiệp. Đợt nhập: một lần nhập hàng, ứng với một phiếu nhập.

## 1. Mục đích quản trị

Hàng nhập về không có tem UID. Kho và Mua hàng chủ động tạo UID, in tem dán lên hàng, để biết từng thùng, lốc hoặc gói thuộc lô nào, nhập từ phiếu nào, còn trong kho hay đã xuất. Dùng khi khách hỏi nguồn gốc hoặc phải thu hồi hàng.

| Loại UID | Khi nào dùng | Tra được ở đâu |
|---|---|---|
| UID nội bộ (mặc định) | Mọi hàng trong kho, kể cả hàng của hãng khác | Trong open-ketoan |
| UID VNUID (tùy chọn) | Chỉ hàng có GTIN thuộc GCP của chính doanh nghiệp | VNUID và open-ketoan |

Trace3 chỉ nhận GTIN khi mã số thuế và GCP khớp với doanh nghiệp. Hàng của hãng khác vì vậy chỉ dùng UID nội bộ.

**Ngoài phạm vi:** ghi sổ cái; thay đổi tồn kho; gửi sự kiện nhận, giao hàng cho UID của hãng khác; trang tra cứu công khai cho khách.

## 2. Khai báo trước

1. Mặt hàng có đơn vị tính và tỉ lệ quy đổi, ví dụ 1 Thùng = 24 Hộp.
2. Hàng đã nhập kho, còn tồn.
3. Tạo UID theo lô thì lô phải có số.
4. Không cần mã GS1, khóa API hay tài khoản Trace3 để dùng UID nội bộ.

## 3. Các bước thao tác

| Màn | Việc chính |
|---|---|
| Tạo UID | Chọn phạm vi, đơn vị tính, số lượng; tạo và in tem |
| Quét UID theo phiếu | Quét khi xuất hoặc khi khách trả; không bắt buộc |
| Tra cứu nguồn gốc | Tra theo UID, lô, phiếu nhập hoặc mặt hàng |

**Tạo UID và in tem (đợt 1)**
1. Vào **Tạo UID**, chọn kho và phạm vi:
   - **Theo lô**: chọn mặt hàng và số lô.
   - **Theo đợt nhập**: chọn phiếu nhập, phần mềm liệt kê các dòng hàng của phiếu.
   - **Theo mặt hàng**: chọn mặt hàng, không gắn lô.
2. Chọn đơn vị dán tem: thùng, lốc, gói… trong các đơn vị đã khai của mặt hàng.
3. Nhập số UID. Phần mềm hiện số tối đa còn tạo được và số lượng quy đổi.
4. Bấm **Tạo**, rồi **In tem**. Tem có tên hàng, đơn vị, số lô, hạn dùng (nếu có), mã vạch và chữ của UID.

**Quét khi xuất hoặc trả (đợt 2, tùy chọn)**
1. Chọn phiếu, quét UID. Hàng không quét vẫn xuất bình thường.
2. Nếu xuất lẻ từ một thùng có UID, bấm **Mở thùng**. UID thùng kết thúc, hàng còn lại tính là chưa có UID.

**Tra cứu:** nhập UID để xem mặt hàng, lô, phiếu nhập, nhà cung cấp, kho và phiếu xuất. Nhập số lô để xem mọi UID của lô.

**Cột UID:** danh sách phiếu và dòng hàng có cột UID riêng, tương tự cột mã vạch. Dòng nhiều UID hiện số lượng, bấm vào để xem danh sách. Trước khi có cột này trên màn chung, cột chỉ có ở các màn của module (mục 12).

## 4. Số liệu đầu vào

Số liệu minh họa, không phải dữ liệu thật.

| Mục | Giá trị |
|---|---|
| Mặt hàng | Sữa hộp mẫu; đơn vị gốc Hộp; 1 Thùng = 24 Hộp |
| Tồn lô LO-A01 | 240 hộp |
| Tạo UID | Theo lô, đơn vị Thùng, 8 UID |
| Phiếu xuất | 82 hộp, gồm 3 thùng có quét UID và 10 hộp lẻ không có UID |

## 5. Kết quả mong đợi

**Trên chứng từ / màn hình:**

| Mục (LO-A01) | Sau khi tạo UID | Sau khi xuất |
|---|---|---|
| Tồn kho theo phân hệ kho | 240 hộp | 240 − 82 = 158 hộp |
| UID còn trong kho | 8 thùng | 8 − 3 = 5 thùng |
| Số lượng có UID | 8 × 24 = 192 hộp | 5 × 24 = 120 hộp |
| Số lượng chưa có UID | 240 − 192 = 48 hộp | 48 − 10 = 38 hộp |
| Kiểm tổng | 192 + 48 = 240 | 120 + 38 = 158 |
| UID đã xuất | 0 | 3 thùng |

Sau khi tạo 8 UID, phần mềm cho tạo thêm tối đa 48 ÷ 24 = 2 thùng. Bấm **Tạo** hai lần do mạng chậm vẫn chỉ có 8 UID.

**Bút toán:** không có. Module không phát sinh bút toán.

**Báo cáo phải thấy:** tra lô LO-A01 ra 5 UID còn trong kho và 3 UID đã xuất kèm số phiếu. Số tồn lấy từ phân hệ kho, module không tự tính lại.

**Sai số làm tròn chấp nhận:** 0. Số UID là số nguyên.

## 6. Trường hợp lệch chuẩn

| # | Làm thế này | Phần mềm phải |
|---|---|---|
| 1 | Tạo số UID bằng 0, âm hoặc lẻ | Chặn |
| 2 | Tạo quá số lượng chưa có UID | Chặn, nêu số tối đa |
| 3 | Chọn đơn vị chưa khai tỉ lệ quy đổi | Chặn, chỉ tới danh mục mặt hàng |
| 4 | Tạo theo lô cho lô không số | Chặn, gợi ý tạo theo mặt hàng hoặc sửa lô |
| 5 | Tạo theo mặt hàng khi hàng có theo dõi lô | Cho tạo, cảnh báo tem sẽ không tra được theo lô |
| 6 | In lại tem | Cho in, giữ nguyên UID, ghi số lần in |
| 7 | Tem hỏng hoặc tạo nhầm | Hủy UID có lý do; không xóa, không dùng lại mã |
| 8 | Bỏ qua bước quét khi xuất | Phiếu vẫn lưu bình thường, hiện số UID đã quét |
| 9 | Quét UID đã xuất, đã hủy, khác kho hoặc không có trong phiếu | Không nhận, nêu trạng thái hiện tại |
| 10 | Số lượng UID đã quét vượt số lượng dòng phiếu | Không nhận |
| 11 | Xuất không quét làm tồn nhỏ hơn số lượng có UID | Không chặn phiếu; đưa lô vào danh sách cần đối chiếu |
| 12 | Hủy phiếu đã quét | Đảo trạng thái UID, giữ lịch sử |
| 13 | Khách trả hàng có UID đã xuất | Nhận lại theo phiếu trả, nối tiếp lịch sử |
| 14 | Hai người cùng tạo UID cho phần tồn cuối, hoặc cùng xuất một UID | Chỉ một người thành công |
| 15 | Chọn UID VNUID cho hàng chưa có GS1 | Chặn, giải thích và gợi ý UID nội bộ |
| 16 | Người không có quyền gọi thẳng API, hoặc người của đơn vị khác tra UID | Máy chủ từ chối, không lộ dữ liệu |

## 7. Kết quả chạy
| | |
|---|---|
| Ngày chạy | Chưa chạy |
| Bản code (commit) | Chưa có |
| Test tự động | Chưa có |
| Tiêu chí lên mức | không đổi mức — chức năng mới, chưa gắn tiêu chí nào |

| Mục | Mong đợi | Phần mềm | Chênh | Giải thích |
|---|---|---|---|---|

## 8. Biên bản nghiệm thu
| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|

## 9. Lịch sử thay đổi
| Ngày | Thay đổi |
|---|---|
| 27/12/2026 | Tạo phiếu Nháp và đặc tả |
| 27/12/2026 | Chốt Q1 (nhà phân phối). Luồng chính đổi thành quét UID có sẵn; phần cấp UID và gửi VC chuyển sang đợt 3, có điều kiện |
| 27/12/2026 | Ghi 7 câu trả lời (mục 10). Luồng chính đổi từ quét tem có sẵn sang tạo UID nội bộ và in tem; UID VNUID thành phần tùy chọn |
| 27/12/2026 | Chốt C1 (UID là mã nội bộ) và C2 (mỗi thùng hoặc gói một mã) |
| 27/12/2026 | Chốt C4 (trụ cột: không). Phiếu chuyển sang Đã chốt; C3, C5 để tới đợt 2, 3 |

---

# Đặc tả

## 10. Quyết định và câu hỏi

**Đã trả lời**

| Câu hỏi | Trả lời |
|---|---|
| Loại doanh nghiệp | Nhà phân phối |
| Hàng nhập có tem UID không | Không. Người dùng chủ động tạo UID theo lô, đợt nhập (batch) hoặc loại sản phẩm |
| UID ứng với đơn vị nào | Người dùng chọn: thùng, lốc, gói |
| Nghiệm thu và sử dụng | Kho nghiệm thu; Mua hàng và Kho có quyền |
| Bắt buộc quét không | Không. Có thể thêm cột UID riêng như mã vạch |
| Mã GS1 | Cần có nếu dùng VNUID; để tùy chọn |
| Khóa ký chứng nhận | Ký riêng, không lưu khóa trong open-ketoan |
| Gửi sự kiện cho UID của hãng khác | Không |
| UID tra được ở đâu (C1) | Mã nội bộ, chỉ tra trên phần mềm này |
| Mỗi đơn vị một mã hay cả lô một mã (C2) | Mỗi thùng hoặc gói một mã |
| Tiêu chí trụ cột (C4) | không |

**Còn phải xác nhận (không chặn đợt 1)**

| # | Câu hỏi | Đang ghi trong phiếu | Cần trước |
|---|---|---|---|
| C3 | Khi mở thùng bán lẻ, UID thùng kết thúc và hàng lẻ không có UID? | Đúng; chưa hỗ trợ thùng chứa các gói cũng có UID | Đợt 2 |
| C5 | Một sổ ứng với một doanh nghiệp trên Trace3? | Có; pháp nhân thuộc sổ, không suy từ `tenant_id` | Đợt 3 |

## 11. Luật nghiệp vụ và quyền

| Mã | Luật |
|---|---|
| TR-01 | UID là duy nhất trong đơn vị, không sửa, không dùng lại kể cả sau khi hủy. |
| TR-02 | UID nội bộ không được trình bày như mã VNUID hoặc GS1. Tem và màn hình không ghi "đã xác thực". |
| TR-03 | Một UID ứng với một đơn vị tính; tỉ lệ quy đổi được chụp lại lúc tạo. |
| TR-04 | Lúc tạo, tổng số lượng có UID không vượt tồn của phạm vi, tính theo đơn vị gốc. Hàng đã có UID theo lô hay theo mặt hàng đều tính vào tổng của mặt hàng trong kho. |
| TR-05 | Quét là tùy chọn. Thiếu UID không chặn nhập, xuất, trả hàng. |
| TR-06 | Số tồn lấy từ phân hệ kho; UID không làm tăng giảm tồn. |
| TR-07 | Không xóa lịch sử. Sửa sai bằng hủy hoặc đảo, có lý do. |
| TR-08 | UID VNUID là lựa chọn bật riêng, mặc định tắt. |

| Quyền (đề xuất) | Kho | Mua hàng |
|---|---|---|
| `trace3:uid-tao` (tạo, in tem) | Có | Có |
| `trace3:uid-quet` | Có | Có |
| `trace3:uid-huy` | Trưởng kho | Trưởng bộ phận |
| `trace3:tra-cuu-xem` | Có | Có |

Quyền còn giới hạn theo kho và chi nhánh được giao.

**Trạng thái UID:** Trong kho → Đã xuất → Trong kho (khi khách trả). Từ Trong kho còn có thể sang Đã mở hoặc Đã hủy; hai trạng thái này là kết thúc.

## 12. Thiết kế kỹ thuật

**Bảng riêng của module** (schema `mod_trace3`, có `tenant_id`, RLS bắt buộc):

| Bảng | Nội dung |
|---|---|
| `uid_batches` | Một lần tạo: phạm vi, kho, mặt hàng, lô, phiếu nhập, đơn vị, tỉ lệ, số lượng, người tạo |
| `uids` | Mã, loại (nội bộ hoặc VNUID), lần tạo, trạng thái, kho, `seri_item_id` nếu dùng sê-ri lõi |
| `uid_events` | Tạo, in, xuất, trả, mở, hủy, đảo; mã phiếu, dòng phiếu, người làm; chỉ thêm |

**Mã UID nội bộ:** chuỗi chữ hoa và số, có tiền tố riêng, không chứa thông tin hàng và không có dạng liên kết GS1. In bằng Code 128.

### Bản đồ năng lực

Lõi đang ghim: OpenSilk 0.9.16. Tra thư viện trả `INDEX_STALE` (chỉ mục gần nhất 0.9.9). Mới đọc mã `item-serials` ở gói đang cài; các dòng khác phải kiểm lại trước khi viết mã.

| Nhu cầu | Năng lực | Quyết định |
|---|---|---|
| Định danh từng đơn vị | `core/item-serials`; tối đa 1.000 đơn vị một lần đăng ký | ADAPT. Hiện mới thấy phân hệ tài sản trong app dùng; phải kiểm chứng module gọi được |
| Đơn vị tính, tỉ lệ quy đổi | Bảng `product_units` của danh mục | Cần đường đọc công khai cho module; nếu chưa có thì ghi khoảng trống |
| In tem mã vạch | `Barcode` và mẫu tem ở `apps/web/src/components/print`, `productPrint.tsx` | Muốn REUSE. `@ketoan/ui-kit` chưa cung cấp phần in nên module chưa gọi được; đề xuất mở qua mặt tiền, không chép bản thứ hai |
| Cột UID trên màn chung | Khe `document.detail.panel`, `product.detail.tab` có trong hợp đồng nhưng chưa vẽ | Khoảng trống. Trước mắt cột nằm ở màn của module; đề xuất với nhóm lõi |
| Đọc tồn, lô, lô trên phiếu | View `bizcity_read` (`items`, `stock_on_hand`, `lot_on_hand`, `document_lots`) | REUSE |
| Chống trùng, giao dịch, quyền | `actions.idempotency`, `data.tenant-tx`, `actions.runtime` | REUSE |
| Danh sách, form, chữ | `@ketoan/ui-kit`, khuôn MH11, `useT` | REUSE |
| Phạm vi tạo UID, đối chiếu UID với tồn | Chưa tìm thấy | C (nghiệp vụ của app) |

### Đợt 3: UID VNUID (tùy chọn)

- Chỉ bật khi doanh nghiệp có GCP và GTIN đã quản lý trên Trace3.
- Luồng: kết nối → cấp UID → gửi dữ liệu sản phẩm → kích hoạt từng UID → đối soát. Cấp UID là vĩnh viễn.
- Dịch vụ ký riêng giữ khóa ký. Khóa API giữ bằng `platform.secrets`.
- Phải hỏi VnChain: luồng gửi theo lô (VNUID 2.2) đã bật chưa, và cấp ba quyền `product-data:write`, `product-keys:write`, `events:write` ở đâu.
- Đợt này cần phiếu riêng với ví dụ số và ca lệch chuẩn riêng.

## 13. Các đợt làm

| Đợt | Kết quả dùng được | Điều kiện bắt đầu |
|---|---|---|
| 1 | Tạo UID theo ba phạm vi, in tem, tra cứu, hủy | Phiếu đã chốt; dòng giữ chỗ đã vào `main`. Riêng phần in chờ cách in tem từ module |
| 2 | Quét khi xuất và trả, mở thùng, thu hồi theo lô | Đợt 1 xong; C3 |
| 3 | UID VNUID cho hàng có GS1 | Doanh nghiệp có GS1; C5; VnChain bật luồng gửi |

Cột UID trên màn chung làm khi nhóm lõi mở khe tương ứng. Mỗi đợt là một PR riêng, giữ chỗ trong `CLAIMS.md` trước khi viết mã.

**Điều kiện đạt (đợt 1 và 2):** ví dụ mục 4–5 ra đúng số; các ca ở mục 6 đạt theo đợt tương ứng; có test bấm lặp, hai người cùng thao tác, sai quyền, khác đơn vị; có test xác nhận tồn kho và sổ cái không đổi; tem in ra quét được bằng máy quét của kho.
