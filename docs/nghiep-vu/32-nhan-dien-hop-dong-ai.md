<!-- [2026-12-02 11:00 AM Nguyễn Văn Thủy] HD — tài liệu 32: nhận diện hợp đồng từ bản scan bằng AI (đóng góp) -->
# 32 — Nhận diện hợp đồng từ bản scan bằng AI

Mục tiêu: người dùng tải bản scan / ảnh / PDF hợp đồng. AI đọc và trả về **một JSON chuẩn**. Người dùng xem lại trong hộp thoại, chọn phần nào áp vào hợp đồng, rồi mới **Ghi** — AI không bao giờ tự ghi.
Nhà cung cấp AI đổi được (Claude, OpenAI, Gemini, máy chủ nội bộ có API kiểu OpenAI). Khoá API được mã hoá. Mỗi lượt nhận diện ghi nhật ký JSONL.

## 1. Đã đọc 6 bản scan mẫu (42 trang, đều là ảnh, không có lớp chữ)

| Tệp | Là gì | Điểm khó |
|---|---|---|
| hopdongthuenha (10 tr) | Hợp đồng thuê quyền sử dụng đất và tài sản gắn liền với đất. Bên cho thuê là cá nhân, bên thuê là chi nhánh TGS Vĩnh Phúc | Không có số hợp đồng. Ngày ký khác ngày bắt đầu thuê. Giá thuê **3 giai đoạn**. Kỳ thanh toán 6 tháng, kỳ đầu 66 tr. Thuế cho thuê theo ngưỡng 1 tỷ/năm, bên thuê nộp thay. Lãi chậm trả theo lãi suất Agribank. Phạt theo công thức. Thông tin thửa đất / GCN. Có điểm chỉ. Số liệu lệch: 136,1 / 136 m², 27/07 / 25/07/2037 |
| banscan2 (4 tr) | **Thông báo** chương trình trưng bày sữa bột Q4 của 3A (Abbott). Là phần không tách rời của hợp đồng mua bán nhưng không nêu số hợp đồng đó | Mức 36 lon, chia theo nhãn. Bảng chấm điểm có ngưỡng. Tỉ lệ thưởng theo điểm. Quy đổi lon 380 g. Lịch đối soát ngày 05–08, 13, 16, 20, 22. TGS xuất hoá đơn, NCC cấn trừ công nợ |
| banscan3 (3 tr) | Thông báo trưng bày sữa nước / standee (3A) | 3 chương trình a/b/c, mỗi chương trình có nhiều mức. Thưởng theo tháng × cửa hàng. Danh sách cửa hàng đính kèm không có |
| banscan4 (7 tr) | **Mẫu** hợp đồng phân phối VietCos, chưa điền | Bên B trống. Ký quỹ theo %, hạn mức nợ theo khoảng % (130–180%). Thanh toán 50/50 theo ngày. Năm tài khoá âm lịch. Có ghi tay sửa điều khoản |
| banscan5 (12 tr) | Hợp đồng bán hàng (đại lý / phân phối) nước giặt Mompa của KIDSCOM + 3 phụ lục | Một bộ dùng 3 mã loại. Bảng giá gồm VAT + giá bán lẻ + khuyến mại mua X tặng Y. Chỉ tiêu 500 thùng/tháng. Hạn mức nợ có điều kiện, có nợ cố định. Quà hiện vật theo bậc thùng/quý. Nhiều ghi tay đàm phán (30 → 45 ngày) |
| banscan6 (6 tr) | Phụ lục 02 (chính sách chiết khấu) + Phụ lục 03 (bảng giá 39 dòng có mã EAN) của Hùng Cường | Chiết khấu 2 tầng nối tiếp theo nhóm hàng. Hỗ trợ PG theo lon / thùng. Hỗ trợ phi tiền (livestream, KOL, PG, POSM, sampling). Mã EAN trùng ở 2 dòng, ĐVT lẫn lộn |

**Kết luận:** văn bản thực tế rất đa dạng. Nhiều bản không phải hợp đồng đầy đủ: có thông báo chương trình, có phụ lục rời, có mẫu chưa điền, có bản đang đàm phán với ghi tay. Hai điều không đổi:
1. AI phải trả về **cùng một khung JSON** để phần mềm xử lý được.
2. Thông tin không có ô cố định thì **vẫn phải giữ lại** (JSON chi tiết) — không được bỏ.

## 2. Đối chiếu với hệ thống hiện có

| Thông tin trong văn bản | Hiện có | Cách làm |
|---|---|---|
| Loại, số, tên, ngày ký, hiệu lực, giá trị, gồm/chưa thuế, mô tả | Có (hợp đồng) | AI điền thẳng |
| Bên đối tác: tên, MST, địa chỉ, tài khoản | Có ở Đối tượng (NCC / KH) | Tìm NCC theo MST, rồi theo tên. Không thấy thì đề xuất tạo mới (người dùng bấm) |
| Đơn vị ký phía TGS (chi nhánh, mã số chi nhánh) | Có (Đơn vị ký, cây đơn vị) | Khớp theo MST chi nhánh (0106933743-002 …) |
| Người ký, chức danh, giấy uỷ quyền | Có một phần (người ký bên bán / mua) | Ô cố định + chi tiết JSON |
| Đặt cọc, tự gia hạn, báo trước, đổi trả, phạt, lãi chậm trả, hạn thanh toán | Có | AI điền. Phạt / lãi theo công thức → giữ chữ ở điều khoản |
| Trường riêng theo loại (địa điểm thuê, diện tích …) | Có (custom, chữ) | Điền theo nhãn trường của loại |
| Điều khoản (Điều 1…n) | Có (điều khoản bổ sung) | Mỗi điều = tiêu đề + tóm tắt |
| Bảng giá (mã, tên, ĐVT, giá) | Có (bảng giá theo hợp đồng) | Khớp mã hàng theo mã / EAN / tên. Dòng không khớp → để người dùng chọn |
| Chiết khấu, bậc thang, thưởng doanh số, khuyến mại mua X tặng Y, hạn mức nợ | Có (13 loại chính sách JSON) | Đề xuất chính sách **nháp** để người dùng duyệt |
| Kỳ thanh toán, giá theo giai đoạn (thuê nhà) | Có (kỳ thanh toán) | Đề xuất lịch kỳ |
| Chi tiết tài sản thuê (GCN, thửa, tờ, diện tích theo GCN / thuê, mặt tiền) | **Chưa có** | Lưu JSON chi tiết |
| CCCD, năm sinh, HKTT của cá nhân | **Chưa có** | Lưu JSON chi tiết (che bớt số trong nhật ký) |
| Chương trình trưng bày (mức, bảng điểm, tỉ lệ thưởng, ảnh bằng chứng, lịch đối soát) | **Chưa có** dạng cấu trúc | Lưu JSON chi tiết. Đề xuất điều khoản. Bản sau tính tự động |
| Hỗ trợ phi tiền (livestream, KOL, PG, POSM, sampling) | **Chưa có** | Lưu JSON chi tiết |
| Ghi tay, chữ ký, dấu, trang thiếu, số liệu lệch | **Chưa có** | Lưu JSON chi tiết + cảnh báo ở hộp xem lại |
| Hợp đồng gốc của phụ lục / thông báo | Có (phụ lục), thiếu liên kết "văn bản rời" | Ô "Thuộc hợp đồng" để chọn tay |
| Cấu hình AI, khoá API, nhật ký nhận diện, mẫu học | **Chưa có** | Làm mới (mục 3) |

## 3. Thiết kế

### 3.1 Lớp AI dùng chung (không gắn chặt một hãng)
- Thư mục `apps/api/src/phan-he/mua-hang/ai/` (route ở `ai-routes.ts`, màn HT21 đăng ký ở `man-hinh-ai.ts`).
- **Nhà cung cấp** (đổi ở trang cấu hình):
  - `anthropic` — Claude, đọc thẳng PDF và ảnh;
  - `openai` — kiểu OpenAI: OpenAI, Gemini, máy chủ nội bộ. Gửi ảnh từng trang; PDF scan cần chuyển trang thành ảnh, bản này chưa làm.
- Mỗi hãng một bộ chuyển đổi nhỏ, cùng một đầu vào (tệp + câu lệnh) và cùng một đầu ra (chữ JSON + số token).
- **Khoá API** lưu mã hoá bằng kho bí mật của nền (`BIZCITY_SECRETS_KEY`). Giao diện chỉ thấy "đã đặt / chưa đặt", không bao giờ thấy khoá.
- Cấu hình thường (hãng, mô hình, địa chỉ API, bật/tắt, giới hạn) lưu một dòng JSON trong bảng `ai_cau_hinh`.

### 3.2 Khung JSON chuẩn `hop_dong_ai@1`
- Mỗi giá trị quan trọng đi kèm `trang`, `nguon` (`in` | `viet_tay` | `dau`) và `tin_cay` (0–1). AI **không đoán**: không đọc rõ thì để `null` và ghi vào `canh_bao`.
- Các khối:
  - `van_ban`: loại văn bản, tiêu đề nguyên văn, số, ngày, nơi;
  - `cac_ben[]`: vai trò, loại, tên, MST / CCCD, địa chỉ, tài khoản, đại diện, uỷ quyền;
  - `hieu_luc`: từ, đến, thời hạn, gia hạn, báo trước;
  - `gia_tri`: số tiền, gồm/chưa thuế, đặt cọc;
  - `thanh_toan`: chu kỳ, lịch kỳ, hạn trả, hình thức, hồ sơ;
  - `bang_gia[]`, `gia_theo_giai_doan[]`;
  - `chinh_sach[]`: chiết khấu, thưởng, khuyến mại, hạn mức, kèm `loai_chinh_sach_de_xuat`;
  - `chuong_trinh[]`: trưng bày, marketing;
  - `tai_san_thue`, `giao_hang`, `che_tai`;
  - `dieu_khoan[]`: số, tiêu đề, tóm tắt;
  - `phu_luc[]`, `ghi_tay[]`, `chu_ky_dau`, `canh_bao[]`;
  - `khac` (mở, cho thứ chưa lường trước).

### 3.3 Luồng
1. Hợp đồng › **Nhận diện từ bản scan** → chọn tệp (PDF / ảnh, ≤ 20 MB, ≤ 100 trang) → **Nhận diện**.
2. Máy chủ:
   - tính băm SHA-256 của tệp. Tệp đã nhận diện trước đó thì dùng lại kết quả, **không gọi AI lần hai**;
   - gửi AI kèm câu lệnh chuẩn + **mẫu học** khớp NCC / loại văn bản;
   - kiểm JSON bằng zod; JSON hỏng thì hỏi lại AI một lần;
   - ghi nhật ký JSONL.
3. **Hộp xem lại** (không phải ghi ngay):
   - mỗi nhóm thông tin có ô tích **Áp vào**, độ tin cậy, trang nguồn, cảnh báo lệch số liệu;
   - đối tác đã khớp hoặc nút **Tạo NCC**;
   - bảng giá / chính sách đề xuất kèm số dòng khớp mã hàng.
4. **Điền vào hợp đồng** → điền form (chưa Ghi). Thông tin không có ô cố định vào `chiTietScan` (JSON) của hợp đồng, xem được ở trang hợp đồng.
5. Người dùng **Ghi**:
   - tệp scan đính kèm vào hợp đồng;
   - nhật ký ghi lại "đã áp vào hợp đồng X";
   - bảng giá và chính sách nháp lập sau khi hợp đồng có số (GĐ2).

### 3.4 Nhật ký nhận diện — JSONL
- Luồng `ai-nhan-dien`, chia tệp theo tháng (dùng `appendRunLog` của nền).
- Mỗi lượt ghi: ai, lúc nào, tên tệp, băm, số trang, hãng / mô hình, token vào / ra, thời gian, trạng thái, JSON kết quả, đã áp vào hợp đồng nào.
- Số CCCD trong nhật ký được che bớt.
- Trang **Lịch sử nhận diện**: lọc theo ngày / người / trạng thái, xem JSON, mở lại hộp xem lại.

### 3.5 Mẫu học (lần sau gặp là biết)
- Bảng `ai_mau_hoc`, mỗi dòng một mẫu:
  - phạm vi: NCC / loại văn bản / từ khoá tiêu đề;
  - `goi_y` dạng chữ, vd "Thông báo của 3A là chương trình trưng bày, ghi vào chương_trình";
  - `sua_lai`: các cặp {trường, AI đọc, đúng là}, lấy từ lần người dùng sửa trong hộp xem lại;
  - bật/tắt.
- Khi nhận diện, phần mềm lấy tối đa 5 mẫu khớp và đưa vào câu lệnh.
- Trong hộp xem lại có nút **Lưu thành mẫu học**: tự gom các ô người dùng đã sửa.
- Khai / sửa / tắt mẫu ở trang cấu hình AI (thẻ Mẫu học).

### 3.6 An toàn dữ liệu
- Bật / tắt AI theo đơn vị. Tắt thì nút nhận diện báo "chưa bật". Chỉ người có quyền mới nhận diện / cấu hình.
- Chỉ gửi tệp người dùng chọn, không gửi dữ liệu khác của hệ thống. Gửi theo lệnh bấm, không tự động.
- Giới hạn lượt / tháng và dung lượng tệp. Đếm token để biết chi phí.
- Kết quả AI chỉ là **đề xuất**: phải qua hộp xem lại và Ghi, theo đúng quy trình duyệt hợp đồng.
- Lỗi của hãng AI (khoá sai, hết hạn mức, quá thời gian) báo rõ, không làm hỏng form đang nhập.

### 3.7 Quyền, màn
- **HT21 Cấu hình AI** (Hệ thống): thẻ Kết nối, Mẫu học, Lịch sử nhận diện.
- Quyền `ai:cau-hinh` (chủ đơn vị, kế toán trưởng) và `ai:nhan-dien` (kế toán, mua hàng).

## 4. Giai đoạn

| GĐ | Nội dung |
|---|---|
| 1 | Lớp AI + cấu hình + khoá mã hoá + thử kết nối; nhận diện hợp đồng → hộp xem lại → điền form + JSON chi tiết; nhật ký JSONL + trang lịch sử; mẫu học (khai tay + lưu từ hộp xem lại) |
| 2 | Từ kết quả lập: bảng giá (khớp mã hàng), chính sách nháp, lịch kỳ thanh toán, tạo NCC; phụ lục / thông báo rời gắn vào hợp đồng gốc |
| 3 | Văn bản khác: hoá đơn NCC, biên bản đối chiếu; tính tự động chương trình trưng bày theo bảng điểm |

## 5. GĐ2 đã làm (02/12/2026)

<!-- [2026-12-02 05:00 PM Nguyễn Văn Thủy] HD — tài liệu 32 GĐ2 (đóng góp) -->

| Việc | Cách làm | Theo sổ chứng từ |
|---|---|---|
| Lập bảng giá | LapTuScan → `saveSupplierProducts` (gắn contractCode, partnerCode); mã hàng khớp theo mã vạch / mã / tên ở máy chủ; giá gồm thuế quy chưa thuế | bảng giá hợp đồng như khai tay |
| Chính sách nháp | `savePolicy` với `isActive: false`, rule JSON sửa được trước khi ghi | `pricing.policy` qua trigger sẵn có |
| Lịch kỳ thanh toán | giá theo giai đoạn × số tháng mỗi kỳ, hạn = đầu kỳ + hạn − 1; hoặc lịch ghi trên văn bản. Kỳ đã trả giữ, kỳ chờ trả thay | `contract_schedules` |
| Tạo đối tác | hộp Tạo đối tác điền sẵn từ bên `doi_tac`, mã gợi ý `next-code`; MST trùng máy chủ chặn | danh mục đối tác |
| Gắn văn bản rời | `POST /api/v1/ai/hop-dong/gan` → `extra.aiPhuLuc[]` (tối đa 30, không gắn hai lần, chặn hợp đồng huỷ / thanh lý); tệp scan → `document_attachments` của hợp đồng, nhóm theo loại văn bản (thêm nhóm `thong_bao`) | tệp đính kèm chứng từ |
| Phụ lục scan → phụ lục nháp | gắn phụ lục vào hợp đồng **đang hiệu lực**: đối chiếu hiệu lực đến, giá trị (quy chưa thuế), hạn thanh toán, đặt cọc, giao hàng, đổi trả, phạt, lãi chậm trả, điều khoản với hợp đồng; trường khác giá trị hiện có → `saveAppendix` (nháp, lý do ghi số / ngày văn bản). Hợp đồng nháp → không lập, báo sửa thẳng | `contract.appendix` + liên kết adjusts → hợp đồng (trigger 0188); duyệt như phụ lục lập tay |
| Dữ liệu huấn luyện | ô người dùng sửa so với AI đọc ghi vào dòng `ap-dung` của JSONL; `GET /api/v1/ai/mau-hoc/goi-y` gom theo MST × loại văn bản; HT21 thẻ Mẫu học: Tạo mẫu học / Cập nhật mẫu một bấm | — |

Test: `apps/api/test/ai-nhan-dien.test.ts` (12 ca, thêm gắn vào hợp đồng nháp / đang hiệu lực, phụ lục vào sổ chứng từ, gợi ý mẫu học).
