// @bizcity-layer P permissions
// [2026-12-10 01:05 AM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-5d-2a (Q046-13, DOT-2 §5d-2a): cầu nối route của app ↔ action đăng nhập của lõi
/**
 * Đường đăng nhập của app trùng đường với action lõi (`/auth/login`, `/auth/change-password`, `/auth/me`), nên không gắn song song được.
 * Route của app phân luồng: thân có `refreshTransport` ⇒ chạy action lõi bằng `runAction` (cùng lớp HTTP mỏng như `mountActions`:
 * cookie `bizcity_rt`, IP, Set-Cookie) — không chép logic lõi; không có ⇒ khuôn cũ, kèm `Deprecation: true` (gỡ ở bản phát hành sau).
 */
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { readCookie, runAction, type ActionHttp, type AnyActionDef } from '@bizcity/platform/core/actions';
import { ok } from '../../core/http.js';

/** Cách nhận vé làm mới của luồng lõi; có mặt trong thân = người gọi đã theo khuôn lõi. */
export const refreshTransport = z.enum(['cookie', 'body']).optional()
  .describe('Có ⇒ khuôn đăng nhập của lõi (accessToken + vé làm mới ở cookie bizcity_rt hoặc thân JSON); không có ⇒ khuôn cũ { token } (ngừng dùng)');

/** Lớp HTTP mỏng cho action lõi — giống hệt `mountActions` (Set-Cookie cộng dồn, không ghi đè). */
export function actionHttpOf(req: FastifyRequest, reply: FastifyReply): ActionHttp {
  return {
    ip: req.ip, host: req.host,
    ...(typeof req.headers['user-agent'] === 'string' ? { userAgent: req.headers['user-agent'] } : {}),
    cookie: (name) => readCookie(req.headers.cookie, name),
    setHeader: (name, value) => { const cur = reply.getHeader(name); reply.header(name, cur === undefined ? value : ([] as string[]).concat(cur as string | string[], value)); },
  };
}

/** Chạy một action lõi từ route của app; trả đúng khuôn phản hồi của `mountActions` (`ok(data, meta)`, mã trạng thái của action). */
export async function runCoreAction(def: AnyActionDef, input: unknown, req: FastifyRequest, reply: FastifyReply, map?: (data: any) => unknown) {
  const header = req.headers['idempotency-key'];
  const res = await runAction(def, input, { auth: req.auth, requestId: String(req.id), idempotencyKey: Array.isArray(header) ? header[0] : header, http: actionHttpOf(req, reply) });
  return reply.status(res.status).send(ok(map ? map(res.data) : res.data, res.meta));
}

/** Khuôn cũ còn chạy một bản phát hành (Q046-13). */
export function markDeprecated(reply: FastifyReply): void {
  reply.header('Deprecation', 'true');
}

// [2026-12-11 09:18 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-23 SSO: lớp quyền không import adapter WordPress (SC-LAYER-2) ⇒ route gọi qua cổng này, app.ts gắn wpTicketCoreSession
/** Mở phiên lõi từ vé SSO của hệ thống quản trị (adapter gắn lúc dựng app). */
export type WpCoreSession = (ticket: string, o: { http?: ActionHttp; transport?: 'cookie' | 'body'; requestId?: string }) => Promise<unknown>;
let wpCoreSession: WpCoreSession | null = null;
export function provideWpCoreSession(fn: WpCoreSession): void { wpCoreSession = fn; }
export function wpCoreSessionPort(): WpCoreSession {
  if (!wpCoreSession) throw new Error('chưa gắn cổng phiên lõi cho vé SSO (provideWpCoreSession ở app.ts)');
  return wpCoreSession;
}
