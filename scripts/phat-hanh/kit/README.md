# Open-Kế Toán {{BAN}} — bộ cài

Bộ cài không chứa mã nguồn. Máy chỉ cần Docker (Docker Engine kèm plugin `docker compose`) và `curl`.

## Tệp phát hành

Tải mọi tệp của Release `v{{BAN}}` về **cùng một thư mục**:

| Tệp | Là gì |
|---|---|
| `open-ketoan-{{BAN}}.tar.gz` | bộ cài này |
| `open-ketoan-api-{{BAN}}.image.tar.gz`, `open-ketoan-web-{{BAN}}.image.tar.gz` | ảnh Docker |
| `release-manifest.json` | phiên bản, commit nguồn, ảnh (image ID), migration, băm từng tệp |
| `sbom.cdx.json` | danh sách phần mềm (CycloneDX) |
| `SHA256SUMS` | băm của mọi tệp trên |

## Cài mới

```bash
tar xzf open-ketoan-{{BAN}}.tar.gz
cd open-ketoan-{{BAN}}
DRY_RUN=1 ./cai-dat.sh     # chỉ kiểm, chưa đổi gì
./cai-dat.sh
```

`cai-dat.sh` làm lần lượt:

1. Kiểm băm `SHA256SUMS`.
2. Nạp ảnh Docker.
3. Tạo `.env` với mật khẩu ngẫu nhiên.
4. Chạy `docker compose up -d`.
5. Chờ ứng dụng sẵn sàng.

Nếu máy đã có dữ liệu, script dừng và không cài đè.

Muốn đổi cổng hay tên dự án compose thì đặt biến khi chạy lần đầu, ví dụ: `WEB_PORT=8090 COMPOSE_PROJECT_NAME=ketoan-a ./cai-dat.sh`.

## Lên bản mới

Tải các tệp của bản mới vào một thư mục khác, ví dụ `../v-moi`, rồi chạy trong thư mục đang cài:

```bash
DRY_RUN=1 ./nang-cap.sh ../v-moi   # in bản cũ → mới, migration mới; chưa đổi gì
./nang-cap.sh ../v-moi
```

`nang-cap.sh` làm lần lượt:

1. Kiểm băm gói mới.
2. Từ chối nếu gói mới là bản cũ hơn bản đang chạy.
3. **Sao lưu bắt buộc** vào `backups/`. Sao lưu hỏng thì dừng.
4. Nạp ảnh mới.
5. Thay compose và các script, giữ nguyên `.env`.
6. Chạy `docker compose up -d`; job `db-migrate` chạy migration.
7. Chờ ứng dụng sẵn sàng.

Nếu bản mới không lên, script in cách lùi: compose cũ giữ ở `docker-compose.yml.<bản cũ>`, kèm tên tệp sao lưu vừa tạo.

## Sao lưu

Chạy `./scripts/sao-luu.sh`. Cách khôi phục ghi ở đầu tệp đó.
