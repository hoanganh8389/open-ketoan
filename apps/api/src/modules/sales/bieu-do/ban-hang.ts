// @bizcity-layer D modules/ban-hang
// [2026-12-12 Nguyễn Văn Thủy] BIEU-DO — BH29 Biểu đồ bán hàng: các khối của màn "Tốc độ bán hàng toàn hệ thống" (đóng góp)
/**
 * Khối (thẻ trên màn) → hàm tính:
 *   kpi         5 thẻ số đầu trang: doanh thu / ngày, SP / ngày, vòng quay tồn, ngày tồn TB, giá trị TB / đơn
 *   xuHuong     đường số SP theo ngày (giờ khi xem hôm nay, tuần khi kỳ dài) kỳ này – kỳ trước – mục tiêu
 *   tomTat      tổng doanh thu, lợi nhuận gộp, biên, cơ cấu giá vốn
 *   cuaHang     xếp hạng cửa hàng (doanh thu / số SP / lãi gộp mỗi ngày), cửa hàng chậm   — tuỳ chọn chiSo
 *   nhanHang    tốc độ theo nhãn hàng, tỷ trọng doanh thu
 *   luanChuyen  vòng quay / ngày tồn theo nhóm hàng, nhãn hoặc cửa hàng                    — tuỳ chọn theo
 *   kenhBan     tốc độ theo kênh (cửa hàng thật, kênh online tạm)
 *   hoanThanh   trả hàng, khách quay lại (thật); giao đúng hạn, chu kỳ bán, NPS (tạm)
 *   vung        top vùng (cấp Miền của cơ cấu, hoặc cấp dưới phạm vi đang chọn)
 * Thêm khối: viết hàm `(nc) => …` rồi thêm vào KHOI_BAN_HANG. Giao diện đọc theo tên khối.
 */
import { sql } from 'kysely';
import { db } from '../../../db/client.js';
import { tangGiam, tron, type Khoi } from './khung.js';
import { banTheoChieu, soMaTheoNhan, tenTheoChieu, theoMoc, tonTheoChieu, tongBan, type Chieu } from './nguon-ban-hang.js';
import { giaoNhanMau, KENH_MAU, mucTieuTam, HE_SO_KE_HOACH } from './du-lieu-mau.js';

const iso = (d: Date) => d.toISOString().slice(0, 10);
const ngayThang = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
/** Vòng quay / năm = giá vốn quy năm ÷ giá trị tồn; null khi không có tồn. */
const vongQuay = (giaVon: number, soNgay: number, ton: number) => (ton > 0 ? (giaVon / soNgay) * 365 / ton : null);

// ── 5 thẻ số ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const kpi: Khoi = async ({ ky, pv }) => {
  const [nay, truoc, tonNay, tonTruoc] = await Promise.all([
    tongBan(pv, ky.tu, ky.den), tongBan(pv, ky.truocTu, ky.truocDen),
    tonTheoChieu(pv, null, ky.den), tonTheoChieu(pv, null, ky.truocDen),
  ]);
  const vqNay = vongQuay(nay.giaVon, ky.soNgay, tonNay.get('')?.giaTri ?? 0);
  const vqTruoc = vongQuay(truoc.giaVon, ky.soNgay, tonTruoc.get('')?.giaTri ?? 0);
  const ngayTon = (v: number | null) => (v && v > 0 ? Math.round(365 / v) : null);
  const aov = (t: typeof nay) => (t.soDon ? t.tienBan / t.soDon : 0);
  return {
    doanhThuNgay: { giaTri: Math.round(nay.doanhThu / ky.soNgay), tangGiam: tangGiam(nay.doanhThu, truoc.doanhThu) },
    spNgay: { giaTri: tron(nay.soSp / ky.soNgay), tangGiam: tangGiam(nay.soSp, truoc.soSp) },
    vongQuay: { giaTri: vqNay === null ? null : tron(vqNay), chenh: vqNay !== null && vqTruoc !== null ? tron(vqNay - vqTruoc) : null },
    ngayTon: { giaTri: ngayTon(vqNay), chenh: ngayTon(vqNay) !== null && ngayTon(vqTruoc) !== null ? ngayTon(vqNay)! - ngayTon(vqTruoc)! : null },
    aov: { giaTri: Math.round(aov(nay)), tangGiam: tangGiam(aov(nay), aov(truoc)) },
  };
};

// ── Xu hướng ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const xuHuong: Khoi = async ({ ky, pv }) => {
  const gio = ky.ma === 'hom-nay' || ky.soNgay === 1; // [2026-12-15 11:40 AM Nguyễn Văn Thủy] BIEU-DO — khoảng một ngày cũng xem theo giờ
  const [a, b] = await Promise.all([theoMoc(pv, ky.tu, ky.den, gio), theoMoc(pv, ky.truocTu, ky.truocDen, gio)]);
  const ma = new Map(a.map((x) => [x.moc, x.soSp])); const mb = new Map(b.map((x) => [x.moc, x.soSp]));
  let diem: { nhan: string; nay: number; truoc: number }[] = [];
  if (gio) {
    // Giờ bán: 6h–22h; ngoài khung có đơn thì nới ra cho đủ.
    const co = [...ma.keys(), ...mb.keys()].map(Number);
    const tu = Math.min(6, ...co), den = Math.max(22, ...co);
    for (let h = tu; h <= den; h++) { const k = String(h).padStart(2, '0'); diem.push({ nhan: `${k}h`, nay: ma.get(k) ?? 0, truoc: mb.get(k) ?? 0 }); }
  } else {
    const d0 = new Date(`${ky.tu}T00:00:00Z`), t0 = new Date(`${ky.truocTu}T00:00:00Z`);
    for (let i = 0; i < ky.soNgay; i++) {
      const d = new Date(d0); d.setUTCDate(d.getUTCDate() + i); const t = new Date(t0); t.setUTCDate(t.getUTCDate() + i);
      diem.push({ nhan: ngayThang(iso(d)), nay: ma.get(iso(d)) ?? 0, truoc: mb.get(iso(t)) ?? 0 });
    }
    // Kỳ dài (quý, năm): gom theo tuần cho đường đọc được.
    if (diem.length > 62) {
      const tuan: typeof diem = [];
      for (let i = 0; i < diem.length; i += 7) { const p = diem.slice(i, i + 7); tuan.push({ nhan: p[0]!.nhan, nay: p.reduce((s, x) => s + x.nay, 0), truoc: p.reduce((s, x) => s + x.truoc, 0) }); }
      diem = tuan;
    }
  }
  const tb = (k: 'nay' | 'truoc') => diem.reduce((s, x) => s + x[k], 0) / (diem.length || 1);
  return {
    theo: gio ? 'gio' : diem.length < ky.soNgay ? 'tuan' : 'ngay',
    diem: diem.map((x) => ({ ...x, nay: tron(x.nay), truoc: tron(x.truoc) })),
    mucTieu: { giaTri: mucTieuTam(tb('nay'), tb('truoc')), mau: true },
  };
};

// ── Tóm tắt kỳ ───────────────────────────────────────────────────────────────────────────────────────────────────────
const tomTat: Khoi = async ({ ky, pv }) => {
  const [nay, truoc] = await Promise.all([tongBan(pv, ky.tu, ky.den), tongBan(pv, ky.truocTu, ky.truocDen)]);
  const ln = nay.doanhThu - nay.giaVon, lnTruoc = truoc.doanhThu - truoc.giaVon;
  const bien = nay.doanhThu ? (ln / nay.doanhThu) * 100 : 0, bienTruoc = truoc.doanhThu ? (lnTruoc / truoc.doanhThu) * 100 : 0;
  return {
    tu: ky.tu, den: ky.den,
    doanhThu: Math.round(nay.doanhThu), tangGiam: tangGiam(nay.doanhThu, truoc.doanhThu),
    keHoachDoanhThu: { giaTri: mucTieuTam(nay.doanhThu, truoc.doanhThu), mau: true },
    loiNhuan: Math.round(ln), bien: tron(bien), chenhBien: truoc.doanhThu ? tron(bien - bienTruoc) : null,
    keHoachLoiNhuan: { giaTri: mucTieuTam(ln, lnTruoc), mau: true },
    giaVon: Math.round(nay.giaVon),
  };
};

// ── Cửa hàng ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const CHI_SO = { 'doanh-thu': (r: { doanhThu: number }) => r.doanhThu, 'so-sp': (r: { soSp: number }) => r.soSp, 'lai-gop': (r: { doanhThu: number; giaVon: number }) => r.doanhThu - r.giaVon } as const;
type ChiSo = keyof typeof CHI_SO;

const cuaHang: Khoi = async ({ ky, pv, tuyChon }) => {
  const chiSo: ChiSo = (tuyChon.chiSo as ChiSo) in CHI_SO ? (tuyChon.chiSo as ChiSo) : 'doanh-thu';
  const f = CHI_SO[chiSo] as (r: { doanhThu: number; soSp: number; giaVon: number }) => number;
  const [nay, truoc, namTruoc] = await Promise.all([
    banTheoChieu(pv, 'cua-hang', ky.tu, ky.den), banTheoChieu(pv, 'cua-hang', ky.truocTu, ky.truocDen), banTheoChieu(pv, 'cua-hang', ky.namTruocTu, ky.namTruocDen),
  ]);
  const xep = [...nay.values()].map((r) => ({ r, v: f(r) })).sort((a, b) => b.v - a.v);
  const ten = await tenTheoChieu(pv.tenantId, 'cua-hang', xep.map((x) => x.r.ma));
  const dong = (x: (typeof xep)[number], i: number) => {
    const t = truoc.get(x.r.ma), y = namTruoc.get(x.r.ma);
    const kh = t ? f(t) * HE_SO_KE_HOACH : 0;
    return { hang: i + 1, ma: x.r.ma, ten: ten.get(x.r.ma)?.ten ?? x.r.ma, phu: ten.get(x.r.ma)?.phu ?? '',
      giaTri: Math.round(x.v / ky.soNgay), soKeHoach: kh > 0 ? Math.round((x.v / kh) * 100) : null, yoy: y ? tangGiam(x.v, f(y)) : null };
  };
  const all = xep.map(dong);
  // Như mẫu: 4 cửa hàng đầu + 2 cửa hàng chậm nhất (khi có trên 6 cửa hàng).
  const dau = all.length > 6 ? all.slice(0, 4) : all;
  const cham = all.length > 6 ? all.slice(-2) : [];
  return { chiSo, dau, cham, tong: all.length, keHoachMau: true };
};

// ── Nhãn hàng ────────────────────────────────────────────────────────────────────────────────────────────────────────
const nhanHang: Khoi = async ({ ky, pv }) => {
  const [nay, namTruoc] = await Promise.all([banTheoChieu(pv, 'nhan', ky.tu, ky.den), banTheoChieu(pv, 'nhan', ky.namTruocTu, ky.namTruocDen)]);
  const xep = [...nay.values()].sort((a, b) => b.doanhThu - a.doanhThu);
  const tongDt = xep.reduce((s, r) => s + Math.max(0, r.doanhThu), 0) || 1;
  const dau = xep.slice(0, 6), khac = xep.slice(6);
  const [ten, soMa] = await Promise.all([tenTheoChieu(pv.tenantId, 'nhan', dau.map((r) => r.ma).filter(Boolean)), soMaTheoNhan(pv.tenantId, xep.map((r) => r.ma).filter(Boolean))]);
  const dong = (r: (typeof xep)[number]) => ({
    ma: r.ma, ten: r.ma ? ten.get(r.ma)?.ten ?? r.ma : 'Chưa gán nhãn', soMa: soMa.get(r.ma) ?? r.soMa,
    spNgay: tron(r.soSp / ky.soNgay), tyTrong: tron((Math.max(0, r.doanhThu) / tongDt) * 100),
    yoy: namTruoc.get(r.ma) ? tangGiam(r.doanhThu, namTruoc.get(r.ma)!.doanhThu) : null,
  });
  return {
    dong: dau.map(dong),
    khac: khac.length ? { soNhan: khac.length, soMa: khac.reduce((s, r) => s + (soMa.get(r.ma) ?? r.soMa), 0), spNgay: tron(khac.reduce((s, r) => s + r.soSp, 0) / ky.soNgay), tyTrong: tron((khac.reduce((s, r) => s + Math.max(0, r.doanhThu), 0) / tongDt) * 100) } : null,
  };
};

// ── Luân chuyển hàng ─────────────────────────────────────────────────────────────────────────────────────────────────
const THEO: Record<string, Chieu> = { nhom: 'nhom', nhan: 'nhan', 'cua-hang': 'cua-hang' };
/** Xếp loại theo vòng quay / năm. */
function xepLoai(vq: number): { loai: 'nhanh' | 'on' | 'cham' | 'ton-dong'; muc: 'tot' | 'binh-thuong' | 'theo-doi' | 'nguy-cap' | 'ton-dong' } {
  if (vq >= 8) return { loai: 'nhanh', muc: 'tot' };
  if (vq >= 5) return { loai: 'on', muc: 'binh-thuong' };
  if (vq >= 3) return { loai: 'cham', muc: 'theo-doi' };
  if (vq >= 1) return { loai: 'cham', muc: 'nguy-cap' };
  return { loai: 'ton-dong', muc: 'ton-dong' };
}

const luanChuyen: Khoi = async ({ ky, pv, tuyChon }) => {
  const theo = THEO[tuyChon.theo ?? ''] ? (tuyChon.theo as string) : 'nhom';
  const chieu = THEO[theo]!;
  const [ban, ton] = await Promise.all([banTheoChieu(pv, chieu, ky.tu, ky.den), tonTheoChieu(pv, chieu, ky.den)]);
  const dong = [...ton.values()].filter((t) => t.giaTri > 0).map((t) => {
    const vq = vongQuay(ban.get(t.ma)?.giaVon ?? 0, ky.soNgay, t.giaTri) ?? 0;
    return { ma: t.ma, vongQuay: tron(Math.max(0, vq)), ngayTon: vq > 0 ? Math.round(365 / vq) : null, tonGiaTri: Math.round(t.giaTri), soMa: t.soMa, ...xepLoai(vq) };
  }).sort((a, b) => b.vongQuay - a.vongQuay);
  // 6 ô trải đều từ nhanh nhất tới chậm nhất (như mẫu: nhanh → ổn → chậm → tồn đọng).
  const chon = dong.length <= 6 ? dong : Array.from({ length: 6 }, (_, i) => dong[Math.round((i * (dong.length - 1)) / 5)]!);
  const ten = await tenTheoChieu(pv.tenantId, chieu, chon.map((r) => r.ma).filter(Boolean));
  return { theo, tong: dong.length, o: chon.map((r) => ({ ...r, ten: r.ma ? ten.get(r.ma)?.ten ?? r.ma : chieu === 'nhan' ? 'Chưa gán nhãn' : 'Chưa xếp nhóm' })) };
};

// ── Kênh bán ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const kenhBan: Khoi = async ({ ky, pv }) => {
  const nay = await tongBan(pv, ky.tu, ky.den);
  const cuaHangNgay = nay.soSp / ky.soNgay;
  const rows = [{ ma: 'cua-hang', ten: 'Cửa hàng', phu: 'Offline', spNgay: tron(cuaHangNgay), cr: null as number | null, mau: false },
    ...KENH_MAU.map((k) => ({ ma: k.ma, ten: k.ten, phu: k.phu, spNgay: tron(cuaHangNgay * k.tiLe), cr: k.cr, mau: true }))];
  const tong = rows.reduce((s, r) => s + r.spNgay, 0) || 1;
  return { dong: rows.map((r) => ({ ...r, tyTrong: Math.round((r.spNgay / tong) * 100) })) };
};

// ── Hoàn thành đơn ───────────────────────────────────────────────────────────────────────────────────────────────────
const hoanThanh: Khoi = async ({ ky, pv }) => {
  const [nay, truoc] = await Promise.all([tongBan(pv, ky.tu, ky.den), tongBan(pv, ky.truocTu, ky.truocDen)]);
  const tra = (t: typeof nay) => (t.tienBan ? (t.tienTra / t.tienBan) * 100 : 0);
  const quay = (t: typeof nay) => (t.soKhach ? (t.khachQuayLai / t.soKhach) * 100 : 0);
  const mau = giaoNhanMau(`${pv.donVi?.code ?? ''}|${ky.ma}`);
  return {
    otd: { ...mau.otd, mau: true },
    tyLeTra: { giaTri: tron(tra(nay)), chenh: truoc.tienBan ? tron(tra(nay) - tra(truoc)) : null },
    chuKy: { ...mau.chuKy, mau: true },
    khachQuayLai: { giaTri: tron(quay(nay)), chenh: truoc.soKhach ? tron(quay(nay) - quay(truoc)) : null },
    nps: { ...mau.nps, mau: true },
  };
};

// ── Vùng ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const vung: Khoi = async ({ ky, pv }) => {
  // Cấp vùng: Miền (cấp 2 của đường dẫn cơ cấu); đang lọc sâu hơn thì lấy cấp ngay dưới phạm vi.
  const sau = pv.donVi ? pv.donVi.path.split('/').length : 0;
  const cap = Math.max(2, sau + 1);
  const [nay, namTruoc] = await Promise.all([banTheoChieu(pv, 'vung', ky.tu, ky.den, cap), banTheoChieu(pv, 'vung', ky.namTruocTu, ky.namTruocDen, cap)]);
  const xep = [...nay.values()].sort((a, b) => b.doanhThu - a.doanhThu).slice(0, 4);
  const ten = await tenTheoChieu(pv.tenantId, 'vung', xep.map((r) => r.ma).filter(Boolean));
  const cap1 = xep.find((r) => r.ma)?.ma;
  const capNhan = cap1 ? (await sql<{ level_label: string }>`SELECT level_label FROM branches WHERE tenant_id = ${pv.tenantId} AND code = ${cap1}`.execute(db)).rows[0]?.level_label ?? '' : '';
  return {
    capNhan,
    dong: xep.map((r) => ({ ma: r.ma, ten: r.ma ? ten.get(r.ma)?.ten ?? r.ma : 'Chưa xếp vùng', doanhThu: Math.round(r.doanhThu), soCuaHang: r.soDonVi,
      yoy: namTruoc.get(r.ma) ? tangGiam(r.doanhThu, namTruoc.get(r.ma)!.doanhThu) : null })),
  };
};

export const KHOI_BAN_HANG: Record<string, Khoi> = { kpi, xuHuong, tomTat, cuaHang, nhanHang, luanChuyen, kenhBan, hoanThanh, vung };
