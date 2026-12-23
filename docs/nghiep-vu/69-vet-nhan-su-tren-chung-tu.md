# 69 — Vết nhân sự trên chứng từ: ai làm, đang chờ ai, truy trách nhiệm

<!-- [2026-12-23 02:40 AM Nguyễn Văn Thủy] BL-25 — rà vết nhân sự trên sổ chứng từ chung, API người tham gia, lộ trình (đóng góp) -->

## 1. Mong muốn

ERP là hệ thống mọi nhân sự cùng tham gia. Mỗi chứng từ phải trả lời được bốn câu:

1. **Ai đã làm gì, lúc nào:** lập, sửa, ký, duyệt, ghi sổ, huỷ, lập điều chỉnh, nối với chứng từ khác.
2. **Đang chờ ai:** bước kế tiếp là gì, ai có quyền làm bước đó ở chi nhánh của chứng từ. Ví dụ hàng xuất kho chờ thủ kho duyệt.
3. **Người đó thấy việc ở đâu:** việc phải nằm trên bàn làm việc của họ, theo vai trò × chi nhánh làm việc ở HT12.
4. **Liên quan tới chứng từ nào, người nào:** chứng từ tham chiếu qua lại theo cây hành trình HT18, và nhân sự đi kèm từng chứng từ.

Khi lệch tồn, lệch quỹ hay có lỗi bất kỳ, lần theo chứng từ là biết do đâu và ai chịu trách nhiệm. Kế toán chỉ chốt cuối để sổ sách không sai.

## 2. Đã làm (23/12/2026)

| Phần | Ở đâu | Làm gì |
|---|---|---|
| API người tham gia | `GET /api/v1/documents/people?docRef=` (`apps/api/src/modules/access/document-people.ts`) | Gom vết từ 5 nguồn sẵn có, không thêm bảng: đầu phiếu (lập, duyệt), phiên bản (mỗi lần sửa nội dung), chữ ký (ký, huỷ ký), liên kết (ai nối chứng từ), nhật ký thao tác `audit_logs` (chuỗi băm, không sửa, không xoá). Đổi `user:<id>` ra tên người. |
| Đang chờ ai | cùng API, trường `waiting` | Lấy việc ở `desks.ts` khớp loại + trạng thái chứng từ để ra mã quyền của bước. Sau đó lấy những người có quyền đó **tại chi nhánh của chứng từ**: vai trò toàn đơn vị, hoặc vai trò gán tại chi nhánh theo cây HT12; người bị Cấm ở chi nhánh đó không tính. Không ai có quyền thì báo rõ để quản trị phân công. |
| HT18 chi tiết chứng từ | `apps/web/src/features/documents/NguoiThamGia.tsx` | Khối **Người tham gia** đặt trên **Chứng từ liên quan**. Dòng "Đang chờ" nêu bước, mã quyền, chi nhánh và tên người (kèm vai trò). Bảng vết có các cột Lúc · Người · Việc · Ghi chú · Nguồn. |
| Bàn làm việc | `desks.ts` (khung lõi) | Cùng một luật việc vừa đếm việc trên bàn, vừa trả lời câu "đang chờ ai" ở HT18, nên hai chỗ không lệch nhau. |

## 3. Rà sổ chứng từ chung (dữ liệu local 23/12, 1.590 chứng từ)

### 3.1 Cột thời gian / người trên các bảng chứng từ

Các bảng có số chứng từ và trạng thái được chia theo cột. Ký hiệu: C = created_at, U = updated_at, c = created_by, u = updated_by, a = approved_by / posted_by.

| Đủ | Bảng |
|---|---|
| CUcu(a) — đủ | phiếu bán `mod_phieu_ban.docs`, xuất điều chỉnh, đề nghị điều chuyển, kiểm kê `stock_counts`, phiếu chuyển `stock_transfer_docs`, bảng lương / chi lương / BH / thưởng (nhân sự), voucher |
| Thiếu **updated_by** | `business_documents` (sổ chung), `purchase_documents` (mua hàng), `stock_max_requests`, `supplier_items`, `transfer_requests`, `mod_pos.online_orders` |
| Thiếu nhiều | `mod_pos.orders` (không updated_at), `tax_invoices`, `mod_loyalty.vouchers`, `mod_voucher.codes`, `reference_documents`, `allocation_runs`, `mod_pos.cho_ghi_so` |

**Cách bù không cần migration:** ai sửa gần nhất = dòng mới nhất trong vết (phiên bản / nhật ký) mà API đã trả. Chỉ thêm cột `updated_by` vào các bảng phân hệ khi phân hệ đó có màn sửa mà không ghi phiên bản hay nhật ký (xem 3.2).

### 3.2 Độ phủ vết theo loại chứng từ

| Loại | Số | Có nhật ký | Có phiên bản | Đã duyệt mà không ghi người duyệt |
|---|---:|---:|---:|---:|
| purchase.invoice | 415 | 415 | 415 | **412** (hoá đơn kéo về qua cầu nối, không có bước duyệt) |
| contract.application | 451 | 14 | 451 | 0 |
| inventory.receipt | 125 | 84 | 125 | 1 |
| finance.bank_payment | 80 | 75 | 80 | 13 |
| asset.depreciation | 56 | **0** | 56 | 52 (máy tự chạy) |
| finance.customer_receipt | 29 | **0** | 29 | 4 |
| accounting.journal | 18 | 7 | 18 | 8 |
| inventory.exchange, contract.appendix, asset.increase / transfer / count, purchase.prepayment, finance.transfer | 1–9 mỗi loại | **0** | đủ | — |
| contract.rent | 19 | 11 | 19 | 8 phiếu thiếu người lập |

Kết luận:
- Phiên bản phủ 100%, nên luôn biết nội dung đổi lúc nào và ai lưu.
- Nhật ký thao tác còn thiếu ở tiền khách chuyển, khấu hao, đổi hàng, phụ lục hợp đồng và phiếu tài sản.
- Duyệt / ghi sổ ở các phân hệ này chưa để lại vết "ai bấm", cần bổ sung trước.

## 4. Lộ trình

1. **Bù nhật ký ở các loại còn 0** (bảng 3.2): mỗi action duyệt / ghi sổ / huỷ gọi `audit` với `object_id = doc_ref`. Không cần bảng mới.
2. **Việc theo vai đủ các bước duyệt:** mỗi bước duyệt trong vòng đời (`modules/phan-quyen/permissions/*.json` → `workflow`) là một luật việc ở `desks.ts`. Như vậy "đang chờ ai" phủ hết, không chỉ 18 luật hiện có. Cổng quyền nên báo bước duyệt nào chưa có luật việc.
3. **Bàn làm việc theo vai quản lý** (ví dụ quản lý kinh doanh khu vực):
   - xem báo cáo theo cây đơn vị;
   - xem chốt ngày từng cửa hàng (BH31) và lỗi phát sinh trong ngày;
   - nhắc cửa hàng.
   Làm qua nghĩa vụ `defineDuty` của lõi. Cần ghép với BA-G3-1 (Hoàng Anh) và chuẩn `bizcity_accountability@1` (bảng bước: bộ phận, đầu mối, vai làm, vai kiểm, hạn, bằng chứng, bước kế).
4. **Lần ngược từ lệch:** từ một dòng lệch tồn / lệch quỹ, mở hành trình chứng từ và người tham gia của từng chứng từ. Màn hình chỉ ghép HT18 với hai màn sẵn có là sổ kho và sổ quỹ.
5. **Người lập ≠ người duyệt, hạn mức duyệt:** chặn ở action duyệt. Vi phạm cũ hiện thành cảnh báo trong vết.
