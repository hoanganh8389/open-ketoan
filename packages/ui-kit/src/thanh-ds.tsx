// @bizcity-layer P ui-kit
// [2026-12-15 04:05 AM Võ Hoàng] PHASE-047 — S047-34: 1.8.0-draft §3f — thanh danh sách chung cho màn module (chữ ký + hook thuần) (đóng góp)
/**
 * Thanh danh sách chung (BIZCITY-EXTENSION §3f). Bản thật là `ThanhDanhSach` của khung giao diện (khuôn NT-MH-039, như MH11):
 *   <div className="card"> → TheDanhSach (nếu chia nhóm) → ThanhDanhSach → DataGrid gon.
 * Ở đây chỉ có chữ ký và hai hook thuần (`useNutBang`, `useBoLoc`) — không cần khung, cùng hình dạng với hook của app.
 */
// [2026-12-15 07:40 AM Võ Hoàng] PHASE-047 — S047-37: 1.9.0-draft §3g — `chon` (thanh "Đã chọn N") + `useChonDong` (cột ô tích) như MH11; `nutChinh` / `nutRieng` không dùng cho màn mới (đóng góp)
import { createElement, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import type { GridColumn } from './grid';

/** Nối nút Xuất Excel / Thiết lập cột của thanh với `DataGrid` (`exportRef={b.xuat}`, `columnsRef={b.cot}`). */
export interface NutBang { xuat: { current: (() => void) | null }; cot: { current: (() => void) | null } }
/** Ngăn Bộ lọc bên phải: ô lọc là `children`, chỉ áp khi bấm Lọc. Dựng bằng `useBoLoc(...).boLoc(<…ô…/>)`. */
export interface BoLocDanhSach { soLoc: number; onMo: () => void; onLoc: () => void; onMacDinh: () => void; children: ReactNode }
/** Một lựa chọn của nút Thêm ▾. */
export interface LuaChonThem { key: string; label: string; onClick: () => void }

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
  them?: { chinh?: LuaChonThem; luaChon: LuaChonThem[] };
  /** @deprecated §3g: không dùng — việc lập vào `them.luaChon`, việc trên dòng vào `chon`. */
  nutRieng?: ReactNode;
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

/** Bản thật khung giao diện cung cấp (tuỳ chọn — khung cũ không có thì mặt tiền vẽ hàng nút tối thiểu). */
export interface UiKitListImpl {
  ThanhDanhSach?: ComponentType<ListToolbarProps>;
  TheDanhSach?: ComponentType<TheDanhSachProps>;
}

/** Hai ô nhớ cho Xuất Excel / Thiết lập cột của một bảng. */
export function useNutBang(): NutBang {
  return { xuat: useRef<(() => void) | null>(null), cot: useRef<(() => void) | null>(null) };
}

/**
 * Bản nháp của ngăn Bộ lọc.
 *   const bl = useBoLoc({ kenh }, (v) => setKenh(v.kenh), { kenh: '' });
 *   ô trong ngăn: value={bl.nhap.kenh} onChange={(e) => bl.dat('kenh', e.target.value)};  thanh: boLoc={bl.boLoc(<>…ô…</>)}
 * Số trên nút phễu = số trường đang khác mặc định.
 */
export function useBoLoc<T extends Record<string, unknown>>(dangAp: T, apDung: (v: T) => void, macDinh: T) {
  const [nhap, setNhap] = useState<T>(dangAp);
  const dat = <K extends keyof T>(k: K, v: T[K]) => setNhap((x) => ({ ...x, [k]: v }));
  const soLoc = (Object.keys(macDinh) as (keyof T)[]).filter((k) => dangAp[k] !== macDinh[k]).length;
  const boLoc = (children: ReactNode): BoLocDanhSach => ({ soLoc, onMo: () => setNhap(dangAp), onMacDinh: () => setNhap(macDinh), onLoc: () => apDung(nhap), children });
  return { nhap, dat, soLoc, boLoc };
}

/**
 * Cột ô tích chọn nhiều dòng (§3g, như MH11): `columns={[ch.cot, ...cot]}` và `chon={{ so: ch.so, boChon: ch.boChon, thaoTac }}` ở thanh.
 * Ô tiêu đề chọn / bỏ chọn mọi dòng của `rows`; dòng rời khỏi `rows` thì tự rời khỏi lựa chọn.
 */
export function useChonDong<T>(rows: readonly T[], key: (r: T) => string) {
  const [chon, setChon] = useState<ReadonlySet<string>>(() => new Set());
  const daChon = useMemo(() => rows.filter((r) => chon.has(key(r))), [rows, chon, key]);
  const tatCa = rows.length > 0 && daChon.length === rows.length;
  const dung = (e: { stopPropagation: () => void }) => e.stopPropagation();
  const cot: GridColumn<T> = {
    key: '__chon', width: 34, noFilter: true, noSort: true, value: () => '',
    header: createElement('input', { type: 'checkbox', className: 'uxc-o-chon', 'aria-label': 'Chọn mọi dòng', title: 'Chọn / bỏ chọn mọi dòng đang hiện', checked: tatCa, onClick: dung,
      onChange: (e: { target: { checked: boolean } }) => setChon(e.target.checked ? new Set(rows.map(key)) : new Set()) }),
    render: (r: T) => createElement('input', { type: 'checkbox', className: 'uxc-o-chon', 'aria-label': 'Chọn dòng', checked: chon.has(key(r)), onClick: dung,
      onChange: (e: { target: { checked: boolean } }) => setChon((x) => { const n = new Set(x); if (e.target.checked) n.add(key(r)); else n.delete(key(r)); return n; }) }),
  };
  return { cot, daChon, so: daChon.length, boChon: () => setChon(new Set()) };
}
