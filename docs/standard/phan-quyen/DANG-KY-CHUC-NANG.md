# Đăng ký chức năng và quyền
<!-- [2026-12-22 Nguyễn Văn Thủy] KHUNG-ERP — hướng dẫn ngắn: Sổ chức năng là nơi khai duy nhất, cổng quyền chặn khi đẩy (đóng góp) -->

> Phân quyền là trái tim của hệ thống. **Chức năng, nút, khoá quyền, vòng đời chứng từ — khai ở MỘT chỗ: Sổ chức năng.** Menu, tên màn, HT12, Bàn làm việc, máy chủ chặn quyền, duyệt chứng từ đều đọc từ đó.
> Làm tính năng mới: **khai sổ trước, code sau, chạy cổng trước khi đẩy.** Khai sai thì người khai sửa; git giữ vết, cả team cùng thấy.

## 1. Khai ở đâu

| Tệp | Nội dung |
|---|---|
| `modules/phan-quyen/so-chuc-nang/<phân-hệ>.json` | Một phân hệ = một nhóm menu trái: `phanHe`, `chucNang[]`, `viec[]` |
| `modules/phan-quyen/so-chuc-nang/_danh-muc-quyen.json` | Ảnh chụp mọi khoá quyền có trong mã. **Không sửa tay**, sinh lại (mục 3) |
| `modules/phan-quyen/so-chuc-nang/_quyen-nen.json` | Khoá dùng chung, không thuộc màn nào (khoá máy ngoài, cửa nạp API…). Mỗi khoá có `lyDo` |
| `permissions[]` của `bizcity.module.json` | **Bản sinh** từ sổ (`npm run sinh:quyen`). Không sửa tay — cổng Q11 chặn |

Không còn chỗ khai nào khác. Cấm: tệp `*.workflow.yaml`, `dangKyManHinh(...)` trong mã, `extensions.screens` trong manifest, `menu.ts` của phân hệ, bảng tên màn riêng. Menu `menu:` trong `modules/<key>/web/index.tsx` vẫn có (SDK bắt buộc) nhưng phải khớp sổ.

## 2. Một chức năng

```json
{
  "id": "kho.chuyen-kho",            // <module>.<tên-ngắn>, không đổi về sau (pin, phân quyền bám theo)
  "ma": "KHO01",                     // mã màn, không trùng; gõ Ctrl+K để mở
  "maCu": [],                        // mã cũ nếu đổi mã
  "ten": "Chuyển kho",
  "loai": "chung-tu",                // chung-tu | bao-cao | danh-muc | tien-ich | thiet-lap | bieu-do
  "phanHe": "kho", "nhom": "Nghiệp vụ", "thuTu": 100,   // chỗ trên menu trái (khu: "bao-cao" = trang Báo cáo)
  "module": "kho",                   // phân hệ máy chủ: tắt phân hệ thì màn ẩn
  "duongDan": "/kho/chuyen-kho",
  "thaoTac": {                       // mỗi nút làm thay đổi dữ liệu là một thao tác
    "xem":  { "quyen": "kho:chuyen-kho-xem",  "nhan": "Xem",  "loai": "xem",
              "moTa": "Xem phiếu chuyển kho", "ruiRo": "low", "vaiTro": ["owner", "accountant"] },  // khai khoá (một lần)
    "lap":  { "quyen": "kho:chuyen-kho-lap",  "nhan": "Lập",  "loai": "ghi", "moTa": "Lập phiếu chuyển kho", "ruiRo": "low",
              "lenh": ["POST /api/v1/kho/chuyen-kho"] },
    "duyet":{ "quyen": "kho:chuyen-kho-duyet","nhan": "Duyệt","loai": "ghi", "moTa": "Duyệt chuyển kho", "ruiRo": "high" }
  },
  "vongDoi": { ... },               // chứng từ có vòng đời: mục 2b
  "phamVi": "chi-nhanh",             // chi-nhanh: dữ liệu theo chi nhánh của người dùng trên cây tổ chức | toan-don-vi
  "phuTrach": { "nghiepVu": "Tên kế toán", "kyThuat": "Tên lập trình viên" },
  "trangThai": "dang-dung",          // dang-dung | khong-tren-menu | ngoai-le | chua-khai-quyen | ngung
  "taiLieu": "docs/nghiep-vu/xx.md"
}
```

**Khoá quyền khai ngay ở thao tác**: `moTa` (tên quyền hiện ở HT12), `ruiRo` (low | medium | high), `vaiTro` (vai trò được cấp sẵn). Mỗi khoá khai **đúng một lần** — ở thao tác đầu tiên dùng nó; thao tác khác dùng lại chỉ ghi `quyen`. Khoá không thuộc màn nào khai ở `_quyen-nen.json` (kèm `lyDo`). Quyền Core (`documents:*`, `catalog:*`…) không khai lại.

Tuỳ chọn: `hienO` (hiện thêm ở phân hệ khác), `duongDanMenu` / `tenMenu` (mục menu có tham số), `anMenu` (mở từ màn khác), `khoaMenu` (khoá cũ để giữ ghim, bản dịch), `lenh` (lệnh lõi dùng chung mà thao tác gác), `goc` (quyền lõi rủi ro cao vẫn bắt buộc), `moiNguoiXem: true` (cố ý không khai `xem`).

## 2b. Chứng từ có vòng đời (Nháp → Duyệt → Điều chỉnh → Huỷ…)

Vòng đời khai **ngay trong chức năng** (`"vongDoi"`), theo khuôn workflow của lõi. Mỗi loại chứng từ tự chọn bước của mình — linh hoạt mà vẫn một khuôn, cạnh thao tác + khoá quyền gác từng bước.

```json
"vongDoi": {
  "type": "kho.chuyen-kho", "label": "Phiếu chuyển kho",
  "ghiChu": ["Tuỳ chọn: ghi chú cho người đọc"],
  "states": {                                   // group: draft | pending | approved | in_progress | done | cancelled
    "nhap":     { "group": "draft",     "label": "Nháp" },
    "cho_duyet":{ "group": "pending",   "label": "Chờ duyệt" },
    "ghi_so":   { "group": "approved",  "label": "Ghi sổ" },
    "huy":      { "group": "cancelled", "label": "Đã huỷ" }
  },
  "transitions": {                              // permission = khoá của một thao tác ở trên
    "gui-duyet": { "title": "Gửi duyệt", "from": ["nhap"], "to": "cho_duyet", "permission": "kho:chuyen-kho-lap" },
    "duyet":     { "title": "Duyệt", "from": ["cho_duyet"], "to": "ghi_so", "permission": "kho:chuyen-kho-duyet", "ledger": true, "sod": true },
    "tra-lai":   { "title": "Trả lại", "from": ["cho_duyet"], "to": "nhap", "permission": "kho:chuyen-kho-duyet", "requires": ["reason"] },
    "huy":       { "title": "Huỷ", "from": ["ghi_so"], "to": "huy", "permission": "kho:chuyen-kho-duyet", "ledger": true, "requires": ["reason"] }
  }
}
```

| Tuỳ chọn của bước | Nghĩa |
|---|---|
| `requires: [reason]` | Bắt nhập lý do |
| `ledger: true` | Bước chạm sổ (ghi sổ / đảo bút toán) |
| `sod: true` / `warn` | Người lập không được tự duyệt / chỉ ghi dấu |
| `levels: [...]` | Duyệt nhiều cấp, mỗi cấp một khoá quyền |
| `blocked` | Câu báo khi bấm sai trạng thái |

Luật đã chốt: **sửa sau ghi sổ = lập điều chỉnh** (phiếu mới tham chiếu phiếu gốc), **huỷ = đảo bút toán**, không xoá phiếu đã ghi sổ.
Máy chủ nạp bằng `vongDoiTuSo("<type>")` (apps/api/src/modules/access/vong-doi.ts) rồi chạy `.plan(verb, phieu, nguoi)`; giao diện hỏi `.allowed(...)` để chỉ hiện nút người đó bấm được. Xem toàn bộ vòng đời dạng JSON: `GET /api/v1/so-chuc-nang/vong-doi`, HT12 › Sổ chức năng cột **Vòng đời**.

## 3. Bốn bước khi làm tính năng

1. **Tài liệu**: ghi nghiệp vụ ở `docs/nghiep-vu/` (đủ để người khác hiểu).
2. **Khai sổ**: thêm chức năng + thao tác (khoá mới thì kèm `moTa`, `ruiRo`, `vaiTro`) + `vongDoi` nếu là chứng từ → sinh manifest và danh mục:
   `npm run sinh:quyen` rồi `cd apps/api && GHI_DANH_MUC=1 node ../../node_modules/vitest/vitest.mjs run test/cong-quyen.test.ts`
3. **Code**: máy chủ gác `requirePermission(quyenThaoTac('<id>', '<thao tác>'))`; giao diện ẩn / hiện nút bằng `useThaoTac('<id>')`. Không viết cứng tên quyền ở giao diện.
4. **Chạy cổng**: `npm run kiem:quyen` (hook trước khi đẩy cũng chạy, đỏ là chặn).

## 4. Cổng quyền chặn gì (`scripts/cong-quyen.mjs`)

| Luật | Đỏ khi |
|---|---|
| Q1 | Sai khuôn: thiếu trường, loại / trạng thái lạ, màn đang dùng không có `xem` |
| Q2 | Trùng id, mã, đường dẫn |
| Q3 | Thao tác dùng khoá không có trong danh mục |
| Q4 | Khoá trong danh mục không thuộc thao tác nào và không ở quyền nền (quyền mồ côi) |
| Q5 | `hienO`, thẻ, việc trỏ tới thứ không có |
| Q6 | Khai màn ở chỗ khác (`dangKyManHinh`, `extensions.screens`) |
| Q7 | Menu module SDK lệch sổ (đường dẫn, mã) |
| Q8 | Chức năng thêm / sửa không ghi `phuTrach.kyThuat` |
| Q9 | Đang bật ký duyệt mà chức năng thêm / sửa chưa có `duyet` |
| Q10 | Vòng đời sai khuôn / trùng type / còn tệp `*.workflow.yaml`; bước gác bằng khoá không thuộc thao tác của chức năng (quyền chung chỉ nhắc) |
| Q11 | Khoá module chưa khai / khai hai nơi / thiếu `moTa`, `ruiRo`; khai lại quyền Core; manifest `permissions[]` lệch sổ (sửa tay) |

Cổng in **vết**: chức năng thêm / sửa / bỏ so với `origin/main`, kèm người phụ trách.

## 5. Ký duyệt (sau này)

Bật trong `modules/phan-quyen/so-chuc-nang/_cau-hinh.json`: `{ "kyDuyet": true }`. Khi đó mỗi chức năng thêm / sửa phải có `"duyet": { "nguoi": "...", "ngay": "YYYY-MM-DD" }`, chưa có người duyệt thì không đẩy được. Hiện tắt.

## 6. Lấy quyền ở đâu (JSON)

| API | Trả |
|---|---|
| `GET /api/v1/auth/me` | Người đang đăng nhập: khoá quyền, chi nhánh được làm |
| `GET /api/v1/man-hinh` | Sổ màn × thao tác × khoá quyền (từ sổ) |
| `GET /api/v1/so-chuc-nang/bo-cuc` | Bố cục: phân hệ → nhóm → chức năng |
| `GET /api/v1/khong-gian` | Không gian của tôi: chức năng được dùng, việc cần làm |
| `GET /api/v1/so-chuc-nang/vong-doi` | Vòng đời mọi loại chứng từ: trạng thái, bước, khoá quyền từng bước |
