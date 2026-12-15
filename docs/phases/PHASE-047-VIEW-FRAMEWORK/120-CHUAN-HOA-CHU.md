# PHASE-047 · 120 — Chuẩn hoá 21 949 chỗ viết chữ thẳng trên màn
<!-- [2026-12-14 09:37 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-23: kế hoạch chuẩn hoá chữ và luật cho nghiệp vụ mới -->

> **Trạng thái:** 🟡 kế hoạch. Chưa đổi mã màn nào.
> **Ai đọc:** người viết màn ở open-ketoan; Võ Hoàng (chủ View Framework) duyệt thứ tự và luật.
> **Đọc kèm:** [100](100-I18N.md) baseline · [110](110-SC-UI-5.md) cổng chặn nợ mới · [80](80-BO-KHUNG-CHUNG.md) chọn thành phần.

## 1. Kết luận

1. **Không dịch từng màn từ đầu.** 461 cụm từ lặp từ 5 lần trở lên đã chiếm 6 540 chỗ (30 %). Làm bộ từ chung và thành phần chung trước.
2. **Chặn nợ mới trước khi trả nợ cũ.** Nghiệp vụ mới có sẵn hai ngôn ngữ từ commit đầu; màn cũ trả dần theo phân hệ.
3. **Tách "đưa chữ ra danh mục" khỏi "dịch sang tiếng Anh".** Bước đầu không đổi gì trên màn nên làm nhanh và dễ kiểm. Bước sau cần người có nghề.
4. **Không gom theo mặt chữ.** "Có" là *Yes* hoặc *Credit*; "Nợ" là *Debit* hoặc *Debt*. Một từ, nhiều nghĩa thì nhiều khoá.

## 2. 21 949 chỗ đó gồm những gì

Đo trên `784304b66`, 2026-12-14. "Cụm từ" đã bỏ khác biệt hoa thường và dấu câu cuối.

| Câu hỏi | Số đo | Nghĩa là |
|---|---:|---|
| Bao nhiêu cụm từ khác nhau? | 13 484 | đây mới là lượng chữ phải có khoá |
| Cụm lặp ≥ 5 lần | 461 cụm · 6 540 chỗ | làm bộ từ chung |
| Cụm chỉ xuất hiện 1 lần | 11 302 | chữ riêng của màn, khai ở phân hệ |
| Câu dài từ 60 ký tự | 1 916 chỗ | lời giải thích; xem có bỏ được không trước khi dịch |
| Chữ đứng cạnh biểu thức | khoảng 2 100 chỗ | phải viết lại thành câu có tham số, máy không tự đổi được |
| Số tệp có chữ thẳng | 488 | 100 tệp nhiều nhất chiếm 58 %, 200 tệp chiếm 80 % |

**Chữ nằm ở đâu:** `title` 3 004 · tiêu đề cột (`header`, `h`, `<th>`) khoảng 3 200 · nút 1 637 · `label` 1 024 và `<label>` 609 · `placeholder` 504 · `<option>` 611. Phần lớn đi vào thành phần chung qua prop, nên kiểu của prop là chỗ đặt chuẩn.

**Phân hệ nhiều nhất**

| Khu | Chỗ | | Khu | Chỗ |
|---|---:|---|---|---:|
| Mua hàng | 6 584 | | `components` + `layout` | 1 453 |
| Kế toán | 2 002 | | Hệ thống (`features/system`) | 1 387 |
| Danh mục | 1 589 | | Kho | 1 213 |
| Máy bán (`modules/pos`) | 1 402 | | Tài sản | 775 |

Riêng `PhieuMuaForm.tsx` có 1 383 chỗ. Tách tệp này (S047-4) trước rồi mới chuyển chữ.

**Đo lại:**

```bash
node ../bizcity-platform/tools/i18n-check.mjs measure --repo . --out /tmp/chu.json
node docs/phases/PHASE-047-VIEW-FRAMEWORK/cong-cu/phan-tich-chu.mjs /tmp/chu.json   # cuối bảng in độ phủ của từ điển chung
```

## 3. Chữ để ở đâu

| Tầng | Vùng tên | Chứa gì | Ai giữ |
|---|---|---|---|
| Khung | `core`, `shell` | Lưu, Huỷ, Đang tải, lọc, phân trang | lõi open-silk; **đã có** |
| Từ chung kế toán | `ketoan` | Chứng từ, Diễn giải, Tài khoản, Nợ, Có, Đối tượng, Chi nhánh | open-ketoan, một tệp, có người soát |
| Phân hệ | `<phân hệ>` (`mua-hang`, `ban-hang`…) | chữ chỉ phân hệ đó dùng | người làm phân hệ |

**Chọn tầng:** có ở `core` / `shell` thì dùng. Không có, mà từ ba phân hệ trở lên cùng dùng **cùng một nghĩa**, thì vào `ketoan`. Còn lại ở phân hệ.

**Khoá đặt theo nghĩa, không theo chữ:**

| Trên màn | Khoá | Bản `en` (đề xuất, chưa soát) |
|---|---|---|
| Có (cột bút toán) | `ketoan:ledger.credit` | Credit |
| Có (trả lời có / không) | `common.yes` (của lõi) | Yes |
| Nợ (cột bút toán) | `ketoan:ledger.debit` | Debit |
| Nợ (còn phải trả) | `ketoan:debt.outstanding` | Outstanding |
| Ghi (lưu nháp) | `ketoan:action.save` | Save |
| Ghi sổ | `ketoan:action.post` | Post |

Vùng `core` nằm ở máy chủ và API của open-ketoan chưa mở `core.i18n.catalog`, nên ở web hiện chỉ có `shell` và `ketoan`. <!-- [2026-12-14 09:46 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-18: vùng dùng được ở web -->

### Từ điển đã có <!-- [2026-12-14 11:47 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-23: từ điển chung -->

`apps/web/src/i18n/ketoan.ts` có 309 khoá, `vi` và `en`. Bản `en` là đề xuất, **chưa có người làm kế toán soát**. Chưa màn nào dùng.

Muốn biết một cụm từ dùng khoá nào, tra [cum-tu.json](cong-cu/cum-tu.json). Bảng này xếp đủ 459 cụm lặp ≥ 5 lần (6 520 chỗ, đo trên `2fe53af4c`):

| Xếp vào | Cụm | Chỗ | Khi chuyển màn |
|---|---:|---:|---|
| `ketoan` | 287 | 4 401 | dùng khoá ghi trong bảng |
| `shell` của lõi | 35 | 1 007 | dùng khoá của lõi, không có tiền tố |
| Nhiều nghĩa | 14 | 268 | đọc ngữ cảnh rồi chọn: Có, Nợ, Nhập, Xuất, Huỷ, Xoá, Khoá, Mẫu, Bán, Đơn vị, Áp dụng, Chỉ tiêu, Số đề nghị |
| Phân hệ | 111 | 719 | dưới ba phân hệ dùng: khai ở phân hệ |
| Mẫu in | 7 | 79 | giữ tiếng Việt (§4 luật 6) |
| Mảnh câu | 4 | 36 | viết lại thành câu có tham số: Còn, Đã chọn, Trả, Nhận |
| Không phải chữ | 1 | 10 | `&nbsp;` |

- **Chữ hoa, chữ thường:** bảng tra không phân biệt, còn khoá viết hoa chữ đầu. Nơi đang hiện "khớp", "ổn" chữ thường thì không đổi thẳng, vì màn sẽ khác.
- **Viết tắt có khoá riêng** (`item.quantity` Số lượng, `item.quantity_short` SL) để cột hẹp không bị dài ra.
- **Thêm khoá:** ghi cụm từ vào `cum-tu.json` cùng PR. Test báo đỏ khi khoá không có cụm nào dùng, khi bảng trỏ tới khoá không có, và khi chép lại chữ lõi đã có.

## 4. Chuẩn cho component của View Framework

1. Component chung **tự có chữ mặc định hai ngôn ngữ**: nút Đóng, Trống, Đang tải. Màn không truyền lại.
2. Prop nhận chữ (`title`, `label`, `header`, `placeholder`, `hint`, `emptyText`, `footerLabel`, `exportTitle`) nhận **chuỗi đã dịch**. Component không tự dịch chuỗi nhận được.
3. Cột, lựa chọn, thẻ khai ngoài component phải là **hàm nhận `t`**. Hằng số ở đầu tệp sẽ bị giữ nguyên ngôn ngữ lúc nạp.
4. Component không suy ra hành vi từ chữ: không lấy `title` làm khoá trợ giúp, không lấy `header` làm khoá lưu cột.
5. Trạng thái, loại: truyền mã; bảng mã → khoá nằm ở một chỗ của phân hệ.
6. Xuất Excel và mẫu in giữ tiếng Việt cho tới khi có VFER-020.

**Trước và sau** (dùng được khi S047-18 xong):

```tsx
// Trước
const COT = [{ key: 'ngay', header: 'Ngày chứng từ' }, { key: 'tien', header: 'Số tiền' }];
<p>Còn {n} phiếu chưa ghi sổ</p>
{r.state === 'Đã ghi sổ' && <button>Bỏ ghi</button>}

// Sau
const cot = (t) => [{ key: 'ngay', header: t('ketoan:voucher.date') }, { key: 'tien', header: t('ketoan:amount') }];
<p>{t('mua-hang:list.unposted', { count: n })}</p>
{r.state === 'posted' && <button>{t('ketoan:action.unpost')}</button>}
```

## 5. Luật cho nghiệp vụ mới

Áp dụng cho màn, phân hệ và component tạo mới, do người hay AI viết.

| # | Luật | Giữ bằng |
|---|---|---|
| 1 | Tệp mới: **0** chữ thẳng, 0 so bằng chữ, 0 định dạng riêng | SC-UI-5 |
| 2 | Tệp cũ: nợ không tăng | SC-UI-5 |
| 3 | Phân hệ mới có danh mục chữ `vi` + `en` từ commit đầu | khuôn `templates/starter-module` (S047-26) |
| 4 | Khoá và bản dịch vào cùng PR với màn. Bản `en` do máy viết thì PR ghi "chưa soát" | người duyệt PR |
| 5 | Cần chữ chung mới: thêm vào `ketoan` kèm nghĩa; không tạo khoá trùng ở phân hệ | người giữ từ điển |
| 6 | Ngoại lệ ghi tại dòng: `// i18n: miễn — <lý do>` | SC-UI-5 đếm ngoại lệ |

Luật 1 và 2 **chưa có máy giữ** cho tới khi SC-UI-5 được chốt. Luật 1 và 3 chỉ làm theo được sau S047-18, vì hiện màn chưa có `t()` để gọi. Trong lúc chờ: viết tiếng Việt như cũ, nhưng giữ trạng thái bằng mã và dùng `Money`, `NumInput`, `NgayInput`.

**Tự hỏi trước khi mở PR:**

- [ ] Đã tìm chữ này ở `core`, `shell`, `ketoan` chưa?
- [ ] Câu có số liệu có dùng tham số, không ghép mảnh?
- [ ] Có điều kiện nào so với chữ đang hiện không?
- [ ] Bốn trạng thái tải, trống, lỗi, không có quyền có đủ hai ngôn ngữ?
- [ ] Chạy `i18n-check check --repo .` chưa?

## 6. Trả nợ cũ

| Chặng | Việc | Xong khi |
|---|---|---|
| 1 | **Nền** — S047-18: provider, `useT` qua `@ketoan/ui-kit`, ngôn ngữ khoá `vi` | màn giống hệt trước |
| 2 | **Chặn nợ mới** — S047-22: SC-UI-5; S047-26: khuôn phân hệ có danh mục chữ | tệp mới có chữ thẳng thì đỏ |
| 3 | **Bỏ so bằng chữ** — S047-19: 52 chỗ | còn 0; test nghiệp vụ đạt |
| 4 | **Từ điển chung** — S047-23: bắt đầu từ 461 cụm lặp ≥ 5 lần, tách theo nghĩa | có người soát; mỗi khoá ghi nghĩa |
| 5 | **Thành phần chung** — S047-25: `components`, `layout`, `ui-kit` | 1 453 chỗ về 0, trừ ngoại lệ |
| 6 | **Công cụ chuyển** — S047-24: máy đổi phần an toàn, người làm phần còn lại | thử ở Bán hàng: chữ `vi` không đổi |
| 7 | **Từng phân hệ** — Bán hàng (S047-20) → Mua hàng (S047-21) → còn lại (S047-27) | tiêu chí [100 §6](100-I18N.md) |

Mỗi phân hệ là **hai PR**: PR một chỉ đưa chữ ra danh mục, màn `vi` không đổi một chữ; PR hai thêm bản `en` đã soát.

**Công cụ chuyển** <!-- [2026-12-15 02:06 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-24: công cụ đã có, kết quả thử ở Bán hàng -->: `tools/i18n-convert.mjs` ở bizcity-platform (#228), cạnh `i18n-check`, dùng lại bộ quét; open-cake, open-kiot dùng chung. Chỉ dẫn: chuẩn `BIZCITY-I18N-v1.md` §9b. Máy đổi một chỗ khi đủ ba điều: chuỗi nguyên vẹn, cụm có một nghĩa trong `cong-cu/cum-tu.json` (hoặc người chốt trong `--map`), và chữ `vi` của khoá trùng từng ký tự với chữ gốc.

| Máy đổi được | Người phải làm (công cụ liệt kê theo lớp) |
|---|---|
| chuỗi nguyên vẹn trong `title`, `label`, `placeholder`, nút, `<th>` | mảnh câu cạnh biểu thức; chữ trong biểu thức điều kiện, thuộc tính khác |
| cụm có **đúng một nghĩa** trong từ điển | từ nhiều nghĩa (14 cụm có ≥ 2 khoá trong `cum-tu.json`); cụm chưa có khoá |
| thêm `const { t } = useT()` và dòng nhập `useT` vào component | chữ khác hoa / thường hoặc dấu câu với danh mục; chỗ ngoài component; vùng đã có tên `t` khác |
| — (chưa làm) | `toLocaleString` sang formatter; cột khai bằng hằng ở đầu tệp; mẫu in, Excel |

**Thử ở Bán hàng** (`apps/web/src/phan-he/ban-hang`, `modules/phieu-ban`, main `997ab506`; không commit, màn chưa đổi):

| Lớp | Chỗ |
|---|---:|
| máy đổi được | 68 (9 tệp, 44 khoá) |
| chưa có khoá | 159 |
| mảnh câu | 78 |
| dạng khác (biểu thức điều kiện, thuộc tính khác) | 195 |
| nhiều nghĩa · chữ lệch · trùng tên `t` | 3 · 3 · 1 |
| **tổng JSX bộ quét đếm** | **507** |

Kiểm sau khi đổi thử: `makeT` thật của lõi với danh mục `ketoan` ra đúng chữ gốc 68 / 68, khoá nào cũng có `en`; `vite build` đạt; không lỗi kiểu mới; test web không đỏ thêm. Máy chỉ làm được khoảng 13 %. Phần lớn còn lại là khai khoá mới cho Bán hàng (159) và viết lại câu (78 + 195), nên S047-20 vẫn là việc của người, công cụ chỉ bớt phần lặp.

Lệnh (module của app truyền `--use-t-from @ketoan/ui-kit`, SC-MOD-1):

```
node ../bizcity-platform/tools/i18n-convert.mjs plan  --repo . --path <thư mục> --phrases docs/phases/PHASE-047-VIEW-FRAMEWORK/cong-cu/cum-tu.json [--list <lớp>]
node ../bizcity-platform/tools/i18n-convert.mjs apply --repo . --path modules/<phân hệ> --phrases docs/phases/PHASE-047-VIEW-FRAMEWORK/cong-cu/cum-tu.json --use-t-from @ketoan/ui-kit
```

Sau `apply`: thêm dấu R-STAMP ở từng chỗ, chạy kiểu / build / test, `i18n-check debt --shrink`. Chỉ chạy trên tệp mình đang giữ chỗ.

## 7. Việc chưa nên dịch

| Phần | Chỗ | Đề xuất |
|---|---:|---|
| Màn cho lập trình viên (`phan-he/dev`, `features/system`) | 1 690 | để tiếng Việt, ghi miễn theo thư mục (Q047-12) |
| Mẫu in, tờ khai theo mẫu nhà nước | chưa tách số | giữ tiếng Việt; tên mẫu là pháp lý |
| Câu giải thích dài trên màn | 1 916 | rút gọn hoặc chuyển vào trợ giúp trước; không dịch chữ thừa |

Trong `features/system` có màn quản trị mà người dùng thật vẫn mở. Cần lọc từng màn, không miễn cả thư mục ngay.

## 8. Theo dõi

Bốn số ở [30 §2](30-BANG-DIEM.md), đo lại sau mỗi PR trả nợ: chữ thẳng, so bằng chữ, định dạng riêng, mức tuân thủ. Đích theo chặng:

| Sau chặng | Chữ thẳng toàn app |
|---|---|
| 2 | không tăng quá 21 949 |
| 5 | khoảng 20 500 |
| Bán hàng + Mua hàng | khoảng 13 400 |
| Tất cả | chỉ còn ngoại lệ có lý do |

Các mốc là phép trừ từ số đo hiện tại, không phải cam kết thời gian.
