# S047-46 · Chốt thiết kế: `@ketoan/ui-kit` phần thanh danh sách

<!-- [2026-12-22 11:19 AM Võ Hoàng] S047-46 — chốt thiết kế ui-kit (RULE-FLOW §3: SDK dùng chung) trước PR mã (đóng góp) -->

Việc: S047-46 (PHASE-047, lane 2) = open-silk PHASE-008 SUC-02, phần danh sách. Tài liệu này chốt phần đổi ở gói `@ketoan/ui-kit` (SDK web của module, RULE-FLOW §3) trước khi có PR mã. Người dùng đã chốt bốn quyết định ngày 22/12: lõi trước, app song song; xoá hết dòng đã chọn khi áp lọc hoặc tải lại; nhìn giữ y MH11; menu dòng (`ChucNangDong`) gộp vào việc này.

## 1. Điều không đổi

- Tên xuất của `@ketoan/ui-kit` giữ nguyên: `ThanhDanhSach`, `TheDanhSach`, `useNutBang`, `useBoLoc`, `useChonDong`, các kiểu `ListToolbarProps`, `LuaChonThem`, `NutBang`, `BoLocDanhSach`, `ChonDongThanh`, `TheDanhSachProps`. 47 tệp màn module không phải sửa.
- Chữ ký và kết quả của ba hook giữ nguyên (`useNutBang()`, `useBoLoc(dangAp, apDung, macDinh)`, `useChonDong(rows, key)`).
- Module vẫn chỉ import `@ketoan/ui-kit` (R-BOUND, SC-MOD-1), không import `@bizcity/web-shell` hay `apps/web`.

## 2. Điều đổi

1. **Bỏ bản chép ba hook trong `packages/ui-kit/src/thanh-ds.tsx`.** Ba hook ở ui-kit thành hàm chuyển tới bản do khung giao diện cung cấp qua `provideUiKit` (cùng cách `ThanhDanhSach`, `useT` đang làm). `UiKitListImpl` thêm ba mục tuỳ chọn `useNutBang`, `useBoLoc`, `useChonDong`; `apps/web/src/lib/uiKitHost.ts` đưa hook của bộ khung (`@/components/khung`). Khung không cung cấp thì hook báo lỗi rõ tên hook thiếu, không lặng lẽ chạy bản chép.
   - Lý do: hai bản cùng hình dạng đã lệch (bản ui-kit chữ cứng tiếng Việt, bản khung qua `t()`); sau này bản khung chuyển sang `useSelection` của lõi thì module hưởng luôn luật bỏ chọn G4.
2. **Luật bỏ chọn (G4, khi app lên bản lõi có SUC-02):** `useChonDong` nhận tham số thứ ba tuỳ chọn `{ resetOn }` (giá trị bộ lọc, mã lần tải); một giá trị đổi thì xoá hết lựa chọn. Dòng rời khỏi `rows` vẫn tự rời khỏi lựa chọn như nay. Không truyền thì hành vi như cũ (K1).
3. **Quyền trên nút Thêm ▾:** `LuaChonThem` thêm `quyen?: string`; `ListToolbarProps` thêm `can?: (quyen: string) => boolean`. Lựa chọn người dùng không có quyền thì không hiện. Không khai thì như cũ. Ẩn nút không thay chặn ở máy chủ (DANG-KY-QUYEN).

4. **Việc của màn trên thanh: `thaoTac`** <!-- [2026-12-22 11:54 AM Võ Hoàng] S047-46 — bổ sung thiết kế: thaoTac thay nutRieng (đóng góp) -->. `ListToolbarProps` thêm `thaoTac?: ThaoTacThanh[]`, kiểu mới `ThaoTacThanh` cùng nghĩa trường với `ActionDef` của lõi (`id`, `label`, `run`, `title`, `icon`, `permission`, `keepWhenDenied`, `deniedReason`, `disabledReason`, `confirm`). Dùng cho việc của màn không phải lập phiếu và không phải việc trên dòng (vd Đối chiếu ở màn Đơn online POS), đứng chỗ `nutRieng` cũ (§3g vẫn cấm `nutRieng` / `nutChinh`). Khung vẽ bằng `resolveActions` + `useActionRunner` của lõi: quyền, khoá có lý do, không chạy hai lần; nhìn như nút riêng cũ.
5. **Kiểu mới xuất ra:** `BoLocNhap`, `ChonDongKetQua`, `ChonDongTuyChon`, `ThaoTacThanh` (chỉ kiểu, không đổi tên cũ).

## 3. Phần lõi (open-silk, PR riêng)

Thêm vào `@bizcity/web-shell/list-actions`, chỉ thêm tham số tuỳ chọn, mặc định giữ nguyên hành vi:

| Mục | Nội dung |
|---|---|
| G3 | `CreateMenu` (nút Thêm ▾ tách đôi: phần chữ lập loại chính, mũi tên mở danh sách loại; không có loại chính thì phần chữ mở danh sách); `StatusChip` (chip trạng thái có số đếm, mục cần chú ý tô cảnh báo) |
| G4 | `pruneSelection`, `selectionAfter` (thuần) và `useSelection(rows, key, { resetOn })` |
| Chỗ cắm | `ActionDef.icon` nhận ReactNode, `ActionDef.className`; `ListToolbar` thêm `start`, `className`, `renderAction`; `RowActionMenu` thêm nút chính, nút mở tuỳ biến, nội dung thêm, lớp CSS, neo phải, giữ mở khi bấm trong vùng chỉ định; `BulkActionBar` thêm nhãn, nút Bỏ chọn tuỳ biến, nội dung thêm, lớp CSS |

App chỉ dùng các mục này khi lõi phát hành bản có chúng và app lên bản (L1-17 / S047-51 của lane 1). Trước đó app dùng phần đã có ở lõi 0.9.8 (`resolveActions`, `useActionRunner`).

### 3a. Đợt 2 / 3 trên lõi 0.9.11 (đã làm)
<!-- [2026-12-23 10:08 AM Võ Hoàng] S047-46 — Đợt 2 / 3: thành phần nào của lõi thay thành phần nào của khung (đóng góp) -->

| Khung | Lõi | Ghi chú |
|---|---|---|
| `NutThemChungTu` | `CreateMenu` | lớp `ct-them*`, `pbtn-menu`; không còn loại nào thì không vẽ nút |
| `ChucNangDong` | `RowActionMenu` | việc phụ là nội dung thêm; Esc đóng qua một bộ nghe chung (tiêu điểm không vào menu khi chỉ có nội dung thêm) |
| thanh "Đã chọn" của `ThanhDanhSach` | `BulkActionBar` | hàng của lõi `display: contents` trong `khung.css` |
| `useChonDong` | `useSelection` | trả thêm `ids` |
| `ChipTrangThai` | `currentStatus`, `statusText` | vỏ giữ ô chip MH11; `StatusChip` khác DOM và cách định vị menu |
| `ThanhDanhSach` | không dùng `ListToolbar` | thứ tự MH11 xen Xuất / ★ Bộ lọc / phễu / Cột giữa các nút; `ListToolbar` chỉ xếp nhóm liền nhau |

## 4. Kiểm

- Test S047-46 ở `apps/web`: ba hook của ui-kit chạy bằng bản của khung; khung thiếu hook thì báo lỗi; lựa chọn Thêm ▾ không có quyền thì ẩn; thanh "Đã chọn N" không đổi DOM.
- `npx tsc --noEmit -p apps/web` và typecheck các module đang dùng ba hook.
