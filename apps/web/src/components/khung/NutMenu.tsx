// [2026-12-02 10:49 AM kiennt] NT-MH-039 — nút "Thêm ▾": bấm phần chữ lập loại phiếu của thẻ đang xem, bấm mũi tên chọn loại khác (đóng góp)
// [2026-12-02 05:13 PM kiennt] NT-MH-039 — chuyển từ phân hệ Mua hàng ra components/khung để mọi màn dùng chung (đóng góp)
// [2026-12-22 11:38 AM Võ Hoàng] S047-46 — chữ của Thêm ▾ và menu dòng qua t(); lựa chọn Thêm có `quyen` + `can` (không có quyền thì ẩn) (đóng góp)
/** Nút có menu: `NutThemChungTu` (Thêm ▾ tách đôi — `CreateMenu` của lõi), `ChucNangDong` (cột Chức năng của dòng: một việc chính + ▾ việc phụ — `RowActionMenu` của lõi), `NutMenu` (nút chữ / biểu tượng mở danh sách việc). */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import './khung.css';
import { ChevronDown, Plus } from 'lucide-react';
import { useT } from '@bizcity/web-shell/i18n';
import { CreateMenu, RowActionMenu, type ActionDef } from '@bizcity/web-shell/list-actions';

// [2026-12-29 04:45 PM Nguyễn Văn Thủy] THANH-NUT-CHUNG — `nut`: tên nút đã khai ở màn (src/screens), thanh tự lấy mã quyền (đóng góp)
export interface LuaChonThem { key: string; label: string; onClick: () => void; /** Quyền cần có để thấy lựa chọn này (hỏi qua `can` của thanh). */ quyen?: string; /** Tên nút đã khai ở màn (`create`, `update`…): thanh lấy mã quyền từ khai báo màn. */ nut?: string }

/**
 * Nút thêm chứng từ: phần chính lập `chinh` (loại phiếu của thẻ đang xem); không có `chinh` (thẻ Tất cả) thì phần chính mở danh sách.
 * Danh sách: các loại của thẻ đang xem đứng trước, rồi các loại khác. Lựa chọn có `quyen` mà `can` trả false thì ẩn; không còn gì thì không vẽ nút.
 * Vẽ bằng `CreateMenu` của lõi (G3, S047-46): bàn phím (mũi tên, Esc), không chạy hai lần; lớp `ct-them*` / `pbtn-menu` giữ nhìn MH11.
 */
// [2026-12-23 09:58 AM Võ Hoàng] S047-46 — Đợt 2: Thêm ▾ = CreateMenu của lõi 0.9.11 (lớp MH11 qua className / mainClass / caretClass / menuClass); `moSan` mở sẵn danh sách (test, xem trước) (đóng góp)
// [2026-12-29 07:50 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — thiếu quyền: nút Thêm / lựa chọn vẫn hiện, khoá kèm lý do (`lyDo`), không ẩn (đóng góp)
export function NutThemChungTu({ chinh, luaChon, can, lyDo, moSan }: { chinh?: LuaChonThem; luaChon: LuaChonThem[]; can?: (quyen: string) => boolean; /** Lý do khoá theo mã quyền. */ lyDo?: (quyen: string) => string | undefined; /** Mở sẵn danh sách loại (test / xem trước). */ moSan?: boolean }) {
  const { t } = useT();
  const def = (l: LuaChonThem, label = l.label): ActionDef => ({ id: `them:${l.key}`, label, permission: l.quyen, keepWhenDenied: true, deniedReason: l.quyen ? lyDo?.(l.quyen) : undefined, run: () => l.onClick() });
  const coChinh = !!chinh && (!chinh.quyen || !can || can(chinh.quyen));
  return (
    <CreateMenu
      primary={chinh && def(chinh, t('ketoan:toolbar.create_kind', { kind: chinh.label.toLowerCase() }))}
      options={luaChon.map((l) => def(l))} can={can} initialOpen={moSan}
      icon={<Plus size={14} />} label={` ${t('ketoan:action.add')}`} caret={<ChevronDown size={14} />}
      moreLabel={coChinh ? t('ketoan:toolbar.choose_other_kind') : t('ketoan:toolbar.choose_kind')}
      className="ct-them" mainClass="btn btn-sm ct-them-chinh" caretClass="btn btn-sm ct-them-mui" menuClass="pbtn-menu ct-them-menu"
    />
  );
}

// [2026-12-02 11:53 AM kiennt] NT-MH-039 — cột Chức năng: một thao tác chính (Xem / Sửa) + mũi tên mở các thao tác khác (In phiếu…) (đóng góp)
/** Ô Chức năng của một dòng: nút chính là chữ xanh; ▾ mở danh sách thao tác phụ (canh phải dưới ô). */
// [2026-12-04 kiennt] NT-MH-048 — `chinhMoMenu`: nút chính mở menu ▾ (vd Lập phiếu nhập khi đơn còn nhiều chi nhánh — chọn chi nhánh trong menu) (đóng góp)
// [2026-12-23 09:58 AM Võ Hoàng] S047-46 — Đợt 2: vẽ bằng RowActionMenu của lõi 0.9.11 (nút chính, nội dung thêm, neo phải, giữ mở khi bấm trong nút In / hộp mẫu in, đóng khi in xong / cuộn); Esc đóng menu qua sự kiện chung (đóng góp)
export function ChucNangDong({ chinh, onChinh, phu, chinhMoMenu, moSan }: { chinh: string; onChinh?: () => void; /** Thao tác phụ ở mũi tên ▾ (không khai = không mũi tên). */ phu?: ReactNode; /** Bấm nút chính cũng mở menu thao tác phụ. */ chinhMoMenu?: boolean; /** Mở sẵn menu (test / xem trước). */ moSan?: boolean }) {
  const { t } = useT();
  useEffect(nghePhimDongMenu, []);
  return (
    <RowActionMenu<void> row={undefined} actions={[]} primary={{ id: 'chinh', label: chinh, run: () => onChinh?.() }} primaryOpensMenu={chinhMoMenu}
      label={t('ketoan:toolbar.more_actions')} trigger={<ChevronDown size={15} />} initialOpen={moSan}
      className="ct-chuc-nang" primaryClass="ct-xem" buttonClass="ct-xem-mui" menuClass="ct-dong-menu"
      anchor="end" stayOpenWithin=".pbtn, .pbtn-menu" closeOn={DONG_MENU_DONG} closeOnScroll>
      {phu}
    </RowActionMenu>
  );
}

/** Sự kiện đóng menu dòng: Esc ở bất kỳ đâu (việc phụ của màn không phải mục của lõi nên tiêu điểm không vào menu), in xong (`pbtn:xong`). */
const DONG_MENU_DONG = 'ct-dong:dong';
let soMenuDong = 0;
const phatDong = () => window.dispatchEvent(new Event(DONG_MENU_DONG));
const phimDong = (e: KeyboardEvent) => { if (e.key === 'Escape') phatDong(); };
/** Một bộ nghe chung cho mọi ô Chức năng đang gắn (không gắn một bộ mỗi dòng). */
function nghePhimDongMenu() {
  if (soMenuDong++ === 0) { document.addEventListener('keydown', phimDong); window.addEventListener('pbtn:xong', phatDong); }
  return () => { if (--soMenuDong === 0) { document.removeEventListener('keydown', phimDong); window.removeEventListener('pbtn:xong', phatDong); } };
}

// [2026-12-02 02:58 PM kiennt] NT-MH-039 — nút gom các cách lấy hàng của bảng hàng thành một menu (Lấy từ hợp đồng, Điền mặt hàng của NCC, Chép từ phiếu…, Quà ngoài chương trình) (đóng góp)
export interface MucMenu { key: string; label: string; title?: string; onClick: (nut?: DOMRect) => void }
// [2026-12-02 03:04 PM kiennt] NT-MH-039 — icon: nút chỉ có biểu tượng (tên hiện khi rê chuột, data-tip), canh phải; mục menu nhận vị trí nút (đóng góp)
// [2026-12-30 09:42 AM Nguyễn Văn Thủy] VFER-D1 — chu: nút thanh có biểu tượng + chữ ngắn + mũi tên nhỏ (Nhập ▾, Xuất ▾); khoa: khoá kèm lý do (đóng góp)
export function NutMenu({ nhan, muc, icon, chu, khoa }: { nhan: string; muc: MucMenu[]; icon?: ReactNode; chu?: boolean; khoa?: string }) {
  const [mo, setMo] = useState(false);
  const [at, setAt] = useState<{ top: number; left?: number; right?: number }>({ top: 0, left: 0 });
  const ref = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!mo) return;
    const dong = (e: MouseEvent) => { const t = e.target as Node; if (!ref.current?.contains(t) && !menuRef.current?.contains(t)) setMo(false); };
    const phim = (e: KeyboardEvent) => { if (e.key === 'Escape') setMo(false); };
    document.addEventListener('mousedown', dong);
    document.addEventListener('keydown', phim);
    return () => { document.removeEventListener('mousedown', dong); document.removeEventListener('keydown', phim); };
  }, [mo]);
  // [2026-12-03 07:40 PM kiennt] NT-MH-048 — nút ở cuối bảng (thanh nút dưới bảng hàng): thiếu chỗ phía dưới thì menu mở lên trên nút (đóng góp)
  useLayoutEffect(() => {
    if (!mo || !menuRef.current || !ref.current) return;
    const h = menuRef.current.offsetHeight; const r = ref.current.getBoundingClientRect();
    if (r.bottom + 4 + h > window.innerHeight - 8 && r.top - 4 - h > 8) setAt((x) => (x.top === r.top - 4 - h ? x : { ...x, top: r.top - 4 - h }));
  }, [mo, at]);
  if (!muc.length) return null;
  return (
    <>
      <button ref={ref} type="button" className={chu ? 'btn btn-sm btn-icon nut-co-chu nut-co-mui' : `btn btn-sm${icon ? ' btn-icon nut-icon' : ''}`} data-view-ok aria-expanded={mo} aria-label={nhan} data-tip={icon && !chu ? nhan : undefined} disabled={!!khoa} title={khoa}
        onClick={() => { const r = ref.current?.getBoundingClientRect(); if (r) setAt(icon && !chu ? { top: r.bottom + 4, right: window.innerWidth - r.right } : { top: r.bottom + 4, left: r.left }); setMo((v) => !v); }}>
        {chu ? <>{icon}<span className="nut-chu">{nhan}</span><ChevronDown size={12} className="nut-mui" /></> : icon ?? <>{nhan} <ChevronDown size={13} /></>}
      </button>
      {mo && createPortal(
        <div ref={menuRef} className="pbtn-menu" role="menu" style={at}>
          {muc.map((m) => <button key={m.key} type="button" role="menuitem" title={m.title} onClick={() => { setMo(false); m.onClick(ref.current?.getBoundingClientRect()); }}>{m.label}</button>)}
        </div>,
        document.body,
      )}
    </>
  );
}
