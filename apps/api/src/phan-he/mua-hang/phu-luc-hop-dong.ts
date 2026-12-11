// @bizcity-layer D modules/mua-hang
// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ4 tài liệu 30: PHỤ LỤC HỢP ĐỒNG — sửa hợp đồng đã duyệt bằng phụ lục có duyệt (đóng góp)
/**
 * Phụ lục (bảng contract_appendices, 0188): chỉ lập cho hợp đồng đang hiệu lực. Mỗi phụ lục gồm các dòng thay đổi {trường, cũ → mới},
 * ngày hiệu lực, lý do. Nháp → Gửi duyệt → Duyệt (áp thay đổi vào hợp đồng, ghi lịch sử phụ lục ở hợp đồng) · Từ chối (về Nháp) · Huỷ.
 * Hợp đồng đã duyệt qua quy trình (có approvedAt) thì các trường này không sửa thẳng nữa — saveContract chặn, chỉ sửa bằng phụ lục.
 */
import { z } from 'zod';
import type { Db } from '../../db/client.js';
import { Errors } from '../../core/errors.js';
import { writeContractExtra } from './hop-dong.js';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
type Kieu = 'date' | 'number' | 'int' | 'pct' | 'text' | 'bool' | 'enum' | 'terms' | 'codes' | 'pctMap';
/** Trường hợp đồng điều chỉnh được bằng phụ lục. */
export const APPENDIX_FIELDS: Record<string, { label: string; kieu: Kieu; max?: number; options?: Record<string, string> }> = {
  endDate: { label: 'Hiệu lực đến', kieu: 'date' },
  value: { label: 'Giá trị hợp đồng (chưa thuế)', kieu: 'number' },
  valueMode: { label: 'Kiểu giá trị', kieu: 'enum', options: { estimate: 'Dự kiến', cap: 'Hạn mức cứng' } },
  paymentTermDays: { label: 'Hạn thanh toán (ngày)', kieu: 'int' },
  returnPct: { label: 'Đổi trả tối đa %', kieu: 'pct', max: 100 },
  returnDays: { label: 'Đổi trả trong (ngày)', kieu: 'int' },
  // [2026-12-12 09:00 AM Nguyễn Văn Thủy] DOITRA — date hàng trả còn từ … đến … ngày (đóng góp)
  returnDateMin: { label: 'Date hàng trả còn từ (ngày)', kieu: 'int' },
  returnDateMax: { label: 'Date hàng trả còn đến (ngày)', kieu: 'int' },
  // [2026-12-12 02:00 AM Nguyễn Văn Thủy] DOITRA — % đổi trả theo nhãn, số lượng trả tối đa % từng mã (đóng góp)
  returnBrandPct: { label: 'Đổi trả tối đa % theo nhãn', kieu: 'pctMap', max: 100 },
  returnQtyPct: { label: 'Số lượng trả tối đa % từng mã', kieu: 'pct', max: 100 },
  returnTerms: { label: 'Điều kiện đổi trả', kieu: 'text' },
  deposit: { label: 'Tiền đặt cọc', kieu: 'number' },
  branchCreditMax: { label: 'Hạn mức công nợ tối đa mỗi đơn vị', kieu: 'number' },
  txLimit: { label: 'Hạn mức mỗi giao dịch', kieu: 'number' },
  autoRenew: { label: 'Tự gia hạn', kieu: 'bool' },
  renewNoticeDays: { label: 'Báo trước gia hạn (ngày)', kieu: 'int' },
  penaltyPct: { label: 'Phạt vi phạm %', kieu: 'pct', max: 8 },
  lateInterestPct: { label: 'Lãi chậm thanh toán %/năm', kieu: 'pct', max: 100 },
  deliveryPlace: { label: 'Địa điểm giao hàng', kieu: 'text' },
  freightBy: { label: 'Chi phí vận chuyển', kieu: 'enum', options: { '': 'không ghi', seller: 'Bên bán chịu', buyer: 'Bên mua chịu' } },
  owner: { label: 'Người phụ trách', kieu: 'text' },
  // [2026-11-30 08:00 AM Nguyễn Văn Thủy] hợp đồng đã duyệt: MỌI nội dung đổi qua phụ lục (không sửa đè) — thêm tên, mô tả, điều khoản bổ sung, hàng hoá, phạm vi đơn vị, cách ghi giá (đóng góp)
  name: { label: 'Tên hợp đồng', kieu: 'text' },
  note: { label: 'Mô tả hợp đồng', kieu: 'text', max: 5000 },
  otherTerms: { label: 'Điều khoản bổ sung', kieu: 'terms' },
  brandCodes: { label: 'Nhãn hàng theo hợp đồng', kieu: 'codes' },
  skus: { label: 'Mặt hàng theo hợp đồng', kieu: 'codes' },
  branchCodes: { label: 'Phạm vi áp dụng (đơn vị)', kieu: 'codes' },
  pricesIncludeVat: { label: 'Giá ghi trên hợp đồng gồm thuế', kieu: 'bool' },
  vatRate: { label: 'Thuế suất quy đổi %', kieu: 'pct', max: 100 },
};
/** Trường lưu ở cột riêng của danh mục (không nằm trong extra). */
const COT_RIENG = ['name', 'note'];
/** Trường khoá sau khi hợp đồng được duyệt qua quy trình: trường phụ lục + đối tác, ngày ký, hiệu lực từ, loại. */
export const LOCKED_AFTER_APPROVAL = [...Object.keys(APPENDIX_FIELDS), 'partnerCode', 'signedDate', 'startDate', 'type'];

export const APPENDIX_KINDS = { 'thoi-han': 'Thời hạn, gia hạn', 'gia-tri': 'Giá trị hợp đồng', 'thanh-toan': 'Thanh toán, công nợ', 'dieu-khoan': 'Điều khoản', khac: 'Khác' } as const;

export const appendixInput = z.object({
  id: z.string().regex(/^\d+$/).optional(),
  contractCode: z.string().trim().min(1).max(64),
  kind: z.enum(Object.keys(APPENDIX_KINDS) as [keyof typeof APPENDIX_KINDS, ...(keyof typeof APPENDIX_KINDS)[]]).default('dieu-khoan'),
  effectiveDate: day,
  changes: z.array(z.object({ field: z.string().min(1).max(40), value: z.union([z.string().max(5000), z.number(), z.boolean(), z.null(), z.array(z.string().max(200)).max(20000), z.array(z.object({ title: z.string().max(200), content: z.string().max(2000) })).max(100), z.record(z.string().max(64), z.number())]) })).min(1, 'Phụ lục cần ít nhất một thay đổi').max(30),
  reason: z.string().trim().min(1, 'Nhập lý do điều chỉnh').max(1000),
});
export type AppendixInput = z.infer<typeof appendixInput>;

export interface AppendixRow {
  id: string; contractCode: string; appendixNo: string; kind: string; effectiveDate: string; reason: string; status: string;
  changes: { field: string; label: string; old: unknown; new: unknown }[];
  createdBy: string; createdAt: string; submittedBy: string; submittedAt: string | null; approvedBy: string; approvedAt: string | null; rejectReason: string; cancelReason: string;
}

const toRow = (r: Record<string, unknown>): AppendixRow => ({
  id: String(r.id), contractCode: String(r.contract_code), appendixNo: String(r.appendix_no), kind: String(r.kind), effectiveDate: String(r.effective_date).slice(0, 10),
  reason: String(r.reason ?? ''), status: String(r.status), changes: (Array.isArray(r.changes) ? r.changes : []) as AppendixRow['changes'],
  createdBy: String(r.created_by_name || r.created_by || ''), createdAt: new Date(r.created_at as string).toISOString(), submittedBy: String(r.submitted_by ?? ''),
  submittedAt: r.submitted_at ? new Date(r.submitted_at as string).toISOString() : null, approvedBy: String(r.approved_by ?? ''),
  approvedAt: r.approved_at ? new Date(r.approved_at as string).toISOString() : null, rejectReason: String(r.reject_reason ?? ''), cancelReason: String(r.cancel_reason ?? ''),
});

export async function listAppendices(trx: Db, tenantId: string, contractCode: string): Promise<AppendixRow[]> {
  const rows = await trx.selectFrom('contract_appendices').selectAll().where('tenant_id', '=', tenantId).where('contract_code', '=', contractCode).orderBy('id', 'desc').execute();
  return rows.map((r) => toRow(r as unknown as Record<string, unknown>));
}

/** Giá trị mới đúng kiểu của trường (lỗi nói rõ trường nào). */
function chuanGiaTri(field: string, v: unknown): unknown {
  const f = APPENDIX_FIELDS[field];
  if (!f) throw Errors.validation(`Trường "${field}" không điều chỉnh bằng phụ lục được`);
  if (v === null || v === '') { if (f.kieu === 'text' || f.kieu === 'enum') return ''; if (f.kieu === 'terms' || f.kieu === 'codes') return []; if (f.kieu === 'pctMap') return {}; return null; }
  switch (f.kieu) {
    case 'terms': {
      if (!Array.isArray(v)) throw Errors.validation(`${f.label}: danh sách điều khoản`);
      return (v as { title?: unknown; content?: unknown }[]).map((t) => ({ title: String(t?.title ?? '').trim(), content: String(t?.content ?? '').trim() })).filter((t) => t.title || t.content);
    }
    case 'pctMap': {
      if (typeof v !== 'object' || Array.isArray(v)) throw Errors.validation(`${f.label}: bảng mã → %`);
      const out: Record<string, number> = {};
      for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
        const n = Number(x);
        if (!k.trim() || !Number.isFinite(n) || n <= 0) continue;
        if (n > (f.max ?? 100)) throw Errors.validation(`${f.label}: ${k} tối đa ${f.max ?? 100}%`);
        out[k.trim()] = n;
      }
      return out;
    }
    case 'codes': {
      if (!Array.isArray(v)) throw Errors.validation(`${f.label}: danh sách mã`);
      return [...new Set((v as unknown[]).map((x) => String(x).trim()).filter(Boolean))];
    }
    case 'date': if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw Errors.validation(`${f.label}: ngày dạng YYYY-MM-DD`); return v;
    case 'bool': return v === true || v === 'true';
    case 'text': { const t = String(v).trim(); if (f.max && t.length > f.max) throw Errors.validation(`${f.label}: tối đa ${f.max} ký tự`); return t; }
    case 'enum': if (!Object.keys(f.options ?? {}).includes(String(v))) throw Errors.validation(`${f.label}: giá trị không hợp lệ`); return String(v);
    default: {
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0) throw Errors.validation(`${f.label}: phải là số không âm`);
      if (f.max !== undefined && n > f.max) throw Errors.validation(`${f.label}: tối đa ${f.max}${field === 'penaltyPct' ? '% (Điều 301 Luật Thương mại)' : ''}`);
      return f.kieu === 'int' ? Math.round(n) : n;
    }
  }
}

async function hopDong(trx: Db, tenantId: string, code: string) {
  const c = await trx.selectFrom('dimensions').select(['extra', 'is_active', 'name', 'note']).where('tenant_id', '=', tenantId).where('kind', '=', 'contract').where('code', '=', code).executeTakeFirst();
  if (!c) throw Errors.notFound(`hợp đồng ${code}`);
  return { ...(c.extra as Record<string, unknown>), name: c.name ?? '', note: c.note ?? '' } as Record<string, unknown>;
}

/** Lập / sửa phụ lục nháp. Chỉ hợp đồng đang hiệu lực; giá trị cũ lấy theo hợp đồng lúc ghi. */
export async function saveAppendix(trx: Db, tenantId: string, actor: { id: string; name: string }, b: AppendixInput) {
  const x = await hopDong(trx, tenantId, b.contractCode);
  if ((x.status ?? 'active') !== 'active') throw Errors.validation(`Hợp đồng ${b.contractCode} không ở trạng thái Đang hiệu lực — chỉ lập phụ lục cho hợp đồng đã duyệt (nháp thì sửa thẳng hợp đồng)`);
  const seen = new Set<string>();
  const changes = b.changes.map((c) => {
    if (seen.has(c.field)) throw Errors.validation(`Trường "${APPENDIX_FIELDS[c.field]?.label ?? c.field}" ghi hai lần trong phụ lục`);
    seen.add(c.field);
    const moi = chuanGiaTri(c.field, c.value);
    const kieu = APPENDIX_FIELDS[c.field]!.kieu;
    const cu = x[c.field] ?? (kieu === 'bool' ? false : kieu === 'terms' || kieu === 'codes' ? [] : kieu === 'pctMap' ? {} : null);
    if (JSON.stringify(cu ?? null) === JSON.stringify(moi ?? null) || ((cu ?? '') === '' && (moi ?? '') === '')) throw Errors.validation(`${APPENDIX_FIELDS[c.field]!.label}: giá trị mới giống giá trị đang có`);
    return { field: c.field, label: APPENDIX_FIELDS[c.field]!.label, old: cu ?? null, new: moi };
  });
  if (seen.has('endDate') && typeof x.startDate === 'string') {
    const end = changes.find((c) => c.field === 'endDate')!.new as string | null;
    if (end && end < x.startDate) throw Errors.validation('Hiệu lực đến phải từ ngày hiệu lực từ trở đi');
  }
  const now = new Date().toISOString();
  if (b.id) {
    const cur = await trx.selectFrom('contract_appendices').select(['status', 'contract_code']).where('tenant_id', '=', tenantId).where('id', '=', b.id).executeTakeFirst();
    if (!cur || cur.contract_code !== b.contractCode) throw Errors.notFound(`phụ lục ${b.id}`);
    if (cur.status !== 'draft') throw Errors.conflict('Chỉ sửa phụ lục ở trạng thái Nháp');
    await trx.updateTable('contract_appendices').set({ kind: b.kind, effective_date: b.effectiveDate, changes: JSON.stringify(changes), reason: b.reason, updated_at: now })
      .where('tenant_id', '=', tenantId).where('id', '=', b.id).execute();
    return { id: b.id };
  }
  const n = await trx.selectFrom('contract_appendices').select((eb) => eb.fn.countAll<string>().as('n')).where('tenant_id', '=', tenantId).where('contract_code', '=', b.contractCode).executeTakeFirst();
  const no = `PL-${String(Number(n?.n ?? 0) + 1).padStart(2, '0')}`;
  const r = await trx.insertInto('contract_appendices').values({ tenant_id: tenantId, contract_code: b.contractCode, appendix_no: no, kind: b.kind, effective_date: b.effectiveDate,
    changes: JSON.stringify(changes), reason: b.reason, created_by: actor.id, created_by_name: actor.name }).returning('id').executeTakeFirstOrThrow();
  return { id: String(r.id), appendixNo: no };
}

export type AppendixTransition = 'submit' | 'approve' | 'reject' | 'cancel';
const TU: Record<AppendixTransition, string[]> = { submit: ['draft'], approve: ['pending'], reject: ['pending'], cancel: ['draft', 'pending'] };
const DEN: Record<AppendixTransition, string> = { submit: 'pending', approve: 'approved', reject: 'draft', cancel: 'cancelled' };
const NHAN: Record<string, string> = { draft: 'Nháp', pending: 'Chờ duyệt', approved: 'Đã duyệt', cancelled: 'Đã huỷ' };

/** Chuyển trạng thái phụ lục; Duyệt = áp thay đổi vào hợp đồng (+ lịch sử phụ lục ở extra.appendices). */
export async function transitionAppendix(trx: Db, tenantId: string, actor: { id: string; name: string; isOwner: boolean }, id: string, act: AppendixTransition, reason = '') {
  const a = await trx.selectFrom('contract_appendices').selectAll().where('tenant_id', '=', tenantId).where('id', '=', id).executeTakeFirst();
  if (!a) throw Errors.notFound(`phụ lục ${id}`);
  if (!TU[act].includes(a.status)) throw Errors.conflict(`Phụ lục ${a.appendix_no} đang ở trạng thái ${NHAN[a.status] ?? a.status} — không thực hiện được`);
  if ((act === 'reject' || act === 'cancel') && !reason.trim()) throw Errors.validation(act === 'reject' ? 'Nhập lý do từ chối' : 'Nhập lý do huỷ');
  if (act === 'approve' && !actor.isOwner && a.submitted_by_id === actor.id) throw Errors.validation('Không tự duyệt phụ lục mình gửi — nhờ người có quyền duyệt khác');
  const now = new Date().toISOString();
  if (act === 'approve') {
    const x = await hopDong(trx, tenantId, a.contract_code);
    if ((x.status ?? 'active') !== 'active') throw Errors.conflict(`Hợp đồng ${a.contract_code} không còn Đang hiệu lực — không áp phụ lục`);
    const changes = (Array.isArray(a.changes) ? a.changes : []) as AppendixRow['changes'];
    // Giá trị hợp đồng đã đổi kể từ lúc lập phụ lục → không áp đè (người lập lập lại phụ lục theo số mới).
    const rong = (f: string) => { const k = APPENDIX_FIELDS[f]?.kieu; return k === 'bool' ? false : k === 'terms' || k === 'codes' ? [] : k === 'pctMap' ? {} : null; };
    const lech = changes.filter((c) => JSON.stringify(x[c.field] ?? rong(c.field)) !== JSON.stringify(c.old ?? rong(c.field)));
    if (lech.length) throw Errors.conflict(`Hợp đồng đã đổi ${lech.map((c) => c.label).join(', ')} sau khi lập phụ lục — từ chối rồi lập lại phụ lục theo số hiện tại`);
    const next: Record<string, unknown> = { ...x };
    for (const c of changes) { if (c.new === null || c.new === '' || c.new === false || (Array.isArray(c.new) && !c.new.length) || (typeof c.new === 'object' && !Array.isArray(c.new) && !Object.keys(c.new).length)) delete next[c.field]; else next[c.field] = c.new; }
    const cot = Object.fromEntries(COT_RIENG.filter((f) => changes.some((c) => c.field === f)).map((f) => [f, String(next[f] ?? '')]));
    for (const f of COT_RIENG) delete next[f];
    const hist = Array.isArray(x.appendices) ? (x.appendices as unknown[]) : [];
    next.appendices = [...hist, { id, no: a.appendix_no, effectiveDate: String(a.effective_date).slice(0, 10), approvedAt: now, approvedBy: actor.name, fields: changes.map((c) => c.field) }];
    // [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6.1: mỗi phụ lục duyệt = một phiên bản hợp đồng mới; phiếu lưu phiên bản đã áp dụng (đóng góp)
    next.version = Number(x.version ?? 1) + 1;
    next.updatedAt = now; next.updatedBy = actor.name;
    await writeContractExtra(trx, tenantId, a.contract_code, next, cot);
  }
  const set = act === 'submit' ? { submitted_by: actor.name, submitted_by_id: actor.id, submitted_at: now, reject_reason: '' }
    : act === 'approve' ? { approved_by: actor.name, approved_at: now }
    : act === 'reject' ? { reject_reason: reason.trim() }
    : { cancel_reason: reason.trim() };
  await trx.updateTable('contract_appendices').set({ ...set, status: DEN[act], updated_at: now }).where('tenant_id', '=', tenantId).where('id', '=', id).execute();
  return { id, appendixNo: a.appendix_no, contractCode: a.contract_code, from: a.status, to: DEN[act] };
}
