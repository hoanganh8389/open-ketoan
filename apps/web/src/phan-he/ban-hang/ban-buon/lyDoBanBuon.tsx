// [2026-12-24 09:50 PM Nguyễn Văn Thủy] BAN-BUON — chứng từ Bán buôn (BH32): danh sách lý do bán buôn, ô Lý do ở đầu phiếu, đơn giá = giá vốn tạm tính cho lý do nội bộ (đóng góp)
/**
 * LÝ DO BÁN BUÔN — chứng từ Bán buôn (BH32) là phiếu bán (module phieu-ban, Loại bán = Bán buôn) kiêm xuất kho, mang một lý do xuất:
 *   - lý do loại "out" đang dùng có cờ wholesale (ACC41 › Bán hàng › Bán buôn theo lý do thêm), cộng ba mã mặc định của gói nền:
 *     XBBUON Bán buôn cho khách hàng · XCN Xuất bán chi nhánh khác · XCN3 Trả hàng nội bộ về chi nhánh;
 *   - lý do có cờ costAtSalePrice = bán NỘI BỘ: TK nội bộ của ACC41 (phải thu nội bộ hàng, doanh thu nội bộ, giá vốn nội bộ), giá vốn
 *     ghi ngay bằng tiền hàng — nên đơn giá mặc định = giá vốn tạm tính (POST /api/v1/inventory/cogs-estimate).
 * Tài khoản không nằm trên lý do (khai một nơi ở ACC41); lý do chỉ chọn nhóm TK thường / nội bộ.
 */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Field } from '@/components/ui';
import { recompute, type TradeDoc } from '@/lib/tradeDocs';

/** Mã lý do bán buôn của gói nền — có sẵn ở mọi đơn vị (đơn vị mới không mang cờ wholesale vì gói nền chưa nhận cờ này). */
export const LY_DO_BAN_BUON_MAC_DINH = ['XBBUON', 'XCN', 'XCN3'];

export interface LyDoBanBuon { code: string; name: string; noiBo: boolean }
interface ReasonApi { code: string; name: string; kind: string; is_active?: boolean; isActive?: boolean; flags?: Record<string, unknown> | null }

/** Lý do bán buôn đang dùng của đơn vị (mã mặc định trước). */
export function useLyDoBanBuon() {
  return useQuery({
    queryKey: ['reasons', 'ban-buon'], staleTime: 60_000,
    queryFn: async (): Promise<LyDoBanBuon[]> => {
      const rows = await api.get<ReasonApi[]>('/api/v1/posting/reasons');
      return rows
        .filter((r) => r.kind === 'out' && (r.is_active ?? r.isActive ?? true) && (r.flags?.wholesale === true || LY_DO_BAN_BUON_MAC_DINH.includes(r.code)))
        .map((r) => ({ code: r.code, name: r.name, noiBo: r.flags?.costAtSalePrice === true }))
        .sort((a, b) => (LY_DO_BAN_BUON_MAC_DINH.indexOf(a.code) + 1 || 99) - (LY_DO_BAN_BUON_MAC_DINH.indexOf(b.code) + 1 || 99) || a.code.localeCompare(b.code));
    },
  });
}

type CoLyDo = TradeDoc & { reasonCode?: string };

/** Đơn giá dòng = giá vốn tạm tính (lần tính giá vốn gần nhất ≤ ngày phiếu); mã chưa có giá vốn giữ nguyên đơn giá đang có. */
export async function donGiaGiaVon(v: TradeDoc): Promise<TradeDoc> {
  const ls = v.lines.filter((l) => l.sku && l.qty > 0);
  if (!v.branchCode || !ls.length) return v;
  const est = await api.post<{ sku: string; unitCost: number; fromPeriod: string | null }[]>('/api/v1/inventory/cogs-estimate', {
    branchCode: v.branchCode, date: v.docDate, lines: ls.map((l) => ({ sku: l.sku, qty: l.qty })),
  });
  const gia = new Map(est.filter((x) => x.fromPeriod && x.unitCost > 0).map((x) => [x.sku, x.unitCost]));
  return recompute({ ...v, lines: v.lines.map((l) => (gia.has(l.sku) ? { ...l, unitPrice: gia.get(l.sku)!, discount: 0 } : l)) });
}

/** Ô Lý do (*) ở đầu chứng từ Bán buôn + nút "Đơn giá = giá vốn tạm tính" khi lý do bán nội bộ. */
export function OLyDoBanBuon({ v, ro, onChange }: { v: TradeDoc; ro: boolean; onChange: (next: TradeDoc) => void }) {
  const q = useLyDoBanBuon();
  const ds = q.data ?? [];
  const cur = (v as CoLyDo).reasonCode ?? '';
  const ld = ds.find((x) => x.code === cur);
  const doi = async (code: string) => {
    const next = { ...v, reasonCode: code || undefined } as TradeDoc;
    const moi = ds.find((x) => x.code === code);
    // Lý do nội bộ: đơn giá mặc định = giá vốn tạm tính (không thấy giá vốn thì giữ đơn giá, người dùng gõ tay).
    onChange(moi?.noiBo ? await donGiaGiaVon(next).catch(() => next) : next); // nuot-loi: không tính được giá vốn tạm tính thì giữ đơn giá đang có
  };
  return (
    <Field label="Lý do (*)" truong="reasonCode"
      hint={ld?.noiBo ? 'Bán nội bộ: TK nội bộ ở ACC41 (phải thu nội bộ, doanh thu nội bộ, giá vốn nội bộ); giá vốn ghi ngay bằng tiền hàng — đơn giá mặc định = giá vốn tạm tính. Khách = đối tượng đại diện chi nhánh nhận'
        : 'TK phải thu, doanh thu, giá vốn theo Tài khoản ngầm định (ACC41 › Bán hàng)'}>
      <div className="row" style={{ gap: 4 }}>
        <select className="input" style={{ flex: 1 }} value={cur} disabled={ro} title={ro ? "Chứng từ đã ghi sổ — bấm Lập điều chỉnh để đổi lý do" : undefined} onChange={(e) => void doi(e.target.value)}>
          {!cur && <option value="">— chọn lý do —</option>}
          {ds.map((x) => <option key={x.code} value={x.code}>{x.name}{x.noiBo ? ' (nội bộ)' : ''}</option>)}
          {cur && !ld && <option value={cur}>{cur}</option>}
        </select>
        {ld?.noiBo && !ro && <button type="button" className="btn btn-sm" title="Đặt lại đơn giá mọi dòng = giá vốn tạm tính (lần tính giá vốn gần nhất)" onClick={() => void donGiaGiaVon(v).then(onChange)}>Giá vốn</button>}
      </div>
    </Field>
  );
}
