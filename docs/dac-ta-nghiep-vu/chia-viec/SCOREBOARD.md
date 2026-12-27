# Scoreboard bốn lane

<!-- Tệp SINH TỰ ĐỘNG: node docs/dac-ta-nghiep-vu/chia-viec/scoreboard.mjs --write. Không sửa tay: sửa lane-*.md hoặc nạp báo cáo test rồi chạy lại. -->

Điểm = 40% bước (✅ 1 · 🟡 0,5 · ☐ ⛔ 0 · ⏸ không tính) + 60% ca nghiệm thu. Ca chưa chạy, ca mô hình (chỉ test thuần) và ca có bằng chứng cũ (tệp trong phạm vi việc đổi sau lần chạy) tính 0. Cách dùng: [README](README.md).

## Tổng quan

| Lane | Điểm / 100 | Xong / việc | Đang làm | Ca đạt / đỏ / mô hình / chưa chạy | Làm được ngay | Đánh giá |
|---|---:|---:|---:|---:|---|---|
| [1 · hoanganh8389](lane-1-hoanganh8389.md) | **54,8** | 18 / 19 | 1 | 14 / 0 / 0 / 12 | — | Ghi xong nhưng ca chưa đạt: L1-02, L1-03, L1-04, L1-05, L1-06, L1-07, L1-08, L1-09, L1-11, L1-12, L1-14 |
| [2 · H-Joyy](lane-2-h-joyy.md) | **82** | 10 / 15 | 4 | 10 / 2 / 0 / 0 | L2-02 | Ghi xong nhưng ca chưa đạt: BL-28 |
| [3 · Thuy2k](lane-3-thuy2k.md) | **84,7** | 10 / 12 | 1 | 24 / 1 / 0 / 4 | — | Ghi xong nhưng ca chưa đạt: BL-18 |
| [4 · TrongKien125](lane-4-trongkien125.md) | **94,1** | 10 / 11 | 0 | 25 / 0 / 0 / 1 | BL-29 | Chưa bắt đầu |

## Việc đang chặn lane khác

Làm trước những việc ở đầu bảng.

| Việc | Của lane | Đang chặn |
|---|---:|---|
| S047-49 | 2 | BL-27 (lane 3) |

## Lane 1 · hoanganh8389: nền dùng chung

Điểm lane tính theo tỷ trọng đã giao (16% dự án); đóng góp hiện tại 8,8% dự án. Nhóm chưa có tỷ trọng không vào điểm.

| Nhóm | Tỷ trọng | Điểm | Xong / việc | Ca đạt |
|---|---|---:|---:|---:|
| A. Phân quyền nâng cao, SoD, uỷ quyền | 5% | 40 | 6 / 6 | 0 / 5 |
| B. Giao việc theo vai trò và phạm vi | 3% | 40 | 2 / 2 | 0 / 3 |
| C. Vòng đời xử lý ngoại lệ | 2% | 40 | 1 / 1 | 0 / 1 |
| D. Hợp đồng, migration, tương thích | 2% | 76 | 5 / 5 | 3 / 5 |
| E. Trust Framework bổ sung | 1% | 40 | 1 / 1 | 0 / 1 |
| F. Nâng cấp OpenSilk dùng chung | 3% | 95 | 3 / 4 | 11 / 11 |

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
| L1-13 | ✅ | — | L1-C14 đạt |
| L1-14 | ✅ | — | L1-C15 chưa chạy |
| BL-30 | 🟡 | — | L1-C18 đạt, L1-C19 đạt, L1-C20 đạt, L1-C21 đạt, L1-C22 đạt, L1-C23 đạt, L1-C24 đạt, L1-C25 đạt, L1-C26 đạt |
| L1-15 | ✅ | — | — |
| L1-16 | ✅ | — | L1-C16 đạt |
| L1-17 | ✅ | — | L1-C17 đạt |

## Lane 2 · H-Joyy: giao diện, không gian làm việc

| Nhóm | Tỷ trọng | Điểm | Xong / việc | Ca đạt |
|---|---|---:|---:|---:|
| A. VFER, UIF/View | chưa giao | 75 | 3 / 6 | 0 / 0 |
| B. Không gian làm việc: khung thẻ, ghế, phiếu dở | chưa giao | 83,3 | 7 / 9 | 10 / 12 |

| Việc | Trạng thái | Còn chờ | Ca nghiệm thu |
|---|---|---|---|
| S047-45 | ✅ | — | — |
| S047-46 | ✅ | — | — |
| S047-48 | 🟡 | — | — |
| S047-49 | 🟡 | S047-48 | — |
| S047-50 | 🟡 | — | — |
| S047-54 | ✅ | — | — |
| BL-20 | ✅ | — | UAT81 đạt |
| BL-21 | ✅ | — | UAT72 đạt |
| BL-22 | ✅ | — | L2-C02 đạt |
| BL-23 | ✅ | — | UAT66 đạt, UAT67 đạt |
| L2-01 | 🟡 | — | UAT63 **đỏ** |
| BL-24 | ✅ | — | UAT68 đạt, UAT70 đạt, UAT71 đạt, UAT82 đạt |
| BL-26 | ✅ | — | UAT69 đạt |
| BL-28 | ✅ | — | UAT80 **đỏ** |
| L2-02 | ☐ | — | — |

## Lane 3 · Thuy2k: mua hàng, chuyển kho, công nợ nội bộ, bán hàng và dòng tiền, bàn làm việc

| Nhóm | Tỷ trọng | Điểm | Xong / việc | Ca đạt |
|---|---|---:|---:|---:|
| A. Mua hàng và chuyển kho | chưa giao | 95 | 3 / 4 | 8 / 8 |
| B. Công nợ, vốn, chi phí nội bộ | chưa giao | 100 | 4 / 4 | 7 / 7 |
| C. Bán hàng, dòng tiền, QR | chưa giao | 88 | 2 / 2 | 4 / 5 |
| D. Không gian làm việc: bàn làm việc và khung chứng từ | chưa giao | 53,3 | 1 / 2 | 5 / 9 |

| Việc | Trạng thái | Còn chờ | Ca nghiệm thu |
|---|---|---|---|
| BL-06 | ✅ | — | UAT46 đạt, UAT48 đạt |
| BL-13 | ✅ | — | L3-C02 đạt |
| BL-19 | 🟡 | — | UAT47 đạt, UAT49 đạt |
| BL-09 | ✅ | — | UAT38 đạt, UAT39 đạt, UAT40 đạt |
| BL-02 | ✅ | — | UAT50 đạt, UAT51 đạt |
| L3-01 | ✅ | — | UAT52 đạt |
| S048-20 | ✅ | — | L3-C01 đạt |
| BL-10 | ✅ | — | UAT53 đạt, UAT54 đạt, UAT55 đạt |
| BL-07 | ✅ | — | UAT41 đạt, UAT42 đạt |
| BL-18 | ✅ | — | UAT43 **đỏ**, UAT44 đạt, UAT45 đạt |
| BL-25 | ✅ | — | UAT64 đạt, UAT65 đạt, UAT77 đạt, UAT78 đạt, UAT79 đạt |
| BL-27 | ☐ | **S047-49** (lane 2), BL-19 | UAT73 chưa chạy, UAT74 chưa chạy, UAT75 chưa chạy, UAT76 chưa chạy |

## Lane 4 · TrongKien125: kiểm soát, tổ chức, khoá kỳ

| Nhóm | Tỷ trọng | Điểm | Xong / việc | Ca đạt |
|---|---|---:|---:|---:|
| A. Kiểm soát và xử lý ngoại lệ | chưa giao | 100 | 2 / 2 | 6 / 6 |
| B. Tổ chức, phân quyền, công việc | chưa giao | 100 | 4 / 4 | 10 / 10 |
| C. Khoá kỳ và BCTC tổng hợp | chưa giao | 100 | 2 / 2 | 7 / 7 |
| D. Trạng thái dữ liệu và nhật ký | chưa giao | 66,7 | 2 / 3 | 2 / 3 |

| Việc | Trạng thái | Còn chờ | Ca nghiệm thu |
|---|---|---|---|
| BL-05 | ✅ | — | UAT35 đạt, UAT36 đạt, UAT37 đạt |
| BL-14 | ✅ | — | UAT22 đạt, UAT23 đạt, UAT24 đạt |
| BL-17 | ✅ | — | UAT30 đạt, UAT33 đạt |
| BL-15 | ✅ | — | UAT25 đạt, UAT26 đạt, UAT27 đạt |
| BL-04 | ✅ | — | L4-C01 đạt |
| BL-16 | ✅ | — | UAT28 đạt, UAT29 đạt, UAT31 đạt, UAT32 đạt |
| BL-11 | ✅ | — | UAT56 đạt |
| BL-12 | ✅ | — | UAT57 đạt, UAT58 đạt, UAT59 đạt, UAT60 đạt, UAT61 đạt, UAT62 đạt |
| BL-08 | ✅ | — | UAT21 đạt |
| BL-01 | ✅ | — | UAT34 đạt |
| BL-29 | ☐ | — | UAT83 chưa chạy |

## Ca đã có kết quả

| Ca | Kết quả | Bằng chứng | Lúc chạy |
|---|---|---|---|
| L4-C01 | ĐẠT | apps/api/test/bl-04-khong-tu-duyet-chuyen-kho.test.ts, apps/api/test/kho01-pham-vi-theo-phia.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT50 | ĐẠT | bl-02-cong-no-noi-bo-hai-chieu.test.ts | 2026-12-24 05:36 AM |
| UAT51 | ĐẠT | bl-02-cong-no-noi-bo-hai-chieu.test.ts | 2026-12-24 05:36 AM |
| UAT46 | ĐẠT | apps/api/test/bl-06-hang-treo-theo-lo.test.ts @ 4a45320d7 | 2026-12-26 12:26 PM |
| UAT48 | ĐẠT | apps/api/test/bl-06-hang-treo-theo-lo.test.ts @ 4a45320d7 | 2026-12-26 12:26 PM |
| UAT47 | ĐẠT | apps/api/test/bl-19-hanh-trinh-chuyen-kho.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT49 | ĐẠT | apps/api/test/bl-19-hanh-trinh-chuyen-kho.test.ts, apps/api/test/uat49-trung-ma-khac-noi-dung.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT30 | ĐẠT | apps/api/test/bl-17-viec-dung-ghe.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT33 | ĐẠT | apps/api/test/bl-17-viec-dung-ghe.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT21 | ĐẠT | apps/api/test/bl-08-nguon-that.test.ts @ 42d8a2e71 | 2026-12-27 01:09 AM |
| UAT34 | ĐẠT | apps/api/test/bl-01-uat34-nguon-that.test.ts @ 2885a123c | 2026-12-27 04:23 PM |
| UAT81 | ĐẠT | apps/api/test/bl-20-uat81-phieu-do-may-chu.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT72 | ĐẠT | apps/api/test/bl-21-uat72-gioi-han-the-may-chu.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT66 | ĐẠT | apps/api/test/bl-23-ghe-cua-toi.test.ts, apps/api/test/yc-l1-bl23-1-d7-ghe-trong-khoa.test.ts, apps/api/test/yc-l1-bl23-1-mot-ghe.test.ts, apps/web/src/lib/bl-23-ghe.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT67 | ĐẠT | apps/api/test/uat67-bl-23-doi-ghe-may-chu.test.ts, apps/web/src/lib/bl-23-ghe.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT69 | ĐẠT | apps/api/test/uat69-bl-26-ghe-kho-may-chu.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT22 | ĐẠT | bl-14-trung-tam-kiem-soat.test.ts | 2026-12-21 07:19 PM |
| UAT23 | ĐẠT | apps/api/test/bl-14-uat23-so-that.test.ts @ 2885a123c | 2026-12-27 04:23 PM |
| UAT24 | ĐẠT | bl-14-trung-tam-kiem-soat.test.ts | 2026-12-21 07:19 PM |
| L2-C02 | ĐẠT | apps/api/test/bl-22-tuy-chon-may-chu.test.ts @ c94f10fff | 2026-12-26 12:34 AM |
| UAT56 | ĐẠT | apps/api/test/bl-11-san-sang-khoa-ky.test.ts, apps/web/src/phan-he/ke-toan/periods/bl-11-san-sang-khoa-ky.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT57 | ĐẠT | apps/api/test/bl-12-bctc-tong-hop.test.ts, apps/web/src/phan-he/ke-toan/reports/bl-12-bo-tong-hop.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT58 | ĐẠT | apps/api/test/bl-12-bctc-tong-hop.test.ts, apps/web/src/phan-he/ke-toan/reports/bl-12-bo-tong-hop.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT59 | ĐẠT | apps/api/test/bl-12-bctc-tong-hop.test.ts, apps/web/src/phan-he/ke-toan/reports/bl-12-bo-tong-hop.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT60 | ĐẠT | apps/api/test/bl-12-bctc-tong-hop.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT61 | ĐẠT | apps/api/test/bl-12-bctc-tong-hop.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT62 | ĐẠT | apps/api/test/bl-12-bctc-tong-hop.test.ts, apps/web/src/phan-he/ke-toan/reports/bl-12-bo-tong-hop.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| L1-C11 | **CŨ** (lõi v0.9.15, app ghim v0.9.16) | lõi open-silk v0.9.15 3483497a @ ced5cc199 | 2026-12-25 10:14 PM |
| L1-C13 | **CŨ** (lõi v0.9.15, app ghim v0.9.16) | lõi open-silk v0.9.15 3483497a @ ced5cc199 | 2026-12-25 10:14 PM |
| L1-C01 | **CŨ** (lõi v0.9.15, app ghim v0.9.16) | lõi open-silk v0.9.15 3483497a @ ced5cc199 | 2026-12-25 10:14 PM |
| L1-C02 | **CŨ** (lõi v0.9.15, app ghim v0.9.16) | lõi open-silk v0.9.15 3483497a @ ced5cc199 | 2026-12-25 10:14 PM |
| L1-C03 | **CŨ** (lõi v0.9.15, app ghim v0.9.16) | lõi open-silk v0.9.15 3483497a @ ced5cc199 | 2026-12-25 10:14 PM |
| L1-C04 | **CŨ** (lõi v0.9.15, app ghim v0.9.16) | lõi open-silk v0.9.15 3483497a @ ced5cc199 | 2026-12-25 10:14 PM |
| L1-C05 | **CŨ** (lõi v0.9.15, app ghim v0.9.16) | lõi open-silk v0.9.15 3483497a @ ced5cc199 | 2026-12-25 10:14 PM |
| L1-C06 | **CŨ** (lõi v0.9.15, app ghim v0.9.16) | lõi open-silk v0.9.15 3483497a @ ced5cc199 | 2026-12-25 10:14 PM |
| L1-C07 | **CŨ** (lõi v0.9.15, app ghim v0.9.16) | lõi open-silk v0.9.15 3483497a @ ced5cc199 | 2026-12-25 10:14 PM |
| L1-C08 | **CŨ** (lõi v0.9.15, app ghim v0.9.16) | lõi open-silk v0.9.15 3483497a @ ced5cc199 | 2026-12-25 10:14 PM |
| L1-C09 | **CŨ** (lõi v0.9.15, app ghim v0.9.16) | lõi open-silk v0.9.15 3483497a @ ced5cc199 | 2026-12-25 10:14 PM |
| L1-C15 | **CŨ** (lõi v0.9.15, app ghim v0.9.16) | lõi open-silk v0.9.15 3483497a @ ced5cc199 | 2026-12-25 10:14 PM |
| UAT63 | **ĐỎ** | apps/api/test/l2-01-ghe-het-gio.test.ts, apps/web/src/lib/l2-01-ghe-het-gio.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT68 | ĐẠT | apps/api/test/bl-24-phieu-do-may-chu.test.ts, apps/web/src/layout/bl-24-phieu-do-may-chu.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT70 | ĐẠT | apps/api/test/bl-24-phieu-do-may-chu.test.ts, apps/web/src/layout/bl-24-phieu-do-may-chu.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT71 | ĐẠT | apps/api/test/bl-24-goc-doi.test.ts, apps/api/test/bl-24-phieu-do-may-chu.test.ts, apps/web/src/layout/bl-24-phieu-do-may-chu.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT82 | ĐẠT | apps/api/test/bl-24-phieu-do-may-chu.test.ts, apps/api/test/bl-24-uat82-nguoi-nhan.test.ts, apps/web/src/layout/bl-24-nguoi-nhan.test.tsx, apps/web/src/layout/bl-24-phieu-do-may-chu.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT80 | **ĐỎ** | apps/api/test/bl-28-bo-loc-theo-vai.test.ts, apps/web/src/components/khung/bl-28-bo-loc-theo-vai.test.tsx @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT38 | ĐẠT | apps/api/test/bl-09-mua-giao-thang.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT39 | ĐẠT | apps/api/test/bl-09-mua-giao-thang.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT40 | ĐẠT | apps/api/test/bl-09-mua-giao-thang.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT64 | ĐẠT | apps/api/test/bl-25-ban-lam-viec.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT65 | ĐẠT | apps/api/test/bl-25-ban-lam-viec.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT77 | ĐẠT | apps/api/test/bl-25-ban-lam-viec.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT78 | ĐẠT | apps/api/test/bl-25-ban-lam-viec.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT79 | ĐẠT | apps/api/test/bl-25-ban-lam-viec.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| L3-C02 | ĐẠT | apps/api/test/bl-13-luong-khong-gia.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT41 | ĐẠT | bl-07-ca-ban-phieu-nop.test.ts | 2026-12-24 05:36 AM |
| UAT42 | ĐẠT | bl-07-ca-ban-phieu-nop.test.ts | 2026-12-24 05:36 AM |
| UAT43 | **ĐỎ** | apps/api/test/bl-18-sao-ke-ghep-qr.test.ts (it.fails: lỗ còn) @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT44 | ĐẠT | apps/api/test/bl-18-sao-ke-ghep-qr.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT45 | ĐẠT | apps/api/test/bl-18-sao-ke-ghep-qr.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT52 | ĐẠT | apps/api/test/s048-20-tra-no-noi-bo.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT53 | ĐẠT | apps/api/test/bl-10-muc-dich-chuyen-tien.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT54 | ĐẠT | apps/api/test/bl-10-muc-dich-chuyen-tien.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| UAT55 | ĐẠT | apps/api/test/bl-10-muc-dich-chuyen-tien.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| L3-C01 | ĐẠT | apps/api/test/s048-20-tra-no-noi-bo.test.ts @ 9af5221dd | 2026-12-26 11:09 PM |
| L1-C12 | ĐẠT | bl-03-mot-lan-thu-mot-but-toan.test.ts | 2026-12-24 11:20 AM |
| L1-C23 | ĐẠT | apps/api/test/bl-30-cong-ghi-so.test.ts @ 42d8a2e71 | 2026-12-27 01:09 AM |
| L1-C24 | ĐẠT | apps/api/test/bl-30-cong-ghi-so.test.ts @ 42d8a2e71 | 2026-12-27 01:09 AM |
| L1-C25 | ĐẠT | apps/api/test/bl-30-cong-ghi-so-lon.test.ts, apps/api/test/bl-30-cong-ghi-so.test.ts @ 42d8a2e71 | 2026-12-27 01:09 AM |
| L1-C16 | ĐẠT | apps/api/test/l1-c16-ban-loi-ghim.test.ts @ 4a45320d7 | 2026-12-26 12:26 PM |
| L1-C17 | ĐẠT | apps/api/test/l1-c17-nang-loi-ban-sao.test.ts @ c1b451f5c | 2026-12-27 06:42 PM |
| L1-C18 | ĐẠT | apps/api/test/l1-c18-ngay-kinh-doanh.test.ts @ 42d8a2e71 | 2026-12-27 01:09 AM |
| L1-C26 | ĐẠT | apps/api/test/l1-c26-ba-viec-rieng.test.ts @ 42d8a2e71 | 2026-12-27 01:09 AM |
| L1-C21 | ĐẠT | apps/api/test/bl-08-nguon-that.test.ts @ 42d8a2e71 | 2026-12-27 01:09 AM |
| L1-C19 | ĐẠT | apps/api/test/bl-08-nguon-that.test.ts @ 42d8a2e71 | 2026-12-27 01:09 AM |
| L1-C14 | ĐẠT | apps/api/test/l1-c14-noi-ca-phieu-nop.test.ts @ af76d4f0d | 2026-12-26 06:23 PM |
| L1-C20 | ĐẠT | apps/api/test/l1-c20-qr-cho-qua-han.test.ts @ 42d8a2e71 | 2026-12-27 01:09 AM |
| L1-C10 | ĐẠT | apps/api/test/l1-c10-nang-loi-giu-so.test.ts @ 8b64e8e79 | 2026-12-26 10:30 PM |
| UAT35 | ĐẠT | apps/api/test/bl-05-ho-so-ngoai-le-api.test.ts @ 70d48cf1c | 2026-12-27 10:38 AM |
| UAT36 | ĐẠT | apps/api/test/bl-05-ho-so-ngoai-le-api.test.ts @ 70d48cf1c | 2026-12-27 10:38 AM |
| UAT37 | ĐẠT | apps/api/test/bl-05-ho-so-ngoai-le-api.test.ts @ 70d48cf1c | 2026-12-27 10:38 AM |
| UAT25 | ĐẠT | apps/api/test/bl-15-ho-so-don-vi.test.ts @ 12f4c1ed9 | 2026-12-27 12:23 PM |
| UAT26 | ĐẠT | apps/api/test/bl-15-ho-so-don-vi.test.ts @ 12f4c1ed9 | 2026-12-27 12:23 PM |
| UAT27 | ĐẠT | apps/api/test/bl-15-ho-so-don-vi.test.ts @ 12f4c1ed9 | 2026-12-27 12:23 PM |
| UAT28 | ĐẠT | apps/api/test/bl-16-tham-quyen-xuat.test.ts, apps/web/src/phan-he/kho/chuyen-kho/bl-16-tham-quyen-xuat.test.tsx @ 2885a123c | 2026-12-27 04:23 PM |
| UAT29 | ĐẠT | apps/api/test/bl-16-tham-quyen-xuat.test.ts, apps/web/src/phan-he/kho/chuyen-kho/bl-16-tham-quyen-xuat.test.tsx @ 2885a123c | 2026-12-27 04:23 PM |
| UAT31 | ĐẠT | apps/api/test/bl-16-tham-quyen-xuat.test.ts, apps/web/src/phan-he/kho/chuyen-kho/bl-16-tham-quyen-xuat.test.tsx @ 2885a123c | 2026-12-27 04:23 PM |
| UAT32 | ĐẠT | apps/api/test/bl-16-tham-quyen-xuat.test.ts, apps/web/src/phan-he/kho/chuyen-kho/bl-16-tham-quyen-xuat.test.tsx @ 2885a123c | 2026-12-27 04:23 PM |
| L1-C22 | ĐẠT | apps/api/test/l1-c22-mot-lan-thu-dem-mot-lan.test.ts @ c1b451f5c | 2026-12-27 06:42 PM |

## Lịch sử

| Lúc | Lane 1 | Lane 2 | Lane 3 | Lane 4 |
|---|---:|---:|---:|---:|
| 2026-12-26 11:27 PM | 98 | 82 | 84,7 | 57,3 |
| 2026-12-27 01:16 AM | 98 | 82 | 84,7 | 57,3 |
| 2026-12-27 10:16 AM | 98 | 82 | 84,7 | 67,8 |
| 2026-12-27 10:39 AM | 98 | 82 | 84,7 | 67,8 |
| 2026-12-27 11:29 AM | 98 | 82 | 84,7 | 74,8 |
| 2026-12-27 11:43 AM | 98 | 82 | 84,7 | 74,8 |
| 2026-12-27 12:24 PM | 98 | 82 | 84,7 | 76,6 |
| 2026-12-27 01:16 PM | 98 | 82 | 84,7 | 87,6 |
| 2026-12-27 04:25 PM | 98 | 82 | 84,7 | 94,1 |
| 2026-12-27 06:44 PM | 54,8 | 82 | 84,7 | 94,1 |
