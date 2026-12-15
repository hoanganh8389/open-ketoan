# NT-BH-114 · Hẹn lại đơn online (bot)
<!-- [2026-12-11 01:38 PM Võ Hoàng] NGHIEM-THU — NT-BH-114: phiếu theo chốt C5 rà soát bot 09/12 (docs123/ot-chuong/06-RA-SOAT-BOT-09-12.md §3) (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — đơn online / API bot (module `pos`) |
| Bộ phận yêu cầu | Bán hàng — Võ Hoàng, chốt C5 ngày 09/12/2026 |
| Ngày tạo | 11/12/2026 |
| Trạng thái | **Đang làm** (chưa đẩy, chờ gộp PR giữ chỗ) |
| Liên quan | [NT-BH-109](NT-BH-109-don-online.md) (đơn online + API bot), [NT-BH-116](NT-BH-116-dieu-chuyen-cho-don-tam.md) (hạn của đơn dùng giờ hẹn) |
| Trụ cột / tiêu chí | Sau công tắc `bizcity.pos.feature_online_orders` (mặc định tắt). Một migration module (0024). Một action ghi mới `pos.online.reschedule` (quyền `pos:sell`, bắt Idempotency-Key). Không thêm quyền |

## 1. Hiện trạng

Khách hẹn giao / lấy lúc khác thì nhân viên chỉ ghi chú tay. Bot không biết, và màn điều chuyển không biết khi nào cần hàng.

## 2. Cách làm (chốt C5: làm đơn giản, báo bot, không đánh giá "cố tình")

1. Migration `0024_online_hen_lai.sql` thêm `online_orders.appointment_at` (giờ hẹn) và `appointment_note`.
2. `POST /api/v1/m/pos/online-orders/:id/reschedule` `{at: ISO có múi giờ, note}`:
   - chỉ đơn **Mới / Đã xác nhận**, khác thì 409 `{code, status}`;
   - không đổi trạng thái đơn, ghi giờ hẹn + ghi chú;
   - ghi sự kiện `rescheduled` (phía shop) `{at, note, previousAt}` → bot đọc qua `GET /online/bot/updates?since=`; phát `pos.online.updated` (webhook).
3. Không đếm số lần hẹn, không chặn, không đánh dấu khách.

## 3. Kiểm thử nghiệm thu

| Ca | Nội dung | Kết quả |
|---|---|---|
| T1 | Công tắc tắt → 403 `POS_ONLINE_OFF`; bật lên dùng được | ✅ 11/12 |
| T2 | Hẹn lại 2 lần: trạng thái giữ nguyên; đơn mang giờ hẹn + ghi chú; bot đọc được 2 sự kiện `rescheduled`, lần 2 có `previousAt` | ✅ 11/12 |
| T3 | Giờ sai định dạng → 400; đơn đã huỷ → 409 | ✅ 11/12 |

Test `apps/api/test/nt-bh-114-hen-lai-don-online.test.ts` 3/3 (thử trên máy local).

## 4. Chờ chốt / còn lại

- Nút "Hẹn lại" trên máy bán (tgs_pos, repo khác) chưa làm.
