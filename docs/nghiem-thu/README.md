# Nghiệm thu tính năng
<!-- [2026-11-02 11:50 AM Nguyễn Văn Thủy] NGHIEM-THU — thư mục phiếu nghiệm thu: một tính năng một phiếu, số liệu thật, kết quả mong đợi, kết quả chạy, biên bản. -->

Mỗi tính năng có **một phiếu nghiệm thu** trong thư mục này. Phiếu là **thước đo duy nhất** để nói một tính năng "xong":
có tình huống bằng số liệu thật, kết quả mong đợi từng con số, kết quả phần mềm chạy ra và xác nhận của bộ phận sử dụng.

Chưa có phiếu ở trạng thái **Đã chốt** thì chưa code. Phiếu chưa **Đạt** thì chưa đưa vào buổi họp tổng hợp.

## Cấu trúc

```
docs/nghiem-thu/
  README.md                      tệp này
  _MAU.md                        mẫu phiếu — chép ra để viết phiếu mới
  <phân hệ>/                     mua-hang, ban-hang, kho, quy, ke-toan, cong-no, tai-san, thue, danh-muc, he-thong
    NT-<MÃ>-<số>-<tên-ngắn>.md   một phiếu = một tính năng / một tình huống lớn
```

- **Mã phân hệ:** `MH` mua hàng · `BH` bán hàng · `KHO` kho · `QUY` quỹ · `KT` kế toán tổng hợp · `CN` công nợ · `TS` tài sản · `THUE` thuế · `DM` danh mục · `HT` hệ thống.
- **Số:** 3 chữ số, tăng dần trong từng phân hệ (`NT-MH-001`, `NT-MH-002`…). Không dùng lại số của phiếu đã bỏ.
- **Tên ngắn:** không dấu, nối bằng gạch ngang, nói đúng việc (`ck-theo-thung-giai-doan`).
- **Không ghi tên người** (người góp ý, kế toán) trong phiếu; ghi **bộ phận** (Phòng kế toán, Kho, Mua hàng…).

## Trạng thái phiếu

| Trạng thái | Nghĩa | Ai chuyển |
|---|---|---|
| Nháp | đang viết tình huống | người nhận yêu cầu |
| Đã chốt | bộ phận sử dụng đồng ý tình huống và kết quả mong đợi — **được phép code** | bộ phận sử dụng |
| Đang làm | đã giao việc (dán §10 sổ tay kèm đường dẫn phiếu) | người làm |
| Chờ nghiệm thu | test tự động khoá đúng số, đã ghi "Kết quả chạy" | người làm |
| Đạt / Chưa đạt | bộ phận sử dụng chạy lại trên phần mềm, ghi biên bản | bộ phận sử dụng |

Phiếu **Chưa đạt** ghi rõ chỗ sai, quay về **Đang làm**. Đổi yêu cầu sau khi đã chốt → sửa phiếu, ghi vào mục "Lịch sử thay đổi", chốt lại.

## Phiếu và trụ cột
<!-- [2026-11-23 05:13 PM Johnny Chu - Chu Hoàng Anh] PHASE-040 — B12 (S040-28): nối phiếu nghiệm thu với tiêu chí trụ cột — trước đây 64 / 64 phiếu không nhắc trụ cột nào nên việc làm xong không hiện thành tiến độ -->

Mỗi phiếu đẩy **một tiêu chí trụ cột** lên một mức, hoặc ghi rõ "không" (sửa lỗi nhỏ, đổi giao diện). Trụ cột là bảng mức đạt của phần mềm ở `docs/standard/tru-cot.json` (màn **HT10**, thẻ **Trụ cột** ở trang chủ phân hệ chỉ hiện tiêu chí của phân hệ đó).

1. **Chọn tiêu chí khi viết phiếu:** mở thẻ Trụ cột của phân hệ, lọc *chỉ tiêu chí chưa đạt*, đọc cột *Khoảng cách* — phiếu lấp đúng khoảng cách đó. Ghi ô **Trụ cột / tiêu chí** ở đầu phiếu: mã `X/DC-6`, mức hiện tại → mức đích.
2. **Khi giao việc:** ô "Tiêu chí trụ cột" ở câu giao việc ([sổ tay §10](../HUONG-DAN-LAM-VIEC.md#10-câu-giao-việc-cho-ai-agent)) chép từ phiếu.
3. **Khi chạy xong:** mục 7 ghi **Tiêu chí lên mức** — test / check nào chứng minh. Mức chỉ đổi khi có bằng chứng.
4. **Khi mở PR:** mô tả PR có dòng `**Trụ cột / tiêu chí:** X/DC-6` và khối *Bằng chứng chạy máy* (mẫu PR). PR đổi luôn mức trong `tru-cot.json` (rồi `node scripts/tru-cot-md.mjs`), hoặc để người duyệt đổi. Bộ chấm `scripts/cham-pr.mjs` đọc dòng này: PR chạm trụ cột mà không khai thì không được tính vào tiến độ.

Mức: **đạt** (phần mềm tự giữ, có test / check) · **một phần** · **tài liệu** (mới có luật, chưa có mã) · **chưa**.

## Quy trình

1. **Viết phiếu** từ `_MAU.md`: mục đích quản trị, khai báo trước, các bước thao tác, số liệu đầu vào, kết quả mong đợi (từng con số + bút toán Nợ / Có + báo cáo phải thấy), các trường hợp lệch chuẩn.
2. **Chốt** với bộ phận sử dụng → trạng thái *Đã chốt*.
3. **Giao việc:** dán khối §10 của [sổ tay làm việc](../HUONG-DAN-LAM-VIEC.md#10-câu-giao-việc-cho-ai-agent), ô "Tình huống nghiệm thu" = đường dẫn phiếu.
4. **Test tự động** ở `apps/api/test/` khoá đúng từng con số của phiếu; tên `describe` mở đầu bằng mã phiếu (`NT-MH-001 — …`) để tìm ngược được.
5. **Ghi kết quả chạy** vào phiếu: ngày, bản code (commit), tệp test, bảng so mong đợi ↔ phần mềm, chênh lệch và lý do.
6. **Nghiệm thu** với bộ phận sử dụng trên phần mềm thật → ghi biên bản, trạng thái *Đạt*.

## Danh sách phiếu

| Mã | Tính năng | Trạng thái |
|---|---|---|
| [NT-MH-001](mua-hang/NT-MH-001-ck-theo-thung-giai-doan.md) | Nhập mua có CK theo thùng / %, chương trình theo giai đoạn, quà, CKTT, hỗ trợ ngoài | Chờ nghiệm thu |
| [NT-MH-004](mua-hang/NT-MH-004-chuyen-hang-xuong-shop.md) | Chuyển hàng xuống shop (MH19): tuỳ chọn làm tròn thùng, phân bổ khi kho thiếu (thiếu nhiều nhất / theo thứ tự shop / chia đều / chỉnh tay); mục ở menu Kho | Đã chốt |
| [NT-MH-005](mua-hang/NT-MH-005-menu-danh-muc.md) | Menu Mua hàng: nhóm "Khai báo" đổi tên thành "Danh mục"; MH12, BH17 gom vào Phần riêng → Cấu hình | Đã chốt |
| [NT-MH-006](mua-hang/NT-MH-006-mau-dang-ky-max-co-san-hang.md) | MH17 phiếu shop đăng ký max: nhập Excel, tệp mẫu có sẵn danh sách mặt hàng | Đã chốt |
| [NT-MH-007](mua-hang/NT-MH-007-chi-nhanh-len-tieu-de.md) | MH17 phiếu hàng mới: chi nhánh lên tiêu đề cửa sổ, bỏ nhãn vàng; MH16 bỏ dải ô đếm | Đã chốt |
| [NT-MH-008](mua-hang/NT-MH-008-mh16-bo-dong-chu-thich.md) | MH16: bỏ dòng chú thích; tệp mẫu nhập Excel có sẵn mặt hàng chưa có max | Đã chốt |
| [NT-MH-009](mua-hang/NT-MH-009-o-so-go-tay.md) | MH16, MH17: ô số gõ tay nhận số lẻ đúng ("1.5" không còn thành 15) | Đã chốt |
| [NT-MH-010](mua-hang/NT-MH-010-mh02-bo-o-dem.md) | MH02: bỏ dải ô đếm, lọc nhanh thành ô chọn "Hiện" | Đã chốt |
| [NT-MH-012](mua-hang/NT-MH-012-don-vi-mua-hang-theo-cay.md) | Đơn vị mua hàng, kho tổng, shop tính theo cây cơ cấu hiện có (không bắt cấp 3, mã xx000) | Đã chốt |
| [NT-MH-013](mua-hang/NT-MH-013-ve-cong-thuc-goi-y.md) | MH18: nút "Về công thức chuẩn" đổi tên "Về công thức gợi ý" | Đã chốt |
| [NT-MH-014](mua-hang/NT-MH-014-mh19-bo-dong-api.md) | MH19: bỏ dòng chú thích API; cột Tồn kho xuất cạnh Thiếu / Chuyển | Đã chốt |
| [NT-MH-015](mua-hang/NT-MH-015-lap-phieu-nhap-tu-don.md) | Đơn đặt đã duyệt: nút "Lập phiếu nhập kho từ đơn" bấm được | Đã chốt |
| [NT-MH-016](mua-hang/NT-MH-016-max-de-nghi-khong-dien-san.md) | MH17 phiếu shop: max đề nghị không điền sẵn gợi ý; nút "Điền max gợi ý" | Đã chốt |
| [NT-MH-017](mua-hang/NT-MH-017-chon-lai-chi-nhanh.md) | MH18, MH16: chọn lại đúng chi nhánh đang xem không treo / không mất số đang sửa | Đã chốt |
| [NT-MH-018](mua-hang/NT-MH-018-mh16-nhap-excel-kiem-ma.md) | MH16 nhập Excel: kiểm mã hàng, mã kho trước khi ghi | Đã chốt |
| [NT-MH-020](mua-hang/NT-MH-020-mh16-bo-theo-ma-hang.md) | MH16: bỏ chế độ "Theo mã hàng", luôn xem theo chi nhánh / shop | Đã chốt |
| [NT-MH-021](mua-hang/NT-MH-021-mh19-bo-cuc-gon.md) | MH19: bố cục gọn, bỏ dải ô đếm (lọc nhanh thành ô "Hiện", số lên nút Chốt) | Đã chốt |
| [NT-MH-019](mua-hang/NT-MH-019-lap-phieu-chuyen-kho-tu-de-nghi.md) | MH19: nút "Lập phiếu chuyển kho" từ đề nghị (KHO01 điền sẵn; duyệt xuất → Đã lên phiếu) | Đã chốt |
| [NT-MH-022](mua-hang/NT-MH-022-mh17-thanh-loc-chuan.md) | MH17, MH16, MH02, MH19: thanh lọc chuẩn như MH11, một chi nhánh một lúc | Chờ nghiệm thu |
| [NT-MH-023](mua-hang/NT-MH-023-mh19-tab-theo-ncc.md) | MH19: mỗi nhà cung cấp một tab (như file Excel công thức đặt hàng), NCC theo quy tắc MH02 | Chờ nghiệm thu |
| [NT-MH-024](mua-hang/NT-MH-024-mh19-gon-bang.md) | MH19: bỏ khung cảnh báo vàng, mỗi kho nhận một tab (thay tab NCC), thanh công cụ gọn một hàng | Chờ nghiệm thu |
| [NT-MH-025](mua-hang/NT-MH-025-mh02-tab-ncc.md) | MH02: mỗi nhà cung cấp một tab (như file Excel công thức đặt hàng); Lập đơn theo tab | Chờ nghiệm thu |
| [NT-MH-026](mua-hang/NT-MH-026-ton-dau-hien-0.md) | MH24, MH25, ACC83: số lượng tồn (tồn đầu, tồn cuối, tồn) không có thì ghi 0 | Chờ nghiệm thu |
| [NT-MH-027](mua-hang/NT-MH-027-an-canh-bao-kho-tong.md) | MH02, MH16, MH17, MH18, MH19: ẩn khung cảnh báo vàng "Chưa nhận được kho tổng" | Chờ nghiệm thu |
| [NT-MH-028](mua-hang/NT-MH-028-mh02-mo-nhieu-don.md) | MH02: lập nhiều đơn đặt thì mở tất cả, mỗi đơn một ô ở thanh dưới; tab tên dài không đè nhau | Chờ nghiệm thu |
| [NT-MH-029](mua-hang/NT-MH-029-mh02-cuon-ngang.md) | MH02 / MH16 / MH19 màn nhỏ: tên nhóm không trôi khi cuộn ngang, bỏ nút gợi ý trùng, thanh công cụ gọn | Chờ nghiệm thu |
| [NT-MH-030](mua-hang/NT-MH-030-gia-mua-bang-0.md) | Giá mua khai bằng 0 có chủ đích: lập / duyệt được đơn đặt, phiếu nhập giá 0; cảnh báo lệch giá không "Infinity%" | Chờ nghiệm thu |
| [NT-MH-031](mua-hang/NT-MH-031-o-gia-hop-dong-go-0.md) | Bảng giá mua hợp đồng / giá NCC: gõ 0 thì ô hiện 0, không trở lại "chưa thiết lập" | Chờ nghiệm thu |
| [NT-MH-032](mua-hang/NT-MH-032-thue-tren-dong-gia-mua.md) | Thuế suất trên dòng giá mua (hợp đồng / giá NCC): mã chưa khai thuế bắt buộc chọn, không tự lấy 8%; loại thuế lấy từ danh mục | Chờ nghiệm thu |
| [NT-MH-033](mua-hang/NT-MH-033-thue-theo-gia-hop-dong.md) | Đơn đặt / phiếu nhập lấy thuế suất theo dòng giá hợp đồng; tính thử không còn lỗi "Mã số thuế: không được để trống" | Chờ nghiệm thu |
| [NT-MH-038](mua-hang/NT-MH-038-hoa-don-bi-thay-the.md) | Hoá đơn đầu vào "Bị thay thế" trên cổng thuế: không sửa, không huỷ, không lập chứng từ | Chờ nghiệm thu |
| [NT-MH-035](mua-hang/NT-MH-035-don-dat-gia-0.md) | Đơn đặt hàng / phiếu nhập mua có dòng hàng mua chưa có giá: vẫn lập / duyệt được, hỏi xác nhận trước | Chờ nghiệm thu |
| [NT-MH-036](mua-hang/NT-MH-036-don-da-lap-nhap-mua.md) | Đơn đặt hàng: trạng thái "Đã lập nhập mua" ở danh sách MH11 và đầu form đơn | Chờ nghiệm thu |
| [NT-MH-037](mua-hang/NT-MH-037-sua-gia-don-dat.md) | Đơn đặt hàng: đơn giá sửa tay được (tự điền sẵn giá hợp đồng / giá NCC) | Chờ nghiệm thu |
| [NT-MH-050](mua-hang/NT-MH-050-mh11-dau-phieu-chia-nhom.md) | MH11 — đầu phiếu chia 3 nhóm (Nhà cung cấp · căn cứ · Chứng từ · Thanh toán), Diễn giải một hàng | Chờ nghiệm thu |
| [NT-MH-051](mua-hang/NT-MH-051-mh11-danh-sach-gon.md) | MH11 danh sách theo khung chung (thanh nút một hàng, Bộ lọc, cột Trạng thái / Chức năng), bảng giãn kín màn, Xem nhanh cao cố định, thanh nút một hàng; bỏ dòng gợi ý phím trên phiếu mua | Chờ nghiệm thu |
| [NT-MH-052](mua-hang/NT-MH-052-phieu-mua-o-chon-tro-ly.md) | Phiếu mua: ô có + theo chuẩn chung (Hợp đồng), bỏ nút "Chọn…" trùng việc, ô ngày đủ rộng, Trợ lý mua hàng ở thanh công cụ mép phải | Chờ nghiệm thu |
| [NT-MH-053](mua-hang/NT-MH-053-cho-ghi-tang-2411.md) | Mua TSCĐ / CCDC / CP chờ phân bổ cách "Chờ ghi tăng": phiếu mua Nợ 2411 không bắt khai thẻ; lập thẻ sau ghi Nợ 211 / 213 / 242 / Có 2411; báo cáo số dư chờ ghi tăng, cảnh báo khoá kỳ | Chờ nghiệm thu |
| [NT-MH-054](mua-hang/NT-MH-054-bang-dong-cong-ghim-chuc-nang.md) | Phiếu mua: dòng Cộng kẻ ô theo cột (tổng SL / CK / tiền / thuế đúng ô), bỏ "Điền mặt hàng của NCC · Ctrl + V" dưới dòng trống, ô Tên NCC thẳng hàng; DataGrid tự ghim cột cuối "Chức năng" | Chờ nghiệm thu |
| [NT-MH-055](mua-hang/NT-MH-055-sua-thanh-tien-dong.md) | Phiếu mua: sửa tay Thành tiền chưa thuế / Tiền thuế của dòng cho khớp hoá đơn GTGT (lệch làm tròn); đổi SL / giá / CK / thuế suất thì về số tính; lệch quá SL dòng chỉ cảnh báo | Chờ nghiệm thu |
| [NT-MH-056](mua-hang/NT-MH-056-pham-vi-gioi-han-don-vi.md) | Hợp đồng mua hàng: ô chọn đơn vị ở Giá và chính sách, form chính sách, phiếu đặt hàng theo hợp đồng chỉ hiện đơn vị trong Phạm vi áp dụng (cấp cha mờ); đổi phạm vi mà giá / chính sách đã khai ngoài phạm vi thì cảnh báo, vẫn ghi | Chờ nghiệm thu |
| [NT-HT-001](he-thong/NT-HT-001-so-do-to-chuc.md) | Sơ đồ tổ chức làm gốc: cây 3 cấp, gắn chi nhánh, mua hàng theo cây, bộ lọc cây chi nhánh / kho | Chờ nghiệm thu |
| [NT-KHO-001](kho/NT-KHO-001-ton-o-chon-hang-theo-kho-xuat.md) | Ô chọn mặt hàng ở phiếu chuyển kho hiện tồn theo kho xuất, ngày phiếu | Đã chốt |
| [NT-KHO-002](kho/NT-KHO-002-kiem-ke-kho.md) | Kiểm kê kho theo lô / HSD: biên bản kiểm kê → xác minh → quyết định xử lý; chênh lệch vào 1381 / 3381, hàng kém phẩm chất sang kho cách ly, tất toán theo quyết định | Đã chốt |
| [NT-KHO-003](kho/NT-KHO-003-chan-xuat-am.md) | Công tắc "Cho phép xuất quá số tồn" — chặn ở màn lập tay trong kế toán (đã làm KHO01; MH11 chưa) | Chờ nghiệm thu |
| [NT-KHO-004](kho/NT-KHO-004-hang-giu-ho-chi-so-luong.md) | Hàng nhận giữ hộ (KNB) chỉ ghi số lượng: bỏ giá trị dòng kho giữ hộ, chặn chuyển giữ hộ ↔ của mình, giá vốn tính riêng | Đã chốt |
| [NT-KHO-005](kho/NT-KHO-005-acc83-tach-chuyen-kho.md) | ACC83 Tổng hợp tồn kho: tách chuyển kho khỏi nhập / xuất, tổng cộng bỏ trùng chuyển kho nội bộ | Chờ nghiệm thu |
| [NT-KHO-006](kho/NT-KHO-006-tong-so-luong-ben-phai.md) | KHO01 Phiếu chuyển kho: ô "Tổng số lượng" ở góc phải như các phiếu khác | Chờ nghiệm thu |
| [NT-KHO-007](kho/NT-KHO-007-kiem-ke-khong-du-chat-luong.md) | Biên bản kiểm kê: gộp Kém PC + Mất PC thành "Không đủ chất lượng" | Chờ nghiệm thu |
| [NT-KHO-008](kho/NT-KHO-008-kiem-ke-them-dong-tay.md) | Biên bản kiểm kê: nút "+ Thêm dòng" cho hàng / lô / HSD không có trong sổ | Chờ nghiệm thu |
| [NT-KHO-009](kho/NT-KHO-009-giao-dien-khung-nghiep-vu-kho.md) | Giao diện khung chung cho KHO08 / KHO09 / KHO01 / KHO02 (như mua hàng) | Chờ nghiệm thu |
| [NT-KHO-010](kho/NT-KHO-010-duyet-phieu-nhap-xuat-kho-lap-o-kho.md) | Phiếu nhập / xuất kho lập ở Kho: Ghi = chờ duyệt, Duyệt mới ghi sổ (quyền duyệt riêng) | Chờ nghiệm thu |
| [NT-KHO-011](kho/NT-KHO-011-quyen-thu-kho-va-kiem-ke.md) | Vai Nhân viên làm thủ kho (lập phiếu kho, chuyển, nhận, kiểm kê nháp); quyết định kiểm kê chỉ Kế toán trưởng, 4 quyền kiểm kê rủi ro cao | Chờ nghiệm thu |
| [NT-KHO-012](kho/NT-KHO-012-kho04-giao-dien-khung.md) | KHO04 Đề nghị điều chuyển theo giao diện khung chung (thanh nút, bảng gọn, hộp phiếu toàn màn) | Chờ nghiệm thu |
| [NT-KHO-013](kho/NT-KHO-013-de-nghi-duyet-roi-lap-chuyen-kho.md) | Đề nghị điều chuyển: Duyệt tách khỏi lập phiếu, phiếu chuyển kho lập nháp rồi sửa, thêm kho nhập | Chờ nghiệm thu |
| [NT-KHO-014](kho/NT-KHO-014-tra-phan-nhan-thieu.md) | Chuyển kho nhận thiếu: bên nhận nhập đủ, tự lập phiếu chuyển trả nháp về bên chuyển đúng lô, hạn dùng | Chờ nghiệm thu |
| [NT-KHO-015](kho/NT-KHO-015-van-hanh-kho.md) | KHO12 Kiểm soát nội bộ: cận date theo lô (30 / 15 / 7 ngày, hết hạn), điều chuyển trong kỳ kèm lô / hạn dùng, lệch điều chuyển (nhận thiếu, từ chối, đi đường quá hạn) | Chờ nghiệm thu |
| [NT-KHO-016](kho/NT-KHO-016-kho08-hien-chung-tu-kiem-nhap.md) | KHO08 hiện chứng từ nghiệp vụ kiêm phiếu nhập kho (mua hàng, nhận chuyển kho…) dạng dòng chỉ xem, bấm mở chứng từ gốc <!-- [2026-12-16 04:00 PM kiennt] NT-KHO-016 (đóng góp) --> | Chờ nghiệm thu |
| [NT-KHO-017](kho/NT-KHO-017-kiem-ke-quet-ma.md) | Biên bản kiểm kê: ô quét / tra mã (mã vạch, mã hàng NCC, mã hàng, tên) — hàng chưa có thì thêm dòng, đã có thì nhảy tới dòng <!-- [2026-12-17 09:30 PM kiennt] NT-KHO-017 (đóng góp) --> | Chờ nghiệm thu |
| [NT-KHO-019](kho/NT-KHO-019-trace3-truy-xuat-nguon-goc.md) | Trace 3 cho nhà phân phối: tạo VnUid theo lô, đợt nhập hoặc mặt hàng, chọn đơn vị tính, in tem; quét tùy chọn khi xuất; tra nguồn gốc (kèm đặc tả module) <!-- [2026-12-27 05:57 PM khanhtd] NT-KHO-019 (đóng góp) --> | Đã chốt |
| [NT-KHO-020](kho/NT-KHO-020-kiem-ke-dien-thoai-ksnb.md) | Kiểm kê trên điện thoại (giao nhiệm vụ, đếm mù, đếm lần hai, biên bản → KHO02) và kiểm soát nội bộ (bảng chỉ số KSNB01, xử lý cảnh báo KSNB05) <!-- [2026-12-19 11:45 AM kiennt] NT-KHO-020 (đóng góp) --> <!-- [2026-12-22 03:20 PM kiennt] NT-KHO-020 — về Nháp: đổi yêu cầu 2a / 2b / 2c, chờ chốt lại (đóng góp) --> <!-- [2026-12-30 04:05 PM kiennt] NT-KHO-020 — mã vào dev (#2979) (đóng góp) --> | Nháp (mã đã vào `dev`, chờ chốt lại) |
| [NT-QUY-001](quy/NT-QUY-001-dinh-kem-chung-tu-goc.md) | Đính kèm chứng từ gốc trên phiếu tiền, phiếu chuyển tiền, phiếu kho | Đã chốt |
| [NT-QUY-002](quy/NT-QUY-002-acc51-54-du-chung-tu-cua-but-toan-tien.md) | ACC51–54 thấy đủ chứng từ của mọi bút toán tiền: khung tiền từ chứng từ khác ở cả bốn màn phiếu, gom theo chi nhánh và ngày ghi sổ của dòng sổ, hiện phiếu tay lỗi định khoản | Đã chốt |
| [NT-DM-001](danh-muc/NT-DM-001-bo-ten-tieng-anh-tai-khoan.md) | Bỏ tên tiếng Anh của tài khoản (ACC1, API, Excel, dữ liệu mẫu, CSDL — chép giá trị cũ sang bảng lưu) | Nháp |
| [NT-DM-002](danh-muc/NT-DM-002-sua-loi-danh-muc.md) | Sửa lỗi danh mục mức cao, trung bình: thêm trùng mã ghi đè, xoá cha còn con / mục đang dùng, vòng nhóm cha, gợi ý NCC ngừng | Chờ nghiệm thu |
| [NT-DM-003](danh-muc/NT-DM-003-nhap-xuat-excel.md) | Xuất Excel dùng được để nhập lại (tiêu đề cột, đường dẫn nhóm hàng, thuế suất bắt buộc khi nhập mặt hàng mới); nhập giá bán từ Excel ở DM14 | Đã chốt |
| [NT-DM-004](danh-muc/NT-DM-004-nhap-excel-don-vi-tinh.md) | Nhập Excel danh mục đơn vị tính (DM15): khứ hồi xuất → nhập, khoá theo tên ĐVT | Chờ nghiệm thu |
| [NT-DM-005](danh-muc/NT-DM-005-nhap-excel-cac-danh-muc.md) | Nhập Excel cho các màn danh mục còn thiếu: ACC43, DM18, DM08, DM04, DM09, DM05, DM14 (danh sách bảng giá), ACC41, ACC41A | Chờ nghiệm thu |
| [NT-DM-006](danh-muc/NT-DM-006-nhan-ban-va-thanh-nut.md) | Nút Nhân bản ở các màn danh mục (trừ DM10); thanh nút: nút chức năng bên trái, kiểu xem / lọc bên phải | Chờ nghiệm thu |
| [NT-DM-007](danh-muc/NT-DM-007-nhap-excel-co-cau-to-chuc.md) | DM16 Cơ cấu tổ chức: nhập Excel bằng trình nhập chung (Cơ cấu / Phòng ban / Cửa hàng / Kho), tệp Xuất có cả phòng ban riêng của cửa hàng | Chờ nghiệm thu |
| [NT-DM-008](danh-muc/NT-DM-008-nhap-gia-ban-trinh-nhap-chung.md) | DM14 Bảng giá: nhập giá bán ở lưới giá bằng trình nhập chung (tệp mẫu, ghép cột, kiểm tra, tệp lỗi) | Chờ nghiệm thu |
| [NT-DM-009](danh-muc/NT-DM-009-ma-nhom-trung-khac-nganh.md) | DM11: mã nhóm hàng không trùng nhóm cùng cha và tên nhóm cha; khác cha được trùng (form thêm / sửa, API, nhập Excel) | Chờ nghiệm thu |
| [NT-DM-010](danh-muc/NT-DM-010-nhan-o-nhom-hang.md) | DM11: đổi tên ô — Tên ngành, Mã hoá, Mô tả (không bắt buộc); form + Excel + hướng dẫn | Đã chốt |
| [NT-DM-011](danh-muc/NT-DM-011-mst-doi-tuong-theo-ngay-hieu-luc.md) | DM12 / DM13: đổi MST, tên, địa chỉ theo ngày hiệu lực (lùi ngày khi đối tác báo trễ); mục Lịch sử MST; rà hoá đơn lệch MST ở HT08 | Chờ duyệt |
| [NT-DM-012](danh-muc/NT-DM-012-loai-thue-co-dinh-theo-quy-dinh.md) | ACC43 Loại thuế cố định theo quy định nhà nước (6 loại, có hiệu lực); bỏ Chiều đầu vào / đầu ra; bỏ ô Tài khoản — TK thuế theo ACC41, TSCĐ tự 1332; chứng từ cũ giữ nguyên | Chờ chữ chốt lõi |
| [NT-DM-013](danh-muc/NT-DM-013-ma-bien-the-duoi-so.md) | DM10: mã biến thể — phần cuối nhận cả chữ số (phần đầu vẫn chỉ chữ cái); mã cha suy từ 9 số đầu | Đã chốt |
| [NT-DM-014](danh-muc/NT-DM-014-sua-loi-danh-muc-20-11.md) | Sửa lỗi kiểm thử 20/11: nhập Excel mặt hàng đối chiếu nhóm với ngành / nhãn; loại kho giữ hộ khoá TK; nhập / xuất Excel loại kho đủ cột | Đã chốt |
| [NT-DM-015](danh-muc/NT-DM-015-xuat-nhom-hang-6-cot.md) | DM11: tệp Xuất / Nhập Excel nhóm hàng chia 6 cột Mã / Tên ngành, nhãn, nhóm | Đã chốt |
| [NT-DM-016](danh-muc/NT-DM-016-khach-hang-dien-thoai-nhap-excel.md) | DM12: "Di động" → "Điện thoại"; nhập Excel khách hàng đủ cột của form, cột liên kết tra theo tên | Đã chốt |
| [NT-DM-017](danh-muc/NT-DM-017-mau-nhap-gia-co-san-hang.md) | DM14: tệp mẫu nhập giá có sẵn mọi mặt hàng / ĐVT của bảng giá (giá đang có điền sẵn) | Đã chốt |
| [NT-DM-018](danh-muc/NT-DM-018-bien-the-chi-ma-cuoi.md) | DM10: mã biến thể chỉ thêm ở cuối mã cha (bỏ ô chữ đầu; mã mới có chữ đầu bị chặn) | Đã chốt |
| [NT-DM-019](danh-muc/NT-DM-019-ma-nhom-khi-nhap-excel.md) | Nhập mặt hàng từ Excel: bước kiểm tra hiện mã ngành / nhãn / nhóm như DM11 (không hiện mã nội bộ) | Chờ nghiệm thu |
| [NT-DM-020](danh-muc/NT-DM-020-thoi-han-su-dung.md) | Thời hạn sử dụng của mặt hàng (ngày / tháng 30 ngày / năm 365 ngày, tính từ NSX hoặc ngày nhập): phiếu nhập tự tính hạn dùng | Chờ nghiệm thu |
| [NT-DM-021](danh-muc/NT-DM-021-thue-gtgt-mat-hang-khong-bat-buoc.md) | Thuế suất GTGT của mặt hàng không bắt buộc; POS không bán mã chưa khai thuế, phiếu bán / mua bắt chọn thuế tay, khuyến mại / phí ship báo lỗi thay vì tính 0% | Chờ nghiệm thu |
| [NT-DM-025](danh-muc/NT-DM-025-gia-ban-co-dinh.md) | Giá bán cố định (bảng TU-DONG): giá vốn bình quân × quy đổi × (1 + % lãi) × (1 + thuế bán ra), tròn gần nhất 500 đ; thiếu giá vốn / % lãi giữ giá cũ; khai giá một đầu mối DM14 (DM10 chỉ xem, Nhập Excel đơn giá tất cả hoặc không) | Chờ nghiệm thu |
| [NT-DM-026](danh-muc/NT-DM-026-khai-thue-mat-hang.md) | DM10: ô Khai thuế trên mặt hàng (mặc định tích; mã đuôi Z luôn không). Bỏ tích: máy bán vẫn thu tiền, doanh thu, giá vốn, tồn; dòng không lên hoá đơn điện tử, trừ tồn không HĐ | Chờ nghiệm thu |
| [NT-DM-027](danh-muc/NT-DM-027-gia-ban-theo-gia-mua-ncc.md) | Giá bán cố định tính từ **giá mua NCC cao nhất** (mọi NCC, mọi chi nhánh, chưa thuế, ĐVT gốc), chưa có thì giá vốn bình quân; sửa giá mua ghi lại ngay; DM10 / DM14 ghi nguồn giá, bấm mở MH38 / ACC49 | Chờ nghiệm thu |
| [NT-DM-029](danh-muc/NT-DM-029-khoan-muc-truc-tiep-chi-phi-chung.md) | Khoản mục chi phí gắn một TK 641 / 642 và cờ **trực tiếp shop / chi phí chung**; báo cáo chi phí chưa gắn đơn vị (thiếu / sai khoản mục, khoản mục trực tiếp ở đơn vị cấp trên), kế toán trưởng chấp nhận có lý do; tổng theo đơn vị <!-- [2026-12-15 02:30 PM kiennt] NT-DM-029 (đóng góp) --> | Đã chốt |
| [NT-KT-001](ke-toan/NT-KT-001-phan-bo-chi-phi-chung-xuong-shop.md) | Phân bổ chi phí chung HO / chi nhánh xuống shop theo trọng số hạng: chạy thử, duyệt (người chạy không tự duyệt), ghi sổ có mã lần chạy, đảo khi chạy lại; tỷ lệ ngày, làm tròn; bảng kê, P&L shop / chi nhánh, chi phí theo hạng (màn ACC11) <!-- [2026-12-15 02:30 PM kiennt] NT-KT-001 (đóng góp) --> | Đã chốt |
| [NT-KT-002](ke-toan/NT-KT-002-so-tai-san-theo-so-cai.md) | Sổ tài sản ACC85 theo sổ cái, thêm cột ĐVT / Số lượng (lọc chi nhánh = phần đã ghi sổ, thẻ điều chuyển hiện ở cả hai nơi); gợi ý điều chuyển CCDC đúng BR-08c.1; lập thẻ từ chứng từ mua điền sẵn SL / ĐVT <!-- [2026-12-17 09:45 PM kiennt] NT-KT-002 (đóng góp) --> | Chờ nghiệm thu |

Bộ 25 tình huống mua hàng cũ: `docs/kiem-thu/ke-hoach-test-mua-hang.xlsx` và test `apps/api/test/mua-hang-25-tinh-huong.test.ts`.
