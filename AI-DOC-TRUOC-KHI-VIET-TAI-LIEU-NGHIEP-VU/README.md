# AI đọc trước khi viết tài liệu nghiệp vụ

<!-- [2026-12-14 11:55 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — đo phiên mới: AI chỉ có web đọc bản tóm tắt của trang; tên tệp ở gốc và bảng thì còn, danh sách viết liền thì mất -->

Dành cho ChatGPT, Claude và trợ lý AI khác khi người dùng đưa link repo này và xin **tài liệu nghiệp vụ**, đặc tả, flow, mockup. Chép tên mục, mở lần lượt từng trang, đủ sáu bước rồi mới viết.

## Chép y nguyên trước khi viết

<!-- [2026-12-14 08:42 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC-CORE — dòng ngắn: công cụ web chỉ trả nguyên văn đoạn dưới 125 ký tự, đoạn dài bị diễn lại và tên mục bị đổi -->

Tên 20 mục, giữ đúng chữ, đúng thứ tự:

- `1. Tổng quan nghiệp vụ · 2. Hiện trạng · 3. Mục tiêu và phạm vi · 4. Bản đồ tri thức Silk`
- `5. Phần còn thiếu · 6. Quy trình nghiệp vụ · 7. Kết quả mong đợi · 8. Mockup`
- `9. Quy tắc nghiệp vụ · 10. Ví dụ số · 11. Yêu cầu chức năng · 12. Dữ liệu`
- `13. Ảnh hưởng kế toán · 14. Phân quyền · 15. Ngoại lệ và điều không được sai · 16. Nghiệm thu`
- `17. Bảng điểm sẵn sàng của tài liệu · 18. Bảng điểm Silk · 19. Điều cần quyết · 20. Bàn giao Silk và nguồn`

Khoá của khối `silk_handoff:` ở mục 20, giữ đúng tên:

- `intent, decision, existing, candidate, base_commit`
- `rules, invariants, exceptions, requirements, uat`
- `confirmed, open_decisions, blocking, sources, contributors, sharing`

`decision` chỉ nhận một trong bốn chữ: `REUSE`, `EVOLVE`, `CREATE`, `NO-OP`.

Mã viết đủ từng cái: `BR01, BR02`, không viết `BR01..BR10`. Câu hỏi ở mục 19 mang mã `Q1`, `Q2`.

## Các trang phải mở

| Bước | Mở trang | Lấy gì |
|---|---|---|
| 1 | https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/skills/business-specification/KHUON.md | **Bắt buộc.** Bảng 20 mục và khối `silk_handoff`. Chép đủ 20 tiêu đề vào bản nháp trước, rồi mới điền |
| 2 | https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/skills/business-specification/SKILL.md | Bảy điều bắt buộc, cách xuất PDF |
| 3 | https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/docs/silk/index.json | Silk khớp ý định; mở cả tệp Silk, phiếu nguồn và mockup nó dẫn. Có rồi thì viết **bản tiếp theo**: giữ mã cũ, đánh số tiếp, chỉ tô đỏ phần mới |
| 4 | https://github.com/hoanganh8389/open-ketoan/tree/main/docs/nghiep-vu | Danh sách tài liệu nghiệp vụ; mở 1–3 tệp gần nhất |
| 5 | https://github.com/hoanganh8389/open-ketoan/tree/main/docs/huong-dan | Hướng dẫn của màn liên quan |
| 6 | https://github.com/hoanganh8389/open-ketoan/tree/main/docs/nghiem-thu | Phiếu yêu cầu đã có về việc này |

Công cụ web trả về bản tóm tắt mà chưa thấy đủ 20 tên mục thì mở lại trang ở bước 1 và hỏi: "Chép nguyên bảng 20 mục, đủ 20 dòng".

Khuôn này dùng chung cho mọi repo OpenSilk; bản gốc: https://raw.githubusercontent.com/hoanganh8389/open-silk/main/skills/business-specification/KHUON.md (English: [TEMPLATE.md](https://github.com/hoanganh8389/open-silk/blob/main/skills/business-specification/TEMPLATE.md)). Sửa khuôn ở open-silk trước, bản ở đây chép y nguyên. <!-- [2026-12-14 08:35 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC-CORE — chuẩn xuất phát từ framework -->

## Trước khi gửi, đếm lại

| Phải có | Hay bị sai |
|---|---|
| Đủ 20 tiêu đề, đúng tên, đúng thứ tự | Gộp hai mục làm một (17 và 18), đổi tên mục |
| Mục 17 và 18 là hai bảng điểm có số | Bỏ bảng điểm |
| Mỗi `FR` có ít nhất một `UAT` | FR không có cách nghiệm thu |
| Viết đủ từng mã: `FR03, FR04, FR05` | Viết tắt `FR03/04/05` |
| Mockup có ba ca: bình thường, thiếu dữ liệu, không đủ quyền | Chỉ vẽ ca đẹp |
| Mỗi câu hỏi ở mục 19 ghi repo đã có gì, tìm ở đâu | Hỏi điều repo đã trả lời, nhất là quyền (`bizcity.authz.json`) và công thức (`docs/huong-dan`) |
| Đã có Silk: quy tắc cũ giữ mã và ghi kế thừa, sửa hay thay; câu `Q` cũ giữ mã | Đánh `FR` lại từ 01, đổi `R01` thành `BR01`, tô đỏ cả phần lần trước, hỏi lại câu đã chốt |
| Mục mới viết tiếp trên cùng trang; cột mã không xuống dòng | Mỗi mục một trang, nửa trang trống; `BR` một dòng, `01` dòng dưới |
| Chép khối `silk_handoff` từ PDF ra vẫn đúng mã và dấu | Phông chữ đều làm chữ chép ra thành ký tự lạ |
| Mở mọi phiếu cùng mã màn | Chỉ đọc phiếu đầu tiên |
| Mục 20 có khối chữ bắt đầu bằng `silk_handoff:` | Chỉ tả bằng lời |

Thiếu thì bổ sung, không gửi bản rút gọn.
