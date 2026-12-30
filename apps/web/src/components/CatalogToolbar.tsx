/**
 * Thanh nút chung của màn danh mục: Thêm · Sửa · Xoá · Nạp · Xuất.
 * Phím tắt (chỉ khi màn đang hiện): Ctrl+N / Ctrl+Insert thêm, Ctrl+E sửa, Ctrl+Delete xoá, F5 nạp lại, Ctrl+F8 xuất Excel.
 * Sửa / Xoá làm trên dòng đang chọn của bảng; bấm đúp một dòng cũng là Sửa.
 * Bố cục danh mục (`phai` hoặc có `left`): nút chức năng bên trái, `left` (vd chọn kiểu xem, lọc) dồn sang lề phải, nút cao 28px;
 *   [2026-11-18 01:40 PM kiennt] NT-DM-006 — đảo: nút chức năng sang trái, phần chọn kiểu xem / lọc sang phải; thêm nút Nhân bản (onCopy) (đóng góp)
 * không có nút Sửa — bấm đúp dòng mở hộp thoại chi tiết, sửa ở đó (Ctrl+E vẫn dùng được); nút In màn đang xem đứng cạnh Xuất
 * (nút In ở tiêu đề trang tự ẩn).
 */
import { NutTao, type NutTaoMuc } from './NutTao';
import { useEffect, useRef, useState } from 'react';
import { Copy, FileSpreadsheet, Pencil, Plus, Printer, RefreshCw } from 'lucide-react';
import { useInXuatMan } from '@/lib/auth';
import { openNextInEdit } from '@/components/ui';
import { ThungRacDanhMuc } from '@/components/ThungRacDanhMuc';
import { useT } from '@bizcity/web-shell/i18n';

export function CatalogToolbar({ onAdd, addMenu, onCopy, onEdit, onDelete, onRefresh, onExport, canWrite, hasSelection, busy, extra, left, phai, trash }: {
  onAdd?: () => void;
  /** [2026-12-08 09:30 AM Nguyễn Văn Thủy] DM — mũi tên ▾ liền nút Thêm: chọn kiểu thêm khác (bấm thẳng nút vẫn như cũ) (đóng góp) */
  addMenu?: NutTaoMuc[];
  /** Nhân bản: mở form Thêm điền sẵn thông tin dòng đang chọn (mã để trống). */
  onCopy?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  /** Nạp lại: trả về Promise (ví dụ q.refetch()) thì nút quay đến khi xong và báo giờ nạp. */
  onRefresh?: () => unknown;
  onExport?: () => void;
  canWrite: boolean;
  hasSelection: boolean;
  busy?: boolean;
  extra?: React.ReactNode;
  left?: React.ReactNode;
  /** Bố cục danh mục (nút chức năng bên trái, `left` dồn sang phải) dù không có `left`. */
  phai?: boolean;
  /** [2026-11-17 Nguyễn Văn Thủy] Xoá / Thùng rác / Xoá hết chung (catalog-trash) (đóng góp) */
  trash?: { catalog: string; title: string; sel?: { key: string; label?: string } | null };
}) {
  // [2026-12-15 02:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-25: chữ trơn qua t() (máy đổi bằng i18n-convert; chữ vi không đổi)
  const { t } = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(false);
  const [loadedAt, setLoadedAt] = useState<string | null>(null);
  const refresh = async () => {
    if (!onRefresh || loading) return;
    setLoading(true);
    try { await onRefresh(); setLoadedAt(new Date().toLocaleTimeString('vi-VN')); } finally { setLoading(false); }
  };
  const handlers = useRef({ onAdd, onEdit, onDelete, onRefresh: onRefresh ? () => void refresh() : undefined, onExport, canWrite, hasSelection });
  handlers.current = { onAdd, onEdit, onDelete, onRefresh: onRefresh ? () => void refresh() : undefined, onExport, canWrite, hasSelection };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!ref.current || ref.current.offsetParent === null) return; // thẻ đang ẩn
      if (document.querySelector('.modal-mask')) return; // đang mở form
      const h = handlers.current;
      const run = (fn?: () => void, ok = true) => { if (fn && ok) { e.preventDefault(); fn(); } };
      if (e.key === 'F5' && !e.ctrlKey) return run(h.onRefresh);
      if (!e.ctrlKey) return;
      if (e.key === 'n' || e.key === 'N' || e.key === 'Insert') return run(h.onAdd, h.canWrite);
      if (e.key === 'e' || e.key === 'E') return run(h.onEdit && (() => { openNextInEdit(); h.onEdit?.(); }), h.canWrite && h.hasSelection);
      // [2026-11-12 Nguyễn Văn Thủy] tạm không cho xoá ở danh mục (đóng góp)
      if (e.key === 'Delete') return;
      if (e.key === 'F8') return run(h.onExport);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  const danhMuc = Boolean(left || phai);
  const { khoaIn, khoaXuat } = useInXuatMan(); // [2026-12-26 03:28 PM Nguyễn Văn Thủy] PHAN-QUYEN — nút theo mã print / export của màn đang mở (useInXuatMan) (đóng góp)
  return (
    <div className={`catalog-toolbar${danhMuc ? ' canh-phai' : ''}`} ref={ref}>
      {/* [2026-11-18 01:40 PM kiennt] NT-DM-006 — nút chức năng bên trái; `left` (kiểu xem / lọc) sang lề phải ở cuối thanh (đóng góp) */}
      {onAdd && <NutTao disabled={!canWrite} onClick={onAdd} title={canWrite ? "Thêm (Ctrl+N)" : t('bang:khoa.view_only')} {...(addMenu?.length && canWrite ? { menu: addMenu } : {})}>{t('ketoan:action.add')}</NutTao>}
      {onCopy && <button className="btn btn-sm" disabled={!hasSelection || !canWrite} onClick={onCopy} title={!canWrite ? t('bang:khoa.view_only') : hasSelection ? 'Nhân bản: thêm mục mới chép thông tin dòng đang chọn (mã để trống)' : 'Chọn một dòng trên bảng để nhân bản'}><Copy size={14} /> Nhân bản</button>}
      {/* [2026-11-17 kiennt] màn danh mục không có nút Sửa trên thanh: bấm đúp dòng → hộp thoại → Sửa (đóng góp) */}
      {onEdit && !danhMuc && <button className="btn btn-sm" disabled={!canWrite || !hasSelection} onClick={() => { openNextInEdit(); onEdit(); }} title="Sửa dòng đang chọn (Ctrl+E) — mở thẳng chế độ sửa; bấm đúp dòng để xem"><Pencil size={14} /> Sửa</button>}
      {onRefresh && <button className="btn btn-sm btn-nap" disabled={loading} onClick={() => void refresh()} title="Làm mới dữ liệu từ máy chủ (F5)"><RefreshCw size={14} className={loading ? 'spin' : undefined} /> {loading ? 'Đang làm mới…' : 'Làm mới'}</button>}
      {onExport && <button className="btn btn-sm" disabled={!!khoaXuat} onClick={onExport} title={khoaXuat ?? "Xuất Excel (Ctrl+F8)"}><FileSpreadsheet size={14} /> Xuất</button>}
      {/* [2026-12-07 08:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8 (16): nút In (in màn / danh sách đang xem) luôn có, cả thanh không theo bố cục danh mục — sau Xuất như DM12;
          lớp nut-in-thanh: tiêu đề trang ẩn nút In trùng (theme.css). In theo mẫu (In phiếu ▾) do màn truyền ở `extra` (đóng góp) */}
      <button className="btn btn-sm nut-in-thanh" disabled={!!khoaIn} onClick={() => window.print()} title={khoaIn ?? "In màn hình đang xem"}><Printer size={14} /> In</button>
      {trash && <ThungRacDanhMuc catalog={trash.catalog} title={trash.title} sel={trash.sel} />}
      {/* [2026-11-16 kiennt] màn danh mục không hiện dòng "Đã nạp lúc…" — nút Nạp quay khi đang nạp là đủ (đóng góp) */}
      {loadedAt && !loading && !danhMuc && <span className="refresh-note">Đã nạp lúc {loadedAt}</span>}
      {extra}
      {danhMuc && left && <><span className="spacer" />{left}</>}
    </div>
  );
}
