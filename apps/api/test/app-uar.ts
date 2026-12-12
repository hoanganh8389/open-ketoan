// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-12-11 11:22 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-15 B6-3: `buildApp()` của test dựng qua createKetoanServer (UAR).
/**
 * Bộ test mặc định (vitest.config.ts) chạy đường UAR: trong thư mục test, `import { buildApp } from '../src/app.js'` được plugin
 * `ketoan-test-uar` của vitest.config.ts trỏ về tệp này — ~99 tệp gọi `buildApp()` trực tiếp chạy trên UAR mà không sửa từng tệp.
 * Đường cũ còn chạy được bằng vitest.cu.config.ts tới B6-4 (gỡ main.ts / buildApp đường cũ).
 *
 * `buildApp(opts)` có tham số (`modulesDir` — 2 tệp: thư mục module tạm của test) ⇒ đường cũ: createKetoanServer chưa nhận thư mục
 * module tuỳ ý (lõi quét module theo `root` của app). Ghi ở B3-UAR-ENTRY §12 B6-3.
 */
import type { FastifyInstance } from 'fastify';
// Đường dẫn khác chuỗi '../src/app.js' có chủ ý: plugin chỉ đổi đúng chuỗi đó, tệp này phải nạp app thật.
import * as goc from '../src/./app.js';
import { appForTest } from './helpers.js';

export * from '../src/./app.js';

/** Như `buildApp()` của src/app.ts, nhưng không tham số ⇒ app UAR đã start (cổng ngẫu nhiên), `app.close()` đóng như cũ. */
export async function buildApp(...args: Parameters<typeof goc.buildApp>): Promise<FastifyInstance> {
  if (args.length && args[0] !== undefined) return goc.buildApp(...args);
  return appForTest();
}
