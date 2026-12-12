// @bizcity-layer D modules/mua-hang
// [2026-12-11 02:00 PM Nguyễn Văn Thủy] HDKH — NHẬP HÀNG LOẠT HỢP ĐỒNG MUA từ Excel (trình nhập 4 bước TI14): mỗi dòng một hợp đồng, kiểm bằng đúng
// quy tắc ghi hợp đồng (saveContract) trong SAVEPOINT — kiểm thử thì huỷ, ghi thật chỉ giữ dòng đúng. Dòng mới mặc định Nháp (gửi duyệt sau);
// "Đang hiệu lực" chỉ người có quyền duyệt. Cập nhật: ô trống giữ nguyên giá trị đang có (đóng góp)
import { sql } from 'kysely';
import type { Db } from '../../db/client.js';
import { contractInput, listContracts, saveContract, type ContractRow } from './hop-dong.js';
import type { Ctx } from './analysis.js';

export const CONTRACT_IMPORT_KEYS = ['code', 'name', 'partnerCode', 'type', 'signedDate', 'startDate', 'endDate', 'value', 'valueMode', 'planMode',
  'paymentTermDays', 'autoRenew', 'renewNoticeDays', 'owner', 'signingUnit', 'status', 'note'] as const;
type Key = (typeof CONTRACT_IMPORT_KEYS)[number];
export type ContractImportRow = { row: number } & Partial<Record<Key, string>>;

const gon = (v?: string) => (v ?? '').replace(/\s+/g, ' ').trim();
const khongDau = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
/** Ngày: dd/mm/yyyy, d/m/yyyy, yyyy-mm-dd; số ngày Excel (serial). Sai → lỗi. */
function ngay(v: string): string | null | Error {
  if (!v) return null;
  let iso = '';
  const a = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v), b = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(v);
  if (a) iso = `${a[3]}-${a[2]!.padStart(2, '0')}-${a[1]!.padStart(2, '0')}`;
  else if (b) iso = `${b[1]}-${b[2]!.padStart(2, '0')}-${b[3]!.padStart(2, '0')}`;
  else if (/^\d{5}$/.test(v)) iso = new Date(Date.UTC(1899, 11, 30) + Number(v) * 86400000).toISOString().slice(0, 10);
  const t = iso ? new Date(`${iso}T00:00:00Z`) : null;
  return t && !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === iso ? iso : new Error(`ngày "${v}" không đúng (dd/mm/yyyy)`);
}
function so(v: string, nguyen = false): number | null | Error {
  if (!v) return null;
  const n = Number(v.replace(/\s/g, '').replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 && (!nguyen || Number.isInteger(n)) ? n : new Error(`"${v}" không phải số${nguyen ? ' nguyên' : ''} không âm`);
}
const CO = ['co', 'x', '1', 'true', 'yes'], KHONG = ['khong', '0', 'false', 'no'];

export async function importContracts(trx: Db, tenantId: string, actorName: string, ctx: Ctx, rows: ContractImportRow[], dryRun: boolean, mode: 'create' | 'update' | 'both', canApprove: boolean) {
  const hienCo = new Map((await listContracts(trx, tenantId, { types: ['*'], asOf: new Date().toISOString().slice(0, 10), docs: ctx.docs, policies: ctx.policies })).map((c) => [c.code, c]));
  const loai = await trx.selectFrom('dimensions').select(['code', 'name']).where('tenant_id', '=', tenantId).where('kind', '=', 'contract_type').execute();
  const partners = await trx.selectFrom('partners').select(['code', 'name', 'tax_code']).where('tenant_id', '=', tenantId).execute();
  const daGap = new Map<string, number>();
  const out: { row: number; code: string; action: 'create' | 'update' | 'error'; errors: string[]; values: Record<string, string | undefined>; before?: Record<string, string | undefined> }[] = [];
  let created = 0, updated = 0, failed = 0;
  for (const r of rows) {
    const code = gon(r.code);
    const errors: string[] = [];
    const cu = hienCo.get(code);
    const action: 'create' | 'update' = cu ? 'update' : 'create';
    if (!code) errors.push('Thiếu số hợp đồng');
    else if (daGap.has(code)) errors.push(`Số hợp đồng trùng dòng ${daGap.get(code)} trong tệp`);
    else daGap.set(code, r.row);
    if (action === 'create' && mode === 'update') errors.push(`Hợp đồng ${code} chưa có — cách nhập "Cập nhật" không thêm mới`);
    if (action === 'update' && mode === 'create') errors.push(`Hợp đồng ${code} đã có — cách nhập "Thêm mới" không ghi đè`);
    // Ghép: đối tác theo mã / MST / tên; loại theo mã / tên; chữ → giá trị.
    const v: Record<string, unknown> = {};
    const p = gon(r.partnerCode);
    if (p) {
      const hit = partners.filter((x) => x.code === p || (x.tax_code ?? '').trim() === p);
      const theoTen = hit.length ? hit : partners.filter((x) => khongDau(gon(x.name)) === khongDau(p));
      if (theoTen.length === 1) v.partnerCode = theoTen[0]!.code;
      else errors.push(theoTen.length ? `Có ${theoTen.length} đối tác tên "${p}" — ghi mã` : `Đối tác "${p}" không có trong danh mục`);
    }
    const t = gon(r.type);
    if (t) { const l = loai.find((x) => x.code === t || khongDau(x.name) === khongDau(t)); if (l) v.type = l.code; else errors.push(`Loại hợp đồng "${t}" không có trong Danh mục › Loại hợp đồng`); }
    for (const k of ['signedDate', 'startDate', 'endDate'] as const) { const d = ngay(gon(r[k])); if (d instanceof Error) errors.push(d.message); else if (d) v[k] = d; }
    for (const [k, nguyen] of [['value', false], ['paymentTermDays', true], ['renewNoticeDays', true]] as const) { const n = so(gon(r[k]), nguyen); if (n instanceof Error) errors.push(n.message); else if (n !== null) v[k] = n; }
    const vm = khongDau(gon(r.valueMode));
    if (vm) { if (/cung|cap/.test(vm)) v.valueMode = 'cap'; else if (/du kien|estimate/.test(vm)) v.valueMode = 'estimate'; else errors.push(`Kiểu giá trị "${r.valueMode}": ghi Dự kiến hoặc Hạn mức cứng`); }
    const pm = khongDau(gon(r.planMode));
    if (pm) { if (/quy|quarter/.test(pm)) v.planMode = 'quarter'; else if (/thang|month/.test(pm)) v.planMode = 'month'; else errors.push(`Kế hoạch giá trị "${r.planMode}": ghi Tháng hoặc Quý`); }
    const ar = khongDau(gon(r.autoRenew));
    if (ar) { if (CO.includes(ar)) v.autoRenew = true; else if (KHONG.includes(ar)) v.autoRenew = false; else errors.push(`Tự gia hạn "${r.autoRenew}": ghi Có hoặc Không`); }
    const st = khongDau(gon(r.status));
    if (st) { if (/hieu luc|active/.test(st)) v.status = 'active'; else if (/nhap|draft/.test(st)) v.status = 'draft'; else errors.push(`Trạng thái "${r.status}": ghi Nháp hoặc Đang hiệu lực`); }
    for (const k of ['name', 'owner', 'signingUnit', 'note'] as const) if (gon(r[k])) v[k] = gon(r[k]);
    // form hợp đồng bắt buộc ngày ký + hiệu lực từ — nhập Excel cùng quy tắc, không thì hợp đồng nhập vào không ghi lại được trên form
    if (!cu && !v.signedDate && !errors.some((e) => e.includes('ngày'))) errors.push('Thiếu ngày ký');
    if (!cu && !v.startDate && !errors.some((e) => e.includes('ngày'))) errors.push('Thiếu ngày hiệu lực từ');
    const values = Object.fromEntries(CONTRACT_IMPORT_KEYS.map((k) => [k, gon(r[k]) || undefined]));
    if (!errors.length) {
      const nen: Partial<ContractRow> = cu ?? { status: 'draft' } as Partial<ContractRow>;
      const parsed = contractInput.safeParse({ ...nen, ...v, status: v.status ?? (cu ? cu.status : 'draft') });
      if (!parsed.success) errors.push(...parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`));
      else {
        await sql`SAVEPOINT nhap_hd`.execute(trx);
        try {
          await saveContract(trx, tenantId, actorName, code, !cu, parsed.data, { canApprove });
          if (dryRun) await sql`ROLLBACK TO SAVEPOINT nhap_hd`.execute(trx); else await sql`RELEASE SAVEPOINT nhap_hd`.execute(trx);
        } catch (e) {
          await sql`ROLLBACK TO SAVEPOINT nhap_hd`.execute(trx);
          errors.push(e instanceof Error ? e.message : String(e));
        }
      }
    }
    const before = cu ? { code: cu.code, name: cu.name, partnerCode: cu.partnerCode, type: cu.type, startDate: cu.startDate ?? '', endDate: cu.endDate ?? '', value: cu.value === null ? '' : String(cu.value), status: cu.statusText } : undefined;
    if (errors.length) { failed++; out.push({ row: r.row, code, action: 'error', errors, values, before }); }
    else { if (action === 'create') created++; else updated++; out.push({ row: r.row, code, action, errors, values, before }); }
  }
  return { created, updated, failed, rows: out };
}
