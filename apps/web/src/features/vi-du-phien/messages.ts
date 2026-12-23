// [2026-12-23 10:40 PM Võ Hoàng] H2 — chữ của ví dụ bàn giao phiên làm việc (vi + en); dịch bằng makeT của lõi, chưa đăng ký vào i18n/chu.ts vì tệp đó đang ở dòng giữ chỗ khác (đóng góp)
/**
 * Vùng `viduphien` — chữ của khối ví dụ dùng `usePhienLamViec()`. Dịch tại chỗ bằng `makeT` của lõi theo ngôn ngữ đang chọn (`useLocale`),
 * vì `i18n/chu.ts` đang thuộc dòng S047-25 lát 2. Khi đưa ví dụ thành màn thật: chuyển vùng này vào `boChu()` và gọi `useT()` như mọi màn.
 */
import { useMemo } from 'react';
import { makeT, useLocale, type ShellT } from '@bizcity/web-shell/i18n';

export const CHU_VI_DU_PHIEN = {
  vi: {
    tieu_de: 'Ví dụ phiên làm việc (chỉ bản dev)',
    dong: 'Đóng',
    ghe: 'Ghế đang ngồi',
    ghe_khong: 'Chưa có ghế',
    chi_nhanh: 'Chi nhánh đang làm',
    pham_vi: 'Phạm vi đọc',
    'pham_vi.all': 'Cả đơn vị',
    'pham_vi.some': '{n} chi nhánh: {ds}',
    'pham_vi.empty': 'Không có gì để đọc ({ly_do})',
    'pham_vi.unknown': 'Chưa tính được phạm vi ({ly_do})',
    nguon: 'Nguồn ghế',
    'nguon.app': 'App (lib/ghe.ts) — chờ H2-3 đọc ghế của lõi',
    'nguon.loi': 'Phiên lõi',
    'phien.chua-dang-nhap': 'Chưa đăng nhập',
    'phien.dang-tai': 'Đang mở phiên…',
    'phien.loi': 'Không mở được phiên làm việc',
    'phien.khong-ghe': 'Bạn chưa có ghế dùng được',
    'phien.san-sang': 'Sẵn sàng',
    'khoi.ok': 'Đủ số',
    'khoi.dang-tai': 'Đang tải số của ghế này…',
    'khoi.loi': 'Không tải được khối ({ly_do})',
    'khoi.forbidden': 'Ghế này không có quyền xem khối ({ly_do})',
    'khoi.scope-rong': 'Phạm vi của ghế không có nơi nào ({ly_do})',
    'khoi.unknown': 'Chưa biết phạm vi — không hiện số ({ly_do})',
    'khoi.rong': 'Không có việc',
    'khoi.nguon_thieu': 'Nguồn chưa đủ: số có thể thiếu',
    'khoi.mo': 'Mở',
    ban: 'Khối của bàn làm việc (đọc thật)',
    ban_rong: 'Bàn của ghế này chưa có khối',
    mau: 'Dữ liệu mẫu (fixture)',
    mau_tip: 'Dùng khi máy chủ chưa gắn bàn làm việc: mỗi trạng thái một khối',
    vung_viec: 'Gắn vào vùng việc của chứng từ (vungViec)',
    vung_viec_cho: 'Khung chứng từ trên dev chưa có vungViec (chờ S047-49 lát 3) — đây là nội dung sẽ gắn vào đó',
    viec_chung_tu: 'Việc theo ghế của chứng từ',
  },
  en: {
    tieu_de: 'Workspace session example (dev build only)',
    dong: 'Close',
    ghe: 'Current seat',
    ghe_khong: 'No seat',
    chi_nhanh: 'Working branch',
    pham_vi: 'Read scope',
    'pham_vi.all': 'Whole company',
    'pham_vi.some': '{n} branches: {ds}',
    'pham_vi.empty': 'Nothing to read ({ly_do})',
    'pham_vi.unknown': 'Scope cannot be computed ({ly_do})',
    nguon: 'Seat source',
    'nguon.app': 'App (lib/ghe.ts) — waiting for H2-3 to read the core seat',
    'nguon.loi': 'Core session',
    'phien.chua-dang-nhap': 'Not signed in',
    'phien.dang-tai': 'Opening session…',
    'phien.loi': 'Could not open the workspace session',
    'phien.khong-ghe': 'You have no usable seat',
    'phien.san-sang': 'Ready',
    'khoi.ok': 'Complete',
    'khoi.dang-tai': 'Loading figures for this seat…',
    'khoi.loi': 'Could not load the block ({ly_do})',
    'khoi.forbidden': 'This seat may not see the block ({ly_do})',
    'khoi.scope-rong': 'The seat scope has no place ({ly_do})',
    'khoi.unknown': 'Scope unknown — no figures shown ({ly_do})',
    'khoi.rong': 'Nothing to do',
    'khoi.nguon_thieu': 'Source incomplete: figures may be short',
    'khoi.mo': 'Open',
    ban: 'Desk blocks (live read)',
    ban_rong: 'The desk of this seat has no block',
    mau: 'Sample data (fixture)',
    mau_tip: 'Use when the server has no desk mounted: one block per state',
    vung_viec: 'Mounted in the document work area (vungViec)',
    vung_viec_cho: 'The document frame on dev has no vungViec yet (waiting for S047-49 slice 3) — this is what will be mounted there',
    viec_chung_tu: 'Seat work for this document',
  },
} as const;

/** Bộ chữ cho `makeT`: ngôn ngữ ⇒ vùng `viduphien` ⇒ khoá. */
export const BO_CHU_VI_DU_PHIEN = { vi: { viduphien: { ...CHU_VI_DU_PHIEN.vi } }, en: { viduphien: { ...CHU_VI_DU_PHIEN.en } } };

/** Hàm dịch của ví dụ theo ngôn ngữ đang chọn: `t('viduphien:<khoá>', { … })`. */
export function useChuViDu(): ShellT {
  const { locale } = useLocale();
  return useMemo(() => makeT(locale, BO_CHU_VI_DU_PHIEN), [locale]);
}
