// [2026-12-29 11:40 AM Johnny Chu - Chu Hoàng Anh] S047-48 — luật hộp thoại / ô nhập trên lớp bz-* của form-kit lõi nằm ở MỘT chỗ (cuối theme.css):
//   bản chép form-kit-bz.css (đợt 3, khi theme.css bị khoá) đã gộp vào; CSS dựng ra trước / sau gộp giống hệt từng byte (PR S047-48)
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const p = (f: string) => fileURLToPath(new URL(f, import.meta.url));

describe('S047-48 CSS form-kit một tệp', () => {
  it('không còn bản chép form-kit-bz.css, main.tsx không nạp nó', () => {
    expect(existsSync(p('./form-kit-bz.css'))).toBe(false);
    expect(readFileSync(p('../main.tsx'), 'utf8')).not.toMatch(/import\s+['"][^'"]*form-kit-bz\.css['"]/);
  });

  it('luật trên lớp bz-* nằm ở cuối theme.css, sau mọi luật cũ (thứ tự áp như khi nạp sau theme.css)', () => {
    const css = readFileSync(p('./theme.css'), 'utf8');
    const dau = css.indexOf('.bz-field.bz-field { display: flex; flex-direction: column; gap: 4px; }');
    expect(dau).toBeGreaterThan(0);
    expect(css.indexOf('.gon-fly-qt .gon-fly-sec .gon-fly-item')).toBeLessThan(dau);
    expect(css.lastIndexOf('body div.bz-field.bz-field :where(.input[readonly], .select:disabled, select.input:disabled)')).toBeGreaterThan(dau);
  });
});
