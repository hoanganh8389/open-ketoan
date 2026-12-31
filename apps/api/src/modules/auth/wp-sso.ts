// @bizcity-layer A adapters/wordpress
/**
 * Đăng nhập bằng tài khoản hệ thống quản trị (WordPress multisite là gốc tài khoản và phân quyền).
 *
 * Hệ thống quản trị tạo VÉ ngắn hạn: base64url(JSON) + "." + base64url(HMAC-SHA256(JSON, WP_SSO_SECRET)).
 * JSON = { email, name, login, perms: string[], tenant?, branch_code?, iat, exp } (giây). Vé sống tối đa 5 phút.
 * [2026-12-22 08:15 PM Võ Hoàng] SEC-08 — `branch_code` (vé máy bán, không phải vé quản trị) ⇒ phiên chỉ làm việc ở chi nhánh đó (access/quyen-chi-nhanh.ts) (đóng góp)
 * Ở đây kiểm chữ ký + hạn → tìm người dùng theo email trong đơn vị (chưa có thì tạo, vai trò viewer, mật khẩu ngẫu
 * nhiên không dùng được) → cấp phiên mang ĐÚNG danh sách quyền hệ thống quản trị gửi sang (perms trong phiên),
 * không theo vai trò. Người dùng bị khoá ở đây (is_active = false) thì vẫn chặn.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { db } from '../../db/client.js';
import { env } from '../../config/env.js';
import { Errors } from '../../core/errors.js';
import { trongDonVi } from './trong-don-vi.js';
// [2026-11-10 09:10 PM Võ Hoàng] POS-W1 — vé nhận cả quyền do module khai (manifest permissions[], vd pos:sell): isKnownPermission thay danh sách quyền Core (đề xuất P-MP-7, đóng góp)
import { isKnownPermission } from '../../core/auth.js';
import { hashPassword } from '../../core/security/password.js';
import { signSession } from '../../core/security/tokens.js';
// [2026-12-11 09:01 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-23 SSO: vé SSO cấp phiên lõi (lõi open-silk beta.20, SSO-CORE-1 #639) — có dòng user_sessions, đăng xuất thu hồi được
import { issueExternalSession, type LoginResult } from '@bizcity/platform/core/auth-actions';
import type { ActionHttp } from '@bizcity/platform/core/actions';
import { authRepository } from './auth.repository.js';
// [2026-12-22 08:15 PM Võ Hoàng] SEC-08 — phiên vé máy bán mang chi nhánh của vé (đóng góp)
import { ghiChiNhanhPhien } from '../access/quyen-chi-nhanh.js';
import type { SessionUser } from './auth.schemas.js';

interface Ticket {
  /** [2026-11-24 10:10 PM Johnny Chu - Chu Hoàng Anh] SPINE-5 — danh tính WordPress (bizcity_identity@1): wp:<id> hoặc biz:<id>. Thiếu = plugin phát vé chưa cập nhật (giai đoạn chuyển). */
  sub?: string;
  /** App đích của vé; có mà khác WP_SSO_AUD thì từ chối. */
  aud?: string;
  email: string;
  name?: string;
  login?: string;
  perms?: string[];
  tenant?: string;
  // [2026-12-22 08:15 PM Võ Hoàng] SEC-08 — vé máy bán ký kèm chi nhánh của cửa hàng mở /pos/ (plugin POS: TGS_POS_React_Shell::ticket) (đóng góp)
  /** Mã chi nhánh của cửa hàng cấp vé. Có (và vé không phải vé quản trị) ⇒ phiên chỉ làm việc ở chi nhánh này. */
  branch_code?: string;
  iat: number;
  exp: number;
}

// [2026-12-22 08:15 PM Võ Hoàng] SEC-08 — vé quản trị máy bán (NT-BH-055 M3: vé mang pos:report — quản trị mạng WordPress) xem / làm mọi chi nhánh như trước (đóng góp)
/** Quyền đánh dấu vé quản trị máy bán: vé mang quyền này không bị thu phạm vi về chi nhánh của vé. */
const QUYEN_QUAN_TRI_MAY_BAN = 'pos:report';

/** Khuôn sub của bizcity_identity@1 (cùng CHECK users_external_sub_format, migration 0183). */
const SUB_RE = /^(wp:[0-9]+|biz:[A-Za-z0-9_-]{1,64})$/;

function b64urlDecode(s: string): Buffer {
  return Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

function verifyTicket(raw: string): Ticket {
  const bad = Errors.unauthorized('Vé đăng nhập không hợp lệ hoặc đã hết hạn — mở lại từ trang quản trị');
  if (!env.WP_SSO_SECRET) throw Errors.unauthorized('Chưa cấu hình đăng nhập qua trang quản trị (WP_SSO_SECRET)');
  const [body, sig] = String(raw).split('.');
  if (!body || !sig) throw bad;
  const expect = createHmac('sha256', env.WP_SSO_SECRET).update(body).digest();
  const got = b64urlDecode(sig);
  if (got.length !== expect.length || !timingSafeEqual(got, expect)) throw bad;
  let t: Ticket;
  try {
    t = JSON.parse(b64urlDecode(body).toString('utf8')) as Ticket;
  } catch {
    throw bad;
  }
  const now = Math.floor(Date.now() / 1000);
  if (!t || typeof t.email !== 'string' || !t.email.includes('@') || !(t.exp > now) || t.exp - t.iat > 300 || t.iat > now + 60) throw bad;
  // [2026-11-24 10:10 PM Johnny Chu - Chu Hoàng Anh] SPINE-5 — bizcity_identity@1: aud sai ⇒ từ chối (không có giai đoạn chuyển); sub sai khuôn ⇒ từ chối; thiếu sub ⇒ từ chối chỉ khi bật WP_SSO_REQUIRE_SUB.
  if (t.aud !== undefined && t.aud !== env.WP_SSO_AUD) throw bad;
  if (t.sub !== undefined && !SUB_RE.test(String(t.sub))) throw bad;
  if (t.sub === undefined && env.WP_SSO_REQUIRE_SUB === '1') throw bad;
  return t;
}

// [2026-12-20 09:06 AM Johnny Chu - Chu Hoàng Anh] PHASE-028 — S028-17: vé dùng một lần (80 F8)
/** Mã thao tác ghi ở action_requests cho một vé đã dùng. */
const VE_DA_DUNG = 'core.auth.wp-sso';

/**
 * Đánh dấu vé đã dùng; vé đến lần thứ hai ⇒ 401. Khoá duy nhất (đơn vị, thao tác, khoá) ở CSDL nên đúng cả khi chạy nhiều bản API
 * và khi hai yêu cầu tới cùng lúc. Băm phần THÂN vé (phần được ký): chữ ký viết lại kiểu base64 khác vẫn là cùng một vé.
 * Không lưu vé, chỉ lưu băm.
 */
async function tieuVe(raw: string, tenantId: string | number, userId: string | number): Promise<void> {
  const bam = createHash('sha256').update(String(raw).split('.')[0] ?? '').digest('hex');
  const moi = await db.insertInto('action_requests')
    .values({ tenant_id: String(tenantId), action_id: VE_DA_DUNG, idem_key: bam, request_hash: bam, actor: `user:${userId}` } as never)
    .onConflict((oc) => oc.columns(['tenant_id', 'action_id', 'idem_key']).doNothing())
    .returning('id').executeTakeFirst();
  if (!moi) throw Errors.unauthorized('Vé đăng nhập đã được dùng — mở lại từ trang quản trị');
}

async function findTenant(code: string | undefined) {
  const want = (code || env.WP_SSO_TENANT || '').trim();
  const q = db.selectFrom('tenants').select(['id', 'code', 'name', 'is_active']);
  if (want) return q.where('code', '=', want).executeTakeFirst();
  const all = await q.where('is_active', '=', true).limit(2).execute();
  return all.length === 1 ? all[0] : undefined;
}

// [2026-12-22 08:15 PM Võ Hoàng] SEC-08 — chi nhánh phiên phải theo (đóng góp)
/**
 * Chi nhánh phiên của vé phải làm việc: `branch_code` của vé, trừ vé quản trị (mang pos:report) và vé không ghi chi nhánh (plugin cũ) → null.
 * Chi nhánh không có / đã ngừng trong danh mục của đơn vị → từ chối vé (không cấp phiên lệch chi nhánh).
 */
async function chiNhanhCuaVe(t: Ticket, tenantId: string | number): Promise<string | null> {
  const ma = typeof t.branch_code === 'string' ? t.branch_code.trim() : '';
  if (!ma || (t.perms ?? []).includes(QUYEN_QUAN_TRI_MAY_BAN)) return null;
  const b = await db.selectFrom('branches').select(['code', 'is_active']).where('tenant_id', '=', String(tenantId)).where('code', '=', ma).executeTakeFirst();
  if (!b || b.is_active === false) throw Errors.unauthorized(`Vé đăng nhập ghi chi nhánh ${ma} nhưng phần mềm kế toán không có chi nhánh này — kiểm mã chi nhánh của cửa hàng (POS)`);
  return b.code;
}

// [2026-12-23 11:20 PM Võ Hoàng] SEC-08 — bọc matchWpTicket: kiểm chi nhánh của vé TRƯỚC khi khớp người dùng / tiêu vé, trả kèm chi nhánh (đóng góp)
/** matchWpTicket + chi nhánh của vé. Vé sai chữ ký / hết hạn / đơn vị lạ: matchWpTicket báo lỗi như cũ; chi nhánh không có → từ chối, vé chưa bị tiêu. */
async function matchWpTicketTheoChiNhanh(raw: string) {
  const t = verifyTicket(raw);
  const tenant = await findTenant(t.tenant);
  const chiNhanh = tenant && tenant.is_active ? await chiNhanhCuaVe(t, tenant.id) : null;
  return { ...(await matchWpTicket(raw)), chiNhanh };
}

// [2026-12-11 09:01 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-23 SSO: phần kiểm vé + khớp / tạo người dùng tách ra để khuôn cũ (vé không phiên) và phiên lõi dùng chung
/** Kiểm vé, tìm đơn vị, khớp người dùng (sub trước, email sau; chưa có thì tạo viewer), lọc quyền. Không cấp vé. */
async function matchWpTicket(raw: string) {
  const t = verifyTicket(raw);
  const tenant = await findTenant(t.tenant);
  if (!tenant || !tenant.is_active) throw Errors.unauthorized('Không xác định được đơn vị kế toán (WP_SSO_TENANT)');
  const email = t.email.trim().toLowerCase();
  const fullName = (t.name || t.login || email).trim().slice(0, 255);

  // [2026-11-24 10:10 PM Johnny Chu - Chu Hoàng Anh] SPINE-5 — bizcity_identity@1 (BIZCITY-API-v1 §5.2): khớp theo sub trước, email sau; email đã gắn sub khác ⇒ từ chối.
  const cols = ['id', 'full_name', 'role', 'is_active', 'session_version', 'external_sub'] as const;
  const sub = t.sub === undefined ? null : String(t.sub);
  let user = sub
    ? await db.selectFrom('users').select(cols).where('tenant_id', '=', tenant.id).where('external_sub', '=', sub).executeTakeFirst()
    : undefined;
  if (!user) {
    const byEmail = await db.selectFrom('users').select(cols).where('tenant_id', '=', tenant.id).where('email', '=', email).executeTakeFirst();
    if (byEmail && sub && byEmail.external_sub && byEmail.external_sub !== sub) {
      throw Errors.unauthorized('Email này đã gắn với một tài khoản WordPress khác — nhờ quản trị viên kiểm tra');
    }
    user = byEmail;
    if (user && sub && !user.external_sub) {
      await db.updateTable('users').set({ external_sub: sub }).where('id', '=', user.id).execute(); // lần đầu nối: gắn sub vào người dùng cũ
    }
  }
  if (!user) {
    user = await db
      .insertInto('users')
      // [2026-12-26 02:20 PM Nguyễn Văn Thủy] HT12-CHUAN — người mới qua SSO là thành viên chưa giao vai trò (không còn Người xem); chủ đơn vị giao vai trò nền ở HT12 (đóng góp)
      .values({ tenant_id: tenant.id, email, full_name: fullName, role: 'staff', password_hash: await hashPassword(randomBytes(24).toString('base64url')), is_active: true, external_sub: sub })
      .returning(cols)
      .executeTakeFirstOrThrow();
  } else if (!user.is_active) {
    throw Errors.unauthorized('Tài khoản đã bị khoá ở phần mềm kế toán');
  } else if (fullName && user.full_name !== fullName) {
    await db.updateTable('users').set({ full_name: fullName }).where('id', '=', user.id).execute();
  }

  // [2026-12-20 09:06 AM Johnny Chu - Chu Hoàng Anh] PHASE-028 — S028-17: tiêu vé sau khi mọi kiểm tra đạt, trước khi cấp phiên
  await tieuVe(raw, tenant.id, user.id);

  // Quyền Core + quyền module đang bật (registerModulePermissions). Quyền lạ vẫn bị bỏ; đọc phiên (resolveAuth) lọc cùng cách.
  // [2026-12-23 02:40 PM Võ Hoàng] BL-25 / 0264 — mã cũ (tiếng Việt) trên vé đổi sang mã mới trước khi lọc: website chưa cập nhật vẫn được quyền (đóng góp)
  const perms = [...new Set((t.perms ?? []).map(maQuyenMoi))].filter(isKnownPermission);
  return { tenant, user, email, fullName, perms };
}

// [2026-12-23 02:40 PM Võ Hoàng] BL-25 / 0264 — bảng mã quyền cũ → mới (modules/phan-quyen/permissions/_renames.json, cùng bảng migration 0264 dùng).
//   Website (tgs_pos…) ký vé bằng mã cũ thì máy bán mất mọi quyền module đã đổi tên (403 ở chuyển kho, xuất điều chỉnh…) (đóng góp)
let doiMa: Map<string, string> | null = null;
/** Mã quyền cũ → mã mới theo _renames.json; mã không có trong bảng giữ nguyên. */
export function maQuyenMoi(key: string): string {
  if (!doiMa) {
    try {
      const f = JSON.parse(readFileSync(new URL('../../../../../modules/phan-quyen/permissions/_renames.json', import.meta.url), 'utf8')) as { renames?: Record<string, string> };
      doiMa = new Map(Object.entries(f.renames ?? {}));
    } catch {
      doiMa = new Map(); // nuot-loi: bản chưa có bảng đổi mã (trước 0264) — vé giữ mã như gửi
    }
  }
  return doiMa.get(key) ?? key;
}

// [2026-12-28 10:29 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — vé đã kiểm chữ ký thì biết đơn vị ⇒ mọi câu đọc / ghi sau đó chạy trong đơn vị ấy; RLS lõi đóng khi thiếu đơn vị (0039) nên không gắn là không thấy chi nhánh / người dùng nào
/** Chạy `fn` trong đơn vị của vé (chữ ký + hạn kiểm trước). Không tìm được đơn vị ⇒ chạy như cũ để matchWpTicket báo lỗi quen thuộc. */
async function trongDonViCuaVe<T>(raw: string, fn: () => Promise<T>): Promise<T> {
  const tenant = await findTenant(verifyTicket(raw).tenant);
  if (!tenant) return fn();
  return trongDonVi(tenant.id, fn);
}

/** Khuôn cũ: vé không phiên (ngừng dùng — route gắn `Deprecation`). Đăng xuất không thu hồi được vé này. */
export function loginWithWpTicket(raw: string): Promise<{ token: string; user: SessionUser }> {
  return trongDonViCuaVe(raw, () => dangNhapBangVe(raw));
}
async function dangNhapBangVe(raw: string): Promise<{ token: string; user: SessionUser }> {
  const { tenant, user, email, fullName, perms, chiNhanh } = await matchWpTicketTheoChiNhanh(raw);
  await authRepository.touchLogin(db, user.id);
  const sign = () => signSession({ sub: user.id, tid: tenant.id, role: user.role, name: fullName, perms, sv: Number(user.session_version) });
  let token = await sign();
  // [2026-12-22 08:15 PM Võ Hoàng] SEC-08 — ghi chi nhánh trước khi trả vé phiên; vé phiên trùng (cùng người, cùng giây) đã gắn chi nhánh khác → ký lại ở giây sau (đóng góp)
  for (let lan = 0; chiNhanh && !(await ghiChiNhanhPhien(tenant.id, user.id, token, chiNhanh)); lan++) {
    if (lan >= 2) throw Errors.conflict('Đang đăng nhập máy bán ở cửa hàng khác cùng lúc — thử lại sau vài giây');
    await new Promise((r) => setTimeout(r, 1000 - (Date.now() % 1000) + 5));
    token = await sign();
  }
  return {
    token,
    user: { id: user.id, email, fullName, role: user.role, tenant: { id: tenant.id, code: tenant.code, name: tenant.name }, permissions: perms },
  };
}

// [2026-12-11 09:01 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-23 SSO
/**
 * Phiên lõi cho vé SSO: cùng phần kiểm vé + khớp người dùng, rồi `issueExternalSession` của lõi mở phiên (dòng user_sessions,
 * vé truy cập 30 phút có ssn, vé làm mới xoay). Quyền SSO lưu ở phiên, mỗi lần làm mới lõi ký lại đúng danh sách đó.
 * Lõi ghi last_login_at + bằng chứng `core.auth.external` (không email / vé / danh sách quyền).
 */
export function wpTicketCoreSession(raw: string, o: { http?: ActionHttp; transport?: 'cookie' | 'body'; requestId?: string } = {}): Promise<LoginResult> {
  return trongDonViCuaVe(raw, () => moPhienLoiBangVe(raw, o));
}
async function moPhienLoiBangVe(raw: string, o: { http?: ActionHttp; transport?: 'cookie' | 'body'; requestId?: string }): Promise<LoginResult> {
  const { tenant, user, perms, chiNhanh } = await matchWpTicketTheoChiNhanh(raw);
  // [2026-12-22 08:15 PM Võ Hoàng] SEC-08 — phiên lõi chưa mang được chi nhánh (issueExternalSession không có ô phạm vi): vé gắn chi nhánh
  // không đổi lấy phiên lõi, để không cấp phiên mất phạm vi; máy bán dùng khuôn { token } (đóng góp)
  if (chiNhanh) throw Errors.unauthorized('Vé máy bán gắn chi nhánh chưa đổi được lấy phiên lõi — đăng nhập máy bán theo khuôn vé cũ (không gửi refreshTransport)');
  return issueExternalSession({
    tenantId: tenant.id, userId: user.id, source: 'wp-sso', perms,
    ...(o.http ? { http: o.http } : {}), ...(o.transport ? { transport: o.transport } : {}), ...(o.requestId ? { requestId: o.requestId } : {}),
  });
}
