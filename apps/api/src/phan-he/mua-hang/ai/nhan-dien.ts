// @bizcity-layer D modules/mua-hang
// [2026-12-02 12:00 PM Nguyễn Văn Thủy] HD — tài liệu 32 §3.3–3.4: NHẬN DIỆN HỢP ĐỒNG — băm tệp (đã đọc thì dùng lại, không gọi AI lần hai), gọi AI theo khung
// hop_dong_ai@1, JSON hỏng thì hỏi lại một lần, khớp đối tác / đơn vị ký / số trùng / mã hàng; mỗi lượt ghi nhật ký JSONL (luồng ai-nhan-dien), CCCD được che.
// Kết quả chỉ là ĐỀ XUẤT: người dùng xem lại, chọn phần áp vào hợp đồng rồi mới Ghi (đóng góp)
import { createHash } from 'node:crypto';
import { sql } from 'kysely';
import { z } from 'zod';
import { CONTRACT_TYPE_DEFAULTS } from '@ketoan/contracts';
import { appendRunLog, readRunLog } from '@bizcity/platform/core/run-log';
import type { Db } from '../../../db/client.js';
import { Errors } from '../../../core/errors.js';
import { layKetNoi } from './cau-hinh.js';
import { MIME_DOC_DUOC, goiAi, layJson, type KetQuaAi, type TepGui } from './nha-cung-cap.js';
import { KHUNG, cauLenhHeThong, cheCaNhan, chu, chuanHoa, mstChuan, noiDungLuot, so, type BoiCanh, type LoaiChoAi } from './khung-hop-dong.js';
import { demDung, dsMauHoc, khopKetQua, phamViChu } from './mau-hoc.js';
import { writeContractExtra } from '../hop-dong.js';
import { APPENDIX_FIELDS, saveAppendix, type AppendixInput } from '../phu-luc-hop-dong.js';

export const LUONG = 'ai-nhan-dien';

export const nhanDienInput = z.object({
  tep: z.array(z.object({
    ten: z.string().trim().min(1).max(200),
    mime: z.string().trim().max(120),
    base64: z.string().min(1),
  })).min(1, 'Chọn ít nhất một tệp').max(30, 'Tối đa 30 tệp một lượt'),
  /** Ghi chú cho AI (vd "đây là phụ lục của hợp đồng 222"). */
  goiY: z.string().trim().max(1000).default(''),
  /** Loại hợp đồng đang lập (nếu có). */
  loaiHopDong: z.string().trim().max(64).default(''),
  /** Bỏ qua kết quả đã có của cùng tệp, đọc lại bằng AI. */
  lamLai: z.boolean().default(false),
});
export type NhanDienInput = z.infer<typeof nhanDienInput>;

type J = Record<string, unknown>;
export interface GoiYHeThong {
  doiTac: { ten: string; mst: string; khop: { code: string; name: string; theo: 'mst' | 'ten' } | null; ungVien: { code: string; name: string; taxCode: string }[] } | null;
  donViKy: { ten: string; mst: string; khop: { code: string; name: string } | null } | null;
  soTrung: boolean;
  loaiHopDong: string;
  maHang: Record<string, { sku: string; name: string; theo: 'ma' | 'ma_vach' | 'ten' }>;
}
export interface DongNhatKy {
  loai: 'nhan-dien' | 'ap-dung' | 'dung-lai';
  trangThai?: 'xong' | 'loi';
  nguoi: string; nguoiId: string;
  tep?: { ten: string; mime: string; kb: number }[];
  bam?: string;
  nhaCungCap?: string; moHinh?: string; tokenVao?: number; tokenRa?: number; ms?: number; lanGoi?: number;
  ketQua?: J; goiY?: GoiYHeThong; mauHoc?: string[]; loi?: string;
  ref?: string; hopDong?: string; apVao?: string[];
  /** Ô người dùng đã sửa so với AI đọc (dữ liệu huấn luyện — gom thành gợi ý mẫu học). */
  suaLai?: { truong: string; aiDoc: string; dungLa: string }[];
}

const dauThang = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); };

export async function daDungThang(tenantId: string): Promise<number> {
  const rows = await readRunLog<DongNhatKy>(LUONG, { tenantId, since: dauThang() });
  return rows.filter((r) => r.data.loai === 'nhan-dien').length;
}

async function loaiChoAi(trx: Db, tenantId: string): Promise<LoaiChoAi[]> {
  const db = await trx.selectFrom('dimensions').select(['code', 'name', 'extra', 'is_active']).where('tenant_id', '=', tenantId).where('kind', '=', 'contract_type').execute();
  const m = new Map<string, LoaiChoAi>(CONTRACT_TYPE_DEFAULTS.map((t) => [t.code, { code: t.code, name: t.name, fields: [...(t.flags.fields ?? [])] }]));
  for (const t of db) {
    if (!t.is_active) { m.delete(t.code); continue; }
    const f = (t.extra as { fields?: unknown } | null)?.fields;
    m.set(t.code, { code: t.code, name: t.name, fields: Array.isArray(f) ? f.map(String) : (m.get(t.code)?.fields ?? []) });
  }
  return [...m.values()];
}

async function boiCanh(trx: Db, tenantId: string, input: NhanDienInput) {
  const cty = await trx.selectFrom('tenants').select(['name', 'tax_code']).where('id', '=', tenantId as never).executeTakeFirst();
  const dv = await trx.selectFrom('branches').select(['code', 'name', 'tax_code']).where('tenant_id', '=', tenantId).execute();
  const mau = (await dsMauHoc(trx, tenantId, true)).slice(0, 20);
  const b: BoiCanh = {
    congTy: { ten: cty?.name ?? '', mst: cty?.tax_code ?? '' },
    donVi: dv.map((d) => ({ ma: d.code, ten: d.name, mst: d.tax_code ?? '' })),
    loai: await loaiChoAi(trx, tenantId),
    mauHoc: mau.map((m) => ({ ten: m.ten, phamVi: phamViChu(m.phamVi), goiY: m.goiY, suaLai: m.suaLai })),
    goiYNguoiDung: input.goiY, loaiChon: input.loaiHopDong,
  };
  return { b, mau, donVi: dv };
}

/** Khớp kết quả đọc được với dữ liệu sẵn có — chỉ gợi ý, người dùng xác nhận. */
export async function goiYHeThong(trx: Db, tenantId: string, kq: J, donVi?: { code: string; name: string; tax_code: string | null }[]): Promise<GoiYHeThong> {
  const ben = (kq.cac_ben as J[]) ?? [];
  const dt = ben.find((b) => b.phia === 'doi_tac') ?? ben.find((b) => b.phia !== 'cong_ty_minh');
  const cm = ben.find((b) => b.phia === 'cong_ty_minh');
  let doiTac: GoiYHeThong['doiTac'] = null;
  if (dt) {
    const mst = mstChuan(dt.mst);
    const ten = chu(dt.ten);
    const ps = await trx.selectFrom('partners').select(['code', 'name', 'tax_code']).where('tenant_id', '=', tenantId).execute();
    const theoMst = mst ? ps.find((p) => mstChuan(p.tax_code) === mst) : undefined;
    const bo = (s: string) => s.toLowerCase().normalize('NFC').replace(/công ty|cổ phần|tnhh|trách nhiệm hữu hạn|cp|chi nhánh|\(việt nam\)|[.,]/g, ' ').replace(/\s+/g, ' ').trim();
    const theoTen = !theoMst && ten ? ps.find((p) => bo(p.name) === bo(ten)) : undefined;
    // [2026-12-03 02:00 PM Nguyễn Văn Thủy] HD — gợi ý gần giống: so TỪ NGUYÊN (không so chuỗi con — "hương" từng khớp "thương"), bỏ từ chung
    // (ngân hàng, thương mại, việt nam…), tên ≤ 3 từ riêng phải khớp đủ, dài hơn cần ≥ 75%; xếp theo mức khớp (đóng góp)
    const chung = /(ngân hàng|thương mại|việt nam|sản xuất|dịch vụ|đầu tư|xuất nhập khẩu|phát triển|tập đoàn|doanh nghiệp|tư nhân|hộ kinh doanh)/g;
    const tuRieng = (s: string) => [...new Set(bo(s).replace(chung, ' ').split(' ').filter((w) => w.length > 1))];
    const tu = tuRieng(ten);
    const ungVien = !theoMst && !theoTen && tu.length ? ps.map((p) => { const n = new Set(tuRieng(p.name)); const khop = tu.filter((w) => n.has(w)).length; return { p, khop, diem: khop / tu.length }; })
      .filter((x) => (tu.length <= 3 ? x.khop === tu.length : x.diem >= 0.75)).sort((a, b) => b.diem - a.diem).slice(0, 5).map(({ p }) => ({ code: p.code, name: p.name, taxCode: p.tax_code ?? '' })) : [];
    const k = theoMst ?? theoTen;
    doiTac = { ten, mst, khop: k ? { code: k.code, name: k.name, theo: theoMst ? 'mst' : 'ten' } : null, ungVien };
  }
  let donViKy: GoiYHeThong['donViKy'] = null;
  if (cm) {
    const ds = donVi ?? await trx.selectFrom('branches').select(['code', 'name', 'tax_code']).where('tenant_id', '=', tenantId).execute();
    const mst = mstChuan(cm.ma_so_chi_nhanh) || mstChuan(cm.mst);
    const k = (mst ? ds.find((d) => d.tax_code && mstChuan(d.tax_code) === mst) : undefined) ?? ds.find((d) => chu(cm.ten).toLowerCase().includes(d.name.toLowerCase()) && d.name.length > 6);
    donViKy = { ten: chu(cm.ten), mst, khop: k ? { code: k.code, name: k.name } : null };
  }
  const vb = (kq.van_ban as J) ?? {};
  const soHd = chu(vb.so).replace(/\s+/g, '');
  const soTrung = Boolean(soHd && !/^[.…/-]*$/.test(soHd) && await trx.selectFrom('dimensions').select('code').where('tenant_id', '=', tenantId).where('kind', '=', 'contract').where('code', '=', soHd).executeTakeFirst());
  const loai = (await loaiChoAi(trx, tenantId)).map((l) => l.code);
  const loaiHopDong = loai.includes(chu(vb.loai_hop_dong_de_xuat)) ? chu(vb.loai_hop_dong_de_xuat) : '';
  // Mã hàng: theo mã, mã vạch, rồi tên trùng khít.
  const bg = (kq.bang_gia as J[]) ?? [];
  const maHang: GoiYHeThong['maHang'] = {};
  if (bg.length) {
    const mas = [...new Set(bg.flatMap((r) => [chu(r.ma), chu(r.ma_vach)]).filter(Boolean))];
    const sp = mas.length ? await trx.selectFrom('products').select(['sku', 'name', 'barcode']).where('tenant_id', '=', tenantId)
      .where((eb) => eb.or([eb('sku', 'in', mas), eb('barcode', 'in', mas)])).execute() : [];
    const ten = new Map<string, { sku: string; name: string }>();
    const canTen = bg.filter((r) => !sp.some((p) => p.sku === chu(r.ma) || (p.barcode && (p.barcode === chu(r.ma_vach) || p.barcode === chu(r.ma))))).map((r) => chu(r.ten).toLowerCase()).filter(Boolean);
    if (canTen.length) for (const p of (await sql<{ sku: string; name: string }>`SELECT sku, name FROM products WHERE tenant_id = ${tenantId} AND lower(name) = ANY(${canTen}::text[])`.execute(trx)).rows) ten.set(p.name.toLowerCase(), p);
    bg.forEach((r, i) => {
      const key = String(chu(r.stt) || i + 1);
      const a = sp.find((p) => p.sku === chu(r.ma));
      const b = !a ? sp.find((p) => p.barcode && (p.barcode === chu(r.ma_vach) || p.barcode === chu(r.ma))) : undefined;
      const c = !a && !b ? ten.get(chu(r.ten).toLowerCase()) : undefined;
      const x = a ?? b ?? c;
      if (x) maHang[key] = { sku: x.sku, name: x.name, theo: a ? 'ma' : b ? 'ma_vach' : 'ten' };
    });
  }
  return { doiTac, donViKy, soTrung, loaiHopDong, maHang };
}

function bam(tep: TepGui[]) {
  const h = createHash('sha256');
  for (const t of tep) { h.update(t.mime); h.update('\0'); h.update(Buffer.from(t.base64, 'base64')); h.update('\0'); }
  return h.digest('hex');
}

export async function nhanDienHopDong(trx: Db, tenantId: string, actor: { id: string; name: string }, input: NhanDienInput) {
  const { cfg, ketNoi } = await layKetNoi(trx, tenantId, actor.name);
  const tep: TepGui[] = input.tep.map((t) => ({ ten: t.ten, mime: t.mime.toLowerCase() === 'image/jpg' ? 'image/jpeg' : t.mime.toLowerCase(), base64: t.base64.replace(/^data:[^,]*,/, '').replace(/\s+/g, '') }));
  const sai = tep.filter((t) => !(MIME_DOC_DUOC as readonly string[]).includes(t.mime));
  if (sai.length) throw Errors.validation(`AI chỉ đọc PDF, PNG, JPG, WEBP, GIF — tệp không đọc được: ${sai.map((t) => t.ten).join(', ')} (ảnh HEIC chụp từ iPhone: chuyển sang JPG)`);
  const kb = tep.map((t) => Math.round(Buffer.byteLength(t.base64, 'base64') / 1024));
  const tongMb = kb.reduce((a, b) => a + b, 0) / 1024;
  if (tongMb > cfg.gioiHanMb) throw Errors.validation(`Tổng dung lượng ${tongMb.toFixed(1)} MB vượt giới hạn ${cfg.gioiHanMb} MB một lượt — tách tệp / giảm độ phân giải ảnh scan`);
  const h = bam(tep);
  const tepLog = tep.map((t, i) => ({ ten: t.ten, mime: t.mime, kb: kb[i]! }));

  // Tệp đã đọc trước đây (6 tháng): dùng lại, không tốn lượt AI.
  if (!input.lamLai) {
    const cu = (await readRunLog<DongNhatKy>(LUONG, { tenantId, since: new Date(Date.now() - 183 * 86_400_000) })).reverse()
      .find((r) => r.data.loai === 'nhan-dien' && r.data.trangThai === 'xong' && r.data.bam === h && r.data.ketQua);
    if (cu) {
      const goiY = await goiYHeThong(trx, tenantId, cu.data.ketQua!);
      await appendRunLog<DongNhatKy>(LUONG, tenantId, { loai: 'dung-lai', nguoi: actor.name, nguoiId: actor.id, ref: cu.id, bam: h, tep: tepLog });
      return { id: cu.id, ketQua: cu.data.ketQua!, goiY, tuBoNho: true, luc: cu.at, moHinh: cu.data.moHinh ?? '', tokenVao: 0, tokenRa: 0, ms: 0, daDungThang: await daDungThang(tenantId), gioiHanThang: cfg.gioiHanThang };
    }
  }
  const dung = await daDungThang(tenantId);
  if (dung >= cfg.gioiHanThang) throw Errors.validation(`Đã dùng hết ${cfg.gioiHanThang} lượt nhận diện của tháng — tăng giới hạn ở Hệ thống › Cấu hình AI`);

  const { b, mau, donVi } = await boiCanh(trx, tenantId, input);
  const heThong = cauLenhHeThong();
  let kq: J | null = null; let raw: KetQuaAi | null = null; let lanGoi = 0; let tokenVao = 0; let tokenRa = 0; let ms = 0;
  try {
    for (const them of ['', '\n\nLƯU Ý: lần trước bạn trả về không phải JSON hợp lệ. Chỉ trả về ĐÚNG MỘT đối tượng JSON, không chữ nào khác.']) {
      lanGoi++;
      raw = await goiAi(ketNoi, { heThong, noiDung: noiDungLuot(b) + them, tep, moHinh: cfg.moHinh, mucSuyNghi: cfg.mucSuyNghi });
      tokenVao += raw.tokenVao; tokenRa += raw.tokenRa; ms += raw.ms;
      kq = layJson(raw.text);
      if (kq) break;
    }
    if (!kq) throw Errors.validation('AI trả kết quả không đúng khuôn JSON hai lần — thử lại, hoặc chọn mô hình khác ở Cấu hình AI');
  } catch (e) {
    await appendRunLog<DongNhatKy>(LUONG, tenantId, { loai: 'nhan-dien', trangThai: 'loi', nguoi: actor.name, nguoiId: actor.id, tep: tepLog, bam: h, nhaCungCap: cfg.nhaCungCap, moHinh: cfg.moHinh, tokenVao, tokenRa, ms, lanGoi, loi: (e as Error).message.slice(0, 1000) });
    throw e;
  }
  const ketQua = chuanHoa(kq);
  const goiY = await goiYHeThong(trx, tenantId, ketQua, donVi);
  // Mẫu học đã khớp văn bản này → đếm số lần dùng.
  const ben = ketQua.cac_ben as J[];
  const vb = ketQua.van_ban as J;
  const dungMau = mau.filter((m) => khopKetQua(m.phamVi, { mst: ben.map((x) => mstChuan(x.mst)).filter(Boolean), loai: chu(vb.loai), chu: `${chu(vb.tieu_de)} ${chu(vb.tom_tat)} ${ben.map((x) => chu(x.ten)).join(' ')}`, maDoiTac: goiY.doiTac?.khop?.code ?? '' }));
  await demDung(trx, tenantId, dungMau.map((m) => m.id));
  const e = await appendRunLog<DongNhatKy>(LUONG, tenantId, {
    loai: 'nhan-dien', trangThai: 'xong', nguoi: actor.name, nguoiId: actor.id, tep: tepLog, bam: h, nhaCungCap: cfg.nhaCungCap, moHinh: raw?.moHinh ?? cfg.moHinh,
    tokenVao, tokenRa, ms, lanGoi, ketQua: cheCaNhan(ketQua), goiY, mauHoc: dungMau.map((m) => m.id),
  });
  return { id: e.id, ketQua, goiY, tuBoNho: false, luc: e.at, moHinh: raw?.moHinh ?? cfg.moHinh, tokenVao, tokenRa, ms, daDungThang: dung + 1, gioiHanThang: cfg.gioiHanThang };
}

/** Ghi nhận kết quả đã được áp vào hợp đồng nào (sau khi người dùng Ghi hợp đồng). */
export async function ghiApDung(tenantId: string, actor: { id: string; name: string }, id: string, hopDong: string, apVao: string[], suaLai: { truong: string; aiDoc: string; dungLa: string }[] = []) {
  const ds = await readRunLog<DongNhatKy>(LUONG, { tenantId, since: new Date(Date.now() - 183 * 86_400_000) });
  if (!ds.some((r) => r.id === id && r.data.loai === 'nhan-dien')) throw Errors.notFound(`lượt nhận diện ${id}`);
  await appendRunLog<DongNhatKy>(LUONG, tenantId, { loai: 'ap-dung', nguoi: actor.name, nguoiId: actor.id, ref: id, hopDong, apVao, ...(suaLai.length ? { suaLai } : {}) });
  return { ok: true };
}

/** Lịch sử: mỗi lượt nhận diện một dòng (kèm hợp đồng đã áp, số lần dùng lại); không kèm JSON kết quả (xem chi tiết riêng). */
export async function lichSu(tenantId: string, q: { tu?: string; den?: string; trangThai?: string; nguoi?: string }) {
  const since = q.tu ? new Date(`${q.tu}T00:00:00`) : new Date(Date.now() - 31 * 86_400_000);
  const het = q.den ? `${q.den}T23:59:59.999` : '9999';
  const ds = (await readRunLog<DongNhatKy>(LUONG, { tenantId, since })).filter((r) => r.at <= het);
  const apDung = new Map<string, { hopDong: string; luc: string; nguoi: string }[]>();
  const dungLai = new Map<string, number>();
  for (const r of ds) {
    if (r.data.loai === 'ap-dung' && r.data.ref) apDung.set(r.data.ref, [...(apDung.get(r.data.ref) ?? []), { hopDong: r.data.hopDong ?? '', luc: r.at, nguoi: r.data.nguoi }]);
    if (r.data.loai === 'dung-lai' && r.data.ref) dungLai.set(r.data.ref, (dungLai.get(r.data.ref) ?? 0) + 1);
  }
  return ds.filter((r) => r.data.loai === 'nhan-dien' && (!q.trangThai || r.data.trangThai === q.trangThai) && (!q.nguoi || r.data.nguoi === q.nguoi)).reverse().map((r) => {
    const vb = (r.data.ketQua?.van_ban ?? {}) as J;
    return {
      id: r.id, luc: r.at, nguoi: r.data.nguoi, trangThai: r.data.trangThai ?? '', tep: r.data.tep ?? [], moHinh: r.data.moHinh ?? '', nhaCungCap: r.data.nhaCungCap ?? '',
      tokenVao: r.data.tokenVao ?? 0, tokenRa: r.data.tokenRa ?? 0, ms: r.data.ms ?? 0, loi: r.data.loi ?? '',
      loaiVanBan: chu(vb.loai), tieuDe: chu(vb.tieu_de), so: chu(vb.so), doiTac: r.data.goiY?.doiTac?.khop?.code ?? r.data.goiY?.doiTac?.ten ?? '',
      canhBao: Array.isArray(r.data.ketQua?.canh_bao) ? (r.data.ketQua!.canh_bao as unknown[]).length : 0,
      apDung: apDung.get(r.id) ?? [], dungLai: dungLai.get(r.id) ?? 0,
    };
  });
}

export async function chiTiet(trx: Db, tenantId: string, id: string) {
  const ds = await readRunLog<DongNhatKy>(LUONG, { tenantId });
  const r = ds.find((x) => x.id === id && x.data.loai === 'nhan-dien');
  if (!r) throw Errors.notFound(`lượt nhận diện ${id}`);
  const goiY = r.data.ketQua ? await goiYHeThong(trx, tenantId, r.data.ketQua) : null;
  return { id: r.id, luc: r.at, ...r.data, goiY, khung: KHUNG };
}

// [2026-12-02 03:00 PM Nguyễn Văn Thủy] HD — tài liệu 32 GĐ2: GẮN VĂN BẢN RỜI (phụ lục, thông báo chương trình, báo giá) vào hợp đồng gốc — lưu ở extra.aiPhuLuc
// của hợp đồng (tối đa 30 văn bản), không đổi điều khoản đã duyệt (đổi điều khoản vẫn qua phụ lục có duyệt); ghi nhận vào nhật ký nhận diện (đóng góp)
export interface VanBanGan { id: string; luc: string; ganLuc: string; ganBoi: string; loai: string; tieuDe: string; so: string; ketQua: J; /** Phụ lục nháp tự lập từ văn bản (bảng contract_appendices → sổ chứng từ). */ phuLuc?: { id: string; so: string; soThayDoi: number } | null; phuLucLoi?: string }

// [2026-12-02 04:00 PM Nguyễn Văn Thủy] HD — tài liệu 32 GĐ2: PHỤ LỤC SCAN → PHỤ LỤC NHÁP THẬT — đối chiếu nội dung AI đọc với hợp đồng đang hiệu lực,
// chỉ lấy trường khác giá trị hiện có, ghi bằng saveAppendix (đi sổ chứng từ qua trigger 0188, duyệt như phụ lục lập tay) (đóng góp)
const soDuong = (v: unknown) => { const x = so(v); return x != null && x > 0 ? x : null; };
export function thayDoiTuPhuLuc(kq: J, hd: J): AppendixInput['changes'] {
  const hl = (kq.hieu_luc ?? {}) as J; const gt = (kq.gia_tri ?? {}) as J; const tt = (kq.thanh_toan ?? {}) as J;
  const gh = (kq.giao_hang ?? {}) as J; const dt = (gh.doi_tra ?? {}) as J; const ct = (kq.che_tai ?? {}) as J;
  const tong = soDuong(gt.tong); const ts = so(gt.thue_suat) ?? 0;
  const ung: Record<string, unknown> = {
    endDate: /^\d{4}-\d{2}-\d{2}$/.test(chu(hl.den)) ? chu(hl.den) : null,
    value: tong == null ? null : Math.round(gt.gom_thue === true && ts > 0 ? tong / (1 + ts / 100) : tong),
    paymentTermDays: soDuong(tt.han_ngay), deposit: soDuong(gt.dat_coc), deliveryPlace: chu(gh.dia_diem) || null,
    returnPct: soDuong(dt.pct), returnDays: soDuong(dt.ngay), penaltyPct: soDuong(ct.phat_pct), lateInterestPct: soDuong(ct.lai_cham_tra_pct_nam),
  };
  const out: AppendixInput['changes'] = [];
  for (const [field, v] of Object.entries(ung)) {
    if (v == null || !APPENDIX_FIELDS[field]) continue;
    const max = APPENDIX_FIELDS[field]!.max;
    if (typeof v === 'number' && max !== undefined && v > max) continue;
    if (String(hd[field] ?? '') === String(v)) continue;
    out.push({ field, value: v as string | number });
  }
  const dk = ((kq.dieu_khoan ?? []) as J[]).map((d) => ({ title: [chu(d.so), chu(d.tieu_de)].filter(Boolean).join('. ').slice(0, 200), content: chu(d.tom_tat).slice(0, 2000) })).filter((d) => d.title && d.content);
  if (dk.length) {
    const cu = (Array.isArray(hd.otherTerms) ? hd.otherTerms : []) as { title: string; content: string }[];
    const moi = dk.filter((d) => !cu.some((c) => c.title === d.title && c.content === d.content));
    if (moi.length) out.push({ field: 'otherTerms', value: [...cu, ...moi].slice(0, 100) });
  }
  return out.slice(0, 30);
}
function loaiPhuLuc(changes: AppendixInput['changes']): AppendixInput['kind'] {
  const f = new Set(changes.map((c) => c.field));
  if ([...f].every((x) => x === 'endDate')) return 'thoi-han';
  if ([...f].every((x) => x === 'value' || x === 'deposit')) return 'gia-tri';
  if ([...f].every((x) => x === 'paymentTermDays' || x === 'lateInterestPct')) return 'thanh-toan';
  return 'dieu-khoan';
}
export async function ganVaoHopDong(trx: Db, tenantId: string, actor: { id: string; name: string }, id: string, hopDong: string) {
  const r = (await readRunLog<DongNhatKy>(LUONG, { tenantId })).find((x) => x.id === id && x.data.loai === 'nhan-dien' && x.data.trangThai === 'xong');
  if (!r?.data.ketQua) throw Errors.notFound(`lượt nhận diện ${id}`);
  const c = await trx.selectFrom('dimensions').select(['extra', 'name']).where('tenant_id', '=', tenantId).where('kind', '=', 'contract').where('code', '=', hopDong).executeTakeFirst();
  if (!c) throw Errors.notFound(`hợp đồng ${hopDong}`);
  const x = (c.extra ?? {}) as J;
  if (x.status === 'cancelled' || x.status === 'liquidated') throw Errors.conflict(`Hợp đồng ${hopDong} đã huỷ / thanh lý — không gắn thêm văn bản`);
  const ds = (Array.isArray(x.aiPhuLuc) ? x.aiPhuLuc : []) as VanBanGan[];
  if (ds.some((d) => d.id === id)) throw Errors.conflict(`Văn bản này đã gắn vào hợp đồng ${hopDong}`);
  if (ds.length >= 30) throw Errors.validation(`Hợp đồng ${hopDong} đã gắn 30 văn bản — tối đa 30`);
  const vb = (r.data.ketQua.van_ban ?? {}) as J;
  const moi: VanBanGan = { id, luc: r.at, ganLuc: new Date().toISOString(), ganBoi: actor.name, loai: chu(vb.loai), tieuDe: chu(vb.tieu_de), so: chu(vb.so), ketQua: r.data.ketQua, phuLuc: null };
  // Phụ lục gắn vào hợp đồng đang hiệu lực → tự lập phụ lục nháp với các trường thay đổi (không đủ điều kiện thì vẫn gắn, ghi lý do)
  if (moi.loai === 'phu_luc') {
    const changes = thayDoiTuPhuLuc(r.data.ketQua, { ...x, name: c.name ?? '' });
    if ((x.status ?? 'active') !== 'active') moi.phuLucLoi = 'Hợp đồng chưa hiệu lực — sửa thẳng hợp đồng theo nội dung phụ lục';
    else if (!changes.length) moi.phuLucLoi = 'Không thấy nội dung khác hợp đồng để lập phụ lục';
    else {
      const hl = (r.data.ketQua.hieu_luc ?? {}) as J; const ngay = [chu(hl.tu), chu(vb.ngay_ky)].find((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)) ?? new Date().toISOString().slice(0, 10);
      const ly = `Theo ${moi.tieuDe || 'phụ lục'}${moi.so ? ` số ${moi.so}` : ''}${chu(vb.ngay_ky) ? ` ký ${chu(vb.ngay_ky)}` : ''} (nhận diện từ bản scan)`.slice(0, 1000);
      try {
        const pl = await saveAppendix(trx, tenantId, actor, { contractCode: hopDong, kind: loaiPhuLuc(changes), effectiveDate: ngay, changes, reason: ly });
        moi.phuLuc = { id: pl.id, so: String((pl as { appendixNo?: string }).appendixNo ?? ''), soThayDoi: changes.length };
      } catch (e) { moi.phuLucLoi = e instanceof Error ? e.message : String(e); }
    }
  }
  if (JSON.stringify(moi).length > 400_000) throw Errors.validation('Kết quả nhận diện quá lớn để gắn (tối đa 400 KB)');
  await writeContractExtra(trx, tenantId, hopDong, { ...x, aiPhuLuc: [...ds, moi], updatedAt: new Date().toISOString(), updatedBy: actor.name });
  await appendRunLog<DongNhatKy>(LUONG, tenantId, { loai: 'ap-dung', nguoi: actor.name, nguoiId: actor.id, ref: id, hopDong, apVao: ['gan-van-ban'] });
  return { hopDong, soVanBan: ds.length + 1, phuLuc: moi.phuLuc, phuLucLoi: moi.phuLucLoi ?? '' };
}

// [2026-12-02 03:00 PM Nguyễn Văn Thủy] HD — tài liệu 32 GĐ2: GỢI Ý MẪU HỌC — gom các lần người dùng sửa ô AI đọc sai (lưu tự động khi áp vào hợp đồng)
// theo đối tác (MST) × loại văn bản; mẫu học đã có cùng phạm vi thì báo để cập nhật thay vì tạo mới (đóng góp)
export async function goiYMauHoc(trx: Db, tenantId: string) {
  const ds = await readRunLog<DongNhatKy>(LUONG, { tenantId, since: new Date(Date.now() - 183 * 86_400_000) });
  const goc = new Map(ds.filter((r) => r.data.loai === 'nhan-dien').map((r) => [r.id, r]));
  const nhom = new Map<string, { mst: string; doiTac: string; loaiVanBan: string; suaLai: { truong: string; aiDoc: string; dungLa: string }[]; lan: number; gan: string }>();
  for (const r of ds) {
    if (r.data.loai !== 'ap-dung' || !r.data.suaLai?.length || !r.data.ref) continue;
    const g = goc.get(r.data.ref);
    const ben = ((g?.data.ketQua?.cac_ben ?? []) as J[]).find((b) => b.phia === 'doi_tac');
    const mst = mstChuan(ben?.mst); const loai = chu((g?.data.ketQua?.van_ban as J | undefined)?.loai);
    const k = `${mst}|${loai}`;
    const x = nhom.get(k) ?? { mst, doiTac: chu(ben?.ten), loaiVanBan: loai, suaLai: [], lan: 0, gan: r.at };
    x.lan++; x.gan = r.at > x.gan ? r.at : x.gan;
    for (const s of r.data.suaLai) if (!x.suaLai.some((y) => y.truong === s.truong && y.dungLa === s.dungLa)) x.suaLai.push(s);
    nhom.set(k, x);
  }
  const mau = await dsMauHoc(trx, tenantId);
  // mẫu cùng MST: ưu tiên đúng loại văn bản, rồi mẫu áp mọi loại
  const cungMst = (m: (typeof mau)[number], mst: string) => (m.phamVi.mst ? mstChuan(m.phamVi.mst) === mst : !mst);
  return [...nhom.values()].sort((a, b) => b.gan.localeCompare(a.gan)).map((x) => ({ ...x,
    mauCo: (mau.find((m) => cungMst(m, x.mst) && (m.phamVi.loaiVanBan || '') === x.loaiVanBan) ?? mau.find((m) => cungMst(m, x.mst) && !m.phamVi.loaiVanBan))?.id ?? null }));
}
