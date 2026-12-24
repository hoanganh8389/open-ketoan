# G0 · Nền đo — biên nhận lane 1

<!-- [2026-12-24 10:20 AM Johnny Chu - Chu Hoàng Anh] G0 — biên nhận nền đo theo ERP10K lane 1 P0.1: CI, ghim lõi, chữ ký, diễn tập migration, nền test -->

Tài liệu ghi **bằng chứng**, không phải kế hoạch. Mỗi dòng có lệnh chạy lại được. Trạng thái dùng: `ĐẠT` · `KHÔNG ĐẠT` · `BLOCKED` · `LOCAL_ONLY` (chỉ chạy trên máy, chưa có CI) · `CHƯA CHẠY`. Không dòng nào được đổi `BLOCKED` / `CHƯA CHẠY` thành `ĐẠT`.

## Kết luận 24/12/2026

**G0 = BLOCKED** (CI không chạy được). Phần đo được trên máy đều `ĐẠT`, ghi `LOCAL_ONLY`. Không mở cổng G0 cho tới khi CI chạy xanh trên cùng SHA.

| Mục | Kết quả | Bằng chứng |
|---|---|---|
| CI / Conformance trên main | **BLOCKED** — job không khởi chạy | §1 |
| 7 gói `@bizcity/*` cùng một bản, khớp bản kê đã ký | ĐẠT · LOCAL_ONLY | §2 |
| Chữ ký bản phát hành 0.9.11 | ĐẠT (VERIFIED, hoanganh8389) · LOCAL_ONLY | §2 |
| Diễn tập migration lõi 0.9.11 trên app main | ĐẠT (273 tệp) · LOCAL_ONLY | §3 |
| Sao lưu / khôi phục, rollback | CHƯA CHẠY | §5 |
| Nền test toàn bộ trên lõi 0.9.11 | LOCAL_ONLY — có tệp đỏ sẵn | §4 |

## 1. CI

- main `99e1c49a` (24/12): run `51498523255` (ci), `51498523244` (conformance), `51498523287` (Bảng việc). main `10f73fe5`: run `51498688297`, `51498688242`, `51498688176` — cùng kết luận `failure`.
- Mọi job "failure" có **0 bước** và **không có runner**; các job sau ghi `skipped`. Chú thích GitHub của job: *"The job was not started because your account is locked due to a billing issue."*
- Kết luận: lỗi **hạ tầng / tài khoản**, không phải lỗi kiểm chuẩn, kiểu hay migration. Không suy ra mã đạt hay hỏng từ các run này.
- Lệnh đọc lại: `gh run list --commit <sha>` rồi `gh api repos/hoanganh8389/open-ketoan/actions/runs/<id>/jobs --jq '.jobs[]|.name+" "+.conclusion+" steps="+(.steps|length|tostring)'`.
- Gỡ: chủ xử lý thanh toán GitHub; sau đó chạy lại CI trên cùng SHA và ghi run_id vào đây.

## 2. Ghim lõi và chữ ký

App main `10f73fe5` ghim 7 gói `@bizcity/*` vào tài sản phát hành **v0.9.11** (tag trỏ commit `0ac30307`, #2489).

```text
node scripts/kiem-ghim-loi.mjs --ban-ke <thư mục tải bản v0.9.11>
→ ĐẠT — lõi v0.9.11, 7 gói
```

Công cụ (`scripts/kiem-ghim-loi.mjs`, thêm ở lượt này) kiểm: mọi ghim trỏ tarball phát hành và cùng một bản; `package-lock.json` cùng bản, cùng địa chỉ; gói đã cài trong `node_modules` cùng bản; `integrity` của lock = bản kê phát hành; băm lại từng tệp `.tgz` (sha256, sha512, số byte) khớp bản kê. Kiểm âm: sửa một byte của `bizcity-server-0.9.11.tgz` ⇒ `KHÔNG ĐẠT — 1 mục`, nêu đúng tệp.

Chữ ký bản kê: `node tools/kiem-ban-phat-hanh.mjs <thư mục>` (open-silk) ⇒ *manifest, SHA256SUMS, SBOM, package.json trong tgz, biên nhận migration app — ĐẠT · chữ ký VERIFIED (hoanganh8389)*.

## 3. Diễn tập migration

```text
TEST_DATABASE_URL=<Postgres test, có quyền CREATE DATABASE> \
node tools/migration-app-tren-ung-vien.mjs --app <repo open-ketoan> --ref origin/main --tgz <thư mục 8 gói 0.9.11> --work <thư mục tạm>
```

Biên nhận `opensilk_migration_app_receipt@1` (24/12 03:20 UTC): app `10f73fe54131`, `result: ĐẠT`, `applied: 273`, kèm sha256 của 8 gói: catalog `869d6b2e`, cli `f435032a`, contracts `c3c89a6b`, module-sdk `87a81213`, platform `eaa7a37a`, server `a19e2567`, testing `97de7a4c`, web-shell `da39374d` — trùng bản kê đã ký.

Lưu ý: trường `coreCommit` của biên nhận ghi commit **nơi công cụ đang đứng** (`31f5d835`), không phải commit của gói (`0ac30307` theo bản kê). Ràng buộc thật là sha256 của gói. Lỗi nhỏ này thuộc open-silk, lane 1 sửa ở PR riêng.

## 4. Nền test toàn bộ (container, ba phần, Postgres riêng mỗi phần, `DB_SET_ROLE=ketoan_app` như CI)

| Lượt | App | Lõi | Tệp hỏng |
|---|---|---|---|
| c911 (22/12) | main `426c3e8c` | 0.9.9 | 89 |
| c911b (23/12) | main `426c3e8c` + nâng lõi | 0.9.11 | 90 (hai tệp thêm hỏng sẵn trên cả hai bản khi chạy riêng, nghi phụ thuộc ngày) |
| bl03 (23/12) | nhánh BL-03 trên main `5a171041` | 0.9.11 | 89 |

Ba tệp **mới đỏ trên main** giữa `426c3e8c` và `5a171041` (đo trên image của chính `5a171041`, không do BL-03):

| Tệp | Lỗi | Commit đưa vào (tác giả) |
|---|---|---|
| `apps/api/test/pos-chot-ngay.test.ts` | `permission denied for schema mod_pos` khi test đọc thẳng bảng module dưới vai `ketoan_app` | `64eb4aad4` POS ghi sổ sau chốt ngày (Nguyễn Văn Thủy) |
| `apps/api/test/sdk-modules.contract.test.ts` | `pos.chot-ngay.detail` gọi không tham số trả 400 (C-4: GET không tham số phải 200) | `64eb4aad4` (như trên) |
| `apps/api/test/kich-ban.test.ts` | đọc tệp menu của màn dev (apps/web/src/phan-he/dev/menu.ts) đã bị xoá | `e786e55cd` Phân quyền một nơi (Nguyễn Văn Thủy) |

Danh sách đầy đủ ~89 tệp đỏ sẵn là nợ có từ trước; không quy về một PR. Khi CI chạy lại được, CI là nguồn chuẩn thay bảng này.

## 5. Chưa làm

- Sao lưu → khôi phục → chạy lại migration trên bản khôi phục; rollback ghim về 0.9.9: **CHƯA CHẠY**.
- Bản lõi tối ưu 10K (0.9.12): đang đo Trust, chưa phát hành; khi phát hành chạy lại §2–§3 với gói mới, không ghim `main` hay gói lẫn bản.
