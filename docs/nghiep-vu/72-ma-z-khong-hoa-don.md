# 72. Mã đuôi Z — hàng không hoá đơn
<!-- [2026-12-30 06:40 PM Nguyễn Văn Thủy] MA-Z — chốt 30/12/2026: hàng không hoá đơn dùng mã đuôi Z xuyên suốt; thay phần "bỏ mã Z" của tài liệu 38 và 54 (đóng góp) -->

Thay phần mã hàng của [38](38-chung-tu-khong-hoa-don.md) và [54](54-ban-hang-bill-z.md). Dải số Z, tách phiếu, tồn Z / tồn có hoá đơn giữ như cũ.

## Quy tắc

- Hàng không hoá đơn dùng mã đuôi **Z**: `SP001Z` là bản không hoá đơn của `SP001`.
- Một nghiệp vụ vẫn tách được nhiều phiếu / bill. **Phiếu / bill Z chỉ chứa mã đuôi Z; phiếu / bill có hoá đơn không chứa mã đuôi Z.**
- Kiểm ở máy chủ, chặn cứng, báo đúng mã sai:
  - `Phiếu không hoá đơn (Z) chỉ được chứa mã hàng đuôi Z — mã sai: SP001, SP002`
  - `Phiếu có hoá đơn không được chứa mã đuôi Z — tách sang phiếu Z: SP001Z`
  - Chưa có mã Z trong danh mục thì câu báo nêu mã còn thiếu và nhắc bộ phận IT / quản trị danh mục tạo.
- Hàm dùng chung: `laMaZ`, `kiemMaZ` ở `packages/accounting-contracts/src/costing-formula.ts`.

## Chứng từ và nơi kiểm

| Chứng từ | Phiếu Z (không hoá đơn) | Nơi kiểm |
|---|---|---|
| Mua hàng, trả hàng mua, nhận / xuất quà | ô Hoá đơn = Z, quà không VAT, xuất quà; dòng bỏ tích Xuất VAT (sẽ tách sang phiếu Z) | `modules/mua-hang/domain/src/engine.ts` `taxPathChecks` — mã `tax_path_z` / `tax_path_main`, chặn duyệt |
| Phiếu bán tay, bán buôn, trả hàng bán | số đuôi Z; dòng bỏ tích Xuất VAT; phiếu trả theo phiếu gốc Z | `modules/phieu-ban/api/service.ts` `prepare` (lưu và duyệt) |
| Bán tại quầy | dòng vào bill Z (gắn bill Z / bỏ tích Xuất VAT) | `modules/pos/api/domain/order.ts` `computeOrder` (`POS_BILLZ_MA_Z`, `POS_BILL_MAIN_MA_Z`); chuyển dòng sang bill Z: `modules/pos/api/actions/order-move-to-z.ts` |
| Chuyển kho | lý do KHONG-HD, số đuôi Z, dòng bỏ tích Xuất VAT (trừ chuyển kho Z phần mềm tự nhận ra khi hàng nhập trước chưa có chứng từ mua — tạm Z như "Nhận hoá đơn sau") | `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts` `validate` |
| Chính sách bán (quà / hàng bỏ tích Xuất VAT) | `zGifts`, `noVatGifts`, `noVatItems` phải là mã Z | `apps/api/src/modules/system/rule-contracts/policy-service.ts` `publishPolicy` |

## Đồng bộ sổ thuế

Bản cài sổ thuế (`BOOK_MODE=tax`) nhận chứng từ bán / hoàn có hoá đơn: chứng từ số đuôi Z bỏ cả phiếu, dòng mã đuôi Z bỏ dòng, làm **trước** khi quy mã con về mã cha (`apps/api/src/modules/connections/connection.service.ts`).

## Ai tạo mã Z

Tạo **mới** mã đuôi Z chỉ người có quyền cài đặt toàn đơn vị (`settings:write`) — bộ phận IT / quản trị danh mục. Người khác lưu hoặc nạp mã Z mới bị chặn: `Mã đuôi Z (hàng không hoá đơn) do bộ phận IT / quản trị danh mục tạo` (`apps/api/src/modules/catalog/catalog.service.ts` `saveProduct`, `importCatalog`). Sửa mã Z đã có không đổi.
