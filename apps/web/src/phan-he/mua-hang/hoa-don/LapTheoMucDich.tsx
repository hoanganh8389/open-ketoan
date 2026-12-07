// [2026-12-04 06:40 PM Nguyễn Văn Thủy] MH22 — một nút "Lập chứng từ": hộp chọn MỤC ĐÍCH (trên phiếu, mọi dòng theo phiếu) (đóng góp)
// [2026-12-04 08:48 PM Nguyễn Văn Thủy] MH22 — TK Nợ nhập kho = TK của loại kho của kho nhập (DM18), thuế Khấu trừ / Không khấu trừ (đóng góp)
// [2026-12-04 08:45 PM Nguyễn Văn Thủy] MH22 — bỏ thanh toán khỏi hộp (kế toán công nợ xử lý ở Tiền mặt / Tiền gửi); kho nhập gồm kho đơn vị con (đóng góp)
// [2026-12-05 12:30 AM Nguyễn Văn Thủy] MH22 — bỏ hộp tuỳ chọn + tự khởi tạo nháp: chọn MỤC ĐÍCH xong mở luôn màn chứng từ tương ứng, điền sẵn từ hoá đơn, chưa ghi —
//   người dùng xem, sửa, bấm Ghi như lập phiếu thường (không lặp thông tin giữa hộp và phiếu) (đóng góp)
/**
 * LẬP CHỨNG TỪ TỪ HOÁ ĐƠN ĐẦU VÀO (docs/nghiep-vu/35 § D): hộp nhỏ chỉ hỏi MỤC ĐÍCH (gợi ý: lần trước của NCC → hoá đơn có dòng
 * từ 30 triệu thì TSCĐ → dịch vụ / hàng hoá theo phân loại). Bấm một mục đích → mở màn chứng từ của mục đích đó, điền sẵn, chưa ghi:
 *   - Nhập kho                 → phiếu nhập mua MH11 (dòng theo hoá đơn; dòng chưa ghép mã nhập theo mã tạm hàng NCC);
 *   - TSCĐ / CCDC / chờ phân bổ → thẻ tài sản; Ghi thẻ = lập luôn chứng từ ghi tăng Nợ TK thẻ, 1331 / Có phải trả (US-PBCP-08a);
 *   - Chi phí khác             → Mua dịch vụ (MH11, tài liệu 43 bước A): dòng theo hoá đơn, TK Nợ = TK mục đích, hoá đơn ghi theo dòng
 *                                (lên bảng kê, MH22 nhận ra Đã lập); công nợ, thanh toán ngay như mọi chứng từ mua.
 * Cách lấy tên hàng, gộp dòng, thuế không khấu trừ: theo Thiết lập › Tuỳ chọn lập chứng từ. Thanh toán NCC: ở Tiền mặt / Tiền gửi.
 */
import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { PDoc, PLine, SupplierInvoice } from '@bizcity/mua-hang-domain';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ErrorBox, Loading, Modal } from '@/components/ui';
import { useCayDonVi } from '@/lib/cayDonVi';
import { workBranch } from '@/lib/workBranch';
import { TheTaiSan as AssetForm, type AssetKind } from '../../the-tai-san';
import { PhieuMuaForm } from '../chung-tu/PhieuMuaForm';
import { lastUsed, useMuaHang, vnd as fmt } from '../du-lieu';
import { invoiceApi, receiptPartsFromInvoice, type InvoiceDetail, type TuyChonLapChungTu } from './api';
import { TUY_CHON_MAC_DINH, chungTuTuHoaDon } from './LapChungTuHoaDon';
import { phieuChoHoaDon } from './NhanHoaDon';

interface MucDich { code: string; name: string; direction: string; accountCode: string | null; isActive: boolean; toStock?: boolean; followUp?: string; requireCost?: boolean }
type Mo = { loai: 'kho'; phieu: PDoc } | { loai: 'the'; kind: AssetKind; M: MucDich };
const LOAI_THE: Record<string, AssetKind> = { fixed_asset: 'fixed_asset', tool: 'tool', prepaid: 'prepaid' };
/** Ngưỡng nguyên giá TSCĐ (TT 45/2013): hoá đơn có dòng từ mức này gợi ý mục đích TSCĐ. */
const NGUONG_TSCD = 30_000_000;
const KHOA_NHO = 'mh22.muc-dich.';
const doc = (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } }; // nuot-loi: trình duyệt chặn bộ nhớ thì không nhớ lựa chọn
const ghiNho = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* nuot-loi: như trên */ } };

/** Dòng Mua dịch vụ theo hoá đơn: tên theo tuỳ chọn, thuế suất, hoá đơn của dòng; "Hạch toán tổng tiền" = một dòng mỗi thuế suất. */
function dongDichVuTuHoaDon(inv: SupplierInvoice, tc: TuyChonLapChungTu, tk: string): PLine[] {
  const ma = (rate: number | null, kk?: boolean) => (kk ? 'KKKN' : rate === null ? 'KCT' : rate >= 10 ? 'V10' : rate >= 8 ? 'V08' : rate >= 5 ? 'V05' : 'V00');
  const voChiPhi = tc.thue === 'vao_chi_phi';
  const ls = inv.lines.filter((l) => !l.isGift && (l.amount || l.taxAmount));
  const goc = ls.length ? ls : [{ nccName: inv.sellerName || 'Dịch vụ', nccUnit: '', qty: 1, price: inv.totalBeforeTax, amount: inv.totalBeforeTax, taxRate: null as number | null, taxAmount: inv.totalTax, kkknt: false }];
  const dong = (ten: string, unit: string, qty: number, tien: number, thue: number, rate: number | null, kk?: boolean, i = 0): PLine => {
    const t = voChiPhi ? tien + thue : tien;
    const sl = qty > 0 && Math.abs(Math.round(t / qty * 100) / 100 * qty - t) < 1 ? qty : 1;
    return { lineKey: `dv${i + 1}`, sku: '', name: ten.slice(0, 500), unit, qty: sl, price: Math.round((t / sl) * 100) / 100, taxCode: voChiPhi ? 'KKKN' : ma(rate, kk), lineType: 'buy', account: tk };
  };
  if (tc.gopDong === 'tong') {
    const nhom = new Map<string, { ten: string; tien: number; thue: number; rate: number | null; kk: boolean }>();
    for (const l of goc) { const k = ma(l.taxRate, l.kkknt); const c = nhom.get(k) ?? { ten: l.nccName || 'Dịch vụ', tien: 0, thue: 0, rate: l.taxRate, kk: Boolean(l.kkknt) }; c.tien += Number(l.amount) || 0; c.thue += Number(l.taxAmount) || 0; nhom.set(k, c); }
    return [...nhom.values()].map((c, i) => dong(c.ten, '', 1, c.tien, c.thue, c.rate, c.kk, i));
  }
  return goc.map((l, i) => dong(l.nccName || 'Dịch vụ', l.nccUnit || '', Number(l.qty) || 1, Number(l.amount) || 0, Number(l.taxAmount) || 0, l.taxRate, l.kkknt, i));
}

export function LapTheoMucDich({ id, onClose, onSaved, onSua, onNhan }: { id: string; onClose: () => void; onSaved: () => void; onSua: (id: string) => void; onNhan?: (inv: SupplierInvoice) => void }) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const ct = useQuery({ queryKey: ['mua-hang', 'invoice', id], queryFn: () => invoiceApi.get(id) });
  const md = useQuery({ queryKey: ['posting-purposes'], queryFn: () => api.get<MucDich[]>('/api/v1/posting/purposes'), staleTime: 60_000 });
  const tcQ = useQuery({ queryKey: ['mua-hang', 'invoice-posting-options'], staleTime: 60_000, queryFn: () => invoiceApi.tuyChon() });
  // TK phải trả theo Tài khoản ngầm định (ACC41) — đơn vị dùng TK chi tiết (3311 / 3312…), không gõ cứng 331.
  const tkMd = useQuery({ queryKey: ['posting-defaults'], staleTime: 300_000, queryFn: () => api.get<{ key: string; accountCode: string | null }[]>('/api/v1/posting/defaults') });
  const cn = useQuery({ queryKey: ['branches', 'mst'], staleTime: 300_000, queryFn: () => api.get<{ code: string; taxCode: string | null; isActive: boolean }[]>('/api/v1/branches') });
  const mh = useMuaHang();
  const cay = useCayDonVi();
  const [mo, setMo] = useState<Mo | null>(null);
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');

  // Cách lấy dữ liệu: mặc định đơn vị (Thiết lập) ← lựa chọn riêng người dùng đã lưu trên máy này.
  const tc: TuyChonLapChungTu = useMemo(() => {
    let rieng: Partial<TuyChonLapChungTu> = {};
    try { rieng = JSON.parse(doc(`${KHOA_NHO}tuy-chon.${user?.id ?? ''}`) || '{}') as Partial<TuyChonLapChungTu>; } catch { /* nuot-loi: bản lưu hỏng thì dùng mặc định đơn vị */ }
    return { ...TUY_CHON_MAC_DINH, ...(tcQ.data ?? {}), ...rieng };
  }, [tcQ.data, user?.id]);
  const phaiTra = tkMd.data?.find((x) => x.key === 'payable')?.accountCode || '331';

  const d = ct.data as InvoiceDetail | undefined;
  const inv = d?.invoice;
  const dsMd = useMemo(() => (md.data ?? []).filter((x) => x.direction === 'purchase' && x.isActive && x.followUp !== 'tool' && x.followUp !== 'prepaid'), [md.data]);
  const lon = (inv?.lines ?? []).some((l) => !l.isGift && Number(l.amount) >= NGUONG_TSCD);
  const goiY = (() => {
    if (!inv) return '';
    // Khai một chỗ: mặt hàng đã ghép mang loại hàng → mục đích của loại (DM20) đứng trước mọi gợi ý khác.
    if (d?.mucDichHang && dsMd.some((x) => x.code === d.mucDichHang)) return d.mucDichHang;
    const nho = doc(KHOA_NHO + inv.partnerCode);
    if (dsMd.some((x) => x.code === nho)) return nho;
    // Lần trước của NCC (máy chủ, dùng chung mọi máy): mục đích không nhập kho có cùng đầu TK với chứng từ lần đó.
    const tkLt = d?.lanTruoc?.debitAccount.slice(0, 3);
    const theoLt = tkLt ? dsMd.find((x) => !x.toStock && !LOAI_THE[x.followUp ?? ''] && x.accountCode?.startsWith(tkLt)) : undefined;
    if (theoLt) return theoLt.code;
    if (lon) { const ts = dsMd.find((x) => x.followUp === 'fixed_asset'); if (ts) return ts.code; }
    const pl = d?.phanLoai.phanLoai;
    const mac = pl === 'dich_vu' ? 'MUA-DV-QL' : 'MUA-HH';
    return dsMd.find((x) => x.code === mac)?.code ?? dsMd.find((x) => (pl === 'dich_vu' ? !x.toStock : x.toStock))?.code ?? dsMd[0]?.code ?? '';
  })();
  // Chi nhánh: đang làm việc → chi nhánh mang MST người mua (cấp cao nhất) → lần trước; kho nhập: lần trước của chi nhánh → kho mặc định.
  const theoMst = (() => {
    const mst = inv?.buyerTaxCode ?? '';
    const ds = mst ? (cn.data ?? []).filter((b) => b.isActive && b.taxCode === mst) : [];
    return ds.sort((a, b) => (cay.index.get(a.code)?.depth ?? 99) - (cay.index.get(b.code)?.depth ?? 99))[0]?.code ?? '';
  })();
  const khoCua = (b: string) => (b ? [b, ...cay.conCua(b)].flatMap((x) => cay.whOf(x).map((w) => ({ ...w, branchCode: x }))) : []);
  const wb = workBranch.get();
  const chiNhanh = [wb, theoMst, lastUsed.get().branchCode].find((b) => b && khoCua(b).some((w) => w.isActive)) || wb || theoMst || '';
  const nhoKho = (b: string) => `${KHOA_NHO}kho.${b}`;

  const chon = async (M: MucDich, che?: 'hang' | 'dv') => {
    if (!inv) return;
    setLoi(''); setDang(true);
    try {
      ghiNho(KHOA_NHO + inv.partnerCode, M.code);
      if (M.toStock && !che) {
        const chuaMa = inv.lines.some((l) => !l.sku);
        const p = await receiptPartsFromInvoice(id, chuaMa ? await invoiceApi.maTam(id) : {}, { tenDong: tc.tenDong, gopDong: 'tung_dong' });
        const dsKho = khoCua(chiNhanh);
        const kho = dsKho.find((w) => w.code === doc(nhoKho(chiNhanh)))?.code || (chiNhanh ? cay.khoMacDinh(chiNhanh) : '') || dsKho.find((w) => w.isActive)?.code || '';
        setMo({ loai: 'kho', phieu: {
          id: `new-${Date.now()}`, kind: 'receipt', status: 'draft', docNo: '', docDate: inv.date, branchCode: dsKho.find((w) => w.code === kho)?.branchCode || chiNhanh,
          partnerCode: inv.partnerCode, priceIncludesVat: false, warehouseCode: kho, invoice: p.invoice, lines: p.lines,
          // Nhập theo hoá đơn NCC (không qua đơn đặt): lý do nhập ngoài đơn ghi sẵn số hoá đơn.
          outsideOrder: { reason: `Nhập theo hoá đơn NCC số ${inv.no.replace(/^0+(?=\d)/, '')}` }, purposeCode: M.code,
        } });
      } else if (!che && M.followUp && LOAI_THE[M.followUp]) {
        setMo({ loai: 'the', kind: LOAI_THE[M.followUp]!, M });
      } else {
        if (!M.accountCode) throw new Error(`Mục đích ${M.name} chưa khai TK Nợ (Tài khoản ngầm định ACC41)`);
        // [2026-12-05 03:30 AM Nguyễn Văn Thủy] MH22 — học theo NCC (US-PBCP-06): lần trước cùng NCC, cùng đầu TK của mục đích → lấy TK chi tiết, khoản mục, bộ phận của lần đó (đóng góp)
        const lt = d?.lanTruoc && d.lanTruoc.debitAccount.slice(0, 3) === M.accountCode.slice(0, 3) ? d.lanTruoc : null;
        // [2026-12-07 Nguyễn Văn Thủy] tài liệu 43 bước A — chi phí mở form Mua dịch vụ (như mẫu: Lập chứng từ mua dịch vụ từ hoá đơn), thay chứng từ nghiệp vụ khác (đóng góp)
        const tk = lt?.debitAccount ?? M.accountCode;
        setMo({ loai: 'kho', phieu: {
          id: `new-${Date.now()}`, kind: 'cost', status: 'draft', docNo: '', docDate: inv.date, branchCode: chiNhanh, partnerCode: inv.partnerCode, priceIncludesVat: false,
          // hoá đơn ghi ở đầu chứng từ (thẻ Hoá đơn) như phiếu nhập; mục đích theo lựa chọn ở hộp này
          invoice: { no: inv.no.replace(/^0+(?=\d)/, ''), ...(inv.series ? { serial: inv.series } : {}), date: inv.date, total: inv.total }, buyMode: che === 'hang' ? 'goods' : 'service',
          lines: dongDichVuTuHoaDon(inv, tc, tk), ...(lt?.costItem ? { costItem: lt.costItem } : {}),
        } });
      }
    } catch (e) { setLoi(errorText(e)); } finally { setDang(false); }
  };
  const daGhi = () => { void qc.invalidateQueries({ queryKey: ['mua-hang'] }); void qc.invalidateQueries({ queryKey: ['documents'] }); onSaved(); };

  if (mo?.loai === 'kho') {
    if (!mh.data) return <Modal small title="Lập chứng từ" onClose={onClose} footer={null}><Loading /></Modal>;
    return <PhieuMuaForm value={mo.phieu} data={mh.data} onClose={onClose}
      onSaved={() => { if (mo.phieu.warehouseCode) ghiNho(nhoKho(chiNhanh), mo.phieu.warehouseCode); daGhi(); void mh.refresh(); }} />;
  }
  if (mo?.loai === 'the' && inv) {
    const ls = inv.lines.filter((l) => !l.isGift && (l.amount || l.taxAmount));
    const voThue = tc.thue === 'vao_chi_phi';
    const nguyenGia = ls.reduce((s, l) => s + (Number(l.amount) || 0) + (voThue ? Number(l.taxAmount) || 0 : 0), 0);
    const ten = ls.length ? `${ls[0]!.nccName}${ls.length > 1 ? ` và ${ls.length - 1} mục khác` : ''}` : inv.sellerName || '';
    const fa = mo.kind === 'fixed_asset';
    const sku = ls.length === 1 && ls[0]!.sku && !ls[0]!.sku.startsWith('~') ? ls[0]!.sku : null;
    return <AssetForm kind={mo.kind} printScreen="" onClose={onClose} onSaved={daGhi}
      value={{ isNew: true, kind: mo.kind, status: 'in_use', quantity: 1, allocations: [], name: ten.slice(0, 200), branchCode: chiNhanh, unit: ls.length === 1 ? ls[0]!.unit ?? '' : '',
        acquiredDate: inv.date, startDate: inv.date, originalCost: Math.round(nguyenGia), sku, departmentCode: (chiNhanh ? cay.defaultDept(chiNhanh) : '') || null,
        ...(fa ? { assetAccount: mo.M.accountCode } : { depreciationAccount: mo.M.accountCode ?? '' }) }}
      ghiTang={{ nhan: `Theo HĐ ${inv.no.replace(/^0+(?=\d)/, '')} · ${inv.sellerName || inv.partnerCode} · ${fmt(inv.total)}`,
        tao: (tk) => { const v = chungTuTuHoaDon(inv, 'dich_vu', { ...tc, gopDong: 'tong', tkChiPhi: tk, tkCongNo: phaiTra }); return { docDate: inv.date, description: v.description, partnerCode: v.partnerCode, lines: v.lines }; } }} />;
  }

  const tatCa = (md.data ?? []).filter((x) => x.direction === 'purchase' && x.isActive);
  const mdKho = dsMd.find((x) => x.code === goiY && x.toStock) ?? dsMd.find((x) => x.code === 'MUA-HH') ?? dsMd.find((x) => x.toStock);
  const laChiPhi = (x: MucDich) => !x.toStock && !LOAI_THE[x.followUp ?? ''];
  const mdDv = dsMd.find((x) => x.code === goiY && laChiPhi(x)) ?? dsMd.find((x) => x.code === 'MUA-DV-QL') ?? dsMd.find(laChiPhi);
  const mdHang = tatCa.find((x) => x.followUp === (lon ? 'fixed_asset' : 'tool')) ?? tatCa.find((x) => x.followUp === 'fixed_asset');
  const goiYMd = dsMd.find((x) => x.code === goiY);
  const goiYHinh: 'kho' | 'hang' | 'dv' = lon ? 'hang' : goiYMd?.toStock ? 'kho' : goiYMd && laChiPhi(goiYMd) ? 'dv' : goiYMd ? 'hang' : 'kho';
  const HINH: ['kho' | 'hang' | 'dv', string, string, MucDich | undefined][] = [
    ['kho', 'Mua hàng nhập kho', 'Hàng hoá, nguyên vật liệu, CCDC dự trữ — mở chứng từ mua hàng nhập kho điền sẵn từ hoá đơn', mdKho],
    ['hang', 'Mua hàng không qua kho', `Mua về dùng ngay (CCDC, tài sản cố định) — TK dòng gợi ý ${mdHang?.accountCode ?? ''}, sửa được; ghi tăng sau ở phân hệ tương ứng`, mdHang],
    ['dv', 'Mua dịch vụ, chi phí', `Điện, nước, thuê, vận chuyển… — TK chi phí gợi ý ${mdDv?.accountCode ?? ''}, sửa được từng dòng`, mdDv],
  ];
  const tieuDe = 'Lập chứng từ mua hàng';
  if (ct.isLoading || md.isLoading) return <Modal small title={tieuDe} onClose={onClose} footer={null}><Loading /></Modal>;
  if (ct.isError || !inv) return <Modal small title={tieuDe} onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng</button>}><ErrorBox error={errorText(ct.error)} /></Modal>;
  const chuaMa = inv.lines.filter((l) => !l.sku).length;
  return (
    <Modal small title={tieuDe} onClose={onClose} helpKey="mua-hang-hoa-don-ncc" footer={<button className="btn" onClick={onClose}>Huỷ</button>}>
      <div className="full tc-lap">
        <div className="muted">HĐ {inv.no.replace(/^0+(?=\d)/, '')} · {inv.sellerName || inv.partnerCode} · {inv.date.split('-').reverse().join('/')} · <b>{fmt(inv.total)}</b></div>
        {loi && <ErrorBox error={loi} />}
        {/* [2026-12-07 Nguyễn Văn Thủy] bước D — NCC có phiếu nhập chờ hoá đơn: hàng về trước thì Nhận hoá đơn, không lập phiếu nhập mới (đóng góp) */}
        {onNhan && mh.data && (() => { const n = phieuChoHoaDon(mh.data.docs, inv.partnerCode).length; return n ? <div className="alert alert-warn" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><span style={{ flex: 1 }}>NCC có {n} phiếu nhập đang chờ hoá đơn — hàng đã về trước?</span><button type="button" className="btn btn-sm btn-primary" onClick={() => onNhan(inv)}>Nhận hoá đơn</button></div> : null; })()}
        {d?.lanTruoc && <div className="muted" title="Chứng từ chi phí lập từ hoá đơn lần trước của NCC này: lần này điền sẵn theo đó, sửa được">Lần trước: {d.lanTruoc.docNo} · Nợ {d.lanTruoc.debitAccount}{d.lanTruoc.costItem ? ` · khoản mục ${d.lanTruoc.costItem}` : ''}{d.lanTruoc.department ? ` · ${d.lanTruoc.department}` : ''}</div>}
        {lon && <div className="muted">Có dòng từ {fmt(NGUONG_TSCD)} trở lên: thường là tài sản cố định.</div>}
        {/* [2026-12-07 Nguyễn Văn Thủy] ba HÌNH THỨC MUA như chứng từ Mua hàng (thay danh sách mục đích): nút tô đậm là gợi ý, người dùng bấm chọn.
              Không qua kho: TK dòng gợi ý 211 (dòng từ 30 triệu) hoặc 242 — ghi tăng TSCĐ / CCDC làm sau ở phân hệ tương ứng (đóng góp) */}
        {HINH.map(([k, nhan, goi, M]) => (
          <button key={k} type="button" className={`btn ${k === goiYHinh ? 'btn-primary' : ''}`} style={{ justifyContent: 'flex-start' }} autoFocus={k === goiYHinh} disabled={dang || !M}
            title={!M ? 'Chưa khai mục đích / TK ngầm định cho hình thức này (ACC41)' : dang ? 'Đang mở…' : goi} onClick={() => M && void chon(M, k === 'kho' ? undefined : k)}>{nhan}</button>
        ))}
        {chuaMa > 0 && <div className="muted">{chuaMa} dòng chưa ghép mã — nhập kho theo hàng NCC.
          <button type="button" className="btn btn-sm" style={{ marginLeft: 8 }} onClick={() => onSua(id)}>Ghép mã</button></div>}
      </div>
    </Modal>
  );
}
