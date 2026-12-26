// [2026-12-22 08:40 AM kiennt] BL-12 — bộ báo cáo tổng hợp có loại trừ ngoài sổ: cột từng đơn vị / cộng / loại trừ / tổng hợp, bảng kiểm, lần lập và duyệt (UAT57–UAT62) (đóng góp)
/**
 * Phần thuần dùng đúng bộ số của đặc tả (triệu đồng, van-hanh-chuoi §10): ba đơn vị TS, CN01, CN02.
 *   Trước loại trừ: tiền 6.780, hàng 1.500, phải thu nội bộ 2.300, phải trả nội bộ 1.800; lợi nhuận 2.300 − 1.400 − 120 = 780.
 *   Một phía: tiền đang chuyển 400, hàng đi đường 100 (E05). Bù trừ cặp (E02) 1.800. Phí dịch vụ nội bộ (E03) 50. Tổng loại trừ 2.350.
 * Phần chạy thật dựng sổ nhỏ hơn qua API, kiểm: số bút toán trong sổ không đổi khi lập, chênh không căn cứ thì không gửi được,
 * trả lại phải có lý do, người lập không tự duyệt, lịch sử giữ đủ các lần.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { laiChuaThucHien, tongHop, type DauVaoTongHop } from '../src/phan-he/ke-toan/reports/bctc-tong-hop.js';
import { call, nguoiViTri, setupTenant, type TestCtx } from './helpers.js';

const B01 = [
  { code: '100', name: 'Tài sản ngắn hạn', formula: [['110', 1], ['130', 1], ['140', 1]] as [string, number][] },
  { code: '110', name: 'Tiền', formula: [['111', 1]] as [string, number][] },
  { code: '111', name: 'Tiền' },
  { code: '130', name: 'Phải thu ngắn hạn', formula: [['133', 1]] as [string, number][] },
  { code: '133', name: 'Phải thu nội bộ ngắn hạn' },
  { code: '140', name: 'Hàng tồn kho', formula: [['141', 1]] as [string, number][] },
  { code: '141', name: 'Hàng tồn kho' },
  { code: '200', name: 'Tài sản dài hạn', formula: [['213', 1]] as [string, number][] },
  { code: '213', name: 'Vốn kinh doanh ở đơn vị trực thuộc' },
  { code: '280', name: 'Tổng tài sản', formula: [['100', 1], ['200', 1]] as [string, number][] },
  { code: '300', name: 'Nợ phải trả', formula: [['317', 1], ['335', 1]] as [string, number][] },
  { code: '317', name: 'Phải trả nội bộ ngắn hạn' },
  { code: '335', name: 'Phải trả nội bộ về vốn kinh doanh' },
  { code: '400', name: 'Vốn chủ sở hữu', formula: [['411', 1], ['421', 1]] as [string, number][] },
  { code: '411', name: 'Vốn góp' },
  { code: '421', name: 'Lợi nhuận chưa phân phối' },
  { code: '440', name: 'Tổng nguồn vốn', formula: [['300', 1], ['400', 1]] as [string, number][] },
];
const B02 = [
  { code: '01', name: 'Doanh thu' }, { code: '11', name: 'Giá vốn' }, { code: '26', name: 'Chi phí quản lý' },
  { code: '60', name: 'Lợi nhuận', formula: [['01', 1], ['11', -1], ['26', -1]] as [string, number][] },
];
const B03 = [
  { code: '07', name: 'Chi khác' }, { code: '50', name: 'Lưu chuyển thuần', formula: [['07', 1]] as [string, number][] },
  { code: '60', name: 'Tiền đầu kỳ' }, { code: '70', name: 'Tiền cuối kỳ', formula: [['50', 1], ['60', 1]] as [string, number][] },
];
type V = Record<string, number>;
const don = (b01: V, b02: V, b03: V) => ({ B01: b01, B02: b02, B03: b03 });

/** Bộ số của đặc tả. TS cấp vốn cho CN01 (E01) chỉ ở ca UAT60. */
function dacTa(over: Partial<DauVaoTongHop> = {}): DauVaoTongHop {
  return {
    lines: { B01, B02, B03 },
    units: [
      { code: 'TS', name: 'Trụ sở', values: don({ 111: 3000, 133: 1400, 141: 500, 411: 8000, 421: -20 }, { '01': 0, 11: 0, 26: 20 }, { '07': 0, 60: 3000 }) },
      { code: 'CN01', name: 'CN01', values: don({ 111: 2000, 133: 900, 141: 600, 317: 1200, 421: 450 }, { '01': 1300, 11: 800, 26: 50 }, { '07': -400, 60: 2400 }) },
      { code: 'CN02', name: 'CN02', values: don({ 111: 1780, 141: 400, 317: 600, 421: 350 }, { '01': 1000, 11: 600, 26: 50 }, { '07': 0, 60: 1780 }) },
    ],
    pairs: [
      { unit: 'TS', counter: 'CN01', unitNet: 1400, counterNet: -1200 },
      { unit: 'CN01', counter: 'CN02', unitNet: 900, counterNet: -600 },
    ],
    oneSided: [
      { unit: 'TS', counter: 'CN01', kind: 'tien', amount: 200, docNo: 'CT-01' },
      { unit: 'CN01', counter: 'CN02', kind: 'tien', amount: 200, docNo: 'CT-02' },
      { unit: 'CN01', counter: 'CN02', kind: 'hang', amount: 100, docNo: 'CK-03' },
    ],
    phiNoiBo: 50,
    ...over,
  };
}
const dong = (rows: { code: string; cong: number; loaiTru: number; tongHop: number }[], code: string) => rows.find((r) => r.code === code)!;

describe('BL-12 — tính bộ tổng hợp (phần thuần, số của đặc tả)', () => {
  it('UAT57 sáu dòng loại trừ E05, E02, E03: tổng Nợ và Có 2.350', () => {
    const b = tongHop(dacTa());
    expect(b.eliminations.map((e) => e.code)).toEqual(['E05', 'E05', 'E05', 'E02', 'E02', 'E03']);
    expect(b.totalElimination).toBe(2350);
    expect(b.eliminations.find((e) => e.code === 'E05' && e.debit.code === '141')?.amount).toBe(100);
  });

  it('UAT59 tiền 7.180, hàng 1.600, tài sản 8.780, lợi nhuận 780; bảng kiểm đạt', () => {
    const b = tongHop(dacTa());
    expect(dong(b.reports.B01, '110')).toMatchObject({ cong: 6780, loaiTru: 400, tongHop: 7180 });
    expect(dong(b.reports.B01, '140')).toMatchObject({ cong: 1500, loaiTru: 100, tongHop: 1600 });
    expect(dong(b.reports.B01, '133')).toMatchObject({ cong: 2300, loaiTru: -2300, tongHop: 0 });
    expect(dong(b.reports.B01, '317')).toMatchObject({ cong: 1800, loaiTru: -1800, tongHop: 0 });
    expect(dong(b.reports.B01, '280').tongHop).toBe(8780);
    expect(dong(b.reports.B02, '60')).toMatchObject({ cong: 780, loaiTru: 0, tongHop: 780 });
    expect(dong(b.reports.B03, '70').tongHop).toBe(7180);
    expect(b.checks.filter((c) => !c.ok)).toEqual([]);
    expect(b.ok).toBe(true);
  });

  it('UAT58 thêm chênh 5 không căn cứ: phép kiểm chưa đạt, không tự cân', () => {
    const d = dacTa();
    d.units[0]!.values.B01 = { ...d.units[0]!.values.B01, 133: 1405 };
    d.pairs[0] = { unit: 'TS', counter: 'CN01', unitNet: 1405, counterNet: -1200 };
    const b = tongHop(d);
    expect(b.ok).toBe(false);
    expect(b.unexplained).toEqual([{ unit: 'TS', counter: 'CN01', amount: 5 }]);
    expect(b.checks.find((c) => c.key === 'canCu')).toMatchObject({ ok: false });
    expect(dong(b.reports.B01, '133').tongHop).toBe(5); // không tự cân: phần chênh còn nguyên
  });

  it('UAT60 cấp vốn 1.000: loại trừ 1.000, cả hai chỉ tiêu về 0', () => {
    const d = dacTa();
    d.units[0]!.values.B01 = { ...d.units[0]!.values.B01, 213: 1000, 411: 9000 };
    d.units[1]!.values.B01 = { ...d.units[1]!.values.B01, 335: 1000 };
    const b = tongHop(d);
    const e01 = b.eliminations.filter((e) => e.code === 'E01');
    expect(e01).toEqual([expect.objectContaining({ amount: 1000, debit: { report: 'B01', code: '335' }, credit: { report: 'B01', code: '213' } })]);
    expect(dong(b.reports.B01, '213')).toMatchObject({ cong: 1000, loaiTru: -1000, tongHop: 0 });
    expect(dong(b.reports.B01, '335')).toMatchObject({ cong: 1000, loaiTru: -1000, tongHop: 0 });
    expect(dong(b.reports.B01, '411').tongHop).toBe(9000); // vốn chủ không tăng vì cấp vốn nội bộ
  });

  it('UAT61 bán nội bộ 200, giá vốn 150, còn tồn 40%: lãi chưa thực hiện 20 (E04 — chưa gắn vào bộ tới khi Q-10 chốt)', () => {
    expect(laiChuaThucHien({ doanhThu: 200, giaVon: 150, tyLeConTon: 0.4 })).toBe(20);
    expect(tongHop(dacTa()).eliminations.map((e) => e.code as string)).not.toContain('E04');
  });
});

// ── Chạy thật qua API ───────────────────────────────────────────────────────────────────────────────────────────────
const M = 1_000_000;
let ctx: TestCtx, ktt: TestCtx, tenantId: string;
const posted = (r: { status: number; body: any }) => expect(r.body.data?.status, JSON.stringify(r.body)).toBe('posted');
const KY = { year: 2026, month: 11 };
const soButToan = async () => Number((await sql<{ n: string }>`SELECT count(*) AS n FROM ledger_entries WHERE tenant_id = ${tenantId}::bigint`.execute(db)).rows[0]!.n);
const lap = async (c: TestCtx = ctx) => call(c, 'POST', '/api/v1/combined-reports', KY);
const xem = async (c: TestCtx = ctx) => {
  const r = await call(c, 'GET', '/api/v1/combined-reports?year=2026&month=11');
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.data;
};

beforeAll(async () => {
  ctx = await setupTenant();
  tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  for (const [code, group] of [['TS', 'DV-TS'], ['C1', 'DV-C1']]) {
    const r = await call(ctx, 'POST', '/api/v1/branches', { code, name: `Đơn vị ${code}`, accountingUnitCode: group });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
  }
  // Chi nhánh mặc định của tenant thử cũng phải khai đơn vị hạch toán (phép kiểm khaiDonVi).
  const cn = await call(ctx, 'PATCH', '/api/v1/branches/CN01', { accountingUnitCode: 'DV-TS' });
  expect(cn.status, JSON.stringify(cn.body)).toBe(200);
  // TS chuyển 100 triệu tiền cho C1, hai phía cùng ghi ⇒ cặp khớp, phải thu / phải trả nội bộ 100.
  posted(await call(ctx, 'POST', '/api/v1/documents', {
    docType: 'cash_transfer', docKey: 'BL12-T1', docNo: 'BL12-T1', branchCode: 'TS', toBranchCode: 'C1', docDate: '2026-11-05',
    fromMethodCode: 'TM', toMethodCode: 'TM', status: 'received', totals: { total: 100 * M },
  }));
  ktt = await nguoiViTri(ctx);
}, 300_000);
afterAll(async () => { await ctx?.app.close(); });

describe('BL-12 — lập, gửi, trả lại, duyệt qua API', () => {
  it('UAT57 lập bộ: có loại trừ E02 của cặp; số bút toán trong sổ từng đơn vị không đổi', async () => {
    const truoc = await soButToan();
    const r = await lap();
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(await soButToan()).toBe(truoc);
    const d = await xem();
    const e02 = d.live.eliminations.filter((e: { code: string }) => e.code === 'E02');
    expect(e02).toEqual([expect.objectContaining({ amount: 100 * M })]);
    expect(d.live.reports.B01.find((x: { code: string }) => x.code === '133').tongHop).toBe(0);
    expect(d.versions).toEqual([expect.objectContaining({ lan: 1, status: 'nhap', sourceChanged: false })]);
  });

  it('UAT62 người lập không tự duyệt; trả lại không lý do bị từ chối; lịch sử giữ đủ các lần', async () => {
    const v1 = (await xem()).versions[0].id;
    const gui1 = await call(ctx, 'POST', `/api/v1/combined-reports/${v1}/submit`, {});
    expect(gui1.status, JSON.stringify(gui1.body)).toBe(200);
    const tuDuyet = await call(ctx, 'POST', `/api/v1/combined-reports/${v1}/approve`, {});
    expect(tuDuyet.status, JSON.stringify(tuDuyet.body)).toBe(409);
    expect(JSON.stringify(tuDuyet.body)).toContain('Người lập không được tự duyệt');
    const khongLyDo = await call(ktt, 'POST', `/api/v1/combined-reports/${v1}/return`, { reason: '' });
    expect(khongLyDo.status).toBe(400);
    expect((await call(ktt, 'POST', `/api/v1/combined-reports/${v1}/return`, { reason: 'Thiếu thuyết minh cặp TS – C1' })).status).toBe(200);
    expect((await lap()).status).toBe(200);
    const v2 = (await xem()).versions.find((x: { lan: number }) => x.lan === 2).id;
    expect((await call(ctx, 'POST', `/api/v1/combined-reports/${v2}/submit`, {})).status).toBe(200);
    expect((await call(ktt, 'POST', `/api/v1/combined-reports/${v2}/approve`, {})).status).toBe(200);
    const d = await xem();
    expect(d.versions.map((x: { lan: number; status: string }) => [x.lan, x.status])).toEqual([[2, 'da_duyet'], [1, 'tra_lai']]);
    const lan1 = await call(ctx, 'GET', `/api/v1/combined-reports/${v1}`);
    expect(lan1.body.data.history.map((h: { action: string }) => h.action)).toEqual(['lap', 'gui', 'tra_lai']);
    expect(lan1.body.data.history[2].reason).toBe('Thiếu thuyết minh cặp TS – C1');
  });

  it('UAT58 chênh không căn cứ: phép kiểm chưa đạt, không gửi duyệt được; sổ đổi sau khi lập ⇒ nguồn đổi, bộ đã duyệt giữ nguyên', async () => {
    const daDuyet = (await xem()).versions.find((x: { status: string }) => x.status === 'da_duyet');
    // C1 ghi thêm 5 triệu phải trả nội bộ một phía bằng phiếu kế toán ⇒ cặp lệch, không có căn cứ.
    const v = await call(ctx, 'POST', '/api/v1/vouchers', { docType: 'manual', branchCode: 'C1', docDate: '2026-11-20', description: 'Chênh không căn cứ',
      lines: [{ debitAccount: '6422', creditAccount: '33681', amount: 5 * M, creditPartnerCode: 'CN-TS' }] });
    expect([200, 201], JSON.stringify(v.body)).toContain(v.status);
    const d = await xem();
    expect(d.live.ok).toBe(false);
    expect(d.live.checks.find((c: { key: string }) => c.key === 'canCu').ok).toBe(false);
    expect(d.versions.find((x: { id: number }) => x.id === daDuyet.id)).toMatchObject({ status: 'da_duyet', sourceChanged: true, totalElimination: daDuyet.totalElimination });
    expect((await lap()).status).toBe(200);
    const v3 = (await xem()).versions.find((x: { lan: number }) => x.lan === 3).id;
    const gui = await call(ctx, 'POST', `/api/v1/combined-reports/${v3}/submit`, {});
    expect(gui.status, JSON.stringify(gui.body)).toBe(409);
    expect(JSON.stringify(gui.body)).toContain('không tự cân');
  });

  it('UAT62 người không có quyền duyệt bị từ chối', async () => {
    const kt = await nguoiViTri(ctx, 'vitri-ke-toan-tong-hop');
    const v3 = (await xem()).versions.find((x: { lan: number }) => x.lan === 3).id;
    expect((await call(kt, 'POST', `/api/v1/combined-reports/${v3}/approve`, {})).status).toBe(403);
  });
});
