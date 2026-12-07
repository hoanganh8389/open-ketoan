// [2026-11-30 11:00 AM Nguyễn Văn Thủy] HD — GĐ17: thẻ BÁO CÁO của một hợp đồng — tiến độ thực hiện theo chi nhánh (biểu đồ | bảng)
// + mở nhanh các báo cáo đã có (lọc sẵn theo hợp đồng). Ít chữ, một màu, số ghi cạnh thanh (đóng góp)
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Table2 } from 'lucide-react';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ErrorBox, Loading } from '@/components/ui';
import { GoiY } from '@/components/GoiY';
import { useCayDonVi } from '@/lib/cayDonVi';
import { api, errorText } from '@/lib/api';
import { P, today, vnd } from '../du-lieu';

interface UnitRow { code: string; branchCode: string; registered: boolean; status: string; allocated: number | null; ordered: number; received: number; paid: number; debt: number; usedPct: number | null; receipts: number }

const BAO_CAO: [string, string, string][] = [
  ['/mua-hang/thuc-hien-hop-dong', 'MH35', 'Thực hiện hợp đồng'],
  ['/mua-hang/thuc-hien-chinh-sach', 'MH32', 'Thực hiện chính sách'],
  ['/mua-hang/chinh-sach-theo-hop-dong', 'MH33', 'Chính sách theo hợp đồng'],
  ['/mua-hang/doi-chieu-gia-hop-dong', 'MH34', 'Đối chiếu giá'],
  ['/mua-hang/cong-no-hop-dong', 'MH30', 'Công nợ phải trả'],
];
const TT_DK: Record<string, string> = { draft: 'Nháp', pending: 'Chờ duyệt', approved: 'Đã duyệt' };
const trieu = (n: number) => (Math.abs(n) >= 1e9 ? `${(n / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tỷ` : Math.abs(n) >= 1e6 ? `${(n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr` : vnd(n));

export function BaoCaoTab({ code, partnerCode, start }: { code: string; partnerCode: string; start?: string }) {
  const cay = useCayDonVi();
  const [kieu, setKieu] = useState<'bieu-do' | 'bang'>('bieu-do');
  const from = start && start < today() ? start : `${today().slice(0, 4)}-01-01`;
  const to = today();
  const q = useQuery({ queryKey: ['mua-hang', 'contract-execution-units', code, from, to], queryFn: () => api.get<UnitRow[]>(`${P}/contract-execution-units`, { from, to, contractCode: code }) });
  const rows = (q.data ?? []).filter((r) => r.code === code).sort((a, b) => b.received - a.received);
  const ten = (c: string) => cay.index.get(c)?.name ?? '';
  const tong = rows.reduce((s, r) => ({ pb: s.pb + (r.allocated ?? 0), nhan: s.nhan + r.received, dat: s.dat + r.ordered, no: s.no + r.debt }), { pb: 0, nhan: 0, dat: 0, no: 0 });
  // Thang chung cho mọi thanh: lớn nhất của phân bổ / đã nhận / đã đặt.
  const max = Math.max(1, ...rows.map((r) => Math.max(r.allocated ?? 0, r.received, r.ordered)));
  const qs = `hd=${encodeURIComponent(code)}&ncc=${encodeURIComponent(partnerCode)}&from=${from}&to=${to}`;
  const cols: Column<UnitRow>[] = [
    { key: 'branchCode', header: 'Đơn vị', width: 220, value: (r) => `${r.branchCode} — ${ten(r.branchCode)}` },
    { key: 'status', header: 'Đăng ký', width: 100, value: (r) => (r.registered ? TT_DK[r.status] ?? r.status : 'Chưa đăng ký') },
    { key: 'allocated', header: 'Phân bổ', type: 'money', width: 125, sum: true, value: (r) => r.allocated ?? '' },
    { key: 'ordered', header: 'Đã đặt', type: 'money', width: 125, sum: true },
    { key: 'received', header: 'Đã nhận', type: 'money', width: 125, sum: true, title: 'Phiếu nhập − trả hàng đã duyệt (chưa thuế)' },
    { key: 'usedPct', header: 'Tiến độ', width: 80, title: 'Đã nhận / phân bổ', value: (r) => (r.usedPct === null ? '' : `${r.usedPct.toLocaleString('vi-VN')}%`) },
    { key: 'paid', header: 'Đã trả', type: 'money', width: 120, sum: true },
    { key: 'debt', header: 'Công nợ', type: 'money', width: 120, sum: true },
    { key: 'receipts', header: 'Số chứng từ', type: 'number', width: 80, sum: true },
  ];
  return (
    <div className="bc-hd">
      <div className="bc-hd-lk">
        <span className="muted">Báo cáo khác:</span>
        {BAO_CAO.map(([path, ma, nhan]) => <Link key={path} className="btn btn-sm" to={`${path}?${path.endsWith('cong-no-hop-dong') ? `hd=${encodeURIComponent(code)}` : qs}`}>{nhan} <span className="muted mono" style={{ fontSize: 10 }}>{ma}</span></Link>)}
      </div>
      <div className="bc-hd-kpi">
        <div><span>Phân bổ</span><b>{tong.pb ? vnd(tong.pb) : '—'}</b></div>
        <div><span>Đã đặt</span><b>{vnd(tong.dat)}</b></div>
        <div><span>Đã nhận</span><b>{vnd(tong.nhan)}</b></div>
        <div><span>Tiến độ</span><b>{tong.pb ? `${Math.round((tong.nhan / tong.pb) * 100)}%` : '—'}</b></div>
        <div><span>Công nợ</span><b>{vnd(tong.no)}</b></div>
      </div>
      <div className="bc-hd-dau">
        <b>Tiến độ theo chi nhánh</b><span className="muted">{from.split('-').reverse().join('/')} – {to.split('-').reverse().join('/')}</span>
        <span style={{ flex: 1 }} />
        <div className="bc-hd-chuyen" role="tablist">
          <button type="button" className={kieu === 'bieu-do' ? 'on' : ''} onClick={() => setKieu('bieu-do')}><BarChart3 size={14} /> Biểu đồ</button>
          <button type="button" className={kieu === 'bang' ? 'on' : ''} onClick={() => setKieu('bang')}><Table2 size={14} /> Bảng</button>
        </div>
      </div>
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {q.isLoading ? <Loading /> : !rows.length ? <GoiY>Chưa có chi nhánh đăng ký hoặc lập phiếu theo hợp đồng này.</GoiY> : kieu === 'bang'
        ? <DataGrid storageKey="hd-bao-cao-don-vi" rows={rows} rowKey={(r) => r.branchCode} columns={cols} footerLabel="Cộng" exportName={`tien-do-hop-dong-${code}`} exportTitle={`TIẾN ĐỘ THỰC HIỆN HỢP ĐỒNG ${code} THEO CHI NHÁNH`} />
        : <div className="bc-hd-bd">
          {rows.map((r) => {
            const pb = r.allocated ?? 0;
            const vuot = pb > 0 && r.received > pb;
            return (
              <div key={r.branchCode} className="bc-hd-dong" title={`${r.branchCode} — ${ten(r.branchCode)}\nPhân bổ: ${pb ? vnd(pb) : 'không phân bổ'}\nĐã đặt: ${vnd(r.ordered)}\nĐã nhận: ${vnd(r.received)}\nCông nợ: ${vnd(r.debt)}`}>
                <div className="bc-hd-ten"><b className="mono">{r.branchCode}</b> {ten(r.branchCode)}</div>
                <div className="bc-hd-ray">
                  {pb > 0 && <div className="bc-hd-pb" style={{ width: `${(pb / max) * 100}%` }} />}
                  <div className="bc-hd-dat" style={{ width: `${(r.ordered / max) * 100}%` }} />
                  <div className="bc-hd-nhan" style={{ width: `${(r.received / max) * 100}%` }} />
                </div>
                <div className="bc-hd-so">{trieu(r.received)}{pb > 0 ? <span className="muted"> / {trieu(pb)}</span> : null} {r.usedPct !== null && <b className={vuot ? 'mh-bad' : ''}>{r.usedPct.toLocaleString('vi-VN')}%{vuot ? ' vượt' : ''}</b>}</div>
              </div>
            );
          })}
          <div className="bc-hd-chu"><span><i className="bc-hd-nhan" /> Đã nhận</span><span><i className="bc-hd-dat" /> Đã đặt</span><span><i className="bc-hd-pb" /> Phân bổ</span></div>
        </div>}
    </div>
  );
}
