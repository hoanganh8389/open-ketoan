# Phiếu ký đối soát số liệu fixture S045-4
<!-- [2026-12-10 11:52 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-4: phiếu để người ký đối soát (Q045-2) xác nhận số mong đợi của bảy lát fixture -->

> **Bỏ qua bước ký** <!-- [2026-12-11 08:08 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-4 -->: chủ dự án 2026-12-11: "bỏ qua việc của Thủy … bypass". Số mong đợi vẫn tính tay theo mục `derivation`; test `apps/api/test/s045-4-fixture.test.ts` vẫn chặn tái phát. Phiếu này giữ lại để tra khi cần; không còn chặn G4 / NT-UAR-3.

**Người ký:** Nguyễn Văn Thủy (Q045-2). **Người lập số:** lane R (chủ dự án giao 10/12).

**Cần Thủy làm gì.** Với từng lát dưới đây, đọc mục `derivation` (cách tính) và `expected` (số mong đợi) trong tệp fixture, rồi ghi vào cột "Kết luận": **Đúng**, hoặc **Sai** kèm số đúng và căn cứ. Số trong tệp được tính tay theo quy tắc hạch toán, không lấy từ kết quả chạy phần mềm; phần mềm đang cho ra đúng các số này trên cả hai đường chạy (cũ và UAR). Nếu số tính tay sai nghiệp vụ thì cả tệp lẫn phần mềm cùng phải sửa, nên phần cần Thủy xem là **nghiệp vụ có đúng không**, không phải phần mềm có chạy không.

Dữ liệu trong mọi lát là dữ liệu giả, tháng 10/2026.

| Lát | Tệp | Nghiệp vụ | Số chính cần xác nhận | Kết luận | Ngày |
|---|---|---|---|---|---|
| 1 | `s045-4-thang-10.json` | Một chi nhánh: mua chịu hai lần, bán thu tiền mặt, bán ghi nợ, thu nợ, trả NCC, khách trả lại 1 hộp, tính giá vốn bình quân tháng | Giá vốn 73.000 / hộp; tồn 16 hộp = 1.168.000; 1311 Nợ 116.000 (KH-B); 3312 Có 1.276.800; 6321 Nợ 292.000; hàng trả lại nhập theo giá vốn tháng bán | | |
| 2 | `s045-4-thang-10-ket-chuyen.json` | Kết chuyển tháng 10, khoá kỳ | Nợ 51111 / Có 52131 100.000; Nợ 51111 / Có 911 400.000; Nợ 911 / Có 6321 292.000; Nợ 911 / Có 4212 108.000; sau khoá kỳ phiếu ngày 25/10 bị từ chối | | |
| 3 | `s045-4-thang-10-huy.json` | Huỷ phiếu chi trả NCC 300.000 | Một bút toán đảo trỏ về bút toán gốc; 1111 = 316.000; 3312 Có 1.576.800 (NCC-A 756.000) | | |
| 4 | `s045-4-hai-chi-nhanh.json` | Hai chi nhánh, hai nhóm tính giá, chuyển kho 8 hộp | Nhóm nhận định giá theo nhóm gửi (73.000); tồn CN01 8 hộp = 584.000, CN02 5 hộp = 365.000; giá vốn CN01 292.000, CN02 219.000; 1579 và 13681 về 0 | | |
| 5 | `s045-4-doi-tru.json` | Đối trừ công nợ tự động theo đối tượng | KH-B còn Nợ 116.000; NCC-A còn Có 456.000; NCC-B còn Có 820.800; phần còn lại = số dư công nợ theo đối tượng | | |
| 6 | `s045-4-nhieu-thue-suat.json` | Một hoá đơn bốn thuế suất (8 %, 10 %, 5 %, không chịu thuế) | Thuế đầu ra 51.000 (16.000 + 30.000 + 5.000); thuế đầu vào 45.200 (11.200 + 30.000 + 4.000) | | |
| 7 | `s045-4-lo-han-dung.json` | Hai lô khác hạn dùng, bán không ghi lô, khách trả lại | Bán 12: lấy lô hạn gần nhất trước (B02 hết 10, rồi A01 2); trả lại 3 về lô B02; tồn A01 8, B02 3 | | |
| 8 | `s045-4-tai-san.json` | Mua TSCĐ 36.000.000 (36 tháng, dùng từ 11/10/2026) và CCDC 3.000.000 (3 tháng, từ 01/10/2026); trích tháng 10/2026 … 1/2027 <!-- [2026-12-11 06:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-4 lát 8 --> | Khấu hao tháng 10 = 1.000.000 × 21/31 = 677.419; tháng 11, 12, 1 mỗi tháng 1.000.000 ⇒ 2141 Có 3.677.419; tháng cuối 10/2029 = 322.581; CCDC 1.000.000 × 3 ⇒ 24218 về 0; 6424 Nợ 6.677.419 | | |

## Câu hỏi kèm theo

1. Hàng khách trả lại nhập kho theo giá vốn của tháng bán (lát 1) — đúng chính sách chưa?
2. Hàng trả lại không ghi lô thì về lô hạn gần nhất đã xuất của phiếu gốc (lát 7) — đúng chưa?
3. Chuyển kho giữa hai nhóm tính giá: nhóm nhận lấy giá của nhóm gửi (lát 4) — đúng chưa?
4. Kết chuyển không gồm khấu trừ thuế GTGT (Nợ 33311 / Có 1331) và thuế TNDN (lát 2) — hai việc đó làm bằng phiếu tay; có cần đưa vào fixture không?
5. Chưa có lát cho: dịch vụ, nguyên vật liệu, serial hàng hoá (app chưa có bảng). Thủy muốn ưu tiên lát nào, có kịch bản thật (đã ẩn danh) nào nên đưa vào? <!-- [2026-12-11 06:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-4 lát 8: TSCĐ, CCDC đã có ở lát 8 -->
6. Lát 8: tháng đầu khấu hao tính theo số ngày dùng (21/31), làm tròn đồng, tháng cuối nhận phần còn lại — đúng cách Thủy làm sổ chưa? Đơn vị nào trích tròn tháng (bắt đầu từ tháng sau) thì cần thêm lát với cách "đều theo tháng".

## Sau khi ký

Người lập số đổi `status` trong từng tệp fixture từ "CHỜ KÝ" sang "ĐÃ KÝ — <ngày>", ghi kết quả vào mục "Cần hỏi Thủy" của checklist PHASE-045. Lát nào Thủy kết luận Sai: sửa số mong đợi theo căn cứ Thủy nêu; nếu phần mềm khi đó lệch số mới thì mở lỗi nghiệp vụ, không sửa số cho khớp phần mềm.

Test chạy các lát: `apps/api/test/s045-4-fixture.test.ts` (đường cũ: `npx vitest run test/s045-4-fixture.test.ts`; UAR: thêm `--config vitest.uar.config.ts`).
