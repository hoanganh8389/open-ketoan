/**
 * NSU10 Thưởng, lương tháng 13 (PHASE-044 B8, §10 bản mô tả nghiệp vụ): danh sách đợt thưởng, phiếu trích trước 335 và số dư theo năm.
 * Chi thưởng, nộp thuế của đợt đã ghi sổ làm ở NSU05 (chọn đợt trong danh sách bảng đã ghi sổ).
 */
// [2026-12-11 04:25 PM khanhtd] PHASE-044 — B8 (S044-10): màn đợt thưởng, trích trước (đóng góp)
import { useState } from 'react';
import { BranchCheckList, DataGrid, ErrorBox, FilterLayout, PageHeader, errorText, useApi, useCan, useQuery, useQueryClient, type GridColumn } from '@ketoan/ui-kit';
import { BONUS_KIND, M, P, RUN_STATUS, money, type Accrual, type BonusRun, type DanhMuc, type Run } from '../lib';
import { ThuongForm, ThuongLapForm } from './ThuongForm';
import { TrichTruocForm } from './TrichTruocForm';

export function ThuongPage() {
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const dm = useQuery({ queryKey: ['nhan-su', 'danh-muc'], queryFn: () => api.get<DanhMuc>(`${M}/danh-muc`) });
  const [year, setYear] = useState(() => Number((dm.data?.today ?? new Date().toISOString()).slice(0, 4)));
  const [branches, setBranches] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [accruing, setAccruing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runs = useQuery({ queryKey: ['nhan-su', 'thuong', branches], queryFn: () => api.get<{ items: Run[] }>(`${M}/thuong`, { branchCodes: branches || undefined }) });
  const accr = useQuery({
    queryKey: ['nhan-su', 'trich-truoc', year, branches],
    queryFn: () => api.get<{ items: Accrual[] }>(`${M}/trich-truoc`, { year, branchCodes: branches || undefined, all: 'true' }),
  });
  async function cancelAccrual(a: Accrual) {
    const reason = window.prompt(`Lý do huỷ phiếu trích trước ${a.docNo} (đảo bút toán)?`);
    if (!reason?.trim()) return;
    setError(null);
    try {
      await api.post<Accrual>(`${M}/trich-truoc/${a.id}/huy`, { reason: reason.trim() });
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'trich-truoc'] });
      setNotice(`Đã huỷ phiếu trích trước ${a.docNo}`);
    } catch (e) { setError(errorText(e)); }
  }
  const cols: GridColumn<Run>[] = [
    { key: 'period', header: 'Kỳ chi', type: 'code', width: 80 },
    { key: 'branchCode', header: 'CN', type: 'code', width: 70 },
    { key: 'bonusKind', header: 'Loại', width: 120, value: (r) => BONUS_KIND[r.bonusKind ?? 'other'] },
    { key: 'title', header: 'Tên đợt', width: 220, value: (r) => r.title ?? '' },
    { key: 'count', header: 'Số người', width: 75, value: (r) => String((r.totals as { count?: number }).count ?? 0) },
    { key: 'gross', header: 'Tổng thưởng', type: 'money', width: 120, value: (r) => (r.totals as { gross?: number }).gross ?? 0 },
    { key: 'pit', header: 'Thuế TNCN', type: 'money', width: 110, value: (r) => (r.totals as { pit?: number }).pit ?? 0 },
    { key: 'releaseAmount', header: <span title="Số đã trích trước được hoàn nhập khi ghi sổ">Hoàn nhập 335</span>, type: 'money', width: 110, value: (r) => r.releaseAmount ?? 0 },
    { key: 'status', header: 'Trạng thái', width: 110, value: (r) => RUN_STATUS[r.status] },
  ];
  const accCols: GridColumn<Accrual>[] = [
    { key: 'period', header: 'Kỳ', type: 'code', width: 80 },
    { key: 'branchCode', header: 'CN', type: 'code', width: 70 },
    { key: 'bonusKind', header: 'Loại', width: 120, value: (a) => BONUS_KIND[a.bonusKind] },
    { key: 'amount', header: 'Số trích', type: 'money', width: 110, value: (a) => a.amount },
    { key: 'docNo', header: 'Chứng từ', type: 'code', width: 160 },
    { key: 'basis', header: 'Cách tính', width: 200 },
    { key: 'status', header: 'Trạng thái', width: 160, value: (a) => (a.status === 'active' ? 'Hiệu lực' : `Đã huỷ${a.cancelledReason ? `: ${a.cancelledReason}` : ''}`) },
  ];
  const active = (accr.data?.items ?? []).filter((a) => a.status === 'active');
  const sum = (k: Accrual['bonusKind']) => active.filter((a) => a.bonusKind === k).reduce((s, a) => s + a.amount, 0);
  return (
    <div>
      <PageHeader title="Thưởng, lương tháng 13" code="NSU10"
        subtitle="Mọi khoản thưởng tính bằng đợt thưởng có căn cứ. Thuế TNCN tính trên tổng thu nhập của tháng chi (lương + thưởng), trừ số đã khấu trừ; năm loại thưởng không tính thuế theo xác nhận của kế toán trưởng. Thưởng không đóng BHXH. Trích trước lương 13 / thưởng Tết hằng tháng, hoàn nhập khi ghi sổ đợt thưởng. Chi thưởng, nộp thuế ở NSU05." />
      <ErrorBox error={runs.error ? errorText(runs.error) : accr.error ? errorText(accr.error) : error} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <FilterLayout onSearch={() => { void runs.refetch(); void accr.refetch(); }} filters={<>
        <BranchCheckList value={branches} onChange={setBranches} />
        <label>Năm trích trước <input className="input" type="number" min={2000} max={2100} value={year} onChange={(e) => setYear(Number(e.target.value))} title="Năm của phiếu trích trước" style={{ width: 90 }} /></label>
      </>}>
        <div className="card">
          <div className="catalog-toolbar">
            {can(P.thLap) && <button type="button" className="btn btn-sm btn-primary" title="Lập đợt thưởng nháp" onClick={() => { setNotice(null); setCreating(true); }}>+ Đợt thưởng</button>}
            <button type="button" className="btn btn-sm btn-nap" title="Nạp lại" onClick={() => { void runs.refetch(); void accr.refetch(); }}>⟳ Nạp</button>
          </div>
          <DataGrid<Run> rows={runs.data?.items ?? []} columns={cols} rowKey={(r) => r.id} storageKey="nhan-su-thuong" exportName="dot-thuong"
            emptyText="Chưa có đợt thưởng." onRowClick={(r) => setOpen(r.id)} onRowDoubleClick={(r) => setOpen(r.id)} />
        </div>
        <div className="card">
          <div className="catalog-toolbar">
            <b>Trích trước năm {year}</b>
            <span className="muted">Lương 13: {money(sum('13th'))} đ · Thưởng Tết: {money(sum('tet'))} đ (phiếu còn hiệu lực)</span>
            {can(P.thLap) && <button type="button" className="btn btn-sm" title="Lập phiếu trích trước một kỳ (ghi sổ ngay)" onClick={() => { setNotice(null); setAccruing(true); }}>+ Trích trước</button>}
          </div>
          <DataGrid<Accrual> rows={accr.data?.items ?? []} columns={accCols} rowKey={(a) => a.id} storageKey="nhan-su-trich-truoc" exportName={`trich-truoc-${year}`}
            emptyText="Chưa có phiếu trích trước." onRowDoubleClick={(a) => { if (a.status === 'active' && can(P.thDuyet)) void cancelAccrual(a); }} />
          {can(P.thDuyet) && <div className="muted">Bấm đúp phiếu còn hiệu lực để huỷ (đảo bút toán).</div>}
        </div>
      </FilterLayout>
      {creating && <ThuongLapForm dm={dm.data} onClose={() => setCreating(false)} onCreated={(r: BonusRun) => { setCreating(false); setOpen(r.id); setNotice(`Đã lập đợt "${r.title}"`); }} />}
      {open && <ThuongForm key={open} id={open} onClose={() => setOpen(null)} onChanged={(m) => setNotice(m)} />}
      {accruing && <TrichTruocForm dm={dm.data} onClose={() => setAccruing(false)} onDone={(m) => setNotice(m)} />}
    </div>
  );
}
