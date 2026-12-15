/**
 * TÍNH THƯỞNG CUỐI KỲ (MH06) — thưởng doanh số theo kỳ, chỉ tiêu nhãn tháng / quý / năm, thưởng theo giai đoạn trong tháng.
 * Chọn chính sách + kỳ → máy chủ cộng doanh số mua thuần từ phiếu đã duyệt (nhập − trả, trước thuế) → ngưỡng đạt → tiền
 * thưởng → phân bổ theo mã (theo doanh số mua) → "Tạo phiếu thưởng" (nháp, duyệt ở MH11: giảm công nợ NCC, giảm giá trị
 * hàng nhập — giá vốn bình quân tháng tự chia cho hàng còn tồn và hàng đã bán). NCC chốt số khác thì nhập doanh số tay.
 * Một chính sách + một kỳ chỉ một phiếu (chặn tính trùng). Hoá đơn gốc giữ nguyên.
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { POLICY_LABEL, brandShare } from '@bizcity/mua-hang-domain';
import { api, errorText } from '@/lib/api';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Loading } from '@/components/ui';
import { P, purchaseApi, today, useMuaHang, useNames, vnd } from '../du-lieu';
import { ruleText } from '../chinh-sach/quyTac';
import '../mua-hang.css';
import { BangNho } from '@/components/khung';

interface Overview { policy: string; name: string; kind: string; brandCode?: string; partnerCode?: string; period: string; base: number; target: number | null; completion: number | null; rate: number; amount: number; doc: { id: string; docNo: string; status: string; amount: number; diff: number } | null; dangDieuChinh?: DangDC[] }
/** Phiếu đang điều chỉnh thuộc kỳ / phạm vi: bản đã duyệt còn trên sổ, bản sửa chưa duyệt — chưa tính vào doanh số thưởng. */
interface DangDC { id: string; docNo: string; kind: string; docDate: string; value: number; reason: string; by: string }
interface Parties { signedWith: string | null; family: boolean; members: string[]; payer: string | null; receiver: string | null }
interface Preview { dangDieuChinh?: DangDC[]; policy: string; period: string; from: string; to: string; docsTotal: number; base: number; rate: number; amount: number; detail: string[]; parties?: Parties; byPartner?: { code: string; value: number }[]; byBranch?: { code: string; value: number }[]; allocation: { sku: string; name: string; purchased: number; qty: number; onHand: number; amount: number; stock: number; sold: number }[]; existing: { id: string; docNo: string } | null }
const periodOf = (kind: string, d = today()) => (kind === 'year' ? d.slice(0, 4) : kind === 'quarter' ? `${d.slice(0, 4)}-Q${Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1}` : d.slice(0, 7));

export function ThuongPage() {
  const { data, isLoading, refresh } = useMuaHang();
  const names = useNames();
  const rebates = (data?.policies ?? []).filter((p) => ['period_rebate', 'target_rebate', 'stage_rebate'].includes(p.kind) && p.isActive);
  const [code, setCode] = useState('');
  const p = rebates.find((x) => x.code === code) ?? rebates[0];
  const [period, setPeriod] = useState('');
  const per = period || (p ? periodOf(String(p.rule.period ?? 'month')) : '');
  const [manual, setManual] = useState<number | undefined>();
  const [partner, setPartner] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [vat, setVat] = useState('');
  const [month, setMonth] = useState(today().slice(0, 7));
  /** Chi nhánh bên mình nhận thưởng khi chính sách không khai bên nhận. */
  const [cnNhan, setCnNhan] = useState('');
  // [2026-11-21 Nguyễn Văn Thủy] hợp đồng + chi nhánh xuyên suốt: chính sách thưởng thuộc hợp đồng nào, phiếu thưởng mang số hợp đồng và chi nhánh nhận (đóng góp)
  const hdCua = (code: string) => rebates.find((x) => x.code === code)?.scope.contractCode ?? '';
  const nhanHdTxt = (c: string) => (c ? `HĐ ${c}` : 'ngoài hợp đồng');
  const ov = useQuery({ queryKey: ['mua-hang', 'rebate-overview', month], queryFn: () => api.get<Overview[]>(`${P}/rebates/overview`, { month }) });
  const q = useQuery({ queryKey: ['mua-hang', 'rebate', p?.code, per, manual], enabled: Boolean(p && per), queryFn: () => api.post<Preview>(`${P}/rebates/preview`, { policyCode: p!.code, period: per, manualTotal: manual }) });
  const r = q.data;
  // [2026-11-13 Nguyễn Văn Thủy] phiếu thưởng lập cho đúng bên trả và đúng chi nhánh bên mình nhận (đóng góp)
  const partnerCode = r?.parties?.payer || p?.scope.partnerCode || partner;

  // Chi nhánh nhận: chính sách khai bên nhận → theo đó; không thì người dùng chọn, mặc định chi nhánh có doanh số lớn nhất trong kỳ.
  const cnMacDinh = cnNhan || [...(r?.byBranch ?? [])].sort((a, b) => b.value - a.value)[0]?.code || data?.docs.find((d) => d.partnerCode === partnerCode)?.branchCode || '';
  const create = async () => {
    if (!p || !r || !partnerCode) return;
    // [2026-11-26 08:05 PM Nguyễn Văn Thủy] MH06 — còn phiếu đang điều chỉnh trong kỳ: hỏi trước khi lập phiếu thưởng (doanh số có thể còn đổi) (đóng góp)
    const ddc = r.dangDieuChinh ?? [];
    if (ddc.length && !window.confirm(`Kỳ này còn ${ddc.length} phiếu đang điều chỉnh CHƯA tính vào doanh số (${ddc.map((x) => `${x.docNo}: ${vnd(x.value)}`).join('; ')}).

Nên duyệt hoặc huỷ điều chỉnh trước rồi mới lập phiếu thưởng. Vẫn lập phiếu thưởng theo doanh số hiện tại?`)) return;
    setMsg(null);
    try {
      const doc = await purchaseApi.save({
        id: `new-${Date.now()}`, kind: 'rebate', status: 'draft', docNo: '', docDate: r.to > today() ? today() : r.to, branchCode: r.parties?.receiver || cnMacDinh, partnerCode, brandCode: p.scope.brandCode, ...(p.scope.contractCode ? { contractCode: p.scope.contractCode } : {}),
        priceIncludesVat: false, lines: [], amount: r.amount, taxCode: vat || undefined, rebate: { policyCode: p.code, period: per, base: r.base, rate: r.rate, detail: r.detail },
        allocation: r.allocation.map((a) => ({ sku: a.sku, name: a.name, amount: a.amount })), note: `${p.name} — kỳ ${per}`,
      });
      setMsg({ ok: true, text: `Đã tạo phiếu thưởng ${doc.docNo} (nháp) — CN ${doc.branchCode} · ${nhanHdTxt(p.scope.contractCode ?? '')} — mở ở Chứng từ mua hàng → Chi phí / thưởng để duyệt (ghi sổ).` });
      void q.refetch(); void ov.refetch(); void refresh();
    } catch (e) { setMsg({ ok: false, text: errorText(e) }); }
  };

  return (
    <>
      <PageHeader title="Tính thưởng cuối kỳ" code="MH06" helpKey="mua-hang-thuong" subtitle="Thưởng doanh số, chỉ tiêu nhãn tháng / quý / năm, thưởng theo giai đoạn — tính từ phiếu đã duyệt, phân bổ theo mã, lập phiếu" />
      <div className="card" style={{ marginBottom: 10 }}>
        <div className="row" style={{ padding: '8px 12px', gap: 8, alignItems: 'center' }}>
          <b>Tổng hợp thưởng theo tháng</b>
          <input className="input" type="month" value={month} onChange={(e) => setMonth(e.target.value || today().slice(0, 7))} />
          <span className="muted" style={{ fontSize: 12 }}>Mọi chính sách thưởng đang áp; chỉ tiêu quý / năm tính theo kỳ chứa tháng này. Bấm một dòng để xem chi tiết bên dưới.</span>
        </div>
        {ov.isLoading ? <Loading /> : (
          <div style={{ maxHeight: 260, overflow: 'auto' }}>
          {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
          <BangNho rows={ov.data ?? []} rowKey={(o) => o.policy + o.period} rowClassName={(o) => (o.policy === p?.code ? 'selected' : '')} onRowClick={(o) => { setCode(o.policy); setPeriod(o.period); setManual(undefined); setMsg(null); }} emptyText="Chưa có chính sách thưởng" columns={[
            { key: 'policy', header: 'Chính sách', value: (o) => `${o.policy} ${o.name}`, render: (o) => <>{o.policy} <span className="muted">{o.name}</span>{o.dangDieuChinh?.length ? <span className="mh-warn" title={`Phiếu đang điều chỉnh, chưa tính vào doanh số: ${o.dangDieuChinh.map((x) => x.docNo).join(', ')}`}> · ⚠ {o.dangDieuChinh.length} phiếu đang điều chỉnh chưa tính</span> : null}</> },
            { key: 'hd', header: <span title="Hợp đồng chứa chính sách thưởng (MH29) — trống = ngoài hợp đồng">Hợp đồng</span>, title: 'Hợp đồng', value: (o) => hdCua(o.policy) || 'ngoài HĐ', render: (o) => (hdCua(o.policy) ? <span className="mono">{hdCua(o.policy)}</span> : <span className="muted">ngoài HĐ</span>) },
            { key: 'period', header: 'Kỳ', className: 'mono' },
            { key: 'base', header: 'Doanh số mua thuần', className: 'num', render: (o) => vnd(o.base) },
            { key: 'target', header: 'Chỉ tiêu', className: 'num', render: (o) => (o.target ? vnd(o.target) : '') },
            { key: 'completion', header: 'Hoàn thành', className: 'num', value: (o) => (o.completion !== null ? Number(o.completion) : null), render: (o) => (o.completion !== null ? `${Number(o.completion).toLocaleString('vi-VN')}%` : '') },
            { key: 'rate', header: 'Mức', className: 'num', value: (o) => (o.kind === 'stage_rebate' ? 'giai đoạn' : Number(o.rate)), render: (o) => (o.kind === 'stage_rebate' ? 'giai đoạn' : `${Number(o.rate).toLocaleString('vi-VN')}%`) },
            { key: 'amount', header: 'Được hưởng', className: 'num', render: (o) => <b>{vnd(o.amount)}</b> },
            { key: 'doc', header: 'Phiếu thưởng', value: (o) => (o.doc ? o.doc.docNo : o.amount ? 'chưa lập' : 'chưa đạt'), render: (o) => (o.doc ? <span>{o.doc.docNo} · {o.doc.status === 'approved' ? <span className="mh-ok">đã hạch toán</span> : <span className="mh-warn">chưa duyệt</span>}{o.doc.diff ? <span className="mh-bad"> · chênh {vnd(o.doc.diff)}</span> : null}</span> : o.amount ? <span className="mh-warn">chưa lập</span> : <span className="muted">chưa đạt</span>) },
          ]} />
          </div>
        )}
      </div>
      {isLoading ? <Loading /> : !p ? <div className="alert alert-info">Chưa có chính sách thưởng — thêm trong hợp đồng (thẻ Giá và chính sách): Thưởng doanh số theo kỳ / Thưởng theo chỉ tiêu nhãn / Thưởng theo giai đoạn.</div> : (
        <div className="mh-grid2" style={{ gridTemplateColumns: '360px minmax(0,1fr)' }}>
          <div className="card card-body">
            <div className="field"><label>Chính sách thưởng</label>
              <select className="select input" value={p.code} onChange={(e) => { setCode(e.target.value); setPeriod(''); setManual(undefined); setMsg(null); }}>{rebates.map((x) => <option key={x.code} value={x.code}>{x.code} — {x.name} · {nhanHdTxt(x.scope.contractCode ?? '')}</option>)}</select>
            </div>
            <div className="muted" style={{ fontSize: 12, margin: '6px 0' }}>{POLICY_LABEL[p.kind]} · {p.scope.brandCode ? `nhãn ${p.scope.brandCode}` : ''}{p.scope.partnerCode ? ` · ${names.partnerName(p.scope.partnerCode)}` : ''} · <b>{nhanHdTxt(p.scope.contractCode ?? '')}</b></div>
            <div className="mh-check info">{ruleText(p)}</div>
            <div className="field" style={{ marginTop: 8 }}><label>Kỳ (YYYY-MM · YYYY-Qn · YYYY)</label><input className="input mono" value={per} onChange={(e) => setPeriod(e.target.value.trim())} /></div>
            {p.kind !== 'stage_rebate'
              ? <div className="field"><label>Doanh số NCC chốt (để trống = tính từ phiếu)</label><input className="input num" value={manual === undefined ? '' : manual.toLocaleString('vi-VN')} placeholder={r ? vnd(r.docsTotal) : ''} onChange={(e) => setManual(e.target.value ? Number(e.target.value.replace(/\./g, '')) || 0 : undefined)} /></div>
              : <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Thưởng giai đoạn tính theo doanh số từng ngày của phiếu đã duyệt (hàng trả lại tự trừ đúng ngày).</div>}
            <div className="field"><label>Hoá đơn điều chỉnh giảm của NCC</label><select className="select input" value={vat} onChange={(e) => setVat(e.target.value)}><option value="">Không có — chỉ giảm giá trị hàng</option><option value="V05">Có — giảm VAT 5%</option><option value="V08">Có — giảm VAT 8%</option><option value="V10">Có — giảm VAT 10%</option></select></div>
            {!p.scope.partnerCode && <div className="field"><label>Nhà cung cấp trả thưởng (*)</label><select className="select input" value={partner} onChange={(e) => setPartner(e.target.value)}><option value="">— chọn —</option>{[...new Set((data?.docs ?? []).filter((d) => !p.scope.brandCode || brandShare(d, p.scope.brandCode) > 0).map((d) => d.partnerCode))].map((c) => <option key={c} value={c}>{names.partnerName(c)}</option>)}</select></div>}
          </div>
          <div>
            {q.error && <ErrorBox error={errorText(q.error)} />}
            {q.isLoading || !r ? <Loading /> : <>
              {(r.dangDieuChinh ?? []).length > 0 && (
                <div className="alert alert-warn" style={{ marginBottom: 10 }}>
                  <b>⚠ Có {r.dangDieuChinh!.length} phiếu đang điều chỉnh chưa tính vào doanh số ({vnd(r.dangDieuChinh!.reduce((t, x) => t + x.value, 0))})</b> — bản đã duyệt vẫn còn trên sổ, bản sửa chưa duyệt nên số chưa chốt. Duyệt hoặc huỷ điều chỉnh để tính:{' '}
                  {r.dangDieuChinh!.map((x, i) => <span key={x.id}>{i ? ', ' : ''}<Link to={`/mua-hang/tong-hop?mo=${x.id}`} title={`Lý do điều chỉnh: ${x.reason} — ${x.by}`}>{x.docNo}</Link> ({vnd(x.value)})</span>)}
                </div>
              )}
              <div className="kpis">
                <div className="card kpi"><div className="label">Doanh số mua thuần {manual !== undefined ? '(NCC chốt)' : '(từ phiếu)'}</div><div className="value">{vnd(r.base)}</div><div className="hint">{r.from.split('-').reverse().join('/')} – {r.to.split('-').reverse().join('/')} · từ phiếu: {vnd(r.docsTotal)}</div></div>
                <div className="card kpi"><div className="label">Mức thưởng</div><div className="value">{p.kind === 'stage_rebate' ? 'theo giai đoạn' : `${Number(r.rate).toLocaleString('vi-VN')}%`}</div></div>
                <div className="card kpi"><div className="label">Tiền thưởng</div><div className="value mh-ok">{vnd(r.amount)}</div><div className="hint">{vat ? `VAT ${vat.slice(1)}%: ${vnd(Math.round(r.amount * Number(vat.slice(1)) / 100))} · tổng giảm công nợ ${vnd(r.amount + Math.round(r.amount * Number(vat.slice(1)) / 100))}` : 'Không có hoá đơn điều chỉnh: giảm công nợ đúng số thưởng'}</div></div>
              </div>
              {r.parties && (r.parties.signedWith || r.parties.payer) && <div className="card card-body" style={{ marginBottom: 10 }}>
                <h4 style={{ margin: '0 0 6px' }}>Ai ký · tính trên ai · ai trả · bên mình nhận ở đâu</h4>
                <div className="row" style={{ gap: 18, flexWrap: 'wrap', fontSize: 13 }}>
                  <span>Ký với: <b>{r.parties.signedWith ? names.partnerName(r.parties.signedWith) : 'mọi NCC'}</b></span>
                  <span>Tính trên: <b>{r.parties.family ? `cả nhóm (${r.parties.members.length} đơn vị)` : 'riêng đơn vị ký'}</b></span>
                  <span>Bên trả thưởng: <b>{r.parties.payer ? names.partnerName(r.parties.payer) : '—'}</b></span>
                  <span>Hợp đồng: <b>{nhanHdTxt(p.scope.contractCode ?? '')}</b></span>
                  <span>Bên mình nhận tại: {r.parties.receiver ? <b>CN {r.parties.receiver} · {names.branchName(r.parties.receiver)}</b>
                    : <select className="select input" style={{ width: 240, display: 'inline-block' }} value={cnMacDinh} onChange={(e) => setCnNhan(e.target.value)} title="Chính sách không khai bên nhận: chọn chi nhánh ghi phiếu thưởng (mặc định chi nhánh có doanh số lớn nhất trong kỳ)">
                        {[...new Set([cnMacDinh, ...(r.byBranch ?? []).map((x) => x.code)].filter(Boolean))].map((c) => <option key={c} value={c}>CN {c} · {names.branchName(c)}{(r.byBranch ?? []).find((x) => x.code === c) ? ` — doanh số ${vnd((r.byBranch ?? []).find((x) => x.code === c)!.value)}` : ''}</option>)}
                      </select>}</span>
                </div>
                {(r.byPartner ?? []).length > 1 && <div style={{ marginTop: 6 }}>
                  {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
                  <BangNho rows={r.byPartner ?? []} rowKey={(x) => x.code} columns={[
                    { key: 'code', header: 'Đơn vị giao hàng', value: (x) => `${x.code} ${names.partnerName(x.code)}`, render: (x) => <>{x.code} <span className="muted">{names.partnerName(x.code)}</span></> },
                    { key: 'value', header: 'Doanh số mua thuần', className: 'num', render: (x) => vnd(x.value) },
                  ]} />
                </div>}
              </div>}
              <div className="card card-body" style={{ marginBottom: 10 }}>
                <h4 style={{ margin: '0 0 6px' }}>Cách tính</h4>
                {r.detail.map((d, i) => <div key={i} className="mh-check info">{d}</div>)}
              </div>
              <div className="card card-body">
                <h4 style={{ margin: '0 0 6px' }}>Phân bổ thưởng theo mã (theo doanh số mua trong kỳ)</h4>
                {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
                <BangNho rows={r.allocation} rowKey={(a) => a.sku} emptyText="Kỳ này chưa có phiếu nhập đã duyệt khớp chính sách." footerLabel={false} columns={[
                  { key: 'sku', header: 'Mã hàng', value: (a) => `${a.sku} ${a.name}`, render: (a) => <>{a.sku} <span className="muted">{a.name}</span></>, footer: () => <b>Cộng</b> },
                  { key: 'purchased', header: 'Doanh số mua', className: 'num', render: (a) => vnd(a.purchased), footer: () => vnd(r.allocation.reduce((s, a) => s + a.purchased, 0)) },
                  { key: 'qty', header: 'SL mua', className: 'num' },
                  { key: 'onHand', header: 'Còn tồn', className: 'num' },
                  { key: 'amount', header: 'Thưởng phân bổ', className: 'num', render: (a) => <b>{vnd(a.amount)}</b>, footer: () => { const t = r.allocation.reduce((s, a) => s + a.amount, 0); return <span className={t === r.amount ? 'mh-ok' : 'mh-bad'}>{vnd(t)}</span>; } },
                  { key: 'stock', header: '→ phần hàng còn tồn', className: 'num', render: (a) => vnd(a.stock), footer: () => vnd(r.allocation.reduce((s, a) => s + a.stock, 0)) },
                  { key: 'sold', header: '→ phần đã bán', className: 'num', render: (a) => vnd(a.sold), footer: () => vnd(r.allocation.reduce((s, a) => s + a.sold, 0)) },
                  { key: 'unit', header: 'Giảm / ĐVT', className: 'num', value: (a) => (a.qty ? a.amount / a.qty : null), render: (a) => (a.qty ? vnd(a.amount / a.qty) : '') },
                ]} />
                <div className="row" style={{ gap: 8, marginTop: 8, alignItems: 'center' }}>
                  <button className="btn btn-primary btn-sm" disabled={!r.amount || !r.allocation.length || Boolean(r.existing) || !partnerCode} onClick={() => void create()}>Tạo phiếu thưởng</button>
                  {r.existing ? <span className="mh-warn">Kỳ này đã có phiếu {r.existing.docNo} — chặn tính trùng (huỷ / bỏ duyệt phiếu cũ để tính lại khi có hàng trả, HĐ điều chỉnh)</span> : <span className="muted" style={{ fontSize: 12 }}>Khi duyệt: Nợ TK phải trả NCC / Có TK kho theo từng mã — tài khoản lấy ở Tài khoản ngầm định (ACC41), dòng Trả hàng NCC – Thưởng / CK cuối kỳ; giá vốn bình quân tháng tự chia cho hàng còn tồn và hàng đã bán (632).</span>}
                </div>
                {msg && <div className={`alert ${msg.ok ? 'alert-ok' : 'alert-bad'}`} style={{ marginTop: 6 }}>{msg.text}</div>}
              </div>
            </>}
          </div>
        </div>
      )}
    </>
  );
}
