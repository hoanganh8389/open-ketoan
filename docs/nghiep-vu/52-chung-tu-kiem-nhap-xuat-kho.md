# 52 — Chứng từ kiêm nhập / xuất kho (không còn phiếu kho con)

*Áp dụng từ 09/12/2026 · migration `0227_chung_tu_kiem_nhap_xuat.sql` · cấu hình `apps/api/src/modules/inventory/loai-chung-tu-kho.ts`*

Đọc hết tài liệu này trước khi làm bất cứ chứng từ nào có dòng hàng: mua, bán (ERP hoặc POS), trả hàng, chuyển kho, kiểm kê, điều chỉnh.

---

## 1. Quy tắc trong một câu

**Chứng từ nghiệp vụ tự kiêm nhập / xuất kho. Không sinh, không đẩy thêm phiếu nhập kho hay phiếu xuất kho cho chứng từ đó.**

| Chứng từ | Kiêm | Tồn |
|---|---|---|
| Mua hàng (nhập kho) | phiếu nhập | + |
| Trả hàng nhà cung cấp | phiếu xuất | − |
| Bán hàng (ERP, POS) | phiếu xuất | − |
| Khách trả lại | phiếu nhập | + |
| Chuyển kho | xuất kho đi + nhập kho đến | − kho đi, + kho đến |
| Điều chỉnh tồn / kiểm kê | nhập (thừa) / xuất (thiếu) | ± |
| **Phiếu nhập kho** lập ở Kho (KHO08) | chính nó | + |
| **Phiếu xuất kho** lập ở Kho (KHO09) | chính nó | − |

Phiếu nhập / xuất kho **chỉ** là chứng từ người dùng tự lập ở phân hệ Kho: nhập khác, nhập trước – mua sau, xuất dùng, xuất khác, xuất tại kho trước khi có chứng từ bán.

## 2. Vì sao bỏ phiếu con

Trước đây (migration 0214), mỗi chứng từ có hàng tự đẻ thêm một "Phiếu nhập kho NK…" hoặc "Phiếu xuất kho XK…" trong sổ chứng từ. Hệ quả:

- KHO08 / KHO09 đầy phiếu ngầm.
- Sổ chứng từ (HT18) và hành trình chứng từ bị trùng.
- Người dùng nhìn hai chứng từ cho cùng một lần nhập hàng.

Phiếu con không có dữ liệu riêng, chỉ là bản sao. Tồn kho chưa bao giờ cộng từ phiếu con, nên bỏ đi **không đổi số tồn, giá vốn, lô**.

## 3. Tồn kho tính thế nào

**Nguồn duy nhất của tồn là bảng `inventory_movements`.**

- Mỗi dòng hàng của chứng từ ghi một dòng `inventory_movements`. `qty > 0` là vào kho, `qty < 0` là ra kho.
- Dòng có đủ: `event_id` (sự việc của chính chứng từ), chi nhánh, phân kho, mã hàng / `item_id`, số lượng, giá trị.
- **Tồn** = `SUM(qty)` theo chi nhánh / phân kho / mã hàng đến ngày cần xem.
- **Thẻ kho, sổ chi tiết hàng hoá, nhập xuất tồn, giá vốn, lô / hạn dùng** đều đọc bảng này.
- `kind` của dòng cho biết chiều. Tập giá trị cố định ở ràng buộc `inventory_movements_kind_check`:
  `purchase, purchase_return, sale, sale_return, transfer_out, transfer_in, adjust_in, adjust_out`.

Không có bảng tồn nào khác được coi là nguồn. `stock_levels` hay số tồn trên POS chỉ là bản tính sẵn để hiển thị nhanh.

## 4. Khuôn loại chứng từ (cấu hình chung)

Tệp `apps/api/src/modules/inventory/loai-chung-tu-kho.ts` là **một nơi duy nhất** quy định loại chứng từ nào kiêm gì và cộng hay trừ tồn.

| Mã khuôn | Tên trên thẻ kho | Nhận theo | Dòng sổ kho → tồn |
|---|---|---|---|
| `PHIEU-NHAP-KHO` | Phiếu nhập kho | doc_key `kho:nk:*` | + |
| `PHIEU-XUAT-KHO` | Phiếu xuất kho | doc_key `kho:xk:*` | − |
| `MUA-HANG` | Mua hàng (kiêm nhập kho) | doc_type `purchase` | `purchase` + |
| `TRA-NCC` | Trả hàng nhà cung cấp (kiêm xuất kho) | `purchase_return` | − |
| `BAN-HANG` | Bán hàng (kiêm xuất kho) | `sale` | − |
| `KHACH-TRA` | Khách trả lại (kiêm nhập kho) | `sale_return` | + |
| `CHUYEN-KHO` | Chuyển kho — xuất chuyển đi / nhập chuyển đến | `transfer` | `transfer_out` −, `transfer_in` + |
| `DIEU-CHINH` | Điều chỉnh tồn kho — điều chỉnh tăng / giảm | `stock_adjustment` | `adjust_in` +, `adjust_out` − |

- Đây là **khuôn hệ thống** (`heThong: true`): nghiệp vụ đang chạy, không xoá, không đổi chiều.
- Đơn vị tự khai thêm khuôn (ví dụ "mua riêng, nhập kho sau") là việc sau. Hiện 90% doanh nghiệp mua kiêm nhập, bán kiêm xuất, nên cố định như trên.
- Hàm `dienGiaiTheKho()` trong tệp này dựng cột **Diễn giải** của thẻ kho (KHO06) và sổ chi tiết hàng hoá. Thẻ kho ghi "Mua hàng (kiêm nhập kho)", "Bán hàng (kiêm xuất kho)"… thay cho "Phiếu nhập kho NK…".

## 5. Thêm nghiệp vụ mới có hàng — làm đúng thứ tự

1. Chứng từ có `doc_type` của nó (sự việc trong `accounting_events`).
2. Khi ghi sổ, dòng hàng ghi `inventory_movements` với `event_id` của **chính sự việc đó**, `kind` đúng chiều.
3. Khai một dòng ở `LOAI_CHUNG_TU_KHO`: mã khuôn, tên, `docTypes`, `bienDong`, `kiem`.
4. **Không** gọi API lập phiếu nhập / xuất kho để "đi kèm" chứng từ. **Không** tạo dòng `business_documents` loại `stock.receipt` / `stock.issue` cho nó.
5. Test: duyệt chứng từ → tồn đổi đúng chiều, thẻ kho có dòng mang tên khuôn, sổ chứng từ **không** có `kho.nhap:` / `kho.xuat:` con.

## 6. Dành cho POS (multisite) và hệ thống ngoài đẩy sang

- Đơn bán POS đẩy **một** chứng từ:
  - `POST /api/v1/documents`, `docType: 'sale'`, `docKey: 'btsoft:<site>:sale:<id>'`.
  - Dòng hàng mang mã hàng, số lượng, phân kho, lô.
  - Chính đơn bán là phiếu xuất.
- Khách trả hàng: đẩy `sale_return`. Thu tiền: đẩy chứng từ thu, là con của đơn bán (liên kết chứng từ), không phải phiếu kho.
- **Không đẩy phiếu xuất kho riêng cho đơn bán.** ERP không còn sinh phiếu xuất con nên không còn chỗ "khớp". Đẩy thêm là trừ tồn hai lần.
- Nhập hàng về cửa hàng bằng chuyển kho: chứng từ `transfer` ở ERP tự kiêm xuất kho đi / nhập kho đến. POS không đẩy phiếu nhập.

## 7. Chứng từ cha – con sau khi đổi

- **Cha** là chứng từ nghiệp vụ: mua, bán, chuyển kho, biên bản kiểm kê…
- **Con** là chứng từ phát sinh *thật* từ cha, ví dụ:
  - Phiếu chi / uỷ nhiệm chi trả cho phiếu mua.
  - Phiếu thu của đơn bán.
  - Hoá đơn của phiếu nhập.
  - Chứng từ điều chỉnh của biên bản kiểm kê.
- Dòng hàng thuộc về cha; cha giữ `item_id` xuyên suốt. Phiếu kho không còn là con.
- **Ngoại lệ có thật — nhập trước, mua sau:**
  - Hàng về trước hoá đơn → thủ kho lập **Phiếu nhập kho** (KHO08, lý do "Nhập mua chưa có chứng từ").
  - Có hoá đơn → bấm *Lập chứng từ mua* trên phiếu đó. Chứng từ mua ghi giá thực, công nợ, **không nhập kho lần hai**.
  - Ở đây phiếu nhập kho là chứng từ người dùng lập, được giữ.

## 8. Đã làm trong đợt này (09/12/2026)

| Việc | Chỗ |
|---|---|
| Trigger sổ chứng từ chỉ ghi phiếu kho cho `kho:nk:*` / `kho:xk:*` | `db/migrations/0227_chung_tu_kiem_nhap_xuat.sql` (`bizcity_doc_put_stock`) |
| Gỡ phiếu kho con đã sinh: dòng `business_documents` `kho.nhap:` / `kho.xuat:` không phải phiếu lập ở Kho, kèm liên kết | cùng migration |
| Khuôn loại chứng từ kho + diễn giải thẻ kho | `apps/api/src/modules/inventory/loai-chung-tu-kho.ts`, `inventory-report.service.ts` (`itemLedger`) |
| Truy vết lô mở thẳng chứng từ gốc (mua, bán, chuyển…) thay vì phiếu kho con | `apps/api/src/phan-he/kho/phieu-kho.ts` (`truyVet`) |
| Test theo quy tắc mới | `phieu-kho`, `chuyen-kho-so-chung-tu`, `kiem-ke-kho` |

Không đổi: số tồn, giá vốn, lô, bút toán. Các số này vẫn đọc `inventory_movements` như trước.

## 9. Kiểm nhanh khi nghi ngờ

```sql
-- Còn phiếu kho con không? (phải ra 0)
SELECT count(*) FROM business_documents
 WHERE doc_type IN ('stock.receipt', 'stock.issue')
   AND doc_ref NOT LIKE 'kho.nhap:kho:nk:%' AND doc_ref NOT LIKE 'kho.xuat:kho:xk:%';

-- Tồn một mã theo chi nhánh / kho
SELECT b.code, m.warehouse_code, SUM(m.qty)
  FROM inventory_movements m JOIN branches b ON b.id = m.branch_id
 WHERE m.sku = 'MÃ-HÀNG' GROUP BY 1, 2;
```
