# Scoreboard bốn lane

<!-- Tệp SINH TỰ ĐỘNG: node docs/dac-ta-nghiep-vu/chia-viec/scoreboard.mjs --write. Không sửa tay: sửa lane-*.md hoặc nạp báo cáo test rồi chạy lại. -->

Điểm = 40% bước (✅ 1 · 🟡 0,5 · ☐ ⛔ 0 · ⏸ không tính) + 60% ca nghiệm thu. Ca chưa chạy, ca mô hình (chỉ test thuần) và ca có bằng chứng cũ (tệp trong phạm vi việc đổi sau lần chạy) tính 0. Cách dùng: [README](README.md).

## Tổng quan

| Lane | Điểm / 100 | Xong / việc | Đang làm | Ca đạt / đỏ / mô hình / chưa chạy | Làm được ngay | Đánh giá |
|---|---:|---:|---:|---:|---|---|
| [1 · hoanganh8389](lane-1-hoanganh8389.md) | **52,2** | 19 / 19 | 0 | 11 / 0 / 0 / 15 | — | Ghi xong nhưng ca chưa đạt: L1-02, L1-03, L1-04, L1-05, L1-06, L1-07, L1-08, L1-09, L1-11, L1-12, L1-13, L1-14, BL-30, L1-17 |
| [2 · H-Joyy](lane-2-h-joyy.md) | **64,7** | 11 / 15 | 4 | 6 / 0 / 0 / 6 | — | Ghi xong nhưng ca chưa đạt: BL-20, BL-21, BL-22, BL-23, BL-26 |
| [3 · Thuy2k](lane-3-thuy2k.md) | **85,5** | 12 / 12 | 0 | 22 / 0 / 0 / 7 | — | Ghi xong nhưng ca chưa đạt: BL-02, BL-25 |
| [4 · TrongKien125](lane-4-trongkien125.md) | **81,5** | 11 / 11 | 0 | 18 / 0 / 0 / 8 | — | Ghi xong nhưng ca chưa đạt: BL-17, BL-04, BL-16, BL-01 |

## Việc đang chặn lane khác

Làm trước những việc ở đầu bảng.

| Việc | Của lane | Đang chặn |
|---|---:|---|
| S047-49 | 2 | BL-27 (lane 3) |

## Lane 1 · hoanganh8389: nền dùng chung

Điểm lane tính theo tỷ trọng đã giao (16% dự án); đóng góp hiện tại 8,4% dự án. Nhóm chưa có tỷ trọng không vào điểm.

| Nhóm | Tỷ trọng | Điểm | Xong / việc | Ca đạt |
|---|---|---:|---:|---:|
| A. Phân quyền nâng cao, SoD, uỷ quyền | 5% | 40 | 6 / 6 | 0 / 5 |
| B. Giao việc theo vai trò và phạm vi | 3% | 40 | 2 / 2 | 0 / 3 |
| C. Vòng đời xử lý ngoại lệ | 2% | 40 | 1 / 1 | 0 / 1 |
| D. Hợp đồng, migration, tương thích | 2% | 64 | 5 / 5 | 2 / 5 |
| E. Trust Framework bổ sung | 1% | 40 | 1 / 1 | 0 / 1 |
| F. Nâng cấp OpenSilk dùng chung | 3% | 89,1 | 4 / 4 | 9 / 11 |

| Việc | Trạng thái | Còn chờ | Ca nghiệm thu |
|---|---|---|---|
| L1-01 | ✅ | — | — |
| L1-02 | ✅ | — | L1-C01 chưa chạy |
| L1-03 | ✅ | — | L1-C02 chưa chạy |
| L1-04 | ✅ | — | L1-C03 chưa chạy |
| L1-05 | ✅ | — | L1-C04 chưa chạy |
| L1-06 | ✅ | — | L1-C05 chưa chạy |
| L1-07 | ✅ | — | L1-C06 chưa chạy, L1-C07 chưa chạy |
| L1-08 | ✅ | — | L1-C08 chưa chạy |
| L1-09 | ✅ | — | L1-C09 chưa chạy |
| L1-10 | ✅ | — | L1-C10 đạt |
| L1-11 | ✅ | — | L1-C11 chưa chạy |
| BL-03 | ✅ | — | L1-C12 đạt |
| L1-12 | ✅ | — | L1-C13 chưa chạy |
| L1-13 | ✅ | — | L1-C14 chưa chạy |
| L1-14 | ✅ | — | L1-C15 chưa chạy |
| BL-30 | ✅ | — | L1-C18 đạt, L1-C19 đạt, L1-C20 đạt, L1-C21 đạt, L1-C22 đạt, L1-C23 chưa chạy, L1-C24 đạt, L1-C25 đạt, L1-C26 đạt |
| L1-15 | ✅ | — | — |
| L1-16 | ✅ | — | L1-C16 đạt |
| L1-17 | ✅ | — | L1-C17 chưa chạy |

## Lane 2 · H-Joyy: giao diện, không gian làm việc

| Nhóm | Tỷ trọng | Điểm | Xong / việc | Ca đạt |
|---|---|---:|---:|---:|
| A. VFER, UIF/View | chưa giao | 75 | 3 / 6 | 0 / 0 |
| B. Không gian làm việc: khung thẻ, ghế, phiếu dở | chưa giao | 67,8 | 8 / 9 | 6 / 12 |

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
| BL-22 | ✅ | — | L2-C02 chưa chạy |
| BL-23 | ✅ | — | UAT66 chưa chạy, UAT67 chưa chạy |
| L2-01 | ✅ | — | UAT63 đạt |
| BL-24 | ✅ | — | UAT68 đạt, UAT70 đạt, UAT71 đạt, UAT82 đạt |
| BL-26 | ✅ | — | UAT69 chưa chạy |
| BL-28 | ✅ | — | UAT80 đạt |
| L2-02 | 🟡 | — | — |

## Lane 3 · Thuy2k: mua hàng, chuyển kho, công nợ nội bộ, bán hàng và dòng tiền, bàn làm việc

| Nhóm | Tỷ trọng | Điểm | Xong / việc | Ca đạt |
|---|---|---:|---:|---:|
| A. Mua hàng và chuyển kho | chưa giao | 100 | 4 / 4 | 8 / 8 |
| B. Công nợ, vốn, chi phí nội bộ | chưa giao | 82,9 | 4 / 4 | 5 / 7 |
| C. Bán hàng, dòng tiền, QR | chưa giao | 100 | 2 / 2 | 5 / 5 |
| D. Không gian làm việc: bàn làm việc và khung chứng từ | chưa giao | 66,7 | 2 / 2 | 4 / 9 |

| Việc | Trạng thái | Còn chờ | Ca nghiệm thu |
|---|---|---|---|
| BL-06 | ✅ | — | UAT46 đạt, UAT48 đạt |
| BL-13 | ✅ | — | L3-C02 đạt |
| BL-19 | ✅ | — | UAT47 đạt, UAT49 đạt |
| BL-09 | ✅ | — | UAT38 đạt, UAT39 đạt, UAT40 đạt |
| BL-02 | ✅ | — | UAT50 chưa chạy, UAT51 chưa chạy |
| L3-01 | ✅ | — | UAT52 đạt |
| S048-20 | ✅ | — | L3-C01 đạt |
| BL-10 | ✅ | — | UAT53 đạt, UAT54 đạt, UAT55 đạt |
| BL-07 | ✅ | — | UAT41 đạt, UAT42 đạt |
| BL-18 | ✅ | — | UAT43 đạt, UAT44 đạt, UAT45 đạt |
| BL-25 | ✅ | — | UAT64 chưa chạy, UAT65 chưa chạy, UAT77 chưa chạy, UAT78 chưa chạy, UAT79 chưa chạy |
| BL-27 | ✅ | **S047-49** (lane 2) | UAT73 đạt, UAT74 đạt, UAT75 đạt, UAT76 đạt |

## Lane 4 · TrongKien125: kiểm soát, tổ chức, khoá kỳ

| Nhóm | Tỷ trọng | Điểm | Xong / việc | Ca đạt |
|---|---|---:|---:|---:|
| A. Kiểm soát và xử lý ngoại lệ | chưa giao | 100 | 2 / 2 | 6 / 6 |
| B. Tổ chức, phân quyền, công việc | chưa giao | 58 | 4 / 4 | 3 / 10 |
| C. Khoá kỳ và BCTC tổng hợp | chưa giao | 100 | 2 / 2 | 7 / 7 |
| D. Trạng thái dữ liệu và nhật ký | chưa giao | 80 | 3 / 3 | 2 / 3 |

| Việc | Trạng thái | Còn chờ | Ca nghiệm thu |
|---|---|---|---|
| BL-05 | ✅ | — | UAT35 đạt, UAT36 đạt, UAT37 đạt |
| BL-14 | ✅ | — | UAT22 đạt, UAT23 đạt, UAT24 đạt |
| BL-17 | ✅ | — | UAT30 chưa chạy, UAT33 chưa chạy |
| BL-15 | ✅ | — | UAT25 đạt, UAT26 đạt, UAT27 đạt |
| BL-04 | ✅ | — | L4-C01 chưa chạy |
| BL-16 | ✅ | — | UAT28 chưa chạy, UAT29 chưa chạy, UAT31 chưa chạy, UAT32 chưa chạy |
| BL-11 | ✅ | — | UAT56 đạt |
| BL-12 | ✅ | — | UAT57 đạt, UAT58 đạt, UAT59 đạt, UAT60 đạt, UAT61 đạt, UAT62 đạt |
| BL-08 | ✅ | — | UAT21 đạt |
| BL-01 | ✅ | — | UAT34 chưa chạy |
| BL-29 | ✅ | — | UAT83 đạt |

## Ca đã có kết quả

| Ca | Kết quả | Bằng chứng | Lúc chạy |
|---|---|---|---|
| L4-C01 | **CŨ** (đổi sau lần chạy: kho01-pham-vi-theo-phia.test.ts, bl-04-khong-tu-duyet-chuyen-kho.test.ts) | apps/api/test/bl-04-khong-tu-duyet-chuyen-kho.test.ts, apps/api/test/kho01-pham-vi-theo-phia.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT50 | **CŨ** (đổi sau lần chạy: KiemSoatNoiBoPage.tsx) | bl-02-cong-no-noi-bo-hai-chieu.test.ts | 2026-12-24 05:36 AM |
| UAT51 | **CŨ** (đổi sau lần chạy: KiemSoatNoiBoPage.tsx) | bl-02-cong-no-noi-bo-hai-chieu.test.ts | 2026-12-24 05:36 AM |
| UAT46 | ĐẠT | apps/api/test/bl-06-hang-treo-theo-lo.test.ts @ 4a45320d7 | 2026-12-26 12:26 PM |
| UAT48 | ĐẠT | apps/api/test/bl-06-hang-treo-theo-lo.test.ts @ 4a45320d7 | 2026-12-26 12:26 PM |
| UAT47 | ĐẠT | apps/api/test/bl-19-hanh-trinh-chuyen-kho.test.ts @ d90366332 | 2026-12-27 08:11 PM |
| UAT49 | ĐẠT | apps/api/test/bl-19-hanh-trinh-chuyen-kho.test.ts, apps/api/test/bl-19-nhan-dong-thoi.test.ts @ d90366332 | 2026-12-27 08:11 PM |
| UAT30 | **CŨ** (đổi sau lần chạy: queue.routes.ts) | apps/api/test/bl-17-viec-dung-ghe.test.ts @ 93157b1a6 | 2026-12-29 10:34 AM |
| UAT33 | **CŨ** (đổi sau lần chạy: queue.routes.ts) | apps/api/test/bl-17-viec-dung-ghe.test.ts @ 93157b1a6 | 2026-12-29 10:34 AM |
| UAT21 | ĐẠT | apps/api/test/bl-08-nguon-that.test.ts @ 42d8a2e71 | 2026-12-27 01:09 AM |
| UAT34 | **CŨ** (đổi sau lần chạy: useViec.ts) | apps/api/test/bl-01-uat34-nguon-that.test.ts @ 2885a123c | 2026-12-27 04:23 PM |
| UAT81 | **CŨ** (đổi sau lần chạy: TabWorkspace.tsx, auth.tsx) | apps/api/test/bl-20-uat81-phieu-do-may-chu.test.ts, apps/web/src/layout/bl-20-tach-phieu-do.test.ts @ c39a3a612 | 2026-12-27 07:12 PM |
| UAT72 | **CŨ** (đổi sau lần chạy: TabWorkspace.tsx) | apps/api/test/bl-21-uat72-gioi-han-the-may-chu.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT66 | **CŨ** (đổi sau lần chạy: ChiNhanhLamViec.tsx, AppLayout.tsx) | apps/api/test/bl-23-ghe-cua-toi.test.ts, apps/api/test/yc-l1-bl23-1-d7-ghe-trong-khoa.test.ts, apps/api/test/yc-l1-bl23-1-mot-ghe.test.ts, apps/web/src/lib/bl-23-ghe.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT67 | **CŨ** (đổi sau lần chạy: ChiNhanhLamViec.tsx, AppLayout.tsx) | apps/api/test/uat67-bl-23-doi-ghe-may-chu.test.ts, apps/web/src/lib/bl-23-ghe.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT69 | **CŨ** (đổi sau lần chạy: TabWorkspace.tsx) | apps/api/test/uat69-bl-26-ghe-kho-may-chu.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT22 | ĐẠT | bl-14-trung-tam-kiem-soat.test.ts | 2026-12-21 07:19 PM |
| UAT23 | ĐẠT | apps/api/test/bl-14-uat23-so-that.test.ts @ 2885a123c | 2026-12-27 04:23 PM |
| UAT24 | ĐẠT | bl-14-trung-tam-kiem-soat.test.ts | 2026-12-21 07:19 PM |
| L2-C02 | **CŨ** (đổi sau lần chạy: BoLocCuaToi.tsx) | apps/api/test/bl-22-tuy-chon-may-chu.test.ts, apps/web/src/lib/bl-22-tuy-chon-may-chu.test.ts @ 84d52c2de | 2026-12-28 11:37 PM |
| UAT56 | ĐẠT | apps/api/test/bl-11-san-sang-khoa-ky.test.ts, apps/web/src/phan-he/ke-toan/periods/bl-11-san-sang-khoa-ky.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT57 | ĐẠT | apps/api/test/bl-12-bctc-tong-hop.test.ts, apps/web/src/phan-he/ke-toan/reports/bl-12-bo-tong-hop.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT58 | ĐẠT | apps/api/test/bl-12-bctc-tong-hop.test.ts, apps/web/src/phan-he/ke-toan/reports/bl-12-bo-tong-hop.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT59 | ĐẠT | apps/api/test/bl-12-bctc-tong-hop.test.ts, apps/web/src/phan-he/ke-toan/reports/bl-12-bo-tong-hop.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT60 | ĐẠT | apps/api/test/bl-12-bctc-tong-hop.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT61 | ĐẠT | apps/api/test/bl-12-bctc-tong-hop.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT62 | ĐẠT | apps/api/test/bl-12-bctc-tong-hop.test.ts, apps/web/src/phan-he/ke-toan/reports/bl-12-bo-tong-hop.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| L1-C11 | **CŨ** (lõi v0.9.17, app ghim v0.9.18) | lõi open-silk v0.9.17 fbfc5921 @ 9010c1391 (cây bẩn) | 2026-12-27 07:11 PM |
| L1-C13 | **CŨ** (lõi v0.9.17, app ghim v0.9.18) | lõi open-silk v0.9.17 fbfc5921 @ 9010c1391 (cây bẩn) | 2026-12-27 07:11 PM |
| L1-C01 | **CŨ** (lõi v0.9.17, app ghim v0.9.18) | lõi open-silk v0.9.17 fbfc5921 @ 9010c1391 (cây bẩn) | 2026-12-27 07:11 PM |
| L1-C02 | **CŨ** (lõi v0.9.17, app ghim v0.9.18) | lõi open-silk v0.9.17 fbfc5921 @ 9010c1391 (cây bẩn) | 2026-12-27 07:11 PM |
| L1-C03 | **CŨ** (lõi v0.9.17, app ghim v0.9.18) | lõi open-silk v0.9.17 fbfc5921 @ 9010c1391 (cây bẩn) | 2026-12-27 07:11 PM |
| L1-C04 | **CŨ** (lõi v0.9.17, app ghim v0.9.18) | lõi open-silk v0.9.17 fbfc5921 @ 9010c1391 (cây bẩn) | 2026-12-27 07:11 PM |
| L1-C05 | **CŨ** (lõi v0.9.17, app ghim v0.9.18) | lõi open-silk v0.9.17 fbfc5921 @ 9010c1391 (cây bẩn) | 2026-12-27 07:11 PM |
| L1-C06 | **CŨ** (lõi v0.9.17, app ghim v0.9.18) | lõi open-silk v0.9.17 fbfc5921 @ 9010c1391 (cây bẩn) | 2026-12-27 07:11 PM |
| L1-C07 | **CŨ** (lõi v0.9.17, app ghim v0.9.18) | lõi open-silk v0.9.17 fbfc5921 @ 9010c1391 (cây bẩn) | 2026-12-27 07:11 PM |
| L1-C08 | **CŨ** (lõi v0.9.17, app ghim v0.9.18) | lõi open-silk v0.9.17 fbfc5921 @ 9010c1391 (cây bẩn) | 2026-12-27 07:11 PM |
| L1-C09 | **CŨ** (lõi v0.9.17, app ghim v0.9.18) | lõi open-silk v0.9.17 fbfc5921 @ 9010c1391 (cây bẩn) | 2026-12-27 07:11 PM |
| L1-C15 | **CŨ** (lõi v0.9.17, app ghim v0.9.18) | lõi open-silk v0.9.17 fbfc5921 @ 9010c1391 (cây bẩn) | 2026-12-27 07:11 PM |
| UAT63 | ĐẠT | apps/api/test/l2-01-ghe-het-gio.test.ts, apps/web/src/lib/l2-01-ghe-het-gio.test.ts @ c43dd20cb | 2026-12-28 06:27 PM |
| UAT68 | ĐẠT | apps/api/test/bl-24-phieu-do-may-chu.test.ts, apps/web/src/layout/bl-24-phieu-do-may-chu.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT70 | ĐẠT | apps/api/test/bl-24-phieu-do-may-chu.test.ts, apps/web/src/layout/bl-24-phieu-do-may-chu.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT71 | ĐẠT | apps/api/test/bl-24-goc-doi.test.ts, apps/api/test/bl-24-phieu-do-may-chu.test.ts, apps/web/src/layout/bl-24-phieu-do-may-chu.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT82 | ĐẠT | apps/api/test/bl-24-phieu-do-may-chu.test.ts, apps/api/test/bl-24-uat82-nguoi-nhan.test.ts, apps/web/src/layout/bl-24-nguoi-nhan.test.tsx, apps/web/src/layout/bl-24-phieu-do-may-chu.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT80 | ĐẠT | apps/api/test/bl-28-bo-loc-theo-vai.test.ts, apps/web/src/components/khung/bl-28-bo-loc-theo-vai.test.tsx @ c448be93a | 2027-01-01 03:43 AM |
| UAT38 | ĐẠT | apps/api/test/bl-09-mua-giao-thang.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT39 | ĐẠT | apps/api/test/bl-09-mua-giao-thang.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT40 | ĐẠT | apps/api/test/bl-09-mua-giao-thang.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT64 | **CŨ** (đổi sau lần chạy: TongQuanPage.tsx, TongQuanPage.tsx) | apps/api/test/bl-25-ban-lam-viec.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT65 | **CŨ** (đổi sau lần chạy: TongQuanPage.tsx, TongQuanPage.tsx) | apps/api/test/bl-25-ban-lam-viec.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT77 | **CŨ** (đổi sau lần chạy: TongQuanPage.tsx, TongQuanPage.tsx) | apps/api/test/bl-25-ban-lam-viec.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT78 | **CŨ** (đổi sau lần chạy: TongQuanPage.tsx, TongQuanPage.tsx) | apps/api/test/bl-25-ban-lam-viec.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT79 | **CŨ** (đổi sau lần chạy: TongQuanPage.tsx, TongQuanPage.tsx) | apps/api/test/bl-25-ban-lam-viec.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| L3-C02 | ĐẠT | apps/api/test/bl-13-luong-khong-gia.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT41 | ĐẠT | bl-07-ca-ban-phieu-nop.test.ts | 2026-12-24 05:36 AM |
| UAT42 | ĐẠT | bl-07-ca-ban-phieu-nop.test.ts | 2026-12-24 05:36 AM |
| UAT43 | ĐẠT | apps/api/test/bl-18-sao-ke-ghep-qr.test.ts @ d90366332 | 2026-12-27 08:11 PM |
| UAT44 | ĐẠT | apps/api/test/bl-18-sao-ke-ghep-qr.test.ts @ d90366332 | 2026-12-27 08:11 PM |
| UAT45 | ĐẠT | apps/api/test/bl-18-sao-ke-ghep-qr.test.ts @ d90366332 | 2026-12-27 08:11 PM |
| UAT52 | ĐẠT | apps/api/test/s048-20-tra-no-noi-bo.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT53 | ĐẠT | apps/api/test/bl-10-muc-dich-chuyen-tien.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT54 | ĐẠT | apps/api/test/bl-10-muc-dich-chuyen-tien.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT55 | ĐẠT | apps/api/test/bl-10-muc-dich-chuyen-tien.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| L3-C01 | ĐẠT | apps/api/test/s048-20-tra-no-noi-bo.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| L1-C12 | ĐẠT | bl-03-mot-lan-thu-mot-but-toan.test.ts | 2026-12-24 11:20 AM |
| L1-C23 | **CŨ** (lõi v0.9.17, app ghim v0.9.18) | lõi open-silk v0.9.17 fbfc5921 @ 9010c1391 (cây bẩn) | 2026-12-27 07:11 PM |
| L1-C24 | ĐẠT | apps/api/test/bl-30-cong-ghi-so.test.ts @ 42d8a2e71 | 2026-12-27 01:09 AM |
| L1-C25 | ĐẠT | apps/api/test/bl-30-cong-ghi-so-lon.test.ts, apps/api/test/bl-30-cong-ghi-so.test.ts @ 42d8a2e71 | 2026-12-27 01:09 AM |
| L1-C16 | ĐẠT | apps/api/test/l1-c16-ban-loi-ghim.test.ts @ 4a45320d7 | 2026-12-26 12:26 PM |
| L1-C17 | **CŨ** (đổi sau lần chạy: l1-c17-nang-loi-ban-sao.test.ts) | apps/api/test/l1-c17-nang-loi-ban-sao.test.ts @ c1b451f5c | 2026-12-27 06:42 PM |
| L1-C18 | ĐẠT | apps/api/test/l1-c18-ngay-kinh-doanh.test.ts @ 42d8a2e71 | 2026-12-27 01:09 AM |
| L1-C26 | ĐẠT | apps/api/test/l1-c26-ba-viec-rieng.test.ts @ 42d8a2e71 | 2026-12-27 01:09 AM |
| L1-C21 | ĐẠT | apps/api/test/bl-08-nguon-that.test.ts @ 42d8a2e71 | 2026-12-27 01:09 AM |
| L1-C19 | ĐẠT | apps/api/test/bl-08-nguon-that.test.ts @ 42d8a2e71 | 2026-12-27 01:09 AM |
| L1-C14 | **CŨ** (lõi v0.9.17, app ghim v0.9.18) | lõi open-silk v0.9.17 fbfc5921 @ 9010c1391 (cây bẩn) | 2026-12-27 07:11 PM |
| L1-C20 | ĐẠT | apps/api/test/l1-c20-qr-cho-qua-han.test.ts @ 42d8a2e71 | 2026-12-27 01:09 AM |
| L1-C10 | ĐẠT | apps/api/test/l1-c10-nang-loi-giu-so.test.ts @ 8b64e8e79 | 2026-12-26 10:30 PM |
| UAT35 | ĐẠT | apps/api/test/bl-05-ho-so-ngoai-le-api.test.ts @ 534fc5717 | 2026-12-27 07:51 PM |
| UAT36 | ĐẠT | apps/api/test/bl-05-ho-so-ngoai-le-api.test.ts @ 534fc5717 | 2026-12-27 07:51 PM |
| UAT37 | ĐẠT | apps/api/test/bl-05-ho-so-ngoai-le-api.test.ts @ 534fc5717 | 2026-12-27 07:51 PM |
| UAT25 | ĐẠT | apps/api/test/bl-15-ho-so-don-vi.test.ts @ 534fc5717 | 2026-12-27 07:51 PM |
| UAT26 | ĐẠT | apps/api/test/bl-15-ho-so-don-vi.test.ts @ 534fc5717 | 2026-12-27 07:51 PM |
| UAT27 | ĐẠT | apps/api/test/bl-15-ho-so-don-vi.test.ts @ 534fc5717 | 2026-12-27 07:51 PM |
| UAT28 | **CŨ** (đổi sau lần chạy: bl-16-tham-quyen-xuat.test.tsx) | apps/api/test/bl-16-tham-quyen-xuat.test.ts, apps/web/src/phan-he/kho/chuyen-kho/bl-16-tham-quyen-xuat.test.tsx @ 2885a123c | 2026-12-27 04:23 PM |
| UAT29 | **CŨ** (đổi sau lần chạy: bl-16-tham-quyen-xuat.test.tsx) | apps/api/test/bl-16-tham-quyen-xuat.test.ts, apps/web/src/phan-he/kho/chuyen-kho/bl-16-tham-quyen-xuat.test.tsx @ 2885a123c | 2026-12-27 04:23 PM |
| UAT31 | **CŨ** (đổi sau lần chạy: bl-16-tham-quyen-xuat.test.tsx) | apps/api/test/bl-16-tham-quyen-xuat.test.ts, apps/web/src/phan-he/kho/chuyen-kho/bl-16-tham-quyen-xuat.test.tsx @ 2885a123c | 2026-12-27 04:23 PM |
| UAT32 | **CŨ** (đổi sau lần chạy: bl-16-tham-quyen-xuat.test.tsx) | apps/api/test/bl-16-tham-quyen-xuat.test.ts, apps/web/src/phan-he/kho/chuyen-kho/bl-16-tham-quyen-xuat.test.tsx @ 2885a123c | 2026-12-27 04:23 PM |
| L1-C22 | ĐẠT | apps/api/test/l1-c22-mot-lan-thu-dem-mot-lan.test.ts @ c1b451f5c | 2026-12-27 06:42 PM |
| UAT83 | ĐẠT | apps/api/test/bl-29-uat83-nhat-ky.test.ts, apps/web/src/lib/bl-29-may-ghe-ngoi.test.ts @ 9010c1391 | 2026-12-27 07:08 PM |
| UAT74 | ĐẠT | apps/api/test/bl-27-khung-chung-tu.test.ts, apps/web/src/phan-he/kho/chuyen-kho/bl-27-khung-chuyen-kho.test.tsx @ ed6911997 | 2026-12-27 11:42 PM |
| UAT75 | ĐẠT | apps/api/test/bl-27-khung-chung-tu.test.ts @ ed6911997 | 2026-12-27 11:42 PM |
| UAT76 | ĐẠT | apps/api/test/bl-27-khung-chung-tu.test.ts, apps/web/src/phan-he/kho/chuyen-kho/bl-27-khung-chuyen-kho.test.tsx @ ed6911997 | 2026-12-27 11:42 PM |
| UAT73 | ĐẠT | apps/api/test/bl-27-khung-chung-tu.test.ts, apps/web/src/features/vouchers/bl-27-khung-ba-phieu.test.tsx @ ed6911997 | 2026-12-27 11:42 PM |

## Lịch sử

| Lúc | Lane 1 | Lane 2 | Lane 3 | Lane 4 |
|---|---:|---:|---:|---:|
| 2026-12-27 08:12 PM | 100 | 82 | 88,4 | 100 |
| 2026-12-27 10:30 PM | 100 | 82 | 94,6 | 100 |
| 2026-12-27 11:43 PM | 100 | 82 | 96,7 | 100 |
| 2026-12-27 11:43 PM | 100 | 82 | 100 | 100 |
| 2026-12-28 06:29 PM | 100 | 87 | 100 | 100 |
| 2026-12-28 11:42 PM | 100 | 87 | 100 | 100 |
| 2026-12-29 10:34 AM | 100 | 88,3 | 100 | 95,4 |
| 2026-12-29 10:37 AM | 100 | 88,3 | 100 | 100 |
| 2026-12-29 03:24 PM | 100 | 89,7 | 100 | 100 |
| 2027-01-01 03:44 AM | 52,2 | 64,7 | 85,5 | 81,5 |
