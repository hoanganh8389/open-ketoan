# Theo dõi tiến độ bốn lane
<!-- [2026-12-20 07:59 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — trang theo dõi tiến độ; tiến độ cả bốn lane đi bằng PR tài liệu vào main -->

Mở ChatGPT hoặc Claude có đọc web, dán nguyên khối dưới đây. Muốn số mới thì hỏi lại "đọc lại và cập nhật"; trợ lý không tự theo dõi giữa hai lần hỏi.

```text
Đọc lại năm nguồn sau, không dùng bản đã nhớ:
1. Điểm và trạng thái: https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/docs/dac-ta-nghiep-vu/chia-viec/SCOREBOARD.md
2. Ai đang giữ việc: https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/docs/phases/CLAIMS.md
3. PR đã vào main: https://github.com/hoanganh8389/open-ketoan/commits/main.atom
4. PR đã vào dev: https://github.com/hoanganh8389/open-ketoan/commits/dev.atom
5. PR đang mở: https://api.github.com/repos/hoanganh8389/open-ketoan/pulls?state=open&per_page=10

Người: lane 1 hoanganh8389; lane 2 H-Joyy; lane 3 Thuy2k; lane 4 TrongKien125.
Báo cho từng lane: điểm, việc xong, việc đang làm, PR đang mở và PR vừa merge (mã việc ở tên PR hoặc tên nhánh, nhánh đích), ca đỏ, việc đang chặn người khác.
Nêu riêng chỗ lệch: PR mã đã merge mà scoreboard chưa đổi, hoặc việc ghi 🟡 mà không có dòng giữ chỗ.
Điểm chỉ lấy từ nguồn 1, không tự tính từ PR. Mã ở nhánh dev là chưa lên main. Nguồn nào không đọc được thì nói rõ, không đoán.
```

## Cái gì đổi lúc nào

| Nguồn | Đổi khi |
|---|---|
| PR đang mở, PR đã merge | Ngay khi có người mở hoặc merge |
| CLAIMS, trạng thái 🟡 | Khi PR giữ chỗ được merge |
| Điểm, ca nghiệm thu | Khi PR tiến độ được merge ([bước 8](CACH-LAM.md)) |

Nguồn 3, 4 chỉ giữ khoảng hai mươi commit gần nhất, nguồn 5 chỉ mười PR mới nhất. Kết quả test do người làm tự nạp: CI chưa chạy được nên chưa có bên thứ hai kiểm lại. Địa chỉ PR không đăng nhập bị GitHub giới hạn số lần đọc mỗi giờ.

## Ghi chú tiến độ
<!-- [2026-12-29 09:36 PM Johnny Chu - Chu Hoàng Anh] NO-LANE2 — tiến độ lane 2 ngày 28–29/12 và nợ chờ phát hành lõi -->

**28–29/12 — lane 1 làm thay lane 2.** Điểm: lane 1 100 · lane 2 **89,7** (từ 82) · lane 3 100 · lane 4 100. Chủ chọn chờ đợt phát hành lõi chung, nên phần còn lại của lane 2 nằm sau đợt đó.

### Nợ chờ phát hành lõi (lane 2)

<!-- [2026-12-30 09:03 AM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — đã ghim 0.9.18 --> App đã ghim lõi **0.9.18: chỉ có #1095** (việc 1 làm được). #1160, #1175, #1176, #1183 chưa có trong 0.9.18, chờ bản lõi sau (việc 2, 3, 4).

Lõi open-backend đã merge, chưa phát hành: #1095 (bộ lọc dùng chung nhận vị trí), #1160 + #1175 (SUC-06b khung thẻ / thanh cửa sổ / nháp máy chủ), #1176 (`DutyDef.alsoSeeWith`), #1183 (`DateInput.inputClassName`, CSS `:where()`). Khi app ghim bản có đủ năm PR này:

| # | Việc | Bước | Tệp / ca |
|---|---|---|---|
| 1 | UAT80 (BL-28) | Chạy lại API + web BL-28 (ca `skipIf(!LOI_NHAN_VI_TRI)` tự bật), gộp JSON, nạp bảng điểm | `apps/api/test/bl-28-bo-loc-theo-vai.test.ts`, `apps/web/src/components/khung/bl-28-bo-loc-theo-vai.test.tsx` |
| 2 | L2-02 → ✅ | Chạy lại ca Cửa hàng trưởng xem nghĩa vụ đóng ngày (đang skip) và BA-G3-1 (tự bỏ `pos:report` khi lõi hỗ trợ); đạt thì đổi ✅ | `apps/api/test/l2-02-cua-hang-truong-pos.test.ts`, `apps/api/test/ba-g3-1-dong-ngay.test.ts` |
| 3 | S047-48 → ✅ | Chạy bài đo Edge `s047-48-do-o-ngay.mjs` (11 vùng) + cả bộ test web; còn ô số có nút ▲▼ dùng bản app và lịch bật ra theo kiểu lõi — rà nhìn | `NgayInput`, `NumInput`, `ngay-input.css` |
| 4 | S047-50 | App nối vào lõi: `TabWorkspace` (`resolve`, `onRedirect`, `storeKey` + `storeOwner`, `current.nav` / `replace`, `metaOf` + `metaKey`, `status`, `onBlocked`, `confirmFull`, `remote`), `WindowDock` + `useDockWindow(…, kept)` + `keepDockDrafts` + `coreDraftKeeper`, dải ghế đọc `WorkspaceSession`; xoá bản chép (`docThe`, `loadTabs`, `luuThe`) chỉ sau khi UAT67, 68, 70, 71, 72, 81, 82 đạt trên commit xoá. Đặc tả: [SUC-06b](https://github.com/hoanganh8389/open-backend/blob/main/docs/phases/PHASE-008-SILK-UI-CONSOLIDATION/30-SUC-06B-SHELL-SEAMS.md) | `apps/web/src/layout/*`; `lib/ghe.ts`, `lib/phieu-do-may-chu.ts` thuộc dòng KHUNG-ERP — mượn qua CLAIMS |
| 5 | S047-49 lát 5 | Thay ruột khung chứng từ sang `document-kit` (lõi 0.9.17 đã có), MH11 nhìn không đổi; làm sau S047-48. Không chờ lõi nhưng chưa ai làm; dòng CLAIMS sẽ nhả sau 3 ngày (R-FLOW-6) | `apps/web/src/components/chung-tu/*` |
| 6 | Bảng điểm | `scoreboard.mjs --write` + `--check`; mọi ca thành CŨ vì đổi ghim thì chạy lại và nạp (gộp JSON API + web) | `SCOREBOARD.md` |

**Lỗi đã thấy, chưa sửa (tệp có chủ):**
- BH31 chi tiết gốc (quyền `pos:report`) nhận `branch` thay vì `branchCode`: người chỉ được gán ở một chi nhánh mất quyền xem chi tiết.
- `lib/ghe.ts` và sổ màn vẫn coi `pos:report` là quyền xem BH31: Cửa hàng trưởng đổi ghế thì thẻ BH31 đang mở có thể hiện khoá (menu, route đúng). Dòng HT12 của Thủy.
- `WS-DESK-MISSING` khi đọc `/api/v1/workspace` thẳng vào lõi cho ghế Cửa hàng trưởng — chưa đo qua đường của app.
- Đỏ sẵn trên main, không do lane 2: 6 ca test web (o-ngay-goc, i18n, bz-cau-noi), 21 lỗi kiểu ở tệp test API khác.

<!-- [2026-12-27 01:05 AM Johnny Chu - Chu Hoàng Anh] SB-CHAY-LAI — ghi chú tiến độ sau lượt chạy lại 26/12 -->

**26/12 (tối) — chạy lại sau HT12-CHUAN.** #2845 (HT12-CHUAN: chỉ còn vai hệ thống owner / staff, vị trí nền `vitri_…`) đổi khoảng 171 tệp, có nhiều tệp test bằng chứng ⇒ kết quả cũ thành CŨ (G7), điểm lane 2–4 tụt (37 / 51,6 / 34,2) dù không có ca mới đỏ. #2849 sửa cài mới hỏng ở migration 0277. Chạy lại 25 tệp test API + 7 tệp test giao diện trên CSDL mới, main `9af5221dd` (#2850 giữ chỗ):

| Lane | Trước HT12 | Sau HT12 (CŨ) | Chạy lại |
|---|---:|---:|---:|
| 1 | 96 | 95 | 98 |
| 2 | 92 | 37 | 82 |
| 3 | 80,5 | 51,6 | 84,7 |
| 4 | 52,7 | 34,2 | 57,3 |

- **UAT80 (BL-28, lane 2) đỏ do HT12-CHUAN.** API: chia sẻ bộ lọc cho `vitri_ke_toan_tong_hop` trả 400 "Vai chưa có" (danh sách vai chia sẻ chưa nhận vị trí nền mới). Giao diện: test còn chờ vai `accountant` trong `ROLES`, nay `ROLES` chỉ còn owner / staff. Cần lane 2 (H-Joyy) và HT12-CHUAN (Thuy2k) thống nhất: ô chọn vai chia sẻ lấy vị trí nền thay vai hệ thống. **28/12 (lane 1, chủ dự án giao):** lõi sửa ở open-backend #1095 (lưu nhận vai trò của đơn vị, danh sách tính vị trí người xem giữ ở mọi nơi); app: ô chọn vai lấy vai trò loại công việc qua GET /api/v1/views/share-roles, nhãn vị trí nền vi + en, test web theo đó. Chạy thử test API với lõi đã sửa: 6/6. Còn đỏ 2 ca API tới khi app ghim bản lõi có #1095 — chủ chọn chờ đợt phát hành lõi chung. <!-- [2026-12-28 10:55 PM Johnny Chu - Chu Hoàng Anh] BL-28-VITRI -->
- **UAT63 (L2-01, lane 2) đỏ theo giờ chạy, không do HT12.** Test đặt giờ hết "bây giờ + 2 giờ"; chạy lúc 23:13 giờ Việt Nam thì qua nửa đêm, máy chủ trả mốc cuối ngày (17:00Z). Đỏ khi chạy từ 22:00 tới 24:00 giờ Việt Nam; chạy giờ khác đạt. Cần lane 2 xem lại test hoặc quy tắc cắt theo ngày. **Đã sửa 28/12 (lane 1, YC-L1-L201-1):** ca "còn hiệu lực" chọn giờ hết trong hôm nay (tối đa 2 giờ, không quá nửa quãng tới 00:00); quy tắc cắt theo ngày giữ nguyên. <!-- [2026-12-28 10:49 AM Johnny Chu - Chu Hoàng Anh] YC-L1-L201-1 — UAT63 hết lệ thuộc giờ chạy -->
- **UAT49 (lane 3) nay đạt** (trước đỏ). **UAT43 (BL-18)** vẫn `it.fails` [lỗ còn], chờ BL-03 của lane 1.
- **Chưa có test bằng chứng (chưa từng chạy), không phải CŨ:** <!-- [2026-12-27 01:45 AM Johnny Chu - Chu Hoàng Anh] THEO-DOI-SUA — bản trước ghi nhầm UAT73–76 vào lane 4 --> lane 3: UAT73–76 (BL-27, chờ BL-19 và S047-49 của lane 2); lane 4: UAT35–37 (BL-05), UAT25–27 (BL-15), UAT28–29 và UAT31–32 (BL-16), UAT83 (BL-29).
- Đo commit cũ hoặc sau khi đổi nhánh: dựng lại `npm run build -w @ketoan/contracts` trước khi chạy; `dist` cũ làm test đọc sai `ROLES`.
