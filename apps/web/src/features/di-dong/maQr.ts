// [2026-12-24 01:30 PM kiennt] NT-HT-007 — GĐ1: tạo mã QR cho đường dẫn cài app (kiểu byte, mức sửa lỗi M, phiên bản 1–6) — không thêm thư viện (đóng góp)
/**
 * Mã QR theo ISO/IEC 18004, đủ cho đường dẫn ngắn (≤ 106 byte UTF-8). Hàm thuần, không I/O.
 *   const m = taoMaQr('https://ketoan.example.vn/m/cai-dat?dv=otchuong');  // boolean[][] (true = ô đen), null nếu quá dài
 * Chỉ mức M, phiên bản 1–6 (không cần khối thông tin phiên bản ≥ 7). Mặt nạ chọn theo điểm phạt chuẩn N1–N4.
 */

/** Mức M: [số từ mã sửa lỗi mỗi khối, số khối, số từ mã dữ liệu mỗi khối] theo phiên bản 1–6. */
const KHOI_M: Record<number, [number, number, number]> = {
  1: [10, 1, 16], 2: [16, 1, 28], 3: [26, 1, 44], 4: [18, 2, 32], 5: [24, 2, 43], 6: [16, 4, 27],
};
/** Tâm mẫu căn chỉnh theo phiên bản. */
const CAN_CHINH: Record<number, number[]> = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34] };

// Trường GF(256), đa thức 0x11d.
const EXP = new Array<number>(512);
const LOG = new Array<number>(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]!;
})();
const nhan = (a: number, b: number) => (a === 0 || b === 0 ? 0 : EXP[LOG[a]! + LOG[b]!]!);

/** Đa thức sinh bậc n (hệ số từ bậc cao xuống, bỏ hệ số đầu = 1). */
function daThucSinh(n: number): number[] {
  let g = [1];
  for (let i = 0; i < n; i++) {
    const r = new Array<number>(g.length + 1).fill(0);
    for (let j = 0; j < g.length; j++) { r[j] = r[j]! ^ g[j]!; r[j + 1] = r[j + 1]! ^ nhan(g[j]!, EXP[i]!); }
    g = r;
  }
  return g.slice(1);
}

/** Từ mã sửa lỗi Reed–Solomon của một khối dữ liệu. */
export function suaLoi(duLieu: number[], n: number): number[] {
  const g = daThucSinh(n);
  const r = new Array<number>(n).fill(0);
  for (const b of duLieu) {
    const f = b ^ r.shift()!;
    r.push(0);
    for (let i = 0; i < n; i++) r[i] = r[i]! ^ nhan(g[i]!, f);
  }
  return r;
}

/** Chuỗi bit dữ liệu (kiểu byte) đã đệm đủ số từ mã của phiên bản. */
function maHoa(bytes: Uint8Array, soTuMa: number): number[] {
  const bit: number[] = [];
  const them = (v: number, n: number) => { for (let i = n - 1; i >= 0; i--) bit.push((v >>> i) & 1); };
  them(0b0100, 4);
  them(bytes.length, 8);
  for (const b of bytes) them(b, 8);
  const tong = soTuMa * 8;
  them(0, Math.min(4, tong - bit.length));
  while (bit.length % 8) bit.push(0);
  const ra: number[] = [];
  for (let i = 0; i < bit.length; i += 8) ra.push(parseInt(bit.slice(i, i + 8).join(''), 2));
  for (let k = 0; ra.length < soTuMa; k++) ra.push(k % 2 ? 0x11 : 0xec);
  return ra;
}

/** Xen kẽ từ mã dữ liệu và sửa lỗi của các khối. */
function xenKe(duLieu: number[], v: number): number[] {
  const [ec, soKhoi, moiKhoi] = KHOI_M[v]!;
  const khoi: number[][] = [];
  for (let i = 0; i < soKhoi; i++) khoi.push(duLieu.slice(i * moiKhoi, (i + 1) * moiKhoi));
  const sua = khoi.map((k) => suaLoi(k, ec));
  const ra: number[] = [];
  for (let i = 0; i < moiKhoi; i++) for (const k of khoi) ra.push(k[i]!);
  for (let i = 0; i < ec; i++) for (const s of sua) ra.push(s[i]!);
  return ra;
}

type Luoi = (boolean | null)[][];

function dungKhung(v: number): { o: Luoi; codinh: boolean[][] } {
  const n = 17 + 4 * v;
  const o: Luoi = Array.from({ length: n }, () => new Array<boolean | null>(n).fill(null));
  const codinh = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
  const dat = (r: number, c: number, den: boolean) => { if (r < 0 || c < 0 || r >= n || c >= n) return; o[r]![c] = den; codinh[r]![c] = true; };
  // Mẫu định vị + viền trắng.
  for (const [r0, c0] of [[0, 0], [0, n - 7], [n - 7, 0]] as const) {
    for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
      const trong = r >= 0 && r <= 6 && c >= 0 && c <= 6;
      const den = trong && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
      dat(r0 + r, c0 + c, den);
    }
  }
  // Đường nhịp.
  for (let i = 8; i < n - 8; i++) { dat(6, i, i % 2 === 0); dat(i, 6, i % 2 === 0); }
  // Mẫu căn chỉnh.
  const tam = CAN_CHINH[v]!;
  for (const r of tam) for (const c of tam) {
    if ((r === 6 && c === 6) || (r === 6 && c === n - 7) || (r === n - 7 && c === 6)) continue;
    for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) dat(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
  }
  // Ô tối cố định + giữ chỗ thông tin định dạng.
  dat(n - 8, 8, true);
  for (let i = 0; i < 9; i++) { if (!codinh[8]![i]) dat(8, i, false); if (!codinh[i]![8]) dat(i, 8, false); }
  for (let i = 0; i < 8; i++) { dat(8, n - 1 - i, false); if (!codinh[n - 1 - i]![8]) dat(n - 1 - i, 8, false); }
  return { o, codinh };
}

function datDuLieu(o: Luoi, codinh: boolean[][], tuMa: number[]): void {
  const n = o.length;
  const bit: number[] = [];
  for (const b of tuMa) for (let i = 7; i >= 0; i--) bit.push((b >>> i) & 1);
  let k = 0;
  let len = true;
  for (let c = n - 1; c > 0; c -= 2) {
    if (c === 6) c = 5;
    for (let j = 0; j < n; j++) {
      const r = len ? n - 1 - j : j;
      for (const cc of [c, c - 1]) {
        if (codinh[r]![cc]) continue;
        o[r]![cc] = k < bit.length ? bit[k++] === 1 : false;
      }
    }
    len = !len;
  }
}

const MAT_NA: ((r: number, c: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

/** 15 bit thông tin định dạng (mức M = 00) cho mặt nạ m. */
export function bitDinhDang(m: number): number {
  const d = (0b00 << 3) | m;
  let v = d << 10;
  for (let i = 14; i >= 10; i--) if ((v >>> i) & 1) v ^= 0x537 << (i - 10);
  return ((d << 10) | v) ^ 0x5412;
}

function datDinhDang(o: Luoi, m: number): void {
  const n = o.length;
  const f = bitDinhDang(m);
  const b = (i: number) => ((f >>> i) & 1) === 1; // bit i tính từ bit thấp
  // Bản thứ nhất quanh mẫu định vị trên trái: cột 8 từ trên xuống (bỏ hàng nhịp 6), rồi hàng 8 từ phải sang trái (bỏ cột nhịp 6).
  for (let i = 0; i <= 5; i++) o[i]![8] = b(i);
  o[7]![8] = b(6);
  o[8]![8] = b(7);
  o[8]![7] = b(8);
  for (let i = 9; i <= 14; i++) o[8]![14 - i] = b(i);
  // Bản thứ hai: hàng 8 bên phải (bit 0–7), cột 8 phía dưới (bit 8–14).
  for (let i = 0; i <= 7; i++) o[8]![n - 1 - i] = b(i);
  for (let i = 8; i <= 14; i++) o[n - 15 + i]![8] = b(i);
}

function diemPhat(o: boolean[][]): number {
  const n = o.length;
  let p = 0;
  const dong = (lay: (i: number, j: number) => boolean) => {
    for (let i = 0; i < n; i++) {
      let chay = 1;
      for (let j = 1; j < n; j++) {
        if (lay(i, j) === lay(i, j - 1)) { chay++; if (chay === 5) p += 3; else if (chay > 5) p++; }
        else chay = 1;
      }
      for (let j = 0; j + 10 < n; j++) {
        const s = Array.from({ length: 11 }, (_, k) => (lay(i, j + k) ? '1' : '0')).join('');
        if (s === '10111010000' || s === '00001011101') p += 40;
      }
    }
  };
  dong((i, j) => o[i]![j]!);
  dong((i, j) => o[j]![i]!);
  for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) {
    const x = o[r]![c];
    if (x === o[r]![c + 1] && x === o[r + 1]![c] && x === o[r + 1]![c + 1]) p += 3;
  }
  const den = o.flat().filter(Boolean).length;
  p += Math.floor(Math.abs((den * 100) / (n * n) - 50) / 5) * 10;
  return p;
}

/** Ma trận mã QR của chuỗi (true = ô đen, chưa có viền trắng); null nếu dài quá phiên bản 6 mức M. */
export function taoMaQr(chu: string): boolean[][] | null {
  const bytes = new TextEncoder().encode(chu);
  const v = [1, 2, 3, 4, 5, 6].find((x) => { const [, k, d] = KHOI_M[x]!; return bytes.length + 2 <= k * d; });
  if (!v) return null;
  const [, soKhoi, moiKhoi] = KHOI_M[v]!;
  const tuMa = xenKe(maHoa(bytes, soKhoi * moiKhoi), v);
  let tot: boolean[][] | null = null;
  let totDiem = Infinity;
  for (let m = 0; m < 8; m++) {
    const { o, codinh } = dungKhung(v);
    datDuLieu(o, codinh, tuMa);
    for (let r = 0; r < o.length; r++) for (let c = 0; c < o.length; c++) if (!codinh[r]![c] && MAT_NA[m]!(r, c)) o[r]![c] = !o[r]![c];
    datDinhDang(o, m);
    const xong = o.map((h) => h.map(Boolean));
    const d = diemPhat(xong);
    if (d < totDiem) { tot = xong; totDiem = d; }
  }
  return tot;
}

/** Đường vẽ SVG (path d) của ma trận, mỗi ô 1 đơn vị, lệch `vien` ô viền trắng. */
export function duongVeQr(o: boolean[][], vien = 4): string {
  let d = '';
  o.forEach((h, r) => h.forEach((x, c) => { if (x) d += `M${c + vien} ${r + vien}h1v1h-1z`; }));
  return d;
}
