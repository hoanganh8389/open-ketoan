// @bizcity-layer C contracts
// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-11-29 02:00 PM Johnny Chu - Chu Hoàng Anh] S004-W2-8 (Q-P4-8 chốt: tự đăng ký khi nạp gói) — đưa nội dung kế toán VN vào sổ của @bizcity/contracts:
//   luật nhắc danh mục (chung + quy-tac/*), ví dụ minh hoạ, mã đầu vào Gate B, văn bản căn cứ + căn cứ theo mã. Thứ tự như bản trước khi tách
//   ({ ...BASE_HINTS, ...QT_DOI_TUONG, ...QT_TO_CHUC_NGAN_HANG, ...QT_NHOM_HANG }) ⇒ FINDINGS_LIBRARY / CATALOG_HINTS / basisOf trùng đúng bản cũ.
import { registerErrorRemedies, registerFindingsData, STOP_THE_LINE_STEP, type Remedy } from '@bizcity/contracts';
import { SCREENS } from './intake-findings.js';
import { BASE_HINTS, CATALOG_HINT_EXAMPLES_VN } from './goi-y-danh-muc.js';
import { QT_DOI_TUONG } from './quy-tac/doi-tuong.js';
import { QT_TO_CHUC_NGAN_HANG } from './quy-tac/to-chuc-ngan-hang.js';
import { QT_NHOM_HANG } from './quy-tac/nhom-hang.js';
import { INTAKE_CATALOG } from './intake-findings.js';
import { LEGAL_BASES, FINDING_BASIS } from './can-cu-vn.js';

registerFindingsData({
  hints: { ...BASE_HINTS, ...QT_DOI_TUONG, ...QT_TO_CHUC_NGAN_HANG, ...QT_NHOM_HANG },
  hintExamples: CATALOG_HINT_EXAMPLES_VN,
  intake: INTAKE_CATALOG,
  bases: LEGAL_BASES,
  basis: FINDING_BASIS,
});

// [2026-11-29 10:55 PM Johnny Chu - Chu Hoàng Anh] S004-W2-8 phần 2b-1 — phương án khắc phục của kế toán, dời NGUYÊN từ @bizcity/contracts (remedy.ts SCREENS, errors.ts ERROR_REMEDY). SCREENS ở intake-findings.ts (dùng ở đó lúc nạp — tránh vòng import).
registerErrorRemedies({
  // [2026-12-26 02:52 PM Nguyễn Văn Thủy] HT12-CHUAN — người xử lý theo vị trí nền (vai-tro-nen.json), không theo vai trò chung đã bỏ (đóng góp)
  roles: { 'vitri_ke_toan_tong_hop': 'kế toán tổng hợp', 'vitri_ke_toan_truong': 'kế toán trưởng' },
  stopTheLineRole: 'vitri_ke_toan_truong',
  remedies: {
  UNBALANCED_ENTRY: {
    steps: [STOP_THE_LINE_STEP, { text: 'Mở chứng từ theo khoá trong ngữ cảnh, xem nhật ký định khoản', screen: SCREENS.ACC14 }, { text: 'Báo nhóm Lõi kèm mã tra cứu: luật định khoản sinh bút toán lệch', role: 'core_team' }],
    owner: 'core_team', verify: { code: 'LEDGER_BALANCED' }, stopTheLine: true, forbid: ['Không sửa tay bút toán cho cân'],
  },
  PERIOD_LOCKED: {
    steps: [{ text: 'Xem kỳ và phạm vi khoá trong ngữ cảnh', screen: SCREENS.ACC2 }, { text: 'Kế toán trưởng mở khoá kỳ (hoặc lập chứng từ ở kỳ đang mở)', screen: SCREENS.ACC2, role: 'vitri_ke_toan_truong' }, { text: 'Gửi lại chứng từ sau khi mở khoá' }],
    owner: 'vitri_ke_toan_truong', verify: { screen: SCREENS.ACC2 },
  },
  POSTING_FAILED: {
    steps: [{ text: 'Mở chứng từ theo khoá trong ngữ cảnh, xem nhật ký định khoản và lý do', screen: SCREENS.ACC14 }, { text: 'Bổ sung cấu hình định khoản còn thiếu (lý do, tài khoản ngầm định)', screen: SCREENS.ACC18, role: 'vitri_ke_toan_truong' }, { text: 'Định khoản lại chứng từ', screen: SCREENS.ACC14, role: 'vitri_ke_toan_tong_hop' }],
    owner: 'vitri_ke_toan_tong_hop', verify: { screen: SCREENS.ACC14 },
  },
  LEDGER_APPEND_ONLY: {
    steps: [{ text: 'Không sửa hay xoá sổ cái: ghi bút toán đảo qua định khoản lại chứng từ', screen: SCREENS.ACC14, role: 'vitri_ke_toan_tong_hop' }, { text: 'Nghi có đường ghi vòng qua ứng dụng: báo nhóm Lõi kèm mã tra cứu', role: 'core_team' }],
    owner: 'vitri_ke_toan_tong_hop', verify: { code: 'LEDGER_TRIGGERS' }, forbid: ['Không tắt trigger bảo vệ sổ'],
  },} as Record<string, Remedy>,
});
