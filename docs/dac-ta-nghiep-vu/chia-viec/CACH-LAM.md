# Cách làm một việc, cho người và trợ lý AI
<!-- [2026-12-20 07:20 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — cách làm một việc, link giao việc cho từng người -->
<!-- [2026-12-20 07:59 PM Johnny Chu - Chu Hoàng Anh] BIZ-SPEC — báo đang làm trong PR giữ chỗ, tiến độ vào main bằng PR riêng -->

Trang này áp cho cả bốn lane. Trợ lý AI được giao một trang lane thì làm đúng các bước dưới đây, mỗi lần **một việc**.

## Bắt đầu

Làm trong bản clone của [open-ketoan](https://github.com/hoanganh8389/open-ketoan). Chưa có thì clone trước. Có việc dở chưa commit thì hỏi người dùng, không tự xoá.

```bash
git fetch origin --prune
node scripts/moi-truong-dev.mjs --sua                                # lần đầu, và mỗi khi kéo main
node docs/dac-ta-nghiep-vu/chia-viec/scoreboard.mjs --lane <số lane>  # việc làm được ngay, theo thứ tự
node docs/dac-ta-nghiep-vu/chia-viec/scoreboard.mjs --viec <mã việc>  # đề bài: nơi sửa, còn chờ gì, điều kiện đạt
node scripts/nhan-viec.mjs                                           # ai đang giữ tệp nào
```

Hai lệnh `scoreboard.mjs` chạy trên nhánh tách từ `origin/main` mới nhất, vì kế hoạch nằm ở `main`.

## Các bước

1. **Chọn việc đầu tiên** trong danh sách làm được ngay của lane mình. Không lấy việc của lane khác, không lấy việc còn chờ.
2. **Đọc** `AGENTS.md`, đề bài của việc, phần nghiệp vụ và mockup mà trang lane trỏ tới. Mở mã ở cột "Nơi sửa" để xác nhận hiện trạng còn đúng.
3. **Báo người dùng kế hoạch ngắn:** sửa tệp nào, test nào, có chạm thứ dùng chung không. Chờ đồng ý.
4. **Giữ chỗ và báo đang làm:** PR chỉ tài liệu vào `main`, thêm một dòng ở [CLAIMS](../../phases/CLAIMS.md), đổi ô Trạng thái của việc thành 🟡 và chạy `node docs/dac-ta-nghiep-vu/chia-viec/scoreboard.mjs --write`. Chờ merge rồi mới viết mã.
5. **Viết test trước**, tên test có mã ca, ví dụ `it('UAT81 người sau không thấy phiếu dở của người trước', …)`. Chạy và thấy test đỏ đúng lý do.
6. **Viết mã** trong đúng phạm vi đã giữ, tới khi test đạt. <!-- [2026-12-21 08:32 PM Johnny Chu - Chu Hoàng Anh] L1-12 — chủ chốt: test liên quan trước, cả bộ khi cần --> Chạy test liên quan trước: `node scripts/chon-test-hoi-quy.mjs <tệp đổi…>` in danh sách. Chỉ chạy cả bộ khi đụng migration, phân quyền hoặc khi phát hành.
7. **Mở PR mã:** chạy `node scripts/nhan-viec.mjs kiem`, `node tests/conformance/selfcheck.mjs --strict`, `npm run typecheck`. Gộp `origin/main` trước. PR mã vào nhánh mà từng người đang dùng: lane 2 và 4 vào `dev`, lane 1 và 3 vào `main`. Mô tả PR ghi mã việc, ca đạt, phần chưa thử.
8. **Cập nhật tiến độ vào `main`:** ngay khi PR mã đã merge, hoặc khi việc bị chặn hay tạm dừng, mở **PR tài liệu riêng vào `main`** cho cả bốn lane, kể cả khi mã mới ở `dev`. Lấy kết quả test trên nhánh mã, giữ tệp `r.json` ngoài kho:

   ```bash
   npx vitest run <tệp test> --reporter=json --outputFile=<ngoài kho>/r.json   # trên nhánh mã
   git switch -c docs/tien-do-<mã việc> origin/main                            # rồi đổi ô Trạng thái ở trang lane
   node docs/dac-ta-nghiep-vu/chia-viec/scoreboard.mjs --report <ngoài kho>/r.json --write
   ```

   Mô tả PR ghi PR mã, nhánh chứa mã, và nói rõ nếu mã **chưa lên `main`**. Trả dòng CLAIMS trong PR này.

Tên mọi PR của việc (giữ chỗ, mã, tiến độ) **có mã việc**, ví dụ `BL-20`, để [theo dõi tiến độ](THEO-DOI.md) nhận ra. Xong thì quay lại bước 1.

## Dừng và hỏi người dùng khi

- Phạm vi chồng lên dòng "đang làm" của người khác.
- Cần đổi `packages/**`, hợp đồng, cửa nạp, luật định khoản hoặc thêm bảng: ghi yêu cầu cho lane 1, làm phần khác trước.
- Nghiệp vụ chưa chốt (câu hỏi ghi "Chưa chốt" ở mục 19 của tài liệu), hoặc mã thật khác với phần phân tích.
- Muốn bỏ, nới hay viết lại một ca nghiệm thu.

## Không làm

- Không tự merge, không tự duyệt, không bật chính sách đơn vị công nợ (`mapping`).
- Không sửa hay xoá dòng sổ cái, không viết số tài khoản trong mã, không chạy test vào cơ sở dữ liệu của bản cài.
- Không coi prototype là chức năng đã có, không chép mã prototype vào sản phẩm.
- Không ghi ✅ khi ca nghiệm thu chưa đạt. Không sửa tay `SCOREBOARD.md`.
- Không đưa dữ liệu thật vào test, commit, PR: repo công khai.
