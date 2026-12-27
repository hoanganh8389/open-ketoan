# NT-KHO-019 · Trace 3: truy xuất nguồn gốc hàng phân phối theo lô và mã định danh sản phẩm (UID)
<!-- [2026-12-27 05:57 PM khanhtd] NGHIEM-THU — tạo phiếu Nháp kèm đặc tả module; chưa có mã nguồn (đóng góp) -->
<!-- [2026-12-27 06:05 PM khanhtd] NGHIEM-THU — chốt Q1: doanh nghiệp là nhà phân phối; đổi luồng chính từ "cấp UID" sang "nhận UID có sẵn trên hàng" (đóng góp) -->

| | |
|---|---|
| Phân hệ | kho (module mới `modules/trace3` — đề xuất, chưa tạo; ADR-0024) |
| Màn hình | 3 màn, xem mục 3 (mã màn cấp khi dựng module) |
| Bộ phận yêu cầu | Cần xác nhận (đề xuất: Kho và Kiểm soát chất lượng) |
| Ngày tạo | 27/12/2026 |
| Trạng thái | Nháp |
| Trụ cột / tiêu chí | Chưa chọn, chốt cùng câu hỏi Q8 |

**Thuật ngữ.** Trace3: cổng của VnChain nối phần mềm doanh nghiệp với VNUID. VNUID: nền tảng cấp mã định danh và nhận dữ liệu truy xuất. GTIN: mã sản phẩm GS1. GCP: tiền tố GS1 cấp cho một doanh nghiệp. UID: mã riêng của từng đơn vị sản phẩm, gồm GTIN và số sê-ri. VC: chứng nhận điện tử đã ký số.

## 1. Mục đích quản trị

Biết từng đơn vị hàng có UID đã nhập từ nhà cung cấp nào, thuộc lô nào, còn trong kho hay đã xuất theo chứng từ nào. Kho dùng khi nhận và xuất hàng; kiểm soát chất lượng dùng khi khách hỏi nguồn gốc hoặc nhà sản xuất thu hồi lô.

**Vì sao nhà phân phối không cấp UID cho hàng của hãng khác.** Theo tài liệu Trace3, doanh nghiệp chỉ đưa được GTIN vào quản lý khi GTIN, mã số thuế và GCP khớp với chính doanh nghiệp đó. Cấp UID, gửi dữ liệu và tra UID qua API đều cần GTIN đang quản lý. Vì vậy module **nhận UID do nhà sản xuất đã in trên hàng**.

| Loại hàng | Cách làm | Đợt |
|---|---|---|
| Hàng của hãng khác, có sẵn UID | Quét UID khi nhập, gắn vào lô, quét lại khi xuất | 1, 2 |
| Hàng của hãng khác, không có UID | Truy xuất theo lô như hiện nay; không tự sinh UID | Đã có |
| Hàng nhãn riêng, GCP đứng tên doanh nghiệp | Cấp UID và gửi dữ liệu qua Trace3 | 3, nếu có loại hàng này |

**Ngoài phạm vi:** ghi sổ cái; thay đổi tồn kho; thêm doanh nghiệp, thành viên, khóa API trên Trace3; in tem QR; gửi sự kiện phân phối lên VNUID (Q5).

## 2. Khai báo trước

1. Mặt hàng theo dõi lô và phiếu nhập có số lô. "Lô không số" không dùng được.
2. Mã vạch hoặc GTIN của mặt hàng đã khai trong danh mục, để phần mềm nhận ra mặt hàng khi quét.
3. Phiếu nhập hoặc phiếu xuất đã lập ở phân hệ hiện có. Module chỉ đọc phiếu.
4. Đợt 1 và 2 **không cần** khóa API, khóa ký hay tài khoản Trace3.

## 3. Các bước thao tác

| Màn | Việc chính |
|---|---|
| Quét UID theo phiếu | Chọn phiếu nhập hoặc xuất, quét mã, xem còn thiếu bao nhiêu |
| Tra cứu nguồn gốc | Nhập UID hoặc số lô, xem đường đi của hàng |
| Mã sản phẩm GTIN | Ghép mặt hàng với GTIN, có ngày hiệu lực |

**Khi nhập hàng (đợt 1)**
1. Vào **Quét UID theo phiếu**, chọn phiếu nhập. Màn hiện từng dòng hàng, lô và số lượng.
2. Quét mã trên từng đơn vị hàng. Phần mềm tách GTIN và số sê-ri, tìm mặt hàng rồi gắn vào lô của phiếu.
3. Mặt hàng có nhiều lô trong phiếu mà mã quét không chứa số lô thì chọn lô trước khi quét.
4. Bấm **Hoàn tất**. Hàng không có UID vẫn nhập bình thường, màn ghi rõ số lượng chưa có UID.

**Khi xuất hàng (đợt 2)**
1. Chọn phiếu xuất, quét UID của hàng giao đi.
2. Phần mềm kiểm UID đang ở kho xuất và đúng lô của phiếu, rồi chuyển UID sang trạng thái đã xuất.

**Khi tra cứu**
1. Nhập UID để xem nhà cung cấp, phiếu nhập, lô, hạn dùng, kho và phiếu xuất.
2. Nhập số lô để xem mọi UID của lô, chia theo còn trong kho và đã xuất. Dùng khi thu hồi.

## 4. Số liệu đầu vào

Số liệu minh họa, không phải dữ liệu thật.

| Mục | Giá trị |
|---|---|
| Mặt hàng / đơn vị tính | Sữa hộp mẫu / Hộp |
| GTIN | 8938000000015 |
| Phiếu nhập | 20 hộp, lô LO-A01 |
| Quét khi nhập | 18 hộp có UID; 2 hộp không có UID |
| Phiếu xuất | 5 hộp, lô LO-A01, cả 5 đều có UID |

## 5. Kết quả mong đợi

**Trên chứng từ / màn hình:**

| Mục (LO-A01) | Sau nhập | Sau xuất |
|---|---|---|
| Tồn kho theo phân hệ kho | 20 | 20 − 5 = 15 |
| UID còn trong kho | 18 | 18 − 5 = 13 |
| Hàng còn trong kho chưa có UID | 20 − 18 = 2 | 15 − 13 = 2 |
| UID đã xuất | 0 | 5 |
| Tổng UID đã nhận | 18 | 13 + 5 = 18 |

Quét lại một UID đã có trên cùng phiếu không làm tăng số đếm.

**Bút toán:** không có. Module không phát sinh bút toán.

**Báo cáo phải thấy:** tra lô LO-A01 ra 13 UID còn trong kho và 5 UID đã xuất, kèm số phiếu xuất. Số tồn 20 và 15 lấy từ phân hệ kho, module không tự tính lại.

**Sai số làm tròn chấp nhận:** 0. Số UID là số nguyên.

## 6. Trường hợp lệch chuẩn

| # | Làm thế này | Phần mềm phải |
|---|---|---|
| 1 | Quét lại UID đã có trên cùng phiếu | Báo "đã quét", không đếm thêm |
| 2 | Quét khi nhập một UID đang có trong kho từ phiếu khác | Chặn, chỉ ra phiếu cũ; có thể là tem trùng hoặc tem giả |
| 3 | Mã không có số sê-ri, chỉ là mã vạch thường | Báo "mã này không phải UID", không tự sinh số |
| 4 | GTIN chưa ghép với mặt hàng nào | Chặn, có liên kết sang màn ghép GTIN |
| 5 | Mặt hàng của UID không có trong phiếu | Chặn |
| 6 | Số lô trong mã khác số lô của phiếu | Chặn, hiện cả hai số lô |
| 7 | Quét nhiều hơn số lượng của dòng phiếu | Chặn |
| 8 | Phiếu chỉ có lô không số | Chặn, chỉ tới nơi sửa lô |
| 9 | Xuất UID chưa từng nhận, đã xuất hoặc đang ở kho khác | Chặn, nêu trạng thái hiện tại |
| 10 | Hủy phiếu sau khi đã quét | Đảo trạng thái UID theo phiếu, giữ lịch sử, không xóa |
| 11 | Khách trả lại hàng có UID đã xuất | Cho nhận lại theo phiếu trả, nối tiếp lịch sử cũ |
| 12 | Hai người cùng xuất một UID | Chỉ một người thành công |
| 13 | Mã QR chứa liên kết lạ | Chỉ đọc GTIN, lô, sê-ri từ chuỗi; không tự mở liên kết |
| 14 | Người không có quyền quét gọi thẳng API | Máy chủ từ chối |
| 15 | Người của đơn vị khác tra UID | Không thấy dữ liệu |

## 7. Kết quả chạy
| | |
|---|---|
| Ngày chạy | Chưa chạy |
| Bản code (commit) | Chưa có |
| Test tự động | Chưa có |
| Tiêu chí lên mức | Chưa chọn |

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

---

# Đặc tả để duyệt

## 10. Câu hỏi

| # | Câu hỏi | Tạm dùng khi chưa trả lời | Trạng thái | Cần trước |
|---|---|---|---|---|
| Q1 | Nhà sản xuất hay nhà phân phối? | — | **Đã chốt 27/12/2026: nhà phân phối** | — |
| Q2 | Ai giữ khóa ký VC, ký ở đâu? | Dịch vụ ký riêng; không lưu khóa trong open-ketoan | Trả lời sau | Đợt 3 |
| Q3 | Một UID ứng với hộp hay thùng? | Một UID = một đơn vị tính gốc; chưa hỗ trợ thùng chứa nhiều hộp | Trả lời sau | Viết mã đợt 1 |
| Q4 | Một sổ ứng với một doanh nghiệp trên Trace3? | Có; pháp nhân thuộc sổ, không suy từ `tenant_id` | Trả lời sau | Đợt 3 |
| Q5 | Nhà phân phối có được gửi sự kiện nhận, giao hàng cho UID của hãng khác không? Tài liệu đã đọc chưa thấy đường nào. | Không gửi | Hỏi VnChain | Không chặn đợt 1, 2 |
| Q6 | Hàng nhập về có sẵn UID không, tem có dạng gì? | Hỗ trợ liên kết GS1 dạng `/01/{gtin}/21/{sê-ri}`, có hoặc không có `/10/{lô}` | Trả lời sau (cần ảnh tem mẫu) | Viết mã đợt 1 |
| Q7 | Doanh nghiệp có hàng nhãn riêng với GCP đứng tên mình không? | Không, nên chưa làm đợt 3 | Trả lời sau | Đợt 3 |
| Q8 | Bộ phận nào nghiệm thu, nâng tiêu chí trụ cột nào? | Kho nghiệm thu; chọn tiêu chí ở màn HT10 | Cần trả lời | Chốt phiếu |
| Q9 | Quét UID là bắt buộc hay tùy chọn khi nhập, xuất? | Tùy chọn; chỉ báo số còn thiếu | Cần trả lời | Đợt 2 |

## 11. Luật nghiệp vụ và quyền

| Mã | Luật |
|---|---|
| TR-01 | Không tự sinh UID. UID đến từ tem của nhà sản xuất, hoặc do VNUID cấp ở đợt 3. |
| TR-02 | Trong một đơn vị, cặp GTIN và số sê-ri là duy nhất. |
| TR-03 | Một UID chỉ ở một trạng thái và một kho tại một thời điểm. |
| TR-04 | Số UID của dòng phiếu không vượt số lượng dòng, tính theo đơn vị tính gốc. |
| TR-05 | GTIN lưu dạng chữ, giữ số 0 ở đầu, đúng số kiểm tra. Số sê-ri và số lô phân biệt chữ hoa, chữ thường. |
| TR-06 | Không xóa lần quét. Sửa sai bằng bước đảo có lý do. |
| TR-07 | Đọc được tem không chứng minh hàng thật. Màn hình không hiện chữ "đã xác thực". |
| TR-08 | Số tồn lấy từ phân hệ kho; UID không làm tăng giảm tồn. |

| Quyền (đề xuất) | Vai trò gợi ý |
|---|---|
| `trace3:uid-quet` | Thủ kho, theo kho được giao |
| `trace3:uid-dao` | Trưởng kho |
| `trace3:gtin-sua` | Quản lý danh mục hàng |
| `trace3:tra-cuu-xem` | Kho, kiểm soát chất lượng, kế toán |

**Trạng thái UID:** Trong kho → Đã xuất → Trong kho (khi khách trả). Phiếu nhập bị hủy: Trong kho → Đã hủy nhận.

## 12. Thiết kế kỹ thuật

**Bảng riêng của module** (schema `mod_trace3`, có `tenant_id`, RLS bắt buộc):

| Bảng | Nội dung |
|---|---|
| `item_gtins` | `item_id`, GTIN, ngày hiệu lực |
| `uids` | GTIN, số sê-ri, `item_id`, lô, kho, trạng thái, `seri_item_id` nếu dùng sê-ri lõi |
| `uid_events` | Bước nhận, xuất, trả, đảo; mã phiếu, dòng phiếu, người làm, thời điểm; chỉ thêm |

**Đồng bộ với phiếu bị hủy hoặc sửa:** nghe sự kiện của phân hệ kho nếu có. Nếu chưa có sự kiện phù hợp thì ghi khoảng trống và đối chiếu khi mở màn; không sửa phân hệ kho trong PR này.

### Bản đồ năng lực

Lõi đang ghim: OpenSilk 0.9.16. Tra thư viện trả `INDEX_STALE` (chỉ mục gần nhất 0.9.9). Mới đọc mã tại đúng tag cho hợp đồng `item-serial`; các dòng khác phải kiểm lại trước khi viết mã. Tra Business Silk theo ba ý định liên quan: `NOT_FOUND`.

| Nhu cầu | Năng lực | Quyết định |
|---|---|---|
| Định danh từng đơn vị, chống xuất hai lần | `core/item-serials` | ADAPT, chờ kiểm chứng module gọi được và giữ chữ hoa, chữ thường; nếu không, ghi khoảng trống lõi |
| Chống trùng, giao dịch, quyền | `actions.idempotency`, `data.tenant-tx`, `actions.runtime` | REUSE |
| Đọc hàng, lô, tồn, lô trên phiếu | View `bizcity_read` (`items`, `item_codes`, `lot_on_hand`, `document_lots`) | REUSE |
| Ô quét mã | Cách quét ở biên bản kiểm kê (NT-KHO-017) | Kiểm lại phần dùng chung trước khi làm |
| Danh sách, form, chữ | `@ketoan/ui-kit`, khuôn MH11, `useT` | REUSE |
| Tách mã GS1, đối chiếu UID với phiếu | Chưa tìm thấy | C (nghiệp vụ của app) |

### Đợt 3: hàng nhãn riêng (chỉ làm nếu Q7 là "có")

- **Luồng:** kết nối Trace3 → cấp UID cho lô → gửi dữ liệu sản phẩm → kích hoạt từng UID → gửi sự kiện của lô → đối soát.
- **Cấp UID là vĩnh viễn**, không trả lại và không dùng lại.
- **Gửi lại** phải giữ nguyên nội dung và mã chống trùng. "Đã tiếp nhận" không có nghĩa VNUID đã xác nhận.
- **Khóa API** giữ bằng `platform.secrets`. Khóa ký không lưu trong open-ketoan.
- **Tốc độ:** 60 lần gọi/phút cho mỗi khóa, mỗi UID một lần kích hoạt, nên 1.000 UID cần ít nhất khoảng 17 phút.
- **Rủi ro:** tài liệu ghi luồng gửi theo lô có thể chưa bật. Ba quyền `product-data:write`, `product-keys:write`, `events:write` không thấy trong form tạo khóa đã xem. Phải hỏi VnChain.
- Đợt này cần phiếu riêng với ví dụ số và ca lệch chuẩn riêng.

## 13. Các đợt làm

| Đợt | Kết quả dùng được | Điều kiện bắt đầu |
|---|---|---|
| 1 | Ghép GTIN, quét UID khi nhập, tra UID → lô → phiếu nhập | Chốt phiếu; Q3, Q6 |
| 2 | Quét khi xuất và khi khách trả, tra cứu thu hồi theo lô | Đợt 1 xong; Q9 |
| 3 | Cấp UID và gửi dữ liệu cho hàng nhãn riêng | Q7 là "có"; Q2, Q4; VnChain bật luồng gửi |

Mỗi đợt là một PR riêng, giữ chỗ trong `CLAIMS.md` trước khi viết mã.

**Điều kiện đạt (đợt 1 và 2):** ví dụ mục 4–5 ra đúng số; các ca ở mục 6 đạt theo đợt tương ứng; có test quét lặp, hai người cùng xuất, sai quyền, khác đơn vị; có test xác nhận tồn kho và sổ cái không đổi.

**Chưa kiểm chứng:** chưa có ảnh tem thật nào của hàng nhập, và chưa gọi API Trace3 lần nào.
