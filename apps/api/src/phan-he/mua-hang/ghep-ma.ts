// @bizcity-layer D modules/mua-hang
// [2026-12-04 10:45 PM Nguyễn Văn Thủy] HD — PHIẾU GHÉP MÃ HÀNG NCC ("huấn luyện" mã, docs/nghiep-vu/39 GĐ3, migration 0207) (đóng góp)
/**
 * Hàng NCC chưa ghép (mã tạm ~NNNNNN, 0204) → mã mình:
 *   danhSach()  hàng NCC + tồn còn dưới mã tạm (theo kho) + trạng thái chờ ghép / chờ duyệt / đã ghép
 *   deNghi()    chọn mã mình + ĐVT mình tương ứng 1 ĐVT NCC (tỉ lệ lấy theo ĐVT của mặt hàng) → chờ duyệt
 *   duyet()     NGƯỜI KHÁC người đề nghị: ghi "đã học" (hoá đơn sau tự nhận mã mình); tồn còn ở mã tạm từng kho → phiếu điều chỉnh
 *               kho hai chiều mục đích GHEP-MA (giảm mã tạm, tăng mã mình × tỉ lệ, CÙNG giá trị, đối ứng = TK kho ACC41 → số dư không đổi);
 *               mã tạm → đã ghép. Chứng từ cũ giữ mã tạm + cột NCC, hiện thêm "→ mã mình".
 *   tuChoi()    về chờ ghép, ghi lý do.
 * Sổ chứng từ chung (Document Kernel, docs/nghiep-vu/26): phiếu ghép mã = `mua-hang.item_mapping:<id>`, loại inventory.item_mapping,
 * chờ duyệt → pending, đã ghép → done; liên kết `ledger` tới phiếu chuyển mã `mua-hang.ghep-ma:<id>-<n>` (trigger 0208).
 * Giới hạn: giá trị chuyển = tồn × đơn giá bình quân nhập của mã tạm lúc duyệt; tính giá vốn cuối tháng khác thì chênh lệch nằm ở TK kho.
 */
import { sql } from 'kysely';
import { z } from 'zod';
import { ingestDocumentSchema, type IngestDocument } from '@ketoan/contracts';
import type { Db } from '../../db/client.js';
import type { AuthContext } from '../../core/auth.js';
import { Errors } from '../../core/errors.js';
import { postDocumentIn } from '../../kernel/public.js';
import { learn, matchLines, matchSources } from './hoa-don.js';
import type { InvoiceLine, MatchCandidate } from '@bizcity/mua-hang-domain';
import { appendRunLog } from '@bizcity/platform/core/run-log';

/** Nhật ký huấn luyện mã hàng NCC (JSONL, DATA_DIR/nhat-ky/mua-hang-huan-luyen/…). */
export const HUAN_LUYEN_STREAM = 'mua-hang-huan-luyen';

export const deNghiSchema = z.object({ sku: z.string().trim().min(1), unit: z.string().trim().min(1), note: z.string().trim().max(500).optional() });
export const tuChoiSchema = z.object({ note: z.string().trim().min(3, 'Ghi lý do từ chối').max(500) });

const MUC_DICH = 'GHEP-MA';

export interface HangNcc {
  id: string; partnerCode: string; partnerName: string; nccSku: string; nccName: string; nccUnit: string; code: string; status: 'cho_ghep' | 'cho_duyet' | 'da_ghep';
  ton: number; kho: string[]; proposedSku: string | null; proposedUnit: string | null; proposedRatio: number | null; proposedBy: string | null; proposedName: string | null; proposedAt: string | null;
  targetSku: string | null; targetUnit: string | null; ratio: number | null; mappedBy: string | null; mappedName: string | null; mappedAt: string | null; note: string; reclassDocs: unknown[];
  /** Chờ ghép: gợi ý mã mình (điểm giống tên), giá / thuế lần mua gần nhất — để tạo nhanh mặt hàng. */
  candidates?: MatchCandidate[]; lastPrice?: number | null; taxRate?: number | null;
}

export async function danhSach(trx: Db, tenantId: string, status?: string): Promise<HangNcc[]> {
  const r = await sql<Record<string, unknown>>`
    SELECT s.id::text, s.partner_code, COALESCE(p.name, s.partner_code) AS partner_name,
           (SELECT u.full_name FROM users u WHERE u.tenant_id = s.tenant_id AND 'user:' || u.id = s.proposed_by) AS proposed_name,
           (SELECT u.full_name FROM users u WHERE u.tenant_id = s.tenant_id AND 'user:' || u.id = s.mapped_by) AS mapped_name, s.ncc_sku, s.ncc_name, s.ncc_unit, s.code, s.status,
           s.proposed_sku, s.proposed_unit, s.proposed_ratio::text, s.proposed_by, s.proposed_at, s.target_sku, s.target_unit, s.ratio::text, s.mapped_by, s.mapped_at, s.note, s.reclass_docs,
           (SELECT jsonb_build_object('price', l.price, 'tax', l.tax_rate) FROM supplier_invoice_lines l JOIN supplier_invoices i ON i.id = l.invoice_id
             WHERE l.tenant_id = s.tenant_id AND i.partner_code = s.partner_code AND lower(trim(l.ncc_unit)) = lower(s.ncc_unit)
               AND (CASE WHEN s.ncc_sku <> '' THEN lower(trim(l.ncc_sku)) = lower(s.ncc_sku) ELSE lower(trim(l.ncc_name)) = lower(s.ncc_name) END)
             ORDER BY i.invoice_date DESC NULLS LAST, l.id DESC LIMIT 1) AS gan_nhat,
           COALESCE((SELECT sum(m.qty) FROM inventory_movements m WHERE m.tenant_id = s.tenant_id AND m.item_id = s.item_id), 0)::text AS ton,
           COALESCE((SELECT array_agg(DISTINCT m.warehouse_code) FROM inventory_movements m WHERE m.tenant_id = s.tenant_id AND m.item_id = s.item_id AND m.warehouse_code <> ''), '{}') AS kho
      FROM supplier_items s LEFT JOIN partners p ON p.tenant_id = s.tenant_id AND p.code = s.partner_code
     WHERE s.tenant_id = ${tenantId}::bigint ${status ? sql`AND s.status = ${status}` : sql``}
     ORDER BY s.status = 'cho_duyet' DESC, s.status = 'cho_ghep' DESC, s.created_at DESC LIMIT 2000`.execute(trx);
  const n = (x: unknown) => (x === null || x === undefined ? null : Number(x));
  const rows: HangNcc[] = r.rows.map((x) => ({
    id: String(x.id), partnerCode: String(x.partner_code), partnerName: String(x.partner_name), nccSku: String(x.ncc_sku), nccName: String(x.ncc_name), nccUnit: String(x.ncc_unit),
    code: String(x.code), status: x.status as HangNcc['status'], ton: Number(x.ton), kho: (x.kho as string[]) ?? [],
    proposedSku: (x.proposed_sku as string) ?? null, proposedUnit: (x.proposed_unit as string) ?? null, proposedRatio: n(x.proposed_ratio), proposedBy: (x.proposed_by as string) ?? null, proposedName: (x.proposed_name as string) ?? null,
    proposedAt: x.proposed_at ? new Date(x.proposed_at as string).toISOString() : null, targetSku: (x.target_sku as string) ?? null, targetUnit: (x.target_unit as string) ?? null,
    ratio: n(x.ratio), mappedBy: (x.mapped_by as string) ?? null, mappedName: (x.mapped_name as string) ?? null, mappedAt: x.mapped_at ? new Date(x.mapped_at as string).toISOString() : null, note: String(x.note ?? ''), reclassDocs: (x.reclass_docs as unknown[]) ?? [],
    lastPrice: n((x.gan_nhat as { price?: unknown } | null)?.price), taxRate: n((x.gan_nhat as { tax?: unknown } | null)?.tax),
  }));
  // [2026-12-05 01:00 AM Nguyễn Văn Thủy] HD — nhận diện mã chuyển về phiếu ghép: gợi ý mã giống tên (cùng bộ nhận diện của hoá đơn NCC) (đóng góp)
  const cho = rows.filter((x) => x.status === 'cho_ghep');
  for (const pc of [...new Set(cho.map((x) => x.partnerCode))]) {
    const ds = cho.filter((x) => x.partnerCode === pc);
    const src = await matchSources(trx, tenantId, pc);
    const ls = await matchLines(trx, tenantId, src, ds.map((x, i) => ({ lineNo: i + 1, nccSku: x.nccSku, nccName: x.nccName, nccUnit: x.nccUnit, qty: 0, price: 0, discountAmount: 0, amount: 0, taxRate: null, taxAmount: 0, isGift: false, sku: null, unit: null, matchSource: 'none' }) as InvoiceLine));
    ds.forEach((x, i) => {
      const l = ls[i]!;
      x.candidates = l.sku ? [{ sku: l.sku, name: src.products.find((p) => p.sku === l.sku)?.name ?? l.sku, unit: l.unit ?? undefined, score: 1, why: 'Đã học / đã khai' }, ...(l.candidates ?? [])] : (l.candidates ?? []);
    });
  }
  return rows;
}

async function hang(trx: Db, tenantId: string, id: string) {
  const s = await trx.selectFrom('supplier_items').selectAll().where('tenant_id', '=', tenantId).where('id', '=', id).executeTakeFirst();
  if (!s) throw Errors.notFound('hàng NCC chưa ghép');
  return s;
}

/** Tỉ lệ ĐVT `unit` của mặt hàng về ĐVT nhỏ nhất (ĐVT gốc = 1). Không có ĐVT đó → lỗi đúng ô. */
async function tiLe(trx: Db, tenantId: string, sku: string, unit: string): Promise<{ ratio: number; base: string; name: string }> {
  const p = await trx.selectFrom('products').select(['sku', 'name', 'unit']).where('tenant_id', '=', tenantId).where('sku', '=', sku).executeTakeFirst();
  if (!p) throw Errors.validation(`Mã ${sku} không có trong danh mục mặt hàng (DM10)`, { findings: [{ code: 'VALIDATION_ERROR', field: 'sku', title: 'Chọn mã có trong danh mục' }] });
  if (sku.startsWith('~')) throw Errors.validation('Không ghép vào một mã tạm khác — chọn mã mình ở danh mục', { findings: [{ code: 'VALIDATION_ERROR', field: 'sku', title: 'Chọn mã mình' }] });
  const us = await trx.selectFrom('product_units').select(['unit', 'ratio']).where('tenant_id', '=', tenantId).where('sku', '=', sku).execute();
  // [2026-12-09 09:00 AM Nguyễn Văn Thủy] MH — mã không khai ĐVT nào (dịch vụ thêm nhanh chỉ có tên): nhận ĐVT trên hoá đơn, tỉ lệ 1 — dịch vụ không tồn kho,
  //   không quy đổi. Trước: ĐVT rỗng → duyệt đề nghị ghép báo "không có đề nghị ghép đang chờ duyệt" (đóng góp)
  if (!us.length && !(p.unit ?? '').trim()) return { ratio: 1, base: unit, name: p.name };
  const base = us.find((u) => Number(u.ratio) === 1)?.unit ?? p.unit;
  const u = us.find((x) => x.unit.toLowerCase() === unit.toLowerCase()) ?? (unit.toLowerCase() === (p.unit ?? '').toLowerCase() ? { unit: p.unit, ratio: '1' } : null);
  if (!u) throw Errors.validation(`Mặt hàng ${sku} chưa khai ĐVT "${unit}" — khai ĐVT (tỉ lệ) ở DM10 rồi ghép`, { findings: [{ code: 'VALIDATION_ERROR', field: 'unit', title: 'ĐVT chưa khai ở mặt hàng' }] });
  return { ratio: Number(u.ratio), base, name: p.name };
}

export async function deNghi(trx: Db, tenantId: string, actor: string, id: string, b: z.infer<typeof deNghiSchema>) {
  const s = await hang(trx, tenantId, id);
  if (s.status === 'da_ghep') throw Errors.conflict(`Hàng NCC ${s.code} đã ghép vào ${s.target_sku}`);
  const t = await tiLe(trx, tenantId, b.sku, b.unit);
  await trx.updateTable('supplier_items').set({ status: 'cho_duyet', proposed_sku: b.sku, proposed_unit: b.unit, proposed_ratio: String(t.ratio), proposed_by: actor, proposed_at: new Date(), note: b.note ?? '', updated_at: new Date() })
    .where('id', '=', s.id).execute();
  return { id, status: 'cho_duyet', ratio: t.ratio };
}

export async function tuChoi(trx: Db, tenantId: string, actor: string, id: string, b: z.infer<typeof tuChoiSchema>) {
  const s = await hang(trx, tenantId, id);
  if (s.status !== 'cho_duyet') throw Errors.conflict('Chỉ từ chối được đề nghị đang chờ duyệt');
  await trx.updateTable('supplier_items').set({ status: 'cho_ghep', proposed_sku: null, proposed_unit: null, proposed_ratio: null, note: `Từ chối (${actor}): ${b.note}`, updated_at: new Date() }).where('id', '=', s.id).execute();
  return { id, status: 'cho_ghep' };
}

export async function duyet(trx: Db, auth: AuthContext, id: string) {
  const tenantId = auth.tenantId;
  const s = await hang(trx, tenantId, id);
  if (s.status !== 'cho_duyet' || !s.proposed_sku || !s.proposed_unit) throw Errors.conflict('Hàng NCC này không có đề nghị ghép đang chờ duyệt');
  // [2026-12-05 01:00 AM Nguyễn Văn Thủy] HD — tạm chưa phân quyền: người đề nghị tự duyệt được (theo chỉ đạo 04/12) (đóng góp)
  const t = await tiLe(trx, tenantId, s.proposed_sku, s.proposed_unit);
  // 1. "Đã học": hoá đơn sau của NCC này có mã / tên / ĐVT này → tự nhận mã mình.
  await learn(trx, tenantId, auth.actor, s.partner_code, [{ lineNo: 1, nccSku: s.ncc_sku, nccName: s.ncc_name, nccUnit: s.ncc_unit, qty: 0, price: 0, discountAmount: 0, amount: 0, taxRate: null, taxAmount: 0, isGift: false, sku: s.proposed_sku, unit: s.proposed_unit, matchSource: 'manual' } as never], 'manual');
  // 2. Tồn còn ở mã tạm từng kho → chuyển sang mã mình, cùng giá trị (đơn giá bình quân nhập của mã tạm).
  const inv = await trx.selectFrom('posting_defaults').select('account_code').where('tenant_id', '=', tenantId).where('key', '=', 'inventory').executeTakeFirst();
  const md = await trx.selectFrom('stock_purposes').select('code').where('tenant_id', '=', tenantId).where('code', '=', MUC_DICH).executeTakeFirst();
  if (!md) {
    if (!inv?.account_code) throw Errors.conflict('Chưa khai TK hàng tồn kho ở Quy tắc hạch toán (ACC41) — khai rồi duyệt ghép');
    await trx.insertInto('stock_purposes').values({ tenant_id: tenantId, code: MUC_DICH, name: 'Ghép mã hàng NCC (chuyển mã trong kho)', direction: 'both', account_code: inv.account_code, is_active: true, updated_by: 'module:mua-hang' }).execute();
  }
  const ton = await sql<{ branch_code: string; warehouse_code: string; qty: string; gia: string | null }>`
    SELECT b.code AS branch_code, m.warehouse_code, sum(m.qty)::text AS qty,
           (SELECT sum(i.amount) / NULLIF(sum(i.qty), 0) FROM inventory_movements i WHERE i.tenant_id = m.tenant_id AND i.item_id = m.item_id AND i.qty > 0 AND i.amount IS NOT NULL)::text AS gia
      FROM inventory_movements m JOIN branches b ON b.id = m.branch_id
     WHERE m.tenant_id = ${tenantId}::bigint AND m.item_id = ${s.item_id}
     GROUP BY b.code, m.warehouse_code, m.tenant_id, m.item_id HAVING sum(m.qty) <> 0`.execute(trx);
  const docs: { docKey: string; docNo: string; branchCode: string; warehouseCode: string; qty: number; value: number }[] = [];
  const homNay = new Date().toISOString().slice(0, 10);
  for (const [i, k] of ton.rows.entries()) {
    const qty = Number(k.qty);
    if (qty < 0) throw Errors.conflict(`Mã tạm ${s.code} đang âm tồn ở kho ${k.warehouse_code || k.branch_code} — xử lý tồn âm trước khi ghép`);
    const value = Math.round(qty * Number(k.gia ?? 0));
    const docNo = `GM-${s.code.slice(1)}-${i + 1}`;
    const raw = {
      docType: 'stock_adjustment', docKey: `mua-hang.ghep-ma:${s.id}-${i + 1}`, branchCode: k.branch_code, docNo, docDate: homNay, direction: 'mixed', purposeCode: MUC_DICH,
      description: `Ghép mã hàng NCC ${s.ncc_sku || s.ncc_name} (${s.code}) → ${s.proposed_sku}`,
      lines: [
        { lineKey: 'tam', sku: s.code, name: s.ncc_name, unit: s.ncc_unit, qty: -qty, amount: value, ...(k.warehouse_code ? { warehouseCode: k.warehouse_code } : {}) },
        { lineKey: 'minh', sku: s.proposed_sku, name: t.name, unit: t.base, qty: qty * t.ratio, amount: value, ...(k.warehouse_code ? { warehouseCode: k.warehouse_code } : {}) },
      ],
      totals: { total: value },
    };
    const parsed = ingestDocumentSchema.safeParse(raw);
    if (!parsed.success) throw Errors.validation('Phiếu chuyển mã dựng sai khuôn', parsed.error.issues.map((x) => `${x.path.join('.')}: ${x.message}`));
    await postDocumentIn(trx, auth, parsed.data as IngestDocument, { post: true, force: true });
    docs.push({ docKey: raw.docKey, docNo, branchCode: k.branch_code, warehouseCode: k.warehouse_code, qty, value });
  }
  // 3. Mã tạm → đã ghép.
  await trx.updateTable('supplier_items').set({ status: 'da_ghep', target_sku: s.proposed_sku, target_unit: s.proposed_unit, ratio: s.proposed_ratio, mapped_by: auth.actor, mapped_at: new Date(), ...(docs.length ? { reclass_docs: JSON.stringify(docs) } : {}), updated_at: new Date() }) // học lại không có tồn mã tạm → giữ phiếu chuyển mã cũ
    .where('id', '=', s.id).execute();
  return { id, status: 'da_ghep', targetSku: s.proposed_sku, reclassDocs: docs };
}

// [2026-12-07 Nguyễn Văn Thủy] VD — MÀN RÀ SOÁT LẬP CHỨNG TỪ (MH22): ghép mã các dòng hoá đơn ngay ở màn rà soát.
//   Mỗi dòng = một phiếu ghép mã (đề nghị + duyệt, Document Kernel inventory.item_mapping); tạm thời người đề nghị tự duyệt (chưa phân quyền).
//   Duyệt xong: "đã học" (hoá đơn sau tự nhận mã), dòng hoá đơn này mang mã mình (đóng góp)
export const ghepDongSchema = z.object({ lines: z.array(z.object({ lineNo: z.number().int().positive(), sku: z.string().trim().min(1), unit: z.string().trim().max(32).optional() })).min(1).max(500) });

export async function ghepDongHoaDon(trx: Db, auth: AuthContext, invoiceId: string, b: z.infer<typeof ghepDongSchema>) {
  const tenantId = auth.tenantId;
  const { capMaTamHoaDon, khoaHangNcc } = await import('./xu-ly-hoa-don.js');
  const inv = await trx.selectFrom('supplier_invoices').select(['partner_code']).where('tenant_id', '=', tenantId).where('id', '=', invoiceId).executeTakeFirst();
  if (!inv?.partner_code) throw Errors.validation('Hoá đơn chưa gắn nhà cung cấp — chọn NCC trước khi ghép mã');
  await capMaTamHoaDon(trx, tenantId, auth.actor, invoiceId);
  const ketQua: { lineNo: number; sku: string; phieu: string }[] = [];
  for (const x of b.lines) {
    const l = await trx.selectFrom('supplier_invoice_lines').select(['id', 'ncc_sku', 'ncc_name', 'ncc_unit']).where('tenant_id', '=', tenantId).where('invoice_id', '=', invoiceId).where('line_no', '=', x.lineNo).executeTakeFirst();
    if (!l) throw Errors.validation(`Hoá đơn không có dòng ${x.lineNo}`);
    // ĐVT mình tương ứng 1 ĐVT NCC: chọn trên màn; trống = ĐVT cùng tên với ĐVT NCC, không có thì ĐVT gốc của mặt hàng.
    if (!x.unit) {
      const us = await trx.selectFrom('product_units').select(['unit', 'ratio']).where('tenant_id', '=', tenantId).where('sku', '=', x.sku).execute();
      const p = await trx.selectFrom('products').select('unit').where('tenant_id', '=', tenantId).where('sku', '=', x.sku).executeTakeFirst();
      x.unit = us.find((u) => u.unit.toLowerCase() === l.ncc_unit.toLowerCase())?.unit ?? us.find((u) => Number(u.ratio) === 1)?.unit ?? (p?.unit || l.ncc_unit || 'Lần');
    }
    const unit = x.unit;
    const key = khoaHangNcc({ nccSku: l.ncc_sku, nccName: l.ncc_name, nccUnit: l.ncc_unit });
    const s = await trx.selectFrom('supplier_items').select(['id', 'status', 'target_sku', 'target_unit']).where('tenant_id', '=', tenantId).where('partner_code', '=', inv.partner_code).where('match_key', '=', key).executeTakeFirst();
    const cu = s?.target_sku ?? null;
    let viec: 'ghep' | 'hoc_lai' | 'giu' | 'hoc' = 'hoc';
    if (s && s.status !== 'da_ghep') {
      await deNghi(trx, tenantId, auth.actor, String(s.id), { sku: x.sku, unit, note: 'Ghép ở màn lập chứng từ từ hoá đơn' });
      await duyet(trx, auth, String(s.id));
      viec = 'ghep';
    } else if (s && (s.target_sku !== x.sku || (s.target_unit ?? '') !== unit)) {
      // HUẤN LUYỆN LẠI: hàng NCC đã ghép mã khác → đề nghị mới, duyệt lại (tạm tự duyệt). Tồn đã chuyển theo mã cũ giữ nguyên; chỉ hoá đơn sau nhận mã mới.
      const t = await tiLe(trx, tenantId, x.sku, unit);
      await trx.updateTable('supplier_items').set({ status: 'cho_duyet', target_sku: null, proposed_sku: x.sku, proposed_unit: unit, proposed_ratio: String(t.ratio), proposed_by: auth.actor, proposed_at: new Date(), note: `Huấn luyện lại: ${s.target_sku} → ${x.sku}`, updated_at: new Date() })
        .where('id', '=', s.id).execute();
      await duyet(trx, auth, String(s.id));
      viec = 'hoc_lai';
    } else if (s) {
      viec = 'giu';
    } else {
      // hàng NCC không có mã / tên để làm khoá: chỉ học cho dòng này
      await learn(trx, tenantId, auth.actor, inv.partner_code, [{ lineNo: x.lineNo, nccSku: l.ncc_sku, nccName: l.ncc_name, nccUnit: l.ncc_unit, qty: 0, price: 0, discountAmount: 0, amount: 0, taxRate: null, taxAmount: 0, isGift: false, sku: x.sku, unit } as unknown as InvoiceLine], 'manual');
    }
    await trx.updateTable('supplier_invoice_lines').set({ sku: x.sku, unit, match_source: 'manual' }).where('id', '=', l.id).execute();
    if (viec !== 'giu') {
      await appendRunLog(HUAN_LUYEN_STREAM, tenantId, { viec, hoaDon: invoiceId, dong: x.lineNo, ncc: inv.partner_code, nccSku: l.ncc_sku, nccName: l.ncc_name, nccUnit: l.ncc_unit,
        tu: cu, sku: x.sku, unit, phieu: s ? `mua-hang.item_mapping:${s.id}` : null, trangThai: 'da_duyet', duyetBoi: 'tự duyệt (chưa phân quyền)', nguoi: auth.actorName || auth.actor });
    }
    ketQua.push({ lineNo: x.lineNo, sku: x.sku, phieu: s ? `mua-hang.item_mapping:${s.id}` : '' });
  }
  return { lines: ketQua };
}
