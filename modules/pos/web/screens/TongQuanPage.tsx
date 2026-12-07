/** BH16 Tổng quan bán lẻ (NT-BH-008 §5 dòng 7): doanh thu, trả, thuần của nhiều cửa hàng; theo chi nhánh, hình thức, giờ, mặt hàng bán chạy. */
// [2026-11-30 03:05 PM Võ Hoàng] NGHIEM-THU — NT-BH-075: BH16 thành bảng điều hành — thẻ số so kỳ (3 lựa chọn), thẻ "Theo kênh" có biểu đồ tự vẽ, lãi gộp tạm tính, trần 92 ngày (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, Loading, PageHeader, errorText, useApi, useQuery, type GridColumn, NgayInput } from '@bizcity/ui-kit';
import { M, RangeLayout, usePage, useRange, vnd } from '../lib';
import { duGio, thanhNgang } from './tong-quan/bieu-do';
import { CotGio, TheBieuDo, ThanhNgang } from './tong-quan/TheBieuDo';

type Col<T> = GridColumn<T> & { title?: string };
type Compare = 'month' | 'prev' | 'year';
const COMPARE: Record<Compare, string> = { month: 'Cùng kỳ tháng trước', prev: 'Kỳ liền trước', year: 'Cùng kỳ năm trước' };

type Dash = {
  orderCount: number; total: number; taxTotal: number; returnCount: number; returnTotal: number; net: number; avgOrder: number | null;
  byBranch: { code: string; name: string; orders: number; total: number; returnTotal: number; net: number }[];
  byPayment: { method: string; name: string; amount: number }[];
  bySaleSource: { code: string; name: string; orders: number; total: number }[];
  byHour: { hour: number; orders: number; total: number }[];
  topProducts: { sku: string; name: string; qty: number; total: number }[];
  compare: { mode: Compare; from: string; to: string; orderCount: number; total: number; returnCount: number; returnTotal: number; net: number; avgOrder: number | null };
};
type Metrics = {
  orders: number; revenue: number; discount: number; returns: number; net: number; avgOrder: number | null; customers: number; newCustomers: number;
  netBeforeTax: number; cost: number; grossProfit: number; margin: number | null; provisional: number; uncosted: number;
};
type Kpi = Metrics & { onlineNet: number; onlineShare: number | null };
type Shop = { branchCode: string; orders: number; revenue: number; returns: number; net: number; grossProfit: number };
type Top = { sku: string; name: string; qty: number; revenue: number };
type ChannelRow = Metrics & {
  code: string; name: string; kind: 'online' | 'offline' | ''; share: number | null; prevOrders: number; prevNet: number; netChange: number | null; ordersChange: number | null;
  top: Top[]; shops: Shop[];
};
type DayRow = { date: string; online: number; offline: number };
type ChannelDash = {
  kpi: Kpi; prevKpi: Kpi; change: Record<string, number | null>; channels: ChannelRow[]; byDay: DayRow[];
  range: { from: string; to: string }; compare: { mode: Compare; from: string; to: string }; phieuBan: 'ok' | 'unavailable';
};

const ONLINE = 'var(--brand-600, #1f66a3)';
const OFFLINE = 'var(--accent, #7cc4f2)';
const dmy = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const rangeText = (r: { from: string; to: string }) => (r.from === r.to ? dmy(r.from) : `${dmy(r.from)} – ${dmy(r.to)}`);
const pctText = (n: number | null | undefined) => (n === null || n === undefined ? '' : `${n.toLocaleString('vi-VN')} %`);
const pct = (cur: number | null, prev: number | null) => (cur === null || prev === null || !prev ? null : Math.round(((cur - prev) / Math.abs(prev)) * 1000) / 10);
const costNote = (r: { provisional: number; uncosted: number }) => [r.provisional ? `tạm tính ${r.provisional}` : '', r.uncosted ? `chưa có giá vốn ${r.uncosted}` : ''].filter(Boolean).join(' · ');

/** Mũi tên tăng / giảm so kỳ so; `points` = chênh lệch điểm % (tỷ lệ), không phải % thay đổi; `zero` = kỳ này cũng bằng 0 (không ghi "mới"). */
function Delta({ change, points, hasPrev, zero }: { change: number | null; points?: boolean; hasPrev: boolean; zero?: boolean }) {
  if (change === null) return <span className="muted" style={{ fontSize: 12 }} title="Kỳ so bằng 0 — không tính được %">{hasPrev || zero ? '' : 'mới'}</span>;
  const color = change > 0 ? 'var(--ok)' : change < 0 ? 'var(--bad)' : 'var(--ink-500)';
  return <span style={{ color, fontSize: 12, fontWeight: 600 }}>{change > 0 ? '↑' : change < 0 ? '↓' : '→'} {Math.abs(change).toLocaleString('vi-VN')}{points ? ' điểm %' : ' %'}</span>;
}

type TileItem = { key: string; label: string; value: string; prev: string; change: number | null; hasPrev: boolean; title: string; points?: boolean; note?: string };
function Tiles({ items, compare }: { items: TileItem[]; compare: { mode: Compare; from: string; to: string } }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8, margin: '6px 0 10px' }}>
      {items.map((t) => (
        <div key={t.key} className="card card-body" style={{ padding: '8px 10px', margin: 0 }} title={`${t.title}\nKỳ so (${COMPARE[compare.mode].toLowerCase()} ${rangeText(compare)}): ${t.prev}`}>
          <div className="muted" style={{ fontSize: 12 }}>{t.label}</div>
          <div style={{ fontSize: 18, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{t.value}</div>
          <div><Delta change={t.change} points={t.points} hasPrev={t.hasPrev} zero={t.value === '0' || t.value === '—'} /> <span className="muted" style={{ fontSize: 12 }}>kỳ so {t.prev}</span></div>
          {t.note && <div style={{ fontSize: 12, color: 'var(--warn)' }}>{t.note}</div>}
        </div>
      ))}
    </div>
  );
}

const branchCols: GridColumn<Dash['byBranch'][number]>[] = [
  { key: 'code', header: 'Chi nhánh', type: 'code', width: 90 }, { key: 'name', header: 'Tên', width: 200 },
  { key: 'orders', header: 'Số đơn', type: 'number', sum: true, width: 80 }, { key: 'total', header: 'Doanh thu', type: 'money', sum: true, width: 120 },
  { key: 'returnTotal', header: 'Trả hàng', type: 'money', sum: true, width: 110 }, { key: 'net', header: 'Thuần', type: 'money', sum: true, width: 120 },
];
const payCols: GridColumn<Dash['byPayment'][number]>[] = [{ key: 'name', header: 'Hình thức', width: 180 }, { key: 'amount', header: 'Số tiền', type: 'money', sum: true, width: 130 }];
const hourCols: GridColumn<Dash['byHour'][number]>[] = [
  { key: 'hour', header: 'Giờ', width: 70, value: (h) => `${String(h.hour).padStart(2, '0')}:00` },
  { key: 'orders', header: 'Số đơn', type: 'number', sum: true, width: 80 }, { key: 'total', header: 'Doanh thu', type: 'money', sum: true, width: 120 },
];
const topCols: GridColumn<Dash['topProducts'][number]>[] = [
  { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 }, { key: 'name', header: 'Tên hàng', width: 240 },
  { key: 'qty', header: 'SL (ĐVT nhỏ nhất)', type: 'qty', sum: true, width: 110 }, { key: 'total', header: 'Doanh thu', type: 'money', sum: true, width: 120 },
];

type Tab = 'tong-quan' | 'kenh' | 'bill-thieu';
const TABS: [Tab, string][] = [['tong-quan', 'Tổng quan'], ['kenh', 'Theo kênh'], ['bill-thieu', 'Số bill bị thiếu']];

// [2026-12-03 05:55 PM Võ Hoàng] NGHIEM-THU — NT-BH-083 C3 / C4: Số bill bị thiếu thành thẻ riêng; "So với" / "Loại kênh" ra khỏi bảng tham số, đặt trên
// nội dung thẻ (đổi là xem lại luôn) — hết nhãn tóm tắt bị nút Tìm kiếm đè trên thanh lọc gọn (đóng góp)
export function TongQuanPage() {
  const r = useRange();
  const [tab, setTab] = useState<Tab>('tong-quan');
  const [compare, setCompare] = useState<Compare>('month');
  const [kind, setKind] = useState('');
  const query = { ...r.applied, compare, kind };
  const opts = tab === 'bill-thieu' ? null : (
    <div style={{ display: 'flex', gap: 12, alignItems: 'center', fontSize: 13 }}>
      <label style={{ display: 'flex', gap: 6, alignItems: 'center' }} title="Kỳ để so: mũi tên ↑↓ trên thẻ số = (kỳ này − kỳ so) ÷ kỳ so × 100">
        <span className="muted">So với</span>
        <select className="input" style={{ height: 28, width: 'auto' }} value={compare} onChange={(e) => setCompare(e.target.value as Compare)}>
          {(Object.keys(COMPARE) as Compare[]).map((k) => <option key={k} value={k}>{COMPARE[k]}</option>)}
        </select>
      </label>
      {tab === 'kenh' && (
        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }} title="Chỉ kênh online / offline (khai loại kênh ở BH22)">
          <span className="muted">Loại kênh</span>
          <select className="input" style={{ height: 28, width: 'auto' }} value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">Tất cả</option><option value="online">Online</option><option value="offline">Offline</option>
          </select>
        </label>
      )}
    </div>
  );
  return (
    <div>
      <PageHeader helpKey="pos-tong-quan" title="Tổng quan bán lẻ" code="BH16" subtitle="Bảng điều hành bán lẻ: thẻ số so kỳ trước, biểu đồ theo giờ, hình thức thanh toán, chi nhánh, mặt hàng; theo kênh bán (lãi gộp); số bill bị thiếu. Kỳ tối đa 92 ngày." />
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', margin: '8px 0' }}>
        <div className="tabs" role="tablist" style={{ flex: 1, minWidth: 0 }}>
          {TABS.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={`tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>{label}</button>)}
        </div>
        {opts}
      </div>
      {tab === 'bill-thieu' ? <SoBillThieu /> : (
        <RangeLayout r={r} id="pos-tong-quan">
          {tab === 'kenh' ? <TheoKenh query={query} /> : <TongQuan query={query} />}
        </RangeLayout>
      )}
    </div>
  );
}

function TongQuan({ query }: { query: Record<string, string> }) {
  const { kind: _kind, ...q } = query;
  const res = usePage<Dash>('dashboard', '/admin/dashboard', q);
  const d = res.data?.data;
  if (res.isLoading) return <Loading />;
  if (res.error) return <ErrorBox error={errorText(res.error)} />;
  if (!d) return null;
  const c = d.compare;
  const has = (v: number) => v !== 0;
  return (
    <>
      <Tiles compare={c} items={[
        { key: 'n', label: 'Số đơn', value: vnd(d.orderCount) || '0', prev: vnd(c.orderCount) || '0', change: pct(d.orderCount, c.orderCount), hasPrev: has(c.orderCount), title: 'Số đơn máy bán đã hoàn tất trong kỳ' },
        { key: 't', label: 'Doanh thu', value: vnd(d.total) || '0', prev: vnd(c.total) || '0', change: pct(d.total, c.total), hasPrev: has(c.total), title: 'Tiền khách phải trả của đơn hoàn tất (gồm thuế, sau khuyến mại)' },
        { key: 'a', label: 'Đơn trung bình', value: vnd(d.avgOrder) || '—', prev: vnd(c.avgOrder) || '—', change: pct(d.avgOrder, c.avgOrder), hasPrev: Boolean(c.avgOrder), title: 'Doanh thu ÷ số đơn' },
        { key: 'r', label: `Trả hàng (${d.returnCount} phiếu)`, value: vnd(d.returnTotal) || '0', prev: vnd(c.returnTotal) || '0', change: pct(d.returnTotal, c.returnTotal), hasPrev: has(c.returnTotal), title: 'Tiền hoàn của phiếu trả trong kỳ (ngày trả)' },
        { key: 'net', label: 'Thuần', value: vnd(d.net) || '0', prev: vnd(c.net) || '0', change: pct(d.net, c.net), hasPrev: has(c.net), title: 'Doanh thu − trả hàng' },
      ]} />
      {/* [2026-12-03 06:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-083 C2: 4 bảng → lưới 2×2 thẻ biểu đồ, mỗi thẻ "Xem bảng" mở bảng đầy đủ như cũ (đóng góp) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: 12 }}>
        <TheBieuDo title="Doanh thu theo giờ" hint="Doanh thu đơn hoàn tất theo giờ trong ngày (cộng cả kỳ)"
          table={<DataGrid rows={d.byHour} columns={hourCols} rowKey={(x) => String(x.hour)} storageKey="pos.tq.gio" exportName="tong-quan-ban-le-theo-gio" />}>
          <CotGio hours={duGio(d.byHour)} money={vnd} />
        </TheBieuDo>
        <TheBieuDo title="Hình thức thanh toán" hint="Số tiền khách trả theo hình thức, % trên tổng"
          table={<DataGrid rows={d.byPayment} columns={payCols} rowKey={(x) => x.method} storageKey="pos.tq.ht" exportName="tong-quan-ban-le-hinh-thuc" />}>
          <ThanhNgang money={vnd} items={thanhNgang(d.byPayment, { key: (x) => x.method, label: (x) => x.name || x.method, value: (x) => x.amount })} />
        </TheBieuDo>
        <TheBieuDo title="Top 10 chi nhánh" hint="Xếp theo thuần (doanh thu − trả hàng)"
          table={<DataGrid rows={d.byBranch} columns={branchCols} rowKey={(x) => x.code} storageKey="pos.tq.cn" exportName="tong-quan-ban-le-chi-nhanh" emptyText="Không có đơn trong kỳ" />}>
          <ThanhNgang money={vnd} items={thanhNgang(d.byBranch, { key: (x) => x.code, label: (x) => `${x.code}${x.name ? ` — ${x.name}` : ''}`, value: (x) => x.net, sub: (x) => `${x.orders} đơn · doanh thu ${vnd(x.total) || '0'} · trả ${vnd(x.returnTotal) || '0'}` })} />
        </TheBieuDo>
        <TheBieuDo title="Top 10 mặt hàng bán chạy" hint="Xếp theo doanh thu"
          table={<DataGrid rows={d.topProducts} columns={topCols} rowKey={(x) => x.sku} storageKey="pos.tq.mh" exportName="mat-hang-ban-chay" />}>
          <ThanhNgang money={vnd} items={thanhNgang(d.topProducts, { key: (x) => x.sku, label: (x) => x.name || x.sku, value: (x) => x.total, sub: (x) => `${x.sku} · SL ${vnd(x.qty) || '0'}` })} />
        </TheBieuDo>
      </div>
    </>
  );
}

// ── Thẻ "Theo kênh" (NT-BH-075) ──────────────────────────────────────────────────────────────────────────────────────────

/** Thanh ngang: thuần theo kênh xếp hạng + tỷ trọng (kênh thuần ≤ 0 không vẽ thanh). */
function ChannelBars({ rows }: { rows: ChannelRow[] }) {
  const max = Math.max(0, ...rows.map((x) => x.net));
  if (max <= 0) return <div className="muted">Chưa có doanh thu trong kỳ</div>;
  return (
    <div style={{ display: 'grid', gap: 4 }}>
      {rows.map((x) => (
        <div key={x.code} style={{ display: 'grid', gridTemplateColumns: '130px 1fr 150px', gap: 6, alignItems: 'center', fontSize: 13 }}
          title={`${x.name}: thuần ${vnd(x.net)} · ${pctText(x.share)} tổng thuần · ${x.orders} đơn`}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.name}</span>
          <span style={{ background: 'var(--line-soft, #edf1f5)', height: 14, borderRadius: 3 }}>
            <i style={{ display: 'block', height: '100%', borderRadius: 3, width: `${Math.max(0, (x.net / max) * 100)}%`, background: x.kind === 'online' ? ONLINE : OFFLINE }} />
          </span>
          <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{vnd(x.net)} <span className="muted">· {pctText(x.share)}</span></span>
        </div>
      ))}
      <Legend />
    </div>
  );
}

function Legend() {
  return (
    <div className="muted" style={{ fontSize: 12, display: 'flex', gap: 12, marginTop: 2 }}>
      <span><i style={{ display: 'inline-block', width: 10, height: 10, background: ONLINE, marginRight: 4 }} />Online</span>
      <span><i style={{ display: 'inline-block', width: 10, height: 10, background: OFFLINE, marginRight: 4 }} />Offline</span>
    </div>
  );
}

/** Cột chồng doanh thu theo ngày: online (dưới) + offline (trên); trỏ cột xem số. */
function DayStack({ days }: { days: DayRow[] }) {
  const [hover, setHover] = useState<string | null>(null);
  const max = Math.max(0, ...days.map((d) => d.online + d.offline));
  if (max <= 0) return <div className="muted">Chưa có doanh thu trong kỳ</div>;
  const cur = days.find((d) => d.date === hover);
  return (
    <div>
      <div className="muted" style={{ fontSize: 12, height: 18 }}>
        {cur ? `${dmy(cur.date)}: online ${vnd(cur.online) || '0'} · offline ${vnd(cur.offline) || '0'} · cộng ${vnd(cur.online + cur.offline) || '0'}` : `Cao nhất ${vnd(max)} / ngày — trỏ cột để xem`}
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 140, borderBottom: '1px solid var(--line, #dfe5ec)' }} onMouseLeave={() => setHover(null)}>
        {days.map((d) => (
          <div key={d.date} onMouseEnter={() => setHover(d.date)} title={`${dmy(d.date)}: online ${vnd(d.online) || '0'} · offline ${vnd(d.offline) || '0'}`}
            style={{ flex: 1, minWidth: 3, height: '100%', display: 'flex', flexDirection: 'column-reverse', opacity: hover && hover !== d.date ? 0.55 : 1 }}>
            <i style={{ display: 'block', height: `${(d.online / max) * 100}%`, background: ONLINE }} />
            <i style={{ display: 'block', height: `${(d.offline / max) * 100}%`, background: OFFLINE }} />
          </div>
        ))}
      </div>
      <div className="muted" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}><span>{dmy(days[0]!.date).slice(0, 5)}</span><span>{dmy(days[days.length - 1]!.date).slice(0, 5)}</span></div>
      <Legend />
    </div>
  );
}

/** Bảng nhiệt kênh × cửa hàng: ô đậm = thuần cao (so ô cao nhất). */
function HeatMap({ rows }: { rows: ChannelRow[] }) {
  const shops = [...new Set(rows.flatMap((x) => x.shops.map((s) => s.branchCode)))].sort();
  const max = Math.max(0, ...rows.flatMap((x) => x.shops.map((s) => s.net)));
  if (!shops.length || max <= 0) return null;
  return (
    <div style={{ overflowX: 'auto' }}>
      <table className="table" style={{ fontSize: 12, minWidth: 300 }}>
        <thead><tr><th title="Kênh bán">Kênh \ Cửa hàng</th>{shops.map((s) => <th key={s} style={{ textAlign: 'right' }}>{s}</th>)}</tr></thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.code}>
              <td>{x.name}</td>
              {shops.map((s) => {
                const v = x.shops.find((y) => y.branchCode === s)?.net ?? 0;
                const a = v > 0 ? 0.12 + (v / max) * 0.6 : 0;
                return <td key={s} title={`${x.name} × ${s}: thuần ${vnd(v) || '0'}`} style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', background: a ? `rgba(31, 102, 163, ${a})` : undefined, color: a > 0.45 ? '#fff' : undefined }}>{vnd(v)}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const channelCols: Col<ChannelRow>[] = [
  { key: 'name', header: 'Kênh', width: 150, title: 'Kênh bán (danh mục BH22); đơn không mang kênh tính "Gần shop"' },
  { key: 'kind', header: 'Loại', width: 70, value: (x) => (x.kind === 'online' ? 'Online' : x.kind === 'offline' ? 'Offline' : ''), title: 'Online / offline khai ở BH22' },
  { key: 'orders', header: 'Số đơn', type: 'number', sum: true, width: 70, title: 'Đơn máy bán hoàn tất + phiếu bán BH10 đã duyệt' },
  { key: 'revenue', header: 'Doanh thu', type: 'money', sum: true, width: 115, title: 'Tiền khách phải trả (gồm thuế, sau khuyến mại) — như BH22' },
  { key: 'discount', header: 'Khuyến mại', type: 'money', sum: true, width: 100, title: 'Tiền giảm khuyến mại + voucher (gồm thuế), đã trừ trong doanh thu — như BH22' },
  { key: 'returns', header: 'Trả hàng', type: 'money', sum: true, width: 100, title: 'Tiền hoàn của phiếu trả trong kỳ, theo kênh của đơn gốc' },
  { key: 'net', header: 'Thuần', type: 'money', sum: true, width: 115, bold: true, title: 'Doanh thu − trả hàng (= Thực thu ở BH22)' },
  { key: 'share', header: 'Tỷ trọng', type: 'number', width: 70, value: (x) => x.share, render: (x) => pctText(x.share), title: 'Thuần của kênh ÷ tổng thuần × 100' },
  { key: 'avgOrder', header: 'Đơn TB', type: 'money', width: 100, title: 'Doanh thu ÷ số đơn' },
  { key: 'customers', header: 'Số khách', type: 'number', width: 70, title: 'Khách có mã đã mua ở kênh trong kỳ (khách lẻ không đếm). Một khách mua hai kênh đếm ở cả hai dòng' },
  { key: 'newCustomers', header: 'Khách mới', type: 'number', width: 75, title: 'Khách có lần mua đầu trên toàn hệ thống nằm trong kỳ (như BH23)' },
  { key: 'prevNet', header: 'Thuần kỳ so', type: 'money', sum: true, width: 115, title: 'Thuần của kênh ở kỳ so (ô "So với")' },
  { key: 'netChange', header: '± kỳ so', type: 'number', width: 80, value: (x) => x.netChange, render: (x) => <Delta change={x.netChange} hasPrev={x.prevNet !== 0} zero={x.net === 0} />, title: '(Thuần − thuần kỳ so) ÷ thuần kỳ so × 100; kỳ so = 0 → mới' },
  { key: 'netBeforeTax', header: 'Doanh thu chưa thuế', type: 'money', sum: true, width: 125, title: 'Tiền hàng chưa thuế của đơn − của hàng trả lại' },
  { key: 'cost', header: 'Giá vốn', type: 'money', sum: true, width: 110, title: 'SL (ĐVT nhỏ nhất) × giá vốn bình quân tháng của cửa hàng; gồm quà, trừ hàng trả về. Tháng chưa tính → tháng gần nhất ("tạm tính")' },
  { key: 'grossProfit', header: 'Lãi gộp', type: 'money', sum: true, width: 110, bold: true, title: 'Doanh thu chưa thuế − giá vốn' },
  { key: 'margin', header: '% lãi gộp', type: 'number', width: 75, value: (x) => x.margin, render: (x) => pctText(x.margin), title: 'Lãi gộp ÷ doanh thu chưa thuế × 100' },
  { key: 'costNote', header: 'Ghi chú giá vốn', width: 140, value: (x) => costNote(x), title: 'Số dòng tạm tính / chưa có giá vốn tháng nào' },
];
const chTopCols: Col<Top>[] = [
  { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 }, { key: 'name', header: 'Tên hàng', width: 220 },
  { key: 'qty', header: 'SL (ĐVT nhỏ nhất)', type: 'qty', sum: true, width: 110 }, { key: 'revenue', header: 'Doanh thu', type: 'money', sum: true, width: 120, title: 'Gồm thuế, chưa trừ hàng trả' },
];
const chShopCols: Col<Shop>[] = [
  { key: 'branchCode', header: 'Cửa hàng', type: 'code', width: 90 }, { key: 'orders', header: 'Số đơn', type: 'number', sum: true, width: 70 },
  { key: 'revenue', header: 'Doanh thu', type: 'money', sum: true, width: 115 }, { key: 'returns', header: 'Trả hàng', type: 'money', sum: true, width: 100 },
  { key: 'net', header: 'Thuần', type: 'money', sum: true, width: 115 }, { key: 'grossProfit', header: 'Lãi gộp', type: 'money', sum: true, width: 110 },
];

function TheoKenh({ query }: { query: Record<string, string> }) {
  const api = useApi();
  const q = Object.fromEntries(Object.entries({ ...query, view: 'channels' }).filter(([, v]) => v !== ''));
  const res = useQuery({ queryKey: ['pos-admin', 'dashboard-kenh', q], queryFn: () => api.get<ChannelDash>(`${M}/admin/dashboard`, q) });
  const [pick, setPick] = useState<string | null>(null);
  if (res.isLoading) return <Loading />;
  if (res.error) return <ErrorBox error={errorText(res.error)} />;
  const d = res.data;
  if (!d) return null;
  const k = d.kpi;
  const p = d.prevKpi;
  const ch = (key: string) => d.change[key] ?? null;
  const sel = d.channels.find((x) => x.code === pick) ?? null;
  return (
    <>
      <div className="muted" style={{ fontSize: 12 }} title="Gồm đơn máy bán và phiếu bán BH10 (cùng số BH22)">Kỳ {rangeText(d.range)} · so {COMPARE[d.compare.mode].toLowerCase()} {rangeText(d.compare)}</div>
      <Tiles compare={d.compare} items={[
        { key: 'net', label: 'Doanh thu thuần', value: vnd(k.net) || '0', prev: vnd(p.net) || '0', change: ch('net'), hasPrev: p.net !== 0, title: 'Doanh thu (gồm thuế, sau khuyến mại) − trả hàng' },
        { key: 'orders', label: 'Số đơn', value: vnd(k.orders) || '0', prev: vnd(p.orders) || '0', change: ch('orders'), hasPrev: p.orders !== 0, title: 'Đơn máy bán hoàn tất + phiếu bán BH10 đã duyệt' },
        { key: 'avg', label: 'Đơn trung bình', value: vnd(k.avgOrder) || '—', prev: vnd(p.avgOrder) || '—', change: ch('avgOrder'), hasPrev: Boolean(p.avgOrder), title: 'Doanh thu ÷ số đơn' },
        { key: 'cus', label: 'Số khách', value: vnd(k.customers) || '0', prev: vnd(p.customers) || '0', change: ch('customers'), hasPrev: p.customers !== 0, title: 'Khách có mã đã mua trong kỳ (khách lẻ không đếm)' },
        { key: 'new', label: 'Khách mới', value: vnd(k.newCustomers) || '0', prev: vnd(p.newCustomers) || '0', change: ch('newCustomers'), hasPrev: p.newCustomers !== 0, title: 'Khách có lần mua đầu trên toàn hệ thống nằm trong kỳ' },
        { key: 'onl', label: '% online', value: pctText(k.onlineShare) || '—', prev: pctText(p.onlineShare) || '—', change: ch('onlineShare'), hasPrev: p.onlineShare !== null, points: true, title: 'Thuần các kênh online ÷ tổng thuần × 100; mũi tên = chênh lệch điểm %' },
        {
          key: 'gp', label: 'Lãi gộp', value: vnd(k.grossProfit) || '0', prev: vnd(p.grossProfit) || '0', change: ch('grossProfit'), hasPrev: p.grossProfit !== 0,
          title: 'Doanh thu chưa thuế − giá vốn (bình quân tháng; tháng chưa tính → tạm tính)', note: [pctText(k.margin), costNote(k)].filter(Boolean).join(' · '),
        },
      ]} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 12 }}>
        <section className="card card-body" style={{ margin: 0 }}><b title="Thuần theo kênh, xếp từ cao xuống; % = tỷ trọng trong tổng thuần">Tỷ trọng theo kênh</b><ChannelBars rows={d.channels} /></section>
        <section className="card card-body" style={{ margin: 0 }}><b title="Doanh thu (gồm thuế, chưa trừ trả hàng) mỗi ngày, tách online / offline">Doanh thu theo ngày</b><DayStack days={d.byDay} /></section>
      </div>
      <section className="card card-body" style={{ marginTop: 10 }}><b title="Thuần của từng kênh ở từng cửa hàng; ô càng đậm càng cao">Kênh × cửa hàng</b><HeatMap rows={d.channels} /></section>
      <h3 style={{ margin: '10px 0 4px' }} title="Bấm một kênh để xem mặt hàng bán chạy và từng cửa hàng">Theo kênh</h3>
      <DataGrid rows={d.channels} columns={channelCols} rowKey={(x) => x.code} storageKey="pos.tq.kenh" exportName="tong-quan-theo-kenh" emptyText="Không có đơn trong kỳ"
        onRowClick={(x) => setPick(x.code === pick ? null : x.code)} rowClassName={(x) => (x.code === pick ? 'row-selected' : '')} />
      <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
        Giá vốn, lãi gộp chỉ xem ở đây (máy bán không có). Chi phí khuyến mại từng chương trình: <a href="/app/pos/chi-phi-km">BH24 Chi phí khuyến mại</a>.
        Bảng kênh × cửa hàng chi tiết, khai kênh: <a href="/app/pos/kenh-ban">BH22 Kênh bán hàng</a>.
        {d.phieuBan === 'unavailable' && ' Chưa gồm phiếu bán BH10 (module Phiếu bán chưa bật hoặc thiếu quyền đọc).'}
      </div>
      {sel && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: 12, marginTop: 10 }}>
          <div><h3 style={{ margin: '0 0 4px' }}>{sel.name} — 10 mặt hàng bán chạy</h3>
            <DataGrid rows={sel.top} columns={chTopCols} rowKey={(x) => x.sku} storageKey="pos.tq.kenh-mh" exportName={`mat-hang-kenh-${sel.code}`} emptyText="Không có mặt hàng" /></div>
          <div><h3 style={{ margin: '0 0 4px' }}>{sel.name} — theo cửa hàng</h3>
            <DataGrid rows={sel.shops} columns={chShopCols} rowKey={(x) => x.branchCode} storageKey="pos.tq.kenh-ch" exportName={`cua-hang-kenh-${sel.code}`} /></div>
        </div>
      )}
    </>
  );
}

// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-027: báo cáo "Số bill bị thiếu" theo cửa hàng × ngày (đóng góp)
type Missing = { branch: string; date: string; total: number; ranges: { kind: 'sale' | 'return'; from: string; to: string; count: number; reason: string }[] };
const missCols: GridColumn<Missing['ranges'][number]>[] = [
  { key: 'kind', header: 'Loại', width: 90, value: (x) => (x.kind === 'sale' ? 'Phiếu bán' : 'Phiếu hoàn') },
  { key: 'from', header: 'Từ số', type: 'code', width: 130 }, { key: 'to', header: 'Đến số', type: 'code', width: 130 },
  { key: 'count', header: 'Số lượng', type: 'number', sum: true, width: 80 }, { key: 'reason', header: 'Lý do', width: 320 },
];

/** Số máy bán đã xin trước (dải số dùng khi mất mạng) mà không đơn / phiếu hoàn nào dùng — chấp nhận hở số, có lý do (NT-BH-027 Q2). */
export function SoBillThieu() {
  const api = useApi();
  const [branch, setBranch] = useState('');
  const [date, setDate] = useState(() => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10));
  const q = useQuery({
    queryKey: ['pos-admin', 'missing-codes', branch, date], enabled: Boolean(branch && date),
    queryFn: () => api.get<Missing>(`${M}/reports/missing-codes?branch=${encodeURIComponent(branch)}&date=${date}`),
  });
  return (
    <section className="card card-body" style={{ marginTop: 14, display: 'grid', gap: 8 }}>
      <div><b title="Số máy bán đã xin trước (dùng khi mất mạng) mà chưa đơn / phiếu hoàn nào dùng, theo cửa hàng × ngày. Đơn huỷ giữ số, không tính là thiếu." style={{ cursor: 'help' }}>Số bill bị thiếu <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>ⓘ</span></b></div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <label className="row" style={{ gap: 4 }}>Cửa hàng <input className="input" style={{ width: 110 }} value={branch} placeholder="08022" onChange={(e) => setBranch(e.target.value.trim())} /></label>
        <label className="row" style={{ gap: 4 }}>Ngày <NgayInput className="input" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      </div>
      {!branch ? <span className="muted">Nhập mã cửa hàng để xem.</span> : q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : q.data && (
        <DataGrid rows={q.data.ranges} columns={missCols} rowKey={(x) => `${x.kind}-${x.from}`} storageKey="pos.tq.thieu" exportName="so-bill-bi-thieu" emptyText="Không thiếu số nào" />
      )}
    </section>
  );
}
