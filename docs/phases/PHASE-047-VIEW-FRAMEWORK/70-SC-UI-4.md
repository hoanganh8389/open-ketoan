# PHASE-047 · 70 — Chữ chốt thiết kế SC-UI-4: màn mới không tự dựng hộp thoại, không bảng thô
<!-- [2026-12-14 11:47 AM Johnny Chu - Chu Hoàng Anh] PHASE-047 — chỉ đạo: chữ chốt phép kiểm chặn SC-UI-4 (R-FLOW §3, Q047-5 = chặn tệp mới ngay); Võ Hoàng soạn (R-SIG-7) -->
<!-- [2026-12-14 11:47 AM Võ Hoàng] PHASE-047 — S047-8: chữ chốt SC-UI-4 (đóng góp) -->

**Quyết định gốc:** Q047-5 = "chặn tệp mới ngay" (Võ Hoàng, người được giao toàn quyền phạm vi View Framework, 14/12). Theo R-FLOW §3, phép kiểm chặn mới phải có chữ chốt trên `main` trước PR code; tài liệu này là chữ chốt đó.

## 1. Luật

| Mã | Luật | Mức |
|---|---|---|
| **R-VF-1** | Màn không tự dựng hộp thoại: không vẽ lớp `modal`, `modal-mask`, `overlay` đứng riêng, không `role="dialog"`. Dùng `Modal` / `Sheet` / `Confirm` của bộ chung (`@/components/ui`, `@ketoan/ui-kit`, `@bizcity/web-shell`) | chặn tệp mới |
| **R-VF-2** | Màn không viết `<table>` thô cho danh sách / dòng dữ liệu: dùng `DataGrid` (hoặc lưới dòng chung khi VFER-005 có) | chặn tệp mới |
| **R-VF-3** | Ngoại lệ có lý do ngay tại chỗ: chú thích `vf-ngoai-le: <lý do>` trên cùng dòng hoặc dòng ngay trên thẻ (vd mẫu in, tờ khai theo mẫu nhà nước, bảng bố cục hai cột trong thẻ nhỏ) | — |

## 2. Phép kiểm

- **Mã:** SC-UI-4 · tệp `tests/conformance/checks/ui/view-framework.check.mjs` · `gate: CONF-STATIC` · `enforce: ratchet` (như SC-UI-2) · `rules: R-VF-1, R-VF-2`.
- **Phạm vi:** tệp `.tsx` dưới `apps/web/src/phan-he/**`, `apps/web/src/features/**`, `modules/<key>/web/**`; bỏ test, `fixtures`, `dist`. Không quét `apps/web/src/components/**`, `apps/web/src/layout/**`, `packages/ui-kit/**` — đó là thư viện (nơi đặt bản chung), không phải màn.
- **Phát hiện:** mỗi tệp tối đa hai phát hiện, khoá `modal` và `table`; câu báo nêu số chỗ và dòng đầu tiên. Chỗ có `vf-ngoai-le:` không tính. Mẫu khớp giống `scripts/view-framework/do-view-framework.mjs` (cùng biểu thức, để số đo và phép kiểm không lệch).
- **Nợ cũ:** mọi phát hiện hiện có vào `tests/conformance/baseline.json` (chỉ được bớt — `--update-baseline` khi đã gỡ). Tệp **mới**, hoặc tệp cũ **lần đầu** có bảng / hộp thoại tự dựng, là đỏ.
- **Giới hạn đã biết:** khoá theo tệp, không theo số chỗ — tệp đã có nợ `table` thêm bảng nữa không đỏ. Bảng điểm (`30-BANG-DIEM.md`) theo dõi số chỗ bằng công cụ đo; khi mọi màn Bán hàng sạch, cân nhắc chặn theo số.
- **Tự kiểm:** thêm vi phạm mẫu vào `tests/conformance/fixtures/repo-bad/` (một màn tự dựng hộp thoại, một màn có bảng thô, một bảng có `vf-ngoai-le:` không bị bắt) và dòng ở `fixtures/expect.json`.
- **Sổ cổng:** thêm SC-UI-4 vào `docs/standard/cong-kiem.json` cạnh SC-UI-2; bảng nhóm ở `tests/conformance/README.md`.

## 3. Không làm

- Không chặn `style={{…}}` / màu hex ở bước này (4 798 / 567 chỗ — cần lộ trình token riêng).
- Không bắt màn cũ sửa trong PR không liên quan (nợ cũ ở baseline).
- Không đổi màn trong PR thêm phép kiểm.

## 4. Trả nợ — lượt A (bảng thô → `BangDong`)
<!-- [2026-12-20 01:57 AM Võ Hoàng] PHASE-047 — SC-UI-4 lượt A: ghi kết quả trả nợ, cách làm, chỗ còn lại (đóng góp) -->

- **Phạm vi:** 17 tệp `features/`, kế toán, tài sản, thử API không có dòng giữ chỗ khác (bảng nhỏ / bảng nhập trong phiếu và hộp thoại). Đổi `<table>` sang `BangDong` (`@/components/khung`): ô nhập, dòng Cộng, dòng "Thêm dòng" giữ nguyên; không đổi nghiệp vụ.
- **Kết quả đo (LOCAL_ONLY, CI đang khoá):** SC-UI-4 88 → 91,1 (66 → 48 mục nợ); SC-UI-1 90,1 → 91 (376 → 292 mục nợ: ô / nút bị khoá nói lý do qua `khoa` của `BangDong` hoặc `title`; ô chọn kiểu Picker chưa nhận `title` nên chưa trả). Baseline chỉ bớt — lấy giao của nợ cũ và nợ đo lại cho hai kiểm này, không ghi thêm nợ của kiểm khác.
- **Đa ngôn ngữ:** lý do khoá ô, nhãn ô mới đi qua `t()` — vùng `bang` (`apps/web/src/i18n/bang.ts`), chữ dùng chung lấy vùng `ketoan`. Nợ SC-UI-5 mới do lượt này: 0.
- **Ngoại lệ:** `LapBctcPage` bảng B01/B02/B03 ghi `vf-ngoai-le:` (mẫu của Bộ Tài chính, R-VF-3).
- **Còn lại, chưa đổi:** `DvtGiaBan` (ô nhiều tầng, CSS riêng `dvt-gia-ban.css` — `BangDong` dòng 27px không xuống dòng sẽ vỡ); bảng dòng của `VoucherForm` (có dòng phụ chiều phân tích / thuế trải hết bề ngang và dán Excel theo `data-dong` — chờ `LineGrid` của lõi có dòng phụ). Không ghi ngoại lệ cho hai chỗ này vì không phải mẫu in.
- **Lưu ý khi dùng `BangDong`:** `rong` là bề rộng **tối thiểu** (px); phần trăm không có tác dụng trên ô bảng. Trong thân `Modal` (lưới 2 cột) bảng là con trực tiếp thì thêm `className="full"`.

## 5. Trả nợ — lượt B (Mua hàng, tờ khai thuế)
<!-- [2026-12-20 02:51 AM Võ Hoàng] PHASE-047 — SC-UI-4 lượt B: ghi kết quả trả nợ Mua hàng + tờ khai thuế, ngoại lệ, chỗ còn lại (đóng góp) -->

- **Phạm vi:** tệp Mua hàng không có dòng giữ chỗ khác (chính sách, hoá đơn NCC, hợp đồng, bảng giá mua, hạn mức, trả tiền theo hoá đơn) và `KhaiThuePage`. Hai đợt: #2131 (7 tệp + tờ khai) và đợt 2 (13 tệp). Không đổi nghiệp vụ, không đổi dữ liệu gửi đi.
- **Kết quả đo (LOCAL_ONLY, CI đang khoá):** SC-UI-4 91,1 → 95,1 (48 → 39 → 27 mục nợ). SC-UI-1 giữ 292 (không thêm nợ). Baseline chỉ bớt (giao nợ cũ và nợ đo lại).
- **`BangDong` thêm `onRowDoubleClick`** (cộng thêm, không đổi hành vi cũ): bảng nhấp đúp mở chi tiết / sửa (đăng ký thực hiện, giá và chính sách của hợp đồng, chứng từ theo hợp đồng) đổi được mà giữ thao tác cũ. Nút trong dòng tự `stopPropagation`.
- **Cách giữ màu riêng của màn:** đặt lớp CSS cũ lên `className` của `BangDong` (vd `bgm-tb`, `ckma-table`) — bộ chọn con cháu (`.bgm-tb tr.chon td`) vẫn ăn, còn chiều cao dòng / kẻ ô theo khung chung. Dòng chưa ghép mã dùng `dong-chua-ma` có sẵn ở `khung.css`.
- **Ô nhiều dòng trong `BangDong`** (dòng 27px, `nowrap`): bọc nội dung bằng `<div style={{ whiteSpace: 'normal' }}>` (cảnh báo ghép mã, gợi ý, tên trên văn bản). Ô có ô nhập kèm nhãn: bọc `inline-flex`, vì `td > .input` bị ép rộng 100%.
- **Hàng ô lọc dưới tiêu đề** (rà soát lập chứng từ từ hoá đơn): truyền `loc={{ ganPheu, hangTim }}` tự dựng, `hangTim` vẽ `<tr className="dgrid-filter">` theo cột đang hiện (`an` cho cột ẩn).
- **Đa ngôn ngữ:** nhãn ô nhập mới (`aria-label`) và tiêu đề cột mới đi qua `t()` vùng `bang` (`col.*`). Nợ SC-UI-5 mới do lượt này: 0.
- **Ngoại lệ (`vf-ngoai-le:`):** tờ khai 01/GTGT và hai phụ lục NQ 204 (mẫu tờ khai, R-VF-3); hai khối ký / tổng tiền của mẫu in phiếu mua; ma trận NCC × mặt hàng của Bảng giá mua (bấm từng ô chọn giá, cột dính trái — cùng loại với ma trận MH39); hai form khai điều khoản thanh toán / hạn mức (nhãn – ô nhập, không phải danh sách).
- **Hộp thoại tự dựng:** cảnh báo "hoá đơn bị thay thế" ở `HoaDonModal` đổi sang `Modal small`.
- **Còn lại, chưa đổi:** `DongDichVu` (`mh-lines`, bảng dòng chứng từ theo mẫu MH11) và `DuoiBang` (`db-tong`) — chờ `LineGrid` của lõi; `PhieuMuaForm`, `ChiPhiMuaHang`, `NhapExcel`, `GiaNccTheoMa`, `PhuLucHopDong`, `BangGiaMua`, `DangKyMaxPage` nằm ngoài phạm vi giữ chỗ lượt này.

## 6. Trả nợ — lượt C (màn module, `BangDong` ở `@ketoan/ui-kit`)
<!-- [2026-12-20 10:32 AM Võ Hoàng] PHASE-047 — SC-UI-4 lượt C: BangDong ở @ketoan/ui-kit (BIZCITY-EXTENSION 1.11.0-draft §3i), 5 màn module, chỗ còn lại (đóng góp) -->

- **Vì sao cần thành phần mới:** màn module chỉ import `@ketoan/ui-kit`, ở đó chỉ có `DataGrid`. Bảng nhập dòng không dùng `DataGrid` được, vì lọc / sắp xếp làm lệch chỉ số dòng mà ô nhập dùng để sửa. Chữ chốt: BIZCITY-EXTENSION 1.11.0-draft §3i (#2152).
- **Mặt tiền:** `BangDong` + kiểu `CotDong` / `BangDongProps` ở `packages/ui-kit/src/bang-dong.ts`; props là tập con của `BangDong` app, không có `loc`, `dongNhom`, `day`, `dinhCotCuoi`. Hàm chuyển ở `packages/ui-kit/src/index.tsx`; `apps/web/src/lib/uiKitHost.ts` cấp bản thật. Khung chưa cấp thì vẽ bảng lớp `grid` tối giản cùng chữ ký. Test: `apps/web/src/lib/uiKitHost.test.tsx` (có khung / không khung, chỉ số dòng, dòng cộng, cột ẩn).
- **Màn đã đổi (7 bảng, 5 tệp):** đề nghị điều chuyển KHO04 (dòng hàng); xuất kho điều chỉnh (dòng hàng, cột giá chỉ hiện khi phiếu có giá); POS điều chuyển cho đơn tạm (bảng nguồn); POS hoá đơn chờ phát hành (dòng sửa); cấu hình thư viện (mức luật, gắn chứng từ, giá trị ghi đè). Bảng Lịch sử cấu hình chỉ để xem nên dùng `DataGrid` (lọc, Xuất Excel, giờ Việt Nam). Không đổi nghiệp vụ, không đổi dữ liệu gửi đi; `data-field` của ô lỗi chuyển vào khối trong ô, nên cuộn / tô ô lỗi vẫn đúng.
- **Đa ngôn ngữ:** chữ riêng của module ở `modules/<key>/web/messages.ts`, khoá `tbl.*`, vùng = khoá module. Chữ chung lấy ở vùng `ketoan` (`item.*`, `stock.*`, `amount.*`, `action.*`). Nợ SC-UI-5 mới: 0; đã trả 22 mục ở các bảng này.
- **Kết quả đo (LOCAL_ONLY, CI đang khoá):** SC-UI-4 95,1 → 96,1 (27 → 22 mục nợ). SC-UI-1 giữ 288. Baseline chỉ bớt.
- **Còn lại:** `modules/nhan-su/**`, `modules/thiet-lap/**` và `ChuongTrinhModal` (loyalty) đang có người giữ chỗ: người giữ chỗ đổi sang `BangDong` của ui-kit khi chạm tới.

## 7. Trả nợ — lượt D (`VoucherForm`, `DvtGiaBan`, `BangDong` có dòng phụ)
<!-- [2026-12-20 10:59 AM Võ Hoàng] PHASE-047 — SC-UI-4 lượt D: BangDong thêm dongPhu + data-dong, đổi bảng dòng VoucherForm và hai bảng DvtGiaBan (đóng góp) -->

- **`BangDong` thêm `dongPhu`** (cộng thêm, không đổi hành vi cũ): hàm `(dong, i) => ReactNode | null` vẽ một dòng phụ `tr.dong-phu` ngay dưới dòng dữ liệu, một ô trải hết bề ngang (`colSpan` = số cột đang hiện), cho phép xuống dòng và cao tự do. Trả `null` / `undefined` = không có dòng phụ. Mỗi dòng dữ liệu mang `data-dong={i}` (chỉ số trong `rows`), để dán Excel / cuộn tới dòng không phải đếm `tr`. Test: `khung.test.tsx` (dòng phụ, `colSpan`, `data-dong`).
- **`VoucherForm`** (phiếu điều chỉnh, phiếu thu / chi, bút toán mẫu, chứng từ công nợ): bảng dòng `voucher-lines` sang `BangDong`. Dòng phụ chiều phân tích / thuế GTGT, hoá đơn / đối tượng Có giữ nguyên ô nhập, chỉ chuyển vào `dongPhu`. Nút "Thêm dòng", gợi ý dán Excel, tổng tiền nằm ở dòng Cộng (`cong`). Dán Excel vẫn bắt ở khối bọc bảng; không đổi dữ liệu gửi đi.
- **`DvtGiaBan`:** bảng ĐVT & quy đổi và bảng giá bán sang `BangDong`, lớp `dvt-bang`. Màu dòng ĐVT nhỏ nhất / dòng lỗi quy đổi / bảng giá công ty dùng `rowClass` + ba quy tắc ở `dvt-gia-ban.css` (bỏ 21 dòng CSS bảng cũ không còn dùng). Ô nhiều tầng (tên bảng giá + nhãn + dòng giải thích) để `white-space: normal` trong ô.
- **Đa ngôn ngữ:** tiêu đề cột mới qua `t()` vùng `bang` (`voucher.amount_pre_tax`, `dvt.*`). Nợ SC-UI-5 mới: 0; đã trả 4 mục.
- **Kết quả đo (LOCAL_ONLY, CI đang khoá):** SC-UI-4 96,1 → 96,5 (22 → 20 mục nợ). SC-UI-1 giữ 288. Baseline chỉ bớt.
- **Còn lại (20 mục):** đều nằm trong tệp đang có người giữ chỗ (`CashVoucherForm`, `ManualVoucherForm`, `PhieuMuaForm`, `ChiPhiMuaHang`, `BienBanKiemKe`, `NhapExcel`, `GiaNccTheoMa`, `BangGiaMua`, `DangKyMaxPage`, `PaymentRequestsPage`, `AssetPages`, `PhuLucHopDong`, `modules/nhan-su/**`, `modules/thiet-lap/**`, `ChuongTrinhModal`). Người giữ chỗ đổi sang `BangDong` (có `dongPhu` cho dòng phụ) khi chạm tới.

## 8. Trả nợ — lượt E (Thiết lập nhanh, khối tổng chứng từ mua)
<!-- [2026-12-21 08:57 AM Võ Hoàng] PHASE-047 — SC-UI-4 lượt E: hai bảng TI15 sang BangDong của ui-kit; khối tổng DuoiBang sang <dl> (đóng góp) -->

- **Thiết lập nhanh (TI15, `modules/thiet-lap`):** bảng "Nạp gì" và bảng "Đang nạp" sang `BangDong` của `@ketoan/ui-kit` (§3i). Dòng "Danh mục chuẩn" (luôn có, không chọn được) đặt ở `dongThem`. Bảng tiến độ có thêm dòng tiêu đề cột (Bước · Trạng thái · Lỗi); câu lỗi dài có `title` để đọc đủ. Tiêu đề cột qua `t()`, khoá `thiet-lap:tbl.*`. Đơn vị đã có dữ liệu thì màn không vào bước 2–3, nên đã thử bằng phản hồi API giả **chỉ trong trình duyệt** (không ghi dữ liệu), so ảnh với bản cũ.
- **Khối tổng dưới bảng hàng của chứng từ mua (`DuoiBang`):** đây là các cặp nhãn – số (tiền hàng, chiết khấu, thuế, thanh toán…), không phải bảng dữ liệu, nên dùng danh sách mô tả `<dl>` (`dt` / `dd`) thay `<table>`, không dùng `BangDong`. Cỡ chữ, khoảng cách, dòng đậm giữ như cũ; ảnh trước / sau trùng khớp. Quy tắc `.uxc .db-tong th/td` ở `chuan.css` không còn phần tử nào dùng, dọn khi chạm tệp đó (đang thuộc dòng giữ chỗ s047-45).
- **Không ghi `vf-ngoai-le`** cho chỗ nào trong lượt này.
- **Kết quả đo (LOCAL_ONLY, CI đang khoá):** SC-UI-4 96,5 → 96,9 (20 → 18 mục nợ). SC-UI-1 giữ 288. SC-UI-5: 0 mục nợ mới, trả 5. Baseline chỉ bớt.
- **Còn lại (18 mục):** `DongDichVu` (lưới dòng `mh-lines` cùng kiểu lưới phiếu nhập — chờ `LineGrid` của lõi); các tệp khác đều đang có người giữ chỗ. Hai dòng NT-DM-021 và NT-MH-032 (kiennt) đã có commit trả chỗ trên nhánh `docs/tra-cho-nt-*` nhưng chưa vào `main`: vào rồi thì `NhapExcel`, `GiaNccTheoMa`, `BangGiaMua` trống chỗ.

## 9. Trả nợ — lượt F (xem trước nhập Excel của mua hàng)
<!-- [2026-12-21 09:20 AM Võ Hoàng] PHASE-047 — SC-UI-4 lượt F: bảng xem trước NhapExcel (mua hàng) sang BangDong; màu dòng lỗi / mã chưa có cho BangDong ở mua-hang.css (đóng góp) -->

- **Nhập đơn đặt / phiếu nhập từ Excel** (`phan-he/mua-hang/chung-tu/NhapExcel.tsx`, mở từ MH11): bảng xem trước các dòng đọc từ tệp sang `BangDong`. Tệp này trống chỗ sau khi NT-DM-021 trả chỗ (#2244).
- **Tiêu đề cột dùng lại khoá có sẵn** của vùng `ketoan` (`field.line`, `partner.supplier_code`, `item.*`, `amount.*`, `invoice.number_short`, `stock.*`, `org.branch`, `action.check`), không thêm khoá mới. "CK %" thành "Chiết khấu %"; "Tên (theo danh mục)" thành "Tên hàng".
- **Màu dòng:** dòng lỗi (đỏ nhạt) và dòng mã chưa có trong danh mục (vàng nhạt) giữ lớp `mh-row-bad` / `mh-row-warn`, thêm quy tắc cho `BangDong` ở `mua-hang.css`. Bản trước, nền dòng của khung đè mất hai màu này; nay hiện đúng.
- **Thử:** thả một tệp CSV giả (3 dòng: dòng đúng, mã chưa có, số lượng sai) vào hộp nhập, chỉ xem trước, không bấm Tạo. So ảnh với bản cũ.
- **Nút Tạo … nháp bị khoá nói lý do** (đang xử lý, thiếu NCC, thiếu chi nhánh, không có dòng hợp lệ) qua khoá có sẵn của vùng `bang`.
- **Kết quả đo (LOCAL_ONLY, CI đang khoá):** SC-UI-4 96,9 → 97,1 (18 → 17 mục nợ). SC-UI-1 288 → 287. SC-UI-5: 0 mục nợ mới. Baseline chỉ bớt.
- **Lưu ý khi lấy giao baseline:** `output/latest/selfcheck.json` nay ghi `"fp": "…"` (có dấu cách sau dấu hai chấm); biểu thức đọc mã phải chấp nhận khoảng trắng, và dừng lại nếu đọc được quá ít mã, kẻo xoá nhầm cả mục nợ của người khác.

## 10. SC-UI-1 đợt G — ô / nút bị khoá nói lý do
<!-- [2026-12-21 09:38 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt G: Picker nhận title; 74 ô / nút bị khoá ở 11 màn có lý do qua t(); bộ câu khoa.* trong vùng bang (đóng góp) -->

Ghi ở tài liệu này vì cùng chương trình trả nợ view (SC-UI-1 là kiểm bạn đồng hành của SC-UI-4: bảng chung, ô khoá nói lý do).

- **Picker nhận `title`:** `BaseProps` của `components/pickers.tsx` thêm `title?`; `AccountPicker`, `PartnerPicker`, `ListPicker`, `ProductPicker` đều `{...p}` xuống `CodePicker` nên nhận luôn; `BranchPicker` (`components/filters.tsx`) thêm prop và chuyển xuống. Không truyền `title` thì như cũ (mã — tên đang chọn). Mở đường trả các nợ "ô chọn bị khoá" ở màn khác.
- **Bộ câu lý do dùng chung** `bang:khoa.*` (vi + en): chỉ xem / không có quyền, ô chỉ hiển thị, mã đã lưu không đổi, chưa có số liệu, chưa có dòng, chưa có thay đổi, lý do tối thiểu {n} ký tự, giải trình cảnh báo trước khi khoá kỳ, chọn kỳ / chi nhánh, tờ khai đã chốt, chỉ tiêu tự tính, công thức giá vốn, khởi đầu mua hàng (chọn tệp, phân tích, không có dòng mới, chọn kho)… Đang xử lý dùng `bang:busy` có sẵn. Màn khác cần lý do giống vậy thì dùng lại, không viết câu mới.
- **11 màn:** phiếu kế toán chung (VoucherForm), bổ sung thông tin thuế, tờ khai GTGT, thuyết minh / phân loại dài hạn / tờ khai bổ sung, công thức giá vốn và báo cáo kho, kỳ kế toán, kết chuyển cuối kỳ, kế hoạch / định mức, đối tượng / nhóm đối tượng, lịch thanh toán hợp đồng, khởi đầu mua hàng. Lý do viết theo đúng điều kiện khoá (nhiều điều kiện thì nói điều kiện đang chặn); không đổi điều kiện khoá, không đổi nghiệp vụ.
- **Cách làm:** `t` lấy bằng `useT()` ở đầu component bao quanh (đã kiểm từng hàm là component dùng dạng `<Tên />`, không gọi như hàm thường). Thử hiển thị 14 màn trên bản chạy thật: không màn nào vỡ, lý do hiện khi rê chuột.
- **Kết quả đo (LOCAL_ONLY, CI đang khoá):** SC-UI-1 91,3 → 92,6 (287 → 213 mục nợ). SC-UI-5: 0 mục nợ mới. Baseline chỉ bớt, và chỉ ở tệp trong phạm vi giữ chỗ (bộ lọc dừng nếu bớt ngoài phạm vi).

## 11. SC-UI-1 đợt H — lý do khoá ở các tệp còn lại
<!-- [2026-12-21 10:07 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt H: 93 ô / nút bị khoá ở 57 tệp có lý do qua t(); ChonKho nhận title; thêm 35 câu khoa.* (đóng góp) -->

Tiếp đợt G, trả hết nợ SC-UI-1 ở các tệp không có dòng giữ chỗ khác.

- **57 tệp:** báo cáo kế toán, công nợ, quỹ, kho, bán hàng (nút In / Xuất khoá khi chưa có số liệu); danh mục kho, ngân hàng, đơn vị tính, nhóm hàng, đơn vị cha – con, phương thức thanh toán; khoá API, đổi mật khẩu, người dùng; cài đặt mua hàng, chính sách, thưởng, hạn mức, tồn max, công thức, biến thể, đối chiếu hoá đơn, nạp dữ liệu; thuế (người nộp thuế, hoá đơn cơ quan thuế, quyết toán TNDN, hoá đơn rủi ro); sửa đầu bút toán; bộ chọn kho / nhiều kho / nhiều chi nhánh.
- **ChonKho nhận `title`** và chuyển xuống `ListPicker`; màn cha truyền lý do khi khoá ô (phiếu chuyển kho: `khoa.view_only`). Ô chưa chọn chi nhánh nói "Chọn chi nhánh trước".
- **35 câu `bang:khoa.*` mới** (vi + en): cây mở sẵn khi tìm, không có đơn vị con, chưa chọn mục nào, không có dòng / ngày hợp lệ, đổi mật khẩu (mật khẩu hiện tại, ít nhất 8 ký tự, nhập lại chưa khớp), nhập mã và tên, mẫu và tháng bắt đầu, tài khoản theo ngân hàng, tên đơn vị đã dùng, nhóm cha tạo vòng, trang đầu / trang cuối, tích "Tất cả" / So sánh / ô bật điều kiện, chưa có thay đổi để lưu, ngày nghỉ đã có, chọn nhà cung cấp, số tiền ngoài khoảng phân bổ, nhà cung cấp theo phiếu, đã thêm hết mã, phiếu thưởng kỳ này đã có, chưa có hoá đơn nhập từ cổng, MST ít nhất 10 số, đang tải. Có sẵn câu riêng của màn thì dùng lại (`bad` của đơn vị tính, `why` của ô cộng dồn chính sách).
- **Không làm:** `AnhMatHang.tsx` chỉ chuyển tiếp `disabled` của màn cha, không có lý do riêng; để lại cho màn cha khi màn đó được trả nợ.
- **Thử:** typecheck, build, kiem-chuan ĐẠT; vitest web chỉ đỏ hai ca có sẵn trên dev (`o-ngay-goc`, `VungChuan` quá giờ 5 s, đỏ y hệt trên dev sạch). Chụp 27 màn trên bản chạy thật: không màn vỡ, lý do mới hiện đúng.
- **Kết quả đo (LOCAL_ONLY, CI đang khoá):** SC-UI-1 92,6 → 98,4 (213 → 119 mục nợ; còn lại nằm trong các dòng giữ chỗ khác). SC-UI-5: 0 mục nợ mới. Baseline chỉ bớt, chỉ ở tệp trong phạm vi giữ chỗ.

## 12. SC-UI-4 / SC-UI-1 đợt I — bảng giá mua và giá NCC theo mã
<!-- [2026-12-21 11:09 AM Võ Hoàng] PHASE-047 — đợt I: BangGiaMua (bảng giá + xem trước nhập) và GiaNccTheoMa (đợt giá + lịch sử) sang BangDong; 9 ô / nút khoá có lý do; nhận tệp từ NT-MH-032 đã trả (đóng góp) -->

Hai tệp vừa được trả từ dòng NT-MH-032 (kiennt bận, người dùng nhận làm thay; mã của phiếu đã vào main qua #814).

- **`BangGiaMua.tsx`** (giá mua trong hợp đồng và ngoài hợp đồng): bảng giá sửa trực tiếp và bảng xem trước khi dán / nhập Excel đổi sang `BangDong`.
  - Cột ẩn / hiện theo chế độ (theo NCC, theo mã, theo hợp đồng) dùng `an`; dòng "Hiện thêm" dùng `dongThem`; chữ khi trống dùng `trong`.
  - Giữ nguyên lớp `fieldset` bên ngoài (nhấp đúp để sửa, kiểu chỉ xem) và khung cuộn cao 480 px.
  - Dòng mờ (mã đã mua chưa khai giá, ngừng áp, giá đơn vị khác) dùng lớp chuẩn `off`. Dòng đang sửa giữ màu `mh-row-pick`, nhờ quy tắc thêm ở `mua-hang.css`.
- **`GiaNccTheoMa.tsx`** (thẻ Mua hàng của mặt hàng): bảng đợt giá và bảng lịch sử của từng NCC đổi sang `BangDong`; bấm dòng để sửa qua `onRowClick`. Bỏ các quy tắc bề rộng cột, rê chuột, bấm dòng tự viết cho `table.mh-mini` / `ncc-log`. Ngày hiệu lực không còn bị cắt "…", nhãn "đang áp" hiện đủ.
- **Lý do khoá:**
  - ô của dòng "đã mua, chưa thiết lập giá" (`khoa.from_history`);
  - nút Lưu thay đổi (`busy` / `khoa.no_changes_save`);
  - nút thêm mã ở hộp dán / nhập Excel (`khoa.no_valid_rows`).
- **Tiêu đề cột qua `t()`:** nhóm `bang:gia_mua.*` (vi + en), giữ đúng chữ cũ.
- **Thử trên bản chạy thật** (giả phản hồi `supplier-products` trong trình duyệt): thẻ Mua hàng của mặt hàng và Chính sách → Giá mua ngoài hợp đồng (chế độ xem và Sửa bảng); không màn nào vỡ. Màn chi tiết hợp đồng ở giao diện dev đứng "Đang tải…" khi chạy trên API của bản cài cũ; bản dev sạch cũng vậy, không do đợt này.
- **Kết quả đo (LOCAL_ONLY):**
  - SC-UI-1: 110 mục nợ (bớt 9).
  - SC-UI-4: 97,5 → 97,9 (15 → 13 tệp).
  - i18n: nợ tính 24876 → 24828, 0 mục mới.
  - Baseline chỉ bớt 11 mục trong hai tệp giữ chỗ. Hai mục SC-UI-4 của `modules/nhan-su` đã hết nợ nhưng nằm ngoài phạm vi, để chủ dòng đó bớt.
