/**
 * Tiện ích kiểm thử: dựng app, tạo đơn vị riêng cho mỗi lần chạy, gọi API; kiểm bất biến sổ sau mỗi tệp test (test/setup.ts).
 */
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { APPROVABLE_DOC_TYPES } from '@ketoan/contracts';
import { buildApp } from '../src/app.js';
import { runMigrations } from '../src/db/migrate.js';
import { seed } from '../src/db/seed.js';
import { Kysely, PostgresDialect, sql } from 'kysely';
import pg from 'pg';
import { env } from '../src/config/env.js';
import type { Database } from '../src/db/types.js';
import { registerDiagnostics, runDiagnostics } from '../src/modules/system/diagnostics.js';
import { LEDGER_DIAGNOSTICS } from '@ketoan/kernel/modules/ledger/ledger.diagnostics';

// [2026-12-13 01:19 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-15 B6-4: chỉ còn đường Universal App Runner.
/** Tên đường chạy, còn dùng trong tiêu đề `describe` của một số tệp. */
export const testRuntime = (): 'uar' => 'uar';

export const appForTest = (): Promise<FastifyInstance> => buildApp();

export interface TestCtx {
  app: FastifyInstance;
  token: string;
  apiKey: string;
  tenantCode: string;
}

/** Đơn vị do tệp test đang chạy tạo bằng setupTenant — afterAll chung (test/setup.ts) kiểm sổ của từng đơn vị. */
export const createdTenants: string[] = [];

/**
 * Bất biến sổ (PHASES 2.2, R-QG-5): mọi kiểm mức error của tự chẩn đoán L3 (Nợ = Có, số dư ngày khớp dòng, đảo đúng một lần,
 * không bút toán mồ côi, posted_version) phải đạt trên các đơn vị test. Cùng bộ kiểm với GET /api/v1/system/diagnostics.
 * Dùng kết nối riêng (tự đóng): tệp test thường đã closeDb() trong afterAll của mình trước khi afterAll chung chạy.
 */
export async function assertLedgerInvariants(tenantCodes: readonly string[] = createdTenants): Promise<void> {
  if (!tenantCodes.length) return;
  registerDiagnostics(LEDGER_DIAGNOSTICS);
  const conn = new Kysely<Database>({ dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString: env.DATABASE_URL, max: 2 }) }) });
  try {
    const bad: string[] = [];
    for (const t of await conn.selectFrom('tenants').select(['id', 'code']).where('code', 'in', [...tenantCodes]).execute()) {
      const r = await runDiagnostics({ tenantId: t.id }, { layer: 'L3', db: conn });
      for (const c of r.checks.filter((x) => x.level === 'error')) bad.push(`${t.code} ${c.code} ×${c.count} (${c.sample.slice(0, 5).join(', ')})`);
    }
    if (bad.length) throw new Error(`Sổ của đơn vị test sai bất biến: ${bad.join('; ')}`);
  } finally {
    await conn.destroy();
  }
}

export async function setupTenant(): Promise<TestCtx> {
  const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const tenantCode = `t${suffix}`;
  createdTenants.push(tenantCode);
  const apiKey = `kt_test_${suffix}_key`;
  process.env.SEED_TENANT_CODE = tenantCode;
  process.env.SEED_TENANT_NAME = `Đơn vị kiểm thử ${suffix}`;
  process.env.SEED_ADMIN_EMAIL = 'tester@ketoan.local';
  process.env.SEED_ADMIN_PASSWORD = 'Test@123';
  process.env.SEED_API_KEY = apiKey;
  const log = console.log;
  console.log = () => {}; // seed in nhiều dòng; tắt cho gọn
  try {
    await runMigrations(() => {});
    await seed();
  } finally {
    console.log = log;
  }
  const app = await appForTest();
  const res = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode, email: 'tester@ketoan.local', password: 'Test@123' } });
  const token = res.json().data.token as string;
  // Mặc định chứng từ chờ định khoản ở trạm ACC14; phép thử cần ghi sổ ngay để kiểm định khoản → bật "định khoản ngay"
  // cho mọi loại (phép thử chế độ chờ đặt lại riêng).
  const auto = Object.fromEntries(APPROVABLE_DOC_TYPES.map((t) => [t, 'auto']));
  await app.inject({ method: 'PUT', url: '/api/v1/settings/posting-modes', payload: auto, headers: { authorization: `Bearer ${token}` } });
  // [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — máy bán mặc định ghi sổ sau chốt ngày; phép thử cũ kiểm định khoản ngay khi bán → đặt "ngay"
  //   (phép thử chốt ngày pos-chot-ngay.test.ts đặt lại riêng) (đóng góp)
  // [2026-12-30 03:10 PM Nguyễn Văn Thủy] APPROVAL-FLOW — phiếu nhập mua, phiếu bán mặc định phải qua quy trình duyệt; phép thử nghiệp vụ cũ
  //   duyệt thẳng → tắt quy trình hai loại này (phép thử quy trình bật lại riêng: trinh-duyet-mua, quy-trinh-duyet-*) (đóng góp)
  for (const type of ['mua-hang.receipt', 'phieu-ban.doc']) {
    await app.inject({ method: 'PUT', url: `/api/v1/approval-flows/${type}`, payload: { type, on: false, levels: {}, reason: 'Phép thử nghiệp vụ cũ duyệt thẳng' }, headers: { authorization: `Bearer ${token}`, 'idempotency-key': `setup-${type}-${suffix}` } });
  }
  // [2026-12-31 10:20 PM Johnny Chu - Chu Hoàng Anh] NGUOI-LAP-KHONG-DUYET — phép thử nghiệp vụ mua cũ dùng một người vừa lập vừa duyệt → cho phép tự duyệt; mặc định CHẶN kiểm riêng ở nguoi-lap-khong-duyet.test.ts
  for (const type of ['order', 'receipt', 'cost', 'return', 'exchange', 'rebate'].map((k) => `mua-hang.${k}`)) {
    const r = await app.inject({ method: 'PUT', url: `/api/v1/approval-flows/${type}`, payload: { type, on: false, levels: {}, selfApprove: true, reason: 'Phép thử nghiệp vụ cũ một người' }, headers: { authorization: `Bearer ${token}`, 'idempotency-key': `setup-tu-duyet-${type}-${suffix}` } });
    if (r.statusCode >= 300) throw new Error(`Không đặt được quy trình ${type}: ${r.body}`);
  }
  const { db } = await import('../src/db/client.js');
  await sql`UPDATE tenants SET settings = coalesce(settings, '{}'::jsonb) || jsonb_build_object('pos', coalesce(settings->'pos', '{}'::jsonb) || '{"posting_mode": "ngay"}'::jsonb)
             WHERE code = ${tenantCode}`.execute(db);
  return { app, token, apiKey, tenantCode };
}

// [2026-12-28 11:09 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — lõi OB14-R2: tác tử không tự xác nhận việc ghi của mình; người giao việc duyệt từ một PHIÊN đăng nhập khác
/** Người giao việc đăng nhập phiên mới (khuôn lõi) rồi duyệt đúng việc MCP đang chờ (đúng công cụ, đúng tham số). */
export async function duyetMcp(ctx: TestCtx, confirmToken: string, tool: string, args: unknown): Promise<void> {
  const vao = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email: 'tester@ketoan.local', password: 'Test@123', refreshTransport: 'body' } });
  if (vao.statusCode !== 200) throw new Error(`đăng nhập phiên duyệt lỗi ${vao.statusCode}: ${vao.body}`);
  const res = await ctx.app.inject({ method: 'POST', url: '/api/v1/mcp/approve', payload: { confirmToken, tool, arguments: args } as never, headers: { authorization: `Bearer ${vao.json().data.accessToken}` } });
  if (res.statusCode !== 200) throw new Error(`duyệt việc MCP lỗi ${res.statusCode}: ${res.body}`);
}

/** Gọi API bằng token người dùng; trả về JSON. */
export async function call<T = any>(ctx: TestCtx, method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; body: T }> {
  // Lệnh ghi tự gắn Idempotency-Key mới mỗi lần, như giao diện (action 'required' — bizcity_action@1 §8); phép thử gửi lặp tự truyền khoá.
  const idem = method === 'GET' ? {} : { 'idempotency-key': `test-${randomUUID()}` };
  const res = await ctx.app.inject({ method, url, payload: payload as never, headers: { authorization: `Bearer ${ctx.token}`, ...idem, ...headers } });
  return { status: res.statusCode, body: res.json() as T };
}

/** Chứng từ bán hàng mẫu: 2 dòng (1 dòng 8%, 1 dòng hàng tặng 0đ), thu tiền mặt. */
export function saleDoc(over: Record<string, unknown> = {}) {
  return {
    docType: 'sale',
    docKey: 'pos:CN01:HD0001',
    version: 1,
    branchCode: 'CN01',
    docNo: 'HD0001',
    docDate: '2026-10-05',
    partner: { code: '0912345678', name: 'Nguyễn Văn A' },
    invoice: { no: '0000123', serial: 'C26TAA', form: '1', date: '2026-10-05' },
    lines: [
      { lineKey: 'l1', sku: 'SUA01', name: 'Sữa bột 900g', unit: 'Hộp', qty: 1, amountBeforeTax: 185185, taxCode: 'R08', taxAmount: 14815 },
      { lineKey: 'l2', sku: 'QUA01', name: 'Quà tặng', unit: 'Cái', qty: 1, amountBeforeTax: 0, taxCode: 'R08', taxAmount: 0, isGift: true },
    ],
    payments: [{ methodCode: 'TM', amount: 200000 }],
    totals: { beforeTax: 185185, tax: 14815, total: 200000 },
    ...over,
  };
}

// [2026-11-04 09:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-014 — W6 đợt 8b: đọc nhật ký nghiệp vụ theo tên cũ ở cả dòng audit_logs lẫn notes.audit[] của bằng chứng (ACTION §4.4)
export interface AuditRow { action: string; objectType: string; objectId: string | null; before: any; after: any }
/**
 * Dòng nhật ký nghiệp vụ tên `action` (hoặc mẫu `x%`) của đơn vị: dòng audit_logs cũ (tên trong AUDIT_KEEP, hoặc ghi ngoài action)
 * cộng ghi chú `notes.audit[]` trong bằng chứng của action. Test giữ ý "thao tác đã để lại dấu vết gì" mà không cần biết dấu vết nằm ở đâu.
 */
export async function auditRows(tenantId: string | number, action: string, objectId?: string): Promise<AuditRow[]> {
  const { db } = await import('../src/db/client.js');
  const like = action.endsWith('%');
  const match = (a: string) => (like ? a.startsWith(action.slice(0, -1)) : a === action);
  const legacy = await db.selectFrom('audit_logs').select(['action', 'object_type', 'object_id', 'before_data', 'after_data']).where('tenant_id', '=', String(tenantId))
    .where('action', like ? 'like' : '=', action).orderBy('id').execute();
  const evid = await db.selectFrom('audit_logs').select(['id', 'after_data']).where('tenant_id', '=', String(tenantId))
    .where(sql<boolean>`after_data -> 'notes' -> 'audit' IS NOT NULL`).orderBy('id').execute();
  const rows: AuditRow[] = legacy.map((r) => ({ action: r.action, objectType: r.object_type, objectId: r.object_id, before: r.before_data, after: r.after_data }));
  for (const e of evid) {
    const notes = (e.after_data as { notes?: { audit?: Array<{ action: string; objectType: string; objectId?: string; before?: unknown; after?: unknown }> } } | null)?.notes?.audit;
    if (Array.isArray(notes)) for (const n of notes) if (match(n.action)) rows.push({ action: n.action, objectType: n.objectType, objectId: n.objectId ?? null, before: n.before ?? null, after: n.after ?? null });
  }
  return objectId === undefined ? rows : rows.filter((r) => r.objectId === objectId);
}

// [2026-12-08 kiennt] NT-KHO-010 — đăng nhập người dùng thứ hai theo vai trò (mặc định kế toán trưởng: có quyền duyệt phiếu kho) (đóng góp)
// [2026-12-26 02:56 PM Nguyễn Văn Thủy] HT12-CHUAN — vai trò hệ thống chỉ còn owner + staff; vị trí là vai trò nền (vai-tro-nen.json) giao theo nơi (đóng góp)
/** Mã vai trò nền hay dùng trong test (đủ danh sách: modules/phan-quyen/vai-tro-nen.json). */
export const VI_TRI = {
  keToanTruong: 'vitri_ke_toan_truong', keToanTongHop: 'vitri_ke_toan_tong_hop', keToanQuy: 'vitri_ke_toan_quy', keToanCongNo: 'vitri_ke_toan_cong_no',
  keToanThue: 'vitri_ke_toan_thue', keToanHangHoa: 'vitri_ke_toan_hang_hoa_nhap_xuat', keToanTaiSan: 'vitri_ke_toan_tai_san', keToanLuong: 'vitri_ke_toan_luong',
  kiemSoat: 'vitri_kiem_soat_noi_bo', muaHang: 'vitri_bo_phan_mua_hang', thuKho: 'vitri_quan_ly_kho_thu_kho', thuNgan: 'vitri_thu_ngan_nhan_vien_ban_hang',
  quanLyShop: 'vitri_quan_ly_shop_quan_ly_vung', gdcn: 'vitri_giam_doc_chi_nhanh', quanTri: 'vitri_quan_tri_he_thong',
} as const;
export type ViTri = (typeof VI_TRI)[keyof typeof VI_TRI];
export interface NoiGan { type: 'tenant' | 'branch' | 'org_unit' | 'warehouse'; id?: string }

/** Giao một vai trò nền cho người dùng tại một nơi (mặc định toàn đơn vị) — đúng như HT12. */
export async function ganViTri(ctx: TestCtx, userId: string, viTri: string, scope: NoiGan = { type: 'tenant' }, extra: Record<string, unknown> = {}): Promise<{ status: number; body: any }> {
  return call(ctx, 'POST', `/api/v1/users/${userId}/roles`, { role: viTri, scope, reason: 'Giao vị trí (test)', confirmPassword: 'Test@123', ...extra });
}

/**
 * Tạo người dùng, giao vị trí (vai trò nền) rồi đăng nhập. `viTri`: mã vitri_…, hoặc 'owner' (Chủ đơn vị), hoặc 'staff' (thành viên chưa giao vai trò).
 * Mặc định Kế toán trưởng (có quyền duyệt).
 */
export async function nguoiViTri(ctx: TestCtx, viTri: string = VI_TRI.keToanTruong, email = `u-${randomUUID().slice(0, 8)}@ketoan.local`, scope: NoiGan = { type: 'tenant' }): Promise<TestCtx & { userId: string }> {
  const role = viTri === 'owner' ? 'owner' : 'staff';
  const u = await call(ctx, 'POST', '/api/v1/users', { email, fullName: `Người dùng ${viTri}`, role, password: 'Duyet@12345' });
  if (u.status !== 201) throw new Error(`Không tạo được người dùng: ${JSON.stringify(u.body)}`);
  const userId = String(u.body.data.id);
  if (role === 'staff' && viTri !== 'staff') {
    const g = await ganViTri(ctx, userId, viTri, scope);
    if (g.status >= 300) throw new Error(`Không giao được vị trí ${viTri}: ${JSON.stringify(g.body)}`);
  }
  const res = await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { tenantCode: ctx.tenantCode, email, password: 'Duyet@12345' } });
  return { ...ctx, token: (res.json() as { data: { token: string } }).data.token, userId };
}

/** [2026-12-09] Hàng hoá bắt buộc phân kho (MH, warehouse_missing): khai kho mặc định cho một chi nhánh của đơn vị test (mặc định CN01). */
export async function khaiKho(ctx: TestCtx, branchCode = 'CN01', code = `KHO-${branchCode}`): Promise<void> {
  const { db } = await import('../src/db/client.js');
  const tid = String((await db.selectFrom('tenants').select('id').where('code', '=', ctx.tenantCode).executeTakeFirstOrThrow()).id);
  const b = await db.selectFrom('branches').select('id').where('tenant_id', '=', tid).where('code', '=', branchCode).executeTakeFirstOrThrow();
  await db.insertInto('warehouses').values({ tenant_id: tid, code, branch_id: b.id, name: `Kho ${branchCode}`, is_default: true }).onConflict((oc) => oc.doNothing()).execute();
}

// [2026-12-22 09:00 PM Nguyễn Văn Thủy] KHUNG-ERP — danh mục quyền (GET /api/v1/permissions) theo mã, cho test phân quyền (đóng góp)
export interface PermissionDefDto { key: string; action: string; label: string; risk: string; roles?: string[]; impliedBy?: string; requires?: string }
/** Mọi quyền khai ở modules/phan-quyen/permissions, theo mã. */
export async function permissionCatalog(ctx: TestCtx): Promise<Map<string, PermissionDefDto>> {
  const r = await call<{ data: { groups: { permissions: PermissionDefDto[] }[] }[] }>(ctx, 'GET', '/api/v1/permissions');
  if (r.status >= 300) throw new Error(JSON.stringify(r.body).slice(0, 300));
  return new Map(r.body.data.flatMap((f) => f.groups.flatMap((g) => g.permissions)).map((p) => [p.key, p]));
}
