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
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { PDoc, SupplierInvoice } from '@bizcity/mua-hang-domain';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ErrorBox, Loading, Modal } from '@/components/ui';
import { useCayDonVi } from '@/lib/cayDonVi';
import { workBranch } from '@/lib/workBranch';
import { TheTaiSan as AssetForm, type AssetKind } from '../../the-tai-san';
import { PhieuMuaForm } from '../chung-tu/PhieuMuaForm';
import { MD_CHINH } from '../chung-tu/mucDichChinh';
import { lastUsed, useMuaHang, vnd as fmt } from '../du-lieu';
import { invoiceApi, receiptPartsFromInvoice, type InvoiceDetail, type TuyChonLapChungTu } from './api';
import { TUY_CHON_MAC_DINH, TuyChonLapChungTuHop, chungTuTuHoaDon, dienGiaiTheoMau } from './LapChungTuHoaDon';
import { phieuChoHoaDon } from './NhanHoaDon';

interface MucDich { code: string; name: string; direction: string; accountCode: string | null; isActive: boolean; toStock?: boolean; followUp?: string; requireCost?: boolean }
type Mo = { loai: 'kho'; phieu: PDoc; ghep?: Record<string, number> } | { loai: 'the'; kind: AssetKind; M: MucDich };
const LOAI_THE: Record<string, AssetKind> = { fixed_asset: 'fixed_asset', tool: 'tool', prepaid: 'prepaid' };
/** Ngưỡng nguyên giá TSCĐ (TT 45/2013): hoá đơn có dòng từ mức này gợi ý mục đích TSCĐ. */
const NGUONG_TSCD = 30_000_000;
const KHOA_NHO = 'mh22.muc-dich.';
const doc = (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } }; // nuot-loi: trình duyệt chặn bộ nhớ thì không nhớ lựa chọn
const ghiNho = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* nuot-loi: như trên */ } };


// [2026-12-08 08:00 PM Nguyễn Văn Thủy] MH22 — BỎ MÀN RÀ SOÁT: nút Lập chứng từ xổ sẵn mục đích (mucDich); bấm là mở thẳng phiếu mua / thẻ CCDC, TSCĐ.
//   Dòng chưa ghép mã ghép ngay trên phiếu (ô Ghép mã, + tạo mã mới), tự duyệt — kiểm lại sau ở Hàng NCC chưa ghép mã (đóng góp)
export function LapTheoMucDich({ id, mucDich, onClose, onSaved, onNhan }: { id: string; mucDich?: string; onClose: () => void; onSaved: () => void; onSua?: (id: string) => void; onNhan?: (inv: SupplierInvoice) => void }) {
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
  const [, setDang] = useState(false);
  const [loi, setLoi] = useState('');
  /** Tuỳ chọn người dùng vừa xác nhận ở hộp hỏi lại (bật "Hỏi lại mỗi khi lập chứng từ"). */
  const [tcHoi, setTcHoi] = useState<TuyChonLapChungTu | null>(null);

  // Cách lấy dữ liệu: mặc định đơn vị (Thiết lập) ← lựa chọn riêng người dùng đã lưu trên máy này.
  const tc: TuyChonLapChungTu = useMemo(() => {
    let rieng: Partial<TuyChonLapChungTu> = {};
    try { rieng = JSON.parse(doc(`${KHOA_NHO}tuy-chon.${user?.id ?? ''}`) || '{}') as Partial<TuyChonLapChungTu>; } catch { /* nuot-loi: bản lưu hỏng thì dùng mặc định đơn vị */ }
    return { ...TUY_CHON_MAC_DINH, ...(tcQ.data ?? {}), ...rieng };
  }, [tcQ.data, user?.id]);
  const phaiTra = tkMd.data?.find((x) => x.key === 'payable')?.accountCode || '331';

  const d = ct.data as InvoiceDetail | undefined;
  const inv = d?.invoice;
  // [2026-12-09 09:00 AM Nguyễn Văn Thủy] MH22 — gợi ý chỉ trong 4 mục đích chính (đóng góp)
  const dsMd = useMemo(() => (md.data ?? []).filter((x) => x.direction === 'purchase' && x.isActive && MD_CHINH.some(([c]) => c === x.code)), [md.data]);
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

  const daGhi = () => { void qc.invalidateQueries({ queryKey: ['mua-hang'] }); void qc.invalidateQueries({ queryKey: ['documents'] }); onSaved(); };

  // Bấm mục đích là mở luôn: TSCĐ / CCDC dùng ngay / chờ phân bổ → thẻ (khai ở phân hệ của nó); còn lại → phiếu mua một form.
  const daMo = useRef(false);
  useEffect(() => {
    if (daMo.current || !inv || !md.data || !tcQ.data && tcQ.isLoading) return;
    if (tc.hoiLai && !tcHoi) return;
    const M = md.data.find((x) => x.code === (mucDich || goiY) && x.direction === 'purchase' && x.isActive);
    if (!M) return;
    daMo.current = true;
    ghiNho(KHOA_NHO + inv.partnerCode, M.code);
    // [2026-12-08 10:00 PM Nguyễn Văn Thủy] TS — CCDC / TSCĐ / chờ phân bổ cũng lập PHIẾU MUA; thẻ khai ngay trên dòng (+ Khai thẻ), đủ thẻ mới duyệt (đóng góp)
    void lap(M.code);
  });
  // [2026-12-09 09:00 AM Nguyễn Văn Thủy] MH22 — như mẫu: bật "Hỏi lại" thì hiện hộp Tuỳ chọn lập chứng từ trước khi mở chứng từ (đóng góp)
  if (!mo && inv && tc.hoiLai && !tcHoi) return <TuyChonLapChungTuHop onClose={onClose} onDone={setTcHoi} nutDongY="Đồng ý, lập chứng từ" />;
  if (mo?.loai === 'kho') {
    if (!mh.data) return <Modal small title="Lập chứng từ" onClose={onClose} footer={null}><Loading /></Modal>;
    return <PhieuMuaForm value={mo.phieu} data={mh.data} onClose={onClose} {...(mo.ghep ? { ghepHoaDon: { id, lineNoOf: mo.ghep } } : {})}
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

  // [2026-12-07 Nguyễn Văn Thủy] VD — MÀN RÀ SOÁT thay hộp chọn hình thức: từng dòng có mã mình (bắt buộc với dòng nhập kho, ghép = phiếu ghép mã),
  //   mục đích (gợi ý), TK Nợ trong nhóm của mục đích; Lập → một chứng từ điền sẵn, chưa ghi (RaSoatLapChungTu.tsx) (đóng góp)
  const tkKho = tkMd.data?.find((x) => x.key === 'inventory')?.accountCode || '156';
  const lap = async (purposeCode: string) => {
    if (!inv) return;
    setLoi(''); setDang(true);
    try {
      const hd = inv;
      // Mọi hoá đơn đầu vào → PHIẾU NHẬP MUA (form mua hàng, có thẻ hoá đơn so sánh). [2026-12-08 02:30 PM Nguyễn Văn Thủy] MH — một mục đích
      //   cho cả phiếu: nhập kho → phân kho; không qua kho / dịch vụ → không phân kho, TK Nợ từng dòng (gợi ý theo mục đích, sửa được) (đóng góp)
      const chuaMa = hd.lines.some((l) => !l.sku);
      const M = (md.data ?? []).find((x) => x.code === purposeCode);
      const quaKho = !M || M.toStock !== false;
      const dung = tcHoi ?? tc;
      const p = await receiptPartsFromInvoice(id, chuaMa ? await invoiceApi.maTam(id) : {}, { tenDong: dung.tenDong, gopDong: dung.gopDong, thueTheo: dung.thueTheo });
      const dsKho = khoCua(chiNhanh);
      const kho = quaKho ? dsKho.find((w) => w.code === doc(nhoKho(chiNhanh)))?.code || (chiNhanh ? cay.khoMacDinh(chiNhanh) : '') || dsKho.find((w) => w.isActive)?.code || '' : '';
      setMo({ loai: 'kho', phieu: {
        id: `new-${Date.now()}`, kind: 'receipt', status: 'draft', docNo: '', docDate: hd.date, branchCode: (kho && dsKho.find((w) => w.code === kho)?.branchCode) || chiNhanh,
        partnerCode: hd.partnerCode, priceIncludesVat: false, ...(kho ? { warehouseCode: kho } : {}), invoice: p.invoice, lines: p.lines, ...(purposeCode && purposeCode !== 'MUA-HH' ? { purposeCode } : {}),
        outsideOrder: { reason: `Nhập theo hoá đơn NCC số ${hd.no.replace(/^0+(?=\d)/, '')}` },
        // [2026-12-09 09:00 AM Nguyễn Văn Thủy] MH22 — Diễn giải tự điền theo mẫu của Tuỳ chọn lập chứng từ: "Mua hàng của <NCC> theo hoá đơn số <số>" (đóng góp)
        note: dienGiaiTheoMau(dung.dienGiai || TUY_CHON_MAC_DINH.dienGiai, hd, quaKho ? 'Mua hàng' : M && /^mua\s/i.test(M.name) ? M.name : 'Mua dịch vụ').slice(0, 500),
        ...(dung.thanhToan === 'tien_mat' ? { payNow: { method: 'cash' as const } } : dung.thanhToan === 'chuyen_khoan' ? { payNow: { method: 'bank' as const } } : {}),
      }, ghep: p.lineNoOf });
    } catch (e) { setLoi(errorText(e)); } finally { setDang(false); }
  };
  const nPhieuCho = onNhan && mh.data && inv ? phieuChoHoaDon(mh.data.docs, inv.partnerCode).length : 0;
  if (ct.isError || loi) return <Modal small title="Lập chứng từ từ hoá đơn" onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng</button>}><ErrorBox error={loi || errorText(ct.error)} /></Modal>;
  return <Modal small title="Lập chứng từ từ hoá đơn" onClose={onClose} footer={null}>{nPhieuCho > 0 && inv ? <div className="alert alert-warn">NCC có {nPhieuCho} phiếu nhập đang chờ hoá đơn — hàng về trước thì <button type="button" className="btn btn-sm" onClick={() => onNhan!(inv)}>Nhận hoá đơn</button> vào phiếu đó.</div> : null}<Loading /></Modal>;
}
