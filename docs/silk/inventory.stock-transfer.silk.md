---
silk: bizcity_silk_thread@1
id: inventory.stock-transfer
title: Chuyển kho (KHO01)
intent: Chuyển hàng giữa kho hoặc chi nhánh: đầu xuất ghi xuất, đầu nhận xác nhận số thực nhận, giá trị đi qua hàng đang chuyển.
keywords: [chuyển kho, KHO01, hàng đang chuyển, stock transfer, nhận hàng, phạm vi chi nhánh, quyền theo phía, bên xuất, bên nhận, người lập tự duyệt]
version: 0.3.0
language: vi
repo: hoanganh8389/open-ketoan
commit: 08ce6714f7f9c00a0401006b814df609d9685fb7
updated: 2026-12-20
origin: retrospective
spec: mixed
implementation: partial
verification: reported
acceptance: pending
sharing: library
consent_ref: [docs/silk/CONSENT.md]
contributors: [gh:Thuy2k]
requires: [catalog.item-identity, accounting.posting-traceability]
related: [accounting.internal-unit-boundary, inventory.transfer-request, inventory.short-receipt-return]
---

<!-- [2026-12-13 05:05 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — Silk nháp trích từ tài liệu và mã hiện hữu (Golden Case 1); chưa được người nghiệp vụ duyệt. -->
<!-- [2026-12-13 07:44 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — thêm loại quy tắc để nạp dần -->
<!-- [2026-12-13 10:01 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — chia sẻ vào Open Library theo docs/silk/CONSENT.md -->
<!-- [2026-12-15 11:08 PM Johnny Chu - Chu Hoàng Anh] MAT-16d — silk reconcile báo quy tắc bị chạm; đọc diff, cập nhật quy tắc, ghim lại b68e8fe61 -->
<!-- [2026-12-19 11:53 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — EVOLVE: R01, R05 theo nhận nhiều lần (D048-8); thêm R07 phạm vi theo phía (PHASE-028 S028-25/26/28), R08 phiếu một đầu (D048-9) -->
<!-- [2026-12-20 12:55 AM Johnny Chu - Chu Hoàng Anh] SCG-8 — thêm R09 tách quyền KHO01 theo thao tác (S028-27, #2111) -->
<!-- [2026-12-20 09:12 AM Johnny Chu - Chu Hoàng Anh] SCG-8 — R07 mở xem từ một trong hai phía (#2137); Q2 đã chốt, mã chờ S048-19 -->

# Silk — Chuyển kho (KHO01)

> Cần tài liệu nghiệp vụ, flow hay mockup cho yêu cầu mới trên Silk này? Đó là **bản tiếp theo**, viết theo khuôn 20 mục: https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/skills/business-specification/KHUON.md

> Bản nháp. Trạng thái lấy theo tài liệu tại commit ghim; đợt trích này không chạy lại test.

## Ý định

Phiếu chuyển hai đầu. Đã có mã cho chuyển nội bộ; cặp mua bán giữa hai pháp nhân (R-INV-8) chưa có.

## Quy tắc hiện hành

| ID | Loại | Quy tắc | Nguồn |
|---|---|---|---|
| R01 | invariant | Hai vế sổ. Xuất: Nợ tài khoản trung gian / Có kho xuất. Mỗi lần nhận: Nợ kho nhận / Có **cùng** tài khoản trung gian, theo số thực nhận. Tài khoản tra theo khoá cấu hình: cùng đơn vị hạch toán dùng `goods_in_transit` (mặc định 1579); khác đơn vị dùng `internal_receivable_goods` (mặc định 13681). Chuyển giữa hai kho cùng chi nhánh không sinh bút toán. Giá trị do giá vốn tháng điền | `docs/nghiep-vu/17-chuyen-kho.md` · `packages/kernel/src/modules/posting/rules/stock.rule.ts#buildTransferParts` · `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#postOut` · `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#postNhan` |
| R02 | invariant | Kho đi khác kho đến; cùng chi nhánh phải khác kho; mã tạm "~" không chuyển tới shop | `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#validate` |
| R03 | policy | Âm kho theo chính sách `bizcity.kho.negative_stock`: mặc định cảnh báo, `block` thì chặn | `docs/nghiem-thu/kho/NT-KHO-003-chan-xuat-am.md` · `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#chanXuatAm` |
| R04 | policy | Tách hàng không xuất VAT: dòng bỏ tích "Xuất VAT" (thay cột Z cũ) sang phiếu Z số = số phiếu + "Z", lý do `KHONG-HD`, là chứng từ con; mọi dòng không xuất thì chính phiếu thành phiếu Z; chỉ tách ở phiếu nháp; còn dòng chưa tách thì không duyệt xuất | `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#tachZTransfer` · `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#chuaTachZ` · `docs/nghiem-thu/ban-hang/NT-BH-124-xuat-vat-tren-dong.md` |
| R05 | invariant | Đầu nhận kế thừa đúng lô đầu xuất đã ra, qua mọi lần nhận. Nhận thiếu, nhận tiếp, trả hàng, biên bản: xem `inventory.short-receipt-return` | `docs/nghiep-vu/16-lo-hang.md` · `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#postNhan` |
| R06 | policy | Khác pháp nhân phải có cặp bán / mua nội bộ — chưa có mã | `docs/rules/RULE-INVENTORY.md` |
| R07 | invariant | Khi đơn vị bật giới hạn theo chi nhánh, quyền tính theo **phía của phiếu**, đọc ở máy chủ. Bên nhận: nhận, bỏ nhận, từ chối, xác nhận điều chỉnh, lập phiếu trả, lập biên bản. Bên xuất: mọi lệnh còn lại. **Mở xem** phiếu theo mã thì chỉ cần làm việc ở một trong hai phía. Chi nhánh đang chọn trên màn (`X-Chi-Nhanh`) không quyết định | `apps/api/src/modules/access/quyen-chi-nhanh.ts#LENH_BEN_NHAN` · `docs/phases/PHASE-028-CORE-AUTHORIZATION-PLUGIN-ROLE-EDITOR/82-B-LITE-CHUOI-PHAN-QUYEN.md` |
| R08 | decision | Phiếu một đầu chưa xác định được chi nhánh bên kia: vẫn ghi lượng, **không** định khoản giá trị, khoá kỳ bị chặn tới khi khai ánh xạ. Cùng hay khác đơn vị: xem `accounting.internal-unit-boundary`. Thiếu thông tin không có nghĩa là cùng đơn vị (D048-9) | `packages/kernel/src/modules/inventory/costing.service.ts` · `packages/kernel/src/modules/inventory/inventory.diagnostics.ts` · `docs/phases/PHASE-048-DOCUMENT-FRAMEWORK-LEAN/17-THIET-KE-W3-W4.md` |
| R09 | policy | Mỗi thao tác một quyền: lập, sửa, **duyệt xuất**, điều chỉnh, **duyệt điều chỉnh**, nhận, từ chối, huỷ. Lập phiếu trả theo quyền nhận. Lập hoặc sửa kèm xuất luôn cũng đòi quyền duyệt xuất. Tách này theo **vai trò**, chưa theo người | `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#canDuyetXuat` · `modules/phan-quyen/permissions/kho.json` · `docs/phases/PHASE-028-CORE-AUTHORIZATION-PLUGIN-ROLE-EDITOR/82-B-LITE-CHUOI-PHAN-QUYEN.md` |

## Luồng

`draft → shipped → receiving → received`. `receiving` = đã nhận một phần, còn số chờ. `rejected` chỉ khi chưa nhận lần nào; `cancelled`; luồng điều chỉnh; bỏ nhận lùi lại một lần.

## Bản đồ hiện thực

- `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts`
- `db/migrations/0099_phieu_chuyen_kho.sql`, `db/migrations/0145_chuyen_kho_nhap_dieu_chinh.sql`, `db/migrations/0256_chuyen_kho_nhan_nhieu_lan.sql`
- Phạm vi theo phía: `apps/api/src/modules/access/quyen-chi-nhanh.ts`
- `apps/web/src/phan-he/kho/chuyen-kho/`
- Hướng dẫn: `docs/huong-dan/kho-phieu-chuyen-kho.md`

## Test

`apps/api/test/phieu-chuyen-kho.test.ts` · `apps/api/test/chan-xuat-am.test.ts` · `apps/api/test/golden-chuyen-kho-doi-ma.test.ts` · `apps/api/test/document-framework-048-w3.test.ts` · `apps/api/test/ck-2dau-duyet-nhan-phieu-bu.test.ts` · `apps/api/test/kho01-pham-vi-theo-phia.test.ts` · `apps/api/test/kho01-tach-quyen.test.ts`

## Bằng chứng

`docs/nghiem-thu/kho/NT-KHO-003-chan-xuat-am.md` ghi chan-xuat-am 7/7 và 126 test liên quan đạt (27/11/2026). Chạy lại 19/12/2026 ở mã `0fcba4fde`, CSDL test mới: phiếu chuyển kho 9/9, phiếu một đầu 2/2, phạm vi theo phía 13/13, chạy lại 20/12 sau #2137 là 14/14 (trong đó H4 là `it.fails`: hành vi còn sai), nhận nhiều lần 4/4. Chan-xuat-am chưa chạy lại.

## Nghiệm thu

NT-KHO-003 "Chờ nghiệm thu" (phần trả hàng mua MH11 chưa làm); `docs/nghiem-thu/kho/NT-KHO-005-acc83-tach-chuyen-kho.md` "Chờ nghiệm thu". Không thấy phiếu cho cả KHO01.

## Lịch sử

10/11/2026 bản đầu; 15/11 thêm nháp; 27/11 chặn âm; 10/12 trả phần nhận thiếu; 11–12/12 tách Z; 15/12 (0.2.0) dòng cần tách là dòng bỏ tích Xuất VAT (NT-BH-124), ghim lại `b68e8fe61` sau `silk reconcile`; 19/12 (0.3.0) nhận nhiều lần (#2050, #2062), phạm vi theo phía (#2051, #2055, #2086), phiếu một đầu (#2053), tách quyền (#2111), mở xem từ một trong hai phía (#2137) — hồi cứu (retrospective), không tính là bằng chứng native.

Câu cũ bị thay ở 0.3.0: R01 "nhận Nợ 1561 / Có 1579" đúng khi hai chi nhánh cùng đơn vị hạch toán; khác đơn vị thì bên nhận ghi Có cùng tài khoản phải thu nội bộ hàng mà bên xuất đã ghi Nợ.

## Mâu thuẫn chưa giải

- `docs/nghiep-vu/17-chuyen-kho.md` còn chữ cũ "ghi phiếu = xuất" cạnh luồng nháp mới.
- R-INV-8 mô tả cặp nội bộ mà mã chưa có.
- **Bên nhận hàng khác đơn vị (Q2, chốt 20/12):** từ ngày đơn vị bật chính sách `mapping`, bên nhận ghi Có phải trả nội bộ. Mã tại commit ghim vẫn ghi Có `internal_receivable_goods` như R01; phần đổi ở S048-19 chưa vào `main`. Chưa bật `mapping` thì giữ cách cũ.
- **Tự lập rồi tự duyệt xuất còn được phép** khi một người có cả hai quyền (ca H4, `it.fails`): R09 mới tách theo vai trò, tách theo người chờ PHASE-028 P4. Không hiểu ca H4 xanh là đã chặn.

## Dùng lại

Đi qua KHO01 và cửa ghi sổ có thẩm quyền. Không tự ghi bảng kho hay bút toán trong module khác.

## Ghi công

Theo tài liệu: Nguyễn Văn Thủy (nghiệp vụ 17, tách Z); kiennt, yêu cầu Phòng kế toán (NT-KHO-003, 005); Võ Hoàng (NT-BH-124: Xuất VAT trên dòng). D048-8, D048-9, B-lite: Johnny Chu chốt.

## Nguồn

`docs/nghiep-vu/17-chuyen-kho.md`
