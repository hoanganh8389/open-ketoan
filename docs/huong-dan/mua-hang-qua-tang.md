# Quà tặng (MH09)

> **Số phiếu không hoá đơn (04/12/2026):** phiếu nhận quà không hoá đơn, quà tự mua không VAT, xuất quà tặng khách lấy số **dải riêng, đuôi Z** (ví dụ `QT26120001Z`, `NM26120003Z`); phiếu có hoá đơn giữ dải chính liền mạch. Mã hàng nào cũng dùng được — không cần mã đuôi Z. Số đã cấp không đổi khi sửa phiếu. <!-- [2026-12-04 Nguyễn Văn Thủy] HD — docs/nghiep-vu/38 (đóng góp) -->

> Số liệu là **số liệu thật** của đơn vị: phiếu mua **duyệt là ghi sổ** (bút toán, công nợ, kho). Ở bản thử muốn có sẵn 25 tình huống để tập: màn **Tổng quan mua hàng (MH00)** → **Nạp dữ liệu mẫu** (xoá được bằng **Xoá dữ liệu mẫu**).

**Nguồn quà:**

| Nguồn | Ghi nhận bằng |
|---|---|
| NCC tặng theo chương trình | Phiếu *Nhận quà* hoặc dòng KM trên phiếu nhập |
| NCC tặng ngoài hợp đồng (không hoá đơn) | Phiếu *Nhận quà* |
| TGS tự mua | Phiếu nhập (mọi dòng là mã quà Q…) — chọn ở ô **Quà mua có VAT?** trên đầu phiếu (mặc định theo việc phiếu có số hoá đơn hay không, sửa được bất cứ lúc nào) |
| KM người tiêu dùng kèm hoá đơn mua | Dòng *KM người tiêu dùng / quà* trên phiếu nhập |
| Xuất tặng khách | Phiếu *Xuất quà tặng* (ghi chương trình trên dòng) |

**Bảng và cảnh báo:**
- **Chi tiết**: theo mã / chi nhánh / nguồn / chương trình / VAT: nhập, xuất, tồn, đơn giá trị, chứng từ.
- **Tổng hợp**: theo nguồn & VAT, theo chương trình.
- **Cảnh báo**:
  - **xuất vượt tồn** (đỏ): thường do phiếu nhập quà chưa duyệt hoặc xuất sai chương trình;
  - **thiếu / thừa quà** so với số được hưởng theo chương trình mua X tặng Y;
  - **vượt ngân sách**: tổng giá trị quà đã mua / nhận của chương trình lớn hơn ngân sách — báo trên màn này và ngay trên phiếu nhập / nhận quà lúc lập (vàng, không chặn).

**Hạch toán:**
- quà NCC tặng không hoá đơn: Nợ 1561 (kho quà) / Có 711 theo giá trị hợp lý;
- quà tự mua: như hàng mua;
- xuất tặng: chi phí bán hàng hoặc giá vốn theo chương trình.

**Kỳ báo cáo:**
- Chọn từ ngày – đến ngày. Có "từ ngày" thì cột **Đầu kỳ** là tồn trước kỳ.
- **Ngân sách quà**: khai ở Chính sách mua hàng (loại *Ngân sách quà tặng theo chương trình*). Bảng ngân sách hiện đã mua / nhận, đã xuất tặng, còn lại.
