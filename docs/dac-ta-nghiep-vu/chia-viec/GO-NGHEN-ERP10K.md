# Điểm nghẽn ERP10K và đường gỡ theo lane
<!-- [2026-12-24 05:56 PM Johnny Chu - Chu Hoàng Anh] ERP10K — tài liệu phân tích sáu điểm nghẽn và đường gỡ theo lane -->

Đo trên `main` lúc 17:53 ngày 24/12/2026 (commit `e381f7c08`). Đây là **bản đề xuất để chủ duyệt thứ tự**, không đổi CLAIMS, backlog, gate hay điểm chính thức ([ERP10K §7](../../audits/ERP10K-MATURITY-AUDIT-2026-12-24.md): thứ tự chính thức do chủ duyệt). Điểm lane lấy nguyên từ [SCOREBOARD](SCOREBOARD.md): 95,1 / 89,3 / 82,6 / 61,9. Điểm trưởng thành ERP vẫn là 33/60 theo [kiểm toán 24/12](../../audits/ERP10K-MATURITY-AUDIT-2026-12-24.md); lượt test lại toàn bộ trên `main` chưa xong nên chưa có số mới.

## 1. Kết luận

Bảng sáu việc ưu tiên giao hôm nay đúng về người, nhưng **sai ở ba chỗ về nguyên nhân**:

1. **Hai việc "giải phóng" không còn chặn như bảng ghi.** Mục "Việc đang chặn lane khác" của SCOREBOARD sinh từ cột phụ thuộc, không đo việc có thật sự còn chặn. L1-13 ghi chặn BL-07, nhưng BL-07 đã ✅ (UAT41, UAT42 xanh). L1-13 hiện chỉ còn chặn BL-18.
2. **UAT43 và UAT49 không gỡ được bằng việc của Thủy.** Cả hai lỗ còn lại nằm ở lõi và luật định khoản, thuộc lane 1. Thủy chỉ đổi được ca sau khi lane 1 xong.
3. **BL-24 còn một phần chờ lane 1, và BL-08 mức quầy × ca không có trong bảng.** BL-08 chi tiết (lane 4) nằm trên đường găng của BL-30 và G1 nhưng không có dòng nào.

Thêm một điểm nghẽn xuyên lane không nằm trong bảng: **mã ở `dev` chưa lên `main`**. `origin/dev` có 141 commit mà `main` chưa có (`main` có 32 commit dev chưa có). Đã kiểm từng việc: BL-04 (`856ee4b7d`) và H2 (`e751e8825`) **chưa** vào `main`; S047-49 lát 1–2 và BL-24 **đã** vào `main` (ghi chú "mã chưa lên main" trong lane 2 đã cũ). Gate chỉ tính phần đã vào `main`.

## 2. Phân tích từng điểm nghẽn

| # | Việc (người) | Bảng giao ghi | Thực tế hôm nay | Điểm nghẽn thật | Gỡ bằng | Nghiệm thu |
|---|---|---|---|---|---|---|
| 1 | **BL-30** Store Day Accounting Gate (Hoàng Anh) | P0 | 🟡. Mô hình thuần, hợp đồng và cổng ghi sổ đã vào `main` (#2529, #2658). Chủ đã chốt chính sách 10 điểm và giờ chờ QR 24 giờ (24/12). L1-C18…26 chưa chạy ca API nào | Không phải thiếu sức làm. Phụ thuộc BL-18 (đỏ), BL-08 mức quầy × ca (lane 4) và hội tụ với `ghi-so.ts`. Nối thật trước G1 và G2 là trái ERP10K §3 | Viết và chạy ca API U30-01…16, L1-C18…26 trên cổng đã merge, giữ tắt nghiệp vụ. Chốt tên mã lỗi U30-06/07/11 (còn mở). Nối `modules/pos/api/ghi-so.ts` chỉ sau khi hàng 2 và hàng 6 xong | L1-C18…26 đạt, U30 trên API thật, đối soát chứng từ ↔ bút toán |
| 2 | **L1-13** (Hoàng Anh) | P0, "giải phóng lane 3" | 🟡. Hợp đồng đã vào lõi (#867) và 9 ca cửa nạp vào `main` (#2533). L1-C14 chưa chạy. BL-07 đã ✅ nên không còn bị chặn | Còn hai lỗ của BL-18: (a) bill trùng theo `reference` chưa gộp theo `collectionId`, (b) chưa có luật định khoản phí QR. Lỗ (b) chưa nằm trong hợp đồng L1-13 | Quyết định `reference` ↔ `collectionId`. Thêm luật phí QR vào gói định khoản (không viết số tài khoản trong mã, đi qua `AccountResolver`). Ca âm: khác tenant, nội dung lệch, thiếu quyền | L1-C14 đạt; lane 3 xác nhận tiêu thụ được; UAT43 hết `it.fails` |
| 3 | **S047-49** (H-Joyy) | P0, "giải phóng BL-27" | Lát 1–2 xong và **đã có trên `main`** (`KhungChungTu.tsx`, commit `c6d4bddcb`); ghi chú "chưa lên main" ở lane 2 đã cũ. Lát 3–5 còn lại, lát 5 chờ S047-48 | BL-27 phụ thuộc cả S047-49 **và BL-19**. BL-19 còn 🟡 vì UAT49 đỏ. Gỡ S047-49 một mình chưa mở được BL-27. Phần khung dùng được đã có trên `main`, nên S047-49 không còn là chỗ chặn thật | Cập nhật ghi chú lane 2 cho đúng. Lane 3 dựng BL-27 ngay trên khung chung ở `apps/web/src/components/chung-tu/`, chỉ còn phụ thuộc BL-19. Lát 3–5 và lát 5 để sau S047-48 | UAT73…76 (BL-27) chạy được trên khung chung |
| 4 | **BL-24** (H-Joyy) | P0, "giải phóng lane 4" | 🟡. UAT68, 70, 71, 82 đạt (API 7/7 và 4/4, web 10/10); mã đã có trên `main` (`04e142464`) | Phần còn lại chờ **lane 1**: YC-L1-BL24-3, `core.draft.candidates`, lõi 0.9.11 chưa có. Danh sách người nhận bàn giao chưa lọc theo quyền. BL-29 (lane 4) chỉ cần phần đã đạt của BL-24, không cần chờ phần lọc quyền | Lane 1 quyết định đưa `candidates` vào lõi hay dùng tạm ở app. Lane 4 bắt đầu BL-29 trên phần đã đạt, ghi giới hạn | UAT83 (BL-29); danh sách nhận lọc đúng quyền |
| 5 | **UAT43, UAT49 và Failure Loop** (Thủy) | P1 | UAT43 **đỏ thật** từ 17:20 (bộ sinh đã sửa: `it.fails` mang mã ca là ĐỎ), lane 3 giảm 84,7 → 82,6. UAT49 đỏ đúng: gửi trùng mã khác nội dung ở cửa nạp lõi (L-233) | Lỗ của UAT43 thuộc hàng 2; UAT49 thuộc L-233 (lane 1, đã có giữ chỗ). Thủy không tự gỡ được | Thủy: giữ hai ca ở dạng đỏ có nhãn `[lỗ còn]`, chuẩn bị sẵn bản sửa ca để đổi `it.fails` → `it` trong cùng PR sau khi lane 1 xong. Phần việc của riêng Thủy: Failure Ledger cho D10 và phí QR, nâng Silk BL-03 vào `docs/silk/index.json` | UAT43, UAT49 xanh không còn `it.fails`; FL và Silk có `linkedCases` > 0 |
| 6 | **BL-15, BL-16, kiểm soát tổ chức** (Kiên) | P1 | BL-15 🟡 đang làm (giữ chỗ 17:42). BL-16 ☐ làm được ngay. BL-04 xong, L4-C01 đạt, nhưng mã (`856ee4b7d`) mới ở `dev` | Thứ tự trong lane. Việc khoá cổng là **BL-08 mức quầy × ca × phương thức** (chặn G1 và BL-30). BL-15, BL-16 thuộc G2 và R07 | Đề xuất làm BL-08 chi tiết trước BL-16. Đưa BL-04 lên `main` để L4-C01 tính điểm. BL-29 sau BL-24 | UAT25…27, UAT28/29/31/32; cửa hàng im lặng không biến mất; 99/100 là thiếu |

## 3. Thứ tự gỡ (đường găng phụ thuộc, chưa có ước lượng effort)

```text
Chủ:      mở lại thanh toán GitHub ──► CI chạy lại cùng SHA (G0)
Lane 1:   L1-13 (reference ↔ collectionId) ─► luật phí QR ─► L-233 (cửa nạp)
Lane 3:   ──────────────► sửa UAT43, UAT49 (đổi it.fails → it) ─► BL-27
Lane 4:   BL-08 quầy × ca ───────────────────────────┐
Lane 2:   BL-24 (đã trên main) ─► BL-29                │
Lane 1:   YC-L1-BL24-3 (candidates) ─► BL-24 hoàn chỉnh │
                                                      ▼
Lane 1:   BL-30 nối thật (sau G1 + G2), hội tụ ghi-so.ts
```

Việc làm được song song ngay hôm nay, không chờ ai: ca API cho BL-30 (lane 1), BL-08 chi tiết (lane 4), đưa BL-04 và H2 từ `dev` lên `main` (lane 4 và lane 2), Failure Ledger và Silk (lane 3).

## 4. Việc theo lane

**Lane 1 · hoanganh8389**
- Quyết định `reference` ↔ `collectionId` và luật phí QR; đóng L1-C14.
- L-233 ở cửa nạp lõi (gỡ UAT49).
- Trả lời YC-L1-BL24-3 (`core.draft.candidates`).
- BL-30: ca API trên cổng đã merge; chưa nối thật.
- Khai `seat:` cho action ghi (kiểm toán ghi 0 action gắn ghế).

**Lane 2 · H-Joyy**
- Đưa H2 (`e751e8825`) lên `main`; sửa ghi chú S047-49 và BL-24 ở lane 2 (mã đã trên `main`).
- Phần Store Day realtime theo [bản đồ S0](store-day-rt-s0.md); không dựng engine thứ ba.

**Lane 3 · Thuy2k**
- Giữ UAT43 và UAT49 ở trạng thái đỏ trung thực; sửa ca ngay khi lane 1 xong.
- Failure Ledger cho D10 và phí QR; Silk BL-03.
- BL-27 trên khung chung đã có trên `main` (chờ BL-19 / UAT49).

**Lane 4 · TrongKien125**
- BL-08 mức quầy × ca × phương thức, kỳ vọng độc lập với thực nhận.
- Đưa BL-04 (`856ee4b7d`) lên `main`.
- BL-15 đang làm; BL-16 sau BL-08; BL-29 sau BL-24.

**Chủ dự án**
- Thanh toán GitHub (G0 đang BLOCKED).
- Duyệt thứ tự trên, kể cả đề xuất đặt BL-08 chi tiết trước BL-16.
- Duyệt cách đưa 141 commit `dev` lên `main` (PR #2517 hay chia nhỏ).

## 5. Chưa biết

- Phạm vi chính xác của #2658 ngoài dòng ghi ở CLAIMS: tài liệu này chưa đọc diff.
- Lượt test đầy đủ trên `main` chưa xong, nên chưa xác nhận lại UAT49 và BL-18 bằng số mới.
- Chưa có ước lượng effort từng việc; thứ tự trên là phụ thuộc, không phải lịch.
- Tình trạng PR #2517 (`dev` → `main`) chưa được kiểm lại sau kiểm toán.
