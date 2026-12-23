# Trung tâm kiểm soát nội bộ (TC02)

<!-- [2026-12-19 11:25 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-14: hướng dẫn màn TC02 -->

Một chỗ để thấy hai việc nội bộ chưa xong. Màn chỉ xem, không sửa số.

**Mở ở đâu:** menu **Tra cứu → Trung tâm kiểm soát nội bộ**. **Quyền:** xem báo cáo (`reports:read`).

| Thẻ | Cho biết |
|---|---|
| A · Hàng còn chờ nhận | Phiếu chuyển kho đã xuất mà nơi nhận chưa nhận đủ: còn bao nhiêu, giá trị bao nhiêu, đã chờ mấy ngày |
| B · Cặp đơn vị hạch toán | Công nợ nội bộ giữa hai đơn vị: hai phía có ghi khớp nhau không, còn phải thanh toán bao nhiêu |

**Không cộng A với B.** A là hàng đang trên đường, B là tiền hai đơn vị còn nợ nhau.

## Phần trên: trung tâm kiểm soát chuỗi
<!-- [2026-12-21 10:30 PM kiennt] BL-14 — tám chỉ số, năm số phải hành động, cây đơn vị (đóng góp) -->

Kế toán trưởng mở một màn để biết chuỗi đang có bao nhiêu tiền, hàng, nợ và chi phí, số nào chưa đủ dữ liệu, sai ở đâu. Kỳ mặc định là tháng hiện tại.

**Dải vàng:** còn cửa hàng chưa gửi ca của ngày cuối kỳ thì màn ghi rõ đã nhận bao nhiêu trên bao nhiêu cửa hàng, và số tổng chưa gồm các nơi đó. Kỳ tới hôm nay thì xét ngày hôm qua. Máy chủ không có phân hệ bán lẻ thì không có dải này.

**Tám chỉ số** đọc thẳng từ sổ theo phạm vi chi nhánh và kỳ:

| Chỉ số | Tài khoản | Cách tính |
|---|---|---|
| Tiền mặt và tiền gửi | 111, 112 | Số dư cuối kỳ |
| Tiền đang chuyển | 113 | Số dư cuối kỳ |
| Hàng tại kho | 156 | Số dư cuối kỳ (cần quyền xem giá vốn) |
| Hàng đi đường | 1579 | Số dư cuối kỳ (cần quyền xem giá vốn) |
| Vốn nhận từ HO | 3361 | Số dư Có cuối kỳ |
| Chi phí trong kỳ | 641, 642 | Phát sinh trong kỳ, không tính bút toán kết chuyển |
| Phải trả nhà cung cấp | 331 | Số dư Có cuối kỳ |
| Công nợ nội bộ còn mở | 1368 | Phải thu nội bộ còn dư theo từng đơn vị đối ứng, gộp từng chiều, không bù trừ |

Bấm một chỉ số: hiện danh sách chứng từ ngay dưới, gồm dòng *Số dư đầu kỳ* và từng chứng từ trong kỳ. Cộng cả danh sách đúng bằng chỉ số. Bấm một dòng để xem chứng từ và bút toán. Riêng công nợ nội bộ mở thẻ B. Người không có quyền xem giá vốn thấy *không được cấp quyền* ở hai chỉ số hàng, không thấy số 0.

**Năm số phải hành động.** Bấm một số để mở đúng danh sách đó; số trên ô bằng số dòng của danh sách mở ra.

| Số | Mở ra |
|---|---|
| Cửa hàng chưa gửi ca | Sổ ca bán (BH15) |
| Hồ sơ ngoại lệ đang mở | Chưa có nguồn: phần hồ sơ ngoại lệ chưa làm, ô ghi rõ, không hiện 0 |
| Dòng chờ nhận chưa có giá vốn | Thẻ A, lọc *Chỉ dòng chưa có giá vốn* |
| Cặp nội bộ lệch hai bên | Thẻ B, lọc *Chỉ cặp lệch hai bên* |
| Việc không ai làm được | Phân quyền (HT12), thẻ Người dùng (cần quyền quản trị người dùng) |

**Theo đơn vị:** cây theo cơ cấu tổ chức (DM16), từ HO xuống miền, chi nhánh, cửa hàng. Bấm dấu +/− để mở cấp con, bấm một dòng để thu hẹp cả màn về nhánh đó (*Bỏ thu hẹp* để quay ra). Tiền, hàng tại kho, chi phí của cấp cha bằng phần ghi tại chính đơn vị cộng các cấp con. Cột *Dữ liệu tới*: cửa hàng ghi giờ gửi ca cuối (tô vàng nếu chưa gửi), cấp trên ghi số cửa hàng chưa gửi trong nhánh.

Kỳ, chi nhánh, đơn vị đang thu hẹp, chỉ số đang mở, trang, thẻ và các ô lọc nằm trên địa chỉ trang: mở màn khác rồi bấm Quay lại vẫn giữ nguyên.

## Thẻ A

- Phiếu chờ lâu nhất đứng đầu. Mặc định nhìn lại 12 tháng.
- Bấm một dòng để xem chứng từ và bút toán; đóng lại thì bộ lọc còn nguyên.
- **Giá trị đang chờ** để trống khi tháng đó chưa tính giá vốn.
- Cách xử lý: hàng đã tới thì nhận tiếp ở Phiếu chuyển kho (KHO01); không tới đủ thì lập biên bản chênh lệch cũng ở KHO01.

## Thẻ B

| Tình trạng | Nghĩa |
|---|---|
| Lệch hai phía | Hai đơn vị ghi khác số |
| Mới một phía ghi | Một đơn vị đã ghi, đơn vị kia chưa |
| Chưa xác định đơn vị | Chi nhánh chưa gắn với đơn vị nào nên chưa kết luận được |
| Khớp, còn phải thanh toán | Số đúng, còn nợ chưa trả: không phải lỗi |
| Khớp, đã tất toán | Không còn nợ |

- Số của thẻ chỉ tải khi bạn mở thẻ B; đơn vị nhiều cửa hàng có thể phải chờ vài giây.
- Số dư tính tới hết **Đến ngày**, gồm mọi chi nhánh; ô Chi nhánh không áp cho thẻ này.
- Người bị giới hạn theo chi nhánh không xem được thẻ B, vì số của thẻ gồm cả đơn vị khác.
- Tìm chứng từ gây lệch ở Chi tiết công nợ theo đối tượng (ACC40), lọc đối tượng chi nhánh (CN-…).

**Với người phát triển (BL-14):** `GET /api/v1/reports/chain-control?from&to&branchCodes&unit` (tám chỉ số, cây đơn vị: `own` ghi tại đơn vị, `total` cộng cả cấp con) và `GET /api/v1/reports/chain-control/docs?kpi&from&to&branchCodes&unit&page&pageSize`. Mã: `apps/api/src/phan-he/ke-toan/reports/kiem-soat-chuoi.ts`, `modules/tra-cuu/web/screens/TrungTamKiemSoat.tsx`. Test: `apps/api/test/bl-14-trung-tam-kiem-soat.test.ts`, `modules/tra-cuu/test/bl-14-trung-tam-kiem-soat.test.ts`.
