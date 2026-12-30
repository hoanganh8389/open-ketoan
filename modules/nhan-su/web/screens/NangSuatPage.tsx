/**
 * NSU13 Lương năng suất cửa hàng (PHASE-044 B11, §4.3 bản mô tả nghiệp vụ): danh sách quỹ năng suất kỳ × cửa hàng, % đạt chỉ tiêu, quỹ,
 * trạng thái. Quỹ đã duyệt vào bảng lương tháng (NSU04) thành khoản NANG_SUAT_CH khi tính lại.
 */
// [2026-12-14 06:30 PM khanhtd] PHASE-044 — B11 (S044-13): màn danh sách quỹ năng suất (đóng góp)
import { useState } from 'react';
// [2026-12-16 02:19 PM khanhtd] PHASE-044 — khuôn MH11 (BIZCITY-EXTENSION §3g): ThanhDanhSach thay FilterLayout + catalog-toolbar; Kỳ, Trạng thái vào Bộ lọc, + Quỹ năng suất vào Thêm,
//   bấm một dòng mở quỹ đổi thành Xem trên thanh "Đã chọn N" (bấm đúp vẫn mở); Tổng quỹ ở trái thanh; bảng gọn (đóng góp)
import { DataGrid, ErrorBox, PageHeader, ThanhDanhSach, errorText, useApi, useBoLoc, useCan, useChonDong, useNutBang, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { FUND_STATUS, M, P, money, type DanhMuc, type Fund, type FundStatus } from '../lib';
import { NangSuatForm, NangSuatLapForm } from './NangSuatForm';

export function NangSuatPage() {
  const api = useApi();
  const can = useCan();
  const dm = useQuery({ queryKey: ['nhan-su', 'danh-muc'], queryFn: () => api.get<DanhMuc>(`${M}/danh-muc`) });
  const [branches, setBranches] = useState('');
  const [period, setPeriod] = useState('');
  const [status, setStatus] = useState<FundStatus | ''>('');
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const list = useQuery({
    queryKey: ['nhan-su', 'nang-suat', branches, period, status],
    queryFn: () => api.get<{ items: Fund[] }>(`${M}/nang-suat`, { branchCodes: branches || undefined, period: period || undefined, status: status || undefined }),
  });
  const rows = list.data?.items ?? [];
  const nb = useNutBang();
  const ch = useChonDong(rows, (f) => f.id);
  const sel = ch.so === 1 ? ch.daChon[0]! : null;
  const bl = useBoLoc({ period, status }, (v) => { setPeriod(v.period); setStatus(v.status); ch.boChon(); }, { period: '', status: '' as FundStatus | '' });
  const cols: GridColumn<Fund>[] = [
    ch.cot,
    { key: 'period', header: 'Kỳ', type: 'code', width: 80 },
    { key: 'branchCode', header: 'Cửa hàng', type: 'code', width: 90 },
    { key: 'revenue', header: 'Doanh thu thuần', type: 'money', width: 140 },
    { key: 'target', header: 'Chỉ tiêu', type: 'money', width: 140 },
    { key: 'attainmentPct', header: '% đạt', width: 80, value: (f) => `${f.attainmentPct}%` },
    { key: 'fund', header: 'Quỹ năng suất', type: 'money', width: 130 },
    { key: 'lineCount', header: 'Số người', width: 80 },
    { key: 'status', header: 'Trạng thái', width: 110, value: (f) => FUND_STATUS[f.status] },
    { key: 'source', header: 'Nguồn số liệu', width: 260 },
  ];
  return (
    <div>
      <PageHeader title="Lương năng suất cửa hàng" code="NSU13"
        subtitle="Quỹ năng suất = tỷ lệ % × phần doanh thu vượt chỉ tiêu (doanh thu tính tối đa trần % chỉ tiêu) × hệ số hao hụt × hệ số khách hàng bí mật; chỉ có quỹ khi đạt từ ngưỡng % chỉ tiêu. Chia theo hệ số chức danh × công thực tế; nhân viên cửa hàng khác hỗ trợ nhận phần theo giờ. Quỹ đã duyệt vào bảng lương tháng (NSU04) khi tính lại." />
      <ErrorBox error={list.error ? errorText(list.error) : null} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <div className="card">
        <ThanhDanhSach lamMoi={() => { void list.refetch(); }} bang={nb}
          chiNhanh={{ value: branches, onChange: setBranches }}
          trai={list.data && <span className="muted">Tổng quỹ: {money((list.data.items ?? []).filter((f) => f.status !== 'cancelled').reduce((a, f) => a + f.fund, 0))}</span>}
          them={can(P.nsLap) ? { chinh: { key: 'lap', label: 'Quỹ năng suất', onClick: () => { setNotice(null); setCreating(true); } }, luaChon: [] } : undefined}
          boLoc={bl.boLoc(<>
            <label>Kỳ <input className="input" type="month" value={bl.nhap.period} onChange={(e) => bl.dat('period', e.target.value)} title="Lọc theo kỳ lương" /></label>
            <label>Trạng thái <select className="input" value={bl.nhap.status} onChange={(e) => bl.dat('status', e.target.value as FundStatus | '')} title="Trạng thái quỹ">
              <option value="">— Tất cả —</option>
              {(Object.keys(FUND_STATUS) as FundStatus[]).map((k) => <option key={k} value={k}>{FUND_STATUS[k]}</option>)}
            </select></label>
          </>)}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={!sel} title={sel ? 'Mở quỹ năng suất đang chọn' : 'Chọn một dòng ở bảng'} onClick={() => sel && setOpen(sel.id)}>Xem</button>
          </> }} />
        <DataGrid<Fund> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={cols} rowKey={(f) => f.id} storageKey="nhan-su-nang-suat" exportName="nang-suat"
          emptyText="Chưa có quỹ năng suất." onRowDoubleClick={(f) => setOpen(f.id)} />
      </div>
      {creating && <NangSuatLapForm dm={dm.data} onClose={() => setCreating(false)} onCreated={(f) => { setCreating(false); setOpen(f.id); setNotice(`Đã lập quỹ năng suất ${f.period} · ${f.branchCode}`); }} />}
      {open && <NangSuatForm key={open} id={open} onClose={() => setOpen(null)} onChanged={(m) => setNotice(m)} />}
    </div>
  );
}
