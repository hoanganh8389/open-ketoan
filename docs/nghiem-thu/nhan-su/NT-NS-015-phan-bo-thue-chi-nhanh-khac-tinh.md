# NT-NS-015 · Phân bổ thuế TNCN cho chi nhánh khác tỉnh (05/KK-TNCN chỉ tiêu [14], phụ lục 05-1/PBT-KK-TNCN)
<!-- [2026-12-18 08:33 PM khanhtd] NGHIEM-THU — tạo phiếu từ tài liệu nghiệp vụ lương (bản 15/12/2026) mục G09 (chỉ tiêu [14], Q2 "nhiều mã đơn vị BHXH, mỗi tỉnh một mã") (đóng góp) -->

| | |
|---|---|
| Phân hệ | Nhân sự – lương (`modules/nhan-su`) |
| Màn hình | NSU11 Thuế TNCN (thẻ tờ khai 05/KK) · NSU09 Cài đặt (tỉnh trụ sở) · NSU17 Đơn vị BHXH (cơ quan thuế quản lý) |
| Bộ phận yêu cầu | Phòng kế toán (kế toán thuế) |
| Ngày tạo | 18/12/2026 |
| Trạng thái | Đã chốt 18/12/2026 (Q-G09-1, Q-G09-2; quy tắc 5, 6 giữ như đang làm) |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị

Đơn vị có chi nhánh (đơn vị phụ thuộc, địa điểm kinh doanh) ở tỉnh khác tỉnh trụ sở: tờ khai 05/KK-TNCN nộp ở trụ sở nhưng số thuế của người làm việc tại chi nhánh khác tỉnh phải xác định cho tỉnh đó, kê ở phụ lục 05-1/PBT-KK-TNCN và đánh dấu chỉ tiêu [14].

## 2. Hiện trạng

- Tờ khai 05/KK (G08) tính chỉ tiêu cho cả đơn vị, chưa có [14] và phụ lục phân bổ.
- Đơn vị BHXH (G05, NSU17) đã có **tỉnh** và danh sách chi nhánh thuộc đơn vị (mỗi tỉnh một mã — Q2).
- Danh mục chi nhánh của sổ có **mã số thuế** chi nhánh (`bizcity_read.branches.tax_code`).

## 3. Quy tắc

1. **Tỉnh của chi nhánh** = tỉnh của đơn vị BHXH mà chi nhánh đang thuộc (Q-G09-1). **Tỉnh trụ sở** khai ở NSU09. So tỉnh không phân biệt hoa thường, dấu, chữ "tỉnh / thành phố / TP.".
2. **Số thuế phân bổ** cho một chi nhánh khác tỉnh = tổng thuế TNCN **đã khấu trừ** trên các dòng bảng lương, đợt thưởng, quyết toán nghỉ việc, bảng chi cộng tác viên **của chi nhánh đó** (chi nhánh của bảng, không phải của hồ sơ) đã ghi sổ trong quý (Q-G09-2). Nhân viên luân chuyển (G19) tính về cửa hàng nhà.
3. Phụ lục 05-1/PBT: mỗi chi nhánh khác tỉnh một dòng — tên, mã số thuế chi nhánh, cơ quan thuế quản lý (khai ở đơn vị BHXH của tỉnh đó), số thuế. Phần còn lại của [42] thuộc trụ sở. Có ít nhất một dòng thì [14] = có.
4. Ghi nhận đã nộp tờ khai lưu kèm phụ lục.
5. (đề xuất) Chưa khai tỉnh trụ sở mà chi nhánh có thuế thuộc từ hai tỉnh trở lên → chặn ghi nhận nộp; khai tỉnh trụ sở rồi mà chi nhánh có thuế chưa gắn đơn vị BHXH (chưa biết tỉnh) → chặn.
6. (đề xuất) Chi nhánh khác tỉnh chưa có mã số thuế trong danh mục, hoặc tỉnh chưa khai cơ quan thuế quản lý → chỉ cảnh báo (điền tay khi nộp).

## 4. Không được sai

- Tổng các dòng phụ lục + phần trụ sở = [42].
- Chi nhánh cùng tỉnh trụ sở không có dòng phụ lục.
- Đơn vị một tỉnh: không có phụ lục, [14] = không, tờ khai như trước.

## 5. Chưa chốt

**Chốt 18/12/2026:** Q-G09-1 = tỉnh của đơn vị BHXH; Q-G09-2 = thuế thực khấu trừ theo chi nhánh của bảng.

- Quy tắc 5, 6: **chốt 18/12/2026 giữ như đang làm** — chặn khi thiếu tỉnh trụ sở / chi nhánh chưa gắn đơn vị BHXH, chỉ cảnh báo khi thiếu MST chi nhánh / cơ quan thuế quản lý. <!-- [2026-12-18 10:19 PM khanhtd] PHASE-044 — G09: chốt quy tắc 5, 6 (đóng góp) -->
- Đổi phụ lục mà [42] không đổi (chi nhánh đổi đơn vị BHXH sau khi nộp): chưa coi là khai bổ sung.
- Tệp XML phụ lục: chờ mẫu / XSD như tờ khai.
- **Bảng in đủ cột** theo [bản chụp TT 89/2026](https://amis.misa.vn/wp-content/uploads/2026/07/89_15072026_180604.pdf) trang 310–311 (đề xuất, chờ kế toán xác nhận) <!-- [2026-12-21 10:39 AM khanhtd] G09: 05-1/PBT đủ cột [06]–[14] (đóng góp) -->: dòng 1 là Trụ sở chính (gộp mọi chi nhánh cùng tỉnh); chi nhánh khác tỉnh có chi thu nhập nhưng chưa phát sinh thuế vẫn có dòng; [11] = thu nhập của người có thuế khấu trừ trong quý, xét trên cả đơn vị (Σ [10] = [20], Σ [11] = [29], Σ [14] = [42] của tờ khai); [12], [13] đếm theo từng nơi; [08a] xã / phường điền tay. Quy tắc chặn 5, 6 và cách đánh dấu [14] không đổi; bản ghi nhận nộp vẫn lưu số thuế từng chi nhánh như trước.

<!-- [2026-12-18 08:55 PM khanhtd] PHASE-044 — G09 / NT-NS-015: phân bổ thuế chi nhánh khác tỉnh (đóng góp) -->
**Đã làm:**
- Cài đặt `bizcity.nhan_su.tax_hq_province` (NSU09); cột `insurance_units.tax_authority` và `pit_declarations.allocation` (migration `0026_phan_bo_thue_tinh.sql`).
- Hàm thuần `allocate05KK`, `normProvince` (`modules/nhan-su/api/domain/to-khai.ts`); thuế theo `payroll_runs.branch_code`; tỉnh, MST, cơ quan thuế qua `branchTaxInfo` (`modules/nhan-su/api/store-tk.ts`).
- NSU11 hiện [14] và bảng phụ lục; chặn NS_TK_PBT_HQ, NS_TK_PBT_PROVINCE; cảnh báo NS_TK_PBT_TAXCODE, NS_TK_PBT_AUTHORITY; bản ghi nhận nộp lưu phụ lục.
- Test: `modules/nhan-su/test/to-khai.test.ts` (tình huống 1–4, 6, quy tắc 5), `apps/api/test/nhan-su-g09.test.ts` (tình huống 1, 3, 5, lưu phụ lục).

**Còn mở:** đổi phụ lục mà [42] không đổi chưa coi là khai bổ sung; XML phụ lục chờ mẫu.

## 6. Tình huống nghiệm thu (dữ liệu giả)

| # | Tình huống | Kết quả đúng |
|---|---|---|
| 1 | Trụ sở Hà Nội; CN01 thuộc đơn vị BHXH Hà Nội, thuế quý 300.000; CN02 thuộc đơn vị BHXH Bắc Ninh, thuế quý 200.000 | [42] = 500.000; phụ lục một dòng CN02 Bắc Ninh 200.000; trụ sở 300.000; [14] = có |
| 2 | Như 1, chỉ CN01 | Không có phụ lục, [14] = không |
| 3 | Như 1, chưa khai tỉnh trụ sở | Chặn ghi nhận nộp (khai tỉnh trụ sở ở NSU09) |
| 4 | Khai tỉnh trụ sở "TP. Hà Nội", đơn vị ghi "Hà Nội" | Coi là cùng tỉnh |
| 5 | NV hồ sơ CN01 nhưng có dòng trong bảng lương CN02 | Thuế dòng đó tính cho CN02 |
| 6 | CN02 chưa có mã số thuế ở danh mục chi nhánh | Cảnh báo, vẫn nộp được |

## Kế toán trả lời 21/12/2026 <!-- [2026-12-21 08:28 PM khanhtd] PHASE-044 — kế toán trả lời bản câu hỏi ngày 21/12 (đóng góp) -->

Mục này thay các điểm "chờ xác nhận" ở trên khi trùng nội dung.

- **A12:** phụ lục phân bổ đổi mà [42] giữ nguyên vẫn phải khai bổ sung. Đã làm: màn nêu chi nhánh đổi, không đóng được phần đã mở khi phụ lục còn khác.
- **B23:** cách ghi dòng 1 và chi nhánh chưa phát sinh thuế — đồng ý.
