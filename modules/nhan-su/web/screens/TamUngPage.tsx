/**
 * NSU15 Tạm ứng lương (PHASE-044 G07): danh sách phiếu tạm ứng theo kỳ × chi nhánh, lập tạm ứng nhiều người một lần, huỷ phiếu.
 * Tạm ứng ghi Nợ 334 của từng nhân viên ngay khi lập; bảng lương kỳ đó trừ khi tính. Trần, chặn nghỉ việc, kiểm số tài khoản do máy chủ kiểm
 * (form ChiLuongForm, chế độ tạm ứng).
 */
// [2026-12-16 09:59 AM khanhtd] PHASE-044 — G07 (S044-20): màn tạm ứng lương riêng trên menu (đóng góp)
// [2026-12-16 02:19 PM khanhtd] PHASE-044 — khuôn MH11 (BIZCITY-EXTENSION §3g): ThanhDanhSach thay FilterLayout + catalog-toolbar; Kỳ lương, Gồm phiếu đã huỷ vào Bộ lọc;
//   + Tạm ứng vào nút Thêm; Huỷ phiếu vào thanh "Đã chọn N" (useChonDong); bảng gọn (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, PageHeader, ThanhDanhSach, errorText, useApi, useBoLoc, useCan, useKhoaQuyen, useChonDong, useNutBang, useQuery, useQueryClient } from '@ketoan/ui-kit';
import { M, P, money, type Payment } from '../lib';
import { ChiLuongForm, type ChiMode } from './ChiLuongForm';
import { ViecCanLam } from './ViecCanLam';

const thisPeriod = () => new Date().toISOString().slice(0, 7);

export function TamUngPage() {
  const api = useApi();
  const can = useCan();
  const khoa = useKhoaQuyen(); // [2026-12-29 09:38 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút luôn hiện, thiếu quyền thì khoá kèm lý do (đóng góp)
  const qc = useQueryClient();
  const [branches, setBranches] = useState('');
  const [period, setPeriod] = useState(thisPeriod());
  const [all, setAll] = useState(false);
  const [mode, setMode] = useState<ChiMode | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const list = useQuery({
    queryKey: ['nhan-su', 'tam-ung', branches, period, all],
    queryFn: () => api.get<{ items: Payment[] }>(`${M}/chi-luong`, { kind: 'advance', period: period || undefined, branchCodes: branches || undefined, all: all ? 'true' : undefined }),
  });
  const rows = list.data?.items ?? [];
  const branch = branches.split(',').filter(Boolean);
  const nb = useNutBang();
  const ch = useChonDong(rows, (r) => r.id);
  const sel = ch.so === 1 ? ch.daChon[0]! : null;
  const bl = useBoLoc({ period, all }, (v) => { setPeriod(v.period); setAll(v.all); ch.boChon(); }, { period: thisPeriod(), all: false });

  function lap() {
    setNotice(null);
    if (branch.length !== 1) { setError('Chọn đúng một chi nhánh ở ô Chi nhánh để lập bảng tạm ứng'); return; }
    if (!period) { setError('Chọn kỳ lương ở Bộ lọc để lập bảng tạm ứng'); return; }
    setError(null);
    setMode({ kind: 'advance', branchCode: branch[0]!, period });
  }

  async function huy() {
    if (!sel) return;
    const reason = window.prompt(`Huỷ tạm ứng ${sel.docNo} của ${sel.employeeCode} (${money(sel.amount)})? Nhập lý do — bút toán sẽ bị đảo.`)?.trim();
    if (!reason) return;
    setError(null); setNotice(null);
    try {
      await api.post(`${M}/chi-luong/${sel.id}/huy`, { reason });
      setNotice(`Đã huỷ ${sel.docNo}`); ch.boChon();
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
    } catch (e) { setError(errorText(e)); }
  }

  return (
    <div>
      <PageHeader title="Tạm ứng lương" code="NSU15"
        subtitle="Tạm ứng giữa kỳ cho nhiều người một lần: không vượt công đã làm tới ngày chi × lương ngày (cần bảng công kỳ đó), không tạm ứng người đã có hồ sơ nghỉ việc duyệt. Chỉ lập khi bảng lương kỳ đó còn nháp." />
      {/* [2026-12-17 12:25 PM khanhtd] PHASE-044 — G14 / NT-NS-002: việc sắp hạn / quá hạn (đóng góp) */}
      <ViecCanLam kinds={['luong']} />
      <ErrorBox error={error ?? (list.error ? errorText(list.error) : null)} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <div className="card">
        <ThanhDanhSach lamMoi={() => void list.refetch()} bang={nb}
          chiNhanh={{ value: branches, onChange: setBranches }}
          them={{ quyen: P.chiLap, chinh: { key: 'tam-ung', label: '+ Tạm ứng', onClick: lap }, luaChon: [] }}
          boLoc={bl.boLoc(<>
            <label>Kỳ lương <input className="input" type="month" value={bl.nhap.period} onChange={(e) => bl.dat('period', e.target.value)} title="Kỳ lương sẽ trừ tạm ứng" /></label>
            <label><input type="checkbox" checked={bl.nhap.all} onChange={(e) => bl.dat('all', e.target.checked)} /> Gồm phiếu đã huỷ</label>
          </>)}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={(!sel || sel.status !== 'active') || !!khoa(P.chiHuy)} title={khoa(P.chiHuy) ?? "Huỷ phiếu đang chọn (đảo bút toán, giữ bản ghi)"} onClick={() => void huy()}>Huỷ phiếu</button>
          </> }} />
        <DataGrid<Payment> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} rowKey={(r) => r.id} storageKey="nhan-su-tam-ung" exportName="tam-ung-luong"
          emptyText="Chưa có phiếu tạm ứng trong kỳ."
          columns={[
            ch.cot,
            { key: 'docNo', header: 'Số phiếu', type: 'code', width: 150 },
            { key: 'payDate', header: 'Ngày chi', type: 'date', width: 100 },
            { key: 'employeeCode', header: 'Mã NV', type: 'code', width: 100 },
            { key: 'employeeName', header: 'Họ tên', width: 180 },
            { key: 'branchCode', header: 'Chi nhánh', type: 'code', width: 90 },
            { key: 'amount', header: 'Số tiền', type: 'money', sum: true, width: 120 },
            { key: 'method', header: 'Cách chi', width: 110, value: (r) => (r.method === 'cash' ? 'Tiền mặt' : 'Chuyển khoản') },
            { key: 'status', header: 'Trạng thái', width: 100, value: (r) => (r.status === 'active' ? 'Hiệu lực' : 'Đã huỷ') },
            { key: 'note', header: 'Ghi chú', width: 200 },
          ]} />
      </div>
      {mode && <ChiLuongForm mode={mode} onClose={() => setMode(null)} onDone={(m) => setNotice(m)} />}
    </div>
  );
}
