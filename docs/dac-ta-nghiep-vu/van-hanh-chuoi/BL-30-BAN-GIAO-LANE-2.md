<!-- [2026-12-24 05:40 PM Johnny Chu - Chu Hoàng Anh] BL-30 — Lane 1 trả lời bản đồ S0 của lane 2 (store-day-rt-s0.md): đường nào cổng đã chặn, bằng test nào, hợp đồng và thứ tự bật -->
# BL-30 · Bàn giao Lane 2: cổng ghi sổ Store Day đã chặn những đường nào

Gửi Võ Hoàng (lane 2, STORE-DAY-RT / BH31). Trả lời [bản đồ S0](../chia-viec/store-day-rt-s0.md). Thiết kế: [BL-30-CONG-GHI-SO](BL-30-CONG-GHI-SO.md). Chính sách: [STORE-DAY §7](STORE-DAY.md) (chủ chốt 24/12).

<!-- [2026-12-24 08:05 PM Johnny Chu - Chu Hoàng Anh] BL-30-HOITU — trỏ tài liệu hội tụ -->
> **Cập nhật 24/12:** mã cổng đã vào main (#2658, #2672, #2677, #2687). Chủ chốt **hội tụ** đóng ngày về nghĩa vụ lõi `pos.close-day`: kiến trúc đích và chia việc mới ở [BL-30-HOI-TU-LANE-2.md](BL-30-HOI-TU-LANE-2.md), thay §4 bên dưới ở các bước 2–4.

**Trạng thái:** mã ở nhánh `feat/bl-30-cong-ghi-so`, chưa vào main. Cổng chỉ chạy khi app đăng ký phạm vi (`registerStoreDayScope`). Nhánh này **chưa đăng ký**, nên sau khi merge hành vi hiện hành không đổi.

## 1. Đối chiếu ĐG-01…18

Cổng đặt **một chỗ**: `storeDayGate` trong `postDocumentInner`, ngay trước bước định khoản, chạy cả khi `post: true`. Ba lời gọi xem trước (giao dịch sẽ huỷ) mang cờ `preview` và không qua cổng.

| S0 | Đường | Kết quả ở nhánh | Test (API + PostgreSQL thật) |
|---|---|---|---|
| ĐG-01 | ACC14 ghi một / nhiều | Từ chối `STORE_DAY_TRANSFER_REQUIRED` trước khi đóng, và cả sau khi đóng nếu không qua lần chuyển | `bl-30-cong-ghi-so.test.ts`: "gọi trực tiếp API ghi sổ…", "ngày đã đóng: ghi lẻ ở ACC14 vẫn bị từ chối" |
| ĐG-02 | ACC14 ghi lại (`repost`) | Như ĐG-01 | "ghi hàng loạt trước chốt (… ghi lại)" |
| ĐG-03 | Cửa nạp một chứng từ | Giữ `pending`, mã `SD-HOLD`, không phụ thuộc chế độ docType | "POS bán trước chốt: ACC14 nhận pending (SD-HOLD)…" |
| ĐG-04 | Cửa nạp theo lô | Như ĐG-03 | "auto-post / nhận theo lô trước chốt" |
| ĐG-05, 06 | `core.document.submit`, `ctx.port(LEDGER).submit` | Cùng đi `postDocumentInner` nên cùng bị giữ | chưa có ca riêng: ca của cầu POS (lane 2) sẽ phủ |
| ĐG-07 | `soPos(ctx).submit` | **Không sửa** (tệp của lane 2). Khi cầu gửi sang Kernel thì Kernel giữ theo ĐG-03 | ca cầu POS của lane 2 |
| ĐG-08 | `chotNgay` | Không sửa. Lane 1 thêm API đóng / chuyển riêng (§3). Lane 2 đổi `chotNgay` sang gọi API đó | — |
| ĐG-09 | Tự định khoản (`auto`) | Store Day thắng chế độ `auto` | như ĐG-03 |
| ĐG-10, 11 | Kéo từ kết nối, bể chờ nộp lại | Cùng cửa nạp, cùng bị giữ | chưa có ca riêng |
| ĐG-12 | Xác nhận nhận tiền | Đi `postManyIn`, nên bị chặn **nếu** chứng từ thuộc phạm vi. Phạm vi hiện chỉ gồm `pos:` (`cash_transfer` của đối soát QR không thuộc) | chủ chốt 24/12: **ngoài cổng** (STORE-DAY §7 dòng 11) |
| ĐG-13 | Huỷ / xin huỷ / bỏ định khoản | **Mới:** huỷ chứng từ của ngày đã đóng thì thêm lần kiểm (`huy-chung-tu`), bắt đánh giá lại, dừng lần chuyển. Lần chuyển cũ trả `STORE_DAY_DECISION_STALE`. Chứng từ đã huỷ không được ghi | "huỷ chứng từ sau khi đóng ngày…" (đỏ khi tắt hook, xanh khi bật) |
| ĐG-14 | POS huỷ | Không sửa (lane 2) | — |
| ĐG-15, 16, 17 | Kho, mua hàng, phiếu bán ghi `post: true` | Ngoài phạm vi vì docKey không có tiền tố `pos:`. Muốn đưa vào thì thêm tiền tố vào `posStoreDayScope`, không sửa cổng | chủ chốt 24/12: kho **ngoài cổng**, lệch kho thành phát hiện khi kiểm đóng ngày; phiếu bán tay **ngoài giai đoạn đầu** (STORE-DAY §7 dòng 12, 13) |
| ĐG-18 | Sự việc Kernel tự lập | Ngoài Store Day | — |

## 2. Câu hỏi §4 của S0: chủ đã chốt phần lớn

| S0 §4 | Chủ chốt 24/12 (STORE-DAY §7) | Nhánh làm |
|---|---|---|
| 1. Ma trận ngoại lệ | Đơn ghi nợ, thu nợ: ghi ngay. Bill muộn: ghi ngay, tạo lần kiểm mới, không tự mở lại. Cửa hàng ngoại lệ: ghi ngay, vẫn đóng ngày để kiểm | Đúng như vậy. Ghi nợ = có phần trả bằng hình thức `is_receivable` (vd `CONGNO`) **hoặc** trả thiếu; chủ chốt 24/12 (Q-G6) |
| 2. Theo cửa hàng × ngày hay đơn vị | Đơn vị × cửa hàng × ngày | Khoá dòng `store_days` theo (đơn vị, chi nhánh, ngày). Cửa hàng A lỗi không kéo cửa hàng B (có test) |
| 3. POS trả gì khi Kernel trả `pending` | — | Chỉ `posted` là đã ghi. `pending` / `unchanged` hỏi lại Kernel: `GET …/store-day` (danh sách `docs.pending/posted/error`) |
| 4. QR, kho, phiếu bán tay | Chủ chốt 24/12 (STORE-DAY §7 dòng 11–13): xác nhận tiền QR, chứng từ kho, phiếu bán nhập tay **ngoài cổng**; kho lệch thành phát hiện ở bước kiểm; phiếu bán tay sau này chỉ khi thu tại két cửa hàng Store Day <!-- [2026-12-24 07:45 PM Johnny Chu - Chu Hoàng Anh] BL-30-CHOT — chủ chốt câu 4 --> | Phạm vi giữ `pos:`, mã không đổi |

## 3. Hợp đồng `store-day-transfer@0-nhap`

| Đường dẫn | Quyền | Ghi chú |
|---|---|---|
| `GET /api/v1/ke-toan/store-day?branchCode&date` | `documents:read` | `state`, `rev`, `watermark`, `needsReevaluation`, `canTransfer`, `reasons[]`, `checks`, `history`, `docs.pending/posted/error`, `transfers`, `qrWaitHours` (giờ chờ QR đang áp) |
| `POST /api/v1/ke-toan/store-day/close` | `pos:close-day` | `{branchCode, date, expectedRev, watermark?}`. Lệch `rev` ⇒ 409 `REV_CONFLICT`. Mốc dữ liệu đổi ⇒ 409 `EVIDENCE_STALE`. Thiếu nguồn ⇒ 409 `SOURCE_MISSING` (nêu đúng quầy / ca / hình thức). Không quyền lúc ký ⇒ 403 |
| `POST /api/v1/ke-toan/store-day/reopen` | `pos:close-day-reopen` | `{branchCode, date, expectedRev, reason}`. Lý do bắt buộc. Không mở kỳ (`opensPeriod: false`) |
| `POST /api/v1/ke-toan/store-day/transfer` | `documents:write` (Q-G3 chủ chốt 24/12) | `{branchCode, date, run?, limit?}`. Gửi lại = chạy phần còn thiếu, cùng mã lần chuyển. `limit` 1–500 cho ngày lớn; còn `pending` > 0 thì gọi lại |
| `GET /api/v1/ke-toan/store-day/transfer/:id` | `documents:read` | Tra lại sau khi mất kết nối |

Lý do bị chặn nằm ở `error.details.storeDay` với bốn trường `code`, `message`, `hint`, `help_code`. Trạng thái lần chuyển: `duoc-phep → dang-ghi → da-ghi-du | ghi-mot-phan`, `dung`. "Đã ghi đủ" chỉ khi đủ từng chứng từ. Đối soát sau ghi (`reconciledAt`) chỉ có khi đủ và khớp phiên bản, bút toán, tổng tiền.

<!-- [2026-12-24 06:40 PM Johnny Chu - Chu Hoàng Anh] BL-30-SUA — giờ chờ QR theo cấu hình cho nguồn (STORE-DAY §7 dòng 6) -->
**Giờ chờ QR** (chủ chốt 24/12): khoá `bizcity.pos.qr_wait_hours`, mặc định 24 giờ, quản trị đổi ở HT13. Nguồn (BL-18 / lane 3) báo một khoản QR chưa báo có là phát hiện có `pendingSince` (lúc bắt đầu chờ), **không** tự đặt `waitingUntil`; kiểm đóng ngày tính hạn theo khoá. Trước hạn: `waiting`, vẫn đóng được; quá hạn: phát hiện chặn.

<!-- [2026-12-24 08:20 PM Johnny Chu - Chu Hoàng Anh] BL-30-CHT — tham số chi nhánh đổi tên branch → branchCode -->
**Tham số chi nhánh là `branchCode`** (đổi từ `branch` ngày 24/12, khi hợp đồng còn nháp): lớp phạm vi chi nhánh chỉ nhận ra chi nhánh của yêu cầu qua `branchCode`. Với tên cũ, người được gán tại CN01 đóng được ngày CN02 (ca đỏ ở `bl-30-cua-hang-truong.test.ts`). Bản đọc vẫn trả trường `branch`.

## 4. Lane 2 cần làm

1. **Lệch 4 của S0** (`ok = status !== 'error'`): chỉ `posted` là `da-ghi`. Việc này không phụ thuộc Lane 1.
2. Cầu POS gửi chứng từ sang Kernel ngay khi bán (ĐG-07). Kernel giữ `pending` khi phạm vi đã đăng ký.
3. `chotNgay` gọi `close` rồi `transfer` thay vì nộp từng chứng từ. Dùng `expectedRev` + `watermark` từ `GET`.
4. Thứ tự bật: (a) merge cổng (chưa đăng ký phạm vi). (b) Lane 2 merge 1–3. (c) Đăng ký `posStoreDayScope` trong app: một dòng, PR riêng, cần chủ đồng ý.

## 5. Silk

Không tạo Silk mới. Đề xuất nâng `sales.pos-store-day-realtime` (của Hoàng) khi mã vào main:
- R03 thành `implemented`, nguồn `packages/kernel/src/modules/store-day/gate.ts#storeDayGate`, test `apps/api/test/bl-30-cong-ghi-so*.test.ts`.
- Q01, Q02 chuyển sang quy tắc theo STORE-DAY §7.
- Thêm R06: huỷ chứng từ của ngày đã đóng thì bắt đánh giá lại.

Đây là tệp của Hoàng, nên Lane 1 không tự sửa.

## 6. Còn chặn

| Việc | Chặn bởi |
|---|---|
| Nguồn thật mức quầy × ca × hình thức | BL-08 (lane 4). Test dùng nguồn mẫu đọc chứng từ thật trong sổ |
| Quyền "trưởng cửa hàng đóng ngày cửa hàng mình" | Chủ chốt 24/12 (STORE-DAY §7 dòng 14): vai trò mới cửa hàng trưởng, đóng ngày chỉ cửa hàng được giao, không mở lại. Chờ thêm vào danh mục quyền `bizcity.authz.json` (tệp KHUNG-ERP); hiện `pos:close-day` cấp cho owner, chief_accountant, accountant |
| Câu từ chối nêu quyền còn thiếu (L1-C23) | Lõi: runtime action trả 403 chung (`Errors.forbidden()` ở `@bizcity/platform` `core/actions.js`) khi thiếu quyền cấp action. App không nêu được tên quyền nếu không hạ quyền cấp action, mà việc đó chạm `bizcity.authz.json` (KHUNG-ERP). Đề xuất sửa ở lõi: 403 kèm `details.permission` |
| Tốc độ ghi | Đo được khoảng 0,55 giây mỗi chứng từ (1.248 chứng từ trong 695 giây, máy dev, cùng lúc chạy test khác). Cần đo riêng trước khi thử nghiệm ERP 10K |
