# NT-BH-151 · Dữ liệu khuyến mại cho website shop local — lượt theo khách tra theo SĐT, lô hàng, nhóm / nhãn
<!-- [2026-12-30 02:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-151: website shop local tự tính khuyến mại BH18 cần hạn mức theo khách và dữ liệu nhóm / nhãn / lô của kế toán; Võ Hoàng chốt 30/12 (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — máy bán POS (`modules/pos/`): mở rộng `GET /api/v1/m/pos/promo/quota`; Mua hàng: nguồn tuỳ chọn ở `GET /api/v1/purchase/stock-ledger/docs` (NT-BH-150) |
| Bộ phận yêu cầu | Bán hàng: Võ Hoàng, 30/12/2026 |
| Ngày tạo | 30/12/2026 |
| Trạng thái | **Chờ nghiệm thu**. Đã chốt 30/12/2026 (Võ Hoàng); code và test thử trên máy local |
| Liên quan | [NT-BH-025](NT-BH-025-ctkm-duyet-han-muc-bao-cao.md) (hạn mức lượt), [NT-BH-049](NT-BH-049-khuyen-mai-du-nhu-plugin-cu.md) (lượt theo khách `@khach`), [NT-BH-064](NT-BH-064-khuyen-mai-theo-lo-han-dung.md) (khuyến mại theo lô / HSD), [NT-BH-150](NT-BH-150-so-kho-chung-tu-ve-website.md) (sổ kho theo chứng từ); cầu nối website `open-ketoan-bridge` |
| Trụ cột / tiêu chí | không. Không thêm quyền (dùng `catalog:read` vé thu ngân đã mang), không migration, không ghi sổ, không đổi khoá website, không đổi action / manifest đã đăng ký |

## 1. Hiện trạng (rà 30/12)

- Shop `local` bán trên website, tự tính khuyến mại theo chương trình BH18 đã chép về. Hai loại chương trình chưa tính được ở website:
  - **Hạn mức lượt mỗi khách** (`@khach`, "Lượt mỗi khách" ở BH18): website nhận diện khách bằng **SĐT**, kế toán đếm lượt theo **mã khách**; lượt khách đã dùng chỉ có ở kế toán (`mod_pos.promo_uses`, máy bán + phiếu bán BH10). `GET /promo/quota` chỉ trả hạn mức theo cửa hàng.
  - **Chương trình theo nhóm hàng (kể cả nhóm cha) / nhãn hàng / lô – hạn dùng**: Core tính bằng nhóm, nhãn của mặt hàng và lô dự kiến xuất (hạn sớm trước) ở kho mặc định của chi nhánh. Website chưa có đường đọc lô bằng quyền vé thu ngân (`/api/v1/lots*` cần `reports:read` / `documents:read`).
- Nhóm hàng (cây, có nhóm cha), nhãn hàng, mã → nhóm / nhãn đã có đường đọc Core bằng `catalog:read`: `GET /api/v1/item-classes/:kind` (kind `group` / `brand`), `GET /api/v1/products` (`groupCode`, `brandCode`). Cầu nối đang gọi hai đường này cho danh mục.

## 2. Cách làm (đã chốt 30/12)

- **Một đường đọc có sẵn, thêm tham số tuỳ chọn** — `GET /api/v1/m/pos/promo/quota` (action `pos.promo.quota`, quyền `catalog:read`). Không gửi tham số mới thì kết quả **như cũ** (không có khoá `customer` / `lots`).
- **Lượt theo khách** — `phone=<SĐT>` (bỏ ký tự không phải số, ít nhất 9 chữ số, thiếu → 400):
  - Khách = như máy bán tra SĐT: khách đang dùng có **mã = SĐT**, hoặc ô Di động / Điện thoại trùng đủ chữ số. Nhiều khách cùng SĐT → **mã = SĐT đứng đầu, còn lại mã nhỏ nhất** (khách chính). Máy bán tra SĐT (`/customers/lookup`) theo cùng thứ tự (trước đây khi trùng thì tuỳ CSDL).
  - `customer.code` = khách chính (chưa có khách → `null`); `customer.partners` = mọi mã khách mang SĐT đó (để website thấy trường hợp trùng).
  - `customer.items[]` = chương trình có hạn mức theo khách: `quota`, `used` = lượt **khách chính** đã dùng (chưa trả, mọi cửa hàng, máy bán + phiếu bán BH10), `left`. Đúng cách đếm máy chủ chặn lúc nhận đơn. `keys` rỗng = mọi chương trình có hạn mức theo khách; `exclude` bỏ lượt của đơn / phiếu đang xét.
  - Lượt của đơn bán **trên website** chưa nằm trong `used` (kế toán chỉ đếm máy bán + phiếu bán): website cộng lượt của chính mình.
- **Lô hàng** — `lots=1` (`lotSkus=A,B` lọc mã): `lots.warehouseCode` = kho Core dùng khi dự phân lô cho khuyến mại (kho mặc định của chi nhánh, không có → `''`); `lots.items[]` = lô còn tồn > 0 ở kho đó: `sku`, `itemId`, `lotNo`, `expDate`, `qty` (ĐVT nhỏ nhất), xếp theo mã, **hạn sớm trước, không hạn sau cùng**, cùng hạn theo số lô. Website dự phân lô dòng giỏ theo đúng thứ tự này (phần thiếu tồn lô = lô trống, không khớp lọc lô nào), như Core.
- **Nhóm / nhãn** — dùng lại đường Core có sẵn (không viết mới): `GET /api/v1/item-classes/:kind` với kind `group` (`code`, `name`, `parentCode`) và `brand`, `GET /api/v1/products` (`groupCode`, `brandCode`). Phạm vi nhóm của chương trình khớp khi một `groupCodes` nằm trong **nhóm của mặt hàng hoặc mọi nhóm cha**.
- **Sổ kho theo chứng từ (NT-BH-150)** — thêm nguồn **tuỳ chọn** `ghep-ma` (`mua-hang.ghep-ma:`, phiếu chuyển mã khi ghép mã hàng NCC: mã tạm −, mã của mình + cùng kho). Phải ghi rõ `sources=ghep-ma`; không ghi `sources` thì vẫn bốn nguồn cũ. Cân tồn đầu kỳ `khoi-dau:can-ton:` **không trả** (website có tồn lịch sử riêng).

## 3. Kiểm thử nghiệm thu

Khách `KH151-A` (Điện thoại `0901 111 222`), `KH151-B` (Di động `0901.111.222`); hạn mức `KM151-K1` 2 lượt / khách, `KM151-K2` 1 lượt / khách, `KM151-CH` 5 lượt / cửa hàng. Lượt đã ghi: K1 của A (đơn o1), K1 của A đã trả (o2), K1 của B (o3), K2 của A (o4). Chi nhánh `N151` hai kho `N151-BAN` (mặc định), `N151-PHU`; phiếu mua: `SUA151` lô S-XA 5 (hạn +30 ngày), S-GAN 4 (+10), lô trống 2 ở kho bán, S-PHU 9 (+5) ở kho phụ; `KEO151` K-1 7 (+60).

| # | Tình huống | Kết quả mong đợi |
|---|---|---|
| T1 | Gọi như cũ (`keys=KM151-CH`) | `{ branch, items: [KM151-CH 5/0/5], limits: [] }`, không có `customer` / `lots` |
| T2 | `phone=0901 111 222` | `code` KH151-A, `partners` [KH151-A, KH151-B]; K1 2/1/1, K2 1/1/0 (o2 đã trả, o3 của B không đếm); máy bán tra SĐT ra KH151-A |
| T3 | `keys=KM151-K1,KM151-CH&exclude=o1` | `items` chỉ KM151-CH; `customer.items` K1 2/0/2 |
| T4 | Thêm khách mã `0901111222`; SĐT chưa có khách; SĐT 5 số | khách mã = SĐT đứng đầu, used 0; `code: null`, đủ lượt; 400 |
| T5 | `branch=N151&lots=1` | kho `N151-BAN`; KEO151 K-1 7; SUA151 S-GAN 4, S-XA 5, lô trống 2; không có S-PHU; trùng thứ tự và số với Core `GET /api/v1/lots/suggest` (kho mặc định) |
| T6 | `lotSkus=KEO151`; chi nhánh không lô | chỉ K-1; `[]` |
| T7 | Vé thu ngân `pos:sell, catalog:read`; vé chỉ `pos:return` | đọc được `customer` + `lots`; 403 |
| T8 | Nhóm cha / con, nhãn, mặt hàng gắn nhóm con + nhãn | `item-classes/group` có `parentCode`; `item-classes/brand` có nhãn; `products` có `groupCode`, `brandCode` |
| NT-BH-150 #10 | Phiếu chuyển mã `mua-hang.ghep-ma:150-1` (N150-SUA −2, N150-SUA2 +2, kho bán) | không `sources` → không trả; `sources=ghep-ma` → một chứng từ, nguồn `ghep-ma`, hai dòng đúng dấu; `sources=kho,ghep-ma` có cả hai |

## 4. Kết quả chạy

| | |
|---|---|
| Ngày chạy | 30/12/2026, thử trên máy local (CSDL test riêng) |
| Bản code (commit) | nhánh `feat/nt-bh-151-du-lieu-km-website` |
| Test tự động | `apps/api/test/nt-bh-151-du-lieu-km-website.test.ts`, `apps/api/test/nt-bh-150-so-kho-chung-tu.test.ts` (#10) |

| # | Mong đợi | Phần mềm | Chênh |
|---|---|---|---|
| T1 | kết quả như cũ | đúng | 0 |
| T2–T4 | khách chính, lượt khách chính, trùng SĐT, chưa có khách, 400 | đúng | 0 |
| T5–T6 | lô kho mặc định, hạn sớm trước, trùng Core | đúng | 0 |
| T7 | vé thu ngân đọc được, thiếu quyền 403 | đúng | 0 |
| T8 | nhóm / nhãn qua đường Core có sẵn | đúng | 0 |
| NT-BH-150 #10 | `ghep-ma` chỉ khi ghi rõ | đúng | 0 |

- 8/8 + 10/10 đạt. Thử đột biến: bỏ lọc kho mặc định ở lô → T5, T7 đỏ.
- Bộ liên quan chạy lại đạt: `nt-bh-025-ctkm-duyet-han-muc`, `nt-bh-003-pos-khuyen-mai`, `nt-bh-099-pham-vi-khuyen-mai`, `nt-bh-115-han-dung-cho-bot`, `nt-bh-029-tao-khach`, `sec-08-ve-pos-chi-nhanh`, `pos-settings-read`, `phan-quyen-module`, `uar-main`. Đỏ có sẵn trên dev (chạy lại trên dev chưa sửa cũng đỏ): `nt-bh-030-tra-hang-dot-3` §3 dòng 9, `sdk-modules.contract` phần `nhan-su`.

## 5. Biên bản nghiệm thu

| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|

## 6. Lịch sử thay đổi

| Ngày | Thay đổi |
|---|---|
| 30/12/2026 | Tạo phiếu, Võ Hoàng chốt cách làm (lượt theo khách theo SĐT, lô theo kho mặc định, nhóm / nhãn dùng đường Core, `ghep-ma` tuỳ chọn, không trả cân tồn đầu kỳ) |
