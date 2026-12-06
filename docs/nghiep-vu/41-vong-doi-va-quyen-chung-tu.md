<!-- [2026-12-06 10:00 PM Nguyễn Văn Thủy] VD — mọi chứng từ có vòng đời + liên kết cha – con, nền cho phân quyền theo vòng đời (đóng góp) -->
# 41. Vòng đời chứng từ và quyền theo vòng đời

> Nền: [26 — Sổ chứng từ chung](26-so-chung-tu-quy-chuan.md). Migration **0212**, **0213** (06/12/2026; trước đánh số 0211 / 0212, đổi vì trùng số với 0211_supplier_items_rls).
> Mục tiêu: **mọi chứng từ** (mua, bán, kho, thu, chi, chuyển tiền, phiếu kế toán, tài sản) có một dòng ở `business_documents`, cùng một vòng đời, nối cha – con bằng `document_links` → kiểm soát luồng một chỗ và phân quyền theo vòng đời.

## 1. Vòng đời chuẩn

```
Nháp ──Trình──► Chờ duyệt ──Duyệt──► Đã duyệt ──Thực hiện──► Đang thực hiện ──► Hoàn tất
  └───────────────────────────── Huỷ ─────────────────────────────────────────────┘
```

| `status` | Tên hiển thị | Ai làm bước tiếp |
|---|---|---|
| `draft` | Nháp | người lập |
| `pending` | Chờ duyệt | người duyệt |
| `approved` | Đã duyệt | người thực hiện (nhập kho, chi tiền…) |
| `in_progress` | Đang thực hiện | người thực hiện / bên nhận |
| `done` | Hoàn tất | — (sửa bằng chứng từ điều chỉnh) |
| `cancelled` | Huỷ | — |

Trạng thái riêng của phân hệ giữ ở `status_raw`; người duyệt cuối ở `approved_by`, `approved_at`.

## 2. Quyền theo vòng đời

Quyền = **loại chứng từ** (`doc_type`, hoặc cả nhóm `finance.*`) × **hành động**:

| Hành động | Chuyển trạng thái | Ghi chú |
|---|---|---|
| `xem` | — | xem danh sách, chi tiết, chứng từ liên quan |
| `lap` | → `draft` / `pending` | lập, sửa khi còn nháp |
| `trinh` | `draft` → `pending` | gửi duyệt |
| `duyet` | `pending` → `approved` / `done` | không tự duyệt phiếu mình lập (ghi dấu, chưa chặn) |
| `thuc-hien` | `approved` → `in_progress` / `done` | nhập kho, chi tiền, xác nhận nhận tiền |
| `huy` | → `cancelled` | phiếu đã ghi sổ: lập điều chỉnh thay vì huỷ |

Bước này mới chốt **bảng trạng thái + hành động**; gắn vào màn Phân quyền làm ở bước sau của lộ trình.

## 3. Loại chứng từ đưa vào sổ ở 0212 / 0213

| Nguồn | `doc_ref` | `doc_type` | Vòng đời |
|---|---|---|---|
| Phiếu thu / chi / giấy báo có / nợ (`accounting_events`) | `quy.receipt:<id>` · `quy.payment:<id>` · `quy.bank_receipt:<id>` · `quy.bank_payment:<id>` | `finance.receipt` · `finance.cash_payment` · `finance.bank_receipt` · `finance.bank_payment` | nháp chờ duyệt → `pending`; đã ghi sổ → `done` (người duyệt = `accounting_events.approved_by`); huỷ → `cancelled` |
| Thu tiền khách từ máy bán | `quy.customer_payment:<id>` | `finance.customer_receipt` | chờ ghi sổ → `pending`; đã ghi → `done` |
| Phiếu chuyển tiền nội bộ | `quy.transfer:<id>` | `finance.transfer` | đã ghi nơi chuyển, chưa nhận → `in_progress` (`status_raw` = `waiting_receipt`); kế toán xác nhận nhận tiền → `done` (người duyệt = người xác nhận) |
| Phiếu kế toán / số dư đầu kỳ | `ke-toan.journal:<id>` · `ke-toan.opening:<id>` | `accounting.journal` · `accounting.opening` | như phiếu thu, chi |
| Khấu hao, phân bổ kỳ | `tai-san.depreciation:<id>` | `asset.depreciation` | đã ghi → `done` |
| Ghi tăng / giảm / điều chuyển / đánh giá lại / kiểm kê / cấp phát / thu hồi tài sản (`asset_events`) | `tai-san.<increase·decrease·transfer·revalue·count·issue·recall>:<số phiếu>` | `asset.*` cùng tên | theo chứng từ hạch toán kèm (nháp → `pending`, ghi sổ → `done`); không hạch toán → `done`; xoá hết dòng → `cancelled` |

Một **phiếu tài sản** = mọi dòng `asset_events` cùng loại + cùng số phiếu (cột `asset_events.doc_ref` trigger tự điền). Không số phiếu thì mỗi dòng một phiếu (`S<id>`).

## 4. Liên kết cha – con

| Vai | Từ → tới | Ví dụ |
|---|---|---|
| `ledger` | chứng từ → `ledger.event:<doc_key>` | phiếu chi → sự việc kế toán của nó. Thanh toán NCC (`mua-hang.document`) và giấy báo nợ cùng trỏ một `ledger.event` → cha – con |
| `source` | phiếu chi → `quy.payment_request:<id>` | đề nghị thanh toán đã chi bằng phiếu này (`payment_requests.paid_event_id`) |
| `source` | ghi tăng → `ledger.event:<phiếu mua>` | tài sản ghi tăng từ chứng từ mua (`assets.source_event_id`) |
| `settles` | chứng từ tiền → `ledger.event:<chứng từ công nợ>` | mỗi lần đối trừ công nợ (`debt_allocations`) |

## 5. Bảng bỏ / gộp (vừa làm vừa tối ưu)

| Bỏ | Thay bằng |
|---|---|
| `cash_transfer_confirmations` | cột `accounting_events.receipt_confirmation` (jsonb) + trạng thái / người duyệt ở sổ chứng từ chung |
| `asset_depreciation_overrides` | cột `asset_depreciations.override_amount / override_reason / override_by / override_at`; tháng chưa tính có `amount` NULL |

Thêm cột: `accounting_events.approved_by`, `asset_events.doc_ref`.

## 6. Kiểm nhanh sau khi chạy migration

```sql
SELECT doc_type, status, count(*) FROM business_documents
 WHERE module IN ('quy', 'ke-toan', 'tai-san') GROUP BY 1, 2 ORDER BY 1, 2;
SELECT role, count(*) FROM document_links WHERE from_ref ~ '^(quy|ke-toan|tai-san)\.' GROUP BY 1;
```
