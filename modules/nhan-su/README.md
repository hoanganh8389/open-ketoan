# Nhân sự (`nhan-su`)

<!-- [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): nghiệp vụ hồ sơ nhân viên, hợp đồng lao động (đóng góp) -->

Module nhân sự – lương của PHASE-044 ([kế hoạch](../../docs/phases/PHASE-044-NHAN-SU-LUONG/00-MASTER-PLAN.md)). Đợt B1: hồ sơ nhân viên và hợp đồng lao động. Bảng lương và chứng từ `payroll` vào sổ thuộc các đợt sau.

## Nghiệp vụ

- **Hồ sơ nhân viên** (`mod_nhan_su.employees`, `dependents`): mã nhân viên **trùng mã Danh mục nhân viên DM04** của Core (`dimensions` kind `employee`). Mã này là chiều nhân viên trên sổ (141, …). Module không tự ghi DM04: màn thêm mã vào DM04 qua `PUT /api/v1/dimensions/:kind/:code` (kind `employee`) bằng phiên người dùng (quyền `catalog:write`), rồi mới lưu hồ sơ.
  - Bắt buộc: mã, họ tên, ngày vào làm, chi nhánh, vùng lương. CCCD (12 số) hoặc MST (10 / 12 số) sai dạng → chặn; để trống → nhắc.
  - Trùng mã / CCCD / MST với hồ sơ khác → chặn. MST người phụ thuộc trùng với nhân viên khác trong cùng kỳ → cảnh báo.
  - Không xoá hồ sơ (ECP-13), chỉ ngừng dùng / dùng lại. Mã không đổi sau khi lập.
  - CCCD, MST, số tài khoản không hiện ở danh sách, không ghi log, không vào sổ.
- **Hợp đồng lao động** (`mod_nhan_su.contracts`): thử việc / xác định thời hạn / không xác định thời hạn. Luồng: bản nháp → kế toán trưởng duyệt → đang hiệu lực → chấm dứt. Bản nháp huỷ được (giữ bản ghi). Hợp đồng đã duyệt không sửa được, phải lập hợp đồng mới.
  - Kiểm theo thư viện `vn.tham-so-phap-ly` tại ngày bắt đầu hợp đồng: lương cơ bản ≥ lương tối thiểu vùng, thử việc trong hạn của mức công việc, hợp đồng xác định thời hạn ≤ 36 tháng. Căn cứ (phiên bản thư viện, tham số) lưu ở `contracts.checks`.
  - Chặn hợp đồng xác định thời hạn lần thứ ba; chặn chồng thời gian với hợp đồng khác. Sắp hết hạn trong 30 ngày → nhắc.
  - Khi duyệt, kiểm lại toàn bộ luật tại thời điểm duyệt; lệch phiên bản → `CONFLICT`.

Luật thuần ở [api/domain/rules.ts](api/domain/rules.ts), SQL ở [api/store.ts](api/store.ts), nghiệp vụ ở [api/service.ts](api/service.ts).

## Action

| Action | HTTP | Quyền |
|---|---|---|
| `nhan-su.danh-muc.get` | `GET /api/v1/m/nhan-su/danh-muc` | `nhan-su:nhan-vien-xem` |
| `nhan-su.nhan-vien.list` | `GET /api/v1/m/nhan-su/nhan-vien` | `nhan-su:nhan-vien-xem` |
| `nhan-su.nhan-vien.get` | `GET /api/v1/m/nhan-su/nhan-vien/:id` | `nhan-su:nhan-vien-xem` |
| `nhan-su.nhan-vien.save` | `POST /api/v1/m/nhan-su/nhan-vien` | `nhan-su:nhan-vien-lap` (sửa: thêm `nhan-su:nhan-vien-sua`) |
| `nhan-su.nhan-vien.ngung` | `POST /api/v1/m/nhan-su/nhan-vien/:id/ngung` | `nhan-su:nhan-vien-sua` |
| `nhan-su.hop-dong.list` | `GET /api/v1/m/nhan-su/hop-dong` | `nhan-su:hop-dong-xem` |
| `nhan-su.hop-dong.save` | `POST /api/v1/m/nhan-su/hop-dong` | `nhan-su:hop-dong-lap` |
| `nhan-su.hop-dong.duyet` | `POST /api/v1/m/nhan-su/hop-dong/:id/duyet` | `nhan-su:hop-dong-duyet` |
| `nhan-su.hop-dong.huy` | `POST /api/v1/m/nhan-su/hop-dong/:id/huy` | `nhan-su:hop-dong-huy` |

Mọi action ghi cần `Idempotency-Key`. Không action ghi nào mở cho MCP / AI.

## Sự kiện

Chưa phát, chưa nghe sự kiện nào. B1 không ghi sổ.

## Màn

| Mã | Đường dẫn | Màn |
|---|---|---|
| NSU02 | `/app/nhan-su` | Hồ sơ nhân viên ([bản đồ lỗi](web/screens/NhanVienForm.failure-map.json)) |
| NSU03 | `/app/nhan-su/hop-dong` | Hợp đồng lao động ([bản đồ lỗi](web/screens/HopDongForm.failure-map.json)) |

## Kiểm thử

- `modules/nhan-su/test/rules.test.ts`: luật thuần.
- `apps/api/test/nhan-su-b1.test.ts`: tích hợp trên CSDL test. Phủ DM04, trùng mã / CCCD, phiên bản, lương tối thiểu, thử việc, duyệt và quyền, chồng thời gian, hợp đồng lần ba, chấm dứt, ngừng dùng.
