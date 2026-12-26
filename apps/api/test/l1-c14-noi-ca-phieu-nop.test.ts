// [2026-12-26 10:30 PM Johnny Chu - Chu Hoàng Anh] L1-C14 — phiếu nộp cũ không mã ca vẫn nhận; phiếu có mã ca nối đúng ca (L1-13 + BL-07), chạy trên API thật
/**
 * L1-C14 "Phiếu nộp tiền cũ không có mã ca vẫn nhận; phiếu có mã ca nối đúng ca". Hai nửa nằm ở hai nơi:
 *   - nửa nhận: cửa nạp thật `POST /api/v1/documents` (hợp đồng L1-13, docs/dac-ta-nghiep-vu/van-hanh-chuoi/L1-13-HOP-DONG-CA-NOP-SAO-KE.md);
 *   - nửa nối ca: đối chiếu ca của POS (BL-07, lane 3) `GET /api/v1/m/pos/admin/shifts/:id/doi-chieu` + `POST .../thuc-nhan`.
 * Ca mở và chốt bằng API máy bán (không đặt thẳng vào bảng); mã ca trên phiếu nộp là định danh ca máy bán trả về. Dữ liệu giả.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

const POS = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners',
  'bizcity_read.branch_prices', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses', 'bizcity_read.item_kinds', 'bizcity_read.cash_transfers'];
const M = '/api/v1/m/pos';
const HOM_NAY = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

type R = { status: number; body: { data?: unknown; error?: { code?: string; details?: Record<string, unknown> } } };
type DoiChieu = {
  deposits: { docKey: string; amount: number; received: number | null; linkedBy: 'shiftCode' | 'manual' }[];
  unlinked: { docKey: string; amount: number }[];
};
let C: TestCtx; let ca1 = ''; let ca2 = '';
const ok = <T>(r: R): T => { expect(r.status, JSON.stringify(r.body).slice(0, 600)).toBeLessThan(300); return r.body.data as T; };
const doiChieu = async (id: string) => ok<DoiChieu>(await call(C, 'GET', `${M}/admin/shifts/${id}/doi-chieu`) as R);
const nop = (key: string, amount: number, shiftCode?: string) => ({
  docType: 'cash_transfer', docKey: key, docNo: key, branchCode: 'CN01', toBranchCode: 'CN01', docDate: HOM_NAY,
  fromMethodCode: 'TM', toMethodCode: 'CK', status: 'received', totals: { total: amount }, ...(shiftCode ? { shiftCode } : {}),
});
const gui = async (doc: unknown) => { const r = await call(C, 'POST', '/api/v1/documents', doc) as R; expect((r.body.data as { status?: string })?.status, JSON.stringify(r.body)).toBe('posted'); };
const caThat = async (): Promise<string> => {
  const mo = await call(C, 'POST', `${M}/shifts/open`, { openingCash: 0, branchCode: 'CN01' }) as R;
  expect(mo.status, JSON.stringify(mo.body)).toBe(201);
  const id = (mo.body.data as { id: string }).id;
  ok(await call(C, 'POST', `${M}/shifts/close`, { shiftId: id, countedCash: 0 }) as R);
  return id;
};

beforeAll(async () => {
  C = await setupTenant();
  await runModuleMigrations('pos', path.join(POS, 'migrations'), { reads: READS });
  await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:l1-c14', trx as never); });
  const w = await call(C, 'POST', '/api/v1/warehouses', { code: 'CN01-K1', branchCode: 'CN01', name: 'Kho CN01', isDefault: true });
  expect([200, 201, 409]).toContain(w.status);
  ca1 = await caThat();
  ca2 = await caThat();
}, 180_000);
afterAll(async () => { await C?.app.close(); });

describe('L1-C14 phiếu nộp tiền và mã ca', () => {
  it('L1-C14 phiếu nộp có mã ca: cửa nạp nhận và ghi sổ, nối đúng ca đó, ca khác không thấy và không ghi thực nhận vào được', async () => {
    await gui(nop('NOP-C14-CO-MA', 1_200_000, ca1));
    const d1 = await doiChieu(ca1);
    expect(d1.deposits).toMatchObject([{ docKey: 'NOP-C14-CO-MA', amount: 1_200_000, linkedBy: 'shiftCode' }]);
    const d2 = await doiChieu(ca2);
    expect(d2.deposits.map((x) => x.docKey)).not.toContain('NOP-C14-CO-MA');
    expect(d2.unlinked.map((x) => x.docKey)).not.toContain('NOP-C14-CO-MA');
    expect((await call(C, 'POST', `${M}/admin/shifts/${ca2}/thuc-nhan`, { docKey: 'NOP-C14-CO-MA', amount: 1_200_000 })).status).toBe(409);
  });

  it('L1-C14 phiếu nộp cũ không mã ca: cửa nạp vẫn nhận và ghi sổ, hiện ở "chưa nối"; ghi thực nhận thì nối vào đúng ca chọn, ca kia không còn thấy', async () => {
    await gui(nop('NOP-C14-CU', 500_000));
    expect((await doiChieu(ca2)).unlinked.map((x) => x.docKey)).toContain('NOP-C14-CU');
    ok(await call(C, 'POST', `${M}/admin/shifts/${ca2}/thuc-nhan`, { docKey: 'NOP-C14-CU', amount: 500_000 }) as R);
    expect((await doiChieu(ca2)).deposits).toEqual(expect.arrayContaining([expect.objectContaining({ docKey: 'NOP-C14-CU', received: 500_000, linkedBy: 'manual' })]));
    const d1 = await doiChieu(ca1);
    expect(d1.unlinked.map((x) => x.docKey)).not.toContain('NOP-C14-CU');
    expect(d1.deposits.map((x) => x.docKey)).toEqual(['NOP-C14-CO-MA']);
  });
});
