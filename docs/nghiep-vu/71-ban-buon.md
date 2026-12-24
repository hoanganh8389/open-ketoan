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

| Mã | Tên | Nhóm TK | Đơn giá mặc định |
|---|---|---|---|
| XBBUON | Bán buôn cho khách hàng | Thường | Bảng giá |
| XCN | Xuất bán hàng chi nhánh khác | Nội bộ (cờ giá vốn theo giá bán) | Giá vốn tạm tính |
| XCN3 | Trả hàng nội bộ về chi nhánh | Nội bộ (cờ giá vốn theo giá bán) | Giá vốn tạm tính |

- Lý do bán buôn = lý do xuất (loại `out`) có cờ `wholesale`, cộng ba mã trên (có sẵn trong gói nền 1.3.0; đơn vị cũ thêm bằng migration 0271).
- Thêm lý do ở ACC41 → Bán hàng → Thêm ▾ Lý do bán buôn (tích Bán nội bộ khi là chi nhánh khác MST).
- Phiếu Bán buôn không chọn lý do → lý do của cài đặt `bizcity.phieu_ban.wholesale_reason`, trống thì lý do bán mặc định.

## 4. Tài khoản

Tài khoản không nằm trên lý do (một nơi khai: Quy tắc hạch toán ACC41, tài liệu 24). Lý do chỉ chọn nhóm:

| Nhóm | Doanh thu | Thuế | Giá vốn |
|---|---|---|---|
| Thường | Nợ `receivable` (1311) / Có `revenue` (51111) | Có `tax_output` (33311) | Nợ `cogs` (6321) / Có kho — phiếu giá vốn cuối tháng |
| Nội bộ | Nợ `internal_receivable_goods` (13681) / Có `internal_revenue` (51116) | Có `tax_output` | Nợ `internal_cogs` (6326) / Có kho = tiền hàng, ghi ngay, không vào đơn giá vốn bình quân |

ACC41 chế độ Gọn → Bán hàng → **Bán buôn theo lý do**: mỗi lý do hai dòng (doanh thu, giá vốn), sửa TK tại đó (là TK của quy tắc, dùng chung
cho nghiệp vụ Bán hàng / Bán nội bộ). TK trên dòng phiếu vẫn chọn lại được theo luật hiện có.

**Giới hạn:** lý do trả hàng nội bộ (XCN3) hiện ghi phía công nợ nội bộ vào `internal_receivable_goods` như XCN; tách sang phải trả nội bộ (33681)
cần bộ định khoản của lõi nhận thêm cờ trên lý do.

## 5. Quyền

| Việc | Quyền |
|---|---|
| Xem | `phieu-ban:read` |
| Lập / sửa | `phieu-ban:wholesale` (+ `phieu-ban:write`) |
| Ghi sổ | `phieu-ban:wholesale-approve` |
| Lập điều chỉnh, huỷ | `phieu-ban:wholesale-adjust` |

Máy chủ kiểm cả ba quyền trên phiếu Bán buôn (phiếu bán lẻ không đổi).

## 6. Kiểm

`apps/api/test/ban-buon-bh32.test.ts`: lý do gói nền, số BB, bút toán thường / nội bộ, trừ tồn, điều chỉnh đổi cả sổ và kho, 403 khi thiếu quyền.
