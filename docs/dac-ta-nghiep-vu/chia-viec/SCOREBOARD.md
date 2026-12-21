# Scoreboard bốn lane

<!-- Tệp SINH TỰ ĐỘNG: node docs/dac-ta-nghiep-vu/chia-viec/scoreboard.mjs --write. Không sửa tay: sửa lane-*.md hoặc nạp báo cáo test rồi chạy lại. -->

Điểm = 40% bước (✅ 1 · 🟡 0,5 · ☐ ⛔ 0 · ⏸ không tính) + 60% ca nghiệm thu. Ca chưa chạy tính 0. Cách dùng: [README](README.md).

## Tổng quan

| Lane | Điểm / 100 | Xong / việc | Đang làm | Ca đạt / đỏ / chưa chạy | Làm được ngay | Đánh giá |
|---|---:|---:|---:|---:|---|---|
| [1 · hoanganh8389](lane-1-hoanganh8389.md) | **36,3** | 11 / 19 | 2 | 0 / 0 / 17 | BL-03, L1-12, L1-15, L1-16 | Ghi xong nhưng ca chưa đạt: L1-02, L1-03, L1-04, L1-05, L1-06, L1-07, L1-08, L1-09, L1-11, L1-14 |
| [2 · H-Joyy](lane-2-h-joyy.md) | **38,8** | 4 / 13 | 1 | 5 / 0 / 7 | S047-50, L2-01 | Đang chạy |
| [3 · Thuy2k](lane-3-thuy2k.md) | **22** | 3 / 12 | 1 | 5 / 1 / 23 | BL-13 | Ghi xong nhưng ca chưa đạt: BL-18 |
| [4 · TrongKien125](lane-4-trongkien125.md) | **20,1** | 3 / 11 | 0 | 4 / 1 / 21 | BL-05, BL-14, BL-15, BL-04, BL-16, BL-11 | Có ca đỏ: L4-C01 |

## Việc đang chặn lane khác

Làm trước những việc ở đầu bảng.

| Việc | Của lane | Đang chặn |
|---|---:|---|
| L1-12 | 1 | BL-22 (lane 2), BL-24 (lane 2) |
| L1-13 | 1 | BL-07 (lane 3), BL-18 (lane 3) |
| BL-03 | 1 | BL-18 (lane 3) |
| S047-49 | 2 | BL-27 (lane 3) |
| BL-24 | 2 | BL-29 (lane 4) |
| BL-14 | 4 | BL-25 (lane 3) |

## Lane 1 · hoanganh8389: nền dùng chung

Điểm lane tính theo tỷ trọng đã giao (13% dự án); đóng góp hiện tại 4,7% dự án. Nhóm chưa có tỷ trọng không vào điểm.

| Nhóm | Tỷ trọng | Điểm | Xong / việc | Ca đạt |
|---|---|---:|---:|---:|
| A. Phân quyền nâng cao, SoD, uỷ quyền | 5% | 40 | 6 / 6 | 0 / 5 |
| B. Giao việc theo vai trò và phạm vi | 3% | 40 | 2 / 2 | 0 / 3 |
| C. Vòng đời xử lý ngoại lệ | 2% | 40 | 1 / 1 | 0 / 1 |
| D. Hợp đồng, migration, tương thích | 2% | 16 | 1 / 5 | 0 / 5 |
| E. Trust Framework bổ sung | 1% | 40 | 1 / 1 | 0 / 1 |
| F. Nâng cấp OpenSilk dùng chung | chưa có tỷ trọng | 0 | 0 / 4 | 0 / 2 |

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
| L1-10 | 🟡 | — | L1-C10 chưa chạy |
| L1-11 | ✅ | — | L1-C11 chưa chạy |
| BL-03 | ☐ | — | L1-C12 chưa chạy |
| L1-12 | ☐ | — | L1-C13 chưa chạy |
| L1-13 | 🟡 | — | L1-C14 chưa chạy |
| L1-14 | ✅ | — | L1-C15 chưa chạy |
| BL-30 | ☐ | BL-03 | — |
| L1-15 | ☐ | — | — |
| L1-16 | ☐ | — | L1-C16 chưa chạy |
| L1-17 | ☐ | L1-16 | L1-C17 chưa chạy |

## Lane 2 · H-Joyy: giao diện, không gian làm việc

| Nhóm | Tỷ trọng | Điểm | Xong / việc | Ca đạt |
|---|---|---:|---:|---:|
| A. VFER, UIF/View | chưa giao | 10 | 0 / 5 | 0 / 0 |
| B. Không gian làm việc: khung thẻ, ghế, phiếu dở | chưa giao | 45 | 4 / 8 | 5 / 12 |

| Việc | Trạng thái | Còn chờ | Ca nghiệm thu |
|---|---|---|---|
| S047-45 | 🟡 | — | — |
| S047-46 | ☐ | S047-45 | — |
| S047-48 | ☐ | S047-45 | — |
| S047-49 | ☐ | S047-48 | — |
| S047-50 | ☐ | — | — |
| BL-20 | ✅ | — | UAT81 đạt |
| BL-21 | ✅ | — | UAT72 đạt |
| BL-22 | ☐ | **L1-12** (lane 1) | L2-C02 chưa chạy |
| BL-23 | ✅ | — | UAT66 đạt, UAT67 đạt |
| L2-01 | ☐ | — | UAT63 chưa chạy |
| BL-24 | ☐ | **L1-12** (lane 1) | UAT68 chưa chạy, UAT70 chưa chạy, UAT71 chưa chạy, UAT82 chưa chạy |
| BL-26 | ✅ | — | UAT69 đạt |
| BL-28 | ☐ | BL-22 | UAT80 chưa chạy |

## Lane 3 · Thuy2k: mua hàng, chuyển kho, công nợ nội bộ, bán hàng và dòng tiền, bàn làm việc

| Nhóm | Tỷ trọng | Điểm | Xong / việc | Ca đạt |
|---|---|---:|---:|---:|
| A. Mua hàng và chuyển kho | chưa giao | 37,5 | 1 / 4 | 3 / 8 |
| B. Công nợ, vốn, chi phí nội bộ | chưa giao | 27,1 | 1 / 4 | 2 / 7 |
| C. Bán hàng, dòng tiền, QR | chưa giao | 20 | 1 / 2 | 0 / 5 |
| D. Không gian làm việc: bàn làm việc và khung chứng từ | chưa giao | 0 | 0 / 2 | 0 / 9 |

| Việc | Trạng thái | Còn chờ | Ca nghiệm thu |
|---|---|---|---|
| BL-06 | ✅ | — | UAT46 đạt, UAT48 đạt |
| BL-13 | ☐ | — | L3-C02 chưa chạy |
| BL-19 | 🟡 | — | UAT47 đạt, UAT49 **đỏ** |
| BL-09 | ☐ | BL-13 | UAT38 chưa chạy, UAT39 chưa chạy, UAT40 chưa chạy |
| BL-02 | ✅ | — | UAT50 đạt, UAT51 đạt |
| L3-01 | ☐ | S048-20 | UAT52 chưa chạy |
| S048-20 | ⛔ | — | L3-C01 chưa chạy |
| BL-10 | ☐ | S048-20 | UAT53 chưa chạy, UAT54 chưa chạy, UAT55 chưa chạy |
| BL-07 | ☐ | **L1-13** (lane 1) | UAT41 chưa chạy, UAT42 chưa chạy |
| BL-18 | ✅ | **L1-13** (lane 1), **BL-03** (lane 1) | UAT43 chưa chạy, UAT44 chưa chạy, UAT45 chưa chạy |
| BL-25 | ☐ | **BL-14** (lane 4) | UAT64 chưa chạy, UAT65 chưa chạy, UAT77 chưa chạy, UAT78 chưa chạy, UAT79 chưa chạy |
| BL-27 | ☐ | **S047-49** (lane 2), BL-19 | UAT73 chưa chạy, UAT74 chưa chạy, UAT75 chưa chạy, UAT76 chưa chạy |

## Lane 4 · TrongKien125: kiểm soát, tổ chức, khoá kỳ

| Nhóm | Tỷ trọng | Điểm | Xong / việc | Ca đạt |
|---|---|---:|---:|---:|
| A. Kiểm soát và xử lý ngoại lệ | chưa giao | 0 | 0 / 2 | 0 / 6 |
| B. Tổ chức, phân quyền, công việc | chưa giao | 22 | 1 / 4 | 2 / 10 |
| C. Khoá kỳ và BCTC tổng hợp | chưa giao | 0 | 0 / 2 | 0 / 7 |
| D. Trạng thái dữ liệu và nhật ký | chưa giao | 66,7 | 2 / 3 | 2 / 3 |

| Việc | Trạng thái | Còn chờ | Ca nghiệm thu |
|---|---|---|---|
| BL-05 | ☐ | — | UAT35 chưa chạy, UAT36 chưa chạy, UAT37 chưa chạy |
| BL-14 | ☐ | — | UAT22 chưa chạy, UAT23 chưa chạy, UAT24 chưa chạy |
| BL-17 | ✅ | — | UAT30 đạt, UAT33 đạt |
| BL-15 | ☐ | — | UAT25 chưa chạy, UAT26 chưa chạy, UAT27 chưa chạy |
| BL-04 | ☐ | — | L4-C01 **đỏ** |
| BL-16 | ☐ | — | UAT28 chưa chạy, UAT29 chưa chạy, UAT31 chưa chạy, UAT32 chưa chạy |
| BL-11 | ☐ | — | UAT56 chưa chạy |
| BL-12 | ☐ | BL-11 | UAT57 chưa chạy, UAT58 chưa chạy, UAT59 chưa chạy, UAT60 chưa chạy, UAT61 chưa chạy, UAT62 chưa chạy |
| BL-08 | ✅ | — | UAT21 đạt |
| BL-01 | ✅ | — | UAT34 đạt |
| BL-29 | ☐ | **BL-24** (lane 2) | UAT83 chưa chạy |

## Ca đã có kết quả

| Ca | Kết quả | Bằng chứng | Lúc chạy |
|---|---|---|---|
| L4-C01 | **ĐỎ** | PHASE-028 · BL-H4 | 2026-12-20 12:43 AM |
| UAT50 | ĐẠT | bl-02-cong-no-noi-bo-hai-chieu.test.ts | 2026-12-20 09:05 PM |
| UAT51 | ĐẠT | bl-02-cong-no-noi-bo-hai-chieu.test.ts | 2026-12-20 09:05 PM |
| UAT46 | ĐẠT | bl-06-hang-treo-theo-lo.test.ts | 2026-12-20 10:06 PM |
| UAT48 | ĐẠT | bl-06-hang-treo-theo-lo.test.ts | 2026-12-20 10:06 PM |
| UAT47 | ĐẠT | bl-19-hanh-trinh-chuyen-kho.test.ts | 2026-12-20 11:03 PM |
| UAT49 | **ĐỎ** | bl-19-hanh-trinh-chuyen-kho.test.ts | 2026-12-20 11:03 PM |
| UAT30 | ĐẠT | bl-17-viec-dung-ghe.test.ts | 2026-12-21 09:48 AM |
| UAT33 | ĐẠT | bl-17-viec-dung-ghe.test.ts | 2026-12-21 09:48 AM |
| UAT21 | ĐẠT | bl-08-do-du-du-lieu.test.ts | 2026-12-21 10:14 AM |
| UAT34 | ĐẠT | bl-01-nguon-viec.test.ts | 2026-12-21 11:43 AM |
| UAT81 | ĐẠT | bl-20-tach-phieu-do.test.ts | 2026-12-21 12:10 PM |
| UAT72 | ĐẠT | bl-21-gioi-han-the.test.ts | 2026-12-21 01:51 PM |
| UAT66 | ĐẠT | bl-23-ghe.test.ts, bl-23-ghe-cua-toi.test.ts | 2026-12-21 03:06 PM |
| UAT67 | ĐẠT | bl-23-ghe.test.ts | 2026-12-21 03:06 PM |
| UAT69 | ĐẠT | bl-26-xet-quyen-the.test.ts | 2026-12-21 04:16 PM |

## Lịch sử

| Lúc | Lane 1 | Lane 2 | Lane 3 | Lane 4 |
|---|---:|---:|---:|---:|
| 2026-12-21 11:42 AM | 36,3 | 1,5 | 22 | 16 |
| 2026-12-21 11:45 AM | 36,3 | 3,1 | 22 | 16 |
| 2026-12-21 11:49 AM | 36,3 | 3,1 | 22 | 20,1 |
| 2026-12-21 12:11 PM | 36,3 | 9,6 | 22 | 20,1 |
| 2026-12-21 01:42 PM | 36,3 | 11,2 | 22 | 20,1 |
| 2026-12-21 01:52 PM | 36,3 | 17,7 | 22 | 20,1 |
| 2026-12-21 02:48 PM | 36,3 | 19,2 | 22 | 20,1 |
| 2026-12-21 03:09 PM | 36,3 | 30,8 | 22 | 20,1 |
| 2026-12-21 03:58 PM | 36,3 | 32,3 | 22 | 20,1 |
| 2026-12-21 04:17 PM | 36,3 | 38,8 | 22 | 20,1 |
