/**
 * Thẻ kho chi tiết của máy POS (phiếu NT-BH-053): một mã, một chi nhánh, khoảng ngày → tồn đầu kỳ, từng chứng từ nhập / xuất, tồn
 * lũy kế, tồn cuối kỳ. Đọc khung nhìn bizcity_read.stock_moves (0239) — mọi kho của chi nhánh, cùng phạm vi MH24 "Sổ kho theo mặt
 * hàng". Chỉ số lượng, không giá vốn.
 */
// [2026-11-28 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-053: SQL đọc thẻ kho máy POS (đóng góp)
import { sql, type ActionContext } from '@bizcity/module-sdk';
import { buildCard, type CardRow, type MoveRow } from './domain/stock-card.js';

type Tx = Parameters<Parameters<ActionContext['data']['module']>[0]>[0];

export interface StockCardResult {
  from: string;
  to: string;
  branch: string;
  product: { sku: string; ten: string; dvt: string } | null;
  ton_dau: number;
  ton_cuoi: number;
  rows: CardRow[];
}

export async function stockCard(tx: Tx, q: { branch: string; sku: string; from: string; to: string }): Promise<StockCardResult> {
  const open = (await sql<{ qty: string | null }>`
    SELECT sum(qty) AS qty FROM bizcity_read.stock_moves
     WHERE branch_code = ${q.branch} AND sku = ${q.sku} AND doc_date < ${q.from}::date`.execute(tx)).rows[0]?.qty;
  const moves = (await sql<{
    doc_key: string; doc_no: string; doc_type: string; doc_date: string; kind: string; source_type: string | null; qty: string;
    partner_name: string | null; counter_branch_code: string | null; z: boolean | null;
  }>`
    SELECT doc_key, max(doc_no) AS doc_no, doc_type, doc_date::text AS doc_date, kind, source_type, sum(qty) AS qty,
           max(partner_name) AS partner_name, max(counter_branch_code) AS counter_branch_code,
           bool_and(hoa_don IN ('cho_hoa_don', 'khong_hoa_don')) AS z
      FROM bizcity_read.stock_moves
     WHERE branch_code = ${q.branch} AND sku = ${q.sku} AND doc_date BETWEEN ${q.from}::date AND ${q.to}::date
     GROUP BY doc_key, doc_type, doc_date, kind, source_type
     ORDER BY doc_date, min(received_at), max(doc_no), kind`.execute(tx)).rows;
  const product = (await sql<{ sku: string; name: string | null; unit: string | null }>`
    SELECT sku, name, unit FROM bizcity_read.products WHERE sku = ${q.sku} LIMIT 1`.execute(tx)).rows[0];
  const rows: MoveRow[] = moves.map((m) => ({
    docKey: m.doc_key, docNo: m.doc_no ?? '', docType: m.doc_type, docDate: m.doc_date, kind: m.kind, sourceType: m.source_type,
    qty: Number(m.qty), partnerName: m.partner_name, counterBranch: m.counter_branch_code, ...(m.z ? { z: true } : {}),
  }));
  const opening = open === null || open === undefined ? 0 : Number(open);
  const card = buildCard(opening, rows);
  return {
    from: q.from, to: q.to, branch: q.branch,
    product: product ? { sku: product.sku, ten: product.name ?? '', dvt: product.unit ?? '' } : null,
    ton_dau: Math.round(opening * 10000) / 10000,
    ton_cuoi: card.tonCuoi,
    rows: card.rows,
  };
}
