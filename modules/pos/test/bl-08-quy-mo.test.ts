// [2026-12-21 06:20 PM Johnny Chu - Chu Hoàng Anh] ERP-10000 lát E (một phần) — độ đúng của BL-08 ở 10 / 100 / 1.000 / 10.000 cửa hàng, hạt giống cố định. Dữ liệu giả.
/**
 * Chỉ đo HÀM THUẦN `dataCompleteness` (không CSDL, không HTTP, không đồng bộ): kết quả đếm phải khớp con số mà bộ sinh dữ liệu biết trước, ở mọi quy mô.
 * Thời gian chỉ được GHI RA (console) và chặn ở một ngưỡng rất rộng để bắt hồi quy bậc hai; đó KHÔNG phải số đo p95 của hệ thống và KHÔNG phải cam kết.
 * Chưa đo ở đây: đọc CSDL, đồng bộ trễ, quyền theo cây, bill/giây, cô lập giữa vùng — xem docs/dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-UAT.md và ERP-10000 §6.
 */
import { describe, expect, it } from 'vitest';
import { dataCompleteness, type CompletenessShift, type CompletenessStore } from '../api/domain/data-completeness.js';

const D = '2026-12-20';
/** mulberry32: dãy giả ngẫu nhiên tái tạo được từ hạt giống. */
function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function build(n: number, seed: number) {
  const r = rng(seed);
  const stores: CompletenessStore[] = [];
  const shifts: CompletenessShift[] = [];
  let expected = 0, sent = 0, revenue = 0;
  const missing: string[] = [];
  for (let i = 0; i < n; i++) {
    const code = `CH${String(i).padStart(6, '0')}`;
    const kind = r();
    const isActive = kind >= 0.03; // 3% đơn vị đã ngừng
    stores.push({ code, name: code, isActive });
    const sells = r() >= 0.02; // 2% không bán (kho/văn phòng): không mở ca nào
    if (!sells) continue;
    // ca hôm qua: đưa cửa hàng vào tập phải gửi
    shifts.push({ shiftId: `${code}-Y`, branchCode: code, status: 'closed', openedAt: '2026-12-19T01:00:00.000Z', closedAt: '2026-12-19T14:00:00.000Z', total: 1 });
    const sendToday = r() >= 0.05; // 5% chưa gửi hôm nay
    let total = 0;
    if (sendToday) {
      const k = 1 + Math.floor(r() * 3); // 1–3 ca đã chốt
      for (let s = 0; s < k; s++) { const t = 100_000 * (1 + Math.floor(r() * 50)); total += t; shifts.push({ shiftId: `${code}-${s}`, branchCode: code, status: 'closed', openedAt: `${D}T0${s + 1}:00:00.000Z`, closedAt: `${D}T14:00:00.000Z`, total: t }); }
    } else if (r() < 0.5) {
      shifts.push({ shiftId: `${code}-O`, branchCode: code, status: 'open', openedAt: `${D}T01:00:00.000Z`, closedAt: null, total: null }); // ca đang mở không tính là đã gửi
    }
    if (!isActive) continue;
    expected++;
    if (sendToday) { sent++; revenue += total; } else missing.push(code);
  }
  return { stores, shifts, expected, sent, revenue, missing: missing.sort() };
}

describe('BL-08 — độ đúng theo quy mô (hạt giống cố định)', () => {
  for (const n of [10, 100, 1_000, 10_000]) {
    it(`${n.toLocaleString('vi-VN')} cửa hàng: số phải gửi / đã gửi / thiếu / doanh thu khớp bộ sinh dữ liệu`, () => {
      const g = build(n, 20261220 + n);
      const t0 = performance.now();
      const r = dataCompleteness({ date: D, stores: g.stores, shifts: g.shifts });
      const ms = performance.now() - t0;
      // eslint-disable-next-line no-console
      console.log(`[BL-08 quy mô] n=${n} ca=${g.shifts.length} → ${ms.toFixed(1)} ms (chỉ hàm thuần, không phải p95 hệ thống)`);
      expect(r.expected).toBe(g.expected);
      expect(r.sent).toBe(g.sent);
      expect(r.missingCount).toBe(g.missing.length);
      expect(r.missing.map((m) => m.code).sort()).toEqual(g.missing);
      expect(r.revenue).toBe(g.revenue);
      expect(r.sent + r.missingCount).toBe(r.expected);
      expect(ms).toBeLessThan(10_000); // ngưỡng rất rộng: chỉ để bắt hồi quy bậc hai, không phải mục tiêu
    });
  }

  it('chạy lại cùng đầu vào hai lần cho cùng kết quả (không nhân số)', () => {
    const g = build(1_000, 7);
    const a = dataCompleteness({ date: D, stores: g.stores, shifts: g.shifts });
    const b = dataCompleteness({ date: D, stores: g.stores, shifts: g.shifts });
    expect(b).toEqual(a);
  });

  it('thứ tự ca đầu vào bị đảo không đổi kết quả', () => {
    const g = build(1_000, 11);
    const a = dataCompleteness({ date: D, stores: g.stores, shifts: g.shifts });
    const b = dataCompleteness({ date: D, stores: g.stores, shifts: [...g.shifts].reverse() });
    expect(b).toEqual(a);
  });
});
