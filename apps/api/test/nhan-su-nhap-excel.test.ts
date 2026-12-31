/**
 * PHASE-044 — nhập Excel nhân sự: hồ sơ nhân viên, người phụ thuộc, hợp đồng lao động, ngày công. Trên CSDL test, dữ liệu giả
 * (chi nhánh CN01 vùng I, mã NVX..., kỳ 2026-12). Kiểm: chạy thử không ghi gì; mỗi dòng một savepoint (dòng sai không chặn dòng đúng);
 * cùng luật với form (DM04, lương tối thiểu, ngày ngoài bảng công); trùng khoá trong tệp; cập nhật chỉ đè ô có giá trị.
 */
// [2026-12-16 10:27 PM khanhtd] PHASE-044 — nhập Excel: test tích hợp 4 action nhập trên CSDL test (đóng góp)
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { sql } from 'kysely';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { setupTenant, type TestCtx } from './helpers.js';

const DIR = fileURLToPath(new URL('../../../modules/nhan-su/', import.meta.url));
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.dimensions', 'bizcity_read.partners'];
const M = '/api/v1/m/nhan-su';

type Res = { statusCode: number; body: string; json: () => { data: Record<string, unknown> } };
type Dong = { row: number; key: string; action: 'create' | 'update' | 'error'; errors: string[] };
type KetQua = { created: number; updated: number; failed: number; rows: Dong[] };

describe.skipIf(!HAS)('PHASE-044 — nhập Excel nhân sự', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let k = 0;
  const req = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}),
    headers: { authorization: `Bearer ${ctx.token}`, ...(method === 'GET' ? {} : { 'idempotency-key': `nhan-su-nhap-${++k}-${Date.now()}` }) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data as Record<string, any>; };
  const nhap = async (url: string, body: Record<string, unknown>) => ok(await req('POST', `${M}${url}`, body)) as KetQua;
  const tomTat = (o: KetQua) => o.rows.map((r) => [r.row, r.action]);
  const dm04 = async (code: string) => expect((await req('PUT', `/api/v1/dimensions/employee/${code}`, { name: `Nhân viên ${code}` })).statusCode).toBeLessThan(300);
  const hoSo = async (code: string) => (ok(await req('GET', `${M}/nhan-vien?q=${code}&active=all`)).items as any[]).find((x) => x.code === code);

  beforeAll(async () => {
    ctx = await setupTenant();
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-nhap', trx as never); });
    app = await buildApp();
  });

  const nv = (row: number, code: string, over: Record<string, string> = {}) =>
    ({ row, code, fullName: `Nhân viên ${code}`, branchCode: 'CN01', hireDate: '01/11/2026', wageRegion: 'I', status: 'Chính thức', ...over });

  it('hồ sơ — chạy thử: kiểm bằng hàm lưu thật, không ghi; mã chưa có ở DM04 qua được khi người nhập có quyền danh mục', async () => {
    const o = await nhap('/nhap/nhan-vien', { dryRun: true, mode: 'both', rows: [
      nv(2, 'NVX01'), nv(3, 'NVX02', { hireDate: '31/02/2026' }), nv(4, 'NVX01'), nv(5, 'NVX03', { idNumber: '123' }), nv(6, 'NVX04', { costGroup: 'Bán hàng', unionMember: 'x' }),
    ] });
    expect(tomTat(o)).toEqual([[2, 'create'], [3, 'error'], [4, 'error'], [5, 'error'], [6, 'create']]);
    expect(o.rows[1]!.errors[0]).toContain('Ngày vào làm');
    expect(o.rows[2]!.errors).toEqual(['Trùng với dòng 2 trong tệp']);
    expect(o.rows[3]!.errors[0]).toContain('CCCD');
    expect(await hoSo('NVX01')).toBeUndefined();
  });

  it('hồ sơ — ghi thật: dòng chưa có ở DM04 bị chặn, dòng khác vẫn ghi', async () => {
    await dm04('NVX01');
    const o = await nhap('/nhap/nhan-vien', { dryRun: false, mode: 'both', rows: [nv(2, 'NVX01', { idNumber: '001200000101' }), nv(3, 'NVX09')] });
    expect(tomTat(o)).toEqual([[2, 'create'], [3, 'error']]);
    expect(o.rows[1]!.errors[0]).toContain('DM04');
    const e = await hoSo('NVX01');
    expect([e.fullName, e.status, e.hireDate, e.wageRegion]).toEqual(['Nhân viên NVX01', 'official', '2026-11-01', 1]);
  });

  it('hồ sơ — cập nhật: chỉ ô có giá trị đè lên, giữ ô trống; chế độ Thêm mới từ chối mã đã có', async () => {
    const o = await nhap('/nhap/nhan-vien', { dryRun: false, mode: 'update', rows: [{ row: 2, code: 'NVX01', note: 'Cập nhật từ Excel', wageRegion: '2' }] });
    expect(tomTat(o)).toEqual([[2, 'update']]);
    const e = ok(await req('GET', `${M}/nhan-vien/${(await hoSo('NVX01')).id}`));
    expect([e.fullName, e.note, e.wageRegion, e.idNumber]).toEqual(['Nhân viên NVX01', 'Cập nhật từ Excel', 2, '001200000101']);
    const c = await nhap('/nhap/nhan-vien', { dryRun: true, mode: 'create', rows: [nv(2, 'NVX01')] });
    expect(c.rows[0]!.errors[0]).toContain('Đã có hồ sơ');
  });

  // [2026-12-21 10:36 AM khanhtd] PHASE-044 — G04 / G21: cột ngày sinh, chức danh; cập nhật từ Excel giữ loại hồ sơ cộng tác viên (đóng góp)
  it('hồ sơ — ngày sinh, chức danh từ tệp; cập nhật hồ sơ cộng tác viên không đổi thành nhân viên', async () => {
    await dm04('NVX03');
    ok(await req('POST', `${M}/nhan-vien`, { code: 'NVX03', fullName: 'Cộng tác viên X03', branchCode: 'CN01', hireDate: '2026-11-01', wageRegion: 1, status: 'official', kind: 'contractor', dependents: [] }));
    const o = await nhap('/nhap/nhan-vien', { dryRun: false, mode: 'update', rows: [{ row: 2, code: 'NVX03', birthDate: '15/08/1995', jobTitle: 'Giao hàng' }] });
    expect(tomTat(o)).toEqual([[2, 'update']]);
    const e = ok(await req('GET', `${M}/nhan-vien/${(await hoSo('NVX03')).id}`));
    expect([e.kind, e.birthDate, e.jobTitle]).toEqual(['contractor', '1995-08-15', 'Giao hàng']);
    const bad = await nhap('/nhap/nhan-vien', { dryRun: true, mode: 'update', rows: [{ row: 2, code: 'NVX03', birthDate: '45/08/1995' }] });
    expect(bad.rows[0]!.errors[0]).toContain('Ngày sinh');
  });

  it('người phụ thuộc — thêm, trùng CCCD thì thay; nhân viên chưa có hồ sơ bị chặn; trùng người trong tệp bị chặn', async () => {
    const o = await nhap('/nhap/nguoi-phu-thuoc', { dryRun: false, rows: [
      { row: 2, employeeCode: 'NVX01', fullName: 'Con A', relation: 'Con', idNumber: '001200000201', fromMonth: '01/2026' },
      { row: 3, employeeCode: 'NVX01', fullName: 'Con B', relation: 'Con', fromMonth: '2026-03', toMonth: '12/2026' },
      { row: 4, employeeCode: 'NVX77', fullName: 'Con C', relation: 'Con', fromMonth: '01/2026' },
      { row: 5, employeeCode: 'NVX01', fullName: 'Con B', relation: 'Con', fromMonth: '2026-04' },
      { row: 6, employeeCode: 'NVX01', fullName: 'Con D', relation: 'Con', fromMonth: '13/2026' },
    ] });
    expect(tomTat(o)).toEqual([[2, 'create'], [3, 'create'], [4, 'error'], [5, 'error'], [6, 'error']]);
    expect(o.rows[2]!.errors[0]).toContain('NVX77');
    const id = (await hoSo('NVX01')).id;
    const u = await nhap('/nhap/nguoi-phu-thuoc', { dryRun: false, rows: [{ row: 2, employeeCode: 'NVX01', fullName: 'Con A (đổi tên)', relation: 'Con', idNumber: '001200000201', fromMonth: '01/2026', toMonth: '06/2026' }] });
    expect(tomTat(u)).toEqual([[2, 'update']]);
    const deps = ok(await req('GET', `${M}/nhan-vien/${id}`)).dependents as any[];
    expect(deps.map((d) => [d.fullName, d.fromMonth, d.toMonth])).toEqual([['Con A (đổi tên)', '2026-01', '2026-06'], ['Con B', '2026-03', '2026-12']]);
  });

  it('hợp đồng — lập Nháp; lương dưới tối thiểu vùng, nhân viên chưa có, số trùng trong tệp bị chặn từng dòng; chạy thử không ghi', async () => {
    const rows = [
      { row: 2, employeeCode: 'NVX01', contractNo: 'HDX-01', kind: 'Không xác định thời hạn', startDate: '01/11/2026', baseSalary: '10.000.000', insured: 'Có' },
      { row: 3, employeeCode: 'NVX01', contractNo: 'HDX-02', kind: 'Xác định thời hạn', startDate: '01/11/2026', endDate: '31/10/2027', baseSalary: '1000000' },
      { row: 4, employeeCode: 'NVX77', contractNo: 'HDX-03', kind: 'Thử việc', startDate: '01/11/2026', baseSalary: '9000000' },
      { row: 5, employeeCode: 'NVX01', contractNo: 'HDX-01', kind: 'Thử việc', startDate: '01/11/2026', baseSalary: '9000000' },
    ];
    const thu = await nhap('/nhap/hop-dong', { dryRun: true, rows });
    expect(tomTat(thu)).toEqual([[2, 'create'], [3, 'error'], [4, 'error'], [5, 'error']]);
    expect(thu.rows[1]!.errors.join(' ')).toMatch(/tối thiểu/);
    expect((ok(await req('GET', `${M}/hop-dong?q=HDX`)).items as any[])).toHaveLength(0);
    const that = await nhap('/nhap/hop-dong', { dryRun: false, rows: rows.slice(0, 1) });
    expect(tomTat(that)).toEqual([[2, 'create']]);
    const list = ok(await req('GET', `${M}/hop-dong?q=HDX`)).items as any[];
    expect(list.map((c) => [c.contractNo, c.status, c.baseSalary])).toEqual([['HDX-01', 'draft', 10000000]]);
    ok(await req('POST', `${M}/hop-dong/${list[0].id}/duyet`, { version: list[0].version }));
  });

  it('hợp đồng Net từ Excel (G20): lưu kiểu lương, lương đóng BH; thiếu lương đóng BH hoặc có phụ cấp thì chặn dòng', async () => {
    await dm04('NVX02');
    await nhap('/nhap/nhan-vien', { dryRun: false, mode: 'create', rows: [nv(2, 'NVX02')] });
    const net = { employeeCode: 'NVX02', kind: 'Không xác định thời hạn', startDate: '01/11/2026', baseSalary: '20.000.000', salaryType: 'Net' };
    const thu = await nhap('/nhap/hop-dong', { dryRun: true, rows: [
      { row: 2, ...net, contractNo: 'HDN-01' }, { row: 3, ...net, contractNo: 'HDN-02', insSalary: '10.000.000', insAllowance: '500.000' },
    ] });
    expect(tomTat(thu)).toEqual([[2, 'error'], [3, 'error']]);
    expect(thu.rows.map((r: any) => r.errors.join(' '))).toEqual([expect.stringContaining('phải nhập lương đóng BH'), expect.stringContaining('gộp phụ cấp vào lương net')]);
    const that = await nhap('/nhap/hop-dong', { dryRun: false, rows: [{ row: 2, ...net, contractNo: 'HDN-03', insSalary: '10.000.000' }] });
    expect(tomTat(that)).toEqual([[2, 'create']]);
    const c = (ok(await req('GET', `${M}/hop-dong?q=HDN-03`)).items as any[])[0];
    expect([c.status, c.salaryType, c.baseSalary, c.insSalary, c.insAllowance]).toEqual(['draft', 'net', 20000000, 10000000, 0]);
  });

  it('ngày công — ghi đè ngày của bảng công đang mở; ký hiệu sai, ngày ngoài bảng, trùng dòng bị chặn, dòng đúng vẫn ghi', async () => {
    const ts = ok(await req('POST', `${M}/bang-cong`, { period: '2026-12', branchCode: 'CN01' }));
    const o = await nhap(`/bang-cong/${ts.id}/nhap`, { dryRun: false, rows: [
      { row: 2, employeeCode: 'NVX01', date: '02/12/2026', code: 'P' },
      { row: 3, employeeCode: 'NVX01', date: '03/12/2026', code: 'ZZ' },
      { row: 4, employeeCode: 'NVX01', date: '05/01/2027', code: 'X' },
      { row: 5, employeeCode: 'NVX01', date: '2026-12-02', code: 'X' },
      { row: 6, employeeCode: 'NVX01', date: '04/12/2026', code: 'x', otHours: '2' },
    ] });
    expect(tomTat(o)).toEqual([[2, 'update'], [3, 'error'], [4, 'error'], [5, 'error'], [6, 'update']]);
    expect(o.rows[2]!.errors[0]).toContain('không có ngày');
    const d = ok(await req('GET', `${M}/bang-cong/${ts.id}`));
    const days = (d.employees as any[]).find((e) => e.employeeCode === 'NVX01').days as any[];
    const day = (x: string) => days.find((y) => y.date === x);
    expect([day('2026-12-02').code, day('2026-12-02').source, day('2026-12-04').otHours]).toEqual(['P', 'manual', 2]);
    expect(d.version).toBe(ts.version + 1);
  });

  // [2026-12-22 04:50 PM khanhtd] PHASE-044 — nhập Excel bảng lương: chạy thử không ghi, ô trống giữ số cũ, người ngoài bảng / trùng / số âm bị chặn (đóng góp)
  it('bảng lương nháp — chạy thử không ghi; ghi thật tính lại cả bảng; ô trống giữ số cũ; người ngoài bảng, trùng, số âm bị chặn', async () => {
    const POLICY = { unionFeePct: 1, unionFeeCapPctOfBaseRef: 10, noContribDays: 14, mealExemptMax: 730_000, recoveryMaxPct: 30 };
    const run = ok(await req('POST', `${M}/bang-luong`, { period: '2026-11', branchCode: 'CN01', standardDays: 26, policy: POLICY }));
    const line = (r: Record<string, any>) => (r.lines as any[]).find((l) => l.employeeCode === 'NVX01');
    const before = line(run);
    const rows = [
      { row: 2, employeeCode: 'NVX01', paidDays: '20', NANG_SUAT: '1.000.000', otherDeductions: '100.000' },
      { row: 3, employeeCode: 'NVX02', paidDays: '20' },
      { row: 4, employeeCode: 'nvx01', AN_CA: '500000' },
      { row: 5, employeeCode: 'NVX01', advance: '-1' },
    ];
    const thu = await nhap(`/bang-luong/${run.id}/nhap`, { dryRun: true, rows: rows.slice(0, 3) });
    expect(tomTat(thu)).toEqual([[2, 'update'], [3, 'error'], [4, 'error']]);
    expect(thu.rows[1]!.errors[0]).toContain('không có trong bảng lương này');
    expect(thu.rows[2]!.errors).toEqual(['Trùng với dòng 2 trong tệp']);
    const sau = ok(await req('GET', `${M}/bang-luong/${run.id}`));
    expect([sau.version, line(sau).inputs.paidDays]).toEqual([run.version, before.inputs.paidDays]);
    const am = await nhap(`/bang-luong/${run.id}/nhap`, { dryRun: false, rows: [{ ...rows[3]!, row: 2 }] });
    expect(am.rows[0]!.errors).toEqual(['Tạm ứng thêm không được âm']);
    const that = await nhap(`/bang-luong/${run.id}/nhap`, { dryRun: false, rows: [rows[0]!] });
    expect(tomTat(that)).toEqual([[2, 'update']]);
    const a = ok(await req('GET', `${M}/bang-luong/${run.id}`));
    const la = line(a);
    expect([a.version, la.inputs.paidDays, la.inputs.otherDeductions, la.inputs.items.map((x: any) => [x.code, x.amount])]).toEqual([run.version + 1, 20, 100_000, [['NANG_SUAT', 1_000_000]]]);
    expect(la.result.gross).toBeLessThan(before.result.gross + 1_000_000);
    const tiep = await nhap(`/bang-luong/${run.id}/nhap`, { dryRun: false, rows: [{ row: 2, employeeCode: 'NVX01', AN_CA: '500000', NANG_SUAT: '0' }] });
    expect(tomTat(tiep)).toEqual([[2, 'update']]);
    const lb = line(ok(await req('GET', `${M}/bang-luong/${run.id}`)));
    expect([lb.inputs.paidDays, lb.inputs.otherDeductions, lb.inputs.items.map((x: any) => [x.code, x.amount])]).toEqual([20, 100_000, [['AN_CA', 500_000]]]);
  });
});
