# H1 — Kiểm kê Workspace của lane 2 (ghế, thẻ, cửa sổ, phiên, bộ nhớ đệm)
<!-- [2026-12-23 09:42 AM Võ Hoàng] H1 — kiểm kê Workspace Core First lane 2: bảng đối chiếu lõi / adapter / logic riêng, đếm nguồn quyết định trùng, kế hoạch H2, chỉ số hội tụ (đóng góp) -->
<!-- [2026-12-23 10:35 AM Võ Hoàng] H2 — tiến độ H2-1 + H2-2 (#2520 vào dev, mã chưa lên main): lỗ hổng phiên 2 → 0 trên dev, nhóm "phiên + bộ nhớ đệm" dùng lõi (đóng góp) -->

**Ngày:** 23/12/2026 · **Người làm:** Võ Hoàng (H-Joyy), lane 2 · **Loại:** tài liệu, không sửa mã.
**Đo trên:** Open Kế toán `main` commit `ffe92906b`; lõi open-silk đang ghim **0.9.11** (`package.json` của repo, tag `v0.9.11` = `b1d5c8a5`).

> **Căn cứ là đề xuất, chưa trên main.** Lát H1 và các mã WS-HK-xx lấy từ tài liệu bàn giao "Workspace Core First — Zero Core Duplication" (22/12/2026, cho Hoàng và Kiên). Tài liệu đó **chưa có trên `main`**, nên theo R-FLOW-7 nó chỉ là bản làm việc: chỗ nào khác `main` thì `main` thắng. Trang này không tự chèn WS-HK vào scoreboard, không đổi trạng thái việc, không đổi CLAIMS.

Tài liệu lõi đã đọc (đúng bản 0.9.11): `open-silk/docs/guides/WORKSPACE.md`, `open-silk/docs/adr/ADR-0024-workspace-framework.md`, `open-silk/packages/contracts/src/workspace.ts`, `open-silk/packages/web-shell/src/workspace-model.ts`, `open-silk/packages/web-shell/src/workspace.tsx`, `open-silk/packages/web-shell/src/dock-kit.tsx`, `open-silk/packages/platform/src/core/draft-actions.ts`.

## 0. Tóm tắt

| Con số | Giá trị | Cách đo |
|---|---|---|
| Thành phần đã kiểm kê | **14** | bảng mục 1, mỗi dòng có tệp:dòng trên main |
| Nhóm năng lực của lane 2 | **7** (ghế, phiên + bộ nhớ đệm, đường gửi yêu cầu, thẻ, cửa sổ, phiếu dở, hết hạn ghế) | mục 4 |
| Nhóm đã dùng lõi có test trên main | **3 / 7** (thẻ, cửa sổ, phiếu dở) | mục 4 |
| Nguồn quyết định trùng | **5** nghiệp vụ còn từ 2 nguồn trở lên | mục 2 |
| Lỗ hổng phiên (không phải nguồn trùng, nhưng H2 phải vá) | **2** trên `main` (bộ nhớ đệm không xoá, yêu cầu cũ không bị huỷ) → **0** trên `dev` sau H2-1 + H2-2 (#2520, mã chưa lên main) | mục 2, mục 3.4 |
| Phần logic cũ đã bỏ | **0** | chưa có lát cắt chuyển nào |

Nói ngắn: thẻ, cửa sổ và phiếu dở đã đi qua lõi. Ghế thì chưa: hiện có **ba chỗ tự chọn ghế đang ngồi**, phiên làm việc của lõi (`createWorkspaceSession`) chưa được dùng ở đâu trong app, và một lần ghi chỉ mang chi nhánh (`x-chi-nhanh`), không mang ghế (`x-bizcity-seat`).

## 1. Bảng kiểm kê

Cột "Chủ tệp" theo `docs/phases/CLAIMS.md` trên main lúc đo. Dòng HT12-CHUAN + KHUNG-ERP · BL-25 của Nguyễn Văn Thủy (nhánh `feat/erp-khung-viec`, đang làm) giữ `apps/web/src/layout/**`, `apps/web/src/lib/ghe.ts`, `apps/web/src/components/ChiNhanhLamViec.tsx`, `apps/web/src/features/ban-lam-viec/**`, `apps/api/src/modules/access/**`, `apps/api/src/main-uar.ts`. Tệp không có trong dòng nào ghi "—".

Phân loại:
- **Lõi**: gọi thẳng thành phần / action của lõi.
- **Adapter**: lớp mỏng của app nối dữ liệu app vào lõi, hợp lệ, không quyết định thay lõi.
- **Riêng / legacy**: app tự quyết điều lõi 0.9.11 đã có cách quyết.

| # | Thành phần (tệp:dòng trên main) | Đang làm gì | Phân loại | Lõi 0.9.11 thay được bằng | Chủ tệp |
|---|---|---|---|---|---|
| 1 | `apps/web/src/layout/DaiGhe.tsx` dòng 13–44 | Từ 22/12 chỉ còn dải vàng báo "ghế hết giờ, đã về ghế khác". Hộp "Đổi nơi làm việc" (BL-23) đã bị gỡ ở commit `53d2fd376` (HT12). Gắn ở `apps/web/src/layout/AppLayout.tsx` dòng 173 | Riêng (đọc ghế từ app) | `SeatSwitcher` (web-shell `workspace.tsx` dòng 31) + trạng thái phiên `useWorkspace` | Thủy (layout/**) |
| 2 | `apps/web/src/lib/ghe.ts` dòng 38–42 `useGheCuaToi` | Danh sách ghế lấy từ API riêng của app | Riêng | `core.workspace.open` (trả `seats`, `current`) | Thủy |
| 3 | `apps/web/src/lib/ghe.ts` dòng 54–76 `gheDangNgoi`, `nhoGheDaChon` | Tự chọn ghế đang ngồi theo chi nhánh đang làm, nhớ ghế đã chọn ở `localStorage` khoá `ketoan.ghe:<chủ máy>` | Riêng | `core.workspace.switch` (lõi nhớ ghế đang ngồi), `session.switchSeat` | Thủy |
| 4 | `apps/web/src/lib/ghe.ts` dòng 91–168 `quyenTai`, `tinhTrangThe`, `xetTheTheoGhe` | Báo trước từng thẻ: dùng tiếp / chỉ xem / cần ghế khác / khoá (UAT67, UAT69) | Adapter (chỉ hiển thị; máy chủ vẫn chặn) — nhưng `quyenTai` chép lại công thức `can()` | Không có thành phần lõi tương đương cho thẻ của app; giữ làm adapter, đổi đầu vào sang ghế của lõi | Thủy |
| 5 | `apps/web/src/lib/ghe.ts` dòng 170–279 `henGioHet`, `useTuRoiGheHetGio` | Hẹn giờ tới giờ hết ghế, chép mẫu `watchEnd` của lõi (ghi rõ ở dòng 170–171) | Riêng (chép lõi) | `createWorkspaceSession` tự hẹn giờ theo `seatEndsAt` (web-shell `workspace-model.ts` dòng 138–147) | Thủy |
| 6 | `apps/web/src/layout/TabWorkspace.tsx` dòng 36 | Xếp / đóng / tên thẻ / bỏ lệnh mở bằng `closeTabs`, `moveTab`, `tabLabel`, `dropParams` của dock-kit | **Lõi** | — | Thủy |
| 7 | `apps/web/src/layout/TabWorkspace.tsx` dòng 58–70, 105; 190–224 | Lưu thẻ ở bộ nhớ máy theo người (BL-20); xét lại thẻ theo ghế đang ngồi (BL-26), nút "Đổi ghế và mở" ghi thẳng `nhoGheDaChon` + `workBranch.set` | Adapter (lưu thẻ) + Riêng (đổi ghế không qua phiên) | Lưu thẻ: giữ (thẻ máy chủ đã có ở BL-22). Đổi ghế: `session.switchSeat` | Thủy |
| 8 | `apps/web/src/layout/WindowDock.tsx` dòng 15, 21 | Kho cửa sổ là `createDockStore` của dock-kit; lớp phiếu dở giữ ở app | **Lõi** + adapter | — | Thủy |
| 9 | `apps/web/src/lib/phieu-do-may-chu.ts` dòng 1–54 | Phiếu dở trên máy chủ qua `core.draft.*` (save / mine / get / discard / handover / accept) | **Lõi** (qua REST của lõi) | — (còn thiếu `core.draft.candidates`, xem mục 3) | Thủy |
| 10 | `apps/web/src/lib/auth.tsx` dòng 73–77, 190–200 | Kết phiên: đẩy phiếu dở, thu hồi phiên, dọn thẻ và phiếu dở khỏi máy (BL-20, BL-24). **Không** xoá bộ nhớ đệm dữ liệu | Riêng | `session.setUser(null)` + `session.onWipe(...)` | — |
| 11 | `apps/web/src/lib/auth.tsx` dòng 205–210 `can()` | Quyền trên máy = quyền toàn đơn vị + quyền tại chi nhánh đang làm, trừ luật Cấm | Riêng (hiển thị) | Đọc theo ghế: `core.workspace.open` trả khung bàn đã lọc quyền; quyền thật vẫn ở máy chủ | — |
| 12 | `apps/web/src/lib/api.ts` dòng 127–142 | Mọi yêu cầu gửi `x-chi-nhanh` (chi nhánh đang làm); chỉ huỷ được khi người gọi tự truyền `signal` | Riêng | `workspaceTransport` (gửi `x-bizcity-seat`, nối `signal` của phiên — `workspace-model.ts` dòng 31–48) | — |
| 13 | `apps/web/src/App.tsx` dòng 23–25 | Một `QueryClient` toàn app; không có chỗ nào xoá nó khi đổi người, chi nhánh hay ghế | Riêng | `session.onWipe(() => queryClient.clear())` (WORKSPACE.md mục 4) | — |
| 14 | `apps/web/src/lib/workBranch.ts` dòng 14–31 | Chi nhánh đang làm, nhớ theo đơn vị × người ở `localStorage` | Riêng, giữ được làm "nơi" mặc định | Nơi của ghế (`place`) trong `core.workspace.open` | — |
| 15 | `apps/api/src/modules/access/quyen-chi-nhanh.ts` dòng 473–547 (`gheCuaToi`), 619–626 (route `ghe-cua-toi`) | Máy chủ app tự tính ghế bằng SQL trên `user_role_assignments` (có `valid_until` giờ phút) | Riêng (song song lõi) | Ghế của lõi tính từ phân công còn hiệu lực (`open-silk/packages/platform/src/core/workspace/seats.ts`) | Thủy (access/**) |
| 16 | `apps/api/src/modules/access/quyen-chi-nhanh.ts` dòng 314–323 `chiNhanhCuaYeuCau` | Phạm vi của lần ghi = chi nhánh trong thân ∪ chi nhánh bản ghi; không có thì lấy header `x-chi-nhanh` | Riêng | Một lần ghi một ghế: header `x-bizcity-seat`, action khai `seat: 'required'` + `ctx.seat.require` (WORKSPACE.md mục 3) | Thủy |
| 17 | `apps/api/src/main-uar.ts` dòng 168–169 | `createServer({ workspace: true })`: lõi đã gắn `core.workspace.*`, `core.duty.*` trên đường chạy thật (`apps/api/package.json` `start` = `dist/main-uar.js`) | **Lõi** | — | Thủy (nhường tạm từ BA-G3-1) |
| 18 | `apps/web/src/features/ban-lam-viec/useBanLamViec.ts` dòng 28–37 (BL-25, lane 3) | Đọc bàn làm việc của lõi bằng `api.get` thường, tự chọn ghế theo chi nhánh đang làm (dòng 30) | Lõi (API) nhưng **không qua phiên**; chọn ghế riêng | `createWorkspaceSession` + `session.read(...)` | Thủy (lane 3) |

Ghi chú về số đếm: bảng có 18 dòng vì `lib/ghe.ts`, `TabWorkspace.tsx`, `auth.tsx`, `quyen-chi-nhanh.ts` được tách theo chức năng. Gộp theo đúng danh sách thành phần H1 thì là **14 thành phần**: DaiGhe, lib/ghe, TabWorkspace, WindowDock, phieu-do-may-chu, auth.tsx, api.ts, App.tsx QueryClient, workBranch, API ghe-cua-toi, chiNhanhCuaYeuCau, main-uar, useBanLamViec, ChiNhanhLamViec. `apps/web/src/components/ChiNhanhLamViec.tsx` (dòng 71, 110: chọn chi nhánh và tự sửa chi nhánh ngoài phạm vi) là chỗ hộp BL-23 từng mở ra; nó chỉ đặt `workBranch`, xếp chung nhóm với dòng 14.

Thành phần lõi 0.9.11 **chưa được dùng ở đâu trong app** (tìm trong `apps/web/src`, `modules/*/web`): `createWorkspaceSession`, `workspaceTransport`, `SeatSwitcher`, `WorkspaceDesk`, `session.onWipe`. Phía máy chủ app đã dùng `defineDesk`, `defineWorkspaceSource` (`apps/api/src/modules/access/desks.ts` dòng 121, BL-25).

## 2. Nguồn quyết định trùng (duplicate authority)

Định nghĩa (theo tài liệu đề xuất, mục 9): cùng một nghiệp vụ còn **từ hai nguồn trở lên** quyết định quyền / ghế / việc / chốt có hiệu lực. Adapter hợp lệ không tính.

| # | Nghiệp vụ | Các nguồn đang quyết | Hậu quả có thể gặp |
|---|---|---|---|
| D1 | Ghế đang ngồi | (a) `lib/ghe.ts` dòng 54–57 + `localStorage` `ketoan.ghe` (dòng 59–76); (b) `useBanLamViec.ts` dòng 30 chọn ghế theo chi nhánh đang làm; (c) `current` của lõi qua `core.workspace.switch` | Dải ghế / thẻ và Bàn làm việc có thể đứng ở hai ghế khác nhau cùng lúc |
| D2 | Danh sách ghế và trạng thái từng ghế | (a) SQL riêng `quyen-chi-nhanh.ts` dòng 496–547; (b) ghế của lõi tính từ phân công | Hai danh sách lệch: id khác nhau (app: id lần gán hoặc `chinh`; lõi: `<vai>@<nơi>`), trạng thái khác nhau (app có `thu-hoi`; lõi có `scope_unset`, `unlocated`, không có "thu hồi") |
| D3 | Phạm vi của một lần ghi | (a) header `x-chi-nhanh` (`api.ts` dòng 137) + `chiNhanhCuaYeuCau` (`quyen-chi-nhanh.ts` dòng 314–323); (b) hợp đồng lõi: một lần ghi đúng một ghế, header `x-bizcity-seat` (`open-silk/packages/contracts/src/workspace.ts` dòng 16) | App không gửi ghế ⇒ máy chủ không biết lần ghi thuộc ghế nào; quyền hai ghế có thể cộng dồn trong một lần ghi (khe hở 3 mà ADR-0024 nêu) |
| D4 | Ghế hết giờ | (a) `henGioHet` / `useTuRoiGheHetGio` của app (`lib/ghe.ts` dòng 170–279); (b) `watchEnd` trong `createWorkspaceSession` | Hai bộ hẹn giờ có thể lệch nhau khi app nối phiên lõi; sửa lỗi phải sửa hai nơi |
| D5 | Quyền tại chi nhánh, tính trên máy để ẩn nút / khoá thẻ | (a) `can()` `auth.tsx` dòng 205–210; (b) `quyenTai` `lib/ghe.ts` dòng 96–98 ("cùng công thức", chép tay); lõi trả khung bàn đã lọc quyền theo ghế | Chỉ ảnh hưởng hiển thị (máy chủ vẫn chặn), nhưng sửa luật Cấm ở một chỗ thì chỗ kia lệch |

**Duplicate-authority count = 5.** D1–D4 là trùng với lõi; D5 là trùng trong chính app.

Hai lỗ hổng phiên (không phải nguồn trùng, nhưng điều kiện bắt buộc của tài liệu đề xuất mục 5 đòi vá):

| # | Lỗ hổng | Bằng chứng | Đo được |
|---|---|---|---|
| P1 | Bộ nhớ đệm dữ liệu không xoá khi đổi người / chi nhánh / ghế | Không có lệnh `clear`, `removeQueries`, `resetQueries` nào trên `QueryClient` trong `apps/web/src` (chỉ có hai `cancelQueries` của nút Huỷ báo cáo kho, `BaoCaoKhoPages.tsx` dòng 70, 120). Đăng xuất (`auth.tsx` dòng 190–200) dọn thẻ, phiếu dở, vé, nhưng không dọn bộ nhớ đệm | 0 chỗ xoá; 1 304 chỗ khai `queryKey` trong `apps/web/src` + `modules/*/web` (đếm bằng grep, chưa trừ trùng). Số khoá **không** chứa chi nhánh hoặc ghế: UNKNOWN (chưa rà từng khoá) |
| P2 | Yêu cầu đang chạy của ghế cũ không bị huỷ, câu trả lời về muộn vẫn được vẽ | `api.ts` dòng 127, 141: chỉ dùng `signal` do người gọi truyền | Số màn truyền `signal`: UNKNOWN |

## 3. Kế hoạch lát H2

Mục tiêu H2: **một nguồn ghế** (lõi), đổi ghế / hết hạn / đổi người thì xoá bộ nhớ đệm và huỷ yêu cầu cũ, ghi mang đúng một ghế, dựng lại hộp "Đổi nơi làm việc" bằng `SeatSwitcher` (người dùng đã chốt: dựng bằng lõi). Giao diện dải ghế, thẻ giữ như hiện tại.

### 3.1 Điều kiện trước khi gõ mã

1. **Xin Thủy chia theo tệp** (người dùng đã chốt hướng này): PR tài liệu sửa dòng HT12-CHUAN + KHUNG-ERP trong CLAIMS, Thủy nhường cho lane 2 bốn tệp `apps/web/src/layout/DaiGhe.tsx`, `apps/web/src/layout/TabWorkspace.tsx`, `apps/web/src/layout/WindowDock.tsx`, `apps/web/src/lib/ghe.ts`, kèm ba tệp test `apps/web/src/lib/bl-23-ghe.test.ts`, `apps/web/src/lib/bl-26-xet-quyen-the.test.ts`, `apps/web/src/lib/l2-01-ghe-het-gio.test.ts`. Thủy giữ phần còn lại của `layout/**`, `ChiNhanhLamViec.tsx`, `useBanLamViec.ts`, `access/**`.
2. Giữ chỗ H2 ở CLAIMS (PR tài liệu vào main) với đúng tệp ở bảng dưới.
3. Chạy lại test hiện có trên main làm mốc so sánh (bảng mục 3.3).

### 3.2 Các bước

Mỗi bước một PR nhỏ, có **cờ bật / tắt** để quay về đường cũ; tắt cờ là đường cũ chạy y nguyên (WS-HK-14).

| Bước | Việc | Tệp (chủ) | Cần lane 1 / người khác | Quay lại |
|---|---|---|---|---|
| H2-1 | Adapter phiên: một tệp mới tạo `createWorkspaceSession(workspaceTransport(...))`, gắn token của app, `setUser` khi đăng nhập / `setUser(null)` khi đăng xuất. Chưa đổi màn nào | `apps/web/src/lib/phien-lam-viec.ts` (mới, chưa có; lane 2); `apps/web/src/lib/auth.tsx` (—) hai dòng gọi | — | Cờ tắt: không tạo phiên |
| H2-2 | Xoá bộ nhớ đệm + huỷ yêu cầu cũ: `session.onWipe` gọi `queryClient.cancelQueries()` rồi `queryClient.clear()`; đổi chi nhánh cũng đi qua đường này; `api.ts` nối `signal` của phiên vào mọi yêu cầu không tự truyền `signal` | `apps/web/src/App.tsx` (—), `apps/web/src/lib/api.ts` (—), `apps/web/src/lib/phien-lam-viec.ts` (chưa có, tạo ở H2-1) | — | Cờ tắt: không gắn `onWipe`, không nối `signal` |
| H2-3 | Một nguồn ghế: `DaiGhe`, `TabWorkspace` đọc ghế đang ngồi từ phiên (`core.workspace.open`); đổi ghế bằng `session.switchSeat` thay `nhoGheDaChon`. Adapter chuyển `SeatInfo` của lõi sang dạng `GheDto` mà `xetTheTheoGhe` đang dùng. Bỏ khoá `localStorage` `ketoan.ghe` sau khi so khớp | `apps/web/src/lib/ghe.ts`, `apps/web/src/layout/DaiGhe.tsx`, `apps/web/src/layout/TabWorkspace.tsx` (Thủy nhường) | Lõi thiếu trạng thái "thu hồi" + lý do thu hồi (D2): giữ `ghe-cua-toi` chỉ để lấy lý do, hoặc đề xuất lane 1 thêm vào lõi. `useBanLamViec.ts` (Thủy, lane 3) chọn ghế riêng: nhờ Thủy đọc ghế từ phiên, lane 2 không sửa tệp đó | Cờ tắt: đọc `ghe-cua-toi` như cũ |
| H2-4 | Hết hạn: bỏ `henGioHet` / `useTuRoiGheHetGio`, dùng hẹn giờ `seatEndsAt` của phiên; dải vàng giữ nguyên, nghe sự kiện của phiên | `apps/web/src/lib/ghe.ts`, `apps/web/src/layout/DaiGhe.tsx` | YC-L1-L201-1 (SQL tự viết đọc `valid_until` ở `quyen-chi-nhanh.ts`) để EX10 theo giờ phút khép ở máy chủ | Cờ tắt: hẹn giờ của app |
| H2-5 | Dựng lại hộp "Đổi nơi làm việc" (BL-23, UAT66 / UAT67): `SeatSwitcher` của lõi + bảng "thẻ nào sẽ ra sao" từ `tinhTrangThe` (adapter, giữ). Đặt trong dải ghế | `apps/web/src/layout/DaiGhe.tsx`; thành phần mới ở `apps/web/src/components/` (lane 2) | Nút chi nhánh ở `ChiNhanhLamViec.tsx` (Thủy) cần một lối mở hộp: nhờ Thủy thêm, hoặc mở từ dải ghế | Cờ tắt: hộp không hiện, nút chi nhánh như hiện tại |
| H2-6 | Ghi mang ghế: `api.ts` gửi `x-bizcity-seat` (ghế đang ngồi của phiên) cho lệnh ghi | `apps/web/src/lib/api.ts` (—) | **YC-L1-BL23-1**: máy chủ app nhận một ghế cho mỗi lần ghi. Tên header nên theo hợp đồng lõi `x-bizcity-seat`, không phải `X-Ghe` như bản thiết kế BL-23 viết | Cờ tắt: không gửi header (header lõi chỉ thu hẹp quyền, không cấp thêm) |

Thứ tự: H2-1 → H2-2 (không cần ai, vá ngay P1 / P2) → H2-3 → H2-4 → H2-5 → H2-6 (chờ lane 1). Sau H2-3, H2-4 thì D1, D4 về 0; D2 về 0 khi lõi có lý do thu hồi; D3 về 0 sau H2-6 và YC-L1-BL23-1; D5 về 0 khi `quyenTai` gọi chung một hàm với `can()`.

### 3.3 Ca nghiệm thu WS-HK ánh xạ sang ca đang có

WS-HK là mã theo dõi của tài liệu đề xuất, không thay UAT.

Ca chi tiết phần lane 2 (bộ dữ liệu, bước, kết quả bắt buộc, trạng thái PASS / BLOCKED kèm người chặn): [ws-hk-lane-2-nghiem-thu.md](ws-hk-lane-2-nghiem-thu.md).
<!-- [2026-12-23 10:59 AM Võ Hoàng] WS-HK — dẫn tới bộ ca nghiệm thu WS-HK lane 2 (đóng góp) -->

| Ca đề xuất | Nội dung | UAT / test đang có trên main | Còn thiếu cho H2 |
|---|---|---|---|
| WS-HK-01 | Hai ghế ở hai chi nhánh, đổi liên tục; không lộ kết quả cũ; ghi đúng một ghế | UAT66, UAT67 (BL-23: `apps/web/src/lib/bl-23-ghe.test.ts`, `apps/api/test/bl-23-ghe-cua-toi.test.ts`); UAT69 (BL-26: `apps/web/src/lib/bl-26-xet-quyen-the.test.ts`) | Ca "câu trả lời về muộn của ghế cũ không được vẽ" (P2), "bộ nhớ đệm trống sau khi đổi" (P1), "ghi mang một ghế" (cần YC-L1-BL23-1). Phần hàng việc: lane 4 |
| WS-HK-02 | Hết quyền khi hộp duyệt đang mở; gọi API thẳng bị từ chối | UAT63 / EX10 (L2-01: `apps/web/src/lib/l2-01-ghe-het-gio.test.ts`, `apps/api/test/l2-01-ghe-het-gio.test.ts`) | EX10 giờ phút phía quyền chờ YC-L1-L201-1; ca hết hạn đi qua hẹn giờ của phiên lõi (H2-4) |
| WS-HK-03 | Nháp của A, người B, bản gốc đổi, bàn giao lỗi | UAT68, UAT70, UAT71, UAT82 (BL-24: `apps/api/test/bl-24-phieu-do-may-chu.test.ts`, `apps/api/test/bl-24-goc-doi.test.ts`, `apps/web/src/layout/bl-24-phieu-do-may-chu.test.ts`) | Danh sách người nhận lọc theo quyền: YC-L1-BL24-3 (`core.draft.candidates`, 0.9.11 chưa có). Ca "đổi ghế không mất nháp" (WORKSPACE.md mục 4: phiên không đụng `core.draft.*`) |
| WS-HK-07 | 99/100 quầy, thiếu Q07, expected không biết | Không có UAT lane 2. Gần nhất: BL-25 UAT64/65/77–79 (lane 3), BL-08 UAT21 và BL-01 UAT34 (lane 4) | Lane 2 chỉ hiển thị trạng thái nguồn từ máy chủ; chưa có ca |
| WS-HK-08 | Hai ca lệch +200k / −200k, QR đang chờ | Không có UAT lane 2. Gần nhất: BL-30 L1-C18–26 (lane 1) | Chưa có ca lane 2 |
| WS-HK-10 | Dữ liệu đến muộn sau ký, việc chuyển tiếp | Không có UAT lane 2. Gần nhất về "gốc đổi thì kiểm lại": UAT71 (BL-24) | Chưa có ca lane 2 |
| WS-HK-12 | Thử hai vai qua `WorkspaceDesk` | BL-25 UAT64/65/77–79 (lane 3, `apps/api/test/bl-25-ban-lam-viec.test.ts`) | Lane 2 giao phiên + `SeatSwitcher` cho Thủy dùng; không tự đánh đạt |
| WS-HK-14 | Quay lại từng lát trên cùng bộ dữ liệu | Không có | Mỗi bước H2 chạy test hai lần: cờ bật và cờ tắt |

### 3.4 Tiến độ

| Bước | Trạng thái | PR | Bằng chứng | Còn lại |
|---|---|---|---|---|
| H2-1 | Mã vào `dev` (#2520), **chưa lên `main`** | giữ chỗ #2514, mã #2520 | `apps/web/src/lib/h2-phien-lam-viec.test.ts` (ở `dev`, chưa tách lên `main`) | Phiên gọi `core.workspace.open` lúc đăng nhập; chưa màn nào đọc trạng thái phiên (H2-3) |
| H2-2 | Mã vào `dev` (#2520), **chưa lên `main`** | #2520 | Cùng tệp test: 7 đỏ trước mã, 8/8 xanh sau mã (WS-HK-01 cờ bật, WS-HK-14 cờ tắt). Chrome thật, API giả lập: đổi chi nhánh / kết phiên giữa yêu cầu chậm ⇒ `AbortError` (cờ bật); kết quả cũ vẫn về (cờ tắt) | Yêu cầu của app đi vòng qua phiên (`lib/api.ts`): app giữ tín hiệu huỷ riêng, làm mới trong `session.onWipe` vì lõi 0.9.11 không cho đọc tín hiệu của phiên |

Cờ tắt: `VITE_TAT_PHIEN_LAM_VIEC=1` (lúc dựng) hoặc `localStorage['ketoan.tat-phien-lam-viec']='1'` (trên máy, tải lại trang). Không thêm khoá cấu hình. P1 / P2 đóng trên `dev`; nguồn quyết định trùng vẫn **5** (H2-1, H2-2 không bỏ nguồn nào, D1 / D4 về 0 sau H2-3, H2-4).

## 4. Chỉ số hội tụ lane 2 tại `ffe92906b`

Không đặt %. Chỉ số nào chưa đo ghi UNKNOWN.

| Chỉ số | Giá trị | Ghi chú |
|---|---|---|
| Inventory coverage | **14 / 14** thành phần H1 đã đối chiếu | Mẫu số do H1 lập cho lane 2 (ghế, thẻ, cửa sổ, phiên, bộ nhớ đệm). Hàng việc / bàn / nghĩa vụ / nguồn của lane 3, lane 4 không tính ⇒ độ phủ toàn chương trình: UNKNOWN |
| Core-backed coverage | **3 / 7** nhóm trên `main`; **4 / 7** trên `dev` (thêm "phiên + bộ nhớ đệm", H2-1 + H2-2 #2520, mã chưa lên main) | Đã dùng lõi: thẻ (dock-kit), cửa sổ (`createDockStore`), phiếu dở (`core.draft.*`). Chưa: ghế, phiên + bộ nhớ đệm, đường gửi yêu cầu, hết hạn ghế. Bằng chứng: test có trên main (mục 3.3); biên nhận Evidence Ledger (`run_id`) cho từng nhóm: UNKNOWN |
| Duplicate-authority count | **5** (D1–D5) | Mục tiêu 0 sau H2 + yêu cầu lane 1 |
| Queue parity | Không thuộc lane 2 | Lane 4 (K1) |
| Unauthorized / duplicate writes | UNKNOWN | Chưa có ca ghi mang ghế; cần YC-L1-BL23-1 |
| Evidence coverage | UNKNOWN | Các ca đạt trong trang lane 2 chưa kèm `run_id` khớp commit + phiên bản + bộ dữ liệu |
| Adoption gaps | **5** | Bảng dưới |
| Legacy removal | **0** | Chưa bỏ phần logic cũ nào |
| Scale workspace | UNKNOWN | Lane 2 chưa đo; số của lõi (SCALE-10K) không phải số của app |

Adoption gaps:

| # | Thiếu | Người xử lý | Mã |
|---|---|---|---|
| G1 | Máy chủ app chưa nhận một ghế cho mỗi lần ghi (`x-bizcity-seat`) | lane 1 (hoanganh8389) | YC-L1-BL23-1 |
| G2 | SQL quyền tự viết đọc `valid_until` (`quyen-chi-nhanh.ts`, `role-assignment.service.ts`) chưa qua lõi | lane 1 | YC-L1-L201-1 — **đã xong 28/12**: năm câu SQL tự viết ở `quyen-chi-nhanh.ts` đọc giờ phút qua `dangHieuLuc`; `role-assignment.service.ts` vốn đã đọc. <!-- [2026-12-28 10:49 AM Johnny Chu - Chu Hoàng Anh] YC-L1-L201-1 — đóng G2 --> |
| G3 | Danh sách người nhận bàn giao phiếu dở chưa lọc theo quyền | lane 1 (lõi) | YC-L1-BL24-3 (`core.draft.candidates`) |
| G4 | Ghế của lõi không có trạng thái "thu hồi" và lý do thu hồi mà UAT66 cần | lane 1 (lõi) — chưa có mã yêu cầu; H2-3 đề xuất | (sẽ tạo khi làm H2-3) |
| G5 | Bàn làm việc (BL-25) chọn ghế riêng, không qua phiên | Thủy (lane 3) phối hợp | — |

## 5. Kiểm lại các số ở trang này

```bash
git grep -n "createWorkspaceSession\|workspaceTransport\|SeatSwitcher\|onWipe" -- apps/web/src 'modules/*/web'     # 0 dòng = chưa dùng phiên lõi
git grep -n "\.clear()\|removeQueries\|resetQueries" -- apps/web/src                                              # không có dòng nào trên QueryClient
git grep -n "x-chi-nhanh\|x-bizcity-seat" -- apps/web/src apps/api/src                                            # chỉ có x-chi-nhanh
git -C ../open-silk show v0.9.11:packages/web-shell/src/workspace-model.ts | sed -n 122,170p                      # phiên lõi: abort, watchEnd, onWipe
```
