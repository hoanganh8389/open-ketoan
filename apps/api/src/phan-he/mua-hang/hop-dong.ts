// @bizcity-layer D modules/mua-hang
// [2026-11-18 12:00 AM Nguyễn Văn Thủy] Hợp đồng mua hàng xuyên suốt (0163) (đóng góp)
/**
 * HỢP ĐỒNG MUA HÀNG — một dòng trong Danh mục hợp đồng (dimensions kind 'contract', loại goods_supplier), mã = số hợp đồng.
 * Hợp đồng là cái VỎ gom, không khai lại giá / %:
 *   bảng giá mua thuộc hợp đồng     supplier_products.contract_code
 *   chính sách thuộc hợp đồng       purchase_policies.scope.contractCode
 *   chứng từ mua thuộc hợp đồng     purchase_documents.data.contractCode (đơn đặt chọn / gợi ý, phiếu lập từ đơn kế thừa)
 *   công nợ theo hợp đồng           dòng sổ cái TK 331* có dims.contract (bút toán của chứng từ thuộc hợp đồng tự mang mã)
 * Hợp đồng cũng vào Sổ chứng từ (HT18) với mã hop-dong.contract:<mã>: phiên bản (sửa = phụ lục), đính kèm bản scan.
 * Trạng thái: draft Nháp · active Đang hiệu lực · liquidated Đã thanh lý (hết ngày "Đến" thì hiện "Hết hạn", vẫn là active).
 */
import { sql } from 'kysely';
import { z } from 'zod';
import { toNumber, type Db } from '../../db/client.js';
import { Errors } from '../../core/errors.js';
import { listSupplierProducts } from './gia-mua.js';
import type { Policy, SupplierProduct } from '@bizcity/mua-hang-domain';
import type { StoredDoc } from './store.js';
import { CONTRACT_TYPE_DEFAULTS } from '@ketoan/contracts';
import { APPENDIX_FIELDS, LOCKED_AFTER_APPROVAL } from './phu-luc-hop-dong.js';
import { kiemDieuKhoan, type DieuKhoan } from './dieu-khoan-bo-sung.js';
import { contractTermsAt } from './kiem-soat-hop-dong.js';
import { dangKyVongDoi, khauApDung, khauDangCho, vongDoiCua, type VetKhau } from '../../modules/access/vong-doi.js'; // [2026-12-30 01:55 PM Nguyễn Văn Thủy] VONG-DOI (đóng góp)

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ3 tài liệu 30: vòng đời Nháp → Chờ duyệt → Đang hiệu lực (đã duyệt) → Đã thanh lý · Đã huỷ (đóng góp)
export const CONTRACT_STATUS = ['draft', 'pending', 'active', 'liquidated', 'cancelled'] as const;
// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ2 tài liệu 30: một màn hợp đồng cho mọi loại (theo Loại hợp đồng DM19); trường mới: đơn vị ký, người phụ trách,
// kiểu giá trị (dự kiến / hạn mức cứng), điều khoản khác, đổi trả % + số ngày, cọc, gia hạn, thông tin riêng theo loại (đóng góp)
export const contractInput = z.object({
  /** Loại hợp đồng (mã khoá ở Danh mục › Loại hợp đồng); không truyền = hợp đồng mua hàng hoá. */
  type: z.string().trim().min(1).max(64).default('goods_supplier'),
  name: z.string().trim().max(255).default(''),
  /** Đối tác (NCC / khách hàng / bên cho thuê / sàn); bắt buộc trừ loại có đối tác "Bất kỳ". */
  partnerCode: z.string().trim().max(64).default(''),
  signedDate: day.nullish(),
  startDate: day.nullish(),
  endDate: day.nullish(),
  status: z.enum(CONTRACT_STATUS).default('active'),
  branchCodes: z.array(z.string().trim().min(1).max(64)).max(500).default([]),
  brandCodes: z.array(z.string().trim().min(1).max(64)).max(500).default([]),
  skus: z.array(z.string().trim().min(1).max(64)).max(5000).default([]),
  /** Giá trị hợp đồng — luôn lưu CHƯA THUẾ (chuẩn chung). */
  value: z.number().min(0).nullish(),
  // [2026-11-26 05:30 PM Nguyễn Văn Thủy] MH29 — giá chưa thuế là chuẩn xuyên suốt: hợp đồng ghi giá gồm thuế thì khai ở đây, giá trị / bảng giá quy về chưa thuế theo thuế suất (đóng góp)
  /** Giá ghi trên hợp đồng (văn bản) gồm thuế GTGT — chỉ để nhập / đối chiếu; mọi số lưu và tính vẫn chưa thuế. */
  pricesIncludeVat: z.boolean().default(false),
  /** Thuế suất quy đổi giá trị hợp đồng gồm thuế ↔ chưa thuế (bảng giá dùng thuế suất từng mặt hàng). */
  vatRate: z.number().min(0).max(100).nullish(),
  paymentTermDays: z.number().int().min(0).max(3650).nullish(),
  note: z.string().trim().max(5000).default(''),
  // [2026-11-18 12:00 AM Nguyễn Văn Thủy] điều khoản hợp đồng mua bán hàng hoá (Luật Thương mại 2005) — ghi nhận để đối chiếu (đóng góp)
  /** Người ký bên bán / bên mua (họ tên, chức vụ). */
  signerSeller: z.string().trim().max(200).default(''),
  signerBuyer: z.string().trim().max(200).default(''),
  /** Địa điểm giao hàng; bên chịu chi phí vận chuyển. */
  deliveryPlace: z.string().trim().max(300).default(''),
  freightBy: z.enum(['', 'seller', 'buyer']).default(''),
  /** Điều kiện đổi trả (hàng lỗi, cận date…). */
  returnTerms: z.string().trim().max(500).default(''),
  /** Phạt vi phạm: tối đa 8% giá trị phần nghĩa vụ bị vi phạm (Điều 301 Luật Thương mại 2005). */
  penaltyPct: z.number().min(0).max(8, 'Phạt vi phạm tối đa 8% giá trị phần nghĩa vụ bị vi phạm (Điều 301 Luật Thương mại)').nullish(),
  /** Lãi chậm thanh toán (%/năm). */
  lateInterestPct: z.number().min(0).max(100).nullish(),
  /** Thanh lý: ngày, ghi chú. */
  liquidatedDate: day.nullish(),
  liquidationNote: z.string().trim().max(1000).default(''),
  /** Đơn vị ký (mã chi nhánh / HO); trống = công ty. */
  signingUnit: z.string().trim().max(64).default(''),
  /** Người phụ trách theo dõi hợp đồng. */
  owner: z.string().trim().max(200).default(''),
  /** Giá trị: dự kiến (cảnh báo khi vượt) hay hạn mức cứng (chặn chứng từ vượt). */
  valueMode: z.enum(['estimate', 'cap']).default('estimate'),
  /** Điều khoản khác ngoài điều khoản chuẩn (hợp tác truyền thông, Ecom, trưng bày…). */
  // [2026-12-16 Nguyễn Văn Thủy] HD-DK — giới hạn 50 dòng / 200 / 2.000 ký tự, bắt tiêu đề + nội dung ở kiemDieuKhoan (báo lỗi theo dòng, cùng quy tắc với phụ lục) (đóng góp)
  otherTerms: z.array(z.object({ title: z.string().max(1000).default(''), content: z.string().max(10000).default('') })).max(500).default([]),
  /** Đổi trả: tối đa % giá trị hàng đã mua, trong số ngày kể từ ngày nhận. */
  returnPct: z.number().min(0).max(100).nullish(),
  returnDays: z.number().int().min(0).max(3650).nullish(),
  // [2026-12-12 09:00 AM Nguyễn Văn Thủy] DOITRA — date hàng trả còn từ … đến … ngày (đóng góp)
  returnDateMin: z.number().int().min(0).max(3650).nullish(),
  returnDateMax: z.number().int().min(0).max(3650).nullish(),
  // [2026-12-12 02:00 AM Nguyễn Văn Thủy] DOITRA — % đổi trả riêng từng nhãn (mã nhãn → %), số lượng trả tối đa % từng mã (đóng góp)
  returnBrandPct: z.record(z.string().trim().min(1).max(64), z.number().min(0).max(100)).default({}),
  returnQtyPct: z.number().min(0).max(100).nullish(),
  // [2026-12-11 02:00 PM Nguyễn Văn Thủy] HDKH — kế hoạch giá trị theo kỳ: '' đều theo ngày, tháng, quý; kỳ sửa tay (mã kỳ → số tiền chưa thuế) (đóng góp)
  planMode: z.enum(['', 'month', 'quarter']).default(''),
  planValues: z.record(z.string().regex(/^\d{4}-(\d{2}|Q[1-4])$/, 'Mã kỳ dạng 2026-03 (tháng) hoặc 2026-Q1 (quý)'), z.number().min(0)).prefault({}),
  /** Tiền đặt cọc (thuê, dịch vụ…). */
  deposit: z.number().min(0).nullish(),
  // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ5: khung HO — hạn mức công nợ tối đa một đơn vị được đăng ký (đóng góp)
  branchCreditMax: z.number().min(0).nullish(),
  // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6.3: hạn mức MỖI GIAO DỊCH (đơn đặt / phiếu nhập, chưa thuế) — khung hồ sơ mua lẻ; vượt → duyệt ngoại lệ (đóng góp)
  txLimit: z.number().min(0).nullish(),
  /** Gia hạn: tự gia hạn khi hết hạn; báo trước bao nhiêu ngày. */
  autoRenew: z.boolean().default(false),
  renewNoticeDays: z.number().int().min(0).max(3650).nullish(),
  /** Thông tin riêng theo loại (nhãn trường riêng của Loại hợp đồng → giá trị). */
  custom: z.record(z.string(), z.string().max(500)).prefault({}),
  // [2026-12-02 12:00 PM Nguyễn Văn Thủy] HD — tài liệu 32: JSON nhận diện từ bản scan (khung hop_dong_ai@1) — giữ mọi thông tin không có ô cố định (đóng góp)
  aiScan: z.object({ id: z.string().max(100), luc: z.string().max(40), ketQua: z.record(z.string(), z.unknown()) }).nullish()
    .refine((v) => !v || JSON.stringify(v).length <= 400_000, 'Kết quả nhận diện quá lớn (tối đa 400 KB)'),
}).refine((x) => !x.startDate || !x.endDate || x.endDate >= x.startDate, { message: 'Ngày "Hiệu lực đến" phải từ ngày "Hiệu lực từ" trở đi', path: ['endDate'] });
export type ContractInput = z.infer<typeof contractInput>;

export interface ContractRow {
  type: string;
  /** GĐ13: số chi nhánh đã duyệt đăng ký, đang chờ duyệt, số chi nhánh trong phạm vi (0 = mọi chi nhánh). */
  appApproved: number; appPending: number; appScope: number;
  /** Duyệt: người gửi / duyệt / từ chối, lúc nào, lý do từ chối / huỷ. */
  submittedBy: string; submittedAt: string | null; approvedBy: string; approvedAt: string | null; rejectReason: string; cancelReason: string;
  signingUnit: string; owner: string; valueMode: 'estimate' | 'cap'; otherTerms: { title: string; content: string }[]; returnPct: number | null; returnDays: number | null; returnDateMin: number | null; returnDateMax: number | null; returnBrandPct: Record<string, number>; returnQtyPct: number | null;
  deposit: number | null; branchCreditMax: number | null; txLimit: number | null; autoRenew: boolean; renewNoticeDays: number | null; custom: Record<string, string>;
  planMode: '' | 'month' | 'quarter'; planValues: Record<string, number>;
  code: string; name: string; partnerCode: string; partnerName: string; signedDate: string | null; startDate: string | null; endDate: string | null;
  status: (typeof CONTRACT_STATUS)[number]; statusText: string;
  /** Mã tình trạng tại ngày xem (S047-19): màn so mã này, `statusText` chỉ để hiện. */
  statusKey: ContractStatusKey; branchCodes: string[]; brandCodes: string[]; skus: string[];
  value: number | null; paymentTermDays: number | null; note: string; createdBy: string;
  pricesIncludeVat: boolean; vatRate: number | null;
  /** Thời gian tạo / sửa lần cuối, người sửa lần cuối (ghi trong extra của hợp đồng; nhật ký đầy đủ ở JSONL mua hàng). */
  createdAt: string | null; updatedAt: string | null; updatedBy: string;
  signerSeller: string; signerBuyer: string; deliveryPlace: string; freightBy: string; returnTerms: string;
  penaltyPct: number | null; lateInterestPct: number | null; liquidatedDate: string | null; liquidationNote: string;
  prices: number; policies: number; documents: number; debt: number; purchased: number;
  /** Số mã (trong danh sách mã của hợp đồng) đã có giá mua thuộc hợp đồng; hợp đồng không ghi mã thì = số mã có giá. */
  pricedItems: number;
}

const iso = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
const arr = (v: unknown) => (Array.isArray(v) ? v.map(String).filter(Boolean) : []);
// [2026-12-22 04:05 PM Võ Hoàng] S047-19 — lát B: tình trạng hợp đồng có mã (`statusKey`) để màn so mã; `statusText` giữ nguyên chữ và cách tính (đóng góp)
export type ContractStatusKey = 'draft' | 'pending' | 'cancelled' | 'liquidated' | 'expired' | 'active';
const TEN_TINH_TRANG: Record<ContractStatusKey, string> = { draft: 'Nháp', pending: 'Chờ duyệt', cancelled: 'Đã huỷ', liquidated: 'Đã thanh lý', expired: 'Hết hiệu lực', active: 'Đang hiệu lực' };
/** Mã tình trạng hợp đồng tại ngày `asOf`: trạng thái duyệt / huỷ / thanh lý trước, rồi hết hạn theo ngày kết thúc. */
export function statusKey(status: string, endDate: string | null, asOf: string): ContractStatusKey {
  if (status === 'draft' || status === 'pending' || status === 'cancelled' || status === 'liquidated') return status;
  if (endDate && endDate < asOf) return 'expired';
  return 'active';
}
export function statusText(status: string, endDate: string | null, asOf: string): string {
  return TEN_TINH_TRANG[statusKey(status, endDate, asOf)];
}

/** Hợp đồng mua (loại goods_supplier) — tuỳ chọn lọc NCC / một mã; kèm số giá, chính sách, chứng từ, nợ còn lại, đã mua. */
/** types: không truyền = chỉ hợp đồng mua hàng hoá (như cũ); ['*'] = mọi loại; hoặc danh sách mã loại. */
export async function listContracts(trx: Db, tenantId: string, f: { partnerCode?: string; code?: string; types?: string[]; asOf: string; docs: StoredDoc[]; policies: Policy[] }): Promise<ContractRow[]> {
  const types = f.types ?? ['goods_supplier'];
  let q = trx.selectFrom('dimensions').select(['code', 'name', 'note', 'is_active', 'extra']).where('tenant_id', '=', tenantId).where('kind', '=', 'contract');
  if (!types.includes('*')) q = q.where(sql<boolean>`COALESCE(NULLIF(extra->>'type', ''), 'other') = ANY(${types}::text[])`);
  if (f.partnerCode) q = q.where(sql<boolean>`extra->>'partnerCode' = ${f.partnerCode}`);
  if (f.code) q = q.where('code', '=', f.code);
  const rows = await q.orderBy('code').execute();
  if (!rows.length) return [];
  const codes = rows.map((r) => r.code);
  const partnerCodes = [...new Set(rows.map((r) => String((r.extra as Record<string, unknown>).partnerCode ?? '')).filter(Boolean))];
  // [2026-11-30 02:30 AM Nguyễn Văn Thủy] HD — GĐ13: danh sách hợp đồng có cột CN đăng ký (đã duyệt / cần đăng ký theo phạm vi) (đóng góp)
  const [partners, prices, debts, dks] = await Promise.all([
    partnerCodes.length ? trx.selectFrom('partners').select(['code', 'name', 'company_name']).where('tenant_id', '=', tenantId).where('code', 'in', partnerCodes).execute() : [],
    trx.selectFrom('supplier_products').select(['contract_code', 'sku', 'price']).where('tenant_id', '=', tenantId).where('contract_code', 'in', codes).where('is_active', '=', true).execute(),
    sql<{ contract: string; debt: string }>`
      SELECT l.dims->>'contract' AS contract, SUM(l.credit - l.debit) AS debt
        FROM bizcity_read.ledger_lines l
       WHERE l.tenant_id = ${tenantId} AND l.account_code LIKE '331%' AND l.dims->>'contract' = ANY(${codes}::text[])
       GROUP BY 1`.execute(trx).then((r) => r.rows),
    trx.selectFrom('contract_applications').select(['contract_code', 'status']).where('tenant_id', '=', tenantId).where('contract_code', 'in', codes).where('status', '<>', 'cancelled').execute(),
  ]);
  const pName = new Map(partners.map((p) => [p.code, p.company_name || p.name]));
  const skusOf = new Map<string, Set<string>>();
  for (const p of prices.filter((x) => x.price !== null)) { if (!skusOf.has(p.contract_code)) skusOf.set(p.contract_code, new Set()); skusOf.get(p.contract_code)!.add(p.sku); }
  const debtOf = new Map(debts.map((d) => [d.contract, toNumber(d.debt)]));
  return rows.map((r) => {
    const x = r.extra as Record<string, unknown>;
    const status = (CONTRACT_STATUS as readonly string[]).includes(String(x.status)) ? (x.status as ContractRow['status']) : r.is_active ? 'active' : 'liquidated';
    const endDate = iso(x.endDate);
    const docs = f.docs.filter((d) => d.contractCode === r.code && d.status !== 'cancelled');
    const num = (k: string) => (typeof x[k] === 'number' ? (x[k] as number) : null);
    return {
      submittedBy: String(x.submittedBy ?? ''), submittedAt: typeof x.submittedAt === 'string' ? x.submittedAt : null, approvedBy: String(x.approvedBy ?? ''), approvedAt: typeof x.approvedAt === 'string' ? x.approvedAt : null,
      rejectReason: String(x.rejectReason ?? ''), cancelReason: String(x.cancelReason ?? ''),
      type: String(x.type || 'other'), signingUnit: String(x.signingUnit ?? ''), owner: String(x.owner ?? ''), valueMode: x.valueMode === 'cap' ? 'cap' : 'estimate',
      otherTerms: Array.isArray(x.otherTerms) ? (x.otherTerms as { title: string; content: string }[]) : [], returnPct: num('returnPct'), returnDays: num('returnDays'), returnDateMin: num('returnDateMin'), returnDateMax: num('returnDateMax'),
      returnBrandPct: x.returnBrandPct && typeof x.returnBrandPct === 'object' && !Array.isArray(x.returnBrandPct) ? (x.returnBrandPct as Record<string, number>) : {}, returnQtyPct: num('returnQtyPct'),
      deposit: num('deposit'), branchCreditMax: num('branchCreditMax'), txLimit: num('txLimit'), autoRenew: x.autoRenew === true, renewNoticeDays: num('renewNoticeDays'),
      custom: x.custom && typeof x.custom === 'object' && !Array.isArray(x.custom) ? (x.custom as Record<string, string>) : {},
      planMode: x.planMode === 'month' || x.planMode === 'quarter' ? x.planMode : '', planValues: x.planValues && typeof x.planValues === 'object' ? (x.planValues as Record<string, number>) : {},
      code: r.code, name: r.name, partnerCode: String(x.partnerCode ?? ''), partnerName: pName.get(String(x.partnerCode ?? '')) ?? '',
      signedDate: iso(x.signedDate), startDate: iso(x.startDate), endDate, status, statusText: statusText(status, endDate, f.asOf), statusKey: statusKey(status, endDate, f.asOf),
      branchCodes: arr(x.branchCodes), brandCodes: arr(x.brandCodes), skus: arr(x.skus),
      value: typeof x.value === 'number' ? x.value : null, pricesIncludeVat: x.pricesIncludeVat === true, vatRate: typeof x.vatRate === 'number' ? x.vatRate : null, paymentTermDays: typeof x.paymentTermDays === 'number' ? x.paymentTermDays : null,
      note: r.note ?? '', createdBy: String(x.createdBy ?? ''), createdAt: typeof x.createdAt === 'string' ? x.createdAt : null, updatedAt: typeof x.updatedAt === 'string' ? x.updatedAt : null, updatedBy: String(x.updatedBy ?? x.createdBy ?? ''),
      signerSeller: String(x.signerSeller ?? ''), signerBuyer: String(x.signerBuyer ?? ''), deliveryPlace: String(x.deliveryPlace ?? ''), freightBy: String(x.freightBy ?? ''),
      returnTerms: String(x.returnTerms ?? ''), penaltyPct: typeof x.penaltyPct === 'number' ? x.penaltyPct : null, lateInterestPct: typeof x.lateInterestPct === 'number' ? x.lateInterestPct : null,
      liquidatedDate: iso(x.liquidatedDate), liquidationNote: String(x.liquidationNote ?? ''),
      prices: prices.filter((p) => p.contract_code === r.code).length,
      pricedItems: (() => { const got = skusOf.get(r.code) ?? new Set<string>(); const list = arr(x.skus); return list.length ? list.filter((s) => got.has(s)).length : got.size; })(), policies: f.policies.filter((p) => p.scope.contractCode === r.code).length, documents: docs.length,
      appApproved: dks.filter((d) => d.contract_code === r.code && d.status === 'approved').length, appPending: dks.filter((d) => d.contract_code === r.code && d.status === 'pending').length,
      appScope: arr(x.branchCodes).length,
      debt: Math.round(debtOf.get(r.code) ?? 0),
      purchased: Math.round(docs.filter((d) => d.kind === 'receipt' && d.status === 'approved').reduce((s, d) => s + d.totals.beforeTax, 0)
        - docs.filter((d) => d.kind === 'return' && d.status === 'approved').reduce((s, d) => s + d.totals.beforeTax, 0)),
    };
  });
}

/** Một hợp đồng + mọi thứ thuộc nó: bảng giá mua, chính sách, chứng từ. */
export async function contractDetail(trx: Db, tenantId: string, code: string, ctx: { asOf: string; docs: StoredDoc[]; policies: Policy[] }) {
  const [c] = await listContracts(trx, tenantId, { code, types: ['*'], ...ctx });
  if (!c) throw Errors.notFound(`hợp đồng ${code}`);
  const prices: SupplierProduct[] = await listSupplierProducts(trx, tenantId, { contractCode: code, all: true });
  const skus = [...new Set([...prices.map((p) => p.sku), ...c.skus])];
  const names = skus.length ? new Map((await trx.selectFrom('products').select(['sku', 'name', 'brand_code']).where('tenant_id', '=', tenantId).where('sku', 'in', skus).execute()).map((p) => [p.sku, p])) : new Map();
  // [2026-12-02 12:00 PM Nguyễn Văn Thủy] HD — tài liệu 32: JSON nhận diện từ bản scan chỉ trả ở trang chi tiết (danh sách không mang, cho nhẹ) (đóng góp)
  const ex = (await trx.selectFrom('dimensions').select('extra').where('tenant_id', '=', tenantId).where('kind', '=', 'contract').where('code', '=', code).executeTakeFirst())?.extra as { aiScan?: unknown } | undefined;
  return {
    contract: c,
    aiScan: ex?.aiScan && typeof ex.aiScan === 'object' ? (ex.aiScan as { id: string; luc: string; ketQua: Record<string, unknown> }) : null,
    aiPhuLuc: Array.isArray((ex as { aiPhuLuc?: unknown } | undefined)?.aiPhuLuc) ? ((ex as { aiPhuLuc: unknown[] }).aiPhuLuc as { id: string; luc: string; ganLuc: string; ganBoi: string; loai: string; tieuDe: string; so: string; ketQua: Record<string, unknown> }[]) : [],
    items: c.skus.map((s) => ({ sku: s, name: names.get(s)?.name ?? '', brandCode: names.get(s)?.brand_code ?? '' })),
    prices: prices.map((p) => ({ ...p, name: names.get(p.sku)?.name ?? '' })),
    policies: ctx.policies.filter((p) => p.scope.contractCode === code),
    documents: ctx.docs.filter((d) => d.contractCode === code),
  };
}

/** Chứng từ mua mang hợp đồng: phải là hợp đồng mua của đúng NCC; hợp đồng đã thanh lý thì không lập phiếu mới theo nó (phiếu cũ giữ nguyên). */
// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ3 tài liệu 30: chứng từ mới chỉ theo hợp đồng ĐÃ DUYỆT, còn hiệu lực ở ngày phiếu (quyết định #7 — hết hạn chặn) (đóng góp)
// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6.1 tài liệu 30: loại hợp đồng mua lấy theo NHÓM NGHIỆP VỤ của Loại hợp đồng (DM19, group 'purchase'),
// không cứng mã — thêm loại mua mới ở DM19 là phiếu mua chọn được ngay. records = loại ghi nhận (hồ sơ mua lẻ) (đóng góp)
export async function purchaseContractTypes(trx: Db, tenantId: string): Promise<{ all: string[]; framework: string[]; records: string[] }> {
  const rows = await trx.selectFrom('dimensions').select(['code', 'extra']).where('tenant_id', '=', tenantId).where('kind', '=', 'contract_type').execute();
  const m = new Map<string, { group?: string; isRecord?: boolean }>(CONTRACT_TYPE_DEFAULTS.map((t) => [t.code, { group: t.flags.group, isRecord: t.flags.isRecord }]));
  for (const r of rows) m.set(r.code, { ...m.get(r.code), ...((r.extra ?? {}) as { group?: string; isRecord?: boolean }) });
  const all = [...m].filter(([, f]) => f.group === 'purchase').map(([c]) => c);
  return { all, framework: all.filter((c) => !m.get(c)!.isRecord), records: all.filter((c) => m.get(c)!.isRecord) };
}
/** Chứng từ thực hiện NGHĨA VỤ ĐÃ CÓ (không phải cam kết mới): trả tiền, trả hàng, thưởng / chiết khấu, chi phí, nhập theo đơn đã đặt. */
export const isObligationDoc = (kind: string, refIds?: readonly string[]) => ['payment', 'return', 'rebate', 'cost'].includes(kind) || (['receipt', 'exchange'].includes(kind) && Boolean(refIds?.length));
// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6 tài liệu 30: nhận cả hồ sơ mua lẻ (HD10); đơn vị lập phiếu phải thuộc chi nhánh áp dụng / đã đăng ký áp dụng được duyệt (đóng góp)
// GĐ6.1: hợp đồng HẾT HẠN chỉ chặn cam kết mới (đơn đặt, nhập không theo đơn, ứng trước) — trả tiền, trả hàng, thưởng, chi phí, nhập theo đơn đã đặt vẫn lập được.
export async function checkContract(trx: Db, tenantId: string, code: string, partnerCode: string, unchanged = false, docDate?: string, doc?: { kind: string; refIds?: readonly string[] }) {
  const c = await trx.selectFrom('dimensions').select(['extra']).where('tenant_id', '=', tenantId).where('kind', '=', 'contract').where('code', '=', code).executeTakeFirst();
  const x = (c?.extra ?? {}) as Record<string, unknown>;
  if (!c || !(await purchaseContractTypes(trx, tenantId)).all.includes(String(x.type ?? ''))) throw Errors.validation(`Hợp đồng ${code} không có trong danh sách hợp đồng mua`);
  if (x.partnerCode && x.partnerCode !== partnerCode) throw Errors.validation(`Hợp đồng ${code} là của nhà cung cấp ${String(x.partnerCode)}, không phải ${partnerCode}`);
  if (unchanged) return;
  if (x.status === 'liquidated') throw Errors.validation(`Hợp đồng ${code} đã thanh lý — không lập chứng từ mới theo hợp đồng này`);
  if (x.status === 'cancelled') throw Errors.validation(`Hợp đồng ${code} đã huỷ — không lập chứng từ theo hợp đồng này`);
  if (x.status === 'draft' || x.status === 'pending') throw Errors.validation(`Hợp đồng ${code} ${x.status === 'pending' ? 'đang chờ duyệt' : 'còn là nháp'} — chỉ lập chứng từ theo hợp đồng đã duyệt (mở hợp đồng, Gửi duyệt / Duyệt)`);
  const d = docDate?.slice(0, 10);
  // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6.3: hiệu lực đọc theo ngày phiếu (phụ lục gia hạn chỉ tính từ ngày hiệu lực của nó). Phạm vi chi nhánh /
  // đăng ký áp dụng chuyển thành quy tắc kiểm soát 3 mức (kiem-soat-hop-dong.ts) — không chặn lúc ghi nữa (đóng góp)
  const t = d ? (await contractTermsAt(trx, tenantId, code, d, x)).terms : x;
  if (d && iso(t.startDate) && d < iso(t.startDate)!) throw Errors.validation(`Hợp đồng ${code} có hiệu lực từ ${iso(t.startDate)!.split('-').reverse().join('/')} — ngày phiếu ${d.split('-').reverse().join('/')} chưa tới`);
  const nghiaVu = doc ? isObligationDoc(doc.kind, doc.refIds) : false;
  if (d && iso(t.endDate) && d > iso(t.endDate)! && !nghiaVu) throw Errors.validation(`Hợp đồng ${code} đã hết hạn ngày ${iso(t.endDate)!.split('-').reverse().join('/')} — gia hạn bằng phụ lục hoặc dùng hợp đồng khác (trả tiền, trả hàng, nhập theo đơn đã đặt vẫn lập được)`);
}

// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6 tài liệu 30: HỒ SƠ MUA LẺ (HD10) — giao dịch không có hợp đồng khung vẫn có "hợp đồng" làm gốc (đóng góp)
// GĐ6.1: KHÔNG bỏ qua duyệt. Dùng lại hồ sơ mua lẻ ĐÃ DUYỆT bất kỳ của NCC còn hiệu lực ở ngày phiếu, đúng chi nhánh (HO có thể lập sẵn: phạm vi
// chi nhánh, thời hạn, giá trị hạn mức cứng → dùng nhiều lần). Chưa có: lập ML-<NCC>-<năm> và Gửi duyệt — người có quyền duyệt thì duyệt luôn
// (vẫn ghi người gửi / người duyệt); người khác chờ hồ sơ được duyệt mới lập phiếu.
export async function ensureRetailRecord(trx: Db, tenantId: string, actor: { id: string; name: string; canApprove: boolean }, partnerCode: string, docDate: string, branchCode?: string) {
  const nam = docDate.slice(0, 4);
  const p = await trx.selectFrom('partners').select(['code', 'name']).where('tenant_id', '=', tenantId).where('code', '=', partnerCode).executeTakeFirst();
  if (!p) throw Errors.validation(`Đối tác ${partnerCode} không có trong danh mục`);
  const { records } = await purchaseContractTypes(trx, tenantId);
  const co = await trx.selectFrom('dimensions').select(['code', 'extra']).where('tenant_id', '=', tenantId).where('kind', '=', 'contract')
    .where(sql<boolean>`extra->>'partnerCode' = ${partnerCode}`).where(sql<boolean>`extra->>'type' = ANY(${records}::text[])`).orderBy('code').execute();
  const dung = co.find((c) => {
    const x = c.extra as Record<string, unknown>;
    const cn = Array.isArray(x.branchCodes) ? (x.branchCodes as string[]) : [];
    return x.status === 'active' && (!x.startDate || String(x.startDate) <= docDate) && (!x.endDate || String(x.endDate) >= docDate) && (!branchCode || !cn.length || cn.includes(branchCode));
  });
  if (dung) return { code: dung.code, created: false, status: 'active' };
  const code = `ML-${partnerCode}-${nam}`.replace(/\s+/g, '');
  const cur = co.find((c) => c.code === code);
  if (cur) {
    const st = String((cur.extra as Record<string, unknown>).status ?? '');
    if (st === 'pending') throw Errors.conflict(`Hồ sơ mua lẻ ${code} đang chờ duyệt — người có quyền duyệt mở hợp đồng ${code} để duyệt rồi lập phiếu`);
    throw Errors.conflict(`Hồ sơ mua lẻ ${code} không dùng được (${st === 'draft' ? 'còn là nháp — mở để Gửi duyệt' : st}) — mở hồ sơ để xử lý`);
  }
  if (await trx.selectFrom('dimensions').select('code').where('tenant_id', '=', tenantId).where('kind', '=', 'contract').where('code', '=', code).executeTakeFirst())
    throw Errors.conflict(`Số ${code} đã dùng cho hợp đồng khác — lập hồ sơ mua lẻ bằng tay ở Danh mục hợp đồng`);
  await saveContract(trx, tenantId, actor.name, code, true, contractInput.parse({ type: records[0] ?? 'retail', partnerCode, status: 'draft', name: `Hồ sơ mua lẻ ${p.name} ${nam}`,
    signedDate: `${nam}-01-01`, startDate: `${nam}-01-01`, endDate: `${nam}-12-31`, note: 'Lập khi lập phiếu không có hợp đồng khung' }), { canApprove: actor.canApprove });
  await transitionContract(trx, tenantId, { id: actor.id, name: actor.name, isOwner: false }, code, 'submit');
  if (!actor.canApprove) return { code, created: true, status: 'pending' };
  await transitionContract(trx, tenantId, { id: actor.id, name: actor.name, isOwner: true }, code, 'approve', '', { selfRetail: true });
  return { code, created: true, status: 'active' };
}

// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ4: ghi điều khoản hợp đồng đã duyệt (phụ lục áp vào) — một nơi ghi hợp đồng là tệp này (đóng góp)
export async function writeContractExtra(trx: Db, tenantId: string, code: string, extra: Record<string, unknown>, cot: { name?: string; note?: string } = {}) {
  await trx.updateTable('dimensions').set({ extra: JSON.stringify(extra), ...cot }).where('tenant_id', '=', tenantId).where('kind', '=', 'contract').where('code', '=', code).execute();
}

/** Ghi hợp đồng mua vào Danh mục hợp đồng (thêm mới: mã chưa có; sửa: giữ người tạo, loại). */
export async function saveContract(trx: Db, tenantId: string, actorName: string, code: string, isNew: boolean, b: ContractInput, opts: { canApprove?: boolean } = { canApprove: true }) {
  const cur = await trx.selectFrom('dimensions').select(['extra', 'name', 'note']).where('tenant_id', '=', tenantId).where('kind', '=', 'contract').where('code', '=', code).executeTakeFirst();
  if (isNew && cur) throw Errors.conflict(`Số hợp đồng ${code} đã có trong Danh mục hợp đồng — chọn số khác hoặc mở hợp đồng đó để sửa`);
  if (!isNew && !cur) throw Errors.notFound(`hợp đồng ${code}`);
  if (/\s/.test(code)) throw Errors.validation('Số hợp đồng không được có dấu cách (dùng - hoặc /)');
  const old = (cur?.extra ?? {}) as Record<string, unknown>;
  // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ3: chờ duyệt / đã huỷ không sửa; trạng thái Đang hiệu lực chỉ do người có quyền duyệt đặt (còn lại: Gửi duyệt → Duyệt) (đóng góp)
  if (old.status === 'pending') throw Errors.conflict(`Hợp đồng ${code} đang chờ duyệt — người duyệt bấm Từ chối (trả về Nháp) thì mới sửa được`);
  if (old.status === 'cancelled') throw Errors.conflict(`Hợp đồng ${code} đã huỷ — không sửa`);
  if (b.status === 'pending' || b.status === 'cancelled') throw Errors.validation('Gửi duyệt / huỷ hợp đồng bằng nút Gửi duyệt / Huỷ, không ghi trực tiếp trạng thái');
  const wasActive = old.status === 'active' || (cur && !old.status);
  if (b.status === 'active' && !wasActive && !opts.canApprove) throw Errors.validation('Hợp đồng mới / nháp cần được duyệt: ghi Nháp rồi bấm Gửi duyệt');
  if (cur && old.type && old.type !== b.type) throw Errors.conflict(`Hợp đồng ${code} là loại khác — không đổi loại hợp đồng đã ghi (lập hợp đồng mới đúng loại)`);
  const loai = await trx.selectFrom('dimensions').select(['name', 'is_active', 'extra']).where('tenant_id', '=', tenantId).where('kind', '=', 'contract_type').where('code', '=', b.type).executeTakeFirst();
  const loaiMacDinh = CONTRACT_TYPE_DEFAULTS.find((t) => t.code === b.type);
  if (!loai && !loaiMacDinh) throw Errors.validation(`Loại hợp đồng "${b.type}" không có trong Danh mục › Loại hợp đồng`);
  if (loai && !loai.is_active && !cur) throw Errors.validation(`Loại hợp đồng "${loai.name}" đang ẩn — không lập hợp đồng mới loại này`);
  const doiTac = ((loai?.extra as { partnerKind?: string } | undefined)?.partnerKind ?? loaiMacDinh?.flags.partnerKind ?? 'any');
  const tenLoai = loai?.name ?? loaiMacDinh?.name ?? 'Hợp đồng';
  if (!b.partnerCode && doiTac !== 'any') throw Errors.validation(doiTac === 'supplier' ? 'Chọn nhà cung cấp' : doiTac === 'customer' ? 'Chọn khách hàng' : doiTac === 'platform' ? 'Chọn sàn TMĐT (đối tác)' : 'Chọn bên cho thuê (đối tác)');
  const partner = b.partnerCode ? await trx.selectFrom('partners').select(['code', 'name']).where('tenant_id', '=', tenantId).where('code', '=', b.partnerCode).executeTakeFirst() : undefined;
  if (b.partnerCode && !partner) throw Errors.validation(`Đối tác ${b.partnerCode} không có trong danh mục`);
  if (b.signingUnit && !(await trx.selectFrom('branches').select('id').where('tenant_id', '=', tenantId).where('code', '=', b.signingUnit).executeTakeFirst())) throw Errors.validation(`Đơn vị ký ${b.signingUnit} không có trong cơ cấu tổ chức`);
  // [2026-11-19 12:00 AM Nguyễn Văn Thủy] hợp đồng ghi nhãn: mặt hàng phải thuộc một trong các nhãn đó (đóng góp)
  if (b.brandCodes.length && b.skus.length) {
    const rows = await trx.selectFrom('products').select(['sku', 'brand_code']).where('tenant_id', '=', tenantId).where('sku', 'in', b.skus).execute();
    const bad = b.skus.filter((s) => !b.brandCodes.includes(rows.find((r) => r.sku === s)?.brand_code ?? ''));
    if (bad.length) throw Errors.validation(`Mặt hàng không thuộc nhãn của hợp đồng (${b.brandCodes.join(', ')}): ${bad.slice(0, 10).join(', ')}${bad.length > 10 ? '…' : ''}`);
  }
  const dieuKhoan = kiemDieuKhoan(b.otherTerms, Array.isArray(old.otherTerms) ? (old.otherTerms as DieuKhoan[]) : []);
  const extra = Object.fromEntries(Object.entries({
    ...old, type: b.type, partnerCode: b.partnerCode || undefined, signedDate: b.signedDate ?? undefined, startDate: b.startDate ?? undefined, endDate: b.endDate ?? undefined,
    status: b.status, branchCodes: b.branchCodes, brandCodes: b.brandCodes, skus: [...new Set(b.skus)], value: b.value ?? undefined, pricesIncludeVat: b.pricesIncludeVat || undefined, vatRate: b.pricesIncludeVat ? (b.vatRate ?? undefined) : undefined, paymentTermDays: b.paymentTermDays ?? undefined,
    signerSeller: b.signerSeller, signerBuyer: b.signerBuyer, deliveryPlace: b.deliveryPlace, freightBy: b.freightBy, returnTerms: b.returnTerms,
    penaltyPct: b.penaltyPct ?? undefined, lateInterestPct: b.lateInterestPct ?? undefined,
    liquidatedDate: b.status === 'liquidated' ? (b.liquidatedDate ?? undefined) : undefined, liquidationNote: b.status === 'liquidated' ? b.liquidationNote : undefined,
    signingUnit: b.signingUnit, owner: b.owner, valueMode: b.valueMode === 'cap' ? 'cap' : undefined, otherTerms: dieuKhoan.length ? dieuKhoan : undefined,
    returnPct: b.returnPct ?? undefined, returnDays: b.returnDays ?? undefined, returnDateMin: b.returnDateMin ?? undefined, returnDateMax: b.returnDateMax ?? undefined, returnBrandPct: Object.keys(b.returnBrandPct).length ? b.returnBrandPct : undefined, returnQtyPct: b.returnQtyPct ?? undefined, deposit: b.deposit ?? undefined, branchCreditMax: b.branchCreditMax ?? undefined, txLimit: b.txLimit ?? undefined, autoRenew: b.autoRenew || undefined, renewNoticeDays: b.renewNoticeDays ?? undefined,
    custom: Object.keys(b.custom).filter((k) => b.custom[k]?.trim()).length ? Object.fromEntries(Object.entries(b.custom).filter(([, v]) => v?.trim())) : undefined,
    planMode: b.planMode || undefined, planValues: b.planMode && Object.keys(b.planValues).length ? b.planValues : undefined,
    aiScan: b.aiScan ?? old.aiScan ?? undefined,
    createdBy: (old.createdBy as string | undefined) ?? actorName,
    // [2026-11-19 12:00 AM Nguyễn Văn Thủy] thời gian tạo / sửa, người sửa lần cuối (đóng góp)
    createdAt: (old.createdAt as string | undefined) ?? (cur ? undefined : new Date().toISOString()), updatedAt: new Date().toISOString(), updatedBy: actorName,
  }).filter(([, v]) => v !== undefined && v !== null && v !== ''));
  // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ4 tài liệu 30: hợp đồng đã duyệt qua quy trình (approvedAt) — các trường điều khoản / thời hạn / giá trị / đối tác
  // không sửa thẳng, phải lập phụ lục (có duyệt). Thanh lý, hàng hoá, chi nhánh áp dụng, ghi chú vẫn sửa được (đóng góp)
  if (cur && old.approvedAt && old.status === 'active') {
    const norm = (v: unknown) => (v === undefined || v === null || v === '' || v === false ? null : v);
    const doi = LOCKED_AFTER_APPROVAL.filter((k) => (k === 'name' ? Boolean(b.name) && b.name !== cur.name : k === 'note' ? (b.note ?? '') !== (cur.note ?? '') : JSON.stringify(norm(old[k])) !== JSON.stringify(norm(extra[k]))) && !(Array.isArray(old[k]) && !(old[k] as unknown[]).length && Array.isArray(extra[k]) && !(extra[k] as unknown[]).length));
    if (doi.length) throw Errors.conflict(`Hợp đồng ${code} đã duyệt — ${doi.map((k) => APPENDIX_FIELDS[k]?.label ?? LABEL[k] ?? k).join(', ')} chỉ điều chỉnh bằng Phụ lục (bước Phụ lục, điều chỉnh)`);
  }
  const name = b.name || cur?.name || (partner ? `${tenLoai} ${partner.name}` : `${tenLoai} ${code}`);
  const values = { name, note: b.note, is_active: b.status !== 'liquidated', extra: JSON.stringify(extra) };
  await trx.insertInto('dimensions').values({ tenant_id: tenantId, kind: 'contract', code, ...values })
    .onConflict((oc) => oc.columns(['tenant_id', 'kind', 'code']).doUpdateSet(values)).execute();
  return { code, before: cur ? { name: cur.name, note: cur.note, extra: old } : undefined, after: { name, extra }, changes: cur ? contractChanges({ ...old, name: cur.name, note: cur.note }, { ...extra, name, note: b.note }) : [] };
}

const LABEL: Record<string, string> = {
  name: 'Tên', note: 'Ghi chú', partnerCode: 'NCC', signedDate: 'Ngày ký', startDate: 'Hiệu lực từ', endDate: 'Hiệu lực đến', status: 'Trạng thái', branchCodes: 'Chi nhánh', brandCodes: 'Nhãn hàng',
  skus: 'Mặt hàng', value: 'Giá trị (chưa thuế)', pricesIncludeVat: 'Giá ghi gồm thuế', vatRate: 'Thuế suất quy đổi %', signerSeller: 'Người ký bên bán', signerBuyer: 'Người ký bên mua', deliveryPlace: 'Địa điểm giao', freightBy: 'Chi phí vận chuyển', returnTerms: 'Đổi trả',
  penaltyPct: 'Phạt vi phạm %', lateInterestPct: 'Lãi chậm trả %', liquidatedDate: 'Ngày thanh lý', liquidationNote: 'Ghi chú thanh lý',
  signingUnit: 'Đơn vị ký', owner: 'Người phụ trách', valueMode: 'Kiểu giá trị', otherTerms: 'Điều khoản khác', returnPct: 'Đổi trả tối đa %', returnDays: 'Đổi trả trong (ngày)', returnDateMin: 'Date hàng trả còn từ (ngày)', returnDateMax: 'Date hàng trả còn đến (ngày)', returnBrandPct: 'Đổi trả tối đa % theo nhãn', returnQtyPct: 'Số lượng trả tối đa % từng mã',
  deposit: 'Tiền cọc', branchCreditMax: 'Hạn mức tối đa mỗi đơn vị', txLimit: 'Hạn mức mỗi giao dịch', autoRenew: 'Tự gia hạn', renewNoticeDays: 'Báo trước gia hạn (ngày)', custom: 'Thông tin riêng',
  planMode: 'Kế hoạch giá trị', planValues: 'Kế hoạch sửa tay',
};
const text = (k: string, v: unknown) => (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length) ? '—'
  : k === 'status' ? statusText(v as ContractRow['status'], null, '9999-12-31') : k === 'pricesIncludeVat' ? (v ? 'Có' : 'Không') : k === 'freightBy' ? (v === 'seller' ? 'Bên bán chịu' : v === 'buyer' ? 'Bên mua chịu' : String(v))
  : /Date$/.test(k) ? String(v).slice(0, 10).split('-').reverse().join('/')
  : k === 'otherTerms' && Array.isArray(v) ? (v as { title: string }[]).map((t) => t.title).join('; ') : k === 'autoRenew' ? (v ? 'Có' : 'Không') : k === 'valueMode' ? (v === 'cap' ? 'Hạn mức cứng' : 'Dự kiến') : k === 'planMode' ? (v === 'month' ? 'Theo tháng' : v === 'quarter' ? 'Theo quý' : 'Đều theo ngày')
  : Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? Object.entries(v as Record<string, unknown>).map(([a, b]) => a + ': ' + String(b)).join('; ') : String(v));
/** Đổi gì của một lần ghi hợp đồng: "Hiệu lực đến: — → 31/12/2027", "Mặt hàng: thêm 100021001; bỏ 100046002". */
export function contractChanges(before: Record<string, unknown>, after: Record<string, unknown>): string[] {
  const out: string[] = [];
  for (const k of Object.keys(LABEL)) {
    const a = before[k], b = after[k];
    if (JSON.stringify(a ?? null) === JSON.stringify(b ?? null) || (text(k, a) === text(k, b))) continue;
    if (k === 'skus' || k === 'brandCodes' || k === 'branchCodes') {
      const x = (Array.isArray(a) ? a : []) as string[], y = (Array.isArray(b) ? b : []) as string[];
      const them = y.filter((s) => !x.includes(s)), bo = x.filter((s) => !y.includes(s));
      out.push(`${LABEL[k]}: ${[them.length && `thêm ${them.slice(0, 20).join(', ')}${them.length > 20 ? '…' : ''}`, bo.length && `bỏ ${bo.slice(0, 20).join(', ')}${bo.length > 20 ? '…' : ''}`].filter(Boolean).join('; ')}`);
    } else out.push(`${LABEL[k]}: ${text(k, a)} → ${text(k, b)}`);
  }
  return out;
}

/**
 * Công nợ phải trả theo hợp đồng (sổ TK 331*, dòng có dims.contract): tổng hợp = mỗi hợp đồng một dòng (đầu kỳ, phát sinh nợ / có,
 * cuối kỳ — dương = còn phải trả); chi tiết = từng bút toán trong kỳ, số dư luỹ kế theo hợp đồng.
 */
// [2026-12-29 05:36 PM Nguyễn Văn Thủy] VFER-G3B — branchCodes: chỉ bút toán của chi nhánh trong phạm vi người xem (đóng góp)
export async function contractDebts(trx: Db, tenantId: string, a: { from: string; to: string; partnerCode?: string; contractCode?: string; detail: boolean; branchCodes?: string[] }) {
  const locCN = a.branchCodes?.length ? sql`AND l.branch_id IN (SELECT id FROM branches WHERE tenant_id = ${tenantId} AND code = ANY(${a.branchCodes}::text[]))` : sql``;
  const cs = await trx.selectFrom('dimensions').select(['code', 'name', 'extra']).where('tenant_id', '=', tenantId).where('kind', '=', 'contract')
    .where(sql<boolean>`extra->>'type' = ANY(${(await purchaseContractTypes(trx, tenantId)).all}::text[])`)
    .$if(Boolean(a.partnerCode), (q) => q.where(sql<boolean>`extra->>'partnerCode' = ${a.partnerCode!}`))
    .$if(Boolean(a.contractCode), (q) => q.where('code', '=', a.contractCode!)).execute();
  const codes = cs.map((c) => c.code);
  const info = new Map(cs.map((c) => [c.code, c]));
  const pc = [...new Set(cs.map((c) => String((c.extra as Record<string, unknown>).partnerCode ?? '')).filter(Boolean))];
  const pName = new Map((pc.length ? await trx.selectFrom('partners').select(['code', 'name', 'company_name']).where('tenant_id', '=', tenantId).where('code', 'in', pc).execute() : []).map((p) => [p.code, p.company_name || p.name]));
  const head = (code: string) => { const x = (info.get(code)?.extra ?? {}) as Record<string, unknown>; const p = String(x.partnerCode ?? ''); return { contractCode: code, contractName: info.get(code)?.name ?? '', partnerCode: p, partnerName: pName.get(p) ?? '' }; };
  if (!codes.length) return { rows: [], lines: [] };
  const sums = (await sql<{ contract: string; open: string; debit: string; credit: string }>`
    SELECT l.dims->>'contract' AS contract,
           SUM(CASE WHEN l.posting_date < ${a.from}::date THEN l.credit - l.debit ELSE 0 END) AS open,
           SUM(CASE WHEN l.posting_date >= ${a.from}::date THEN l.debit ELSE 0 END) AS debit,
           SUM(CASE WHEN l.posting_date >= ${a.from}::date THEN l.credit ELSE 0 END) AS credit
      FROM bizcity_read.ledger_lines l
     WHERE l.tenant_id = ${tenantId} AND l.account_code LIKE '331%' AND l.posting_date <= ${a.to}::date AND l.dims->>'contract' = ANY(${codes}::text[]) ${locCN}
     GROUP BY 1`.execute(trx)).rows;
  const by = new Map(sums.map((s) => [s.contract, s]));
  const rows = codes.map((c) => {
    const s = by.get(c);
    const open = toNumber(s?.open ?? 0), debit = toNumber(s?.debit ?? 0), credit = toNumber(s?.credit ?? 0);
    return { ...head(c), openDebit: open < 0 ? -open : 0, openCredit: open > 0 ? open : 0, debit, credit, closeDebit: open + credit - debit < 0 ? -(open + credit - debit) : 0, closeCredit: open + credit - debit > 0 ? open + credit - debit : 0 };
  }).filter((r) => a.contractCode || r.openDebit || r.openCredit || r.debit || r.credit);
  if (!a.detail) return { rows, lines: [] };
  const raw = (await sql<{ contract: string; posting_date: string; doc_no: string; doc_type: string; description: string; account_code: string; debit: string; credit: string }>`
    SELECT l.dims->>'contract' AS contract, l.posting_date::text AS posting_date, e.doc_no, e.doc_type, COALESCE(NULLIF(l.description, ''), e.description, '') AS description,
           l.account_code, l.debit, l.credit
      FROM bizcity_read.ledger_lines l JOIN bizcity_read.ledger_entries e ON e.id = l.entry_id
     WHERE l.tenant_id = ${tenantId} AND l.account_code LIKE '331%' AND l.posting_date BETWEEN ${a.from}::date AND ${a.to}::date ${locCN}
       AND l.dims->>'contract' = ANY(${codes}::text[])
     ORDER BY 1, 2, e.doc_no, l.line_no`.execute(trx)).rows;
  const run = new Map(rows.map((r) => [r.contractCode, r.openCredit - r.openDebit]));
  const lines = raw.map((l) => {
    const debit = toNumber(l.debit), credit = toNumber(l.credit);
    const bal = (run.get(l.contract) ?? 0) + credit - debit; run.set(l.contract, bal);
    return { ...head(l.contract), date: l.posting_date, docNo: l.doc_no, docType: l.doc_type, description: l.description, account: l.account_code, debit, credit, balance: Math.round(bal) };
  });
  return { rows, lines };
}

// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ3 tài liệu 30: chuyển trạng thái hợp đồng — Gửi duyệt · Duyệt · Từ chối (bắt buộc lý do) · Huỷ (bắt buộc lý do).
// Không tự duyệt hợp đồng mình gửi (trừ chủ đơn vị). Mỗi lần chuyển ghi vào extra (ai, lúc nào) + nhật ký JSONL ở chỗ gọi (đóng góp)
export type ContractTransition = 'submit' | 'approve' | 'reject' | 'cancel';
// [2026-12-30 01:55 PM Nguyễn Văn Thủy] VONG-DOI — hợp đồng vào vòng đời chung (HT12 · Vòng đời chứng từ): khâu bật thêm chạy giữa Chờ duyệt và Duyệt cuối,
//   mỗi lần bấm Duyệt làm đúng một khâu (kiểm mã quyền của khâu), xong hết khâu mới thành Đang hiệu lực. Mặc định không khâu = như cũ (đóng góp)
export const LOAI_HOP_DONG = 'mua-hang.contract';
dangKyVongDoi({
  type: LOAI_HOP_DONG, label: 'Hợp đồng (mua, bán)', module: 'mua-hang', moduleLabel: 'Mua hàng',
  lap: { label: 'Ghi nháp & gửi duyệt', permission: 'mua-hang:contract-update' },
  cuoi: { label: 'Duyệt cuối, hiệu lực', permission: 'mua-hang:contract-approve', ghiSo: false }, themKhau: true,
  ghiChu: 'Số tiền so ngưỡng = giá trị hợp đồng. Ngưỡng chỉ chủ đơn vị duyệt (Cài đặt mua hàng) vẫn áp ở Duyệt cuối.',
  macDinh: async () => [],
});
const TRANSITION_FROM: Record<ContractTransition, string[]> = { submit: ['draft'], approve: ['pending'], reject: ['pending'], cancel: ['draft', 'pending'] };
const TRANSITION_TO: Record<ContractTransition, (typeof CONTRACT_STATUS)[number]> = { submit: 'pending', approve: 'active', reject: 'draft', cancel: 'cancelled' };
export async function transitionContract(trx: Db, tenantId: string, actor: { id: string; name: string; isOwner: boolean }, code: string, action: ContractTransition, reason = '', opts: { selfRetail?: boolean; ownerApproveFrom?: number; coQuyen?: (permission: string) => boolean } = {}) {
  const cur = await trx.selectFrom('dimensions').select(['extra', 'name', 'is_active']).where('tenant_id', '=', tenantId).where('kind', '=', 'contract').where('code', '=', code).executeTakeFirst();
  if (!cur) throw Errors.notFound(`hợp đồng ${code}`);
  const x = (cur.extra ?? {}) as Record<string, unknown>;
  const from = String(x.status || (cur.is_active ? 'active' : 'liquidated'));
  if (!TRANSITION_FROM[action].includes(from)) {
    const nhan: Record<string, string> = { draft: 'Nháp', pending: 'Chờ duyệt', active: 'Đang hiệu lực', liquidated: 'Đã thanh lý', cancelled: 'Đã huỷ' };
    const viec: Record<ContractTransition, string> = { submit: 'gửi duyệt', approve: 'duyệt', reject: 'từ chối', cancel: 'huỷ' };
    throw Errors.conflict(`Hợp đồng ${code} đang ở trạng thái ${nhan[from] ?? from} — không ${viec[action]} được${action === 'cancel' && from === 'active' ? ' (hợp đồng đã duyệt: dùng Thanh lý)' : ''}`);
  }
  if ((action === 'reject' || action === 'cancel') && !reason.trim()) throw Errors.validation(action === 'reject' ? 'Nhập lý do từ chối' : 'Nhập lý do huỷ');
  if (action === 'approve' && !actor.isOwner && x.submittedById && x.submittedById === actor.id) throw Errors.validation('Không tự duyệt hợp đồng mình gửi — nhờ người có quyền duyệt khác');
  const now = new Date().toISOString();
  // [2026-12-30 01:55 PM Nguyễn Văn Thủy] VONG-DOI — khâu đang chờ: Duyệt lần này chỉ làm khâu đó, hợp đồng vẫn Chờ duyệt (đóng góp)
  const vet = (Array.isArray(x.duyet) ? x.duyet : []) as (VetKhau & { ten?: string })[];
  if (action === 'approve' && !opts.selfRetail) { // hồ sơ mua lẻ máy tự lập: không qua khâu
    const cn = typeof x.branchCode === 'string' && x.branchCode ? x.branchCode : null;
    const v = await vongDoiCua(trx, tenantId, LOAI_HOP_DONG, { branchCode: cn });
    const k = khauDangCho(khauApDung(v.khau, { amount: Number(x.value ?? 0), branchCode: cn }), vet);
    const quyen = k ? k.permission : v.cuoi.permission;
    if (opts.coQuyen && !opts.coQuyen(quyen)) throw Errors.forbidden(`Khâu "${k ? k.label : v.cuoi.label}" cần quyền ${quyen} — bạn chưa được giao`);
    if (k) {
      const ex = { ...x, duyet: [...vet, { buoc: k.key, ten: k.label, by: actor.name, at: now }], updatedAt: now, updatedBy: actor.name };
      await trx.updateTable('dimensions').set({ extra: JSON.stringify(ex) }).where('tenant_id', '=', tenantId).where('kind', '=', 'contract').where('code', '=', code).execute();
      return { code, from, to: from, khau: k.label, partnerCode: String(x.partnerCode ?? '') };
    }
  }
  // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6.1: ngưỡng duyệt theo giá trị (MH12) — hợp đồng từ ngưỡng trở lên chỉ chủ đơn vị duyệt (đóng góp)
  const nguong = opts.ownerApproveFrom ?? 0;
  if (action === 'approve' && !opts.selfRetail && nguong > 0 && !actor.isOwner && Number(x.value ?? 0) >= nguong)
    throw Errors.forbidden(`Hợp đồng giá trị ${Number(x.value).toLocaleString('vi-VN')} đ từ ngưỡng ${nguong.toLocaleString('vi-VN')} đ — chỉ chủ đơn vị duyệt (Cài đặt mua hàng)`);
  const add: Record<string, unknown> = action === 'submit' ? { submittedBy: actor.name, submittedById: actor.id, submittedAt: now, rejectReason: undefined, duyet: [...vet, { buoc: 'trinh', by: actor.name, at: now }] }
    : action === 'approve' ? { approvedBy: actor.name, approvedById: actor.id, approvedAt: now, version: 1 }
    : action === 'reject' ? { rejectedBy: actor.name, rejectedAt: now, rejectReason: reason.trim() }
    : { cancelledBy: actor.name, cancelledAt: now, cancelReason: reason.trim() };
  const extra = Object.fromEntries(Object.entries({ ...x, ...add, status: TRANSITION_TO[action], updatedAt: now, updatedBy: actor.name }).filter(([, v]) => v !== undefined));
  await trx.updateTable('dimensions').set({ extra: JSON.stringify(extra), is_active: action !== 'cancel' }).where('tenant_id', '=', tenantId).where('kind', '=', 'contract').where('code', '=', code).execute();
  return { code, from, to: TRANSITION_TO[action], partnerCode: String(x.partnerCode ?? '') };
}
