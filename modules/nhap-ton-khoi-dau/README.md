# Module `nhap-ton-khoi-dau` — Nhập tồn khởi đầu (TI17)

Đơn vị mới chuyển từ phần mềm bán hàng khác đưa **một tệp tồn 8 cột** vào sổ trong một lần, giữ nguyên mã hàng của phần mềm cũ. Nghiệp vụ: phiếu [NT-KHO-018](../../docs/nghiem-thu/kho/NT-KHO-018-nhap-ton-khoi-dau-tep-8-cot.md), sợi [inventory.opening-stock-import](../../docs/silk/inventory.opening-stock-import.silk.md), quy tắc mã: [bản thiết kế](../../docs/dac-ta-nghiep-vu/khong-gian-lam-viec/nt-kho-018-thiet-ke.md); hướng dẫn người dùng: [docs/huong-dan/nhap-ton-khoi-dau.md](../../docs/huong-dan/nhap-ton-khoi-dau.md).

**Chỉ giao diện**: không action, không bảng, không quyền riêng, không số tài khoản. Mọi việc đi qua API Core:

| Việc | API |
|---|---|
| Luật mã của đơn vị (báo khi còn mã 9 số) | `GET /api/v1/catalog/code-rule` |
| Kho, bảng giá, ĐVT, nhóm hàng đang có | `GET /api/v1/warehouses`, `/api/v1/catalog/price-lists`, `/api/v1/unit-names`, `/api/v1/item-classes/group` |
| Tạo nhóm cấp 1 / cấp 2 | `PUT /api/v1/item-classes/:kind/:code` với `kind = group`, `?new=1` (`core.item-class.upsert`) |
| Mặt hàng, ĐVT, giá bán (lô 100) | `POST /api/v1/catalog/import` (`core.catalog.import`) |
| Phiếu cân tồn (mỗi kho một phiếu, ghi sổ ngay) | `POST /api/v1/stock/init/reconcile/import` (`mua-hang.stock.init-reconcile-import`, `zeroMissing: false`) |
| Giá vốn đầu kỳ tháng kế tiếp | `POST /api/v1/inventory/costing` (`core.inventory.costing-run`, `imported`; quyền khoá kỳ) |

Quyền vào màn: `catalog:write`. Lệnh cân tồn, giá vốn tự gác quyền của chúng.

Logic thuần (đọc số, dòng bỏ, tồn âm, giá vốn 0, CCDC theo ngưỡng 30 triệu, cặp trùng tên, cây nhóm, kế hoạch ghi) ở `web/lib/nhap-ton.ts`, test ở `test/nhap-ton.test.ts`.
