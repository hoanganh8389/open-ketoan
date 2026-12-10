<!-- [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — kế hoạch xuyên suốt làm lại luồng hợp đồng: một danh mục, loại hợp đồng là khuôn, HO khai khung – chi nhánh đăng ký áp dụng, mọi chứng từ từ hợp đồng (đóng góp) -->
# 30. Hợp đồng xuyên suốt — kế hoạch triển khai

> Nguồn yêu cầu: biên bản họp 27/11/2026 (Xây dựng module mua hàng), bảng *Tổng hợp yêu cầu nghiệp vụ 27/11* (20 dòng), phân tích thiết kế (`motanhanherp/chatgptphantichhopdong1.md`).
> Làm trên nhánh **`hop-dong-xuyen-suot`**, chỉ ở local. Xong từng giai đoạn: build local cho người dùng xem, "oke" mới gộp lên dev.
> Tệp này là nơi **ghi tiến độ**: xong việc nào thì đánh dấu `[x]` và ghi commit.

## 0. Định hướng chốt

**Một danh mục hợp đồng — một nguồn dữ liệu — một khuôn xử lý — nhiều loại nghiệp vụ.**

```
Loại hợp đồng (khuôn cấu hình: trường, chi tiết, chứng từ được sinh, duyệt)
      │ 1:N
Hợp đồng khung (HO / đơn vị được uỷ quyền ký) ── Phụ lục / điều chỉnh (1:N) ── Thanh lý
      │ 1:N
Đăng ký áp dụng (mỗi đơn vị thực hiện: giá trị phân bổ, hạn mức công nợ, chính sách trong khung HO)
      │ 1:N
Chứng từ thực hiện (đơn mua, nhập kho, hoá đơn, trả hàng, thanh toán, chi phí thuê, đối soát sàn…)
      │
Document Kernel (business_documents · versions · links · attachments) — duyệt · kiểm · nhật ký JSONL · ghi sổ khi có sự việc kế toán
```

- Hợp đồng là nơi **khai quy tắc**; đăng ký áp dụng là nơi **xác định phạm vi thực hiện**; kế toán vẫn thao tác hằng ngày ở các màn quen (Mua hàng, Kho, Tiền…). Không biến Hợp đồng thành siêu màn hình.
- HO, Vùng, Chi nhánh, Shop dùng chung **đơn vị tổ chức** (bảng `branches`, cây DM16). HO tự thực hiện hợp đồng cũng chỉ là một đăng ký áp dụng của đơn vị HO.
- Giữ sidebar, tab, mã màn, giao diện chuẩn (Inter 13px, mở ở chế độ xem, lỗi tại ô, không nút Xoá, + thêm nhanh).

## 1. Hiện trạng (rà code 29/11/2026)

| Thứ | Đang có | Thiếu |
|---|---|---|
| Dữ liệu hợp đồng | `dimensions` kind `contract`, mọi trường ở `extra` (0002, 0165). **ACC25 và MH29 cùng dữ liệu**, chỉ khác màn | — |
| Loại hợp đồng | 6 giá trị cứng `CONTRACT_TYPES` (`packages/contracts/src/vouchers.ts:129`) | Danh mục cấu hình được, loại Ecom / sàn, trưng bày, vận chuyển, marketing, mua lẻ… |
| Màn | ACC25 `DimensionsPage kind=contract` (nhóm Chi phí) · MH29 `mua-hang/hop-dong` 6 bước | Một màn chung theo loại; form hiện trường theo loại |
| Sổ chứng từ | trigger `business_documents_sync` → `hop-dong.contract:<số>` (`purchase.contract` / `contract.<loại>`), phiếu mua link `applies` | Trạng thái duyệt (chỉ draft / active / liquidated) |
| Lịch thanh toán | `contract_schedules` + đề nghị thanh toán `settles` | Gắn theo loại (thuê, dịch vụ) |
| Giá / chính sách | `supplier_products.contract_code`, `purchase_policies.scope.contractCode` | Phần chi nhánh đăng ký trong khung HO |
| Hạn mức công nợ | chính sách `credit_limit` gắn hợp đồng (tài liệu 28) | Phân theo đơn vị, theo tuần |
| Ngoài hợp đồng | `contract_code=''`, thẻ "Không theo hợp đồng" ở MH01, ô "không theo HĐ" trên phiếu | Bỏ — thay bằng hồ sơ **Mua lẻ** |
| Duyệt | workflow YAML (`packages/platform/src/core/workflow.ts`), ngưỡng duyệt `approval.levels@1` | Workflow cho hợp đồng / đăng ký / phụ lục |
| AI đọc tệp | Quét hoá đơn NCC (`INVOICE_AI_URL`, `hoa-don.ts:464`) | Đọc hợp đồng |
| Nhật ký | `run-log.ts` JSONL, `mua-hang/log.ts`, `writeAudit` | — (dùng lại) |

## 2. Quyết định mặc định (chờ kế toán trưởng chốt — đổi được bằng cấu hình)

| # | Câu hỏi | Mặc định đang làm |
|---|---|---|
| 1 | Quyền ký | HO và chi nhánh theo uỷ quyền |
| 2 | Mua lẻ không hợp đồng | **Hồ sơ mua lẻ** (loại HD10) duyệt theo hạn mức, không tạo hợp đồng giả |
| 3 | Giá trị hợp đồng | Cấu hình theo từng hợp đồng: dự kiến (cảnh báo) hoặc hạn mức cứng (chặn) |
| 4 | Chi nhánh sửa giá / chính sách | Trong khung HO; vượt khung phải trình HO |
| 5 | Hạn mức công nợ | HO cấp tổng, chi nhánh điều tiết theo tuần trong phần được cấp |
| 6 | Giá mua lệch hợp đồng | Cảnh báo + duyệt ngoại lệ |
| 7 | Hợp đồng hết hạn | Chặn chứng từ mới |
| 8 | Nhiều chính sách cùng thoả | Giữ quy tắc kết hợp đang có (áp đồng thời / áp riêng) |
| 9 | Giá nhiều ĐVT | Quy đổi mặc định, cho phép giá riêng |
| 12 | Điều chỉnh | Từ ngày hiệu lực; hồi tố qua chứng từ điều chỉnh được duyệt |
| 13 | Đổi trả | Cấu hình theo hợp đồng (% giá trị và / hoặc số ngày) |
| 14 | Một phiếu nhiều hợp đồng | Tách phiếu theo hợp đồng (giữ như hiện tại); liên kết theo dòng để giai đoạn sau |
| 15 | Thanh lý còn công nợ | Cho phép khi ghi rõ nghĩa vụ còn lại |

## 3. Loại hợp đồng (danh mục DM — khuôn cấu hình)

| Mã | Loại | Chi tiết | Chứng từ được sinh | Ghi chú |
|---|---|---|---|---|
| HD01 | Mua hàng hoá | mặt hàng, giá, chính sách | đơn mua, nhập kho, trả hàng, hoá đơn, thanh toán | = `goods_supplier` cũ |
| HD02 | Bán hàng hoá | mặt hàng, giá bán, doanh số | đơn bán, xuất kho, hoá đơn, thu tiền | = `sale` cũ |
| HD03 | Mua dịch vụ | nội dung, kỳ | nghiệm thu, hoá đơn, thanh toán | |
| HD04 | Thuê nhà / mặt bằng | địa điểm, kỳ trả, cọc, gia hạn | đặt cọc, chi phí thuê, thanh toán, hoàn cọc | = `rent` cũ |
| HD05 | Vận chuyển | tuyến, đơn giá, bên chịu phí | chi phí, phân bổ, thanh toán | |
| HD06 | Trưng bày | shop, nhãn, vị trí, thời gian, mức hỗ trợ | xác nhận thực hiện, đối soát, thu / chi | |
| HD07 | Truyền thông / Marketing | kênh, KPI, ngân sách | nghiệm thu, thanh toán | |
| HD08 | **Sàn TMĐT / Ecom / Livestream** | nền tảng (Shopee, TikTok Shop, Lazada…), phí, hoa hồng, kỳ đối soát, gian hàng | đối soát doanh thu, phí sàn, thu tiền sàn | bán qua sàn sau này |
| HD09 | Mua tài sản / CCDC | tài sản, bảo hành | nhập tài sản, thanh toán | = `asset_service` cũ |
| HD10 | Mua lẻ / phát sinh | nội dung, giá trị, căn cứ | nhập mua, chi phí, thanh toán | hồ sơ nội bộ, không phải hợp đồng ký |
| HD11 | Hợp tác kinh doanh | tỷ lệ phân chia | đối soát, quyết toán | |
| HD12 | Tín dụng / vay | hạn mức, lãi suất, kỳ trả | giải ngân, trả lãi, trả gốc | = `credit` cũ |
| HD99 | Khác | | | = `other` cũ |

Mỗi loại khai **cờ**: có dòng mặt hàng · có giá & chính sách · có kỳ thanh toán · có tiền cọc · có gia hạn · có đăng ký áp dụng chi nhánh · luồng duyệt · nhóm đối tác (NCC / khách / chủ nhà / sàn). Form tự hiện / ẩn theo cờ — **thêm loại mới không phải viết màn mới**.

## 4. Giai đoạn và việc

Ký hiệu: `[ ]` chưa · `[~]` đang · `[x]` xong (ghi commit).

### GĐ1 — Loại hợp đồng thành danh mục cấu hình ✅ (3a9710c4, 29/11)
- [x] Migration: `dimensions` kind `contract_type` (mã, tên, cờ ở `extra`), nạp sẵn HD01…HD12, HD99; ánh xạ loại cũ (`goods_supplier`→HD01…) — hợp đồng cũ giữ `extra.type` cũ, đọc qua bảng ánh xạ (không sửa dữ liệu đã có)
- [x] API đọc loại + cờ (đơn vị mới tự nạp bộ mặc định); trigger sổ chứng từ: `doc_type` theo loại (`purchase.contract` cho HD01, `contract.<mã>` loại khác)
- [x] Màn **Loại hợp đồng** DM19 (Danh mục › Hợp đồng): bảng + hộp thoại cờ; form ACC25 chọn loại từ danh mục; test `loai-hop-dong.test.ts`

### GĐ2 — Một màn hợp đồng chung ✅ (536cf63a, 29/11)
- [x] Menu: Danh mục › **Hợp đồng** (Quản lý hợp đồng · Đăng ký áp dụng · Loại hợp đồng); bỏ khỏi nhóm Chi phí; MH29 mở cùng màn, lọc loại HD01
- [x] Danh sách: thẻ Tất cả · Nháp · (Chờ duyệt: GĐ3) · Đang hiệu lực · Sắp hết hạn · Đã thanh lý; lọc loại, đối tác, đơn vị
- [x] Form hợp đồng khung theo loại (giữ bố cục bước bên trái của MH29; bước hiện theo cờ; thêm bước Kỳ thanh toán): **Khai báo** (Thông tin chung · Điều khoản · Giá và chính sách · Phạm vi áp dụng) + **Theo dõi** (Thực hiện · Tệp và nhật ký); trường hiện theo cờ loại
- [x] Trường mới: đơn vị ký, người phụ trách, tổng giá trị (dự kiến / hạn mức cứng), phân bổ theo tháng / quý, điều khoản khác (danh sách mở), đổi trả % + số ngày, gia hạn / kỳ thanh toán, thông tin sàn (HD08)

### GĐ3 — Vòng đời và duyệt ✅ (125e886e, 29/11)
- [x] Trạng thái duyệt: Nháp → Chờ duyệt → Đã duyệt (Đang hiệu lực) → Hoàn tất (thanh lý) · Huỷ; từ chối trả về Nháp kèm lý do
- [x] Chờ duyệt / đã huỷ khoá sửa; mỗi lần đổi chụp `document_versions` (trigger sổ chứng từ); nhật ký JSONL + audit mọi chuyển trạng thái. Hợp đồng đã duyệt khoá trường điều khoản (409 "chỉ điều chỉnh bằng Phụ lục") — làm ở GĐ4
- [x] Không tự duyệt hợp đồng mình gửi (trừ chủ đơn vị); quyền `mua-hang:hop-dong-duyet` (chủ đơn vị, kế toán trưởng — lưu ý: vai trò kế toán hiện đang có mọi quyền duyệt theo cấu hình vai trò đơn vị). Ngưỡng duyệt theo giá trị: chưa làm (trừ người có quyền vượt); ngưỡng duyệt theo giá trị (cấu hình)
- [x] Chứng từ chỉ được lập theo hợp đồng **đã duyệt, còn hiệu lực ở ngày phiếu** (quyết định #7); test `hop-dong-duyet.test.ts`

### GĐ4 — Phụ lục / điều chỉnh
- [x] Phụ lục là chứng từ con (`contract_appendices` 0188, `contract.appendix`, link `adjusts`): loại điều chỉnh, ngày hiệu lực, bảng cũ → mới, lý do; số PL-01…; bước *Phụ lục, điều chỉnh* (PhuLucHopDong.tsx). Tệp đính kèm phụ lục: chưa (dùng bước Tệp của hợp đồng)
- [x] Duyệt phụ lục → áp vào hợp đồng (ghi `extra.appendices`); không tự duyệt; hợp đồng đổi sau khi lập phụ lục → chặn áp đè. Ghi chú: áp **lúc duyệt**, chứng từ đã lập giữ nguyên; chưa tách giá trị theo ngày hiệu lực cho chứng từ lập lùi ngày (chờ hỏi nếu cần)

### GĐ5 — Đăng ký áp dụng của đơn vị
- [x] Bảng `contract_applications` (0189, trigger `contract.application`, link `applies`): đơn vị, giá trị phân bổ, hạn mức công nợ + kỳ (số dư / tuần / tháng), hạn TT, chính sách trong khung, thời gian áp dụng, duyệt. Khung HO: ô `branchCreditMax` trên hợp đồng (khoá sau duyệt, đổi bằng phụ lục)
- [x] Bước *Đăng ký áp dụng của đơn vị* trong hợp đồng (DangKyApDung.tsx): Đăng ký đơn vị · **Sao chép** (chỉ cấu hình) · Ghi nháp / Gửi duyệt / Duyệt / Từ chối / Huỷ. Chưa có màn riêng liệt kê đăng ký của mọi hợp đồng theo đơn vị (làm cùng GĐ7)
- [x] Kiểm: đơn vị trong danh sách chi nhánh hợp đồng, hạn mức ≤ khung HO, chính sách thuộc hợp đồng, thời gian trong hiệu lực, tổng phân bổ (hạn mức cứng chặn / dự kiến cảnh báo), một đăng ký sống mỗi đơn vị
- [x] Phân quyền: lệnh theo mã đăng ký tra chi nhánh của bản ghi; danh sách lọc theo phạm vi chi nhánh người dùng; duyệt cần `mua-hang:hop-dong-duyet`, không tự duyệt; huỷ đăng ký đã duyệt cần quyền duyệt

### GĐ6 — Mọi chứng từ từ hợp đồng
- [x] Công tắc MH12 **Mọi phiếu mua phải theo hợp đồng** (`requireContract`, mặc định tắt để không vỡ dữ liệu đang chạy): bật thì phiếu mới không hợp đồng bị chặn (trừ xuất quà); phiếu cũ không hợp đồng vẫn sửa được. Ô hợp đồng tự chọn hợp đồng khung trước, hồ sơ mua lẻ sau; nút **Mua lẻ** lấy / tự lập hồ sơ `ML-<NCC>-<năm>` (HD10, Đang hiệu lực, không duyệt) — `POST /purchase/contracts/retail`
- [x] Kiểm chi nhánh: hợp đồng có danh sách chi nhánh → chi nhánh khác bị chặn; hợp đồng đã có đăng ký áp dụng được duyệt → chỉ đơn vị đó, trong thời gian đăng ký (phiếu cũ giữ nguyên khi không đổi hợp đồng)
- [~] Bỏ "Không theo hợp đồng": khi bật công tắc, ô chọn bỏ dòng này, phiếu cũ hiện *Lịch sử (trước chuyển đổi)*. Thẻ / bộ lọc "không theo HĐ" ở MH01, MH11, chính sách, MH05 **giữ lại** để xem dữ liệu cũ — gỡ ở GĐ10 sau khi chuyển đổi xong
- [x] Hạn mức công nợ theo đăng ký áp dụng của đơn vị lập phiếu (số dư: nợ các phiếu của đơn vị theo hợp đồng; tuần / tháng: tổng mua trong kỳ) — thêm một dòng hạn mức ở phân tích phiếu, cùng mức chặn / duyệt ngoại lệ như hạn mức cũ

### GĐ6.1 — Rà soát, chuẩn hoá kiến trúc (29/11/2026)

<!-- [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — rà theo góp ý rà soát độc lập; giữ phần đã làm, chỉ sửa chỗ chưa đạt (đóng góp) -->

Ký hiệu: **Đạt** · **Chưa đạt → đã sửa** · **Cần KTT chốt** (chưa đổi nghiệp vụ đang chạy).

| # | Hạng mục | Hiện trạng trước rà | Kết quả |
|---|---|---|---|
| 1 | Hồ sơ mua lẻ HD10 không bỏ duyệt | GĐ6 tự lập Đang hiệu lực, không qua duyệt | **Chưa đạt → đã sửa**: lập hồ sơ luôn Gửi duyệt; người có quyền duyệt thì duyệt luôn (vẫn ghi người gửi + người duyệt), người khác hồ sơ Chờ duyệt, phiếu chưa lập được. Dùng lại **bất kỳ** hồ sơ mua lẻ đã duyệt của NCC còn hiệu lực, đúng phạm vi chi nhánh → HO lập sẵn hồ sơ (phạm vi, thời hạn, giá trị hạn mức cứng) dùng nhiều lần |
| 2 | Phiên bản hợp đồng; chứng từ lưu phiên bản đã áp dụng | Hợp đồng có lịch sử ở `document_versions`; phiếu chỉ lưu số hợp đồng | **Chưa đạt → đã sửa**: hợp đồng có `version` (1 khi duyệt, +1 mỗi phụ lục duyệt); phiếu ghi `contractVersion` lúc lập, sửa phiếu giữ phiên bản cũ. Không sửa đè lịch sử (phụ lục là chứng từ riêng, hợp đồng chụp phiên bản ở sổ chứng từ) |
| 2b | Giá / chính sách theo ngày hiệu lực | Giá mua, chính sách đã có `validFrom/validTo`; phụ lục áp **lúc duyệt** | **Cần KTT chốt**: phụ lục có hiệu lực sau ngày duyệt (vd duyệt 10/12, hiệu lực 01/01) — giữ giá trị cũ đến ngày hiệu lực hay áp ngay? Phiếu lập lùi ngày trước ngày hiệu lực xử lý thế nào? |
| 3 | Hợp đồng → Đăng ký áp dụng → Chứng từ | GĐ5–6 có quan hệ, kiểm chi nhánh khi lập phiếu | **Đạt** + thêm **Sinh từ khung HO**: mỗi chi nhánh áp dụng chưa đăng ký → một nháp kế thừa hạn TT, hiệu lực, hạn mức tối đa (`POST /contract-applications/generate`) |
| 4 | Tách hạn mức | Đăng ký có 1 hạn mức + kỳ (tuần/tháng thực chất là mua theo kỳ) | **Chưa đạt → đã sửa** (0190): **công nợ** (dư nợ của đơn vị theo hợp đồng) · **mua hàng / kỳ** (tuần, tháng, quý) · **đặt hàng** (đơn chưa nhận + chờ duyệt) · **thực hiện hợp đồng** (giá trị khi Hạn mức cứng, cả hợp đồng, trước thuế). Dữ liệu GĐ5 tuần/tháng chuyển sang mua / kỳ. Cả 4 hiện ở phần hạn mức của phiếu, vượt thì chặn / duyệt ngoại lệ như cũ |
| 5 | Loại hợp đồng không cứng mã | `goods_supplier` cứng ở kiểm phiếu, công nợ, báo cáo, giao diện | **Chưa đạt → đã sửa**: loại hợp đồng mua = nhóm nghiệp vụ **Mua** ở DM19 (`purchaseContractTypes`); hồ sơ ghi nhận = cờ *isRecord*; bước giá / hàng theo cờ *hasItems*. Còn mã mặc định khi tạo mới (`goods_supplier` ở MH29) — chỉ là giá trị mặc định |
| 6 | Quyền duyệt, ngưỡng giá trị, vượt hạn mức, kiểm ở API | Quyền `mua-hang:hop-dong-duyet`, không tự duyệt, vượt hạn mức = duyệt ngoại lệ có lý do; mọi lệnh kiểm quyền ở API | **Đạt** + thêm **ngưỡng duyệt theo giá trị** (MH12: hợp đồng từ X đ chỉ chủ đơn vị duyệt, mặc định 0 = tắt). **Cần KTT chốt**: mức X và có cần nhiều cấp (trưởng phòng → KTT → giám đốc) không — khung duyệt nhiều cấp đã có ở lõi |
| 7 | Document Kernel | Tạo mới = Nháp; sổ chứng từ, phiên bản, liên kết (adjusts, applies); JSONL mọi chuyển trạng thái; không có nút Xoá | **Đạt** + lỗi máy chủ khi ghi hợp đồng / phụ lục / đăng ký nay vào **nhật ký kiểm (Validation Log)** |
| 8 | Hết hạn nhưng còn nghĩa vụ | Hết hạn chặn **mọi** chứng từ (cả trả tiền, trả hàng) | **Chưa đạt → đã sửa**: chỉ chặn cam kết mới (đơn đặt, nhập ngoài đơn, ứng trước). Trả tiền, trả hàng, thưởng, chi phí, nhập theo đơn đã đặt vẫn lập được — cả khi ngoài thời gian đăng ký của đơn vị. **Cần KTT chốt**: hợp đồng **đã thanh lý** có cho trả tiền / trả hàng còn tồn không (hiện vẫn chặn) |

### GĐ6.2 — Chuẩn hoá UX luồng hợp đồng (rà 29/11/2026)

Giữ khung ERP: thanh trái, thẻ, mã màn, màu, Inter 13px. Nguyên tắc: ít chữ / ít nút, một khuôn, chỉ trường đúng nghiệp vụ, tìm + lọc, thêm nhanh, xem trước khi sửa, lỗi đỏ tại ô.

| Màn | Đạt | Chưa đạt / việc tiếp |
|---|---|---|
| Danh sách hợp đồng (ACC25 / MH29) | Một màn mọi loại, lọc loại + tình trạng, tìm, cột lưu cấu hình, Nhân bản; **5 thẻ** Tất cả · Chờ xử lý · Đang hiệu lực (kèm số sắp hết hạn + ô *Chỉ sắp hết hạn*) · Hết hạn · Đã đóng (29/11) | — |
| Loại hợp đồng (DM19) | Lưới + hộp thoại xem trước, cờ nghiệp vụ | — |
| Chi tiết hợp đồng (bước) | Bước hiện theo cờ loại; Ghi / Gửi duyệt / Duyệt / Từ chối / Huỷ; xem → Sửa; **bấm Ghi mà thiếu / sai → đỏ đúng ô** (số, đối tác, ngày ký, hiệu lực từ, hiệu lực đến < từ), nhảy về bước có lỗi (phạt > 8% ở Điều khoản, mã lệch nhãn ở Hàng hoá) (29/11) | — |
| Đăng ký áp dụng | Bảng + hộp thoại, Sao chép, **Sinh từ khung HO**, lỗi đỏ tại ô (đơn vị, hạn mức, ngày) | — |
| Giá và chính sách | Dùng chung màn giá NCC / chính sách (một nguồn, lọc theo hợp đồng) | — |
| Phụ lục, điều chỉnh | Bảng + hộp thoại cũ → mới; lý do từ chối / huỷ (hợp đồng, phụ lục, đăng ký) và biên bản nghiệm thu nhập ở **hộp thoại chung** `useHoiLyDo`, ô trống đỏ tại ô (29/11) | — |
| Đơn mua, phiếu nhập | Ô hợp đồng tự chọn, **Mua lẻ**, + thêm nhanh, nhãn Lịch sử | — |
| Theo dõi thực hiện | Báo cáo MH (thực hiện hợp đồng, công nợ theo hợp đồng) | Làm lại theo GĐ7 |
| Hồ sơ NCC / mặt hàng | Đọc cùng dữ liệu hợp đồng, giá mua (`supplier_products`), chính sách — không nguồn khai riêng | — |


### GĐ6.3 — Kiểm soát 3 mức, mua lẻ theo khung, rà soát trước chuyển đổi (chốt 29/11/2026)

<!-- [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — theo hướng đã chốt sau GĐ6.1 (đóng góp) -->

**Thứ tự triển khai:** rà soát → chuẩn hoá dữ liệu → cảnh báo → kiểm soát bắt buộc. Không tự sửa dữ liệu lịch sử.

#### Đánh giá ảnh hưởng (rà code + dữ liệu local 29/11)

| Thay đổi | Đang chạy thế nào | Ảnh hưởng nếu đổi | Cách làm an toàn |
|---|---|---|---|
| Kiểm chi nhánh / đăng ký (GĐ6) | **Có hiệu lực ngay**, chặn lúc ghi phiếu | Hợp đồng ghi chi nhánh cho có → shop bị chặn bất ngờ. Local: 1/8 hợp đồng mua có danh sách chi nhánh, 0 phiếu sai | Chuyển thành quy tắc kiểm soát, mặc định **Cảnh báo**; phiếu luôn ghi được Nháp, chỉ mức Chặn mới chặn **duyệt** |
| Thiếu hợp đồng (công tắc GĐ6) | Tắt | Local: 71/75 phiếu mua chưa có hợp đồng | Gộp vào quy tắc kiểm soát, mặc định **Không kiểm**; bật Cảnh báo khi bắt đầu chuyển đổi |
| Lệch giá, vượt hạn mức | Đã có: lệch giá cảnh báo / đỏ, vượt hạn mức chặn duyệt (duyệt ngoại lệ) | Đổi mặc định là đổi nghiệp vụ đang chạy | Mặc định giữ **đúng như cũ** (lệch giá: Cảnh báo; vượt hạn mức: Chặn) |
| Phụ lục theo ngày hiệu lực | Áp lúc duyệt, mọi phiếu thấy giá trị mới | Phiếu trước ngày hiệu lực đang thấy điều khoản mới (sai) | Đọc điều khoản **theo ngày phiếu**: lùi các phụ lục có hiệu lực sau ngày phiếu; phiên bản trên phiếu = 1 + số phụ lục hiệu lực ≤ ngày phiếu |
| Hồ sơ mua lẻ | GĐ6.1: lập mới phải duyệt | Shop chờ duyệt mỗi lần NCC chưa có hồ sơ | HO khai trước hồ sơ (NCC, đơn vị, thời gian, **hạn mức mỗi giao dịch**, hạn mức theo kỳ qua đăng ký); dùng nhiều lần; vượt khung → duyệt ngoại lệ như vượt hạn mức |

#### Cơ chế kiểm soát 3 mức (MH12, một bảng)

`Không kiểm` · `Cảnh báo` (hiện ở Kiểm tra của phiếu + ghi Validation Log) · `Chặn` (lỗi chặn **duyệt**; phiếu vẫn lưu Nháp). Áp cho quy tắc **nội bộ**:

| Mã | Quy tắc | Mặc định |
|---|---|---|
| `hd.thieu` | Phiếu mua không có hợp đồng | Không kiểm |
| `hd.chi-nhanh` | Chi nhánh lập phiếu ngoài phạm vi hợp đồng | Cảnh báo |
| `hd.dang-ky` | Đơn vị chưa đăng ký áp dụng / ngoài thời gian đăng ký | Cảnh báo |
| `gia.lech` | Đơn giá lệch giá hợp đồng / lần nhập trước | Cảnh báo (như cũ) |
| `han-muc` | Vượt hạn mức (công nợ, mua / kỳ, đặt hàng, giá trị hợp đồng, mỗi giao dịch) | Chặn (như cũ, duyệt ngoại lệ) |
| `doi-tra` | Trả hàng vượt tỷ lệ đổi trả của hợp đồng | Cảnh báo |

**Không có chế độ bỏ kiểm** cho ràng buộc bắt buộc: quyền, NCC đúng hợp đồng, hợp đồng nháp / chờ duyệt / huỷ / thanh lý, chưa tới hiệu lực, hết hạn với cam kết mới, kho / chi nhánh, số âm, bút toán.

#### Việc

- [x] A. Bảng kiểm soát 3 mức ở MH12 (`settings.purchase.controls`, `kiem-soat-hop-dong.ts`): kiểm chi nhánh / đăng ký / thiếu hợp đồng thành kiểm tra của phiếu (phiếu luôn lưu Nháp, Chặn = chặn duyệt); lệch giá, vượt hạn mức theo mức (mặc định như cũ); tỷ lệ đổi trả mới; vi phạm ghi Validation Log khi lưu phiếu. Công tắc `requireContract` cũ đọc thành `hd.thieu = Chặn`
- [x] B. `contractTermsAt`: điều khoản ở ngày phiếu = lùi phụ lục hiệu lực sau ngày đó; dùng cho hiệu lực (gia hạn), hạn mức giá trị / mỗi giao dịch, tỷ lệ đổi trả; phiên bản trên phiếu = 1 + số phụ lục hiệu lực ≤ ngày phiếu
- [x] C. Hồ sơ mua lẻ theo khung: ô **Hạn mức mỗi giao dịch** (mọi hợp đồng mua, đổi bằng phụ lục), HD10 có đăng ký áp dụng theo đơn vị (0191) → hạn mức mua / kỳ, công nợ, đặt hàng; dùng nhiều lần; vượt khung = duyệt ngoại lệ. Chỉ lập + duyệt khi NCC chưa có hồ sơ nào hợp lệ
- [x] D. **MH36 Rà soát phiếu mua theo hợp đồng** (khuôn báo cáo hợp đồng MH32–35): thẻ số phiếu vi phạm từng quy tắc + mức đang đặt, bấm lọc, lưới phiếu + nguyên nhân, mở phiếu, xuất Excel; chỉ đọc (`GET /purchase/contract-audit`)
- [ ] Ngưỡng duyệt theo giá trị, sinh đăng ký từ HO: **đã có, để mặc định tắt** — dữ liệu mở rộng được (khung duyệt nhiều cấp của lõi)

### GĐ7 — Theo dõi thực hiện
- [x] MH35 ba thẻ một màn: **Theo hợp đồng** (giá trị · đã đặt · đã nhận sau trả · hoá đơn · đã trả · còn nợ, cột Hết hạn, bấm số hợp đồng mở bước Chứng từ và công nợ) · **Theo đơn vị đăng ký** (`GET /purchase/contract-execution-units`: phân bổ, % đã dùng, ba hạn mức, hạn TT, chính sách cạnh số thực hiện từng đơn vị — so sánh giữa chi nhánh; đơn vị có phiếu chưa đăng ký hiện "chưa đăng ký") · **Chờ duyệt** (`GET /purchase/contract-pending`: hợp đồng, phụ lục, đăng ký — bấm mở đúng bước để duyệt)
- [x] Việc cần làm (Bàn làm việc): đã có hết hạn / sắp hết hạn; thêm kỳ thanh toán hợp đồng quá hạn / đến hạn trong N ngày (MH12) và số hợp đồng / phụ lục / đăng ký chờ duyệt

### GĐ8 — AI đọc hợp đồng
- [ ] Tải PDF / Word / ảnh → gửi dịch vụ AI (`CONTRACT_AI_URL`, chưa cấu hình thì ẩn nút, nhập tay vẫn đủ) → điền sẵn kèm trích dẫn nguồn; người dùng xác nhận từng trường; tệp gốc lưu `document_attachments`

### GĐ9 — Loại hợp đồng khác chạy thật
- [x] Bước *Kỳ thanh toán* của hợp đồng chạy thật cho mọi loại có kỳ (0192): nút **Lập yêu cầu TT** từng kỳ (dùng hộp yêu cầu thanh toán CN05 sẵn có, hiện số yêu cầu đã lập) · **Kỳ đặt cọc** (thuê: thêm một kỳ đúng tiền cọc) · **Nghiệm thu** từng kỳ (cờ DM19 *Nghiệm thu từng kỳ*: dịch vụ, vận chuyển, trưng bày, marketing — cần biên bản; chưa nghiệm thu thì không lập yêu cầu thanh toán, có yêu cầu rồi không bỏ nghiệm thu) · **Đối soát** từng kỳ (cờ *Đối soát từng kỳ*: sàn TMĐT, hợp tác — doanh thu, phí gợi ý theo % phí của hợp đồng, khấu trừ khác → còn thu). Lưu lại lịch giữ nghiệm thu / đối soát theo số kỳ
- [ ] **Cần KTT chốt**: đối soát sàn hiện chỉ ghi nhận số (chưa tự ghi sổ). Hạch toán phí sàn / doanh thu sàn (TK nào, ghi lúc đối soát hay lúc nhận tiền) và hoàn cọc thuê (phiếu thu) — chốt rồi mới tự sinh bút toán

### GĐ11 — Khai là dùng (30/11/2026, theo góp ý demo)
<!-- [2026-11-30 12:30 AM Nguyễn Văn Thủy] HD — demo: giá khai ở mặt hàng "lòi ra không hợp đồng", hạn mức 3 chỗ, nhiều ô chỉ ghi chú (đóng góp) -->
- [x] Giá mua một nguồn: Thêm mặt hàng bước 3 có cột Hợp đồng (tự chọn hợp đồng đang hiệu lực của NCC, mã tự vào hàng hoá); bước Giá mua của hợp đồng có **Đưa N mã vào hợp đồng** (POST `/purchase/contracts/adopt-prices` gắn số hợp đồng cho chính dòng giá — khoá `supplier_products_uniq` không phân biệt hợp đồng nên không trùng)
- [x] Hạn mức công nợ một ô "cả hợp đồng" (nhập thẳng, vẫn là chính sách credit_limit); bỏ ô "tối đa mỗi đơn vị"; hạn mức đơn vị ở Đăng ký ≤ hạn mức cả hợp đồng (máy chủ chặn)
- [x] Ô chỉ ghi chú (giao hàng, vận chuyển, phạt, lãi chậm, ghi chú đổi trả, người ký, đơn vị ký, người phụ trách) bỏ khỏi form → dòng Điều khoản khác (dữ liệu cũ tự chuyển khi lưu)
- [x] Làm cho có tác dụng: Đổi trả trong N ngày (kiểm tra `doi-tra`), Báo trước (ngày) (việc cần làm sắp hết hạn); Hạn mức mỗi giao dịch chỉ hiện ở hồ sơ mua lẻ
- [x] Hạn thanh toán (ngày) của đăng ký đơn vị đã duyệt được dùng: thành điều khoản thanh toán riêng chi nhánh (`withApplicationTerms` nạp vào ctx chính sách — tính hạn, chốt phiếu, quá hạn)
- [x] MH01: ô Giá mua đã khai báo mã chưa theo hợp đồng; thẻ Không theo hợp đồng có Đưa giá vào hợp đồng (hợp đồng đang hiệu lực đầu tiên); hạn mức chung NCC một ô
- [x] Dấu ✓ bước đúng (Kỳ TT / Đăng ký / Phụ lục không còn ✓ theo số chứng từ); Đăng ký đơn vị gọn (hạn mức mua / đặt hàng sau nút, chính sách công nợ không hiện như chính sách chọn)

### GĐ13 — Giai đoạn 2 UX: 3 thẻ, Điều chỉnh, danh sách gọn (30/11/2026)
<!-- [2026-11-30 02:30 AM Nguyễn Văn Thủy] HD — theo bản phân tích UX (tách khai báo HO · áp dụng chi nhánh · theo dõi thực hiện) (đóng góp) -->
- [x] Chi tiết hợp đồng 8 bước → **3 thẻ**: Hợp đồng (thông tin, thanh toán & công nợ, đổi trả, thoả thuận bổ sung, tệp) · Giá & chính sách (hàng hoá, giá, chính sách; loại dịch vụ / thuê: Kỳ thanh toán) · Chi nhánh (phạm vi + đăng ký). Đường dẫn cũ `?buoc=` mở đúng thẻ mới
- [x] **Điều chỉnh** (hợp đồng đã duyệt): sửa trên form → Ghi → bảng Trước / Sau + Hiệu lực từ + Lý do → tự lập phụ lục (Lưu nháp / Gửi duyệt); phần không khoá (tên, ghi chú, phạm vi, hàng hoá, thoả thuận bổ sung) ghi thẳng
- [x] **Xem thực hiện ›** (chứng từ & công nợ); menu **⋯**: Nhân bản · Lịch sử điều chỉnh · Nhật ký · Thanh lý · Huỷ
- [x] "Điều khoản khác" → **Thoả thuận bổ sung** (thu gọn), nút điền nhanh: địa điểm giao, vận chuyển, lãi chậm, phạt, truyền thông, livestream, trưng bày (văn bản, không tự tính)
- [x] Danh sách hợp đồng: Số · NCC · Hết hạn · **CN đăng ký** · Trạng thái (cột khác ẩn, bật ở Cột); thẻ Nháp · Chờ duyệt · Đang hiệu lực · Sắp / đã hết hạn
- [x] MH37 → **Hợp đồng của tôi**: cột Việc cần làm (+ Đặt hàng / Đăng ký / Xem), ô Hạn mức nợ · Còn phải trả · Có thể dùng; chính sách Theo công ty · Áp chung · Khai riêng
- [x] Đơn / phiếu: NCC chỉ có một hợp đồng đang hiệu lực áp cho chi nhánh → tự chọn
- [x] Hồ sơ NCC: 1 nút **Lập chứng từ ▾**, bỏ 4 ô số (một dòng tóm tắt), 4 thẻ Hợp đồng · Giá & chính sách · Chứng từ · Công nợ; tệp, nhật ký, sửa thông tin ở ⋯
- [ ] Kế toán trưởng chốt 7 câu (đăng ký bắt buộc hay tự áp khung, hạn mức tính trên số nào, chi nhánh sửa chính sách đến đâu, áp chung đổi phiên bản, tỷ lệ đổi trả, ngày chọn giá, kết hợp chính sách)

### GĐ12 — Hai luồng HO / chi nhánh (30/11/2026, theo biên bản họp 27/11)
<!-- [2026-11-30 01:30 AM Nguyễn Văn Thủy] HD — HO khai khung 3 bước, chi nhánh đăng ký theo khuôn HO, dùng lại chính sách chi nhánh khác; không thấy số của nhau (đóng góp) -->
- [x] MH37 *Hợp đồng của chi nhánh*: chọn chi nhánh (người giới hạn chi nhánh chỉ chọn được của mình) → hợp đồng HO đang hiệu lực áp cho chi nhánh, tình trạng đăng ký của chính chi nhánh, hạn mức, đã nhận / còn nợ trong năm (GET `/purchase/branch-contracts?branchCode=` — lọc theo phạm vi chi nhánh)
- [x] Bấm dòng: Đăng ký → Gửi duyệt; Chính sách của chi nhánh (phạm vi = chi nhánh); Chính sách chung (HO); Chi nhánh khác đã khai → **Áp chung** (thêm chi nhánh vào phạm vi, một bản) / **Sao chép riêng** (POST `/purchase/policies/branch-share`); hạn mức / hạn TT không dùng lại
- [x] Không trả đăng ký, hạn mức, công nợ của chi nhánh khác (test GĐ12)
- [ ] Tiếp: phụ lục = bấm Sửa hợp đồng đã duyệt tự lập phụ lục (bỏ bước riêng); điều khoản cơ bản (địa điểm giao, vận chuyển, lãi chậm) đưa lại + có tác dụng

### GĐ10 — Chuyển đổi và nghiệm thu
<!-- [2026-11-29 11:30 PM Nguyễn Văn Thủy] HD — GĐ10 đợt 1 theo kết quả MH36 trên dev 29/11 (48 phiếu: 16 thiếu hợp đồng, 3 lệch giá, còn lại 0) (đóng góp) -->
- [x] Phiếu **nội bộ** không cần hợp đồng: NCC loại Nội bộ hoặc MST cùng 10 số gốc với công ty → không báo `hd.thieu`, MH36 bỏ qua (đếm riêng), ô hợp đồng trên phiếu không bắt chọn (`internalPartners`, GET `/purchase/internal-partner/:code`)
- [x] MH36 thẻ **NCC chưa có hợp đồng**: gom phiếu thiếu hợp đồng theo NCC + hợp đồng NCC đang có; nút Lập hợp đồng / Lập hồ sơ mua lẻ — chỉ áp phiếu mới, phiếu cũ giữ nguyên
- [ ] Lộ trình mức: `hd.chi-nhanh`, `doi-tra` (0 vi phạm) → Chặn duyệt; `hd.thieu` Không kiểm → Cảnh báo khi NCC chính có hợp đồng → Chặn; `gia.lech` giữ Cảnh báo. **Chạy lại MH36 trên dữ liệu thật + KTT chốt trước khi đổi**
- [ ] Rà hợp đồng trùng, gắn chứng từ lịch sử, đối chiếu tồn kho / công nợ / sổ trước – sau
- [ ] Checklist: tạo là có nháp + nhật ký · đã duyệt không sửa đè · chứng từ mới có hồ sơ nguồn · truy được phiên bản giá · không ghi sổ trùng · đúng phạm vi chi nhánh · Copy không mang công nợ / chứng từ · không lệch sau chuyển đổi

## 5. Nguyên tắc kỹ thuật

- **Không bảng mới cho lịch sử / phiên bản / tệp / liên kết** — dùng 4 bảng Document Kernel + JSONL (tài liệu 26). Bảng mới chỉ cho chứng từ thật có dòng chi tiết (đăng ký áp dụng).
- Hợp đồng giữ ở `dimensions` (đang có trigger sổ chứng từ, mọi chỗ đang đọc). Trường mới vào `extra`, có schema kiểm ở API.
- Mỗi giai đoạn: migration + test API (lệch chuẩn) + tsc + kiểm chuẩn + chụp màn kiểm + hướng dẫn `docs/huong-dan/*.md`.
- Không xoá mã màn cũ (ACC25, MH29): giữ đường dẫn, đổi nguồn.
