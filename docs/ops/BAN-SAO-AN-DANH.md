# Bản sao ẩn danh CSDL — cho cổng diagnostics và diễn tập
<!-- [2026-12-07 11:02 AM Johnny Chu - Chu Hoàng Anh] AN-DANH-CSDL — quy trình bản sao ẩn danh (PHAT-HANH-0.3.0 B-6, RELEASE.md §2 cổng 2) -->

> **Dùng khi:** cần chạy lane diagnostics trên dữ liệu thật (RELEASE.md §2 cổng 2), hoặc diễn tập nâng cấp / chuyển đường chạy (PHASE-045 B5) mà không mang dữ liệu khách ra khỏi nơi lưu.
> **Ai làm:** chủ dự án tự `pg_dump` và nạp bản sao. Script `scripts/an-danh-csdl.mjs` **chỉ** chạy trên CSDL bản sao; script không đọc CSDL thật.

## 1. Các bước

1. **Lấy bản dump** từ bản cài thật (chủ dự án). Dùng định dạng custom:
   `pg_dump -Fc -d <csdl thật> -f ketoan-<ngày>.dump`
2. **Nạp bảng và dữ liệu, CHƯA nạp trigger / RLS / khoá ngoại.** Làm trên một máy chủ PostgreSQL khác, không phải máy chủ đang chạy bản thật. Tên CSDL **phải** chứa `ban_sao` (hoặc `test`):
   ```bash
   createdb ketoan_ban_sao
   pg_restore -d ketoan_ban_sao --section=pre-data --section=data ketoan-<ngày>.dump
   psql -d ketoan_ban_sao -c "ALTER DATABASE ketoan_ban_sao SET timezone = 'Asia/Ho_Chi_Minh'"
   ```
   - `pg_dump` xếp mọi trigger, RLS, policy và khoá ngoại vào pha `post-data`. Script chỉ chạy khi CSDL **chưa có trigger / RLS nào**, nên không phải tắt trigger bảo vệ sổ (R-LEDGER-1; ngoại lệ E3 giữ nguyên). CSDL đang chạy luôn có trigger, nên luôn bị từ chối, kể cả khi tên khớp.
   - **Giữ chủ sở hữu** (không dùng `--no-owner`) <!-- [2026-12-11 07:02 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-14 B5: nạp GIỮ chủ sở hữu (bỏ --no-owner) — B5-1 -->. Schema của module SDK (`mod_<key>`) thuộc vai `mod_<key>_owner`; nạp bằng `--no-owner` thì schema và bảng đổi chủ sang người nạp, migration module tiếp theo (chạy bằng `mod_<key>_owner`) dừng với `permission denied` — B5 gặp đúng lỗi này ([B5-DIEN-TAP](../phases/PHASE-045-UAR-05B-TACH-RUNTIME/B5-DIEN-TAP.md) B5-1). Máy chủ bản sao phải có sẵn các vai (`ketoan_app`, `mod_*_owner`, `mod_*_rw`…): tạo bằng `pg_dumpall --roles-only` từ máy chủ gốc (bỏ dòng mật khẩu), hoặc chạy job db-migrate của bản đang dùng một lần trên CSDL trống cùng máy chủ.
   - `pg_dump` không mang theo `ALTER DATABASE … SET timezone`. Thiếu dòng cuối thì DG-DB-3 báo "TimeZone = UTC", và các ngày hạch toán quanh nửa đêm bị lệch.
3. **Xem trước** những cột sẽ đổi (không sửa gì):
   ```bash
   DATABASE_URL=postgres://<người dùng>@<máy chủ bản sao>/ketoan_ban_sao node scripts/an-danh-csdl.mjs --xem
   ```
4. **Ẩn danh**, dùng người dùng đã nạp ở bước 2:
   ```bash
   DATABASE_URL=postgres://<người dùng>@<máy chủ bản sao>/ketoan_ban_sao node scripts/an-danh-csdl.mjs
   ```
   - Toàn bộ chạy trong **một giao dịch**.
   - Còn sót giá trị gốc thì script **hoàn tác** và in `SÓT <bảng>.<cột>`. Khi đó báo lane R thêm quy tắc rồi chạy lại.
   - Chỉ dùng `--chap-nhan-sot` khi đã tự xem và chắc chỗ báo là trùng ngẫu nhiên.
   - Xong, CSDL được ghi chú "Bản sao ĐÃ ẨN DANH …". Kiểm bằng: `psql -d ketoan_ban_sao -c "\l+ ketoan_ban_sao"`.
5. **Nạp phần còn lại** (trigger, RLS, khoá ngoại, chỉ mục):
   ```bash
   pg_restore -d ketoan_ban_sao --section=post-data ketoan-<ngày>.dump
   ```
   Bước này phải không lỗi. Khoá ngoại được kiểm lại trên dữ liệu đã đổi, nên mã đối tác / MST vẫn phải khớp giữa các bảng.
6. **Chạy cổng 2:**
   ```bash
   node tests/conformance/selfcheck.mjs --lane diagnostics --psql "psql -d ketoan_ban_sao"
   ```
   **Không** chép thư mục dữ liệu (`DATA_DIR/bang-chung`) của bản thật: tệp niêm phong mang dữ liệu gốc. Không có `DATA_DIR` thì DG-EVD-2…5 tự bỏ qua và ghi chú.
7. Ghi kết quả vào hồ sơ phát hành (vd. `PHAT-HANH-0.3.0.md` › cổng 2). **Xoá bản dump** sau khi dùng. Bản sao vẫn là tài liệu nội bộ, không gửi ra ngoài.

## 2. Đổi gì, giữ gì

| Nhóm | Ví dụ cột | Giá trị mới |
|---|---|---|
| Tên đơn vị | `partners.name`, `*.partner_name`, `buyer_name`, `seller_name`, `company_name`, `ten_phap_ly`, `branches.name`, `tenants.name` | `Đơn vị 1A2B3C4D5E` |
| Tên người | `users.full_name`, `contact_name`, `*_by_name`, `actor_name`, `cashier_name` | `Người 9F8E7D6C5B` |
| MST | `tax_code`, `tax_id`, `mst`, `*_tax_code` — chỉ khi đúng dạng 10 số (`-xxx`) hoặc 12 số | 10 / 12 số mới, giữ đuôi `-xxx`; mã thuế suất (`V08`…) giữ nguyên |
| Địa chỉ, SĐT, email, số tài khoản ngân hàng, website | `*address`, `dia_chi`, `phone`, `mobile`, `fax`, `email`, `*account_no`, `website` | dạng tương ứng (`09xxxxxxxx`, `u…@an-danh.invalid`, cùng số chữ số) |
| Chữ tự do | `note`, `*_note`, `description`, `dien_giai`, `reason`, `*_reason` — trừ cột có CHECK (mã liệt kê) | `[ẩn danh]` |
| jsonb | khoá cùng loại (`taxCode`, `partnerName`, `address`, `phone`, `note`…) ở mọi tầng; `name` bên trong `partner` / `customer` / `supplier`… | như trên |
| Token trong cột khác | SĐT / MST / email gốc nằm trong `partners.code` (khách lẻ lấy SĐT làm mã), `partner_code`, `partner_ref`, `created_by`, `object_id`, chuỗi trong jsonb… | đúng giá trị mới của token đó |

**Giữ nguyên:**
- mọi cột không phải chữ: số tiền, số lượng, ngày, id, cờ;
- tài khoản kế toán, mã hàng, mã chứng từ;
- số trong jsonb;
- bảng cấu hình / thư viện: `accounts`, `policy_registry`, `posting_policy_versions`, `print_*`…, danh sách ở `BANG_CAU_HINH`.

**Cách đổi:**
- Cùng một giá trị gốc cho ra cùng một giá trị mới ở mọi bảng, nên khoá và đối chiếu vẫn khớp.
- Giá trị mới tính bằng băm có khoá ngẫu nhiên. Khoá sinh riêng cho mỗi lượt và không được in hay lưu, nên không đảo ngược được.
- Chuỗi băm `audit_logs`: dòng nào vốn đúng thì được tính lại cho đúng sau khi đổi. Dòng vốn sai giữ nguyên sai, để bản sao vẫn phản ánh lỗi thật.

## 3. Giới hạn đã biết

- Chữ tự do trong cột không khớp quy tắc nào (vd. `audit_logs.subject`, tên hàng) có thể còn tên người. Bước dò sót chỉ bắt được **SĐT / MST / email**.
- Bước dò sót không nhận ra:
  - SĐT viết tách (`0912 345 678`) hoặc dạng ngắn 9 số;
  - MST 13 số liền (không có `-`);
  - mã đối tác là SĐT nhưng SĐT đó không có ở cột điện thoại nào.
- Cột hay bảng mới thêm sau này: chạy `--xem` để xem quy tắc có phủ không.

## 4. Đã thử

Thử ngày 2026-12-07 trên bản sao của CSDL test sau một lượt bộ test API (ok-dt-pg, máy cục bộ, KHÔNG phải CI). Bản sao dựng đúng như §1: `pg_dump -Fc`, nạp pre-data + data, chạy script, rồi nạp post-data (không lỗi).

**Phạm vi đổi:**
- 314 cột đổi theo quy tắc;
- 1.004 cột text khác được thay token;
- 139.336 dòng ở 159 bảng;
- 7.562 dòng chuỗi băm được nối lại;
- dò sót: 0;
- chạy hết khoảng 2–3 phút.

**Kết quả `scripts/an-danh-csdl.test.mjs`:**
- mọi cột không phải chữ của mọi bảng giữ nguyên (so md5 từng bảng);
- khoá đối tác, MST hoá đơn và người tạo chứng từ khớp như trước;
- số dòng sai trong chuỗi băm không đổi;
- không còn tên, email hay MST gốc;
- CSDL đã có trigger thì bị từ chối.

**Lane diagnostics:** bản ẩn danh cho kết quả **giống hệt** bản gốc ở cả 61 kiểm, gồm DG-EVD-1 (chuỗi bằng chứng).
