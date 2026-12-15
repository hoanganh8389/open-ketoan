// [2026-11-06 01:30 AM Nguyễn Văn Thủy] MENU — thanh mép phải: icon cố định, bấm mở bảng, đưa chuột ra ngoài tự thu (đóng góp)
/**
 * THANH MÉP PHẢI: các icon luôn hiện ở mọi màn, có dấu cảnh báo, bấm mới mở bảng.
 *  - Thêm công cụ mới: thêm một phần tử vào `panels`.
 *  - Nút thu nhỏ hoặc đưa chuột ra ngoài bảng thì bảng thu về icon; đang gõ dở hoặc đã ghim thì giữ nguyên.
 *  - Nội dung đi theo nhóm đang làm (`active`), đổi nhóm là việc và lối tắt đổi theo.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ClipboardCheck, ListChecks, Maximize2, Minimize2, PanelRightClose, Pin, PinOff, Sparkles, type LucideIcon } from 'lucide-react';
import { datChoChua, useOGanThemHien } from './oGanThem';
import type { MenuItem } from '@ketoan/contracts';
import type { GonGroup } from '../menu-gon';
import { TroLyPanel } from './TroLyPanel';
import { ViecPanel } from './ViecPanel';
import { useViec, viecOf } from './useViec';

const PIN_KEY = 'ketoan.rail.pin';
const CLOSE_DELAY = 350;
const readPin = () => { try { return localStorage.getItem(PIN_KEY) === '1'; } catch { return false; } };
// [2026-12-09 kiennt] NT-MH-052 — (lấy lại từ NT-MH-039) bề rộng bảng kéo được, nhớ theo máy; bảng gắn thêm (Trợ lý mua hàng) nhớ đang mở / đóng để phiếu sau tự mở (đóng góp)
const RONG_KEY = 'ketoan.rail.w';
const GAN_KEY = 'ketoan.rail.gan-mo';
const readRong = () => { try { const n = Number(localStorage.getItem(RONG_KEY)); return n >= 300 && n <= 900 ? n : 380; } catch { return 380; } };
const readGanMo = () => { try { return localStorage.getItem(GAN_KEY) === '1'; } catch { return false; } };

interface Panel { key: string; label: string; icon: LucideIcon; hint: string; /** Bảng có màu riêng (Trợ lý). */ ai?: boolean; badge?: { text: string; tone: 'bad' | 'warn' | 'info' } | null; body: ReactNode }

export function RightRail({ menu, groups, active, assistant }: { menu: MenuItem[]; groups: GonGroup[]; active?: GonGroup; assistant: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const [pinned, setPinned] = useState(readPin);
  const root = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const viec = useViec();

  const close = () => setOpen(null);
  const [rong, setRong] = useState(readRong);
  const ganMo = Boolean(open?.startsWith('gan:'));
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — Trợ lý mua hàng phóng to phủ cả phiếu để đọc kỹ, bấm lại thu về cột bên phải (đóng góp)
  const [phongTo, setPhongTo] = useState(false);
  useEffect(() => { if (!ganMo) setPhongTo(false); }, [ganMo]);
  // Bấm một việc, một màn: mở màn đó và thu bảng để nhường chỗ (đã ghim thì giữ).
  const onGo = () => { if (!pinned) close(); };
  const togglePin = () => setPinned((v) => { try { localStorage.setItem(PIN_KEY, v ? '0' : '1'); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ (chế độ riêng tư / đầy) — chỉ mất phần ghi nhớ giao diện */ } return !v; });

  // Đang gõ dở trong bảng thì không tự thu kẻo mất chỗ đang gõ.
  const busy = () => { const el = document.activeElement; return el instanceof HTMLInputElement && Boolean(el.value) && Boolean(root.current?.contains(el)); };
  const stopTimer = () => window.clearTimeout(timer.current);
  const onLeave = () => { if (pinned || !open || ganMo) return; // bảng gắn thêm (Trợ lý mua hàng) không tự thu khi rê chuột ra
    stopTimer(); timer.current = window.setTimeout(() => { if (!busy()) close(); }, CLOSE_DELAY); };
  useEffect(() => stopTimer, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (!pinned && !ganMo && !root.current?.contains(t) && !t.closest('.modal-mask, .help-drawer')) close();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !ganMo) close(); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open, pinned, ganMo]);
  // Trang Trợ lý gọi mở bảng.
  useEffect(() => {
    const show = () => setOpen('tro-ly');
    window.addEventListener('troly:open', show);
    return () => window.removeEventListener('troly:open', show);
  }, []);

  // [2026-12-09 kiennt] NT-MH-052 — ô gắn thêm: màn đang mở (phiếu mua) gắn bảng riêng (Trợ lý mua hàng) vào thanh, nút đứng đầu thanh (đóng góp)
  const cacGan = useOGanThemHien();
  const ganId = cacGan[0]?.id ?? '';
  const refGan = useRef(new Map<string, (el: HTMLDivElement | null) => void>());
  const choChua = useCallback((id: string) => {
    let f = refGan.current.get(id);
    if (!f) { f = (el) => datChoChua(id, el); refGan.current.set(id, f); }
    return f;
  }, []);
  useEffect(() => { if (open?.startsWith('gan:') && !cacGan.some((g) => `gan:${g.id}` === open)) setOpen(null); }, [cacGan, open]);
  // Mở phiếu: lần trước để mở bảng thì tự mở; đóng / mở được nhớ lại.
  // [2026-12-13 Nguyễn Văn Thủy] UXMH — vào phiếu không tự mở Trợ lý mua hàng; cần thì bấm icon (đóng góp)
  void readGanMo;
  // Trợ lý mua hàng mở thành cột bên phải: phiếu co lại nhường chỗ (không đè lên phiếu như hộp nổi).
  useEffect(() => {
    const b = document.body;
    b.classList.toggle('rail-dock', ganMo);
    b.style.setProperty('--rail-mo', ganMo && !phongTo ? `min(max(${rong}px, 26vw), 45vw)` : '0px');
    return () => { b.classList.remove('rail-dock'); b.style.removeProperty('--rail-mo'); };
  }, [ganMo, rong, phongTo]);
  useEffect(() => { if (ganId) { try { localStorage.setItem(GAN_KEY, open === `gan:${ganId}` ? '1' : '0'); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ máy — chỉ không nhớ lựa chọn */ } } }, [open, ganId]);
  // Màn gọi mở / thu bảng gắn của mình (moOGanThem / dongOGanThem).
  useEffect(() => {
    const mo = (e: Event) => setOpen(`gan:${(e as CustomEvent<string>).detail}`);
    const dong = (e: Event) => setOpen((o) => (o === `gan:${(e as CustomEvent<string>).detail}` ? null : o));
    window.addEventListener('rail:gan-mo', mo); window.addEventListener('rail:gan-dong', dong);
    return () => { window.removeEventListener('rail:gan-mo', mo); window.removeEventListener('rail:gan-dong', dong); };
  }, []);
  const keo = (e: React.MouseEvent) => {
    e.preventDefault();
    const railW = root.current?.querySelector('.rail-icons')?.getBoundingClientRect().width ?? 44;
    let w = rong;
    const move = (ev: MouseEvent) => { w = Math.max(300, Math.min(900, Math.round(window.innerWidth - railW - ev.clientX))); setRong(w); };
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); document.body.style.cursor = ''; try { localStorage.setItem(RONG_KEY, String(w)); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ máy — chỉ không nhớ độ rộng */ } };
    document.body.style.cursor = 'col-resize';
    window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
  };
  const mine = viecOf(viec.items, active?.key);
  const loi = mine.filter((v) => v.level === 'error').length;
  const panels: Panel[] = [
    ...cacGan.map((g) => ({
      key: `gan:${g.id}`, label: g.nhan, icon: g.icon ?? ClipboardCheck, hint: g.huy ? `${g.nhan}: ${g.huy.text} kiểm tra` : g.nhan, badge: g.huy ?? null,
      body: <div key={g.id} className="rail-scroll rail-gan-them" ref={choChua(g.id)} />,
    })),
    {
      key: 'viec', label: 'Nghiệp vụ cần xử lý', icon: ListChecks,
      hint: mine.length ? `Nghiệp vụ cần xử lý${active ? ` · ${active.label}` : ''}: ${mine.length} việc${loi ? `, ${loi} cần xử lý gấp` : ''}` : 'Nghiệp vụ cần xử lý',
      badge: loi ? { text: '!', tone: 'bad' } : mine.length ? { text: String(mine.length), tone: 'warn' } : null,
      body: <ViecPanel items={viec.items} loading={viec.loading} group={active} groups={groups} onRefresh={viec.refresh} onGo={onGo} />,
    },
    ...(assistant ? [{
      key: 'tro-ly', label: 'Trợ lý', icon: Sparkles, ai: true, hint: 'Trợ lý: việc nên làm, lối tắt, tìm màn và hướng dẫn',
      body: <TroLyPanel menu={menu} items={viec.items} group={active} onShowViec={() => setOpen('viec')} onGo={onGo} />,
    }] : []),
    // [2026-12-10 06:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 S046-5e-1 — Q046-16 = a: Thông báo chuyển sang chuông của lõi trên thanh trên cùng (layout/ThongBao.tsx); thanh mép phải còn Việc cần làm, Trợ lý
  ];
  const cur = panels.find((p) => p.key === open);

  return (
    <div className="rail" ref={root} onMouseEnter={stopTimer} onMouseLeave={onLeave}>
      <div className="rail-icons" role="toolbar" aria-label="Công cụ mép phải">
        {panels.map((p) => (
          <button key={p.key} type="button" className={`rail-btn${p.ai ? ' ai' : ''}${open === p.key ? ' active' : ''}`} title={p.hint} aria-label={p.hint} aria-pressed={open === p.key} onClick={() => setOpen((o) => (o === p.key ? null : p.key))}>
            <p.icon size={19} />
            {p.badge && <span key={`${active?.key}:${p.badge.text}`} className={`rail-badge ${p.badge.tone}`}>{p.badge.text}</span>}
          </button>
        ))}
      </div>
      {cur && (
        <aside className={`rail-panel${cur.ai ? ' ai' : ''}`} aria-label={cur.label} style={{ width: ganMo && phongTo ? 'calc(100vw - var(--rail-w))' : ganMo ? `min(max(${rong}px, 26vw), 45vw)` : `min(${rong}px, calc(100vw - var(--rail-w)))` }}>
          <div className="rail-keo" onMouseDown={keo} onDoubleClick={() => { setRong(380); try { localStorage.removeItem(RONG_KEY); } catch { /* nuot-loi: như trên */ } }} title="Kéo để đổi bề rộng (bấm đúp: về mặc định)" />
          <div className="rail-head">
            <cur.icon size={17} />
            <b>{cur.label}</b>
            {ganMo && <button type="button" className="rail-mini" title={phongTo ? 'Thu gọn về cột bên phải' : 'Mở rộng Trợ lý ra toàn phiếu'} aria-pressed={phongTo} onClick={() => setPhongTo((x) => !x)}>{phongTo ? <Minimize2 size={15} /> : <Maximize2 size={15} />}</button>}
            <button type="button" className="rail-mini" title={pinned ? 'Bỏ ghim: đưa chuột ra ngoài sẽ tự thu' : 'Ghim: giữ bảng mở khi đưa chuột ra ngoài'} aria-pressed={pinned} onClick={togglePin}>{pinned ? <PinOff size={15} /> : <Pin size={15} />}</button>
            <button type="button" className="rail-mini" title="Thu nhỏ về thanh mép phải" onClick={close}><PanelRightClose size={16} /></button>
          </div>
          {cur.body}
        </aside>
      )}
    </div>
  );
}
