// [2026-12-24 10:00 PM Nguyễn Văn Thủy] HOP-NHAT — lần hợp nhất: cấu hình loại trừ, kết quả Cộng / Loại trừ / Hợp nhất, duyệt, báo cáo dùng số chốt (đóng góp)
/**
 * docs/nghiep-vu/70-loai-tru-noi-bo.md mục "Lần hợp nhất". Dữ liệu: HO bán nội bộ cho NA 100 triệu (khớp); NA ghi phải thu QB 100, QB ghi phải trả NA 95 (Chưa khớp 5).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, nguoiViTri, setupTenant, type TestCtx } from './helpers.js';

const M = 1_000_000;
let ctx: TestCtx;
let ktt: TestCtx;
let tenantId: string;
let acc: Record<string, string>;
let bangId = 0;
const PHAM_VI = ['HO', 'NA', 'QB'];

const post = async (doc: Record<string, unknown>) => {
  const r = await call(ctx, 'POST', '/api/v1/documents', doc);
  expect(r.body.data?.status, JSON.stringify(r.body)).toBe('posted');
};
const voucher = async (branch: string, debit: string, credit: string, amount: number, partner: { debit?: string; credit?: string }) => {
  const r = await call(ctx, 'POST', '/api/v1/vouchers', { docType: 'manual', branchCode: branch, docDate: '2026-11-12', description: 'Ghi nội bộ', partnerCode: partner.debit ?? partner.credit,
    lines: [{ debitAccount: debit, creditAccount: credit, amount, ...(partner.debit ? { debitPartnerCode: partner.debit } : {}), ...(partner.credit ? { creditPartnerCode: partner.credit } : {}) }] });
  expect([200, 201], JSON.stringify(r.body)).toContain(r.status);
};
const lap = async (body: Record<string, unknown>, c: TestCtx = ctx) => call(c, 'POST', '/api/v1/ke-toan/hop-nhat', { period: '2026-11', unitCodes: PHAM_VI, eliminationDocumentId: bangId, ...body });
const tk = (rows: any[], code: string) => rows.find((x: any) => x.code === code);
const tb = async (codes: string[]) => {
  const r = await call(ctx, 'GET', `/api/v1/reports/trial-balance?from=2026-11-01&to=2026-11-30&branchCodes=${codes.join(',')}&loaiTruNoiBo=true`);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.data;
};

beforeAll(async () => {
  ctx = await setupTenant();
  ktt = await nguoiViTri(ctx);
  tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  for (const code of PHAM_VI) {
    const r = await call(ctx, 'POST', '/api/v1/branches', { code, name: `Chi nhánh ${code}`, accountingUnitCode: `DV-${code}` });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    await sql`INSERT INTO partners (tenant_id, code, name, kind) VALUES (${tenantId}::bigint, ${`CN-${code}`}, ${`Chi nhánh ${code}`}, 'internal')
      ON CONFLICT (tenant_id, code) DO NOTHING`.execute(db);
  }
  acc = Object.fromEntries((await sql<{ key: string; a: string }>`SELECT key, account_code AS a FROM posting_defaults WHERE tenant_id = ${tenantId}::bigint AND account_code <> ''`.execute(db)).rows.map((r) => [r.key, r.a]));
  await post({ docType: 'purchase', docKey: 'NM-HO', branchCode: 'HO', docNo: 'NM-HO', docDate: '2026-11-01', partner: { code: 'NCC01' },
    lines: [{ lineKey: '1', sku: 'SUA70', qty: 10, amountBeforeTax: 500 * M, taxCode: 'V08', taxAmount: 0 }], totals: { beforeTax: 500 * M, tax: 0, total: 500 * M } });
  await post({ docType: 'sale', docKey: 'XCN-NA', branchCode: 'HO', docNo: 'XCN-NA', docDate: '2026-11-03', reasonCode: 'XCN', partner: { code: 'CN-NA' },
    lines: [{ lineKey: '1', sku: 'SUA70', qty: 2, amountBeforeTax: 100 * M, taxCode: 'R08', taxAmount: 0 }], totals: { beforeTax: 100 * M, tax: 0, total: 100 * M } });
  await voucher('NA', '64278', acc.internal_payable!, 100 * M, { credit: 'CN-HO' });
  await voucher('NA', acc.internal_receivable!, '7118', 100 * M, { debit: 'CN-QB' });
  await voucher('QB', '64278', acc.internal_payable!, 95 * M, { credit: 'CN-NA' });

  // Bảng loại trừ kỳ 11 của phạm vi, đã duyệt
  const b = await call(ctx, 'POST', '/api/v1/ke-toan/loai-tru-noi-bo', { year: 2026, month: 11, branchCodes: PHAM_VI.join(',') });
  expect(b.status, JSON.stringify(b.body)).toBe(200);
  bangId = b.body.data.id;
  expect((await call(ctx, 'POST', `/api/v1/ke-toan/loai-tru-noi-bo/bang/${bangId}/gui-duyet`, {})).status).toBe(200);
  expect((await call(ktt, 'POST', `/api/v1/ke-toan/loai-tru-noi-bo/bang/${bangId}/duyet`, {})).status).toBe(200);
}, 180_000);
afterAll(async () => { await ctx.app.close(); });

describe('HOP-NHAT — lập lần hợp nhất', () => {
  it('thiếu / sai bảng loại trừ → báo lỗi tại ô; một chi nhánh → báo lỗi tại ô', async () => {
    const thieu = await call(ctx, 'POST', '/api/v1/ke-toan/hop-nhat', { period: '2026-11', unitCodes: PHAM_VI });
    expect(thieu.status).toBe(400);
    const nhap = await call(ctx, 'POST', '/api/v1/ke-toan/loai-tru-noi-bo', { year: 2026, month: 11, branchCodes: PHAM_VI.join(',') });
    const chuaDuyet = await lap({ eliminationDocumentId: nhap.body.data.id });
    expect(chuaDuyet.status).toBe(400);
    expect(JSON.stringify(chuaDuyet.body)).toMatch(/eliminationDocumentId/);
    const mot = await lap({ unitCodes: ['HO'] });
    expect(mot.status).toBe(400);
    expect(JSON.stringify(mot.body)).toMatch(/unitCodes/);
    expect(mot.body.error?.code ?? JSON.stringify(mot.body)).toMatch(/VALIDATION_ERROR/);
  });

  it('mặc định: loại bán nội bộ và phần khớp; cặp lệch giữ lại (chỉ loại 95, còn 5)', async () => {
    const r = await lap({});
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data).toMatchObject({ docNo: 'HN2611-1', lan: 1, status: 'nhap' });
    const d = (await call(ctx, 'GET', `/api/v1/ke-toan/hop-nhat/${r.body.data.id}`)).body.data;
    expect(d.options).toEqual({ cong_no: true, von: true, ban_noi_bo: true, dang_chuyen: true, lai_chua_thuc_hien: false });
    expect(tk(d.result.rows, '511')).toMatchObject({ cong: { credit: 100 * M }, loaiTru: { credit: 100 * M }, hopNhat: { credit: 0 } });
    expect(d.result.summary).toMatchObject({ unmatched: 5 * M, forced: 0 });
    expect(d.capLech).toEqual([expect.objectContaining({ unitA: 'DV-NA', unitB: 'DV-QB', kind: 'cong_no', state: 'chua_khop', decision: 'keep' })]);
    expect(d.bangLoaiTru).toMatchObject({ id: bangId, status: 'da_duyet' });
    const bd = (await sql<{ doc_type: string; status: string }>`SELECT doc_type, status FROM business_documents WHERE id = ${r.body.data.id}::bigint`.execute(db)).rows[0];
    expect(bd).toEqual({ doc_type: 'accounting.consolidation_run', status: 'draft' });
  });

  it('tắt bán nội bộ, cặp lệch chọn Loại trừ → doanh thu nội bộ giữ nguyên, cặp NA–QB loại hết', async () => {
    const r = await lap({ options: { ban_noi_bo: false }, pairDecisions: [{ unit_a: 'DV-NA', unit_b: 'DV-QB', kind: 'cong_no', decision: 'eliminate', note: 'QB ghi thiếu, đã báo' }] });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data.docNo).toBe('HN2611-2');
    const d = (await call(ctx, 'GET', `/api/v1/ke-toan/hop-nhat/${r.body.data.id}`)).body.data;
    expect(tk(d.result.rows, '511')).toMatchObject({ loaiTru: { credit: 0 }, hopNhat: { credit: 100 * M } });
    expect(d.result.summary.forced).toBe(5 * M);
    expect(d.capLech[0]).toMatchObject({ decision: 'eliminate', note: 'QB ghi thiếu, đã báo' });
    // Tính lại: bật lại bán nội bộ
    const tl = await call(ctx, 'POST', `/api/v1/ke-toan/hop-nhat/${r.body.data.id}/tinh-lai`, { unitCodes: PHAM_VI, eliminationDocumentId: bangId, options: {}, pairDecisions: [] });
    expect(tl.status, JSON.stringify(tl.body)).toBe(200);
    const d2 = (await call(ctx, 'GET', `/api/v1/ke-toan/hop-nhat/${r.body.data.id}`)).body.data;
    expect(tk(d2.result.rows, '511').hopNhat.credit).toBe(0);
    expect(d2.history.map((h: any) => h.action)).toEqual(['lap', 'tinh_lai']);
  });
});

describe('HOP-NHAT — duyệt và số trên báo cáo người xem', () => {
  it('chưa duyệt: báo cáo là số tạm', async () => {
    const d = await tb(PHAM_VI);
    expect(d.nguonLoaiTru).toEqual({ kind: 'tam' });
  });

  it('người lập không tự duyệt (409), kế toán không có quyền duyệt (403); kế toán trưởng duyệt → báo cáo dùng số chốt', async () => {
    const ds = (await call(ctx, 'GET', '/api/v1/ke-toan/hop-nhat?year=2026')).body.data.rows;
    const lan1 = ds.find((x: any) => x.docNo === 'HN2611-1');
    expect((await call(ctx, 'POST', `/api/v1/ke-toan/hop-nhat/${lan1.id}/gui-duyet`, {})).status).toBe(200);
    const tu = await call(ctx, 'POST', `/api/v1/ke-toan/hop-nhat/${lan1.id}/duyet`, {});
    expect(tu.status, JSON.stringify(tu.body)).toBe(409);
    expect(JSON.stringify(tu.body)).toMatch(/tự duyệt/);
    expect(JSON.stringify(tu.body)).toMatch(/CONFLICT/);
    const kt = await nguoiViTri(ctx, 'vitri-ke-toan-tong-hop');
    const cam = await call(kt, 'POST', `/api/v1/ke-toan/hop-nhat/${lan1.id}/duyet`, {});
    expect(cam.status).toBe(403);
    expect(JSON.stringify(cam.body)).toMatch(/FORBIDDEN/);
    const ok = await call(ktt, 'POST', `/api/v1/ke-toan/hop-nhat/${lan1.id}/duyet`, {});
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);

    const d = await tb(PHAM_VI);
    expect(d.nguonLoaiTru).toMatchObject({ kind: 'chot', docNo: 'HN2611-1' });
    expect(tk(d.rows, acc.internal_revenue!).tongHop.credit).toBe(0);
    // Khác tập chi nhánh → số tạm
    expect((await tb(['HO', 'NA'])).nguonLoaiTru).toEqual({ kind: 'tam' });
  });

  it('duyệt lần mới (tắt bán nội bộ) → lần cũ Bị thay, báo cáo theo lần mới', async () => {
    const r = await lap({ options: { ban_noi_bo: false } });
    const id = r.body.data.id;
    expect((await call(ctx, 'POST', `/api/v1/ke-toan/hop-nhat/${id}/gui-duyet`, {})).status).toBe(200);
    const tra = await call(ktt, 'POST', `/api/v1/ke-toan/hop-nhat/${id}/tra-lai`, { reason: '' });
    expect(tra.status).toBe(400);
    expect((await call(ktt, 'POST', `/api/v1/ke-toan/hop-nhat/${id}/duyet`, {})).status).toBe(200);
    const ds = (await call(ctx, 'GET', '/api/v1/ke-toan/hop-nhat?year=2026')).body.data.rows;
    expect(ds.find((x: any) => x.docNo === 'HN2611-1').status).toBe('thay_the');
    expect(ds.find((x: any) => x.id === id).status).toBe('da_duyet');
    const d = await tb(PHAM_VI);
    expect(d.nguonLoaiTru).toMatchObject({ kind: 'chot', docNo: r.body.data.docNo });
    expect(tk(d.rows, acc.internal_revenue!).tongHop.credit).toBe(100 * M);
    const n = (await sql<{ n: string }>`SELECT count(*)::text AS n FROM consolidation_runs WHERE tenant_id = ${tenantId}::bigint AND status = 'approved'`.execute(db)).rows[0]!.n;
    expect(n).toBe('1');
  });

  it('thiếu quyền xem → 403', async () => {
    const nv = await nguoiViTri(ctx, 'staff');
    expect((await call(nv, 'GET', '/api/v1/ke-toan/hop-nhat?year=2026')).status).toBe(403);
  });
});
