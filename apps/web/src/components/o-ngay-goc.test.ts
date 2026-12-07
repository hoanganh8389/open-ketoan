// [2026-12-07 10:30 PM Võ Hoàng] O-NGAY — rào: không còn ô gốc type="date|time|datetime-local" ở apps/web/src và modules/*/web (đóng góp)
/**
 * Ô gốc của trình duyệt hiện ngày / giờ theo ngôn ngữ máy (mm/dd/yyyy, AM/PM). Toàn app dùng NgayInput / GioInput / NgayGioInput
 * (apps/web: '@/components/NgayInput'; module: '@bizcity/ui-kit'). Test này đỏ khi có ô gốc mới — chỉ NgayInput.tsx được nhắc tới.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const CHO_PHEP = new Set(['apps/web/src/components/NgayInput.tsx']);

function walk(d: string, out: string[] = []): string[] {
  for (const n of readdirSync(d)) {
    if (n === 'node_modules' || n === 'dist') continue;
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx?|jsx?)$/.test(n) && !/\.test\.[tj]sx?$/.test(n)) out.push(p);
  }
  return out;
}

function tepCanXet(): string[] {
  const mods = readdirSync(join(ROOT, 'modules')).map((m) => join(ROOT, 'modules', m, 'web')).filter((p) => { try { return statSync(p).isDirectory(); } catch { return false; } });
  return [join(ROOT, 'apps/web/src'), ...mods].flatMap((d) => walk(d));
}

/** type="date" · type='time' · type={'datetime-local'} · type={x ? 'date' : 'text'} · createElement('input', { type: 'date' }) */
const O_GOC = /\btype=(?:["'](?:date|time|datetime-local)["']|\{[^}]*["'](?:date|time|datetime-local)["'][^}]*\})|createElement\(\s*['"]input['"][^)]*type:\s*['"](?:date|time|datetime-local)['"]/;

describe('O-NGAY — rào ô gốc ngày / giờ', () => {
  it('mẫu rào bắt đúng các dạng viết', () => {
    for (const s of ['<input type="date" />', "<input type='time' />", "<input type={'datetime-local'} />", "<input type={a ? 'date' : 'text'} />",
      "createElement('input', { type: 'date' })"]) expect(O_GOC.test(s), s).toBe(true);
    for (const s of ['<input type="text" />', "{ key: 'docDate', type: 'date' }", '<NgayInput value={v} />', "type={o.type ?? 'text'}"]) expect(O_GOC.test(s), s).toBe(false);
  });

  it('không tệp nào ở apps/web/src, modules/*/web dùng ô gốc type="date|time|datetime-local"', () => {
    const tep = tepCanXet();
    expect(tep.length).toBeGreaterThan(100);
    const vi: string[] = [];
    for (const f of tep) {
      const rel = relative(ROOT, f).split('\\').join('/');
      if (CHO_PHEP.has(rel)) continue;
      readFileSync(f, 'utf8').split('\n').forEach((dong, i) => { if (O_GOC.test(dong)) vi.push(`${rel}:${i + 1}: ${dong.trim().slice(0, 120)}`); });
    }
    expect(vi, `Dùng NgayInput / GioInput / NgayGioInput thay ô gốc:\n${vi.join('\n')}`).toEqual([]);
  });
});
