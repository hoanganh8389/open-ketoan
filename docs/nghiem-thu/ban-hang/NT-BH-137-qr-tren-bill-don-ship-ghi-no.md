# NT-BH-137 · Đơn ship ghi nợ cả tiền hàng lẫn tiền ship, bill in QR chuyển khoản không hạn (Ớt Chuông)
<!-- [2026-12-23 11:04 PM Võ Hoàng] NGHIEM-THU — NT-BH-137: tạo phiếu theo chốt 23/12 mục 1 (1a-A, 1b-A, 1c-A); sửa luật NT-BH-111 "ship không ghi nợ" (đóng góp) -->
<!-- [2026-12-24 02:46 PM Võ Hoàng] NGHIEM-THU — NT-BH-137: chốt 24/12 câu 2 — QR = số còn nợ của riêng đơn đó, thu một phần trả ship trước rồi hàng; giữ hai ghi chú cần xác minh với chủ lõi (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — máy bán POS (module `pos`), BH17 Cài đặt POS; cổng QR ở website (plugin `tgs_pos` + `thanh-toan-chuyen-khoan`) |
| Màn hình | Máy bán: hộp Tiền mặt / Đa hình thức, bill in, Đơn hàng (in lại), hộp Thu nợ. Kế toán: không màn mới |
| Bộ phận yêu cầu | Bán hàng — Võ Hoàng, chốt 23/12/2026 mục 1 (yêu cầu của Ớt Chuông), chốt lại 24/12/2026 câu 2 |
| Ngày tạo | 23/12/2026 |
| Trạng thái | **Đã chốt (Võ Hoàng chốt 24/12/2026)** — chưa code. Còn một điểm **cần xác minh với chủ lõi** trước khi code (§7 R1), đã có phương án dự phòng |
| Phạm vi nhánh | Chỉ máy bán **nhánh `ot-chuong`** của open-pos. Nhánh `main` đã bỏ ô Tiền ship từ [NT-BH-129](NT-BH-129-hoa-don-mot-hop.md), nên bill main không bao giờ có QR này. Máy chủ open-ketoan một dòng code, bật bằng công tắc (luật "kế toán một nhánh") |
| Liên quan | [NT-BH-108](NT-BH-108-cong-no-may-ban.md) (bán ghi nợ, thu nợ), [NT-BH-111](NT-BH-111-tien-ship-thu-ho.md) (tiền ship thu hộ — **luật bị thay một dòng**), [NT-BH-119](NT-BH-119-thu-no-tung-don.md) (thu nợ từng đơn), [NT-BH-057](NT-BH-057-don-qr-chua-nhan-tien.md) (QR chờ tiền có hạn — không đổi) |
| Trụ cột / tiêu chí | Không công tắc mới, không lý do hạch toán mới, không migration lõi. Đổi một luật kiểm ở `domain/order.ts`, thêm phần nợ ship vào bản chụp đơn, thêm một đường đọc ở cổng QR của website |

## 1. Hiện trạng

| # | Chỗ | Đang làm | Dẫn |
|---|---|---|---|
| 1 | Luật thu tiền ship | Tiền ship cộng vào số phải thu (`due = total − voucher + ship`), rồi **cắt khỏi các phần đã thu** (tiền mặt trước). Phần thu không đủ để cắt ship thì từ chối: "Tiền ship … phải thu ngay bằng tiền mặt / chuyển khoản / thẻ (không ghi nợ, không QR chờ tiền, không voucher)" | `modules/pos/api/domain/order.ts:353-358`, `:411-419` |
| 2 | Ghi nợ | `payment.debt` được phép khi công tắc "Bán ghi nợ" bật và khách có tên + SĐT. Nợ lớn hơn `due` bị chặn. Vì ship phải cắt từ phần đã thu, nợ thực tế chỉ phủ được tiền hàng | `order.ts:364`, `:422-427` |
| 3 | Hạch toán ship | Phiếu thu tiền khách `<mã đơn>-SH` (Nợ 111/112 / Có 1311) + phiếu kế toán `<mã đơn>-SHK` lý do `POS-SHIP-THU-HO` (Nợ 1311 / Có 33888). Cộng lại Nợ 111 / Có 33888 | `modules/pos/api/ship-collect.ts:1-60` |
| 4 | Số nợ của khách | Số dư Nợ 131 theo đối tượng trên sổ. Danh sách đơn còn nợ đọc `snapshot.debt.amount`; thu nợ đối trừ **phiếu bán** của đơn (`invoiceDocKey = saleDocKey`), đơn cũ trước | `modules/pos/api/debt.ts:30-56`, `:83-140` |
| 5 | QR ở máy bán | Chỉ có QR chờ tiền NT-BH-057: website tạo bản ghi thanh toán TTCK có hạn (theo hạn giữ tồn), kiểm sao kê VietinBank, hết hạn thì báo "Mã đã hết hạn…" | `tgs_pos/includes/class-tgs-pos-qr-gateway.php:1-30`, `:82-115`; máy bán `react/src/api/qrGateway.ts` |
| 6 | Tài khoản nhận + dựng mã | Tài khoản nhận QR đầu tiên của shop trong `thanh-toan-chuyen-khoan/data/bank-accounts.json` (`supports_qr`). Chuỗi VietQR (EMVCo) dựng ở `TTCK_Banks::vietqr_payload($bin, $account_no, $amount, $content)`, không gọi dịch vụ ngoài | `class-tgs-pos-qr-gateway.php:348-355`; `thanh-toan-chuyen-khoan/inc/class-ttck-banks.php:134-142` |
| 7 | Vẽ QR trên bill | Đã có `qrSvg(text)` (qrcode-generator, chạy không cần mạng). Từ 23/12 bill không còn QR tra hoá đơn (commit `0f390b07`), hàm vẽ vẫn giữ | `react/src/core/receiptQr.ts:22` |
| 8 | Bill đơn ship (ot-chuong) | In dòng "Tiền ship thu hộ" và "Khách trả (gồm ship)". Đơn ghi nợ in "Còn nợ" | `origin/ot-chuong:react/src/core/receipt.ts:90-112`, `:131-137` |
| 9 | Máy bán chặn trước | Trả QR mà có ship → "Có tiền ship khách trả: thu bằng Tiền mặt hoặc Đa hình thức". Mất mạng không ghi nợ, không thu ship | `origin/ot-chuong:react/src/features/sale/SaleScreen.tsx:242-243`; `useCheckout.ts:108-112` |

## 2. Chốt 23/12/2026

| Câu | Chốt |
|---|---|
| 1a | **A** — đơn ship ghi nợ được **cả tiền hàng lẫn tiền ship** |
| 1b | **A** — không thêm công tắc. Có QR khi **cả hai** công tắc BH17 có sẵn đều bật: "Bán ghi nợ tại máy bán" (`bizcity.pos.feature_sell_on_credit`) và "Tiền ship thu hộ" (`bizcity.pos.feature_ship_collect`) |
| 1c | **A** — tiền về thì thu ngân bấm **Thu nợ** trên máy bán (luồng NT-BH-108 / NT-BH-119 có sẵn). Không tự đối soát sao kê cho QR này |

**Chốt 24/12/2026 (Võ Hoàng, câu 2 — đồng ý đề xuất):**

| Câu | Chốt |
|---|---|
| 2a | Số tiền trên QR = **số còn nợ của riêng đơn đó** (hàng + ship − đã thu nợ vào đơn). **Không** lấy tổng nợ của khách (các đơn khác không cộng vào) |
| 2b | Khách trả một phần (lúc bán hoặc lúc Thu nợ): tiền **trả tiền ship trước**, còn lại mới trả tiền hàng |

## 3. Cách làm

### 3.1 Luật mới ở máy chủ (thay một dòng luật NT-BH-111)

**Dòng luật cũ bị thay** (NT-BH-111 §2 gạch 3): *"Tiền ship phải thu đủ ngay (tiền mặt / chuyển khoản / thẻ): không ghi nợ, không trả bằng QR chờ tiền, không trả bằng voucher. Thiếu → từ chối."*

**Luật mới:**

- Khi công tắc **Bán ghi nợ** bật: phần thu thật (tiền mặt / chuyển khoản / thẻ) **trả tiền ship trước**, phần ship còn thiếu thành **nợ ship**. Gọi `shipPaid = min(ship, tổng phần thu không phải voucher)`, `shipDebt = ship − shipPaid`.
- Khi công tắc Bán ghi nợ tắt: giữ luật cũ (ship phải thu đủ ngay).
- Vẫn giữ: không trả ship bằng QR chờ tiền (NT-BH-057), không trả ship bằng voucher, đổi hàng không thu ship, mất mạng không thu ship và không ghi nợ.
- Ghi nợ vẫn cần khách có tên + SĐT (`POS_DEBT_NEED_CUSTOMER`). Tiền đưa + nợ = phải trả (gồm ship) như cũ (`POS_DEBT_MISMATCH`).

### 3.2 Hạch toán (R-POST — không viết số tài khoản trong mã, đi qua lý do)

Ba phương án đã cân nhắc:

| PA | Cách | Kết luận |
|---|---|---|
| **A (chọn)** | Giữ nguyên hai chứng từ ship của NT-BH-111. Lúc bán: phiếu kế toán `-SHK` lý do `POS-SHIP-THU-HO` ghi **toàn bộ** tiền ship (Nợ phải thu / Có tiền giữ hộ bên ship). Phiếu thu `-SH` chỉ ghi **phần ship đã thu**, không có thì không lập. Khi khách trả: phiếu thu tiền khách của **Thu nợ** đối trừ cả phiếu bán (phần hàng) lẫn phiếu `-SHK` (phần ship) | Đúng R-POST-2 (tài khoản lấy theo lý do `POS-SHIP-THU-HO` ở ACC41, theo "phải thu" mặc định của phiếu thu), không thêm lý do, không thêm loại chứng từ. Nợ ship nằm trên sổ 131 của khách nên chip "Đang nợ" và số dư sổ tự đúng |
| B | Đưa tiền ship vào phiếu bán như một dòng dịch vụ rồi kết chuyển | Sai bản chất: tiền ship thu hộ không phải doanh thu, sẽ lên hoá đơn và tính khuyến mại / điểm (trái NT-BH-111) |
| C | Phiếu thu thẳng Có 33888 khi khách trả | Lõi lấy tài khoản đối ứng phiếu thu tiền khách theo "phải thu" mặc định, không theo lý do (`ship-collect.ts:7-8`), nên không làm được |

**Bút toán ví dụ** (số liệu giả): đơn hàng 300.000, tiền ship 30.000, khách chưa trả gì (`cashGiven = 0`, `debt = 330.000`).

| Lúc | Chứng từ | Nợ | Có | Số tiền |
|---|---|---|---|---|
| Bán | Phiếu bán `<mã>` | 131 (khách) | 511, 3331 | 300.000 |
| Bán | Phiếu kế toán `<mã>-SHK`, lý do `POS-SHIP-THU-HO` | 1311 (khách) | 33888 | 30.000 |
| Khách chuyển khoản 330.000, thu ngân bấm Thu nợ | Phiếu thu tiền khách `<id lần thu>`: dòng 1 đối trừ `<mã>-SHK` 30.000, dòng 2 đối trừ phiếu bán 300.000 | 112 (theo hình thức) | 131 (khách) | 330.000 |
| Trả bên ship (kế toán) | Phiếu chi thường | 33888 | 111 / 112 | 30.000 |

Sau Thu nợ: 131 của khách = 0, 33888 = 30.000 chờ trả bên ship.

- **Thứ tự đối trừ trong một đơn:** phần ship trước, rồi phần hàng (tiền giữ hộ phải trả bên ship sớm). Giữa các đơn: đơn cũ trước như NT-BH-108.
- **Ghi sổ ngay** (chốt 25/12: -SH ghi sổ ngay khi đơn có nợ): đơn có nợ (hàng hoặc ship) thì **mọi** phiếu ship của đơn — phiếu kế toán `-SHK` và phiếu thu `-SH` (phần ship đã thu) — đi qua `soPos(ctx).submit(doc, { ngay: true })` như phiếu bán ghi nợ (doc 68 §2: công nợ 131 phải đúng tức thời), không vào hàng chờ "Sau khi chốt ngày". <!-- [2026-12-25 08:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-137: chốt 25/12 -SH ghi sổ ngay khi đơn có nợ (đóng góp) -->
- **Huỷ đơn** chưa thu nợ: huỷ cả `-SHK` và `-SH` (đã có `cancelShipCollect`). Đơn đã thu nợ một phần: theo luật huỷ đơn có phiếu thu hiện hành (không đổi trong phiếu này).
- **Trả hàng:** không hoàn tiền ship (giữ NT-BH-111). Nợ ship còn lại vẫn phải thu.

### 3.3 Bản chụp đơn và Thu nợ

- `snapshot.debt` thêm `ship` (phần nợ là tiền ship): `{ amount: 330000, ship: 30000 }`. `amount` vẫn là **tổng nợ** của đơn như cũ.
- `snapshot.shipCollect` thêm `debt` (= `shipDebt`) bên cạnh `amount` và `docs[]`.
- `debtOrders` (`debt.ts:36`) trả thêm phần nợ theo từng chứng từ: `parts: [{ docKey: '<mã>-SHK', amount: 30000 }, { docKey: saleDocKey, amount: 300000 }]`. `allocate` chia tiền thu theo thứ tự đó. Đơn cũ (không có `ship`) chỉ có một phần là phiếu bán, chạy như trước.
- Chốt ca: tiền ship đã thu ngay vẫn vào dòng "Tiền ship thu hộ"; phần nợ ship nằm trong "Ghi nợ (n đơn)". Thu nợ về sau nằm trong "Thu nợ" như NT-BH-108.

### 3.4 QR trên bill

| Mục | Chốt |
|---|---|
| Khi in | Đơn có `shipCollect.amount > 0` **và** còn nợ (`debt.remaining > 0`), **và** bootstrap báo cả `sellOnCredit` lẫn `shipCollect` đều bật. Bill thử (dữ liệu giả) không in |
| Số tiền | **Số còn nợ của riêng đơn này** (hàng + ship − đã thu nợ vào đơn), chốt 24/12 câu 2a. Không cộng nợ các đơn khác của khách. In lại từ màn Đơn hàng thì lấy số còn nợ mới nhất của đơn (`withDebtState`) |
| Nội dung chuyển khoản | `TT <mã đơn>` (vd `TT HD-CH01-000123`). Không dùng mẫu "TT QR … TGS<SHOP>" của QR chờ tiền, để hai loại không lẫn khi kế toán xem sao kê |
| Tài khoản | Tài khoản nhận QR đầu tiên của shop trong `bank-accounts.json` của plugin `thanh-toan-chuyen-khoan` (cùng nguồn với QR chờ tiền) |
| Hạn | **Không hạn.** Không tạo bản ghi thanh toán TTCK, không giữ tồn, không kiểm sao kê |
| Chỗ in | Dưới khối thanh toán: ảnh QR + "Quét để chuyển khoản · <số tiền> · <ngân hàng> · <số TK> · <tên TK>" + "Nội dung: TT <mã đơn>" |
| Không có tài khoản QR / website không trả được | Bill in như cũ, không QR, máy bán báo một dòng nhẹ "Shop chưa khai tài khoản nhận QR" |

**Cách dựng mã:** website dựng chuỗi VietQR bằng `TTCK_Banks::vietqr_payload` (một nguồn dựng EMVCo, không viết lại thuật toán trong React), máy bán vẽ bằng `qrSvg` có sẵn. Đường đọc mới ở cổng QR:

```
GET tgs-pos/v1/qr/bill?code=<mã đơn>&amount=<số tiền>
→ 200 { payload: "000201…6304ABCD", content: "TT HD-CH01-000123", amount: 330000,
        bankName: "…", accountNo: "…", accountName: "…" }
→ 409 { code: "no_account" }   // shop chưa khai tài khoản hỗ trợ QR
```

Quyền gọi: như `/qr/ready` (cookie đăng nhập WP + nonce, `can_use()`). Đường này chỉ đọc, không ghi gì.

### 3.5 Máy bán (nhánh ot-chuong)

- Hộp Tiền mặt / Đa hình thức: khi có tiền ship và công tắc Bán ghi nợ bật, nút **Ghi nợ phần còn thiếu** tính cả tiền ship. Bỏ câu chặn cũ ở máy cho trường hợp ghi nợ. QR chờ tiền vẫn chặn khi có ship.
- Bill: thêm khối QR theo §3.4 vào `buildReceipt`. In lại ở Đơn hàng gọi lại `/qr/bill` với số còn nợ hiện tại.
- Thu nợ: không đổi giao diện. Hộp Thu nợ đã có tiền mặt / chuyển khoản / thẻ.

## 4. Ví dụ số liệu (giả)

| Ca | Hàng | Ship | Khách đưa | Nợ | `-SH` | `-SHK` | Bill in QR |
|---|---|---|---|---|---|---|---|
| V1 | 300.000 | 30.000 | 0 | 330.000 (ship 30.000) | không lập | 30.000 | QR 330.000, `TT <mã>` |
| V2 | 300.000 | 30.000 | 50.000 tiền mặt | 280.000 (ship 0) | 30.000 TM | 30.000 | QR 280.000 |
| V3 | 300.000 | 30.000 | 20.000 tiền mặt | 310.000 (ship 10.000) | 20.000 TM | 30.000 | QR 310.000 |
| V4 | 300.000 | 30.000 | 330.000 | 0 | 30.000 TM | 30.000 | không in QR (không còn nợ) |
| V5 | V1, sau đó Thu nợ 100.000 CK | | | còn 230.000 | | | In lại: QR 230.000 |

## 5. Kiểm thử nghiệm thu

| Ca | Nội dung | Kết quả mong đợi |
|---|---|---|
| T1 | Tắt "Bán ghi nợ", bật "Tiền ship": đơn có ship + `debt` | Từ chối như cũ (`POS_DEBT_OFF`); ship thiếu → `POS_SPLIT_MISMATCH` |
| T2 | Bật cả hai, V1 | Đơn hoàn tất; 511 + 3331 = 300.000; 131 khách = 330.000; 33888 = 30.000; không có `-SH`; `snapshot.debt = { amount: 330000, ship: 30000 }` |
| T3 | V3 | `-SH` 20.000 tiền mặt; `-SHK` 30.000; nợ 310.000 (ship 10.000); két phải có +20.000 |
| T4 | Thu nợ 330.000 chuyển khoản sau T2 | Một phiếu thu, hai dòng đối trừ (`-SHK` 30.000 trước, phiếu bán 300.000); 131 về 0; gửi lại cùng id không ghi hai lần |
| T5 | Thu nợ 10.000 sau T2 | Đối trừ `-SHK` 10.000; còn nợ đơn 320.000 (ship 20.000) |
| T6 | Huỷ đơn T2 khi chưa thu nợ | Phiếu bán và `-SHK` đảo; 131, 33888 về như trước |
| T7 | Trả hàng toàn bộ đơn T2 | Hoàn tiền hàng 300.000 vào công nợ; nợ ship 30.000 vẫn còn |
| T8 | Chế độ ghi sổ "Sau khi chốt ngày" | Phiếu bán ghi nợ, `-SHK` và `-SH` của đơn có nợ ghi sổ ngay, không vào hàng chờ (chốt 25/12) |
| T9 | Bill V1 (máy bán ot-chuong) | Có QR; quét bằng app ngân hàng thử thấy đúng số TK, 330.000, nội dung `TT <mã>` |
| T10 | Bill V4, bill đơn không ship có nợ, bill main | Không có QR |
| T11 | Shop chưa khai tài khoản hỗ trợ QR | `/qr/bill` trả 409; bill in không QR, máy báo một dòng |
| T12 | In lại V5 | QR 230.000 |
| T13 | Đơn cũ trước phiếu này (không có `debt.ship`) | Xem nợ, thu nợ, in lại như cũ |

Test dự kiến: `apps/api/test/nt-bh-137-ship-ghi-no.test.ts` (T1–T8, T13); máy bán `react/src/core/receipt.test.ts` + test hộp tiền mặt (T9–T12, chạy trên nhánh ot-chuong).

## 6. Chốt thiết kế (R-FLOW §3)

| Thứ dùng chung bị đổi | Bản | Tương thích ngược | Ai duyệt |
|---|---|---|---|
| Luật kiểm đơn máy bán `computeOrder` (`modules/pos/api/domain/order.ts`) — ship được ghi nợ khi công tắc Bán ghi nợ bật | Hành vi đổi, khuôn `OrderDraft` **không đổi** (đã có `payment.debt`, `shipCollect.amount`) | Công tắc Bán ghi nợ tắt: như cũ. TGS tắt cả hai công tắc nên không đổi gì | Võ Hoàng (chủ module `pos`) |
| Bản chụp đơn máy bán (`Order` trong `react/openapi/pos.yaml`): `debt.ship?`, `shipCollect.debt?` | openapi máy bán 0.1.x, **thêm trường tuỳ chọn** | Máy bán cũ bỏ qua trường lạ; đơn cũ không có trường thì coi `ship = 0` | Võ Hoàng |
| `bizcity_ledger_intake@1` — phiếu thu tiền khách có dòng `invoiceDocKey` trỏ phiếu kế toán `-SHK` (trước chỉ trỏ phiếu bán) | Không đổi khuôn; đổi **cách dùng** trường có sẵn | **Cần xác minh với chủ lõi:** `settleAgainst` có đối trừ được vào phiếu kế toán (`manual_journal`) `-SHK` không — tức lõi có mở khoản công nợ cho dòng 1311 có đối tượng của phiếu kế toán (rủi ro R1). Không được thì dùng phương án dự phòng ở §7 R1 | Chủ lõi (người phụ trách Kernel, Lane 1) xác nhận trước khi code |
| Cổng QR website `tgs-pos/v1/qr/bill` (mới, chỉ đọc) | Route mới trong `tgs_pos` | Không đụng route cũ | Võ Hoàng |
| Lý do `POS-SHIP-THU-HO`, công tắc BH17 | Không đổi | — | — |

## 7. Rủi ro

| # | Rủi ro | Cách xử lý |
|---|---|---|
| R1 | **Cần xác minh với chủ lõi.** Phiếu thu tiền khách đối trừ (`settleAgainst`, `packages/kernel/src/modules/debts/debt.service.ts:271-278`) có thể chỉ nhận chứng từ đã mở khoản công nợ; phiếu kế toán `manual_journal` `-SHK` có thể chưa mở khoản | Hỏi chủ lõi trước khi code, rồi kiểm bằng test T4 đầu tiên. **Dự phòng** nếu không được: dòng đối trừ chỉ trỏ phiếu bán, phần ship để dòng không gắn chứng từ (số dư 131 theo đối tượng vẫn đúng; thứ tự "ship trước" vẫn giữ trong cách máy chủ chia tiền và bản chụp đơn, chỉ mất liên kết sổ đơn ↔ phần ship) |
| R2 | `ledgerBalance` đọc tài khoản `['131']` — phải chắc đọc theo đầu số, gồm 1311 | Test T2 so số dư khách 330.000 |
| R3 | Khách chuyển sai nội dung / sai số tiền | Không tự đối soát (1c-A): thu ngân xem tài khoản rồi bấm Thu nợ; nội dung `TT <mã đơn>` giúp kế toán tra sao kê |
| R4 | QR không hạn, khách quét lại bill cũ sau khi đã trả | Số tiền in trên bill là số lúc in; thu ngân bấm Thu nợ thì máy chặn thu quá số đang nợ (`POS_PAYMENT_MISMATCH`). Tiền thừa xử lý như thu trước của khách |
| R5 | Nhánh main lỡ có mã bill QR | Khối QR chỉ chạy khi đơn có `shipCollect`; main không còn ô Tiền ship (NT-BH-129) |

## 8. Biên bản nghiệm thu
| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|

## 9. Lịch sử thay đổi
| Ngày | Thay đổi |
|---|---|
| 23/12/2026 | Tạo phiếu theo chốt 23/12 mục 1 (1a-A, 1b-A, 1c-A) |
| 24/12/2026 | Chốt 24/12 câu 2 (đồng ý đề xuất): QR = số còn nợ của riêng đơn, không phải tổng nợ khách; thu một phần trả ship trước rồi hàng. Ghi rõ R1 cần xác minh với chủ lõi, giữ phương án dự phòng. Trạng thái Đã chốt (Võ Hoàng chốt 24/12/2026). |
| 25/12/2026 | Chốt 25/12 (Võ Hoàng): -SH ghi sổ ngay khi đơn có nợ — đơn có nợ thì cả `-SHK` lẫn `-SH` ghi sổ ngay, không vào hàng chờ "Sau khi chốt ngày" (§3.2, T8). |
