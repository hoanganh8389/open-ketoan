# 39. Hàng NCC chưa ghép mã — nhập kho ngay, ghép mã sau

<!-- [2026-12-04 07:30 PM Nguyễn Văn Thủy] HD — kế hoạch: nhập mua theo mã / tên hàng NCC khi chưa huấn luyện mã mình; ghép mã bằng phiếu có duyệt (đóng góp) -->

## 1. Yêu cầu (04/12/2026)

- Hoá đơn / phiếu nhập có dòng **chưa biết là mã nào bên mình** vẫn nhập kho được ngay. Tồn, chuyển kho, sổ cái, báo cáo chạy bình thường.
- Mọi dòng chứng từ mang **Mã NCC · Tên NCC · Mã hàng NCC · Tên hàng NCC**. Mã / tên bên mình là thông tin bổ sung, có thì hiện.
- **Không tạo mặt hàng rác ở DM10** (mặt hàng DM10 phải khai nhóm hàng, loại hàng…).
- Huấn luyện (ghép hàng NCC → mã mình) làm sau, bằng **phiếu ghép mã có người duyệt**. Ghép xong, chứng từ / báo cáo mở lại hiện theo mã mình; hoá đơn sau tự nhận.

## 2. Mô hình

Lõi tách hai tầng (tài liệu core 06): **định danh** `items` (item_id bất biến, tên, ĐVT gốc) và **danh mục** `products` (DM10). Sổ kho, sổ cái, giá vốn,
báo cáo tồn đã chạy theo item_id, không cần dòng DM10.

**Hàng NCC chưa ghép** = một định danh tạm, KHÔNG có dòng DM10:

| Bảng | Nội dung |
|---|---|
| `supplier_items` (mới) | một dòng / cặp (NCC, khoá hàng NCC): mã hàng NCC nếu có, không thì tên chuẩn hoá (`nameKey`) + ĐVT; mã tạm, item_id, trạng thái chờ ghép / đã ghép, mã mình + tỉ lệ khi ghép |
| `items` | tên = tên hàng NCC, ĐVT gốc = ĐVT NCC, `attributes.provisional = 'ncc'` |
| `item_codes` | `sku` = mã tạm `~000001` (dòng chứng từ dùng mã này), `external:ncc` = `<mã NCC>|<khoá>` |

Cùng NCC + cùng khoá → cùng mã tạm (giao lần sau cộng dồn tồn). Chỉ cấp khi **thật sự nhập kho**; hoá đơn chi phí không cấp.

## 3. Cửa lõi phải mở (rà 04/12/2026)

| # | Chỗ | Sửa |
|---|---|---|
| 1 | `document.service.ts` `ensureProducts` — tự thêm DM10 cho mã lạ sau khi ghi sổ | bỏ qua mã tạm |
| 2 | `draft-items.ts` `unknownSkus`, `preflight.ts` | coi mã tạm là đã biết |
| 3 | `gia-mua.ts` `unitsOf` | không có ĐVT DM10 → ĐVT gốc của định danh |
| 4 | lineage, `costing.service.ts` (kiểm nhập giá vốn, tên ở chi tiết lượt tính) | lấy tên / ĐVT từ `items` khi không có DM10 |

## 4. Ghép mã (phiếu ghép mã)

Phiếu: hàng NCC (mã tạm) → mã mình + **tỉ lệ ĐVT** (1 Thùng NCC = 48 Hộp mình). Nháp → Duyệt (người khác). Duyệt:
1. Ghi `supplier_item_aliases` (đã học) → hoá đơn sau tự nhận mã mình.
2. Tồn còn dưới mã tạm ở từng kho → **chuyển mã trong kho**: xuất mã tạm, nhập mã mình × tỉ lệ, cùng giá trị, cùng TK kho (không đổi số dư sổ cái).
   Cách này xử lý được khác ĐVT (thùng → hộp), giá vốn đi theo giá trị chuyển. (Hướng "gộp item_id + giá vốn theo root" ở core 06 §8.1
   không xử lý khác ĐVT và đụng giá vốn của lõi — để sau.)
3. Mã tạm chuyển "đã ghép", ẩn khỏi danh sách chờ; chứng từ cũ vẫn mang mã tạm + cột NCC, hiện thêm "→ mã mình".

Đã làm (04/12/2026, local): đề nghị chọn mã mình + ĐVT mình tương ứng 1 ĐVT NCC (tỉ lệ lấy ở ĐVT đã khai của mặt hàng, chưa khai → báo lỗi ô ĐVT);
người đề nghị không tự duyệt (403); duyệt = ghi "đã học" + phiếu điều chỉnh kho hai chiều mục đích GHEP-MA (tự tạo, TK = TK hàng tồn kho ACC41) mỗi kho còn tồn,
số `GM-<mã tạm>-<n>`, giá trị = tồn × đơn giá bình quân nhập của mã tạm; tồn âm → chặn. Từ chối phải ghi lý do, về "chờ ghép".
Sổ chứng từ chung (Document Kernel, 0208): `mua-hang.item_mapping:<id>`, loại `inventory.item_mapping`, chờ duyệt → pending, đã ghép → done,
bị từ chối → draft; liên kết `ledger` tới từng phiếu `mua-hang.ghep-ma:<id>-<n>`. Hoá đơn sau của hàng đã ghép không cấp lại mã tạm.

Chỉnh 05/12/2026 (theo chỉ đạo): **nhận diện mã chuyển hẳn về phiếu ghép** — hoá đơn NCC thôi chọn mã (dòng chưa nhận diện hiện "chưa ghép mã",
nút **Ghép mã** mở phiếu ghép chỉ các dòng đó). Mỗi dòng chờ ghép có ô mã bên mình, gợi ý giống tên (%, cùng bộ nhận diện hoá đơn),
**+ Tạo mã mới** điền sẵn tên / ĐVT / thuế / giá NCC gần nhất; ĐVT bên mình kèm tỉ lệ; "Đề nghị n dòng đã chọn". Nhiều mã NCC ghép về cùng một mã mình.
Cột phụ (NCC, mã tạm, kho, giá gần nhất, ghi chú) ẩn sẵn, bật ở Cột. **Tạm chưa phân quyền**: người đề nghị tự duyệt được.

## 5. Giai đoạn

| GĐ | Nội dung | Trạng thái |
|---|---|---|
| 1 | `supplier_items` + mã tạm; cửa lõi (tự thêm DM10, mã lạ, ĐVT); MH22 lập phiếu nhập với dòng chưa ghép (không chặn) | ĐÃ LÀM 04/12 (local), test hang-ncc-chua-ghep |
| 2 | Cột NCC trên dòng phiếu mua, báo cáo tồn hiện "chưa ghép" | ĐÃ LÀM 05/12 (local): dòng phiếu mua có mã NCC dưới tên + nhãn "chưa ghép mã"; Tổng hợp tồn kho gắn nhãn ở dòng mã tạm |
| 3 | Phiếu ghép mã + duyệt + chuyển mã trong kho | ĐÃ LÀM 04/12 (local): 0207–0208, MH22 › Thiết lập › Hàng NCC chưa ghép mã; test hang-ncc-chua-ghep |
| 4 | Chuyển xuống cửa hàng: chặn mã tạm (máy bán chỉ biết mã mình) | ĐÃ LÀM 05/12 (local): KHO01 chặn khi chi nhánh nhập là cửa hàng (branches.level = shop); test hang-ncc-chua-ghep |

## 6. Phép thử nghiệm thu

1. Hoá đơn 2 dòng chưa ghép → phiếu nhập duyệt được; DM10 không thêm dòng; sổ kho có 2 mã tạm; sổ cái Nợ 1561 / Có 331x đủ tiền.
2. Hoá đơn sau cùng NCC, cùng mã hàng NCC → cùng mã tạm, tồn cộng dồn.
3. Chuyển kho mã tạm giữa hai kho tổng được.
4. Ghép mã tạm (thùng) → mã mình (hộp × 48) khi còn tồn: tồn mã mình tăng × 48, giá trị không đổi, đối chiếu kho ↔ sổ cái khớp.
5. Hoá đơn sau khi ghép tự nhận mã mình.
