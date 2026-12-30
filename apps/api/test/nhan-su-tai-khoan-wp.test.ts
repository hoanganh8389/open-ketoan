/**
 * PHASE-044 — B12 §9.4b / NT-NS-018: tạo tài khoản WordPress (POS) từ hồ sơ qua cầu nối.
 * Trên CSDL test, dữ liệu giả: hồ sơ NVW1 (email nvw1@ketoan.local), chức vụ ban_hang, nơi làm việc CN01; tài khoản WordPress wp:301.
 * Kiểm: đơn vị chưa chọn WordPress → từ chối; chỉ người có quyền phân quyền gửi; mật khẩu tạm hiện một lần, chỉ lưu bản băm WordPress (kiểm lại
 * được) và bản băm bị xoá khi cầu nối báo xong; chỉ khoá API kéo / báo; báo lặp vô hại; đã có tài khoản thì cập nhật không đổi mật khẩu;
 * đặt lại / khoá; lỗi cầu nối hiện ở hồ sơ.
 */
// [2026-12-24 02:45 PM khanhtd] PHASE-044 — B12 §9.4b: test tài khoản POS từ hồ sơ (đóng góp)
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { beforeAll, describe, expect, it } from 'vitest';
import { runModuleMigrations } from '@bizcity/platform/db/module-db';
import { sql } from 'kysely';
import { buildApp } from '../src/app.js';
import { syncBundled } from '../src/core/module-lifecycle.js';
import { db } from '../src/db/client.js';
import { wpHashWith } from '../../../modules/nhan-su/api/domain/mat-khau-wp.js';
import { setupTenant, type TestCtx } from './helpers.js';

const DIR = fileURLToPath(new URL('../../../modules/nhan-su/', import.meta.url));
const HAS = existsSync(path.join(DIR, 'bizcity.module.json'));
const READS = ['bizcity_read.branches', 'bizcity_read.dimensions', 'bizcity_read.partners'];
const M = '/api/v1/m/nhan-su';

type Res = { statusCode: number; body: string; json: () => { data: any; error?: any } };

describe.skipIf(!HAS)('PHASE-044 — tài khoản POS (WordPress) từ hồ sơ', () => {
  let ctx: TestCtx;
  let app: FastifyInstance;
  let k = 0;
  const idem = () => ({ 'idempotency-key': `nhan-su-tkwp-${++k}-${Date.now()}` });
  const req = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}), headers: { authorization: `Bearer ${ctx.token}`, ...(method === 'GET' ? {} : idem()) },
  }) as Promise<Res>;
  const byKey = (method: 'GET' | 'POST', url: string, payload?: unknown) => app.inject({
    method, url, ...(payload ? { payload: payload as never } : {}), headers: { 'x-api-key': ctx.apiKey, ...(method === 'GET' ? {} : idem()) },
  }) as Promise<Res>;
  const ok = (r: Res) => { expect(r.statusCode, r.body.slice(0, 800)).toBeLessThan(300); return r.json().data; };
  let empId = '';
  const emp = async () => ok(await req('GET', `${M}/nhan-vien/${empId}`));
  const ask = async (kind: 'tao' | 'dat-lai' | 'khoa') => req('POST', `${M}/nhan-vien/${empId}/tai-khoan-wp`, { id: empId, version: (await emp()).version, kind });
  const passHashes = async () => db.transaction().execute(async (trx) => {
    await sql`SET LOCAL ROLE NONE`.execute(trx);
    return (await sql<{ status: string; pass_hash: string | null }>`SELECT status, pass_hash FROM mod_nhan_su.wp_account_requests WHERE employee_id = ${empId}::bigint ORDER BY id`.execute(trx)).rows;
  });

  beforeAll(async () => {
    ctx = await setupTenant();
    await runModuleMigrations('nhan-su', path.join(DIR, 'migrations'), { reads: READS });
    await db.transaction().execute(async (trx) => { await sql`SET LOCAL ROLE NONE`.execute(trx); await syncBundled('test:nhan-su-tkwp', trx as never); });
    app = await buildApp();
    ok(await req('PUT', '/api/v1/dimensions/employee/NVW1', { name: 'Nhân viên NVW1' }));
    ok(await req('POST', `${M}/nhan-vien`, { code: 'NVW1', fullName: 'Nhân viên NVW1', branchCode: 'CN01', hireDate: '2026-01-01', wageRegion: 1, status: 'official', dependents: [] }));
    empId = (ok(await req('GET', `${M}/nhan-vien`)).items as any[]).find((e) => e.code === 'NVW1').id;
    ok(await req('POST', '/api/v1/roles', { code: 'r-ban-hang-wp', label: 'Bán hàng', kind: 'job', baseRole: 'staff', reason: 'Lập vai thử' }));
    const roles = (ok(await req('GET', '/api/v1/roles')) as any[]).map((r) => ({ key: r.code ?? r.key, label: r.label, kind: r.kind, isActive: r.isActive !== false }));
    ok(await req('POST', `${M}/chuc-vu/dong-bo`, { roles }));
    const pos = (ok(await req('GET', `${M}/chuc-vu`)).items as any[]).find((p) => p.roleKey === 'r-ban-hang-wp');
    ok(await req('POST', `${M}/chuc-vu`, { id: pos.id, rowVersion: pos.rowVersion, scopeLevel: '', scopeMode: 'one', isActive: true, posRole: 'tmd_pos_user' }));
    const e = await emp();
    ok(await req('POST', `${M}/nhan-vien/${empId}/quyen`, { id: empId, version: e.version, positionId: pos.id, scopeCodes: ['CN01'], loginEmail: 'nvw1@ketoan.local' }));
  });

  it('đơn vị chưa chọn WordPress → không gửi được yêu cầu', async () => {
    const r = await ask('tao');
    expect(r.statusCode).toBe(409);
    expect(r.body).toContain('NS_TKWP_OFF');
  });

  it('tạo: mật khẩu tạm trả một lần, chỉ lưu bản băm WordPress; cầu nối kéo (chỉ khoá API), báo xong thì bản băm bị xoá, hồ sơ gắn wp:<ID>', async () => {
    ok(await req('PUT', '/api/v1/settings/values/bizcity.nhan_su.account_source', { value: 'wordpress', reason: 'Cài đặt thử' }));
    const a = ok(await ask('tao'));
    const pw: string = a.temporaryPassword;
    expect(pw).toMatch(/^[A-Za-z0-9]{12}$/);
    expect(a.employee.wpAccountState).toBe('queued');
    expect((await req('GET', `${M}/tai-khoan-wp/yeu-cau`)).statusCode).toBe(403);
    const pulled = ok(await byKey('GET', `${M}/tai-khoan-wp/yeu-cau`)).items;
    expect(pulled).toHaveLength(1);
    const it0 = pulled[0];
    expect([it0.kind, it0.email, it0.posRole, it0.branchCodes, it0.wpSub]).toEqual(['sync', 'nvw1@ketoan.local', 'tmd_pos_user', ['CN01'], null]);
    expect(it0.passHash).toMatch(/^\$P\$B[./0-9A-Za-z]{30}$/);
    expect(it0.passHash).not.toContain(pw);
    expect(wpHashWith(pw, it0.passHash.slice(0, 12))).toBe(it0.passHash); // WordPress kiểm được mật khẩu tạm
    expect(JSON.stringify(ok(await req('GET', `${M}/nhan-vien/${empId}/tai-khoan-wp`)))).not.toContain('$P$');
    expect((await req('POST', `${M}/tai-khoan-wp/ket-qua`, { results: [{ id: it0.id, ok: true, wpSub: 'wp:301' }] })).statusCode).toBe(403);
    const done = ok(await byKey('POST', `${M}/tai-khoan-wp/ket-qua`, { results: [{ id: it0.id, ok: true, wpSub: 'wp:301' }] }));
    expect(done).toEqual({ done: 1, failed: 0, skipped: 0 });
    const again = ok(await byKey('POST', `${M}/tai-khoan-wp/ket-qua`, { results: [{ id: it0.id, ok: true, wpSub: 'wp:301' }] }));
    expect(again.skipped).toBe(1);
    const e = await emp();
    expect([e.wpSub, e.wpAccountState]).toEqual(['wp:301', 'ready']);
    expect((await passHashes()).every((r) => r.pass_hash === null)).toBe(true);
    expect(ok(await byKey('GET', `${M}/tai-khoan-wp/yeu-cau`)).items).toHaveLength(0);
  });

  it('đã có tài khoản: Tạo = cập nhật vai / cửa hàng, không sinh mật khẩu; Đặt lại sinh mật khẩu mới; lỗi cầu nối hiện ở hồ sơ', async () => {
    const s = ok(await ask('tao'));
    expect(s.temporaryPassword).toBeNull();
    const p1 = ok(await byKey('GET', `${M}/tai-khoan-wp/yeu-cau`)).items[0];
    expect([p1.kind, p1.wpSub, p1.passHash]).toEqual(['sync', 'wp:301', null]);
    // Gửi yêu cầu mới khi yêu cầu cũ còn chờ: yêu cầu cũ bị thay, chỉ một yêu cầu chờ
    const r = ok(await ask('dat-lai'));
    expect(r.temporaryPassword).toMatch(/^[A-Za-z0-9]{12}$/);
    const items = ok(await byKey('GET', `${M}/tai-khoan-wp/yeu-cau`)).items;
    expect(items.map((x: any) => x.kind)).toEqual(['reset']);
    expect((await passHashes()).filter((x) => x.status === 'superseded').every((x) => x.pass_hash === null)).toBe(true);
    ok(await byKey('POST', `${M}/tai-khoan-wp/ket-qua`, { results: [{ id: items[0].id, ok: false, error: 'WP_USER_GONE' }] }));
    const e = await emp();
    expect([e.wpAccountState, e.wpAccountError]).toEqual(['failed', 'WP_USER_GONE']);
    expect((await passHashes()).every((x) => x.pass_hash === null)).toBe(true);
  });

  it('khoá: cầu nối báo xong → tài khoản POS đã khoá; hồ sơ không có tài khoản POS thì không khoá được', async () => {
    ok(await ask('khoa'));
    const p = ok(await byKey('GET', `${M}/tai-khoan-wp/yeu-cau`)).items[0];
    expect([p.kind, p.wpSub, p.passHash]).toEqual(['lock', 'wp:301', null]);
    ok(await byKey('POST', `${M}/tai-khoan-wp/ket-qua`, { results: [{ id: p.id, ok: true, wpSub: 'wp:301' }] }));
    expect((await emp()).wpAccountState).toBe('locked');
    // Báo sai tài khoản so với tài khoản đã gắn → lỗi, không đổi danh tính
    ok(await ask('tao'));
    const q = ok(await byKey('GET', `${M}/tai-khoan-wp/yeu-cau`)).items[0];
    ok(await byKey('POST', `${M}/tai-khoan-wp/ket-qua`, { results: [{ id: q.id, ok: true, wpSub: 'wp:999' }] }));
    const e = await emp();
    expect([e.wpSub, e.wpAccountError]).toEqual(['wp:301', 'WP_SUB_MISMATCH']);
  });
  it('ngừng dùng hồ sơ (chờ khoá): khoá tài khoản POS xong mà hồ sơ không có người dùng open-ketoan → hồ sơ Đã khoá, hết nhắc chưa khoá', async () => {
    ok(await req('PUT', '/api/v1/dimensions/employee/NVW2', { name: 'Nhân viên NVW2' }));
    ok(await req('POST', `${M}/nhan-vien`, { code: 'NVW2', fullName: 'Nhân viên NVW2', branchCode: 'CN01', hireDate: '2026-01-01', wageRegion: 1, status: 'official', dependents: [] }));
    const id = (ok(await req('GET', `${M}/nhan-vien`)).items as any[]).find((e) => e.code === 'NVW2').id;
    const pos = (ok(await req('GET', `${M}/chuc-vu`)).items as any[]).find((p) => p.roleKey === 'r-ban-hang-wp');
    let e = ok(await req('GET', `${M}/nhan-vien/${id}`));
    ok(await req('POST', `${M}/nhan-vien/${id}/quyen`, { id, version: e.version, positionId: pos.id, scopeCodes: ['CN01'], loginEmail: 'nvw2@ketoan.local' }));
    e = ok(await req('GET', `${M}/nhan-vien/${id}`));
    ok(await req('POST', `${M}/nhan-vien/${id}/tai-khoan-wp`, { id, version: e.version, kind: 'tao' }));
    const p = ok(await byKey('GET', `${M}/tai-khoan-wp/yeu-cau`)).items[0];
    ok(await byKey('POST', `${M}/tai-khoan-wp/ket-qua`, { results: [{ id: p.id, ok: true, wpSub: 'wp:302' }] }));
    e = ok(await req('GET', `${M}/nhan-vien/${id}`));
    ok(await req('POST', `${M}/nhan-vien/${id}/ngung`, { version: e.version, active: false }));
    e = ok(await req('GET', `${M}/nhan-vien/${id}`));
    expect([e.accountState, e.userId ?? null]).toEqual(['revoke', null]);
    // Hồ sơ đã ngừng dùng vẫn gửi khoá POS được; Tạo / cập nhật thì bị chặn
    expect((await req('POST', `${M}/nhan-vien/${id}/tai-khoan-wp`, { id, version: e.version, kind: 'tao' })).body).toContain('NS_TK_LEAVING');
    ok(await req('POST', `${M}/nhan-vien/${id}/tai-khoan-wp`, { id, version: e.version, kind: 'khoa' }));
    const q = ok(await byKey('GET', `${M}/tai-khoan-wp/yeu-cau`)).items[0];
    ok(await byKey('POST', `${M}/tai-khoan-wp/ket-qua`, { results: [{ id: q.id, ok: true, wpSub: 'wp:302' }] }));
    e = ok(await req('GET', `${M}/nhan-vien/${id}`));
    expect([e.accountState, e.wpAccountState, e.wpSub, e.code]).toEqual(['locked', 'locked', 'wp:302', 'NVW2']);
  });
});
