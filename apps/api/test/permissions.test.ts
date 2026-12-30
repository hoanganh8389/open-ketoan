/**
 * [2026-12-22 08:30 PM Nguyễn Văn Thủy] KHUNG-ERP — tệp quyền nạp đúng lúc chạy: kéo theo quyền lõi, gác lệnh dùng chung, vòng đời (đóng góp)
 *
 *  1. perm('<mã>') trả đúng mã đã khai (module đang bật); mã chưa khai → dừng.
 *  2. Bảng gác lệnh dùng chung (route-guards.ts) chỉ dùng mã đã khai, không trùng.
 *  3. Vòng đời khai ở nhóm quyền đều nạp được; phân hệ dùng đúng bản đã khai.
 *  4. Bàn làm việc (khung lõi): luật việc, khối của bàn, nghĩa vụ trỏ mã quyền đã khai (hoặc quyền lõi); khối nào cũng có nguồn đã đăng ký.
 */
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { allPermissions, perm, permissionDef } from '../src/modules/access/permissions.js';
import { ROUTE_GUARDS } from '../src/modules/access/route-guards.js';
import { allWorkflows, workflowOf } from '../src/modules/access/workflows.js';
import { workspaceRegistry } from '@bizcity/module-sdk';
import { TASKS } from '../src/modules/access/desks.js';
import { purchaseWorkflow } from '../src/phan-he/mua-hang/service.js';
import { paymentRequestWorkflow } from '../src/phan-he/quy/payment-requests/payment-request.routes.js';

let app: FastifyInstance;
beforeAll(async () => { app = await buildApp(); await app.ready(); });
afterAll(async () => { await app?.close(); });

describe('Tệp quyền lúc chạy', () => {
  it('perm() trả đúng mã đã khai; mã chưa khai thì ném', () => {
    expect(allPermissions().filter((p) => perm(p.key) !== p.key).map((p) => p.key)).toEqual([]);
    expect(() => perm('kho:not-declared')).toThrow(/chưa khai/);
  });

  it('quyền rủi ro cao không được quyền lõi kéo theo', () => {
    expect(allPermissions().filter((p) => p.risk === 'high' && p.impliedBy).map((p) => p.key)).toEqual([]);
  });

  it('bảng gác lệnh dùng chung chỉ dùng mã đã khai, không trùng dòng', () => {
    expect(ROUTE_GUARDS.filter((g) => !permissionDef(g.permission)).map((g) => g.permission)).toEqual([]);
    const k = ROUTE_GUARDS.map((g) => JSON.stringify([g.method, g.path, g.permission, g.docTypes, g.update]));
    expect(k.length).toBe(new Set(k).size);
  });

  it('vòng đời khai ở nhóm quyền đều nạp được; phân hệ dùng đúng bản đã khai', () => {
    const ds = allWorkflows();
    expect(ds.length).toBe(10);
    expect(ds.find((v) => v.type === 'mua-hang.purchase-document')?.steps.map((b) => b.key)).toContain('approve');
    expect(purchaseWorkflow).toBe(workflowOf('mua-hang.purchase-document'));
    expect(paymentRequestWorkflow).toBe(workflowOf('quy.payment-request'));
  });

  it('luật việc của Bàn làm việc trỏ mã đã khai', () => {
    expect(TASKS.filter((t) => !permissionDef(t.permission) && !t.permission.match(/^(catalog|documents|reports|ledger|payments|periods|settings|users):/)).map((t) => t.key)).toEqual([]);
  });
});

// [2026-12-23 12:30 AM Nguyễn Văn Thủy] BL-25 — bàn mẫu theo vai trên khung lõi: mã quyền của khối / nghĩa vụ phải nằm trong tệp quyền (đóng góp)
describe('Bàn làm việc trên khung lõi', () => {
  const CORE = /^(catalog|documents|reports|ledger|payments|periods|settings|users):/;
  const declared = (p: string | undefined) => !p || !!permissionDef(p) || CORE.test(p);
  it('khối của bàn và nghĩa vụ chỉ dùng mã quyền đã khai', () => {
    const r = workspaceRegistry();
    expect(r.desks.flatMap((d) => d.blocks.filter((b) => !declared(b.permission)).map((b) => `${d.key}/${b.key}: ${b.permission}`))).toEqual([]);
    expect(r.duties.flatMap((d) => [d.permission, d.signPermission, d.reopenPermission].filter((p) => !declared(p)).map((p) => `${d.type}: ${p}`))).toEqual([]);
  });
  it('khối nào có nguồn thì nguồn đã đăng ký; mỗi vai kế toán có bàn', () => {
    const r = workspaceRegistry();
    const src = new Set(r.sources.map((s) => s.key));
    expect(r.desks.flatMap((d) => d.blocks.filter((b) => b.source && !src.has(b.source)).map((b) => `${d.key}/${b.key}`))).toEqual([]);
    // [2026-12-30 12:31 AM Nguyễn Văn Thủy] VFER-G3B — từ 26/12 vai trò hệ thống chỉ owner + staff (vị trí là vai trò đơn vị): mỗi vai hệ thống có bàn (đóng góp)
    expect(r.desks.map((d) => d.key)).toEqual(expect.arrayContaining(['ketoan.owner', 'ketoan.staff']));
  });
  it('lõi mở bàn làm việc; đường tự viết đã gỡ', async () => {
    expect(app.hasRoute({ method: 'GET', url: '/api/v1/workspace/blocks/:block' })).toBe(true);
    expect(app.hasRoute({ method: 'GET', url: '/api/v1/documents/my-drafts' })).toBe(true);
  });
});
