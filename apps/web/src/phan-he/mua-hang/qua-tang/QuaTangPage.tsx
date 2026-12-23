/**
 * QUÀ TẶNG (MH09) — sổ nhập-xuất-tồn quà theo mã, nguồn (NCC tặng theo chương trình / ngoài hợp đồng / TGS tự mua / KM
 * người tiêu dùng kèm hoá đơn mua), chương trình, có / không VAT, chi nhánh — từ chứng từ mua hàng đã duyệt (nhận quà, xuất
 * quà tặng, dòng quà trên phiếu nhập); đối chiếu: xuất vượt tồn, số quà nhận so với số được hưởng theo chương trình.
 */
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { giftPlan } from '@bizcity/mua-hang-domain';
import { api, errorText } from '@/lib/api';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Loading } from '@/components/ui';
import { GIFT_SOURCE, P, useMuaHang, useNames, vnd } from '../du-lieu';
import { dmy } from '../chung';
import '../mua-hang.css';
import { NgayInput } from '@/components/NgayInput';
import { BangNho } from '@/components/khung';

interface GiftRow { sku: string; name: string; branchCode: string; source: string; program: string; hasVat: boolean; openQty: number; inQty: number; outQty: number; onHand: number; unitValue: number; docs: string[] }
interface Budget { policy: string; name: string; program: string; amount: number; bought: number; used: number; left: number; pct: number }

export function QuaTangPage() {
  const { data } = useMuaHang();
  const names = useNames();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const q = useQuery({ queryKey: ['mua-hang', 'gifts', from, to], queryFn: () => api.get<{ rows: GiftRow[]; budgets: Budget[] }>(`${P}/gifts`, { from: from || undefined, to: to || undefined }) });
  const [group, setGroup] = useState<'detail' | 'source' | 'program'>('detail');
  const rows = q.data?.rows ?? [];
  const budgets = q.data?.budgets ?? [];
  const over = rows.filter((r) => r.onHand < 0);
  // Cùng phép tính quà theo chương trình với phiếu nhập (giftPlan): nhãn theo từng mặt hàng.
  const entitlement = useMemo(() => (data ? data.docs.filter((d) => d.kind === 'receipt' && d.status === 'approved')
    .flatMap((d) => giftPlan(d, data.policies).map((g) => ({ doc: d.docNo, name: g.policy.name, expected: g.expected, got: g.got }))) : []), [data]);
  const grouped = useMemo(() => {
    if (group === 'detail') return null;
    const m = new Map<string, { key: string; inQty: number; outQty: number; value: number }>();
    for (const r of rows) {
      const k = group === 'source' ? `${GIFT_SOURCE[r.source] ?? r.source} · ${r.hasVat ? 'có VAT' : 'không VAT'}` : r.program || '(không chương trình)';
      const x = m.get(k) ?? { key: k, inQty: 0, outQty: 0, value: 0 };
      x.inQty += r.inQty; x.outQty += r.outQty; x.value += Math.max(0, r.onHand) * r.unitValue; m.set(k, x);
    }
    return [...m.values()];
  }, [rows, group]);
  const outs = (data?.docs ?? []).filter((d) => d.kind === 'gift_out' && d.status === 'approved');
  return (
    <>
      <PageHeader title="Quà tặng" code="MH09" helpKey="mua-hang-qua-tang" subtitle="Nhập - xuất - tồn quà theo nguồn, chương trình, VAT, chi nhánh; đối chiếu số được hưởng, cảnh báo thiếu / thừa / xuất vượt" />
      <div className="row" style={{ gap: 8, marginBottom: 8, alignItems: 'center' }}>
        <span style={{ fontSize: 13 }}>Kỳ báo cáo</span><NgayInput className="input" value={from} onChange={(e) => setFrom(e.target.value)} /> <span>→</span> <NgayInput className="input" value={to} onChange={(e) => setTo(e.target.value)} />
        <span className="muted" style={{ fontSize: 12 }}>Trống = toàn bộ. Có "từ ngày" thì tách tồn đầu kỳ.</span>
      </div>
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {q.isLoading ? <Loading /> : <>
        <div className="kpis">
          <div className="card kpi"><div className="label" title="Quà NCC tặng theo chương trình, ngoài hợp đồng và quà kèm hoá đơn mua (KM người tiêu dùng)">Quà NCC tặng (chương trình, ngoài HĐ, kèm HĐ mua)</div><div className="value">{rows.filter((r) => r.source.startsWith('ncc') || r.source === 'promo_consumer').reduce((s, r) => s + r.inQty, 0)}</div></div>
          <div className="card kpi"><div className="label">Đơn vị tự mua — có VAT / không VAT</div><div className="value">{rows.filter((r) => r.source === 'self_buy' && r.hasVat).reduce((s, r) => s + r.inQty, 0)} / {rows.filter((r) => r.source === 'self_buy' && !r.hasVat).reduce((s, r) => s + r.inQty, 0)}</div></div>
          <div className="card kpi"><div className="label">Đã xuất tặng</div><div className="value">{rows.reduce((s, r) => s + r.outQty, 0)}</div></div>
          <div className="card kpi"><div className="label">Giá trị tồn quà</div><div className="value">{vnd(rows.reduce((s, r) => s + Math.max(0, r.onHand) * r.unitValue, 0))}</div></div>
        </div>
        {budgets.filter((b) => b.bought > b.amount).map((b) => <div key={`vuot-${b.policy}`} className="alert alert-warn" style={{ marginBottom: 6 }}>Chương trình {b.program}: đã mua / nhận {vnd(b.bought)} vượt ngân sách {vnd(b.amount)} ({vnd(b.bought - b.amount)})</div>)}
        {budgets.length > 0 && (
          <div className="card card-body" style={{ marginBottom: 8 }}>
            <h4 style={{ margin: '0 0 6px' }}>Ngân sách quà theo chương trình</h4>
            <>
            {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
            <BangNho rows={budgets} rowKey={(b) => String(b.policy)} columns={[
              { key: 'program', header: 'Chương trình', className: 'mono', render: (b) => <>{b.program} <span className="muted">{b.name}</span></> },
              { key: 'amount', header: 'Ngân sách', className: 'num', render: (b) => vnd(b.amount) },
              { key: 'bought', header: 'Đã mua / nhận', className: 'num', render: (b) => vnd(b.bought) },
              { key: 'used', header: 'Đã xuất tặng', className: 'num', render: (b) => vnd(b.used) },
              { key: 'left', header: 'Còn lại', className: 'num', render: (b) => <span className={b.left < 0 ? 'mh-bad' : ''}>{vnd(b.left)}</span> },
              { key: 'pct', header: '', noFilter: true, noSort: true, noExport: true, render: (b) => <><div className="mh-bar"><span className={b.pct > 100 ? 'over' : 'used'} style={{ width: `${Math.min(100, b.pct)}%` }} /></div></> },
            ]} />
            </>
          </div>
        )}
        {over.map((r, i) => <div key={i} className="mh-check error">⛔ Xuất vượt tồn: {r.name} tại {names.branchName(r.branchCode)} ({r.program || 'không chương trình'}) — nhập {r.inQty}, xuất {r.outQty}. Kiểm tra phiếu nhập quà chưa duyệt hoặc xuất sai chương trình.</div>)}
        {entitlement.filter((e) => e.expected !== e.got).map((e, i) => <div key={i} className="mh-check warn">⚠ {e.doc}: {e.name} — được hưởng {e.expected}, ghi nhận {e.got} ({e.got < e.expected ? `thiếu ${e.expected - e.got}` : `thừa ${e.got - e.expected}`})</div>)}
        <div className="card" style={{ marginTop: 8 }}>
          <div className="tabs">{([['detail', 'Chi tiết theo mã / chi nhánh'], ['source', 'Tổng hợp theo nguồn & VAT'], ['program', 'Tổng hợp theo chương trình']] as const).map(([k, l]) => <button key={k} className={`tab ${group === k ? 'active' : ''}`} onClick={() => setGroup(k)}>{l}</button>)}</div>
          <div className="table-wrap">
            {grouped ? (
              <>
              {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
              <BangNho rows={grouped} rowKey={(g) => String(g.key)} columns={[
                { key: 'key', header: 'Nhóm' },
                { key: 'inQty', header: 'Nhập', className: 'num' },
                { key: 'outQty', header: 'Xuất', className: 'num' },
                { key: 'inQty2', header: 'Tồn', className: 'num', render: (g) => <span className={g.inQty - g.outQty < 0 ? 'mh-bad' : ''}>{g.inQty - g.outQty}</span> },
                { key: 'value', header: 'Giá trị tồn', className: 'num', render: (g) => vnd(g.value) },
              ]} />
              </>
            ) : (
              <>
              {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
              <BangNho rows={rows} rowKey={(r, i) => String(i)} emptyText={'Chưa có quà — quà nhận ghi bằng dòng hàng tặng trên phiếu nhập ở Chứng từ mua hàng (MH11); xuất tặng lập ở Phiếu xuất kho (KHO09)'} /* [2026-12-23 04:20 PM Nguyễn Văn Thủy] LOI-HDSD-#15 — lời nhắc trỏ đúng tên phiếu hiện có (đóng góp) */ columns={[
                { key: 'sku', header: 'Mã quà', className: 'mono' },
                { key: 'name', header: 'Tên' },
                { key: 'branchCode', header: 'Chi nhánh', render: (r) => names.branchName(r.branchCode) },
                { key: 'source', header: 'Nguồn', render: (r) => GIFT_SOURCE[r.source] ?? r.source },
                { key: 'program', header: 'Chương trình', className: 'mono' },
                { key: 'hasVat', header: 'VAT', render: (r) => r.hasVat ? 'Có' : 'Không' },
                { key: 'openQty', header: 'Đầu kỳ', className: 'num', render: (r) => r.openQty || '' },
                { key: 'inQty', header: 'Nhập', className: 'num' },
                { key: 'outQty', header: 'Xuất', className: 'num' },
                { key: 'onHand', header: 'Tồn', className: 'num', render: (r) => <span className={r.onHand < 0 ? 'mh-bad' : ''}><b>{r.onHand}</b></span> },
                { key: 'unitValue', header: 'Đơn giá trị', className: 'num', render: (r) => vnd(r.unitValue) },
                { key: 'docs', header: 'Chứng từ', render: (r) => <span style={{ fontSize: 12 }}>{r.docs.join(', ')}</span> },
              ]} />
              </>
            )}
          </div>
        </div>
        {outs.length > 0 && (
          <div className="card card-body">
            <h4 style={{ margin: '0 0 6px' }}>Phiếu xuất quà tặng đã duyệt</h4>
            <>
            {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
            <BangNho rows={outs} rowKey={(d) => String(d.id)} columns={[
              { key: 'docDate', header: 'Ngày', render: (d) => dmy(d.docDate) },
              { key: 'docNo', header: 'Phiếu', className: 'mono' },
              { key: 'branchCode', header: 'Chi nhánh', render: (d) => names.branchName(d.branchCode) },
              { key: 'lines', header: 'Quà', render: (d) => d.lines.map((l) => `${l.sku} × ${l.qty}${l.program ? ` (${l.program})` : ''}`).join(', ') },
              { key: 'note', header: 'Ghi chú' },
            ]} />
            </>
          </div>
        )}
        {/* [2026-12-23 04:20 PM Nguyễn Văn Thủy] LOI-HDSD-#53 — chú thích nói đúng cách phần mềm đang ghi (quà nhận ghi 0 đồng khi dòng quà không có đơn giá) (đóng góp) */}
        <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Hạch toán hiện tại: dòng quà trên phiếu nhập (không chia vào giá vốn) nhập kho theo số lượng, giá trị 0 đồng (không ghi Có 711). Hàng tặng chia vào giá vốn: số lượng tăng, giá trị không đổi. Quà tự mua như hàng mua (có VAT thì 1331). Xuất tặng: Nợ TK chi phí của mục đích xuất / Có 1561 theo giá vốn.</div>
      </>}
    </>
  );
}
