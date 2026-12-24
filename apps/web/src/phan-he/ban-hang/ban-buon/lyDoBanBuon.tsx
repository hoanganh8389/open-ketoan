// [2026-12-24 09:50 PM Nguyễn Văn Thủy] BAN-BUON — chứng từ Bán buôn (BH32): danh sách lý do bán buôn, ô Lý do ở đầu phiếu, đơn giá = giá vốn tạm tính cho lý do nội bộ (đóng góp)
// [2026-12-24 10:40 PM Nguyễn Văn Thủy] BAN-BUON — TK theo từng lý do (ACC41 › Hoá đơn bán buôn) điền sẵn lên dòng phiếu; kế toán sửa từng dòng, sổ theo TK trên dòng (đóng góp)
/**
 * LÝ DO BÁN BUÔN — chứng từ Bán buôn (BH32) là phiếu bán (module phieu-ban, Loại bán = Bán buôn) kiêm xuất kho, mang một lý do xuất:
 *   - lý do loại "out" có cờ wholesale (khai ở ACC41 › Hoá đơn bán buôn), cộng ba mã mặc định của gói nền:
 *     XBBUON Bán buôn cho khách hàng · XCN Xuất bán chi nhánh khác · XCN3 Trả hàng nội bộ về chi nhánh;
 *   - mỗi lý do mang TK NGẦM ĐỊNH riêng: phải thu (Nợ), doanh thu (Có), giá vốn (Nợ) — điền sẵn lên các dòng phiếu, kế toán sửa từng dòng được;
 *     lõi ghi sổ theo TK trên dòng → TK của lý do → TK chung của quy tắc. Thuế đầu ra theo loại thuế, Có kho theo loại kho;
 *   - lý do có cờ costAtSalePrice = bán NỘI BỘ: giá vốn ghi ngay bằng tiền hàng — đơn giá mặc định = giá vốn tạm tính (POST /api/v1/inventory/cogs-estimate).
 */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Field } from '@/components/ui';
import { recompute, type TradeDoc, type TradeLine } from '@/lib/tradeDocs';

/** Mã lý do bán buôn của gói nền. */
export const LY_DO_BAN_BUON_MAC_DINH = ['XBBUON', 'XCN', 'XCN3'];

/** TK trên dòng phiếu bán buôn: phải thu (Nợ), doanh thu (Có), giá vốn (Nợ). */
export interface TkDong { debit?: string; revenue?: string; cogs?: string }
export const O_TK: { k: keyof TkDong; th: string; tip: string }[] = [
  { k: 'debit', th: 'TK phải thu', tip: 'TK Nợ của tiền hàng + thuế (phải thu khách / nội bộ) — ngầm định theo lý do ở ACC41, sửa được từng dòng' },
  { k: 'revenue', th: 'TK doanh thu', tip: 'TK Có của tiền hàng — ngầm định theo lý do ở ACC41, sửa được từng dòng' },
  { k: 'cogs', th: 'TK giá vốn', tip: 'TK Nợ của giá vốn (Có TK kho theo loại kho) — ngầm định theo lý do ở ACC41, sửa được từng dòng' },
];

export interface LyDoBanBuon { code: string; name: string; noiBo: boolean; isActive: boolean; tk: TkDong; flags: Record<string, unknown>; cashflowCode: string | null }
interface ReasonApi { code: string; name: string; kind: string; isActive?: boolean; flags?: Record<string, unknown> | null;
  counterAccount?: string | null; revenueAccount?: string | null; expenseAccount?: string | null; cashflowCode?: string | null }

const xep = (a: { code: string }, b: { code: string }) => (LY_DO_BAN_BUON_MAC_DINH.indexOf(a.code) + 1 || 99) - (LY_DO_BAN_BUON_MAC_DINH.indexOf(b.code) + 1 || 99) || a.code.localeCompare(b.code);

/** Mọi lý do bán buôn của đơn vị (cả lý do ngừng dùng — ACC41 hiện để bật lại); `dangDung` lọc ở nơi dùng. */
export function useLyDoBanBuon() {
  return useQuery({
    queryKey: ['reasons', 'ban-buon'], staleTime: 60_000,
    queryFn: async (): Promise<LyDoBanBuon[]> => {
      const rows = await api.get<ReasonApi[]>('/api/v1/posting/reasons');
      return rows
        .filter((r) => r.kind === 'out' && (r.flags?.wholesale === true || LY_DO_BAN_BUON_MAC_DINH.includes(r.code)))
        .map((r) => ({ code: r.code, name: r.name, noiBo: r.flags?.costAtSalePrice === true, isActive: r.isActive !== false, flags: r.flags ?? {}, cashflowCode: r.cashflowCode ?? null,
          tk: { debit: r.counterAccount || undefined, revenue: r.revenueAccount || undefined, cogs: r.expenseAccount || undefined } }))
        .sort(xep);
    },
  });
}

type CoLyDo = TradeDoc & { reasonCode?: string };
type DongTk = TradeLine & { accounts?: TkDong };

/** TK đang áp của một ô trên dòng: TK sửa tay của dòng, không có thì TK ngầm định của lý do. */
export const tkCuaDong = (l: TradeLine, ld: LyDoBanBuon | undefined, k: keyof TkDong) => (l as DongTk).accounts?.[k] || ld?.tk[k] || '';

/** Đổi lý do: ô TK đang bằng TK ngầm định của lý do cũ (chưa sửa tay) thì bỏ để theo lý do mới; ô đã sửa tay giữ nguyên. */
export function doiTkTheoLyDo(lines: TradeLine[], cu: LyDoBanBuon | undefined): TradeLine[] {
  return lines.map((l) => {
    const a = (l as DongTk).accounts;
    if (!a) return l;
    const giu: TkDong = {};
    for (const { k } of O_TK) if (a[k] && a[k] !== cu?.tk[k]) giu[k] = a[k];
    const { accounts: _bo, ...rest } = l as DongTk;
    return (Object.keys(giu).length ? { ...rest, accounts: giu } : rest) as TradeLine;
  });
}

/** Ghi phiếu: mọi dòng mang đủ TK đang hiện (TK sửa tay hoặc ngầm định của lý do) — sổ theo đúng TK kế toán thấy trên phiếu. */
export function dienTkLenDong(v: TradeDoc, ds: LyDoBanBuon[]): TradeDoc {
  const ld = ds.find((x) => x.code === (v as CoLyDo).reasonCode);
  return { ...v, lines: v.lines.map((l) => {
    const a: TkDong = {};
    for (const { k } of O_TK) { const tk = tkCuaDong(l, ld, k); if (tk) a[k] = tk; }
    return (Object.keys(a).length ? { ...l, accounts: a } : l) as TradeLine;
  }) };
}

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

/** Ô Lý do (*) ở đầu chứng từ Bán buôn + nút "Giá vốn" khi lý do bán nội bộ. */
export function OLyDoBanBuon({ v, ro, onChange }: { v: TradeDoc; ro: boolean; onChange: (next: TradeDoc) => void }) {
  const q = useLyDoBanBuon();
  const ds = (q.data ?? []).filter((x) => x.isActive);
  const cur = (v as CoLyDo).reasonCode ?? '';
  const ld = ds.find((x) => x.code === cur);
  const doi = async (code: string) => {
    const next = { ...v, reasonCode: code || undefined, lines: doiTkTheoLyDo(v.lines, ld) } as TradeDoc;
    const moi = ds.find((x) => x.code === code);
    // Lý do nội bộ: đơn giá mặc định = giá vốn tạm tính (không thấy giá vốn thì giữ đơn giá, người dùng gõ tay).
    onChange(moi?.noiBo ? await donGiaGiaVon(next).catch(() => next) : next); // nuot-loi: không tính được giá vốn tạm tính thì giữ đơn giá đang có
  };
  const tk = ld ? [ld.tk.debit, ld.tk.revenue, ld.tk.cogs].map((x) => x || '?').join(' / ') : '';
  return (
    <Field label="Lý do (*)" truong="reasonCode"
      hint={`TK ngầm định của lý do ở ACC41 › Hoá đơn bán buôn${tk ? ` (phải thu / doanh thu / giá vốn: ${tk})` : ''} — điền sẵn lên dòng, bật "Hiển thị tài khoản" để sửa từng dòng${ld?.noiBo ? '. Bán nội bộ: giá vốn ghi ngay bằng tiền hàng, đơn giá mặc định = giá vốn tạm tính' : ''}`}>
      <div className="row" style={{ gap: 4 }}>
        <select className="input" style={{ flex: 1 }} value={cur} disabled={ro} title={ro ? 'Chứng từ đã ghi sổ — bấm Lập điều chỉnh để đổi lý do' : undefined} onChange={(e) => void doi(e.target.value)}>
          {!cur && <option value="">— chọn lý do —</option>}
          {ds.map((x) => <option key={x.code} value={x.code}>{x.name}{x.noiBo ? ' (nội bộ)' : ''}</option>)}
          {cur && !ld && <option value={cur}>{cur}</option>}
        </select>
        {ld?.noiBo && !ro && <button type="button" className="btn btn-sm" title="Đặt lại đơn giá mọi dòng = giá vốn tạm tính (lần tính giá vốn gần nhất)" onClick={() => void donGiaGiaVon(v).then(onChange)}>Giá vốn</button>}
      </div>
    </Field>
  );
}
