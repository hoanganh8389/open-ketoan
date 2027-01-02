// [2026-12-06 02:09 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — đợt C bước 1: test riêng kế toán chuyển từ lõi open-silk (packages/platform/test/roles.test.mjs, migrate.test.mjs) sang app
// [2026-12-26 04:33 PM Nguyễn Văn Thủy] PHAN-QUYEN — test theo vị trí nền, bỏ vai trò hệ thống cũ (đóng góp)
/**
 * open-ketoan tự giữ preset vai / quyền (authz-ke-toan.ts) và hook migration cũ (migrate-hooks.ts) — bản sao NGUYÊN của lõi v0.8.0-beta.5.
 * Lõi 0.8.0-beta.6 xoá tệp gốc cùng các test này ⇒ app giữ:
 *   - bảng vai / phạm vi khoá như cũ (6ad77b6);
 *   - hook: tệp gốc / đổi tên không chạy lại trên CSDL cũ;
 *   - mọi migration lõi của bản đang cài có đúng MỘT quyết định cho CSDL kế toán (đã có / hoãn / chạy);
 *   - 0012 lõi ("chạy") áp sau migration app tạo event_deliveries (runLast) — CSDL mới và CSDL cũ.
 *   - [2026-12-09 10:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-1: 0021 + 0022 lõi ("chạy") áp sau cùng, cần users + bizcity_tenant_visible của app; 0023 hoãn.
 * Phép thử CSDL dựng CSDL TẠM riêng (không đụng CSDL dùng chung), xoá ở cuối.
 */
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as auth from '@bizcity/platform/core/auth';
import { planMigrations, pendingMigrations, runMigrations } from '@bizcity/platform/db/migrate';
import { PLATFORM_MIGRATIONS_DIR } from '@bizcity/platform/db/paths';
import { CORE_COVERED_BY_KETOAN, ketoanAuthzPreset, ketoanLegacyHooks } from '@ketoan/legacy';
// [2027-01-01 01:59 AM Johnny Chu - Chu Hoàng Anh] CORE-0.9.19 — lõi 0.9.19 thêm 0040, 0042, 0043 "chạy" ⇒ áp sau cùng (sau 0039); chỉ có khi lõi đang cài có tệp (bản ghim cũ không có)
// [2027-01-01 02:24 AM Johnny Chu - Chu Hoàng Anh] CORE-0.9.19 — CSDL giả có thêm hàm bizcity_bump_authz_version (app 0075 tạo; lõi 0040 gắn trigger vào nó)
const CORE_0919 = ['0040_platform_quyen_moi_cho_duyet.sql', '0042_platform_vai_pham_vi_he_thong.sql', '0043_platform_pham_vi_chu.sql'].filter((f) => existsSync(path.join(PLATFORM_MIGRATIONS_DIR, f)));
import { env } from '../src/config/env.js';

const sorted = (s: Iterable<string>) => [...s].sort();
const dir = (files: Record<string, string>) => { const d = mkdtempSync(path.join(tmpdir(), 'ok-mig-')); for (const [n, s] of Object.entries(files)) writeFileSync(path.join(d, n), s); return d; };
/** Thư mục gói @bizcity/platform đang cài (exports "./*" ánh xạ cả package.json vào dist ⇒ đi ngược từ một tệp đã resolve). */
const PLATFORM_SRC = (() => {
  let d = path.dirname(createRequire(import.meta.url).resolve('@bizcity/platform/db/paths'));
  while (!existsSync(path.join(d, 'package.json')) && path.dirname(d) !== d) d = path.dirname(d);
  return d;
})();
const COPY = path.resolve(__dirname, '../../../packages/ketoan-legacy/src');
/** Thân tệp (bỏ chú thích đầu tệp và dòng import) — để so bản sao với bản gốc. */
const body = (f: string) => readFileSync(f, 'utf8').split('\n').filter((l) => !l.startsWith('//') && !l.startsWith('import ')).join('\n').trim();

describe('preset vai / quyền kế toán (bản sao authz-ke-toan.ts)', () => {
  it('bảng vai chỉ còn staff (vai đời đầu đã bỏ — vị trí là vai trò nền); phạm vi khoá như cũ', () => {
    ketoanAuthzPreset(); // setup.ts đã gọi qua installKetoanLegacy(); gọi lại vô hại
    // Vai đời đầu (Kế toán, Kế toán trưởng, Chỉ xem…) không còn quyền nào: vị trí giao bằng vai trò nền (modules/phan-quyen/vai-tro-nen.json).
    for (const cu of ['accountant', 'chief_accountant', 'viewer', 'auditor', 'developer']) expect(sorted(auth.rolePermissions(cu as never)), cu).toEqual([]);
    expect(sorted(auth.rolePermissions('staff'))).toEqual(['catalog:read']);
    expect(sorted(auth.scopePermissions(['reports:read']))).toEqual(['catalog:read', 'conformance:read', 'ledger:read', 'reports:read']);
    // [2026-12-11 11:24 AM Võ Hoàng] NGHIEM-THU — NT-BH-110 / NT-BH-111: khoá documents:write (website) ghi được kết quả phát hành hoá đơn chờ — pos:einvoice-result (đóng góp)
    // [2026-12-23 11:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-139: khoá documents:write đọc cài đặt bán hàng an toàn cho cầu nối — pos:settings-read (đóng góp)
    expect(sorted(auth.scopePermissions(['documents:write']))).toEqual(['catalog:read', 'documents:edit-all', 'documents:read', 'documents:write', 'phieu-ban:einvoice-result', 'pos:einvoice-result', 'pos:settings-read']);
    expect(auth.isHighRiskPermission('periods:lock')).toBe(true);
  });

  // Trong lúc lõi còn tệp gốc (tới beta.5): bản sao không được lệch. Lõi xoá tệp gốc (beta.6) ⇒ phép thử tự bỏ qua.
  const goc = path.join(PLATFORM_SRC, 'src/core/authz-ketoan-legacy.ts');
  it.skipIf(!existsSync(goc))('bản sao giống hệt bản gốc của lõi đang cài (trừ import)', () => {
    expect(body(path.join(COPY, 'authz-ke-toan.ts'))).toBe(body(goc));
  });
});

describe('hook migration kế toán (bản sao migrate-hooks.ts)', () => {
  it('tệp gốc và tệp đổi tên coi như đã áp trên CSDL cũ; tệp mới thì không', () => {
    const done = new Set(['0067_danh_muc_hang_chuan.sql', '0028_thue_kkkn.sql']);
    expect(ketoanLegacyHooks.isApplied!('0001_goc_nen_tang.sql', done)).toBe(true);
    expect(ketoanLegacyHooks.isApplied!('0031_thue_kkkn.sql', done)).toBe(true);
    expect(ketoanLegacyHooks.isApplied!('0101_app.sql', done)).toBe(false);
  });

  it('mọi migration lõi của bản đang cài có đúng MỘT quyết định cho CSDL kế toán (đã có / hoãn / chạy)', () => {
    const core = planMigrations({ sources: [{ name: 'platform', dir: PLATFORM_MIGRATIONS_DIR }] }).map((m) => m.file);
    expect(core, 'lõi thêm migration ⇒ quyết định nó có chạy trên CSDL kế toán không (PHASE-001 R-4)').toEqual(Object.keys(CORE_COVERED_BY_KETOAN).sort().filter((f) => f <= core.at(-1)!));
    // [2026-12-21 08:21 PM Johnny Chu - Chu Hoàng Anh] L1-17 — được khai TRƯỚC cho lõi sắp phát hành (số lớn hơn lõi đang cài): cổng L-203 của open-silk chạy migration ứng viên trên app này trước khi phát hành
    expect(Object.keys(CORE_COVERED_BY_KETOAN).filter((f) => f > core.at(-1)! && !/^(chạy|chờ|không chạy) /.test(CORE_COVERED_BY_KETOAN[f]!)), 'khai trước phải nói rõ chạy / chờ').toEqual([]);
    for (const f of core) {
      const chay = CORE_COVERED_BY_KETOAN[f]!.startsWith('chạy');
      expect([Boolean(ketoanLegacyHooks.coveredBy!(f, 'platform')), Boolean(ketoanLegacyHooks.deferred!(f, 'platform')), chay].filter(Boolean).length, f).toBe(1);
    }
    expect(ketoanLegacyHooks.coveredBy!('0012_platform_giao_ban_cai_khac.sql', 'platform')).toBeNull();
    expect(ketoanLegacyHooks.deferred!('0012_platform_giao_ban_cai_khac.sql', 'platform')).toBeNull();
    // [2026-12-27 09:00 PM Johnny Chu - Chu Hoàng Anh] BL-27 — lõi 0005 (trục chứng từ) "chạy" ⇒ áp sau migration app tạo business_documents, trước 0009
    expect(ketoanLegacyHooks.deferred!('0005_platform_truc_chung_tu.sql', 'platform')).toBeNull();
    expect(ketoanLegacyHooks.coveredBy!('0186_doc_bao_cao_pos.sql', 'app')).toBeNull();
  });

  const goc = path.join(PLATFORM_SRC, 'src/db/migrate-ketoan-legacy.ts');
  it.skipIf(!existsSync(goc))('bản sao giống hệt bản gốc của lõi đang cài (trừ import)', () => {
    expect(body(path.join(COPY, 'migrate-hooks.ts'))).toBe(body(goc));
  });
});

describe('hook migration kế toán trên CSDL tạm', () => {
  const NAME = `ketoan_bansao_${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const withDb = (url: string, dbName: string) => { const u = new URL(url); u.pathname = `/${dbName}`; return u.toString(); };
  const url = withDb(env.DATABASE_URL, NAME);
  let admin: pg.Client;
  let c: pg.Client;
  const EVENT_COLS = "SELECT count(*)::int AS n FROM information_schema.columns WHERE table_name = 'event_deliveries' AND column_name IN ('locked_until', 'lease_token', 'receipt')";

  beforeAll(async () => {
    admin = new pg.Client({ connectionString: withDb(env.DATABASE_URL, 'postgres') });
    await admin.connect();
    await admin.query(`CREATE DATABASE ${NAME}`);
    c = new pg.Client({ connectionString: url });
    await c.connect();
  });
  afterAll(async () => {
    await c?.end().catch(() => undefined);
    await admin?.query(`DROP DATABASE IF EXISTS ${NAME} WITH (FORCE)`).catch(() => undefined);
    await admin?.end().catch(() => undefined);
  });

  it('CSDL kế toán CŨ: không chạy lại tệp gốc / đổi tên; lõi theo quyết định; 0012 "chạy" áp sau cùng; "chờ" không ghi sổ', async () => {
    await c.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    // tệp nào chạy lại sẽ lỗi (bảng đã có)
    const ketoan = dir({ '0001_goc_nen_tang.sql': 'CREATE TABLE tenants (id bigint PRIMARY KEY);', '0031_thue_kkkn.sql': 'CREATE TABLE kkkn (id int);', '0190_moi.sql': 'CREATE TABLE moi (id int);' });
    await c.query("CREATE TABLE users (id bigint PRIMARY KEY, tenant_id bigint, created_at timestamptz NOT NULL DEFAULT now()); CREATE TABLE user_role_assignments (id bigint PRIMARY KEY, valid_to date, tenant_id bigint, user_id bigint, role text, tenant_role_id bigint, scope_type text, scope_id bigint, purpose text, revoked_at timestamptz); CREATE TABLE api_keys (id bigint PRIMARY KEY); CREATE TABLE module_registry (key text PRIMARY KEY); CREATE FUNCTION bizcity_tenant_visible(bigint) RETURNS boolean LANGUAGE sql AS 'SELECT true'; CREATE FUNCTION bizcity_bump_authz_version() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN RETURN NULL; END';"); // [2026-12-09 10:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-1
    await c.query('CREATE TABLE tenants (id bigint PRIMARY KEY); CREATE TABLE kkkn (id int); CREATE TABLE event_deliveries (id bigint PRIMARY KEY); CREATE TABLE business_documents (tenant_id bigint, doc_type text); CREATE TABLE schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    await c.query("INSERT INTO schema_migrations (name) VALUES ('0067_danh_muc_hang_chuan.sql'), ('0028_thue_kkkn.sql')");
    const opts = { connectionString: url, sources: [{ name: 'platform', dir: PLATFORM_MIGRATIONS_DIR }, { name: 'app', dir: ketoan }], hooks: ketoanLegacyHooks };
    // [2026-12-10 10:40 AM Johnny Chu - Chu Hoàng Anh] NANG-LOI-BETA15 — lõi 0025 (Item Serial, beta.15) "chạy" ⇒ áp sau migration app, sau 0022
    // [2026-12-11 07:39 PM Johnny Chu - Chu Hoàng Anh] NANG-LOI-BETA20 — lõi 0026 (user_sessions.granted_perms, beta.20) "chạy" ⇒ áp sau, sau 0025
    // [2026-12-21 07:40 PM Johnny Chu - Chu Hoàng Anh] L1-12 / L1-10 — lõi 0017 (tuỳ chọn cá nhân) và 0027 (làm mới thống kê) "chạy" ⇒ áp sau migration app
    // [2026-12-27 03:53 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.16 — lõi 0036 (SSO-HAN) "chạy" ⇒ áp sau 0035
    // [2026-12-27 09:00 PM Johnny Chu - Chu Hoàng Anh] BL-27 — lõi 0005 (trục chứng từ) "chạy" ⇒ áp sau migration app tạo business_documents, trước 0009
    // [2026-12-28 11:03 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — lõi 0037 (hạn khoá API), 0038, 0039 (RLS đóng khi thiếu đơn vị) "chạy" ⇒ áp sau cùng; app định nghĩa hàm RLS bản mở trước đó thì lõi phải thắng
    expect(await runMigrations(() => {}, opts)).toEqual(['0190_moi.sql', '0005_platform_truc_chung_tu.sql', '0009_platform_hoat_dong_thuc_the.sql', '0010_platform_viec_co_han.sql', '0012_platform_giao_ban_cai_khac.sql', '0017_platform_tuy_chon_ca_nhan.sql', '0021_platform_nguoi_dung_phien.sql', '0022_platform_ma_mot_lan_bo_ham.sql', '0025_platform_item_serials.sql', '0026_platform_phien_quyen_cap_ngoai.sql', '0027_platform_lam_moi_thong_ke.sql', '0028_platform_lan_gan_theo_gio.sql', '0029_platform_han_muc_lan_gan.sql', '0030_platform_viec_cho_ngoi.sql', '0031_platform_viec_leo_thang.sql', '0032_platform_phieu_lam_do.sql', '0033_platform_ban_lam_viec.sql', '0034_platform_chuyen_tiep.sql', '0035_platform_khoa_thuc_the_gach_ngang.sql', '0036_platform_han_ho_phien.sql', '0037_platform_han_khoa_api.sql', '0038_platform_pham_vi_he_thong.sql', '0039_platform_dong_khi_thieu_don_vi.sql', ...CORE_0919]);
    expect((await c.query('SELECT bizcity_tenant_visible(1) AS v')).rows[0].v, 'hàm RLS sau cùng là bản đóng của lõi 0039').toBe(false);
    for (const t of ['user_sessions', 'user_tokens', 'auth_throttle']) expect((await c.query(`SELECT to_regclass('${t}')::text AS t`)).rows[0].t, `${t} của lõi 0021 / 0022`).toBe(t);
    expect((await c.query("SELECT to_regclass('event_inbox')::text AS t")).rows[0].t, '0023 hoãn, 0013 hoãn').toBeNull();
    expect((await c.query(EVENT_COLS)).rows[0].n).toBe(3);
    const names = new Set((await c.query<{ name: string }>('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
    for (const [f, why] of Object.entries(CORE_COVERED_BY_KETOAN).filter(([f]) => existsSync(path.join(PLATFORM_MIGRATIONS_DIR, f)))) expect(names.has(f), `${f}: đã có ⇒ ghi sổ; chờ ⇒ không ghi sổ`).toBe(!why.startsWith('chờ'));
    expect(names.has('0001_goc_nen_tang.sql') && names.has('0031_thue_kkkn.sql')).toBe(true);
    expect(await pendingMigrations(c, opts)).toEqual([]);
    expect(await runMigrations(() => {}, opts)).toEqual([]);
    expect((await c.query("SELECT to_regclass('document_activities')::text AS t")).rows[0].t, '0005 chạy — có bảng hoạt động chứng từ của lõi (BL-27)').toBe('document_activities');
  }, 120_000);

  it('CSDL kế toán MỚI: 0012 lõi áp sau migration app tạo event_deliveries — không lỗi, có cột', async () => {
    await c.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    const ketoan = dir({ '0001_goc_nen_tang.sql': 'CREATE TABLE tenants (id bigint PRIMARY KEY);', '0050_su_kien.sql': 'CREATE TABLE event_deliveries (id bigint PRIMARY KEY); CREATE TABLE business_documents (tenant_id bigint, doc_type text);', '0060_nguoi_dung.sql': "CREATE TABLE users (id bigint PRIMARY KEY, tenant_id bigint, created_at timestamptz NOT NULL DEFAULT now()); CREATE TABLE user_role_assignments (id bigint PRIMARY KEY, valid_to date, tenant_id bigint, user_id bigint, role text, tenant_role_id bigint, scope_type text, scope_id bigint, purpose text, revoked_at timestamptz); CREATE TABLE api_keys (id bigint PRIMARY KEY); CREATE TABLE module_registry (key text PRIMARY KEY); CREATE FUNCTION bizcity_tenant_visible(bigint) RETURNS boolean LANGUAGE sql AS 'SELECT true'; CREATE FUNCTION bizcity_bump_authz_version() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN RETURN NULL; END';" }); // [2026-12-09 10:45 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-1: users + hàm RLS do app tạo, lõi 0021 áp sau
    const applied = await runMigrations(() => {}, { connectionString: url, sources: [{ name: 'platform', dir: PLATFORM_MIGRATIONS_DIR }, { name: 'app', dir: ketoan }], hooks: ketoanLegacyHooks });
    // [2026-12-11 07:39 PM Johnny Chu - Chu Hoàng Anh] NANG-LOI-BETA20 — lõi 0026 "chạy" ⇒ áp sau cùng nhóm, sau 0025
    // [2026-12-24 09:40 PM Johnny Chu - Chu Hoàng Anh] BL-30-HOITU-L1 — lõi 0010, 0030, 0031, 0033, 0034 (việc có hạn + bàn làm việc) "chạy" ⇒ áp sau cùng nhóm, theo số tệp
    // [2026-12-25 11:05 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.15 — lõi 0035 (L-250) có thật từ 0.9.15 ⇒ áp sau 0034
    // [2026-12-27 03:53 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.16 — lõi 0036 (SSO-HAN, user_sessions do 0021 tạo) "chạy" ⇒ áp sau 0035
    // [2026-12-27 09:00 PM Johnny Chu - Chu Hoàng Anh] BL-27 — lõi 0005 (trục chứng từ) "chạy" ⇒ áp sau migration app tạo business_documents, trước 0009
    // [2026-12-28 11:03 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — lõi 0037 (hạn khoá API), 0038, 0039 (RLS đóng khi thiếu đơn vị) "chạy" ⇒ áp sau cùng; app định nghĩa hàm RLS bản mở trước đó thì lõi phải thắng
    expect(applied).toEqual(['0001_goc_nen_tang.sql', '0050_su_kien.sql', '0060_nguoi_dung.sql', '0005_platform_truc_chung_tu.sql', '0009_platform_hoat_dong_thuc_the.sql', '0010_platform_viec_co_han.sql', '0012_platform_giao_ban_cai_khac.sql', '0017_platform_tuy_chon_ca_nhan.sql', '0021_platform_nguoi_dung_phien.sql', '0022_platform_ma_mot_lan_bo_ham.sql', '0025_platform_item_serials.sql', '0026_platform_phien_quyen_cap_ngoai.sql', '0027_platform_lam_moi_thong_ke.sql', '0028_platform_lan_gan_theo_gio.sql', '0029_platform_han_muc_lan_gan.sql', '0030_platform_viec_cho_ngoi.sql', '0031_platform_viec_leo_thang.sql', '0032_platform_phieu_lam_do.sql', '0033_platform_ban_lam_viec.sql', '0034_platform_chuyen_tiep.sql', '0035_platform_khoa_thuc_the_gach_ngang.sql', '0036_platform_han_ho_phien.sql', '0037_platform_han_khoa_api.sql', '0038_platform_pham_vi_he_thong.sql', '0039_platform_dong_khi_thieu_don_vi.sql', ...CORE_0919]);
    expect((await c.query(EVENT_COLS)).rows[0].n).toBe(3);
    expect((await c.query('SELECT bizcity_tenant_visible(1) AS v')).rows[0].v, 'CSDL mới: hàm RLS sau cùng là bản đóng của lõi 0039').toBe(false);
  }, 120_000);
});
