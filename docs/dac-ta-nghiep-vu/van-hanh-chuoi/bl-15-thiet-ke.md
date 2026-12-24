# BL-15 — Hồ sơ đơn vị theo ngày, xem trước ảnh hưởng khi đổi cấp
<!-- [2026-12-24 05:42 PM kiennt] BL-15 — thiết kế trước khi viết mã (đóng góp) -->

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
| 6 | Đổi làm khác nhóm giá vốn, đơn vị công nợ hoặc mã số thuế có hiệu lực thì ngày hiệu lực phải là mùng 1 (KT06-C07, C08). Đơn vị chưa có chứng từ được miễn |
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
