# NT-KHO-019 · Trace 3: tạo VnUid, in tem và truy xuất nguồn gốc hàng phân phối
<!-- [2026-12-27 05:57 PM khanhtd] NGHIEM-THU — tạo phiếu Nháp kèm đặc tả module; chưa có mã nguồn (đóng góp) -->
<!-- [2026-12-27 06:05 PM khanhtd] NGHIEM-THU — chốt Q1: doanh nghiệp là nhà phân phối; đổi luồng chính từ "cấp VnUid" sang "nhận VnUid có sẵn trên hàng" (đóng góp) -->
<!-- [2026-12-27 06:25 PM khanhtd] NGHIEM-THU — ghi câu trả lời: hàng nhập không có tem VnUid; người dùng chủ động tạo VnUid theo lô, đợt nhập hoặc mặt hàng, chọn đơn vị tính; quét tùy chọn; GS1 / Trace3 tùy chọn (đóng góp) -->
<!-- [2026-12-27 06:31 PM khanhtd] NGHIEM-THU — chốt C1, C2, C4 (trụ cột: không); phiếu Đã chốt (đóng góp) -->

| | |
|---|---|
| Phân hệ | kho (module mới `modules/trace3` — đề xuất, chưa tạo; ADR-0024) |
| Màn hình | 3 màn, xem mục 3 (mã màn cấp khi dựng module) |
| Bộ phận yêu cầu | Kho (nghiệm thu); Kho và Mua hàng cùng sử dụng |
| Ngày tạo | 27/12/2026 |
| Trạng thái | Đã chốt (27/12/2026) |
| Trụ cột / tiêu chí | không |

**Thuật ngữ.** VnUid: mã riêng của từng đơn vị hàng. **VnUid nội bộ**: do phần mềm này tạo, chỉ tra được trong phần mềm. **Mã VNUID**: do nền tảng VNUID cấp qua cổng Trace3 của VnChain; khác với VnUid nội bộ dù tên gần giống. GTIN: mã sản phẩm GS1. GCP: tiền tố GS1 cấp cho một doanh nghiệp. Đợt nhập: một lần nhập hàng, ứng với một phiếu nhập.

## 1. Mục đích quản trị

Hàng nhập về không có tem VnUid. Kho và Mua hàng chủ động tạo VnUid, in tem dán lên hàng, để biết từng thùng, lốc hoặc gói thuộc lô nào, nhập từ phiếu nào, còn trong kho hay đã xuất. Dùng khi khách hỏi nguồn gốc hoặc phải thu hồi hàng.

| Loại VnUid | Khi nào dùng | Tra được ở đâu |
|---|---|---|
| VnUid nội bộ (mặc định) | Mọi hàng trong kho, kể cả hàng của hãng khác | Trong open-ketoan |
| Mã VNUID (tùy chọn) | Chỉ hàng có GTIN thuộc GCP của chính doanh nghiệp | VNUID và open-ketoan |

Trace3 chỉ nhận GTIN khi mã số thuế và GCP khớp với doanh nghiệp. Hàng của hãng khác vì vậy chỉ dùng VnUid nội bộ.

**Ngoài phạm vi:** ghi sổ cái; thay đổi tồn kho; gửi sự kiện nhận, giao hàng cho VnUid của hãng khác; trang tra cứu công khai cho khách.

## 2. Khai báo trước

1. Mặt hàng có đơn vị tính và tỉ lệ quy đổi, ví dụ 1 Thùng = 24 Hộp.
2. Hàng đã nhập kho, còn tồn.
3. Tạo VnUid theo lô thì lô phải có số.
4. Không cần mã GS1, khóa API hay tài khoản Trace3 để dùng VnUid nội bộ.

## 3. Các bước thao tác

| Màn | Việc chính |
|---|---|
| Tạo VnUid | Chọn phạm vi, đơn vị tính, số lượng; tạo và in tem |
| Quét VnUid theo phiếu | Quét khi xuất hoặc khi khách trả; không bắt buộc |
| Tra cứu nguồn gốc | Tra theo VnUid, lô, phiếu nhập hoặc mặt hàng |

**Tạo VnUid và in tem (đợt 1)**
1. Vào **Tạo VnUid**, chọn kho và phạm vi:
   - **Theo lô**: chọn mặt hàng và số lô.
   - **Theo đợt nhập**: chọn phiếu nhập, phần mềm liệt kê các dòng hàng của phiếu.
   - **Theo mặt hàng**: chọn mặt hàng, không gắn lô.
2. Chọn đơn vị dán tem: thùng, lốc, gói… trong các đơn vị đã khai của mặt hàng.
3. Nhập số VnUid. Phần mềm hiện số tối đa còn tạo được và số lượng quy đổi.
4. Bấm **Tạo**, rồi **In tem**. Tem có tên hàng, đơn vị, số lô, hạn dùng (nếu có), mã vạch và chữ của VnUid.

**Quét khi xuất hoặc trả (đợt 2, tùy chọn)**
1. Chọn phiếu, quét VnUid. Hàng không quét vẫn xuất bình thường.
2. Nếu xuất lẻ từ một thùng có VnUid, quét VnUid của thùng rồi bấm **Quét số lượng lẻ** và nhập số lượng. Hàng lẻ dùng chung VnUid của thùng; phần còn lại vẫn mang VnUid đó.

**Tra cứu:** nhập VnUid để xem mặt hàng, lô, phiếu nhập, nhà cung cấp, kho và phiếu xuất. Nhập số lô để xem mọi VnUid của lô.

**Cột VnUid:** danh sách phiếu và dòng hàng có cột VnUid riêng, tương tự cột mã vạch. Dòng nhiều VnUid hiện số lượng, bấm vào để xem danh sách. Trước khi có cột này trên màn chung, cột chỉ có ở các màn của module (mục 12).

## 4. Số liệu đầu vào

Số liệu minh họa, không phải dữ liệu thật.

| Mục | Giá trị |
|---|---|
| Mặt hàng | Sữa hộp mẫu; đơn vị gốc Hộp; 1 Thùng = 24 Hộp |
| Tồn lô LO-A01 | 240 hộp |
| Tạo VnUid | Theo lô, đơn vị Thùng, 8 VnUid |
| Phiếu xuất | 82 hộp, gồm 3 thùng quét cả thùng và 10 hộp lẻ quét từ thùng thứ tư |

## 5. Kết quả mong đợi

**Trên chứng từ / màn hình:**

| Mục (LO-A01) | Sau khi tạo VnUid | Sau khi xuất |
|---|---|---|
| Tồn kho theo phân hệ kho | 240 hộp | 240 − 82 = 158 hộp |
| VnUid còn hàng trong kho | 8 thùng | 8 − 3 = 5 VnUid, trong đó 1 thùng đã mở còn 14 hộp |
| Số lượng có VnUid | 8 × 24 = 192 hộp | 4 × 24 + 14 = 110 hộp |
| Số lượng chưa có VnUid | 240 − 192 = 48 hộp | 48 hộp |
| Kiểm tổng | 192 + 48 = 240 | 110 + 48 = 158 |
| VnUid đã xuất hết | 0 | 3 thùng |

Sau khi tạo 8 VnUid, phần mềm cho tạo thêm tối đa 48 ÷ 24 = 2 thùng. Bấm **Tạo** hai lần do mạng chậm vẫn chỉ có 8 VnUid.

**Bút toán:** không có. Module không phát sinh bút toán.

**Báo cáo phải thấy:** tra lô LO-A01 ra 5 VnUid còn hàng trong kho (1 đã mở, còn 14 hộp) và 3 VnUid đã xuất hết kèm số phiếu. Số tồn lấy từ phân hệ kho, module không tự tính lại.

**Sai số làm tròn chấp nhận:** 0. Số VnUid là số nguyên.

## 6. Trường hợp lệch chuẩn

| # | Làm thế này | Phần mềm phải |
|---|---|---|
| 1 | Tạo số VnUid bằng 0, âm hoặc lẻ | Chặn |
| 2 | Tạo quá số lượng chưa có VnUid | Chặn, nêu số tối đa |
| 3 | Chọn đơn vị chưa khai tỉ lệ quy đổi | Chặn, chỉ tới danh mục mặt hàng |
| 4 | Tạo theo lô cho lô không số | Chặn, gợi ý tạo theo mặt hàng hoặc sửa lô |
| 5 | Tạo theo mặt hàng khi hàng có theo dõi lô | Cho tạo, cảnh báo tem sẽ không tra được theo lô |
| 6 | In lại tem | Cho in, giữ nguyên VnUid, ghi số lần in |
| 7 | Tem hỏng hoặc tạo nhầm | Hủy VnUid có lý do; không xóa, không dùng lại mã |
| 8 | Bỏ qua bước quét khi xuất | Phiếu vẫn lưu bình thường, hiện số VnUid đã quét |
| 9 | Quét VnUid đã xuất, đã hủy, khác kho hoặc không có trong phiếu | Không nhận, nêu trạng thái hiện tại |
| 10 | Số lượng VnUid đã quét vượt số lượng dòng phiếu | Không nhận |
| 11 | Xuất không quét làm tồn nhỏ hơn số lượng có VnUid | Không chặn phiếu; đưa lô vào danh sách cần đối chiếu |
| 12 | Hủy phiếu đã quét | Đảo trạng thái VnUid, giữ lịch sử |
| 13 | Khách trả hàng có VnUid đã xuất | Nhận lại theo phiếu trả, nối tiếp lịch sử |
| 14 | Hai người cùng tạo VnUid cho phần tồn cuối, hoặc cùng xuất một VnUid | Chỉ một người thành công |
| 15 | Quét lẻ quá số còn lại của thùng, hoặc nhận trả quá số đã xuất từ thùng đó | Không nhận, nêu số còn lại |
| 16 | Chọn mã VNUID cho hàng chưa có GS1 | Chặn, giải thích và gợi ý VnUid nội bộ |
| 17 | Người không có quyền gọi thẳng API, hoặc người của đơn vị khác tra VnUid | Máy chủ từ chối, không lộ dữ liệu |

## 7. Kết quả chạy
| | |
|---|---|
| Ngày chạy | 27/12/2026, LOCAL_ONLY, chưa phải nghiệm thu của Kho |
| Bản code (commit) | 855b92fc8, nhánh máy `feat/nt-kho-019-trace3`, chưa đẩy: chờ dòng giữ chỗ vào `main` |
| Test tự động | Test API NT-KHO-019: 16 đạt; test luật thuần của module: 9 đạt (nằm ở nhánh code, chưa vào `main`). Đợt 3 (VNUID) chưa làm |
| Tiêu chí lên mức | không đổi mức — chức năng mới, chưa gắn tiêu chí nào |

| Mục | Mong đợi | Phần mềm | Chênh | Giải thích |
|---|---|---|---|---|
| Tạo 8 thùng từ 240 hộp | 192 hộp có VnUid, còn tạo được 2 thùng | 192 hộp, 2 thùng | 0 | Bấm lặp vẫn 8 VnUid |
| Bán 82 hộp: quét 3 thùng và 10 hộp lẻ của thùng thứ tư | Tồn 158, còn 110 hộp có VnUid, 48 hộp chưa có | 158, 110, 48 | 0 | Sổ và tồn không đổi do VnUid |
| Tem in ra | Quét được bằng máy quét của kho | Chưa thử máy thật | | Ảnh tem 203 dpi giải mã đúng 5/5 bằng chương trình |

## 8. Biên bản nghiệm thu
| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|

## 9. Lịch sử thay đổi
| Ngày | Thay đổi |
|---|---|
| 27/12/2026 | Tạo phiếu Nháp và đặc tả |
| 27/12/2026 | Chốt Q1 (nhà phân phối). Luồng chính đổi thành quét VnUid có sẵn; phần cấp VnUid và gửi VC chuyển sang đợt 3, có điều kiện |
| 27/12/2026 | Ghi 7 câu trả lời (mục 10). Luồng chính đổi từ quét tem có sẵn sang tạo VnUid nội bộ và in tem; mã VNUID thành phần tùy chọn |
| 27/12/2026 | Chốt C1 (VnUid là mã nội bộ) và C2 (mỗi thùng hoặc gói một mã) |
| 27/12/2026 | Dựng đợt 1 và 2 trên máy. Khác đặc tả ban đầu: dùng bảng riêng thay `core/item-serials`; khoá quyền theo tên tiếng Anh; thêm quét ở phiếu chuyển kho (VnUid theo hàng sang kho nhận) |
| 27/12/2026 | Chốt C4 (trụ cột: không). Phiếu chuyển sang Đã chốt; C3, C5 để tới đợt 2, 3 |
| 27/12/2026 | Chốt C3: hàng lẻ dùng VnUid của thùng, mở thùng không kết thúc VnUid. Chốt quyền huỷ: từ Quản lý kho trở lên. Thống nhất tên VnUid. Sửa ví dụ số, ca 15 và thiết kế theo số lượng còn lại |

---

# Đặc tả

## 10. Quyết định và câu hỏi

**Đã trả lời**

| Câu hỏi | Trả lời |
|---|---|
| Loại doanh nghiệp | Nhà phân phối |
| Hàng nhập có tem VnUid không | Không. Người dùng chủ động tạo VnUid theo lô, đợt nhập (batch) hoặc loại sản phẩm |
| VnUid ứng với đơn vị nào | Người dùng chọn: thùng, lốc, gói |
| Nghiệm thu và sử dụng | Kho nghiệm thu; Mua hàng và Kho có quyền |
| Bắt buộc quét không | Không. Có thể thêm cột VnUid riêng như mã vạch |
| Mã GS1 | Cần có nếu dùng VNUID; để tùy chọn |
| Khóa ký chứng nhận | Ký riêng, không lưu khóa trong open-ketoan |
| Gửi sự kiện cho VnUid của hãng khác | Không |
| VnUid tra được ở đâu (C1) | Mã nội bộ, chỉ tra trên phần mềm này |
| Mỗi đơn vị một mã hay cả lô một mã (C2) | Mỗi thùng hoặc gói một mã |
| Tiêu chí trụ cột (C4) | không |
| Hàng lẻ khi mở thùng (C3) | Dùng VnUid theo thùng |
| Ai được huỷ VnUid | Từ cấp Quản lý kho trở lên |
| Tên gọi | Thống nhất là VnUid |

**Còn phải xác nhận (không chặn đợt 1)**

| # | Câu hỏi | Đang ghi trong phiếu | Cần trước |
|---|---|---|---|
| C5 | Một sổ ứng với một doanh nghiệp trên Trace3? | Có; pháp nhân thuộc sổ, không suy từ `tenant_id` | Đợt 3 |

## 11. Luật nghiệp vụ và quyền

| Mã | Luật |
|---|---|
| TR-01 | VnUid là duy nhất trong đơn vị, không sửa, không dùng lại kể cả sau khi hủy. |
| TR-02 | VnUid nội bộ không được trình bày như mã VNUID hoặc GS1. Tem và màn hình không ghi "đã xác thực". |
| TR-03 | Một VnUid ứng với một đơn vị tính; tỉ lệ quy đổi được chụp lại lúc tạo. |
| TR-04 | Lúc tạo, tổng số lượng có VnUid không vượt tồn của phạm vi, tính theo đơn vị gốc. Hàng đã có VnUid theo lô hay theo mặt hàng đều tính vào tổng của mặt hàng trong kho. |
| TR-05 | Quét là tùy chọn. Thiếu VnUid không chặn nhập, xuất, trả hàng. |
| TR-06 | Số tồn lấy từ phân hệ kho; VnUid không làm tăng giảm tồn. |
| TR-07 | Không xóa lịch sử. Sửa sai bằng hủy hoặc đảo, có lý do. |
| TR-09 | Hàng lẻ dùng VnUid của thùng. Số còn lại của một VnUid nằm trong khoảng 0 đến tỉ lệ quy đổi; chưa hỗ trợ thùng chứa các gói cũng có VnUid. |
| TR-08 | Mã VNUID là lựa chọn bật riêng, mặc định tắt. |

| Quyền | Kho | Mua hàng |
|---|---|---|
| `trace3:uid-create` (tạo, in tem) | Có | Có |
| `trace3:uid-scan` (quét, quét số lượng lẻ, bỏ quét) | Có | Có |
| `trace3:uid-cancel` | Từ Quản lý kho trở lên | Không |
| `trace3:uid-read` | Có | Có |

Phần mềm có một vị trí chung "Quản lý kho / Thủ kho" và không có vị trí trưởng bộ phận Mua hàng, nên vị trí chung này **không** có sẵn quyền huỷ, để Thủ kho không huỷ được. Có sẵn cho Giám đốc chi nhánh và chủ đơn vị; Quản lý kho được giao qua bản nhân bản của vị trí ở HT12. Bản trên máy có sửa năm file đang do việc khác giữ chỗ, phải được nhường trước khi đẩy code: `modules/phan-quyen/vai-tro-nen.json`, `apps/web/src/screens/kho.ts`, `apps/api/test/sdk-modules.contract.test.ts` (HT12-CHUAN + KHUNG-ERP); `package-lock.json` (NT-KHO-018); `docs/nghiem-thu/README.md` (NT-KHO-017).

Quyền còn giới hạn theo kho và chi nhánh được giao.

**Trạng thái VnUid:** tính từ số còn lại. Còn đủ: Trong kho. Còn một phần, hoặc nằm ở nhiều kho: Đã mở, còn hàng lẻ. Còn 0: Đã xuất. Khách trả thì số còn lại tăng lên. Chỉ Đã hủy là trạng thái kết thúc.

## 12. Thiết kế kỹ thuật

**Bảng riêng của module** (schema `mod_trace3`, có `tenant_id`, RLS bắt buộc):

| Bảng | Nội dung |
|---|---|
| `uid_batches` | Một lần tạo: phạm vi, kho, mặt hàng, lô, phiếu nhập, đơn vị, tỉ lệ, số lượng, người tạo |
| `uids` | Mã, loại (nội bộ hoặc VNUID), lần tạo, cờ hủy, số lần in |
| `uid_events` | Tạo, in, xuất, trả, chuyển kho, hủy, đảo; số lượng, kho đi, kho đến, mã phiếu, dòng phiếu, người làm; chỉ thêm |

**Mã VnUid nội bộ:** chuỗi chữ hoa và số, có tiền tố riêng, không chứa thông tin hàng và không có dạng liên kết GS1. In bằng Code 128.

### Bản đồ năng lực

Lõi đang ghim: OpenSilk 0.9.17. Tra thư viện trả `INDEX_STALE` (chỉ mục gần nhất 0.9.9). Mới đọc mã `item-serials` ở gói đang cài; các dòng khác phải kiểm lại trước khi viết mã.

| Nhu cầu | Năng lực | Quyết định |
|---|---|---|
| Định danh từng đơn vị | `core/item-serials` | C, bảng riêng. Sê-ri lõi luôn là một đơn vị hàng; một VnUid thùng là 24 hộp nên không ghi được bằng sê-ri lõi |
| Đơn vị tính, tỉ lệ quy đổi | View `bizcity_read.branch_prices` | REUSE. Chỉ có hàng đang bán, đã có giá |
| In tem mã vạch | `Barcode` ở `apps/web/src/components/print` | REUSE qua ô mới `Barcode` của `@ketoan/ui-kit` (BIZCITY-EXTENSION §3j, đề xuất). **Nhóm giao diện chung cần duyệt** |
| Cột VnUid trên màn chung | Khe `document.detail.panel`, `product.detail.tab` có trong hợp đồng nhưng chưa vẽ | Khoảng trống. Trước mắt cột nằm ở màn của module; đề xuất với nhóm lõi |
| Biết phiếu đã huỷ | Lõi không phát sự kiện huỷ chứng từ | Khoảng trống. Module so với `bizcity_read.stock_moves` khi đọc; phiếu mất khỏi sổ kho thì lần quét không còn tính |
| Đọc tồn, lô, lô trên phiếu | View `bizcity_read` (`items`, `stock_on_hand`, `lot_on_hand`, `document_lots`) | REUSE |
| Chống trùng, giao dịch, quyền | `actions.idempotency`, `data.tenant-tx`, `actions.runtime` | REUSE |
| Danh sách, form, chữ | `@ketoan/ui-kit`, khuôn MH11, `useT` | REUSE |
| Phạm vi tạo VnUid, đối chiếu VnUid với tồn | Chưa tìm thấy | C (nghiệp vụ của app) |

### Đợt 3: Mã VNUID (tùy chọn)

- Chỉ bật khi doanh nghiệp có GCP và GTIN đã quản lý trên Trace3.
- Luồng: kết nối → cấp VnUid → gửi dữ liệu sản phẩm → kích hoạt từng VnUid → đối soát. Cấp VnUid là vĩnh viễn.
- Dịch vụ ký riêng giữ khóa ký. Khóa API giữ bằng `platform.secrets`.
- Phải hỏi VnChain: luồng gửi theo lô (VNUID 2.2) đã bật chưa, và cấp ba quyền `product-data:write`, `product-keys:write`, `events:write` ở đâu.
- Đợt này cần phiếu riêng với ví dụ số và ca lệch chuẩn riêng.

## 13. Các đợt làm

| Đợt | Kết quả dùng được | Điều kiện bắt đầu |
|---|---|---|
| 1 | Tạo VnUid theo ba phạm vi, in tem, tra cứu, hủy | Phiếu đã chốt; dòng giữ chỗ đã vào `main`. Riêng phần in chờ cách in tem từ module |
| 2 | Quét khi xuất và trả, quét số lượng lẻ, thu hồi theo lô | Đợt 1 xong |
| 3 | Mã VNUID cho hàng có GS1 | Doanh nghiệp có GS1; C5; VnChain bật luồng gửi |

Cột VnUid trên màn chung làm khi nhóm lõi mở khe tương ứng. Mỗi đợt là một PR riêng, giữ chỗ trong `CLAIMS.md` trước khi viết mã.

**Điều kiện đạt (đợt 1 và 2):** ví dụ mục 4–5 ra đúng số; các ca ở mục 6 đạt theo đợt tương ứng; có test bấm lặp, hai người cùng thao tác, sai quyền, khác đơn vị; có test xác nhận tồn kho và sổ cái không đổi; tem in ra quét được bằng máy quét của kho.
