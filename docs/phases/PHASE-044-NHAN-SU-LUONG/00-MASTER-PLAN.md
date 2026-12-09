# PHASE-044 · 00 — Kế hoạch: module `nhan-su` và chứng từ `payroll`
<!-- [2026-12-05 08:34 AM Johnny Chu - Chu Hoàng Anh] PHASE-044 — chỉ đạo: một module `nhan-su` (Q030-1), thêm chứng từ `payroll` vào Kernel (K-030-3); khanhtd soạn (R-SIG-7) -->
<!-- [2026-12-05 08:34 AM khanhtd] PHASE-044 — W0: quyết định D044-1..8, khuôn payroll (K-030-3), định khoản qua khoá tài khoản của gói nền, phương án manual_journal bị loại, bước thắng nhỏ B0–B6, câu hỏi Q044-1..4 (đóng góp) -->

## 1. Sự thật trên `main` hôm nay

- Không có `modules/nhan-su/`, không có màn hay bảng lương nào.
- Cửa nạp có 10 loại chứng từ (`sale` … `manual_journal`, [bizcity_ledger_intake@1 §4](../../contracts/BIZCITY-LEDGER-INTAKE-v1.md)). Danh sách loại là **đóng**, nên module không tự thêm được ([PHASE-030 · 15 #17](../PHASE-030-THU-VIEN-NGHIEP-VU-ERP-VN/15-KINH-NGHIEM-COT-LOI.md)).
- Nhân viên trong Core là **Danh mục nhân viên DM04** (`dimensions` kind `employee`, đọc qua `bizcity_read.dimensions`); tài khoản bật `track_employee` (vd 141) theo dõi chi tiết theo mã ở đây. Bảng `partners` không có loại `employee`. <!-- [2026-12-07 08:45 AM khanhtd] PHASE-044 — sửa sự thật: nhân viên là DM04, không phải partners kind employee (đóng góp) -->
- Gói nền có lý do chi `CNV01` (tài khoản đối ứng 33411, "Lương, thưởng, ăn ca") và `CNV02` (trả BHXH / BHYT / BHTN), xem `db/seeds/ly-do.jsonl`.
- Thư viện `vn.tham-so-phap-ly` có tham số lương – bảo hiểm theo ngày hiệu lực, kèm căn cứ pháp lý.

## 2. Quyết định

| Mã | Quyết định | Vì sao |
|---|---|---|
| D044-1 | **Một module `modules/nhan-su/`** (Q030-1, chủ dự án chốt 2026-12-05, khanhtd chuyển lời). Module gồm hồ sơ nhân viên, hợp đồng lao động, thành phần lương, chấm công và bảng lương. Domain thuần đặt ở `modules/nhan-su/domain/src/` (`luong.ts`, `bao-hiem.ts`, `tncn.ts`). | Phần tính lương là gốc mà các phần khác phụ thuộc. Tách ba module thì module này phải import module kia, trái luật phân hệ không import nhau. |
| D044-2 | **Nhân viên dùng Danh mục nhân viên DM04 của Core** (`dimensions` kind `employee`). Mã nhân viên của hồ sơ = mã DM04, là chiều nhân viên trên sổ. Module không tự ghi danh mục Core: màn thêm mã vào DM04 qua `PUT /api/v1/dimensions/employee/:code` bằng phiên người dùng (quyền `catalog:write`). Module chỉ thêm bảng hồ sơ riêng (CCCD, người phụ thuộc, hợp đồng) trong schema `mod_nhan_su`, khoá theo mã DM04. <!-- [2026-12-07 08:45 AM khanhtd] PHASE-044 — D044-2 sửa: bản trước ghi partners kind employee / core.partner.*, nhưng Core không có loại đó; nhân viên là DM04 (B1, đóng góp) --> | ADR-0017: không tạo bảng đối tượng thứ hai. |
| D044-3 | **Thêm `docType` `payroll` vào Kernel** (K-030-3), khuôn ở §4. Một sự việc = một chi nhánh × một tháng. Sửa bảng lương thì tăng `version`, sổ tự đảo rồi ghi lại. | Sổ cần một sự việc kiểm được: tổng phải trả, bảo hiểm, TNCN, thực lĩnh phải khớp nhau tới xu. |
| D044-4 | **Module không gửi số tài khoản.** Kernel tra tài khoản qua `AccountResolver` theo khoá của gói định khoản (`payroll.*`, §5). Gói nền TT99 khai giá trị mặc định, kế toán trưởng xác nhận (S030-12) và đổi được ở Lý do – tài khoản. | Câu không thương lượng số 4. |
| D044-5 | **Kernel không tính lương.** Lương, bảo hiểm, TNCN đều do `luong.ts` tính. Kernel chỉ kiểm phép cộng (§4.3) rồi định khoản. | Small Core (CANON §0.8). Luật lương đổi theo năm và không nằm trong sổ. |
| D044-6 | **Chi lương, nộp BH, nộp TNCN dùng chứng từ có sẵn** (phiếu chi / uỷ nhiệm chi, lý do `CNV01`, `CNV02`, nộp thuế). Không thêm loại mới cho các bước này. | Không mở rộng Kernel khi chưa cần. |
| D044-7 | **Mặc định chờ duyệt.** `payroll` vào danh sách loại cần duyệt giống mọi loại khác. Kế toán trưởng duyệt bảng lương ở module trước khi gửi, và Kernel vẫn giữ chế độ duyệt của đơn vị. | Phân tách nhiệm vụ (SoD) giữa người tính lương và người ghi sổ. |
| D044-8 | **Dữ liệu cá nhân không vào sổ và không vào log.** Sự việc `payroll` chỉ mang mã nhân viên và số tiền, không mang CCCD, MST cá nhân hay số tài khoản ngân hàng. | R-LOG-4, R-SEC-10. |

## 3. Phương án đã loại: dùng `manual_journal`

`manual_journal` đã có. Mỗi dòng của nó là một lý do loại `journal` với cặp Nợ / Có cố định. Muốn ghi lương bằng loại này thì phải:

- khai một lý do cho mỗi tổ hợp nhóm chi phí (4) × khoản (lương, BHXH / BHYT / BHTN / KPCĐ phần doanh nghiệp), tức ≥ 20 lý do, cộng thêm lý do cho phần trừ vào lương;
- chấp nhận Kernel **không kiểm** được `thực lĩnh = tổng thu nhập − khoản trừ` cho từng người;
- chấp nhận không có cách nào chặn hai bảng lương cùng chi nhánh, cùng kỳ (hai `docKey` khác nhau).

Vì vậy phương án này bị loại. `manual_journal` vẫn dùng cho các khoản ngoài bảng lương (thưởng Tết trích trước, điều chỉnh) khi kế toán muốn.

## 4. Khuôn `payroll` (đề xuất cho `bizcity_ledger_intake@1`, bản kế tiếp)

### 4.1 Trường riêng

| Trường | Kiểu | Bắt buộc | Nghĩa |
|---|---|---|---|
| `period` | `YYYY-MM` | ✓ | Kỳ lương; phải cùng tháng với `docDate` |
| `lines[]` | ≥ 1 | ✓ | Một dòng cho một nhân viên trong kỳ |
| `lines[].lineKey` | chuỗi ≤ 64 | ✓ | Khoá dòng, duy nhất trong phiếu |
| `lines[].employeeCode` | chuỗi ≤ 64 | ✓ | Mã nhân viên **đã có** ở DM04 (`dimensions` kind `employee`). Cửa nạp không tự tạo mã; mã lạ thì báo lỗi <!-- [2026-12-07 08:45 AM khanhtd] PHASE-044 — DM04 thay partners (đóng góp) --> |
| `lines[].costGroup` | `production` · `production_overhead` · `selling` · `admin` | ✓ | Nhóm chi phí, quyết định tài khoản chi phí (§5) |
| `lines[].orgUnitCode` | chuỗi ≤ 32 | | Phòng ban; ghi vào chiều `org_unit` của dòng chi phí |
| `lines[].gross` | tiền ≥ 0 | ✓ | Tổng thu nhập phải trả (lương, phụ cấp, làm thêm, thưởng trong bảng) |
| `lines[].employeeContrib` | `{ bhxh, bhyt, bhtn }` tiền ≥ 0 | ✓ | Phần bảo hiểm người lao động đóng, trừ vào lương |
| `lines[].employerContrib` | `{ bhxh, bhyt, bhtn, kpcd }` tiền ≥ 0 | ✓ | Phần doanh nghiệp đóng, tính vào chi phí |
| `lines[].pit` | tiền ≥ 0 | ✓ | Thuế TNCN khấu trừ |
| `lines[].advance` | tiền ≥ 0 | | Tạm ứng trừ vào lương |
| `lines[].otherDeductions[]` | `{ reasonCode, amount > 0 }` ≤ 20 | | Khoản trừ khác. Lý do loại `journal`, phía Nợ phải là tài khoản phải trả người lao động |
| `lines[].net` | tiền ≥ 0 | ✓ | Thực lĩnh |
| `totals` | `{ gross, employerContrib, net, total }` | ✓ | `total = gross + employerContrib` (tổng chi phí nhân công) |

Phiếu `payroll` **không** có `invoice`, `payments`, `partner` đầu phiếu, và không có trường lạ (khuôn đóng như `manual_journal`).

### 4.2 Ví dụ

```json
{
  "docType": "payroll",
  "docKey": "nhan-su:CN01:payroll:2026-11",
  "version": 1,
  "branchCode": "CN01",
  "docNo": "BL-2026-11",
  "docDate": "2026-11-30",
  "period": "2026-11",
  "sourceSystem": "nhan-su",
  "lines": [
    {
      "lineKey": "NV001", "employeeCode": "NV001", "costGroup": "admin", "orgUnitCode": "KT",
      "gross": 20000000,
      "employeeContrib": { "bhxh": 1600000, "bhyt": 300000, "bhtn": 200000 },
      "employerContrib": { "bhxh": 3500000, "bhyt": 600000, "bhtn": 200000, "kpcd": 400000 },
      "pit": 465000, "advance": 2000000,
      "net": 15435000
    }
  ],
  "totals": { "gross": 20000000, "employerContrib": 4700000, "net": 15435000, "total": 24700000 }
}
```

Số trong ví dụ chỉ để minh hoạ khuôn, không phải ca kiểm công thức (ca kiểm ở PHASE-030 · 55 §9).

### 4.3 Kiểm ở cửa (mã lỗi lấy ở B3, theo R-ERR-1)

1. Từng dòng: `net = gross − Σ employeeContrib − pit − advance − Σ otherDeductions.amount`, tính tới xu bằng `toCents`.
2. Tổng: `totals.gross = Σ gross`, `totals.employerContrib = Σ Σ employerContrib`, `totals.net = Σ net`, `totals.total = totals.gross + totals.employerContrib`.
3. `period` cùng tháng với `docDate`; kỳ đã khoá thì bị chặn như mọi chứng từ.
4. `employeeCode` phải có ở DM04 (`dimensions` kind `employee`, đang dùng), và không trùng giữa hai dòng của cùng phiếu. <!-- [2026-12-07 08:45 AM khanhtd] PHASE-044 — DM04 thay partners (đóng góp) -->
5. Một chi nhánh × một kỳ chỉ có **một** `docKey` `payroll` còn hiệu lực. Gửi `docKey` thứ hai thì trả `CONFLICT` (Q044-2).

## 5. Định khoản (Kernel, `payroll.rule.ts`)

Tài khoản lấy qua `AccountResolver` theo khoá của gói định khoản. Cột "Mặc định TT99" là giá trị gói nền `vn-tt99-nen` sẽ seed, **chờ kế toán trưởng xác nhận** (S030-12); tài khoản chi tiết (vd 33411) do đơn vị đổi.

| Khoản | Nợ | Có | Khoá tài khoản | Mặc định TT99 | Đối tượng |
|---|---|---|---|---|---|
| Lương phải trả | chi phí theo `costGroup` | phải trả NLĐ | `payroll.expense.<costGroup>` / `payroll.payable` | 622 · 627 · 641 · 642 / 334 | nhân viên ở phía 334 |
| BH người lao động đóng | phải trả NLĐ | phải trả BH theo quỹ | `payroll.payable` / `payroll.ins.<quỹ>` | 334 / 3383 · 3384 · 3386 | nhân viên ở phía 334 |
| BH + KPCĐ doanh nghiệp đóng | chi phí theo `costGroup` | phải trả BH, KPCĐ | `payroll.expense.<costGroup>` / `payroll.ins.<quỹ>`, `payroll.kpcd` | 622 · 627 · 641 · 642 / 3383 · 3384 · 3386, 3382 | — |
| Thuế TNCN khấu trừ | phải trả NLĐ | thuế TNCN phải nộp | `payroll.payable` / `payroll.pit` | 334 / 3335 | nhân viên ở phía 334 |
| Tạm ứng trừ lương | phải trả NLĐ | tạm ứng | `payroll.payable` / `payroll.advance` | 334 / 141 | nhân viên ở cả hai phía |
| Khoản trừ khác | phải trả NLĐ | tài khoản Có của lý do | `payroll.payable` / lý do | 334 / theo lý do | nhân viên ở phía 334 |

- Cả phiếu là một bút toán ở chi nhánh của chứng từ. Dòng chi phí mang chiều `org_unit` khi có `orgUnitCode`.
- Khoá tài khoản thiếu giá trị thì báo lỗi định khoản và chứng từ nằm ở `error`. Kernel không đoán tài khoản.
- "Nhân viên ở phía 334" là chiều `employee` (DM04) trên dòng sổ. Seed hiện tại chỉ bật `track_employee` cho 141; 334 / 3341 / 33411 chưa theo dõi nhân viên, nên B3 phải chốt Q044-5 trước. <!-- [2026-12-07 08:45 AM khanhtd] PHASE-044 — ghi chỗ hở: 334 chưa track_employee (đóng góp) -->
- Số dư 334 theo từng nhân viên sau khi ghi đúng bằng Σ `net`. Phiếu chi lương lý do `CNV01` (đối tượng là nhân viên) sẽ tất toán số dư này.

## 6. Bước thắng nhỏ (R-FLOW-9)

| Bước | Sau bước này ai dùng được gì | Việc | Mức K | Câu hỏi / mặc định tạm |
|---|---|---|---|---|
| B0 | Chủ dự án và Nhóm Lõi đọc được thiết kế, duyệt hoặc sửa | S044-1, S044-2 | K0 | — |
| B1 | Nhân sự lập hồ sơ nhân viên (mã ở DM04), người phụ thuộc, hợp đồng lao động; chặn thử việc > 60 ngày, lương < tối thiểu vùng | S044-3 | K0 | vùng lương mặc định I đến khi đơn vị khai |
| B2 | Kế toán xem bảng lương **tính thử** một tháng: BH, TNCN, thực lĩnh từng người, đúng các ca mẫu T030-LUONG / NSU. Chưa ghi sổ | S044-4 | K0 | tham số đọc từ thư viện, ghi rõ "chưa được kế toán trưởng xác nhận" trên màn |
| B3 | Kernel nhận `payroll`: chạy thử (`dryRun`) thấy bút toán, ghi sổ thật khi đơn vị bật | S044-5 | K2–K3 | chờ S030-12 mới seed tài khoản mặc định; trước đó đơn vị tự khai khoá `payroll.*` |
| B4 | Kế toán duyệt bảng lương rồi ghi sổ từ màn `nhan-su`; sửa bảng thì sổ tự đảo và ghi lại | S044-6 | K0 | — |
| B5 | Kế toán lập phiếu chi lương, nộp BH, nộp TNCN từ bảng lương; số dư 334 về 0 | S044-7 | K0 | — |
| B6 | Cửa hàng xếp ca, nhân viên chấm công / gửi đơn, HR chốt công; bảng lương lấy công đã chốt | S044-8 | K0 | công nhập tay ở B2 tới khi xong B6 |
| B7–B11 | Phép năm, thưởng / lương tháng 13, kê khai và quyết toán TNCN, quyết toán nghỉ việc, lương năng suất từ POS | S044-9..13 | K0 (B8 cần khoản trích trước trong khuôn `payroll`) | xem [10](10-NGHIEP-VU-CHI-TIET.md) <!-- [2026-12-09 10:07 AM khanhtd] PHASE-044 — B6–B11 từ bản mô tả nghiệp vụ (đóng góp) --> |

Mỗi bước là một nhánh ngắn, một PR. B1–B2 không chạm Kernel nên làm song song được với việc duyệt B3.

## 7. Câu hỏi mở

| Mã | Câu hỏi | Đề xuất | Ai trả lời |
|---|---|---|---|
| Q044-1 | Có tách `payroll` thành hai sự việc (ghi nhận lương / trích bảo hiểm doanh nghiệp) không? | Không: một sự việc, một bút toán | Nhóm Lõi |
| Q044-2 | Kernel có chặn `docKey` thứ hai cho cùng chi nhánh × kỳ không, hay để module tự giữ? | Kernel chặn (§4.3 mục 5): rẻ và giữ được sổ khi module lỗi | Nhóm Lõi |
| Q044-3 | Thêm khoá phân hệ `nhan-su` vào `docs/standard/modules.json` không? | Có, ở B1 (đổi `docs/standard/*` theo phiên bản) | chủ dự án |
| Q044-4 | Tài khoản 334 hay 33411, 3382 có dùng không (đơn vị không có công đoàn) | Theo S030-12 | kế toán trưởng |
| Q044-6..8 | Miễn thuế làm thêm giờ (bản mô tả ≠ thư viện), thuế tháng có nhiều đợt chi, công chuẩn | xem [10 §4](10-NGHIEP-VU-CHI-TIET.md) <!-- [2026-12-09 10:07 AM khanhtd] PHASE-044 — câu hỏi mới (đóng góp) --> | kế toán trưởng · kế toán thuế |
| Q044-5 | Bật `track_employee` cho 334 (và tài khoản con) ở gói nền để số dư 334 theo từng nhân viên? Hiện seed chỉ bật cho 141. <!-- [2026-12-07 08:45 AM khanhtd] PHASE-044 — câu hỏi mới từ B1 (đóng góp) --> | Có, ở B3 cùng seed khoá `payroll.*` | Nhóm Lõi + kế toán trưởng |
