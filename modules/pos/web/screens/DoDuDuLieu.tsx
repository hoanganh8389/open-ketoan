// [2026-12-21 05:40 PM kiennt] BL-08 — dải vàng độ đủ dữ liệu từng cửa hàng ngày D (FR21, UAT21) (đóng góp)
// [2026-12-26 09:50 PM Johnny Chu - Chu Hoàng Anh] DODU-HINH-THUC — hiện tiền theo hình thức thanh toán: cả bảng, từng cửa hàng, từng ca (API #2836; chủ 26/12 "lấy và làm luôn")
/**
 * Dải báo độ đủ dữ liệu ngày D (BL-08): còn cửa hàng chưa gửi ca đã chốt thì hiện dải vàng nêu số cửa hàng, tên từng nơi và doanh thu
 * của phần đã nhận — để người xem biết số tổng chưa đủ. Đủ cả thì chỉ một dòng nhỏ "Đã nhận đủ N/N cửa hàng". Dùng ở BH15 (và M01 sau này).
 * Tiền theo hình thức thanh toán (tiền mặt, chuyển khoản…) lấy từ biên bản chốt ca, không tự cộng lại ở màn. Mỗi ca hiện riêng, không bù trừ
 * giữa ca. Cửa hàng chưa gửi ghi "Chưa nhận". Một cửa hàng một ca mở một lúc, nên quầy = ca (chủ chốt Q-BL08-1 ngày 26/12).
 */
import { useState } from 'react';
import { DataGrid, useApi, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { M, vnd } from '../lib';

type TienHinhThuc = { method: string; name: string; amount: number };
type CaNgay = { shiftId: string; status: 'open' | 'closed'; openedAt: string; closedAt: string | null; total: number | null; byPayment: TienHinhThuc[] };
export type DoDu = {
  date: string; windowFrom: string; expected: number; sent: number; missingCount: number; revenue: number;
  missing: { code: string; name: string }[];
  /** Tổng theo hình thức của các cửa hàng đã gửi (máy chủ cũ không trả thì trống). */
  byPayment?: TienHinhThuc[];
  stores: {
    code: string; name: string; status: 'sent' | 'missing'; closedShifts: number; openShifts: number; revenue: number | null; lastReceivedAt: string | null;
    shifts?: CaNgay[]; byPayment?: TienHinhThuc[];
  }[];
};

/** "Tiền mặt 430.000 · Chuyển khoản 230.000"; trống ⇒ "". */
export const theoHinhThuc = (l: readonly TienHinhThuc[] | undefined): string => (l ?? []).map((m) => `${m.name} ${vnd(m.amount)}`).join(' · ');
/** Giờ Việt Nam HH:MM của một thời điểm ISO. */
const gio = (iso: string) => new Date(Date.parse(iso) + 7 * 3600_000).toISOString().slice(11, 16);
const CA_TOI_DA = 5;

type Store = DoDu['stores'][number];
const cols: GridColumn<Store>[] = [
  { key: 'code', header: 'Cửa hàng', width: 220, value: (s) => `${s.code} · ${s.name}` },
  { key: 'status', header: 'Trạng thái', width: 100, render: (s) => (s.status === 'sent' ? <span className="badge badge-ok">Đã gửi</span> : <span className="badge badge-warn">Chưa gửi</span>) },
  { key: 'closedShifts', header: 'Ca đã chốt', type: 'number', width: 90 },
  { key: 'openShifts', header: 'Ca đang mở', type: 'number', width: 90 },
  { key: 'revenue', header: 'Doanh thu', type: 'money', width: 120, render: (s) => (s.revenue === null ? <span className="muted">Chưa nhận</span> : vnd(s.revenue)) },
  {
    key: 'byPayment', header: 'Theo hình thức', width: 240, value: (s) => theoHinhThuc(s.byPayment),
    render: (s) => (s.status === 'missing' ? <span className="muted">Chưa nhận</span> : theoHinhThuc(s.byPayment) || <span className="muted">Không thu tiền</span>),
  },
  {
    key: 'shifts', header: 'Từng ca', width: 320,
    value: (s) => (s.shifts ?? []).map((c) => `${gio(c.openedAt)} ${c.status === 'open' ? 'đang mở' : theoHinhThuc(c.byPayment) || '0'}`).join('; '),
    render: (s) => {
      const ca = s.shifts ?? [];
      if (!ca.length) return <span className="muted">—</span>;
      return (
        <div>
          {ca.slice(0, CA_TOI_DA).map((c) => (
            <div key={c.shiftId}>
              Ca {gio(c.openedAt)}: {c.status === 'open' ? <span className="badge badge-warn">Đang mở</span> : (theoHinhThuc(c.byPayment) || <span className="muted">không thu tiền</span>)}
            </div>
          ))}
          {ca.length > CA_TOI_DA && <div className="muted">… và {ca.length - CA_TOI_DA} ca khác</div>}
        </div>
      );
    },
  },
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
    return <div className="muted" style={{ margin: '4px 0' }} data-testid="do-du-du-lieu">Ngày {dd(d.date)}: đã nhận đủ {d.sent}/{d.expected} cửa hàng · doanh thu {vnd(d.revenue)}{theoHinhThuc(d.byPayment) && ` (${theoHinhThuc(d.byPayment)})`}</div>;
  }
  return (
    // [2026-12-30 08:35 AM Nguyễn Văn Thủy] VFER-D1 — bỏ dải nhắc thuần (gây nhiễu), chỉ giữ báo lỗi / khoá / việc làm ngay (đóng góp)
    <div className="muted" role="status" data-testid="do-du-du-lieu" style={{ margin: '4px 0' }}>
      <b>{d.missingCount} cửa hàng chưa gửi dữ liệu ngày {dd(d.date)}</b>; số tổng chưa gồm các nơi này.
      {' '}Đã nhận {d.sent}/{d.expected} cửa hàng · doanh thu đã nhận {vnd(d.revenue)}{theoHinhThuc(d.byPayment) && ` (${theoHinhThuc(d.byPayment)})`}.
      {' '}<button type="button" className="btn btn-sm btn-link" onClick={() => setMo(!mo)}>{mo ? 'Ẩn' : 'Xem cửa hàng'}</button>
      {mo && (
        <DataGrid gon rows={d.stores} columns={cols} rowKey={(s) => s.code} storageKey="pos.do-du-du-lieu" maxHeight="30vh" />
      )}
    </div>
  );
}
