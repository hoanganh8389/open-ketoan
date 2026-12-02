// @bizcity-layer D modules/mua-hang
// [2026-12-02 07:00 PM Nguyễn Văn Thủy] HD — tài liệu 33: BẢNG GIÁ MUA CÓ PHIÊN BẢN (đóng góp)
/**
 * Bảng giá mua = chứng từ pricing.price_list trong sổ chứng từ (0197): một NCC × một hợp đồng ('' = ngoài hợp đồng; không NCC = giá chung).
 * Bản ghi do trigger hoãn của supplier_products tạo lúc commit (mọi đường ghi), nội dung ở document_versions — ở đây chỉ ĐỌC:
 * danh sách bản kèm tóm tắt thay đổi so với bản trước, và chi tiết từng dòng đổi của một bản.
 * Người tạo bản: phân hệ đặt bizcity.actor trong giao dịch ghi giá (datNguoiGhiGia) — trigger đọc biến này.
 */
import { sql } from 'kysely';
import type { Db } from '../../db/client.js';
import { Errors } from '../../core/errors.js';
import { documents } from '../../core/documents.js';

/** Dòng giá trong nội dung một bản (khoá tiếng Anh như SupplierProduct của API). */
export interface DongBan { sku: string; unit: string; branchCode?: string; validFrom?: string; validTo?: string; price?: number | string | null; priceIncludesVat?: boolean; taxCode?: string; nccSku?: string; nccName?: string; isActive?: boolean; isDefaultUnit?: boolean; warnPct?: number | string; note?: string }
export interface DongDoi { kieu: 'them' | 'bo' | 'doi'; sku: string; unit: string; branchCode: string; validFrom: string; truoc: DongBan | null; sau: DongBan | null; truong: string[] }

/** doc_ref của bảng giá — cùng công thức với bizcity_price_list_ref (0197). */
export const bangGiaRef = (partnerCode?: string | null, contractCode?: string | null) =>
  `mua-hang.price-list:${(partnerCode ?? '').replace(/\s/g, '_') || 'chung'}~${(contractCode ?? '').replace(/\s/g, '_') || '-'}`;

/** Đặt người thao tác cho giao dịch ghi giá — trigger bảng giá ghi tên này vào bản mới. */
export async function datNguoiGhiGia(trx: Db, actor: string) {
  await sql`SELECT set_config('bizcity.actor', ${actor || 'system'}, true)`.execute(trx);
}

const khoa = (d: DongBan) => [d.sku, (d.unit ?? '').toLowerCase(), d.branchCode ?? '', d.validFrom ?? ''].join('|');
const TRUONG: (keyof DongBan)[] = ['price', 'priceIncludesVat', 'taxCode', 'validTo', 'isActive', 'isDefaultUnit', 'nccSku', 'nccName', 'warnPct', 'note', 'unit'];
const bang = (a: unknown, b: unknown) => String(a ?? '') === String(b ?? '');
const dongCua = (snap: unknown): DongBan[] => (Array.isArray((snap as { rows?: unknown })?.rows) ? (snap as { rows: DongBan[] }).rows : []);

/** So hai bản: dòng thêm / bỏ / đổi (theo mã × ĐVT × đơn vị khai × hiệu lực từ). */
export function soHaiBan(truoc: DongBan[], sau: DongBan[]): DongDoi[] {
  const a = new Map(truoc.map((d) => [khoa(d), d])); const b = new Map(sau.map((d) => [khoa(d), d]));
  const out: DongDoi[] = [];
  const dau = (d: DongBan) => ({ sku: d.sku, unit: d.unit, branchCode: d.branchCode ?? '', validFrom: d.validFrom ?? '' });
  for (const [k, d] of b) {
    const c = a.get(k);
    if (!c) { out.push({ kieu: 'them', ...dau(d), truoc: null, sau: d, truong: [] }); continue; }
    const truong = TRUONG.filter((f) => !bang(c[f], d[f]));
    if (truong.length) out.push({ kieu: 'doi', ...dau(d), truoc: c, sau: d, truong });
  }
  for (const [k, d] of a) if (!b.has(k)) out.push({ kieu: 'bo', ...dau(d), truoc: d, sau: null, truong: [] });
  return out.sort((x, y) => x.sku.localeCompare(y.sku) || x.branchCode.localeCompare(y.branchCode) || x.validFrom.localeCompare(y.validFrom));
}

/** Các bản của một bảng giá (mới trước) kèm đầu chứng từ và tóm tắt đổi so với bản trước. */
export async function dsBanBangGia(trx: Db, tenantId: string, q: { partnerCode?: string; contractCode?: string }) {
  const ref = bangGiaRef(q.partnerCode, q.contractCode);
  const dau = await trx.selectFrom('business_documents').select(['doc_no', 'title', 'status', 'version', 'meta', 'updated_at'])
    .where('tenant_id', '=', tenantId).where('doc_ref', '=', ref).executeTakeFirst();
  if (!dau) return { ref, dau: null, ban: [] };
  const vs = await documents.versions(trx, tenantId, ref, { withSnapshot: true });
  const ban = vs.map((v, i) => {
    const sau = dongCua(v.snapshot); const doi = i ? soHaiBan(dongCua(vs[i - 1]!.snapshot), sau) : [];
    return { version: v.version, luc: v.createdAt, nguoi: v.createdBy, soDong: sau.length, them: i ? doi.filter((d) => d.kieu === 'them').length : sau.length, bo: doi.filter((d) => d.kieu === 'bo').length, doi: doi.filter((d) => d.kieu === 'doi').length };
  }).reverse();
  return { ref, dau: { so: dau.doc_no, ten: dau.title, trangThai: dau.status, banHienTai: Number(dau.version), meta: dau.meta }, ban };
}

/** Chi tiết một bản: toàn bộ dòng của bản và các dòng đổi so với bản trước (bản 1: mọi dòng là thêm). */
export async function chiTietBanBangGia(trx: Db, tenantId: string, q: { partnerCode?: string; contractCode?: string; version: number }) {
  const ref = bangGiaRef(q.partnerCode, q.contractCode);
  const v = await documents.version(trx, tenantId, ref, q.version).catch(() => { throw Errors.notFound(`bản ${q.version} của bảng giá`); });
  const truoc = q.version > 1 ? dongCua((await documents.version(trx, tenantId, ref, q.version - 1)).snapshot) : [];
  const dong = dongCua(v.snapshot);
  return { ref, version: v.version, luc: v.createdAt, nguoi: v.createdBy, dong, doi: soHaiBan(truoc, dong) };
}
