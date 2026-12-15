<!-- [2026-12-14 12:08 AM Johnny Chu - Chu Hoàng Anh] REL-0.6.1 — kết quả bộ test đầy đủ trên rc.1 -->
# REL-0.6.1 — bộ test đầy đủ trên v0.6.1-rc.1

Commit `67c57b006`, lõi open-silk 0.8.0. 540 tệp chia 14 mẻ, mỗi mẻ một CSDL sạch. Mẻ 1–3 chạy tuần tự; mẻ 4–14 chạy song song 4 luồng, mỗi luồng một PostgreSQL và một bản mã riêng.

Nâng cấp từ v0.6.0: **đạt**.

Đã chạy đủ 14/14 mẻ. Trong lượt đầu (mẻ 4–14 song song): 540 tệp, 3865 ca đạt, 3 ca đỏ, 64 ca bỏ qua.

| Mẻ | Xong lúc | Tệp | Ca đạt | Ca đỏ | Bỏ qua | Tệp đỏ |
|---|---|---|---|---|---|---|
| 1 | 22:39:00 | 40/40 | 339 | 0 | 1 | — |
| 2 | 22:52:53 | 40/40 | 261 | 0 | 0 | — |
| 3 | 23:08:23 | 40/40 | 250 | 0 | 0 | — |
| 5 | 23:30:43 | 40/40 | 322 | 0 | 2 | — |
| 4 | 23:32:20 | 40/40 | 267 | 1 | 11 | hang-viec.test.ts |
| 6 | 23:32:22 | 40/40 | 329 | 0 | 0 | — |
| 7 | 23:37:16 | 40/40 | 293 | 1 | 0 | mua-hang.test.ts |
| 10 | 23:47:23 | 40/40 | 225 | 0 | 0 | — |
| 9 | 23:50:00 | 40/40 | 228 | 0 | 0 | — |
| 8 | 23:53:43 | 40/40 | 297 | 0 | 1 | — |
| 11 | 23:56:28 | 40/40 | 326 | 0 | 0 | — |
| 14 | 00:04:10 | 20/20 | 183 | 0 | 0 | — |
| 13 | 00:08:00 | 40/40 | 250 | 0 | 5 | uar-g4-site.test.ts |
| 12 | 00:08:50 | 40/40 | 295 | 1 | 44 | setup-cai-moi-cong-ty-mau.test.ts, 8 tệp site-*.test.ts |

## Chạy lại tuần tự

| Phạm vi | Tệp | Ca đạt | Ca đỏ | Bỏ qua |
|---|---|---|---|---|
| Từng tệp đỏ, chạy riêng | đạt hết | — | 0 | — |
| Nguyên mẻ 12 | 40/40 | 340 | 0 | 0 |
| Nguyên mẻ 13 | 40/40 | 259 | 0 | 1 |

`hang-viec` và `mua-hang` đỏ do quá giờ. Mẻ 12 và `uar-g4-site` đỏ vì migration 0229 lỗi thiếu `item_serials`: chỉ thấy khi chạy song song, **nguyên nhân chưa rõ**, theo dõi ở issue #1675.

Đã phát hành v0.6.1 (7e652a00b). Chưa thử trên dữ liệu thật.
