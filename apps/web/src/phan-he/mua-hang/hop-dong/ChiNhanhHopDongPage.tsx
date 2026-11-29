// [2026-11-30 01:30 AM Nguyễn Văn Thủy] HD — GĐ12 tài liệu 30: HAI LUỒNG HO / CHI NHÁNH — màn đơn vị (MH37) (đóng góp)
// [2026-11-30 03:00 AM Nguyễn Văn Thủy] HD — GĐ14 tài liệu 31 §2.2: chọn đơn vị theo CÂY; chọn hợp đồng → SƠ ĐỒ 5 BƯỚC (Công ty thiết lập → Phạm vi →
// Đăng ký → Chính sách → Thực hiện), mỗi bước một trạng thái + một nút đúng việc tiếp theo theo quyền; đơn vị con thừa hưởng đăng ký cấp trên (đóng góp)
/**
 * Luồng Công ty: lập hợp đồng → duyệt (màn Hợp đồng mua hàng).
 * Luồng đơn vị (màn này): chọn đơn vị (người bị giới hạn chỉ chọn đơn vị của mình) → danh sách hợp đồng trong phạm vi → chọn dòng: sơ đồ thực hiện.
 * Không thấy đăng ký, hạn mức, công nợ của đơn vị khác; đăng ký cấp trên đã duyệt thì đơn vị con thừa hưởng.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { POLICY_LABEL, type Policy, type PolicyKind } from '@bizcity/mua-hang-domain';
import { PageHeader } from '@/components/PageHeader';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ErrorBox, Loading, Modal } from '@/components/ui';
import { ChonDonViCay } from '@/components/ChonDonViCay';
import { useMyBranches } from '@/components/ChiNhanhLamViec';
import { useHoiLyDo } from '@/components/HopLyDo';
import { useWorkBranch } from '@/lib/workBranch';
import { useCayDonVi } from '@/lib/cayDonVi';
import { api, errorText } from '@/lib/api';
import { useThaoTac } from '@/lib/manHinh';
import { P, purchaseApi, today, useMuaHang, vnd } from '../du-lieu';
import { ruleText } from '../chinh-sach/quyTac';
import { PolicyForm, newPolicy } from '../chinh-sach/PolicyForm';
import { CONTRACT_KINDS } from '../chinh-sach/PolicyBlock';
import { DangKyForm, type DangKyFormValue } from './DangKyApDung';

type Cs = { id: string; code: string; name: string; kind: string; rule: Record<string, unknown>; scope: Policy['scope']; validFrom?: string; validTo?: string; isActive: boolean; branches?: string[] };
interface App { id: string; status: string; allocatedValue: number | null; creditLimit: number | null; purchaseLimit: number | null; purchasePeriod: string; orderLimit: number | null; paymentTermDays: number | null; validFrom: string | null; validTo: string | null; policyCodes: string[]; note: string; rejectReason: string }
interface Row {
  code: string; name: string; type: string; partnerCode: string; partnerName: string; startDate: string | null; endDate: string | null; needsRegistration: boolean;
  scopeVia: { code: string; name: string } | null; brandCount: number; skuCount: number; priceRows: number; priceSkus: number; policyCount: number;
  application: App | null; inherited: (App & { branchCode: string; branchName: string }) | null; received: number; debt: number;
  policies: { chung: Cs[]; capTren: Cs[]; cuaToi: Cs[]; khac: Cs[] };
}

const dmy = (d: string | null | undefined) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');
const TT: Record<string, [string, string]> = { draft: ['Nháp', 'badge-gray'], pending: ['Chờ duyệt', 'badge-warn'], approved: ['Đã duyệt', 'badge-ok'] };
const ttDk = (r: Row): [string, string] => (r.application ? TT[r.application.status] ?? [r.application.status, ''] : r.inherited ? [`Thừa hưởng ${r.inherited.branchCode}`, 'badge-ok'] : r.needsRegistration ? ['Chưa đăng ký', 'badge-bad'] : ['Không yêu cầu', 'badge-info']);
/** Đơn vị được lập chứng từ theo hợp đồng: đăng ký riêng đã duyệt, thừa hưởng cấp trên, hoặc loại hợp đồng không cần đăng ký. */
const duocDung = (r: Row) => (r.application ? r.application.status === 'approved' : Boolean(r.inherited) || !r.needsRegistration);
const dkHieuLuc = (r: Row) => (r.application?.status === 'approved' ? r.application : r.inherited);
const asPolicy = (c: Cs) => c as unknown as Policy;

export function ChiNhanhHopDongPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const tt = useThaoTac('mua-hang.hop-dong-chi-nhanh');
  const ttHd = useThaoTac('mua-hang.hop-dong');
  const mine = useMyBranches();
  const work = useWorkBranch();
  const cay = useCayDonVi();
  const [cn, setCn] = useState('');
  useEffect(() => {
    if (cn || !cay.ready) return;
    const ok = (c: string) => Boolean(c) && cay.index.has(c) && (!mine || mine.includes(c));
    setCn(ok(work) ? work : (mine?.[0] ?? cay.list.find((u) => u.isActive)?.code ?? ''));
  }, [cay.ready, work]); // eslint-disable-line react-hooks/exhaustive-deps
  const q = useQuery({ queryKey: ['mua-hang', 'branch-contracts', cn], enabled: Boolean(cn), queryFn: () => api.get<Row[]>(`${P}/branch-contracts`, { branchCode: cn, asOf: today() }) });
  const [sel, setSel] = useState('');
  const row = (q.data ?? []).find((r) => r.code === sel) ?? null;
  const reload = () => { void qc.invalidateQueries({ queryKey: ['mua-hang', 'branch-contracts'] }); void qc.invalidateQueries({ queryKey: ['mua-hang', 'contract-applications'] }); };
  const datHang = (r: Row) => navigate(`/mua-hang/tong-hop?moi=order&ncc=${encodeURIComponent(r.partnerCode)}&hd=${encodeURIComponent(r.code)}`);
  const cols: Column<Row>[] = [
    { key: 'code', header: 'Hợp đồng', type: 'code', width: 150, bold: true },
    { key: 'partnerName', header: 'Nhà cung cấp', width: 240 },
    { key: 'endDate', header: 'Hiệu lực đến', width: 100, value: (r) => dmy(r.endDate) || 'Không thời hạn' },
    { key: 'dk', header: 'Tình trạng đăng ký', width: 150, title: 'Đăng ký thực hiện của đơn vị đang xem (hoặc thừa hưởng từ đơn vị cấp trên)', value: (r) => ttDk(r)[0], render: (r) => <span className={`badge ${ttDk(r)[1]}`}>{ttDk(r)[0]}</span> },
    { key: 'hm', header: 'Hạn mức công nợ', type: 'money', width: 120, title: 'Hạn mức công nợ theo đăng ký thực hiện (riêng hoặc thừa hưởng)', value: (r) => dkHieuLuc(r)?.creditLimit ?? '' },
    { key: 'received', header: 'Giá trị đã thực hiện (năm)', type: 'money', width: 120, sum: true, title: 'Phiếu nhập − trả đã duyệt của đơn vị theo hợp đồng từ đầu năm (chưa thuế)' },
    { key: 'debt', header: 'Công nợ phải trả', type: 'money', width: 120, sum: true, title: 'Công nợ còn mở của chứng từ đơn vị theo hợp đồng' },
  ];
  return (
    <>
      <PageHeader title="Hợp đồng theo đơn vị" code="MH37" helpKey="hop-dong-chi-nhanh" subtitle="Hợp đồng đã phê duyệt trong phạm vi áp dụng của đơn vị: đăng ký thực hiện, chính sách mua hàng, tình hình thực hiện" />
      <div className="card">
        <div className="row" style={{ gap: 8, padding: '8px 12px', alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={{ fontWeight: 600 }}>Đơn vị</label>
          <ChonDonViCay value={cn} allowed={mine} onChange={(c) => { setCn(c); setSel(''); }} disabled={mine?.length === 1} title={mine?.length === 1 ? 'Người dùng chỉ được phân quyền tại đơn vị này' : undefined} />
          <span className="muted" style={{ fontSize: 12 }}>Chọn hợp đồng để xem sơ đồ thực hiện</span>
        </div>
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading /> : <DataGrid storageKey="mh37-2" rows={q.data ?? []} rowKey={(r) => r.code} columns={cols} footerLabel="Cộng" onSelect={(r) => setSel(r?.code ?? '')}
          rowClassName={(r) => (r.code === sel ? 'is-selected' : !duocDung(r) && !r.application ? 'mh-row-warn' : '')} exportName="hop-dong-theo-don-vi" exportTitle={`HỢP ĐỒNG THEO ĐƠN VỊ ${cn}`} emptyText="Đơn vị chưa có hợp đồng đã phê duyệt trong phạm vi áp dụng" />}
      </div>
      {row && <SoDo key={`${cn}|${row.code}`} row={row} cn={cn} coSua={Boolean(tt.dungLai)} coDuyet={Boolean(ttHd.duyet)}
        onOpen={() => navigate(`/mua-hang/hop-dong/chi-tiet?so=${encodeURIComponent(row.code)}`)} onOrder={() => datHang(row)} onChanged={reload} />}
    </>
  );
}

type TrangThai = 'xong' | 'cho' | 'chua';
/** Một ô của sơ đồ: số / dấu ✓, tên bước, trạng thái một dòng. Bấm ô = mở chi tiết của bước (nếu có). */
function O({ so, ten, tt, nhan, title, onClick }: { so: number; ten: string; tt: TrangThai; nhan: string; title?: string; onClick?: () => void }) {
  return (
    <button type="button" className={`sd-o sd-${tt}`} title={title} onClick={onClick} disabled={!onClick}>
      <span className="sd-so">{tt === 'xong' ? '✓' : so}</span><span><b>{ten}</b><small>{nhan}</small></span>
    </button>
  );
}

// [2026-11-30 03:30 AM Nguyễn Văn Thủy] GĐ14 — sơ đồ gọn: 5 ô (tên + trạng thái), MỘT nút việc tiếp theo; số liệu xem ở bảng / rê chuột (đóng góp)
function SoDo({ row, cn, coSua, coDuyet, onOpen, onOrder, onChanged }: { row: Row; cn: string; coSua: boolean; coDuyet: boolean; onOpen: () => void; onOrder: () => void; onChanged: () => void }) {
  const hd = useQuery({ queryKey: ['mua-hang', 'contract', row.code], queryFn: () => purchaseApi.contract(row.code) });
  const [dk, setDk] = useState<DangKyFormValue | null>(null);
  const [moCs, setMoCs] = useState(false);
  const [bao, setBao] = useState('');
  const lyDo = useHoiLyDo();
  const lam = useMutation({
    mutationFn: (x: { id: string; act: string; reason?: string }) => api.post(`${P}/contract-applications/${x.id}/${x.act}`, { reason: x.reason ?? '' }),
    onSuccess: (_r, x) => { setBao(x.act === 'submit' ? 'Đã gửi duyệt đăng ký thực hiện.' : x.act === 'approve' ? 'Đã phê duyệt đăng ký thực hiện.' : 'Đã từ chối đăng ký thực hiện.'); onChanged(); },
    onError: (e) => setBao(errorText(e)),
  });
  const a = row.application;
  const hl = dkHieuLuc(row);
  const tu = row.startDate && row.startDate > today() ? row.startDate : today();
  const moDk = () => setDk(a ? { id: a.id, contractCode: row.code, branchCode: cn, allocatedValue: a.allocatedValue, creditLimit: a.creditLimit, purchaseLimit: a.purchaseLimit, purchasePeriod: a.purchasePeriod, orderLimit: a.orderLimit, paymentTermDays: a.paymentTermDays, policyCodes: a.policyCodes, validFrom: a.validFrom, validTo: a.validTo, note: a.note, copiedFrom: '' }
    : { contractCode: row.code, branchCode: cn, allocatedValue: null, creditLimit: null, purchaseLimit: null, purchasePeriod: 'month', orderLimit: null, paymentTermDays: null, policyCodes: [], validFrom: tu, validTo: row.endDate, note: '', copiedFrom: '' });
  const tuChoi = async () => { if (!a) return; const r = await lyDo.hoi({ title: `Từ chối đăng ký ${cn}`, label: 'Lý do từ chối', placeholder: 'Người lập sẽ thấy để sửa' }); if (r !== null) lam.mutate({ id: a.id, act: 'reject', reason: r }); };
  const coGia = row.priceRows > 0;
  const p = row.policies;
  const soCs = p.chung.length + p.capTren.length + p.cuaToi.length;
  const san = duocDung(row) && coGia;
  const b3: [TrangThai, string] = !row.needsRegistration && !a ? ['xong', 'Không yêu cầu'] : a ? (a.status === 'approved' ? ['xong', 'Đã duyệt'] : a.status === 'pending' ? ['cho', 'Chờ duyệt'] : ['cho', a.rejectReason ? 'Bị từ chối' : 'Nháp'])
    : row.inherited ? ['xong', `Theo ${row.inherited.branchCode}`] : ['chua', 'Chưa đăng ký'];
  const chiTiet3 = hl ? `Hạn mức công nợ: ${hl.creditLimit ? vnd(hl.creditLimit) : 'không giới hạn'} · Thời hạn thanh toán: ${hl.paymentTermDays ? `${hl.paymentTermDays} ngày` : 'theo hợp đồng'}${row.inherited && !a ? ` · thừa hưởng ${row.inherited.branchName}` : ''}` : a?.rejectReason ? `Lý do từ chối: ${a.rejectReason}` : undefined;
  const suaDk = coSua && hd.data && (!a || a.status === 'draft') ? moDk : undefined;
  // Việc tiếp theo — một nút.
  const viec: [string, () => void] | null = a?.status === 'pending' ? (coDuyet ? ['Phê duyệt đăng ký', () => lam.mutate({ id: a.id, act: 'approve' })] : null)
    : a?.status === 'draft' ? (coSua ? ['Gửi duyệt đăng ký', () => lam.mutate({ id: a.id, act: 'submit' })] : null)
    : !duocDung(row) ? (coSua && hd.data ? ['Đăng ký thực hiện', moDk] : null)
    : san ? ['Lập đơn đặt hàng', onOrder] : null;
  return (
    <div className="card" style={{ marginTop: 10, padding: 12 }}>
      {lyDo.hop}
      <div className="row" style={{ gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <div className="sd-luong">
          <O so={1} ten="Hợp đồng" tt={coGia ? 'xong' : 'cho'} nhan={coGia ? `${row.priceSkus.toLocaleString('vi-VN')} mã có giá` : 'Chưa có giá'} title={`${row.code} · ${row.partnerName} · ${row.policyCount} chính sách — bấm để mở hợp đồng`} onClick={onOpen} />
          <O so={2} ten="Phạm vi" tt="xong" nhan={row.scopeVia ? `Theo ${row.scopeVia.code}` : 'Thuộc phạm vi'} title={row.scopeVia ? `Hợp đồng áp dụng cho ${row.scopeVia.name}, gồm đơn vị con` : undefined} />
          <O so={3} ten="Đăng ký" tt={b3[0]} nhan={b3[1]} title={chiTiet3} onClick={suaDk} />
          <O so={4} ten="Chính sách" tt={soCs ? 'xong' : 'chua'} nhan={soCs ? `${soCs} chính sách` : 'Theo hợp đồng'} title="Bấm để xem danh sách chính sách áp dụng cho đơn vị" onClick={() => setMoCs(true)} />
          <O so={5} ten="Thực hiện" tt={san ? 'xong' : 'chua'} nhan={san ? 'Sẵn sàng' : 'Chưa đủ điều kiện'} title={`Đã thực hiện ${vnd(row.received)} · Công nợ ${vnd(row.debt)}`} />
        </div>
        {viec && <button type="button" className="btn btn-primary" disabled={lam.isPending} onClick={viec[1]}>{viec[0]}</button>}
        {a?.status === 'pending' && coDuyet && <button type="button" className="btn" onClick={() => void tuChoi()}>Từ chối</button>}
      </div>
      {bao && <div className="alert alert-info" style={{ marginTop: 8 }}>{bao}</div>}
      {dk && hd.data && <DangKyForm contract={hd.data.contract} value={dk} daCo={[]} khoaDonVi onClose={() => { setDk(null); onChanged(); }} />}
      {moCs && <ChinhSachDonVi row={row} cn={cn} coSua={coSua} onClose={() => setMoCs(false)} onChanged={onChanged} />}
    </div>
  );
}

/** Bước ④: MỘT bảng chính sách áp cho đơn vị, cột Nguồn (Chung · Cấp trên · Riêng · Đơn vị khác) — lọc, đếm; bấm dòng Riêng để mở / sửa. */
type Nguon = 'chung' | 'capTren' | 'cuaToi' | 'khac';
const NGUON: [Nguon, string, string][] = [['cuaToi', 'Riêng', 'badge-info'], ['capTren', 'Cấp trên', 'badge-ok'], ['chung', 'Chung', 'badge-gray'], ['khac', 'Đơn vị khác', 'badge-warn']];
function ChinhSachDonVi({ row, cn, coSua, onClose, onChanged }: { row: Row; cn: string; coSua: boolean; onClose: () => void; onChanged: () => void }) {
  const { data: mh, refresh } = useMuaHang();
  const [pol, setPol] = useState<Policy | null>(null);
  const [bao, setBao] = useState('');
  const [loc, setLoc] = useState<Nguon | ''>('');
  const dung = useMutation({
    mutationFn: (x: { id: string; mode: 'join' | 'copy' }) => api.post<{ code: string }>(`${P}/policies/branch-share`, { ...x, branchCode: cn }),
    onSuccess: (r, x) => { setBao(x.mode === 'join' ? `Đã áp dụng chính sách ${r.code} cho ${cn}.` : `Đã sao chép thành chính sách riêng ${r.code}.`); onChanged(); void refresh(); },
    onError: (e) => setBao(errorText(e)),
  });
  const themCs = (k: PolicyKind) => setPol({ ...newPolicy(k, { partnerCode: row.partnerCode, contractCode: row.code, branchCodes: [cn] }), ...(row.startDate ? { validFrom: row.startDate } : {}), ...(row.endDate ? { validTo: row.endDate } : {}) });
  const moCs = (c: Cs) => { const p = mh?.policies.find((x) => x.id === c.id); if (p) setPol(p); };
  const tatCa = NGUON.flatMap(([n]) => row.policies[n].map((c) => ({ c, n })));
  const ds = tatCa.filter((x) => !loc || x.n === loc);
  const nhan = (n: Nguon) => NGUON.find((x) => x[0] === n)!;
  return (
    <Modal wide title={`Chính sách — ${row.code} · ${cn}`} onClose={onClose} footer={<button type="button" className="btn" onClick={onClose}>Đóng</button>}>
      <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
        {bao && <div className="alert alert-info" style={{ marginBottom: 8 }}>{bao}</div>}
        <div className="row" style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
          {coSua && mh && <select className="select input" style={{ width: 260 }} value="" title="Chính sách chỉ áp cho đơn vị này (chiết khấu, khuyến mại, thưởng…)" onChange={(e) => e.target.value && themCs(e.target.value as PolicyKind)}>
            <option value="">+ Thêm chính sách riêng…</option>{CONTRACT_KINDS.filter((k) => k !== 'credit_limit' && k !== 'payment_term').map((k) => <option key={k} value={k}>{POLICY_LABEL[k]}</option>)}
          </select>}
          {NGUON.filter(([n]) => row.policies[n].length).length > 1 && <button type="button" className={`btn btn-xs ${loc === '' ? 'btn-primary' : ''}`} onClick={() => setLoc('')}>Tất cả ({tatCa.length})</button>}
          {NGUON.filter(([n]) => row.policies[n].length).length > 1 && NGUON.filter(([n]) => row.policies[n].length).map(([n, l]) => <button key={n} type="button" className={`btn btn-xs ${loc === n ? 'btn-primary' : ''}`} onClick={() => setLoc(n)}>{l} ({row.policies[n].length})</button>)}
        </div>
        <table className="mh-mini" style={{ width: '100%' }}>
          <thead><tr><th style={{ width: 110 }} title="Riêng: của đơn vị · Cấp trên: thừa hưởng đơn vị cấp trên · Chung: mọi đơn vị · Đơn vị khác: được phép áp dụng / sao chép">Nguồn</th><th style={{ width: 190 }}>Loại</th><th>Nội dung</th><th style={{ width: 170 }}>Hiệu lực</th><th style={{ width: 130 }}>Mã</th><th style={{ width: 230 }} /></tr></thead>
          <tbody>
            {ds.map(({ c, n }) => { const [, l, b] = nhan(n); const mo = n === 'cuaToi'; return (
              <tr key={`${n}-${c.id}`} style={mo ? { cursor: 'pointer' } : undefined} title={mo ? 'Nhấp đúp để mở / sửa' : undefined} onDoubleClick={() => mo && moCs(c)}>
                <td><span className={`badge ${b}`}>{l}</span>{c.branches && n !== 'cuaToi' && <div className="muted" style={{ fontSize: 11 }}>{c.branches.join(', ')}</div>}</td>
                <td>{POLICY_LABEL[c.kind as PolicyKind] ?? c.kind}</td><td>{ruleText(asPolicy(c))}</td>
                <td className="muted">{dmy(c.validFrom)} → {dmy(c.validTo) || '…'}</td><td className="mono" style={{ fontSize: 11 }}>{c.code}</td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  {mo && <button type="button" className="btn btn-xs" disabled={!mh} onClick={() => moCs(c)}>{coSua ? 'Mở / sửa' : 'Xem'}</button>}
                  {n === 'khac' && coSua && <><button type="button" className="btn btn-xs btn-primary" disabled={dung.isPending} title={`Thêm ${cn} vào phạm vi chính sách này — dùng chung một bản`} onClick={() => dung.mutate({ id: c.id, mode: 'join' })}>Áp dụng chung</button>{' '}
                    <button type="button" className="btn btn-xs" disabled={dung.isPending} title={`Sao chép thành chính sách riêng của ${cn}`} onClick={() => dung.mutate({ id: c.id, mode: 'copy' })}>Sao chép</button></>}
                </td></tr>); })}
            {!ds.length && <tr><td colSpan={6} className="muted">{tatCa.length ? 'Không có.' : 'Chưa có chính sách — áp dụng theo hợp đồng.'}</td></tr>}
          </tbody>
        </table>
      </div>
      {pol && mh && <PolicyForm value={pol} all={mh.policies} kinds={CONTRACT_KINDS} lockPartner lockContract onClose={() => setPol(null)} onSaved={(_c, stay) => { if (!stay) setPol(null); onChanged(); void refresh(); }} />}
    </Modal>
  );
}
