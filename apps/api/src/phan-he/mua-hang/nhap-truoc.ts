// @bizcity-layer D modules/mua-hang
// [2026-12-07 Nguyễn Văn Thủy] KHO — NHẬP TRƯỚC, HOÀN THIỆN MUA SAU (docs/nghiep-vu/44 §4) — một nguồn dữ liệu kho (đóng góp)
/**
 * NHẬP TRƯỚC, MUA SAU — hàng về trước chứng từ (chưa có hoá đơn / giá chốt):
 *
 *   1. Kho lập PHIẾU NHẬP KHO lý do "Nhập mua chưa có chứng từ" (mục đích NHAP-CHO-MUA, có NCC, giá tạm tính có thể 0):
 *      hàng vào kho đúng ngày, đúng lô, đúng phân kho — Nợ 156 / Có TK của mục đích (khai ở danh mục Mục đích nhập xuất, mặc định 33888).
 *   2. Mua hàng lập CHỨNG TỪ MUA chọn "Lấy từ phiếu nhập kho" (stockReceiptKey) — dòng hàng = dòng phiếu nhập (mã, SL, lô, kho).
 *   3. Duyệt chứng từ mua: KHÔNG ghi kho lần hai —
 *        · phiếu nhập kho được ghi lại phiên bản mới cùng ngày, cùng lô, chỉ đổi GIÁ TRỊ dòng = giá thực của chứng từ mua
 *          (giá vốn tính đúng từ ngày hàng về; số phiếu nhập giữ nguyên);
 *        · chứng từ mua chỉ ghi công nợ + thuế + hoá đơn: Nợ TK của mục đích / Nợ 1331 / Có phải trả NCC (theo hợp đồng, hạn thanh toán).
 *      → TK của mục đích về 0, kho không trùng, phải trả NCC đúng hoá đơn.
 *   4. Bỏ duyệt chứng từ mua: phiếu nhập trở về giá tạm tính (hàng vẫn trong kho), bút toán công nợ bị đảo.
 *
 * Ràng buộc: cùng chi nhánh, cùng NCC; SL từng mã của chứng từ mua (quy ĐVT nhỏ nhất, gồm cả hàng tặng) = SL phiếu nhập;
 * một phiếu nhập chỉ một chứng từ mua còn hiệu lực; chứng từ mua một hoá đơn (nhiều hoá đơn: lập từng phiếu nhập).
 */
import { sql } from 'kysely';
import { ingestDocumentSchema, roundMoney, type IngestDocument } from '@ketoan/contracts';
import { zodIssueTexts } from '@bizcity/platform/core/http';
import type { Db } from '../../db/client.js';
import type { AuthContext } from '../../core/auth.js';
import { Errors } from '../../core/errors.js';
import { postDocumentIn } from '../../kernel/public.js';

/** Mã mục đích nhập "Nhập mua chưa có chứng từ" (danh mục Mục đích nhập xuất, 0217). */
export const NHAP_CHO_MUA = 'NHAP-CHO-MUA';
/** Vai của liên kết phiếu nhập kho trên chứng từ mua — bỏ duyệt thì trả về giá tạm tính, KHÔNG huỷ phiếu nhập. */
export const ROLE_NHAP_TRUOC = 'Phiếu nhập kho (hàng đã nhập trước)';

type NkLine = { lineKey: string; sku: string; name?: string; unit?: string; qty: number; amount?: number; warehouseCode?: string; lotNo?: string; expDate?: string };
type NkPayload = Record<string, unknown> & { lines: NkLine[]; partner?: { code: string }; purposeCode?: string; branchCode: string; extra?: Record<string, unknown> };
type NkEvent = { id: string; doc_key: string; doc_no: string; doc_date: string; version: number; status: string; payload: NkPayload };

async function nkEvent(trx: Db, tenantId: string, docKey: string): Promise<NkEvent> {
  const e = (await sql<NkEvent>`
    SELECT id::text AS id, doc_key, doc_no, doc_date::text AS doc_date, version, status, payload
      FROM accounting_events WHERE tenant_id = ${tenantId} AND doc_key = ${docKey}`.execute(trx)).rows[0];
  if (!e) throw Errors.validation(`Không có phiếu nhập kho ${docKey}`);
  return e;
}

/**
 * Kiểm phiếu nhập kho chứng từ mua định hoàn thiện (lúc lưu): đúng loại, chưa huỷ, cùng chi nhánh / NCC, chưa gắn chứng từ mua khác.
 * Trả dòng phiếu nhập (để máy khách đổ dòng).
 */
export async function kiemNhapTruoc(trx: Db, tenantId: string, d: { id?: string; stockReceiptKey: string; branchCode: string; partnerCode: string }) {
  const e = await nkEvent(trx, tenantId, d.stockReceiptKey);
  if (e.status === 'cancelled') throw Errors.validation(`Phiếu nhập kho ${e.doc_no} đã huỷ`);
  // [2026-12-08 kiennt] NT-KHO-010 — chỉ phiếu nhập đã duyệt (đã ghi sổ) mới hoàn thiện bằng chứng từ mua (đóng góp)
  if (e.status !== 'posted') throw Errors.validation(`Phiếu nhập kho ${e.doc_no} chưa duyệt — duyệt phiếu nhập trước rồi mới lập chứng từ mua`);
  if (e.payload.purposeCode !== NHAP_CHO_MUA) throw Errors.validation(`Phiếu nhập kho ${e.doc_no} không phải lý do "Nhập mua chưa có chứng từ" — chỉ phiếu lý do đó mới hoàn thiện bằng chứng từ mua`);
  if (e.payload.branchCode !== d.branchCode) throw Errors.validation(`Phiếu nhập kho ${e.doc_no} của chi nhánh ${e.payload.branchCode}, chứng từ mua ở ${d.branchCode} — chọn đúng chi nhánh`);
  if (e.payload.partner?.code && d.partnerCode && e.payload.partner.code !== d.partnerCode) throw Errors.validation(`Phiếu nhập kho ${e.doc_no} của nhà cung cấp ${e.payload.partner.code}, chứng từ mua chọn ${d.partnerCode}`);
  const khac = (await sql<{ doc_no: string | null }>`
    SELECT doc_no FROM purchase_documents WHERE tenant_id = ${tenantId} AND data->>'stockReceiptKey' = ${d.stockReceiptKey} AND status <> 'cancelled'
       AND (${d.id ?? null}::bigint IS NULL OR id <> ${d.id ?? null}::bigint) LIMIT 1`.execute(trx)).rows[0];
  if (khac) throw Errors.conflict(`Phiếu nhập kho ${e.doc_no} đã có chứng từ mua ${khac.doc_no || '(nháp)'} — một phiếu nhập chỉ một chứng từ mua`);
  return e;
}

/** Phiếu nhập kho "Nhập mua chưa có chứng từ" còn chờ chứng từ mua (lọc chi nhánh / NCC) — cho nút "Lấy từ phiếu nhập kho". */
export async function phieuNhapChoMua(trx: Db, tenantId: string, q: { branchCode?: string; partnerCode?: string }) {
  const rows = (await sql<NkEvent>`
    SELECT e.id::text AS id, e.doc_key, e.doc_no, e.doc_date::text AS doc_date, e.version, e.status, e.payload
      FROM accounting_events e
     WHERE e.tenant_id = ${tenantId} AND e.doc_key LIKE 'kho:nk:%' AND e.payload->>'purposeCode' = ${NHAP_CHO_MUA} AND e.status = 'posted'
       AND (${q.branchCode ?? null}::text IS NULL OR e.payload->>'branchCode' = ${q.branchCode ?? null})
       AND (${q.partnerCode ?? null}::text IS NULL OR e.payload->'partner'->>'code' = ${q.partnerCode ?? null})
       AND NOT EXISTS (SELECT 1 FROM purchase_documents p WHERE p.tenant_id = e.tenant_id AND p.data->>'stockReceiptKey' = e.doc_key AND p.status <> 'cancelled')
     ORDER BY e.doc_date, e.doc_no LIMIT 500`.execute(trx)).rows;
  return rows.map((e) => ({
    docKey: e.doc_key, docNo: e.doc_no, docDate: e.doc_date, branchCode: e.payload.branchCode, partnerCode: e.payload.partner?.code ?? '',
    description: String(e.payload.description ?? ''),
    lines: e.payload.lines.map((l) => ({ lineKey: l.lineKey, sku: l.sku, name: l.name ?? '', unit: l.unit ?? '', qty: l.qty, amount: l.amount ?? 0, warehouseCode: l.warehouseCode, lotNo: l.lotNo, expDate: l.expDate })),
  }));
}

async function ghiLaiPhieuNhap(trx: Db, auth: AuthContext, e: NkEvent, lines: NkLine[], extra: Record<string, unknown>, description: string) {
  const raw = { ...e.payload, version: Number(e.version) + 1, lines, totals: { total: roundMoney(lines.reduce((s, l) => s + (l.amount ?? 0), 0)) }, extra, description };
  const parsed = ingestDocumentSchema.safeParse(raw);
  if (!parsed.success) throw Errors.validation(`Phiếu nhập kho ${e.doc_no} không ghi lại được`, zodIssueTexts(parsed.error));
  await postDocumentIn(trx, auth, parsed.data as IngestDocument, { post: true, force: true });
  const s = (await sql<{ status: string; error_message: string | null }>`SELECT status, error_message FROM accounting_events WHERE tenant_id = ${auth.tenantId} AND doc_key = ${e.doc_key}`.execute(trx)).rows[0];
  if (s?.status === 'error') throw Errors.posting(`Không ghi lại được phiếu nhập kho ${e.doc_no}: ${s.error_message ?? ''}`);
}

/**
 * Duyệt chứng từ mua hoàn thiện phiếu nhập: ghi lại phiếu nhập với giá trị dòng = giá thực (theo mã, chia theo SL nếu một mã nhiều dòng / lô).
 * `buy`: dòng chứng từ mua đã quy ĐVT nhỏ nhất (sku, qty, amount = thành tiền chưa thuế đã làm tròn).
 */
export async function giaThucPhieuNhap(trx: Db, auth: AuthContext, docKey: string, buy: { sku: string; qty: number; amount: number }[], purchase: { id: string; docNo: string }) {
  const e = await nkEvent(trx, auth.tenantId, docKey);
  if (e.status === 'cancelled') throw Errors.validation(`Phiếu nhập kho ${e.doc_no} đã huỷ — không hoàn thiện được`);
  if (e.status !== 'posted') throw Errors.validation(`Phiếu nhập kho ${e.doc_no} chưa duyệt — duyệt phiếu nhập trước`);
  const qMua = new Map<string, { qty: number; amount: number }>();
  for (const b of buy) { const x = qMua.get(b.sku) ?? { qty: 0, amount: 0 }; qMua.set(b.sku, { qty: x.qty + b.qty, amount: x.amount + b.amount }); }
  const qNk = new Map<string, number>();
  for (const l of e.payload.lines) qNk.set(l.sku, (qNk.get(l.sku) ?? 0) + l.qty);
  const lech: string[] = [];
  for (const sku of new Set([...qMua.keys(), ...qNk.keys()])) {
    const a = qMua.get(sku)?.qty ?? 0, b = qNk.get(sku) ?? 0;
    if (Math.abs(a - b) > 1e-6) lech.push(`${sku}: chứng từ mua ${a}, phiếu nhập ${b}`);
  }
  if (lech.length) throw Errors.validation(`Chứng từ mua phải đúng mặt hàng / số lượng (ĐVT nhỏ nhất) của phiếu nhập kho ${e.doc_no} — hàng đã nhập, không nhập thêm / bớt ở đây: ${lech.join('; ')}`);
  // Giá trị từng dòng phiếu nhập: tiền của mã chia theo SL các dòng (lô) của mã, phần lẻ dồn dòng cuối.
  const daChia = new Map<string, { qty: number; amount: number }>();
  const lines = e.payload.lines.map((l) => {
    const m = qMua.get(l.sku)!; const da = daChia.get(l.sku) ?? { qty: 0, amount: 0 };
    const cuoi = Math.abs(da.qty + l.qty - m.qty) < 1e-6;
    const amount = cuoi ? roundMoney(m.amount - da.amount) : roundMoney((m.amount * l.qty) / m.qty);
    daChia.set(l.sku, { qty: da.qty + l.qty, amount: da.amount + amount });
    return { ...l, amount };
  });
  const extra = e.payload.extra ?? {};
  const provisional = extra.provisional ?? e.payload.lines.map((l) => ({ lineKey: l.lineKey, amount: l.amount ?? 0 }));
  const goc = String(extra.baseDescription ?? e.payload.description ?? '');
  await ghiLaiPhieuNhap(trx, auth, e, lines, { ...extra, provisional, baseDescription: goc, purchase: { id: purchase.id, docNo: purchase.docNo } },
    `${goc} — giá theo chứng từ mua ${purchase.docNo}`.slice(0, 1000));
  return { docKey: e.doc_key, docNo: e.doc_no, eventId: e.id, role: ROLE_NHAP_TRUOC };
}

/** Bỏ duyệt / điều chỉnh bỏ liên kết: phiếu nhập về giá tạm tính lúc nhập (hàng vẫn trong kho). */
export async function traTamTinhPhieuNhap(trx: Db, auth: AuthContext, docKey: string) {
  const e = await nkEvent(trx, auth.tenantId, docKey);
  if (e.status === 'cancelled') return;
  const extra = { ...(e.payload.extra ?? {}) };
  const prov = extra.provisional as { lineKey: string; amount: number }[] | undefined;
  if (!prov) return;
  const byKey = new Map(prov.map((p) => [p.lineKey, p.amount]));
  const lines = e.payload.lines.map((l) => ({ ...l, amount: byKey.get(l.lineKey) ?? l.amount ?? 0 }));
  const goc = String(extra.baseDescription ?? e.payload.description ?? '');
  delete extra.provisional; delete extra.purchase; delete extra.baseDescription;
  await ghiLaiPhieuNhap(trx, auth, e, lines, extra, goc);
}
