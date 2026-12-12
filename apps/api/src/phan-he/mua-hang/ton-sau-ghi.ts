// @bizcity-layer D modules/mua-hang
// [2026-12-13 Nguyễn Văn Thủy] MH — TỒN SAU KHI GHI SỔ (luồng Nháp ⇄ Ghi sổ / Bỏ ghi sổ): mỗi lần Ghi sổ phiếu mua (kể cả ghi lại sau khi sửa,
// thay / điều chỉnh hoá đơn) tính tồn từng mã × kho của CHI NHÁNH phiếu: tồn hiện có không kể phiếu này → phần phiếu tăng / giảm → tồn sau,
// và tồn thấp nhất từ ngày hạch toán trở đi (phiếu sửa lùi ngày có thể làm âm ở giữa kỳ dù cuối kỳ dương). Âm → cảnh báo đỏ, kế toán quyết. (đóng góp)
import { sql } from 'kysely';
import { baseUnitOf, ratioOf, type PDoc } from '@bizcity/mua-hang-domain';
import { toNumber, type Db } from '../../db/client.js';
import { unitsOf } from './gia-mua.js';
import { defaultWarehouseCache } from '../../modules/warehouses/default-warehouse.js';

export interface DongTon {
  sku: string; name: string; unit: string; warehouseCode: string;
  /** Tồn hiện có (ĐVT gốc), không kể phiếu này. */
  truoc: number;
  /** Phiếu làm tăng (+) / giảm (−). */
  phieu: number;
  /** Tồn sau khi ghi sổ (hiện tại). */
  sau: number;
  /** Tồn thấp nhất kể từ ngày hạch toán của phiếu (sau khi ghi) và ngày đó. */
  thapNhat: number; ngayThapNhat: string;
  am: boolean;
}

/** Chiều kho của một dòng theo loại phiếu: +1 tăng tồn, −1 giảm tồn, 0 không qua kho. */
function chieu(kind: string, dir?: string): number {
  if (kind === 'receipt' || kind === 'gift_in') return 1;
  if (kind === 'return' || kind === 'gift_out') return -1;
  if (kind === 'exchange') return dir === 'out' ? -1 : 1;
  return 0;
}

const ngay = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));

/** Tồn trước / sau khi ghi sổ phiếu, trong các kho của chi nhánh phiếu. eventIds = chứng từ kế toán của phiếu đang có trong sổ (bỏ ra khỏi "trước"). */
export async function tonSauGhi(trx: Db, tenantId: string, d: Pick<PDoc, 'kind' | 'branchCode' | 'docDate' | 'warehouseCode' | 'lines'>, eventIds: string[] = []): Promise<{ branchCode: string; rows: DongTon[] }> {
  const dong = (d.lines ?? []).filter((l) => l.sku && Number(l.qty) && chieu(d.kind, (l as { dir?: string }).dir));
  if (!dong.length || !d.branchCode) return { branchCode: d.branchCode ?? '', rows: [] };
  const units = await unitsOf(trx, tenantId, dong.map((l) => l.sku!));
  const br = await trx.selectFrom('branches').select('id').where('tenant_id', '=', tenantId).where('code', '=', d.branchCode).executeTakeFirst();
  if (!br) return { branchCode: d.branchCode, rows: [] };
  // Dòng không ghi kho → kho mặc định của chi nhánh (như sổ kho ghi).
  const khoMacDinh = await defaultWarehouseCache(trx, tenantId)(String(br.id));
  const hieuLuc = new Map<string, { sku: string; name: string; unit: string; wh: string; q: number }>();
  for (const l of dong) {
    const us = units[l.sku!] ?? [];
    const r = ratioOf(us, l.unit) || 1;
    const wh = (l as { warehouseCode?: string }).warehouseCode || d.warehouseCode || khoMacDinh;
    const k = `${l.sku}|${wh}`;
    const cur = hieuLuc.get(k) ?? { sku: l.sku!, name: l.name ?? '', unit: (us.length ? baseUnitOf(us) : l.unit) || l.unit, wh, q: 0 };
    cur.q += chieu(d.kind, (l as { dir?: string }).dir) * Number(l.qty) * r;
    hieuLuc.set(k, cur);
  }
  const skus = [...new Set([...hieuLuc.values()].map((x) => x.sku))];
  const boRa = eventIds.length ? sql`AND event_id NOT IN (${sql.join(eventIds.map((e) => sql`${e}::bigint`))})` : sql``;
  const mv = (await sql<{ sku: string; wh: string; d: unknown; q: string }>`
    SELECT sku, warehouse_code AS wh, doc_date AS d, sum(qty)::text AS q FROM inventory_movements
     WHERE tenant_id = ${tenantId} AND branch_id = ${br.id} AND sku IN (${sql.join(skus)}) ${boRa}
     GROUP BY 1, 2, 3 ORDER BY 3`.execute(trx)).rows;
  const ngayPhieu = ngay(d.docDate);
  const rows: DongTon[] = [];
  for (const x of hieuLuc.values()) {
    const ds = mv.filter((m) => m.sku === x.sku && m.wh === x.wh).map((m) => ({ d: ngay(m.d), q: toNumber(m.q) }));
    const truoc = ds.reduce((s, m) => s + m.q, 0);
    // Tồn cuối ngày hạch toán (đã cộng phiếu), rồi từng ngày sau đó.
    let chay = ds.filter((m) => m.d <= ngayPhieu).reduce((s, m) => s + m.q, 0) + x.q;
    let thapNhat = chay, ngayThap = ngayPhieu;
    for (const m of ds.filter((m) => m.d > ngayPhieu)) { chay += m.q; if (chay < thapNhat) { thapNhat = chay; ngayThap = m.d; } }
    const r4 = (n: number) => Math.round(n * 10000) / 10000;
    const sau = r4(truoc + x.q);
    rows.push({ sku: x.sku, name: x.name, unit: x.unit, warehouseCode: x.wh, truoc: r4(truoc), phieu: r4(x.q), sau, thapNhat: r4(thapNhat), ngayThapNhat: ngayThap, am: r4(thapNhat) < 0 || sau < 0 });
  }
  return { branchCode: d.branchCode, rows: rows.sort((a, b) => Number(b.am) - Number(a.am) || a.sku.localeCompare(b.sku)) };
}
