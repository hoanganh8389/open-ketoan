# NT-KHO-010 · Phiếu nhập / xuất kho lập ở Kho: Ghi = chờ duyệt, Duyệt mới ghi sổ
<!-- [2026-12-08 kiennt] NGHIEM-THU — tạo phiếu; người dùng chốt 4 điểm 08/12/2026 (§5). (đóng góp) -->

| | |
|---|---|
| Phân hệ | Kho — module `apps/api/src/phan-he/kho` (không sửa lõi, không migration) |
| Màn hình | KHO08 Phiếu nhập kho · KHO09 Phiếu xuất kho (phiếu lập thẳng ở Kho: `kho:nk:*`, `kho:xk:*`, gồm cả "Xuất dùng từ phiếu nhập" ở Mua hàng) |
| Bộ phận yêu cầu | Phòng kế toán |
| Ngày tạo | 08/12/2026 |
| Trạng thái | Chờ nghiệm thu |

## 1. Hiện trạng
- Phiếu nhập / xuất kho lập ở Kho: bấm **Ghi là ghi sổ ngay** (bút toán + tồn kho), không có bước duyệt.
- Huỷ: bút toán đảo, gỡ tồn — làm được cả khi đã ghi sổ.
- Phiếu sinh từ chứng từ khác (mua, bán, chuyển kho, kiểm kê) **không đổi** — trạng thái theo chứng từ gốc.

## 2. Mục đích quản trị
Phiếu Kho lập phải có người thứ hai (kế toán) kiểm rồi mới vào sổ: tránh hàng thừa / huỷ hàng / xuất dùng ghi sổ ngay mà không ai xem.

## 3. Luồng mới

| Trạng thái | Tồn kho | Bút toán | Ai làm gì |
|---|---|---|---|
| **Chờ duyệt** (sau khi bấm Ghi) | Chưa đổi | Chưa có | Người có quyền lập / huỷ: **Sửa**, **Huỷ**. Người được cấp quyền duyệt: **Duyệt** |
| **Đã ghi sổ** (sau Duyệt) | Đã tăng / giảm | Có | Người có quyền duyệt: **Bỏ duyệt** (đảo bút toán, gỡ tồn, phiếu về Chờ duyệt) |
| **Đã huỷ** | — | — | Chỉ huỷ được ở Chờ duyệt (đã ghi sổ thì Bỏ duyệt trước) |

- Quyền mới `kho:adjustment-approve` — Duyệt / Bỏ duyệt phiếu nhập, xuất kho lập ở Kho. Chỉ người **được cấp quyền** mới duyệt (không xét ai lập); chủ sở hữu toàn quyền — tự lập tự duyệt được.
- Duyệt phiếu xuất: kiểm tồn lại tại lúc duyệt (tồn có thể đã đổi từ lúc lập).
- Phiếu nhập trước – mua sau (NHAP-CHO-MUA): chứng từ mua chỉ lấy được từ phiếu nhập **đã duyệt**; phiếu đã có chứng từ mua thì không Bỏ duyệt được (bỏ duyệt chứng từ mua trước) — như luật huỷ hiện nay.
- Danh sách KHO08 / KHO09 hiện cả phiếu Chờ duyệt (chip trạng thái "Chờ duyệt"); dòng hàng của phiếu chờ đọc từ nội dung phiếu (chưa có sổ kho, chưa truy vết lô).

## 4. Kết quả mong đợi

| Ca | Mong đợi |
|---|---|
| Lập phiếu nhập 10 hộp, bấm Ghi | Phiếu NK… "Chờ duyệt"; tồn không đổi; không có bút toán |
| Người lập mở phiếu chờ: Sửa SL 10 → 12, Ghi | Cùng số phiếu, nội dung mới; vẫn Chờ duyệt |
| Người không được cấp quyền duyệt bấm Duyệt | Nút mờ; API chặn 403 |
| Chủ sở hữu lập rồi tự Duyệt | Được — "Đã ghi sổ" |
| Kế toán (có quyền duyệt) Duyệt | "Đã ghi sổ"; tồn +12; Nợ TK kho / Có TK đối ứng |
| Bấm Huỷ phiếu đã ghi sổ | Bị chặn: "Bỏ duyệt trước" |
| Kế toán Bỏ duyệt | Bút toán đảo; tồn −12; phiếu về Chờ duyệt; sửa / huỷ được |
| Huỷ phiếu chờ | "Đã huỷ"; không có bút toán đảo (chưa ghi gì) |
| Phiếu xuất chờ duyệt, tồn đã bị xuất hết trước lúc duyệt | Duyệt bị chặn: "Xuất quá tồn" |
| Phiếu NHAP-CHO-MUA chờ duyệt → Lập chứng từ mua | Bị chặn: duyệt phiếu nhập trước |

**Bút toán:** không đổi so với hiện nay (Nợ TK kho / Có TK đối ứng theo lý do hoặc TK chọn trên phiếu) — chỉ dời thời điểm ghi sang lúc Duyệt.

## 5. Chốt của người dùng (08/12/2026)
1. Tồn kho đổi **chỉ khi Duyệt**.
2. Quyền duyệt riêng. *(Sửa 08/12/2026 theo người dùng: bỏ luật "không tự duyệt" — ai được cấp quyền thì duyệt; chủ sở hữu toàn quyền.)*
3. Chờ duyệt: người lập **Sửa và Huỷ**.
4. Đã duyệt: **Bỏ duyệt** rồi mới sửa / huỷ.

## 6. Lưu ý / rủi ro
- Phiếu chờ duyệt là chứng từ "chờ định khoản" của lõi → cũng hiện ở trạm ACC14 và định khoản được ở đó (ngoài quyền kho:adjustment-approve). Đề xuất về sau: trạm ACC14 bỏ qua phiếu `kho:nk / kho:xk` (cần sửa lõi — phiếu riêng).
- Phiếu đã ghi sổ trước khi có phiếu này giữ nguyên "Đã ghi sổ".
- Người duyệt / bỏ duyệt ghi ở nhật ký bằng chứng của thao tác (phân hệ không ghi thẳng bảng sự việc của lõi).

## 7. Kết quả chạy
Đã làm (08/12/2026):
- API `apps/api/src/phan-he/kho/phieu-kho.ts`: lập / sửa (`sua: true`, cùng khoá, giữ số) → chờ duyệt; `POST /api/v1/kho/phieu-nhap|phieu-xuat/duyet`, `/bo-duyet` (quyền `kho:adjustment-approve`, không có quyền → 403; chủ sở hữu tự duyệt được); huỷ phiếu đã ghi sổ → 409 "bỏ duyệt trước"; duyệt phiếu xuất kiểm tồn lại; chi tiết phiếu chờ đọc dòng từ nội dung phiếu.
- Mua hàng `nhap-truoc.ts`: chỉ phiếu nhập NHAP-CHO-MUA đã duyệt mới vào danh sách chờ / lập được chứng từ mua.
- Giao diện KHO08 / KHO09: trạng thái + chip "Chờ duyệt"; nút Duyệt (mờ khi không có quyền), Sửa, Huỷ phiếu khi chờ; bỏ nút Đóng ở chân hộp (đã có nút X); Bỏ duyệt khi đã ghi sổ; Lập chứng từ mua chỉ khi đã ghi sổ. Màn Xuất dùng từ phiếu nhập ghi chú phiếu chờ duyệt.
- KHO09: sửa phiếu xuất chờ duyệt giữ chứng từ cha (xuất dùng từ phiếu nhập); phiếu xuất chờ duyệt không hiện "Chưa định giá" / giá trị 0 (giá vốn có khi duyệt); xem phiếu hiện Diễn giải.

Kiểm:
- `apps/api/test/phieu-kho.test.ts` (9 ca, gồm mọi ca ở §4) + `muc-dich-dong`, `authz-manifest`, `module-manifests`, `phan-quyen-module`: ĐẠT (CSDL test riêng `ketoan_test_nt010b`).
- Toàn bộ test API: 14 hỏng / 3549 qua — đều là nợ sẵn ngoài phạm vi (kiểm chuẩn, xoay log docker, sao lưu site, thư viện sử dụng, phan-he chỉ bật Mua hàng — hỏng cả với action kho cũ).
- `bash scripts/kiem-chuan.sh`: ĐẠT. `node tests/conformance/selfcheck.mjs`: 8 không đạt = đúng nợ sẵn của main, không mục mới. Typecheck api + web: sạch.
