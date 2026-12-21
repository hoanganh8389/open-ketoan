<!-- [2026-12-20 01:52 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — bộ mockup vận hành chuỗi 12 màn -->

# Vận hành chuỗi cửa hàng: từ chứng từ tới báo cáo tổng hợp

Ngày 20/12/2026 · Phiên bản 0.1 · **Chủ dự án đã duyệt mockup 12 màn ngày 20/12/2026; chưa nghiệm thu trên phần mềm thật** · Dữ liệu trong tài liệu là dữ liệu giả lập

> Yêu cầu: rà soát Open-Kế toán cho chuỗi khoảng 700 cửa hàng, làm mockup bấm thử được cho 12 tình huống, khoanh đỏ phần còn thiếu, ghi nghiệp vụ và tiêu chí nghiệm thu.

## 1. Tổng quan nghiệp vụ

Một chuỗi có HO, 3 miền, 35 chi nhánh và 700 cửa hàng. Kế toán trưởng cần trả lời được bốn câu từ một màn: đang có bao nhiêu tiền, hàng và nợ; con số đó đã đủ dữ liệu chưa; sai ở chứng từ nào; ai phải xử lý và tới đâu rồi.

**Phần ghi sổ của Open-Kế toán đã tốt và được giữ nguyên.** Chỗ đứt nằm ở giữa các màn: phát hiện được lệch nhưng không giao được việc, số thuần bằng 0 che mất nghĩa vụ, và màn việc báo "không có việc" khi người dùng thật ra thiếu quyền.

Tài liệu này đề xuất mở rộng các màn có sẵn để nối liền sáu bước: **phát hiện → giao việc → xử lý trên chứng từ → kiểm lại → đóng → con số trên màn tổng đổi theo.** Không thêm menu mới ngoài hồ sơ ngoại lệ (đặt trong TC02) và ghép sao kê (đặt trong Tiền gửi).

**Ba việc nên làm trước**, vì đang có thể khiến người dùng kết luận sai hoặc ghi sai tiền:

1. Màn việc không được báo hết việc khi nguồn việc bị từ chối quyền (BL-01).
2. Đối chiếu nội bộ phải hiện từng chiều và từng chứng từ lệch (BL-02).
3. Chặn ghi một lần thanh toán QR hai lần khi đến từ hai cửa gửi (BL-03).

## 2. Hiện trạng

Đọc mã trên `main` ở commit `117f490b9`, ngày 20/12/2026. Phần chạy thử thực hiện ở `1249699f3` trên cơ sở dữ liệu thử riêng; giữa hai mốc này có thêm K08 (#2188) và S028-32 mới giữ chỗ.

| Đã có, giữ nguyên | Nguồn |
|---|---|
| Cơ cấu tổ chức theo ngày, khai đơn vị công nợ nội bộ | DM16, TI16 · `apps/api/src/modules/co-cau/co-cau.ts` |
| Gán vai trò theo phạm vi và ngày, lịch sử gán, xem quyền của một người | HT12 · `modules/phan-quyen/web/screens/UsersTab.tsx` |
| Hành trình phiếu chuyển kho, bút toán và phiên bản trên sổ chứng từ | KHO01, HT18, ACC3 |
| Đối chiếu đơn mua, phiếu nhập, hoá đơn | MH21, MH11, MH31 |
| Đối soát cặp đơn vị có hai chiều ở tầng cơ sở dữ liệu | `db/migrations/0260_don_vi_cong_no_noi_bo.sql` |
| Phân bổ chi phí chung có chạy thử, duyệt, huỷ | ACC11 |
| Xác nhận nhận tiền theo chi nhánh nhận, từ chối cả lô khi có phiếu ngoài phạm vi | #2188 |

Những điều **đã chạy thử và thấy sai hoặc thiếu** (10 phép đo, [mã đo](bang-chung/do-hien-trang.test.ts)):

| Phép đo | Kết quả thật | Hậu quả |
|---|---|---|
| Cặp đơn vị nợ nhau 100 triệu mỗi chiều | TC02 hiện 0 và 0 | Tưởng đã hết nợ |
| Hai chứng từ lệch ngược nhau 10 triệu | TC02 ghi chênh 0, "khớp"; hàm chi tiết có sẵn thì ra đủ 2 dòng | Sai lệch bị che |
| Cùng nhóm giá vốn, khác đơn vị công nợ | TC02 rỗng, trong khi tính theo đơn vị công nợ ra 10 triệu | Mất nghĩa vụ khi đổi chính sách |
| Phiếu xuất tháng trước còn treo | Không hiện ở báo cáo tháng này | Hàng treo rơi khỏi tầm mắt |
| Biên bản xác nhận mất 2 hộp | HH01 vẫn ghi nhận đủ 100 | Không phân biệt được nhận và mất |
| Cùng bill gửi qua phiếu bán và phiếu thu | Cửa nạp ghi tiền hai lần | Tiền HO nhận hộ bị gấp đôi |
| Bật giới hạn theo chi nhánh | Hàng việc trả lỗi 403, màn lại hiện "Không có việc cần xử lý" | Bỏ sót việc |
| Phiếu chờ nhận | Không vào hàng việc của kho nhận | Không ai biết phải làm |
| Quyền xem báo cáo kho | Hoặc thấy cả giá vốn, hoặc không thấy gì | Không giao được cho thủ kho |
| Hàng chưa có giá | Giá trị xuất trả 0, phần chờ trả trống | Dễ đọc nhầm 0 là không có giá trị |

Chi tiết từng chức năng: [ma trận hiện trạng](MA-TRAN-HIEN-TRANG.md).

## 3. Mục tiêu và phạm vi

**Mục tiêu:** mọi con số tổng bấm được tới chứng từ; mọi sai lệch có người, hạn và điều kiện đóng; mọi lời từ chối nói rõ lý do; báo cáo tổng hợp loại trừ nội bộ mà không chạm sổ riêng.

**Trong phạm vi:** thiết kế 12 tình huống, prototype bấm thử bằng dữ liệu giả lập, đặc tả dữ liệu, 42 yêu cầu và 42 ca nghiệm thu.

**Ngoài phạm vi:** bật chính sách theo đơn vị công nợ (dự kiến 01/01/2027, do chủ dự án quyết); đổi luật ghi sổ; nhập dữ liệu thật; hợp nhất công ty mẹ và con. Prototype **không phải chức năng đã triển khai**.

## 4. Bản đồ tri thức Silk

| Silk | Loại | Dùng cho màn | Quan hệ |
|---|---|---|---|
| [accounting.internal-unit-boundary](../../silk/accounting.internal-unit-boundary.silk.md) 0.2.0 | Business | M02, M08, M10, M12 | Dùng lại ranh giới đơn vị công nợ |
| [accounting.debt-reconciliation](../../silk/accounting.debt-reconciliation.silk.md) 0.2.1 | Business | M01, M10, M12 | Đề nghị bổ sung ca hai chiều và ca lệch che nhau |
| [inventory.stock-transfer](../../silk/inventory.stock-transfer.silk.md) 0.3.0 | Business | M06, M09 | Dùng lại hành trình và đối soát |
| [inventory.short-receipt-return](../../silk/inventory.short-receipt-return.silk.md) 0.2.0 | Business | M05, M09 | Dùng lại biên bản thiếu hàng |
| [inventory.transfer-request](../../silk/inventory.transfer-request.silk.md) 0.2.0 | Business | M09 | Dùng lại đề nghị chuyển hàng |
| [accounting.posting-traceability](../../silk/accounting.posting-traceability.silk.md) 0.3.0 | Business | M01, M09 | Dùng lại đường từ chứng từ tới bút toán |
| [cash.internal-transfer](../../silk/cash.internal-transfer.silk.md) 0.2.0 | Business | M07, M08, M11 | Đề nghị bổ sung ca nhận thiếu tiền |
| [accounting.shared-cost-allocation](../../silk/accounting.shared-cost-allocation.silk.md) 0.1.0 | Business | M11 | Dùng lại phân bổ chi phí chung |
| [sales.pos-line-money](../../silk/sales.pos-line-money.silk.md) 0.1.1 | Business | M07 | Dùng lại tiền từng dòng bán |
| [purchasing.purchase-policy](../../silk/purchasing.purchase-policy.silk.md) 0.2.0 | Business | M06 | Liên quan giá mua, không thay đổi |
| [trust.action-authorization](../../silk/trust.action-authorization.silk.md) 0.2.0 | Trust | M03, M04, M05 | Đề nghị bổ sung ca từ chối có lý do |

Chưa Silk nào phủ hai phần: **vòng đời hồ sơ ngoại lệ** và **bảng loại trừ báo cáo tổng hợp**. Không Silk nào được đánh dấu đã kiểm chứng từ tài liệu này.

## 5. Phần còn thiếu

| Phần thiếu | Màn | Việc trong backlog |
|---|---|---|
| Phân biệt hết việc, thiếu quyền, thiếu dữ liệu | M04 | BL-01 |
| Công nợ nội bộ từng chiều, từng chứng từ, tuổi nợ | M10 | BL-02 |
| Chặn trùng thanh toán giữa hai cửa gửi | M08 | BL-03 |
| Người lập không tự duyệt phiếu của mình | M03 | BL-04 |
| Hồ sơ ngoại lệ có giao việc và điều kiện đóng | M05 | BL-05 |
| Hàng treo đầu kỳ, theo lô; tách nhận và mất | M09 | BL-06 |
| Nối ca bán với phiếu nộp và số thực nhận | M07 | BL-07 |
| Độ đủ dữ liệu từng cửa hàng | M01, M07 | BL-08 |
| So bốn bên khi mua giao thẳng | M06 | BL-09 |
| Mục đích chuyển tiền; bảng gộp vốn, phí, nghĩa vụ | M11 | BL-10 |
| Đơn vị nào đủ điều kiện khoá kỳ | M12 | BL-11 |
| Loại trừ, duyệt, phiên bản của báo cáo tổng hợp | M12 | BL-12 |
| Quyền thấy lượng nhưng không thấy giá | M06, M09 | BL-13 |
| Số theo cây đơn vị, bấm tới chứng từ | M01 | BL-14 |
| Hồ sơ đơn vị theo ngày, xem trước ảnh hưởng | M02 | BL-15 |
| Giải thích quyền, hạn mức theo người, uỷ quyền, quyền lúc ký | M03 | BL-16 |
| Việc đúng ghế, đúng phía | M03, M04 | BL-17 |
| Sao kê và ghép bill QR | M08 | BL-18 |
| Hành trình phân biệt nhân quả; nhận tiếp ngay trên phiếu | M09 | BL-19 |

## 6. Quy trình nghiệp vụ

![Vòng xử lý một sai lệch](hinh/quy-trinh-ngoai-le.svg)

1. Kế toán trưởng thấy hàng đi đường 700.000 đồng ở M01, trong đó có 2 hộp chênh của phiếu CK2600128.
2. Bấm vào con số để tới chứng từ, mở hồ sơ EXC-0412, giao cho cửa hàng trưởng kèm hạn.
3. Cửa hàng trưởng thấy việc ở M04, giải trình và gắn bằng chứng.
4. Kho nhận tiếp 2 hộp còn thiếu ở M09. Kế toán nội bộ kiểm lại; còn chênh thì không cho qua.
5. Kế toán trưởng đóng hồ sơ. Hàng đi đường ở M01 giảm đúng 200.000 đồng.

Nhánh khác: không tìm thấy hàng thì lập biên bản thiếu và người khác duyệt; chứng từ phát sinh lệch lại thì mở lại hồ sơ cũ, giữ nguyên lịch sử.

![Đường đi của ca CK2600128](hinh/duong-chung-tu.svg)

## 7. Kết quả mong đợi

| Người dùng | Sau khi làm xong |
|---|---|
| Kế toán trưởng | Từ con số tổng tới chứng từ sai trong hai lần bấm; biết đơn vị nào chưa gửi dữ liệu |
| Kế toán nội bộ | Thấy riêng từng chiều nợ, không còn chênh lệch bị bù trừ ngầm |
| Kế toán chi nhánh | Biết đơn vị mình còn vướng gì trước khi khoá kỳ |
| Cửa hàng trưởng, thủ kho | Mở lên là thấy việc của mình; thủ kho làm được việc mà không thấy giá vốn |
| Kiểm soát nội bộ | Chứng minh được ai có quyền gì tại lúc ký |

## 8. Mockup

Vùng khoanh đỏ có số là phần đề xuất bổ sung. Phần không khoanh là phần hiện có, dùng lại. Ảnh cỡ lớn của mọi trạng thái: [bản có khoanh đỏ](man-hinh-ban-ba.pdf) và [bản sạch](man-hinh-ban-sach.pdf). Mở [prototype](prototype/index.html) để bấm thử.

<!-- sinh:man -->

### M01. Trung tâm kiểm soát chuỗi

**Sửa màn có sẵn.** Xuất phát: TC02 /app/tra-cuu/kiem-soat-noi-bo, HH01, Bảng điều khiển. Mã việc hiện có: PHASE-048 · W5; PHASE-028 · S028-19.

> Là kế toán trưởng, tôi mở một màn để biết chuỗi đang có bao nhiêu tiền, hàng, nợ và chi phí, số nào chưa đủ dữ liệu, sai ở đâu và ai đang xử lý.

![Trung tâm kiểm soát chuỗi: Kế toán trưởng mở toàn chuỗi](anh/ba/m01.png)

*Hình 1. Kế toán trưởng mở toàn chuỗi. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

![Trung tâm kiểm soát chuỗi: Thủ kho mở màn này: nói rõ thiếu quyền, không hiện số 0](anh/ba/m01-khong-quyen.png)

*Hình 2. Thủ kho mở màn này: nói rõ thiếu quyền, không hiện số 0. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

| Vùng đỏ | Phần bổ sung | Nghiệp vụ | Yêu cầu |
|---|---|---|---|
| 1 | Độ đủ của dữ liệu | Số tổng chỉ có nghĩa khi biết bao nhiêu cửa hàng đã gửi. | FR21 |
| 2 | Tám chỉ số bấm được tới chứng từ | Tiền, hàng, vốn, chi phí, công nợ đọc từ sổ theo phạm vi và kỳ. | FR22 |
| 3 | Năm số phải hành động | Thiếu dữ liệu, ngoại lệ, thiếu giá, lệch hai bên, việc mồ côi. | FR23 |
| 4 | Cây đơn vị có người xử lý | Cuộn từ HO tới miền, chi nhánh, cửa hàng. | FR24 |

| Mục | Nội dung |
|---|---|
| Nguồn số | ledger_lines theo chi nhánh; bizcity_transfer_reconciliation; bizcity_internal_pair_reconciliation; last_seen_at của máy POS; entity_tasks |
| Quyền | reports:read theo phạm vi; giá trị hàng cần ke-toan:gia-von-xem |
| Khi thiếu dữ liệu | Ghi rõ số cửa hàng chưa gửi và nói số tổng chưa gồm các nơi đó; hàng chưa có giá ghi theo số hộp |
| Ngoại lệ | Phiếu treo từ kỳ trước; chênh ròng bằng 0 nhưng có chứng từ lệch; việc không ai làm được |
| Đường truy vết | KPI, danh sách chứng từ, bút toán; KPI nội bộ sang M10, hàng đi đường sang M09 |
| API đã có | GET /reports/dashboard, /reports/stock-transfers, /reports/internal-pairs |
| API còn thiếu | Số theo cây đơn vị, giờ nhận dữ liệu từng cửa hàng, danh sách chứng từ của một KPI |
| Phụ thuộc open-silk | open-silk: entity_tasks (Δ4) |
| Silk | accounting.posting-traceability, accounting.debt-reconciliation |

### M02. Cơ cấu tổ chức và đơn vị công nợ

**Sửa màn có sẵn.** Xuất phát: DM16 /danh-muc/so-do-to-chuc, TI16 /app/thiet-lap/don-vi-cong-no. Mã việc hiện có: PHASE-048 · 24; PHASE-028 · 82.

> Là kế toán trưởng, tôi mở một cửa hàng và thấy nó thuộc ai, mua từ đâu, kho nào cấp, tính giá vốn và công nợ với ai, khai thuế thế nào; đổi cấp quản lý thì thấy ảnh hưởng trước khi lưu.

![Cơ cấu tổ chức và đơn vị công nợ: Hồ sơ một cửa hàng](anh/ba/m02.png)

*Hình 3. Hồ sơ một cửa hàng. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

![Cơ cấu tổ chức và đơn vị công nợ: Cùng cửa hàng tại ngày 01/01/2027, sau khi đổi chi nhánh quản lý](anh/ba/m02-ngay-doi.png)

*Hình 4. Cùng cửa hàng tại ngày 01/01/2027, sau khi đổi chi nhánh quản lý. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

| Vùng đỏ | Phần bổ sung | Nghiệp vụ | Yêu cầu |
|---|---|---|---|
| 1 | Hồ sơ đơn vị tại một ngày | Bốn quan hệ quản lý, giá vốn, công nợ, thuế khai riêng và nói rõ kế thừa từ đâu. | FR25 |
| 2 | Xem ảnh hưởng trước khi đổi cấp | Người mất quyền, việc mở, hàng đang đi, nhóm giá vốn, đơn vị công nợ. | FR26 |
| 3 | Danh sách thiếu ánh xạ | Đơn vị chưa khai phải được xử lý trước khi bật cách ghi theo đơn vị công nợ. | FR27 |

| Mục | Nội dung |
|---|---|
| Nguồn số | branches, phiên bản cơ cấu theo ngày, internal_units, branches.accounting_unit_id |
| Quyền | Xem: danh mục chi nhánh; sửa: settings:write |
| Khi thiếu dữ liệu | Chưa khai đơn vị công nợ hiện chữ đỏ "Chưa khai", không tự suy từ tỉnh hay mã số thuế |
| Ngoại lệ | Cùng đơn vị công nợ khác nhóm giá vốn và ngược lại; cửa hàng trực thuộc HO |
| Đường truy vết | Từ đơn vị sang người phụ trách, việc mở, hàng đang đi |
| API đã có | GET /api/v1/co-cau, GET và PUT /api/v1/co-cau/internal-units |
| API còn thiếu | Hồ sơ gộp tại một ngày, xem trước ảnh hưởng, ô sửa nhóm giá vốn có ngày hiệu lực |
| Phụ thuộc open-silk | Không |
| Silk | accounting.internal-unit-boundary |

### M03. Phân quyền và thử quyền

**Sửa màn có sẵn.** Xuất phát: HT12 /app/phan-quyen/vai-tro. Mã việc hiện có: PHASE-028 · S028-19, 82 §2.

> Là kế toán trưởng, tôi giao đúng người, đúng kho, đúng phía, đúng hạn mức, đúng ngày; và chứng minh được vì sao một người được hoặc không được duyệt.

![Phân quyền và thử quyền: Vì sao Mai không duyệt được phiếu 60 triệu](anh/ba/m03-thu.png)

*Hình 5. Vì sao Mai không duyệt được phiếu 60 triệu. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

![Phân quyền và thử quyền: Quyền lúc ký so với hôm nay](anh/ba/m03-luc-ky.png)

*Hình 6. Quyền lúc ký so với hôm nay. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

| Vùng đỏ | Phần bổ sung | Nghiệp vụ | Yêu cầu |
|---|---|---|---|
| 1 | Thử quyền có lý do | Trả từng bước: vai trò, hiệu lực, phạm vi, phía, hạn mức, kiêm nhiệm, trạng thái, kỳ. | FR28 |
| 2 | Phân công nhiều chiều | Một dòng gồm người, vai trò, phạm vi tới kho, phía, hạn mức, ngày giờ. | FR29 |
| 3 | Việc không ai làm được | Đổi người có thể để lại ghế trống. | FR30 |
| 4 | Uỷ quyền theo giờ | Uỷ quyền có hạn mức riêng, tự hết hiệu lực, không cho phép tự duyệt phiếu mình lập. | FR31 |
| 5 | Quyền lúc ký so với hôm nay | Chữ ký đúng thẩm quyền lúc ký vẫn đúng khi người đó chuyển việc. | FR32 |

| Mục | Nội dung |
|---|---|
| Nguồn số | user_role_assignments (vai trò, phạm vi tới kho, từ ngày đến ngày), role_permissions, kết quả explain() của bộ tính quyền open-silk |
| Quyền | users:write |
| Khi thiếu dữ liệu | Chứng từ ký trước khi lưu bằng chứng: "Không kết luận được" |
| Ngoại lệ | Hai kho cùng chi nhánh; người kiêm hai vai trò; uỷ quyền hết giờ; ghế trống sau khi đổi người |
| Đường truy vết | Từ phân công sang việc của người đó (M04) và chứng từ đã ký |
| API đã có | GET /api/v1/users, POST /api/v1/users/{id}/roles, GET /api/v1/roles, mục Xem như trên HT12 (GET /api/v1/users/{id}/effective-permissions) |
| API còn thiếu | API trả lời được hay không được trên một chứng từ cụ thể kèm từng bước, hạn mức theo người, uỷ quyền theo giờ, che trường, ảnh chụp thẩm quyền lúc ký |
| Phụ thuộc open-silk | open-silk: Δ1 uỷ quyền, Δ2 điều kiện kiêm nhiệm, Δ3 bằng chứng |
| Silk | trust.action-authorization |

### M04. Việc của tôi

**Sửa phần có sẵn.** Xuất phát: Thanh "Nghiệp vụ cần xử lý" (layout/rail/ViecPanel.tsx), /api/v1/queue. Mã việc hiện có: PHASE-028 · 82 §2 Δ4.

> Là nhân viên ở bất kỳ ghế nào, tôi mở lên là thấy việc tôi phải làm, việc chờ tôi duyệt, việc tôi đang chờ, việc bị trả và việc quá hạn; khi trống tôi biết là hết việc hay thiếu quyền, thiếu dữ liệu.

![Việc của tôi: Hàng việc của kế toán trưởng](anh/ba/m04.png)

*Hình 7. Hàng việc của kế toán trưởng. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

![Việc của tôi: Chưa có phân công khác với hết việc](anh/ba/m04-khong-quyen.png)

*Hình 8. Chưa có phân công khác với hết việc. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

| Vùng đỏ | Phần bổ sung | Nghiệp vụ | Yêu cầu |
|---|---|---|---|
| 1 | Năm nhóm việc, số đếm bằng danh sách | Danh sách tính từ chính bộ quyền ở M03. | FR33 |
| 2 | Trạng thái từng nguồn việc | Lỗi 403 hoặc dữ liệu chưa tới không được hiện thành "Không có việc cần xử lý". | FR34 |

| Mục | Nội dung |
|---|---|
| Nguồn số | queue, entity_tasks, trạng thái chứng từ, bộ tính quyền |
| Quyền | Mỗi người chỉ đọc việc của mình |
| Khi thiếu dữ liệu | Ba câu khác nhau: hết việc, không được cấp quyền, chưa nhận đủ dữ liệu |
| Ngoại lệ | Phiếu bị trả khi người lập đã chuyển kho: việc theo ghế, không theo người |
| Đường truy vết | Mở thẳng chứng từ hoặc hồ sơ |
| API đã có | GET /api/v1/queue/mine, /queue/items, /queue/summary, /purchase/todo, /alerts |
| API còn thiếu | Nguồn chuyển kho, nộp tiền, hồ sơ ngoại lệ; hạn và người giữ; trạng thái từng nguồn |
| Phụ thuộc open-silk | open-silk: entity_tasks và due_at (Δ4) |
| Silk | trust.action-authorization |

### M05. Hồ sơ ngoại lệ

**Bổ sung trong TC02.** Xuất phát: Nối từ TC02, KHO01, BH15; chưa có thực thể hồ sơ ngoại lệ. Mã việc hiện có: Chưa có mã việc, đề xuất ở backlog BL-05.

> Là kế toán trưởng, tôi giao một sai lệch cho đúng ghế kèm hạn, theo dõi giải trình và bằng chứng, và chỉ đóng khi chứng từ gốc đã hết lệch.

![Hồ sơ ngoại lệ: Hồ sơ đang chờ kiểm lại](anh/ba/m05.png)

*Hình 9. Hồ sơ đang chờ kiểm lại. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

| Vùng đỏ | Phần bổ sung | Nghiệp vụ | Yêu cầu |
|---|---|---|---|
| 1 | Một hồ sơ, tách ba vai | Người đang giữ hàng, người thực hiện và người chịu trách nhiệm là ba câu hỏi khác nhau. | FR35 |
| 2 | Bước tiếp theo và điều kiện đóng | Giao, nhận việc, giải trình kèm bằng chứng, chuyển cấp, kiểm lại, đóng. | FR36 |
| 3 | Lịch sử không sửa được | Mở lại giữ nguyên các bước cũ. | FR37 |

| Mục | Nội dung |
|---|---|
| Nguồn số | entity_tasks gắn chứng từ gốc; phần còn lại đọc từ hàm đối soát |
| Quyền | Giao: kế toán nội bộ, KTT; giải trình: ghế được giao; kiểm lại: người khác; đóng: KTT |
| Khi thiếu dữ liệu | Chưa có giá: hồ sơ loại "Chưa có giá vốn", giá trị ghi "Chưa có giá" |
| Ngoại lệ | Ghế trống; quá hạn; mở lại; đổi giá không mở hồ sơ thứ hai |
| Đường truy vết | Hồ sơ sang phiếu, phiếu xuất, nhận, biên bản, bút toán |
| API đã có | Biên bản thiếu hàng ở KHO01; ctx.notify; workflow YAML có sod |
| API còn thiếu | Danh sách, giao, nhận, giải trình, kiểm lại, đóng, mở lại |
| Phụ thuộc open-silk | open-silk: core.task.* và due_at (Δ4) |
| Silk | inventory.short-receipt-return, trust.action-authorization |

### M06. Mua HO, giao thẳng cửa hàng

**Sửa màn có sẵn.** Xuất phát: MH21 /mua-hang/doi-chieu, MH11, MH31. Mã việc hiện có: Đề xuất BL-09.

> Là người mua ở HO, tôi đặt 100 hộp giao thẳng cửa hàng, cửa hàng nhận 98, hoá đơn 100; tôi cần biết trả bao nhiêu, 2 hộp đang ở đâu và hàng ghi kho nơi nào.

![Mua HO, giao thẳng cửa hàng: Đặt 100, nhận 98, hoá đơn 100](anh/ba/m06.png)

*Hình 10. Đặt 100, nhận 98, hoá đơn 100. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

| Vùng đỏ | Phần bổ sung | Nghiệp vụ | Yêu cầu |
|---|---|---|---|
| 1 | So bốn bên | Đặt, nhận, hoá đơn, trả tiền trên cùng đơn. | FR38 |
| 2 | Phần khớp và phần chờ chốt | Không trả tiền phần chưa nhận. | FR39 |
| 3 | Một nơi ghi tồn | HO đứng tên mua không có nghĩa HO có hàng. | FR40 |

| Mục | Nội dung |
|---|---|
| Nguồn số | purchase_documents, stock_moves, ledger 331 |
| Quyền | mua-hang; giá cần quyền xem giá |
| Khi thiếu dữ liệu | Thiếu hoá đơn: cột hoá đơn ghi "Chưa có" |
| Ngoại lệ | Hoá đơn vượt thực nhận; trả một phần; cước chia theo thực nhận |
| Đường truy vết | Đơn, phiếu nhập, hoá đơn, uỷ nhiệm chi, bút toán |
| API đã có | GET /api/v1/purchase/documents, GET /api/v1/purchase/invoices; màn đối chiếu đơn, nhận, hoá đơn |
| API còn thiếu | Cột thanh toán, nơi chịu nợ khác nơi nhận, phần chờ chốt |
| Phụ thuộc open-silk | Không |
| Silk | purchasing.purchase-policy, inventory.stock-transfer |

### M07. Ca bán và nộp tiền

**Sửa màn có sẵn.** Xuất phát: BH15 /app/pos/ca-ban, Q2. Mã việc hiện có: Đề xuất BL-07, BL-08.

> Là kế toán chi nhánh, tôi đối chiếu ca bán của từng cửa hàng từ POS tới tiền thật về HO, và biết cửa hàng nào chưa gửi dữ liệu.

![Ca bán và nộp tiền: Đối chiếu một ca của CH Sơn Dương](anh/ba/m07.png)

*Hình 11. Đối chiếu một ca của CH Sơn Dương. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

![Ca bán và nộp tiền: Cửa hàng chưa gửi dữ liệu](anh/ba/m07-chua-gui.png)

*Hình 12. Cửa hàng chưa gửi dữ liệu. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

| Vùng đỏ | Phần bổ sung | Nghiệp vụ | Yêu cầu |
|---|---|---|---|
| 1 | So năm bên cho từng hình thức | POS, chứng từ, tiền đã nhận, sao kê, sổ cái. | FR41 |
| 2 | Tiền đang ở đâu và số thực nhận | Nộp chưa phải là đã tới HO hay ngân hàng. | FR42 |

| Mục | Nội dung |
|---|---|
| Nguồn số | pos_shifts, sale documents, cash_transfers, ledger 111, 113, 131 |
| Quyền | Ca bán theo chi nhánh; xác nhận tiền theo chi nhánh nhận (#2188) |
| Khi thiếu dữ liệu | Cửa hàng chưa gửi ghi "Chưa nhận", không ghi 0 |
| Ngoại lệ | Hoàn sau chốt ca; nhận thiếu tiền; lệch két |
| Đường truy vết | Ca, chứng từ, phiếu nộp, xác nhận, bút toán |
| API đã có | GET /api/v1/m/pos/admin/shifts, GET /api/v1/documents/cash-transfers |
| API còn thiếu | Khoá nối ca với phiếu nộp, số thực nhận, danh sách cửa hàng chưa gửi |
| Phụ thuộc open-silk | open-pos gửi mã ca |
| Silk | sales.pos-line-money, cash.internal-transfer |

### M08. Ghép QR với sao kê

**Màn mới trong Tiền gửi.** Xuất phát: Mở rộng QUY20 của S048-23 (#2229: ghép bill với lần tiền về); chưa có bảng, API sao kê. Mã việc hiện có: PHASE-048 · S048-23 (xong #2229, không gồm sao kê); BL-18, BL-03.

> Là kế toán nội bộ, tôi ghép nhiều bill QR với một dòng báo có đã trừ phí, để biết bill nào tiền đã về và HO còn phải trả cửa hàng bao nhiêu.

![Ghép QR với sao kê: Hai bill ghép một dòng báo có](anh/ba/m08.png)

*Hình 13. Hai bill ghép một dòng báo có. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

| Vùng đỏ | Phần bổ sung | Nghiệp vụ | Yêu cầu |
|---|---|---|---|
| 1 | Ghép nhiều bill với một báo có | Tổng bill phải bằng báo có cộng phí. | FR43 |
| 2 | Nghĩa vụ 136/336 không hết khi tiền về | Tiền về HO làm HO nợ cửa hàng. | FR44 |
| 3 | Bỏ ghép có lý do, có dấu vết | Ghép nhầm là chuyện thường, xoá dấu là rủi ro. | FR45 |

| Mục | Nội dung |
|---|---|
| Nguồn số | Chứng từ bán, sao kê ngân hàng (chưa có), ledger 112, 113, 136, 336 |
| Quyền | Ghép: kế toán nội bộ; khoá: KTT |
| Khi thiếu dữ liệu | Dòng sao kê chưa ghép nằm nguyên trong danh sách chờ |
| Ngoại lệ | Trùng mã thanh toán, nhận một phần, hoàn sau khoá kỳ, bỏ ghép |
| Đường truy vết | Bill, dòng ghép, sao kê, bút toán |
| API đã có | Định khoản tiền HO nhận hộ khi bật mapping (company-receipt.ts, S048-21); xác nhận đã thu bằng tay ở ACC14 (receipt-confirmation.ts); QUY20 ghép nhiều bill với một lần tiền về, bỏ lần tiền về thì đảo (modules/doi-soat-qr, S048-23) |
| API còn thiếu | Nhập sao kê, ghép theo dòng báo có trừ phí, bỏ ghép có lý do, chặn trùng mã thanh toán giữa hai cửa gửi |
| Phụ thuộc open-silk | Chỉ chạy khi bật mapping |
| Silk | accounting.internal-unit-boundary, cash.internal-transfer |

### M09. Truy vết chuyển kho

**Sửa màn có sẵn.** Xuất phát: KHO01 /kho/chuyen-kho, HT18 /he-thong/so-chung-tu, HH01, ACC3. Mã việc hiện có: PHASE-048 · W5, S048-17.

> Là kế toán, tôi lần một phiếu chuyển từ đề nghị tới bút toán, thấy hai bên theo từng lô, và biết hàng treo từ kỳ trước còn bao nhiêu.

![Truy vết chuyển kho: Một phiếu, hai bên, theo lô](anh/ba/m09.png)

*Hình 14. Một phiếu, hai bên, theo lô. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

![Truy vết chuyển kho: Treo đầu kỳ tới cuối kỳ](anh/ba/m09-treo.png)

*Hình 15. Treo đầu kỳ tới cuối kỳ. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

| Vùng đỏ | Phần bổ sung | Nghiệp vụ | Yêu cầu |
|---|---|---|---|
| 1 | Treo đầu kỳ tới cuối kỳ | Phiếu xuất tháng trước vẫn là việc của tháng này. | FR46 |
| 2 | Hành trình phân biệt nhân quả | Chung mã giao dịch chưa phải là sinh ra nhau. | FR47 |
| 3 | Hai bên theo lô, theo lần giá | Giao, nhận, chờ trên từng dòng. | FR48 |
| 4 | Nhận tiếp, gửi trùng, đảo, kỳ khoá | Mỗi thao tác kiểm quyền và kỳ. | FR49 |

| Mục | Nội dung |
|---|---|
| Nguồn số | business_documents, bizcity_doc_lines, stock_moves.line_key, hàm đối soát điều chuyển |
| Quyền | Lượng: kho:chuyen-kho-xem; giá trị: gia-von-xem; bút toán: ledger:read |
| Khi thiếu dữ liệu | Chưa có giá vốn: chữ "Chưa có giá", không có bút toán 0 đồng |
| Ngoại lệ | Nhận tiếp, gửi trùng, đảo, sai lô bù nhau, giá tính lại |
| Đường truy vết | DC-001, AP-01, CK2600128, XK-037, NK-052, BB-017, EXC-0412 |
| API đã có | GET /api/v1/business-documents/detail, GET /api/v1/business-documents/journey, /reports/stock-transfers; hành trình trên HT18; bảng dòng chứng từ |
| API còn thiếu | Treo đầu kỳ, lô và phiên bản trên cùng màn, phân biệt quan hệ sinh ra và cùng giao dịch |
| Phụ thuộc open-silk | open-silk: maskFields |
| Silk | inventory.stock-transfer, accounting.posting-traceability, inventory.transfer-request |

### M10. Công nợ nội bộ hai chiều

**Sửa màn có sẵn.** Xuất phát: TC02 thẻ B. Mã việc hiện có: PHASE-048 · 19, 22, 24; đề xuất BL-02.

> Là kế toán nội bộ, tôi xem hai đơn vị nợ nhau bao nhiêu theo từng chiều và từng chứng từ, để không nhầm số thuần bằng 0 là đã hết nợ.

![Công nợ nội bộ hai chiều: Hai đơn vị nợ nhau 100 triệu mỗi chiều](anh/ba/m10.png)

*Hình 16. Hai đơn vị nợ nhau 100 triệu mỗi chiều. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

![Công nợ nội bộ hai chiều: Hai chứng từ lệch ngược nhau, chênh ròng 0 vẫn là lệch](anh/ba/m10-lech.png)

*Hình 17. Hai chứng từ lệch ngược nhau, chênh ròng 0 vẫn là lệch. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

| Vùng đỏ | Phần bổ sung | Nghiệp vụ | Yêu cầu |
|---|---|---|---|
| 1 | Gộp hai chiều và đếm chứng từ lệch | Số thuần che mất nghĩa vụ và sai lệch. | FR50 |
| 2 | Chi tiết từng chiều có tuổi nợ | Hai sổ ghi gì, đã trả gì, còn gì. | FR51 |
| 3 | Trả một chiều, bù trừ có biên bản | Không tự cấn trừ. | FR52 |

| Mục | Nội dung |
|---|---|
| Nguồn số | bizcity_internal_pair_detail, bizcity_internal_pair_exceptions (đã có trong CSDL) |
| Quyền | reports:read theo phạm vi một trong hai bên |
| Khi thiếu dữ liệu | Chưa khai đơn vị công nợ: trạng thái riêng, không xếp vào khớp |
| Ngoại lệ | Lệch ngược chiều che nhau; một phía; đang chuyển có căn cứ |
| Đường truy vết | Cặp, chiều, chứng từ, lần trả, biên bản bù trừ |
| API đã có | GET /api/v1/reports/internal-pairs (số thuần, viết cứng cost_group); hàm chi tiết theo chứng từ |
| API còn thiếu | API chi tiết theo chiều, tuổi nợ, bù trừ; đọc đúng chính sách đang áp |
| Phụ thuộc open-silk | Không |
| Silk | accounting.debt-reconciliation, accounting.internal-unit-boundary |

### M11. Vốn, tiền và chi phí nội bộ

**Sửa màn có sẵn.** Xuất phát: Q2 /quy/phieu-chuyen-tien, ACC11, ACC33. Mã việc hiện có: PHASE-048 · S048-20; đề xuất BL-10.

> Là kế toán trưởng, tôi phân biệt vốn cấp, giá vốn hàng, chi phí kỳ và nghĩa vụ thanh toán, để không cộng chi phí hai lần.

![Vốn, tiền và chi phí nội bộ: Bốn bản chất, bốn cột](anh/ba/m11.png)

*Hình 18. Bốn bản chất, bốn cột. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

| Vùng đỏ | Phần bổ sung | Nghiệp vụ | Yêu cầu |
|---|---|---|---|
| 1 | Bốn bản chất, bốn cột | Cấp vốn và chuyển hàng không phải chi phí. | FR53 |
| 2 | Phân bổ có phiên bản | Sửa tỷ lệ là lập bản mới. | FR54 |
| 3 | Chi phí chuỗi không cộng trùng | HO trả nhà xe một lần. | FR55 |

| Mục | Nội dung |
|---|---|
| Nguồn số | cash_transfers, phân bổ ACC11, điều chuyển tài sản, ledger 136, 336, 641, 642 |
| Quyền | Xem theo phạm vi; duyệt phân bổ: KTT |
| Khi thiếu dữ liệu | Bên nhận chưa xác nhận: giữ ở "đang chuyển" |
| Ngoại lệ | Đổi tỷ lệ phân bổ; chi hộ; tài sản chưa bàn giao |
| Đường truy vết | Dòng tổng, chứng từ, căn cứ, phiên bản phân bổ |
| API đã có | ACC11 chạy thử, duyệt, huỷ; Q2 xác nhận nhận tiền |
| API còn thiếu | Mục đích chuyển tiền (cấp vốn, nộp, trả nợ, chi hộ), bảng gộp, xác nhận nhận tài sản |
| Phụ thuộc open-silk | S048-20 chờ open-silk #849 |
| Silk | accounting.shared-cost-allocation, cash.internal-transfer |

### M12. Sẵn sàng khoá kỳ và BCTC tổng hợp

**Sửa màn có sẵn.** Xuất phát: ACC2 /cau-hinh/ky-ke-toan, ACC99 /tong-hop/lap-bctc. Mã việc hiện có: Đặc tả giao dịch nội bộ và BCTC tổng hợp; đề xuất BL-11, BL-12.

> Là kế toán trưởng, tôi biết đơn vị nào đủ điều kiện khoá kỳ, rồi lập báo cáo tổng hợp có loại trừ nội bộ mà không sửa sổ của đơn vị nào.

![Sẵn sàng khoá kỳ và BCTC tổng hợp: Đơn vị nào khoá được kỳ](anh/ba/m12.png)

*Hình 19. Đơn vị nào khoá được kỳ. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

![Sẵn sàng khoá kỳ và BCTC tổng hợp: Bộ báo cáo tổng hợp](anh/ba/m12-bo.png)

*Hình 20. Bộ báo cáo tổng hợp. Mockup đề xuất, không phải ảnh chụp màn hình hiện tại.*

| Vùng đỏ | Phần bổ sung | Nghiệp vụ | Yêu cầu |
|---|---|---|---|
| 1 | Ma trận sẵn sàng từng đơn vị | Khoá theo đơn vị, không đợi cả chuỗi. | FR56 |
| 2 | Bút toán loại trừ ngoài sổ | Sáu dòng E05, E02, E03. | FR57 |
| 3 | Chênh không căn cứ thì dừng | Không tự cân. | FR58 |
| 4 | B01, B02, B03 từng cột | Cộng, loại trừ, tổng hợp. | FR59 |
| 5 | Ca riêng E01 | Cấp vốn không làm tăng vốn chủ. | FR60 |
| 6 | Ca riêng E04 | Lãi nội bộ nằm trong hàng tồn phải loại. | FR61 |
| 7 | Lần lập, trả lại, duyệt | Bộ đã duyệt không đổi theo sổ. | FR62 |

| Mục | Nội dung |
|---|---|
| Nguồn số | periods/check, sổ cái từng đơn vị, kết quả đối chiếu M10, hàng đi đường M09 |
| Quyền | Lập: kế toán tổng hợp; duyệt, khoá: KTT |
| Khi thiếu dữ liệu | Đơn vị chưa khoá có nhãn riêng; không hiện 0 thay cho chưa có |
| Ngoại lệ | Chênh không căn cứ; sổ đổi sau khi lập; trả lại |
| Đường truy vết | Chỉ tiêu, bút toán loại trừ, cặp đơn vị, chứng từ |
| API đã có | GET /api/v1/periods/check (toàn công ty), ACC99 lưu bản lập |
| API còn thiếu | Ma trận theo đơn vị, loại trừ E01 đến E05, lịch sử lần lập, trạng thái duyệt |
| Phụ thuộc open-silk | Đặc tả BCTC tổng hợp (FR06 đến FR11) |
| Silk | accounting.debt-reconciliation, accounting.internal-unit-boundary |

<!-- /sinh:man -->

## 9. Quy tắc nghiệp vụ

| Mã | Quy tắc | Trạng thái |
|---|---|---|
| R01 | Số thiếu dữ liệu phải nói là thiếu. Không hiện 0 thay cho chưa nhận, chưa có giá hay không được xem | Đề xuất |
| R02 | Một chứng từ, một hồ sơ ngoại lệ đang mở. Lượng và giá trị là hai mặt của cùng một ngoại lệ | Đề xuất |
| R03 | Hồ sơ chỉ đóng khi có giải trình, có bằng chứng, người khác đã kiểm lại đạt và chứng từ gốc hết lệch | Đề xuất |
| R04 | Người lập không tự duyệt, người giải trình không tự kiểm lại, kể cả khi giữ hai vai trò | Đã chốt hướng ở PHASE-028 · 82; mã còn thiếu (H4) |
| R05 | Việc giao cho ghế (vai trò và phạm vi), không giao cho tên người. Đổi người thì việc ở lại ghế | Đã chốt ở PHASE-028 · 82 |
| R06 | Công nợ hai chiều không tự bù trừ. Bù trừ phải có biên bản | Đã chốt ở PHASE-048 · 22 §10 |
| R07 | Cùng đơn vị công nợ thì không sinh công nợ nội bộ; chưa khai đơn vị thì để trạng thái riêng | Đã chốt ở PHASE-048 · 22 §10 |
| R08 | Tiền QR về HO làm HO nợ cửa hàng. Ghép xong sao kê vẫn chưa hết nghĩa vụ đó | Đã chốt ở PHASE-048 · 26 |
| R09 | Cấp vốn, giá vốn, chi phí kỳ và trả nợ là bốn cột riêng | Đề xuất |
| R10 | Bút toán loại trừ nằm ngoài sổ. Không sửa sổ của đơn vị nào, không tự cân phần chưa giải thích | Đề xuất |
| R11 | Chữ ký xét theo quyền tại lúc ký. Thiếu bằng chứng cũ thì ghi "Không kết luận được" | Đã chốt hướng ở PHASE-028 · 82 |
| R12 | Một lần thanh toán chỉ ghi tiền một lần, dù đến từ mấy cửa gửi | Đề xuất |

## 10. Ví dụ số

Mọi số được tính lại độc lập từ dữ liệu gốc, không đọc từ màn: [kết quả kiểm](bang-chung/ket-qua-kiem.md).

| Tình huống | Phép tính | Kết quả |
|---|---|---:|
| Phiếu CK2600128: xuất 100, nhận 98 | 2 × 100.000 | 200.000 |
| Cùng phiếu, giá vốn chốt lại 105.000 | 10.500.000 − 10.290.000 | 210.000 |
| Hàng treo kỳ 12, toàn chuỗi (hộp) | 5 + 380 − 368 | 17 |
| Mua giao thẳng: giá trị phần khớp, gồm thuế 8% | 98 × 100.000 × 1,08 | 10.584.000 |
| Đã trả 5.000.000, còn trả phần khớp | 10.584.000 − 5.000.000 | 5.584.000 |
| Phần hoá đơn vượt thực nhận, chờ chốt | 2 × 100.000 × 1,08 | 216.000 |
| Giá nhập gồm cước 294.000 | 100.000 + 294.000 ÷ 98 | 103.000 |
| Ghép QR: hai bill bằng báo có cộng phí | 600.000 + 400.000 = 995.000 + 5.000 | 1.000.000 |
| Hoàn 200.000 sau khoá kỳ, HO còn nợ cửa hàng | 1.000.000 − 200.000 | 800.000 |
| Phân bổ cước 1.200.000 theo 60/40 | 720.000 + 480.000 | 1.200.000 |
| Nợ hai chiều 100 và 100 triệu, trả 40 ở một chiều | còn 60 triệu và 100 triệu | thuần 40 triệu |

Bộ số báo cáo tổng hợp (đơn vị: triệu đồng, theo ví dụ của đặc tả BCTC):

| Chỉ tiêu | Trước loại trừ | Loại trừ | Tổng hợp |
|---|---:|---:|---:|
| Tiền | 6.780 | +400 | 7.180 |
| Hàng tồn kho | 1.500 | +100 | 1.600 |
| Phải thu nội bộ | 2.300 | −2.300 | 0 |
| Phải trả nội bộ | 1.800 | −1.800 | 0 |
| Tổng tài sản | | | 8.780 |
| Lợi nhuận | 2.300 − 1.400 − 120 | | 780 |

Tổng loại trừ của sáu dòng: 2.350 mỗi bên, chỉ gồm E02, E03 và E05. E01 (vốn cấp) và E04 (lãi chưa thực hiện) có ca riêng: vốn cấp 1.000 loại hết về 0; bán nội bộ 200, giá vốn 150, còn tồn 40% thì loại 20.

## 11. Yêu cầu chức năng

Mã tiếp theo FR01–FR20 của hai đặc tả trước (truy vết nội bộ, giao dịch nội bộ và BCTC tổng hợp).

<!-- sinh:fr -->

| Mã | Yêu cầu | Màn | Việc |
|---|---|---|---|
| FR21 | **Độ đủ của dữ liệu.** Số tổng chỉ có nghĩa khi biết bao nhiêu cửa hàng đã gửi. | M01 | BL-08 |
| FR22 | **Tám chỉ số bấm được tới chứng từ.** Tiền, hàng, vốn, chi phí, công nợ đọc từ sổ theo phạm vi và kỳ. | M01 | BL-14 |
| FR23 | **Năm số phải hành động.** Thiếu dữ liệu, ngoại lệ, thiếu giá, lệch hai bên, việc mồ côi. | M01 | BL-14 |
| FR24 | **Cây đơn vị có người xử lý.** Cuộn từ HO tới miền, chi nhánh, cửa hàng. | M01 | BL-14 |
| FR25 | **Hồ sơ đơn vị tại một ngày.** Bốn quan hệ quản lý, giá vốn, công nợ, thuế khai riêng và nói rõ kế thừa từ đâu. | M02 | BL-15 |
| FR26 | **Xem ảnh hưởng trước khi đổi cấp.** Người mất quyền, việc mở, hàng đang đi, nhóm giá vốn, đơn vị công nợ. | M02 | BL-15 |
| FR27 | **Danh sách thiếu ánh xạ.** Đơn vị chưa khai phải được xử lý trước khi bật cách ghi theo đơn vị công nợ. | M02 | BL-15 |
| FR28 | **Thử quyền có lý do.** Trả từng bước: vai trò, hiệu lực, phạm vi, phía, hạn mức, kiêm nhiệm, trạng thái, kỳ. | M03 | BL-16 |
| FR29 | **Phân công nhiều chiều.** Một dòng gồm người, vai trò, phạm vi tới kho, phía, hạn mức, ngày giờ. | M03 | BL-16 |
| FR30 | **Việc không ai làm được.** Đổi người có thể để lại ghế trống. | M03 | BL-17 |
| FR31 | **Uỷ quyền theo giờ.** Uỷ quyền có hạn mức riêng, tự hết hiệu lực, không cho phép tự duyệt phiếu mình lập. | M03 | BL-16 |
| FR32 | **Quyền lúc ký so với hôm nay.** Chữ ký đúng thẩm quyền lúc ký vẫn đúng khi người đó chuyển việc. | M03 | BL-16 |
| FR33 | **Năm nhóm việc, số đếm bằng danh sách.** Danh sách tính từ chính bộ quyền ở M03. | M04 | BL-17 |
| FR34 | **Trạng thái từng nguồn việc.** Lỗi 403 hoặc dữ liệu chưa tới không được hiện thành "Không có việc cần xử lý". | M04 | BL-01 |
| FR35 | **Một hồ sơ, tách ba vai.** Người đang giữ hàng, người thực hiện và người chịu trách nhiệm là ba câu hỏi khác nhau. | M05 | BL-05 |
| FR36 | **Bước tiếp theo và điều kiện đóng.** Giao, nhận việc, giải trình kèm bằng chứng, chuyển cấp, kiểm lại, đóng. | M05 | BL-05 |
| FR37 | **Lịch sử không sửa được.** Mở lại giữ nguyên các bước cũ. | M05 | BL-05 |
| FR38 | **So bốn bên.** Đặt, nhận, hoá đơn, trả tiền trên cùng đơn. | M06 | BL-09 |
| FR39 | **Phần khớp và phần chờ chốt.** Không trả tiền phần chưa nhận. | M06 | BL-09 |
| FR40 | **Một nơi ghi tồn.** HO đứng tên mua không có nghĩa HO có hàng. | M06 | BL-09 |
| FR41 | **So năm bên cho từng hình thức.** POS, chứng từ, tiền đã nhận, sao kê, sổ cái. | M07 | BL-07 |
| FR42 | **Tiền đang ở đâu và số thực nhận.** Nộp chưa phải là đã tới HO hay ngân hàng. | M07 | BL-07 |
| FR43 | **Ghép nhiều bill với một báo có.** Tổng bill phải bằng báo có cộng phí. | M08 | BL-18 |
| FR44 | **Nghĩa vụ 136/336 không hết khi tiền về.** Tiền về HO làm HO nợ cửa hàng. | M08 | BL-18 |
| FR45 | **Bỏ ghép có lý do, có dấu vết.** Ghép nhầm là chuyện thường, xoá dấu là rủi ro. | M08 | BL-18 |
| FR46 | **Treo đầu kỳ tới cuối kỳ.** Phiếu xuất tháng trước vẫn là việc của tháng này. | M09 | BL-06 |
| FR47 | **Hành trình phân biệt nhân quả.** Chung mã giao dịch chưa phải là sinh ra nhau. | M09 | BL-19 |
| FR48 | **Hai bên theo lô, theo lần giá.** Giao, nhận, chờ trên từng dòng. | M09 | BL-06 |
| FR49 | **Nhận tiếp, gửi trùng, đảo, kỳ khoá.** Mỗi thao tác kiểm quyền và kỳ. | M09 | BL-19 |
| FR50 | **Gộp hai chiều và đếm chứng từ lệch.** Số thuần che mất nghĩa vụ và sai lệch. | M10 | BL-02 |
| FR51 | **Chi tiết từng chiều có tuổi nợ.** Hai sổ ghi gì, đã trả gì, còn gì. | M10 | BL-02 |
| FR52 | **Trả một chiều, bù trừ có biên bản.** Không tự cấn trừ. | M10 | BL-02 |
| FR53 | **Bốn bản chất, bốn cột.** Cấp vốn và chuyển hàng không phải chi phí. | M11 | BL-10 |
| FR54 | **Phân bổ có phiên bản.** Sửa tỷ lệ là lập bản mới. | M11 | BL-10 |
| FR55 | **Chi phí chuỗi không cộng trùng.** HO trả nhà xe một lần. | M11 | BL-10 |
| FR56 | **Ma trận sẵn sàng từng đơn vị.** Khoá theo đơn vị, không đợi cả chuỗi. | M12 | BL-11 |
| FR57 | **Bút toán loại trừ ngoài sổ.** Sáu dòng E05, E02, E03. | M12 | BL-12 |
| FR58 | **Chênh không căn cứ thì dừng.** Không tự cân. | M12 | BL-12 |
| FR59 | **B01, B02, B03 từng cột.** Cộng, loại trừ, tổng hợp. | M12 | BL-12 |
| FR60 | **Ca riêng E01.** Cấp vốn không làm tăng vốn chủ. | M12 | BL-12 |
| FR61 | **Ca riêng E04.** Lãi nội bộ nằm trong hàng tồn phải loại. | M12 | BL-12 |
| FR62 | **Lần lập, trả lại, duyệt.** Bộ đã duyệt không đổi theo sổ. | M12 | BL-12 |

<!-- /sinh:fr -->

## 12. Dữ liệu

| Dữ liệu | Hiện có | Cần thêm |
|---|---|---|
| Độ đủ dữ liệu | API kết nối POS có trả lần thấy máy gần nhất; chưa báo cáo nào dùng để nói số đã đủ hay chưa | Lần gửi cuối theo từng cửa hàng và từng loại chứng từ |
| Hồ sơ ngoại lệ | Biên bản thiếu hàng ở KHO01 | Dùng `entity_tasks` của open-silk, gắn mã chứng từ gốc; thêm ghế được giao, hạn, bằng chứng, kết quả kiểm lại |
| Phân công | `user_role_assignments`: vai trò, phạm vi tới kho, từ ngày đến ngày, lịch sử | Phía giao hay nhận, hạn mức theo người, uỷ quyền theo giờ |
| Bằng chứng thẩm quyền | Mã người thực hiện (0261) | Phân công đã dùng, hạn mức và kết quả từng bước tại lúc ký |
| Nghĩa vụ nội bộ | `bizcity_internal_pair_detail`, `bizcity_internal_pair_exceptions` | API đọc hai hàm này, tuổi nợ, biên bản bù trừ |
| Sao kê | Chưa có | Dòng sao kê, lần ghép, lý do bỏ ghép |
| Ca và tiền nộp | `pos_shifts`, phiếu chuyển tiền | Mã ca trên phiếu nộp, số thực nhận |
| Bộ tổng hợp | Bản lập ACC99 | Bảng loại trừ, căn cứ hai bên, số lần lập, trạng thái duyệt |

Không tạo bảng sổ mới, không thêm bảng khách, hàng hay chi nhánh riêng. Bảng mới nếu có thì thuộc module sở hữu và qua chữ chốt thiết kế.

## 13. Ảnh hưởng kế toán

- **Không đổi luật định khoản trong đợt này.** Các màn đọc từ sổ; thao tác tạo chứng từ vẫn đi qua cửa nạp hiện có.
- Ngày bật chính sách theo đơn vị công nợ do chủ dự án quyết. Trước ngày đó, M10 vẫn phải nói rõ đang tính theo nhóm giá vốn.
- Nhận thiếu tiền nộp: phần chênh nằm ở tiền đang chuyển tới khi có kết luận, không tự ghi chi phí.
- Phần hoá đơn vượt thực nhận: chưa ghi nợ phần chênh, chỉ theo dõi ở cột "chờ chốt" (Q-04 đã chốt).
- Loại trừ chỉ nằm trên bộ báo cáo tổng hợp. Sổ của từng đơn vị và báo cáo riêng giữ nguyên.
- Hàng chưa có giá: không lập bút toán 0 đồng; hiện số hộp và chữ "Chưa có giá".

## 14. Phân quyền

| Vai | Thấy | Làm được | Không được |
|---|---|---|---|
| Thu ngân | Ca của mình | Nộp tiền ca | Công nợ, giá vốn, phân công của người khác |
| Cửa hàng trưởng | Việc, hồ sơ của cửa hàng | Nhận việc, giải trình | Tự kiểm lại, đóng hồ sơ |
| Thủ kho | Phiếu có kho mình, chỉ số lượng | Xuất hoặc nhận đúng phía, đúng kho | Giá vốn, kể cả dòng cộng và tệp xuất |
| Quản lý chi nhánh | Chi nhánh mình | Duyệt trong hạn mức (ví dụ 50 triệu) | Duyệt phiếu mình lập |
| Mua hàng HO | Đơn mua, giá mua | Lập đơn, chốt với nhà cung cấp | Nhận hàng thay kho |
| Kế toán chi nhánh | Chi nhánh mình và phía đối ứng của từng phiếu | Kiểm lại hồ sơ, xác nhận tiền | Toàn bộ công nợ của HO |
| Kế toán nội bộ | Toàn chuỗi | Giao hồ sơ, ghép QR, lập trả nợ và bù trừ | Đóng hồ sơ, khoá kỳ |
| Kế toán tổng hợp | Toàn chuỗi | Lập bộ tổng hợp, tính lại giá | Tự duyệt bộ mình lập |
| Kế toán trưởng | Toàn chuỗi | Duyệt, đóng, khoá kỳ, giao quyền | Làm thay bước của kho |

Phân quyền trong prototype là **mô phỏng** để duyệt cách thể hiện. Quyền thật phải được thử trên API trước khi tuyên bố đạt.

## 15. Ngoại lệ và điều không được sai

| Mã | Trường hợp | Phần mềm phải |
|---|---|---|
| EX01 | Cửa hàng chưa gửi dữ liệu | Nêu tên cửa hàng, lần gửi cuối; số tổng ghi rõ chưa gồm nơi đó |
| EX02 | Ghế được giao đang trống | Hiện trong danh sách việc không ai làm được |
| EX03 | Phiếu bị trả khi người lập đã chuyển kho | Việc về ghế kho đó, người mới thấy |
| EX04 | Sai lô nhưng đủ tổng | Báo sai lô, không cho là khớp |
| EX05 | Tính lại giá khi hồ sơ đang mở | Cập nhật giá trị trên hồ sơ cũ, không mở hồ sơ mới |
| EX06 | Gửi trùng, nhận quá số chờ, đảo phiếu ở kỳ đã khoá | Từ chối, nêu lý do, không đổi dữ liệu |
| EX07 | Hoàn tiền sau khi khoá kỳ | Ghi ở kỳ đang mở, nối về giao dịch gốc |
| EX08 | Chênh không có căn cứ khi tổng hợp | Dừng, không tự cân, không cho gửi duyệt |

| Mã | Điều không được sai |
|---|---|
| INV01 | Số ở mọi chỉ số bằng tổng danh sách chứng từ của nó |
| INV02 | Số đếm việc bằng số dòng việc |
| INV03 | Thuần bằng 0 không được hiện là hết nợ khi còn nghĩa vụ mở |
| INV04 | Không lộ giá vốn qua dòng cộng, tệp xuất hay ghi chú |
| INV05 | Lập hay duyệt báo cáo tổng hợp không thêm bút toán nào vào sổ |
| INV06 | Lịch sử hồ sơ, ghép và lần lập chỉ thêm, không sửa |

## 16. Nghiệm thu

Cột cuối để trống cho người nghiệm thu điền trên **phần mềm thật**. Prototype đã đạt 115 / 115 phép kiểm tự động, nhưng kết quả đó không thay cho cột này.

<!-- sinh:uat -->

| Mã | Kết quả mong đợi | Yêu cầu | Màn | Đạt / Không |
|---|---|---|---|---|
| UAT21 | Một cửa hàng chưa gửi: dải màu vàng nêu đúng số cửa hàng; nhận bù xong thì số đếm tăng 1 và doanh thu tăng đúng bằng ca đó. | FR21 | M01 | |
| UAT22 | Cộng danh sách chứng từ của mỗi chỉ số bằng đúng chỉ số; Quay lại giữ phạm vi, kỳ, trang. | FR22 | M01 | |
| UAT23 | Mỗi số bằng số dòng của màn đích với cùng bộ lọc. | FR23 | M01 | |
| UAT24 | Tiền, hàng tại kho, chi phí: tổng các cấp con cộng phần ghi tại chính đơn vị bằng số của cấp cha, với 700 cửa hàng. | FR24 | M01 | |
| UAT25 | CH Tam Dương: ngày 31/12/2026 thuộc Phú Thọ, ngày 01/01/2027 thuộc Vĩnh Phúc. | FR25 | M02 | |
| UAT26 | Đổi Sơn Dương sang Vĩnh Phúc: nêu đúng người mất phạm vi và số hộp đang treo; ngày hiệu lực trong quá khứ bị từ chối. | FR26 | M02 | |
| UAT27 | CH Thanh Hoá 12 nằm trong danh sách; khai xong thì rời danh sách và nghĩa vụ liên quan hết "chưa khai". | FR27 | M02 | |
| UAT28 | Mai duyệt CK2600143 (60 triệu) bị từ chối vì vượt hạn mức 50 triệu; màn nêu Minh là người làm được. | FR28 | M03 | |
| UAT29 | Bình có kho 106 không xuất được phiếu của kho 109 dù cùng chi nhánh. | FR29 | M03 | |
| UAT30 | Ngày 19/12 hiện CK2600136; thêm thủ kho 109 thì dòng này mất và vào việc của người mới. | FR30 | M03 | |
| UAT31 | Lúc 10:00 Hà duyệt được CK2600142; lúc 18:00 bị từ chối vì hết hiệu lực. | FR31 | M03 | |
| UAT32 | Bình ký xuất CK2600128 ngày 18/12: "Đúng thẩm quyền"; ngày 21/12: "Không còn quyền". CK2600119: "Không kết luận được". | FR32 | M03 | |
| UAT33 | Với mọi người và mọi lúc trong bộ mẫu, số trên thẻ bằng số dòng; "Quá hạn" là bộ lọc, không cộng thêm. | FR33 | M04 | |
| UAT34 | Dũng ngày 19/12 thấy câu "chưa có phân công hiệu lực"; Mai thấy nguồn ca bán thiếu CH Tam Dương. | FR34 | M04 | |
| UAT35 | Khi chưa có quyết định, dòng Chịu trách nhiệm ghi "Chưa kết luận". | FR35 | M05 | |
| UAT36 | Chỉ bình luận rồi bấm Đóng: bị từ chối, nêu đủ điều còn thiếu. Còn 2 hộp: kiểm lại không đạt. | FR36 | M05 | |
| UAT37 | Đóng rồi mở lại: lịch sử có đủ hai lần, lần kiểm lại cũ mất hiệu lực. | FR37 | M05 | |
| UAT38 | Hiện 100, 98, 100 và 5.000.000 đã trả; chỉ 98 là căn cứ ghi kho. | FR38 | M06 | |
| UAT39 | Phần chờ chốt 216.000 gồm thuế; chốt "NCC điều chỉnh giảm" thì về 0, nợ phần khớp không đổi 5.584.000. | FR39 | M06 | |
| UAT40 | Tổng tồn toàn chuỗi của đơn là 98, giá nhập 103.000 gồm cước; vai kho không thấy cột giá. | FR40 | M06 | |
| UAT41 | Ca Sơn Dương: 2.400.000 + 1.000.000 + 1.600.000 = 5.000.000; hoàn 150.000 hôm sau không sửa ca cũ. | FR41 | M07 | |
| UAT42 | Nhận 2.390.000 trên 2.400.000: còn 10.000 đang treo và có hồ sơ EXC-0420. | FR42 | M07 | |
| UAT43 | 600.000 + 400.000 ghép 995.000 + phí 5.000; doanh thu giữ nguyên. Bill trùng TT-7712 không chọn được. | FR43 | M08 | |
| UAT44 | Sau ghép còn 1.000.000; hoàn 200.000 sau khoá kỳ ghi ở 02/2027, còn 800.000. | FR44 | M08 | |
| UAT45 | Bỏ ghép không lý do bị từ chối; dòng cũ vẫn còn, kỳ khoá thì không bỏ ghép được. | FR45 | M08 | |
| UAT46 | Kỳ 12: 5 + 380 − 368 − 0 = 17 hộp, có phiếu CK2600119 của tháng 11. | FR46 | M09 | |
| UAT47 | Tính lại giá nối nét đứt; các bước DC tới EXC nối nét liền. | FR47 | M09 | |
| UAT48 | CK2600128: 10.000.000 / 9.800.000 / 200.000; giá lần 2: 10.500.000 / 10.290.000 / 210.000; vẫn một hồ sơ. CK2600131 báo sai lô dù tổng đủ. | FR48 | M09 | |
| UAT49 | Nhận quá số chờ, gửi trùng mã, đảo phiếu kỳ 11 đều bị từ chối có lý do. | FR49 | M09 | |
| UAT50 | Phú Thọ và Nghệ An 100/100: thuần 0, trạng thái "Khớp, còn mở". HO và Hà Tĩnh +10/−10: chênh ròng 0, "Lệch thật", 2 chứng từ. | FR50 | M10 | |
| UAT51 | Cộng phần còn mở của chiều bằng số ở bảng cặp; HO và Nghệ An 100 − 60 = 40 triệu. | FR51 | M10 | |
| UAT52 | Trả 40 triệu cho một chiều: còn 60 và 100. Bù trừ không có biên bản bị từ chối. | FR52 | M10 | |
| UAT53 | Cấp vốn 50 triệu không làm đổi cột Chi phí kỳ; trả nợ 40 triệu chỉ ở cột nghĩa vụ. | FR53 | M11 | |
| UAT54 | 1.200.000 theo 60/40 ra 720.000 và 480.000; tỷ lệ cộng khác 100 bị từ chối; người lập không tự duyệt. | FR54 | M11 | |
| UAT55 | Các đơn vị ghi 2.400.000, loại 1.200.000, chi phí bên ngoài còn 1.200.000. | FR55 | M11 | |
| UAT56 | CN Phú Thọ bị chặn, nêu đúng việc; CN Nghệ An khoá được; người không phải KTT bị từ chối. | FR56 | M12 | |
| UAT57 | Tổng Nợ và Có 2.350 triệu; số bút toán trong sổ từng đơn vị không đổi. | FR57 | M12 | |
| UAT58 | Thêm chênh 5 triệu không căn cứ: phép kiểm chưa đạt và không gửi duyệt được. | FR58 | M12 | |
| UAT59 | Tiền 7.180, hàng 1.600, tài sản 8.780, lợi nhuận 780. | FR59 | M12 | |
| UAT60 | Cấp 1.000: loại trừ 1.000, cả hai chỉ tiêu về 0. | FR60 | M12 | |
| UAT61 | Bán 200, giá vốn 150, còn tồn 40%: lãi chưa thực hiện 20. | FR61 | M12 | |
| UAT62 | Trả lại không lý do bị từ chối; người lập không tự duyệt; lịch sử giữ đủ các lần. | FR62 | M12 | |

<!-- /sinh:uat -->

### Đối chiếu với bộ 24 ca của bản rà soát ngày 20/12/2026

| Ca | Nội dung | Màn | Trên prototype |
|---|---|---|---|
| 01, 02 | Giao thẳng, hoá đơn 100 nhận 98 | M06 | Bấm thử được |
| 03, 04, 05 | Nhận 98, chốt lại giá, nhận nốt và gửi trùng | M09 | Bấm thử được |
| 06 | Hàng treo qua kỳ | M09 | Bấm thử được, kỳ 11 sang 12 |
| 07 | Hai lô lệch ngược nhau | M09 | Bấm thử được |
| 08 | Cùng nhóm giá vốn khác đơn vị công nợ và ngược lại | M10 | Bấm thử được |
| 09 | Đổi đơn vị giữa ngày xuất và ngày nhận | M02 | Chỉ có bước xem trước ảnh hưởng; chưa có ca nhận hàng sau ngày đổi |
| 10, 11 | Nợ hai chiều; hai phiếu lệch ngược nhau | M10 | Bấm thử được |
| 12, 13, 14 | Ghép QR, hoàn sau khoá kỳ, thanh toán trùng | M08 | Bấm thử được |
| 15 | Thu ngân kiêm thủ kho ở hai nơi | M03 | Có ca kiêm nhiệm khác; chưa có đúng ca này |
| 16 | Hai kho cùng chi nhánh, người thứ ba | M03, M09 | Bấm thử được |
| 17 | Tự duyệt, chia nhỏ để vượt hạn mức | M03 | Tự duyệt có; **chia nhỏ chưa có** |
| 18 | Thủ kho chỉ thấy lượng | M06, M09 | Bấm thử được |
| 19 | Chuyển nơi làm sau khi ký | M03 | Bấm thử được |
| 20 | Phân bổ cước 60/40 | M11 | Bấm thử được |
| 21 | Thiếu dữ liệu một cửa hàng | M01, M07 | Bấm thử được; chưa có ca mã POS chưa ánh xạ |
| 22 | Bộ số BCTC, lập hai lần | M12 | Bấm thử được |
| 23 | Đi đường có căn cứ 100, thiếu căn cứ 30 | M12 | Bấm thử được với khoản thiếu căn cứ 5 triệu |
| 24 | Bán nội bộ còn lãi trong hàng tồn | M12 | Bấm thử được (E04) |

## 17. Bảng điểm sẵn sàng của tài liệu

| Tiêu chí | Trọng số | Mức | Điểm | Căn cứ |
|---|---:|---|---:|---|
| Xác minh hiện trạng | 10 | Đã kiểm chứng | 10 | Đọc mã, 10 phép đo chạy thật, 19 ảnh màn thật |
| Mục tiêu và phạm vi | 10 | Đã đặc tả | 7 | Mục 3 |
| Quy trình | 10 | Đã đặc tả | 7 | Mục 6, bấm thử trọn hành trình |
| Mockup và kết quả mong đợi | 10 | Đã đặc tả | 7 | 12 màn, 41 trạng thái |
| Quy tắc và ví dụ | 15 | Đã đặc tả | 10,5 | R01–R12, ví dụ tính lại độc lập |
| Yêu cầu chức năng | 10 | Đã đặc tả | 7 | 42 yêu cầu, yêu cầu nào cũng có ca nghiệm thu |
| Kế toán và toàn vẹn dữ liệu | 10 | Đã đặc tả | 7 | Q-04, Q-05 đã chốt; Q-03 không chặn |
| Ngoại lệ và phân quyền | 10 | Đã đặc tả | 7 | Q-02, Q-07 đã chốt |
| Nghiệm thu | 10 | Đã đặc tả | 7 | 42 ca, chưa chạy trên phần mềm thật |
| Truy vết và Silk | 5 | Đã đặc tả | 3,5 | Mục 4, 20 |
| **Cộng** | **100** | | **73** | |

**Không còn câu hỏi nghiệp vụ nào chặn.** Từng việc vẫn phải giữ chỗ và chờ các phụ thuộc ghi ở backlog. BL-01 và phần đọc của BL-02 làm được ngay; BL-03 cần chốt thiết kế trước.

Điểm của phần mềm hiện tại nằm ở bảng riêng: [SCOREBOARD.md](SCOREBOARD.md).

## 18. Bảng điểm Silk

| Chỉ tiêu | Kết quả |
|---|---|
| Discovery | Tìm trong 24 Silk của repo: 11 Silk liên quan |
| Reuse | 4 / 12 quy tắc đã có quyết định trong repo (R05–R08); 2 quy tắc mới chốt hướng (R04, R11) |
| Coverage | Phủ chuyển kho, công nợ nội bộ, tiền, phân bổ, quyền; chưa phủ hồ sơ ngoại lệ và loại trừ BCTC |
| Delta | 6 quy tắc mới đề xuất |
| Traceability | 42 / 42 yêu cầu có nguồn và ca nghiệm thu |
| Continuity | EVOLVE bốn Silk; hai ứng viên mới |
| Handoff Readiness | Đủ khối bàn giao; còn 5 câu hỏi mở, không câu nào chặn |
| Rediscovery Cost Saved | Chưa đo |

## 19. Điều cần quyết

**Chủ dự án chốt ngày 20/12/2026:** Q-02, Q-04, Q-05, Q-06, Q-07 theo cột Đề xuất; S048-23 giao theo phân lane, hiện thuộc Thuy2k. Các câu còn lại chưa chốt và không chặn.

| Mã | Câu hỏi | Đề xuất | Ai quyết | Chặn |
|---|---|---|---|---|
| Q-01 | Ghế được giao hồ sơ đang trống thì ai nhận? | Quản lý cấp trên của đơn vị, sau 4 giờ làm việc | Kế toán trưởng | Không |
| Q-02 | Hạn mức duyệt đặt theo vai trò hay theo từng phân công? Mức nào? | Theo phân công; 50 triệu cho quản lý chi nhánh, uỷ quyền 20 triệu (số ví dụ) | Kế toán trưởng | Đã chốt |
| Q-03 | Cước mua chia theo số đặt hay số thực nhận? | Theo thực nhận | Kế toán trưởng | Không |
| Q-04 | Phần hoá đơn vượt thực nhận ghi ở đâu trong lúc chờ nhà cung cấp? | Chưa ghi nợ phần chênh; chỉ theo dõi ở cột "chờ chốt" | Kế toán trưởng | Đã chốt |
| Q-05 | Sao kê lấy từ đâu, phí QR ai chịu, ai nhận việc S048-23? | Nhập tệp sao kê trước; HO chịu phí; chủ dự án chỉ định người | Chủ dự án, kế toán trưởng | Đã chốt |
| Q-06 | Việc nào chặn khoá kỳ, việc nào chỉ cảnh báo? | Chặn: ca chưa gửi, hàng chưa có giá, lệch thật, chưa khai đơn vị công nợ, hồ sơ còn mở không thuộc loại thiếu hàng. Cảnh báo: hàng và tiền đang đi, mới ghi một phía, hồ sơ thiếu hàng | Kế toán trưởng | Đã chốt |
| Q-07 | Có thêm mức quyền "thấy lượng, không thấy giá" cho báo cáo kho không? | Có, mặc định cho thủ kho | Kế toán trưởng | Đã chốt |
| Q-08 | Bù trừ công nợ nội bộ cần những chữ ký nào? | Kế toán hai bên lập, kế toán trưởng duyệt | Kế toán trưởng | Không |
| Q-09 | Phiếu nhỏ bị tách để lách hạn mức thì xử lý ra sao? | Cộng dồn theo người lập, nơi nhận và ngày; vượt thì chuyển cấp | Kiểm soát nội bộ | Không |
| Q-10 | Chuỗi có bán nội bộ có lãi không? | Không thì E04 để ngoài đợt đầu | Kế toán trưởng | Không |

## 20. Bàn giao Silk và nguồn

```yaml
silk_handoff:
  intent: Vận hành chuỗi cửa hàng từ phát hiện sai lệch, giao việc, xử lý chứng từ tới khoá kỳ và báo cáo tổng hợp loại trừ nội bộ
  decision: EVOLVE
  existing:
    - {id: accounting.debt-reconciliation, version: 0.2.1, repo: hoanganh8389/open-ketoan, commit: 08ce6714f7f9c00a0401006b814df609d9685fb7}
    - {id: accounting.internal-unit-boundary, version: 0.2.0, repo: hoanganh8389/open-ketoan, commit: e29dfae08}
    - {id: inventory.stock-transfer, version: 0.3.0, repo: hoanganh8389/open-ketoan, commit: 08ce6714f7f9c00a0401006b814df609d9685fb7}
    - {id: cash.internal-transfer, version: 0.2.0, repo: hoanganh8389/open-ketoan, commit: e29dfae08}
    - {id: trust.action-authorization, version: 0.2.0, repo: hoanganh8389/open-ketoan, commit: 08ce6714f7f9c00a0401006b814df609d9685fb7}
  candidate: [exception.case-lifecycle, accounting.combined-report-elimination]
  base_commit: 117f490b9
  rules: [R01, R02, R03, R04, R05, R06, R07, R08, R09, R10, R11, R12]
  invariants: [INV01, INV02, INV03, INV04, INV05, INV06]
  exceptions: [EX01, EX02, EX03, EX04, EX05, EX06, EX07, EX08]
  requirements: [FR21, FR22, FR23, FR24, FR25, FR26, FR27, FR28, FR29, FR30, FR31, FR32, FR33, FR34, FR35, FR36, FR37, FR38, FR39, FR40, FR41, FR42, FR43, FR44, FR45, FR46, FR47, FR48, FR49, FR50, FR51, FR52, FR53, FR54, FR55, FR56, FR57, FR58, FR59, FR60, FR61, FR62]
  uat: [UAT21, UAT22, UAT23, UAT24, UAT25, UAT26, UAT27, UAT28, UAT29, UAT30, UAT31, UAT32, UAT33, UAT34, UAT35, UAT36, UAT37, UAT38, UAT39, UAT40, UAT41, UAT42, UAT43, UAT44, UAT45, UAT46, UAT47, UAT48, UAT49, UAT50, UAT51, UAT52, UAT53, UAT54, UAT55, UAT56, UAT57, UAT58, UAT59, UAT60, UAT61, UAT62]
  confirmed: [R05, R06, R07, R08, Q-02, Q-04, Q-05, Q-06, Q-07]
  open_decisions: [Q-01, Q-03, Q-08, Q-09, Q-10]
  blocking: []
  sources:
    - docs/phases/PHASE-048-DOCUMENT-FRAMEWORK-LEAN/22-P0-NGHIA-VU-VA-MA-TRAN.md
    - docs/phases/PHASE-048-DOCUMENT-FRAMEWORK-LEAN/26-THIET-KE-S048-21.md
    - docs/phases/PHASE-028-CORE-AUTHORIZATION-PLUGIN-ROLE-EDITOR/82-B-LITE-CHUOI-PHAN-QUYEN.md
    - db/migrations/0260_don_vi_cong_no_noi_bo.sql
    - docs/dac-ta-nghiep-vu/van-hanh-chuoi/MA-TRAN-HIEN-TRANG.md
  contributors: []
  sharing: private
```

### Ca đề nghị đưa vào Silk

Chỉ là đề nghị. Việc cập nhật Silk đi theo quy trình riêng, sau khi ca chạy được trên phần mềm thật và người nghiệp vụ duyệt.

| Silk | Loại | Ca | Nghiệm thu |
|---|---|---|---|
| accounting.debt-reconciliation | Business | Nợ hai chiều thuần 0; hai phiếu lệch ngược che nhau | UAT50, UAT51, UAT52 |
| inventory.stock-transfer | Business | Treo đầu kỳ; sai lô đủ tổng; tính lại giá không mở hồ sơ mới | UAT46, UAT48 |
| cash.internal-transfer | Business | Nhận thiếu tiền nộp; ghép QR chưa tất toán nghĩa vụ | UAT42, UAT44 |
| trust.action-authorization | Trust | Từ chối nêu đúng bước; uỷ quyền hết giờ; quyền lúc ký | UAT28, UAT31, UAT32 |
| exception.case-lifecycle (ứng viên) | Business | Chỉ bình luận thì không đóng được | UAT35, UAT36, UAT37 |
| accounting.combined-report-elimination (ứng viên) | Business | Chênh không căn cứ thì dừng | UAT57, UAT58, UAT59 |

### Nguồn đã đọc và nguồn thiếu

- Đã đọc: tài liệu PHASE-048 (08, 10, 11, 13, 14, 22, 24, 25, 26, 40), PHASE-028 (82, checklist), mã và test nêu ở ma trận, hai đặc tả PDF (truy vết nội bộ; giao dịch nội bộ và BCTC tổng hợp), phần đầu của hai PDF luồng hạch toán ngày 19/12 (61), bản rà soát 24 ca ngày 20/12.
- **Thiếu:** `Open-Ketoan-Workspace.pdf` không có trong repo và trên máy. Phần không gian làm việc có [tài liệu riêng](../khong-gian-lam-viec/README.md), dựa trên mã hiện hành và yêu cầu, chưa đối chiếu với tệp này.

Đưa tệp PDF này cho Claude, Codex hoặc Cursor đang mở repo và nói: *"Triển khai BL-01 theo tài liệu này."*
