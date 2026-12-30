/**
 * Thành phần giao diện nhỏ, dùng chung ở mọi màn hình.
 */
import { SuaNhanhLoi } from './SuaNhanhLoi';
import { Loading as CoreLoading, ErrorBox as CoreErrorBox, Empty as CoreEmpty, type UiError } from '@bizcity/web-shell/ui-kit';
import { useKiemLoi } from './useKiemLoi';
import { isValidElement, lazy, Suspense, useEffect, useRef, useState, type InputHTMLAttributes, type ReactNode, type SyntheticEvent } from 'react';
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
import { num } from '@/lib/format';
import { useFormat, useT } from '@bizcity/web-shell/i18n';
// [2026-12-23 10:25 AM Võ Hoàng] S047-48 — luật hộp thoại lấy từ form-kit của lõi 0.9.11 (SUC-04): ngăn xếp hộp chung, sửa dở, đóng, phím, khoá khi xem (đóng góp)
// [2026-12-23 11:00 AM Võ Hoàng] S047-48 — đợt 3: Modal / Field / NumInput / Money / useViewAgain lấy thẳng bản của form-kit lõi; app chỉ nối chỗ cắm (thu nhỏ, hướng dẫn, báo lỗi tại ô) và giữ lớp cũ cho CSS (đóng góp)
import {
  DIALOG_ATTR, isDialogEdit, isTopDialog, modalCloseAction,
  Field as CoreField, Modal as CoreModal, Money as CoreMoney, numStep, numText, numTyped, openNextInEdit as coreOpenNextInEdit, useViewAgain as coreUseViewAgain, type ViewAgain,
  FORM_KIT_CSS, NumInput as CoreNumInput, // [2026-12-29 03:04 PM Johnny Chu - Chu Hoàng Anh] S047-48 — ô số của lõi khi lõi có chỗ cắm
} from '@bizcity/web-shell/form-kit';

// [2026-12-23 11:00 AM Võ Hoàng] S047-48 — đợt 3: Money là bản của form-kit lõi (số âm bz-neg, đậm bz-strong) (đóng góp)
/** Ô số tiền: căn phải, số âm màu đỏ, 0 để trống (mặc định). Bản của lõi (`Money` của form-kit). */
export const Money = CoreMoney;

// [2026-12-23 11:40 AM Võ Hoàng] S047-48 — đợt 3: NumInput giữ DOM của app (input.input.num, .num-step), phép tính lấy của lõi (numText / numStep / numTyped).
//   Không thay bằng NumInput của lõi: lớp `.bz-num-input` (font: inherit, cao, viền, bo góc) chèn sau CSS app và hoà bậc với mọi luật `.input` gốc ⇒ ô số lệch cỡ chữ / cao / viền so với ô bên cạnh;
//   chỉnh lại phải nhân đôi mọi luật `.input`. Đề xuất lõi: CSS form-kit vào `@layer` (CSS app không lớp luôn thắng) hoặc bỏ lớp nhìn khi app truyền className (đóng góp)
/**
 * Ô nhập số có số lẻ (đơn giá, số lượng): đang gõ thì giữ nguyên chữ người dùng gõ (gõ được "506.018,52"),
 * rời ô thì định dạng lại. Không nhận số âm (trừ khi allowNegative). Trống → onChange(null). `step`: nút ▲▼ (và Ctrl + ↑ ↓).
 */
// [2026-12-29 03:04 PM Johnny Chu - Chu Hoàng Anh] S047-48 — chủ chốt 29/12 "sửa lõi cả hai": lõi hạ luật nhìn `.bz-num-input` về `:where()` (open-backend #1183)
//   ⇒ lớp `.input` của app thắng, đề xuất ở trên đã làm. Gate theo dist lõi đang ghim: có thì ô không nút ▲▼ là NumInput của lõi; ô có `step` giữ DOM app (.num-step).
/** Lõi đang ghim có luật nhìn ô số trong `:where()` (open-backend #1183) ⇒ dùng NumInput của lõi. 0.9.17 chưa có ⇒ bản app. */
export const O_SO_LOI = FORM_KIT_CSS.includes(':where(.bz-num-input)');
export function NumInput({ value, onChange, decimals = 4, allowNegative, blankZero = true, step, className = 'input num', ...rest }: {
  value: number | null | undefined; onChange: (v: number | null) => void; decimals?: number; allowNegative?: boolean; blankZero?: boolean;
  /** Có step: hiện nút ▲▼ tăng / giảm (bấm, hoặc giữ Ctrl + ↑ ↓ trong ô). Không âm trừ khi allowNegative. */
  step?: number;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const { t } = useT();
  const f = useFormat();
  const [text, setText] = useState<string | null>(null);
  const shown = numText(value, decimals, blankZero, f);
  const bump = (d: number) => { setText(null); onChange(numStep(value, d, decimals, allowNegative)); };
  if (O_SO_LOI && (!step || rest.disabled)) return <CoreNumInput {...rest} value={value} onChange={onChange} decimals={decimals} allowNegative={allowNegative} blankZero={blankZero} className={className} />;
  const input = <input {...rest} className={className} inputMode="decimal" value={text ?? shown}
    onFocus={(e) => { setText(shown); rest.onFocus?.(e); }}
    onBlur={(e) => { setText(null); rest.onBlur?.(e); }}
    onKeyDown={(e) => { if (step && e.ctrlKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); bump(e.key === 'ArrowUp' ? step : -step); } rest.onKeyDown?.(e); }}
    onChange={(e) => { const r = numTyped(e.target.value, decimals, allowNegative, f); setText(r.text); onChange(r.value); }} />;
  if (!step || rest.disabled) return input;
  return (
    <span className="num-step">
      {input}
      <span className="num-step-btns">
        <button type="button" tabIndex={-1} title={t('form.step_up', { step })} onClick={(e) => { e.stopPropagation(); bump(step); }}>▲</button>
        <button type="button" tabIndex={-1} title={t('form.step_down', { step })} onClick={(e) => { e.stopPropagation(); bump(-step); }}>▼</button>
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

/** Dòng phím tắt mặc định của hộp CHỨNG TỪ ở app (có F9 thêm nhanh); lõi mặc định chỉ "Ctrl + S - Ghi · Esc - Thoát". */
const PHIM_CHUNG_TU = 'F9 - Thêm nhanh khách hàng, nhà cung cấp, mặt hàng (khi đang ở ô chọn) · Ctrl + S - Ghi · Esc - Thoát';
/** Bộ chọn của app: phần tử bấm được khi đang xem / phần tử bị khoá khi đang xem (thêm vào bộ chọn của lõi). */
const DUOC_KHI_XEM = '.tab, .tabs, .btn-help';
const KHOA_KHI_XEM = '.picker-drop';

/**
 * Hộp thoại nhập liệu — bản của form-kit lõi (`Modal`), app nối các chỗ cắm (S047-48 đợt 3). `wide`: bản rộng cho phiếu có bảng nhiều cột.
 * `viewFirst` (bản ghi đã có): mở ở chế độ XEM — mọi ô nhập, nút thao tác trong thân bị khoá, chân hộp thoại chỉ có
 * [Sửa] [Thoát] (+ `viewActions`, ví dụ Xoá / In); bấm Sửa mới mở khoá và hiện chân hộp thoại của form (Ghi…).
 * Thẻ (tab), nút Hướng dẫn, liên kết và phần tử gắn data-view-ok vẫn bấm được khi đang xem.
 * Nút ở chân form gắn data-view-ok (Xoá, In, Huỷ phiếu…) tự hiện cả khi đang xem — không phải khai lại ở viewActions.
 * Mở bằng nút Sửa của thanh công cụ (openNextInEdit): vào thẳng chế độ sửa; bấm đúp dòng thì mở ở chế độ xem.
 * Phím tắt khi đang xem: Enter / F2 = Sửa. `viewAgain` (từ useViewAgain): Ghi xong bản ghi đã có thì gọi viewAgain[1]() — ở lại hộp thoại, quay về chế độ xem.
 * Ctrl + S: bấm nút chính (Ghi) ở chân hộp thoại khi đang sửa.
 * Esc / bấm nền: đóng; form đang sửa dở (đã gõ vào ô nhập của hộp) thì không đóng, nhắc ở chân (Q008-7, {@link xinDong}).
 * `voucher`: hộp thoại CHỨNG TỪ — gần toàn màn, tổng tiền chữ lớn góc trên phải, dòng phím tắt ở chân.
 *
 * Phần của app nối vào lõi: thu nhỏ xuống thanh dưới (WindowDock), ngăn Hướng dẫn, báo lỗi tại ô (useKiemLoi: thân, chân, bấm Ghi đang khoá),
 * "sửa dở" theo luật của app ({@link laOSuaDo}: ô tìm cột / hàng lọc / phễu của lưới app không tính), lớp cũ `modal-*` để CSS và mã đang dò vẫn khớp.
 */
export type { VoucherFrame } from '@bizcity/web-shell/form-kit';
export function Modal({ title, onClose, children, footer, wide, small, viewFirst, viewActions, onEdit, viewAgain, voucher, helpKey, giuNen }: { title: ReactNode; onClose: () => void; children: ReactNode; footer: ReactNode; wide?: boolean; /** [2026-12-04 Nguyễn Văn Thủy] HD — hộp nhỏ ~680px, cao theo nội dung (khai báo vài ô) (đóng góp) */ small?: boolean; viewFirst?: boolean; viewActions?: ReactNode; onEdit?: () => void; viewAgain?: ViewAgain; voucher?: { total?: number | null; totalLabel?: string; keys?: string }; /** Định danh hướng dẫn riêng; bỏ trống = tự sinh theo màn + tiêu đề. */ helpKey?: string;
  /** [2026-12-30 03:11 PM Nguyễn Văn Thủy] APPROVAL-FLOW — hộp đang thao tác dở (Trình duyệt…): bấm nền không đóng, chỉ đóng bằng nút (đóng góp) */ giuNen?: boolean }) {
  // Bấm nền: lõi đóng ngay lúc nhấn chuột, lúc nhả chuột rơi vào nút của hộp bên dưới (vd Sửa) → giữ hộp lại.
  const maskEl = useRef<HTMLElement | null>(null);
  const nenLuc = useRef(0);
  useEffect(() => {
    if (!giuNen) return;
    const bat = (e: MouseEvent) => { if (maskEl.current && e.target === maskEl.current) nenLuc.current = Date.now(); };
    window.addEventListener('mousedown', bat, true);
    return () => window.removeEventListener('mousedown', bat, true);
  }, [giuNen]);
  const dong = giuNen ? () => { if (Date.now() - nenLuc.current < 600) return; onClose(); } : onClose;
  const [help, setHelp] = useState<{ key: string; label: string } | null>(null);
  // Nút Sửa của thanh công cụ (openNextInEdit của app) ⇒ báo lõi mở thẳng chế độ sửa; app giữ trạng thái khoá song song cho báo lỗi tại ô.
  const [locked, setLocked] = useState(() => { const sua = Boolean(viewFirst) && takeEditIntent(); if (sua) coreOpenNextInEdit(); return Boolean(viewFirst) && !sua; });
  // [2026-12-21 05:16 PM Võ Hoàng] PHASE-047 — S047-48 đợt 1 (Q008-7): đã gõ vào ô của hộp ⇒ Esc / bấm nền không đóng; ghi xong (quay về xem) thì hết sửa dở (đóng góp)
  const [suaDo, setSuaDo] = useState(false);
  const danhDauSua = (e: SyntheticEvent) => { if (!suaDo && !locked && laOSuaDo(e.target as Element, (e.currentTarget as HTMLElement).closest('[role="dialog"]'))) setSuaDo(true); };
  const viewSignal = viewAgain?.[0] ?? 0;
  useEffect(() => { if (!viewSignal) return; setSuaDo(false); setLocked(true); }, [viewSignal]);
  // [2026-11-11 Nguyễn Văn Thủy] báo lỗi tại ô: bấm Ghi mà ô bắt buộc trống → tô đỏ, báo ở chân hộp thoại (đóng góp)
  const kl = useKiemLoi(locked);
  // Thu nhỏ xuống thanh dưới: ẩn bằng CSS, không gỡ — dữ liệu đang nhập còn nguyên.
  const dock = useDockWindow(dong);
  return (
    <DockScope>
      <CoreModal title={title} onClose={dong} footer={footer} wide={wide} small={small} viewFirst={viewFirst} viewActions={viewActions} viewAgain={viewAgain}
        onEdit={() => { setLocked(false); onEdit?.(); }}
        voucher={voucher && { ...voucher, keys: voucher.keys ?? PHIM_CHUNG_TU }}
        helpKey={helpKey} onHelp={setHelp}
        primarySelector=".btn-primary" buttonClass={{ primary: 'btn btn-primary', secondary: 'btn' }} viewOk={DUOC_KHI_XEM} lockAlso={KHOA_KHI_XEM}
        className={['modal', wide || voucher ? 'wide' : small ? 'small' : '', voucher ? 'chung-tu' : ''].filter(Boolean).join(' ')}
        maskClassName={`modal-mask${dock.minimized ? ' is-min' : ''}`}
        minimized={dock.minimized}
        headExtra={dock.top ? <MinimizeButton onClick={dock.minimize} /> : null}
        // Tên ô thu nhỏ lấy chữ của tiêu đề (không lấy "Chế độ xem" / tổng tiền ở đầu hộp).
        headRef={(el) => { dock.headRef.current = el?.querySelector<HTMLElement>('.bz-modal-title') ?? el; maskEl.current = el?.closest<HTMLElement>('.modal-mask') ?? null; }}
        dirty={suaDo}
        bodyRef={kl.body}
        bodyProps={{ className: 'modal-body', onInputCapture: (e) => { kl.bodyProps.onInputCapture(e); danhDauSua(e); }, onChangeCapture: (e) => { kl.bodyProps.onChangeCapture(e); danhDauSua(e); } }}
        footProps={{ className: 'modal-foot', onClickCapture: kl.footProps.onClickCapture, onClick: kl.footProps.onClick }}
        footBanner={kl.banner}
        onBlockedSave={(btn) => { kl.kiem(btn); }}>
        {children}
      </CoreModal>
      {help && <Suspense fallback={null}><HelpDrawerLazy guideKey={help.key} label={help.label} onClose={() => setHelp(null)} /></Suspense>}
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

/** Ghi xong bản ghi đã có: `const viewAgain = useViewAgain()`, truyền `<Modal viewAgain={viewAgain}>`, lưu xong gọi `viewAgain[1]()` thay cho onClose(). Bản của lõi. */
export const useViewAgain = coreUseViewAgain;

/** Ô nhập có nhãn — bản của form-kit lõi (`Field`: lớp `bz-field`, dấu sao `bz-req`, dấu ? của lõi, lỗi `bz-invalid` + chữ dưới ô).
 *  `truong` = tên trường gửi lên máy chủ (vd "name"): lỗi máy chủ của trường đó tô đỏ đúng ô này (lõi ghi ở `data-field`). */
// [2026-11-09 07:00 PM Nguyễn Văn Thủy] PHASE-026 — Field.tip: giải thích để ở chú thích rê chuột, màn gọn chữ (đóng góp)
// [2026-12-23 11:00 AM Võ Hoàng] S047-48 — đợt 3: Field là bản của lõi; giữ tên tham số `truong` của app (đóng góp)
export function Field({ truong, ...p }: { label: string; children: ReactNode; full?: boolean; hint?: string; tip?: string; /** Lỗi của ô (viền đỏ + chữ đỏ dưới ô). */ error?: string | null; truong?: string }) {
  return <CoreField {...p} name={truong} />;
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
