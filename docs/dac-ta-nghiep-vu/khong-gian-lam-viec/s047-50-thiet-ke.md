# S047-50 · Chốt thiết kế: khung menu, thẻ, cửa sổ và đầu trang dùng bộ của lõi

<!-- [2026-12-22 01:45 PM Võ Hoàng] S047-50 — chốt thiết kế khung (RULE-FLOW §3) trước PR mã (đóng góp) -->

Việc: S047-50 (PHASE-047, lane 2) = open-silk PHASE-008 SUC-06 = S046-9b · 9f · 9g. Người dùng chốt ngày 22/12: làm ngay, 9g để cuối; lõi trước (PR open-silk SUC-06a); đầu trang thêm kiểu "chỉ biểu tượng" vào lõi; lane 2 tự sửa `packages/ui-kit` khi tới 9g; G10 dời sang Report Framework; từ tài liệu Store Day chỉ làm chỗ thẻ hiện trạng thái và lý do lấy từ máy chủ.

## 1. Điều không đổi

- Nhìn MH11 giữ y hệt: thanh nút biểu tượng ở đầu trang, tên màn chỉ hiện khi in, lớp CSS `page-header`, `ws-tab*`, `win-*` của app. So ảnh chụp trước và sau ở mỗi đợt.
- Hành vi của BL-20 (thẻ theo bộ sổ và người), BL-21 (hỏi trước khi quá 20 thẻ), BL-22 (thẻ trên máy chủ), BL-23 (đổi nơi làm việc báo trước từng thẻ), BL-24 (phiếu dở), BL-26 (thẻ khoá theo ghế), L2-01 (thẻ chỉ xem). Các ca UAT81, UAT72, L2-C02, UAT69, UAT66, UAT67, UAT63, UAT70, UAT71, UAT82 chạy lại phải đạt, không nới.
- Tên xuất của `@ketoan/ui-kit` giữ nguyên; module vẫn chỉ import `@ketoan/ui-kit`.
- Lõi không biết gì về kế toán: chỗ cắm nhận hàm và dữ liệu của app, không nhận khoá `core.draft.*`, ghế, bộ sổ.

## 2. Phần lõi (open-silk, PR SUC-06a), chỉ thêm, mặc định như cũ

| Mục | Nội dung |
|---|---|
| Hỏi trước khi quá giới hạn thẻ (BL-21) | `openTab` thêm `evict: false` (đủ thẻ thì trả nguyên danh sách); `TabWorkspace` thêm `confirmFull(pending, tabs)` trả `Promise<đường dẫn cần đóng \| null>`: có đường dẫn thì đóng thẻ đó (báo `onClosed`) rồi mở, `null` thì quay về thẻ đang xem |
| Đổi khoá nhớ (BL-20) | `storeKey` đổi thì nạp lại danh sách thẻ của khoá mới |
| Kho thẻ từ xa (BL-22) | `remote: { load(), save(list) }`: máy chưa có thẻ nhớ thì đọc từ xa, gộp với thẻ vừa mở rồi mới ghi; ghi gom theo thời gian |
| Dữ liệu của thẻ (BL-26) | `Tab.meta`, `metaOf(địa chỉ)` lúc mở; nhớ cùng thẻ |
| Trạng thái thẻ | `status(tab)` trả `{ label, reason, tone, blocked, next }`: chip trên thẻ có chữ (không chỉ màu), lý do đọc được bằng trình đọc màn hình; `blocked` thì thân thẻ không dựng màn mà hiện lý do và bước tiếp (`renderBlocked` để app vẽ riêng) |
| Khác | `showCode` (mã màn trên thẻ), `showCloseOthers` (nút "Đóng thẻ khác" cuối dải), `onTabsChange`, phím ← → Home End giữa các thẻ |
| G9 giữ hộp thoại dở qua tải lại | Giao diện `DraftKeeper { read, write, remove }`, `localDraftKeeper()`, `DockProvider` nhận `drafts`, hook `useKeptDraft(key, value)`. App cắm `core.draft.*` và bộ nhớ máy theo người; lõi chỉ biết khoá và giá trị |
| Menu kéo rộng | `SideNav` thêm `width`, `onResize`, `minWidth`, `maxWidth`: tay nắm ở mép phải (con trỏ kéo, phím ← →) |
| Đầu trang chỉ biểu tượng | Thành phần mới `PageHeaderBar` (tệp mới, kiểu props có tên): một hàng nút biểu tượng (việc của màn · thêm · Làm mới · Xuất · In · Cột · Hướng dẫn · i), nút có `aria-label` và `title`, biểu tượng do app đưa (`icons`), chỗ cắm `exportSlot`, `columnsSlot`; tên màn và tên đơn vị chỉ hiện khi in. Không sửa `PageHeader` hiện có (`ui-kit.tsx` thuộc bề mặt API app đang dùng) |

## 3. Phần app, theo đợt

- **Đợt 1 (lõi 0.9.8, nhìn không đổi):** ô tìm chức năng dùng `searchMenu` của `nav-kit` (giữ tìm theo tên tiếng Việt gốc khi đang dùng tiếng Anh, kết quả như cũ); thẻ dùng hàm thuần `moveTab`, `closeTabs`, `dropParams`, `tabLabel` của `dock-kit`; kho cửa sổ của thanh dưới là `createDockStore` của lõi, lớp phiếu dở BL-24 giữ ở app; chữ cứng của thẻ và ô tìm qua `t()` (vùng `khung`, vi + en); thẻ hiện trạng thái và lý do lấy từ máy chủ (§4).
- **Đợt 2 (khi lõi phát hành bản có SUC-06a và lane 1 đưa app lên, L1-17 / S047-51):** `TabWorkspace`, `WindowDock`, `SideNav`, `MobileNav` của app thành phần nối trên `dock-kit` / `nav-kit` qua chỗ cắm mới; `components/PageHeader.tsx` bọc `PageHeaderBar` (tra tên màn ở app). `AppLayout` là phần nối ở lại app.
- **Đợt 3 = 9g, sau S047-45…49:** `uiKitHost` trỏ sang thành phần lõi, `@ketoan/ui-kit` chỉ còn adapter (giữ tên xuất). Đợt này sửa `packages/ui-kit`, có ghi rõ trong PR như S047-46.

## 4. Thẻ hiện trạng thái và lý do từ máy chủ (Store Day)

- Màn trong thẻ báo trạng thái của chính nó: `datTrangThaiThe(đường dẫn, { nhan, lyDo, buocTiep, muc })` hoặc hook trong màn. Lý do lấy nguyên từ máy chủ theo khuôn lý do BL-30 (`code`, `message`, `hint`, `help_code`): `trangThaiTuLyDo(lyDo)`.
- Thẻ hiện chip chữ (vd "Đã đóng · Chưa chuyển") kèm mã, lý do và bước tiếp trong chú thích và trong chữ ẩn cho trình đọc màn hình. Không chỉ dùng màu.
- Không thêm nút Ghi sổ vào phiếu POS bị kiểm soát. Truy ngược bút toán → chứng từ → bill để S047-49 / BL-27.

## 5. Ngoài phạm vi, ghi lại

- **G10 khung lọc báo cáo:** dời sang việc Report Framework (P1). Chỗ thiếu: lõi chưa có khung lọc báo cáo (cột trái / thanh lọc ngang, kỳ, chi nhánh, nút Xem) tương đương `FilterLayout` / `ReportSideLayout` của app.
- Nhóm thẻ (`TheNhom`) và nhóm menu gọn (`GonGroup`, `menu-gon.ts` của dòng PHASE-044): giữ ở app.

## 6. Kiểm

- Test ở `apps/web/src/layout/s047-50-khung-loi.test.tsx` (đề xuất, tệp mới; tên ca có `S047-50`), viết trước mã, đỏ đúng lý do.
- Lõi: test `.test.mjs` cho từng chỗ cắm, kể cả dựng khung thẻ / cửa sổ không phụ thuộc kế toán; `api-surface --check` phá vỡ 0; `kiem-lean-code` không nợ mới so với main.
- Trình duyệt: MH11 mua hàng và các màn khác, menu, thẻ, cửa sổ, tải lại; so ảnh chụp trước / sau.
