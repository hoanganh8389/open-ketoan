/**
 * [2026-12-14 06:30 PM Nguyễn Văn Thủy] UXMH — CHI PHÍ CHỜ PHÂN BỔ THEO HỢP ĐỒNG (tài liệu docs/nghiep-vu/56), tình huống nghiệm thu 01–06 của bản "Flow và mockup":
 *   kỳ thanh toán hợp đồng thuê → thẻ ACC23 (66.000.000, 6 tháng, từ 26/07) → ACC23 / ACC31 cùng số dự kiến → ghi sổ từng tháng → bỏ ghi sổ theo thứ tự kỳ.
 *   Năm dời sang 2026 (tài liệu dùng 2027). Số tháng: 07 = 6/31 × 11.000.000 = 2.129.032; 08–12 mỗi tháng 11.000.000; 01 = 8.870.968 (đóng góp)
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
const HD = 'UHKH';
beforeAll(async () => {
  ctx = await setupTenant();
  expect((await call(ctx, 'PUT', '/api/v1/partners/DO-VAN-LUYEN', { name: 'Đỗ Văn Luyện', kind: 'supplier' })).status).toBe(200);
  expect((await call(ctx, 'PUT', `/api/v1/dimensions/contract/${HD}`, { name: 'Thuê nhà, mặt bằng', extra: { type: 'rent', partnerCode: 'DO-VAN-LUYEN', signedDate: '2026-07-01', endDate: '2031-07-31', value: 1470000000 } })).status).toBe(200);
});
afterAll(async () => { await ctx.app.close(); });

const ky = async (period: string) => {
  const r = await call(ctx, 'GET', `/api/v1/assets/ky?period=${period}&kind=prepaid`);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.data.rows.find((x: { code: string }) => x.code === 'TT-THUE-01');
};
const xem = async (period: string) => {
  const r = await call(ctx, 'GET', `/api/v1/assets/depreciation/preview?period=${period}`);
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.data.items.find((x: { code: string }) => x.code === 'TT-THUE-01');
};
/** Trạng thái chứng từ khấu hao / phân bổ của tháng ở sổ chứng từ chung (asset.depreciation). */
const soCt = async (soPhieu: string) => (await sql<{ status: string }>`SELECT d.status FROM business_documents d JOIN tenants t ON t.id = d.tenant_id
  WHERE t.code = ${ctx.tenantCode} AND d.doc_type = 'asset.depreciation' AND d.doc_no = ${soPhieu}`.execute(db)).rows.map((r) => r.status);
const ghi = (period: string) => call(ctx, 'POST', '/api/v1/assets/depreciation', { period });

/** Phiếu kế toán đã ghi sổ Nợ 24218 / Có phải trả của một NCC (nguồn ghi nhận của kỳ). */
const lapNguon = async (docNo: string, ncc: string, amount: number) => {
  const phaiTra = ((await call(ctx, 'GET', '/api/v1/posting/defaults')).body.data as { key: string; accountCode: string }[]).find((x) => x.key === 'payable')!.accountCode;
  const voucher = { docType: 'manual', branchCode: 'CN01', docDate: '2026-07-26', docNo, description: `Tiền thuê ${docNo}`, partnerCode: ncc,
    lines: [{ debitAccount: '24218', creditAccount: phaiTra, amount, partnerCode: ncc, creditPartnerCode: ncc, description: 'Tiền thuê nhà 6 tháng' }] };
  const r = await call(ctx, 'POST', '/api/v1/vouchers/import', { dryRun: false, vouchers: [{ rows: [1], voucher }] });
  expect(r.body.data.vouchers[0].ok, JSON.stringify(r.body)).toBe(true);
  const ds = (await call(ctx, 'GET', '/api/v1/documents?docType=manual&status=pending&pageSize=100')).body.data as { id: string; docNo: string }[];
  expect((await call(ctx, 'POST', `/api/v1/vouchers/${ds.find((d) => d.docNo === docNo)!.id}/approve`, {})).status).toBe(200);
};

describe('Chi phí chờ phân bổ theo hợp đồng', () => {
  it('000 · kỳ lập từ bản scan chỉ có diễn giải "Kỳ 1: dd/mm/yyyy – dd/mm/yyyy" → tự có thời gian sử dụng', async () => {
    expect((await call(ctx, 'PUT', `/api/v1/contracts/${HD}/schedules`, { schedules: [{ seq: 1, dueDate: '2027-08-04', amount: 66000000, description: 'Kỳ 1: 26/07/2027 – 25/01/2028' }] })).status).toBe(200);
    const g = await call(ctx, 'GET', `/api/v1/contracts/${HD}/schedules`); expect(g.status, JSON.stringify(g.body)).toBe(200);
    expect(g.body.data[0]).toMatchObject({ serviceFrom: '2027-07-26', serviceTo: '2028-01-25' });
  });
  it('00 · bước 2 nguồn ghi nhận: chưa có chứng từ Nợ 242 của NCC → kỳ không có nguồn; có rồi → kỳ thấy nguồn; nguồn lọc theo NCC hợp đồng', async () => {
    expect((await call(ctx, 'PUT', `/api/v1/contracts/${HD}/schedules`, { schedules: [{ seq: 1, dueDate: '2026-08-04', amount: 66000000, serviceFrom: '2026-07-26', serviceTo: '2027-01-25' }] })).status).toBe(200);
    expect((await call(ctx, 'GET', `/api/v1/contracts/${HD}/schedules`)).body.data[0].sources).toEqual([]);
    expect((await call(ctx, 'PUT', '/api/v1/partners/NCC-KHAC', { name: 'Nhà cung cấp khác', kind: 'supplier' })).status).toBe(200);
    await lapNguon('PK-KHAC-01', 'NCC-KHAC', 5000000);
    expect((await call(ctx, 'GET', `/api/v1/contracts/${HD}/schedules`)).body.data[0].sources).toEqual([]);
    await lapNguon('PK27-000018', 'DO-VAN-LUYEN', 66000000);
    expect((await call(ctx, 'GET', `/api/v1/contracts/${HD}/schedules`)).body.data[0].sources).toEqual([expect.objectContaining({ docNo: 'PK27-000018', amount: 66000000 })]);
    const loc = (await call(ctx, 'GET', '/api/v1/assets/from-purchases?kind=prepaid&partnerCode=DO-VAN-LUYEN')).body.data as { docNo: string }[];
    expect(loc.map((x) => x.docNo)).toEqual(['PK27-000018']);
  });

  it('01 · kỳ thanh toán có thời gian sử dụng; thẻ lập từ kỳ lưu hợp đồng + số kỳ; lịch thanh toán thấy thẻ đã liên kết', async () => {
    const lich = await call(ctx, 'PUT', `/api/v1/contracts/${HD}/schedules`, { schedules: [
      { seq: 1, dueDate: '2026-08-04', amount: 66000000, description: 'Kỳ 1', serviceFrom: '2026-07-26', serviceTo: '2027-01-25' },
      { seq: 2, dueDate: '2027-02-04', amount: 66000000, description: 'Kỳ 2', serviceFrom: '2027-01-26', serviceTo: '2027-07-25' },
    ] });
    expect(lich.status, JSON.stringify(lich.body)).toBe(200);
    // Ngày sử dụng đến trước ngày từ → từ chối.
    expect((await call(ctx, 'PUT', `/api/v1/contracts/${HD}/schedules`, { schedules: [{ seq: 1, dueDate: '2026-08-04', amount: 1, serviceFrom: '2026-07-26', serviceTo: '2026-07-01' }] })).status).toBe(400);
    // Kỳ không có trong lịch → thẻ không lưu được.
    const sai = await call(ctx, 'POST', '/api/v1/assets', { code: 'TT-SAI', name: 'Sai kỳ', kind: 'prepaid', branchCode: 'CN01', startDate: '2026-07-26', originalCost: 1000, usefulLifeMonths: 6,
      depreciationAccount: '24218', expenseAccount: '6424', contractCode: HD, contractSeq: 9 });
    expect(sai.status).toBe(400);
    const the = await call(ctx, 'POST', '/api/v1/assets', { code: 'TT-THUE-01', name: 'Chi phí thuê nhà, mặt bằng', kind: 'prepaid', branchCode: 'CN01', startDate: '2026-07-26',
      originalCost: 66000000, usefulLifeMonths: 6, depreciationAccount: '24218', expenseAccount: '6424', contractCode: HD, contractSeq: 1 });
    expect(the.status, JSON.stringify(the.body)).toBe(201);
    const ds = (await call(ctx, 'GET', `/api/v1/contracts/${HD}/schedules`)).body.data;
    expect(ds[0]).toMatchObject({ seq: 1, serviceFrom: '2026-07-26', serviceTo: '2027-01-25', cards: [{ code: 'TT-THUE-01' }] });
    expect(ds[1].cards).toEqual([]);
    const card = (await call(ctx, 'GET', '/api/v1/assets?code=TT-THUE-01')).body.data[0];
    expect(card).toMatchObject({ contractCode: HD, contractSeq: 1 });
    // Bỏ kỳ đã có thẻ khỏi lịch → chặn (mất truy vết).
    const bo = await call(ctx, 'PUT', `/api/v1/contracts/${HD}/schedules`, { schedules: [{ seq: 2, dueDate: '2027-02-04', amount: 66000000 }] });
    expect(bo.status).toBe(400);
    expect(JSON.stringify(bo.body)).toContain('TT-THUE-01');
    // Huỷ kỳ đã có thẻ → chặn.
    const huy = await call(ctx, 'PATCH', `/api/v1/contract-schedules/${ds[0].id}`, { status: 'cancelled' });
    expect(huy.status).toBe(400);
    expect(JSON.stringify(huy.body)).toContain('TT-THUE-01');
  });

  it('02 · lịch thẻ đúng số tài liệu; xem trước tháng 07 = ACC23 dự kiến, không ghi gì', async () => {
    const plan = (await call(ctx, 'GET', '/api/v1/assets/TT-THUE-01/plan')).body.data;
    expect(plan.months.map((m: { period: string; scheduled: number }) => [m.period, m.scheduled])).toEqual([
      ['2026-07', 2129032], ['2026-08', 11000000], ['2026-09', 11000000], ['2026-10', 11000000], ['2026-11', 11000000], ['2026-12', 11000000], ['2027-01', 8870968]]);
    expect(plan.months.at(-1)).toMatchObject({ scheduledAccumulated: 66000000, scheduledRemaining: 0 });
    const x = await xem('2026-07');
    expect(x).toMatchObject({ amount: 2129032, posted: 0 });
    expect(await ky('2026-07')).toMatchObject({ duKien: 2129032, daGhi: 0, luyKe: 0, conTheoSo: 66000000 });
    // Xem trước không ghi gì: vẫn chưa có số trích.
    expect(await xem('2026-07')).toMatchObject({ posted: 0 });
  });

  it('03 · ghi tháng 07 rồi 08: dự kiến về 0, đã ghi = thực tế, còn theo sổ giảm dần; tháng 09 chỉ phát sinh khi chạy 09', async () => {
    expect((await ghi('2026-07')).status).toBe(200);
    expect(await ky('2026-07')).toMatchObject({ duKien: 0, daGhi: 2129032, luyKe: 2129032, conTheoSo: 63870968 });
    // Mốc số liệu tháng 08 theo tài liệu: Đã ghi 0 · Dự kiến 11.000.000 · Còn theo sổ 63.870.968 · Còn dự kiến 52.870.968.
    expect(await ky('2026-08')).toMatchObject({ daGhi: 0, duKien: 11000000, conTheoSo: 63870968, conDuKien: 52870968 });
    expect(await xem('2026-08')).toMatchObject({ amount: 11000000, posted: 0 });
    const r = await ghi('2026-08');
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(await ky('2026-08')).toMatchObject({ daGhi: 11000000, duKien: 0, conTheoSo: 52870968 });
    expect(await ky('2026-09')).toMatchObject({ daGhi: 0, duKien: 11000000 });
    // Chứng từ tháng nằm ở sổ chứng từ chung (asset.depreciation), có số KH mm/yyyy <chi nhánh>.
    expect((await xem('2026-08')).postedDocNo).toBe('KH 08/2026 CN01');
    expect(await soCt('KH 08/2026 CN01')).toEqual(['done']);
  });

  it('04 · ghi lại tháng 07 khi 08 đã ghi: số không đổi thì được; bỏ ghi sổ tháng 07 khi 08 đã ghi thì chặn', async () => {
    expect((await ghi('2026-07')).status).toBe(200);
    const bo = await call(ctx, 'POST', '/api/v1/assets/depreciation/unpost', { period: '2026-07' });
    expect(bo.status).toBe(400);
    expect(JSON.stringify(bo.body)).toContain('08/2026');
  });

  // [2026-12-14 03:00 PM Nguyễn Văn Thủy] CPTT — thẻ đã ghi sổ: đổi giá trị / kỳ thì chặn, phải Bỏ ghi sổ trước; đổi tên vẫn được
  it('04b · thẻ theo hợp đồng đã ghi sổ: không đổi giá trị / kỳ thanh toán, đổi tên được', async () => {
    const goc = { code: 'TT-THUE-01', name: 'Chi phí thuê nhà, mặt bằng', kind: 'prepaid', branchCode: 'CN01', startDate: '2026-07-26',
      originalCost: 66000000, usefulLifeMonths: 6, depreciationAccount: '24218', expenseAccount: '6424', contractCode: HD, contractSeq: 1 };
    const doiTien = await call(ctx, 'PUT', '/api/v1/assets/TT-THUE-01', { ...goc, originalCost: 60000000 });
    expect(doiTien.status).toBe(409);
    expect(JSON.stringify(doiTien.body)).toContain('Bỏ ghi sổ');
    expect((await call(ctx, 'PUT', '/api/v1/assets/TT-THUE-01', { ...goc, contractSeq: 2 })).status).toBe(409);
    expect((await call(ctx, 'PUT', '/api/v1/assets/TT-THUE-01', { ...goc, name: 'Chi phí thuê nhà kỳ 1' })).status).toBe(200);
  });

  it('05 · bỏ ghi sổ theo thứ tự kỳ: 08 rồi 07 — chứng từ huỷ, số về dự kiến; ghi lại 07, 08 ra đúng số', async () => {
    const b8 = await call(ctx, 'POST', '/api/v1/assets/depreciation/unpost', { period: '2026-08' });
    expect(b8.status, JSON.stringify(b8.body)).toBe(200);
    expect(b8.body.data.docNos).toEqual(['KH 08/2026 CN01']);
    expect(await soCt('KH 08/2026 CN01')).toEqual(['cancelled']);
    expect(await ky('2026-08')).toMatchObject({ daGhi: 0, duKien: 11000000, conTheoSo: 63870968 });
    expect((await call(ctx, 'POST', '/api/v1/assets/depreciation/unpost', { period: '2026-08' })).status).toBe(400); // đã bỏ rồi
    expect((await call(ctx, 'POST', '/api/v1/assets/depreciation/unpost', { period: '2026-07' })).status).toBe(200);
    expect(await ky('2026-07')).toMatchObject({ daGhi: 0, duKien: 2129032, luyKe: 0 });
    for (const p of ['2026-07', '2026-08']) expect((await ghi(p)).status).toBe(200);
    expect(await ky('2026-08')).toMatchObject({ daGhi: 11000000, conTheoSo: 52870968 });
  });

  it('06 · tháng thiếu: bỏ qua 09 – 12 rồi xem tháng 01: cảnh báo tháng thiếu, dự kiến không dồn; bật dồn thì tách phần bổ sung; kỳ cuối luỹ kế = 66.000.000', async () => {
    const t1 = await ky('2027-01');
    expect(t1.thieu).toMatchObject({ firstMissing: '2026-09', months: 4 });
    const don = (await call(ctx, 'GET', '/api/v1/assets/depreciation/preview?period=2027-01&catchUp=true')).body.data.items.find((x: { code: string }) => x.code === 'TT-THUE-01');
    expect(don.catchUp).toBe(44000000);
    expect(don.amount).toBe(44000000 + 8870968);
    for (const p of ['2026-09', '2026-10', '2026-11', '2026-12', '2027-01']) expect((await ghi(p)).status).toBe(200);
    expect(await ky('2027-01')).toMatchObject({ luyKe: 66000000, conTheoSo: 0, thieu: null });
  });

  it('07 · luồng thật, không phiếu tay: yêu cầu thanh toán từ kỳ (TK Nợ 24218) → duyệt → chi tiền → kỳ tự có nguồn; chủ nhà có 2 hợp đồng không ghép nhầm', async () => {
    expect((await call(ctx, 'PUT', '/api/v1/dimensions/contract/UHKH-2', { name: 'Thuê kho', extra: { type: 'rent', partnerCode: 'DO-VAN-LUYEN', signedDate: '2026-07-01', endDate: '2030-07-31', value: 66000000 } })).status).toBe(200);
    expect((await call(ctx, 'PUT', '/api/v1/contracts/UHKH-2/schedules', { schedules: [{ seq: 1, dueDate: '2027-02-04', amount: 66000000, description: 'Kỳ 1: 26/01/2027 – 25/07/2027' }] })).status).toBe(200);
    const ky2 = (await call(ctx, 'GET', `/api/v1/contracts/${HD}/schedules`)).body.data.find((x: { seq: number }) => x.seq === 2);
    const yc = await call(ctx, 'POST', '/api/v1/payment-requests', { requestDate: '2027-01-20', branchCode: 'CN01', partnerCode: 'DO-VAN-LUYEN', dueDate: '2027-02-04', method: 'cash',
      description: `Thanh toán hợp đồng ${HD} kỳ 2 — Kỳ 2: 26/01/2027 – 25/07/2027`, sourceRef: HD, items: [], amount: 66000000, debitAccount: '24218', contractScheduleId: ky2.id });
    expect(yc.status, JSON.stringify(yc.body)).toBe(201);
    const id = yc.body.data.id;
    for (const v of ['submit', 'approve']) { const r = await call(ctx, 'POST', `/api/v1/payment-requests/${id}/${v}`); expect(r.status, JSON.stringify(r.body)).toBe(200); }
    const st = (await call(ctx, 'GET', `/api/v1/payment-requests/${id}`)).body.data.status;
    if (st !== 'approved') expect((await call(ctx, 'POST', `/api/v1/payment-requests/${id}/approve`)).status).toBe(200);
    const chi = await call(ctx, 'POST', `/api/v1/payment-requests/${id}/pay`, { docDate: '2027-01-25', moneyAccount: '1111' });
    expect(chi.status, JSON.stringify(chi.body)).toBe(200);
    const cho = (await call(ctx, 'GET', '/api/v1/assets/ky-cho-lap-the')).body.data.rows as { contractCode: string; seq: number; lyDo: string; nguon: { amount: number; docNo: string } | null }[];
    // Chứng từ chi ghi "hợp đồng UHKH kỳ 2" → thuộc đúng kỳ 2 của UHKH (không sang UHKH-2 dù cùng chủ nhà, cùng số tiền)
    const k2 = cho.find((x) => x.contractCode === HD && x.seq === 2)!;
    expect(k2).toMatchObject({ lyDo: '', nguon: { amount: 66000000 } });
    // UHKH-2 không nhận chứng từ chi của UHKH, cũng không nhận PK27-000018 (cùng chủ nhà, cùng số tiền nhưng lập 26/07/2026 — nửa năm trước kỳ 26/01/2027):
    // ghép theo chủ nhà chỉ lấy chứng từ quanh thời gian của kỳ → kỳ chờ chứng từ Nợ 242
    expect(cho.find((x) => x.contractCode === 'UHKH-2' && x.seq === 1)).toMatchObject({ nguon: null, lyDo: 'Chờ chứng từ Nợ 242 của bên cho thuê' });
    expect(k2.nguon!.docNo).not.toBe('PK27-000018');
  });
  // [2026-12-15 09:00 AM Nguyễn Văn Thủy] CPTT — tình huống 05 (huỷ nguồn) và 04 (kỳ khoá) của bản "Flow và mockup" (đóng góp)
  it('08 · huỷ chứng từ nguồn của thẻ đã trích: tháng sau không ghi thẻ đó, báo "chứng từ nguồn đã huỷ"; tháng đã ghi giữ nguyên', async () => {
    expect((await call(ctx, 'PUT', '/api/v1/dimensions/contract/UHKH-3', { name: 'Thuê kho 3', extra: { type: 'rent', partnerCode: 'DO-VAN-LUYEN', signedDate: '2026-07-01', endDate: '2030-07-31', value: 6000000 } })).status).toBe(200);
    expect((await call(ctx, 'PUT', '/api/v1/contracts/UHKH-3/schedules', { schedules: [{ seq: 1, dueDate: '2026-07-26', amount: 6000000, serviceFrom: '2026-08-01', serviceTo: '2027-01-31' }] })).status).toBe(200);
    await lapNguon('PK-NGUON-03', 'DO-VAN-LUYEN', 6000000);
    const ds = (await call(ctx, 'GET', '/api/v1/assets/from-purchases?kind=prepaid&partnerCode=DO-VAN-LUYEN')).body.data as { docNo: string; eventId: string; lineNo: number }[];
    const n = ds.find((x) => x.docNo === 'PK-NGUON-03')!;
    expect(n, JSON.stringify(ds)).toBeTruthy();
    const the = await call(ctx, 'POST', '/api/v1/assets', { code: 'TT-NGUON-03', name: 'Thuê kho 3', kind: 'prepaid', branchCode: 'CN01', startDate: '2026-08-01',
      originalCost: 6000000, usefulLifeMonths: 6, depreciationAccount: '24218', expenseAccount: '6424', contractCode: 'UHKH-3', contractSeq: 1, source: { eventId: n.eventId, lineNo: n.lineNo } });
    expect(the.status, JSON.stringify(the.body)).toBe(201);
    // 08/2026 đã ghi sổ (test 05 ghi lại 07, 08) → thẻ mới vào khi Ghi sổ lại tháng 08
    expect((await ghi('2026-08')).status).toBe(200);
    const truoc = (await call(ctx, 'GET', '/api/v1/assets/depreciation/preview?period=2026-08')).body.data.items.find((x: { code: string }) => x.code === 'TT-NGUON-03');
    expect(truoc).toMatchObject({ posted: 1000000 });
    const docs = (await call(ctx, 'GET', '/api/v1/documents?docType=manual&pageSize=200')).body.data as { docNo: string; docKey: string }[];
    const huy = await call(ctx, 'POST', '/api/v1/documents/cancel', { docKey: docs.find((d) => d.docNo === 'PK-NGUON-03')!.docKey, reason: 'Thử huỷ nguồn của thẻ đã trích' });
    expect(huy.status, JSON.stringify(huy.body)).toBe(200);
    const xem9 = (await call(ctx, 'GET', '/api/v1/assets/depreciation/preview?period=2026-09')).body.data;
    expect(xem9.nguonHuy).toEqual([{ assetCode: 'TT-NGUON-03', docNo: 'PK-NGUON-03' }]);
    expect(xem9.items.find((x: { code: string }) => x.code === 'TT-NGUON-03')).toBeUndefined();
    // Tháng 08 đã ghi giữ nguyên số
    expect((await call(ctx, 'GET', '/api/v1/assets/depreciation/preview?period=2026-08')).body.data.items.find((x: { code: string }) => x.code === 'TT-NGUON-03')).toMatchObject({ posted: 1000000 });
  });

  it('09 · kỳ kế toán đã khoá: từ chối ghi sổ phân bổ, số thẻ giữ nguyên', async () => {
    const truoc = await ky('2027-02');
    const khoa = await call(ctx, 'POST', '/api/v1/periods/locks', { year: 2026, month: 9 });
    expect(khoa.status, JSON.stringify(khoa.body)).toBe(200);
    const r = await ghi('2026-09');
    expect(r.status, JSON.stringify(r.body)).toBeGreaterThanOrEqual(400);
    expect(await ky('2027-02')).toMatchObject({ luyKe: truoc.luyKe, conTheoSo: truoc.conTheoSo });
  });
});
