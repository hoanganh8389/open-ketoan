// @bizcity-layer K kernel/seeds
// [2026-10-29 10:24 PM Johnny Chu - Chu Hoàng Anh] INIT — khởi tạo Bizcity Core Framework: sổ cái chỉ thêm, cửa nạp sự việc, CANON, hợp đồng, bộ kiểm chuẩn.
// [2026-10-30 09:58 AM Johnny Chu - Chu Hoàng Anh] PHASE-002 — nhãn lớp @bizcity-layer, đồ thị phụ thuộc mốc, bản nháp API module-sdk.
// [2026-10-30 10:52 PM Johnny Chu - Chu Hoàng Anh] PHASE-012 — cấu hình định khoản (thuế, lý do, nhóm hạch toán, hình thức TT, ngầm định) chuyển sang gói nền db/packs/vn-tt99-nen, cài bằng installPack baseline (S012-3b, Q012-1).
// [2026-11-07 03:34 PM Johnny Chu - Chu Hoàng Anh] PHASE-027 — Q027-5 (S027-5): SEED_ADMIN_PASSWORD không có mặc định trong mã — chưa đặt thì tự sinh và in một lần (SC-SEC-5)
// [2026-11-01 04:39 PM Johnny Chu - Chu Hoàng Anh] PHASE-010 — dời từ apps/api/src/db/seed.ts sang packages/kernel (@bizcity/kernel, D010-7 chặng 3); import Platform qua @bizcity/platform
/**
 * Dữ liệu khởi tạo cho một đơn vị mới.
 *
 * Tạo (nếu chưa có): đơn vị, 2 bộ sổ, người dùng quản trị, khoá API, hệ thống tài khoản
 * (db/seeds/tai-khoan.csv), gói định khoản nền (db/packs/vn-tt99-nen.posting-pack.json: loại thuế, lý do,
 * nhóm hạch toán, hình thức thanh toán, tài khoản ngầm định — ghi nhận ở config_packs), một chi nhánh mẫu.
 *
 * Chạy lại an toàn: chỉ thêm cái còn thiếu, không ghi đè cấu hình người dùng đã sửa.
 *
 * Biến môi trường:
 *   SEED_TENANT_CODE   mã đơn vị            (mặc định "demo")
 *   SEED_TENANT_NAME   tên đơn vị
 *   SEED_ADMIN_EMAIL   email quản trị       (mặc định admin@ketoan.local)
 *   SEED_ADMIN_PASSWORD mật khẩu quản trị   (bỏ trống = tự sinh và in một lần khi tạo người quản trị; nhớ đổi sau khi đăng nhập)
 *   SEED_API_KEY       khoá API cố định cho tích hợp (bỏ trống = sinh ngẫu nhiên và in ra)
 */
import { apDungLoaiThueCoDinh } from '../modules/tax-codes/loai-thue-co-dinh.js';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, closeDb } from '@bizcity/platform/db/client';
import { runMigrations } from '@bizcity/platform/db/migrate';
import { randomBytes } from 'node:crypto';
import { sql, type Transaction } from 'kysely';
import type { Database } from '@bizcity/platform/db/types';
import { generateApiKey, hashApiKey, hashPassword } from '@bizcity/platform/core/security/password';
import { PACKS_DIR, SEEDS_DIR } from '@bizcity/platform/db/paths';
import { installPack, parsePack } from '../modules/posting-config/pack.js';

/** Gói định khoản nền mọi đơn vị có (PHASE-012 S012-3b). */
export const BASE_PACK_FILE = 'vn-tt99-nen.posting-pack.json';


/** Đọc CSV đơn giản (có ô bọc nháy kép). */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  const [header, ...data] = rows;
  return data.map((r) => Object.fromEntries(header!.map((h, i) => [h, r[i] ?? ''])));
}

const flag = (v: string | undefined) => v === '1';

/** Nhóm đối tượng mặc định (giống migration 0022). */
const PARTNER_GROUPS: [string, string, string, string?][] = [
  ['KH-LE', 'Khách mua lẻ', 'customer'],
  ['KH-BUON', 'Khách mua buôn', 'customer'],
  ['NCC-HH', 'Nhà cung cấp hàng hoá', 'supplier'],
  ['NCC-TSDV', 'Nhà cung cấp tài sản, dịch vụ', 'supplier'],
  ['CHU-NHA', 'Chủ nhà, cho thuê mặt bằng', 'supplier'],
  ['NHAN-VIEN', 'Nhân viên', 'employee'],
  ['CQNN', 'Cơ quan nhà nước (thuế, bảo hiểm…)', 'other'],
  ['CQ-THUE', 'Cơ quan thuế', 'other', 'CQNN'],
  ['CQ-BHXH', 'Cơ quan bảo hiểm', 'other', 'CQNN'],
  ['NOI-BO', 'Nội bộ (chi nhánh, công ty liên quan)', 'internal'],
  ['GOP-VON', 'Thành viên góp vốn', 'other'],
];

/** Loại tài sản ngầm định (giống migration 0015). */
const ASSET_CATEGORIES = [
  { code: 'TS-NHA', name: 'Nhà cửa, vật kiến trúc', kind: 'fixed_asset', asset_account: '2111', depreciation_account: '2141', expense_account: '6424', useful_life_months: 300 },
  { code: 'TS-MAY', name: 'Máy móc, thiết bị', kind: 'fixed_asset', asset_account: '2112', depreciation_account: '2141', expense_account: '6424', useful_life_months: 60 },
  { code: 'TS-XE', name: 'Phương tiện vận tải, truyền dẫn', kind: 'fixed_asset', asset_account: '2113', depreciation_account: '2141', expense_account: '6424', useful_life_months: 72 },
  { code: 'TS-QL', name: 'Thiết bị, dụng cụ quản lý', kind: 'fixed_asset', asset_account: '2114', depreciation_account: '2141', expense_account: '6424', useful_life_months: 36 },
  { code: 'TS-KHAC', name: 'Tài sản cố định hữu hình khác', kind: 'fixed_asset', asset_account: '2118', depreciation_account: '2141', expense_account: '6424', useful_life_months: 60 },
  { code: 'TS-PM', name: 'Phần mềm', kind: 'fixed_asset', asset_account: '2135', depreciation_account: '2143', expense_account: '6424', useful_life_months: 36 },
  { code: 'CCDC', name: 'Công cụ dụng cụ phân bổ tới 12 tháng', kind: 'tool', asset_account: null, depreciation_account: '24218', expense_account: '64231', useful_life_months: 12 },
  { code: 'CCDC-DH', name: 'Công cụ dụng cụ phân bổ trên 12 tháng', kind: 'tool', asset_account: null, depreciation_account: '24228', expense_account: '64231', useful_life_months: 24 },
  { code: 'TRUOC', name: 'Chi phí chờ phân bổ (thuê nhà, bảo hiểm…)', kind: 'prepaid', asset_account: null, depreciation_account: '24218', expense_account: '64278', useful_life_months: 12 },
];

/**
 * Mật khẩu quản trị ban đầu: lấy từ SEED_ADMIN_PASSWORD; bỏ trống thì tự sinh (16 ký tự, đủ chữ hoa / thường / số / ký hiệu).
 * Không có mật khẩu viết sẵn trong mã: mật khẩu ai đọc repo cũng biết thì bản cài nào quên đổi cũng mở cửa (Q027-5).
 */
export function initialAdminPassword(env: NodeJS.ProcessEnv = process.env): { password: string; generated: boolean } {
  const given = env.SEED_ADMIN_PASSWORD?.trim();
  if (given) return { password: given, generated: false };
  return { password: `Bc${randomBytes(9).toString('base64url')}#7`, generated: true };
}

// [2026-11-17 11:20 AM Johnny Chu - Chu Hoàng Anh] PHASE-036 — S036-7 (B5a, 00 §14): seed nhận tham số (tạo Công ty mẫu is_sample cùng tài khoản quản trị); không truyền = đọc biến môi trường như cũ
export interface SeedOptions {
  tenantCode?: string;
  tenantName?: string;
  /** Mật khẩu quản trị cho người dùng tạo mới (Công ty mẫu dùng lại mật khẩu của đơn vị chính); trống = SEED_ADMIN_PASSWORD / tự sinh. */
  adminPassword?: string;
  /** Đơn vị mẫu (tenants.is_sample): không sinh khoá API tích hợp. */
  isSample?: boolean;
  // [2026-11-17 09:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-036 — S036-7 B5b: tạo Công ty Mẫu theo yêu cầu — người bấm đăng nhập bằng chính email và mật khẩu của mình (chép băm, không sinh mật khẩu mới)
  /** Email quản trị; trống = SEED_ADMIN_EMAIL / admin@ketoan.local. */
  adminEmail?: string;
  /** Băm mật khẩu có sẵn (chép từ người bấm); có thì không băm lại, không in mật khẩu. */
  adminPasswordHash?: string;
  // [2026-11-22 10:36 AM Johnny Chu - Chu Hoàng Anh] PHASE-039 — B4b: tạo site từ Site Provisioner — không in bí mật, không tự tạo khoá API tích hợp
  /** Không in mật khẩu / khoá API ra console (tạo site từ dịch vụ: bí mật không được vào nhật ký — R-LOG-4). */
  quiet?: boolean;
  /** false: không tạo khoá API tích hợp (site mới tự cấp khoá khi cần). Mặc định true như trước. */
  apiKey?: boolean;
}
export interface SeedResult { tenantId: string; tenantCode: string; adminEmail: string; adminPassword: string; generated: boolean }

export async function seed(opts: SeedOptions = {}): Promise<SeedResult> {
  const tenantCode = opts.tenantCode ?? process.env.SEED_TENANT_CODE ?? 'demo';
  const tenantName = opts.tenantName ?? process.env.SEED_TENANT_NAME ?? 'Công ty Demo';
  const adminEmail = (opts.adminEmail ?? process.env.SEED_ADMIN_EMAIL ?? 'admin@ketoan.local').toLowerCase();
  const admin = opts.adminPassword ? { password: opts.adminPassword, generated: false } : initialAdminPassword();
  let tenantId = '';

  await db.transaction().execute(async (trx) => {
    // Đơn vị
    let tenant = await trx.selectFrom('tenants').select('id').where('code', '=', tenantCode).executeTakeFirst();
    const tenantCreated = !tenant;
    if (tenant) await ganDonVi(trx, String(tenant.id));
    else tenant = await taoDonVi(trx, tenantCode, tenantName);
    if (tenantCreated) console.log(`+ Đơn vị ${tenantCode}`);
    const tid = tenant.id;
    tenantId = String(tid);
    if (opts.isSample) await sql`UPDATE tenants SET is_sample = true WHERE id = ${tid}`.execute(trx);

    // Người dùng quản trị
    // [2026-12-11 06:41 PM Johnny Chu - Chu Hoàng Anh] SEED-ADMIN — (PHASE-045 B5) chỉ tạo khi đơn vị vừa tạo ở lượt này hoặc chưa có người dùng nào. Trước đây job db-migrate chạy seed mỗi lần nâng cấp
    //   ⇒ đơn vị đã đổi / xoá email quản trị ban đầu được tạo LẠI tài khoản owner SEED_ADMIN_EMAIL với mật khẩu trong .env (bản cài nhanh: mật khẩu công khai).
    const user = await trx.selectFrom('users').select('id').where('tenant_id', '=', tid).where('email', '=', adminEmail).executeTakeFirst();
    const hasUsers = !tenantCreated && Boolean(await trx.selectFrom('users').select('id').where('tenant_id', '=', tid).executeTakeFirst());
    if (!user && hasUsers) {
      console.log(`· Đơn vị ${tenantCode} đã có người dùng — không tạo tài khoản quản trị ${adminEmail} (chỉ tạo khi đơn vị mới hoặc chưa có ai)`);
    } else if (!user) {
      await trx.insertInto('users').values({ tenant_id: tid, email: adminEmail, full_name: 'Quản trị', password_hash: opts.adminPasswordHash ?? await hashPassword(admin.password), password_set_at: new Date(), role: 'owner' }).execute(); // [2026-12-10 01:35 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2a: đặt users.password_set_at khi ghi mật khẩu (lõi 0021: NULL = chưa có mật khẩu ⇒ core.auth.login từ chối)
      if (opts.quiet) console.log(`+ Người dùng ${adminEmail}`);
      else console.log(admin.generated
        ? `+ Người dùng ${adminEmail} — mật khẩu tự sinh (chỉ in lần này, lưu lại rồi đổi sau khi đăng nhập): ${admin.password}`
        : `+ Người dùng ${adminEmail} (mật khẩu lấy từ SEED_ADMIN_PASSWORD — hãy đổi sau khi đăng nhập)`);
    }

    // Khoá API tích hợp (đơn vị mẫu: không — không tích hợp, không gửi ra ngoài)
    const noKey = opts.isSample || opts.apiKey === false;
    const fixedKey = noKey ? undefined : process.env.SEED_API_KEY;
    const hasKey = await trx.selectFrom('api_keys').select('id').where('tenant_id', '=', tid).where('revoked_at', 'is', null).executeTakeFirst();
    if (fixedKey) {
      await trx
        .insertInto('api_keys')
        .values({ tenant_id: tid, name: 'Tích hợp hệ thống bán hàng', key_prefix: fixedKey.slice(0, 10), key_hash: hashApiKey(fixedKey), scopes: ['documents:write', 'reports:read', 'catalog:write'] })
        .onConflict((oc) => oc.column('key_hash').doNothing())
        .execute();
    } else if (!hasKey && !noKey) {
      const k = generateApiKey();
      await trx.insertInto('api_keys').values({ tenant_id: tid, name: 'Tích hợp hệ thống bán hàng', key_prefix: k.prefix, key_hash: k.hash, scopes: ['documents:write', 'reports:read', 'catalog:write'] }).execute();
      console.log(`+ Khoá API (chỉ hiện một lần): ${k.key}`);
    }

    // Hệ thống tài khoản
    const accounts = parseCsv(await readFile(path.join(SEEDS_DIR, 'tai-khoan.csv'), 'utf8'));
    const levelOf = new Map<string, number>();
    const byCode = new Map(accounts.map((a) => [a.code!, a]));
    const level = (code: string): number => {
      if (levelOf.has(code)) return levelOf.get(code)!;
      const p = byCode.get(code)?.parent_code;
      const l = p && byCode.has(p) ? level(p) + 1 : 1;
      levelOf.set(code, l);
      return l;
    };
    for (const a of accounts) {
      await trx
        .insertInto('accounts')
        .values({
          tenant_id: tid,
          code: a.code!,
          name: a.name!,
          parent_code: a.parent_code || null,
          level: level(a.code!),
          normal_side: a.normal_side || 'debit',
          is_posting: a.is_posting !== '0',
          track_partner: flag(a.track_partner),
          track_cost_item: flag(a.track_cost_item),
          track_department: flag(a.track_department),
          track_contract: flag(a.track_contract),
          track_employee: flag(a.track_employee),
          track_cashflow: flag(a.track_cashflow),
          is_foreign_currency: flag(a.is_foreign_currency),
          track_product: flag(a.track_product),
          track_internal_debt: flag(a.track_internal_debt),
          is_vat: flag(a.is_vat),
          is_debt: flag(a.is_debt),
          is_loan: flag(a.is_loan),
          always_increase: flag(a.always_increase),
          is_ledger: flag(a.is_ledger),
          is_cost: flag(a.is_cost),
        })
        .onConflict((oc) => oc.columns(['tenant_id', 'code']).doNothing())
        .execute();
    }

    // Cấu hình định khoản: gói nền, chế độ baseline = chỉ thêm mục thiếu, không ghi đè cấu hình người dùng đã sửa.
    const base = parsePack(JSON.parse(await readFile(path.join(PACKS_DIR, BASE_PACK_FILE), 'utf8')), BASE_PACK_FILE);
    const installed = await installPack(trx, tid, base, { actor: 'seed', baseline: true });
    const added = installed.items.filter((i) => i.action === 'add').length;
    if (added) console.log(`+ Gói định khoản ${base.id}@${base.version}: thêm ${added} mục`);
    // [2026-11-19 kiennt] NT-DM-012 — loại thuế cố định (hiệu lực, căn cứ), đánh dấu mã cũ, khoá TK thuế TSCĐ (đóng góp)
    await apDungLoaiThueCoDinh(trx, tid);

    const accountCodes = new Set(accounts.map((a) => a.code));
    for (const c of ASSET_CATEGORIES) {
      if ((c.asset_account && !accountCodes.has(c.asset_account)) || !accountCodes.has(c.depreciation_account) || !accountCodes.has(c.expense_account)) continue;
      await trx.insertInto('asset_categories').values({ tenant_id: tid, ...c }).onConflict((oc) => oc.columns(['tenant_id', 'code']).doNothing()).execute();
    }

    // Nhóm đối tượng mặc định (giống migration 0022).
    for (const [code, name] of [['PB001', 'Nhóm công cụ dụng cụ'], ['PB002', 'Nhóm chi phí']] as const) {
      await trx.insertInto('dimensions').values({ tenant_id: tid, kind: 'tool_group', code, name }).onConflict((oc) => oc.doNothing()).execute();
    }
    for (const [code, name, kind, parent] of PARTNER_GROUPS) {
      await trx.insertInto('partner_groups').values({ tenant_id: tid, code, name, kind, parent_code: parent ?? null }).onConflict((oc) => oc.columns(['tenant_id', 'code']).doNothing()).execute();
    }

    // Chi nhánh mẫu
    await trx.insertInto('branches').values({ tenant_id: tid, code: 'CN01', name: 'Chi nhánh 01' }).onConflict((oc) => oc.columns(['tenant_id', 'code']).doNothing()).execute();
    console.log(`✓ Đã khởi tạo dữ liệu cho đơn vị ${tenantCode} (${accounts.length} tài khoản)`);
  });
  return { tenantId, tenantCode, adminEmail, adminPassword: admin.password, generated: admin.generated };
}

// [2026-12-28 10:29 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — RLS lõi đóng khi thiếu đơn vị (0039): gắn đơn vị vào giao dịch TRƯỚC khi ghi — trigger của bảng tenants (ĐVT, loại kho) ghi dòng của đơn vị ngay khi thêm
// [2026-12-30 09:18 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — tách hai bước gắn / tạo đơn vị ra khỏi seed()
type Trx = Transaction<Database>;
const ganDonVi = (trx: Trx, id: string) => sql`SELECT set_config('bizcity.tenant_id', ${id}, true)`.execute(trx);
async function taoDonVi(trx: Trx, code: string, name: string) {
  const id = (await sql<{ id: string }>`SELECT nextval(pg_get_serial_sequence('tenants', 'id'))::text AS id`.execute(trx)).rows[0]!.id;
  await ganDonVi(trx, id);
  return trx.insertInto('tenants').values({ id, code, name, tax_code: null, address: null, phone: null }).returning('id').executeTakeFirstOrThrow();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  runMigrations()
    .then(() => seed())
    .then(() => closeDb())
    .catch(async (err) => {
      console.error('Seed lỗi:', err);
      await closeDb();
      process.exit(1);
    });
}
