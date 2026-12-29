<!-- [2026-12-27 08:28 PM Johnny Chu - Chu Hoàng Anh] BL-27 — thiết kế khung chứng từ chung: bước tiếp theo, ai làm được, trao đổi (UAT73–UAT76, FR73–FR76); lane 1 làm thay lane 3 theo lệnh chủ 27/12, nhận luôn S047-49 -->
<!-- [2026-12-27 11:30 PM Johnny Chu - Chu Hoàng Anh] BL-27 — lát 3: quyền xem phiếu mua theo docRef (loại 0166), UAT73 có phần API -->
<!-- [2026-12-27 09:00 PM Johnny Chu - Chu Hoàng Anh] BL-27 — lát 1 API xong: lõi 0005 "chạy" trên CSDL kế toán, bước riêng của kho, lệch trạng thái của bảng việc -->
# BL-27 — Khung chứng từ chung: bước tiếp theo, ai làm được, trao đổi

Việc: BL-27 (lane 3, lane 1 làm thay theo lệnh chủ dự án ngày 27/12; nhận luôn chỗ S047-49 của lane 2). Ca nghiệm thu: UAT73, UAT74, UAT75, UAT76 (FR73–FR76, màn W04 trong [khong-gian-lam-viec.md](khong-gian-lam-viec.md) §W04). Bản mẫu: `prototype/js/man.js` (`VE.w04`).

## 1. Yêu cầu

| Mã | Yêu cầu | Ca |
|---|---|---|
| FR73 | Một khung cho mọi chứng từ: đầu phiếu, bước, dòng, ngăn liên quan ở cùng một chỗ, dù là chuyển kho, mua hay thu chi | UAT73: ba loại chứng từ dùng cùng khung; người dùng chỉ ra được trạng thái và nút chính trong 5 giây |
| FR74 | Bước tiếp theo và ai làm được: không chỉ ghi trạng thái mà ghi đang chờ ai | UAT74: Bình thấy phiếu đang chờ duyệt và tên người duyệt được, không có nút Duyệt; Mai có nút Duyệt |
| FR75 | Lưu dở khác ghi chính thức: lưu dở không sinh số chứng từ, không đổi tồn, không đổi sổ | UAT75: Lan lưu dở 2 hộp thì số chờ nhận, M01, M09 không đổi; ghi chính thức thì số chờ giảm đúng 2 |
| FR76 | Ngăn bên phải: liên quan và trao đổi nằm cạnh phiếu | UAT76: gửi trao đổi không đổi trạng thái phiếu hay hồ sơ |

## 2. Chủ dự án đã chốt (27/12)

| Câu hỏi | Chốt |
|---|---|
| Ai làm | Lane 1 làm thay lane 3, nhận luôn chỗ S047-49 (lane 2, Võ Hoàng) |
| Trao đổi lưu ở đâu | Sổ chứng từ chung của lõi: ghi chú vào Hoạt động của chứng từ (`documentSpine.note`, @nhắc của lõi). Không bảng lời nhắn riêng của app |
| Khung | Chuyển trọn phiếu chuyển kho và phiếu thu chi vào `KhungChungTuVo` như MH11; thêm vùng việc (bước tiếp, ai làm được) và ngăn bên phải (liên quan, trao đổi); dữ liệu gửi lên máy chủ giữ nguyên |
| Ai thấy vùng việc và gửi được trao đổi | **Ai xem được phiếu**: quyền xem đã đăng ký cho loại phiếu đó (`registerDocumentType(…, { read })`, vd `kho:transfer-read`) và đúng chi nhánh. Không cấp `documents:write` cho kho (quyền đó kéo theo quyền lập hoá đơn bán) |

## 3. Hiện trạng đã có (dùng lại, không làm lại)

| Thứ cần | Đã có | Ở đâu |
|---|---|---|
| Đầu phiếu trong sổ chứng từ chung của lõi | Có cho cả ba loại, ghi bằng trigger từ bảng nguồn | `business_documents`: `kho.transfer:<id>` (0158, 0256), `mua-hang.document:<id>` (0158, 0221), `quy.receipt:<id>`, `quy.payment:<id>`, `quy.transfer:<id>`… (0212). Không chép thêm: một loại chứng từ chỉ một cách ghi |
| Bước đang chờ và người làm được | `documentPeople` → `waiting { task, label, permission, users[] }` theo bảng việc `TASKS` | `apps/api/src/modules/access/document-people.ts`, `desks.ts` (gọi lại, không sửa) |
| Người duyệt xuất được (chuyển kho) | `GET /api/v1/kho/transfers/:id/tham-quyen` | BL-16 |
| Việc làm được trên phiếu chuyển kho | `GET /api/v1/kho/transfers/:id/viec` | BL-19 |
| Ghi chú chứng từ | `documentSpine.note`, `notifyMentions` (lõi) | `@bizcity/platform/core/document-spine`, `entity/collab` |
| Lưu dở trên máy chủ | `core.draft.*` (không cấp số, không đụng kho, sổ), app đã hạ cổng về `catalog:read` | `apps/api/src/modules/system/tuy-chon-ca-nhan.ts` (BL-24) |
| Khung chứng từ | `KhungChungTu`, `KhungChungTuVo` (có chỗ `vungViec`, chưa ai truyền) | `apps/web/src/components/chung-tu/KhungChungTu.tsx` (S047-49 lát 0–3) |

Đường `/api/v1/documents/people` của app và action `core.document.note` của lõi gác `documents:read` / `documents:write`; ngoài kế toán tổng hợp, kế toán trưởng và kiểm soát nội bộ không vai nền nào có hai quyền này, nên thủ kho, cửa hàng không dùng được. Lõi cũng chưa gắn `core.document.note` vào open-ketoan, và **bảng hoạt động chứng từ của lõi chưa có trên CSDL kế toán**: migration lõi 0005 (trục chứng từ) bị hoãn từ PHASE-004 (đo khi làm BL-27: `relation "document_activities" does not exist`).

## 4. Cách làm

Không migration của app, không bảng riêng của app. CSDL kế toán nhận migration lõi 0005 (chủ chốt 27/12 "chép đầu phiếu vào sổ lõi"): đổi quyết định ở `packages/ketoan-legacy/src/migrate-hooks.ts` từ "chờ" sang "chạy" ⇒ áp sau dãy app như 0009, 0017. 0005 chỉ thêm: bảng `document_activities` (chỉ thêm, RLS theo đơn vị), cột tiền tệ có mặc định ở `business_documents` (VND, tỷ giá 1), nới ràng buộc loại sang dạng `<phân hệ>.<loại>` (ràng buộc cũ của app chặt hơn nên dữ liệu cũ vẫn hợp lệ). Trigger đồng bộ đầu phiếu của app giữ nguyên.

### 4.1 API (lát 1)

Thư mục mới `apps/api/src/modules/khung-chung-tu/`, gắn ở `CORE_ROUTES` (`apps/api/src/phan-he/loi.ts`):

| Đường | Làm gì |
|---|---|
| `GET /api/v1/chung-tu/vung-viec?docRef=` | Đầu phiếu (số, trạng thái), bước đang chờ (`waiting.label`), quyền cần, người làm được (tên), tôi có làm được không, lời trao đổi (hoạt động loại `note` của lõi) |
| `POST /api/v1/chung-tu/trao-doi` (action `ke-toan.document.discuss`, cần Idempotency-Key) `{ docRef, body, branchCode? }` | Ghi chú vào Hoạt động của chứng từ qua lõi (`documentSpine.note`) + thông báo người được @nhắc (`notifyMentions`). Không đổi trạng thái, không đụng sổ |

Kiểm "xem được phiếu" ở máy chủ, cho cả hai đường:

1. Loại phiếu trong sổ chứng từ chung → quyền xem của phân hệ (`QUYEN_XEM`): `inventory.transfer` → `kho:transfer-read`, phiếu mua (docRef `mua-hang.document:`, loại theo 0166: `inventory.receipt` / `inventory.issue` / `inventory.exchange` / `finance.payment` / `purchase.*`) → `mua-hang:purchase-voucher-read` (phiếu xuất `inventory.issue` — trả NCC, xuất hàng tặng — nhận thêm `mua-hang:supplier-return-read`), `finance.receipt` → `quy:receipt-voucher-read`, `finance.cash_payment` → `quy:payment-voucher-read`, `finance.transfer` → `quy:fund-transfer-read`, … qua `perm()` (phân hệ tắt ⇒ quyền lõi); loại khác ⇒ `documents:read`.
2. Người gọi phải có quyền đó, tính theo chi nhánh làm việc của yêu cầu như mọi lệnh khác (GET đăng ký `dangKyChiNhanhBanGhi` với "đọc được ở một phía"; POST nêu `branchCode`).
3. Người bị giới hạn chi nhánh: chi nhánh làm việc phải là một phía của phiếu (chuyển kho: kho xuất hoặc kho nhận; loại khác: chi nhánh của phiếu). Ngoài phạm vi ⇒ 403, nội dung phiếu không trả.

Phiếu không có trong sổ ⇒ 404. Lời trao đổi rỗng hoặc dài quá 2000 ký tự ⇒ 400 (luật của lõi).

### 4.1b Bước riêng của phân hệ

Bảng việc chung (`desks.ts › TASKS`) tính bước theo trạng thái trong sổ chung. Phân hệ có luật chặt hơn đăng ký `dangKyBuocRieng(<loại>, fn)` (phân hệ → khung, đúng chiều lớp). Kho đăng ký cho `kho.transfer` ở `tham-quyen-xuat.ts`: phiếu **nháp** thì bước tiếp là duyệt xuất (như nút Duyệt xuất của BL-04 và người duyệt được của BL-16), người làm được theo đúng luật duyệt xuất (người lập / người sửa cuối không tự duyệt, phạm vi tới kho, hạn mức). Phiếu đã xuất trở đi dùng bảng việc chung (`kho.transfer-in-transit`).

Phát hiện khi làm: việc `kho.transfer-pending` của bảng việc chung chờ trạng thái `pending`, nhưng trigger 0256 ghi phiếu chuyển kho nháp là `draft` (không có `pending`) ⇒ khối "Phiếu chuyển kho chờ duyệt xuất" trên bàn làm việc không bao giờ đếm được phiếu. BL-27 không sửa `desks.ts` (dòng HT12-CHUAN): đã báo người giữ.

### 4.2 Màn (lát 2, lát 3)

- `VungViec` (mới, `components/chung-tu/`): "Bước tiếp theo: …", "Người làm được lúc này: …"; nút chính chỉ hiện khi tôi làm được; không làm được thì nói vì sao và ai làm được (UAT74).
- `NganPhai` (mới): Liên quan (chuỗi chứng từ `document-links`, đường mở M09) + Trao đổi (danh sách, ô gửi, @nhắc).
- `PhieuChuyenKhoForm` sang `KhungChungTuVo` (lát 2), phiếu thu chi `CashVoucherForm` / `VoucherForm` sang khung (lát 3); MH11 (`PhieuMuaForm`, đã ở khung) thêm vùng việc và ngăn phải. Dữ liệu gửi lên máy chủ không đổi.

## 5. Ca nghiệm thu và bằng chứng

| Ca | Test | Chạy qua |
|---|---|---|
| UAT74 | `apps/api/test/bl-27-khung-chung-tu.test.ts`: Bình (thủ kho, không có quyền duyệt xuất) thấy bước "chờ duyệt xuất" và tên Mai, `toiLamDuoc = false`, bấm duyệt bị 403; Mai `toiLamDuoc = true`, duyệt được; người lập không có trong danh sách; người ngoài cả hai phía bị 403; phiếu lạ 404 | API thật + CSDL test riêng |
| UAT75 | cùng tệp: Lan lưu dở 2 hộp (`core.draft.save`) ⇒ số chờ nhận, báo cáo hàng đi đường (M01), tồn kho nhận (M09), sổ kế toán không đổi; nhận chính thức 2 ⇒ chờ giảm đúng 2 | API thật |
| UAT76 | cùng tệp: Bình (CN01) và Lan (SD) gửi trao đổi (có @nhắc) ⇒ trạng thái phiếu, phiên bản sổ chung, sự việc kế toán, bút toán, thẻ kho không đổi; lời nhắn hiện trong vùng việc cho người xem phiếu; thủ kho không có `documents:write` vẫn gửi được; rỗng 400, ngoài phạm vi 403 | API thật |
| UAT73 | test màn (lát 2, 3): ba loại phiếu dựng trong cùng `KhungChungTuVo`, có trạng thái và nút chính (MH11 kiểm trên mã nguồn: không dựng được bằng SSR); test API: cùng một API vùng việc trả cùng bộ trường và nhận trao đổi cho phiếu chuyển kho, phiếu nhập mua, phiếu thu tạo thật | vitest web + vitest API |

## 6. Giới hạn đã biết

- "Trong 5 giây" của UAT73 là phép thử với người dùng thật; test chỉ chứng minh cùng khung, có trạng thái và nút chính.
- Lát 4, lát 5 của S047-49 (ô mẫu chờ NT-BH-136, thay ruột sang document-kit chờ S047-48) không thuộc BL-27, giữ nguyên trạng thái chờ.
