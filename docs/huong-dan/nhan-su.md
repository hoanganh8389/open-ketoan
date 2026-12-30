# Nhân sự – tiền lương – bảo hiểm (NSU02–NSU13)

<!-- [2026-12-11 05:30 PM khanhtd] PHASE-044 — B4–B5: hướng dẫn sử dụng nhân sự – lương – bảo hiểm (đóng góp) -->
<!-- [2026-12-12 03:00 PM khanhtd] PHASE-044 — B6: hướng dẫn chấm công, ca, đơn từ, bảng lương lấy công đã chốt (đóng góp) -->
<!-- [2026-12-12 07:05 PM khanhtd] PHASE-044 — B7: hướng dẫn phép năm (sổ phép, phiếu điều chỉnh, chốt năm) (đóng góp) -->
<!-- [2026-12-11 11:45 AM khanhtd] PHASE-044 — trả lời kế toán trưởng 2026-12-11: lương 33411, KPCĐ 3382, miễn thuế làm thêm trong giới hạn BLLĐ, BH người vào giữa tháng (đóng góp) -->
<!-- [2026-12-13 02:40 PM khanhtd] PHASE-044 — B8: hướng dẫn đợt thưởng, lương tháng 13, thuế tháng gộp, trích trước / hoàn nhập 335 (NSU10) (đóng góp) -->
<!-- [2026-12-13 07:20 PM khanhtd] PHASE-044 — B9: hướng dẫn thuế không cư trú / vãng lai, cam kết, uỷ quyền, bảng kê, quyết toán năm (NSU11) (đóng góp) -->
<!-- [2026-12-14 04:30 PM khanhtd] PHASE-044 — B10: hướng dẫn nghỉ việc, bàn giao, quyết toán nghỉ việc (NSU12) (đóng góp) -->
<!-- [2026-12-14 07:10 PM khanhtd] PHASE-044 — B11: hướng dẫn lương năng suất cửa hàng (NSU13), khoản NANG_SUAT_CH trên bảng lương (đóng góp) -->

Quản lý hồ sơ nhân viên và hợp đồng lao động, chấm công và đơn nghỉ / làm thêm, phép năm, tính lương tháng (bảo hiểm, đoàn phí, thuế TNCN), duyệt và ghi sổ bảng lương, chi lương, tạm ứng, nộp bảo hiểm, kinh phí công đoàn và thuế.

| Mã | Màn | Đường dẫn | Ai dùng |
|---|---|---|---|
| NSU02 | Hồ sơ nhân viên | `/app/nhan-su/nhan-vien` | kế toán, kế toán trưởng, chủ đơn vị |
| NSU14 | Đổi số tài khoản nhận lương | `/app/nhan-su/so-tai-khoan` | kế toán / nhân sự gửi (từ NSU02), chủ đơn vị / kế toán trưởng duyệt |
| NSU03 | Hợp đồng lao động | `/app/nhan-su/hop-dong` | kế toán lập, kế toán trưởng duyệt |
| NSU04 | Bảng lương | `/app/nhan-su/bang-luong` | kế toán lập, kế toán trưởng / chủ đơn vị duyệt, ghi sổ |
| NSU15 | Tạm ứng lương | `/app/nhan-su/tam-ung` | kế toán lập phiếu tạm ứng, kế toán trưởng huỷ phiếu |
| NSU05 | Chi lương, nộp BH / thuế | `/app/nhan-su/chi-luong` | kế toán lập lệnh chi, phiếu nộp; kế toán trưởng huỷ phiếu |
| NSU16 | Duyệt lệnh chi lương | `/app/nhan-su/lenh-chi` | kế toán trưởng duyệt cấp 1, chủ đơn vị duyệt cấp 2, kế toán ghi đã chuyển |
| NSU17 | Nộp BH theo đơn vị BHXH, D02-LT | `/app/nhan-su/nop-bh` | kế toán nộp, kế toán trưởng huỷ phiếu; D02-LT cần quyền xem bảng lương |
| NSU06 | Bảng công, ca làm việc | `/app/nhan-su/cham-cong` | kế toán / nhân sự chấm, kế toán trưởng chốt |
| NSU07 | Đơn từ (nghỉ, làm thêm) | `/app/nhan-su/don-tu` | kế toán / nhân sự lập, kế toán trưởng duyệt |
| NSU08 | Phép năm | `/app/nhan-su/phep-nam` | kế toán / nhân sự lập phiếu điều chỉnh, kế toán trưởng duyệt, chốt năm |
| NSU09 | Cài đặt nhân sự – lương | `/app/nhan-su/cai-dat` | kế toán trưởng, chủ đơn vị |
| NSU10 | Thưởng, lương tháng 13, trích trước | `/app/nhan-su/thuong` | kế toán lập, kế toán trưởng / chủ đơn vị duyệt, ghi sổ |
| NSU11 | Thuế TNCN, tờ khai, quyết toán năm | `/app/nhan-su/thue-tncn` | kế toán lập, kế toán trưởng / chủ đơn vị ghi sổ quyết toán, ghi nhận nộp tờ khai 05/KK |
| NSU12 | Nghỉ việc, quyết toán nghỉ việc | `/app/nhan-su/nghi-viec` | kế toán / nhân sự lập, kế toán trưởng / chủ đơn vị duyệt, ghi sổ, đóng hồ sơ |
| NSU13 | Lương năng suất cửa hàng | `/app/nhan-su/nang-suat` | kế toán / nhân sự lập quỹ, kế toán trưởng / chủ đơn vị duyệt |
| NSU18 | Báo cáo nhân sự – lương | `/app/nhan-su/bao-cao` | kế toán, kế toán trưởng (chỉ xem); thẻ người phụ thuộc cần quyền xem thuế TNCN |

Chưa có: thanh toán phép chưa nghỉ cuối năm (khi nghỉ việc thì có — NSU12), doanh thu đọc thẳng từ POS (lương năng suất NSU13 nhập doanh thu theo báo cáo), hoa hồng cá nhân theo doanh số, lương net (doanh nghiệp chịu thuế thay), tờ khai XML, ký số và gửi điện tử chứng từ khấu trừ (bản giấy / PDF đã có — NSU11 thẻ Chứng từ khấu trừ). Chấm công không bắt buộc: kỳ không lập bảng công thì nhập công tay ở bảng lương; riêng tạm ứng qua phần mềm cần bảng công kỳ đó (để biết công đã làm). <!-- [2026-12-16 09:32 AM khanhtd] PHASE-044 — G07 (đóng góp) -->

## 1. Thiết lập một lần (kế toán trưởng)

Làm đủ các bước này trước khi ghi sổ bảng lương đầu tiên. Thiếu bước nào thì màn báo đúng chỗ thiếu khi ghi sổ hoặc lập phiếu.

1. **Danh mục đối tượng**: thêm ba đối tượng nhận khoản phải nộp: cơ quan BHXH, công đoàn, cơ quan thuế. Ghi lại mã.
2. **Lý do – tài khoản (ACC18)**: thêm các lý do loại **journal** (phiếu kế toán) với cặp Nợ / Có. Kế toán trưởng chốt (2026-12-11): lương phải trả hạch toán vào **33411**, KPCĐ vào **3382**. Hệ thống tài khoản chưa có 33411 thì thêm tài khoản chi tiết 33411 dưới 334 trước. Ví dụ:

   | Dùng cho | Nợ | Có |
   |---|---|---|
   | Trừ đoàn phí vào lương | 33411 | 3382 |
   | Thu hồi bồi thường trừ lương | 33411 | 1388 |
   | Chi lương, tạm ứng bằng tiền mặt | 33411 | 1111 |
   | Chi lương chuyển khoản | 33411 | 1121 (tài khoản ngân hàng chi lương) |
   | Nộp BHXH | 3383 | 1121 |
   | Nộp BHYT | 3384 | 1121 |
   | Nộp BHTN | 3386 | 1121 |
   | Nộp KPCĐ | 3382 | 1121 |
   | Nộp đoàn phí (bắt buộc khi nộp đoàn phí, không dùng chung lý do KPCĐ) | 3382 | 1121 |
   | Nộp thuế TNCN | 3335 | 1121 |
   | Ghi nhận thưởng phải trả (NSU10) | 64111 (chi phí lương của nhóm) | 33411 |
   | Thuế TNCN trên thưởng (NSU10) | 33411 | 3335 |
   | Trích trước lương 13, thưởng Tết (NSU10) | 64111 | 335 |
   | Hoàn nhập trích trước khi chi thưởng (NSU10) | 335 | 64111 |
   | Thu thuế TNCN còn thiếu khi quyết toán (NSU11) | 33411 | 3335 |
   | Hoàn thuế TNCN nộp thừa khi quyết toán (NSU11) | 3335 | 33411 |
   | Tiền phép chưa nghỉ khi nghỉ việc (NSU12) | 64111 (chi phí lương của nhóm) | 33411 |
   | Trợ cấp thôi việc (NSU12) | 6422 (hoặc 641) | 33411 |
   | Bồi thường do nghỉ việc trái luật (NSU12) | 33411 | 711 |
   | Trợ cấp ốm đau / thai sản BHXH trả thay lương (NSU17) <!-- [2026-12-17 03:13 PM khanhtd] PHASE-044 — G12 / NT-NS-006: trợ cấp BHXH trả thay lương (đóng góp) --> | 3383 | 33411 |

   Mỗi cách trả tiền (tiền mặt, từng tài khoản ngân hàng) là **một lý do riêng**, vì lý do mang cả tài khoản tiền.
   Lý do trừ đoàn phí phải ghi Có đúng tài khoản mà lý do nộp KPCĐ ghi Nợ.
3. **NSU09 Cài đặt nhân sự – lương**: khai **ngày lễ, Tết của đơn vị** ở khối Ngày làm việc (ngày YYYY-MM-DD cách nhau dấu phẩy, gồm ngày nghỉ bù) — mọi chỗ đếm ngày làm việc bỏ Chủ nhật và các ngày này: đổi số tài khoản trước ngày chi, công tối đa khi tạm ứng theo công nhập tay, báo trước và hạn thanh toán khi nghỉ việc, thử việc tính theo ngày làm việc. Ngày lễ của bảng công vẫn khai ở từng bảng công. <!-- [2026-12-24 05:45 PM khanhtd] PHASE-044 — kế toán chốt 24/12: E3 ngày lễ, F9 quỹ năng suất trên phần vượt, F12 mục 3.2 ghi đủ (đóng góp) --> Điền số cấp duyệt, ba mã cơ quan nhận, các mã lý do ở bước 2, hạn dùng phép tồn năm trước (dạng MM-DD, để trống = 03-31, hết quý I), số ngày làm việc phải đổi số tài khoản trước ngày chi (nhóm *Chi lương chuyển khoản*, mặc định 1), tạm ứng tối đa mỗi người mỗi kỳ (mặc định 5.000.000 đ; 0 = không giới hạn theo số tiền) <!-- [2026-12-21 08:28 PM khanhtd] PHASE-044 — kế toán trả lời bản câu hỏi ngày 21/12 (đóng góp) --> <!-- [2026-12-16 09:32 AM khanhtd] PHASE-044 — G03 (đóng góp) -->, cách miễn thuế tiền làm thêm (nhóm *Thuế TNCN*: mặc định chỉ miễn phần trả cao hơn giờ thường — kế toán trưởng chốt 16/12/2026; chọn "Theo thư viện tham số pháp lý" khi chính sách đổi; bảng đã tính giữ cách cũ, bấm Tính lại để áp cách mới). <!-- [2026-12-16 08:49 AM khanhtd] PHASE-044 — Q044-6 đã chốt (đóng góp) --> Nhập lý do đổi rồi bấm **Lưu cài đặt**. Mỗi lần lưu là một phiên bản mới; bút toán đã ghi không đổi theo.
   Cũng ở NSU09 <!-- [2026-12-17 01:05 PM khanhtd] PHASE-044 — G14 / NT-NS-002: nhắc hạn, đợt trả lương, danh mục vùng lương (đóng góp) -->:
   - **Nhắc hạn**: số ngày nhắc trước hạn (trống = 5), dùng chung cho nộp BH, tờ khai 05/KK-TNCN và các đợt trả lương.
   - **Đợt trả lương** (tối đa 4): tên đợt, ngày trả (1–31; tháng không đủ ngày thì lấy ngày cuối tháng), tháng trả (cùng tháng của kỳ / tháng sau), loại đợt (tạm ứng qua NSU15 / chi lương còn lại qua lệnh chi NSU16). Ví dụ trả 2 lần: đợt 1 ngày 30 cùng tháng, tạm ứng lương cứng; đợt 2 ngày 15 tháng sau, chi lương và thưởng còn lại. Đợt chỉ để nhắc, không tự chi; chưa khai đợt nào thì không nhắc trả lương. Bấm **Lưu đợt trả lương** (lưu cả danh sách).
   - **Danh mục vùng lương**: bấm **+ Thêm vùng**, đặt mã (vd `HN-NT`, không đổi sau khi lập), tên nơi làm việc (vd "Nội thành Hà Nội") và chọn vùng pháp lý I–IV. Mức tiền từng vùng vẫn lấy ở thư viện tham số pháp lý. Sửa vùng pháp lý của một mục → mọi hồ sơ đang gắn mục đổi theo (màn báo số hồ sơ đổi); bảng lương đã tính giữ số cũ. Không xoá, bỏ tích **Còn dùng** để ngừng.
   Hai khối đợt trả lương và vùng lương cần quyền `nhan-su:setting-update` (chủ đơn vị, kế toán trưởng) và quyền mọi chi nhánh.
   - **Chức vụ** <!-- [2026-12-22 10:32 AM khanhtd] PHASE-044 — NT-NS-017: chức vụ, nơi làm việc, tài khoản đăng nhập (đóng góp) -->: chức vụ lấy từ vai trò loại *vị trí công việc* ở màn phân quyền (Người dùng → Vai trò). Lập / sửa quyền của vai ở đó, rồi bấm **Đồng bộ từ vai trò** (cần quyền phân quyền). Với mỗi chức vụ bấm sửa để chọn **cấp đơn vị** (các tên cấp đang có ở Cơ cấu tổ chức, hoặc *Mọi cấp*) và **cách chọn**: một đơn vị (vd bán hàng → một cửa hàng), nhiều đơn vị (leader → nhiều cửa hàng), một đơn vị gồm cả cây con (giám đốc → một vùng). Bỏ tích **Còn dùng** để không chọn mới cho hồ sơ.
4. **Quy tắc hạch toán (ACC41)**: kiểm các khoá tài khoản bảng lương (`payroll_*`: phải trả người lao động, chi phí lương theo nhóm, BHXH, BHYT, BHTN, KPCĐ, thuế TNCN). Đặt khoá **phải trả người lao động = 33411** và **KPCĐ = 3382** theo chốt của kế toán trưởng. Các khoá khác chỉ đổi khi đơn vị dùng tài khoản khác.
5. **Phân quyền**: chỉ chủ đơn vị có quyền xem lương nhóm bảo mật. Cấp thêm cho người khác ở màn phân quyền nếu cần.

## 2. Hồ sơ nhân viên (NSU02)

1. Bấm **+ Thêm**. Mã nhân viên phải có ở **Danh mục nhân viên (DM04)**. Người có quyền danh mục lưu hồ sơ thì mã tự được thêm vào DM04.
   - **Hồ sơ là gốc của DM04** <!-- [2026-12-16 09:15 PM khanhtd] PHASE-044 — đồng bộ DM04 (đóng góp) -->: sửa họ tên, bấm **Ngừng dùng** / **Dùng lại** ở hồ sơ thì tên và trạng thái dùng ở DM04 tự cập nhật theo. Ghi chú, cấp cha, thông tin thêm ở DM04 giữ nguyên. Các ô chọn nhân viên ở phiếu thu / chi, chứng từ, báo cáo công nợ, tài sản… đọc DM04 nên thấy tên mới ngay.
   - Người lưu không có quyền danh mục: hồ sơ vẫn lưu, thông báo ghi "DM04 chưa cập nhật theo hồ sơ". Nhờ người có quyền mở hồ sơ đó bấm **Lưu** lại.
   - Nhân viên đã có ở DM04 (nhập ở danh mục, từ POS) mà chưa có hồ sơ: ở **Bộ lọc → Hiện** chọn **Có ở DM04, chưa có hồ sơ**, tích dòng, bấm **Lập hồ sơ** (mã và tên điền sẵn).
2. Bắt buộc: mã, họ tên, ngày vào làm, chi nhánh, vùng lương. CCCD (12 số) và MST (10 hoặc 12 số) sai dạng thì không lưu được. Để trống thì màn nhắc.
   - **Vùng lương tối thiểu** <!-- [2026-12-17 08:40 AM khanhtd] PHASE-044 — giải thích vùng lương (đóng góp) -->: Nhà nước chia xã, phường thành 4 vùng, mỗi vùng một mức lương tối thiểu tháng — Vùng I cao nhất (nội thành và vùng phát triển nhất của Hà Nội, TP.HCM, Hải Phòng, khu công nghiệp lớn), Vùng II, III thấp dần, Vùng IV thấp nhất (nông thôn, miền núi). Chọn theo **nơi làm việc thực tế** (địa bàn chi nhánh / cửa hàng), không theo nơi ở hay quê quán; chưa rõ thì hỏi kế toán vùng của chi nhánh. Khi lập, duyệt hợp đồng (NSU03), lương cơ bản không được thấp hơn mức tối thiểu của vùng tại ngày bắt đầu hợp đồng. Mức từng vùng xem ở **Kho thư viện (HT14)**, thư viện `vn.tham-so-phap-ly`: nghị định đổi mức thì cập nhật ở đó, không phải sửa hồ sơ. Rê chuột vào dấu **?** cạnh ô để xem lại giải thích này.
   - **Nơi làm việc (danh mục vùng)** <!-- [2026-12-17 01:05 PM khanhtd] PHASE-044 — G14 / NT-NS-002: nhắc hạn, đợt trả lương, danh mục vùng lương (đóng góp) -->: đã khai danh mục vùng lương ở NSU09 thì chọn mục ở ô này — vùng lương tối thiểu tự theo mục, không chọn tay được. Chọn "— Chọn vùng trực tiếp —" để chọn vùng I–IV như cũ. Mục đang ngừng dùng không chọn được cho hồ sơ khác (`NS_NV_ZONE_INACTIVE`); hồ sơ đã gắn sẵn vẫn lưu được. Nhập Excel: cột **Mã vùng lương** (trống = giữ như cũ; mã không có ở danh mục → dòng lỗi `NS_NV_ZONE_UNKNOWN`).
3. Ô dùng khi tính lương và ghi sổ:
   - **Đoàn viên công đoàn**: bảng lương trừ đoàn phí.
   - **Cá nhân cư trú**: bỏ chọn với người không cư trú — thuế 20% trên thu nhập chịu thuế, không giảm trừ gia cảnh, không trừ BH (mục 8).
   - **Nhóm chi phí lương**: trực tiếp sản xuất, quản lý phân xưởng, bán hàng, quản lý doanh nghiệp. Quyết định tài khoản chi phí khi ghi sổ.
   - **Bộ phận**: mã phòng ban trên sổ (không bắt buộc).
   - **Mã đối tượng (công nợ)**: mã của nhân viên ở danh mục đối tượng. Cần khi trừ lương thu hồi bồi thường hoặc khoản trừ khác.
   - **Bảo mật lương**: người không có quyền xem lương bảo mật thấy tên nhưng không thấy số của người này.
   - **Phép năm cơ bản**: 12 ngày (bình thường), 14 (nặng nhọc, độc hại, chưa thành niên, khuyết tật), 16 (đặc biệt nặng nhọc). Thâm niên đủ 5 năm cộng 1 ngày, máy tự tính từ ngày vào làm.
4. Thêm **người phụ thuộc** (tên, quan hệ, từ tháng, đến tháng) để giảm trừ gia cảnh. Cột **Đăng ký thuế** ghi việc đăng ký người phụ thuộc với cơ quan thuế: *Chưa đăng ký*, *Đã nộp* (ghi **Ngày nộp**, không sau hôm nay), *Đã đăng ký* (cần MST hoặc số CCCD của người phụ thuộc). Trạng thái này chỉ để theo dõi, không đổi số giảm trừ khi tính lương. <!-- [2026-12-18 09:50 AM khanhtd] PHASE-044 — G22: trạng thái đăng ký người phụ thuộc (đóng góp) -->
5. Không xoá hồ sơ. Nhân viên nghỉ: bấm **Ngừng dùng**.
6. **Số tài khoản nhận lương** <!-- [2026-12-16 09:32 AM khanhtd] PHASE-044 — G03 (đóng góp) -->: số nhập lúc thêm hồ sơ dùng ngay. Sửa số ở hồ sơ đã có thì phần mềm **không đổi ngay** mà tạo yêu cầu đổi, hồ sơ giữ số cũ. Yêu cầu hiện ở menu **Đổi số tài khoản nhận lương** (NSU14, ngay dưới Hồ sơ nhân viên); lọc **Tất cả** để xem lịch sử đã duyệt / từ chối / huỷ. Người có quyền duyệt (chủ đơn vị, kế toán trưởng) tích dòng, bấm **Duyệt** hoặc **Từ chối** (nhập lý do). Người gửi không tự duyệt được. Mỗi nhân viên chỉ một yêu cầu chờ duyệt; gửi nhầm thì bấm **Huỷ yêu cầu**. Duyệt xong, chi chuyển khoản vào số mới bị chặn trong 3 ngày (đổi cài đặt ở NSU09).
7. **Nhập từ Excel** <!-- [2026-12-16 11:02 PM khanhtd] PHASE-044 — nhập Excel (đóng góp) -->: nút **Nhập từ Excel** trên thanh danh sách mở trình nhập 4 bước (như DM04): **Tải tệp mẫu** (có sheet Hướng dẫn ghi cách điền từng cột) → chọn tệp, ghép cột → **Kiểm tra** (chạy đúng luật như lưu tay, chưa ghi gì) → ghi các dòng hợp lệ, tải tệp lỗi để sửa.
   - **Hồ sơ**: mã đã có hồ sơ thì chỉ ô có giá trị được ghi đè, ô trống giữ nguyên (người phụ thuộc giữ nguyên); mã chưa có thì thêm hồ sơ. Chọn chế độ Thêm mới / Cập nhật / Cả hai. Mã chưa có ở DM04 được thêm vào DM04 khi bạn có quyền danh mục; không có quyền thì dòng đó báo lỗi. Sửa số tài khoản qua Excel cũng thành yêu cầu chờ duyệt (NSU14).
   - **Người phụ thuộc**: **Thêm ▾ → Người phụ thuộc từ Excel**. Mỗi dòng một người của một nhân viên đã có hồ sơ; trùng CCCD (hoặc MST, không có giấy tờ thì trùng họ tên) với người đã khai thì thay thông tin, không thì thêm.
   - Ngày ghi dd/mm/yyyy, tháng mm/yyyy; Có / Không ghi "Có", "Không" hoặc "x"; vùng ghi I–IV hoặc 1–4.
8. **Chức vụ và tài khoản đăng nhập** <!-- [2026-12-22 10:32 AM khanhtd] PHASE-044 — NT-NS-017: chức vụ, nơi làm việc, tài khoản đăng nhập (đóng góp) -->:
   - Chọn **Chức vụ** (mỗi người một chức vụ), rồi chọn **Nơi làm việc**: danh sách chỉ hiện đơn vị đúng cấp của chức vụ, có ô tìm và đường dẫn trong cây (vd *Công ty / Vùng Bắc*). Chức vụ nhiều đơn vị thì tích nhiều cửa hàng.
   - Nhập **Email đăng nhập** để lập tài khoản. Người lưu không có quyền phân quyền: tài khoản ở trạng thái **Chờ cấp** (nháp), chưa vào danh sách Người dùng.
   - Người có quyền phân quyền lưu hồ sơ (nhập mật khẩu của mình để xác nhận): phần mềm tạo người dùng và gán quyền của chức vụ tại đúng nơi làm việc, trạng thái thành **Đã cấp**. Mật khẩu tạm hiện **một lần**, bấm **Chép** để gửi nhân viên; nhân viên đổi mật khẩu ở lần đăng nhập đầu. Không cấp được vai có quyền cao hơn quyền của chính người cấp.
   - Đổi chức vụ hoặc nơi làm việc: tài khoản về **Chờ cấp**; người có quyền lưu lại thì quyền cũ tự thu hồi, quyền mới được gán. Quyền cấp tay ở màn Vai trò không bị đụng.
   - Đã có tài khoản thì đổi email ở **Người dùng (HT01)**, không đổi ở hồ sơ.
   - **Nghỉ việc** <!-- [2026-12-22 01:57 PM khanhtd] PHASE-044 — NT-NS-017: nghỉ việc thu hồi quyền, khoá tài khoản (đóng góp) -->: duyệt hồ sơ nghỉ việc thì tài khoản thành **Chờ thu hồi, khoá** từ ngày sau ngày làm việc cuối (ngừng dùng hồ sơ: từ hôm nay). Người có quyền phân quyền mở hồ sơ, nhập mật khẩu của mình, bấm **Thu hồi quyền và khoá tài khoản**: mọi quyền của người đó bị thu hồi (cả quyền cấp tay ở màn Vai trò), tài khoản bị khoá và đăng xuất ngay. Tới ngày mà chưa khoá thì hồ sơ hiện ở khối **Việc cần làm** trên màn này. Mã nhân viên và tài khoản vẫn gắn với hồ sơ để truy vết, không xoá.
   - Hồ sơ đang chờ khoá / đã khoá không đổi được chức vụ, nơi làm việc, email. Nhận lại người cũ: **Dùng lại** hồ sơ rồi lưu bởi người có quyền phân quyền — tài khoản cũ được mở khoá, gán lại quyền theo chức vụ.

## 3. Hợp đồng lao động (NSU03)

1. Kế toán lập hợp đồng: loại (thử việc, xác định thời hạn, không xác định thời hạn), ngày bắt đầu, ngày kết thúc, lương cơ bản, phụ cấp tính đóng BHXH, có đóng bảo hiểm không.
   - **Hợp đồng thử việc riêng** (loại Thử việc): không đóng bảo hiểm, khấu trừ thuế TNCN 10% khi chi từ ngưỡng, dù thử việc bao lâu. Chọn loại Thử việc thì ô Tham gia bảo hiểm tự bỏ tích; tích lại thì báo `NS_HD_PROBATION_INSURED`.
   - **Thử việc có đóng bảo hiểm**: ghi điều khoản thử việc trong HĐLĐ xác định / không xác định thời hạn. Hợp đồng đó đóng bảo hiểm, thuế lũy tiến như nhân viên chính thức.
2. Máy kiểm theo tham số pháp lý tại ngày bắt đầu:
   - lương không thấp hơn lương tối thiểu vùng;
   - thời gian thử việc đúng hạn;
   - hợp đồng xác định thời hạn không quá 36 tháng và không ký lần thứ ba;
   - không chồng thời gian với hợp đồng khác.
3. Kế toán trưởng bấm **Duyệt**. Hợp đồng đã duyệt không sửa được; thay đổi thì lập hợp đồng mới. Hợp đồng sắp hết hạn trong 30 ngày có nhắc.

Chỉ nhân viên có **hợp đồng đã duyệt** trong kỳ mới vào bảng lương.

**Hợp đồng lương net** <!-- [2026-12-18 03:32 PM khanhtd] PHASE-044 — G20 / NT-NS-014: lương net → gross (đóng góp) -->: ô **Kiểu lương** chọn *Net* khi hợp đồng thoả thuận số thực nhận.
- Ô lương là **lương net thoả thuận / tháng**; nhập thêm **Lương đóng BH** (số trước thuế theo thang bảng lương, không thấp hơn lương tối thiểu vùng). Hợp đồng net không có ô phụ cấp tính đóng BHXH: gộp phụ cấp vào lương net.
- Mỗi kỳ bảng lương tính các khoản như thường (lương theo công, làm thêm, khoản cộng — đều là số net), rồi cộng dòng **"Thuế TNCN, BH người lao động DN chịu thay"** sao cho thực lĩnh (trước đoàn phí, khoản trừ khác, tạm ứng) đúng bằng phần net của kỳ. Thuế tính bằng chính bảng bậc của thư viện, thực lĩnh có thể lệch 1 đồng do làm tròn.
- Đợt thưởng, quyết toán nghỉ việc của người lương net cũng quy đổi như vậy. Sổ, bảng kê, tờ khai 05/KK, chứng từ khấu trừ dùng gross đã quy đổi; báo tăng / giảm BH (D02-LT) dùng lương đóng BH.
- Nhập từ Excel: cột **Kiểu lương** ghi *Net* (trống = Gross), cột **Lương cơ bản** ghi lương net, cột **Lương đóng BH** bắt buộc khi có đóng bảo hiểm, cột phụ cấp để trống. Hợp đồng Gross mà ghi Lương đóng BH thì dòng đó báo lỗi. <!-- [2026-12-21 08:43 AM khanhtd] PHASE-044 — G20: nhập hợp đồng net từ Excel (đóng góp) -->

**Nhập hợp đồng từ Excel** <!-- [2026-12-16 11:02 PM khanhtd] PHASE-044 — nhập Excel (đóng góp) -->: nút **Nhập từ Excel** trên thanh danh sách. Mỗi dòng lập một hợp đồng **Nháp** (số hợp đồng không trùng), kiểm đủ luật như lập tay; kế toán trưởng vẫn duyệt từng hợp đồng.

## 4. Chấm công và đơn từ (NSU06, NSU07)

Làm trước bảng lương mỗi tháng. Bảng lương lấy công từ **bảng công đã chốt**.

### Ca làm việc (một lần, NSU06)

Ở phần **Ca làm việc**, bấm **+ Ca**: mã, tên, giờ vào, giờ ra, phút nghỉ giữa ca, số giờ của ca rơi vào ban đêm (22h–6h). Giờ ra nhỏ hơn giờ vào là ca qua đêm. Máy tự tính giờ làm của ca. Ca không xoá được, chỉ bỏ chọn **Còn dùng**. Không bắt buộc khai ca.

### Lập bảng công (NSU06, kế toán)

1. Bấm **+ Lập bảng công**, chọn kỳ, chi nhánh, ngày nghỉ hằng tuần (mặc định Chủ nhật), ngày lễ trong kỳ (gõ số ngày, cách nhau dấu phẩy).
2. Công chuẩn để trống thì máy lấy số ngày trong tháng trừ ngày nghỉ hằng tuần. Ngày lễ vẫn tính vào công chuẩn vì được hưởng lương.
3. Bấm **Lập bảng công**. Mỗi nhân viên có hợp đồng đã duyệt trong kỳ có một dòng mỗi ngày trong thời gian hợp đồng: **X** ngày thường, **N** nghỉ tuần, **L** ngày lễ. Đơn đã duyệt được ghi sẵn vào ngày.

Mã công (theo bảng 2.3 của bản mô tả nghiệp vụ kế toán):

| Mã | Nghĩa | Tính lương |
|---|---|---|
| X | Làm việc đủ ca | Hưởng lương, 1 công |
| X/2 | Làm nửa ca | Hưởng lương, 0,5 công |
| G <!-- [2026-12-30 09:19 AM khanhtd] PHASE-044 — mã G làm theo giờ (đóng góp) --> | Làm theo giờ: nhập số giờ làm thật trong ngày | Hưởng lương theo giờ: công = giờ ÷ giờ làm việc/ngày (3 giờ ÷ 8 = 0,375 công), tối đa 1 công; phần còn lại của ngày không lương nhưng **không tính là vắng**; chỉ ngày làm việc thường, không chia nửa ngày |
| P | Nghỉ phép năm | Hưởng lương |
| L | Nghỉ lễ, tết | Hưởng lương |
| R | Việc riêng có lương (cưới, tang…) | Hưởng lương |
| HT | Hỗ trợ cửa hàng khác | Hưởng lương như ngày làm |
| RO | Nghỉ không lương | Không lương, tính vào ngưỡng không đóng BH |
| Ô | Nghỉ ốm có chứng từ (BHXH trả) | Không lương, tính vào ngưỡng không đóng BH |
| TS | Nghỉ thai sản (BHXH trả) | Không lương, tính vào ngưỡng không đóng BH; không chia nửa ngày |
| V | Vắng không phép | Không lương, tính vào ngưỡng không đóng BH |
| N | Nghỉ hằng tuần | Không tính |

Luật của bản mô tả: **tổng công hưởng lương ≤ công chuẩn + số ngày lễ** trong kỳ. Máy chặn khi chốt công và khi tính lương.

### Chấm từng ngày (NSU06)

1. Mở bảng công, bấm vào ô của một ngày. Khung bên dưới hiện ngày đó.
2. Sửa mã công. Nghỉ nửa ngày: giữ mã nửa đầu, chọn **Nửa ngày sau** (ví dụ X + P = nửa ngày làm, nửa ngày phép).
3. Nhập giờ làm thêm, giờ làm đêm, phần làm thêm rơi vào ban đêm. Chọn ca thì máy điền sẵn giờ đêm của ca.
4. Ô đã sửa tô vàng. Bấm **Lưu ngày công**. Ô sai tô đỏ, rê chuột để xem lý do.
5. **Đi hỗ trợ cửa hàng khác** <!-- [2026-12-18 04:02 PM khanhtd] PHASE-044 — G19 / NT-NS-013: nhân viên luân chuyển (đóng góp) -->: chấm mã **HT** (hoặc nửa ngày sau HT), rồi chọn **Cửa hàng được hỗ trợ**. Khi ghi sổ bảng lương tháng, chi phí lương của nhân viên bán hàng được chia theo giờ làm ở từng cửa hàng (xem Bước 4 ở mục 6). Để trống thì giờ hỗ trợ tính cho cửa hàng nhà. Nhập lại bằng Excel không xoá cửa hàng đã chọn của ngày HT.
6. **Chấm cả bảng bằng Excel** <!-- [2026-12-16 11:02 PM khanhtd] PHASE-044 — nhập Excel ngày công (đóng góp) -->: ở danh sách bảng công, tích một bảng **Đang chấm**, bấm **Nhập Excel**. Tệp mẫu có sẵn mọi nhân viên × ngày của bảng với mã công hiện tại: sửa ô cần đổi (xoá dòng không đổi cũng được) rồi nhập lại. Chỉ ghi đè ngày đã có trong bảng; dòng sai (mã công lạ, ngày ngoài kỳ / ngoài hợp đồng) báo lỗi, dòng đúng vẫn ghi. Giờ làm đêm để trống thì máy tính theo ca.

Loại làm thêm do lịch quyết định, không do mã: làm thêm ngày lễ là làm thêm ngày lễ, ngày nghỉ tuần là làm thêm nghỉ tuần. Đi làm ngày nghỉ tuần thì giữ mã N, nhập giờ làm thêm.

Đổi ngày nghỉ tuần, ngày lễ, công chuẩn, hoặc có nhân viên mới / hợp đồng mới: sửa ở đầu bảng rồi bấm **Cập nhật lịch, nhân viên**. Ngày chưa ai sửa đổi mã theo lịch mới; ngày đã sửa giữ nguyên.

### Đơn từ (NSU07)

1. Bấm **+ Lập đơn**, chọn chi nhánh, nhân viên, loại đơn: phép năm (P), việc riêng có lương (R), không lương (RO), ốm có chứng từ (Ô), thai sản (TS, không chọn nửa ngày được), hỗ trợ cửa hàng khác (HT), làm thêm giờ, quên chấm công (X).
2. Chọn ngày. Đơn làm thêm, quên chấm công, nghỉ nửa ngày chỉ một ngày. Đơn làm thêm nhập số giờ và phần ban đêm. Đơn hỗ trợ cửa hàng khác chọn thêm **Cửa hàng được hỗ trợ**; duyệt đơn thì cửa hàng đó ghi vào ngày HT.
3. Kế toán trưởng mở đơn, bấm **Duyệt** hoặc **Từ chối** (nhập lý do). Người lập đơn không tự duyệt đơn của mình.
4. Duyệt thì đơn ghi vào bảng công đang mở (ô có nguồn "đơn"). Đơn nghỉ không trừ vào ngày nghỉ tuần, ngày lễ.
5. Huỷ đơn đã duyệt thì ngày công trở về như cũ.

Kỳ đã chốt công thì không duyệt hay huỷ đơn được. Mở lại công trước.

### Làm thêm giờ: tính tiền hay nghỉ bù (NSU07)

<!-- [2026-12-29 04:27 PM khanhtd] PHASE-044 — người duyệt chọn tính tiền / nghỉ bù; đơn Nghỉ bù (đóng góp) -->
Khi duyệt **đơn làm thêm**, người duyệt chọn một trong hai cách:

- **Tính tiền theo giờ** (mặc định): giờ làm thêm cộng vào bảng công, bảng lương trả tiền làm thêm như cũ.
- **Tính nghỉ bù**: giờ làm thêm **không** cộng vào bảng công và **không trả tiền**. Phần mềm cộng *giờ làm thêm × tỷ lệ đổi* vào **quỹ nghỉ bù** của nhân viên. Ví dụ tỷ lệ 150%: làm thêm 4 giờ được 6 giờ nghỉ bù.

Dùng quỹ: lập đơn loại **Nghỉ bù (NB)** (cả ngày hoặc nửa ngày). Phần mềm trừ *số ngày đi làm của đơn × giờ làm việc / ngày* (thường 8 giờ; nửa ngày 4 giờ), không tính ngày nghỉ tuần, ngày lễ. Đơn vượt số giờ còn xin được thì bị chặn. Duyệt thì ngày đó ghi **NB** ở bảng công, hưởng lương như ngày đi làm. Màn đơn hiện quỹ: được cộng, đã nghỉ, đang chờ duyệt, còn xin được.

- Tỷ lệ đổi khai ở **NSU09**, mục *Làm thêm giờ, nghỉ bù*, dạng phần trăm (100 = 1 giờ đổi 1 giờ). Để trống là 100. Tỷ lệ lấy lúc duyệt; đơn đã duyệt giữ số cũ.
- Huỷ đơn làm thêm đã tính nghỉ bù: bị chặn nếu số giờ đó đã được dùng hoặc đặt cho đơn nghỉ bù. Huỷ đơn nghỉ bù trước.
- Giờ làm thêm tính nghỉ bù vẫn cộng vào cảnh báo đỏ giờ làm thêm tháng.

### Cảnh báo giờ làm thêm (NSU06)

<!-- [2026-12-29 02:10 PM khanhtd] PHASE-044 — cảnh báo đỏ giờ làm thêm trong tháng (đóng góp) -->
Nhân viên có tổng giờ làm thêm trong tháng (ngày thường + nghỉ tuần + lễ) **quá 35 giờ** thì dòng của người đó tô đỏ, cột **LT** chữ đỏ, và đầu bảng có dòng báo số người vượt. Rê chuột vào cột LT để xem tổng giờ. Thẻ **Chấm công từ POS** có cột **LT tháng (giờ)**, dòng vượt mốc cũng tô đỏ.

- Mốc 35 đổi được ở **Cài đặt nhân sự – lương (NSU09)**, mục *Cảnh báo giờ làm thêm*. Để trống là 35; nhập 0 là tắt cảnh báo.
- Đúng bằng mốc chưa tính là vượt.
- Chỉ là cảnh báo: vẫn chốt công được. Giới hạn 40 giờ / tháng của Bộ luật Lao động vẫn được kiểm khi tính bảng lương.

### Chốt công (NSU06, kế toán trưởng)

1. Duyệt hoặc từ chối hết đơn chờ duyệt của kỳ.
2. Mở bảng công, bấm **Chốt công**. Máy kiểm: không còn đơn chờ duyệt, danh sách nhân viên khớp hợp đồng, mọi ngày đúng luật, không ai có công hưởng lương vượt công chuẩn + ngày lễ.
3. Sau khi chốt, vào bảng lương bấm **Tính lại**.

Chốt công cũng cộng và trừ phép năm (mục 5). Ai nghỉ phép (P) quá số phép còn lại thì không chốt được.

Cần sửa sau khi chốt: nhập lý do, bấm **Mở lại công**, sửa, chốt lại, rồi tính lại bảng lương. Bảng lương kỳ đó đã gửi duyệt thì phải trả lại về nháp trước. Kỳ sau đã chốt thì mở lại kỳ sau trước.

### Chấm công từ POS (NSU06)
<!-- [2026-12-24 10:30 AM khanhtd] PHASE-044 — B12 / NT-NS-018: thẻ Chấm công từ POS (đóng góp) -->

Nhân viên chấm vào / ra trên máy bán hàng (POS). Cầu nối POS gửi từng lượt sang open-ketoan ngay khi chấm, sửa hoặc xoá. Thẻ **Chấm công từ POS** ở cuối màn NSU06 liệt kê các lượt đó, tự làm mới mỗi 30 giây (bỏ ô *Tự làm mới* nếu muốn dừng).

- Lọc theo chi nhánh, từ ngày, đến ngày; *Chỉ lượt chưa ghép hồ sơ* để tìm người chưa gắn hồ sơ.
- Thẻ chỉ để xem và đối chiếu. **Bảng công vẫn do kế toán giữ**: lượt chấm không tự sửa ngày công nào.
- POS sửa một lượt thì dòng tự cập nhật; POS xoá thì dòng ghi *POS đã xoá*.

**Ghép người.** Tài khoản đăng nhập POS là tài khoản WordPress. Lần đầu, phần mềm tự ghép khi email tài khoản WordPress trùng email đăng nhập ở hồ sơ (NSU02). Không trùng thì dòng hiện *Chưa ghép*: người có quyền sửa hồ sơ chọn dòng, bấm **Ghép hồ sơ**, chọn hồ sơ của chi nhánh đó. Ghép một lần là đủ: các lượt cũ và mọi lượt sau của tài khoản đó tự gắn hồ sơ. Một hồ sơ chỉ ghép một tài khoản WordPress.

<!-- [2026-12-24 03:30 PM khanhtd] PHASE-044 — B12 §9.3: Lấy công từ POS, tài khoản POS từ hồ sơ (đóng góp) -->
**Lấy công từ POS.** Mở bảng công nháp (NSU06), bấm **Lấy công từ POS** ở chân cửa sổ. Phần mềm điền ngày công từ lượt chấm của những người đã ghép hồ sơ, theo cách tạm dùng tới khi kế toán chốt (NT-NS-018, Q-CC-1…4):

- Cộng số công các ca trong ngày: từ 1 trở lên là **X**, từ 0,5 là **X/2**, dưới 0,5 mà có giờ làm thì **G** kèm số giờ làm thật (giờ làm trừ giờ làm thêm). Chủ nhật, ngày lễ giữ ký hiệu, giờ làm thành giờ làm thêm.
- POS ghi *Nghỉ có phép* → **P**; *Nghỉ không phép* hoặc *Vắng* → **V**.
- Chấm ở cửa hàng khác cả ngày → **HT** (hỗ trợ), ghi cửa hàng được hỗ trợ.
- **Không điền, đưa vào danh sách cần xem:** chấm thiếu giờ ra, ca chưa xong, nửa ngày ở cửa hàng khác, dưới nửa công, chấm ở hai cửa hàng, vừa nghỉ vừa làm.
- **Ngày kế toán đã sửa tay và ngày có đơn đã duyệt giữ nguyên.** Bảng công đã chốt thì không lấy được, phải mở lại.
- Bấm lại nhiều lần không sao: ngày không đổi được bỏ qua; POS xoá lượt thì ngày đó trả về ký hiệu mặc định.

Sau khi lấy, cửa sổ báo số ngày đã điền, số ngày giữ vì đã sửa tay, số lượt chưa ghép hồ sơ và danh sách ngày cần xem.

### Tài khoản POS (WordPress) từ hồ sơ (NSU02)

Khi đơn vị chọn **Nơi tạo tài khoản nhân viên = WordPress (POS)** ở NSU09, tài khoản của nhân viên được tạo trên WordPress của cửa hàng, không tạo tài khoản mật khẩu riêng của open-ketoan.

1. Ở NSU09, khối Chức vụ, mỗi chức vụ chọn **Vai trò POS** (mặc định *tmd_pos_user*).
2. HR lập hồ sơ, nhập email, chọn chức vụ và nơi làm việc.
3. Người có quyền phân quyền bấm **Lưu quyền**. Phần mềm sinh **mật khẩu tạm** và hiện **một lần**, có nút **Chép** để gửi nhân viên qua Zalo. Phần mềm chỉ giữ bản băm tới khi cầu nối tạo xong tài khoản rồi xoá.
4. Cầu nối POS tạo tài khoản WordPress, gắn vào site của từng cửa hàng nơi người đó làm, đặt vai trò POS, rồi báo lại. Hồ sơ hiện **Đã có tài khoản POS** kèm mã tài khoản. Trong lúc chờ, hồ sơ hiện *Đang tạo*.
5. Nhân viên đăng nhập lần đầu bằng mật khẩu tạm thì **bắt buộc đổi mật khẩu**; chưa đổi thì chưa vào POS được.

Ở khối **Tài khoản POS** trên hồ sơ:
- **Cập nhật tài khoản POS**: sau khi đổi chức vụ hoặc cửa hàng, gửi lại vai trò và site. Không đổi mật khẩu.
- **Đặt lại mật khẩu**: sinh mật khẩu tạm mới, hiện một lần, nhân viên bị đăng xuất và phải đổi lại khi đăng nhập.
- **Khoá tài khoản POS**: bỏ mọi vai trò trên các site của đơn vị và chặn đăng nhập. Tài khoản không bị xoá, mã vẫn gắn hồ sơ để truy vết.
- Cầu nối báo lỗi (vd email đã thuộc tài khoản khác, vai trò POS không có trên site) thì khối hiện lỗi; sửa rồi bấm lại.

Email đã có tài khoản WordPress thì cầu nối dùng lại tài khoản đó, không đổi mật khẩu của người đó.

**Nghỉ việc, ngừng dùng hồ sơ.** Hồ sơ có tài khoản POS chuyển sang *chờ khoá* như R34 và hiện ở **Việc cần làm** từ ngày phải khoá. Người có quyền phân quyền mở hồ sơ, bấm **Thu hồi quyền và khoá tài khoản**: phần mềm gửi khoá tài khoản POS cho cầu nối (không cần nhập mật khẩu khi hồ sơ không có tài khoản open-ketoan). Cầu nối báo xong thì hồ sơ *Đã khoá*. Ở chế độ này khối tài khoản cũ không hiện ô *Chờ cấp* và ô mật khẩu.

## 5. Phép năm (NSU08)

Sổ phép **không nhập tay**. Máy tự cộng và trừ khi chốt công. Muốn sửa số dư thì lập phiếu điều chỉnh, người khác duyệt.

### Phép được hưởng

- Cả năm = phép cơ bản ở hồ sơ (12 / 14 / 16) + thâm niên (đủ 5 năm làm việc cộng 1 ngày).
- Mỗi tháng chốt công, ai đủ điều kiện được cộng một phần mười hai. Ví dụ vào làm 01/4, phép 12 ngày: mỗi tháng cộng 1, cả năm 9 ngày.
- Tháng đủ điều kiện: số ngày đi làm, nghỉ hưởng lương, ốm, thai sản từ nửa công chuẩn trở lên. Tháng nghỉ không lương quá nửa thì không cộng.
- Ngày nghỉ phép (mã P trên bảng công đã chốt) bị trừ khỏi sổ.

### Bắt đầu dùng: nhập số dư đầu

Nhân viên đang còn phép từ trước khi dùng phần mềm:

1. Mở **Phép năm**, bấm **+ Phiếu điều chỉnh**.
2. Chọn nhân viên, năm, số ngày, ghi lý do ("Số dư đầu khi bắt đầu dùng phần mềm"). Bấm **Lập phiếu**.
3. Kế toán trưởng mở phiếu ở danh sách phiếu bên dưới, bấm **Duyệt**. Người lập không tự duyệt.

Số ngày âm là trừ bớt. Phiếu trừ không được làm số dư âm. Sửa sai về sau cũng làm bằng phiếu như vậy.

### Xin nghỉ phép

Lập đơn phép năm ở NSU07. Form hiện số ngày **còn xin được** = còn lại − các đơn phép khác chưa chốt công. Đơn vượt số này bị chặn cả khi lập lẫn khi duyệt. Số ngày đơn tính theo lịch bảng công: bỏ ngày nghỉ tuần, ngày lễ; nửa ngày tính 0,5.

### Xem sổ phép

Bảng chính: được hưởng, tồn năm trước, hạn tồn, đã cộng, điều chỉnh, đã nghỉ, tồn hết hạn, còn lại, đơn chưa chốt, còn xin được. Cột **Nhắc** báo phép tồn sắp hết hạn trong 60 ngày. Bấm một dòng để xem từng lần cộng, trừ.

Ô **Tính tới ngày**: để trống là hôm nay. Chọn một ngày sau hạn phép tồn để xem phần sẽ mất.

### Chốt phép năm (kế toán trưởng)

1. Chốt công tháng 12 của chi nhánh. Duyệt hoặc huỷ hết phiếu điều chỉnh chờ duyệt của năm.
2. Bấm **Chốt phép năm…**, chọn năm, chi nhánh, bấm **Chốt năm**.
3. Số còn lại cuối năm chuyển thành **phép tồn** năm sau, hết hạn theo cài đặt (mặc định 31/3). Nghỉ trước hạn thì trừ phép tồn trước. Quá hạn chưa nghỉ thì phần tồn mất.

Năm đã chốt thì không lập phiếu điều chỉnh cho năm đó, không mở lại công các tháng của năm đó. Cần sửa: bấm **Mở lại chốt năm** (nhập lý do). Chỉ mở lại được khi phép tồn chưa được trừ ở năm sau.

## 6. Lương hằng tháng

### Bước 1: Tạm ứng giữa tháng (NSU15, nếu có)

<!-- [2026-12-16 09:32 AM khanhtd] PHASE-044 — G03 / G07: tạm ứng nhiều người, trần theo công đã làm, cách chi (đóng góp) -->
1. Vào menu **Tạm ứng lương** (NSU15, ngay trên Chi lương), chọn đúng một chi nhánh, bấm **+ Tạm ứng**. Danh sách phiếu tạm ứng của kỳ cũng xem và huỷ ở đây. Kỳ đó phải có bảng công (NSU06) để biết công đã làm. Không lập bảng công thì nhập công ở bảng lương nháp (NSU04), bấm **Tính lại** rồi tạm ứng; phần mềm tính không quá số ngày làm việc từ đầu kỳ tới ngày chi. <!-- [2026-12-21 08:28 PM khanhtd] PHASE-044 — kế toán trả lời bản câu hỏi ngày 21/12 (đóng góp) -->
2. Bảng hiện nhân viên đang dùng của chi nhánh. Nhập số tạm ứng ở dòng từng người; dòng để trống thì không tạm ứng.
3. Chọn kỳ lương sẽ trừ, ngày chi, **cách chi** (chuyển khoản hoặc tiền mặt). Lý do để trống thì dùng lý do chi lương ở NSU09.
4. Bấm **Lập phiếu**. Mỗi người một phiếu ghi sổ ngay: Nợ 334 của nhân viên, Có tiền.

Phần mềm kiểm hết các dòng trước khi lập. **Một dòng sai thì không phiếu nào được lập**; lỗi hiện ở cột **Lỗi** của dòng đó. Các trường hợp bị chặn:

| Trường hợp | Cách xử lý |
|---|---|
| Bảng lương kỳ đó đã gửi duyệt | Chọn kỳ sau, hoặc nhờ người duyệt trả bảng về nháp |
| Tạm ứng trong kỳ (đã có + lần này) vượt công đã làm tới ngày chi × lương ngày | Giảm số; lời nhắc ghi số còn tạm ứng được. Lương ngày = (lương hợp đồng + phụ cấp tính BHXH) / công chuẩn của bảng công. Công đã làm = công hưởng lương (làm, phép, lễ, việc riêng có lương) tới ngày chi |
| Tạm ứng trong kỳ (đã có + lần này) vượt mức tối đa mỗi người ở NSU09 (mặc định 5.000.000 đ) | Giảm số; hoặc đổi mức ở NSU09 |
| Người có hồ sơ nghỉ việc đã duyệt | Bỏ người đó; tiền còn lại trả ở bảng quyết toán nghỉ việc (NSU12) |
| Chuyển khoản mà hồ sơ chưa có số tài khoản đã duyệt, hoặc số đổi chưa đủ 1 ngày làm việc trước ngày chi | Chờ tới ngày lời nhắc ghi, hoặc chọn tiền mặt |

Ví dụ: lương hợp đồng 26.000.000, công chuẩn 26, tới ngày 12/11 đã làm 10 công → lương các ngày đã làm là 10.000.000; với mức mặc định thì tạm ứng được 5.000.000 trong kỳ.

### Bước 2: Lập và tính bảng lương (NSU04, kế toán)

1. Bấm **+ Lập bảng lương**, chọn kỳ, chi nhánh, công chuẩn của tháng (kỳ có bảng công đã chốt thì máy lấy công chuẩn của bảng công), chính sách đơn vị: % đoàn phí và trần, mốc ngày đóng BH (14), mức miễn thuế tiền ăn ca, trần thu hồi, trần làm thêm cả năm (200 giờ, ngành được phép 300 giờ).
2. Bảng tự lấy mọi nhân viên đủ điều kiện, mặc định đủ công, tính ngay. Mỗi kỳ × chi nhánh chỉ có một bảng chưa huỷ.
3. Kỳ có bảng công đã chốt: công, nghỉ không lương, làm thêm, giờ đêm lấy từ bảng công, ô chỉ xem. Kỳ không có bảng công: nhập tay. Nhập từng dòng: công hưởng lương, nghỉ không lương, giờ làm thêm (ngày thường, nghỉ tuần, lễ), giờ đêm, hoa hồng, ăn ca, phụ cấp khác, tạm ứng nhập tay (tạm ứng chi ngoài phần mềm), thu hồi, trừ khác.
4. Bấm **Tính lại**. Máy tính lại cả bảng với hồ sơ, hợp đồng và tham số pháp lý tại ngày cuối kỳ. Dòng sai được tô đỏ; khi có lỗi chặn thì không dòng nào được lưu.
   - **Nhập bằng Excel** <!-- [2026-12-22 04:50 PM khanhtd] PHASE-044 — nhập Excel đầu vào bảng lương nháp (đóng góp) -->: ở bảng nháp bấm **Nhập Excel**, tải tệp mẫu. Tệp có sẵn mọi nhân viên của bảng với số đang có: công hưởng lương, nghỉ không lương, làm thêm (thường / nghỉ tuần / lễ), giờ đêm, làm thêm ban đêm, năng suất / hoa hồng, ăn ca, phụ cấp khác, tạm ứng thêm, thu hồi bồi thường, trừ khác. Sửa ô cần đổi rồi nhập lại; ô trống giữ số cũ, ghi 0 để bỏ khoản. Bấm **Kiểm tra** để xem dòng sai trước khi ghi. Khi ghi, máy tính lại cả bảng như bấm Tính lại. Chỉ sửa người đã có trong bảng, không thêm người. Kỳ có bảng công đã chốt thì cột công, giờ để trống, sửa ở NSU06. Người có lương bảo mật chỉ nhập được khi bạn có quyền xem lương bảo mật.
5. Lương năng suất cửa hàng (quỹ) không nhập ở cột "Năng suất, hoa hồng" — cột đó cho năng suất / hoa hồng cá nhân nhập tay. Khoản **NANG_SUAT_CH** lấy từ quỹ năng suất đã duyệt (NSU13, mục 10) khi bấm Tính lại — cộng mọi cửa hàng nhân viên được chia (kể cả giờ hỗ trợ cửa hàng khác).
6. Cột cuối: tổng thu nhập, BH người lao động, đoàn phí, thuế TNCN, **thực lĩnh**, **chuyển khoản** (thực lĩnh − tạm ứng).

Tham số pháp lý (lương cơ sở, tối thiểu vùng, tỷ lệ bảo hiểm, biểu thuế) lấy từ thư viện tham số. Màn ghi rõ phiên bản thư viện và ngày đọc.

**Có đóng BH tháng này không** (mốc 14 ngày, kế toán trưởng chốt 2026-12-11):

- Làm đủ tháng: nghỉ không lương (RO, Ô, TS, V) từ 14 ngày trở lên thì tháng đó không đóng.
- Vào làm hoặc nghỉ việc giữa tháng (hợp đồng không phủ cả tháng): đóng khi công hưởng lương trong tháng từ 14 ngày trở lên.

**Làm thêm và thuế TNCN.** Tiền làm thêm vẫn trả đủ. Phần trả cao hơn (miễn toàn bộ hay chỉ phần chênh là theo thư viện, xem mục 12) chỉ được miễn thuế với số giờ nằm trong giới hạn của Bộ luật Lao động 2019:

| Giới hạn | Mức | Phần vượt |
|---|---|---|
| Một ngày làm việc bình thường | làm thêm không quá 50% giờ chuẩn, cộng giờ chuẩn không quá 12 giờ | tính thuế |
| Ngày nghỉ tuần, ngày lễ | không quá 12 giờ một ngày | tính thuế |
| Một tháng | 40 giờ | tính thuế, màn nhắc NS_LUONG_OT_CAP |
| Một năm | 200 giờ (ngành được phép: 300 giờ, chọn khi lập bảng) | tính thuế, màn nhắc NS_LUONG_OT_YEAR_CAP |

Giới hạn ngày chỉ kiểm được khi kỳ có bảng công đã chốt (máy đếm từng ngày). Kỳ nhập công tay chỉ kiểm tháng và năm. Giờ đã làm trong năm lấy từ các bảng lương trước của năm đó chưa huỷ.

### Truy lĩnh / truy thu cho tháng đã khoá (NSU04) <!-- [2026-12-17 11:14 AM khanhtd] PHASE-044 — G17 / NT-NS-003: truy lĩnh / truy thu kỳ sau (đóng góp) -->

Bảng lương tháng đã ghi sổ hoặc đã chi không sửa được. Phát hiện sai sau đó (thiếu công, quên phụ cấp, tăng lương hồi tố, trả thừa) thì điều chỉnh ở bảng lương **kỳ đang làm**:

1. Mở bảng lương nháp của kỳ này, ở khối **Truy lĩnh / truy thu cho bảng lương đã khoá** chọn nhân viên, bấm **Thêm dòng**.
2. Nhập **kỳ gốc** (tháng của bảng sai), **số tiền** (dương = truy lĩnh, âm = truy thu), **lý do**. Kỳ gốc phải trước kỳ này và người đó phải có dòng trong bảng lương tháng đã ghi sổ / đã chi của kỳ gốc; bảng gốc còn nháp, chờ duyệt, đã duyệt thì sửa ngay bảng gốc.
3. Khoản truy lĩnh là phần **lương đóng BH** tăng (tăng lương hồi tố, phụ cấp tính BH) thì đánh dấu ô **Lương đóng BH**: máy truy đóng BHXH, BHYT, BHTN, KPCĐ trên phần tăng, theo tỷ lệ và trần của **bảng gốc** (lương đóng kỳ gốc đã chạm trần thì không truy đóng; kỳ gốc không đóng BH thì báo). Số truy đóng cộng vào BH của bảng kỳ này, nộp cùng kỳ này, và D02-LT của kỳ này (NSU17) có dòng **điều chỉnh** từ tháng gốc, mức cũ → mức mới.
4. Bấm **Tính lại**. Khoản hiện trên bảng và phiếu lương là "Truy lĩnh kỳ MM/YYYY: lý do" / "Truy thu kỳ …".

- Thuế TNCN tính vào thu nhập của **kỳ chi trả** (kỳ này): truy lĩnh cộng vào, truy thu trừ ra.
- Truy thu làm thực lĩnh âm thì không lưu được: nhập số trừ kỳ này nhỏ hơn, phần còn lại nhập ở kỳ sau. Tổng truy thu vượt trần thu hồi của chính sách (30%) thu nhập kỳ thì chỉ cảnh báo.
- Truy thu không đánh dấu "Lương đóng BH" được (giảm lương đóng BH hồi tố chưa hỗ trợ — điều chỉnh với cơ quan BHXH riêng). Lãi chậm đóng khi truy đóng phần mềm chưa tính.
- Bảng gốc giữ nguyên số.

### Bước 3: Gửi duyệt và duyệt (NSU04)

1. Kế toán bấm **Gửi duyệt**. Bảng bị khoá, không tính lại được. Kỳ có bảng công thì công phải đã chốt và bảng lương phải tính lại sau lần chốt cuối. Quỹ năng suất của cửa hàng trong kỳ phải đã duyệt (hoặc huỷ) và bảng lương tính lại sau lần duyệt / bỏ duyệt quỹ.
2. Kế toán trưởng hoặc chủ đơn vị mở bảng:
   - **Duyệt**: nếu cài 2 cấp, nút đầu là **Duyệt cấp 1**; người thứ hai bấm **Duyệt** để xong.
   - **Trả lại** (nhập lý do): bảng về nháp để kế toán sửa. Lý do hiện ở đầu bảng.
3. **Phân tách nhiệm vụ**: người tính lại lần cuối và người gửi duyệt không được duyệt; hai cấp phải là hai người khác nhau. Vi phạm thì máy báo "phân tách nhiệm vụ".

### Bước 4: Ghi sổ (NSU04, người duyệt)

Bấm **Ghi sổ** trên bảng đã duyệt. Phần mềm lập **một chứng từ bảng lương** (số `BL-<kỳ>-<chi nhánh>`, ngày cuối kỳ):

| Nợ | Có | Số tiền |
|---|---|---|
| Chi phí lương theo nhóm (622 / 627 / 641 / 642) | 33411 từng nhân viên | tổng thu nhập |
| Chi phí theo nhóm | 3383 / 3384 / 3386 / 3382 (cơ quan nhận) | phần doanh nghiệp đóng |
| 33411 từng nhân viên | 3383 / 3384 / 3386 | BH người lao động |
| 33411 | 3335 (cơ quan thuế) | thuế TNCN khấu trừ |
| 33411 | tài khoản Có của lý do (3382, 1388…) | đoàn phí, thu hồi, trừ khác |

Sau bút toán này, số dư 334 của mỗi người bằng thực lĩnh trừ tạm ứng đã chi.

Kỳ có **trợ cấp ốm đau / thai sản BHXH trả thay** (NSU17, thẻ *Trả thay lương*) <!-- [2026-12-17 03:13 PM khanhtd] PHASE-044 — G12 / NT-NS-006: trợ cấp BHXH trả thay lương (đóng góp) -->: cùng lúc ghi sổ, mỗi dòng trợ cấp thêm một phiếu `TT-…` Nợ 3383 (cơ quan BHXH) / Có 33411 người hưởng, theo lý do *Trợ cấp BHXH trả thay lương* ở NSU09; số dư 334 của người đó cộng thêm khoản này. Chưa khai lý do, hoặc người hưởng không có trong bảng, thì không ghi sổ được. **Bỏ ghi sổ** bảng huỷ luôn các phiếu trợ cấp đó.
**Nhân viên luân chuyển** <!-- [2026-12-18 04:02 PM khanhtd] PHASE-044 — G19 / NT-NS-013: nhân viên luân chuyển (đóng góp) -->: bảng công đã chốt có ngày HT ghi cửa hàng được hỗ trợ thì cùng lúc ghi sổ, với mỗi cửa hàng nhận có thêm một cặp phiếu `CCP-…`:

| Ở đâu | Nợ | Có | Số tiền |
|---|---|---|---|
| Chi nhánh của bảng lương | 13681 (đối tượng `CN-<cửa hàng nhận>`) | chi phí lương (641…) | phần chi phí chuyển đi |
| Cửa hàng được hỗ trợ | chi phí lương (641…) | 33681 (đối tượng `CN-<chi nhánh nhà>`) | cùng số |

- Phần chuyển của một người = (tổng thu nhập + BH, KPCĐ doanh nghiệp đóng) × giờ làm ở cửa hàng đó / tổng giờ làm trong kỳ, làm tròn đồng. Giờ một ngày = giờ của ca xếp ngày đó (không xếp ca: giờ làm mỗi ngày của thư viện tham số); nửa ngày tính một nửa; giờ làm thêm của ngày HT tính cho cửa hàng được hỗ trợ. Phép, lễ, ốm không có giờ làm nên không đổi tỉ lệ.
- Chỉ chia nhân viên nhóm chi phí **bán hàng**. Nhóm khác có ngày HT thì không chia; chi tiết bảng lương có dòng ⚠ nêu mã nhân viên đó. <!-- [2026-12-21 08:43 AM khanhtd] PHASE-044 — G19: báo trường hợp không chia (đóng góp) -->
- Hỗ trợ một cửa hàng dưới 4 giờ trong tháng thì không chia (số giờ sửa ở NSU09, 0 = luôn chia); chi tiết bảng lương có dòng ⚠. <!-- [2026-12-21 08:28 PM khanhtd] PHASE-044 — kế toán trả lời bản câu hỏi ngày 21/12 (đóng góp) -->
- Phần lương và phần BH, KPCĐ doanh nghiệp đóng đi hai dòng riêng, mỗi phần một lý do.
- Trước lần đầu: khai bốn lý do loại journal ở ACC18 — lương: Nợ 13681 / Có 64111 (chuyển đi), Nợ 64111 / Có 33681 (nhận về); BH: Nợ 13681 / Có 64112, Nợ 64112 / Có 33681 — chọn ở NSU09 nhóm *Chia chi phí nhân viên luân chuyển*; danh mục đối tượng phải có đối tượng nội bộ `CN-<mã chi nhánh>` của cả hai chi nhánh. Thiếu thì máy chặn ghi sổ và nói thiếu gì.
- Chi tiết bảng lương có bảng *Chi phí chuyển sang cửa hàng được hỗ trợ*. **Bỏ ghi sổ** bảng huỷ luôn các cặp phiếu này; ghi sổ lại thì gửi phiên bản mới.

Thiếu lý do khoản trừ ở NSU09 thì máy chặn trước, không ghi gì. Thiếu cơ quan nhận, hoặc kỳ đã khoá sổ, thì sổ từ chối.

**Bỏ ghi sổ** (kế toán trưởng / chủ đơn vị, nhập lý do): đảo bút toán và đưa bảng về nháp. Sau đó tính lại, duyệt lại rồi ghi sổ lại. Chỉ làm được khi bảng **chưa có phiếu chi / nộp** nào. Đã chi thì huỷ phiếu trước, hoặc điều chỉnh ở kỳ sau.

### In bảng lương và phiếu lương (NSU04) <!-- [2026-12-16 04:07 PM khanhtd] PHASE-044 — G06 (S044-19): in 02-LĐTL có ký nhận, phiếu lương (đóng góp) -->

Mở bảng lương, bấm:

- **In 02-LĐTL**: Bảng thanh toán tiền lương theo mẫu 02-LĐTL — ngày công, tổng thu nhập, tạm ứng kỳ I, các khoản khấu trừ (BHXH, BHYT, BHTN, đoàn phí, thuế TNCN, khác), kỳ II được lĩnh và cột **Ký nhận** cho người nhận tiền mặt ký. Cuối bảng có chỗ ký của người lập biểu, kế toán trưởng, giám đốc.
- **In phiếu lương**: mỗi nhân viên một trang (các khoản thu nhập, khấu trừ, thực lĩnh, đã tạm ứng, còn được nhận). Người có trợ cấp BHXH trả kèm kỳ này có thêm dòng trợ cấp và **Tổng được nhận, gồm trợ cấp BHXH**. <!-- [2026-12-21 11:15 AM khanhtd] G12: trợ cấp trên phiếu lương (đóng góp) --> Trong hộp in chọn **Lưu dưới dạng PDF** rồi nhân sự gửi riêng từng người, sau khi ngân hàng xác nhận đã chuyển.

In theo số **đã lưu**: đang sửa thì bấm Tính lại trước. Bảng chưa duyệt in kèm dòng **BẢN TÍNH THỬ**, không dùng để ký nhận tiền. Dòng thuộc nhóm lương bảo mật mà người in không có quyền xem thì không in, bảng ghi số dòng đã ẩn.

### Bước 5: Chi lương qua lệnh chi (NSU05 → NSU16) <!-- [2026-12-16 02:39 PM khanhtd] PHASE-044 — G02 (S044-15): lệnh chi lương duyệt hai cấp (NSU16); màn danh sách theo khuôn MH11 (đóng góp) -->

Lương không chi thẳng nữa: kế toán lập **lệnh chi**, hai người duyệt, ngân hàng chuyển xong mới ghi sổ.

1. **Lập (NSU05):** chọn bảng đã ghi sổ, bấm **Lập lệnh chi**. Bảng kê hiện từng người: số tài khoản, thực lĩnh, đã tạm ứng, đã chi, **còn phải chi**, số chi lần này (sửa được, không vượt còn phải chi), cách chi.
   - Chuyển khoản là mặc định, cần số tài khoản đã duyệt. Người chưa có số, hoặc đổi số chưa đủ 1 ngày làm việc trước ngày chi (NSU09), bị chặn: bấm **Chuyển sang chi tiền mặt** hoặc bỏ chọn người đó.
   - Dòng tiền mặt bắt buộc ghi **lý do tiền mặt** và chọn **lý do chi tiền mặt** (Nợ 334 / Có 111).
   - Bấm **Lưu nháp** hoặc **Gửi duyệt lệnh chi**. Mỗi bảng lương chỉ một lệnh đang mở; lệnh đang mở hiện cạnh nút Lập lệnh chi.
2. **Duyệt (NSU16 Duyệt lệnh chi lương):** lọc *Chờ duyệt*, tích lệnh để xem bảng kê và tiến trình **Lập → Duyệt cấp 1 → Duyệt cấp 2 → Chuyển ngân hàng**.
   - Kế toán trưởng bấm **Duyệt cấp 1**, rồi chủ đơn vị bấm **Duyệt cấp 2**. Người lập không duyệt; một người không duyệt cả hai cấp.
   - Sai thì bấm **Trả lại người lập** (nhập lý do): lệnh về nháp, các cấp đã duyệt bị xoá. Người lập sửa (**Sửa**) rồi gửi lại, hoặc **Huỷ lệnh** nháp.
3. **Chuyển tiền:** làm tay ở ngân hàng theo bảng kê (nút Xuất của bảng). Xuất file theo mẫu từng ngân hàng làm sau.
4. **Ghi đã chuyển (NSU16):** ngân hàng chuyển xong, bấm **Ghi đã chuyển**. Phần mềm kiểm lại số còn phải chi và số tài khoản (đổi số sau khi lập lệnh → chặn, trả lại để lập lại), rồi ghi mỗi người một phiếu chi lương (Nợ 334 / Có tiền theo lý do). Chi đủ mọi người thì bảng chuyển sang **Đã chi lương**.
5. **Ngân hàng trả về (NSU16, kế toán trưởng / chủ đơn vị):** <!-- [2026-12-17 02:10 PM khanhtd] PHASE-044 — G13 / NT-NS-004: ngân hàng trả về, huỷ cả lệnh, lương treo (đóng góp) --> ngân hàng báo không chuyển được (sai số tài khoản, tài khoản đã đóng…) thì mở lệnh đã chuyển, bấm **Ngân hàng trả về**, nhập ngày ngân hàng trả về (không trước ngày chi của lệnh) và lý do.
   - **Chỉ một số người bị trả về** <!-- [2026-12-21 08:28 PM khanhtd] PHASE-044 — kế toán trả lời bản câu hỏi ngày 21/12 (đóng góp) -->: tích đúng những người đó. Lệnh tách làm hai: lệnh gốc giữ người đã nhận tiền, lệnh mới (trạng thái "Ngân hàng trả về") gồm người bị trả về. Chỉ phiếu chi của họ bị đảo.
   - **Mọi người bị trả về**: cả lệnh được huỷ, mọi phiếu chi lương của lệnh bị đảo bút toán, số còn phải chi của từng người trở lại, bảng lương về **Đã ghi sổ**. Lệnh vẫn còn, trạng thái "Ngân hàng trả về", để tra lại.
   - Phiếu chi sinh từ lệnh đã chuyển **không huỷ lẻ** ở NSU05; muốn huỷ thì làm ở bước này.
   - Những người của lệnh bị trả về hiện ở khối **Lương treo** cuối màn NSU16 (số bị trả về, còn phải chi, số ngày treo) và ở **Việc cần làm** (mức quá hạn). Kiểm lại số tài khoản (NSU02), rồi mở lệnh bị trả về ở NSU16, bấm **Chi lại**: lệnh mới chỉ gồm người của lệnh đó; lệnh mới chuyển đủ thì tự rời danh sách.

### Tờ khai quyết toán năm 05/QTT-TNCN (kế toán thuế) <!-- [2026-12-18 09:18 PM khanhtd] PHASE-044 — G18 / NT-NS-012: tờ khai quyết toán năm 05/QTT-TNCN (đóng góp) -->

Tờ khai chính theo mẫu TT 89/2026; ánh xạ chỉ tiêu theo phiếu NT-NS-012, kế toán soát 21/12/2026. Phụ lục 05-1, 05-2, 05-3 ở cuối thẻ (mục 6). Tệp XML chưa có (chờ mẫu). Lập cho cả đơn vị.

1. Ghi sổ đủ bảng lương, đợt thưởng, quyết toán nghỉ việc, bảng chi cộng tác viên của năm, và bảng quyết toán năm thay người uỷ quyền (NSU11, thẻ Quyết toán năm).
2. NSU11, thẻ **Tờ khai 05/QTT**, chọn năm ở Bộ lọc (mặc định năm trước).
   - Mục I tính như tờ khai quý cộng cả năm: [15]–[19] số người; [21] người cư trú có giảm trừ bản thân; [22]–[24] thu nhập chịu thuế; [30]–[32] thu nhập chịu thuế của người bị khấu trừ; [33]–[35] thuế đã khấu trừ.
   - Mục II từ bảng quyết toán năm đã ghi sổ: [37] số người uỷ quyền, [38] đã khấu trừ, [40] thuế phải nộp; [44] / [45] = còn phải nộp / nộp thừa.
   - [20], [25]–[29], [36], [39], [42], [43] chưa có dữ liệu nguồn nên bằng 0. [41] (miễn số còn phải nộp ≤ 50.000 đ) **chưa tự miễn**: màn chỉ báo số người và số tiền để kế toán xem xét.
3. **Kiểm tra trước khi nộp**: [16] ≤ [15], [30] ≤ [22] — sai thì không ghi nhận được. Bảng **Đối chiếu [42] bốn quý**: quý chưa ghi nhận nộp 05/KK hoặc [42] đã khai khác số nay thì cảnh báo (khai bổ sung quý trước). Có người uỷ quyền mà chưa có bảng quyết toán đã ghi sổ cũng cảnh báo.
4. Hạn nộp ngày cuối tháng 3 năm sau. Khai trên cổng thuế rồi bấm **Ghi nhận đã nộp** (ngày nộp phải sau khi hết năm). Từ đó bảng của năm **không bỏ ghi sổ được** (NS_TK_DA_NOP).
5. Cần sửa: **Thêm ▾ → Mở khai bổ sung** (lý do) — bảng của năm bỏ ghi sổ được; sửa xong ghi nhận **bổ sung lần n**, năm tự khoá lại. Không cần sửa: **Đóng khai bổ sung — không khai** (chỉ khi số không đổi, NS_TK_OPEN_CHANGED). Ghi nhận nhầm: chọn lần nộp mới nhất, **Huỷ ghi nhận**.
6. **Phụ lục kèm tờ khai** <!-- [2026-12-21 10:39 AM khanhtd] G18 / NT-NS-012: phụ lục 05-1, 05-2, 05-3 (đóng góp) --> (cột đánh số theo mẫu). Bấm **Xuất** ở từng bảng để lấy Excel:
   - **05-1/BK-QTT**: người có lần chi tính thuế lũy tiến. Người uỷ quyền có x ở [10] và số [22]–[24] theo bảng quyết toán năm. Dòng vàng = còn phải nộp từ 50.000 đ trở xuống, kế toán tự xem xét ở [25]. Thẻ **05-1, thu nhập được miễn** liệt kê tiền làm thêm / làm đêm được miễn.
   - **05-2/BK-QTT**: lần chi vãng lai 10% và không cư trú 20%.
   - Người vừa có thuế luỹ tiến vừa bị khấu trừ 10%: uỷ quyền quyết toán thì chỉ ở 05-1; không uỷ quyền thì ở cả 05-1 và 05-2. <!-- [2026-12-21 08:28 PM khanhtd] PHASE-044 — kế toán trả lời bản câu hỏi ngày 21/12 (đóng góp) -->
   - Tiền làm thêm, làm đêm được miễn không ghi vào [57]; tổng xem ở thẻ riêng.
   - **05-3/BK-QTT**: người phụ thuộc có tháng giảm trừ trong thời gian nhân viên làm ở công ty. Ngày sinh, MST, số giấy tờ lấy ở hồ sơ NSU02.
   - Khi **Ghi nhận đã nộp**, phần mềm lưu luôn ba phụ lục. Muốn xem lại đúng bản đã nộp: tích lần khai ở bảng dưới cùng, bấm **Phụ lục đã nộp**; bấm **Xem số hiện nay** để quay về. <!-- [2026-12-21 11:15 AM khanhtd] G18: phụ lục lưu lúc nộp (đóng góp) -->
   - Dưới bảng có bốn phép đối chiếu với tờ khai chính (✗ = lệch, xem lại trước khi khai) và cảnh báo người thiếu giấy tờ. Người nhóm lương bảo mật không hiện số nếu bạn không có quyền xem lương bảo mật.

### Bước 6: Nộp BH theo đơn vị BHXH (NSU17) <!-- [2026-12-16 03:45 PM khanhtd] PHASE-044 — G04 / G05 (S044-17, S044-18): nộp BH theo mã đơn vị BHXH × tháng, D02-LT (đóng góp) -->

Mỗi tỉnh một mã đơn vị BHXH; các chi nhánh cùng tỉnh nộp chung một lần chuyển khoản.

1. **Khai đơn vị (NSU09, khối Đơn vị BHXH — kế toán trưởng / chủ đơn vị):** bấm **+ Thêm đơn vị**, nhập mã đơn vị do BHXH cấp, tên, tỉnh, cơ quan nhận (mã đối tượng có sẵn ở danh mục đối tượng), tích các chi nhánh nộp chung. Ô *Cơ quan thuế quản lý của tỉnh* (không bắt buộc) dùng cho phụ lục phân bổ thuế 05-1/PBT <!-- [2026-12-18 08:55 PM khanhtd] PHASE-044 — G09 / NT-NS-015: phân bổ thuế chi nhánh khác tỉnh (đóng góp) -->. Một chi nhánh chỉ thuộc một đơn vị. Mã không đổi sau khi lập; đơn vị không dùng nữa thì bỏ tích *Còn dùng*.
2. **Xem phải nộp (NSU17, thẻ Phải nộp):** chọn kỳ ở Bộ lọc. Mỗi đơn vị một dòng: BHXH, BHYT, BHTN còn phải nộp (phần người lao động + doanh nghiệp) của các bảng lương tháng đã ghi sổ thuộc chi nhánh trong đơn vị. **Hạn nộp** = ngày cuối tháng của kỳ: vàng khi còn ≤ 5 ngày, đỏ khi quá hạn mà chưa nộp đủ. Cột *Chưa ghi sổ lương* nêu chi nhánh chưa ghi sổ bảng lương kỳ đó.
3. **Đối chiếu C12-TS (trước khi nộp):** <!-- [2026-12-17 02:46 PM khanhtd] PHASE-044 — G11 / NT-NS-005: đối chiếu C12-TS, chặn nộp khi lệch (đóng góp) --> cơ quan BHXH gửi thông báo kết quả đóng (mẫu C12-TS) theo mã đơn vị hằng tháng. Tích đơn vị, bấm **Đối chiếu C12**, nhập số **phải đóng phát sinh trong kỳ** của BHXH (gồm TNLĐ-BNN), BHYT, BHTN trên C12 (phần doanh nghiệp + người lao động), bấm **Lưu số C12**.
   - Màn so từng quỹ với số trích trên bảng lương (đúng số tổng phải nộp của đơn vị × kỳ): cột **Chênh** = C12 − bảng lương. Cột **C12-TS** ở thẻ Phải nộp: Chưa nhập C12 / Khớp C12 / Lệch — đã chấp nhận / **Lệch C12 — chặn nộp**.
   - **Còn lệch thì không nộp được.** Thường do người tăng / giảm chưa báo D02-LT, sai mức đóng, hoặc truy đóng: sửa ở hồ sơ / hợp đồng / bảng lương kỳ sau, rồi nhập lại số C12. Lệch có lý do (vd C12 đã tính người tăng tháng sau) thì **kế toán trưởng / chủ đơn vị** ghi **Lý do chấp nhận lệch** → nộp được theo số trên bảng lương. Sửa số C12 sau khi chấp nhận thì phải chấp nhận lại.
   - Chưa nhập C12 của kỳ thì vẫn nộp được (cột ghi "Chưa nhập C12").
   - Ô **Số dư sổ — tài khoản** (vd `33831,3384,3386`) → **Xem số dư**: số dư Có tới cuối kỳ của các chi nhánh trong đơn vị, đặt cạnh số *Còn phải nộp cuối kỳ* trên C12 để tham khảo; không chặn.
   - **Nhập Excel C12-TS** <!-- [2026-12-22 09:25 AM khanhtd] PHASE-044 — G11 / G12 / G22: nhập Excel C12-TS, C70a-HD; bảng kê 20-ĐKT-TH (đóng góp) --> (thẻ Phải nộp, nút Nhập Excel, cần quyền lập chi lương): tải tệp mẫu, máy điền sẵn các đơn vị đang dùng của kỳ đang xem. Mỗi dòng một đơn vị BHXH × kỳ: mã đơn vị (khai ở NSU09), kỳ `mm/yyyy`, số BHXH, BHYT, BHTN, số còn phải nộp cuối kỳ (không bắt buộc), ghi chú. Chép số từ bản C12-TS vào tệp. Kỳ đã có số thì ghi đè như sửa ở Đối chiếu C12 (lý do chấp nhận lệch cũ bị bỏ). Bấm **Kiểm tra** để xem dòng sai trước khi ghi.
4. **Nộp:** tích một đơn vị, bấm **Nộp BH**, chọn ngày nộp. Một phiếu gộp cả ba quỹ cho cả đơn vị; số nộp đúng bằng số còn phải nộp. Sổ ghi mỗi chi nhánh một chứng từ (Nợ 3383 / 3384 / 3386 theo lý do nộp ở NSU09, đối tượng = cơ quan của đơn vị, Có tiền).
5. **Huỷ (thẻ Phiếu nộp, kế toán trưởng):** tích phiếu, bấm **Huỷ phiếu**, nhập lý do: mọi chứng từ của phiếu được đảo, số phải nộp trở lại như trước. Không huỷ lẻ một dòng ở NSU05.
6. **D02-LT (thẻ D02-LT):** chọn đơn vị và kỳ ở Bộ lọc. Danh sách **tăng** (hợp đồng có đóng BH bắt đầu trong tháng mà tháng trước chưa đóng), **giảm** (nghỉ việc; hết hợp đồng không nối tiếp; nghỉ không lương / ốm / thai sản từ 14 ngày trong tháng), **điều chỉnh** (mức đóng = lương hợp đồng + phụ cấp tính BH đổi). Bấm **Xuất** để lấy Excel (cột chung).
   - Thẻ **Mẫu D02-LT** <!-- [2026-12-21 10:39 AM khanhtd] G04: mẫu D02-LT QĐ 366 (đóng góp) -->: cùng các dòng đó theo đúng cột (A)–(19) của mẫu QĐ 366/QĐ-BHXH ngày 29/4/2026. Trước khi xuất, khai **Ngày sinh** và **Chức danh** ở hồ sơ NSU02 (nhập Excel hồ sơ cũng có hai cột này). Cột (5)–(8) để trống vì công ty không tính lương theo hệ số nhà nước. Điền tay (16) nơi khám chữa bệnh, (17) hình thức nhận kết quả. <!-- [2026-12-21 08:28 PM khanhtd] PHASE-044 — kế toán trả lời bản câu hỏi ngày 21/12 (đóng góp) -->

7. **Trợ cấp BHXH trả thay lương (thẻ Trả thay lương)** <!-- [2026-12-17 03:13 PM khanhtd] PHASE-044 — G12 / NT-NS-006: trợ cấp BHXH trả thay lương (đóng góp) -->: cơ quan BHXH duyệt trợ cấp ốm đau, thai sản, dưỡng sức cho người lao động và chuyển tiền về doanh nghiệp; doanh nghiệp trả lại cùng lương. Bấm **Thêm trợ cấp**, chọn người, loại, số và ngày quyết định, số tiền, **kỳ trả** (tháng của bảng lương sẽ trả kèm). Cuối thẻ có khối **Đối chiếu tiền BHXH chuyển về**: chọn khoảng tháng, nhập tài khoản ghi Có trên phiếu thu (thường `3383`), bấm **Đối chiếu**. Bảng so từng tháng tiền BHXH chuyển về với trợ cấp đã ghi sổ trả, cộng dồn chênh lệch (âm là doanh nghiệp đang ứng trước), kèm danh sách phiếu thu đã tính. Phiếu thu không phải của cơ quan BHXH thì nhìn cột **Đối tượng** để loại. <!-- [2026-12-21 01:51 PM khanhtd] G12: đối chiếu tiền BHXH chuyển về (đóng góp) -->
   - Ghi sổ bảng lương tháng của kỳ trả thì máy gửi kèm phiếu Nợ 3383 / Có 334 cho từng dòng (bước 4), số còn phải chi của người đó cộng thêm — lệnh chi (bước 5) trả luôn. Khoản này không vào chi phí, không tính thuế TNCN, không tính BH.
   - Bảng của kỳ trả đã ghi sổ thì không thêm / sửa / huỷ được dòng của kỳ đó: bỏ ghi sổ bảng lương trước, hoặc chọn kỳ trả sau.
   - Tiền BHXH chuyển về tài khoản doanh nghiệp: lập **phiếu thu ở Quỹ** như thường (Nợ 1121 / Có 3383, đối tượng cơ quan BHXH). Module không ghi khoản thu này.
   - **Nhập Excel danh sách C70a-HD** <!-- [2026-12-22 09:25 AM khanhtd] PHASE-044 — G11 / G12 / G22: nhập Excel C12-TS, C70a-HD; bảng kê 20-ĐKT-TH (đóng góp) --> (thẻ Trả thay lương, nút Nhập Excel): mỗi dòng một người theo một quyết định: mã nhân viên, loại (*Ốm đau*, *Thai sản*, *Dưỡng sức phục hồi sức khoẻ*), số và ngày quyết định, số ngày (không bắt buộc), số tiền, kỳ trả `mm/yyyy`. Chỉ thêm dòng mới: cùng người, cùng loại, cùng số quyết định đã có thì báo trùng, sửa ở màn.

Chi nhánh chưa thuộc đơn vị BHXH nào thì vẫn nộp BH lẻ theo bảng ở NSU05 (bước 7); NSU17 nêu các chi nhánh đó dưới bảng.

### Bước 7: Nộp KPCĐ, thuế, BH của chi nhánh chưa thuộc đơn vị (NSU05)

1. Bảng bên phải hiện từng khoản: phải nộp, đã nộp, còn.
   - BHXH, BHYT, BHTN = phần người lao động + phần doanh nghiệp.
   - KPCĐ = phần doanh nghiệp đóng.
   - Đoàn phí = đoàn phí đã trừ lương của người lao động, **phiếu riêng** với KPCĐ. <!-- [2026-12-18 10:07 AM khanhtd] PHASE-044 — G24 / NT-NS-010: tách phiếu nộp đoàn phí (đóng góp) -->
     Phải khai lý do "Nộp đoàn phí" ở NSU09, chưa khai thì không nộp được. Nơi nhận đoàn phí khai riêng ở NSU09; để trống thì nộp cho nơi nhận KPCĐ. <!-- [2026-12-21 08:28 PM khanhtd] PHASE-044 — kế toán trả lời bản câu hỏi ngày 21/12 (đóng góp) -->
     Bảng đã có phiếu "Nộp KPCĐ" lập trước khi tách (gộp cả đoàn phí): tiền phiếu cũ trừ vào KPCĐ trước, phần vượt tính là đoàn phí đã nộp.
   - Thuế TNCN = thuế đã khấu trừ.
2. Bấm nút khoản cần nộp. Số nộp mặc định là số còn phải nộp; nộp từng phần được, nộp vượt thì bị chặn.
3. Phiếu ghi Nợ 338x / 3335 của cơ quan nhận, Có tiền.
4. Chi nhánh đã thuộc đơn vị BHXH: nút BHXH / BHYT / BHTN ở đây bị chặn (`NS_BH_USE_UNIT`) — nộp ở NSU17.

### Bước 8: Đối chiếu 334 (NSU05)

Nhập tài khoản phải trả người lao động (33411), bấm **Đối chiếu 334**. Máy so số còn phải chi của từng người với số dư sổ theo nhân viên; dòng lệch được tô màu.
Lệch thường do tạm ứng nhập tay (chi ngoài phần mềm) hoặc bút toán 334 lập tay không gắn nhân viên.

### Việc cần làm và thông báo nhắc hạn <!-- [2026-12-17 01:05 PM khanhtd] PHASE-044 — G14 / NT-NS-002: nhắc hạn, đợt trả lương, danh mục vùng lương (đóng góp) -->

Khối **Việc cần làm** ở đầu các màn Chi lương (NSU05), Tạm ứng (NSU15), Duyệt lệnh chi (NSU16), Nộp BH theo đơn vị (NSU17), Thuế TNCN (NSU11) liệt kê việc chưa xong trong phạm vi chi nhánh của người xem; không có việc thì không hiện. Bấm tên việc để mở màn xử lý.

| Việc | Hạn | Chưa xong khi |
|---|---|---|
| Nộp BH đơn vị × kỳ | ngày cuối tháng của kỳ | còn số phải nộp |
| Tờ khai 05/KK-TNCN (chỉ người có quyền xem thuế, mọi chi nhánh) | ngày cuối tháng đầu quý sau | quý có bảng đã ghi sổ mà chưa ghi nhận nộp |
| Đợt tạm ứng | ngày trả của đợt | còn người có hợp đồng trong kỳ chưa có phiếu tạm ứng của kỳ |
| Đợt chi lương | ngày trả của đợt | còn chi nhánh có nhân viên mà bảng lương tháng chưa "đã chi" (chưa lập, chưa duyệt, đã ghi sổ còn phải chi) |

Mức nhắc: **Sắp đến hạn** khi còn ≤ số ngày nhắc; **Quá hạn** khi đã qua hạn; riêng đợt trả lương chậm từ 15 ngày là **Phải trả lãi** (trả lương chậm từ 15 ngày phải đền bù tiền lãi cho người lao động — BLLĐ 2019 Điều 97 khoản 4). Xét các kỳ từ 2 tháng trước tới tháng hiện tại.

Mỗi sáng (01:00 giờ Việt Nam) hệ thống gửi **chuông** cho người có quyền xem chi lương (BH, lương) hoặc xem thuế TNCN (tờ khai). Mỗi việc chỉ báo một lần cho mỗi mức (sắp hạn → quá hạn → phải trả lãi); nội dung không có số tiền, không tên nhân viên.

### Bảng trích bảo hiểm (NSU18) <!-- [2026-12-17 09:30 AM khanhtd] PHASE-044 — G15: bảng trích bảo hiểm, danh sách người phụ thuộc (đóng góp) -->

Mở **Báo cáo nhân sự – lương**, thẻ **Bảng trích bảo hiểm**, chọn kỳ và chi nhánh. Mỗi dòng là một người của bảng lương tháng **đã ghi sổ / đã chi**: lương đóng BH (đã giới hạn trần), phần người lao động (BHXH, BHYT, BHTN), phần doanh nghiệp (BHXH, BHYT, BHTN, KPCĐ), đoàn phí. Số lấy đúng như lúc ghi sổ, không tính lại. Cột **Đóng** = Không khi tháng đó người này không đóng BH (nghỉ không lương từ số ngày cài đặt trở lên).

Bảng lương nháp, đang duyệt, đã huỷ, đợt thưởng và quyết toán nghỉ việc không có trong báo cáo. Người thuộc nhóm lương bảo mật: không có quyền xem lương bảo mật thì chỉ thấy tên, không thấy số; dòng tổng vẫn gồm những người đó. Bấm **Xuất** để lấy Excel.

### Huỷ phiếu (NSU05, kế toán trưởng)

Chọn phiếu, bấm **Huỷ phiếu**, nhập lý do. Bút toán bị đảo; phiếu vẫn còn với trạng thái "Đã huỷ". Huỷ phiếu chi lương thì số còn phải chi trở lại, bảng về **Đã ghi sổ**. Phiếu chi lương sinh từ lệnh chi đã chuyển không huỷ ở đây: ghi **Ngân hàng trả về** ở NSU16 (huỷ cả lệnh).

## 7. Thưởng, lương tháng 13, trích trước (NSU10)

Đợt thưởng là một bảng riêng, không lẫn vào bảng lương tháng. Mỗi đợt có loại (lương tháng 13, thưởng Tết, thưởng khác), kỳ chi, chi nhánh, tên đợt và **căn cứ** (quy chế thưởng, HĐLĐ, thoả ước, quyết định khen thưởng số …). Thiếu căn cứ thì không lập được.

### Thuế TNCN của thưởng

Kế toán trưởng chốt (2026-12-11): thưởng **cộng vào thu nhập chịu thuế của tháng chi**, kể cả thưởng chi sau khi đã trả lương tháng đó.

- Máy tính thuế trên **tổng thu nhập cả tháng** = lương tháng + mọi đợt thưởng cùng kỳ đã gửi duyệt / duyệt / ghi sổ, rồi trừ số thuế các bảng đó đã khấu trừ. Giảm trừ bản thân, người phụ thuộc chỉ trừ một lần.
- Chi tiết đợt hiện phần **Thuế tháng** của từng người: thu nhập các bảng khác, thuế đã khấu trừ trước, thuế đợt này.
- Thưởng **không tính thuế** chỉ khi thuộc một trong năm loại: danh hiệu Nhà nước; thi đua khen thưởng; giải thưởng quốc gia / quốc tế; cải tiến, sáng chế được công nhận; phát hiện, khai báo vi phạm pháp luật. Chọn đúng loại ở ô **Không tính thuế TNCN**; để trống là chịu thuế.
- Bảng lương hoặc đợt thưởng khác cùng kỳ đổi sau lần tính thì gửi duyệt bị chặn (NS_BL_TAX_STALE): bấm **Tính lại**.
- Bảng đã được bảng sau cùng kỳ dùng làm căn cứ tính thuế thì không trả lại / bỏ ghi sổ được (NS_BL_TAX_DEPENDENT): xử lý bảng sau trước.

Người không cư trú: 20% trên tổng thu nhập chịu thuế của tháng. Người HĐLĐ dưới 3 tháng: 10% riêng từng đợt (mục 8).

### Trích trước lương 13, thưởng Tết (hằng tháng, nếu đơn vị trích)

1. Thiết lập: lý do **Trích trước** (Nợ chi phí lương / Có 335) và **Hoàn nhập** (Nợ 335 / Có chi phí lương) ở ACC18, khai ở NSU09 nhóm *Thưởng, lương tháng 13*. Tài khoản 335 theo dõi đối tượng: khai **đối tượng trích trước** ở NSU09 (một mã ở danh mục đối tượng, ví dụ "CBNV").
2. NSU10, bấm **+ Trích trước**, chọn loại, kỳ, chi nhánh. Lương 13: bấm **Gợi ý** — máy lấy tổng lương cơ bản cuối tháng của nhân viên chi nhánh ÷ 12. Sửa số được.
3. Bấm **Ghi sổ phiếu trích**. Mỗi kỳ × chi nhánh × loại một phiếu; phiếu thứ hai bị chặn (NS_TH_ACCRUAL_EXISTS).
4. Huỷ phiếu trích (kế toán trưởng) đảo bút toán. Năm đã chi thưởng có hoàn nhập thì không huỷ được (NS_TH_ACCRUAL_RELEASED): bỏ ghi sổ đợt thưởng trước.

### Lập và chi một đợt thưởng

1. NSU10, bấm **+ Đợt thưởng**: chọn loại, kỳ chi, chi nhánh, tên đợt, căn cứ. Lương 13 và thưởng Tết phải chọn **năm hưởng** (năm làm việc được thưởng, không sau năm của kỳ chi). Bấm **Lập đợt**.
2. Danh sách nhân viên gồm cả người đã nghỉ trong năm. Lương 13 được điền sẵn số gợi ý (lương cơ bản bình quân); sửa số từng người, để 0 người không được thưởng.
3. Bấm **Tính lại**: máy tính thuế tháng như trên, ra thực lĩnh.
4. **Gửi duyệt** → **Duyệt** (phân tách nhiệm vụ như bảng lương) → **Ghi sổ**.
5. Ghi sổ lập **mỗi nhân viên một phiếu kế toán**: Nợ chi phí / Có 33411 số thưởng; Nợ 33411 / Có 3335 thuế khấu trừ. Lương 13 / thưởng Tết có trích trước năm hưởng thì kèm một phiếu **hoàn nhập** toàn bộ số đã trích còn lại của năm hưởng: Nợ 335 / Có chi phí (trích thừa thì phần thừa làm giảm chi phí; trích thiếu thì phần thiếu nằm trong chi phí thưởng). Chưa khai lý do hoàn nhập mà năm đó có trích trước thì ghi sổ bị chặn (NS_TH_RELEASE_REASON).
6. Chi thưởng ở **NSU05** như chi lương: chọn đợt thưởng (cột Loại), bấm **Lập lệnh chi**, duyệt ở NSU16. Thuế trên thưởng nộp ở bảng nộp của chính đợt thưởng (chọn đợt, bấm nút Thuế TNCN).
7. **Bỏ ghi sổ** đảo mọi phiếu của đợt (kể cả phiếu hoàn nhập), đợt về nháp. Đã có phiếu chi thì huỷ phiếu chi trước.

Thưởng chi từ quỹ khen thưởng (3531) thay vì chi phí: dùng lý do ghi nhận thưởng Nợ 3531 / Có 33411 ở NSU09. Cài đặt là một lý do cho cả đơn vị; đơn vị dùng cả hai nguồn thì đổi cài đặt trước khi ghi sổ đợt.

## 7a. Chi cộng tác viên, thuê ngoài (NSU19) <!-- [2026-12-18 12:29 PM khanhtd] PHASE-044 — G21 / NT-NS-011: bảng chi cộng tác viên (đóng góp) -->

Dùng khi trả tiền công cho người làm theo **hợp đồng dịch vụ / khoán việc, không ký HĐLĐ**. Người có HĐLĐ không trả qua màn này (trả qua bảng lương, đợt thưởng).

### Hồ sơ cộng tác viên (NSU02)

1. Lập hồ sơ như nhân viên (mã ở DM04), chọn **Loại hồ sơ = Cộng tác viên / thuê ngoài**. Ghi đúng ô **Cư trú** (người không cư trú bị khấu trừ 20%).
2. Hồ sơ cộng tác viên không lập HĐLĐ (NS_CTV_CONTRACT), không vào bảng công, bảng lương, bảo hiểm, phép năm, đợt thưởng.
3. Hồ sơ đã có hợp đồng (chưa huỷ) không đổi sang cộng tác viên được (NS_CTV_HAS_CONTRACT): lập hồ sơ cộng tác viên riêng.
4. Người có bản **cam kết thu nhập dưới ngưỡng** của năm: tích **Cam kết** ở NSU11 (danh sách thuế năm có cả hồ sơ cộng tác viên).

### Lập và chi một bảng chi

1. NSU19, bấm **+ Bảng chi**: kỳ chi, chi nhánh, tên bảng, **căn cứ** (số hợp đồng dịch vụ, biên bản nghiệm thu). Chi nhánh phải có hồ sơ cộng tác viên đang dùng (NS_CTV_NO_CONTRACTOR).
2. Nhập **số chi trước thuế** từng người (trống / 0 = không chi lần này), bấm **Tính lại**. Mỗi bảng là **một lần chi**:
   - người cư trú: số chi từ ngưỡng khấu trừ vãng lai của thư viện tham số pháp lý (`TNCN_NGUONG_KHAU_TRU_VANG_LAI`: 2.000.000 đ tới 30/06/2026, **5.000.000 đ từ 01/07/2026**) → khấu trừ 10% trên toàn bộ số chi; dưới ngưỡng → 0;
   - có cam kết năm → 0;
   - không cư trú → 20%, không giảm trừ.
   Không giảm trừ gia cảnh, không bảo hiểm. Ngưỡng xét trên từng lần chi, không cộng dồn tháng.
3. **Gửi duyệt** → **Duyệt** (người tính / người gửi không tự duyệt) → **Ghi sổ**. Quyền dùng quyền bảng lương.
4. Ghi sổ lập **mỗi người một phiếu kế toán**: Nợ chi phí (641 / 642) / Có 33411 số chi; Nợ 33411 / Có 3335 thuế khấu trừ. Khai trước ở NSU09 nhóm **Chi cộng tác viên, thuê ngoài**: lý do chi phí (dùng khi bảng chi để trống ô **Lý do chi phí**; chọn trên bảng để ghi 641, 642 hay 154 theo từng việc) <!-- [2026-12-21 08:28 PM khanhtd] PHASE-044 — kế toán trả lời bản câu hỏi ngày 21/12 (đóng góp) -->, lý do thuế (trống = lý do thuế trên thưởng); thiếu thì ghi sổ bị chặn (NS_CTV_REASON_MISSING).
5. Chi tiền, nộp thuế ở **NSU05** như đợt thưởng (chọn bảng chi, lập lệnh chi; nộp thuế TNCN của bảng).
6. Bảng đã ghi sổ tự vào bảng kê TNCN, tờ khai 05/KK (người cư trú / không cư trú), chứng từ khấu trừ (NSU11) và báo cáo chi phí nhân sự / doanh thu (NSU18).
7. **Bỏ ghi sổ** đảo mọi phiếu của bảng, bảng về nháp; đã có phiếu chi / nộp thì huỷ ở NSU05 trước.

## 8. Thuế TNCN, quyết toán năm (NSU11)

Thuế khấu trừ ngay trên bảng lương và đợt thưởng, theo **kỳ chi trả**. Máy chọn cách khấu trừ từng người:

| Người | Cách khấu trừ | Ghi chú |
|---|---|---|
| Cư trú, HĐLĐ từ 3 tháng (hoặc không thời hạn) | Biểu lũy tiến 5 bậc trên tổng thu nhập của tháng | Giảm trừ bản thân, người phụ thuộc, BH bắt buộc |
| Không cư trú (bỏ chọn **Cá nhân cư trú** ở NSU02) | 20% trên thu nhập chịu thuế, gộp cả tháng | Không giảm trừ gia cảnh, không trừ BH |
| Hợp đồng có thời hạn dưới 3 tháng | 10% trên thu nhập của từng bảng / đợt, khi số chi của lần đó từ ngưỡng trở lên (5.000.000 từ 01/07/2026) | Có cam kết thu nhập dưới ngưỡng của năm thì không khấu trừ |

Tỷ lệ và ngưỡng đọc ở thư viện tham số pháp lý theo ngày cuối kỳ. Máy xét theo hợp đồng dùng cho dòng bảng: hợp đồng thử việc riêng luôn khấu trừ 10%; hợp đồng khác có ngày kết thúc chưa tới 3 tháng kể từ ngày bắt đầu tính là dưới 3 tháng (khấu trừ 10%).

### Cam kết, uỷ quyền (đầu năm và tháng 1 năm sau)

1. NSU11, tab **Cam kết, uỷ quyền**, chọn năm. Danh sách gồm mọi người có hợp đồng trong năm, kể cả người đã nghỉ.
2. Bấm đúp một người:
   - **Cam kết thu nhập dưới ngưỡng**: người HĐLĐ dưới 3 tháng nộp bản cam kết hợp lệ của năm → bảng lương không khấu trừ 10%.
   - **Uỷ quyền quyết toán**: đã nhận giấy uỷ quyền quyết toán năm. Người không cư trú không uỷ quyền được (NS_QT_AUTH_NON_RESIDENT).
3. Bấm **Lưu**. Đổi cam kết thì bấm **Tính lại** ở bảng lương nháp của kỳ đó.

### Bảng kê đã khấu trừ (hằng tháng / quý)

1. Tab **Bảng kê đã khấu trừ**, nhập kỳ: tháng `2026-11` hoặc quý `2026-Q4`, bấm tìm.
2. Mỗi dòng một nhân viên × cách khấu trừ: thu nhập chịu thuế, giảm trừ (mỗi tháng tính một lần dù tháng có cả lương và thưởng), thu nhập tính thuế, thuế đã khấu trừ.
3. Dòng tổng tách theo lũy tiến / không cư trú / vãng lai — số liệu để lập tờ khai khấu trừ tháng / quý trên cổng thuế. Chỉ lấy bảng đã ghi sổ.
4. Đối chiếu: tổng thuế đã khấu trừ phải khớp số phát sinh Có 3335 từ bảng lương / đợt thưởng của kỳ.

### Tờ khai khấu trừ 05/KK-TNCN theo quý (kế toán thuế) <!-- [2026-12-16 04:17 PM khanhtd] PHASE-044 — G08 (S044-21): tờ khai 05/KK-TNCN, ghi nhận lần nộp (đóng góp) -->

Mẫu TT 89/2026, tờ khai đầu tiên là quý 1/2027. Tờ khai lập cho cả đơn vị: người chỉ có quyền một số chi nhánh không xem được thẻ này.

1. Ghi sổ đủ bảng lương, đợt thưởng có kỳ chi trong quý.
2. NSU11, tab **Tờ khai 05/KK**, nhập quý `2027-Q1`. Bảng chỉ tiêu tách cư trú / không cư trú:
   - [15] số người có dòng bảng lương / đợt thưởng trong quý; [16] người cư trú có HĐLĐ (gồm cả HĐ dưới 3 tháng; cộng tác viên, thuê ngoài chỉ tính ở [15] — từ 18/12/2026); [17]–[19] người đã bị khấu trừ thuế.
   - [20]–[22] thu nhập chịu thuế đã trả; [24] thu nhập được miễn = phần làm thêm / làm đêm cao hơn giờ thường ([25]–[28] chưa chia theo loại).
   - [29]–[31] thu nhập chịu thuế của người bị khấu trừ; [32]–[34] thu nhập tính thuế; [35] thuế phát sinh; [42]–[44] thuế đã khấu trừ.
   - [23], [36], [45] chưa có dữ liệu nguồn nên bằng 0. [04]–[10] người nộp thuế khai trên cổng thuế.
   - [14] phân bổ cho chi nhánh khác tỉnh <!-- [2026-12-18 08:55 PM khanhtd] PHASE-044 — G09 / NT-NS-015: phân bổ thuế chi nhánh khác tỉnh (đóng góp) -->: xem mục *Chi nhánh khác tỉnh* ngay dưới.
3. Khối **Kiểm tra trước khi nộp**: [16] ≤ [15], [23] ≤ [20], [42] < [29] và [42] < [32] — sai thì không ghi nhận được. Số đã nộp thuế (3335) trong quý ít hơn [42] chỉ cảnh báo.
4. Hạn nộp là ngày cuối tháng đầu quý sau (quý 1 → 30/04): tô vàng khi còn ≤ 5 ngày, đỏ khi quá hạn chưa nộp.
5. Khai trên cổng thuế theo số ở màn (phần mềm chưa xuất XML, chờ mẫu / XSD). Kế toán trưởng / chủ đơn vị bấm **Ghi nhận đã nộp**, nhập ngày nộp (sau khi hết quý), ghi chú. Phần mềm lưu bản chụp số chỉ tiêu: lần đầu, rồi bổ sung lần 1, 2…
6. Quý đã nộp: bảng lương / đợt thưởng có kỳ trong quý **không bỏ ghi sổ được** (NS_TK_DA_NOP). Sửa số bằng bảng truy lĩnh / truy thu trong quý: màn báo các chỉ tiêu đổi (dấu ●), bấm **Ghi nhận đã nộp (bổ sung lần n)** sau khi khai bổ sung trên cổng thuế. Số không đổi thì không ghi nhận bổ sung được (NS_TK_NO_CHANGE).
7. Ghi nhận nhầm: chọn lần nộp **mới nhất** ở danh sách bên dưới, bấm **Huỷ ghi nhận**, nhập lý do (NS_TK_NOT_LAST nếu chọn lần cũ hơn).
8. **Mở khai bổ sung** <!-- [2026-12-18 08:31 AM khanhtd] PHASE-044 — G10 / NT-NS-007: mở khai bổ sung, đối chiếu 3335 (đóng góp) --> (kế toán trưởng / chủ đơn vị): quý đã nộp mà cần sửa bảng lương, chọn **Thêm ▾ → Mở khai bổ sung**, nhập lý do. Trong khi mở, bảng lương / đợt thưởng của quý **bỏ ghi sổ được**; màn hiện băng "đang mở khai bổ sung" và bảng **01/KHBS** (chỉ tiêu đã khai · số nay · chênh lệch). Mỗi quý chỉ mở một lần cùng lúc (NS_TK_OPEN_EXISTS); quý chưa nộp lần nào thì không cần mở (NS_TK_NOT_DECLARED).
   - Sửa xong, khai bổ sung trên cổng thuế rồi bấm **Ghi nhận đã nộp (bổ sung lần n)**: lần mở tự đóng, quý khoá lại.
   - Kiểm lại thấy không cần sửa: **Thêm ▾ → Đóng khai bổ sung — không khai**, nhập lý do. Chỉ đóng được khi số chỉ tiêu vẫn bằng lần nộp gần nhất (NS_TK_OPEN_CHANGED); đã đổi thì phải nộp bổ sung hoặc sửa lại cho khớp.
   - Đang mở thì không huỷ ghi nhận lần nộp được (NS_TK_OPEN_EXISTS).
**Chi nhánh khác tỉnh — chỉ tiêu [14], phụ lục 05-1/PBT-KK-TNCN** <!-- [2026-12-18 08:55 PM khanhtd] PHASE-044 — G09 / NT-NS-015: phân bổ thuế chi nhánh khác tỉnh (đóng góp) -->

- Khai **tỉnh trụ sở** ở NSU09 Cài đặt, nhóm *Tờ khai 05/KK-TNCN — chi nhánh khác tỉnh*. Tỉnh của từng chi nhánh lấy từ **đơn vị BHXH** chi nhánh đang thuộc (NSU09, khối Đơn vị BHXH); khai thêm *Cơ quan thuế quản lý của tỉnh* ở đơn vị đó. Mã số thuế chi nhánh lấy từ danh mục chi nhánh. So tỉnh không phân biệt hoa thường, dấu, chữ "Tỉnh / Thành phố / TP.".
- Số thuế của một chi nhánh = thuế đã khấu trừ trên bảng lương, đợt thưởng, bảng chi cộng tác viên **của chi nhánh đó** (chi nhánh của bảng, không phải của hồ sơ nhân viên) đã ghi sổ trong quý. Chi nhánh khác tỉnh trụ sở có một dòng ở bảng **Phụ lục 05-1/PBT**; phần còn lại là của trụ sở; cộng hai phần = [42]. Có ít nhất một dòng thì [14] = có.
- Chặn ghi nhận nộp: chưa khai tỉnh trụ sở mà chi nhánh có thuế thuộc từ hai tỉnh trở lên (NS_TK_PBT_HQ); đã khai tỉnh trụ sở mà chi nhánh có thuế chưa gắn đơn vị BHXH (NS_TK_PBT_PROVINCE). Chi nhánh khác tỉnh chưa có mã số thuế, hoặc tỉnh chưa khai cơ quan thuế quản lý: chỉ cảnh báo, điền tay khi nộp.
- Bảng phụ lục có đủ cột [06]–[14] của mẫu, dòng đầu là **Trụ sở chính**; bấm **Xuất** để lấy Excel, [08a] xã / phường điền tay. <!-- [2026-12-21 10:39 AM khanhtd] G09: 05-1/PBT đủ cột (đóng góp) -->
- Bản ghi nhận đã nộp lưu kèm phụ lục. Phần mềm chưa xuất XML phụ lục (chờ mẫu / XSD).

9. **Đối chiếu 3335** (cuối tab Tờ khai 05/KK): nhập tài khoản thuế TNCN phải nộp của đơn vị (thường `3335`), bấm **Xem sổ**. Bốn dòng so: thuế đã khấu trừ trên bảng lương ↔ chỉ tiêu [42] lần nộp gần nhất; ↔ số đã nộp (phiếu nộp thuế TNCN của quý); ↔ phát sinh Có của tài khoản trong quý; phát sinh Nợ ↔ số đã nộp. Lệch thì xem lại trước khi khoá sổ tháng cuối quý — phần mềm **chưa tự chặn khoá sổ** khi lệch (đề xuất lõi obs-0008).

### Chứng từ khấu trừ thuế TNCN (kế toán thuế) <!-- [2026-12-18 08:54 AM khanhtd] PHASE-044 — G16 / NT-NS-008: chứng từ khấu trừ thuế TNCN (đóng góp) -->

Cấp cho người lao động để họ tự quyết toán hoặc đối chiếu. Chưa ký số, chưa gửi dữ liệu cho cơ quan thuế: in / lưu PDF rồi ký, đóng dấu như chứng từ giấy.

1. NSU09, nhóm **Chứng từ khấu trừ thuế TNCN**: khai **ký hiệu** (vd `CT/27E`), **tên**, **MST** tổ chức trả thu nhập (địa chỉ được để trống). Thiếu thì không lập được (NS_CT_SETUP). Tên / MST / địa chỉ tạm khai ở đây tới khi phần mềm đọc được hồ sơ của sổ.
2. NSU11, thẻ **Chứng từ khấu trừ**, bấm **+ Lập chứng từ**: chọn nhân viên (cả người đã nghỉ), năm, từ tháng – đến tháng (mặc định 1–12). Người ký HĐLĐ từ 3 tháng thường cấp một chứng từ cả năm; người vãng lai cấp theo lần hoặc khoảng tháng.
3. Số liệu lấy từ bảng lương / đợt thưởng **đã ghi sổ** của người đó ở mọi chi nhánh: thu nhập chịu thuế, BH bắt buộc, thu nhập tính thuế, thuế đã khấu trừ — lưu lại lúc lập. Số chứng từ tăng liên tục theo ký hiệu (`0000001`…), không tái dùng.
4. Một người không có hai chứng từ còn hiệu lực trùng tháng trong năm (NS_CT_OVERLAP). Khoảng tháng không có bảng đã ghi sổ thì không lập (NS_CT_NO_INCOME).
5. Tích một dòng: **In** (hoặc bấm đúp), **Huỷ** (nhập lý do; giữ số), **Lập thay thế** cho dòng đã huỷ — chứng từ mới số mới, ghi "thay thế số …"; mỗi chứng từ huỷ chỉ thay một lần (NS_CT_REPLACE).
6. Bảng lương bị bỏ ghi sổ / sửa sau khi đã cấp: phần mềm không chặn; dòng chứng từ hiện **Lệch: …** — huỷ và lập thay thế.
7. Cần quyền *Thuế TNCN — lập* và quyền với mọi chi nhánh.

### Quyết toán năm thay nhân viên uỷ quyền (kế toán thuế)

Thiết lập một lần: lý do **Thu thuế còn thiếu** (Nợ 33411 / Có 3335) và **Hoàn thuế nộp thừa** (Nợ 3335 / Có 33411) ở ACC18, khai ở NSU09 nhóm *Quyết toán thuế TNCN năm*.

1. Ghi sổ đủ bảng lương, đợt thưởng có kỳ chi trong năm. Nhập uỷ quyền.
2. Tab **Quyết toán năm**, bấm **+ Quyết toán năm**: chọn năm, **kỳ lương bù trừ** (tháng của năm sau, ví dụ 2027-03), ngày chứng từ. Bấm **Lập và tính**. Quyết toán tính cho cả đơn vị: người chỉ có quyền một số chi nhánh không lập được.
3. Mỗi dòng: thu nhập chịu thuế cả năm, giảm trừ (bản thân đủ 12 tháng, người phụ thuộc theo tháng, BH), thuế cả năm theo bậc năm (= bậc tháng × 12), đã khấu trừ, **thiếu (+) / thừa (−)**. Ví dụ §10.3: thu nhập tính thuế năm 84.022.400 → thuế năm 4.201.120, đã khấu trừ 4.885.380 → hoàn 684.260.
4. Cột **Quyết toán thay** = Không khi: không uỷ quyền, đã nghỉ việc, hoặc có lần chi khấu trừ không cư trú / vãng lai. Những người này tự quyết toán; số vẫn hiện để đối chiếu.
5. Đổi kỳ bù trừ / ngày thì sửa rồi bấm **Tính lại**. Bảng lương / đợt thưởng trong năm hoặc uỷ quyền đổi sau lần tính thì ghi sổ bị chặn (NS_QT_STALE): bấm **Tính lại**.
6. Kế toán trưởng bấm **Ghi sổ**: mỗi người thiếu / thừa một phiếu kế toán (thiếu: Nợ 33411 / Có 3335; thừa: Nợ 3335 / Có 33411), đối tượng cơ quan thuế.
7. Ở NSU05, bảng lương kỳ bù trừ tự trừ số thiếu / cộng số thừa vào **còn phải chi** từng người, và cộng số thiếu / trừ số thừa vào **thuế phải nộp** của bảng đó. Chi lương, nộp thuế như thường.
8. **Bỏ ghi sổ** (cần lý do) đảo các phiếu, bản về nháp. Bảng lương kỳ bù trừ đã có phiếu chi lương / nộp thuế thì chặn (NS_QT_APPLIED): huỷ phiếu ở NSU05 trước.

Người được hoàn / phải thu phải có dòng trong bảng lương kỳ bù trừ của chi nhánh mình; người đã chuyển chi nhánh hoặc nghỉ trước kỳ đó thì chi / thu bằng phiếu tay.

### Danh sách người phụ thuộc (NSU18)

Mở **Báo cáo nhân sự – lương**, thẻ **Người phụ thuộc** (cần quyền xem thuế TNCN). Chọn **Tháng** để xem trạng thái giảm trừ tại tháng đó:

- **Đang giảm trừ**: tháng bắt đầu đã tới, chưa qua tháng kết thúc.
- **Sắp hết hạn**: đang giảm trừ và tháng kết thúc nằm trong số tháng ở ô **Sắp hết hạn trong** (tính cả tháng đang xem; mặc định 3, gõ 0 để tắt).
- **Đã hết**, **Chưa tới tháng**: ngoài khoảng giảm trừ.

Cột **Cần xử lý** báo người đang giảm trừ mà **chưa có MST**, và **MST trùng** (cùng MST đang giảm trừ cho hai nhân viên khác nhau trong tháng — một người phụ thuộc chỉ được tính cho một người nộp thuế). Sửa ở hồ sơ nhân viên (NSU02) hoặc nhập Excel người phụ thuộc. Báo cáo không hiện số CCCD / giấy khai sinh.

<!-- [2026-12-18 09:50 AM khanhtd] PHASE-044 — G22: danh sách cần đăng ký người phụ thuộc, thẻ Chưa có MST (đóng góp) -->
Cột **Đăng ký thuế** và **Ngày nộp** lấy từ hồ sơ. Người đang giảm trừ hoặc sắp hết hạn mà chưa ở trạng thái *Đã đăng ký* được đánh dấu **Cần đăng ký** ở cột Cần xử lý. Lọc **Cần đăng ký** để có danh sách gửi cơ quan thuế; lọc *Chưa đăng ký* / *Đã nộp* để theo dõi từng bước. Dòng tổng đếm số người chưa đăng ký và số người đã nộp chờ kết quả. Cơ quan thuế cấp xong thì sửa hồ sơ sang *Đã đăng ký*. Xuất tệp theo mẫu của cổng thuế chưa làm, chờ mẫu tệp (NT-NS-009).

### Bảng kê người phụ thuộc mẫu 20-ĐKT-TH (NSU18) <!-- [2026-12-22 09:25 AM khanhtd] PHASE-044 — G11 / G12 / G22: nhập Excel C12-TS, C70a-HD; bảng kê 20-ĐKT-TH (đóng góp) -->

Thẻ **Mẫu 20-ĐKT-TH** (cần quyền lập tờ khai thuế TNCN, vì có số định danh) liệt kê người phụ thuộc đang giảm trừ hoặc sắp hết hạn tại tháng xem mà còn *Chưa đăng ký* (đã nộp, chờ kết quả thì không kê lại). Chọn mục ở Bộ lọc:

- **Mục 3.1**: người chưa có MST, đăng ký lần đầu. Cột theo mẫu: họ tên, ngày sinh, quốc tịch, số định danh, hộ chiếu, địa chỉ, quan hệ, tên và MST của nhân viên, thời gian giảm trừ.
- **Mục 3.2**: người đã có MST. Cột thêm MST người phụ thuộc; ngày sinh, số định danh ghi đủ như mục 3.1 (kế toán chốt 24/12/2026), thiếu thì cột "Cần bổ sung" nêu. <!-- [2026-12-24 05:45 PM khanhtd] PHASE-044 — kế toán chốt 24/12: E3 ngày lễ, F9 quỹ năng suất trên phần vượt, F12 mục 3.2 ghi đủ (đóng góp) -->
- Cột **Cần bổ sung** nêu ô hồ sơ còn thiếu (số định danh, ngày sinh, MST nhân viên): sửa ở NSU02 trước khi kê.
- Quốc tịch, hộ chiếu, địa chỉ, cột (14)–(17) hồ sơ chưa lưu nên để trống; người lập tự điền.

Bấm **Xuất Excel**, chép từng dòng sang bảng kê tải trên cổng thuế để cổng tạo tệp XML. Nộp xong, đổi trạng thái người phụ thuộc ở NSU02 sang *Đã nộp* để người đó rời bảng kê.

### Chi phí nhân sự / doanh thu (NSU18)

<!-- [2026-12-18 10:07 AM khanhtd] PHASE-044 — G24 / NT-NS-010: thẻ Chi phí nhân sự (đóng góp) -->
Mở **Báo cáo nhân sự – lương**, thẻ **Chi phí nhân sự** (quyền xem bảng lương), chọn **Tháng** và chi nhánh. Mỗi dòng một chi nhánh:

- **Chi phí nhân sự** = tổng thu nhập + phần doanh nghiệp đóng (BHXH, BHYT, BHTN, KPCĐ) của bảng lương tháng, đợt thưởng, quyết toán nghỉ việc **đã ghi sổ** trong tháng. Trợ cấp BHXH trả thay không tính.
- **Doanh thu thuần** đọc từ sổ: phát sinh **Có** của tài khoản doanh thu − phát sinh **Nợ** của tài khoản giảm trừ, trong tháng, theo chi nhánh. Khai hai danh sách tài khoản ở Cài đặt nhân sự – lương (NSU09), nhóm "Báo cáo chi phí nhân sự / doanh thu"; mã khớp theo tiền tố (511 gồm 5111, 5112…). Chưa khai thì thẻ chỉ có chi phí.
- **Chi phí / doanh thu** (%) chỉ hiện khi doanh thu thuần lớn hơn 0.

Vì chỉ lấy chiều Có của tài khoản doanh thu, bút toán kết chuyển cuối kỳ (Nợ doanh thu) không làm mất doanh thu. Đơn vị ghi hàng bán trả lại, chiết khấu thẳng vào bên Nợ tài khoản doanh thu (không qua tài khoản giảm trừ) thì doanh thu bị tính dư phần đó.

### Quỹ lương (NSU18)

<!-- [2026-12-18 10:19 PM khanhtd] PHASE-044 — G15 / NT-NS-016: thẻ Quỹ lương, Biến động lương (đóng góp) -->
Thẻ **Quỹ lương** (quyền xem bảng lương): chọn **Tháng** và chi nhánh. Lấy mọi bảng **đã ghi sổ / đã chi** của tháng (bảng lương, đợt thưởng, quyết toán nghỉ việc, chi cộng tác viên), số đúng như lúc ghi sổ. Mỗi dòng một **chi nhánh của bảng × bộ phận × nhóm chi phí** (bộ phận, nhóm chi phí lấy ở hồ sơ NSU02; chưa gắn bộ phận thì ghi "Chưa gắn bộ phận"):

- **Lương cố định** = lương cơ bản + phụ cấp tính đóng BHXH của bảng lương tháng.
- **Lương biến động** = phần còn lại của tổng thu nhập: làm thêm, năng suất, khoản cộng, thưởng, truy lĩnh, phần quy đổi lương net, quyết toán nghỉ việc, chi cộng tác viên.
- **Tổng chi phí** = tổng thu nhập + phần doanh nghiệp đóng BH, KPCĐ; tổng cả tháng khớp **Chi phí nhân sự** ở thẻ bên cạnh. Gồm cả nhóm lương bảo mật.

### Biến động lương (NSU18)

Thẻ **Biến động lương**: tổng thu nhập từng người ở tháng xem so với tháng liền trước (cùng nguồn như Quỹ lương, cộng mọi chi nhánh đang xem). **Vượt ngưỡng** khi chênh từ **Ngưỡng %** trở lên, tăng hay giảm (mặc định 10%, đổi được 1–100). Tháng trước không có thu nhập → **Mới có thu nhập**; tháng xem không có → **Không còn thu nhập**. Bộ lọc **Hiện** mặc định là *Cần xem* (bỏ các dòng trong ngưỡng). Người thuộc nhóm lương bảo mật: không có quyền xem lương bảo mật thì thấy tên, không thấy số.

### Nhân viên chưa có MST (NSU18)

Thẻ **Chưa có MST** liệt kê nhân viên đang làm việc mà hồ sơ chưa có MST cá nhân, kèm cửa hàng, ngày vào làm và đã có số CCCD hay chưa (không hiện số CCCD). Dùng danh sách này để đăng ký MST thay nhân viên; có MST thì nhập vào hồ sơ (NSU02) và nhân viên rời khỏi danh sách.

## 9. Nghỉ việc, quyết toán nghỉ việc (NSU12)

Mỗi trường hợp nghỉ việc là **một hồ sơ** chạy hai việc song song: bàn giao / thu hồi và quyết toán tiền. Hồ sơ chỉ đóng khi cả hai xong. Tiền gồm hai phần:

- **Lương đến ngày nghỉ** nằm ở bảng lương tháng (NSU04) như mọi người nghỉ giữa tháng. BH tháng nghỉ theo quy tắc 14 ngày: không làm việc và không hưởng lương từ 14 ngày làm việc trở lên trong tháng thì không đóng (máy tự kiểm khi tính bảng lương).
- **Bảng quyết toán nghỉ việc** (một bảng riêng cho hồ sơ): tiền phép chưa nghỉ, trợ cấp thôi việc, bồi thường do nghỉ trái luật, khấu trừ thiếu hụt. Thuế TNCN tính gộp với bảng lương cùng tháng.

Thiết lập một lần: ba lý do ở ACC18 (tiền phép, trợ cấp thôi việc, bồi thường — bảng mục 1), khai ở NSU09 nhóm *Quyết toán nghỉ việc*. Thuế dùng lý do **Thuế TNCN trên thưởng**; thiếu hụt dùng lý do **Thu hồi bồi thường** (Nợ 33411 / Có 1388).

### Lập và duyệt hồ sơ

1. NSU12, bấm **+ Hồ sơ nghỉ việc**: chọn chi nhánh, nhân viên (phải có hợp đồng đang hiệu lực), lý do, ngày nộp đơn / ghi nhận, **ngày làm việc cuối**, căn cứ (đơn xin nghỉ, biên bản vắng mặt, quyết định số …). Bấm **Lập hồ sơ**.
2. Máy tính sẵn:
   - **Thời hạn báo trước** khi nhân viên đơn phương nghỉ (Điều 35 BLLĐ): HĐ không xác định thời hạn 45 ngày, HĐ từ 12 tháng 30 ngày, HĐ dưới 12 tháng 3 ngày làm việc, thử việc không phải báo trước. Nghỉ sớm hơn thì màn **cảnh báo** kèm ngày nghỉ sớm nhất (NS_NV_NOTICE_SHORT): hai bên thoả thuận thì đổi lý do sang *Hai bên thoả thuận*; nhân viên bỏ việc thì chọn *Nghỉ không báo trước*.
   - **Hạn thanh toán**: 14 ngày làm việc kể từ ngày làm việc cuối (Điều 48). Danh sách hiện số ngày còn lại; còn từ 3 ngày làm việc trở xuống thì có dấu ⚠.
   - **Danh sách kiểm bàn giao / thu hồi**: đồng phục, thẻ tên; chìa khoá / mã két; thiết bị; kiểm quỹ ca cuối; tạm ứng, công nợ nội bộ; thu hồi quyền POS, mã giảm giá nhân viên, email, app, chấm công; báo giảm BH; trả giấy tờ.
3. Hồ sơ nháp sửa được (bấm **Lưu**) hoặc **Huỷ hồ sơ** (cần lý do).
4. Kế toán trưởng / chủ đơn vị bấm **Duyệt hồ sơ** (người lập không tự duyệt — NS_NV_SOD). Duyệt = **chấm dứt hợp đồng tại ngày làm việc cuối**: từ ngày sau, bảng công và bảng lương không còn người này.

### Bàn giao, thu hồi

Đánh dấu từng mục khi xong, ghi chú số biên bản / phiếu thu hồi, bấm **Lưu bàn giao**. Kiểm quỹ ca cuối có thiếu hụt thì lập biên bản, nhân viên xác nhận, rồi mới đưa vào khấu trừ ở bảng quyết toán.

### Bảng quyết toán

1. Hồ sơ đã duyệt, phần **Bảng quyết toán nghỉ việc** hiện số gợi ý:
   - **Ngày phép còn lại**: số dư sổ phép (NSU08) tới ngày làm việc cuối. Phép tháng cuối chưa cộng (chưa chốt công) thì sửa tay.
   - **Công chuẩn**: của bảng lương tháng nghỉ; chưa có bảng thì 26. Tiền phép = lương theo HĐ / công chuẩn × ngày phép (ví dụ §11.3: 7.000.000 / 26 × 3 = 807.692), chịu thuế.
   - **Số tháng đã đóng BHTN**: máy chỉ thấy hợp đồng có đóng BH trong phần mềm — **nhập theo sổ BHXH** nếu nhân viên đã đóng BHTN từ trước khi dùng phần mềm.
   - **Trợ cấp thôi việc** (Điều 46, NĐ 145/2020): chỉ khi làm từ đủ 12 tháng và không nghỉ trái luật / bị sa thải / chỉ thử việc. Thời gian tính = thời gian làm việc từ ngày vào làm − thời gian đóng BHTN − thời gian đã được chi trợ cấp; tháng lẻ 1–5 tháng = 1/2 năm, từ 6 tháng = 1 năm; mỗi năm nửa tháng lương bình quân 6 tháng liền kề (lương + phụ cấp theo HĐ). Phần theo luật không tính thuế; **Trợ cấp thực chi** cao hơn thì phần vượt chịu thuế.
   - **Bồi thường** (nghỉ trái luật, Điều 40): nửa tháng lương theo HĐ + lương những ngày làm việc không báo trước; trừ vào quyết toán.
   - **Thiếu hụt quỹ / tài sản**: chỉ nhập khi có biên bản và nhân viên xác nhận; ghi số biên bản ở ô căn cứ (NS_NV_SHORTAGE_BASIS).
2. Bấm **+ Bảng quyết toán**. Sửa số rồi bấm **Tính lại** khi cần. Khấu trừ lớn hơn số quyết toán thì bị chặn (NS_NV_NET_NEGATIVE): giảm khấu trừ, phần còn lại thu bằng phiếu thu ở Quỹ.
3. **Gửi duyệt** → **Duyệt** → **Ghi sổ** (phân tách nhiệm vụ như bảng lương). Ghi sổ lập một phiếu kế toán cho nhân viên: Nợ chi phí / Có 33411 tiền phép và trợ cấp; Nợ 33411 / Có 3335 thuế; Nợ 33411 / Có 1388 thiếu hụt; Nợ 33411 / Có 711 bồi thường.
4. Chi ở **NSU05**: chọn bảng *Quyết toán nghỉ việc …* trong danh sách, bấm **Lập lệnh chi** (duyệt ở NSU16) trước hạn thanh toán. Lương đến ngày nghỉ chi ở bảng lương tháng; hạn 14 ngày đến trước ngày trả lương thì chi trước bằng **tạm ứng** (NSU05).
5. Dòng **Thực lĩnh quyết toán (cả lương tháng nghỉ)** = thực lĩnh ở bảng lương tháng + thực lĩnh bảng quyết toán.

### Đóng hồ sơ

Bấm **Đóng hồ sơ** khi: bàn giao xong hết (NS_NV_CHECKLIST_OPEN), bảng lương tháng nghỉ đã ghi sổ (NS_NV_SALARY_OPEN), bảng quyết toán đã chi đủ (NS_NV_SETTLE_OPEN). Không có khoản nào để quyết toán thì không cần lập bảng. Đóng xong, hồ sơ nhân viên chuyển **ngừng dùng**.

Chưa có: báo giảm lao động điện tử, chứng từ khấu trừ thuế điện tử, khoá tài khoản POS tự động (đánh dấu thủ công ở danh sách kiểm), báo cáo tỷ lệ / lý do nghỉ việc.

## 10. Lương năng suất cửa hàng (NSU13)

Mỗi kỳ × cửa hàng một quỹ năng suất. Quỹ không vào sổ riêng: số chia của quỹ đã duyệt vào bảng lương tháng của từng người thành khoản **NANG_SUAT_CH** (chịu thuế TNCN, không tính đóng BHXH), ghi sổ cùng bảng lương.

**Cách tính** (bản mô tả nghiệp vụ §4.3):

- Quỹ = tỷ lệ % × **phần doanh thu vượt chỉ tiêu** (doanh thu thuần được tính − chỉ tiêu) × hệ số hao hụt % × hệ số khách hàng bí mật % (kế toán chốt 24/12/2026). Ví dụ: chỉ tiêu 1 tỷ, doanh thu 1,2 tỷ, tỷ lệ 2% → quỹ 2% × 0,2 tỷ = 4.000.000 đ. Không vượt chỉ tiêu thì quỹ = 0, màn nhắc NS_NSU_NO_EXCESS. Quỹ đã duyệt trước ngày đổi giữ số cũ; quỹ nháp bấm lưu lại thì tính theo cách mới. <!-- [2026-12-24 05:45 PM khanhtd] PHASE-044 — kế toán chốt 24/12: E3 ngày lễ, F9 quỹ năng suất trên phần vượt, F12 mục 3.2 ghi đủ (đóng góp) -->
- Chỉ có quỹ khi đạt từ **ngưỡng** % chỉ tiêu (mặc định 90%). Dưới ngưỡng: quỹ = 0, màn nhắc NS_NSU_BELOW_THRESHOLD.
- Doanh thu được tính tối đa **trần** % chỉ tiêu (mặc định 150%), màn nhắc NS_NSU_CAPPED.
- Chia: trọng số = hệ số chức danh × (công thực tế + giờ hỗ trợ / giờ làm việc ngày). Hệ số: cửa hàng trưởng 2,0; phó 1,5; thu ngân / bán hàng 1,0; part-time 0,6. Số mỗi người = quỹ × trọng số / Σ trọng số, làm tròn đồng; phần lẻ dồn vào người có trọng số lớn nhất.
- Ví dụ chia: quỹ 27.000.000, Σ trọng số 144, cửa hàng trưởng 2,0 × 24 công = 48 → 9.000.000.

### Lập quỹ

1. Chốt bảng công của cửa hàng trước (NSU06). Bảng công còn mở thì không lập quỹ được (NS_NSU_TIMESHEET_OPEN). Kỳ không có bảng công: công = 0, nhập tay.
2. NSU13, bấm **+ Quỹ năng suất**: chọn kỳ, cửa hàng; nhập doanh thu thuần, chỉ tiêu, tỷ lệ quỹ, ngưỡng, trần, hai hệ số điều chỉnh và **nguồn số liệu** (số báo cáo doanh thu POS, biên bản kiểm kê, phiếu chấm khách hàng bí mật). Bấm **Lập quỹ**.
3. Máy lấy sẵn nhân viên của cửa hàng có hợp đồng trong kỳ, công thực tế = công hưởng lương − phép năm − lễ (bảng công đã chốt), chức danh theo quỹ tháng trước (lần đầu: thu ngân / bán hàng).
4. Mở quỹ: sửa chức danh, công. Nhân viên cửa hàng khác đến hỗ trợ: chọn ở **Thêm nhân viên hỗ trợ**, nhập **giờ hỗ trợ** (không nhập công). Người không được hưởng theo quy chế (kỷ luật…): công = 0, ghi chú lý do. Bấm **Lưu** để tính lại quỹ và số chia.

Doanh thu hiện nhập tay theo báo cáo: phần mềm kế toán chưa đọc được doanh số theo cửa hàng từ POS. Người duyệt đối chiếu báo cáo trước khi duyệt.

### Duyệt và đưa vào bảng lương

1. Kế toán trưởng hoặc chủ đơn vị bấm **Duyệt**. Người lập / sửa cuối không tự duyệt (NS_NSU_SOD). Có quỹ mà chưa ai có công thì không duyệt được (NS_NSU_NO_WEIGHT).
2. Mở bảng lương tháng của cửa hàng (và cửa hàng của người hỗ trợ), bấm **Tính lại**: dòng có thêm khoản "Lương năng suất (quỹ …)".
3. Bảng lương chỉ gửi duyệt được khi quỹ của cửa hàng đã duyệt / huỷ (NS_BL_PROD_DRAFT) và số trên bảng khớp số chia (NS_BL_PROD_STALE — bấm Tính lại).
4. Sửa quỹ đã duyệt: **Bỏ duyệt** (nhập lý do) → sửa → duyệt lại → tính lại bảng lương. Bảng lương có người trong quỹ đã gửi duyệt / ghi sổ thì phải trả lại bảng đó về nháp trước (NS_NSU_RUN_LOCKED).

## 11. Lỗi thường gặp

| Báo | Nghĩa | Làm gì |
|---|---|---|
| NS_BL_NO_EMPLOYEE | Kỳ này chi nhánh không ai có hợp đồng đã duyệt | Duyệt hợp đồng ở NSU03 |
| NS_BL_EXISTS | Kỳ × chi nhánh đã có bảng chưa huỷ | Mở bảng cũ, hoặc huỷ bảng cũ |
| NS_LUONG_PAID_DAYS | Công hưởng lương vượt công chuẩn + ngày lễ | Sửa công hoặc công chuẩn |
| NS_LUONG_OT_CAP / NS_LUONG_OT_DAY_CAP / NS_LUONG_OT_YEAR_CAP | Nhắc: làm thêm vượt giới hạn tháng / ngày / năm, phần vượt tính thuế | Kiểm lại giờ làm thêm; đúng thì để nguyên |
| Phân tách nhiệm vụ (NS_BL_SOD) | Người tính / người gửi / người duyệt cấp 1 tự duyệt | Nhờ người khác duyệt |
| NS_SO_REASON_MISSING | Có khoản trừ mà chưa khai lý do | Khai ở NSU09 |
| NS_BL_HAS_PAYMENTS | Bỏ ghi sổ khi đã có phiếu chi / nộp | Huỷ phiếu ở NSU05 trước |
| NS_CC_EXISTS | Kỳ × chi nhánh đã có bảng công | Mở bảng cũ, hoặc huỷ bảng cũ |
| NS_CC_OT_NO_WORK | Có giờ làm thêm ở ngày không đi làm | Đổi mã ngày, hoặc bỏ giờ làm thêm |
| NS_CC_DAY_OUT | Ngày ngoài thời gian hợp đồng | Kiểm hợp đồng; bấm Cập nhật lịch, nhân viên |
| NS_CC_NOT_HOLIDAY | Mã L ở ngày không khai là ngày lễ | Thêm ngày lễ ở đầu bảng |
| NS_CC_REQUEST_PENDING | Chốt khi còn đơn chờ duyệt | Duyệt / từ chối đơn ở NSU07 |
| NS_CC_STAFF_CHANGED | Nhân viên / hợp đồng đổi sau khi lập bảng công | Bấm Cập nhật lịch, nhân viên rồi chốt |
| NS_CC_OVER_STANDARD | Công hưởng lương vượt công chuẩn + ngày lễ | Đi làm ngày nghỉ ghi là làm thêm; hoặc sửa công chuẩn |
| NS_CC_RUN_LOCKED | Mở lại công khi bảng lương đã gửi duyệt / ghi sổ | Trả lại / bỏ ghi sổ bảng lương trước |
| NS_DT_OVERLAP | Đơn nghỉ trùng ngày đơn khác | Huỷ đơn cũ hoặc đổi ngày |
| NS_DT_SOD | Người lập tự duyệt đơn | Nhờ người khác duyệt |
| NS_DT_TIMESHEET_CLOSED | Duyệt / huỷ đơn khi kỳ đã chốt công | Mở lại công |
| NS_PN_OVER_BALANCE | Đơn phép, ngày P khi chốt công, hoặc phiếu trừ vượt số phép còn lại | Rút ngắn đơn, đổi phần vượt sang RO / R; số dư sai thì lập phiếu điều chỉnh |
| NS_PN_SOD | Người lập tự duyệt phiếu điều chỉnh phép | Nhờ người khác duyệt |
| NS_PN_ADJUST | Số ngày điều chỉnh bằng 0, quá 60, không bước 0,5, hoặc thiếu lý do | Sửa ô được tô |
| NS_PN_YEAR_OPEN | Chốt phép năm khi tháng 12 chưa chốt công | Chốt công tháng 12 |
| NS_PN_ADJUST_PENDING | Chốt phép năm khi còn phiếu chờ duyệt | Duyệt / huỷ phiếu |
| NS_PN_YEAR_CLOSED | Năm đã chốt phép | Điều chỉnh vào năm sau, hoặc mở lại chốt năm |
| NS_PN_CARRY_USED | Mở lại chốt năm khi phép tồn đã bị trừ ở năm sau | Mở lại công các tháng đó trước |
| NS_CC_LATER_CLOSED | Mở lại công khi kỳ sau cùng năm đã chốt | Mở lại kỳ sau trước |
| NS_BL_TIMESHEET_OPEN | Gửi duyệt bảng lương khi bảng công chưa chốt | Chốt công, tính lại |
| NS_BL_TIMESHEET_STALE | Bảng công chốt lại sau lần tính | Bấm Tính lại |
| NS_CHI_RUN_LOCKED | Tạm ứng khi bảng kỳ đó đã gửi duyệt / ghi sổ | Chọn kỳ sau, hoặc trả bảng về nháp |
| NS_CHI_OVERPAID | Nộp / chi vượt số còn phải trả | Giảm số tiền |
| NS_CHI_NOTHING | Không còn gì phải chi / nộp | Tải lại; người khác có thể vừa chi |
| NS_LC_OPEN | Bảng lương đã có lệnh chi đang mở | Mở lệnh đó ở NSU16: sửa, duyệt hoặc huỷ |
| NS_LC_DUP | Một người hai dòng trong lệnh | Gộp thành một dòng |
| NS_LC_CASH_NOTE / NS_LC_CASH_REASON | Dòng tiền mặt thiếu lý do, hoặc chưa chọn lý do chi tiền mặt | Ghi lý do ở dòng; chọn lý do chi tiền mặt |
| NS_C12_MISMATCH | Số trên C12-TS lệch số trích trên bảng lương, chưa chấp nhận | Bấm Đối chiếu C12 ở NSU17: sửa nguyên nhân rồi nhập lại số, hoặc kế toán trưởng ghi lý do chấp nhận lệch |
| NS_C12_NOT_MISMATCH | Chấp nhận lệch khi số đang khớp / đã chấp nhận | Không cần làm gì |
| NS_BHXH_TT_REASON | Kỳ có trợ cấp BHXH trả thay mà chưa khai lý do | Khai lý do *Trợ cấp BHXH trả thay lương* (Nợ 3383 / Có 33411) ở NSU09 rồi ghi sổ bảng lương |
| NS_BHXH_TT_NOT_IN_RUN | Người có trợ cấp kỳ này không có trong bảng lương tháng | Thêm người vào bảng (tính lại), hoặc đổi kỳ trả của dòng trợ cấp ở NSU17 |
| NS_BHXH_TT_RUN_POSTED | Thêm / sửa / huỷ trợ cấp của kỳ mà bảng lương đã ghi sổ | Bỏ ghi sổ bảng lương (NSU04) rồi sửa, hoặc chọn kỳ trả sau |
| NS_BHXH_TT_DUP | Người này đã có dòng cùng loại, cùng số quyết định | Sửa dòng đã có, không nhập lại |
| NS_LC_BOUNCE_DATE | Ngày ngân hàng trả về trước ngày chi của lệnh | Chọn ngày từ ngày chi trở đi |
| NS_LC_USE_BOUNCE | Huỷ lẻ phiếu chi lương thuộc lệnh chi đã chuyển | Mở lệnh ở NSU16, bấm Ngân hàng trả về, chọn người bị trả về |
| NS_LC_RETRY_ONLY | Lệnh chi lại có người không thuộc lệnh bị trả về | Bỏ người đó, lập lệnh chi riêng |
| NS_LC_RETRY_STATE | Chi lại từ lệnh không ở trạng thái Ngân hàng trả về | Mở đúng lệnh bị trả về ở NSU16 |
| NS_CHI_ADV_OVER_MAX | Tạm ứng trong kỳ vượt mức tối đa mỗi người | Giảm số, hoặc đổi mức ở NSU09 |
| NS_VUNG_BELOW_MIN | Đổi vùng lương khi còn hợp đồng thấp hơn mức tối thiểu vùng mới | Ký lại hợp đồng đã nêu rồi đổi vùng |
| NS_LC_SOD | Người lập tự duyệt, hoặc một người duyệt cả hai cấp | Nhờ người khác có quyền duyệt cấp đó |
| NS_LC_BANK_CHANGED | Số tài khoản đổi sau khi lập lệnh | Trả lại người lập, lập lại dòng đó |
| NS_CHI_REASON_MISSING | Chưa chọn lý do và chưa có lý do mặc định | Khai ở NSU09 hoặc chọn lý do trên phiếu |
| NS_BH_UNIT_DUP | Mã đơn vị BHXH đã có | Sửa đơn vị đã có |
| NS_BH_BRANCH_TAKEN | Chi nhánh đã thuộc đơn vị BHXH khác | Bỏ chi nhánh khỏi đơn vị đó trước |
| NS_BH_BRANCH_IN_USE | Bỏ chi nhánh đang có phiếu nộp BH của đơn vị | Huỷ phiếu nộp ở NSU17 trước |
| NS_BH_USE_UNIT | Nộp BH lẻ theo bảng (NSU05) khi chi nhánh đã thuộc đơn vị BHXH | Nộp ở NSU17 |
| NS_BH_GROUPED | Huỷ lẻ một dòng của phiếu nộp BH gộp | Huỷ cả phiếu ở NSU17, thẻ Phiếu nộp |
| NS_TK_DA_NOP | Bỏ ghi sổ bảng lương / đợt thưởng của quý đã nộp tờ khai 05/KK | Sửa bằng bảng truy lĩnh / truy thu trong quý rồi khai bổ sung; nộp nhầm thì huỷ ghi nhận ở NSU11 |
| NS_TK_NO_CHANGE | Ghi nhận khai bổ sung khi chỉ tiêu và phụ lục phân bổ đều không đổi | Không cần khai bổ sung |
| NS_TK_DATE | Ngày nộp tờ khai chưa sau ngày cuối quý | Nhập ngày đã nộp trên cổng thuế |
| NS_TK_NOT_LAST | Huỷ ghi nhận một lần nộp không phải mới nhất | Huỷ lần bổ sung mới nhất trước |
| NS_TK_NOT_DECLARED {S} | Mở khai bổ sung cho quý chưa nộp lần nào | Quý chưa nộp thì sửa bảng lương bình thường |
| NS_TK_OPEN_EXISTS | Quý đã đang mở khai bổ sung; hoặc huỷ ghi nhận nộp khi đang mở | Nộp bổ sung hoặc đóng lần mở trước |
| NS_TK_NOT_OPEN | Đóng khai bổ sung khi quý không có lần mở | Không cần làm gì |
| NS_CT_SETUP <!-- [2026-12-18 08:54 AM khanhtd] PHASE-044 — G16 / NT-NS-008: chứng từ khấu trừ thuế TNCN (đóng góp) --> | Lập chứng từ khấu trừ khi chưa khai ký hiệu, tên hoặc MST tổ chức trả thu nhập | Khai ở NSU09 nhóm Chứng từ khấu trừ thuế TNCN |
| NS_CT_OVERLAP | Người này đã có chứng từ còn hiệu lực trùng tháng | Huỷ chứng từ cũ rồi lập thay thế, hoặc chọn tháng chưa cấp |
| NS_CT_NO_INCOME | Khoảng tháng không có bảng lương / đợt thưởng đã ghi sổ của người này | Ghi sổ bảng lương trước, hoặc chọn tháng khác |
| NS_CT_REPLACE | Lập thay thế cho chứng từ chưa huỷ, của người khác, hoặc đã thay thế rồi | Huỷ chứng từ trước; mỗi chứng từ huỷ chỉ thay một lần |
| NS_CT_CANCELLED | Huỷ chứng từ đã huỷ | Không cần làm gì |
| NS_TK_OPEN_CHANGED | Đóng không khai khi số chỉ tiêu đã đổi so với lần nộp | Khai bổ sung trên cổng thuế rồi ghi nhận nộp bổ sung, hoặc sửa bảng lại cho khớp |
| NS_TK_C16 / C23 / C29 / C32 | Kiểm trước khi nộp tờ khai sai | Kiểm lại bảng lương trong quý ở thẻ Bảng kê |
| NS_CHI_REMIT_MISSING / NS_CHI_REMIT_UNKNOWN | Chưa khai cơ quan nhận, hoặc mã chưa có ở danh mục đối tượng | Khai ở NSU09, thêm đối tượng ở danh mục |
| NS_TH_KIND / NS_TH_TITLE / NS_TH_BASIS | Đợt thưởng thiếu loại, tên hoặc căn cứ | Điền ô được tô |
| NS_TH_EXEMPT | Loại không tính thuế không thuộc năm loại được miễn | Chọn lại, hoặc để trống (chịu thuế) |
| NS_TH_ACCRUAL_YEAR / NS_TH_ACCRUAL_KIND | Lương 13 / thưởng Tết thiếu năm hưởng hoặc năm hưởng sau kỳ chi; thưởng khác lại có năm hưởng | Sửa năm hưởng |
| NS_TH_AMOUNT | Số thưởng âm hoặc không phải số | Sửa số |
| NS_TH_REASON_MISSING | Chưa khai lý do ghi nhận thưởng / thuế trên thưởng | Khai ở NSU09 |
| NS_TH_RELEASE_REASON | Năm hưởng có trích trước mà chưa khai lý do hoàn nhập | Khai ở NSU09 |
| NS_TH_ACCRUAL_REASON | Lập phiếu trích mà chưa có lý do trích trước | Chọn lý do trên phiếu hoặc khai ở NSU09 |
| NS_TH_ACCRUAL_EXISTS | Kỳ × chi nhánh × loại đã có phiếu trích | Huỷ phiếu cũ hoặc chọn kỳ khác |
| NS_TH_ACCRUAL_RELEASED | Huỷ phiếu trích khi năm đó đã hoàn nhập | Bỏ ghi sổ đợt thưởng trước |
| NS_BL_TAX_STALE | Bảng / đợt khác cùng kỳ đổi sau lần tính thuế tháng | Bấm Tính lại |
| NS_BL_TAX_DEPENDENT | Bảng sau cùng kỳ đã tính thuế dựa trên bảng này | Trả lại / bỏ ghi sổ bảng sau trước |
| NS_QT_AUTH_NON_RESIDENT | Uỷ quyền quyết toán cho người không cư trú | Bỏ chọn uỷ quyền, hoặc sửa hồ sơ cư trú nếu nhầm |
| NS_QT_EXISTS | Năm đã có bản quyết toán chưa huỷ | Mở bản đang có, hoặc huỷ bản nháp |
| NS_QT_APPLY_PERIOD / NS_QT_DATE | Kỳ bù trừ hoặc ngày chứng từ không sau năm quyết toán | Chọn tháng / ngày của năm sau |
| NS_QT_PERIOD | Kỳ bảng kê sai dạng | Nhập YYYY-MM hoặc YYYY-Q1…Q4 |
| NS_QT_REASON_MISSING | Chưa khai lý do thu / hoàn thuế quyết toán | Khai ở NSU09 |
| NS_QT_STALE | Bảng trong năm hoặc uỷ quyền đổi sau lần tính | Bấm Tính lại |
| NS_QT_APPLIED | Bỏ ghi sổ quyết toán khi kỳ bù trừ đã chi lương / nộp thuế | Huỷ phiếu ở NSU05 trước |
| NS_NPT_REG_DATE | Người phụ thuộc *Đã nộp* / *Đã đăng ký* thiếu ngày nộp, hoặc ngày nộp sau hôm nay | Sửa ô Ngày nộp được tô |
| NS_NPT_REG_ID | Người phụ thuộc *Đã đăng ký* mà không có MST lẫn số CCCD | Nhập MST hoặc CCCD, hoặc để *Đã nộp* |
| NS_NV_EXISTS | Nhân viên đã có hồ sơ nghỉ việc chưa huỷ | Mở hồ sơ đang có, hoặc huỷ hồ sơ nháp |
| NS_NV_NO_CONTRACT | Không có hợp đồng đang hiệu lực vào ngày làm việc cuối | Kiểm hợp đồng ở NSU03 |
| NS_NV_DATE / NS_NV_DATE_ORDER / NS_NV_BASIS | Ngày sai dạng / ngày cuối trước ngày nộp đơn / thiếu căn cứ | Sửa ô được tô |
| NS_NV_NOTICE_SHORT | Nhắc: chưa đủ thời hạn báo trước | Dời ngày nghỉ, hoặc đổi lý do (thoả thuận / nghỉ không báo trước) |
| NS_HD_PROBATION_INSURED | Hợp đồng thử việc riêng có tích Tham gia bảo hiểm | Bỏ tích; thử việc có đóng bảo hiểm thì lập HĐLĐ xác định / không xác định thời hạn |
| NS_NV_REASON_KIND | Lý do kết thúc thử việc mà hợp đồng không phải thử việc | Chọn lý do khác |
| NS_NV_SOD | Người lập tự duyệt hồ sơ | Nhờ người khác duyệt |
| NS_NV_CONTRACT_CHANGED | Hợp đồng đã đổi sau khi lập hồ sơ | Sửa hồ sơ rồi duyệt |
| NS_NV_RUN_EXISTS | Hồ sơ đã có bảng quyết toán | Mở bảng đang có, hoặc huỷ bảng nháp |
| NS_NV_NOTHING | Không có khoản nào để quyết toán | Đóng hồ sơ không cần bảng |
| NS_NV_AMOUNT / NS_NV_SHORTAGE_BASIS | Số âm / khấu trừ thiếu hụt chưa ghi số biên bản | Sửa ô được tô |
| NS_NV_NET_NEGATIVE | Khấu trừ lớn hơn số quyết toán | Giảm khấu trừ, thu phần còn lại ở Quỹ |
| NS_NV_REASON_MISSING | Chưa khai lý do tiền phép / trợ cấp / bồi thường / thuế khi ghi sổ quyết toán | Khai ở NSU09 |
| NS_NV_CHECKLIST_OPEN / NS_NV_SALARY_OPEN / NS_NV_SETTLE_OPEN | Đóng hồ sơ khi còn bàn giao / lương tháng nghỉ chưa ghi sổ / quyết toán chưa chi | Làm xong phần còn thiếu |
| NS_NSU_TIMESHEET_OPEN | Bảng công của cửa hàng chưa chốt | Chốt công ở NSU06 rồi lập quỹ |
| NS_NSU_EXISTS | Kỳ × cửa hàng đã có quỹ | Mở quỹ đang có, hoặc huỷ quỹ nháp |
| NS_NSU_TARGET / NS_NSU_REVENUE / NS_NSU_RATE / NS_NSU_THRESHOLD / NS_NSU_CAP / NS_NSU_ADJ / NS_NSU_SOURCE | Số liệu quỹ sai hoặc thiếu nguồn | Sửa ô được tô |
| NS_NSU_BELOW_THRESHOLD / NS_NSU_NO_EXCESS / NS_NSU_CAPPED | Nhắc: dưới ngưỡng (quỹ = 0) / không vượt chỉ tiêu (quỹ = 0) / vượt trần | Kiểm lại doanh thu, chỉ tiêu |
| NS_NSU_SUPPORT_DAYS | Nhân viên cửa hàng khác được nhập công | Nhập giờ hỗ trợ, để công = 0 |
| NS_NSU_EMP_UNKNOWN / NS_NSU_LINE_DUP | Nhân viên không có / ngừng dùng / trùng dòng | Bỏ dòng |
| NS_NSU_NO_WEIGHT | Có quỹ nhưng chưa ai có công | Nhập công rồi Lưu |
| NS_NSU_SOD | Người lập / sửa cuối tự duyệt quỹ | Nhờ người khác duyệt |
| NS_NSU_RUN_LOCKED | Bảng lương tháng có người trong quỹ đã gửi duyệt / ghi sổ | Trả lại / bỏ ghi sổ bảng lương rồi đổi quỹ |
| NS_BL_PROD_DRAFT / NS_BL_PROD_STALE | Gửi duyệt bảng lương khi quỹ năng suất còn nháp / đổi sau lần tính | Duyệt / huỷ quỹ; bấm Tính lại |
| Sổ không nhận phiếu / bảng lương | Lý do không có hoặc không phải loại journal, thiếu đối tượng, kỳ đã khoá | Sửa lý do ở ACC18 / khoá tài khoản ở ACC41; mở kỳ |

## 12. Còn chờ kế toán trưởng chốt

- **Thuế (B9)**: người uỷ quyền quyết toán có thu nhập nơi khác (ngưỡng bình quân tháng ở thư viện) — hiện máy không kiểm, kế toán tự loại trước khi nhập uỷ quyền; lương net (doanh nghiệp chịu thuế thay) chưa làm.
- **Nghỉ việc (B10)** — máy đang làm theo mặc định sau, chờ xác nhận: tiền phép = lương HĐ / công chuẩn × ngày (không cộng phụ cấp); lương bình quân tính trợ cấp = lương + phụ cấp tính BHXH theo HĐ của 6 tháng liền kề trước tháng nghỉ; thời gian làm việc tính từ ngày vào làm ở hồ sơ; bồi thường nghỉ trái luật đếm ngày không báo trước theo ngày làm việc; khấu trừ thiếu hụt khi quyết toán không áp trần 30% / tháng (Điều 102); ngày làm việc để tính hạn 14 ngày và báo trước 3 ngày trừ Chủ nhật và ngày lễ, Tết khai ở NSU09 (chưa theo lịch 5 ngày / tuần).
- **Lương năng suất (B11)** — máy đang làm theo mặc định sau, chờ xác nhận: trần 150% áp lên doanh thu được tính; hai hệ số điều chỉnh nhân thẳng vào quỹ (nhập % tay, chưa có bảng quy đổi tỷ lệ hao hụt / điểm khách hàng bí mật ra hệ số); công thực tế = công hưởng lương − phép năm − lễ (nghỉ việc riêng có lương vẫn tính); 1 công hỗ trợ = giờ làm việc ngày của thư viện (8); thử việc hưởng như chính thức; nhân viên nghỉ trước ngày chốt hưởng theo công thực tế; phần lẻ làm tròn dồn vào người trọng số lớn nhất.
- **Phụ lục 05-1 của 05/QTT**: tiền làm thêm, làm đêm được miễn ghi vào chỉ tiêu nào, kế toán mới chốt là không vào [57]. <!-- [2026-12-21 08:28 PM khanhtd] PHASE-044 — kế toán trả lời bản câu hỏi ngày 21/12 (đóng góp) -->
- **Q044-8**: công chuẩn cố định (26) hay theo lịch tháng. Hiện mặc định theo lịch, sửa tay được.
- Số cấp duyệt mặc định (hiện 1 cấp).
- Tham số pháp lý trong thư viện chưa được kế toán trưởng xác nhận; màn bảng lương ghi rõ điều này.
- Phép năm: tháng ốm, thai sản vượt giới hạn luật có còn tính phép không; làm tròn phép tháng (hiện 0,01 ngày); có trả tiền phép chưa nghỉ cuối năm, có gộp phép nhiều năm không. Hiện: không giới hạn, 0,01, không trả, không gộp.
