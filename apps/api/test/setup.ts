import '../src/ketoan-legacy-nap.js'; // đổi nguồn lõi 0.7 — nạp trước mọi import khác
/**
 * Chạy trước mọi tệp test (vitest setupFiles). Sau khi tệp xong: sổ của các đơn vị tệp đó tạo phải giữ bất biến
 * (PHASES 2.2, R-QG-5) — test nào làm lệch sổ thì cả tệp đỏ, kể cả khi từng phép thử đều xanh.
 */
import { afterAll, beforeEach, expect } from 'vitest';
import { assertLedgerInvariants } from './helpers.js';

// [2026-12-24 06:13 PM Johnny Chu - Chu Hoàng Anh] SB-SINH-DUNG-5 — G8 (kiểm toán ERP10K §4.3): test mang mã ca nghiệm thu (UATn, Ln-Cn) phải có ít nhất một lệnh kiểm;
// không có thì test đỏ (ca ĐỎ trên scoreboard), không còn xanh suông. Mã ca có thể ở tên test hoặc tên describe bao ngoài.
const MA_CA = /(^|[^\w-])(UAT\d+|L\d-C\d+)(?![\w-])/;
beforeEach((ctx) => {
  const ten: string[] = [];
  for (let t: { name: string; suite?: unknown } | undefined = ctx.task; t; t = t.suite as typeof t) ten.push(t.name);
  if (MA_CA.test(ten.join(' '))) expect.hasAssertions();
});

afterAll(async () => {
  await assertLedgerInvariants();
});
