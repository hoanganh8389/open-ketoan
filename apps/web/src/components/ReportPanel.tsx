/**
 * Bố cục màn sổ / báo cáo như phần mềm kế toán để bàn: bảng lọc dọc bên trái, lưới bên phải.
 *   ReportSideLayout  khung hai cột (bảng lọc | nội dung); kéo thanh giữa để đổi bề rộng bảng lọc (nhớ theo máy).
 *                     Bảng lọc luôn vừa chiều cao màn hình: danh sách chi nhánh co lại, nút Tìm kiếm / Xuất / In luôn thấy.
 *   SideField         một ô lọc: nhãn bên trái, ô nhập bên phải
 *   BranchCheckList   danh sách chi nhánh (mã, tên) có ô "Chọn" (tích để xem; tích hết = tất cả)
 *   SideActions       nút Tìm kiếm / Xuất / In ở cuối bảng lọc
 * Dùng chung cho Sổ nhật ký chung, Sổ cái, Sổ chi tiết tài khoản… để các màn cùng một kiểu.
 * [2026-11-11 Nguyễn Văn Thủy] Hai cách đặt bảng tham số (đóng góp):
 *   - Ngăn kéo (mặc định ở giao diện Xanh): báo cáo chiếm trọn bề ngang; dòng trên cùng tóm tắt tham số đang xem + nút
 *     "Chọn tham số" mở ngăn kéo bên phải; bấm Tìm kiếm / Xem trong ngăn kéo thì ngăn tự đóng.
 *   - Ghim bên trái (mặc định không ghim). Nút ghim trong ngăn kéo / trên bảng lọc để đổi, nhớ theo máy.
 *   Bảng tham số luôn được dựng (chỉ ẩn), nên đóng / mở không mất các ô đang chọn.
 */
import { PERIOD_PRESETS, presetOf } from '@/lib/format';
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useLocation } from 'react-router-dom';
import { FileSpreadsheet, Pin, PinOff, Printer, Search, SlidersHorizontal, X } from 'lucide-react';
import { useBranches } from './filters';
import { FilterPanelCtx, useFilterPanel, type FilterPanelContext } from './filterPanel';
// [2026-11-03 10:39 AM Nguyễn Văn Thủy] SDTC — bảng lọc chi nhánh / kho thêm thẻ Cây theo sơ đồ tổ chức (tích cha tích hết con, tới kho)
import { CayDonVi } from './CayDonVi';
import { catTheoPhamVi, duongMo, tatCaCn, useCayTheoLamViec, useGioiHanCn } from '@/lib/orgUnits';
import { useAuth } from '@/lib/auth';
import { useWorkBranch } from '@/lib/workBranch';
import { BoThamSo, BranchBridgeCtx, type BoThamSoProps, type BranchBridge } from './BoThamSo';
import { LocChuanCtx, useDangKyLoc, type LocChuan, type LocChuanContext } from './locChuan';
import { ONhom, ThanhLocChuan } from './ThanhLocChuan';
import { NgayInput } from '@/components/NgayInput';

/**
 * Bề rộng bảng lọc (nhớ theo máy): mặc định 240px để nhường chỗ cho bảng số liệu; kéo rộng tới 600px,
 * kéo hẹp dưới 120px thì thu gọn hẳn (0). Nút trên thanh kéo thu gọn / mở lại; bấm đúp thanh kéo cũng vậy.
 */
const WIDTH_KEY = 'ketoan.rp.w';
const DEFAULT_W = 240;
const MIN_W = 160;
const readWidth = () => {
  try { const v = localStorage.getItem(WIDTH_KEY); const w = Number(v); return v !== null && (w === 0 || (w >= MIN_W && w <= 600)) ? w : DEFAULT_W; } catch { return DEFAULT_W; }
};
const saveWidth = (w: number) => { try { localStorage.setItem(WIDTH_KEY, String(w)); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ (chế độ riêng tư / đầy) — chỉ mất phần ghi nhớ giao diện */ } };
// [2026-12-07 03:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8: cột trái (`cotTrai`) theo khung Nhóm hàng của DM10 — thẻ riêng, nút « thu gọn ở đầu cột,
// thu gọn còn nút dọc "» …" để mở lại, kéo mép phải để giãn / co; nhớ theo máy, mọi khung đang mở cùng đổi (đóng góp)
const COT_MO_KEY = 'ketoan.rp.cot-mo';
const COT_RONG_KEY = 'ketoan.rp.cot-rong';
const COT_EVENT = 'ketoan-rp-cot';
const readCot = (): { mo: boolean; w: number } => {
  try {
    const w = Number(localStorage.getItem(COT_RONG_KEY));
    return { mo: localStorage.getItem(COT_MO_KEY) !== '0', w: w >= MIN_W && w <= 600 ? w : 260 };
  } catch { return { mo: true, w: 260 }; }
};
/** Trạng thái mở / bề rộng cột trái: nhớ theo máy; mọi khung cột trái đang dựng (vd các thẻ ẩn của một màn) đổi theo. */
function useCotTrai() {
  const [cot, setCot] = useState(readCot);
  useEffect(() => {
    const on = () => setCot(readCot());
    window.addEventListener(COT_EVENT, on);
    return () => window.removeEventListener(COT_EVENT, on);
  }, []);
  const luu = (mo: boolean, w: number) => {
    setCot({ mo, w });
    try { localStorage.setItem(COT_MO_KEY, mo ? '1' : '0'); localStorage.setItem(COT_RONG_KEY, String(w)); } catch { /* máy chặn lưu: chỉ nhớ phiên này */ } // nuot-loi: trình duyệt chặn bộ nhớ — cột trái chỉ nhớ trong phiên
    window.dispatchEvent(new Event(COT_EVENT));
  };
  const keo = (e: React.MouseEvent) => {
    e.preventDefault();
    const x0 = e.clientX, w0 = cot.w;
    document.body.style.userSelect = 'none'; // kéo không bôi đen chữ
    let w = w0;
    const move = (ev: MouseEvent) => { w = Math.min(600, Math.max(MIN_W, w0 + ev.clientX - x0)); setCot({ mo: true, w }); };
    const up = () => { document.body.style.userSelect = ''; window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); luu(true, w); };
    window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
  };
  return { ...cot, luu, keo };
}
const GHIM_KEY = 'ketoan.rp.ghim';
const readGhim = () => { try { const v = localStorage.getItem(GHIM_KEY); return v === '1'; } catch { return true; } };

const dmy = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}` : v);
/** Đọc tham số đang chọn từ bảng lọc (nhãn + giá trị ô) để hiện một dòng tóm tắt trên báo cáo. */
/** Nhãn của ô kỳ: đã có ở thanh lọc chuẩn thì không lặp lại trong phần tóm tắt. */
const NHAN_KY = new Set(['Kỳ', 'Từ ngày', 'Đến ngày']);
function tomTat(panel: HTMLElement | null, bo: { ky?: boolean; cn?: boolean } = {}): string[] {
  if (!panel) return [];
  const out: string[] = [];
  const fields = panel.querySelectorAll<HTMLElement>('.rp-field, .rp-filters .field');
  fields.forEach((f) => {
    const label = (f.querySelector(':scope > span, :scope > label')?.textContent ?? '').trim();
    const ctl = f.querySelector<HTMLInputElement | HTMLSelectElement>('select, input:not([type=checkbox]):not([type=radio])');
    if (!label || !ctl) return;
    if (bo.ky && NHAN_KY.has(label)) return;
    // [2026-12-14 11:17 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-19: "Tuỳ chọn" của ô kỳ nhận bằng dấu trên option, không bằng chữ
    if (ctl instanceof HTMLSelectElement && ctl.selectedOptions[0]?.dataset.khongTomTat !== undefined) return;
    let v = ctl instanceof HTMLSelectElement ? ctl.selectedOptions[0]?.text ?? '' : ctl.value;
    v = dmy(v.trim());
    if (!v || /^(—|-)/.test(v)) return;
    out.push(`${label}: ${v}`);
  });
  // [2026-11-13 Nguyễn Văn Thủy] ô tích đang bật (vd Cộng gộp các bút toán giống nhau) cũng hiện thành nhãn (đóng góp)
  panel.querySelectorAll<HTMLLabelElement>('label.checkbox').forEach((l) => {
    if (l.closest('.rp-branches')) return;
    const box = l.querySelector<HTMLInputElement>('input[type=checkbox]');
    const text = (l.textContent ?? '').trim();
    if (box?.checked && text) out.push(text);
  });
  const list = bo.cn ? null : panel.querySelector('.rp-branches');
  if (list) {
    const boxes = [...list.querySelectorAll<HTMLInputElement>('.rp-branch input[type=checkbox]')];
    const on = boxes.filter((b) => b.checked).length;
    if (boxes.length) out.push(on === boxes.length ? 'Tất cả chi nhánh' : `Chi nhánh: ${on}/${boxes.length}`);
  }
  return out.slice(0, 8);
}

// [2026-12-07 10:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-097 G2: `ghim` = màn luôn ghim bảng lọc bên trái, không đổi lựa chọn chung của máy (đóng góp)
// [2026-12-07 01:26 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B7: `cotTrai` = cột trái chỉ chứa nội dung của màn (ô chọn, số tổng); bộ lọc ở thanh ngang (Tìm kiếm · In · Tất cả bộ lọc), ô lọc riêng + bộ tham số trong ngăn kéo; không truyền → như cũ (đóng góp)
export function ReportSideLayout({ panel, children, boThamSo, ghim: ghimCo, cotTrai, tenCotTrai = 'Chọn xem', locTrai }: { panel: ReactNode; children: ReactNode; /** Bộ tham số đã lưu (đầu bảng tham số). */ boThamSo?: BoThamSoProps; /** Màn luôn ghim bảng lọc bên trái (không có nút Bỏ ghim). */ ghim?: boolean;
  /** Cột trái cố định của màn (ô chọn, số tổng…); có thì bộ lọc chỉ ở thanh ngang + ngăn kéo "Tất cả bộ lọc", bỏ qua `ghim`. */ cotTrai?: ReactNode;
  /** Tên đầu thẻ cột trái (nút thu gọn / mở lại dùng tên này). */ tenCotTrai?: string;
  /** Ô lọc chính đặt đầu cột trái (có `cotTrai`): có thì bỏ thanh lọc ngang — Tìm kiếm · In · Bộ lọc khác · Nhóm hàng nằm ở cột trái. */ locTrai?: ReactNode }) {
  const cot = useCotTrai();
  const [width, setWidth] = useState(readWidth);
  const [ghimMay, setGhim] = useState(readGhim);
  const coCot = cotTrai !== undefined && cotTrai !== null;
  const ghim = !coCot && (Boolean(ghimCo) || ghimMay);
  const [mo, setMo] = useState(false);
  const [tt, setTt] = useState<string[]>([]);
  // [2026-11-25 Nguyễn Văn Thủy] UX TOÀN HỆ THỐNG — ô lọc chuẩn (chi nhánh · kỳ · nhóm hàng) đăng ký về đây, hiện ở thanh ngoài (đóng góp)
  const [loc, setLoc] = useState<LocChuan>({});
  const locCtx = useMemo<LocChuanContext>(() => ({ dat: (k, n) => setLoc((cur) => ({ ...cur, [k]: n ?? undefined })) }), []);
  const bo = { ky: Boolean(loc.ky), cn: Boolean(loc.cn) };
  const doc = () => tomTat(panelRef.current, bo);
  /** Tham số khác mặc định ("Tất cả…", "Mọi…" không tính). */
  const ttLoc = tt.filter((x) => { const i = x.indexOf(': '); return i > 0 && !/^(Tất cả|Mọi|—)/i.test(x.slice(i + 2)); });
  // Ô chi nhánh trong bảng tham số tự đăng ký: có thì khối Bộ tham số hiện cả ở màn chưa nối bộ tham số riêng.
  const bridge = useRef<BranchBridge | null>(null);
  const [coCN, setCoCN] = useState(false);
  const reg = useCallback((b: BranchBridge | null) => { bridge.current = b; setCoCN(Boolean(b)); }, []);
  const khoiBo = boThamSo || coCN ? <BoThamSo {...(boThamSo ?? {})} bridge={bridge} /> : null;
  panel = <BranchBridgeCtx.Provider value={reg}>{panel}</BranchBridgeCtx.Provider>;
  const doiGhim = () => { const g = !ghim; setGhim(g); setMo(false); try { localStorage.setItem(GHIM_KEY, g ? '1' : '0'); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ (chế độ riêng tư / đầy) — chỉ mất phần ghi nhớ giao diện */ } };
  // Tóm tắt tham số: đọc lại sau khi vẽ và khi đóng ngăn kéo.
  useEffect(() => { if (ghim) return; const t = setTimeout(() => setTt(doc()), 300); return () => clearTimeout(t); }, [ghim, mo, bo.ky, bo.cn]);
  // [2026-11-11 Nguyễn Văn Thủy] màn đổi tham số bằng mã (bấm tờ khai đã lưu, mở từ danh sách…): đọc lại tóm tắt khi bảng tham số vẽ lại (đóng góp)
  useEffect(() => {
    if (ghim) return;
    const t = setTimeout(() => { const next = doc(); setTt((cur) => (cur.join('|') === next.join('|') ? cur : next)); }, 150);
    return () => clearTimeout(t);
  }, [panel, ghim]);
  // Bấm nút chính (Tìm kiếm / Xem) trong ngăn kéo: đóng ngăn, báo cáo hiện trọn bề ngang.
  const onPanelClick = (e: React.MouseEvent) => {
    if (ghim) return;
    const b = (e.target as HTMLElement).closest('button');
    if (b && b.classList.contains('btn-primary') && b.closest('.rp-actions')) setTimeout(() => { setMo(false); setTt(doc()); }, 50);
  };
  useEffect(() => {
    if (!mo) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.modal-mask')) setMo(false); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [mo]);
  const lastOpen = useRef(width || DEFAULT_W);
  const [maxH, setMaxH] = useState<number | undefined>();
  // Màn hẹp: bảng lọc xếp trên nội dung, bấm "Bộ lọc" để thu gọn / mở.
  const [mOpen, setMOpen] = useState(true);
  const panelRef = useRef<HTMLElement>(null);
  const collapsed = width === 0;
  const toggle = () => {
    const w = collapsed ? lastOpen.current || DEFAULT_W : 0;
    if (!collapsed) lastOpen.current = width;
    setWidth(w);
    saveWidth(w);
  };

  // Chiều cao bảng lọc = từ mép trên của nó tới đáy cửa sổ.
  // Tính lại mỗi lần vẽ (thẻ số tổng hiện ra sau làm bảng tụt xuống), khi đổi cỡ cửa sổ và khi cuộn (bảng dính đầu trang).
  // Đo theo khung hai cột và vùng cuộn, không đo chính bảng lọc: cuộn tới đáy, bảng dính bị đẩy lên theo chiều cao của nó,
  // đo nó thì chiều cao lại tăng, lặp mãi (trang trắng).
  const measure = () => {
    const el = panelRef.current;
    const box = el?.parentElement;
    if (!el || !box) return undefined;
    const scroller = el.closest('.ws-panel');
    const top = Math.max(box.getBoundingClientRect().top, (scroller ? scroller.getBoundingClientRect().top : 0) + 8);
    return Math.max(320, Math.floor(window.innerHeight - top - 12));
  };
  const fitRef = useRef(() => {});
  fitRef.current = () => { const h = measure(); if (h !== undefined) setMaxH((old) => (old !== undefined && Math.abs(old - h) < 2 ? old : h)); };
  useLayoutEffect(() => { fitRef.current(); });
  useLayoutEffect(() => {
    const fit = () => fitRef.current();
    window.addEventListener('resize', fit);
    window.addEventListener('scroll', fit, true);
    return () => { window.removeEventListener('resize', fit); window.removeEventListener('scroll', fit, true); };
  }, []);

  const startDrag = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    const x0 = e.clientX;
    const w0 = width;
    let w = w0;
    const move = (ev: MouseEvent) => {
      const raw = w0 + ev.clientX - x0;
      w = raw < 120 ? 0 : Math.min(600, Math.max(MIN_W, raw));
      setWidth(w);
    };
    const up = () => {
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseup', up);
      document.body.style.cursor = '';
      if (w) lastOpen.current = w;
      saveWidth(w);
    };
    document.body.style.cursor = 'col-resize';
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
  };

  // NT-BH-099 B7: nút In ở thanh ngang = nút In của bảng lọc (nút phụ cuối cùng — sau Xuất; màn có thể tự đặt cách in), không có thì in trang.
  const timNgoai = () => { const b = panelRef.current?.querySelector<HTMLButtonElement>('.rp-actions .btn-primary'); if (b) { b.click(); setTimeout(() => setTt(doc()), 50); } };
  // [2026-12-07 05:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8 (8, 9): `locTrai` — bỏ thanh lọc ngang; cột trái: ô lọc, hàng nút Tìm kiếm + In (có biểu tượng), Bộ lọc khác (ngăn kéo: ô lọc riêng + bộ lọc đã lưu), Nhóm hàng nếu màn có (đóng góp)
  const coLocTrai = coCot && locTrai !== undefined && locTrai !== null;
  const inNgoai = () => { const ds = panelRef.current?.querySelectorAll<HTMLButtonElement>('.rp-actions .btn:not(.btn-primary)'); const b = ds?.[ds.length - 1]; if (b) b.click(); else window.print(); };
  if (!ghim) {
    return (
      <LocChuanCtx.Provider value={locCtx}>
      <div className="rp-layout rp-keo">
        {/* [2026-11-25 Nguyễn Văn Thủy] thanh gọn một dòng: chỉ hiện bộ lọc khác mặc định; đủ bộ lọc ở "Tất cả bộ lọc" (đóng góp) */}
        {!coLocTrai && <ThanhLocChuan loc={loc}
          khac={<div className="rp-tt" title="Bộ lọc khác đang áp — sửa ở Tất cả bộ lọc">{ttLoc.map((x) => <span key={x}>{x}</span>)}</div>}
          // [2026-11-26 06:45 PM Nguyễn Văn Thủy] UX — nút Tìm kiếm ra ngay thanh lọc (bấm nút Tìm kiếm của bảng lọc), Tất cả bộ lọc chỉ để lọc nâng cao (đóng góp)
          nutThamSo={<><button type="button" className="btn btn-sm btn-primary rp-tim-ngoai" title="Tìm kiếm theo bộ lọc đang chọn (lấy số liệu mới nhất)"
            onClick={timNgoai}><Search size={14} /> Tìm kiếm</button>
            {coCot && <button type="button" className="btn btn-sm nut-in-thanh" onClick={inNgoai} title="In báo cáo đang xem"><Printer size={14} /> In</button>}
            <button type="button" className="btn btn-sm rp-chon" onClick={() => setMo(true)}
            title={['Mọi bộ lọc của màn xếp dọc (chi nhánh, kỳ, nhà cung cấp, trạng thái…) và bộ lọc đã lưu', ...(tt.length ? ['', 'Đang chọn:', ...tt] : [])].join('\n')}>
            <SlidersHorizontal size={14} /> Tất cả bộ lọc{ttLoc.length ? <span className="tlc-dem">{ttLoc.length}</span> : null}</button></>} />}
        {mo && <div className="rp-keo-mask" onMouseDown={() => setMo(false)} />}
        <aside className={`rp-panel rp-keo-panel${mo ? ' mo' : ''}`} ref={panelRef} onClickCapture={onPanelClick} aria-hidden={!mo}>
          <div className="rp-keo-head">
            <b>{coLocTrai ? 'Bộ lọc khác' : 'Tất cả bộ lọc'}</b>
            {!coCot && <button type="button" className="btn btn-sm btn-ghost" onClick={doiGhim} title="Ghim bảng tham số bên trái màn (như trước)"><Pin size={14} /> Ghim bên trái</button>}
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setMo(false)} aria-label="Đóng" title="Đóng (Esc)"><X size={16} /></button>
          </div>
          {khoiBo}
          {panel}
        </aside>
        {coCot ? (
          // NT-BH-099 B8: hai thẻ như DM10 (khung Nhóm hàng | bảng) — CSS chung .acc17; thu gọn chỉ ẩn (ô chọn, chi nhánh, kỳ không mất giá trị)
          <div className="acc17 rp-cot" style={{ gridTemplateColumns: `${cot.mo ? cot.w : 28}px minmax(0, 1fr)` }}>
            <aside className="card acc17-tree rp-cot-trai" style={{ display: cot.mo ? 'flex' : 'none', flexDirection: 'column', gap: 8, minWidth: 0, position: 'sticky', top: 0, maxHeight: maxH }}>
              <div className="acc17-tree-head row" style={{ alignItems: 'center', marginBottom: 0 }}>
                <span>{tenCotTrai}</span>
                <button type="button" className="btn btn-xs" style={{ marginLeft: 'auto' }} title={`Thu gọn khung ${tenCotTrai.toLowerCase()}`} onClick={() => cot.luu(false, cot.w)}>«</button>
              </div>
              <BranchBridgeCtx.Provider value={reg}>
                {coLocTrai && (
                  <>
                    {locTrai}
                    {loc.nhom && <div className="rp-cot-nhom"><ONhom nguon={loc.nhom} /></div>}
                    <div className="row" style={{ gap: 6, alignItems: 'center' }}>
                      <button type="button" className="btn btn-sm btn-primary" onClick={timNgoai} title="Tìm kiếm theo bộ lọc đang chọn (lấy số liệu mới nhất)"><Search size={14} /> Tìm kiếm</button>
                      <button type="button" className="btn btn-xs nut-in-thanh" onClick={inNgoai} title="In báo cáo đang xem"><Printer size={12} /> In</button>
                    </div>
                    <button type="button" className="btn btn-xs btn-ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setMo(true)}
                      title={['Bộ lọc riêng của báo cáo và bộ lọc đã lưu', ...(ttLoc.length ? ['', 'Đang chọn:', ...ttLoc] : [])].join('\n')}>
                      <SlidersHorizontal size={12} /> Bộ lọc khác{ttLoc.length ? <span className="tlc-dem">{ttLoc.length}</span> : null}</button>
                    <hr style={{ border: 0, borderTop: '1px solid var(--line-soft, #e3e8ee)', margin: '2px 0', width: '100%' }} />
                  </>
                )}
                {cotTrai}
              </BranchBridgeCtx.Provider>
              <div title="Kéo để giãn / co" onMouseDown={cot.keo} style={{ position: 'absolute', top: 0, right: -6, width: 10, height: '100%', cursor: 'col-resize' }} />
            </aside>
            {!cot.mo && (
              <button type="button" className="card rp-cot-mo" title={`Mở khung ${tenCotTrai.toLowerCase()}`} onClick={() => cot.luu(true, cot.w)}
                style={{ height: 160, padding: 0, cursor: 'pointer', writingMode: 'vertical-rl', fontWeight: 600 }}>» {tenCotTrai}</button>
            )}
            <div className="card acc17-main rp-main">{children}</div>
          </div>
        ) : <div className="rp-main">{children}</div>}
      </div>
      </LocChuanCtx.Provider>
    );
  }

  return (
    <LocChuanCtx.Provider value={locCtx}>
    <ThanhLocChuan loc={loc} />
    <div className={`rp-layout${collapsed ? ' collapsed' : ''}${mOpen ? '' : ' m-closed'}`} style={{ gridTemplateColumns: `${width}px 12px minmax(0, 1fr)` }}>
      <button type="button" className="rp-mtoggle" onClick={() => setMOpen((x) => !x)}>{mOpen ? '▾' : '▸'} Bộ lọc</button>
      <aside className="rp-panel" ref={panelRef} style={ghimCo ? { height: maxH, overflowY: 'auto' } : { height: maxH }}>
        {!ghimCo && <button type="button" className="rp-boghim" onClick={doiGhim} title="Bỏ ghim: bảng tham số thành ngăn kéo bên phải, báo cáo rộng hết màn"><PinOff size={12} /> Bỏ ghim</button>}
        {khoiBo}
        {panel}
      </aside>
      <div className="rp-split" onMouseDown={startDrag} onDoubleClick={toggle} title="Kéo để đổi bề rộng bảng lọc; kéo hết sang trái hoặc bấm nút để thu gọn">
        <button type="button" className="rp-toggle" onClick={toggle} title={collapsed ? 'Mở bảng lọc' : 'Thu gọn bảng lọc'}>{collapsed ? '›' : '‹'}</button>
      </div>
      <div className="rp-main">{children}</div>
    </div>
    </LocChuanCtx.Provider>
  );
}

/** Bảng lọc bên trái: ô Kỳ (chọn nhanh Hôm nay, Tháng này, Quý này…) + Từ ngày + Đến ngày. */
export function SideKy({ from, to, onChange, dangKy = true }: { from: string; to: string; onChange: (from: string, to: string) => void; /** false: màn tự đăng ký (DangKyLoc) giá trị đang áp. */ dangKy?: boolean }) {
  useDangKyLoc('ky', dangKy ? { from, to, onChange } : null, `${from}|${to}`);
  return (
    <>
      <SideField label="Kỳ">
        <select className="select input chon-ky" value={presetOf(from, to)} onChange={(e) => { const p = PERIOD_PRESETS.find((x) => x.key === e.target.value); if (p) onChange(...p.range()); }}>
          <option value="" data-khong-tom-tat="">Tuỳ chọn</option>
          {PERIOD_PRESETS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
        </select>
      </SideField>
      <SideField label="Từ ngày"><NgayInput className="input" value={from} onChange={(e) => onChange(e.target.value, to)} /></SideField>
      <SideField label="Đến ngày"><NgayInput className="input" value={to} min={from} onChange={(e) => onChange(from, e.target.value)} /></SideField>
    </>
  );
}

export function SideField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="rp-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

/** Giá trị "không chọn chi nhánh nào" của BranchCheckList (bấm Tìm kiếm thì báo phải chọn). */
export const BRANCH_NONE = '-';

/** Bấm Tìm kiếm mà chưa tích chi nhánh nào: báo và không tìm. Trả về true nếu được tìm. */
export function branchesPicked(branchCodes: string): boolean {
  if (branchCodes !== BRANCH_NONE) return true;
  window.alert('Chưa chọn chi nhánh. Hãy tích ít nhất một chi nhánh.');
  return false;
}

/** Chi nhánh đã tích của từng màn (nhớ theo máy, mỗi màn một chỗ). */
const pickedKey = (pathname: string) => `ketoan.cn.chon:${pathname}`;
/** Mã kho đã tích của từng màn. */
const whKey = (pathname: string) => `ketoan.kho.chon:${pathname}`;

/**
 * Chi nhánh: value là các mã cách nhau dấu phẩy; rỗng = tất cả (mọi ô đều tích); BRANCH_NONE = không chi nhánh nào.
 * Ô tìm lọc theo mã hoặc tên.
 * Nhớ theo màn: lần sau mở lại màn, các ô tích như lần trước (onRestore nhận giá trị nhớ; mặc định gọi onChange).
 *   Màn mở kèm chi nhánh chỉ định sẵn (bấm từ màn khác sang) thì không lấy giá trị nhớ.
 * Bộ chi nhánh đã lưu: chọn ở khối "Bộ tham số" đầu bảng tham số (dùng mọi màn) — ô này tự đăng ký với khối đó.
 */
export function BranchCheckList({ value, onChange, onRestore }: { value: string; onChange: (v: string) => void; onRestore?: (v: string) => void }) {
  const { data: raw = [] } = useBranches();
  // [2026-11-26 07:00 PM Nguyễn Văn Thủy] UX — chỉ chi nhánh đang làm việc và con cháu (đóng góp)
  const { allowed } = useCayTheoLamViec();
  // Chỉ chi nhánh đang dùng (chi nhánh đã ngừng / mã cũ sau khi đổi mã không hiện); chi nhánh ngừng mà đang được chọn thì
  // vẫn giữ để bỏ tích được. Không tích gì (= tất cả) thì báo cáo vẫn gồm số liệu cũ của chi nhánh đã ngừng.
  const data = useMemo(() => {
    const sel = new Set(value && value !== BRANCH_NONE ? value.split(',') : []);
    return raw.filter((b) => (b.isActive !== false || sel.has(b.code)) && (!allowed || allowed.includes(b.code)));
  }, [raw, value, allowed]);
  const { pathname } = useLocation();
  const keyRef = useRef(pickedKey(pathname));
  const restored = useRef(false);
  const [text, setText] = useState('');
  const all = data.map((b) => b.code);
  const picked = useMemo(() => new Set(value === BRANCH_NONE ? [] : value ? value.split(',') : all), [value, all.join(',')]);

  useLayoutEffect(() => {
    if (restored.current) return;
    restored.current = true;
    if (value) return;
    try {
      const v = localStorage.getItem(keyRef.current);
      if (v && v !== BRANCH_NONE && v !== value) (onRestore ?? onChange)(v);
    } catch { /* nuot-loi: trình duyệt chặn bộ nhớ (chế độ riêng tư / đầy) — dùng mặc định */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!restored.current || value === BRANCH_NONE) return;
    try { if (value) localStorage.setItem(keyRef.current, value); else localStorage.removeItem(keyRef.current); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ (chế độ riêng tư / đầy) — chỉ mất phần ghi nhớ giao diện */ }
  }, [value]);

  const q = text.trim().toLowerCase();
  const shown = data.filter((b) => !q || b.code.toLowerCase().includes(q) || b.name.toLowerCase().includes(q));
  const emit = (s: Set<string>) => onChange(s.size === all.length ? tatCaCn(allowed, all) : s.size === 0 ? BRANCH_NONE : all.filter((c) => s.has(c)).join(','));
  useGioiHanCn(value, onChange, all, allowed, BRANCH_NONE);
  const toggle = (code: string) => { const s = new Set(picked); if (s.has(code)) s.delete(code); else s.add(code); emit(s); };
  const allOn = all.length > 0 && picked.size === all.length;

  // Đăng ký với khối Bộ tham số: lấy chi nhánh đang tích (rỗng = tất cả), tích lại theo bộ đã lưu.
  const reg = useContext(BranchBridgeCtx);
  const live = useRef({ picked, all, emit });
  live.current = { picked, all, emit };
  useEffect(() => {
    if (!reg) return undefined;
    reg({
      get: () => (live.current.picked.size === live.current.all.length ? [] : live.current.all.filter((c) => live.current.picked.has(c))),
      set: (codes) => live.current.emit(new Set(codes.filter((c) => live.current.all.includes(c)))),
    });
    return () => reg(null);
  }, [reg]);

  return (
    <div className="rp-branches">
      <div className="rp-branches-head">
        <input className="input" placeholder="Tìm mã, tên chi nhánh" value={text} onChange={(e) => setText(e.target.value)} />
        <label className="checkbox" title="Tích / bỏ tích tất cả"><input type="checkbox" checked={allOn} onChange={() => onChange(allOn ? BRANCH_NONE : tatCaCn(allowed, all))} /> Chọn</label>
      </div>
      <div className="rp-branches-list">
        {shown.map((b) => (
          <label key={b.code} className="rp-branch" title={`${b.code} — ${b.name}`}>
            <span className="mono rp-branch-code">{b.code}</span>
            <span className="rp-branch-name">{b.name}</span>
            <input type="checkbox" checked={picked.has(b.code)} onChange={() => toggle(b.code)} />
          </label>
        ))}
        {shown.length === 0 && <div className="muted" style={{ padding: 6 }}>Không thấy chi nhánh nào</div>}
      </div>
      <div className="rp-branches-foot">
        <span className="muted">{allOn ? `Tất cả ${all.length} chi nhánh` : picked.size === 0 ? 'Chưa chọn chi nhánh nào' : `Đang chọn ${picked.size} / ${all.length}`}</span>
      </div>
    </div>
  );
}

// [2026-12-07 05:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8 (12): chi nhánh dạng cây theo sơ đồ tổ chức, cắt theo chi nhánh đang làm việc ∩ phạm vi quyền (đóng góp)
/**
 * Chi nhánh dạng cây (cùng giá trị BranchCheckList: mã cách nhau dấu phẩy, rỗng = tất cả, BRANCH_NONE = không chi nhánh nào).
 * Chỉ hiện chi nhánh trong phạm vi: cây chi nhánh đang làm việc (useCayTheoLamViec) ∩ phạm vi quyền của người dùng (quyền gán theo chi nhánh).
 * Tích nút cha = cả nhánh con; ô gạch ngang khi chọn một phần; ô tìm giữ nút cha của dòng khớp; chỉ vẽ nhánh đang mở (400+ cửa hàng vẫn nhẹ).
 * Mở sẵn đường tới chi nhánh đang chọn (khi không chọn tất cả) hoặc chi nhánh đang làm việc. Danh sách ẩn bên dưới giữ việc nhớ chọn theo màn + Bộ tham số.
 */
export function CayChiNhanhLoc({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { tree: cayLamViec, allowed } = useCayTheoLamViec();
  const phamVi = useAuth().user?.branches ?? null;
  const tree = useMemo(() => catTheoPhamVi(cayLamViec, phamVi), [cayLamViec, phamVi]);
  const all = useMemo(() => (tree?.branches ?? []).filter((b) => b.orgCode).map((b) => b.code), [tree]);
  /** Có cắt (phạm vi quyền hoặc chi nhánh đang làm việc) → "tất cả" = đúng các mã trong cây; không cắt → '' (mọi chi nhánh). */
  const gioiHan = phamVi || allowed ? all : null;
  const w = useWorkBranch();
  const picked = value === BRANCH_NONE ? [] : value ? value.split(',') : all;
  const moSan = useMemo(() => duongMo(tree, value && value !== BRANCH_NONE ? value.split(',') : w ? [w] : []), [tree, value === '' ? '' : 'x', w]); // eslint-disable-line react-hooks/exhaustive-deps
  useGioiHanCn(value, onChange, all, gioiHan, BRANCH_NONE);
  return (
    <>
      <CayDonVi key={tree ? 'co' : 'chua'} tree={tree} showBranches checkable height={360} openLevel={1} moSan={moSan} nhanChonTat="Chọn tất cả trong phạm vi" picked={picked}
        onPick={(b) => onChange(b.length === 0 ? BRANCH_NONE : b.length === all.length ? tatCaCn(gioiHan, all) : all.filter((c) => b.includes(c)).join(','))} />
      <div style={{ display: 'none' }}><BranchCheckList value={value} onChange={onChange} /></div>
    </>
  );
}

/** print: nút In có chọn mẫu (PrintButton) của màn; không truyền thì In là in nguyên màn hình. */
export function SideActions({ onSearch, onExport, busy, print }: { onSearch: () => void; onExport?: () => void; busy?: boolean; print?: ReactNode }) {
  const qc = useQueryClient();
  // Tìm kiếm luôn lấy số liệu MỚI từ máy chủ (chứng từ đẩy vào tức thời), kể cả khi điều kiện lọc không đổi.
  const search = () => { onSearch(); void qc.invalidateQueries({ type: 'active' }); };
  return (
    <div className="rp-actions">
      <button type="button" className="btn btn-primary" onClick={search} disabled={busy}><Search size={14} /> Tìm kiếm</button>
      <div className="rp-actions-row">
        <button type="button" className="btn" onClick={onExport} disabled={!onExport} title={onExport ? undefined : 'Báo cáo này chưa có xuất Excel'}><FileSpreadsheet size={14} /> Xuất</button>
        {print ?? <button type="button" className="btn nut-in-thanh" onClick={() => window.print()}><Printer size={14} /> In</button>}
      </div>
    </div>
  );
}

/**
 * Khung màn có bảng lọc bên trái (như màn báo cáo của phần mềm kế toán để bàn), dùng cho mọi màn có lọc ngày / chi nhánh.
 *   filters  : các ô lọc như cũ (DateRange, BranchSelect, .field…) — trong bảng tự xếp dọc;
 *              BranchSelect nhiều chi nhánh thành danh sách tích chọn, áp dụng khi bấm Tìm kiếm.
 *   Tìm kiếm : áp dụng chi nhánh đã tích rồi tải lại số liệu; In: in trang.
 */
// [2026-12-07 10:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-097 G2: `ghim` (luôn ghim bên trái) và `side` (khối dưới nút Tìm kiếm, vd số liệu tổng) — không truyền thì như cũ (đóng góp)
// [2026-12-07 03:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8: `tenCotTrai` = tên đầu thẻ cột trái (đóng góp)
export function FilterLayout({ filters, children, onSearch, print, boThamSo, ghim, side, cotTrai, tenCotTrai, locTrai }: { filters: ReactNode; children: ReactNode; onSearch?: () => void; print?: ReactNode; boThamSo?: BoThamSoProps; ghim?: boolean; side?: ReactNode; cotTrai?: ReactNode; tenCotTrai?: string; locTrai?: ReactNode }) {
  const appliers = useRef(new Set<() => boolean | void>());
  const box = useRef<HTMLDivElement>(null);
  const qc = useQueryClient();
  const ctx = useMemo<FilterPanelContext>(() => ({ register: (fn) => { appliers.current.add(fn); return () => { appliers.current.delete(fn); }; } }), []);
  const search = () => {
    for (const fn of appliers.current) if (fn() === false) return;
    // Ô tìm kiếm của màn (form gõ rồi Enter) cũng được gửi khi bấm Tìm kiếm.
    box.current?.querySelectorAll<HTMLFormElement>('form:not([data-no-search])').forEach((f) => f.requestSubmit());
    onSearch?.();
    void qc.invalidateQueries({ type: 'active' });
  };
  return (
    <FilterPanelCtx.Provider value={ctx}>
      <ReportSideLayout
        boThamSo={boThamSo}
        ghim={ghim}
        cotTrai={cotTrai}
        {...(tenCotTrai ? { tenCotTrai } : {})}
        locTrai={locTrai}
        panel={
          <>
            <div className="rp-filters" ref={box}>{filters}</div>
            <div className="rp-actions">
              <button type="button" className="btn btn-primary" onClick={search}><Search size={14} /> Tìm kiếm</button>
              {print ?? <button type="button" className="btn nut-in-thanh" onClick={() => window.print()}><Printer size={14} /> In</button>}
            </div>
            {ghim && side ? <div className="rp-side" style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>{side}</div> : null}
          </>
        }
      >
        {children}
      </ReportSideLayout>
    </FilterPanelCtx.Provider>
  );
}

/** Chi nhánh trong bảng lọc: tích chọn, giữ bản nháp, chỉ đổi điều kiện xem khi bấm Tìm kiếm. */
export function PanelBranchList({ value, onChange, warehouses }: { value: string; onChange: (v: string) => void; warehouses?: { value: string; onChange: (v: string) => void } }) {
  const panel = useFilterPanel();
  const [draft, setDraft] = useState(value);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const valueRef = useRef(value);
  valueRef.current = value;
  useEffect(() => { setDraft(value); }, [value]);
  useEffect(() => panel?.register(() => {
    if (!branchesPicked(draftRef.current)) return false;
    if (draftRef.current !== valueRef.current) onChange(draftRef.current);
  }), [panel, onChange]);
  // Mã kho (nếu màn có lọc kho): bản nháp riêng, áp dụng cùng lúc bấm Tìm kiếm.
  const [whDraft, setWhDraft] = useState(warehouses?.value ?? '');
  const whRef = useRef(whDraft);
  whRef.current = whDraft;
  const whValue = warehouses?.value ?? '';
  const whValueRef = useRef(whValue);
  whValueRef.current = whValue;
  const whChange = warehouses?.onChange;
  useEffect(() => { setWhDraft(whValue); }, [whValue]);
  // [2026-11-03 02:40 PM Nguyễn Văn Thủy] SDTC — nhớ mã kho đã tích theo màn (như chi nhánh): mở lại màn thì tích lại đúng kho lần trước
  const { pathname } = useLocation();
  const whRestored = useRef(false);
  useLayoutEffect(() => {
    if (whRestored.current || !whChange) return;
    whRestored.current = true;
    if (whValue) return;
    try { const v = localStorage.getItem(whKey(pathname)); if (v) { setWhDraft(v); whChange(v); } } catch { /* nuot-loi: trình duyệt chặn bộ nhớ (chế độ riêng tư / đầy) — dùng mặc định */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!whRestored.current || !whChange) return;
    try { if (whDraft) localStorage.setItem(whKey(pathname), whDraft); else localStorage.removeItem(whKey(pathname)); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ (chế độ riêng tư / đầy) — chỉ mất phần ghi nhớ giao diện */ }
  }, [whDraft, pathname, whChange]);
  // Bỏ chi nhánh (ở thẻ nào cũng vậy) thì kho của chi nhánh đó rời khỏi danh sách kho đã chọn.
  const khoDs = useKhoLoc();
  useEffect(() => {
    if (!whDraft) return;
    const b = draft === BRANCH_NONE ? new Set<string>() : draft ? new Set(draft.split(',')) : null;
    const kept = whDraft.split(',').filter((c) => !b || b.has(khoDs.find((k) => k.code === c)?.branchCode ?? ''));
    if (kept.length !== whDraft.split(',').length) setWhDraft(kept.join(','));
  }, [draft, khoDs.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => (whChange ? panel?.register(() => { if (whRef.current !== whValueRef.current) whChange(whRef.current); }) : undefined), [panel, whChange]);
  // [2026-11-03 02:30 PM Nguyễn Văn Thủy] SDTC — mở màn luôn ở thẻ Danh sách; tích ở thẻ Cây cũng được nhớ theo màn như thẻ Danh sách
  // Thẻ Danh sách | Cây (như bộ chọn chi nhánh / kho quen dùng). Mở màn luôn ở Danh sách, cần mới chuyển sang Cây.
  // Thanh lọc chuẩn ngoài màn: đọc giá trị đang áp, đổi ở đó là áp ngay (bản nháp ở đây tự theo).
  useDangKyLoc('cn', { value, onChange, kho: warehouses }, `${value}|${whValue}|${Boolean(warehouses)}`);
  // [2026-11-25 Nguyễn Văn Thủy] mở bảng tham số ở thẻ Cây trước — cây phân cấp là cách chọn chính (đóng góp)
  const [tab, setTab] = useState<'list' | 'tree' | 'kho'>('tree');
  const pickTab = (t: 'list' | 'tree' | 'kho') => setTab(t);
  // Thẻ Danh sách tự nhớ chi nhánh đã tích (BranchCheckList); đang ở thẻ Cây thì nhớ ở đây, cùng một chỗ lưu.
  useEffect(() => {
    if (tab !== 'tree' || draft === BRANCH_NONE) return;
    try { if (draft) localStorage.setItem(pickedKey(pathname), draft); else localStorage.removeItem(pickedKey(pathname)); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ (chế độ riêng tư / đầy) — chỉ mất phần ghi nhớ giao diện */ }
  }, [tab, draft, pathname]);
  // [2026-11-25 Nguyễn Văn Thủy] bảng bộ lọc gọn: chi nhánh chỉ hiện một dòng tóm tắt, bấm mới mở cây / danh sách / kho (đóng góp)
  const { data: dsCN = [] } = useBranches();
  const nCN = draft === BRANCH_NONE ? 0 : draft ? draft.split(',').length : dsCN.length;
  const nKho = whDraft ? whDraft.split(',').length : 0;
  const tomTatCN = (draft === BRANCH_NONE ? 'Chưa chọn chi nhánh' : !draft ? `Tất cả ${dsCN.length} chi nhánh` : `${nCN} / ${dsCN.length} chi nhánh`) + (warehouses ? (nKho ? ` · ${nKho} kho` : ' · mọi kho') : '');
  return (
    <KhoiGon nhan="Chi nhánh" tomTat={tomTatCN}>
      <div className="rp-tabs" role="tablist">
        <button type="button" role="tab" className={tab === 'tree' ? 'on' : ''} onClick={() => pickTab('tree')} title="Cây theo sơ đồ tổ chức: Công ty → Miền → Chi nhánh → Tỉnh → điểm kinh doanh → kho">Cây</button>
        <button type="button" role="tab" className={tab === 'list' ? 'on' : ''} onClick={() => pickTab('list')} title="Danh sách chi nhánh">Danh sách</button>
        <button type="button" role="tab" className={tab === 'kho' ? 'on' : ''} disabled={!warehouses} onClick={() => pickTab('kho')}
          title={warehouses ? 'Chọn riêng từng kho (phân kho); tích kho thì chi nhánh của kho được chọn theo' : 'Màn này không lọc riêng từng kho — số liệu gồm mọi kho của chi nhánh đã chọn'}>Kho</button>
      </div>
      {/* [2026-11-25 Nguyễn Văn Thủy] Cây · Danh sách · Kho là MỘT lựa chọn: tích ở thẻ nào các thẻ kia theo (đóng góp) */}
      {tab === 'tree' ? <PanelBranchTree value={draft} onChange={setDraft} warehouses={warehouses ? { value: whDraft, onChange: setWhDraft } : undefined} />
      : tab === 'kho' && warehouses ? <WarehouseCheckList branches={draft} value={whDraft} onChange={(b, w) => { setDraft(b); setWhDraft(w); }} />
      : null}
      {/* Danh sách luôn dựng (ẩn khi ở thẻ khác) để nhớ / lấy lại chi nhánh đã tích theo màn và nối Bộ tham số. */}
      <div style={tab === 'list' ? undefined : { display: 'none' }}><BranchCheckList value={draft} onChange={setDraft} onRestore={(v) => { setDraft(v); onChange(v); }} /></div>
    </KhoiGon>
  );
}

/**
 * Một bộ lọc nhiều lựa chọn trong bảng "Tất cả bộ lọc": mặc định chỉ một dòng (nhãn + đang chọn gì), bấm mới mở phần chọn.
 * Phần chọn luôn được dựng (chỉ ẩn) nên giá trị đang chọn, nhớ theo màn không mất. Bảng có thêm bao nhiêu bộ lọc vẫn gọn.
 */
export function KhoiGon({ nhan, tomTat, children }: { nhan: string; tomTat: string; children: ReactNode }) {
  const [mo, setMo] = useState(false);
  return (
    <div className={`rp-gon${mo ? ' mo' : ''}`}>
      <button type="button" className="rp-gon-dong" onClick={() => setMo((x) => !x)} aria-expanded={mo} title={mo ? 'Thu gọn' : `Bấm để chọn ${nhan.toLowerCase()}`}>
        <span className="rp-gon-nhan">{nhan}</span><span className="rp-gon-gt">{tomTat}</span><span className="rp-gon-mui">{mo ? '▴' : '▾'}</span>
      </button>
      <div className="rp-gon-than" style={mo ? undefined : { display: 'none' }}>{children}</div>
    </div>
  );
}

/**
 * Thẻ Cây của bảng lọc: cùng giá trị với thẻ Danh sách (rỗng = mọi chi nhánh, BRANCH_NONE = không chi nhánh nào; mã kho rỗng = mọi kho).
 * Chi nhánh chưa gắn sơ đồ tổ chức không có trong cây: chọn "Chọn tất" ở cây = mọi chi nhánh đã gắn.
 */
function PanelBranchTree({ value, onChange, warehouses }: { value: string; onChange: (v: string) => void; warehouses?: { value: string; onChange: (v: string) => void } }) {
  const { tree: cay, allowed } = useCayTheoLamViec();
  const tree = { data: cay };
  const { data: raw = [] } = useBranches();
  const all = allowed ? raw.filter((b) => allowed.includes(b.code)) : raw;
  const picked = value === BRANCH_NONE ? [] : value ? value.split(',') : all.map((b) => b.code);
  const pickedWh = warehouses?.value ? warehouses.value.split(',') : [];
  return (
    <CayDonVi tree={tree.data} showBranches showWarehouses={Boolean(warehouses)} checkable height={360} openLevel={2}
      picked={picked} pickedWarehouses={pickedWh}
      onPick={(b, w) => { onChange(b.length === 0 ? BRANCH_NONE : b.length === all.length ? tatCaCn(allowed, all.map((x) => x.code)) : all.map((x) => x.code).filter((c) => b.includes(c)).join(',')); warehouses?.onChange(w.join(',')); }} />
  );
}

interface WarehouseOption { code: string; branchCode: string; branchName?: string; name: string; isActive: boolean; isDefault: boolean; typeName?: string }

/** Danh sách kho (có loại kho) dùng chung bảng lọc. */
export function useKhoLoc() {
  return useQuery({ queryKey: ['warehouses'], queryFn: () => api.get<WarehouseOption[]>('/api/v1/warehouses'), staleTime: 60_000 }).data ?? [];
}

/**
 * Tích / bỏ một kho — cùng cách với thẻ Cây (CayDonVi): chi nhánh '' = mọi chi nhánh, BRANCH_NONE = không chi nhánh nào;
 * mã kho '' = mọi kho của các chi nhánh đã chọn. Tích kho thì chi nhánh của kho được chọn theo; bỏ hết kho của chi nhánh thì bỏ chi nhánh.
 */
export function doiKho(allBranches: string[], kho: WarehouseOption[], branches: string, wh: string, code: string, on: boolean): { branches: string; wh: string } {
  const b = new Set(branches === BRANCH_NONE ? [] : branches ? branches.split(',') : allBranches);
  let w = new Set(wh ? wh.split(',') : []);
  if (!w.size) w = new Set(kho.filter((k) => b.has(k.branchCode)).map((k) => k.code));
  const k = kho.find((x) => x.code === code);
  if (!k) return { branches, wh };
  if (on) { w.add(code); b.add(k.branchCode); } else w.delete(code);
  if (!kho.some((x) => x.branchCode === k.branchCode && w.has(x.code))) b.delete(k.branchCode);
  const all = kho.filter((x) => b.has(x.branchCode)).map((x) => x.code);
  return {
    branches: b.size === 0 ? BRANCH_NONE : allBranches.every((c) => b.has(c)) ? '' : allBranches.filter((c) => b.has(c)).join(','),
    wh: all.length && all.every((c) => w.has(c)) ? '' : all.filter((c) => w.has(c)).join(','),
  };
}

/**
 * Thẻ Kho của bộ lọc chi nhánh: mọi kho (tìm theo mã, tên, loại kho, chi nhánh), tích riêng từng kho.
 * Cùng một lựa chọn với thẻ Cây và Danh sách — onChange trả cả chi nhánh lẫn mã kho.
 */
export function WarehouseCheckList({ branches, value, onChange }: { branches: string; value: string; onChange: (branches: string, wh: string) => void }) {
  const data = useKhoLoc();
  const { data: brs = [] } = useBranches();
  const allBr = brs.map((b) => b.code);
  const [text, setText] = useState('');
  const [onlyActive, setOnlyActive] = useState(true);
  const b = branches === BRANCH_NONE ? new Set<string>() : branches ? new Set(branches.split(',')) : new Set(allBr);
  const w = new Set(value ? value.split(',') : []);
  const isOn = (k: WarehouseOption) => b.has(k.branchCode) && (!w.size || w.has(k.code));
  const q = text.trim().toLowerCase();
  const shown = data.filter((k) => (!onlyActive || k.isActive || isOn(k)) && (!q || `${k.code} ${k.name} ${k.typeName ?? ''} ${k.branchCode} ${k.branchName ?? ''}`.toLowerCase().includes(q)));
  const nOn = data.filter(isOn).length;
  return (
    <div className="rp-branches">
      <div className="rp-branches-head">
        <input className="input" placeholder="Tìm mã, tên, loại kho, chi nhánh" value={text} onChange={(e) => setText(e.target.value)} />
        <label className="checkbox" title="Chỉ hiện kho đang theo dõi"><input type="checkbox" checked={onlyActive} onChange={(e) => setOnlyActive(e.target.checked)} /> Đang dùng</label>
      </div>
      <div className="row" style={{ gap: 4, margin: '4px 0' }}>
        <button type="button" className="btn btn-xs" onClick={() => onChange('', '')} title="Mọi chi nhánh, mọi kho">Chọn tất</button>
        <button type="button" className="btn btn-xs" onClick={() => onChange(BRANCH_NONE, '')} title="Bỏ hết rồi tích riêng kho cần xem">Bỏ chọn</button>
      </div>
      <div className="rp-branches-list">
        {shown.map((k) => (
          <label key={k.code} className="rp-branch" title={`${k.code} — ${k.name}${k.typeName ? ` (${k.typeName})` : ''} · chi nhánh ${k.branchCode}${k.isDefault ? ' · kho mặc định' : ''}`}>
            <span className="mono rp-branch-code">{k.code}</span>
            <span className="rp-branch-name">{k.name}{k.typeName ? <span className="muted"> ({k.typeName})</span> : null}{k.isDefault ? ' *' : ''} <span className="muted mono" style={{ fontSize: 11 }}>· {k.branchCode}</span></span>
            <input type="checkbox" checked={isOn(k)} onChange={() => { const r = doiKho(allBr, data, branches, value, k.code, !isOn(k)); onChange(r.branches, r.wh); }} />
          </label>
        ))}
        {shown.length === 0 && <div className="muted" style={{ padding: 6 }}>{data.length ? 'Không thấy kho nào' : 'Chưa có danh mục kho (DM12)'}</div>}
      </div>
      <div className="rp-branches-foot">
        <span className="muted">{!w.size ? `Mọi kho của chi nhánh đã chọn (${nOn})` : `Đang chọn ${nOn} kho`}</span>
      </div>
    </div>
  );
}
// [2026-12-11 11:54 PM Johnny Chu - Chu Hoàng Anh] UI-1-THANH-PHAN — R-BLOCK-1: nút bị chặn nói vì sao và cách gỡ (title theo đúng điều kiện chặn)
