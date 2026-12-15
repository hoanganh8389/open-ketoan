// [2026-11-09 01:00 PM Johnny Chu - Chu Hoàng Anh] PHASE-030 — S030-51a (B5a, PHASE-030 · 26 §4.1 ④ / §9): lớp "Module" của Tổng quan HT14 — module nào khai libraries[], dùng thế nào 30 ngày, kết luận thời gian chạy
/**
 * Bảng module dùng thư viện (core.library.modules). Kết luận ở đây là phần THỜI GIAN CHẠY (manifest + cấu hình đơn vị + số đếm 30 ngày);
 * phần tĩnh — mã cứng trùng thư viện, khai mà không dùng — do SC-LIB-2 kiểm khi `npx bizcity ketoan module check <key>`.
 */
import { DataGrid, Empty, ErrorBox, Loading, errorText, useApi, useQuery } from '@ketoan/ui-kit';
import { MODULE_VERDICT_LABEL, usagePct, type ModulesReport } from '../lib/thu-vien';

export function ModulesPanel({ onOpen }: { onOpen: (id: string) => void }) {
  const api = useApi();
  const q = useQuery({ queryKey: ['thu-vien', 'modules'], queryFn: () => api.get<ModulesReport>('/api/v1/libraries/modules') });
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={`Không đọc được bảng module: ${errorText(q.error)}`} />;
  const items = q.data?.items ?? [];
  if (!items.length) {
    return <Empty text="Chưa module nào khai libraries[] trong bizcity.module.json hoặc gọi ctx.libraries. Khai thư viện module dùng để module hiện ở đây với kết luận ĐẠT / KHÔNG ĐẠT." />;
  }
  return (
    <div className="card">
      {/* // [2026-12-14 07:25 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
      <DataGrid rows={items} rowKey={(m) => m.module} footerLabel={false} maxHeight="none" columns={[
        { key: 'module', header: 'Module', value: (m) => `${m.module} ${m.label}`, render: (m) => <><code>{m.module}</code><div className="muted">{m.label}</div></> },
        { key: 'libraries', header: 'Thư viện đã khai', value: (m) => m.libraries.map((l) => l.id).join(', '), render: (m) => (m.libraries.length ? m.libraries.map((l) => (
                <div key={l.id}>
                  <button type="button" className="btn btn-xs" disabled={!l.exists} onClick={() => onOpen(l.id)}>{l.id}</button>
                  {l.required ? <span className="badge badge-info" style={{ marginLeft: 4 }}>bắt buộc</span> : null}
                  {!l.exists ? <span className="badge badge-bad" style={{ marginLeft: 4 }}>không có</span> : null}
                  {l.exists && !l.enabled ? <span className="badge badge-warn" style={{ marginLeft: 4 }}>đơn vị đã tắt</span> : null}
                  <span className="muted" style={{ marginLeft: 6 }}>{l.calls.toLocaleString('vi-VN')} lượt</span>
                </div>
              )) : <span className="muted">chưa khai</span>) },
        { key: 'usage', header: 'Lượt 30 ngày', value: (m) => m.usage.total, render: (m) => { const passPct = usagePct(m.usage.pass, m.usage); return <>{m.usage.total.toLocaleString('vi-VN')}{passPct === null ? '' : ` · ${passPct} % qua`}{m.usage.block ? ` · ${m.usage.block} chặn` : ''}{m.usage.deprecated ? ` · ${m.usage.deprecated} mã ngừng` : ''}</>; } },
        { key: 'verdict', header: 'Kết luận (thời gian chạy)', value: (m) => MODULE_VERDICT_LABEL[m.verdict.status].text, render: (m) => { const v = MODULE_VERDICT_LABEL[m.verdict.status]; return <>
          <span className={`badge ${v.badge}`}>{v.text}</span>
          {m.verdict.reasons.map((r) => <div key={r} className="muted" style={{ fontSize: 12 }}>{r}</div>)}
        </>; } },
      ]} />
      <p className="muted" style={{ padding: '0 12px' }}>
        Chỉ là phần thời gian chạy. Mã cứng trùng thư viện và thư viện khai mà không dùng do <code>SC-LIB-2</code> kiểm: <code>npx bizcity ketoan module check &lt;key&gt;</code>.
      </p>
    </div>
  );
}
// [2026-12-13 01:17 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-7: đổi tên lệnh `bizcity ketoan …`
