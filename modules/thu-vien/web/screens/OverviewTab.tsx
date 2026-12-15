/**
 * Tổng quan (26 §9): lớp "thư viện" (số mục, % duyệt, độ tươi) và lớp "sử dụng" (B2 — core.library.usage, 30 ngày: qua / cảnh báo /
 * chặn theo thư viện, theo nguồn, mã phát hiện nhiều nhất, mã lạ). Kết luận ĐẠT / KHÔNG ĐẠT theo module cần độ phủ trường khai
 * trong manifest — có ở B5; ở đây chỉ hiện điều số liệu chứng minh được.
 */
import { DataGrid, Empty, ErrorBox, Loading, errorText, useApi, useQuery } from '@ketoan/ui-kit';
import { ModulesPanel } from './ModulesPanel';
import {
  KIND_LABEL, attention, freshnessDays, healthSummary, sourceStatus, usagePct, usageTotal,
  type LibrarySummary, type UsageCounts, type UsageReport,
} from '../lib/thu-vien';

export const today = () => new Date().toISOString().slice(0, 10);

export function useLibraries() {
  const api = useApi();
  return useQuery({ queryKey: ['thu-vien', 'list'], queryFn: () => api.get<{ items: LibrarySummary[] }>('/api/v1/libraries') });
}

function useUsage() {
  const api = useApi();
  return useQuery({ queryKey: ['thu-vien', 'usage'], queryFn: () => api.get<UsageReport>('/api/v1/libraries/usage') });
}

const LEVEL: Record<'pass' | 'warn' | 'block', { badge: string; text: string }> = {
  pass: { badge: 'badge-ok', text: 'qua' }, warn: { badge: 'badge-warn', text: '⚠ cảnh báo' }, block: { badge: 'badge-bad', text: '✘ chặn' },
};

/** Thanh qua / cảnh báo / chặn (màu kèm số — không dựa riêng vào màu). */
function UsageBar({ u }: { u: UsageCounts }) {
  const t = usageTotal(u);
  if (!t) return <span className="muted">chưa có lượt</span>;
  const w = (n: number) => `${(n * 100) / t}%`;
  return (
    <div title={`${u.pass} qua · ${u.warn} cảnh báo · ${u.block} chặn`}>
      <div style={{ display: 'flex', height: 8, borderRadius: 99, overflow: 'hidden', background: '#eef1f5', minWidth: 120 }}>
        <i style={{ width: w(u.pass), background: '#1a7f4b' }} /><i style={{ width: w(u.warn), background: '#b26a00' }} /><i style={{ width: w(u.block), background: '#c62828' }} />
      </div>
      <span className="muted" style={{ fontSize: 12 }}>{t.toLocaleString('vi-VN')} lượt · {usagePct(u.pass, u)} % qua{u.block ? ` · ${u.block} chặn` : ''}</span>
    </div>
  );
}

export function OverviewTab({ onOpen }: { onOpen: (id: string) => void }) {
  const q = useLibraries();
  const usage = useUsage();
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={errorText(q.error)} />;
  const list = q.data?.items ?? [];
  if (!list.length) return <Empty text="Chưa có thư viện nào (thư mục libraries/ trống hoặc mọi thư viện lệch băm — xem nhật ký máy chủ)." />;
  const d = today();
  const h = healthSummary(list, d);
  const u = usage.data;
  const total = u?.total ?? { pass: 0, warn: 0, block: 0 };
  const passPct = usagePct(total.pass, total);
  const tiles: [string | number, string][] = [
    [h.libraries, 'thư viện đang phục vụ'],
    [h.items.toLocaleString('vi-VN'), 'mục'],
    [`${h.verifiedPct} %`, 'mục Nhóm Lõi đã duyệt'],
    [usageTotal(total).toLocaleString('vi-VN'), 'lượt kiểm 30 ngày'],
    [passPct === null ? '—' : `${passPct} %`, 'lượt qua thư viện'],
    [h.unverifiedLibs, 'thư viện còn mục chưa duyệt'],
  ];
  const byLib = new Map((u?.byLibrary ?? []).map((r) => [r.libraryId, r]));
  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, margin: '12px 0' }}>
        {tiles.map(([v, l]) => (
          <div key={l} className="card"><div className="card-body"><div style={{ fontSize: 22, fontWeight: 700 }}>{v}</div><div className="muted">{l}</div></div></div>
        ))}
      </div>
      {usage.error ? <ErrorBox error={`Không đọc được số liệu sử dụng: ${errorText(usage.error)}`} /> : null}

      <h3>Theo thư viện</h3>
      <div className="card">
        {/* // [2026-12-14 07:25 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
        <DataGrid rows={list} rowKey={(l) => l.id} footerLabel={false} maxHeight="none" columns={[
          { key: 'id', header: 'Thư viện', value: (l) => `${l.id} ${l.title}`, render: (l) => <><code>{l.id}</code><div className="muted">{l.title}</div></> },
          { key: 'kind', header: 'Loại', value: (l) => KIND_LABEL[l.kind] ?? l.kind },
          { key: 'version', header: 'Bản', render: (l) => <span className="badge badge-info">v{l.version}</span> },
          { key: 'count', header: 'Mục', render: (l) => l.count.toLocaleString('vi-VN') },
          { key: 'verified', header: 'Đã duyệt', value: (l) => `${l.verified}/${l.count}` },
          { key: 'fresh', header: 'Độ tươi', value: (l) => freshnessDays(l.released, d), render: (l) => `${freshnessDays(l.released, d)} ngày` },
          { key: 'usage', header: 'Lượt 30 ngày', noFilter: true, noSort: true, render: (l) => (usage.isLoading ? '…' : <UsageBar u={byLib.get(l.id) ?? { pass: 0, warn: 0, block: 0 }} />) },
          { key: 'att', header: 'Cần chú ý', value: (l) => attention(l, d).join(', ') || 'ổn', render: (l) => { const att = attention(l, d); return att.length ? att.map((a) => <span key={a} className="badge badge-warn" style={{ marginRight: 4 }}>{a}</span>) : <span className="badge badge-ok">ổn</span>; } },
          { key: 'nut', header: '', noFilter: true, noSort: true, render: (l) => <button type="button" className="btn btn-xs" onClick={() => onOpen(l.id)}>Mở</button> },
        ]} />
      </div>

      <h3>Theo nguồn (module / kênh)</h3>
      {!u?.bySource.length ? <p className="muted">Chưa nguồn nào gọi bộ kiểm trong 30 ngày. Module / app gửi <code>source</code> khi gọi <code>POST /api/v1/libraries/:id/validate</code> để hiện ở đây.</p> : (
        <div className="card">
          {/* // [2026-12-14 07:25 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
          <DataGrid rows={u.bySource} rowKey={(s) => `${s.source}|${s.libraryId}`} footerLabel={false} maxHeight="none" columns={[
            { key: 'source', header: 'Nguồn', render: (s) => <code>{s.source}</code> },
            { key: 'libraryId', header: 'Thư viện', render: (s) => <code>{s.libraryId}</code> },
            { key: 'kq', header: 'Kết quả 30 ngày', noFilter: true, noSort: true, render: (s) => <UsageBar u={s} /> },
            { key: 'st', header: 'Tình trạng', value: (s) => sourceStatus(s).text, render: (s) => { const st = sourceStatus(s); return <span className={`badge ${st.badge}`}>{st.text}</span>; } },
          ]} />
        </div>
      )}

      <h3>Theo module — kết luận</h3>
      <ModulesPanel onOpen={onOpen} />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 12, marginTop: 12 }}>
        <div className="card"><div className="card-body">
          <h3 style={{ marginTop: 0 }}>Mã phát hiện nhiều nhất</h3>
          {!u?.topFindings.length ? <p className="muted">Chưa có.</p> : (
            <>
            {/* // [2026-12-14 07:25 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
            <DataGrid rows={u.topFindings} rowKey={(f) => `${f.code}|${f.libraryId}|${f.outcome}`} footerLabel={false} maxHeight="none" columns={[
              { key: 'code', header: 'Mã', render: (f) => <code>{f.code}</code> },
              { key: 'outcome', header: 'Mức', value: (f) => LEVEL[f.outcome].text, render: (f) => <span className={`badge ${LEVEL[f.outcome].badge}`}>{LEVEL[f.outcome].text}</span> },
              { key: 'libraryId', header: 'Thư viện', render: (f) => <code>{f.libraryId}</code> },
              { key: 'count', header: 'Lượt', render: (f) => f.count.toLocaleString('vi-VN') },
            ]} />
            </>
          )}
        </div></div>
        <div className="card"><div className="card-body">
          <h3 style={{ marginTop: 0 }}>Mã lạ — ứng viên bổ sung thư viện</h3>
          <p className="muted" style={{ marginTop: 0 }}>Lượt nhập mã không có trong thư viện (<code>LIB-UNKNOWN-001</code>). Chỉ đếm — không lưu chữ người nhập.</p>
          {!u?.unknown.length ? <p className="muted">Chưa có.</p> : (
            <>
            {/* // [2026-12-14 07:25 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
            <DataGrid rows={u.unknown} rowKey={(x) => `${x.libraryId}|${x.source}`} footerLabel={false} maxHeight="none" columns={[
              { key: 'libraryId', header: 'Thư viện', render: (x) => <code>{x.libraryId}</code> },
              { key: 'source', header: 'Nguồn', render: (x) => <code>{x.source}</code> },
              { key: 'count', header: 'Lượt', render: (x) => x.count.toLocaleString('vi-VN') },
            ]} />
            </>
          )}
        </div></div>
      </div>
    </div>
  );
}
