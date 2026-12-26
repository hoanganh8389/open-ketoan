// [2026-12-24 07:30 AM Nguyễn Văn Thủy] BL-10 — ba phần còn thiếu của lane 3 qua đúng API màn dùng: ACC11 tỷ lệ %, Q2 lập phiếu chuyển tiền, KHO08 che giá (đóng góp)
// [2026-12-26 04:11 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * Lane 3 — phần còn thiếu trên màn (dữ liệu giả lập, tên chỉ để dễ đọc):
 *  - ACC11: lưới tỷ lệ % gửi `tyLe` vào chạy thử; 60/40 ra đúng số, 90% bị từ chối; chi tiết trả lại tỷ lệ để Chạy thử lại giữ cách chia.
 *  - Q2: form lập phiếu gọi POST /api/v1/quy/phieu-chuyen-tien — Cấp vốn / Trả nợ nội bộ ghi đúng 13681 / 33681 như S048-20; gửi lại cùng khoá không ghi lần hai.
 *  - KHO08: thủ kho (thiếu kho:stock-value-read) đọc danh sách + chi tiết không có giá, kế toán có; thủ kho lưu lại phiếu thì giá giữ nguyên.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, nguoiViTri, setupTenant, VI_TRI, type TestCtx } from './helpers.js';

const M = 1_000_000;
const ok = async (c: TestCtx, method: 'GET' | 'POST' | 'PUT', url: string, body?: unknown, status = 200) => {
  const r = await call(c, method, url, body);
  expect(r.status, `${method} ${url}: ${JSON.stringify(r.body).slice(0, 600)}`).toBe(status);
  return r.body;
};
const tenantIdOf = async (c: TestCtx) => String((await db.selectFrom('tenants').select('id').where('code', '=', c.tenantCode).executeTakeFirstOrThrow()).id);

let P: TestCtx; // ACC11
let T: TestCtx; // Q2
let K: TestCtx; // KHO08
afterAll(async () => { for (const c of [P, T, K]) await c?.app.close(); });

describe('ACC11 — phân bổ chi phí chung theo tỷ lệ % nhập ở màn', () => {
  const PB = '/api/v1/ke-toan/phan-bo-chi-phi';
  let ktqt: TestCtx;
  beforeAll(async () => {
    P = await setupTenant();
    const unit = (code: string, parentCode: string, levelLabel: string) => ok(P, 'POST', '/api/v1/co-cau/units', { code, name: `Đơn vị ${code}`, parentCode, levelLabel }, 201);
    await unit('HO', '', 'Công ty');
    await unit('CH1', 'HO', 'Cửa hàng');
    await unit('CH2', 'HO', 'Cửa hàng');
    await ok(P, 'PUT', '/api/v1/dimensions/cost_item/KM-VC', { name: 'Vận chuyển chung', extra: { account: '64278', allocation: 'shared' } });
    await ok(P, 'POST', '/api/v1/vouchers', { docType: 'manual', branchCode: 'HO', docDate: '2026-11-20', description: 'HO trả nhà xe tháng 11', lines: [{ debitAccount: '64278', creditAccount: '1111', amount: 1_200_000, costItem: 'KM-VC' }] }, 201);
    ktqt = await nguoiViTri(P, 'vitri-ke-toan-tong-hop');
  }, 180_000);

  it('ACC11 lưới tỷ lệ: shop nhận phân bổ; 60/40 ra 720.000 / 480.000; 90% bị từ chối; chi tiết giữ tỷ lệ cho Chạy thử lại', async () => {
    const shops = (await ok(ktqt, 'GET', `${PB}/shop-nhan`)).data as { code: string }[];
    expect(shops.map((s) => s.code).sort()).toEqual(['CH1', 'CH2']);

    const sai = await call(ktqt, 'POST', `${PB}/chay-thu`, { ky: '2026-11', soNgay: {}, tyLe: { CH1: 60, CH2: 30 } });
    expect(sai.status, JSON.stringify(sai.body)).toBe(400);
    expect(JSON.stringify(sai.body)).toMatch(/cộng đúng 100% \(đang 90%\)/);

    const a = (await ok(ktqt, 'POST', `${PB}/chay-thu`, { ky: '2026-11', soNgay: {}, tyLe: { CH1: 60, CH2: 40 } })).data;
    const so = (r: any, shop: string) => r.dong.filter((d: any) => d.shop === shop).reduce((s: number, d: any) => s + d.amount, 0);
    expect([so(a, 'CH1'), so(a, 'CH2')]).toEqual([720_000, 480_000]);
    expect(a.tyLe).toEqual({ CH1: 60, CH2: 40 });

    // Chạy thử lại với tỷ lệ đọc từ chi tiết: cùng bản, cùng số
    const ct = (await ok(ktqt, 'GET', `${PB}/${a.id}`)).data;
    const lai = (await ok(ktqt, 'POST', `${PB}/chay-thu`, { ky: ct.period, soNgay: ct.soNgay, tyLe: ct.tyLe })).data;
    expect([lai.code, so(lai, 'CH1'), so(lai, 'CH2')]).toEqual([a.code, 720_000, 480_000]);
    // Đổi tỷ lệ = bản mới
    const moi = (await ok(ktqt, 'POST', `${PB}/chay-thu`, { ky: '2026-11', soNgay: {}, tyLe: { CH1: 70, CH2: 30 } })).data;
    expect(moi.code).not.toBe(a.code);
    expect([so(moi, 'CH1'), so(moi, 'CH2')]).toEqual([840_000, 360_000]);
  });
});

describe('Q2 — lập phiếu chuyển tiền nội bộ ở màn', () => {
  const Q2 = '/api/v1/quy/phieu-chuyen-tien';
  let tid: string;
  let acc: Record<string, string>;
  let kt: TestCtx;
  beforeAll(async () => {
    T = await setupTenant();
    tid = await tenantIdOf(T);
    for (const [code, group] of [['HO', 'DV-HO'], ['NA', 'DV-NA']] as const) await ok(T, 'POST', '/api/v1/branches', { code, name: `Chi nhánh ${code}`, accountingUnitCode: group }, 201);
    acc = Object.fromEntries((await sql<{ key: string; a: string }>`SELECT key, account_code AS a FROM posting_defaults WHERE tenant_id = ${tid}::bigint AND account_code <> ''`.execute(db)).rows.map((r) => [r.key, r.a]));
    kt = await nguoiViTri(T, 'vitri-ke-toan-tong-hop');
  }, 180_000);

  async function lines(docKey: string) {
    const res = await sql<{ branch: string; account: string; partner: string | null; debit: string; credit: string }>`
      SELECT br.code AS branch, l.account_code AS account, p.code AS partner, l.debit, l.credit
        FROM accounting_events d JOIN ledger_entries e ON e.event_id = d.id JOIN ledger_lines l ON l.entry_id = e.id
        JOIN branches br ON br.id = e.branch_id LEFT JOIN partners p ON p.id = l.partner_id
       WHERE d.tenant_id = ${tid} AND d.doc_key = ${docKey} AND e.status = 'posted' AND NOT e.is_reversal
       ORDER BY br.code, l.line_no`.execute(db);
    return res.rows.map((r) => `${r.branch} ${r.account}${r.partner ? `[${r.partner}]` : ''} ${Number(r.debit) ? `Nợ ${Number(r.debit)}` : `Có ${Number(r.credit)}`}`);
  }

  it('Q2 Cấp vốn 100 triệu, Trả nợ nội bộ 40 triệu: bút toán đúng mục đích, chiều nợ còn 60 triệu; gửi lại cùng khoá không ghi lần hai', async () => {
    const cap = (await ok(kt, 'POST', Q2, { key: 'q2-cap-0001', docDate: '2026-11-05', branchCode: 'HO', toBranchCode: 'NA', amount: 100 * M, internalPurpose: 'funding', description: '', received: true })).data;
    expect(cap).toMatchObject({ status: 'posted', duplicate: false });
    expect(cap.docNo).toMatch(/^CTNB26\d{5}$/);
    expect(await lines(cap.docKey)).toEqual([`HO ${acc.internal_receivable}[CN-NA] Nợ ${100 * M}`, `HO 1111 Có ${100 * M}`, `NA 1111 Nợ ${100 * M}`, `NA ${acc.internal_payable}[CN-HO] Có ${100 * M}`]);

    const tra = (await ok(kt, 'POST', Q2, { key: 'q2-tra-0001', docDate: '2026-11-15', branchCode: 'NA', toBranchCode: 'HO', amount: 40 * M, internalPurpose: 'settlement', received: true })).data;
    expect(await lines(tra.docKey)).toEqual([`HO 1111 Nợ ${40 * M}`, `HO ${acc.internal_receivable}[CN-NA] Có ${40 * M}`, `NA ${acc.internal_payable}[CN-HO] Nợ ${40 * M}`, `NA 1111 Có ${40 * M}`]);

    const ct = (await ok(T, 'GET', '/api/v1/reports/internal-pairs/detail?to=2026-11-30&unit=DV-HO&counter=DV-NA')).data;
    expect(ct.directions.find((x: any) => x.creditor === 'DV-HO' && x.debtor === 'DV-NA')).toMatchObject({ gross: 100 * M, settled: 40 * M, remaining: 60 * M, counterRemaining: 60 * M, diff: 0 });

    const lap = (await ok(kt, 'POST', Q2, { key: 'q2-tra-0001', docDate: '2026-11-15', branchCode: 'NA', toBranchCode: 'HO', amount: 40 * M, internalPurpose: 'settlement', received: true })).data;
    expect(lap).toMatchObject({ duplicate: true, docNo: tra.docNo });
    expect(await lines(tra.docKey)).toHaveLength(4);

    // Phiếu hiện ở danh sách Q2
    const ds = (await ok(T, 'GET', '/api/v1/documents/cash-transfers?from=2026-11-01&to=2026-11-30&receipt=all')).data as any[];
    expect(ds.map((r) => r.docNo)).toEqual(expect.arrayContaining([cap.docNo, tra.docNo]));
  });

  it('Q2 thiếu quyền lập (chỉ xem) bị FORBIDDEN; số tiền 0, cùng chi nhánh cùng tài khoản bị VALIDATION_ERROR', async () => {
    const xem = await nguoiViTri(T, 'vitri-kiem-soat-noi-bo');
    const cam = await call(xem, 'POST', Q2, { key: 'q2-xem-0001', docDate: '2026-11-05', branchCode: 'HO', toBranchCode: 'NA', amount: M, internalPurpose: 'funding' });
    expect([cam.status, cam.body.error?.code]).toEqual([403, 'FORBIDDEN']);
    const khong = await call(kt, 'POST', Q2, { key: 'q2-khong-001', docDate: '2026-11-05', branchCode: 'HO', toBranchCode: 'NA', amount: 0, internalPurpose: 'funding' });
    expect([khong.status, khong.body.error?.code]).toEqual([400, 'VALIDATION_ERROR']);
    const trung = await call(kt, 'POST', Q2, { key: 'q2-trung-001', docDate: '2026-11-05', branchCode: 'HO', toBranchCode: 'HO', amount: M, internalPurpose: 'funding' });
    expect([trung.status, trung.body.error?.code]).toEqual([400, 'VALIDATION_ERROR']);
  });
});

describe('KHO08 — phiếu nhập kho: thủ kho thấy lượng, không thấy giá; lưu lại giữ giá', () => {
  const SKU = 'L3-HANG';
  let thuKho: TestCtx;
  let keToan: TestCtx;
  let ref: string;
  let docKey: string;
  beforeAll(async () => {
    K = await setupTenant();
    await ok(K, 'POST', '/api/v1/branches', { code: 'K3', name: 'Kho lane 3' }, 201);
    await ok(K, 'POST', '/api/v1/warehouses', { code: 'K3-1', branchCode: 'K3', name: 'Kho chính', isDefault: true }, 201);
    await ok(K, 'PUT', `/api/v1/catalog/products/${SKU}?new=1`, { name: 'Hàng lane 3', unit: 'Hộp', taxInCode: 'V08', units: [{ unit: 'Hộp', ratio: 1, isDefault: true }] });
    const tid = await tenantIdOf(K);
    await sql`INSERT INTO stock_purposes (tenant_id, code, name, direction, account_code, is_active) VALUES (${tid}, 'NK-L3', 'Nhập hàng thử lane 3', 'increase', '7118', true) ON CONFLICT DO NOTHING`.execute(db);
    keToan = await nguoiViTri(K, VI_TRI.keToanTruong); // thấy giá (kho:stock-value-read) + duyệt phiếu nhập (kho:adjustment-approve)
    thuKho = await nguoiViTri(K, VI_TRI.thuKho);
    const nk = (await ok(K, 'POST', '/api/v1/kho/phieu-nhap', { key: 'l3-kho08-0001-abc', docDate: '2026-12-02', branchCode: 'K3', purposeCode: 'NK-L3', description: 'Nhập thử',
      lines: [{ lineKey: '1', sku: SKU, name: 'Hàng lane 3', unit: 'Hộp', qty: 98, price: 103_000 }] })).data;
    docKey = nk.docKey;
    ref = nk.ref;
  }, 300_000);

  it('KHO08 thủ kho: danh sách và chi tiết không có giá, kế toán có; thủ kho sửa số lượng / ghi chú thì đơn giá giữ nguyên', async () => {
    const ds = await ok(thuKho, 'GET', '/api/v1/kho/phieu?huong=nhap&from=2026-12-01&to=2026-12-31');
    const r = ds.data.find((x: any) => x.ref === ref);
    expect(r, JSON.stringify(ds.data).slice(0, 300)).toMatchObject({ total: null, lines: 1 });
    expect(ds.meta.masked).toEqual(expect.arrayContaining(['total']));
    const ct = (await ok(thuKho, 'GET', `/api/v1/kho/phieu/chi-tiet?ref=${encodeURIComponent(ref)}`)).data;
    expect(ct.total).toBeNull();
    expect(ct.lines[0]).toMatchObject({ qty: 98, amount: null });
    expect(ct.noiDung.lines[0]).toMatchObject({ qty: 98, price: null });
    expect(ct.masked).toEqual(expect.arrayContaining(['total', 'lines.*.amount', 'noiDung.lines.*.price']));
    expect(JSON.stringify(ct)).not.toContain(String(98 * 103_000));

    const dsKt = await ok(keToan, 'GET', '/api/v1/kho/phieu?huong=nhap&from=2026-12-01&to=2026-12-31');
    expect(dsKt.data.find((x: any) => x.ref === ref).total).toBe(98 * 103_000);
    expect(dsKt.meta.masked).toEqual([]);
    const ctKt = (await ok(keToan, 'GET', `/api/v1/kho/phieu/chi-tiet?ref=${encodeURIComponent(ref)}`)).data;
    expect(ctKt.noiDung.lines[0].price).toBe(103_000);
    expect(ctKt.masked).toEqual([]);

    // Thủ kho sửa phiếu chờ duyệt: form gửi đơn giá 0 (ô giá bị che) — máy chủ giữ đơn giá đã lưu
    await ok(thuKho, 'POST', '/api/v1/kho/phieu-nhap', { key: 'l3-kho08-0001-abc', sua: true, docDate: '2026-12-02', branchCode: 'K3', purposeCode: 'NK-L3', description: 'Nhập thử — thủ kho đếm lại',
      lines: [{ lineKey: '1', sku: SKU, name: 'Hàng lane 3', unit: 'Hộp', qty: 100, price: 0 }] });
    const sau = (await ok(keToan, 'GET', `/api/v1/kho/phieu/chi-tiet?ref=${encodeURIComponent(ref)}`)).data;
    expect(sau.noiDung).toMatchObject({ description: 'Nhập thử — thủ kho đếm lại' });
    expect(sau.noiDung.lines[0]).toMatchObject({ qty: 100, price: 103_000 });
    expect(sau.total).toBe(100 * 103_000);

    // Duyệt rồi thủ kho lập điều chỉnh: giá vẫn theo phiếu trước
    await ok(keToan, 'POST', '/api/v1/kho/phieu-nhap/duyet', { docKey });
    const dc = (await ok(thuKho, 'POST', '/api/v1/kho/phieu-nhap', { key: 'l3-kho08-0002-abc', docDate: '2026-12-03', branchCode: 'K3', purposeCode: 'NK-L3', adjustOf: { docKey, reason: 'Đếm lại' },
      lines: [{ lineKey: '1', sku: SKU, name: 'Hàng lane 3', unit: 'Hộp', qty: 99, price: 0 }] })).data;
    const ctDc = (await ok(keToan, 'GET', `/api/v1/kho/phieu/chi-tiet?ref=${encodeURIComponent(dc.ref)}`)).data;
    expect(ctDc.noiDung.lines[0]).toMatchObject({ qty: 99, price: 103_000 });
  });
});
