// @bizcity-layer P ui-kit
// [2026-12-15 04:05 AM Võ Hoàng] PHASE-047 — S047-34: 1.8.0-draft §3f — thanh danh sách chung cho màn module (chữ ký + hook thuần) (đóng góp)
/**
 * Thanh danh sách chung (BIZCITY-EXTENSION §3f). Bản thật là `ThanhDanhSach` của khung giao diện (khuôn NT-MH-039, như MH11):
 *   <div className="card"> → TheDanhSach (nếu chia nhóm) → ThanhDanhSach → DataGrid gon.
 * Ở đây chỉ có chữ ký. Ba hook (`useNutBang`, `useBoLoc`, `useChonDong`) do khung cung cấp qua `provideUiKit` (S047-46: không giữ bản chép thứ hai).
 */
// [2026-12-15 07:40 AM Võ Hoàng] PHASE-047 — S047-37: 1.9.0-draft §3g — `chon` (thanh "Đã chọn N") + `useChonDong` (cột ô tích) như MH11; `nutChinh` / `nutRieng` không dùng cho màn mới (đóng góp)
// [2026-12-22 11:39 AM Võ Hoàng] S047-46 — bỏ bản chép useNutBang / useBoLoc / useChonDong: ba hook là của khung (UiKitListImpl, mặt tiền ở index.tsx); `thaoTac` (việc của màn, như ActionDef của lõi), `can`, `LuaChonThem.quyen`; `useChonDong` nhận `resetOn` (G4) (đóng góp)
import type { ComponentType, ReactNode } from 'react';
import type { GridColumn } from './grid';

/** Nối nút Xuất Excel / Thiết lập cột của thanh với `DataGrid` (`exportRef={b.xuat}`, `columnsRef={b.cot}`). */
export interface NutBang { xuat: { current: (() => void) | null }; cot: { current: (() => void) | null } }
/** Ngăn Bộ lọc bên phải: ô lọc là `children`, chỉ áp khi bấm Lọc. Dựng bằng `useBoLoc(...).boLoc(<…ô…/>)`. */
export interface BoLocDanhSach { soLoc: number; onMo: () => void; onLoc: () => void; onMacDinh: () => void; children: ReactNode }
// [2026-12-29 04:45 PM Nguyễn Văn Thủy] THANH-NUT-CHUNG — `nut`: tên nút đã khai ở màn (src/screens), thanh tự lấy mã quyền (đóng góp)
/** Một lựa chọn của nút Thêm ▾. */
export interface LuaChonThem { key: string; label: string; onClick: () => void; /** Quyền cần có để thấy lựa chọn này (hỏi qua `can` của thanh). */ quyen?: string; /** Tên nút đã khai ở màn (`create`, `update`…): thanh lấy mã quyền từ khai báo màn thay `quyen` viết tay. */ nut?: string }
/**
 * Việc của màn trên thanh (Đối chiếu, Đồng bộ…) — không phải lập phiếu (`them`), không phải việc trên dòng (`chon`).
 * Cùng nghĩa trường với `ActionDef` của lõi (open-silk `list-actions`): quyền ẩn nút, `keepWhenDenied` thì khoá kèm lý do, `disabledReason` có thì khoá, `confirm` hỏi trước khi chạy.
 */
export interface ThaoTacThanh {
  id: string; label: string; run: () => unknown;
  /** Chú thích khi rê chuột. */ title?: string;
  /** Có thì vẽ nút biểu tượng (tên hiện khi rê chuột); không thì nút chữ. */ icon?: ReactNode;
  permission?: string; keepWhenDenied?: boolean; deniedReason?: string;
  /** Tên nút đã khai ở màn (`approve`, `import`…): thanh lấy mã quyền từ khai báo màn thay `permission` viết tay. */ nut?: string;
  /** Có lý do thì nút khoá và nói lý do. */ disabledReason?: string;
  confirm?: { title: string; body?: string; confirmLabel?: string; danger?: boolean };
}

export interface ListToolbarProps {
  /** Ô Chi nhánh dạng cây (mã cách nhau dấu phẩy, rỗng = tất cả trong phạm vi), có thể kèm phân kho. */
  chiNhanh?: { value: string; onChange: (v: string) => void; kho?: { value: string; onChange: (v: string) => void } };
  /** Ô kỳ: một nút mở lịch chọn khoảng từ – đến (yyyy-mm-dd). */
  ky?: { from: string; to: string; onChange: (from: string, to: string) => void };
  /** Chỉ cảnh báo động (§3g) — không đặt ô lọc / ô tìm ở đây, để trong `boLoc`. */
  trai?: ReactNode;
  /** @deprecated §3g: không dùng — việc lập vào `them.luaChon`, việc trên dòng vào `chon`. */
  nutChinh?: ReactNode;
  /** Nút Thêm ▾: `chinh` = bấm phần chữ; `luaChon` = danh sách ở mũi tên (rỗng = không mũi tên). */
  // [2026-12-29 09:41 PM Johnny Chu - Chu Hoàng Anh] NUT-KHONG-GIAU — `quyen` chung của nút Thêm: thiếu quyền thì nút vẫn hiện, khoá kèm lý do (thay `them={can(x) ? … : undefined}` giấu nút) (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
  them?: { chinh?: LuaChonThem; luaChon: LuaChonThem[]; /** Quyền chung cho mọi lựa chọn chưa khai `quyen` riêng. */ quyen?: string; /** Như `quyen` nhưng theo tên nút khai ở màn (`create`, `update`…). */ nut?: string };
  /** @deprecated §3g: không dùng — việc lập vào `them.luaChon`, việc trên dòng vào `chon`, việc của màn vào `thaoTac`. */
  nutRieng?: ReactNode;
  /** Việc của màn, đứng sau nút Thêm (S047-46). */
  thaoTac?: readonly ThaoTacThanh[];
  /** Hỏi quyền cho `thaoTac` và lựa chọn Thêm có `quyen` — thường `useCan()`. Không khai = không lọc. */
  can?: (quyen: string) => boolean;
  lamMoi?: () => void;
  nhapExcel?: () => void;
  /** Có thì hiện Xuất Excel / Thiết lập cột. */
  bang?: NutBang;
  /** In danh sách (mặc định có). */
  inDs?: boolean;
  boLoc?: BoLocDanhSach;
  /** Khoá hướng dẫn (docs/huong-dan/<khoá>.md). */
  huongDan?: string;
  /** Ẩn nút / tiêu đề trùng ở đầu trang (mặc định bật). Tắt khi thanh nằm nhúng trong màn khác. */
  thayDauTrang?: boolean;
  /** Dòng đang tích (`useChonDong`): `so` > 0 thì thanh đổi thành "Đã chọn N · Bỏ chọn · `thaoTac`" (§3g). */
  chon?: ChonDongThanh;
}
/** Thanh "Đã chọn N" của `ThanhDanhSach`. */
export interface ChonDongThanh { so: number; boChon: () => void; thaoTac: ReactNode }
export interface TheDanhSachProps<K extends string = string> { ds: readonly (readonly [K, ReactNode])[]; chon: K; onChon: (k: K) => void }

/** Kết quả của `useBoLoc`: bản nháp, đặt một trường, số lọc đang khác mặc định, dựng `boLoc` cho thanh. */
export interface BoLocNhap<T> { nhap: T; dat: <K extends keyof T>(k: K, v: T[K]) => void; soLoc: number; boLoc: (children: ReactNode) => BoLocDanhSach }
/** Kết quả của `useChonDong`: cột ô tích, dòng đã chọn, số dòng, bỏ chọn. */
export interface ChonDongKetQua<T> { cot: GridColumn<T>; daChon: T[]; so: number; boChon: () => void }
/** `resetOn`: một giá trị đổi (bộ lọc đang áp, lần tải) thì xoá hết lựa chọn (G4). */
export interface ChonDongTuyChon { resetOn?: readonly unknown[] }

/** Bản thật khung giao diện cung cấp (tuỳ chọn — khung cũ không có thì mặt tiền vẽ hàng nút tối thiểu; ba hook thì bắt buộc khi màn dùng). */
export interface UiKitListImpl {
  ThanhDanhSach?: ComponentType<ListToolbarProps>;
  TheDanhSach?: ComponentType<TheDanhSachProps>;
  useNutBang?: () => NutBang;
  useBoLoc?: <T extends Record<string, unknown>>(dangAp: T, apDung: (v: T) => void, macDinh: T) => BoLocNhap<T>;
  useChonDong?: <T>(rows: readonly T[], key: (r: T) => string, opts?: ChonDongTuyChon) => ChonDongKetQua<T>;
}
