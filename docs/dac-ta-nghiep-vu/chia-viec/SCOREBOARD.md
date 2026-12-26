# Scoreboard bốn lane

<!-- Tệp SINH TỰ ĐỘNG: node docs/dac-ta-nghiep-vu/chia-viec/scoreboard.mjs --write. Không sửa tay: sửa lane-*.md hoặc nạp báo cáo test rồi chạy lại. -->

Điểm = 40% bước (✅ 1 · 🟡 0,5 · ☐ ⛔ 0 · ⏸ không tính) + 60% ca nghiệm thu. Ca chưa chạy, ca mô hình (chỉ test thuần) và ca có bằng chứng cũ (tệp trong phạm vi việc đổi sau lần chạy) tính 0. Cách dùng: [README](README.md).

## Tổng quan

| Lane | Điểm / 100 | Xong / việc | Đang làm | Ca đạt / đỏ / mô hình / chưa chạy | Làm được ngay | Đánh giá |
|---|---:|---:|---:|---:|---|---|
| [1 · hoanganh8389](lane-1-hoanganh8389.md) | **98** | 18 / 19 | 1 | 25 / 0 / 0 / 1 | — | Đang chạy |
| [2 · H-Joyy](lane-2-h-joyy.md) | **37** | 10 / 15 | 4 | 1 / 0 / 0 / 11 | L2-02 | Ghi xong nhưng ca chưa đạt: BL-20, BL-21, BL-23, BL-24, BL-26, BL-28 |
| [3 · Thuy2k](lane-3-thuy2k.md) | **51,6** | 10 / 12 | 1 | 8 / 2 / 0 / 19 | — | Ghi xong nhưng ca chưa đạt: BL-13, BL-09, L3-01, S048-20, BL-10, BL-18, BL-25 |
| [4 · TrongKien125](lane-4-trongkien125.md) | **34,2** | 7 / 11 | 1 | 3 / 0 / 2 / 21 | BL-16, BL-29 | Ghi xong nhưng ca chưa đạt: BL-14, BL-17, BL-04, BL-11, BL-12, BL-01 |

## Việc đang chặn lane khác

Làm trước những việc ở đầu bảng.

| Việc | Của lane | Đang chặn |
|---|---:|---|
| S047-49 | 2 | BL-27 (lane 3) |

## Lane 1 · hoanganh8389: nền dùng chung

Điểm lane tính theo tỷ trọng đã giao (16% dự án); đóng góp hiện tại 15,7% dự án. Nhóm chưa có tỷ trọng không vào điểm.

| Nhóm | Tỷ trọng | Điểm | Xong / việc | Ca đạt |
|---|---|---:|---:|---:|
| A. Phân quyền nâng cao, SoD, uỷ quyền | 5% | 100 | 6 / 6 | 5 / 5 |
| B. Giao việc theo vai trò và phạm vi | 3% | 100 | 2 / 2 | 3 / 3 |
| C. Vòng đời xử lý ngoại lệ | 2% | 100 | 1 / 1 | 1 / 1 |
| D. Hợp đồng, migration, tương thích | 2% | 100 | 5 / 5 | 5 / 5 |
| E. Trust Framework bổ sung | 1% | 100 | 1 / 1 | 1 / 1 |
| F. Nâng cấp OpenSilk dùng chung | 3% | 89,5 | 3 / 4 | 10 / 11 |

| Việc | Trạng thái | Còn chờ | Ca nghiệm thu |
|---|---|---|---|
| L1-01 | ✅ | — | — |
| L1-02 | ✅ | — | L1-C01 đạt |
| L1-03 | ✅ | — | L1-C02 đạt |
| L1-04 | ✅ | — | L1-C03 đạt |
| L1-05 | ✅ | — | L1-C04 đạt |
| L1-06 | ✅ | — | L1-C05 đạt |
| L1-07 | ✅ | — | L1-C06 đạt, L1-C07 đạt |
| L1-08 | ✅ | — | L1-C08 đạt |
| L1-09 | ✅ | — | L1-C09 đạt |
| L1-10 | ✅ | — | L1-C10 đạt |
| L1-11 | ✅ | — | L1-C11 đạt |
| BL-03 | ✅ | — | L1-C12 đạt |
| L1-12 | ✅ | — | L1-C13 đạt |
| L1-13 | ✅ | — | L1-C14 đạt |
| L1-14 | ✅ | — | L1-C15 đạt |
| BL-30 | 🟡 | — | L1-C18 đạt, L1-C19 đạt, L1-C20 đạt, L1-C21 đạt, L1-C22 chưa chạy, L1-C23 đạt, L1-C24 đạt, L1-C25 đạt, L1-C26 đạt |
| L1-15 | ✅ | — | — |
| L1-16 | ✅ | — | L1-C16 đạt |
| L1-17 | ✅ | — | L1-C17 đạt |

## Lane 2 · H-Joyy: giao diện, không gian làm việc

| Nhóm | Tỷ trọng | Điểm | Xong / việc | Ca đạt |
|---|---|---:|---:|---:|
| A. VFER, UIF/View | chưa giao | 75 | 3 / 6 | 0 / 0 |
| B. Không gian làm việc: khung thẻ, ghế, phiếu dở | chưa giao | 38,3 | 7 / 9 | 1 / 12 |

| Việc | Trạng thái | Còn chờ | Ca nghiệm thu |
|---|---|---|---|
| S047-45 | ✅ | — | — |
| S047-46 | ✅ | — | — |
| S047-48 | 🟡 | — | — |
| S047-49 | 🟡 | S047-48 | — |
| S047-50 | 🟡 | — | — |
| S047-54 | ✅ | — | — |
| BL-20 | ✅ | — | UAT81 chưa chạy |
| BL-21 | ✅ | — | UAT72 chưa chạy |
| BL-22 | ✅ | — | L2-C02 đạt |
| BL-23 | ✅ | — | UAT66 chưa chạy, UAT67 chưa chạy |
| L2-01 | 🟡 | — | UAT63 chưa chạy |
| BL-24 | ✅ | — | UAT68 chưa chạy, UAT70 chưa chạy, UAT71 chưa chạy, UAT82 chưa chạy |
| BL-26 | ✅ | — | UAT69 chưa chạy |
| BL-28 | ✅ | — | UAT80 chưa chạy |
| L2-02 | ☐ | — | — |

## Lane 3 · Thuy2k: mua hàng, chuyển kho, công nợ nội bộ, bán hàng và dòng tiền, bàn làm việc

| Nhóm | Tỷ trọng | Điểm | Xong / việc | Ca đạt |
|---|---|---:|---:|---:|
| A. Mua hàng và chuyển kho | chưa giao | 50 | 3 / 4 | 2 / 8 |
| B. Công nợ, vốn, chi phí nội bộ | chưa giao | 57,1 | 4 / 4 | 2 / 7 |
| C. Bán hàng, dòng tiền, QR | chưa giao | 88 | 2 / 2 | 4 / 5 |
| D. Không gian làm việc: bàn làm việc và khung chứng từ | chưa giao | 20 | 1 / 2 | 0 / 9 |

| Việc | Trạng thái | Còn chờ | Ca nghiệm thu |
|---|---|---|---|
| BL-06 | ✅ | — | UAT46 đạt, UAT48 đạt |
| BL-13 | ✅ | — | L3-C02 chưa chạy |
| BL-19 | 🟡 | — | UAT47 chưa chạy, UAT49 **đỏ** |
| BL-09 | ✅ | — | UAT38 chưa chạy, UAT39 chưa chạy, UAT40 chưa chạy |
| BL-02 | ✅ | — | UAT50 đạt, UAT51 đạt |
| L3-01 | ✅ | — | UAT52 chưa chạy |
| S048-20 | ✅ | — | L3-C01 chưa chạy |
| BL-10 | ✅ | — | UAT53 chưa chạy, UAT54 chưa chạy, UAT55 chưa chạy |
| BL-07 | ✅ | — | UAT41 đạt, UAT42 đạt |
| BL-18 | ✅ | — | UAT43 **đỏ**, UAT44 đạt, UAT45 đạt |
| BL-25 | ✅ | — | UAT64 chưa chạy, UAT65 chưa chạy, UAT77 chưa chạy, UAT78 chưa chạy, UAT79 chưa chạy |
| BL-27 | ☐ | **S047-49** (lane 2), BL-19 | UAT73 chưa chạy, UAT74 chưa chạy, UAT75 chưa chạy, UAT76 chưa chạy |

## Lane 4 · TrongKien125: kiểm soát, tổ chức, khoá kỳ

| Nhóm | Tỷ trọng | Điểm | Xong / việc | Ca đạt |
|---|---|---:|---:|---:|
| A. Kiểm soát và xử lý ngoại lệ | chưa giao | 40 | 1 / 2 | 2 / 6 |
| B. Tổ chức, phân quyền, công việc | chưa giao | 25 | 2 / 4 | 0 / 10 |
| C. Khoá kỳ và BCTC tổng hợp | chưa giao | 40 | 2 / 2 | 0 / 7 |
| D. Trạng thái dữ liệu và nhật ký | chưa giao | 46,7 | 2 / 3 | 1 / 3 |

| Việc | Trạng thái | Còn chờ | Ca nghiệm thu |
|---|---|---|---|
| BL-05 | ⛔ | — | UAT35 chưa chạy, UAT36 chưa chạy, UAT37 chưa chạy |
| BL-14 | ✅ | — | UAT22 đạt, UAT23 mô hình, UAT24 đạt |
| BL-17 | ✅ | — | UAT30 chưa chạy, UAT33 chưa chạy |
| BL-15 | 🟡 | — | UAT25 chưa chạy, UAT26 chưa chạy, UAT27 chưa chạy |
| BL-04 | ✅ | — | L4-C01 chưa chạy |
| BL-16 | ☐ | — | UAT28 chưa chạy, UAT29 chưa chạy, UAT31 chưa chạy, UAT32 chưa chạy |
| BL-11 | ✅ | — | UAT56 chưa chạy |
| BL-12 | ✅ | — | UAT57 chưa chạy, UAT58 chưa chạy, UAT59 chưa chạy, UAT60 chưa chạy, UAT61 chưa chạy, UAT62 chưa chạy |
| BL-08 | ✅ | — | UAT21 đạt |
| BL-01 | ✅ | — | UAT34 mô hình |
| BL-29 | ☐ | — | UAT83 chưa chạy |

## Ca đã có kết quả

| Ca | Kết quả | Bằng chứng | Lúc chạy |
|---|---|---|---|
| L4-C01 | **CŨ** (đổi sau lần chạy: kho01-pham-vi-theo-phia.test.ts, bl-04-khong-tu-duyet-chuyen-kho.test.ts) | apps/api/test/bl-04-khong-tu-duyet-chuyen-kho.test.ts, apps/api/test/kho01-pham-vi-theo-phia.test.ts | 2026-12-24 05:35 PM |
| UAT50 | ĐẠT | bl-02-cong-no-noi-bo-hai-chieu.test.ts | 2026-12-24 05:36 AM |
| UAT51 | ĐẠT | bl-02-cong-no-noi-bo-hai-chieu.test.ts | 2026-12-24 05:36 AM |
| UAT46 | ĐẠT | apps/api/test/bl-06-hang-treo-theo-lo.test.ts @ 4a45320d7 | 2026-12-26 12:26 PM |
| UAT48 | ĐẠT | apps/api/test/bl-06-hang-treo-theo-lo.test.ts @ 4a45320d7 | 2026-12-26 12:26 PM |
| UAT47 | **CŨ** (đổi sau lần chạy: bl-19-hanh-trinh-chuyen-kho.test.ts) | bl-19-hanh-trinh-chuyen-kho.test.ts | 2026-12-24 05:36 AM |
| UAT49 | **ĐỎ** | bl-19-hanh-trinh-chuyen-kho.test.ts, uat49-trung-ma-khac-noi-dung.test.ts | 2026-12-24 05:36 AM |
| UAT30 | **CŨ** (đổi sau lần chạy: bl-17-viec-dung-ghe.test.ts, queue.routes.ts) | bl-17-viec-dung-ghe.test.ts | 2026-12-21 09:48 AM |
| UAT33 | **CŨ** (đổi sau lần chạy: bl-17-viec-dung-ghe.test.ts, queue.routes.ts) | bl-17-viec-dung-ghe.test.ts | 2026-12-21 09:48 AM |
| UAT21 | ĐẠT | apps/api/test/bl-08-nguon-that.test.ts @ 1c223eea5 | 2026-12-26 05:39 PM |
| UAT34 | **MÔ HÌNH** (chỉ test thuần) | bl-01-nguon-viec.test.ts | 2026-12-21 11:43 AM |
| UAT81 | **CŨ** (đổi sau lần chạy: auth.tsx, bl-20-uat81-phieu-do-may-chu.test.ts) | apps/api/test/bl-20-uat81-phieu-do-may-chu.test.ts @ c94f10fff | 2026-12-26 12:34 AM |
| UAT72 | **CŨ** (đổi sau lần chạy: bl-21-uat72-gioi-han-the-may-chu.test.ts) | apps/api/test/bl-21-uat72-gioi-han-the-may-chu.test.ts @ c94f10fff | 2026-12-26 12:34 AM |
| UAT66 | **CŨ** (đổi sau lần chạy: bl-23-ghe-cua-toi.test.ts, yc-l1-bl23-1-mot-ghe.test.ts, ChiNhanhLamViec.tsx, …) | apps/api/test/bl-23-ghe-cua-toi.test.ts, apps/api/test/yc-l1-bl23-1-d7-ghe-trong-khoa.test.ts, apps/api/test/yc-l1-bl23-1-mot-ghe.test.ts, apps/web/src/lib/bl-23-ghe.test.ts @ b34ae6c58 | 2026-12-25 11:35 PM |
| UAT67 | **CŨ** (đổi sau lần chạy: uat67-bl-23-doi-ghe-may-chu.test.ts, ChiNhanhLamViec.tsx, AppLayout.tsx) | apps/api/test/uat67-bl-23-doi-ghe-may-chu.test.ts @ 996c16102 | 2026-12-26 12:14 AM |
| UAT69 | **CŨ** (đổi sau lần chạy: uat69-bl-26-ghe-kho-may-chu.test.ts) | apps/api/test/uat69-bl-26-ghe-kho-may-chu.test.ts @ dc4a3b016 | 2026-12-25 11:49 PM |
| UAT22 | ĐẠT | bl-14-trung-tam-kiem-soat.test.ts | 2026-12-21 07:19 PM |
| UAT23 | **MÔ HÌNH** (chỉ test thuần) | bl-14-trung-tam-kiem-soat.test.ts | 2026-12-21 07:19 PM |
| UAT24 | ĐẠT | bl-14-trung-tam-kiem-soat.test.ts | 2026-12-21 07:19 PM |
| L2-C02 | ĐẠT | apps/api/test/bl-22-tuy-chon-may-chu.test.ts @ c94f10fff | 2026-12-26 12:34 AM |
| UAT56 | **CŨ** (đổi sau lần chạy: bl-11-san-sang-khoa-ky.test.ts) | bl-11-san-sang-khoa-ky.test.ts | 2026-12-22 08:26 AM |
| UAT57 | **CŨ** (đổi sau lần chạy: bl-12-bctc-tong-hop.test.ts) | bl-12-bctc-tong-hop.test.ts, bl-12-bo-tong-hop.test.ts | 2026-12-22 09:03 AM |
| UAT58 | **CŨ** (đổi sau lần chạy: bl-12-bctc-tong-hop.test.ts) | bl-12-bctc-tong-hop.test.ts, bl-12-bo-tong-hop.test.ts | 2026-12-22 09:03 AM |
| UAT59 | **CŨ** (đổi sau lần chạy: bl-12-bctc-tong-hop.test.ts) | bl-12-bctc-tong-hop.test.ts, bl-12-bo-tong-hop.test.ts | 2026-12-22 09:03 AM |
| UAT60 | **CŨ** (đổi sau lần chạy: bl-12-bctc-tong-hop.test.ts) | bl-12-bctc-tong-hop.test.ts | 2026-12-22 09:03 AM |
| UAT61 | **CŨ** (đổi sau lần chạy: bl-12-bctc-tong-hop.test.ts) | bl-12-bctc-tong-hop.test.ts | 2026-12-22 09:03 AM |
| UAT62 | **CŨ** (đổi sau lần chạy: bl-12-bctc-tong-hop.test.ts) | bl-12-bctc-tong-hop.test.ts, bl-12-bo-tong-hop.test.ts | 2026-12-22 09:03 AM |
| L1-C11 | ĐẠT | lõi open-silk v0.9.15 3483497a @ ced5cc199 | 2026-12-25 10:14 PM |
| L1-C13 | ĐẠT | lõi open-silk v0.9.15 3483497a @ ced5cc199 | 2026-12-25 10:14 PM |
| L1-C01 | ĐẠT | lõi open-silk v0.9.15 3483497a @ ced5cc199 | 2026-12-25 10:14 PM |
| L1-C02 | ĐẠT | lõi open-silk v0.9.15 3483497a @ ced5cc199 | 2026-12-25 10:14 PM |
| L1-C03 | ĐẠT | lõi open-silk v0.9.15 3483497a @ ced5cc199 | 2026-12-25 10:14 PM |
| L1-C04 | ĐẠT | lõi open-silk v0.9.15 3483497a @ ced5cc199 | 2026-12-25 10:14 PM |
| L1-C05 | ĐẠT | lõi open-silk v0.9.15 3483497a @ ced5cc199 | 2026-12-25 10:14 PM |
| L1-C06 | ĐẠT | lõi open-silk v0.9.15 3483497a @ ced5cc199 | 2026-12-25 10:14 PM |
| L1-C07 | ĐẠT | lõi open-silk v0.9.15 3483497a @ ced5cc199 | 2026-12-25 10:14 PM |
| L1-C08 | ĐẠT | lõi open-silk v0.9.15 3483497a @ ced5cc199 | 2026-12-25 10:14 PM |
| L1-C09 | ĐẠT | lõi open-silk v0.9.15 3483497a @ ced5cc199 | 2026-12-25 10:14 PM |
| L1-C15 | ĐẠT | lõi open-silk v0.9.15 3483497a @ ced5cc199 | 2026-12-25 10:14 PM |
| UAT63 | **CŨ** (đổi sau lần chạy: l2-01-ghe-het-gio.test.ts) | l2-01-ghe-het-gio.test.ts | 2026-12-23 09:25 AM |
| UAT68 | **CŨ** (đổi sau lần chạy: bl-24-phieu-do-may-chu.test.ts) | apps/api/test/bl-24-phieu-do-may-chu.test.ts, apps/web/src/layout/bl-24-phieu-do-may-chu.test.ts @ f3c212ae9 | 2026-12-26 01:59 PM |
| UAT70 | **CŨ** (đổi sau lần chạy: bl-24-phieu-do-may-chu.test.ts) | apps/api/test/bl-24-phieu-do-may-chu.test.ts, apps/web/src/layout/bl-24-phieu-do-may-chu.test.ts @ f3c212ae9 | 2026-12-26 01:59 PM |
| UAT71 | **CŨ** (đổi sau lần chạy: bl-24-phieu-do-may-chu.test.ts, bl-24-goc-doi.test.ts) | apps/api/test/bl-24-goc-doi.test.ts, apps/api/test/bl-24-phieu-do-may-chu.test.ts, apps/web/src/layout/bl-24-phieu-do-may-chu.test.ts @ f3c212ae9 | 2026-12-26 01:59 PM |
| UAT82 | **CŨ** (đổi sau lần chạy: bl-24-uat82-nguoi-nhan.test.ts, bl-24-phieu-do-may-chu.test.ts) | apps/api/test/bl-24-phieu-do-may-chu.test.ts, apps/api/test/bl-24-uat82-nguoi-nhan.test.ts, apps/web/src/layout/bl-24-nguoi-nhan.test.tsx, apps/web/src/layout/bl-24-phieu-do-may-chu.test.ts @ f3c212ae9 | 2026-12-26 01:59 PM |
| UAT80 | **CŨ** (đổi sau lần chạy: bl-28-bo-loc-theo-vai.test.ts) | bl-28-bo-loc-theo-vai.test.ts, bl-28-bo-loc-theo-vai.test.tsx | 2026-12-23 09:30 AM |
| UAT38 | **CŨ** (đổi sau lần chạy: bl-09-mua-giao-thang.test.ts) | bl-09-mua-giao-thang.test.ts | 2026-12-24 05:36 AM |
| UAT39 | **CŨ** (đổi sau lần chạy: bl-09-mua-giao-thang.test.ts) | bl-09-mua-giao-thang.test.ts | 2026-12-24 05:36 AM |
| UAT40 | **CŨ** (đổi sau lần chạy: bl-09-mua-giao-thang.test.ts) | bl-09-mua-giao-thang.test.ts | 2026-12-24 05:36 AM |
| UAT64 | **CŨ** (đổi sau lần chạy: bl-25-ban-lam-viec.test.ts) | bl-25-ban-lam-viec.test.ts | 2026-12-24 05:36 AM |
| UAT65 | **CŨ** (đổi sau lần chạy: bl-25-ban-lam-viec.test.ts) | bl-25-ban-lam-viec.test.ts | 2026-12-24 05:36 AM |
| UAT77 | **CŨ** (đổi sau lần chạy: bl-25-ban-lam-viec.test.ts) | bl-25-ban-lam-viec.test.ts | 2026-12-24 05:36 AM |
| UAT78 | **CŨ** (đổi sau lần chạy: bl-25-ban-lam-viec.test.ts) | bl-25-ban-lam-viec.test.ts | 2026-12-24 05:36 AM |
| UAT79 | **CŨ** (đổi sau lần chạy: bl-25-ban-lam-viec.test.ts) | bl-25-ban-lam-viec.test.ts | 2026-12-24 05:36 AM |
| L3-C02 | **CŨ** (đổi sau lần chạy: bl-13-luong-khong-gia.test.ts) | bl-13-luong-khong-gia.test.ts | 2026-12-24 05:36 AM |
| UAT41 | ĐẠT | bl-07-ca-ban-phieu-nop.test.ts | 2026-12-24 05:36 AM |
| UAT42 | ĐẠT | bl-07-ca-ban-phieu-nop.test.ts | 2026-12-24 05:36 AM |
| UAT43 | **ĐỎ** | apps/api/test/bl-18-sao-ke-ghep-qr.test.ts (it.fails: lỗ còn) | 2026-12-24 05:18 PM |
| UAT44 | ĐẠT | apps/api/test/bl-18-sao-ke-ghep-qr.test.ts | 2026-12-24 05:18 PM |
| UAT45 | ĐẠT | apps/api/test/bl-18-sao-ke-ghep-qr.test.ts | 2026-12-24 05:18 PM |
| UAT52 | **CŨ** (đổi sau lần chạy: s048-20-tra-no-noi-bo.test.ts) | s048-20-tra-no-noi-bo.test.ts | 2026-12-24 05:36 AM |
| UAT53 | **CŨ** (đổi sau lần chạy: bl-10-muc-dich-chuyen-tien.test.ts) | bl-10-muc-dich-chuyen-tien.test.ts | 2026-12-24 05:36 AM |
| UAT54 | **CŨ** (đổi sau lần chạy: bl-10-muc-dich-chuyen-tien.test.ts) | bl-10-muc-dich-chuyen-tien.test.ts | 2026-12-24 05:36 AM |
| UAT55 | **CŨ** (đổi sau lần chạy: bl-10-muc-dich-chuyen-tien.test.ts) | bl-10-muc-dich-chuyen-tien.test.ts | 2026-12-24 05:36 AM |
| L3-C01 | **CŨ** (đổi sau lần chạy: s048-20-tra-no-noi-bo.test.ts) | s048-20-tra-no-noi-bo.test.ts | 2026-12-24 05:36 AM |
| L1-C12 | ĐẠT | bl-03-mot-lan-thu-mot-but-toan.test.ts | 2026-12-24 11:20 AM |
| L1-C23 | ĐẠT | apps/api/test/bl-30-cong-ghi-so.test.ts @ 8b64e8e79 | 2026-12-26 10:30 PM |
| L1-C24 | ĐẠT | apps/api/test/bl-30-cong-ghi-so.test.ts @ 8b64e8e79 | 2026-12-26 10:30 PM |
| L1-C25 | ĐẠT | apps/api/test/bl-30-cong-ghi-so.test.ts @ 8b64e8e79 | 2026-12-26 10:30 PM |
| L1-C16 | ĐẠT | apps/api/test/l1-c16-ban-loi-ghim.test.ts @ 4a45320d7 | 2026-12-26 12:26 PM |
| L1-C17 | ĐẠT | apps/api/test/l1-c17-nang-loi-ban-sao.test.ts @ 4a45320d7 | 2026-12-26 12:26 PM |
| L1-C18 | ĐẠT | apps/api/test/l1-c18-ngay-kinh-doanh.test.ts @ a6291e4a4 | 2026-12-26 03:55 PM |
| L1-C26 | ĐẠT | apps/api/test/l1-c26-ba-viec-rieng.test.ts @ 6081fc428 | 2026-12-26 05:17 PM |
| L1-C21 | ĐẠT | apps/api/test/bl-08-nguon-that.test.ts @ 1c223eea5 | 2026-12-26 05:39 PM |
| L1-C19 | ĐẠT | apps/api/test/bl-08-nguon-that.test.ts @ 1c223eea5 | 2026-12-26 05:39 PM |
| L1-C14 | ĐẠT | apps/api/test/l1-c14-noi-ca-phieu-nop.test.ts @ af76d4f0d | 2026-12-26 06:23 PM |
| L1-C20 | ĐẠT | apps/api/test/l1-c20-qr-cho-qua-han.test.ts @ af76d4f0d | 2026-12-26 06:23 PM |
| L1-C10 | ĐẠT | apps/api/test/l1-c10-nang-loi-giu-so.test.ts @ 8b64e8e79 | 2026-12-26 10:30 PM |

## Lịch sử

| Lúc | Lane 1 | Lane 2 | Lane 3 | Lane 4 |
|---|---:|---:|---:|---:|
| 2026-12-26 02:01 PM | 88,9 | 90,7 | 80,5 | 50,3 |
| 2026-12-26 02:01 PM | 88,9 | 92 | 80,5 | 50,3 |
| 2026-12-26 02:24 PM | 88,9 | 92 | 80,5 | 50,3 |
| 2026-12-26 03:45 PM | 89,9 | 92 | 80,5 | 50,3 |
| 2026-12-26 03:56 PM | 89,9 | 92 | 80,5 | 50,3 |
| 2026-12-26 04:14 PM | 89,9 | 92 | 80,5 | 50,3 |
| 2026-12-26 05:18 PM | 92 | 92 | 80,5 | 52,7 |
| 2026-12-26 05:40 PM | 93 | 92 | 80,5 | 52,7 |
| 2026-12-26 06:23 PM | 96 | 92 | 80,5 | 52,7 |
| 2026-12-26 10:31 PM | 98 | 37 | 51,6 | 34,2 |
