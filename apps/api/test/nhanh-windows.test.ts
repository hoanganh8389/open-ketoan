// [2026-12-21 10:12 PM Johnny Chu - Chu Hoàng Anh] TEST-NHANH — cách gộp gói tin không làm sai dữ liệu, và thật sự nhanh trên Windows
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

describe('gộp gói tin tới CSDL test', () => {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  beforeAll(() => c.connect());
  afterAll(() => c.end());

  it('dữ liệu lớn, nhiều truy vấn nối tiếp và lỗi giữa chừng vẫn đúng', async () => {
    const big = 'Ký ức '.repeat(200_000);
    expect((await c.query('select $1::text as t, length($1::text) as n', [big])).rows[0]).toEqual({ t: big, n: big.length });
    const many = await Promise.all(Array.from({ length: 200 }, (_, i) => c.query('select $1::int as i', [i])));
    expect(many.map((r) => r.rows[0].i)).toEqual(Array.from({ length: 200 }, (_, i) => i));
    await expect(c.query('select $1::int / 0', [1])).rejects.toThrow(/division by zero/);
    expect((await c.query('select $1::int as i', [7])).rows[0].i).toBe(7);
  });

  it.runIf(process.platform === 'win32' && process.env.TEST_GOP_GOI !== '0')('Windows: truy vấn có tham số không còn trễ ~40 ms (trung vị 40 lần dưới 20 ms)', async () => {
    const ms: number[] = [];
    for (let i = 0; i < 40; i++) { const t = performance.now(); await c.query('select $1::int', [i]); ms.push(performance.now() - t); }
    expect(ms.sort((a, b) => a - b)[20]).toBeLessThan(20);
  });
});
