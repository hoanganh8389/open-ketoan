// [2026-11-11 Nguyễn Văn Thủy] thẻ chỉ số của danh mục Đối tượng (nợ) và Mặt hàng (tồn) (đóng góp)
// [2026-12-30 04:38 AM Nguyễn Văn Thủy] VFER-D1 — bỏ hẳn KpiDoiTuong: Khách hàng / Nhà cung cấp đã bỏ thẻ chỉ số từ 17/11, không màn nào còn hiện (đóng góp)
/**
 * Thẻ chỉ số đặt trên đầu danh mục:
 *  - KpiMatHang: số mã còn hàng / hết hàng / âm kho theo tồn hiện tại (chi nhánh đang làm việc nếu đã chọn).
 * Bấm thẻ mở màn chi tiết. Nguồn nào lỗi / không có quyền thì thẻ đó hiện "…", không làm hỏng danh mục.
 */
import { useQuery } from '@tanstack/react-query';
import { Banknote, FileText, PackageCheck, PackageMinus, PackageX, Wallet } from 'lucide-react';
import { api } from '@/lib/api';
import { today } from '@/lib/format';
import { workBranch } from '@/lib/workBranch';
import { KpiCards, type KpiItem } from './KpiCards';


const opts = { retry: false, staleTime: 120_000 } as const;

/**
 * Danh sách phiếu tiền: tổng tiền các phiếu đang xem, số phiếu, tồn quỹ tiền mặt (dư Nợ 111) hoặc số dư tiền gửi (dư Nợ 112) đến hôm nay.
 * `chieu` 'thu' / 'chi' chỉ để đặt nhãn.
 */
export function KpiTien({ title, total, count, from, to, tk, thuChi }: { title: string; total: number | undefined; count: number | undefined; from: string; to: string; tk: '111' | '112' | null; /** Màn gộp thu, chi: hai ô Tổng thu, Tổng chi thay cho Tổng tiền + Số phiếu. */ thuChi?: { thu: number; chi: number } }) {
  const today_ = today();
  // [2026-12-29 11:43 PM Nguyễn Văn Thủy] VFER-G3B — số dư lấy từ sổ quỹ / sổ tiền gửi (account-ledger account=111|112, gác bằng quyền Sổ quỹ / Sổ tiền gửi của
  //   phân hệ Quỹ) thay bảng cân đối phát sinh (quyền báo cáo tổng hợp kế toán quỹ không có → ô kẹt "…"); một ngày hôm nay nên chỉ đọc số dư (đóng góp)
  const tb = useQuery({ ...opts, enabled: Boolean(tk), queryKey: ['kpi', 'so-du', tk, today_], queryFn: () => api.get<{ closing: { debit: number; credit: number } }>('/api/v1/reports/account-ledger', { account: tk!, kind: 'cash', from: today_, to: today_ }) });
  // [2026-12-23 09:10 PM Nguyễn Văn Thủy] LOI-HDSD-#16/#67 — số dư = dư Nợ − dư Có, hiện cả số âm (quỹ / tài khoản bị âm) cho khớp sổ (đóng góp)
  const du = tk && tb.data ? (tb.data.closing.debit || 0) - (tb.data.closing.credit || 0) : undefined;
  const ky = `${from.slice(8, 10)}/${from.slice(5, 7)} – ${to.slice(8, 10)}/${to.slice(5, 7)}/${to.slice(0, 4)}`;
  const items: KpiItem[] = thuChi ? [
    { key: 'thu', label: `Tổng thu (${ky})`, value: thuChi.thu, tone: 'ok', icon: <Banknote size={18} />, hint: 'Cộng số tiền các phiếu thu đang hiện (theo kỳ, chi nhánh đã chọn)' },
    { key: 'chi', label: `Tổng chi (${ky})`, value: thuChi.chi, tone: 'info', icon: <Banknote size={18} />, hint: 'Cộng số tiền các phiếu chi đang hiện (theo kỳ, chi nhánh đã chọn)' },
  ] : [
    { key: 'tong', label: `Tổng ${title.toLowerCase()} (${ky})`, value: total, tone: 'ok', icon: <Banknote size={18} />, hint: 'Cộng số tiền các phiếu đang hiện trong danh sách (theo kỳ, chi nhánh đã chọn)' },
    { key: 'so', label: 'Số chứng từ', value: count, tone: 'info', icon: <FileText size={18} /> },
  ];
  if (tk) items.push({ key: 'du', label: tk === '111' ? 'Tồn quỹ tiền mặt đến hôm nay' : 'Số dư tiền gửi đến hôm nay', value: du, tone: du !== undefined && du < 0 ? 'bad' : 'warn', icon: <Wallet size={18} />, to: tk === '111' ? '/quy/so-quy-tien-mat' : '/quy/so-tien-gui', hint: `Số dư TK ${tk} (dư Nợ − dư Có) tới hôm nay, mọi chi nhánh; số âm là quỹ / tài khoản bị âm — chọn để xem sổ` });
  return <KpiCards items={items} at={tb.dataUpdatedAt || null} />;
}

export function KpiMatHang() {
  const branchCode = workBranch.get() || undefined;
  const q = useQuery({ ...opts, queryKey: ['kpi', 'stock', branchCode], queryFn: () => api.get<{ inStock: number; out: number; negative: number }>('/api/v1/inventory/stock-counts', { branchCode }) });
  const where = branchCode ? ` (${branchCode})` : '';
  return (
    <KpiCards at={q.dataUpdatedAt || null} items={[
      { key: 'con', label: `Mã còn hàng${where}`, value: q.data?.inStock, tone: 'ok', icon: <PackageCheck size={18} />, to: '/bao-cao/nhap-xuat-ton', hint: 'Số mã có tồn hiện tại > 0 — chọn để xem nhập xuất tồn' },
      { key: 'het', label: `Mã hết hàng${where}`, value: q.data?.out, tone: 'warn', icon: <PackageMinus size={18} />, to: '/bao-cao/nhap-xuat-ton', hint: 'Mã đã có phát sinh kho, tồn hiện tại = 0' },
      { key: 'am', label: `Mã âm kho${where}`, value: q.data?.negative, tone: 'bad', icon: <PackageX size={18} />, to: '/bao-cao/nhap-xuat-ton', hint: 'Tồn hiện tại < 0: xuất trước khi nhập hoặc thiếu phiếu nhập — cần kiểm tra' },
    ]} />
  );
}
