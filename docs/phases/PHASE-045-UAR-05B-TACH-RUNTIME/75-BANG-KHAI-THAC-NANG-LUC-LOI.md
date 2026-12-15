# PHASE-045 / 046 — Bảng khai thác năng lực lõi (W0 của chỉ đạo 74)
<!-- [2026-12-11 11:59 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — chỉ đạo 74: W0 rebaseline + bảng khai thác năng lực lõi (đo lại, không dùng số cũ) -->

**Người đọc:** chủ dự án, các phiên đang giữ việc PHASE-045 / 046.
**Nguồn chỉ đạo:** [74](74-CHI-DAO-KHAI-THAC-NANG-LUC-LOI.md) (bản nguyên văn 11/12). Tài liệu này **không mở phase mới, không đặt mã việc mới**: mỗi dòng trỏ về mã `S045-*` / `S046-*` / `AT-*` đang có.
**Đo trên:** open-ketoan `dev` `2fdee05f`, `main` sau #1441 (cả hai ghim lõi **0.8.0-beta.20**); open-silk `main` `d9a8cba3` (ứng viên beta.21, chưa phát hành lúc viết).

## 1. Số đo lại (không lấy từ tài liệu cũ)

| Chỉ số | Mốc | Đo 11/12 | Ghi chú |
|---|---:|---:|---|
| LOC app (`scripts/do-app-mong.mjs`, bảng `phan-loai.json`) | 120 443 (08/12) | **122 461** | đích nghiệm thu ≤ 88 089, tối ưu 80 000 |
| Tỷ lệ đạt phần giảm (120 443 − LOC) / (120 443 − 80 000) | — | **−5,0 %** | LOC đang **tăng** 2 018 dòng so với mốc — chưa có tiến độ giảm |
| Không phải nghiệp vụ (L + L? + C + T + G) | — | 68 016 | trong đó C (trùng lõi) 31 704: web 21 470, gói 7 983, api 2 251 |
| Chưa phân loại (?) | — | 1 435 | api 88, gói 1 347 — phải phân loại trước khi so tiếp |
| Trust lõi (thước 0.7-draft, ứng viên beta.21) | 97,0 (beta.20) | 95,4 | T09 đỏ lại: 1 nợ mới ở `module-db.ts` (L-206); blocker T01 có từ beta.14 |
| UAR (ma trận `50-NGHIEM-THU`) | 31 / 35 | chưa đo lại | AT-26, AT-27, AT-29, AT-32 còn mở |

## 2. Bốn chiều theo trụ cột

Trạng thái: ✅ đạt có bằng chứng · ◐ một phần · ✗ chưa · ? chưa xác minh (không tính là đạt).

| Trụ cột | Lõi sẵn | App dùng trên đường chạy thật | Hết bản trùng | Kiểm đủ | Bằng chứng / còn thiếu | Việc |
|---|---|---|---|---|---|---|
| UAR runtime | ✅ | ◐ `start` / Docker dùng UAR; còn `start:cu`, bộ test gọi `buildApp` | ✗ `main.ts` giữ làm đường lùi | ✗ B4a lượt 4 FAIL (ghi nguyên), G4 mở | B4-PARITY; phiên khác giữ B6-3 (`feat/s045-15-b6-3-test-uar`) và B4d | S045-13, S045-15, AT-27 |
| UIF (loại vật phẩm, vòng đời) | ✅ | ◐ 8 loại khai, 6 hồ sơ; 4 chỗ tài sản ghi thẳng trạng thái | ✗ 4 nợ thật | ◐ 27 / 27 test nhóm; AT-29 chưa đo T01…T14 | [72](72-DOI-CHIEU-SO-NO-UIF.md) | S045-25 (U1…U6), AT-29 |
| Item Serial | ✅ lõi 0025 | ◐ K2 / K3 (#1350) | ? | ◐ | K4 / K5 chưa làm | ADR-0017 |
| Chứng từ (Document) | ✅ | ? | ? | ? | `tru-cot.json` là đánh giá tháng 11 — **phải kiểm kê lại từng loại chứng từ**, không dùng làm kết luận | tài liệu 66, S046-10 |
| Đăng nhập, người dùng, vai, SSO | ✅ | ✅ đăng nhập / người dùng / vai / SSO qua lõi (#1195, #1203, #1210, #1231, #1435) | ◐ khuôn cũ `/login`, `/wp-sso` còn một bản kèm `Deprecation`; `modules/access` chưa gỡ phần chung | ◐ 21 / 21 test liên quan, cả hai đường; chưa có bộ âm chéo phạm vi đầy đủ | lõi 0023 chờ 0013 + 0017; màn web chờ S046-9 | S045-23, S046-5 |
| Cài đặt, thông báo, khoá API | ✅ (`impact` / phạm vi / nhóm có từ beta.18, open-silk #608) | ◐ 5a khoá API, 5b thông báo | ◐ | ◐ | **5c hết chờ lõi** từ khi app ghim beta.20 — chưa ai làm | S046-5c |
| Web Shell (PageHeader, DataGrid, form, lọc, điều hướng) | ✅ (#490…#500, #603 trong beta.18) | ◐ 9a, 9h | ✗ web C 21 470 dòng | ? | **9b / 9c / 9d hết chờ lõi** (#593, #594 đã phát hành) — chưa ai làm | S046-9b…9g |
| Khai báo màn (UI Views) | ? | ? | ? | ? | chưa xác minh lõi có gì ngoài registry / slot hiện hữu — kiểm trước khi đề xuất | chỉ đạo 74 §9.1, §9.3 |
| Module SDK, sự kiện, đồng bộ | ✅ | ◐ outbox / event runtime chạy cùng lõi (#1103) | ? | ◐ B4c-3 outbox; đồng bộ liên ứng dụng chưa đo | | S045-6 / 7 / 17 / 22, S046-12…16 |
| Bộ kiểm chuẩn (conformance) | ✅ #643 | ✅ #1442 | ✅ bỏ 3 tệp lib (−110 dòng) | ✅ 100 / 100 check y hệt trước / sau | | S046-6 ✅ |
| CLI | ✅ lệnh app cắm qua `bizcity.cli` | ✗ | ✗ | ✗ | chờ đổi tên gói | S046-7, S046-17 |
| Triển khai, sao lưu, khôi phục | ◐ sao lưu / kiểm / kiểm khôi phục (#656, **chưa phát hành**); chưa có cập nhật, PITR, giám sát | ✗ app còn ~1 900 dòng script riêng | ✗ | ◐ lõi 14 / 14 test | [DOT-3C](../PHASE-046-APP-MONG/DOT-3C.md) 4 lát; AT-32 cần Open-Setup | S046-8, AT-32 |
| Đảo chủ 26 bảng, ModuleDef | — | ✗ | ✗ | ✗ | **sau G6** theo phụ thuộc đã chốt | S046-10 |

## 3. Đường găng và ai đang giữ

1. **G4 / AT-27** (S045-13 B4a–d) và **B6-3** (S045-15): đang có phiên khác giữ chỗ — không làm chồng. B6-4 chỉ sau G4 + cửa sổ lùi.
2. Việc độc lập, hết chờ, chưa ai giữ — làm song song được mà không chạm vùng parity:
   - **S046-8 lát 3c-2** (vỏ sao lưu gọi lõi) — ngay sau khi lõi phát hành bản có #656.
   - **S046-5c** (cài đặt theo lõi) và **S046-9b / 9c / 9d** (PageHeader, DataGrid, form) — lõi đã có từ beta.18, app đã ghim beta.20.
   - **Kiểm kê lại trụ Chứng từ** (cập nhật `tru-cot.json` theo bằng chứng) — chỉ đọc + test, không đổi đường ghi.
3. Cần chủ việc nghiệp vụ: 4 nợ UIF ở tài sản (U1…U6), K4 / K5 — đụng nghiệp vụ kế toán (theo phân công: nhóm nghiệp vụ).

## 4. Điều chưa biết (không suy ra đạt)

- Trụ Chứng từ và "Views" chưa có số đo hiện hành.
- 1 435 dòng chưa phân loại.
- Bộ test API đầy đủ trên `dev` + beta.20 chưa chạy xong; các ca đỏ đã thấy đều đạt khi chạy riêng, trừ NT-BH-005 đỏ sẵn từ NT-BH-110.
- Hiệu năng (khởi động / p95 / RSS) chưa đo lại.
