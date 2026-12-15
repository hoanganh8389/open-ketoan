// [2026-12-03 09:00 AM Nguyễn Văn Thủy] HD — KHUNG KHAI BÁO NHIỀU PHẦN dùng chung (hợp đồng, danh mục, chính sách, chứng từ phức tạp):
// menu bước dọc bên trái (dính khi cuộn) + nội dung các phần nối liền bên phải; cuộn tới đâu bước sáng tới đó, bấm bước thì cuộn êm tới phần đó,
// cuối mỗi phần khai báo có nút Tiếp tục. Không khoá phần sau, không tự nhảy khi đang nhập, không chặn cuộn chuột. Danh sách phần do màn cấu hình (đóng góp)
// @bizcity-layer P ui-kit
// [2026-12-03 12:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-082: chuyển khung khai báo nhiều phần của MH29 vào @bizcity/ui-kit để BH18 / BH19 / BH21 dùng CHUNG đúng
// component này (apps/web/src/components/DocumentSectionLayout.tsx chỉ còn chuyển tiếp); thân giữ nguyên, chỉ thay biểu tượng lucide-react bằng SVG nội tuyến
// cùng nét vẽ lucide 0.454 (ui-kit không phụ thuộc lucide-react — không thêm gói) (đóng góp)
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type SVGProps } from 'react';

// [2026-12-03 12:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-082: biểu tượng SVG nội tuyến, cùng thuộc tính mặc định và nét vẽ của lucide-react 0.454 (đóng góp)
type IconProps = { size?: number; strokeWidth?: number; className?: string };
function Icon({ size = 24, strokeWidth = 2, className, children }: IconProps & { children: ReactNode }) {
  const p: SVGProps<SVGSVGElement> = { xmlns: 'http://www.w3.org/2000/svg', width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth, strokeLinecap: 'round', strokeLinejoin: 'round', className, 'aria-hidden': true };
  return <svg {...p}>{children}</svg>;
}
const Check = (p: IconProps) => <Icon {...p}><path d="M20 6 9 17l-5-5" /></Icon>;
const ChevronDown = (p: IconProps) => <Icon {...p}><path d="m6 9 6 6 6-6" /></Icon>;
const ArrowDown = (p: IconProps) => <Icon {...p}><path d="M12 5v14" /><path d="m19 12-7 7-7-7" /></Icon>;
const AlertTriangle = (p: IconProps) => <Icon {...p}><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" /><path d="M12 9v4" /><path d="M12 17h.01" /></Icon>;
const PanelLeftClose = (p: IconProps) => <Icon {...p}><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M9 3v18" /><path d="m16 15-3-3 3-3" /></Icon>;
const PanelLeftOpen = (p: IconProps) => <Icon {...p}><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M9 3v18" /><path d="m14 9 3 3-3 3" /></Icon>;

/** trong: chưa khai báo · chua-xong: đang khai dở · xong: đã đủ · loi: cần kiểm tra. Bỏ trống = không hiện trạng thái. */
export type TrangThaiPhan = 'trong' | 'chua-xong' | 'xong' | 'loi';

export interface PhanTaiLieu {
  id: string;
  ten: string;
  /** Một dòng nhỏ dưới tên ở menu (vd số dòng giá) — chỉ khi có ích; trống thì hiện trạng thái. */
  moTa?: string;
  /** Câu giới thiệu ngắn của phần: dưới tiêu đề phần và ở thanh Tiếp theo. */
  phuDe?: string;
  trangThai?: TrangThaiPhan;
  /** Giải thích trạng thái khi rê chuột (vd lỗi gì). */
  ghiChu?: string;
  /** Phần chưa dùng được lúc này (vd chưa ghi hợp đồng): mờ ở menu, vẫn bấm xem được. */
  mo?: boolean;
  /** Chỉ dựng nội dung khi cuộn gần tới (phần nặng: báo cáo, chứng từ). */
  luoi?: boolean;
  noiDung: ReactNode;
  /** Hiện khi phần thu gọn (bấm tiêu đề phần để thu gọn / mở). */
  tomTat?: ReactNode;
  /** Mở trang thì phần này thu gọn sẵn. */
  thuGonSan?: boolean;
  /** Nút cuối phần. Mặc định: phần thuộc nhóm khai báo có "Tiếp tục: <phần sau>". false = không nút. */
  tiepTuc?: { nhan: string; onClick: () => void; chinh?: boolean; /** Câu ở thanh cuối phần (thay "Tiếp theo: …"). */ goiY?: string } | false;
}

/** Mục phụ ở menu (không phải phần nội dung, không tính tiến độ): bấm thì màn tự xử lý — vd mở ngăn hồ sơ. */
export interface MucPhu {
  id: string;
  ten: string;
  icon?: ReactNode;
  /** Số đếm (vd số tệp). */
  dem?: number;
  /** Số cảnh báo cần kiểm tra — hiện màu cảnh báo. */
  canhBao?: number;
  onClick: () => void;
}

export interface NhomPhan {
  ten: string;
  /** Nhóm khai báo: cuối mỗi phần có nút Tiếp tục sang phần sau; tính vào tiến độ. */
  khaiBao?: boolean;
  phan: PhanTaiLieu[];
  /** Mục phụ của nhóm (hồ sơ, lịch sử…). */
  muc?: MucPhu[];
}

const NHAN_TT: Record<TrangThaiPhan, string> = { trong: 'Chưa khai báo', 'chua-xong': 'Chưa hoàn thành', xong: 'Đã hoàn thành', loi: 'Cần kiểm tra' };
const KHOA_THU_GON = 'dsl-thu-gon';
const docThuGon = () => { try { return localStorage.getItem(KHOA_THU_GON) === '1'; } catch { return false; /* nuot-loi: trình duyệt chặn localStorage — coi như chưa thu gọn */ } };

/** Ô cuộn gần nhất chứa phần tử (khung làm việc cuộn ở .ws-panel, trang nhúng cuộn cả cửa sổ). */
function oCuon(el: HTMLElement | null): HTMLElement | null {
  for (let p = el?.parentElement ?? null; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}

/**
 * @param den yêu cầu cuộn tới một phần (đổi `n` để cuộn lại cùng phần).
 * @param tren khoảng dính phía trên (chiều cao thanh thao tác dính) — menu và vị trí cuộn chừa ra.
 */
export function DocumentSectionLayout({ nhom, den, tren = 0, tieuDe }: { nhom: NhomPhan[]; den?: { id: string; n: number } | null; tren?: number; /** Tiêu đề đầu menu (vd Quy trình lập hợp đồng). */ tieuDe?: string }) {
  const ds = nhom.flatMap((g) => g.phan.map((p) => ({ ...p, khaiBao: Boolean(g.khaiBao) })));
  const [dangXem, setDangXem] = useState(ds[0]?.id ?? '');
  const [thuGon, setThuGon] = useState(docThuGon);
  const [daDung, setDaDung] = useState<Set<string>>(() => new Set(ds.filter((p) => !p.luoi).map((p) => p.id)));
  const goc = useRef<HTMLDivElement>(null);
  // phần đang thu gọn (bấm tiêu đề phần); bấm bước ở menu / nút Tiếp tục tới phần nào thì phần đó tự mở
  const [dong, setDong] = useState<Set<string>>(() => new Set(ds.filter((p) => p.thuGonSan).map((p) => p.id)));
  const doiDong = (id: string) => setDong((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const phanRef = useRef(new Map<string, HTMLElement>());
  // Đang cuộn theo lệnh (bấm bước): bỏ qua cuộn-theo-dõi cho tới khi dừng, để bước không nhấp nháy qua các phần ở giữa.
  const cuonLenh = useRef<{ id: string; den: number } | null>(null);
  const ids = ds.map((p) => p.id).join('|');
  // khoảng dính trên có thể đo xong sau lần cuộn đầu — đọc qua ref để các lần cuộn bù dùng số mới nhất
  const trenRef = useRef(tren);
  trenRef.current = tren;

  const cuonToi = (id: string, emDiu = true) => {
    const el = phanRef.current.get(id);
    if (!el) return;
    setDaDung((s) => (s.has(id) ? s : new Set(s).add(id)));
    setDong((s) => { if (!s.has(id)) return s; const n = new Set(s); n.delete(id); return n; });
    const khung = oCuon(goc.current);
    const dich = khung ? khung.scrollTop + el.getBoundingClientRect().top - khung.getBoundingClientRect().top - trenRef.current - 8 : window.scrollY + el.getBoundingClientRect().top - trenRef.current - 8;
    cuonLenh.current = { id, den: Date.now() + 900 };
    setDangXem(id);
    (khung ?? window).scrollTo({ top: Math.max(0, dich), behavior: emDiu ? 'smooth' : 'auto' });
  };

  // Theo dõi cuộn: phần đang xem = phần cuối cùng có đỉnh đã lên quá mép trên vùng đọc; cuộn hết trang thì là phần cuối.
  useEffect(() => {
    const khung = oCuon(goc.current);
    let raf = 0;
    const tinh = () => {
      raf = 0;
      const lenh = cuonLenh.current;
      if (lenh && Date.now() < lenh.den) return;
      cuonLenh.current = null;
      const moc = (khung ? khung.getBoundingClientRect().top : 0) + tren + 48;
      let id = ds[0]?.id ?? '';
      for (const p of ds) { const el = phanRef.current.get(p.id); if (el && el.getBoundingClientRect().top <= moc) id = p.id; }
      const het = khung ? khung.scrollTop + khung.clientHeight >= khung.scrollHeight - 4 : window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      const cuoi = ds[ds.length - 1];
      if (het && cuoi && (khung?.scrollTop ?? window.scrollY) > 0) id = cuoi.id;
      setDangXem(id);
    };
    const nghe = () => { if (!raf) raf = requestAnimationFrame(tinh); };
    const dich = khung ?? window;
    dich.addEventListener('scroll', nghe, { passive: true });
    window.addEventListener('resize', nghe);
    tinh();
    return () => { dich.removeEventListener('scroll', nghe); window.removeEventListener('resize', nghe); if (raf) cancelAnimationFrame(raf); };
  }, [ids, tren]); // eslint-disable-line react-hooks/exhaustive-deps

  // Dựng dần phần nặng khi cuộn tới gần (giữ lại sau khi đã dựng).
  useEffect(() => {
    const cho = ds.filter((p) => p.luoi && !daDung.has(p.id));
    if (!cho.length || typeof IntersectionObserver === 'undefined') { if (cho.length) setDaDung(new Set(ds.map((p) => p.id))); return; }
    const io = new IntersectionObserver((es) => {
      const moi = es.filter((e) => e.isIntersecting).map((e) => (e.target as HTMLElement).dataset.phan!).filter(Boolean);
      if (moi.length) setDaDung((s) => { const n = new Set(s); moi.forEach((x) => n.add(x)); return n; });
    }, { rootMargin: '600px 0px' });
    cho.forEach((p) => { const el = phanRef.current.get(p.id); if (el) io.observe(el); });
    return () => io.disconnect();
  }, [ids, daDung]); // eslint-disable-line react-hooks/exhaustive-deps

  // Yêu cầu cuộn từ màn (mở trang theo ?the=, bấm lỗi, ghi xong sang phần sau). Nội dung phía trên còn đang nạp thì
  // cuộn lại vài lần cho đúng chỗ — dừng ngay khi người dùng tự cuộn / gõ phím.
  useLayoutEffect(() => {
    if (!den?.id || !ds.some((p) => p.id === den.id)) return;
    let huy = false;
    const dung = () => { huy = true; };
    const ev = ['wheel', 'touchstart', 'keydown', 'mousedown'] as const;
    ev.forEach((e) => window.addEventListener(e, dung, { passive: true, once: true }));
    cuonToi(den.id, den.n > 0);
    const hen = (den.n > 0 ? [] : [250, 700, 1400]).map((ms) => window.setTimeout(() => { if (!huy) cuonToi(den.id, false); }, ms));
    return () => { hen.forEach(clearTimeout); ev.forEach((e) => window.removeEventListener(e, dung)); };
  }, [den?.id, den?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  const doiThuGon = () => setThuGon((x) => { try { localStorage.setItem(KHOA_THU_GON, x ? '0' : '1'); } catch { /* nuot-loi: trình duyệt chặn localStorage — chỉ là ghi nhớ hiển thị */ } return !x; });

  // tiến độ chỉ tính phần khai báo có áp dụng trạng thái (phần không bắt buộc / mặc định không tính)
  const khai = ds.filter((p) => p.khaiBao && p.trangThai);
  const xong = khai.filter((p) => p.trangThai === 'xong').length;
  const pt = khai.length ? Math.round((xong / khai.length) * 100) : 0;
  let so = 0;
  return (
    <div ref={goc} className={`dsl${thuGon ? ' dsl-gon' : ''}`} style={{ ['--dsl-tren' as string]: `${tren}px` }}>
      <nav className="dsl-nav" aria-label="Các phần">
        {(tieuDe || khai.length > 0) && <div className="dsl-dau" title={`Hoàn thành ${xong}/${khai.length} nội dung khai báo`}>
          {tieuDe && <div className="dsl-dau-ten">{tieuDe}</div>}
          {khai.length > 0 && <>
            <div className="dsl-dau-so"><span>Hoàn thành {xong}/{khai.length} nội dung</span><span>{pt}%</span></div>
            <div className="dsl-tien-do"><span style={{ width: `${pt}%` }} /></div>
          </>}
        </div>}
        {nhom.map((g) => (
          <div key={g.ten} className="dsl-nhom">
            <div className="dsl-nhom-ten" title={g.ten}>{g.ten}</div>
            {g.phan.map((p) => {
              so += 1;
              const tt = p.trangThai;
              const dong2 = p.moTa ?? (tt ? NHAN_TT[tt] : dangXem === p.id ? 'Đang xem' : p.phuDe);
              return (
                <button key={p.id} type="button" className={`dsl-buoc${dangXem === p.id ? ' active' : ''}${p.mo ? ' mo' : ''}${tt ? ` tt-${tt}` : ''}`}
                  title={[p.ten, p.ghiChu].filter(Boolean).join(' — ')} aria-current={dangXem === p.id ? 'step' : undefined} onClick={() => cuonToi(p.id)}>
                  <span className="dsl-so">{tt === 'xong' ? <Check size={13} strokeWidth={3} /> : tt === 'loi' ? <AlertTriangle size={12} /> : so}</span>
                  <span className="dsl-chu"><span className="dsl-ten">{p.ten}</span>{dong2 && <span className="dsl-mota">{dong2}</span>}</span>
                </button>
              );
            })}
            {g.muc?.map((m) => (
              <button key={m.id} type="button" className="dsl-muc" title={m.canhBao ? `${m.ten} — ${m.canhBao} cảnh báo cần kiểm tra` : m.ten} onClick={m.onClick}>
                <span className="dsl-muc-icon">{m.icon}</span><span className="dsl-ten">{m.ten}</span>
                {m.canhBao ? <span className="dsl-muc-dem canh-bao">{m.canhBao}</span> : m.dem ? <span className="dsl-muc-dem">{m.dem}</span> : null}
              </button>))}
          </div>
        ))}
        <button type="button" className="dsl-thu-gon" title={thuGon ? 'Mở rộng menu các phần' : 'Thu gọn menu các phần'} onClick={doiThuGon}>
          {thuGon ? <PanelLeftOpen size={14} /> : <><PanelLeftClose size={14} /> Thu gọn</>}
        </button>
      </nav>
      <div className="dsl-noi-dung">
        {ds.map((p, i) => {
          const sau = ds[i + 1];
          const nut: { nhan: string; onClick: () => void; chinh?: boolean; goiY?: string } | null = p.tiepTuc === false ? null : p.tiepTuc ?? (p.khaiBao && sau ? { nhan: 'Tiếp tục', onClick: () => cuonToi(sau.id) } : null);
          return (
            <section key={p.id} id={`phan-${p.id}`} data-phan={p.id} ref={(el) => { if (el) phanRef.current.set(p.id, el); else phanRef.current.delete(p.id); }} className={`dsl-phan${dangXem === p.id ? ' dang-xem' : ''}${p.mo ? ' mo' : ''}${dong.has(p.id) ? ' dong' : ''}`}>
              <div className="dsl-phan-dau" role="button" tabIndex={0} aria-expanded={!dong.has(p.id)} title={dong.has(p.id) ? 'Mở phần này' : 'Thu gọn phần này'}
                onClick={(e) => { if (!(e.target as HTMLElement).closest('a, input, select, textarea')) doiDong(p.id); }} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); doiDong(p.id); } }}>
                <span className={`dsl-so${p.trangThai === 'xong' ? ' xong' : ''}`}>{p.trangThai === 'xong' ? <Check size={14} strokeWidth={3} /> : i + 1}</span>
                <div className="dsl-phan-chu"><h3 className="dsl-phan-ten">{p.ten}</h3>{dong.has(p.id) && p.tomTat ? <div className="dsl-phan-phu dsl-phan-tom">{p.tomTat}</div> : p.phuDe && <div className="dsl-phan-phu">{p.phuDe}</div>}</div>
                {p.trangThai === 'loi' && <span className="dsl-phan-tt loi" title={p.ghiChu}><AlertTriangle size={13} /> Cần kiểm tra</span>}
                {dong.has(p.id) && p.trangThai && p.trangThai !== 'loi' && <span className={`dsl-phan-tt tt-${p.trangThai}`}>{NHAN_TT[p.trangThai]}</span>}
                <ChevronDown size={18} className="dsl-phan-mui" />
              </div>
              {!dong.has(p.id) && <div className="dsl-phan-than">{daDung.has(p.id) ? p.noiDung : <div className="dsl-cho" />}</div>}
              {nut && !dong.has(p.id) && <div className="dsl-tiep">
                {nut.goiY || !sau ? <span className="dsl-tiep-chu">{nut.goiY}</span> : <span className="dsl-tiep-chu">Tiếp theo: <b>{sau.ten}</b>{sau.phuDe && <span className="muted"> — {sau.phuDe}</span>}</span>}
                {/* [2026-12-14 11:22 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-19: bỏ phép so nhãn với "Tiếp tục" (hai nhánh ra cùng chữ) */}
                {nut.chinh
                  ? <button type="button" className="btn btn-primary btn-sm" onClick={nut.onClick}>{nut.nhan}</button>
                  : <button type="button" className="btn btn-sm dsl-tiep-nut" onClick={nut.onClick}>{nut.nhan} <ArrowDown size={13} /></button>}
              </div>}
            </section>
          );
        })}
      </div>
    </div>
  );
}
