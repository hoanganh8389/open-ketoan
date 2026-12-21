---
silk: bizcity_silk_thread@1
id: inventory.opening-stock-import
title: Nhập tồn khởi đầu từ tệp tồn bán lẻ một lần, giữ mã nguồn
intent: Đơn vị mới chuyển từ phần mềm bán hàng khác đưa một tệp tồn (nhóm, mã, mã vạch, tên, giá bán, giá vốn, tồn) vào sổ trong một lần: tạo cây nhóm, mặt hàng, giá bán, phiếu cân tồn và giá vốn đầu kỳ, không cấp lại mã
keywords: [nhập tồn, tồn đầu kỳ, dữ liệu khởi đầu, mã nguồn, opening stock, import, cân tồn, giá vốn đầu kỳ, KiotViet]
version: 0.1.1
language: vi
repo: hoanganh8389/bizcity-open-ketoan
commit: c7742c256e71c0878a15f5f4caf090f03f77ad14
updated: 2026-12-21
origin: native
spec: proposed
implementation: spec-only
verification: none
acceptance: not-recorded
sharing: repo
related: [catalog.item-identity, catalog.combo-identity]
contributors: [gh:H-Joyy]
---

<!-- sinh bằng silk.mjs new; trạng thái để mức thấp nhất, nâng khi có bằng chứng -->

# Silk — Nhập tồn khởi đầu từ tệp tồn bán lẻ một lần, giữ mã nguồn

## Ý định

Đơn vị mới chuyển từ phần mềm bán hàng khác đưa một tệp tồn (nhóm, mã, mã vạch, tên, giá bán, giá vốn, tồn) vào sổ trong một lần: tạo cây nhóm, mặt hàng, giá bán, phiếu cân tồn và giá vốn đầu kỳ, không cấp lại mã

## Quy tắc hiện hành

| ID | Quy tắc | Nguồn |
|---|---|---|
| R01 | Giữ nguyên mã nguồn khi đơn vị chọn bizcity.item.code_rule = free; mặc định segmented giữ luật mã 9 số; màn nhập không tự bật | `docs/dac-ta-nghiep-vu/khong-gian-lam-viec/nt-kho-018-thiet-ke.md` |
| R02 | Cột Loại hàng thành nhóm cấp 1, Nhóm hàng thành nhóm cấp 2 trong cây DM11; không ghi Loại hàng DM20 | `docs/nghiem-thu/kho/NT-KHO-018-nhap-ton-khoi-dau-tep-8-cot.md` |
| R03 | ĐVT, kho, ngày cân tồn, bảng giá do người nhập chọn trên màn; không đoán ngày từ tên tệp; chưa chọn ĐVT thì không ghi | `docs/nghiem-thu/kho/NT-KHO-018-nhap-ton-khoi-dau-tep-8-cot.md` |
| R04 | Tồn âm ghi 0 kèm cảnh báo kiểm kê; giá vốn 0 thì để trống giá vốn đầu kỳ (không ghi 0) và cảnh báo; nhóm dòng giả Chạy Pot bỏ | `docs/nghiem-thu/kho/NT-KHO-018-nhap-ton-khoi-dau-tep-8-cot.md` |
| R05 | Hàng trùng tên lon / thùng gộp thành một mặt hàng nhiều ĐVT, tỉ lệ gợi ý từ giá bán và người nhập xác nhận; tồn, giá vốn quy về ĐVT nhỏ nhất | `docs/nghiem-thu/kho/NT-KHO-018-nhap-ton-khoi-dau-tep-8-cot.md` |
| R06 | Vật tư tiêu hao và hàng ghi là tài sản dưới ngưỡng TSCĐ vào nhóm cố định CCDC / vật tư và kho vật tư, không tính vào tổng hàng hoá | `docs/nghiem-thu/kho/NT-KHO-018-nhap-ton-khoi-dau-tep-8-cot.md` |
| R07 | Ghi qua action có sẵn: core.catalog.import → cân tồn postDocumentIn (mỗi kho một phiếu điều chỉnh) → giá vốn đầu kỳ tháng kế tiếp; nhập lại cả tệp không sinh thêm mặt hàng hay chênh lệch; module không ghi bảng nhân, không viết tài khoản | `docs/nghiem-thu/kho/NT-KHO-018-nhap-ton-khoi-dau-tep-8-cot.md` |

## Màn và mockup

Chưa có mã. Màn sẽ ở module mới nhap-ton-khoi-dau (thư mục modules) theo các bước ở phiếu NT-KHO-018 §4.

## Chưa quyết

- Q1: ngưỡng đưa "nhóm ghi là tài sản" sang CCDC: theo ngưỡng TSCĐ 30 triệu hay luôn hỏi (đề xuất: theo ngưỡng, đổi được).
- Q2: tỉ lệ quy đổi lon / thùng bắt buộc người nhập xác nhận (đề xuất) hay cho ghi theo gợi ý.
- Q3: giá vốn lẻ thập phân giữ 2 chữ số (đề xuất) hay làm tròn đồng.
- Q-MA-1, Q-MA-2: câu hỏi của bản thiết kế quy tắc mã cho chủ dự án (bịt lỗ hổng cùng PR; tên giá trị của khoá).

## Mâu thuẫn chưa giải

- Luật mã 9 số và nhóm cấp 3 đang áp cho mọi đơn vị: chờ chủ dự án duyệt bản thiết kế quy tắc mã và nâng thành ADR (R01 chưa có hiệu lực trước khi duyệt).

## Ghi công

- gh:H-Joyy

## Nguồn

- `docs/dac-ta-nghiep-vu/khong-gian-lam-viec/nt-kho-018-thiet-ke.md`
- `docs/nghiem-thu/kho/NT-KHO-018-nhap-ton-khoi-dau-tep-8-cot.md`
