// @bizcity-layer D modules/mua-hang
// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6.3 tài liệu 30: KIỂM SOÁT 3 MỨC + ĐIỀU KHOẢN HỢP ĐỒNG THEO NGÀY HIỆU LỰC (đóng góp)
/**
 * Quy tắc NỘI BỘ của phiếu mua theo hợp đồng có 3 mức (MH12, settings.purchase.controls): off · warn (kiểm tra mức cảnh báo + Validation Log) ·
 * block (lỗi chặn DUYỆT; phiếu vẫn lưu Nháp). Ràng buộc bắt buộc (quyền, NCC đúng hợp đồng, trạng thái / hiệu lực hợp đồng, kho, bút toán)
 * không nằm ở đây và không tắt được.
 * Điều khoản theo ngày: hợp đồng lưu bản mới nhất; điều khoản ở ngày D = lùi các phụ lục đã duyệt có hiệu lực SAU D (trả giá trị cũ).
 */
import { scopeBranches, type Check, type Policy } from '@bizcity/mua-hang-domain';
import type { Db } from '../../db/client.js';
import type { StoredDoc } from './store.js';
import { branchTree, ownerOf, scopeMatch } from './cay-don-vi.js';

export type ControlLevel = 'off' | 'warn' | 'block';
export const CONTROL_RULES = {
  'hd.thieu': { label: 'Chứng từ mua hàng ngoài hợp đồng', def: 'off' },
  'hd.chi-nhanh': { label: 'Chứng từ lập ngoài phạm vi áp dụng', def: 'warn' },
  'hd.dang-ky': { label: 'Đơn vị chưa đăng ký thực hiện hoặc ngoài thời hạn đăng ký', def: 'warn' },
  'gia.lech': { label: 'Đơn giá chênh lệch so với giá hợp đồng hoặc giá nhập gần nhất', def: 'warn' },
  'han-muc': { label: 'Vượt hạn mức', def: 'block' },
  'doi-tra': { label: 'Trả lại hàng vượt điều kiện đổi trả', def: 'warn' },
} as const satisfies Record<string, { label: string; def: ControlLevel }>;
export type ControlRule = keyof typeof CONTROL_RULES;
export const CONTROL_LEVELS: Record<ControlLevel, string> = { off: 'Không kiểm soát', warn: 'Cảnh báo', block: 'Chặn phê duyệt' };

/** Mức của từng quy tắc; cài đặt cũ requireContract = true → hd.thieu Chặn. */
export function controlsOf(p: Record<string, unknown>): Record<ControlRule, ControlLevel> {
  const raw = (p.controls ?? {}) as Partial<Record<string, string>>;
  const out = {} as Record<ControlRule, ControlLevel>;
  for (const [k, r] of Object.entries(CONTROL_RULES) as [ControlRule, { def: ControlLevel }][]) {
    const v = raw[k];
    out[k] = v === 'off' || v === 'warn' || v === 'block' ? v : k === 'hd.thieu' && p.requireContract ? 'block' : r.def;
  }
  return out;
}

const iso = (v: unknown) => (v ? String(v).slice(0, 10) : null);
const dmy = (d: string) => d.split('-').reverse().join('/');

/** Điều khoản hợp đồng ở ngày `date` + phiên bản (1 + số phụ lục đã duyệt có hiệu lực ≤ date). */
export async function contractTermsAt(trx: Db, tenantId: string, code: string, date: string, extra?: Record<string, unknown>) {
  const x = extra ?? ((await trx.selectFrom('dimensions').select('extra').where('tenant_id', '=', tenantId).where('kind', '=', 'contract').where('code', '=', code).executeTakeFirst())?.extra as Record<string, unknown> | undefined) ?? {};
  const pls = await trx.selectFrom('contract_appendices').select(['effective_date', 'changes', 'approved_at', 'id']).where('tenant_id', '=', tenantId)
    .where('contract_code', '=', code).where('status', '=', 'approved').orderBy('approved_at', 'desc').orderBy('id', 'desc').execute();
  const terms: Record<string, unknown> = { ...x };
  let sau = 0;
  for (const p of pls) {
    if (String(p.effective_date).slice(0, 10) <= date) continue;
    sau++;
    for (const c of (Array.isArray(p.changes) ? p.changes : []) as { field: string; old: unknown }[]) {
      if (c.old === null || c.old === undefined || c.old === '') delete terms[c.field]; else terms[c.field] = c.old;
    }
  }
  return { terms, version: 1 + pls.length - sau, appendicesAfter: sau };
}

/** Vi phạm phạm vi (chi nhánh, đăng ký áp dụng) của phiếu theo hợp đồng — trả danh sách, không ném lỗi. */
export async function contractScopeIssues(trx: Db, tenantId: string, doc: { contractCode?: string; docDate: string; branchCode: string; workBranchCode?: string; deliveryBranch?: string; receiveBranches?: string[]; kind: string; refIds?: string[] }, terms: Record<string, unknown>, obligation: boolean) {
  const out: { rule: ControlRule; text: string }[] = [];
  if (!doc.contractCode) return out;
  // [2026-12-07 Nguyễn Văn Thủy] MH-NHAN — phạm vi hợp đồng xét theo CHI NHÁNH NHẬN HÀNG thật của phiếu (đơn: chi nhánh nhận ở đầu đơn; phiếu nhập: chi nhánh
  // nhập kho), không theo chi nhánh đang làm việc của người lập (đóng góp)
  const cn = (doc.kind === 'order' ? doc.deliveryBranch || doc.receiveBranches?.[0] : undefined) || doc.branchCode;
  const d = doc.docDate.slice(0, 10);
  const dsCn = Array.isArray(terms.branchCodes) ? (terms.branchCodes as string[]) : [];
  const cay = await branchTree(trx, tenantId);
  if (scopeMatch(cay, dsCn, cn) === null) out.push({ rule: 'hd.chi-nhanh', text: `Hợp đồng ${doc.contractCode} chỉ áp dụng cho ${dsCn.join(', ')} — chi nhánh ${cn} ngoài phạm vi` });
  const dk = await trx.selectFrom('contract_applications').select(['branch_code', 'valid_from', 'valid_to']).where('tenant_id', '=', tenantId).where('contract_code', '=', doc.contractCode).where('status', '=', 'approved').execute();
  if (dk.length) {
    const cua = ownerOf(cay, dk, cn)?.app;
    if (!cua) out.push({ rule: 'hd.dang-ky', text: `Chi nhánh ${cn} chưa đăng ký áp dụng hợp đồng ${doc.contractCode} (hoặc chưa được duyệt) — đăng ký ở bước Đăng ký áp dụng của hợp đồng` });
    else {
      const tu = iso(cua.valid_from), den = iso(cua.valid_to);
      if ((tu && d < tu) || (den && d > den && !obligation)) out.push({ rule: 'hd.dang-ky', text: `Chi nhánh ${cn} áp dụng hợp đồng ${doc.contractCode} từ ${tu ? dmy(tu) : '…'} đến ${den ? dmy(den) : '…'} — ngày phiếu ${dmy(d)} ngoài khoảng này` });
    }
  }
  return out;
}

// [2026-11-29 11:30 PM Nguyễn Văn Thủy] HD — GĐ10 tài liệu 30: giao dịch NỘI BỘ (chi nhánh / đơn vị cùng công ty) không cần hợp đồng — không báo thiếu, không rà (đóng góp)
const mstGoc = (x?: string | null) => (x ?? '').replace(/\s/g, '').match(/^(\d{10})/)?.[1] ?? '';
/** NCC nội bộ: loại Nội bộ (kind / also_kinds) hoặc MST cùng 10 số gốc với công ty (chi nhánh 0106…-001). */
export async function internalPartners(trx: Db, tenantId: string, codes: string[]): Promise<Set<string>> {
  const ds = [...new Set(codes.filter(Boolean))];
  if (!ds.length) return new Set();
  const goc = mstGoc((await trx.selectFrom('tenants').select('tax_code').where('id', '=', tenantId).executeTakeFirst())?.tax_code);
  const ps = await trx.selectFrom('partners').select(['code', 'kind', 'also_kinds', 'tax_code']).where('tenant_id', '=', tenantId).where('code', 'in', ds).execute();
  return new Set(ps.filter((p) => p.kind === 'internal' || (p.also_kinds ?? []).includes('internal') || (goc !== '' && mstGoc(p.tax_code) === goc)).map((p) => p.code));
}

// [2026-11-30 01:00 AM Nguyễn Văn Thủy] HD — GĐ11 "khai là dùng": Hạn thanh toán (ngày) của ĐĂNG KÝ ĐƠN VỊ đã duyệt thành điều khoản thanh toán riêng của
// chi nhánh đó trong hợp đồng (cùng cách tính / ngày như điều khoản của hợp đồng, chỉ đổi số ngày) — tính hạn, chốt phiếu, báo quá hạn đều theo (đóng góp)
export async function withApplicationTerms(trx: Db, tenantId: string, goc: Policy[]): Promise<Policy[]> {
  const cay = await branchTree(trx, tenantId);
  // GĐ14 tài liệu 31 §2.3: chính sách của hợp đồng ghi đơn vị cấp trên áp cho cả đơn vị con (scopeOrigin giữ danh sách đơn vị đã khai).
  const policies = goc.map((p) => {
    const ds = p.scope.contractCode ? scopeBranches(p.scope) : [];
    if (!ds.length) return p;
    const all = [...new Set(ds.flatMap((b) => cay.down(b)))];
    return all.length === ds.length ? p : ({ ...p, scope: { ...p.scope, branchCode: undefined, branchCodes: all }, scopeOrigin: ds } as Policy);
  });
  const tatCa = await trx.selectFrom('contract_applications').select(['id', 'contract_code', 'branch_code', 'payment_term_days', 'valid_from', 'valid_to']).where('tenant_id', '=', tenantId)
    .where('status', '=', 'approved').execute();
  const rows = tatCa.filter((r) => r.payment_term_days !== null);
  if (!rows.length) return policies;
  const codes = [...new Set(rows.map((r) => r.contract_code))];
  const ncc = new Map((await trx.selectFrom('dimensions').select(['code', 'extra']).where('tenant_id', '=', tenantId).where('kind', '=', 'contract').where('code', 'in', codes).execute())
    .map((d) => [d.code, String(((d.extra ?? {}) as Record<string, unknown>).partnerCode ?? '')]));
  const them: Policy[] = [];
  // Đơn vị con chưa có đăng ký riêng thừa hưởng điều khoản của đăng ký cấp trên (tài liệu 31 §2.3).
  const nhanh = (r: (typeof rows)[number]) => { const cung = tatCa.filter((x) => x.contract_code === r.contract_code); return cay.down(r.branch_code).filter((b) => ownerOf(cay, cung, b)?.app.id === r.id); };
  for (const r of rows) {
    const days = Number(r.payment_term_days);
    const partnerCode = ncc.get(r.contract_code);
    if (!(days > 0) || !partnerCode) continue;
    const goc = policies.find((p) => p.kind === 'payment_term' && p.isActive && p.scope.contractCode === r.contract_code)?.rule as Record<string, unknown> | undefined;
    const basis = goc && ['receipt_date', 'invoice_date', 'order_date'].includes(String(goc.basis)) ? goc.basis : 'receipt_date';
    them.push({ id: `dk-${r.id}`, code: `DK-TT-${r.contract_code}-${r.branch_code}`, kind: 'payment_term', name: `Hạn thanh toán ${days} ngày — ${r.branch_code} (đăng ký áp dụng hợp đồng ${r.contract_code})`,
      scope: { partnerCode, contractCode: r.contract_code, branchCodes: nhanh(r) }, isActive: true, priority: 1000,
      validFrom: iso(r.valid_from) || undefined, validTo: iso(r.valid_to) || undefined, rule: { ...(goc ?? { workingDays: false }), basis, days, monthDay: undefined } } as Policy);
  }
  return them.length ? [...policies, ...them] : policies;
}

const CODE: Record<ControlRule, string> = { 'hd.thieu': 'hd_missing', 'hd.chi-nhanh': 'hd_branch', 'hd.dang-ky': 'hd_application', 'gia.lech': 'price', 'han-muc': 'credit', 'doi-tra': 'return_ratio' };
const MUC = (lv: ControlLevel): Pick<Check, 'level' | 'blocking'> => (lv === 'block' ? { level: 'error', blocking: true } : { level: 'warn', blocking: false });

/** Kiểm tra của các quy tắc kiểm soát + áp mức cho kiểm tra có sẵn (lệch giá, vượt hạn mức). */
export function applyControls(checks: Check[], ctl: Record<ControlRule, ControlLevel>, issues: { rule: ControlRule; text: string }[]): Check[] {
  let out = checks;
  // Lệch giá: Không kiểm → bỏ; Cảnh báo → như cũ (đỏ khi lệch gấp đôi, không chặn); Chặn → chặn duyệt.
  const gia = ctl['gia.lech'];
  if (gia === 'off') out = out.filter((c) => c.code !== 'price_fixed' && c.code !== 'price_last');
  else if (gia === 'block') out = out.map((c) => (c.code === 'price_fixed' || c.code === 'price_last' ? { ...c, level: 'error' as const, blocking: true } : c));
  // Vượt hạn mức: Chặn → như cũ (duyệt ngoại lệ); Cảnh báo → không chặn; Không kiểm → bỏ.
  const hm = ctl['han-muc'];
  if (hm === 'off') out = out.filter((c) => c.code !== 'credit_exceeded' && c.code !== 'credit_near');
  else if (hm === 'warn') out = out.map((c) => (c.code === 'credit_exceeded' ? { ...c, level: 'warn' as const, blocking: false } : c));
  for (const i of issues) {
    const lv = ctl[i.rule];
    if (lv !== 'off') out.push({ ...MUC(lv), code: CODE[i.rule], text: `${i.text}${lv === 'block' ? '' : ' (cảnh báo — quy tắc kiểm soát ở Cài đặt mua hàng)'}` });
  }
  return out;
}

/** Mã kiểm tra thuộc quy tắc kiểm soát — ghi Validation Log khi lưu phiếu. */
export const CONTROL_CHECK_CODES = new Set(['hd_missing', 'hd_branch', 'hd_application', 'return_ratio', 'price_fixed', 'price_last', 'credit_exceeded']);

// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6.3 tài liệu 30: RÀ SOÁT TRƯỚC CHUYỂN ĐỔI — phiếu mua (chưa huỷ) trong kỳ vi phạm từng quy tắc kiểm soát,
// kèm nguyên nhân; chỉ đọc, không sửa dữ liệu lịch sử. Phạm vi / đăng ký tính lại từ dữ liệu hiện tại; lệch giá, vượt hạn mức, đổi trả lấy từ
// kiểm tra đã lưu trên phiếu (lần ghi gần nhất) (đóng góp)
export async function contractAudit(trx: Db, tenantId: string, docs: StoredDoc[], ctl: Record<ControlRule, ControlLevel>, f: { from: string; to: string; partnerCode?: string; branchCodes?: string[] }) {
  const tatCa = docs.filter((d) => d.status !== 'cancelled' && d.partnerCode && d.kind !== 'gift_out' && d.docDate >= f.from && d.docDate <= f.to
    && (!f.partnerCode || d.partnerCode === f.partnerCode) && (!f.branchCodes?.length || f.branchCodes.includes(d.workBranchCode ?? d.branchCode)));
  const noiBo = await internalPartners(trx, tenantId, tatCa.map((d) => d.partnerCode));
  const ds = tatCa.filter((d) => !noiBo.has(d.partnerCode));
  const codes = [...new Set(ds.map((d) => d.contractCode).filter((c): c is string => Boolean(c)))];
  const hd = new Map((codes.length ? await trx.selectFrom('dimensions').select(['code', 'extra']).where('tenant_id', '=', tenantId).where('kind', '=', 'contract').where('code', 'in', codes).execute() : [])
    .map((r) => [r.code, (r.extra ?? {}) as Record<string, unknown>]));
  const dk = codes.length ? await trx.selectFrom('contract_applications').select(['contract_code', 'branch_code', 'valid_from', 'valid_to']).where('tenant_id', '=', tenantId)
    .where('contract_code', 'in', codes).where('status', '=', 'approved').execute() : [];
  const cay = await branchTree(trx, tenantId);
  const rows: { rule: ControlRule; id: string; docNo: string; kind: string; docDate: string; branchCode: string; partnerCode: string; contractCode: string; status: string; total: number; reason: string }[] = [];
  const add = (rule: ControlRule, d: StoredDoc, reason: string) => rows.push({ rule, id: d.id, docNo: d.docNo, kind: d.kind, docDate: d.docDate, branchCode: d.workBranchCode ?? d.branchCode, partnerCode: d.partnerCode, contractCode: d.contractCode ?? '', status: d.status, total: d.totals?.total ?? 0, reason });
  const CODE_RULE: Record<string, ControlRule> = { price_fixed: 'gia.lech', price_last: 'gia.lech', credit_exceeded: 'han-muc', return_ratio: 'doi-tra' };
  for (const d of ds) {
    if (!d.contractCode) add('hd.thieu', d, 'Không có hợp đồng');
    else {
      const x = hd.get(d.contractCode);
      if (!x) add('hd.thieu', d, `Hợp đồng ${d.contractCode} không còn trong danh mục`);
      else {
        const cn = d.workBranchCode ?? d.branchCode;
        const dsCn = Array.isArray(x.branchCodes) ? (x.branchCodes as string[]) : [];
        if (scopeMatch(cay, dsCn, cn) === null) add('hd.chi-nhanh', d, `Hợp đồng chỉ áp dụng ${dsCn.join(', ')}, phiếu ở ${cn}`);
        const cua = dk.filter((r) => r.contract_code === d.contractCode);
        if (cua.length) {
          const r = ownerOf(cay, cua, cn)?.app;
          const tu = iso(r?.valid_from), den = iso(r?.valid_to);
          if (!r) add('hd.dang-ky', d, `${cn} chưa đăng ký áp dụng (hợp đồng có ${cua.length} đơn vị đăng ký)`);
          else if ((tu && d.docDate < tu) || (den && d.docDate > den)) add('hd.dang-ky', d, `Ngày phiếu ngoài thời gian đăng ký ${tu ? dmy(tu) : '…'} → ${den ? dmy(den) : '…'}`);
        }
      }
    }
    const seen = new Set<ControlRule>();
    for (const c of d.checks ?? []) {
      const rule = CODE_RULE[c.code];
      if (rule && !seen.has(rule) && c.level !== 'info') { seen.add(rule); add(rule, d, c.text); }
    }
  }
  const rules = (Object.entries(CONTROL_RULES) as [ControlRule, { label: string }][]).map(([rule, r]) => ({ rule, label: r.label, level: ctl[rule], count: rows.filter((x) => x.rule === rule).length }));
  // GĐ10 chuẩn hoá: phiếu thiếu hợp đồng gom theo NCC + hợp đồng NCC đang có (lập hợp đồng / hồ sơ mua lẻ cho phiếu MỚI; phiếu cũ giữ nguyên)
  const thieu = rows.filter((x) => x.rule === 'hd.thieu');
  const nccs = [...new Set(thieu.map((x) => x.partnerCode))];
  const tenNcc = new Map((nccs.length ? await trx.selectFrom('partners').select(['code', 'name']).where('tenant_id', '=', tenantId).where('code', 'in', nccs).execute() : []).map((p) => [p.code, p.name]));
  const hdNcc = nccs.length ? (await trx.selectFrom('dimensions').select(['code', 'extra']).where('tenant_id', '=', tenantId).where('kind', '=', 'contract').execute())
    .map((r) => ({ code: r.code, x: (r.extra ?? {}) as Record<string, unknown> })).filter((r) => nccs.includes(String(r.x.partnerCode ?? '')) && r.x.status !== 'cancelled') : [];
  const byPartner = nccs.map((p) => {
    const cua = thieu.filter((x) => x.partnerCode === p);
    return { partnerCode: p, partnerName: tenNcc.get(p) ?? '', docs: cua.length, total: cua.reduce((t, x) => t + x.total, 0), from: cua.reduce((m, x) => (x.docDate < m ? x.docDate : m), cua[0]!.docDate), to: cua.reduce((m, x) => (x.docDate > m ? x.docDate : m), cua[0]!.docDate),
      contracts: hdNcc.filter((h) => h.x.partnerCode === p).map((h) => ({ code: h.code, type: String(h.x.type ?? ''), status: String(h.x.status ?? '') })) };
  }).sort((a, b) => b.total - a.total);
  return { rules, rows, total: ds.length, internal: tatCa.length - ds.length, byPartner };
}
