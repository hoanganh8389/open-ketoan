/**
 * Thành phần giao diện nhỏ, dùng chung ở mọi màn hình.
 */
import { SuaNhanhLoi } from './SuaNhanhLoi';
import { Loading as CoreLoading, ErrorBox as CoreErrorBox, Empty as CoreEmpty, type UiError } from '@bizcity/web-shell/ui-kit';
import { useKiemLoi } from './useKiemLoi';
import { Children, Fragment, isValidElement, lazy, Suspense, useCallback, useEffect, useRef, useState, type InputHTMLAttributes, type ReactElement, type ReactNode, type SyntheticEvent } from 'react';
import { DockScope, MinimizeButton, useDockWindow } from '@/layout/WindowDock';
import { X } from 'lucide-react';
import '@/features/help/huong-dan.css';
// [2026-11-12 Nguyễn Văn Thủy] mọi hộp thoại có nút Hướng dẫn: định danh = đường dẫn màn + tiêu đề (bỏ số, mã), gắn thẻ hướng dẫn (0113) (đóng góp)
const HelpDrawerLazy = lazy(() => import('./HelpDrawer').then((m) => ({ default: m.HelpDrawer })));
/** Chữ của tiêu đề (ReactNode) → nhãn ổn định: phần trước " — ", bỏ từ có chữ số. */
function nodeText(n: ReactNode): string {
  if (n === null || n === undefined || typeof n === 'boolean') return '';
  if (typeof n === 'string' || typeof n === 'number') return String(n);
  if (Array.isArray(n)) return n.map(nodeText).join('');
  if (isValidElement(n)) return nodeText((n.props as { children?: ReactNode }).children);
  return '';
}
export function modalHelpKey(title: ReactNode): { key: string; label: string } {
  const head = nodeText(title).split(/\s[—–-]\s/)[0] ?? '';
  const label = head.split(/\s+/).filter((w) => w && !/\d/.test(w)).join(' ').trim();
  return { key: `modal:${window.location.pathname}#${label || 'hop-thoai'}`, label: label || 'Hộp thoại' };
}
// [2026-12-19 11:30 PM Võ Hoàng] PHASE-047 — I18N đợt 1: tổng tiền đầu phiếu, số bản ghi theo ngôn ngữ đang chọn (đóng góp)
import { money, num, parseNum, price as priceText } from '@/lib/format';
import { useT } from '@bizcity/web-shell/i18n';
// [2026-12-23 10:25 AM Võ Hoàng] S047-48 — luật hộp thoại lấy từ form-kit của lõi 0.9.11 (SUC-04): ngăn xếp hộp chung, sửa dở, đóng, phím, khoá khi xem (đóng góp)
import { DIALOG_ATTR, blockInView, isDialogEdit, isTopDialog, modalCloseAction, modalKey } from '@bizcity/web-shell/form-kit';

/** Ô số tiền: căn phải, số âm màu đỏ, 0 để trống (mặc định). */
export function Money({ value, blankZero = true, bold }: { value: number | null | undefined; blankZero?: boolean; bold?: boolean }) {
  const v = value ?? 0;
  return <span className={`${v < 0 ? 'neg' : ''}`} style={bold ? { fontWeight: 700 } : undefined}>{money(v, { blankZero })}</span>;
}

/**
 * Ô nhập số có số lẻ (đơn giá, số lượng): đang gõ thì giữ nguyên chữ người dùng gõ (gõ được "506.018,52"),
 * rời ô thì định dạng lại. Ô cũ định dạng lại mỗi phím nên nuốt mất dấu phẩy, không gõ được số lẻ.
 * Không nhận số âm (trừ khi allowNegative). Trống → onChange(null).
 */
export function NumInput({ value, onChange, decimals = 4, allowNegative, blankZero = true, step, className = 'input num', ...rest }: {
  value: number | null | undefined; onChange: (v: number | null) => void; decimals?: number; allowNegative?: boolean; blankZero?: boolean;
  /** Có step: hiện nút ▲▼ tăng / giảm (bấm, hoặc giữ Ctrl + ↑ ↓ trong ô). Không âm trừ khi allowNegative. */
  step?: number;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [text, setText] = useState<string | null>(null);
  const shown = value === null || value === undefined || (value === 0 && blankZero) ? '' : priceText(Math.round(value * 10 ** decimals) / 10 ** decimals);
  const bump = (d: number) => { const n = Math.round(((value ?? 0) + d) * 10 ** decimals) / 10 ** decimals; setText(null); onChange(allowNegative ? n : Math.max(0, n)); };
  const input = <input {...rest} className={className} inputMode="decimal" value={text ?? shown}
    onFocus={(e) => { setText(shown); rest.onFocus?.(e); }}
    onBlur={(e) => { setText(null); rest.onBlur?.(e); }}
    onKeyDown={(e) => { if (step && e.ctrlKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); bump(e.key === 'ArrowUp' ? step : -step); } rest.onKeyDown?.(e); }}
    onChange={(e) => {
      const raw = allowNegative ? e.target.value : e.target.value.replace(/-/g, '');
      setText(raw);
      onChange(parseNum(raw, decimals));
    }} />;
  if (!step || rest.disabled) return input;
  return (
    <span className="num-step">
      {input}
      <span className="num-step-btns">
        <button type="button" tabIndex={-1} title={`Tăng ${step} (Ctrl + ↑)`} onClick={(e) => { e.stopPropagation(); bump(step); }}>▲</button>
        <button type="button" tabIndex={-1} title={`Giảm ${step} (Ctrl + ↓)`} onClick={(e) => { e.stopPropagation(); bump(-step); }}>▼</button>
      </span>
    </span>
  );
}

const STATUS: Record<string, { label: string; cls: string }> = {
  posted: { label: 'Đã ghi sổ', cls: 'badge-ok' },
  pending: { label: 'Chờ định khoản', cls: 'badge-warn' },
  error: { label: 'Lỗi', cls: 'badge-bad' },
  cancelled: { label: 'Đã huỷ', cls: 'badge-gray' },
  reversed: { label: 'Đã đảo', cls: 'badge-gray' },
  unchanged: { label: 'Không đổi', cls: 'badge-info' },
};
export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, cls: 'badge-gray' };
  return <span className={`badge ${s.cls}`}>{s.label}</span>;
}

// [2026-12-10 01:30 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 S046-9a — lát 1: Loading / ErrorBox / Empty vẽ bằng @bizcity/web-shell (State của lõi); giữ tên, tham số, câu mặc định của app (DOT-3E §3). Trước: bản riêng của app (div.empty, div.alert-bad + SuaNhanhLoi, hình trống tô --brand-*)
export function Loading({ text = 'Đang tải…' }: { text?: string }) {
  return <CoreLoading text={text} />;
}
/** Lỗi rỗng ⇒ không vẽ. Lỗi do cấu hình danh mục ⇒ kèm nút mở đúng chỗ cấu hình để sửa (SuaNhanhLoi, chỗ cắm `fix` của lõi). */
export function ErrorBox({ error }: { error: unknown }) {
  // [2026-12-03 06:30 PM Nguyễn Văn Thủy] HD — lỗi do cấu hình danh mục thì kèm nút mở đúng chỗ cấu hình để sửa (SuaNhanhLoi) (đóng góp)
  return <CoreErrorBox error={error} fix={suaNhanh} />;
}
function suaNhanh(e: UiError): ReactNode {
  return <SuaNhanhLoi text={e.message} />;
}
/**
 * Trạng thái trống: hình nhỏ + một câu + nút hành động (vd "+ Thêm", "Nhập từ Excel") để người dùng biết bước tiếp theo.
 * [2026-11-11 Nguyễn Văn Thủy] thêm hình và `actions` (đóng góp).
 */
export function Empty({ text = 'Không tìm thấy bản ghi nào thỏa mãn điều kiện', actions }: { text?: string; actions?: ReactNode }) {
  return <CoreEmpty text={text} actions={actions} />;
}

/** Ngăn trượt bên phải (xem chi tiết, hướng dẫn). Esc để đóng. */
// [2026-12-14 02:05 PM Võ Hoàng] PHASE-047 — S047-7: Drawer giữ cho màn cũ; màn mới dùng NganTruot (đóng góp)
/**
 * @deprecated Màn mới dùng `NganTruot` (`@/components/NganTruot`): ngăn trượt phải, bấm nền KHÔNG đóng (không mất số đang nhập — v0.9 §9.10),
 * phóng toàn màn, chồng nhiều ngăn. `Drawer` đóng khi bấm nền / Esc — giữ nguyên cho 6 màn đang dùng, không thêm nơi dùng mới (PHASE-047 · 80).
 */
export function Drawer({ title, onClose, children, narrow, actions }: { title: ReactNode; onClose: () => void; children: ReactNode; narrow?: boolean; actions?: ReactNode }) {
  // [2026-12-15 02:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-25: chữ trơn qua t() (máy đổi bằng i18n-convert; chữ vi không đổi)
  const { t } = useT();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <>
      <div className="drawer-mask" onClick={onClose} />
      <aside className={`drawer ${narrow ? 'narrow' : ''}`} role="dialog" aria-modal="true">
        <div className="drawer-head">
          <h2>{title}</h2>
          <div className="row">
            {actions}
            <button className="btn btn-ghost" onClick={onClose} aria-label={t('ui.close')}><X size={18} /></button>
          </div>
        </div>
        <div className="drawer-body">{children}</div>
      </aside>
    </>
  );
}

// [2026-12-21 05:16 PM Võ Hoàng] PHASE-047 — S047-48 đợt 1 (Q008-7): luật đóng hộp thoại khi form đang sửa dở lấy từ lõi (`closeDecision`), dò ô "sửa dở" (đóng góp)
/** Ô riêng của app (ô tìm cột, hàng lọc, phễu lọc nhanh của DataGrid app, ô gắn `data-khong-sua-do`): gõ vào không làm hộp "sửa dở".
 *  Ô tìm, ô lọc / phễu của lưới lõi, `[data-no-dirty]` do lõi miễn (`isDialogEdit`). */
const KHONG_PHAI_SUA_DO = '.o-tim-cot, tr.dgrid-filter, .dgrid-picker, [data-khong-sua-do]';
/** Sự kiện nhập ở `t` làm hộp `hop` (phần tử role="dialog") thành "đang sửa dở": theo `isDialogEdit` của lõi, trừ ô riêng của app ở trên. */
export function laOSuaDo(t: Pick<Element, 'closest'> | null, hop: Element | null): boolean {
  if (!t?.closest || t.closest(KHONG_PHAI_SUA_DO)) return false;
  return isDialogEdit(t, hop);
}
/**
 * Xin đóng hộp thoại bằng Esc / bấm nền: theo `modalCloseAction` của lõi — form đang sửa dở thì KHÔNG đóng (mất dữ liệu đang nhập).
 * Nút ✕ / Thoát vẫn đóng ngay như cũ (lõi chỉ hỏi "bỏ thay đổi?" khi bật `askOnClose`).
 */
export function xinDong(suaDo: boolean, via: 'escape' | 'backdrop'): boolean {
  return modalCloseAction(suaDo, via) === 'close';
}
/** Hộp đang mở trong ngăn xếp chung: hộp lõi, phần tử mang `data-bz-dialog` (hộp app này), và hai khung app chưa gắn thuộc tính (`.modal-mask` của VoucherModal, `.mh-sheet`). */
const HOP_DANG_MO = `.modal-mask:not(.is-min), .mh-sheet:not(.is-min), .bz-modal-mask:not(.bz-modal-min), [${DIALOG_ATTR}]:not([${DIALOG_ATTR}="min"])`;
/** `el` có phải hộp trên cùng (chỉ hộp đó nhận Esc / phím tắt) — `isTopDialog` của lõi trên ngăn xếp chung app + lõi. */
export function laHopTrenCung(el: Element | null, doc: Pick<Document, 'querySelectorAll'> | undefined = typeof document === 'undefined' ? undefined : document): boolean {
  return isTopDialog(el, doc && { querySelectorAll: () => doc.querySelectorAll(HOP_DANG_MO) } as Pick<Document, 'querySelectorAll'>);
}

/**
 * Hộp thoại nhập liệu. `wide`: bản rộng cho phiếu có bảng nhiều cột.
 * `viewFirst` (bản ghi đã có): mở ở chế độ XEM — mọi ô nhập, nút thao tác trong thân bị khoá, chân hộp thoại chỉ có
 * [Sửa] [Thoát] (+ `viewActions`, ví dụ Xoá / In); bấm Sửa mới mở khoá và hiện chân hộp thoại của form (Ghi…).
 * Thẻ (tab), nút Hướng dẫn, liên kết và phần tử gắn data-view-ok vẫn bấm được khi đang xem.
 * Nút ở chân form gắn data-view-ok (Xoá, In, Huỷ phiếu…) tự hiện cả khi đang xem — không phải khai lại ở viewActions.
 * Mở bằng nút Sửa của thanh công cụ (openNextInEdit): vào thẳng chế độ sửa; bấm đúp dòng thì mở ở chế độ xem.
 * Phím tắt khi đang xem: Enter / F2 = Sửa (bấm đúp KHÔNG mở sửa — tránh sửa nhầm khi bấm đúp để chọn chữ).
 * `viewAgain` (từ useViewAgain): Ghi xong bản ghi đã có thì gọi viewAgain[1]() — ở lại hộp thoại, quay về chế độ xem.
 * Ctrl + S: bấm nút chính (Ghi) ở chân hộp thoại khi đang sửa.
 * Esc / bấm nền: đóng; form đang sửa dở (đã gõ vào ô nhập của hộp) thì không đóng, nhắc ở chân (Q008-7, {@link xinDong}).
 * [2026-11-11 Nguyễn Văn Thủy] `voucher`: hộp thoại CHỨNG TỪ — gần toàn màn, tổng tiền chữ lớn góc trên phải, dòng phím tắt ở chân (đóng góp).
 */
export interface VoucherFrame { total?: number | null; totalLabel?: string; keys?: string }
export function Modal({ title, onClose, children, footer, wide, small, viewFirst, viewActions, onEdit, viewAgain, voucher, helpKey }: { title: ReactNode; onClose: () => void; children: ReactNode; footer: ReactNode; wide?: boolean; /** [2026-12-04 Nguyễn Văn Thủy] HD — hộp nhỏ ~680px, cao theo nội dung (khai báo vài ô) (đóng góp) */ small?: boolean; viewFirst?: boolean; viewActions?: ReactNode; onEdit?: () => void; viewAgain?: ViewAgain; voucher?: VoucherFrame; /** Định danh hướng dẫn riêng; bỏ trống = tự sinh theo màn + tiêu đề. */ helpKey?: string }) {
  const { t } = useT();
  const [help, setHelp] = useState(false);
  const [locked, setLocked] = useState(() => Boolean(viewFirst) && !takeEditIntent());
  // [2026-11-17 kiennt] bấm vào ô đang khoá (chế độ xem): nhắc "bấm Sửa", nháy nút Sửa — trước đây bấm không thấy gì xảy ra (đóng góp)
  const [nhacSua, setNhacSua] = useState(0);
  useEffect(() => { if (!nhacSua) return; const t = window.setTimeout(() => setNhacSua(0), 2500); return () => window.clearTimeout(t); }, [nhacSua]);
  // [2026-12-21 05:16 PM Võ Hoàng] PHASE-047 — S047-48 đợt 1 (Q008-7): đã gõ vào ô của hộp ⇒ Esc / bấm nền không đóng; ghi xong (quay về xem) thì hết sửa dở (đóng góp)
  const suaDo = useRef(false);
  const [chanDong, setChanDong] = useState(0);
  useEffect(() => { if (!chanDong) return; const x = window.setTimeout(() => setChanDong(0), 4000); return () => window.clearTimeout(x); }, [chanDong]);
  const xinDongTu = (via: 'escape' | 'backdrop') => { if (xinDong(suaDo.current, via)) onClose(); else setChanDong(Date.now()); };
  const danhDauSua = (e: SyntheticEvent) => { if (!locked && laOSuaDo(e.target as Element, (e.currentTarget as HTMLElement).closest('.modal'))) suaDo.current = true; };
  const viewSignal = viewAgain?.[0] ?? 0;
  // [2026-11-17 kiennt] "Ghi và thoát": ghi xong đóng hộp thoại thay vì quay về chế độ xem (đóng góp)
  const thoatSauGhi = useRef(false);
  useEffect(() => { if (!viewSignal) return; suaDo.current = false; if (thoatSauGhi.current) { thoatSauGhi.current = false; onClose(); } else setLocked(true); }, [viewSignal]); // eslint-disable-line react-hooks/exhaustive-deps
  const ghiVaThoat = () => {
    const btn = mask.current?.querySelector<HTMLButtonElement>('.modal-foot .btn-primary:not(:disabled):not(.ghi-thoat)');
    const khoa = mask.current?.querySelector<HTMLButtonElement>('.modal-foot .btn-primary:disabled:not(.ghi-thoat)');
    if (btn) { btn.click(); thoatSauGhi.current = true; } else if (khoa) kl.kiem(khoa);
  };
  const mask = useRef<HTMLDivElement>(null);
  // [2026-11-11 Nguyễn Văn Thủy] báo lỗi tại ô: bấm Ghi mà ô bắt buộc trống → tô đỏ, báo ở chân hộp thoại (đóng góp)
  const kl = useKiemLoi(locked);
  const edit = () => { setLocked(false); onEdit?.(); };
  // Thu nhỏ xuống thanh dưới: ẩn bằng CSS, không gỡ — dữ liệu đang nhập còn nguyên.
  const dock = useDockWindow(onClose);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Hộp thoại lồng nhau: chỉ hộp trên cùng (đang hiện) nhận phím — ngăn xếp chung với hộp của lõi (S047-48).
      if (!laHopTrenCung(mask.current)) return;
      const viec = modalKey({ key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, inButtonOrText: !!(e.target as HTMLElement).closest?.('button, a, textarea') }, locked);
      if (viec === 'close') xinDongTu('escape');
      else if (viec === 'save') {
        const btn = mask.current?.querySelector<HTMLButtonElement>('.modal-foot .btn-primary:not(:disabled)');
        const khoa = mask.current?.querySelector<HTMLButtonElement>('.modal-foot .btn-primary:disabled');
        if (btn) { e.preventDefault(); btn.click(); } else if (khoa) { e.preventDefault(); kl.kiem(khoa); }
      } else if (viec === 'edit') { e.preventDefault(); edit(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, locked]); // eslint-disable-line react-hooks/exhaustive-deps
  const guard = (e: SyntheticEvent) => {
    if (!locked) return;
    const t = e.target as HTMLElement;
    // [2026-11-21 Nguyễn Văn Thủy] sự kiện của hộp thoại con mở chồng (vd Khai giá mua trong form mặt hàng) — không phải ô của hộp này, không chặn (đóng góp)
    const k = e as unknown as KeyboardEvent;
    // [2026-12-23 10:25 AM Võ Hoàng] S047-48 — quyết chặn bằng blockInView của lõi; bộ chọn "được phép khi xem" / "ô thao tác" giữ của app (đóng góp)
    if (!blockInView({ type: e.type, key: k.key, ctrlKey: k.ctrlKey, metaKey: k.metaKey }, {
      sameModal: (e.currentTarget as HTMLElement).contains(t) && t.closest('.modal') === (e.currentTarget as HTMLElement).closest('.modal'),
      viewOk: !!t.closest('[data-view-ok], .tab, .tabs, .btn-help, a[href]'),
      interactive: !!t.closest('input, select, textarea, button, label, [role="button"], [role="option"], [contenteditable="true"], .picker-drop'),
    })) return;
    e.preventDefault(); e.stopPropagation();
    if (e.type === 'mousedown') setNhacSua(Date.now());
  };
  return (
    <DockScope>
    <div className={`modal-mask${dock.minimized ? ' is-min' : ''}`} {...{ [DIALOG_ATTR]: dock.minimized ? 'min' : 'app' }} ref={mask} onMouseDown={(e) => e.target === e.currentTarget && xinDongTu('backdrop')}>
      <div className={`modal ${wide || voucher ? 'wide' : small ? 'small' : ''} ${voucher ? 'chung-tu' : ''} ${locked ? 'is-locked' : ''}`} role="dialog" aria-modal="true">
        <div className="modal-head" ref={(el) => { dock.headRef.current = el; }}>{title}{locked && <span className="badge badge-info modal-viewing">Chế độ xem</span>}
          {voucher && voucher.total !== undefined && <span className="ct-total" title={voucher.totalLabel ?? 'Tổng tiền thanh toán'}><small>{voucher.totalLabel ?? 'Tổng tiền thanh toán'}</small><b>{money(voucher.total ?? 0)}</b></span>}
          <button type="button" className="modal-help" data-view-ok onClick={() => setHelp(true)} title="Hướng dẫn sử dụng của hộp thoại này">{t('ketoan:action.help_icon')}</button>
          {dock.top && <MinimizeButton onClick={dock.minimize} />}<button type="button" className="modal-x" data-view-ok onClick={onClose} aria-label={t('ui.close')} title="Đóng (Esc)">✕</button></div>
        <div className="modal-body" ref={kl.body} {...kl.bodyProps} onInputCapture={(e) => { kl.bodyProps.onInputCapture(e); danhDauSua(e); }} onChangeCapture={(e) => { kl.bodyProps.onChangeCapture(e); danhDauSua(e); }} onClickCapture={guard} onMouseDownCapture={guard} onKeyDownCapture={guard} onPasteCapture={guard} onDropCapture={guard} onCutCapture={guard}>
          {children}
        </div>
        {voucher && <div className="ct-keys">{voucher.keys ?? 'F9 - Thêm nhanh khách hàng, nhà cung cấp, mặt hàng (khi đang ở ô chọn) · Ctrl + S - Ghi · Esc - Thoát'}</div>}
        <div className="modal-foot" {...kl.footProps} onClickCapture={(e) => { if ((e.target as HTMLElement).closest?.('.btn-primary:not(.ghi-thoat)')) thoatSauGhi.current = false; kl.footProps.onClickCapture(e); }}>
          {kl.banner}
          {locked ? <>
            {viewActions}{keepInView(footer)}
            {nhacSua > 0 && <span className="modal-nhac-sua">Chế độ xem — bấm <b>{t('modal.edit')}</b> (hoặc F2) để chỉnh sửa</span>}
            <button key={nhacSua} className={`btn btn-primary${nhacSua ? ' nhay' : ''}`} onClick={edit} autoFocus title="Phím tắt: Enter / F2">{t('modal.edit')}</button>
            <button className="btn" onClick={onClose}>{t('modal.exit')}</button>
          </> : <>
            {chanDong > 0 && <span className="modal-nhac-sua modal-nhac-sua-do" role="status">{t('bang:modal.sua_do')}</span>}
            {viewFirst && viewAgain && <button type="button" className="btn btn-primary ghi-thoat" title="Ghi rồi đóng hộp thoại" onClick={ghiVaThoat}>Ghi và thoát</button>}
            {footer}
          </>}
        </div>
      </div>
    </div>
    {help && <Suspense fallback={null}>{(() => { const h = modalHelpKey(title); return <HelpDrawerLazy guideKey={helpKey ?? h.key} label={h.label} onClose={() => setHelp(false)} />; })()}</Suspense>}
    </DockScope>
  );
}

/** Nút Sửa ở thanh công cụ gọi trước khi mở form: hộp thoại viewFirst mở kế tiếp vào thẳng chế độ sửa.
 * Hết hạn sau vài giây (form tải dữ liệu xong mới mở hộp thoại) để không ảnh hưởng lần mở sau. */
let editIntentAt = 0;
export function openNextInEdit() { editIntentAt = Date.now(); }
function takeEditIntent() {
  const hit = Date.now() - editIntentAt < 8000;
  editIntentAt = 0;
  return hit;
}

type ViewAgain = readonly [number, () => void];
/** Ghi xong bản ghi đã có: `const viewAgain = useViewAgain()`, truyền `<Modal viewAgain={viewAgain}>`, lưu xong gọi `viewAgain[1]()` thay cho onClose(). */
export function useViewAgain(): ViewAgain {
  const [n, setN] = useState(0);
  const back = useCallback(() => setN((x) => x + 1), []);
  return [n, back] as const;
}

/** Các nút ở chân form gắn data-view-ok (bóc các lớp <>…</>) — hiện cả khi hộp thoại đang xem. */
function keepInView(node: ReactNode): ReactNode[] {
  const out: ReactNode[] = [];
  // toArray gắn sẵn key cho từng nút (tránh cảnh báo key khi hiện lại ở chân hộp thoại).
  Children.toArray(node).forEach((c) => {
    if (!isValidElement(c)) return;
    const el = c as ReactElement<{ children?: ReactNode; 'data-view-ok'?: unknown }>;
    if (el.type === Fragment) out.push(...keepInView(el.props.children));
    else if (el.props['data-view-ok']) out.push(el);
  });
  return out;
}

/** Ô nhập có nhãn. */
// [2026-11-09 07:00 PM Nguyễn Văn Thủy] PHASE-026 — Field.tip: giải thích để ở chú thích rê chuột, màn gọn chữ (đóng góp)
export function Field({ label, children, full, hint, tip, error, truong }: { label: string; children: ReactNode; full?: boolean; hint?: string; tip?: string; /** Lỗi của ô (viền đỏ + chữ đỏ dưới ô). */ error?: string | null; /** Tên trường gửi lên máy chủ (vd "name"): lỗi máy chủ của trường đó tô đỏ đúng ô này. */ truong?: string }) {
  const { t } = useT();
  return (
    <div className={`field ${full ? 'full' : ''}${error ? ' o-loi' : ''}`} title={tip ?? hint} data-truong={truong}>
      {/* [2026-11-13 Nguyễn Văn Thủy] giải thích (hint / tip) thành dấu ? nhỏ cạnh nhãn, rê chuột mới hiện — màn gọn chữ (đóng góp) */}
      {/* [2026-12-03 09:00 AM Nguyễn Văn Thủy] HD — nhãn bắt buộc "(*)" hiện thành dấu sao đỏ (đóng góp) */}
      <label>{/\s*\(\*\)$/.test(label) ? <>{label.replace(/\s*\(\*\)$/, '')}<span className="nhan-buoc" aria-label={t('form.required_mark')}>*</span></> : label}{(tip ?? hint) && label.trim() ? <Hoi text={(tip ?? hint)!} /> : null}</label>
      {children}
      {error ? <span className="o-loi-chu">{error}</span> : null}
    </div>
  );
}

/** Dấu ! nhỏ màu đỏ: có lỗi / cảnh báo phụ, rê chuột xem chi tiết (không chiếm chỗ trên màn). */
export function CanhBao({ text }: { text: string }) {
  return <span className="canh-bao-nho" title={text} aria-label={text}>!</span>;
}

/** Dấu ? nhỏ: rê chuột xem giải thích (thay dòng chữ giải thích dài trên màn). */
export function Hoi({ text }: { text: string }) {
  return <span className="hoi-nho" title={text} aria-label={text}>?</span>;
}

/** Phân trang đơn giản. */
export function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="pager">
      <span>{num(total)} bản ghi</span>
      <button className="btn btn-sm" disabled={page <= 1} title={page <= 1 ? 'Đang ở trang đầu' : undefined} onClick={() => onPage(page - 1)}>‹ Trước</button>
      <span>Trang {page}/{pages}</span>
      <button className="btn btn-sm" disabled={page >= pages} title={page >= pages ? 'Đang ở trang cuối' : undefined} onClick={() => onPage(page + 1)}>Sau ›</button>
    </div>
  );
}
// [2026-12-11 11:54 PM Johnny Chu - Chu Hoàng Anh] UI-1-THANH-PHAN — R-BLOCK-1: nút bị chặn nói vì sao và cách gỡ (title theo đúng điều kiện chặn)
