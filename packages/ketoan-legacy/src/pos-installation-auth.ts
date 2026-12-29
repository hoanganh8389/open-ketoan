// @bizcity-layer P core/auth
// [2026-12-02 02:35 PM Johnny Chu - Chu Hoàng Anh] LOI-0.8 — nhận từ open-silk 0.7.7 platform/src/ketoan-legacy (đợt A bước 1) thành gói lớp P @ketoan/legacy; import tới lõi qua @bizcity/platform/*
// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-11-28 11:54 PM Johnny Chu - Chu Hoàng Anh] S004-W2-2 — dời từ packages/platform/src/core/auth.ts (resolveInstallation, ADR-0037 / OKT-SET-1) vào khu cách ly (R-CORE-8):
//   khoá cài đặt open-pos đọc bảng pos_installations / pos_installation_blogs của open-ketoan. open-ketoan đăng ký bằng installKetoanLegacy().
import './db-types.js'; // kiểu bảng open-ketoan (cách ly)
import type { FastifyRequest } from 'fastify';
import { ERROR_CODES } from '@bizcity/contracts';
import { db } from '@bizcity/platform/db/client';
import { AppError, Errors } from '@bizcity/platform/core/errors';
import { hashApiKey } from '@bizcity/platform/core/security/password';
import { registerSystemScopeReason, withSystemScope } from '@bizcity/platform/core/security/system-scope';
import { scopePermissions, type AuthContext, type Permission } from '@bizcity/platform/core/auth';

// [2026-12-29 10:25 AM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — lý do riêng của app (lõi #1107), không mượn lý do của lõi để vết và số đếm nói đúng ai mở
const TRA_KHOA_CAI_DAT = registerSystemScopeReason('app:ketoan.pos-installation-key');
const BLOG_RE = /^[1-9][0-9]{0,8}$/;

/** Khoá cài đặt → AuthContext. Blog chờ / thu hồi / lạ → 403 có `details.reason` (bridge xếp hàng, không mất đơn — R-OKT-CONN-11). */
export async function resolveInstallation(req: FastifyRequest, apiKey: string): Promise<AuthContext | null> {
  // [2026-12-28 10:30 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.18 — tra khoá cài đặt chạy TRƯỚC khi biết đơn vị (khoá nối được nhiều đơn vị) ⇒ phạm vi hệ thống tường minh, chỉ quanh ba câu dưới, cùng lý do với tra khoá API của lõi (hàm này là một API key resolver). Khi lõi cho app đăng ký lý do riêng thì đổi TRA_KHOA_CAI_DAT ở đây để bộ đếm tách được hai loại khoá
  const inst = await withSystemScope(db, TRA_KHOA_CAI_DAT, (tx) => tx.selectFrom('pos_installations')
    .select(['id', 'code', 'name', 'tenant_id', 'scopes'])
    .where('key_hash', '=', hashApiKey(apiKey)).where('status', '=', 'active')
    .executeTakeFirst());
  if (!inst) return null;
  const claimed = req.headers['x-okt-install'];
  if (typeof claimed === 'string' && claimed !== '' && claimed !== inst.code) return null;
  void withSystemScope(db, TRA_KHOA_CAI_DAT, (tx) => tx.updateTable('pos_installations').set({ last_seen_at: new Date() }).where('id', '=', inst.id).execute()).catch(() => undefined); // nuot-loi: mốc thấy lần cuối chỉ để hiển thị
  const rawBlog = req.headers['x-okt-blog'];
  if (rawBlog === undefined || rawBlog === '') {
    return { tenantId: inst.tenant_id, actor: `install:${inst.code}`, actorName: inst.name, kind: 'apikey', role: null, permissions: new Set<Permission>(),
      installation: { id: String(inst.id), code: inst.code, blogId: null } };
  }
  if (typeof rawBlog !== 'string' || !BLOG_RE.test(rawBlog)) throw Errors.validation('X-OKT-Blog phải là số blog WordPress (số nguyên dương)');
  const blogId = Number(rawBlog);
  const blog = await withSystemScope(db, TRA_KHOA_CAI_DAT, (tx) => tx.selectFrom('pos_installation_blogs').select(['status', 'tenant_id'])
    .where('installation_id', '=', inst.id).where('blog_id', '=', blogId).executeTakeFirst());
  if (!blog) throw new AppError(ERROR_CODES.FORBIDDEN, `Blog ${blogId} chưa đăng ký với khoá cài đặt này — gọi POST /api/v1/pos-installation/blogs trước`, 403, { reason: 'BLOG_UNKNOWN', blogId });
  if (blog.status !== 'active' || blog.tenant_id === null) {
    throw new AppError(ERROR_CODES.FORBIDDEN, `Blog ${blogId} chưa được nối vào sổ nào — kế toán nhập mã nối ở Hệ thống → Kết nối open-pos`, 403, { reason: 'BLOG_NOT_LINKED', blogId, status: blog.status });
  }
  return {
    tenantId: blog.tenant_id, actor: `install:${inst.code}:blog:${blogId}`, actorName: `${inst.name} · blog ${blogId}`, kind: 'apikey', role: null,
    permissions: scopePermissions(inst.scopes), installation: { id: String(inst.id), code: inst.code, blogId },
  };
}
