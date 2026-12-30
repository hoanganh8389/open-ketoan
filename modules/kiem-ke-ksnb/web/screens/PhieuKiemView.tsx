/**
 * KSNB01 · tab Phiếu kiểm kê (NT-KHO-020): kiểm soát nội bộ xem lại mọi phiếu cửa hàng đã đếm trong kỳ, theo phiếu hoặc từng dòng đếm (ai đếm, lúc nào,
 * thiết bị, tồn sổ, chênh lệch, hàng ngoài danh sách). Chỉ xem. Nhấp đúp mở phiếu (ảnh, nhật ký); người không có quyền xem nhiệm vụ mở KSNB04.
 * Phiếu người xem còn đang đếm không có số (BR-01).
 */
// [2026-12-30 02:37 PM kiennt] NT-KHO-020 — tab Phiếu kiểm kê (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, ThanhDanhSach, errorText, useApi, useCan, useNutBang, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { KIND, M, P, TASK, countersText, qtyText, type CountedLine, type TaskItem } from '../lib';
import { useBranchCodes } from '../useBranchCodes';
import { DoiChieuView } from './DoiChieuView';
import type { Nav } from './KpiGrid';

type Resp = { tasks: TaskItem[]; lines: CountedLine[]; truncated: boolean; limit: number; hidden: number };
type Ky = { from: string; to: string; onChange: (from: string, to: string) => void };

/** Kết luận của một dòng đếm. */
export const lineState = (l: Pick<CountedLine, 'outside' | 'notFound' | 'diff' | 'c2'>) =>
  (l.outside ? 'Ngoài danh sách' : l.notFound && l.c2 == null ? 'Không tìm thấy hàng' : !l.diff ? 'Khớp' : l.diff < 0 ? 'Thiếu' : 'Thừa');

const taskCols: GridColumn<TaskItem>[] = [
  { key: 'code', header: 'Mã phiếu', type: 'code', width: 170 },
  { key: 'countDate', header: 'Ngày kiểm', type: 'date', width: 95 },
  { key: 'branchCode', header: 'Cửa hàng', type: 'code', width: 90 },
  { key: 'warehouseCode', header: 'Phân kho', type: 'code', width: 90 },
  { key: 'kind', header: 'Loại', width: 95, value: (r) => KIND[r.kind] },
  { key: 'status', header: 'Trạng thái', width: 130, value: (r) => TASK[r.status] },
  { key: 'counters', header: 'Người đếm', width: 200, value: (r) => countersText(r) + (r.counter2 ? ` · lần hai: ${r.counter2.name}` : '') },
  { key: 'progress', header: 'Đã đếm', width: 85, title: 'SKU đã có số đếm / tổng SKU', value: (r) => `${r.counted}/${r.total}` },
  { key: 'over', header: 'Vượt ngưỡng', type: 'number', width: 95 },
  { key: 'diff', header: 'Dòng lệch', type: 'number', width: 85 },
  { key: 'diffValue', header: 'Giá trị lệch', type: 'money', width: 120, sum: true },
  { key: 'submittedAt', header: 'Nộp lúc', type: 'datetime', width: 130 },
  { key: 'proposal', header: 'Biên bản KHO02', type: 'code', width: 120, value: (r) => r.proposal?.docNo ?? '' },
  { key: 'note', header: 'Ghi chú', width: 160 },
];
const lineCols: GridColumn<CountedLine>[] = [
  { key: 'taskCode', header: 'Mã phiếu', type: 'code', width: 165 },
  { key: 'countDate', header: 'Ngày kiểm', type: 'date', width: 95 },
  { key: 'branchCode', header: 'Cửa hàng', type: 'code', width: 85 },
  { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 },
  { key: 'name', header: 'Tên hàng', width: 210 },
  { key: 'unit', header: 'ĐVT', width: 55 },
  { key: 'book', header: 'Tồn sổ', type: 'qty', width: 80 },
  { key: 'c1', header: 'Đếm lần 1', type: 'qty', width: 85 },
  { key: 'c2', header: 'Đếm lần 2', type: 'qty', width: 85 },
  { key: 'diff', header: 'Chênh lệch', type: 'qty', width: 90, value: (l) => l.diff, render: (l) => (l.diff == null ? '' : <span className={l.diff < 0 ? 'text-danger' : ''}>{l.diff > 0 ? '+' : ''}{qtyText(l.diff)}</span>) },
  { key: 'diffValue', header: 'Giá trị lệch', type: 'money', width: 115, sum: true },
  { key: 'state', header: 'Kết luận', width: 125, value: lineState },
  { key: 'c1By', header: 'Người đếm', width: 140 },
  { key: 'c1At', header: 'Đếm lúc', type: 'datetime', width: 130 },
  { key: 'c1Device', header: 'Thiết bị', width: 90 },
  { key: 'c2By', header: 'Người đếm lần hai', width: 140 },
  { key: 'c2At', header: 'Lần hai lúc', type: 'datetime', width: 130, hidden: true },
  { key: 'c2Device', header: 'Thiết bị lần hai', width: 110, hidden: true },
  { key: 'photos', header: 'Ảnh', type: 'number', width: 55, value: (l) => l.photos || null },
  { key: 'status', header: 'Trạng thái phiếu', width: 125, value: (l) => TASK[l.status] },
  { key: 'warehouseCode', header: 'Phân kho', type: 'code', width: 90, hidden: true },
  { key: 'note', header: 'Ghi chú', width: 160 },
];

export function PhieuKiemView({ ky, go }: { ky: Ky; go: (n: Nav) => void }) {
  const api = useApi();
  const can = useCan();
  const [branches, setBranches] = useState('');
  const [mode, setMode] = useState<'phieu' | 'dong'>('phieu');
  const [view, setView] = useState<{ code: string; branch: string } | null>(null);
  const nb = useNutBang();
  const { ready, branchCodes } = useBranchCodes(P.ksnbXem, branches);
  const q = useQuery({ queryKey: ['ksnb', 'phieu-dem', ky.from, ky.to, branchCodes], enabled: ready, queryFn: () => api.get<Resp>(`${M}/ksnb/phieu-dem`, { from: ky.from, to: ky.to, branchCodes }) });
  const d = q.data;
  const mo = (code: string, branch: string) => (can(P.kkXem) ? setView({ code, branch }) : go({ v: 'chung-tu', ref: `KK:${code}`, branch }));
  const empty = q.isLoading || !ready ? 'Đang tải…' : 'Không có phiếu kiểm kê trong kỳ.';
  return (
    <>
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {d?.truncated && <div className="alert alert-warn" role="status">Kỳ này quá nhiều dữ liệu nên bảng chưa đủ (tối đa {qtyText(d.limit)} dòng đếm, phiếu mới nhất trước). Thu hẹp kỳ hoặc chọn cửa hàng để xem và xuất đủ.</div>}
      {!!d?.hidden && <div className="alert alert-info" role="status">{d.hidden} phiếu bạn đang đếm chưa hiện số đếm. Nộp kết quả xong sẽ xem được.</div>}
      <div className="card">
        <ThanhDanhSach huongDan="kiem-ke-ksnb" lamMoi={() => void q.refetch()} bang={nb} ky={ky} chiNhanh={{ value: branches, onChange: setBranches }} />
        <div className="tabs" role="tablist" style={{ margin: '8px 0' }}>
          <button type="button" role="tab" aria-selected={mode === 'phieu'} className={`tab${mode === 'phieu' ? ' active' : ''}`} onClick={() => setMode('phieu')}>Theo phiếu ({d?.tasks.length ?? 0})</button>
          <button type="button" role="tab" aria-selected={mode === 'dong'} className={`tab${mode === 'dong' ? ' active' : ''}`} onClick={() => setMode('dong')}>Từng dòng đếm ({d?.lines.length ?? 0})</button>
        </div>
        {mode === 'phieu'
          ? <DataGrid<TaskItem> key="phieu" gon exportRef={nb.xuat} columnsRef={nb.cot} rows={d?.tasks ?? []} columns={taskCols} rowKey={(r) => r.code} storageKey="ksnb-phieu-kiem" exportName="ksnb-phieu-kiem-ke"
              emptyText={empty} onRowDoubleClick={(r) => mo(r.code, r.branchCode)} note="Nhấp đúp một phiếu để xem số đếm, ảnh và nhật ký." />
          : <DataGrid<CountedLine> key="dong" gon exportRef={nb.xuat} columnsRef={nb.cot} rows={d?.lines ?? []} columns={lineCols} rowKey={(_l, i) => String(i)} storageKey="ksnb-dong-dem" exportName="ksnb-dong-dem"
              emptyText={empty} onRowDoubleClick={(l) => mo(l.taskCode, l.branchCode)} note="Nhấp đúp một dòng để mở phiếu của dòng đó." />}
      </div>
      {view && <DoiChieuView code={view.code} branchCode={view.branch} onClose={() => setView(null)} />}
    </>
  );
}
