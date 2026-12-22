# 66. Prompt thiết kế lại khung ERP (dán nguyên văn cho ChatGPT)

> Cách dùng: copy toàn bộ tệp này vào ChatGPT (một tin nhắn). Phần cuối có danh sách đầu ra cần có.
> Số liệu lấy từ quét mã nguồn ngày 22/12/2026, nhánh main.

---

## 0. Vai trò của bạn

Bạn là kiến trúc sư phần mềm ERP cho chuỗi bán lẻ ở Việt Nam, am hiểu chế độ kế toán Việt Nam (TT200 / TT133), phân quyền doanh nghiệp, và mô hình chứng từ (document-centric ERP).

Nhiệm vụ: đọc hiện trạng bên dưới, rồi **thiết kế khung tổng thể** để hệ thống trở thành một ERP đúng nghĩa: các phân hệ nghiệp vụ là chính, kế toán chỉ là bước ghi sổ cuối cùng. Thiết kế phải chuyển đổi dần từ hiện trạng, **không đập đi làm lại**.

Viết bằng tiếng Việt, dùng thuật ngữ kế toán / quản trị chuẩn, câu ngắn, có bảng khi so sánh.

---

## 1. Bối cảnh doanh nghiệp

- Chuỗi bán lẻ sữa và hàng mẹ bé, khoảng 500 cửa hàng, nhiều chi nhánh tỉnh / vùng, một công ty mẹ. Có cửa hàng bán online (Shopee, kênh riêng).
- Đang chạy phần mềm cũ **HTsoft BizMan.NET** (WinForms, SQL Server) nhiều năm. ERP mới (web) được xây để thay dần, học theo cách chia phân hệ và phân quyền của HTsoft nhưng hiện đại hơn.
- Người dùng: thu ngân cửa hàng (hàng nghìn), quản lý kinh doanh / giám đốc chi nhánh, mua hàng, kho, kế toán phần hành, kiểm soát, ban giám đốc, IT.
- Công nghệ ERP mới: TypeScript, Fastify (API), React (web), PostgreSQL. Mã chia hai lớp:
  - **Phân hệ lõi** trong `apps/api/src/phan-he/*` + `apps/web/src/phan-he/*`: kế toán, mua hàng, kho, quỹ, tài sản, thuế, bán hàng, hệ thống.
  - **Module gắn thêm** trong `modules/*` (có manifest `bizcity.module.json`, gọi lõi qua cổng): pos, phieu-ban, nhan-su, loyalty, voucher, de-nghi-dieu-chuyen, xuat-dieu-chinh, hoa-don-dien-tu, doi-soat-qr, phan-quyen, tra-cuu, thiet-lap…
- Sổ cái kế toán đã có nguyên tắc tốt: chỉ thêm không sửa, Nợ = Có kiểm ở CSDL, sửa = bút toán đảo + bút toán mới, khoá sổ theo kỳ tháng.

---

## 2. Ý của chủ dự án (yêu cầu gốc, phải bám)

1. **ERP trước, kế toán sau.** Kế toán chỉ là một phần nhỏ. Nhân viên kinh doanh, kho, mua hàng không quan tâm tài khoản kế toán; họ cần thấy **việc cần làm của mình** khi đăng nhập, để quy trách nhiệm.
2. **Chứng từ (document) là trung tâm của từng phân hệ.** Mọi danh sách chứng từ phải lấy từ một sổ chứng từ chung. Kế toán chỉ là bước **ghi sổ cuối**.
3. **Chứng từ bán hàng trong ngày không ghi sổ ngay.** Cần **chốt sổ theo ngày**: hết ngày (hoặc hết ca) mới đưa vào sổ kế toán, để giảm sai sót và tránh đảo đi đảo lại. Trước khi chốt phải **kiểm tra (validate) chứng từ lỗi**, giao lỗi cho đúng người xử lý, quy trách nhiệm, dần dần làm sạch dữ liệu.
4. **Truy vết xuyên suốt**: từ chứng từ, xem được ai lập, ai sửa, ai duyệt, ai chốt, ai ghi sổ, ở chi nhánh nào, lúc nào; nhân sự tham gia xuyên suốt hệ thống.
5. **Báo cáo theo phân hệ.** Mỗi phân hệ phải có báo cáo nghiệp vụ của mình (như HTsoft: mỗi tab có nút Báo cáo riêng). Không dồn hết vào phân hệ kế toán.
6. **Phân quyền là trung tâm khai báo — ĐÃ CHỐT 22/12 (mục 2b).** Quyền khai ở MỘT nơi, bằng JSON, mã tiếng Anh, nhãn tiếng Việt: module → nhóm → quyền (+ vòng đời chứng từ của nhóm). Màn, đường dẫn, menu là code của module (route API, route / màn giao diện), không nằm trong tệp quyền.
7. **Khai trước, code sau, cổng quét chặn.** Mỗi tính năng: viết MD mô tả → khai quyền vào tệp quyền → code route gắn đúng mã quyền. Cổng quét toàn bộ route mỗi lần đẩy: dùng mã chưa khai, khai mà không dùng, mã tiếng Việt → chặn. Khai sai thì người làm tính năng sửa; git giữ vết, cả team cùng thấy.
8. **Các module khác lấy quyền qua API người dùng** của phân quyền (quyền + phạm vi chi nhánh / kho), từ đó dựng **không gian làm việc** của từng người: làm ở chi nhánh nào, thấy màn nào, việc gì.
9. Giao diện gọn, ít chữ, ít cảnh báo; giống thói quen phần mềm cũ để người dùng không sợ.
10. Học HTsoft cách chia phân hệ và chia nhân sự theo vai, đồng thời bổ sung tính năng còn thiếu so với HTsoft.

## 2b. Kiến trúc phân quyền đã chốt (22/12/2026) — mọi đề xuất phải giữ

| Lớp | Ở đâu | Chứa gì |
|---|---|---|
| Khai báo quyền | `modules/phan-quyen/permissions/<module>.json` | module → groups[] → permissions[] { key `<module>:<resource>-<action>` tiếng Anh, action, label tiếng Việt, risk, roles, impliedBy } + `workflow` của nhóm (vòng đời chứng từ: states, transitions gác bằng mã quyền) |
| Route API | code phân hệ / module | `requirePermission(perm('kho:transfer-approve'))`, action `permission: '…'`; lệnh dùng chung của lõi gác ở `route-guards.ts` |
| Màn giao diện | `apps/web/src/screens/<nhóm menu>.ts` | đường dẫn, mã màn, chỗ trên menu, `actions` → mã quyền gác nút; trang gọi `useScreenActions(id)` |
| Quyền của người dùng | CSDL | vai trò (hệ thống / của đơn vị) → luật Cho / Cấm theo mã quyền, theo chi nhánh; `GET /api/v1/auth/me` |
| Cổng | `npm run kiem:quyen` (hook pre-push) | P1 khuôn + tiếng Anh · P2 trùng · P3 vòng đời · P4 manifest là bản sinh · P5/P6 route, màn dùng mã chưa khai · P7 quyền mồ côi · P8 người phụ trách, ký duyệt |

Hướng dẫn đầy đủ: `docs/standard/phan-quyen/DANG-KY-CHUC-NANG.md`.

---

## 3. Hiện trạng ERP mới (sự lộn xộn, có số liệu)

### 3.1 Thanh menu trái đang bố trí theo kiểu phần mềm kế toán

16 nhóm: Tra cứu · Tiền mặt · Tiền gửi · Mua hàng · Bán hàng · Kho · Công cụ dụng cụ · Tài sản cố định · Nhân sự · Thuế · Tổng hợp · Ngân sách · Phân tích tài chính · Danh mục · Số dư ban đầu · Phần riêng.

Thứ tự và cách gọi bám phần mềm kế toán thuần, không bám luồng công việc của cửa hàng / kho / mua hàng.

### 3.2 Chức năng dồn về kế toán

Kiểm kê khai báo quyền (bản kiểm kê cũ, đã thay bằng `modules/phan-quyen/permissions/`): **236 đường dẫn menu, 612 thao tác**. Theo phân hệ:

| Phân hệ | Chức năng | Thao tác | Ghi chú |
|---|---|---|---|
| Kế toán | 77 | 197 | Gồm cả công nợ khách / NCC, sổ nhật ký bán hàng, tổng hợp tồn kho, sổ chi tiết vật tư, sổ nhật ký mua hàng |
| Mua hàng | 40 | 90 | Lớn nhất phía nghiệp vụ |
| Hệ thống | 37 | 60 | Gồm toàn bộ danh mục |
| Nhân sự (module) | 18 | 69 | |
| Quỹ | 17 | 53 | Mã chức năng vẫn là ACC51, ACC52… (mã kế toán) |
| Tài sản | 12 | 23 | |
| Kho | 11 | 40 | Báo cáo tồn theo lô lại xếp vào nhóm "Báo cáo mua hàng" |
| Thuế | 11 | 31 | |
| Bán hàng | **9** | 32 | Chỉ: bán hàng, trả lại, 6 báo cáo |
| POS (module) | **0** | 0 | Có **~15 màn** (bán lẻ máy POS, đơn bán, trả hàng, sổ ca, khuyến mại, kênh bán, đơn online, hoá đơn chờ phát hành, cảnh báo cửa hàng…) nhưng **chưa khai vào phân quyền** |
| phieu-ban, voucher (module) | 0 | 0 | Có màn nhưng chưa khai |
| loyalty, đề nghị điều chuyển, xuất điều chỉnh, HĐĐT, đối soát QR | 1 mỗi cái | 2–6 | |

Nhóm trong phân hệ kế toán vẫn đánh số kiểu sổ sách: "1. Chứng từ và định khoản", "2. Báo cáo và sổ kế toán", "3. Công nợ", "6. Tài sản cố định, CCDC", "8. Danh mục", "9. Tiện ích".

### 3.3 Một màn hình phải khai ở 5–7 nơi

Để một màn mới hiện đúng và có quyền, hiện phải sửa:

1. `permissions[]` trong manifest phân hệ (`bizcity.module.json`): tên quyền + vai trò mặc định.
2. Sổ đăng ký màn (`dangKyManHinh` trong `man-hinh-*.ts` ở API) **hoặc** khai trong JSON manifest (module): màn × thao tác × quyền.
3. `menu.ts` của phân hệ phía web: tên, mã, đường dẫn, quyền xem.
4. `menu-gon.ts`: màn nằm ở nhóm nào, mục nào, là thẻ hay báo cáo.
5. `ten-man.ts` + từ điển i18n: tên hiển thị.
6. `kiem-ke.json` (sinh bằng script) + `ngoai-le.json`.
7. Bảng mã chức năng TGS (`tgs-ma-chuc-nang.json`, 349 mã, 28 nhóm, chuyển từ bảng phân quyền Excel cũ) để đối chiếu với HTsoft.

Có hai kiểu khai song song (TS và JSON: 76 khai bằng TS, 161 khai bằng JSON), màn không có trên menu (28), màn chỉ có quyền menu (21). Không có một nơi duy nhất trả lời "hệ thống có những chức năng gì, ai phụ trách, trạng thái ra sao".

### 3.4 Sổ chứng từ chung mới phủ một phần

Đã có bảng `business_documents` (đầu phiếu chung: doc_ref, module, doc_type, số, ngày, chi nhánh, đối tượng, tổng tiền, trạng thái, phiên bản) + `document_versions` + `document_links`, đồng bộ bằng trigger từ bảng nguồn.

Trigger hiện có cho: phiếu mua hàng, hoá đơn NCC, ghép mã hàng NCC, phiếu kho (nhập / xuất / chuyển / kiểm kê), hợp đồng + phụ lục + áp dụng hợp đồng, chính sách mua, đề nghị thanh toán, đối trừ công nợ, sự kiện tài sản.

**Chưa vào sổ chứng từ chung:** đơn bán POS, phiếu trả hàng POS, phiếu bán nhập tay, đơn đặt hàng bán, phiếu thu / chi / báo có / báo nợ, bảng lương, voucher, điểm thành viên, xuất điều chỉnh. Vì vậy danh sách chứng từ mỗi màn vẫn đọc từ bảng riêng của phân hệ, không thống nhất.

### 3.5 Bán hàng ghi sổ ngay, công nợ khách phụ thuộc kế toán

- Module POS: tạo đơn bán → **nộp chứng từ `sale` vào sổ kế toán ngay trong cùng giao dịch** (`ctx.port(LEDGER).submit`); lỗi định khoản thì không lưu được đơn. Huỷ đơn = đảo bút toán. Chuyển đơn sang dải không hoá đơn cũng nộp lại sổ.
- Phiếu bán nhập tay: duyệt là nộp sổ.
- **Số nợ của khách** ở POS đọc từ số dư TK 131 trên sổ cái, không có sổ công nợ nghiệp vụ riêng.
- Đã có hàng đợi "Chứng từ chờ vào sổ" (ACC14) và cơ chế lưu lỗi, nhưng chưa có bước **chốt ngày** đứng trước ghi sổ.

Hệ quả: mọi lỗi nghiệp vụ bán lẻ (sai giá, sai khuyến mại, sai kho, thiếu hoá đơn) đổ thẳng xuống sổ kế toán, kế toán phải đảo / điều chỉnh liên tục; áp lực dồn lên kế toán dù nhiều phân hệ còn chưa móc nối đúng.

### 3.6 Phân quyền hiện tại

- Vai trò hệ thống (7) + vai trò của đơn vị tự tạo (vai trò nền + luật Cho / Cấm từng quyền).
- Gán vai trò: người × vai trò × phạm vi (toàn đơn vị / chi nhánh / kho / nút cơ cấu tổ chức) × hiệu lực từ – đến × lý do; thu hồi có lý do, không xoá.
- Quyền dạng `phân-hệ:hành-động`; sổ đăng ký màn ánh xạ màn × thao tác (Xem, Thêm, Sửa, Huỷ, Duyệt, In, Xuất) → quyền; quyền gốc của lõi "kéo theo" quyền chi tiết để người cũ không mất quyền.
- Có thêm khái niệm "ghế" (một lượt gán vai trò ở một phạm vi) và "chi nhánh làm việc" đang chọn; người dùng thấy rối, đã đơn giản hoá còn chọn chi nhánh.
- Màn quản lý người dùng HT12 đã gọn: tài khoản, vai trò, nhật ký, quyền nhạy cảm.

### 3.7 Việc cần làm

Có trang Tổng quan, "Việc hôm nay", thanh việc mép phải, Trợ lý cảnh báo. Nhưng việc đang **xoay quanh kế toán** (phiếu chờ vào sổ, phiếu lỗi chặn ghi sổ, công nợ quá hạn). Chưa có không gian làm việc theo vai trò (thu ngân, thủ kho, mua hàng, quản lý cửa hàng) với việc của riêng họ.

---

## 4. HTsoft chia phân hệ và quyền thế nào (mẫu học hỏi)

### 4.1 Chia phân hệ theo ribbon

Tab: **Hệ thống · Cấu hình · Mua hàng · Bán hàng · Chuyển kho · KHTT (khách hàng thân thiết) · Quỹ – Ngân hàng · Báo cáo · Cửa sổ · Tiện ích · Trợ giúp · Add-ins**.

- **Cấu hình** = toàn bộ danh mục: nhân viên, khách hàng và NCC, sơ đồ tổ chức, chi nhánh, kho, nhóm hàng, mặt hàng, nhập mặt hàng từ Excel, in mã vạch, ngân hàng, tiền tệ, hình thức thanh toán, lý do, ca làm việc, địa chỉ, tuỳ chọn.
- **Mua hàng**: đơn mua hàng, phiếu nhập kho, chứng từ mua dịch vụ, hàng mua trả lại, nhập điều chỉnh, trả tiền NCC, quản lý giá vốn, quản lý hàng tồn max/min; nút **BC_TK** (báo cáo của tab): sổ kho, tồn kho, hết hàng, quản lý serial / IMEI, quản lý hạn thẻ (bảo hành), theo dõi hàng tồn theo thời gian nhập, thẻ kho chi tiết, báo cáo mua hàng, tổng hợp mua hàng.
- **Bán hàng**: đơn đặt hàng, hoá đơn bán buôn, hoá đơn bán lẻ, hàng bán trả lại, xuất điều chỉnh, thu tiền khách hàng, quản lý giá đa đơn vị tính, quản lý giá, quản lý khuyến mãi; BC_TK: báo cáo bán hàng, tổng hợp bán hàng, thu chi / chốt ca, sổ chăm sóc khách hàng, doanh thu theo nhóm hàng, tăng trưởng doanh số, lợi nhuận, công nợ phải thu phải trả, theo dõi công nợ, công nợ đến hạn + quá hạn, đối chiếu công nợ, lịch sử mua bán.
- **Chuyển kho**: nhập – xuất kho nội bộ, yêu cầu chuyển kho; BC_TK: báo cáo chuyển kho nội bộ.
- **Quỹ – Ngân hàng**: sổ quỹ, sổ ngân hàng, phiếu chi, phiếu thu, phiếu chuyển tiền, số dư quỹ, số dư ngân hàng.
- **Báo cáo**: thống kê báo cáo tổng hợp; báo cáo nhanh (công nợ nội bộ, đối soát ngân hàng, xuất nhập điều chỉnh kho, chi tiết quỹ, chuyển kho chi tiết); **trung tâm Báo cáo – Thống kê** dạng cây theo nhóm: báo cáo bán hàng (34), công nợ (2), chăm sóc khách hàng (1), kế toán (52), mua hàng (7), quỹ và ngân hàng (3). Mỗi báo cáo một mã (BC1, BC28, BCAD15…), bảng lọc chung: chi nhánh (tích nhiều), kho (tích nhiều), nhóm hàng, In, Xuất.
- **Trang chủ** là **sơ đồ quy trình theo đối tượng**: dải Nhà cung cấp (đơn mua → phiếu nhập kho → công nợ → trả tiền NCC, hàng mua trả lại), dải Khách hàng (ước tính → đơn đặt hàng → HĐ bán buôn / HĐ bán lẻ → công nợ → thu tiền KH, hàng bán trả lại), dải Nhân viên (phân ca), khối Quỹ và ngân hàng, KHTT, Công ty (chi nhánh, kho, nhóm hàng, mặt hàng). Hàng nút nhanh: tin nhắn, quản lý doanh số, chuyển kho, tiền tệ, ngân hàng, số dư NH, số dư quỹ, tính giá bán, quản lý giá, khuyến mãi, in mã vạch.
- Kế toán (phiếu kế toán, sổ, BCTC, thuế) là **add-in** riêng, không chiếm trung tâm.

### 4.2 Phân quyền HTsoft (đọc từ CSDL)

| Tầng | Bảng | Ý nghĩa | Cỡ |
|---|---|---|---|
| Chức năng | `tblFUNCTION` | Mỗi màn / báo cáo / quyền đặc biệt một mã | 351 |
| Nhóm chức năng | `tblFUNCTIONGROUP` | Chỉ để xếp nhóm báo cáo | 11 |
| Nhóm người dùng | `tblUserGroup` | Thực chất là vai trò công việc | 51 |
| Quyền của nhóm | `tblUserGroupRight` | Nhóm × chức năng × 6 cột: Xem, Thêm, Sửa, Xoá, In, Xuất | ~2.600 dòng |
| User thuộc nhóm | `tblUserGroup_User` | Một user nhiều nhóm; quyền = hợp các nhóm | ~4.000 dòng |
| Kho được làm | `tblUserKho` | Phạm vi theo kho (cửa hàng cũng là kho) | ~860 kho |
| Kho xem báo cáo | `tblUserKhoReport` | Phạm vi báo cáo tách khỏi phạm vi làm việc | |

Tiền tố mã: ACC kế toán (105), BC/BCAD báo cáo (91), AD import / chuyển sổ thuế / HĐĐT / lịch chạy (36), HT hệ thống + **quyền đặc biệt** (34: sửa quá khứ, không bị ràng buộc ngày khoá sửa, xem giá vốn, duyệt SO/PO, xem mọi kho, sửa phiếu chi nhánh khác…), CH danh mục (32), BH bán hàng (21), MH mua hàng (10), còn lại chuyển kho, kiểm kê, quỹ, ngân hàng, khuyến mãi (22).

51 nhóm gom thành các họ không gian làm việc: Cửa hàng (thu ngân, leader; hàng nghìn user, mỗi user ~1 kho), Quản lý kinh doanh (GĐ chi nhánh, quản lý vùng, BGĐ), Mua hàng – hàng hoá, Kho (thủ kho, duyệt kho, kiểm kê), Kế toán phần hành (công nợ, thanh toán, doanh thu, hàng hoá, kho, chi phí, thuế, tổng hợp, thủ quỹ), Kiểm soát (KTT chi nhánh, KS BCTC, KS công nợ, KS quỹ shop), Báo cáo quản trị, Chăm sóc khách hàng, Quản trị hệ thống.

Mạnh: nhóm = vai trò dễ hiểu; quyền đặc biệt gom việc nhạy cảm; tách phạm vi làm việc và phạm vi xem báo cáo; một mã = một màn, tra nhanh.
Yếu: một người gộp 5–10 nhóm, không biết quyền từ đâu; phạm vi kho gắn user chứ không gắn vai trò; không có hiệu lực từ – đến, không lịch sử; menu không đổi theo vai (ai cũng thấy cùng ribbon, chỉ bị chặn khi bấm).

### 4.3 Tính năng HTsoft có mà menu ERP mới chưa thấy (cần xác minh từng mục)

Ước tính / báo giá bán; hoá đơn bán buôn tách bán lẻ; báo cáo hết hàng; quản lý serial / IMEI và hạn thẻ bảo hành; theo dõi hàng tồn theo thời gian nhập (tuổi tồn); tăng trưởng doanh số theo tháng; lợi nhuận theo khoảng thời gian / chi nhánh; lịch sử mua bán của từng khách; sổ chăm sóc khách hàng theo nhân viên bán; quản lý doanh số / kế hoạch doanh số; phân ca nhân viên bán; in mã vạch; tính giá bán; tin nhắn nội bộ; báo cáo dạng pivot theo kho; đối soát ngân hàng theo từng ngân hàng.

---

## 5. Ràng buộc không được phá

- Không xoá dữ liệu; sổ cái chỉ thêm. Sửa chứng từ đã ghi sổ = lập điều chỉnh (số mới, tham chiếu số gốc), huỷ = đảo.
- Kỳ đã khoá thì không ghi vào được.
- Mỗi bút toán phải trỏ về chứng từ gốc (doc_ref).
- Giữ được dữ liệu và quyền của người đang dùng khi chuyển đổi (không ai đột nhiên mất quyền).
- Module gắn thêm chỉ gọi lõi qua cổng / API, không đọc thẳng bảng của phân hệ khác.
- Giao diện: ít chữ, ít cột, không menu ba chấm, không cảnh báo thừa.

---

## 6. Đầu ra cần bạn thiết kế

Trả lời lần lượt, mỗi mục có bảng / sơ đồ chữ (mermaid được) và lý do ngắn.

**A. Bản đồ phân hệ mục tiêu.** Đề xuất danh sách phân hệ và thứ tự trên menu theo luồng công việc (gợi ý: Bán hàng, Mua hàng, Kho, Khách hàng thân thiết / CSKH, Quỹ – Ngân hàng, Nhân sự, Tài sản, Kế toán, Thuế, Báo cáo, Danh mục / Cấu hình, Hệ thống). Mỗi phân hệ: chứng từ chính, danh mục dùng, báo cáo nghiệp vụ của riêng nó, điểm bàn giao sang kế toán. Chỉ ra chức năng nào ở mục 3.2 đang nằm sai phân hệ và nên chuyển về đâu.

**B. Sổ đăng ký chức năng trung tâm (Function Registry).** Thiết kế:
- Cấu trúc một dòng: phân hệ → nhóm → màn / chức năng → loại (chứng từ, báo cáo, danh mục, tiện ích, thiết lập) → mã (gợi ý quy tắc đặt mã thay cho ACC/MH/KHO lẫn lộn) → thao tác (Xem, Thêm, Sửa, Huỷ, Duyệt, In, Xuất, quyền đặc biệt) → khoá quyền → đường dẫn → người phụ trách nghiệp vụ / kỹ thuật → trạng thái (đang dùng, đang phát triển, ngừng) → tệp MD mô tả.
- Quy trình thủ công: viết MD → khai vào sổ (có người duyệt) → code; sửa / ngừng / xoá cũng đi qua sổ trước. Registry là nguồn duy nhất sinh ra: quyền, menu, tên hiển thị, kiểm kê. Cách gộp 5–7 nơi khai ở mục 3.3 về một.
- Cách nạp sẵn toàn bộ chức năng hiện có (236 chức năng + các màn module chưa khai) một lần, và cách đối chiếu với 351 mã chức năng HTsoft.
- API cho module: trả về quyền + phạm vi (chi nhánh, kho) của người dùng hiện tại để module dựng không gian làm việc.

**C. Mô hình chứng từ (Document Kernel).**
- Mọi chứng từ của mọi phân hệ vào sổ chứng từ chung (mục 3.4): bảng nào còn thiếu, đồng bộ bằng gì.
- Vòng đời chuẩn đề xuất, ví dụ: Nháp → Hoàn thành nghiệp vụ → Đã kiểm tra → Đã chốt (ngày / ca) → Đã ghi sổ; nhánh Lỗi → Giao người xử lý → Đã sửa. Ai được chuyển trạng thái nào.
- Danh sách chứng từ ở mọi màn đọc từ sổ chung; dòng chi tiết vẫn ở bảng phân hệ.
- Nhật ký truy vết người tham gia (lập, sửa, duyệt, chốt, ghi sổ, xử lý lỗi) theo chứng từ và theo nhân sự.

**D. Chốt sổ theo ngày cho bán hàng.**
- So sánh: ghi sổ từng phiếu ngay (hiện tại) / chốt cuối ca / chốt cuối ngày theo cửa hàng / gộp bút toán theo ngày + chi tiết giữ ở sổ bán hàng. Ưu nhược với 500 cửa hàng (ước 100–150 triệu dòng sổ cái / năm nếu ghi từng dòng).
- Luật kiểm tra trước khi chốt (giá, khuyến mại, kho, hoá đơn, thanh toán, tiền két), hàng đợi lỗi, giao lỗi cho ai, hạn xử lý.
- Chứng từ phát hiện sai sau khi đã chốt / đã ghi sổ thì xử lý thế nào.
- Công nợ khách hàng: sổ công nợ nghiệp vụ riêng hay vẫn đọc TK 131; đối chiếu hai bên.

**E. Không gian làm việc theo vai.**
- Từ 51 nhóm HTsoft, đề xuất bộ vai trò mặc định gọn (khoảng 10–15) và họ không gian làm việc.
- Mỗi không gian: màn hình đầu tiên khi đăng nhập, danh sách "Việc cần làm" (nguồn từ trạng thái chứng từ và hàng đợi lỗi), chứng từ của tôi, báo cáo của tôi, phạm vi chi nhánh / kho.
- Có nên bỏ khái niệm "ghế" và chỉ giữ "chi nhánh làm việc"? Phạm vi gắn vào lượt gán vai trò (không gắn user như HTsoft).
- Quyền đặc biệt: danh sách gợi ý dựa trên nhóm HT của HTsoft (sửa quá khứ, ngày khoá sửa, xem giá vốn, duyệt SO / PO, xem mọi kho, sửa phiếu chi nhánh khác…).

**F. Báo cáo.** Mỗi phân hệ có báo cáo nghiệp vụ (đọc từ sổ chứng từ / sổ kho / sổ bán hàng, không bắt buộc qua sổ cái). Kế toán giữ sổ sách, BCTC, thuế. Trung tâm báo cáo gom tất cả theo cây nhóm, bảng lọc chung (chi nhánh, kho, nhóm hàng, kỳ, In, Xuất). Quy tắc khi nào báo cáo được đọc dữ liệu chưa ghi sổ.

**G. Lộ trình chuyển đổi.** Các bước nhỏ, mỗi bước chạy được ngay, không làm mất dữ liệu / quyền: thứ tự làm, phân hệ nào trước, cách chạy song song với HTsoft, rủi ro và cách kiểm thử từng bước. Ước lượng độ lớn tương đối (S/M/L).

**H. Danh sách tính năng còn thiếu** so với HTsoft (mục 4.3), xếp theo mức cần thiết cho chuỗi bán lẻ.

**I. Câu hỏi cần chủ dự án chốt** (tối đa 10 câu, mỗi câu có phương án gợi ý).

---

## Phụ lục A. Danh sách chức năng hiện tại theo phân hệ (từ kiểm kê quyền)

**Kế toán (77)**
- Chứng từ và định khoản: ACC14 Chứng từ chờ vào sổ · ACC94 Bảng điểm đầu vào · SC01 Bút toán sổ cái · ACC16 Phiếu điều chỉnh kế toán · BT01 Bút toán mẫu · BT02 Bút toán lặp · ACC49 Tính giá vốn · ACC49A Công thức giá vốn · ACC11 Phân bổ chi phí chung · ACC6 Kết chuyển lãi lỗ · ACC99 Lập BCTC · ACC15 Số dư tài khoản · ACC2 Khoá sổ kỳ.
- Báo cáo và sổ: ACC8 / ACC9 / ACC13 / B09 BCTC · ACC9N, ACC10N theo nhiều chi nhánh · ACC83N tồn nhiều kho · ACC10 Cân đối tài khoản · KQ01 KQKD theo cửa hàng · ACC89 Nhật ký chung · ACC88 Sổ cái · ACC12 Sổ chi tiết TK · ACC60 / ACC63 bảng kê chứng từ · ACC93 kiểm tra chứng từ, hoá đơn · ACC44 / ACC47 / ACC90 chi phí theo khoản mục · ACC69 / ACC70 / ACC71 theo nhân viên, hợp đồng · **ACC83 Tổng hợp tồn kho · ACC82 Sổ chi tiết vật tư hàng hoá · HH01 Sổ chuyển kho nội bộ · ACC77 Sổ nhật ký mua hàng**.
- Công nợ: CN01–CN07 (khoản công nợ, ghi tăng giảm phải thu / phải trả, cấn trừ, đặt cọc, yêu cầu thanh toán, chứng từ nguồn, biên bản đối chiếu) · ACC38 / ACC40 (+A, +B) tổng hợp, chi tiết công nợ KH / NCC · ACC81 · **ACC84 Sổ nhật ký bán hàng** · ACC39 theo hạn · HD01 lịch thanh toán hợp đồng · ACC87 tiền vay · ACC67 (+A, +B) tuổi nợ · ACC48 công nợ nhân viên · ACC68 theo mặt hàng · ACC61 / ACC62 nội bộ.
- Tài sản, CCDC: ACC27, ACC29, ACC42, ACC85, ACC86. Kế hoạch: KH01 ngân sách, KH02 định mức chi phí. Danh mục: DM21 hạng shop. Tiện ích: YC01, TI00, TI08, ACC3A/B/C (chứng từ kế toán mất liên kết / lệch).

**Mua hàng (40)**: Hằng ngày: MH22 Xử lý hoá đơn đầu vào · MH40 HĐ thay thế, điều chỉnh · MH11 Chứng từ mua hàng · MH31 Nhận hoá đơn · MH05 Công nợ phải trả NCC. Đặt hàng: MH17 / MH16 định mức tồn tối đa · MH18 công thức đặt hàng · MH02 phân tích đặt hàng · MH38 bảng giá mua · MH19 điều chuyển về cửa hàng. Định kỳ: MH06 chiết khấu thưởng cuối kỳ · MH07 phân bổ, giá vốn thực tế · MH08 lô, HSD · MH09 quà tặng. Danh mục: MH29 hợp đồng mua · MH04 chính sách thương mại NCC · MH12 cài đặt · MH26 tách / gộp mã con. Báo cáo: MH23 (+A, B, C) · MH24 sổ kho · MH25 tồn kho · MH10 nhật ký thao tác · MH21 thực hiện đơn mua · MH14, MH32, MH33, MH39 chính sách · MH34, MH35, MH36, MH30 hợp đồng. Khác: HT21 cấu hình AI · MH28 · MH00 · MH20.

**Kho (11)**: KHO08 phiếu nhập · KHO09 phiếu xuất · KHO13 phân tích chuyển kho · KHO01 chuyển kho · KHO02 kiểm kê · KHO05 tồn theo lô, HSD · KHO11 tồn có / không hoá đơn · KHO10 chờ nhập / xuất · KHO12 kiểm soát nội bộ · KHO06 thẻ kho · KHO07 đối chiếu kho và sổ cái.

**Bán hàng (9)**: BH10 bán hàng · BH11 trả lại · BH29 biểu đồ · BH01 sổ chi tiết bán hàng · BH02 tổng hợp · BH03 thu tiền theo hình thức · BH05 đối chiếu bán hàng và thu tiền · BH04 lãi gộp theo mặt hàng.

**Quỹ (17)**: ACC51 thu tiền · ACC52 chi tiền · ACC54 thu tiền gửi · ACC53 uỷ nhiệm chi · Q2 chuyển tiền nội bộ · ACC55 sổ quỹ · ACC56 sổ tiền gửi · ACC76 · ACC80 · ACC72 / ACC73 / ACC75 nhật ký thu / chi · ACC96 số dư ngân hàng · ACC97 chuyển tiền nội bộ · ACC98 dòng tiền.

**Thuế (11)**: ACC78 · ACC66 khai thuế · TNDN03 · THUE02 HĐ / NCC rủi ro · TT01 · ACC65 / ACC64 bảng kê bán ra / mua vào · ACC91 · THUE05 hàng không xuất VAT · B01D.

**Tài sản (12)**: ACC22 CCDC · ACC23 chi phí chờ phân bổ · ACC28 / ACC30 ghi tăng / giảm TSCĐ · ACC31 khấu hao · ghi giảm CCDC, CPCPB · TS01 kế hoạch khấu hao · ACC32 đánh giá lại · ACC33 điều chuyển · ACC35 kiểm kê · ACC37 nhóm, loại TS.

**Hệ thống (37)**: toàn bộ danh mục (ACC1 hệ thống TK, ACC41 TK ngầm định, ACC43 biểu thuế, DM04 nhân viên, DM05 hình thức TT, DM08 nhóm KH/NCC, DM09 TK ngân hàng, DM10 / DM11 hàng hoá dịch vụ, DM12 khách hàng, DM13 NCC, DM14 bảng giá bán, DM15 ĐVT, DM16 cơ cấu tổ chức, DM17 mục thu chi, DM18 loại kho, DM19 loại hợp đồng, DM06 vụ việc, DM07 công trình, ACC24 khoản mục chi phí, ACC25 hợp đồng, ACC19 / ACC20 / ACC21) · API01–03 · HT01 người dùng · HT03 đơn vị · HT05 mẫu in · HT13 cấu hình · HT16 · HT17 thẻ hướng dẫn · HT20 lỗi hệ thống · HT10 trụ cột · cùng 9 màn công cụ kỹ thuật (DEV01–09) và 9 màn hệ thống chỉ có quyền menu.

**Module chưa khai vào phân quyền**
- POS: bán lẻ máy POS · đơn bán máy POS · phiếu trả hàng máy POS · sổ ca bán · đơn online · điều chuyển cho đơn tạm · hoá đơn chờ phát hành · cảnh báo cửa hàng · chương trình khuyến mại · chi phí khuyến mại · quyết toán quà · kênh bán hàng · báo cáo khách hàng · lịch sử mua · cài đặt bán hàng.
- phieu-ban: phiếu bán nhập tay · đơn đặt hàng. voucher: voucher.

**Nhân sự (module, 18 đã khai)**: hồ sơ nhân viên · hợp đồng lao động · bảng công, ca làm việc · đơn từ · phép năm · bảng lương · lương năng suất cửa hàng · thưởng, lương tháng 13 · tạm ứng · chi lương, nộp BH / thuế · duyệt lệnh chi lương · nộp BH theo đơn vị (D02-LT) · thuế TNCN · chi cộng tác viên, thuê ngoài · nghỉ việc, quyết toán · đổi tài khoản nhận lương · báo cáo · cài đặt.

## Phụ lục B. Nguồn trong mã (để đối chiếu khi cần)

| Nội dung | Tệp |
|---|---|
| Khai báo quyền + vòng đời | `modules/phan-quyen/permissions/<module>.json`; đọc lúc chạy: `apps/api/src/modules/access/permissions.ts`, `workflows.ts`, `route-guards.ts`, `workspace.ts` |
| Màn, menu giao diện | `apps/web/src/screens/*.ts`, `apps/web/src/layout/menu-gon.ts`, `apps/web/src/lib/screenActions.ts` |
| Cổng quyền | `scripts/cong-quyen.mjs`, `scripts/sinh-quyen.mjs`; bảng đổi mã cũ → mới `modules/phan-quyen/permissions/_renames.json` (migration 0264) |
| Kiểm kê quyền cũ (tham khảo) | `docs/standard/phan-quyen/tgs-ma-chuc-nang.json`, `tgs-nhom.json` |
| Chuẩn khai báo chức năng | `docs/dac-ta-nghiep-vu/khong-gian-lam-viec/CHUAN-KHAI-BAO-CHUC-NANG.md` |
| Sổ chứng từ chung | `db/migrations/0158_so_chung_tu_chung.sql`, `0166_chuan_loai_va_vong_doi_chung_tu.sql` |
| POS ghi sổ ngay | `modules/pos/api/actions/order-create.ts`, `modules/pos/api/debt.ts` |
| Khảo sát phân quyền HTsoft | docs/nghiep-vu/64-khao-sat-phan-quyen-khong-gian-lam-viec.md (chưa tách, nằm ngoài repo) |
