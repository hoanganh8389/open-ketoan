// [2026-12-27 06:24 PM Johnny Chu - Chu Hoàng Anh] BL-29 — UAT83 qua API và CSDL thật: đổi ghế, lưu dở, bàn giao (cả lần bị từ chối), nhận, bỏ phiếu dở, đăng xuất —
//   mỗi việc một dòng nhật ký lõi đủ ai, với tư cách nào (ghế đang ngồi), ở máy nào, lúc nào; nhật ký không sửa, không xoá được (FR83).
//   Cần lõi open-silk ≥ 0.9.17 (header x-bizcity-machine #1032, x-bizcity-sitting-seat #1034). Thiết kế: docs/dac-ta-nghiep-vu/khong-gian-lam-viec/bl-29-thiet-ke.md
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../src/db/client.js';
import { call, ganViTri, setupTenant, type TestCtx, VI_TRI } from './helpers.js';

const MAT_KHAU = 'Pass@12345';
const MAY_A = 'may-an-quay-1';
const MAY_D = 'may-dung-kho-2';
const H_MAY = 'x-bizcity-machine';
const H_GHE_NGOI = 'x-bizcity-sitting-seat';

let ctx: TestCtx, an: TestCtx & { userId: string }, dung: TestCtx & { userId: string }, xem: TestCtx & { userId: string };
let tenantId = '';
let gheAn = ''; // id ghế lõi của An tại kho K29

type Ghe = { id: string; ghe?: string | null; phamVi: { ma: string | null } };
type Dong = { id: string; action: string; actor: string; actor_kind: string; created_at: Date; result_ok: boolean; result_code: string | null; object_id: string | null; after_data: { notes?: Record<string, unknown> } | null };

async function nguoi(email: string): Promise<TestCtx & { userId: string }> {
  const tao = await call(ctx, 'POST', '/api/v1/users', { email, fullName: email, role: 'staff', password: MAT_KHAU });
  expect(tao.status, JSON.stringify(tao.body)).toBe(201);
  const r = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: MAT_KHAU } });
  expect(r.statusCode, r.body).toBe(200);
  return { ...ctx, token: r.json().data.token, userId: String((tao.body as { data: { id: string | number } }).data.id) };
}
const dangNhapLai = async (c: TestCtx & { userId: string }, email: string) => {
  const r = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: MAT_KHAU } });
  expect(r.statusCode, r.body).toBe(200);
  return { ...c, token: r.json().data.token as string };
};
const ok = <T>(r: { status: number; body: unknown }) => { expect(r.status, JSON.stringify(r.body)).toBeLessThan(300); return (r.body as { data: T }).data; };

/** Dòng nhật ký mới nhất của một việc, theo người. */
async function dongCuoi(action: string, actor: string): Promise<Dong> {
  const { rows } = await sql<Dong>`SELECT id::text, action, actor, actor_kind, created_at, result_ok, result_code, object_id, after_data
    FROM audit_logs WHERE tenant_id = ${tenantId} AND action = ${action} AND actor = ${actor} ORDER BY id DESC LIMIT 1`.execute(db);
  expect(rows[0], `không có dòng ${action} của ${actor}`).toBeDefined();
  return rows[0]!;
}
/** Bốn thông tin của FR83 trên một dòng. */
function duBon(d: Dong, o: { actor: string; may: string; ghe?: string; truoc: Date }) {
  expect(d.actor).toBe(o.actor); // ai
  expect(d.actor_kind).toBe('user');
  expect(d.after_data?.notes?.machine).toBe(o.may); // ở máy nào
  if (o.ghe) expect(d.after_data?.notes?.sittingSeat).toBe(o.ghe); // với tư cách nào
  expect(new Date(d.created_at).getTime()).toBeGreaterThanOrEqual(o.truoc.getTime() - 1000); // lúc nào
}

beforeAll(async () => {
  ctx = await setupTenant();
  tenantId = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  const b = ok<{ id: string | number }>(await call(ctx, 'POST', '/api/v1/branches', { code: 'K29', name: 'Kho 29' }));
  an = await nguoi('an-bl29@ketoan.local');
  dung = await nguoi('dung-bl29@ketoan.local');
  xem = await nguoi('xem-bl29@ketoan.local');
  // An: kế toán tổng hợp tại kho K29 (một ghế theo chi nhánh). Dũng: kế toán tổng hợp toàn đơn vị (nhận bàn giao được).
  expect((await ganViTri(ctx, an.userId, VI_TRI.keToanTongHop, { type: 'branch', id: String(b.id) })).status).toBeLessThan(300);
  expect((await ganViTri(ctx, dung.userId, VI_TRI.keToanTongHop)).status).toBeLessThan(300);
  an = await dangNhapLai(an, 'an-bl29@ketoan.local');
  dung = await dangNhapLai(dung, 'dung-bl29@ketoan.local');
  const ds = ok<{ ghe: Ghe[] }>(await call(an, 'GET', '/api/v1/quyen-chi-nhanh/ghe-cua-toi')).ghe;
  gheAn = ds.find((g) => g.phamVi.ma === 'K29')?.ghe ?? '';
  expect(gheAn, JSON.stringify(ds)).not.toBe('');
}, 90_000);
afterAll(async () => { await ctx.app.close(); });

describe('BL-29 — UAT83 nhật ký phiên làm việc (lõi ghi, app gửi máy và ghế đang ngồi)', () => {
  let phieu = '';

  it('UAT83 đổi ghế: một dòng core.workspace.switch có người, ghế, máy, giờ', async () => {
    const truoc = new Date();
    ok(await call(an, 'POST', '/api/v1/workspace/switch', { seat: gheAn, machine: MAY_A }, { [H_MAY]: MAY_A, [H_GHE_NGOI]: gheAn }));
    const d = await dongCuoi('core.workspace.switch', `user:${an.userId}`);
    expect(d.result_ok).toBe(true);
    expect(d.object_id).toBe(gheAn);
    duBon(d, { actor: `user:${an.userId}`, may: MAY_A, ghe: gheAn, truoc });
  });

  it('UAT83 lưu dở, bàn giao, nhận: mỗi việc một dòng, máy của người làm việc đó', async () => {
    const truoc = new Date();
    const p = ok<{ id: string }>(await call(an, 'PUT', '/api/v1/me/drafts', { docType: 'ketoan.ck-nhan', title: 'Nhận hàng K29', payload: { so: 1 } }, { [H_MAY]: MAY_A, [H_GHE_NGOI]: gheAn }));
    phieu = p.id;
    duBon(await dongCuoi('core.draft.save', `user:${an.userId}`), { actor: `user:${an.userId}`, may: MAY_A, ghe: gheAn, truoc });

    ok(await call(an, 'POST', `/api/v1/me/drafts/${phieu}/handover`, { to: dung.userId, permission: 'documents:write' }, { [H_MAY]: MAY_A, [H_GHE_NGOI]: gheAn }));
    const giao = await dongCuoi('core.draft.handover', `user:${an.userId}`);
    expect(giao.result_ok).toBe(true);
    duBon(giao, { actor: `user:${an.userId}`, may: MAY_A, ghe: gheAn, truoc });

    ok(await call(dung, 'POST', `/api/v1/me/drafts/${phieu}/accept`, {}, { [H_MAY]: MAY_D }));
    const nhan = await dongCuoi('core.draft.accept', `user:${dung.userId}`);
    expect(nhan.result_ok).toBe(true);
    duBon(nhan, { actor: `user:${dung.userId}`, may: MAY_D, truoc });
  });

  it('UAT83 bàn giao bị từ chối (người nhận thiếu quyền) vẫn có dòng, đủ máy và ghế', async () => {
    const truoc = new Date();
    const p = ok<{ id: string }>(await call(an, 'PUT', '/api/v1/me/drafts', { docType: 'ketoan.ck-nhan', title: 'Giao nhầm', payload: {} }, { [H_MAY]: MAY_A, [H_GHE_NGOI]: gheAn }));
    const r = await call(an, 'POST', `/api/v1/me/drafts/${p.id}/handover`, { to: xem.userId, permission: 'documents:write' }, { [H_MAY]: MAY_A, [H_GHE_NGOI]: gheAn });
    expect(r.status).toBe(400);
    const d = await dongCuoi('core.draft.handover', `user:${an.userId}`);
    expect(d.result_ok).toBe(false);
    expect(d.result_code).toBe('VALIDATION_ERROR');
    duBon(d, { actor: `user:${an.userId}`, may: MAY_A, ghe: gheAn, truoc });
  });

  it('UAT83 bỏ phiếu dở: dòng core.draft.discard giữ mã phiếu dù phiếu đã xoá', async () => {
    const truoc = new Date();
    const p = ok<{ id: string }>(await call(an, 'PUT', '/api/v1/me/drafts', { docType: 'ketoan.ck-nhan', title: 'Bỏ', payload: {} }, { [H_MAY]: MAY_A, [H_GHE_NGOI]: gheAn }));
    ok(await call(an, 'DELETE', `/api/v1/me/drafts/${p.id}`, undefined, { [H_MAY]: MAY_A, [H_GHE_NGOI]: gheAn }));
    expect((await call(an, 'GET', `/api/v1/me/drafts/${p.id}`)).status).toBe(404);
    const d = await dongCuoi('core.draft.discard', `user:${an.userId}`);
    expect(d.result_ok).toBe(true);
    expect(d.object_id).toBe(p.id);
    duBon(d, { actor: `user:${an.userId}`, may: MAY_A, ghe: gheAn, truoc });
  });

  it('UAT83 ghế gửi kèm không phải của người gọi: không ghi ghế đó, ghi lý do; quyền không đổi (ghi ghế, chưa thu hẹp)', async () => {
    const r = await call(dung, 'PUT', '/api/v1/me/drafts', { docType: 'ketoan.ck-nhan', title: 'Ghế lạ', payload: {} }, { [H_MAY]: MAY_D, [H_GHE_NGOI]: gheAn });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const d = await dongCuoi('core.draft.save', `user:${dung.userId}`);
    expect(d.after_data?.notes?.sittingSeat).toBeUndefined();
    expect(String(d.after_data?.notes?.sittingSeatIssue ?? '')).toMatch(/^WS-/);
  });

  it('UAT83 mã máy sai khuôn (dấu cách, quá dài) bị bỏ, không ghi vào nhật ký', async () => {
    ok(await call(dung, 'PUT', '/api/v1/me/drafts', { docType: 'ketoan.ck-nhan', title: 'Máy lạ', payload: {} }, { [H_MAY]: 'máy có dấu cách' }));
    expect((await dongCuoi('core.draft.save', `user:${dung.userId}`)).after_data?.notes?.machine).toBeUndefined();
  });

  it('UAT83 đăng xuất: một dòng core.auth.logout có người, máy, giờ', async () => {
    const truoc = new Date();
    ok(await call(an, 'POST', '/api/v1/auth/logout', {}, { [H_MAY]: MAY_A, [H_GHE_NGOI]: gheAn }));
    const d = await dongCuoi('core.auth.logout', `user:${an.userId}`);
    expect(d.result_ok).toBe(true);
    duBon(d, { actor: `user:${an.userId}`, may: MAY_A, truoc });
  });

  it('UAT83 nhật ký không sửa, không xoá được (trigger của lõi), kể cả bằng quyền CSDL của app', async () => {
    const d = await dongCuoi('core.workspace.switch', `user:${an.userId}`);
    await expect(sql`UPDATE audit_logs SET after_data = '{}'::jsonb WHERE id = ${d.id}::bigint`.execute(db)).rejects.toThrow();
    await expect(sql`DELETE FROM audit_logs WHERE id = ${d.id}::bigint`.execute(db)).rejects.toThrow();
    const sau = await dongCuoi('core.workspace.switch', `user:${an.userId}`);
    expect(sau.after_data?.notes?.machine).toBe(MAY_A);
  });
});
