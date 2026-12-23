// [2026-12-23 01:58 PM Johnny Chu - Chu Hoàng Anh] L1-13 — hợp đồng mã ca trên phiếu nộp tiền (lõi 0.9.11 `cash_transfer.shiftCode`) và dòng sao kê (`bankStatementLineSchema`), đo ở cửa nạp THẬT của app
/**
 * Bàn giao cho lane 3 (BL-07 nối ca, BL-18 sao kê): docs/dac-ta-nghiep-vu/van-hanh-chuoi/L1-13-HOP-DONG-CA-NOP-SAO-KE.md.
 * Phần nhận thôi: lõi giữ mã ca, KHÔNG kiểm ca có thật hay không, KHÔNG nối phiếu với ca (BL-07). Dữ liệu giả.
 * Mã L1-C14 chỉ ghi ở chú thích: ca đó còn nửa "nối đúng ca" thuộc BL-07, test này không được nạp làm "đạt".
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bankStatementLineSchema } from '@bizcity/contracts';
import { closeDb, db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let a: TestCtx;
let b: TestCtx;
beforeAll(async () => { a = await setupTenant(); b = await setupTenant(); });
afterAll(async () => { await a.app.close(); await b.app.close(); await closeDb(); });

/** Phiếu nộp tiền của ca: tiền mặt quầy → tài khoản ngân hàng, cùng chi nhánh. */
const nop = (key: string, over: Record<string, unknown> = {}) => ({
  docType: 'cash_transfer', docKey: key, docNo: key, branchCode: 'CN01', toBranchCode: 'CN01', docDate: '2026-12-20',
  fromMethodCode: 'TM', toMethodCode: 'CK', status: 'received', totals: { total: 3_500_000 }, ...over,
});
const send = (ctx: TestCtx, doc: unknown) => call(ctx, 'POST', '/api/v1/documents', doc);

/** Các phiên bản đang lưu của một docKey trong đơn vị của ctx: [version, payload.shiftCode]. */
async function stored(ctx: TestCtx, key: string) {
  const t = await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow();
  const rows = await db.selectFrom('accounting_events').select(['version', 'payload']).where('tenant_id', '=', t.id).where('doc_key', '=', key).execute();
  return rows.map((r) => [Number(r.version), (typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload as any)?.shiftCode ?? null]);
}

describe('L1-13 — mã ca bán trên phiếu nộp tiền (cửa nạp thật)', () => {
  // (L1-C14, nửa nhận) phiếu cũ không có mã ca vẫn nhận
  it('phiếu nộp KHÔNG có mã ca (phiếu cũ, open-pos bản cũ) vẫn được nhận và ghi sổ', async () => {
    const r = await send(a, nop('L113-CU'));
    expect(r.body.data?.status, JSON.stringify(r.body)).toBe('posted');
    expect(await stored(a, 'L113-CU')).toEqual([[1, null]]);
  });

  it('phiếu nộp CÓ mã ca: lõi giữ nguyên mã ca (đã bỏ khoảng trắng hai đầu), không tự đối chiếu ca', async () => {
    const r = await send(a, nop('L113-CA', { shiftCode: '  CH01-20261220-C2  ' }));
    expect(r.body.data?.status, JSON.stringify(r.body)).toBe('posted');
    expect(await stored(a, 'L113-CA')).toEqual([[1, 'CH01-20261220-C2']]);
    // mã ca chưa từng có ở đâu vẫn được nhận: kiểm ca là việc của BL-07, không phải của cửa nạp
    const la = await send(a, nop('L113-LA', { shiftCode: 'CA-KHONG-TON-TAI' }));
    expect(la.body.data?.status, JSON.stringify(la.body)).toBe('posted');
  });

  it('mã ca rỗng hoặc dài quá 64 ký tự bị từ chối, không lưu gì', async () => {
    for (const [key, shiftCode] of [['L113-RONG', '   '], ['L113-DAI', 'X'.repeat(65)]] as const) {
      const r = await send(a, nop(key, { shiftCode }));
      expect(r.status, key).toBeGreaterThanOrEqual(400);
      expect(r.status, key).toBeLessThan(500);
      expect(JSON.stringify(r.body), key).toContain('shiftCode');
      expect(await stored(a, key), key).toEqual([]);
    }
  });

  it('gửi lại y hệt (cùng docKey, cùng phiên bản) không tạo bản ghi thứ hai', async () => {
    const doc = nop('L113-LAI', { shiftCode: 'CH01-20261220-C1' });
    expect((await send(a, doc)).body.data?.status).toBe('posted');
    const lan2 = await send(a, doc);
    expect(lan2.status, JSON.stringify(lan2.body)).toBeLessThan(500);
    expect(await stored(a, 'L113-LAI')).toEqual([[1, 'CH01-20261220-C1']]);
  });

  // [2026-12-23 01:59 PM Johnny Chu - Chu Hoàng Anh] L1-13 — đo 23/12: cùng phiên bản mà KHÁC nội dung hiện trả `unchanged` (bên gửi tưởng đã nhận). Chỉ khoá bất biến "không ghi thêm, giữ bản đầu"; mã trả về chờ chủ quyết (L1-13 §6)
  it('cùng phiên bản nhưng khác mã ca hoặc khác số tiền: không ghi thêm, bản đầu giữ nguyên', async () => {
    expect((await send(a, nop('L113-KHAC', { shiftCode: 'CH01-20261220-C1' }))).body.data?.status).toBe('posted');
    for (const over of [{ shiftCode: 'CH01-20261220-C2' }, { shiftCode: 'CH01-20261220-C1', totals: { total: 1 } }]) {
      const r = await send(a, nop('L113-KHAC', over));
      expect(r.status, JSON.stringify(r.body)).toBeLessThan(500);
      expect(r.body.data?.status, JSON.stringify(r.body)).not.toBe('posted');
    }
    expect(await stored(a, 'L113-KHAC')).toEqual([[1, 'CH01-20261220-C1']]);
  });

  it('sửa mã ca phải lên phiên bản mới; bản ghi giữ phiên bản hiện hành, mã ca mới', async () => {
    expect((await send(a, nop('L113-SUA', { shiftCode: 'CH01-20261220-C1' }))).body.data?.status).toBe('posted');
    const v2 = await send(a, nop('L113-SUA', { version: 2, shiftCode: 'CH01-20261220-C2' }));
    expect(v2.body.data?.status, JSON.stringify(v2.body)).toBe('posted');
    expect(await stored(a, 'L113-SUA')).toEqual([[2, 'CH01-20261220-C2']]);
  });

  it('hai đơn vị cùng docKey và cùng mã ca: hoàn toàn độc lập', async () => {
    const doc = nop('L113-HAI', { shiftCode: 'CH01-20261220-C1' });
    expect((await send(a, doc)).body.data?.status).toBe('posted');
    expect((await send(b, { ...doc, totals: { total: 1_000_000 } })).body.data?.status).toBe('posted');
    expect(await stored(a, 'L113-HAI')).toEqual([[1, 'CH01-20261220-C1']]);
    expect(await stored(b, 'L113-HAI')).toEqual([[1, 'CH01-20261220-C1']]);
  });
});

describe('L1-13 — một dòng sao kê (hợp đồng lõi, chưa có cửa nhập: BL-18)', () => {
  const line = { bankCode: 'NH-A', txnRef: 'FT26354123456', bookedOn: '2026-12-20', direction: 'in', amount: 3_500_000, description: 'CH01 nop tien ca C2' };

  it('dòng đủ trường thì đọc được; định danh của dòng là bankCode + txnRef', () => {
    const r = bankStatementLineSchema.safeParse(line);
    expect(r.success, JSON.stringify(r.success ? null : r.error.issues)).toBe(true);
  });

  it('thiếu định danh, thừa trường, chiều lạ hoặc số tiền không dương đều bị từ chối', () => {
    const sai: Record<string, unknown>[] = [
      { ...line, txnRef: '' }, { ...line, bankCode: undefined },
      { ...line, shiftCode: 'CH01-20261220-C2' }, // dòng sao kê không mang mã ca: ghép ca là việc của app
      { ...line, direction: 'both' }, { ...line, amount: 0 }, { ...line, amount: -1 },
    ];
    for (const s of sai) expect(bankStatementLineSchema.safeParse(s).success, JSON.stringify(s)).toBe(false);
  });
});
