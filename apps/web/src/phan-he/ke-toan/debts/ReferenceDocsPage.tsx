/**
 * Chứng từ nguồn (CN06): đơn đặt hàng, báo giá, phiếu nhập / xuất… do hệ thống mua hàng, bán hàng gửi sang.
 * Chỉ để tham chiếu: kế toán chọn một chứng từ nguồn khi lập phiếu đặt cọc, ghi tăng / giảm công nợ
 * (ReferencePicker) để điền sẵn đối tượng, số tiền, hạn thanh toán. Không ghi sổ.
 */
import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { REFERENCE_DOC_KINDS } from '@ketoan/contracts';
import { api, errorText, ALL_ROWS } from '@/lib/api';
import { date, money } from '@/lib/format';
import { useQuyenMan } from '@/lib/auth';
import { PageHeader } from '@/components/PageHeader';
import { Empty, ErrorBox, Loading, Modal } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
import { PartnerPicker } from '@/components/pickers';
import { DocumentDetail } from '../../../features/documents/DocumentDetail';
// [2026-12-15 11:17 AM Võ Hoàng] PHASE-047 — S047-40: khuôn MH11 (§3g) cho CN06 — ThanhDanhSach: Làm mới · Xuất · In · Bộ lọc (Loại, Trạng thái, Đối tượng, Tìm) · Cột · Hướng dẫn;
//   Đóng / Mở lại thành việc trên dòng đã tích (useChonDong) (đóng góp)
import { BangNho, ThanhDanhSach, useBoLoc, useChonDong, useNutBang } from '@/components/khung';

export interface ReferenceDoc {
  id: string; kind: string; kindLabel: string; docKey: string; docNo: string; docDate: string; partnerCode: string; partnerName: string; branchCode: string;
  total: number; dueDate: string | null; description: string; sourceSystem: string; status: 'open' | 'used' | 'closed'; usedDocumentId: string | null; usedDocNo: string | null;
}
const STATUS: Record<string, string> = { open: 'Chưa dùng', used: 'Đã lập phiếu', closed: 'Đã đóng' };

function useReferenceDocs(params: Record<string, string | number | undefined>) {
  return useQuery({ queryKey: ['reference-documents', params], queryFn: () => api.getPage<ReferenceDoc[]>('/api/v1/reference-documents', params), placeholderData: keepPreviousData });
}

export function ReferenceDocsPage() {
  const { co } = useQuyenMan('ke-toan.cn-cong-no-chung-tu-nguon');
  const qc = useQueryClient();
  const [f, setF] = useState({ kind: '', status: 'open', partnerCode: '', search: '', page: 1 });
  const [docId, setDocId] = useState<string | null>(null);
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch, page: patch.page ?? 1 }));
  const q = useReferenceDocs({ ...Object.fromEntries(Object.entries(f).filter(([, v]) => v !== '')), pageSize: ALL_ROWS });
  const mark = useMutation({ mutationFn: (a: { id: string; status: string }) => api.patch(`/api/v1/reference-documents/${a.id}`, { status: a.status }), onSuccess: () => void qc.invalidateQueries({ queryKey: ['reference-documents'] }) });
  const nb = useNutBang();
  const rows = q.data?.data ?? [];
  const ch = useChonDong(rows, (r) => r.id);
  const bl = useBoLoc({ kind: f.kind, status: f.status, partnerCode: f.partnerCode, search: f.search }, (v) => set(v), { kind: '', status: 'open', partnerCode: '', search: '' });
  const dong = ch.daChon.filter((r) => r.status === 'open');
  const moLai = ch.daChon.filter((r) => r.status !== 'open');
  const danhDau = (ds: ReferenceDoc[], status: string) => { for (const r of ds) mark.mutate({ id: r.id, status }); ch.boChon(); };
  return (
    <>
      <PageHeader title="Chứng từ nguồn" code="CN06" subtitle="Đơn đặt hàng, báo giá, phiếu nhập / xuất nhận từ hệ thống mua hàng, bán hàng; dùng để lập phiếu công nợ, không ghi sổ" helpKey="phieu-cong-no" />
      <div className="card">
        <ThanhDanhSach huongDan="phieu-cong-no" bang={nb} lamMoi={() => void q.refetch()}
          boLoc={bl.boLoc(<>
            <div className="field">
              <label>Loại</label>
              <select className="select input" value={bl.nhap.kind} onChange={(e) => bl.dat('kind', e.target.value)}><option value="">Tất cả</option>{Object.entries(REFERENCE_DOC_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            </div>
            <div className="field">
              <label>Trạng thái</label>
              <select className="select input" value={bl.nhap.status} onChange={(e) => bl.dat('status', e.target.value)}><option value="open">Chưa dùng</option><option value="used">Đã lập phiếu</option><option value="closed">Đã đóng</option><option value="all">Tất cả</option></select>
            </div>
            <div className="field"><label>Đối tượng</label><PartnerPicker value={bl.nhap.partnerCode} onChange={(partnerCode) => bl.dat('partnerCode', partnerCode)} placeholder="Tất cả" /></div>
            <div className="field"><label>Tìm số chứng từ, nội dung</label><input className="input w-lg" value={bl.nhap.search} onChange={(e) => bl.dat('search', e.target.value)} /></div>
          </>)}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: co('update') && <>
            {dong.length > 0 && <button type="button" className="btn btn-sm" onClick={() => danhDau(dong, 'closed')}>Đóng</button>}
            {moLai.length > 0 && <button type="button" className="btn btn-sm" onClick={() => danhDau(moLai, 'open')}>Mở lại</button>}
          </> }} />
        <ErrorBox error={q.error ? errorText(q.error) : mark.error ? errorText(mark.error) : null} />
        {q.isLoading ? <Loading /> : !q.data?.data.length ? <Empty text="Chưa có chứng từ nguồn. Hệ thống mua hàng, bán hàng gửi sang qua API (PUT /api/v1/reference-documents)." /> : (
          <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="cn06" rows={rows} rowKey={(r) => r.id} footerLabel={false}
            columns={[
              ch.cot,
              { key: 'docDate', header: 'Ngày chứng từ', type: 'date' },
              { key: 'kindLabel', header: 'Loại' },
              { key: 'docNo', header: 'Số chứng từ', type: 'code' },
              { key: 'partnerCode', header: 'Mã đối tượng', type: 'code' },
              { key: 'partnerName', header: 'Tên đối tượng' },
              { key: 'description', header: 'Nội dung' },
              { key: 'total', header: 'Giá trị', type: 'money' },
              { key: 'dueDate', header: 'Hạn TT', type: 'date' },
              { key: 'status', header: 'Trạng thái', value: (r) => STATUS[r.status] ?? r.status },
              { key: 'usedDocNo', header: 'Phiếu đã lập', type: 'code', render: (r) => (r.usedDocumentId ? <button className="btn btn-sm" onClick={() => setDocId(r.usedDocumentId)}>{r.usedDocNo}</button> : '') },
              { key: 'branchCode', header: 'Chi nhánh', type: 'code', hidden: true },
              { key: 'sourceSystem', header: 'Hệ thống gửi', hidden: true },
            ] satisfies Column<ReferenceDoc>[]} />
        )}
      </div>
      {docId && <DocumentDetail id={docId} onClose={() => setDocId(null)} />}
    </>
  );
}

/** Hộp chọn một chứng từ nguồn chưa dùng (lọc theo các loại phù hợp với phiếu đang lập). */
export function ReferencePicker({ kinds, partnerCode, onPick, onClose }: { kinds: string[]; partnerCode?: string; onPick: (d: ReferenceDoc) => void; onClose: () => void }) {
  const [search, setSearch] = useState('');
  const q = useReferenceDocs({ kind: kinds.join(','), status: 'open', partnerCode: partnerCode || undefined, search: search || undefined, pageSize: ALL_ROWS });
  return (
    <Modal wide title="Chọn chứng từ nguồn" onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng</button>}>
      <div className="full"><input className="input" autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm số chứng từ, nội dung" /></div>
      <div className="full">
        {q.isLoading ? <Loading /> : !q.data?.data.length ? <div className="muted">Không có chứng từ nguồn chưa dùng nào khớp{partnerCode ? ` của đối tượng ${partnerCode}` : ''}.</div> : (
          <div style={{ maxHeight: '50vh', overflow: 'auto' }}>
            {/* // [2026-12-14 07:05 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
            <BangNho rows={q.data.data} rowKey={(d) => String(d.id)} onRowClick={onPick} columns={[
              { key: 'docDate', header: 'Ngày', render: (d) => date(d.docDate) },
              { key: 'kindLabel', header: 'Loại' },
              { key: 'docNo', header: 'Số chứng từ', className: 'mono' },
              { key: 'partnerCode', header: 'Đối tượng', value: (d) => `${d.partnerCode} ${d.partnerName}` },
              { key: 'description', header: 'Nội dung' },
              { key: 'total', header: 'Giá trị', className: 'num', render: (d) => money(d.total) },
              { key: 'dueDate', header: 'Hạn TT', render: (d) => (d.dueDate ? date(d.dueDate) : '') },
              { key: 'nut', header: '', noFilter: true, noSort: true, noExport: true, render: () => <button className="btn btn-sm btn-primary">Chọn</button> },
            ]} />
          </div>
        )}
      </div>
    </Modal>
  );
}
