# NT-BH-096 · BH18: mở được chương trình đã ngừng / hết hạn; một giao diện duy nhất (bỏ form KmForm)
<!-- [2026-12-07 10:06 AM Võ Hoàng] NGHIEM-THU — NT-BH-096: tạo phiếu, Đã chốt (Hoàng 07/12): đọc đúng bản mới nhất của mã bỏ qua thời gian hiệu lực, chương trình đã ngừng / hết hạn mở form sửa được, bỏ hẳn form KmForm, chương trình không chuyển được sang form thống nhất thì ẩn khỏi danh sách (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — BH18 Chương trình khuyến mại (module `pos`, giao diện) + API chính sách của open-ketoan (`core.policy.list`) |
| Bộ phận yêu cầu | Bán hàng (Hoàng) — lỗi thấy trên máy local 07/12 |
| Ngày tạo | 07/12/2026 |
| Trạng thái | **Chờ nghiệm thu** — Võ Hoàng chốt 07/12/2026 (§2); code + test xong 07/12/2026 (§5) |
| Liên quan | [NT-BH-049](NT-BH-049-khuyen-mai-du-nhu-plugin-cu.md), [NT-BH-081](NT-BH-081-sua-khuyen-mai-ap-ngay.md), [NT-BH-084](NT-BH-084-bh18-gom-man-chinh-sach.md) |
| Trụ cột / tiêu chí | không đổi sổ / chứng từ / khuôn luật; API chính sách thêm một tham số tuỳ chọn, mặc định giữ nguyên (máy bán, plugin không đổi) |

## 1. Hiện trạng

- **Lỗi:** bấm đúp chương trình **đã ngừng / hết hạn** ở BH18 (vd `TGS_1126_15` ngừng, chạy tới 02/12; `TGS_1126_09`; `R1-BXGY-01`, `R1-BXGY-02`) → báo "Không đọc được nội dung khuyến mại … tại ngày 2026-12-07". Màn đọc nội dung qua `GET /api/v1/policies?at=hôm nay`; API bỏ chương trình có thời gian (Từ / Đến ngày trong nội dung) không phủ ngày hỏi, nên không có nội dung để mở. Nhân bản / Ngừng cũng gọi cùng chỗ.
- **Hai giao diện:** chương trình thuộc 8 loại cũ mở bằng form `PolicyForm` (như plugin cũ, chốt 27/11); chương trình không chuyển được sang 8 loại đó (giảm theo bậc `tiered@1`, mua X tặng Y bản 1, mua bất kỳ / mua đủ, nhiều cách giảm lẫn nhau…) và nháp của chúng mở bằng form `KmForm` khác hẳn — gây khó hiểu. Phần mềm mới, chưa có chương trình thật thuộc các loại đó (trên máy local chỉ dữ liệu thử: `KM-THU-BAC`, `KM-THU-CN01`, `KM-THU-QUA`, `KM-THU-QUA-CN02`, `E2E-QUA-CHON-*`, `E2E-NHIEU-DONG-*`).

## 2. Cách làm (Hoàng chốt 07/12)

| # | Việc | Chốt |
|---|---|---|
| M1 | Đọc nội dung để mở | API `GET /api/v1/policies` thêm tham số tuỳ chọn `key`: có `key` thì trả **bản mới nhất đã phát hành** của mã đó kèm nội dung, **không lọc theo thời gian trong nội dung**. Không có `key` → như cũ (máy bán, plugin, etag không đổi) |
| M2 | Chương trình đã ngừng / hết hạn | Bấm đúp **mở form, sửa được** như chương trình đang chạy (vd sửa Đến ngày để chạy lại → bản mới áp từ hôm nay, qua duyệt như NT-BH-081). Nhân bản, Ngừng cũng đọc theo M1 |
| M3 | Một giao diện | **Bỏ hẳn `KmForm`** (và các mẫu ẩn Flash sale / Khai trương / Sinh nhật, chọn 9 loại mới). Thêm / sửa / nháp chỉ dùng `PolicyForm`; chương trình Có hạn mức vẫn dùng form hạn mức riêng như hiện nay |
| M4 | Chương trình không chuyển được | **Ẩn khỏi danh sách** thẻ Khuyến mại và thẻ Nháp / chờ duyệt. Vẫn ở sổ chính sách; máy bán vẫn áp nếu còn hạn (không đổi luật) |

## 3. Kiểm thử nghiệm thu

| Bước | Kết quả mong đợi |
|---|---|
| Bấm đúp `TGS_1126_15` (đã ngừng, tới 02/12) | Mở form `PolicyForm` đúng nội dung bản mới nhất (Đến ngày 02/12), không báo lỗi |
| Sửa Đến ngày `TGS_1126_15` thành 31/12, lưu + duyệt | Bản mới áp từ hôm nay; danh sách Đang chạy; máy bán áp lại |
| Nhân bản / Ngừng chương trình đã hết hạn | Không báo lỗi đọc nội dung |
| `GET /api/v1/policies?domain=sale` (không `key`) | Như cũ: không có chương trình đã ngừng, etag không đổi |
| `GET /api/v1/policies?domain=sale&key=TGS_1126_15` | Một dòng, bản mới nhất, có `params` |
| Danh sách thẻ Khuyến mại / Nháp | Không còn `KM-THU-BAC`, `KM-THU-QUA`, `E2E-QUA-CHON-*`…; không chỗ nào mở `KmForm` |
| + Thêm, sửa nháp loại cũ | Chỉ `PolicyForm` |

## 4. Ngoài phạm vi

- Ngừng / xoá các chương trình thử trên máy local.
- Đổi luật tính của máy bán với các khuôn ẩn.

## 5. Kết quả chạy
<!-- [2026-12-07 10:18 AM Võ Hoàng] NGHIEM-THU — NT-BH-096: kết quả chạy, trạng thái Chờ nghiệm thu (đóng góp) -->

Chạy trên máy local 07/12/2026 (nhánh `fix/nt-bh-096-bh18-mot-giao-dien`, từ `origin/main`).

| Bước §3 | Phần mềm |
|---|---|
| Bấm đúp `TGS_1126_15` (đã ngừng, tới 02/12) | Màn đọc `GET /api/v1/policies?domain=sale&key=TGS_1126_15&at=…` — `at` = ngày áp của bản mới nhất nếu sau hôm nay, ngày áp đến nếu trước hôm nay, còn lại hôm nay (`paramsAt`); API có `key` không lọc thời gian trong nội dung → có `params`, mở `PolicyForm` (test API: chương trình ngừng có `validTo` < hôm nay vẫn trả bản 2 kèm `params`) |
| Sửa Đến ngày thành 31/12, lưu + duyệt | Như NT-BH-081: bản nháp áp từ hôm nay (`editEffectiveFrom`), duyệt → bản mới; danh sách theo bản đang chạy |
| Nhân bản / Ngừng chương trình đã hết hạn | Cùng `loadParams` theo mã → không còn lỗi "Không đọc được nội dung khuyến mại …" |
| `GET /api/v1/policies?domain=sale` (không `key`) | Như cũ: không có chương trình đã ngừng; `etag` tính theo công thức cũ, hai lần gọi (có một lần gọi `key` ở giữa) cùng `etag`, cùng danh sách |
| `GET /api/v1/policies?domain=sale&key=…` | Một dòng, bản mới nhất (bản 2), có `params`; `at` = hôm qua → bản 1 (vẫn chọn bản theo hiệu lực sổ); mã không có → rỗng |
| Danh sách thẻ Khuyến mại / Nháp | Ẩn khi `hienTrenBh18` = sai (không có nội dung, hoặc `oldFromParams` trả null): `tiered@1`, `buy_x_get_y@1`, `buy_x_get_y@2` kiểu any / all, `price_lines@2` lẫn cách giảm, `order_gift@1` → ẩn; 8 loại cũ → hiện |
| + Thêm, sửa nháp loại cũ | Chỉ `PolicyForm`; form KmForm và tệp bản đồ lỗi của nó đã xoá; hộp "Thêm chương trình có hạn mức" và form hạn mức giữ nguyên |

Cách ẩn ở thẻ Khuyến mại (M4): danh sách hôm nay (`/api/v1/policies?domain=sale`) cho nội dung của chương trình đang chạy; chương trình **không có nội dung ở đó** (đã ngừng / hết hạn / sắp chạy) được đọc thêm theo mã — mỗi mã một lần gọi `?key=&at=paramsAt(bản mới nhất)` — rồi mới quyết định ẩn / hiện, không phụ thuộc hôm nay. Thẻ Nháp dùng nội dung của chính bản nháp.

| Bộ test | Kết quả |
|---|---|
| `modules/pos/test/bh18-mot-giao-dien.test.ts` (thuần: `paramsAt`, `hienTrenBh18`, 8 loại cũ hiện, 6 khuôn không chuyển được ẩn) | 20 / 20 đạt |
| `modules/pos` toàn bộ (`npx vitest run --root . test`) | 42 tệp, 400 / 400 đạt |
| `apps/api/test/nt-bh-096-bh18-mo-ct-da-ngung.test.ts` (máy chủ thật, theo §3) | 5 / 5 đạt |
| Test máy chủ liên quan (apps/api): nt-bh-016, nt-bh-081, nt-bh-038, nt-bh-025, nt-bh-012, policy-api, phase-031-purchase-contracts | đạt hết (31 / 31 lượt 1 gồm test mới; 97 / 97 lượt 2) |
| `tsc` `apps/api` | không lỗi |
| `tsc` `modules/pos/web` | 1 lỗi có sẵn trên `main` (`PolicyForm.tsx` TS2418, kiểu `QtyRow` của cột HSD) — không do phiếu này |
| `node tests/conformance/selfcheck.mjs` | ĐẠT (71 đạt · 24 nợ cũ · 3 cảnh báo · 0 không đạt) — sau khi bỏ nhắc KmForm ở NT-BH-037 và README module pos |
| Lượt 2 (nhánh đã gộp `origin/main` mới nhất; và bản gộp thử thêm `origin/dev`) | `modules/pos` 400 / 400; `nt-bh-096` 5 / 5; policy-api, policy, policy-retire, policy-review, policy-registry, policy-events, policy-insight + nt-bh-096: 8 tệp, 63 / 63 đạt; `npm run typecheck` 0 lỗi trên nhánh (bản gộp dev: 6 lỗi `buyMode` ở tệp mua-hang đến từ dev, phiếu này không đụng) |
<!-- [2026-12-07 10:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-096: selfcheck đạt, kết quả lượt 2 (đóng góp) -->

Ghi chú / lệch:
- Phiếu NT-BH-037 (dòng 29) và `modules/pos/README.md` (dòng 49) đã sửa: bỏ dấu huyền quanh đường dẫn KmForm, ghi rõ "đã bỏ ở NT-BH-096, nay chỉ còn PolicyForm" (hai tệp đã thêm vào dòng giữ chỗ).
- Hàm của form cũ trong `model.ts` (`emptyForm`, `toParams`, `fromParams`…) giữ lại vì test có sẵn (khuyen-mai, khuyen-mai-du-nhu-cu, promo của modules/pos; nt-bh-016, nt-bh-081 của apps/api) còn dùng; chỉ bỏ `draftToForm` ở `Drafts.tsx` (không còn ai dùng).
- Mỗi lần mở thẻ Khuyến mại gọi thêm một lần `?key=` cho mỗi chương trình không chạy hôm nay (đã ngừng / hết hạn / sắp chạy). Số chương trình lớn dần thì nên gộp thành một lần gọi (vd `key` nhận nhiều mã) — đề xuất, chưa làm.
