// [2026-12-21 09:45 PM kiennt] BL-14 — trung tâm kiểm soát chuỗi: tám chỉ số từ sổ bấm tới chứng từ, cây đơn vị cộng dồn (UAT22, UAT24) (đóng góp)
/**
 * Dữ liệu giả lập. Cây theo cơ cấu tổ chức (unit_parent_id):
 *   HO ─┬─ MB ─┬─ CH1
 *       │      └─ CH2
 *       └─ MN ─── CH3
 * Phiếu kế toán tháng 11/2026 (một phiếu tháng 10 để có số dư đầu kỳ). Đơn vị: triệu đồng.
 *   HO  15/10 Nợ 1111 / Có 4112 100 · 05/11 Nợ 6422 / Có 1111 5
 *   MB  06/11 Nợ 1111 / Có 3361 50 (vốn nhận từ HO) · 07/11 Nợ 1561 / Có 1111 20
 *   CH1 08/11 Nợ 1111 / Có 4112 10 · 09/11 Nợ 64111 / Có 1111 1 · 10/11 Nợ 11319 / Có 1111 2
 *   CH2 11/11 Nợ 1561 / Có 4112 7 · 12/11 Nợ 1579 / Có 1561 3
 *   CH3 13/11 Nợ 1111 / Có 4112 15
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

const M = 1_000_000;
const FROM = '2026-11-01', TO = '2026-11-30';
let ctx: TestCtx, tenantId: string;

const voucher = async (branch: string, date: string, debit: string, credit: string, amount: number, creditPartnerCode?: string) => {
  const r = await call(ctx, 'POST', '/api/v1/vouchers', { docType: 'manual', branchCode: branch, docDate: date, description: `BL-14 ${branch} ${debit}/${credit}`,
    lines: [{ debitAccount: debit, creditAccount: credit, amount, ...(creditPartnerCode ? { creditPartnerCode } : {}) }] });
  expect([200, 201], JSON.stringify(r.body)).toContain(r.status);
};
const chain = async (q = '') => {
  const r = await call(ctx, 'GET', `/api/v1/reports/chain-control?from=${FROM}&to=${TO}${q}`);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.data;
};
const docs = async (kpi: string, q = '') => {
  const r = await call(ctx, 'GET', `/api/v1/reports/chain-control/docs?kpi=${kpi}&from=${FROM}&to=${TO}&pageSize=500${q}`);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.data;
};
const kpi = (d: any, key: string) => d.kpis.find((k: any) => k.key === key)?.value;
const unit = (d: any, code: string) => d.units.find((u: any) => u.code === code);
const setParents = async (pairs: [string, string | null][]) => {
  for (const [code, parent] of pairs) {
    await sql`UPDATE branches b SET unit_parent_id = (SELECT p.id FROM branches p WHERE p.tenant_id = b.tenant_id AND p.code = ${parent})
               WHERE b.tenant_id = ${tenantId}::bigint AND b.code = ${code}`.execute(db);
  }
};

beforeAll(async () => {
  ctx = await setupTenant();
  tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  for (const code of ['HO', 'MB', 'MN', 'CH1', 'CH2', 'CH3']) {
    const r = await call(ctx, 'POST', '/api/v1/branches', { code, name: `Đơn vị ${code}` });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
  }
  const p = await call(ctx, 'POST', '/api/v1/partners', { code: 'BL14-HO', name: 'Trụ sở (vốn cấp)', kind: 'supplier' });
  expect([200, 201], JSON.stringify(p.body)).toContain(p.status);
  await setParents([['HO', null], ['MB', 'HO'], ['MN', 'HO'], ['CH1', 'MB'], ['CH2', 'MB'], ['CH3', 'MN']]);
  await voucher('HO', '2026-10-15', '1111', '4112', 100 * M);
  await voucher('HO', '2026-11-05', '6422', '1111', 5 * M);
  await voucher('MB', '2026-11-06', '1111', '3361', 50 * M, 'BL14-HO');
  await voucher('MB', '2026-11-07', '1561', '1111', 20 * M);
  await voucher('CH1', '2026-11-08', '1111', '4112', 10 * M);
  await voucher('CH1', '2026-11-09', '64111', '1111', 1 * M);
  await voucher('CH1', '2026-11-10', '11319', '1111', 2 * M);
  await voucher('CH2', '2026-11-11', '1561', '4112', 7 * M);
  await voucher('CH2', '2026-11-12', '1579', '1561', 3 * M);
  await voucher('CH3', '2026-11-13', '1111', '4112', 15 * M);
}, 300_000);
afterAll(async () => { await ctx?.app.close(); });

describe('BL-14 — tám chỉ số đọc từ sổ (FR22)', () => {
  it('UAT22 tám chỉ số toàn chuỗi đúng sổ: tiền 111+112, tiền đang chuyển 113, hàng 156, đi đường 1579, vốn 3361, chi phí 641+642 trong kỳ, phải trả NCC 331', async () => {
    const d = await chain();
    expect(kpi(d, 'tien')).toBe(147 * M); // 100 − 5 + 50 − 20 + 10 − 1 − 2 + 15
    expect(kpi(d, 'tienChuyen')).toBe(2 * M);
    expect(kpi(d, 'hang')).toBe(24 * M); // 20 + 7 − 3
    expect(kpi(d, 'diDuong')).toBe(3 * M);
    expect(kpi(d, 'von')).toBe(50 * M);
    expect(kpi(d, 'chiPhi')).toBe(6 * M);
    expect(kpi(d, 'phaiTraNcc')).toBe(0);
    expect(d.kpis.map((k: any) => k.key)).toEqual(['tien', 'tienChuyen', 'hang', 'diDuong', 'von', 'chiPhi', 'phaiTraNcc', 'noiBo']);
  });

  it('UAT22 cộng danh sách chứng từ của mỗi chỉ số (kể cả dòng số dư đầu kỳ) bằng đúng chỉ số', async () => {
    const d = await chain();
    for (const k of ['tien', 'tienChuyen', 'hang', 'diDuong', 'von', 'chiPhi', 'phaiTraNcc']) {
      const l = await docs(k);
      const sum = l.opening + l.rows.reduce((s: number, r: any) => s + r.amount, 0);
      expect(Math.round(sum), k).toBe(kpi(d, k));
      expect(l.value, k).toBe(kpi(d, k));
      expect(l.rows.every((r: any) => r.docNo && r.postingDate >= FROM && r.postingDate <= TO), k).toBe(true);
    }
    const tien = await docs('tien');
    expect(tien.opening).toBe(100 * M); // phiếu 15/10 thành số dư đầu kỳ
    expect(tien.rows).toHaveLength(7);
  });

  it('UAT22 thu hẹp theo đơn vị: danh sách của một nhánh cộng bằng số của nhánh đó trên cây; phân trang giữ đúng tổng', async () => {
    const d = await chain();
    const l = await docs('tien', '&unit=MB');
    expect(l.value).toBe(unit(d, 'MB').total.tien);
    expect(l.value).toBe(37 * M); // 50 − 20 + 10 − 1 − 2
    const p1 = await call(ctx, 'GET', `/api/v1/reports/chain-control/docs?kpi=tien&from=${FROM}&to=${TO}&unit=MB&page=1&pageSize=2`);
    const p2 = await call(ctx, 'GET', `/api/v1/reports/chain-control/docs?kpi=tien&from=${FROM}&to=${TO}&unit=MB&page=2&pageSize=2`);
    expect(p1.body.data.rows).toHaveLength(2);
    expect(p1.body.data.total).toBe(5);
    expect(p1.body.data.rows[0].entryId).not.toBe(p2.body.data.rows[0].entryId);
    expect(p1.body.data.sum).toBe(l.value - l.opening);
  });

  it('UAT22 công nợ nội bộ không có danh sách chứng từ ở đây — mở thẻ B (đối soát từng chiều)', async () => {
    const r = await call(ctx, 'GET', `/api/v1/reports/chain-control/docs?kpi=noiBo&from=${FROM}&to=${TO}`);
    expect(r.status).toBe(400);
  });
});

describe('BL-14 — cây đơn vị (FR24)', () => {
  it('UAT24 tiền, hàng tại kho, chi phí: số cấp cha = phần ghi tại chính đơn vị + tổng các cấp con; gốc bằng chỉ số toàn chuỗi', async () => {
    const d = await chain();
    expect(unit(d, 'HO')).toMatchObject({ parent: null, own: { tien: 95 * M, chiPhi: 5 * M } });
    expect(unit(d, 'MB')).toMatchObject({ parent: 'HO', own: { tien: 30 * M, hang: 20 * M }, total: { tien: 37 * M, hang: 24 * M, chiPhi: 1 * M } });
    expect(unit(d, 'CH2').total).toMatchObject({ tien: 0, hang: 4 * M, diDuong: 3 * M });
    for (const u of d.units) {
      const con = d.units.filter((x: any) => x.parent === u.code);
      for (const k of ['tien', 'hang', 'chiPhi']) expect(u.total[k], `${u.code}.${k}`).toBe(u.own[k] + con.reduce((s: number, x: any) => s + x.total[k], 0));
    }
    expect(unit(d, 'HO').total.tien).toBe(kpi(d, 'tien'));
    expect(unit(d, 'HO').total.chiPhi).toBe(kpi(d, 'chiPhi'));
  });

  it('UAT24 lọc chi nhánh: chỉ số và cây chỉ gồm đơn vị trong phạm vi', async () => {
    const d = await chain('&branchCodes=CH1,CH2');
    expect(d.units.map((u: any) => u.code).sort()).toEqual(['CH1', 'CH2']);
    expect(kpi(d, 'tien')).toBe(7 * M); // 10 − 1 − 2
    expect(kpi(d, 'hang')).toBe(4 * M);
    const mb = await chain('&unit=MB'); // bấm dòng Miền Bắc: thu hẹp về nhánh đó
    expect(mb.units.map((u: any) => u.code).sort()).toEqual(['CH1', 'CH2', 'MB']);
    expect(unit(mb, 'MB').parent).toBeNull();
    expect(kpi(mb, 'tien')).toBe(37 * M);
  });

  it('UAT24 700 cửa hàng trên 3 miền, 21 chi nhánh: số cộng dồn đúng ở mọi cấp, trả về dưới 5 giây', async () => {
    const t2 = await setupTenant();
    const id = String((await db.selectFrom('tenants').select('id').where('code', '=', t2.tenantCode).executeTakeFirstOrThrow()).id);
    // Dựng nhanh bằng SQL: 1 HO, 3 miền, 21 chi nhánh, 700 cửa hàng; số dư ngày ghi thẳng vào ledger_balances_daily (bảng báo cáo đọc).
    await sql`INSERT INTO branches (tenant_id, code, name, level) SELECT ${id}::bigint, c, 'Đơn vị ' || c, 'branch'
               FROM (SELECT 'X-HO' AS c UNION ALL SELECT 'X-M' || g FROM generate_series(1, 3) g UNION ALL SELECT 'X-CN' || g FROM generate_series(1, 21) g
                     UNION ALL SELECT 'X-CH' || g FROM generate_series(1, 700) g) s
               ON CONFLICT DO NOTHING`.execute(db);
    await sql`UPDATE branches b SET unit_parent_id = p.id FROM branches p
               WHERE b.tenant_id = ${id}::bigint AND p.tenant_id = b.tenant_id AND (
                 (b.code LIKE 'X-M%' AND p.code = 'X-HO')
                 OR (b.code LIKE 'X-CN%' AND p.code = 'X-M' || (((substr(b.code, 5)::int - 1) % 3) + 1))
                 OR (b.code LIKE 'X-CH%' AND p.code = 'X-CN' || (((substr(b.code, 5)::int - 1) % 21) + 1)))`.execute(db);
    await sql`INSERT INTO ledger_balances_daily (tenant_id, branch_id, account_code, posting_date, partner_id, debit, credit)
               SELECT b.tenant_id, b.id, a.acc, '2026-11-15', 0, a.amt * (1 + (b.id % 7)), 0
                 FROM branches b CROSS JOIN (VALUES ('1111', 1000000), ('1561', 2000000), ('6422', 300000)) a(acc, amt)
                WHERE b.tenant_id = ${id}::bigint AND b.code LIKE 'X-%'`.execute(db);
    const t0 = Date.now();
    // Số dư ghi thẳng không có dòng sổ: đọc xong thì xoá để kiểm bất biến sổ lúc dọn tenant vẫn đúng.
    const r = await call(t2, 'GET', `/api/v1/reports/chain-control?from=${FROM}&to=${TO}`)
      .finally(() => sql`DELETE FROM ledger_balances_daily WHERE tenant_id = ${id}::bigint AND posting_date = '2026-11-15'`.execute(db));
    const ms = Date.now() - t0;
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const d = r.body.data;
    expect(d.units.filter((u: any) => u.code.startsWith('X-'))).toHaveLength(725);
    for (const u of d.units) {
      const con = d.units.filter((x: any) => x.parent === u.code);
      for (const k of ['tien', 'hang', 'chiPhi']) expect(u.total[k], `${u.code}.${k}`).toBe(u.own[k] + con.reduce((s: number, x: any) => s + x.total[k], 0));
    }
    expect(d.units.find((u: any) => u.code === 'X-HO').total.tien).toBe(d.kpis.find((k: any) => k.key === 'tien').value);
    expect(ms).toBeLessThan(5000);
    await t2.app.close();
  }, 120_000);
});
