# 70 · Loại trừ nội bộ: luồng sẽ làm
<!-- [2026-12-24 05:10 PM Nguyễn Văn Thủy] LOAI-TRU — luồng bảng loại trừ nội bộ và phiếu chuyển tiền (đóng góp) -->

## Bản chất

- Công ty là một, nhưng sổ chia theo nhiều đơn vị, mỗi đơn vị một MST.
- Hàng và tiền đi giữa hai đơn vị thì **mỗi bên ghi một nửa**.
- Xem riêng từng đơn vị thì đúng. Gộp nhiều đơn vị thì hai nửa bị đếm hai lần.
- **Bảng loại trừ** ghép hai nửa đó lại và gạch đi, chỉ để lại giao dịch với bên ngoài.

```
NGHIỆP VỤ  →  CHỨNG TỪ  →  BÚT TOÁN (mỗi bên 1 nửa)  →  BẢNG LOẠI TRỪ (ghép, gạch)  →  BÁO CÁO GỘP
```

## Luồng dữ liệu

```
① Sổ từng đơn vị (ledger_lines)              KHÔNG ĐỔI — mỗi dòng nội bộ đã có đối tượng "CN-xxx"
② Hàm đọc dòng nội bộ                         MỞ RỘNG — đọc đủ các loại dưới đây, biết đơn vị đối ứng
③ Bảng loại trừ theo kỳ                       MỚI — mỗi kỳ lập một lần (chứng từ, có duyệt),
   (internal_elimination_lines)                     mỗi dòng = cặp đơn vị × loại × số hai bên
④ Báo cáo chọn từ 2 đơn vị                    MỚI — ô "Loại trừ nội bộ": Cộng | Loại trừ | Tổng hợp
```

**Các loại được ghép:**

| Loại | Bên A | Bên B |
|---|---|---|
| Công nợ nội bộ | 136 (phải thu B) | 336 (phải trả A); gộp cả 136/336 của cặp |
| Bán nội bộ | Doanh thu nội bộ 51116 | Giá vốn nội bộ 6326 (ghép trong bên bán) |
| Tiền đang chuyển | 11319 bên chuyển | 11319 bên nhận |
| Hàng đang chuyển | 1579 bên xuất | 1579 bên nhận |
| Vốn cấp | 1361 | 3361 |

## Ba quy tắc

1. **Chỉ loại khi cả hai bên nằm trong phạm vi đang xem.**
   - Xem riêng một đơn vị: không loại gì.
   - Xem hai đơn vị: loại cặp của hai đơn vị đó.
   - Xem cả công ty: loại mọi cặp.
2. **Ghép theo cặp đơn vị, gộp mọi TK nội bộ của cặp.** Không ghép theo từng TK.
3. **Lệch thì hiện ra, không tự cân.**
   - Phần đang chuyển hoặc chưa xác nhận: hiện dòng "Đang chuyển".
   - Phần còn lại: hiện dòng "Chưa khớp", bấm vào xem chứng từ hai bên.

**Không làm:**
- Không ghi bút toán loại trừ vào sổ của đơn vị nào.
- Không đụng tờ khai thuế từng MST.

## Màn hình

- **Bảng loại trừ nội bộ (Kế toán › Tổng hợp)**
  - Chọn kỳ, bấm **Lập bảng**.
  - Ma trận đơn vị × đơn vị, mỗi ô đánh dấu Khớp / Đang chuyển / Chưa khớp.
  - Bấm vào ô để xem chứng từ hai bên.
  - Gửi duyệt, rồi Duyệt.
<!-- [2026-12-24 10:35 PM Nguyễn Văn Thủy] HOP-NHAT — báo cáo hiện lựa chọn Tính cả / Loại trừ nội bộ kèm nhãn nguồn số; Đang chuyển gồm hàng chuyển kho chưa nhận (đóng góp) -->
- **Báo cáo** (Bảng cân đối tài khoản, Tổng hợp công nợ): khi chọn từ 2 đơn vị, đầu báo cáo có hai nút **Tính cả nội bộ | Loại trừ nội bộ** (mặc định Loại trừ), cạnh đó luôn ghi số đang xem là gì (xem mục Lần hợp nhất).
- **Đang chuyển** = tiền chưa xác nhận đã nhận, hoặc hàng của phiếu chuyển kho chưa nhận (trạng thái thật của phiếu: Đã xuất / Đang nhận). Phiếu nhận đủ thì cặp về Khớp.
- **Phiếu chuyển tiền (Q2)**
  - Lọc theo **Chờ xác nhận / Đã xác nhận / Tất cả**; dòng đang chờ tô màu.
  - Cột: số phiếu, ngày, mục đích, số tiền, từ – đến đơn vị và tài khoản, người chuyển, người xác nhận, ngày xác nhận.
  - Dòng cộng ở cuối.
  - Bên nhận bấm **Xác nhận đã nhận** ngay trên dòng.
  - Có nút **Thêm** để lập phiếu mới.

## Lần hợp nhất
<!-- [2026-12-24 10:35 PM Nguyễn Văn Thủy] HOP-NHAT — lần hợp nhất: ai dùng, luồng, người xem thấy gì (đóng góp) -->

Bảng loại trừ đối chiếu sổ cái. **Lần hợp nhất** là chỗ chốt: báo cáo hợp nhất của kỳ loại trừ những gì.

- **Ai dùng:** kế toán tổng hợp lập, kế toán trưởng duyệt (màn **Lần hợp nhất**, Tổng hợp, cạnh Bảng loại trừ nội bộ). Quyền `ke-toan:consolidation-run-read / -create / -approve`.
- **Luồng:** Bảng loại trừ của kỳ đã duyệt → Lập lần hợp nhất: chọn kỳ, chi nhánh gộp, bảng loại trừ đã duyệt, bật / tắt từng loại (công nợ nội bộ, vốn cấp, doanh thu nội bộ, tiền/hàng đang chuyển; lãi chưa thực hiện tắt — chờ chốt cách tính), quyết định từng cặp lệch (**Giữ lại** = chỉ loại phần khớp; **Loại trừ** = loại hết hai bên, ghi chú lý do) → **Ghi** (tính kết quả Cộng / Loại trừ / Hợp nhất theo TK cấp 1–3) → Gửi duyệt → Duyệt. Người lập không tự duyệt.
- Một kỳ chỉ **một lần đã duyệt** có hiệu lực; duyệt lần mới thì lần cũ thành **Bị thay**. Sổ đổi sau khi tính thì phải tính lại mới gửi / duyệt được. Không ghi sổ.
- **Người xem báo cáo thấy gì:** chỉ số cuối, không thấy cấu hình. Cạnh nút Loại trừ nội bộ có nhãn:
  - **Số hợp nhất đã duyệt · HN2611-1** — kỳ (tới ngày cuối tháng) có lần đã duyệt cho đúng các chi nhánh đang xem: loại theo cấu hình của lần đó.
  - **Số tạm, chưa chốt** — chưa có: loại phần khớp theo sổ hiện tại.
  - Chọn **Tính cả nội bộ**: "Cộng thẳng các đơn vị, gồm cả giao dịch nội bộ".
- BCTC tổng hợp (bộ B01/B02/B03) sẽ đọc cấu hình của lần đã duyệt khi nối vào; hiện bộ đó vẫn dùng bộ loại trừ cố định của nó.

## Dữ liệu cho sổ thuế

Người dùng chỉ lập **một phiếu chuyển kho** (hai đầu trên một phiếu). ERP không sinh phiếu bán / nhập riêng. Khi hai chi nhánh **khác MST**, bot (plugin) sổ thuế kéo dữ liệu qua đầu đọc sau rồi tự lập **một hoá đơn bán nội bộ mỗi ngày mỗi cặp chi nhánh xuất → nhập** và phiếu nhập bên kia.

- `GET /api/v1/ke-toan/so-thue/chuyen-kho-khac-mst?from&to&branchCodes` — quyền `ke-toan:tax-feed-read` (chỉ đọc).
- `GET …/chuyen-kho-khac-mst/:key` — một nhóm, khoá `ck-mst:<ngày xuất>:<CN xuất>:<CN nhập>`.
- Mỗi nhóm: MST hai bên (theo ngày xuất), tổng tiền, danh sách phiếu (số, trạng thái, phiên bản, số xuất, số đã nhận, số phiếu XK-VCNB điện tử nếu có), dòng gộp theo mặt hàng.
- Giá = **giá vốn tạm tính** của đầu xuất (Có kho ÷ số lượng); tính lại giá vốn tháng thì số đổi theo.
- `versionHash` băm nội dung hiện tại: điều chỉnh, nhận, huỷ một phiếu trong nhóm → đổi → bot lập lại / điều chỉnh hoá đơn.
- Không lấy: phiếu nháp, từ chối, huỷ; cùng MST; chuyển kho Z và dòng không hoá đơn.

## Còn phải làm tiếp (bước sau)

- Bên mua của bán nội bộ ghi sổ, và tự nối hoá đơn bán ↔ phiếu nhập.
- Bot sổ thuế dùng đầu đọc ở trên để lập hoá đơn nội bộ khác MST (phía sổ thuế).
- Bật ranh giới đơn vị theo MST trên dữ liệu thật (cần duyệt).
