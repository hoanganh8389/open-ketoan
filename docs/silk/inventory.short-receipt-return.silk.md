---
silk: bizcity_silk_thread@1
id: inventory.short-receipt-return
title: Nhận thiếu nhiều lần, trả hàng đã nhận và biên bản chênh lệch
intent: Bên nhận ghi đúng số thực nhận, nhận được nhiều lần; phần chưa về tiếp tục chờ hoặc đóng bằng biên bản; chỉ hàng đã nhận rồi gửi lại mới lập phiếu trả.
keywords: [nhận thiếu, nhận nhiều lần, nhận một phần, nhận tiếp, tự lập trả, phiếu trả, trả hàng đã nhận, chuyển trả, biên bản, chênh lệch, hàng đang chuyển, short receipt, partial receipt, return transfer]
version: 0.2.0
language: vi
repo: hoanganh8389/open-ketoan
commit: 08ce6714f7f9c00a0401006b814df609d9685fb7
updated: 2026-12-20
origin: retrospective
spec: decided
implementation: implemented
verification: reported
acceptance: pending
sharing: library
consent_ref: [docs/silk/CONSENT.md]
requires: [inventory.stock-transfer]
---

<!-- [2026-12-13 05:05 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — Silk nháp trích từ tài liệu và mã hiện hữu (Golden Case 1); chưa được người nghiệp vụ duyệt. -->
<!-- [2026-12-13 10:01 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — chia sẻ vào Open Library theo docs/silk/CONSENT.md -->
<!-- [2026-12-15 11:09 PM Johnny Chu - Chu Hoàng Anh] MAT-16d — ghim lại b68e8fe61: tệp nguồn đổi nhưng không chạm quy tắc nào (silk reconcile) -->
<!-- [2026-12-19 11:53 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — EVOLVE theo ADR-0040 D048-8 (A1): R01–R05 viết lại theo mã hiện hành, câu cũ chuyển xuống Lịch sử; thêm R06–R09 -->

# Silk — Nhận thiếu, trả hàng đã nhận và biên bản chênh lệch

> Cần tài liệu nghiệp vụ, flow hay mockup cho yêu cầu mới trên Silk này? Đó là **bản tiếp theo**, viết theo khuôn 20 mục: https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/skills/business-specification/KHUON.md

> Bản nháp. Trạng thái lấy theo tài liệu tại commit ghim; đợt trích này không chạy lại test.

## Ý định

Tồn kho nhận luôn bằng số hàng thật đã vào kho. Phần chưa về nhìn thấy được là "còn chờ", không biến thành phiếu trả. Hàng **chưa về** và hàng **đã nhập rồi gửi trả** là hai việc khác nhau.

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Mỗi lần nhận chỉ tăng tồn đúng số thực nhận. Phần chưa về tiếp tục chờ (phiếu *Đang nhận*); phần mềm **không** tự lập phiếu trả | `docs/adr/ADR-0040-document-framework-lean.md` · `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#receiveTransfer` · `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#ghiLan` |
| R02 | Lô nhận lấy theo thứ tự lô đầu xuất đã xuất, bỏ phần các lần trước đã nhận. Lô của phiếu trả chỉ lấy trong các lô đã vào kho nhận, lô xuất sau cùng trả trước | `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#postNhan` · `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#lapPhieuTra` |
| R03 | Số nhận mỗi dòng không vượt số còn chờ (xuất − đã nhận − đã lập biên bản); dòng không gửi = nhận đủ phần còn chờ. Hai yêu cầu cùng nhận phần cuối: chỉ một lần có hiệu lực | `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#receiveTransfer` · `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#soDaXuLy` |
| R04 | Bỏ nhận chỉ bỏ **lần cuối** (lần nhận hoặc biên bản), giữ các lần trước. Phiếu trả còn nháp thì huỷ theo; phiếu trả đã xuất thì chặn. Khi bỏ biên bản thì không đụng phiếu trả | `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#unreceiveTransfer` · `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#huyPhieuTraNhap` |
| R05 | Danh sách lệch chỉ đọc. Phiếu xuất quá N ngày còn chờ nhận thì cảnh báo `TRANSFER_IN_TRANSIT_STALE`, không chặn khoá kỳ | `docs/nghiem-thu/kho/NT-KHO-015-van-hanh-kho.md` · `docs/phases/PHASE-048-DOCUMENT-FRAMEWORK-LEAN/17-THIET-KE-W3-W4.md` |
| R06 | Trả hàng **đã nhận**: người có quyền nhận (từ #2111) lập phiếu trả nháp từ phiếu gốc. Số trả mỗi dòng ≤ đã nhận − các phiếu trả còn hiệu lực; phiếu trả nối về phiếu gốc (`return_of_id`) | `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#returnTransfer` |
| R07 | Phần chờ xác định không về thì lập biên bản chênh lệch, số mỗi dòng ≤ số còn chờ. "Bên xuất giao thiếu" và "hàng quay về kho xuất": ghi lại đầu xuất, trừ phần biên bản. "Mất trên đường", "quy trách nhiệm", "hao hụt định mức": nhận vào rồi giảm cùng ngày theo Mục đích xuất, bắt buộc chọn | `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#settleTransfer` · `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#postOutTheoBienBan` |
| R08 | Nhận, bỏ nhận, từ chối, lập phiếu trả, lập biên bản là việc của **bên nhận**: khi đơn vị bật giới hạn theo chi nhánh, bên xuất không làm thay được | `apps/api/src/modules/access/quyen-chi-nhanh.ts#LENH_BEN_NHAN` |
| R09 | Phiếu cũ giữ nguyên, không xoá hay ghi lại phiếu trả đã sinh. Nhận diện theo dữ liệu: phiếu gốc *Đã nhận* mà `receipts` rỗng là nhận trước migration 0256, đọc như một lần nhận theo `receivedQty` | `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts#dsLan` · `db/migrations/0256_chuyen_kho_nhan_nhieu_lan.sql` |

> Phiếu cũ: không dùng ngày ký ADR hay câu diễn giải "Trả phần nhận thiếu…" làm căn cứ phân loại (phiếu trả lập tay nay vẫn mang câu đó). Không đủ dữ liệu thì ghi "chưa xác định" và đối chiếu chứng từ.

## Ví dụ

| Hành động | Tồn tăng ở kho nhận | Còn chờ | Kết quả |
|---|---:|---:|---|
| Xuất 100 | 0 | 100 | chưa nhập trước |
| Nhận 60 | 60 | 40 | không sinh phiếu trả |
| Nhận tiếp 38 | 98 | 2 | hai lần nhận riêng |
| Bỏ lần 38 | 60 | 40 | giữ lần đầu |
| Hai yêu cầu cùng nhận nốt 40 | 100 | 0 | một yêu cầu thành công, một bị từ chối |

## Bản đồ hiện thực

- `apps/api/src/phan-he/kho/phieu-chuyen-kho.ts`, `db/migrations/0256_chuyen_kho_nhan_nhieu_lan.sql`, `db/migrations/0228_chuyen_kho_tra_nhan_thieu.sql` (cột `return_of_id`)
- `apps/web/src/phan-he/kho/chuyen-kho/NhanHangModal.tsx` · `apps/web/src/phan-he/kho/chuyen-kho/BienBanModal.tsx`
- Hướng dẫn: `docs/huong-dan/kho-phieu-chuyen-kho.md`

## Test

`apps/api/test/ck-2dau-duyet-nhan-phieu-bu.test.ts` (A6, T06, T07) · `apps/api/test/ck-2dau-duyet-nhan-phieu-bu.test.ts` (biên bản) · `apps/api/test/ck-2dau-duyet-nhan-phieu-bu.test.ts` (phiếu trả lập tay) · `apps/api/test/phieu-chuyen-kho.test.ts` · `apps/api/test/kho01-pham-vi-theo-phia.test.ts` (H3, H8, H9)

## Bằng chứng

Chạy lại 19/12/2026 ở mã `0fcba4fde`, CSDL test mới, từ `apps/api`: W4 4/4, W4b 5/5, NT-KHO-014 3/3, phiếu chuyển kho 9/9, phạm vi theo phía 13/13 (H4 là lỗi kỳ vọng, xem `inventory.stock-transfer`). Chưa có lượt ghi sổ bằng chứng (`run_id`) nên giữ mức `reported`. NT-KHO-015 chưa điền kết quả chạy.

## Nghiệm thu

D048-8 (A1): chủ dự án chốt 19/12/2026 — đó là duyệt quy tắc, chưa phải nghiệm thu. NT-KHO-014 (đã bị thay) và NT-KHO-015 còn "Chờ nghiệm thu".

## Lịch sử

- 2026-12-19: 0.2.0, D048-8 (A1) thay cách nhận thiếu, hoanganh8389/open-ketoan#2050 (W4a), #2062 (biên bản), #2055 và #2086 (phía bên nhận) — hồi cứu (retrospective), không tính là bằng chứng native. #2050 và #2062 đã khai NO-OP nên sợi bị lỗi thời từ lúc #2050 vào main tới bản này.
- **Bị thay** (0.1.0, theo NT-KHO-014, chỉ còn đúng cho phiếu nhận trước 0256):
  - R01 cũ: bên nhận ghi **đủ** số trên phiếu; phần thiếu tự thành phiếu trả nháp B→A. Thay bằng R01, R06.
  - R03 cũ: thiếu thêm thì thêm phiếu trả nháp; nhận quá số đang giữ bị từ chối. Thay bằng R03.
  - R04 cũ: bỏ nhận là bỏ cả phần nhận của phiếu. Thay bằng R04 (bỏ lần cuối).

## Mâu thuẫn chưa giải

- Chú thích đầu tệp mã còn câu "BIÊN BẢN CHÊNH LỆCH = xác nhận nhận lại" và đoạn NT-KHO-014 cạnh đoạn D048-8; theo mã thì D048-8 thắng.
- Phiếu nhận thiếu trước NT-KHO-014 có thể ở trạng thái *Đã nhận* mà vẫn còn số chờ: mã cho nhận tiếp (`receiveTransfer`) nhưng không cho lập biên bản (`settleTransfer` đòi *Đã xuất* / *Đang nhận*). Đọc mã thấy, chưa chạy thử trên dữ liệu cũ.

## Ghi công

Theo phiếu: kiennt, yêu cầu Phòng kế toán (NT-KHO-014, cách chia lô của phiếu trả vẫn dùng). D048-8: Johnny Chu chốt.

## Nguồn

`docs/adr/ADR-0040-document-framework-lean.md` · `docs/phases/PHASE-048-DOCUMENT-FRAMEWORK-LEAN/17-THIET-KE-W3-W4.md` · `docs/nghiem-thu/kho/NT-KHO-014-tra-phan-nhan-thieu.md`
