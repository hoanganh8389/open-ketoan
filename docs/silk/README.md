# Silk Thread — thí điểm (Golden Case 1)

<!-- [2026-12-13 05:05 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — Silk nháp trích từ tài liệu và mã hiện hữu (Golden Case 1); chưa được người nghiệp vụ duyệt. -->

Mỗi tệp `<id>.silk.md` là một sợi liên kết của một năng lực nghiệp vụ: ý định, quy tắc hiện hành, mã, test, bằng chứng, nghiệm thu. Sợi **dẫn** tới nguồn, không thay phiếu nghiệm thu hay luật. Chuẩn (nháp): [bizcity_silk_thread@1](https://github.com/hoanganh8389/bizcity-platform/blob/main/docs/standard/BIZCITY-SILK-THREAD-v1.md).

<!-- [2026-12-13 10:15 PM Johnny Chu - Chu Hoàng Anh] MAT-11 — trạng thái thư viện và cách Native Silk chạy -->
Trạng thái: **nháp, chưa người nghiệp vụ nào duyệt**; tám sợi đã vào Bizcity Open Library (xem [CONSENT.md](CONSENT.md)).

Anh em **không phải viết sợi**: agent tự làm theo mục 6 của khối chung trong `AGENTS.md`, commit sợi cùng PR nghiệp vụ và ghi công theo người chỉ đạo phiên. Thấy sợi ghi sai thì nói với agent như sửa nghiệp vụ bình thường.

```bash
node ../bizcity-platform/tools/silk.mjs find "điều chuyển hàng" --repo .
node ../bizcity-platform/tools/silk.mjs stale --repo .
node ../bizcity-platform/tools/silk.mjs check --repo .
```

<!-- [2026-12-31 11:56 PM Johnny Chu - Chu Hoàng Anh] README-OWNER-FIRST — khối số liệu Silk chuyển từ README gốc sang đây -->

<!-- bizcity:silk-value:start -->
## Nghiệp vụ và Silk Thread

Tri thức nghiệp vụ của repo được lập chỉ mục theo Silk ID: quy tắc, mã, test, bằng chứng.

| Chỉ số | Số |
|---|---:|
| Silk ID đã lập chỉ mục | 28 |
| Đã hiện thực (khai theo nguồn) | 7 |
| Hiện thực một phần | 19 |
| Mới có đặc tả | 2 |
| Có báo cáo kiểm thử (tài liệu ghi) | 9 |
| Kiểm chứng bằng run_id | 2 |
| Đã nghiệm thu | 0 |
| Đã giải quyết (kiểm chứng + nghiệm thu) | 0 |

| Nhóm | Số |
|---|---:|
| accounting | 5 |
| cash | 2 |
| catalog | 2 |
| hr | 1 |
| inventory | 8 |
| loyalty | 1 |
| pricing | 1 |
| purchasing | 1 |
| sales | 6 |
| trust | 1 |

[Danh mục đầy đủ](README.md) · [Index cho máy](index.json)

**Hiệu quả:** chưa đo. Không suy ra tiết kiệm token hay chi phí từ số sợi.
<!-- bizcity:silk-value:end -->
