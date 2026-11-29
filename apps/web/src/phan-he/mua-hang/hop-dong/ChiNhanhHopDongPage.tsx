// [2026-11-30 01:30 AM Nguyễn Văn Thủy] HD — GĐ12 tài liệu 30: màn CHI NHÁNH (MH37) — hợp đồng HO đã duyệt áp cho chi nhánh, đăng ký, chính sách
// của chi nhánh; tận dụng chính sách chi nhánh khác đã khai (áp chung / sao chép riêng). Không thấy hạn mức, công nợ của chi nhánh khác (đóng góp)
/**
 * Luồng HO: lập hợp đồng (Thông tin · Hàng hoá & giá · Điều khoản) → duyệt; xem đăng ký mọi chi nhánh ở bước Đăng ký thực hiện của hợp đồng.
 * Luồng chi nhánh (màn này): chọn chi nhánh (người bị giới hạn chỉ chọn được chi nhánh của mình) → danh sách hợp đồng áp cho chi nhánh,
 * mỗi dòng có tình trạng đăng ký của chính chi nhánh → bấm dòng: khung HO (chỉ xem), đăng ký riêng, chính sách riêng / chung / chi nhánh khác.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { POLICY_LABEL, scopeBranches, type Policy, type PolicyKind } from '@bizcity/mua-hang-domain';
import { PageHeader } from '@/components/PageHeader';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ErrorBox, Loading } from '@/components/ui';
import { useBranches } from '@/components/filters';
import { useMyBranches } from '@/components/ChiNhanhLamViec';
import { useWorkBranch } from '@/lib/workBranch';
import { api, errorText } from '@/lib/api';
import { useThaoTac } from '@/lib/manHinh';
import { P, purchaseApi, today, useMuaHang, vnd } from '../du-lieu';
import { ruleText } from '../chinh-sach/quyTac';
import { PolicyForm, newPolicy } from '../chinh-sach/PolicyForm';
import { CONTRACT_KINDS } from '../chinh-sach/PolicyBlock';
import { DangKyForm, type DangKyFormValue } from './DangKyApDung';

type Cs = { id: string; code: string; name: string; kind: string; rule: Record<string, unknown>; scope: Policy['scope']; validFrom?: string; validTo?: string; isActive: boolean; branches?: string[] };
interface App { id: string; status: string; allocatedValue: number | null; creditLimit: number | null; purchaseLimit: number | null; purchasePeriod: string; orderLimit: number | null; paymentTermDays: number | null; validFrom: string | null; validTo: string | null; policyCodes: string[]; note: string; rejectReason: string }
interface Row { code: string; name: string; type: string; partnerCode: string; partnerName: string; startDate: string | null; endDate: string | null; needsRegistration: boolean; application: App | null; received: number; debt: number; policies: { chung: Cs[]; cuaToi: Cs[]; khac: Cs[] } }

const dmy = (d: string | null | undefined) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');
const TT: Record<string, [string, string]> = { draft: ['Nháp', 'badge-gray'], pending: ['Chờ duyệt', 'badge-warn'], approved: ['Đang áp dụng', 'badge-ok'] };
const ttDk = (r: Row): [string, string] => (r.application ? TT[r.application.status] ?? [r.application.status, ''] : r.needsRegistration ? ['Chưa đăng ký', 'badge-bad'] : ['Áp dụng theo hợp đồng', 'badge-info']);
const asPolicy = (c: Cs) => c as unknown as Policy;
/** Chi nhánh được dùng hợp đồng: đăng ký đã duyệt, hoặc loại hợp đồng không cần đăng ký. */
const duocDung = (r: Row) => (r.application ? r.application.status === 'approved' : !r.needsRegistration);

export function ChiNhanhHopDongPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const tt = useThaoTac('mua-hang.hop-dong-chi-nhanh');
  const mine = useMyBranches();
  const work = useWorkBranch();
  const branches = (useBranches().data ?? []).filter((b) => b.isActive && (!mine || mine.includes(b.code)));
  const [cn, setCn] = useState('');
  useEffect(() => { if (!cn && branches.length) setCn(branches.some((b) => b.code === work) ? work : branches[0]!.code); }, [branches.length, work]); // eslint-disable-line react-hooks/exhaustive-deps
  const q = useQuery({ queryKey: ['mua-hang', 'branch-contracts', cn], enabled: Boolean(cn), queryFn: () => api.get<Row[]>(`${P}/branch-contracts`, { branchCode: cn, asOf: today() }) });
  const [sel, setSel] = useState<string>('');
  const row = (q.data ?? []).find((r) => r.code === sel) ?? null;
  const reload = () => { void qc.invalidateQueries({ queryKey: ['mua-hang', 'branch-contracts'] }); void qc.invalidateQueries({ queryKey: ['mua-hang', 'contract-applications'] }); };
  const cols: Column<Row>[] = [
    { key: 'code', header: 'Hợp đồng', type: 'code', width: 150, bold: true },
    { key: 'partnerName', header: 'Nhà cung cấp', width: 240 },
    { key: 'endDate', header: 'Hiệu lực đến', width: 100, value: (r) => dmy(r.endDate) || 'không thời hạn' },
    { key: 'dk', header: 'Tình trạng đăng ký', width: 160, title: 'Tình trạng đăng ký áp dụng của chi nhánh đang xem', value: (r) => ttDk(r)[0], render: (r) => <span className={`badge ${ttDk(r)[1]}`}>{ttDk(r)[0]}</span> },
    { key: 'hm', header: 'Hạn mức công nợ của đơn vị', type: 'money', width: 120, title: 'Hạn mức công nợ của chi nhánh trong hợp đồng (đăng ký áp dụng)', value: (r) => r.application?.creditLimit ?? '' },
    { key: 'received', header: 'Giá trị đã thực hiện (năm)', type: 'money', width: 120, sum: true, title: 'Phiếu nhập − trả đã duyệt của chi nhánh theo hợp đồng từ đầu năm (chưa thuế)' },
    { key: 'debt', header: 'Công nợ phải trả', type: 'money', width: 120, sum: true, title: 'Nợ còn mở của phiếu chi nhánh theo hợp đồng' },
    { key: 'viec', header: 'Nghiệp vụ cần xử lý', width: 120, title: 'Đã được phê duyệt: lập đơn đặt hàng; chưa đăng ký: đăng ký thực hiện; đang chờ duyệt: xem chi tiết', value: (r) => (duocDung(r) ? 'Lập đơn đặt hàng' : !r.application ? 'Đăng ký thực hiện' : 'Xem chi tiết'),
      render: (r) => <button type="button" className={`btn btn-xs ${duocDung(r) || !r.application ? 'btn-primary' : ''}`} onClick={(e) => { e.stopPropagation(); if (duocDung(r)) navigate(`/mua-hang/tong-hop?moi=order&ncc=${encodeURIComponent(r.partnerCode)}&hd=${encodeURIComponent(r.code)}`); else setSel(r.code); }}>{duocDung(r) ? 'Lập đơn đặt hàng' : !r.application ? 'Đăng ký thực hiện' : 'Xem chi tiết'}</button> },
    { hidden: true, key: 'cs', header: 'Chính sách', width: 220, title: 'Chính sách áp dụng chung · chính sách riêng của đơn vị · chính sách của đơn vị khác', value: (r) => `${r.policies.chung.length} chung · ${r.policies.cuaToi.length} riêng${r.policies.khac.length ? ` · ${r.policies.khac.length} CN khác` : ''}` },
  ];
  return (
    <>
      <PageHeader title="Hợp đồng theo đơn vị" code="MH37" helpKey="hop-dong-chi-nhanh" subtitle="Hợp đồng đã phê duyệt trong phạm vi áp dụng của đơn vị: đăng ký thực hiện, chính sách mua hàng, tình hình thực hiện" />
      <div className="card">
        <div className="row" style={{ gap: 8, padding: '8px 12px', alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={{ fontWeight: 600 }}>Chi nhánh</label>
          <select className="select input" style={{ width: 280 }} value={cn} disabled={branches.length <= 1} title={branches.length <= 1 ? 'Người dùng chỉ được phân quyền tại đơn vị này' : 'Chọn đơn vị'} onChange={(e) => { setCn(e.target.value); setSel(''); }}>
            {branches.map((b) => <option key={b.code} value={b.code}>{b.code} — {b.name}</option>)}
          </select>
          <span className="muted" style={{ fontSize: 12 }}>Chọn một hợp đồng để xem đăng ký thực hiện và chính sách mua hàng</span>
        </div>
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading /> : <DataGrid storageKey="mh37" rows={q.data ?? []} rowKey={(r) => r.code} columns={cols} footerLabel="Cộng" onSelect={(r) => setSel(r?.code ?? '')}
          rowClassName={(r) => (r.code === sel ? 'is-selected' : r.needsRegistration && !r.application ? 'mh-row-warn' : '')} exportName="hop-dong-theo-don-vi" exportTitle={`HỢP ĐỒNG THEO ĐƠN VỊ ${cn}`} emptyText="Chưa có hợp đồng đã phê duyệt duyệt áp cho chi nhánh này" />}
      </div>
      {row && <ChiTiet key={`${cn}|${row.code}`} row={row} cn={cn} coSua={Boolean(tt.dungLai)} onOpen={() => navigate(`/mua-hang/hop-dong/chi-tiet?so=${encodeURIComponent(row.code)}`)} onChanged={reload} />}
    </>
  );
}

function ChiTiet({ row, cn, coSua, onOpen, onChanged }: { row: Row; cn: string; coSua: boolean; onOpen: () => void; onChanged: () => void }) {
  const hd = useQuery({ queryKey: ['mua-hang', 'contract', row.code], queryFn: () => purchaseApi.contract(row.code) });
  const { data: mh, refresh } = useMuaHang();
  const [dk, setDk] = useState<DangKyFormValue | null>(null);
  const [pol, setPol] = useState<Policy | null>(null);
  const [bao, setBao] = useState('');
  const gui = useMutation({
    mutationFn: (id: string) => api.post(`${P}/contract-applications/${id}/submit`, {}),
    onSuccess: () => { setBao('Đã gửi duyệt đăng ký thực hiện.'); onChanged(); }, onError: (e) => setBao(errorText(e)),
  });
  const dung = useMutation({
    mutationFn: (x: { id: string; mode: 'join' | 'copy' }) => api.post<{ code: string }>(`${P}/policies/branch-share`, { ...x, branchCode: cn }),
    onSuccess: (r, x) => { setBao(x.mode === 'join' ? `Đã áp dụng chính sách chung ${r.code} cho ${cn}.` : `Đã sao chép chính sách thành chính sách riêng ${r.code} của ${cn}.`); onChanged(); void refresh(); },
    onError: (e) => setBao(errorText(e)),
  });
  const a = row.application;
  const moDk = () => setDk(a ? { id: a.id, contractCode: row.code, branchCode: cn, allocatedValue: a.allocatedValue, creditLimit: a.creditLimit, purchaseLimit: a.purchaseLimit, purchasePeriod: a.purchasePeriod, orderLimit: a.orderLimit, paymentTermDays: a.paymentTermDays, policyCodes: a.policyCodes, validFrom: a.validFrom, validTo: a.validTo, note: a.note, copiedFrom: '' }
    : { contractCode: row.code, branchCode: cn, allocatedValue: null, creditLimit: null, purchaseLimit: null, purchasePeriod: 'month', orderLimit: null, paymentTermDays: null, policyCodes: [], validFrom: row.startDate, validTo: row.endDate, note: '', copiedFrom: '' });
  const themCs = (k: PolicyKind) => setPol({ ...newPolicy(k, { partnerCode: row.partnerCode, contractCode: row.code, branchCodes: [cn] }), ...(row.startDate ? { validFrom: row.startDate } : {}), ...(row.endDate ? { validTo: row.endDate } : {}) });
  const bang = (ds: Cs[], tieuDe: string, nut?: (c: Cs) => ReactNode) => (
    <div style={{ marginBottom: 10 }}>
      <h4 className="mh-h4">{tieuDe} <span className="muted" style={{ fontWeight: 400 }}>({ds.length})</span></h4>
      {ds.length ? <table className="mh-mini" style={{ width: '100%' }}><tbody>{ds.map((c) => (
        <tr key={c.id}><td className="mono" style={{ width: 160 }}>{c.code}</td><td>{ruleText(asPolicy(c))}</td><td className="muted" style={{ width: 170 }}>{dmy(c.validFrom)} → {dmy(c.validTo) || '…'}</td>
          {c.branches && <td className="muted" style={{ width: 140 }} title="Chi nhánh đã khai / đang áp">{c.branches.join(', ')}</td>}
          {nut && <td style={{ width: 230, textAlign: 'right' }}>{nut(c)}</td>}</tr>))}</tbody></table>
        : <div className="muted" style={{ fontSize: 12 }}>Chưa có.</div>}
    </div>
  );
  return (
    <div className="card" style={{ marginTop: 10, padding: 12 }}>
      <div className="row" style={{ gap: 8, alignItems: 'center', marginBottom: 8, flexWrap: 'wrap' }}>
        <b>{row.code}</b><span>— {row.partnerName}</span><span className="muted">· hiệu lực {dmy(row.startDate)} → {dmy(row.endDate) || '…'}</span>
        <button type="button" className="btn btn-sm" title="Thông tin hợp đồng, giá và chính sách, điều khoản" onClick={onOpen}>Xem hợp đồng</button>
      </div>
      {bao && <div className="alert alert-info" style={{ marginBottom: 8 }}>{bao}</div>}
      {a?.creditLimit ? <div className="kpis" style={{ marginBottom: 10 }}>
        <div className="card kpi"><div className="label">Hạn mức công nợ</div><div className="value">{vnd(a.creditLimit)}</div></div>
        <div className="card kpi"><div className="label">Công nợ phải trả</div><div className="value">{vnd(row.debt)}</div></div>
        <div className="card kpi" title="Hạn mức nợ − còn phải trả (chưa tính đơn đặt đang mở)"><div className="label">Hạn mức khả dụng</div><div className={`value ${a.creditLimit - row.debt < 0 ? 'mh-bad' : ''}`}>{vnd(a.creditLimit - row.debt)}</div></div>
      </div> : null}
      <div className="mh-grid2">
        <section>
          <h4 className="mh-h4">Đăng ký thực hiện của {cn}</h4>
          {a ? <div style={{ fontSize: 13 }}>
            <span className={`badge ${ttDk(row)[1]}`}>{ttDk(row)[0]}</span>
            <div style={{ marginTop: 6 }}>Hạn mức công nợ: <b>{a.creditLimit ? vnd(a.creditLimit) : 'không giới hạn'}</b> · Thời hạn thanh toán: <b>{a.paymentTermDays ? `${a.paymentTermDays} ngày` : 'theo hợp đồng'}</b> · Áp dụng {dmy(a.validFrom)} → {dmy(a.validTo) || '…'}</div>
            {a.rejectReason && a.status === 'draft' && <div className="o-loi-chu">Lý do từ chối: {a.rejectReason}</div>}
          </div> : <div className="muted" style={{ fontSize: 12 }}>{row.needsRegistration ? 'Chưa đăng ký thực hiện hợp đồng. Đơn vị cần đăng ký và được phê duyệt trước khi lập chứng từ theo hợp đồng.' : 'Loại hợp đồng không yêu cầu đăng ký thực hiện: đơn vị áp dụng theo điều kiện áp dụng chung.'}</div>}
          {coSua && <div className="row" style={{ gap: 6, marginTop: 8 }}>
            {(!a || a.status === 'draft') && <button type="button" className="btn btn-sm btn-primary" disabled={!hd.data} title={hd.data ? 'Đề nghị hạn mức công nợ, thời hạn thanh toán, thời gian áp dụng của đơn vị' : 'Đang tải hợp đồng…'} onClick={moDk}>{a ? 'Sửa đăng ký thực hiện' : 'Đăng ký thực hiện'}</button>}
            {a?.status === 'draft' && <button type="button" className="btn btn-sm" disabled={gui.isPending} title={gui.isPending ? 'Đang gửi…' : 'Gửi duyệt đăng ký thực hiện'} onClick={() => gui.mutate(a.id)}>Gửi duyệt</button>}
          </div>}
        </section>
        <section>
          {bang(row.policies.cuaToi.filter((p) => scopeBranches(p.scope).length > 1), 'Áp dụng chính sách chung')}
          {bang(row.policies.cuaToi.filter((p) => scopeBranches(p.scope).length <= 1), `Chính sách riêng của ${cn}`)}
          {coSua && mh && <select className="select input" style={{ width: 260, marginBottom: 10 }} value="" title="Chính sách thực tế của chi nhánh (chiết khấu, khuyến mại, thưởng…) — chỉ áp cho chi nhánh này" onChange={(e) => e.target.value && themCs(e.target.value as PolicyKind)}>
            <option value="">+ Thiết lập chính sách riêng…</option>{CONTRACT_KINDS.filter((k) => k !== 'credit_limit' && k !== 'payment_term').map((k) => <option key={k} value={k}>{POLICY_LABEL[k]}</option>)}
          </select>}
        </section>
      </div>
      {bang(row.policies.chung, 'Chính sách áp dụng chung')}
      {bang(row.policies.khac, 'Chính sách của đơn vị khác', coSua ? (c) => <>
        <button type="button" className="btn btn-xs btn-primary" disabled={dung.isPending} title={`Thêm ${cn} vào phạm vi chính sách này — dùng chung một bản (sửa ở một nơi áp cho mọi chi nhánh dùng)`} onClick={() => dung.mutate({ id: c.id, mode: 'join' })}>Áp dụng chính sách chung</button>{' '}
        <button type="button" className="btn btn-xs" disabled={dung.isPending} title={`Sao chép thành chính sách riêng của ${cn} (sửa không ảnh hưởng chi nhánh khác)`} onClick={() => dung.mutate({ id: c.id, mode: 'copy' })}>Sao chép chính sách</button></> : undefined)}
      {dk && hd.data && <DangKyForm contract={hd.data.contract} value={dk} daCo={[]} khoaDonVi onClose={() => { setDk(null); onChanged(); }} />}
      {pol && mh && <PolicyForm value={pol} all={mh.policies} kinds={CONTRACT_KINDS} lockPartner lockContract onClose={() => setPol(null)} onSaved={(_c, stay) => { if (!stay) setPol(null); onChanged(); void refresh(); }} />}
    </div>
  );
}
