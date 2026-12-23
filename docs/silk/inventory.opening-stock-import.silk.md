---
silk: bizcity_silk_thread@1
id: inventory.opening-stock-import
title: Nhập tồn khởi đầu từ tệp tồn bán lẻ một lần, giữ mã nguồn
intent: Đơn vị mới chuyển từ phần mềm bán hàng khác đưa một tệp tồn (nhóm, mã, mã vạch, tên, giá bán, giá vốn, tồn) vào sổ trong một lần: tạo cây nhóm, mặt hàng, giá bán, phiếu cân tồn và giá vốn đầu kỳ, không cấp lại mã
keywords: [nhập tồn, tồn đầu kỳ, dữ liệu khởi đầu, mã nguồn, opening stock, import, cân tồn, giá vốn đầu kỳ, KiotViet]
version: 0.5.0
language: vi
repo: hoanganh8389/bizcity-open-ketoan
commit: 46af592329138ff03fb66d12a23edcddeb0a1fc4
updated: 2026-12-22
origin: native
spec: proposed
implementation: implemented
verification: reported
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
| R04 | Tồn âm mặc định ghi 0 kèm cảnh báo kiểm kê, người nhập sửa được tồn ghi từng dòng (số ≥ 0); dòng sửa tay ghi vào diễn giải phiếu cân tồn dạng "mã: tồn tệp → tồn ghi" (tối đa 500 ký tự); giá vốn 0 thì để trống giá vốn đầu kỳ (không ghi 0) và cảnh báo; nhóm dòng giả Chạy Pot bỏ | `docs/nghiem-thu/kho/NT-KHO-018-nhap-ton-khoi-dau-tep-8-cot.md` |
| R05 | Hàng trùng tên lon / thùng gộp thành một mặt hàng nhiều ĐVT, người nhập xác nhận tỉ lệ (gợi ý từ tồn hai dòng, không khớp thì từ giá bán); tệp ghi cùng một lượng tồn ở mọi ĐVT nên tồn, giá vốn lấy theo dòng ĐVT nhỏ, không cộng dòng ĐVT lớn; tồn dòng lớn không khớp tồn nhỏ chia tỉ lệ thì cảnh báo, không chặn | `docs/nghiem-thu/kho/NT-KHO-018-nhap-ton-khoi-dau-tep-8-cot.md` |
| R06 | Vật tư tiêu hao và hàng ghi là tài sản dưới ngưỡng TSCĐ vào nhóm cố định CCDC / vật tư và kho vật tư, không tính vào tổng hàng hoá | `docs/nghiem-thu/kho/NT-KHO-018-nhap-ton-khoi-dau-tep-8-cot.md` |
| R07 | Ghi qua action có sẵn: core.catalog.import → cân tồn postDocumentIn (mỗi kho một phiếu điều chỉnh) → giá vốn đầu kỳ tháng kế tiếp; nhập lại cả tệp không sinh thêm mặt hàng hay chênh lệch; module không ghi bảng nhân, không viết tài khoản | `docs/nghiem-thu/kho/NT-KHO-018-nhap-ton-khoi-dau-tep-8-cot.md` |
| R08 | Cột ĐVT bán (tuỳ chọn) của tệp được đọc và chuẩn hoá theo danh mục ĐVT; người nhập vẫn đổi được. Màn có thẻ Lịch sử nhập liệt kê phiếu cân tồn đã ghi (docKey khoi-dau:can-ton:*), mở được chứng từ | `docs/huong-dan/nhap-ton-khoi-dau.md` |

## Màn và mockup

- Màn TI17 Nhập tồn khởi đầu: module nhap-ton-khoi-dau (modules/nhap-ton-khoi-dau/web/screens/NhapTonPage.tsx), logic thuần ở web/lib/nhap-ton.ts. Đã có mã: đọc tệp 8 cột, ngày / kho / bảng giá / ĐVT, quyết cặp trùng tên, ghi nhóm → mặt hàng → cân tồn, nút giá vốn đầu kỳ. Bố cục MH11 bằng ui-kit (ThanhDanhSach, bộ lọc, chọn dòng đặt ĐVT / Nhập vào hàng loạt, thẻ Mặt hàng / Gộp ĐVT / Ghi vào sổ / Lịch sử nhập); cột ĐVT bán, tồn ghi sửa tay (R04, R08).
- Quy tắc mã theo đơn vị (R01): apps/api/src/modules/catalog/sku-rule.ts (codeRuleOf), GET /api/v1/catalog/code-rule, form mặt hàng.
- Test: modules/nhap-ton-khoi-dau/test/nhap-ton.test.ts (R02–R06, R08), apps/api/test/nt-kho-018-quy-tac-ma.test.ts (R01), apps/api/test/nt-kho-018-nhap-ton-khoi-dau.test.ts (R07).

## Quyết định

- Q1 (21/12/2026): hàng ghi là tài sản có giá vốn dưới ngưỡng TSCĐ 30 triệu vào CCDC; người nhập đổi được từng dòng.
- Q2 (21/12/2026): tỉ lệ quy đổi lon / thùng bắt buộc người nhập xác nhận; chưa xác nhận thì không gộp.
- Q3 (21/12/2026): giá vốn lẻ giữ 2 chữ số thập phân.
- Q-MA-1 (21/12/2026): bịt lỗ hổng mã tiền tố trong cùng PR mã.
- Q-MA-2 (21/12/2026): khoá bizcity.item.code_rule nhận segmented | free, mặc định segmented.
- Q5 (22/12/2026): UAT phát hiện cặp gộp bị gấp đôi tồn; tồn hai dòng của cặp là cùng một lượng (69 thùng = 1656 lon), lấy theo dòng ĐVT nhỏ.
- Q4 (22/12/2026): tồn ghi sửa tay được; vết sửa ghi ở diễn giải phiếu cân tồn (một diễn giải mỗi phiếu, API chưa có diễn giải theo dòng); màn có thẻ lịch sử nhập.

## Chưa quyết

- Không còn câu nghiệp vụ mở.

## Mâu thuẫn chưa giải

- Luật mã 9 số và nhóm cấp 3 đang áp cho mọi đơn vị: Võ Hoàng báo hướng chế độ mã free đã được duyệt; bản thiết kế chờ chủ dự án nâng thành ADR.

## Ghi công

- gh:H-Joyy

## Nguồn

- `docs/dac-ta-nghiep-vu/khong-gian-lam-viec/nt-kho-018-thiet-ke.md`
- `docs/huong-dan/nhap-ton-khoi-dau.md`
- `docs/nghiem-thu/kho/NT-KHO-018-nhap-ton-khoi-dau-tep-8-cot.md`
