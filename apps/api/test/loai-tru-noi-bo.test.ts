// [2026-12-24 06:10 PM Nguyễn Văn Thủy] LOAI-TRU — bảng loại trừ nội bộ, ô loại trừ trên cân đối phát sinh / công nợ, danh sách Q2 (đóng góp)
/**
 * docs/nghiep-vu/70-loai-tru-noi-bo.md — ba quy tắc:
 *   (1) chỉ loại khi CẢ HAI bên trong phạm vi; (2) ghép theo cặp đơn vị × loại, gộp 136 lẫn 336; (3) lệch thì hiện (Đang chuyển / Chưa khớp), không tự cân.
 * Dữ liệu giả lập: HO, NA, HT, PT, QB mỗi chi nhánh một nhóm giá vốn DV-xx (chính sách mặc định cost_group).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, nguoiViTri, setupTenant, type TestCtx } from './helpers.js';

const M = 1_000_000;
let ctx: TestCtx;
let tenantId: string;
let acc: Record<string, string>;

const post = async (doc: Record<string, unknown>) => {
  const r = await call(ctx, 'POST', '/api/v1/documents', doc);
  expect(r.body.data?.status, JSON.stringify(r.body)).toBe('posted');
  return r.body.data;
};
const cash = (key: string, from: string, to: string, total: number, over: Record<string, unknown> = {}) => post({
  docType: 'cash_transfer', docKey: key, docNo: key, branchCode: from, toBranchCode: to, docDate: '2026-11-05', fromMethodCode: 'TM', toMethodCode: 'TM', status: 'received', totals: { total }, ...over,
});
const voucher = async (branch: string, debit: string, credit: string, amount: number, partner: { debit?: string; credit?: string }) => {
  const r = await call(ctx, 'POST', '/api/v1/vouchers', { docType: 'manual', branchCode: branch, docDate: '2026-11-12', description: 'Bên mua ghi nội bộ', partnerCode: partner.debit ?? partner.credit,
    lines: [{ debitAccount: debit, creditAccount: credit, amount, ...(partner.debit ? { debitPartnerCode: partner.debit } : {}), ...(partner.credit ? { creditPartnerCode: partner.credit } : {}) }] });
  expect([200, 201], JSON.stringify(r.body)).toContain(r.status);
};
const bang = async (branchCodes = '', c: TestCtx = ctx) => {
  const r = await call(c, 'GET', `/api/v1/ke-toan/loai-tru-noi-bo?year=2026&month=11${branchCodes ? `&branchCodes=${branchCodes}` : ''}`);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.data;
};
const dong = (d: any, a: string, b: string, kind: string) => d.rows.find((x: any) => x.unitA === a && x.unitB === b && x.kind === kind);
const o = (d: any, a: string, b: string) => d.cells.find((x: any) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
const tb = async (branchCodes: string) => {
  const r = await call(ctx, 'GET', `/api/v1/reports/trial-balance?from=2026-11-01&to=2026-11-30&branchCodes=${branchCodes}&loaiTruNoiBo=true`);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.data;
};
const tk = (d: any, code: string) => d.rows.find((x: any) => x.code === code);

beforeAll(async () => {
  ctx = await setupTenant();
  tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  for (const code of ['HO', 'NA', 'HT', 'PT', 'QB']) {
    const r = await call(ctx, 'POST', '/api/v1/branches', { code, name: `Chi nhánh ${code}`, accountingUnitCode: `DV-${code}` });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    // Đối tượng nội bộ CN-xx (cửa nạp tự tạo khi có chứng từ hai chi nhánh; phiếu kế toán tay cần có sẵn)
    await sql`INSERT INTO partners (tenant_id, code, name, kind) VALUES (${tenantId}::bigint, ${`CN-${code}`}, ${`Chi nhánh ${code}`}, 'internal')
      ON CONFLICT (tenant_id, code) DO NOTHING`.execute(db);
  }
  acc =Object.fromEntries((await sql<{ key: string; a: string }>`SELECT key, account_code AS a FROM posting_defaults WHERE tenant_id = ${tenantId}::bigint AND account_code <> ''`.execute(db)).rows.map((r) => [r.key, r.a]));

  // Bán nội bộ HO → NA 100 triệu (lý do XCN: Nợ 13681[CN-NA] / Có 51116; giá vốn nội bộ 6326 = giá bán). Bên mua NA ghi Có 33681[CN-HO].
  await post({ docType: 'purchase', docKey: 'NM-HO', branchCode: 'HO', docNo: 'NM-HO', docDate: '2026-11-01', partner: { code: 'NCC01' },
    lines: [{ lineKey: '1', sku: 'SUA70', qty: 10, amountBeforeTax: 500 * M, taxCode: 'V08', taxAmount: 0 }], totals: { beforeTax: 500 * M, tax: 0, total: 500 * M } });
  await post({ docType: 'sale', docKey: 'XCN-NA', branchCode: 'HO', docNo: 'XCN-NA', docDate: '2026-11-03', reasonCode: 'XCN', partner: { code: 'CN-NA' },
    lines: [{ lineKey: '1', sku: 'SUA70', qty: 2, amountBeforeTax: 100 * M, taxCode: 'R08', taxAmount: 0 }], totals: { beforeTax: 100 * M, tax: 0, total: 100 * M } });
  await voucher('NA', '64278', acc.internal_payable!, 100 * M, { credit: 'CN-HO' });

  // Cấp vốn HO → HT 50 triệu đã nhận; thu hộ: HO thu tiền khách của HT 20 triệu (HO Có 33681[CN-HT], HT Nợ 13681[CN-HO]).
  await cash('CT-HT', 'HO', 'HT', 50 * M);
  await post({ docType: 'customer_payment', docKey: 'PT-HO', branchCode: 'HO', docNo: 'PT-HO', docDate: '2026-11-06', partner: { code: 'KH01', name: 'Khách 01' }, methodCode: 'TM',
    lines: [{ lineKey: '1', amount: 20 * M, branchCode: 'HT' }], totals: { total: 20 * M } });
  // Cấp vốn HO → PT 30 triệu CHƯA nhận: chỉ bên chuyển ghi → "Đang chuyển".
  await cash('CT-PT', 'HO', 'PT', 30 * M, { status: 'sent' });
  // Lệch: NA ghi phải thu QB 100, QB ghi phải trả NA 95 → "Chưa khớp" 5.
  await voucher('NA', acc.internal_receivable!, '7118', 100 * M, { debit: 'CN-QB' });
  await voucher('QB', '64278', acc.internal_payable!, 95 * M, { credit: 'CN-NA' });
}, 180_000);
afterAll(async () => { await ctx.app.close(); });

describe('LOAI-TRU — ghép cặp', () => {
  it('bán nội bộ: doanh thu 51116 ↔ giá vốn 6326 của bên bán; công nợ 13681 ↔ 33681 hai bên — khớp', async () => {
    const d = await bang();
    expect(dong(d, 'DV-HO', 'DV-NA', 'ban_noi_bo')).toMatchObject({ amountA: 100 * M, amountB: 100 * M, matched: 100 * M, diff: 0, state: 'khop' });
    expect(dong(d, 'DV-HO', 'DV-NA', 'cong_no')).toMatchObject({ amountA: 100 * M, amountB: 100 * M, matched: 100 * M, state: 'khop' });
    expect(o(d, 'DV-HO', 'DV-NA')).toMatchObject({ state: 'khop', unmatched: 0 });
  });

  it('thu hộ ghép theo cặp: 13681 lẫn 33681 của HO–HT gộp một dòng (cấp vốn 50 − thu hộ 20 = 30 mỗi bên)', async () => {
    const d = await bang();
    const r = dong(d, 'DV-HO', 'DV-HT', 'cong_no');
    expect(r).toMatchObject({ amountA: 30 * M, amountB: 30 * M, matched: 30 * M, state: 'khop' });
    const tks = r.accounts.map((x: any) => `${x.pos}:${x.account}`).sort();
    expect(tks).toEqual([`a:${acc.internal_payable}`, `a:${acc.internal_receivable}`, `b:${acc.internal_payable}`, `b:${acc.internal_receivable}`].sort());
  });

  it('chuyển tiền chưa nhận → Đang chuyển (không tự cân)', async () => {
    const d = await bang();
    expect(dong(d, 'DV-HO', 'DV-PT', 'cong_no')).toMatchObject({ amountA: 30 * M, amountB: 0, matched: 0, inTransit: 30 * M, unmatched: 0, state: 'dang_chuyen' });
    expect(o(d, 'DV-HO', 'DV-PT')).toMatchObject({ state: 'dang_chuyen', inTransit: 30 * M });
  });

  it('lệch 100 / 95 → Chưa khớp 5, loại phần khớp 95', async () => {
    const d = await bang();
    expect(dong(d, 'DV-NA', 'DV-QB', 'cong_no')).toMatchObject({ amountA: 100 * M, amountB: 95 * M, matched: 95 * M, diff: 5 * M, unmatched: 5 * M, state: 'chua_khop' });
    expect(d.totals.unmatched).toBe(5 * M);
    // Bấm ô: chứng từ hai bên
    const c = await call(ctx, 'GET', '/api/v1/ke-toan/loai-tru-noi-bo/chi-tiet?from=2026-11-01&to=2026-11-30&a=DV-QB&b=DV-NA');
    expect(c.status, JSON.stringify(c.body)).toBe(200);
    expect(c.body.data.lines.map((l: any) => l.side).sort()).toEqual(['DV-NA', 'DV-QB']);
  });

  it('chỉ loại khi CẢ HAI bên trong phạm vi: phạm vi HO + NA không có cặp HO–HT', async () => {
    const d = await bang('HO,NA');
    expect(d.rows.every((x: any) => [x.unitA, x.unitB].every((u: string) => ['DV-HO', 'DV-NA'].includes(u)))).toBe(true);
    expect(dong(d, 'DV-HO', 'DV-NA', 'ban_noi_bo')).toBeTruthy();
  });
});

describe('LOAI-TRU — cân đối phát sinh có ô Loại trừ nội bộ', () => {
  it('chọn HO + NA: loại 51116, 6326, 13681, 33681 của cặp; Tổng hợp = Cộng − Loại trừ', async () => {
    const d = await tb('HO,NA');
    expect(d.loaiTruNoiBo).toMatchObject({ applied: true });
    expect(tk(d, acc.internal_revenue!)).toMatchObject({ credit: 100 * M, loaiTru: { credit: 100 * M }, tongHop: { credit: 0 } });
    expect(tk(d, acc.internal_cogs!)).toMatchObject({ debit: 100 * M, loaiTru: { debit: 100 * M }, tongHop: { debit: 0 } });
    // HO còn 13681 với PT (đang chuyển, PT ngoài phạm vi) và HT: chỉ phần của NA bị loại.
    expect(tk(d, acc.internal_receivable!).loaiTru.closingDebit).toBe(100 * M);
    expect(tk(d, acc.internal_payable!).loaiTru.closingCredit).toBe(100 * M);
    expect(d.totals.tongHop.debit).toBe(d.totals.debit - d.totals.loaiTru.debit);
  });

  it('chọn riêng HO: không loại gì', async () => {
    const d = await tb('HO');
    expect(d.loaiTruNoiBo).toMatchObject({ applied: false });
    expect(tk(d, acc.internal_revenue!).tongHop.credit).toBe(100 * M);
    expect(tk(d, acc.internal_revenue!).loaiTru.credit).toBe(0);
  });

  it('công nợ đối tượng HO + NA: dòng 13681[CN-NA] về 0 ở Tổng hợp, dòng chưa khớp còn nguyên', async () => {
    const r = await call(ctx, 'GET', `/api/v1/reports/partner-balances?account=*&from=2026-11-01&to=2026-11-30&branchCodes=HO,NA,QB&loaiTruNoiBo=true`);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const d = r.body.data;
    const na = d.rows.find((x: any) => x.accountCode === acc.internal_receivable && x.partnerCode === 'CN-NA');
    expect(na).toMatchObject({ closingDebit: 100 * M, tongHop: { closingDebit: 0 } });
    const qb = d.rows.find((x: any) => x.accountCode === acc.internal_receivable && x.partnerCode === 'CN-QB');
    expect(qb.tongHop.closingDebit).toBe(5 * M); // 95 khớp bị loại, 5 chưa khớp còn lại
    expect(d.loaiTruNoiBo.unmatched).toBe(5 * M);
  });
});

describe('LOAI-TRU — lập bảng, gửi duyệt, duyệt', () => {
  let id = 0;
  it('lập kỳ 11/2026, người lập gửi duyệt nhưng không tự duyệt; kế toán không có quyền duyệt; kế toán trưởng duyệt', async () => {
    const lap = await call(ctx, 'POST', '/api/v1/ke-toan/loai-tru-noi-bo', { year: 2026, month: 11 });
    expect(lap.status, JSON.stringify(lap.body)).toBe(200);
    id = lap.body.data.id;
    expect(lap.body.data).toMatchObject({ lan: 1, status: 'nhap' });
    const mot = await call(ctx, 'GET', `/api/v1/ke-toan/loai-tru-noi-bo/bang/${id}`);
    expect(mot.status, JSON.stringify(mot.body)).toBe(200);
    expect(mot.body.data.rows.find((x: any) => x.unitA === 'DV-NA' && x.unitB === 'DV-QB')).toMatchObject({ matched: 95 * M, state: 'chua_khop' });
    const bd = (await sql<{ doc_type: string; status: string }>`SELECT doc_type, status FROM business_documents WHERE tenant_id = ${tenantId}::bigint AND id = ${id}::bigint`.execute(db)).rows[0];
    expect(bd).toEqual({ doc_type: 'accounting.internal_elimination', status: 'draft' });

    expect((await call(ctx, 'POST', `/api/v1/ke-toan/loai-tru-noi-bo/bang/${id}/gui-duyet`, {})).status).toBe(200);
    const tu = await call(ctx, 'POST', `/api/v1/ke-toan/loai-tru-noi-bo/bang/${id}/duyet`, {});
    expect(tu.status, JSON.stringify(tu.body)).toBe(409);
    expect(JSON.stringify(tu.body)).toMatch(/tự duyệt/);
    const kt = await nguoiViTri(ctx, 'vitri_ke_toan_tong_hop');
    expect((await call(kt, 'POST', `/api/v1/ke-toan/loai-tru-noi-bo/bang/${id}/duyet`, {})).status).toBe(403);
    const ktt = await nguoiViTri(ctx);
    const ok = await call(ktt, 'POST', `/api/v1/ke-toan/loai-tru-noi-bo/bang/${id}/duyet`, {});
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(ok.body.data.status).toBe('da_duyet');
    expect((await sql<{ status: string }>`SELECT status FROM business_documents WHERE id = ${id}::bigint`.execute(db)).rows[0]!.status).toBe('approved');
    // Không ghi sổ: không bút toán nào sinh từ bảng
    const n = (await sql<{ n: string }>`SELECT count(*)::text AS n FROM internal_elimination_lines WHERE document_id = ${id}::bigint`.execute(db)).rows[0]!.n;
    expect(Number(n)).toBeGreaterThan(0);
  });

  it('lập lại kỳ đã có = lần mới, giữ lần cũ; trả lại phải ghi lý do', async () => {
    const lap = await call(ctx, 'POST', '/api/v1/ke-toan/loai-tru-noi-bo', { year: 2026, month: 11 });
    expect(lap.body.data.lan).toBe(2);
    await call(ctx, 'POST', `/api/v1/ke-toan/loai-tru-noi-bo/bang/${lap.body.data.id}/gui-duyet`, {});
    const ktt = await nguoiViTri(ctx);
    expect((await call(ktt, 'POST', `/api/v1/ke-toan/loai-tru-noi-bo/bang/${lap.body.data.id}/tra-lai`, { reason: '' })).status).toBe(400);
    expect((await call(ktt, 'POST', `/api/v1/ke-toan/loai-tru-noi-bo/bang/${lap.body.data.id}/tra-lai`, { reason: 'Đối chiếu lại QB' })).status).toBe(200);
    const d = await bang();
    expect(d.versions.map((v: any) => [v.lan, v.status])).toEqual([[2, 'tra_lai'], [1, 'da_duyet']]);
  });

  it('thiếu quyền xem → 403', async () => {
    const nv = await nguoiViTri(ctx, 'staff');
    expect((await call(nv, 'GET', '/api/v1/ke-toan/loai-tru-noi-bo?year=2026&month=11')).status).toBe(403);
  });
});

describe('LOAI-TRU — danh sách phiếu chuyển tiền Q2', () => {
  it('lọc Chờ xác nhận / Đã xác nhận, tìm nhanh, mục đích, dòng tổng; xác nhận đã nhận → cặp HO–PT khớp', async () => {
    const cho = await call(ctx, 'GET', '/api/v1/quy/chuyen-tien?from=2026-11-01&to=2026-11-30&receipt=waiting');
    expect(cho.status, JSON.stringify(cho.body)).toBe(200);
    expect(cho.body.data.rows.map((r: any) => r.docNo)).toEqual(['CT-PT']);
    expect(cho.body.data.totals).toEqual({ count: 1, total: 30 * M });
    expect(cho.body.data.rows[0]).toMatchObject({ purposeName: 'Chuyển tiền', toBranchCode: 'PT' });
    const tim = await call(ctx, 'GET', '/api/v1/quy/chuyen-tien?from=2026-11-01&to=2026-11-30&receipt=all&search=ht');
    expect(tim.body.data.rows.map((r: any) => r.docNo)).toEqual(['CT-HT']);

    const xn = await call(ctx, 'POST', '/api/v1/documents/confirm-receipts', { ids: [cho.body.data.rows[0].id], note: 'Ngày nhận 06/11/2026' });
    expect(xn.status, JSON.stringify(xn.body)).toBe(200);
    expect(xn.body.data.confirmed).toBe(1);
    const da = await call(ctx, 'GET', '/api/v1/quy/chuyen-tien?from=2026-11-01&to=2026-11-30&receipt=confirmed');
    expect(da.body.data.rows.map((r: any) => r.docNo).sort()).toEqual(['CT-HT', 'CT-PT']);
    expect(o(await bang(), 'DV-HO', 'DV-PT')).toMatchObject({ state: 'khop', matched: 30 * M });
  });
});

// [2026-12-24 07:00 PM Nguyễn Văn Thủy] LOAI-TRU — đầu đọc sổ thuế: chuyển kho khác MST gộp ngày × cặp chi nhánh (đóng góp)
describe('Dữ liệu cho sổ thuế', () => {
  const base = '/api/v1/ke-toan/so-thue/chuyen-kho-khac-mst';
  const ck = async (to: string, qty: number, extra: Record<string, unknown> = {}) => {
    const r = await call(ctx, 'POST', '/api/v1/kho/transfers', { docDate: '2026-11-20', fromBranchCode: 'TX1', toBranchCode: to, lines: [{ lineKey: 'a', sku: 'TXA', name: 'Hàng thuế A', unit: 'Hộp', qty }], ...extra });
    expect([200, 201], JSON.stringify(r.body)).toContain(r.status);
    return r.body.data as { id: string; docNo: string };
  };
  const ds = async () => {
    const r = await call(ctx, 'GET', `${base}?from=2026-11-20&to=2026-11-20&branchCodes=TX1`);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    return r.body.data;
  };
  let p1: { id: string; docNo: string };

  beforeAll(async () => {
    for (const [code, taxCode] of [['TX1', '0101234567'], ['TX2', '0109876543'], ['TX3', '0101234567']] as const) {
      const r = await call(ctx, 'POST', '/api/v1/branches', { code, name: `Chi nhánh ${code}`, taxCode });
      expect(r.status, JSON.stringify(r.body)).toBe(201);
      const w = await call(ctx, 'POST', '/api/v1/warehouses', { code: `${code}-K`, branchCode: code, name: `Kho ${code}`, isDefault: true });
      expect([200, 201], JSON.stringify(w.body)).toContain(w.status);
    }
    await post({ docType: 'purchase', docKey: 'NM-TX1', branchCode: 'TX1', docNo: 'NM-TX1', docDate: '2026-10-15', partner: { code: 'NCC01' },
      lines: [{ lineKey: '1', sku: 'TXA', name: 'Hàng thuế A', unit: 'Hộp', qty: 100, amountBeforeTax: 5 * M, taxCode: 'V08', taxAmount: 0 }], totals: { beforeTax: 5 * M, tax: 0, total: 5 * M } });
    // Lần tính giá vốn tháng 10 → phiếu tháng 11 ghi sổ kèm giá vốn ước tính (tạm tính) 50.000 / hộp
    const gv = await call(ctx, 'POST', '/api/v1/inventory/costing', { period: '2026-10' });
    expect(gv.status, JSON.stringify(gv.body)).toBeLessThan(300);
    p1 = await ck('TX2', 10);
    await ck('TX2', 5);
    await ck('TX3', 3); // cùng MST
    await ck('TX2', 7, { mode: 'draft' }); // nháp
  }, 120_000);

  it('hai phiếu khác MST cùng ngày → một nhóm; cộng đúng; đơn giá = giá vốn đầu xuất; cùng MST / nháp không có', async () => {
    const d = await ds();
    expect(d.groups).toHaveLength(1);
    const g = d.groups[0];
    expect(g).toMatchObject({ key: 'ck-mst:2026-11-20:TX1:TX2', date: '2026-11-20', from: { branchCode: 'TX1', taxId: '0101234567' }, to: { branchCode: 'TX2', taxId: '0109876543' },
      totalQty: 15, totalAmount: 750_000 });
    expect(g.docs).toHaveLength(2);
    expect(g.docs.map((x: any) => x.qty).sort((a: number, b: number) => a - b)).toEqual([5, 10]);
    expect(g.docs.every((x: any) => x.status === 'shipped' && x.receivedQty === 0)).toBe(true);
    expect(g.lines).toEqual([{ sku: 'TXA', name: 'Hàng thuế A', unit: 'Hộp', qty: 15, unitCost: 50_000, amount: 750_000 }]);
    expect(g.versionHash).toMatch(/^[a-f0-9]{64}$/);
    const mot = await call(ctx, 'GET', `${base}/${encodeURIComponent(g.key)}`);
    expect(mot.status, JSON.stringify(mot.body)).toBe(200);
    expect(mot.body.data.versionHash).toBe(g.versionHash);
    expect((await call(ctx, 'GET', `${base}/${encodeURIComponent('ck-mst:2026-11-20:TX1:TX3')}`)).status).toBe(404);
  });

  // [2026-12-31 09:25 AM Nguyễn Văn Thủy] GHI-SO-CHOT — BỎ: phiếu chuyển kho đã duyệt cuối là chốt, không còn lập điều chỉnh (đóng góp)
  it.skip('điều chỉnh phiếu (10 → 8) → versionHash đổi, số và tiền theo phiên bản mới', async () => {
    const truoc = (await ds()).groups[0];
    const r1 = await call(ctx, 'POST', `/api/v1/kho/transfers/${p1.id}/adjust`, { reason: 'Xuất nhầm số lượng, đúng là 8' });
    expect([200, 201], JSON.stringify(r1.body)).toContain(r1.status);
    const r2 = await call(ctx, 'PUT', `/api/v1/kho/transfers/${p1.id}`, { docDate: '2026-11-20', fromBranchCode: 'TX1', toBranchCode: 'TX2', lines: [{ lineKey: 'a', sku: 'TXA', name: 'Hàng thuế A', unit: 'Hộp', qty: 8 }] });
    expect([200, 201], JSON.stringify(r2.body)).toContain(r2.status);
    const r3 = await call(ctx, 'POST', `/api/v1/kho/transfers/${p1.id}/adjust-approve`, {});
    expect([200, 201], JSON.stringify(r3.body)).toContain(r3.status);
    const sau = (await ds()).groups[0];
    expect(sau.key).toBe(truoc.key);
    expect(sau.versionHash).not.toBe(truoc.versionHash);
    expect(sau).toMatchObject({ totalQty: 13, totalAmount: 650_000 });
    expect(sau.docs.find((x: any) => x.docNo === p1.docNo).version).toBeGreaterThan(truoc.docs.find((x: any) => x.docNo === p1.docNo).version);
  });

  it('thiếu quyền → 403', async () => {
    const nv = await nguoiViTri(ctx, 'staff');
    expect((await call(nv, 'GET', `${base}?from=2026-11-20&to=2026-11-20`)).status).toBe(403);
  });
});

// [2026-12-24 09:50 PM Nguyễn Văn Thủy] HOP-NHAT — chuyển kho chưa nhận xếp "Đang chuyển" theo trạng thái thật của phiếu (kể cả giá vốn tháng), nhận xong → Khớp (đóng góp)
describe('LOAI-TRU — hàng chuyển kho chưa nhận', () => {
  let phieu: { id: string; docNo: string };
  const capKho = async () => dong(await bang('KA,KB'), 'DV-KA', 'DV-KB', 'cong_no');

  beforeAll(async () => {
    for (const code of ['KA', 'KB']) {
      const r = await call(ctx, 'POST', '/api/v1/branches', { code, name: `Chi nhánh ${code}`, accountingUnitCode: `DV-${code}` });
      expect(r.status, JSON.stringify(r.body)).toBe(201);
      const w = await call(ctx, 'POST', '/api/v1/warehouses', { code: `${code}-K`, branchCode: code, name: `Kho ${code}`, isDefault: true });
      expect([200, 201], JSON.stringify(w.body)).toContain(w.status);
    }
    await post({ docType: 'purchase', docKey: 'NM-KA', branchCode: 'KA', docNo: 'NM-KA', docDate: '2026-10-16', partner: { code: 'NCC01' },
      lines: [{ lineKey: '1', sku: 'KHA', name: 'Hàng chuyển A', unit: 'Hộp', qty: 100, amountBeforeTax: 10 * M, taxCode: 'V08', taxAmount: 0 }], totals: { beforeTax: 10 * M, tax: 0, total: 10 * M } });
    const gv = await call(ctx, 'POST', '/api/v1/inventory/costing', { period: '2026-10' });
    expect(gv.status, JSON.stringify(gv.body)).toBeLessThan(300);
    const r = await call(ctx, 'POST', '/api/v1/kho/transfers', { docDate: '2026-11-21', fromBranchCode: 'KA', toBranchCode: 'KB', lines: [{ lineKey: 'a', sku: 'KHA', name: 'Hàng chuyển A', unit: 'Hộp', qty: 10 }] });
    expect([200, 201], JSON.stringify(r.body)).toContain(r.status);
    phieu = r.body.data;
  }, 120_000);

  it('phiếu đã xuất chưa nhận: chỉ đầu xuất ghi 13681 → Đang chuyển, không phải Chưa khớp', async () => {
    const p = await capKho();
    expect(p, 'phải có cặp công nợ KA–KB').toBeTruthy();
    expect(p).toMatchObject({ amountB: 0, matched: 0, unmatched: 0, state: 'dang_chuyen' });
    expect(Math.abs(p.amountA)).toBeGreaterThan(0);
    expect(p.inTransit).toBe(Math.abs(p.amountA));
  });

  it('tính giá vốn tháng (dòng giá vốn tháng không mang số phiếu) → vẫn Đang chuyển', async () => {
    const gv = await call(ctx, 'POST', '/api/v1/inventory/costing', { period: '2026-11' });
    expect(gv.status, JSON.stringify(gv.body)).toBeLessThan(300);
    const p = await capKho();
    expect(p).toMatchObject({ unmatched: 0, state: 'dang_chuyen' });
  });

  it('bên nhận xác nhận nhận đủ → Khớp', async () => {
    const r = await call(ctx, 'POST', `/api/v1/kho/transfers/${phieu.id}/receive`, { receivedDate: '2026-11-25', lines: [{ lineKey: 'a', receivedQty: 10 }], note: 'Nhận đủ' });
    expect([200, 201], JSON.stringify(r.body)).toContain(r.status);
    const p = await capKho();
    expect(p).toMatchObject({ unmatched: 0, inTransit: 0, state: 'khop' });
  });
});
