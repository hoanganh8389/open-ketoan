<!-- [2026-12-24 04:03 PM kiennt] BL-05 — thiết kế hồ sơ ngoại lệ (lane 4) và yêu cầu cho lane 1 (đóng góp) -->
# BL-05 — Hồ sơ ngoại lệ: giao, nhận, giải trình, kiểm lại, đóng, mở lại

Việc: [BACKLOG BL-05](BACKLOG.md). Đặc tả: [M05](van-hanh-chuoi.md) (FR35 tới FR37, R01 tới R05), [KT-04 một hồ sơ nhiều phát hiện](BO-SUNG-KIEM-SOAT.md). Người làm: lane 4. **Trạng thái: đề xuất**, chờ lane 1 trả lời mục 6.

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
| Người kiểm lại có được tự đóng hồ sơ không? R03 không nói rõ, prototype chặn | Chặn, theo prototype | Chưa chốt |

## 6. Yêu cầu gửi lane 1

| Mã | Việc | Vì sao |
|---|---|---|
| YC-L1-BL05-1 | Nhận migration lõi 0010, 0030, 0031 (và 0033, 0034 nếu lane 1 thấy cần đi cùng) trên cơ sở dữ liệu kế toán | Chưa có `entity_tasks` thì không giao được cho ghế, không có hạn. Cần cho UAT35 tới UAT37 |
| YC-L1-BL05-2 | Gắn `core.task.*` vào app và chốt gắn việc vào đâu: thực thể hồ sơ của module (cần lõi 0009) hay chứng từ gốc (cần lõi 0005). Lane 4 đề xuất thực thể hồ sơ | `core.task.create` từ chối khi không tìm thấy bản ghi đích |
| YC-L1-BL05-3 | Trả lời Q-20. Lane 4 đề xuất module giữ dòng phát hiện, mỗi phát hiện một việc của lõi | Workflow lõi nhận số mục còn mở từ nơi gọi, nên module giữ phát hiện là đủ |
| YC-L1-BL05-4 | Duyệt ba bảng ở mục 3 trong `mod_tra_cuu` | Thêm bảng phải qua lane 1 |
| YC-L1-BL05-5 | Khung nhìn chỉ đọc số còn chờ của phiếu chuyển kho theo dòng, kèm phiên bản nguồn | Kiểm lại phải đọc từ chứng từ gốc; module không đọc thẳng bảng kho |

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
