# 54. Bán hàng: bill Z (quà không hoá đơn) — quy tắc cho máy bán POS
> **Thay một phần (30/12/2026):** phần mã hàng (bỏ mã Z) đã được thay bởi [72-ma-z-khong-hoa-don.md](72-ma-z-khong-hoa-don.md) — hàng không hoá đơn dùng mã đuôi Z.

<!-- [2026-12-11 Nguyễn Văn Thủy] HOADONZ — quy tắc bill Z ở bán hàng, gửi đội POS multisite WordPress; phía ERP đã làm theo (đóng góp) -->

Tài liệu dành cho đội làm máy bán POS (WordPress multisite). Phía phần mềm kế toán (ERP) đã nhận theo đúng quy tắc này. Liên quan: [53](53-hoa-don-z-bang-ke.md) (Z ở mua hàng, chuyển kho, tồn kho).

## 1. Bill Z là gì

- **Bill Z** = phần hàng **không hoá đơn** của một lần bán. Mã bill Z = **mã bill chính + "Z"** (ví dụ `CN01BT10000` → `CN01BT10000Z`).
- Bill Z dùng chung **mọi thông tin** của bill chính: thời điểm, khách hàng, ca, nhân viên, chi nhánh, kho. Mục đích là theo dõi chung một đối tượng.
- Bill Z **không lên hoá đơn điện tử, không gửi thuế**. Đồng bộ lên website thuế bỏ bill Z theo **cả hai dấu hiệu**:
  - cờ trên dòng / bill là "không gửi thuế";
  - mã bill có đuôi `Z`.

## 2. Quy tắc bắt buộc

1. **Bill Z chỉ có quà tặng** (mặc định). Mọi dòng trong bill Z đều là quà **0đ**. Bên nào cần dòng thu tiền không hoá đơn thì đổi cài đặt BH17 "Bill Z nhận" sang **Cả dòng có tiền** (mục 8).
2. **Bill Z luôn đi kèm bill chính có hàng mua.** Đơn phải có ít nhất **1 dòng hàng khách mua (có tiền)** ở bill chính. Đơn chỉ có quà Z thì **không cho thanh toán**.
3. Một mặt hàng **không cần mã riêng** cho Z. Cùng một mã có thể nằm ở bill chính (hàng bán) và ở bill Z (quà).
4. Đơn mất mạng gửi bù: hàng đã giao nên ERP vẫn nhận, chỉ ghi lại để rà soát.
5. Toàn hệ thống: chứng từ Z (không hoá đơn) mặc định chỉ dùng cho quà tặng; mở rộng theo cài đặt ở mục 8.

## 3. Hai trường hợp sinh bill Z

### Trường hợp 1 — chương trình khuyến mại do HO lên

- Khi lên chương trình "mua X tặng Y", người quản trị có thêm ô **"Tách bill Z"** cho quà của chương trình.
- Chương trình bật "Tách bill Z": khi chương trình áp vào đơn, **dòng quà Y** được tách sang bill Z.
- Chương trình không bật: quà nằm ở bill chính như hiện nay (có xuất hoá đơn, giá 0đ).

### Trường hợp 2 — nhân viên tự bấm "Tặng quà Z"

- Trên dòng hàng có nút **"Tặng quà Z"**. Bấm vào thì dòng đó thành quà 0đ, chuyển sang bill Z.
- Áp các quy tắc ở mục 2: phải có hàng mua ở bill chính, dòng Z phải 0đ.
- Quà tay (ngoài chương trình) vẫn theo quyền "giảm tay / tặng quà ngoài chương trình" như hiện nay. Lý do bắt buộc (`manualReason`).

## 4. Gửi đơn lên ERP (`POST /api/v1/m/pos/orders`)

Mỗi dòng quà đi bill Z gắn thêm cờ:

```json
{ "lineId": "l2", "sku": "100021001", "unitName": "Lon", "unitQty": 1, "clientUnitPrice": 0,
  "isGift": true, "policyRef": { "key": "CT-TANG", "version": 3, "line": "gift" }, "zBill": true }
```

- `zBill: true` — máy bán gắn trong hai trường hợp ở mục 3.
- **Trường hợp 1:** máy đọc cờ "Tách bill Z" của chương trình, gắn `zBill: true` cho dòng quà có `policyRef` của chương trình đó.
- **Trường hợp 2:** nút "Tặng quà Z" gắn `zBill: true`, `isGift: true`, giá 0.
- Mã cũ không gửi thuế (đuôi Z, giá 0đ) vẫn tự sang bill Z như trước, không cần cờ.

**ERP trả về:**
- `order.lines`: bill chính.
- `order.zBill = { code: "<mã>Z", lines: [...] }`: bill Z, mỗi dòng có `sendTax: false`.

**Lỗi ERP chặn (400):**

| reason | Khi nào | Máy bán làm gì |
|---|---|---|
| `POS_BILLZ_ONLY_GIFT` | Dòng gắn `zBill` không phải quà, hoặc còn thu tiền | Bỏ cờ Z, hoặc đưa dòng về giá 0đ quà |
| `POS_BILLZ_NEED_MAIN` | Đơn chỉ có quà Z, không có hàng mua | Báo "Thêm hàng khách mua trước khi tặng quà Z" |

## 5. In bill, bản sao website, hoá đơn

- In **hai phiếu**: bill chính (mã gốc) và bill Z (mã + Z), cùng giờ.
- Bản sao về website: bill Z vào `zsale` / `zexport` như hiện nay, mã + Z.
- Hoá đơn điện tử: chỉ bill chính. Không đưa dòng `sendTax: false` lên hoá đơn.
- Trả hàng: trả bill chính thì hỏi trả kèm quà của bill Z. Trả đúng dòng, đúng lô.

## 6. Phía ERP đã làm (11/12/2026)

- Nhận cờ `zBill` trên dòng. Chặn `POS_BILLZ_ONLY_GIFT` và `POS_BILLZ_NEED_MAIN`. Tách `zBill` mã + Z.
- Chứng từ kế toán: một chứng từ bán, dòng quà Z là dòng quà 0đ (không doanh thu, không thuế).
- Sổ kho: dòng quà bill Z mang **cờ không hoá đơn** (`inventory_movements.hoa_don = khong_hoa_don`). Nhờ đó tồn của mỗi mặt hàng tách được thành tồn có hoá đơn và tồn Z (tài liệu 53).

## 7. Cần đội POS xác nhận

1. Chỗ khai ô "Tách bill Z" của chương trình ở WordPress, và cách máy bán đọc cờ này.
2. Nút "Tặng quà Z" đặt ở dòng hàng hay ở thanh công cụ giỏ.
3. Chuyển dòng 0đ sang bill Z sau khi đã bán (`/orders/:id/lines/:lineId/move-to-z`, đã có): giữ như cũ.

## 8. Cột Z trên dòng chứng từ (12/12/2026)

Áp chung cho **phiếu mua (nhập), phiếu chuyển kho, phiếu bán BH10**:

- Mỗi dòng có ô **Z**. Tích = dòng **không xuất hoá đơn**; không tích = dòng có hoá đơn. Ô Z ở tiêu đề tích / bỏ cả phiếu.
- Phiếu đã là loại không hoá đơn (số đuôi Z, ô Hoá đơn "Z", chuyển kho Z) thì không có cột Z — cả phiếu đã là Z.
- **Ghi** (kể cả nháp) xong phần mềm hỏi **Tách bill Z?** → dòng tích Z sang phiếu mới **số = số phiếu chính + "Z"**, cùng đối tượng (NCC / khách / kho nhận), cùng ngày, nối phiếu chính ở sổ chứng từ. Mọi dòng đều Z → chính phiếu đổi số thành số + "Z".
- Chưa tách thì **không duyệt** được (nhắc Tách bill Z). Bấm Duyệt khi còn dòng Z → hỏi tách rồi duyệt cả hai.
- **Tồn trên dòng theo loại**: dòng Z xem tồn **không hoá đơn** của mã, dòng thường xem tồn **có hoá đơn**. Kiểm xuất quá tồn cũng theo loại (KHO11 cùng cách tính).
- Phiếu bán: tiền khách trả giữ ở phiếu chính tới đủ tổng, phần dư sang bill Z.

**Cài đặt bán hàng BH17 → khối "Bill Z (không xuất hoá đơn)" → Bill Z nhận** (khoá `bizcity.pos.bill_z_mode`, áp máy bán + BH10):

| Chọn | Nghĩa |
|---|---|
| **Chỉ quà 0đ** (mặc định) | bill Z chỉ có quà 0đ; dòng thu tiền tích Z bị từ chối |
| **Cả dòng có tiền** | dòng Z thu tiền được (không lên hoá đơn), tách bill số + "Z" cùng khách |

Kịch bản test: `apps/api/test/tach-z.test.ts` (mua M1–M6, chuyển kho K1–K7), `apps/api/test/tach-z-ban.test.ts` (bán B1–B9).
