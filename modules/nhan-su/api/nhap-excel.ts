/**
 * Nhập Excel nhân sự (PHASE-044): hồ sơ nhân viên, người phụ thuộc, hợp đồng lao động, ngày công của một bảng công; số C12-TS và trợ cấp
 * BHXH trả thay (C70a-HD) theo tệp mẫu của phần mềm (kế toán chép số từ thông báo của cơ quan BHXH).
 *
 * Cả tệp chạy trong giao dịch của action; mỗi dòng một SAVEPOINT trong CÙNG một khối ctx.data.module (lỗi SQL làm hỏng giao dịch thì
 * khối module sau không chạy được nữa, nên không mở khối mới cho từng dòng). Dòng sai cuộn về savepoint, dòng khác vẫn ghi.
 * Chạy thử (dryRun) = chạy đúng hàm lưu thật rồi cuộn lại: kết quả kiểm giống hệt lần ghi, không ghi gì.
 * Mỗi dòng gọi đúng hàm lưu của form (luuNhanVienTx, luuHopDongTx, ngayCongTx) — luật, quyền, phạm vi chi nhánh không viết lại ở đây.
 */
// [2026-12-16 10:27 PM khanhtd] PHASE-044 — nhập Excel: trình chạy từng dòng trong SAVEPOINT cho hồ sơ, người phụ thuộc, hợp đồng, ngày công (đóng góp)
import { AppError, Errors, sql, z, type ActionContext } from '@bizcity/module-sdk';
import { payParams, tinhTx, type LineInput } from './bang-luong.js';
import { luuC12Tx } from './c12.js';
import { attendanceFor, ngayCongTx, type DayEdit } from './cham-cong.js';
import {
  docBangLuong, docC12, docHopDong, docNgayCong, docTraThay, docNguoiPhuThuoc, docNhanVien, gopNguoiPhuThuoc, cungNguoi, hoSoGop, hoSoMoi, type Cells,
} from './domain/nhap-excel.js';
import { periodEnd, periodStart, QUICK_ITEMS, type PayPolicy } from './domain/luong.js';
import type { DependentIn, EmployeeIn } from './domain/rules.js';
import { assertBranch, chuanBiHopDong, luuHopDongTx, luuNhanVienTx, P, regionWages, vnToday, type HopDongPrep } from './service.js';
import { confidentialIds, dependentsOf, employeeByCode, getEmployee, getRun, payrollStaff, runLines, toEmployee, type Tx } from './store.js';
import { unitByCode } from './store-bh.js';
import { getTimesheet } from './store-cc.js';
import { luuTraThayTx } from './tra-thay.js';

export type NhapMode = 'create' | 'update' | 'both';
/** Khuôn dòng của các action nhập: số dòng Excel + các ô (chuỗi) theo khoá trường của mẫu. */
export const nhapRows = (max: number) =>
  z.array(z.object({ row: z.coerce.number().int().min(1) }).catchall(z.string().max(2000).optional())).min(1, 'Tệp không có dòng dữ liệu').max(max, `Tối đa ${max} dòng một lần nhập`);
export type NhapRow = Cells & { row: number };
export type NhapDong = { row: number; key: string; action: 'create' | 'update' | 'error'; errors: string[]; values: Cells };
export type NhapKetQua = { dryRun: boolean; created: number; updated: number; failed: number; rows: NhapDong[] };

/** Câu báo của lỗi nghiệp vụ (các ô chặn); lỗi kỹ thuật ném tiếp — không biến lỗi hệ thống thành "dòng sai". */
export function loiDong(e: unknown): string[] {
  if (!(e instanceof AppError)) throw e;
  const f = (e.details as { findings?: { level: string; title: string }[] } | undefined)?.findings ?? [];
  const b = f.filter((x) => x.level === 'block').map((x) => x.title);
  return b.length ? b : [e.message];
}

/** Một dòng trong SAVEPOINT: lỗi nghiệp vụ → cuộn dòng đó; chạy thử → cuộn cả khi đúng. */
async function trongSavepoint<T>(tx: Tx, dryRun: boolean, fn: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; errors: string[]; err: AppError }> {
  await sql`SAVEPOINT nhap_dong`.execute(tx);
  try {
    const value = await fn();
    await sql.raw(dryRun ? 'ROLLBACK TO SAVEPOINT nhap_dong' : 'RELEASE SAVEPOINT nhap_dong').execute(tx);
    return { ok: true, value };
  } catch (e) {
    await sql`ROLLBACK TO SAVEPOINT nhap_dong`.execute(tx);
    return { ok: false, errors: loiDong(e), err: e as AppError };
  }
}

const tong = (dryRun: boolean, rows: NhapDong[]): NhapKetQua => ({
  dryRun, rows,
  created: rows.filter((r) => r.action === 'create').length, updated: rows.filter((r) => r.action === 'update').length, failed: rows.filter((r) => r.action === 'error').length,
});
const giaTri = ({ row: _r, ...c }: NhapRow): Cells => c;
const loi = (r: NhapRow, key: string, errors: string[]): NhapDong => ({ row: r.row, key, action: 'error', errors, values: giaTri(r) });

/** Khoá trùng trong tệp: dòng sau báo trùng dòng trước. */
function trungKhoa(rows: NhapRow[], keyOf: (r: NhapRow) => string): Map<number, string> {
  const seen = new Map<string, number>();
  const out = new Map<number, string>();
  for (const r of rows) {
    const k = keyOf(r);
    if (!k) continue;
    const first = seen.get(k);
    if (first !== undefined) out.set(r.row, `Trùng với dòng ${first} trong tệp`);
    else seen.set(k, r.row);
  }
  return out;
}

/** Hồ sơ đang có → đầu vào của hàm lưu (không gồm người phụ thuộc). */
// [2026-12-21 10:34 AM khanhtd] PHASE-044 — giữ loại hồ sơ khi nhập cập nhật: thiếu ô này thì hồ sơ cộng tác viên bị đổi thành nhân viên (đóng góp)
function hoSoCu(r: NonNullable<Awaited<ReturnType<typeof getEmployee>>>): Omit<EmployeeIn, 'dependents'> {
  const e = toEmployee(r);
  return {
    code: e.code, fullName: e.fullName, branchCode: e.branchCode, hireDate: e.hireDate, wageRegion: e.wageRegion, idNumber: e.idNumber,
    personalTaxCode: e.personalTaxCode, socialInsuranceNo: e.socialInsuranceNo, bankAccount: e.bankAccount, bankName: e.bankName, status: e.status,
    note: e.note, unionMember: e.unionMember, taxResident: e.taxResident, costGroup: e.costGroup, orgUnitCode: e.orgUnitCode, confidential: e.confidential,
    kind: e.kind, partnerCode: e.partnerCode, annualLeaveBase: e.annualLeaveBase, birthDate: e.birthDate, jobTitle: e.jobTitle,
  } as Omit<EmployeeIn, 'dependents'>;
}

// ── Hồ sơ nhân viên ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Mã đã có → cập nhật (chỉ ô có giá trị, giữ người phụ thuộc); chưa có → thêm mới. Thêm mới cần mã ở DM04: màn thêm vào DM04 bằng phiên
 * người dùng rồi mới ghi; lúc chạy thử, người có quyền danh mục (catalog:write) được qua bước kiểm DM04 vì màn sẽ thêm trước khi ghi.
 */
export async function nhapNhanVien(ctx: ActionContext, i: { rows: NhapRow[]; dryRun: boolean; mode: NhapMode }): Promise<NhapKetQua> {
  const dup = trungKhoa(i.rows, (r) => (r.code ?? '').trim().toUpperCase());
  const dm04Sap = i.dryRun && ctx.can('catalog:write');
  const wages = await regionWages(ctx, vnToday());
  return ctx.data.module(async (tx) => {
    const out: NhapDong[] = [];
    for (const r of i.rows) {
      const key = (r.code ?? '').trim();
      if (!key) { out.push(loi(r, key, ['Thiếu mã nhân viên'])); continue; }
      if (dup.has(r.row)) { out.push(loi(r, key, [dup.get(r.row)!])); continue; }
      const d = docNhanVien(r);
      if (d.errors.length) { out.push(loi(r, key, d.errors)); continue; }
      const cur = await employeeByCode(tx, key);
      if (cur && i.mode === 'create') { out.push(loi(r, key, [`Đã có hồ sơ mã ${key} — chọn chế độ Cập nhật để sửa`])); continue; }
      if (!cur && i.mode === 'update') { out.push(loi(r, key, [`Chưa có hồ sơ mã ${key} — chọn chế độ Thêm mới để thêm`])); continue; }
      const res = await trongSavepoint(tx, i.dryRun, async () => cur
        ? luuNhanVienTx(ctx, tx, { ...hoSoGop(hoSoCu(cur), d.value), id: cur.id, version: cur.row_version, dependents: await dependentsOf(tx, cur.id) }, { wages })
        : luuNhanVienTx(ctx, tx, { ...hoSoMoi(d.value), dependents: [] }, { dm04Sap }));
      out.push(res.ok ? { row: r.row, key, action: cur ? 'update' : 'create', errors: [], values: giaTri(r) } : loi(r, key, res.errors));
    }
    return tong(i.dryRun, out);
  });
}

// ── Người phụ thuộc ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Mỗi dòng một người phụ thuộc của một nhân viên đã có: trùng CCCD / MST / họ tên (khi không có giấy tờ) → thay, không thì thêm. */
export async function nhapNguoiPhuThuoc(ctx: ActionContext, i: { rows: NhapRow[]; dryRun: boolean }): Promise<NhapKetQua> {
  return ctx.data.module(async (tx) => {
    const out: NhapDong[] = [];
    const daCo: { code: string; d: DependentIn; row: number }[] = [];
    for (const r of i.rows) {
      const p = docNguoiPhuThuoc(r);
      const key = `${p.value.employeeCode} · ${p.value.fullName}`;
      if (!p.value.employeeCode) { out.push(loi(r, key, ['Thiếu mã nhân viên'])); continue; }
      if (p.errors.length) { out.push(loi(r, key, p.errors)); continue; }
      const { employeeCode, ...d } = p.value;
      const same = daCo.find((x) => x.code === employeeCode.toUpperCase() && cungNguoi(x.d, d));
      if (same) { out.push(loi(r, key, [`Trùng người phụ thuộc với dòng ${same.row} trong tệp`])); continue; }
      daCo.push({ code: employeeCode.toUpperCase(), d, row: r.row });
      const res = await trongSavepoint(tx, i.dryRun, async () => {
        const cur = await employeeByCode(tx, employeeCode);
        if (!cur) throw Errors.validation(`Chưa có hồ sơ nhân viên mã ${employeeCode}`);
        const g = gopNguoiPhuThuoc(await dependentsOf(tx, cur.id), d);
        await luuNhanVienTx(ctx, tx, { ...hoSoCu(cur), id: cur.id, version: cur.row_version, dependents: g.list });
        return g.action;
      });
      out.push(res.ok ? { row: r.row, key, action: res.value, errors: [], values: giaTri(r) } : loi(r, key, res.errors));
    }
    return tong(i.dryRun, out);
  });
}

// ── Hợp đồng lao động ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Chỉ lập mới, ở trạng thái Nháp (duyệt từng hợp đồng như lập tay). Tham số pháp lý đọc ngoài khối module (chuanBiHopDong). */
export async function nhapHopDong(ctx: ActionContext, i: { rows: NhapRow[]; dryRun: boolean }): Promise<NhapKetQua> {
  const dup = trungKhoa(i.rows, (r) => (r.contractNo ?? '').trim().toUpperCase());
  const ids = await ctx.data.module(async (tx) => {
    const m = new Map<string, string>();
    for (const code of new Set(i.rows.map((r) => (r.employeeCode ?? '').trim()).filter(Boolean))) {
      const e = await employeeByCode(tx, code);
      if (e) m.set(code, e.id);
    }
    return m;
  });
  // Bước 1 (ngoài khối module): đọc ô, nhân viên, tham số thư viện tại ngày bắt đầu.
  const ready: { r: NhapRow; key: string; input: Parameters<typeof luuHopDongTx>[2]; prep: HopDongPrep }[] = [];
  const out = new Map<number, NhapDong>();
  for (const r of i.rows) {
    const p = docHopDong(r);
    const key = p.value.contractNo;
    if (!key) { out.set(r.row, loi(r, key, ['Thiếu số hợp đồng'])); continue; }
    if (dup.has(r.row)) { out.set(r.row, loi(r, key, [dup.get(r.row)!])); continue; }
    const employeeId = ids.get(p.value.employeeCode);
    const errs = [...(employeeId ? [] : [p.value.employeeCode ? `Chưa có hồ sơ nhân viên mã ${p.value.employeeCode}` : 'Thiếu mã nhân viên']), ...p.errors];
    if (errs.length) { out.set(r.row, loi(r, key, errs)); continue; }
    const { employeeCode: _c, ...c } = p.value;
    const input = { ...c, employeeId: employeeId! };
    try {
      ready.push({ r, key, input, prep: await chuanBiHopDong(ctx, input) });
    } catch (e) {
      out.set(r.row, loi(r, key, loiDong(e)));
    }
  }
  // Bước 2: ghi từng dòng trong savepoint.
  await ctx.data.module(async (tx) => {
    for (const x of ready) {
      const res = await trongSavepoint(tx, i.dryRun, () => luuHopDongTx(ctx, tx, x.input, x.prep));
      out.set(x.r.row, res.ok ? { row: x.r.row, key: x.key, action: 'create', errors: [], values: giaTri(x.r) } : loi(x.r, x.key, res.errors));
    }
  });
  return tong(i.dryRun, i.rows.map((r) => out.get(r.row)!));
}

// ── Ngày công của một bảng công ───────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Ghi đè ngày công của bảng công đang mở (chỉ cập nhật: ngày phải có sẵn trong bảng). Cả lô đi qua ngayCongTx một lần (một lần tăng phiên
 * bản bảng công); dòng bị chặn được tách ra theo `days[k]` rồi chạy lại phần còn lại — dòng đúng vẫn ghi, như các loại nhập khác.
 */
export async function nhapNgayCong(ctx: ActionContext, i: { id: string; rows: NhapRow[]; dryRun: boolean }): Promise<NhapKetQua> {
  return ctx.data.module(async (tx) => {
    const ts = await getTimesheet(tx, i.id);
    if (!ts) throw Errors.notFound(`bảng công ${i.id}`);
    const dup = trungKhoa(i.rows, (r) => `${(r.employeeCode ?? '').trim().toUpperCase()}|${docNgayCong(r).value.date}`);
    const out = new Map<number, NhapDong>();
    let lo: { r: NhapRow; key: string; day: DayEdit }[] = [];
    const ids = new Map<string, string | null>();
    for (const r of i.rows) {
      const p = docNgayCong(r);
      const key = `${p.value.employeeCode} · ${p.value.date || (r.date ?? '')}`;
      if (dup.has(r.row)) { out.set(r.row, loi(r, key, [dup.get(r.row)!])); continue; }
      const code = p.value.employeeCode;
      if (code && !ids.has(code)) ids.set(code, (await employeeByCode(tx, code))?.id ?? null);
      const employeeId = code ? ids.get(code) : null;
      const errs = [...(employeeId ? [] : [code ? `Chưa có hồ sơ nhân viên mã ${code}` : 'Thiếu mã nhân viên']), ...p.errors];
      if (errs.length) { out.set(r.row, loi(r, key, errs)); continue; }
      const { employeeCode: _c, ...d } = p.value;
      lo.push({ r, key, day: { ...d, employeeId: employeeId! } });
    }
    for (let lan = 0; lan < 2 && lo.length; lan++) {
      const cur = await getTimesheet(tx, i.id);
      const res = await trongSavepoint(tx, i.dryRun, () => ngayCongTx(ctx, tx, { id: i.id, version: cur!.row_version, days: lo.map((x) => x.day) }));
      if (res.ok) { for (const x of lo) out.set(x.r.row, { row: x.r.row, key: x.key, action: 'update', errors: [], values: giaTri(x.r) }); lo = []; break; }
      const theoDong = loiTheoNgay(res.err);
      if (!theoDong.size || lan === 1) { lo.forEach((x, k) => out.set(x.r.row, loi(x.r, x.key, theoDong.get(k) ?? res.errors))); lo = []; break; }
      lo = lo.filter((x, k) => { const e = theoDong.get(k); if (e) out.set(x.r.row, loi(x.r, x.key, e)); return !e; });
    }
    return tong(i.dryRun, i.rows.map((r) => out.get(r.row)!));
  });
}

/** Lỗi chặn của ngayCongTx theo `days[k]` → chỉ số dòng trong lô. */
function loiTheoNgay(e: AppError): Map<number, string[]> {
  const m = new Map<number, string[]>();
  const f = (e.details as { findings?: { field?: string; level: string; title: string }[] } | undefined)?.findings ?? [];
  for (const x of f) {
    const k = x.level === 'block' ? x.field?.match(/^days\[(\d+)\]/)?.[1] : undefined;
    if (k !== undefined) m.set(Number(k), [...(m.get(Number(k)) ?? []), x.title]);
  }
  return m;
}

// ── Số C12-TS, trợ cấp BHXH trả thay (C70a-HD) ───────────────────────────────────────────────────────────────────────────────────
// [2026-12-22 09:25 AM khanhtd] PHASE-044 — G11 / G12: nhập Excel số C12-TS và danh sách trợ cấp C70a-HD theo mẫu của phần mềm (đóng góp)

/** C12-TS: mỗi dòng một đơn vị BHXH × kỳ. Kỳ đã có số thì ghi đè (như sửa ở form: bỏ lý do chấp nhận lệch cũ). Lưu qua luuC12Tx. */
export async function nhapC12(ctx: ActionContext, i: { rows: NhapRow[]; dryRun: boolean }): Promise<NhapKetQua> {
  const dup = trungKhoa(i.rows, (r) => { const p = docC12(r).value; return p.unitCode && p.period ? `${p.unitCode.toUpperCase()}|${p.period}` : ''; });
  return ctx.data.module(async (tx) => {
    const out: NhapDong[] = [];
    for (const r of i.rows) {
      const p = docC12(r);
      const key = `${p.value.unitCode} · ${p.value.period}`;
      if (!p.value.unitCode) { out.push(loi(r, key, ['Thiếu mã đơn vị BHXH'])); continue; }
      if (dup.has(r.row)) { out.push(loi(r, key, [dup.get(r.row)!])); continue; }
      if (p.errors.length) { out.push(loi(r, key, p.errors)); continue; }
      const res = await trongSavepoint(tx, i.dryRun, async () => {
        const u = await unitByCode(tx, p.value.unitCode);
        if (!u) throw Errors.validation(`Chưa có đơn vị BHXH mã ${p.value.unitCode} (khai ở NSU09)`);
        const { unitCode: _u, ...v } = p.value;
        return luuC12Tx(ctx, tx, { ...v, unitId: u.id }, true);
      });
      out.push(res.ok ? { row: r.row, key, action: res.value, errors: [], values: giaTri(r) } : loi(r, key, res.errors));
    }
    return tong(i.dryRun, out);
  });
}

/** Trợ cấp trả thay: chỉ thêm dòng mới. Cùng người, cùng loại, cùng số quyết định đã có thì báo trùng (sửa ở form). Lưu qua luuTraThayTx. */
export async function nhapTraThay(ctx: ActionContext, i: { rows: NhapRow[]; dryRun: boolean }): Promise<NhapKetQua> {
  const dup = trungKhoa(i.rows, (r) => { const d = docTraThay(r), p = d.value; return p.employeeCode && p.decisionNo && !d.errors.length ? `${p.employeeCode.toUpperCase()}|${p.kind}|${p.decisionNo.toUpperCase()}` : ''; });
  return ctx.data.module(async (tx) => {
    const out: NhapDong[] = [];
    for (const r of i.rows) {
      const p = docTraThay(r);
      const key = `${p.value.employeeCode} · ${p.value.decisionNo}`;
      if (!p.value.employeeCode) { out.push(loi(r, key, ['Thiếu mã nhân viên'])); continue; }
      if (dup.has(r.row)) { out.push(loi(r, key, [dup.get(r.row)!])); continue; }
      if (p.errors.length) { out.push(loi(r, key, p.errors)); continue; }
      const res = await trongSavepoint(tx, i.dryRun, async () => {
        const e = await employeeByCode(tx, p.value.employeeCode);
        if (!e) throw Errors.validation(`Chưa có hồ sơ nhân viên mã ${p.value.employeeCode}`);
        const { employeeCode: _c, ...v } = p.value;
        return luuTraThayTx(ctx, tx, { ...v, employeeId: e.id });
      });
      out.push(res.ok ? { row: r.row, key, action: 'create', errors: [], values: giaTri(r) } : loi(r, key, res.errors));
    }
    return tong(i.dryRun, out);
  });
}

// ── Đầu vào bảng lương nháp ──────────────────────────────────────────────────────────────────────────────────────────────────────
// [2026-12-22 04:50 PM khanhtd] PHASE-044 — nhập Excel bảng lương: ghi đầu vào kỳ của bảng nháp rồi tính lại bằng tinhTx (đóng góp)

/**
 * Nhập đầu vào kỳ (công, làm thêm, khoản nhập nhanh, tạm ứng thêm, khoản trừ) vào một bảng lương NHÁP rồi tính lại cả bảng — đúng
 * đường của nút Tính lại (tinhTx), không có bộ tính thứ hai. Mỗi dòng một nhân viên đã có trong bảng; ô trống giữ số đang có.
 * Cả bảng tính một lần nên lỗi chặn của một dòng làm hỏng lần tính: dòng đó báo lỗi, các dòng còn lại tính lại một lần nữa.
 */
export async function nhapBangLuong(ctx: ActionContext, i: { id: string; rows: NhapRow[]; dryRun: boolean }): Promise<NhapKetQua> {
  const head = await ctx.data.module((tx) => getRun(tx, i.id));
  if (!head || head.kind !== 'salary') throw Errors.notFound(`bảng lương ${i.id}`);
  assertBranch(ctx, head.branch_code);
  const snap = await payParams(ctx, periodEnd(head.period));
  return ctx.data.module(async (tx) => {
    const run = await getRun(tx, i.id, true);
    if (!run || run.kind !== 'salary') throw Errors.notFound(`bảng lương ${i.id}`);
    if (run.status !== 'draft') throw Errors.conflict(`Bảng lương kỳ ${run.period} không còn là nháp — trả lại / bỏ ghi sổ về nháp rồi mới nhập`, { cause: 'state', status: run.status });
    const fromTs = (await attendanceFor(tx, run.period, run.branch_code, snap.values.GIO_LAM_VIEC_NGAY))?.state === 'closed';
    const staff = new Map((await payrollStaff(tx, run.branch_code, periodStart(run.period), periodEnd(run.period))).map((s) => [s.code.toUpperCase(), s]));
    const cur = new Map((await runLines(tx, run.id)).map((l) => [l.employee_id, l.inputs as LineInput]));
    const masked = ctx.can(P.baoMat) ? new Set<string>() : await confidentialIds(tx, run.id);
    const dup = trungKhoa(i.rows, (r) => (r.employeeCode ?? '').trim().toUpperCase());
    const out = new Map<number, NhapDong>();
    let lo: { r: NhapRow; key: string; line: LineInput }[] = [];
    for (const r of i.rows) {
      const p = docBangLuong(r, QUICK_ITEMS, fromTs);
      const code = p.value.employeeCode;
      const key = code;
      const s = staff.get(code.toUpperCase());
      const errs = dup.has(r.row) ? [dup.get(r.row)!]
        : !code ? ['Thiếu mã nhân viên']
        : !s ? [`${code} không có trong bảng lương này (khác chi nhánh, ngừng dùng hoặc không có hợp đồng đã duyệt trong kỳ)`]
        : masked.has(s.employee_id) ? [`${code}: lương bảo mật — cần quyền xem lương bảo mật`]
        : p.errors;
      if (errs.length) { out.set(r.row, loi(r, key, errs)); continue; }
      const old = cur.get(s!.employee_id);
      if (!old) { out.set(r.row, loi(r, key, [`${code}: dòng chưa có đầu vào — bấm Tính lại bảng một lần rồi nhập`])); continue; }
      const daysSet = Object.keys(p.value.set).some((k) => k !== 'advance' && k !== 'recovery' && k !== 'otherDeductions');
      const items = [
        ...old.items.filter((x) => !(x.code in p.value.quick)),
        ...QUICK_ITEMS.filter((q) => (p.value.quick[q.code] ?? 0) > 0).map((q) => ({ code: q.code, label: q.label, tax: q.tax, amount: p.value.quick[q.code]! })),
      ];
      lo.push({ r, key, line: { ...old, ...p.value.set, items, daysEntered: !!old.daysEntered || daysSet } });
    }
    const policy = run.policy as unknown as PayPolicy;
    for (let lan = 0; lan < 2 && lo.length; lan++) {
      const ver = (await getRun(tx, i.id))!.row_version;
      const res = await trongSavepoint(tx, i.dryRun, () => tinhTx(ctx, tx, { id: i.id, version: ver, standardDays: Number(run.standard_days), policy, lines: lo.map((x) => x.line) }, snap));
      if (res.ok) { for (const x of lo) out.set(x.r.row, { row: x.r.row, key: x.key, action: 'update', errors: [], values: giaTri(x.r) }); lo = []; break; }
      const theoDong = loiTheoDong(res.err, staffIndex(lo, [...staff.values()]));
      if (!theoDong.size || lan === 1) { lo.forEach((x, k) => out.set(x.r.row, loi(x.r, x.key, theoDong.get(k) ?? res.errors))); lo = []; break; }
      lo = lo.filter((x, k) => { const e = theoDong.get(k); if (e) out.set(x.r.row, loi(x.r, x.key, e)); return !e; });
    }
    return tong(i.dryRun, i.rows.map((r) => out.get(r.row)!));
  });
}

/**
 * Lỗi chặn của bộ tính trỏ `lines[k]` theo thứ tự nhân viên của bảng (payrollStaff), không theo thứ tự lô gửi lên — đổi về chỉ số trong lô.
 * Trả map: chỉ số nhân viên trong bảng → chỉ số trong lô.
 */
function staffIndex(lo: { line: LineInput }[], staff: { employee_id: string }[]): Map<number, number> {
  const pos = new Map(lo.map((x, k) => [x.line.employeeId, k]));
  const m = new Map<number, number>();
  staff.forEach((s, k) => { const j = pos.get(s.employee_id); if (j !== undefined) m.set(k, j); });
  return m;
}

/** Lỗi chặn `lines[k].<ô>` của tinhTx → chỉ số dòng trong lô. `NS_BL_LINE_UNKNOWN` trỏ thẳng chỉ số trong lô. */
function loiTheoDong(e: AppError, staffToLo: Map<number, number>): Map<number, string[]> {
  const m = new Map<number, string[]>();
  const f = (e.details as { findings?: { field?: string; code?: string; level: string; title: string }[] } | undefined)?.findings ?? [];
  for (const x of f) {
    const k = x.level === 'block' ? x.field?.match(/^lines\[(\d+)\]/)?.[1] : undefined;
    if (k === undefined) continue;
    const j = x.code === 'NS_BL_LINE_UNKNOWN' ? Number(k) : staffToLo.get(Number(k));
    if (j !== undefined) m.set(j, [...(m.get(j) ?? []), x.title]);
  }
  return m;
}
