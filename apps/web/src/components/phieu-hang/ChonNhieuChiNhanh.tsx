// [2026-11-25 12:00 AM Nguyễn Văn Thủy] MH — Chọn NHIỀU chi nhánh nhận của đơn đặt: chi nhánh lập chứng từ + mọi chi nhánh con (đệ quy), tích theo cây (đóng góp)
// [2026-11-25 12:00 AM Nguyễn Văn Thủy] MH — hiện dạng cây thu gọn / mở (như bộ chọn chi nhánh của báo cáo), bỏ chọn được hết, + thêm chi nhánh (đóng góp)
/**
 * CHỌN NHIỀU CHI NHÁNH NHẬN — cây gồm chi nhánh `goc` và cả cây con của nó; bấm ▸ / ▾ để mở / thu gọn nhánh. Chi nhánh tích đầu
 * tiên là nơi nhận chính (dòng hàng mới mặc định nhận ở đây). Bỏ tích chi nhánh đang có dòng hàng → dòng về nơi nhận chính; bỏ hết
 * → đơn nhận tại chi nhánh lập chứng từ. Ô đã chọn chỉ hiện mã; tên ở chú thích rê chuột và trong cây.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Building2, ChevronDown, ChevronRight, MapPin, Store } from 'lucide-react';
import { useAuth, useQuyenMan } from '@/lib/auth';
import { useCayDonVi } from '@/lib/cayDonVi';
import { useT } from '@bizcity/web-shell/i18n';

// [2026-11-26 12:40 AM Nguyễn Văn Thủy] MH-NHAN — + Thêm chi nhánh mở hộp Thêm đơn vị của sơ đồ tổ chức, Thuộc = chi nhánh gốc của cây (đóng góp)
const ThemDonViTheoCay = lazy(() => import('@/components/phieu-hang/ThemTheoCoCau').then((m) => ({ default: m.ThemDonViTheoCay })));
const boDau = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
export const POP_STYLE = { position: 'fixed', maxHeight: 380, overflow: 'auto', zIndex: 80, background: 'var(--surface, #fff)', border: '1px solid var(--line)', borderRadius: 6, boxShadow: '0 6px 24px rgba(15,34,61,.18)', padding: 6 } as const;

/** Mở / đóng hộp thả xuống dưới một nút, đóng khi bấm ra ngoài hoặc Esc. */
export function useHopTha(rong: number) {
  const [mo, setMo] = useState<{ top: number; left: number; width: number } | null>(null);
  const nut = useRef<HTMLButtonElement>(null);
  const hop = useRef<HTMLDivElement>(null);
  const giu = useRef(false);
  useEffect(() => {
    if (!mo) return;
    const dong = (e: MouseEvent) => { const t = e.target as Node; if (!giu.current && !hop.current?.contains(t) && !nut.current?.contains(t)) setMo(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !giu.current) { e.stopPropagation(); setMo(null); } };
    document.addEventListener('mousedown', dong); document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('mousedown', dong); document.removeEventListener('keydown', esc, true); };
  }, [mo]);
  const bat = () => { if (mo) { setMo(null); return false; } const r = nut.current!.getBoundingClientRect(); setMo({ top: r.bottom + 2, left: Math.min(r.left, window.innerWidth - rong - 8), width: Math.max(r.width, rong) }); return true; };
  return { mo, setMo, nut, hop, bat, giu };
}

export function ChonNhieuChiNhanh({ goc, value, onChange, disabled, placeholder = 'Chọn chi nhánh nhận', nutXanh, mot, chiGom = null }: {
  goc: string; value: string[]; /** (giữ cho tương thích, không dùng) */ khoa?: string[]; onChange: (codes: string[]) => void; disabled?: boolean; placeholder?: string;
  /** [2026-11-25 11:35 PM Nguyễn Văn Thủy] MH-NHAN — hiện thành nút chính (màu xanh của hệ thống) "+ …" (cạnh dãy tab chi nhánh nhận của đơn đặt) thay cho ô ghi mã (đóng góp) */
  nutXanh?: boolean;
  /** [2026-11-26 12:45 AM Nguyễn Văn Thủy] MH-NHAN — chọn MỘT đơn vị (chi nhánh lập chứng từ): bấm là chọn + đóng; goc rỗng = cả cây công ty, mọi cấp (đóng góp) */
  mot?: boolean;
  /** [2026-12-10 kiennt] NT-MH-056 — chỉ cho chọn các đơn vị này (phạm vi áp dụng của hợp đồng): đơn vị khác ẩn, cấp trên của chúng hiện mờ không chọn được;
   *  đơn vị đang chọn từ trước vẫn hiện để bỏ. null = không giới hạn (đóng góp) */
  chiGom?: string[] | null;
}) {
  // [2026-12-15 02:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-25: chữ trơn qua t() (máy đổi bằng i18n-convert; chữ vi không đổi)
  const { t } = useT();
  const cay = useCayDonVi();
  const { can } = useAuth();
  const { lyDoMa } = useQuyenMan(); // [2026-12-29 08:22 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút luôn hiện, thiếu quyền thì khoá kèm lý do (đóng góp)
  const { mo, setMo, nut, hop, bat, giu } = useHopTha(380);
  const [q, setQ] = useState('');
  const [dong, setDong] = useState<Set<string>>(new Set());
  const [them, setThem] = useState(false);
  const d0 = goc ? cay.index.get(goc)?.depth ?? 0 : 0;
  const ds0 = useMemo(() => (goc ? [goc, ...cay.conCua(goc)] : cay.list.map((u) => u.code)).map((b) => { const u = cay.index.get(b); return { b, ten: u?.name ?? b, cap: u?.levelLabel ?? '', sau: Math.max(0, (u?.depth ?? d0) - d0), cha: u?.parentCode ?? null, con: Boolean(u?.hasKids), active: u?.isActive ?? true }; })
    .filter((x) => x.active || value.includes(x.b))
    // [2026-11-26 12:00 AM Nguyễn Văn Thủy] MH-NHAN — đủ mọi cấp con đệ quy (chi nhánh → cửa hàng…), không chặn ở cấp chi nhánh; kho vẫn chọn ở dòng (đóng góp)
    // Chi nhánh đang tích nhưng ngoài cây của chi nhánh lập (phiếu cũ / đổi chi nhánh lập): hiện cuối, chữ đỏ để bỏ.
    .concat((goc ? value : []).filter((b) => b !== goc && !cay.conCua(goc).includes(b)).map((b) => ({ b, ten: cay.index.get(b)?.name ?? b, cap: 'ngoài chi nhánh lập', sau: 0, cha: null, con: false, active: true, ngoai: true }))), [goc, cay, d0, value]);
  // NT-MH-056: giới hạn theo phạm vi — giữ đơn vị được chọn, đơn vị đang tích, và cấp trên của đơn vị được chọn (mờ)
  const gom = useMemo(() => (chiGom ? new Set(chiGom) : null), [chiGom]);
  const chaGom = useMemo(() => {
    const out = new Set<string>();
    if (gom) for (const c of gom) for (let p = cay.index.get(c)?.parentCode ?? null, n = 0; p && n < 30; p = cay.index.get(p)?.parentCode ?? null, n++) out.add(p);
    return out;
  }, [gom, cay]);
  const ds = useMemo(() => (gom ? ds0.filter((x) => gom.has(x.b) || value.includes(x.b) || chaGom.has(x.b)) : ds0), [ds0, gom, chaGom, value]);
  const moDong = (b: string) => Boolean(gom) && !gom!.has(b) && !value.includes(b);
  const coTrong = useMemo(() => new Set(ds.map((x) => x.b)), [ds]);
  const chaCua = (b: string) => { const out: string[] = []; for (let c = cay.index.get(b)?.parentCode ?? null, n = 0; c && coTrong.has(c) && n < 30; c = cay.index.get(c)?.parentCode ?? null, n++) out.push(c); return out; };
  // Mở hộp: thu gọn từ cấp 2 trở xuống, trừ đường tới chi nhánh đang tích.
  const moHop = () => {
    if (!bat()) return;
    setQ('');
    const mo1 = new Set(value.flatMap(chaCua));
    setDong(new Set(ds.filter((x) => x.con && x.sau >= 1 && !mo1.has(x.b)).map((x) => x.b)));
  };
  const k = boDau(q.trim());
  const khop = k ? new Set(ds.filter((x) => boDau(`${x.b} ${x.ten}`).includes(k)).flatMap((x) => [x.b, ...chaCua(x.b)])) : null;
  const coConHien = (b: string) => ds.some((y) => y.cha === b);
  const hien = ds.filter((x) => (khop ? khop.has(x.b) : !chaCua(x.b).some((c) => dong.has(c))));
  const doi = (c: string) => { if (mot) { onChange([c]); setMo(null); return; } onChange(value.includes(c) ? value.filter((x) => x !== c) : [...value, c]); };
  const togg = (b: string) => setDong((s) => { const n = new Set(s); if (n.has(b)) n.delete(b); else n.add(b); return n; });
  return (
    <>
      <button ref={nut} type="button" className={nutXanh ? 'btn btn-sm btn-primary' : 'input select'} disabled={disabled}
        style={nutXanh ? { whiteSpace: 'nowrap' } : { textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', width: '100%' }}
        title={value.length ? value.map((c, i) => `${i === 0 ? '★ ' : ''}${c} · ${cay.index.get(c)?.name ?? ''}`).join('\n') : `Chưa tích — đơn nhận tại chi nhánh lập chứng từ ${goc}. Tích một hoặc nhiều chi nhánh nhận (chi nhánh lập và các chi nhánh con)`}
        onClick={moHop}>
        {nutXanh ? placeholder : mot && value[0] ? <><span className="mono">{value[0]}</span> <span>{cay.index.get(value[0])?.name ?? ''}</span></> : value.length ? <span className="mono">{value.join(', ')}</span> : <span className="muted">{placeholder}</span>}
      </button>
      {mo && (
        <div ref={hop} className="mh-col-pop" style={{ ...POP_STYLE, top: mo.top, left: mo.left, width: mo.width }}>
          <input className="input" autoFocus placeholder="Tìm chi nhánh…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: '100%', marginBottom: 4 }} />
          {!hien.length && <div className="muted" style={{ padding: 6, fontSize: 12 }}>Không có chi nhánh khớp</div>}
          {hien.map((x) => {
            const Ic = x.sau === 0 && x.con ? Building2 : x.con ? MapPin : Store;
            const o = khop ? true : !dong.has(x.b);
            return (
              <div key={x.b} className={'ngoai' in x ? 'mh-bad' : undefined} style={{ display: 'flex', gap: 5, alignItems: 'center', padding: '2px 4px', paddingLeft: 4 + x.sau * 16, fontSize: 12.5, whiteSpace: 'nowrap' }} title={`${x.b} · ${x.ten}${x.cap ? ` (${x.cap})` : ''}`}>
                <button type="button" className="btn-ghost" style={{ width: 16, border: 0, background: 'none', padding: 0, cursor: coConHien(x.b) ? 'pointer' : 'default', color: 'var(--muted)' }} disabled={!coConHien(x.b) || Boolean(khop)} title={!coConHien(x.b) || Boolean(khop) ? t("bang:khoa.tree_toggle") : undefined} onClick={() => togg(x.b)} tabIndex={-1}>
                  {coConHien(x.b) ? (o ? <ChevronDown size={13} /> : <ChevronRight size={13} />) : null}
                </button>
                <label style={{ display: 'flex', gap: 5, alignItems: 'center', cursor: moDong(x.b) ? 'default' : 'pointer', minWidth: 0, flex: 1, ...(moDong(x.b) ? { opacity: 0.5 } : {}) }}
                  title={moDong(x.b) ? 'Ngoài phạm vi áp dụng của hợp đồng — hiện để thấy vị trí trong cây' : undefined}>
                  <input type={mot ? 'radio' : 'checkbox'} checked={value.includes(x.b)} disabled={moDong(x.b)} title={moDong(x.b) ? 'Ngoài phạm vi áp dụng của hợp đồng — chọn đơn vị con trong phạm vi, hoặc mở rộng Phạm vi áp dụng ở hợp đồng' : undefined} onChange={() => doi(x.b)} />
                  <Ic size={13} style={{ color: 'var(--muted)', flex: 'none' }} />
                  <span className="mono">{x.b}</span><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: x.con ? 600 : undefined }}>{x.ten}</span>
                </label>
                {!mot && value[0] === x.b && <span className="badge badge-info" style={{ fontSize: 10 }}>chính</span>}
              </div>
            );
          })}
          <div style={{ borderTop: '1px solid var(--line)', marginTop: 4, paddingTop: 4, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {!mot && <button type="button" className="btn btn-xs" disabled={!value.length} title="Bỏ hết — đơn nhận tại chi nhánh lập chứng từ" onClick={() => onChange([])}>Bỏ chọn hết</button>}
            <button disabled={!!lyDoMa('catalog:write')} type="button" className="btn btn-xs" title={lyDoMa('catalog:write') ?? "Thêm chi nhánh mới (Cơ cấu tổ chức)"} onClick={() => { giu.current = true; setThem(true); }}>+ Thêm chi nhánh</button>
            <button type="button" className="btn btn-xs btn-ghost" onClick={() => setDong(new Set())}>{t('grid.expand_all')}</button>
            <button type="button" className="btn btn-xs btn-ghost" onClick={() => setDong(new Set(ds.filter((x) => x.con && x.sau >= 1).map((x) => x.b)))}>{t('filter.collapse')}</button>
            <button type="button" className="btn btn-xs btn-primary" style={{ marginLeft: 'auto' }} onClick={() => setMo(null)}>{t('ketoan:action.done')}</button>
          </div>
        </div>
      )}
      {them && (
        <Suspense fallback={null}>
          <ThemDonViTheoCay cha={goc || value[0] || null} onSaved={(c) => { if (c && !value.includes(c)) onChange(mot ? [c] : [...value, c]); }} onClose={() => { setThem(false); giu.current = false; }} />
        </Suspense>
      )}
    </>
  );
}
