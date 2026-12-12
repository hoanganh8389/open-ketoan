// [2026-12-08 06:50 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-13 B4a (B4-PARITY §1): cùng bộ test API, dựng app qua đường UAR.
/**
 * `npx vitest run --config vitest.uar.config.ts` = bộ test của vitest.config.ts (cùng CSDL test, setup, bất biến sổ), nhưng setupTenant()
 * dựng app bằng createKetoanServer thay cho buildApp (test/helpers.ts › appForTest). Bộ so hai đường: scripts/b4-parity.mjs.
 */
// [2026-12-11 11:23 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-15 B6-3: UAR nay là mặc định — tệp này giữ cho scripts/b4-parity.mjs và lệnh cũ, gỡ ở B6-4.
export { default } from './vitest.config.js';
