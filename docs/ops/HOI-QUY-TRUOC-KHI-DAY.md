# Hồi quy trước khi đẩy: chọn test nhanh, lượt nền khi cần
<!-- [2026-12-21 11:44 AM Johnny Chu - Chu Hoàng Anh] HQ-NHANH — chữ chốt thiết kế (R-FLOW-2): bộ chọn test bằng đồ thị import tĩnh + tiền tố route thay `vitest related`; chạy nhánh trước, chỉ chạy lượt nền cho tệp test hỏng -->

> Tài liệu chốt thiết kế cho bước "hồi quy theo ca" của hook pre-push (`node scripts/moi-truong-dev.mjs --truoc-khi-day`, mục UIU-06b).
> Phạm vi: chỉ phần hồi quy của hook và `--hoi-quy`. Các kiểm khác của hook (giữ chỗ, selfcheck, dòng ghi công AI…) không đổi.

## 1. Vấn đề

Người đóng góp báo: mỗi lần trợ lý AI đẩy một chức năng, bước hồi quy trước khi đẩy chạy rất lâu. Càng nhiều người, càng nhiều test thì càng nặng.

Số đo thật (sổ bằng chứng `.bizcity/evidence` của một máy dev, 20/12/2026, 8 lượt `vitest-related`):

| Lượt | Tổng thời gian | Thời gian test thật (vitest báo) |
|---|---|---|
| 1 ca | 492 giây | 18 giây |
| 2 ca | 318 giây | 18 giây |
| 10 ca | 443 giây | 33 giây |

- Hơn 90% thời gian là `vitest related` dò đồ thị phụ thuộc của 753 tệp test. Chạy riêng `vitest related` với một tệp không tồn tại, không có CSDL: 256 giây, 0 ca.
- Gate chạy hai lượt (nền ở điểm rẽ khỏi `main`, rồi nhánh), mỗi lượt chịu chi phí trên. Lượt nền cần thêm `npm ci` trong worktree tách. Cả 4 lần đẩy trong sổ đều chạy lại lượt nền: `main` đổi liên tục và danh sách tệp đổi khác nhau giữa các lần đẩy, nên không dùng lại được.
- `vitest related` còn bỏ sót: module ở `modules/<key>/` được nạp động theo manifest, đồ thị import không thấy. Một tệp API của module POS chỉ với tới 4 tệp test qua import, trong khi 25 tệp test gọi route `/api/v1/m/pos/`. Ngược lại, tệp đi qua `apps/api/src/app.ts` (569 tệp test import `test/helpers.ts`, tệp này import `buildApp`) thì gần như kéo cả bộ.
- CI trên GitHub không chạy (tài khoản đang khoá thanh toán), nên hook trên máy dev là cổng hồi quy duy nhất lúc này.

## 2. Lựa chọn

| Hướng | Được | Mất | Quyết |
|---|---|---|---|
| Giữ `vitest related`, chỉ tối ưu bước dựng gói / cài (bản vá GATE-SETUP gửi kèm 21/12) | không đổi phạm vi test | tiết kiệm vài chục giây, chỗ chậm vẫn nguyên; sửa gate dùng chung của open-silk | không chọn |
| Bộ chọn test riêng (đồ thị import tĩnh + tiền tố route), chạy `vitest run <tệp>` | dựng đồ thị ~2,5 giây; bắt được test gọi route của module nạp động | là phép suy đoán, có thể chọn thiếu ở chỗ khác | **chọn** |
| Chạy nhánh trước, chỉ chạy lượt nền khi nhánh có ca hỏng, và chỉ cho tệp test hỏng | trường hợp thường gặp (nhánh không hỏng) bỏ hẳn worktree nền, `npm ci` và lượt thứ hai | không có | **chọn** |
| Chạy song song bộ test (CSDL theo worker), server test đủ bộ sau khi đẩy | giải quyết gốc khi bộ test lớn lên | cần CI hoặc máy riêng, cần chữ chốt riêng | để đợt sau (mục 6) |

Lý do "không hỏng ⇒ không cần lượt nền" là đúng: gate chỉ chặn ca **mới hỏng** (hỏng ở nhánh, đạt ở nền). Nhánh không có ca hỏng thì không thể có ca mới hỏng.

## 3. Hình dạng

### 3.1 Bộ chọn test

Tệp mới trong `scripts/`, không phụ thuộc gói ngoài, có test riêng chạy bằng `node --test`.

```js
/** names: tệp nhánh đổi (đường dẫn repo, dạng posix). */
chonTestHoiQuy(root, names, { max = 20 } = {}) => {
  tests: string[],      // tệp test sẽ chạy (tính từ apps/api, vd 'test/pos-ban.test.ts'), đã sắp, tối đa max
  tong: number,         // số tệp test liên quan tìm được
  motPhan: boolean,     // tong > max ⇒ chỉ chạy phần ưu tiên, báo MỘT PHẦN
  rong: { file, why }[],// tệp đổi có ảnh hưởng rộng hơn phần chọn được (in ra cho người đẩy)
  lyDo: Map<string, string[]>, // tệp test ⇒ vì tệp đổi nào được chọn
}
```

Cách chọn, với mỗi tệp đổi `F` thuộc `apps/api`, `packages`, `modules` (giống `tepMaDoi` hiện nay):

1. `F` là tệp test của `apps/api/test` ⇒ chọn chính nó.
2. Dựng đồ thị import tĩnh (regex trên `import … from`, `export … from`, `import('…')`, `import '…'`; giải đường tương đối và tên gói workspace về thư mục nguồn). Đi ngược từ `F` lên mọi tệp import nó, **dừng ở hub**: `apps/api/src/app.ts`, `apps/api/test/helpers.ts`, và mọi tệp nguồn import từ 30 tệp trở lên (tệp gom như `apps/api/src/phan-he/loi.ts`, index của gói / module) <!-- [2026-12-21 11:59 AM Johnny Chu - Chu Hoàng Anh] HQ-NHANH — thêm hub tự nhận theo số import (đo thật: không có luật này, đổi một service bán hàng kéo theo 152 tệp test qua phan-he/loi.ts; có luật: 15) -->. Tệp test gặp trên đường đi ⇒ chọn.
3. Tiền tố route: gom chuỗi `/api/v1/…` trong `F` và trong các tệp import trực tiếp `F` (vd `routes.ts` gọi service), cắt về tiền tố (`/api/v1/<nhóm>`, riêng `/api/v1/m/<key>` và `/api/v1/addins/<id>` giữ hai đoạn). `F` nằm trong `modules/<key>/` ⇒ thêm `/api/v1/m/<key>`. Tệp test trong `apps/api/test` có chứa tiền tố đó ⇒ chọn.
4. `F` chạm hub hay hạ tầng chung (`app.ts`, `test/helpers.ts`, `test/setup.ts`, `test/global-setup.ts`, `vitest.config.ts`) hoặc nằm trong `packages/kernel/` ⇒ ghi vào `rong`: phần chọn được không phủ hết ảnh hưởng.

Không chọn được tệp nào ⇒ BỎ QUA như hiện nay (không phải đạt).

Kiến trúc hiện tại có nhiều tệp gom (`apps/api/src/phan-he/*/index.ts`, route danh mục được hàng trăm tệp test dùng để dựng dữ liệu), nên ảnh hưởng thật của một tệp lõi thường rộng: đổi `catalog-import.ts` liên quan 230 tệp test, đổi một tệp API của POS liên quan 79 tệp. Chạy hết tuần tự ở hook là không được. Vì vậy khi `tong > max`: xếp hạng theo khoảng cách import (tệp test import gần trước; chọn theo route tính khoảng cách 1), rồi theo số tiền tố route tệp test dùng (ít = tập trung vào phần này), rồi theo tên; chạy `max` tệp đầu và báo **MỘT PHẦN**, nhắc chạy đủ bằng `npm run kiem:hoi-quy` trước PR. `max` mặc định 20 (tuần tự khoảng 20–30 giây một tệp), đổi bằng biến môi trường `HOI_QUY_MAX_TEP_TEST`.

### 3.2 Lượt nền khi cần

Trong `kiemHoiQuy(base, full)` của `scripts/moi-truong-dev.mjs`:

1. Dựng gói test như cũ (`HOI_QUY_DUNG_GOI`).
2. Lượt nhánh: `bizcity-evidence run --name vitest-chon --report-file <junit> -- npm exec -w @ketoan/api -- vitest run <tests…>` (hoặc `vitest run` cả bộ khi `full`). Ghi vào sổ bằng chứng như mọi lượt.
3. Đọc manifest của lượt vừa ghi:
   - PASS và có ca ⇒ **ĐẠT**, ghi "không có ca hỏng ở nhánh, không cần lượt nền".
   - 0 ca ⇒ BỎ QUA (không phải đạt), như hiện nay.
   - FAIL và đọc được JUnit ⇒ lấy các tệp test có ca hỏng, gọi `bizcity-evidence gate` **chỉ với các tệp đó** (`vitest run <tệp hỏng…>`, tên `vitest-hong`). Kết luận của gate (CLEAR / REGRESSION / UNKNOWN) là kết luận của bước. Ca hỏng ở lượt đầu mà đạt khi gate chạy lại thì in thêm dòng "có thể chập chờn".
   - Không đọc được kết quả (ERROR, không có JUnit) ⇒ gọi gate với toàn bộ tệp đã chọn, như cách cũ.
4. Chỉ REGRESSION chặn đẩy, như hiện nay. UNKNOWN chỉ báo.

`vitest related` không còn được hook gọi. `lenhHoiQuy(files)` nhận danh sách **tệp test** thay vì tệp nguồn; tên lượt `vitest-chon` / `vitest-hong` / `vitest-full`.

## 4. Ảnh hưởng

- Người đẩy: hook in số tệp test chạy / số liên quan, dấu MỘT PHẦN nếu bị cắt, và các dòng `rong` nếu có. Không cần làm gì thêm. Không đổi cờ dòng lệnh, không đổi phiên bản `@bizcity/testing` (dùng `run` và `gate` có sẵn từ 0.9.4).
- Mức chặn không đổi: vẫn chỉ ca mới hỏng chặn đẩy; SKIP, UNKNOWN, 0 ca vẫn không phải đạt.
- Phạm vi test: phủ thêm test gọi route của module nạp động; phủ ít hơn ở tệp đi qua `app.ts` (trước đây kéo gần cả bộ nhưng thường quá giờ). Phần thiếu được báo rõ bằng dòng `rong` và dấu MỘT PHẦN, còn lại cho `npm run kiem:hoi-quy` trước PR.
- Test của từng module trong `modules/<key>/test` (vitest riêng của module) hiện **không** do hook chạy, trước và sau đều vậy. Ghi ở mục 6.
- Không sửa open-silk. Không sửa Kernel, hợp đồng, migration.

## 5. Kiểm bằng gì

- `node --test` cho bộ chọn: thư mục giả có hub, tệp test import trực tiếp, tệp test gọi route module, tệp đổi trong `packages/kernel` (ra `rong`), vượt `max` (ra `motPhan`, đúng thứ tự ưu tiên).
- `node --test scripts/moi-truong-dev.test.mjs`: tên lệnh mới, đọc tệp test hỏng từ JUnit, quyết định "không hỏng ⇒ không cần nền".
- Chạy thật trên CSDL test riêng: một nhánh đổi tệp API của module POS (so số tệp được chọn và thời gian với `vitest related`), một nhánh làm hỏng một ca có chủ đích (phải ra REGRESSION và chặn).
- Ghi số đo trước / sau vào PR code; không công bố con số khi chưa đo.

## 6. Để đợt sau (chưa chốt ở đây)

1. Chạy song song bộ test API (`fileParallelism: false` từ commit đầu): mỗi worker một CSDL clone từ template, cần kiểm DDL migration module khi song song.
2. Server test đủ bộ sau khi đẩy, kết quả theo phân hệ (bản xuất Excel từ JUnit theo bảng `PHAN_HE` ở `apps/api/src/modules/system/loi-he-thong.ts`), bắt buộc xanh trước khi merge. Đường rẻ nhất là gỡ khoá thanh toán GitHub để `.github/workflows/ci.yml` chạy lại; không gắn runner riêng vào repo công khai.
3. Hook chạy thêm test riêng của module (`modules/<key>/test`) khi tệp đổi thuộc module đó.
