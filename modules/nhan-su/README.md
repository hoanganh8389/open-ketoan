# Nhân sự (`nhan-su`)

<!-- [2026-12-07 08:28 AM khanhtd] PHASE-044 — B1 (S044-3): nghiệp vụ hồ sơ nhân viên, hợp đồng lao động (đóng góp) -->
<!-- [2026-12-09 12:20 PM khanhtd] PHASE-044 — B2 (S044-4): bảng lương tính thử — nghiệp vụ, action, màn NSU04, test (đóng góp) -->

Module nhân sự – lương của PHASE-044 ([kế hoạch](../../docs/phases/PHASE-044-NHAN-SU-LUONG/00-MASTER-PLAN.md)). Đợt B1: hồ sơ nhân viên và hợp đồng lao động. Đợt B2: bảng lương tính thử. Duyệt, khoá bảng lương và chứng từ `payroll` vào sổ thuộc B3–B4.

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

- **Bảng lương tính thử** (`mod_nhan_su.payroll_runs`, `payroll_lines`): một bảng cho một kỳ × một chi nhánh (mỗi cặp một bảng chưa huỷ). Chưa ghi sổ, chưa duyệt.
  - Lập bảng: lấy nhân viên đang dùng của chi nhánh có hợp đồng đã duyệt giao với kỳ (nhiều hợp đồng thì lấy hợp đồng bắt đầu muộn nhất), mặc định đủ công, tính ngay.
  - Nhập theo dòng: công hưởng lương, nghỉ không lương, giờ làm thêm (ngày thường / nghỉ tuần / lễ), giờ đêm, khoản khoán / thưởng / ăn ca, tạm ứng, thu hồi, trừ khác. **Tính lại** là tính lại cả bảng với dữ liệu hiện hành; dòng nào có lỗi chặn thì không ghi gì.
  - Lương, phụ cấp tính đóng BHXH (`contracts.ins_allowance`), có đóng bảo hiểm lấy từ hợp đồng. Đoàn viên, cư trú (`employees.union_member`, `tax_resident`), người phụ thuộc lấy từ hồ sơ.
  - Tham số pháp lý đọc ở thư viện `vn.tham-so-phap-ly` tại **ngày cuối kỳ** (bảng mã ở `PAY_PARAM_CODES`); thiếu mã → `NS_LIB_PARAM_MISSING`. Chính sách đơn vị chưa có ở thư viện (đoàn phí, ngưỡng ngày không đóng BH, mức miễn ăn ca, trần thu hồi) người lập nhập ([00 §8.3](../../docs/phases/PHASE-044-NHAN-SU-LUONG/00-MASTER-PLAN.md)). Cả hai lưu vào bảng lương làm căn cứ.
  - Miễn thuế tiền làm thêm theo `TNCN_MIEN_LAM_THEM_BAN_DEM` của thư viện (Q044-6 chờ kế toán trưởng); màn ghi rõ đang tính theo cách nào.
  - Cá nhân không cư trú: chặn (`NS_LUONG_NON_RESIDENT`), thuế 20% làm ở B9. Huỷ bảng nháp thay cho xoá.

Luật thuần ở [api/domain/rules.ts](api/domain/rules.ts) và bộ tính lương [api/domain/luong.ts](api/domain/luong.ts); SQL ở [api/store.ts](api/store.ts); nghiệp vụ ở [api/service.ts](api/service.ts) và [api/bang-luong.ts](api/bang-luong.ts).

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
| `nhan-su.bang-luong.list` | `GET /api/v1/m/nhan-su/bang-luong` | `nhan-su:bang-luong-xem` |
| `nhan-su.bang-luong.get` | `GET /api/v1/m/nhan-su/bang-luong/:id` | `nhan-su:bang-luong-xem` |
| `nhan-su.bang-luong.lap` | `POST /api/v1/m/nhan-su/bang-luong` | `nhan-su:bang-luong-lap` |
| `nhan-su.bang-luong.tinh` | `POST /api/v1/m/nhan-su/bang-luong/:id/tinh` | `nhan-su:bang-luong-lap` |
| `nhan-su.bang-luong.huy` | `POST /api/v1/m/nhan-su/bang-luong/:id/huy` | `nhan-su:bang-luong-huy` |

Mọi action ghi cần `Idempotency-Key`. Không action ghi nào mở cho MCP / AI.

## Sự kiện

Chưa phát, chưa nghe sự kiện nào. B1–B2 không ghi sổ.

## Màn

| Mã | Đường dẫn | Màn |
|---|---|---|
| NSU02 | `/app/nhan-su` | Hồ sơ nhân viên ([bản đồ lỗi](web/screens/NhanVienForm.failure-map.json)) |
| NSU03 | `/app/nhan-su/hop-dong` | Hợp đồng lao động ([bản đồ lỗi](web/screens/HopDongForm.failure-map.json)) |
| NSU04 | `/app/nhan-su/bang-luong` | Bảng lương tính thử ([bản đồ lỗi lập bảng](web/screens/BangLuongLapForm.failure-map.json), [bản đồ lỗi nhập công / tính lại](web/screens/BangLuongForm.failure-map.json)) |

## Kiểm thử

- `modules/nhan-su/test/rules.test.ts`: luật thuần.
- `modules/nhan-su/test/luong.test.ts`: bộ tính lương, golden theo ví dụ §8, §10.3, §11.3 của bản mô tả nghiệp vụ; ghép tham số từ mã thư viện.
- `apps/api/test/nhan-su-b1.test.ts`: tích hợp trên CSDL test. Phủ DM04, trùng mã / CCCD, phiên bản, lương tối thiểu, thử việc, duyệt và quyền, chồng thời gian, hợp đồng lần ba, chấm dứt, ngừng dùng.
- `apps/api/test/nhan-su-b2.test.ts`: bảng lương trên CSDL test. Phủ lập bảng, chính sách sai, kỳ trùng, khớp golden §8 qua API, lỗi theo dòng, phiên bản, không cư trú, dòng lạ, huỷ và quyền.
