# Kết quả kiểm số và chạy thử hành trình

Chạy lúc 2026-12-20 16:13 UTC bằng `kiem-so-va-hanh-trinh.mjs`. 115 / 115 phép kiểm đạt.

Mã A: tính lại độc lập từ dữ liệu gốc. Mã B: bấm thật trên prototype. Mã C: quét toàn bộ. Đây là bằng chứng của **prototype**, không phải của API hay phân quyền thật.

| Mã | Phép kiểm | Kết quả |
|---|---|---|
| A01 | Đúng 700 cửa hàng, 35 chi nhánh | Đạt |
| A02 | Treo đầu 5, xuất 380, nhận 368, cuối 17 | Đạt |
| A03 | Giá trị đi đường 500.000 + 200.000, 10 hộp chưa có giá | Đạt |
| A04 | Ca 128 giá lần 1 và lần 2 | Đạt |
| A05 | HO và Nghệ An: 100 − 60 = 40 triệu | Đạt |
| A06 | Mua: khớp 10.584.000, còn trả 5.584.000, chờ 216.000, giá nhập 103.000 | Đạt |
| A07 | QR: 600 + 400 = 995 + 5; hoàn 200 còn 800 | Đạt |
| A08 | Cước 60/40 | Đạt |
| A09 | BCTC trước loại trừ: tiền, hàng, phải thu, phải trả | Đạt |
| A10 | Sau loại trừ: tiền 7.180, hàng 1.600, tài sản 8.780; hai khoản nội bộ về 0 | Đạt |
| A11 | Lợi nhuận 2.300 − 1.400 − 120 = 780; loại trừ cộng 2.350 | Đạt |
| B01 | M01: tiền, hàng, đi đường, chi phí, 113 bằng phép tính độc lập | Đạt |
| B02 | M01: công nợ nội bộ gộp từng chiều | Đạt |
| B03 | KPI tien bằng tổng danh sách chứng từ | Đạt |
| B03 | KPI hang bằng tổng danh sách chứng từ | Đạt |
| B03 | KPI di bằng tổng danh sách chứng từ | Đạt |
| B03 | KPI noibo bằng tổng danh sách chứng từ | Đạt |
| B03 | KPI ncc bằng tổng danh sách chứng từ | Đạt |
| B03 | KPI vonNhan bằng tổng danh sách chứng từ | Đạt |
| B03 | KPI chiPhi bằng tổng danh sách chứng từ | Đạt |
| B03 | KPI dangChuyen bằng tổng danh sách chứng từ | Đạt |
| B04 | Tiền từng miền khớp tính độc lập, phần còn lại ghi tại HO | Đạt |
| B05 | KPI mở đúng phiếu CK2600128 | Đạt |
| B06 | Quay lại giữ phạm vi, kỳ, chỉ số | Đạt |
| B07 | KTT giao EXC-0412 | Đạt |
| B08 | Cường thấy việc vừa được giao | Đạt |
| B09 | Chỉ bình luận thì không đóng được | Đạt |
| B10 | Không có bằng chứng thì không nhận giải trình | Đạt |
| B11 | Người giải trình không được tự kiểm tra lại | Đạt |
| B12 | Còn 2 hộp thì kiểm lại không đạt | Đạt |
| B13 | Kho thấy lượng, không thấy tiền | Đạt |
| B14 | Nhận quá số chờ bị từ chối | Đạt |
| B15 | Nhận tiếp 2, còn chờ 0 | Đạt |
| B16 | Gửi trùng không ghi lần hai | Đạt |
| B17 | Kiểm lại đạt | Đạt |
| B18 | Người kiểm lại không tự đóng | Đạt |
| B19 | KTT đóng hồ sơ | Đạt |
| B20 | M10 thuần 0 vẫn "Khớp, còn mở" | Đạt |
| B21 | Về M01: đi đường giảm đúng 200.000 | Đạt |
| B22 | Mở lại phải có lý do | Đạt |
| B23 | Mở lại giữ lịch sử | Đạt |
| B30 | Ảnh hưởng đổi cấp: người mất, hàng treo, đơn vị công nợ | Đạt |
| B31 | Ngày hiệu lực quá khứ bị từ chối | Đạt |
| B32 | Tam Dương đổi cấp đúng ngày 01/01/2027 | Đạt |
| B33 | Khai ánh xạ xong hết trạng thái chưa khai | Đạt |
| B34 | mai ck.duyet CK2600142: duoc | Đạt |
| B34 | mai ck.duyet CK2600143: khong | Đạt |
| B34 | minh ck.duyet CK2600143: duoc | Đạt |
| B34 | ha ck.duyet CK2600142: duoc | Đạt |
| B34 | binh ck.duyet CK2600142: khong | Đạt |
| B34 | binh ck.xuat CK2600136: khong | Đạt |
| B34 | lan ck.nhan CK2600128: duoc | Đạt |
| B34 | yen ck.xem CK2600128: khong | Đạt |
| B34 | an ck.xem CK2600128: khong | Đạt |
| B34 | ha ck.dao CK2600119: khong | Đạt |
| B34 | cuong hs.kiem EXC-0412: khong | Đạt |
| B35 | Uỷ quyền của Hà hết lúc 17:00 | Đạt |
| B36 | Bình kiêm quản lý vẫn không tự duyệt phiếu mình lập | Đạt |
| B37 | Thêm thủ kho 109: hết việc mồ côi | Đạt |
| B38 | Việc đó vào đúng hàng việc của Dũng | Đạt |
| B39 | Dũng xuất được phiếu kho 109 | Đạt |
| B40 | Lúc ký đúng thẩm quyền, hôm nay hết quyền; thiếu ảnh chụp thì không kết luận | Đạt |
| B41 | Số đếm bằng số dòng ở 180 tổ hợp người, lúc, nhóm | Đạt |
| B42 | Chưa có phân công: nói thiếu quyền | Đạt |
| B43 | Nguồn thiếu dữ liệu: không kết luận hết việc | Đạt |
| B44 | Đủ nguồn và hết việc: nói hết việc | Đạt |
| B45 | Đổi kho ngày 20/12: Bình nhận việc kho 109, phiếu bị trả về ghế kho 106 (Dũng) | Đạt |
| B46 | Thu ngân mở M03: chỉ thấy phân công của mình, không thử được quyền người khác | Đạt |
| B50 | M06 còn trả và chờ chốt | Đạt |
| B51 | Chốt giảm: chờ chốt về 0, nợ phần khớp không đổi | Đạt |
| B52 | Thủ kho thấy 98, không thấy giá ở ô nào kể cả dòng cộng | Đạt |
| B53 | HO nhận thiếu 10.000: còn treo và mở hồ sơ | Đạt |
| B54 | Tam Dương chưa gửi: không hiện 0 | Đạt |
| B55 | Nhận bù: số cửa hàng tăng 1, doanh thu tăng đúng ca | Đạt |
| B56 | Doanh thu gốc khớp tính độc lập | Đạt |
| B57 | Thiếu bill: không ghép lệch | Đạt |
| B58 | Ghép xong nghĩa vụ vẫn 1.000.000 | Đạt |
| B59 | Bill trùng không có ô chọn | Đạt |
| B60 | Bỏ ghép cần lý do | Đạt |
| B61 | Bỏ ghép còn dấu vết | Đạt |
| B62 | Nhận một phần 120.000 trên 300.000 | Đạt |
| B63 | Kỳ khoá không bỏ ghép | Đạt |
| B64 | Hoàn sau khoá ghi kỳ 02/2027, còn 800.000 | Đạt |
| B70 | Giá lần 2: 10.500.000 / 10.290.000 / 210.000 | Đạt |
| B71 | Tính lại giá không mở hồ sơ mới | Đạt |
| B72 | M01 đổi theo: 710.000 | Đạt |
| B73 | Sai lô dù đủ tổng | Đạt |
| B74 | Chưa có giá khác 0 | Đạt |
| B75 | Kỳ 11 cuối kỳ treo 5 | Đạt |
| B76 | Tệp xuất của thủ kho không có cột giá trị | Đạt |
| B77 | Duyệt biên bản: hết treo, trạng thái đã xử lý thiếu | Đạt |
| B78 | Trả 40 triệu một chiều: 60 và 100 | Đạt |
| B79 | Bù trừ thiếu biên bản bị từ chối | Đạt |
| B80 | Bù trừ 60 có biên bản: 0 và 40 | Đạt |
| B81 | Hai phiếu lệch ngược 10: chênh ròng 0 vẫn "Lệch thật", 2 chứng từ | Đạt |
| B82 | Theo nhóm giá vốn không có cặp Nghệ An, Hà Tĩnh | Đạt |
| B83 | Theo đơn vị công nợ có thêm cặp 10 triệu; không có nợ giả Phú Thọ, Việt Trì | Đạt |
| B84 | Phân bổ 720.000 và 480.000, chi phí chuỗi 1.200.000 | Đạt |
| B85 | Tỷ lệ khác 100 bị từ chối | Đạt |
| B86 | Người lập không tự duyệt phân bổ | Đạt |
| B87 | KTT duyệt phân bổ | Đạt |
| B90 | Phú Thọ bị chặn khoá | Đạt |
| B91 | Nghệ An khoá được | Đạt |
| B92 | Bộ tổng hợp: tiền, hàng, tài sản, nguồn vốn, lợi nhuận, B03 | Đạt |
| B93 | Loại trừ cộng 2.350 | Đạt |
| B94 | Chênh không căn cứ: không gửi duyệt, không tự cân | Đạt |
| B95 | Người lập không tự duyệt bộ | Đạt |
| B96 | Trả lại cần lý do | Đạt |
| B97 | Bộ bị trả vào hàng việc của người lập | Đạt |
| B98 | Duyệt lần 2, lịch sử còn lần 1 | Đạt |
| B99 | E04: lãi trong hàng tồn 20 | Đạt |
| C01 | 144 tổ hợp vai và màn vẽ được; 52 bị từ chối có lý do | Đạt |
| C02 | Pháp nhân khác không cộng chung | Đạt |
| C03 | Không có nút không làm gì | Đạt |
| C04 | Không có lỗi JavaScript | Đạt |
