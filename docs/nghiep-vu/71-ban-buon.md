# 71 — Chứng từ Bán buôn (BH32)
<!-- [2026-12-24 10:35 PM Nguyễn Văn Thủy] BAN-BUON — luồng chứng từ bán buôn kiêm xuất kho, lý do, tài khoản, tồn kho (đóng góp) -->

## 1. Vì sao có màn riêng

Bán hàng có hai loại hoá đơn: bán lẻ (máy bán POS) và **bán buôn**. Bán buôn không chỉ là bán cho khách hàng: còn xuất bán cho chi nhánh khác MST
và chi nhánh trả hàng nội bộ. Mỗi trường hợp phân biệt bằng **lý do** trên chứng từ — chuẩn bị cho hoá đơn bán nội bộ khác MST lên sổ thuế.

## 2. Một chứng từ, kiêm xuất kho

- Chứng từ Bán buôn = phiếu bán của module phiếu bán (`docType sale`, `phieu-ban:<id>`) có **Loại bán = Bán buôn** và **Lý do** chọn ở đầu phiếu.
  Dùng chung khung với phiếu bán BH10: cùng bảng lưu, cùng vòng đời, cùng cách nộp sổ, cùng mẫu in — không viết song song.
- Không có phiếu xuất kho con. Ghi sổ sinh trong cùng chứng từ: bút toán doanh thu / công nợ / thuế, thu tiền (nếu có) và dòng xuất kho
  (`inventory_movements` kind `sale`) — tồn kho, báo cáo tồn, kiểm tồn âm, giá vốn bình quân tháng tính như mọi phiếu bán.
- Số chứng từ dải riêng: `BB` + yyMM + 6 số, đếm theo chi nhánh × tháng (bộ đếm riêng, không chung với `BH`).
- Vòng đời: Nháp → Ghi sổ; đã ghi sổ thì **Lập điều chỉnh** (phiếu mới, phiếu cũ đảo khi phiếu mới ghi sổ) hoặc **Huỷ** (đảo). Không xoá.

## 3. Lý do

| Mã | Tên | Nhóm | TK phải thu / doanh thu / giá vốn (ngầm định) | Đơn giá mặc định |
|---|---|---|---|---|
| XBBUON | Bán buôn cho khách hàng | Thường | 1311 / 51111 / 6321 | Bảng giá |
| XCN | Xuất bán hàng chi nhánh khác | Nội bộ (cờ giá vốn theo giá bán) | 13681 / 51116 / 6326 | Giá vốn tạm tính |
| XCN3 | Trả hàng nội bộ về chi nhánh | Nội bộ (cờ giá vốn theo giá bán) | 33681 / 51116 / 6326 | Giá vốn tạm tính |

- Lý do bán buôn = lý do xuất (loại `out`) có cờ `wholesale` (gói nền 1.3.0 có sẵn ba mã trên; đơn vị cũ thêm bằng migration 0271).
- Khai, sửa, thêm lý do ở **ACC41 → Hoá đơn bán buôn** (mục riêng ở cột trái). Không có danh mục lý do riêng chỗ khác.
- Phiếu Bán buôn không chọn lý do → lý do của cài đặt `bizcity.phieu_ban.wholesale_reason`, trống thì lý do bán mặc định.

## 4. Tài khoản
<!-- [2026-12-24 11:10 PM Nguyễn Văn Thủy] BAN-BUON — TK theo từng lý do + TK sửa trên dòng phiếu (đóng góp) -->

TK ở ACC41 là **ngầm định**: điền sẵn khi lập phiếu (và khi nghiệp vụ tự sinh bút toán); kế toán sửa được trên phiếu.

- **ACC41 → Hoá đơn bán buôn**: mỗi lý do một nhóm, các dòng Doanh thu · Thuế GTGT đầu ra · Giá vốn hàng bán · Thu tiền / phải thu.
  Bấm dòng (hoặc Sửa) mở hộp lý do: Mã, Tên, Bán nội bộ, **TK phải thu (Nợ)**, **TK doanh thu (Có)**, **TK giá vốn (Nợ)** — chọn TK chi tiết bất kỳ —, Đang dùng.
  TK này lưu trên chính lý do (`posting_reasons.counter_account / revenue_account / expense_account`), đi theo phiên bản chính sách theo ngày hạch toán.
  **+ Thêm → Lý do bán buôn**: TK điền sẵn theo lý do mẫu (XBBUON thường, XCN nội bộ), sửa trước khi ghi.
- **Trên phiếu** (bật "Hiển thị tài khoản" ở chân phiếu): ba cột TK phải thu, TK doanh thu, TK giá vốn trên từng dòng, điền sẵn theo lý do;
  đổi lý do thì dòng chưa sửa tay theo lý do mới, dòng đã sửa giữ nguyên. Ghi phiếu lưu đủ TK đang hiện (`lines[].accounts` → `extra.lineAccounts`).
- **Ghi sổ** (lõi, `sale.rule.ts` + `account-resolver.ts`): mỗi chân lấy TK theo thứ tự **TK trên dòng → TK của lý do bán buôn → TK chung của quy tắc**
  (thường: receivable / revenue / cogs; nội bộ: internal_*). TK sai (không phải TK chi tiết đang dùng) → lỗi gộp, không ghi.
- Thuế đầu ra theo loại thuế (33311); Có kho theo loại kho (1561). Lý do thường: giá vốn ghi ở phiếu giá vốn cuối tháng, cũng theo TK giá vốn của dòng / lý do.
  Lý do nội bộ: giá vốn ghi ngay = tiền hàng, không vào đơn giá vốn bình quân.
- Lý do không phải bán buôn và phiếu bán lẻ BH10 không đổi: TK chung của ACC41.

## 5. Quyền

| Việc | Quyền |
|---|---|
| Xem | `phieu-ban:read` |
| Lập / sửa | `phieu-ban:wholesale` (+ `phieu-ban:write`) |
| Ghi sổ | `phieu-ban:wholesale-approve` |
| Lập điều chỉnh, huỷ | `phieu-ban:wholesale-adjust` |

Máy chủ kiểm cả ba quyền trên phiếu Bán buôn (phiếu bán lẻ không đổi).

## 6. Kiểm

`apps/api/test/ban-buon-bh32.test.ts`: lý do gói nền, số BB, bút toán thường / nội bộ, XCN3 ra Nợ 33681, đổi TK của XCN → phiếu XCN mới theo TK mới
(XBBUON, XCN3 không đổi), TK doanh thu sửa trên dòng → sổ dòng đó theo TK sửa, trừ tồn, điều chỉnh đổi cả sổ và kho, 403 khi thiếu quyền.
