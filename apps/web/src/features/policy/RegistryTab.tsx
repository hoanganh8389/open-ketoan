// [2026-11-09 02:05 PM Johnny Chu - Chu Hoàng Anh] PHASE-031 — W4b (S031-18): tab Chính sách — các bản theo thời gian, hiệu lực, phạm vi, băm, chứng từ đã áp
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Empty, ErrorBox, Loading } from '@/components/ui';
import { api, errorText } from '@/lib/api';
import { shortHash, useRegistry, type ApplicationRow, type RegistryPolicy } from './api';
import { BangNho } from '@/components/khung';

const range = (a: string | null, b: string | null) => `${a ?? 'từ đầu'} → ${b ?? 'nay'}`;

function Applications({ policyId, version }: { policyId: string; version: number }) {
  const [cursor, setCursor] = useState<number[]>([]);
  const cur = cursor.at(-1);
  const q = useQuery({
    queryKey: ['policy', 'apps', policyId, version, cur],
    queryFn: () => api.get<{ items: ApplicationRow[]; next: number | null }>(`/api/v1/policy-registry/${encodeURIComponent(policyId)}/applications`, { version, limit: 20, ...(cur ? { cursor: cur } : {}) }),
  });
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={errorText(q.error)} />;
  const d = q.data!;
  return (
    <div style={{ marginTop: 6 }}>
      {d.items.length === 0 ? <Empty text="Chưa chứng từ nào gửi tham chiếu tới bản này" /> : (
        <>
        {/* // [2026-12-14 06:20 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
        <BangNho rows={d.items} rowKey={(r) => String(r.eventId)} columns={[
          { key: 'docKey', header: 'Chứng từ', className: 'mono' },
          { key: 'docDate', header: 'Ngày', value: (r) => r.docDate ?? '—' },
          { key: 'sourceSystem', header: 'Nguồn' },
          { key: 'ok', header: 'Kết quả kiểm', value: (r) => (r.ok ? 'Đạt' : r.codes.join(', ')), render: (r) => (r.ok ? <span className="badge badge-ok">Đạt</span> : r.codes.map((c) => <span key={c} className="badge badge-warn" style={{ marginRight: 4 }}>{c}</span>)) },
        ]} />
        </>
      )}
      <div className="row" style={{ gap: 6, marginTop: 6 }}>
        <button type="button" className="btn btn-sm" disabled={!cursor.length} title={cursor.length ? undefined : 'Đang ở trang đầu'} onClick={() => setCursor(cursor.slice(0, -1))}>Trang trước</button>
        <button type="button" className="btn btn-sm" disabled={d.next == null} title={d.next == null ? 'Đang ở trang cuối' : undefined} onClick={() => setCursor([...cursor, d.next!])}>Trang sau</button>
      </div>
    </div>
  );
}

function Detail({ p }: { p: RegistryPolicy }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="card" style={{ padding: 10, marginBottom: 8 }}>
      <div className="row" style={{ gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <b>{p.policyKey}</b><span className="muted mono" style={{ fontSize: 12 }}>{p.policyId}</span>
        <span className="badge">{p.ruleContract}</span><span className="badge">{p.ownerModule}</span>
        {p.current != null ? <span className="badge badge-ok">Đang áp dụng: bản {p.current}</span> : <span className="badge badge-warn">Hôm nay không có bản nào hiệu lực</span>}
        {p.gaps.length > 0 && <span className="badge badge-warn" title={p.gaps.map((g) => `${g.from} → ${g.to}`).join('; ')}>Khoảng trống {p.gaps.length}</span>}
        {p.expiresOn && <span className="badge badge-warn">Hết hạn {p.expiresOn}</span>}
      </div>
      <div style={{ marginTop: 6 }}>
      {/* // [2026-12-14 06:20 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
      <BangNho rows={p.versions} rowKey={(v) => String(v.version)} columns={[
        { key: 'version', header: 'Bản', width: 60, render: (v) => <b>{v.version}</b> },
        { key: 'range', header: 'Hiệu lực (theo ngày chứng từ)', value: (v) => range(v.effectiveFrom, v.effectiveTo) },
        { key: 'status', header: 'Trạng thái', value: (v) => (v.status === 'published' ? 'Đã phát hành' : 'Đã ngừng'), render: (v) => <span className={`badge ${v.status === 'published' ? 'badge-ok' : ''}`}>{v.status === 'published' ? 'Đã phát hành' : 'Đã ngừng'}</span> },
        { key: 'contentHash', header: 'Băm', className: 'mono', render: (v) => <span title={v.contentHash}>{shortHash(v.contentHash)}</span> },
        { key: 'applied', header: 'Chứng từ đã áp', className: 'num', render: (v) => (v.applied > 0 ? <button type="button" className="btn btn-sm" onClick={() => setOpen(open === v.version ? null : v.version)}>{v.applied}</button> : 0) },
        { key: 'publishedBy', header: 'Người phát hành', className: 'muted' },
        { key: 'reason', header: 'Lý do', className: 'muted', value: (v) => v.reason ?? '—' },
      ]} />
      </div>
      {open != null && <Applications policyId={p.policyId} version={open} />}
    </div>
  );
}

export function RegistryTab() {
  const [q, setQ] = useState('');
  const r = useRegistry(q);
  return (
    <div>
      <div className="row" style={{ gap: 8, marginBottom: 8 }}>
        <input className="input" placeholder="Tìm theo mã chính sách…" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 280 }} />
        <span className="muted" style={{ fontSize: 12 }}>Chỉ đọc. Phát hành bản mới đi qua module chủ hoặc API.</span>
      </div>
      {r.isLoading ? <Loading /> : r.error ? <ErrorBox error={errorText(r.error)} /> : r.data!.items.length === 0
        ? <Empty text={q ? 'Không có chính sách khớp từ khoá' : 'Chưa có chính sách nào được phát hành'} />
        : r.data!.items.map((p) => <Detail key={p.policyId} p={p} />)}
    </div>
  );
}
// [2026-12-12 01:22 AM Johnny Chu - Chu Hoàng Anh] UI-1-TIEN-ICH — R-BLOCK-1: nút / ô bị chặn nói vì sao và cách gỡ (title theo đúng điều kiện chặn)
