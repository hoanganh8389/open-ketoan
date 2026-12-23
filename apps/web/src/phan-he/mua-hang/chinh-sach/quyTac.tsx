/**
 * Quy tắc của chính sách: câu tóm tắt cho người đọc (ruleText) và form nhập theo từng loại (RuleEditor) —
 * kế toán nhập bằng ô, bảng bậc; phần mềm tự lưu thành quy tắc. Thêm loại chính sách: thêm một nhánh ở cả hai hàm.
 */
import { NgayInput } from '@/components/NgayInput';
import { OTien } from './OTien';
import type { ReactNode } from 'react';
import { canRepeat, giftFlags, giftItemsOf, isRepeat, termFromRule, termText, type GiftItem, type ItemDiscount, type Policy, type PolicyKind , activationOf, activationText } from '@bizcity/mua-hang-domain';
import { BangChietKhauMa } from './BangChietKhauMa';
import { BangQuaTang } from './BangQuaTang';
import { BranchPicker } from '@/components/filters';
// [2026-12-15 Nguyễn Văn Thủy] CSTM — chính sách thương mại NCC: loại CS, bản chất KT, tham số theo loại (tài liệu 59) (đóng góp)
import { CS_LIST, CS_INFO, KT_LIST, KT_NAME, csOf, ktOf, type CsCode } from '@bizcity/mua-hang-domain';
import { purchaseApi, tenChiNhanh } from '../du-lieu';
import { ItemPicker } from '@/components/pickers';
import { ChonTim, OThang } from './ChonTim';
import { ChonHangCs } from './ChonHangCs';
import { num, parseNum } from '@/lib/format';
import { makeT, useLocale } from '@bizcity/web-shell/i18n';

const branchName = (c: string) => tenChiNhanh.get(c) ?? c;

type R = Record<string, any>;
const tr = (n: number) => `${num(Number(n) / 1e6)} triệu`;
const PERIOD: Record<string, string> = { month: 'tháng', quarter: 'quý', year: 'năm' };

/** Tóm tắt quy tắc thành câu dễ đọc. */
// [2026-11-21 Nguyễn Văn Thủy] câu nội dung kèm điều kiện kích hoạt (nếu có) (đóng góp)
export function ruleText(p: Pick<Policy, 'kind' | 'rule'> & { scope?: Policy['scope'] }): string {
  const t0 = ruleTextBase(p);
  const dk = activationText(activationOf(p));
  return t0 && dk ? `${t0} — ${dk}` : t0;
}
function ruleTextBase(p: Pick<Policy, 'kind' | 'rule'> & { scope?: Policy['scope'] }): string {
  const t = ruleTextCore(p);
  if (!t) return t;
  // Mua X tặng Y nhiều dòng: cộng dồn / áp riêng theo từng dòng.
  const f = p.kind === 'promo_gift' ? giftFlags({ rule: p.rule, scope: p.scope ?? {} }) : undefined;
  const tags = f ? [f.exclusive && (f.exclusive === f.rows ? 'áp riêng' : `${f.exclusive}/${f.rows} dòng áp riêng`), f.rows && (f.repeat === f.rows ? 'cộng dồn' : !f.repeat ? 'chỉ tặng một lần' : `${f.repeat}/${f.rows} dòng cộng dồn`)].filter(Boolean)
    : [p.rule?.apply === 'exclusive' ? 'áp riêng (không cộng chương trình khác)' : rowExclusive(p), canRepeat(p) && (isRepeat(p) ? 'cộng dồn' : 'chỉ một lần')].filter(Boolean);
  return tags.length ? `${t} — ${tags.join(', ')}` : t;
}
// [2026-11-20 khanhtd] TRA-CUU — bảng CK theo mã: số dòng áp riêng (đóng góp)
function rowExclusive(p: Pick<Policy, 'kind' | 'rule'>): string {
  if (p.kind !== 'item_discount') return '';
  const it = ((p.rule?.items ?? []) as ItemDiscount[]);
  const n = it.filter((i) => i.apply === 'exclusive').length;
  return !n ? '' : n === it.length ? 'mọi dòng áp riêng' : `${n}/${it.length} dòng áp riêng`;
}
function ruleTextCore(p: Pick<Policy, 'kind' | 'rule'> & { scope?: Policy['scope'] }): string {
  const r = p.rule as R;
  switch (p.kind) {
    case 'trade_discount': { const on = p.scope?.sku ? `trên dòng mã ${p.scope.sku}` : 'trên tổng đơn'; const min = Number(r.minOrder) ? ` khi tổng đơn từ ${num(Number(r.minOrder))}đ` : ''; return r.pct ? `Chiết khấu ${num(Number(r.pct))}% ${on}${min}` : `Chiết khấu ${num(Number(r.amount ?? 0))}đ ${on}${min}`; }
    case 'item_discount': { const it = (r.items ?? []) as R[]; return `${num(it.length)} mã hàng có chiết khấu riêng${it[0] ? ` — ví dụ ${it[0].sku}: ${it[0].pct ? `${num(Number(it[0].pct))}%` : `giảm ${num(Number(it[0].amount ?? 0))}đ / ${it[0].unit || 'ĐVT'}`}${it[0].minQty ? ` từ ${it[0].minQty}` : ''}` : ''}`; }
    case 'qty_tier': return (r.tiers ?? []).map((t: R) => `từ ${t.from}: ${num(Number(t.pct))}%`).join(' · ');
    case 'payment_discount': return `Chiết khấu thanh toán ${num(Number(r.pct))}% nếu trả đúng hạn`;
    case 'promo_gift': {
      const it = giftItemsOf({ rule: r, scope: p.scope ?? {} });
      const one = (i: GiftItem) => `mua ${i.buyQty} ${i.buyUnit || ''}${i.sku ? ` ${i.sku}` : ''} tặng ${i.getQty} ${i.getUnit || i.buyUnit || ''}${i.giftSku && i.giftSku !== i.sku ? ` ${i.giftSku}` : ''}`.replace(/\s+/g, ' ');
      const head = it.length > 1 ? `${it.length} dòng mua – tặng, ví dụ ${one(it[0]!)}` : it[0] ? one(it[0]).replace(/^m/, 'M') : 'Chưa có dòng mua – tặng';
      return `${head}${r.splitIntoCost ? ' — KM cho người bán, chia vào giá' : ' — KM cho người tiêu dùng, không chia giá'}`;
    }
    case 'period_rebate': return `Theo ${PERIOD[r.period] ?? 'kỳ'}: ` + (r.tiers ?? []).map((t: R) => `từ ${tr(t.from)}: ${num(Number(t.pct))}%`).join(' · ');
    case 'target_rebate': return `Chỉ tiêu ${PERIOD[r.period] ?? ''} ${tr(r.target)} — ` + (r.tiers ?? []).map((t: R) => `đạt ${num(Number(t.fromPct))}%: thưởng ${num(Number(t.pct))}%`).join(' · ');
    case 'stage_rebate': return (r.stages ?? []).map((s: R) => `ngày ${s.from}–${s.to}: từ ${tr(s.min)} → ${s.amount ? `${num(Number(s.amount))}đ` : `${num(Number(s.pct))}%`}`).join(' · ') + (r.mode === 'cumulative' ? ' (cộng dồn từ đầu tháng)' : ' (tính riêng từng giai đoạn)');
    case 'credit_limit': return `Hạn mức ${tr(r.limit)}${r.branches && Object.keys(r.branches).length ? ` — ${Object.entries(r.branches).map(([k, v]) => `${branchName(k)} ${tr(v as number)}`).join(', ')}` : ''}; cảnh báo khi dùng từ ${num(Number(r.warnPct ?? 90))}%`;
    case 'payment_term': return termText(termFromRule(r));
    case 'supply_target': return Object.entries(r.branches ?? {}).map(([k, v]) => `${branchName(k)} ${tr(v as number)}`).join(' · ');
    case 'lot_tracking': return r.required === false ? 'Không bắt buộc số lô' : 'Bắt buộc nhập số lô + hạn dùng khi nhập hàng; cảnh báo cận date 30-15-7 ngày';
    case 'gift_budget': return `Chương trình ${r.program}: ngân sách ${num(Number(r.amount ?? 0))}đ`;
    case 'trade_support': return tradeText(p as Policy);
  }
}

/** Quy tắc mặc định khi tạo chính sách mới. */
export function defaultRule(k: PolicyKind): R {
  return ({
    trade_discount: { pct: 5 }, item_discount: { items: [] }, qty_tier: { tiers: [{ from: 0, pct: 0 }, { from: 50, pct: 3 }] }, payment_discount: { pct: 2 },
    promo_gift: { splitIntoCost: true, items: [] }, period_rebate: { period: 'month', tiers: [{ from: 200_000_000, pct: 2 }] },
    target_rebate: { period: 'month', target: 500_000_000, tiers: [{ fromPct: 100, pct: 2 }] }, stage_rebate: { mode: 'stage', stages: [{ from: 1, to: 10, min: 100_000_000, pct: 1 }] },
    credit_limit: { limit: 500_000_000, warnPct: 90, branches: {} }, payment_term: { basis: 'receipt_date', days: 10, workingDays: true, dayType: 'working' },
    supply_target: { period: new Date().toISOString().slice(0, 7), branches: {} }, lot_tracking: { required: true }, gift_budget: { program: '', amount: 10_000_000 },
    trade_support: { cs: 'CS09', cadence: 'month', amount: 900_000, scoring: true, photoDueDay: 20 },
  } as Record<PolicyKind, R>)[k];
}

// [2026-12-19 11:59 PM Võ Hoàng] PHASE-047 — I18N đợt 2: ô nhập đọc số theo ngôn ngữ đang chọn (parseNum của lib/format), khớp số đang hiện (đóng góp)
const toNum = (s: string) => parseNum(s) ?? 0;
// [2026-12-22 03:42 PM Võ Hoàng] S047-19 — ô tiền không nhận hậu tố đơn vị (OTien đã hiện ₫); ghi chú chưa VAT là cờ `chuaVat`, chữ qua t() — bỏ so hậu tố với 'đ' (đóng góp)
const CHU_QT = { vi: { chua_vat: ', chưa VAT' }, en: { chua_vat: ', excl. VAT' } };
function Num({ value, onChange, money, width = 110, suffix, chuaVat }: { value: number | undefined; onChange: (n: number) => void; money?: boolean; width?: number; suffix?: string; chuaVat?: boolean }) {
  const { locale } = useLocale();
  // [2026-12-16] ô tiền: ₫ trong ô, chấm nghìn khi gõ, gõ nhanh 500k / 1,5tr
  if (money) { const t = makeT(locale, { vi: { qt: CHU_QT.vi }, en: { qt: CHU_QT.en } }); return <span className="row" style={{ gap: 4, alignItems: 'center' }}><OTien width={width + 40} value={value} onChange={(n) => onChange(n ?? 0)} />{chuaVat && <span className="muted">{t('qt:chua_vat')}</span>}</span>; }
  return <span className="row" style={{ gap: 4, alignItems: 'center' }}><input className="input num" style={{ width }} value={value === undefined ? '' : money ? num(Number(value)) : String(value)} onChange={(e) => onChange(toNum(e.target.value))} />{suffix && <span className="muted">{suffix}</span>}</span>;
}
function Row({ label, children }: { label: string; children: ReactNode }) {
  return <div className="row" style={{ gap: 8, alignItems: 'center', marginBottom: 6 }}><span style={{ width: 170, fontSize: 13 }}>{label}</span>{children}</div>;
}
/** Bảng nhiều dòng (bậc, giai đoạn, phân bổ chi nhánh). */
function Rows<T extends R>({ rows, onChange, cols, empty }: { rows: T[]; onChange: (rows: T[]) => void; cols: { head: string; cell: (r: T, set: (p: Partial<T>) => void) => ReactNode }[]; empty: T }) {
  return (
    // vf-ngoai-le: lưới nhập dòng quy tắc (ô nhập từng cột, thêm / bỏ dòng) — chờ lưới sửa được VFER-005 — [2026-12-14 08:30 PM Võ Hoàng] PHASE-047 S047-16 (đóng góp)
    <table className="mh-mini" style={{ width: 'auto' }}>
      <thead><tr>{cols.map((c) => <th key={c.head}>{c.head}</th>)}<th /></tr></thead>
      <tbody>
        {rows.map((r, i) => <tr key={i}>{cols.map((c) => <td key={c.head}>{c.cell(r, (p) => onChange(rows.map((x, j) => (j === i ? { ...x, ...p } : x))))}</td>)}<td><button type="button" className="btn btn-xs" onClick={() => onChange(rows.filter((_, j) => j !== i))}>×</button></td></tr>)}
        <tr><td colSpan={cols.length + 1}><button type="button" className="btn btn-xs" onClick={() => onChange([...rows, { ...empty }])}>+ Thêm dòng</button></td></tr>
      </tbody>
    </table>
  );
}
const PeriodSelect = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
  <ChonTim className="input" style={{ width: 130 }} value={value} onChange={(e) => onChange(e.target.value)}><option value="month">Tháng</option><option value="quarter">Quý</option><option value="year">Năm</option></ChonTim>
);
/** Phân bổ theo chi nhánh: { "CN-ND": 500000000 } ↔ bảng chi nhánh + số tiền. */
function BranchAmounts({ value, onChange }: { value: Record<string, number>; onChange: (v: Record<string, number>) => void }) {
  const rows = Object.entries(value ?? {}).map(([branch, amount]) => ({ branch, amount }));
  return <Rows rows={rows} empty={{ branch: '', amount: 0 }} onChange={(rs) => onChange(Object.fromEntries(rs.map((r) => [r.branch, r.amount])))}
    cols={[
      { head: 'Chi nhánh', cell: (r, set) => <div style={{ width: 240 }}><BranchPicker value={r.branch} onChange={(c) => set({ branch: c })} activeOnly /></div> },
      { head: 'Số tiền', cell: (r, set) => <Num money width={140} value={r.amount} onChange={(n) => set({ amount: n })} /> },
    ]} />;
}

export function RuleEditor({ kind, rule, onChange, brands, skus }: { kind: PolicyKind; rule: R; onChange: (r: R) => void; /** Chỉ chọn mã thuộc các nhãn này (chính sách theo nhãn / hợp đồng theo nhãn). */ brands?: string[]; /** Chỉ các mã này (hàng hoá của hợp đồng). */ skus?: string[] }) {
  const set = (p: R) => onChange({ ...rule, ...p });
  switch (kind) {
    case 'trade_discount': return <>
      <Row label="Kiểu chiết khấu"><ChonTim className="input" style={{ width: 160 }} value={rule.amount !== undefined ? 'amount' : 'pct'} onChange={(e) => onChange({ ...(e.target.value === 'amount' ? { amount: 1_000_000 } : { pct: 5 }), ...(rule.apply ? { apply: rule.apply } : {}) })}><option value="pct">Theo %</option><option value="amount">Số tiền cố định</option></ChonTim></Row>
      {rule.amount !== undefined ? <Row label="Số tiền trên tổng đơn"><Num money width={140} value={rule.amount} onChange={(n) => onChange({ ...rule, amount: n })} /></Row> : <Row label="Tỷ lệ"><Num width={70} value={rule.pct} onChange={(n) => onChange({ ...rule, pct: n })} suffix="%" /></Row>}
      <Row label="Áp khi tổng đơn từ"><Num money width={140} value={rule.minOrder} onChange={(n) => onChange({ ...rule, minOrder: n || undefined })} /><span className="muted" style={{ fontSize: 12, marginLeft: 6 }}>{rule.amount !== undefined ? 'trống = tiền hàng phải lớn hơn số chiết khấu (không bao giờ làm số phải trả âm)' : 'trống = mọi đơn'}; chưa đủ thì không tự áp, chỉ gợi ý mua thêm</span></Row>
    </>;
    case 'item_discount': return <BangChietKhauMa brands={brands} onlySkus={skus} allExclusive={rule.apply === 'exclusive'} items={(rule.items ?? []) as ItemDiscount[]} onChange={(items) => set({ items })} />;
    case 'payment_discount': return <Row label="Tỷ lệ nếu trả đúng hạn"><Num width={70} value={rule.pct} onChange={(n) => set({ pct: n })} suffix="%" /></Row>;
    case 'qty_tier': return <><div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>Mua từ số lượng nào thì được chiết khấu bao nhiêu % (áp cho cả dòng):</div>
      <Rows rows={rule.tiers ?? []} empty={{ from: 0, pct: 0 }} onChange={(tiers) => set({ tiers })} cols={[
        { head: 'Từ số lượng', cell: (r, s) => <Num width={90} value={r.from} onChange={(n) => s({ from: n })} /> },
        { head: 'Chiết khấu', cell: (r, s) => <Num width={60} value={r.pct} onChange={(n) => s({ pct: n })} suffix="%" /> },
      ]} /></>;
    case 'promo_gift': return <>
      <BangQuaTang brands={brands} onlySkus={skus} items={(rule.items ?? []) as GiftItem[]} onChange={(items) => set({ items })} />
      <Row label="Loại khuyến mại"><ChonTim className="input" style={{ width: 300 }} value={rule.splitIntoCost ? '1' : '0'} onChange={(e) => set({ splitIntoCost: e.target.value === '1' })}><option value="1">KM cho người bán — chia vào giá (giá vốn giảm)</option><option value="0">KM cho người tiêu dùng — không chia giá (vào sổ quà)</option></ChonTim></Row>
    </>;
    case 'period_rebate': return <>
      <Row label="Kỳ tính thưởng"><PeriodSelect value={rule.period ?? 'month'} onChange={(period) => set({ period })} /></Row>
      <Rows rows={rule.tiers ?? []} empty={{ from: 0, pct: 0 }} onChange={(tiers) => set({ tiers })} cols={[
        { head: 'Doanh số mua từ', cell: (r, s) => <Num money width={140} value={r.from} onChange={(n) => s({ from: n })} /> },
        { head: 'Thưởng', cell: (r, s) => <Num width={60} value={r.pct} onChange={(n) => s({ pct: n })} suffix="%" /> },
      ]} /></>;
    case 'target_rebate': return <>
      <Row label="Kỳ"><PeriodSelect value={rule.period ?? 'month'} onChange={(period) => set({ period })} /></Row>
      <Row label="Chỉ tiêu doanh số"><Num money width={150} value={rule.target} onChange={(n) => set({ target: n })} /></Row>
      <Rows rows={rule.tiers ?? []} empty={{ fromPct: 100, pct: 0 }} onChange={(tiers) => set({ tiers })} cols={[
        { head: 'Hoàn thành từ', cell: (r, s) => <Num width={60} value={r.fromPct} onChange={(n) => s({ fromPct: n })} suffix="%" /> },
        { head: 'Thưởng', cell: (r, s) => <Num width={60} value={r.pct} onChange={(n) => s({ pct: n })} suffix="% doanh số" /> },
      ]} /></>;
    case 'stage_rebate': return <>
      <Row label="Cách tính"><ChonTim className="input" style={{ width: 300 }} value={rule.mode ?? 'stage'} onChange={(e) => set({ mode: e.target.value })}><option value="stage">Tính riêng doanh số từng giai đoạn</option><option value="cumulative">Cộng dồn từ đầu tháng (trừ phần đã thưởng)</option></ChonTim></Row>
      <Rows<R> rows={rule.stages ?? []} empty={{ from: 1, to: 10, min: 0, pct: 1 }} onChange={(stages) => set({ stages })} cols={[
        { head: 'Từ ngày', cell: (r, s) => <Num width={50} value={r.from} onChange={(n) => s({ from: n })} /> },
        { head: 'Đến ngày', cell: (r, s) => <Num width={50} value={r.to} onChange={(n) => s({ to: n })} /> },
        { head: 'Doanh số tối thiểu', cell: (r, s) => <Num money width={130} value={r.min} onChange={(n) => s({ min: n })} /> },
        { head: 'Thưởng', cell: (r, s) => <span className="row" style={{ gap: 4 }}>
          <ChonTim className="input" style={{ width: 90 }} value={r.amount !== undefined ? 'amount' : 'pct'} onChange={(e) => s(e.target.value === 'amount' ? { amount: 1_000_000, pct: undefined } : { pct: 1, amount: undefined })}><option value="pct">%</option><option value="amount">Số tiền</option></ChonTim>
          {r.amount !== undefined ? <Num money width={110} value={r.amount} onChange={(n) => s({ amount: n })} /> : <Num width={50} value={r.pct} onChange={(n) => s({ pct: n })} />}
        </span> },
      ]} /></>;
    case 'credit_limit': return <>
      <Row label="Hạn mức tổng"><Num money width={150} value={rule.limit} onChange={(n) => set({ limit: n })} /></Row>
      <Row label="Cảnh báo khi dùng từ"><Num width={60} value={rule.warnPct ?? 90} onChange={(n) => set({ warnPct: n })} suffix="%" /></Row>
      <div className="muted" style={{ fontSize: 12, margin: '4px 0' }}>Phân bổ cho chi nhánh (để trống nếu chỉ dùng hạn mức tổng):</div>
      <BranchAmounts value={rule.branches ?? {}} onChange={(b) => set({ branches: b })} />
    </>;
    case 'payment_term': return <TermEditor rule={rule} onChange={onChange} />;
    case 'supply_target': return <>
      <Row label="Tháng"><OThang value={rule.period ?? ''} onChange={(v) => set({ period: v })} width="100%" /></Row>
      <BranchAmounts value={rule.branches ?? {}} onChange={(b) => set({ branches: b })} />
    </>;
    case 'gift_budget': return <>
      <Row label="Mã chương trình quà"><input className="input mono" style={{ width: 200 }} value={rule.program ?? ''} placeholder="Ví dụ TRI-AN-2026" onChange={(e) => set({ program: e.target.value.trim() })} /></Row>
      <Row label="Ngân sách"><Num money width={150} value={rule.amount} onChange={(n) => set({ amount: n })} /></Row>
    </>;
    case 'trade_support': return <TradeEditor rule={rule} onChange={onChange} />;
    case 'lot_tracking': return <Row label="Số lô, hạn dùng"><ChonTim className="input" style={{ width: 260 }} value={rule.required === false ? '0' : '1'} onChange={(e) => set({ required: e.target.value === '1' })}><option value="1">Bắt buộc khi nhập (không có thì không duyệt được)</option><option value="0">Không bắt buộc</option></ChonTim></Row>;
  }
}

/** Một câu giải thích mỗi loại chính sách — hiện ngay dưới ô Loại. */
export const KIND_HINT: Record<PolicyKind, string> = {
  trade_discount: 'Phiếu nhập / đơn đặt của NCC này tự trừ chiết khấu trên tổng đơn (CK trên hoá đơn → giảm giá vốn).',
  item_discount: 'Bảng chiết khấu riêng cho TỪNG mã hàng (vài mã đến hàng nghìn mã) — nhập Excel / dán từ Excel; dòng phiếu đúng mã tự được chiết khấu.',
  qty_tier: 'Mua càng nhiều được chiết khấu càng cao — phần mềm tự chọn đúng bậc theo số lượng từng dòng.',
  payment_discount: 'Trả tiền đúng hạn thì được giảm thêm (ghi Nợ 331 / Có 515); trả trễ không được.',
  promo_gift: 'Mua đủ số lượng thì được tặng hàng — phiếu nhập tự thêm dòng quà, báo thiếu / thừa quà.',
  period_rebate: 'Cuối tháng / quý / năm, doanh số mua đạt ngưỡng thì NCC thưởng % — tính ở màn Tính thưởng cuối kỳ.',
  target_rebate: 'Đạt bao nhiêu % chỉ tiêu doanh số nhãn thì được thưởng bao nhiêu %.',
  stage_rebate: 'Chia tháng thành nhiều giai đoạn, mỗi giai đoạn đạt doanh số tối thiểu thì được thưởng.',
  credit_limit: 'Tổng nợ + đơn đang mở không được vượt hạn mức; vượt thì chặn duyệt, cần người có quyền duyệt ngoại lệ.',
  payment_term: 'Cách tính hạn thanh toán: bao nhiêu ngày, ngày làm việc hay ngày lịch, tính từ ngày nào.',
  supply_target: 'Chỉ tiêu nhập hàng của từng chi nhánh trong tháng — theo dõi ở màn Hạn mức.',
  lot_tracking: 'Bắt buộc nhập số lô, hạn dùng khi nhập hàng; cảnh báo hàng cận date.',
  gift_budget: 'Giới hạn tổng giá trị quà xuất tặng của một chương trình — vượt thì cảnh báo.',
  trade_support: 'Quyền lợi thương mại NCC (trưng bày, tiếp thị, vận chuyển, khai trương, bảo vệ giá…) — không tự trừ trên phiếu; theo dõi thực hiện, đối soát, ghi nhận, tất toán ở màn MH41.',
};

/** Mẫu điền nhanh theo các tình huống thường gặp (lấy từ tài liệu yêu cầu) — bấm là điền, sửa lại số cho đúng. */
export const TEMPLATES: Record<PolicyKind, { label: string; rule: R }[]> = {
  item_discount: [],
  trade_discount: [{ label: 'CK 7% trên đơn', rule: { pct: 7 } }, { label: 'CK 5%', rule: { pct: 5 } }, { label: 'Giảm 2 triệu / đơn', rule: { amount: 2_000_000 } }],
  qty_tier: [{ label: '50 → 3% · 100 → 5% · 200 → 7%', rule: { tiers: [{ from: 0, pct: 0 }, { from: 50, pct: 3 }, { from: 100, pct: 5 }, { from: 200, pct: 7 }] } }, { label: '10 thùng → 2% · 20 thùng → 4%', rule: { tiers: [{ from: 0, pct: 0 }, { from: 10, pct: 2 }, { from: 20, pct: 4 }] } }],
  payment_discount: [{ label: 'CKTT 2%', rule: { pct: 2 } }, { label: 'CKTT 1%', rule: { pct: 1 } }],
  promo_gift: [],
  period_rebate: [{ label: 'Tháng: 200tr → 2% · 300tr → 3%', rule: { period: 'month', tiers: [{ from: 200_000_000, pct: 2 }, { from: 300_000_000, pct: 3 }] } }, { label: 'Quý: 1 tỷ → 1,5%', rule: { period: 'quarter', tiers: [{ from: 1_000_000_000, pct: 1.5 }] } }],
  target_rebate: [{ label: 'Chỉ tiêu 500tr: đạt 100% → 2% · 110% → 3%', rule: { period: 'month', target: 500_000_000, tiers: [{ fromPct: 100, pct: 2 }, { fromPct: 110, pct: 3 }] } }],
  stage_rebate: [{ label: '3 giai đoạn 1–10 · 11–20 · 21–31, mỗi GĐ 100tr → 1%', rule: { mode: 'stage', stages: [{ from: 1, to: 10, min: 100_000_000, pct: 1 }, { from: 11, to: 20, min: 100_000_000, pct: 1 }, { from: 21, to: 31, min: 100_000_000, pct: 1 }] } }],
  credit_limit: [{ label: 'Hạn mức 600 triệu', rule: { limit: 600_000_000, warnPct: 90, branches: {} } }, { label: 'Hạn mức 1 tỷ', rule: { limit: 1_000_000_000, warnPct: 90, branches: {} } }],
  payment_term: [
    { label: '10 ngày làm việc từ ngày nhận đủ hồ sơ', rule: { basis: 'receipt_date', days: 10, workingDays: true, dayType: 'working' } },
    { label: '15 ngày LV (trừ CN) + trả ngày 5/15/25', rule: { basis: 'receipt_date', days: 15, workingDays: true, dayType: 'working6', payDays: [5, 15, 25] } },
    { label: '30 ngày lịch', rule: { basis: 'receipt_date', days: 30, workingDays: false, dayType: 'calendar' } },
    { label: 'Trước ngày 25 hàng tháng', rule: { basis: 'receipt_date', days: 0, workingDays: false, monthDay: 25 } },
    { label: 'Nhận hàng trả ngay', rule: { basis: 'immediate', days: 0, workingDays: false } },
    { label: 'Trả trước khi giao', rule: { basis: 'prepay', days: 0, workingDays: false } },
    { label: 'Công nợ cố định', rule: { basis: 'fixed', days: 0, workingDays: false } },
  ],
  supply_target: [],
  lot_tracking: [{ label: 'Bắt buộc lô + hạn dùng', rule: { required: true } }],
  gift_budget: [{ label: 'Tri ân 10 triệu', rule: { program: 'TRI-AN-2026', amount: 10_000_000 } }],
  trade_support: [
    { label: 'Trưng bày 900.000 / cửa hàng / tháng', rule: { cs: 'CS09', cadence: 'month', amount: 900_000, scoring: true, photoDueDay: 20 } },
    { label: 'Mặt kệ 250.000 / cửa hàng / tháng', rule: { cs: 'CS10', cadence: 'month', amount: 250_000, photoDueDay: 20 } },
    { label: 'Vận chuyển: đơn từ 100 thùng NCC chịu cước', rule: { cs: 'CS13', cadence: 'order', threshold: 100, unit: 'Thùng', excludePromo: true } },
    { label: 'Tiếp thị theo sản lượng', rule: { cs: 'CS11', cadence: 'month', rates: [{ label: 'Sữa bột', unit: 'lon', rate: 12_000 }] } },
    { label: 'Khai trương cửa hàng mới', rule: { cs: 'CS12', cadence: 'once', items: [{ name: 'Hàng tặng khai trương', promised: '' }, { name: 'Quà cho khách', promised: '' }, { name: 'PG hỗ trợ ngày khai trương', promised: '', kt: 'KT07' }] } },
    { label: 'Bảo vệ giá khi NCC giảm giá', rule: { cs: 'CS06', cadence: 'once', rates: [{ label: 'Chênh giá × tồn', unit: 'đ / ĐVT', rate: 0 }] } },
  ],
};

/** Tiền tố mã chính sách tự cấp. */
export const CODE_PREFIX: Record<PolicyKind, string> = {
  trade_discount: 'CK', item_discount: 'CKMA', qty_tier: 'BAC', payment_discount: 'CKTT', promo_gift: 'KM', period_rebate: 'THUONG', target_rebate: 'CHITIEU', stage_rebate: 'GIAIDOAN',
  credit_limit: 'HANMUC', payment_term: 'HANTT', supply_target: 'CUNGUNG', lot_tracking: 'LO', gift_budget: 'QUA', trade_support: 'TM',
};

/** Điều khoản thanh toán: đủ các kiểu trong hợp đồng thực tế (mốc tính, kiểu ngày, ngày trả cố định, trước ngày N hàng tháng). */
export function TermEditor({ rule, onChange }: { rule: R; onChange: (r: R) => void }) {
  const set = (p: R) => onChange({ ...rule, ...p });
  const mode = ['fixed', 'immediate', 'prepay'].includes(rule.basis) ? rule.basis : rule.monthDay ? 'month' : 'days';
  const dayType = rule.dayType ?? (rule.workingDays ? 'working' : 'calendar');
  return <>
    <Row label="Kiểu thanh toán"><ChonTim className="input" style={{ width: 320 }} value={mode} onChange={(e) => {
      const m = e.target.value;
      onChange(m === 'days' ? { basis: 'receipt_date', days: rule.days || 10, workingDays: true, dayType: 'working' } : m === 'month' ? { basis: rule.basis && !['fixed', 'immediate', 'prepay'].includes(rule.basis) ? rule.basis : 'receipt_date', days: 0, workingDays: false, monthDay: 25 } : { basis: m, days: 0, workingDays: false });
    }}>
      <option value="days">Trong vòng X ngày</option><option value="month">Trước ngày N hàng tháng</option><option value="immediate">Nhận hàng thanh toán ngay</option><option value="prepay">Thanh toán trước khi giao hàng</option><option value="fixed">Công nợ cố định</option>
    </ChonTim></Row>
    {(mode === 'days' || mode === 'month') && (
      <Row label="Tính từ"><ChonTim className="input" style={{ width: 320 }} value={rule.basis} onChange={(e) => set({ basis: e.target.value })}>
        <option value="receipt_date">Ngày nhận đủ hàng và hồ sơ hợp lệ</option><option value="invoice_date">Ngày hoá đơn</option><option value="order_date">Ngày đơn / phiếu</option>
      </ChonTim></Row>
    )}
    {mode === 'days' && <>
      <Row label="Số ngày"><Num width={60} value={rule.days} onChange={(n) => set({ days: n })} /></Row>
      <Row label="Loại ngày"><ChonTim className="input" style={{ width: 320 }} value={dayType} onChange={(e) => set({ dayType: e.target.value, workingDays: e.target.value !== 'calendar' })}>
        <option value="working">Ngày làm việc (trừ T7, CN, lễ)</option><option value="working6">Ngày làm việc (chỉ trừ CN, lễ)</option><option value="calendar">Ngày lịch</option>
      </ChonTim></Row>
      <Row label="Chỉ trả vào ngày (trong tháng)"><input className="input" style={{ width: 160 }} value={(rule.payDays ?? []).join(', ')} placeholder="Ví dụ 5, 15, 25" onChange={(e) => { const d = e.target.value.split(/[,; ]+/).map(Number).filter((x) => x >= 1 && x <= 31); set({ payDays: d.length ? d : undefined }); }} /></Row>
    </>}
    {mode === 'month' && <Row label="Ngày N"><Num width={60} value={rule.monthDay} onChange={(n) => set({ monthDay: Math.min(31, Math.max(1, n)) })} /></Row>}
    <div className="muted" style={{ fontSize: 12 }}>Hạn rơi vào ngày nghỉ / lễ (khai ở Cài đặt mua hàng) thì tự sang ngày làm việc kế tiếp. Hoá đơn sai phải điều chỉnh: ghi ở phiếu nhập, hạn tự lùi đúng số ngày.</div>
  </>;
}


// ─────────────────────────────────────────────────────────────── Chính sách thương mại NCC (trade_support)
function tradeText(p: Policy): string {
  const r = p.rule as R; const cs = csOf(p); const info = CS_INFO[cs];
  const vn = (n: unknown) => num(Number(n ?? 0));
  const body = info.basis === 'shop' && r.amount ? `${vn(r.amount)} ₫ / cửa hàng / ${r.cadence === 'quarter' ? 'quý' : 'tháng'}${r.scoring ? ', chấm điểm' : ''}`
    : info.basis === 'order' && r.threshold ? `đơn từ ${vn(r.threshold)} ${(r.unit || 'thùng').toLowerCase()} NCC chịu cước`
    : info.basis === 'opening' ? `${(r.items ?? []).length} quyền lợi khai trương`
    : (r.rates ?? []).length ? (r.rates as R[]).map((x) => `${x.label} ${vn(x.rate)} ₫/${x.unit || 'ĐVT'}`).join(' · ')
    : r.amount ? `${vn(r.amount)} ₫` : 'chưa khai mức';
  return `${info.name} — ${body} · ${KT_NAME[ktOf(p)]}${r.needsVerify ? ' · cần xác minh' : ''}`;
}

function TradeEditor({ rule, onChange }: { rule: R; onChange: (r: R) => void }) {
  const set = (p: R) => onChange({ ...rule, ...p });
  const cs = (rule.cs ?? 'CS09') as CsCode; const info = CS_INFO[cs];
  const groups = [...new Set(CS_LIST.map((c) => c.group))];
  return <>
    <Row label="Loại hỗ trợ (CS)"><ChonTim className="input" style={{ width: 320 }} value={cs} onChange={(e) => set({ cs: e.target.value, kt: undefined })}>
      {groups.map((g) => <optgroup key={g} label={g}>{CS_LIST.filter((c) => c.group === g).map((c) => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}</optgroup>)}
    </ChonTim></Row>
    {info.basis === 'shop' && <>
      <Row label="Mức mỗi cửa hàng / kỳ"><Num money width={140} value={rule.amount} onChange={(n) => set({ amount: n })} chuaVat /></Row>
      <Row label="Kỳ"><ChonTim className="input" style={{ width: 130 }} value={rule.cadence ?? 'month'} onChange={(e) => set({ cadence: e.target.value })}><option value="month">Tháng</option><option value="quarter">Quý</option></ChonTim></Row>
      <Row label="Chấm điểm"><ChonTim className="input" style={{ width: 320 }} value={rule.scoring ? '1' : '0'} onChange={(e) => set({ scoring: e.target.value === '1' })}><option value="1">Có — điểm ≥100: 100%, ≥90: 90%, ≥80: 50%, dưới 80: 0</option><option value="0">Không — đủ ảnh, được duyệt là nhận đủ</option></ChonTim></Row>
      <Row label="Hạn nộp ảnh (ngày trong tháng)"><Num width={60} value={rule.photoDueDay ?? 20} onChange={(n) => set({ photoDueDay: Math.min(31, Math.max(1, n)) })} /></Row>
      {/* [2026-12-16] CSTM — cửa hàng đăng ký tham gia: mỗi kỳ mỗi cửa hàng một dòng theo dõi thực hiện (Theo dõi thực hiện ở MH04) */}
      <div className="muted" style={{ fontSize: 12, margin: '6px 0 2px' }}>Cửa hàng đăng ký tham gia (mỗi kỳ, mỗi cửa hàng một dòng theo dõi; trống mức = theo mức chung):</div>
      <Rows<R> rows={rule.shops ?? []} empty={{ branch: '', level: '', amount: undefined }} onChange={(shops) => set({ shops })} cols={[
        { head: 'Cửa hàng', cell: (r, s2) => <div style={{ width: 260 }}><BranchPicker value={r.branch ?? ''} onChange={(c) => s2({ branch: c })} activeOnly /></div> },
        { head: 'Mức đăng ký', cell: (r, s2) => <input className="input" style={{ width: 160 }} placeholder="Mức 36 lon / Kệ Standee" value={r.level ?? ''} onChange={(e) => s2({ level: e.target.value })} /> },
        { head: 'Tiền / kỳ', cell: (r, s2) => <Num money width={120} value={r.amount} onChange={(n) => s2({ amount: n || undefined })} /> },
      ]} />
    </>}
    {info.basis === 'order' && <>
      <Row label="Ngưỡng mỗi đơn"><Num width={80} value={rule.threshold} onChange={(n) => set({ threshold: n })} /><input className="input" style={{ width: 90 }} value={rule.unit ?? 'Thùng'} onChange={(e) => set({ unit: e.target.value })} /></Row>
      <Row label="Hàng khuyến mại"><ChonTim className="input" style={{ width: 320 }} value={rule.excludePromo === false ? '0' : '1'} onChange={(e) => set({ excludePromo: e.target.value === '1' })}><option value="1">Không tính vào ngưỡng</option><option value="0">Tính cả hàng khuyến mại</option></ChonTim></Row>
      <Row label="NCC hỗ trợ / ĐVT (nếu có)"><Num money width={110} value={rule.freightRate} onChange={(n) => set({ freightRate: n || undefined })} /></Row>
    </>}
    {info.basis === 'opening' && <>
      {/* [2026-12-16] CSTM — lịch khai trương: tới gần ngày phần mềm nhắc để báo NCC giao hàng / PG / POSM */}
      <div className="muted" style={{ fontSize: 12, margin: '2px 0' }}>Lịch khai trương cửa hàng:</div>
      <Rows<R> rows={rule.openings ?? []} empty={{ branch: '', date: '', note: '' }} onChange={(openings) => set({ openings })} cols={[
        { head: 'Cửa hàng', cell: (r, s2) => <div style={{ width: 260 }}><BranchPicker value={r.branch ?? ''} onChange={(c) => s2({ branch: c })} activeOnly /></div> },
        { head: 'Ngày khai trương', cell: (r, s2) => <NgayInput className="input" style={{ width: 150 }} value={r.date ?? ''} onChange={(e) => s2({ date: e.target.value })} /> },
        { head: 'Ghi chú', cell: (r, s2) => <input className="input" style={{ width: 220 }} value={r.note ?? ''} onChange={(e) => s2({ note: e.target.value })} /> },
      ]} />
      <Row label="Nhắc trước"><Num width={60} value={rule.remindDays ?? 7} onChange={(n) => set({ remindDays: Math.max(1, n) })} suffix="ngày — báo NCC chuẩn bị hàng / người" /></Row>
      <div className="muted" style={{ fontSize: 12, margin: '6px 0 2px' }}>Quyền lợi NCC cam kết:</div>
    </>}
    {info.basis === 'opening' && <Rows<R> rows={rule.items ?? []} empty={{ name: '', promised: '' }} onChange={(items) => set({ items })} cols={[
      { head: 'Quyền lợi', cell: (r, s) => <input className="input" style={{ width: 200 }} value={r.name ?? ''} onChange={(e) => s({ name: e.target.value })} /> },
      // nuot-loi: tra tên / ĐVT hàng tặng chỉ để điền sẵn, lỗi thì để người dùng tự gõ
      { head: 'Mã hàng tặng (nếu là hàng)', cell: (r, s) => <div style={{ width: 210 }}><ItemPicker value={r.sku ?? ''} placeholder="Chọn để tự lên đơn đặt" onChange={(sku) => { if (!sku) { s({ sku: undefined, qty: undefined, unit: undefined }); return; } s({ sku, qty: r.qty || 1 }); void purchaseApi.lookupProducts([sku]).then((x) => { const h = x[0]; if (h) s({ sku, qty: r.qty || 1, unit: h.unit, name: r.name && !/^Hàng tặng|^Quà/.test(r.name) ? r.name : h.name }); }).catch(() => undefined); }} /></div> },
      { head: 'Số lượng', cell: (r, s) => (r.sku ? <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}><Num width={60} value={r.qty} onChange={(n) => s({ qty: n })} /><span className="muted">{r.unit}</span></span> : null) },
      { head: 'Cam kết khác', cell: (r, s) => <input className="input" style={{ width: 150 }} value={r.promised ?? ''} placeholder="vd 3 PG, 3 triệu" onChange={(e) => s({ promised: e.target.value })} /> },
      { head: 'Bản chất', cell: (r, s) => <ChonTim className="input" style={{ width: 150 }} value={r.kt ?? ''} onChange={(e) => s({ kt: e.target.value || undefined })}><option value="">Theo chính sách</option>{KT_LIST.map((k) => <option key={k.code} value={k.code}>{k.code}</option>)}</ChonTim> },
    ]} />}
    {(info.basis === 'sellout' || info.basis === 'stock' || info.basis === 'period') && <>
      <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>{info.basis === 'stock' ? 'Mức hỗ trợ trên mỗi ĐVT tồn (chênh giá):' : 'Mức theo sản lượng (trống = số tiền cố định bên dưới):'}</div>
      <Rows<R> rows={rule.rates ?? []} empty={{ label: '', unit: '', rate: 0 }} onChange={(rates) => set({ rates })} cols={[
        { head: 'Áp cho hàng (nhóm hoặc mã)', cell: (r, s) => (info.basis === 'sellout' ? <ChonHangCs v={r} onChange={(x) => s(x)} /> : <input className="input" style={{ width: 180 }} value={r.label ?? ''} onChange={(e) => s({ label: e.target.value })} />) },
        { head: 'ĐVT', cell: (r, s) => <input className="input" style={{ width: 80 }} value={r.unit ?? ''} onChange={(e) => s({ unit: e.target.value })} /> },
        { head: 'Mức', cell: (r, s) => <Num money width={110} value={r.rate} onChange={(n) => s({ rate: n })} /> },
      ]} />
      {!(rule.rates ?? []).length && <Row label="Số tiền cố định / kỳ"><Num money width={140} value={rule.amount} onChange={(n) => set({ amount: n || undefined })} /></Row>}
    </>}
    {(info.basis === 'none' || info.basis === 'invoice') && <Row label="Số tiền (nếu có)"><Num money width={140} value={rule.amount} onChange={(n) => set({ amount: n || undefined })} /></Row>}
    <Row label="Cần xác minh"><label className="row" style={{ gap: 6 }}><input type="checkbox" checked={Boolean(rule.needsVerify)} onChange={(e) => set({ needsVerify: e.target.checked || undefined })} /><span className="muted" style={{ fontSize: 12 }}>Điều khoản hợp đồng chưa rõ — đối soát sẽ nhắc kiểm lại</span></label></Row>
    <Row label="Ghi chú"><input className="input" style={{ width: 420 }} value={rule.note ?? ''} onChange={(e) => set({ note: e.target.value || undefined })} /></Row>
  </>;
}
