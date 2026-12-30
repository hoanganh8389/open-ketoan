/**
 * NSU10 Thưởng, lương tháng 13 (PHASE-044 B8, §10 bản mô tả nghiệp vụ): danh sách đợt thưởng, phiếu trích trước 335 và số dư theo năm.
 * Chi thưởng, nộp thuế của đợt đã ghi sổ làm ở NSU05 (chọn đợt trong danh sách bảng đã ghi sổ).
 */
// [2026-12-11 04:25 PM khanhtd] PHASE-044 — B8 (S044-10): màn đợt thưởng, trích trước (đóng góp)
import { useState } from 'react';
// [2026-12-16 02:19 PM khanhtd] PHASE-044 — khuôn MH11 (BIZCITY-EXTENSION §3g): ThanhDanhSach thay FilterLayout + catalog-toolbar; đợt thưởng: + Đợt thưởng vào Thêm, Xem trên thanh "Đã chọn N";
//   Trích trước có thanh riêng: Năm vào Bộ lọc, + Trích trước vào Thêm, Huỷ phiếu trên thanh "Đã chọn N" (bấm đúp vẫn huỷ); bảng gọn (đóng góp)
import { DataGrid, ErrorBox, PageHeader, ThanhDanhSach, errorText, useApi, useBoLoc, useCan, useKhoaQuyen, useChonDong, useNutBang, useQuery, useQueryClient, type GridColumn } from '@ketoan/ui-kit';
import { BONUS_KIND, M, P, RUN_STATUS, money, type Accrual, type BonusRun, type DanhMuc, type Run } from '../lib';
import { ThuongForm, ThuongLapForm } from './ThuongForm';
import { TrichTruocForm } from './TrichTruocForm';

export function ThuongPage() {
  const api = useApi();
  const can = useCan();
  const khoa = useKhoaQuyen(); // [2026-12-29 09:38 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút luôn hiện, thiếu quyền thì khoá kèm lý do (đóng góp)
  const qc = useQueryClient();
  const dm = useQuery({ queryKey: ['nhan-su', 'danh-muc'], queryFn: () => api.get<DanhMuc>(`${M}/danh-muc`) });
  const [year, setYear] = useState(() => Number((dm.data?.today ?? new Date().toISOString()).slice(0, 4)));
  const [namMacDinh] = useState(year);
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
  const runRows = runs.data?.items ?? [];
  const accRows = accr.data?.items ?? [];
  const nb = useNutBang();
  const nbTt = useNutBang();
  const ch = useChonDong(runRows, (r) => r.id);
  const chTt = useChonDong(accRows, (a) => a.id);
  const sel = ch.so === 1 ? ch.daChon[0]! : null;
  const selTt = chTt.so === 1 ? chTt.daChon[0]! : null;
  const bl = useBoLoc({ year }, (v) => { setYear(v.year); chTt.boChon(); }, { year: namMacDinh });
  async function cancelAccrual(a: Accrual) {
    const reason = window.prompt(`Lý do huỷ phiếu trích trước ${a.docNo} (đảo bút toán)?`);
    if (!reason?.trim()) return;
    setError(null);
    try {
      await api.post<Accrual>(`${M}/trich-truoc/${a.id}/huy`, { reason: reason.trim() });
      await qc.invalidateQueries({ queryKey: ['nhan-su', 'trich-truoc'] });
      setNotice(`Đã huỷ phiếu trích trước ${a.docNo}`);
      chTt.boChon();
    } catch (e) { setError(errorText(e)); }
  }
  const cols: GridColumn<Run>[] = [
    ch.cot,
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
    chTt.cot,
    { key: 'period', header: 'Kỳ', type: 'code', width: 80 },
    { key: 'branchCode', header: 'CN', type: 'code', width: 70 },
    { key: 'bonusKind', header: 'Loại', width: 120, value: (a) => BONUS_KIND[a.bonusKind] },
    { key: 'amount', header: 'Số trích', type: 'money', width: 110, value: (a) => a.amount },
    { key: 'docNo', header: 'Chứng từ', type: 'code', width: 160 },
    { key: 'basis', header: 'Cách tính', width: 200 },
    { key: 'status', header: 'Trạng thái', width: 160, value: (a) => (a.status === 'active' ? 'Hiệu lực' : `Đã huỷ${a.cancelledReason ? `: ${a.cancelledReason}` : ''}`) },
  ];
  const active = accRows.filter((a) => a.status === 'active');
  const sum = (k: Accrual['bonusKind']) => active.filter((a) => a.bonusKind === k).reduce((s, a) => s + a.amount, 0);
  return (
    <div>
      <PageHeader title="Thưởng, lương tháng 13" code="NSU10"
        subtitle="Mọi khoản thưởng tính bằng đợt thưởng có căn cứ. Thuế TNCN tính trên tổng thu nhập của tháng chi (lương + thưởng), trừ số đã khấu trừ; năm loại thưởng không tính thuế theo xác nhận của kế toán trưởng. Thưởng không đóng BHXH. Trích trước lương 13 / thưởng Tết hằng tháng, hoàn nhập khi ghi sổ đợt thưởng. Chi thưởng, nộp thuế ở NSU05." />
      <ErrorBox error={runs.error ? errorText(runs.error) : accr.error ? errorText(accr.error) : error} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <div className="card">
        <ThanhDanhSach lamMoi={() => { void runs.refetch(); void accr.refetch(); }} bang={nb}
          chiNhanh={{ value: branches, onChange: setBranches }}
          them={{ quyen: P.thLap, chinh: { key: 'dot', label: 'Đợt thưởng', onClick: () => { setNotice(null); setCreating(true); } }, luaChon: [] }}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={!sel} title={sel ? 'Mở đợt thưởng đang chọn' : 'Chọn một dòng ở bảng'} onClick={() => sel && setOpen(sel.id)}>Xem</button>
          </> }} />
        <DataGrid<Run> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={runRows} columns={cols} rowKey={(r) => r.id} storageKey="nhan-su-thuong" exportName="dot-thuong"
          emptyText="Chưa có đợt thưởng." onRowDoubleClick={(r) => setOpen(r.id)} />
      </div>
      <div className="card" style={{ marginTop: 12 }}>
        <div className="card-body" style={{ paddingBottom: 0 }}><b>Trích trước năm {year}</b> <span className="muted">Lương 13: {money(sum('13th'))} đ · Thưởng Tết: {money(sum('tet'))} đ (phiếu còn hiệu lực)</span></div>
        <ThanhDanhSach thayDauTrang={false} lamMoi={() => void accr.refetch()} bang={nbTt}
          them={{ quyen: P.thLap, chinh: { key: 'trich', label: 'Trích trước', onClick: () => { setNotice(null); setAccruing(true); } }, luaChon: [] }}
          boLoc={bl.boLoc(
            <label>Năm trích trước <input className="input" type="number" min={2000} max={2100} value={bl.nhap.year} onChange={(e) => bl.dat('year', Number(e.target.value))} title="Năm của phiếu trích trước" style={{ width: 90 }} /></label>,
          )}
          chon={{ so: chTt.so, boChon: chTt.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={(selTt?.status !== 'active') || !!khoa(P.thDuyet)} title={khoa(P.thDuyet) ?? "Huỷ phiếu trích trước còn hiệu lực (đảo bút toán)"} onClick={() => selTt && void cancelAccrual(selTt)}>Huỷ phiếu</button>
          </> }} />
        <DataGrid<Accrual> gon exportRef={nbTt.xuat} columnsRef={nbTt.cot} rows={accRows} columns={accCols} rowKey={(a) => a.id} storageKey="nhan-su-trich-truoc" exportName={`trich-truoc-${year}`}
          emptyText="Chưa có phiếu trích trước." onRowDoubleClick={(a) => { if (a.status === 'active' && can(P.thDuyet)) void cancelAccrual(a); }} />
        {can(P.thDuyet) && <div className="card-body muted">Bấm đúp phiếu còn hiệu lực để huỷ (đảo bút toán).</div>}
      </div>
      {creating && <ThuongLapForm dm={dm.data} onClose={() => setCreating(false)} onCreated={(r: BonusRun) => { setCreating(false); setOpen(r.id); setNotice(`Đã lập đợt "${r.title}"`); }} />}
      {open && <ThuongForm key={open} id={open} onClose={() => setOpen(null)} onChanged={(m) => setNotice(m)} />}
      {accruing && <TrichTruocForm dm={dm.data} onClose={() => setAccruing(false)} onDone={(m) => setNotice(m)} />}
    </div>
  );
}
