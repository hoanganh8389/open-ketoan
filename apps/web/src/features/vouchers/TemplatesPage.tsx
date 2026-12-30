/**
 * Bút toán mẫu (BT01) và bút toán lặp (BT02).
 *  - Mẫu: phiếu thu / chi / báo có / báo nợ / phiếu kế toán dựng sẵn; soạn bằng chính hộp lập phiếu (chế độ mẫu).
 *  - Lặp: lịch sinh phiếu từ mẫu (tháng / quý / năm). Màn liệt kê các kỳ đến hạn chưa sinh; người dùng chọn rồi bấm
 *    "Sinh phiếu" — mỗi kỳ sinh đúng một phiếu, bấm lại không sinh trùng.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RECURRENCE_FREQUENCIES, VOUCHER_TYPES, type RecurrenceFrequency, type VoucherTemplateInput, type VoucherType } from '@ketoan/contracts';
import { api, errorText } from '@/lib/api';
import { money } from '@/lib/format';
import { useQuyenMan } from '@/lib/auth';
import { PageHeader } from '@/components/PageHeader';
import { Empty, ErrorBox, Field, Loading, Modal, useViewAgain } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ListPicker } from '@/components/pickers';
import { SearchFilter, searchRows, useBranches, BranchPicker } from '@/components/filters';
import { VOUCHER_META, VoucherForm, type TemplateDraft } from './VoucherForm';
import { NgayInput } from '@/components/NgayInput';
// [2026-12-15 11:18 AM Võ Hoàng] PHASE-047 — S047-40: khuôn MH11 (§3g) cho BT01 / BT02 — ThanhDanhSach thay nút ở dòng tiêu đề và hàng lọc: Thêm ▾ · Làm mới · Xuất · In
//   · Bộ lọc (BT01: Tìm, Loại phiếu; BT02: Đến ngày) · Cột · Hướng dẫn; BT02 hai khối thành hai thẻ (Kỳ đến hạn · Lịch lặp), bảng thô kỳ đến hạn → DataGrid,
//   "Sinh phiếu đã chọn" thành việc trên dòng đã tích (useChonDong; dòng có ghi chú lỗi không tích được) (đóng góp)
import { TheDanhSach, ThanhDanhSach, useBoLoc, useChonDong, useNutBang } from '@/components/khung';
import { useT } from '@bizcity/web-shell/i18n';

export interface Template { code: string; name: string; docType: VoucherType; isActive: boolean; voucher: VoucherTemplateInput; lineCount: number; total: number }
interface Recurrence {
  id: string; templateCode: string; templateName: string; docType: VoucherType; name: string; frequency: RecurrenceFrequency; frequencyLabel: string;
  dayOfMonth: number; startMonth: string; endMonth: string | null; branchCode: string | null; isActive: boolean; runs: number; lastPeriod: string | null;
}
interface Due { recurrenceId: string; period: string; periodLabel: string; docDate: string; name: string; templateCode: string; docType: VoucherType; branchCode: string; description: string; total: number; problem: string | null }
interface GenResult { recurrenceId: string; period: string; ok: boolean; docNo?: string; error?: string }

// [2026-12-29 11:59 PM Nguyễn Văn Thủy] VFER-G3B — `docDuoc` = có quyền xem bút toán mẫu (ke-toan:entry-template-read): màn khác (Thu, chi tiền) chỉ đọc mẫu khi có quyền (đóng góp)
export const useTemplates = (docType?: VoucherType, docDuoc = true) =>
  useQuery({ queryKey: ['voucher-templates', docType ?? 'all'], queryFn: () => api.get<Template[]>('/api/v1/voucher-templates', docType ? { docType, status: 'active' } : {}), staleTime: 30_000, enabled: docDuoc });
const lastDayOfMonth = () => { const d = new Date(); const e = new Date(d.getFullYear(), d.getMonth() + 1, 0); return `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, '0')}-${String(e.getDate()).padStart(2, '0')}`; };
const monthText = (m: string | null) => (m ? `${m.slice(5)}/${m.slice(0, 4)}` : '');

export function VoucherTemplatesPage() {
  const { co } = useQuyenMan('ke-toan.cn-nghiep-vu-but-toan-mau');
  const [search, setSearch] = useState('');
  const [docType, setDocType] = useState('');
  const [editing, setEditing] = useState<{ type: VoucherType; draft: TemplateDraft } | null>(null);
  const [newType, setNewType] = useState<VoucherType | null>(null);
  const q = useTemplates();
  const rows = searchRows((q.data ?? []).filter((t) => !docType || t.docType === docType), search, (t) => `${t.code} ${t.name} ${t.voucher.description}`);
  const nb = useNutBang();
  const bl = useBoLoc({ search, docType }, (v) => { setSearch(v.search); setDocType(v.docType); }, { search: '', docType: '' });
  return (
    <>
      <PageHeader title="Bút toán mẫu" code="BT01" subtitle="Phiếu dựng sẵn để lập nhanh hoặc lặp định kỳ: thuê nhà, phân bổ, trích trước, lương…" helpKey="but-toan-mau" />
      <div className="card">
        <ThanhDanhSach huongDan="but-toan-mau" bang={nb} lamMoi={() => void q.refetch()}
          them={{ nut: 'update', chinh: { key: 'them-mau', label: 'Thêm mẫu', onClick: () => setNewType('manual') }, luaChon: [] }}
          boLoc={bl.boLoc(<>
            <SearchFilter value={bl.nhap.search} onChange={(v) => bl.dat('search', v)} />
            <div className="field">
              <label>Loại phiếu</label>
              <select className="select input" value={bl.nhap.docType} onChange={(e) => bl.dat('docType', e.target.value)}>
                <option value="">Tất cả</option>{VOUCHER_TYPES.map((t) => <option key={t} value={t}>{VOUCHER_META[t].title}</option>)}
              </select>
            </div>
          </>)} />
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading /> : !rows.length ? <Empty text="Chưa có bút toán mẫu. Bấm Thêm mẫu, chọn loại phiếu rồi soạn như lập phiếu thường." /> : (
          <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="bt01" rows={rows} rowKey={(t) => t.code} footerLabel={false}
            onRowClick={(t) => co('update') && setEditing({ type: t.docType, draft: { code: t.code, name: t.name, isActive: t.isActive, isNew: false, voucher: t.voucher } })}
            columns={[
              { key: 'code', header: 'Mã mẫu', type: 'code' },
              { key: 'name', header: 'Tên mẫu' },
              { key: 'docType', header: 'Loại phiếu', value: (t) => VOUCHER_META[t.docType].title },
              { key: 'description', header: 'Diễn giải', value: (t) => t.voucher.description },
              { key: 'branch', header: 'Chi nhánh', type: 'code', value: (t) => t.voucher.branchCode },
              { key: 'lineCount', header: 'Số dòng', type: 'number' },
              { key: 'total', header: 'Số tiền mẫu', type: 'money', showZero: true },
              { key: 'isActive', header: 'Trạng thái', value: (t) => (t.isActive ? 'Đang dùng' : 'Ngừng dùng') },
            ] satisfies Column<Template>[]} />
        )}
      </div>
      {newType && (
        <Modal title="Thêm bút toán mẫu" onClose={() => setNewType(null)}
          footer={<><button className="btn" onClick={() => setNewType(null)}>Đóng</button><button className="btn btn-primary" onClick={() => { setEditing({ type: newType, draft: { code: '', name: '', isActive: true, isNew: true } }); setNewType(null); }}>Tiếp tục</button></>}>
          <Field label="Loại phiếu" full>
            <select className="select input" value={newType} onChange={(e) => setNewType(e.target.value as VoucherType)}>
              {VOUCHER_TYPES.map((t) => <option key={t} value={t}>{VOUCHER_META[t].title}</option>)}
            </select>
          </Field>
        </Modal>
      )}
      {editing && <VoucherForm type={editing.type} template={editing.draft} onClose={() => setEditing(null)} onSaved={() => setEditing(null)} />}
    </>
  );
}

export function VoucherRecurrencesPage() {
  const { co, lyDo } = useQuyenMan('ke-toan.cn-nghiep-vu-but-toan-lap'); // [2026-12-30 06:47 AM Nguyễn Văn Thủy] VFER-D2 — Sinh phiếu đã chọn luôn hiện, thiếu quyền mờ + lý do (đóng góp)
  const qc = useQueryClient();
  const [the, setThe] = useState<'den-han' | 'lich-lap'>('den-han');
  const [to, setTo] = useState(lastDayOfMonth());
  const [results, setResults] = useState<GenResult[] | null>(null);
  const [editing, setEditing] = useState<Partial<Recurrence> | null>(null);
  const recs = useQuery({ queryKey: ['voucher-recurrences'], queryFn: () => api.get<Recurrence[]>('/api/v1/voucher-recurrences') });
  const due = useQuery({ queryKey: ['voucher-recurrences', 'due', to], queryFn: () => api.get<Due[]>('/api/v1/voucher-recurrences/due', { to }) });
  const key = (d: { recurrenceId: string; period: string }) => `${d.recurrenceId}|${d.period}`;
  const ready = (due.data ?? []).filter((d) => !d.problem);
  const nb = useNutBang();
  const ch = useChonDong(ready, key);
  const bl = useBoLoc({ to }, (v) => { setTo(v.to); ch.boChon(); }, { to: lastDayOfMonth() });
  const gen = useMutation({
    mutationFn: () => api.post<GenResult[]>('/api/v1/voucher-recurrences/generate', { items: ch.daChon.map((d) => ({ recurrenceId: d.recurrenceId, period: d.period })) }),
    onSuccess: (r) => {
      setResults(r); ch.boChon();
      void qc.invalidateQueries({ queryKey: ['voucher-recurrences'] }); void qc.invalidateQueries({ queryKey: ['documents'] });
    },
  });
  const dueCols: Column<Due>[] = [
    { ...ch.cot, render: (d) => (d.problem ? null : ch.cot.render?.(d)) },
    { key: 'docDate', header: 'Ngày phiếu', type: 'date' },
    { key: 'periodLabel', header: 'Kỳ' },
    { key: 'name', header: 'Bút toán lặp' },
    { key: 'docType', header: 'Loại phiếu', value: (d) => VOUCHER_META[d.docType].title },
    { key: 'branchCode', header: 'Chi nhánh', type: 'code' },
    { key: 'description', header: 'Diễn giải' },
    { key: 'total', header: 'Số tiền', type: 'money' },
    { key: 'problem', header: 'Ghi chú', render: (d) => <span className={d.problem ? 'text-bad' : 'muted'}>{d.problem ?? ''}</span> },
  ];
  return (
    <>
      <PageHeader title="Bút toán lặp" code="BT02" subtitle="Sinh phiếu định kỳ từ bút toán mẫu; mỗi kỳ chỉ sinh một lần" helpKey="but-toan-mau" />
      <div className="card">
        <TheDanhSach ds={[['den-han', 'Kỳ đến hạn chưa sinh phiếu'], ['lich-lap', 'Lịch lặp']] as const} chon={the} onChon={(k) => { setThe(k); ch.boChon(); }} />
        <ThanhDanhSach huongDan="but-toan-mau" bang={nb} lamMoi={() => { void due.refetch(); void recs.refetch(); }}
          them={{ nut: 'update', chinh: { key: 'them-lich', label: 'Thêm lịch lặp', onClick: () => setEditing({ frequency: 'monthly', dayOfMonth: 1, isActive: true }) }, luaChon: [] }}
          boLoc={the === 'den-han' ? bl.boLoc(<div className="field"><label>Đến ngày</label><NgayInput className="input" value={bl.nhap.to} onChange={(e) => bl.dat('to', e.target.value)} /></div>) : undefined}
          chon={the === 'den-han' ? { so: ch.so, boChon: ch.boChon, thaoTac: <button type="button" className="btn btn-sm btn-primary" disabled={!co('generate')} title={lyDo('generate')} onClick={() => !gen.isPending && gen.mutate()}>Sinh {ch.so || ''} phiếu đã chọn</button> } : undefined} />
        {the === 'den-han' ? <>
          <ErrorBox error={due.error ? errorText(due.error) : gen.error ? errorText(gen.error) : null} />
          {results && (
            <div className={`alert ${results.every((r) => r.ok) ? 'alert-ok' : 'alert-warn'}`} style={{ marginBottom: 10 }}>
              Đã sinh {results.filter((r) => r.ok).length} phiếu{results.some((r) => r.ok) && <>: {results.filter((r) => r.ok).map((r) => r.docNo).join(', ')}</>}.
              {results.filter((r) => !r.ok).map((r) => <div key={key(r)}>Kỳ {r.period}: {r.error}</div>)}
            </div>
          )}
          {due.isLoading ? <Loading /> : !due.data?.length ? <Empty text="Không có kỳ nào đến hạn chưa sinh phiếu." /> : (
            <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="bt02-den-han" rows={due.data} rowKey={key} footerLabel={false} columns={dueCols} />
          )}
        </> : <>
          <ErrorBox error={recs.error ? errorText(recs.error) : null} />
          {recs.isLoading ? <Loading /> : !recs.data?.length ? <Empty text="Chưa có lịch lặp. Tạo bút toán mẫu (BT01) trước, rồi bấm Thêm lịch lặp." /> : (
            <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="bt02" rows={recs.data} rowKey={(r) => r.id} footerLabel={false} onRowClick={(r) => co('update') && setEditing(r)}
              columns={[
                { key: 'name', header: 'Tên' },
                { key: 'templateCode', header: 'Mẫu', type: 'code' },
                { key: 'docType', header: 'Loại phiếu', value: (r) => VOUCHER_META[r.docType].title },
                { key: 'frequencyLabel', header: 'Chu kỳ', value: (r) => `${r.frequencyLabel}, ngày ${r.dayOfMonth}` },
                { key: 'startMonth', header: 'Từ tháng', value: (r) => monthText(r.startMonth) },
                { key: 'endMonth', header: 'Đến tháng', value: (r) => monthText(r.endMonth) || 'Không giới hạn' },
                { key: 'branchCode', header: 'Chi nhánh', type: 'code', value: (r) => r.branchCode ?? '(theo mẫu)' },
                { key: 'runs', header: 'Đã sinh', type: 'number' },
                { key: 'lastPeriod', header: 'Kỳ gần nhất', value: (r) => monthText(r.lastPeriod) },
                { key: 'isActive', header: 'Trạng thái', value: (r) => (r.isActive ? 'Đang chạy' : 'Ngừng') },
              ] satisfies Column<Recurrence>[]} />
          )}
        </>}
      </div>
      {editing && <RecurrenceForm value={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function RecurrenceForm({ value, onClose }: { value: Partial<Recurrence>; onClose: () => void }) {
  const { t } = useT(); // [2026-12-21 09:59 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt H: lý do khoá qua t() (đóng góp)
  const qc = useQueryClient();
  const [v, setV] = useState(value);
  const set = (p: Partial<Recurrence>) => setV((x) => ({ ...x, ...p }));
  const templates = useTemplates().data ?? [];
  const { data: branches } = useBranches();
  const body = () => ({ templateCode: v.templateCode ?? '', name: v.name === v.templateName ? '' : v.name ?? '', frequency: v.frequency ?? 'monthly', dayOfMonth: Number(v.dayOfMonth) || 1, startMonth: v.startMonth ?? '', endMonth: v.endMonth || undefined, branchCode: v.branchCode || undefined, isActive: v.isActive ?? true });
  const done = () => { void qc.invalidateQueries({ queryKey: ['voucher-recurrences'] }); onClose(); };
  const viewAgain = useViewAgain();
  const save = useMutation({ mutationFn: () => (v.id ? api.put(`/api/v1/voucher-recurrences/${v.id}`, body()) : api.post('/api/v1/voucher-recurrences', body())), onSuccess: () => { if (v.id) { void qc.invalidateQueries({ queryKey: ['voucher-recurrences'] }); viewAgain[1](); } else done(); } });
  const del = useMutation({ mutationFn: () => api.delete(`/api/v1/voucher-recurrences/${v.id}`), onSuccess: done });
  return (
    <Modal viewAgain={viewAgain} viewFirst={Boolean(value.id)} title={v.id ? `Sửa lịch lặp ${v.name}` : 'Thêm lịch lặp'} onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose}>Đóng</button>
        <button className="btn btn-primary" disabled={save.isPending || !v.templateCode || !v.startMonth} title={save.isPending ? t("bang:busy") : !v.templateCode || !v.startMonth ? t("bang:khoa.need_template_month") : undefined} onClick={() => save.mutate()}>Ghi</button>
      </>}>
      <Field label="Bút toán mẫu" full>
        <ListPicker items={templates.filter((t) => t.isActive || t.code === v.templateCode).map((t) => ({ code: t.code, name: `${t.name} (${VOUCHER_META[t.docType].title.toLowerCase()})` }))} value={v.templateCode ?? ''} onChange={(templateCode) => set({ templateCode })} placeholder="Bấm để chọn" />
      </Field>
      <Field label="Tên lịch" hint="Trống = tên mẫu"><input className="input" value={v.name ?? ''} onChange={(e) => set({ name: e.target.value })} /></Field>
      <Field label="Chi nhánh" hint="Trống = chi nhánh trên mẫu">
        <BranchPicker activeOnly value={v.branchCode ?? ''} onChange={(c) => set({ branchCode: c || null })} placeholder="(Theo mẫu)" />
      </Field>
      <Field label="Chu kỳ">
        <select className="select input" value={v.frequency ?? 'monthly'} onChange={(e) => set({ frequency: e.target.value as RecurrenceFrequency })}>
          {Object.entries(RECURRENCE_FREQUENCIES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </Field>
      <Field label="Ngày trong tháng" hint="Tháng ngắn hơn lấy ngày cuối tháng"><input type="number" min={1} max={31} className="input" value={v.dayOfMonth ?? 1} onChange={(e) => set({ dayOfMonth: Number(e.target.value) })} /></Field>
      <Field label="Từ tháng" hint="Quý / năm: tính từ tháng này"><input type="month" className="input" value={v.startMonth ?? ''} onChange={(e) => set({ startMonth: e.target.value })} /></Field>
      <Field label="Đến tháng" hint="Trống = không giới hạn"><input type="month" className="input" value={v.endMonth ?? ''} onChange={(e) => set({ endMonth: e.target.value || null })} /></Field>
      <Field label="Trạng thái"><label className="checkbox"><input type="checkbox" checked={v.isActive ?? true} onChange={(e) => set({ isActive: e.target.checked })} /> Đang chạy</label></Field>
      {(save.error || del.error) && <div className="alert alert-bad full">{errorText(save.error ?? del.error)}</div>}
    </Modal>
  );
}
