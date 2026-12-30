// @bizcity-layer P ui-kit
// [2026-11-02 09:33 PM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W2 (PHASES 3.8): @bizcity/ui-kit — mặt tiền giao diện cho module; bản thật do apps/web cung cấp (provideUiKit)
/**
 * @ketoan/ui-kit (BIZCITY-EXTENSION §3, STD-EXT): phần web của module chỉ import gói này, không import `apps/web/src/*`.
 *
 *   Thành phần   PageHeader · Loading · ErrorBox · Empty · Field · Modal · Money · StatusBadge · LibraryPicker (ô chọn theo thư viện) · Steps (thanh bước)
 *   Dữ liệu      useApi() — client API có phiên đăng nhập, lệnh ghi tự gắn Idempotency-Key; errorText(err)
 *                useQuery / useMutation / useQueryClient — cùng bộ đệm với khung giao diện
 *   Quyền        useCan()(permission) · useKhoaQuyen()(permission) — nút luôn hiện, thiếu quyền thì khoá kèm lý do (máy chủ vẫn kiểm lại)
 *   Chữ          useT() — { t, locale }; bộ dịch là của @bizcity/web-shell (1.7.0-draft, §3e)
 *   Bảng / lọc   DataGrid · KpiCards · FilterLayout · PeriodField · BranchCheckList · ItemPicker · BranchPicker (1.4.0-draft, §3b)
 *   Danh sách    ThanhDanhSach · TheDanhSach · useNutBang · useBoLoc · useChonDong — thanh nút chung như MH11 (1.8.0-draft §3f, 1.9.0-draft §3g; chữ ký ở src/thanh-ds.tsx)
 *   Khung phiếu  DocSheet · DocSheetPanel — form chứng từ cùng mẫu phiếu mua, cột Trợ lý (1.5.0-draft, §3c; chữ ký ở src/doc-sheet.tsx)
 *   Chứng từ     ChungTuKeToan — mở chứng từ kế toán theo mã nguồn (docKey): modal BH01 Chứng từ · Bút toán · Nhật ký định khoản (NT-BH-104)
 *   Ô ngày giờ   NgayInput · GioInput · NgayGioInput — dd/mm/yyyy, 24 giờ, lịch tiếng Việt; thay ô gốc type="date|time|datetime-local"
 *                (1.6.0-draft, §3d; chữ ký ở src/o-ngay.tsx)
 *   Nhập Excel   NhapExcel — trình nhập 4 bước cho một ImportKind của module (1.10.0-draft, §3h; chữ ký ở src/nhap-excel.ts)
 *   Tệp Excel    luuExcel(file, sheets) · docExcel(file) — ghi khuôn chuẩn / đọc tệp chọn, cho màn tự dựng bảng (bảng kê quyền…)
 *   Mã vạch      Barcode — mã vạch SVG cho tem in (1.12.0-draft, §3j; chữ ký ở src/barcode.ts)
 *   Bảng dòng    BangDong — bảng nhập dòng nhỏ trong form / hộp thoại, không lọc / sắp xếp (1.11.0-draft, §3i; chữ ký ở src/bang-dong.ts)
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
import type { NhapExcelProps, UiKitNhapExcelImpl } from './nhap-excel';
// [2026-12-20 10:23 AM Võ Hoàng] PHASE-047 — 1.11.0-draft §3i: kiểu của bảng nhập dòng BangDong (đóng góp)
import type { BangDongProps, UiKitBangDongImpl } from './bang-dong';
// [2026-12-27 08:10 PM khanhtd] NGHIEM-THU — NT-KHO-019: 1.12.0-draft §3j: kiểu của mã vạch (đóng góp)
import type { BarcodeProps, UiKitBarcodeImpl } from './barcode';
// [2026-12-15 04:05 AM Võ Hoàng] PHASE-047 — S047-34: 1.8.0-draft §3f — thanh danh sách chung (đóng góp)
// [2026-12-22 11:40 AM Võ Hoàng] S047-46 — kiểu kết quả của ba hook do khung cung cấp (đóng góp)
import type { BoLocNhap, ChonDongKetQua, ChonDongTuyChon, ListToolbarProps, NutBang, TheDanhSachProps, UiKitListImpl } from './thanh-ds';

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
// [2026-12-16 10:37 PM khanhtd] PHASE-044 — 1.10.0-draft §3h: ô tuỳ chọn NhapExcel (trình nhập Excel 4 bước) (đóng góp)
// [2026-12-20 10:23 AM Võ Hoàng] PHASE-047 — 1.11.0-draft §3i: ô tuỳ chọn BangDong (bảng nhập dòng) (đóng góp)
export interface UiKitImpl extends UiKitGridImpl, UiKitDocSheetImpl, UiKitONgayImpl, UiKitListImpl, UiKitNhapExcelImpl, UiKitBangDongImpl, UiKitBarcodeImpl {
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
  // [2026-12-14 09:51 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-18: bộ dịch của lõi; tuỳ chọn để khung cũ vẫn chạy (BIZCITY-EXTENSION §3e)
  useT?(): UiKitI18n;
  // [2026-12-29 08:28 PM Johnny Chu - Chu Hoàng Anh] BANG-KE-QUYEN — Excel cho màn module: ghi theo khuôn chuẩn của khung (kẻ ô, tiêu đề xám), đọc tệp người dùng chọn (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
  luuExcel?(file: string, sheets: ExcelSheet[]): Promise<void>;
  docExcel?(file: Blob): Promise<{ name: string; rows: ExcelO[][] }[]>;
}

/** `t('<vùng>:<khoá>', { tham_số })`; không ghi vùng = chữ khung của lõi (`shell`). */
export type UiKitT = (key: string, params?: Record<string, string | number>) => string;
export interface UiKitI18n { t: UiKitT; locale: 'vi' | 'en' }

let impl: UiKitImpl | null = null;

/** Khung giao diện gọi một lần lúc khởi động, trước khi vẽ màn của module. */
export function provideUiKit(i: UiKitImpl): void {
  impl = i;
}

function kit(): UiKitImpl {
  if (!impl) throw new Error('@ketoan/ui-kit: khung giao diện chưa gọi provideUiKit');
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
// [2026-12-15 04:05 AM Võ Hoàng] PHASE-047 — S047-34: 1.8.0-draft §3f — hàm chuyển tới thanh danh sách của khung; khung cũ thì vẽ hàng nút tối thiểu cùng lớp CSS (đóng góp)
/** Thanh nút một hàng trên bảng danh sách (như MH11): trái Chi nhánh · Kỳ · ô lọc; phải nút chính · Thêm · nút riêng · Làm mới · Excel · In · Bộ lọc · Cột · Hướng dẫn. */
export const ThanhDanhSach = (p: ListToolbarProps): ReactElement => {
  const T = kit().ThanhDanhSach;
  if (T) return createElement(T, p);
  // [2026-12-15 07:40 AM Võ Hoàng] PHASE-047 — S047-37: §3g — khung cũ: thanh "Đã chọn N" tối thiểu (đóng góp)
  if (p.chon && p.chon.so > 0) return createElement('div', { className: 'ct-toolbar uxc-chon-bar' },
    createElement('span', null, 'Đã chọn ', createElement('b', null, p.chon.so)), createElement('button', { type: 'button', className: 'lk', onClick: p.chon.boChon }, 'Bỏ chọn'), p.chon.thaoTac);
  const nut = (key: string, label: string, onClick: () => void) => createElement('button', { key, type: 'button', className: 'btn btn-sm', onClick }, label);
  return createElement('div', { className: 'ct-toolbar' }, p.trai,
    createElement('span', { className: 'ct-toolbar-phai' }, p.nutChinh,
      p.them?.chinh ? createElement('button', { type: 'button', className: 'btn btn-sm btn-primary', onClick: p.them.chinh.onClick }, p.them.chinh.label) : null,
      p.nutRieng, p.lamMoi ? nut('nap', 'Làm mới', p.lamMoi) : null));
};
/** Hàng thẻ chia nhóm đặt ngay trên `ThanhDanhSach`; một thẻ thì không vẽ. */
export function TheDanhSach<K extends string>(p: TheDanhSachProps<K>): ReactElement | null {
  if (p.ds.length < 2) return null;
  const T = kit().TheDanhSach as ComponentType<TheDanhSachProps<K>> | undefined;
  if (T) return createElement(T, p);
  return createElement('div', { className: 'tabs', role: 'tablist' }, p.ds.map(([k, l]) => createElement('button', { key: k, type: 'button', role: 'tab', 'aria-selected': p.chon === k, className: `tab ${p.chon === k ? 'active' : ''}`, onClick: () => p.onChon(k) }, l)));
}
// [2026-12-22 11:39 AM Võ Hoàng] S047-46 — ba hook chuyển tới bản của khung (không còn bản chép ở ui-kit); khung thiếu hook thì báo rõ tên (đóng góp)
function hookCuaKhung<K extends 'useNutBang' | 'useBoLoc' | 'useChonDong'>(ten: K): NonNullable<UiKitImpl[K]> {
  const h = kit()[ten];
  if (!h) throw new Error(`@ketoan/ui-kit: khung giao diện chưa cung cấp ${ten} (provideUiKit)`);
  return h as NonNullable<UiKitImpl[K]>;
}
/** Hai ô nhớ cho Xuất Excel / Thiết lập cột của một bảng: `<DataGrid exportRef={b.xuat} columnsRef={b.cot} />`, `bang={b}` ở thanh. */
export function useNutBang(): NutBang { return hookCuaKhung('useNutBang')(); }
/**
 * Bản nháp của ngăn Bộ lọc: `const bl = useBoLoc({ kenh }, (v) => setKenh(v.kenh), { kenh: '' })`; ô trong ngăn dùng `bl.nhap` / `bl.dat`; thanh: `boLoc={bl.boLoc(<>…</>)}`.
 * Số trên nút phễu = số trường đang khác mặc định.
 */
export function useBoLoc<T extends Record<string, unknown>>(dangAp: T, apDung: (v: T) => void, macDinh: T): BoLocNhap<T> { return hookCuaKhung('useBoLoc')(dangAp, apDung, macDinh); }
/**
 * Cột ô tích chọn nhiều dòng (§3g, như MH11): `columns={[ch.cot, ...cot]}`, `chon={{ so: ch.so, boChon: ch.boChon, thaoTac }}` ở thanh.
 * Dòng rời khỏi `rows` thì rời khỏi lựa chọn; `{ resetOn: [boLocDangAp, lanTai] }`: áp lọc / tải lại thì xoá hết (G4).
 */
export function useChonDong<T>(rows: readonly T[], key: (r: T) => string, opts?: ChonDongTuyChon): ChonDongKetQua<T> { return hookCuaKhung('useChonDong')(rows, key, opts); }
export type { BoLocDanhSach, BoLocNhap, ChonDongKetQua, ChonDongThanh, ChonDongTuyChon, ListToolbarProps, LuaChonThem, NutBang, TheDanhSachProps, ThaoTacThanh } from './thanh-ds';
// [2026-12-14 10:05 PM Võ Hoàng] PHASE-047 — S047-28: tái xuất GridRowKind (đóng góp)
export type {
  BranchCheckListProps, CatalogToolbarProps, DataGridProps, FilterLayoutProps, GridColType, GridColumn, GridRowKind, KpiCardsProps, KpiItem, PeriodFieldProps, PickerProps, SavedParams,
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

// [2026-12-16 10:37 PM khanhtd] PHASE-044 — 1.10.0-draft §3h: hàm chuyển tới trình nhập Excel 4 bước của khung; khung cũ → Modal báo chưa hỗ trợ (đóng góp)
/** Trình nhập Excel 4 bước cho một `ImportKind` của module (mở từ nút `nhapExcel` của `ThanhDanhSach`). */
export const NhapExcel = (p: NhapExcelProps): ReactElement => {
  const C = kit().NhapExcel;
  if (C) return createElement(C, p);
  return createElement(kit().Modal, { title: p.loai.title, onClose: p.onClose, children: createElement('div', { className: 'muted' }, 'Khung giao diện chưa hỗ trợ nhập Excel.') });
};
export type { ImportField, ImportKind, ImportMode, ImportResult, ImportRowResult, NhapExcelProps } from './nhap-excel';

// [2026-12-20 10:23 AM Võ Hoàng] PHASE-047 — 1.11.0-draft §3i: hàm chuyển tới bảng nhập dòng của khung; khung cũ → bảng tối giản cùng chữ ký, không vỡ màn (đóng góp)
/** Bảng nhập dòng cho bảng nhỏ trong form / hộp thoại của module (§3i). Danh sách để xem / lọc / xuất dùng `DataGrid`. */
export function BangDong<T>(p: BangDongProps<T>): ReactElement {
  const C = kit().BangDong as unknown as ComponentType<BangDongProps<T>> | undefined;
  if (C) return createElement(C, p);
  const cot = p.cot.filter((c) => !c.an);
  const lop = (...x: (string | undefined | false)[]) => x.filter(Boolean).join(' ') || undefined;
  const dong: ReactElement[] = p.rows.length
    ? p.rows.map((d, i) => createElement('tr', { key: p.rowKey(d, i), className: p.rowClass?.(d, i), title: p.rowTitle?.(d) },
        cot.map((c) => createElement('td', { key: c.key, className: lop(c.so && 'num', c.oClass?.(d)), title: c.oTitle?.(d) }, c.o(d, i)))))
    : [createElement('tr', { key: '_trong' }, createElement('td', { colSpan: cot.length, className: 'muted' }, p.trong ?? null))];
  if (p.dongThem) dong.push(createElement('tr', { key: '_them' }, createElement('td', { colSpan: cot.length }, p.dongThem)));
  const coCong = cot.some((c) => c.cong != null);
  return createElement('table', { className: lop('grid', p.className) },
    createElement('thead', null, createElement('tr', null, cot.map((c) => createElement('th', { key: c.key, title: c.title, className: lop(c.so && 'num') }, c.ten)))),
    createElement('tbody', null, dong),
    coCong ? createElement('tfoot', null, createElement('tr', null, cot.map((c, j) => createElement('td', { key: c.key, className: lop(c.so && 'num') }, c.cong ?? (j === 0 ? p.nhanCong ?? null : null))))) : null);
}
export type { BangDongProps, CotDong } from './bang-dong';

// [2026-12-27 08:10 PM khanhtd] NGHIEM-THU — NT-KHO-019: 1.12.0-draft §3j: hàm chuyển tới mã vạch của khung; khung cũ → chỉ hiện mã bằng chữ (đóng góp)
export const Barcode = (p: BarcodeProps): ReactElement => {
  const C = kit().Barcode;
  return C ? createElement(C, p) : createElement('div', { style: { textAlign: 'center' } }, p.value);
};
export type { BarcodeProps } from './barcode';

/** Client API có phiên đăng nhập. Đường dẫn module: `/api/v1/m/<key>/…`. */
export function useApi(): UiKitApi {
  return kit().api;
}
// [2026-12-29 08:28 PM Johnny Chu - Chu Hoàng Anh] BANG-KE-QUYEN — Excel cho màn module: ghi theo khuôn chuẩn của khung (kẻ ô, tiêu đề xám), đọc tệp người dùng chọn (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
export type ExcelO = string | number | boolean | Date | null | undefined;
/** Một trang tính: dòng 0-based; `merges` = [dòng đầu, cột đầu, dòng cuối, cột cuối]; `headerRows` = dòng tiêu đề cột (nền xám). */
export interface ExcelSheet { name: string; rows: ExcelO[][]; widths?: number[]; headerRows?: number[]; merges?: [number, number, number, number][]; plainBody?: boolean }
/** Ghi tệp .xlsx theo khuôn chuẩn của khung (không dùng thư viện Excel trơn ở module). */
export function luuExcel(file: string, sheets: ExcelSheet[]): Promise<void> {
  const f = kit().luuExcel;
  return f ? f(file, sheets) : Promise.reject(new Error('Khung giao diện chưa hỗ trợ xuất Excel'));
}
/** Đọc mọi trang của tệp Excel người dùng chọn thành mảng dòng (giữ ô trống là ''). */
export function docExcel(file: Blob): Promise<{ name: string; rows: ExcelO[][] }[]> {
  const f = kit().docExcel;
  return f ? f(file) : Promise.reject(new Error('Khung giao diện chưa hỗ trợ đọc Excel'));
}
export function errorText(err: unknown): string {
  return kit().errorText(err);
}
export function useCan(): (permission: string) => boolean {
  return kit().useCan();
}
// [2026-12-29 08:11 PM Johnny Chu - Chu Hoàng Anh] NUT-KHONG-GIAU — không giấu nút theo quyền: thiếu quyền thì khoá + nêu mã quyền (disabled={!!khoa(p)} title={khoa(p)}) (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
/** Lý do khoá nút theo mã quyền; `undefined` = được bấm. Dùng thay `{can(p) && <button>}`. */
export function useKhoaQuyen(): (permission: string) => string | undefined {
  const can = useCan();
  const { t } = useT();
  return (p) => (can(p) ? undefined : t('bang:khoa.thieu_ma', { ma: p }));
}

// [2026-12-14 09:51 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-18: chữ đa ngôn ngữ cho module; khung chưa cấp thì trả chính khoá, không vỡ màn
const CHUA_CO_CHU: UiKitI18n = { t: (key) => key, locale: 'vi' };
export function useT(): UiKitI18n { // i18n: miễn — mặt tiền chuyển tiếp sang useT của lõi, không phải bộ dịch (BIZCITY-EXTENSION §3e)
  return kit().useT?.() ?? CHUA_CO_CHU;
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
