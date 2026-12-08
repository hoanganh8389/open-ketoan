// @bizcity-layer P ui-kit
// [2026-11-02 09:33 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W2 (PHASES 3.8): @bizcity/ui-kit — mặt tiền giao diện cho module; bản thật do apps/web cung cấp (provideUiKit)
/**
 * @bizcity/ui-kit (BIZCITY-EXTENSION §3, STD-EXT): phần web của module chỉ import gói này, không import `apps/web/src/*`.
 *
 *   Thành phần   PageHeader · Loading · ErrorBox · Empty · Field · Modal · Money · StatusBadge · LibraryPicker (ô chọn theo thư viện) · Steps (thanh bước)
 *   Dữ liệu      useApi() — client API có phiên đăng nhập, lệnh ghi tự gắn Idempotency-Key; errorText(err)
 *                useQuery / useMutation / useQueryClient — cùng bộ đệm với khung giao diện
 *   Quyền        useCan()(permission) — ẩn nút theo quyền (máy chủ vẫn kiểm lại)
 *   Bảng / lọc   DataGrid · KpiCards · FilterLayout · PeriodField · BranchCheckList · ItemPicker · BranchPicker (1.4.0-draft, §3b)
 *   Khung phiếu  DocSheet · DocSheetPanel — form chứng từ cùng mẫu phiếu mua, cột Trợ lý (1.5.0-draft, §3c; chữ ký ở src/doc-sheet.tsx)
 *   Chứng từ     ChungTuKeToan — mở chứng từ kế toán theo mã nguồn (docKey): modal BH01 Chứng từ · Bút toán · Nhật ký định khoản (NT-BH-104)
 *   Ô ngày giờ   NgayInput · GioInput · NgayGioInput — dd/mm/yyyy, 24 giờ, lịch tiếng Việt; thay ô gốc type="date|time|datetime-local"
 *                (1.6.0-draft, §3d; chữ ký ở src/o-ngay.tsx)
 *   Lớp CSS      `btn` `btn-primary` `btn-xs` · `card` `card-body` · `grid` (bảng) · `input` · `badge` `badge-ok|warn|bad|info|gray` · `muted`
 *
 * Mặt tiền mỏng: mỗi thành phần chuyển sang bản thật khung giao diện đăng ký bằng provideUiKit lúc khởi động — giao diện của
 * module giống hệt màn của Core, không nhân đôi bộ thiết kế. Đổi giao diện Core không làm vỡ module (chữ ký ở đây là hợp đồng).
 */
import { createElement, type ComponentType, type ReactElement, type ReactNode } from 'react';
// [2026-11-12 10:00 PM Võ Hoàng] POS-UIKIT — 1.4.0-draft §3b: kiểu bảng lưới / bộ tham số / ô chọn (đóng góp)
import type {
  BranchCheckListProps, CatalogToolbarProps, DataGridProps, FilterLayoutProps, KpiCardsProps, PeriodFieldProps, PickerProps, UiKitGridImpl,
} from './grid';
// [2026-11-22 10:40 PM Võ Hoàng] NT-BH-037 — 1.5.0-draft §3c: kiểu khung phiếu DocSheet / DocSheetPanel (đóng góp)
import type { DocSheetPanelProps, DocSheetProps, UiKitDocSheetImpl } from './doc-sheet';
// [2026-12-07 10:30 PM Võ Hoàng] O-NGAY — 1.6.0-draft §3d: kiểu ô ngày / giờ / ngày giờ (đóng góp)
import type { OThoiGianProps, UiKitONgayImpl } from './o-ngay';

export type ApiQuery = Record<string, string | number | boolean | null | undefined>;

export interface UiKitApi {
  get<T>(path: string, query?: ApiQuery): Promise<T>;
  post<T>(path: string, body?: unknown): Promise<T>;
  put<T>(path: string, body: unknown): Promise<T>;
  // [2026-11-06 09:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — W4: thêm patch (core.role.update là PATCH); thêm, không đổi phần cũ
  patch<T>(path: string, body: unknown): Promise<T>;
  delete<T>(path: string): Promise<T>;
  // [2026-11-12 10:40 PM Võ Hoàng] POS-UIKIT — 1.4.0-draft §3b: đọc kèm meta (phân trang, tổng của cả kết quả lọc — ctx.meta của action) (đóng góp)
  getPage<T>(path: string, query?: ApiQuery): Promise<{ data: T; meta?: Record<string, unknown> }>;
}

// [2026-12-07 08:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8 (17): helpKey — nút "Hướng dẫn" mở docs/huong-dan/<helpKey>.md như màn của khung (đóng góp)
export interface PageHeaderProps { title: string; code?: string; subtitle?: string; actions?: ReactNode; /** Khoá tài liệu hướng dẫn (docs/huong-dan/<helpKey>.md) → nút Hướng dẫn. */ helpKey?: string }
export interface FieldProps { label: string; children: ReactNode; full?: boolean; hint?: string }
export interface ModalProps { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }
// [2026-12-08 12:46 PM Võ Hoàng] NGHIEM-THU — NT-BH-104: modal chứng từ kế toán theo mã nguồn (đóng góp)
export interface ChungTuKeToanProps { docKey: string; onClose: () => void; /** Nút riêng của màn (vd "Mở phiếu") cạnh nút Định khoản. */ actions?: ReactNode; title?: string }
export interface MoneyProps { value: number | null | undefined; blankZero?: boolean; bold?: boolean }

/** Bản thật khung giao diện cung cấp. */
// [2026-11-22 10:40 PM Võ Hoàng] NT-BH-037 — 1.5.0-draft §3c: bản thật phải cung cấp DocSheet / DocSheetPanel (đóng góp)
// [2026-12-07 10:30 PM Võ Hoàng] O-NGAY — 1.6.0-draft §3d: bản thật phải cung cấp NgayInput / GioInput / NgayGioInput (đóng góp)
export interface UiKitImpl extends UiKitGridImpl, UiKitDocSheetImpl, UiKitONgayImpl {
  PageHeader: ComponentType<PageHeaderProps>;
  Loading: ComponentType<{ text?: string }>;
  ErrorBox: ComponentType<{ error: string | null | undefined }>;
  Empty: ComponentType<{ text?: string }>;
  Field: ComponentType<FieldProps>;
  Modal: ComponentType<ModalProps>;
  Money: ComponentType<MoneyProps>;
  StatusBadge: ComponentType<{ status: string }>;
  /** NT-BH-104: modal chứng từ kế toán (BH01); khung chưa có → báo chưa hỗ trợ. */
  ChungTuKeToan?: ComponentType<ChungTuKeToanProps>;
  api: UiKitApi;
  errorText(err: unknown): string;
  useCan(): (permission: string) => boolean;
}

let impl: UiKitImpl | null = null;

/** Khung giao diện gọi một lần lúc khởi động, trước khi vẽ màn của module. */
export function provideUiKit(i: UiKitImpl): void {
  impl = i;
}

function kit(): UiKitImpl {
  if (!impl) throw new Error('@bizcity/ui-kit: khung giao diện chưa gọi provideUiKit');
  return impl;
}

export const PageHeader = (p: PageHeaderProps) => createElement(kit().PageHeader, p);
export const Loading = (p: { text?: string }) => createElement(kit().Loading, p);
export const ErrorBox = (p: { error: string | null | undefined }) => createElement(kit().ErrorBox, p);
export const Empty = (p: { text?: string }) => createElement(kit().Empty, p);
export const Field = (p: FieldProps) => createElement(kit().Field, p);
export const Modal = (p: ModalProps) => createElement(kit().Modal, p);
export const Money = (p: MoneyProps) => createElement(kit().Money, p);
export const StatusBadge = (p: { status: string }) => createElement(kit().StatusBadge, p);
// [2026-12-08 12:46 PM Võ Hoàng] NGHIEM-THU — NT-BH-104: bấm đúp một phiếu ở màn module mở chứng từ kế toán (Chứng từ · Bút toán · Nhật ký định khoản) (đóng góp)
export const ChungTuKeToan = (p: ChungTuKeToanProps): ReactElement => {
  const C = kit().ChungTuKeToan;
  if (C) return createElement(C, p);
  return createElement(kit().Modal, { title: p.title ?? 'Chứng từ', onClose: p.onClose, children: createElement('div', { className: 'muted' }, 'Khung giao diện chưa hỗ trợ xem chứng từ kế toán.') });
};

// [2026-11-12 10:00 PM Võ Hoàng] POS-UIKIT — 1.4.0-draft §3b: hàm chuyển tới bảng lưới, thẻ chỉ số, bộ tham số, ô chọn của Core (đóng góp)
export function DataGrid<T>(p: DataGridProps<T>): ReactElement {
  return createElement(kit().DataGrid as unknown as ComponentType<DataGridProps<T>>, p);
}
export const KpiCards = (p: KpiCardsProps) => createElement(kit().KpiCards, p);
export const FilterLayout = (p: FilterLayoutProps) => createElement(kit().FilterLayout, p);
export const PeriodField = (p: PeriodFieldProps) => createElement(kit().PeriodField, p);
export const BranchCheckList = (p: BranchCheckListProps) => createElement(kit().BranchCheckList, p);
export const ItemPicker = (p: PickerProps) => createElement(kit().ItemPicker, p);
export const BranchPicker = (p: PickerProps) => createElement(kit().BranchPicker, p);
// [2026-12-07 05:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8 (11): thanh nút danh mục; khung chưa có thì vẽ thanh cùng lớp CSS với nút chung + nút riêng (đóng góp)
/** Chi nhánh dạng cây theo sơ đồ tổ chức trong phạm vi người dùng (NT-BH-099 B8); khung chưa có → danh sách tích chọn. */
export const BranchTreeCheck = (p: BranchCheckListProps): ReactElement => createElement(kit().BranchTreeCheck ?? kit().BranchCheckList, p);
export const CatalogToolbar = (p: CatalogToolbarProps): ReactElement => {
  const T = kit().CatalogToolbar;
  if (T) return createElement(T, p);
  return createElement('div', { className: `catalog-toolbar${p.left || p.phai ? ' canh-phai' : ''}` },
    p.onAdd ? createElement('button', { type: 'button', className: 'btn btn-sm btn-primary', disabled: !p.canWrite, onClick: p.onAdd }, '+ Thêm') : null,
    p.extra, p.left);
};
export type {
  BranchCheckListProps, CatalogToolbarProps, DataGridProps, FilterLayoutProps, GridColType, GridColumn, KpiCardsProps, KpiItem, PeriodFieldProps, PickerProps, SavedParams,
} from './grid';

// [2026-11-22 10:40 PM Võ Hoàng] NT-BH-037 — 1.5.0-draft §3c: hàm chuyển tới khung phiếu Core KhungPhieu và khối Trợ lý (đóng góp)
export const DocSheet = (p: DocSheetProps) => createElement(kit().DocSheet, p);
export const DocSheetPanel = (p: DocSheetPanelProps) => createElement(kit().DocSheetPanel, p);
export type { DocSheetPanelProps, DocSheetProps } from './doc-sheet';

// [2026-12-07 10:30 PM Võ Hoàng] O-NGAY — 1.6.0-draft §3d: hàm chuyển tới ô ngày / giờ / ngày giờ của Core (đóng góp)
export const NgayInput = (p: OThoiGianProps) => createElement(kit().NgayInput, p);
export const GioInput = (p: OThoiGianProps) => createElement(kit().GioInput, p);
export const NgayGioInput = (p: OThoiGianProps) => createElement(kit().NgayGioInput, p);
export type { OThoiGianChangeEvent, OThoiGianProps } from './o-ngay';

/** Client API có phiên đăng nhập. Đường dẫn module: `/api/v1/m/<key>/…`. */
export function useApi(): UiKitApi {
  return kit().api;
}
export function errorText(err: unknown): string {
  return kit().errorText(err);
}
export function useCan(): (permission: string) => boolean {
  return kit().useCan();
}

export { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

// [2026-11-08 12:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-030 — S030-47: ô chọn theo thư viện bizcity_library@1 (thêm, không đổi phần cũ)
export { LibraryPicker, type LibraryPickerProps, type LibraryRow, type LibraryItemsResult } from './library-picker';

// [2026-11-14 07:40 PM Johnny Chu - Chu Hoàng Anh] PHASE-036 — S036-5: thanh chỉ báo bước (thêm, không đổi phần cũ)
export { Steps, stepState, type StepsProps } from './steps';
// [2026-11-29 04:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-066: khung form trong trang dùng chung BH18 / BH19 / BH21 (đóng góp)
export { FormGrid, FormPage, formStepState, readParam, useFormParam, type FormPageProps, type FormStep } from './form-page';
// [2026-12-03 12:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-082: khung khai báo nhiều phần MH29 (dùng chung MH29 + BH18 / BH19 / BH21), mục tuỳ chọn có ô tích,
// ô chọn cửa hàng "Tất cả" tích hết và bỏ được từng cái (thêm, không đổi phần cũ) (đóng góp)
export { DocumentSectionLayout, type MucPhu, type NhomPhan, type PhanTaiLieu, type TrangThaiPhan } from './document-section-layout';
export { MucTuyChon, NHAY_MS, NHAY_NHIP, nhayDo, type MucTuyChonProps } from './muc-tuy-chon';
export { cuaHangDangTich, loiChonCuaHang, tichCuaHang, tichTatCa, type ChonCuaHangValue } from './chon-cua-hang';
export { ChonCuaHang, type ChonCuaHangProps } from './chon-cua-hang-ui';
