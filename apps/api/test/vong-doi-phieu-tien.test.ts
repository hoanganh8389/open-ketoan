// [2026-12-14 10:30 PM Nguyễn Văn Thủy] QUY — vòng đời phiếu tiền như chứng từ mua: Nháp ⇄ Ghi sổ ⇄ Bỏ ghi sổ ⇄ Xoá nháp (đóng góp)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx;
let today = '';
type Doc = { id: string; docNo: string; status: string; version: number };
const phieu = (amount: number) => ({ docType: 'receipt', branchCode: 'CN01', docDate: today, description: 'Thu tiền khác', lines: [{ debitAccount: '1111', creditAccount: '7111', amount }] });
const soDong = async (id: string) => {
  const r = await sql<{ n: string; tien: string }>`SELECT count(*)::text AS n, COALESCE(sum(l.debit), 0)::text AS tien FROM ledger_entries e JOIN ledger_lines l ON l.entry_id = e.id
    WHERE e.event_id = ${id} AND l.account_code = '1111'`.execute(db);
  return { n: Number(r.rows[0]!.n), tien: Number(r.rows[0]!.tien) };
};
const trangThai = async (id: string) => (await db.selectFrom('accounting_events').select(['status', 'posted_version', 'version']).where('id', '=', id).executeTakeFirstOrThrow());

beforeAll(async () => {
  ctx = await setupTenant();
  today = (await sql<{ d: string }>`SELECT CURRENT_DATE::text AS d`.execute(db)).rows[0]!.d;
});
afterAll(async () => { await ctx.app.close(); });

describe('Vòng đời phiếu tiền', () => {
  it('lưu nháp → sửa nháp (không ghi sổ) → ghi sổ → bỏ ghi sổ (đảo, về nháp) → sửa → ghi sổ lại → bỏ ghi sổ → xoá', async () => {
    const t = await call(ctx, 'POST', '/api/v1/vouchers/draft', phieu(100000));
    expect(t.status, JSON.stringify(t.body)).toBe(201);
    const d = t.body.data as Doc;
    expect((await trangThai(d.id)).status).toBe('pending');
    expect((await soDong(d.id)).n).toBe(0);

    const s = await call(ctx, 'PUT', `/api/v1/vouchers/${d.id}/draft`, phieu(150000));
    expect(s.status, JSON.stringify(s.body)).toBe(200);
    expect(await trangThai(d.id)).toMatchObject({ status: 'pending', posted_version: null });
    expect((await soDong(d.id)).n).toBe(0);

    const g = await call(ctx, 'POST', `/api/v1/vouchers/${d.id}/approve`, {});
    expect(g.status, JSON.stringify(g.body)).toBe(200);
    expect((await trangThai(d.id)).status).toBe('posted');
    expect((await soDong(d.id)).tien).toBe(150000);

    // Đã ghi sổ: không sửa nháp được
    expect((await call(ctx, 'PUT', `/api/v1/vouchers/${d.id}/draft`, phieu(1))).status).toBe(409);

    const b = await call(ctx, 'POST', `/api/v1/vouchers/${d.id}/unpost`, { reason: 'Sửa số tiền' });
    expect(b.status, JSON.stringify(b.body)).toBe(200);
    expect(await trangThai(d.id)).toMatchObject({ status: 'pending', posted_version: null });
    const sauDao = await soDong(d.id);
    expect(sauDao.n).toBe(2); // bút toán gốc + bút toán đảo (sổ chỉ thêm)

    expect((await call(ctx, 'PUT', `/api/v1/vouchers/${d.id}/draft`, phieu(120000))).status).toBe(200);
    expect((await call(ctx, 'POST', `/api/v1/vouchers/${d.id}/approve`, {})).status).toBe(200);
    const net = await sql<{ net: string }>`SELECT COALESCE(sum(l.debit - l.credit), 0)::text AS net FROM ledger_entries e JOIN ledger_lines l ON l.entry_id = e.id
      WHERE e.event_id = ${d.id} AND l.account_code = '1111'`.execute(db);
    expect(Number(net.rows[0]!.net)).toBe(120000);

    expect((await call(ctx, 'POST', `/api/v1/vouchers/${d.id}/unpost`, {})).status).toBe(200);
    const x = await call(ctx, 'POST', '/api/v1/documents/cancel', { docKey: `manual:receipt:${d.docNo}`, reason: 'Xoá phiếu nháp' });
    expect(x.status, JSON.stringify(x.body)).toBe(200);
    expect((await trangThai(d.id)).status).toBe('cancelled');
    const net2 = await sql<{ net: string }>`SELECT COALESCE(sum(l.debit - l.credit), 0)::text AS net FROM ledger_entries e JOIN ledger_lines l ON l.entry_id = e.id
      WHERE e.event_id = ${d.id} AND l.account_code = '1111'`.execute(db);
    expect(Number(net2.rows[0]!.net)).toBe(0);
  });
});
