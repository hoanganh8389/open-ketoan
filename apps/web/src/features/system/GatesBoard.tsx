// [2026-11-11 04:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-034 — S034-11 (D034-13): cột Lượt gần nhất cho bộ kiểm CI — kết quả lane selfcheck chạy lúc dựng ảnh
// [2026-11-11 02:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-034 — B3b (S034-6): cột Test và Trụ cột, mức từ API (bốn ý; CI / trigger: trụ cột + có kiểm), cổng Trigger và CI có sổ
// [2026-11-10 11:05 PM Johnny Chu - Chu Hoàng Anh] PHASE-034 — B3a (S034-5): thẻ Cổng & bộ kiểm ở HT10 — mã kiểm theo cổng, mỗi mã có cách sửa / phương án chưa, kết quả lượt chẩn đoán gần nhất
/**
 * CỔNG & BỘ KIỂM (thẻ trong HT10). Nguồn: GET /api/v1/system/gates (bizcity_gates@1) — mã lấy từ sổ đăng ký trong mã, không gõ tay (D034-3).
 * Mức của một mã (`score`, tính ở API): mã cổng / chẩn đoán đủ bốn ý — Cách sửa · phương án có cấu trúc (R-FIX-1) · test · trụ cột (¼ mỗi ý);
 * CI / trigger: trụ cột ½ + có kiểm ½ (ca tự kiểm / LEDGER_TRIGGERS). Trụ cột theo họ mã ở docs/standard/cong-kiem.json (D034-11).
 * Chỉ đọc (R-CONT-7). Mã chẩn đoán mở được ở Nhà phát triển → Toàn vẹn (DEV07).
 */
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Loading } from '@/components/ui';
import { api } from '@/lib/api';
import { ScoreBar, SourceError } from './readiness';
import { BangNho } from '@/components/khung';

interface GateCode {
  code: string; step: string; level: string; title: string; hasFix: boolean; hasRemedy: boolean; hasTest: boolean; tests: string[]; pillars: string[]; score: number; closeRef?: string;
  last?: { level: string; count: number; examined: number } | null;
}
interface GateGroup { key: string; title: string; runsAt: string; source: string; live: boolean; next?: string; scoring: 'code' | 'meta'; codes: GateCode[] }
interface GatesBoardData {
  contract: string; lastRun: { id: string; layer: string; trigger: string; at: string } | null;
  ciRun: { runId: string | null; at: string | null; verdict: string | null; counts: Record<string, number> } | null;
  groups: GateGroup[];
}

const LEVEL_UI: Record<string, { text: string; cls: string }> = {
  block: { text: 'chặn', cls: 'badge-bad' }, error: { text: 'lỗi', cls: 'badge-bad' },
  warn: { text: 'cảnh báo', cls: 'badge-warn' }, info: { text: 'nhắc', cls: 'badge-info' },
};
const LAST_UI: Record<string, { text: string; cls: string }> = {
  pass: { text: 'đạt', cls: 'badge-ok' }, guard: { text: 'trigger', cls: '' },
  fail: { text: 'không đạt', cls: 'badge-bad' }, debt: { text: 'nợ cũ', cls: 'badge-warn' }, planned: { text: 'chưa có năng lực', cls: 'badge-info' }, skip: { text: 'bỏ qua', cls: '' }, empty: { text: 'không có dữ liệu', cls: '' },
  error: { text: 'sai', cls: 'badge-bad' }, warn: { text: 'cảnh báo', cls: 'badge-warn' }, info: { text: 'nhắc', cls: 'badge-info' },
};

const gateScore = (cs: GateCode[]) => (cs.length ? cs.reduce((s, c) => s + c.score, 0) / cs.length : 0);
const Yes = ({ on }: { on: boolean }) => (on ? <span style={{ color: 'var(--ok, #1a7f4b)' }}>✓</span> : <span className="muted">—</span>);

export function GatesBoard() {
  const q = useQuery({ queryKey: ['system', 'gates'], queryFn: () => api.get<GatesBoardData>('/api/v1/system/gates'), staleTime: 60_000 });
  const [pick, setPick] = useState('');
  const [onlyGap, setOnlyGap] = useState(false);
  const [text, setText] = useState('');
  const b = q.data;
  const totals = useMemo(() => {
    const all = b?.groups.flatMap((g) => g.codes) ?? [];
    return { n: all.length, test: all.filter((c) => c.hasTest).length, pillar: all.filter((c) => c.pillars.length).length, live: b?.groups.filter((g) => g.live).length ?? 0, groups: b?.groups.length ?? 0 };
  }, [b]);
  if (q.isLoading) return <Loading />;
  if (q.error) return <SourceError error={q.error} file="GET /api/v1/system/gates" />;
  if (!b) return null;
  const needle = text.trim().toLowerCase();
  const shown = b.groups.filter((g) => !pick || g.key === pick);

  return (
    <div className="gates">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 8, marginBottom: 10 }}>
        {[['Cổng có sổ chạy được', `${totals.live} / ${totals.groups}`], ['Mã kiểm', String(totals.n)], ['Có test / được kiểm', `${totals.test} / ${totals.n}`], ['Gắn trụ cột', `${totals.pillar} / ${totals.n}`]].map(([k, v]) => (
          <div key={k} className="card" style={{ padding: '8px 10px' }}><div className="muted" style={{ fontSize: 12 }}>{k}</div><div style={{ fontSize: 20, fontWeight: 700 }}>{v}</div></div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 8, marginBottom: 10 }}>
        {b.groups.map((g) => {
          const on = pick === g.key;
          const pct = gateScore(g.codes);
          return (
            <button key={g.key} type="button" className="card" onClick={() => setPick(on ? '' : g.key)} title={`${g.runsAt} · ${g.source}`}
              style={{ textAlign: 'left', padding: '8px 10px', cursor: 'pointer', outline: on ? '2px solid var(--brand-600, #1e5bb8)' : undefined, opacity: g.live ? 1 : 0.75 }}>
              <div style={{ fontWeight: 600, fontSize: 13, minHeight: 34 }}>{g.title}</div>
              {g.live ? (
                <>
                  <div style={{ marginTop: 4 }}><ScoreBar pct={pct} title={`${g.title}: ${Math.round(pct)}%`} /></div>
                  <div className="muted" style={{ fontSize: 11 }}>{g.codes.length} mã · {g.codes.filter((c) => c.hasTest).length} có {g.scoring === 'meta' ? 'kiểm' : 'test'}{g.scoring === 'code' ? ` · ${g.codes.filter((c) => c.hasRemedy).length} có phương án` : ''}</div>
                </>
              ) : (
                <div className="muted" style={{ fontSize: 11, marginTop: 4 }}><span className="badge badge-info">chưa có sổ</span> {g.next}</div>
              )}
            </button>
          );
        })}
      </div>

      <div className="row" style={{ gap: 10, alignItems: 'center', marginBottom: 6, flexWrap: 'wrap' }}>
        <input className="input" style={{ maxWidth: 220 }} placeholder="Tìm mã / tiêu đề" value={text} onChange={(e) => setText(e.target.value)} />
        <label className="muted"><input type="checkbox" checked={onlyGap} onChange={(e) => setOnlyGap(e.target.checked)} /> chỉ mã chưa đủ mức</label>
        {pick && <button type="button" className="btn btn-sm" onClick={() => setPick('')}>Xem mọi cổng</button>}
        <span className="spacer" />
        <span className="muted" style={{ fontSize: 12 }}>
          {b.contract} · lượt chẩn đoán gần nhất: {b.lastRun ? `${b.lastRun.layer} · ${b.lastRun.trigger} · ${new Date(b.lastRun.at).toLocaleString('vi-VN')}` : 'chưa có'}
          {' '}· bộ kiểm của bản dựng: {b.ciRun ? `${b.ciRun.counts.pass ?? 0} đạt · ${b.ciRun.counts.fail ?? 0} không đạt · ${b.ciRun.counts.debt ?? 0} nợ cũ${b.ciRun.at ? ` · ${new Date(b.ciRun.at).toLocaleString('vi-VN')}` : ''}` : 'bản dựng này chưa có kết quả (chạy từ mã nguồn)'}
        </span>
      </div>

      <div className="table-wrap">
        {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
        <BangNho
          rows={shown.flatMap((g) => {
            const rows = g.codes.filter((c) => (!onlyGap || c.score < 100) && (!needle || c.code.toLowerCase().includes(needle) || c.title.toLowerCase().includes(needle)));
            if (g.live && !rows.length) return [];
            return [{ g, kind: 'h' as const }, ...(g.live ? rows.map((c) => ({ g, c, kind: 'd' as const })) : [{ g, kind: 'next' as const }])];
          })}
          rowKey={(x) => (x.kind === 'd' ? `${x.g.key}-${x.c.code}` : `${x.g.key}-${x.kind}`)}
          rowKind={(x) => (x.kind === 'd' ? 'data' : 'group')}
          groupLabel={(x) => (x.kind === 'h'
            ? <span style={{ fontWeight: 700 }}>{x.g.title} <span className="muted" style={{ fontWeight: 400 }}>— {x.g.runsAt} · <span className="mono" style={{ fontSize: 11 }}>{x.g.source}</span></span></span>
            : <span className="muted"><span className="badge badge-info">chưa có sổ</span> {x.g.next}</span>)}
          columns={[
            { key: 'code', header: 'Mã', width: 150, className: 'mono', value: (x) => (x.kind === 'd' ? x.c.code : ''), render: (x) => { if (x.kind !== 'd') return null; const { g, c } = x; return <span style={{ fontSize: 12 }}>{g.key === 'diag' ? <Link to="/dev/toan-ven" title="Mở ở Nhà phát triển → Toàn vẹn (DEV07)">{c.code}</Link> : c.code}</span>; } },
            { key: 'step', header: 'Bậc', width: 70, className: 'mono', value: (x) => (x.kind === 'd' ? x.c.step : ''), render: (x) => x.kind === 'd' && <span style={{ fontSize: 12 }}>{x.c.step}</span> },
            { key: 'level', header: 'Mức', width: 90, value: (x) => (x.kind === 'd' ? LEVEL_UI[x.c.level]?.text ?? x.c.level : ''), render: (x) => x.kind === 'd' && <span className={`badge ${LEVEL_UI[x.c.level]?.cls ?? ''}`}>{LEVEL_UI[x.c.level]?.text ?? x.c.level}</span> },
            { key: 'title', header: 'Kiểm gì', value: (x) => (x.kind === 'd' ? x.c.title : '') },
            { key: 'fix', header: 'Cách sửa', width: 70, noFilter: true, render: (x) => x.kind === 'd' && <div style={{ textAlign: 'center' }}>{x.g.scoring === 'meta' ? <span className="muted">·</span> : <Yes on={x.c.hasFix} />}</div> },
            { key: 'remedy', header: 'Phương án', width: 80, noFilter: true, render: (x) => x.kind === 'd' && <div style={{ textAlign: 'center' }}>{x.g.scoring === 'meta' ? <span className="muted">·</span> : <Yes on={x.c.hasRemedy} />}</div> },
            { key: 'test', header: 'Test', width: 60, noFilter: true, render: (x) => x.kind === 'd' && <div style={{ textAlign: 'center' }} title={x.c.tests.join(' · ') || 'chưa có'}><Yes on={x.c.hasTest} /></div> },
            { key: 'pillars', header: 'Trụ cột', width: 70, className: 'mono', value: (x) => (x.kind === 'd' ? x.c.pillars.join(', ') : ''), render: (x) => x.kind === 'd' && <span style={{ fontSize: 11 }}>{x.c.pillars.length ? x.c.pillars.join(', ') : <span style={{ color: 'var(--bad, #c62828)' }}>chưa</span>}</span> },
            { key: 'closeRef', header: 'Khoá sổ', width: 80, className: 'mono', value: (x) => (x.kind === 'd' && x.c.closeRef && x.c.closeRef !== 'none' ? x.c.closeRef : ''), render: (x) => x.kind === 'd' && <span style={{ fontSize: 11 }}>{x.c.closeRef && x.c.closeRef !== 'none' ? x.c.closeRef : '—'}</span> },
            { key: 'last', header: 'Lượt gần nhất', width: 130, noFilter: true, render: (x) => { if (x.kind !== 'd') return null; const { g, c } = x; return g.key !== 'diag' && g.key !== 'ci' ? <span className="muted">—</span> : c.last ? <span className={`badge ${LAST_UI[c.last.level]?.cls ?? ''}`}>{LAST_UI[c.last.level]?.text ?? c.last.level}{c.last.count ? ` · ${c.last.count}` : ''}</span> : <span className="muted">chưa chạy</span>; } },
          ]}
        />
      </div>
      <p className="muted" style={{ fontSize: 12.5 }}>Thanh mức của mỗi cổng = trung bình các mã. Mã cổng / chẩn đoán: có Cách sửa · có phương án có cấu trúc · có test · gắn trụ cột, mỗi ý ¼. Bộ kiểm CI và trigger: gắn trụ cột ½ + có kiểm ½ (ca tự kiểm; trigger do LEDGER_TRIGGERS kiểm). Trụ cột gắn theo họ mã (docs/standard/cong-kiem.json); không ai tích "đạt" ở đây.</p>
    </div>
  );
}
