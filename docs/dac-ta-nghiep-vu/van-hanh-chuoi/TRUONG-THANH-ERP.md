# Mức trưởng thành ERP, điều kiện sẵn sàng vận hành, sổ sự cố
<!-- [2026-12-20 11:58 PM Nguyễn Văn Thủy] BIZ-SPEC — đề xuất bảng trưởng thành ERP tách khỏi Delivery Scoreboard, điều kiện chặn sẵn sàng, Failure Ledger (đóng góp, chờ chủ dự án duyệt) -->

Viết cho chủ dự án và người giữ bốn lane. Rà trên `main` ở `575e0f660` (20/12/2026 23:05 +0700). **Đây là đề xuất khung đo, chưa phải điểm chính thức.**

## 1. Ba bảng đo, ba câu hỏi khác nhau

| Bảng | Trả lời câu | Nguồn | Tệp |
|---|---|---|---|
| Delivery Scoreboard | Lane nào làm tới đâu? | `lane-*.md` và báo cáo test, sinh tự động | [chia-viec/SCOREBOARD.md](../chia-viec/SCOREBOARD.md) |
| Bảng điểm phần mềm theo tình huống | Phần mềm hiện tại đáp ứng 12 + 6 tình huống tới đâu? | Bên soạn tài liệu tự chấm 0–2 trên sáu trục | [SCOREBOARD.md](SCOREBOARD.md) (66/144), [HIEN-TRANG.md](../khong-gian-lam-viec/HIEN-TRANG.md) (25/72) |
| **Trưởng thành ERP** (mới) | Năng lực ERP nào đã có bằng chứng tới mốc nào? | Bằng chứng còn hiệu lực theo sáu mốc | Tệp này |

Ba bảng không quy đổi sang nhau:
- Delivery đo việc đã giao.
- Bảng điểm tình huống đo mức đáp ứng do người soạn tự chấm.
- Trưởng thành chỉ tính mốc có bằng chứng.

Không suy mức trưởng thành từ số PR, số dòng mã, số màn, hay mức trưởng thành của Silk.

## 2. Sáu mốc

| Mốc | Tên | Bằng chứng tối thiểu | Ai xác nhận |
|---|---|---|---|
| M1 | Đã đặc tả | FR và UAT có trong bộ tài liệu đã duyệt | Chủ dự án duyệt mockup |
| M2 | Có mã | Mã trên `main`, gắn mã BL hoặc S trong commit | GitHub, CLAIMS đã trả chỗ |
| M3 | Đã tích hợp | Dùng phần lõi đúng chỗ (quyền, task, che trường), không đường ghi sổ riêng | Người giữ lane 1 duyệt PR |
| M4 | Đã kiểm thử | Mọi UAT của năng lực ĐẠT trong scoreboard, không `[lỗ còn]`, chạy trên cơ sở dữ liệu thử | `scoreboard-lich-su.jsonl` |
| M5 | Đã nghiệm thu nghiệp vụ | Biên bản UAT có người nghiệp vụ ký trên phần mềm thật | Kế toán trưởng |
| M6 | Đã kiểm chứng vận hành | Chạy trên bản cài thật với dữ liệu thật ít nhất một kỳ, đối soát khớp | Kế toán trưởng, chủ dự án |

**Mốc là bậc thang.**
- Một năng lực ở mốc k khi đạt mốc k và mọi mốc trước đó.
- Có biên bản nghiệm thu (M5) mà chưa có test đạt (M4) thì vẫn chỉ ở M3, kèm ghi chú.

## 3. Công thức đề xuất

- **Điểm một năng lực** = mốc đạt / 6.
- **Điểm một trụ cột** = trung bình điểm các năng lực trong trụ cột. Mẫu số là mọi năng lực đã đặc tả (M1), kể cả năng lực chưa có mã.
- **Điểm ERP** = Σ (điểm trụ cột × tỷ trọng).
- **Năng lực dùng chung nhiều trụ cột** (ví dụ che giá BL-13 vừa là quyền vừa là dữ liệu):
  - tính ở **một** trụ cột chính;
  - ở trụ cột khác chỉ ghi "xem trụ cột X", không cộng lần hai.
- **Bằng chứng cũ** (STALE_EVIDENCE): test đạt ở SHA cũ hơn lần sửa mã cuối của tệp trong phạm vi việc thì mốc M4 hết hiệu lực.
  - Năng lực tụt về M3 cho tới khi chạy lại.
  - Cần một bước tự động trong `scoreboard.mjs`. Chưa làm: đề xuất cho lane 1 (L1-15 hoặc việc mới).
- **Ca đỏ:** một UAT đỏ thì cả năng lực không đạt M4.

**Tỷ trọng** lấy theo đề xuất của chủ dự án. Repo chưa có hệ thống maturity nào khác để đối chiếu: `docs/` không có tệp maturity ngoài hai bảng điểm tình huống.

| Trụ cột | Tỷ trọng | Năng lực (BL) |
|---|---:|---|
| Phân cấp tổ chức | 10% | BL-15 |
| Phân quyền và bảo vệ dữ liệu | 20% | BL-04, BL-13, BL-16, BL-20, BL-26 |
| Workspace | 10% | BL-21, BL-22, BL-23, BL-24, BL-25, BL-28 |
| Workflow, giao việc và trách nhiệm | 10% | BL-01, BL-05, BL-17 |
| Quản trị giao dịch nội bộ | 15% | BL-02 (+ L3-01), BL-06, BL-09, BL-10, BL-19 |
| Conformance và Reconciliation | 15% | BL-03, BL-07, BL-08, BL-18, BL-30 |
| Khoá kỳ, báo cáo, loại trừ | 10% | BL-11, BL-12, BL-14 |
| Audit, Trust Silk và truyền thừa | 10% | BL-27, BL-29 |

## 4. Mốc hiện tại từng năng lực

- Lấy từ [scoreboard bốn lane](../chia-viec/SCOREBOARD.md) lúc rà.
- Mọi năng lực đã có M1 (bộ tài liệu được duyệt 20/12/2026). Chưa năng lực nào có M5, M6.
- Cột "Còn thiếu để lên mốc sau" là điều kiện, không phải điểm.

| BL | Năng lực | Lane | Mốc | Bằng chứng | Ca đỏ / chưa chạy | Còn thiếu để lên mốc sau |
|---|---|---|---|---|---|---|
| BL-02 | Công nợ nội bộ hai chiều (đọc) | 3 | **M4** (phần đọc) | `bl-02-cong-no-noi-bo-hai-chieu.test.ts`: UAT50, UAT51 ĐẠT | UAT52 chưa chạy (thuộc L3-01) | M5: biên bản kế toán trưởng; phần ghi chờ S048-20 |
| BL-06 | Treo đầu kỳ theo lô | 3 | **M4** | `bl-06-hang-treo-theo-lo.test.ts`: UAT46, UAT48 ĐẠT | — | M5 |
| BL-19 | Hành trình, việc trên phiếu | 3 | **M3** | UAT47 ĐẠT; UAT49 ĐẠT (L-233, 24/12); KT03-C01 nhận đồng thời ĐẠT (27/12) | — | — |
| BL-18 | Sao kê, ghép bill (S048-23) | 3 | **M3** <!-- [2026-12-27 08:11 PM Johnny Chu - Chu Hoàng Anh] BL-18 — UAT43 hết hai lỗ 27/12 --> | Sao kê, ghép, bỏ ghép; phí vào chi phí (bank_fee); bill trùng theo collectionId | UAT43–45 ĐẠT qua API thật | — |
| BL-04 | Không tự duyệt chuyển kho | 4 | **M1** | H4 / L4-C01 ĐỎ (`it.fails`) | L4-C01 | Δ2 (L1-03) |
| Còn lại (24 BL) | — | 1–4 | **M1** | Chỉ có đặc tả và prototype | Mọi ca chưa chạy | Theo checklist lane |

**Điểm ERP lúc rà: chưa công bố.**
- Ba năng lực có M3–M4 nằm cả trong một trụ cột (giao dịch nội bộ). Các trụ cột khác chỉ có M1.
- Tính ra số lúc này dễ bị đọc thành "hệ thống đạt x%".
- Đề xuất công bố điểm khi chủ dự án duyệt khung này, và khi bước tự động ở mục 3 đã có.

**Năng lực có bằng chứng prototype** (115/115, 55/55, 0 lỗi tràn chữ ở 1600×900 và 1366×768, chạy lại 20/12/2026 23:13 +0700): không cộng vào bất kỳ mốc nào.

## 5. Điều kiện chặn sẵn sàng vận hành

- **READY** chỉ khi mọi dòng dưới đây là PASS với bằng chứng còn hiệu lực.
- Điểm cao ở bảng khác không bù được một dòng FAIL hay NOT_TESTED.

| Rủi ro | Trạng thái | Căn cứ | Ca kiểm | Việc |
|---|---|---|---|---|
| Người lập tự duyệt | **FAIL** | H4 `it.fails` trong `kho01-pham-vi-theo-phia.test.ts` | L4-C01, KT07-C01 | BL-04 ← L1-03 |
| Truy cập ngoài phạm vi chi nhánh | PASS (phần chuyển kho) | H1, H2, H5–H7 đạt ở `kho01-pham-vi-theo-phia.test.ts` | — | — |
| Truy cập ngoài phạm vi, mọi phân hệ khác | NOT_TESTED | Chưa có ca | KT01-C3, KT07 | BL-16 |
| Lộ dữ liệu giữa người dùng chung máy | **FAIL** | `do-phieu-do.mjs`: người sau thấy phiếu người trước | KT02-C1, UAT81 | BL-20 |
| Ghi trùng giao dịch tiền | **FAIL** | D10 ghi 800.000 thay 400.000 | KT03-C10 | BL-03 |
| Ghi trùng nhập kho | PASS (nhận quá trong một phiên) | BL-19 UAT49 phần nhận quá | KT03-C01 | — |
| Ghi trùng khi gửi lại cùng mã khác nội dung | PASS (L-233) <!-- [2026-12-24 02:28 PM Johnny Chu - Chu Hoàng Anh] L-233 — lõi từ chối 409 VERSION_CONTENT_MISMATCH (BIZCITY-DOCUMENT-v1 §7.3); đỏ trên 49b51a0b9, xanh sau sửa --> | BL-19 ca `[đã sửa L-233]`, UAT49, P-L233 | KT03-C10 | Lõi (lane 1) |
| Nhận đồng thời hai phiên | PASS <!-- [2026-12-27 08:11 PM Johnny Chu - Chu Hoàng Anh] BL-19 — KT03-C01 có test 27/12 --> | BL-19 `bl-19-nhan-dong-thoi.test.ts` (vượt số chờ: đúng một lần được; chia đủ: cả hai được, không nhận đôi) | KT03-C01 | BL-19 |
| Số thuần che sai lệch công nợ | PASS (API đọc) | UAT50, UAT51; D7, D8 đổi đúng | — | BL-02 |
| Nguồn thiếu nhưng báo đủ | **FAIL** | D9: 403 hiện thành hết việc; M01 không có đơn vị chưa gửi | KT05-C6 | BL-01, BL-08 |
| Mất phiếu dở | **FAIL** | `do-phieu-do.mjs`: thẻ thứ 21 làm mất phiếu dở | UAT72 | BL-21 |
| Ghi trái phép vào kỳ đã khoá | PASS (đảo phiếu chuyển kho); NOT_TESTED (khác) | BL-19 ca đảo kỳ 11 khoá ĐẠT | KT03-C07, KT08-C1 | BL-11 |
| Loại trừ đổi sổ đơn vị, ghi đè báo cáo đã duyệt | NOT_TESTED | Chưa có mã | KT08-C2, KT08-C6 | BL-12 |
| Không truy nguyên hành động tài chính trọng yếu | NOT_TESTED (quyền lúc ký) | Hành trình chứng từ có; quyền lúc ký chưa (Δ3) | KT10-C2 | BL-16 ← L1-05 |

**Kết luận lúc rà: NOT READY.** Có 6 dòng FAIL. Mọi dòng FAIL đều đã có việc và người giữ.

STALE_EVIDENCE và BLOCKED chưa dùng tới, vì mọi bằng chứng trên đều chạy trong ngày 20/12/2026. Khi bước tự động ở mục 3 có, cột này cập nhật theo SHA.

## 6. Sổ sự cố (Failure Ledger) và Trust Silk

Mỗi dòng đi theo chuỗi: sự cố → quy tắc bất biến → test hồi quy → bằng chứng → Silk.
- Ưu tiên EVOLVE Silk đã có. Không tạo Silk cho từng test.
- Không đánh dấu Verified khi chưa có test đạt.
- Chỉ đưa vào Open Library khi đủ điều kiện chia sẻ ([CONSENT](../../silk/CONSENT.md)).

| Sự cố | Quy tắc bất biến | Test hồi quy | Property test | Bằng chứng | Silk (EVOLVE) | Trạng thái |
|---|---|---|---|---|---|---|
| D1 xuất chưa có giá hiện 0 | R01 | `do-hien-trang.test.ts` D1 → cần ca BL-13 | Không | Đo 20/12 | inventory.stock-transfer | Mở |
| D2 treo kỳ trước không hiện | R01 | BL-06 UAT46 | Có thể: Σ treo đầu + xuất − nhận − mất = treo cuối | UAT46 ĐẠT | inventory.stock-transfer | **Đã sửa** |
| D3 không có mức "lượng không giá" | Q-07, INV che giá | Ca L3-C02 | Không | Đo 20/12 | trust.action-authorization | Mở (L1-06) |
| D4 nhận 98, HH01 báo 100 | Tách nhận và mất | BL-06 UAT48 | Không | UAT48 ĐẠT | inventory.short-receipt-return | **Đã sửa** |
| D5 cùng nhóm giá vốn khác đơn vị công nợ rỗng | R07 | BL-02 UAT50 | Không | ĐẠT | accounting.internal-unit-boundary | **Đã sửa** (đọc) |
| D6 khác nhóm giá vốn cùng đơn vị công nợ | R07 — **hành vi đúng, cần giữ** | Giữ D6 trong `do-hien-trang.test.ts` làm test bảo vệ | Không | Đúng từ đầu | accounting.internal-unit-boundary | **Bảo vệ** |
| D7 nợ hai chiều hiện 0 | R06, số thuần không che nghĩa vụ | BL-02 UAT50 | Có thể: phải thu + phải trả không đổi khi đảo thứ tự chứng từ | ĐẠT | accounting.debt-reconciliation | **Đã sửa** |
| D8 lệch ngược nhau báo khớp | Chênh ròng 0 vẫn là lệch | BL-02 UAT51 | Không | ĐẠT | accounting.debt-reconciliation | **Đã sửa** |
| D9 403 thành hết việc | R01 | UAT34 | Không | Đo 20/12 | trust.action-authorization | Mở (BL-01) |
| D10 một bill ghi tiền hai lần | R12 | UAT43 phần trùng | Có: gửi n lần cùng bill thì tiền = 1 lần | Đo 20/12 | sales.pos-line-money | Mở (BL-03) |
| H4 tự duyệt | R04 | L4-C01 | Không | `it.fails` | trust.action-authorization | Mở (L1-03) |
| BL-20 lộ phiếu dở máy chung | R16, R22, INV07 | UAT81 | Không | `do-phieu-do.mjs` | Chưa có Silk workspace; đề xuất ghép vào trust.action-authorization, không tạo mới | Mở |
| BL-21 mất phiếu dở thẻ 21 | R19, INV10 | UAT72 | Không | `do-phieu-do.mjs` | Như trên | Mở |
| Gửi lại cùng mã khác nội dung (`open-silk:L-233`) | R12 · cùng `docKey` + `version` ⇒ cùng nội dung | BL-19 `[đã sửa L-233]`, `apps/api/test/uat49-trung-ma-khac-noi-dung.test.ts` | **Có**: `apps/api/test/l233-tinh-chat-cung-ma-cung-phien-ban.test.ts` (P-L233, 24 ca sinh, hạt giống) | ĐẠT trên máy (LOCAL), đỏ trên bản cũ | trust.idempotency (open-silk) · accounting.posting-traceability | **Đã sửa** (L-233) |
| Đảo phiếu chuyển kho trong kỳ đã khoá lọt qua | Không ghi vào kỳ đã khoá | BL-19 UAT49 đảo kỳ khoá | Không | ĐẠT | inventory.stock-transfer | **Đã sửa** (BL-19) |
| Ca mới KT-03, KT-02, KT-06, KT-08 | Theo từng nhóm ở [bổ sung kiểm soát](BO-SUNG-KIEM-SOAT.md) | Chưa viết | — | NOT_TESTED | Theo trụ cột | Chưa |

**Việc cho người giữ Silk** (lane 1, L1-14):
- Bổ sung các dòng "Đã sửa" vào Silk tương ứng dưới dạng ca kèm test. Đây là EVOLVE, không phải Silk mới.
- D6 vào dưới dạng ca bảo vệ hành vi đúng.
