// [2026-12-24 10:55 AM kiennt] NT-HT-007 — GĐ3: bộ đọc mã vạch tự viết (EAN-13 / EAN-8 / UPC-A, Code 128) từ một dòng điểm ảnh — không thêm thư viện (đóng góp)
/**
 * ============================================================================================================================
 * ĐỌC MÃ VẠCH TỪ ẢNH CAMERA
 * ----------------------------------------------------------------------------------------------------------------------------
 * Trình duyệt có BarcodeDetector (Chrome Android) thì màn dùng cái đó; iPhone Safari không có ⇒ dùng bộ đọc ở đây.
 * Cách đọc: lấy vài dòng ngang qua giữa khung hình → độ sáng → đen / trắng → độ dài từng vạch → so với bảng mã.
 * Hỗ trợ: EAN-13 (gồm UPC-A, số 0 đầu), EAN-8, Code 128 (bộ A / B / C). Mỗi loại có số kiểm ⇒ đọc sai gần như không lọt.
 * Hàm thuần, không đụng DOM: test được bằng dải vạch dựng sẵn.
 * ============================================================================================================================
 */

/** Mã L của EAN (số lẻ vạch đen) theo độ rộng 4 vạch trắng-đen-trắng-đen; R cùng độ rộng, G là L đảo ngược. */
const EAN_L: readonly (readonly number[])[] = [
  [3, 2, 1, 1], [2, 2, 2, 1], [2, 1, 2, 2], [1, 4, 1, 1], [1, 1, 3, 2],
  [1, 2, 3, 1], [1, 1, 1, 4], [1, 3, 1, 2], [1, 2, 1, 3], [3, 1, 1, 2],
];
const EAN_G = EAN_L.map((w) => [...w].reverse());
/** Thứ tự L / G của 6 số trái ⇒ số đầu của EAN-13 (0 = LLLLLL). */
const EAN_CHAN_LE = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

/** Bảng Code 128: độ rộng 6 vạch (đen-trắng-đen-trắng-đen-trắng) của giá trị 0…105; 103/104/105 = bắt đầu A/B/C. */
export const C128 = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232',
].map((s) => [...s].map(Number));
/** Vạch dừng Code 128 (7 vạch, 13 ô). */
export const C128_DUNG = [2, 3, 3, 1, 1, 1, 2];
const C128_VA_DUNG = [...C128, C128_DUNG.slice(0, 6)];

export interface KetQuaQuet { ma: string; loai: 'ean_13' | 'ean_8' | 'code_128' }

/** Sai lệch giữa độ rộng đo được và mẫu (đã quy về đơn vị ô); nhỏ = giống. */
function lech(do_: readonly number[], mau: readonly number[], tongO: number): number {
  const tong = do_.reduce((a, b) => a + b, 0);
  if (!tong) return Infinity;
  const o = tong / tongO;
  let s = 0;
  for (let i = 0; i < mau.length; i++) s += Math.abs(do_[i]! / o - mau[i]!);
  return s / mau.length;
}

/** Mẫu gần nhất trong bảng; quá xa (≥ nguong) ⇒ -1. */
function ganNhat(do_: readonly number[], bang: readonly (readonly number[])[], tongO: number, nguong = 0.38): number {
  let tot = -1;
  let min = nguong;
  for (let i = 0; i < bang.length; i++) {
    const d = lech(do_, bang[i]!, tongO);
    if (d < min) { min = d; tot = i; }
  }
  return tot;
}

/** Ba vạch bảo vệ (đen-trắng-đen) rộng xấp xỉ bằng nhau. */
function laBaoVe(r: readonly number[], i: number, n = 3): boolean {
  const ds = r.slice(i, i + n);
  if (ds.length < n) return false;
  const tb = ds.reduce((a, b) => a + b, 0) / n;
  return ds.every((x) => x > tb * 0.5 && x < tb * 1.6);
}

/** Số kiểm EAN / UPC (trọng số 3-1 từ phải sang). */
export function soKiemEan(so: string): number {
  let s = 0;
  for (let i = 0; i < so.length; i++) s += Number(so[so.length - 1 - i]) * (i % 2 === 0 ? 3 : 1);
  return (10 - (s % 10)) % 10;
}

/** EAN-13 từ dãy độ rộng `r`, vạch đen đầu tiên của vạch bảo vệ ở vị trí `i` (r[i] là vạch đen). */
function docEan13(r: readonly number[], i: number): string | null {
  if (r.length < i + 59 || !laBaoVe(r, i) || !laBaoVe(r, i + 56)) return null;
  let p = i + 3;
  let chanLe = '';
  let so = '';
  for (let k = 0; k < 6; k++, p += 4) {
    const w = r.slice(p, p + 4);
    const l = ganNhat(w, EAN_L, 7);
    const g = ganNhat(w, EAN_G, 7);
    if (l < 0 && g < 0) return null;
    const dungL = l >= 0 && (g < 0 || lech(w, EAN_L[l]!, 7) <= lech(w, EAN_G[g]!, 7));
    so += String(dungL ? l : g);
    chanLe += dungL ? 'L' : 'G';
  }
  if (!laBaoVe(r, p + 1, 3)) return null; // giữa: trắng-đen-trắng-đen-trắng (lấy 3 vạch trong)
  p += 5;
  for (let k = 0; k < 6; k++, p += 4) {
    const d = ganNhat(r.slice(p, p + 4), EAN_L, 7);
    if (d < 0) return null;
    so += String(d);
  }
  const dau = EAN_CHAN_LE.indexOf(chanLe);
  if (dau < 0) return null;
  const ma = String(dau) + so;
  return soKiemEan(ma.slice(0, 12)) === Number(ma[12]) ? ma : null;
}

/** EAN-8: 4 số L + 4 số R. */
function docEan8(r: readonly number[], i: number): string | null {
  if (r.length < i + 43 || !laBaoVe(r, i) || !laBaoVe(r, i + 40)) return null;
  let p = i + 3;
  let so = '';
  for (let k = 0; k < 4; k++, p += 4) {
    const d = ganNhat(r.slice(p, p + 4), EAN_L, 7);
    if (d < 0) return null;
    so += String(d);
  }
  if (!laBaoVe(r, p + 1, 3)) return null;
  p += 5;
  for (let k = 0; k < 4; k++, p += 4) {
    const d = ganNhat(r.slice(p, p + 4), EAN_L, 7);
    if (d < 0) return null;
    so += String(d);
  }
  return soKiemEan(so.slice(0, 7)) === Number(so[7]) ? so : null;
}

/** Code 128 bắt đầu ở `i` (r[i] là vạch đen đầu của ký tự bắt đầu). */
function docCode128(r: readonly number[], i: number): string | null {
  const bd = ganNhat(r.slice(i, i + 6), C128, 11, 0.3);
  if (bd < 103) return null;
  const gt: number[] = [bd];
  let p = i + 6;
  for (;;) {
    if (r.length < p + 6) return null;
    // 6 vạch đầu của vạch dừng (233111) xếp chung bảng: giống nó nhất ⇒ dừng (kiểm thêm vạch thứ 7)
    const v = ganNhat(r.slice(p, p + 6), C128_VA_DUNG, 11, 0.3);
    if (v === C128_VA_DUNG.length - 1) {
      if (r.length >= p + 7 && lech(r.slice(p, p + 7), C128_DUNG, 13) < 0.35) break;
      return null;
    }
    if (v < 0 || v > 102) return null;
    gt.push(v);
    p += 6;
    if (gt.length > 60) return null;
  }
  if (gt.length < 3) return null;
  const kiem = gt.pop()!;
  const tong = gt.reduce((a, v, k) => a + v * (k === 0 ? 1 : k), 0);
  if (tong % 103 !== kiem) return null;
  let bo: 'A' | 'B' | 'C' = bd === 103 ? 'A' : bd === 104 ? 'B' : 'C';
  let chu = '';
  for (const v of gt.slice(1)) {
    if (bo === 'C') {
      if (v < 100) chu += String(v).padStart(2, '0');
      else if (v === 100) bo = 'B';
      else if (v === 101) bo = 'A';
    } else if (v === 99) bo = 'C';
    else if (v === 100 && bo === 'A') bo = 'B';
    else if (v === 101 && bo === 'B') bo = 'A';
    else if (v < 96) chu += bo === 'B' ? String.fromCharCode(v + 32) : String.fromCharCode(v < 64 ? v + 32 : v - 64);
  }
  return chu || null;
}

/** Dãy độ rộng vạch, bắt đầu bằng một vạch đen; `den[k]` cho biết điểm k là đen. */
export function doRongVach(den: ArrayLike<boolean>): number[] {
  const r: number[] = [];
  let k = 0;
  while (k < den.length && !den[k]) k++;
  while (k < den.length) {
    const mau = den[k];
    let n = 0;
    while (k < den.length && den[k] === mau) { n++; k++; }
    r.push(n);
  }
  return r;
}

/** Đen / trắng theo ngưỡng giữa sáng nhất và tối nhất trong cửa sổ quanh từng điểm (chịu được ánh sáng không đều). */
export function nhiPhan(sang: ArrayLike<number>, cuaSo = 0): boolean[] {
  const n = sang.length;
  const w = cuaSo || Math.max(16, Math.round(n / 8));
  const out = new Array<boolean>(n);
  let toiThieuChung = 255;
  let toiDaChung = 0;
  for (let k = 0; k < n; k++) { const v = sang[k]!; if (v < toiThieuChung) toiThieuChung = v; if (v > toiDaChung) toiDaChung = v; }
  const doTuongPhan = toiDaChung - toiThieuChung;
  for (let k = 0; k < n; k++) {
    let mn = 255;
    let mx = 0;
    for (let j = Math.max(0, k - w); j <= Math.min(n - 1, k + w); j++) { const v = sang[j]!; if (v < mn) mn = v; if (v > mx) mx = v; }
    // vùng phẳng (không có vạch) ⇒ so với ngưỡng chung, tránh nhiễu thành vạch
    const nguong = mx - mn < doTuongPhan * 0.25 ? (toiThieuChung + toiDaChung) / 2 : (mn + mx) / 2;
    out[k] = sang[k]! < nguong;
  }
  return out;
}

/** Đọc một dãy độ rộng (thử từng vạch đen làm điểm bắt đầu; thử cả chiều ngược khi mã nằm ngược). */
export function docDoRong(r: readonly number[]): KetQuaQuet | null {
  for (const ds of [r, [...r].reverse()]) {
    for (let i = 0; i < ds.length; i += 1) {
      // ds[0] là đen (doRongVach) ⇒ vị trí chẵn là đen; chiều ngược thì đen ở vị trí cùng chẵn lẻ với phần tử cuối của r
      const den = ds === r ? i % 2 === 0 : (r.length - 1 - i) % 2 === 0;
      if (!den) continue;
      const e13 = docEan13(ds, i);
      if (e13) return { ma: e13, loai: 'ean_13' };
      const e8 = docEan8(ds, i);
      if (e8) return { ma: e8, loai: 'ean_8' };
      const c = docCode128(ds, i);
      if (c) return { ma: c, loai: 'code_128' };
    }
  }
  return null;
}

/** Đọc một dòng độ sáng (0–255). */
export function docDong(sang: ArrayLike<number>): KetQuaQuet | null {
  return docDoRong(doRongVach(nhiPhan(sang)));
}

/** Đọc một khung ảnh RGBA: thử vài dòng ngang quanh giữa ảnh (mã có thể lệch lên / xuống). */
export function docAnh(rgba: ArrayLike<number>, rong: number, cao: number, soDong = 9): KetQuaQuet | null {
  const sang = new Uint8ClampedArray(rong);
  for (let d = 0; d < soDong; d++) {
    const lech_ = Math.round(((d - (soDong - 1) / 2) / soDong) * cao * 0.6);
    const y = Math.min(cao - 1, Math.max(0, Math.round(cao / 2) + lech_));
    for (let x = 0; x < rong; x++) {
      const k = (y * rong + x) * 4;
      sang[x] = (rgba[k]! * 299 + rgba[k + 1]! * 587 + rgba[k + 2]! * 114) / 1000;
    }
    const kq = docDong(sang);
    if (kq) return kq;
  }
  return null;
}

/* ------------------------------------------------------------------ dựng dải vạch (cho test và thử trên trình duyệt) */

/** Độ rộng vạch của một EAN-13 (đủ 13 số, có số kiểm đúng). */
export function vachEan13(ma: string): number[] {
  const cl = EAN_CHAN_LE[Number(ma[0])]!;
  const r = [1, 1, 1];
  for (let k = 0; k < 6; k++) {
    const w = (cl[k] === 'L' ? EAN_L : EAN_G)[Number(ma[k + 1])]!;
    r.push(...w);
  }
  r.push(1, 1, 1, 1, 1);
  for (let k = 0; k < 6; k++) r.push(...EAN_L[Number(ma[k + 7])]!);
  r.push(1, 1, 1);
  // vạch đầu là đen ⇒ nhóm trái bắt đầu bằng trắng (đúng khuôn), nhóm giữa bắt đầu bằng trắng
  return r;
}

/** Độ rộng vạch của Code 128 bộ B (chữ in được ASCII 32–127). */
export function vachCode128B(chu: string): number[] {
  const gt = [104, ...[...chu].map((c) => c.charCodeAt(0) - 32)];
  const kiem = gt.reduce((a, v, k) => a + v * (k === 0 ? 1 : k), 0) % 103;
  return [...gt, kiem].flatMap((v) => C128[v]!).concat(C128_DUNG);
}

/** Dải độ sáng từ độ rộng vạch (mỗi ô `px` điểm, có lề trắng hai bên). */
export function dongTuVach(r: readonly number[], px = 3, le = 20): number[] {
  const out: number[] = new Array(le * px).fill(240);
  r.forEach((w, k) => { for (let j = 0; j < w * px; j++) out.push(k % 2 === 0 ? 20 : 240); });
  for (let j = 0; j < le * px; j++) out.push(240);
  return out;
}
