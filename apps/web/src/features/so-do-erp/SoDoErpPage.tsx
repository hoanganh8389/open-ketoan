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
import { FLOW_INFO, LANE_OF, STEP_BY_ID, demTheoBuoc, duongDi, luongVaoRa, type Flow, type Line } from './ve-so-do';
import './so-do-erp.css';

// [2026-12-27 08:10 AM Nguyễn Văn Thủy] HT12-CHUAN — ai làm = vị trí nền đang giữ quyền (máy chủ trả viTri), thay vai trò mặc định đã bỏ (đóng góp)
interface Perm { key: string; label: string; viTri?: string[] }
interface PermFile { module: string; groups: { permissions: Perm[] }[] }
type Status = 'draft' | 'pending' | 'approved' | 'in_progress' | 'done' | 'cancelled';
const STATUSES: Status[] = ['draft', 'pending', 'approved', 'in_progress', 'done', 'cancelled'];

function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const C = (Icons as unknown as Record<string, Icons.LucideIcon>)[name] ?? Icons.FileText;
  return <C size={size} />;
}
const pathOnly = (p: string) => p.split('?')[0]!;
const year = new Date().getFullYear();
const related = (id: string, k: { from: string; to: string }) => k.from === id || k.to === id;
/** Ô có liên quan đến ô đang rê chuột (chính nó hoặc nối bằng một luồng). */
const lienQuan = (hover: string | null, id: string) => !hover || hover === id || FLOWS.some((f) => related(hover, f) && related(id, f));
/** Gắn / gỡ phần tử vào sổ vị trí theo mã. */
const ghiRef = (m: Map<string, HTMLElement>, id: string) => (el: HTMLElement | null) => { if (el) m.set(id, el); else m.delete(id); };

/** Vị trí thật của ô và làn → đường mũi tên; vẽ lại khi khung đổi cỡ. */
function useDuongVe(deps: unknown[]) {
  const wrap = useRef<HTMLDivElement>(null);
  const boxes = useRef(new Map<string, HTMLElement>());
  const lanes = useRef(new Map<string, HTMLElement>());
  const [lines, setLines] = useState<Line[]>([]);
  const layout = useCallback(() => {
    const o = wrap.current?.getBoundingClientRect();
    if (!o) return;
    setLines(FLOWS.flatMap((f, i) => {
      const a = boxes.current.get(f.from)?.getBoundingClientRect(); const b = boxes.current.get(f.to)?.getBoundingClientRect();
      const laneA = lanes.current.get(LANE_OF.get(f.from) ?? '')?.getBoundingClientRect();
      if (!a || !b || !laneA) return [];
      return [{ key: `${f.from}>${f.to}`, from: f.from, to: f.to, ...duongDi({ o, a, b, laneA, sameLane: LANE_OF.get(f.from) === LANE_OF.get(f.to), i }) }];
    }));
  }, []);
  useLayoutEffect(() => {
    layout();
    const ro = new ResizeObserver(layout);
    if (wrap.current) ro.observe(wrap.current);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, ...deps]);
  return { wrap, boxes, lanes, lines };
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
  const ve = useDuongVe([q.data, menu.length]);
  const reachable = (s: ErpStep) => Boolean(s.path && (paths.has(pathOnly(s.path)) || s.path === '/' || s.path === '/bao-cao'));
  const mine = (s: ErpStep) => Boolean(s.perm && can(s.perm));

  return (
    <div className="erp-map">
      {/* Một hàng: bộ lọc + chú giải bên trái, nút của màn bên phải — không để hàng tiêu đề trống. */}
      <div className="erp-top">
        <div className="erp-filter">
          <DateRange from={from} to={to} onChange={(a, b) => { setFrom(a); setTo(b); }} />
          <BranchSelect value={branch} onChange={setBranch} multiple={false} />
          <ChuGiai />
        </div>
        <PageHeader title={t('ketoan:erp.title')} code="HT00" subtitle={t('ketoan:erp.subtitle')} />
      </div>
      <ErrorBox error={q.error ? String(q.error) : null} />
      <BangSoDo ve={ve} hover={hover} setHover={setHover} stepEdges={stepEdges} perStep={perStep} mine={mine} reachable={reachable} onOpen={setOpen} />
      <NguoiPhoiHop />
      {open && <StepPanel step={open} counts={perStep.get(open.id) ?? {}} flow={q.data} perm={open.perm ? perms.get(open.perm) : undefined}
        mine={mine(open)} reachable={reachable(open)} onClose={() => setOpen(null)} />}
    </div>
  );
}

function BangSoDo({ ve, hover, setHover, stepEdges, perStep, mine, reachable, onOpen }: {
  ve: ReturnType<typeof useDuongVe>; hover: string | null; setHover: (id: string | null) => void; stepEdges: Map<string, number>;
  perStep: Map<string, Record<string, number>>; mine: (s: ErpStep) => boolean; reachable: (s: ErpStep) => boolean; onOpen: (s: ErpStep) => void;
}) {
  const { t } = useT();
  return (
    <div className="erp-grid-wrap" ref={ve.wrap}>
      <DuongLuong lines={ve.lines} stepEdges={stepEdges} hover={hover} />
      <div className="erp-grid" style={{ gridTemplateColumns: `150px repeat(${STAGES.length}, minmax(140px, 1fr))` }}>
        <div className="erp-corner" />
        {STAGES.map((s, i) => <div key={s} className="erp-stage"><b>{i + 1}</b> {t(`ketoan:${s}`)}</div>)}
        {LANES.map((lane) => (
          <LaneRow key={lane.id} laneRef={ghiRef(ve.lanes.current, lane.id)} laneId={lane.id} label={lane.label} icon={lane.icon} color={lane.color}>
            {STAGES.map((_, si) => (
              <div key={si} className="erp-cell">
                {STEPS.filter((s) => s.lane === lane.id && s.stage === si).map((s) => (
                  <OBuoc key={s.id} step={s} color={lane.color} boxRef={ghiRef(ve.boxes.current, s.id)} mine={mine(s)} reachable={reachable(s)}
                    total={Object.values(perStep.get(s.id) ?? {}).reduce((x, n) => x + n, 0)} dim={!lienQuan(hover, s.id)}
                    onHover={setHover} onOpen={() => onOpen(s)} />
                ))}
              </div>
            ))}
          </LaneRow>
        ))}
      </div>
    </div>
  );
}

function DuongLuong({ lines, stepEdges, hover }: { lines: Line[]; stepEdges: Map<string, number>; hover: string | null }) {
  return (
    <svg className="erp-lines" aria-hidden>
      <defs><marker id="erp-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" /></marker></defs>
      {lines.map((l) => <DuongMot key={l.key} line={l} n={stepEdges.get(l.key) ?? 0} dim={hover !== null && !related(hover, l)} />)}
    </svg>
  );
}

function DuongMot({ line: l, n, dim }: { line: Line; n: number; dim: boolean }) {
  const info = FLOW_INFO.get(l.key);
  const measured = Boolean(info?.measured);
  const cls = ['erp-line', dim && 'dim', measured && !n && 'none'].filter(Boolean).join(' ');
  return (
    <g className={cls}>
      <title>{measured ? `${info?.title} — ${n}` : info?.title}</title>
      <path d={l.d} markerEnd="url(#erp-arrow)" style={{ strokeWidth: 1.4 + Math.min(3, Math.log10(n + 1)) }} />
      {measured && n > 0 ? <text x={l.mx} y={l.my - 4} textAnchor="middle">{num(n, 0)}</text> : null}
    </g>
  );
}

/** Chữ gợi ý khi rê chuột lên ô. */
function goiYO(s: ErpStep, reachable: boolean, t: (k: string) => string): string {
  if (!s.path) return t('ketoan:erp.upcoming');
  return reachable ? s.desc : t('ketoan:erp.no_access');
}

function OBuoc({ step: s, color, boxRef, mine, reachable, total, dim, onHover, onOpen }: {
  step: ErpStep; color: string; boxRef: (el: HTMLElement | null) => void; mine: boolean; reachable: boolean; total: number; dim: boolean;
  onHover: (id: string | null) => void; onOpen: () => void;
}) {
  const { t } = useT();
  const cls = ['erp-step', mine && 'mine', !reachable && 'off', dim && 'dim'].filter(Boolean).join(' ');
  const tip = goiYO(s, reachable, t);
  return (
    <button type="button" ref={boxRef} className={cls} style={{ ['--lane' as string]: color }} title={tip} onClick={onOpen}
      onMouseEnter={() => onHover(s.id)} onMouseLeave={() => onHover(null)} onFocus={() => onHover(s.id)} onBlur={() => onHover(null)}>
      <span className="erp-ico"><Icon name={s.icon} /></span>
      <span className="erp-lbl">{s.label}</span>
      {s.types?.length ? <span className="erp-n" title={t('ketoan:erp.docs_in_period')}>{num(total, 0)}</span> : null}
      {mine ? <span className="erp-mine" title={t('ketoan:erp.mine_title')}>{t('ketoan:erp.mine')}</span> : null}
    </button>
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

function NguoiPhoiHop() {
  const { t } = useT();
  return (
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
  );
}

function StepPanel({ step, counts, flow, perm, mine, reachable, onClose }: {
  step: ErpStep; counts: Record<string, number>; flow: Flow | undefined; perm: Perm | undefined; mine: boolean; reachable: boolean; onClose: () => void;
}) {
  const { t } = useT();
  const types = step.types ?? [];
  return (
    <Drawer title={<><Icon name={step.icon} size={16} /> {step.label}</>} onClose={onClose} narrow
      actions={reachable && step.path ? <Link className="btn btn-primary" to={step.path}>{t('ketoan:erp.open_screen')}</Link> : null}>
      <div className="erp-panel">
        <p>{step.desc}</p>
        <AiLam perm={perm} mine={mine} />
        {types.length && !types.includes('ledger') ? <ChungTuKy types={types} counts={counts} /> : null}
        <LuongThucTe flow={flow} id={step.id} />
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

function AiLam({ perm: p, mine }: { perm: Perm | undefined; mine: boolean }) {
  const { t } = useT();
  return (
    <section>
      <h4>{t('ketoan:erp.who')}</h4>
      {p ? (
        <div>
          <div className="muted" title={p.key}>{p.label}</div>
          <div className="erp-chips">{(p.viTri ?? []).map((v) => <span key={v} className="erp-chip">{v}</span>)}</div>
          <div className={mine ? 'erp-yes' : 'muted'}>{mine ? t('ketoan:erp.you_can') : t('ketoan:erp.you_cannot')}</div>
        </div>
      ) : <div className="muted">{t('ketoan:erp.who_none')}</div>}
    </section>
  );
}

function ChungTuKy({ types, counts }: { types: string[]; counts: Record<string, number> }) {
  const { t } = useT();
  const soCt = (st?: Status) => `/he-thong/so-chung-tu?loai=${encodeURIComponent(types.join(','))}${st ? `&trang-thai=${st}&xem=danh-sach` : ''}`;
  return (
    <section>
      <h4>{t('ketoan:erp.docs_in_period')}</h4>
      <div className="erp-chips">
        {STATUSES.filter((s) => counts[s]).map((s) => <Link key={s} className="erp-chip" to={soCt(s)}>{t(`ketoan:erp.st.${s}`)} <b>{num(counts[s]!, 0)}</b></Link>)}
        {!Object.keys(counts).length ? <span className="muted">{t('ketoan:erp.no_docs')}</span> : null}
      </div>
      <Link to={soCt()}>{t('ketoan:erp.open_journey')}</Link>
    </section>
  );
}

/** Luồng thực tế vào / ra của bước trong kỳ (kể cả luồng chưa vẽ trên sơ đồ). */
function LuongThucTe({ flow, id }: { flow: Flow | undefined; id: string }) {
  const { t } = useT();
  const vin = luongVaoRa(flow, id, 'in'); const vout = luongVaoRa(flow, id, 'out');
  if (!vin.length && !vout.length) return null;
  const ten = (x: string) => STEP_BY_ID.get(x)?.label ?? x;
  return (
    <section>
      <h4 title={t('ketoan:erp.flow_title')}>{t('ketoan:erp.flow')}</h4>
      {vin.map(([x, n]) => <div key={`i${x}`}>← {ten(x)} <b>{num(n, 0)}</b></div>)}
      {vout.map(([x, n]) => <div key={`o${x}`}>→ {ten(x)} <b>{num(n, 0)}</b></div>)}
    </section>
  );
}

/** Chú giải bằng hình: mỗi ký hiệu một cụm chữ ngắn. */
function ChuGiai() {
  const { t } = useT();
  return (
    <div className="erp-legend">
      <span><svg width="34" height="10" aria-hidden><path d="M1,5 H26" stroke="#94a3b8" strokeWidth="1.6" /><path d="M26,1 L33,5 L26,9 Z" fill="#94a3b8" /></svg> <b>12</b> {t('ketoan:erp.lg_flow')}</span>
      <span><svg width="34" height="10" aria-hidden><path d="M1,5 H33" stroke="#cbd5e1" strokeWidth="1.4" strokeDasharray="4 3" /></svg> {t('ketoan:erp.lg_none')}</span>
      <span><span className="erp-lg-mine">{t('ketoan:erp.mine')}</span> {t('ketoan:erp.lg_mine')}</span>
      <span className="muted">{t('ketoan:erp.lg_click')}</span>
    </div>
  );
}
