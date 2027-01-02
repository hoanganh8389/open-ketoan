// @bizcity-layer P+A data
// [2026-12-06 02:07 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — đợt C bước 1: bản sao NGUYÊN của open-silk v0.8.0-beta.5 packages/platform/src/db/migrate-ketoan-legacy.ts — app kế toán tự giữ hook migration cũ (gộp file gốc, đổi tên, coveredBy); lõi xoá tệp gốc ở 0.8.0-beta.6. Chỉ đổi import sang API công khai của @bizcity/platform.
// [2026-11-24 06:03 PM Johnny Chu - Chu Hoàng Anh] P2b-1 — tách phần RIÊNG của open-ketoan khỏi trình chạy migration chung (R-PLAT-1, R-PLAT-2):
//   gộp file gốc 23/10/2026 (BASELINE/LAST_OLD), file đổi tên (RENAMED, R-DB-3), xuất nhật ký cũ _run_log_export (0161). Nội dung GIỮ NGUYÊN từ
//   open-ketoan 6ad77b6; app khác KHÔNG dùng. open-ketoan gắn bằng `runMigrations(log, { hooks: ketoanLegacyHooks })` khi chuyển sang gói (P6),
//   rồi tệp này về lại open-ketoan.
import { appendRunLog } from '@bizcity/platform/core/run-log';
import type { MigrationClient, MigrationHooks } from '@bizcity/platform/db/migrate';

/**
 * Các file GỐC: cấu trúc nền (23/10/2026) gộp từ 67 migration lịch sử. Cơ sở dữ liệu đang chạy đã áp đủ migration cũ (có LAST_OLD)
 * thì KHÔNG chạy các file gốc, chỉ ghi nhận. Đang dở giữa chừng (có migration cũ nhưng chưa tới LAST_OLD) thì dừng.
 */
const BASELINE = [
  '0001_goc_nen_tang.sql', '0002_goc_danh_muc.sql', '0003_goc_cau_hinh_dinh_khoan.sql', '0004_goc_ky_ke_toan.sql', '0005_goc_chung_tu.sql',
  '0006_goc_so_cai.sql', '0007_goc_kho_ban_hang.sql', '0008_goc_thue.sql', '0009_goc_tai_san.sql',
];
const LAST_OLD = '0067_danh_muc_hang_chuan.sql';

/** File đã ĐỔI TÊN (sửa trùng số, R-DB-3): tên mới → tên cũ. Chỉ thêm, không xoá (bản cài cũ cần khi nâng cấp). */
const RENAMED: Readonly<Record<string, string>> = {
  // [2026-12-24 09:20 AM Nguyễn Văn Thủy] BL-07 — gộp main vào dev: dev có sẵn 0266_gia_tu_dong_theo_cap, nên 0266_ma_ca_phieu_nop của main đổi số 0267 (đóng góp)
  '0267_ma_ca_phieu_nop.sql': '0266_ma_ca_phieu_nop.sql',
  // [2026-12-24 01:45 PM kiennt] DEV-MIGRATION — dev có hai migration số 0267 (0267_ma_ca_phieu_nop đổi số ở trên + 0267_bl_03_lan_thu của main mang vào dev qua #2593) làm uar-lock dừng khi dựng ảnh api; 0267_bl_03_lan_thu đổi số 0268 trên dev (Thủy đồng ý 24/12, kiennt chuyển lời) (đóng góp)
  '0268_bl_03_lan_thu.sql': '0267_bl_03_lan_thu.sql',
  // [2026-12-24 06:30 PM Nguyễn Văn Thủy] DEV-MERGE — gộp main vào dev: dev đã dùng 0268 (bl_03 ở trên), nên 0268_bang_loai_tru_noi_bo → 0269, 0269_store_day_cong_ghi_so → 0270 trên dev (đóng góp)
  '0269_bang_loai_tru_noi_bo.sql': '0268_bang_loai_tru_noi_bo.sql',
  '0270_store_day_cong_ghi_so.sql': '0269_store_day_cong_ghi_so.sql',
  // [2026-12-24 10:40 PM Nguyễn Văn Thủy] DEV-MERGE — gộp main vào dev: 0270 trên dev đã là store_day, nên 0270_lan_hop_nhat của main đổi số 0271 trên dev (đóng góp)
  '0271_lan_hop_nhat.sql': '0270_lan_hop_nhat.sql',
  // [2026-12-25 03:40 AM Nguyễn Văn Thủy] DEV-MERGE — gộp main vào dev: 0271 trên dev đã là lan_hop_nhat, nên 0271_ly_do_ban_buon của main đổi số 0272 trên dev (đóng góp)
  '0272_ly_do_ban_buon.sql': '0271_ly_do_ban_buon.sql',
  '0031_thue_kkkn.sql': '0028_thue_kkkn.sql',
  '0081_nguoi_tao_su_viec_bat_buoc.sql': '0080_nguoi_tao_su_viec_bat_buoc.sql',
  '0082_khoa_ky_o_csdl.sql': '0081_khoa_ky_o_csdl.sql',
  '0151_don_vi_gia_von_theo_co_cau.sql': '0149_don_vi_gia_von_theo_co_cau.sql',
  '0152_lan_tinh_gia_von.sql': '0150_lan_tinh_gia_von.sql',
  '0153_pham_vi_gia_von_tuy_chon.sql': '0151_pham_vi_gia_von_tuy_chon.sql',
  '0154_gia_von_chi_tiet_dau_ky.sql': '0152_gia_von_chi_tiet_dau_ky.sql',
  '0155_cong_thuc_gia_von_tuy_chon.sql': '0153_cong_thuc_gia_von_tuy_chon.sql',
  '0156_chenh_lech_tra_ncc.sql': '0154_chenh_lech_tra_ncc.sql',
  '0157_gia_von_theo_loai_kho.sql': '0155_gia_von_theo_loai_kho.sql',
  '0158_so_chung_tu_chung.sql': '0156_so_chung_tu_chung.sql',
  '0159_gom_bang_vao_loi.sql': '0157_gom_bang_vao_loi.sql',
  '0160_phien_ban_chinh_sach_mua_chung.sql': '0158_phien_ban_chinh_sach_mua_chung.sql',
  '0161_nguong_duyet_tt_vao_cau_hinh.sql': '0159_nguong_duyet_tt_vao_cau_hinh.sql',
  '0162_dau_xoa_va_sao_luu_vao_thung_rac.sql': '0160_dau_xoa_va_sao_luu_vao_thung_rac.sql',
  '0163_bo_bang_van_hanh.sql': '0161_bo_bang_van_hanh.sql',
  '0164_so_chung_tu_duyet_lien_ket.sql': '0162_so_chung_tu_duyet_lien_ket.sql',
  '0165_hop_dong_mua_xuyen_suot.sql': '0163_hop_dong_mua_xuyen_suot.sql',
  // [2026-12-06 11:50 PM Nguyễn Văn Thủy] VD — gộp main vào dev: trùng số 0211 với 0211_supplier_items_rls.sql (R-DB-3), đổi số hai tệp mới hơn (đóng góp)
  '0212_quy_ke_toan_vao_so_chung_tu.sql': '0211_quy_ke_toan_vao_so_chung_tu.sql',
  '0213_tai_san_vao_so_chung_tu.sql': '0212_tai_san_vao_so_chung_tu.sql',
  // [2026-12-15 01:30 PM Nguyễn Văn Thủy] CSMUA — trùng số 0248 với 0248_hang_shop.sql ở dev (R-DB-3): bản local đã áp tên cũ (đóng góp)
  '0249_vong_doi_chinh_sach_mua.sql': '0248_vong_doi_chinh_sach_mua.sql',
  // [2026-12-16 Nguyễn Văn Thủy] CSTM — trùng số 0250 với 0250_khoa_tai_khoan_luong.sql ở main (R-DB-3): bản local đã áp tên cũ (đóng góp)
  '0253_trinh_duyet_chinh_sach_mua.sql': '0250_trinh_duyet_chinh_sach_mua.sql',
  '0254_nguon_but_toan_tu_sinh.sql': '0253_nguon_but_toan_tu_sinh.sql',
};

// [2026-11-28 05:08 PM Johnny Chu - Chu Hoàng Anh] PHASE-001 S001-3 — migration LÕI (open-core packages/platform/db/migrations) mà dãy của open-ketoan đã có sẵn nội dung
//   (PHASE-001 R-4): ghi nhận, không chạy — kể cả CSDL mới (dãy của open-ketoan tự tạo đủ bảng). Migration lõi mới hơn 0004 chạy như thường.
export const CORE_COVERED_BY_KETOAN: Readonly<Record<string, string>> = {
  '0001_platform_nen_tang.sql': '0001_goc_* … 0067 (26 bảng nền)',
  '0002_platform_vai_theo_app.sql': 'ràng buộc vai của open-ketoan (giữ vai kế toán, ketoanAuthzPreset)',
  '0003_platform_external_sub.sql': '0183_nguoi_dung_external_sub.sql',
  '0004_platform_secrets.sql': '0184_tenant_secrets.sql',
  // [2026-11-28 07:52 PM Johnny Chu - Chu Hoàng Anh] S003-14 — quyết định PHASE-001 R-4: KHÔNG chạy trên CSDL open-ketoan lúc này. business_documents của
  // open-ketoan sinh ở 0156 (sau 0005 theo thứ tự tên) và do trigger đồng bộ; open-ketoan thêm bản tương đương (0187_truc_chung_tu.sql — open-ketoan đã tới 0186; PHASE-004 W1-4) khi lên trục chứng từ
  // qua R-FLOW, rồi đổi giá trị dưới đây thành tên tệp đó. Tới lúc ấy mã document-spine của lõi không dùng được trên CSDL open-ketoan.
  // [2026-12-27 09:00 PM Johnny Chu - Chu Hoàng Anh] BL-27 — chủ chốt 27/12 (chép đầu phiếu vào sổ lõi): 0005 "chạy" ⇒ runLast, áp sau dãy app (business_documents do app 0158 tạo; RLS cần
  //   bizcity_tenant_visible của 0041). Chỉ thêm: document_activities (chỉ thêm), cột tiền tệ có mặc định; ràng buộc loại của lõi rộng hơn ràng buộc cũ của app.
  '0005_platform_truc_chung_tu.sql': 'chạy — trục chứng từ của lõi: document_activities (ghi chú, trao đổi trên chứng từ — BL-27) + cột tiền tệ của business_documents; áp sau migration app vì business_documents do 0158 tạo',
  // [2026-11-28 09:52 PM Johnny Chu - Chu Hoàng Anh] S004-W2-4 — không chạy trên CSDL open-ketoan: ràng buộc cũ của kế toán (liệt kê accounting_unit) vẫn hợp lệ với mọi giá trị nó ghi;
  // kế toán đăng ký bậc accounting_unit bằng registerSettingScopes. Bản cài mới của app khác nhận 0006 bình thường.
  '0006_platform_bac_cai_dat_mo.sql': 'không chạy — ràng buộc cũ của open-ketoan vẫn hợp lệ (PHASE-004 Q-P4-4)',
  // [2026-11-28 11:47 PM Johnny Chu - Chu Hoàng Anh] S004-DM-2/3 — entity_links + data_authority: open-ketoan là CHỦ danh mục (R-CHAIN-0), chưa cần ánh xạ ngược
  // hay cổng chủ lúc này; nhận bảng khi chuyển sang lõi (NC-008 W5, sau claim NT-HT-003 / NT-MH-011 / NT-BH-061). Không đụng CSDL kế toán khi chưa qua R-FLOW.
  '0007_platform_danh_muc_co_che.sql': 'chờ open-ketoan lên lõi (NC-008 W5, R-FLOW) — kế toán là chủ danh mục, chưa dùng entity_links / data_authority',
  // [2026-11-29 10:14 AM Johnny Chu - Chu Hoàng Anh] S005-F1-3 — entity_field_values (giá trị trường mở rộng): kế toán là chủ danh mục, cột của chủ không cần bảng này;
  // nhận khi open-ketoan lên lõi qua R-FLOW (LANES §7 T-2).
  '0008_platform_gia_tri_truong_mo_rong.sql': 'chờ open-ketoan lên lõi (R-FLOW) — kế toán khai trường bằng cột của bảng chủ, chưa dùng entity_field_values',
  // [2026-11-29 02:48 PM Johnny Chu - Chu Hoàng Anh] S005-F7-1 — entity_activities: kế toán có nhật ký riêng; nhận khi lên lõi qua R-FLOW (LANES §7 T-2).
  // [2026-11-29 03:06 PM Johnny Chu - Chu Hoàng Anh] S005-F7-2 — entity_tasks: nhận khi kế toán lên lõi qua R-FLOW (LANES §7 T-2).
// [2026-12-24 09:40 PM Johnny Chu - Chu Hoàng Anh] BL-30-HOITU-L1 — chủ dự án đồng ý 24/12: CSDL kế toán nhận việc có hạn + bàn làm việc của lõi (0010, 0030, 0031, 0033, 0034) cho nghĩa vụ pos.close-day; "chạy" ⇒ runLast (RLS cần bizcity_tenant_visible của 0041), theo số tệp
  '0010_platform_viec_co_han.sql': 'chạy — việc có hạn của lõi (entity_tasks, bảng mới; kế toán không có bảng trùng tên); cần cho nghĩa vụ và bàn làm việc (0033)',
  // [2026-12-25 12:30 PM Johnny Chu - Chu Hoàng Anh] BL-05-L1 — chủ đồng ý 25/12 (YC-L1-BL05-2): CSDL kế toán nhận entity_activities để giao việc / ghi chú trên thực thể của module
  //   (hồ sơ ngoại lệ `tra-cuu.ho-so` của lane 4). Bảng MỚI, RLS bằng bizcity_tenant_visible(bigint) của app 0041 ⇒ "chạy" ⇒ áp sau dãy app. Nhật ký thao tác riêng của kế toán giữ nguyên.
  '0009_platform_hoat_dong_thuc_the.sql': 'chạy — nhật ký hoạt động thực thể của lõi (entity_activities, chỉ thêm bảng); áp sau migration app vì RLS cần bizcity_tenant_visible của 0041; cần cho giao việc trên thực thể hồ sơ ngoại lệ (BL-05)',
  // [2026-11-29 06:36 PM Johnny Chu - Chu Hoàng Anh] S005-F7-3 — notification_deliveries / notification_prefs: kế toán gửi thông báo bằng sendNotification; nhận quy tắc + kênh ngoài khi lên lõi qua R-FLOW (LANES §7 T-2).
  // [2026-11-30 07:30 PM Johnny Chu - Chu Hoàng Anh] S007-T-10 phần 2 — sync_cursors / sync_inbox / sync_quarantine: kế toán là CHỦ các trục danh mục, không nhận feed của ai ⇒ chưa dùng
  '0014_platform_so_nhan_dong_bo.sql': 'chờ open-ketoan lên lõi (R-FLOW) — kế toán là chủ trục danh mục, không là bản chiếu nên chưa dùng sổ nhận đồng bộ',
  '0011_platform_quy_tac_thong_bao.sql': 'chờ open-ketoan lên lõi (R-FLOW) — kế toán chưa dùng quy tắc thông báo / kênh ngoài của lõi',
  // [2026-11-30 07:32 PM Johnny Chu - Chu Hoàng Anh] S002-4b — cột giao tới bản cài khác trên event_deliveries: chỉ thêm, nhưng không đụng CSDL kế toán khi chưa qua R-FLOW;
  // kế toán chưa giao tới bản cài khác bằng đường chung của lõi (cầu riêng open-ketoan-bridge). Nhận khi lên lõi.
  // [2026-12-01 07:29 PM Johnny Chu - Chu Hoàng Anh] K-12 (0.7.6) — CHẠY: mã giao của lõi (core/peer-delivery.ts) đọc locked_until / lease_token… của 0012 cho MỌI kênh, kể cả webhook
  //   module tgs-wp của open-ketoan ⇒ hoãn 0012 làm việc nền lỗi mỗi giây ("column d.locked_until does not exist") ngay sau khi đổi nguồn. Chỉ thêm cột (IF NOT EXISTS).
  '0012_platform_giao_ban_cai_khac.sql': 'chạy — mã giao của lõi (peer-delivery) cần cột này cho mọi kênh, kể cả webhook của module open-ketoan; chỉ thêm cột',
  // [2026-11-30 08:58 PM Johnny Chu - Chu Hoàng Anh] S002-4c — sổ nhận event_inbox: kế toán còn nhận qua cửa nạp riêng (intake_inbox); nhận bảng khi lên lõi qua R-FLOW
  '0013_platform_so_nhan.sql': 'chờ open-ketoan lên lõi (R-FLOW) — kế toán nhận qua cửa nạp riêng, chưa dùng sổ nhận chung (ADR-0003)',
  // [2026-11-30 09:42 PM Johnny Chu - Chu Hoàng Anh] S002-4e — cột xử lý sổ nhận + biên nhận nghiệp vụ: đi cùng 0012 / 0013, chờ R-FLOW
  '0015_platform_xu_ly_so_nhan.sql': 'chờ open-ketoan lên lõi (R-FLOW) — đi cùng 0012 / 0013 (ADR-0003)',
  // [2026-12-01 06:30 PM Johnny Chu - Chu Hoàng Anh] S007-I-6 lát 2.2 — cột lời đề nghị chuyển chủ trên data_authority: đi cùng 0007, chờ R-FLOW
  // [2026-12-01 10:55 PM Johnny Chu - Chu Hoàng Anh] S003-2 — tuỳ chọn cá nhân: kế toán chưa dùng; nhận khi lên lõi qua R-FLOW
  // [2026-12-21 06:52 PM Johnny Chu - Chu Hoàng Anh] L1-12 — app gắn core.me.meta.* ⇒ cần user_meta_values. Bảng MỚI (CSDL kế toán chưa có), RLS bằng bizcity_tenant_visible(bigint) của app 0041 ⇒ "chạy" (áp sau dãy app, như 0025).
  '0017_platform_tuy_chon_ca_nhan.sql': 'chạy — tuỳ chọn cá nhân của lõi (user_meta_values, chỉ thêm bảng); áp sau migration app vì RLS cần bizcity_tenant_visible của 0041 (L1-12)',
  // [2026-12-03 12:14 AM Johnny Chu - Chu Hoàng Anh] SYNC-PULL — nhật ký thay đổi phía chủ: kế toán chưa phục vụ feed qua lõi; nhận khi lên lõi qua R-FLOW
  // [2026-12-03 10:35 PM Johnny Chu - Chu Hoàng Anh] SYNC-PULL-3 — chỉ mục nhật ký thay đổi: đi cùng 0018, chờ R-FLOW
  '0019_platform_chi_muc_nhat_ky.sql': 'chờ open-ketoan lên lõi (R-FLOW) — đi cùng 0018',
  '0018_platform_nhat_ky_thay_doi.sql': 'chờ open-ketoan lên lõi (R-FLOW) — kế toán chưa phục vụ feed bizcity_sync@1 qua lõi (ADR-0003 §2.6)',
  '0016_platform_loi_moi_chuyen_chu.sql': 'chờ open-ketoan lên lõi (R-FLOW) — đi cùng 0007 (kế toán chưa dùng data_authority)',
  // [2026-12-03 10:55 PM Johnny Chu - Chu Hoàng Anh] S005-F8-3 nhập nền — import_jobs: kế toán chưa dùng nhập từ tệp của lõi (defineEntity); nhận khi lên lõi qua R-FLOW
  '0020_platform_viec_nhap.sql': 'chờ open-ketoan lên lõi (R-FLOW) — kế toán chưa dùng nhập từ tệp / nhập nền của lõi (S005-F8-3)',
  // [2026-12-05 12:16 PM Johnny Chu - Chu Hoàng Anh] USERS-CORE — cột người dùng + phiên (0021), mã một lần + bộ hãm (0022): kế toán còn đăng nhập riêng; nhận khi mount AUTH_ACTIONS qua R-FLOW (PHASE-003 · 50 B14)
  // [2026-12-09 10:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-1 (Q046-12 = a, DOT-2 §5d): 0021 + 0022 CHẠY — chỉ thêm (cột users IF NOT EXISTS, bảng user_sessions / user_tokens / auth_throttle mới); áp sau migration app (runLast) nên CSDL mới đã có users / tenants.
  //   Chuẩn bị cho bước 5d-2 gắn AUTH_ACTIONS của lõi; mã đăng nhập của app chưa đổi ở bước này.
  '0021_platform_nguoi_dung_phien.sql': 'chạy — cột người dùng + bảng phiên của lõi (chỉ thêm); chuẩn bị gắn AUTH_ACTIONS (S046-5d)',
  '0022_platform_ma_mot_lan_bo_ham.sql': 'chạy — mã một lần + bộ hãm đăng nhập của lõi (bảng mới); đi cùng 0021 (S046-5d)',
  // [2026-12-05 07:38 PM Johnny Chu - Chu Hoàng Anh] TE-1 đợt 12 (T02 · LEAN-3) — chỉ mục cho khoá ngoại của lõi; chỉ thêm chỉ mục, nhận khi lên lõi qua R-FLOW
  // [2026-12-09 10:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-1 (Q046-12 = a, DOT-2 §5d): 0023 vẫn hoãn — cần event_inbox (lõi 0013, đợt 4) và user_meta_values (lõi 0017) mà CSDL kế toán chưa có.
  // [2026-12-21 06:52 PM Johnny Chu - Chu Hoàng Anh] L1-12 — 0017 nay đã chạy; 0023 còn chờ lõi 0013 (event_inbox).
  '0023_platform_chi_muc_khoa_ngoai.sql': 'chờ lõi 0013 (event_inbox, đợt 4) — 0017 (user_meta_values) đã chạy từ L1-12 — chỉ mục khoá ngoại của các bảng lõi (DB Lean v0 · LEAN-3)',
  // [2026-12-08 11:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-14 / Q046-7: bốn bảng help_cards, help_places, print_profiles, print_template_settings
  //   lõi nhận chủ (open-silk #516, 0.8.0-beta.12) — CSDL kế toán ĐÃ CÓ từ 0028 / 0103 / 0113 (RLS bằng bizcity_tenant_visible(bigint) của 0041).
  //   Chạy 0024 trên CSDL kế toán: cài mới thì lỗi (hàm của 0041 chưa có lúc lõi chạy trước), cài cũ thì trùng bảng ⇒ ghi sổ "đã có", không chạy.
  '0024_platform_huong_dan_mau_in.sql': '0028_cau_hinh_mau_in.sql + 0103_ho_so_in.sql + 0113_the_huong_dan.sql (bốn bảng hướng dẫn / mẫu in, lõi nhận chủ — Q046-7)',
  // [2026-12-10 09:20 AM Johnny Chu - Chu Hoàng Anh] NANG-LOI-BETA15 — open-silk 0.8.0-beta.15 (ADR-0017 bước K1): lõi 0025 tạo item_serials + item_serial_lines (bảng MỚI, CSDL kế toán chưa có),
  //   RLS bằng bizcity_tenant_visible(bigint) — trên CSDL kế toán hàm này do migration app 0041 tạo ⇒ chạy theo số thì hỏng (đo: "function bizcity_tenant_visible(bigint) does not exist"); "chạy" ⇒ runLast, áp sau migration app.
  '0025_platform_item_serials.sql': 'chạy — Item Serial của lõi (item_serials, item_serial_lines; chỉ thêm bảng); áp sau migration app vì RLS cần bizcity_tenant_visible của 0041 (ADR-0017 K1)',
  // [2026-12-11 07:11 PM Johnny Chu - Chu Hoàng Anh] NANG-LOI-BETA20 — open-silk 0.8.0-beta.20 (SSO-CORE-1 #639): lõi 0026 thêm cột user_sessions.granted_perms. Trên CSDL kế toán
  //   user_sessions do lõi 0021 tạo ở nhóm áp sau ("chạy") ⇒ 0026 theo số thì hỏng (cổng L-203 đo: relation "user_sessions" does not exist); "chạy" ⇒ runLast, theo số tệp nên sau 0021.
  '0026_platform_phien_quyen_cap_ngoai.sql': 'chạy — quyền SSO lưu theo phiên (user_sessions.granted_perms, chỉ thêm cột); áp sau 0021 vì user_sessions do 0021 tạo ở nhóm áp sau (SSO-CORE-1)',
  // [2026-12-21 07:40 PM Johnny Chu - Chu Hoàng Anh] L1-10 — lõi 0.9.8 thêm 0027 (hàm bizcity_refresh_stats, ADR-0020) mà chưa khai quyết định: chạy theo số được, khai "chạy" cho rõ; không bảng, không đổi dữ liệu.
  '0027_platform_lam_moi_thong_ke.sql': 'chạy — hàm ANALYZE của lõi sau lần nhập lớn (ADR-0020); chỉ thêm hàm, không phụ thuộc bảng nào',
  // [2026-12-21 07:23 PM Johnny Chu - Chu Hoàng Anh] L1-02 / PHÁT-HÀNH-0.9.9 — lõi 0028 thêm hai cột giờ phút vào user_role_assignments (L1-02, ADR-0021 D1). Bảng này do migration app 0073 tạo,
  //   nên chạy theo số thì hỏng (cổng L-203 đo: relation "user_role_assignments" does not exist) ⇒ "chạy" ⇒ runLast, áp sau dãy app.
  '0028_platform_lan_gan_theo_gio.sql': 'chạy — hạn lần gán vai theo giờ phút (user_role_assignments.valid_from_at / valid_until, chỉ thêm cột); áp sau migration app vì bảng do 0073 tạo (L1-02)',
  // [2026-12-21 07:44 PM Johnny Chu - Chu Hoàng Anh] L1-02 / PHÁT-HÀNH-0.9.9 — lõi 0029 thêm cột hạn mức amount_max vào user_role_assignments (cùng bảng do app tạo) ⇒ "chạy" ⇒ runLast, theo số tệp nên sau 0028.
  '0029_platform_han_muc_lan_gan.sql': 'chạy — hạn mức theo lần gán vai (user_role_assignments.amount_max, chỉ thêm cột); áp sau migration app vì bảng do 0073 tạo, sau lõi 0028 (L1-02)',
  // [2026-12-21 08:09 PM Johnny Chu - Chu Hoàng Anh] L1-02 / PHÁT-HÀNH-0.9.9 — lõi 0030 + 0031 chỉ thêm cột vào entity_tasks (bảng của lõi 0010); 0010 đang "chờ" nên bảng chưa có trên CSDL kế toán ⇒ hai tệp này chờ cùng 0010.
  '0030_platform_viec_cho_ngoi.sql': 'chạy — việc giao cho ghế (thêm cột vào entity_tasks của 0010); đi cùng 0010',
  '0031_platform_viec_leo_thang.sql': 'chạy — chuyển cấp việc quá hạn (thêm cột vào entity_tasks của 0010); đi cùng 0010',
  // [2026-12-21 07:51 PM Johnny Chu - Chu Hoàng Anh] L1-17 — phiếu làm dở của lõi 0.9.9 (ADR-0023)
  '0032_platform_phieu_lam_do.sql': 'chạy — phiếu làm dở trên máy chủ (document_drafts, chỉ thêm bảng); áp sau migration app vì RLS cần bizcity_tenant_visible của 0041',
  // [2026-12-21 09:32 PM Johnny Chu - Chu Hoàng Anh] L1-17 — lõi 0.9.9 có thêm Workspace Framework (ADR-0024): 0033 thêm cột vào entity_tasks của 0010
  '0033_platform_ban_lam_viec.sql': 'chạy — bàn làm việc, nghĩa vụ, lần kiểm, quyết định của lõi (bảng mới + cột entity_tasks); nghĩa vụ đóng ngày pos.close-day (BL-30-HOI-TU-LANE-2)',
  // [2026-12-22 11:05 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.11 — lõi 0034 thêm cột chuyển tiếp vào entity_tasks của 0010; lõi 0.9.11 tự hoãn nó theo 0010 (`after`, MIG-AFTER), khai rõ ở đây cho đủ một quyết định mỗi tệp
  '0034_platform_chuyen_tiep.sql': 'chạy — chuyển tiếp phần còn lại của nghĩa vụ (thêm cột vào entity_tasks); đi cùng 0033',
  // [2026-12-25 12:30 PM Johnny Chu - Chu Hoàng Anh] BL-05-L1 — khai TRƯỚC cho lõi 0.9.15 (open-silk #978, L-250): 0035 nới ràng buộc khoá thực thể cho module có gạch ngang
  //   (`tra-cuu.*`). PHẢI chạy SAU 0009: 0009 ở nhóm áp sau ⇒ 0035 cũng "chạy" (nhóm áp sau theo số tệp); để theo số thì 0035 gặp bảng chưa có, bỏ qua, rồi 0009 tạo lại ràng buộc cũ.
  '0035_platform_khoa_thuc_the_gach_ngang.sql': 'chạy — nới ràng buộc khoá thực thể cho module có gạch ngang (tra-cuu.*, L-250); áp sau 0009 trong nhóm áp sau',
  // [2026-12-27 01:58 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.16 — lõi 0.9.16 thêm 0036 (SSO-HAN: user_sessions.family_expires_at, chỉ thêm cột). user_sessions do 0021 tạo ở
  //   nhóm áp sau ⇒ 0036 phải 'chạy' như 0026; để theo số thì 0036 gặp bảng chưa có (cổng migration app trên ứng viên 0.9.16: relation "user_sessions" does not exist).
  '0036_platform_han_ho_phien.sql': 'chạy — hạn họ phiên do app đặt (user_sessions.family_expires_at, chỉ thêm cột); áp sau 0021 vì user_sessions do 0021 tạo ở nhóm áp sau (SSO-HAN)',
  // [2026-12-28 10:26 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — 0038 / 0039 định nghĩa lại bizcity_tenant_visible (phạm vi hệ thống tường minh; thiếu đơn vị ⇒ không thấy dòng nào).
  //   Migration app 0041 cũng CREATE OR REPLACE hàm này theo bản mở: để theo số thì trên CSDL mới 0041 áp sau và đè mất, sổ vẫn ghi 0039 đã áp (đo thật: bizcity_tenant_visible(1) = true khi thiếu đơn vị). "chạy" ⇒ runLast.
  '0037_platform_han_khoa_api.sql': 'chạy — hạn dùng khoá API (api_keys.expires_at, chỉ thêm cột)',
  '0038_platform_pham_vi_he_thong.sql': 'chạy — phạm vi hệ thống tường minh cho RLS (hàm bizcity_tenant_visible); áp sau migration app vì 0041 định nghĩa lại cùng hàm',
  '0039_platform_dong_khi_thieu_don_vi.sql': 'chạy — RLS đóng khi thiếu đơn vị (hàm bizcity_tenant_visible); áp sau migration app và sau 0038 vì 0041 định nghĩa lại cùng hàm',
  // [2027-01-01 01:30 AM Johnny Chu - Chu Hoàng Anh] CORE-0.9.19 — lõi 0.9.19 thêm 0040, 0042, 0043; cả ba sửa thứ do migration app tạo ⇒ "chạy" ⇒ runLast (cổng L-203 trên ứng viên 0.9.19 đo:
  //   0040 theo số hỏng "relation module_registry does not exist" — module_registry do app 0052 tạo). 0042 định nghĩa lại bizcity_tenant_visible như 0038 / 0039 (app 0041 đè nếu theo số);
  //   0043 đổi kiểu cột của user_role_assignments / entity_tasks (bảng do app tạo).
  '0040_platform_quyen_moi_cho_duyet.sql': 'chạy — quyền module mới chờ duyệt (module_registry.permissions_seen, chỉ thêm cột); áp sau migration app vì module_registry do app 0052 tạo',
  '0042_platform_vai_pham_vi_he_thong.sql': 'chạy — vai hệ thống của CSDL, chỉ thành viên mở được phạm vi hệ thống (hàm bizcity_tenant_visible); áp sau migration app và sau 0039 vì 0041 định nghĩa lại cùng hàm',
  '0043_platform_pham_vi_chu.sql': 'chạy — mã phạm vi của vai / ghế thành chữ (user_role_assignments.scope_id, entity_tasks.seat_scope_id: bigint → text); áp sau migration app vì hai bảng do app tạo',
};

/** [2026-12-10 03:58 PM Johnny Chu - Chu Hoàng Anh] ADR-0017 — K2: migration app cần bảng của tệp lõi "chạy" (áp sau dãy app) ⇒ áp sau cùng, sau tệp lõi đó. */
// [2026-12-27 12:05 AM Johnny Chu - Chu Hoàng Anh] FIX-0277 — 0277 (HT12-CHUAN) gán lại vai chép cột valid_from_at / valid_until / amount_max do lõi 0028 / 0029 thêm ở nhóm áp sau
//   ⇒ CSDL mới theo số thì dừng ở 0277 ("column valid_from_at does not exist"). Áp sau cùng: trong nhóm áp sau theo số tệp nên lõi 0028 / 0029 trước 0277.
//   CSDL đã áp 0277 không đổi gì (nội dung tệp, dấu vân giữ nguyên).
export const APP_AFTER_CORE: ReadonlySet<string> = new Set(['0229_don_vi_tai_san_vao_loi.sql', '0277_ma_vai_tro_nen_gach_duoi.sql']);

/** [2026-11-29 04:01 PM Johnny Chu - Chu Hoàng Anh] S004-W1-8 (G-1) — mục bắt đầu bằng "chờ" = hoãn (không ghi sổ); còn lại = đã có bản tương đương (ghi sổ, không chạy). */
const isWaiting = (file: string) => CORE_COVERED_BY_KETOAN[file]?.startsWith('chờ') ?? false;
/** [2026-12-01 07:29 PM Johnny Chu - Chu Hoàng Anh] K-12 — mục bắt đầu bằng "chạy" = CHẠY như mọi CSDL (kế toán không có bản tương đương, mã lõi cần nó): không ghi-sổ-bỏ-qua, không hoãn. */
const isRun = (file: string) => CORE_COVERED_BY_KETOAN[file]?.startsWith('chạy') ?? false;

const record = (c: MigrationClient, name: string) => c.query('INSERT INTO schema_migrations (name) VALUES ($1) ON CONFLICT DO NOTHING', [name]);

export const ketoanLegacyHooks: MigrationHooks = {
  async beforeApply(c, done, log) {
    if (done.size > 0 && !BASELINE.every((f) => done.has(f))) {
      if (!done.has(LAST_OLD)) throw new Error(`Cơ sở dữ liệu đang ở bản cũ chưa đủ migration (thiếu ${LAST_OLD}): cập nhật bằng bản phần mềm trước ngày 23/10/2026 rồi mới lên bản này.`);
      for (const f of BASELINE) { await record(c, f); done.add(f); }
      log(`→ Cơ sở dữ liệu đã đủ cấu trúc (tới ${LAST_OLD}): ghi nhận ${BASELINE.length} file gốc, không chạy lại`);
    }
    for (const [now, was] of Object.entries(RENAMED)) {
      if (done.has(was) && !done.has(now)) { await record(c, now); done.add(now); log(`→ File đã đổi tên, đã áp từ trước: ${was} → ${now} (ghi nhận, không chạy lại)`); }
    }
  },
  async afterApply(c, log) {
    // [2026-11-18 Nguyễn Văn Thủy] 0161: dòng nhật ký cũ (tự chẩn đoán, Kiểm chuẩn, số đếm thư viện) ra JSONL rồi bỏ bảng tạm (đóng góp)
    const exp = await c.query<{ t: string | null }>(`SELECT to_regclass('_run_log_export')::text AS t`);
    if (!exp.rows[0]?.t) return;
    const rows = (await c.query<{ stream: string; tenant_id: string; at: Date; data: unknown }>('SELECT stream, tenant_id::text, at, data FROM _run_log_export ORDER BY at')).rows;
    for (const r of rows) await appendRunLog(r.stream, r.tenant_id, r.data, new Date(r.at));
    await c.query('DROP TABLE _run_log_export');
    if (rows.length) log(`→ Ghi ${rows.length} dòng nhật ký cũ ra JSONL (DATA_DIR/nhat-ky)`);
  },
  // [2026-11-29 04:01 PM Johnny Chu - Chu Hoàng Anh] S004-W1-8 (G-1) — mục "chờ …" là HOÃN (không ghi sổ): trước đây coveredBy ghi sổ cả mục chờ ⇒ khi open-ketoan lên lõi và bỏ mục, tệp lõi vẫn không bao giờ chạy.
  coveredBy: (file) => (isWaiting(file) || isRun(file) ? null : CORE_COVERED_BY_KETOAN[file] ?? null),
  deferred: (file) => (isWaiting(file) ? CORE_COVERED_BY_KETOAN[file]! : null),
  // [2026-12-01 07:56 PM Johnny Chu - Chu Hoàng Anh] K-12b (0.7.7) — tệp lõi "chạy" sửa bảng do migration của open-ketoan tạo (0012 → event_deliveries): CSDL mới chạy theo số thì bảng chưa có ⇒ áp sau cùng
  // [2026-12-10 03:58 PM Johnny Chu - Chu Hoàng Anh] ADR-0017 — K2: migration app đọc / ràng buộc bảng do lõi "chạy" tạo (0229 → item_serials của 0025) cũng áp sau
  //   dãy chính; trong nhóm áp sau vẫn theo số tệp nên 0025 (lõi) trước 0229 (app)
  runLast: (file, source) => (source === 'platform' && isRun(file)) || (source === 'app' && APP_AFTER_CORE.has(file)),
  isApplied(file, done) {
    if (done.has(LAST_OLD) && BASELINE.includes(file)) return true;
    return RENAMED[file] !== undefined && done.has(RENAMED[file]!);
  },
};
