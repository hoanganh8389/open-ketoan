// [2026-12-31 11:25 AM kiennt] NT-HT-007 — luật màn Kiểm kê của app điện thoại (hàm thuần): tra mã, số đếm gồm phần chờ gửi, khu vực (đóng góp)
/**
 * ============================================================================================================================
 * KIỂM KÊ TRÊN ĐIỆN THOẠI — luật
 * ----------------------------------------------------------------------------------------------------------------------------
 * Số đếm của một mặt hàng = tổng số ở các khu vực + phần đếm không ghi khu vực (KK03 trên máy tính). Lần đếm chưa gửi nằm trong
 * hàng đợi trên máy (modules/kiem-ke-ksnb/web/queue.ts): apDung() tính số hiện trên màn theo đúng luật máy chủ dùng khi ghi.
 * Tra mã làm trên danh sách đã tải nên dùng được khi mất mạng: mã hàng, mã vạch, hoặc từ 4 số cuối của mã vạch / mã hàng.
 * ============================================================================================================================
 */
import type { QueuedCount } from '../../../../../modules/kiem-ke-ksnb/web/queue';
import { GOC_DI_DONG } from './khung';

export const GOC_KK = `${GOC_DI_DONG}/kiem-ke`;

/** Khu vực gợi ý; cửa hàng có khu vực khác thì gõ tên. */
export const KHU_VUC_SAN = ['Quầy sữa', 'Quầy thực phẩm chức năng', 'Quầy gia vị', 'Kệ đồ uống', 'Kệ hoá phẩm', 'Thực phẩm khô', 'Kho sau'] as const;

export interface SoKhuVuc { area: string; qty: number; by: string; mine: boolean }
export interface DongDem {
  sku: string; name: string; baseUnit: string; outerUnit: string; outerRatio: number; counted: number | null; notFound: boolean; photos: number;
  barcodes: string[]; areas: SoKhuVuc[];
}

const tron = (n: number) => Math.round(n * 10000) / 10000;
export const cungTen = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi') === b.trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi');

/** Số đã gõ (nhận cả dấu phẩy thập phân); trống = 0, sai hoặc âm = NaN. */
export function docSo(s: string): number {
  const x = s.trim().replace(/\s/g, '').replace(',', '.');
  if (!x) return 0;
  const n = Number(x);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
}

/** Số đếm hiện trên màn: số máy chủ đã nhận, cộng lần lượt các lần đếm còn trên máy. */
export function apDung(lines: readonly DongDem[], cho: readonly QueuedCount[], toi: string): DongDem[] {
  const m = new Map(lines.map((l) => [l.sku, { ...l, areas: l.areas.map((a) => ({ ...a })) }]));
  for (const x of cho) {
    const l = m.get(x.sku);
    if (!l) continue;
    const them = tron(x.outer * (l.outerRatio || 1) + x.loose);
    if (x.how === 'khong-thay') { l.counted = 0; l.notFound = true; l.areas = []; continue; }
    if (x.area) {
      const o = l.areas.find((a) => cungTen(a.area, x.area!));
      const cu = o?.qty ?? 0;
      const moi = x.how === 'cong' ? tron(cu + them) : them;
      if (o) Object.assign(o, { qty: moi, by: toi, mine: true }); else l.areas.push({ area: x.area, qty: moi, by: toi, mine: true });
      l.counted = tron((l.counted ?? 0) - cu + moi);
    } else if (x.how === 'cong') l.counted = tron((l.counted ?? 0) + them);
    else { l.counted = them; l.areas = []; }
    l.notFound = false;
    l.photos += x.photos.length;
  }
  return lines.map((l) => m.get(l.sku)!);
}

/** Mã quét / gõ → các mặt hàng khớp. Đúng mã hàng hoặc mã vạch thì lấy ngay; không thì so phần cuối (từ 4 số). */
export function traMa<T extends Pick<DongDem, 'sku' | 'barcodes'>>(lines: readonly T[], raw: string): T[] {
  const q = raw.trim().toUpperCase();
  if (!q) return [];
  const dung = lines.filter((l) => l.sku.toUpperCase() === q || l.barcodes.some((b) => b.toUpperCase() === q));
  if (dung.length) return dung;
  return /^\d{4,}$/.test(q) ? lines.filter((l) => l.barcodes.some((b) => b.endsWith(q)) || l.sku.endsWith(q)) : [];
}

const boDau = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
/** Lọc danh sách theo tên (không dấu cũng được), mã hàng, mã vạch. */
export function locDong<T extends Pick<DongDem, 'sku' | 'name' | 'barcodes'>>(lines: readonly T[], tim: string): T[] {
  const q = boDau(tim.trim());
  return q ? lines.filter((l) => boDau(l.name).includes(q) || l.sku.toLowerCase().includes(q) || l.barcodes.some((b) => b.toLowerCase().includes(q))) : [...lines];
}

export interface KhuVuc { ten: string; soHang: number; ai: string[]; luc: string | null; cho: boolean }
/** Khu vực đã có số đếm (kể cả phần chờ gửi); `cho` = còn lần đếm của khu vực đó trên máy. */
export function dsKhuVuc(lines: readonly DongDem[], may: readonly { name: string; by: string[]; at: string }[], cho: readonly QueuedCount[]): KhuVuc[] {
  const ra: KhuVuc[] = may.map((a) => ({ ten: a.name, soHang: 0, ai: a.by, luc: a.at, cho: false }));
  for (const l of lines) for (const a of l.areas) {
    let k = ra.find((x) => cungTen(x.ten, a.area));
    if (!k) { k = { ten: a.area, soHang: 0, ai: [a.by], luc: null, cho: false }; ra.push(k); }
    k.soHang += 1;
  }
  for (const k of ra) k.cho = cho.some((x) => !!x.area && cungTen(x.area, k.ten));
  return ra.filter((k) => k.soHang > 0);
}

/** Số của mặt hàng ở khu vực đang đếm, và phần đã đếm ở nơi khác. */
export function soOKhuVuc(l: DongDem, kv: string): { day: number | null; khac: number; noi: string[] } {
  const o = l.areas.find((a) => cungTen(a.area, kv));
  const noi = l.areas.filter((a) => a !== o);
  const khac = tron((l.counted ?? 0) - (o?.qty ?? 0));
  const conLai = tron(khac - noi.reduce((s, a) => s + a.qty, 0));
  return { day: o?.qty ?? null, khac, noi: [...noi.map((a) => a.area), ...(conLai > 0 ? [''] : [])] };
}

export type ChanNop = 'mang' | 'dang_gui' | 'con_cho' | 'chua_dem' | null;
/** Vì sao chưa nộp được. */
export function chanNop(x: { online: boolean; cho: number; dangGui: boolean; chuaDem: number }): ChanNop {
  if (!x.online) return 'mang';
  if (x.dangGui) return 'dang_gui';
  if (x.cho) return 'con_cho';
  return x.chuaDem ? 'chua_dem' : null;
}
