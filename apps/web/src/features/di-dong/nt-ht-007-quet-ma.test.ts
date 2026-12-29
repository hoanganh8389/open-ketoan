// [2026-12-24 11:05 AM kiennt] NT-HT-007 — GĐ3: bộ đọc mã vạch tự viết — EAN-13 / EAN-8 / Code 128, chiều ngược, vạch không đều, số kiểm sai (đóng góp)
import { describe, expect, it } from 'vitest';
import { C128, C128_DUNG, docAnh, docDong, docDoRong, dongTuVach, soKiemEan, vachCode128B, vachEan13 } from './maQuet';
import { boQuetLienTuc } from './QuetCamera';

const EAN_L = [[3, 2, 1, 1], [2, 2, 2, 1], [2, 1, 2, 2], [1, 4, 1, 1], [1, 1, 3, 2], [1, 2, 3, 1], [1, 1, 1, 4], [1, 3, 1, 2], [1, 2, 1, 3], [3, 1, 1, 2]];
const vachEan8 = (ma: string) => [1, 1, 1, ...[...ma.slice(0, 4)].flatMap((c) => EAN_L[Number(c)]!), 1, 1, 1, 1, 1, ...[...ma.slice(4)].flatMap((c) => EAN_L[Number(c)]!), 1, 1, 1];
/** Dải sáng có vạch rộng không đều (mỗi ô px điểm, làm tròn) như ảnh camera. */
const dongLech = (r: number[], px: number) => {
  const out: number[] = new Array(40).fill(235);
  let x = 0;
  r.forEach((w, k) => { const den = Math.round((x + w) * px) - Math.round(x * px); x += w; for (let j = 0; j < den; j++) out.push(k % 2 === 0 ? 35 + (j % 3) * 5 : 225 - (j % 2) * 10); });
  return out.concat(new Array(40).fill(235));
};

describe('NT-HT-007 GĐ3 — đọc mã vạch: bảng mã', () => {
  it('Code 128: 106 mẫu, mỗi mẫu 11 ô, không trùng; vạch dừng 13 ô', () => {
    expect(C128).toHaveLength(106);
    for (const w of C128) expect(w.reduce((a, b) => a + b, 0)).toBe(11);
    expect(new Set(C128.map((w) => w.join(''))).size).toBe(106);
    expect(C128_DUNG.reduce((a, b) => a + b, 0)).toBe(13);
  });

  it('số kiểm EAN', () => {
    expect(soKiemEan('400638133393')).toBe(1);
    expect(soKiemEan('9638507')).toBe(4);
    expect(soKiemEan('893467312345')).toBe(7);
  });
});

describe('NT-HT-007 GĐ3 — đọc mã vạch: EAN', () => {
  it('EAN-13 đọc đúng, cả khi mã nằm ngược', () => {
    for (const ma of ['4006381333931', '8934673123457', '0012345678905']) {
      expect(docDong(dongTuVach(vachEan13(ma)))).toEqual({ ma, loai: 'ean_13' });
      expect(docDong(dongTuVach(vachEan13(ma)).reverse())).toEqual({ ma, loai: 'ean_13' });
    }
  });

  it('EAN-13 vạch rộng không đều (ô 2,3 điểm, nhiễu sáng) vẫn đọc', () => {
    expect(docDong(dongLech(vachEan13('8934673123457'), 2.3))?.ma).toBe('8934673123457');
    expect(docDong(dongLech(vachEan13('8934673123457'), 3.7))?.ma).toBe('8934673123457');
  });

  it('EAN-13 sai số kiểm ⇒ không nhận', () => {
    expect(docDoRong(vachEan13('8934673123451'))).toBeNull();
  });

  it('EAN-8', () => {
    expect(docDong(dongTuVach(vachEan8('96385074')))).toEqual({ ma: '96385074', loai: 'ean_8' });
    expect(docDoRong(vachEan8('96385075'))).toBeNull();
  });
});

describe('NT-HT-007 GĐ3 — đọc mã vạch: Code 128 và ảnh', () => {
  it('Code 128 bộ B: mã hàng có chữ, gạch ngang; cả chiều ngược', () => {
    for (const ma of ['TN-KM01', '110011001', 'OCK-001']) {
      expect(docDong(dongTuVach(vachCode128B(ma)))).toEqual({ ma, loai: 'code_128' });
      expect(docDong(dongTuVach(vachCode128B(ma)).reverse())?.ma).toBe(ma);
    }
  });

  it('Code 128 sai số kiểm ⇒ không nhận', () => {
    const r = vachCode128B('ABC');
    const sai = [...r.slice(0, -13), ...C128[(C128.findIndex((w, k) => k < 103 && w.join('') === r.slice(-13, -7).join('')) + 1) % 103]!, ...C128_DUNG];
    expect(docDoRong(sai)).toBeNull();
  });

  it('khung ảnh RGBA: mã nằm lệch dưới giữa ảnh vẫn đọc; ảnh trắng ⇒ null', () => {
    const dong = dongTuVach(vachEan13('4006381333931'), 2);
    const rong = dong.length;
    const cao = 60;
    const anh = new Uint8ClampedArray(rong * cao * 4).fill(240);
    for (let y = 36; y < 48; y++) for (let x = 0; x < rong; x++) { const k = (y * rong + x) * 4; anh[k] = anh[k + 1] = anh[k + 2] = dong[x]!; anh[k + 3] = 255; }
    expect(docAnh(anh, rong, cao)?.ma).toBe('4006381333931');
    expect(docAnh(new Uint8ClampedArray(rong * cao * 4).fill(240), rong, cao)).toBeNull();
  });
});

// [2026-12-24 02:53 PM kiennt] NT-HT-007 — quét liên tục: giữ nguyên một mã trong khung không cộng mãi (đóng góp)
describe('NT-HT-007 — quét liên tục', () => {
  it('nhận sau 2 lần đọc giống nhau; mã còn trong khung không nhận lại; đưa ra rồi đưa vào mới nhận tiếp', () => {
    const q = boQuetLienTuc(1000);
    expect([q('A', 0), q('A', 150), q('A', 300), q('A', 1200), q('A', 2000)]).toEqual([null, 'A', null, null, null]);
    expect([q(null, 2600), q('A', 3200), q('A', 3350)]).toEqual([null, 'A', null]);
  });
  it('hai mã cùng trong khung: mỗi mã một lần, không thay nhau cộng', () => {
    const q = boQuetLienTuc(1000);
    const ra = ['A', 'A', 'B', 'B', 'A', 'A', 'B', 'B', 'A', 'A'].map((m, i) => q(m, i * 150)).filter(Boolean);
    expect(ra).toEqual(['A', 'B']);
  });
});
