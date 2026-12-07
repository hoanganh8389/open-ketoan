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
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { PageHeader } from '@/components/PageHeader';
import { useWorkBranch } from '@/lib/workBranch';

type The = 'mua' | 'nhap' | 'ck' | 'ban';
interface ChuyenKhd { id: string; docNo: string; docDate: string; fromBranchCode: string; fromWarehouse: string; toBranchCode: string; toWarehouse: string; status: string; note: string; lines: { sku: string; name: string; unit: string; qty: number; choHoaDon: boolean }[] }
const TT_CK: Record<string, string> = { draft: 'Nháp', shipped: 'Đã xuất, chờ nhận', received: 'Cửa hàng đã nhận', rejected: 'Từ chối nhận' };
interface DonMua { id: string; docNo: string; docDate: string; branchCode: string; receiveBranch: string; partnerCode: string; deliveryDate: string | null; ordered: number; received: number; remaining: number; remainingValue: number; lines: { sku: string; name: string; unit: string; ordered: number; received: number; remaining: number }[] }
interface PhieuCho { docKey: string; docNo: string; docDate: string; branchCode: string; partnerCode: string; description: string; lines: { sku: string; name: string; unit: string; qty: number; warehouseCode?: string; amount?: number }[] }
interface DonBan { id: string; orderNo: string; orderDate: string; branchCode: string; partner?: { code?: string; name?: string }; customer?: { name?: string }; lines?: { sku: string; name: string; unit: string; qty: number; delivered: number; unitPrice: number; isGift: boolean }[] }

const vi = (d?: string | null) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');
const so = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 });
const mangOf = <T,>(x: unknown): T[] => (Array.isArray(x) ? (x as T[]) : Array.isArray((x as { data?: unknown })?.data) ? ((x as { data: T[] }).data) : []);
const hangTitle = (ls: { sku: string; name: string; unit: string; qty?: number; remaining?: number; warehouseCode?: string }[]) =>
  ls.map((l) => `${l.sku} ${l.name}: ${so(l.remaining ?? l.qty ?? 0)} ${l.unit}${l.warehouseCode ? ` · kho ${l.warehouseCode}` : ''}`).join('\n');
const hangTom = (ls: { sku: string; qty?: number; remaining?: number }[]) => `${ls.length} dòng — ${ls.slice(0, 2).map((l) => `${l.sku} × ${so(l.remaining ?? l.qty ?? 0)}`).join(', ')}${ls.length > 2 ? '…' : ''}`;

export function ChoNhapXuatPage() {
  const [the, setThe] = useState<The>('mua');
  const [tatCa, setTatCa] = useState(false);
  const wb = useWorkBranch();
  const cn = tatCa ? undefined : wb || undefined;
  const p = cn ? { branchCode: cn } : {};
  const mua = useQuery({ queryKey: ['kho10', 'mua', cn], queryFn: () => api.get<DonMua[]>('/api/v1/purchase/orders-open', p) });
  const nhap = useQuery({ queryKey: ['kho10', 'nhap', cn], queryFn: () => api.get<PhieuCho[]>('/api/v1/purchase/stock-receipts-pending', p) });
  const ck = useQuery({ queryKey: ['kho10', 'ck', cn], queryFn: () => api.get<ChuyenKhd[]>('/api/v1/kho/phieu/chuyen-khong-hoa-don', p) });
  const ban = useQuery({ queryKey: ['kho10', 'ban', cn], queryFn: () => api.get<unknown>('/api/v1/m/phieu-ban/orders', { status: 'open', pageSize: 500, ...(cn ? { branchCodes: cn } : {}) }) });
  const dsMua = mangOf<DonMua>(mua.data);
  const dsNhap = mangOf<PhieuCho>(nhap.data);
  const dsCk = mangOf<ChuyenKhd>(ck.data);
  const dsBan = mangOf<DonBan>(ban.data).map((o) => ({ ...o, con: (o.lines ?? []).filter((l) => l.qty - (l.delivered ?? 0) > 1e-9) })).filter((o) => o.con.length);
  const tab = (k: The, label: string, n: number, title: string) => (
    <button role="tab" className={`tab ${the === k ? 'active' : ''}`} onClick={() => setThe(k)} title={title}>{label} ({n})</button>
  );
  const q = { mua, nhap, ck, ban }[the];
  return (
    <div className="page">
      <PageHeader title="Chờ nhập / chờ xuất" code="KHO10" helpKey="kho-cho-nhap-xuat" subtitle="Chứng từ mua, bán chưa nhập / xuất đủ và phiếu kho đang chờ chứng từ" />
      <div className="row" style={{ alignItems: 'center', gap: 12, marginBottom: 8 }}>
        <div className="tabs" role="tablist">
          {tab('mua', 'Đơn mua chưa nhận đủ', dsMua.length, 'Đơn đặt hàng đã duyệt, còn hàng chưa nhập kho')}
          {tab('nhap', 'Nhập chờ chứng từ mua', dsNhap.length, 'Hàng về trước: Kho đã nhập, chưa có chứng từ mua')}
          {tab('ck', 'Chuyển kho không hoá đơn', dsCk.length, 'Hàng chưa có hoá đơn mua đã chuyển xuống cửa hàng — có hoá đơn thì tự rời danh sách')}
          {tab('ban', 'Đơn bán chưa giao đủ', dsBan.length, 'Đơn đặt hàng bán đang thực hiện, còn hàng chưa giao')}
        </div>
        <label className="muted" style={{ fontSize: 12.5 }} title="Bỏ chọn: chỉ chi nhánh đang làm việc">
          <input type="checkbox" checked={tatCa} onChange={(e) => setTatCa(e.target.checked)} /> Mọi chi nhánh
        </label>
      </div>
      <div className="card">
        {q.error ? <div className="text-bad">{errorText(q.error)}</div> : q.isLoading ? <div className="muted">Đang tải…</div>
          : the === 'mua' ? (!dsMua.length ? <div className="empty">Không có đơn đặt hàng nào còn chờ nhập.</div> : (
            <table className="grid" style={{ width: '100%' }}>
              <thead><tr><th>Ngày</th><th>Số đơn</th><th title="Chi nhánh lập chứng từ">CN lập</th><th title="Chi nhánh nhận hàng">CN nhận</th><th>Nhà cung cấp</th><th>Hạn giao</th><th>Hàng còn phải nhập</th>
                <th className="num" title="Tổng SL đặt (ĐVT nhỏ nhất)">SL đặt</th><th className="num" title="Đã nhập kho (ĐVT nhỏ nhất)">Đã nhận</th><th className="num" title="Còn phải nhập (ĐVT nhỏ nhất)">Còn lại</th><th className="num" title="Giá trị còn lại chưa thuế">Giá trị còn lại</th></tr></thead>
              <tbody>{dsMua.map((r) => (
                <tr key={r.id}>
                  <td>{vi(r.docDate)}</td><td className="mono"><Link to={`/mua-hang/tong-hop?mo=${r.id}`} title="Mở đơn đặt hàng">{r.docNo}</Link></td>
                  <td className="mono">{r.branchCode}</td><td className="mono">{r.receiveBranch}</td><td className="mono">{r.partnerCode}</td><td>{vi(r.deliveryDate)}</td>
                  <td title={hangTitle(r.lines)}>{hangTom(r.lines)}</td>
                  <td className="num">{so(r.ordered)}</td><td className="num">{so(r.received)}</td><td className="num">{so(r.remaining)}</td><td className="num">{so(r.remainingValue)}</td>
                </tr>))}
              </tbody>
            </table>))
          : the === 'nhap' ? (!dsNhap.length ? <div className="empty">Không có phiếu nhập kho nào chờ chứng từ mua.</div> : (
            <table className="grid" style={{ width: '100%' }}>
              <thead><tr><th>Ngày</th><th>Số phiếu</th><th>Chi nhánh</th><th>Nhà cung cấp</th><th>Hàng</th><th>Diễn giải</th><th /></tr></thead>
              <tbody>{dsNhap.map((r) => (
                <tr key={r.docKey}>
                  <td>{vi(r.docDate)}</td><td className="mono">{r.docNo}</td><td className="mono">{r.branchCode}</td><td className="mono">{r.partnerCode}</td>
                  <td title={hangTitle(r.lines)}>{hangTom(r.lines)}</td><td>{r.description}</td>
                  <td><Link className="btn btn-sm btn-primary" to={`/mua-hang/tong-hop?tu-phieu-nhap=${encodeURIComponent(r.docKey)}`} title="Lập chứng từ mua từ phiếu này — ghi giá thực, hoá đơn, công nợ; không nhập kho lần hai">Lập chứng từ mua</Link></td>
                </tr>))}
              </tbody>
            </table>))
          : the === 'ck' ? (!dsCk.length ? <div className="empty">Không có phiếu chuyển kho không hoá đơn nào còn chờ hoá đơn.</div> : (
            <table className="grid" style={{ width: '100%' }}>
              <thead><tr><th>Ngày</th><th>Số phiếu</th><th title="Chi nhánh · phân kho xuất">Xuất từ</th><th title="Chi nhánh · phân kho nhận">Nhận tại</th><th>Trạng thái</th><th title="Mã hàng còn chờ hoá đơn mua">Hàng chờ hoá đơn</th><th>Diễn giải</th></tr></thead>
              <tbody>{dsCk.map((r) => (
                <tr key={r.id}>
                  <td>{vi(r.docDate)}</td><td className="mono"><Link to="/kho/chuyen-kho" title="Mở Phiếu chuyển kho (KHO01)">{r.docNo}</Link></td>
                  <td className="mono">{r.fromBranchCode}{r.fromWarehouse ? ` · ${r.fromWarehouse}` : ''}</td><td className="mono">{r.toBranchCode}{r.toWarehouse ? ` · ${r.toWarehouse}` : ''}</td>
                  <td>{TT_CK[r.status] ?? r.status}</td>
                  <td title={hangTitle(r.lines.filter((l) => l.choHoaDon))}>{hangTom(r.lines.filter((l) => l.choHoaDon))}</td><td>{r.note}</td>
                </tr>))}
              </tbody>
            </table>))
          : (!dsBan.length ? <div className="empty">Không có đơn bán nào còn chờ giao.</div> : (
            <table className="grid" style={{ width: '100%' }}>
              <thead><tr><th>Ngày</th><th>Số đơn</th><th>Chi nhánh</th><th>Khách hàng</th><th>Hàng còn phải giao</th><th className="num" title="Giá trị còn phải giao chưa thuế">Giá trị còn lại</th></tr></thead>
              <tbody>{dsBan.map((o) => (
                <tr key={o.id}>
                  <td>{vi(o.orderDate)}</td><td className="mono">{o.orderNo}</td><td className="mono">{o.branchCode}</td><td>{o.partner?.code ?? o.partner?.name ?? o.customer?.name ?? ''}</td>
                  <td title={hangTitle(o.con.map((l) => ({ ...l, remaining: l.qty - l.delivered })))}>{hangTom(o.con.map((l) => ({ sku: l.sku, remaining: l.qty - l.delivered })))}</td>
                  <td className="num">{so(Math.round(o.con.reduce((s, l) => s + (l.isGift ? 0 : l.unitPrice * (l.qty - l.delivered)), 0)))}</td>
                </tr>))}
              </tbody>
            </table>))}
      </div>
    </div>
  );
}
