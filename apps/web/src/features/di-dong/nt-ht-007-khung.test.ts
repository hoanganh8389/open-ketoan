// [2026-12-24 11:30 AM kiennt] NT-HT-007 — GĐ1: khoá ô trang chủ theo quyền (sổ màn), cách lưu đệm của service worker, manifest, chữ vi / en (đóng góp)
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { CHU, O_TRANG_CHU, duongDanMayTinh, maManGoc, oDuocThay, quyenCua } from './khung';
import { laIos } from './caiApp';

const PUBLIC_M = path.resolve(__dirname, '../../../public/m');
const coQuyen = (...ds: string[]) => (p: string) => ds.includes(p);

describe('NT-HT-007 — ô trang chủ /m theo quyền của màn máy tính gốc', () => {
  it('mỗi ô trỏ về màn và nút có khai trong sổ màn (src/screens)', () => {
    for (const o of O_TRANG_CHU) for (const c of o.can) expect(quyenCua(c.man, c.nut), `${o.ma}: ${c.man}.${c.nut}`).toBeTruthy();
  });

  it('không có quyền nào ⇒ không ô nào', () => {
    expect(oDuocThay(coQuyen())).toEqual([]);
  });

  it('chỉ có quyền nhận chuyển kho ⇒ chỉ ô Điều chuyển', () => {
    expect(oDuocThay(coQuyen(quyenCua('kho.chuyen-kho', 'receive')!)).map((o) => o.ma)).toEqual(['dieu-chuyen']);
  });

  it('có quyền xem bảng giá nhưng không sửa giá ⇒ không có ô Giá bán (lệch chuẩn #1)', () => {
    const xem = quyenCua('he-thong.bang-gia', 'read')!;
    expect(oDuocThay(coQuyen(xem)).map((o) => o.ma)).not.toContain('gia-ban');
    expect(oDuocThay(coQuyen(xem, quyenCua('he-thong.bang-gia', 'update')!)).map((o) => o.ma)).toContain('gia-ban');
  });

  it('chỉ xem tồn nhiều kho (ACC83N) vẫn có ô Xem tồn, mở đúng màn ACC83N', () => {
    const q = quyenCua('ke-toan.cn-bao-cao-ton-nhieu-kho', 'read')!;
    const o = oDuocThay(coQuyen(q));
    expect(o.map((x) => x.ma)).toEqual(['xem-ton']);
    expect(duongDanMayTinh(o[0]!, coQuyen(q))).toBe('/bao-cao/ton-nhieu-kho');
  });

  it('thứ tự ô theo thiết kế: Nhập mua, Tồn kho, Điều chuyển, Giá bán, Khuyến mại, Kiểm kê; mỗi ô có mã màn gốc', () => {
    expect(O_TRANG_CHU.map((o) => o.ma)).toEqual(['nhap-mua', 'xem-ton', 'dieu-chuyen', 'gia-ban', 'ctkm', 'kiem-ke']);
    expect(O_TRANG_CHU.map(maManGoc)).toEqual(['MH11', 'ACC83', 'KHO01', 'DM14', 'BH18', 'KK03']);
  });

  it('chỉ có quyền đếm ⇒ chỉ ô Kiểm kê; quyền xem nhiệm vụ kiểm kê (kế toán) thì không có ô', () => {
    expect(oDuocThay(coQuyen(quyenCua('kiem-ke-ksnb.dem', 'create')!)).map((o) => o.ma)).toEqual(['kiem-ke']);
    expect(oDuocThay(coQuyen(quyenCua('kiem-ke-ksnb.ke-hoach', 'read')!))).toEqual([]);
  });

  it('người chỉ duyệt phiếu nhập cũng thấy ô Nhập mua để ghi sổ', () => {
    expect(oDuocThay(coQuyen(quyenCua('mua-hang.chung-tu', 'approve')!)).map((o) => o.ma)).toContain('nhap-mua');
  });
});

describe('NT-HT-007 — service worker chỉ lưu đệm vỏ giao diện, không lưu số liệu', () => {
  const ctx: Record<string, unknown> = { URL };
  runInNewContext(readFileSync(path.join(PUBLIC_M, 'sw.js'), 'utf8'), ctx);
  const cach = ctx.cachXuLy as (url: string, method: string, mode: string, origin: string) => string;
  const O = 'https://ketoan.example.vn';

  it('mọi /api/ đều bỏ qua (cả GET, cả khi mở trang)', () => {
    expect(cach(`${O}/api/v1/inventory/stock-movement?search=110011001`, 'GET', 'cors', O)).toBe('bo-qua');
    expect(cach(`${O}/api/v1/auth/me`, 'GET', 'navigate', O)).toBe('bo-qua');
    expect(cach(`${O}/api/v1/catalog/price-lists/BG/prices`, 'PUT', 'cors', O)).toBe('bo-qua');
  });

  it('mở trang /m: mạng trước, mất mạng trả vỏ; trang máy tính không đụng', () => {
    expect(cach(`${O}/m`, 'GET', 'navigate', O)).toBe('trang');
    expect(cach(`${O}/m/chi-nhanh`, 'GET', 'navigate', O)).toBe('trang');
    expect(cach(`${O}/mua-hang/tong-hop`, 'GET', 'navigate', O)).toBe('bo-qua');
    expect(cach(`${O}/mx`, 'GET', 'navigate', O)).toBe('bo-qua');
  });

  it('tệp băm, biểu tượng, manifest: lưu đệm; tên miền khác: bỏ qua', () => {
    expect(cach(`${O}/assets/index-abc123.js`, 'GET', 'script', O)).toBe('tep');
    expect(cach(`${O}/m/icon-192.png`, 'GET', 'no-cors', O)).toBe('tep');
    expect(cach(`${O}/m/manifest.webmanifest`, 'GET', 'cors', O)).toBe('tep');
    expect(cach('https://fonts.googleapis.com/css2?family=Inter', 'GET', 'no-cors', O)).toBe('bo-qua');
    expect(cach(`${O}/favicon.svg`, 'GET', 'no-cors', O)).toBe('bo-qua');
  });
});

describe('NT-HT-007 — manifest cài app', () => {
  const m = JSON.parse(readFileSync(path.join(PUBLIC_M, 'manifest.webmanifest'), 'utf8')) as Record<string, unknown> & { icons: { src: string; sizes: string; purpose: string }[] };
  it('phạm vi và trang mở là /m/, hiện như app', () => {
    expect(m.scope).toBe('/m/');
    expect(m.start_url).toBe('/m/');
    expect(m.display).toBe('standalone');
  });
  it('có biểu tượng 192 và 512 (điều kiện cài trên Android), tệp có thật', () => {
    for (const s of ['192x192', '512x512']) expect(m.icons.some((i) => i.sizes === s)).toBe(true);
    for (const i of m.icons) expect(() => readFileSync(path.join(PUBLIC_M, path.basename(i.src)))).not.toThrow();
  });
});

describe('NT-HT-007 — chữ vùng didong', () => {
  it('bản en có đúng bộ khoá và tham số của bản vi', () => {
    expect(Object.keys(CHU.en).sort()).toEqual(Object.keys(CHU.vi).sort());
    for (const [k, v] of Object.entries(CHU.vi)) {
      const ts = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
      expect(ts(CHU.en[k as keyof typeof CHU.en]), k).toEqual(ts(v));
    }
  });
  it('ô trang chủ dùng khoá có trong bộ chữ', () => {
    for (const o of O_TRANG_CHU) {
      expect(CHU.vi).toHaveProperty([o.ten]);
    }
  });
  it('nhận ra iPhone để hướng dẫn thêm vào màn hình chính', () => {
    expect(laIos('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe(true);
    expect(laIos('Mozilla/5.0 (Linux; Android 14; SM-A156E)')).toBe(false);
  });
});
