# Kiểm kê điện thoại và kiểm soát nội bộ (`kiem-ke-ksnb`) — KK01–KK07, KSNB01–05

<!-- [2026-12-19 11:45 AM kiennt] NT-KHO-020 — README module (đóng góp) -->

Phiếu nghiệm thu: [NT-KHO-020](../../docs/nghiem-thu/kho/NT-KHO-020-kiem-ke-dien-thoai-ksnb.md). Hướng dẫn: [kiem-ke-ksnb](../../docs/huong-dan/kiem-ke-ksnb.md).

Kế toán lập nhiệm vụ kiểm kê theo SKU và giao người đếm → người đếm quét / đếm trên điện thoại (đếm mù, không thấy tồn sổ) → đối chiếu,
đếm lần hai cho dòng vượt ngưỡng → chốt → biên bản (nguyên nhân, hướng xử lý) → lập phiếu kiểm kê kho KHO02 (`POST /api/v1/kho/kiem-ke`)
→ gửi đề nghị điều chỉnh. Lệch lớn sinh cảnh báo KSNB; bảng chỉ số KSNB01 và màn xử lý cảnh báo KSNB05.

Module **không ghi sổ**: số liệu điều chỉnh kho đi qua phiếu KHO02 của Kho. Đọc tồn, giá vốn, sổ kho qua các view `bizcity_read`.

## Luật chính (`api/domain/rules.ts`)

- Vượt ngưỡng: |lệch| ≥ 5% tồn sổ hoặc giá trị lệch ≥ 500.000 đ; sổ 0 mà có lệch → vượt.
- Kết quả cuối = đếm lần hai nếu có. Đếm lần hai do người khác người đếm lần một, bắt buộc ảnh vị trí kệ.
- Người đếm = người đang có `count-entry-create` tại chi nhánh theo HT12 (action nội bộ `access.permission.people` của lõi). Giao nhiệm vụ và giao đếm
  lần hai đều kiểm lại quyền (`KK_COUNTER_RIGHT`). Bảng `counters` (người đã mở màn Đếm) không còn đọc / ghi, giữ lại dữ liệu cũ. <!-- [2027-01-02 09:25 AM kiennt] NT-KHO-020 — (đóng góp) -->
- Tồn sổ / giá vốn chụp tại lần quét đầu của từng SKU; đếm lần hai chụp lại tồn sổ; số gửi muộn vì mất mạng tính tồn ở lúc đếm.
- Cảnh báo: Mới → Đang xác minh → Chờ giải trình → Đang xác minh → Đã kết luận. SLA Cao 24 giờ, Trung bình 72 giờ, Rà soát 7 ngày.
  Chống trùng theo `dedupe_key` (một cảnh báo mở cho mỗi khoá).

## Action (`/api/v1/m/kiem-ke-ksnb`)

| Nhóm | HTTP | Quyền |
|---|---|---|
| Danh mục, nhiệm vụ | `GET /danh-muc`, `GET /nhiem-vu`, `GET /nhiem-vu/:code`, `GET /de-xuat`, `GET /tra-sku`, `GET /nguoi-dem`, `GET /nhiem-vu/:code/anh` | `count-task-read` |
| Lập / xử lý nhiệm vụ | `POST /nhiem-vu`, `…/:code/cancel`, `…/dem2`, `…/tra-lai`, `…/chot`, `…/bien-ban`, `…/bien-ban/gui` | `count-task-manage` |
| Đếm (điện thoại) | `GET /dem`, `GET /dem/:code`, `GET /dem/:code/tra-ma`, `POST /dem/:code/ghi`, `…/ngoai`, `…/nop` | `count-entry-create` |
| Cảnh báo | `GET /canh-bao`, `GET /canh-bao/:code`, `POST /canh-bao`, `…/:code/nhan`, `…/yeu-cau`, `…/ket-luan`, `…/ghi-chu`, `POST /canh-bao/quet` | `control-read` / `alert-handle` |
| Giải trình | `GET /canh-bao-cua-toi`, `POST /canh-bao/:code/giai-trinh` | `alert-explain` |
| Chỉ số KSNB | `GET /ksnb/tong-quan`, `/ksnb/cua-hang/:branch`, `/ksnb/giao-dich`, `/ksnb/chung-tu/:ref`, `/ksnb/phieu-dem` | `control-read` |

Người có vai trò gán theo chi nhánh: lệnh đọc màn Đếm nhận `branchCodes` / `branchCode` (phạm vi đọc), lệnh ghi lấy chi nhánh từ nhiệm vụ.

## Kiểm thử

- `test/rules.test.ts` — luật thuần.
- `apps/api/test/nt-kho-020-kiem-ke-ksnb.test.ts` — tích hợp ca 1–41.
- `apps/api/test/nt-kho-020-ra-soat-ksnb.test.ts` — ca 42–52, rà soát lô-gic kiểm soát nội bộ.
