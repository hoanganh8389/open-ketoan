// @bizcity-layer A adapters/wordpress
/**
 * Đăng nhập bằng tài khoản hệ thống quản trị (WordPress multisite là gốc tài khoản và phân quyền).
 *
 * Hệ thống quản trị tạo VÉ ngắn hạn: base64url(JSON) + "." + base64url(HMAC-SHA256(JSON, WP_SSO_SECRET)).
 * JSON = { email, name, login, perms: string[], tenant?, iat, exp } (giây). Vé sống tối đa 5 phút.
 * Ở đây kiểm chữ ký + hạn → tìm người dùng theo email trong đơn vị (chưa có thì tạo, vai trò viewer, mật khẩu ngẫu
 * nhiên không dùng được) → cấp phiên mang ĐÚNG danh sách quyền hệ thống quản trị gửi sang (perms trong phiên),
 * không theo vai trò. Người dùng bị khoá ở đây (is_active = false) thì vẫn chặn.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { db } from '../../db/client.js';
import { env } from '../../config/env.js';
import { Errors } from '../../core/errors.js';
// [2026-11-10 09:10 PM Võ Hoàng] POS-W1 — vé nhận cả quyền do module khai (manifest permissions[], vd pos:sell): isKnownPermission thay danh sách quyền Core (đề xuất P-MP-7, đóng góp)
import { isKnownPermission } from '../../core/auth.js';
import { hashPassword } from '../../core/security/password.js';
import { signSession } from '../../core/security/tokens.js';
// [2026-12-11 09:01 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-23 SSO: vé SSO cấp phiên lõi (lõi open-silk beta.20, SSO-CORE-1 #639) — có dòng user_sessions, đăng xuất thu hồi được
import { issueExternalSession, type LoginResult } from '@bizcity/platform/core/auth-actions';
import type { ActionHttp } from '@bizcity/platform/core/actions';
import { authRepository } from './auth.repository.js';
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
  iat: number;
  exp: number;
}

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

async function findTenant(code: string | undefined) {
  const want = (code || env.WP_SSO_TENANT || '').trim();
  const q = db.selectFrom('tenants').select(['id', 'code', 'name', 'is_active']);
  if (want) return q.where('code', '=', want).executeTakeFirst();
  const all = await q.where('is_active', '=', true).limit(2).execute();
  return all.length === 1 ? all[0] : undefined;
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
      .values({ tenant_id: tenant.id, email, full_name: fullName, role: 'viewer', password_hash: await hashPassword(randomBytes(24).toString('base64url')), is_active: true, external_sub: sub })
      .returning(cols)
      .executeTakeFirstOrThrow();
  } else if (!user.is_active) {
    throw Errors.unauthorized('Tài khoản đã bị khoá ở phần mềm kế toán');
  } else if (fullName && user.full_name !== fullName) {
    await db.updateTable('users').set({ full_name: fullName }).where('id', '=', user.id).execute();
  }

  // Quyền Core + quyền module đang bật (registerModulePermissions). Quyền lạ vẫn bị bỏ; đọc phiên (resolveAuth) lọc cùng cách.
  const perms = (t.perms ?? []).filter(isKnownPermission);
  return { tenant, user, email, fullName, perms };
}

/** Khuôn cũ: vé không phiên (ngừng dùng — route gắn `Deprecation`). Đăng xuất không thu hồi được vé này. */
export async function loginWithWpTicket(raw: string): Promise<{ token: string; user: SessionUser }> {
  const { tenant, user, email, fullName, perms } = await matchWpTicket(raw);
  await authRepository.touchLogin(db, user.id);
  const token = await signSession({ sub: user.id, tid: tenant.id, role: user.role, name: fullName, perms, sv: Number(user.session_version) });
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
export async function wpTicketCoreSession(raw: string, o: { http?: ActionHttp; transport?: 'cookie' | 'body'; requestId?: string } = {}): Promise<LoginResult> {
  const { tenant, user, perms } = await matchWpTicket(raw);
  return issueExternalSession({
    tenantId: tenant.id, userId: user.id, source: 'wp-sso', perms,
    ...(o.http ? { http: o.http } : {}), ...(o.transport ? { transport: o.transport } : {}), ...(o.requestId ? { requestId: o.requestId } : {}),
  });
}
