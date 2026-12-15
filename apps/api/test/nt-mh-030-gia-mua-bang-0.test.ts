// [2026-11-30 kiennt] NT-MH-030 — giá mua khai bằng 0 có chủ đích: lập / duyệt được đơn đặt và phiếu nhập giá 0; ghi sổ 0đ; cảnh báo lệch giá không "Infinity%" (đóng góp)
/**
 * Giá mua của NCC khai = 0 (có chủ đích, khác "chưa khai giá" = trống):
 *   - đơn đặt toàn hàng giá 0 lập, gửi duyệt, duyệt được; phiếu nhập từ đơn duyệt được, vào sổ (bút toán 0đ, thẻ kho có số lượng, giá trị 0);
 *   - mã CHƯA khai giá (không có dòng giá) vẫn bị chặn như cũ;
 *   - lần nhập trước giá 0, lần này giá khác 0: cảnh báo lệch, không chia cho 0 ("Infinity%").
 * Dữ liệu giả.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx, khaiKho } from './helpers.js';

interface Check { level: string; code: string; text: string; blocking?: boolean }
interface Doc { id: string; docNo: string; status: string; links: { docNo: string; eventId: string; role: string }[] }
let t: TestCtx;
let tenantId = '';
const NCC = 'NCC-G0';
const us = [{ unit: 'Lon', ratio: 1, isDefault: true, isPurchaseDefault: true }];
const line = (sku: string, qty: number, price: number) => ({ lineKey: `l${sku}${qty}`, sku, name: sku, unit: 'Lon', qty, price, taxCode: 'V08', lineType: 'buy' });
const base = { branchCode: 'CN01', partnerCode: NCC, priceIncludesVat: false };
const analyze = async (body: Record<string, unknown>) => {
  const r = await call(t, 'POST', '/api/v1/purchase/analyze', body);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.data.checks as Check[];
};
const save = async (body: Record<string, unknown>) => {
  const r = await call(t, 'POST', '/api/v1/purchase/documents', body);
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.data as Doc;
};
const approve = async (id: string) => {
  const r = await call(t, 'POST', `/api/v1/purchase/documents/${id}/approve`);
  expect(r.status, JSON.stringify(r.body).slice(0, 800)).toBe(200);
  return r.body.data as Doc;
};

beforeAll(async () => {
  t = await setupTenant();
  await khaiKho(t); // hàng hoá bắt buộc phân kho (09/12)
  tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id);
  await call(t, 'PUT', `/api/v1/partners/${NCC}`, { name: 'NCC giá 0 thử', kind: 'supplier' });
  for (const sku of ['G0A', 'G0C']) {
    const p = await call(t, 'PUT', `/api/v1/catalog/products/${sku}?new=1`, { name: `Hàng ${sku}`, unit: 'Lon', taxInCode: 'V08', units: us });
    expect(p.status, JSON.stringify(p.body)).toBe(200);
  }
  // G0A: giá mua khai bằng 0 (có chủ đích). G0C: không khai giá.
  const r = await call(t, 'POST', '/api/v1/purchase/supplier-products', { rows: [{ partnerCode: NCC, sku: 'G0A', unit: 'Lon', price: 0, priceIncludesVat: false, warnPct: 2, isActive: true, validFrom: '2026-01-01' }] });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
}, 60_000);
afterAll(async () => { await t.app.close(); });

describe('NT-MH-030 — giá mua khai bằng 0', () => {
  it('đơn đặt toàn hàng giá khai 0: không còn lỗi "chưa có đơn giá" / "tổng tiền 0"; mã chưa khai giá vẫn chặn', async () => {
    const ok = await analyze({ ...base, kind: 'order', docDate: '2026-11-10', lines: [line('G0A', 12, 0)] });
    expect(ok.filter((c) => c.code === 'price_missing' || c.code === 'no_buy_line')).toEqual([]);
    // [2026-12-01 10:19 AM kiennt] NT-MH-035 — mã chưa khai giá: đơn đặt và phiếu nhập chỉ cảnh báo (vẫn lập được với giá 0) (đóng góp)
    const chuaKhai = await analyze({ ...base, kind: 'order', docDate: '2026-11-10', lines: [line('G0C', 3, 0)] });
    expect(chuaKhai.find((c) => c.code === 'price_missing')).toMatchObject({ level: 'warn' });
    const nhapChuaKhai = await analyze({ ...base, kind: 'receipt', outsideOrder: { reason: 'Phép thử' }, docDate: '2026-11-10', lines: [line('G0C', 3, 0)] });
    expect(nhapChuaKhai.find((c) => c.code === 'price_missing')).toMatchObject({ level: 'warn' });
  });

  let nhap: Doc;
  it('đơn đặt giá 0 duyệt được; phiếu nhập từ đơn duyệt được, vào sổ: bút toán 0đ, thẻ kho 12 lon giá trị 0', async () => {
    const don = await save({ ...base, kind: 'order', docDate: '2026-11-10', lines: [line('G0A', 12, 0)] });
    expect((await approve(don.id)).status).toBe('approved');
    nhap = await save({ ...base, kind: 'receipt', docDate: '2026-11-12', refIds: [don.id], lines: [line('G0A', 12, 0)] });
    const da = await approve(nhap.id);
    expect(da.status).toBe('approved');
    const ev = da.links.find((l) => l.eventId)?.eventId;
    expect(ev, JSON.stringify(da.links)).toBeTruthy();
    const st = (await sql<{ status: string }>`SELECT status FROM accounting_events WHERE id = ${ev}::bigint`.execute(db)).rows[0]?.status;
    expect(st).toBe('posted');
    const tien = (await sql<{ d: string; c: string }>`SELECT coalesce(sum(l.debit),0)::text d, coalesce(sum(l.credit),0)::text c FROM ledger_entries e JOIN ledger_lines l ON l.entry_id = e.id WHERE e.event_id = ${ev}::bigint`.execute(db)).rows[0]!;
    expect([Number(tien.d), Number(tien.c)]).toEqual([0, 0]);
    const kho = (await sql<{ q: string; v: string | null }>`SELECT sum(qty)::text q, sum(amount)::text v FROM inventory_movements WHERE tenant_id = ${tenantId} AND event_id = ${ev}::bigint AND sku = 'G0A'`.execute(db)).rows[0]!;
    expect([Number(kho.q), Number(kho.v ?? 0)]).toEqual([12, 0]);
  });

  it('lần nhập trước giá 0: phiếu mới giá 0 không báo lệch; giá khác 0 báo lệch không có "Infinity" / "NaN"', async () => {
    const cung0 = await analyze({ ...base, kind: 'receipt', docDate: '2026-11-20', outsideOrder: { reason: 'Thử lệch giá so với lần trước' }, lines: [line('G0A', 2, 0)] });
    expect(cung0.filter((c) => c.code === 'price_last')).toEqual([]);
    const khac = await analyze({ ...base, kind: 'receipt', docDate: '2026-11-20', outsideOrder: { reason: 'Thử lệch giá so với lần trước' }, lines: [line('G0A', 2, 1_000)] });
    const last = khac.find((c) => c.code === 'price_last');
    expect(last?.level).toBe('warn');
    expect(last!.text).toContain('0đ');
    expect(khac.map((c) => c.text).join(' ')).not.toMatch(/Infinity|NaN/);
    // Giá thoả thuận 0đ mà phiếu ghi 1.000: cảnh báo lệch giá thoả thuận
    expect(khac.find((c) => c.code === 'price_fixed')?.text).toContain('0đ');
  });
});
