/**
 * Thẻ Kiểm soát BH18 (NT-BH-097 G4): danh sách "Mục kiểm soát" cho ô chọn xổ xuống thay 18 ô thẻ số liệu, và 4 số theo kỳ luôn hiện.
 * Hàm thuần (không React) để test khoá: số của từng mục, màu cảnh báo, mục Ngân sách chỉ khi có quyền xem chi phí (`pos:report`).
 */
// [2026-12-07 11:05 AM Võ Hoàng] NGHIEM-THU — NT-BH-097 G4: mục kiểm soát cho ô chọn xổ xuống + 4 số theo kỳ (đóng góp)

/** Bảng chi tiết của thẻ Kiểm soát. */
// [2026-12-07 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-100: thêm mục Tặng thừa, Dòng giá 0 không có chương trình (đóng góp)
export type View = 'findings' | 'gift-short' | 'gift-over' | 'zero-price' | 'manual' | 'manual-gifts' | 'offline-over' | 'quotas' | 'limits' | 'budgets' | 'expiring' | 'unused' | 'running' | 'expired';
export type Tone = 'ok' | 'warn' | 'bad' | 'info';

/** Số tổng API `reports/promo-control` trả (`summary`). Trường mới có thể thiếu ở bản cũ → coi 0. */
export type KiemSoatSummary = Partial<Record<'running' | 'unused' | 'expiring' | 'expired' | 'orders' | 'revenue' | 'discount' | 'gifts' | 'manualLines' | 'manualAmount'
  | 'giftShortOrders' | 'findings' | 'offlinePending' | 'quotaNear' | 'quotaOut' | 'manualGiftLines' | 'manualGiftValue' | 'limitNear' | 'limitOut' | 'budgetNear'
  | 'budgetOver' | 'offlineOver' | 'alertsOpen' | 'giftOver' | 'zeroPrice', number>>;

/** Một số phụ trong khối của mục (vd sắp hết / đã hết, tiền chiết khấu tay). */
export type MucPhu = { label: string; value: number; money?: boolean; tone?: Tone };

export type MucKiemSoat = {
  key: string;
  label: string;
  /** Số hiện cạnh tên mục trong ô chọn và số chính của khối. */
  count: number;
  tone: Tone;
  /** Bảng chi tiết khi chọn mục; null = mục chỉ có số (không có bảng). */
  view: View | null;
  /** Chọn mục thì đặt lọc trạng thái về Chưa xử lý (mục Cảnh báo chưa xử lý). */
  openFilter?: boolean;
  parts?: MucPhu[];
  /** Chú thích rê chuột: nghĩa + cách tính. */
  hint: string;
};

/** Mục chọn sẵn khi mở thẻ. */
export const MUC_MAC_DINH = 'alerts';

const n = (v: number | undefined) => v ?? 0;
/** Màu theo sắp hết / đã hết: có "đã hết / vượt" → đỏ; chỉ "sắp hết" → cam; không có → bình thường. */
const toneHet = (near: number, out: number): Tone => (out ? 'bad' : near ? 'warn' : 'ok');
const toneCo = (v: number, tone: Tone): Tone => (v ? tone : 'ok');

/** Danh sách mục kiểm soát theo thứ tự ô thẻ cũ (NT-BH-085 / 087 / 088 / 092). */
export function mucKiemSoat(s: KiemSoatSummary, o: { expiryDays: number; canCost: boolean }): MucKiemSoat[] {
  const out: MucKiemSoat[] = [
    { key: 'alerts', label: 'Cảnh báo chưa xử lý', count: n(s.alertsOpen), tone: toneCo(n(s.alertsOpen), 'bad'), view: 'findings', openFilter: true,
      hint: 'Cảnh báo trạng thái Mới / Đã xem (chưa Đã xử lý / Bỏ qua) của mọi bảng cảnh báo trong kỳ; bảng mở là đơn lệch phạm vi chương trình, lọc Chưa xử lý' },
    { key: 'running', label: 'CT đang chạy', count: n(s.running), tone: 'info', view: 'running', hint: 'Chương trình khuyến mại đang có hiệu lực hôm nay' },
    { key: 'unused', label: 'Đang chạy chưa có đơn', count: n(s.unused), tone: toneCo(n(s.unused), 'warn'), view: 'unused', hint: 'Chương trình đang chạy nhưng chưa có đơn nào áp trong kỳ' },
    { key: 'expiring', label: `Sắp hết hạn (≤ ${o.expiryDays} ngày)`, count: n(s.expiring), tone: toneCo(n(s.expiring), 'warn'), view: 'expiring',
      hint: `Chương trình còn ≤ ${o.expiryDays} ngày tới ngày kết thúc (đổi số ngày ở ô "Báo sắp hết hạn trước")` },
    { key: 'expired', label: 'Hết hạn trong kỳ', count: n(s.expired), tone: 'ok', view: 'expired', hint: 'Chương trình có ngày kết thúc nằm trong kỳ đang xem' },
    { key: 'quotas', label: 'Hạn mức lượt sắp hết / đã hết', count: n(s.quotaNear) + n(s.quotaOut), tone: toneHet(n(s.quotaNear), n(s.quotaOut)), view: 'quotas',
      parts: [{ label: 'Sắp hết (≥ 80 %)', value: n(s.quotaNear), tone: 'warn' }, { label: 'Đã hết', value: n(s.quotaOut), tone: 'bad' }],
      hint: 'Hạn mức lượt theo cửa hàng: đã dùng ≥ 80 % là sắp hết, dùng hết là đã hết' },
    { key: 'limits', label: 'Hạn mức SL quà / hàng giảm sắp hết / đã hết', count: n(s.limitNear) + n(s.limitOut), tone: toneHet(n(s.limitNear), n(s.limitOut)), view: 'limits',
      parts: [{ label: 'Sắp hết (≥ 80 %)', value: n(s.limitNear), tone: 'warn' }, { label: 'Đã hết', value: n(s.limitOut), tone: 'bad' }],
      hint: 'Tối đa số quà / số hàng được giảm (tổng và từng cửa hàng): ≥ 80 % là sắp hết, dùng hết là đã hết' },
  ];
  if (o.canCost) {
    out.push({ key: 'budgets', label: 'Ngân sách sắp hết / vượt', count: n(s.budgetNear) + n(s.budgetOver), tone: toneHet(n(s.budgetNear), n(s.budgetOver)), view: 'budgets',
      parts: [{ label: 'Sắp hết (≥ 80 %)', value: n(s.budgetNear), tone: 'warn' }, { label: 'Vượt (> 100 %)', value: n(s.budgetOver), tone: 'bad' }],
      hint: 'Ngân sách chương trình: đã dùng = tổng chi phí BH24 (tiền giảm + giá vốn quà); ≥ 80 % sắp hết, > 100 % vượt — chỉ cảnh báo' });
  }
  out.push(
    { key: 'findings', label: 'Dòng lệch phạm vi CT', count: n(s.findings), tone: toneCo(n(s.findings), 'bad'), view: 'findings',
      hint: 'Dòng đơn máy bán / phiếu BH10 áp chương trình ngoài phạm vi (cửa hàng, ngày, mặt hàng, kênh) của chương trình' },
    { key: 'gift-short', label: 'Đơn tặng thiếu quà', count: n(s.giftShortOrders), tone: toneCo(n(s.giftShortOrders), 'warn'), view: 'gift-short',
      hint: 'Đơn tặng ít quà hơn mức chương trình (chỉ có số từ khi máy bán gửi số quà được hưởng)' },
    { key: 'gift-over', label: 'Tặng thừa', count: n(s.giftOver), tone: toneCo(n(s.giftOver), 'bad'), view: 'gift-over',
      hint: 'Dòng quà vượt số quà chương trình cho (máy chủ tự tính lại theo đúng bản chương trình, không dùng số máy gửi): đơn mất mạng gửi bù, phiếu bán BH10. Đơn có mạng tặng thừa bị từ chối ngay' },
    { key: 'zero-price', label: 'Dòng giá 0 không có CT', count: n(s.zeroPrice), tone: toneCo(n(s.zeroPrice), 'warn'), view: 'zero-price',
      hint: 'Dòng bán 0đ không phải quà theo chương trình, không phải quà tay / quà đổi điểm, không phải hàng Nội bộ; và dòng quà không gắn chương trình (BH10)' },
    { key: 'manual', label: 'Dòng chiết khấu tay', count: n(s.manualLines), tone: toneCo(n(s.manualLines), 'warn'), view: 'manual',
      parts: [{ label: 'Tiền chiết khấu tay', value: n(s.manualAmount), money: true }], hint: 'Dòng đơn có chiết khấu nhập tay ở quầy (ngoài chương trình); tiền = tổng tiền giảm tay' },
    { key: 'manual-gifts', label: 'Quà tay', count: n(s.manualGiftLines), tone: toneCo(n(s.manualGiftLines), 'warn'), view: 'manual-gifts',
      parts: [{ label: 'Giá bán quà tay', value: n(s.manualGiftValue), money: true }], hint: 'Dòng quà tặng ngoài chương trình (quà tay); giá trị theo giá bán' },
    { key: 'offline', label: 'Đơn mất mạng lệch KM chờ duyệt', count: n(s.offlinePending), tone: toneCo(n(s.offlinePending), 'warn'), view: null,
      hint: 'Đơn bán lúc mất mạng có khuyến mại khác máy chủ, đang chờ duyệt (duyệt ở màn Đơn mất mạng chờ duyệt)' },
    { key: 'offline-over', label: 'Vượt hạn mức khi mất mạng', count: n(s.offlineOver), tone: toneCo(n(s.offlineOver), 'warn'), view: 'offline-over',
      hint: 'Đơn bán lúc mất mạng làm vượt hạn mức lượt / số lượng của chương trình' },
  );
  return out;
}

/** Nhãn trong ô chọn: tên mục kèm số, vd "Dòng lệch phạm vi CT (3)". */
export const nhanMuc = (m: MucKiemSoat) => `${m.label} (${new Intl.NumberFormat('vi-VN').format(m.count)})`;

/** Mục đang chọn: không còn trong danh sách (vd mất quyền xem chi phí) → mục mặc định. */
export function mucDangChon(list: readonly MucKiemSoat[], key: string | null | undefined): MucKiemSoat | undefined {
  return list.find((m) => m.key === key) ?? list.find((m) => m.key === MUC_MAC_DINH) ?? list[0];
}

/** 4 số theo kỳ luôn hiện ở cột trái. */
export function soTheoKy(s: KiemSoatSummary): { key: string; label: string; value: number; tone?: Tone; hint: string }[] {
  // [2026-12-23 03:00 PM Nguyễn Văn Thủy] LOI-HDSD-#13 — chú thích nói rõ số ở Tổng quan chỉ tính đơn máy bán (POS); phiếu bán BH10 xem ở thẻ Báo cáo (đóng góp)
  return [
    { key: 'orders', label: 'Đơn có áp', value: n(s.orders), hint: 'Số đơn máy bán (POS) trong kỳ có áp ít nhất một chương trình khuyến mại (theo chi nhánh đã chọn); phiếu bán BH10 tính ở thẻ Báo cáo' },
    { key: 'revenue', label: 'Doanh thu đơn có áp', value: n(s.revenue), tone: 'info', hint: 'Tổng tiền đơn máy bán (POS, sau giảm) có áp chương trình trong kỳ; phiếu bán BH10 tính ở thẻ Báo cáo' },
    { key: 'discount', label: 'Tiền giảm theo CT', value: n(s.discount), hint: 'Tổng tiền giảm của các dòng có áp chương trình trong kỳ (không gồm chiết khấu tay)' },
    { key: 'gifts', label: 'Số quà theo CT', value: n(s.gifts), hint: 'Tổng số quà của các dòng quà theo chương trình trong kỳ (không gồm quà tay)' },
  ];
}
