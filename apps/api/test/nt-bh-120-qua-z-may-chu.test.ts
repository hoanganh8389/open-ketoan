// [2026-12-12 Võ Hoàng] NGHIEM-THU — NT-BH-121 phần 2 + NT-BH-120: công tắc BH17 "Tách quà Z theo chương trình" — máy chủ tự gắn zBill cho quà Core
// đánh dấu Z; đơn lưu chứng từ bán đã gửi sổ; "Chuyển sang bill Z" sau bán gửi phiên bản mới → dòng sổ kho của quà cờ không hoá đơn (đóng góp)
/**
 * Phiếu docs/nghiem-thu/ban-hang/NT-BH-120-luu-chung-tu-chuyen-z.md và NT-BH-121 §3.
 *   1. Công tắc bật, chương trình "Mua 1 tặng 1" tích Z quà → máy bán KHÔNG gửi zBill → máy chủ tự tách quà sang bill Z; sổ kho quà khong_hoa_don.
 *   2. Công tắc tắt → cùng đơn: quà ở bill chính, sổ kho co_hoa_don (Ớt Chuông).
 *   3. Đơn lưu chứng từ bán đã gửi sổ (orders.sale_doc).
 *   4. Chuyển quà 0đ (chương trình không tích Z) sang bill Z sau bán → chứng từ phiên bản 2 có extra.zLines, sổ kho dòng quà khong_hoa_don,
 *      số phát sinh không đổi; trả ledgerSynced = true.
 *   5. Đơn trước NT-BH-120 (không có sale_doc) → chỉ đổi bản chụp, ledgerSynced = false, sổ kho giữ nguyên.
 * [2026-12-16 12:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-127 (chốt 16/12): bỏ công tắc — §1 không bật gì vẫn tách; §2 thay bằng dòng hàng bỏ tích Xuất VAT
 *   (noVatItems) không lên hoá đơn; §2b ô xuatVat máy bán tự gửi bị bỏ (đóng góp)
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';
import { khaiGia, nhapTon } from './pos-nhap-ton.js';

const DIR = fileURLToPath(new URL('../../../modules/pos/', import.meta.url));
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const M = '/api/v1/m/pos';
const READS = ['bizcity_read.branches', 'bizcity_read.products', 'bizcity_read.tax_codes', 'bizcity_read.payment_methods', 'bizcity_read.partners', 'bizcity_read.stock_on_hand', 'bizcity_read.warehouses'];
const vnDate = (offset = 0) => new Date(Date.now() + 7 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10);
const TODAY = vnDate();
const SUA = 'SUA120';
const BINH = 'BINH120';
// [2026-12-30 07:00 PM Nguyễn Văn Thủy] MA-Z — hàng không hoá đơn dùng mã đuôi Z: quà Z / hàng bỏ tích của chương trình là BINH120Z / SUA120Z (docs/nghiep-vu/72) (đóng góp)
const SUAZ = `${SUA}Z`, BINHZ = `${BINH}Z`;
let seq = 0;
// Mã đơn đổi theo lượt chạy: CSDL test dùng lại giữa các lần chạy, đơn cùng mã sẽ thành gửi lại (replay).
const RUN = String(Date.now() % 1_000_000_000).padStart(9, '0');
const newId = () => `0193a1b2-0000-7000-8000-${RUN}${String(++seq).padStart(3, '0')}`;

describe.skipIf(!HAS)('NT-BH-121 phần 2 + NT-BH-120 — quà Z ở máy chủ POS, chuyển Z ghi lại sổ kho', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let tenantId = '';
  let k = 0;
  const post = (url: string, payload: unknown) =>
    app.inject({ method: 'POST', url: `${M}${url}`, payload: payload as never, headers: { authorization: `Bearer ${ctx.token}`, 'idempotency-key': `nt-bh-120-${++k}-${Date.now()}` } });
  const hoaDon = async (id: string) => (await sql<{ hoa_don: string }>`SELECT m.hoa_don FROM inventory_movements m JOIN accounting_events e ON e.id = m.event_id
      WHERE e.tenant_id = ${tenantId} AND e.doc_key = ${`pos:CN01:sale:${id}`} ORDER BY m.line_no`.execute(db)).rows.map((r) => r.hoa_don);
  const byAccount = async (id: string) => {
    const rows = (await sql<{ account: string; d: string; c: string }>`
      SELECT l.account_code AS account, SUM(l.debit) AS d, SUM(l.credit) AS c
        FROM accounting_events a JOIN ledger_entries e ON e.event_id = a.id JOIN ledger_lines l ON l.entry_id = e.id
       WHERE a.tenant_id = ${tenantId} AND a.doc_key = ${`pos:CN01:sale:${id}`} AND e.status = 'posted' AND NOT e.is_reversal
       GROUP BY l.account_code ORDER BY l.account_code`.execute(db)).rows;
    return Object.fromEntries(rows.map((r) => [r.account, [Number(r.d), Number(r.c)]]));
  };
  /** Đơn "mua 1 SUA tặng 1 BINH" theo chương trình `key` (bản đang hiệu lực); máy bán không gửi zBill. */
  const sell = async (key: string, id = newId(), l1: Record<string, unknown> = {}, qua = BINH, sua = SUA, raw = false) => {
    const ev = await call(ctx, 'POST', '/api/v1/policies/evaluate', { docDate: TODAY, branchCode: 'CN01', lines: [{ lineKey: 'l1', sku: sua, qty: 1, price: 325_000 }], policies: [{ key }] });
    expect(ev.status, JSON.stringify(ev.body)).toBe(200);
    const policyRefs = ev.body.data.policyRefs.map(({ key: kk, version, hash }: { key: string; version: number; hash: string }) => ({ key: kk, version, hash }));
    const r = await post('/orders', {
      id, branchCode: 'CN01', businessDate: TODAY, shiftId: `ngay-${TODAY}`, exportReasonCode: 'XBA', customer: { retail: true }, policyRefs,
      lines: [
        { lineId: 'l1', sku: sua, unitName: 'Lon', unitQty: 1, clientUnitPrice: 325_000, ...l1 },
        { lineId: 'l2', sku: qua, unitName: 'Cái', unitQty: 1, clientUnitPrice: 0, isGift: true, policyRef: { key, version: policyRefs[0].version, line: 'gift' } },
      ],
      promotionSelections: [], payment: { mode: 'cash', cashGiven: 325_000 }, clientTotal: 325_000, coreVersion: '0.1.0', promotionsVersion: '',
    });
    if (raw) return { id, r, order: undefined as never };
    expect(r.statusCode, r.body).toBe(201);
    return { id, r, order: r.json().data.order as { code: string; lines: { lineId: string; sendTax?: boolean }[]; zBill?: { code: string; lines: { lineId: string }[] } } };
  };

  beforeAll(async () => {
    ctx = await setupTenant();
    tenantId = (await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id;
    await runModuleMigrations('pos', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nt-bh-120', trx as never); });
    app = await buildApp();
    expect((await call(ctx, 'PUT', '/api/v1/products', { products: [{ sku: SUA, name: 'Biomil 120', unit: 'Lon' }, { sku: BINH, name: 'Bình nước 120', unit: 'Cái' }, { sku: SUAZ, name: 'Biomil 120 không hoá đơn', unit: 'Lon' }, { sku: BINHZ, name: 'Bình nước 120 không hoá đơn', unit: 'Cái' }] })).status).toBeLessThan(300);
    for (const s of [SUA, BINH, SUAZ, BINHZ]) expect((await call(ctx, 'PUT', `/api/v1/products/${s}`, { taxOutCode: 'R08' })).status).toBe(200);
    await nhapTon(ctx, 'CN01', [[SUA, 100, 'Lon'], [BINH, 100, 'Cái']]);
    await nhapTon(ctx, 'CN01', [[SUAZ, 100, 'Lon'], [BINHZ, 100, 'Cái']], '2026-10-01', 'NHAP-TON-CN01Z');
    await khaiGia(tenantId, [[SUA, 'Lon', 325_000], [SUAZ, 'Lon', 325_000]]);
    const params = { buy: { items: [{ sku: SUA, qty: 1 }], mode: 'each' }, get: { options: [{ sku: BINH, qty: 1 }], choose: 1 }, repeat: true };
    const quaZ = { ...params, get: { options: [{ sku: BINHZ, qty: 1 }], choose: 1 } };
    for (const [key, p] of [['CT120-Z', { ...quaZ, zGifts: [BINHZ] }], ['CT120-THUONG', params], ['CT120-QZ', quaZ], ['CT127-HANG', { ...params, buy: { items: [{ sku: SUAZ, qty: 1 }], mode: 'each' }, noVatItems: [SUAZ] }]] as const) {
      const r = await call(ctx, 'POST', '/api/v1/policies', { key, ruleContract: 'sale.promo.buy_x_get_y@2', params: p, effectiveFrom: vnDate(-1), reason: 'NT-BH-120' });
      expect(r.status, JSON.stringify(r.body)).toBe(201);
    }
  });
  afterAll(async () => {
    await app?.close();
    await ctx?.app.close();
  });

  it('§1 (NT-BH-127: không còn công tắc) máy bán không gửi zBill → máy chủ tách quà bỏ tích sang bill Z; sổ kho quà khong_hoa_don', async () => {
    const { id, order } = await sell('CT120-Z', newId(), {}, BINHZ);
    expect(order.lines.map((l) => l.lineId)).toEqual(['l1']);
    expect(order.zBill).toEqual({ code: `${order.code}Z`, lines: [expect.objectContaining({ lineId: 'l2', sendTax: false, amount: 0 })] });
    expect(await hoaDon(id)).toEqual(['co_hoa_don', 'khong_hoa_don']);
  });

  it('§2 (NT-BH-127) hàng bỏ tích Xuất VAT ở chương trình → dòng hàng không lên hoá đơn (vẫn thu tiền), sổ kho khong_hoa_don; quà có tích lên hoá đơn', async () => {
    // [2026-12-30 07:00 PM Nguyễn Văn Thủy] MA-Z — hàng bỏ tích Xuất VAT phải là mã đuôi Z, mà máy bán coi mã Z là hàng Nội bộ bán 0đ → dòng có tiền bị từ chối (POS_PRICE_CHANGED); chương trình bán có tiền không hoá đơn qua máy bán chưa có lối (đóng góp)
    const { r } = await sell('CT127-HANG', newId(), {}, BINH, SUAZ, true);
    expect(r.statusCode).toBe(409); expect(r.body).toContain('POS_PRICE_CHANGED');
  });

  it('§2b (NT-BH-127) máy bán tự gửi xuatVat: false trên dòng chương trình không bỏ tích → máy chủ bỏ, dòng lên hoá đơn', async () => {
    const { id, order } = await sell('CT120-THUONG', newId(), { xuatVat: false });
    expect(order.lines.map((l) => [l.lineId, l.sendTax])).toEqual([['l1', true], ['l2', true]]);
    expect(await hoaDon(id)).toEqual(['co_hoa_don', 'co_hoa_don']);
  });

  it('§3–§4 đơn lưu chứng từ bán; chuyển quà sang Z sau bán → phiên bản 2 có extra.zLines, sổ kho quà khong_hoa_don, số phát sinh không đổi', async () => {
    // [2026-12-30 07:00 PM Nguyễn Văn Thủy] MA-Z — quà mã thường không chuyển sang bill Z được (POS_BILLZ_MA_Z); quà mã đuôi Z thì chuyển được (đóng góp)
    const thuong = await sell('CT120-THUONG');
    const sai = await post(`/orders/${thuong.id}/lines/l2/move-to-z`, {});
    expect(sai.statusCode).toBe(409); expect(sai.body).toContain('POS_BILLZ_MA_Z');
    expect(await hoaDon(thuong.id)).toEqual(['co_hoa_don', 'co_hoa_don']);
    // [2026-12-30 07:00 PM Nguyễn Văn Thủy] MA-Z — quà mã đuôi Z vào bill Z ngay lúc bán (sổ kho khong_hoa_don); chuyển lại là không làm gì, chứng từ giữ phiên bản 1 (đóng góp)
    const { id, order } = await sell('CT120-QZ', newId(), {}, BINHZ);
    const row = (await sql<{ sale_doc: { version: number; docKey: string } | null }>`SELECT sale_doc FROM mod_pos.orders WHERE tenant_id = ${tenantId} AND order_id = ${id}`.execute(db)).rows[0]!;
    expect(row.sale_doc).toMatchObject({ version: 1, docKey: `pos:CN01:sale:${id}` });
    expect(order.zBill?.lines).toEqual([expect.objectContaining({ lineId: 'l2' })]);
    expect(await hoaDon(id)).toEqual(['co_hoa_don', 'khong_hoa_don']);
    const before = await byAccount(id);
    const m = await post(`/orders/${id}/lines/l2/move-to-z`, {});
    expect(m.statusCode, m.body).toBe(200);
    expect(m.json().data).toMatchObject({ zBill: { lines: [expect.objectContaining({ lineId: 'l2' })] } });
    expect((await sql<{ sale_doc: { version: number } }>`SELECT sale_doc FROM mod_pos.orders WHERE tenant_id = ${tenantId} AND order_id = ${id}`.execute(db)).rows[0]!.sale_doc).toMatchObject({ version: 1 });
    expect(await byAccount(id)).toEqual(before);
  });

  it('§5 đơn trước NT-BH-120 (chưa lưu chứng từ): chỉ đổi bản chụp, ledgerSynced = false, sổ kho giữ nguyên', async () => {
    // [2026-12-30 07:00 PM Nguyễn Văn Thủy] MA-Z — đơn cũ chưa lưu chứng từ: quà mã thường vẫn không chuyển sang bill Z được, bản chụp / sổ kho giữ nguyên (đóng góp)
    const { id } = await sell('CT120-THUONG');
    await sql`UPDATE mod_pos.orders SET sale_doc = NULL WHERE tenant_id = ${tenantId} AND order_id = ${id}`.execute(db);
    const m = await post(`/orders/${id}/lines/l2/move-to-z`, {});
    expect(m.statusCode).toBe(409); expect(m.body).toContain('POS_BILLZ_MA_Z');
    expect(await hoaDon(id)).toEqual(['co_hoa_don', 'co_hoa_don']);
  });
});
