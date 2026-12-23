// [2026-12-21 04:49 PM Võ Hoàng] PHASE-047 — S047-45 đợt 4: gỡ lưới app (LuoiApp, buocSapXep, locSapXep, prop `loi`, cờ `?luoi=app`); DataGrid là cổng sang lưới lõi, tệp giữ kiểu cột, `matcher`, `ValuePicker` (đóng góp)
/**
 * Bảng lưới dùng chung cho mọi danh sách, sổ, báo cáo. Màn import `DataGrid` từ đây; bảng vẽ bằng lưới lõi
 * `@bizcity/web-shell/data-grid` qua bộ chuyển `bang-luoi/LuoiLoi.tsx` (S047-45; lưới app cũ gỡ ở đợt 4):
 *
 *  - Hàng LỌC ngay dưới tiêu đề (không phân biệt dấu, hoa thường); cột số gõ `>1000`, `<0`, `>=5`, `=0`, `100..500`.
 *  - Nút ↕ ở tiêu đề cột: sắp tăng → giảm → bỏ (bấm chữ tiêu đề không sắp); cột `noSort` không có nút.
 *  - Kéo mép tiêu đề giãn cột, nút "Cột" ẩn / hiện cột — nhớ theo `storageKey` (khoá cũ `ketoan.grid.<khoá>`).
 *  - Tiêu đề và dòng TỔNG dính trên / dưới; dòng tổng cộng theo các dòng đang hiện.
 *  - Phễu ở tiêu đề: lọc nhanh theo danh sách giá trị; "Xuất Excel" xuất đúng phần đang thấy.
 *  - Nhóm theo cột (`groupable`), dòng đặc biệt (nhóm, cộng nhóm) khai qua `rowKind`.
 *
 * Tệp này còn giữ: kiểu `Column` / `DataGridProps` (hợp đồng của màn), `matcher` (cú pháp ô lọc cho bảng tự dựng),
 * `ValuePicker` (hộp lọc nhanh của khung/LocCot), `laCotChucNang`.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { date as fmtDate, dateTime as fmtDateTime, money } from '@/lib/format';
import './khung/khung.css';
// [2026-12-17 11:28 PM Võ Hoàng] PHASE-047 — S047-45: cổng sang lưới lõi (bật thử theo cờ / prop `loi`) và hàm xuất thuần dùng chung (đóng góp)
import { LuoiLoi } from './bang-luoi/LuoiLoi';

/** price: đơn giá — như money nhưng giữ số lẻ (tới 4 chữ số); thành tiền vẫn dùng money (tròn đồng). */
// [2026-12-07 11:25 AM Võ Hoàng] NGHIEM-THU — NT-BH-098 T3: kiểu cột `datetime` (thời điểm): hiện dd/mm/yyyy HH:mm giờ Việt Nam, sắp / lọc theo giá trị gốc, Excel ô ngày giờ thật (đóng góp)
export type ColType = 'text' | 'code' | 'number' | 'money' | 'price' | 'qty' | 'date' | 'datetime' | 'check';

export interface Column<T> {
  key: string;
  header: ReactNode;
  /** Chữ dùng cho tiêu đề ở nút ẩn / hiện cột (khi header không phải chữ). */
  title?: string;
  /** Nhóm tiêu đề phía trên (hai tầng), ví dụ "Số dư đầu kỳ". Các cột liền nhau cùng band được gộp. */
  band?: string;
  type?: ColType;
  /** Giá trị dùng để lọc, sắp xếp, cộng tổng. Mặc định row[key]. */
  value?: (row: T) => string | number | boolean | null | undefined;
  /** Cách hiện ô; mặc định theo type. */
  render?: (row: T) => ReactNode;
  /** Cộng tổng ở dòng cuối (cột số). */
  sum?: boolean;
  /** Ô dòng tổng tự chọn (thay cho sum). */
  footer?: ReactNode | ((rows: T[]) => ReactNode);
  /** Số của dòng tổng tính theo cách riêng (thay cho cộng mọi dòng); dùng cả khi xuất Excel. */
  footerValue?: (rows: T[]) => number;
  width?: number;
  /** Ẩn sẵn (người dùng bật lại ở nút "Cột"). */
  hidden?: boolean;
  /** Không cho lọc / sắp xếp cột này. */
  noFilter?: boolean;
  noSort?: boolean;
  /** Ô đậm. */
  bold?: boolean | ((row: T) => boolean);
  /** Số 0 vẫn hiện (mặc định ô tiền 0 để trống). */
  showZero?: boolean;
  /** Lớp CSS của cột — gắn cho ô tiêu đề, ô dữ liệu và ô dòng tổng (tô màu cả cột). */
  className?: string;
  // [2026-11-17 09:10 PM kiennt] NT-DM-003 E4 — cột chỉ để thao tác trên màn (vd ô tích chọn) không đưa vào tệp xuất (đóng góp)
  /** Không đưa cột này vào tệp Xuất Excel. */
  noExport?: boolean;
  // [2026-12-04 05:00 PM Nguyễn Văn Thủy] Bảng dùng chung — GHIM CỘT: cột luôn đứng yên ở mép phải (vd cột Chức năng) / mép trái khi cuộn ngang (đóng góp)
  /** Ghim cột khi cuộn ngang: 'phai' = dính mép phải (cột Chức năng), 'trai' = dính mép trái. Nhiều cột ghim thì xếp sát nhau. */
  ghim?: 'phai' | 'trai';
  /** Cột thao tác (nút Sửa / Xem… cuối dòng). Không khai thì nhận theo `key` quen dùng (`action`, `cn`, `_cn`, `chuc-nang`, `chucNang`). */
  thaoTac?: boolean;
}

export type RowKind = 'data' | 'group' | 'subtotal';

export interface DataGridProps<T> {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T, index: number) => string;
  /** Khoá lưu độ rộng / ẩn hiện cột (mỗi bảng một khoá, ví dụ "so-quy"). */
  storageKey?: string;
  onRowClick?: (row: T) => void;
  rowKind?: (row: T) => RowKind;
  rowClassName?: (row: T) => string;
  /** Dòng tiêu đề nhóm hiện thành một ô kéo dài cả bảng với nội dung này (bỏ trống: hiện theo từng cột). */
  groupLabel?: (row: T) => ReactNode;
  /** Hiện dòng tổng; nhãn ở cột đầu. */
  footerLabel?: string | false;
  /** Dòng đứng trước dữ liệu, không bị lọc (ví dụ "Số dư đầu kỳ"). Trả về các ô theo key cột. */
  topRows?: { key: string; cells: Partial<Record<string, ReactNode>>; label?: ReactNode; className?: string }[];
  /** Dòng đứng sau dữ liệu trong phần tổng (ví dụ "Số dư cuối kỳ"). */
  bottomRows?: { key: string; cells: Partial<Record<string, ReactNode>>; label?: ReactNode }[];
  emptyText?: string;
  /** Chiều cao tối đa của vùng bảng (mặc định vừa màn hình). */
  maxHeight?: string;
  /** [2026-12-03 08:10 PM Nguyễn Văn Thủy] Chiều cao thấp nhất khi tự vừa khung (mặc định 240) — màn có khối kéo chia chiều cao đặt thấp hơn (đóng góp) */
  minFitHeight?: number;
  /** Ghi chú cạnh số dòng (ví dụ "lọc trong trang đang xem"). */
  note?: ReactNode;
  /** Tên tệp khi bấm "Xuất Excel" trên bảng (không cần đuôi). Mặc định theo storageKey. */
  exportName?: string;
  /** Dòng tiêu đề ghi ở đầu tệp Excel (ví dụ tên báo cáo và kỳ xem). */
  exportTitle?: string;
  /** Màn phân trang: xuất toàn bộ kết quả lọc của kỳ (không chỉ trang đang xem). Có thì nút "Xuất Excel" xuất cả kỳ. */
  onExportAll?: () => void;
  /** Bấm đúp một dòng (màn danh mục: mở form sửa). */
  onRowDoubleClick?: (row: T) => void;
  /** Báo dòng đang chọn (thanh nút Sửa / Xoá dùng). */
  onSelect?: (row: T | null) => void;
  /** Cho kéo cột vào ô nhóm để nhóm theo cột. */
  groupable?: boolean;
  /** [2026-12-09 09:00 AM Nguyễn Văn Thủy] TS — nhóm sẵn theo các cột này khi mở bảng (màn tự bật, vd gom thẻ CCDC theo tên) (đóng góp) */
  defaultGroups?: string[];
  // [2026-12-15 02:48 PM Võ Hoàng] PHASE-047 — S047-43: sắp xếp sẵn khi mở bảng (vd ngày giảm dần); người dùng đổi / bỏ bằng nút ở tiêu đề (đóng góp)
  /** Sắp xếp sẵn khi mở bảng: cột và chiều. Cột `noSort` bị bỏ qua. */
  defaultSort?: { key: string; dir: 'asc' | 'desc' };
  /** Thanh nút ngoài bảng gọi "Xuất Excel". */
  exportRef?: { current: (() => void) | null };
  /** Các dòng dữ liệu đang hiện (sau lọc, sắp xếp) cho thao tác hàng loạt của trang. */
  viewRef?: { current: T[] };
  /** Lưới gọn trong form chi tiết: không thanh công cụ (số dòng, Xuất Excel, Cột), không hàng ô lọc, chữ và dòng nhỏ. */
  compact?: boolean;
  /** [2026-11-17 kiennt] Báo khi ô lọc / phễu của bảng bật hoặc tắt — bảng dạng cây dùng để mở hết nhánh khi đang lọc (đóng góp) */
  onFilterChange?: (active: boolean) => void;
  // [2026-12-02 11:06 AM kiennt] NT-MH-039 — kiểu gọn, màn tự bật (mặc định tắt: các màn khác không đổi) (đóng góp)
  /** Danh sách gọn: không hàng "số dòng · Xuất Excel · Cột" (thanh nút của màn gọi qua exportRef / columnsRef); chân bảng "Tổng số". Hàng ô lọc vẫn giữ. */
  gon?: boolean;
  // [2026-12-04 kiennt] NT-MH-048 — bảng nhỏ trong phiếu: không chân "Tổng số" (vẫn hiện khi đang lọc để có nút Bỏ lọc) (đóng góp)
  /** Kiểu gọn: ẩn chân "Tổng số" (trừ khi đang lọc). */
  khongChan?: boolean;
  /** Thanh nút ngoài bảng mở / đóng hộp ẩn hiện cột (nút gọi phải có thuộc tính data-dgrid-cot). */
  columnsRef?: { current: (() => void) | null };
}

/* ------------------------------------------------------------------ tiện ích */

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const isNumeric = (t?: ColType) => t === 'number' || t === 'money' || t === 'price' || t === 'qty';

/** Điều kiện lọc của một ô lọc → hàm kiểm tra (dùng chung cho bảng tự dựng: cùng cú pháp >, <, =, a..b). */
export function matcher(text: string, type?: ColType): (v: string | number | null | undefined) => boolean {
  const q = text.trim();
  if (!q) return () => true;
  if (isNumeric(type)) {
    const num = (s: string) => Number(s.replace(/\./g, '').replace(/,/g, '.').replace(/\s/g, ''));
    const range = q.match(/^(-?[\d.,]+)\s*\.\.\s*(-?[\d.,]+)$/);
    if (range) { const a = num(range[1]!); const b = num(range[2]!); return (v) => Number(v ?? 0) >= a && Number(v ?? 0) <= b; }
    const op = q.match(/^(>=|<=|<>|!=|>|<|=)\s*(-?[\d.,]+)$/);
    if (op) {
      const n = num(op[2]!);
      return (v) => {
        const x = Number(v ?? 0);
        switch (op[1]) { case '>': return x > n; case '<': return x < n; case '>=': return x >= n; case '<=': return x <= n; case '=': return x === n; default: return x !== n; }
      };
    }
    const digits = q.replace(/[.\s]/g, '');
    return (v) => String(Math.abs(Number(v ?? 0))).replace('.', ',').includes(digits.replace(/^-/, '')) || money(Number(v ?? 0)).includes(q);
  }
  const f = fold(q);
  if (type === 'check') {
    if (['1', 'x', 'c', 'co', 'true'].includes(f)) return (v) => Boolean(v);
    if (['0', 'k', 'khong', 'false'].includes(f)) return (v) => !v;
    return () => true;
  }
  if (type === 'date') return (v) => fold(fmtDate(String(v ?? ''))).includes(f) || String(v ?? '').includes(q);
  if (type === 'datetime') return (v) => fold(fmtDateTime(String(v ?? ''))).includes(f) || String(v ?? '').includes(q);
  return (v) => fold(String(v ?? '')).includes(f);
}

// [2026-12-17 11:28 PM Võ Hoàng] PHASE-047 — S047-45: một chỗ nhận cột thao tác (tiêu đề "Chức năng") cho cả lưới app và bộ chuyển lưới lõi (đóng góp)
/** Cột thao tác cuối bảng (NT-MH-054): màn chưa khai `ghim` thì tự ghim mép phải. */
// [2026-12-22 03:50 PM Võ Hoàng] S047-19 — nhận cột thao tác theo cờ `thaoTac` hoặc `key`, không so tiêu đề đang hiện (dịch tiêu đề không đổi cách ghim); `nut` không nằm trong danh sách vì nhiều bảng có cột `nut` tiêu đề trống không ghim (đóng góp)
const KHOA_COT_THAO_TAC = new Set(['action', 'cn', '_cn', 'chuc-nang', 'chucNang']);
export function laCotChucNang<T>(c: Column<T>): boolean {
  return c.thaoTac ?? KHOA_COT_THAO_TAC.has(c.key);
}

/* ------------------------------------------------------------------ bảng */

/** Bảng lưới dùng chung: lưới lõi qua bộ chuyển (S047-45 đợt 4 — không còn lưới app để lùi). */
export function DataGrid<T>(p: DataGridProps<T>) {
  return <LuoiLoi<T> {...p} />;
}

/** Hộp lọc nhanh: tích chọn các giá trị của cột (có ô tìm, chọn tất cả). */
export function ValuePicker({ x, y, values, selected, onApply, onClose }: { x: number; y: number; values: [string, number][]; selected?: Set<string>; onApply: (sel: Set<string> | null) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<Set<string>>(() => new Set(selected ?? values.map(([v]) => v)));
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [onClose]);
  const shown = values.filter(([v]) => !q || fold(v).includes(fold(q))).slice(0, 2000);
  const allShown = shown.every(([v]) => sel.has(v));
  const toggleAll = () => setSel((s) => { const n = new Set(s); for (const [v] of shown) { if (allShown) n.delete(v); else n.add(v); } return n; });
  return (
    <div className="dgrid-picker" ref={ref} style={{ left: x, top: Math.min(y, window.innerHeight - 380) }}>
      <input autoFocus className="input" placeholder="Tìm giá trị…" value={q} onChange={(e) => setQ(e.target.value)} />
      <label className="checkbox all"><input type="checkbox" checked={allShown} onChange={toggleAll} /> (Chọn tất cả{q ? ' kết quả tìm' : ''})</label>
      <div className="dgrid-picker-list">
        {shown.map(([v, n]) => (
          <label key={v} className="checkbox"><input type="checkbox" checked={sel.has(v)} onChange={() => setSel((s) => { const x2 = new Set(s); if (x2.has(v)) x2.delete(v); else x2.add(v); return x2; })} /> <span className="v">{v || '(Trống)'}</span><span className="muted n">{n}</span></label>
        ))}
        {values.length > shown.length && !q && <div className="muted" style={{ padding: 4 }}>… gõ để tìm thêm</div>}
      </div>
      <div className="dgrid-picker-foot">
        <button className="btn btn-sm" onClick={() => onApply(null)}>Bỏ lọc cột</button>
        <span className="spacer" />
        <button className="btn btn-sm" onClick={onClose}>Huỷ</button>
        <button className="btn btn-sm btn-primary" disabled={sel.size === 0} title={sel.size === 0 ? 'Chọn ít nhất một giá trị' : undefined} onClick={() => onApply(sel.size === values.length ? null : sel)}>Đồng ý</button>
      </div>
    </div>
  );
}
// [2026-12-11 11:54 PM Johnny Chu - Chu Hoàng Anh] UI-1-THANH-PHAN — R-BLOCK-1: nút bị chặn nói vì sao và cách gỡ (title theo đúng điều kiện chặn)
