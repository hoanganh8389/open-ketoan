// [2026-12-23 03:40 AM Nguyễn Văn Thủy] BL-25 — Sơ đồ ERP: một màn nhìn cả hệ thống — khối nghiệp vụ × giai đoạn, luồng chứng từ thật, ai làm (đóng góp)
/**
 * SƠ ĐỒ ERP (/so-do-erp)
 *  - Làn = khối nghiệp vụ; cột = giai đoạn (khai báo → lập → thực hiện → chốt → thanh toán → ghi sổ → báo cáo). Khai ở luong-erp.ts.
 *  - Mũi tên = luồng thiết kế; số trên mũi tên = số chứng từ thật nối theo luồng đó trong kỳ (GET /api/v1/documents/flow),
 *    nét đứt = trong kỳ chưa phát sinh. Rê chuột lên ô: chỉ sáng các luồng của ô đó.
 *  - Ô viền đậm = việc chính của ô thuộc quyền của bạn (vai trò × chi nhánh làm việc); ô mờ = chưa được phân quyền màn / đang phát triển.
 *  - Bấm ô: ngăn bên phải — ai làm (vai trò mặc định của mã quyền), chứng từ trong kỳ theo trạng thái (mở thẳng Sổ chứng từ),
 *    luồng vào / ra thực tế, màn và báo cáo của bước.
 *  - Không cảnh báo, không tô đỏ: màn này để nhìn tổng quan; việc cần làm ở Bàn làm việc.
 */
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import * as Icons from 'lucide-react';
import { useT } from '@bizcity/web-shell/i18n';
import { api } from '@/lib/api';
import { num } from '@/lib/format';
import { useAuth } from '@/lib/auth';
import { quyenTai } from '@/lib/ghe';
import { useWorkBranch } from '@/lib/workBranch';
import { PageHeader } from '@/components/PageHeader';
import { BranchSelect, DateRange } from '@/components/filters';
import { Drawer, ErrorBox } from '@/components/ui';
import { useAppMenu } from '../../layout/useAppMenu';
import { FLOWS, LANES, PEOPLE, STAGES, STEPS, type ErpStep } from './luong-erp';
import './so-do-erp.css';

interface Flow { from: string; to: string; branches: string[] | null; nodes: { docType: string; status: string; count: number }[]; edges: { from: string; to: string; role: string; count: number }[] }
interface PermFile { module: string; groups: { permissions: { key: string; label: string; roles?: string[] }[] }[] }
type Status = 'draft' | 'pending' | 'approved' | 'in_progress' | 'done' | 'cancelled';
const STATUSES: Status[] = ['draft', 'pending', 'approved', 'in_progress', 'done', 'cancelled'];

function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const C = (Icons as unknown as Record<string, Icons.LucideIcon>)[name] ?? Icons.FileText;
  return <C size={size} />;
}
const pathOnly = (p: string) => p.split('?')[0]!;
const year = new Date().getFullYear();

/** Loại chứng từ → ô. */
const STEP_OF_TYPE = new Map(STEPS.flatMap((s) => (s.types ?? []).map((t) => [t, s.id] as const)));

/** Số chứng từ theo ô × trạng thái; cạnh thực tế gộp theo cặp ô. */
function demTheoBuoc(data: Flow | undefined) {
  const perStep = new Map<string, Record<string, number>>();
  for (const n of data?.nodes ?? []) {
    const id = STEP_OF_TYPE.get(n.docType);
    if (!id) continue;
    const r = perStep.get(id) ?? {};
    r[n.status] = (r[n.status] ?? 0) + n.count;
    perStep.set(id, r);
  }
  const stepEdges = new Map<string, number>();
  for (const e of data?.edges ?? []) {
    const a = STEP_OF_TYPE.get(e.from); const b = STEP_OF_TYPE.get(e.to);
    if (!a || !b || a === b) continue;
    stepEdges.set(`${a}>${b}`, (stepEdges.get(`${a}>${b}`) ?? 0) + e.count);
  }
  return { perStep, stepEdges };
}

export function SoDoErpPage() {
  const { t } = useT();
  const { user } = useAuth();
  const cn = useWorkBranch();
  // Quyền ở chi nhánh đang làm (vai trò toàn đơn vị + vai trò gán tại chi nhánh, trừ bị Cấm) — đúng như HT12.
  const can = useMemo(() => (user ? quyenTai({ permissions: user.permissions, theoChiNhanh: user.theoChiNhanh, camTheoChiNhanh: user.camTheoChiNhanh }, cn) : () => false), [user, cn]);
  const menu = useAppMenu();
  const [from, setFrom] = useState(`${year}-01-01`);
  const [to, setTo] = useState(`${year}-12-31`);
  const [branch, setBranch] = useState('');
  const [hover, setHover] = useState<string | null>(null);
  const [open, setOpen] = useState<ErpStep | null>(null);

  const q = useQuery({ queryKey: ['documents-flow', from, to, branch], queryFn: () => api.get<Flow>('/api/v1/documents/flow', { from, to, ...(branch ? { branch } : {}) }) });
  const pq = useQuery({ queryKey: ['permissions'], queryFn: () => api.get<PermFile[]>('/api/v1/permissions'), staleTime: 600_000 });

  // Màn người dùng mở được (menu đã lọc theo quyền).
  const paths = useMemo(() => new Set(menu.flatMap((m) => [m, ...(m.children ?? [])]).map((m) => m.path).filter(Boolean).map((p) => pathOnly(p!))), [menu]);
  const perms = useMemo(() => new Map((pq.data ?? []).flatMap((f) => f.groups.flatMap((g) => g.permissions)).map((p) => [p.key, p])), [pq.data]);

  const { perStep, stepEdges } = useMemo(() => demTheoBuoc(q.data), [q.data]);
  const total = (id: string) => Object.values(perStep.get(id) ?? {}).reduce((s, n) => s + n, 0);

  // Vẽ mũi tên theo vị trí thật của các ô.
  const wrap = useRef<HTMLDivElement>(null);
  const boxes = useRef(new Map<string, HTMLElement>());
  const lanes = useRef(new Map<string, HTMLElement>());
  const [lines, setLines] = useState<{ key: string; from: string; to: string; d: string; mx: number; my: number }[]>([]);
  const layout = useCallback(() => {
    const w = wrap.current;
    if (!w) return;
    const o = w.getBoundingClientRect();
    const out: typeof lines = [];
    // Đường đi không cắt qua ô: rời ô nguồn ở cạnh phải, đi theo ranh giới giữa hai làn, xuống / lên trong lề trái của cột đích rồi vào ô đích.
    FLOWS.forEach((f, i) => {
      const a = boxes.current.get(f.from)?.getBoundingClientRect(); const b = boxes.current.get(f.to)?.getBoundingClientRect();
      const la = STEPS.find((s) => s.id === f.from)?.lane; const lb = STEPS.find((s) => s.id === f.to)?.lane;
      const laneA = la ? lanes.current.get(la)?.getBoundingClientRect() : undefined;
      if (!a || !b || !laneA) return;
      const X = (v: number) => v - o.left; const Y = (v: number) => v - o.top;
      const ay = Y(a.top + a.height / 2); const by = Y(b.top + b.height / 2);
      const inB = X(b.left) - 10; const outA = X(a.right) + 8;
      let d: string; let mx: number; let my: number;
      if (la === lb && b.left >= a.right - 4) {
        d = Math.abs(ay - by) < 2 ? `M${X(a.right)},${ay} H${X(b.left) - 2}` : `M${X(a.right)},${ay} H${inB} V${by} H${X(b.left) - 2}`;
        mx = (X(a.right) + inB) / 2; my = ay;
      } else if (la === lb) {
        const x = X(a.left) - 8;
        d = `M${X(a.left)},${ay} H${x} V${by} H${X(b.left) - 2}`; mx = x; my = (ay + by) / 2;
      } else {
        const down = b.top > a.top;
        const yb = Y(down ? laneA.bottom : laneA.top) + (down ? -1 : 1) * (3 + (i % 3) * 4);
        d = `M${X(a.right)},${ay} H${outA} V${yb} H${inB} V${by} H${X(b.left) - 2}`;
        mx = Math.abs(inB - outA) > 30 ? (outA + inB) / 2 : inB; my = Math.abs(inB - outA) > 30 ? yb : (yb + by) / 2;
      }
      out.push({ key: `${f.from}>${f.to}`, from: f.from, to: f.to, d, mx, my });
    });
    setLines(out);
  }, []);
  useLayoutEffect(() => {
    layout();
    const ro = new ResizeObserver(layout);
    if (wrap.current) ro.observe(wrap.current);
    return () => ro.disconnect();
  }, [layout, q.data, menu.length]);

  const related = (id: string, k: { from: string; to: string }) => k.from === id || k.to === id;

  return (
    <div className="erp-map">
      <PageHeader title={t('ketoan:erp.title')} code="HT00" subtitle={t('ketoan:erp.subtitle')} />
      <div className="erp-filter">
        <DateRange from={from} to={to} onChange={(a, b) => { setFrom(a); setTo(b); }} />
        <BranchSelect value={branch} onChange={setBranch} multiple={false} />
        <span className="muted erp-legend">{t('ketoan:erp.legend')}</span>
      </div>
      <ErrorBox error={q.error ? String(q.error) : null} />

      <div className="erp-grid-wrap" ref={wrap}>
        <svg className="erp-lines" aria-hidden>
          <defs><marker id="erp-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" /></marker></defs>
          {lines.map((l) => {
            const a = STEPS.find((s) => s.id === l.from); const b = STEPS.find((s) => s.id === l.to);
            const measured = Boolean(a?.types?.length && b?.types?.length);
            const n = stepEdges.get(l.key) ?? 0;
            const dim = hover !== null && !related(hover, l);
            const flow = FLOWS.find((f) => `${f.from}>${f.to}` === l.key)!;
            return (
              <g key={l.key} className={`erp-line${dim ? ' dim' : ''}${measured && !n ? ' none' : ''}`}>
                <title>{`${a?.label} → ${b?.label}: ${flow.label}${measured ? ` — ${n}` : ''}`}</title>
                <path d={l.d} markerEnd="url(#erp-arrow)" style={{ strokeWidth: 1.4 + Math.min(3, Math.log10(n + 1)) }} />
                {measured && n > 0 ? <text x={l.mx} y={l.my - 4} textAnchor="middle">{num(n, 0)}</text> : null}
              </g>
            );
          })}
        </svg>

        <div className="erp-grid" style={{ gridTemplateColumns: `150px repeat(${STAGES.length}, minmax(140px, 1fr))` }}>
          <div className="erp-corner" />
          {STAGES.map((s, i) => <div key={s} className="erp-stage"><b>{i + 1}</b> {t(`ketoan:${s}`)}</div>)}
          {LANES.map((lane) => (
            <LaneRow key={lane.id} laneRef={(el) => { if (el) lanes.current.set(lane.id, el); else lanes.current.delete(lane.id); }} laneId={lane.id} label={lane.label} icon={lane.icon} color={lane.color}>
              {STAGES.map((_, si) => (
                <div key={si} className="erp-cell">
                  {STEPS.filter((s) => s.lane === lane.id && s.stage === si).map((s) => {
                    const reachable = s.path ? paths.has(pathOnly(s.path)) || s.path === '/' || s.path === '/bao-cao' : false;
                    const mine = Boolean(s.perm && can(s.perm));
                    const n = total(s.id);
                    return (
                      <button key={s.id} type="button" ref={(el) => { if (el) boxes.current.set(s.id, el); else boxes.current.delete(s.id); }}
                        className={`erp-step${mine ? ' mine' : ''}${reachable ? '' : ' off'}${hover && hover !== s.id && !FLOWS.some((f) => related(hover, f) && related(s.id, f)) ? ' dim' : ''}`}
                        style={{ ['--lane' as string]: lane.color }}
                        onMouseEnter={() => setHover(s.id)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(s.id)} onBlur={() => setHover(null)}
                        onClick={() => setOpen(s)}
                        title={!s.path ? t('ketoan:erp.upcoming') : !reachable ? t('ketoan:erp.no_access') : s.desc}>
                        <span className="erp-ico"><Icon name={s.icon} /></span>
                        <span className="erp-lbl">{s.label}</span>
                        {s.types?.length ? <span className="erp-n" title={t('ketoan:erp.docs_in_period')}>{num(n, 0)}</span> : null}
                        {mine ? <span className="erp-mine" title={t('ketoan:erp.mine_title')}>{t('ketoan:erp.mine')}</span> : null}
                      </button>
                    );
                  })}
                </div>
              ))}
            </LaneRow>
          ))}
        </div>
      </div>

      <section className="erp-people">
        <h3 title={t('ketoan:erp.people_title')}><Icons.Users size={16} /> {t('ketoan:erp.people')}</h3>
        <div className="erp-people-row">
          {PEOPLE.map((p) => (
            <Link key={p.path} to={p.path} className="erp-person" title={p.desc}>
              <Icon name={p.icon} size={16} /> <b>{p.label}</b><span className="muted">{p.desc}</span>
            </Link>
          ))}
        </div>
      </section>

      {open && <StepPanel step={open} counts={perStep.get(open.id) ?? {}} flow={q.data} perms={perms} mine={Boolean(open.perm && can(open.perm))}
        reachable={Boolean(open.path && (paths.has(pathOnly(open.path)) || open.path === '/' || open.path === '/bao-cao'))} onClose={() => setOpen(null)} />}
    </div>
  );
}

function LaneRow({ laneRef, laneId, label, icon, color, children }: { laneRef: (el: HTMLDivElement | null) => void; laneId: string; label: string; icon: string; color: string; children: React.ReactNode }) {
  return (
    <>
      <div ref={laneRef} className="erp-lane" data-lane={laneId} style={{ ['--lane' as string]: color }}><Icon name={icon} size={16} /> <b>{label}</b></div>
      {children}
    </>
  );
}

function StepPanel({ step, counts, flow, perms, mine, reachable, onClose }: {
  step: ErpStep; counts: Record<string, number>; flow: Flow | undefined; perms: Map<string, { key: string; label: string; roles?: string[] }>; mine: boolean; reachable: boolean; onClose: () => void;
}) {
  const { t } = useT();
  const p = step.perm ? perms.get(step.perm) : undefined;
  const types = step.types ?? [];
  const label = (id: string) => STEPS.find((s) => s.id === id)?.label ?? id;
  // Luồng thực tế vào / ra của bước (kể cả luồng chưa vẽ trên sơ đồ).
  const agg = (dir: 'in' | 'out') => {
    const m = new Map<string, number>();
    for (const e of flow?.edges ?? []) {
      const a = STEP_OF_TYPE.get(e.from); const b = STEP_OF_TYPE.get(e.to);
      if (!a || !b || a === b) continue;
      if (dir === 'in' && b === step.id) m.set(a, (m.get(a) ?? 0) + e.count);
      if (dir === 'out' && a === step.id) m.set(b, (m.get(b) ?? 0) + e.count);
    }
    return [...m].sort((x, y) => y[1] - x[1]);
  };
  const soCt = (st?: Status) => `/he-thong/so-chung-tu?loai=${encodeURIComponent(types.filter((x) => x !== 'ledger').join(','))}${st ? `&trang-thai=${st}&xem=danh-sach` : ''}`;
  const vin = agg('in'); const vout = agg('out');
  return (
    <Drawer title={<><Icon name={step.icon} size={16} /> {step.label}</>} onClose={onClose} narrow
      actions={reachable && step.path ? <Link className="btn btn-primary" to={step.path}>{t('ketoan:erp.open_screen')}</Link> : null}>
      <div className="erp-panel">
        <p>{step.desc}</p>
        <section>
          <h4>{t('ketoan:erp.who')}</h4>
          {p ? (
            <div>
              <div className="muted" title={p.key}>{p.label}</div>
              <div className="erp-chips">{(p.roles ?? []).map((r) => <span key={r} className="erp-chip">{t(`ketoan:erp.role.${r}`)}</span>)}</div>
              <div className={mine ? 'erp-yes' : 'muted'}>{mine ? t('ketoan:erp.you_can') : t('ketoan:erp.you_cannot')}</div>
            </div>
          ) : <div className="muted">{t('ketoan:erp.who_none')}</div>}
        </section>
        {types.length && !types.includes('ledger') ? (
          <section>
            <h4>{t('ketoan:erp.docs_in_period')}</h4>
            <div className="erp-chips">
              {STATUSES.filter((s) => counts[s]).map((s) => <Link key={s} className="erp-chip" to={soCt(s)}>{t(`ketoan:erp.st.${s}`)} <b>{num(counts[s]!, 0)}</b></Link>)}
              {!Object.keys(counts).length ? <span className="muted">{t('ketoan:erp.no_docs')}</span> : null}
            </div>
            <Link to={soCt()}>{t('ketoan:erp.open_journey')}</Link>
          </section>
        ) : null}
        {vin.length || vout.length ? (
          <section>
            <h4 title={t('ketoan:erp.flow_title')}>{t('ketoan:erp.flow')}</h4>
            {vin.map(([id, n]) => <div key={`i${id}`}>← {label(id)} <b>{num(n, 0)}</b></div>)}
            {vout.map(([id, n]) => <div key={`o${id}`}>→ {label(id)} <b>{num(n, 0)}</b></div>)}
          </section>
        ) : null}
        {step.reports?.length ? (
          <section>
            <h4>{t('ketoan:erp.reports')}</h4>
            {step.reports.map((r) => <div key={r.path}><Link to={r.path}>{r.label}</Link></div>)}
          </section>
        ) : null}
      </div>
    </Drawer>
  );
}
