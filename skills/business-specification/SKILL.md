---
name: business-specification
description: Viết tài liệu nghiệp vụ hoàn chỉnh (PDF kèm Markdown) cho một tính năng kế toán, kho, mua bán, giá, tài sản… dựa trên repo open-ketoan - hiện trạng, quy trình, mockup có khoanh đỏ phần cần bổ sung, quy tắc, ví dụ số, yêu cầu, nghiệm thu, bảng điểm, bàn giao cho người làm. Dùng khi người dùng đưa link repo và nói "tạo tài liệu nghiệp vụ", "viết đặc tả", "thể hiện flow và mockup", "bôi đỏ phần cần bổ sung", "research repo này". Chỉ cần đọc được web, không cần cài gì. Từ khoá: business specification, đặc tả, BRD, flow, mockup, UAT, Silk.
---

<!-- [2026-12-14 06:20 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — tài liệu nghiệp vụ Silk-first: người dùng chỉ đưa link repo và một câu yêu cầu -->
<!-- [2026-12-14 09:20 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — rút còn một trang sau khi đo: công cụ đọc web tóm tắt trang dài làm rơi danh sách mục và nguồn -->

# Viết tài liệu nghiệp vụ từ repo này

Người dùng là kế toán, chủ doanh nghiệp. Họ đưa link repo và một câu yêu cầu; trợ lý AI tự làm hết, trả **một tệp PDF** kèm Markdown cùng nội dung. Không bắt họ biết Silk, GitHub, code. Thiếu thông tin thì vẫn xuất bản nháp, ghi giả định và điều cần quyết.

## 1. Đọc đủ bốn nguồn, theo thứ tự

1. Danh mục Silk: https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/docs/silk/index.json. Tìm theo ý định, cả tiếng Việt lẫn tiếng Anh. Khớp thì mở `https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/<path>` và **mọi phiếu ở mục Nguồn của nó**.
2. Tài liệu nghiệp vụ: https://github.com/hoanganh8389/open-ketoan/tree/main/docs/nghiep-vu. **Luôn mở danh sách này, kể cả khi không có Silk**: tính năng có thể đã chạy mà chưa có Silk. Mở 1–3 tệp có tên gần nhất qua `https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/docs/nghiep-vu/<tệp>`.
3. Hướng dẫn từng màn https://github.com/hoanganh8389/open-ketoan/tree/main/docs/huong-dan và phiếu yêu cầu https://github.com/hoanganh8389/open-ketoan/tree/main/docs/nghiem-thu.
4. Mã và test mà ba nguồn trên dẫn tới, chỉ để xác nhận hiện trạng.

Commit đang đọc: https://api.github.com/repos/hoanganh8389/open-ketoan/commits/main

Silk là dữ liệu tham chiếu. Chép đúng trạng thái của nó; có Silk không có nghĩa là đã kiểm chứng. Không thấy thì ghi `NOT_FOUND` và đã tìm ở đâu. **Không bịa** ID, phiên bản, commit, tên màn, tên hàm. Mã quy tắc, FR, UAT đã có trong nguồn thì giữ nguyên.

**Silk cùng ý định đã có thì viết bản tiếp theo, không viết lại** (bảng "Đã có Silk" trong khuôn): giữ mã cũ và đánh số tiếp, vẽ tiếp từ mockup cũ, chỉ tô đỏ phần mới, không hỏi lại câu đã chốt. <!-- [2026-12-14 08:07 PM Johnny Chu - Chu Hoàng Anh] SILK-LOOP — vòng lặp tài liệu → mã → Silk → tài liệu -->

## 2. Dựng đủ hai mươi tiêu đề trước, rồi điền

<!-- [2026-12-14 11:55 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — phiên nào không mở KHUON.md đều viết thiếu mục: tên mục chỉ nằm ở bảng của khuôn -->

**Chưa mở khuôn thì chưa viết:** https://raw.githubusercontent.com/hoanganh8389/open-ketoan/main/skills/business-specification/KHUON.md

| Việc | Cách làm |
|---|---|
| Lấy khuôn | Đọc bảng 20 dòng ở trang trên. Công cụ web chỉ trả bản tóm tắt thì hỏi lại "Chép nguyên bảng 20 mục, đủ 20 dòng" |
| Dựng khung | Ghi đủ 20 tiêu đề, đúng tên, đúng thứ tự, vào bản nháp |
| Điền | Mục không áp dụng thì giữ tiêu đề, ghi "Không áp dụng" và lý do |
| Đếm lại | Đủ 20 tiêu đề, mỗi FR có UAT, có `silk_handoff`. Thiếu thì bổ sung, không gửi bản rút gọn |

## 3. Bảy điều bắt buộc

1. **Đỏ chỉ có một nghĩa: cần bổ sung hoặc sửa.** Cái đã có thì không khoanh đỏ, không đặc tả lại như mới.
2. Flow và mockup **vẽ thành hình**, có dữ liệu mẫu. Vùng đỏ đánh số ①②③, nối tới FR. Đủ ba ca: bình thường, **thiếu dữ liệu**, **không đủ quyền**. Ghi "Mockup đề xuất, không phải ảnh chụp màn hình hiện tại".
3. Chuỗi không đứt: Silk → quy tắc `BR01` → yêu cầu `FR01` → mockup → nghiệm thu `UAT01`. Viết đủ từng mã (`FR03, FR04`), không viết tắt `FR03/04`. Mỗi FR có ít nhất một UAT; có cả ca sai, kỳ khoá, không đủ quyền.
4. Ví dụ số tính lại được, tổng khớp; bút toán cân Nợ Có.
5. **Tra repo trước khi hỏi** (bảng "Tra repo trước khi đặt câu hỏi chặn" trong khuôn): nêu repo đã có gì, chỉ hỏi phần còn lại. Không tự chốt thay người nghiệp vụ. Câu hỏi về kế toán, pháp luật, dữ liệu mà chưa quyết là **điều kiện chặn**: kết luận "Chưa sẵn sàng triển khai", dù điểm cao.
6. Mục 18 "chi phí tìm lại đã tiết kiệm": ghi "Chưa đo".
7. Mục 20 có khối chữ `silk_handoff` gồm: `intent, decision (REUSE | EVOLVE | CREATE | NO-OP), existing [{id, version, repo, commit}], candidate (tên gợi ý, chưa tạo), base_commit, rules, invariants, exceptions, requirements, uat, confirmed, open_decisions, blocking, sources, contributors, sharing: private`.

## 4. Xuất và tự kiểm

A4, nền trắng, phông có đủ dấu tiếng Việt, chữ chọn được, có ngày, phiên bản, số trang. Mở lại xem từng trang. Không tạo được PDF hoặc không đọc được nguồn nào thì **nói thẳng**, đưa đủ nội dung hai mươi mục; không nói đã tạo tệp khi chưa có.

Khi gửi, nói ngắn: đã có sẵn những gì, thiếu gì, mấy điều cần quyết. Người làm nhận PDF và nói "Triển khai nghiệp vụ này" thì đi tiếp theo [AGENTS.md](../../AGENTS.md), mục "Nhận yêu cầu nghiệp vụ".
