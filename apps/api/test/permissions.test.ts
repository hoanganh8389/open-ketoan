/**
 * [2026-12-22 08:30 PM Nguyễn Văn Thủy] KHUNG-ERP — tệp quyền nạp đúng lúc chạy: kéo theo quyền lõi, gác lệnh dùng chung, vòng đời (đóng góp)
 *
 *  1. perm('<mã>') trả đúng mã đã khai (module đang bật); mã chưa khai → dừng.
 *  2. Bảng gác lệnh dùng chung (route-guards.ts) chỉ dùng mã đã khai, không trùng.
 *  3. Vòng đời khai ở nhóm quyền đều nạp được; phân hệ dùng đúng bản đã khai.
 *  4. Bàn làm việc: luật việc trỏ mã quyền đã khai (hoặc quyền lõi).
 */
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { allPermissions, perm, permissionDef } from '../src/modules/access/permissions.js';
import { ROUTE_GUARDS } from '../src/modules/access/route-guards.js';
import { allWorkflows, workflowOf } from '../src/modules/access/workflows.js';
import { TASKS } from '../src/modules/access/workspace.js';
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
