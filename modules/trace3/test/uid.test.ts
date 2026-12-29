// [2026-12-27 07:54 PM khanhtd] NGHIEM-THU — NT-KHO-019: test luật thuần của VnUid (đóng góp)
import { describe, expect, it } from 'vitest';
import { ALPHABET, CODE_LENGTH, maxUids, newCode, newCodes, normalizeCode, untagged, validCode } from '../api/domain/uid.js';

describe('NT-KHO-019 — mã VnUid', () => {
  it('mã sinh ra đúng khuôn, khác nhau, chỉ chữ in hoa và số', () => {
    const ds = newCodes(2000);
    expect(new Set(ds).size).toBe(2000);
    for (const c of ds) { expect(c).toMatch(/^T3[0-9A-Z]+$/); expect(c).toHaveLength(CODE_LENGTH); expect(validCode(c)).toBe(true); }
  });
  it('bảng chữ không có nguyên âm, D, W nên bộ gõ tiếng Việt không đổi mã', () => { expect(ALPHABET).not.toMatch(/[AEIOUYDWL]/); });
  it('gõ sai một ký tự bất kỳ thì phát hiện', () => {
    const c = newCode((n) => 5 % n);
    for (let i = 2; i < c.length; i++) for (const x of ALPHABET) if (x !== c[i]) expect(validCode(c.slice(0, i) + x + c.slice(i + 1)), `${i}${x}`).toBe(false);
  });
  it('nhận mã có khoảng trắng, gạch, chữ thường', () => { const c = newCode(); expect(normalizeCode(` ${c.slice(0, 4).toLowerCase()}-${c.slice(4)}\n`)).toBe(c); });
});

describe('NT-KHO-019 — số VnUid tối đa (mục 4–5 của phiếu)', () => {
  it('lô 240 hộp, thùng 24: tối đa 10; đã có 8 thùng thì còn 48 hộp = 2 thùng', () => {
    expect(maxUids(untagged({ stock: 240, tagged: 0, lot: { stock: 240, tagged: 0 } }), 24)).toBe(10);
    const con = untagged({ stock: 240, tagged: 192, lot: { stock: 240, tagged: 192 } });
    expect(con).toBe(48);
    expect(maxUids(con, 24)).toBe(2);
  });
  it('VnUid không gắn lô vẫn tính vào tổng của mặt hàng', () => { expect(untagged({ stock: 240, tagged: 200, lot: { stock: 240, tagged: 0 } })).toBe(40); });
  it('theo đợt nhập: không vượt lượng của phiếu', () => { expect(untagged({ stock: 240, tagged: 0, receipt: { qty: 48, tagged: 24 } })).toBe(24); });
  it('đã xuất quá thì 0, không âm', () => { expect(untagged({ stock: 10, tagged: 24 })).toBe(0); expect(maxUids(-5, 24)).toBe(0); });
  it('số lẻ 4 chữ số không lệch vì số thực', () => { expect(maxUids(0.3, 0.1)).toBe(3); expect(untagged({ stock: 0.3, tagged: 0.1 })).toBe(0.2); });
});
