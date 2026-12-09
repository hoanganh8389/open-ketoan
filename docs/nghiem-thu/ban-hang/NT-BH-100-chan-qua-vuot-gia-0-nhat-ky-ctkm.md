# NT-BH-100 · Chặn tặng thừa ở máy bán, cảnh báo tặng thừa / dòng giá 0 (BH10), báo cáo Nhật ký thay đổi CTKM
<!-- [2026-12-07 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-100: tạo phiếu, đã chốt 07/12 (3 mục cần thiết theo file kế toán) (đóng góp) -->

| | |
|---|---|
| Phân hệ | Bán hàng — máy bán POS (module pos), phiếu bán BH10 (module phieu-ban), BH18 Tổng quan + Báo cáo |
| Bộ phận yêu cầu | Bán hàng — Võ Hoàng; nguồn: file kiểm soát CTKM của kế toán (Bao_cao_Kiem_soat_Canh_bao_CTKM_BTSoft.xlsx, mục "Tặng vượt tỷ lệ", "Dòng giá 0", "Sửa sau duyệt") |
| Ngày tạo | 07/12/2026 |
<!-- [2026-12-08 11:56 AM Võ Hoàng] NGHIEM-THU — NT-BH-100: đã lên main (#1083 vào dev, #1084 dev → main), trả chỗ (đóng góp) -->
| Trạng thái | **Chờ nghiệm thu** — chốt 07/12/2026 (D1–D4); code + test xong 08/12/2026; **đã lên main** 08/12/2026: PR #1083 vào dev, #1084 dev → main; đã trả chỗ |
| Liên quan | [NT-BH-099](NT-BH-099-bh18-ba-the-tong-quan-ctkm-bao-cao.md) (B6 hẹn số phiếu này), [NT-BH-092](NT-BH-092-xu-ly-canh-bao-km.md) (cảnh báo khuyến mại), [NT-BH-087](NT-BH-087-qua-tay-giam-tay.md) (quà tay), [NT-BH-077](NT-BH-077-ban-khi-mat-mang.md) (bán mất mạng), [NT-BH-088](NT-BH-088-ngan-sach-han-muc-so-luong.md) (hạn mức) |
| Trụ cột / tiêu chí | Máy chủ tự tính lại quà theo **đúng bản** chương trình trên đơn (Core `core.policy.evaluate`, chỉ đọc) — không dùng số máy bán gửi; không đổi sổ / bút toán; nhật ký thay đổi đọc dữ liệu có sẵn (không thêm bảng, không ghi tệp — STD-EVD-4); một migration module chỉ nới ràng buộc loại cảnh báo |

## 1. Hiện trạng (rà mã 07/12)

| # | Đường | Trước phiếu này |
|---|---|---|
| a | Đơn máy bán có mạng | Máy chủ chỉ kiểm dòng quà có nêu chương trình (mã + bản + băm), **nhận nguyên số quà máy gửi**; màn máy bán chỉ cho hạ quà (chặn ở máy, không ở máy chủ) |
| b | Cửa nạp sổ IN-POL-004 | Tính lại quà nhưng chỉ **cảnh báo** (mặc định `advice`); bỏ qua quà "khách chọn N" và quà theo tổng đơn |
| c | Đơn mất mạng gửi bù | Lệch quà → `PROMO_MISMATCH`, chờ duyệt BH13 (đúng) |
| d | Phiếu bán BH10 | Sau "Áp khuyến mại" vẫn sửa tay được SL quà, không cảnh báo; dòng quà không gắn chương trình không cần quyền / lý do |
| e | BH18 Tổng quan | Chỉ bắt "tặng thiếu", **không** bắt tặng thừa; không có dòng giá 0 |
| f | Sửa chương trình sau duyệt | Mỗi bản phát hành cố định, đơn giữ bản đã áp, có nhật ký từng chương trình — nhưng **chưa có báo cáo gộp** cho kế toán rà |

## 2. Cách làm (đã chốt)

| # | Việc | Tệp |
|---|---|---|
| D1 | **Máy bán — tặng thừa: không nhận đơn.** Nhận đơn có mạng: máy chủ hỏi Core tính lại quà cho đúng giỏ, kênh, ngày, đúng bản chương trình trên đơn. "Khách chọn N": lựa chọn của khách = các mã quà đang có trên đơn của chương trình đó (máy bán cũ không gửi lựa chọn vẫn kiểm được, không cần sửa máy bán). Quà theo tổng đơn: tính theo giá dòng. Quà vượt → lỗi kiểm dữ liệu `VALIDATION_ERROR` `details.field = giftQty`, `items[] = { key, sku, sent, entitled, why }`, câu "Quà vượt chương trình …". Chỉ kết luận khi Core áp được chương trình hoặc báo "chờ chọn" kèm lý do (chọn thừa / sai món); chương trình Core bỏ qua vì lý do khác (ngoài phạm vi, điều kiện cần ngữ cảnh khách…) / Core không trả lời → **không chặn**. Quà tay (`tay:`), quà đổi điểm (`lp:`) không xét. Đơn mất mạng gửi bù: nhận như cũ (chờ duyệt `PROMO_MISMATCH`) + cảnh báo Tặng thừa | `modules/pos/api/order-service.ts`; đề xuất: modules/pos/api/domain/gift-check.ts, modules/pos/api/gift-check.ts, modules/pos/api/domain/gift-check-pos.ts |
| D2 | **BH10 — tặng thừa: chỉ cảnh báo.** Form phiếu bán hỏi action đọc mới `pos.promo.gift-check` (máy chủ tính lại như D1), hiện "⚠" ở khối Kiểm tra: quà vượt, dòng quà không gắn chương trình. Vẫn Ghi / Duyệt được. Lúc duyệt, module phieu-ban gửi kết quả kiểm kèm sự kiện `phieu-ban.doc.recorded` → cảnh báo ở BH18 Tổng quan (nguồn BH10) | `apps/web/src/components/phieu-hang/PhieuHangForm.tsx`, `modules/phieu-ban/api/service.ts`, `modules/pos/api/subscribers/phieu-ban-promo-use.ts`; đề xuất: modules/pos/api/actions/promo-gift-check.ts |
| D3 | **Dòng giá 0 không có chương trình: chỉ cảnh báo.** Dòng bán 0đ không phải quà theo chương trình, không phải quà tay / quà đổi điểm, không thuộc hàng Nội bộ; dòng quà không gắn chương trình (BH10). Máy bán: ghi cảnh báo lúc nhận đơn (vd bảng giá cửa hàng để 0đ); BH10: cảnh báo trên form + lúc duyệt | như D1, D2 |
| D3b | **BH18 Tổng quan:** hai mục mới "Tặng thừa" và "Dòng giá 0 không có CT" (ô chọn Mục, số, bảng, trạng thái xử lý như NT-BH-092). Số do máy chủ ghi lúc nhận đơn / duyệt phiếu, không lấy số "được hưởng" máy gửi. Loại cảnh báo mới `gift-over`, `zero-price` | `modules/pos/api/domain/promo-alerts.ts`, `modules/pos/api/promo-alerts.ts`, `modules/pos/web/screens/khuyen-mai/KiemSoatTab.tsx`, `modules/pos/web/screens/khuyen-mai/kiem-soat-muc.ts`; migration đề xuất: modules/pos/migrations/0019_promo_alerts_qua_vuot.sql (chỉ nới CHECK cột `kind`, module 0.11.0) |
| D4 | **Báo cáo "Nhật ký thay đổi CTKM"** trong BH18 › Báo cáo: mỗi dòng = một lần đổi chương trình **đang chạy** — phát hành bản mới, dừng, sửa hạn mức / ngân sách. Cột: thời điểm, người đổi, chương trình, bản cũ → mới, trường đổi (cũ → mới — so nội dung hai bản; hạn mức theo `promo_limit_log`), số chứng từ đã chạy theo bản cũ (bấm → danh sách chứng từ của bản cũ, `core.policy.applications`), lý do. Dữ liệu: sổ đăng ký chính sách Core (`core.policy.registry`, `core.policy.list`), `mod_pos.promo_draft_log` (tên người), `mod_pos.promo_limit_log`. Không thêm bảng, không ghi tệp. Người không có `pos:report` không thấy dòng / trường ngân sách | `modules/pos/web/screens/khuyen-mai/the-bh18.ts`, `modules/pos/web/screens/khuyen-mai/BaoCaoTab.tsx`; đề xuất: modules/pos/api/actions/promo-change-log.ts, modules/pos/api/domain/promo-change-log.ts, modules/pos/web/screens/khuyen-mai/NhatKyCtkm.tsx |
| T | Test hàm thuần + test tích hợp API | đề xuất: modules/pos/test/nt-bh-100-qua-vuot.test.ts, apps/api/test/nt-bh-100-qua-vuot.test.ts |
| T2 | Dữ liệu test NT-BH-088 / NT-BH-092: dòng quà gắn chương trình chỉ giảm giá (sale.promo.tiered) — nay máy chủ từ chối đúng D1; đổi chương trình có quà sang chương trình tặng quà thật (`sale.promo.buy_x_get_y@2`), kết quả mong đợi của hai phiếu không đổi | `apps/api/test/nt-bh-088-ngan-sach-han-muc.test.ts`, `apps/api/test/nt-bh-092-xu-ly-canh-bao.test.ts` |

**Lệch so với đề bài:** đề bài nêu mã lỗi mới `POS_GIFT_OVER`. Danh mục `ERROR_REASONS` nằm ở gói lõi `@bizcity/contracts` (open-silk) — thêm mã là sửa lõi. Theo tiền lệ NT-BH-087 (thiếu lý do: lỗi kiểm dữ liệu, không mã mới), dùng `VALIDATION_ERROR` + `details.field = giftQty`. Muốn có mã riêng thì đề xuất chủ lõi sau.

## 3. Kiểm thử nghiệm thu

| Bước | Kết quả mong đợi |
|---|---|
| 3.1 CT "mua 2 tặng 1", máy bán gửi 2 SUA + 2 quà (có mạng) | Không nhận, báo "Quà vượt chương trình: QUA (KM) — tặng 2, chương trình chỉ cho 1" (`field: giftQty`) |
| 3.2 Cùng giỏ, 1 quà | Nhận |
| 3.3 CT "khách chọn 1 trong Q1, Q2", đơn có cả Q1 và Q2 | Không nhận |
| 3.4 Cùng CT, đơn chỉ có Q2, máy bán không gửi lựa chọn (máy cũ) | Nhận |
| 3.4b CT "khách chọn 2 trong Q1, Q2, Q3", đơn chỉ có Q1 (khách lấy ít hơn / thu ngân hạ quà) | Nhận (không phải tặng thừa); Q1 SL 2 khi lựa chọn chỉ cho 1 → không nhận |
| 3.5 CT quà theo tổng đơn ≥ 200.000, đơn 200.000 gửi 2 quà | Không nhận; 1 quà → nhận |
| 3.6 Đơn mất mạng gửi bù tặng thừa | Nhận, chờ duyệt `PROMO_MISMATCH`; BH18 Tổng quan › Tặng thừa có dòng (nguồn Máy bán) |
| 3.7 Quà tay / quà đổi điểm | Không xét tặng thừa (như cũ) |
| 3.8 BH10: quà vượt + dòng 0đ không chương trình | Form hiện 2 cảnh báo, vẫn Ghi / Duyệt được; duyệt → Tổng quan có dòng Tặng thừa + Dòng giá 0 (nguồn BH10) |
| 3.9 Chương trình đang chạy phát hành bản mới (đổi SL mua 2 → 3) | Báo cáo Nhật ký thay đổi CTKM: dòng "Bản mới" 1 → 2, trường "Hàng mua › … › Số lượng: 2 → 3", số chứng từ chạy bản 1 (bấm → danh sách) |
| 3.10 Dừng chương trình | Dòng loại "Dừng" |
| 3.11 Sửa ngân sách khi đang chạy | Dòng "Hạn mức / ngân sách", cũ → mới; người không có quyền xem chi phí không thấy dòng ngân sách |
| 3.12 Sửa chương trình trước ngày áp (chưa từng chạy) | Không có dòng (không phải sửa chương trình đang chạy) |

## 4. Trường hợp lệch chuẩn

| # | Làm thế này | Phần mềm phải |
|---|---|---|
| 1 | Core không trả lời lúc nhận đơn | Không kết luận tặng thừa, không chặn bán (như đơn mất mạng NT-BH-077) |
| 2 | Chương trình có điều kiện cần ngữ cảnh khách (ngày sinh…) mà máy chủ không có | Core bỏ qua chương trình → không kết luận, không chặn |
| 3 | Đơn chỉ có quà, không có hàng mua | Không kết luận (Core cần ít nhất một dòng) |
| 4 | Không đọc được nội dung bản cũ (bản bị thay cùng ngày) | Vẫn hiện dòng nhật ký, trường đổi để trống |
| 5 | BH10: đơn giá dòng theo ĐVT lớn | Quy về ĐVT nhỏ nhất theo bảng giá trước khi so |

## 5. Kết quả chạy

| | |
|---|---|
| Ngày chạy | 07/12/2026 (thử trên máy local) |
| Bản code | nhánh `feat/nt-bh-100-chan-qua-vuot` |
| Test tự động | hàm thuần 13/13; tích hợp API 6/6 (3.1–3.6, 3.8, 3.9, 3.11) — số đầy đủ ở mô tả PR |

## 6. Câu đã chốt
<!-- [2026-12-07 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-100: chốt 07/12 — D1 từ chối đơn, D2 / D3 chỉ cảnh báo, D4 báo cáo mới trong BH18 (đóng góp) -->

| # | Câu | Chốt |
|---|---|---|
| D1 | Đơn POS gửi quá số quà được hưởng thì máy chủ làm gì? | **Từ chối đơn, báo lỗi**; đơn mất mạng giữ như cũ (nhận, chờ duyệt) + cảnh báo Tặng thừa ở Tổng quan |
| D2 | BH10: SL quà sửa tay / dòng quà tự thêm không gắn chương trình? | **Chỉ cảnh báo** ở BH10 (vẫn lưu, duyệt được) |
| D3 | Dòng giá 0 không thuộc chương trình nào? | **Chỉ cảnh báo** (liệt kê ở Tổng quan để kế toán rà) |
| D4 | Báo cáo "Sửa chương trình sau duyệt" đặt ở đâu, hiện gì? | **Báo cáo mới trong BH18** › Báo cáo: lúc nào, ai, bản cũ → mới, trường đổi, số chứng từ chạy bản cũ (bấm xem); lấy từ dữ liệu sẵn có |

## 7. Biên bản nghiệm thu
| Ngày | Bộ phận | Kết quả | Ghi chú |
|---|---|---|---|

## 8. Lịch sử thay đổi
| Ngày | Thay đổi |
|---|---|
| 07/12/2026 | Tạo phiếu, chốt D1–D4, code + test trên máy local |
| 08/12/2026 | Test NT-BH-088 / 092: chương trình có dòng quà đổi sang chương trình tặng quà thật (D1 từ chối quà gắn chương trình chỉ giảm giá) |
| 08/12/2026 | Sửa: "khách chọn N" lấy ít món hơn N không bị coi là tặng thừa (chỉ chọn thừa / sai món / SL món quá lựa chọn); dòng quà SL 0 không tính là món đã chọn |
