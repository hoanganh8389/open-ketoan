# Chuẩn khai báo chức năng và quyền (mọi phân hệ ERP)

<!-- [2026-12-21 11:45 PM Nguyễn Văn Thủy] HT12-CHUAN — P0-7: một tệp chuẩn cho đội: khai một lần, dùng chung menu, HT12, ma trận, nút, máy chủ, xuất JSON (đóng góp) -->

> **⚠ Từ 22/12/2026 tệp này đã được thay bằng [DANG-KY-CHUC-NANG.md](../../standard/phan-quyen/DANG-KY-CHUC-NANG.md) (ngắn, đúng mã hiện tại).** `extensions.screens[]`, `dangKyManHinh`, `menu.ts` phân hệ, `kiem-ke-quyen.mjs` đã bỏ; khai ở Sổ chức năng, chạy `npm run kiem:quyen`. Phần dưới giữ để tra lịch sử.
>
> **Đọc tệp này trước khi thêm bất kỳ màn, báo cáo, nút, nghiệp vụ nào** — ở Kế toán, Kho, Mua hàng, Bán hàng, Quỹ, Nhân sự, Lương hay phân hệ mới.
> Đưa nguyên tệp này cho trợ lý AI kèm yêu cầu, AI tự khai đúng chuẩn.
> Tài liệu chi tiết cũ (bảng hook H1–H14): [DANG-KY-QUYEN.md](../../standard/DANG-KY-QUYEN.md). Bảng theo dõi: [HT12-TIEN-DO.md](HT12-TIEN-DO.md).

## 0. Sổ chức năng — nơi khai gốc (từ 22/12/2026)

<!-- [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — Sổ chức năng thay kiem-ke.json (đóng góp) -->

Mọi chức năng của ERP (chứng từ, báo cáo, danh mục, tiện ích, thiết lập) **khai trước ở Sổ chức năng**: `modules/phan-quyen/so-chuc-nang/<phân-hệ>.json`, một tệp một phân hệ. Thứ tự: **MD nghiệp vụ → khai sổ → khai quyền (mục dưới) → code**. Người làm tự đặt mã `<phân-hệ>.<tên>`, dùng lại khoá quyền có sẵn nếu hợp. Luật "việc cần làm" (`viec`) khai cùng tệp. Menu, Bàn làm việc, HT12 › Sổ chức năng đều đọc từ đây (API `/api/v1/so-chuc-nang`, `/api/v1/khong-gian`). Tệp `kiem-ke.json` cũ đã bỏ.

## 1. Một câu

**Mỗi chức năng khai MỘT lần trong `bizcity.module.json` của phân hệ sở hữu nó** (mục `extensions.screens[]` + `permissions[]`). Từ khai báo đó hệ thống tự có: mục menu ẩn / hiện theo quyền, dòng trong bảng phân quyền HT12, cột trong ma trận so sánh, nút ẩn / hiện, máy chủ chặn khi bị Cấm, xuất / nhập JSON, kiểm kê. Không khai thì CI đỏ.

## 2. Bốn khái niệm, đừng trộn

| Khái niệm | Trả lời | Ở đâu |
|---|---|---|
| **Nhóm quyền** (vai trò) | Được làm **thao tác gì** trên **chức năng nào** | HT12 › Phân quyền (bảng kiểu Taxnet) |
| **Phân công** (ghế) | Nhóm quyền đó áp **ở đâu** (công ty / vùng / chi nhánh / shop / kho), **từ khi nào đến khi nào** | HT12 › Tài khoản › Phân công |
| **Trách nhiệm** | Hôm nay **phải hoàn tất** việc gì (chốt ca, nhận hàng…) | Bàn làm việc W01 |
| **Không gian làm việc** | Màn hình theo ghế đang chọn | Chọn ghế W02 — **không cấp quyền** |

Quyền khai ở tài liệu này là lớp **nhóm quyền**. Phạm vi nơi do phân công quyết, máy chủ lọc.

## 3. Mẫu khai báo (copy rồi sửa)

`apps/api/src/phan-he/<phân-hệ>/bizcity.module.json` (phân hệ cũ) hoặc `modules/<key>/bizcity.module.json` (module mới):

```json
{
  "permissions": [
    { "key": "nhan-su:payroll-read",   "label": "Bảng lương — xem",   "roles": ["chief_accountant", "accountant"], "risk": "low" },
    { "key": "nhan-su:payroll-create",   "label": "Bảng lương — thêm",  "roles": ["chief_accountant"], "risk": "low" },
    { "key": "nhan-su:bang-luong-sua",   "label": "Bảng lương — sửa",   "roles": ["chief_accountant"], "risk": "low" },
    { "key": "nhan-su:payroll-cancel",   "label": "Bảng lương — huỷ",   "roles": ["chief_accountant"], "risk": "high" },
    { "key": "nhan-su:payroll-approve", "label": "Bảng lương — duyệt", "roles": [], "risk": "high" },
    { "key": "nhan-su:bang-luong-in",    "label": "Bảng lương — in",    "roles": ["chief_accountant", "accountant"], "risk": "low" },
    { "key": "nhan-su:bang-luong-xuat",  "label": "Bảng lương — xuất Excel", "roles": ["chief_accountant"], "risk": "high" },
    { "key": "nhan-su:bang-luong-chot",  "label": "Bảng lương — chốt kỳ lương", "roles": [], "risk": "high" }
  ],
  "extensions": {
    "screens": [
      {
        "key": "nhan-su.bang-luong",
        "code": "NS12",
        "group": "Nhân sự",
        "label": "Bảng lương",
        "path": "/app/nhan-su/bang-luong",
        "kind": "chung-tu",
        "operations": {
          "xem":   { "permission": "nhan-su:payroll-read",   "label": "Xem",   "kind": "xem" },
          "them":  { "permission": "nhan-su:payroll-create",   "label": "Thêm",  "kind": "ghi" },
          "sua":   { "permission": "nhan-su:bang-luong-sua",   "label": "Sửa",   "kind": "ghi" },
          "huy":   { "permission": "nhan-su:payroll-cancel",   "label": "Huỷ",   "kind": "huy" },
          "duyet": { "permission": "nhan-su:payroll-approve", "label": "Duyệt", "kind": "ghi" },
          "in":    { "permission": "nhan-su:bang-luong-in",    "label": "In",    "kind": "xuat" },
          "xuat":  { "permission": "nhan-su:bang-luong-xuat",  "label": "Xuất Excel", "kind": "xuat" },
          "chot":  { "permission": "nhan-su:bang-luong-chot",  "label": "Chốt kỳ lương", "kind": "ghi" }
        }
      }
    ]
  }
}
```

Báo cáo (chỉ Xem · In · Xuất, nằm trong cây "Báo cáo" của HT12):

```json
{ "key": "nhan-su.bc-quy-luong", "code": "NS40", "group": "Nhân sự", "label": "Tổng hợp quỹ lương theo chi nhánh",
  "path": "/app/nhan-su/bao-cao/quy-luong", "kind": "bao-cao", "parent": "Báo cáo lương",
  "operations": {
    "xem":  { "permission": "nhan-su:bc-quy-luong-xem",  "label": "Xem",        "kind": "xuat", "routes": ["GET /api/v1/nhan-su/bao-cao/quy-luong"] },
    "in":   { "permission": "nhan-su:bc-quy-luong-in",   "label": "In",         "kind": "xuat" },
    "xuat": { "permission": "nhan-su:bc-quy-luong-xuat", "label": "Xuất Excel", "kind": "xuat" } } }
```

## 4. Luật đặt (bắt buộc)

| Phần | Luật |
|---|---|
| `key` chức năng | `<module>.<chức-năng>` — chữ thường, gạch nối. **Không đổi sau khi phát hành** (nhóm quyền đã lưu trỏ vào). |
| `code` | Mã màn hiện trên menu (NS12, KHO01…). Một chức năng một mã. |
| `group` | Tên phân hệ hiện ở HT12 (Kho, Nhân sự, Lương…). Là **khối** trong bảng phân quyền. |
| `kind` | `chung-tu` · `bao-cao` · `danh-muc` · `tien-ich` · `thiet-lap` · `bieu-do`. Báo cáo bắt buộc `bao-cao` (test kiểm). |
| `parent` | Cây cha của báo cáo, phân cách `/` (vd `Báo cáo lương/Theo chi nhánh`). |
| Khoá thao tác | Dùng **cột chuẩn** khi đúng nghĩa: `xem` · `them` · `sua` · `xoa` / `huy` · `duyet` · `in` · `nhap` · `xuat`. Thao tác khác đặt camelCase (`chot`, `duyetXuat`, `xacNhanNhan`…) → hiện thành **quyền riêng** ngay dưới dòng. **Không ép** thao tác riêng vào cột chuẩn, không gộp nhiều bước duyệt vào một quyền. |
| `kind` thao tác | `xem` (đọc) · `ghi` (thêm / sửa / duyệt / nút ghi) · `huy` (huỷ / xoá nháp) · `xuat` (in, xuất, và **mọi thao tác của báo cáo**). |
| Tên quyền | `<module>:<chức-năng>-<việc>`, việc ∈ `xem · lap · sua · xoa · huy · duyet · bo-duyet · in · nhap · xuat` hoặc động từ riêng. Tiền tố phải là `key` của manifest. |
| `risk` | `high` cho: duyệt chi tiền, huỷ chứng từ đã ghi sổ, xoá, xuất dữ liệu nhạy cảm (lương, giá vốn), khoá sổ. Quyền `high` **không** được chọn nhanh ở HT12 và Cho phải nhập lại mật khẩu. |
| `roles` | Vai trò mặc định có quyền. **Mới thì để hẹp** (mặc định cấm). Không thêm `staff` trừ khi nhân viên cửa hàng thật sự cần. |
| `routes` (của thao tác) | Lệnh API **riêng** của thao tác, dạng `"GET /api/v1/reports/quy-luong"`. Bị Cấm thao tác → máy chủ trả 403 ở lệnh đó; có quyền thao tác → được mượn quyền gốc rủi ro thấp trong đúng lệnh. **Chỉ khai lệnh dùng riêng cho chức năng này** — lệnh dùng chung nhiều báo cáo mà khai vào một báo cáo sẽ chặn oan báo cáo khác. |
| `inherit` | Chỉ dùng khi khai bổ sung cho chức năng **đang chạy** của phân hệ cũ: `true` = quyền Core kéo theo để không ai mất quyền (xem ← `documents:read`, ghi / huỷ ← `documents:write`, xuất ← `reports:read`). Chức năng mới: **không** đặt. |

## 5. Ba nơi phải nối (khai xong chưa đủ)

1. **Máy chủ chặn trong chính lệnh nghiệp vụ** — không bao giờ tin giao diện:
   - module mới: `defineAction({ permission: 'nhan-su:payroll-approve', … })` — mỗi action một quyền, đúng thao tác.
   - phân hệ cũ: `preHandler: requirePermission(quyenThaoTac('nhan-su.bang-luong', 'duyet'))`.
   - quy trình nhiều bước: mỗi bước một thao tác (`duyetXuat`, `xacNhanNhan`, `duyetNhan`), không suy quyền duyệt từ quyền sửa; tách người lập – người duyệt (`sod`) kiểm theo **danh tính**, không theo vai.
2. **Phạm vi dữ liệu** (mỗi tài khoản gắn nơi được giao — chi nhánh / vùng ở HT12 › Tài khoản › Phân công; đơn vị bật mức **Chặt** thì chưa giao nơi = không thấy số liệu, đóng mặc định; Chủ đơn vị và người đánh dấu *Toàn đơn vị* mọi nơi) — danh sách / báo cáo / xuất tệp lọc theo nơi được giao **trong câu truy vấn**, trước khi đếm, cộng tiền, phân trang (tham số `branchCodes`, `ctx.branchScope`). Bản ghi theo mã: khai `branchOf` / `dangKyChiNhanhBanGhi`. Chuyển kho: xét **đúng đầu** (bên xuất / bên nhận) theo từng bước.
3. **Giao diện** — nút theo quyền: phân hệ cũ `const tt = useThaoTac('nhan-su.bang-luong'); {tt.duyet && <button>Duyệt</button>}`; module mới `permission` của mục menu / route. Ẩn nút **không thay** bước 1.

## 6. Quy trình thêm một chức năng (theo thứ tự)

1. Viết khai báo §3 vào manifest của phân hệ sở hữu (nghiệp vụ thuộc đâu thì khai ở đó; mới và độc lập → module mới `modules/<key>/`).
2. Nối máy chủ, phạm vi, giao diện §5.
3. Chạy:
   ```bash
   node modules/phan-quyen/test/kiem-ke-quyen.mjs                       # menu × khai quyền × Sổ chức năng, phải 0 "thiếu" và 0 "thiếu sổ"
   cd apps/api && npx vitest run test/so-chuc-nang.test.ts test/phan-quyen-khai-bao-chuc-nang.test.ts test/phan-quyen-dang-ky.test.ts
   UPDATE_AUTHZ=1 npx vitest run test/authz-manifest.test.ts   # ghi lại bizcity.authz.json, commit cùng PR
   ```
4. Mở HT12 › Phân quyền › một nhóm quyền: dòng mới hiện đúng khối, đúng cột, quyền riêng đúng tên. Quyền mới **chưa được cấp** cho nhóm nào ngoài `roles` đã khai.
5. Viết test của chức năng: người có quyền làm được, người bị Cấm nhận 403, người khác nơi không thấy dữ liệu.

Trang đọc công khai có chủ đích (hướng dẫn, căn cứ pháp lý) → thêm vào `docs/standard/phan-quyen/ngoai-le.json` kèm lý do, không khai quyền.

## 7. Bảng phân quyền HT12 đọc khai báo thế nào

- **Khối** = `group` (phân hệ). Mỗi khối có công tắc **Toàn quyền** (bật mọi quyền không nhạy cảm của khối).
- **Dòng** = chức năng. **Cột** = thao tác chuẩn mà khối có dùng; cột cuối **Tất cả**. Ô chức năng không có thao tác đó **để trống**.
- **Quyền riêng** hiện thành ô tích có chữ ngay dưới dòng (như "Gửi yêu cầu · Duyệt xuất · Xác nhận nhận").
- Mọi `kind: "bao-cao"` gom vào khối **Báo cáo**, xếp cây: phân hệ → `parent` → báo cáo; cột Xem · In · Xuất.
- Tìm không dấu, lọc "Chỉ hiện quyền đã cấp", chọn theo ô / dòng / cột / khối; chọn nhanh **không** tick quyền `risk: high`.

## 8. Xuất / nhập JSON (`bizcity_quyen@1`)

HT12 › Phân quyền › **Xuất JSON** tải mọi nhóm quyền của đơn vị + danh mục chức năng; **Nhập JSON** đọc tệp, **xem trước** từng nhóm (tạo mới / đổi luật / gỡ luật / quyền lạ bỏ qua) rồi mới ghi. **Nhân bản** dùng cùng đường. Vai trò hệ thống không nhập được.

```json
{ "schema": "bizcity_quyen@1", "xuat_luc": "2026-12-21T15:45:00Z", "nguon": "open-ketoan",
  "nhom": [ { "ma": "r-thu-ngan", "ten": "Thu ngân", "loai": "job", "vai_nen": "staff",
              "cho": ["pos:ca-xem", "pos:ca-mo"], "cam": ["kho:transfer-cancel"] } ],
  "chuc_nang": [ { "key": "kho.chuyen-kho", "ma": "KHO01", "nhom": "Kho", "nhan": "Phiếu chuyển kho", "duong_dan": "/kho/chuyen-kho",
                   "thao_tac": { "xem": "kho:transfer-read", "them": "kho:transfer-create" } } ] }
```

Hệ thống khác (POS, app di động, công cụ ngoài) đọc quyền **qua API**, không chép bảng: `GET /api/v1/permissions` (danh mục chức năng), `GET /auth/me` (quyền hiệu lực của người đang đăng nhập). POS đăng nhập một lần chỉ để nhận diện; quyền lấy ở ERP.

## 9. Không được

- Không viết cứng tên quyền trong giao diện, không tạo bảng phân quyền riêng của phân hệ.
- Không cấp quyền rộng (`documents:read`, `catalog:read`) chỉ để một người vào được màn — khai quyền xem riêng của màn.
- Không suy quyền duyệt từ quyền sửa; không cho quyền kế thừa tự mở quyền kho; không biến quyền Hạn chế thành quyền Cho.
- Không đổi `key` / tên quyền đã phát hành; muốn đổi nghĩa thì thêm quyền mới và đánh dấu quyền cũ.
- Không gộp nhiều bước vòng đời chứng từ vào một quyền cho gọn.

## 10. Lời nhắn cho trợ lý AI

Khi được nhờ "thêm màn / báo cáo / nút / phân hệ": (1) xác định phân hệ sở hữu; (2) viết khai báo §3 đủ thao tác thật của màn theo vòng đời chứng từ; (3) nối §5; (4) chạy lệnh §6.3 và sửa tới khi ĐẠT; (5) trong mô tả PR ghi bảng *chức năng · thao tác · quyền · vai mặc định · risk*.
