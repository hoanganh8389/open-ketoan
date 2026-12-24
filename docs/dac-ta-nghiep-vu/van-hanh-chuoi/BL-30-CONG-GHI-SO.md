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

**Phạm vi** theo chính sách chủ chốt 24/12 ([STORE-DAY §7](STORE-DAY.md)):
- **Một cờ** (dòng 1): chế độ ghi sổ POS `bizcity.pos.posting_mode` = chốt ngày (mặc định bật). Kernel không đọc thẳng cài đặt của POS. App đăng ký một hàm xác định phạm vi; **chưa đăng ký thì cổng không làm gì**.
- Trong phạm vi: chứng từ `pos:` của chi nhánh không nằm trong danh sách cửa hàng ghi ngay.
- **Ngoài cổng, ghi ngay như hiện hành** (dòng 3, 4, 7, 10):
  - đơn ghi nợ (tổng thanh toán nhỏ hơn tổng tiền) và thu nợ tại quầy (`customer_payment`);
  - chứng từ của ngày **đã đóng** (bill đến muộn, đơn mất mạng gửi bù): ghi ngay, đồng thời thêm lần kiểm mới và bắt đánh giá lại ngày đó (U30-05);
  - cửa hàng ngoại lệ ghi ngay: vẫn đóng ngày (kiểm), không qua lần chuyển.
- Kernel tự nhận ra các ngoại lệ trên từ nội dung chứng từ và trạng thái ngày, không tin cờ do nguồn tự khai.

**Ngày kinh doanh** = phần ngày của `docDate` mà nguồn gửi. Mốc cắt ngày theo chi nhánh (chủ chốt 21/12) do nguồn áp khi lập chứng từ (L1-C18). Kernel không tự suy từ đồng hồ máy chủ.

| Chứng từ trong phạm vi, khi | Cách gọi | Kết quả của cổng | Sổ cái |
|---|---|---|---|
| Không có lần chuyển hợp lệ | nhận (G2, G3, G4, G6, G8) | giữ `pending`, `error_code = SD-HOLD`, lý do | không đổi |
| Không có lần chuyển hợp lệ | ghi (G1, G5, G7, gọi thẳng `post`) | từ chối `STORE_DAY_TRANSFER_REQUIRED` (409), đủ `code / message / hint / help_code` | không đổi |
| Ngày đã đóng, chứng từ mới hoặc phiên bản mới tới (dòng 4) | nhận / ghi | **ghi ngay**; ngày chuyển sang **cần kiểm lại** (thêm lần kiểm, giữ lần cũ, U30-05); lần chuyển chưa xong bị dừng | ghi một lần |
| Đơn ghi nợ, thu nợ tại quầy (dòng 3) | nhận / ghi | ghi ngay như hiện hành; vẫn là nguồn của ngày khi kiểm | ghi một lần |
| Có lần chuyển, nhưng phiên bản chứng từ khác phiên bản đã khoá | ghi | từ chối `STORE_DAY_VERSION_STALE` | không đổi |
| Có lần chuyển, nhưng ngày đã mở lại / cần kiểm lại / `rev` lệch | ghi | từ chối `STORE_DAY_DECISION_STALE` | không đổi |
| Có lần chuyển hợp lệ, đúng tenant × chi nhánh × ngày × phiên bản | ghi | cho qua; trong **cùng giao dịch** đánh dấu chứng từ đã ghi thuộc lần chuyển | ghi một lần |
| Xem trước / định khoản thử | `preview` | không kiểm (giao dịch huỷ) | không lưu |

Kiểm khoá kỳ (ACC2), chống trùng lần thu (BL-03) và đảo bút toán cũ giữ nguyên như hiện hành, chạy sau cổng.

## 4. Lần chuyển sổ

Một migration Kernel `0269_store_day_cong_ghi_so.sql` (đổi từ 0268 ngày 24/12, chủ dự án chốt: trùng số với `0268_bang_loai_tru_noi_bo.sql` vào main trước; NT-DM-033 chuyển sang 0270; tệp chạy lại an toàn — mọi lệnh `IF NOT EXISTS` / `DROP POLICY IF EXISTS`). Ba bảng, không chạm bảng sổ:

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
| Cấp và chạy lần chuyển | `documents:write` (quyền ghi ở ACC14 hiện hành) | chủ chốt 24/12 (Q-G3) |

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
| Ngày lớn | `POST …/transfer` nhận `limit` (1–500): ghi tối đa n chứng từ mỗi lượt, giao dịch ngắn; còn `pending` > 0 thì gọi lại. Chứng từ lỗi thử lại sau chứng từ chờ. `status` = `ghi-mot-phan` khi còn chờ hoặc còn lỗi; chỉ `da-ghi-du` khi đủ từng chứng từ |

Đường dẫn: `GET /api/v1/ke-toan/store-day?branchCode&date`, `POST …/store-day/close` (`branchCode`, `date`, `expectedRev`, `watermark`), `POST …/store-day/reopen` (`branchCode`, `date`, `expectedRev`, `reason`), `POST …/store-day/transfer` (`branchCode`, `date`, `run`, `limit`), `GET …/store-day/transfer/:id`. Lý do bị chặn nằm ở `error.details.storeDay`.

Lane 2 sửa `chotNgay` (G5) để coi `pending` là chờ, không phải `da-ghi`, rồi gọi lần chuyển thay vì nộp từng chứng từ. Hai việc khớp nhau: khi phạm vi được đăng ký, Kernel trả `pending` cho POS, và chỉ lần chuyển mới ghi.

## 7. Câu hỏi chờ chủ quyết

<!-- [2026-12-24 06:15 PM Johnny Chu - Chu Hoàng Anh] BL-30 — chủ chốt Q-G3, Q-G4, Q-G6 ngày 24/12, giữ như mã -->
Chủ chốt ngày 24/12: **Q-G3** giữ `documents:write`; **Q-G4** giữ nguyên tên mã lỗi; **Q-G6** giữ cách nhận đơn ghi nợ như mã (trả thiếu, hoặc trả bằng hình thức thanh toán ghi công nợ `is_receivable`, ví dụ `CONGNO`). Ba câu này không còn mở; mã không đổi.

Chủ đã chốt 24/12 phần lớn ma trận ([STORE-DAY §7](STORE-DAY.md)); thiết kế ở §3 theo đúng các dòng đó. Còn mở, không tự chọn bằng mã:

| # | Câu hỏi | Mặc định tạm trong mã | Phương án |
|---|---|---|---|
| Q-G3 | Ai cấp và chạy lần chuyển sổ? | `documents:write` (quyền ghi ở ACC14) | **đã chốt 24/12: (a) `documents:write`** |
| Q-G4 | Tên mã lỗi (BL-30-UAT §4 câu 4) | `STORE_DAY_TRANSFER_REQUIRED`, `STORE_DAY_VERSION_STALE`, `STORE_DAY_DECISION_STALE`, mã giữ `SD-HOLD` | **đã chốt 24/12: giữ nguyên** |
| Q-G5 | Nguồn kỳ vọng quầy × ca × hình thức khi chưa có BL-08 mức quầy | không có nguồn kỳ vọng ⇒ nguồn **thiếu**, không đóng được (U30-12) | chờ BL-08 (lane 4) |
| Q-G6 | "Đơn ghi nợ" ở Kernel = phiếu bán trả thiếu, hoặc trả bằng hình thức thanh toán ghi công nợ (`payment_methods.is_receivable`, ví dụ `CONGNO`) | như cột trái | **đã chốt 24/12: như mã**, không cần nguồn gắn dấu riêng |
| — | Số giờ chờ QR (STORE-DAY §7 dòng 6) | khoá `bizcity.pos.qr_wait_hours` (1–720 giờ), mặc định 24; quản trị đổi ở HT13 (`PUT /api/v1/settings/values/:key` với khoá trên, có lý do). Nguồn báo khoản QR chờ bằng `pendingSince`; kiểm đóng ngày tính hạn = `pendingSince` + số giờ (nguồn tự đặt `waitingUntil` thì giữ) | **đã chốt 24/12: mặc định 24 giờ, quản trị đổi được** <!-- [2026-12-24 06:40 PM Johnny Chu - Chu Hoàng Anh] BL-30-SUA — giờ chờ QR thành khoá cấu hình --> |

<!-- [2026-12-24 07:45 PM Johnny Chu - Chu Hoàng Anh] BL-30-CHOT — chủ chốt phạm vi cổng và vai trò cửa hàng trưởng -->
Chủ chốt thêm ngày 24/12 ([STORE-DAY §7 dòng 11–14](STORE-DAY.md)): xác nhận tiền QR, chứng từ kho, phiếu bán nhập tay ở **ngoài cổng** (phạm vi giữ `pos:`); kho lệch thành phát hiện ở bước kiểm; vai trò mới **cửa hàng trưởng** đóng ngày chỉ cửa hàng được giao, không mở lại (chờ danh mục quyền của KHUNG-ERP).

## 8. Chia bước (thắng nhỏ)

| Bước | Người dùng có gì | Chặn bởi |
|---|---|---|
| S1 | Cổng ở Kernel. Khi app đăng ký phạm vi, ACC14, API, tự ghi đều không ghi được chứng từ POS trước lần chuyển; ghi nợ, thu nợ, bill đến muộn vẫn ghi ngay | nhường tạm hai tệp (mục 9) |
| S2 | Ngày, lần chuyển, chạy lần chuyển, tra lại theo mã; đối soát sau ghi | S1 |
| S3 | Đóng / mở lại qua API theo mô hình BL-30; nguồn qua cổng `StoreDaySourcePort` | S2; nguồn thật chờ BL-08 |
| S4 | Ca U30-01…16 và ca xuyên suốt ở API + PostgreSQL thật | S1–S3; U30-03/16 chờ chính sách QR |
| S5 | Failure Ledger + Silk: kiểm bài học sẵn có, nâng Silk có sẵn, không tạo trùng | S4 |

**Thứ tự bật** (cờ mặc định bật, nên phải đủ chuỗi rồi mới đăng ký phạm vi):
1. S1 + S2 vào `main`, chưa đăng ký phạm vi: không đổi hành vi.
2. Lane 2 đổi `chotNgay` sang gọi lần chuyển (G5) và coi `pending` là chờ.
3. Đăng ký phạm vi theo cờ POS. Nếu đăng ký trước bước 2, POS chốt ngày sẽ bị cổng giữ, mà `chotNgay` cũ lại đánh dấu `da-ghi`.

Không bật đóng ngày thật trước khi BL-08 (mức quầy) và BL-18 có bằng chứng (BL-30-UAT §1).

## 9. Phụ thuộc tệp (xin nhường tạm)

| Tệp | Dòng giữ | Xin gì |
|---|---|---|
| `packages/kernel/src/modules/documents/document.service.ts` | PHASE-044 B3–B11 (khanhtd) | một lời gọi cổng trước bước định khoản, cờ `preview` ở ba chỗ xem trước |
| `apps/api/src/phan-he/ke-toan/index.ts` | HT12-CHUAN + KHUNG-ERP (Nguyễn Văn Thủy) | một dòng import + một mục trong danh sách route (gắn route Store Day vào phân hệ kế toán; không đụng `app.ts`) |
| `modules/pos/api/ghi-so.ts` | STORE-DAY-RT (Võ Hoàng) | **không sửa**; Lane 2 sửa G5 |

## 10. Bằng chứng

Mỗi PR mã ghi SHA, bản lõi, lệnh chạy, số test, số dòng bút toán và số dư trước / sau. Test thuần, `it.fails`, `skip` không tính là đạt UAT tích hợp (ERP10K §4.3).
