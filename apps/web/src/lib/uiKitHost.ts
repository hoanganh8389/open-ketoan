// [2026-11-02 09:33 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W2 (PHASES 3.8): khung giao diện cung cấp bản thật cho @bizcity/ui-kit — module dùng đúng thành phần, client API của Core
/** Gọi một lần trước khi vẽ (main.tsx). Màn của module SDK lấy thành phần + client API qua @ketoan/ui-kit, không import src/*. */
import { Suspense, createElement, lazy } from 'react';
import { provideUiKit, type ExcelO } from '@ketoan/ui-kit';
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
// [2026-12-22 11:40 AM Võ Hoàng] S047-46 — ba hook của thanh danh sách là của khung (ui-kit không giữ bản chép) (đóng góp)
import { BangDong, TheDanhSach, ThanhDanhSach, useBoLoc, useChonDong, useNutBang } from '@/components/khung';
import { ItemPicker } from '@/components/pickers';
// [2026-12-27 08:10 PM khanhtd] NGHIEM-THU — NT-KHO-019: 1.12.0-draft §3j: mã vạch của khung in cho tem của module (đóng góp)
import { Barcode } from '@/components/print/barcode';
import { Empty, ErrorBox, Field, Loading, Modal, Money, StatusBadge } from '@/components/ui';
// [2026-12-07 10:30 PM Võ Hoàng] O-NGAY — BIZCITY-EXTENSION 1.6.0-draft §3d: ô ngày / giờ / ngày giờ dd/mm/yyyy (đóng góp)
import { GioInput, NgayGioInput, NgayInput } from '@/components/NgayInput';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { luuExcel } from '@/lib/excelChuan';

// [2026-11-22 10:45 PM Võ Hoàng] NT-BH-037 — BIZCITY-EXTENSION 1.5.0-draft §3c: bản thật của khung phiếu DocSheet / DocSheetPanel (đóng góp)
// Nạp lười: khung phiếu (kèm HelpDrawer, CSS) chỉ tải khi module mở form — không làm nặng gói khởi động.
const KhungPhieu = lazy(() => import('@/components/phieu-hang/KhungPhieu').then((m) => ({ default: m.KhungPhieu })));
const KhoiTroLy = lazy(() => import('@/components/phieu-hang/KhungPhieu').then((m) => ({ default: m.KhoiTroLy })));
// [2026-12-08 12:46 PM Võ Hoàng] NGHIEM-THU — NT-BH-104: modal chứng từ kế toán theo mã nguồn cho màn module (nạp lười) (đóng góp)
const ChungTuTheoKhoa = lazy(() => import('@/features/documents/DocumentDetail').then((m) => ({ default: m.ChungTuTheoKhoa })));
// [2026-12-16 10:37 PM khanhtd] PHASE-044 — BIZCITY-EXTENSION §3h: trình nhập Excel 4 bước của app cho màn module (nạp lười, kéo thư viện xlsx khi mở) (đóng góp)
const NhapExcelWizard = lazy(() => import('@/components/NhapExcelWizard').then((m) => ({ default: m.NhapExcelWizard })));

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
    useNutBang, useBoLoc,
    // Cột ô tích của khung là `Column<T>` của DataGrid app — cùng hình với `GridColumn<T>` của ui-kit (như DataGrid ở trên).
    useChonDong: useChonDong as never,
    Modal: (p) => createElement(Modal, { ...p, footer: p.footer ?? null }),
    // [2026-11-22 10:45 PM Võ Hoàng] NT-BH-037 — DocSheet → KhungPhieu: total { label, value } → totalLabel / total; còn lại trùng tên (đóng góp)
    DocSheet: ({ total, ...p }) => createElement(Suspense, { fallback: null },
      createElement(KhungPhieu, { ...p, ...(total ? { totalLabel: total.label, total: total.value } : {}) })),
    DocSheetPanel: (p) => createElement(Suspense, { fallback: null }, createElement(KhoiTroLy, p)),
    NgayInput, GioInput, NgayGioInput,
    ChungTuKeToan: (p) => createElement(Suspense, { fallback: null }, createElement(ChungTuTheoKhoa, p)),
    NhapExcel: ({ loai, onClose }) => createElement(Suspense, { fallback: null },
      createElement(NhapExcelWizard, { loai: { ...loai, nhom: 'Module', listPath: loai.listPath ?? '' }, onClose })),
    // [2026-12-20 10:23 AM Võ Hoàng] PHASE-047 — BIZCITY-EXTENSION 1.11.0-draft §3i: bảng nhập dòng của khung cho màn module, props trùng tên (đóng góp)
    BangDong: BangDong as never,
    Barcode: (p) => createElement(Barcode, p),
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
    // [2026-12-29 08:28 PM Nguyễn Văn Thủy] BANG-KE-QUYEN — Excel cho màn module: ghi qua excelChuan, đọc bằng xlsx (đóng góp)
    luuExcel,
    docExcel: async (file) => {
      const XLSX = await import('xlsx');
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
      return wb.SheetNames.map((name) => ({ name, rows: XLSX.utils.sheet_to_json<ExcelO[]>(wb.Sheets[name]!, { header: 1, defval: '', raw: true }) }));
    },
    useT,
  });
}
