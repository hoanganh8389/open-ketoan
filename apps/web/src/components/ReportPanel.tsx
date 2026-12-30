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
 *   - (S047-39) Không còn ghim bên trái: thanh trên theo khuôn MH11, bảng lọc là ngăn Bộ lọc.
 *   Bảng tham số luôn được dựng (chỉ ẩn), nên đóng / mở không mất các ô đang chọn.
 */
import { PERIOD_PRESETS, presetOf, rememberPeriod } from '@/lib/format';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useLocation } from 'react-router-dom';
import { FileSpreadsheet, Filter, HelpCircle, Printer, RefreshCw, Search, Settings, X } from 'lucide-react';
import { NutBang, NutBieuTuong, type useNutBang } from './khung/HopThoaiChung';
import { NutMenu } from './khung/NutMenu';
import { useBangCuaThanh, useBangRieng } from './khung/BangChinh';
import { useT } from '@bizcity/web-shell/i18n';
import { useBranches } from './filters';
import { focusKhongBungGoiY } from './pickers';
import { FilterPanelCtx, useFilterPanel, type FilterPanelContext } from './filterPanel';
// [2026-11-03 10:39 AM Nguyễn Văn Thủy] SDTC — bảng lọc chi nhánh / kho thêm thẻ Cây theo sơ đồ tổ chức (tích cha tích hết con, tới kho)
import { CayDonVi } from './CayDonVi';
import { catTheoPhamVi, duongMo, tatCaCn, useCayTheoLamViec, useGioiHanCn } from '@/lib/orgUnits';
import { useAuth } from '@/lib/auth';
import { useWorkBranch } from '@/lib/workBranch';
import { BoThamSo, BranchBridgeCtx, type BoThamSoProps, type BranchBridge } from './BoThamSo';
import { LocChuanCtx, useDangKyLoc, type LocChuan, type LocChuanContext } from './locChuan';
import { OChiNhanh } from './ThanhLocChuan';
import { OKyGon } from './khung/LocGon';
import { ThanhTren, type OThanhTren } from './khung/ThanhTren';
import { NgayInput } from '@/components/NgayInput';
import { useInXuatMan } from '@/lib/auth';

const MIN_W = 160;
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
// [2026-12-15 10:23 AM Võ Hoàng] PHASE-047 — S047-39: báo cáo theo khuôn MH11 (BIZCITY-EXTENSION §3g) — bỏ chế độ ghim bảng lọc bên trái;
//   thanh trên = ct-toolbar: trái chi nhánh · kỳ · nhóm hàng (+ tóm tắt bộ lọc khác), phải Làm mới (= Tìm kiếm) · Xuất · In · Bộ lọc · Hướng dẫn;
//   mọi ô lọc (kể cả `locTrai`) trong ngăn Bộ lọc, luôn dựng; `cotTrai` chỉ còn nội dung của màn; `ghim` giữ để màn cũ không vỡ, không còn tác dụng (đóng góp)
// [2026-12-19 12:47 AM Võ Hoàng] PHASE-047 — rà soát MH11 nhóm A: `bang` (useNutBang) ⇒ thanh hiện Xuất Excel + Thiết lập cột của lưới gọn như ThanhDanhSach (đóng góp)
// [2026-12-22 09:05 PM Võ Hoàng] S047-54 — thanh trên vẽ bằng ThanhTren của khung (đúng thanh MH11): trái Chi nhánh · Kỳ (OKyGon); Nhóm hàng không lên thanh (ô ở ngăn Bộ lọc);
//   phải theo thứ tự MH11: Xem báo cáo (màn chạy khi bấm) · Làm mới · Xuất · In · ★ Bộ lọc của tôi (bộ tham số) · phễu · Cột · Hướng dẫn; Xuất / Cột luôn hiện, khoá kèm lý do;
//   Tìm / Xuất gọi thẳng qua tham số hoặc SideActions đăng ký qua context — không bấm hộ nút trong ngăn qua DOM nữa; ngăn Bộ lọc có chân "Lọc" như MH11 (đóng góp)
export function ReportSideLayout({ panel, children, boThamSo, cotTrai, tenCotTrai = 'Chọn xem', locTrai, bang, tim, xuat, xemBaoCao }: { panel: ReactNode; children: ReactNode; /** Nút Xuất / Cột của lưới `gon` (`useNutBang`, nối `exportRef` / `columnsRef`); có thì thanh không dùng nút Xuất riêng của báo cáo. */ bang?: ReturnType<typeof useNutBang>; /** Bộ tham số đã lưu (nút ★ Bộ lọc ▾). */ boThamSo?: BoThamSoProps; /** @deprecated S047-39: báo cáo theo khuôn MH11, không còn ghim bảng lọc bên trái — bỏ qua. */ ghim?: boolean;
  /** Cột trái cố định của màn (ô chọn, số tổng…): chỉ nội dung, bộ lọc ở thanh trên + ngăn Bộ lọc. */ cotTrai?: ReactNode;
  /** Tên đầu thẻ cột trái (nút thu gọn / mở lại dùng tên này). */ tenCotTrai?: string;
  /** Ô lọc chính của màn có `cotTrai`: đặt đầu ngăn Bộ lọc. */ locTrai?: ReactNode;
  /** Áp ô lọc + lấy số liệu mới (Làm mới, Lọc, Xem báo cáo). Không truyền thì dùng việc SideActions trong ngăn đăng ký; không có nữa thì chỉ tải lại số liệu. */ tim?: () => void;
  /** Xuất Excel riêng của báo cáo (mẫu có đầu trang); `disabled` = chưa có số liệu (nút khoá, nói lý do). */ xuat?: XuatBaoCao;
  /** Báo cáo nặng chỉ chạy khi bấm: thêm nút chữ "Xem báo cáo" đầu nhóm phải. */ xemBaoCao?: boolean }) {
  const cot = useCotTrai();
  const coCot = cotTrai !== undefined && cotTrai !== null;
  // [2026-12-19 10:29 AM Võ Hoàng] PHASE-047 — rà soát toàn bộ màn: báo cáo không khai `bang` ⇒ lưới chính của báo cáo tự gọn, Xuất / Cột lên thanh này (khung/BangChinh) (đóng góp)
  useBangRieng(!!bang);
  const bangKhung = useBangCuaThanh(2, !!bang);
  const nb = bang ?? bangKhung;
  const [mo, setMo] = useState(false);
  const [tt, setTt] = useState<string[]>([]);
  const [coHd, setCoHd] = useState(false);
  // [2026-12-15 02:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-25: chữ trơn qua t() (máy đổi bằng i18n-convert; chữ vi không đổi)
  const { t } = useT();
  const qc = useQueryClient();
  // [2026-11-25 Nguyễn Văn Thủy] UX TOÀN HỆ THỐNG — ô lọc chuẩn (chi nhánh · kỳ · nhóm hàng) đăng ký về đây, hiện ở thanh ngoài (đóng góp)
  const [loc, setLoc] = useState<LocChuan>({});
  const locCtx = useMemo<LocChuanContext>(() => ({ dat: (k, n) => setLoc((cur) => ({ ...cur, [k]: n ?? undefined })) }), []);
  const bo = { ky: Boolean(loc.ky), cn: Boolean(loc.cn) };
  const panelRef = useRef<HTMLElement>(null);
  const doc = () => tomTat(panelRef.current, bo);
  /** Tham số khác mặc định ("Tất cả…", "Mọi…" không tính). */
  const ttLoc = tt.filter((x) => { const i = x.indexOf(': '); return i > 0 && !/^(Tất cả|Mọi|—)/i.test(x.slice(i + 2)); });
  // Ô chi nhánh trong bảng tham số tự đăng ký: có thì khối Bộ tham số hiện cả ở màn chưa nối bộ tham số riêng.
  const bridge = useRef<BranchBridge | null>(null);
  const [coCN, setCoCN] = useState(false);
  const reg = useCallback((b: BranchBridge | null) => { bridge.current = b; setCoCN(Boolean(b)); }, []);
  const khoiBo = boThamSo || coCN ? <BoThamSo {...(boThamSo ?? {})} bridge={bridge} /> : null;
  // Việc do SideActions trong ngăn đăng ký (màn tự dựng ngăn: Sổ nhật ký chung, Sổ chi tiết tài khoản).
  const viec = useRef<ViecNgan>({});
  const [xuatNgan, setXuatNgan] = useState<XuatBaoCao | undefined>();
  const datViec = useCallback((v: ViecNgan) => { viec.current = v; setXuatNgan((cur) => (cur?.disabled === v.xuat?.disabled && !!cur === !!v.xuat ? cur : v.xuat)); }, []);
  const xuatDung = xuat ?? xuatNgan;
  const lamMoiSo = () => { void qc.invalidateQueries({ type: 'active' }); };
  const timDung = () => { const f = tim ?? viec.current.tim; if (f) f(); else lamMoiSo(); setTimeout(() => setTt(doc()), 50); };
  panel = <BranchBridgeCtx.Provider value={reg}>{coCot && locTrai ? <div className="rp-filters">{locTrai}</div> : null}{panel}</BranchBridgeCtx.Provider>;
  /** Nút Hướng dẫn của đầu trang (đã ẩn): có thì thanh trên có nút tương ứng. */
  const timHd = () => panelRef.current?.closest('.ws-panel, .page')?.querySelector<HTMLButtonElement>('.page-header .btn-help') ?? null;
  const docNut = () => { const h = Boolean(timHd()); setCoHd((cur) => (cur === h ? cur : h)); };
  // Tóm tắt tham số: đọc lại sau khi vẽ và khi đóng ngăn kéo.
  useEffect(() => { const t = setTimeout(() => { setTt(doc()); docNut(); }, 300); return () => clearTimeout(t); }, [mo, bo.ky, bo.cn]);
  // [2026-11-11 Nguyễn Văn Thủy] màn đổi tham số bằng mã (bấm tờ khai đã lưu, mở từ danh sách…): đọc lại tóm tắt khi bảng tham số vẽ lại (đóng góp)
  useEffect(() => {
    const t = setTimeout(() => { const next = doc(); setTt((cur) => (cur.join('|') === next.join('|') ? cur : next)); docNut(); }, 150);
    return () => clearTimeout(t);
  }, [panel]);
  // Màn tự dựng nút chính (Tìm) trong ngăn: bấm thì đóng ngăn, báo cáo hiện trọn bề ngang.
  const onPanelClick = (e: React.MouseEvent) => {
    const b = (e.target as HTMLElement).closest('button');
    if (b && b.classList.contains('btn-primary') && b.closest('.rp-actions')) setTimeout(() => { setMo(false); setTt(doc()); }, 50);
  };
  useEffect(() => {
    if (!mo) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.modal-mask')) setMo(false); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [mo]);
  /** Mở ngăn Bộ lọc, đưa con trỏ tới ô `tapTrung` (vd ô Mã hàng của ACC82). */
  const moBoLoc = useCallback((tapTrung?: string) => {
    setMo(true);
    // [2026-12-22 11:04 PM Võ Hoàng] S047-54 — không bung sẵn gợi ý của ô chọn: Esc một lần đóng ngăn như MH11 (đóng góp)
    if (tapTrung) setTimeout(() => datConTroBoLoc(panelRef.current, tapTrung), 220);
  }, []);
  const moCtx = useMemo(() => ({ moBoLoc }), [moBoLoc]);
  // Chiều cao cột trái = từ mép trên của nó tới đáy cửa sổ (đo theo khung hai cột và vùng cuộn, không đo chính cột — tránh lặp vô hạn).
  const [maxH, setMaxH] = useState<number | undefined>();
  const cotRef = useRef<HTMLElement>(null);
  const measure = () => {
    const el = cotRef.current;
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

  // In = nút In có chọn mẫu của báo cáo (PrintButton, để ẩn trong ngăn), không có thì in trang.
  const { inDuoc, xuatDuoc, khoaIn, khoaXuat } = useInXuatMan(); // [2026-12-26 03:28 PM Nguyễn Văn Thủy] PHAN-QUYEN — nút theo mã print / export của màn đang mở (useInXuatMan) (đóng góp)
  const inNgoai = () => { const ds = panelRef.current?.querySelectorAll<HTMLButtonElement>('.rp-actions .btn:not(.btn-primary)'); const b = ds?.[ds.length - 1]; if (b) b.click(); else window.print(); };
  const chuaCoSo = t('bang:khoa.no_data');
  return (
    <LocChuanCtx.Provider value={locCtx}>
    <MoBoLocCtx.Provider value={moCtx}>
    <DatViecCtx.Provider value={datViec}>
    <div className="rp-layout rp-keo">
      <ThanhTren lop="rp-ct" role="toolbar" o={{
        ...oTraiBaoCao(loc),
        dau: xemBaoCao && <button type="button" className="btn btn-sm btn-primary rp-xem" title={t('khung:bao_cao.xem_tip')} onClick={timDung}>{t('khung:bao_cao.xem')}</button>,
        lamMoi: <NutBieuTuong ten={t('ui.refresh')} className="btn-nap rp-tim-ngoai" onClick={timDung}><RefreshCw size={16} /></NutBieuTuong>,
        // [2026-12-30 09:48 AM Nguyễn Văn Thủy] VFER-D1 — chữ ngắn như thanh danh sách: Xuất ▾ · Cột (đóng góp)
        // Bảng lọc có nút Xuất riêng (mẫu báo cáo có đầu trang, chữ ký) thì dùng nút đó; không thì Xuất của lưới. Chưa có số liệu: nút khoá, nói vì sao.
        xuat: !xuatDuoc ? <NutBieuTuong ten={t('ketoan:action.export')} disabled title={khoaXuat} onClick={() => undefined}><FileSpreadsheet size={16} /></NutBieuTuong> : bang ? <NutBang b={bang} cot={false} />
          : xuatDung ? <NutMenu chu nhan={t('ketoan:action.export')} icon={<FileSpreadsheet size={16} />} khoa={xuatDung.disabled ? chuaCoSo : undefined} muc={[{ key: 'excel', label: t('grid.export'), onClick: xuatDung.onClick }]} />
          : nb ? <NutBang b={nb} cot={false} />
          : <NutBieuTuong ten={t('ketoan:action.export')} disabled title={chuaCoSo} onClick={() => undefined}><FileSpreadsheet size={16} /></NutBieuTuong>,
        inDs: <NutBieuTuong ten={t('ui.print')} className="nut-in-thanh" disabled={!inDuoc} title={khoaIn} onClick={inNgoai}><Printer size={16} /></NutBieuTuong>,
        // [2026-12-22 11:04 PM Võ Hoàng] S047-54 — chữ nút ★ như MH11: "★ Bộ lọc ▾" / "★ Filters ▾" (SavedViews của lõi có phần dùng chung) (đóng góp)
        boLocCuaToi: khoiBo && <NutBoThamSo nhan={`${t('views.button_shared')} \u25BE`}>{khoiBo}</NutBoThamSo>,
        boLoc: <button type="button" className={`btn btn-sm btn-icon ct-pheu rp-mo-loc${ttLoc.length ? ' on' : ''}`} onClick={() => setMo(true)} aria-expanded={mo} aria-label={t('filter.show')}
          data-tip={[t('filter.show'), ...(tt.length ? ['', ...tt] : [])].join('\n')}>
          <Filter size={16} />{ttLoc.length > 0 && <span className="ct-pheu-so">{ttLoc.length}</span>}</button>,
        cot: nb ? <NutBang b={nb} xuat={false} /> : <NutBieuTuong ten={t('grid.columns')} cot disabled title={chuaCoSo} onClick={() => undefined}><Settings size={16} /></NutBieuTuong>,
        huongDan: coHd && <NutBieuTuong ten={t('ui.help')} onClick={() => timHd()?.click()}><HelpCircle size={16} /></NutBieuTuong>,
      }} />
      {mo && <div className="rp-keo-mask" onMouseDown={() => setMo(false)} />}
      <aside className={`rp-panel rp-keo-panel rp-ngan-loc${mo ? ' mo' : ''}`} ref={panelRef} onClickCapture={onPanelClick} aria-hidden={!mo} aria-label={t('filter.show')}>
        <div className="ct-ngan-dau rp-keo-head">
          <b>{t('filter.show')}</b>
          <button type="button" onClick={() => setMo(false)} aria-label={t('ui.close')} title={t('khung:bao_cao.dong_esc')}><X size={18} /></button>
        </div>
        <div className="rp-ngan-than">{panel}</div>
        <div className="ct-ngan-chan rp-ngan-chan">
          <button type="button" className="btn ct-nut-loc" onClick={() => { timDung(); setMo(false); }}>{t('khung:bao_cao.loc')}</button>
        </div>
      </aside>
      {coCot ? (
        // NT-BH-099 B8: hai thẻ như DM10 (khung Nhóm hàng | bảng) — CSS chung .acc17; thu gọn chỉ ẩn (ô chọn, chi nhánh, kỳ không mất giá trị)
        <div className="acc17 rp-cot" style={{ gridTemplateColumns: `${cot.mo ? cot.w : 28}px minmax(0, 1fr)` }}>
          <aside ref={cotRef} className="card acc17-tree rp-cot-trai" style={{ display: cot.mo ? 'flex' : 'none', flexDirection: 'column', gap: 8, minWidth: 0, position: 'sticky', top: 0, maxHeight: maxH }}>
            <div className="acc17-tree-head row" style={{ alignItems: 'center', marginBottom: 0 }}>
              <span>{tenCotTrai}</span>
              <button type="button" className="btn btn-xs" style={{ marginLeft: 'auto' }} title={`Thu gọn khung ${tenCotTrai.toLowerCase()}`} onClick={() => cot.luu(false, cot.w)}>«</button>
            </div>
            <BranchBridgeCtx.Provider value={reg}>{cotTrai}</BranchBridgeCtx.Provider>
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
    </DatViecCtx.Provider>
    </MoBoLocCtx.Provider>
    </LocChuanCtx.Provider>
  );
}

/** Ô bên trái thanh báo cáo, như MH11: Chi nhánh · Kỳ (`OKyGon`). Nhóm hàng và ô lọc phụ không lên thanh — chúng nằm trong ngăn Bộ lọc. */
export function oTraiBaoCao(loc: LocChuan): Pick<OThanhTren, 'chiNhanh' | 'ky'> {
  const ky = loc.ky;
  return {
    chiNhanh: loc.cn && <OChiNhanh nguon={loc.cn} />,
    ky: ky && <OKyGon from={ky.from} to={ky.to} chiDen={ky.chiDen} onChange={(a, b) => { rememberPeriod(a, b); ky.onChange(a, b); }} />,
  };
}

/** Xuất Excel riêng của báo cáo. */
export interface XuatBaoCao { onClick: () => void; disabled?: boolean }
/** Việc nút trong ngăn (SideActions) giao cho thanh trên. */
interface ViecNgan { tim?: () => void; xuat?: XuatBaoCao }
const DatViecCtx = createContext<((v: ViecNgan) => void) | null>(null);
const MoBoLocCtx = createContext<{ moBoLoc: (tapTrung?: string) => void } | null>(null);
/** Trong thân báo cáo (`FilterLayout` / `ReportSideLayout`): mở ngăn Bộ lọc, tuỳ chọn đưa con trỏ tới một ô (bộ chọn CSS). Ngoài khung báo cáo ⇒ null. */
export function useMoBoLoc() { return useContext(MoBoLocCtx)?.moBoLoc ?? null; }

/** Đưa con trỏ tới ô `chon` trong ngăn Bộ lọc (`moBoLoc`); ô chọn không bung sẵn danh sách gợi ý (`focusKhongBungGoiY`) — Esc một lần đóng ngăn như MH11. */
export function datConTroBoLoc(goc: ParentNode | null | undefined, chon: string): void {
  focusKhongBungGoiY(goc?.querySelector<HTMLElement>(chon));
}

/** Nút "★ Bộ lọc ▾" của báo cáo (đúng chữ nút ★ của MH11: `views.button_shared` của lõi + " ▾"): hộp nổi chứa Bộ tham số. Bộ tham số luôn dựng (chỉ ẩn) — mở báo cáo là áp bộ mặc định. */
function NutBoThamSo({ nhan, children }: { nhan: string; children: ReactNode }) {
  const [mo, setMo] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!mo) return;
    const ngoai = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setMo(false); };
    const phim = (e: KeyboardEvent) => { if (e.key === 'Escape') setMo(false); };
    document.addEventListener('mousedown', ngoai);
    document.addEventListener('keydown', phim);
    return () => { document.removeEventListener('mousedown', ngoai); document.removeEventListener('keydown', phim); };
  }, [mo]);
  return (
    <span className="rp-bo-ts" ref={box}>
      <button type="button" className="btn btn-sm rp-bo-ts-nut" aria-expanded={mo} onClick={() => setMo((x) => !x)}>{nhan}</button>
      <div className="rp-bo-ts-hop" hidden={!mo}>{children}</div>
    </span>
  );
}

/** Bảng lọc bên trái: ô Kỳ (chọn nhanh Hôm nay, Tháng này, Quý này…) + Từ ngày + Đến ngày. */
export function SideKy({ from, to, onChange, dangKy = true }: { from: string; to: string; onChange: (from: string, to: string) => void; /** false: màn tự đăng ký (DangKyLoc) giá trị đang áp. */ dangKy?: boolean }) {
  const { t } = useT();
  useDangKyLoc('ky', dangKy ? { from, to, onChange } : null, `${from}|${to}`);
  return (
    <>
      <SideField label={t('period.label')}>
        <select className="select input chon-ky" value={presetOf(from, to)} onChange={(e) => { const p = PERIOD_PRESETS.find((x) => x.key === e.target.value); if (p) onChange(...p.range()); }}>
          <option value="" data-khong-tom-tat="">{t('period.custom')}</option>
          {PERIOD_PRESETS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
        </select>
      </SideField>
      <SideField label={t('period.from')}><NgayInput className="input" value={from} onChange={(e) => onChange(e.target.value, to)} /></SideField>
      <SideField label={t('period.to')}><NgayInput className="input" value={to} min={from} onChange={(e) => onChange(from, e.target.value)} /></SideField>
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
// [2026-12-22 09:05 PM Võ Hoàng] S047-54 — trong khung báo cáo: Tìm / Xuất giao cho thanh trên (Làm mới, Lọc, biểu tượng Xuất) qua context; trong ngăn chỉ giữ nút In có chọn mẫu (ẩn) (đóng góp)
export function SideActions({ onSearch, onExport, busy, print }: { onSearch: () => void; onExport?: () => void; busy?: boolean; print?: ReactNode }) {
  const qc = useQueryClient();
  const dat = useContext(DatViecCtx);
  // Tìm kiếm luôn lấy số liệu MỚI từ máy chủ (chứng từ đẩy vào tức thời), kể cả khi điều kiện lọc không đổi.
  const search = () => { onSearch(); void qc.invalidateQueries({ type: 'active' }); };
  const goi = useRef({ search, onExport });
  goi.current = { search, onExport };
  useEffect(() => { dat?.({ tim: () => goi.current.search(), xuat: { onClick: () => goi.current.onExport?.(), disabled: !onExport || busy } }); }, [dat, Boolean(onExport), busy]); // eslint-disable-line react-hooks/exhaustive-deps
  const nutIn = print ?? <button type="button" className="btn nut-in-thanh" onClick={() => window.print()}><Printer size={14} /> In</button>;
  if (dat) return <div className="rp-actions rp-actions-an">{nutIn}</div>;
  return (
    <div className="rp-actions">
      <button type="button" className="btn btn-primary" onClick={search} disabled={busy}><Search size={14} /> Tìm kiếm</button>
      <div className="rp-actions-row">
        <button type="button" className="btn" onClick={onExport} disabled={!onExport} title={onExport ? undefined : 'Báo cáo này chưa có xuất Excel'}><FileSpreadsheet size={14} /> Xuất</button>
        {nutIn}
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
// [2026-12-19 12:47 AM Võ Hoàng] PHASE-047 — rà soát MH11 nhóm A: `bang` chuyển tiếp xuống ReportSideLayout (đóng góp)
// [2026-12-19 10:29 AM Võ Hoàng] PHASE-047 — rà soát toàn bộ màn: `xuat` = nút Xuất Excel riêng của báo cáo (mẫu có đầu trang) đặt trong bảng lọc ⇒ thanh MH11 hiện biểu tượng Xuất, đầu trang không còn nút chữ (ACC8, ACC9, B09) (đóng góp)
// [2026-12-22 09:05 PM Võ Hoàng] S047-54 — `xemBaoCao`: báo cáo nặng chỉ chạy khi bấm ⇒ nút "Xem báo cáo" trên thanh; Tìm / Xuất đưa thẳng cho thanh trên, trong ngăn chỉ còn ô lọc + nút In có chọn mẫu (ẩn) (đóng góp)
export function FilterLayout({ filters, children, onSearch, print, xuat, boThamSo, ghim, side, cotTrai, tenCotTrai, locTrai, bang, xemBaoCao }: { filters: ReactNode; children: ReactNode; onSearch?: () => void; print?: ReactNode; /** Báo cáo chỉ chạy khi bấm: thanh trên có nút "Xem báo cáo". */ xemBaoCao?: boolean; /** Xuất Excel riêng của báo cáo (thanh trên hiện biểu tượng Xuất gọi nút này); `disabled` = chưa có số liệu: nút khoá, nói lý do (S047-54). */ xuat?: { onClick: () => void; disabled?: boolean }; boThamSo?: BoThamSoProps; ghim?: boolean; side?: ReactNode; cotTrai?: ReactNode; tenCotTrai?: string; locTrai?: ReactNode; bang?: ReturnType<typeof useNutBang> }) {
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
        cotTrai={cotTrai}
        {...(tenCotTrai ? { tenCotTrai } : {})}
        locTrai={locTrai}
        bang={bang}
        tim={search}
        xuat={xuat}
        xemBaoCao={xemBaoCao}
        panel={
          <>
            <div className="rp-filters" ref={box}>{filters}</div>
            {/* Nút In có chọn mẫu của báo cáo: thanh trên (biểu tượng In) bấm nút này. */}
            <div className="rp-actions rp-actions-an">
              {print ?? <button type="button" className="btn nut-in-thanh" onClick={() => window.print()}><Printer size={14} /> In</button>}
            </div>
            {/* 2026-12-15 10:23 AM S047-39: không còn ghim — `side` vẫn nhận để màn cũ không vỡ */}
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
  const { t } = useT();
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
        <button type="button" role="tab" className={tab === 'list' ? 'on' : ''} onClick={() => pickTab('list')} title="Danh sách chi nhánh">{t('ketoan:field.list')}</button>
        <button type="button" role="tab" className={tab === 'kho' ? 'on' : ''} disabled={!warehouses} onClick={() => pickTab('kho')}
          title={warehouses ? 'Chọn riêng từng kho (phân kho); tích kho thì chi nhánh của kho được chọn theo' : 'Màn này không lọc riêng từng kho — số liệu gồm mọi kho của chi nhánh đã chọn'}>{t('ketoan:stock.warehouse')}</button>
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
  const { t } = useT();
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
        <button type="button" className="btn btn-xs" onClick={() => onChange(BRANCH_NONE, '')} title="Bỏ hết rồi tích riêng kho cần xem">{t('ketoan:action.clear_selection')}</button>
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
