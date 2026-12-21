/**
 * PHASE-044 — thứ tự theo id trong SQL. `SELECT id::text … ORDER BY id` xếp theo cột kết quả kiểu chữ ("9" đứng trên "10"), nên bản mới nhất sai
 * mỗi khi id thêm chữ số. Phải ghi rõ bảng (`payroll_runs.id`) để xếp theo cột số.
 */
// [2026-12-21 11:20 AM khanhtd] PHASE-044 — sửa thứ tự theo id dạng chữ ở 7 câu đọc, test chặn tái phát (đóng góp)
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const API = fileURLToPath(new URL('../api/', import.meta.url));
/** Câu SQL xếp theo `id` trần mà có thể trả `id::text` (viết thẳng hoặc qua hằng cột …COLS). */
const bad = (sql: string) => /(?:^|[\s`,])id::text|COLS\}/.test(sql) && /ORDER BY(?:[^`]*,)?\s*id\b(?!\s*=)/.test(sql);

it('nhận ra câu sai, không báo câu đúng', () => {
  expect(bad('SELECT id::text, a FROM t ORDER BY a DESC, id DESC')).toBe(true);
  expect(bad('SELECT ${COLS} FROM t ORDER BY id')).toBe(true);
  expect(bad('SELECT id::text FROM t ORDER BY a, t.id DESC')).toBe(false);
  expect(bad('SELECT a FROM t ORDER BY a, id')).toBe(false);
});

it('không câu đọc nào của module xếp theo id dạng chữ', () => {
  const found = readdirSync(API).filter((f) => f.endsWith('.ts')).flatMap((f) => readFileSync(API + f, 'utf8').split(/(?=\bsql<)|(?=\bSELECT\b)/)
    .filter((q) => bad(q.split('.execute(')[0]!)).map((q) => `${f}: ${/ORDER BY[^`]*/.exec(q)![0]}`));
  expect(found).toEqual([]);
});
