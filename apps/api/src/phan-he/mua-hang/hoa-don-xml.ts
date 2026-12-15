// @bizcity-layer D modules/mua-hang
// [2026-11-06 10:20 PM Nguyễn Văn Thủy] MH22 — nhận hoá đơn điện tử XML kèm PDF / gói tải về, tự tìm hoặc tạo NCC theo MST, chặn hoá đơn bị thay thế / huỷ (đóng góp)
/**
 * NHẬN HOÁ ĐƠN ĐIỆN TỬ XML: một tệp XML (tải tay trên màn MH22 hoặc cầu nối gửi lên) thành một hoá đơn NCC, kèm mọi tệp gốc để mở xem lại.
 *   Kiểm     đúng khuôn, đúng người mua (MST thuộc danh sách MST nhận hoá đơn — mst-nhan-hoa-don.ts)
 *   NCC      tìm theo MST người bán; chưa có thì tự tạo, mã = MST
 *   Trạng thái cơ quan thuế: bị thay thế / bị huỷ vẫn lưu để thống kê, truy vết; khoá sửa, không vào đối soát phiếu nhập (tránh tính hai lần)
 *   Trùng    không tạo lại, chỉ đính thêm tệp mới (PDF thường có sau XML)
 * Dòng nhận được mã nhưng chưa rõ ĐVT bên mình thì để chưa nhận diện, không đoán ĐVT: kế toán chọn ở MH22.
 */
import { sql } from 'kysely';
import { XMLParser } from 'fast-xml-parser';
import { z } from 'zod';
import { gdtInvoiceFromHeader, invoiceLabel, normalizeParsed, readGdtInvoice, type GdtInvoice, type XmlNode } from '@bizcity/mua-hang-domain';
import type { Db } from '../../db/client.js';
import { writeAudit } from '../../core/audit.js';
import { Errors } from '../../core/errors.js';
import { partnerRepository } from '../../modules/partners/partner.repository.js';
import { findDuplicate, invoiceInputSchema, loadInvoices, matchLines, matchSources, saveInvoice } from './hoa-don.js';
import { doiChieuAiXml } from './ai/hoa-don-ai.js';
import { logEvents } from './log.js';
import { kiemNguoiMua } from './mst-nhan-hoa-don.js';
import { addAttachment } from './ncc.js';
import { kiemChuKyHoaDon, type KetQuaChuKy } from './chu-ky-hoa-don.js';

const GIOI_HAN_XML = 5 * 1024 * 1024;

export const ingestXmlSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  xmlBase64: z.string().min(1).optional().describe('Nội dung tệp XML gốc, mã hoá base64'),
  header: z.object({
    form: z.coerce.string().max(20).optional(), series: z.string().max(20).optional(), no: z.coerce.string().min(1).max(30), date: z.string(),
    sellerTaxCode: z.string().max(20), sellerName: z.string().max(300).optional(), sellerAddress: z.string().max(500).optional(), buyerTaxCode: z.string().max(20).optional(), buyerName: z.string().max(300).optional(),
    totalBeforeTax: z.number().finite(), totalTax: z.number().finite(), total: z.number().finite(),
  }).optional().describe('Hoá đơn không mã, không có XML: đầu hoá đơn và tổng tiền theo cổng thuế'),
  gdt: z.object({
    tthai: z.coerce.number().int().optional().describe('Tình trạng hoá đơn trên cổng thuế: 1 gốc, 2 thay thế, 3 điều chỉnh, 4 bị thay thế, 5 bị điều chỉnh, 6 bị huỷ'),
    ttxly: z.coerce.number().int().optional().describe('Tình trạng xử lý trên cổng thuế'),
    maTraCuu: z.string().max(100).optional().describe('Mã tra cứu hoá đơn ở nhà cung cấp hoá đơn điện tử'),
    linkTraCuu: z.string().max(500).optional().describe('Trang tra cứu hoá đơn'),
  }).prefault({}),
  files: z.array(z.object({
    fileName: z.string().trim().min(1).max(200),
    mime: z.string().max(120).default('application/octet-stream'),
    kind: z.enum(['hoa_don', 'hoa_don_xml', 'khac']).default('khac'),
    dataBase64: z.string().min(1),
    note: z.string().max(500).optional(),
  })).max(5).default([]),
});
export type IngestXmlInput = z.infer<typeof ingestXmlSchema>;

export type IngestStatus = 'saved' | 'duplicate' | 'replaced_or_cancelled' | 'previously_cancelled' | 'wrong_buyer' | 'partner_ambiguous';
export interface IngestResult {
  status: IngestStatus; message: string; label: string; invoiceId?: string; partnerCode?: string; partnerCreated?: boolean;
  lines?: number; unmatched?: number; attached: number; warnings: string[];
}

const parser = new XMLParser({ ignoreAttributes: true, removeNSPrefix: true, parseTagValue: false, trimValues: true, isArray: (name) => name === 'HHDVu' });

/** XML gốc → cây. Từ chối DOCTYPE (mở rộng thực thể) và bảng mã khác UTF-8: hoá đơn điện tử không dùng tới. */
/** Số dòng ghi KKKNT trong một XML hoá đơn (bổ sung cho hoá đơn nhận trước); XML không đọc được → null. */
export function dongKkkntXml(xml: string): number[] | null {
  try { return normalizeParsed(parseXml(Buffer.from(xml, 'utf8')).parsed).lines.filter((l) => l.kkknt).map((l) => l.lineNo); } catch { return null; } // nuot-loi: XML hỏng — giữ như cũ, không chặn mở hoá đơn
}
function parseXml(data: Buffer): GdtInvoice {
  if (!data.length) throw Errors.validation('Tệp XML rỗng');
  if (data.length > GIOI_HAN_XML) throw Errors.validation('Tệp XML quá 5 MB');
  const raw = data.toString('utf8').replace(/^﻿/, '');
  if (/<!DOCTYPE/i.test(raw)) throw Errors.validation('Tệp XML có khai báo DOCTYPE, không nhận');
  const enc = /^<\?xml[^>]*encoding=["']([^"']+)["']/i.exec(raw)?.[1];
  if (enc && !/^utf-?8$/i.test(enc)) throw Errors.validation(`Tệp XML dùng bảng mã ${enc}, chỉ nhận UTF-8`);
  let tree: XmlNode;
  try { tree = parser.parse(raw, true) as XmlNode; } catch (e) { throw Errors.validation(`Tệp XML hỏng: ${(e as Error).message}`); }
  try { return readGdtInvoice(tree); } catch (e) { throw Errors.validation((e as Error).message); }
}

/** NCC theo MST người bán; chưa có thì tạo (mã = MST). Hai đối tượng cùng MST mà không rõ NCC nào thì không đoán. */
async function resolvePartner(trx: Db, tenantId: string, actor: string, inv: GdtInvoice): Promise<{ code: string; created: boolean } | { ambiguous: string[] }> {
  const mst = inv.parsed.sellerTaxCode;
  await sql`SELECT pg_advisory_xact_lock(hashtext(${`partner-tax:${tenantId}:${mst}`}))`.execute(trx);
  const rows = await trx.selectFrom('partners').select(['code', 'kind', 'tax_code']).where('tenant_id', '=', tenantId).where('tax_code', 'in', [mst, mst.replace('-', '')]).orderBy('code').execute();
  const exact = rows.filter((r) => r.tax_code === mst);
  const pool = exact.length ? exact : rows;
  const suppliers = pool.filter((r) => r.kind === 'supplier');
  const pick = suppliers.length === 1 ? suppliers : pool.length === 1 ? pool : [];
  if (pick.length) return { code: pick[0]!.code, created: false };
  if (pool.length) return { ambiguous: pool.map((r) => r.code) };
  const taken = await partnerRepository.findByCode(trx, tenantId, mst);
  if (taken) return { ambiguous: [taken.code] };
  await partnerRepository.upsert(trx, tenantId, { code: mst, name: inv.parsed.sellerName || mst, taxCode: mst, address: inv.sellerAddress.slice(0, 500) || undefined }, 'supplier');
  await writeAudit(trx, { tenantId, actor, action: 'partner.create', objectType: 'partner', objectId: mst, after: { source: 'hoa-don-xml', name: inv.parsed.sellerName, taxCode: mst } });
  return { code: mst, created: true };
}

/** Đính XML gốc đúng từng byte và các tệp gửi kèm. Cùng nội dung đã đính thì không đính lại. Trả về số tệp mới. */
async function attachFiles(trx: Db, tenantId: string, actorName: string, invoiceId: string, input: IngestXmlInput): Promise<number> {
  const before = await countAttachments(trx, tenantId, invoiceId);
  if (input.xmlBase64) await addAttachment(trx, tenantId, actorName, { ownerType: 'invoice', ownerId: invoiceId, kind: 'hoa_don_xml', fileName: input.fileName, mime: 'application/xml', dataBase64: input.xmlBase64 });
  for (const f of input.files) await addAttachment(trx, tenantId, actorName, { ownerType: 'invoice', ownerId: invoiceId, kind: f.kind, fileName: f.fileName, mime: f.mime, dataBase64: f.dataBase64, note: f.note });
  return (await countAttachments(trx, tenantId, invoiceId)) - before;
}
const countAttachments = async (trx: Db, tenantId: string, invoiceId: string) => Number((await trx.selectFrom('document_attachments').select(sql<string>`COUNT(*)`.as('n')).where('tenant_id', '=', tenantId)
  .where('doc_ref', '=', `mua-hang.invoice:${invoiceId}`).where('archived_at', 'is', null).executeTakeFirstOrThrow()).n);

const NOTE_REPLACED = 'Cổng thuế báo hoá đơn này đã bị thay thế';
const NOTE_CANCELLED = 'Cổng thuế báo hoá đơn này đã bị huỷ';

export async function ingestInvoiceXml(trx: Db, tenantId: string, actor: string, actorName: string, input: IngestXmlInput): Promise<IngestResult> {
  if (!input.xmlBase64 && !input.header) throw Errors.validation('Thiếu tệp XML hoặc đầu hoá đơn');
  let inv: GdtInvoice;
  if (input.xmlBase64) inv = parseXml(Buffer.from(input.xmlBase64, 'base64'));
  else { try { inv = gdtInvoiceFromHeader(input.header!); } catch (e) { throw Errors.validation((e as Error).message); } }
  const p = inv.parsed;
  // [2026-12-03 06:10 PM Nguyễn Văn Thủy] MH22 — dòng ghi KKKNT (không kê khai, tính nộp thuế): lưu số dòng để hiện đúng nhãn, lập chứng từ mã KKKN (đóng góp)
  // Theo số dòng SAU chuẩn hoá (dòng rỗng / số lượng 0 bị bỏ) — trùng lineNo lưu trong supplier_invoice_lines.
  const kkknt = input.xmlBase64 ? normalizeParsed(p).lines.filter((l) => l.kkknt).map((l) => l.lineNo) : null;
  const label = invoiceLabel({ series: p.series ?? '', no: p.no });
  // [2026-12-04 07:30 PM Nguyễn Văn Thủy] MH22 — kiểm chữ ký số người bán / cơ quan thuế ngay khi nhận XML; lỗi kiểm không chặn việc nhận hoá đơn (đóng góp)
  let chuKy: KetQuaChuKy | null = null;
  if (input.xmlBase64) { try { chuKy = kiemChuKyHoaDon(Buffer.from(input.xmlBase64, 'base64').toString('utf8').replace(/^﻿/, ''), p.sellerTaxCode ?? ''); } catch (e) { chuKy = { phienBan: 3, kiemLuc: new Date().toISOString(), nguoiBan: null, cqt: null, loi: (e as Error).message.slice(0, 200) }; } }
  const tthai = input.gdt.tthai;
  const base = { label, attached: 0, warnings: inv.warnings };

  // [2026-11-23 Nguyễn Văn Thủy] MH22 — người mua phải thuộc danh sách MST nhận hoá đơn (trống = cùng MST gốc với đơn vị như trước) (đóng góp)
  const sai = await kiemNguoiMua(trx, tenantId, p.buyerTaxCode);
  if (sai) return { ...base, status: 'wrong_buyer', message: sai };

  const partner = await resolvePartner(trx, tenantId, actor, inv);
  if ('ambiguous' in partner) return { ...base, status: 'partner_ambiguous', message: `MST ${p.sellerTaxCode} trùng với đối tượng ${partner.ambiguous.join(', ')}: chưa biết dùng NCC nào` };
  const partnerCode = partner.code;

  // Hai lượt gửi cùng một hoá đơn một lúc: lượt sau phải thấy bản của lượt trước.
  await sql`SELECT pg_advisory_xact_lock(hashtext(${`invoice-xml:${tenantId}:${partnerCode}:${(p.series ?? '').toLowerCase()}:${p.no.replace(/^0+/, '')}`}))`.execute(trx);
  const gone = tthai === 4 || tthai === 6;
  const goneNote = tthai === 4 ? NOTE_REPLACED : NOTE_CANCELLED;

  const dup = await findDuplicate(trx, tenantId, partnerCode, p.series ?? '', p.no);
  if (dup) {
    const invoiceId = String(dup.id);
    const attached = await attachFiles(trx, tenantId, actorName, invoiceId, input);
    const cur = await trx.selectFrom('supplier_invoices').select(['note', 'data']).where('id', '=', invoiceId).executeTakeFirstOrThrow();
    const data = (typeof cur.data === 'string' ? JSON.parse(cur.data) : cur.data) as Record<string, unknown>;
    const note = gone && !cur.note.includes(goneNote) ? [cur.note, goneNote].filter(Boolean).join('. ').slice(0, 1000) : cur.note;
    // [2026-12-03 06:30 PM Nguyễn Văn Thủy] MH22 — hoá đơn đã nhập từ PDF / ảnh (AI đọc), nay có XML cơ quan thuế: đối chiếu, lưu chỗ lệch (đóng góp)
    let doiChieuAi: ReturnType<typeof doiChieuAiXml> | undefined;
    if (input.xmlBase64 && data.aiScan) { const [cu] = await loadInvoices(trx, tenantId, { id: invoiceId, withLines: true }); if (cu) doiChieuAi = doiChieuAiXml(cu, p); }
    await trx.updateTable('supplier_invoices').set({ note, data: JSON.stringify({ ...data, gdt: { ...(data.gdt as object | undefined), ...input.gdt }, ...(chuKy ? { chuKy } : {}), ...(kkknt ? { kkknt } : {}), ...(doiChieuAi ? { doiChieuAi } : {}) }), updated_at: new Date(), updated_by: actorName }).where('id', '=', invoiceId).execute();
    // [2026-12-02 Nguyễn Văn Thủy] MH22 — đã có trên phần mềm: cập nhật tình trạng cổng thuế, không còn là "cần xem" ở cầu nối (đóng góp)
    if (gone) return { ...base, status: 'duplicate', message: `${goneNote}: đã cập nhật tình trạng, hoá đơn không còn giá trị sử dụng`, invoiceId, partnerCode, attached };
    return { ...base, status: 'duplicate', message: attached ? `Đã có hoá đơn này, đính thêm ${attached} tệp` : 'Đã có hoá đơn này', invoiceId, partnerCode, attached };
  }
  // [2026-12-02 04:00 PM Nguyễn Văn Thủy] MH22 — hoá đơn bị thay thế / bị huỷ vẫn lưu để thống kê và truy vết; khoá sửa (NT-MH-038), không vào đối soát phiếu nhập (đóng góp)

  // Kế toán đã huỷ hoá đơn này thì không để lượt gửi tự động nhập lại; cần nhập lại thì gõ tay ở MH22.
  const cancelled = await trx.selectFrom('supplier_invoices').select('id').where('tenant_id', '=', tenantId).where('partner_code', '=', partnerCode).where('status', '=', 'cancelled')
    .where(sql<boolean>`ltrim(invoice_no, '0') = ltrim(${p.no}, '0')`).where(sql<boolean>`lower(invoice_series) = lower(${p.series ?? ''})`).executeTakeFirst();
  if (cancelled) return { ...base, status: 'previously_cancelled', message: 'Hoá đơn này đã bị huỷ trên phần mềm trước đó: không tự nhập lại', invoiceId: String(cancelled.id), partnerCode };

  const n = normalizeParsed(p);
  const matched = await matchLines(trx, tenantId, await matchSources(trx, tenantId, partnerCode), n.lines, { suggest: false });
  const related = inv.related?.no ? `${inv.related.series}-${inv.related.no}` : '';
  const notes = [
    'Nhập từ hoá đơn điện tử',
    tthai === 2 ? `Hoá đơn thay thế${related ? ` cho ${related}` : ''}` : '',
    tthai === 3 ? `Hoá đơn điều chỉnh${related ? ` cho ${related}` : ''}: kiểm tra lại số tiền` : '',
    tthai === 5 ? 'Hoá đơn này đã bị điều chỉnh bởi hoá đơn khác' : '',
    gone ? `${goneNote}: lưu để theo dõi, không dùng lập phiếu nhập` : '',
    inv.currency.toUpperCase() !== 'VND' ? `Ngoại tệ ${inv.currency}: số tiền giữ nguyên theo hoá đơn` : '',
    ...inv.notices,
    ...inv.warnings,
  ].filter(Boolean);
  const parsedInput = invoiceInputSchema.safeParse({
    ...n, partnerCode, source: 'api', note: notes.join('. ').slice(0, 1000),
    data: { fileName: input.fileName, gdt: input.gdt, mccqt: inv.mccqt, currency: inv.currency, sellerAddress: inv.sellerAddress, buyerName: inv.buyerName, related: inv.related, discountLines: inv.discountLines, noteLines: inv.noteLines, ...(chuKy ? { chuKy } : {}), ...(kkknt?.length ? { kkknt } : {}) },
    // Có mã nhưng chưa rõ ĐVT bên mình: để chưa nhận diện, không đoán.
    lines: matched.map((l) => (l.sku && l.unit ? l : { ...l, sku: null, unit: null, matchSource: 'none' as const })),
  });
  if (!parsedInput.success) throw Errors.validation(`Hoá đơn ${label}: ${parsedInput.error.issues.slice(0, 3).map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`);
  const saved = await saveInvoice(trx, tenantId, actorName, parsedInput.data);
  const attached = await attachFiles(trx, tenantId, actorName, saved.id!, input);
  if (partner.created) await logEvents(tenantId, [{ event: 'partner_created_from_invoice', docNo: label, user: actorName, data: { partnerCode, name: p.sellerName } }]);
  return { ...base, status: 'saved', message: `${gone ? `Đã lưu để theo dõi (${tthai === 4 ? 'bị thay thế' : 'bị huỷ'} trên cổng thuế)` : 'Đã nhập'}${partner.created ? `, tạo mới NCC ${partnerCode}` : ''}`, invoiceId: saved.id!, partnerCode, partnerCreated: partner.created, lines: saved.lines.length, unmatched: saved.lines.filter((l) => !l.sku).length, attached };
}
