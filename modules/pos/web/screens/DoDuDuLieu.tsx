// [2026-12-21 05:40 PM kiennt] BL-08 — dải vàng độ đủ dữ liệu từng cửa hàng ngày D (FR21, UAT21) (đóng góp)
/**
 * Dải báo độ đủ dữ liệu ngày D (BL-08): còn cửa hàng chưa gửi ca đã chốt thì hiện dải vàng nêu số cửa hàng, tên từng nơi và doanh thu
 * của phần đã nhận — để người xem biết số tổng chưa đủ. Đủ cả thì chỉ một dòng nhỏ "Đã nhận đủ N/N cửa hàng". Dùng ở BH15 (và M01 sau này).
 */
import { useState } from 'react';
import { DataGrid, useApi, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { M, vnd } from '../lib';

export type DoDu = {
  date: string; windowFrom: string; expected: number; sent: number; missingCount: number; revenue: number;
  missing: { code: string; name: string }[];
  stores: { code: string; name: string; status: 'sent' | 'missing'; closedShifts: number; openShifts: number; revenue: number | null; lastReceivedAt: string | null }[];
};

type Store = DoDu['stores'][number];
const cols: GridColumn<Store>[] = [
  { key: 'code', header: 'Cửa hàng', width: 220, value: (s) => `${s.code} · ${s.name}` },
  { key: 'status', header: 'Trạng thái', width: 100, render: (s) => (s.status === 'sent' ? <span className="badge badge-ok">Đã gửi</span> : <span className="badge badge-warn">Chưa gửi</span>) },
  { key: 'closedShifts', header: 'Ca đã chốt', type: 'number', width: 90 },
  { key: 'openShifts', header: 'Ca đang mở', type: 'number', width: 90 },
  { key: 'revenue', header: 'Doanh thu', type: 'money', width: 120, render: (s) => (s.revenue === null ? <span className="muted">Chưa nhận</span> : vnd(s.revenue)) },
];

const dd = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

export function DoDuDuLieu({ date, branches }: { date: string; branches: string }) {
  const api = useApi();
  const q = { date, ...(branches ? { branches } : {}) };
  const res = useQuery({ queryKey: ['pos-admin', 'data-completeness', q], queryFn: () => api.get<DoDu>(`${M}/data-completeness`, q) });
  const [mo, setMo] = useState(false);
  const d = res.data;
  if (!d || d.expected === 0) return null;
  if (d.missingCount === 0) {
    return <div className="muted" style={{ margin: '4px 0' }} data-testid="do-du-du-lieu">Ngày {dd(d.date)}: đã nhận đủ {d.sent}/{d.expected} cửa hàng · doanh thu {vnd(d.revenue)}</div>;
  }
  return (
    <div className="alert alert-warn" role="status" data-testid="do-du-du-lieu" style={{ margin: '4px 0' }}>
      <b>{d.missingCount} cửa hàng chưa gửi dữ liệu ngày {dd(d.date)}</b>; số tổng chưa gồm các nơi này.
      {' '}Đã nhận {d.sent}/{d.expected} cửa hàng · doanh thu đã nhận {vnd(d.revenue)}.
      {' '}<button type="button" className="btn btn-sm btn-link" onClick={() => setMo(!mo)}>{mo ? 'Ẩn' : 'Xem cửa hàng'}</button>
      {mo && (
        <DataGrid gon rows={d.stores} columns={cols} rowKey={(s) => s.code} storageKey="pos.do-du-du-lieu" maxHeight="30vh" />
      )}
    </div>
  );
}
