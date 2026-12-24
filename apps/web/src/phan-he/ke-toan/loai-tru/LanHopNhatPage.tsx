// [2026-12-24 10:25 PM Nguyễn Văn Thủy] HOP-NHAT — màn Lần hợp nhất (ACC99H): cấu hình loại trừ của báo cáo hợp nhất theo kỳ, danh sách các lần, lập / gửi / duyệt (đóng góp)
/**
 * Nghiệp vụ: docs/nghiep-vu/70-loai-tru-noi-bo.md mục "Lần hợp nhất". API /api/v1/ke-toan/hop-nhat.
 * Ai dùng: kế toán tổng hợp lập, kế toán trưởng duyệt. Người xem báo cáo không cần vào đây: Bảng cân đối tài khoản / Tổng hợp công nợ
 * tự lấy số theo lần đã duyệt của kỳ ("Số hợp nhất đã duyệt · HN…"), chưa có thì là "Số tạm, chưa chốt".
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useScreenActions } from '@/lib/screenActions';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Field, Loading } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
import { LanHopNhatForm, NHAN_LAN, URL_HN, type MotLan, type TrangThaiLan } from './LanHopNhatForm';

interface So { closingDebit: number; closingCredit: number; debit: number; credit: number }
interface Lan { id: number; docNo: string; status: TrangThaiLan; period: string; label: string; unitCodes: string[]; preparer: string; approver: string | null; totals: { cong: So; loaiTru: So; hopNhat: So } | null }

export function LanHopNhatPage() {
  const { user } = useAuth();
  const tt = useScreenActions('ke-toan.hop-nhat');
  const actor = user ? `user:${user.id}` : '';
  const [year, setYear] = useState(new Date().getFullYear());
  const [chon, setChon] = useState<number | 'moi' | null>(null);
  const ds = useQuery({ queryKey: ['hop-nhat', 'ds', year], queryFn: () => api.get<{ rows: Lan[] }>(`${URL_HN}?year=${year}`) });
  const mot = useQuery({ queryKey: ['hop-nhat', 'mot', chon], enabled: typeof chon === 'number', queryFn: () => api.get<MotLan>(`${URL_HN}/${chon}`) });

  const cols: Column<Lan>[] = [
    { key: 'docNo', header: 'Số', width: 110, type: 'code' },
    { key: 'label', header: 'Kỳ', width: 120 },
    { key: 'status', header: 'Trạng thái', width: 100, value: (r) => NHAN_LAN[r.status].text, render: (r) => <span className={NHAN_LAN[r.status].cls}>{NHAN_LAN[r.status].text}</span> },
    { key: 'unitCodes', header: 'Chi nhánh gộp', width: 200, value: (r) => (r.unitCodes.length ? r.unitCodes.join(', ') : 'Tất cả') },
    { key: 'loaiTru', header: 'Loại trừ (dư Nợ)', width: 140, type: 'money', value: (r) => r.totals?.loaiTru.closingDebit ?? 0, title: 'Tổng dư Nợ cuối kỳ đã loại' },
    { key: 'preparer', header: 'Người lập', width: 140 },
    { key: 'approver', header: 'Người duyệt', width: 140, value: (r) => r.approver ?? '' },
  ];

  return (
    <div className="page">
      <PageHeader title="Lần hợp nhất" code="ACC99H" note="Chọn loại trừ cho báo cáo hợp nhất của kỳ; báo cáo dùng lần đã duyệt" />
      <div className="card" style={{ marginBottom: 12 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <Field label="Năm"><input className="input" type="number" value={year} onChange={(e) => setYear(Number(e.target.value) || new Date().getFullYear())} style={{ width: 90 }} /></Field>
          {tt.create && <button type="button" className="btn btn-primary" onClick={() => setChon('moi')}>Lập lần hợp nhất</button>}
        </div>
        <div className="alert alert-info" style={{ margin: '8px 0 0' }}>
          <b>Cách dùng:</b> duyệt Bảng loại trừ nội bộ của kỳ trước (ACC99L) → <b>Lập lần hợp nhất</b>: chọn kỳ, chi nhánh gộp, bảng đã duyệt, các loại loại trừ, quyết định cặp lệch → <b>Ghi</b> → <b>Gửi duyệt</b> → kế toán trưởng <b>Duyệt</b>.
          {' '}Một kỳ chỉ một lần đã duyệt có hiệu lực; duyệt lần mới thì lần cũ thành <b>Bị thay</b>. Không ghi vào sổ.
        </div>
      </div>
      {chon === 'moi' && <LanHopNhatForm key="moi" lan={null} tt={tt} actor={actor} onSaved={(id) => setChon(id)} onClose={() => setChon(null)} />}
      {typeof chon === 'number' && (mot.error ? <ErrorBox error={errorText(mot.error)} /> : mot.isLoading || !mot.data ? <Loading /> : (
        <LanHopNhatForm key={`${mot.data.id}-${mot.data.status}-${mot.data.history.length}`} lan={mot.data} tt={tt} actor={actor} onSaved={(id) => { setChon(id); void mot.refetch(); }} onClose={() => setChon(null)} />
      ))}
      <div className="card">
        <h4 style={{ margin: '0 0 8px' }}>Các lần hợp nhất năm {year}</h4>
        {ds.error ? <ErrorBox error={errorText(ds.error)} /> : ds.isLoading ? <Loading /> : (
          <DataGrid gon rows={ds.data?.rows ?? []} columns={cols} rowKey={(r) => String(r.id)} storageKey="hop-nhat-lan-v1" onRowClick={(r) => setChon(r.id)}
            emptyText={`Năm ${year} chưa có lần hợp nhất.`} />
        )}
      </div>
    </div>
  );
}
