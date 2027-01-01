// [2026-12-22 07:39 PM Võ Hoàng] S047-49 — khung chứng từ chung theo bố cục MH11 (lớp cx-* / uxc-* của chuan.css làm chuẩn); tên các phần theo document-kit của lõi để lát 5 thay ruột mà màn không đổi (đóng góp)
/**
 * KHUNG CHỨNG TỪ CHUNG — một bố cục cho mọi chứng từ hàng hoá / tiền, lấy markup và lớp `cx-*` / `uxc-*` của MH11 (phiếu mua hàng,
 * `apps/web/src/styles/chuan.css`) làm chuẩn. Mỗi loại chứng từ khai phần của mình (thẻ, cột ô, cột lưới, tuỳ chọn); khung chỉ xếp chỗ,
 * KHÔNG đọc / ghi dữ liệu, không tính tiền, không tự suy chuyển trạng thái (nút ở chân do màn truyền theo trạng thái máy chủ).
 *
 *   ┌ tiêu đề: tên + số + nhãn trạng thái · ô riêng (vd nút Chi nhánh) · ? Hướng dẫn · thu nhỏ · đóng
 *   ├ hàng tuỳ chọn (ChungTuOptions): Chưa thu / Thu ngay · Kiêm phiếu xuất · Lập kèm hoá đơn …
 *   ├ thẻ trên (ChungTuTabs kieu="tren")
 *   ├ đầu chứng từ (ChungTuHeader): ba cột ô (ChungTuFieldGroup cot=1|2|3) + cột phải + tổng tiền chữ lớn
 *   ├ thẻ dưới (ChungTuTabs kieu="duoi", phải: nút Trợ lý…) → lưới dòng (màn tự vẽ)
 *   ├ dưới lưới (ChungTuDuoiLuoi): trái nút / khối phụ, phải ChungTuSummary
 *   └ chân: `ChanChungTu` (màn truyền vào `footer`)
 *
 * Tên theo `document-kit` của @bizcity/web-shell (lát 5 của S047-49 thay ruột sang lõi, chữ ký ở đây giữ nguyên):
 *   KhungChungTu ≈ khung làm việc · ChungTuHeader ≈ DocumentHeader · ChungTuFieldGroup ≈ FieldGroup · ChungTuTabs ≈ DocumentTabs
 *   ChungTuSummary ≈ DocumentSummary · footer (ChanChungTu) ≈ DocumentActionBar. AttachmentPanel: chưa hiện (NT-BH-136 mục 3).
 * [2027-01-01 09:55 AM Võ Hoàng] S047-49 — lát 5 (lõi 0.9.18): chân (`ChanChungTu`) giải lệnh bằng mô hình lệnh của lõi (`ActionDef` + `resolveActions`,
 *   bộ não của DocumentActionBar); dòng tổng (`DongTong`) theo khuôn `SummaryLine` của document-kit. Phần vẽ (DocumentHeader / FieldGroup / DocumentTabs /
 *   DocumentSummary / DocumentActionBar) chưa thay được: lõi vẽ DOM riêng (`header.bz-doc-head`, `fieldset.bz-doc-group`, thẻ giữ khung thẻ, `dl`, `footer.bz-doc-actions`)
 *   không có chỗ cắm lớp / cách vẽ, nên thay là đổi DOM của MH11 — đề xuất chỗ cắm ở lõi, chưa vá lõi (đóng góp)
 *
 * Trợ lý: gắn vào thanh mép phải như MH11 (`useOGanThem`, NT-MH-052). `side` (cột Trợ lý trong thân) chỉ còn cho lớp chuyển
 * `KhungPhieu` / `DocSheet` của module — DOM giữ y như trước để màn module không đổi.
 * Vỏ (`KhungChungTuVo` + `ChungTuThan` + `ChungTuChan` + `ChungTuNutDau`): chỉ dựng DOM của khung, không giữ trạng thái. `KhungChungTu`
 * dựng trên vỏ (phiếu bán BH10 / BH11, lớp chuyển KhungPhieu); MH11 (phiếu mua) dùng thẳng vỏ vì tự giữ thu nhỏ / kiểm lỗi / phím tắt riêng.
 * `vungViec`: chỗ gắn tuỳ chọn cho bàn làm việc của chứng từ (WorkspaceDesk / WorkQueue / ClosingCard của lane 3) — không truyền thì không vẽ gì.
 * Cột tài khoản trên dòng: `useHienTaiKhoan` + `OTaiKhoan` — CHỈ HIỂN THỊ số tài khoản từ bút toán Kernel đã ghi, không có ô sửa
 * (luật bốn câu: không viết số tài khoản trong mã, phân hệ không tự định khoản).
 */
import { forwardRef, useEffect, useRef, useState, type CSSProperties, type HTMLAttributes, type MouseEventHandler, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { DockScope, MinimizeButton, useDockWindow } from '@/layout/WindowDock';
import { useOGanThem, moOGanThem } from '@/layout/rail/oGanThem';
import { useKiemLoi } from '@/components/useKiemLoi';
import { HelpDrawer } from '@/components/HelpDrawer';
import { modalHelpKey } from '@/components/ui';
import { useT } from '@bizcity/web-shell/i18n';
import { num } from '@/lib/format';
import type { SummaryLine } from '@bizcity/web-shell/document-kit';
import '../phieu-hang/khung-phieu.css';
import './khung-chung-tu.css';

const TRO_LY_AN = 'ph.tro-ly.an';
const khongLam = () => undefined;

/** Trợ lý của chứng từ, gắn ở thanh mép phải (như MH11). */
export interface TroLyChungTu {
  /** Khoá ô gắn thêm — một chứng từ một khoá (vd `ph:<id>`). */
  id: string;
  content: ReactNode;
  /** Số mục kiểm tra / cảnh báo hiện trên nút. */
  so?: number;
  tone?: 'bad' | 'warn' | 'info';
}

/** Mở Trợ lý của chứng từ (nút robot ở thẻ dưới). */
export function moTroLy(id: string) { moOGanThem(id); }

function TroLyRail({ o, an }: { o: TroLyChungTu; an: boolean }) {
  const { t } = useT();
  const cho = useOGanThem(an ? null : { id: o.id, nhan: t('chungtu:tro_ly'), huy: o.so ? { text: String(o.so), tone: o.tone ?? 'info' } : null });
  return cho ? createPortal(<aside className="mh-side mh-side-rail kcc-tro-ly">{o.content}</aside>, cho) : null;
}

export function KhungChungTu({ title, badges, dauPhai, totalLabel, total, helpKey, viewing = false, readOnly = false, onEdit = khongLam, onClose, sideTitle, side, troLy, tuyChon, vungViec, footNote, footer, keys, lyDo, children, giu, className, onLuu }: {
  /** Giữ chứng từ đang mở qua tải lại trang / mất điện (bản nháp ở máy — xem WindowDock). */
  giu?: { key: string; kind: string; draft: () => unknown };
  /** Tên chứng từ + số (chữ của tiêu đề, cũng là tên ô ở thanh thu nhỏ). */
  title: string;
  badges?: ReactNode;
  /** Ô riêng ở tiêu đề, trước nút Hướng dẫn (vd nút Chi nhánh như MH11). */
  dauPhai?: ReactNode;
  /** Tổng ở tiêu đề — chỉ lớp chuyển KhungPhieu dùng (khung mới đặt tổng trong ChungTuHeader). */
  totalLabel?: string;
  total?: number;
  helpKey?: string;
  viewing?: boolean;
  readOnly?: boolean;
  onEdit?: () => void;
  onClose: () => void;
  /** Cột Trợ lý trong thân (lớp chuyển KhungPhieu / DocSheet). Khung mới dùng `troLy`. */
  sideTitle?: string;
  side?: ReactNode;
  troLy?: TroLyChungTu;
  /** Hàng tuỳ chọn ngay dưới tiêu đề (ChungTuOptions). */
  tuyChon?: ReactNode;
  /** [2026-12-23 11:00 AM Võ Hoàng] S047-49 — H4: chỗ gắn bàn làm việc của chứng từ (xem KhungChungTuVo); không truyền = không vẽ (đóng góp) */
  vungViec?: ReactNode;
  footNote?: ReactNode;
  /** Chân: nút (lớp chuyển) hoặc hàm nhận lời báo lỗi tại ô → `ChanChungTu`. */
  footer: ReactNode | ((banner: ReactNode) => ReactNode);
  keys?: string;
  lyDo?: () => string | null | undefined;
  /** Lớp thêm cho hộp ngoài (vd `kcc-sheet` của khung mới). */
  className?: string;
  /** [2026-12-22 07:51 PM Võ Hoàng] S047-49 — Ctrl+S khi chân không có nút chính (vd chưa có quyền ghi sổ): gọi hàm lưu này (đóng góp) */
  onLuu?: () => void;
  children: ReactNode;
}) {
  const { t } = useT();
  const nhanTroLy = sideTitle ?? t('chungtu:tro_ly_ngan');
  const [help, setHelp] = useState(false);
  const [anTroLy, setAnTroLy] = useState(() => { try { return localStorage.getItem(TRO_LY_AN) === '1'; } catch { return false; } }); // nuot-loi: trình duyệt chặn bộ nhớ — mở cột Trợ lý như mặc định
  const doiTroLy = (an: boolean) => { setAnTroLy(an); try { localStorage.setItem(TRO_LY_AN, an ? '1' : '0'); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ (chế độ riêng tư / đầy) — chỉ mất phần ghi nhớ giao diện */ } };
  const locked = viewing || readOnly;
  const coTroLy = side !== undefined && side !== null && side !== false;
  const kl = useKiemLoi(locked, { lyDo });
  const dock = useDockWindow(onClose, false, giu?.key, giu && { kind: giu.kind, draft: giu.draft });
  const sheet = useRef<HTMLDivElement>(null);
  // Chứng từ nằm ở thẻ đang chạy ngầm (đã chuyển sang thẻ khác) thì gỡ nút Trợ lý khỏi mép phải — như MH11 (TROLY).
  const [khuat, setKhuat] = useState(false);
  useEffect(() => {
    const el = sheet.current;
    if (!troLy || !el || typeof ResizeObserver === 'undefined') return undefined;
    const xem = () => setKhuat(el.getClientRects().length === 0); xem();
    const ro = new ResizeObserver(xem); ro.observe(el); return () => ro.disconnect();
  }, [Boolean(troLy)]); // eslint-disable-line react-hooks/exhaustive-deps

  // Phím tắt như khung hộp thoại chung: chỉ khung đang ở trên cùng (không thu nhỏ, không bị hộp thoại khác che) nhận phím.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (help || sheet.current !== [...document.querySelectorAll('.modal-mask:not(.is-min), .mh-sheet:not(.is-min)')].pop()) return;
      if (e.key === 'Escape') onClose();
      else if (!locked && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        const btn = sheet.current?.querySelector<HTMLButtonElement>('.mh-sheet-foot .btn-primary:not(:disabled)');
        const khoa = sheet.current?.querySelector<HTMLButtonElement>('.mh-sheet-foot .btn-primary:disabled');
        if (btn) { e.preventDefault(); btn.click(); } else if (khoa) { e.preventDefault(); kl.kiem(khoa); } else if (onLuu) { e.preventDefault(); onLuu(); }
      } else if (viewing && !readOnly && (e.key === 'F2' || (e.key === 'Enter' && !(e.target as HTMLElement).closest?.('button, a, textarea')))) { e.preventDefault(); onEdit(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, onEdit, locked, viewing, readOnly, help]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <KhungChungTuVo sheetRef={sheet} lop={`mh-sheet kp-sheet toan-trang${className ? ` ${className}` : ''}`} minimized={dock.minimized} onMaskDown={onClose}
      onDoubleClick={viewing && !readOnly ? (e) => { if (!(e.target as HTMLElement).closest('button, a, .tab, .tabs, .mh-sheet-head, .mh-sheet-foot')) onEdit(); } : undefined}
      headRef={(el) => { dock.headRef.current = el; }}
      tieuDe={<>
        <h2>{title} {badges}{viewing && !readOnly && <span className="badge badge-info modal-viewing">{t('chungtu:xem_hint')}</span>}</h2>
        {total !== undefined && <span className="ct-total" title={totalLabel}><small>{totalLabel}</small><b>{num(total, 0)}</b></span>}
        {dauPhai}
        {dauPhai !== undefined && <span className="cx-gian" />}
        <ChungTuNutDau onHelp={() => setHelp(true)} dock={dock} onClose={onClose} />
      </>}
      tuyChon={tuyChon} vungViec={vungViec} keys={keys}
      than={<ChungTuThan className={`${locked ? 'view-plain' : ''}${!coTroLy ? ' kp-mot-cot' : anTroLy ? ' an-tro-ly' : ''}`.trim()}>
        <div className="mh-main" ref={kl.body} {...kl.bodyProps}>{children}</div>
        {coTroLy && anTroLy && <button type="button" className="mh-side-mo" data-view-ok onClick={() => doiTroLy(false)} title={t('chungtu:mo_khung', { ten: nhanTroLy })}><span>{t('chungtu:mo_tro_ly')}</span></button>}
        {coTroLy && <aside className="mh-side" hidden={anTroLy}>
          <div className="row" style={{ marginBottom: 6, alignItems: 'center', gap: 6 }}>
            <b style={{ fontSize: 14 }}>{nhanTroLy}</b>
            <button type="button" className="btn btn-xs" data-view-ok style={{ marginLeft: 'auto' }} onClick={() => doiTroLy(true)} title={t('chungtu:thu_gon_tro_ly_tip')}>{t('chungtu:thu_gon')}</button>
          </div>
          {side}
        </aside>}
      </ChungTuThan>}
      chan={typeof footer === 'function'
        ? <ChungTuChan className="kcc-chan" {...kl.footProps}>{footer(kl.banner ?? footNote)}</ChungTuChan>
        : <ChungTuChan {...kl.footProps}>
          <span className="grow">{kl.banner ?? footNote}</span>
          {footer}
        </ChungTuChan>}
      sau={<>
        {/* Trợ lý gắn thanh mép phải chỉ có ở trình duyệt (kho ô gắn thêm không có bản vẽ phía máy chủ / test SSR). */}
        {troLy && typeof window !== 'undefined' && <TroLyRail o={troLy} an={dock.minimized || khuat} />}
        {help && (() => { const h = modalHelpKey(title); return <HelpDrawer guideKey={helpKey ?? h.key} {...(helpKey ? {} : { label: h.label })} onClose={() => setHelp(false)} />; })()}
      </>} />
  );
}

/**
 * [2026-12-23 11:00 AM Võ Hoàng] S047-49 — lát 3: vỏ khung chứng từ, dùng chung cho phiếu bán (qua KhungChungTu) và MH11 (dùng thẳng) (đóng góp)
 * VỎ KHUNG CHỨNG TỪ — chỉ dựng DOM chung (hộp toàn màn → hộp trong → hàng tiêu đề → tuỳ chọn → chỗ gắn bàn làm việc → thân → phím → chân),
 * không giữ trạng thái, không gắn phím tắt, không đọc / ghi dữ liệu. Chứng từ tự giữ thu nhỏ (`useDockWindow`), kiểm lỗi (`useKiemLoi`), phím tắt.
 * Hộp toàn màn mang `data-bz-dialog` ("min" khi thu nhỏ) để Modal của lõi tính khung này trong ngăn xếp hộp (`isTopDialog`).
 */
export function KhungChungTuVo({ sheetRef, lop, minimized, onMaskDown, onDoubleClick, headRef, tieuDe, tuyChon, vungViec, than, keys, chan, sau }: {
  sheetRef?: Ref<HTMLDivElement>;
  /** Lớp của hộp toàn màn (vd `mh-sheet toan-trang` của MH11, `mh-sheet kp-sheet toan-trang kcc-sheet` của phiếu bán). */
  lop: string;
  /** Đang thu nhỏ xuống thanh dưới → thêm `is-min`. */
  minimized?: boolean;
  /** Bấm ra nền ngoài hộp (đúng hộp toàn màn, không phải phần con). */
  onMaskDown: () => void;
  onDoubleClick?: MouseEventHandler<HTMLDivElement>;
  headRef?: Ref<HTMLDivElement>;
  /** Nội dung hàng tiêu đề (tên + số + nhãn, ô riêng, `ChungTuNutDau`). */
  tieuDe: ReactNode;
  /** Ngay dưới tiêu đề: hàng tuỳ chọn và các hộp thoại con của chứng từ. */
  tuyChon?: ReactNode;
  /** H4 — chỗ gắn bàn làm việc của chứng từ (WorkspaceDesk / WorkQueue / ClosingCard); không truyền thì không vẽ gì, giao diện không đổi. */
  vungViec?: ReactNode;
  /** Thân (`ChungTuThan`). */
  than: ReactNode;
  keys?: string;
  /** Chân (`ChungTuChan`). */
  chan: ReactNode;
  /** Ngoài hộp, trong DockScope (Trợ lý gắn mép phải, ngăn hướng dẫn…). */
  sau?: ReactNode;
}) {
  const { t } = useT();
  return (
    <DockScope>
      {/* [2026-12-23 11:59 AM Võ Hoàng] S047-49 — data-bz-dialog: khung vào ngăn xếp hộp chung của lõi (isTopDialog), Modal lõi nằm dưới không nhận Esc khi khung mở chồng; thu nhỏ = "min" (đóng góp) */}
      <div ref={sheetRef} className={`${lop}${minimized ? ' is-min' : ''}`} data-bz-dialog={minimized ? 'min' : 'app'} onMouseDown={(e) => e.target === e.currentTarget && onMaskDown()}>
        <div className="mh-sheet-box uxc" role="dialog" aria-modal="true" onDoubleClick={onDoubleClick}>
          <div className="mh-sheet-head" ref={headRef}>{tieuDe}</div>
          {tuyChon}
          {vungViec !== undefined && vungViec !== null && vungViec !== false && <div className="kcc-vung-viec" role="region" aria-label={t('chungtu:vung_viec')} data-view-ok>{vungViec}</div>}
          {than}
          {keys && <div className="ct-keys">{keys}</div>}
          {chan}
        </div>
      </div>
      {sau}
    </DockScope>
  );
}

/** Thân chứng từ (`.mh-sheet-body`): lớp thêm qua `className`, còn lại như thẻ div (ref, thuộc tính kiểm lỗi, style). */
export const ChungTuThan = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(function ChungTuThan({ className, ...p }, ref) {
  return <div ref={ref} className={className ? `mh-sheet-body ${className}` : 'mh-sheet-body'} {...p} />;
});

/** Chân chứng từ (`.mh-sheet-foot` — Ctrl + S tìm nút chính ở đây). */
export function ChungTuChan({ className, ...p }: HTMLAttributes<HTMLDivElement>) {
  return <div className={className ? `mh-sheet-foot ${className}` : 'mh-sheet-foot'} {...p} />;
}

/** Ba nút cuối hàng tiêu đề: Hướng dẫn · thu nhỏ (khi chứng từ ở trên cùng) · đóng. */
export function ChungTuNutDau({ onHelp, dock, onClose }: { onHelp: () => void; dock: { top: boolean; minimize: () => void }; onClose: () => void }) {
  const { t } = useT();
  return <>
    <button type="button" className="btn btn-sm btn-help" data-view-ok onClick={onHelp} title={t('chungtu:huong_dan_tip')}>{t('ketoan:action.help_icon')}</button>
    {dock.top && <MinimizeButton onClick={dock.minimize} />}
    <button type="button" className="btn btn-sm btn-ghost" data-view-ok onClick={onClose} aria-label={t('ui.close')} title={t('modal.close_title')}>✕</button>
  </>;
}

/** Một thẻ của chứng từ. */
export interface TheChungTu { id: string; label: ReactNode; title?: string; /** Chấm báo thẻ có dữ liệu (như "Hợp đồng, đơn đặt hàng" của MH11). */ cham?: boolean;
  /** [2026-12-23 11:00 AM Võ Hoàng] S047-49 — lát 3: thẻ tự quyết đang chọn (MH11: thẻ trên theo hai trạng thái thẻ trên / thẻ dưới); không khai = so `value` (đóng góp) */
  active?: boolean }

/** Thanh thẻ (≈ DocumentTabs): `tren` = thẻ đầu chứng từ (Phiếu · Thu tiền · Hoá đơn · Chi nhánh, kho), `duoi` = thẻ chi tiết (Hàng tiền…) có ô phải. */
export function ChungTuTabs({ tabs, value, onChange, kieu = 'tren', phai, style }: { tabs: TheChungTu[]; value?: string; onChange: (id: string) => void; kieu?: 'tren' | 'duoi'; phai?: ReactNode; style?: CSSProperties }) {
  const chon = (x: TheChungTu) => x.active ?? value === x.id;
  return (
    <div className={kieu === 'tren' ? 'tabs cx-the-tren' : 'tabs ct-the cx-the-duoi'} role="tablist" style={style}>
      {tabs.map((x) => (
        <button key={x.id} type="button" role="tab" aria-selected={chon(x)} className={`tab ${chon(x) ? 'active' : ''}`} data-view-ok title={x.title} onClick={() => onChange(x.id)}>
          {x.label}{x.cham ? <span className="cx-cham" /> : null}
        </button>
      ))}
      {phai !== undefined && <span className="cx-the-phai" data-view-ok>{phai}</span>}
    </div>
  );
}

/** Hàng tuỳ chọn dưới tiêu đề (Chưa thu / Thu ngay, Kiêm phiếu xuất, Lập kèm hoá đơn…). */
export function ChungTuOptions({ children }: { children: ReactNode }) {
  return <div className="kcc-tuy-chon" data-view-ok>{children}</div>;
}

/** Một nhóm trong hàng tuỳ chọn (vd hai nút chọn Chưa thu / Thu ngay + ô hình thức). */
export function TuyChonNhom({ children, title }: { children: ReactNode; title?: string }) {
  return <span className="kcc-tuy-chon-o" title={title}>{children}</span>;
}

/**
 * Một ô tuỳ chọn. `khoa` = lý do khoá (chuỗi): ô hiện đúng giá trị nhưng không đổi được, rê chuột thấy lý do (R-BLOCK-1).
 * `loai="radio"` cho hai lựa chọn loại trừ nhau.
 */
export function TuyChon({ label, checked, onChange, khoa, title, loai = 'checkbox', name }: { label: ReactNode; checked: boolean; onChange?: (v: boolean) => void; khoa?: string | false | null; title?: string; loai?: 'checkbox' | 'radio'; name?: string }) {
  const lyDo = khoa || undefined;
  return (
    <label className={`kcc-tuy-chon-muc${lyDo ? ' khoa' : ''}`} title={lyDo ?? title}>
      <input type={loai} name={name} checked={checked} title={lyDo ?? title} disabled={Boolean(lyDo)} aria-disabled={Boolean(lyDo)} onChange={(e) => onChange?.(e.target.checked)} /> {label}
    </label>
  );
}

/** Đầu chứng từ (≈ DocumentHeader): ba cột ô (ChungTuFieldGroup) + cột phải + tổng tiền chữ lớn ở góc phải như MH11. */
export function ChungTuHeader({ tong, phai, an, lop = 'kcc-dau', children }: {
  /** Tổng chữ lớn ở góc phải (màn đã định dạng số). */
  tong?: { label: ReactNode; value: ReactNode };
  /** Khối trên tổng tiền ở cột phải (vd ô trạng thái hoá đơn điện tử). */
  phai?: ReactNode;
  /** Ẩn khối ô (thẻ trên đang mở phần khác — như `cx-an-dau` của MH11); ô vẫn giữ trong DOM. */
  an?: boolean;
  /** [2026-12-23 11:00 AM Võ Hoàng] S047-49 — lát 3: lớp thêm của khối ô (MH11: thẻ trên đang mở, thẻ Hoá đơn); mặc định `kcc-dau` (đóng góp) */
  lop?: string;
  children: ReactNode;
}) {
  return (
    <div className={`mh-head cx-dau${lop ? ` ${lop}` : ''}${an ? ' cx-an-dau' : ''}`}>
      {children}
      {(tong || phai) && <ChungTuTong label={tong?.label} value={tong?.value} phai={phai} />}
    </div>
  );
}

/**
 * Tổng tiền chữ lớn ở góc phải khối ô (`.uxc-tong`). ChungTuHeader tự đặt ở cuối; chứng từ cần khối khác sau tổng (MH11: Điều khoản thanh toán,
 * thẻ Chi nhánh, kho) thì đặt thẳng trong ChungTuHeader đúng chỗ.
 */
export function ChungTuTong({ label, value, phai }: { label?: ReactNode; value?: ReactNode; phai?: ReactNode }) {
  return (
    <div className="uxc-tong">
      {phai}
      {label !== undefined && <><small>{label}</small><b>{value}</b></>}
    </div>
  );
}

/** Một cột ô của đầu chứng từ (≈ FieldGroup): cột 1 trái (đối tượng), 2 giữa (tên, địa chỉ, diễn giải), 3 có vạch ngăn (ngày, số). */
export function ChungTuFieldGroup({ cot, children }: { cot: 1 | 2 | 3; children: ReactNode }) {
  return <div className={`cx-cot cx-c${cot}`}>{children}</div>;
}

/**
 * Một dòng của khối tổng — số do màn đã định dạng (khung không tính tiền).
 * [2027-01-01 09:55 AM Võ Hoàng] S047-49 — lát 5: theo khuôn `SummaryLine` của document-kit (key, strong); nhãn / giá trị nhận ReactNode vì màn đã định dạng (đóng góp)
 */
export interface DongTong extends Omit<SummaryLine, 'label' | 'value'> { label: ReactNode; value: ReactNode; title?: string }

/** Khối tổng dưới lưới (≈ DocumentSummary), như khối tổng của MH11. */
export function ChungTuSummary({ lines }: { lines: DongTong[] }) {
  return (
    <table className="db-tong">
      <tbody>
        {lines.map((l) => <tr key={l.key} className={l.strong ? 'dam' : undefined} title={l.title}><th>{l.label}</th><td>{l.value}</td></tr>)}
      </tbody>
    </table>
  );
}

/** Dưới lưới như MH11: trái nút dòng / khối phụ, phải khối tổng. */
export function ChungTuDuoiLuoi({ trai, phai }: { trai?: ReactNode; phai?: ReactNode }) {
  return (
    <div className="db-khung kcc-duoi">
      <div className="db-trai">{trai}</div>
      {phai !== undefined && <div className="db-phai">{phai}</div>}
    </div>
  );
}

/**
 * Công tắc "Hiển thị tài khoản" của một loại chứng từ (nhớ theo máy; mặc định bật như MH11). Trả `{ value, onChange }` đúng khuôn
 * `hienTk` của `ChanChungTu`.
 */
export function useHienTaiKhoan(loai: string): { value: boolean; onChange: (v: boolean) => void; title: string } {
  const { t } = useT();
  const khoa = `kcc.hien-tk.${loai}`;
  const [value, setValue] = useState(() => { try { return localStorage.getItem(khoa) !== '0'; } catch { return true; } }); // nuot-loi: trình duyệt chặn bộ nhớ — bật như mặc định
  const onChange = (v: boolean) => { setValue(v); try { localStorage.setItem(khoa, v ? '1' : '0'); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ — chỉ nhớ trong phiên */ } };
  return { value, onChange, title: t('chungtu:hien_tk_tip') };
}

/** Ô tài khoản trên dòng — CHỈ HIỂN THỊ (không có ô nhập). `ma` lấy từ bút toán Kernel; chưa có thì gạch, rê chuột thấy lý do. */
export function OTaiKhoan({ ma }: { ma?: string | null }) {
  const { t } = useT();
  return <span className="mono kcc-tk" title={ma ? undefined : t('chungtu:tk_chua_co')}>{ma || '—'}</span>;
}
