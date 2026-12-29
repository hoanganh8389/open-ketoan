# Trace 3 (`trace3`)

Truy xuất nguồn gốc hàng trong kho bằng VnUid nội bộ. Phiếu và đặc tả: [NT-KHO-019](../../docs/nghiem-thu/kho/NT-KHO-019-trace3-truy-xuat-nguon-goc.md). Hướng dẫn dùng: [trace3.md](../../docs/huong-dan/trace3.md).

## Nghiệp vụ

- Tạo VnUid cho từng thùng / lốc / gói theo lô, đợt nhập hoặc mặt hàng, không vượt số lượng tồn chưa có VnUid; in tem Code 128.
- Quét VnUid vào phiếu xuất, khách trả, chuyển kho đã ghi sổ kho (tuỳ chọn, không chặn phiếu); bỏ quét nhầm. Hàng lẻ dùng chung VnUid của thùng: quét theo số lượng lẻ, phần còn lại vẫn mang mã đó.
- Tra VnUid, tra mọi phiếu của một lô, danh sách nơi số lượng có VnUid lớn hơn tồn.
- Không ghi sổ cái, không đổi tồn. Mã của nền tảng VNUID / GS1 chưa mở (đợt 3, phiếu riêng).

## Cách giữ trạng thái

Lõi không phát sự kiện khi huỷ chứng từ, và huỷ thì dòng kho của chứng từ mất khỏi `bizcity_read.stock_moves`. Vì vậy module không lưu trạng thái mà tính lại khi đọc: mỗi dòng `uid_events` có số lượng, kho đi, kho đến; số còn lại ở từng kho = vào − ra, chỉ tính dòng chưa bỏ quét và phiếu còn trong sổ kho (`legs`, `holdings`, `EFF` ở `api/store.ts`). Còn 0 là đã xuất, còn một phần là "Đã mở, còn hàng lẻ". `uids` chỉ giữ cờ huỷ và số lần in. `uid_events` chỉ thêm, CSDL chặn sửa và xoá.

## Bảng (`mod_trace3`)

| Bảng | Nội dung |
|---|---|
| `uid_batches` | Một lần tạo: phạm vi, kho, mặt hàng, lô, phiếu nhập, đơn vị, tỉ lệ, người tạo |
| `uids` | Mã, cờ huỷ, số lần in |
| `uid_events` | Lịch sử: tạo, in, xuất, nhận lại, chuyển kho, huỷ, đảo; kèm số lượng, kho đi, kho đến |

## Action (`/api/v1/m/trace3`)

| HTTP | Việc | Quyền |
|---|---|---|
| `GET /kho` `/phieu` `/phieu/:docKey` `/lan-tao` `/uid` `/uid/:code` `/lo/:sku/:lotNo` `/doi-chieu` | Đọc | `trace3:uid-read` |
| `GET /pham-vi/:scope`, `POST /lan-tao`, `POST /uid/in` | Số tối đa tạo được, tạo, ghi lần in | `trace3:uid-create` |
| `POST /quet`, `/quet/bo` | Quét cả thùng hoặc số lượng lẻ (`qty`), bỏ quét | `trace3:uid-scan` |
| `POST /uid/huy` | Huỷ | `trace3:uid-cancel` |

Không phát và không nghe sự kiện nào.

## Màn

| Mã | Đường dẫn | Màn |
|---|---|---|
| KHO17 | `/app/trace3/tao-uid` | Tạo VnUid và in tem |
| KHO18 | `/app/trace3/quet` | Quét VnUid theo phiếu |
| KHO19 | `/app/trace3/tra-cuu` | Tra cứu nguồn gốc |

## Kiểm

```bash
npx vitest run --root . modules/trace3/test/uid.test.ts                     # luật thuần
cd apps/api && npx vitest run test/nt-kho-019-trace3.test.ts                # cần PostgreSQL test (DATABASE_URL)
```
