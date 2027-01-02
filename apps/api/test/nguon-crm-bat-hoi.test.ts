// [2027-01-02 05:34 PM Johnny Chu - Chu Hoàng Anh] NGUON-CRM — CRM-05, CRM-13 và các ca bật / tắt / hỏi phễu của đợt 2, chạy API + PostgreSQL thật
/**
 * Cấu hình đi đúng đường sản phẩm: bật / tắt qua API, cổng đọc bằng hàm app đăng ký lúc nạp. Không tự cắm hàm đọc, không mock Kernel, không mock CSDL.
 * "Ngày đã trôi qua" dựng bằng cách lùi khoảng ngày thẳng trong tenants.settings (API cố ý không cho bật lùi ngày).
 */
import { sql } from 'kysely';
import { afterAll, describe, expect, it } from 'vitest';
import { settingsToday } from '@bizcity/platform/core/settings';
import type { Db } from '@bizcity/platform/db/client';
import { postDocumentIn } from '@ketoan/kernel/modules/documents/document.service';
import { env } from '../src/config/env.js';
import { db } from '../src/db/client.js';
import { laBanThu } from '../src/phan-he/ke-toan/nguon-ban/khoang-ngay.js';
import { call, saleDoc, setupTenant, type TestCtx } from './helpers.js';
import { bill, chuanBi, ev, so, tenantIdOf } from './bl-30-khung.js';

const PHEU = '/api/v1/retail/sources/cake';
const BAT = '/api/v1/ke-toan/retail-sources/cake/enable';
const TAT = '/api/v1/ke-toan/retail-sources/cake/disable';
const cong = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const NAY = settingsToday(); const MAI = cong(NAY, 1); const KIA = cong(NAY, 2); const QUA = cong(NAY, -1);

const KHACH = { code: 'KHCAKE2', name: 'Khách đơn online' };
const don = (ma: string, ngay: string, o: Record<string, unknown> = {}) => saleDoc({
  sourceSystem: 'cake', docKey: `cake.order:${ma}`, docNo: `CO${ma}`, docDate: ngay, invoice: undefined, partner: KHACH, payments: [],
  lines: [{ lineKey: 'l1', sku: 'SUA01', name: 'Sữa bột 900g', unit: 'Hộp', qty: 1, amountBeforeTax: 300000, taxCode: 'R08', taxAmount: 24000 }], totals: { beforeTax: 300000, tax: 24000, total: 324000 }, ...o,
});
const gui = (c: TestCtx, d: unknown) => call(c, 'POST', '/api/v1/documents', d);
const pheu = async (c: TestCtx, nguon = 'cake') => { const r = await call(c, 'GET', `/api/v1/retail/sources/${nguon}`); expect(r.status, JSON.stringify(r.body)).toBe(200); return r.body.data; };
const bat = (c: TestCtx, o: Record<string, unknown> = {}) => call(c, 'POST', BAT, { branchCode: 'CN01', reason: 'Thử nguồn Open CRM', ...o });
const tat = (c: TestCtx, o: Record<string, unknown> = {}) => call(c, 'POST', TAT, { branchCode: 'CN01', reason: 'Dừng nguồn Open CRM', ...o });
const coDon = async (t: string, mau = 'cake.%') => (await sql<{ k: string; d: string }>`SELECT doc_key AS k, to_char(doc_date, 'YYYY-MM-DD') AS d FROM accounting_events WHERE tenant_id = ${t} AND doc_key LIKE ${mau} ORDER BY doc_key`.execute(db)).rows;
const luu = async (t: string) => (await sql<{ v: unknown }>`SELECT settings->'retail_sources' AS v FROM tenants WHERE id = ${t}`.execute(db)).rows[0]!.v as Record<string, { branchCode: string; from: string; until: string | null }[]> | null;
const datThang = (t: string, v: unknown) => sql`UPDATE tenants SET settings = jsonb_set(settings, '{retail_sources}', ${JSON.stringify(v)}::jsonb) WHERE id = ${t}`.execute(db);

const mo: TestCtx[] = [];
async function donVi(): Promise<{ c: TestCtx; t: string }> {
  const c = await setupTenant(); mo.push(c);
  const t = await tenantIdOf(c); await chuanBi(c, t);
  return { c, t };
}
afterAll(async () => { for (const c of mo) await c.app.close(); });

describe('Mặc định tắt', () => {
  it('đơn vị mới: phễu off có lý do, đơn cake bị từ chối không lưu; nguồn lạ trả off chứ không 404', async () => {
    const { c, t } = await donVi();
    expect(await pheu(c)).toMatchObject({ source: 'cake', funnel: 'off', branches: [], since: null, windows: [], reason: 'RETAIL_SOURCE_OFF', holds: ['sale', 'sale_return', 'customer_payment'] });
    const r = await gui(c, don('X', NAY));
    expect(r.status).toBe(409);
    expect(r.body.error.details.retailSource).toMatchObject({ code: 'RETAIL_SOURCE_NOT_ACTIVE', reason: 'off' });
    expect(await coDon(t)).toEqual([]);
    for (const la of ['shopee', 'pos', 'kiot']) expect(await pheu(c, la)).toMatchObject({ source: la, funnel: 'off', holds: [], windows: [], reason: 'RETAIL_SOURCE_UNKNOWN' });
    expect((await call(c, 'POST', BAT.replace('cake', 'shopee'), { branchCode: 'CN01', reason: 'Nguồn lạ' })).status).toBe(400);
  });
});

describe('Bật', () => {
  it('mặc định ngày mai; đơn hôm nay bị từ chối before, đơn ngày mai giữ chờ SD-HOLD, sổ không đổi; quầy không đổi', async () => {
    const { c, t } = await donVi();
    const r = await bat(c);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(await pheu(c)).toEqual({ source: 'cake', funnel: 'active', holds: ['sale', 'sale_return', 'customer_payment'], branches: ['CN01'], since: MAI, windows: [{ branchCode: 'CN01', from: MAI, until: null }], reason: null, reasonDetail: null });
    const truoc = await so(t);
    const som = await gui(c, don('S', NAY));
    expect([som.status, som.body.error?.details?.retailSource?.reason]).toEqual([409, 'before']);
    const a = await gui(c, don('A', MAI));
    expect([a.status, a.body.data?.status, a.body.data?.error?.code], JSON.stringify(a.body)).toEqual([200, 'pending', 'SD-HOLD']);
    expect((await coDon(t)).map((x) => x.k)).toEqual(['cake.order:A']);
    expect(await so(t)).toEqual(truoc);
    expect((await gui(c, bill(1, { date: NAY }))).status).toBe(200);
  });

  it('sớm nhất hôm nay; ngày qua, chi nhánh lạ, thiếu lý do bị từ chối và không lưu gì; bật lại khi đang bật không thêm khoảng', async () => {
    const { c, t } = await donVi();
    expect((await bat(c, { from: QUA })).status).toBe(400);
    expect((await bat(c, { from: '2027-02-30' })).status).toBe(400);
    expect((await bat(c, { branchCode: 'CN99' })).status).toBe(400);
    expect((await call(c, 'POST', BAT, { branchCode: 'CN01' })).status).toBe(400);
    expect(await luu(t)).toBeNull();
    expect((await bat(c, { from: NAY })).body.data).toMatchObject({ changed: true });
    expect((await bat(c)).body.data).toMatchObject({ changed: false });
    expect((await bat(c, { from: KIA })).status).toBe(409);
    expect(await luu(t)).toEqual({ cake: [{ branchCode: 'CN01', from: NAY, until: null }] });
  });

  it('hai chi nhánh bật cùng lúc: cả hai khoảng đều còn; tắt một chi nhánh không đụng chi nhánh kia', async () => {
    const { c, t } = await donVi();
    const r = await Promise.all([bat(c, { from: NAY }), bat(c, { branchCode: 'CN02' })]);
    expect(r.map((x) => x.status)).toEqual([200, 200]);
    expect(await pheu(c)).toMatchObject({ funnel: 'active', branches: ['CN01', 'CN02'], since: NAY });
    expect((await tat(c)).status).toBe(200);
    expect(await pheu(c)).toMatchObject({ funnel: 'active', windows: [{ branchCode: 'CN01', from: NAY, until: NAY }, { branchCode: 'CN02', from: MAI, until: null }] });
    expect((await gui(c, don('M1', MAI))).body.error.details.retailSource.reason).toBe('after');
    expect((await gui(c, don('M2', MAI, { branchCode: 'CN02' }))).body.data.status).toBe('pending');
    expect((await coDon(t)).map((x) => x.k)).toEqual(['cake.order:M2']);
  });

  it('bật không làm mất mục cài đặt khác của đơn vị', async () => {
    const { c, t } = await donVi();
    await sql`UPDATE tenants SET settings = jsonb_set(settings, '{muc_khac}', '{"a":1}'::jsonb) WHERE id = ${t}`.execute(db);
    expect((await bat(c)).body.data.changed).toBe(true);
    expect((await sql<{ v: unknown }>`SELECT settings->'muc_khac' AS v FROM tenants WHERE id = ${t}`.execute(db)).rows[0]!.v).toEqual({ a: 1 });
  });
});

describe('CRM-05 tắt khi còn đơn chờ', () => {
  it('closing rồi off; đơn trong khoảng vẫn nhận và giữ, đơn ngày sau bị từ chối không lưu; đơn cũ không tự ghi; không xoá dòng', async () => {
    const { c, t } = await donVi();
    await bat(c, { from: NAY });
    await gui(c, don('A', NAY)); await gui(c, don('B', NAY));
    const truoc = await so(t);
    const r = await tat(c);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(await luu(t)).toEqual({ cake: [{ branchCode: 'CN01', from: NAY, until: NAY }] });
    expect(await pheu(c)).toMatchObject({ funnel: 'closing', reason: 'RETAIL_SOURCE_CLOSING' });
    const sau = await gui(c, don('C', MAI));
    expect([sau.status, sau.body.error.details.retailSource.reason]).toEqual([409, 'after']);
    expect((await gui(c, don('D', NAY))).body.data.error.code).toBe('SD-HOLD');
    expect((await coDon(t)).map((x) => x.k)).toEqual(['cake.order:A', 'cake.order:B', 'cake.order:D']);
    for (const m of ['A', 'B', 'D']) expect(await ev(t, `cake.order:${m}`)).toMatchObject({ status: 'pending', posted_version: null, error_code: 'SD-HOLD' });
    expect(await so(t)).toEqual(truoc);

    // qua ngày cuối: còn đơn chờ ⇒ vẫn closing; hết đơn chờ ⇒ off
    await datThang(t, { cake: [{ branchCode: 'CN01', from: cong(NAY, -9), until: QUA }] });
    expect(await pheu(c)).toMatchObject({ funnel: 'closing' });
    for (const m of ['A', 'B', 'D']) expect((await call(c, 'POST', '/api/v1/documents/cancel', { docKey: `cake.order:${m}`, reason: 'Khách đổi ý' })).status).toBe(200);
    expect(await pheu(c)).toMatchObject({ funnel: 'off', reason: 'RETAIL_SOURCE_OFF', windows: [{ branchCode: 'CN01', from: cong(NAY, -9), until: QUA }] });

    // chủ đã chốt: nguồn đang tắt vẫn nhận chứng từ có ngày nằm trong khoảng đã bật
    const muon = await gui(c, don('E', QUA));
    expect([muon.body.data?.status, muon.body.data?.error?.code]).toEqual(['pending', 'SD-HOLD']);
    expect(await pheu(c)).toMatchObject({ funnel: 'closing' });
    expect(await so(t)).toEqual(truoc);
  });

  it('ngày cuối không sớm hơn ngày chứng từ lớn nhất đã nhận; không nêu thì lấy đúng mốc đó', async () => {
    const { c, t } = await donVi();
    await bat(c, { from: NAY });
    expect((await gui(c, don('A', KIA))).body.data.status).toBe('pending');
    const som = await tat(c, { until: NAY });
    expect(som.status).toBe(409);
    expect(som.body.error.details.retailSource).toMatchObject({ code: 'RETAIL_SOURCE_UNTIL_TOO_EARLY', earliest: KIA });
    expect((await tat(c)).status).toBe(200);
    expect(await luu(t)).toEqual({ cake: [{ branchCode: 'CN01', from: NAY, until: KIA }] });
    expect((await tat(c)).body.data.changed).toBe(false);
  });

  it('bật lại sau khi tắt: khoảng mới nối sau khoảng cũ, dòng cũ còn nguyên; tắt khi chưa bật bị từ chối', async () => {
    const { c, t } = await donVi();
    expect((await tat(c)).status).toBe(409);
    await bat(c, { from: NAY }); await tat(c);
    expect((await bat(c, { from: NAY })).status).toBe(409);
    expect((await bat(c)).status).toBe(200);
    expect(await luu(t)).toEqual({ cake: [{ branchCode: 'CN01', from: NAY, until: NAY }, { branchCode: 'CN01', from: MAI, until: null }] });
    expect(await pheu(c)).toMatchObject({ funnel: 'active', since: NAY });
  });

  it('tắt trước ngày bắt đầu: khoảng đó không nhận ngày nào, dòng vẫn còn, bật lại được', async () => {
    const { c, t } = await donVi();
    await bat(c, { from: KIA });
    expect((await tat(c)).status).toBe(200);
    expect(await luu(t)).toEqual({ cake: [{ branchCode: 'CN01', from: KIA, until: NAY }] });
    expect(await pheu(c)).toMatchObject({ funnel: 'off', windows: [], since: null });
    expect((await gui(c, don('A', KIA))).status).toBe(409);
    expect((await bat(c)).status).toBe(200);
    expect(await pheu(c)).toMatchObject({ funnel: 'active', since: MAI });
  });
});

describe('CRM-13 hai sổ, hai khoá; quyền', () => {
  it('mỗi khoá chỉ thấy phễu của sổ mình; mã đơn vị trong thân hay tham số không đổi được sổ', async () => {
    const A = await donVi(); const B = await donVi();
    await bat(A.c, { from: NAY });
    const hoi = async (x: TestCtx, q = '') => (await x.app.inject({ method: 'GET', url: `${PHEU}${q}`, headers: { 'x-api-key': x.apiKey } })).json().data;
    expect(await hoi(A.c)).toMatchObject({ funnel: 'active' });
    expect(await hoi(B.c)).toMatchObject({ funnel: 'off', windows: [] });
    expect(await hoi(B.c, `?tenantId=${A.t}&tenantCode=${A.c.tenantCode}`)).toMatchObject({ funnel: 'off', windows: [] });
    const r = await B.c.app.inject({ method: 'POST', url: '/api/v1/documents', headers: { 'x-api-key': B.c.apiKey }, payload: { ...don('X', NAY), tenantId: A.t, tenantCode: A.c.tenantCode } as never });
    expect(r.statusCode).toBe(409);
    await bat(B.c, { from: NAY }); await tat(B.c);
    expect(await hoi(A.c)).toMatchObject({ funnel: 'active', windows: [{ branchCode: 'CN01', from: NAY, until: null }] });
    expect([await coDon(A.t), await coDon(B.t)]).toEqual([[], []]);
  });

  it('khoá tích hợp (documents:write) hỏi được phễu, không bật tắt được; khoá chỉ đọc và người chưa đăng nhập không hỏi được; trả lời không có số đơn, tiền, tên khách', async () => {
    const { c, t } = await donVi();
    await bat(c, { from: NAY }); await gui(c, don('BIMAT', NAY));
    const khoa = async (scopes: string[]) => (await call(c, 'POST', '/api/v1/api-keys', { name: `Thử ${scopes[0]}`, scopes })).body.data.key as string;
    const crm = await khoa(['documents:write']); const doc = await khoa(['reports:read']);
    const goi = (key: string, method: 'GET' | 'POST', url: string, payload?: object) => c.app.inject({ method, url, payload, headers: { 'x-api-key': key, 'idempotency-key': `k-${Math.random()}` } });
    const r = await goi(crm, 'GET', PHEU);
    expect(r.statusCode, r.body).toBe(200);
    expect(Object.keys(r.json().data).sort()).toEqual(['branches', 'funnel', 'holds', 'reason', 'reasonDetail', 'since', 'source', 'windows']);
    expect(r.body).not.toMatch(/BIMAT|KHCAKE2|324000/);
    expect((await goi(crm, 'POST', BAT, { branchCode: 'CN02', reason: 'CRM tự bật' })).statusCode).toBe(403);
    expect((await goi(crm, 'POST', TAT, { branchCode: 'CN01', reason: 'CRM tự tắt' })).statusCode).toBe(403);
    expect((await goi(doc, 'GET', PHEU)).statusCode).toBe(403);
    expect((await c.app.inject({ method: 'GET', url: PHEU })).statusCode).toBe(401);
    expect(await luu(t)).toEqual({ cake: [{ branchCode: 'CN01', from: NAY, until: null }] });
  });

  it('người không có settings:write không bật được; người chỉ làm ở CN01 không bật được CN02', async () => {
    const { c, t } = await donVi();
    const MK = 'NguonBan@12345';
    const chiNhanh = (await call(c, 'GET', '/api/v1/branches')).body.data as { id: string; code: string }[];
    const nguoi = async (ma: string, quyen: string[], themCN02?: string) => {
      const role = (await call(c, 'POST', '/api/v1/roles', { code: ma, label: ma, kind: 'job', baseRole: 'staff', reason: 'Thử quyền nguồn bán' })).body.data.id;
      for (const permission of quyen) expect((await call(c, 'POST', `/api/v1/roles/${role}/rules`, { permission, effect: 'allow', reason: 'Thử quyền nguồn bán' })).status).toBe(201);
      const u = (await call(c, 'POST', '/api/v1/users', { email: `${ma}@nguon.local`, fullName: ma, role: 'staff', password: MK })).body.data;
      const g = await call(c, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: role, scopeType: 'branch', scopeId: String(chiNhanh.find((b) => b.code === 'CN01')!.id), reason: 'Thử quyền nguồn bán' });
      expect(g.status, JSON.stringify(g.body)).toBe(201);
      if (themCN02) expect((await call(c, 'POST', `/api/v1/users/${u.id}/roles`, { tenantRoleId: themCN02, scopeType: 'branch', scopeId: String(chiNhanh.find((b) => b.code === 'CN02')!.id), reason: 'Chỉ xem ở CN02' })).status).toBe(201);
      const tok = (await c.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: c.tenantCode, email: `${ma}@nguon.local`, password: MK } })).json().data.token as string;
      return Object.assign((branchCode: string) => call(c, 'POST', BAT, { branchCode, reason: 'Thử' }, { authorization: `Bearer ${tok}`, 'x-chi-nhanh': 'CN01' }), { role: String(role) });
    };
    const xem = await nguoi('chi-xem', ['documents:read']);
    expect((await xem('CN01')).status).toBe(403);
    const quanLy = await nguoi('quan-ly-cn01', ['settings:write']);
    expect((await quanLy('CN02')).status).toBe(403);
    const haiNoi = await nguoi('hai-noi', ['settings:write'], xem.role); // quản CN01, chỉ xem CN02
    expect((await haiNoi('CN02')).status).toBe(403);
    expect(await luu(t)).toBeNull();
    const duoc = await quanLy('CN01');
    expect(duoc.status, JSON.stringify(duoc.body)).toBe(200);
  });

  it('mỗi lần bật, tắt để lại vết: ai, lúc nào, trước, sau, lý do; lời gọi không đổi gì thì không thêm vết thay đổi', async () => {
    const { c, t } = await donVi();
    await bat(c, { from: NAY, reason: 'Mở thử CN01' }); await bat(c); await tat(c, { reason: 'Hết thử' });
    const v = (await sql<{ a: string; actor: string; at: Date; b: any; s: any }>`SELECT n->>'action' AS a, l.actor, l.created_at AS at, n->'before' AS b, n->'after' AS s
      FROM audit_logs l CROSS JOIN LATERAL jsonb_array_elements(l.after_data->'notes'->'audit') n
      WHERE l.tenant_id = ${t} AND jsonb_typeof(l.after_data->'notes'->'audit') = 'array' AND n->>'action' LIKE 'settings.retail-source.%' ORDER BY l.id`.execute(db)).rows;
    expect(v.map((x) => x.a)).toEqual(['settings.retail-source.enable', 'settings.retail-source.disable']);
    expect(v[0]).toMatchObject({ b: { windows: [] }, s: { source: 'cake', branchCode: 'CN01', reason: 'Mở thử CN01', windows: [{ from: NAY, until: null }] } });
    expect(v[1]).toMatchObject({ b: { windows: [{ from: NAY, until: null }] }, s: { reason: 'Hết thử', windows: [{ from: NAY, until: NAY }] } });
    for (const x of v) { expect(x.actor).toMatch(/^user:/); expect(Date.now() - x.at.getTime()).toBeLessThan(120_000); }
  });
});

describe('Cấu hình hỏng', () => {
  it.each([['không phải danh sách', { cake: 'bat' }], ['cả mục là chữ', 'bat'], ['ngày sai', { cake: [{ branchCode: 'CN01', from: 'hôm nay', until: null }] }], ['ngày không có thật', { cake: [{ branchCode: 'CN01', from: '2027-02-30', until: null }] }], ['thiếu until', { cake: [{ branchCode: 'CN01', from: '2020-01-01' }] }], ['mục rỗng kiểu null', { cake: null }]])(
    '%s: phễu không bao giờ active và nói lý do; chứng từ giữ chờ, không ghi; bật tắt bị từ chối, không ghi đè', async (_ten, hong) => {
      const { c, t } = await donVi();
      await datThang(t, hong);
      const truoc = await so(t);
      expect(await pheu(c)).toMatchObject({ funnel: 'off', windows: [], reason: 'RETAIL_SOURCE_CONFIG_BROKEN' });
      const r = await gui(c, don('H', NAY));
      expect([r.body.data?.status, r.body.data?.error?.code], JSON.stringify(r.body)).toEqual(['pending', 'SD-HOLD']);
      expect(r.body.data.error.message).toContain('Cấu hình nguồn cake');
      expect(await so(t)).toEqual(truoc);
      for (const f of [bat, tat]) { const x = await f(c); expect([x.status, x.body.error.details.retailSource.code]).toEqual([409, 'RETAIL_SOURCE_CONFIG_BROKEN']); }
      expect(await luu(t)).toEqual(hong);
    });
});

describe('Đua giữa hỏi, gửi và tắt', () => {
  it('phễu trả active rồi bị tắt trước khi gửi: cửa nạp tự từ chối, không lưu', async () => {
    const { c, t } = await donVi();
    await bat(c, { from: NAY });
    expect((await pheu(c)).funnel).toBe('active');
    await tat(c);
    expect((await gui(c, don('A', MAI))).status).toBe(409);
    expect(await coDon(t)).toEqual([]);
  });

  it('chứng từ đã qua cửa nhưng chưa lưu xong thì lệnh tắt phải chờ rồi tính cả ngày của nó', async () => {
    const { c, t } = await donVi();
    await bat(c, { from: NAY });
    let tha!: () => void; const giu = new Promise<void>((r) => { tha = r; });
    let daQua!: () => void; const qua = new Promise<void>((r) => { daQua = r; });
    const auth = { tenantId: t, actor: 'user:crm', actorName: 'Khoá CRM (test)', kind: 'user', role: 'owner', roles: [], permissions: new Set(['documents:write', 'documents:read']) } as never;
    const nhan = db.transaction().execute(async (trx) => {
      await sql`SELECT set_config('bizcity.tenant_id', ${t}, true)`.execute(trx);
      const r = await postDocumentIn(trx as unknown as Db, auth, don('CHAM', KIA) as never);
      daQua(); await giu; return r;
    });
    await Promise.race([qua, nhan]);
    let xong = false;
    const lenh = tat(c).then((r) => { xong = true; return r; });
    await new Promise((r) => setTimeout(r, 700));
    expect(xong).toBe(false);
    tha(); await nhan;
    expect((await lenh).status).toBe(200);
    expect(await luu(t)).toEqual({ cake: [{ branchCode: 'CN01', from: NAY, until: KIA }] });
  });

  it('20 đơn đổ vào cùng lúc với lệnh tắt: không đơn nào được lưu có ngày sau ngày cuối, không đơn nào được ghi', async () => {
    const { c, t } = await donVi();
    await bat(c, { from: NAY });
    const truoc = await so(t);
    const kq = await Promise.all([...Array.from({ length: 10 }, (_, i) => gui(c, don(`D${i}`, MAI))), tat(c), ...Array.from({ length: 10 }, (_, i) => gui(c, don(`E${i}`, MAI)))]);
    const lenh = kq[10]!; expect(lenh.status).toBe(200);
    const den = (await luu(t))!.cake![0]!.until!;
    const luuDuoc = await coDon(t);
    expect(luuDuoc.every((x) => x.d <= den)).toBe(true);
    const nhan = kq.filter((_, i) => i !== 10);
    expect(nhan.filter((r) => r.status === 200).length).toBe(luuDuoc.length);
    expect(nhan.filter((r) => r.status !== 200).every((r) => r.status === 409 && r.body.error.details.retailSource.code === 'RETAIL_SOURCE_NOT_ACTIVE')).toBe(true);
    expect(await so(t)).toEqual(truoc);
  });
});

describe('Rào tới khi có đợt khách (§14): chỉ bản thử mới bật được', () => {
  it('bản thử = đang chạy test hoặc bản cài có nhãn môi trường; bản thật, kể cả quên đặt NODE_ENV, là không', () => {
    expect(laBanThu({ NODE_ENV: 'test', ENV_LABEL: '' })).toBe(true);
    expect(laBanThu({ NODE_ENV: 'production', ENV_LABEL: 'BẢN TEST' })).toBe(true);
    expect(laBanThu({ NODE_ENV: 'production', ENV_LABEL: '' })).toBe(false);
    expect(laBanThu({ NODE_ENV: 'production', ENV_LABEL: '  ' })).toBe(false);
    expect(laBanThu({ NODE_ENV: 'development', ENV_LABEL: '' })).toBe(false);
  });

  it('bản thật: phễu off kèm lý do dù cấu hình đã có khoảng ngày; không bật được; đơn mới bị từ chối; đơn đang chờ vẫn chờ; tắt vẫn được', async () => {
    const { c, t } = await donVi();
    await bat(c, { from: NAY }); await gui(c, don('A', NAY));
    const e = env as { NODE_ENV: string; ENV_LABEL: string }; const cu = { NODE_ENV: e.NODE_ENV, ENV_LABEL: e.ENV_LABEL };
    Object.assign(e, { NODE_ENV: 'production', ENV_LABEL: '' });
    try {
      expect(await pheu(c)).toMatchObject({ funnel: 'off', windows: [], reason: 'RETAIL_SOURCE_TRIAL_ONLY', reasonDetail: { help_code: 'retail_source_trial_only' } });
      const b = await bat(c, { branchCode: 'CN02' });
      expect([b.status, b.body.error.details.retailSource.code]).toEqual([409, 'RETAIL_SOURCE_TRIAL_ONLY']);
      expect((await gui(c, don('B', NAY))).status).toBe(409);
      expect(await ev(t, 'cake.order:A')).toMatchObject({ status: 'pending', posted_version: null });
      expect((await tat(c)).status).toBe(200);
    } finally { Object.assign(e, cu); }
    expect(await luu(t)).toEqual({ cake: [{ branchCode: 'CN01', from: NAY, until: NAY }] });
  });
});
