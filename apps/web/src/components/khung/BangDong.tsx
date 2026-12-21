// [2026-12-05 kiennt] NT-MH-048 — BẢNG DÒNG dùng chung cho bảng nhỏ / bảng nhập liệu trong phiếu và hộp thoại (lịch trả, hoá đơn của phiếu, lịch sử,
//   kết quả nhập, ví dụ công thức…) — thay các bảng `<table className="bang-dong">` viết tay. Khai báo theo cột; tự có: tiêu đề tối đa 2 dòng
//   (căn trái khi xuống dòng), cột số căn phải, dòng Cộng, chữ khi trống, dòng nhập thêm ở cuối, khoá khi phiếu đang xem, cột chức năng dính phải.
//   Màu / kẻ / rê chuột theo quy tắc chung của table.bang-dong (styles/giao-dien-xanh.css + components/khung/khung.css) (đóng góp)
import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { haiDong } from './LocCot';

export interface CotDong<T> {
  key: string;
  /** Tiêu đề cột (chuỗi thì tự tách tối đa 2 dòng). */
  ten: ReactNode;
  /** Chú thích khi rê chuột lên tiêu đề. */
  title?: string;
  /** Cột số: căn phải. */
  so?: boolean;
  /** Bề rộng tối thiểu của cột. */
  rong?: number | string;
  /** Nội dung ô. */
  o: (dong: T, i: number) => ReactNode;
  /** Chú thích / lớp riêng của ô. */
  oTitle?: (dong: T) => string | undefined;
  oClass?: (dong: T) => string | undefined;
  /** Ô ở dòng Cộng (có ít nhất một cột khai `cong` thì bảng có dòng Cộng). */
  cong?: ReactNode;
  /** Ẩn cột. */
  an?: boolean;
}

export interface BangDongProps<T> {
  rows: T[];
  cot: CotDong<T>[];
  rowKey: (dong: T, i: number) => string;
  /** Lớp / chú thích của dòng (vd 'sel', 'mh-row-warn'). */
  rowClass?: (dong: T, i: number) => string | undefined;
  rowTitle?: (dong: T) => string | undefined;
  onRowClick?: (dong: T, i: number) => void;
  /** [2026-12-20 02:51 AM Võ Hoàng] PHASE-047 — SC-UI-4 lượt B: thêm onRowDoubleClick (nhấp đúp mở chi tiết), cộng thêm (đóng góp)
   *  Nhấp đúp vào dòng (vd mở chi tiết / sửa) — nút trong dòng tự chặn nổi bọt nếu cần. */
  onRowDoubleClick?: (dong: T, i: number) => void;
  /** Dòng nhóm: trả về nội dung thì dòng đó vẽ một ô trải hết bảng (tiêu đề nhóm), không vẽ các cột. */
  dongNhom?: (dong: T) => ReactNode | null | undefined;
  /** [2026-12-20 10:48 AM Võ Hoàng] PHASE-047 — SC-UI-4 lượt D: dòng phụ dưới mỗi dòng dữ liệu (vd khoản mục / thuế của dòng phiếu), cộng thêm (đóng góp)
   *  Trả về nội dung thì vẽ thêm một dòng `dong-phu` ngay dưới dòng đó, một ô trải hết bảng, chữ được xuống dòng; null = không vẽ. */
  dongPhu?: (dong: T, i: number) => ReactNode | null | undefined;
  /** Chữ khi chưa có dòng (không khai = không vẽ dòng trống). */
  trong?: ReactNode;
  /** Nhãn ô đầu dòng Cộng khi cột đầu không có `cong` (mặc định "Cộng"). */
  nhanCong?: ReactNode;
  /** Dòng thêm cuối thân bảng (vd dòng nhập hoá đơn mới) — tự viết <tr>. */
  dongThem?: ReactNode;
  /** Khoá mọi ô nhập (phiếu đang xem / đã huỷ) — chuỗi là lý do hiện khi rê chuột. */
  khoa?: boolean | string;
  /** Cột cuối (chức năng) dính phải khi cuộn ngang. */
  dinhCotCuoi?: boolean;
  /** Bảng trải hết khung (mặc định có). */
  day?: boolean;
  /** Bề rộng tối thiểu của bảng (bảng nhiều cột cuộn ngang). */
  rongToiThieu?: number | string;
  /** Lọc theo cột (useLocCot): phễu ở tiêu đề + hàng ô tìm dưới tiêu đề; cột nào lọc được do useLocCot quyết định theo `key`. */
  loc?: { ganPheu: (cot: string, n: ReactNode) => ReactNode; hangTim: (cacCot: [string, number][]) => ReactNode };
  className?: string;
  style?: CSSProperties;
}

const tieuDe = (ten: ReactNode) => {
  if (typeof ten !== 'string') return ten;
  const [d1, d2] = haiDong(ten);
  return <span className="th-chu">{d2 ? <>{d1} </> : null}<span className="th-dong-cuoi">{d2 || d1}</span></span>;
};

export function BangDong<T>({ rows, cot, rowKey, rowClass, rowTitle, onRowClick, onRowDoubleClick, dongNhom, dongPhu, trong, nhanCong = 'Cộng', dongThem, khoa, dinhCotCuoi, day = true, rongToiThieu, loc, className = '', style }: BangDongProps<T>) {
  const ds = cot.filter((c) => !c.an);
  const coCong = ds.some((c) => c.cong !== undefined);
  const bang = (
    <table className={`bang-dong${dinhCotCuoi ? ' dinh-cot-cuoi' : ''}`} style={{ ...(day ? { width: '100%' } : {}), ...(rongToiThieu !== undefined ? { minWidth: rongToiThieu } : {}) }}>
      <thead>
        <tr>{ds.map((c) => { const thuoc = { className: c.so ? 'num' : undefined, title: c.title, style: c.rong !== undefined ? { minWidth: c.rong } : undefined };
          // Có lọc: ganPheu tự tách 2 dòng + gắn phễu vào chữ cuối (cần chữ gốc trong <th>).
          const goc = <th {...thuoc}>{c.ten}</th>; const coPheu = loc?.ganPheu(c.key, goc);
          return coPheu && coPheu !== goc ? <Fragment key={c.key}>{coPheu}</Fragment> : <th key={c.key} {...thuoc}>{tieuDe(c.ten)}</th>; })}</tr>
        {loc?.hangTim(ds.map((c) => [c.key, 1]))}
      </thead>
      <tbody>
        {/* [2026-12-20 10:48 AM Võ Hoàng] PHASE-047 — SC-UI-4 lượt D: data-dong = vị trí dòng trong rows (dán từ Excel tìm dòng bắt đầu); dòng phụ ngay dưới dòng (đóng góp) */}
        {rows.map((r, i) => { const nhom = dongNhom?.(r); if (nhom != null) return <tr key={rowKey(r, i)} className="dong-nhom"><td colSpan={ds.length}>{nhom}</td></tr>;
          const phu = dongPhu?.(r, i);
          return (
          <Fragment key={rowKey(r, i)}>
          <tr data-dong={i} className={rowClass?.(r, i)} title={rowTitle?.(r)} onClick={onRowClick ? () => onRowClick(r, i) : undefined} onDoubleClick={onRowDoubleClick ? () => onRowDoubleClick(r, i) : undefined} style={onRowClick || onRowDoubleClick ? { cursor: 'pointer' } : undefined}>
            {ds.map((c) => <td key={c.key} className={[c.so ? 'num' : '', c.oClass?.(r) ?? ''].filter(Boolean).join(' ') || undefined} title={c.oTitle?.(r)}>{c.o(r, i)}</td>)}
          </tr>
          {phu != null && <tr className="dong-phu"><td colSpan={ds.length} style={{ whiteSpace: 'normal', height: 'auto' }}>{phu}</td></tr>}
          </Fragment>
        ); })}
        {!rows.length && trong !== undefined && <tr><td colSpan={ds.length} className="muted">{trong}</td></tr>}
        {dongThem}
      </tbody>
      {coCong && rows.length > 0 && <tfoot><tr>{ds.map((c, i) => <td key={c.key} className={c.so ? 'num' : undefined}>{c.cong !== undefined ? c.cong : i === 0 ? nhanCong : null}</td>)}</tr></tfoot>}
    </table>
  );
  const lop = `bang-dong-khung ${className}`.trim();
  return khoa
    ? <fieldset disabled className={lop} style={style} title={typeof khoa === 'string' ? khoa : 'Đang xem — bấm Sửa để chỉnh'}>{bang}</fieldset>
    : <div className={lop} style={style}>{bang}</div>;
}
