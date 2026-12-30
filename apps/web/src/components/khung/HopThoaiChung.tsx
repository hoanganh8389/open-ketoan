// [2026-12-02 03:55 PM kiennt] NT-MH-039 — khung hộp thoại chung: thanh nút một hàng (như danh sách MH11), bảng chung, chân hộp nút phụ trái – nút chính phải, không chữ giải thích (đóng góp)
// [2026-12-02 05:13 PM kiennt] NT-MH-039 — chuyển từ phân hệ Mua hàng ra components/khung để mọi màn dùng chung; thêm NutBang + useNutBang (cặp nút Xuất Excel / Thiết lập cột của bảng chung) (đóng góp)
/**
 * HỘP THOẠI CHUNG — dùng cho mọi phân hệ.
 *  - `thanh`: thanh nút một hàng ngay dưới tiêu đề (ô tìm `OTimNho`, ô lọc, nút; phần đẩy sang phải bọc trong `<span className="ct-toolbar-phai">`).
 *  - `children`: thân hộp — thường là một `DataGrid` kiểu gọn (`gon`) có phễu + hàng ô tìm theo cột.
 *  - `chanTrai`: nút phụ (Không theo đơn, Tích tất cả…); `chanPhai`: nút chính (Chọn / Thêm…) rồi Đóng.
 *  - `hep`: hộp nhỏ (câu hỏi, form ngắn) — rộng vừa chữ, không chiều cao tối thiểu.
 *  - `toanMan`: hộp lập / xem / sửa phiếu phủ toàn màn hình như phiếu MH11 (chừa thanh công cụ mép phải, thanh dưới).
 *  - `phieu`: thân là một phiếu dựng bằng DauPhieu (Thông tin phiếu · thẻ · thanh bảng · bảng dòng) — chỉ bảng dòng cuộn.
 *  - `xem`: mở ở chế độ xem (ô hiện như chữ), bấm Sửa mới sửa — như phiếu MH11.
 *  - `NutBieuTuong`: nút chỉ có biểu tượng, tên hiện khi rê chuột.
 *  - `NutBang` + `useNutBang`: hai nút Xuất Excel / Thiết lập cột nối với một `DataGrid` (exportRef / columnsRef).
 */
import { useRef, type ReactNode } from 'react';
import { FileSpreadsheet, Search, Settings } from 'lucide-react';
import { Modal, type useViewAgain } from '@/components/ui';
import { useInXuatMan } from '@/lib/auth';
import { useT } from '@bizcity/web-shell/i18n';
import { NutMenu } from './NutMenu';
import './khung.css';

// [2026-12-02 08:42 PM kiennt] NT-MH-039 — toanMan: hộp phiếu phủ toàn màn hình như phiếu MH11 (đóng góp)
// [2026-12-02 09:50 PM kiennt] NT-MH-039 — phieu: thân là một phiếu (KhungThongTin · PhanPhieu · ThanhBang · bảng dòng), chỉ bảng dòng tự cuộn (đóng góp)
// [2026-12-03 12:30 AM kiennt] NT-MH-040 — xem: mở ở chế độ xem, bấm Sửa mới sửa (truyền xuống Modal gốc: viewFirst / viewAgain / onEdit / viewActions) (đóng góp)
export function HopThoaiChung({ title, onClose, thanh, chanTrai, chanPhai, children, hep, toanMan, phieu, xem }: {
  title: ReactNode; onClose: () => void; thanh?: ReactNode; chanTrai?: ReactNode; chanPhai: ReactNode; children: ReactNode; /** Hộp nhỏ (mặc định rộng). */ hep?: boolean;
  /** Phủ toàn màn hình (lập / xem / sửa phiếu), như phiếu MH11. */ toanMan?: boolean;
  /** Thân là một phiếu (dựng bằng DauPhieu): xếp dọc, bảng dòng cuối (`.bang-dong-khung`) tự cuộn, thân không cuộn. */ phieu?: boolean;
  /** Chế độ xem trước, Sửa mới sửa: `viewFirst`, `viewAgain` (useViewAgain), `onEdit`, `viewActions` (nút ở chân khi đang xem). */
  xem?: { viewFirst?: boolean; viewAgain?: ReturnType<typeof useViewAgain>; onEdit?: () => void; viewActions?: ReactNode };
}) {
  return (
    <Modal wide={!hep} title={title} onClose={onClose} viewFirst={xem?.viewFirst} viewAgain={xem?.viewAgain} onEdit={xem?.onEdit} viewActions={xem?.viewActions} footer={<><span className="hop-chan-trai">{chanTrai}</span>{chanPhai}</>}>
      {thanh && <div className="full ct-toolbar hop-thanh">{thanh}</div>}
      <div className={`full hop-than${hep ? ' hop-nho' : ''}${toanMan ? ' hop-toan' : ''}${phieu ? ' hop-phieu' : ''}`}>{children}</div>
    </Modal>
  );
}

// [2026-12-14 05:29 PM Võ Hoàng] PHASE-047 S047-14 — a11y: tên ô tìm đặt trên <input> (aria-label ở <label> bọc ngoài không đặt tên cho ô), lấy theo gợi ý, mặc định "Tìm" (đóng góp)
/** Ô tìm nhỏ có biểu tượng kính lúp; `goiY` = chữ giữ chỗ ngắn (tìm theo gì). */
export function OTimNho({ value, onChange, onKeyDown, autoFocus, rong = 240, goiY }: { value: string; onChange: (v: string) => void; onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void; autoFocus?: boolean; rong?: number; goiY?: string }) {
  return (
    <label className="ct-tim" style={{ width: rong }}>
      <Search size={14} />
      <input className="input" type="search" aria-label={goiY || 'Tìm'} autoComplete="off" data-lpignore="true" autoFocus={autoFocus} placeholder={goiY} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown} />
    </label>
  );
}

/** Nút chỉ có biểu tượng; tên hiện khi rê chuột. */
// [2026-12-02 05:50 PM kiennt] NT-MH-039 — nút bị khoá ghi lý do (title) theo R-BLOCK-1 (đóng góp)
// [2026-12-02 09:30 PM kiennt] NT-MH-039 — `xemDuoc`: bấm được cả khi phiếu đang xem (data-view-ok), vd Xuất Excel bảng hàng (đóng góp)
export function NutBieuTuong({ ten, onClick, children, disabled, title, cot, xemDuoc, className = '' }: { ten: string; onClick: () => void; children: ReactNode; disabled?: boolean; /** Vì sao nút đang khoá (hiện khi rê chuột; chỉ dùng khi disabled). */ title?: string; /** Nút mở hộp chọn cột của DataGrid. */ cot?: boolean; /** Vẫn bấm được khi hộp thoại đang ở chế độ xem. */ xemDuoc?: boolean; className?: string }) {
  // [2026-12-30 08:29 AM Nguyễn Văn Thủy] VFER-D1 — nút thanh có chữ cạnh biểu tượng (nhìn là biết chức năng), không giấu chữ vào chú thích (đóng góp)
  return <button type="button" className={`btn btn-sm btn-icon nut-co-chu ${className}`.trim()} aria-label={ten} disabled={disabled} title={disabled ? (title ?? `${ten}: chưa dùng được lúc này`) : undefined} onClick={onClick} {...(cot ? { 'data-dgrid-cot': '' } : {})} {...(xemDuoc ? { 'data-view-ok': '' } : {})}>{children}<span className="nut-chu">{ten}</span></button>;
}

/** Hai ref nối nút với DataGrid: `<DataGrid exportRef={b.xuat} columnsRef={b.cot} />` + `<NutBang b={b} />`. */
export function useNutBang() {
  return { xuat: useRef<(() => void) | null>(null), cot: useRef<(() => void) | null>(null) };
}

/** Nút Xuất Excel + Thiết lập cột của một bảng chung (thường đặt cuối thanh nút, trong `ct-toolbar-phai`). */
export function NutBang({ b, xuat = true, cot = true }: { b: ReturnType<typeof useNutBang>; /** Ẩn nút Xuất Excel. */ xuat?: boolean; /** Ẩn nút Thiết lập cột. */ cot?: boolean }) {
  const { t } = useT();
  const { khoaXuat } = useInXuatMan(); // [2026-12-26 03:28 PM Nguyễn Văn Thủy] PHAN-QUYEN — nút theo mã print / export của màn đang mở (useInXuatMan) (đóng góp)
  return <>
    {/* [2026-12-30 09:42 AM Nguyễn Văn Thủy] VFER-D1 — chữ ngắn cho thoáng: Xuất ▾ (danh sách cách xuất, hiện có Excel) · Cột (đóng góp) */}
    {xuat && <NutMenu chu nhan={t('ketoan:action.export')} icon={<FileSpreadsheet size={16} />} khoa={khoaXuat} muc={[{ key: 'excel', label: t('grid.export'), onClick: () => b.xuat.current?.() }]} />}
    {cot && <NutBieuTuong ten={t('grid.columns')} cot onClick={() => b.cot.current?.()}><Settings size={16} /></NutBieuTuong>}
  </>;
}
