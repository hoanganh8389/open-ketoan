// [2026-12-27 12:10 AM Johnny Chu - Chu Hoàng Anh] FIX-0277 — chặn lặp lại lỗi cài mới của 0277: migration app dùng bảng / cột do tệp lõi "chạy" (nhóm áp sau) tạo thì phải áp sau
/**
 * Trên CSDL kế toán, tệp lõi khai "chạy" (CORE_COVERED_BY_KETOAN) áp SAU toàn bộ dãy migration app (runLast), vì chúng sửa bảng do app tạo.
 * Migration app nào đọc / ghi bảng hoặc cột mà các tệp lõi đó mới tạo thì cũng phải áp sau (APP_AFTER_CORE); nếu không, CSDL mới
 * (cài mới, test, CI) dừng ở tệp đó — như 0277 (`column "valid_from_at" of relation "user_role_assignments" does not exist`).
 * CSDL đã áp tệp không bị ảnh hưởng (thứ tự chỉ có nghĩa với tệp chưa áp).
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ketoanLegacyHooks } from '@ketoan/legacy';

const APP = fileURLToPath(new URL('../../../db/migrations/', import.meta.url));
const LOI = fileURLToPath(new URL('../../../node_modules/@bizcity/platform/db/migrations/', import.meta.url));
const sqlOf = (dir: string, f: string) => readFileSync(path.join(dir, f), 'utf8').replace(/--[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
const tep = (dir: string) => readdirSync(dir).filter((f) => /^\d{4}_.*\.sql$/.test(f)).sort();
const runLast = (f: string, source: string) => ketoanLegacyHooks.runLast?.(f, source) ?? false;

type Ten = { bang: string; cot?: string; loi: string };
/** Bảng mới và cột (gắn với bảng) mà các tệp lõi áp sau tạo. */
function tenCuaLoiApSau(): Ten[] {
  const ten: Ten[] = [];
  for (const loi of tep(LOI).filter((x) => runLast(x, 'platform'))) {
    const s = sqlOf(LOI, loi);
    for (const m of s.matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:[a-z_]+\.)?"?([a-z_][a-z0-9_]*)/gi)) ten.push({ bang: m[1]!.toLowerCase(), loi });
    for (const m of s.matchAll(/ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?(?:[a-z_]+\.)?"?([a-z_][a-z0-9_]*)"?([^;]*)/gi))
      for (const c of m[2]!.matchAll(/ADD\s+COLUMN\s+(?:IF\s+NOT\s+EXISTS\s+)?"?([a-z_][a-z0-9_]*)/gi)) ten.push({ bang: m[1]!.toLowerCase(), cot: c[1]!.toLowerCase(), loi });
  }
  return ten;
}
const co = (s: string, w: string) => new RegExp(`\\b${w}\\b`).test(s);

describe('Thứ tự áp migration app so với lõi áp sau (FIX-0277)', () => {
  it('0277 áp sau lõi 0028 / 0029 (runLast cùng nhóm, theo số tệp)', () => {
    expect(runLast('0277_ma_vai_tro_nen_gach_duoi.sql', 'app')).toBe(true);
    expect(runLast('0028_platform_lan_gan_theo_gio.sql', 'platform')).toBe(true);
    expect(runLast('0029_platform_han_muc_lan_gan.sql', 'platform')).toBe(true);
    expect(['0277_ma_vai_tro_nen_gach_duoi.sql', '0028_platform_lan_gan_theo_gio.sql', '0029_platform_han_muc_lan_gan.sql'].sort((a, b) => a.localeCompare(b)))
      .toEqual(['0028_platform_lan_gan_theo_gio.sql', '0029_platform_han_muc_lan_gan.sql', '0277_ma_vai_tro_nen_gach_duoi.sql']);
  });

  it('mọi migration app dùng bảng / cột do lõi áp sau tạo đều được khai áp sau (APP_AFTER_CORE)', () => {
    const ten = tenCuaLoiApSau();
    expect(ten).toContainEqual({ bang: 'user_role_assignments', cot: 'valid_from_at', loi: '0028_platform_lan_gan_theo_gio.sql' });
    // Bảng app tự tạo rồi lõi "chạy" chỉ khai lại (CREATE TABLE IF NOT EXISTS) thì không tính là bảng mới của lõi.
    const bangApp = new Set(tep(APP).flatMap((f) => [...sqlOf(APP, f).matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:[a-z_]+\.)?"?([a-z_][a-z0-9_]*)/gi)].map((m) => m[1]!.toLowerCase())));
    const sai: string[] = [];
    for (const f of tep(APP).filter((x) => !runLast(x, 'app'))) {
      for (const cau of sqlOf(APP, f).toLowerCase().split(';')) {
        for (const t of ten) {
          const dung = t.cot ? co(cau, t.bang) && co(cau, t.cot) : !bangApp.has(t.bang) && co(cau, t.bang);
          if (dung) sai.push(`${f} dùng ${t.bang}${t.cot ? '.' + t.cot : ''} (lõi ${t.loi}, áp sau)`);
        }
      }
    }
    expect(sai, 'thêm tệp vào APP_AFTER_CORE ở packages/ketoan-legacy/src/migrate-hooks.ts').toEqual([]);
  });
});
