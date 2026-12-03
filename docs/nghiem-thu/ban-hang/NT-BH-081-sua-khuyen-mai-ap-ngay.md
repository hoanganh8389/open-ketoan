# NT-BH-081 · BH18 Khuyến mại — sửa chương trình đang chạy áp ngay trong ngày; trạng thái và tên đúng bản đang chạy
<!-- [2026-12-03 10:51 AM Võ Hoàng] NGHIEM-THU — NT-BH-081: tạo phiếu, Đã chốt (Hoàng 03/12): sửa khuyến mại đang chạy thì bản mới áp ngay hôm nay; danh sách BH18 hiện trạng thái + tên theo bản đang chạy (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — module `pos`, màn BH18 Khuyến mại (`modules/pos/web/screens/KhuyenMaiPage.tsx`) |
| Mục được giao | Sửa hành vi của [NT-BH-016](NT-BH-016-khuyen-mai.md) / [NT-BH-049](NT-BH-049-khuyen-mai-du-nhu-plugin-cu.md): sửa chương trình đã chạy |
| Bộ phận yêu cầu | Bán hàng (Hoàng) |
| Ngày tạo | 03/12/2026 |
| Trạng thái | **Đã chốt** — Võ Hoàng chốt 03/12/2026 (§3) |
| Căn cứ | Sổ đăng ký chính sách (ADR-0031): mỗi lần duyệt là một bản mới, bản cũ tự đóng hôm trước ngày áp của bản mới; Core cho phát hành bản áp từ hôm nay (lùi về trước hôm nay mới cần lý do) |
| Trụ cột / tiêu chí | không đổi mức trụ cột |

## 1. Hiện trạng (đã xác minh trên máy local, chương trình TGS_1226_01)

- Bản 1 áp từ 02/12, tên "Bán sỉ thử 079 giảm 10%", không khai thời gian khuyến mãi.
- 03/12 sửa (tên mới, thời gian khuyến mãi 01/11 – 31/12) rồi Duyệt: BH18 đặt **ngày áp = ngày mai (04/12)** vì chương trình đã chạy trước hôm nay → báo "máy bán áp từ 2026-12-04". Hôm nay máy bán và kế toán vẫn dùng bản 1.
- Duyệt lại 5 lần trong ngày → bản 2..7 đều áp từ 04/12; mỗi bản đóng bản trước về 03/12 → bản 2..6 có "áp đến" trước "áp từ", không bao giờ chạy.
- Danh sách BH18:
  - **Trạng thái** tính theo ngày áp của bản MỚI NHẤT (04/12) → "Sắp chạy", dù hôm nay bản 1 vẫn đang chạy.
  - **Tên / ghi chú** luôn lấy lý do phát hành của **bản 1** → đổi tên bao nhiêu lần cũng không hiện.
- Máy bán (Chính sách bán hàng) hôm nay hiện bản 1: tên cũ, hiệu lực 02/12 – 03/12 (bản 1 bị bản 7 đóng ở 03/12). Đây là đúng dữ liệu, không phải máy bán đọc sai.

## 2. Máy bán dùng bản mới lúc nào

Máy bán nối kế toán **không tải danh sách chính sách về để tự tính**: mỗi lần giỏ hàng đổi, máy gửi giỏ lên `POST /api/v1/policies/evaluate`; Core chọn **bản hiệu lực tại ngày chứng từ** trong sổ đăng ký. Kết quả giữ tối đa 30 giây cho đúng một giỏ không đổi. Vậy bản áp từ hôm nay được dùng ngay ở lần đổi giỏ kế tiếp (chậm nhất ~30 giây), không phải mở lại máy. Đơn gửi lên mang mã + bản + băm chính sách; đơn tính theo bản cũ (vd lập lúc mất mạng) chỉ bị cảnh báo IN-POL-003 / IN-POL-002, không chặn.

## 3. Cách làm (Hoàng chốt 03/12)

| # | Việc | Chốt |
|---|---|---|
| C1 | Sửa chương trình đang chạy | Bản mới **áp từ hôm nay** (dùng được luôn), không còn đẩy sang ngày mai. Chương trình chưa tới ngày áp (bản mới nhất áp từ ngày sau hôm nay) thì giữ ngày áp của bản đó (sổ đăng ký không nhận bản áp sớm hơn bản trước — vd TGS_1226_01 bản 7 vẫn áp từ 04/12). "Thời gian khuyến mãi" (`validFrom` / `validTo` trong nội dung) không đổi nghĩa: là cửa sổ chiến dịch, không áp ngược cho ngày đã qua |
| C2 | Phiếu đã bán hôm nay theo bản cũ | **Giữ nguyên** (không tính lại); trong ngày có thể có hai mức khuyến mại — trước và sau lúc duyệt |
| C3 | Trạng thái ở danh sách | Tính theo **bản đang chạy hôm nay** (+ cửa sổ chiến dịch của bản đó); chỉ khi chưa có bản nào chạy hôm nay mà bản mới nhất áp từ ngày sau mới là "Sắp chạy"; bản cuối là bản "ngừng" vẫn là "Đã ngừng" như cũ |
| C4 | Tên / ghi chú ở danh sách | Lý do phát hành của **bản đang chạy** (bản "ngừng" / bản không ghi lý do thì lấy bản trước gần nhất có lý do) |

Chỉ sửa màn BH18 (module `pos`, giao diện). Không đổi Core, không đổi sổ đăng ký, không đổi máy bán.

## 4. Kiểm thử nghiệm thu

| Bước | Kết quả mong đợi |
|---|---|
| Chương trình chạy từ hôm qua, Sửa đổi tên + % rồi Duyệt | Báo "máy bán áp từ <hôm nay>"; danh sách: Đang chạy, tên mới, bản tăng 1 |
| Máy bán: giỏ có mã của chương trình, đổi số lượng sau khi duyệt | Khuyến mại theo nội dung mới (≤ 30 giây) |
| Phiếu bán trước lúc duyệt | Giữ mức khuyến mại cũ |
| Chương trình áp từ ngày mai (chưa chạy), Sửa rồi Duyệt | Giữ ngày áp cũ (ngày mai); trạng thái Sắp chạy |
| Máy bán → Chính sách bán hàng | Tên / mô tả mới ngay sau khi duyệt |

Test tự động: `apps/api/test/nt-bh-081-sua-khuyen-mai-ap-ngay.test.ts` (ngày áp khi sửa, trạng thái + tên theo bản đang chạy, ca TGS_1226_01).
