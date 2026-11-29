// @bizcity-layer D modules/mua-hang
// [2026-11-30 01:30 AM Nguyễn Văn Thủy] HD — GĐ12 tài liệu 30: HAI LUỒNG HO / CHI NHÁNH — chi nhánh xem các hợp đồng HO đã duyệt áp cho mình,
// đăng ký, khai chính sách thực tế; tận dụng chính sách chi nhánh khác đã khai (áp chung / sao chép riêng). Chỉ trả số liệu của chi nhánh được hỏi (đóng góp)
/**
 * branchContracts(branchCode): hợp đồng mua ĐANG HIỆU LỰC có chi nhánh trong phạm vi (danh sách chi nhánh trống = mọi chi nhánh), kèm:
 *  - đăng ký của chính chi nhánh (không trả đăng ký / hạn mức của chi nhánh khác);
 *  - số thực hiện của chi nhánh trong năm (đã nhận, còn nợ);
 *  - chính sách của hợp đồng chia 3 nhóm: chung (mọi chi nhánh) · của tôi · chi nhánh khác đã khai (chỉ nội dung, bỏ hạn mức / hạn thanh toán).
 * shareBranchPolicy: chi nhánh dùng lại chính sách chi nhánh khác — "join" thêm mình vào phạm vi (một bản, sửa một nơi), "copy" sao thành bản riêng.
 */
import { CONTRACT_TYPE_DEFAULTS } from '@ketoan/contracts';
import { scopeBranches, type Policy } from '@bizcity/mua-hang-domain';
import type { Db } from '../../db/client.js';
import { Errors } from '../../core/errors.js';
import type { Ctx } from './analysis.js';
import { purchaseContractTypes } from './hop-dong.js';
import { contractExecutionByUnit } from './reports.js';
import { branchTree, ownerOf, scopeMatch } from './cay-don-vi.js';
import { listPolicies, policyInputSchema, savePolicy } from './store.js';

const CONG_NO = new Set(['credit_limit', 'payment_term']);
const iso = (v: unknown) => (v ? (v instanceof Date ? v.toISOString() : String(v)).slice(0, 10) : null);
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export async function branchContracts(trx: Db, tenantId: string, ctx: Ctx, branchCode: string, asOf: string) {
  const types = await purchaseContractTypes(trx, tenantId);
  const cay = await branchTree(trx, tenantId);
  // GĐ14 tài liệu 31 §2.3: phạm vi ghi đơn vị cấp trên thì đơn vị con thuộc phạm vi (scopeVia = đơn vị ghi trong phạm vi).
  const rows = (await trx.selectFrom('dimensions').select(['code', 'name', 'extra']).where('tenant_id', '=', tenantId).where('kind', '=', 'contract').execute())
    .map((r) => { const x = (r.extra ?? {}) as Record<string, unknown>; return { code: r.code, name: r.name, x, via: scopeMatch(cay, Array.isArray(x.branchCodes) ? (x.branchCodes as string[]) : [], branchCode) }; })
    .filter((r) => types.all.includes(String(r.x.type ?? '')) && r.x.status === 'active' && (!r.x.endDate || String(r.x.endDate).slice(0, 10) >= asOf) && r.via !== null);
  if (!rows.length) return [];
  const codes = rows.map((r) => r.code);
  const dong = cay.up(branchCode);
  const dks = await trx.selectFrom('contract_applications').selectAll().where('tenant_id', '=', tenantId).where('branch_code', 'in', dong)
    .where('contract_code', 'in', codes).where('status', '<>', 'cancelled').execute();
  const gia = new Map((await trx.selectFrom('supplier_products').select((eb) => ['contract_code', eb.fn.countAll<string>().as('n'), eb.fn.count<string>('sku').distinct().as('m')]).where('tenant_id', '=', tenantId)
    .where('contract_code', 'in', codes).where('is_active', '=', true).groupBy('contract_code').execute()).map((g) => [String(g.contract_code), { rows: Number(g.n), skus: Number(g.m) }]));
  const so = (await contractExecutionByUnit(trx, tenantId, ctx, { from: `${asOf.slice(0, 4)}-01-01`, to: asOf, branchCodes: [branchCode] } as never)).filter((u) => u.branchCode === branchCode);
  const ncc = [...new Set(rows.map((r) => String(r.x.partnerCode ?? '')).filter(Boolean))];
  const ten = new Map((ncc.length ? await trx.selectFrom('partners').select(['code', 'name']).where('tenant_id', '=', tenantId).where('code', 'in', ncc).execute() : []).map((p) => [p.code, p.name]));
  const loai = new Map((await trx.selectFrom('dimensions').select(['code', 'extra']).where('tenant_id', '=', tenantId).where('kind', '=', 'contract_type').execute()).map((t) => [t.code, (t.extra ?? {}) as { hasApplications?: boolean }]));
  const coDangKy = (type: string) => loai.get(type)?.hasApplications ?? CONTRACT_TYPE_DEFAULTS.find((t) => t.code === type)?.flags.hasApplications ?? false;
  const dongCs = (p: Policy) => ({ id: p.id, code: p.code, name: p.name, kind: p.kind, rule: p.rule, scope: p.scope, validFrom: p.validFrom, validTo: p.validTo, isActive: p.isActive });
  const dto = (dk: (typeof dks)[number]) => ({ id: String(dk.id), status: dk.status, allocatedValue: num(dk.allocated_value), creditLimit: num(dk.credit_limit), purchaseLimit: num(dk.purchase_limit), purchasePeriod: String(dk.purchase_period ?? 'month'),
    orderLimit: num(dk.order_limit), paymentTermDays: num(dk.payment_term_days), validFrom: iso(dk.valid_from), validTo: iso(dk.valid_to), policyCodes: Array.isArray(dk.policy_codes) ? (dk.policy_codes as string[]) : [], note: String(dk.note ?? ''),
    rejectReason: String((dk as { reject_reason?: string }).reject_reason ?? '') });
  return rows.map((r) => {
    const dk = dks.find((d) => d.contract_code === r.code && d.branch_code === branchCode);
    // Chưa có đăng ký riêng: thừa hưởng đăng ký ĐÃ DUYỆT của cấp trên gần nhất.
    const cha = dk ? null : ownerOf(cay, dks.filter((d) => d.contract_code === r.code && d.status === 'approved' && d.branch_code !== branchCode), branchCode);
    const u = so.find((x) => x.code === r.code);
    const cs = ctx.policies.filter((p) => p.scope.contractCode === r.code && p.isActive && !String(p.id).startsWith('dk-'));
    const goc = (p: Policy) => ((p as Policy & { scopeOrigin?: string[] }).scopeOrigin ?? scopeBranches(p.scope));
    const x = r.x;
    return {
      code: r.code, name: r.name, type: String(x.type ?? ''), partnerCode: String(x.partnerCode ?? ''), partnerName: ten.get(String(x.partnerCode ?? '')) ?? '',
      startDate: iso(x.startDate), endDate: iso(x.endDate), needsRegistration: coDangKy(String(x.type ?? '')),
      scopeVia: r.via && r.via !== branchCode ? { code: r.via, name: cay.name(r.via) } : null, scopeAll: r.via === '',
      brandCount: Array.isArray(x.brandCodes) ? (x.brandCodes as unknown[]).length : 0, skuCount: Array.isArray(x.skus) ? (x.skus as unknown[]).length : 0,
      priceRows: gia.get(r.code)?.rows ?? 0, priceSkus: gia.get(r.code)?.skus ?? 0, policyCount: cs.length,
      application: dk ? dto(dk) : null,
      inherited: cha ? { ...dto(cha.app), branchCode: cha.owner, branchName: cay.name(cha.owner) } : null,
      received: u?.received ?? 0, debt: u?.debt ?? 0,
      policies: {
        chung: cs.filter((p) => !goc(p).length).map(dongCs),
        capTren: cs.filter((p) => goc(p).length && !goc(p).includes(branchCode) && dong.some((b) => goc(p).includes(b))).map((p) => ({ ...dongCs(p), branches: goc(p) })),
        cuaToi: cs.filter((p) => goc(p).includes(branchCode)).map(dongCs),
        khac: cs.filter((p) => goc(p).length && !dong.some((b) => goc(p).includes(b)) && !CONG_NO.has(p.kind)).map((p) => ({ ...dongCs(p), branches: goc(p) })),
      },
    };
  });
}

export async function shareBranchPolicy(trx: Db, tenantId: string, actor: string, id: string, branchCode: string, mode: 'join' | 'copy') {
  const all = await listPolicies(trx, tenantId);
  const p = all.find((x) => x.id === id);
  if (!p) throw Errors.notFound(`chính sách ${id}`);
  if (CONG_NO.has(p.kind)) throw Errors.validation('Hạn mức công nợ / hạn thanh toán là của từng chi nhánh — khai ở đăng ký áp dụng, không dùng lại của chi nhánh khác');
  const cn = scopeBranches(p.scope);
  if (!cn.length) throw Errors.validation(`Chính sách ${p.code} đã áp cho mọi chi nhánh`);
  if (cn.includes(branchCode)) throw Errors.validation(`Chính sách ${p.code} đã áp cho ${branchCode}`);
  const goc = { code: p.code, kind: p.kind, name: p.name, rule: p.rule, isActive: true, validFrom: p.validFrom ?? null, validTo: p.validTo ?? null, priority: p.priority ?? 0, programKind: (p as Policy & { programKind?: string | null }).programKind ?? null };
  if (mode === 'join') {
    await savePolicy(trx, tenantId, actor, policyInputSchema.parse({ ...goc, scope: { ...p.scope, branchCode: undefined, branchCodes: [...cn, branchCode] } }), p.id, false, { reason: `${branchCode} áp chung chính sách` });
    return { code: p.code, mode };
  }
  const used = new Set(all.map((x) => x.code));
  let code = `${p.code}-${branchCode}`.slice(0, 60);
  for (let n = 2; used.has(code); n++) code = `${p.code}-${branchCode}-${n}`.slice(0, 60);
  await savePolicy(trx, tenantId, actor, policyInputSchema.parse({ ...goc, code, name: `${p.name} (${branchCode})`, scope: { ...p.scope, branchCode: undefined, branchCodes: [branchCode] } }));
  return { code, mode };
}
