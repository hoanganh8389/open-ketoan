/**
 * Khối "Việc cần làm" (PHASE-044 G14, NT-NS-002): việc sắp hạn / quá hạn trong phạm vi chi nhánh của người xem — nộp BH theo đơn vị, tờ khai
 * 05/KK-TNCN, các đợt trả lương (NSU09). Chỉ đọc; bấm việc để mở màn xử lý. Không có việc thì không hiện gì.
 */
// [2026-12-17 12:20 PM khanhtd] PHASE-044 — G14 / NT-NS-002: khối việc cần làm trên NSU05, NSU11, NSU15, NSU16, NSU17 (đóng góp)
import { useApi, useCan, useQuery } from '@ketoan/ui-kit';
import { DEADLINE, M, P, type TodoItem, type TodoLevel } from '../lib';

const LEVEL: Record<TodoLevel, { label: string; style: { background: string; color: string } }> = {
  'sap-han': DEADLINE['sap-han'],
  'qua-han': DEADLINE['qua-han'],
  'tra-lai': { label: 'Phải trả lãi', style: { background: '#8C1D18', color: '#FFFFFF' } },
};

/** `kinds`: loại việc cần hiện ở màn này (bh = nộp BH, thue = tờ khai, luong = đợt trả lương, tk = tài khoản nhân viên nghỉ việc chưa khoá). */
export function ViecCanLam({ kinds }: { kinds: ('bh' | 'thue' | 'luong' | 'tk')[] }) {
  const api = useApi();
  const can = useCan();
  // [2026-12-22 01:57 PM khanhtd] PHASE-044 — NT-NS-017: việc khoá tài khoản chỉ người có quyền phân quyền thấy (đóng góp)
  const enabled = kinds.some((k) => (k === 'tk' ? can('users:write') : can(P.chiXem)));
  const q = useQuery({
    queryKey: ['nhan-su', 'viec-can-lam', kinds.join(',')], enabled,
    queryFn: () => api.get<{ items: TodoItem[]; remindDays: number }>(`${M}/viec-can-lam?kinds=${kinds.join(',')}`),
  });
  const items = q.data?.items ?? [];
  if (!enabled || !items.length) return null;
  return (
    <div className="card card-body" role="region" aria-label="Việc cần làm" style={{ marginBottom: 12, borderLeft: '4px solid #B45309' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <strong>Việc cần làm ({items.length})</strong>
        <span className="muted" title="Đổi ở Cài đặt nhân sự – lương (NSU09), nhóm Nhắc hạn">Nhắc trước {q.data!.remindDays} ngày</span>
      </div>
      <ul style={{ margin: '8px 0 0', paddingLeft: 0, listStyle: 'none', display: 'grid', gap: 6 }}>
        {items.map((it) => (
          <li key={it.key} style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
            <span className="badge" style={LEVEL[it.level].style}>{LEVEL[it.level].label}</span>
            <a href={it.link} title="Mở màn xử lý">{it.title}</a>
            <span className="muted">{it.detail}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
