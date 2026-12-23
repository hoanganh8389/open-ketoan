/**
 * Đọc số liệu cho màn BH28 Điều chuyển cho đơn tạm (phiếu NT-BH-116, chốt 11/12 câu C3): đơn online còn mở, tồn kho bán từng chi nhánh,
 * bán 7 ngày gần nhất của máy bán → domain/transfer-suggest.ts tính thiếu / dư / gợi ý nguồn. Chỉ đọc; lập đề nghị điều chuyển ở KHO04.
 */
// [2026-12-11 11:43 AM Võ Hoàng] NGHIEM-THU — NT-BH-116: số liệu hàng thiếu cho đơn tạm theo shop × khung giờ (đóng góp)
import { sql, type ActionContext } from '@bizcity/module-sdk';
import { todayVn } from './read.js';
import { DEFAULT_COVER_DAYS, HORIZONS, dueWithin, suggestTransfers, type SuggestOrder } from './domain/transfer-suggest.js';
import type { OnlineLine } from './online-orders.js';
import { luongChoMoiCuaHang } from './ghi-so.js';

type Tx = Parameters<Parameters<ActionContext['data']['module']>[0]>[0];
type Qty = Map<string, Map<string, number>>;

const add = (m: Qty, b: string, s: string, q: number) => {
  const x = m.get(b) ?? new Map<string, number>();
  x.set(s, (x.get(s) ?? 0) + q);
  m.set(b, x);
};

/** Kho bán của từng chi nhánh (như catalog.saleWarehouseOf): kho mặc định đang dùng, không có thì kho đang dùng duy nhất; trống = chưa khai kho. */
async function saleWarehouses(tx: Tx): Promise<Map<string, string>> {
  const rows = (await sql<{ code: string; branch_code: string; is_default: boolean | null; is_active: boolean | null }>`
    SELECT code, branch_code, is_default, is_active FROM bizcity_read.warehouses ORDER BY branch_code, code`.execute(tx)).rows;
  const by = new Map<string, typeof rows>();
  for (const w of rows) if (w.is_active !== false) by.set(w.branch_code, [...(by.get(w.branch_code) ?? []), w]);
  const out = new Map<string, string>();
  for (const [b, ws] of by) out.set(b, (ws.find((w) => w.is_default) ?? (ws.length === 1 ? ws[0] : undefined))?.code ?? '');
  return out;
}

export async function transferSuggest(tx: Tx, opts: { branches?: readonly string[] | undefined; horizonHours: number; coverDays: number; defaultCoverDays?: number }) {
  const now = new Date().toISOString();
  const today = todayVn();
  const branches = (await sql<{ code: string; name: string; level: string | null }>`
    SELECT code, name, level FROM bizcity_read.branches WHERE is_active IS NOT FALSE ORDER BY code`.execute(tx)).rows;
  const raw = (await sql<{ code: string; branch_code: string; lines: OnlineLine[]; due_at: Date }>`
    SELECT code, branch_code, lines, COALESCE(appointment_at, created_at) AS due_at FROM mod_pos.online_orders
     WHERE status IN ('new', 'confirmed', 'shipping') ORDER BY due_at`.execute(tx)).rows;
  const base = { now, date: today, horizonHours: opts.horizonHours, coverDays: opts.coverDays, horizons: [...HORIZONS], defaultCoverDays: opts.defaultCoverDays ?? DEFAULT_COVER_DAYS }; // [2026-12-11 02:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-116: mặc định theo cài đặt transfer_reserve_days (đóng góp)
  const skus = [...new Set(raw.flatMap((o) => o.lines.map((l) => l.sku)))];
  if (!skus.length) return { ...base, rows: [], byHorizon: HORIZONS.map((h) => ({ hours: h, orders: 0, shortRows: 0 })), problems: [] };

  const products = new Map((await sql<{ sku: string; name: string; unit: string | null }>`
    SELECT sku, name, unit FROM bizcity_read.products WHERE sku IN (${sql.join(skus)})`.execute(tx)).rows.map((p) => [p.sku, { name: p.name, unit: p.unit ?? '' }]));
  const ratios = new Map<string, number>();
  for (const r of (await sql<{ sku: string; unit: string; ratio: string }>`
    SELECT DISTINCT sku, unit, ratio FROM bizcity_read.branch_prices WHERE sku IN (${sql.join(skus)}) AND ratio IS NOT NULL`.execute(tx)).rows) {
    ratios.set(`${r.sku}|${r.unit.trim().toLowerCase()}`, Number(r.ratio));
  }
  const problems: { sku: string; message: string }[] = [];
  const ratioOf = (sku: string, unit: string) => {
    const u = unit.trim().toLowerCase();
    if (!u || u === (products.get(sku)?.unit ?? '').trim().toLowerCase()) return 1;
    const r = ratios.get(`${sku}|${u}`);
    if (r) return r;
    if (!problems.some((p) => p.sku === sku)) problems.push({ sku, message: `Mã ${sku}: chưa khai quy đổi ĐVT "${unit}" ở bảng giá — tính như ĐVT nhỏ nhất` });
    return 1;
  };
  const orders: SuggestOrder[] = raw.map((o) => ({
    code: o.code, branch: o.branch_code, dueAt: new Date(o.due_at).toISOString(),
    lines: o.lines.map((l) => ({ sku: l.sku, qty: l.qty * ratioOf(l.sku, l.unitName ?? '') })),
  }));

  const wh = await saleWarehouses(tx);
  const stock: Qty = new Map();
  for (const r of (await sql<{ branch_code: string; warehouse_code: string | null; sku: string; qty: string }>`
    SELECT branch_code, warehouse_code, sku, sum(qty) AS qty FROM bizcity_read.stock_on_hand WHERE sku IN (${sql.join(skus)})
     GROUP BY branch_code, warehouse_code, sku`.execute(tx)).rows) {
    const w = wh.get(r.branch_code) ?? '';
    if (!w || (r.warehouse_code ?? '') === '' || r.warehouse_code === w) add(stock, r.branch_code, r.sku, Number(r.qty));
  }
  // [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — trừ chứng từ máy bán đang chờ chốt ngày (tồn sổ chưa trừ) (đóng góp)
  for (const r of await luongChoMoiCuaHang(tx, skus)) {
    const w = wh.get(r.branch) ?? '';
    if (!w || r.warehouse === '' || r.warehouse === w) add(stock, r.branch, r.sku, r.qty);
  }
  const sold7: Qty = new Map();
  for (const r of (await sql<{ branch_code: string; sku: string; qty: string }>`
    SELECT o.branch_code, l.sku, sum(l.unit_qty * l.unit_ratio) AS qty
      FROM mod_pos.orders o JOIN mod_pos.order_lines l ON l.order_id = o.order_id
     WHERE o.status = 'completed' AND o.business_date > (${today}::date - 7) AND o.business_date <= ${today}::date AND l.sku IN (${sql.join(skus)})
     GROUP BY o.branch_code, l.sku`.execute(tx)).rows) add(sold7, r.branch_code, r.sku, Number(r.qty));

  const input = { now, coverDays: opts.coverDays, branches, orders, stock, sold7, names: products };
  // [2026-12-21 10:05 PM Võ Hoàng] NGHIEM-THU — NT-BH-135: lọc theo danh sách cửa hàng (một mã cũ hoặc nhiều mã / phạm vi chi nhánh) (đóng góp)
  const want = opts.branches?.length ? new Set(opts.branches) : null;
  const only = (rows: ReturnType<typeof suggestTransfers>) => (want ? rows.filter((r) => want.has(r.branch)) : rows);
  const byHorizon = HORIZONS.map((h) => ({
    hours: h,
    orders: dueWithin(orders, now, h).filter((o) => !want || want.has(o.branch)).length,
    shortRows: only(suggestTransfers({ ...input, horizonHours: h })).filter((r) => r.short > 0).length,
  }));
  return { ...base, rows: only(suggestTransfers({ ...input, horizonHours: opts.horizonHours })), byHorizon, problems };
}
