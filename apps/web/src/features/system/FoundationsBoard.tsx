// [2026-11-05 11:20 PM Johnny Chu - Chu Hoàng Anh] PHASE-029 — E1 (S029-30): thẻ Nền móng ở HT10 — sáu năng lực lõi, ma trận 17 trụ cột, ECP × trụ cột, tín hiệu kiểm (bản mẫu mockups/ma-tran-nen-mong.html, ADR-0028)
/**
 * NỀN MÓNG (thẻ trong HT10). Nguồn: docs/standard/nen-mong.json (bizcity_foundations@1) qua GET /api/v1/system/foundations.
 * Chỉ đọc: mức đạt đi theo tín hiệu chạy được (check / chẩn đoán / test) — SC-CORE-1 chặn ghi "đạt" khi còn tín hiệu "chưa có".
 */
import { useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loading } from '@/components/ui';
import { api } from '@/lib/api';
import { STATUS_UI, type PillarStatus } from './PillarsPage';
// [2026-11-10 10:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-034 — B2 (S034-4): bản cài thiếu nen-mong.json thì nói cách sửa (R-REL-11), không đổ câu NOT_FOUND
import { SourceError } from './readiness';
import { BangNho } from '@/components/khung';

type SignalState = 'co' | 'nhanh' | 'chua';
interface Signal { kind: 'check' | 'diag' | 'test'; ref: string; state: SignalState }
interface Core { id: string; key: string; title: string; duty: string; layer: string; code: string[]; contracts: string[]; capabilities: string[]; devGets: string; sdk: string; status: PillarStatus; gap: string }
interface FPillar { id: string; group: string; core: string; title: string; status: PillarStatus; ecp: string[]; next: string; signals: Signal[] }
interface Lean { id: string; title: string; rule: string; enforcedBy: string }
interface Board { contract: string; version: string; updated: string; lean: Lean[]; cores: Core[]; groups: { id: string; title: string }[]; pillars: FPillar[]; ecp: { id: string; text: string }[] }

const SIGNAL_UI: Record<SignalState, { text: string; cls: string; color: string }> = {
  co: { text: 'chạy được', cls: 'badge-ok', color: 'var(--ok, #1a7f4b)' },
  nhanh: { text: 'ở nhánh', cls: 'badge-info', color: 'var(--brand-600, #6a3fb5)' },
  chua: { text: 'chưa có', cls: 'badge-bad', color: 'var(--bad, #c62828)' },
};
const VIEWS = [['cores', 'Sáu năng lực lõi'], ['matrix', 'Ma trận 17 trụ cột'], ['ecp', 'ECP × trụ cột'], ['signals', 'Tín hiệu kiểm'], ['lean', 'Tinh gọn & SDK']] as const;
type View = (typeof VIEWS)[number][0];

const count = (sigs: Signal[]) => ({ co: sigs.filter((s) => s.state === 'co').length, nhanh: sigs.filter((s) => s.state === 'nhanh').length, chua: sigs.filter((s) => s.state === 'chua').length, n: sigs.length });

function SignalBar({ sigs }: { sigs: Signal[] }) {
  const c = count(sigs);
  return (
    <div title={`${c.co} chạy được · ${c.nhanh} ở nhánh · ${c.chua} chưa có`} style={{ display: 'flex', height: 8, borderRadius: 4, overflow: 'hidden', background: 'var(--line, #e6ebf2)', minWidth: 90 }}>
      {(['co', 'nhanh', 'chua'] as const).map((k) => <div key={k} style={{ width: `${c.n ? (c[k] / c.n) * 100 : 0}%`, background: SIGNAL_UI[k].color }} />)}
    </div>
  );
}
const giua = (v: ReactNode) => <div style={{ textAlign: 'center' }}>{v}</div>;
type MatrixRow = { kind: 'g'; g: { id: string; title: string } } | { kind: 'p'; p: FPillar };
const Status = ({ s }: { s: PillarStatus }) => <span className={`badge ${STATUS_UI[s].cls}`}>{STATUS_UI[s].text}</span>;

export function FoundationsBoard() {
  const q = useQuery({ queryKey: ['system', 'foundations'], queryFn: () => api.get<Board>('/api/v1/system/foundations'), staleTime: 5 * 60_000 });
  const [view, setView] = useState<View>('cores');
  const [group, setGroup] = useState('');
  const [sel, setSel] = useState('');
  const [sigFilter, setSigFilter] = useState<SignalState | ''>('');
  const b = q.data;
  const allSig = useMemo(() => (b ? b.pillars.flatMap((p) => p.signals.map((s) => ({ ...s, pillar: p }))) : []), [b]);
  if (q.isLoading) return <Loading />;
  if (q.error) return <SourceError error={q.error} file="docs/standard/nen-mong.json" />;
  if (!b) return null;
  const coreName = (id: string) => (id === 'SDK' ? 'Bề mặt SDK' : b.cores.find((c) => c.id === id)?.title ?? id);
  const cols = [...b.cores.map((c) => c.id), 'SDK'];
  const tot = count(allSig);
  const picked = b.pillars.find((p) => p.id === sel);

  return (
    <div className="foundations">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 8, marginBottom: 10 }}>
        {[['Trụ cột đạt', `${b.pillars.filter((p) => p.status === 'dat').length} / ${b.pillars.length}`], ['Năng lực lõi đạt', `${b.cores.filter((c) => c.status === 'dat').length} / ${b.cores.length}`], ['Tín hiệu chạy được', `${tot.co} / ${tot.n}`], ['Tín hiệu chưa có', String(tot.chua)]].map(([k, v]) => (
          <div key={k} className="card" style={{ padding: '8px 10px' }}><div className="muted" style={{ fontSize: 12 }}>{k}</div><div style={{ fontSize: 20, fontWeight: 700 }}>{v}</div></div>
        ))}
      </div>
      <div className="tabs" role="tablist" style={{ marginBottom: 10 }}>
        {VIEWS.map(([k, t]) => <button key={k} type="button" role="tab" className={`tab ${view === k ? 'active' : ''}`} onClick={() => setView(k)}>{t}</button>)}
        <span className="spacer" />
        <span className="muted" style={{ fontSize: 12, alignSelf: 'center' }}>{b.contract} · {b.version} · cập nhật {b.updated} · SC-CORE-1 giữ khớp repo</span>
      </div>

      {view === 'cores' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 10 }}>
          {b.cores.map((c) => {
            const ps = b.pillars.filter((p) => p.core === c.id);
            const sigs = ps.flatMap((p) => p.signals);
            const n = count(sigs);
            return (
              <div key={c.id} className="card" style={{ padding: '10px 12px' }}>
                <div className="row" style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap' }}><span className="badge">{c.id}</span><b>{c.title}</b><Status s={c.status} /></div>
                <div style={{ margin: '6px 0' }}>{c.duty}</div>
                <SignalBar sigs={sigs} />
                <div className="muted" style={{ fontSize: 12, margin: '4px 0 8px' }}>{n.co}/{n.n} tín hiệu chạy được · trụ cột {ps.map((p) => p.id).join(', ') || '—'}</div>
                <dl style={{ display: 'grid', gridTemplateColumns: '110px 1fr', gap: '2px 8px', fontSize: 12.5, margin: 0 }}>
                  <dt className="muted">Lớp</dt><dd style={{ margin: 0 }}>{c.layer}</dd>
                  <dt className="muted">Dev nhận sẵn</dt><dd style={{ margin: 0 }}>{c.devGets}</dd>
                  <dt className="muted">Gọi bằng</dt><dd className="mono" style={{ margin: 0, overflowWrap: 'anywhere' }}>{c.sdk}</dd>
                  <dt className="muted">Hợp đồng</dt><dd style={{ margin: 0 }}>{c.contracts.join(' · ')}</dd>
                  <dt className="muted">Mã</dt><dd className="mono" style={{ margin: 0, overflowWrap: 'anywhere' }}>{c.code.join(' · ')}</dd>
                  <dt className="muted">Khoảng cách</dt><dd style={{ margin: 0 }}>{c.gap}</dd>
                </dl>
              </div>
            );
          })}
        </div>
      )}

      {view === 'matrix' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(260px, 340px)', gap: 10, alignItems: 'start' }}>
          <div>
            <div className="row" style={{ gap: 6, marginBottom: 6, flexWrap: 'wrap' }}>
              <button type="button" className={`btn btn-sm ${!group ? 'btn-primary' : ''}`} onClick={() => setGroup('')}>Mọi nhóm</button>
              {b.groups.map((g) => <button key={g.id} type="button" className={`btn btn-sm ${group === g.id ? 'btn-primary' : ''}`} onClick={() => setGroup(g.id)} title={g.title}>{g.id}</button>)}
            </div>
            <div className="table-wrap">
              {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
              <BangNho<MatrixRow>
                rows={b.groups.filter((g) => !group || g.id === group).flatMap((g): MatrixRow[] => [{ kind: 'g', g }, ...b.pillars.filter((p) => p.group === g.id).map((p): MatrixRow => ({ kind: 'p', p }))])}
                rowKey={(r) => (r.kind === 'g' ? `g-${r.g.id}` : r.p.id)}
                rowKind={(r) => (r.kind === 'g' ? 'group' : 'data')}
                groupLabel={(r) => (r.kind === 'g' ? <b>{r.g.id} · {r.g.title}</b> : null)}
                rowClassName={(r) => (r.kind === 'p' && sel === r.p.id ? 'selected' : '')}
                onRowClick={(r) => { if (r.kind === 'p') setSel(r.p.id); }}
                columns={[
                  { key: 'id', header: '#', value: (r) => (r.kind === 'p' ? r.p.id : '') },
                  { key: 'title', header: 'Trụ cột', value: (r) => (r.kind === 'p' ? r.p.title : '') },
                  ...cols.map((c) => ({ key: `core-${c}`, header: <span title={coreName(c)}>{c}</span>, title: c, noSort: true, noFilter: true, render: (r: MatrixRow) => giua(r.kind === 'p' && r.p.core === c ? '●' : '') })),
                  { key: 'status', header: 'Mức', render: (r) => (r.kind === 'p' ? <Status s={r.p.status} /> : null) },
                  { key: 'signals', header: 'Tín hiệu', noSort: true, noFilter: true, render: (r) => (r.kind === 'p' ? <SignalBar sigs={r.p.signals} /> : null) },
                  { key: 'ecp', header: 'ECP', className: 'mono', render: (r) => (r.kind === 'p' ? <span style={{ fontSize: 11 }}>{r.p.ecp.map((e) => e.slice(4)).join(' ')}</span> : null) },
                ]}
              />
            </div>
          </div>
          <div className="card" style={{ padding: '10px 12px' }}>
            {!picked ? <div className="muted">Bấm một trụ cột để xem tín hiệu kiểm, nguyên tắc, việc kế tiếp.</div> : (
              <>
                <div className="row" style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap' }}><b>{picked.id} · {picked.title}</b><Status s={picked.status} /></div>
                <div className="muted" style={{ fontSize: 12, margin: '4px 0' }}>Năng lực lõi: {coreName(picked.core)} · việc kế tiếp <span className="mono">{picked.next}</span></div>
                {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
                <div style={{ fontSize: 12 }}>
                  <BangNho rows={picked.signals} rowKey={(s) => s.kind + s.ref} columns={[
                    { key: 'state', header: 'Trạng thái', render: (s) => <span className={`badge ${SIGNAL_UI[s.state].cls}`}>{SIGNAL_UI[s.state].text}</span> },
                    { key: 'kind', header: 'Loại', className: 'muted' },
                    { key: 'ref', header: 'Tham chiếu', className: 'mono', render: (s) => <span style={{ overflowWrap: 'anywhere' }}>{s.ref}</span> },
                  ]} />
                </div>
                <div style={{ marginTop: 6, fontSize: 12.5 }}>{picked.ecp.map((e) => <div key={e}><b>{e}</b> {b.ecp.find((x) => x.id === e)?.text}</div>)}</div>
                <div className="muted" style={{ fontSize: 11.5, marginTop: 6 }}>Mức chỉ lên "đạt" khi không còn tín hiệu "chưa có" (R-ECP-SCORE, SC-CORE-1).</div>
              </>
            )}
          </div>
        </div>
      )}

      {view === 'ecp' && (
        <div className="table-wrap">
          {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
          <BangNho rows={b.ecp} rowKey={(e) => e.id} columns={[
            { key: 'id', header: 'ECP', render: (e) => <b>{e.id}</b> },
            { key: 'text', header: 'Nguyên tắc' },
            ...b.pillars.map((p) => ({ key: `p-${p.id}`, header: <span title={p.title}>{p.id}</span>, title: p.id, noSort: true, noFilter: true, render: (e: { id: string; text: string }) => giua(p.ecp.includes(e.id) ? '●' : '') })),
          ]} />
        </div>
      )}

      {view === 'signals' && (
        <>
          <div className="row" style={{ gap: 6, marginBottom: 6, flexWrap: 'wrap' }}>
            {([['', 'Tất cả'], ['co', 'Chạy được'], ['nhanh', 'Ở nhánh'], ['chua', 'Chưa có']] as const).map(([k, t]) => <button key={t} type="button" className={`btn btn-sm ${sigFilter === k ? 'btn-primary' : ''}`} onClick={() => setSigFilter(k)}>{t}</button>)}
          </div>
          <div className="table-wrap">
            <>
            {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
            <BangNho rows={allSig.filter((s) => !sigFilter || s.state === sigFilter)} rowKey={(s) => String(s.pillar.id + s.kind + s.ref)} columns={[
              { key: 'state', header: 'Trạng thái', render: (s) => <><span className={`badge ${SIGNAL_UI[s.state].cls}`}>{SIGNAL_UI[s.state].text}</span></> },
              { key: 'kind', header: 'Loại' },
              { key: 'ref', header: 'Tín hiệu', className: 'mono', render: (s) => <span style={{ overflowWrap: 'anywhere' }}>{s.ref}</span> },
              { key: 'pillar', header: 'Trụ cột', render: (s) => <>{s.pillar.id} · {s.pillar.title}</> },
              { key: 'pillar2', header: 'Năng lực lõi', render: (s) => coreName(s.pillar.core) },
            ]} />
            </>
          </div>
        </>
      )}

      {view === 'lean' && (
        <>
          <div className="table-wrap" style={{ marginBottom: 10 }}>
            <>
            {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
            <BangNho rows={b.lean} rowKey={(l) => String(l.id)} columns={[
              { key: 'id', header: 'Mã', render: (l) => <><b>{l.id}</b></> },
              { key: 'title', header: 'Small Core, Strong Contracts' },
              { key: 'rule', header: 'Nghĩa' },
              { key: 'enforcedBy', header: 'Thi hành bằng', className: 'muted', render: (l) => <span style={{ fontSize: 12 }}>{l.enforcedBy}</span> },
            ]} />
            </>
          </div>
          <div className="table-wrap">
            <>
            {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
            <BangNho rows={b.cores} rowKey={(c) => String(c.id)} columns={[
              { key: 'id', header: 'Năng lực lõi', render: (c) => <><b>{c.id}</b> {c.title}</> },
              { key: 'devGets', header: 'Dev nhận sẵn, không tự xây lại' },
              { key: 'sdk', header: 'Gọi bằng', className: 'mono', render: (c) => <span style={{ fontSize: 12, overflowWrap: 'anywhere' }}>{c.sdk}</span> },
              { key: 'status', header: 'Mức', render: (c) => <><Status s={c.status} /></> },
            ]} />
            </>
          </div>
          <p className="muted" style={{ fontSize: 12.5 }}>Continuity không phải một engine lưu trùng dữ liệu: là quy tắc và kiểm chứng chạy trên bảng sẵn có, chỉ lưu kết quả kiểm. Sáu năng lực lõi là thư viện, hợp đồng, capability trong Platform / Kernel — không phải sáu dịch vụ.</p>
        </>
      )}
    </div>
  );
}
