// [2026-12-14 05:40 PM Võ Hoàng] PHASE-047 S047-14 — P2 cổng "token bz-* nối đủ, không đè màu app" (30-BANG-DIEM §3) thành test:
//   (1) mọi biến var(--x) mà CSS thành phần của @bizcity/web-shell đọc đều có ở CSS của app (cầu nối bz-cau-noi.css hoặc theme của app) —
//       lõi nâng bản thêm biến mới mà chưa nối thì đỏ, thay vì thành phần lõi vẽ thiếu màu / cỡ chữ;
//   (2) cầu nối không đặt bốn tên trùng nghĩa khác (--accent, --muted, --radius, --shadow) ở :root — đặt thì màu / bo góc của app bị đè (DOT-3E §2) (đóng góp)
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const day = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(day, '..');

/** Tìm `node_modules/@bizcity/web-shell/dist` từ thư mục này đi lên (worktree / gói gốc). */
function thuMucLoi(): string {
  for (let d = day; ; d = path.dirname(d)) {
    const p = path.join(d, 'node_modules', '@bizcity', 'web-shell', 'dist');
    if (fs.existsSync(p)) return p;
    if (path.dirname(d) === d) throw new Error('không thấy node_modules/@bizcity/web-shell/dist — chạy npm install');
  }
}

const boChuThich = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

function bienLoiDoc(): Set<string> {
  const dist = thuMucLoi();
  const out = new Set<string>();
  // CSS thành phần của lõi nằm trong chuỗi JS (ui-kit-css.js …); bỏ ui-kit-tokens.js vì app KHÔNG nạp TOKENS_CSS (UiKitStyles tokens={false}).
  for (const f of fs.readdirSync(dist)) {
    if (!f.endsWith('.js') || f === 'ui-kit-tokens.js') continue;
    for (const m of boChuThich(fs.readFileSync(path.join(dist, f), 'utf8')).matchAll(/var\((--[a-z0-9-]+)/g)) out.add(m[1]!);
  }
  return out;
}

function bienAppCo(): Set<string> {
  const out = new Set<string>();
  const di = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) di(p);
      else if (e.name.endsWith('.css')) for (const m of boChuThich(fs.readFileSync(p, 'utf8')).matchAll(/(--[a-z0-9-]+)\s*:/g)) out.add(m[1]!);
    }
  };
  di(SRC);
  return out;
}

describe('cầu nối token lõi ↔ app (bz-cau-noi.css)', () => {
  it('mọi biến CSS thành phần lõi đọc đều có giá trị ở CSS của app', () => {
    const loi = bienLoiDoc();
    expect(loi.size).toBeGreaterThan(20); // chốt chống "đọc nhầm thư mục rỗng ⇒ đạt giả"
    const co = bienAppCo();
    const thieu = [...loi].filter((v) => !co.has(v)).sort();
    expect(thieu, `lõi đọc mà app chưa nối — thêm vào apps/web/src/styles/bz-cau-noi.css: ${thieu.join(' ')}`).toEqual([]);
  });

  it('không đặt bốn tên trùng nghĩa khác ở :root (đè màu / bo góc của app)', () => {
    const css = boChuThich(fs.readFileSync(path.join(day, 'bz-cau-noi.css'), 'utf8'));
    const root = css.match(/:root\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(root.length).toBeGreaterThan(0);
    for (const ten of ['--accent', '--muted', '--radius', '--shadow']) {
      expect(new RegExp(`(^|[\\s;])${ten}\\s*:`).test(root), `${ten} không được đặt ở :root của cầu nối`).toBe(false);
    }
  });

  it('--accent / --muted kiểu lõi chỉ đặt trong phần tử lõi (lớp bz-*)', () => {
    const css = boChuThich(fs.readFileSync(path.join(day, 'bz-cau-noi.css'), 'utf8'));
    const khoi = css.match(/:where\(\[class\^='bz-'\][^{]*\{([^}]*)\}/)?.[1] ?? '';
    expect(khoi).toMatch(/--accent\s*:/);
    expect(khoi).toMatch(/--muted\s*:/);
  });
});
