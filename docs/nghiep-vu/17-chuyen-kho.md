# 17. Phiếu chuyển kho lập trên phần mềm kế toán

<!-- [2026-11-10 08:30 PM Nguyễn Văn Thủy] PHASE-026 — phiếu chuyển kho KHO01 (đóng góp) -->

Phần mềm kế toán là gốc. Phiếu chuyển kho lập ở **KHO01**. Website bán hàng vẫn gửi phiếu chuyển qua cầu nối như trước; giữ cầu nối này để dùng khi cần.

## Dữ liệu

Bảng `stock_transfer_docs` (migration 0099): mỗi dòng là một phiếu, có cả hai đầu.

| Cột | Ý nghĩa |
|---|---|
| `from_branch_code`, `from_warehouse` | Đầu xuất. Kho lưu là mã kho thật: trống thì đã quy về kho mặc định khi lưu |
| `to_branch_code`, `to_warehouse` | Đầu nhập |
| `status` | `shipped` đã xuất, chờ nhận · `received` đã nhận · `rejected` bên nhận từ chối · `cancelled` đã huỷ |
| `lines` | `[{lineKey, sku, name, unit, qty, receivedQty, lotNo, expDate, note}]`. `receivedQty` trống nghĩa là nhận đủ |
| `out_doc_key`, `in_doc_key` | `erp:ck:<id>:out` / `erp:ck:<id>:in`: hai chứng từ trong sổ |

## Vào sổ

Không có sổ riêng. Mỗi phiếu thành **hai chứng từ `transfer` một đầu** (`leg`) qua `postDocumentIn` của lõi, cùng `extra.transferGroup = erp:ck:<id>` để Bảng kê chuyển kho (HH01) ghép hai đầu.

| Việc | Chứng từ | Tồn | Bút toán |
|---|---|---|---|
| Ghi phiếu | Đầu xuất (`leg: out`), ngày phiếu | Chi nhánh + kho xuất giảm | Nợ 1579 / Có 1561 (khác đơn vị hạch toán: 13681) |
| Nhận hàng | Đầu nhập (`leg: in`), ngày nhận, theo số thực nhận | Chi nhánh + kho nhập tăng | Nợ 1561 / Có 1579 |
| Sửa | Phiên bản mới của từng đầu đang có hiệu lực | Ghi lại | Lõi đảo bút toán cũ bằng số âm |
| Bỏ nhận | Huỷ đầu nhập | Bên nhận trừ lại | Đảo |
| Từ chối | Huỷ đầu xuất | Bên chuyển trả lại | Đảo |
| Huỷ phiếu | Huỷ cả hai đầu | Như chưa chuyển | Đảo |

- **Nhận thiếu** (NT-KHO-014, từ 10/12/2026):
  - Đầu nhập ghi **đủ số xuất**, vào đúng các lô đã xuất.
  - Phần mềm lập **phiếu chuyển trả nháp** chuyển ngược phần lệch: chi nhánh + kho nhập → chi nhánh + kho xuất của phiếu gốc, nối qua `return_of_id` (0228).
  - Dòng phiếu trả là `<dòng gốc>~<n>`, đúng mã và hạn dùng. Lô xuất sau cùng trả trước.
  - Duyệt xuất phiếu trả và bên chuyển nhận thì 1579 / 13681 về 0.
  - Số nhận hiển thị = số xuất − số đang trả.
  - Bỏ nhận / huỷ phiếu gốc: phiếu trả nháp huỷ theo; phiếu trả đã xuất thì chặn. Điều chỉnh phiếu gốc khi còn phiếu trả: chặn.
  <!-- [2026-12-10 kiennt] NT-KHO-014 — thay cách cũ "số dư 1579 còn lại bằng phần chênh, kế toán xử lý tay" (đóng góp) -->
- Cùng chi nhánh (hai kho): mặc định ghi luôn đầu nhập khi lưu (`receiveNow`).
- Giá trị dòng gửi 0: giá vốn tháng tự định giá như mọi phiếu chuyển.

## Lô

- Đầu xuất: dòng có `lotNo` thì xuất đúng lô đó. Trống thì lõi tự chọn lô hạn sớm trước ở đúng kho xuất (`allocateLots`).
- Đầu nhập: dòng có lô thì nhận đúng lô đó. Không có thì đọc **các lô đầu xuất đã xuất** cho dòng (`documentLots`), chia số thực nhận theo thứ tự các lô đó. Phần còn lại vào lô không số.
- Màn gợi ý lô qua `GET /api/v1/lots/suggest?…&except=<out_doc_key>`. `except` để phiếu đang sửa không tự giữ chỗ lô của chính nó.

## Nháp, điều chỉnh, phiếu điện tử (0145)

- `status` thêm `draft`: ghi nháp không trừ tồn, không vào sổ; `POST …/:id/ship` duyệt xuất.
- Duyệt xuất phiếu nháp <!-- [2026-12-24 04:56 PM kiennt] BL-04 — người lập, người sửa cuối không tự duyệt xuất phiếu nháp (đóng góp) -->: 403 với `created_actor`, `edited_actor`, hoặc khi phiếu thiếu `created_actor`; `PUT` kèm `mode: ship` trên nháp cũng 403. Phiếu trả về có `khongDuyetXuat` (lý do) cho người đang xem. `POST` lập và xuất luôn không đổi; có dòng không xuất VAT thì gửi `tachKhongXuatVat: true` để máy chủ tách và xuất cả hai phiếu.
- Đã duyệt xuất: `PUT` bị chặn (409) trừ khi đang điều chỉnh. `POST …/:id/adjust {reason}` chụp bản đang có, khoá nhận; phiếu đã nhận thì điều chỉnh hai đầu, cần `POST …/:id/adjust-confirm` (bên nhận). `POST …/:id/adjust-approve {einvoiceReplacement?}` ghi phiên bản mới từng đầu (lõi đảo bút toán cũ); `POST …/:id/adjust-cancel` trả về bản chụp.
- Đã nhận mà gọi lại `receive` = biên bản chênh lệch, bắt buộc `note` ≥ 5 ký tự.
- `PUT …/:id/einvoice {no, serial, date}` lưu số phiếu XK-VCNB điện tử; đã có số thì duyệt điều chỉnh phải gửi `einvoiceReplacement`.
- Lịch sử: cột `adjustments` (điều chỉnh / chênh lệch), nhật ký thao tác `stock_transfer.*`.

## API

| Lệnh | Đường dẫn |
|---|---|
| GET | `/api/v1/kho/transfers?from=&to=&branchCodes=&warehouses=&status=&search=`. `status=pending` lọc phiếu chờ nhận |
| GET | `/api/v1/kho/transfers/:id`: kèm `outLots` (lô đã xuất từng dòng) và `ledger` (trạng thái hai chứng từ trong sổ) |
| GET | `/api/v1/kho/transfers/stock?branchCode=&warehouse=&date=&skus=&exceptId=`: tồn để hiện ở cột Tồn |
| POST | `/api/v1/kho/transfers`: lập phiếu, tức là xuất |
| PUT | `/api/v1/kho/transfers/:id`: sửa |
| POST | `/api/v1/kho/transfers/:id/receive` `{receivedDate, lines:[{lineKey, receivedQty}], note}` |
| POST | `/api/v1/kho/transfers/:id/unreceive` · `/reject` `{reason}` · `/cancel` `{reason}` |

Action tương ứng: `kho.transfer.create / update / receive / unreceive / reject / cancel` (quyền `documents:write`).

<!-- [2026-12-10 kiennt] NT-KHO-015 — API chỉ đọc cho KHO12 Kiểm soát nội bộ (đóng góp) -->
Kiểm soát nội bộ (KHO12, màn `/kho/kiem-soat-noi-bo`, `apps/api/src/phan-he/kho/van-hanh-kho.ts`, quyền xem KHO01):

| Lệnh | Đường dẫn |
|---|---|
| GET | `/api/v1/kho/van-hanh/dieu-chuyen?from=&to=&branchCodes=&warehouses=`: từng dòng phiếu trong kỳ (trừ phiếu huỷ), kèm lô / hạn dùng đầu xuất |
| GET | `/api/v1/kho/van-hanh/lech?from=&to=&branchCodes=&warehouses=&quaNgay=`: nhận thiếu (kèm phiếu trả), từ chối nhận theo kỳ; đi đường quá `quaNgay` ngày (không theo kỳ) |

## Kiểm thử

`apps/api/test/phieu-chuyen-kho.test.ts` kiểm các tình huống:
- xuất xong thì trừ tồn ngay;
- nhận thiếu: nhập đủ, lập phiếu trả nháp đúng lô / hạn dùng (`nt-kho-014-tra-phan-nhan-thieu.test.ts`);
- sửa phiếu đã nhận;
- bỏ nhận, từ chối, huỷ;
- cùng chi nhánh thì nhận luôn, trùng kho thì chặn;
- lọc danh sách.
