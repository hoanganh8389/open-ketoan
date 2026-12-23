// [2026-12-02 10:49 AM kiennt] NT-MH-039 — nút "Thêm ▾": bấm phần chữ lập loại phiếu của thẻ đang xem, bấm mũi tên chọn loại khác (đóng góp)
// [2026-12-02 05:13 PM kiennt] NT-MH-039 — chuyển từ phân hệ Mua hàng ra components/khung để mọi màn dùng chung (đóng góp)
// [2026-12-22 11:38 AM Võ Hoàng] S047-46 — chữ của Thêm ▾ và menu dòng qua t(); lựa chọn Thêm có `quyen` + `can` (không có quyền thì ẩn) (đóng góp)
/** Nút có menu: `NutThemChungTu` (Thêm ▾ tách đôi), `ChucNangDong` (cột Chức năng của dòng: một việc chính + ▾ việc phụ), `NutMenu` (nút chữ / biểu tượng mở danh sách việc). */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import './khung.css';
import { ChevronDown, Plus } from 'lucide-react';
import { useT } from '@bizcity/web-shell/i18n';

export interface LuaChonThem { key: string; label: string; onClick: () => void; /** Quyền cần có để thấy lựa chọn này (hỏi qua `can` của thanh). */ quyen?: string }

/**
 * Nút thêm chứng từ: phần chính lập `chinh` (loại phiếu của thẻ đang xem); không có `chinh` (thẻ Tất cả) thì phần chính mở danh sách.
 * Danh sách: các loại của thẻ đang xem đứng trước, rồi các loại khác. Lựa chọn có `quyen` mà `can` trả false thì ẩn; không còn gì thì không vẽ nút.
 */
export function NutThemChungTu({ chinh: chinhKhai, luaChon: dsKhai, can }: { chinh?: LuaChonThem; luaChon: LuaChonThem[]; can?: (quyen: string) => boolean }) {
  const { t } = useT();
  const duoc = (l: LuaChonThem) => !l.quyen || !can || can(l.quyen);
  const chinh = chinhKhai && duoc(chinhKhai) ? chinhKhai : undefined;
  const luaChon = dsKhai.filter(duoc);
  const [mo, setMo] = useState(false);
  const [at, setAt] = useState({ top: 0, left: 0 });
  const ref = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // [2026-12-02 11:46 AM kiennt] NT-MH-039 — nút Thêm đứng ngoài cùng trái: danh sách mở canh trái (đóng góp)
  const bat = () => { const r = ref.current?.getBoundingClientRect(); if (r) setAt({ top: r.bottom + 4, left: r.left }); setMo((v) => !v); };
  useEffect(() => {
    if (!mo) return;
    const dong = (e: MouseEvent) => { const t = e.target as Node; if (!ref.current?.contains(t) && !menuRef.current?.contains(t)) setMo(false); };
    const phim = (e: KeyboardEvent) => { if (e.key === 'Escape') setMo(false); };
    document.addEventListener('mousedown', dong);
    document.addEventListener('keydown', phim);
    return () => { document.removeEventListener('mousedown', dong); document.removeEventListener('keydown', phim); };
  }, [mo]);
  if (!chinh && !luaChon.length && (chinhKhai || dsKhai.length)) return null;
  return (
    <span className="ct-them" ref={ref}>
      <button type="button" className="btn btn-sm ct-them-chinh" onClick={() => (chinh ? chinh.onClick() : bat())} title={chinh ? t('ketoan:toolbar.create_kind', { kind: chinh.label.toLowerCase() }) : t('ketoan:toolbar.choose_kind')}>
        <Plus size={14} /> {t('ketoan:action.add')}
      </button>
      {/* [2026-12-02 06:18 PM kiennt] NT-MH-039 — không có lựa chọn phụ (vd Thêm hợp đồng): chỉ một nút, không mũi tên (đóng góp) */}
      {luaChon.length > 0 && <button type="button" className="btn btn-sm ct-them-mui" onClick={bat} aria-expanded={mo} aria-label={t('ketoan:toolbar.choose_other_kind')} title={t('ketoan:toolbar.choose_other_kind')}><ChevronDown size={14} /></button>}
      {mo && createPortal(
        <div ref={menuRef} className="pbtn-menu ct-them-menu" role="menu" style={{ top: at.top, left: at.left }}>
          {luaChon.map((l) => <button key={l.key} type="button" role="menuitem" onClick={() => { setMo(false); l.onClick(); }}>{l.label}</button>)}
        </div>,
        document.body,
      )}
    </span>
  );
}

// [2026-12-02 11:53 AM kiennt] NT-MH-039 — cột Chức năng: một thao tác chính (Xem / Sửa) + mũi tên mở các thao tác khác (In phiếu…) (đóng góp)
/** Ô Chức năng của một dòng: nút chính là chữ xanh; ▾ mở danh sách thao tác phụ (canh phải dưới ô). */
// [2026-12-04 kiennt] NT-MH-048 — `chinhMoMenu`: nút chính mở menu ▾ (vd Lập phiếu nhập khi đơn còn nhiều chi nhánh — chọn chi nhánh trong menu) (đóng góp)
export function ChucNangDong({ chinh, onChinh, phu, chinhMoMenu }: { chinh: string; onChinh?: () => void; /** Thao tác phụ ở mũi tên ▾ (không khai = không mũi tên). */ phu?: ReactNode; /** Bấm nút chính cũng mở menu thao tác phụ. */ chinhMoMenu?: boolean }) {
  const { t } = useT();
  const [mo, setMo] = useState(false);
  const [at, setAt] = useState({ top: 0, right: 0 });
  const ref = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!mo) return;
    const dong = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      // Hộp chọn mẫu in (của nút In bên trong) gắn vào body: bấm trong đó không đóng.
      if (ref.current?.contains(t) || menuRef.current?.contains(t) || t.closest?.('.pbtn-menu')) return;
      setMo(false);
    };
    const phim = (e: KeyboardEvent) => { if (e.key === 'Escape') setMo(false); };
    const cuon = () => setMo(false);
    // [2026-12-14 11:00 AM Nguyễn Văn Thủy] UXMH — nút In trong menu dòng: menu giữ mở đến khi in xong (đóng sớm thì nút In bị gỡ, không in được) (đóng góp)
    const inXong = () => setMo(false);
    window.addEventListener("pbtn:xong", inXong);
    document.addEventListener('mousedown', dong);
    document.addEventListener('keydown', phim);
    window.addEventListener('scroll', cuon, true);
    return () => { document.removeEventListener('mousedown', dong); document.removeEventListener('keydown', phim); window.removeEventListener('scroll', cuon, true); window.removeEventListener("pbtn:xong", inXong); };
  }, [mo]);
  const bat = () => { const r = ref.current?.getBoundingClientRect(); if (r) setAt({ top: r.bottom + 4, right: window.innerWidth - r.right }); setMo((v) => !v); };
  const khac = t('ketoan:toolbar.more_actions');
  return (
    <span className="ct-chuc-nang" ref={ref} onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      <button type="button" className="ct-xem" onClick={chinhMoMenu ? bat : onChinh} aria-expanded={chinhMoMenu ? mo : undefined}>{chinh}</button>
      {/* [2026-12-02 06:41 PM kiennt] NT-MH-039 — không có thao tác phụ: chỉ thao tác chính, không mũi tên (đóng góp) */}
      {phu ? <button type="button" className="ct-xem-mui" onClick={bat} aria-expanded={mo} aria-label={khac} title={khac}><ChevronDown size={15} /></button> : null}
      {mo && createPortal(
        <div ref={menuRef} className="ct-dong-menu" role="menu" style={{ top: at.top, right: at.right }} onClick={(e) => { if ((e.target as HTMLElement).closest('button') && !(e.target as HTMLElement).closest('.pbtn, .pbtn-menu')) setTimeout(() => setMo(false), 0); }}>{phu}</div>,
        document.body,
      )}
    </span>
  );
}

// [2026-12-02 02:58 PM kiennt] NT-MH-039 — nút gom các cách lấy hàng của bảng hàng thành một menu (Lấy từ hợp đồng, Điền mặt hàng của NCC, Chép từ phiếu…, Quà ngoài chương trình) (đóng góp)
export interface MucMenu { key: string; label: string; title?: string; onClick: (nut?: DOMRect) => void }
// [2026-12-02 03:04 PM kiennt] NT-MH-039 — icon: nút chỉ có biểu tượng (tên hiện khi rê chuột, data-tip), canh phải; mục menu nhận vị trí nút (đóng góp)
export function NutMenu({ nhan, muc, icon }: { nhan: string; muc: MucMenu[]; icon?: ReactNode }) {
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
      <button ref={ref} type="button" className={`btn btn-sm${icon ? ' btn-icon nut-icon' : ''}`} data-view-ok aria-expanded={mo} aria-label={nhan} data-tip={icon ? nhan : undefined}
        onClick={() => { const r = ref.current?.getBoundingClientRect(); if (r) setAt(icon ? { top: r.bottom + 4, right: window.innerWidth - r.right } : { top: r.bottom + 4, left: r.left }); setMo((v) => !v); }}>
        {icon ?? <>{nhan} <ChevronDown size={13} /></>}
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
