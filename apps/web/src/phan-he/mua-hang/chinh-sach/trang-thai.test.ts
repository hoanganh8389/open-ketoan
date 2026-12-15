// [2026-12-14 11:17 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-19: so kết quả mã + bảng chữ với cách tính bằng chữ trước khi sửa
import { describe, expect, it } from 'vitest';
import { CAC_TRANG_THAI, TEN_AP_RIENG, TEN_CONG_DON, TEN_TRANG_THAI, badgeTrangThai, mucCo, trangThaiCs, trangThaiGon } from './trang-thai';

type P = { isActive: boolean; validFrom: string; validTo?: string };
const now = '2026-12-14';
const NGAY = [undefined, '', '2026-12-13', now, '2026-12-15'];
const MAU = [true, false].flatMap((isActive) => NGAY.flatMap((validFrom) => NGAY.map((validTo) => ({ isActive, validFrom, validTo }) as P)));
// Bản trước khi sửa, chép nguyên từ ChinhSachPage / ChiTietChinhSachPage và PolicyBlock / BaoCaoHopDong.
const cu = (p: P) => (!p.isActive ? 'Tắt' : p.validTo && p.validTo < now ? 'Hết hiệu lực' : p.validFrom && p.validFrom > now ? 'Chưa tới hiệu lực' : 'Đang áp dụng');
const cuGon = (p: P) => (!p.isActive ? 'Tắt' : p.validTo && p.validTo < now ? 'Hết hiệu lực' : 'Đang áp dụng');
const cuBadge = (s: string) => (s === 'Đang áp dụng' ? 'badge-ok' : s === 'Hết hiệu lực' ? 'badge-warn' : 'badge-gray');
const cuCo = (n: number, rows: number, all: string, none: string) => (!rows ? '' : n === rows ? all : !n ? none : 'Theo dòng');

describe('trạng thái chính sách mua', () => {
  it('chữ hiện ra và màu nhãn giống hệt trước, ở mọi tổ hợp ngày', () => {
    for (const p of MAU) {
      const s = trangThaiCs(p, now);
      expect(TEN_TRANG_THAI[s], JSON.stringify(p)).toBe(cu(p));
      expect(badgeTrangThai(s)).toBe(cuBadge(cu(p)));
      expect(TEN_TRANG_THAI[trangThaiGon(p, now)], JSON.stringify(p)).toBe(cuGon(p));
    }
  });
  it('ô lọc đủ bốn trạng thái, đúng thứ tự cũ', () => {
    expect(CAC_TRANG_THAI.map((s) => TEN_TRANG_THAI[s])).toEqual(['Đang áp dụng', 'Hết hiệu lực', 'Chưa tới hiệu lực', 'Tắt']);
  });
  it('áp riêng / cộng dồn: chữ giống hệt trước', () => {
    for (const [n, rows] of [[0, 0], [0, 3], [1, 3], [3, 3]] as const) {
      expect(TEN_AP_RIENG[mucCo(n, rows)]).toBe(cuCo(n, rows, 'Áp riêng', 'Áp đồng thời'));
      expect(TEN_CONG_DON[mucCo(n, rows)]).toBe(cuCo(n, rows, 'Cộng dồn', 'Một lần'));
    }
  });
});
