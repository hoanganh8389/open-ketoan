// @bizcity-layer D modules/mua-hang
// [2026-12-03 06:30 PM Nguyễn Văn Thủy] MH22 — xử lý hoá đơn đầu vào: kiểm tra hợp lệ, phân loại mua hàng / dịch vụ, chứng từ hạch toán đã lập, tuỳ chọn lập chứng từ (đóng góp)
/**
 * XỬ LÝ HOÁ ĐƠN ĐẦU VÀO (MH22, tài liệu docs/nghiep-vu/35-xu-ly-hoa-don-dau-vao.md):
 *   kiemTraHoaDon     kết quả kiểm tra theo nhóm (người mua, người bán, thông tin chung, hàng hoá, tính toán, cơ quan thuế) — chỉ ghi điều kiểm được
 *   phanLoaiHoaDon    Mua hàng (có dòng nhận diện ra mặt hàng) / Mua dịch vụ; người dùng đổi được (data.phanLoai)
 *   chungTuHachToan   chứng từ nghiệp vụ khác / phiếu chi / UNC có dòng ghi số hoá đơn này (cùng MST người bán hoặc cùng NCC)
 *   tuỳ chọn lập chứng từ: mục cấu hình riêng 'purchaseInvoicePosting' của đơn vị
 */
import { sql } from 'kysely';
import { z } from 'zod';
import { nameKey, unitKey, type SupplierInvoice } from '@bizcity/mua-hang-domain';
import { writeTenantSection } from '@bizcity/platform/core/settings';
import type { Db } from '../../db/client.js';
import { Errors } from '../../core/errors.js';
import { logEvents } from './log.js';
import { mstNhan } from './mst-nhan-hoa-don.js';
import { documents } from '../../core/documents.js';
import { kiemChuKyHoaDon, PHIEN_BAN_CHU_KY, type ChuKySo, type KetQuaChuKy } from './chu-ky-hoa-don.js';

/* ------------------------------------------------------------------ kiểm tra hợp lệ */

export type KetQua = 'dat' | 'loi' | 'canh_bao' | 'chua_kiem';
export interface MucKiem { muc: string; kq: KetQua; ghiChu?: string }
export interface NhomKiem { nhom: string; kq: KetQua; muc: MucKiem[] }
export type TrangThaiKiem = 'hop_le' | 'khong_hop_le' | 'can_xem';

const gop = (ms: MucKiem[]): KetQua => (ms.some((m) => m.kq === 'loi') ? 'loi' : ms.some((m) => m.kq === 'canh_bao') ? 'canh_bao' : ms.every((m) => m.kq === 'chua_kiem') ? 'chua_kiem' : 'dat');
const chuan = (s: string) => s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const mstGoc = (s: string) => s.replace(/\s/g, '').split('-')[0] ?? '';
const THUE_HOP_LE = new Set([0, 5, 8, 10]);

export interface NguCanhKiem {
  /** Danh sách MST nhận hoá đơn đang áp (rỗng = chưa cấu hình). */
  mstNhan: string[];
  /** NCC trong danh mục theo mã: tên, MST. */
  ncc?: { name: string; taxCode: string | null } | null;
}

export async function nguCanhKiem(trx: Db, tenantId: string): Promise<Omit<NguCanhKiem, 'ncc'>> {
  const m = await mstNhan(trx, tenantId);
  return { mstNhan: m.effective };
}

/** Kết quả kiểm tra một hoá đơn. Không có dữ liệu để kiểm thì "chưa kiểm" — không coi là đạt. */
export function kiemTraHoaDon(inv: SupplierInvoice, ctx: NguCanhKiem): { trangThai: TrangThaiKiem; nhom: NhomKiem[]; loi: string[] } {
  const d = (inv.data ?? {}) as Record<string, any>;
  const gdt = (d.gdt ?? {}) as { tthai?: number; ttxly?: number };
  const nhom: NhomKiem[] = [];

  // Người mua
  const buyer = mstGoc(inv.buyerTaxCode || '');
  nhom.push({ nhom: 'Thông tin người mua', kq: 'dat', muc: [
    !buyer ? { muc: 'Mã số thuế người mua', kq: 'canh_bao', ghiChu: 'Hoá đơn không ghi MST người mua' }
      : !ctx.mstNhan.length ? { muc: 'Đúng mã số thuế người mua', kq: 'chua_kiem', ghiChu: 'Chưa khai MST nhận hoá đơn' }
        : ctx.mstNhan.some((m) => mstGoc(m) === buyer || m === inv.buyerTaxCode) ? { muc: 'Đúng mã số thuế người mua', kq: 'dat' }
          : { muc: 'Đúng mã số thuế người mua', kq: 'loi', ghiChu: `MST ${inv.buyerTaxCode} không thuộc danh sách MST nhận hoá đơn` },
    d.buyerName ? { muc: 'Có tên người mua', kq: 'dat', ghiChu: String(d.buyerName) } : { muc: 'Có tên người mua', kq: 'chua_kiem' },
  ] });

  // Người bán
  const sellerMst = (inv.sellerTaxCode || '').trim();
  const nccMst = (ctx.ncc?.taxCode ?? '').trim();
  const tenKhop = ctx.ncc ? chuan(ctx.ncc.name) === chuan(inv.sellerName || '') : false;
  nhom.push({ nhom: 'Thông tin người bán', kq: 'dat', muc: [
    !sellerMst ? { muc: 'Có mã số thuế người bán', kq: 'loi', ghiChu: 'Hoá đơn không ghi MST người bán' }
      : !/^\d{10}(-\d{3})?$/.test(sellerMst) ? { muc: 'Mã số thuế người bán đúng khuôn', kq: 'loi', ghiChu: sellerMst }
        : { muc: 'Mã số thuế người bán đúng khuôn', kq: 'dat', ghiChu: sellerMst },
    !ctx.ncc ? { muc: 'Người bán có trong danh mục NCC', kq: 'canh_bao', ghiChu: 'Chưa có NCC trong danh mục' }
      : nccMst && mstGoc(nccMst) !== mstGoc(sellerMst) ? { muc: 'Khớp MST nhà cung cấp', kq: 'canh_bao', ghiChu: `NCC ${inv.partnerCode} khai MST ${nccMst}` }
        : { muc: 'Khớp nhà cung cấp trong danh mục', kq: 'dat', ghiChu: tenKhop ? inv.partnerCode : `${inv.partnerCode} — tên trong danh mục: ${ctx.ncc.name}` },
    { muc: 'Người bán đang hoạt động', kq: 'chua_kiem', ghiChu: 'Cần tra cứu người nộp thuế' },
  ] });

  // Thông tin chung
  nhom.push({ nhom: 'Thông tin chung', kq: 'dat', muc: [
    { muc: 'Có số hoá đơn', kq: inv.no ? 'dat' : 'loi' },
    { muc: 'Có ký hiệu, mẫu số', kq: inv.series ? 'dat' : 'canh_bao', ghiChu: [inv.form, inv.series].filter(Boolean).join(' - ') || 'Thiếu ký hiệu' },
    { muc: 'Có ngày hoá đơn', kq: /^\d{4}-\d{2}-\d{2}$/.test(inv.date) ? 'dat' : 'loi' },
    d.mccqt ? { muc: 'Có mã của cơ quan thuế', kq: 'dat', ghiChu: String(d.mccqt) } : { muc: 'Có mã của cơ quan thuế', kq: inv.series?.[0] === 'K' ? 'dat' : 'chua_kiem', ghiChu: inv.series?.[0] === 'K' ? 'Hoá đơn không mã' : undefined },
    { muc: 'Đơn vị tiền tệ', kq: 'dat', ghiChu: String(d.currency || 'VND') },
  ] });

  // Hàng hoá
  const ls = inv.lines ?? [];
  const thieuTen = ls.filter((l) => !String(l.nccName ?? '').trim()).length;
  const thueLa = ls.filter((l) => l.taxRate !== null && l.taxRate !== undefined && !THUE_HOP_LE.has(Number(l.taxRate))).length;
  nhom.push({ nhom: 'Thông tin hàng hoá, dịch vụ', kq: 'dat', muc: ls.length ? [
    { muc: 'Đủ tên hàng hoá, dịch vụ', kq: thieuTen ? 'loi' : 'dat', ghiChu: thieuTen ? `${thieuTen} dòng thiếu tên` : undefined },
    { muc: 'Đủ đơn vị tính', kq: ls.some((l) => !l.isGift && l.qty && !String(l.nccUnit ?? '').trim()) ? 'canh_bao' : 'dat' },
    { muc: 'Đủ số lượng, đơn giá, thành tiền', kq: ls.some((l) => !l.isGift && !l.amount) ? 'canh_bao' : 'dat' },
    { muc: 'Thuế suất hợp lệ', kq: thueLa ? 'loi' : 'dat', ghiChu: thueLa ? `${thueLa} dòng thuế suất lạ` : undefined },
  ] : [{ muc: 'Có dòng hàng hoá, dịch vụ', kq: 'canh_bao', ghiChu: 'Hoá đơn không có chi tiết dòng (hoá đơn không mã theo bảng tổng hợp)' }] });

  // Tính toán
  if (ls.length) {
    const tien = ls.reduce((s, l) => s + (Number(l.amount) || 0), 0);
    const thue = ls.reduce((s, l) => s + (Number(l.taxAmount) || 0), 0);
    const lechDong = ls.filter((l) => !l.isGift && l.qty && l.price && Math.abs(l.qty * l.price - (l.discountAmount || 0) - l.amount) > Math.max(1, Math.abs(l.amount) * 0.001)).length;
    const lechTien = Math.abs(tien - inv.totalBeforeTax) > 10;
    const lechThue = Math.abs(thue - inv.totalTax) > 10;
    const lechTong = Math.abs(inv.totalBeforeTax + inv.totalTax - (inv.totalDiscount || 0) - inv.total) > 10 && Math.abs(inv.totalBeforeTax + inv.totalTax - inv.total) > 10;
    nhom.push({ nhom: 'Tính toán số liệu', kq: 'dat', muc: [
      { muc: 'Thành tiền từng dòng = SL × đơn giá', kq: lechDong ? 'canh_bao' : 'dat', ghiChu: lechDong ? `${lechDong} dòng lệch` : undefined },
      { muc: 'Cộng dòng = tổng tiền hàng', kq: lechTien ? 'loi' : 'dat', ghiChu: lechTien ? `Cộng dòng ${tien.toLocaleString('vi-VN')}, hoá đơn ghi ${inv.totalBeforeTax.toLocaleString('vi-VN')}` : undefined },
      { muc: 'Cộng thuế dòng = tiền thuế', kq: lechThue ? 'loi' : 'dat', ghiChu: lechThue ? `Cộng dòng ${thue.toLocaleString('vi-VN')}, hoá đơn ghi ${inv.totalTax.toLocaleString('vi-VN')}` : undefined },
      { muc: 'Tổng thanh toán = tiền hàng + thuế', kq: lechTong ? 'loi' : 'dat' },
    ] });
  }

  // Cơ quan thuế
  const t = Number(gdt.tthai);
  const NHAN: Record<number, [string, KetQua]> = { 1: ['Hoá đơn gốc', 'dat'], 2: ['Hoá đơn thay thế', 'dat'], 3: ['Hoá đơn điều chỉnh', 'dat'], 4: ['Đã bị thay thế — không dùng để hạch toán', 'loi'], 5: ['Đã bị điều chỉnh', 'canh_bao'], 6: ['Đã bị huỷ — không dùng để hạch toán', 'loi'] };
  nhom.push({ nhom: 'Kiểm tra với cơ quan thuế', kq: 'dat', muc: [
    NHAN[t] ? { muc: 'Trạng thái trên cổng thuế', kq: NHAN[t]![1], ghiChu: NHAN[t]![0] } : { muc: 'Trạng thái trên cổng thuế', kq: 'chua_kiem', ghiChu: inv.source === 'api' ? undefined : 'Hoá đơn nhập tay / Excel, chưa đối chiếu cổng thuế' },
    ...mucChuKy(inv, d.chuKy as KetQuaChuKy | undefined),
    ...mucDoiChieuAi(inv, d.doiChieuAi as { khop: boolean; lech: string[] } | undefined),
  ] });

  for (const n of nhom) n.kq = gop(n.muc);
  const loi = nhom.flatMap((n) => n.muc.filter((m) => m.kq === 'loi').map((m) => `${m.muc}${m.ghiChu ? `: ${m.ghiChu}` : ''}`));
  const trangThai: TrangThaiKiem = loi.length ? 'khong_hop_le' : nhom.some((n) => n.kq === 'canh_bao') ? 'can_xem' : 'hop_le';
  return { trangThai, nhom, loi };
}

/* ------------------------------------------------------------------ chữ ký số */

const ngay = (s: string | null) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '?');
function mucMotChuKy(ten: string, c: ChuKySo, coMst: boolean): MucKiem[] {
  const ra: MucKiem[] = [];
  const ai = [c.nguoiKy, c.maSo ? `MST ${c.maSo}` : '', c.noiCap ? `cấp bởi ${c.noiCap}` : ''].filter(Boolean).join(' · ');
  // [2026-12-03 05:40 PM Nguyễn Văn Thủy] MH22 — chỉ báo Lỗi khi chắc chắn sai (nội dung bị sửa / chữ ký không khớp chứng thư);
  // không kiểm được (định dạng/thuật toán lạ) thì Cần xem, không đánh hoá đơn "Không hợp lệ" oan (đóng góp)
  const loai = c.loaiLoi ?? (/^Không kiểm được/.test(c.lyDo ?? '') ? 'chua_xac_minh' : undefined);
  ra.push(c.toanVen && c.phuHoaDon ? { muc: `Chữ ký số ${ten} hợp lệ`, kq: 'dat', ghiChu: ai }
    : loai === 'chua_xac_minh' ? { muc: `Chữ ký số ${ten}`, kq: 'canh_bao', ghiChu: 'Chưa xác minh được chữ ký — xem chữ ký trên bản PDF hoặc tra cứu trên cổng thuế' }
      : { muc: `Chữ ký số ${ten}`, kq: 'loi', ghiChu: c.lyDo ?? 'Không hợp lệ' });
  if (coMst && c.khopMaSo === false) ra.push({ muc: 'Chứng thư số đúng người bán', kq: 'loi', ghiChu: `MST trong chứng thư ${c.maSo ?? '(không có)'} khác MST người bán` });
  if (c.conHanKhiKy === false) ra.push({ muc: `Chứng thư số ${ten} còn hạn khi ký`, kq: 'loi', ghiChu: `Ký lúc ${ngay(c.thoiDiemKy)}, chứng thư hiệu lực ${ngay(c.hieuLucTu)}–${ngay(c.hieuLucDen)}` });
  return ra;
}
/** Mục kiểm chữ ký số từ kết quả đã lưu (data.chuKy). Chưa có XML / chưa kiểm thì ghi rõ, không coi là đạt. */
function mucChuKy(inv: SupplierInvoice, ck: KetQuaChuKy | undefined): MucKiem[] {
  if (!ck) return [{ muc: 'Chữ ký số người bán', kq: 'chua_kiem', ghiChu: inv.source === 'api' ? 'Chưa kiểm được — chưa đọc được tệp XML của hoá đơn' : inv.source === 'ai' ? 'Nhập từ PDF / ảnh (AI đọc) — kiểm được khi có XML của hoá đơn' : 'Hoá đơn nhập thủ công / Excel, không có XML' }];
  if (ck.loi && !ck.nguoiBan) return [{ muc: 'Chữ ký số người bán', kq: 'canh_bao', ghiChu: ck.loi }];
  const ra: MucKiem[] = ck.nguoiBan ? mucMotChuKy('người bán', ck.nguoiBan, true) : [{ muc: 'Chữ ký số người bán', kq: 'loi', ghiChu: 'XML không có chữ ký người bán' }];
  const s = String(inv.series ?? '').toUpperCase();
  const coMa = s.startsWith('C');
  const mayTinhTien = coMa && s[3] === 'M';
  if (ck.cqt) ra.push(...mucMotChuKy('cơ quan thuế', ck.cqt, false));
  else ra.push({ muc: 'Chữ ký số cơ quan thuế', kq: coMa && !mayTinhTien ? 'canh_bao' : 'dat', ghiChu: !coMa ? 'Hoá đơn không mã: không có chữ ký cơ quan thuế (đúng quy định)' : mayTinhTien ? 'Hoá đơn khởi tạo từ máy tính tiền: không có chữ ký cơ quan thuế' : 'XML chưa có chữ ký cơ quan thuế — có thể là bản trước khi cấp mã, nên tải lại XML' });
  ra.push({ muc: 'Chuỗi chứng thư, tình trạng thu hồi', kq: 'chua_kiem', ghiChu: 'Cần tra cứu nhà cung cấp chữ ký số' });
  return ra;
}

// [2026-12-03 06:30 PM Nguyễn Văn Thủy] MH22 — hoá đơn nhập từ PDF / ảnh (AI đọc): chưa có XML thì nhắc đối chiếu; XML về rồi thì báo khớp / lệch từng chỗ (đóng góp)
function mucDoiChieuAi(inv: SupplierInvoice, dc: { khop: boolean; lech: string[] } | undefined): MucKiem[] {
  if (inv.source !== 'ai') return [];
  if (!dc) return [{ muc: 'Đối chiếu bản AI đọc với XML cơ quan thuế', kq: 'canh_bao', ghiChu: 'Chưa có XML — khi cổng thuế có hoá đơn này, phần mềm tự đối chiếu' }];
  return dc.khop ? [{ muc: 'Bản AI đọc khớp XML cơ quan thuế', kq: 'dat', ghiChu: 'Ký hiệu, ngày, MST, tiền hàng, thuế, tổng, số dòng' }]
    : [{ muc: 'Bản AI đọc lệch XML cơ quan thuế', kq: 'loi', ghiChu: `${dc.lech.join('; ')} — sửa hoá đơn theo XML` }];
}

/**
 * Hoá đơn chưa có kết quả chữ ký (nhận trước khi có tính năng) mà có tệp XML: đọc tệp, kiểm, lưu vào data.chuKy.
 * Lỗi đọc tệp (tệp không còn trên ổ…) thì bỏ qua — lần mở sau thử lại.
 */
export async function boSungChuKy(trx: Db, tenantId: string, inv: SupplierInvoice): Promise<SupplierInvoice> {
  const cu = (inv.data as Record<string, unknown> | undefined)?.chuKy as KetQuaChuKy | undefined;
  // Kết quả kiểm theo cách cũ (phienBan nhỏ hơn) thì kiểm lại.
  if ((cu && (cu.phienBan ?? 0) >= PHIEN_BAN_CHU_KY) || !inv.id) return inv;
  const tep = await trx.selectFrom('document_attachments').select(['id']).where('tenant_id', '=', tenantId).where('doc_ref', '=', `mua-hang.invoice:${inv.id}`).where('archived_at', 'is', null)
    .where(sql<boolean>`lower(file_name) like '%.xml'`).orderBy('id', 'desc').executeTakeFirst();
  if (!tep) return inv;
  let xml: string;
  try { xml = (await documents.readAttachment(trx, tenantId, String(tep.id))).data.toString('utf8').replace(/^﻿/, ''); } catch { return inv; } // nuot-loi: tệp XML không đọc được (không còn trên ổ) — để "chưa kiểm", lần mở sau thử lại
  const chuKy = kiemChuKyHoaDon(xml, inv.sellerTaxCode);
  // Cùng lượt đọc XML: bổ sung dòng KKKNT cho hoá đơn nhận trước khi phân biệt KKKNT / KCT.
  const { dongKkkntXml } = await import('./hoa-don-xml.js'); // nạp lúc chạy: hoa-don-xml → hoa-don → xu-ly-hoa-don (tránh vòng nạp)
  const kkknt = dongKkkntXml(xml);
  const data = { ...(inv.data ?? {}), chuKy, ...(kkknt?.length ? { kkknt } : {}) };
  await trx.updateTable('supplier_invoices').set({ data: JSON.stringify(data) }).where('tenant_id', '=', tenantId).where('id', '=', inv.id).execute();
  return { ...inv, data };
}

/* ------------------------------------------------------------------ phân loại */

export type PhanLoai = 'hang' | 'dich_vu';
// [2026-12-04 06:43 PM Nguyễn Văn Thủy] MH22 — ranh giới từ theo chữ Unicode: mốc từ ASCII chỉ hiểu chữ ASCII nên "điện năng", "phí" không khớp (hoá đơn điện bị xếp mua hàng) (đóng góp)
const TU_DICH_VU = /(?<![\p{L}\p{N}])(điện(?!\s*thoại)|phí|cước|dịch vụ|thuê|tiền điện|tiền nước|điện năng|bảo hiểm|quảng cáo|vận chuyển|giao hàng|sửa chữa|bảo trì|bảo dưỡng|tư vấn|phần mềm|thuê bao|internet|viễn thông|lắp đặt|vệ sinh|phát chuyển|đào tạo|hoa hồng|kiểm định|xét nghiệm|in ấn)(?![\p{L}\p{N}])/iu;

/** Tự suy: có dòng nhận diện ra mặt hàng → mua hàng; mọi dòng chưa nhận diện mà tên mang chữ dịch vụ → dịch vụ. Người dùng đã chọn thì theo người dùng. */
// [2026-12-09 10:45 AM Nguyễn Văn Thủy] MH22 — dòng đã ghép MÃ DỊCH VỤ (nhóm Dịch vụ) không làm hoá đơn thành mua hàng: mọi dòng đã ghép đều là mã dịch vụ
//   → hoá đơn dịch vụ (trước đây ghép mã dịch vụ xong, lần lập sau bị gợi ý nhầm sang mua hàng hoá) (đóng góp)
export function phanLoaiHoaDon(inv: Pick<SupplierInvoice, 'data' | 'lines'>, coPhieuNhap: boolean, maDichVu?: ReadonlySet<string>): { phanLoai: PhanLoai; tuChon: boolean } {
  const chon = (inv.data as Record<string, unknown> | undefined)?.phanLoai;
  if (chon === 'hang' || chon === 'dich_vu') return { phanLoai: chon, tuChon: true };
  if (coPhieuNhap) return { phanLoai: 'hang', tuChon: false };
  const ghep = inv.lines.filter((l) => l.sku);
  if (ghep.length && maDichVu && ghep.every((l) => maDichVu.has(l.sku!))) return { phanLoai: 'dich_vu', tuChon: false };
  if (ghep.length) return { phanLoai: 'hang', tuChon: false };
  const ls = inv.lines.filter((l) => String(l.nccName ?? '').trim());
  const dv = ls.filter((l) => TU_DICH_VU.test(l.nccName));
  return { phanLoai: ls.length && dv.length * 2 >= ls.length ? 'dich_vu' : 'hang', tuChon: false };
}

/* ------------------------------------------------------------------ chứng từ hạch toán */

export interface ChungTuGan { id: string; docType: string; docNo: string; docDate: string; status: string; total: number }
const soHd = (s: string) => s.replace(/^0+/, '').trim();

/**
 * Chứng từ tiền / nghiệp vụ khác đã ghi số hoá đơn (dòng có invoiceNo) của các hoá đơn trong danh sách. Khớp khi cùng số hoá đơn
 * (bỏ số 0 đầu) VÀ (cùng MST người bán trên dòng, hoặc cùng NCC). Phiếu đã huỷ không tính.
 */
export async function chungTuHachToan(trx: Db, tenantId: string, invs: Pick<SupplierInvoice, 'id' | 'no' | 'series' | 'date' | 'partnerCode' | 'sellerTaxCode'>[]): Promise<Map<string, ChungTuGan[]>> {
  const out = new Map<string, ChungTuGan[]>();
  if (!invs.length) return out;
  const tu = invs.reduce((m, x) => (x.date < m ? x.date : m), invs[0]!.date);
  const rows = await sql<{ id: string; doc_type: string; doc_no: string; doc_date: string; status: string; total: string; partner_code: string | null; lines: unknown }>`
    SELECT e.id::text AS id, e.doc_type, e.doc_no, to_char(e.doc_date, 'YYYY-MM-DD') AS doc_date, e.status, e.total::text AS total, p.code AS partner_code, e.payload->'lines' AS lines
    FROM accounting_events e LEFT JOIN partners p ON p.id = e.partner_id
    WHERE e.tenant_id = ${tenantId} AND e.doc_type IN ('manual', 'payment', 'bank_payment') AND e.status <> 'cancelled'
      AND e.doc_date >= ${tu}::date - 31 AND jsonb_path_exists(e.payload, '$.lines[*].invoiceNo')`.execute(trx);
  type Dong = { invoiceNo?: string; invoiceSerial?: string; invoicePartnerTaxCode?: string; partnerCode?: string };
  const theoSo = new Map<string, { r: (typeof rows.rows)[number]; l: Dong }[]>();
  for (const r of rows.rows) for (const l of (Array.isArray(r.lines) ? r.lines : []) as Dong[]) {
    const k = soHd(String(l.invoiceNo ?? ''));
    if (!k) continue;
    theoSo.set(k, [...(theoSo.get(k) ?? []), { r, l }]);
  }
  for (const inv of invs) {
    const ung = (theoSo.get(soHd(inv.no)) ?? []).filter(({ r, l }) => {
      if (l.invoiceSerial && inv.series && l.invoiceSerial.toUpperCase() !== inv.series.toUpperCase()) return false;
      const mst = (l.invoicePartnerTaxCode ?? '').trim();
      if (mst) return mstGoc(mst) === mstGoc(inv.sellerTaxCode || '');
      return (l.partnerCode || r.partner_code) === inv.partnerCode;
    });
    const seen = new Set<string>();
    const ds: ChungTuGan[] = [];
    for (const { r } of ung) if (!seen.has(r.id)) { seen.add(r.id); ds.push({ id: r.id, docType: r.doc_type, docNo: r.doc_no, docDate: r.doc_date, status: r.status, total: Number(r.total) }); }
    if (ds.length) out.set(inv.id!, ds);
  }
  return out;
}

/* ------------------------------------------------------------------ đánh dấu */

export const danhDauSchema = z.object({
  hachToan: z.boolean().optional().describe('Đánh dấu hoá đơn đã hạch toán ở nơi khác (true) / bỏ đánh dấu (false)'),
  phanLoai: z.enum(['hang', 'dich_vu']).nullable().optional().describe('Phân loại do người dùng chọn; null = để phần mềm tự suy'),
});

export async function danhDauHoaDon(trx: Db, tenantId: string, actor: string, id: string, input: z.infer<typeof danhDauSchema>) {
  const cur = await trx.selectFrom('supplier_invoices').select(['data', 'invoice_series', 'invoice_no', 'partner_code']).where('tenant_id', '=', tenantId).where('id', '=', id).executeTakeFirst();
  if (!cur) throw Errors.notFound('hoá đơn NCC');
  const data = { ...((typeof cur.data === 'string' ? JSON.parse(cur.data) : cur.data ?? {}) as Record<string, unknown>) };
  if (input.hachToan !== undefined) {
    if (input.hachToan) data.hachToan = { by: actor, at: new Date().toISOString() }; else delete data.hachToan;
  }
  if (input.phanLoai !== undefined) { if (input.phanLoai) data.phanLoai = input.phanLoai; else delete data.phanLoai; }
  await trx.updateTable('supplier_invoices').set({ data: JSON.stringify(data), updated_by: actor, updated_at: new Date() }).where('id', '=', id).execute();
  await logEvents(tenantId, [{ event: 'invoice_marked', docNo: [cur.invoice_series, cur.invoice_no].filter(Boolean).join('-'), user: actor, data: { invoiceId: id, partnerCode: cur.partner_code, ...input } }]);
  return { id };
}

/* ------------------------------------------------------------------ tuỳ chọn lập chứng từ */

export const tuyChonSchema = z.object({
  tenDong: z.enum(['hoa_don', 'danh_muc']).default('hoa_don').describe('Tên dòng chứng từ: theo tên hàng trên hoá đơn / theo danh mục'),
  gopHoaDon: z.enum(['gop', 'tach']).default('tach').describe('Lập hàng loạt: gộp các hoá đơn vào 1 chứng từ / mỗi hoá đơn 1 chứng từ'),
  gopDong: z.enum(['tong', 'tung_dong']).default('tung_dong').describe('Hạch toán tổng tiền hàng / từng dòng chi tiết'),
  thue: z.enum(['khau_tru', 'vao_chi_phi']).default('khau_tru').describe('Thuế GTGT được khấu trừ / tính vào chi phí'),
  // [2026-12-09 09:00 AM Nguyễn Văn Thủy] MH22 — hạch toán thuế GTGT theo thuế suất trên hoá đơn (mặc định) hay theo thuế suất khai ở danh mục mặt hàng (đóng góp)
  thueTheo: z.enum(['hoa_don', 'danh_muc']).default('hoa_don').describe('Thuế suất GTGT trên chứng từ: theo hoá đơn / theo danh mục mặt hàng'),
  tkChiPhi: z.string().trim().max(20).default('6422').describe('TK chi phí mặc định khi lập chứng từ mua dịch vụ'),
  tkCongNo: z.string().trim().max(20).default('331'),
  tkThue: z.string().trim().max(20).default('1331'),
  thanhToan: z.enum(['chua', 'tien_mat', 'chuyen_khoan']).default('chua').describe('Thanh toán mặc định khi lập chứng từ mua dịch vụ'),
  dienGiai: z.string().trim().max(300).default('[Tên dịch vụ] của [Tên NCC] theo hoá đơn số [Số hoá đơn]'),
  hoiLai: z.boolean().default(true).describe('Hỏi lại tuỳ chọn mỗi khi lập chứng từ'),
});
export type TuyChonLapChungTu = z.infer<typeof tuyChonSchema>;

export async function docTuyChon(trx: Db, tenantId: string): Promise<TuyChonLapChungTu> {
  const t = await trx.selectFrom('tenants').select('settings').where('id', '=', tenantId).executeTakeFirst();
  const raw = ((t?.settings ?? {}) as Record<string, unknown>).purchaseInvoicePosting ?? {};
  const r = tuyChonSchema.safeParse(raw);
  return r.success ? r.data : tuyChonSchema.parse({});
}

export async function luuTuyChon(trx: Db, tenantId: string, actor: string, input: TuyChonLapChungTu) {
  const truoc = await docTuyChon(trx, tenantId);
  await writeTenantSection(trx, tenantId, 'purchaseInvoicePosting', input);
  await logEvents(tenantId, [{ event: 'invoice_posting_options_saved', docNo: '', user: actor, data: { truoc, sau: input } }]);
  return input;
}

/* ------------------------------------------------------------------ hàng NCC chưa ghép mã */

// [2026-12-04 07:45 PM Nguyễn Văn Thủy] HD — dòng hoá đơn chưa nhận diện mã → mã tạm hàng NCC (0204, docs/nghiep-vu/39): nhập kho ngay, không tạo mặt hàng DM10 (đóng góp)
/** Khoá hàng NCC: mã hàng NCC (có) hoặc tên chuẩn hoá, kèm ĐVT NCC. Cùng NCC + cùng khoá → cùng mã tạm. */
export const khoaHangNcc = (l: { nccSku: string; nccName: string; nccUnit: string }) =>
  `${l.nccSku.trim() ? `m:${l.nccSku.trim().toLowerCase()}` : `n:${nameKey(l.nccName)}`}|${unitKey(l.nccUnit)}`.slice(0, 150);

/** Cấp / lấy mã tạm cho mọi dòng chưa có mã của hoá đơn. Trả về số dòng → mã tạm (dòng đã có mã thì không có trong kết quả). */
export async function capMaTamHoaDon(trx: Db, tenantId: string, actor: string, id: string): Promise<Record<number, string>> {
  const inv = await trx.selectFrom('supplier_invoices').select(['partner_code']).where('tenant_id', '=', tenantId).where('id', '=', id).executeTakeFirst();
  if (!inv) throw Errors.notFound('hoá đơn NCC');
  if (!inv.partner_code) throw Errors.validation('Hoá đơn chưa gắn nhà cung cấp — chọn NCC trước khi nhập kho hàng chưa ghép mã');
  const lines = await trx.selectFrom('supplier_invoice_lines').select(['line_no', 'ncc_sku', 'ncc_name', 'ncc_unit', 'sku'])
    .where('tenant_id', '=', tenantId).where('invoice_id', '=', id).orderBy('line_no').execute();
  const out: Record<number, string> = {};
  for (const l of lines) {
    if (l.sku || !(l.ncc_sku.trim() || l.ncc_name.trim())) continue;
    const key = khoaHangNcc({ nccSku: l.ncc_sku, nccName: l.ncc_name, nccUnit: l.ncc_unit });
    // [2026-12-04 11:45 PM Nguyễn Văn Thủy] HD — hàng NCC đã duyệt ghép (0207) → hoá đơn tự nhận mã mình, không cấp lại mã tạm (đóng góp)
    const daGhep = await trx.selectFrom('supplier_items').select('id').where('tenant_id', '=', tenantId).where('partner_code', '=', inv.partner_code)
      .where('match_key', '=', key).where('status', '=', 'da_ghep').executeTakeFirst();
    if (daGhep) continue;
    const r = await sql<{ code: string }>`SELECT bizcity_supplier_item_ensure(${tenantId}::bigint, ${inv.partner_code}, ${key}, ${l.ncc_sku.trim()}, ${l.ncc_name.trim()}, ${l.ncc_unit.trim()}, ${actor}) AS code`.execute(trx);
    out[l.line_no] = r.rows[0]!.code;
  }
  return out;
}
