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
