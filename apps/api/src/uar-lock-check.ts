// @bizcity-layer P apps/api
// [2026-12-08 01:40 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-20 (B3-UAR-ENTRY §9, điều kiện G5 / Q045-13): kiểm bizcity.lock.json PHÍA APP trước khi lắp server.
/**
 * Vì sao không đưa lock cho lõi (`createServer({ lock })`): lõi 0.8.0-beta.7 tính lock "thật" chỉ từ module TRUYỀN VÀO createServer; open-ketoan
 * nạp module qua assembleApp (đường cũ), không truyền ⇒ lõi thấy "11 module locked but not present" và từ chối khởi động production.
 * Ở đây dùng ĐÚNG phép của lõi (computeLock + verifyLock) với ĐÚNG tham số chạy (ketoanUarInputs), nên không có cách băm thứ hai.
 *
 *   production: thiếu lock ⇒ UAR_LOCK_MISSING; lock hỏng ⇒ UAR_LOCK_UNREADABLE; lệch ⇒ UAR_LOCK_DRIFT (kèm từng mục) — dừng, không khởi động.
 *   dev:        thiếu lock ⇒ bỏ qua; hỏng / lệch ⇒ cảnh báo (readiness ghi lại), vẫn chạy.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AppLock, LockInput } from '@bizcity/server';

export type LockErrorCode = 'UAR_LOCK_MISSING' | 'UAR_LOCK_UNREADABLE' | 'UAR_LOCK_DRIFT';

export class KetoanLockError extends Error {
  constructor(readonly code: LockErrorCode, message: string, readonly details: string[] = []) {
    super(`${code}: ${message}${details.length ? ` — ${details.join('; ')}` : ''}`);
    this.name = 'KetoanLockError';
  }
}

export interface LockCheckResult {
  status: 'pass' | 'warn' | 'skip';
  detail: string;
  drift: string[];
}

/** Cùng quy tắc với lõi (`resolveProfile` của @bizcity/server): không truyền thì NODE_ENV=production ⇒ production, còn lại dev. */
export const resolveKetoanProfile = (p?: 'production' | 'dev'): 'production' | 'dev' => p ?? (process.env.NODE_ENV === 'production' ? 'production' : 'dev');

/** `BIZCITY_LOCK_FILE` hoặc `<gốc repo>/bizcity.lock.json` (src/ và dist/ cùng độ sâu; trong ảnh Docker là /app/bizcity.lock.json). */
export function defaultLockFile(): string {
  return process.env.BIZCITY_LOCK_FILE
    ? path.resolve(process.env.BIZCITY_LOCK_FILE)
    : fileURLToPath(new URL('../../../bizcity.lock.json', import.meta.url));
}

export async function checkKetoanLock(opts: {
  profile: 'production' | 'dev';
  inputs: Required<Pick<LockInput, 'app' | 'migrations' | 'modules'>>;
  file?: string;
}): Promise<LockCheckResult> {
  const file = opts.file ?? defaultLockFile();
  const prod = opts.profile === 'production';
  if (!existsSync(file)) {
    if (prod) throw new KetoanLockError('UAR_LOCK_MISSING', `không có ${file}; bản production phải mang lock sinh ở bước build (node scripts/uar-lock.mjs, docker/api.Dockerfile)`);
    return { status: 'skip', detail: 'không có bizcity.lock.json (hồ sơ dev)', drift: [] };
  }
  let locked: AppLock;
  try {
    locked = JSON.parse(readFileSync(file, 'utf8')) as AppLock;
  } catch (e) {
    const msg = `${file} không đọc được: ${(e as Error).message}`;
    if (prod) throw new KetoanLockError('UAR_LOCK_UNREADABLE', msg);
    return { status: 'warn', detail: msg, drift: [] };
  }
  const { computeLock, verifyLock } = await import('@bizcity/server');
  const drift = verifyLock(locked, await computeLock(opts.inputs));
  if (drift.length) {
    if (prod) throw new KetoanLockError('UAR_LOCK_DRIFT', 'mã đang chạy không khớp bizcity.lock.json; triển khai đúng bản đã khoá, hoặc sinh lại lock từ mã đã duyệt', drift);
    return { status: 'warn', detail: `UAR_LOCK_DRIFT ${drift.join('; ')}`, drift };
  }
  return { status: 'pass', detail: `khớp ${String(locked.digest).slice(0, 19)}`, drift: [] };
}
