# PHASE-047 · 90 — Nhìn lại sau mỗi phase
<!-- [2026-12-14 11:21 AM Johnny Chu - Chu Hoàng Anh] PHASE-047 — chỉ đạo: mở phase View Framework, P0 kiểm toán + bảng điểm + VFER; Võ Hoàng soạn (R-SIG-7) -->
<!-- [2026-12-14 11:15 AM Võ Hoàng] PHASE-047 — P0: nhìn lại lần đầu (đóng góp) -->

## P0 — 2026-12-14

```text
PHASE REFLECTION — P0
Làm được:   danh mục thật (lõi 0.8.0 + app), 61 mục v0.9 đã gán lõi / app / thiếu, 9 nhóm bản trùng app ↔ lõi,
            5 nhóm bản trùng trong app, ma trận Mua / Bán, bảng điểm gốc, công cụ đo chạy lại được.
Sai giả định: đề bài và v0.9 giả định phải "xây" View Framework. Thực tế lõi đã có (web-shell: data-grid, form-kit,
            filter-kit, picker-kit, nav-kit, dock-kit, ListScreen…), phần lớn là hành vi của open-ketoan đã chuyển lên;
            kế hoạch đổi nguồn cung đã chốt (Q-UI-1…5) và đang chạy (S046-9, 9a xong).
Không cần:  cây gói `view-framework/` (§12.1 v0.9), họ token `--vf-*` (§5.1), cây docs/architecture… của đề bài —
            làm sẽ thành framework / tài liệu thứ hai.
Trùng:      không thêm bản trùng nào; công cụ đo mới không trùng `do-app-mong.mjs` (đo dòng theo nhóm, không đo mẫu giao diện).
Học được:   "bản chung của app" (`components/*`) không bằng "tuân thủ View Framework": 145 tệp dùng `DataGrid` nhưng là
            bản app; chỉ số phải tách hai mức (dùng chung trong app / trỏ lõi).
Đổi kiến trúc: không đổi; PHASE-047 đứng trên S046-9 (Q047-1 chờ chốt).
Rủi ro còn: (1) hai tệp mẫu Mua hàng đang bị giữ chỗ (UXMH / TACHZ); (2) lượt 9b–9e chờ open-silk #593 / #594;
            (3) dòng tổng sẽ sai nghĩa khi lưới chuyển chế độ máy chủ nếu VFER-001 chưa có; (4) web không có lượt chạy test.
Cải thiện:  đo bằng phân tích cú pháp thay vì mẫu chữ khi thành phép kiểm chặn; phân loại `<table>` hợp lệ (bảng in,
            mẫu nhà nước) bằng danh sách ngoại lệ có chủ.
Phase kế:   P1 — chốt Q047-1…3, gửi VFER-001/002/007 (ba mục ảnh hưởng nhiều nhất), S047-5 (bảng thô Bán hàng,
            không chờ lõi), giữ chỗ S047-7 (CLEAN trong app).
```

Mười hai câu hỏi tự rà (đề bài §16), trả lời ngắn:

1. Đã chuẩn hoá gì? Chưa đổi màn; đã chuẩn hoá *cách đo* và *danh mục đích*.
2. Lõi đã có gì? [10 §2](10-KIEM-TOAN-NGUON.md).
3. Bỏ được bản trùng nào? Chưa bỏ; đã đếm 14 nhóm và gán lượt.
4. Có tạo trừu tượng thứ hai? Không — chỉ một script đo chỉ báo.
5. Hợp đồng đủ đơn giản? Hợp đồng lõi (`Column`, `CoreFilter`, `ModalProps`) giữ props của app ⇒ đổi nguồn cung không sửa nơi dùng.
6. Thành phần dính chặt Mua hàng? `KhungXemNhanh`, `khung/ThanhDanhSach`, `khung/NutMenu` sinh ra từ MH01 — VFER-003/004 phải tổng quát hoá.
7. Bán hàng dùng lại không viết giao diện? Bốn màn `sales/*` có; ba màn `phieu-ban` có sau 9g; BH10 cần VFER-005/008.
8. Ảnh hưởng nghiệp vụ? Không — P0 không đổi màn.
9. Giả định sai? Xem trên.
10. Nợ còn: 4 798 `style={{}}`, 567 màu hex, 215 tệp `<table>` thô.
11. Phase kế vẫn đúng? Có, nhưng P2–P5 chính là lượt 9b–9g của PHASE-046 — PHASE-047 chỉ theo dõi và lấp VFER.
12. Nên đơn giản hoá gì? Gộp P2–P5 của đề bài thành một cột "lượt đổi nguồn cung" trong bảng điểm, bám S046-9.

## Đợt 2 + 3 — 2026-12-14
<!-- [2026-12-14 02:19 PM Võ Hoàng] PHASE-047 — nhìn lại đợt 2 (S047-7) + đợt 3 lát 1 (S047-4) (đóng góp) -->

```text
PHASE REFLECTION — đợt 2 (bộ khung chung) + đợt 3 lát 1 (Mua hàng mẫu)
Làm được:   một cửa `@/components/khung`; danh mục cần gì → dùng gì (80); Drawer @deprecated; khung kiennt vào bộ chung;
            MH01 hết bảng thô, phiếu mua 22 → 19; 8 VFER đã gửi lõi.
Không làm (có chủ ý): gộp mã Drawer↔NganTruot, Field (FormBlocks)↔Field (ui), hai NutMenu — khác hành vi / nghĩa / API,
            gộp sẽ đổi hành vi mà không thử được trên trình duyệt; ghi ở danh mục để màn mới chọn đúng.
Sai giả định: P0 gọi BangNho / BangO / TheDem là "mã chết" — thực ra là khung mới chưa có nơi dùng (đã sửa #1692);
            đợt 3 dùng chính BangNho làm bảng thay thế — khung của người đóng góp thành chuẩn, không viết bản mới.
Rủi ro còn: (1) chưa ai mở MH01 / phiếu mua / BH20 trên trình duyệt sau khi đổi bảng; (2) CI GitHub hỏng runner —
            mọi PR merge dựa trên kiểm ở máy; (3) bảng hạch toán (rowSpan) và lưới có ô nhập còn chờ VFER-005;
            (4) test web chưa có script chạy trong `npm test` (S047-6), một test có sẵn đang đỏ (`o-ngay-goc`).
Học được:   worktree dùng junction node_modules của repo chính cho typecheck SAI (gói workspace build cũ) — phải `npm ci`
            riêng; main chạy nhanh, gộp + đẩy trong một lệnh.
Phase kế:   (không làm trong lượt này theo yêu cầu) — đợi lõi phản hồi VFER, làm S047-6 khi S046-17 nhả `apps/web/package.json`,
            thử trình duyệt các màn đã đổi, chấm lại bảng điểm.
```

## i18n — 2026-12-14
<!-- [2026-12-14 08:42 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-17: nhìn lại phần i18n -->

```text
Làm được:   baseline ba vùng, tiêu chuẩn, thứ tự làm, chữ đề xuất SC-UI-5.
Sai giả định: tưởng việc chính là dịch chữ. Việc phải làm trước là 52 chỗ so bằng chữ và ô số chỉ đọc kiểu Việt —
            cả hai có thể đổi tiền nếu bật tiếng Anh sớm.
Không cần:  bộ dịch ở open-ketoan; lõi đã có đủ.
Rủi ro còn: giá trị 'Trên phiếu' đã nằm trong dữ liệu đã ghi; chưa có phép thử bút toán hai ngôn ngữ.
Phase kế:   S047-18 và S047-19, sau khi Võ Hoàng duyệt.
```
