---
silk: bizcity_silk_thread@1
id: inventory.transfer-request
title: Đề nghị điều chuyển hàng hoá (KHO04)
intent: Cửa hàng đề nghị chuyển hàng giữa chi nhánh, được duyệt rồi mới lập phiếu chuyển kho.
keywords: [điều chuyển, đề nghị, chi nhánh, KHO04, transfer request, stock request]
version: 0.2.0
language: vi
repo: hoanganh8389/open-ketoan
commit: d1f40e738757ced33116383efb16f7caea370836
updated: 2026-12-19
origin: retrospective
spec: mixed
implementation: implemented
verification: reported
acceptance: mixed
sharing: library
consent_ref: [docs/silk/CONSENT.md]
contributors: [gh:H-Joyy]
related: [inventory.stock-transfer, catalog.item-identity]
---

<!-- [2026-12-13 05:05 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — Silk nháp trích từ tài liệu và mã hiện hữu (Golden Case 1); chưa được người nghiệp vụ duyệt. -->
<!-- [2026-12-13 07:44 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — thêm loại quy tắc để nạp dần -->
<!-- [2026-12-13 10:01 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — chia sẻ vào Open Library theo docs/silk/CONSENT.md -->
<!-- [2026-12-15 11:09 PM Johnny Chu - Chu Hoàng Anh] MAT-16d — ghim lại b68e8fe61: tệp nguồn đổi nhưng không chạm quy tắc nào (silk reconcile) -->
<!-- [2026-12-19 03:31 PM Johnny Chu - Chu Hoàng Anh] SCG-7 — (open-silk PHASE-009 UIU-05c) hồi cứu R08, R09 từ NT-BH-131 (#1974), ghi công H-Joyy; không tính bằng chứng native (UIU-05b) -->

# Silk — Đề nghị điều chuyển hàng hoá (KHO04)

> Cần tài liệu nghiệp vụ, flow hay mockup cho yêu cầu mới trên Silk này? Đó là **bản tiếp theo**, viết theo khuôn 20 mục: https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/skills/business-specification/KHUON.md

> Bản nháp. Trạng thái lấy theo tài liệu tại commit ghim; đợt trích này không chạy lại test.

## Ý định

Cửa hàng thừa hoặc chậm bán lập đề nghị chuyển cho chi nhánh cấp trên hoặc cùng cấp. KHO04 giữ đề nghị; KHO01 giữ phiếu chuyển kho. Module KHO04 không tự ghi kho hay bút toán.

## Quy tắc hiện hành

| ID | Loại | Quy tắc | Nguồn |
|---|---|---|---|
| R01 | policy | Chi nhánh nhận là cha và anh em theo cây tổ chức DM16, bỏ chính mình và đơn vị ngừng | `docs/nghiem-thu/ban-hang/NT-BH-080-chi-nhanh-nhan-theo-co-cau.md` · `modules/de-nghi-dieu-chuyen/api/domain/rules.ts#receiveCandidates` |
| R02 | invariant | Bỏ dòng thiếu mã hoặc số lượng ≤ 0; chặn mã lạ / ngừng dùng, hạn sai, vượt tồn, không còn dòng | `docs/nghiem-thu/ban-hang/NT-BH-056-de-nghi-dieu-chuyen.md` · `modules/de-nghi-dieu-chuyen/api/domain/rules.ts#checkLines` |
| R03 | policy | Chỉ sửa / huỷ khi Chờ duyệt; người không có quyền duyệt chỉ xử lý đề nghị chi nhánh mình trong ngày | `modules/de-nghi-dieu-chuyen/api/domain/rules.ts#canChange` |
| R04 | decision | Duyệt tách khỏi xuất kho: phiếu KHO01 được tạo ở trạng thái nháp; cần quyền kho:transfer-create | `docs/nghiem-thu/kho/NT-KHO-013-de-nghi-duyet-roi-lap-chuyen-kho.md` · `modules/de-nghi-dieu-chuyen/api/service.ts#duyetDeNghi` |
| R05 | policy | Shop nhận có quyền riêng để duyệt hoặc từ chối | `docs/nghiem-thu/ban-hang/NT-BH-107-duyet-de-nghi-shop-nhan.md` · `modules/de-nghi-dieu-chuyen/api/actions/phieu-approve-nhan.ts` · `modules/de-nghi-dieu-chuyen/api/actions/phieu-reject-nhan.ts` |
| R06 | policy | Từ chối cần lý do; được từ chối khi Chờ duyệt hoặc Đã duyệt | `docs/nghiem-thu/kho/NT-KHO-013-de-nghi-duyet-roi-lap-chuyen-kho.md` · `modules/de-nghi-dieu-chuyen/api/service.ts#reject` |
| R07 | policy | Tồn của chi nhánh gửi chỉ trả cho người thuộc chi nhánh gửi hoặc không giới hạn phạm vi (phạm vi đã nêu: API đọc) | `docs/nghiem-thu/ban-hang/NT-BH-093-ton-kho-chua-phan-kho.md` · `modules/de-nghi-dieu-chuyen/api/domain/rules.ts#stripSenderStock` |
| R08 | policy | Dòng không chọn lô để trống lô và bỏ hạn dùng gõ tay; khi ghi phiếu KHO01, sổ tự lấy lô hạn gần trước (xem `inventory.fefo-picking`) | `modules/de-nghi-dieu-chuyen/api/service.ts#kiemLo` |
| R09 | invariant | Lô đã chọn phải còn tồn ở kho xuất mặc định cùng mã hàng, không thì chặn lưu (DNDC_LOT_UNKNOWN); hạn dùng lấy theo lô; các dòng cùng lô không vượt tồn lô (DNDC_LOT_OVER); danh sách chọn lô chỉ hiện lô còn tồn, hạn gần trước | `modules/de-nghi-dieu-chuyen/api/service.ts#kiemLo` · `modules/de-nghi-dieu-chuyen/api/service.ts#loHang` |

## Luồng

`pending → approved → converted`; `pending → cancelled`; `rejected` từ `pending` hoặc `approved`. `approved` chưa phải đã xuất kho. KHO01 đi luồng riêng.

## Bản đồ hiện thực

- Module: `modules/de-nghi-dieu-chuyen/`, migration `modules/de-nghi-dieu-chuyen/migrations/0001_mod_de_nghi_dieu_chuyen.sql`, `modules/de-nghi-dieu-chuyen/migrations/0002_kho_nhap_va_da_duyet.sql`
- Màn đang chạy: `apps/web/src/phan-he/kho/de-nghi/`, gắn ở `apps/web/src/phan-he/sdk-routes.tsx`
- Màn cũ của module còn trong cây: `modules/de-nghi-dieu-chuyen/web/`

## Năng lực framework

Khai ở `modules/de-nghi-dieu-chuyen/bizcity.module.json`. Không tạo sổ kho hay sổ cái riêng khi dùng lại.

## Test

`modules/de-nghi-dieu-chuyen/test/rules.test.ts` · `apps/api/test/nt-bh-056-de-nghi-dieu-chuyen.test.ts` · `apps/api/test/nt-bh-093-ton-kho-chua-phan-kho.test.ts` · `apps/api/test/nt-bh-107-duyet-de-nghi-shop-nhan.test.ts` · `apps/api/test/nt-bh-116-dieu-chuyen-cho-don-tam.test.ts`

## Bằng chứng

`docs/nghiem-thu/kho/NT-KHO-013-de-nghi-duyet-roi-lap-chuyen-kho.md` ghi (10/12/2026): NT-BH-056 8/8, NT-BH-093 8/8, phiếu chuyển kho 9/9, hợp đồng SDK 60/60, rules 8/8; selfcheck còn 8 không đạt như nhánh dev. Đây là số tài liệu ghi, chưa chạy lại.

## Nghiệm thu

NT-BH-056, 080, 083: "Đã chốt". NT-BH-093, NT-KHO-012, 013: "Chờ nghiệm thu". NT-BH-107: "Chờ chốt". NT-BH-116: "Đang làm".

## Lịch sử

- 19/12/2026: 0.2.0, thêm R08, R09 (lô trên đề nghị điều chuyển) — hồi cứu (retrospective) từ NT-BH-131, hoanganh8389/open-ketoan#1974@4acfd5630a61db01fdaeb3ca00625cb950792c93; không tính là bằng chứng native (UIU-05b). Ghim lại `d1f40e738`.
- 28/11/2026 NT-BH-056: duyệt sinh phiếu xuất ngay (đã bị thay).
- 02/12 NT-BH-080: chi nhánh nhận theo cơ cấu.
- 04/12 NT-BH-093: giới hạn dữ liệu tồn.
- 10/12 NT-KHO-013: **thay** "xuất ngay" bằng duyệt riêng rồi phiếu nháp.
- 10/12 NT-BH-107: shop nhận duyệt.
- 11/12 `docs/nghiem-thu/ban-hang/NT-BH-116-dieu-chuyen-cho-don-tam.md`: gợi ý chuyển hàng cho đơn tạm; chuyển xuống shop con đi thẳng KHO01.

## Mâu thuẫn chưa giải

- NT-BH-056 vẫn ghi "Đã chốt" với luật xuất ngay, trong khi NT-KHO-013 (chưa nghiệm thu) đã đổi mã.
- NT-BH-056 không đưa đề nghị vào sổ chứng từ chung; `docs/rules/RULE-DOCUMENT-CONTINUITY.md` yêu cầu mọi chứng từ nghiệp vụ phải vào.
- Theo NT-BH-107, màn KHO04 chưa có nút duyệt của shop nhận.

## Dùng lại

Giữ R01–R07 và luồng trạng thái. Tạo phiếu chuyển kho qua KHO01 ở dạng nháp; không tự xuất. Kiểm lại quyền, phạm vi tồn, gửi lặp, và tồn không đổi ở giai đoạn nháp.

## Ghi công

Theo phiếu: yêu cầu từ Bán hàng / Kho (Hoàng), phiếu NT-BH do Võ Hoàng (gh:H-Joyy; R08, R09 từ NT-BH-131, #1974); NT-KHO-012, 013 do kiennt, yêu cầu Phòng kế toán.

## Nguồn

`docs/nghiem-thu/ban-hang/NT-BH-083-kho04-bo-cuc-bh16-bieu-do.md` · `docs/nghiem-thu/kho/NT-KHO-012-kho04-giao-dien-khung.md` · các phiếu dẫn ở trên.
