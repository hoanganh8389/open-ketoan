<!-- [2026-12-21 02:47 PM Võ Hoàng] BL-23 — thiết kế dải ghế, đổi ghế, xem trước ảnh hưởng (lane 2) và yêu cầu cho lane 1 (đóng góp) -->
# BL-23 — Dải ghế, đổi ghế, xem trước ảnh hưởng

Việc: [BACKLOG BL-23](../van-hanh-chuoi/BACKLOG.md). Đặc tả: [không gian làm việc](khong-gian-lam-viec.md) (W01, W02; FR63, FR66, FR67; UAT63, UAT66, UAT67). Mockup đã duyệt: `anh/ba/w01.png`, `anh/ba/w02.png`. Người làm: lane 2. Người dùng chọn hướng "lane 2 tự viết cả API đọc ghế" ngày 21/12/2026.

## 1. Vấn đề

Đặc tả gọi **ghế** là một vai trò, ở một phạm vi, trong một khoảng thời gian, ví dụ "Kế toán chi nhánh, CN Phú Thọ, đến hết 19/12". Giao diện hiện chỉ có "chi nhánh đang làm việc": không nói người dùng đang thao tác với tư cách nào, không hiện ghế sắp hết hay đã hết, đổi chi nhánh không báo trước thẻ nào sẽ mất quyền.

Máy chủ cũng chưa có API trả "ghế của tôi". `GET /api/v1/quyen-chi-nhanh` chỉ trả danh sách chi nhánh được làm và quyền thêm theo chi nhánh, không có tên vai trò, hạn, hay ghế đã hết.

## 2. Phạm vi của BL-23 (lane 2) và phần chờ lane 1

| Ca | Phần | Ai làm |
|---|---|---|
| UAT63 (nửa đầu) | Dải ghế trên hàng thẻ: ghế đang ngồi, phạm vi, ngày hết; ghế khác đang giữ | lane 2 |
| UAT63 (nửa sau) | Uỷ quyền hết đúng **giờ** thì tự rời ghế, có thông báo | chờ Δ1 (L1-16, L1-17), rồi L2-01 |
| UAT66 (hiện) | Ghế hết hạn, chưa tới ngày, bị thu hồi vẫn hiện, có lý do, không chọn được | lane 2 (API đọc ở §3) |
| UAT66 (máy chủ) | Gọi thẳng API với ghế đó bị từ chối | Hiện có: chi nhánh ngoài phạm vi bị chặn bằng `BRANCH_OUT_OF_SCOPE`, và vai trò hết hạn không còn cấp quyền (lõi chỉ tính dòng còn hiệu lực). lane 2 viết test chứng minh. Phần "một ghế cho mỗi thao tác ghi" (Q-11) chờ lane 1 (§6) |
| UAT67 | Đổi chi nhánh / ghế: thẻ tự xét lại quyền (dùng tiếp / chỉ xem / khoá), quyền máy chủ khớp tình trạng đó. Đề cũ: "Trước khi chuyển, danh sách từng thẻ: dùng tiếp, cần ghế khác, chỉ xem, khoá; sau khi chuyển đúng như đã báo" <!-- [2026-12-26 12:10 AM Võ Hoàng] BL-23 — đề UAT67 viết lại: hộp "Đổi nơi làm việc" và bảng báo trước từng thẻ đã gỡ ở commit 53d2fd376 (HT12-CHUAN, 22/12) (đóng góp) --> | lane 2 |

BL-23 chỉ lên ✅ khi đủ UAT63, UAT66, UAT67. Phần chờ lane 1 không làm thì BL-23 giữ 🟡, ghi rõ ca nào còn chờ.

## 3. API đọc ghế (chỉ đọc, của chính người gọi)

`GET /api/v1/quyen-chi-nhanh/ghe-cua-toi`, viết trong `apps/api/src/modules/access/quyen-chi-nhanh.ts` (cùng plugin), gác như route chị em `GET /api/v1/quyen-chi-nhanh`: `requirePermission('catalog:read')`, chỉ người dùng (khoá API: 401), chỉ trả ghế của chính người gọi. Không thêm bảng, không migration, không đổi `packages/**`, không đổi hợp đồng dùng chung; kiểu trả về khai trong module và ở `apps/web/src/lib/ghe.ts`. (đề xuất)

```jsonc
{
  "homNay": "2026-12-21",              // ngày theo giờ Việt Nam
  "ghe": [
    {
      "id": "chinh",                     // "chinh" = vai trò chính (users.role); còn lại = id dòng user_role_assignments
      "vaiTro": "accountant",            // mã vai trò hệ thống, hoặc null khi là vai trò của đơn vị
      "vaiTroDonVi": null,               // id tenant_roles khi là vai trò của đơn vị
      "ten": "Kế toán",                  // tên hiển thị
      "loai": "vai-tro",                 // "vai-tro" | "han-che" (vai trò Hạn chế: chỉ trừ quyền)
      "phamVi": { "kieu": "branch", "ma": "CN02", "ten": "CN Phú Thọ", "chiNhanh": ["CN02"] },
                                         // kieu: tenant | branch | warehouse | org_unit; tenant ⇒ chiNhanh = null (mọi chi nhánh)
      "tuNgay": "2026-07-01", "denNgay": null,
      "trangThai": "hieu-luc",           // hieu-luc | chua-toi | het-han | thu-hoi | vai-tro-ngung
      "lyDo": null                       // lý do thu hồi (revoke_reason) khi trangThai = thu-hoi
    }
  ]
}
```

Luật đọc:

- Trạng thái tính theo ngày Việt Nam, đúng như lõi tính quyền (`valid_from <= hôm nay <= valid_to`, chưa thu hồi, vai trò của đơn vị còn bật). Giờ phút chưa có cho tới Δ1.
- Ghế đã hết hạn, bị thu hồi, vai trò ngừng: chỉ trả các dòng có ngày kết thúc / thu hồi trong **30 ngày** gần nhất, để danh sách không dài theo lịch sử. Ghế chưa tới ngày: trả hết.
- Tên phạm vi đọc từ `branches` / `warehouses` của đơn vị; phạm vi `org_unit` trả mã nút và các chi nhánh trong cây con (khai triển như lõi, `lanGanTheoChiNhanh`).
- Không trả quyền chi tiết của từng ghế: quyền theo chi nhánh đã có ở `GET /api/v1/quyen-chi-nhanh`. Không trả người cấp, lý do cấp (R-LOG-4 / ít dữ liệu nhất).

Kiểm: test API `apps/api/test/bl-23-ghe-cua-toi.test.ts` trên CSDL test: đủ năm trạng thái, chỉ ghế của người gọi, khoá API bị từ chối, và UAT66 phần máy chủ (gửi `X-Chi-Nhanh` của ghế đã hết hạn ⇒ 403 `BRANCH_OUT_OF_SCOPE` với người bị giới hạn chi nhánh; quyền của vai trò hết hạn không còn trong phiên). (đề xuất)

## 4. Giao diện

- **Dải ghế** (`strip` của `TabWorkspace`, cạnh dải nhóm hiện có): "Ghế: <tên> @ <phạm vi> · đến <ngày>"; có ghế khác còn hiệu lực thì "Ghế khác đang giữ: …"; nút "Đổi nơi làm việc". Không có ghế hiệu lực nào ngoài vai trò chính thì dải chỉ nêu vai trò chính và chi nhánh đang làm việc.
- **Hộp "Đổi nơi làm việc"** thay hộp "Chuyển chi nhánh làm việc" hiện tại, theo mockup W02:
  - trái: các ghế của tôi, nhãn Đang ngồi / Đang hiệu lực / Chưa tới ngày (từ ngày …) / Hết hạn (ngày …) / Thu hồi (lý do); ba trạng thái cuối mờ, có `title` nói lý do, không chọn được;
  - ghế phạm vi cả đơn vị hoặc vùng nhiều chi nhánh: chọn tiếp chi nhánh trong phạm vi bằng danh sách chi nhánh hiện có (`ChonChiNhanh`);
  - phải: "Nếu chuyển sang: …", đếm và bảng từng thẻ đang mở: Thẻ, Tình trạng (Dùng tiếp / Chỉ xem / Khoá / Cần ghế khác), Vì sao; nút "Chuyển sang ghế này".
- **Ghế đang ngồi** = ghế đã chọn, nhớ theo người dùng (cùng kiểu khoá với chi nhánh làm việc); chi nhánh làm việc đặt theo ghế. Ghế đang ngồi hết hiệu lực khi tải lại ⇒ về ghế hiệu lực đầu tiên (như `NutChiNhanh` đang làm với chi nhánh).
- **Tính tình trạng thẻ** (hàm thuần, `apps/web/src/lib/ghe.ts`): thẻ → màn đăng ký (`GET /api/v1/man-hinh`, khớp `duongDan`) → quyền `xem` và các quyền ghi; quyền ở chi nhánh đích = quyền toàn đơn vị + quyền thêm tại chi nhánh đó − Cấm tại chi nhánh đó (cùng công thức `can()` trong `lib/auth.tsx`, cùng công thức máy chủ). Còn `xem` và mọi quyền ghi ⇒ Dùng tiếp; còn `xem`, mất quyền ghi ⇒ Chỉ xem; mất `xem` nhưng có ở ghế hiệu lực khác ⇒ Cần ghế khác (nêu ghế); không ghế nào có ⇒ Khoá. Màn chưa đăng ký ⇒ Dùng tiếp, ghi rõ "chưa đăng ký quyền theo màn" ở cột Vì sao. (đề xuất)
- Chữ mới qua `t()` vùng `bang` (vi + en). Nút khoá có `title` (SC-UI-1). Không đổi `TongQuanPage.tsx` (lane 3), không đổi `layout/rail/**` (lane 4).

Kiểm: test `apps/web/src/lib/bl-23-ghe.test.ts` (UAT66 phần hiện, UAT67: bốn tình trạng và "sau khi chuyển đúng như đã báo" — cùng hàm tính trước và sau); ảnh màn trên bản cài local. (đề xuất)

<!-- [2026-12-26 12:10 AM Võ Hoàng] BL-23 — bằng chứng UAT67 theo đề mới (đóng góp) -->
UAT67 theo đề mới (26/12): test API `apps/api/test/uat67-bl-23-doi-ghe-may-chu.test.ts` — tình trạng thẻ tính từ quyền máy chủ trả (`/auth/me`, `GET /api/v1/quyen-chi-nhanh`) khớp điều máy chủ cho làm khi đổi CN02 → CN03 → CN04 → CN02. Hộp báo trước ở §4 đã gỡ (53d2fd376); dựng lại thì xem H2-5 ở [h1-kiem-ke-workspace.md](h1-kiem-ke-workspace.md).

## 5. Ảnh hưởng

- Thêm một route đọc trong `modules/access/quyen-chi-nhanh.ts` (tệp framework đã có chữ ký; phần đổi có dấu R-SIG của người làm, không tạo tệp framework mới). Không đổi route, quyền, bảng, hợp đồng có sẵn; không đổi đường tính quyền của máy chủ.
- Hộp chuyển chi nhánh cũ được thay; HT04 (`ChiNhanhLamViecPage`) vẫn dùng `ChonChiNhanh` như cũ.
- Người chỉ có vai trò chính, không có dòng gán nào: thấy một ghế (vai trò chính, cả đơn vị) và chọn chi nhánh như hiện nay.

## 6. Yêu cầu cho lane 1

Phần dưới đụng lõi phân quyền và đường tính quyền của máy chủ; lane 2 không làm (CACH-LAM, RULE-FLOW §3).

| Mã | Yêu cầu | Cho ca | Ghi chú |
|---|---|---|---|
| YC-L1-BL23-1 | Máy chủ nhận **một ghế cho mỗi thao tác ghi** (Q-11 đã chốt): yêu cầu mang ghế đang ngồi (vd header `X-Ghe: <id>`), quyền ghi chỉ lấy từ ghế đó; ghế hết hạn / thu hồi / không phải của người gọi ⇒ từ chối có mã lỗi riêng. Đọc và đếm việc vẫn tính mọi ghế | UAT66, R13 | Giao diện đã có id ghế ở §3 để gửi khi máy chủ nhận |
| YC-L1-BL23-2 | Giờ bắt đầu / giờ hết của ghế (Δ1) trong open-ketoan, để ghế uỷ quyền rời đúng giờ | UAT63, L2-01 | Phụ thuộc L1-16, L1-17 |
| YC-L1-BL23-3 | Nhật ký đổi ghế (người, ghế, máy, giờ), chỉ thêm | UAT83 (BL-29) | Không chặn BL-23 |

## 7. Còn để ngỏ

- Ngưỡng 30 ngày cho ghế đã hết hạn ở §3 là đề xuất của lane 2; đổi được mà không đổi khuôn trả về.
- Thẻ "Mở từ ghế" như mockup cần nhớ ghế lúc mở thẻ; BL-23 chưa ghi cột này (thuộc BL-26 xét lại quyền thẻ khi đổi ghế).
