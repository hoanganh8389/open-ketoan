# ERP10K · Kiểm toán độ trưởng thành · 24/12/2026

<!-- [2026-12-24 11:47 AM Johnny Chu - Chu Hoàng Anh] ERP10K — kiểm toán độc lập độ trưởng thành ERP 12 trụ, scoreboard lane, G0–G6, Silk / Failure Ledger, ma trận chính sách Store Day chờ chủ chốt -->

Báo cáo kiểm toán độc lập. Chỉ research, không sửa mã, không đổi gate, không đổi điểm chính thức. Mọi số liệu đo lại tại các SHA dưới đây. Không dùng lại số của bản tham chiếu khi chưa kiểm.

## Snapshot đo

| Thành phần | SHA / phiên bản | Lúc (+0700) | Ghi chú |
|---|---|---|---|
| open-ketoan `main` | `497e8234f8749105e01023bde0d932b6cb3cccfa` | 24/12 11:27 | #2589 (L1-C12) là commit cuối |
| open-ketoan `dev` | `287479ca58524aa77ef4e34f5789ff040ae2adc7` | 24/12 10:53 | main có 36 commit dev chưa có; dev có 52 commit main chưa có |
| Lõi app đang ghim | open-silk **0.9.11** (tag → `0ac30307`) | — | 7 gói `@bizcity/*` + testing, cả main lẫn dev |
| open-silk `main` | `135c06959f336ade60da3bed6fe395eeb008bac2` | 24/12 10:44 | đi trước tag v0.9.12 13 commit |
| open-silk tag **v0.9.12** | `beb339116ca79297e598b895519e24e61fab9ce2` | 24/12 10:39 | release công bố 03:43Z, 12 tài sản |
| Trust core | 98,4 / 100 tại `31f5d835` (commit chuẩn bị 0.9.12, tổ tiên của tag) | 24/12 10:26 | node v24, máy cục bộ ⇒ **LOCAL_ONLY** |
| bizcity-platform `main` | `45b4fde` | 22/12 20:37 | thư viện mới bắt kịp lõi 0.9.9 |
| open-ba `main` | `56c97ce` | 22/12 13:44 | một commit khởi tạo 0.1.0 |
| Lượt test kiểm toán | vitest JSON, CSDL Postgres 16 tạm (tmpfs), lõi 0.9.11 | 24/12 11:32 | app `497e8234f`; 14 tệp API + 3 tệp thuần `modules/pos` |

Nhãn dùng trong báo cáo: **VERIFIED** (có bằng chứng tái lập được trên đúng SHA / phiên bản) · **PARTIAL** · **LOCAL_ONLY** (chỉ chạy trên máy, chưa có CI) · **BLOCKED** · **FAILED** · **UNKNOWN**.

---

## 1. Executive Summary

1. **ERP Retail Maturity (rubric ERP10K §5, 12 trụ × mức 0–5): 33/60 = 55,0 / 100**, tăng 1,7 so với baseline 32/60 = 53,3. Chỉ R05 Dòng tiền lên một mức (2 → 3) nhờ BL-03 và BL-07 có luồng thật và test API xanh. Còn xa đích 48/60 và điều kiện "từng trụ ≥ 4". Chưa trụ nào đạt mức 4. **Overall: NOT READY.**
2. **Scoreboard bốn lane có ca xanh sai (P0).** UAT43 (BL-18) ghi ĐẠT, nhưng tệp test có **2 ca `it.fails` mang mã UAT43** mà không gắn `[lỗ còn]`. Vitest báo `it.fails` là `passed`, và `scoreboard.mjs` dòng 54 tính `passed` là đạt. Lượt chạy kiểm toán xác nhận cả hai ca vẫn còn lỗi sau khi BL-03 đã merge. Sửa riêng lỗi này thì lane 3 giảm từ 84,7 xuống **82,6**.
3. **Bảng test báo "115/115 passed", nhưng có 6 ca là expected failure** (2 BL-18, 1 H4 tự duyệt, 3 UAT49). Không ca nào trong 6 ca này là nghiệp vụ đã nghiệm thu.
4. **Bằng chứng không ghi SHA, không ghi phiên bản lõi.** Lịch sử scoreboard chỉ có `{luc, diem, ket_qua}`. 12 ca lane 1 đạt bằng test lõi **0.9.9**, trong khi app đã ghim 0.9.11. 7 ca được tính đạt chỉ nhờ test thuần, không qua API / CSDL. Nếu áp đủ luật STALE và luật "test thuần không phải UAT tích hợp" thì điểm lane là **40,6 / 69,3 / 82,6 / 47,2**. Đây là điểm kiểm toán, **không thay điểm chính thức**.
5. **G0 BLOCKED (hạ tầng).** Mọi job CI của open-ketoan và workflow `release` v0.9.12 của open-silk đều không khởi chạy. Annotation: *"account is locked due to a billing issue"*. Không kết luận đạt hay hỏng từ các run này. Gói 0.9.12 có checksum khớp và chữ ký VERIFIED (kiểm cục bộ). Nhưng bản kê **không kèm biên nhận migration app**, và việc nâng open-ketoan 0.9.11 → 0.9.12 **chưa diễn tập**. Sao lưu / khôi phục / rollback: **chưa chạy**.
6. **G1 PARTIAL.** BL-03 · D10 đã đổi thành test thường; lượt kiểm toán chạy 11/11 xanh (LOCAL_ONLY). BL-18 còn hai lỗ: chưa có luật định khoản phí QR, và bill trùng theo `reference` chưa được gộp theo `collectionId`. BL-08 mới đo ở cấp cửa hàng, chưa tới cấp quầy × ca × phương thức thanh toán.
7. **G2 PARTIAL.** Mã H2 (phiên làm việc lõi) **chỉ có ở dev**. App khai **0 action gắn ghế** (`seat: 'required' | 'optional'`), dù lõi đã có từ WSF-1. H4 (L4-C01, người lập tự duyệt) vẫn còn lỗi.
8. **G3 chưa bắt đầu ở runtime.** Store Day có mô hình và hợp đồng (29 test thuần xanh), nhưng U30-01…16 và L1-C18…26 đều chưa có ca API nào. Ma trận chính sách chờ chủ dự án chốt: mục 8.1 (21 dòng, 7 xung đột giữa POS và BL-30).
9. **Vòng One Silk ↔ Failure Ledger hở ở bốn mắt xích.**
   - Silk của BL-03 không có trong `docs/silk/index.json` và không được nâng phiên bản khi BL-03 merge.
   - D10 (ghi tiền hai lần, lỗi tiền P0 thật) không có mục nào trong Failure Ledger.
   - Bảng tăng trưởng FL tự sinh dừng ở 20/12; liên kết ca ↔ FL là 0/181.
   - Không có property test nào ở cả hai repo.

---

## 2. So sánh với 23/12

| Chỉ số | 23/12 (bản ERP10K) | 24/12 (đo lại) | Δ | Trạng thái bằng chứng |
|---|---|---|---|---|
| Lane 1 / 2 / 3 / 4 (chính thức) | 92 / 89,3 / 22 / 54,1 | **95,1** / 89,3 / **84,7** / 54,1 | +3,1 / 0 / +62,7 / 0 | sinh tự động; bằng chứng không có SHA |
| Bản tham chiếu đề bài (lane 1) | — | ghi 93,2 | — | đã cũ: L1-C12 nạp lúc 11:21 ⇒ 95,1 |
| Ca đạt / đỏ / chưa chạy | 43 / 2 / 48 | 63 / 2 / 28 | +20 / 0 / −20 | 1 ca đạt là xanh sai (UAT43) |
| ERP Maturity | 32/60 = 53,3 | 33/60 = **55,0** | +1,7 | rubric ERP10K §5 giữ nguyên |
| Lõi ghim | 0.9.11 | 0.9.11 (0.9.12 đã tag, chưa ghim) | — | VERIFIED |
| Trust core | 98,4 (lượt 0.9.11) | 98,4 (lượt `31f5d835`) | 0 | LOCAL_ONLY |
| CI | failure, chưa rõ nguyên nhân | **BLOCKED**: tài khoản bị khoá thanh toán | nguyên nhân đã xác định | VERIFIED (annotation) |
| BL-03 | mở, D10 đỏ | merge #2362; D10 11/11 xanh | đóng lỗ D10 ở cửa nạp | LOCAL_ONLY |
| H2 | #2520 vào dev | vẫn chỉ ở dev | 0 | VERIFIED |
| Silk app (`index.json`) | 25 | 25 (26 tệp, 1 tệp lệch index) | 0 | VERIFIED |
| Failure Ledger lõi (mã L-*) | 215 | 216 | +1 (L-238) | VERIFIED |

**Lane 3 tăng 22 → 84,7 trong 6 giờ.** Mức tăng này đến từ một lượt test duy nhất chạy lúc 05:36 trên nhánh `feat/erp-khung-viec`, rồi nạp vào scoreboard. Mã và test đã lên main (#2555, #2561), và lượt kiểm toán tái lập được phần lớn số đó. Tuy nhiên:
- lượt 05:36 không có run_id hay SHA để đối chiếu;
- UAT43 trong lượt đó là xanh sai (mục 4).

---

## 3. Scoreboard 12 trụ cột ERP Retail

Rubric (ERP10K-MASTER §5, giữ nguyên để so được theo thời gian):
- Mức 0: chưa có bằng chứng.
- Mức 1: có đặc tả.
- Mức 2: có code một phần.
- Mức 3: có luồng và test thành phần.
- Mức 4: UAT end-to-end trên bản tích hợp, bằng chứng khớp SHA / phiên bản, nghiệp vụ đã duyệt.
- Mức 5: thử tải + pilot / production được duyệt, phục hồi có bằng chứng.

Điểm = 100 × tổng mức / 60. Một trụ P0 đỏ thì overall NOT READY. UNKNOWN không tính PASS.

Thang bằng chứng năm bậc của đề bài, ghi ở cột "Bậc": ① có đặc tả · ② có code và contract · ③ có test mô hình / unit · ④ có test API + CSDL thật · ⑤ có bằng chứng vận hành / quy mô / hồi quy.

| Trụ | 23/12 | 24/12 | Δ | Bậc cao nhất có thật | Bằng chứng chính | Khoảng cách tới mức 4 | Việc tiếp · lane |
|---|---:|---:|---:|---|---|---|---|
| R01 Danh mục, giá, promo | 3 | 3 | 0 | ④ (NT-BH-022/025/026 API) | NT-DM-030 chỉ ở dev; NT-DM-031/032 là PR mở #2579 #2583 | giá / khuyến mại theo ngày × cửa hàng chưa có UAT E2E trên main; regression NT-BH-133 chưa thấy | đưa NT-DM-030…032 lên main kèm UAT · L3/L1 |
| R02 POS & bán hàng | 3 | 3 | 0 | ④ (`nt-bh-004…029`) | `modules/pos/api/ghi-so.ts`; SEC-08 chỉ ở dev | bán / trả / huỷ / offline / replay → ca → ngày → sổ chưa có UAT xuyên tuyến; Store Day chưa nối | G3 · L3/L2/L1 |
| R03 Mua & NCC | 3 | 3 | 0 | ④ LOCAL_ONLY | BL-09 UAT38–40 API xanh (lượt 05:36) | chưa có biên bản nghiệp vụ; bằng chứng không có SHA | người nghiệp vụ duyệt + ghi run_id · L3 |
| R04 Kho / logistics | 3 | 3 | 0 | ④ | BL-06 UAT46/48, BL-13 L3-C02 API xanh; **UAT49 ĐỎ**; **H4 (L4-C01) vẫn `it.fails`** (kiểm toán chạy lại) | SoD tự duyệt và gửi trùng mã khác nội dung còn mở | lõi từ chối cùng khoá khác nội dung (L-233) · L1; BL-04 · L4 |
| R05 Dòng tiền / sao kê | **2** | **3** | **+1** | ④ LOCAL_ONLY | BL-03 #2362 merge 11:13, `bl-03-…test.ts` 11/11 xanh; BL-07 UAT41/42 xanh; BL-18 3 ca thường xanh | BL-18: 2 lỗ (phí QR chưa định khoản, bill trùng theo `reference`); L1-13 / L1-C14 chưa chốt | L1-13 hợp đồng + luật phí QR · L1; sửa ca BL-18 · L3 |
| R06 Accounting & tài chính | 3 | 3 | 0 | ④ | một cửa nạp: `postDocumentIn` / `ctx.ledger.submit` 18 tệp, `eventStore` 11 tệp; BL-03 sửa ở cửa nạp, đúng One Kernel | chưa có UAT E2E khoá kỳ / điều chỉnh / giá vốn trên bản tích hợp có SHA | gom lượt test E2E có run_id · L1 |
| R07 Tổ chức / quyền | 3 | 3 | 0 | ③ (ca L1 dựa trên test lõi 0.9.9) | L1-C01…C09 đạt bằng **lõi 0.9.9**, app ghim 0.9.11; **0 action gắn ghế**; BL-15/16 chưa chạy; L4-C01 đỏ | cây tổ chức có ngày hiệu lực, ghế đúng nơi, SoD | chạy lại ca lõi ở 0.9.11/0.9.12; khai `seat:` · L1; BL-15/16/04 · L4 |
| R08 Nội bộ / hợp nhất | 3 | 3 | 0 | ④ | BL-02, S048-20 / L3-01, BL-10 (API), BL-11 / BL-12 UAT56–62 (API + thuần) | chưa có biên bản nghiệp vụ, chưa có SHA | biên bản kế toán trưởng · L3/L4 |
| R09 Workspace / accountability | 3 | 3 | 0 | ④ | BL-25 UAT64/65/77–79 API xanh (kiểm toán chạy lại 12/12) | H2 chỉ ở dev; 0 action gắn ghế; UI reuse 24,9 % (dev); G2 chưa qua | H2 lên main; one-seat-per-write · L2/L1 |
| R10 Retail Sales Audit / Store Day | 2 | 2 | 0 | ③ (chỉ mô hình) | `store-day.ts` + `contract.ts`; 24 + 5 test thuần xanh; U30 API 0/16 | chưa nối luồng thật; hai cơ chế (POS `ghi-so.ts` và BL-30) chưa hội tụ; chính sách chờ chủ | G3 · L1/L3/L2/L4 |
| R11 Control Center / ngoại lệ | 2 | 2 | 0 | ③ | BL-14 UAT21–24 **chỉ test thuần web**; BL-08 cấp cửa hàng; BL-05 chưa bắt đầu | vòng đời ngoại lệ; độ đủ ở cấp quầy × ca × phương thức | BL-05, BL-08 chi tiết · L4 |
| R12 Scale / Trust / Silk | 2 | 2 | 0 | ③ | Trust core 98,4 LOCAL_ONLY; CI BLOCKED; BL-08 hàm thuần 10.000 cửa hàng; SCALE-10K có trong 0.9.12 nhưng chưa ghim | không có bài tải ở app; liên kết FL 0/181 | G5 · L1 + tất cả |
| **Tổng** | **32/60 = 53,3** | **33/60 = 55,0** | **+1,7** | | | đích 48/60, từng trụ ≥ 4 | |

**Không nâng mức cho các phần sau:**
- R03, R08: có UAT API xanh, nhưng mức 4 đòi bằng chứng khớp SHA và nghiệp vụ duyệt.
- R09: G2 chưa qua.
- R12: điểm Trust là điểm của lõi, không phải ERP.

---

## 4. Scoreboard lane: chính thức và kiểm toán độc lập

### 4.1 Điểm

| Lane | Chính thức (sinh tự động, 11:21) | A · sửa xanh sai `it.fails` | C · A + bỏ ca chỉ có test thuần | B · C + bỏ ca dựa trên lõi 0.9.9 (STALE) |
|---|---:|---:|---:|---:|
| 1 · hoanganh8389 | 95,1 | 95,1 | 95,1 | **40,6** |
| 2 · H-Joyy | 89,3 | 89,3 | **69,3** | 69,3 |
| 3 · Thuy2k | 84,7 | **82,6** | 82,6 | 82,6 |
| 4 · TrongKien125 | 54,1 | 54,1 | **47,2** | 47,2 |

**Cách tính.** Chạy chính `scoreboard.mjs` của `497e8234f` trên bản sao (`git archive`), với dòng lịch sử cuối đã sửa:
- **A**: UAT43 = ĐỎ.
- **C**: thêm bỏ UAT21, 23, 34, 67, 69, 72, 81 (không tệp chứa mã ca nào chạm API / CSDL).
- **B**: thêm bỏ 12 ca `lõi open-silk v0.9.9`.

Không sửa tệp trên repo. Bản sao tái lập đúng điểm chính thức trước khi sửa.

**Đọc bảng:**
- Phương án **A là điểm trung thực tối thiểu**, nên áp ngay sau khi sửa bộ sinh.
- **B** không có nghĩa lane 1 làm kém. Nó cho thấy 12 ca của lane 1 cần chạy lại test lõi ở bản đang ghim. Việc này rẻ, chạy `--junit` ở 0.9.11 hoặc 0.9.12 là xong.

### 4.2 Phân loại 62 ca đang ghi ĐẠT (trước sửa)

| Loại bằng chứng | Số ca | Ca |
|---|---:|---|
| API + CSDL thật | 28 | UAT30, 33, 38–48, 50–55, 60, 61, 64, 65, 77–79, L3-C01, L3-C02 (trong đó UAT43 có 2 `it.fails`) |
| Hỗn hợp API + thuần | 15 | UAT22, 24, 56–59, 62, 63, 66, 68, 70, 71, 80, 82, L2-C02 |
| **Chỉ test thuần** | 7 | UAT21, 23, 34, 67, 69, 72, 81 |
| Test lõi open-silk **0.9.9** (app ghim 0.9.11) | 12 | L1-C01…C09, C11, C13, C15 |

Ghi chú về các ca hỗn hợp:
- Năm ca (UAT63, 68, 70, 71, 82) có `it.skipIf` theo năng lực lõi (`LOI_CO_DRAFT`, `LOI_CO_GIO`). Ở lõi 0.9.11 các ca này chạy thật: lượt kiểm toán ghi 7/7 và 8/8 xanh.
- Bộ sinh xử lý đúng khi có ca bị skip một phần (tính ĐỎ). Nhưng khi mọi test của một ca đều bị skip, bộ sinh giữ kết quả cũ (mục 4.3, lỗ G5).

### 4.3 Lỗ của bộ sinh `docs/dac-ta-nghiep-vu/chia-viec/scoreboard.mjs`

| # | Lỗ | Dòng | Hậu quả thật | Đề xuất sửa (trong bộ sinh, không sửa tay điểm) |
|---|---|---|---|---|
| G1 | `ok: a.status === 'passed'`; `it.fails` cũng ra `passed` | 54 | UAT43 xanh sai | Đọc mã nguồn tệp test: mọi `(it\|test).fails(` có mã ca ⇒ ca ĐỎ. Bộ sinh thoát lỗi nếu gặp `it.fails` mang mã ca mà thiếu `[lỗ còn]`. Ứng viên thứ hai: reporter riêng ghi `task.fails`. |
| G2 | Lịch sử không có SHA, nhánh, bản lõi, run_id, môi trường | 51, 64 | Không phân biệt được lượt chạy trên nhánh tính năng với main; không áp được STALE | Thêm `{repo_sha, branch, dirty, core_version, run_id, env}` vào mỗi `ket_qua`. Từ chối báo cáo của SHA không phải tổ tiên của `main`. |
| G3 | Chỉ lưu tên tệp (basename) | 54 | `bl-14-trung-tam-kiem-soat.test.ts` có cả bản API lẫn bản thuần ⇒ bảng ghi như có API, thực ra UAT21 chỉ ở bản thuần | Lưu đường dẫn đầy đủ |
| G4 | Không phân loại tích hợp / thuần | 64 | 7 ca đạt bằng test thuần | Ca UAT phải có ≥ 1 test mang mã ca chạy qua API / CSDL. Nếu không: ghi "MÔ HÌNH", không tính ĐẠT. |
| G5 | Mọi test của ca bị skip ⇒ giữ kết quả cũ | 64 (`if (chay.length)`) | Ca có thể xanh mãi dù không còn chạy | Toàn bộ skip ⇒ CHƯA CHẠY |
| G6 | Ca lõi (`--junit`) không kiểm bản lõi đang ghim | 56–62 | 12 ca dựa trên 0.9.9 | `--nguon` phải khớp phiên bản trong `package.json`; lệch thì STALE |
| G7 | Không có STALE_EVIDENCE theo tệp trong phạm vi việc | — | Đã đề xuất ở TRUONG-THANH-ERP §3, chưa làm | Tệp trong phạm vi việc đổi sau SHA bằng chứng ⇒ CHƯA CHẠY |
| G8 | Không phát hiện test không có assertion | — | Chưa thấy trường hợp thật | `expect.hasAssertions()` trong `apps/api/test/setup.ts` cho test có mã ca |

Phép kiểm cùng loại ở `tests/conformance/checks/flow/scoreboard.lib.mjs` (PHASE-028) **đã xử lý `it_fails` đúng** (dòng 68), vì mỗi ca khai rõ `it_fails`. Bộ sinh lane có thể dùng lại logic đó, không cần viết bộ thứ hai.

Người sửa đề xuất: lane 1 (L1-15 hoặc việc mới, cần chủ duyệt thứ tự). Đây là "luật lớp / phép kiểm chặn" theo RULE-FLOW §3, nên cần **PR tài liệu chốt thiết kế trước PR mã**.

---

## 5. Framework Adoption

Đếm trên `main` `497e8234f` bằng `git grep`. Đếm tệp, không đếm dòng. Không gồm tệp test.

| Framework | Năng lực lõi | Dùng ở app | Đánh giá | Trạng thái |
|---|---|---|---|---|
| Workspace: Seat | `seat: 'required'\|'optional'` trên action (WSF-1), header `x-bizcity-seat` | **0 action khai `seat:`** (main và dev); web dùng header 0 tệp (main), 3 tệp (dev, H2) | Một ghế mỗi lần ghi **chưa áp dụng**; G2 không qua được | FAILED (so với tiêu chí G2) |
| Workspace: Desk / Source | `defineDesk`, `defineWorkspaceSource` | 1 và 2 tệp (`ban-lam-viec.ts` dùng `openWorkspace`, `requireSeatOf`) | BL-25 đúng hướng Core First | PARTIAL |
| Workspace: Work Queue / Duty | `core.task.*`, `core.duty.*` | `core.duty` 1 tệp; hàng việc qua `queue.routes.ts` của app | phần hàng việc vẫn là mã app | PARTIAL |
| Workspace: Draft | `core.draft.*` | 5 tệp | BL-24 dùng lõi | VERIFIED (LOCAL) |
| Daily Close / Store Day | chưa có trong lõi | `modules/pos/api/ghi-so.ts` (chốt ngày POS) + `dong-ngay/store-day.ts` (mô hình BL-30) | **hai cơ chế** trong app, chưa hội tụ (ERP10K cấm dựng cái thứ ba) | PARTIAL |
| Coverage | lõi có bài học L-235 | app chưa thấy | — | UNKNOWN |
| UIF / View (đo S047-52, dev, LOCAL_ONLY) | `@bizcity/web-shell` | độ phủ dùng lại **24,9 %** (461 / 1.849); 7 nhóm còn bản riêng (28 bản); lệch bản chép 2.919 dòng / 38 tệp; adapter 34 tệp / 3.415 dòng / 182 export | GRID 100 %; REPORT, DOCUMENT, LOCALE, SHELL ≈ 0 % | PARTIAL · LOCAL_ONLY |
| Report Framework | — | `defineReport` 0 | báo cáo do app tự dựng | UNKNOWN (chưa có thước đo) |
| Organization | — | `core.org` / `org_units` 4 tệp; BL-15 chưa bắt đầu | — | PARTIAL |
| Document Framework | PHASE-048 | `defineDocument` 0; khung chứng từ chung S047-49 chỉ ở dev | — | PARTIAL |
| Accounting Kernel | `postDocumentIn` → luật → `ledgerService.post` | 18 + 18 tệp nộp qua cửa nạp; BL-03 sửa ngay ở cửa nạp | **One Accounting Kernel được giữ** | VERIFIED |
| Trust Framework | trust-scoreboard 9 trụ | lõi 98,4 (T09.code-quality FAIL); **không có phạm vi `app:open-ketoan`** trong TRUST-SCOREBOARD | điểm app chưa đo | UNKNOWN |
| Conformance | selfcheck, kiem-chuan, CI | CI BLOCKED; nền ~89–90 tệp đỏ sẵn (G0 §4) | — | BLOCKED |
| Reconciliation | lõi `T06.reconcile` | 62 tệp có `reconcil`, phần lớn đối chiếu nghiệp vụ riêng (BL-02, BL-09 so bốn bên, BL-18) | khó tách trùng lặp; cần thước đo | UNKNOWN |
| Sync | outbox / `core.sync` | 25 tệp | SCALE-10K (`core.duty.sync` theo lô) có trong 0.9.12, app chưa ghim | PARTIAL |

### Theo lane: dùng gì, tự làm gì, nên đưa gì về lõi

| Lane | Đã dùng lõi | Còn tự làm | Nên đưa về lõi (năng lực phổ thông) | Giữ ở app (đặc thù kế toán) |
|---|---|---|---|---|
| 1 | Kernel cửa nạp (BL-03 `collectionId`), authz lõi, Draft | Store Day mô hình (`store-day.ts`) | Khung "nguồn · kiểm · quyết định · mở lại" của Daily Close: phổ thông cho mọi app chốt ngày (Cake, Kiot) | Luật định khoản phí QR, ma trận docType × phương thức |
| 2 | web-shell GRID, list-actions, form-kit (dev) | 7 nhóm UI còn bản riêng; phiên H2 chỉ ở dev | LIST, FILTER, DIALOG, REPORT (S047-48/49); `workspaceTransport` | Bố cục chứng từ MH11 / BH |
| 3 | `openWorkspace`, `defineDesk`, `maskFields` | hàng việc `queue.routes.ts`; đối chiếu BL-09 / BL-18 tự viết | khung đối chiếu "kỳ vọng ↔ thực nhận ↔ chênh" (BL-07, BL-18, BL-09 cùng dạng) | luật công nợ nội bộ, phân bổ ACC11 |
| 4 | `State` lõi (BL-01) | trung tâm kiểm soát và độ đủ dữ liệu viết bằng hàm thuần ở web | Coverage / độ đủ nguồn (BL-08) là năng lực phổ thông | luật khoá kỳ, loại trừ hợp nhất |

**Rủi ro trùng lặp (Zero Core Duplication):**
1. Daily Close có hai cơ chế trong app.
2. Hàng việc của app chạy song song với `core.task`.
3. 28 bản UI riêng.
4. Seat: lõi có, app chưa khai.

---

## 6. One Silk và Failure Ledger

### 6.1 Tăng trưởng theo ngày (đo từ git, snapshot cuối mỗi ngày)

| Ngày | Silk app (index) | Business Silk mới | Silk nâng bản | Verification app (none / reported / run) | FL lõi (mã L-*) | FL mới | Silk lõi (business / trust) | Dòng `fl-growth` tự sinh |
|---|---:|---|---|---|---:|---:|---|---|
| 19/12 | 22 | — | — | 16 / 5 / 1 | 197 | — | 1 / 30 | có |
| 20/12 | 25 | 3: internal-unit-boundary, cash.internal-transfer, cash.one-collection-one-entry | 10 Silk | 16 / 8 / 1 | 201 | +4 | 1 / 30 | có (cuối cùng) |
| 21/12 | **24** (mất 1 mục khi merge) | — | hr.payroll 0.2.0 → 0.4.2 | 16 / 7 / 1 | 210 | +9 | 1 / 30 | **thiếu** |
| 22/12 | 25 | inventory.opening-stock-import | hr.payroll → 0.8.1 | 16 / 8 / 1 | 215 | +5 | 1 / 30 | thiếu |
| 23/12 | 25 | — | — | 16 / 8 / 1 | 215 | 0 | 1 / 30 | thiếu |
| 24/12 | 25 (26 tệp) | — | — | 16 / 8 / 1 | 216 | +1 (L-238) | 1 / 30 | thiếu |

**Trust Silk mới:** 0 trong cả kỳ. Lõi giữ 30 Trust + 1 Business.

**Theo chỉ số `fl-growth` 20/12:**
- FL đã sửa có test: 133 / 145.
- Verified: 11 / 181.
- Liên kết ca: **0 / 181**.
- Kế thừa xuyên repo: `not_measured`.

**Mức M1–M5:**
- `index.json` không có trường mức, nên phải quy đổi từ `verification`.
- M2 Verified: 1 Silk (`hr.payroll`, `run`). 8 Silk "reported" chưa đủ M2. M3 trở lên: 0.
- Không có dữ liệu cho M4 Transferable / M5 Adaptive ⇒ UNKNOWN.

**Property test:** 0 ở open-ketoan và open-silk. TRUONG-THANH-ERP §6 đã chỉ ra ba ứng viên: D2, D7, D10.

**Adaptive Test Memory / Impact Cache / Evidence Cache:**
- ATR có trong lõi 0.8.1, nhưng adapter open-ketoan chưa bắt đầu.
- Evidence Ledger lõi (`bizcity-evidence`) mới được lane 2 dùng cục bộ (S047-52).

### 6.2 Vòng PR → Failure / Evidence → Trust Property → Regression → Silk → Open BA → tái sử dụng

| Mắt xích | Ca thật đã kiểm | Trạng thái |
|---|---|---|
| PR → Failure | D10 (một bill ghi tiền hai lần) sửa ở #2362, **không có mục FL** ở `open-silk/docs/LOI-DA-GAP.md`. Phí QR BL-18 cũng không có. | **Hở** |
| Failure → Trust Property | 0 property test; quy tắc R12 chưa thành test thuộc tính | **Hở** |
| → Regression | D10 có 11 test thường (đạt). UAT49 có L-233 (P0) + test `it.fails`. BL-08 im lặng có L-234 + test API. | PARTIAL (2 ca khép) |
| → Silk | `cash.one-collection-one-entry` **không có trong `index.json`**, vẫn 0.1.0 `reported`, không nâng bản khi BL-03 merge | **Hở** |
| Silk → Open BA | `open-ba/catalog/silk-map.tsv` ánh xạ 25 Silk app, không có Silk BL-03; thư viện bizcity-platform ở lõi 0.9.9 | **Hở** (trễ 2 bản) |
| → Contributor / Agent reuse | không có biên nhận repo nhận | UNKNOWN |

### 6.3 Đề xuất scoreboard tự sinh, không đếm trùng

- **Nguồn duy nhất:**
  - `docs/silk/index.json`: sinh lại từ tệp `.silk.md`, có phép kiểm "tệp ↔ index khớp" để chặn lỗi như 21/12.
  - `LOI-DA-GAP.md`.
  - Lịch sử scoreboard có SHA (mục 4.3 G2).
- **Khoá chống trùng:** `silk_id@version` cho Silk; `L-id` cho FL; `(case_id, repo_sha, core_version)` cho bằng chứng.
- **Chỉ số mỗi ngày** (một dòng `fl-growth` cho mỗi repo):
  - Silk mới / nâng bản;
  - FL mới;
  - FL có test;
  - FL có property test;
  - ca UAT có `FL_ref` / `silk_ref`;
  - Silk lên M2 (có run_id).
- **Chạy hằng ngày** bằng tác vụ cục bộ cho tới khi CI mở lại. Dòng `fl-growth` đã thiếu 4 ngày.

---

## 7. Ma trận bằng chứng test (ca trọng điểm)

Lượt kiểm toán: `497e8234f`, lõi 0.9.11, Postgres 16 tạm, vitest JSON bắt đầu 04:32:43Z. **14 tệp, 115 test báo `passed`, 0 fail, 0 skip.** Trong số 115, **6 ca là `it.fails` (expected failure), không phải đạt**. Toàn bộ lượt chạy là **LOCAL_ONLY**: CI BLOCKED.

| Việc / ca | Tệp | Kết quả lượt kiểm toán | Scoreboard ghi | Kết luận |
|---|---|---|---|---|
| BL-03 / L1-C12 (D10) | `apps/api/test/bl-03-mot-lan-thu-mot-but-toan.test.ts` | 11 / 11 xanh, không còn `it.fails` | ĐẠT (11:20) | **LOCAL_ONLY** · G1 điều kiện D10 đạt ở máy |
| BL-07 UAT41, 42 | `bl-07-ca-ban-phieu-nop.test.ts` | 4 / 4 xanh | ĐẠT | LOCAL_ONLY |
| BL-18 UAT43 | `bl-18-sao-ke-ghep-qr.test.ts` | 1 ca thường xanh; **2 `it.fails` vẫn lỗi**: (a) phí 5.000 chưa vào chi phí, tiền đang chuyển chưa về 0; (b) bill trùng TT-7712 vẫn hiện 2 dòng chờ ghép | **ĐẠT (sai)** | **FAILED**: xanh sai |
| BL-18 UAT44, 45 | như trên | xanh | ĐẠT | LOCAL_ONLY |
| BL-19 UAT49 | `bl-19-…test.ts` (ca `[lỗ còn]`) + `uat49-trung-ma-khac-noi-dung.test.ts` (3 `it.fails`) | lỗi còn đúng như mô tả | ĐỎ | FAILED (đúng) · chờ lõi (L-233) |
| L4-C01 / H4 tự duyệt | `kho01-pham-vi-theo-phia.test.ts` | `it.fails` vẫn lỗi | ĐỎ | FAILED (đúng) |
| BL-25 UAT64/65/77/78/79 | `bl-25-ban-lam-viec.test.ts` | 12 / 12 xanh | ĐẠT | LOCAL_ONLY · API thật |
| BL-24 / L2-01 | `bl-24-phieu-do-may-chu.test.ts`, `l2-01-ghe-het-gio.test.ts` | 7 / 7, 8 / 8 (skipIf không kích hoạt ở 0.9.11) | ĐẠT | LOCAL_ONLY |
| BL-08 UAT21 | `modules/pos/test/bl-08-*.test.ts` (17 thuần, gồm hàm 10.000 cửa hàng); `apps/api/test/bl-08-im-lang.test.ts` 3 API | xanh | ĐẠT (ghi bằng chứng ở tệp BL-14 thuần) | **PARTIAL**: chỉ cấp cửa hàng, chưa có quầy × ca × phương thức |
| BL-14 UAT21–24 | `modules/tra-cuu/test/bl-14-…` (thuần) + `apps/api/test/bl-14-…` (7 API, không mang mã UAT21/23) | xanh | ĐẠT | PARTIAL: UAT21, UAT23 chỉ có test thuần |
| BL-30 / L1-C18…26, U30-01…16 | `bl-30-mo-hinh-dong-ngay.test.ts` (24), `bl-30-hop-dong.test.ts` (5), cả hai thuần | xanh | chưa chạy (đúng: mã L1-C chỉ ghi trong chú thích) | UNKNOWN ở API; bộ sinh không nạp nhầm |
| FL-AT14 retry mất ACK | `fl-retry-sau-commit-mat-ack.test.ts` | 5 / 5 | — | LOCAL_ONLY |
| Toàn bộ suite | — | không chạy trong lượt này; G0 §4 ghi ~89–90 tệp đỏ sẵn | — | UNKNOWN / nợ nền |

**Test được đề bài yêu cầu nhưng chưa chạy:**
- U30 ở API thật (0 / 16).
- L1-C14, L1-C10, L1-C16, L1-C17.
- UAT25–29, 31, 32, 35–37, 73–76, 83.
- Toàn bộ suite trên SHA này.
- Bài tải 10.000 cửa hàng ở app.

---

## 8. Đường găng G0–G6

| Cổng | Trạng thái | Bằng chứng | Blocker cụ thể | Chủ |
|---|---|---|---|---|
| G0 Nền đo | **BLOCKED (hạ tầng)** | CI run `51509218921` (ci), `51509219006` (conformance) trên `497e8234f`: job 0 bước, annotation khoá thanh toán; open-silk run `51502817307` (release v0.9.12) cũng vậy. Ghim 0.9.11 + chữ ký: ĐẠT · LOCAL_ONLY (G0-NEN-DO §2). Migration 0.9.11 trên app: ĐẠT 273 tệp · LOCAL_ONLY. **0.9.12**: SHA256SUMS khớp 10/10, chữ ký VERIFIED (kiểm toán chạy `tools/kiem-ban-phat-hanh.mjs` ở tag) · LOCAL_ONLY | (1) thanh toán GitHub; (2) sao lưu / khôi phục / rollback chưa chạy; (3) nâng 0.9.11 → 0.9.12 chưa diễn tập: bản kê 0.9.12 không có biên nhận migration app, giữ chỗ CORE-0.9.12 mới mở 11:23; (4) ~89–90 tệp test đỏ sẵn; (5) `coreCommit` trong biên nhận sai nguồn (L-238) | Chủ (thanh toán), L1 |
| G1 Dòng tiền sạch và đủ nguồn | **PARTIAL** | D10 11/11 xanh · LOCAL_ONLY; UAT41/42 xanh; UAT43 có 2 lỗ | phí QR chưa có luật định khoản (lane 1); bill trùng qua `reference` chưa gộp theo `collectionId` (hợp đồng L1-13); BL-08 chưa ở cấp quầy × ca × phương thức | L1 → L3, L4 |
| G2 Workspace thống nhất | **PARTIAL / FAILED tiêu chí** | BL-25 5/5 xanh; H2 chỉ ở dev (`e751e8825`); 0 action `seat:`; H4 còn lỗi | H2 lên main; mỗi lần ghi gắn một ghế; BL-04 SoD | L2, L1, L4 |
| G3 Chốt ngày → chuyển sổ | **NOT STARTED (runtime)** | 29 test mô hình / hợp đồng xanh; U30 API 0/16 | cần G1 + G2; **chủ chốt** ma trận docType × phương thức × trạng thái ngày × chế độ cửa hàng, QR chưa đến hạn, ai mở lại ngày, ca qua nửa đêm | L1 + chủ |
| G4 Điều hành / ngoại lệ / tài chính | **PARTIAL** | UAT56–62 xanh; BL-02 / 06 / 09 / 10 / 13 / S048-20 / L3-01 xanh | BL-05, BL-15, BL-16, BL-29, BL-27 chưa chạy ca | L4, L3 |
| G5 Tải và phục hồi | **NOT STARTED** | chỉ có hàm thuần BL-08 ở 10.000 cửa hàng; SCALE-10K của lõi nằm ở 0.9.12, chưa ghim | fixture 10K × 100.000 đơn/ngày; RPO / RTO; ngưỡng SLA do chủ duyệt | L1 + tất cả |
| G6 Maturity / pilot | **NOT READY** | 33/60, 0/12 trụ ≥ 4 | mọi cổng trên | Chủ |

**Kiểm riêng theo đề bài:**
- **Nâng 0.9.11 → 0.9.12:** gói VERIFIED; diễn tập migration app **CHƯA CHẠY**; tương thích app UNKNOWN. Theo G0-NEN-DO §5: không ghim `main`, không trộn gói.
- **Hồi quy main ↔ dev:** dev có 52 commit chưa lên main, gồm H2, SEC-08, NT-DM-030, S047-52. PR #2517 dev → main đang mở. Chưa có lượt test so sánh hai nhánh ⇒ UNKNOWN.
- **Phụ thuộc lane** (bảng "đang chặn" của scoreboard):
  - L1-13 chặn BL-07 / BL-18;
  - S047-49 chặn BL-27;
  - BL-24 chặn BL-29.
- **Chính sách Store Day, ngoại lệ ghi sổ, quyền mở lại ngày:** chưa chốt. Ma trận ở mục 8.1.

### 8.1 Ma trận chính sách Store Day (chờ chủ dự án chốt)

Mục này là **bảng để chủ quyết**, không phải chính sách. Cột "Hiện trạng" đọc từ mã trên `main` `497e8234f`:
- `modules/pos/api/ghi-so.ts`: chế độ `chot-ngay` / `ngay`, hàng chờ `mod_pos.cho_ghi_so`, `kiemChotNgay`, `chotNgay`;
- các nơi gọi `soPos(ctx).submit`;
- docs/68.

Cột "BL-30" đọc từ mô hình `apps/api/src/phan-he/ke-toan/dong-ngay/store-day.ts`, test `bl-30-mo-hinh-dong-ngay.test.ts` và BL-30-UAT §4.

Cột "Phương án" chỉ liệt kê lựa chọn, không chọn thay chủ. Không bật Store Day thật, không đổi mặc định POS trước khi bảng này có chữ chốt trên `main` (ERP10K §3).

**A. Loại chứng từ × phương thức** (cửa hàng ở chế độ `chot-ngay`, ngày chưa đóng)

| # | Chứng từ / tình huống | Hiện trạng POS | BL-30 yêu cầu | Xung đột | Phương án | Chủ chốt |
|---|---|---|---|---|---|---|
| A1 | Đơn bán, tiền mặt | vào hàng chờ, ghi khi chốt ngày | chờ đóng ngày đủ nguồn | không | — | |
| A2 | Đơn bán QR / chuyển khoản (`order-qr-confirm.ts:53`) | vào hàng chờ | U30-03/16: QR chưa báo có mà còn hạn ⇒ "chờ", không chặn; quá hạn ⇒ chặn | POS không biết hạn QR | (a) cho đóng kèm cờ "chờ" và kiểm lại khi tới hạn; (b) giữ ngày mở tới khi có báo có | |
| A3 | Đơn **ghi nợ** (`order-service.ts:418`, `ngay: debt > 0`) | **ghi ngay cả đơn**, kể cả doanh thu | mọi nguồn của ngày qua kiểm đủ | doanh thu đơn ghi nợ không qua Store Day | (a) giữ ghi ngay, nhưng vẫn đưa đơn vào danh sách nguồn của ngày để kiểm đủ; (b) cho vào hàng chờ như đơn thường, công nợ 131 đúng sau đóng ngày | |
| A4 | **Thu nợ tại quầy** (`debt.ts:155`) | ghi ngay | tiền của ngày phải khớp két / phiếu nộp | tiền vào quỹ trước khi đối soát két | (a) giữ ghi ngay, tính vào đối soát két và phiếu nộp của ngày; (b) cho vào hàng chờ | |
| A5 | Trả hàng, voucher điểm, ship thu hộ, chênh két, hoá đơn giữ | vào hàng chờ | như A1 | không | — | |
| A6 | Đơn mất mạng chờ duyệt | **cảnh báo**, vẫn chốt được | nguồn thiếu ⇒ không đóng (U30-01, U30-12) | POS cho đóng khi nguồn chưa đủ | (a) chặn đóng; (b) cho đóng, đơn mất mạng thành "đến muộn" (xem B1) | |
| A7 | Hoá đơn điện tử chưa phát hành / lỗi | cảnh báo, vẫn chốt | chưa quy định | — | (a) cảnh báo; (b) chặn | |
| A8 | Quầy / cửa hàng không gửi gì; có biên bản "không bán / huỷ hợp lệ" | POS không kiểm ô nguồn | ô thiếu ⇒ không đóng; xác nhận hợp lệ thay ô thiếu (BL-30-UAT §4 câu 3) | POS chưa có khái niệm "nguồn kỳ vọng" | (a) xác nhận không bán được coi là đủ; (b) không, phải có ca rỗng | |

**B. Trạng thái ngày**

| # | Tình huống | Hiện trạng POS | BL-30 yêu cầu | Xung đột | Phương án | Chủ chốt |
|---|---|---|---|---|---|---|
| B1 | Bill đến muộn sau khi ngày đã chốt (`ghi-so.ts:55`, `ngayDaChot`) | **ghi ngay** | U30-05: thêm lần kiểm, giữ lần cũ, buộc đánh giá lại, không tự mở lại | POS bỏ qua đánh giá lại | (a) ghi ngay và tạo lần kiểm mới bắt đánh giá lại; (b) giữ chờ tới khi đánh giá lại; (c) ghi vào ngày kế tiếp | |
| B2 | Ngày trước còn chứng từ chờ / lỗi | chặn chốt ngày sau | như vậy | không | — | |
| B3 | Ca còn mở | chặn | như vậy | không | — | |
| B4 | Chốt có chứng từ lỗi | trạng thái `chot-loi`; chứng từ khác đã ghi | đóng ≠ chuyển ≠ ghi đủ; hiện posted / pending / error | POS gộp **đóng + chuyển sổ** trong một thao tác | (a) tách: đóng (quyết định) rồi chuyển (ghi), hai trạng thái; (b) giữ gộp, chỉ hiện ba số | |
| B5 | **Mở lại ngày** | **không có thao tác**; quyền `pos:close-day-reopen` đã khai ở `modules/pos/bizcity.module.json` và hằng `REOPEN_PERMISSION` của mô hình BL-30, chưa action nào dùng | U30-06: quyền riêng + lý do, vào lịch sử, không mở kỳ | thiếu hẳn | ai: (a) kế toán trưởng; (b) kế toán trưởng + người thứ hai; cửa hàng trưởng có được không | |
| B6 | Hai người chốt cùng lúc | khoá `pg_advisory_xact_lock` theo cửa hàng × ngày | U30-07: một quyết định hiệu lực, người kia `REV_CONFLICT` | không (khác cơ chế) | thống nhất mã lỗi (BL-30-UAT §4 câu 4) | |
| B7 | Ngày kinh doanh, ca qua nửa đêm | ngày theo giờ VN (`business_date`) | L1-C18: mốc cắt theo cửa hàng (ca 22:00–02:00 thuộc một ngày) | khác định nghĩa ngày | (a) mốc cắt riêng mỗi cửa hàng; (b) 00:00 cho mọi nơi | |

**C. Chế độ cửa hàng và cờ**

| # | Tình huống | Hiện trạng | BL-30 yêu cầu | Xung đột | Phương án | Chủ chốt |
|---|---|---|---|---|---|---|
| C1 | Mặc định của đơn vị | POS `chot-ngay` **bật** (docs/68, chủ chốt 22/12) | BA-G3-1 bắt đầu **tắt** | hai cờ, hai mặc định | một nguồn cờ duy nhất; mặc định nào | |
| C2 | Cửa hàng ngoại lệ ghi ngay (`nowShops`) | mọi chứng từ ghi ngay, không qua kiểm | Store Day vẫn cần quyết định đóng | ngoại lệ đứng ngoài kiểm đủ | (a) vẫn đóng ngày (kiểm, không chuyển); (b) miễn; ngoại lệ có được vào pilot không | |
| C3 | Tồn trong ngày | tồn bán hàng trừ ngay; tồn sổ chưa trừ tới khi chốt | báo cáo phải giải thích cầu nối, không ghi hai lần | không phải lựa chọn, là yêu cầu | báo cáo cầu nối tồn vận hành ↔ tồn kế toán | |

**D. Quyền**

| # | Việc | Hiện trạng | BL-30 yêu cầu | Phương án | Chủ chốt |
|---|---|---|---|---|---|
| D1 | Chốt / đóng ngày | `pos:close-day`: owner, kế toán trưởng, kế toán; cửa hàng trưởng cấp thêm ở HT12; vai mẫu `store-lead` (L2-02) | kiểm quyền đúng phút ký (U30-10), gắn ghế / nơi | cửa hàng trưởng mặc định có hay không; bắt buộc gắn ghế (`seat: 'required'`) | |
| D2 | Mở lại ngày | quyền `pos:close-day-reopen` đã khai, chưa có action | quyền riêng, khác quyền đóng | xem B5 | |
| D3 | Đánh giá lại sau bill muộn / QR tới hạn | không có | cần người có quyền | cùng quyền đóng hay quyền riêng | |

**Thứ tự đề xuất để chủ chốt:** C1 → B4 → A3/A4 → B1 → B5/D2 → A2 → A6/A8 → B7 → còn lại. C1 và B4 quyết định có một hay hai cơ chế, nên phải chốt trước khi nối mô hình BL-30 vào POS. Sau khi chủ chốt: ghi vào STORE-DAY.md / BL-30-UAT bằng PR tài liệu, rồi mới viết ca API U30 theo từng dòng.

---

## 9. Top 10 việc ưu tiên

Xếp theo độ gỡ đường găng, không theo độ dễ tăng điểm. Thứ tự chính thức vẫn do chủ duyệt (ERP10K §7).

| # | Việc (mã có sẵn) | Owner | Phụ thuộc | Tiêu chí nghiệm thu | Bằng chứng bắt buộc |
|---|---|---|---|---|---|
| 1 | Mở lại CI (thanh toán GitHub) rồi chạy lại ci + conformance trên cùng SHA | Chủ dự án → L1 | — | job khởi chạy; kết quả ghi theo SHA | run_id, SHA, log từng job |
| 2 | Sửa bộ sinh scoreboard (G1–G6 ở mục 4.3), nạp lại; UAT43 thành ĐỎ | L1 (PR chốt thiết kế trước, RULE-FLOW §3) | — | `it.fails` mang mã ca ⇒ ĐỎ; lịch sử có `repo_sha` / `core_version` / `run_id`; test thuần không thành UAT | test cho bộ sinh (ca âm: `it.fails` không nhãn); điểm sinh lại |
| 3 | L1-13: hợp đồng ca bán ↔ phiếu nộp ↔ dòng sao kê; quyết định `reference` ↔ `collectionId` | L1 | BL-03 (xong) | L1-C14 đạt; lane 3 và 4 xác nhận tiêu thụ được | fixture producer; ca âm: khác tenant, nội dung lệch, thiếu quyền |
| 4 | BL-18: luật định khoản phí QR + sửa ca bill trùng theo hợp đồng L1-13; đổi 2 `it.fails` thành `it` | L1 (luật) → L3 (ca) | #3 | UAT43 xanh không còn `it.fails`; tiền đang chuyển về 0 | vitest JSON có SHA; số dư 112 / phí / tiền đang chuyển |
| 5 | Chạy lại L1-C01…C15 ở lõi đang ghim (0.9.11, rồi 0.9.12) | L1 | — | `--nguon` khớp bản ghim | JUnit lõi + tag |
| 6 | Nâng 0.9.12 (CORE-0.9.12): diễn tập migration, sao lưu / khôi phục / rollback về 0.9.11 | L1 | #1 hoặc LOCAL_ONLY có biên nhận | `opensilk_migration_app_receipt@1` cho 0.9.12; khôi phục chạy lại migration đạt | biên nhận, sha256 gói, thời gian khôi phục |
| 7 | G2: H2 lên main (#2517 hoặc PR riêng); khai `seat: 'required'` cho action ghi theo nơi; BL-04 / L4-C01 | L2 (H2), L1 (seat, contract), L4 (BL-04) | #6 nếu cần lõi mới | L4-C01 xanh; 0 nguồn Seat độc lập; ca đổi ghế / hết hạn / request muộn | test API; bảng 7/7 nhóm core-backed |
| 8 | BL-08 chi tiết: độ đủ ở cấp quầy × ca × phương thức, kỳ vọng độc lập thực nhận | L4 | L1-13 | cửa hàng im lặng không biến mất; 99/100 là thiếu | test API; fixture expected |
| 9 | Khép vòng FL ↔ Silk: thêm FL cho D10 và phí QR; sinh lại `index.json` (có cả Silk BL-03); nâng `cash.one-collection-one-entry` kèm test; chạy lại `fl-growth` hằng ngày; 1 property test cho D10 ("gửi n lần cùng lần thu ⇒ tiền tăng 1 lần") | L1 (FL lõi), L3 (Silk ca) | — | index khớp tệp; `linkedCases` > 0; property test có run_id | dòng `fl-growth` 24/12; test property |
| 10 | G3 chuẩn bị: chủ chốt ma trận chính sách Store Day (mục 8.1, 21 dòng); sau G1 + G2 nối mô hình BL-30 vào một luồng (hội tụ với `ghi-so.ts`, không dựng cái thứ ba) | Chủ → L1, L3, L2, L4 | G1, G2 | U30-01…16 ở API thật; L1-C18…26 | ca API; đối soát chứng từ ↔ bút toán |

---

## 10. Handoff

Mỗi dòng có: việc, phụ thuộc, nghiệm thu, bằng chứng. Không ai sửa tệp đang được người khác giữ chỗ (CLAIMS).

### Hoàng Anh (lane 1)
- **Ngay:** việc #2 (bộ sinh scoreboard), #3 (L1-13), #5 (chạy lại ca lõi), #6 (CORE-0.9.12 + sao lưu / khôi phục / rollback).
- **Chặn lane khác:** L1-13 chặn BL-07 / BL-18 của lane 3. Luật phí QR chặn UAT43.
- **Giao ra:**
  - lane 3: hợp đồng + fixture L1-13;
  - lane 2: bản đọc Store Day (đã nháp), danh sách action cần `seat:`;
  - lane 4: hợp đồng kỳ vọng / thực nhận cho BL-08.
- **Bằng chứng:** mỗi PR có SHA, bản lõi, run_id. Lỗi thật thì ghi FL ở open-silk.
- **Xin chủ quyết:** thứ tự #2 so với #3; ma trận chính sách Store Day (BL-30-UAT §4).

### H-Joyy (lane 2)
- **Ngay:** đưa H2 (`e751e8825`) lên main kèm WS-HK-14 (đường cũ khi tắt cờ). Đưa S047-48/49 lên main (gỡ BL-27 cho lane 3).
- **Phụ thuộc:** danh sách action `seat:` của lane 1.
- **Nghiệm thu:** 0 nguồn quyết định Seat trùng (D1–D5); đổi người / chi nhánh / ghế thì huỷ request cũ và xoá cache; ca "request muộn".
- **Bằng chứng:**
  - test API + test web có mã ca, chạy trên main;
  - S047-52 đo lại sau khi lên main, ghi bằng Evidence Ledger.
- **Lưu ý điểm:** 5 ca (UAT34, 67, 69, 72, 81) chỉ có test thuần. Cần ít nhất một test API mỗi ca thì mới giữ được ĐẠT sau khi sửa bộ sinh.

### Thuy2k (lane 3)
- **Ngay:** sau L1-13, sửa 2 ca `it.fails` UAT43 theo hợp đồng mới, đổi `it.fails` → `it` trong cùng PR. Tạm thời thêm `[lỗ còn]` vào tên hai ca, để scoreboard ghi đúng ĐỎ cho tới khi sửa.
- **Tiếp:** BL-27 (sau S047-49); UAT73–76.
- **Nghiệm thu:** UAT43 xanh không còn `it.fails`; tiền đang chuyển về 0; bill trùng chỉ một dòng chờ ghép.
- **Bằng chứng:** vitest JSON kèm SHA nhánh đã gộp `origin/main`.
- **Silk:** thêm ca BL-18 vào `cash.one-collection-one-entry` hoặc `sales.pos-line-money`. Ưu tiên evolve, không tạo Silk mới.

### Trọng Kiên (lane 4)
- **Ngay:** BL-04 (L4-C01 tự duyệt) khi lane 1 giao authz SoD. BL-08 ở cấp quầy × ca × phương thức (#8).
- **Tiếp:** BL-05 (vòng đời ngoại lệ, UAT35–37), BL-15 / BL-16 (UAT25–29, 31, 32), BL-29 (sau BL-24).
- **Nghiệm thu:** L4-C01 xanh; UAT21 có test API mang mã ca; cửa hàng im lặng không biến mất ở mọi cấp.
- **Lưu ý điểm:** UAT21, UAT23 chỉ có test thuần ở `modules/tra-cuu/test/`. Thêm mã ca vào test API `apps/api/test/bl-14-trung-tam-kiem-soat.test.ts`.

---

### Giới hạn của báo cáo

- Lượt test kiểm toán chỉ gồm 14 tệp API và 3 tệp thuần trọng điểm, không phải toàn bộ suite.
- Chưa đo hồi quy dev ↔ main. Chưa đo tải.
- Điểm 12 trụ là đánh giá độc lập theo rubric ERP10K §5, không thay điểm sinh tự động.
- Số Framework Adoption backend là đếm tệp bằng `git grep`, chưa phải thước đo đã duyệt.
- Số UI lấy từ S047-52 (dev, LOCAL_ONLY).
- File kết quả lượt test kiểm toán (vitest JSON) chỉ nằm trên máy kiểm toán, không đưa vào repo.
