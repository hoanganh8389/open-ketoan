// [2026-12-11 09:50 PM Johnny Chu - Chu Hoàng Anh] PHASE-046 — S046-6: mô-đun ngữ cảnh cho worker của khung lõi (@bizcity/testing/conformance) — dựng đúng ngữ cảnh app như worker cũ
/**
 * Worker của lõi gọi `createContext(base)` với base = { root, mode, args, finding }. Gốc Core (chuẩn, schema, bảng năng lực) đi trong
 * `args.core` (selfcheck.mjs đặt); thiếu ⇒ trùng gốc đang kiểm, như worker cũ.
 */
import { createContext as appContext } from './context.mjs';

export function createContext(base) {
  const { core, ...args } = base.args ?? {};
  return appContext({ root: base.root, core: core ?? base.root, mode: base.mode, args });
}
