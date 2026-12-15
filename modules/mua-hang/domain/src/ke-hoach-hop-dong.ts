// [2026-12-11 02:00 PM Nguyễn Văn Thủy] HDKH — KẾ HOẠCH GIÁ TRỊ HỢP ĐỒNG theo tháng / quý: chia đều giá trị (chưa thuế) theo kỳ trong hiệu lực,
// kỳ sửa tay giữ nguyên, phần còn lại chia đều các kỳ khác; kế hoạch đến ngày (kỳ đang chạy tính theo số ngày đã qua); so thực hiện → Chậm / Đúng / Vượt (đóng góp)
import { roundMoney } from '@ketoan/contracts';

/** '' = chia đều theo số ngày hiệu lực (không chia kỳ), 'month' = theo tháng, 'quarter' = theo quý. */
export type KieuKeHoach = '' | 'month' | 'quarter';
export interface KyKeHoach { ky: string; nhan: string; tu: string; den: string; keHoach: number; suaTay: boolean }

const ngay = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const soNgay = (tu: string, den: string) => Math.round((ngay(den) - ngay(tu)) / 86400000) + 1;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const cuoiThang = (y: number, m: number) => iso(Date.UTC(y, m + 1, 0)); // m: 0–11

/** Mã kỳ của một ngày: '2026-03' (tháng) hoặc '2026-Q1' (quý). */
export function maKy(d: string, kieu: 'month' | 'quarter'): string {
  const y = d.slice(0, 4), m = Number(d.slice(5, 7));
  return kieu === 'month' ? `${y}-${d.slice(5, 7)}` : `${y}-Q${Math.ceil(m / 3)}`;
}

/** Các kỳ (tháng / quý) giao với hiệu lực [tu, den] — kỳ đầu / cuối cắt theo ngày hiệu lực. */
export function kyTrongHieuLuc(tu: string, den: string, kieu: 'month' | 'quarter'): Omit<KyKeHoach, 'keHoach' | 'suaTay'>[] {
  if (!tu || !den || den < tu) return [];
  const out: Omit<KyKeHoach, 'keHoach' | 'suaTay'>[] = [];
  let y = Number(tu.slice(0, 4)), m = Number(tu.slice(5, 7)) - 1;
  if (kieu === 'quarter') m -= m % 3;
  for (let i = 0; i < 1200; i++) {
    const dau = iso(Date.UTC(y, m, 1)), cuoi = cuoiThang(y, m + (kieu === 'quarter' ? 2 : 0));
    if (dau > den) break;
    const a = dau < tu ? tu : dau, b = cuoi > den ? den : cuoi;
    const ky = maKy(a, kieu);
    out.push({ ky, nhan: kieu === 'month' ? `T${Number(ky.slice(5))}/${ky.slice(0, 4)}` : `${ky.slice(5)}/${ky.slice(0, 4)}`, tu: a, den: b });
    m += kieu === 'quarter' ? 3 : 1;
    if (m > 11) { y += Math.floor(m / 12); m %= 12; }
  }
  return out;
}

/**
 * Kế hoạch theo kỳ: kỳ có trong `suaTay` lấy đúng số đó; phần còn lại (giá trị − tổng sửa tay, không âm) chia đều cho các kỳ khác
 * theo số ngày của kỳ (kỳ đầu / cuối lẻ ngày nhận ít hơn); dòng cuối nhận phần làm tròn. Kiểu '' → một kỳ duy nhất cả hiệu lực.
 */
export function keHoachHopDong(giaTri: number, tu: string, den: string, kieu: KieuKeHoach, suaTay: Record<string, number> = {}): KyKeHoach[] {
  if (!tu || !den || den < tu) return [];
  const ky = kieu ? kyTrongHieuLuc(tu, den, kieu) : [{ ky: 'all', nhan: 'Cả hiệu lực', tu, den }];
  const tay = ky.filter((k) => Number.isFinite(suaTay[k.ky]));
  const con = Math.max(0, giaTri - tay.reduce((s, k) => s + Number(suaTay[k.ky]), 0));
  const chia = ky.filter((k) => !Number.isFinite(suaTay[k.ky]));
  const tongNgay = chia.reduce((s, k) => s + soNgay(k.tu, k.den), 0);
  let daChia = 0;
  return ky.map((k) => {
    if (Number.isFinite(suaTay[k.ky])) return { ...k, keHoach: roundMoney(Number(suaTay[k.ky])), suaTay: true };
    const cuoi = k === chia.at(-1);
    const v = cuoi ? roundMoney(con - daChia) : roundMoney((con * soNgay(k.tu, k.den)) / (tongNgay || 1));
    daChia += v;
    return { ...k, keHoach: v, suaTay: false };
  });
}

/** Kế hoạch lũy kế đến ngày `den` (gồm ngày đó): kỳ đã qua tính đủ, kỳ đang chạy tính theo số ngày đã qua. */
export function keHoachDenNgay(kh: KyKeHoach[], den: string): number {
  let s = 0;
  for (const k of kh) {
    if (k.den <= den) s += k.keHoach;
    else if (k.tu <= den) s += (k.keHoach * soNgay(k.tu, den)) / soNgay(k.tu, k.den);
  }
  return roundMoney(s);
}

/** Đánh giá tiến độ: thực hiện / kế hoạch đến nay — dưới 90% Chậm, trên 110% Vượt, còn lại Đúng tiến độ. */
export type DanhGiaTienDo = 'chua-den' | 'cham' | 'dung' | 'vuot';
export function danhGiaTienDo(keHoachDen: number, thucHien: number): { pct: number | null; muc: DanhGiaTienDo } {
  if (keHoachDen <= 0) return { pct: null, muc: 'chua-den' };
  const pct = Math.round((thucHien / keHoachDen) * 1000) / 10;
  return { pct, muc: pct < 90 ? 'cham' : pct > 110 ? 'vuot' : 'dung' };
}
