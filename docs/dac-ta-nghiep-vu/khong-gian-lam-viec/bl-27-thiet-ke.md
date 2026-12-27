<!-- [2026-12-27 08:28 PM Johnny Chu - Chu Hoàng Anh] BL-27 — thiết kế khung chứng từ chung: bước tiếp theo, ai làm được, trao đổi (UAT73–UAT76, FR73–FR76); lane 1 làm thay lane 3 theo lệnh chủ 27/12, nhận luôn S047-49 -->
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

Đường `/api/v1/documents/people` của app và action `core.document.note` của lõi gác `documents:read` / `documents:write`; ngoài kế toán tổng hợp, kế toán trưởng và kiểm soát nội bộ không vai nền nào có hai quyền này, nên thủ kho, cửa hàng không dùng được. Lõi cũng chưa gắn `core.document.note` vào open-ketoan.

## 4. Cách làm

Không migration, không bảng mới, không đổi `packages/`.

### 4.1 API (lát 1)

Thư mục mới `apps/api/src/modules/khung-chung-tu/`, gắn ở `CORE_ROUTES` (`apps/api/src/phan-he/loi.ts`): (đề xuất, chưa có trong mã)

| Đường | Làm gì |
|---|---|
| `GET /api/v1/chung-tu/vung-viec?docRef=` (đề xuất, chưa có trong mã) | Đầu phiếu (số, trạng thái), bước đang chờ (`waiting.label`), quyền cần, người làm được (tên), tôi có làm được không, lời trao đổi (hoạt động loại `note` của lõi) |
| `POST /api/v1/chung-tu/trao-doi` `{ docRef, body }` (đề xuất, chưa có trong mã) | Ghi chú vào Hoạt động của chứng từ qua lõi (`documentSpine.note`) + thông báo người được @nhắc (`notifyMentions`). Không đổi trạng thái, không đụng sổ |

Kiểm "xem được phiếu" ở máy chủ, cho cả hai đường:

1. Loại phiếu trong sổ chứng từ chung → loại của cửa nạp: `inventory.transfer` → `transfer`, `purchase.*` → `purchase`, `finance.transfer` → `cash_transfer`, `finance.customer_receipt` → `customer_payment`, … Quyền cần = `documentPermissionOf(loại, 'read')` (loại chưa đăng ký quyền xem riêng ⇒ quyền lõi `documents:read`).
2. Người gọi phải có quyền đó (`canDocument`), cộng quyền theo chi nhánh làm việc như mọi lệnh khác.
3. Người bị giới hạn chi nhánh: chi nhánh làm việc phải là một phía của phiếu (chuyển kho: kho xuất hoặc kho nhận; loại khác: chi nhánh của phiếu). Ngoài phạm vi ⇒ 403, nội dung phiếu không trả.

Phiếu không có trong sổ ⇒ 404. Lời trao đổi rỗng hoặc dài quá 2000 ký tự ⇒ 400 (luật của lõi).

### 4.2 Màn (lát 2, lát 3)

- `VungViec` (mới, `components/chung-tu/`): "Bước tiếp theo: …", "Người làm được lúc này: …"; nút chính chỉ hiện khi tôi làm được; không làm được thì nói vì sao và ai làm được (UAT74).
- `NganPhai` (mới): Liên quan (chuỗi chứng từ `document-links`, đường mở M09) + Trao đổi (danh sách, ô gửi, @nhắc).
- `PhieuChuyenKhoForm` sang `KhungChungTuVo` (lát 2), phiếu thu chi `CashVoucherForm` / `VoucherForm` sang khung (lát 3); MH11 (`PhieuMuaForm`, đã ở khung) thêm vùng việc và ngăn phải. Dữ liệu gửi lên máy chủ không đổi.

## 5. Ca nghiệm thu và bằng chứng

| Ca | Test | Chạy qua |
|---|---|---|
| UAT74 | `apps/api/test/bl-27-khung-chung-tu.test.ts` (đề xuất, chưa có trong mã): Bình (thủ kho, không có quyền duyệt xuất) thấy bước "chờ duyệt xuất" và tên Mai, `toiLamDuoc = false`; Mai `toiLamDuoc = true`; người ngoài chi nhánh bị 403 | API thật + CSDL test riêng |
| UAT75 | cùng tệp: Lan lưu dở 2 hộp (`core.draft.save`) ⇒ số chờ nhận, báo cáo hàng đi đường (M01), tồn kho nhận (M09), sổ kế toán không đổi; nhận chính thức 2 ⇒ chờ giảm đúng 2 | API thật |
| UAT76 | cùng tệp: Bình gửi trao đổi (có @nhắc) ⇒ trạng thái phiếu, phiên bản, số dòng sổ kế toán, tồn không đổi; lời nhắn hiện trong vùng việc; thủ kho không có `documents:write` vẫn gửi được | API thật |
| UAT73 | test màn (lát 2, 3): ba loại phiếu dựng trong cùng `KhungChungTuVo`, có trạng thái và nút chính | vitest web |

## 6. Giới hạn đã biết

- "Trong 5 giây" của UAT73 là phép thử với người dùng thật; test chỉ chứng minh cùng khung, có trạng thái và nút chính.
- Lát 4, lát 5 của S047-49 (ô mẫu chờ NT-BH-136, thay ruột sang document-kit chờ S047-48) không thuộc BL-27, giữ nguyên trạng thái chờ.
