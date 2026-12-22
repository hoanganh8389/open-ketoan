/**
 * Chọn CHI NHÁNH ĐANG LÀM VIỆC (lib/workBranch): nút trên thanh trên cùng (hiện chi nhánh đang ở, bấm để chuyển) và màn Hệ
 * thống → HT04. Danh sách gõ tìm được (mã / tên, không dấu), xếp theo chi nhánh cha → shop; phím ↑ ↓ Enter để chọn nhanh.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { api } from '@/lib/api';
import { useWorkBranch, workBranch } from '@/lib/workBranch';
import { useAuth } from '@/lib/auth';
import { useBranches } from './filters';
import { useCayDonVi } from '@/lib/cayDonVi';
import { Modal } from './ui';
import { useT } from '@bizcity/web-shell/i18n';

interface Node { code: string; name: string; level: '' | 'branch' | 'shop'; parentCode: string | null; isActive: boolean }
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();

/** Danh sách chi nhánh theo cây (có phân cấp thì cha trước, shop sau, thụt vào); không đọc được cây thì danh sách phẳng. */
function useBranchList(): (Node & { depth: number; parentName?: string; hasKids?: boolean; levelLabel?: string })[] {
  const flat = useBranches();
  const cay = useCayDonVi();
  const tree = useQuery({ queryKey: ['ton-max', 'hierarchy'], queryFn: () => api.get<{ branches: Node[] }>('/api/v1/stock/hierarchy'), staleTime: 60_000, retry: false });
  return useMemo(() => {
    // [2026-11-21 Nguyễn Văn Thủy] cây cơ cấu nhiều cấp (Công ty → Miền → Chi nhánh → Cửa hàng), cha trước, con thụt vào (đóng góp)
    if (cay.ready && cay.list.length) return cay.list.map((u) => ({ code: u.code, name: u.name, level: (u.hasKids ? 'branch' : 'shop') as Node['level'], parentCode: u.parentCode, isActive: u.isActive, depth: u.depth, parentName: u.parentPath.split(' › ').pop() || undefined, hasKids: u.hasKids, levelLabel: u.levelLabel }));
    const nodes: Node[] = tree.data?.branches ?? (flat.data ?? []).map((b) => ({ code: b.code, name: b.name, level: '' as const, parentCode: null, isActive: b.isActive }));
    const parents = nodes.filter((b) => b.level === 'branch');
    const out: (Node & { depth: number; parentName?: string })[] = [];
    for (const p of parents) {
      out.push({ ...p, depth: 0 });
      for (const s of nodes.filter((x) => x.parentCode === p.code)) out.push({ ...s, depth: 1, parentName: p.name });
    }
    for (const b of nodes.filter((x) => x.level !== 'branch' && !parents.some((p) => p.code === x.parentCode))) out.push({ ...b, depth: 0 });
    return out;
  }, [tree.data, flat.data, cay]);
}

// [2026-11-13 06:30 PM kiennt] PHAN-QUYEN — bản thử: người có vai trò gán theo chi nhánh chỉ thấy / chỉ chuyển sang các chi nhánh đó (đóng góp)
/** Chi nhánh được làm việc (null = mọi chi nhánh). */
export function useMyBranches(): string[] | null {
  const { user } = useAuth();
  return user?.branches?.length ? user.branches : null;
}

export function useWorkBranchName() {
  const code = useWorkBranch();
  const list = useBranchList();
  const b = list.find((x) => x.code === code);
  return { code, name: b?.name ?? '', node: b };
}

/** Bảng chọn chi nhánh (dùng trong hộp thoại và màn HT04). */
// [2026-12-21 02:59 PM Võ Hoàng] BL-23 — chọn chi nhánh trong phạm vi một ghế mà chưa chuyển ngay (hộp Đổi nơi làm việc): `chiTrong`, `chon`, `onChon`; bỏ trống thì như cũ (đóng góp)
export function ChonChiNhanh({ onPicked, autoFocus = true, chiTrong, chon, onChon }: {
  onPicked?: (code: string) => void; autoFocus?: boolean;
  /** Chỉ hiện các chi nhánh này (phạm vi của ghế; null / bỏ trống = theo quyền làm việc). */ chiTrong?: string[] | null;
  /** Có `onChon`: chọn chưa đổi chi nhánh làm việc, chỉ báo lên; `chon` là chi nhánh đang được chọn trong hộp. */ chon?: string; onChon?: (code: string) => void;
}) {
  // [2026-12-15 02:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-25: chữ trơn qua t() (máy đổi bằng i18n-convert; chữ vi không đổi)
  const { t } = useT();
  const all = useBranchList();
  const mine = useMyBranches();
  const list = useMemo(() => all.filter((b) => (!mine || mine.includes(b.code)) && (!chiTrong || chiTrong.includes(b.code))), [all, mine, chiTrong]);
  const current = useWorkBranch();
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const shown = useMemo(() => {
    const f = fold(q.trim());
    return list.filter((b) => (b.isActive || b.code === current) && (!f || fold(`${b.code} ${b.name} ${b.parentName ?? ''}`).includes(f)));
  }, [list, q, current]);
  useEffect(() => { setHi(0); }, [q]);
  useEffect(() => { listRef.current?.querySelector('.cnlv-item.hi')?.scrollIntoView({ block: 'nearest' }); }, [hi]);
  const pick = (code: string) => { if (onChon) { onChon(code); return; } workBranch.set(code); onPicked?.(code); };
  const cur = list.find((b) => b.code === current);
  return (
    <div className="cnlv">
      <div className="cnlv-now">
        <MapPin size={15} /> Đang làm việc ở: {cur ? <b>{cur.code} · {cur.name}</b> : <span className="muted">chưa chọn — phiếu mới chưa tự điền chi nhánh</span>}
        {cur?.parentName && <span className="muted"> (thuộc {cur.parentName})</span>}
        {current && !mine && !onChon && <button type="button" className="btn btn-xs" style={{ marginLeft: 'auto' }} onClick={() => pick('')}>{t('ketoan:action.clear_selection')}</button>}
      </div>
      <input className="input" type="search" autoFocus={autoFocus} placeholder="Gõ mã hoặc tên chi nhánh (vd 08000, phu tho, lam thao)…" value={q} onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(shown.length - 1, h + 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(0, h - 1)); }
          else if (e.key === 'Enter' && shown[hi]) { e.preventDefault(); pick(shown[hi]!.code); }
        }} />
      <div className="cnlv-list" ref={listRef}>
        {shown.map((b, i) => (
          <button type="button" key={b.code} className={`cnlv-item${b.code === (onChon ? chon : current) ? ' on' : ''}${i === hi ? ' hi' : ''}${b.level === 'branch' ? ' parent' : ''}`} style={{ paddingLeft: 10 + (q.trim() ? 0 : b.depth * 18) }} onMouseEnter={() => setHi(i)} onClick={() => pick(b.code)}>
            {!q.trim() && b.depth > 0 && <span className="cnlv-nhanh">└</span>}<span className="mono">{b.code}</span> <span className="nm">{b.name}</span>
            {q.trim() && b.parentName && <span className="muted" style={{ fontSize: 11.5 }}>thuộc {b.parentName}</span>}
            {b.levelLabel ? <span className={`badge ${b.hasKids ? 'badge-warn' : ''}`}>{b.levelLabel}</span> : b.level === 'branch' && <span className="badge badge-warn">chi nhánh cha</span>}
            {b.code === current && <span className="badge badge-ok">đang ở</span>}
          </button>
        ))}
        {!shown.length && <div className="muted" style={{ padding: 8 }}>Không thấy chi nhánh nào.</div>}
      </div>
      {mine && !onChon && <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Bạn được làm việc ở {mine.length} chi nhánh: {mine.join(', ')} (theo vai trò gán tại chi nhánh ở HT12). Đổi chi nhánh thì quyền, menu, nút đổi theo.</div>}
    </div>
  );
}

/** Nút trên thanh trên cùng: hiện chi nhánh đang ở, bấm để chuyển (phím tắt Alt + B). */
// [2026-12-21 02:59 PM Võ Hoàng] BL-23 — có `moHop` thì bấm / Alt + B mở hộp Đổi nơi làm việc (ghế + chi nhánh) thay hộp Chuyển chi nhánh (đóng góp)
export function NutChiNhanh({ moHop }: { moHop?: () => void } = {}) {
  const { t } = useT();
  const { code, name } = useWorkBranchName();
  const mine = useMyBranches();
  const fixed = mine?.length === 1 && !moHop;
  const mo = () => (moHop ? moHop() : setOpen(true));
  const [open, setOpen] = useState(false);
  // Chi nhánh làm việc phải nằm trong phạm vi (bị thu hồi lần gán sau khi đã chọn → về chi nhánh đầu tiên).
  useEffect(() => { if (mine && !mine.includes(code)) workBranch.set(mine[0]!); }, [mine, code]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (!fixed && e.altKey && e.key.toLowerCase() === 'b') { e.preventDefault(); mo(); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [fixed, moHop]); // eslint-disable-line react-hooks/exhaustive-deps
  // [2026-12-22 10:35 AM Nguyễn Văn Thủy] HT12-CHUAN — P0-8: tài khoản chưa giao nơi làm việc (mức Chặt) → báo ngay trên thanh trên cùng (đóng góp)
  const { user } = useAuth();
  if (user?.chuaGiaoNoi) return <span className="cnlv-btn empty" style={{ color: "#b91c1c", cursor: "default" }} title={t('ketoan:cnlv.chua_giao_title')}><MapPin size={15} /> <span>{t('ketoan:cnlv.chua_giao')}</span></span>;
  return (
    <>
      <button type="button" className={`cnlv-btn${code ? '' : ' empty'}`} onClick={() => !fixed && mo()} style={fixed ? { cursor: 'default' } : undefined} title={`${code ? `Đang làm việc: ${code} ${name}` : 'Chưa chọn chi nhánh làm việc'} — phiếu mới tự điền chi nhánh này. ${fixed ? 'Bạn chỉ làm việc ở chi nhánh này' : 'Chọn để chuyển (Alt + B)'}`}>
        <MapPin size={15} /> <span>{code ? <><b>{code}</b><span className="cnlv-name"> {name}</span></> : <>Chọn chi nhánh<span className="cnlv-name"> làm việc</span></>}</span>
      </button>
      {open && <Modal title="Chuyển chi nhánh làm việc" onClose={() => setOpen(false)} footer={<button className="btn" onClick={() => setOpen(false)}>{t('ui.close')}</button>}>
        <div className="full"><ChonChiNhanh onPicked={() => setOpen(false)} /></div>
      </Modal>}
    </>
  );
}
