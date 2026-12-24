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
| `lines[].advancePartnerCode` | chuỗi ≤ 64 | | Đối tượng của tạm ứng (danh mục đối tượng) khi tài khoản tạm ứng bắt buộc đối tượng <!-- [2026-12-09 07:05 PM Johnny Chu - Chu Hoàng Anh] PHASE-044 — K-030-3 B3 (Q044-9): đối tượng nhận khoản phải nộp, đối tượng tạm ứng --> |
| `remitTo` | `{ insurance?, union?, tax? }` mã đối tượng | | Cơ quan BHXH, công đoàn, cơ quan thuế nhận khoản phải nộp; Kernel gắn vào dòng Có 338x / 3335 |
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
| Lương phải trả | chi phí theo `costGroup` | phải trả NLĐ | `payroll_expense_<costGroup>` / `payroll_payable` | 622 · 627 · 641 · 642 / 334 | nhân viên ở phía 334 |
| BH người lao động đóng | phải trả NLĐ | phải trả BH theo quỹ | `payroll_payable` / `payroll_ins_<quỹ>` | 334 / 3383 · 3384 · 3386 | nhân viên ở phía 334 |
| BH + KPCĐ doanh nghiệp đóng | chi phí theo `costGroup` | phải trả BH, KPCĐ | `payroll_expense_<costGroup>` / `payroll_ins_<quỹ>`, `payroll_kpcd` | 622 · 627 · 641 · 642 / 3383 · 3384 · 3386, 3382 | — |
| Thuế TNCN khấu trừ | phải trả NLĐ | thuế TNCN phải nộp | `payroll_payable` / `payroll_pit` | 334 / 3335 | nhân viên ở phía 334 |
| Tạm ứng trừ lương | phải trả NLĐ | tạm ứng | `payroll_payable` / `payroll_advance` | 334 / 141 | nhân viên ở cả hai phía |
| Khoản trừ khác | phải trả NLĐ | tài khoản Có của lý do | `payroll_payable` / lý do | 334 / theo lý do | nhân viên ở phía 334 |

<!-- [2026-12-09 05:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-044 — K-030-3 B3: khoá tài khoản đổi sang gạch dưới (payroll_payable…) theo khuôn khoá postingDefaults của bizcity_posting_template@1 (^[a-z][a-z0-9_]*$) -->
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
| B3 | Kernel nhận `payroll`: chạy thử (`dryRun`) thấy bút toán, ghi sổ thật khi đơn vị bật | S044-5 | K2–K3 | gói nền `vn-tt99-nen` 1.2.0 có sẵn khoá `payroll_*`; đơn vị cũ nhận qua migration 0250 (đổi số từ 0228 — main đã có 0228) <!-- [2026-12-14 03:58 PM khanhtd] PHASE-044 — đổi số migration (đóng góp) --> <!-- [2026-12-09 07:05 PM Johnny Chu - Chu Hoàng Anh] PHASE-044 — K-030-3 B3: seed khoá payroll_* ở B3, không chờ S030-12 --> |
| B4 | Kế toán duyệt bảng lương rồi ghi sổ từ màn `nhan-su`; sửa bảng thì sổ tự đảo và ghi lại | S044-6 | K0 | — |
| B5 | Kế toán lập phiếu chi lương, nộp BH, nộp TNCN từ bảng lương; số dư 334 về 0 | S044-7 | K0 | — |
| B6 | Cửa hàng xếp ca, nhân viên chấm công / gửi đơn, HR chốt công; bảng lương lấy công đã chốt | S044-8 | K0 | công nhập tay ở B2 tới khi xong B6 |
| B7–B11 | Phép năm, thưởng / lương tháng 13, kê khai và quyết toán TNCN, quyết toán nghỉ việc, lương năng suất từ POS | S044-9..13 | K0 (B8 cần khoản trích trước trong khuôn `payroll`) | xem §8 <!-- [2026-12-09 10:07 AM khanhtd] PHASE-044 — B6–B11 từ bản mô tả nghiệp vụ (đóng góp) --> |

Mỗi bước là một nhánh ngắn, một PR. B1–B2 không chạm Kernel nên làm song song được với việc duyệt B3.

## 7. Câu hỏi mở

| Mã | Câu hỏi | Đề xuất | Ai trả lời |
|---|---|---|---|
| Q044-1 | Có tách `payroll` thành hai sự việc (ghi nhận lương / trích bảo hiểm doanh nghiệp) không? | Không: một sự việc, một bút toán | Nhóm Lõi |
| Q044-2 | Kernel có chặn `docKey` thứ hai cho cùng chi nhánh × kỳ không, hay để module tự giữ? | Kernel chặn (§4.3 mục 5): rẻ và giữ được sổ khi module lỗi | Nhóm Lõi |
| Q044-3 | Thêm khoá phân hệ `nhan-su` vào `docs/standard/modules.json` không? | Có, ở B1 (đổi `docs/standard/*` theo phiên bản) | chủ dự án |
| Q044-4 | Tài khoản 334 hay 33411, 3382 có dùng không (đơn vị không có công đoàn) | Theo S030-12 | kế toán trưởng |
| Q044-6..8 | Miễn thuế làm thêm giờ (bản mô tả ≠ thư viện), thuế tháng có nhiều đợt chi, công chuẩn | xem §8.4 <!-- [2026-12-09 10:07 AM khanhtd] PHASE-044 — câu hỏi mới (đóng góp) --> | kế toán trưởng · kế toán thuế |
| Q044-5 | Bật `track_employee` cho 334 (và tài khoản con) ở gói nền để số dư 334 theo từng nhân viên? Hiện seed chỉ bật cho 141. <!-- [2026-12-07 08:45 AM khanhtd] PHASE-044 — câu hỏi mới từ B1 (đóng góp) --> | Có, ở B3 cùng seed khoá `payroll_*`. **Đã làm:** hệ thống tài khoản mẫu bật cho 334 / 3341 / 33411 (đơn vị mới); đơn vị đang dùng tự bật ở Danh mục tài khoản (bật cờ làm phiếu tay ghi 334 phải chọn nhân viên) <!-- [2026-12-09 07:05 PM Johnny Chu - Chu Hoàng Anh] PHASE-044 — K-030-3 B3: Q044-5 làm ở seed --> | Nhóm Lõi + kế toán trưởng |

## 8. Nghiệp vụ chi tiết: bản mô tả chuỗi bán lẻ → các bước
<!-- [2026-12-09 10:07 AM khanhtd] PHASE-044 — đối chiếu bản mô tả nghiệp vụ nhân sự – chấm công – lương – TNCN (chuỗi bán lẻ, khanhtd gửi 2026-12-09) với module: chia bước B2–B11, chỗ thư viện còn thiếu, câu hỏi Q044-6..8 (đóng góp) -->

Nguồn: bản "Mô tả chi tiết nghiệp vụ phân hệ Nhân sự – Chấm công, Tiền lương, Thuế TNCN – Chuỗi bán lẻ" (khanhtd gửi 2026-12-09, cập nhật luật đến 12/2026). Tệp này không chép lại bản mô tả. Nó chỉ ghi từng phần đi vào bước nào, và chỗ nào còn phải hỏi.

### 8.1 Năm nghiệp vụ nối tiếp → bước

Thứ tự chạy cuối kỳ là ràng buộc cứng: chốt công → chốt doanh số / KPI → tính lương → duyệt → khoá → chi lương và hạch toán → kê khai thuế, bảo hiểm. Bảng lương đã khoá không sửa; điều chỉnh đi kỳ sau bằng dòng truy lĩnh / truy thu.

| Phần của bản mô tả | Bước | Ghi chú |
|---|---|---|
| §1 dữ liệu gốc: hồ sơ, HĐLĐ, vùng lương, người phụ thuộc | B1 (S044-3) | Đã làm. Còn thiếu: chức danh, phụ cấp tính BHXH theo HĐLĐ, cờ đoàn viên, tình trạng cư trú. Bổ sung ở B2 (migration `0002`). |
| §4.1–4.2 khoản lương, khấu trừ, §8 ví dụ end-to-end | **B2 (S044-4)** | Bộ tính thuần + bảng lương tính thử. Công nhập tay (tạm) cho tới khi có B6. |
| §4.5 hạch toán, §8.5 bút toán | B3 (S044-5) | Kernel `payroll`. Thêm khoản đoàn phí (Có 3382 / 3388) và trích trước 335 vào khuôn §4 của [00](00-MASTER-PLAN.md). |
| §4.4 bước 6–7: duyệt 2 cấp, khoá | B4 (S044-6) | Người chạy không duyệt; nhóm lương bảo mật (lương quản lý cấp cao) chỉ trưởng C&B / giám đốc nhân sự xem. |
| §5 trả lương, nộp BH, KPCĐ | B5 (S044-7) | Tạm ứng lương ghi Nợ 334 (không dùng 141). Lương treo giữ trên 334. |
| §2–3 ca, lịch, chấm công, đơn từ, mã công, tổng hợp công | B6 (S044-8) | Thay công nhập tay. Kết nối máy chấm công / app GPS là connector, làm sau. |
| §9 phép năm | B7 (S044-9) | Quỹ phép cộng dồn theo tháng, trừ khi đơn duyệt; thanh toán phép chưa nghỉ là khoản lương riêng. |
| §10 thưởng, lương tháng 13 | B8 (S044-10) | Đợt thưởng (bonus run), trích trước 335 hằng tháng, hoàn nhập chênh lệch. |
| §6 thuế TNCN: tờ khai, chứng từ khấu trừ, quyết toán năm | B9 (S044-11) | Khấu trừ tháng làm ở B2; B9 là kê khai và quyết toán. Vãng lai 10%, không cư trú 20%, lương net → gross. |
| §11 nghỉ việc, quyết toán | B10 (S044-12) | Hạn 14 ngày làm việc, trợ cấp thôi việc trừ thời gian đã đóng BHTN. |
| §4.3 lương năng suất, hoa hồng từ POS | B11 (S044-13) | Cần doanh số theo mã nhân viên bán từ POS — hỏi qua cửa đọc của phân hệ bán hàng, không import phân hệ khác. |

Kết nối ngân hàng (file / API lệnh chi), cổng BHXH, cổng thuế qua I-VAN: connector, ngoài PHASE-044.

### 8.2 Bộ tính B2 (hàm thuần, không chạm CSDL)

Đặt ở `modules/nhan-su/api/domain/` như luật B1 (khuôn starter), không ở `domain/src/`.

1. **Thu nhập:** lương cơ bản và phụ cấp × công hưởng lương / công chuẩn; làm thêm giờ = đơn giá giờ × giờ × hệ số theo loại (ngày thường, nghỉ tuần, lễ tết); làm đêm +30%, làm thêm ban đêm +20%; đơn giá giờ = (lương cơ bản + phụ cấp tính BHXH) / công chuẩn / giờ làm việc ngày; các khoản khoán (ăn ca, điện thoại) và thưởng, truy lĩnh nhập theo kỳ.
2. **Bảo hiểm:** lương đóng = lương HĐLĐ + phụ cấp tính BHXH (không theo công); BHXH, BHYT ≤ hệ số trần × lương cơ sở; BHTN ≤ hệ số trần × lương tối thiểu vùng; tháng không làm, không hưởng lương từ ngưỡng ngày trở lên thì không đóng. Phần doanh nghiệp gồm KPCĐ.
3. **Đoàn phí:** đoàn viên: tỷ lệ × lương đóng BHXH, tối đa tỷ lệ × lương cơ sở. Không giảm trừ khi tính thuế.
4. **TNCN (cư trú, HĐLĐ ≥ 3 tháng):** thu nhập chịu thuế = tổng thu nhập − ăn ca trong mức miễn − phần làm thêm / làm đêm được miễn; thu nhập tính thuế = chịu thuế − giảm trừ bản thân − giảm trừ người phụ thuộc × số người − BH phần người lao động. Thuế tính từ bảng bậc của thư viện (không nhập tay hằng số 0,5 / 3,5 / 9,5 / 14,5).
5. **Thực lĩnh** = tổng thu nhập − BH người lao động − đoàn phí − thuế − khấu trừ; chuyển khoản = thực lĩnh − tạm ứng. Thu hồi bồi thường mỗi tháng ≤ 30% lương thực trả sau BH và thuế (Điều 102 BLLĐ). Thực lĩnh âm → chặn; dưới lương tối thiểu vùng → nhắc.
6. **Kiểm tổng:** chi phí doanh nghiệp = tổng thu nhập + phần trích doanh nghiệp; số dư 334 từng người sau chi = 0.

Golden test: ví dụ §8 (cửa hàng trưởng vùng I, thực lĩnh 28.203.340, chuyển khoản 23.203.340, chi phí 35.393.600), §10.3 (tháng chi lương tháng 13: thuế 1.868.520; quyết toán năm hoàn 684.260), §11.3 (quyết toán nghỉ việc 5.384.615).

### 8.3 Tham số: thư viện đã có / còn thiếu

Đã có ở `vn.tham-so-phap-ly`: `BHXH_NLD`, `BHYT_NLD`, `BHTN_NLD`, `BHXH_DN_*`, `BHYT_DN`, `BHTN_DN`, `TY_LE_KPCD`, `HE_SO_TRAN_BHXH`, `HE_SO_TRAN_BHTN`, `LUONG_CO_SO`, `LUONG_TOI_THIEU_VUNG_*`, `TNCN_BAC_*_DEN`, `TNCN_THUE_SUAT_*`, `TNCN_GIAM_TRU_*`, `TNCN_MIEN_LAM_THEM_BAN_DEM`, `LAM_THEM_*`, `LAM_DEM_THEM`, `LAM_THEM_DEM_THEM`, `GIO_LAM_VIEC_NGAY`, `GIOI_HAN_LAM_THEM_*`, `PHEP_NAM_*`.

Còn thiếu (B2 nhận làm tham số đầu vào của kỳ lương, ghi rõ nguồn trên màn; thêm vào thư viện là việc riêng của chủ thư viện):

| Thiếu | Dùng cho | Đề xuất |
|---|---|---|
| Số ngày không làm, không hưởng lương thì không đóng BH tháng đó (14) | §4.2, §11.1 | khoá mới `BHXH_NGAY_KHONG_DONG` |
| Đoàn phí 1%, trần 10% lương cơ sở | §4.2 | quy chế công đoàn, không phải luật thuế — cấu hình của đơn vị |
| Mức miễn thuế tiền ăn giữa ca | §4.1 | kế toán thuế xác nhận (bản mô tả tự ghi "kế toán thuế xác nhận ngưỡng") |
| Trần thu hồi bồi thường 30% | §4.2 | khoá mới `BOI_THUONG_TOI_DA_THANG` |

### 8.4 Câu hỏi mới

| Mã | Câu hỏi | Đề xuất | Ai trả lời |
|---|---|---|---|
| Q044-6 | **Bản mô tả và thư viện vênh nhau về miễn thuế làm thêm giờ.** §4.1 / §8.3 chỉ miễn phần trả cao hơn giờ thường (ví dụ: thuế 274.260). Thư viện có `TNCN_MIEN_LAM_THEM_BAN_DEM = 1` từ 2026-01-01 ("miễn toàn bộ tiền lương làm đêm, làm thêm giờ", Luật 109/2025/QH15) → cùng ví dụ ra thuế 236.260. | Bộ tính theo thư viện (có phiên bản, có căn cứ); test cả hai cách. Kế toán trưởng xác nhận cách nào đúng cho kỳ 2026. | kế toán trưởng · kế toán thuế **Đã chốt 2026-12-16 (kế toán trưởng, khanhtd chuyển lời): chỉ miễn phần trả cao hơn giờ thường** — cài đặt `bizcity.nhan_su.pit_ot_exempt` mặc định `premium`; `library` theo cờ thư viện. <!-- [2026-12-16 08:49 AM khanhtd] PHASE-044 — Q044-6 đã chốt (đóng góp) --> |
| Q044-7 | Tháng có thưởng / truy lĩnh: thuế tính trên tổng các lần chi trong tháng (§6.4 bước 3) — bảng lương và đợt thưởng chung một tháng thì đợt sau tính lại thuế của cả tháng? | Có: đợt sau tính trên tổng tháng, trừ số đã khấu trừ ở đợt trước | kế toán thuế |
| Q044-8 | §3.3 ghi công chuẩn 23, §8 dùng công chuẩn 26 cho cùng người, cùng kỳ. | Theo §8 (26, nghỉ 1 ngày / tuần); công chuẩn lấy từ lịch làm việc ở B6 | HR – C&B |
| Q044-9 | Hệ thống tài khoản mẫu bắt 3383 · 3384 · 3386 · 3382 · 3335 · 1411 chọn đối tượng, mà bảng lương không có đối tượng đầu phiếu. Mã đối tượng nhân viên (NVDT-…) khác mã DM04 (NV-…), Kernel không suy được. <!-- [2026-12-09 07:05 PM Johnny Chu - Chu Hoàng Anh] PHASE-044 — K-030-3 B3 (Q044-9): đối tượng nhận khoản phải nộp, đối tượng tạm ứng --> | Bảng lương mang `remitTo{insurance, union, tax}` và `lines[].advancePartnerCode` (tuỳ chọn); thiếu mã trên tài khoản bắt buộc thì sổ chặn, không đoán. Module nhân sự giữ mã cơ quan mặc định ở cài đặt (B4) | chủ dự án + kế toán trưởng |

## 9. B12 — nối chấm công POS vào bảng công (thiết kế, chờ duyệt)
<!-- [2026-12-24 08:38 AM khanhtd] PHASE-044 — B12 (S044-38): chốt thiết kế nối chấm công POS (tgs_time_attendance → open-ketoan-bridge → modules/nhan-su) trước PR mã theo R-FLOW-4; người chỉ đạo chốt 24/12: tài khoản WordPress là gốc, xem gần thời gian thực, open-ketoan là gốc bảng công (đóng góp) -->

Phiếu nghiệp vụ: [NT-NS-018](../../nghiem-thu/nhan-su/NT-NS-018-cham-cong-pos.md). Phụ thuộc một chiều theo P-0 ý 4: POS chấm công tự đứng; cầu nối là kênh; open-ketoan nhận.

### 9.1 Luồng

```text
POS (tgs_time_attendance)          open-ketoan-bridge                      open-ketoan · modules/nhan-su
chấm vào / ra, sửa, xoá ──hook──► hàng đợi gửi (thử lại, gửi bù) ──API──► nhan-su.cham-cong-pos.nhan  (lưu lượt, idempotent)
                                                                           │
                                                   màn "Chấm công POS" ◄────┤ (làm mới định kỳ)
                                                                           │
                                       NSU06 "Lấy công từ POS" ◄────────────┘ chỉ điền ngày nguồn `auto`
```

### 9.2 Ba phần mã

| Repo | Việc | Ghi chú |
|---|---|---|
| `tgs_time_attendance` (WizardTDK) | Phát `do_action('tgs_cc_record_changed', $record_id, $action)` sau mỗi lần ghi / sửa / xoá lượt, chốt / mở chốt tháng | Không đổi luật tính công; không phụ thuộc cầu nối |
| `open-ketoan-bridge` | Lớp mới nghe hook, dựng lượt (site, `wp:<ID>`, email, ca, ngày, giờ vào / ra, phút muộn / sớm / thêm, số công, trạng thái, `updated_at`), xếp vào hàng đợi đang có, gửi lô | Đi theo hồ sơ mô hình `TGS_Acc_Profile` (bizcity · chain · single); không suy tenant từ khoá. Giữ chỗ theo luật của repo đó |
| `open-ketoan` · `modules/nhan-su` | Bảng `attendance_punches` (migration module), action nhận lô, thẻ *Chấm công từ POS* trên NSU06 (không thêm màn / menu mới: tệp màn `apps/web/src/screens/**` là phạm vi của dòng giữ chỗ khác), ghép tài khoản, nút *Lấy công từ POS* ở NSU06 | Không chạm Kernel, không chạm `packages/*`, không ghi sổ |

### 9.3 Hợp đồng nhận (đề xuất)

- `POST /api/v1/m/nhan-su/cham-cong-pos/luot` — action `nhan-su.cham-cong-pos.nhan`, quyền mới `nhan-su:cham-cong-pos-ghi` (chỉ cấp cho khoá API của cầu nối), `idempotency: 'required'`, `mcp: false`, `ai: 'deny'`, tối đa 500 lượt một lô.
- Khoá một lượt: (cài đặt / blog, `record_id` của POS). Lượt mang `updated_at`; bản đến sau mà cũ hơn bản đang lưu thì bỏ qua (gửi lệch thứ tự không ghi đè bản mới).
- Chi nhánh: mã chi nhánh của site do cầu nối gửi kèm từng lượt (cầu nối ánh xạ site → chi nhánh, `TGS_Acc_Branch_Sync`); phải có ở danh mục chi nhánh của đơn vị, mã lạ thì cả lô bị từ chối (`NS_CCPOS_BRANCH`). Khoá API đã xác định đơn vị (tenant); đối chiếu chi nhánh với blog của khoá chưa làm (**UNKNOWN**: cửa nạp POS chưa công khai ánh xạ blog → chi nhánh cho module).
- Lỗi theo R-ERR-1, mã mới dạng `NS_CCPOS_*` thêm ở PR mã.

### 9.4 Ghép tài khoản (tài khoản WordPress là gốc)

<!-- [2026-12-24 09:49 AM khanhtd] PHASE-044 — B12: ghép qua employees.wp_sub (module không đọc được bảng người dùng của lõi); chi nhánh theo danh mục (đóng góp) -->
1. Lượt mang `wp:<ID>` → tìm hồ sơ có `employees.wp_sub = wp:<ID>` (cột mới của module). Module không đọc được bảng người dùng của lõi (`users.external_sub`), nên giữ danh tính đã ghép ngay trên hồ sơ.
2. Không thấy: email tài khoản WordPress gửi kèm lượt trùng email đăng nhập (`login_email`) của một hồ sơ chưa ghép → tự gắn `wp_sub` vào hồ sơ đó.
3. Vẫn không thấy: lượt lưu "Chưa ghép"; người có quyền sửa hồ sơ chọn hồ sơ một lần ở thẻ *Chấm công từ POS* (NSU06), open-ketoan ghi `wp_sub` vào hồ sơ, các lượt cũ và sau của tài khoản đó tự gắn. Một hồ sơ một danh tính WordPress; danh tính đã gắn hồ sơ khác thì từ chối.
4. Hồ sơ NSU02 ở đơn vị dùng đăng nhập WordPress: ô *Tài khoản* cho chọn người dùng đã vào bằng WordPress, hoặc tạo tài khoản WordPress mới ngay từ hồ sơ (§9.4b), thay cho tạo tài khoản mật khẩu riêng của open-ketoan (NT-NS-017).

### 9.4b Tạo tài khoản WordPress từ hồ sơ
<!-- [2026-12-24 08:59 AM khanhtd] PHASE-044 — B12: người chỉ đạo chốt 24/12 — nút tạo tài khoản ở hồ sơ tạo tài khoản WordPress qua cầu nối; mật khẩu tạm hiện ở máy để gửi nhân viên qua Zalo, đăng nhập lần đầu bắt buộc đổi (đóng góp) -->

Tài khoản vẫn nằm ở WordPress (gốc tài khoản), chỉ là HR bấm tạo ở open-ketoan.

1. HR nhập email ở hồ sơ → *Chờ cấp* (như NT-NS-017).
2. Người có quyền phân quyền bấm *Lưu*: open-ketoan sinh **mật khẩu tạm**, hiện **một lần** trên màn hồ sơ kèm nút *Chép* để người cấp gửi nhân viên (người chỉ đạo chốt: gửi qua Zalo), và ghi một yêu cầu *tạo tài khoản WordPress* (email, tên, chức vụ, nơi làm việc, mật khẩu tạm).
3. Cầu nối kéo yêu cầu về (P-0 ý 4: dữ liệu đi từ open-ketoan về qua cầu nối, open-ketoan không gọi vào WordPress): tạo người dùng WordPress, gắn vào site của từng cửa hàng nơi làm việc, đặt vai trò POS theo chức vụ, đặt mật khẩu tạm, đánh dấu **bắt buộc đổi mật khẩu**, rồi báo lại `wp:<ID>`. open-ketoan gắn `wp:<ID>` vào hồ sơ; lượt chấm công sau tự ghép.
4. **Đăng nhập lần đầu bắt buộc đổi mật khẩu** (người chỉ đạo chốt): ở trang đăng nhập WordPress và POS, tài khoản còn dấu bắt buộc đổi thì chuyển sang màn đổi mật khẩu, chưa đổi chưa vào được việc gì. Đổi xong thì xoá dấu.
5. Mật khẩu tạm **không lưu lâu**: open-ketoan giữ (mã hoá) chỉ tới khi cầu nối báo đã tạo, rồi xoá; không ghi log (R-LOG-4). Quên mật khẩu tạm → *Đặt lại mật khẩu* ở hồ sơ, cùng đường trên với mật khẩu tạm mới.
6. Đổi chức vụ / cửa hàng → cầu nối đổi vai trò, thêm / bớt site. Nghỉ việc → khi khoá ở open-ketoan, cầu nối khoá tài khoản WordPress (không xoá, giữ mã để truy vết).
7. Vai trò WordPress theo chức vụ: cột *Vai trò POS* ở khối Chức vụ NSU09, mặc định `tmd_pos_user` (đề xuất, chờ chốt).

### 9.5 Đổi lượt ra ngày công

Theo NT-NS-018 mục 6 (Q-CC-1…Q-CC-4, chờ kế toán). Ngày điền từ POS mang nguồn mới `pos` (thêm giá trị vào `timesheet_days.source`); `pos` được ghi đè ở lần lấy sau, `manual` / `request` thì không.

### 9.6 Câu hỏi cho chủ dự án

| Mã | Câu hỏi | Đề xuất |
|---|---|---|
| Q044-13 | Action nhận từ app ngoài đặt trong `modules/nhan-su` (như trên) hay qua cửa connector chung (`BIZCITY-CONNECTOR-v1`)? | Trong module: dữ liệu không chạm sổ, chỉ nhân sự dùng |
| Q044-14 | Đơn vị có khoá SSO WordPress: còn cho tạo tài khoản mật khẩu từ hồ sơ (NT-NS-017) không? | **Người chỉ đạo chốt 24/12:** không tạo tài khoản mật khẩu riêng của open-ketoan; nút tạo tài khoản ở hồ sơ tạo tài khoản WordPress qua cầu nối (§9.4b). Chủ dự án duyệt phần mật khẩu tạm đi qua API một lần (mã hoá, xoá sau khi cầu nối báo đã tạo) |
