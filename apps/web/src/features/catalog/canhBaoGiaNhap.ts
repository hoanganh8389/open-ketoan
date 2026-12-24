// [2026-12-23 11:00 PM Võ Hoàng] NT-DM-032 (chốt 23/12 mục 9) — cảnh báo giá bán thấp hơn giá nhập ở DM14: hai mốc giá vốn BQ kỳ gần nhất + giá mua lần cuối,
//   quy theo ĐVT của dòng (máy chủ đã nhân tỷ lệ quy đổi). CHỈ cảnh báo, vẫn ghi. Dùng chung cho lưới sửa giá và trình nhập Excel đơn giá (đóng góp)
/** API: GET /api/v1/catalog/price-lists/:code/cost-refs?skus= */
import { api } from '@/lib/api';
import { date, money } from '@/lib/format';
import type { ShellT } from '@bizcity/web-shell/i18n';

export interface MocGiaNhap { sku: string; unit: string; avgCost: number | null; avgPeriod: string | null; lastPurchase: number | null; lastPurchaseAt: string | null }
type T = ShellT;

export const khoaMoc = (sku: string, unit: string) => `${sku}|${unit}`;

/** Mốc giá nhập của một bảng giá; skus có thì chỉ các mã đó. */
export async function taiMocGiaNhap(code: string, skus?: string[]): Promise<Map<string, MocGiaNhap>> {
  const qs = skus ? `?skus=${encodeURIComponent([...new Set(skus)].join(','))}` : '';
  const ds = await api.get<MocGiaNhap[]>(`/api/v1/catalog/price-lists/${encodeURIComponent(code)}/cost-refs${qs}`);
  return new Map(ds.map((m) => [khoaMoc(m.sku, m.unit), m]));
}

/** Giá bán thấp hơn mốc nào (giá trống = không xét). */
export function duoiMoc(price: number | null | undefined, m: MocGiaNhap | undefined): { von: boolean; mua: boolean } | null {
  if (price === null || price === undefined || !m) return null;
  const von = m.avgCost !== null && price < m.avgCost;
  const mua = m.lastPurchase !== null && price < m.lastPurchase;
  return von || mua ? { von, mua } : null;
}

/** Chữ các mốc bị thấp hơn, vd "giá vốn BQ 120.000 (kỳ 11/2026) / giá mua lần cuối 118.000 (12/12/2026)". */
export function chuMoc(t: T, m: MocGiaNhap, d: { von: boolean; mua: boolean }): string {
  return [
    d.von && m.avgCost !== null ? t('ketoan:price.below_cost.avg', { price: money(m.avgCost), period: m.avgPeriod ?? '' }) : '',
    d.mua && m.lastPurchase !== null ? t('ketoan:price.below_cost.last', { price: money(m.lastPurchase), date: date(m.lastPurchaseAt) }) : '',
  ].filter(Boolean).join(' / ');
}

export interface DongDuoiGiaNhap { sku: string; unit: string; price: number; moc: MocGiaNhap; duoi: { von: boolean; mua: boolean } }

/** Các dòng (mã, ĐVT, giá mới) thấp hơn giá nhập, kèm mốc bị thấp hơn (chữ dựng ở màn bằng chuMoc). */
export function dongDuoiGiaNhap(rows: { sku: string; unit: string; price: number | null | undefined }[], moc: Map<string, MocGiaNhap>): DongDuoiGiaNhap[] {
  const out: DongDuoiGiaNhap[] = [];
  for (const r of rows) {
    const m = moc.get(khoaMoc(r.sku, r.unit));
    const d = duoiMoc(r.price, m);
    if (d && m) out.push({ sku: r.sku, unit: r.unit, price: r.price as number, moc: m, duoi: d });
  }
  return out;
}
