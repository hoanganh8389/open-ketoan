// Copyright (c) 2026 Johnny Chu (Chu Hoàng Anh) / BizCity. GPL-2.0-or-later. See LICENSE.
// [2026-12-11 11:23 PM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-15 B6-3: đường cũ (buildApp, main.ts) — chỉ để đối soát B4 và đường lùi tới B6-4.
/** `npx vitest run --config vitest.cu.config.ts`: cùng bộ test, CSDL, setup như vitest.config.ts nhưng dựng app bằng buildApp() đường cũ. Gỡ ở B6-4. */
import { defineConfig } from 'vitest/config';
import { ketoanTestConfig } from './vitest.config.js';

export default defineConfig(ketoanTestConfig('cu'));
