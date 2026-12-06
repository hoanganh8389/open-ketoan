// [2026-12-06 02:30 AM Johnny Chu - Chu Hoàng Anh] PHASE-045 — S045-16: móc migration nhận cả nhãn nguồn `platform` và `core` (M1 ở MIGRATION-SOURCE-MAP §4); thuần, không cần CSDL
/**
 * Hợp đồng: đổi nhãn nguồn lõi từ `platform` (đường cũ) sang `core` (@bizcity/server) KHÔNG đổi kế hoạch migration.
 *   - `runLast` của tệp lõi "chạy" (0012) đúng với cả hai nhãn, sai với nhãn app / lạ.
 *   - mọi móc khác giống hệt móc của lõi (khoá theo tên tệp).
 *   - kế hoạch (planMigrations) cùng danh sách tên tệp, cùng thứ tự, chỉ khác cột nhãn.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync } from 'node:fs';
import { planMigrations } from '@bizcity/platform/db/migrate';
import { MIGRATIONS_DIR, PLATFORM_MIGRATIONS_DIR } from '@bizcity/platform/db/paths';
// [2026-12-06 08:49 PM Johnny Chu - Chu Hoàng Anh] DONG-BO-MAIN-DEV — móc gốc lấy từ bản sao của app (@ketoan/legacy); lõi 0.8.0-beta.6 xoá migrate-ketoan-legacy
import { CORE_COVERED_BY_KETOAN, CORE_MIGRATION_SOURCES, ketoanLegacyHooks, ketoanMigrationHooks } from '@ketoan/legacy';

const RUN_FILE = '0012_platform_giao_ban_cai_khac.sql';
const coreFiles = readdirSync(PLATFORM_MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();

describe('S045-16 · móc migration nhận cả nhãn platform và core', () => {
  it('khai hai nhãn lõi', () => {
    expect([...CORE_MIGRATION_SOURCES].sort()).toEqual(['core', 'platform']);
  });

  it('móc gốc của lõi chỉ nhận platform (nguyên nhân M1)', () => {
    expect(ketoanLegacyHooks.runLast?.(RUN_FILE, 'platform')).toBe(true);
    expect(ketoanLegacyHooks.runLast?.(RUN_FILE, 'core')).toBe(false);
  });

  it.each(['platform', 'core'])('runLast của 0012 đúng với nhãn %s', (source) => {
    expect(ketoanMigrationHooks.runLast?.(RUN_FILE, source)).toBe(true);
  });

  it('runLast sai với nhãn app, nhãn lạ và tệp không phải "chạy"', () => {
    expect(ketoanMigrationHooks.runLast?.(RUN_FILE, 'app')).toBe(false);
    expect(ketoanMigrationHooks.runLast?.(RUN_FILE, 'mod_pos')).toBe(false);
    for (const [file, how] of Object.entries(CORE_COVERED_BY_KETOAN)) {
      if (how.startsWith('chạy')) continue;
      expect(ketoanMigrationHooks.runLast?.(file, 'core'), file).toBe(false);
      expect(ketoanMigrationHooks.runLast?.(file, 'platform'), file).toBe(false);
    }
  });

  it('chỉ các mục "chạy" của lõi mới runLast; mỗi tệp lõi có đúng một cách xử lý', () => {
    for (const f of coreFiles) {
      const how = CORE_COVERED_BY_KETOAN[f];
      const covered = ketoanMigrationHooks.coveredBy?.(f, 'core') ? 1 : 0;
      const deferred = ketoanMigrationHooks.deferred?.(f, 'core') ? 1 : 0;
      const last = ketoanMigrationHooks.runLast?.(f, 'core') ? 1 : 0;
      // Tệp lõi chưa có trong bảng ánh xạ thì chạy như thường: không móc nào bắt.
      expect(covered + deferred + last, f).toBe(how ? 1 : 0);
    }
  });

  it('coveredBy, deferred, isApplied, beforeApply, afterApply giữ nguyên móc của lõi', () => {
    for (const f of coreFiles) {
      for (const source of ['platform', 'core']) {
        expect(ketoanMigrationHooks.coveredBy?.(f, source), f).toEqual(ketoanLegacyHooks.coveredBy?.(f, source));
        expect(ketoanMigrationHooks.deferred?.(f, source), f).toEqual(ketoanLegacyHooks.deferred?.(f, source));
      }
    }
    expect(ketoanMigrationHooks.isApplied).toBe(ketoanLegacyHooks.isApplied);
    expect(ketoanMigrationHooks.beforeApply).toBe(ketoanLegacyHooks.beforeApply);
    expect(ketoanMigrationHooks.afterApply).toBe(ketoanLegacyHooks.afterApply);
  });

  it('kế hoạch migration: nhãn core và nhãn platform cho cùng danh sách tên tệp, cùng thứ tự', () => {
    const plan = (label: string) => planMigrations({ sources: [{ name: label, dir: PLATFORM_MIGRATIONS_DIR }, { name: 'app', dir: MIGRATIONS_DIR }] });
    const a = plan('platform');
    const b = plan('core');
    expect(b.map((m) => m.file)).toEqual(a.map((m) => m.file));
    expect(new Set(b.filter((m) => m.source === 'core').map((m) => m.file))).toEqual(new Set(coreFiles));
    expect(b.some((m) => m.source === 'platform')).toBe(false);
  });
});
