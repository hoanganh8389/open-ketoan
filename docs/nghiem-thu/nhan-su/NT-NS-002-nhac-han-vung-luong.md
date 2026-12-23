# NT-NS-002 · Nhắc hạn nộp BH, thuế, trả lương theo đợt; danh mục vùng lương tự khai
<!-- [2026-12-17 10:32 AM khanhtd] NGHIEM-THU — tạo phiếu từ tài liệu nghiệp vụ lương (bản 15/12/2026) mục G14 và câu trả lời 17/12/2026 về đợt trả lương, danh mục vùng (đóng góp) -->

| | |
|---|---|
| Phân hệ | Nhân sự – lương (`modules/nhan-su`) |
| Màn hình | NSU09 cài đặt; NSU02 hồ sơ nhân viên; khối "Việc cần làm" ở NSU05, NSU11, NSU15, NSU16, NSU17; chuông thông báo |
| Bộ phận yêu cầu | Phòng kế toán, HR |
| Ngày tạo | 17/12/2026 |
| Trạng thái | Nháp |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị

Không để lỡ hạn nộp BH, hạn tờ khai thuế TNCN và ngày trả lương. Trả lương chậm từ 15 ngày trở lên phải đền bù tiền lãi (BLLĐ 2019 Điều 97 khoản 4), nên phần mềm phải nhắc trước và cảnh báo khi đã chậm. Vùng lương tối thiểu của nhân viên chọn theo nơi làm việc mà doanh nghiệp tự đặt tên, để người lập hồ sơ không phải tự tra vùng I–IV.

## 2. Khai báo trước (NSU09)

- **Đợt trả lương** (tối đa 4 đợt, đánh số 1, 2, …): tên đợt, ngày trả (1–31; tháng không đủ ngày thì lấy ngày cuối tháng), tháng trả (cùng tháng của kỳ lương hoặc tháng sau), loại đợt:
  - **tạm ứng** — chi bằng phiếu tạm ứng (NSU15), cách tính tạm ứng giữ nguyên (không vượt công đã làm, G07);
  - **chi lương** — chi phần còn lại của bảng lương qua lệnh chi (NSU16).
  Ví dụ doanh nghiệp trả 2 lần: đợt 1 ngày 30 cùng tháng, tạm ứng lương cứng; đợt 2 ngày 15 tháng sau, chi lương và thưởng còn lại. Chưa khai đợt nào thì không nhắc trả lương.
- **Số ngày nhắc trước hạn**: một số cho cả BH, thuế, lương; trống = 5.
- **Danh mục vùng lương**: mã, tên (vd "Nội thành Hà Nội"), vùng pháp lý I–IV, còn dùng. Mức lương tối thiểu theo vùng vẫn lấy từ thư viện tham số pháp lý (không nhập tay số tiền). Vùng đã gán cho nhân viên thì không xoá, chỉ ngừng dùng.

## 3. Quy tắc

1. **Hạn nộp BH** = ngày cuối tháng của kỳ lương (đã có, G05). Đơn vị BHXH còn số phải nộp → "sắp hạn" khi còn ≤ N ngày, "quá hạn" khi đã qua ngày hạn.
2. **Hạn tờ khai 05/KK-TNCN** = ngày cuối tháng đầu quý sau (đã có, G08). Quý có bảng lương / đợt thưởng đã ghi sổ mà chưa ghi nhận nộp → "sắp hạn" / "quá hạn" như trên.
3. **Ngày trả của đợt** cho kỳ lương T = ngày đã khai, ở tháng T hoặc tháng T+1 theo cài đặt.
   - Đợt tạm ứng chưa xong khi còn nhân viên có hợp đồng hiệu lực trong kỳ, thuộc chi nhánh đang xét, chưa có phiếu tạm ứng nào của kỳ (phiếu đã huỷ không tính).
   - Đợt chi lương chưa xong khi còn chi nhánh có nhân viên mà bảng lương tháng của kỳ chưa ở trạng thái "đã chi" (chưa lập, chưa duyệt, đã ghi sổ còn phải chi).
4. **Mức nhắc** của mỗi việc chưa xong: còn ≤ N ngày → sắp hạn; đã qua ngày trả / ngày hạn → quá hạn; riêng đợt trả lương chậm từ 15 ngày trở lên → "phải trả lãi".
5. **Khối "Việc cần làm"** trên màn chỉ hiện việc trong phạm vi chi nhánh của người xem; tờ khai thuế chỉ hiện cho người có quyền mọi chi nhánh.
6. **Thông báo tự động**: mỗi ngày (đồng hồ lõi 01:00 giờ Việt Nam) gửi vào chuông cho người có quyền xem chi lương (BH, lương) hoặc xem thuế TNCN (tờ khai). Mỗi việc chỉ gửi một lần cho mỗi mức nhắc (sắp hạn → quá hạn → phải trả lãi). Nội dung không ghi số tiền, không tên nhân viên.
7. **Vùng của nhân viên**: chọn vùng ở danh mục thì vùng pháp lý của hồ sơ = vùng pháp lý của mục đó; không chọn thì giữ cách chọn trực tiếp I–IV như cũ. Sửa vùng pháp lý của một mục đang dùng → mọi hồ sơ gắn mục đó đổi theo, báo số hồ sơ đổi. Bảng lương đã tính giữ số cũ.

## 4. Tình huống nghiệm thu (dữ liệu giả, hôm nay = 20/01/2027, N = 5)

| # | Đầu vào | Mong đợi |
|---|---|---|
| 1 | Đợt 1 tạm ứng ngày 30 cùng tháng; kỳ 01/2027, NV-A, NV-B có hợp đồng, chưa ai tạm ứng | Hôm nay 26/01 → "sắp hạn" (còn 4 ngày), ghi 2 người chưa tạm ứng; 31/01 → "quá hạn" |
| 2 | Đợt 2 chi lương ngày 15 tháng sau; kỳ 12/2026, bảng CN01 đã ghi sổ chưa chi | 20/01 → "quá hạn" 5 ngày; 30/01 → "phải trả lãi" (15 ngày) |
| 3 | Như 2, bảng CN01 đã chi đủ (trạng thái đã chi) | Không có việc |
| 4 | Đơn vị BHXH, kỳ 01/2027 còn phải nộp | 27/01 → "sắp hạn"; 01/02 → "quá hạn" |
| 5 | Quý 4/2026 có bảng lương đã ghi sổ, chưa ghi nhận nộp tờ khai | Hạn 31/01/2027; 26/01 → "sắp hạn" |
| 6 | Chạy thông báo hằng ngày 2 lần cùng mức | Chuông chỉ có 1 thông báo mỗi việc × mức |
| 7 | Vùng "HN-NT" = vùng I; hồ sơ NV-A chọn HN-NT; sửa HN-NT sang vùng II | Hồ sơ NV-A có vùng pháp lý II, báo 1 hồ sơ đổi |
| 8 | Chọn vùng đã ngừng dùng cho hồ sơ mới | Chặn, báo vùng ngừng dùng |

## 5. Chưa chốt

- Mức nhắc 5 ngày dùng chung cho BH, thuế, lương (người yêu cầu chọn 17/12/2026) — có cần tách riêng từng loại sau này không.
- Đổi vùng pháp lý của mục danh mục có cần chặn khi đang có hợp đồng lương thấp hơn mức tối thiểu vùng mới hay chỉ cảnh báo (hiện: không chặn, hợp đồng kiểm khi lưu / duyệt lại).

## Kế toán trả lời 21/12/2026 <!-- [2026-12-21 08:28 PM khanhtd] PHASE-044 — kế toán trả lời bản câu hỏi ngày 21/12 (đóng góp) -->

Mục này thay các điểm "chờ xác nhận" ở trên khi trùng nội dung.

- **A10:** chặn đổi vùng khi còn hợp đồng đang hiệu lực thấp hơn lương tối thiểu vùng mới (`NS_VUNG_BELOW_MIN`), ở danh mục vùng, hồ sơ nhân viên và nhập Excel hồ sơ.
- **B19:** nhắc trước 5 ngày chung cho bảo hiểm, thuế, lương — đồng ý.
