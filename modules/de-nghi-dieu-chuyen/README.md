# Đề nghị điều chuyển (`de-nghi-dieu-chuyen`) — KHO04

<!-- [2026-12-04 05:17 PM Võ Hoàng] NGHIEM-THU — NT-BH-093: README module, ghi luật tồn lúc tạo theo phạm vi chi nhánh (đóng góp) -->

Phiếu nghiệm thu: [NT-BH-056](../../docs/nghiem-thu/ban-hang/NT-BH-056-de-nghi-dieu-chuyen.md) (luồng), [NT-BH-080](../../docs/nghiem-thu/ban-hang/NT-BH-080-chi-nhanh-nhan-theo-co-cau.md) (chi nhánh nhận theo cơ cấu DM16), [NT-BH-093](../../docs/nghiem-thu/ban-hang/NT-BH-093-ton-kho-chua-phan-kho.md) (tồn lúc tạo).

Chi nhánh lập đề nghị chuyển hàng cho chi nhánh cấp trên / cùng cấp → Chờ duyệt → người duyệt lập phiếu chuyển kho KHO01 (màn gọi `POST /api/v1/kho/transfers`)
→ Đã lập chuyển kho; hoặc Từ chối / Huỷ. Module không ghi sổ: sổ kho, bút toán do KHO01 ghi.

## Tồn

- Tồn kho xuất = kho mặc định của chi nhánh (kho bán) **cộng dòng sổ kho không mã kho** (ghi trước khi có phân kho), như màn bán.
- Mỗi dòng đề nghị giữ **tồn lúc tạo** (`lines[].stock`) — tồn của chi nhánh gửi.
- **NT-BH-093 T3:** `GET /phieu/:id` và `GET /phieu` (mọi `side`, gồm `both`) chỉ trả `lines[].stock` cho người không bị giới hạn chi nhánh
  (`ctx.branchScope` null — kế toán, chủ đơn vị) hoặc có chi nhánh gửi trong phạm vi. Người chỉ thuộc chi nhánh nhận / chi nhánh khác: trường
  `stock` bị bỏ khỏi từng dòng (`stripSenderStock`, `api/domain/rules.ts`).

## Action

| Action | HTTP (`/api/v1/m/de-nghi-dieu-chuyen`) | Quyền |
|---|---|---|
| `de-nghi-dieu-chuyen.phieu.list` | `GET /phieu` | `de-nghi-dieu-chuyen:request-read` |
| `de-nghi-dieu-chuyen.phieu.get` | `GET /phieu/:id` | `de-nghi-dieu-chuyen:request-read` |
| `de-nghi-dieu-chuyen.phieu.save` | `POST /phieu` | `de-nghi-dieu-chuyen:request-create` |
| `de-nghi-dieu-chuyen.phieu.cancel` | `POST /phieu/:id/cancel` | `de-nghi-dieu-chuyen:request-create` |
| `de-nghi-dieu-chuyen.phieu.reject` | `POST /phieu/:id/reject` | `de-nghi-dieu-chuyen:request-approve` |
| `de-nghi-dieu-chuyen.phieu.approve` | `POST /phieu/:id/approve` (`prepare` / `record` / `abort`) | `de-nghi-dieu-chuyen:request-approve` |
| `de-nghi-dieu-chuyen.phieu.reject-nhan` | `POST /phieu/:id/tu-choi-nhan` | `de-nghi-dieu-chuyen:request-receiver-approve` (phạm vi = chi nhánh nhận, NT-BH-107) |
| `de-nghi-dieu-chuyen.phieu.approve-nhan` | `POST /phieu/:id/duyet-nhan` (`prepare` / `record` / `abort`) | `de-nghi-dieu-chuyen:request-receiver-approve` (phạm vi = chi nhánh nhận, NT-BH-107) |
| `de-nghi-dieu-chuyen.danh-muc.get` | `GET /danh-muc` | `de-nghi-dieu-chuyen:request-read` |
| `de-nghi-dieu-chuyen.hang.get` | `GET /hang` | `de-nghi-dieu-chuyen:request-read` |

## Kiểm thử

- `test/rules.test.ts` — luật thuần (dòng, chi nhánh nhận, sửa / huỷ, tồn lúc tạo theo phạm vi).
- `apps/api/test/nt-bh-056-de-nghi-dieu-chuyen.test.ts`, `apps/api/test/nt-bh-093-ton-kho-chua-phan-kho.test.ts` — tích hợp.
