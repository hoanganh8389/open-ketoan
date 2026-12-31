/**
 * Phiếu bán / trả nhập tay — hàm thuần (không đọc CSDL): khuôn đầu vào (TradeDoc của docs/api/13-phieu-nhap-tay.md), tính lại tiền ở
 * máy chủ (không tin số của màn), khuôn số phiếu theo cửa hàng, số còn trả được, chứng từ nộp sổ (bizcity_ledger_intake@1).
 * Không viết số tài khoản: tài khoản do Kernel chọn theo loại chứng từ / mặt hàng / hình thức thanh toán.
 */
// [2026-11-13 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-015: hàm thuần phiếu bán / trả nhập tay (đóng góp)
import { roundMoney, z } from '@bizcity/module-sdk';
// [2026-12-02 11:45 AM Võ Hoàng] NGHIEM-THU — NT-BH-079: Loại bán (Bán lẻ / Bán buôn) của phiếu; phiếu bán buôn nộp sổ kèm lý do xuất bán buôn (đóng góp)
import { saleTypeField, saleTypeInput } from './ban-buon.js';
// [2026-12-16 08:20 PM Võ Hoàng] NGHIEM-THU — NT-BH-130 P1: người mua hoá đơn, nhân viên bán, ship thu hộ trên phiếu (đóng góp)
import { gonNguoiMua, nguoiMuaInput, type NguoiMua } from './nguoi-mua.js';
import type { ShipThuHo } from '../ship-thu-ho.js';
import { lineAccountsOf, type PolicyAccounts } from './khach-bat-buoc.js';
import type { DiemPhieu } from '../diem.js';

export type Kind = 'sale' | 'sale_return';
export const KINDS = ['sale', 'sale_return'] as const;
export const PREFIX: Record<Kind, string> = { sale: 'BH', sale_return: 'TL' };
// [2026-12-24 09:30 PM Nguyễn Văn Thủy] BAN-BUON — phiếu Bán buôn (BH32) cấp số dải riêng BB + yyMM + 6 số, bộ đếm riêng theo cửa hàng × tháng (đóng góp)
/** Đầu số của phiếu bán Bán buôn (BH32) — dải riêng, không chung bộ đếm với phiếu bán lẻ BH. */
export const PREFIX_BAN_BUON = 'BB';
/** Khoá bộ đếm số của phiếu Bán buôn (cột kind của code_counters). */
export const COUNTER_BAN_BUON = 'wholesale';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày dạng YYYY-MM-DD');
const vnd = z.number().finite().min(0);
/** Ô ngày để trống ở màn gửi chuỗi rỗng — coi như không có. */
const optDate = date.optional().or(z.literal('').transform(() => undefined));
const optText = (n: number) => z.string().trim().max(n).optional();
// [2026-11-14 11:50 PM Võ Hoàng] NGHIEM-THU — NT-BH-015 §5 dòng 4: dòng mang chương trình khuyến mại (Core tính) như máy bán (đóng góp)
/** Chương trình của dòng: dòng quà (`gift`) hoặc dòng được giảm (`discount`). Key phải có trong `policyRefs` của phiếu (kèm băm). */
const policyRefInput = z.object({ key: z.string().trim().min(1).max(64), version: z.number().int().min(1), line: z.enum(['gift', 'discount']).optional() });
export const lineInput = z.object({
  lineKey: z.string().trim().min(1).max(64),
  sku: z.string().trim().min(1, 'Dòng hàng chưa chọn mã hàng').max(64),
  name: z.string().trim().max(500).optional(),
  unit: z.string().trim().max(32).optional(),
  qty: z.number().finite().positive('Số lượng phải lớn hơn 0'),
  unitPrice: vnd.optional(),
  discount: vnd.optional(),
  taxCode: z.string().trim().max(16).optional(),
  isGift: z.boolean().optional(),
  policyRef: policyRefInput.optional(),
  // [2026-11-26 07:45 PM Võ Hoàng] NGHIEM-THU — NT-BH-046: dòng trả nối đúng dòng của phiếu bán gốc; NT-BH-047: ghi chú dòng (đóng góp)
  /** Phiếu trả: khoá dòng (`lineKey`) của dòng trên phiếu bán gốc mà dòng này trả. */
  originalLineKey: z.string().trim().min(1).max(64).optional(),
  /** Ghi chú của dòng (in, xem lại). */
  note: z.string().trim().max(500).optional(),
  // [2026-12-15 12:10 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: ô Xuất VAT của dòng (thay cột Z của TACHZ): thiếu / true = có hoá đơn; false = không
  // hoá đơn — Ghi / Duyệt tách sang phiếu số + "Z" cùng khách. Thiếu ô = máy chủ điền giá trị đáng lẽ (đã lưu / kế thừa chính sách / Khai thuế) (đóng góp)
  xuatVat: z.boolean().nullable().optional(),
  /** NT-BH-125: đơn giá / chiết khấu dòng đang là gồm thuế (máy chủ gắn cho dòng không thuế). */
  giaGomThue: z.boolean().optional(),
  /** [2026-12-16 08:20 PM Võ Hoàng] NGHIEM-THU — NT-BH-130 P1: lý do giảm tay của dòng (dòng có chiết khấu không theo chương trình) — như máy bán; ghi vào ghi chú dòng ở sổ. */
  manualReason: z.string().trim().max(200).optional(),
  /** [2026-12-16 10:05 PM Võ Hoàng] NGHIEM-THU — NT-BH-130 P2: dòng quà đổi điểm — mã phần thưởng (index) của chính sách tích điểm. */
  loyaltyReward: z.string().trim().max(120).optional(),
  // [2026-12-24 10:20 PM Nguyễn Văn Thủy] BAN-BUON — TK trên dòng chứng từ Bán buôn (BH32): điền sẵn từ ACC41 theo lý do, kế toán sửa từng dòng; sổ theo TK trên dòng (đóng góp)
  /** TK trên dòng: phải thu (Nợ), doanh thu (Có), giá vốn (Nợ) — trống = TK ngầm định (lý do ở ACC41, rồi TK chung). */
  accounts: z.object({ debit: z.string().trim().max(20).optional(), revenue: z.string().trim().max(20).optional(), cogs: z.string().trim().max(20).optional() }).optional(),
}).passthrough();
export const docInput = z.object({
  docNo: z.string().trim().max(32).optional(),
  docDate: date,
  branchCode: z.string().trim().min(1, 'Chưa chọn chi nhánh').max(32),
  warehouseCode: z.string().trim().max(64).optional(),
  partner: z.object({ code: z.string().trim().max(64), name: z.string().trim().max(255).optional(), taxCode: z.string().trim().max(32).optional() }).passthrough().optional(),
  invoice: z.object({ no: z.string().trim().max(32), serial: optText(32), date: optDate }).passthrough().optional(),
  originalDocNo: z.string().trim().max(32).optional(),
  // [2026-12-31 11:35 AM Nguyễn Văn Thủy] CHUYEN-DOI — nhập chuyển đổi từ file dữ liệu phần mềm đang dùng (mẫu 2): giữ y hệt chứng từ gốc để khớp tồn, sổ (đóng góp)
  /** Nhập chuyển đổi (chỉ người có quyền Duyệt cuối phiếu bán): phiếu trả không bắt buộc phiếu gốc, phiếu số đuôi Z được lẫn mã thường như dữ liệu gốc. */
  chuyenDoi: z.boolean().optional(),
  dueDate: optDate,
  // [2026-12-29 03:22 PM Johnny Chu - Chu Hoàng Anh] S047-49 — NT-BH-136 Q1 (chủ duyệt 29/12): ngày chứng từ tách khỏi ngày hạch toán như MH11
  /** Ngày chứng từ (ngày giao dịch thật): khuyến mại, chính sách, voucher áp theo ngày này. Trống = bằng ngày hạch toán (`docDate`). Không sau ngày hạch toán. */
  ngayChungTu: optDate,
  lines: z.array(lineInput).min(1, 'Phiếu chưa có dòng hàng').max(500),
  payments: z.array(z.object({ methodCode: z.string().trim().min(1).max(32), amount: vnd, reference: z.string().trim().max(255).optional() })).max(20).optional(),
  note: z.string().trim().max(1000).optional(),
  /** Bản chính sách đã áp — đúng mảng `policyRefs` Core trả ở POST /api/v1/policies/evaluate. */
  policyRefs: z.array(z.object({ key: z.string().trim().min(1).max(64), version: z.number().int().min(1), hash: z.string().trim().min(1).max(128) })).max(50).optional(),
  // [2026-11-17 Võ Hoàng] NGHIEM-THU — NT-BH-023: phiếu bán sinh từ đơn đặt hàng nối số đơn (máy chủ tự gắn, màn không sửa được) (đóng góp)
  /** Đơn đặt hàng mà phiếu này giao (phiếu bán sinh từ nút Giao của đơn). Máy chủ giữ nguyên khi sửa phiếu nháp. */
  order: z.object({ id: z.string().trim().min(1).max(64), no: z.string().trim().max(32) }).optional(),
  // [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-026: mã voucher TGS / hãng của khách (module voucher kiểm lúc duyệt) (đóng góp)
  /** Mã voucher (module voucher) khách dùng — trừ lúc duyệt: TGS = chiết khấu trên dòng, hãng = dòng thanh toán. */
  vouchers: z.array(z.string().trim().min(1).max(64)).max(10).optional(),
  // [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-031: kênh bán của phiếu (danh mục Kênh bán hàng của module pos) (đóng góp)
  /** Mã kênh bán (hoặc tên) — máy chủ kiểm với danh mục của module pos (action pos.channel.list), lưu mã + tên. Trống = kênh mặc định. */
  saleChannel: z.string().trim().max(100).optional(),
  /** NT-BH-079: Loại bán — retail (mặc định) / wholesale (Bán buôn: khuyến mại "chỉ đơn bán sỉ", lý do xuất bán buôn, ký hiệu HĐĐT bán buôn). */
  saleType: saleTypeInput,
  // [2026-12-24 09:30 PM Nguyễn Văn Thủy] BAN-BUON — mã lý do xuất của phiếu Bán buôn (BH32, chọn trên phiếu): Bán buôn cho khách hàng, Xuất bán chi nhánh khác MST, Trả hàng nội bộ… (đóng góp)
  /** Lý do xuất (Cấu hình hạch toán, lý do có cờ wholesale) — chỉ giữ khi Loại bán = Bán buôn; trống = lý do bán buôn mặc định (cài đặt). */
  reasonCode: z.string().trim().max(32).optional(),
  // [2026-12-16 08:20 PM Võ Hoàng] NGHIEM-THU — NT-BH-130 P1 (chốt 16/12)
  /** Nhân viên bán (mã + tên, danh mục DM04 / tài khoản người dùng); trống = người lập phiếu. Gửi sổ → báo cáo theo nhân viên. */
  employee: z.object({ code: z.string().trim().min(1).max(64), name: z.string().trim().max(255).optional() }).optional(),
  /** Người mua trên hoá đơn điện tử (tên, công ty, MST, địa chỉ, SĐT, email) — kiểm luật lúc phát hành. */
  buyer: nguoiMuaInput,
  /** Ship thu hộ: tiền ship khách trả giữ hộ bên vận chuyển (không doanh thu, không hoá đơn) + hình thức thu. */
  shipCollect: z.object({ amount: z.number().finite().min(0), methodCode: z.string().trim().min(1).max(32) }).optional(),
  /** [2026-12-16 10:05 PM Võ Hoàng] NGHIEM-THU — NT-BH-130 P2: điểm — phần thưởng khách đổi (index), mã voucher đổi điểm khách dùng. Báo trước / đã áp do máy chủ ghi. */
  loyalty: z.object({ redeem: z.array(z.string().trim().min(1).max(120)).max(50).optional(), voucher: z.string().trim().max(64).optional() }).passthrough().optional(),
}).passthrough();
export type PolicyRef = { key: string; version: number; line: 'gift' | 'discount' };
export type DocInput = z.infer<typeof docInput>;

export type CatalogItem = { sku: string; name: string; unit: string; taxCode: string | null; itemId: string | null;
  /** NT-BH-124: ô Khai thuế của mặt hàng (NT-DM-026) — false thì dòng mới mặc định bỏ tích Xuất VAT. */
  declareTax?: boolean };
export type Line = {
  lineKey: string; sku: string; name: string; unit: string; qty: number; unitPrice: number; discount: number;
  amountBeforeTax: number; taxCode: string; taxAmount: number; isGift: boolean; policyRef?: PolicyRef;
  /** NT-BH-028: kho riêng của dòng — dòng quà ở kho quà (KKM) của cửa hàng; trống = kho của phiếu. */
  warehouseCode?: string;
  /** NT-BH-046: phiếu trả — khoá dòng của phiếu bán gốc. */
  originalLineKey?: string;
  /** NT-BH-047: ghi chú dòng. */
  note?: string;
  /** NT-BH-124: false = dòng không xuất VAT (không hoá đơn, không kê khai GTGT); vắng = có. */
  xuatVat?: false;
  /** NT-BH-125: dòng không thuế (phiếu Z / tích Z) — đơn giá, chiết khấu là GỒM THUẾ (bill in đúng giá đã thu); bỏ Z thì quy lại chưa thuế. */
  giaGomThue?: boolean;
  /** NT-BH-130 P1: lý do giảm tay. */
  manualReason?: string;
  /** NT-BH-130 P2: dòng quà đổi điểm (index phần thưởng). */
  loyaltyReward?: string;
  /** BAN-BUON: TK sửa trên dòng (phải thu / doanh thu / giá vốn). */
  accounts?: LineAccounts;
};
export type LineAccounts = { debit?: string; revenue?: string; cogs?: string };
/** BAN-BUON: chỉ giữ ô TK có giá trị; không còn ô nào → undefined. */
export function tkDong(a: LineAccounts | undefined): LineAccounts | undefined {
  if (!a) return undefined;
  const o: LineAccounts = {};
  for (const k of ['debit', 'revenue', 'cogs'] as const) if (a[k]?.trim()) o[k] = a[k]!.trim();
  return Object.keys(o).length ? o : undefined;
}

/** TACHZ / NT-BH-124: phiếu số đuôi Z — phiếu không hoá đơn, mọi dòng `xuatVat: false`. */
export const laPhieuZ = (docNo: string | null | undefined) => Boolean(docNo && docNo.endsWith('Z'));

// [2026-12-15 11:40 AM Võ Hoàng] NGHIEM-THU — NT-BH-125: tiền dòng neo giá gồm thuế như máy bán (hết lệch 1 đồng); dòng / phiếu Z không thuế (đóng góp)
/** Đơn giá chưa thuế giữ 4 số lẻ (giá gồm thuế ÷ (1 + thuế suất) không chia chẵn) — làm tròn đồng ở tiền dòng, không ở đơn giá. */
export const giuLe4 = (n: number) => Math.round(n * 10_000) / 10_000;
/**
 * Tiền dòng từ tiền chưa thuế chưa làm tròn: gồm thuế = làm tròn đồng; chưa thuế = làm tròn(gồm thuế ÷ (1 + thuế suất)); thuế = gồm thuế − chưa thuế
 * (như máy bán, `lineMoney`): giá 250.000 gồm thuế 8% → 231.481 + 18.519 = 250.000, không ra 249.999. Không thuế (phiếu Z, dòng tích Z — không hoá
 * đơn, Hoàng chốt 15/12): cả tiền gồm thuế vào doanh thu, thuế 0 (không ghi 33311).
 */
export function tienDong(net: number, ratePct: number, khongThue: boolean): { amountBeforeTax: number; taxAmount: number } {
  const gom = roundMoney(Math.max(0, net) * (1 + ratePct / 100));
  if (khongThue) return { amountBeforeTax: gom, taxAmount: 0 };
  const amountBeforeTax = roundMoney(gom / (1 + ratePct / 100));
  return { amountBeforeTax, taxAmount: gom - amountBeforeTax };
}
export type Body = {
  warehouseCode?: string; partner?: { code: string; name: string; taxCode?: string }; invoice?: { no: string; serial?: string; date: string };
  /** NT-BH-136 Q1: ngày chứng từ khi khác ngày hạch toán (`docDate` quyết kỳ ghi sổ, số phiếu); vắng = bằng ngày hạch toán. */
  ngayChungTu?: string;
  /** Nhập chuyển đổi (CHUYEN-DOI 31/12). */
  chuyenDoi?: true;
  originalDocNo?: string; dueDate?: string; lines: Line[]; payments: { methodCode: string; amount: number; reference?: string }[];
  totals: { beforeTax: number; tax: number; total: number }; note?: string;
  policyRefs?: { key: string; version: number; hash: string }[];
  /** Đơn đặt hàng phiếu này giao (NT-BH-023). */
  order?: { id: string; no: string };
  /** Mã voucher khách dùng (NT-BH-026) — lưu ở nháp, áp lúc duyệt. */
  voucherCodes?: string[];
  /** Voucher đã áp lúc duyệt (NT-BH-026): số tiền thực trừ từng mã; module voucher đánh dấu đã dùng theo sự kiện phieu-ban.doc.recorded. */
  vouchers?: { code: string; campaignId: string; campaignName: string; issuer: 'tgs' | 'brand'; kind: 'discount' | 'payment'; faceValue: number; amount: number; methodCode?: string }[];
  /** Kênh bán (NT-BH-031): mã + tên kênh lúc lập (danh mục Kênh bán hàng của module pos). Trống = kênh mặc định (Gần shop). */
  saleChannel?: string;
  saleChannelName?: string;
  /** NT-BH-079: Bán buôn; vắng = Bán lẻ (phiếu cũ không có ô). */
  saleType?: 'wholesale';
  /** BAN-BUON: mã lý do xuất của phiếu Bán buôn (chữ hoa); vắng = lý do bán buôn mặc định (cài đặt). */
  reasonCode?: string;
  /** NT-BH-130 P1: nhân viên bán. */
  employee?: { code: string; name: string };
  /** NT-BH-130 P1: người mua hoá đơn điện tử. */
  buyer?: NguoiMua;
  /** NT-BH-130 P1: ship thu hộ (+ phiếu đã nộp lúc duyệt). */
  shipCollect?: ShipThuHo;
  /** NT-BH-130 P2: điểm thành viên của phiếu. */
  loyalty?: DiemPhieu;
};

// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-031: kênh mặc định của phiếu không mang kênh — trùng kênh mặc định của module pos (đóng góp)
/** Mã kênh mặc định (module pos: "Gần shop") — phiếu cũ / phiếu không chọn kênh tính vào kênh này khi lọc và báo cáo. */
export const DEFAULT_CHANNEL = 'GAN_SHOP';
// [2026-11-29 06:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-067: loại kênh (online / offline) đi kèm danh mục — dùng cho điều kiện kênh của khuyến mại (đóng góp)
export type ChannelItem = { code: string; name: string; active: boolean; kind?: 'online' | 'offline' };
const fold = (s: string) => s.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');
/** Kênh theo mã (không phân biệt hoa thường) hoặc tên; không có → null. */
export function findChannel(list: readonly ChannelItem[], input: string): ChannelItem | null {
  return list.find((c) => c.code === input.trim().toUpperCase()) ?? list.find((c) => fold(c.name) === fold(input)) ?? null;
}

// [2026-11-29 06:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-067 (C3): máy chủ kiểm lại điều kiện kênh của khuyến mại trên phiếu / đơn — cùng luật
// channelBlock của khuôn Core (NT-BH-065): loại kênh / mã kênh; chứng từ không xác định được loại kênh → không giữ khuyến mại theo loại kênh (đóng góp)
/** Điều kiện kênh của chương trình (`params.conditions`). */
export type ChannelCond = { channelKinds?: string[]; channels?: string[] };
/** Lý do kênh của chứng từ (`channel` mã, `kind` loại) không đạt điều kiện kênh của chương trình; null = đạt / không có điều kiện. */
export function promoChannelMismatch(c: ChannelCond | null | undefined, channel: string | null | undefined, kind: string | null | undefined): string | null {
  if (!c || (!c.channelKinds?.length && !c.channels?.length)) return null;
  const code = (channel ?? '').trim().toUpperCase();
  if (c.channelKinds?.length) {
    if (kind !== 'online' && kind !== 'offline') return 'chương trình theo kênh bán — chưa xác định loại kênh (online / offline) của chứng từ';
    if (!c.channelKinds.includes(kind)) return `chỉ áp kênh ${c.channelKinds.map((k) => (k === 'online' ? 'online' : 'tại cửa hàng (offline)')).join(', ')}`;
  }
  if (c.channels?.length) {
    if (!code) return 'chương trình theo kênh bán — chứng từ chưa có mã kênh';
    if (!c.channels.some((x) => x.trim().toUpperCase() === code)) return `chỉ áp kênh ${c.channels.join(', ')}`;
  }
  return null;
}
export type PromoChannelIssue = { key: string; channel: string; kind: string | null; why: string };
/**
 * Các chương trình trên chứng từ (`keys`) có điều kiện kênh không khớp kênh của chứng từ. `conds` = điều kiện theo mã chương trình (đọc ở
 * `core.policy.list`); chương trình không có trong danh sách (đã ngừng / khác ngày) → bỏ qua (cửa nạp Core kiểm bản chính sách).
 */
export function promoChannelIssues(keys: readonly string[], conds: ReadonlyMap<string, ChannelCond | null>, channel: string, kind: string | null): PromoChannelIssue[] {
  return [...new Set(keys)].sort().flatMap((key) => {
    const why = promoChannelMismatch(conds.get(key), channel, kind);
    return why ? [{ key, channel, kind, why }] : [];
  });
}
export const promoChannelMessage = (xs: readonly PromoChannelIssue[]) =>
  `Khuyến mại không áp được cho kênh bán ${xs[0]!.channel}: ${xs.map((x) => `${x.key} — ${x.why}`).join('; ')} — đổi kênh bán hoặc bấm Áp khuyến mại lại theo kênh đang chọn`;

/**
 * Tính lại phiếu ở máy chủ. Tên / ĐVT / mã thuế lấy theo danh mục khi dòng để trống; tiền dòng theo `tienDong` từ SL × đơn giá − chiết khấu
 * (quà = 0; phiếu số đuôi Z / dòng tích Z: thuế 0, cả tiền vào doanh thu — NT-BH-125). Trả lỗi theo dòng (câu tiếng Việt) thay vì ném, để báo
 * một lần đủ mọi dòng.
 */
export function computeDoc(input: DocInput, ctx: {
  catalog: Map<string, CatalogItem>; taxRates: Map<string, number>; methods: Set<string>; partner: { code: string; name: string; taxCode: string | null } | null;
}): { body: Body; problems: string[] } {
  const problems: string[] = [];
  // [2026-12-29 03:22 PM Johnny Chu - Chu Hoàng Anh] S047-49 — NT-BH-136 Q1: như MH11 (ngay_ct_sau_ht) — ngày chứng từ không được sau ngày hạch toán
  if (input.ngayChungTu && input.ngayChungTu > input.docDate) problems.push(`Ngày chứng từ ${dmyNgay(input.ngayChungTu)} sau ngày hạch toán ${dmyNgay(input.docDate)} — ngày hạch toán phải bằng hoặc sau ngày chứng từ`);
  const laZ = laPhieuZ(input.docNo);
  const lines: Line[] = input.lines.map((l, i) => {
    const at = `Dòng ${i + 1} (${l.sku})`;
    const item = ctx.catalog.get(l.sku);
    if (!item) problems.push(`${at}: mã hàng không có trong danh mục, đã ngừng hoặc không bán`);
    const taxCode = l.taxCode || item?.taxCode || '';
    const rate = ctx.taxRates.get(taxCode);
    if (!taxCode) problems.push(`${at}: mặt hàng chưa khai thuế đầu ra — khai ở Danh mục mặt hàng`);
    else if (rate === undefined) problems.push(`${at}: mã thuế ${taxCode} không có / ngừng dùng`);
    const isGift = Boolean(l.isGift);
    // NT-BH-125: dòng không thuế lưu đơn giá / chiết khấu gồm thuế (cờ giaGomThue); quy về chưa thuế để tính rồi đổi lại theo trạng thái mới.
    const khongThue = laZ || l.xuatVat === false;
    const heSo = 1 + (rate ?? 0) / 100;
    const veChuaThue = l.giaGomThue ? heSo : 1;
    const giaChuaThue = isGift ? 0 : (l.unitPrice ?? 0) / veChuaThue;
    // [2026-12-16 11:50 PM Võ Hoàng] NT-BH-130 P2: dòng chép từ phiếu đã ghi sổ (Lập điều chỉnh) còn phần voucher đổi điểm đã áp → lấy chiết khấu trước voucher;
    //   phiếu mới áp lại voucher lúc ghi sổ (không trừ hai lần) (đóng góp)
    const truocDiem = (l as { beforeDiem?: { discount?: number } }).beforeDiem;
    const ckChuaThue = isGift ? 0 : (truocDiem?.discount ?? l.discount ?? 0) / veChuaThue;
    const net = l.qty * giaChuaThue - ckChuaThue;
    if (roundMoney(net) < 0) problems.push(`${at}: chiết khấu lớn hơn tiền hàng`);
    const tien = tienDong(net, rate ?? 0, khongThue);
    const gomThue = khongThue && !isGift;
    const unitPrice = giuLe4(gomThue ? giaChuaThue * heSo : giaChuaThue);
    // [2026-12-31 12:32 PM Nguyễn Văn Thủy] CHUYEN-DOI — chiết khấu quy từ gồm thuế về chưa thuế giữ 4 số lẻ như đơn giá: làm tròn đồng sớm thì lúc duyệt tính lại hụt 1 đồng, tiền thu > tổng phiếu (đóng góp)
    const discount = gomThue ? roundMoney(ckChuaThue * heSo) : l.giaGomThue ? giuLe4(ckChuaThue) : roundMoney(ckChuaThue);
    const policyRef = l.policyRef ? { key: l.policyRef.key, version: l.policyRef.version, line: l.policyRef.line ?? (isGift ? 'gift' as const : 'discount' as const) } : undefined;
    return {
      lineKey: l.lineKey, sku: l.sku, name: l.name || item?.name || '', unit: l.unit || item?.unit || '', qty: l.qty, unitPrice, discount,
      amountBeforeTax: tien.amountBeforeTax, taxCode, taxAmount: tien.taxAmount, isGift,
      ...(policyRef ? { policyRef } : {}),
      ...(l.originalLineKey ? { originalLineKey: l.originalLineKey } : {}),
      ...(l.note ? { note: l.note } : {}),
      ...(l.xuatVat === false ? { xuatVat: false as const } : {}),
      ...(gomThue ? { giaGomThue: true } : {}),
      ...(l.manualReason && !isGift && !policyRef ? { manualReason: l.manualReason } : {}),
      ...(isGift && l.loyaltyReward ? { loyaltyReward: l.loyaltyReward } : {}),
      ...(tkDong(l.accounts) ? { accounts: tkDong(l.accounts) } : {}),
    };
  });
  // Dòng mang chương trình phải có căn cứ: chương trình + bản ở dòng và ở policyRefs của phiếu (kèm băm) — như máy bán (NT-BH-003).
  const refs = new Map((input.policyRefs ?? []).map((r) => [r.key, r]));
  for (const [i, l] of lines.entries()) {
    if (l.policyRef && refs.get(l.policyRef.key)?.version !== l.policyRef.version) problems.push(`Dòng ${i + 1} (${l.sku}): chương trình ${l.policyRef.key} bản ${l.policyRef.version} không có trong căn cứ khuyến mại của phiếu — bấm Áp khuyến mại lại`);
    if (l.policyRef?.line === 'discount' && !(l.discount > 0)) problems.push(`Dòng ${i + 1} (${l.sku}): dòng giảm theo chương trình ${l.policyRef.key} chưa có tiền giảm`);
  }
  const used = new Set(lines.map((l) => l.policyRef?.key).filter(Boolean));
  const policyRefs = (input.policyRefs ?? []).filter((r) => used.has(r.key)).map((r) => ({ key: r.key, version: r.version, hash: r.hash }));
  const keys = new Set<string>();
  for (const l of lines) { if (keys.has(l.lineKey)) problems.push(`Khoá dòng ${l.lineKey} bị trùng`); keys.add(l.lineKey); }
  const beforeTax = lines.reduce((s, l) => s + l.amountBeforeTax, 0);
  const tax = lines.reduce((s, l) => s + l.taxAmount, 0);
  const total = beforeTax + tax;
  const payments = (input.payments ?? []).filter((p) => p.amount > 0).map((p) => ({ methodCode: p.methodCode, amount: roundMoney(p.amount), ...(p.reference ? { reference: p.reference } : {}) }));
  for (const p of payments) if (!ctx.methods.has(p.methodCode)) problems.push(`Hình thức thanh toán ${p.methodCode} không có / ngừng dùng`);
  const paid = payments.reduce((s, p) => s + p.amount, 0);
  if (paid > total) problems.push(`Tiền thu (${paid.toLocaleString('vi-VN')}) lớn hơn tổng phiếu (${total.toLocaleString('vi-VN')})`);
  if (input.partner?.code && !ctx.partner) problems.push(`Khách ${input.partner.code} không có trong danh mục đối tượng`);
  if (paid < total && !ctx.partner) problems.push('Phiếu còn ghi nợ (thu chưa đủ) phải chọn khách hàng');
  if (input.invoice?.no && !/^\S+$/.test(input.invoice.no)) problems.push('Số hoá đơn không được có dấu cách');
  // NT-BH-130 P1: ship thu hộ — hình thức thu phải có; số tiền 0 = không có ship thu hộ.
  const ship = input.shipCollect && input.shipCollect.amount > 0 ? { amount: roundMoney(input.shipCollect.amount), methodCode: input.shipCollect.methodCode } : null;
  if (ship && !ctx.methods.has(ship.methodCode)) problems.push(`Hình thức thu tiền ship ${ship.methodCode} không có / ngừng dùng`);
  const buyer = gonNguoiMua(input.buyer);
  // NT-BH-130 P2: điểm — chỉ phần khách chọn + báo trước (máy chủ ghi lúc Ghi); phần đã áp chỉ có sau Duyệt.
  const l0 = input.loyalty as DiemPhieu | undefined;
  const redeem = [...new Set((l0?.redeem ?? []).map((x) => x.trim()).filter(Boolean))];
  const voucherDiem = l0?.voucher?.trim().toUpperCase();
  const loyalty: DiemPhieu | null = redeem.length || voucherDiem || l0?.quote
    ? { ...(redeem.length ? { redeem } : {}), ...(voucherDiem ? { voucher: voucherDiem } : {}), ...(l0?.quote ? { quote: l0.quote } : {}) } : null;
  const body: Body = {
    ...(input.warehouseCode ? { warehouseCode: input.warehouseCode } : {}),
    ...(ctx.partner ? { partner: { code: ctx.partner.code, name: ctx.partner.name, ...(ctx.partner.taxCode ? { taxCode: ctx.partner.taxCode } : {}) } } : {}),
    ...(input.invoice?.no ? { invoice: { no: input.invoice.no, ...(input.invoice.serial ? { serial: input.invoice.serial } : {}), date: input.invoice.date || input.docDate } } : {}),
    ...(input.originalDocNo ? { originalDocNo: input.originalDocNo } : {}),
    ...(input.chuyenDoi ? { chuyenDoi: true as const } : {}),
    ...(input.dueDate ? { dueDate: input.dueDate } : {}),
    ...(input.ngayChungTu && input.ngayChungTu !== input.docDate ? { ngayChungTu: input.ngayChungTu } : {}),
    lines, payments, totals: { beforeTax, tax, total },
    ...(input.note ? { note: input.note } : {}),
    ...(policyRefs.length ? { policyRefs } : {}),
    ...(input.order ? { order: { id: input.order.id, no: input.order.no } } : {}),
    ...(input.vouchers?.length ? { voucherCodes: [...new Set(input.vouchers.map((c) => c.trim().toUpperCase()))] } : {}),
    // NT-BH-031: kênh đã kiểm ở máy chủ (service.withChannel) — tên đi kèm mã; duyệt lại giữ nguyên kênh của nháp.
    ...(input.saleChannel ? { saleChannel: input.saleChannel, ...((input as { saleChannelName?: string }).saleChannelName ? { saleChannelName: (input as { saleChannelName?: string }).saleChannelName } : {}) } : {}),
    ...saleTypeField(input.saleType),
    ...(lyDoBanBuon(input) ? { reasonCode: lyDoBanBuon(input) } : {}),
    ...(input.employee ? { employee: { code: input.employee.code, name: input.employee.name ?? '' } } : {}),
    ...(buyer ? { buyer } : {}),
    ...(ship ? { shipCollect: ship } : {}),
    ...(loyalty ? { loyalty } : {}),
  };
  return { body, problems };
}

// [2026-12-24 09:30 PM Nguyễn Văn Thủy] BAN-BUON — lý do chỉ đi theo phiếu Bán buôn (đóng góp)
/** Mã lý do xuất trên phiếu (chữ hoa) khi Loại bán = Bán buôn; phiếu bán lẻ bỏ qua ô này. */
export function lyDoBanBuon(input: { saleType?: string | undefined; reasonCode?: string | undefined }): string | undefined {
  return input.saleType === 'wholesale' && input.reasonCode?.trim() ? input.reasonCode.trim().toUpperCase() : undefined;
}

// [2026-12-29 03:22 PM Johnny Chu - Chu Hoàng Anh] S047-49 — NT-BH-136 Q1: ngày áp khuyến mại / chính sách / voucher
/** Ngày áp khuyến mại, chính sách, voucher của phiếu bán: ngày chứng từ nếu có, không thì ngày hạch toán. Sổ, kỳ, số phiếu vẫn theo `docDate`. */
export const ngayCTBan = (d: { docDate: string; ngayChungTu?: string | null }): string => d.ngayChungTu || d.docDate;
const dmyNgay = (iso: string) => iso.split('-').reverse().join('/');

/** Tháng cấp số (yyMM) theo ngày chứng từ. */
export const periodOf = (docDate: string) => `${docDate.slice(2, 4)}${docDate.slice(5, 7)}`;
/** Số phiếu tự cấp: BH / TL + yyMM + 6 số (theo cửa hàng × loại × tháng). */
export function formatNo(kind: Kind, period: string, n: number, prefix: string = PREFIX[kind]): string {
  if (!Number.isInteger(n) || n < 1 || n > 999_999) throw new RangeError(`Số phiếu ngoài khoảng: ${n}`);
  return `${prefix}${period}${String(n).padStart(6, '0')}`;
}

/** Số còn trả được theo mã hàng: đã bán (phiếu gốc, trừ quà) − đã trả ở các phiếu trả đã duyệt. */
export function returnableBySku(sold: readonly Pick<Line, 'sku' | 'qty'>[], returned: readonly Pick<Line, 'sku' | 'qty'>[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const l of sold) m.set(l.sku, (m.get(l.sku) ?? 0) + l.qty);
  for (const l of returned) m.set(l.sku, (m.get(l.sku) ?? 0) - l.qty);
  return m;
}

/** Dòng trả vượt số còn trả được → câu lỗi theo mã. */
export function overReturn(lines: readonly Pick<Line, 'sku' | 'qty'>[], left: Map<string, number>): string[] {
  const want = new Map<string, number>();
  for (const l of lines) want.set(l.sku, (want.get(l.sku) ?? 0) + l.qty);
  return [...want].filter(([sku, q]) => q > (left.get(sku) ?? 0) + 1e-9).map(([sku, q]) => `${sku}: trả ${q}, còn trả được ${Math.max(0, left.get(sku) ?? 0)}`);
}

// [2026-11-26 07:45 PM Võ Hoàng] NGHIEM-THU — NT-BH-046: trả theo DÒNG của phiếu gốc — còn trả từng dòng, giá / thuế khoá theo dòng gốc (đóng góp)
export type OriginalLine = Pick<Line, 'lineKey' | 'sku' | 'name' | 'unit' | 'qty' | 'unitPrice' | 'discount' | 'taxCode' | 'isGift'>;
export type ReturnedLine = Pick<Line, 'sku' | 'qty' | 'discount'> & { originalLineKey?: string };
/** Còn trả của một dòng gốc: số lượng và phần chiết khấu chưa trả (để lần trả cuối lấy phần còn lại, tổng khớp từng đồng). */
export type LineLeft = { qty: number; discount: number };

/**
 * Còn trả được theo từng dòng của phiếu gốc. Dòng trả có `originalLineKey` trừ đúng dòng đó; dòng trả cũ (lập trước NT-BH-046, không có
 * khoá dòng) trừ theo mã hàng vào các dòng cùng mã, dòng trước trước. Số âm (trả cũ vượt) giữ 0.
 */
export function returnableByLine(original: readonly OriginalLine[], returned: readonly ReturnedLine[]): Map<string, LineLeft> {
  const left = new Map<string, LineLeft>(original.map((l) => [l.lineKey, { qty: l.qty, discount: l.discount }]));
  for (const r of returned) {
    if (r.originalLineKey && left.has(r.originalLineKey)) {
      const x = left.get(r.originalLineKey)!;
      x.qty = r4(x.qty - r.qty); x.discount = Math.max(0, x.discount - (r.discount || 0));
      continue;
    }
    let need = r.qty;
    let disc = r.discount || 0;
    for (const o of original) {
      if (need <= 1e-9) break;
      if (o.sku !== r.sku) continue;
      const x = left.get(o.lineKey)!;
      const take = Math.min(need, Math.max(0, x.qty));
      if (take <= 0) continue;
      const d = Math.min(disc, x.discount);
      x.qty = r4(x.qty - take); x.discount -= d; disc -= d; need = r4(need - take);
    }
  }
  for (const x of left.values()) if (x.qty < 0) x.qty = 0;
  return left;
}
const r4 = (n: number) => Math.round(n * 10_000) / 10_000;

/**
 * Khoá dòng trả theo dòng gốc: mã, tên, ĐVT, đơn giá, thuế lấy đúng dòng gốc (máy chủ không tin số của màn); chiết khấu = chiết khấu
 * dòng gốc × SL trả ÷ SL gốc (tròn đồng), trả hết phần còn lại của dòng thì lấy đúng phần chiết khấu còn lại. Trả lỗi theo dòng:
 * thiếu khoá dòng gốc, dòng gốc không có, sai mã, trả quá số còn trả (cộng các dòng cùng trỏ một dòng gốc).
 */
export function lockReturnLines<L extends { lineKey: string; sku: string; qty: number; originalLineKey?: string }>(
  lines: readonly L[], original: readonly OriginalLine[], left: ReadonlyMap<string, LineLeft>, originalNo: string,
): { lines: (L & Partial<OriginalLine>)[]; problems: string[] } {
  const problems: string[] = [];
  const byKey = new Map(original.map((o, i) => [o.lineKey, { o, i }]));
  const want = new Map<string, number>();
  const out = lines.map((l, i) => {
    const at = `Dòng ${i + 1} (${l.sku})`;
    const hit = l.originalLineKey ? byKey.get(l.originalLineKey) : undefined;
    if (!l.originalLineKey) { problems.push(`${at}: chưa chọn từ phiếu gốc ${originalNo} — bấm Chọn phiếu gốc, tích dòng cần trả`); return l; }
    if (!hit) { problems.push(`${at}: không có trên phiếu gốc ${originalNo}`); return l; }
    if (hit.o.sku !== l.sku) { problems.push(`${at}: khác mã hàng của dòng ${hit.i + 1} phiếu gốc (${hit.o.sku})`); return l; }
    want.set(hit.o.lineKey, r4((want.get(hit.o.lineKey) ?? 0) + l.qty));
    const lf = left.get(hit.o.lineKey) ?? { qty: 0, discount: 0 };
    const all = Math.abs(l.qty - lf.qty) <= 1e-9;
    const discount = hit.o.isGift ? 0 : all ? lf.discount : Math.min(lf.discount, roundMoney((hit.o.discount * l.qty) / (hit.o.qty || 1)));
    const { policyRef: _p, ...rest } = l as L & { policyRef?: unknown };
    return { ...rest, name: hit.o.name, unit: hit.o.unit, unitPrice: hit.o.unitPrice, taxCode: hit.o.taxCode, isGift: hit.o.isGift, discount } as L & Partial<OriginalLine>;
  });
  for (const [key, q] of want) {
    const { o, i } = byKey.get(key)!;
    const lf = left.get(key)?.qty ?? 0;
    if (q > lf + 1e-9) problems.push(`Dòng ${i + 1} phiếu gốc (${o.sku}): trả ${q}, còn trả được ${Math.max(0, lf)}`);
  }
  return { lines: out, problems };
}

export const docKeyOf = (docId: string) => `phieu-ban:${docId}`;

/** Chứng từ nộp sổ (bizcity_ledger_intake@1) từ phiếu đã tính. Phiếu trả mang originalDocKey của phiếu bán gốc khi có. */
export function toLedgerDoc(d: { docId: string; kind: Kind; branchCode: string; docNo: string; docDate: string; body: Body; version: number; originalDocId?: string | null; catalog: Map<string, CatalogItem>;
  /** NT-BH-079: lý do xuất của chứng từ (phiếu bán Bán buôn — mã lý do đã khai ở cài đặt); vắng = lý do mặc định của loại chứng từ. */
  reasonCode?: string | null;
  /** NT-BH-133: TK hạch toán thủ công theo chương trình (BH18 `accounts`) → extra.lineAccounts. */
  policyAccounts?: PolicyAccounts }) {
  const b = d.body;
  const lineAccounts: Record<string, Record<string, unknown>> = d.kind === 'sale' ? lineAccountsOf(b.lines, d.policyAccounts) : {};
  // BAN-BUON: TK sửa trên dòng đè TK của chương trình / ngầm định (lõi: TK trên dòng → TK của lý do → TK chung).
  if (d.kind === 'sale') for (const l of b.lines) if (l.accounts) lineAccounts[l.lineKey] = { ...(lineAccounts[l.lineKey] ?? {}), ...l.accounts };
  return {
    docType: d.kind,
    docKey: docKeyOf(d.docId),
    version: d.version,
    branchCode: d.branchCode,
    docNo: d.docNo,
    docDate: d.docDate,
    description: b.note || `${d.kind === 'sale' ? 'Phiếu bán hàng' : 'Hàng bán trả lại'} ${d.docNo}`,
    sourceRef: { type: 'phieu-ban.doc', id: d.docId, label: d.docNo },
    ...(d.reasonCode ? { reasonCode: d.reasonCode } : {}),
    // NT-BH-130 P1: nhân viên bán (khối Nhân viên ở chứng từ; sổ tự thêm vào DM04 như máy bán NT-BH-105).
    ...(b.employee ? { employee: b.employee } : {}),
    ...(b.partner ? { partner: { code: b.partner.code, name: b.partner.name, ...(b.partner.taxCode ? { taxCode: b.partner.taxCode } : {}) } } : {}),
    ...(b.invoice ? { invoice: { no: b.invoice.no, serial: b.invoice.serial ?? '', date: b.invoice.date } } : {}),
    ...(b.dueDate ? { dueDate: b.dueDate } : {}),
    ...(d.kind === 'sale_return' && d.originalDocId ? { originalDocKey: docKeyOf(d.originalDocId) } : {}),
    lines: b.lines.map((l) => {
      // Dòng quà theo chương trình chỉ gửi mã (như máy bán): cửa nạp so quà theo itemId ?? sku với quà Core tính (IN-POL-004).
      const itemId = l.isGift && l.policyRef ? undefined : d.catalog.get(l.sku)?.itemId;
      return {
        lineKey: l.lineKey, sku: l.sku, ...(itemId ? { itemId } : {}), name: l.name, unit: l.unit, qty: l.qty,
        unitPrice: l.unitPrice, amountBeforeTax: l.amountBeforeTax, discount: l.discount, taxCode: l.taxCode, taxAmount: l.taxAmount,
        ...(l.warehouseCode || b.warehouseCode ? { warehouseCode: l.warehouseCode || b.warehouseCode } : {}), ...(l.isGift ? { isGift: true } : {}),
        ...(l.policyRef ? { policyRef: l.policyRef } : {}),
        // NT-BH-130 P1: lý do giảm tay đi ở ghi chú dòng (như quà tay / giảm tay của máy bán NT-BH-087 C8).
        ...(l.manualReason || l.note ? { note: [l.manualReason ? `Giảm tay: ${l.manualReason}` : '', l.note ?? ''].filter(Boolean).join(' · ').slice(0, 500) } : {}),
      };
    }),
    // Bản chính sách đã áp: cửa nạp kiểm lại (IN-POL-001..004); phiếu có dòng chương trình có hạn mức (BH12) thì hạn mức tự trừ.
    ...(b.policyRefs?.length ? { policyRefs: b.policyRefs } : {}),
    // Dòng thanh toán voucher hãng (NT-BH-026) mang số mã ở `reference`; trường riêng của module không gửi vào sổ.
    payments: b.payments.map(({ voucherCode: _v, ...p }: Body['payments'][number] & { voucherCode?: string }) => p),
    totals: b.totals,
    ...(Object.keys(lineAccounts).length ? { extra: { lineAccounts } } : {}),
  };
}

// [2026-11-16 06:00 PM Võ Hoàng] NGHIEM-THU — NT-BH-021 chặn bán quá tồn ở phiếu bán nhập tay (đóng góp)
const r4s = (n: number) => Math.round(n * 10_000) / 10_000;

/** Phiếu bán xuất quá tồn của kho trên phiếu (cộng theo mã, gồm quà). Rỗng = đủ. */
export function stockShortOf(lines: readonly { sku: string; qty: number }[], have: ReadonlyMap<string, number>) {
  const need = new Map<string, number>();
  for (const l of lines) if (l.qty > 0) need.set(l.sku, r4s((need.get(l.sku) ?? 0) + l.qty));
  return [...need.entries()].map(([sku, n]) => ({ sku, need: n, have: r4s(have.get(sku) ?? 0) })).filter((x) => x.need > x.have)
    .sort((a, b) => a.sku.localeCompare(b.sku));
}

// [2026-11-18 Võ Hoàng] NGHIEM-THU — NT-BH-028: dòng quà của phiếu bán tự vào kho quà (KKM) của cửa hàng; không đổi thuế / giá vốn (đóng góp)
/**
 * Gán kho quà cho dòng quà (`isGift`) của phiếu bán; dòng bán giữ kho của phiếu. `gift` null (cửa hàng chưa khai kho quà) → bỏ kho riêng
 * của mọi dòng (như cũ: mọi dòng ở kho của phiếu). Chỉ là phân kho trừ tồn (R-COMBO) — thuế, giá vốn không suy từ kho.
 */
export function withGiftWarehouse<B extends Pick<Body, 'lines'>>(body: B, gift: string | null): B {
  return { ...body, lines: body.lines.map(({ warehouseCode: _w, ...l }) => (gift && l.isGift ? { ...l, warehouseCode: gift } : l)) };
}

/** Thiếu tồn theo mặt hàng × kho: dòng có kho riêng (quà) so tồn kho đó, không cộng chung với kho của phiếu. */
export function stockShortByWarehouse(lines: readonly Pick<Line, 'sku' | 'qty' | 'warehouseCode'>[], have: ReadonlyMap<string, ReadonlyMap<string, number>>, headWarehouse: string) {
  const groups = new Map<string, { sku: string; qty: number }[]>();
  for (const l of lines) {
    const wh = l.warehouseCode || headWarehouse;
    groups.set(wh, [...(groups.get(wh) ?? []), l]);
  }
  return [...groups].flatMap(([wh, ls]) => stockShortOf(ls, have.get(wh) ?? new Map()).map((x) => ({ ...x, warehouse: wh, ...(wh !== headWarehouse ? { gift: true } : {}) })));
}
