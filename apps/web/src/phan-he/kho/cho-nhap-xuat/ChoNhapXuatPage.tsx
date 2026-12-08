// [2026-12-07 Nguyễn Văn Thủy] KHO10 — báo cáo chờ nhập / chờ xuất: chứng từ mua / bán chưa nhập / xuất đủ, phiếu kho chờ chứng từ (docs/nghiep-vu/44) (đóng góp)
/**
 * Bốn thẻ, mỗi thẻ một việc dở dang giữa chứng từ và kho:
 *  - Đơn mua chưa nhận đủ   — GET /api/v1/purchase/orders-open (SL theo ĐVT nhỏ nhất, còn phải nhập, giá trị còn lại chưa thuế)
 *  - Nhập chờ chứng từ mua  — GET /api/v1/purchase/stock-receipts-pending (hàng về trước, Kho đã nhập "Nhập mua chưa có chứng từ")
 *  - Chuyển kho không hoá đơn — GET /api/v1/kho/phieu/chuyen-khong-hoa-don (hàng nhập trước xuống cửa hàng, còn chờ hoá đơn mua)
 * Kho không bán thẳng cho khách: hàng chuyển xuống cửa hàng, cửa hàng nhận rồi mới bán.
 *  - Đơn bán chưa giao đủ   — GET /api/v1/m/phieu-ban/orders?status=open (dòng SL đặt > đã giao)
 * Mọi dòng mang mã hàng (item xuyên suốt) + chi nhánh; phiếu kho mang thêm phân kho.
 */
// [2026-12-08 kiennt] NT-KHO-009 — bảng chung: thẻ kiểu xem (TheDanhSach) + thanh nút một hàng (ThanhDanhSach: Chi nhánh ‖ Làm mới · Xuất Excel · In ·
//   Thiết lập cột · Hướng dẫn), mỗi thẻ một DataGrid gọn (phễu + tìm theo cột, chân Tổng số), mở chứng từ ở cột Chức năng; bỏ bảng tự dựng (đóng góp)
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { PageHeader } from '@/components/PageHeader';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ErrorBox, Loading } from '@/components/ui';
import { ThanhDanhSach, TheDanhSach } from '@/components/khung/ThanhDanhSach';
import { useNutBang } from '@/components/khung/HopThoaiChung';
import { ChucNangDong } from '@/components/khung/NutMenu';
import { useWorkBranch } from '@/lib/workBranch';

type The = 'mua' | 'nhap' | 'ck' | 'ban';
interface ChuyenKhd { id: string; docNo: string; docDate: string; fromBranchCode: string; fromWarehouse: string; toBranchCode: string; toWarehouse: string; status: string; note: string; lines: { sku: string; name: string; unit: string; qty: number; choHoaDon: boolean }[] }
const TT_CK: Record<string, string> = { draft: 'Nháp', shipped: 'Đã xuất, chờ nhận', received: 'Cửa hàng đã nhận', rejected: 'Từ chối nhận' };
interface DonMua { id: string; docNo: string; docDate: string; branchCode: string; receiveBranch: string; partnerCode: string; deliveryDate: string | null; ordered: number; received: number; remaining: number; remainingValue: number; lines: { sku: string; name: string; unit: string; ordered: number; received: number; remaining: number }[] }
interface PhieuCho { docKey: string; docNo: string; docDate: string; branchCode: string; partnerCode: string; description: string; lines: { sku: string; name: string; unit: string; qty: number; warehouseCode?: string; amount?: number }[] }
interface DonBan { id: string; orderNo: string; orderDate: string; branchCode: string; partner?: { code?: string; name?: string }; customer?: { name?: string }; lines?: { sku: string; name: string; unit: string; qty: number; delivered: number; unitPrice: number; isGift: boolean }[] }
type DonBanCon = DonBan & { con: NonNullable<DonBan['lines']> };

const so = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 });
const mangOf = <T,>(x: unknown): T[] => (Array.isArray(x) ? (x as T[]) : Array.isArray((x as { data?: unknown })?.data) ? ((x as { data: T[] }).data) : []);
const hangTitle = (ls: { sku: string; name: string; unit: string; qty?: number; remaining?: number; warehouseCode?: string }[]) =>
  ls.map((l) => `${l.sku} ${l.name}: ${so(l.remaining ?? l.qty ?? 0)} ${l.unit}${l.warehouseCode ? ` · kho ${l.warehouseCode}` : ''}`).join('\n');
const hangTom = (ls: { sku: string; qty?: number; remaining?: number }[]) => `${ls.length} dòng — ${ls.slice(0, 2).map((l) => `${l.sku} × ${so(l.remaining ?? l.qty ?? 0)}`).join(', ')}${ls.length > 2 ? '…' : ''}`;
const ngay = (d?: string | null) => (d ? d.slice(0, 10) : '');

export function ChoNhapXuatPage() {
  const nav = useNavigate();
  const [the, setThe] = useState<The>('mua');
  const wb = useWorkBranch();
  // Mặc định chi nhánh đang làm việc (như trước); chọn nhiều / tất cả ở ô Chi nhánh, lọc ở trình duyệt.
  const [cnChon, setCnChon] = useState<string | null>(null);
  const cnGt = cnChon ?? (wb || '');
  const cnSet = cnGt && cnGt !== '-' ? new Set(cnGt.split(',')) : null;
  const motCn = cnSet && cnSet.size === 1 ? [...cnSet][0] : undefined;
  const p = motCn ? { branchCode: motCn } : {};
  // Một chi nhánh: máy chủ đã lọc (gồm cả chi nhánh con như trước); nhiều chi nhánh: lọc ở trình duyệt.
  const hop = (...codes: (string | undefined)[]) => (cnGt === '-' ? false : !cnSet || Boolean(motCn) || codes.some((c) => c && cnSet.has(c)));
  const mua = useQuery({ queryKey: ['kho10', 'mua', motCn], queryFn: () => api.get<DonMua[]>('/api/v1/purchase/orders-open', p) });
  const nhap = useQuery({ queryKey: ['kho10', 'nhap', motCn], queryFn: () => api.get<PhieuCho[]>('/api/v1/purchase/stock-receipts-pending', p) });
  const ck = useQuery({ queryKey: ['kho10', 'ck', motCn], queryFn: () => api.get<ChuyenKhd[]>('/api/v1/kho/phieu/chuyen-khong-hoa-don', p) });
  const ban = useQuery({ queryKey: ['kho10', 'ban', motCn], queryFn: () => api.get<unknown>('/api/v1/m/phieu-ban/orders', { status: 'open', pageSize: 500, ...(motCn ? { branchCodes: motCn } : {}) }) });
  const dsMua = mangOf<DonMua>(mua.data).filter((r) => hop(r.branchCode, r.receiveBranch));
  const dsNhap = mangOf<PhieuCho>(nhap.data).filter((r) => hop(r.branchCode));
  const dsCk = mangOf<ChuyenKhd>(ck.data).filter((r) => hop(r.fromBranchCode, r.toBranchCode));
  const dsBan: DonBanCon[] = mangOf<DonBan>(ban.data).filter((o) => hop(o.branchCode)).map((o) => ({ ...o, con: (o.lines ?? []).filter((l) => l.qty - (l.delivered ?? 0) > 1e-9) })).filter((o) => o.con.length);
  const q = { mua, nhap, ck, ban }[the];
  const nb = useNutBang();
  const lamMoi = () => { void mua.refetch(); void nhap.refetch(); void ck.refetch(); void ban.refetch(); };

  const cotMua: Column<DonMua>[] = [
    { key: 'docDate', header: 'Ngày chứng từ', type: 'date', width: 100, value: (r) => ngay(r.docDate) },
    { key: 'docNo', header: 'Số chứng từ', type: 'code', width: 120 },
    { key: 'branchCode', header: 'Chi nhánh lập', type: 'code', width: 100 },
    { key: 'receiveBranch', header: 'Chi nhánh nhận', type: 'code', width: 100 },
    { key: 'partnerCode', header: 'Mã NCC', type: 'code', width: 110 },
    { key: 'deliveryDate', header: 'Hạn giao', type: 'date', width: 95, value: (r) => ngay(r.deliveryDate) },
    { key: 'hang', header: 'Hàng còn phải nhập', width: 260, value: (r) => hangTom(r.lines), render: (r) => <span title={hangTitle(r.lines)}>{hangTom(r.lines)}</span> },
    { key: 'ordered', header: 'Số lượng đặt', title: 'ĐVT nhỏ nhất', type: 'number', width: 90, sum: true },
    { key: 'received', header: 'Đã nhận', title: 'ĐVT nhỏ nhất', type: 'number', width: 90, sum: true },
    { key: 'remaining', header: 'Còn lại', title: 'ĐVT nhỏ nhất', type: 'number', width: 90, sum: true },
    { key: 'remainingValue', header: 'Giá trị còn lại', title: 'Chưa thuế', type: 'money', width: 120, sum: true },
    { key: 'cn', header: 'Chức năng', width: 80, ghim: 'phai', noFilter: true, noSort: true, noExport: true, value: () => '', render: (r) => <ChucNangDong chinh="Xem" onChinh={() => nav(`/mua-hang/tong-hop?mo=${r.id}`)} /> },
  ];
  const cotNhap: Column<PhieuCho>[] = [
    { key: 'docDate', header: 'Ngày chứng từ', type: 'date', width: 100, value: (r) => ngay(r.docDate) },
    { key: 'docNo', header: 'Số chứng từ', type: 'code', width: 120 },
    { key: 'branchCode', header: 'Chi nhánh', type: 'code', width: 100 },
    { key: 'partnerCode', header: 'Mã NCC', type: 'code', width: 110 },
    { key: 'hang', header: 'Hàng', width: 260, value: (r) => hangTom(r.lines), render: (r) => <span title={hangTitle(r.lines)}>{hangTom(r.lines)}</span> },
    { key: 'description', header: 'Diễn giải', width: 240 },
    { key: 'cn', header: 'Chức năng', width: 140, ghim: 'phai', noFilter: true, noSort: true, noExport: true, value: () => '',
      render: (r) => <ChucNangDong chinh="Lập chứng từ mua" onChinh={() => nav(`/mua-hang/tong-hop?tu-phieu-nhap=${encodeURIComponent(r.docKey)}`)} /> },
  ];
  const cotCk: Column<ChuyenKhd>[] = [
    { key: 'docDate', header: 'Ngày chứng từ', type: 'date', width: 100, value: (r) => ngay(r.docDate) },
    { key: 'docNo', header: 'Số chứng từ', type: 'code', width: 120 },
    { key: 'from', header: 'Xuất từ', title: 'Chi nhánh · phân kho xuất', type: 'code', width: 150, value: (r) => [r.fromBranchCode, r.fromWarehouse].filter(Boolean).join(' · ') },
    { key: 'to', header: 'Nhận tại', title: 'Chi nhánh · phân kho nhận', type: 'code', width: 150, value: (r) => [r.toBranchCode, r.toWarehouse].filter(Boolean).join(' · ') },
    { key: 'status', header: 'Trạng thái', width: 130, value: (r) => TT_CK[r.status] ?? r.status },
    { key: 'hang', header: 'Hàng chờ hoá đơn', width: 260, value: (r) => hangTom(r.lines.filter((l) => l.choHoaDon)), render: (r) => <span title={hangTitle(r.lines.filter((l) => l.choHoaDon))}>{hangTom(r.lines.filter((l) => l.choHoaDon))}</span> },
    { key: 'note', header: 'Diễn giải', width: 220 },
    { key: 'cn', header: 'Chức năng', width: 80, ghim: 'phai', noFilter: true, noSort: true, noExport: true, value: () => '', render: () => <ChucNangDong chinh="Xem" onChinh={() => nav('/kho/chuyen-kho')} /> },
  ];
  const conLai = (o: DonBanCon) => Math.round(o.con.reduce((s, l) => s + (l.isGift ? 0 : l.unitPrice * (l.qty - l.delivered)), 0));
  const cotBan: Column<DonBanCon>[] = [
    { key: 'orderDate', header: 'Ngày chứng từ', type: 'date', width: 100, value: (r) => ngay(r.orderDate) },
    { key: 'orderNo', header: 'Số chứng từ', type: 'code', width: 120 },
    { key: 'branchCode', header: 'Chi nhánh', type: 'code', width: 100 },
    { key: 'kh', header: 'Khách hàng', width: 180, value: (o) => o.partner?.code ?? o.partner?.name ?? o.customer?.name ?? '' },
    { key: 'hang', header: 'Hàng còn phải giao', width: 260, value: (o) => hangTom(o.con.map((l) => ({ sku: l.sku, remaining: l.qty - l.delivered }))),
      render: (o) => <span title={hangTitle(o.con.map((l) => ({ ...l, remaining: l.qty - l.delivered })))}>{hangTom(o.con.map((l) => ({ sku: l.sku, remaining: l.qty - l.delivered })))}</span> },
    { key: 'val', header: 'Giá trị còn lại', title: 'Chưa thuế', type: 'money', width: 120, sum: true, value: conLai },
  ];
  const chung = { gon: true, exportRef: nb.xuat, columnsRef: nb.cot } as const;
  return (
    <>
      <PageHeader title="Chờ nhập / chờ xuất" code="KHO10" helpKey="kho-cho-nhap-xuat" />
      <div className="card">
        <TheDanhSach chon={the} onChon={setThe} ds={[
          ['mua', <span title="Đơn đặt hàng đã duyệt, còn hàng chưa nhập kho">Đơn mua chưa nhận đủ ({dsMua.length})</span>],
          ['nhap', <span title="Hàng về trước: Kho đã nhập, chưa có chứng từ mua">Nhập chờ chứng từ mua ({dsNhap.length})</span>],
          ['ck', <span title="Hàng chưa có hoá đơn mua đã chuyển xuống cửa hàng — có hoá đơn thì tự rời danh sách">Chuyển kho không hoá đơn ({dsCk.length})</span>],
          ['ban', <span title="Đơn đặt hàng bán đang thực hiện, còn hàng chưa giao">Đơn bán chưa giao đủ ({dsBan.length})</span>],
        ] as const} />
        <ThanhDanhSach huongDan="kho-cho-nhap-xuat" lamMoi={lamMoi} bang={nb} chiNhanh={{ value: cnGt, onChange: setCnChon }} />
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading />
          : the === 'mua' ? <DataGrid key="mua" {...chung} storageKey="kho10-mua-v2" exportName="kho10-don-mua-chua-nhan-du" rows={dsMua} rowKey={(r) => r.id} columns={cotMua} emptyText="Không có đơn đặt hàng nào còn chờ nhập" />
          : the === 'nhap' ? <DataGrid key="nhap" {...chung} storageKey="kho10-nhap-v2" exportName="kho10-nhap-cho-chung-tu" rows={dsNhap} rowKey={(r) => r.docKey} columns={cotNhap} emptyText="Không có phiếu nhập kho nào chờ chứng từ mua" />
          : the === 'ck' ? <DataGrid key="ck" {...chung} storageKey="kho10-ck-v2" exportName="kho10-chuyen-khong-hoa-don" rows={dsCk} rowKey={(r) => r.id} columns={cotCk} emptyText="Không có phiếu chuyển kho không hoá đơn nào còn chờ hoá đơn" />
          : <DataGrid key="ban" {...chung} storageKey="kho10-ban-v2" exportName="kho10-don-ban-chua-giao-du" rows={dsBan} rowKey={(r) => r.id} columns={cotBan} emptyText="Không có đơn bán nào còn chờ giao" />}
      </div>
    </>
  );
}
