/**
 * [2026-12-23 12:30 AM Nguyễn Văn Thủy] BL-25 — bàn làm việc theo vai trên Workspace Framework của lõi (desks.ts) (đóng góp)
 *
 *  1. Chủ đơn vị mở bàn `ketoan.owner`: khối việc đếm chứng từ chờ trong cả đơn vị, nguồn khai đủ (không phải "0" khi không biết).
 *  2. Kế toán gán vai ở một chi nhánh: khối chỉ đếm chứng từ của chi nhánh đó (lọc trước khi đếm).
 *  3. Người chưa được gán nơi: lõi báo chưa có ghế, không trả số của cả đơn vị.
 *  4. Phiếu dở của tôi: chỉ phiếu nháp do chính người đó lập.
 *  5. Khối không có ở bàn của ghế ⇒ báo lỗi rõ, không trả rỗng.
 *  6. API quyền (GET /api/v1/permissions/access[/:userId]): vai trò + chi nhánh làm việc như HT12 + quyền tại từng chi nhánh.
 *  8. Luồng chứng từ cho Sơ đồ ERP (GET /api/v1/documents/flow): chủ đơn vị đếm cả đơn vị; lọc một chi nhánh; liên kết cha → con gộp theo loại.
 *  7. Người tham gia chứng từ (GET /api/v1/documents/people): ai lập, đang chờ ai — chỉ người có quyền tại chi nhánh của chứng từ.
 */
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, nguoiDuyet, setupTenant, type TestCtx } from './helpers.js';

let ctx: TestCtx; let tenantId: string; let ownerId: string;
const docs = async (branch: string, n: number, status = 'pending', createdBy = 'user:0') => {
  const { db } = await import('../src/db/client.js');
  for (let i = 0; i < n; i++) {
    await sql`INSERT INTO business_documents (tenant_id, doc_ref, module, doc_type, doc_no, branch_code, status_raw, status, created_by, doc_date)
      VALUES (${tenantId}::bigint, ${`kho.transfer:bl25-${branch}-${status}-${Math.random().toString(36).slice(2)}`}, 'kho', 'inventory.transfer', ${`CK-${branch}-${i}`}, ${branch}, ${status}, ${status}, ${createdBy}, CURRENT_DATE)`.execute(db);
  }
};
const block = async (c: TestCtx, key: string) => {
  const open = await call(c, 'GET', '/api/v1/workspace');
  const seat = open.body.data.current as string | null;
  return { open: open.body.data, read: seat ? await call(c, 'GET', `/api/v1/workspace/blocks/${key}?seat=${encodeURIComponent(seat)}`) : null };
};

beforeAll(async () => {
  ctx = await setupTenant();
  const me = await call(ctx, 'GET', '/api/v1/auth/me');
  tenantId = String(me.body.data.tenantId ?? me.body.data.tenant?.id);
  ownerId = String(me.body.data.id ?? me.body.data.user?.id);
  await docs('CN01', 2); await docs('CN02', 1);
});
afterAll(async () => { await ctx?.app.close(); });

describe('BL-25 — bàn làm việc theo vai trên khung lõi', () => {
  it('chủ đơn vị: bàn ketoan.owner, khối chuyển kho chờ duyệt đếm cả đơn vị', async () => {
    const { open, read } = await block(ctx, 'kho-transfer-pending');
    expect(open.desk).toMatchObject({ state: 'ok', key: 'ketoan.owner' });
    expect(open.desk.blocks.map((b: { key: string }) => b.key)).toEqual(expect.arrayContaining(['kho-transfer-pending', 'my-drafts']));
    expect(read!.status).toBe(200);
    expect(read!.body.data).toMatchObject({ state: 'ok', sourceState: 'complete', figures: [{ key: 'count', value: '3', unit: 'count', tone: 'warn' }] });
    expect(read!.body.data.rows[0]).toMatchObject({ count: 3, openAt: '/kho/chuyen-kho' });
  });

  it('kế toán gán ở CN01: chỉ đếm chứng từ CN01', async () => {
    const kt = await nguoiDuyet(ctx, 'viewer');
    const ktMe = await call(kt, 'GET', '/api/v1/auth/me');
    const { db } = await import('../src/db/client.js');
    const cn01 = (await sql<{ id: string }>`SELECT id::text FROM branches WHERE tenant_id = ${tenantId}::bigint AND code = 'CN01'`.execute(db)).rows[0]!.id;
    const g = await call(ctx, 'POST', `/api/v1/users/${ktMe.body.data.id ?? ktMe.body.data.user?.id}/roles`, { role: 'accountant', scope: { type: 'branch', id: cn01 }, reason: 'Kế toán chi nhánh 1', confirmPassword: 'Test@123' });
    expect(g.status, JSON.stringify(g.body)).toBe(201);
    const { open, read } = await block(kt, 'kho-transfer-pending');
    expect(open.desk, JSON.stringify(open.seats)).toMatchObject({ state: 'ok', key: 'ketoan.accountant' });
    expect(read!.body.data.figures[0].value).toBe('2');
    // API quyền: người quản trị hỏi về nhân viên, nhân viên tự hỏi — cùng một câu trả lời.
    const uid = String(ktMe.body.data.id ?? ktMe.body.data.user?.id);
    const ad = await call(ctx, 'GET', `/api/v1/permissions/access/${uid}`);
    expect(ad.status).toBe(200);
    // Như HT12: vai Kế toán, chi nhánh làm việc CN01 ⇒ một chi nhánh làm việc, vai trò + quyền cộng thêm tại đó.
    expect(ad.body.data).toMatchObject({ userId: uid, primaryRole: 'viewer', wholeTenant: false });
    expect(ad.body.data.branches).toEqual([expect.objectContaining({ code: 'CN01', roles: ['accountant'], extra: expect.arrayContaining(['kho:transfer-approve-issue']) })]);
    expect(ad.body.data.assignments).toEqual(expect.arrayContaining([expect.objectContaining({ role: 'accountant', scope: expect.objectContaining({ type: 'branch', code: 'CN01', branchCodes: ['CN01'] }) })]));
    const me = await call(kt, 'GET', '/api/v1/permissions/access');
    expect(me.body.data.branches).toEqual(ad.body.data.branches);
    expect((await call(kt, 'GET', `/api/v1/permissions/access/${ownerId}`)).status).toBe(403);
  });

  it('chưa được gán nơi: chưa có ghế, không nhận số của cả đơn vị', async () => {
    const kt = await nguoiDuyet(ctx, 'accountant');
    const { open, read } = await block(kt, 'kho-transfer-pending');
    expect(open.current).toBeNull();
    expect(open.desk.state).toBe('no_seat');
    expect(read).toBeNull();
  });

  it('phiếu dở của tôi: chỉ phiếu do chính tôi lập', async () => {
    await docs('CN01', 1, 'draft', `user:${ownerId}`);
    const r = await call(ctx, 'GET', '/api/v1/documents/my-drafts');
    expect(r.status).toBe(200);
    expect(r.body.data).toHaveLength(1);
    expect(r.body.data[0]).toMatchObject({ docType: 'inventory.transfer', status: 'draft', openAt: '/kho/chuyen-kho' });
  });

  it('người tham gia chứng từ: ai lập, đang chờ ai duyệt tại đúng chi nhánh', async () => {
    const { db } = await import('../src/db/client.js');
    const ref = async (branch: string) => (await sql<{ doc_ref: string }>`SELECT doc_ref FROM business_documents WHERE tenant_id = ${tenantId}::bigint AND branch_code = ${branch} AND status = 'pending' LIMIT 1`.execute(db)).rows[0]!.doc_ref;
    const ownerName = (await sql<{ full_name: string }>`SELECT full_name FROM users WHERE id = ${ownerId}::bigint`.execute(db)).rows[0]!.full_name;
    await sql`UPDATE business_documents SET created_by = ${`user:${ownerId}`} WHERE tenant_id = ${tenantId}::bigint AND status = 'pending'`.execute(db);
    const a = await call(ctx, 'GET', `/api/v1/documents/people?docRef=${encodeURIComponent(await ref('CN01'))}`);
    expect(a.status, JSON.stringify(a.body)).toBe(200);
    expect(a.body.data.people[0]).toMatchObject({ label: 'Lập', name: ownerName, source: 'document' });
    expect(a.body.data.waiting).toMatchObject({ permission: 'kho:transfer-approve-issue', branch: 'CN01' });
    const at01 = a.body.data.waiting.users.map((u: { via: string }) => u.via);
    expect(at01).toEqual(expect.arrayContaining([expect.stringContaining('toàn đơn vị'), 'accountant']));
    // Kế toán chỉ được gán ở CN01 ⇒ không nằm trong danh sách chờ của chứng từ CN02.
    const b = await call(ctx, 'GET', `/api/v1/documents/people?docRef=${encodeURIComponent(await ref('CN02'))}`);
    expect(b.body.data.waiting.users.map((u: { via: string }) => u.via)).not.toContain('accountant');
    expect((await call(ctx, 'GET', '/api/v1/documents/people?docRef=kho.transfer:khong-co')).status).toBe(404);
  });

  it('luồng chứng từ cho Sơ đồ ERP: đếm theo loại, cạnh cha → con, lọc chi nhánh', async () => {
    const { db } = await import('../src/db/client.js');
    const [a, b] = (await sql<{ doc_ref: string }>`SELECT doc_ref FROM business_documents WHERE tenant_id = ${tenantId}::bigint AND branch_code = 'CN01' AND status = 'pending' ORDER BY id LIMIT 2`.execute(db)).rows.map((r) => r.doc_ref);
    await sql`INSERT INTO document_links (tenant_id, from_ref, to_ref, role, created_by) VALUES (${tenantId}::bigint, ${b}, ${a}, 'source', 'test')`.execute(db);
    const all = await call(ctx, 'GET', '/api/v1/documents/flow');
    expect(all.status, JSON.stringify(all.body)).toBe(200);
    const pending = (r: { body: { data: { nodes: { docType: string; status: string; count: number }[] } } }) => r.body.data.nodes.filter((n) => n.docType === 'inventory.transfer' && n.status === 'pending').reduce((x, n) => x + n.count, 0);
    expect(pending(all)).toBe(3);
    expect(all.body.data.edges).toEqual(expect.arrayContaining([expect.objectContaining({ from: 'inventory.transfer', to: 'inventory.transfer', role: 'source', count: 1 })]));
    const cn02 = await call(ctx, 'GET', '/api/v1/documents/flow?branch=CN02');
    expect(pending(cn02)).toBe(1);
    expect(cn02.body.data.edges.filter((e: { role: string }) => e.role === 'source')).toHaveLength(0);
  });

  it('khối không có ở bàn ⇒ lỗi rõ', async () => {
    const r = (await block(ctx, 'khong-co')).read!;
    expect(r.status).toBe(400);
  });
});
