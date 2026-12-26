// @bizcity-layer P ketoan-legacy
// [2026-12-02 02:35 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — nhận từ open-silk 0.7.7 platform/src/ketoan-legacy (đợt A bước 1) thành gói lớp P @ketoan/legacy; import tới lõi qua @bizcity/platform/*
// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-11-28 11:54 PM Johnny Chu - Chu Hoàng Anh] S004-W2-2 — KHU CÁCH LY (R-CORE-8, PHASE-004 · 30): mã + kiểu bảng chỉ open-ketoan dùng, dời ra khỏi lõi nhưng còn phát hành ở 0.7 để kế toán đổi nguồn một lần (Q-P4-5).
//   Mã lõi ngoài thư mục này KHÔNG import vào đây (kiem-ranh-gioi R-CACH-LY) — trừ tệp trỏ ở đường cũ. 0.8: open-ketoan mang cả thư mục về Kernel kế toán, lõi xoá (S004-W2-7).
import './db-types.js';
export type { KetoanLegacyTables } from './db-types.js';
export { resolveInstallation } from './pos-installation-auth.js';
export { ketoanAuthzPreset } from './authz-ke-toan.js'; // [2026-12-06 02:07 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — đợt C bước 1: xuất cho test / công cụ
export { CORE_COVERED_BY_KETOAN, ketoanLegacyHooks } from './migrate-hooks.js';
import { sql } from 'kysely';
import { z } from 'zod';
import { extendEnv } from '@bizcity/platform/config/env';
import { registerAppScopes } from '@bizcity/platform/core/apps';
import { INSTALLATION_KEY_PREFIX, registerApiKeyResolver } from '@bizcity/platform/core/auth';
import { ketoanAuthzPreset } from './authz-ke-toan.js'; // [2026-12-06 02:07 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — đợt C bước 1: bản sao của app (lõi bỏ tệp gốc ở beta.6)
import { providePort } from '@bizcity/platform/core/ports';
import { MASTERDATA, type MasterdataPort, type OrgScopeInfo } from '@bizcity/platform/core/masterdata-port';
import { registerSettingImpactSource, registerSettingScopes } from '@bizcity/platform/core/settings';
import { registerBackupRequiredTables } from '@bizcity/platform/db/site-backup';
import { registerMigrationDefaults, type MigrationHooks } from '@bizcity/platform/db/migrate';
// [2026-12-06 11:45 PM Nguyễn Văn Thủy] VD — gộp main vào dev: móc lấy từ bản sao của app (LOI-0.8, lõi bỏ tệp gốc ở beta.6) + giữ ketoanMigrationHooks của S045-16 (đóng góp)
import { ketoanLegacyHooks, CORE_COVERED_BY_KETOAN, APP_AFTER_CORE } from './migrate-hooks.js';
import { MIGRATIONS_DIR, PLATFORM_MIGRATIONS_DIR } from '@bizcity/platform/db/paths';
import { resolveInstallation } from './pos-installation-auth.js';

/**
 * [2026-11-29 12:55 AM Johnny Chu - Chu Hoàng Anh] S004-W2-9 (ADR-0001 D5, B-15) — nhà cấp cổng MASTERDATA của open-ketoan: ĐÚNG câu SQL lõi dùng trước đây (branches.unit_path 0174, kho → chi nhánh).
 *   0.8: về Kernel kế toán (đọc qua repository của Kernel).
 */
export const ketoanMasterdata = (tx: import('@bizcity/platform/db/client').Db, tenantId: string): MasterdataPort => ({
  async orgScopes(ids) {
    const out: OrgScopeInfo = { branch: {}, warehouse: {}, orgUnit: {} };
    if (ids.branch.length) for (const r of (await sql<{ id: string; code: string }>`SELECT id::text, code FROM branches WHERE tenant_id = ${tenantId} AND id = ANY(${[...ids.branch]}::bigint[])`.execute(tx)).rows) out.branch[r.id] = { code: r.code };
    if (ids.warehouse.length) for (const r of (await sql<{ id: string; branch_id: string; code: string }>`
      SELECT w.id::text, b.id::text AS branch_id, b.code FROM warehouses w JOIN branches b ON b.tenant_id = w.tenant_id AND b.id = w.branch_id
       WHERE w.tenant_id = ${tenantId} AND w.id = ANY(${[...ids.warehouse]}::bigint[])`.execute(tx)).rows) out.warehouse[r.id] = { branchId: r.branch_id, branchCode: r.code };
    if (ids.orgUnit.length) for (const r of (await sql<{ id: string; code: string; path: string; ids: string[]; codes: string[] }>`
      SELECT n.id::text, n.code, replace(n.unit_path, '/', chr(92)) AS path,
             coalesce(array_agg(b.id::text ORDER BY b.code) FILTER (WHERE b.id IS NOT NULL), '{}') AS ids, coalesce(array_agg(b.code ORDER BY b.code) FILTER (WHERE b.id IS NOT NULL), '{}') AS codes
        FROM branches n LEFT JOIN branches b ON b.tenant_id = n.tenant_id AND (b.unit_path = n.unit_path OR left(b.unit_path, length(n.unit_path) + 1) = n.unit_path || '/')
       WHERE n.tenant_id = ${tenantId} AND n.id = ANY(${[...ids.orgUnit]}::bigint[]) GROUP BY n.id, n.code, n.unit_path`.execute(tx)).rows) out.orgUnit[r.id] = { code: r.code, path: r.path, branchIds: r.ids, branchCodes: r.codes };
    return out;
  },
});

/** [2026-11-29 01:09 AM Johnny Chu - Chu Hoàng Anh] S004-W2-10 (B-15) — kỳ khoá + bể chờ nạp của open-ketoan cho xem trước / chặn đổi cài đặt: ĐÚNG câu SQL lõi dùng trước đây. */
export const ketoanSettingImpact = {
  async lockedPeriodAt(trx: import('@bizcity/platform/db/client').Db, tenantId: string, date: string, branchId: string | null) {
    const r = await sql<{ year: number; month: number }>`
      SELECT p.year::int AS year, p.month::int AS month FROM fiscal_periods p
      JOIN period_locks l ON l.period_id = p.id AND l.tenant_id = p.tenant_id AND l.doc_type = '*'
      WHERE p.tenant_id = ${tenantId} AND ${date}::date BETWEEN p.start_date AND p.end_date
        AND (l.branch_id IS NULL OR l.branch_id = ${branchId}::bigint) LIMIT 1`.execute(trx);
    return r.rows[0] ?? null;
  },
  async pendingIntake(trx: import('@bizcity/platform/db/client').Db, tenantId: string) {
    return (await sql<{ n: number }>`SELECT count(*)::int AS n FROM intake_inbox WHERE tenant_id = ${tenantId} AND status IN ('open', 'trial')`.execute(trx)).rows[0]?.n ?? 0;
  },
};

let installed = false;
/**
 * open-ketoan gọi một lần lúc khởi động, TRƯỚC buildApp (sau khi đổi nguồn sang lõi 0.7): đăng ký mọi móc của phần chuyển tiếp —
 * vai / quyền (ketoanAuthzPreset, R-1), khoá cài đặt open-pos `okti_` (B-13), cổng MASTERDATA, kỳ khoá + bể chờ cho cài đặt, bảng bắt buộc của bản sao lưu (B-15).
 */
export function installKetoanLegacy(): void {
  if (installed) return;
  installed = true;
  ketoanAuthzPreset();
  registerApiKeyResolver({ prefix: INSTALLATION_KEY_PREFIX, resolve: resolveInstallation });
  providePort(MASTERDATA, (c) => ketoanMasterdata(c.tx, c.tenantId));
  registerSettingImpactSource(ketoanSettingImpact);
  registerBackupRequiredTables([{ table: 'ledger_entries', label: 'sổ cái' }]);
  // [2026-11-29 01:29 AM Johnny Chu - Chu Hoàng Anh] S004-W2-4c — BOOK_MODE (B-9) + quyền đọc khoá app của kế toán
  extendEnv({ BOOK_MODE: z.enum(['internal', 'tax']).default('internal') });
  registerAppScopes(['catalog:read', 'ledger:read']);
  // [2026-11-29 01:29 AM Johnny Chu - Chu Hoàng Anh] S004-W2-4c (B-8, Q-P4-4) — bậc cài đặt đơn vị hạch toán của kế toán (giữa tenant và branch), trường tương thích accountingUnitId; tồn tại = bảng accounting_units như trước 0.7
  registerSettingScopes([{ key: 'accounting_unit', between: { wider: 'tenant', narrower: 'branch' }, alias: 'accountingUnitId',
    exists: async (trx, tenantId, id) => ((await sql<{ n: number }>`SELECT count(*)::int AS n FROM accounting_units WHERE tenant_id = ${tenantId} AND id = ${id}::bigint`.execute(trx)).rows[0]?.n ?? 0) > 0 }]);
  // [2026-11-29 04:01 PM Johnny Chu - Chu Hoàng Anh] S004-W1-8 (G-1) — lời gọi không tham số runMigrations() / pendingMigrations() của open-ketoan: nguồn LÕI + app, hook gộp tệp gốc / đổi tên / coveredBy / hoãn
  registerMigrationDefaults({ sources: [{ name: 'platform', dir: PLATFORM_MIGRATIONS_DIR }, { name: 'app', dir: MIGRATIONS_DIR }], hooks: ketoanMigrationHooks }); // [2026-12-06 02:25 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-16: móc nhận cả nhãn platform / core (migration-hooks.ts)
}
// [2026-11-29 12:45 AM Johnny Chu - Chu Hoàng Anh] S004-W1-7a (E-7) — danh sách vai TĨNH của kế toán như core/authz/legacy cũ (lõi nay đọc sổ vai lúc chạy: systemRoleKeys()).
//   Lõi không giữ danh sách vai cứng (R-VAI) — lõi dùng systemRoleKeys() đọc sổ vai; codemod đổi nguồn trỏ import cũ về đây. 0.8: về open-ketoan.
// [2026-11-29 10:37 PM Johnny Chu - Chu Hoàng Anh] S004-W2-8 phần 2a — ROLES đã sang gói kế toán ⇒ liệt kê tại chỗ, đúng thứ tự Object.values(ROLES) cũ (kiểu literal — gán được cho Role của @ketoan/contracts)
// [2026-12-26 04:54 PM Nguyễn Văn Thủy] PHAN-QUYEN — vai trò hệ thống chỉ còn Chủ đơn vị + thành viên; vị trí là vai trò nền (vai-tro-nen.json) (đóng góp)
export const SYSTEM_ROLES: ('owner' | 'staff')[] = ['owner', 'staff'];
// [2026-11-29 08:01 PM Johnny Chu - Chu Hoàng Anh] S004-W1-12 (G-11) — danh sách quyền TĨNH như PERMISSIONS 0.1 của open-ketoan (quyền lõi + quyền kế toán; cùng thứ tự):
//   app đọc mảng này để biết "quyền nền" (vé iframe, ánh xạ TGS, màn quyền). Lõi không giữ quyền kế toán trong PERMISSIONS (P2b-3) — codemod đổi import sang đây. 0.8: về open-ketoan.
export const KETOAN_PERMISSIONS = [
  'catalog:read', 'catalog:write', 'documents:read', 'documents:write', 'documents:edit-all', 'documents:bypass-date-lock', 'ledger:read', 'reports:read',
  'payments:approve', 'payments:approve-final', 'periods:lock', 'settings:write', 'users:write', 'conformance:read', 'conformance:run', 'conformance:approve',
  'review:read', 'devtools:read',
] as const;

// [2026-12-06 02:55 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-16: móc migration nhận cả nhãn nguồn lõi platform (đường cũ) lẫn core (@bizcity/server); sửa M1 của MIGRATION-SOURCE-MAP
/**
 * Nhãn của nguồn migration LÕI: `platform` ở đường cũ (`registerMigrationDefaults`), `core` ở `createServer` / `migrate()` của @bizcity/server.
 * Khoá "đã áp" của trình chạy là tên tệp nên đổi nhãn không chạy lại tệp nào; chỉ móc đọc nhãn (`runLast`) mới trượt.
 */
export const CORE_MIGRATION_SOURCES: readonly string[] = ['platform', 'core'];

/** Mục `CORE_COVERED_BY_KETOAN` bắt đầu bằng "chạy" = tệp lõi mà kế toán KHÔNG có bản tương đương, phải chạy (hiện: 0012). */
const isRunFile = (file: string): boolean => CORE_COVERED_BY_KETOAN[file]?.startsWith('chạy') ?? false;

/**
 * Móc của lõi (`ketoanLegacyHooks`) với `runLast` nhận cả hai nhãn. Mọi móc khác (gộp gốc, đổi tên, coveredBy, hoãn, isApplied) giữ
 * nguyên: chúng khoá theo tên tệp, không đọc nhãn nguồn. Không đổi tên tệp, không sửa dòng `schema_migrations.source` đã có.
 */
export const ketoanMigrationHooks: MigrationHooks = {
  ...ketoanLegacyHooks,
  // [2026-12-10 04:11 PM Johnny Chu - Chu Hoàng Anh] ADR-0017 — K2: migration app cần bảng của tệp lõi "chạy" (0229 → item_serials của 0025) áp sau cùng; nhãn app là 'app' ở cả hai đường
  runLast: (file, source) => (CORE_MIGRATION_SOURCES.includes(source) && isRunFile(file)) || (source === 'app' && APP_AFTER_CORE.has(file)),
};
