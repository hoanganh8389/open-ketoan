// [2026-12-22 09:40 AM kiennt] BL-11 — sẵn sàng khoá kỳ theo đơn vị: ma trận ACC2, khoá từng đơn vị khi hết việc chặn (UAT56, KT08-C5) (đóng góp)
/**
 * Dữ liệu giả lập (tên tỉnh chỉ để dễ đọc). Kỳ 11/2026, chính sách đơn vị công nợ mặc định (nhóm giá vốn).
 *   HO, PT (Phú Thọ), NA (Nghệ An): ba nhóm giá vốn DV-HO, DV-PT, DV-NA.
 *   HO → PT chuyển kho xuất 110 triệu, PT nhận 100 triệu  ⇒ cặp DV-HO / DV-PT lệch thật ⇒ PT bị chặn.
 *   HO ↔ NA chuyển tiền 100 / 100                       ⇒ cặp khớp, còn mở ⇒ NA khoá được, chỉ cảnh báo HO chưa khoá.
 *   HO → QN xuất chuyển kho không ghi giá trị, chưa tính giá vốn ⇒ QN bị chặn vì hàng nhận nội bộ chưa có giá.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/db/client.js';
import { sanSangKhoaKy, type DuLieuKy } from '../src/phan-he/ke-toan/reports/san-sang-khoa-ky.js';
import { call, nguoiViTri, setupTenant, type TestCtx } from './helpers.js';

const M = 1_000_000;
const KY = 'year=2026&month=11';

function duLieu(over: Partial<DuLieuKy> = {}): DuLieuKy {
  return {
    branches: [{ code: 'HO', name: 'Văn phòng' }, { code: 'PT', name: 'CN Phú Thọ' }, { code: 'NA', name: 'CN Nghệ An' }],
    locked: new Set(),
    unitOf: new Map([['HO', 'DV-HO'], ['PT', 'DV-PT'], ['NA', 'DV-NA']]),
    pairs: [],
    caThieu: new Map(),
    chuaGia: new Map(),
    chuaGiaVon: new Set(),
    chuaKetChuyen: new Set(),
    diDuong: new Map(),
    tienDangChuyen: new Map(),
    ...over,
  };
}
const cua = (rows: ReturnType<typeof sanSangKhoaKy>, code: string) => rows.find((r) => r.code === code)!;

describe('BL-11 — đánh giá từng đơn vị (phần thuần)', () => {
  it('UAT56 CN Phú Thọ bị chặn, nêu đúng việc; CN Nghệ An khoá được', () => {
    const rows = sanSangKhoaKy(duLieu({
      pairs: [
        { unitCode: 'DV-HO', counterUnitCode: 'DV-PT', status: 'lech_that', exceptionCount: 1, mismatchAmount: 10 * M },
        { unitCode: 'DV-HO', counterUnitCode: 'DV-NA', status: 'khop_con_mo', exceptionCount: 0, mismatchAmount: 0 },
      ],
      caThieu: new Map([['PT', ['2026-11-29', '2026-11-30']]]),
      chuaGia: new Map([['PT', ['CK2600007']]]),
      diDuong: new Map([['NA', 3 * M]]),
    }));
    const pt = cua(rows, 'PT'), na = cua(rows, 'NA');
    expect(pt.status).toBe('bi_chan');
    expect(pt.blockers.map((b) => b.key).sort()).toEqual(['caChuaGui', 'capLech', 'hangChuaGia']);
    expect(pt.blockers.find((b) => b.key === 'capLech')!.detail).toContain('DV-HO');
    expect(pt.blockers.find((b) => b.key === 'caChuaGui')!.detail).toContain('29/11');
    expect(pt.blockers.find((b) => b.key === 'hangChuaGia')!.detail).toContain('CK2600007');
    expect(na.status).toBe('khoa_duoc');
    expect(na.blockers).toEqual([]);
    expect(na.warnings.map((w) => w.key).sort()).toEqual(['benKiaChuaKhoa', 'hangDiDuong']);
    // Bị chặn xếp trước.
    expect(rows[0]!.status).toBe('bi_chan');
  });

  it('UAT56 KT08-C5 đơn vị chưa khai đơn vị công nợ mà có số nội bộ: chặn, nêu tên đơn vị', () => {
    const rows = sanSangKhoaKy(duLieu({
      unitOf: new Map([['HO', 'DV-HO'], ['PT', null], ['NA', 'DV-NA']]),
      pairs: [{ unitCode: 'DV-HO', counterUnitCode: '?PT', status: 'chua_xac_dinh', exceptionCount: 0, mismatchAmount: 0 }],
    }));
    const pt = cua(rows, 'PT');
    expect(pt.status).toBe('bi_chan');
    expect(pt.blockers.map((b) => b.key)).toEqual(['chuaKhaiDonVi']);
    expect(pt.blockers[0]!.detail).toContain('CN Phú Thọ');
    // Phía HO: cặp chưa xác định không phải lệch thật — không chặn HO.
    expect(cua(rows, 'HO').status).toBe('khoa_duoc');
  });

  it('UAT56 không có nguồn ca bán: không coi là đủ, ghi "chưa có nguồn"; hồ sơ ngoại lệ chờ BL-05', () => {
    const rows = sanSangKhoaKy(duLieu({ caThieu: null }));
    const na = cua(rows, 'NA');
    expect(na.status).toBe('khoa_duoc');
    expect(na.unknown.map((u) => u.key).sort()).toEqual(['caChuaGui', 'hoSo']);
  });

  it('UAT56 đơn vị đã khoá cả kỳ: trạng thái đã khoá; mới ghi một phía chỉ cảnh báo', () => {
    const rows = sanSangKhoaKy(duLieu({
      locked: new Set(['HO']),
      pairs: [{ unitCode: 'DV-HO', counterUnitCode: 'DV-NA', status: 'mot_phia', exceptionCount: 1, mismatchAmount: 5 * M }],
      chuaGiaVon: new Set(['PT']), chuaKetChuyen: new Set(['PT']),
    }));
    expect(cua(rows, 'HO').status).toBe('da_khoa');
    const na = cua(rows, 'NA');
    expect(na.status).toBe('khoa_duoc');
    expect(na.warnings.map((w) => w.key)).toEqual(['motPhia']); // HO đã khoá ⇒ không cảnh báo "bên kia chưa khoá"
    expect(cua(rows, 'PT').blockers.map((b) => b.key).sort()).toEqual(['chuaGiaVon', 'chuaKetChuyen']);
  });
});

// ── Chạy thật qua API ───────────────────────────────────────────────────────────────────────────────────────────────
let ctx: TestCtx;
const posted = (r: { status: number; body: any }) => expect(r.body.data?.status, JSON.stringify(r.body)).toBe('posted');
const leg = (key: string, side: 'out' | 'in', from: string, to: string, amount: number, group: string) => call(ctx, 'POST', '/api/v1/documents', {
  docType: 'transfer', docKey: key, docNo: key, docDate: '2026-11-10', status: 'received', leg: side,
  ...(side === 'out' ? { branchCode: from, toBranchCode: to } : { branchCode: to, fromBranchCode: from }),
  lines: [{ lineKey: 'l1', sku: 'BL11', qty: 1, amount }], totals: { total: amount }, extra: { transferGroup: group },
});
const cash = (key: string, from: string, to: string, total: number) => call(ctx, 'POST', '/api/v1/documents', {
  docType: 'cash_transfer', docKey: key, docNo: key, branchCode: from, toBranchCode: to, docDate: '2026-11-02', fromMethodCode: 'TM', toMethodCode: 'CK', status: 'received', totals: { total },
});
const maTran = async (c: TestCtx = ctx) => {
  const r = await call(c, 'GET', `/api/v1/reports/period-readiness?${KY}`);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.data as { year: number; month: number; units: ReturnType<typeof sanSangKhoaKy> };
};

beforeAll(async () => {
  ctx = await setupTenant();
  for (const [code, group] of [['HO', 'DV-HO'], ['PT', 'DV-PT'], ['NA', 'DV-NA'], ['QN', 'DV-QN']]) {
    const r = await call(ctx, 'POST', '/api/v1/branches', { code, name: code === 'PT' ? 'CN Phú Thọ' : code === 'NA' ? 'CN Nghệ An' : 'Văn phòng', accountingUnitCode: group });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
  }
  posted(await leg('BL11-A-OUT', 'out', 'HO', 'PT', 110 * M, 'BL11-A'));
  posted(await leg('BL11-A-IN', 'in', 'HO', 'PT', 100 * M, 'BL11-A'));
  posted(await cash('BL11-T1', 'HO', 'NA', 100 * M));
  posted(await cash('BL11-T2', 'NA', 'HO', 100 * M));
  posted(await call(ctx, 'POST', '/api/v1/documents', {
    docType: 'transfer', docKey: 'BL11-Q-OUT', docNo: 'BL11-Q-OUT', docDate: '2026-11-12', status: 'received', leg: 'out', branchCode: 'HO', toBranchCode: 'QN',
    lines: [{ lineKey: 'l1', sku: 'BL11Q', qty: 2 }], totals: { total: 0 }, extra: { transferGroup: 'BL11-Q' },
  }));
}, 300_000);
afterAll(async () => { await ctx?.app.close(); });

describe('BL-11 — ma trận và khoá từng đơn vị qua API', () => {
  it('UAT56 ma trận: Phú Thọ bị chặn vì lệch thật với DV-HO; Nghệ An khoá được', async () => {
    const d = await maTran();
    expect(d).toMatchObject({ year: 2026, month: 11 });
    const pt = cua(d.units, 'PT'), na = cua(d.units, 'NA');
    expect(pt.status).toBe('bi_chan');
    const lech = pt.blockers.find((b) => b.key === 'capLech');
    expect(lech?.detail).toContain('DV-HO');
    expect(na.status).toBe('khoa_duoc');
    expect(na.warnings.map((w) => w.key)).toContain('benKiaChuaKhoa');
    const qn = cua(d.units, 'QN');
    expect(qn.status).toBe('bi_chan');
    expect(qn.blockers.find((b) => b.key === 'hangChuaGia')?.detail).toContain('BL11-Q-OUT');
  });

  it('UAT56 khoá Phú Thọ bị từ chối nêu đúng việc; khoá Nghệ An được, không đợi cả chuỗi', async () => {
    const pt = await call(ctx, 'POST', '/api/v1/periods/unit-locks', { year: 2026, month: 11, branchCode: 'PT' });
    expect(pt.status, JSON.stringify(pt.body)).toBe(409);
    expect(JSON.stringify(pt.body)).toContain('DV-HO');
    const na = await call(ctx, 'POST', '/api/v1/periods/unit-locks', { year: 2026, month: 11, branchCode: 'NA' });
    expect(na.status, JSON.stringify(na.body)).toBe(200);
    const d = await maTran();
    expect(cua(d.units, 'NA').status).toBe('da_khoa');
    expect(cua(d.units, 'PT').status).toBe('bi_chan');
    const grid = await call(ctx, 'GET', `/api/v1/periods/lock-grid?${KY}`);
    expect(grid.body.data.locks).toEqual(expect.arrayContaining([expect.objectContaining({ branch: 'NA', docType: '*' })]));
    expect(grid.body.data.locks.some((l: { branch: string }) => l.branch === 'PT')).toBe(false);
  });

  it('UAT56 người không phải kế toán trưởng bị từ chối khi khoá; vẫn xem được ma trận', async () => {
    const kt = await nguoiViTri(ctx, 'vitri_ke_toan_tong_hop');
    const r = await call(kt, 'POST', '/api/v1/periods/unit-locks', { year: 2026, month: 11, branchCode: 'HO' });
    expect(r.status, JSON.stringify(r.body)).toBe(403);
    expect((await maTran(kt)).units.length).toBeGreaterThan(0);
    const lock = await db.selectFrom('period_locks as l').innerJoin('branches as b', 'b.id', 'l.branch_id').select('b.code').where('b.code', '=', 'HO')
      .where('l.tenant_id', '=', (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id).execute();
    expect(lock).toEqual([]);
  });
});
