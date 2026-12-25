# NT-BH-142 · Phiếu bán BH10 trả số bản sổ (`ledgerVersion`) cho cầu nối quét bù (G6b)
<!-- [2026-12-24 04:50 PM Võ Hoàng] NGHIEM-THU — phiếu nghiệm thu, Võ Hoàng chốt 24/12 (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — phiếu bán nhập tay BH10 (`modules/phieu-ban/`), lệnh `GET /api/v1/m/phieu-ban/docs` và `GET /api/v1/m/phieu-ban/docs/:id` |
| Màn hình | Không đổi màn (thêm một ô vào khuôn trả về) |
| Ngày tạo | 24/12/2026 |
| Trạng thái | **Đã chốt** — Võ Hoàng chốt 24/12/2026 |
| Mã việc | BH10-LEDGER-VERSION (lộ trình tgs_pos G6b, cầu nối quét bù hằng đêm) |

## 1. Hiện trạng

- Cầu nối WordPress (tgs_pos G6b) quét bù phiếu bán BH10 mỗi đêm để biết phiếu nào đã đổi ở kế toán (duyệt lại, điều chỉnh, huỷ). Cần một số tăng mỗi lần phiếu được nộp sổ lại để so với lần quét trước.
- Bảng `mod_phieu_ban.docs` đã có cột `ledger_version` (0 = chưa nộp sổ lần nào, tăng mỗi lần duyệt lại), nhưng khuôn trả về `toTradeDoc` (`modules/phieu-ban/api/store.ts`) chưa có ô này.

## 2. Quyết định (Võ Hoàng chốt 24/12)

- Thêm ô `ledgerVersion` (số nguyên, = cột `ledger_version`) vào `toTradeDoc`. Danh sách và chi tiết cùng dùng hàm này nên cùng có ô.
- Không đổi ô nào khác, không migration, không quyền mới, không action mới. Thêm một ô vào khuôn trả về (`output` là bản ghi tự do) nên không cần chữ chốt riêng theo RULE-FLOW §3.
- Tệp `store.ts`: không còn trong phạm vi dòng giữ chỗ nào đang làm (DIEUCHINH đã trả 21/12, NT-BH-133 đã xong). Dòng DIEUCHINH vẫn ghi "Võ Hoàng quyết nhả theo R-FLOW-6 (24/12) cho NT-BH-142: store.ts"; NT-BH-142 vào dev thì trả về dòng đó.
- Vé quét BH10 (phương án (1), Võ Hoàng chốt 24/12): WordPress ký một vé riêng cho việc quét, `perms: ['phieu-ban:read']`, `branch_code` = chi nhánh của shop, `email` = tài khoản kỹ thuật của shop. Vé đổi phiên qua `POST /api/v1/auth/wp-sso` như vé máy bán. Kế toán không nới gì thêm.

## 3. Quy tắc

- **R1** · `GET /docs` (từng dòng) và `GET /docs/:id` trả `ledgerVersion` = `ledger_version` của phiếu; phiếu nháp chưa duyệt = 0. Mọi ô khác giữ đúng như khuôn cũ.
- **R2** · Vé `perms: ['phieu-ban:read']` + `branch_code` được wp-sso nhận. Phiên chỉ có đúng quyền `phieu-ban:read`; lập phiếu thì bị 403. wp-sso không có danh sách quyền riêng cho vé WP: quyền của phiên = quyền ghi trong vé, lọc còn những quyền lõi biết (quyền Core + quyền module đang bật). `phieu-ban:read` là quyền của module phieu-ban.
- **R3** · Phiên quét CN01 đọc `GET /docs?branchCodes=CN01` chỉ thấy phiếu CN01, mỗi dòng có `ledgerVersion`.
- **R4** · Phiên quét CN01 nêu chi nhánh khác (`branchCodes=CN02` hoặc `CN01,CN02`) bị 403 `BRANCH_OUT_OF_SCOPE`.
- **R5** · Phiên quét CN01 không nêu `branchCodes` chỉ thấy phiếu CN01, không thấy cả đơn vị. Khoá này dùng SEC-08 (NT-BH-138): phiên vé có `branch_code` bị thu về đúng chi nhánh, và tham số `branchCodes` của lệnh danh sách bị ép theo phạm vi đó.

## 4. Khoảng hở chưa xử lý (chờ Võ Hoàng quyết, không tự sửa)

- **R6** · `GET /api/v1/m/phieu-ban/docs/:id` chưa có trong bảng tra chi nhánh theo bản ghi (`soBanGhi` ở `apps/api/src/modules/access/quyen-chi-nhanh.ts`). Vì vậy phiên khoá CN01 vẫn mở được **chi tiết** phiếu CN02 nếu biết mã phiếu: thử thật trả 200.
- Khoảng hở này có sẵn từ trước, không do NT-BH-142 gây ra. Nhiều khả năng nó cũng áp dụng cho tài khoản bị giới hạn chi nhánh theo HT12 (chưa thử).
- Cầu nối quét chỉ dùng danh sách (lọc theo chi nhánh), nên không bị ảnh hưởng.
- Cách sửa: thêm phiếu BH10 (`/api/v1/m/phieu-ban/docs/:id`, tra `branch_code` ở `mod_phieu_ban.docs`) vào bảng tra. Tệp `quyen-chi-nhanh.ts` nằm trong phạm vi dòng khác, nên phải xin nhường trước.
- Test để `it.todo` ở R6.

## 5. Tình huống nghiệm thu

Test `apps/api/test/nt-bh-142-phieu-ban-ledger-version.test.ts`, chạy trên CSDL test riêng có chữ "test". R2–R5 cần bản có SEC-08 (dev).

| Mã | Tình huống | Kết quả mong đợi |
|---|---|---|
| R1 | Chi tiết phiếu đã nộp sổ 2 lần và phiếu nháp | `ledgerVersion` = 2 / 0; phần còn lại bằng đúng khuôn cũ |
| R1 | Danh sách 3 phiếu | Mỗi dòng có `ledgerVersion` đúng cột; phần còn lại bằng đúng khuôn cũ |
| R2 | Đổi vé quét CN01 | 200; phiên có đúng `['phieu-ban:read']`; lập phiếu bị 403 |
| R3 | Danh sách `branchCodes=CN01` | Chỉ 2 phiếu CN01 |
| R4 | Danh sách `branchCodes=CN02` hoặc `CN01,CN02` | 403 `BRANCH_OUT_OF_SCOPE` |
| R5 | Danh sách không nêu chi nhánh | Chỉ 2 phiếu CN01 |
| R6 | Chi tiết phiếu CN02 bằng phiên CN01 | Đang trả 200 (khoảng hở §4), `it.todo` |

## 6. Chế độ phân quyền chặt (HT12): đã thử, chờ Võ Hoàng quyết

Đã thử trên CSDL test riêng, dev 680f56e5d, bằng một test tạm (không commit).

- **Chế độ bật thường** (`bizcity.authz.branch_scope` = on): phiên quét CN01 chưa được giao nơi làm vẫn đọc được phiếu CN01 (200).
- **Chế độ chặt** (`bizcity.phan_quyen.gioi_han_chat` = on): phiên đổi từ vé WP mà tài khoản chưa được giao nơi làm ở HT12 bị 403 `NO_WORKPLACE`, dù vé có `branch_code`. Có `branchCodes=CN01` hay không thì cũng vậy. Hai loại phiên đã thử:
  - phiên quét (`['phieu-ban:read']` + `branch_code`);
  - phiên thu ngân (`['pos:sell','phieu-ban:read']` + `branch_code`).
- **Nguyên nhân**: hàm `theoVe` (`quyen-chi-nhanh.ts`) bỏ qua chi nhánh của vé khi phạm vi đang rỗng (`if (!ve || q.rong) return q`). Ở chế độ chặt, người chưa được giao nơi làm có phạm vi rỗng.
- **Phương án** (chưa làm):
  - (A) **Vé gắn chi nhánh thì lấy chi nhánh của vé làm nơi làm**, nhưng chỉ khi phạm vi rỗng. Phiên vẫn chỉ ở đúng một chi nhánh. Sửa một dòng ở `theoVe`, thêm test.
    - Được: không phải khai từng tài khoản kỹ thuật / thu ngân ở HT12.
    - Mất: ở chế độ chặt, bất kỳ ai WordPress ký vé cũng làm được ở chi nhánh ghi trong vé. Như vậy WordPress (giữ `WP_SSO_SECRET`) thành nơi quyết nơi làm, đúng như ở chế độ bật thường.
  - (B) **Giao tài khoản ở HT12**: mỗi tài khoản kỹ thuật quét của shop, và mỗi thu ngân, được gán vào đúng chi nhánh của nó.
    - Được: không sửa mã, chế độ chặt vẫn nguyên nghĩa.
    - Mất: phải khai tay theo từng shop. Shop mới mở hoặc người mới mà chưa khai thì bị 403 cho tới khi quản trị gán.
  - **Đề xuất**: (A), và chỉ áp cho phiên vé không phải quản trị (vé `pos:report` không gắn chi nhánh, giữ nguyên). Lý do: ở chế độ chặt, `branch_code` đã khoá phiên về một chi nhánh, nên phiên không rộng hơn chế độ bật thường. Nếu Võ Hoàng muốn chế độ chặt là "chỉ người đã gán ở HT12" thì chọn (B). `quyen-chi-nhanh.ts` nằm trong phạm vi dòng khác, nên chọn (A) thì phải xin nhường trước.
