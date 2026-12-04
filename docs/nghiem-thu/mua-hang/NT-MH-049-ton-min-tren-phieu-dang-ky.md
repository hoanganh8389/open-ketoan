# NT-MH-049 · Tồn min trên phiếu đăng ký tồn max (kế toán và máy bán)
<!-- [2026-12-04 kiennt] NGHIEM-THU — tạo phiếu. -->

| | |
|---|---|
| Phân hệ | Mua hàng |
| Màn hình | MH17 Phiếu đăng ký tồn max (ghi sang MH16 Tồn max); máy bán: 2 màn Đăng ký max hàng có sẵn / hàng mới |
| Bộ phận yêu cầu | Mua hàng / Kho |
| Ngày tạo | 04/12/2026 |
| Trạng thái | Chờ nghiệm thu |
| Trụ cột / tiêu chí | không |

## 1. Mục đích quản trị
Bảng tồn MH16 đã có cột tồn min nhưng chỉ kế toán sửa tay được; shop không khai được min. Phiếu đăng ký (MH17, cả phiếu lập từ máy bán) thêm ô **Min đề nghị** để shop / kế toán đề nghị min cùng lúc với max; duyệt phiếu thì ghi min vào MH16.
Không thêm cột cơ sở dữ liệu: min đề nghị nằm trong dòng phiếu (JSON), MH16 dùng cột `min_qty` sẵn có.

## 2. Khai báo trước
- Chi nhánh cha 08000, shop 08001 / 08002 (MH15).
- Mặt hàng SUA1 đang có ở 08001: max 16, min 4 (MH16).
- Công thức 08000 (MH18): lệch cho phép duyệt tự động 20%.

## 3. Các bước thao tác
1. MH17 → "+ Phiếu shop đăng ký max" → chọn shop 08001. Bảng có thêm 2 cột **Min hiện tại** (chỉ xem) và **Min đề nghị** (để trống = giữ min hiện tại), đứng trước các cột max.
2. Gõ Max đề nghị / Min đề nghị → Gửi duyệt → Duyệt (ghi max).
3. Phiếu hàng mới: mỗi ô shop có 2 ô nhỏ **min / max** (min bên trái).
4. Máy bán: màn Đăng ký max hàng có sẵn có cột Min hiện tại, Min đề nghị; màn hàng mới có cột "Min <shop>". Chi tiết phiếu và Excel xuất / nhập có thêm cột min. Mọi bảng và tệp Excel: cột min đứng trước cột max.

## 4. Số liệu đầu vào

| Tình huống | Max đề nghị | Min đề nghị |
|---|---|---|
| A — chỉ đổi max | 18 | (trống) |
| B — đổi min | 18 | 6 |
| C — chỉ gửi min | (trống) | 7 |
| D — min sai | 10 | 12 |
| E — hàng mới SUA2 (08001 đang max 6) | 08002: 12 | 08001: 2, 08002: 3 |

## 5. Kết quả mong đợi

**Trên chứng từ / màn hình:**

| Mục | Mong đợi |
|---|---|
| A | Tự duyệt (lệch 12,5% ≤ 20%); MH16 SUA1 08001: max 18, **min 4 giữ nguyên** (trước đây duyệt phiếu xoá min về 0) |
| B | **Không tự duyệt** (đổi min phải có người duyệt); duyệt xong MH16: max 18, min 6 |
| C | Duyệt xong MH16: max 18 giữ nguyên, min 7 |
| D | Lưu phiếu báo "min 12 lớn hơn max 10", không lưu |
| E | Duyệt xong MH16 SUA2: 08001 max 6 (giữ), min 2; 08002 max 12, min 3 |
| Phiếu lập từ máy bán | Phiếu hàng mới từ shop chỉ được ghi max / min của chính shop đó |

**Bút toán:** không có.

**Báo cáo phải thấy:** MH16 Tồn max, cột Tồn min đúng số ở bảng trên; MH18 công thức đặt hàng đọc min mới.

**Sai số làm tròn chấp nhận:** 0.

## 6. Trường hợp lệch chuẩn

| # | Làm thế này | Phần mềm phải |
|---|---|---|
| 1 | Min đề nghị lớn hơn max (max > 0) | Chặn lúc lưu phiếu, báo dòng và số |
| 2 | Min âm / không phải số | Ô đỏ (kế toán) / cảnh báo dòng (máy bán), không gửi |
| 3 | Xoá trắng ô Min đề nghị | Hiểu là giữ min hiện tại, không ghi 0 |
| 4 | Đổi min, phiếu lệch max nhỏ | Vẫn chờ duyệt, không tự duyệt |
| 5 | Nhập Excel chỉ có cột min | Dòng giữ max hiện tại, chỉ đổi min |

## 7. Kết quả chạy
| | |
|---|---|
| Ngày chạy | 04/12/2026 |
| Bản code (commit) | nhánh `feat/nt-mh-ton-min-dang-ky` |
| Kế toán — `ton-max.test.ts` | 30/30 (thêm ca "phiếu đăng ký có min đề nghị") |
| Kế toán — `selfcheck.mjs` | 64 đạt · 10 không đạt — y hệt bản `dev` gốc (nợ có sẵn, không mục mới) |
| Kế toán — `kiem-chuan.sh` | ĐẠT |
| Kế toán — `npm run typecheck` | ĐẠT |
| Kế toán — `npm test` | 3324 đạt · 22 lỗi, đều ngoài phân hệ tồn max: 18 lỗi cũng có trên `dev` gốc; 4 tệp còn lại (định kèm mua hàng, NT-BH-047, NT-DM-001, NT-DM-002) chạy riêng đạt 16/16 — chập chờn khi chạy cả bộ |
| Máy bán (tgs_pos/react) | `npx tsc` sạch, eslint sạch, `npx vitest run` 112 tệp / 1069 ca đạt (thêm ca "min đề nghị") |
