// [2026-11-12 03:30 PM kiennt] NT-KHO-002 — màn danh sách biên bản kiểm kê kho (KHO02)
/**
 * Kiểm kê kho (KHO02) — danh sách biên bản kiểm kê; mở biên bản để nhập số kiểm kê, ghi nhận chênh lệch, xác minh, quyết định.
 * API: /api/v1/kho/kiem-ke. + Thêm: chi nhánh đang làm việc điền sẵn, ngày hôm nay.
 */
// [2026-12-08 kiennt] NT-KHO-009 — thanh nút một hàng (ThanhDanhSach): Chi nhánh · Kỳ · chip Trạng thái ‖ Thêm · Làm mới · Xuất Excel · In · Thiết lập cột · Hướng dẫn;
//   bảng gọn có cột Chức năng (Xem / Sửa); bỏ khung lọc trái, ô tìm chung, nút Mở, dòng "Đang chọn" (đóng góp)
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { errorText } from '@/lib/api';
import { today } from '@/lib/format';
import { workBranch } from '@/lib/workBranch';
import { PageHeader } from '@/components/PageHeader';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ErrorBox, Loading } from '@/components/ui';
import { ThanhDanhSach } from '@/components/khung/ThanhDanhSach';
// [2026-12-15 08:00 AM Võ Hoàng] PHASE-047 — S047-37: khuôn MH11 §3g: chip Trạng thái → Bộ lọc; cột tích + Sửa / Xem → thanh "Đã chọn N" (đóng góp)
import { useBoLoc } from '@/components/khung/LocGon';
import { useChonDong } from '@/components/khung/ChonDong';
import { useNutBang } from '@/components/khung/HopThoaiChung';
import { ChucNangDong } from '@/components/khung/NutMenu';
import { STATUS_CLASS, kkApi, type KkDoc, type KkStatus } from './api';
import { BienBanKiemKe } from './BienBanKiemKe';
import './kiem-ke.css';
import { useScreenActions } from '@/lib/screenActions';

const monthStart = () => `${today().slice(0, 8)}01`;
const emptyDoc = (): KkDoc => ({
  id: '', docNo: '', countDate: today(), branchCode: workBranch.get() || '', warehouseCode: '', quarantineWarehouse: '', purpose: '', conclusion: '',
  members: [], lines: [], status: 'draft', causes: [], verifyNote: '', decisionNo: '', decisionDate: null, decisionSigner: '', decisionReasons: {},
});
const TRANG_THAI: [KkStatus, string][] = [['draft', 'Nháp'], ['recorded', 'Đã ghi nhận chênh lệch'], ['verified', 'Đã xác minh'], ['settled', 'Đã xử lý']];

export function KiemKePage() {
  const tt = useScreenActions('kho.kiem-ke'); // [2026-11-13 05:30 PM kiennt] PHAN-QUYEN — bản thử: nút Thêm theo thao tác màn KHO02 (đóng góp)
  const qc = useQueryClient();
  const [f, setF] = useState({ from: monthStart(), to: today(), branchCodes: '' });
  const [trangThai, setTrangThai] = useState<'' | KkStatus>('');
  const [editing, setEditing] = useState<KkDoc | null>(null);
  const [formKey, setFormKey] = useState(0);
  const nb = useNutBang();
  const q = useQuery({ queryKey: ['kho-kiem-ke', { from: f.from, to: f.to }], queryFn: () => kkApi.list({ from: f.from, to: f.to }) });
  const open = async (row: KkDoc) => { setEditing(await kkApi.get(row.id)); setFormKey((k) => k + 1); };
  // [2026-12-08 kiennt] NT-KHO-009 — mở thẳng biên bản từ liên kết ?mo=<id> (vd chứng từ nguồn của phiếu nhập / xuất kho) (đóng góp)
  const [sp] = useSearchParams();
  const [loiMo, setLoiMo] = useState<string | null>(null);
  const daMo = useRef('');
  useEffect(() => {
    const id = sp.get('mo');
    if (!id || daMo.current === id) return;
    daMo.current = id;
    void kkApi.get(id).then((d) => { setEditing(d); setFormKey((k) => k + 1); }).catch((e) => setLoiMo(`Không mở được biên bản kiểm kê: ${errorText(e)}`));
  }, [sp]);
  const cn = f.branchCodes && f.branchCodes !== '-' ? new Set(f.branchCodes.split(',')) : null;
  const theoCn = (q.data ?? []).filter((r) => (f.branchCodes === '-' ? false : !cn || cn.has(r.branchCode)));
  const rows = trangThai ? theoCn.filter((r) => r.status === trangThai) : theoCn;
  // [2026-12-15 08:00 AM Võ Hoàng] PHASE-047 — S047-37: Trạng thái trong ngăn Bộ lọc; ô tích chọn dòng (đóng góp)
  const bl = useBoLoc<{ trangThai: '' | KkStatus }>({ trangThai }, (v) => setTrangThai(v.trangThai), { trangThai: '' });
  const ch = useChonDong(rows, (r) => r.id);
  const mot = ch.so === 1 ? ch.daChon[0] : undefined;
  const cols: Column<KkDoc>[] = [
    { key: 'countDate', header: 'Ngày kiểm kê', type: 'date', width: 100 },
    { key: 'docNo', header: 'Số chứng từ', type: 'code', width: 115 },
    { key: 'branchCode', header: 'Chi nhánh', type: 'code', width: 100 },
    { key: 'warehouseCode', header: 'Kho kiểm', type: 'code', width: 95 },
    { key: 'lineCount', header: 'Số dòng', type: 'number', width: 70 },
    { key: 'shortage', header: 'Thiếu', title: 'Tổng số lượng thiếu (sổ > kiểm kê)', type: 'number', width: 85, sum: true, value: (r) => r.totals?.shortage ?? 0 },
    { key: 'surplus', header: 'Thừa', title: 'Tổng số lượng thừa (kiểm kê > sổ)', type: 'number', width: 85, sum: true, value: (r) => r.totals?.surplus ?? 0 },
    { key: 'poor', header: 'Không đủ chất lượng', title: 'Số lượng kém / mất phẩm chất chuyển kho cách ly', type: 'number', width: 95, sum: true, value: (r) => r.totals?.poorQty ?? 0 },
    { key: 'status', header: 'Trạng thái', width: 160, value: (r) => r.statusText ?? '', render: (r) => <span className={`badge ${STATUS_CLASS[r.status]}`}>{r.statusText}</span> },
    { key: 'decisionNo', header: 'Số quyết định', type: 'code', width: 110 },
    { key: 'purpose', header: 'Mục đích', width: 220 },
    { key: 'createdBy', header: 'Người lập', width: 120, hidden: true },
    { key: 'action', header: 'Chức năng', width: 80, ghim: 'phai', noFilter: true, noSort: true, noExport: true, value: () => '', render: (r) => <ChucNangDong chinh={r.status === 'draft' && tt.update ? 'Sửa' : 'Xem'} onChinh={() => void open(r)} /> },
  ];
  return (
    <>
      <PageHeader title="Kiểm kê kho" code="KHO02" helpKey="kiem-ke-kho" />
      <div className="card">
        <ThanhDanhSach huongDan="kiem-ke-kho" lamMoi={() => void q.refetch()} bang={nb}
          chiNhanh={{ value: f.branchCodes, onChange: (branchCodes) => setF((o) => ({ ...o, branchCodes })) }}
          ky={{ from: f.from, to: f.to, onChange: (from, to) => setF((o) => ({ ...o, from, to })) }}
          /* [2026-12-15 08:00 AM Võ Hoàng] PHASE-047 — S047-37: chip Trạng thái → Bộ lọc; Sửa / Xem biên bản chọn → thanh Đã chọn (đóng góp) */
          them={tt.create ? { chinh: { key: 'moi', label: 'Biên bản kiểm kê', onClick: () => { setEditing(emptyDoc()); setFormKey((k) => k + 1); } }, luaChon: [] } : undefined}
          boLoc={bl.boLoc(<div className="field"><label>Trạng thái</label>
            <select className="select input" value={bl.nhap.trangThai} onChange={(e) => bl.dat('trangThai', e.target.value as '' | KkStatus)}>
              <option value="">Tất cả ({theoCn.length})</option>
              {TRANG_THAI.map(([k, ten]) => <option key={k} value={k}>{theoCn.find((r) => r.status === k)?.statusText ?? ten} ({theoCn.filter((r) => r.status === k).length})</option>)}
            </select></div>)}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac:
            <button type="button" className="btn btn-sm" disabled={!mot} title={mot ? undefined : 'Chọn đúng một biên bản'} onClick={() => mot && void open(mot)}>{mot?.status === 'draft' && tt.update ? 'Sửa' : 'Xem'}</button> }} />
        <ErrorBox error={q.error ? errorText(q.error) : loiMo} />
        {q.isLoading ? <Loading /> : (
          <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="kho02-kiem-ke-v2" exportName={`kiem-ke-${f.from}-${f.to}`}
            rows={rows} rowKey={(r) => r.id} onRowDoubleClick={(r) => void open(r)} emptyText="Chưa có biên bản kiểm kê trong khoảng này" columns={[ch.cot, ...cols]} />
        )}
      </div>
      {editing && <BienBanKiemKe key={formKey} value={editing} onClose={() => setEditing(null)} onChanged={() => void qc.invalidateQueries({ queryKey: ['kho-kiem-ke'] })} />}
    </>
  );
}
