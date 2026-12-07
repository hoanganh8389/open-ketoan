// [2026-12-07 Nguyễn Văn Thủy] KHO — NHẬP TRƯỚC, MUA SAU: chứng từ mua lấy dòng từ phiếu nhập kho "Nhập mua chưa có chứng từ" (đóng góp)
/**
 * Hàng về trước chứng từ: Kho đã lập phiếu nhập kho (lý do Nhập mua chưa có chứng từ, giá tạm tính). Ở đây chọn phiếu đó → chứng từ mua
 * nhận dòng hàng (mã, SL, lô, kho), người lập gõ giá thực + hoá đơn. Duyệt: phiếu nhập được cập nhật giá thực, chứng từ mua chỉ ghi công nợ
 * + thuế — KHÔNG ghi kho lần hai. API: GET /api/v1/purchase/stock-receipts-pending.
 */
import { useQuery } from '@tanstack/react-query';
import type { PDoc } from '@bizcity/mua-hang-domain';
import { api, errorText } from '@/lib/api';
import { Modal } from '@/components/ui';

export interface PhieuNhapCho {
  docKey: string; docNo: string; docDate: string; branchCode: string; partnerCode: string; description: string;
  lines: { lineKey: string; sku: string; name: string; unit: string; qty: number; amount: number; warehouseCode?: string; lotNo?: string; expDate?: string }[];
}

export const dsPhieuNhapCho = (q: { branchCode?: string; partnerCode?: string }) =>
  api.get<PhieuNhapCho[]>('/api/v1/purchase/stock-receipts-pending', { ...(q.branchCode ? { branchCode: q.branchCode } : {}), ...(q.partnerCode ? { partnerCode: q.partnerCode } : {}) });

/** Dòng chứng từ mua từ dòng phiếu nhập: giá tạm tính làm giá gợi ý (sửa thành giá thực), thuế suất đầu vào theo danh mục mặt hàng. */
export async function dongTuPhieuNhap(nk: PhieuNhapCho): Promise<PDoc['lines']> {
  const thue = new Map<string, string | undefined>();
  for (const sku of [...new Set(nk.lines.map((l) => l.sku))]) {
    try { thue.set(sku, (await api.get<{ taxInCode: string | null }>(`/api/v1/catalog/products/${encodeURIComponent(sku)}`)).taxInCode ?? undefined); }
    catch { thue.set(sku, undefined); } // nuot-loi: mã không đọc được danh mục → để trống thuế suất, người lập chọn
  }
  const t = Date.now();
  return nk.lines.map((l, i) => ({
    lineKey: `nk-${t}-${i + 1}`, sku: l.sku, name: l.name, unit: l.unit, qty: l.qty, price: l.qty ? Math.round(l.amount / l.qty) : 0,
    taxCode: thue.get(l.sku), lineType: 'buy', ...(l.lotNo ? { lotNo: l.lotNo } : {}), ...(l.expDate ? { expDate: l.expDate } : {}), ...(l.warehouseCode ? { warehouseCode: l.warehouseCode } : {}),
  })) as PDoc['lines'];
}

const vi = (d: string) => d.split('-').reverse().join('/');

/** Hộp chọn phiếu nhập kho chờ chứng từ mua (lọc theo chi nhánh của chứng từ; NCC đã chọn thì lọc theo NCC). */
export function ChonPhieuNhapCho({ branchCode, partnerCode, onPick, onClose }: { branchCode: string; partnerCode?: string; onPick: (nk: PhieuNhapCho) => void; onClose: () => void }) {
  const q = useQuery({ queryKey: ['mua-hang', 'nhap-truoc', branchCode, partnerCode ?? ''], queryFn: () => dsPhieuNhapCho({ branchCode, partnerCode }) });
  const rows = q.data ?? [];
  return (
    <Modal wide title="Lấy từ phiếu nhập kho đã nhập trước" onClose={onClose} footer={<button onClick={onClose}>Đóng</button>}>
      <div className="muted" style={{ fontSize: 12.5, marginBottom: 6 }}>Phiếu nhập kho lý do "Nhập mua chưa có chứng từ" của chi nhánh {branchCode || '—'}{partnerCode ? `, nhà cung cấp ${partnerCode}` : ''}, chưa có chứng từ mua. Hàng đã vào kho — chứng từ mua chỉ ghi giá thực, hoá đơn, công nợ.</div>
      {q.error ? <div className="text-bad">{errorText(q.error)}</div> : q.isLoading ? <div className="muted">Đang tải…</div> : !rows.length ? <div className="empty" style={{ padding: 16 }}>Không có phiếu nhập kho nào đang chờ chứng từ mua.</div> : (
        <table className="grid" style={{ width: '100%' }}>
          <thead><tr><th>Ngày</th><th>Số phiếu</th><th>Nhà cung cấp</th><th>Hàng</th><th className="num" title="Giá trị tạm tính lúc nhập kho">Giá trị tạm tính</th><th /></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.docKey}>
              <td>{vi(r.docDate)}</td><td className="mono">{r.docNo}</td><td className="mono">{r.partnerCode}</td>
              <td title={r.lines.map((l) => `${l.sku} ${l.name}: ${l.qty} ${l.unit}${l.lotNo ? ` · lô ${l.lotNo}` : ''}`).join('\n')}>{r.lines.length} dòng — {r.lines.slice(0, 2).map((l) => `${l.sku} × ${l.qty}`).join(', ')}{r.lines.length > 2 ? '…' : ''}</td>
              <td className="num">{r.lines.reduce((s, l) => s + l.amount, 0).toLocaleString('vi-VN')}</td>
              <td><button className="btn btn-sm btn-primary" onClick={() => onPick(r)} title="Đổ dòng hàng của phiếu nhập vào chứng từ mua">Chọn</button></td>
            </tr>))}
          </tbody>
        </table>
      )}
    </Modal>
  );
}
