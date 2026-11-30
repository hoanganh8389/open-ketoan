<!-- [2026-11-30 09:40 AM Võ Hoàng] NGHIEM-THU — NT-BH-073: đơn giao (trả trước) cho đơn bán lẻ máy bán — thông tin giao, dòng phí ship, màn Đơn giao, BH13 lọc trạng thái giao + cảnh báo treo (đóng góp) -->
# NT-BH-073 · Đơn giao (trả trước) trên máy bán

| | |
|---|---|
| Phân hệ | Bán hàng — module `pos`: máy bán (thanh toán, màn **Đơn giao**, hộp Hoàn hàng), BH13 Đơn bán máy POS, BH17 Cài đặt bán hàng (khối ⑤ Giao hàng) |
| Mục được giao | Checklist 28/11 tab Banhang-CTKM dòng 24 "Ghi nhận được các thông tin liên quan đến việc giao hàng", dòng 26 "Theo dõi được trạng thái đơn hàng, tình trạng giao hàng" (ghi chú: thêm kiểu bán online, thêm thông tin giao) |
| Ngày tạo | 30/11/2026 |
| Trạng thái | **Đã chốt** — G1–G7 chốt 29/11/2026 (Võ Hoàng, đề xuất 103 mục "Hoàng chốt"); chi tiết cách làm ở §2, chỗ chọn tạm ở §6 |
| Căn cứ | Đề xuất `docs123/docs/module-pos/103-DE-XUAT-GIAO-HANG-POS-CONG-NO-TRA-KHAC-SHOP.md` §1 + "Hoàng chốt 29/11"; luật tiền máy bán (sổ tay `00-DOC-TRUOC.md` §4: POS không nợ, không dư, thu đủ tiền); NT-BH-032 (giao hàng đơn đặt hàng BH20, mã dịch vụ phí ship ở BH17) |

## 1. Hiện trạng

- Đơn bán lẻ máy bán không có thông tin giao (người nhận, SĐT, địa chỉ, hãng, mã vận đơn) và không có trạng thái giao.
- Giao hàng chỉ có ở Đơn đặt hàng BH20 (NT-BH-032): chuyến giao, kho KHG, COD — luồng bán buôn, không đi qua máy bán.
- Khách gọi điện / Zalo đặt hàng rồi chuyển khoản trước: shop bán như đơn thường, ghi tay địa chỉ ra giấy; giao không thành thì trả hàng bị vướng hạn trả 3 ngày.

## 2. Cách làm (theo chốt G1–G7)

1. **Máy bán — thanh toán có tuỳ chọn "Giao hàng"** (G1): khung thanh toán thêm nút **Giao hàng**, mở hộp **Thông tin giao hàng**: người nhận, SĐT, địa chỉ (điền sẵn theo khách đang chọn), ghi chú giao, **phí ship thu khách** (đồng, ≥ 0), hãng (tuỳ chọn). Giỏ hiện dải "Đơn giao — người nhận …, phí ship …" (sửa / bỏ được).
   - **Tổng khách phải trả = tiền hàng sau khuyến mại + phí ship.** Thu đủ bằng tiền mặt / QR / nhiều hình thức (thẻ…) như đơn thường. Không có ghi nợ, không COD (G1: COD lập ở BH20). Đơn QR chờ tiền thì như đơn QR thường (NT-BH-057).
   - Đổi hàng, bán dự phòng lúc mất mạng: **không** làm đơn giao (máy bán báo "Đơn giao cần máy chủ kiểm …").
2. **Máy chủ — ghi bán ngay như đơn thường** (G2): doanh thu, xuất kho bán, điểm, voucher lần sau, hoá đơn điện tử y như đơn tại quầy (không qua KHG, không ghi bán hai bước).
   - **Dòng phí ship** (G4): một dòng dịch vụ trên đơn, mã = **"Mã dịch vụ phí ship thu khách" ở BH17 khối ⑤** (một ô dùng chung cho đơn đặt hàng BH20 và đơn giao máy bán). Giá dòng = phí ship nhập trên máy bán (không lấy bảng giá), thuế theo mã thuế của mặt hàng dịch vụ. Mặt hàng dịch vụ không ghi thẻ kho, không giá vốn (NT-BH-035). Phí ship 0 → không có dòng.
   - Phí ship > 0 mà BH17 chưa khai mã → từ chối `PHIEU_BAN_NO_SHIP_FEE_ITEM` (mã có sẵn), câu "Chưa khai mã dịch vụ phí ship ở Cài đặt bán hàng (BH17) …".
   - Dòng mang mã phí ship mà đơn không có thông tin giao, hoặc tiền dòng khác phí ship khai → từ chối `POS_PRICE_CHANGED` (máy bán tải lại giỏ).
   - Phí hãng tính shop: kế toán ghi theo bảng kê của hãng (BT03 / CN01), máy bán không ghi.
3. **Thông tin + trạng thái giao lưu ở module pos** (bảng `mod_pos.deliveries`, migration module `0014`): một dòng mỗi đơn giao, lập cùng giao dịch với đơn. Trạng thái **Chờ lấy hàng → Đang giao → Đã giao | Không thành** (Chờ lấy cũng chuyển thẳng Không thành được — khách huỷ trước khi hãng lấy). Mỗi lần đổi ghi nhật ký (ai, lúc nào, từ → tới, ghi chú). Không chứng từ, không bút toán.
   - **Đang giao** chỉ khi đơn đã thu đủ tiền (đơn QR chưa nhận tiền → "Đơn … chưa thu đủ tiền — chưa giao được"); bắt buộc có hãng (mã vận đơn tuỳ chọn — shop tự giao để hãng "SHOP").
   - **Không thành** bắt buộc ghi lý do. Đã giao / Không thành là bước cuối (không đổi lại).
   - Sai bước → `PHIEU_BAN_SHIPMENT_STATE` (mã có sẵn của giao hàng BH20, cùng nghĩa "sai bước Chờ lấy → Đang giao → Đã giao | Hoàn"), kèm `status`.
4. **Máy bán — màn "Đơn giao" của shop** (G6, quyền `pos:sell`, phạm vi shop như NT-BH-055): danh sách mặc định **đơn chưa xong** (Chờ lấy + Đang giao, mọi ngày); lọc trạng thái, tìm mã đơn / SĐT / mã vận đơn. Cột: mã đơn, ngày bán, người nhận, SĐT, địa chỉ, phí ship, tổng đơn, thu tiền (đã thu / chờ QR), hãng, mã vận đơn, trạng thái, **số ngày ở trạng thái hiện tại** (đỏ khi quá N ngày). Nút theo bước: **Đang giao** (nhập hãng, mã vận đơn), **Đã giao**, **Không thành** (lý do), **Sửa hãng / mã vận đơn** (khi chưa xong). Mở từ menu bên "Đơn giao" (tab trên màn bán).
5. **Giao không thành → trả hàng + hoàn tiền, không tính hạn trả** (G2, G7): đơn có trạng thái giao **Không thành** thì hộp Hoàn hàng không báo quá hạn, lập phiếu trả không cần yêu cầu trả quá hạn — hoàn tiền như trả hàng thường (tiền mặt / chuyển khoản). Khách nhận một phần: đánh **Không thành** (lý do "nhận một phần") rồi trả đúng các dòng không nhận. Đơn giao chưa Không thành (Chờ lấy, Đang giao, Đã giao) vẫn theo hạn trả thường.
   - Trả cả dòng phí ship được (dòng dịch vụ): thu ngân chọn dòng như dòng hàng (§6 S2).
6. **BH13 Đơn bán máy POS** (G6): cột **Giao hàng** (trạng thái · hãng · mã vận đơn, rê chuột xem người nhận / địa chỉ); lọc **Giao hàng**: Tất cả / Chỉ đơn giao / Chờ lấy hàng / Đang giao / Đã giao / Không thành / **Treo quá N ngày**; ô cảnh báo **"Đơn giao treo quá N ngày"** (số đơn Chờ lấy / Đang giao mà ở trạng thái đó quá N ngày, tính theo **mọi ngày bán** của các chi nhánh đang lọc — bấm vào thì lọc ra).
7. **BH17 khối ⑤ Giao hàng**: thêm ô **"Cảnh báo đơn giao máy bán treo quá (ngày)"** — khoá `bizcity.pos.delivery_stale_days`, 1–60, mặc định **5**. Ô "Mã dịch vụ phí ship thu khách" ghi cùng lúc khoá của đơn đặt hàng (`bizcity.phieu_ban.ship_fee_sku`) và khoá của máy bán (`bizcity.pos.delivery_fee_sku`) — kế toán chỉ khai một lần (module chỉ đọc được khoá của mình).
8. **Khởi động máy bán** (`GET /pos/bootstrap`) thêm `delivery = { feeSku, feeName, feeUnit, staleDays }` (null mã khi chưa khai — máy bán vẫn cho đơn giao phí ship 0).

## 3. Các bước nghiệm thu (thử trên máy local)

1. BH17 khối ⑤: khai mã dịch vụ phí ship PHISHIP (mặt hàng dịch vụ, thuế 8%), N = 5.
2. Máy bán CN01: giỏ SUA400 × 2 (324.000) → bấm **Giao hàng**: người nhận "Chị Lan", 0901234567, "12 Lý Thường Kiệt, Hà Nội", phí ship 30.000 → tổng phải trả **678.000** → tiền mặt 700.000 → đơn hoàn tất, bill có dòng "Phí ship thu khách 30.000".
3. BH13: đơn có cột Giao hàng "Chờ lấy hàng"; doanh thu 678.000; chứng từ bán có dòng PHISHIP 30.000 (27.778 + thuế 2.222), tồn SUA400 giảm 2.
4. Máy bán → menu **Đơn giao**: đơn ở "Chờ lấy hàng" → **Đang giao** (GHN, mã vận đơn GHN123) → hiện Đang giao.
5. Đơn thứ hai giao, chuyển khoản QR chưa nhận tiền → bấm Đang giao bị chặn "chưa thu đủ tiền".
6. Đơn 2 lùi 6 ngày ở Chờ lấy → BH13 ô "Đơn giao treo quá 5 ngày: 1"; lọc Treo quá N ngày ra đúng đơn đó; màn Đơn giao tô đỏ số ngày.
7. Đơn 1 → **Không thành** (lý do "Khách không nhận") ở ngày thứ 5 sau ngày bán (quá hạn trả 3 ngày) → hộp Hoàn hàng không báo quá hạn → hoàn SUA400 × 2 + phí ship → phiếu trả 678.000, tiền mặt.
8. Đơn 3 giao → Đang giao → **Đã giao**; lùi ngày 5 ngày → hộp Hoàn hàng báo quá hạn như thường.

## 4. Đã chốt (29/11/2026, Võ Hoàng — đề xuất 103)

| # | Câu hỏi | Chốt |
|---|---|---|
| G1 | Đơn bán lẻ có giao đi luồng nào? | Đơn giao trên máy bán phải **trả trước đủ tiền** (tiền mặt / QR / thẻ như đơn thường), thêm thông tin giao + trạng thái. Đơn COD lập ở BH20 như hiện nay (máy bán không làm COD) |
| G2 | Hàng rời kho / doanh thu lúc nào? | **Ghi bán ngay** như đơn thường (doanh thu, xuất kho, điểm, hoá đơn). Phần giao chỉ là thông tin + trạng thái. Giao không thành → phiếu trả + hoàn tiền như trả hàng thường, **không tính hạn trả** |
| G3 | Cách thu tiền | Theo G1: thu đủ trước, không trả sau |
| G4 | Phí ship | Phí thu khách = **dòng dịch vụ SHIP** trên đơn (như BH20, mã khai ở BH17); phí hãng kế toán ghi theo bảng kê, máy bán không ghi |
| G5 | KM / voucher / điểm / hoá đơn | Theo G2: tính lúc bán |
| G6 | Ai cập nhật trạng thái, ở đâu | Máy bán có màn **"Đơn giao"** của shop: nhân viên (`pos:sell`) đổi Chờ lấy → Đang giao → Đã giao / Không thành, nhập hãng + mã vận đơn. Open-ketoan: BH13 lọc theo trạng thái giao + cảnh báo đơn treo quá N ngày (N ở BH17). API hãng để sau |
| G7 | Nhận một phần | Theo G2: trả phần không nhận |

## 5. Số liệu mong đợi (test)

Cửa hàng CN01. SUA400 Hộp 324.000 (R08). PHISHIP "Phí ship thu khách" ĐVT Lần, dịch vụ, R08. Hạn trả 3 ngày. N = 5.

| Ca | Mong đợi | Test |
|---|---|---|
| Đơn giao SUA400 × 2 + phí ship 30.000, tiền mặt 700.000 | 201; `total = 678.000`; chứng từ `sale` có dòng PHISHIP 1 × 30.000 (trước thuế 27.778, thuế 2.222); không thẻ kho PHISHIP; `deliveries` 1 dòng `waiting`, người nhận / SĐT / địa chỉ / phí đúng; bản chụp đơn có `delivery` | `apps/api/test/nt-bh-073-don-giao-may-ban.test.ts` |
| Phí ship 30.000 mà BH17 chưa khai mã | 400 `PHIEU_BAN_NO_SHIP_FEE_ITEM`, không ghi đơn | như trên |
| Dòng PHISHIP khác phí khai (25.000 ≠ 30.000) / dòng PHISHIP mà không có thông tin giao | `POS_PRICE_CHANGED` / `POS_NO_PRICE` (dòng phí ship ngoài đơn giao vẫn theo bảng giá) | như trên |
| Đơn giao phí ship 0, chưa khai mã | 201, không dòng phí ship | như trên |
| Đơn giao ghi nợ | 400 `POS_NOT_SUPPORTED_YET` (máy chủ chặn bán ghi nợ) | như trên |
| Máy bán gọi lại cùng id | trả đơn cũ, không thêm dòng giao | như trên |
| Đổi trạng thái: waiting → delivered | 409 `PHIEU_BAN_SHIPMENT_STATE` `status = waiting` | như trên + `modules/pos/test/don-giao.test.ts` |
| waiting → shipping thiếu hãng | 400 VALIDATION | như trên |
| Đơn QR chờ tiền → shipping | 409 `PHIEU_BAN_SHIPMENT_STATE` `status = awaiting_payment`, câu "chưa thu đủ tiền" | như trên |
| waiting → shipping (GHN, GHN123) → delivered; gọi lại cùng khoá | trạng thái đúng, nhật ký 2 dòng; gửi lại không ghi thêm | như trên |
| failed không lý do | 400 VALIDATION | như trên |
| Đơn giao Không thành, ngày bán lùi 5 ngày | còn trả được `late = false`, `delivery.status = failed`; phiếu trả SUA400 × 2 + PHISHIP = 678.000 không cần yêu cầu duyệt | như trên |
| Đơn giao Đã giao, lùi 5 ngày | `late = true`; lập phiếu → `POS_RETURN_EXPIRED` | như trên |
| Danh sách Đơn giao của shop (mặc định chưa xong) | chỉ Chờ lấy + Đang giao của CN01; `staleDays = 5`; đơn ở Chờ lấy 6 ngày có `stale = true`, `days = 6` | như trên |
| BH13 lọc `delivery=stale` / `delivery=failed` / `delivery=any` | đúng đơn; `meta.deliveryStale = { days: 5, count: 1 }`; mỗi đơn có `delivery` (trạng thái, hãng, mã vận đơn) | như trên |
| Hàm: bước trạng thái, ngày treo, đọc khoá N lạ (0, 99, chuỗi) → 5 | | `modules/pos/test/don-giao.test.ts` |

| Voucher TGS 20.000 đơn tối thiểu 330.000: hàng 324.000 + ship 30.000 (= 354.000) | 400 `VOUCHER_MIN_ORDER` — phí ship không làm đủ ngưỡng (chốt 30/11 câu 3) | `nt-bh-073-don-giao-may-ban.test.ts` |
| Cùng voucher, hàng 648.000 + ship 30.000 | 201, `total = 658.000`; 20.000 trừ hết vào dòng hàng, dòng PHISHIP vẫn 27.778 + 2.222 | như trên + `modules/pos/test/don-giao.test.ts` |

## 6. Chọn tạm khi làm (chờ Hoàng xem)

| Mã | Chọn tạm | Phương án khác | Lý do |
|---|---|---|---|
| S1 | Máy chủ đọc mã phí ship từ khoá riêng của máy bán `bizcity.pos.delivery_fee_sku`; BH17 một ô ghi cả hai khoá | (b) máy chủ gọi action đọc của phieu-ban (thu ngân phải có quyền `phieu-ban:read`) | Module chỉ đọc được khoá của mình (registry); thu ngân không có quyền phieu-ban |
| S2 | **Đã chốt 30/11 (a)**: giao không thành trả được cả dòng phí ship (hoàn luôn tiền ship) — thu ngân tự chọn trả hay không dòng phí ship | (b) không cho trả dòng phí ship | Hoàng chốt 30/11 câu 1 |
| S3 | Không thành ở bất kỳ ngày nào cũng bỏ hạn trả | (b) bỏ hạn chỉ trong N ngày sau khi đánh Không thành | Đúng câu chốt "không tính hạn trả cho đơn giao Không thành" |
| S4 | Lỗi sai bước dùng lại `PHIEU_BAN_SHIPMENT_STATE`, thiếu mã phí ship dùng lại `PHIEU_BAN_NO_SHIP_FEE_ITEM` | (b) thêm mã `POS_DELIVERY_*` | Không thêm mã lỗi mới ở đợt này; nghĩa trùng giao hàng BH20 |

<!-- [2026-11-30 11:25 AM Võ Hoàng] NGHIEM-THU — NT-BH-073: Hoàng chốt 30/11 ba câu sau thử giao diện (đóng góp) -->
## 7. Hoàng chốt 30/11/2026 (sau thử giao diện, báo cáo 106)

| # | Câu hỏi | Chốt | Cách làm |
|---|---|---|---|
| 1 | Giao không thành có hoàn phí ship không? | (a) giữ như hiện tại — thu ngân tự chọn trả hay không dòng phí ship | Không đổi code (S2) |
| 2 | Mã phí ship chưa có ĐVT (không về danh mục website → đơn giao không sang website) | (b) BH17 cảnh báo đỏ ngay khi chọn / đang khai mã chưa có ĐVT, vẫn cho lưu; máy chủ không chặn | `GiaoHangCaiDat.tsx` đọc `GET /api/v1/catalog/products/:mã` — `units` rỗng → ô đỏ dưới ô mã |
| 3 | Phí ship có tính vào khuyến mại / voucher / tích điểm? | (a) LOẠI dòng phí ship khỏi ngưỡng voucher, khuyến mại và tích điểm ở máy chủ (khớp máy bán) | Máy chủ hỏi `voucher.order.quote` / `loyalty.redeem.quote` với đơn đã bỏ dòng phí ship (tổng + danh sách hàng) — đơn tối thiểu voucher, voucher lần mua sau, điểm in trên bill, đơn tối thiểu voucher đổi điểm; voucher TGS / hãng chỉ trừ trên dòng hàng (`vouchersWithoutShip`). Khuyến mại Core: máy bán tính trên giỏ hàng (dòng phí ship cộng sau), máy chủ không tính lại ngưỡng — đã khớp |

<!-- [2026-11-30 11:35 AM Võ Hoàng] NGHIEM-THU — NT-BH-073: câu 3 làm nốt sổ điểm (loyalty) + voucher đổi điểm (đóng góp) -->
**Câu 3 làm nốt (điều phối mở rộng giữ chỗ: `modules/pos/api/domain/order.ts`, `modules/loyalty/api/domain/settle.ts`, `modules/loyalty/test/diem-bo-phi-ship.test.ts`):**
- **Sổ điểm** (module loyalty, khi nhận `pos.order.recorded`): bản chụp đơn giao mang `delivery.feeSku` (module pos ghi kèm); `planEarn` bỏ dòng mang mã này khỏi hàng và tổng tính điểm (tổng đơn `order.total` giữ nguyên cho website). Dòng tích ghi `meta.shipFee`, `meta.earnBase`; hoàn điểm khi trả hàng tính tỉ lệ theo `earnBase` (trả hết hàng, không trả dòng phí ship → hoàn hết điểm). Đơn 648.000 + ship 30.000: bill 64 điểm, sổ 64 (trước sửa 67).
- **Voucher đổi điểm**: phần chia tiền giảm không rơi vào dòng phí ship (`loyalty.skipLines`). Đơn 648.000 − voucher 50.000 + ship 30.000 = 628.000: dòng phí ship giữ 30.000.
- Còn lệch nhỏ đã biết: trả RIÊNG dòng phí ship (không trả hàng) vẫn hoàn một ít điểm theo tỉ lệ tiền (module loyalty chỉ nhận tổng tiền trả, không nhận dòng).

<!-- [2026-11-30 02:26 PM Võ Hoàng] NGHIEM-THU — NT-BH-073: lệch nhỏ hoàn điểm khi trả dòng phí ship đã sửa ở NT-BH-074 (đóng góp) -->
- Lệch trên đã sửa ở [NT-BH-074](NT-BH-074-hoan-diem-bo-phi-ship.md): phiếu trả ghi kèm `shipFeeRefund`, sổ điểm bỏ phần đó trước khi tính tỉ lệ hoàn (trả riêng dòng phí ship → 0 điểm).
