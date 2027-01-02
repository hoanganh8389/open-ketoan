<!-- [2026-12-24 04:03 PM kiennt] BL-05 — thiết kế hồ sơ ngoại lệ (lane 4) và yêu cầu cho lane 1 (đóng góp) -->
# BL-05 — Hồ sơ ngoại lệ: giao, nhận, giải trình, kiểm lại, đóng, mở lại

Việc: [BACKLOG BL-05](BACKLOG.md). Đặc tả: [M05](van-hanh-chuoi.md) (FR35 tới FR37, R01 tới R05), [KT-04 một hồ sơ nhiều phát hiện](BO-SUNG-KIEM-SOAT.md). Người làm: lane 4. **Trạng thái: bước 2 xong** (27/12, lane 1 làm thay theo lệnh chủ): bảng + API, UAT35–UAT37 đạt qua API thật. Bước 3 (màn) và bước 4 còn lại. <!-- [2026-12-27 01:00 PM Johnny Chu - Chu Hoàng Anh] BL-05-B2 — bước 2 xong -->

## 1. Hiện trạng đã đọc trong mã

| Điều cần | Hiện trạng trên `main` |
|---|---|
| Bảng việc `entity_tasks` | Chưa có trên cơ sở dữ liệu kế toán: migration lõi 0010, 0030, 0031, 0033, 0034 đang ghi "chờ" ở `packages/ketoan-legacy/src/migrate-hooks.ts` |
| Lệnh `core.task.*` | Lõi đã có; app chưa gắn |
| Bản ghi để gắn việc | `core.task.create` cần chứng từ có `doc_ref` (lõi 0005) hoặc thực thể có nhật ký `entity_activities` (lõi 0009). Cả hai đang ghi "chờ" |
| Điều kiện của bước (L1-09) | Workflow lõi đã có: bắt buộc lý do, bắt buộc bằng chứng, không còn mục mở (`no_open_items`), khác người đã làm bước trước (`other_than`) |
| Số còn chờ của phiếu chuyển kho | Tính ở `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts`; chưa có khung nhìn `bizcity_read` cho module đọc |
| Module `tra-cuu` | Chỉ có giao diện, chưa có action, bảng |

## 2. Phạm vi

| Đợt | Nội dung | Ca |
|---|---|---|
| 1 | Loại "thiếu hàng chuyển kho", đủ vòng đời | UAT35, UAT36, UAT37, KT03-C04, KT03-C05, KT07-C08 |
| 2 | Sai lô, chênh giá vốn, nhận chậm, tự duyệt; nhiều phát hiện trong một hồ sơ | KT04-C1 tới KT04-C6 |

Không làm: tự chuyển cấp khi ghế trống (chờ Q-01). Hồ sơ không ghi sổ, không sửa phiếu gốc.

## 3. Dữ liệu (đề xuất)

- Ba bảng trong schema `mod_tra_cuu`: hồ sơ, phát hiện, lịch sử. Lịch sử chỉ thêm, không sửa, không xoá.
- Một chứng từ chỉ có một hồ sơ đang mở (R02), chặn bằng chỉ mục duy nhất.
- Ghế được giao và hạn nằm ở `entity_tasks`, mỗi phát hiện một việc. Module không chép ghế, hạn sang bảng của mình.
- Số còn lệch đọc lại từ chứng từ gốc mỗi lần, không lưu làm nguồn. Lần kiểm lại chỉ lưu số và phiên bản nguồn lúc kiểm để đối chiếu.
- Không đọc được nguồn thì ghi "chưa có nguồn", không coi là 0 (R01).

## 4. Vòng đời

Chưa giao → Đã giao → Đang xử lý → Đã giải trình → Đã kiểm, chờ đóng → Đã đóng. Kiểm lại không đạt thì về Chờ kiểm lại. Mở lại từ Đã đóng.

| Bước | Ai | Điều kiện |
|---|---|---|
| Giao | Kế toán nội bộ, kế toán trưởng | Chọn ghế và hạn. Ghế trống vẫn giao được, hiện "Chờ người nhận" |
| Nhận | Người đang giữ ghế | Hai người cùng nhận thì một người được |
| Giải trình | Người đang giữ ghế | Có nội dung và ít nhất một bằng chứng. Bình luận không tính là giải trình |
| Kiểm lại | Người khác người giải trình (R04) | Đọc lại nguồn: còn lệch thì không đạt |
| Đóng | Kế toán trưởng, khác người kiểm lại (đề xuất, mục 5) | Đủ R03. Thiếu thì từ chối và nêu **đủ** các điều còn thiếu trong một lần |
| Mở lại | Kế toán trưởng | Có lý do. Lịch sử cũ giữ nguyên, lần kiểm lại cũ hết hiệu lực |

Ba dòng tách nhau trên màn: người đang giữ hàng, người thực hiện, người chịu trách nhiệm. Chưa có quyết định thì dòng Chịu trách nhiệm ghi "Chưa kết luận".

## 5. Câu hỏi nghiệp vụ

| Câu hỏi | Đề xuất | Trạng thái |
|---|---|---|
| Người kiểm lại có được tự đóng hồ sơ không? R03 không nói rõ, prototype chặn | Chặn, theo prototype | **Đã chốt 25/12: chặn** (chủ đồng ý). Người đóng phải khác người kiểm lại <!-- [2026-12-25 12:55 PM Johnny Chu - Chu Hoàng Anh] BL-05-L1 — lane 1 trả lời, chủ đồng ý 25/12 --> |

## 6. Yêu cầu gửi lane 1

| Mã | Việc | Vì sao | Trả lời của lane 1 <!-- [2026-12-25 12:55 PM Johnny Chu - Chu Hoàng Anh] BL-05-L1 — lane 1 trả lời, chủ đồng ý 25/12 --> |
|---|---|---|---|
| YC-L1-BL05-1 | Nhận migration lõi 0010, 0030, 0031 (và 0033, 0034 nếu lane 1 thấy cần đi cùng) trên cơ sở dữ liệu kế toán | Chưa có `entity_tasks` thì không giao được cho ghế, không có hạn. Cần cho UAT35 tới UAT37 | **Xong** (open-ketoan #2706, 24/12): CSDL kế toán đã chạy lõi 0010, 0030, 0031, 0033, 0034; có `entity_tasks`, ghế, hạn |
| YC-L1-BL05-2 | Gắn `core.task.*` vào app và chốt gắn việc vào đâu: thực thể hồ sơ của module (cần lõi 0009) hay chứng từ gốc (cần lõi 0005). Lane 4 đề xuất thực thể hồ sơ | `core.task.create` từ chối khi không tìm thấy bản ghi đích | **Gắn vào thực thể hồ sơ** như lane 4 đề xuất. CSDL kế toán chạy thêm lõi 0009 (`entity_activities`, PR BL-05-L1); test `apps/api/test/bl-05-l1-hoat-dong-thuc-the.test.ts` giao việc + ghi chú của lõi trên một thực thể mẫu, CSDL thật. **Lưu ý:** module tên có gạch ngang (`tra-cuu.*`) cần lõi 0035 (open-silk #978, L-250, phát hành từ 0.9.15; hook đã khai sẵn "chạy"). `core.task.*` chưa gắn HTTP trong app: lane 4 gắn trong `modules/tra-cuu/api` ở bước 2 |
| YC-L1-BL05-3 | Trả lời Q-20. Lane 4 đề xuất module giữ dòng phát hiện, mỗi phát hiện một việc của lõi | Workflow lõi nhận số mục còn mở từ nơi gọi, nên module giữ phát hiện là đủ | **Chốt Q-20 (25/12): module giữ dòng phát hiện, mỗi phát hiện một việc của lõi.** Hồ sơ đóng khi phát hiện cuối cùng đóng; workflow lõi nhận số mục còn mở từ module (`no_open_items`) |
| YC-L1-BL05-4 | Duyệt ba bảng ở mục 3 trong `mod_tra_cuu` | Thêm bảng phải qua lane 1 | **Duyệt** ba bảng trong `mod_tra_cuu`: hồ sơ, phát hiện, lịch sử chỉ thêm (trigger chặn sửa / xoá như `entity_activities`); mỗi chứng từ một hồ sơ đang mở bằng chỉ mục duy nhất có điều kiện; mọi bảng có `tenant_id` + RLS FORCE; ghế / hạn chỉ ở `entity_tasks`; số lệch không lưu làm nguồn |
| YC-L1-BL05-5 | Khung nhìn chỉ đọc số còn chờ của phiếu chuyển kho theo dòng, kèm phiên bản nguồn | Kiểm lại phải đọc từ chứng từ gốc; module không đọc thẳng bảng kho | **Lane 4 tự làm** trong tệp đang giữ (dòng BL-04 giữ `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts`): khung nhìn chỉ đọc theo dòng phiếu (số gửi, số nhận, số còn chờ, `version` của phiếu), cùng một hàm tính với màn chuyển kho, có `tenant_id` + RLS. Lane 1 duyệt hợp đồng ở PR đó; thêm bảng / khung nhìn vẫn qua lane 1 |

## 7. Thứ tự làm

1. Luật thuần (vòng đời, điều kiện đóng, lần kiểm hết hiệu lực) kèm test. Không cần bảng, làm được khi chờ lane 1.
2. Bảng và API, sau khi mục 6 có trả lời.
3. Màn danh sách và chi tiết trong TC02. `modules/tra-cuu/web/index.tsx`, `KiemSoatNoiBoPage.tsx`, `trung-tam-kiem-soat.ts` và README của module đang thuộc dòng BL-25: xin nhường riêng khi tới bước này.
4. Thay chữ "chưa có nguồn" của hồ sơ ngoại lệ ở BL-11 và bàn làm việc bằng số thật.

BL-05 chỉ lên ✅ khi UAT35, UAT36, UAT37 đạt trên API thật. Test luật thuần ở bước 1 không mang mã UAT, để scoreboard không tính nhầm là đạt.

## 8. Trạng thái
<!-- [2026-12-24 04:34 PM kiennt] BL-05 — bước 1 xong, chờ lane 1 (đóng góp) -->

- **Bước 1 xong:** luật thuần ở module tra-cuu (tệp ho-so-ngoai-le.ts, ở dev), PR #2641 vào dev ngày 24/12/2026, **chưa lên main**. Test của module 33/33 đạt, trong đó 18 ca của BL-05.
- **Bước 2 tới 4 chưa làm:** chờ lane 1 trả lời mục 6. UAT35, UAT36, UAT37 và KT03-C04, KT03-C05 chưa chạy.
- **Câu hỏi ở mục 5 chưa chốt:** mã đang chặn người kiểm lại tự đóng hồ sơ, theo đề xuất.

<!-- [2026-12-27 01:00 PM Johnny Chu - Chu Hoàng Anh] BL-05-B2 — bước 2 xong, lane 1 làm thay theo lệnh chủ 27/12 -->
- **Bước 2 xong (27/12, lane 1 làm thay):**
  - Bảng `mod_tra_cuu.ho_so`, `phat_hien`, `lich_su` nằm ở migration của module `modules/tra-cuu/migrations/0001_mod_tra_cuu.sql`. Lịch sử chỉ thêm: trigger chặn sửa, xoá, kể cả với quyền CSDL cao nhất.
  - Khung nhìn chỉ đọc `bizcity_read.transfer_pending_lines` ở `db/migrations/0278_doc_con_cho_chuyen_kho.sql`, cùng công thức pendingQty của màn chuyển kho. Test so hai số với nhau trên cùng một phiếu.
  - Bốn action dưới `/api/v1/m/tra-cuu/ho-so`: mở, danh sách, chi tiết, làm một bước.
  - Ghế và hạn nằm ở `entity_tasks` của lõi. Việc mở khi giao. Người giữ ghế đóng việc khi giải trình. Kiểm lại không đạt hoặc mở lại hồ sơ thì ghế nhận việc mới.
  - Test: `apps/api/test/ck-2dau-duyet-nhan-phieu-bu.test.ts`, 5/5 đạt dưới vai trò API `ketoan_app` và dưới siêu người dùng.
  - Người có quyền theo chi nhánh gửi `branchCode` của chi nhánh đang làm việc. Mã này phải trùng chi nhánh của hồ sơ.
- **Còn lại:** bước 3 (màn danh sách, chi tiết trong TC02; tệp web thuộc dòng BL-25) và bước 4 (thay chữ "chưa có nguồn" ở BL-11 và bàn làm việc). Đợt 2 (KT04) chưa làm.

## 9. Lỗ lõi và vá tạm
<!-- [2026-12-27 07:51 PM Johnny Chu - Chu Hoàng Anh] BL-05 — lõi 0.9.17 sửa lỗ 1 (L-252, open-silk #1022): đã gỡ vá; lỗ 2 còn một phần -->
<!-- [2026-12-27 01:00 PM Johnny Chu - Chu Hoàng Anh] BL-05-B2 — hai lỗ lõi gặp khi gắn việc lên thực thể module -->

| Lỗ | Hệ quả | Vá tạm ở app | Bỏ khi |
|---|---|---|---|
| `core.task.*` tìm thực thể theo `storage.table` bằng vai trò API, bỏ qua `storage.module` (lõi đã có `tableOf` / `onTable` nhưng `target()` trong collab không dùng) | Lõi không thấy bảng `mod_tra_cuu.ho_so`, nên không giao được việc lên hồ sơ | Migration của module cấp cho `ketoan_app` quyền đọc đúng hai cột `id`, `tenant_id` (RLS đơn vị vẫn áp); `quaLoi()` trong `api/ho-so.ts` thêm `mod_tra_cuu` vào `search_path` trong lúc gọi lõi rồi trả lại | **Đã gỡ** (27/12): lõi 0.9.17 tìm thực thể qua `storage.module`. Bỏ `quaLoi()`; migration module `0002_bo_quyen_tam_ho_so.sql` thu lại hai quyền của `ketoan_app` |
| `module-sdk` chưa có `defineEntity` và cổng việc (`core.task.*`, ghế đang giữ) | Module viết bằng TypeScript phải import `@bizcity/platform/entity/*`, trái luật "chỉ `@bizcity/module-sdk`" của AGENTS.md module | `api/ho-so.ts` import `@bizcity/platform/entity/{entity,collab,task-seat}` và gọi handler của lõi trong cùng giao dịch | **Còn một phần**: SDK 0.9.17 đã có `defineEntity`, `field` (đã chuyển sang SDK); `getEntity`, `taskCreateAction` / `taskCompleteAction`, `seatsHeld` vẫn import từ `@bizcity/platform/entity/*` tới khi SDK có cổng việc |
