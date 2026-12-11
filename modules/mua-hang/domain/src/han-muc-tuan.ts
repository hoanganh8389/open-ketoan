// [2026-12-11 04:00 PM Nguyễn Văn Thủy] HMTUAN — mục 8: ĐIỀU TIẾT HẠN MỨC CÔNG NỢ NHÃN THEO TUẦN: hạn mức toàn nhãn (vd 4 tỷ) chia cho chi nhánh theo từng tuần,
// người có quyền chỉnh bất kỳ lúc nào (tuần này / tuần sau); tuần chưa chỉnh giữ phân bổ tuần gần nhất trước đó, chưa từng chỉnh thì dùng phân bổ mặc định (đóng góp)

/** rule của chính sách hạn mức nhãn: limit tổng, branches mặc định, weeks: mã tuần ISO → phân bổ chi nhánh. */
export interface RuleHanMucNhan { limit: number; warnPct?: number; branches?: Record<string, number>; weeks?: Record<string, Record<string, number>> }

const UTC = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00Z`);
const iso = (t: Date) => t.toISOString().slice(0, 10);

/** Mã tuần ISO-8601 của một ngày: '2026-W50' (tuần bắt đầu thứ Hai; tuần 1 là tuần có thứ Năm đầu năm). */
export function maTuan(d: string): string {
  const t = UTC(d);
  const thu = (t.getUTCDay() + 6) % 7; // 0 = thứ Hai
  const thuNam = new Date(t.getTime() + (3 - thu) * 86_400_000); // thứ Năm cùng tuần quyết định năm của tuần
  const y = thuNam.getUTCFullYear();
  const dauNam = Date.UTC(y, 0, 1);
  const so = Math.floor((thuNam.getTime() - dauNam) / 86_400_000 / 7) + 1;
  return `${y}-W${String(so).padStart(2, '0')}`;
}

/** Thứ Hai – Chủ nhật của một mã tuần. */
export function ngayCuaTuan(tuan: string): { tu: string; den: string } {
  const m = /^(\d{4})-W(\d{2})$/.exec(tuan);
  if (!m) throw new Error(`Mã tuần "${tuan}" không đúng dạng YYYY-Www`);
  const jan4 = Date.UTC(Number(m[1]), 0, 4);
  const thu = (new Date(jan4).getUTCDay() + 6) % 7;
  const t2 = jan4 - thu * 86_400_000 + (Number(m[2]) - 1) * 7 * 86_400_000;
  return { tu: iso(new Date(t2)), den: iso(new Date(t2 + 6 * 86_400_000)) };
}

export const tuanKe = (tuan: string, n = 1) => maTuan(iso(new Date(UTC(ngayCuaTuan(tuan).tu).getTime() + n * 7 * 86_400_000)));
export const nhanTuan = (tuan: string) => { const { tu, den } = ngayCuaTuan(tuan); return `Tuần ${Number(tuan.slice(6))} (${tu.slice(8, 10)}/${tu.slice(5, 7)} – ${den.slice(8, 10)}/${den.slice(5, 7)}/${den.slice(0, 4)})`; };

/**
 * Phân bổ chi nhánh có hiệu lực ở một ngày: tuần đó đã chỉnh → dùng; chưa → tuần gần nhất trước đó đã chỉnh; chưa từng chỉnh → mặc định.
 * nguon: 'tuan' (đúng tuần), 'tuan-truoc' (giữ của tuần trước — ghi tuần gốc), 'mac-dinh'.
 */
export function phanBoTheoTuan(rule: RuleHanMucNhan, ngay: string): { tuan: string; branches: Record<string, number>; nguon: 'tuan' | 'tuan-truoc' | 'mac-dinh'; tuanGoc?: string } {
  const tuan = maTuan(ngay);
  const truoc = Object.keys(rule.weeks ?? {}).filter((k) => k <= tuan).sort().at(-1);
  if (truoc) return { tuan, branches: { ...rule.weeks![truoc] }, nguon: truoc === tuan ? 'tuan' : 'tuan-truoc', tuanGoc: truoc };
  return { tuan, branches: { ...(rule.branches ?? {}) }, nguon: 'mac-dinh' };
}

/** Kiểm một bảng phân bổ tuần trước khi ghi: không âm, tổng không vượt hạn mức nhãn. Trả lỗi (chặn) — rỗng là được. */
export function kiemPhanBoTuan(limit: number, branches: Record<string, number>): string[] {
  const loi: string[] = [];
  for (const [cn, v] of Object.entries(branches)) if (!Number.isFinite(v) || v < 0) loi.push(`Phân bổ của ${cn} phải là số không âm`);
  const tong = Object.values(branches).reduce((s, v) => s + (Number.isFinite(v) ? v : 0), 0);
  if (tong > limit) loi.push(`Tổng phân bổ ${tong.toLocaleString('vi-VN')} vượt hạn mức nhãn ${limit.toLocaleString('vi-VN')} (thừa ${(tong - limit).toLocaleString('vi-VN')})`);
  return loi;
}
