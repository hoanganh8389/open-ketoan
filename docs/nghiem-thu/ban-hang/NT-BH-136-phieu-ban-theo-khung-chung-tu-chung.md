# NT-BH-136 · Phiếu bán / trả bán (BH10, BH11) theo khung chứng từ chung của MH11
<!-- [2026-12-22 07:33 PM Võ Hoàng] S047-49 — phiếu nháp: BH10 / BH11 sang khung chứng từ chung theo bố cục MH11, viết tiếp NT-BH-036; sáu câu chờ kế toán trưởng (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng (giao diện phiếu bán dùng chung `apps/web/src/components/phieu-hang/`) |
| Màn hình | BH10 Phiếu bán hàng, BH11 Trả lại hàng bán (Thêm / Sửa / Xem) |
| Ngày tạo | 22/12/2026 |
| Trạng thái | **Đã chốt** — mục 3 người chỉ đạo lane 2 chốt; mục 5 **chủ chốt 29/12**: duyệt cả 6 đề xuất Q1–Q6 |
| Viết tiếp | [NT-BH-036](NT-BH-036-phieu-ban-cung-mau-phieu-mua.md) (phiếu bán cùng mẫu phiếu mua cũ), [NT-BH-130](NT-BH-130-bh10-day-du.md) (BH10 đủ như máy bán) |
| Mã việc | S047-49 (PHASE-047, lát 0–2: khung + BH10 / BH11; MH11 sang khung ở lát 3) |

## 1. Hiện trạng

- MH11 (phiếu mua hàng) đã đổi sang bố cục theo mẫu phần mềm kế toán tham khảo: thẻ trên (Phiếu nhập · Hoá đơn · Chi nhánh, kho), ba cột ô, tổng tiền chữ lớn ở góc phải, thẻ dưới (Hàng tiền · Chi phí) có nút Trợ lý, khối dưới lưới (nút dòng, tổng), chân có công tắc *Hiển thị tài khoản*. Bố cục dựng ngay trong `PhieuMuaForm.tsx`, lớp `cx-*` / `uxc-*` ở `apps/web/src/styles/chuan.css`.
- BH10 / BH11 vẫn theo mẫu phiếu mua cũ (NT-BH-036): đầu phiếu lưới sáu ô, thẻ Hàng hoá / Thu tiền / Giao hàng / Điểm / Hoá đơn / Bút toán, cột Trợ lý bên phải, chân tự dựng nút.
- Hai phiếu cùng là chứng từ hàng hoá nhưng nhìn khác nhau; người dùng làm cả mua lẫn bán phải học hai cách.

## 2. Mục tiêu

Một **khung chứng từ chung** ở app (`apps/web/src/components/chung-tu/KhungChungTu.tsx`), lấy markup và lớp `cx-*` của MH11 làm chuẩn; mỗi loại chứng từ khai cấu hình (thẻ, cột ô, cột lưới, tuỳ chọn). Tên các phần theo `document-kit` của lõi (Header, FieldGroup, Tabs, Summary, ActionBar) để sau thay ruột sang lõi mà màn không đổi. Đợt này đưa BH10 / BH11 sang khung — **chỉ giao diện, dữ liệu gửi đi không đổi**.

## 3. So sánh mẫu tham khảo ↔ BH10 (đợt này)

| Phần | Mẫu tham khảo | BH10 đợt này |
|---|---|---|
| Hàng tuỳ chọn | Chưa thu tiền / Thu tiền ngay + hình thức; Kiêm phiếu xuất; Lập kèm hoá đơn | Có đủ. *Kiêm phiếu xuất* hiện tích sẵn và **khoá** (BH10 luôn xuất kho). *Lập kèm hoá đơn* bật / tắt thẻ Hoá đơn (hoá đơn vốn tuỳ chọn); phiếu đã có số hoá đơn / đã phát hành thì không tắt được |
| Thẻ trên | Phiếu bán · Phiếu thu · Hoá đơn | Phiếu bán · Thu tiền (khi có khoản thu) · Hoá đơn (khi *Lập kèm hoá đơn*) · Chi nhánh, kho (ô riêng của mình: chi nhánh, kho, kênh bán, loại bán, phiếu gốc — như thẻ cùng tên của MH11) |
| Cột trái | Khách hàng, tên, địa chỉ, người nộp / nhân viên bán, diễn giải | Khách hàng (ô chọn + thêm nhanh F9), tên khách, địa chỉ (nếu danh mục có), nhân viên bán, diễn giải |
| Cột giữa | Ngày hạch toán, ngày chứng từ, số chứng từ | Ngày, số chứng từ (để trống = tự cấp khi ghi). BH11: phiếu gốc |
| Cột phải | Trạng thái hoá đơn điện tử, tổng tiền thanh toán chữ lớn | Ô trạng thái hoá đơn điện tử (đã có), *Tổng tiền thanh toán* chữ lớn |
| Lưới | Thêm dòng, xoá hết dòng, phân trang, chiết khấu, cột TK | Như MH11: Thêm dòng, Xoá hết dòng, chọn cột; cột TK Nợ / TK Có **chỉ hiển thị** từ bút toán Kernel đã ghi, bật / tắt bằng *Hiển thị tài khoản* |
| Dưới lưới | Tổng tiền hàng, thuế GTGT, tổng thanh toán | Tổng tiền hàng, chiết khấu, thuế GTGT, tổng thanh toán; voucher, đã thu, còn công nợ khi có |
| Chân | Nút theo trạng thái | `ChanChungTu` dùng chung (Ghi · Ghi sổ · Lập điều chỉnh · Huỷ · In · Thoát); không thêm *Bỏ ghi*; phiếu do POS kiểm soát không có nút ghi sổ thẳng — nút hiện theo trạng thái máy chủ |
| Phần riêng của BH10 | — | Trợ lý (kiểm tra, điều chỉnh), khuyến mại, voucher, điểm, kênh bán, ship thu hộ, người mua: còn đủ, đặt ở thẻ / khối phù hợp |

**Chưa hiện ở đợt này** (mẫu có, phiếu bán chưa có dữ liệu — chờ mục 5): ngày chứng từ tách khỏi ngày hạch toán, Nộp vào TK, chiết khấu thương mại trên dòng theo kiểu mẫu, dòng ghi chú, đính kèm, sàn TMĐT / tên shop / điều khoản khác / link tra cứu HĐĐT, hoá đơn máy tính tiền, hoá đơn thay thế, thẻ Giá vốn.

## 4. Điều không được sai

1. Dữ liệu gửi máy chủ khi Ghi / Ghi sổ **giống hệt** trước khi đổi giao diện (thu ngay, chưa thu, có hoá đơn, có khuyến mại / voucher).
2. Không viết số tài khoản trong mã; cột tài khoản trên dòng chỉ đọc kết quả định khoản của Kernel, không cho sửa tay.
3. Điều kiện chặn Ghi, quyền, chế độ Xem / Sửa, phím tắt (F2, Ctrl + S, Esc, F9) giữ nguyên.
4. Màn của module dùng `DocSheet` (BH20, POS hạn mức, voucher) không vỡ; `KhungPhieu` giữ nguyên chữ ký.
5. MH11 nhìn không đổi.

## 5. Đã chốt (chủ chốt 29/12)
<!-- [2026-12-29 08:38 PM Johnny Chu - Chu Hoàng Anh] S047-49 — chủ chốt 29/12 duyệt cả 6 đề xuất Q1–Q6; lát 4 làm theo -->

Chủ dự án duyệt cả 6 đề xuất đúng như cột Đề xuất (29/12/2026). Sổ, định khoản không đổi: Q3 giữ như máy bán, Q6 chỉ đổi cách hiển thị.

| # | Câu hỏi | Đề xuất | Chủ chốt 29/12 |
|---|---|---|---|
| Q1 | Tách **ngày chứng từ** khỏi **ngày hạch toán** trên phiếu bán (như MH11)? Khuyến mại, giá, hạn thanh toán theo ngày nào? | Tách, giống MH11: ngày chứng từ quyết chính sách / giá; ngày hạch toán quyết kỳ ghi sổ | Duyệt — làm ở lát 4 |
| Q2 | **Nộp vào TK** (thu tiền ngay qua ngân hàng): theo hình thức thanh toán đã khai, hay chọn từng phiếu? | Theo hình thức thanh toán (danh mục đã có tài khoản); không cho chọn số tài khoản kế toán trên phiếu | Duyệt — làm ở lát 4 |
| Q3 | **Chiết khấu thương mại** trên dòng bán: hạch toán riêng (5211) hay trừ thẳng vào giá? | Giữ như máy bán hiện nay; nếu đổi thì là sự việc kế toán, làm ở lane 1 qua luật định khoản | Duyệt — giữ như máy bán, không đổi |
| Q4 | Có trường hợp **bán không kiêm phiếu xuất** (xuất kho ở phiếu riêng) không? | Không — BH10 luôn xuất kho; ô *Kiêm phiếu xuất* khoá | Duyệt — đã đúng (ô khoá), test khẳng định |
| Q5 | **Hoá đơn máy tính tiền / hoá đơn thay thế** có đưa vào BH10 không, hay chỉ ở máy bán / BH27? | Chưa đưa; làm ở phiếu riêng khi có nghiệp vụ chốt | Duyệt — chưa đưa vào BH10 |
| Q6 | MH11 có giữ cho **sửa tài khoản trên dòng mua** không (BH10 chỉ hiển thị)? | Đổi MH11 sang chỉ hiển thị khi chuyển MH11 vào khung (lát 3), theo luật không viết số tài khoản | Duyệt — làm ở lát 4 |

## 6. Kết quả mong đợi

| Mục | Mong đợi |
|---|---|
| Mở BH10 Thêm mới | Bố cục như MH11: tuỳ chọn, thẻ trên, ba cột ô + tổng chữ lớn, thẻ dưới + Trợ lý, lưới, khối tổng, chân `ChanChungTu` |
| Mở BH11 Thêm mới | Cùng khung; ô phiếu gốc, tổng "Phải trả khách" |
| Ghi phiếu thu ngay / chưa thu / có hoá đơn / có khuyến mại + voucher | Dữ liệu gửi đi giống hệt trước khi đổi |
| Bật *Hiển thị tài khoản* ở phiếu đã ghi sổ | Cột TK Nợ / TK Có theo bút toán Kernel, chỉ đọc |
| Màn module dùng `DocSheet` | Mở bình thường, không đổi |

## 7. Kết quả chạy
<!-- [2026-12-22 08:17 PM Võ Hoàng] S047-49 — ghi kết quả lát 1–2 (đóng góp) -->

Lát 1–2 đã vào `dev` ở #2469 (22/12/2026). Mã chưa lên `main`.

- **Khung**: `apps/web/src/components/chung-tu/KhungChungTu.tsx`. `KhungPhieu` thành lớp chuyển gọi khung này, chữ ký giữ nguyên. Tệp này mới ở `dev`, `main` chưa có.
- **BH10 / BH11** theo mục 3: hàng tuỳ chọn, thẻ trên, đầu phiếu ba cột + tổng lớn, lưới, dưới lưới, chân `ChanChungTu`. Ô ở mục 4 chưa hiện.
- **Cột TK Nợ / TK Có** chỉ để xem, lấy từ bút toán Kernel đã ghi; phiếu chưa ghi sổ hiện "—".
- **Dữ liệu gửi đi không đổi**:
  - test hàm thuần `duLieuGuiPhieuBan`;
  - chụp so 5 ca (thu ngay, chưa thu, có hoá đơn, KM + voucher, trả hàng), mỗi ca bấm Ghi + Duyệt: thân yêu cầu trước / sau giống hệt.
- **Test**:
  - `s047-49-khung-chung-tu.test.tsx`, `s047-49-phieu-ban-khung.test.tsx`: qua;
  - cả bộ web: 361/363 qua, 2 đỏ có sẵn trên `main`.
- **Câu ở mục 5**: vẫn chờ kế toán trưởng. Phiếu giữ trạng thái Nháp.

### Lát 4 (S047-49, 2026-12-29)
<!-- [2026-12-29 08:38 PM Johnny Chu - Chu Hoàng Anh] S047-49 — chủ chốt 29/12 duyệt cả 6 đề xuất Q1–Q6; lát 4 làm theo -->

- **Q1**: BH10 có hai ô *Ngày hạch toán (*)* (`docDate`: kỳ ghi sổ, số phiếu, thuế mặc định, khoá kỳ) và *Ngày chứng từ* (`ngayChungTu`, trống = bằng ngày hạch toán). Khuyến mại, quà, chính sách không VAT, voucher xét theo ngày chứng từ ở cả màn lẫn máy chủ (lưu nháp `saveSaleDraft`, kiểm voucher, duyệt). Ngày chứng từ sau ngày hạch toán thì chặn Ghi; lùi quá 30 ngày thì nhắc, như MH11. Bút toán vẫn mang ngày hạch toán.
- **Q2**: cạnh hình thức thanh toán hiện *Nộp vào TK* chỉ đọc: tài khoản ngân hàng · TK kế toán khai ở danh mục Hình thức thanh toán. Không có ô chọn trên phiếu.
- **Q3 / Q5**: không đổi. **Q4**: ô *Kiêm phiếu xuất* tích sẵn và khoá (có từ lát 1–2), nay có test.
- **Q6**: MH11 bỏ ô chọn TK Nợ / TK Có / TK thuế trên dòng (và nút chép xuống), chỉ hiển thị. TK đã lưu trên phiếu cũ giữ nguyên nên sổ không đổi.
- **Phép thử sổ trước / sau** (Postgres thật, `apps/api/test/s047-49-ngay-chung-tu.test.ts`): cùng phiếu có và không có ngày chứng từ → số dư từng tài khoản, ngày chứng từ / ngày ghi sổ / kỳ của bút toán giống hệt. Phiếu không có ngày chứng từ lưu y như trước (không thêm ô).
- Test màn: `apps/web/src/components/phieu-hang/s047-49-ngay-ct-nop-tk.test.tsx`.
