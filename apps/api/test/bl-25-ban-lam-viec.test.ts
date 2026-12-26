// [2026-12-26 04:05 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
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
import { call, ganViTri, nguoiViTri, saleDoc, setupTenant, VI_TRI, type TestCtx } from './helpers.js';

let ctx: TestCtx; let tenantId: string; let ownerId: string;
const docs = async (branch: string, n: number, status = 'pending', createdBy = 'user:0') => {
  const { db } = await import('../src/db/client.js');
  for (let i = 0; i < n; i++) {
    await sql`INSERT INTO business_documents (tenant_id, doc_ref, module, doc_type, doc_no, branch_code, status_raw, status, created_by, doc_date)
      VALUES (${tenantId}::bigint, ${`kho.transfer:bl25-${branch}-${status}-${Math.random().toString(36).slice(2)}`}, 'kho', 'inventory.transfer', ${`CK-${branch}-${i}`}, ${branch}, ${status}, ${status}, ${createdBy}, CURRENT_DATE)`.execute(db);
  }
};
const block = async (c: TestCtx, key: string) => {
  await call(c, 'GET', '/api/v1/ban-lam-viec'); // bàn của vai trò nền (vitri-…) khai khi mở bàn làm việc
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
    const kt = await nguoiViTri(ctx, 'staff');
    const ktMe = await call(kt, 'GET', '/api/v1/auth/me');
    const { db } = await import('../src/db/client.js');
    const cn01 = (await sql<{ id: string }>`SELECT id::text FROM branches WHERE tenant_id = ${tenantId}::bigint AND code = 'CN01'`.execute(db)).rows[0]!.id;
    const g = await ganViTri(ctx, String(ktMe.body.data.id ?? ktMe.body.data.user?.id), VI_TRI.keToanTruong, { type: 'branch', id: cn01 }, { reason: 'Kế toán chi nhánh 1' });
    expect(g.status, JSON.stringify(g.body)).toBe(201);
    const { open, read } = await block(kt, 'kho-transfer-pending');
    expect(open.desk, JSON.stringify(open.seats)).toMatchObject({ state: 'ok', key: 'ketoan.vai-vitri-ke-toan-truong' });
    expect(read!.body.data.figures[0].value).toBe('2');
    // API quyền: người quản trị hỏi về nhân viên, nhân viên tự hỏi — cùng một câu trả lời.
    const uid = String(ktMe.body.data.id ?? ktMe.body.data.user?.id);
    const ad = await call(ctx, 'GET', `/api/v1/permissions/access/${uid}`);
    expect(ad.status).toBe(200);
    // Như HT12: vai Kế toán, chi nhánh làm việc CN01 ⇒ một chi nhánh làm việc, vai trò + quyền cộng thêm tại đó.
    expect(ad.body.data).toMatchObject({ userId: uid, primaryRole: 'staff', wholeTenant: false });
    expect(ad.body.data.branches).toEqual([expect.objectContaining({ code: 'CN01', roles: ['Kế toán trưởng'], extra: expect.arrayContaining(['kho:transfer-approve-issue']) })]);
    expect(ad.body.data.assignments).toEqual(expect.arrayContaining([expect.objectContaining({ label: 'Kế toán trưởng', scope: expect.objectContaining({ type: 'branch', code: 'CN01', branchCodes: ['CN01'] }) })]));
    const me = await call(kt, 'GET', '/api/v1/permissions/access');
    expect(me.body.data.branches).toEqual(ad.body.data.branches);
    expect((await call(kt, 'GET', `/api/v1/permissions/access/${ownerId}`)).status).toBe(403);
  });

  it('chưa được gán nơi: chưa có ghế, không nhận số của cả đơn vị', async () => {
    const kt = await nguoiViTri(ctx, 'staff');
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
    expect(at01).toEqual(expect.arrayContaining([expect.stringContaining('toàn đơn vị'), 'Kế toán trưởng'])); // vị trí nền hiện theo tên
    // Kế toán chỉ được gán ở CN01 ⇒ không nằm trong danh sách chờ của chứng từ CN02.
    const b = await call(ctx, 'GET', `/api/v1/documents/people?docRef=${encodeURIComponent(await ref('CN02'))}`);
    expect(b.body.data.waiting.users.map((u: { via: string }) => u.via)).not.toContain('Kế toán trưởng');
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

// [2026-12-23 09:30 PM Nguyễn Văn Thủy] BL-25 — năm ca nghiệm thu W01 / W05 (UAT64, 65, 77, 78, 79): việc gom theo ghế, số của phạm vi, mẫu bàn theo vai, ẩn khối cá nhân (đóng góp)
//   Mai / Lan / Cường / Hà là người ví dụ: người dùng thử với vai tương ứng, không phải dữ liệu thật.
describe('BL-25 — W01 bàn làm việc, W05 mẫu bàn theo vai', () => {
  beforeAll(async () => { await call(ctx, 'POST', '/api/v1/branches', { code: 'CN02', name: 'Cửa hàng 02' }); });
  const branchId = async (code: string) => {
    const { db } = await import('../src/db/client.js');
    return (await sql<{ id: string }>`SELECT id::text FROM branches WHERE tenant_id = ${tenantId}::bigint AND code = ${code}`.execute(db)).rows[0]!.id;
  };
  const idOf = async (c: TestCtx) => { const m = await call(c, 'GET', '/api/v1/auth/me'); return String(m.body.data.id ?? m.body.data.user?.id); };
  /** Người dùng nền `base` (staff hoặc vị trí), được giao vị trí `role` tại các chi nhánh `branches`. */
  const nguoi = async (base: string, role: string, branches: string[]) => {
    const u = await nguoiViTri(ctx, base);
    const uid = await idOf(u);
    for (const b of branches) {
      const g = await ganViTri(ctx, uid, role, { type: 'branch', id: await branchId(b) }, { reason: `Gán ${role} tại ${b}` });
      expect(g.status, JSON.stringify(g.body)).toBe(201);
    }
    return u;
  };
  const ban = async (c: TestCtx, seat?: string) => {
    const r = await call(c, 'GET', `/api/v1/ban-lam-viec${seat ? `?seat=${encodeURIComponent(seat)}` : ''}`);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    return r.body.data as { current: string | null; seats: { id: string; placeCode: string | null }[]; desk: { state: string; version: number; blocks: { key: string; required: boolean }[] }; hidden: string[] };
  };
  const keys = (d: { desk: { blocks: { key: string }[] } }) => d.desk.blocks.map((b) => b.key);

  it('UAT64 số việc trên bàn bằng số việc ở Việc của tôi; việc của ghế khác có nút đổi ghế rồi mở', async () => {
    // Vị trí nền chỉ giao tại chi nhánh (không vai hệ thống nền) ⇒ quyền chỉ có hiệu lực khi bật giới hạn theo chi nhánh.
    expect((await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.authz.branch_scope', { value: 'on', reason: 'Quyền theo nơi làm việc' })).status).toBe(200);
    const { db } = await import('../src/db/client.js');
    // Hai phiếu chuyển kho đang đi đường: một tới CN01, một tới CN02 — việc "Nhận hàng" ở bên nhận.
    for (const [from, to] of [['CN02', 'CN01'], ['CN01', 'CN02']]) {
      await sql`INSERT INTO stock_transfer_docs (tenant_id, doc_no, doc_date, from_branch_code, to_branch_code, out_doc_key, in_doc_key)
        VALUES (${tenantId}::bigint, ${`CK-UAT64-${to}`}, CURRENT_DATE, ${from}, ${to}, ${`uat64:${to}:out`}, ${`uat64:${to}:in`})`.execute(db);
    }
    // Hà giữ hai ghế: kế toán hàng hoá CN01 và CN02 (nhận hàng chuyển kho); đang ngồi ghế CN01.
    const ha = await nguoi('staff', VI_TRI.keToanHangHoa, ['CN01', 'CN02']);
    const truoc = await ban(ha);
    const g01 = truoc.seats.find((s) => s.placeCode === 'CN01')!.id, g02 = truoc.seats.find((s) => s.placeCode === 'CN02')!.id;
    expect((await call(ha, 'POST', '/api/v1/workspace/switch', { seat: g01 })).status).toBe(200);
    expect(keys(await ban(ha))).toEqual(expect.arrayContaining(['my-tasks', 'my-drafts']));

    const viec = await call(ha, 'GET', '/api/v1/ban-lam-viec/viec');
    expect(viec.status, JSON.stringify(viec.body)).toBe(200);
    const mine = await call(ha, 'GET', '/api/v1/queue/mine');
    expect(viec.body.data.total).toBe(mine.body.data.counts.total);
    const dem = viec.body.data.seats.reduce((s: number, x: { items: unknown[] }) => s + x.items.length, 0) + viec.body.data.unseated.length;
    expect(dem).toBe(viec.body.data.total);
    // Gom theo ghế: việc nhận hàng CN01 ở ghế đang ngồi (mở luôn), việc CN02 ở ghế CN02 (đổi ghế rồi mở).
    const o = (g: string) => viec.body.data.seats.find((x: { id: string }) => x.id === g) as { current: boolean; items: { docNo: string; switchTo: string | null; path: string }[] };
    expect(o(g01)).toMatchObject({ current: true });
    expect(o(g01).items.find((i) => i.docNo === 'CK-UAT64-CN01'), JSON.stringify(viec.body.data)).toMatchObject({ switchTo: null, path: '/kho/chuyen-kho' });
    const khac = o(g02).items.find((i) => i.docNo === 'CK-UAT64-CN02')!;
    expect(khac.switchTo).toBe(g02);
    expect((await call(ha, 'POST', '/api/v1/workspace/switch', { seat: khac.switchTo })).status).toBe(200);
    expect((await ban(ha)).current).toBe(g02);
  });

  it('UAT65 Mai thấy bốn số bằng đúng M01 lọc chi nhánh của Mai và biết còn bao nhiêu cửa hàng chưa gửi; Lan không thấy khối nào có tiền', async () => {
    // Vị trí nền chỉ giao tại chi nhánh (không vai hệ thống nền) ⇒ quyền chỉ có hiệu lực khi bật giới hạn theo chi nhánh.
    expect((await call(ctx, 'PUT', '/api/v1/settings/values/bizcity.authz.branch_scope', { value: 'on', reason: 'Quyền theo nơi làm việc' })).status).toBe(200);
    // Bán thu tiền mặt ở CN01 và CN02 trong tháng: số của Mai (kế toán CN01) chỉ gồm CN01.
    const hom = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    for (const [b, so] of [['CN01', 'UAT65A'], ['CN02', 'UAT65B']]) {
      const r = await call(ctx, 'POST', '/api/v1/documents', saleDoc({ docKey: `pos:${b}:${so}`, docNo: so, branchCode: b, docDate: hom, invoice: { no: so, serial: 'C26TAA', form: '1', date: hom } }));
      expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
    }
    const mai = await nguoi('staff', VI_TRI.keToanTongHop, ['CN01']);
    const dMai = await ban(mai);
    expect(keys(dMai)).toContain('scope-figures');
    const so = await call(mai, 'GET', '/api/v1/ban-lam-viec/so-pham-vi');
    expect(so.status, JSON.stringify(so.body)).toBe(200);
    const m01 = await call(mai, 'GET', `/api/v1/reports/chain-control?from=${so.body.data.from}&to=${so.body.data.to}&branchCodes=CN01`);
    expect(m01.status, JSON.stringify(m01.body)).toBe(200);
    const kpi = (k: string) => m01.body.data.kpis.find((x: { key: string }) => x.key === k).value;
    expect(so.body.data.figures.map((f: { key: string }) => f.key)).toEqual(['tien', 'hang', 'diDuong', 'noiBo']);
    for (const f of so.body.data.figures as { key: string; value: number | null }[]) expect(f.value, f.key).toBe(kpi(f.key));
    expect(so.body.data.figures[0].value).toBe(200000);
    expect(so.body.data.branches).toEqual(['CN01']);
    // Độ đủ luôn đi cùng: số cửa hàng phải gửi / chưa gửi, hoặc nói rõ chưa đo được.
    expect(so.body.data.completeness).toEqual(expect.objectContaining({ state: expect.stringMatching(/^(known|unknown)$/) }));
    if (so.body.data.completeness.state === 'known') expect(typeof so.body.data.completeness.missingCount).toBe('number');
    else expect(so.body.data.completeness.note).toBeTruthy();

    const lan = await nguoi('staff', VI_TRI.thuKho, ['CN01']);
    const dLan = await ban(lan);
    expect(dLan.desk.state).toBe('ok');
    expect(keys(dLan)).not.toContain('scope-figures');
    expect(dLan.desk.blocks.filter((b) => (b as { money?: boolean }).money)).toEqual([]);
    const cam = await call(lan, 'GET', '/api/v1/ban-lam-viec/so-pham-vi');
    expect(cam.status).toBe(403);
    expect(JSON.stringify(cam.body)).toContain('reports:read');
  });

  it('UAT77 tắt khối Hồ sơ ngoại lệ của cửa hàng trưởng: Cường mở lại không còn khối đó, mẫu lên phiên bản 2', async () => {
    const r = await call(ctx, 'POST', '/api/v1/roles', { code: 'cua_hang_truong', label: 'Cửa hàng trưởng', kind: 'job', baseRole: 'staff', reason: 'Vai cửa hàng trưởng thử' });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const roleId = String(r.body.data.id);
    expect((await call(ctx, 'POST', `/api/v1/roles/${roleId}/rules`, { permission: 'documents:read', effect: 'allow', reason: 'Xem chứng từ cửa hàng' })).status).toBe(201);
    const cuong = await nguoiViTri(ctx, 'staff');
    const g = await call(ctx, 'POST', `/api/v1/users/${await idOf(cuong)}/roles`, { tenantRoleId: roleId, scopeType: 'branch', scopeId: await branchId('CN01'), reason: 'Cửa hàng trưởng CN01' });
    expect(g.status, JSON.stringify(g.body)).toBe(201);
    const vai = `tenant:${roleId}`;

    const truoc = await ban(cuong);
    expect(truoc.desk.state).toBe('ok');
    expect(truoc.desk.version).toBe(1);
    expect(keys(truoc)).toContain('exceptions');

    // Kế toán trưởng (Mai không cần; người có quyền cài đặt) tắt khối của vai.
    const ktt = await nguoiViTri(ctx, 'vitri-ke-toan-truong');
    const mau = await call(ktt, 'GET', `/api/v1/ban-lam-viec/mau?role=${encodeURIComponent(vai)}`);
    expect(mau.status, JSON.stringify(mau.body)).toBe(200);
    expect(mau.body.data.version).toBe(1);
    const bat = (mau.body.data.blocks as { key: string; on: boolean }[]).filter((b) => b.on).map((b) => b.key);
    const luu = await call(ktt, 'PUT', '/api/v1/ban-lam-viec/mau', { role: vai, blocks: bat.filter((k) => k !== 'exceptions'), reason: 'Cửa hàng trưởng không cần hồ sơ ngoại lệ' });
    expect(luu.status, JSON.stringify(luu.body)).toBe(200);
    expect(luu.body.data).toMatchObject({ role: vai, version: 2 });

    const sau = await ban(cuong);
    expect(keys(sau)).not.toContain('exceptions');
    expect(sau.desk.version).toBe(2);
    // Thứ tự theo mẫu: hai khối bắt buộc vẫn đứng đầu.
    expect(keys(sau).slice(0, 2)).toEqual(['my-tasks', 'my-drafts']);
    const lai = await call(ktt, 'GET', `/api/v1/ban-lam-viec/mau?role=${encodeURIComponent(vai)}`);
    expect(lai.body.data).toMatchObject({ version: 2, by: expect.stringMatching(/^user:/) });
  });

  it('UAT78 bật "Số của phạm vi" cho thủ kho bị từ chối và nêu quyền còn thiếu, kể cả khi gọi thẳng API', async () => {
    const ktt = await nguoiViTri(ctx, 'vitri-ke-toan-truong');
    const mau = await call(ktt, 'GET', '/api/v1/ban-lam-viec/mau?role=staff');
    expect(mau.status, JSON.stringify(mau.body)).toBe(200);
    const so = (mau.body.data.blocks as { key: string; on: boolean; allowed: boolean; permission: string }[]).find((b) => b.key === 'scope-figures')!;
    expect(so).toMatchObject({ on: false, allowed: false, permission: 'reports:read' });
    const bat = (mau.body.data.blocks as { key: string; on: boolean }[]).filter((b) => b.on).map((b) => b.key);
    const r = await call(ktt, 'PUT', '/api/v1/ban-lam-viec/mau', { role: 'staff', blocks: [...bat, 'scope-figures'], reason: 'Thử bật số cho thủ kho' });
    expect(r.status).toBe(403);
    expect(r.body.error.details).toMatchObject({ missing: [{ block: 'scope-figures', permission: 'reports:read' }] });
    expect(r.body.error.message).toContain('reports:read');
    // Không lưu gì: mẫu vẫn phiên bản cũ, thủ kho vẫn không có khối, không có thêm quyền.
    expect((await call(ktt, 'GET', '/api/v1/ban-lam-viec/mau?role=staff')).body.data.version).toBe(mau.body.data.version);
    const lan = await nguoi('staff', VI_TRI.thuKho, ['CN01']);
    expect(keys(await ban(lan))).not.toContain('scope-figures');
    expect((await call(lan, 'GET', '/api/v1/ban-lam-viec/so-pham-vi')).status).toBe(403);
    // Người không có quyền cài đặt không sửa được mẫu.
    expect((await call(lan, 'PUT', '/api/v1/ban-lam-viec/mau', { role: 'staff', blocks: bat, reason: 'Tự sửa mẫu' })).status).toBe(403);
  });

  it('UAT79 không ẩn được Việc của tôi và Phiếu đang làm dở; khối khác ẩn được', async () => {
    const kt = await nguoi('staff', VI_TRI.keToanTongHop, ['CN01']);
    for (const k of ['my-tasks', 'my-drafts']) {
      const r = await call(kt, 'PUT', '/api/v1/ban-lam-viec/an', { hidden: [k] });
      expect(r.status, k).toBe(400);
      expect(JSON.stringify(r.body)).toContain(k);
    }
    const d = await ban(kt);
    expect(d.desk.blocks.filter((b) => b.required).map((b) => b.key)).toEqual(['my-tasks', 'my-drafts']);
    const r = await call(kt, 'PUT', '/api/v1/ban-lam-viec/an', { hidden: ['scope-figures'] });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const sau = await ban(kt);
    expect(keys(sau)).not.toContain('scope-figures');
    expect(keys(sau)).toEqual(expect.arrayContaining(['my-tasks', 'my-drafts']));
    expect(sau.hidden).toEqual(['scope-figures']);
    // Mẫu chung không cho bỏ khối bắt buộc.
    const ktt = await nguoiViTri(ctx, 'vitri-ke-toan-truong');
    const bo = await call(ktt, 'PUT', '/api/v1/ban-lam-viec/mau', { role: 'staff', blocks: ['my-drafts'], reason: 'Thử bỏ khối bắt buộc' });
    expect(bo.status).toBe(400);
  });
});
