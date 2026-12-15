// @bizcity-layer P ui-kit
// [2026-11-12 10:00 PM Võ Hoàng] POS-UIKIT — BIZCITY-EXTENSION 1.4.0-draft §3b: bảng lưới, thẻ chỉ số, bộ tham số kỳ / chi nhánh, ô chọn cho màn module (đóng góp)
/**
 * Phần mở rộng 1.4.0-draft của @ketoan/ui-kit (BIZCITY-EXTENSION §3b). Như các thành phần cũ: ở đây chỉ có CHỮ KÝ (hợp đồng) và
 * hàm chuyển; bản thật là chính thành phần Core (DataGrid, KpiCards, FilterLayout…) do khung giao diện đăng ký bằng provideUiKit.
 * Props là TẬP CON của thành phần Core — Core thêm props mới không làm vỡ module; muốn dùng thêm props thì thêm vào hợp đồng.
 */
import type { ComponentType, ReactNode } from 'react';

// [2026-12-07 11:32 AM Võ Hoàng] NGHIEM-THU — NT-BH-098 H1: thêm kiểu `datetime` (thời điểm: dd/mm/yyyy HH:mm giờ Việt Nam, Excel ô ngày giờ thật); giá trị cũ không đổi (đóng góp)
/** Kiểu cột — đúng ColType của DataGrid Core. `date`: dd/mm/yyyy; `datetime`: dd/mm/yyyy HH:mm giờ Việt Nam; cả hai sắp / lọc theo giá trị gốc, Excel ô ngày thật. */
export type GridColType = 'text' | 'code' | 'number' | 'money' | 'price' | 'qty' | 'date' | 'datetime' | 'check';

export interface GridColumn<T> {
  key: string;
  header: ReactNode;
  type?: GridColType;
  /** Giá trị dùng để lọc / sắp xếp / xuất Excel (mặc định đọc row[key]). */
  value?: (row: T) => string | number | boolean | null | undefined;
  render?: (row: T) => ReactNode;
  /** Cộng dòng tổng cuối bảng. */
  sum?: boolean;
  width?: number;
  hidden?: boolean;
  noFilter?: boolean;
  noSort?: boolean;
  bold?: boolean | ((row: T) => boolean);
  // [2026-12-01 12:01 AM Johnny Chu - Chu Hoàng Anh] PHAT-HANH-0.2.0 — #803: khai đúng như cột của DataGrid thật (apps/web/src/components/DataGrid.tsx đã đọc `title`):
  //   thiếu ở mặt tiền ui-kit nên module truyền `title` (tra-cuu) hỏng typecheck dù chạy đúng.
  /** Chú thích khi rê chuột lên tiêu đề cột; tên cột không phải chữ thì dùng làm nhãn ở nút ẩn / hiện cột và khi xuất. */
  title?: string;
}

// [2026-12-14 10:05 PM Võ Hoàng] PHASE-047 — S047-28 (Q047-8, chữ chốt BIZCITY-EXTENSION §3b "Dòng nhóm"): loại dòng như RowKind của DataGrid Core (đóng góp)
/** Loại dòng — đúng RowKind của DataGrid Core. `group`: tiêu đề nhóm; `subtotal`: dòng cộng nhóm (in đậm, số do màn tự tính). */
export type GridRowKind = 'data' | 'group' | 'subtotal';

export interface DataGridProps<T> {
  rows: T[];
  columns: GridColumn<T>[];
  rowKey: (row: T, index: number) => string;
  /** Khoá nhớ độ rộng / cột ẩn theo máy (vd `pos.don-ban`). */
  storageKey?: string;
  onRowClick?: (row: T) => void;
  onRowDoubleClick?: (row: T) => void;
  rowClassName?: (row: T) => string;
  // [2026-12-14 10:05 PM Võ Hoàng] PHASE-047 — S047-28: dòng nhóm tuỳ chọn, chuyển thẳng xuống DataGrid Core; không truyền thì như cũ (đóng góp)
  /** Loại dòng; bỏ trống = mọi dòng là `data`. Khi người dùng lọc / sắp xếp / nhóm theo cột, dòng `group` / `subtotal` ẩn; số dòng và dòng tổng chỉ tính dòng `data`. */
  rowKind?: (row: T) => GridRowKind;
  /** Dòng `group` hiện một ô kéo dài cả bảng với nội dung này; bỏ trống = hiện theo từng cột. */
  groupLabel?: (row: T) => ReactNode;
  emptyText?: string;
  maxHeight?: string;
  /** Tên tệp / tiêu đề khi Xuất Excel (định dạng chuẩn của phần mềm). */
  exportName?: string;
  exportTitle?: string;
  /** Nhãn dòng tổng; false = không có dòng tổng. */
  footerLabel?: string | false;
  note?: ReactNode;
  // [2026-12-15 04:05 AM Võ Hoàng] PHASE-047 — S047-34: §3f — bảng gọn trong thẻ danh sách, nối nút Xuất Excel / Thiết lập cột của ThanhDanhSach (đóng góp)
  /** Bảng gọn (không khung thừa) đặt dưới `ThanhDanhSach` trong cùng thẻ. */
  gon?: boolean;
  /** = `useNutBang().xuat`: thanh gọi để Xuất Excel. */
  exportRef?: { current: (() => void) | null };
  /** = `useNutBang().cot`: thanh gọi để mở Thiết lập cột. */
  columnsRef?: { current: (() => void) | null };
}

export interface KpiItem {
  key: string;
  label: string;
  value: number | null | undefined;
  tone?: 'ok' | 'warn' | 'bad' | 'info';
  onClick?: () => void;
}
export interface KpiCardsProps { items: KpiItem[]; at?: string | number | Date | null }

/** Bộ tham số đã lưu (docs/cap-nhat-ux/07-bo-tham-so-bao-cao.md): màn đưa state đang xem và hàm đặt lại. */
export interface SavedParams { value: object; onApply: (v: never) => void; id?: string }
// [2026-12-07 10:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-097 G2: hai tham số tuỳ chọn `ghim`, `side`; không truyền thì khung như cũ (đóng góp)
export interface FilterLayoutProps {
  filters: ReactNode; children: ReactNode; onSearch?: () => void; boThamSo?: SavedParams;
  /** Màn này luôn ghim bảng lọc bên trái (không theo lựa chọn ghim / ngăn kéo chung của máy, không có nút Bỏ ghim). Mặc định: theo máy. */
  ghim?: boolean;
  /** Khối đặt dưới nút Tìm kiếm ở bảng lọc (vd số liệu tổng xếp dọc). Chỉ hiện khi bảng lọc ghim bên trái. */
  side?: ReactNode;
  // [2026-12-07 01:26 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B7: cột trái chỉ chứa nội dung của màn, bộ lọc ở thanh ngang (đóng góp)
  /** Cột trái cố định của màn (ô chọn xổ xuống, số tổng dạng chữ…). Có thì bộ lọc chỉ ở thanh lọc ngang (Tìm kiếm · In · Tất cả bộ lọc — ngăn kéo chứa ô lọc riêng + bộ tham số), bỏ qua `ghim` / `side`. */
  cotTrai?: ReactNode;
  // [2026-12-07 03:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8: cột trái là thẻ riêng như khung Nhóm hàng DM10, nút « thu gọn ở đầu thẻ (đóng góp)
  /** Tên đầu thẻ cột trái (có `cotTrai`); nút « thu gọn / nút dọc mở lại dùng tên này. Mặc định "Chọn xem". */
  tenCotTrai?: string;
  // [2026-12-07 05:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8 (8): ô lọc chính ở đầu cột trái, bỏ thanh lọc ngang (đóng góp)
  /** Ô lọc chính (kỳ, chi nhánh…) đặt đầu cột trái — chỉ dùng cùng `cotTrai`. Có thì không còn thanh lọc ngang: dưới ô lọc là Tìm kiếm · In, "Bộ lọc khác" (ô lọc riêng + bộ lọc đã lưu), Nhóm hàng nếu màn có. */
  locTrai?: ReactNode;
}
// [2026-12-07 05:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8 (11): thanh nút danh mục của Core (đóng góp)
/** Thanh nút chung của màn danh mục (Thêm · Nhân bản · Làm mới · Xuất · In) — cùng cỡ nút với DM08 / DM10. `phai`: bố cục danh mục (có nút In). */
export interface CatalogToolbarProps {
  onAdd?: () => void; onCopy?: () => void; onRefresh?: () => unknown; onExport?: () => void;
  canWrite: boolean; hasSelection: boolean; busy?: boolean;
  /** Nút riêng của màn, đặt sau nút chung. */ extra?: ReactNode;
  /** Phần dồn sang lề phải (kiểu xem, lọc). */ left?: ReactNode;
  phai?: boolean;
}
export interface PeriodFieldProps { from: string; to: string; onChange: (from: string, to: string) => void }
/** `value`: mã chi nhánh cách nhau dấu phẩy (rỗng = tất cả). */
export interface BranchCheckListProps { value: string; onChange: (v: string) => void }
export interface PickerProps { value: string; onChange: (v: string) => void; placeholder?: string; disabled?: boolean }

/** Bản thật khung giao diện cung cấp (thêm vào UiKitImpl). */
export interface UiKitGridImpl {
  // Kiểu tổng quát hoá: bản thật là DataGrid<T> của Core.
  DataGrid: ComponentType<DataGridProps<never>>;
  KpiCards: ComponentType<KpiCardsProps>;
  FilterLayout: ComponentType<FilterLayoutProps>;
  PeriodField: ComponentType<PeriodFieldProps>;
  BranchCheckList: ComponentType<BranchCheckListProps>;
  ItemPicker: ComponentType<PickerProps>;
  BranchPicker: ComponentType<PickerProps>;
  /** Không có (khung cũ) → module vẽ thanh nút đơn giản cùng lớp CSS. */
  CatalogToolbar?: ComponentType<CatalogToolbarProps>;
  // [2026-12-07 05:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8 (12): chi nhánh dạng cây theo sơ đồ tổ chức, trong phạm vi quyền (đóng góp)
  /** Chi nhánh dạng cây (cùng giá trị BranchCheckList), chỉ chi nhánh trong phạm vi người dùng. Không có → BranchCheckList. */
  BranchTreeCheck?: ComponentType<BranchCheckListProps>;
}
