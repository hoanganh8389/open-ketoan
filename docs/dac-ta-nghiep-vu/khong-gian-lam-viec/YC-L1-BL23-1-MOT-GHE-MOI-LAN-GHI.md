# YC-L1-BL23-1 · Một ghế cho mỗi lần ghi (thiết kế, lane 1)

<!-- [2026-12-24 03:59 PM Johnny Chu - Chu Hoàng Anh] YC-L1-BL23-1 — chốt thiết kế trước PR mã (RULE-FLOW §3: chạm đường tính quyền của máy chủ) -->

Nguồn yêu cầu:

- Q-11 đã chốt (một ghế cho mỗi thao tác ghi).
- `bl-23-thiet-ke.md` §6, YC-L1-BL23-1 (ca UAT66, R13).
- `h1-kiem-ke-workspace.md` H2-6 (web gửi `x-bizcity-seat`).
- Kiểm toán `docs/audits/ERP10K-MATURITY-AUDIT-2026-12-24.md`, việc #7, cổng G2: "mỗi lần ghi gắn một ghế", "0 nguồn quyết định ghế trùng".

Tài liệu này chỉ chốt thiết kế. Chưa có mã. Đo trên `main` `50ca5fb61`, lõi `@bizcity/platform` 0.9.12.

## 1. Hiện trạng

| Hạng mục | Trên main | Ghi chú |
|---|---|---|
| Action ghi của app (`effect: 'write'`) | 270, trong 58 tệp | 0 action khai `seat:` |
| Route ghi riêng của app (`.post/.put/.patch/.delete`) | 40 | nhiều nhất: `sites/provisioning.routes.ts` (9), `system/loi-he-thong.ts` (8), `access/access.routes.ts` (5) |
| Handler gọi `ctx.authz.require` / `workspaceWhere` của lõi | 0 | app tự kiểm chi nhánh |
| Chỗ kiểm chi nhánh của app | một hook chung: `apps/api/src/modules/access/quyen-chi-nhanh.ts` | tính chi nhánh của yêu cầu (thân, bản ghi, `X-Chi-Nhanh`), ngoài phạm vi ⇒ 403 `BRANCH_OUT_OF_SCOPE`, trong phạm vi ⇒ cộng quyền tại chi nhánh vào phiên |
| Lõi khi có header `x-bizcity-seat` | đã chặn (WSF-1, ADR-0024) | ghế phải của chính người gọi, còn hiệu lực; quyền của action phải có ở ghế; ghế vào băm idempotency và vào bằng chứng |

Lỗ còn lại:

1. Lõi chỉ thu hẹp **quyền**. **Nơi** (chi nhánh) do hook của app quyết, và hook này tính trên **mọi** lần gán của người gọi. Người giữ ghế ở CN01 và CN02, chọn ghế CN01, vẫn ghi được phiếu CN02.
2. 40 route riêng không qua `runAction`, nên không đọc header ghế.
3. Web chưa gửi header (H2-6 của lane 2 chờ máy chủ nhận).

**Id ghế.** Lõi nhận id ghế theo hai cách: id của lõi (`vai-trò@loại:id`, `seatIdOf`) hoặc id dòng gán (`assignmentIds`). `GET /quyen-chi-nhanh/ghe-cua-toi` trả id dòng gán, nên lõi dùng được ngay. Ngoại lệ là ghế vai trò chính, đang trả `id: 'chinh'`.

## 2. Thiết kế

| # | Quyết định | Vì sao |
|---|---|---|
| D1 | Một nguồn ghế: trạng thái và quyền của ghế lấy từ `openWorkspace` / `bindSeat` của lõi. App không tự tính lại ghế còn hạn, bị thu hồi hay chưa tới ngày. | kiểm toán G2: 0 nguồn ghế trùng |
| D2 | `ghe-cua-toi` thêm trường `ghe` = id lõi (`seatIdOf`) cho mọi ghế, kể cả ghế chính. `id` cũ giữ nguyên (hợp đồng cũ không vỡ). Web gửi `x-bizcity-seat: <ghe>`. | ghế chính hiện là `chinh`, lõi không nhận |
| D3 | Một chỗ chặn: hook `quyen-chi-nhanh`. Với yêu cầu ghi (không phải GET / HEAD) của người dùng có header ghế: (a) `bindSeat` của lõi, lỗi thì trả đúng mã lõi; (b) quyền của phiên chỉ còn quyền của ghế; (c) chi nhánh của yêu cầu, tính như hiện nay kể cả chi nhánh của bản ghi, phải nằm trong `branchCodes` của ghế. Ngoài ⇒ 403 `WS-OUT-OF-SCOPE` (mã có sẵn của lõi). | phủ 270 action và 40 route một lần, không sửa từng handler |
| D4 | Không có header ghế: theo cài đặt đơn vị `bizcity.phan_quyen.ghe_bat_buoc_khi_ghi`. Tắt (mặc định lúc phát hành) thì giữ như hôm nay. Bật thì yêu cầu ghi của người dùng ⇒ 400 `WS-SEAT-REQUIRED`. | bật dần, không vỡ client cũ |
| D5 | Khoá API, trợ lý, POS không có ghế: không áp D3, D4. Giữ như hôm nay. | lõi cũng không cho khoá dùng ghế |
| D6 | Đọc, đếm việc, danh sách: không đổi, vẫn tính mọi ghế (đúng câu chữ YC). | YC-L1-BL23-1 |
| D7 | Route riêng có `Idempotency-Key` đưa id ghế vào băm, như lõi làm với action: cùng khoá, khác ghế là yêu cầu khác. | WSF-1 |
| D8 | Bước này chưa khai `seat:` cho action. Khai `seat:` buộc handler gọi `ctx.seat.require` / `workspaceWhere`, tức sửa 270 handler. D3 đạt cùng kết quả ở một chỗ. Action mới viết sau này khai `seat:` theo lõi. | lean, một chỗ |
| D9 | Mỗi lần từ chối có đủ `code / message / hint`, nêu ghế và chi nhánh. Mã ghế lấy nguyên từ lõi, ở `details.reason`: `WS-SEAT-REQUIRED`, `WS-SEAT-UNKNOWN`, `WS-SEAT-REVOKED`, `WS-SEAT-EXPIRED`, `WS-SEAT-UPCOMING`, `WS-SEAT-ROLE-INACTIVE`, `WS-SEAT-SCOPE-UNSET`, `WS-SEAT-SCOPE-MISSING`, `WS-SCOPE-SOURCE-UNAVAILABLE`, `WS-NOT-ALLOWED`, `WS-PREVIEW-READ-ONLY`. Không thêm mã mới. | R-ERROR, không thêm bộ mã thứ hai |

## 3. Ca nghiệm thu (viết trước mã)

| Ca | Nội dung | Loại |
|---|---|---|
| G1 | Người có ghế Thu ngân CN01 và Thu ngân CN02, gửi ghế CN01, lập phiếu thu CN02 ⇒ 403 `WS-OUT-OF-SCOPE` (mã có sẵn của lõi). Gửi ghế CN02 ⇒ đạt. | API + CSDL |
| G2 | Ghế không phải của người gọi (id ghế của người khác) ⇒ 403 `WS-SEAT-UNKNOWN`. Không lộ ghế đó có hay không. | API |
| G3 | Ghế hết hạn giữa chừng (sau khi mở màn, trước khi bấm lưu) ⇒ 403 `WS-SEAT-EXPIRED`. Ghế bị thu hồi ⇒ `WS-SEAT-REVOKED`. | API |
| G4 | Ghế Kế toán CN01 (không có quyền chi) gửi phiếu chi CN01, dù người đó có quyền chi ở ghế khác ⇒ 403 `WS-NOT-ALLOWED`. | API |
| G5 | Cùng `Idempotency-Key`, khác ghế ⇒ không trả lại phản hồi cũ. | API |
| D8 bánh cóc <!-- [2026-12-24 10:36 PM Johnny Chu - Chu Hoàng Anh] YC-L1-BL23-1-D8 — mã xong --> | xong: STD-ACT-11 (`docs/contracts/BIZCITY-ACTION-v1.md` 1.7.0-draft) + check SC-ACT-3 (`tests/conformance/checks/action/seat-declared.check.mjs`). 554 action ghi có sẵn (app 282, nhân sự 114, kernel 66, POS 38, …) vào baseline làm nợ; action ghi MỚI không khai `seat: 'required'` / `'optional'` ⇒ selfcheck đỏ, pre-push chặn. Thử: thêm một action ghi không khai ghế ⇒ "1 MỚI", khai `seat: 'required'` ⇒ hết. Khoá phát hiện theo chữ của `id` (cả id dựng từ mẫu), không theo số dòng |
| G6 | `bizcity.phan_quyen.ghe_bat_buoc_khi_ghi` tắt, không header ⇒ như hôm nay. Bật ⇒ 400 `WS-SEAT-REQUIRED`. Khoá API vẫn ghi được. | API |
| G7 | Đọc danh sách phiếu với header ghế CN01 vẫn thấy CN02 (D6). | API |
| G8 | `ghe-cua-toi` trả `ghe` cho ghế chính. Gửi `ghe` đó ⇒ ghi được ở mọi chi nhánh vai trò chính mở. | API |

Gắn mã: UAT66, R13, WS-HK-01.

## 4. Phạm vi mã (PR sau, khi thiết kế được duyệt)

- `apps/api/src/modules/access/quyen-chi-nhanh.ts`: D2, D3, D4. Tệp đang ở dòng HT12-CHUAN + KHUNG-ERP (Nguyễn Văn Thủy, `modules/access/**`) ⇒ xin nhường tạm, hoặc Thủy làm theo tài liệu này.
- Một tệp test mới, đề xuất: `apps/api/test/yc-l1-bl23-1-mot-ghe.test.ts` (G1…G8).
- Cài đặt `bizcity.phan_quyen.ghe_bat_buoc_khi_ghi` đăng ký bằng `registerCoreSetting` ngay trong `quyen-chi-nhanh.ts`.
- Không đổi lõi. Không đổi bảng.

## 5. Câu hỏi cho chủ dự án

<!-- [2026-12-24 04:05 PM Johnny Chu - Chu Hoàng Anh] YC-L1-BL23-1 — chủ dự án chốt 24/12: đồng ý cả bốn đề xuất -->
**Chủ dự án chốt 24/12: đồng ý cả bốn đề xuất ở cột phải.**

| Mã | Câu hỏi | Đề xuất (đã chốt) |
|---|---|---|
| Q-SEAT-1 | Bật `bizcity.phan_quyen.ghe_bat_buoc_khi_ghi` mặc định từ bản nào? | tắt ở bản đầu; bật khi web lane 2 (H2-6) đã gửi header trên main |
| Q-SEAT-2 | Chủ đơn vị (vai trò quản trị) có phải chọn ghế khi ghi không? | có, ghế chính của họ mở mọi chi nhánh nên không vướng; một luật cho mọi người |
| Q-SEAT-3 | Route quản trị hệ thống (`sites/provisioning`, `loi-he-thong`) có áp không? | không: các route này không gắn chi nhánh, chỉ áp quyền như hôm nay |
| Q-SEAT-4 | Mã ca HT12 đang giữ `modules/access/**`: nhường tạm cho lane 1, hay Thủy làm? | nhường tạm một tệp `quyen-chi-nhanh.ts`, trả khi merge |

## 6. Ảnh hưởng lane khác

- Lane 2: H2-6 gửi `x-bizcity-seat` = trường `ghe` (D2), không dùng `id`.
- Lane 3, 4: không đổi khi cờ tắt. Khi cờ bật, mọi màn ghi phải đi qua phiên có ghế (H2).

## 7. Kết quả mã

<!-- [2026-12-24 04:25 PM Johnny Chu - Chu Hoàng Anh] YC-L1-BL23-1 — mã xong: D1–D6, D8, D9; D7 để sau -->

| Mục | Trạng thái |
|---|---|
| D1–D4, D6, D8, D9 | xong, trong `apps/api/src/modules/access/quyen-chi-nhanh.ts` (hàm `apGhe`, `chiGiuQuyenGhe`, trường `ghe` của `ghe-cua-toi`) |
| D5 | xong: hook chỉ áp cho người dùng (`auth.kind === 'user'`) |
| D7 | xong <!-- [2026-12-24 07:15 PM Johnny Chu - Chu Hoàng Anh] YC-L1-BL23-1-D7 — mã xong -->: `runCoreAction` (`apps/api/src/modules/auth/core-auth.ts`) chuyển ghế cho lõi như `mountActions` ⇒ lõi băm { ghế, input }; route nạp gói mẫu (`system.routes.ts`, tự giữ khoá) dùng `khoaKemGhe` gắn dấu băm của ghế vào khoá. Route `/_sites/` (Hub gọi bằng khoá máy) không có ghế, không đổi |
| G1, G2, G3 (thu hồi, chưa tới ngày, hết hạn giữa chừng), G4, G6, G7, G8 | `apps/api/test/yc-l1-bl23-1-mot-ghe.test.ts` 8/8 đạt · LOCAL_ONLY <!-- [2026-12-24 09:02 PM Johnny Chu - Chu Hoàng Anh] YC-L1-BL23-1-G3 — thêm ca hết hạn giữa chừng: ghế còn hiệu lực lúc mở màn, lưu được; tới giờ hết (valid_until) rồi lưu ⇒ 403 WS-SEAT-EXPIRED; ghế khác còn hiệu lực vẫn ghi được --> |
| G5 | `apps/api/test/yc-l1-bl23-1-d7-ghe-trong-khoa.test.ts` 3/3 đạt · LOCAL_ONLY: cùng khoá cùng ghế trả lại kết quả cũ; cùng khoá khác ghế ⇒ 409 `IDEMPOTENCY_CONFLICT` (bỏ phần sửa thì ghế kia nhận lại 201 của ghế đầu — test bắt được); không gửi ghế giữ hành vi cũ |

Mã ghế của lõi có tiền tố `WS-`. "Ngoài nơi của ghế" dùng mã `WS-OUT-OF-SCOPE` có sẵn của lõi, không thêm mã mới.
