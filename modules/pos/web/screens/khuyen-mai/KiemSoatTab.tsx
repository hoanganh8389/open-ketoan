/**
 * BH18 thẻ Tổng quan (NT-BH-099, trước là thẻ Kiểm soát — phiếu NT-BH-085) — chỉ xem: tổng quan chương trình khuyến mại, hạn mức lượt sắp hết (≥ 80 %) / đã hết, chương trình sắp hết
 * hạn (cài đặt số ngày, mặc định 3), đơn máy bán lệch phạm vi chương trình, chiết khấu nhập tay, tặng ít hơn mức chương trình. Bấm ô số → bảng
 * tương ứng; bấm dòng có đơn → chi tiết đơn. Kỳ mặc định tháng này.
 * NT-BH-087 C12: bảng Quà tay (giá bán; giá vốn chỉ khi có quyền xem giá vốn pos:report), người giảm + lý do ở Chiết khấu tay, lý do hạ quà ở
 * Tặng thiếu quà, ô số Quà tay, khối Nhân viên được tặng quà / giảm tay (xem: pos:promo-control; sửa: pos:manual-promo-grant), lý do từng dòng ở chi tiết đơn.
 */
// [2026-12-04 10:55 AM Võ Hoàng] NGHIEM-THU — NT-BH-085: thẻ Kiểm soát BH18 (đóng góp)
// [2026-12-04 01:35 PM Võ Hoàng] NGHIEM-THU — NT-BH-087: bảng Quà tay, người giảm + lý do, lý do hạ quà, khối nhân viên quà tay / giảm tay (đóng góp)
// [2026-12-04 02:53 PM Võ Hoàng] NGHIEM-THU — NT-BH-088: ô số + bảng hạn mức số lượng sắp hết / đã hết, ngân sách sắp hết / vượt (đã dùng theo cửa hàng — chỉ người có pos:report),
// cột chi nhánh, lọc chi nhánh (D3, D5, D9) (đóng góp)
// [2026-12-04 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-092 (E7): mỗi bảng cảnh báo có cột Trạng thái / Người, giờ xử lý / Ghi chú, lọc trạng thái (mặc định Chưa xử lý),
// ô số cảnh báo chưa xử lý, chọn nhiều dòng → Đã xử lý / Bỏ qua, chi tiết + lịch sử; bảng đơn vượt hạn mức khi mất mạng; dòng phiếu bán BH10 (đóng góp)
import { useEffect, useState } from 'react';
import { DataGrid, ErrorBox, Loading, errorText, useApi, useCan, useMutation, useQuery, useQueryClient, type GridColumn } from '@bizcity/ui-kit';
import { M, RangeLayout, SideStats, ngay, time, useRange, vnd } from '../../lib';
// [2026-12-07 11:10 AM Võ Hoàng] NGHIEM-THU — NT-BH-097 G4: bỏ 18 ô thẻ — cột trái 4 số theo kỳ + ô chọn Mục kiểm soát, bên phải khối số liệu của mục + bảng (đóng góp)
import { MUC_MAC_DINH, mucDangChon, mucKiemSoat, soTheoKy, type MucKiemSoat, type View } from './kiem-soat-muc';
import { NhanVienQuaTay } from './NhanVienQuaTay';
import { CanhBaoChiTiet, LocTrangThai, XuLyNhieu, alertCols, matchFilter, type StatusFilter, type WithAlert } from './CanhBaoXuLy';

type PolicyRow = WithAlert & { key: string; name: string; from: string; to: string | null; branches: string[]; orders: number; daysLeft: number | null };
type QuotaRow = WithAlert & { key: string; name: string; branch: string; quota: number; used: number; level: 'near' | 'out'; unit?: string };
type LimitRow = WithAlert & { key: string; name: string; kind: 'gift' | 'discountQty'; branch: string; unit: string; max: number; used: number; level: 'near' | 'out' };
type BudgetRow = WithAlert & { key: string; name: string; budget: number; used: number; pct: number | null; level: 'near' | 'over' | null; shops: { branch: string; unit: string; used: number }[] };
/** NT-BH-092: đơn máy bán vượt hạn mức lượt / số lượng khi mất mạng (gửi bù vẫn nhận). */
type OfflineRow = WithAlert & { orderId: string; code: string; branch: string; date: string; key: string; name: string };
type Group = { code: string; name: string; shops: { code: string; name: string }[] };
type Finding = WithAlert & {
  source?: 'phieu-ban';
  kind: 'branch' | 'sku' | 'date' | 'exclusive' | 'gift-short'; orderId: string; code: string; branch: string; date: string; cashier: string;
  key: string; name: string; sku?: string; entitled?: number; given?: number; message: string; reason?: string;
};
type ManualRow = WithAlert & { orderId: string; code: string; branch: string; date: string; cashier: string; giver?: string; sku: string; name: string; qty: number; kind: 'amount' | 'percent'; value: number; amount: number; reason?: string };
type GiftRow = WithAlert & {
  orderId: string; code: string; branch: string; date: string; time: string; giver: string; lineId: string; sku: string; name: string; unit: string; qty: number;
  unitPrice: number; saleValue: number; reason: string; unitCost?: number | null; costAmount?: number | null; costMonth?: string | null; provisional?: boolean;
};
type Result = {
  summary: Record<'running' | 'unused' | 'expiring' | 'expired' | 'orders' | 'revenue' | 'discount' | 'gifts' | 'manualLines' | 'manualAmount' | 'giftShortOrders' | 'findings' | 'offlinePending' | 'quotaNear' | 'quotaOut' | 'manualGiftLines' | 'manualGiftValue'
    | 'limitNear' | 'limitOut' | 'budgetNear' | 'budgetOver' | 'offlineOver' | 'alertsOpen', number>;
  running: PolicyRow[]; unused: PolicyRow[]; expiring: PolicyRow[]; expired: PolicyRow[]; quotas: QuotaRow[]; findings: Finding[]; manual: ManualRow[]; manualGifts?: GiftRow[]; expiryDays: number;
  limits?: LimitRow[]; budgets?: BudgetRow[]; groups?: Group[];
  offlineOver?: OfflineRow[]; docFindings?: Finding[]; canHandleAlerts?: boolean;
  closedAlerts?: { expiring: PolicyRow[]; quotas: QuotaRow[]; limits: LimitRow[]; budgets: BudgetRow[] };
};
type OrderLine = { lineId: string; sku: string; name: string; unit: string; qty: number; unitPrice: number; promoDiscount: number; manualDiscount: number; amount: number; isGift: boolean; policyKey: string; manualGift?: boolean; reason?: string };
type OrderView = { orderId: string; code: string; branch: string; date: string; cashier: string; total: number; lines: OrderLine[]; gifts: { policyKey: string; sku: string; entitled: number; given: number; reason?: string }[] };

const EXPIRY_KEY = 'bizcity.pos.promo_expiry_days';
const KIND_LABEL: Record<Finding['kind'], string> = {
  branch: 'Cửa hàng ngoài phạm vi', sku: 'Mã hàng ngoài phạm vi', date: 'Ngoài thời gian chương trình', exclusive: 'Chồng CT áp riêng', 'gift-short': 'Tặng thiếu quà',
};
/** Bảng có cảnh báo (cột trạng thái, lọc, xử lý). */
const ALERT_VIEWS: readonly View[] = ['findings', 'gift-short', 'manual', 'manual-gifts', 'offline-over', 'quotas', 'limits', 'budgets', 'expiring'];
const VIEW_LABEL: Record<View, string> = {
  findings: 'Đơn / phiếu lệch phạm vi chương trình', 'offline-over': 'Đơn vượt hạn mức khi mất mạng', 'gift-short': 'Đơn tặng ít hơn mức chương trình', manual: 'Chiết khấu nhập tay', 'manual-gifts': 'Quà tay (quà ngoài chương trình)', quotas: 'Hạn mức lượt sắp hết / đã hết',
  limits: 'Hạn mức số lượng quà / hàng được giảm sắp hết / đã hết', budgets: 'Ngân sách chương trình (đã dùng = tổng chi phí BH24)',
  expiring: 'Chương trình sắp hết hạn', unused: 'Chương trình đang chạy chưa phát sinh đơn trong kỳ', running: 'Chương trình đang chạy', expired: 'Chương trình đã hết hạn trong kỳ',
};

/** Đầu tháng → hôm nay (K11). */
export function monthStart(today: string): string {
  return `${today.slice(0, 8)}01`;
}

const policyCols: GridColumn<PolicyRow>[] = [
  { key: 'key', header: 'Mã', type: 'code', width: 130 },
  { key: 'name', header: 'Chương trình', width: 240 },
  { key: 'from', header: 'Từ ngày', type: 'date', width: 90 },
  // [2026-12-07 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-098 H3 (P3): Đến ngày dd/mm/yyyy như Từ ngày (trước hiện chuỗi gốc); trống = "không hạn", sắp cùng ô trống (đóng góp)
  { key: 'to', header: 'Đến ngày', type: 'date', width: 90, value: (r) => r.to ?? '', render: (r) => (r.to ? ngay(r.to) : 'không hạn') },
  { key: 'daysLeft', header: 'Còn (ngày)', type: 'number', width: 80, value: (r) => r.daysLeft },
  { key: 'branches', header: 'Cửa hàng', width: 160, value: (r) => (r.branches.length ? r.branches.join(', ') : 'Mọi cửa hàng') },
  { key: 'orders', header: 'Số đơn trong kỳ', type: 'number', sum: true, width: 90 },
];
const quotaCols: GridColumn<QuotaRow>[] = [
  { key: 'level', header: 'Mức', width: 90, value: (r) => (r.level === 'out' ? 'Đã hết' : 'Sắp hết'), render: (r) => <span className={`badge ${r.level === 'out' ? 'badge-red' : 'badge-yellow'}`}>{r.level === 'out' ? 'Đã hết' : 'Sắp hết'}</span> },
  { key: 'key', header: 'Mã', type: 'code', width: 130 },
  { key: 'name', header: 'Chương trình', width: 220 },
  { key: 'branch', header: 'Cửa hàng', type: 'code', width: 90 },
  { key: 'unit', header: 'Chi nhánh', type: 'code', width: 90, value: (r) => r.unit ?? '', title: 'Đơn vị cấp trên của cửa hàng theo cơ cấu tổ chức (DM16)' },
  { key: 'used', header: 'Đã dùng', type: 'number', width: 80 },
  { key: 'quota', header: 'Hạn mức', type: 'number', width: 80 },
  { key: 'pct', header: '% đã dùng', type: 'number', width: 80, value: (r) => (r.quota ? Math.round((r.used / r.quota) * 100) : 100), render: (r) => `${r.quota ? Math.round((r.used / r.quota) * 100) : 100} %` },
];
const levelBadge = (level: 'near' | 'out' | 'over' | null) => {
  const t = level === 'out' ? ['badge-red', 'Đã hết'] : level === 'over' ? ['badge-red', 'Vượt'] : level === 'near' ? ['badge-yellow', 'Sắp hết'] : ['badge-green', 'Trong mức'];
  return <span className={`badge ${t[0]}`}>{t[1]}</span>;
};
const levelText = (level: 'near' | 'out' | 'over' | null) => (level === 'out' ? 'Đã hết' : level === 'over' ? 'Vượt' : level === 'near' ? 'Sắp hết' : 'Trong mức');
const limitCols: GridColumn<LimitRow>[] = [
  { key: 'level', header: 'Mức', width: 90, value: (r) => levelText(r.level), render: (r) => levelBadge(r.level), title: 'Sắp hết: đã dùng ≥ 80 % hạn mức; Đã hết: đã dùng = hạn mức (máy chủ không nhận thêm)' },
  { key: 'key', header: 'Mã', type: 'code', width: 130 },
  { key: 'name', header: 'Chương trình', width: 200 },
  { key: 'kind', header: 'Loại hạn mức', width: 150, value: (r) => (r.kind === 'gift' ? 'SL quà tặng' : 'SL hàng được giảm'), title: 'Số lượng quy ĐVT nhỏ nhất' },
  { key: 'branch', header: 'Cửa hàng', type: 'code', width: 90, value: (r) => r.branch || 'Tổng CT', title: 'Tổng CT = mức tổng cả chương trình (mọi cửa hàng)' },
  { key: 'unit', header: 'Chi nhánh', type: 'code', width: 90, title: 'Đơn vị cấp trên của cửa hàng theo cơ cấu tổ chức (DM16)' },
  { key: 'used', header: 'Đã dùng', type: 'qty', width: 80, title: 'Đơn máy bán + phiếu bán BH10 chưa trả (mọi kỳ)' },
  { key: 'max', header: 'Hạn mức', type: 'qty', width: 80 },
  { key: 'pct', header: '% đã dùng', type: 'number', width: 80, value: (r) => (r.max ? Math.round((r.used / r.max) * 100) : 100), render: (r) => `${r.max ? Math.round((r.used / r.max) * 100) : 100} %` },
];
const budgetCols: GridColumn<BudgetRow>[] = [
  { key: 'level', header: 'Mức', width: 90, value: (r) => levelText(r.level), render: (r) => levelBadge(r.level), title: 'Sắp hết: đã dùng ≥ 80 % ngân sách; Vượt: > 100 %. Chỉ cảnh báo — vẫn bán' },
  { key: 'key', header: 'Mã', type: 'code', width: 130 },
  { key: 'name', header: 'Chương trình', width: 220 },
  { key: 'budget', header: 'Ngân sách', type: 'money', sum: true, width: 120, title: 'Ngân sách tiền cả chương trình (khai ở BH18, hộp Hạn mức SL / ngân sách)' },
  { key: 'used', header: 'Đã dùng', type: 'money', sum: true, width: 120, title: 'Tổng chi phí BH24 của chương trình: tiền giảm + giá vốn quà (từ đơn đầu tiên đến hôm nay, mọi cửa hàng)' },
  { key: 'pct', header: '% ngân sách', type: 'number', width: 90, value: (r) => r.pct, render: (r) => (r.pct === null ? '' : `${r.pct} %`) },
];
const budgetShopCols: GridColumn<BudgetRow['shops'][number]>[] = [
  { key: 'branch', header: 'Cửa hàng', type: 'code', width: 100 },
  { key: 'unit', header: 'Chi nhánh', type: 'code', width: 100, title: 'Đơn vị cấp trên của cửa hàng theo cơ cấu tổ chức (DM16)' },
  { key: 'used', header: 'Đã dùng', type: 'money', sum: true, width: 120, title: 'Tổng chi phí BH24 của chương trình ở cửa hàng' },
];

const orderBase = <T extends { date: string; code: string; branch: string; cashier: string }>(): GridColumn<T>[] => [
  { key: 'date', header: 'Ngày', type: 'date', width: 90 },
  { key: 'code', header: 'Đơn', type: 'code', width: 130 },
  { key: 'branch', header: 'Cửa hàng', type: 'code', width: 80 },
  { key: 'cashier', header: 'Thu ngân', width: 130 },
];
const findingCols: GridColumn<Finding>[] = [
  ...orderBase<Finding>(),
  { key: 'source', header: 'Nguồn', width: 80, value: (r) => (r.source === 'phieu-ban' ? 'BH10' : 'Máy bán'), title: 'Máy bán = đơn máy bán POS; BH10 = phiếu bán nhập tay (hậu kiểm lúc duyệt phiếu)' },
  { key: 'kind', header: 'Loại', width: 170, value: (r) => KIND_LABEL[r.kind] },
  { key: 'key', header: 'Chương trình', type: 'code', width: 130 },
  { key: 'name', header: 'Tên chương trình', width: 180 },
  { key: 'sku', header: 'Mã hàng', type: 'code', width: 110, value: (r) => r.sku ?? '' },
  { key: 'message', header: 'Nội dung', width: 320 },
];
const shortCols: GridColumn<Finding>[] = [
  ...orderBase<Finding>(),
  { key: 'key', header: 'Chương trình', type: 'code', width: 130 },
  { key: 'name', header: 'Tên chương trình', width: 180 },
  { key: 'sku', header: 'Mã quà', type: 'code', width: 110, value: (r) => r.sku ?? '' },
  { key: 'entitled', header: 'CT cho', type: 'qty', sum: true, width: 70, value: (r) => r.entitled ?? 0 },
  { key: 'given', header: 'Đã tặng', type: 'qty', sum: true, width: 70, value: (r) => r.given ?? 0 },
  { key: 'short', header: 'Thiếu', type: 'qty', sum: true, width: 70, value: (r) => (r.entitled ?? 0) - (r.given ?? 0) },
  { key: 'reason', header: 'Lý do hạ quà', width: 220, value: (r) => r.reason ?? '', title: 'Lý do thu ngân gõ khi tặng ít hơn mức chương trình (bắt buộc từ NT-BH-087; đơn cũ để trống)' },
];
const manualCols: GridColumn<ManualRow>[] = [
  ...orderBase<ManualRow>(),
  { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 },
  { key: 'name', header: 'Tên hàng', width: 200 },
  { key: 'qty', header: 'SL', type: 'qty', width: 60 },
  { key: 'how', header: 'Nhập tay', width: 100, value: (r) => (r.kind === 'percent' ? `${r.value} %` : vnd(r.value)) },
  { key: 'amount', header: 'Tiền giảm', type: 'money', sum: true, width: 110 },
  { key: 'giver', header: 'Người giảm', width: 130, value: (r) => r.giver ?? r.cashier, title: 'Tài khoản máy bán gửi đơn (người có tên trong danh sách được giảm tay)' },
  { key: 'reason', header: 'Lý do', width: 220, value: (r) => r.reason ?? '', title: 'Lý do gõ tự do khi giảm tay (bắt buộc từ NT-BH-087; đơn cũ để trống)' },
];
/** Bảng Quà tay: cột giá vốn chỉ thêm khi người xem có quyền xem giá vốn (pos:report). */
const giftCols = (cost: boolean): GridColumn<GiftRow>[] => [
  { key: 'date', header: 'Ngày', type: 'date', width: 90 },
  // [2026-12-07 11:55 AM Võ Hoàng] NGHIEM-THU — NT-BH-098 H3: giờ theo giờ Việt Nam (thời điểm UTC không còn cắt chuỗi lệch 7 tiếng), sắp theo giá trị gốc (đóng góp)
  { key: 'time', header: 'Giờ', width: 60, value: (r) => r.time, render: (r) => time(r.time).slice(11), title: 'Giờ máy chủ nhận đơn (giờ Việt Nam)' },
  { key: 'code', header: 'Đơn', type: 'code', width: 130 },
  { key: 'branch', header: 'Cửa hàng', type: 'code', width: 80 },
  { key: 'giver', header: 'Người tặng', width: 130, title: 'Tài khoản máy bán gửi đơn' },
  { key: 'sku', header: 'Mã quà', type: 'code', width: 110 },
  { key: 'name', header: 'Tên hàng', width: 200 },
  { key: 'qty', header: 'SL', type: 'qty', sum: true, width: 60 },
  { key: 'saleValue', header: 'Giá bán', type: 'money', sum: true, width: 110, title: 'Giá bảng giá cửa hàng lúc tặng × SL (chỉ để xem — dòng quà 0đ, không thu tiền)' },
  ...(cost ? ([
    { key: 'unitCost', header: 'Đơn giá vốn', type: 'money', width: 100, value: (r) => r.unitCost ?? null, title: 'Giá vốn bình quân tháng của cửa hàng (ĐVT nhỏ nhất); tháng chưa tính → tháng gần nhất (tạm tính)' },
    {
      key: 'costAmount', header: 'Giá vốn', type: 'money', sum: true, width: 110, value: (r) => r.costAmount ?? null,
      render: (r) => (r.costAmount === null || r.costAmount === undefined ? 'chưa có' : `${vnd(r.costAmount)}${r.provisional ? ' (tạm tính)' : ''}`),
      title: 'SL quy ĐVT nhỏ nhất × đơn giá vốn — vào tài khoản giá vốn quà chung',
    },
  ] as GridColumn<GiftRow>[]) : []),
  { key: 'reason', header: 'Lý do', width: 240, title: 'Lý do gõ tự do khi thêm quà ngoài chương trình' },
];
const offlineCols: GridColumn<OfflineRow>[] = [
  { key: 'date', header: 'Ngày', type: 'date', width: 90 },
  { key: 'code', header: 'Đơn', type: 'code', width: 130 },
  { key: 'branch', header: 'Cửa hàng', type: 'code', width: 80 },
  { key: 'key', header: 'Chương trình', type: 'code', width: 130 },
  { key: 'name', header: 'Tên chương trình', width: 220 },
  { key: 'what', header: 'Nội dung', width: 300, value: () => 'Bán lúc mất mạng khi đã hết lượt / hết hạn mức số lượng — gửi bù vẫn nhận', title: 'Máy chủ nhận vì khách đã trả tiền; đơn vẫn đếm vào đã dùng' },
];
const lineCols: GridColumn<OrderLine>[] = [
  { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 },
  { key: 'name', header: 'Tên hàng', width: 200, render: (l) => <>{l.name}{l.isGift && <span className="badge badge-gray"> {l.manualGift ? 'quà tay' : 'quà'}</span>}</>, value: (l) => l.name },
  { key: 'unit', header: 'ĐVT', width: 60 },
  { key: 'qty', header: 'SL', type: 'qty', width: 60 },
  { key: 'unitPrice', header: 'Đơn giá', type: 'money', width: 100 },
  { key: 'policyKey', header: 'Chương trình', type: 'code', width: 130 },
  { key: 'promoDiscount', header: 'Giảm theo CT', type: 'money', sum: true, width: 100 },
  { key: 'manualDiscount', header: 'CK tay', type: 'money', sum: true, width: 90 },
  { key: 'amount', header: 'Thành tiền', type: 'money', sum: true, width: 110 },
  { key: 'reason', header: 'Lý do', width: 200, value: (l) => l.reason ?? '', title: 'Lý do giảm tay / quà tay của dòng (NT-BH-087)' },
];

function ChiTietDon({ orderId }: { orderId: string }) {
  const api = useApi();
  const q = useQuery({ queryKey: ['pos-admin', 'promo-control-order', orderId], queryFn: () => api.get<OrderView>(`${M}/reports/promo-control`, { orderId }) });
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={errorText(q.error)} />;
  const o = q.data!;
  return (
    <div className="card" style={{ marginTop: 8, padding: 8 }}>
      <b>Đơn {o.code} · {o.branch} · {o.date} · {o.cashier} · tổng {vnd(o.total)}</b>
      <DataGrid rows={o.lines} columns={lineCols} rowKey={(l) => l.lineId} storageKey="pos.kiem-soat.dong" maxHeight="28vh" exportName={`don-${o.code}`} />
      {o.gifts.length > 0 && (
        <div className="muted" style={{ marginTop: 4 }}>
          Quà máy bán tính: {o.gifts.map((g) => `${g.policyKey} · ${g.sku}: CT cho ${g.entitled}, tặng ${g.given}${g.reason ? ` (lý do: ${g.reason})` : ''}`).join(' — ')}
        </div>
      )}
    </div>
  );
}

function ExpiryDays({ value }: { value: number }) {
  const api = useApi();
  const can = useCan();
  const qc = useQueryClient();
  const [v, setV] = useState(String(value));
  const writable = can('settings:write');
  const save = useMutation({
    mutationFn: async () => {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 0 || n > 60) throw new Error('Số ngày 0–60');
      await api.put(`/api/v1/settings/values/${EXPIRY_KEY}`, { key: EXPIRY_KEY, value: n });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['pos-admin', 'promo-control'] }),
  });
  return (
    <span className="row" style={{ gap: 6, alignItems: 'center' }} title={writable ? 'Chương trình còn ≤ số ngày này đến ngày kết thúc thì báo Sắp hết hạn' : 'Cần quyền ghi cấu hình (settings:write)'}>
      Báo sắp hết hạn trước
      <input className="input" style={{ width: 56 }} type="number" min={0} max={60} value={v} disabled={!writable} onChange={(e) => setV(e.target.value)} />
      ngày
      {writable && <button type="button" className="btn btn-sm" disabled={save.isPending || v === String(value)} onClick={() => save.mutate()}>Lưu</button>}
      {save.error && <span className="text-danger">{errorText(save.error)}</span>}
    </span>
  );
}

/** Màu chữ theo cảnh báo (ô chọn, khối số liệu) — như viền ô thẻ cũ. */
const TONE_INK: Record<string, string | undefined> = { bad: '#d93036', warn: '#d9790f', info: '#2b6cb0', ok: undefined };

// [2026-12-07 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-099 B2: thẻ Tổng quan (thay Kiểm soát) — bỏ ô chọn ở cột trái, số cảnh báo thành khối ô bấm được ở bên phải (đỏ / cam theo mức), bấm ra bảng ngay dưới (đóng góp)
/** Khối số cảnh báo (NT-BH-099 B2): mỗi mục một ô bấm được — tên + số, màu theo mức; ô đang chọn viền đậm. */
function KhoiSoCanhBao({ list, chon, onChon }: { list: readonly MucKiemSoat[]; chon: string; onChon: (key: string) => void }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 6, marginBottom: 8 }}>
      {list.map((m) => {
        const on = m.key === chon;
        return (
          <button key={m.key} type="button" title={`${m.hint}${m.view === null ? '. Mục này chỉ có số, không có bảng chi tiết ở đây.' : ' — bấm để xem bảng'}`} onClick={() => onChon(m.key)}
            className="card" style={{ textAlign: 'left', padding: '6px 10px', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 2,
              border: on ? '2px solid var(--brand-500, #2f7d5b)' : '1px solid var(--line-soft, #e3e8ee)', borderLeft: `4px solid ${TONE_BORDER[m.tone]}`, background: on ? 'var(--brand-50, #eef7f2)' : undefined }}>
            <small className="muted" style={{ lineHeight: 1.2 }}>{m.label}</small>
            <b style={{ fontSize: 18, fontVariantNumeric: 'tabular-nums', color: TONE_INK[m.tone] }}>{vnd(m.count)}</b>
          </button>
        );
      })}
    </div>
  );
}
const TONE_BORDER: Record<string, string> = { bad: '#e5484d', warn: '#f0901d', info: '#3b82c4', ok: 'var(--line-soft, #e3e8ee)' };

/** Khối số liệu của mục đang chọn (NT-BH-097 G4): tên, số chính, số phụ (sắp hết / đã hết, tiền), nghĩa + cách tính. */
function KhoiMuc({ muc }: { muc: MucKiemSoat }) {
  const border = { bad: '#e5484d', warn: '#f0901d', info: '#3b82c4', ok: 'var(--brand-500, #2f7d5b)' }[muc.tone];
  return (
    <div className="card" title={muc.hint} style={{ display: 'flex', alignItems: 'center', gap: 24, flexWrap: 'wrap', padding: '8px 14px', marginBottom: 8, borderLeft: `4px solid ${border}` }}>
      <span style={{ display: 'flex', flexDirection: 'column' }}>
        <small className="muted">{muc.label}</small>
        <b style={{ fontSize: 22, fontVariantNumeric: 'tabular-nums', color: TONE_INK[muc.tone] }}>{vnd(muc.count)}</b>
      </span>
      {muc.parts?.map((p) => (
        <span key={p.label} style={{ display: 'flex', flexDirection: 'column' }}>
          <small className="muted">{p.label}</small>
          <b style={{ fontSize: 16, fontVariantNumeric: 'tabular-nums', color: p.value ? TONE_INK[p.tone ?? 'ok'] : undefined }}>{vnd(p.value)}{p.money ? 'đ' : ''}</b>
        </span>
      ))}
      <span className="muted" style={{ flex: '1 1 260px', fontSize: 12 }}>{muc.hint}{muc.view === null ? '. Mục này chỉ có số, không có bảng chi tiết ở đây.' : ''}</span>
    </div>
  );
}

export function KiemSoatTab({ today }: { today: string }) {
  const base = useRange({});
  // K11: kỳ mặc định tháng này (đầu tháng → hôm nay) cho tới lần bấm Tìm kiếm đầu tiên.
  const [first, setFirst] = useState(true);
  useEffect(() => { base.setDraft({ ...base.draft, from: monthStart(today), to: today }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const r = { ...base, apply: () => { setFirst(false); base.apply(); } };
  const api = useApi();
  const can = useCan();
  const a = first ? { ...base.applied, from: monthStart(today), to: today } : base.applied;
  const query = Object.fromEntries(Object.entries({ from: a.from, to: a.to, branchCodes: a.branches }).filter(([, x]) => x));
  const q = useQuery({ queryKey: ['pos-admin', 'promo-control', query], queryFn: () => api.get<Result>(`${M}/reports/promo-control`, query) });
  const [mucKey, setMucKey] = useState<string>(MUC_MAC_DINH);
  const [order, setOrder] = useState<string | null>(null);
  const [budgetKey, setBudgetKey] = useState<string | null>(null);
  // NT-BH-092: lọc trạng thái (mặc định Chưa xử lý), dòng đã chọn, cảnh báo đang mở chi tiết.
  const [filter, setFilter] = useState<StatusFilter>('open');
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [alertId, setAlertId] = useState<number | null>(null);
  const toggle = (id: number) => setPicked((p) => { const x = new Set(p); if (x.has(id)) x.delete(id); else x.add(id); return x; });
  const [unit, setUnit] = useState('');
  const d = q.data;
  const canCost = can('pos:report');
  const budget = d?.budgets?.find((b) => b.key === budgetKey) ?? null;
  const s = d?.summary;
  const list: MucKiemSoat[] = d && s ? mucKiemSoat(s, { expiryDays: d.expiryDays, canCost }) : [];
  const muc = mucDangChon(list, mucKey);
  const view: View | null = muc?.view ?? null;
  const chonMuc = (key: string) => {
    setMucKey(key);
    if (list.find((m) => m.key === key)?.openFilter) setFilter('open');
    setOrder(null); setAlertId(null); setPicked(new Set());
  };
  // Bấm dòng đơn: chi tiết đơn máy bán (phiếu BH10 không có) + chi tiết cảnh báo; dòng chương trình: chi tiết cảnh báo.
  const onOrder = (x: { orderId: string; source?: string } & WithAlert) => { setOrder(x.source === 'phieu-ban' ? null : x.orderId); setAlertId(x.alert?.id ?? null); };
  const onAlert = (x: WithAlert) => setAlertId(x.alert?.id ?? null);
  const closed = d?.closedAlerts;
  const shown = <T extends WithAlert>(live: T[], old: T[] = []) => [...live, ...(filter === 'open' ? [] : old)].filter((r) => matchFilter(r, filter));
  const rowsOf: Partial<Record<View, WithAlert[]>> = d ? {
    findings: shown([...d.findings, ...(d.docFindings ?? [])].filter((x) => x.kind !== 'gift-short')),
    'gift-short': shown([...d.findings, ...(d.docFindings ?? [])].filter((x) => x.kind === 'gift-short')),
    manual: shown(d.manual), 'manual-gifts': shown(d.manualGifts ?? []), 'offline-over': shown(d.offlineOver ?? []),
    quotas: shown(d.quotas, closed?.quotas), limits: shown(d.limits ?? [], closed?.limits), budgets: shown((d.budgets ?? []).filter((b) => b.level), closed?.budgets),
    expiring: shown(d.expiring, closed?.expiring),
  } : {};
  const viewRows = (view && rowsOf[view]) || [];
  const isAlertView = view !== null && ALERT_VIEWS.includes(view);
  const ac = <T extends WithAlert>() => alertCols<T>(picked, toggle);
  const pickAll = () => setPicked(new Set(viewRows.filter((r) => r.alert?.canHandle && (r.alert.status === 'new' || r.alert.status === 'seen')).map((r) => r.alert!.id)));
  return (
    <RangeLayout r={r} id="pos-kiem-soat-km" ghim side={d && s ? (
      <SideStats title="Theo kỳ đang xem" items={soTheoKy(s)} />
    ) : undefined} more={(d?.groups?.length ?? 0) > 0 && (
      <label className="rp-field" title="Chọn chi nhánh = chọn mọi cửa hàng của chi nhánh (cơ cấu tổ chức DM16) rồi bấm Tìm kiếm">
        <span>Chi nhánh</span>
        <select className="select input" value={unit} onChange={(e) => {
          setUnit(e.target.value);
          const g = d?.groups?.find((x) => x.code === e.target.value);
          r.setDraft({ ...r.draft, branches: g ? g.shops.map((x) => x.code).join(',') : '' });
        }}>
          <option value="">Tất cả</option>
          {d?.groups?.map((g) => <option key={g.code} value={g.code}>{g.code} — {g.name} ({g.shops.length} cửa hàng)</option>)}
        </select>
      </label>
    )}>
      {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : d && s && (
        <>
          {/* NT-BH-099 B2: khối số cảnh báo — bấm một số → bảng tương ứng ngay dưới */}
          <KhoiSoCanhBao list={list} chon={muc?.key ?? ''} onChon={chonMuc} />
          {muc?.parts?.length ? <KhoiMuc muc={muc} /> : null}
          <div className="row" style={{ justifyContent: 'space-between', margin: '8px 0', gap: 8, flexWrap: 'wrap' }}>
            <b>{view ? VIEW_LABEL[view] : ''}</b>
            <span className="row" style={{ gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              {isAlertView && <LocTrangThai value={filter} onChange={(v) => { setFilter(v); setPicked(new Set()); }} />}
              <ExpiryDays key={d.expiryDays} value={d.expiryDays} />
            </span>
          </div>
          {isAlertView && d.canHandleAlerts && <XuLyNhieu ids={[...picked]} onPickAll={pickAll} onDone={() => setPicked(new Set())} />}
          {view === 'findings' && <DataGrid rows={viewRows as Finding[]} columns={[...ac<Finding>(), ...findingCols]} rowKey={(x, i) => `${x.orderId}-${x.kind}-${x.key}-${x.sku ?? ''}-${i}`} storageKey="pos.kiem-soat.lech" onRowClick={onOrder} emptyText="Không có đơn lệch phạm vi chương trình" maxHeight="40vh" exportName="kiem-soat-don-lech" />}
          {view === 'gift-short' && <DataGrid rows={viewRows as Finding[]} columns={[...ac<Finding>(), ...shortCols]} rowKey={(x, i) => `${x.orderId}-${x.key}-${x.sku ?? ''}-${i}`} storageKey="pos.kiem-soat.thieu-qua" onRowClick={onOrder} emptyText="Không có đơn tặng thiếu quà (chỉ có số từ khi máy bán gửi số quà được hưởng)" maxHeight="40vh" exportName="kiem-soat-thieu-qua" />}
          {view === 'manual' && <DataGrid rows={viewRows as ManualRow[]} columns={[...ac<ManualRow>(), ...manualCols]} rowKey={(x, i) => `${x.orderId}-${x.sku}-${i}`} storageKey="pos.kiem-soat.ck-tay" onRowClick={onOrder} emptyText="Không có chiết khấu nhập tay" maxHeight="40vh" exportName="kiem-soat-ck-tay" />}
          {view === 'offline-over' && <DataGrid rows={viewRows as OfflineRow[]} columns={[...ac<OfflineRow>(), ...offlineCols]} rowKey={(x) => `${x.orderId}-${x.key}`} storageKey="pos.kiem-soat.vuot-mat-mang" onRowClick={onOrder} emptyText="Không có đơn vượt hạn mức khi mất mạng" maxHeight="40vh" exportName="kiem-soat-vuot-mat-mang" />}
          {view === 'manual-gifts' && <DataGrid rows={viewRows as GiftRow[]} columns={[...ac<GiftRow>(), ...giftCols(can('pos:report'))]} rowKey={(x) => `${x.orderId}-${x.lineId}`} storageKey="pos.kiem-soat.qua-tay" onRowClick={onOrder} emptyText="Không có quà tay trong kỳ" maxHeight="40vh" exportName="kiem-soat-qua-tay" />}
          {view === 'quotas' && <DataGrid rows={viewRows as QuotaRow[]} columns={[...ac<QuotaRow>(), ...quotaCols]} rowKey={(x) => `${x.key}-${x.branch}-${x.level}-${x.alert?.id ?? ''}`} storageKey="pos.kiem-soat.han-muc" onRowClick={onAlert} emptyText="Không có hạn mức lượt sắp hết" maxHeight="40vh" exportName="kiem-soat-han-muc" />}
          {view === 'limits' && <DataGrid rows={viewRows as LimitRow[]} columns={[...ac<LimitRow>(), ...limitCols]} rowKey={(x) => `${x.key}-${x.kind}-${x.branch}-${x.level}-${x.alert?.id ?? ''}`} storageKey="pos.kiem-soat.han-muc-sl" onRowClick={onAlert} emptyText="Không có hạn mức số lượng sắp hết" maxHeight="40vh" exportName="kiem-soat-han-muc-so-luong" />}
          {view === 'budgets' && canCost && <>
            <DataGrid rows={viewRows as BudgetRow[]} columns={[...ac<BudgetRow>(), ...budgetCols]} rowKey={(x) => `${x.key}-${x.level ?? ''}-${x.alert?.id ?? ''}`} storageKey="pos.kiem-soat.ngan-sach" onRowClick={(x) => { setBudgetKey(x.key); onAlert(x); }}
              rowClassName={(x) => (x.key === budgetKey ? 'selected' : '')} emptyText="Chưa có chương trình nào đặt ngân sách" maxHeight="30vh" exportName="kiem-soat-ngan-sach" />
            {budget && <div className="card" style={{ marginTop: 8, padding: 8 }}>
              <b>{budget.key} — đã dùng theo cửa hàng</b>
              <DataGrid rows={budget.shops} columns={budgetShopCols} rowKey={(x) => x.branch} storageKey="pos.kiem-soat.ngan-sach-shop" maxHeight="24vh" exportName={`ngan-sach-${budget.key}`} />
            </div>}
          </>}
          {view === 'expiring' && (
            <DataGrid rows={viewRows as PolicyRow[]} columns={[...ac<PolicyRow>(), ...policyCols]} rowKey={(x) => `${x.key}-${x.alert?.id ?? ''}`} storageKey="pos.kiem-soat.ct-het-han" onRowClick={onAlert} emptyText="Không có chương trình" maxHeight="40vh" exportName="kiem-soat-expiring" />
          )}
          {(view === 'unused' || view === 'running' || view === 'expired') && (
            <DataGrid rows={d[view]} columns={policyCols} rowKey={(x) => x.key} storageKey="pos.kiem-soat.ct" emptyText="Không có chương trình" maxHeight="40vh" exportName={`kiem-soat-${view}`} />
          )}
          {alertId !== null && <CanhBaoChiTiet key={alertId} id={alertId} onClose={() => setAlertId(null)} />}
          {order && <ChiTietDon orderId={order} />}
          <NhanVienQuaTay />
        </>
      )}
    </RangeLayout>
  );
}
