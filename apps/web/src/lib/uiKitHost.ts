// [2026-11-02 09:33 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W2 (PHASES 3.8): khung giao diện cung cấp bản thật cho @bizcity/ui-kit — module dùng đúng thành phần, client API của Core
/** Gọi một lần trước khi vẽ (main.tsx). Màn của module SDK lấy thành phần + client API qua @ketoan/ui-kit, không import src/*. */
import { Suspense, createElement, lazy } from 'react';
import { provideUiKit } from '@ketoan/ui-kit';
// [2026-12-14 09:51 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-18: chuyển useT của lõi cho module
import { useT } from '@bizcity/web-shell/i18n';
import { PageHeader } from '@/components/PageHeader';
// [2026-11-12 10:00 PM Võ Hoàng] POS-UIKIT — BIZCITY-EXTENSION 1.4.0-draft §3b: bản thật của bảng lưới, thẻ chỉ số, bộ tham số, ô chọn (đóng góp)
import { DataGrid } from '@/components/DataGrid';
import { KpiCards } from '@/components/KpiCards';
import { BranchCheckList, CayChiNhanhLoc, FilterLayout, SideKy } from '@/components/ReportPanel';
import { BranchPicker } from '@/components/filters';
import { CatalogToolbar } from '@/components/CatalogToolbar';
// [2026-12-15 04:05 AM Võ Hoàng] PHASE-047 — S047-34: §3f — thanh danh sách chung (khuôn NT-MH-039) cho màn module (đóng góp)
import { TheDanhSach, ThanhDanhSach } from '@/components/khung';
import { ItemPicker } from '@/components/pickers';
import { Empty, ErrorBox, Field, Loading, Modal, Money, StatusBadge } from '@/components/ui';
// [2026-12-07 10:30 PM Võ Hoàng] O-NGAY — BIZCITY-EXTENSION 1.6.0-draft §3d: ô ngày / giờ / ngày giờ dd/mm/yyyy (đóng góp)
import { GioInput, NgayGioInput, NgayInput } from '@/components/NgayInput';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';

// [2026-11-22 10:45 PM Võ Hoàng] NT-BH-037 — BIZCITY-EXTENSION 1.5.0-draft §3c: bản thật của khung phiếu DocSheet / DocSheetPanel (đóng góp)
// Nạp lười: khung phiếu (kèm HelpDrawer, CSS) chỉ tải khi module mở form — không làm nặng gói khởi động.
const KhungPhieu = lazy(() => import('@/components/phieu-hang/KhungPhieu').then((m) => ({ default: m.KhungPhieu })));
const KhoiTroLy = lazy(() => import('@/components/phieu-hang/KhungPhieu').then((m) => ({ default: m.KhoiTroLy })));
// [2026-12-08 12:46 PM Võ Hoàng] NGHIEM-THU — NT-BH-104: modal chứng từ kế toán theo mã nguồn cho màn module (nạp lười) (đóng góp)
const ChungTuTheoKhoa = lazy(() => import('@/features/documents/DocumentDetail').then((m) => ({ default: m.ChungTuTheoKhoa })));

export function installUiKit(): void {
  provideUiKit({
    PageHeader, Loading, ErrorBox, Empty, Field, Money, StatusBadge,
    // Tập con props của thành phần Core (chữ ký ở packages/ui-kit/src/grid.tsx).
    DataGrid: DataGrid as never,
    KpiCards,
    FilterLayout: (p) => createElement(FilterLayout, p),
    PeriodField: (p) => createElement(SideKy, p),
    BranchCheckList: (p) => createElement(BranchCheckList, p),
    ItemPicker: (p) => createElement(ItemPicker, p),
    BranchPicker: (p) => createElement(BranchPicker, p),
    // [2026-12-07 05:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8 (11): thanh nút danh mục cho module (đóng góp)
    CatalogToolbar: (p) => createElement(CatalogToolbar, p),
    BranchTreeCheck: (p) => createElement(CayChiNhanhLoc, p),
    ThanhDanhSach: (p) => createElement(ThanhDanhSach, p),
    TheDanhSach: (p) => createElement(TheDanhSach, p),
    Modal: (p) => createElement(Modal, { ...p, footer: p.footer ?? null }),
    // [2026-11-22 10:45 PM Võ Hoàng] NT-BH-037 — DocSheet → KhungPhieu: total { label, value } → totalLabel / total; còn lại trùng tên (đóng góp)
    DocSheet: ({ total, ...p }) => createElement(Suspense, { fallback: null },
      createElement(KhungPhieu, { ...p, ...(total ? { totalLabel: total.label, total: total.value } : {}) })),
    DocSheetPanel: (p) => createElement(Suspense, { fallback: null }, createElement(KhoiTroLy, p)),
    NgayInput, GioInput, NgayGioInput,
    ChungTuKeToan: (p) => createElement(Suspense, { fallback: null }, createElement(ChungTuTheoKhoa, p)),
    api: {
      get: (path, query) => api.get(path, query),
      getPage: (path, query) => api.getPage(path, query),
      post: (path, body) => api.post(path, body),
      put: (path, body) => api.put(path, body),
      // [2026-11-06 09:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — W4: nối patch của client API cho màn module (Role Editor)
      patch: (path, body) => api.patch(path, body),
      delete: (path) => api.delete(path),
    },
    errorText,
    useCan: () => useAuth().can,
    useT,
  });
}
