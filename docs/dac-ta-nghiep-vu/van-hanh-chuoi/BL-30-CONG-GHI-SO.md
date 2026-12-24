<!-- [2026-12-24 01:56 PM Johnny Chu - Chu Hoàng Anh] BL-30 — chốt thiết kế cổng ghi sổ Store Day ở Accounting Kernel (RULE-FLOW §3: chạm cửa nạp → PR tài liệu trước PR mã) -->
# BL-30 · Cổng ghi sổ Store Day ở Accounting Kernel

Lane 1. Chốt thiết kế **trước** khi viết mã, vì việc này chạm cửa nạp Kernel (RULE-FLOW §3). Đo trên `main` `e7ff4d93e` (24/12/2026, lõi 0.9.11).

Nguyên tắc đã chốt (chủ dự án, 24/12):
- Chứng từ POS tới kế toán **ngay**, nằm ở ACC14 ở trạng thái chờ ghi sổ. Bán hàng, kho, công nợ vận hành và báo cáo quản trị vẫn realtime.
- Chứng từ thuộc phạm vi Store Day **chỉ ghi sổ sau khi** ngày đã được kiểm, đóng, khoá phiên bản và có lần chuyển sổ hợp lệ.
- Chỉ Accounting Kernel ghi sổ cái. Không chặn bằng giao diện.
- Kế thừa: mô hình BL-30 (`store-day.ts`), hợp đồng `store-day@0-nhap`, cửa nạp `postDocumentIn`, BL-03 (`collectionId`), khoá kỳ ACC2, nhật ký định khoản. Không dựng cơ chế chốt ngày thứ ba.

## 1. Hiện trạng đo được

Mọi đường ghi sổ chứng từ nghiệp vụ đi qua **một hàm**: `postDocumentInner` trong `packages/kernel/src/modules/documents/document.service.ts`. Không đường nào gọi `postingService.post` trực tiếp (chỉ một chỗ gọi).

| # | Đường ghi | Vào Kernel qua | Hiện có kiểm Store Day? |
|---|---|---|---|
| G1 | ACC14 ghi một / nhiều chứng từ (`core.document.post-many`) | `postManyIn` → `postDocumentIn(post, force)` | Không |
| G2 | Tự ghi theo chế độ loại chứng từ (`auto`) khi nhận qua API | `ingest` → `postDocumentIn()` | Không |
| G3 | API trực tiếp `POST /api/v1/documents`, `/documents/batch` (khoá API, app ngoài) | `ingest` / `ingestBatch` | Không |
| G4 | Module gọi `ctx.port(LEDGER).submit` (POS, phiếu bán…) và `core.document.submit` | `submitDocumentIn` | Không. Hàng chờ `mod_pos.cho_ghi_so` ở **lớp POS**; Kernel không biết |
| G5 | POS chốt ngày (`chotNgay`) nộp hàng chờ | `L.submit` | Gộp **đóng + ghi** trong một thao tác; coi `pending` là `da-ghi` (Lane 2 đang sửa) |
| G6 | POS ghi ngay: đơn ghi nợ, thu nợ, bill đến muộn sau chốt, cửa hàng ngoại lệ | `L.submit` | Không (luật cố định ở docs/68) |
| G7 | Xác nhận đã nhận tiền (định khoản lại) | `confirmReceiptIn` → `postManyIn(repost)` | Không |
| G8 | Sửa ở bể chờ (`intake/repair.ts`) | `submitDocumentIn` | Không |
| G9 | Phiếu kho, kiểm kê, mua hàng, chuyển tiền nội bộ, trợ lý | `postDocumentIn` | Không (ngoài phạm vi POS) |
| G10 | Xem trước / định khoản thử (giao dịch huỷ) | `postDocumentIn(post, force)` | Không cần (không lưu) |
| G11 | Huỷ, bỏ định khoản | `cancelIn` / `unpostIn` | Không ghi bút toán mới; đảo bút toán |

Kết luận: chèn kiểm ở POS (`ghi-so.ts`) không đủ, vì G1–G3, G7, G8 đi vòng được. **Cổng phải nằm trong `postDocumentInner`**, ngay trước bước định khoản, sau bước lưu chứng từ.

## 2. Trạng thái tách nhau

Không gộp thành một cờ. `pending`, `closed`, `received`, `unchanged` không bao giờ được hiểu là `posted`.

| Bước | Đối tượng | Trạng thái | Nguồn sự thật |
|---|---|---|---|
| Đã nhận chứng từ | chứng từ | `pending` + mã giữ `SD-HOLD` | `accounting_events` |
| Đã chốt Store Day | ngày | `da-dong`, `rev`, chưa cần kiểm lại | bảng ngày (mục 4) |
| Được phép chuyển | lần chuyển | `duoc-phep` | bảng lần chuyển |
| Đang ghi | lần chuyển | `dang-ghi` | bảng lần chuyển |
| Đã ghi đủ | lần chuyển | `da-ghi-du` khi **mọi** chứng từ thuộc lần chuyển là `posted` đúng phiên bản; thiếu một là `ghi-mot-phan` | bảng lần chuyển + `accounting_events` |
| Đã đối soát | lần chuyển | `doi_soat_luc` có giá trị khi số chứng từ, số bút toán và tổng tiền khớp | phép đối soát sau ghi |

## 3. Cổng (Kernel Posting Gate)

Một hàm `storeDayGate` trong thư mục Kernel mới `store-day` (đề xuất, chưa tách: `packages/kernel/src/modules/store-day/`). `postDocumentInner` gọi nó **một lần**, trước bước định khoản.

**Phạm vi.** Chứng từ thuộc phạm vi khi đơn vị bật phạm vi nghiêm cho chi nhánh đó, và `docKey` mang tiền tố nguồn trong phạm vi (mặc định `pos:`). Không có dòng phạm vi ⇒ cổng không làm gì. **Mặc định: tắt cho mọi đơn vị**, nên không đổi hành vi hiện hành.

**Ngày kinh doanh** = phần ngày của `docDate` mà nguồn gửi. Mốc cắt ngày theo chi nhánh (chủ chốt 21/12) do nguồn áp khi lập chứng từ (L1-C18). Kernel không tự suy từ đồng hồ máy chủ.

| Chứng từ trong phạm vi, khi | Cách gọi | Kết quả của cổng | Sổ cái |
|---|---|---|---|
| Không có lần chuyển hợp lệ | nhận (G2, G3, G4, G6, G8) | giữ `pending`, `error_code = SD-HOLD`, lý do | không đổi |
| Không có lần chuyển hợp lệ | ghi (G1, G5, G7, gọi thẳng `post`) | từ chối `STORE_DAY_TRANSFER_REQUIRED` (409), đủ `code / message / hint / help_code` | không đổi |
| Ngày đã đóng, chứng từ mới hoặc phiên bản mới tới | nhận | giữ `pending`; ngày chuyển sang **cần kiểm lại** (thêm lần kiểm, giữ lần cũ, U30-05); lần chuyển chưa xong bị dừng | không đổi |
| Có lần chuyển, nhưng phiên bản chứng từ khác phiên bản đã khoá | ghi | từ chối `STORE_DAY_VERSION_STALE` | không đổi |
| Có lần chuyển, nhưng ngày đã mở lại / cần kiểm lại / `rev` lệch | ghi | từ chối `STORE_DAY_DECISION_STALE` | không đổi |
| Có lần chuyển hợp lệ, đúng tenant × chi nhánh × ngày × phiên bản | ghi | cho qua; trong **cùng giao dịch** đánh dấu chứng từ đã ghi thuộc lần chuyển | ghi một lần |
| Xem trước / định khoản thử | `preview` | không kiểm (giao dịch huỷ) | không lưu |

Kiểm khoá kỳ (ACC2), chống trùng lần thu (BL-03) và đảo bút toán cũ giữ nguyên như hiện hành, chạy sau cổng.

## 4. Lần chuyển sổ

Một migration Kernel `0270_store_day_cong_ghi_so.sql` (số giữ chỗ; main và dev đang lệch số 0267 / 0268). Ba bảng, không chạm bảng sổ:

- **Ngày**: tenant × chi nhánh × ngày kinh doanh, `trang_thai`, `rev`, `can_kiem_lai`, lịch sử lần kiểm và quyết định (lưu đúng bản ghi `DayRecord` của mô hình BL-30).
- **Lần chuyển**: mã lần chuyển, ngày, `rev` quyết định, người cấp, lúc cấp, trạng thái, số phải ghi / đã ghi / lỗi, `doi_soat_luc`. Khoá duy nhất (tenant, chi nhánh, ngày, `rev`) ⇒ hai người chuyển cùng lúc chỉ ra **một** lần chuyển.
- **Chứng từ của lần chuyển**: `doc_key`, **phiên bản đã khoá**, trạng thái (`cho` / `da-ghi` / `loi`), lỗi, mã bút toán.

Chạy lần chuyển: mỗi chứng từ một SAVEPOINT (như ACC14). Gửi lại **cùng mã lần chuyển** chỉ chạy phần còn thiếu. Chứng từ đã `da-ghi` không ghi lại, nên không nhân đôi doanh thu, tiền hay tồn.

Phạm vi phiên bản: chứng từ nhận **sau** lần kiểm, hoặc phiên bản mới của chứng từ đã khoá, không vào lần chuyển cũ. Ngày chuyển sang cần kiểm lại; phải đóng lại (`rev` mới) rồi mới có lần chuyển mới.

## 5. Quyền (máy chủ kiểm lúc thực hiện, không dùng cache)

| Việc | Quyền | Nguồn |
|---|---|---|
| Đóng ngày | `pos:close-day` | chủ chốt 21/12 (cửa hàng trưởng) |
| Mở lại ngày | `pos:close-day-reopen` + lý do | chủ chốt 21/12 (kế toán trưởng) |
| Cấp và chạy lần chuyển | `documents:write` (quyền ghi ở ACC14 hiện hành) | **đề xuất**, chờ chủ (Q-G3) |

## 6. Hợp đồng cho Lane 2 (`store-day-transfer@0-nhap`)

Lane 2 (Võ Hoàng, STORE-DAY-RT / BH31) đọc qua API, không đọc bảng. Các mục:

| Lane 2 cần | Trường |
|---|---|
| Trạng thái Store Day | `state`, `rev`, `needsReevaluation`, `source`, `check`, `reasons[]` (đủ bốn trường), `history`, `checks` (bản đọc `StoreDayView` có sẵn) |
| Có được đóng / chuyển không | `canClose`, `canTransfer`, mỗi cái kèm `reasons[]` |
| Phiên bản và phạm vi được chuyển | `transfer.docs[]`: `docKey`, `version`, `status` |
| Lý do bị chặn | `code`, `message`, `hint`, `help_code` |
| Mã lần chuyển và kết quả | `transfer.id`, `status`, `total`, `posted`, `failed`, `pending`, `reconciledAt` |
| Danh sách chứng từ | `docs.pending[]`, `docs.posted[]`, `docs.error[]` của ngày |
| Tra lại khi mất kết nối | `GET` theo mã lần chuyển; `POST` cùng mã idempotency trả lại đúng lần chuyển đã có |

Lane 2 sửa `chotNgay` (G5) để coi `pending` là chờ, không phải `da-ghi`. Hai việc khớp nhau: khi phạm vi nghiêm bật, Kernel trả `pending` cho POS, và chỉ lần chuyển mới ghi.

## 7. Câu hỏi chờ chủ quyết

Không tự chọn bằng mã. Các câu khác ở ERP10K §8.1 vẫn mở. Khi chưa có câu trả lời, mã dùng **mặc định tạm** dưới đây, và mặc định đó không đổi hành vi hiện hành.

| # | Câu hỏi | Mặc định tạm trong mã | Phương án |
|---|---|---|---|
| Q-G1 (C1) | Một nguồn cờ: phạm vi nghiêm ở Kernel, `bizcity.pos.posting_mode` (POS, mặc định chốt ngày) và `close_day_enabled` (BA-G3-1, mặc định tắt) hội tụ thế nào? | Phạm vi nghiêm là bảng riêng, **mặc định tắt**; hai cờ POS giữ nguyên | (a) phạm vi nghiêm là nguồn duy nhất, POS đọc theo; (b) bật theo `posting_mode` |
| Q-G2 (A3, A4, B1, C2) | Trong phạm vi nghiêm, đơn ghi nợ, thu nợ tại quầy, bill đến muộn và cửa hàng ngoại lệ có qua cổng không? | **Có**: chủ dự án giao 24/12: "trong phạm vi strict không cho ghi trước cổng". Ngoài phạm vi nghiêm, luật docs/68 giữ nguyên | (a) có; (b) miễn một số loại (nêu loại) |
| Q-G3 (D3) | Ai cấp và chạy lần chuyển? | `documents:write` (quyền ghi ở ACC14) | (a) `documents:write`; (b) quyền mới `accounting:store-day-transfer` |
| Q-G4 | Mã lỗi (BL-30-UAT §4.4) | `STORE_DAY_TRANSFER_REQUIRED`, `STORE_DAY_VERSION_STALE`, `STORE_DAY_DECISION_STALE`, mã giữ `SD-HOLD` | đổi tên khi chủ chốt |
| Q-G5 (A6, A8) | Nguồn kỳ vọng quầy × ca × hình thức lấy ở đâu khi chưa có BL-08 mức quầy? | Không có nguồn kỳ vọng ⇒ nguồn **thiếu**, không đóng được (U30-12) | chờ BL-08 (lane 4) |

## 8. Chia bước (thắng nhỏ)

| Bước | Người dùng có gì | Chặn bởi |
|---|---|---|
| S1 | Cổng ở Kernel, mặc định tắt; bật phạm vi nghiêm cho một chi nhánh thì ACC14, API, tự ghi đều không ghi được trước lần chuyển | nhường tạm hai tệp (mục 9) |
| S2 | Ngày, lần chuyển, chạy lần chuyển, tra lại theo mã; đối soát sau ghi | S1 |
| S3 | Đóng / mở lại qua API theo mô hình BL-30; nguồn qua cổng `StoreDaySourcePort` | S2; nguồn thật chờ BL-08 |
| S4 | Ca U30-01…16 và ca xuyên suốt ở API + PostgreSQL thật | S1–S3; U30-03/16 chờ chính sách QR |
| S5 | Failure Ledger + Silk: kiểm bài học sẵn có, nâng Silk có sẵn, không tạo trùng | S4 |

Không bật thật cho đơn vị nào trước khi BL-08 (mức quầy) và BL-18 có bằng chứng (BL-30-UAT §1).

## 9. Phụ thuộc tệp (xin nhường tạm)

| Tệp | Dòng giữ | Xin gì |
|---|---|---|
| `packages/kernel/src/modules/documents/document.service.ts` | PHASE-044 B3–B11 (khanhtd) | một lời gọi cổng trước bước định khoản, cờ `preview` ở ba chỗ xem trước |
| `apps/api/src/app.ts` | HT12-CHUAN + KHUNG-ERP (Nguyễn Văn Thủy) | một dòng gắn route Store Day |
| `modules/pos/api/ghi-so.ts` | STORE-DAY-RT (Võ Hoàng) | **không sửa**; Lane 2 sửa G5 |

## 10. Bằng chứng

Mỗi PR mã ghi SHA, bản lõi, lệnh chạy, số test, số dòng bút toán và số dư trước / sau. Test thuần, `it.fails`, `skip` không tính là đạt UAT tích hợp (ERP10K §4.3).
