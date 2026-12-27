# BL-15 — Hồ sơ đơn vị theo ngày, xem trước ảnh hưởng khi đổi cấp
<!-- [2026-12-24 05:42 PM kiennt] BL-15 — thiết kế trước khi viết mã (đóng góp) -->
<!-- [2026-12-27 11:28 AM Johnny Chu - Chu Hoàng Anh] BL-15 — lát 1 (API) xong, lane 1 làm thay theo lệnh chủ 27/12; luật 6 chủ chốt: nhắc, không chặn -->

> **Trạng thái 27/12/2026:** lát 1 (API) xong, xem §7. Còn lát 2 (màn DM16, TI16), xem §8.

Yêu cầu FR25, FR26, FR27; ca UAT25, UAT26, UAT27 và ca đổi đơn vị giữa ngày xuất và ngày nhận. Màn DM16, TI16.

## 1. Hiện trạng

- Cha, đơn vị công nợ và mã số thuế của đơn vị đã có phiên bản theo ngày (`org_link_versions`, `tax_id_versions`) và hàm tra tại ngày. Nhóm giá vốn (`branches.accounting_unit_id`) chỉ có giá trị hiện tại.
- Chưa có API gộp hồ sơ tại một ngày, chưa có bước xem trước ảnh hưởng.
- TI16 đã lọc được đơn vị "Chưa khai"; chưa có ca UAT27.
- **Ngày hiệu lực ở DM16 không có tác dụng.** Chạy thử ngày 24/12/2026 trên CSDL test:

| Thao tác ở `PATCH /api/v1/co-cau/units/:code` | Kết quả |
|---|---|
| Đổi cha, `validFrom` 2027-01-01 | 200; cây và nhóm giá vốn đổi ngay, phiên bản ghi từ 2026-12-24 |
| Đổi cha, `validFrom` 2026-01-01 | 200; phiên bản ghi từ 2026-12-24 |
| Đổi mã số thuế, `validFrom` 2027-01-01 | 200; đổi ngay, phiên bản ghi từ 2026-12-24 |

Nguyên nhân: `updateUnitIn` nhận `validFrom` nhưng không đặt biến phiên `ketoan.valid_from` mà trigger đọc. Trang Chi nhánh (`PATCH /api/v1/branches/:code` với `orgUnitCode`) có đặt biến này, nhưng cũng cập nhật cây hiện tại ngay cả khi ngày ở tương lai (đọc mã, chưa chạy thử).

## 2. Luật

| # | Luật |
|---|---|
| 1 | Ngày hiệu lực trước hôm nay (giờ Việt Nam) bị từ chối, không ghi gì |
| 2 | Ngày hôm nay: đổi ngay như cũ |
| 3 | Ngày tương lai: chỉ ghi phiên bản. Cây hiện tại, phân quyền, nhóm giá vốn giữ nguyên tới ngày đó |
| 4 | Đến ngày, hệ thống tự áp vào cây hiện tại. Chạy lại nhiều lần kết quả không đổi; máy chủ tắt qua ngày thì áp khi chạy lại |
| 5 | Lịch chưa tới ngày thì huỷ được, có nhật ký người huỷ. Đang có lịch thì phải huỷ trước khi đổi tiếp cùng quan hệ đó |
| 6 | Đổi làm khác nhóm giá vốn, đơn vị công nợ hoặc mã số thuế có hiệu lực mà ngày hiệu lực không phải mùng 1 (KT06-C07, C08): **nhắc, không chặn** (chủ dự án chốt 27/12/2026, R-GATE-9). Đơn vị chưa có chứng từ thì không nhắc. Chặn cứng là tuỳ chọn kế toán trưởng bật, làm ở đợt sau |
| 7 | Hai cửa DM16 và Chi nhánh dùng chung một hàm, cùng luật |
| 8 | Không sửa chứng từ, bút toán đã ghi |

## 3. Hàng đang đi khi đổi đơn vị

KT06-C06 ghi bên nhận theo đơn vị tại ngày nhận. R03 của Silk `accounting.internal-unit-boundary` ghi quyết định công nợ theo ngày xuất đầu tiên. Người dùng chốt ngày 24/12/2026: **giữ R03 cho bút toán**; ngày nhận chỉ dùng cho quản lý và người phụ trách. BL-15 không sửa `packages/kernel`.

## 4. API và màn hình

| Phần | Nội dung |
|---|---|
| Hồ sơ tại một ngày | Cấp quản lý, nhóm giá vốn, đơn vị công nợ, thuế; mỗi dòng nêu khai tại đơn vị hay kế thừa từ đâu, phiên bản từ ngày nào. Nhóm giá vốn ghi rõ là giá trị hiện tại vì chưa lưu theo ngày |
| Xem trước ảnh hưởng | Người mất và người thêm phạm vi, việc đang mở, từng phiếu và số lượng đang đi (cả hai chiều, không giới hạn 90 ngày), nhóm giá vốn, đơn vị công nợ, mã số thuế. Không ghi gì |
| DM16 | Tab hồ sơ có ô chọn ngày; form đổi cha hiện ảnh hưởng trước khi lưu; danh sách "Thay đổi đã lên lịch" có nút huỷ |
| TI16 | Từ dòng "Chưa khai" ở hồ sơ mở thẳng danh sách thiếu ánh xạ |

Quyền: xem hồ sơ cần `catalog:read`, trong phạm vi chi nhánh của người xem; xem trước, đổi và huỷ lịch cần `catalog:write`. Không trả giá vốn.

Không migration, không đổi `packages/`. Không sửa `queue.routes.ts`, `kiem-soat-chuoi.ts`, `loi.ts` (đang có người giữ): chỉ gọi hàm có sẵn, route mới gắn trong `co-cau.ts`.

## 5. Ca kiểm

- UAT25: ngày 31/12/2026 thuộc Phú Thọ, ngày 01/01/2027 thuộc Vĩnh Phúc.
- UAT26: nêu đúng người mất phạm vi và số hộp đang treo; ngày quá khứ bị từ chối.
- UAT27: đơn vị chưa khai nằm trong danh sách; khai xong thì rời danh sách và nghĩa vụ liên quan hết "chưa khai".
- KT06-C06: xuất trước ngày đổi, nhận sau ngày đổi: công nợ theo ngày xuất.
- Ngày tương lai không đổi cây, phân quyền, nhóm giá vốn trước hạn; đến ngày thì đổi; áp hai lần như một; huỷ lịch.
- Đổi giữa tháng làm khác nhóm giá vốn bị từ chối; đơn vị chưa có chứng từ thì được.
- Cùng các ca trên qua cửa Chi nhánh.

## 6. Ngoài phạm vi

- KT06-C02 đến C05, C09: chuyển nhiều cửa hàng một lần, tách và gộp chi nhánh, đóng cửa hàng, nhân viên chuyển đơn vị. Làm đợt sau.
- Tính lại giá vốn tháng cũ sau ngày đổi sẽ dùng nhóm mới, vì lõi đọc nhóm hiện tại. Cần yêu cầu riêng cho lane 1.
- Các lần đổi cha trước đây có thể đã ghi sai ngày. Nhật ký `co-cau-doi-cha` còn giữ ngày người dùng nhập (`apDung`) để rà; BL-15 không tự sửa dữ liệu cũ.

## 7. Lát 1 — API (xong 27/12/2026)

| Phần | Nơi | Ghi chú |
|---|---|---|
| Luật 1–5, 7 | `apps/api/src/modules/co-cau/lich-co-cau.ts` | Hai cửa (`co-cau.ts` `updateUnitIn`, `branch.service.ts` `updateIn`) gọi chung `cachDoi`, `doiCha`, `doiMst`. Ngày tương lai ghi phiên bản bằng `bizcity_put_link_version` / `bizcity_put_tax_version` có sẵn (0121), không đổi `branches` |
| Lịch | như trên | Không migration: lịch = phiên bản có `valid_from` muộn hơn ngày ghi (`changed_at`, giờ VN). `GET /api/v1/co-cau/lich`, `POST /api/v1/co-cau/lich/huy` (nhật ký `co-cau-doi-cha` ghi người huỷ) |
| Tự áp khi tới ngày | `apLich` + lịch lõi `bizcity.platform.co-cau-ap-lich` (hằng ngày) | Chỉ áp phiên bản là lịch, không đụng lệch cũ của dữ liệu trước BL-15. Áp lại như một; tắt máy qua ngày thì lần chạy sau áp bù |
| Hồ sơ tại ngày (FR25) | `ho-so-don-vi.ts`, `GET /api/v1/co-cau/units/:code/ho-so?ngay=` | Bốn quan hệ, căn cứ (khai tại đơn vị / kế thừa từ …), từ ngày. Giá vốn ghi rõ là giá trị hiện tại. Người giới hạn chi nhánh chỉ xem đơn vị trong phạm vi |
| Xem trước (FR26) | `anh-huong-doi-cap.ts`, `GET /api/v1/co-cau/units/:code/anh-huong` | Người mất / thêm phạm vi theo vùng (`org_unit`), việc mở có ghế ở đơn vị, hàng đang đi hai chiều (khung nhìn 0278), giá vốn, công nợ, MST, cảnh báo KT06-C07 / C08. Không ghi gì |
| Nghiệm thu | `apps/api/test/bl-15-ho-so-don-vi.test.ts` | API thật, PostgreSQL, `DB_SET_ROLE=ketoan_app`: UAT25, UAT26, UAT27, luật 2–7 (7 ca) |

Ngày trong test tính theo hôm nay (D = mùng 1 tháng sau), nên chạy được vào bất kỳ ngày nào.

## 8. Lát 2 — màn (xong 27/12/2026)
<!-- [2026-12-27 12:20 PM Johnny Chu - Chu Hoàng Anh] BL-15 lát 2 — màn DM16 / TI16 xong -->

| Phần | Nơi |
|---|---|
| DM16 tab **Hồ sơ theo ngày**: ô chọn ngày, bốn quan hệ kèm căn cứ và từ ngày; công nợ "Chưa khai" mở thẳng TI16 | `apps/web/src/features/catalog/co-cau/HoSoDonVi.tsx`, `ChiTiet.tsx` |
| DM16 **Thay đổi đã lên lịch**, huỷ hai bước | `HoSoDonVi.tsx` (`LichCho`) |
| Hộp sửa đơn vị: đổi Thuộc / MST thì hiện **Ảnh hưởng nếu lưu** trước khi bấm Lưu; lưu ngày tương lai báo "đã lên lịch" | `AnhHuongDoiCap.tsx`, `HopThoai.tsx` |
| TI16 nhận `?loc=chua-khai&date=` từ đường dẫn | `modules/thiet-lap/web/screens/DonViCongNoPage.tsx` |
| Hướng dẫn | `docs/huong-dan/so-do-to-chuc.md` › Đổi cấp, đổi MST theo ngày hiệu lực |
| Test màn | `apps/web/src/features/catalog/co-cau/bl-15-ho-so-don-vi.test.tsx` (render tĩnh; bằng chứng UAT vẫn là test API) |

## 9. Còn lại (ngoài UAT25–UAT27)

- Tuỳ chọn chặn cứng luật 6 cho kế toán trưởng (cài đặt), khi chủ dự án muốn.
- Ca KT06-C06 (xuất trước ngày đổi, nhận sau ngày đổi: công nợ theo ngày xuất, R03) chưa có test API; lõi không đổi.

