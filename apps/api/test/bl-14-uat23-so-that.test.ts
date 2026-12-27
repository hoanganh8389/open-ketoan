// [2026-12-27 02:55 PM Johnny Chu - Chu Hoàng Anh] BL-14 — UAT23 qua API + CSDL thật (trước chỉ có test thuần ở modules/tra-cuu/test/bl-14-trung-tam-kiem-soat.test.ts); lane 1 làm thay lane 4 theo lệnh chủ 27/12
/**
 * UAT23 (FR23): mỗi số phải hành động của trung tâm kiểm soát bằng số dòng của màn đích với cùng bộ lọc. Ở đây số tính bằng đúng hàm của màn
 * (soHanhDong, modules/tra-cuu/web/lib/trung-tam-kiem-soat.ts) trên dữ liệu máy chủ trả về thật, rồi so với:
 *   (1) danh sách của màn đích đọc lại với bộ lọc của số đó, và
 *   (2) điều đã dựng trong dữ liệu (để số đúng không phải vì hai bên cùng sai).
 * Dữ liệu giả (kỳ 01/11 – 31/12/2026; đơn vị: hộp, đồng):
 *   HO nhập mua 100 hộp ngày 02/11. CK1 HO → HT ngày 10/11, 5 hộp, rồi tính giá vốn tháng 11 ⇒ có giá. CK2 HO → HT ngày 05/12, 3 hộp,
 *   tháng 12 chưa tính giá vốn ⇒ dòng chờ nhận chưa có giá vốn. Cả hai chưa nhận.
 *   PT ↔ NA hai chiều lệch +10 / −10 triệu (chênh ròng 0, "Lệch thật").
 *   PT có phiếu chuyển kho nháp, chưa ai có quyền duyệt xuất ở PT ⇒ việc không ai làm được.
 *   Bán lẻ: CN01 chốt ca hôm nay; CH07 "CH Tam Dương" từng bán, hôm nay chưa gửi ca.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { khaiGia, nhapTon } from './pos-nhap-ton.js';
import { locCap, locHang, MAC_DINH, soHanhDong } from '../../../modules/tra-cuu/web/lib/trung-tam-kiem-soat';
import type { DoiSoatCap, HangCho } from '../../../modules/tra-cuu/web/lib/kiem-soat-noi-bo';
import type { DoDuNgay } from '../../../modules/tra-cuu/web/lib/trung-tam-kiem-soat';

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds', 'bizcity_read.cash_transfers'];
const M = 1_000_000;
const FROM = '2026-11-01', TO = '2026-12-31';
const POSM = '/api/v1/m/pos';
const SKU = 'SUA330';
const HOM_NAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const URL_CK = '/api/v1/kho/transfers';

type R = { status: number; body: { data?: unknown; error?: unknown } };
let C: TestCtx; let tenant = ''; let seq = 0;
const ok = <T>(r: R): T => { expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBeLessThan(300); return r.body.data as T; };
const get = async <T>(url: string): Promise<T> => ok<T>(await call(C, 'GET', url) as R);
const uuid = () => `0193a1b2-0000-7000-8000-${String(2_300_000 + ++seq).padStart(12, '0')}`;
const leg = (key: string, side: 'out' | 'in', from: string, to: string, amount: number, group: string) => call(C, 'POST', '/api/v1/documents', {
  docType: 'transfer', docKey: key, docNo: key, docDate: '2026-11-10', status: 'received', leg: side,
  ...(side === 'out' ? { branchCode: from, toBranchCode: to } : { branchCode: to, fromBranchCode: from }),
  lines: [{ lineKey: 'l1', sku: 'BL14-NB', qty: 1, amount }], totals: { total: amount }, extra: { transferGroup: group },
}) as Promise<R>;
const chuyen = (docDate: string, from: string, to: string, qty: number, draft = false) => call(C, 'POST', URL_CK, {
  docDate, fromBranchCode: from, toBranchCode: to, ...(draft ? { mode: 'draft' } : {}), lines: [{ lineKey: 'a', sku: SKU, name: 'Sữa 330', unit: 'Hộp', qty }],
}) as Promise<R>;

/** Nguồn của trung tâm kiểm soát, đọc như màn (TrungTamKiemSoat.tsx, KiemSoatNoiBoPage.tsx). */
const nguon = async () => {
  const hang = await get<HangCho>(`/api/v1/reports/stock-transfers?from=${FROM}&to=${TO}&status=pending`);
  const cap = await get<DoiSoatCap>(`/api/v1/reports/internal-pairs?to=${TO}`);
  const doDu = await get<DoDuNgay>(`${POSM}/data-completeness?date=${HOM_NAY}`);
  const khongAiLam = await get<{ items: { key: string }[] }>('/api/v1/queue/unassigned');
  return { hang, cap, doDu, khongAiLam, so: soHanhDong({ doDu, hang, cap, khongAiLam }) };
};
let ckNhap = '';

beforeAll(async () => {
  C = await setupTenant();
  tenant = (await sql<{ id: string }>`SELECT id::text AS id FROM tenants WHERE code = ${C.tenantCode}`.execute(db)).rows[0]!.id;
  await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
  await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:bl-14-uat23', trx as never); });
  for (const [code, name, group] of [['HO', 'Trụ sở', 'DV-HO'], ['HT', 'Hà Tĩnh', 'DV-HT'], ['PT', 'Phú Thọ', 'DV-PT'], ['NA', 'Nghệ An', 'DV-NA'], ['CH07', 'CH Tam Dương', '']] as const) {
    ok(await call(C, 'POST', '/api/v1/branches', { code, name, ...(group ? { accountingUnitCode: group } : {}) }) as R);
  }
  for (const code of ['CN01', 'HO', 'HT', 'PT', 'NA', 'CH07']) {
    const w = await call(C, 'POST', '/api/v1/warehouses', { code: `${code}-K1`, branchCode: code, name: `Kho ${code}`, isDefault: true });
    expect([201, 200, 409]).toContain(w.status);
  }
  expect((await call(C, 'PUT', '/api/v1/products', { products: [{ sku: SKU, name: 'Sữa 330', unit: 'Hộp' }] })).status).toBeLessThan(300);
  expect((await call(C, 'PUT', `/api/v1/products/${SKU}`, { taxOutCode: 'R08' })).status).toBe(200);

  // Hàng chờ nhận: một phiếu có giá vốn (tháng 11 đã tính), một phiếu chưa có (tháng 12 chưa tính).
  ok(await call(C, 'POST', '/api/v1/documents', {
    docType: 'purchase', docKey: 'NK-BL14-1', branchCode: 'HO', docNo: 'NK-BL14-1', docDate: '2026-11-02', partner: { code: 'NCC-BL14', name: 'NCC BL-14' },
    lines: [{ lineKey: 'l1', sku: SKU, name: 'Sữa 330', unit: 'Hộp', qty: 100, warehouseCode: 'HO-K1', amountBeforeTax: 100 * 200_000, taxCode: 'V08', taxAmount: 0 }],
    totals: { beforeTax: 100 * 200_000, tax: 0, total: 100 * 200_000 },
  }) as R);
  expect(ok<{ status: string }>(await chuyen('2026-11-10', 'HO', 'HT', 5)).status).toBe('shipped');
  ok(await call(C, 'POST', '/api/v1/inventory/costing', { period: '2026-11' }) as R);
  expect(ok<{ status: string }>(await chuyen('2026-12-05', 'HO', 'HT', 3)).status).toBe('shipped');

  // Cặp nội bộ lệch thật: PT ↔ NA +10 / −10 triệu.
  for (const [key, side, amount, g] of [['L-A-OUT', 'out', 110, 'L-A'], ['L-A-IN', 'in', 100, 'L-A'], ['L-B-OUT', 'out', 100, 'L-B'], ['L-B-IN', 'in', 110, 'L-B']] as const) {
    ok(await leg(key, side, 'PT', 'NA', amount * M, g));
  }

  // Việc không ai làm được: phiếu nháp ở PT (không ai được giao duyệt xuất ở PT ngoài chủ đơn vị).
  await nhapTon(C, 'PT', [[SKU, 10, 'Hộp']]);
  ckNhap = ok<{ id: string }>(await chuyen('2026-12-06', 'PT', 'NA', 2, true)).id;

  // Bán lẻ: CN01 chốt ca hôm nay; CH07 từng bán 3 ngày trước, hôm nay im lặng.
  await nhapTon(C, 'CN01', [[SKU, 10, 'Hộp']]);
  await khaiGia(tenant, [[SKU, 'Hộp', 330_000]]);
  const mo = ok<{ id: string }>(await call(C, 'POST', `${POSM}/shifts/open`, { openingCash: 1_000_000, branchCode: 'CN01' }) as R);
  expect((await call(C, 'POST', `${POSM}/orders`, {
    id: uuid(), branchCode: 'CN01', businessDate: HOM_NAY, shiftId: `ngay-${HOM_NAY}`, exportReasonCode: 'XBA', customer: { retail: true },
    lines: [{ lineId: 'l1', productId: SKU, sku: SKU, unitName: 'Hộp', unitQty: 1, clientUnitPrice: 330_000 }],
    promotionSelections: [], payment: { mode: 'cash', cashGiven: 330_000 }, clientTotal: 330_000, coreVersion: '0.1.0', promotionsVersion: '',
  })).status).toBe(201);
  const hien = ok<{ expectedCash: number }>(await call(C, 'GET', `${POSM}/shifts/current?branch=CN01`) as R);
  ok(await call(C, 'POST', `${POSM}/shifts/close`, { shiftId: mo.id, countedCash: hien.expectedCash }) as R);
  await db.transaction().execute(async (trx) => {
    await sql`SET LOCAL ROLE NONE`.execute(trx);
    await sql`INSERT INTO mod_pos.shifts (tenant_id, shift_id, branch_code, status, opened_at, opened_by, opened_by_name, opening_cash, closed_at, closed_by, counted_cash, expected_cash, difference, report)
      VALUES (${tenant}, 'CH07-cu', 'CH07', 'closed', now() - interval '3 days', 'test', 'Thu ngân', 0, now() - interval '3 days' + interval '8 hours', 'test', 0, 0, 0, '{"total": 330000}')`.execute(trx);
  });
}, 300_000);
afterAll(async () => { await C?.app.close(); });

describe('BL-14 — số phải hành động trên dữ liệu thật (UAT23)', () => {
  it('UAT23 mỗi số bằng số dòng của màn đích với cùng bộ lọc, và đúng điều đã dựng', async () => {
    const { hang, cap, doDu, khongAiLam, so } = await nguon();
    const by = (k: string) => so.find((x) => x.key === k)!;

    // Dòng chờ nhận chưa có giá vốn → thẻ A, lọc "chưa có giá vốn": chỉ CK2 (tháng 12 chưa tính giá vốn).
    const hangDich = await get<HangCho>(`/api/v1/reports/stock-transfers?from=${FROM}&to=${TO}&status=pending`);
    const chuaGia = locHang(hangDich.rows, { ...MAC_DINH, chuaGia: '1' });
    expect(by('chuaGia').den).toMatchObject({ the: 'hang', chuaGia: '1' });
    expect(by('chuaGia').value).toBe(chuaGia.length);
    expect(by('chuaGia').value).toBe(hang.totals.pendingUnvalued);
    expect(chuaGia.map((r) => [r.sku, r.pendingQty])).toEqual([[SKU, 3]]);
    expect(hang.rows.filter((r) => r.pendingValue !== null).map((r) => r.pendingQty)).toEqual([5]);

    // Cặp nội bộ lệch hai bên → thẻ B, lọc "chỉ lệch": PT ↔ NA.
    const capDich = await get<DoiSoatCap>(`/api/v1/reports/internal-pairs?to=${TO}`);
    const lech = locCap(capDich.rows, { ...MAC_DINH, chiLech: '1' });
    expect(by('lech').den).toMatchObject({ the: 'cap', chiLech: '1' });
    expect(by('lech').value).toBe(lech.length);
    expect(lech.map((r) => [r.unitCode, r.counterUnitCode].sort().join('↔'))).toContain('DV-NA↔DV-PT');
    expect(by('lech').note).toContain(`${lech.reduce((s, r) => s + (r.exceptionCount ?? 0), 0)} chứng từ lệch`);
    expect(cap.rows.length).toBe(capDich.rows.length);

    // Cửa hàng chưa gửi ca → Sổ ca bán (khối độ đủ cùng ngày): CH Tam Dương.
    const doDuDich = await get<DoDuNgay>(`${POSM}/data-completeness?date=${HOM_NAY}`);
    expect(by('chuaGui').href).toBe('/app/pos/ca-ban');
    expect(by('chuaGui').value).toBe(doDuDich.missing.length);
    expect(doDuDich.missing.map((m) => m.name)).toEqual(['CH Tam Dương']);
    expect(by('chuaGui').note).toBe('CH Tam Dương');
    expect(doDu.missingCount).toBe(1);

    // Việc không ai làm được → đúng danh sách việc không ai làm; có "Duyệt xuất" phiếu nháp ở PT.
    expect(by('khongAi').value).toBe(khongAiLam.items.length);
    expect(khongAiLam.items.map((x) => x.key)).toContain(`stock_transfer:${ckNhap}:ship`);
  });

  it('UAT23 đổi dữ liệu thì số đổi theo đúng màn đích: nhận CK2 thì "chưa có giá vốn" về 0, cùng lúc thẻ A không còn dòng chưa giá', async () => {
    const truoc = (await nguon()).so.find((x) => x.key === 'chuaGia')!.value;
    const ck2 = (await sql<{ id: string }>`SELECT id::text AS id FROM stock_transfer_docs WHERE tenant_id = ${tenant} AND doc_date = '2026-12-05'`.execute(db)).rows[0]!.id;
    ok(await call(C, 'POST', `${URL_CK}/${ck2}/receive`, { receivedDate: '2026-12-07', lines: [{ lineKey: 'a', receivedQty: 3 }] }) as R);
    const { so } = await nguon();
    const sau = so.find((x) => x.key === 'chuaGia')!.value;
    const hangDich = await get<HangCho>(`/api/v1/reports/stock-transfers?from=${FROM}&to=${TO}&status=pending`);
    expect(truoc).toBe(1);
    expect(sau).toBe(locHang(hangDich.rows, { ...MAC_DINH, chuaGia: '1' }).length);
    expect(sau).toBe(0);
  });
});
