/**
 * BH24 Chi phí khuyến mại (phiếu NT-BH-068): mỗi chương trình khuyến mại / đợt voucher / đổi điểm — số đơn, doanh thu đơn có áp, tiền giảm,
 * số quà, giá vốn quà (bình quân tháng, "tạm tính" khi tháng chưa tính), voucher, đổi điểm, tổng chi phí, % chi phí / doanh thu. Bấm dòng →
 * theo cửa hàng → theo chứng từ. Kiểu xem theo tháng / quý và so hai giai đoạn (checklist dòng 47). Đối chiếu tổng với sổ (tham khảo).
 * Chỉ ở open-ketoan (quyền pos:report) — máy bán không có màn này vì có giá vốn.
 */
// [2026-11-29 01:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-068: màn Chi phí khuyến mại (đóng góp)
// [2026-12-22 03:23 PM Võ Hoàng] S047-20 — PR một: chữ trên màn đưa ra danh mục qua t() (công cụ i18n-convert, chữ vi trùng từng ký tự với khoá — màn vi không đổi) (đóng góp)
import { useState } from 'react';
import { useT, DataGrid, ErrorBox, Loading, PageHeader, errorText, useApi, useQuery, type GridColumn, NgayInput } from '@ketoan/ui-kit';
// [2026-12-07 11:58 AM Võ Hoàng] NGHIEM-THU — NT-BH-098 H5 (P10): kỳ trong tiêu đề Excel dd/mm/yyyy (đóng góp)
import { GoiY, M, RangeLayout, SideStats, ky, useRange, vnd } from '../lib';

type Col<T> = GridColumn<T> & { title?: string };
type Metrics = {
  orders: number; revenue: number; discount: number; giftQty: number; giftCost: number; voucherCount: number; voucherAmount: number;
  pointsValue: number; cost: number; ratio: number | null; provisional: number; uncosted: number;
};
type ProgramRow = Metrics & { key: string; kind: string; name: string; brandVoucher: boolean; shops: string };
type ShopRow = Metrics & { key: string; branchCode: string; name: string };
type DocRow = {
  rowKey: string; source: string; refId: string; refCode: string; originalCode: string; kind: 'sale' | 'return'; date: string; branchCode: string; applied: boolean;
  revenue: number; discount: number; giftQty: number; giftCost: number; provisional: number; uncosted: number; voucherCount: number; voucherAmount: number;
  brandVoucher: boolean; pointsValue: number; cost: number;
};
type PivotRow = { key: string; kind: string; name: string; branchCode: string; values: Record<string, number>; total: number };
type CompareRow = {
  key: string; kind: string; name: string; orders1: number; orders2: number; revenue1: number; revenue2: number; cost1: number; cost2: number;
  ratio1: number | null; ratio2: number | null; costDiff: number; costPct: number | null; ordersDiff: number; revenueDiff: number;
};
type Rec = { accounts: string[]; rows: { account: string; debit: number; credit: number; net: number }[]; debit: number; credit: number; net: number; report: number; diff: number; error?: string };
type Meta = { totals?: Metrics & { first?: Metrics; second?: Metrics }; periods?: string[]; phieuBan?: string; voucher?: string; reconcile?: { gift: Rec | null; discount: Rec | null } };

const KIND: Record<string, string> = { promo: 'Khuyến mại', voucher: 'Voucher', loyalty: 'Đổi điểm' };
const METRIC: Record<string, string> = {
  cost: 'Tổng chi phí', orders: 'Số đơn', revenue: 'Doanh thu đơn có áp', discount: 'Tiền giảm', giftQty: 'Số quà', giftCost: 'Giá vốn quà',
  voucherAmount: 'Voucher đã dùng', pointsValue: 'Giá trị đổi điểm',
};
const pctText = (n: number | null | undefined) => (n === null || n === undefined ? '' : `${n.toLocaleString('vi-VN')} %`);
const LS = 'pos.chi-phi-km.tk';
const readAcc = (): { gift: string; discount: string } => {
  try { return JSON.parse(localStorage.getItem(LS) ?? '') as { gift: string; discount: string }; } catch { return { gift: '', discount: '' }; }
};
const saveAcc = (v: { gift: string; discount: string }) => {
  try {
    localStorage.setItem(LS, JSON.stringify(v));
  } catch {
    // nuot-loi: trình duyệt chặn lưu (cửa sổ riêng tư) — chỉ là nhớ TK đã gõ, lần sau gõ lại
  }
};

const costNote = (r: { provisional: number; uncosted: number }) => [r.provisional ? `tạm tính ${r.provisional}` : '', r.uncosted ? `chưa có giá vốn ${r.uncosted}` : ''].filter(Boolean).join(' · ');

/** `overlap`: bảng nhiều chương trình — một đơn có thể ở nhiều dòng nên không cộng số đơn / doanh thu ở dòng tổng (xem ô KPI). */
function metricCols<T extends Metrics>(overlap = false): Col<T>[] {
  return [
    { key: 'orders', header: 'Số đơn', type: 'number', sum: !overlap, width: 70, title: 'Số đơn máy bán / phiếu bán BH10 có áp (đơn trả cả đơn không tính)' },
    { key: 'revenue', header: 'Doanh thu đơn có áp', type: 'money', sum: !overlap, width: 120, title: overlap ? 'Tiền khách phải trả của cả chứng từ có áp (gồm thuế). Một đơn áp nhiều chương trình hiện ở nhiều dòng — tổng không trùng xem ô phía trên' : 'Tiền khách phải trả của cả chứng từ có áp (gồm thuế)' },
    { key: 'discount', header: 'Tiền giảm', type: 'money', sum: true, width: 100, title: 'Tiền giảm theo chương trình trên đơn (gồm thuế) — cùng số với BH18' },
    { key: 'giftQty', header: 'Số quà', type: 'qty', sum: true, width: 70, title: 'Số quà quy ĐVT nhỏ nhất; quà trả lại trừ ở ngày trả' },
    { key: 'giftCost', header: 'Giá vốn quà', type: 'money', sum: true, width: 110, title: 'Số quà × giá vốn bình quân tháng bán của cửa hàng; tháng chưa tính → tháng gần nhất có giá ("tạm tính")' },
    { key: 'costNote', header: 'Ghi chú giá vốn', width: 130, value: (r) => costNote(r), title: 'Số dòng quà tạm tính / chưa có giá vốn tháng nào' },
    { key: 'voucherAmount', header: 'Voucher đã dùng', type: 'money', sum: true, width: 110, title: 'Tiền voucher thực trừ (module Voucher). Voucher hãng không cộng vào chi phí' },
    { key: 'pointsValue', header: 'Giá trị đổi điểm', type: 'money', sum: true, width: 110, title: 'Đổi quà = giá vốn quà; đổi voucher = số tiền đã trừ trên đơn' },
    { key: 'cost', header: 'Tổng chi phí', type: 'money', sum: true, width: 120, bold: true, title: 'Tiền giảm + giá vốn quà + voucher TGS + giá trị đổi điểm' },
    { key: 'ratio', header: 'Chi phí / DT', type: 'number', width: 80, value: (r) => r.ratio, render: (r) => pctText(r.ratio), title: 'Tổng chi phí ÷ doanh thu đơn có áp × 100' },
  ];
}

const programCols: Col<ProgramRow>[] = [
  { key: 'kind', header: 'Loại', width: 90, value: (r) => KIND[r.kind] ?? r.kind, title: 'Khuyến mại (BH18) / Voucher (đợt BH21) / Đổi điểm (BH19)' },
  { key: 'key', header: 'Mã', type: 'code', width: 130, title: 'Mã chương trình (BH18) hoặc V:<đợt voucher>' },
  { key: 'name', header: 'Chương trình / đợt', width: 220, render: (r) => <>{r.name}{r.brandVoucher && <span className="badge badge-gray" title="Voucher hãng — hãng trả lại, không tính vào chi phí"> hãng</span>}</>, value: (r) => r.name },
  ...metricCols<ProgramRow>(true),
  { key: 'shops', header: 'Cửa hàng', width: 120, title: 'Các cửa hàng có phát sinh' },
];
const shopCols: Col<ShopRow>[] = [{ key: 'branchCode', header: 'Cửa hàng', type: 'code', width: 90 }, ...metricCols<ShopRow>()];
const docCols: Col<DocRow>[] = [
  { key: 'date', header: 'Ngày', type: 'date', width: 90 },
  { key: 'refCode', header: 'Chứng từ', type: 'code', width: 130, title: 'Số đơn máy bán / phiếu bán BH10 / phiếu trả' },
  { key: 'kind', header: 'Loại', width: 70, value: (r) => (r.kind === 'return' ? 'Trả lại' : 'Bán') },
  { key: 'originalCode', header: 'Đơn gốc', type: 'code', width: 120, title: 'Chứng từ bán gốc của phiếu trả' },
  { key: 'source', header: 'Nguồn', width: 80, value: (r) => (r.source === 'pos' ? 'Máy bán' : 'BH10') },
  { key: 'revenue', header: 'Doanh thu', type: 'money', sum: true, width: 110 },
  { key: 'discount', header: 'Tiền giảm', type: 'money', sum: true, width: 100 },
  { key: 'giftQty', header: 'Số quà', type: 'qty', sum: true, width: 70 },
  { key: 'giftCost', header: 'Giá vốn quà', type: 'money', sum: true, width: 110 },
  { key: 'costNote', header: 'Ghi chú giá vốn', width: 120, value: (r) => costNote(r) },
  { key: 'voucherAmount', header: 'Voucher', type: 'money', sum: true, width: 100 },
  { key: 'pointsValue', header: 'Đổi điểm', type: 'money', sum: true, width: 100 },
  { key: 'cost', header: 'Tổng chi phí', type: 'money', sum: true, width: 110, bold: true },
];
const compareCols: Col<CompareRow>[] = [
  { key: 'kind', header: 'Loại', width: 90, value: (r) => KIND[r.kind] ?? r.kind },
  { key: 'key', header: 'Mã', type: 'code', width: 130 }, { key: 'name', header: 'Chương trình / đợt', width: 200 },
  { key: 'orders1', header: 'Số đơn kỳ 1', type: 'number', sum: true, width: 80 }, { key: 'orders2', header: 'Số đơn kỳ 2', type: 'number', sum: true, width: 80 },
  { key: 'revenue1', header: 'Doanh thu kỳ 1', type: 'money', sum: true, width: 110 }, { key: 'revenue2', header: 'Doanh thu kỳ 2', type: 'money', sum: true, width: 110 },
  { key: 'cost1', header: 'Chi phí kỳ 1', type: 'money', sum: true, width: 110 }, { key: 'cost2', header: 'Chi phí kỳ 2', type: 'money', sum: true, width: 110 },
  { key: 'costDiff', header: 'Chênh chi phí', type: 'money', sum: true, width: 110, bold: true, title: 'Chi phí kỳ 2 − kỳ 1' },
  { key: 'costPct', header: '% chênh', type: 'number', width: 80, value: (r) => r.costPct, render: (r) => pctText(r.costPct), title: '(Kỳ 2 − kỳ 1) ÷ kỳ 1 × 100' },
  { key: 'ratio1', header: 'CP / DT kỳ 1', type: 'number', width: 80, value: (r) => r.ratio1, render: (r) => pctText(r.ratio1) },
  { key: 'ratio2', header: 'CP / DT kỳ 2', type: 'number', width: 80, value: (r) => r.ratio2, render: (r) => pctText(r.ratio2) },
];

function useReport<T>(name: string, query: Record<string, string>, enabled = true) {
  const api = useApi();
  const q = Object.fromEntries(Object.entries(query).filter(([, v]) => v));
  return useQuery({
    queryKey: ['pos-admin', name, q], enabled,
    queryFn: () => api.getPage<T>(`${M}/reports/promo-cost`, q) as Promise<{ data: T; meta?: Meta }>,
  });
}

function RecTable({ title, rec, label }: { title: string; rec: Rec; label: string }) {
  const { t } = useT();
  return (
    <div style={{ flex: '1 1 360px' }}>
      <b>{title}</b> <span className="muted">({rec.accounts.join(', ')})</span>
      {rec.error ? <ErrorBox error={rec.error} /> : (
        /* vf-ngoai-le: đối chiếu sổ ↔ báo cáo — dòng cộng sổ và hai dòng so sánh gộp ô (đóng góp) */
        <table className="table" style={{ marginTop: 4 }}>
          <thead><tr><th>{t('ketoan:account.short')}</th><th className="num" title="Phát sinh Nợ trong kỳ">{t('ketoan:ledger.debit_movement_short')}</th><th className="num" title="Phát sinh Có trong kỳ">{t('ketoan:ledger.credit_movement_short')}</th><th className="num" title="Nợ − Có">Nợ − Có</th></tr></thead>
          <tbody>
            {rec.rows.map((r) => <tr key={r.account}><td className="mono">{r.account}</td><td className="num">{vnd(r.debit)}</td><td className="num">{vnd(r.credit)}</td><td className="num">{vnd(r.net)}</td></tr>)}
            <tr><td><b>Cộng sổ</b></td><td className="num">{vnd(rec.debit)}</td><td className="num">{vnd(rec.credit)}</td><td className="num"><b>{vnd(rec.net)}</b></td></tr>
            <tr><td colSpan={3} title="Số của báo cáo này trong cùng kỳ, cùng cửa hàng">{label}</td><td className="num"><b>{vnd(rec.report)}</b></td></tr>
            <tr><td colSpan={3}>Chênh lệch (báo cáo − sổ)</td><td className="num">{vnd(rec.diff)}</td></tr>
          </tbody>
        </table>
      )}
    </div>
  );
}

// [2026-12-03 08:55 PM Võ Hoàng] NGHIEM-THU — NT-BH-084: thành thẻ của BH18 — `embedded` bỏ tiêu đề màn, giữ dòng mô tả (đóng góp)
export function ChiPhiKmPage({ embedded = false }: { embedded?: boolean } = {}) {
  const r = useRange({ kinds: '', program: '', view: 'program', period: 'month', metric: 'cost', from2: '', to2: '' });
  const [pick, setPick] = useState<ProgramRow | null>(null);
  const [shop, setShop] = useState<ShopRow | null>(null);
  const [acc, setAcc] = useState(readAcc);
  const [accApplied, setAccApplied] = useState(readAcc);
  const a = r.applied;
  const view = a.view || 'program';
  const base = { from: a.from, to: a.to, branchCodes: a.branches, kinds: a.kinds ?? '', program: a.program ?? '' };
  const main = useReport<unknown[]>('promo-cost', {
    ...base, view, ...(view === 'period' ? { period: a.period ?? 'month', metric: a.metric ?? 'cost' } : {}),
    ...(view === 'compare' ? { from2: a.from2 ?? '', to2: a.to2 ?? '' } : {}),
    ...(view === 'program' ? { giftAccounts: accApplied.gift, discountAccounts: accApplied.discount } : {}),
  }, view !== 'compare' || Boolean(a.from2 && a.to2));
  const shops = useReport<ShopRow[]>('promo-cost-shop', { ...base, view: 'shop', key: pick?.key ?? '' }, view === 'program' && Boolean(pick));
  const docs = useReport<DocRow[]>('promo-cost-doc', { ...base, view: 'doc', key: pick?.key ?? '', branch: shop?.branchCode ?? '' }, view === 'program' && Boolean(pick && shop));
  const meta = main.data?.meta;
  const t = meta?.totals;
  const periods = meta?.periods ?? [];
  const pivotCols: Col<PivotRow>[] = [
    { key: 'kind', header: 'Loại', width: 90, value: (x) => KIND[x.kind] ?? x.kind },
    { key: 'key', header: 'Mã', type: 'code', width: 130 }, { key: 'name', header: 'Chương trình / đợt', width: 200 },
    { key: 'branchCode', header: 'Cửa hàng', type: 'code', width: 80 },
    ...periods.map((p): Col<PivotRow> => ({ key: `p_${p}`, header: p, type: a.metric === 'orders' ? 'number' : a.metric === 'giftQty' ? 'qty' : 'money', sum: true, width: 110, value: (x) => x.values[p] ?? 0 })),
    { key: 'total', header: 'Cộng', type: a.metric === 'orders' ? 'number' : a.metric === 'giftQty' ? 'qty' : 'money', sum: true, width: 120, bold: true, title: 'Cả kỳ (số đơn không đếm trùng giữa các kỳ)' },
  ];
  const set = (k: string, v: string) => r.setDraft({ ...r.draft, [k]: v });
  const rec = meta?.reconcile;
  return (
    <div>
      {/* NT-BH-099 B8 (5): trong BH18 không còn dòng mô tả (mô tả ở chú thích ô chọn Báo cáo) */}
      {embedded ? null
        : <PageHeader helpKey="pos-chi-phi-km" title="Chi phí khuyến mại" code="BH24" subtitle="Mỗi chương trình khuyến mại / đợt voucher / đổi điểm: số đơn, doanh thu đơn có áp, tiền giảm, quà (giá vốn tháng), voucher, đổi điểm, tổng chi phí, % chi phí / doanh thu. Bấm dòng để xem theo cửa hàng, rồi theo chứng từ." />}
      {/* [2026-12-07 10:55 AM Võ Hoàng] NGHIEM-THU — NT-BH-097 G3: bảng lọc ghim bên trái, số tổng xếp dọc dưới nút Tìm kiếm, bảng bên phải (đóng góp) */}
      <RangeLayout r={r} id="pos-chi-phi-km" ghim side={t && view !== 'compare' ? (
        <SideStats title="Số tổng trong kỳ" items={[
          { key: 'o', label: 'Số đơn có áp', value: t.orders, hint: 'Số đơn (trừ đơn trả) có áp ít nhất một chương trình / voucher / đổi điểm trong kỳ, theo chi nhánh đã chọn' },
          { key: 'r', label: 'Doanh thu đơn có áp', value: t.revenue, hint: 'Tổng tiền hàng sau giảm của các đơn có áp' },
          { key: 'c', label: `Tổng chi phí (${pctText(t.ratio) || '—'} doanh thu)`, value: t.cost, tone: 'warn', hint: 'Tiền giảm + giá vốn quà + voucher + đổi điểm; % = tổng chi phí / doanh thu đơn có áp' },
          { key: 'g', label: `Giá vốn quà (${t.giftQty} quà)`, value: t.giftCost, hint: 'Số quà × giá vốn tháng của mã quà' },
          { key: 'u', label: 'Dòng quà tạm tính / chưa có giá vốn', value: t.provisional + t.uncosted, tone: t.provisional + t.uncosted ? 'warn' : 'ok', hint: 'Dòng quà chưa có giá vốn tháng (tạm tính theo giá gần nhất hoặc chưa có giá)' },
        ]} />
      ) : undefined} more={(
        <>
          <label className="rp-field">
            <span>Kiểu xem</span>
            <select className="input" value={r.draft.view ?? 'program'} onChange={(e) => set('view', e.target.value)}>
              <option value="program">Theo chương trình</option><option value="period">Theo giai đoạn (tháng / quý)</option><option value="compare">So hai giai đoạn</option>
            </select>
          </label>
          <label className="rp-field">
            <span>Loại</span>
            <select className="input" value={r.draft.kinds ?? ''} onChange={(e) => set('kinds', e.target.value)}>
              <option value="">Tất cả</option><option value="promo">Khuyến mại</option><option value="voucher">Voucher</option><option value="loyalty">Đổi điểm</option>
            </select>
          </label>
          <label className="rp-field">
            <span>Chương trình (mã / tên)</span>
            <input className="input" value={r.draft.program ?? ''} placeholder="Gõ một phần mã hoặc tên" onChange={(e) => set('program', e.target.value)} />
          </label>
          {r.draft.view === 'period' && (
            <>
              <label className="rp-field">
                <span>Giai đoạn</span>
                <select className="input" value={r.draft.period ?? 'month'} onChange={(e) => set('period', e.target.value)}><option value="month">Theo tháng</option><option value="quarter">Theo quý</option></select>
              </label>
              <label className="rp-field">
                <span>Chỉ tiêu</span>
                <select className="input" value={r.draft.metric ?? 'cost'} onChange={(e) => set('metric', e.target.value)}>
                  {Object.entries(METRIC).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </label>
            </>
          )}
          {r.draft.view === 'compare' && (
            <>
              <label className="rp-field"><span>Kỳ 2 — từ ngày</span><NgayInput className="input" value={r.draft.from2 ?? ''} onChange={(e) => set('from2', e.target.value)} /></label>
              <label className="rp-field"><span>Kỳ 2 — đến ngày</span><NgayInput className="input" value={r.draft.to2 ?? ''} onChange={(e) => set('to2', e.target.value)} /></label>
            </>
          )}
        </>
      )}>
        {view === 'compare' && !(a.from2 && a.to2) && <p className="muted">Chọn Kỳ 2 ở Tất cả bộ lọc rồi bấm Tìm kiếm.</p>}
        {main.isLoading ? <Loading /> : main.error ? <ErrorBox error={errorText(main.error)} /> : view === 'period' ? (
          <DataGrid rows={(main.data?.data ?? []) as PivotRow[]} columns={pivotCols as GridColumn<PivotRow>[]} rowKey={(x) => `${x.key}|${x.branchCode}`} storageKey={`pos.chi-phi-km.gd.${periods.length}`}
            maxHeight="60vh" emptyText="Không có chi phí khuyến mại trong kỳ" exportName="chi-phi-km-theo-giai-doan"
            exportTitle={`Chi phí khuyến mại theo ${a.period === 'quarter' ? 'quý' : 'tháng'} — ${METRIC[a.metric ?? 'cost']} — ${ky(a.from, a.to)}`} />
        ) : view === 'compare' ? (
          <DataGrid rows={(main.data?.data ?? []) as CompareRow[]} columns={compareCols as GridColumn<CompareRow>[]} rowKey={(x) => x.key} storageKey="pos.chi-phi-km.so"
            maxHeight="60vh" emptyText="Không có chi phí khuyến mại ở hai kỳ" exportName="chi-phi-km-so-hai-ky"
            exportTitle={`So chi phí khuyến mại: kỳ 1 ${ky(a.from, a.to)}, kỳ 2 ${ky(a.from2, a.to2)}`} />
        ) : (
          <>
            <DataGrid rows={(main.data?.data ?? []) as ProgramRow[]} columns={programCols as GridColumn<ProgramRow>[]} rowKey={(x) => x.key} storageKey="pos.chi-phi-km"
              onRowClick={(x) => { setPick(x); setShop(null); }} rowClassName={(x) => (pick?.key === x.key ? 'selected' : '')} maxHeight="44vh"
              emptyText="Không có chi phí khuyến mại trong kỳ" exportName="chi-phi-khuyen-mai" exportTitle={`Chi phí khuyến mại ${ky(a.from, a.to)}`} />
            {pick && (
              <div className="card" style={{ marginTop: 8, padding: 8 }}>
                <b>Theo cửa hàng · {pick.name} ({pick.key})</b>
                {shops.isLoading ? <Loading /> : shops.error ? <ErrorBox error={errorText(shops.error)} /> : (
                  <DataGrid rows={shops.data?.data ?? []} columns={shopCols as GridColumn<ShopRow>[]} rowKey={(x) => x.branchCode} storageKey="pos.chi-phi-km.shop"
                    onRowClick={setShop} rowClassName={(x) => (shop?.branchCode === x.branchCode ? 'selected' : '')} maxHeight="30vh"
                    exportName="chi-phi-km-theo-cua-hang" exportTitle={`Chi phí ${pick.key} theo cửa hàng ${ky(a.from, a.to)}`} />
                )}
                {shop && (
                  <>
                    <b>Theo chứng từ · {shop.branchCode}</b>
                    {docs.isLoading ? <Loading /> : docs.error ? <ErrorBox error={errorText(docs.error)} /> : (
                      <DataGrid rows={docs.data?.data ?? []} columns={docCols as GridColumn<DocRow>[]} rowKey={(x) => `${x.source}|${x.refId}|${x.kind}`} storageKey="pos.chi-phi-km.ct"
                        maxHeight="30vh" exportName="chi-phi-km-theo-chung-tu" exportTitle={`Chi phí ${pick.key} — ${shop.branchCode} theo chứng từ ${ky(a.from, a.to)}`} />
                    )}
                  </>
                )}
              </div>
            )}
            <div className="card" style={{ marginTop: 8, padding: 8 }}>
              <b title="Đặt tổng của báo cáo cạnh phát sinh tài khoản trong kỳ — chỉ để tham khảo cho tới khi bút toán có chiều chương trình">Đối chiếu sổ (tham khảo)</b>
              <div style={{ display: 'flex', gap: 8, alignItems: 'end', flexWrap: 'wrap', marginTop: 4 }}>
                <label className="rp-field" title="Đầu số tài khoản kế toán dùng ghi giá vốn quà khuyến mại (xem quy tắc hạch toán của lý do quà kèm mua), cách nhau dấu phẩy">
                  <span>TK chi phí quà</span>
                  <input className="input" value={acc.gift} placeholder="Đầu số TK, cách nhau dấu phẩy" onChange={(e) => setAcc({ ...acc, gift: e.target.value })} />
                </label>
                <label className="rp-field" title="Đầu số tài khoản chiết khấu / giảm trừ doanh thu, cách nhau dấu phẩy">
                  <span>TK chiết khấu</span>
                  <input className="input" value={acc.discount} placeholder="Đầu số TK, cách nhau dấu phẩy" onChange={(e) => setAcc({ ...acc, discount: e.target.value })} />
                </label>
                <button className="btn" onClick={() => { saveAcc(acc); setAccApplied(acc); }} title="Đọc phát sinh của các TK trong kỳ, cùng cửa hàng đã lọc">Đối chiếu</button>
              </div>
              {rec && (
                <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginTop: 6 }}>
                  {rec.gift && <RecTable title="Chi phí quà" rec={rec.gift} label="Báo cáo: giá vốn quà + đổi quà" />}
                  {rec.discount && <RecTable title="Chiết khấu" rec={rec.discount} label="Báo cáo: tiền giảm + voucher TGS + đổi voucher (gồm thuế)" />}
                </div>
              )}
              <p className="muted" style={{ marginTop: 4 }} title="Tiền giảm của báo cáo gồm thuế, sổ ghi chưa thuế; tiền giảm khuyến mại hiện trừ thẳng doanh thu; sổ chưa có chiều chương trình (đối chiếu từng chương trình làm ở đợt sau).">Chỉ tham khảo (rê chuột xem vì sao).</p>
            </div>
          </>
        )}
        <div className="muted" style={{ fontSize: 12 }}>
          <GoiY text={'Kỳ theo ngày bán / ngày phiếu / ngày dùng voucher / ngày trả. Giá vốn quà = số quà (ĐVT nhỏ nhất) × giá vốn bình quân tháng của cửa hàng; tháng chưa tính giá vốn → tạm lấy tháng gần nhất có giá (ghi "tạm tính"). Voucher hãng hiện số tiền nhưng không cộng vào chi phí (hãng trả lại).'} />
          {meta?.phieuBan === 'unavailable' && <b> Chưa gồm phiếu BH10 (chưa bật module hoặc chưa có quyền xem).</b>}
          {meta?.voucher === 'unavailable' && <b> Voucher lấy theo đơn máy bán (chưa đọc được module Voucher).</b>}
        </div>
      </RangeLayout>
    </div>
  );
}
