# Sao lưu, khôi phục và nâng cấp bản cài <!-- [2026-11-13 08:39 PM Johnny Chu - Chu Hoàng Anh] PHASE-036 — S036-9: sổ tay sao lưu, kiểm, khôi phục thử, khôi phục thật, nâng cấp -->

Sổ tay cho người vận hành một bản cài chạy bằng Docker Compose (`docker-compose.yml`: service `db`, `db-migrate`, `api`, `web`). Mọi lệnh chạy từ thư mục gốc của bản cài (vd `/www/wwwroot/tgs-ketoan`).

Nguyên tắc: **bản sao lưu chỉ có giá trị khi đã kiểm và khôi phục thử được** (R-BAK-3, `docs/rules/RULE-INFRASTRUCTURE.md`). Trước mỗi lần nâng cấp phải có một bản sao lưu vừa tạo và đã kiểm — `scripts/cap-nhat.sh` tự làm việc này.

## 1. Công cụ

| Lệnh | Làm gì | Chạm CSDL đang chạy? |
|---|---|---|
| `./scripts/sao-luu.sh` | `pg_dump` CSDL `ketoan` ra `backups/ketoan-<ngày-giờ>.sql.gz`, tự kiểm bản vừa tạo; nén thư mục dữ liệu của API ra `backups/tep-<ngày-giờ>.tar.gz` | chỉ đọc |
| `./scripts/sao-luu.sh --kiem <tệp>` | kiểm một bản: tệp có, khác rỗng, `gunzip -t` đọc hết, có đầu và dòng kết thúc của `pg_dump`, có đoạn dữ liệu sổ cái (`COPY public.ledger_entries`), đếm bảng / đoạn dữ liệu | không |
| `./scripts/khoi-phuc-thu.sh <tệp>` | nạp vào CSDL tạm `ketoan_khoi_phuc_thu` trong container `db`, đếm dòng các bảng chính, kiểm Nợ = Có, rồi xoá CSDL tạm | không |
| `./scripts/kiem-khoi-phuc.sh [<tệp> \| --fresh]` | kiểm sâu hơn: nạp vào CSDL tạm, chạy lane diagnostics của bộ kiểm chuẩn (số dư, đảo, chuỗi bằng chứng, trigger…), so số dòng với nguồn, ghi `backups/kiem-khoi-phuc.log` | không |
| `./scripts/sao-luu-goc.sh` | sao lưu gốc cho khôi phục tới một thời điểm (PITR) — cần bật lưu WAL, xem `infrastructure/backup/README.md` | chỉ đọc |
| `./scripts/cap-nhat.sh [--yes]` | nâng cấp: sao lưu → kiểm → in "Sắp đổi gì" → xác nhận → lấy code → dựng lại → chờ API khoẻ; lỗi thì in lệnh lùi | nâng cấp CSDL qua `db-migrate` |

## 2. Lịch sao lưu và giữ bao lâu

Cron hằng đêm (01:30), ghi nhật ký:

```cron
30 1 * * * cd /www/wwwroot/tgs-ketoan && ./scripts/sao-luu.sh >> backups/sao-luu.log 2>&1
0  3 * * 0 cd /www/wwwroot/tgs-ketoan && ./scripts/kiem-khoi-phuc.sh >> backups/kiem-khoi-phuc-cron.log 2>&1
```

- Thư mục: `./backups` (đổi bằng `BACKUP_DIR=/duong/dan`).
- Giữ **14 bản** gần nhất mỗi loại (`ketoan-*.sql.gz`, `tep-*.tar.gz`); đổi bằng `BACKUP_KEEP=30`. Bản cũ hơn bị xoá **chỉ khi** bản mới đã kiểm đạt.
- Bản vừa tạo mà kiểm hỏng: đổi đuôi thành `.sql.gz.hong`, script thoát lỗi, bản cũ giữ nguyên. Cron nên gửi thư / cảnh báo khi mã thoát khác 0 (vd `|| curl …` tới kênh cảnh báo).
- Mỗi tuần một lần chạy `scripts/kiem-khoi-phuc.sh` (dòng thứ hai ở trên) hoặc ít nhất `scripts/khoi-phuc-thu.sh`.

## 3. Chép ra máy khác

Bản sao lưu nằm cùng ổ với CSDL thì mất máy là mất cả hai. Sau sao lưu đêm, chép thư mục `backups/` ra máy / kho khác, vd:

```bash
rsync -a --include='ketoan-*.sql.gz' --include='tep-*.tar.gz' --exclude='*' backups/ backup@may-khac:/kho/ketoan/
# hoặc: rclone copy backups/ kho-s3:ketoan-backups --include 'ketoan-*.sql.gz' --include 'tep-*.tar.gz'
```

Giữ ở máy khác lâu hơn (vd 90 ngày + bản cuối mỗi tháng). Tệp sao lưu chứa toàn bộ sổ sách và danh mục: chép qua kênh mã hoá, giới hạn người đọc.

## 4. Kiểm một bản sao lưu

```bash
./scripts/sao-luu.sh --kiem backups/ketoan-20261113-013000.sql.gz
# ✔ ĐẠT: backups/ketoan-….sql.gz (12M) — 250 bảng, 250 đoạn dữ liệu, có sổ cái
```

Không cần CSDL chạy. Mã thoát khác 0 = bản hỏng (rỗng, nén cắt cụt, không phải `pg_dump`, dừng giữa chừng, thiếu sổ cái). `sao-luu.sh` và `cap-nhat.sh` tự gọi bước này.

## 5. Khôi phục thử

```bash
./scripts/khoi-phuc-thu.sh backups/ketoan-20261113-013000.sql.gz
```

- Nạp vào CSDL tạm `ketoan_khoi_phuc_thu` trong container `db` đang chạy; **từ chối** nếu tên CSDL tạm trùng CSDL đang chạy (`ketoan`) hoặc không chứa `khoi_phuc`.
- In số dòng: `tenants`, `accounting_events`, `ledger_entries`, `ledger_lines`, `partners`, `products`, `items`, `document_attachments` (bảng không có thì ghi "không có bảng").
- Kiểm `ledger_lines`: tổng `debit` = tổng `credit` và không bút toán (`entry_id`) nào lệch.
- Luôn xoá CSDL tạm khi kết thúc, cả khi lỗi giữa chừng. Mã thoát 0 = khôi phục được và sổ cân.

Muốn kiểm sâu (toàn bộ bộ chẩn đoán) thì dùng `scripts/kiem-khoi-phuc.sh`.

## 6. Khôi phục thật (GHI ĐÈ toàn bộ dữ liệu)

<!-- [2026-12-13 08:34 AM Johnny Chu - Chu Hoàng Anh] REL-0.6.0 — khôi phục / lùi bằng --khoi-phuc (diễn tập lùi 0.6.0 → 0.5.0) -->
Dùng `./scripts/sao-luu.sh --khoi-phuc <tệp>`. Lệnh đổi tên CSDL đang chạy thành `ketoan_truoc_khoi_phuc_<giờ>` (không xoá), nạp bản sao lưu vào CSDL `ketoan` **trống** trong một giao dịch, lỗi ở đâu thì dừng và trả lại CSDL cũ, rồi gán lại chủ sở hữu bảng module và hàm đặc quyền. Mọi thứ ghi sau giờ sao lưu không còn trong CSDL mới. Cần đĩa trống ít nhất bằng cỡ CSDL.

**Đừng nạp đè bằng `gunzip … | psql -d ketoan`** (cách ghi trong sổ tay cũ, và còn in ra bởi `cap-nhat.sh` của bản 0.5.0 trở về trước). Khi lùi phiên bản, bảng của bản mới chặn lệnh xoá, `psql` bỏ qua lỗi và vẫn báo thành công, dữ liệu bị **nhân đôi**.
<!-- [2026-12-13 10:53 AM Johnny Chu - Chu Hoàng Anh] REL-0.6.0 — bản sao lưu tự chặn nạp đè -->
Bản sao lưu tạo **từ 0.6.0** tự từ chối khi CSDL đích đã có sổ cái (`TU CHOI: CSDL dang co du lieu…`, chưa đổi gì), kể cả khi gõ lệnh cũ. Bản sao lưu tạo bằng 0.5.0 trở về trước **không** có đoạn chặn này. Lỡ nạp đè và bị nhân đôi thì chạy `--khoi-phuc` với đúng tệp đó: CSDL trở về đúng số dòng và đúng chủ sở hữu.

Danh sách kiểm trước khi khôi phục:

1. Đã chọn đúng tệp (giờ sao lưu trước sự cố) và `./scripts/sao-luu.sh --kiem <tệp>` ĐẠT.
2. Đã chạy `./scripts/khoi-phuc-thu.sh <tệp>` ĐẠT (số dòng hợp lý, sổ cân).
3. Đã sao lưu **trạng thái hiện tại** (`./scripts/sao-luu.sh`) — để còn đường quay lại nếu chọn nhầm bản.
4. Đã báo người dùng ngừng nhập liệu; ghi lại các chứng từ nhập sau giờ sao lưu để nhập lại.
5. Code đang chạy cùng phiên bản (hoặc mới hơn) với lúc sao lưu: lùi code thì `git checkout <commit lúc đó>` trước.

Lệnh:

```bash
docker compose stop api
./scripts/sao-luu.sh --khoi-phuc backups/ketoan-20261113-013000.sql.gz
docker compose start api
# tệp dữ liệu của API (trợ lý, tệp đính kèm, bằng chứng niêm phong) — cùng giờ với bản CSDL:
docker compose exec -T api sh -c 'tar xzf - -C /app/apps/api/data' < backups/tep-20261113-013000.tar.gz
```

Sau khi khôi phục: chạy tự chẩn đoán sổ (GET /api/v1/system/diagnostics, `docs/ops/DIAGNOSTICS.md`), đăng nhập thử, xem bảng cân đối số phát sinh.

### Lần cập nhật đầu tiên sau khi khôi phục <!-- [2026-12-11 07:22 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-14 B5-1 / B5-3: hai dòng báo mới của job db-migrate, viết cho người vận hành -->

Cứ chạy `./scripts/cap-nhat.sh` như mọi lần. **Không cần làm gì thêm.** Trong log (`docker compose logs db-migrate`) có thể thấy hai loại dòng dưới đây. Cả hai đều bình thường:

| Dòng trong log | Nghĩa là | Cần làm gì |
|---|---|---|
| `Module pos: đã tự sửa quyền sở hữu 20 mục về mod_pos_owner (thường gặp sau khi khôi phục bản sao lưu) — không cần làm gì thêm.` | Bản sao lưu không giữ "ai là chủ" của bảng module. Job tự trả lại đúng chủ trước khi nâng cấp module. Trước đây lần cập nhật này dừng với lỗi `permission denied`. | Không |
| `Đơn vị: bỏ qua bước tạo đơn vị "demo" — CSDL đã có đơn vị (…); nâng cấp không tự tạo đơn vị mới.` | `.env` không có `SEED_TENANT_CODE`, hoặc ghi mã khác mã đơn vị đang dùng. Cập nhật không tạo thêm đơn vị nào. | Không. Muốn hết dòng này: sửa `SEED_TENANT_CODE` trong `.env` thành mã đơn vị đang dùng. Muốn thêm đơn vị: màn Quản trị › Đơn vị. |

Job cũng **không tạo lại** tài khoản quản trị ban đầu (`SEED_ADMIN_EMAIL`) cho đơn vị đã có người dùng. Đã đổi email quản trị hay xoá tài khoản đó thì cập nhật không mở lại tài khoản cũ.

## 7. Những gì KHÔNG nằm trong bản sao lưu CSDL

| Thứ | Ở đâu | Cách giữ |
|---|---|---|
| `.env` (mật khẩu CSDL, `JWT_SECRET`, `DB_APP_PASSWORD`, khoá dịch vụ) | gốc bản cài | chép riêng vào kho bí mật; mất `JWT_SECRET` thì mọi phiên đăng nhập hết hạn, mất `DB_APP_PASSWORD` thì đặt lại |
| Bộ dữ liệu gốc của công ty (`SEEDS_DIR`) | thư mục ngoài repo, vd `/srv/bizcity/seeds` | sao lưu riêng thư mục đó (xem `db/seeds/README.md`) |
| Tệp đính kèm chứng từ, bằng chứng niêm phong, dữ liệu trợ lý | ổ `appdata` → `/app/apps/api/data` trong container `api` (`DATA_DIR`, `packages/platform/src/core/documents.ts`) | `sao-luu.sh` nén riêng ra `tep-*.tar.gz` **khi container `api` đang chạy**; CSDL chỉ giữ siêu dữ liệu + sha256 (`document_attachments`) |
| WAL / khôi phục tới thời điểm | ổ `walbackup` (khi bật PITR) | `scripts/sao-luu-goc.sh`, `infrastructure/backup/README.md` |
| Cấu hình cổng vào (nginx, chứng chỉ TLS), cron | máy chủ | chép riêng |

## 8. Nâng cấp bằng `cap-nhat.sh`

```bash
./scripts/cap-nhat.sh          # hỏi xác nhận
./scripts/cap-nhat.sh --yes    # không hỏi (cron / ssh không tty bắt buộc --yes)
```

Các bước:

1. **Sao lưu** (khi `db` đang chạy) rồi `sao-luu.sh --kiem` bản mới nhất — hỏng thì **dừng**, chưa đổi gì.
2. **Sắp đổi gì** (sau `git fetch`, chưa đổi code): số commit mới, migration mới trong `db/migrations` (áp vào CSDL, không tự lùi được), tệp `db/seeds` đổi, `SEEDS_DIR` trong `.env` có đặt không, và **cảnh báo** khi `db/seeds` là bộ giả lập (dòng đầu `"_nguon": "gia-lap"`) mà chưa đặt `SEEDS_DIR`.
3. **Xác nhận** (`c` để tiếp tục). Không có bàn phím mà thiếu `--yes` thì thoát, chưa đổi gì.
4. `git pull --ff-only`, thêm `DB_APP_PASSWORD` vào `.env` nếu bản cài cũ chưa có, `docker compose up -d --build` (job `db-migrate` áp migration trước khi API chạy), chờ API khoẻ tối đa 2 phút.
5. Lỗi ở bước dựng / khởi động / khoẻ: script in nhật ký và **lệnh lùi** đúng commit cũ và đúng tệp vừa sao lưu:

```bash
docker compose stop api
./scripts/sao-luu.sh --khoi-phuc backups/ketoan-<giờ vừa sao lưu>.sql.gz   # TRƯỚC khi đổi mã: bản cũ chưa có --khoi-phuc
git checkout <commit cũ>
docker compose up -d --build
```

Sau khi lùi, bản cài ở trạng thái "HEAD tách" (detached); sửa xong nguyên nhân thì `git checkout main` rồi chạy lại `cap-nhat.sh`.

### Nâng lên đúng một bản phát hành (`nang-len.sh`)
<!-- [2026-12-13 07:49 PM Johnny Chu - Chu Hoàng Anh] REL-0.6.0 — nâng theo thẻ -->

`cap-nhat.sh` chạy `git pull` nên lấy mã mới nhất của nhánh, có thể đi trước bản phát hành. Muốn lên đúng một bản:

```bash
git fetch --tags origin
git show origin/main:scripts/nang-len.sh > /tmp/nang-len.sh
bash /tmp/nang-len.sh v0.6.0
```

Script kiểm điều kiện (tệp sửa tay, `KETOAN_RUNTIME=cu`, `SEEDS_DIR`, bộ giám sát), sao lưu, dựng ảnh khi bản cũ còn chạy, dừng `api`, sao lưu lần nữa rồi bật bản mới. Dựng ảnh hỏng thì tự về mã cũ; lỗi sau đó thì in lệnh lùi.

Bản cài nhiều site (`SITE_MODE=multi`)<!-- [2026-12-13 08:27 PM Johnny Chu - Chu Hoàng Anh] REL-0.6.0-NS — nâng và lùi nhiều site --> được hỗ trợ: script sao lưu thêm database điều khiển và database mẫu, nâng từng site (sao lưu từng site vào `./backups/sites`), và in thêm lệnh đưa database mẫu và từng site về bản trước. Đã diễn tập 0.5.0 → 0.6.0 với hai site, lùi rồi nâng lại (2026-12-13). Chạy đúng các dòng lệnh script in ra, theo thứ tự.

## 9. Rủi ro mất dữ liệu: "Quay về dữ liệu gốc" (TI08)

Nút *Quay về dữ liệu gốc* (màn TI08, nút ở đầu các màn danh mục) chép đè danh mục của đơn vị bằng các tệp trong thư mục dữ liệu gốc. Từ S030-53, `db/seeds` trên repo là **bộ giả lập** cho 11 danh mục định danh / tổ chức / mặt hàng. Bản cài thật chưa đặt `SEEDS_DIR` mà bấm nút này sẽ nạp đối tượng, nhân viên, ngân hàng, chi nhánh, kho, mặt hàng **giả** vào đơn vị thật.

- Đặt `SEEDS_DIR` tới bộ danh mục của công ty, ngoài repo — cách làm ở `db/seeds/README.md`.
- Đặt trong `.env`; `docker-compose.yml` gắn thư mục chỉ đọc vào `api` và `db-migrate` (S036-11) <!-- [2026-11-14 01:47 PM Johnny Chu - Chu Hoàng Anh] PHASE-036 — S036-11: compose truyền SEEDS_DIR -->. Kiểm ở TI08: dải *Đang đọc bộ danh mục của công ty*.
- `cap-nhat.sh` **dừng** trước khi kéo mã nếu `SEEDS_DIR` đặt mà thư mục không có (Docker sẽ tạo thư mục rỗng thay vào) hoặc thiếu tệp so với `db/seeds` của bản mới.
- `cap-nhat.sh` cảnh báo ở bước "Sắp đổi gì" khi chưa đặt `SEEDS_DIR` mà `db/seeds` là bộ giả lập.
- Luôn có bản sao lưu đã kiểm trước khi bấm nút này.

## 10. Xoá Công ty Mẫu <!-- [2026-11-17 09:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-036 — S036-7 B5b (ADR-0034) -->

`./scripts/xoa-cong-ty-mau.sh [mã]` (mặc định `SAMPLE_TENANT_CODE` / `mau`) xoá **cả đơn vị** Công ty Mẫu — chỉ đơn vị `is_sample`; đơn vị thật bị từ chối, không xoá dòng nào. Script sao lưu trước (`sao-luu.sh`), hỏi câu xác nhận `XOA CONG TY MAU <mã>`, xoá trong một giao dịch (cơ chế E3 của RULE-LEDGER), ghi một dòng `backups/xoa-cong-ty-mau.log`. Lấy lại: khôi phục bản sao lưu vừa tạo (§6), hoặc bật `BIZCITY_SAMPLE_ON_DEMAND=1` rồi tạo lại ở Thiết lập nhanh (TI15).

## Máy dev: không sao lưu mỗi lần cập nhật, sao lưu định kỳ, dọn đĩa

<!-- [2026-12-11 04:30 PM Nguyễn Văn Thủy] VD — máy dev dựng lại nhiều lần mỗi ngày: tắt sao lưu theo lượt cập nhật, sao lưu bằng cron, công cụ dọn đĩa (đóng góp) -->

- Tắt sao lưu khi cập nhật (chỉ máy dev / thử nghiệm): thêm `CAP_NHAT_SAO_LUU=0` vào `.env`. Từ đó `./scripts/cap-nhat.sh` (kể cả lượt dựng lại theo yêu cầu HT20) bỏ bước sao lưu. Chạy một lần mà vẫn muốn bỏ: `./scripts/cap-nhat.sh --khong-sao-luu`.
- Sao lưu định kỳ (cron aaPanel, 01:30 hằng đêm, giữ 3 bản): `cd /www/wwwroot/<thu-muc> && BACKUP_KEEP=3 ./scripts/sao-luu.sh >> backups/sao-luu.log 2>&1`
- Sao lưu tay khi cần: `BACKUP_KEEP=3 ./scripts/sao-luu.sh`
- Dọn đĩa: `./scripts/loi/don-dung-luong.sh --xem` (chỉ xem) → `./scripts/loi/don-dung-luong.sh` (giữ 3 bản mới nhất mỗi loại, xoá đệm build / ảnh Docker treo, nhật ký dựng lại cũ). Bản sao lưu từng site (`backups/sites`) không xoá bằng công cụ này.
