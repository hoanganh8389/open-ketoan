/**
 * BH26 Cảnh báo cửa hàng (phiếu NT-BH-076, checklist dòng 51): mỗi cửa hàng một dòng, mỗi loại cảnh báo một ô đỏ / vàng / xanh — doanh thu
 * giảm (so cùng kỳ tháng trước), tồn âm, tồn cao, chậm bán, chi phí cao, lô cận date, trả hàng nhiều, lệch két, đơn QR chờ tiền, ca chưa chốt.
 * Điểm rủi ro = ô đỏ × 2 + ô vàng; bấm ô xem chi tiết. Ngưỡng khai ở BH17 (chung + riêng từng cửa hàng). Lô cận date tính ngay trên màn từ
 * Tồn theo lô của Mua hàng (GET /api/v1/purchase/lots) — không đọc được (thiếu quyền) thì ô "—". Chỉ ở open-ketoan (quyền pos:report).
 */
// [2026-11-30 03:38 PM Võ Hoàng] NGHIEM-THU — NT-BH-076: màn Cảnh báo cửa hàng (đóng góp)
import { useMemo, useState } from 'react';
import { DataGrid, ErrorBox, KpiCards, Loading, PageHeader, ThanhDanhSach, errorText, useApi, useNutBang, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { GoiY, M, ky, useLocThanh, useRange, vnd } from '../lib';

type Level = 'red' | 'yellow' | 'green' | 'na';
type Cell = { level: Level; value: number | null; text: string; count?: number };
type Kind = 'revenue' | 'negative' | 'high' | 'slow' | 'cost' | 'expiry' | 'returns' | 'cash' | 'qr' | 'shift';
type Row = {
  branchCode: string; branchName: string; cells: Record<Exclude<Kind, 'expiry'>, Cell>; red: number; yellow: number; risk: number;
  thresholds: Record<string, number>; net: number; prevNet: number; sales: number; returns: number; cost: number | null; prevCost: number | null;
  highItems?: { sku: string; level: Level }[];
};
type Lot = { sku: string; lotNo: string; expDate: string; branchCode: string; qty: number; days: number };
/** Dòng Tồn kho của Mua hàng (GET /api/v1/purchase/stock-on-hand): tồn + tồn max (MH16, ghi khi duyệt phiếu đăng ký MH17) theo kho. */
type MaxRow = { branchCode: string; warehouseCode: string; sku: string; name: string; unit: string; qty: number; max: number | null };
type OverMax = { sku: string; name: string; unit: string; warehouse: string; qty: number; max: number; over: number; pct: number; level: Level };
type Meta = { from?: string; to?: string; compare?: { from: string; to: string }; phieuBan?: string; ledger?: string; costAccounts?: string[]; periodDays?: number };
type Col<T> = GridColumn<T> & { title?: string };

const KINDS: { key: Kind; label: string; title: string }[] = [
  { key: 'revenue', label: 'Doanh thu', title: 'Doanh thu thuần (bán − trả, gồm thuế) so cùng kỳ tháng trước; giảm ≥ ngưỡng vàng / đỏ (mặc định 15 % / 30 %)' },
  { key: 'negative', label: 'Tồn âm', title: 'Số mặt hàng tồn < 0 ở kho của cửa hàng (sổ kho) — có là đỏ' },
  { key: 'high', label: 'Tồn cao', title: 'Mặt hàng có bán trong kỳ, đủ bán (tồn ÷ bán bình quân / ngày) > 60 ngày vàng, > 120 ngày đỏ. Mã có tồn max (MH16 / MH17): tồn vượt max → vàng, vượt > 100 % max → đỏ (xét theo max, không theo số ngày)' },
  { key: 'slow', label: 'Chậm bán', title: 'Mặt hàng còn tồn, không bán ≥ 30 ngày vàng, ≥ 60 ngày đỏ (tới cuối kỳ)' },
  { key: 'cost', label: 'Chi phí', title: 'Chi phí (TK khai ở BH17, mặc định 641 + 642) CÓ GHI CHI NHÁNH ÷ doanh thu thuần ≥ 10 % / 15 %, hoặc tăng ≥ 30 % / 50 % so cùng kỳ tháng trước' },
  { key: 'expiry', label: 'Cận date', title: 'Lô còn tồn ở cửa hàng, hạn dùng còn ≤ 60 ngày vàng, ≤ 30 ngày (hoặc hết hạn) đỏ — theo Tồn theo lô / hạn dùng của Mua hàng' },
  { key: 'returns', label: 'Trả hàng', title: 'Tiền trả ÷ tiền bán (gồm thuế) ≥ 5 % vàng, ≥ 10 % đỏ' },
  { key: 'cash', label: 'Lệch két', title: 'Ca chốt trong kỳ lệch vượt mức nhắc của Sổ ca: có là vàng, tổng lệch ≥ 500.000 đỏ' },
  { key: 'qr', label: 'QR chờ tiền', title: 'Đơn máy bán còn chờ tiền QR tới cuối kỳ: ≥ 1 vàng, ≥ 3 đỏ' },
  { key: 'shift', label: 'Ca chưa chốt', title: 'Ca mở từ hôm trước chưa chốt — đỏ' },
];
const TONE: Record<Level, string> = { red: 'bad', yellow: 'warn', green: 'ok', na: 'gray' };
const LEVEL_TEXT: Record<Level, string> = { red: 'Đỏ', yellow: 'Vàng', green: 'Ổn', na: '—' };
const RANK: Record<Level, number> = { na: 0, green: 1, yellow: 2, red: 3 };
// [2026-12-07 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-098 T4: kỳ trong tiêu đề Excel / dòng chú thích dd/mm/yyyy (đóng góp)
const pctText = (n: number | null | undefined) => (n === null || n === undefined ? '' : `${n.toLocaleString('vi-VN')} %`);
const vnDay = (offset = 0) => new Date(Date.now() + 7 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10);

/** Ô lô cận date của một cửa hàng theo ngưỡng của cửa hàng (còn ≤ đỏ / hết hạn → đỏ; ≤ vàng → vàng). */
function expiryOf(lots: readonly Lot[] | null, branch: string, t: Record<string, number>): { cell: Cell; rows: (Lot & { level: Level })[] } {
  if (!lots) return { cell: { level: 'na', value: null, text: '—' }, rows: [] };
  const y = t.expiry_days_yellow ?? 60;
  const r = t.expiry_days_red ?? 30;
  const rows = lots.filter((l) => l.branchCode === branch && l.qty > 0).map((l) => ({
    ...l, level: (l.days <= 0 || (r > 0 && l.days <= r) ? 'red' : y > 0 && l.days <= y ? 'yellow' : 'green') as Level,
  })).filter((l) => l.level !== 'green').sort((a, b) => a.days - b.days);
  const level = rows.reduce<Level>((a, l) => (RANK[l.level] > RANK[a] ? l.level : a), 'green');
  return { cell: { level, value: rows.length, text: rows.length ? `${rows.length} lô` : '' }, rows };
}

// [2026-11-30 04:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-076 (chốt 30/11 câu 1): vượt tồn max đọc qua API Mua hàng trên màn (như lô cận date) (đóng góp)
/** Mã vượt tồn max của một cửa hàng (theo kho có khai max): % vượt LỚN HƠN ngưỡng vàng (0 = mọi mã vượt) / đỏ (mặc định 100 %). */
function overMaxOf(maxRows: readonly MaxRow[] | null, branch: string, t: Record<string, number>): { rows: OverMax[]; skus: Set<string> } | null {
  if (!maxRows) return null;
  const y = t.over_max_pct_yellow ?? 0;
  const r = t.over_max_pct_red ?? 100;
  const mine = maxRows.filter((x) => x.branchCode === branch && x.max !== null && x.max > 0);
  const rows = mine.filter((x) => x.qty > x.max!).map((x): OverMax => {
    const over = Math.round((x.qty - x.max!) * 10_000) / 10_000;
    const pct = Math.round((over / x.max!) * 1000) / 10;
    const level: Level = r > 0 && pct > r ? 'red' : pct > y ? 'yellow' : 'green';
    return { sku: x.sku, name: x.name, unit: x.unit, warehouse: x.warehouseCode, qty: x.qty, max: x.max!, over, pct, level };
  }).filter((x) => x.level !== 'green').sort((a, b) => b.pct - a.pct || a.sku.localeCompare(b.sku));
  return { rows, skus: new Set(mine.map((x) => x.sku)) };
}

/** Ô Tồn cao (CB3): mã có max xét theo max; mã chưa có max theo số ngày bán đủ (máy chủ). Không đọc được max → giữ ô của máy chủ. */
function highCell(server: Cell, items: readonly { sku: string; level: Level }[] | undefined, om: ReturnType<typeof overMaxOf>): Cell {
  if (!om || !items) return server;
  const all = [...items.filter((i) => !om.skus.has(i.sku)).map((i) => i.level), ...om.rows.map((o) => o.level)];
  const level = all.reduce<Level>((a, l) => (RANK[l] > RANK[a] ? l : a), 'green');
  return { level, value: all.length, count: all.filter((l) => l === 'red').length, text: all.length ? `${all.length} mã${om.rows.length ? ` · vượt max ${om.rows.length}` : ''}` : '' };
}

const OVER_COLS: Col<OverMax>[] = [
  { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 }, { key: 'name', header: 'Tên hàng', width: 220 }, { key: 'warehouse', header: 'Kho', type: 'code', width: 90 },
  { key: 'qty', header: 'Tồn', type: 'qty', width: 80 }, { key: 'max', header: 'Tồn max', type: 'qty', width: 80, title: 'Tồn max (MH16, ghi khi duyệt phiếu đăng ký MH17)' },
  { key: 'over', header: 'Vượt max', type: 'qty', width: 80, bold: true, title: 'Tồn − max' }, { key: 'unit', header: 'ĐVT', width: 60 },
  { key: 'pct', header: '% vượt', type: 'number', width: 70, render: (r) => pctText(r.pct), title: '(Tồn − max) ÷ max' },
  { key: 'level', header: 'Mức', width: 60, render: (r) => <span className={`badge badge-${TONE[r.level]}`}>{LEVEL_TEXT[r.level]}</span>, value: (r) => r.level },
];

const DETAIL_COLS: Record<Exclude<Kind, 'expiry'>, Col<Record<string, any>>[]> = {
  revenue: [
    { key: 'by', header: 'Theo', width: 90, value: (r) => (r.by === 'channel' ? 'Kênh' : 'Nhóm hàng') },
    { key: 'name', header: 'Kênh / nhóm hàng', width: 200, value: (r) => r.name || r.key },
    { key: 'current', header: 'Kỳ này', type: 'money', width: 120, title: 'Doanh thu thuần kỳ đang xem (gồm thuế)' },
    { key: 'previous', header: 'Cùng kỳ tháng trước', type: 'money', width: 130 },
    { key: 'diff', header: 'Chênh', type: 'money', width: 120, bold: true, title: 'Kỳ này − kỳ so' },
    { key: 'change', header: '% thay đổi', type: 'number', width: 90, render: (r) => pctText(r.change) },
  ],
  negative: [
    { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 }, { key: 'name', header: 'Tên hàng', width: 220 },
    { key: 'warehouse', header: 'Kho', type: 'code', width: 90 }, { key: 'qty', header: 'Tồn', type: 'qty', width: 80, title: 'ĐVT nhỏ nhất' }, { key: 'unit', header: 'ĐVT', width: 60 },
  ],
  high: [
    { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 }, { key: 'name', header: 'Tên hàng', width: 220 },
    { key: 'qty', header: 'Tồn', type: 'qty', width: 80, title: 'Tồn ở kho bán của cửa hàng, ĐVT nhỏ nhất' },
    { key: 'soldQty', header: 'Đã bán trong kỳ', type: 'qty', width: 100 }, { key: 'perDay', header: 'Bán / ngày', type: 'number', width: 80 },
    { key: 'coverDays', header: 'Đủ bán (ngày)', type: 'number', width: 90, bold: true, title: 'Tồn ÷ bán bình quân / ngày' },
    { key: 'max', header: 'Tồn max', width: 110, value: (r) => (r.max === undefined ? '—' : 'chưa có max'), title: 'Mã ở bảng này chưa có tồn max (MH16 / MH17) nên xét theo số ngày bán đủ; mã có max ở bảng Vượt tồn max phía trên. — = không đọc được tồn max' },
    { key: 'value', header: 'Giá trị (giá bán)', type: 'money', sum: true, width: 120, title: 'Tồn × giá bán của cửa hàng' },
    { key: 'level', header: 'Mức', width: 60, render: (r) => <span className={`badge badge-${TONE[r.level as Level]}`}>{LEVEL_TEXT[r.level as Level]}</span>, value: (r) => r.level },
  ],
  slow: [
    { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 }, { key: 'name', header: 'Tên hàng', width: 220 },
    { key: 'qty', header: 'Tồn', type: 'qty', width: 80 }, { key: 'lastSale', header: 'Bán lần cuối', type: 'date', width: 100, title: 'Trống = không bán trong cửa sổ xét (≥ ngưỡng đỏ)' },
    { key: 'idleDays', header: 'Số ngày không bán', type: 'number', width: 110 },
    { key: 'value', header: 'Giá trị (giá bán)', type: 'money', sum: true, width: 120 },
    { key: 'level', header: 'Mức', width: 60, render: (r) => <span className={`badge badge-${TONE[r.level as Level]}`}>{LEVEL_TEXT[r.level as Level]}</span>, value: (r) => r.level },
  ],
  cost: [
    { key: 'by', header: 'Theo', width: 90, value: (r) => (r.by === 'account' ? 'Tài khoản' : 'Đối tượng') },
    { key: 'key', header: 'TK / đối tượng', type: 'code', width: 130 }, { key: 'name', header: 'Tên', width: 200 },
    { key: 'current', header: 'Kỳ này', type: 'money', width: 120, title: 'Phát sinh Nợ − Có có ghi chi nhánh' },
    { key: 'previous', header: 'Cùng kỳ tháng trước', type: 'money', width: 130 }, { key: 'diff', header: 'Chênh', type: 'money', width: 110, bold: true },
  ],
  returns: [
    { key: 'date', header: 'Ngày', type: 'date', width: 90 }, { key: 'code', header: 'Phiếu trả', type: 'code', width: 130 },
    { key: 'originalCode', header: 'Đơn gốc', type: 'code', width: 130 }, { key: 'source', header: 'Nguồn', width: 80, value: (r) => (r.source === 'pos' ? 'Máy bán' : 'BH11') },
    { key: 'amount', header: 'Tiền trả', type: 'money', sum: true, width: 110 }, { key: 'reason', header: 'Lý do', width: 200 },
  ],
  cash: [
    { key: 'date', header: 'Ngày chốt', type: 'date', width: 90 }, { key: 'cashier', header: 'Người mở ca', width: 140 },
    { key: 'expected', header: 'Tiền phải có', type: 'money', width: 110 }, { key: 'counted', header: 'Tiền đếm', type: 'money', width: 110 },
    { key: 'difference', header: 'Chênh lệch', type: 'money', sum: true, width: 110, bold: true, title: 'Đếm − phải có (âm = thiếu)' }, { key: 'note', header: 'Ghi chú', width: 200 },
  ],
  qr: [
    { key: 'date', header: 'Ngày bán', type: 'date', width: 90 }, { key: 'code', header: 'Đơn', type: 'code', width: 130 },
    { key: 'total', header: 'Tiền', type: 'money', sum: true, width: 110 },
  ],
  shift: [
    { key: 'date', header: 'Ngày mở', type: 'date', width: 90 }, { key: 'cashier', header: 'Người mở ca', width: 160 },
    { key: 'openingCash', header: 'Tiền đầu ca', type: 'money', width: 110 },
  ],
};
const LOT_COLS: Col<Lot & { level: Level }>[] = [
  { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 }, { key: 'lotNo', header: 'Lô', type: 'code', width: 110 },
  { key: 'expDate', header: 'Hạn dùng', type: 'date', width: 100 }, { key: 'days', header: 'Còn (ngày)', type: 'number', width: 90 },
  { key: 'qty', header: 'SL còn', type: 'qty', width: 80 },
  { key: 'level', header: 'Mức', width: 60, render: (r) => <span className={`badge badge-${TONE[r.level]}`}>{LEVEL_TEXT[r.level]}</span>, value: (r) => r.level },
];
const DETAIL_LINK: Partial<Record<Kind, { label: string; href: string }>> = {
  cost: { label: 'Chi phí khuyến mại (BH24)', href: '/app/pos/chi-phi-km' }, cash: { label: 'Sổ ca bán (BH15)', href: '/app/pos/ca-ban' },
  qr: { label: 'Bán hàng — Máy POS (BH10)', href: '/ban-hang/phieu-ban?nguon=pos' }, shift: { label: 'Sổ ca bán (BH15)', href: '/app/pos/ca-ban' },
  returns: { label: 'Trả lại hàng bán — Máy POS (BH11)', href: '/ban-hang/tra-lai?nguon=pos' }, expiry: { label: 'Tồn theo lô / hạn dùng (Mua hàng)', href: '/mua-hang/lo-han' },
};

export function CanhBaoPage() {
  const api = useApi();
  const r = useRange({ from: vnDay(-29), level: '', kind: '' });
  const a = r.applied;
  const [pick, setPick] = useState<{ branch: string; kind: Kind } | null>(null);
  const q = { from: a.from, to: a.to, branchCodes: a.branches };
  const main = useQuery({
    queryKey: ['pos-admin', 'store-alerts', q],
    queryFn: () => api.getPage<Row[]>(`${M}/reports/store-alerts`, Object.fromEntries(Object.entries(q).filter(([, v]) => v))) as Promise<{ data: Row[]; meta?: Meta }>,
  });
  const lots = useQuery({
    queryKey: ['pos-admin', 'store-alerts-lots'], retry: false,
    queryFn: () => api.get<{ lots: Lot[] }>('/api/v1/purchase/lots').then((x) => x.lots).catch(() => null), // nuot-loi: thiếu quyền xem lô / hạn dùng (Mua hàng) → ô cận date "—", các ô khác vẫn hiện
  });
  const shopCodes = (main.data?.data ?? []).map((x) => x.branchCode).join(',');
  const maxQ = useQuery({
    queryKey: ['pos-admin', 'store-alerts-max', a.to, shopCodes], retry: false, enabled: Boolean(shopCodes),
    queryFn: () => api.get<{ rows: MaxRow[] }>('/api/v1/purchase/stock-on-hand', { to: a.to, branchCodes: shopCodes }).then((x) => x.rows).catch(() => null), // nuot-loi: thiếu quyền xem Tồn kho (Mua hàng) → không đọc được tồn max: ô Tồn cao chỉ xét số ngày bán đủ, cột max "—"
  });
  const detail = useQuery({
    queryKey: ['pos-admin', 'store-alerts-detail', q, pick], enabled: Boolean(pick && pick.kind !== 'expiry'),
    queryFn: () => api.getPage<Record<string, any>[]>(`${M}/reports/store-alerts`, { ...Object.fromEntries(Object.entries(q).filter(([, v]) => v)), view: 'detail', branch: pick!.branch, kind: pick!.kind }) as Promise<{ data: Record<string, any>[]; meta?: Record<string, any> }>,
  });
  const meta = main.data?.meta;
  const lotList = lots.isLoading ? [] : (lots.data ?? null);
  const maxList = maxQ.isLoading || !shopCodes ? [] : (maxQ.data ?? null);
  const rows = useMemo(() => (main.data?.data ?? []).map((x) => {
    const exp = expiryOf(lotList, x.branchCode, x.thresholds);
    const om = overMaxOf(maxList, x.branchCode, x.thresholds);
    const cells = { ...x.cells, high: highCell(x.cells.high, x.highItems, om), expiry: exp.cell } as Record<Kind, Cell>;
    const levels = Object.values(cells).map((c) => c.level);
    const red = levels.filter((l) => l === 'red').length;
    const yellow = levels.filter((l) => l === 'yellow').length;
    return { ...x, cells, red, yellow, risk: red * 2 + yellow, lots: exp.rows, overMax: om };
  }).filter((x) => (a.level === 'red' ? x.red > 0 : a.level === 'yellow' ? x.red + x.yellow > 0 : true))
    .filter((x) => !a.kind || ['red', 'yellow'].includes(x.cells[a.kind as Kind].level))
    .sort((p, n) => n.risk - p.risk || p.branchCode.localeCompare(n.branchCode)), [main.data, lotList, maxList, a.level, a.kind]);
  const shown = KINDS.filter((k) => !a.kind || k.key === a.kind);
  const columns: Col<(typeof rows)[number]>[] = [
    { key: 'branchCode', header: 'Cửa hàng', type: 'code', width: 80 },
    { key: 'branchName', header: 'Tên cửa hàng', width: 150 },
    { key: 'risk', header: <span title="Số ô đỏ × 2 + số ô vàng — cửa hàng đáng lo xếp trên">Điểm rủi ro</span>, type: 'number', width: 70, bold: true },
    ...shown.map((k): Col<(typeof rows)[number]> => ({
      key: k.key, header: <span title={k.title}>{k.label}</span>, width: 96, noFilter: true,
      value: (x) => RANK[x.cells[k.key].level] * 1e12 + Math.abs(x.cells[k.key].value ?? 0),
      render: (x) => {
        const c = x.cells[k.key];
        const t = x.thresholds;
        const tip = `${k.title}${c.level === 'na' ? (k.key === 'expiry' ? '. Không đọc được Tồn theo lô (cần quyền xem lô / hạn dùng ở Mua hàng)' : '. Không đọc được sổ') : ''}. Ngưỡng của cửa hàng: ${Object.entries(t).filter(([n]) => PREFIX[k.key].split('|').some((pf) => n.startsWith(pf))).map(([n, v]) => `${n}=${v}`).join(', ')}`;
        return (
          <button type="button" className={`badge badge-${TONE[c.level]}`} style={{ cursor: 'pointer', border: 0, minWidth: 64 }} title={tip}
            onClick={(e) => { e.stopPropagation(); setPick({ branch: x.branchCode, kind: k.key }); }}>
            {c.text || LEVEL_TEXT[c.level]}
          </button>
        );
      },
    })),
  ];
  const picked = pick ? rows.find((x) => x.branchCode === pick.branch) : undefined;
  // [2026-12-15 04:30 AM Võ Hoàng] PHASE-047 — S047-35: bố cục chung như MH11 (ThanhDanhSach qua ui-kit) — Kỳ / Chi nhánh trên thanh, Mức / Loại cảnh báo ở ngăn Bộ lọc (đóng góp)
  const t = useLocThanh(r, { level: '', kind: '' });
  const nb = useNutBang();
  const set = (k: 'level' | 'kind', v: string) => t.bl.dat(k, v);
  const total = rows.length;
  return (
    <div>
      <PageHeader helpKey="pos-canh-bao" title="Cảnh báo cửa hàng" code="BH26" subtitle="Mỗi cửa hàng một dòng, mỗi loại cảnh báo một ô đỏ / vàng / xanh theo ngưỡng ở Cài đặt bán hàng (BH17). Điểm rủi ro = ô đỏ × 2 + ô vàng. Bấm ô để xem chi tiết." />
      <div className="card">
        <ThanhDanhSach huongDan="pos-canh-bao" lamMoi={() => void main.refetch()} bang={nb} ky={t.ky} chiNhanh={t.chiNhanh} boLoc={t.bl.boLoc(
        <>
          <label className="rp-field">
            <span>Mức</span>
            <select className="input" value={t.bl.nhap.level} onChange={(e) => set('level', e.target.value)}>
              <option value="">Mọi cửa hàng</option><option value="red">Có ô đỏ</option><option value="yellow">Có ô đỏ / vàng</option>
            </select>
          </label>
          <label className="rp-field">
            <span>Loại cảnh báo</span>
            <select className="input" value={t.bl.nhap.kind} onChange={(e) => set('kind', e.target.value)}>
              <option value="">Tất cả</option>{KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
            </select>
          </label>
        </>,
        )} />
        {main.isLoading ? <Loading /> : main.error ? <ErrorBox error={errorText(main.error)} /> : (
          <>
            <KpiCards items={[
              { key: 'n', label: 'Cửa hàng có số liệu', value: total },
              { key: 'r', label: 'Cửa hàng có ô đỏ', value: rows.filter((x) => x.red > 0).length, tone: 'bad' },
              { key: 'y', label: 'Cửa hàng chỉ có ô vàng', value: rows.filter((x) => !x.red && x.yellow > 0).length, tone: 'warn' },
            ]} />
            <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={columns as GridColumn<(typeof rows)[number]>[]} rowKey={(x) => x.branchCode} storageKey={`pos.canh-bao.${shown.length}`}
              rowClassName={(x) => (pick?.branch === x.branchCode ? 'selected' : '')} maxHeight="50vh"
              emptyText="Không có cửa hàng nào phát sinh / có cảnh báo trong kỳ" exportName="canh-bao-cua-hang" exportTitle={`Cảnh báo cửa hàng ${ky(a.from, a.to)}`} />
          </>
        )}
        {pick && (
          <div className="card" style={{ marginTop: 8, padding: 8 }}>
            <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <b>{KINDS.find((k) => k.key === pick.kind)?.label} · {pick.branch}{picked ? ` — ${picked.branchName}` : ''}</b>
              {picked && pick.kind === 'revenue' && <span className="muted">Kỳ này {vnd(picked.net)} · cùng kỳ tháng trước ({ky(meta?.compare?.from, meta?.compare?.to)}) {vnd(picked.prevNet)}</span>}
              {picked && pick.kind === 'cost' && <span className="muted">Chi phí {vnd(picked.cost)} / doanh thu thuần {vnd(picked.net)} — <b>chỉ tính chi phí có ghi chi nhánh</b> (TK {meta?.costAccounts?.join(', ')})</span>}
              {DETAIL_LINK[pick.kind] && <a className="btn btn-xs" href={DETAIL_LINK[pick.kind]!.href}>{DETAIL_LINK[pick.kind]!.label}</a>}
              <button type="button" className="btn btn-xs" onClick={() => setPick(null)}>Đóng</button>
            </div>
            {pick.kind === 'expiry' ? (
              lotList === null ? <p className="muted">Không đọc được Tồn theo lô / hạn dùng — cần quyền xem <b>Lô / hạn dùng</b> ở Mua hàng.</p> : (
                <DataGrid rows={picked?.lots ?? []} columns={LOT_COLS as GridColumn<Lot & { level: Level }>[]} rowKey={(x) => `${x.sku}|${x.lotNo}|${x.expDate}`} storageKey="pos.canh-bao.lo"
                  maxHeight="40vh" emptyText="Không có lô cận date" exportName="canh-bao-lo-can-date" exportTitle={`Lô cận date ${pick.branch}`} />
              )
            ) : detail.isLoading ? <Loading /> : detail.error ? <ErrorBox error={errorText(detail.error)} /> : (
              <>
                {pick.kind === 'high' && (picked?.overMax ? (
                  <>
                    <b>Vượt tồn max</b> <span className="muted">(MH16 / MH17 — mã có max xét theo max)</span>
                    <DataGrid rows={picked.overMax.rows} columns={OVER_COLS as GridColumn<OverMax>[]} rowKey={(x) => `${x.sku}|${x.warehouse}`} storageKey="pos.canh-bao.max"
                      maxHeight="30vh" emptyText="Không có mã vượt tồn max" exportName="canh-bao-vuot-max" exportTitle={`Vượt tồn max ${pick.branch}`} />
                    <b>Mã chưa có tồn max — theo số ngày bán đủ</b>
                  </>
                ) : <p className="muted">Không đọc được tồn max (cần quyền xem Tồn kho ở Mua hàng) — chỉ xét theo số ngày bán đủ.</p>)}
                {pick.kind === 'cost' && detail.data?.meta?.ledger === 'unavailable' && <p className="muted">Không đọc được sổ cái (thiếu quyền đọc sổ).</p>}
                <DataGrid rows={pick.kind === 'high' && picked?.overMax ? (detail.data?.data ?? []).filter((x) => !picked.overMax!.skus.has(x.sku)).map((x) => ({ ...x, max: null }))
                  : pick.kind === 'high' ? (detail.data?.data ?? []).map((x) => ({ ...x, max: undefined })) : (detail.data?.data ?? [])} columns={DETAIL_COLS[pick.kind as Exclude<Kind, 'expiry'>] as GridColumn<Record<string, any>>[]}
                  rowKey={(x, i) => `${x.by ?? ''}|${x.key ?? x.sku ?? x.code ?? x.shiftId ?? ''}|${x.warehouse ?? ''}|${i}`} storageKey={`pos.canh-bao.${pick.kind}`}
                  maxHeight="40vh" emptyText="Không có dòng chi tiết" exportName={`canh-bao-${pick.kind}`} exportTitle={`Cảnh báo ${pick.kind} — ${pick.branch} ${ky(a.from, a.to)}`} />
              </>
            )}
          </div>
        )}
        <div className="muted" style={{ fontSize: 12 }}>
          {/* NT-BH-099 B8 (5): bớt chữ — cách tính ở chú thích rê chuột; còn hiện các dòng báo thiếu dữ liệu */}
          <GoiY text={`Kỳ mặc định 30 ngày gần nhất (tối đa 92 ngày), tính khi mở màn; so với cùng kỳ tháng trước${meta?.compare ? ` (${ky(meta.compare.from, meta.compare.to)})` : ''}. Doanh thu gồm đơn máy bán hoàn tất và phiếu BH10 / BH11 đã duyệt, gồm thuế. Chi phí: chỉ tính chi phí có ghi chi nhánh; chi phí chung công ty không phân bổ. Ngưỡng khai ở Cài đặt bán hàng (BH17) — bộ chung, sửa riêng được từng cửa hàng.`} />
          {meta?.phieuBan === 'unavailable' && <b> Chưa gồm phiếu BH10 (module Phiếu bán nhập tay chưa bật hoặc bạn chưa có quyền xem).</b>}
          {meta?.ledger === 'unavailable' && <b> Không đọc được sổ cái — ô chi phí để "—".</b>}
          {maxList === null && <b> Không đọc được tồn max (cần quyền xem Tồn kho ở Mua hàng) — ô Tồn cao chỉ xét số ngày bán đủ.</b>}
          {lotList === null && !lots.isLoading && <b> Không đọc được Tồn theo lô (cần quyền xem lô / hạn dùng ở Mua hàng) — ô cận date để "—".</b>}
        </div>
      </div>
    </div>
  );
}

const PREFIX: Record<Kind, string> = {
  revenue: 'revenue_drop', negative: 'negative_stock', high: 'high_stock|over_max', slow: 'slow_days', cost: 'cost_', expiry: 'expiry_days',
  returns: 'return_ratio', cash: 'cash_diff', qr: 'qr_pending', shift: 'open_shift',
};
