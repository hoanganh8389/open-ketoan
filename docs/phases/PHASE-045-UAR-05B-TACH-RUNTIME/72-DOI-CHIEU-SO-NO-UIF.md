# PHASE-045 · 72 — S045-25: đối chiếu sổ nợ UIF (8 hay 18) và kết quả cổng UIF trên `dev`
<!-- [2026-12-10 04:18 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-25: chủ dự án 2026-12-10 "làm luôn a, b, c": việc b = đối chiếu sổ nợ UIF, chỉ đo và lập tài liệu -->

> **Người đọc:** chủ dự án, nhóm nghiệp vụ tài sản / mua hàng (Thủy), phiên ADR-0017 · K2 + K3, lane T open-silk (người giữ bộ kiểm UIF).
> **Phạm vi:** chỉ đo và phân loại. Không sửa mã, không sửa `bizcity.uif-no.json`, không đổi bộ kiểm. Mỗi việc đề xuất ở §5 cần dòng giữ chỗ riêng (R-FLOW-1).
> **Liên quan:** [40 checklist · S045-25](40-MASTER-CHECKLIST.md) · [70 §10](70-PHAN-TICH-CHI-DAO-045-046.md) · [66 đặc tả v1.1](66-DAC-TA-CHUYEN-GIAO-DOCUMENT-UIF-v1.1.md) §I0, §I4.

## 1. Kết luận ngắn

1. **"8" và "18" đều đúng, đo ở hai thời điểm khác nhau.** Lần đo đầu (06/12) tính cả 10 câu `UPDATE` trong migration; bộ kiểm thôi quét migration từ open-silk `99c0d7e3` (06/12 11:26, "AC-3 skips migrations"), còn 8 chỗ ở mã ⇒ `bizcity.uif-no.json` ghi 8. Dòng giữ chỗ UIF-CANON (12:20) vẫn dùng số cũ 18.
2. **Hôm nay đo được 9, không phải 8.** Chỗ thứ chín ở `ghep-ma.ts` vào `dev` ngày 07/12 (`e32f174c`), sau khi sổ nợ đã ghi, và **không bị chặn** vì cổng UIF không chạy trong hook trước khi đẩy hay CI của open-ketoan.
3. **Trong 9 chỗ, chỉ 4 là nợ UIF thật** (đổi trạng thái / người giữ của thẻ tài sản). 4 chỗ ở `ghep-ma.ts` đổi trạng thái **ghép mã NCC** (`supplier_items`) — bộ kiểm bắt nhầm vì tên bảng có chữ "item". 1 chỗ là khôi phục mặt hàng từ thùng rác (trạng thái danh mục, không phải bước vòng đời).
4. **Ba cổng chặn khác vẫn đỏ:** AC-1.strict (chưa có loại theo hồ sơ vàng `raw_material`), AC-5 (chưa có test đường vàng qua `recordItemSteps`), AC-6 (chưa khai sự kiện `<module>.item.stepped`). Lõi beta.15 (đã ghim, #1239) xuất đủ hàm qua SDK, nên cả ba làm được ngay.

## 2. Mốc đo

| Thứ | Giá trị |
|---|---|
| open-ketoan | `dev` `889479f0` (lõi ghim `0.8.0-beta.15`) |
| Bộ kiểm | open-silk `main` `62362524`, `tools/kiem-uif-ung-dung.mjs` |
| Chuẩn | bizcity-platform `main` `080402e` (`bizcity_item_lifecycle@1` 1.4.0), qua `BIZCITY_PLATFORM_DIR` |
| Lệnh | `BIZCITY_PLATFORM_DIR=<bizcity-platform> node tools/kiem-uif-ung-dung.mjs --app <open-ketoan>` (và thêm `--strict`) |
| Ngày | 2026-12-10 16:15 |

## 3. Kết quả cổng

| Cổng | Kết quả | Ghi chú |
|---|---|---|
| AC-1.declared | ✔ | 7 loại: `hang_ban`, `qua` → goods · `vat_tu` → consumable · `trung_bay`, `ccdc` → tool · `tai_san` → fixed_asset · `dich_vu` → service |
| AC-1.strict | ✘ | `SC-UIF-4`: chưa khai loại nào theo hồ sơ vàng `raw_material` |
| AC-2 bảng theo loại | ✔ | 0 vi phạm |
| AC-3 ghi thẳng trạng thái / người giữ | ✘ | 9 chỗ; so sổ nợ (8): **tăng 1** ở `ghep-ma.ts` (4, sổ nợ 3) |
| AC-4 không khoá tiền | ✔ | |
| AC-5 test đường vàng | ✘ | chưa có test chạy qua `recordItemSteps` |
| AC-6 sự kiện bước | ✘ | chưa khai `<module>.item.stepped` |
| AC-7 không chép lõi | ✔ | 0 vi phạm |
| Tổng | **KHÔNG ĐẠT** | 9 vi phạm · 1 mới / tăng · 3 cổng chặn · 0 SKIP |

## 4. Chín chỗ AC-3, từng dòng

Bộ kiểm chỉ in số đếm theo tệp; danh sách dưới dựng lại bằng đúng hai mẫu của AC-3, trên `dev` `889479f0`.

| # | Chỗ | Hàm | Ghi gì | Loại | Hướng |
|---|---|---|---|---|---|
| 1 | `apps/api/src/modules/assets/asset-plan.ts:309` | handler ghi giảm | `assets.status = 'disposed'` khi ghi giảm có đánh dấu thanh lý | **nợ thật** | bước thanh lý qua `recordSerialSteps` / `recordItemSteps` — thuộc K3 |
| 2 | `apps/api/src/modules/assets/asset.service.ts:553` | `addEventIn` | gán người giữ (bàn giao) | **nợ thật** | bước bàn giao — K3 |
| 3 | `apps/api/src/modules/assets/asset.service.ts:557` | `addEventIn` | xoá người giữ (thu hồi) | **nợ thật** | bước thu hồi — K3 |
| 4 | `apps/api/src/modules/assets/asset.service.ts:591` | `removeEventIn` | trả lại người giữ khi huỷ phiếu | **nợ thật** | đảo bước — K3 |
| 5 | `apps/api/src/modules/catalog-trash/catalog-trash.ts:197` | `restoreRows` | `items.status = 'active'` khi khôi phục mặt hàng từ thùng rác | trạng thái **danh mục** (R-ITEM), không phải bước vòng đời | đề nghị bộ kiểm không tính `items.status` của danh mục, hoặc ghi nợ kèm lý do |
| 6 | `apps/api/src/phan-he/mua-hang/ghep-ma.ts:105` | `deNghi` | `supplier_items.status` (đề nghị ghép mã) | **bắt nhầm** | sửa mẫu của bộ kiểm |
| 7 | `apps/api/src/phan-he/mua-hang/ghep-ma.ts:113` | `tuChoi` | `supplier_items.status` (từ chối) | **bắt nhầm** | như trên |
| 8 | `apps/api/src/phan-he/mua-hang/ghep-ma.ts:160` | `duyet` | `supplier_items.status` (duyệt) | **bắt nhầm** | như trên |
| 9 | `apps/api/src/phan-he/mua-hang/ghep-ma.ts:198` | `ghepDongHoaDon` | `supplier_items.status = 'cho_duyet'` (huấn luyện lại) — thêm 07/12 `e32f174c` | **bắt nhầm** (chỗ "tăng") | như trên |

`supplier_items` là bảng ánh xạ "mã hàng của nhà cung cấp ↔ mặt hàng của mình" (luồng ghép mã MH22), không chứa vật phẩm hay đơn vị vật lý. Mẫu AC-3 khớp mọi tên bảng có chữ `item` (`\w*(?:item|asset|tool|custody|lifecycle)\w*`), nên bắt cả bảng này.

**Con số 18 từ đâu:** 8 chỗ ở mã (bảng trên, trừ #9 chưa có ngày 06/12) + 10 câu `UPDATE` trong migration (`0065` 3, `0068` 4, `0070` 1, `0196` 2). Migration là lịch sử chạy một lần, không phải đường ghi lúc chạy — bộ kiểm bỏ qua từ `99c0d7e3`.

## 5. Việc đề xuất (mỗi việc một dòng giữ chỗ)

| # | Việc | Ai (đề xuất) | Ghi chú |
|---|---|---|---|
| U1 | Sửa mẫu AC-3 ở open-silk: không khớp `supplier_items` (bảng ánh xạ), và tách trạng thái danh mục `items.status` khỏi bước vòng đời; thêm ca vào `tools/fixtures/uif-ung-dung` | lane T open-silk | **không** hạ sổ nợ bằng cách sửa mẫu cho vừa — mỗi ca loại trừ phải có fixture chứng minh — **✅ xong 10/12: open-silk #595** <!-- [2026-12-10 04:43 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — U1, U2 xong --> |
| U2 | Chạy `kiem-uif-ung-dung` (so sổ nợ) trong hook trước khi đẩy / selfcheck của open-ketoan, để chỗ tăng bị chặn như #9 | người giữ `scripts/moi-truong-dev.mjs` / selfcheck | cần `BIZCITY_PLATFORM_DIR` hoặc chuẩn chép theo bản ghim; thiếu thì SKIP, không PASS — **✅ xong 10/12: #1265, đặt ở hook (`scripts/kiem-so-no-uif.mjs`), không ở selfcheck vì `selfcheck.mjs` thuộc S046-17** <!-- [2026-12-10 04:43 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — U1, U2 xong --> |
| U3 | Bốn chỗ nợ thật (#1–#4) qua cổng ghi của lõi | dòng **ADR-0017 · K2 + K3** (đã giữ `asset.service.ts`) | `asset-plan.ts` chưa có trong phạm vi dòng đó — cần mở phạm vi hoặc dòng riêng — **10/12: thiết kế ở §6, Q-72-1…3 đã chốt; chưa có mã — chờ K2 + KT-3** (cần định danh K2, cột loại + trạng thái đầu KT-3, Q-72-1…3) <!-- [2026-12-10 06:12 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — U3 --> |
| U4 | AC-1.strict: khai loại `raw_material` tới bước xuất dùng (open-silk Q-DU-3 đề xuất khai tới `xuat_san_xuat`; open-ketoan chưa có sản xuất) | nhóm nghiệp vụ | hoặc chủ dự án chốt N/A có căn cứ — không tự đánh dấu đạt — **✅ xong 10/12: #1297 (vào dev)** — chủ dự án chốt khai ở tầng UIF, chưa làm module sản xuất: `ketoan.nguyen_lieu` (raw_material); mọi loại trỏ `tests`; `item-lifecycle-check --strict` 0 phát hiện <!-- [2026-12-10 05:54 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — UIF-U4 xong --> |
| U5 | AC-6: nạp `bizcity.item-lifecycle.json` lúc khởi động (`loadItemTypesFile` của SDK beta.15) + `registerItemStepEvent` | chưa ai giữ | cùng lúc là KT-2 của UIF-KT — **✅ xong 10/12: #1279 (vào dev)** — nạp trong `ketoan-legacy-nap.ts`; AC-6 đạt <!-- [2026-12-10 05:24 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — UIF-KT-2 (U5 + U6) xong --> |
| U6 | AC-5: sáu test đường vàng chạy qua cổng ghi thật | nhóm nghiệp vụ + kiểm thử | sau U5; `raw_material` theo U4 — **✅ xong 10/12: #1279** — `apps/api/test/uif-duong-vang.test.ts`, năm hồ sơ đã khai đi hết đường vàng qua `recordItemSteps` trên PostgreSQL + ca âm; `raw_material` để todo (U4); AC-5 đạt. Ảnh Docker chưa chép tệp khai ⇒ bàn giao S046-17 thêm `COPY bizcity.item-lifecycle.json ./` <!-- [2026-12-10 05:24 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — UIF-KT-2 (U5 + U6) xong --> |

> **Cập nhật 10/12 sau U1:** bộ kiểm open-silk `1992c212` đo `dev` còn 4 chỗ AC-3 (đúng 4 nợ thật), mới / tăng 0 — sổ nợ 8 vẫn đúng mức trần, không cần ghi lại. <!-- [2026-12-10 04:43 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — U1, U2 xong -->

Cho tới khi U1 xong, sổ nợ `bizcity.uif-no.json` **không** nên ghi lại (`--ghi`) để "nuốt" chỗ #9: ghi lại sẽ hợp thức hoá một đo sai. Lần chạy so sổ nợ sẽ tiếp tục báo "tăng 1" ở `ghep-ma.ts` — đó là tín hiệu đúng, chờ U1.

## 6. U3 — thiết kế chuyển bốn chỗ ghi thẳng qua cổng ghi của lõi (chưa có mã)

<!-- [2026-12-10 06:12 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — U3: chủ dự án 10/12 "làm luôn U3"; đo xong thì chưa viết mã được (ba điều kiện dưới), chốt thiết kế để người viết mã làm theo -->

**Vì sao chưa có mã.** Cổng `recordItemSteps` của lõi (beta.15) đòi mỗi bước có `keys.item_id`, `typeKey` + `typeVersion` ghim, và `fromState` đúng. Thẻ tài sản / CCDC hôm nay thiếu cả ba:

| Điều kiện | Hiện trạng | Ai làm |
|---|---|---|
| **Đ1. Định danh từng chiếc** | 0 / 784 thẻ trên dữ liệu thử có mặt hàng; định danh từng chiếc là `item_serials` của lõi (ADR-0017) | dòng **ADR-0017 · K2 + K3** (đang làm, chờ lõi beta.17) |
| **Đ2. Loại + phiên bản ghim trên thẻ** | chưa có cột; thiết kế ở [docs/uif/10-THIET-KE-KT-2-3-4.md](../../uif/10-THIET-KE-KT-2-3-4.md) §4 KT-3 (`type_key`, `type_version`, backfill theo `kind`) | KT-3 — chưa ai giữ |
| **Đ3. Trạng thái vòng đời hiện tại của thẻ cũ** | không có bản ghi nào; cổng không biết thẻ đang `in_use` hay `recalled` | cùng KT-3 (Q-72-3) |

Ngoài ra `apps/api/src/modules/assets/asset.service.ts` (3 trong 4 chỗ) nằm trong phạm vi dòng ADR-0017 · K2 + K3; R-FLOW-3 không cho phiên khác sửa.

**Đối chiếu từng chỗ với bước của hồ sơ vàng** (`tool` cho CCDC, `fixed_asset` cho TSCĐ, golden 1.2.0):

| # | Chỗ | App đang làm | Bước hồ sơ | Lệch phải xử lý |
|---|---|---|---|---|
| 1 | `asset-plan.ts` (ghi giảm, `markDisposed`) | `status = 'disposed'` từ thẻ đang dùng | `thanh_ly` (`recalled → disposed`); TSCĐ ghi giảm không thanh lý: `ghi_giam` (`recalled → written_off`) | hồ sơ đòi **thu hồi trước** — Q-72-1 |
| 2 | `asset.service.ts` `addEventIn` (`issue`) | gán người giữ | CCDC: `cap_phat` (`received → in_use`) lần đầu, `ban_giao` (`in_use → in_use`) khi đổi người; TSCĐ: `su_dung` (`recognized → in_use`) lần đầu, `ban_giao` sau đó | chọn bước theo trạng thái hiện tại (cần Đ3) |
| 3 | `asset.service.ts` `addEventIn` (`recall`) | xoá người giữ | `thu_hoi` (`in_use → recalled`) | — |
| 4 | `asset.service.ts` `removeEventIn` | xoá lần cấp / thu gần nhất, trả người giữ cũ | **không có bước "huỷ"** trong `tool` / `fixed_asset` | Q-72-2 |
| (5) | `asset.service.ts` `addEventIn` (`transfer`) | đổi `branch_id` | `dieu_chuyen` (`in_use → in_use`) | không nằm trong sổ nợ (AC-3 không đếm `branch_id`) nhưng cũng là bước vòng đời — nên đi cùng đợt |

**Khuôn mã cho mỗi chỗ** (giống `apps/api/test/uif-duong-vang.test.ts`): trong cùng giao dịch của action ghi, gọi `recordItemSteps(ctx, [{ typeKey, typeVersion, transition, fromState, doc: '<mã chứng từ app>', prev?, keys: { item_id, serial, asset_id, holder, location, qty: '1', uom, purpose } }])` **trước**, rồi mới cập nhật bảng `assets` / `asset_events` của app. Bước lỗi ⇒ cả giao dịch lùi, thẻ không đổi.

**Phân công (chủ dự án 10/12: "việc core open-silk chúng ta làm, việc nghiệp vụ thì thuy2k làm"):** KT-3 (cột `type_key` / `type_version` + migration trạng thái đầu theo Q-72-3) và ba lát mã U3 là việc nghiệp vụ của **thuy2k**; K2 (định danh từng chiếc) vẫn ở dòng ADR-0017 · K2 + K3. Phiên lõi open-silk chỉ hỗ trợ phần lõi (cổng ghi, bộ kiểm UIF). <!-- [2026-12-10 06:42 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — U3: giao KT-3 + U3 cho thuy2k -->

**Thứ tự đề xuất:** K2 (Đ1) → KT-3 migration `type_key` / `type_version` + trạng thái đầu (Đ2, Đ3) → U3 làm ba lát: (a) cấp / thu hồi / điều chuyển (#2, #3, (5)); (b) thanh lý / ghi giảm (#1, theo Q-72-1); (c) xoá lần giao (#4, theo Q-72-2). Mỗi lát hạ `bizcity.uif-no.json` (không bao giờ `--ghi` để tăng), hook chặn nếu tăng (U2). Người làm: dòng ADR-0017 · K2 + K3 nối tiếp (đã giữ `asset.service.ts`), mở phạm vi thêm `apps/api/src/modules/assets/asset-plan.ts`.

**Câu cần chủ dự án chốt — ĐÃ CHỐT 10/12: "đồng ý đề xuất"** <!-- [2026-12-10 06:16 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — U3: chủ dự án chốt Q-72-1…3 theo đề xuất -->

| # | Câu | Đề xuất (= quyết định) |
|---|---|---|
| Q-72-1 ✅ | Thanh lý / ghi giảm thẻ đang dùng: app ghi **hai bước** `thu_hoi` + `thanh_ly` trong cùng giao dịch, hay đổi hồ sơ cho phép `in_use → disposed`? | **hai bước** — giữ hồ sơ vàng chung, không mở lệ riêng cho một app |
| Q-72-2 ✅ | Xoá lần cấp phát / thu hồi gần nhất khi đã qua cổng | **không xoá**: ghi bước bù (`ban_giao` về người cũ, hoặc `tai_su_dung` sau `thu_hoi`) kèm lý do; chỉ còn cho xoá khi lần đó chưa qua cổng (dữ liệu cũ) |
| Q-72-3 ✅ | Trạng thái đầu của thẻ cũ | suy một lần từ dữ liệu: `disposed_date` ⇒ `disposed`; có người giữ ⇒ `in_use`; còn lại TSCĐ ⇒ `recognized`, CCDC ⇒ `received`; ghi bằng migration idempotent ở KT-3, có bản chạy thử đếm từng nhóm trước |
