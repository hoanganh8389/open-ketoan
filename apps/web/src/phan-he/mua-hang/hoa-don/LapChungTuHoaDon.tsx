// [2026-12-03 06:30 PM Nguyễn Văn Thủy] MH22 — một nút lập chứng từ từ hoá đơn đầu vào: mua dịch vụ / phiếu chi / uỷ nhiệm chi điền sẵn; tuỳ chọn lập chứng từ (đóng góp)
/**
 * LẬP CHỨNG TỪ TỪ HOÁ ĐƠN (MH22, docs/nghiep-vu/35-xu-ly-hoa-don-dau-vao.md § D, E):
 *   dich_vu   chứng từ nghiệp vụ khác: Nợ TK chi phí / Có 331 (+ thuế Nợ 1331), đối tượng = NCC
 *   chi       phiếu chi tiền mặt:      Nợ TK chi phí / Có 1111 (+ thuế)
 *   unc       uỷ nhiệm chi:            Nợ TK chi phí / Có 1121 (+ thuế)
 * Dòng mang số / ký hiệu / mẫu / ngày hoá đơn, tên + MST người bán (vào bảng kê thuế đầu vào; MH22 nhận ra "Đã lập" nhờ các ô này).
 * Mua hàng nhập kho đi đường cũ: MH11 ?tu-hoa-don=<id>.
 */
import { lazy, Suspense, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { SupplierInvoice } from '@bizcity/mua-hang-domain';
import type { VoucherTemplateInput } from '@ketoan/contracts';
import { Loading, Modal } from '@/components/ui';
import { errorText } from '@/lib/api';
import { invoiceApi, type InvoiceDetail, type TuyChonLapChungTu } from './api';
import { KhungHoaDonGoc } from './KhungHoaDonGoc';

const ManualVoucherForm = lazy(() => import('@/features/vouchers/ManualVoucherForm').then((m) => ({ default: m.ManualVoucherForm })));
const CashVoucherForm = lazy(() => import('@/features/vouchers/CashVoucherForm').then((m) => ({ default: m.CashVoucherForm })));

export type KieuLap = 'dich_vu' | 'chi' | 'unc';
export const TEN_KIEU_LAP: Record<KieuLap, string> = { dich_vu: 'Lập chứng từ mua dịch vụ', chi: 'Lập phiếu chi tiền mặt', unc: 'Lập uỷ nhiệm chi' };

export const TUY_CHON_MAC_DINH: TuyChonLapChungTu = { tenDong: 'hoa_don', gopHoaDon: 'tach', gopDong: 'tung_dong', thue: 'khau_tru', thueTheo: 'hoa_don', tkChiPhi: '6422', tkCongNo: '331', tkThue: '1331', thanhToan: 'chua', dienGiai: '[Tên dịch vụ] của [Tên NCC] theo hoá đơn số [Số hoá đơn]', hoiLai: true };

const r0 = (x: number) => Math.round(x);
// [2026-12-03 06:10 PM Nguyễn Văn Thủy] MH22 — dòng KKKNT lập chứng từ mã KKKN (không kê khai, tính nộp thuế), không lẫn với KCT (đóng góp)
const maThue = (rate: number | null | undefined, kkknt = false) => (kkknt ? 'KKKN' : rate === null || rate === undefined ? 'KCT' : String(rate));
const soHd = (inv: Pick<SupplierInvoice, 'no'>) => inv.no.replace(/^0+(?=\d)/, '');

/** Diễn giải theo mẫu: [Tên dịch vụ] [Tên NCC] [Số hoá đơn] [Ngày hoá đơn]. */
export function dienGiaiTheoMau(mau: string, inv: SupplierInvoice, tenDv: string): string {
  const [y, m, d] = inv.date.split('-');
  return mau.replace(/\[Tên dịch vụ\]/gi, tenDv).replace(/\[Tên NCC\]/gi, inv.sellerName || inv.partnerCode).replace(/\[Số hoá đơn\]/gi, soHd(inv)).replace(/\[Ngày hoá đơn\]/gi, `${d}/${m}/${y}`).replace(/\s+/g, ' ').trim();
}

/** Chứng từ điền sẵn từ hoá đơn theo tuỳ chọn. */
export function chungTuTuHoaDon(inv: SupplierInvoice, kieu: KieuLap, tc: TuyChonLapChungTu, tenDanhMuc: Record<string, string> = {}): VoucherTemplateInput {
  const tkCo = kieu === 'chi' ? '1111' : kieu === 'unc' ? '1121' : tc.tkCongNo;
  const ls = inv.lines.filter((l) => !l.isGift && (l.amount || l.taxAmount));
  const ten = (l: SupplierInvoice['lines'][number]) => (tc.tenDong === 'danh_muc' && l.sku && tenDanhMuc[l.sku]) || l.nccName || 'Dịch vụ';
  const thongTinHd = { invoiceNo: soHd(inv), invoiceSerial: inv.series || undefined, invoiceForm: inv.form || undefined, invoiceDate: inv.date, invoicePartnerName: inv.sellerName || undefined, invoicePartnerTaxCode: inv.sellerTaxCode || undefined };
  const voChiPhi = tc.thue === 'vao_chi_phi';
  // Gộp tổng: một dòng mỗi thuế suất (bảng kê thuế cần tách theo thuế suất).
  const nhom = tc.gopDong === 'tong' || !ls.length
    ? [...(ls.length ? ls : [{ nccName: 'Dịch vụ', amount: inv.totalBeforeTax, taxAmount: inv.totalTax, taxRate: null as number | null }]).reduce((m, l) => {
      const kk = Boolean((l as { kkknt?: boolean }).kkknt);
      const k = maThue(l.taxRate, kk);
      const c = m.get(k) ?? { ten: '', amount: 0, tax: 0, rate: l.taxRate, kkknt: kk };
      c.amount += Number(l.amount) || 0; c.tax += Number(l.taxAmount) || 0; c.ten ||= ls.length ? ten(l as SupplierInvoice['lines'][number]) : 'Dịch vụ';
      m.set(k, c); return m;
    }, new Map<string, { ten: string; amount: number; tax: number; rate: number | null; kkknt: boolean }>()).values()]
    : ls.map((l) => ({ ten: ten(l), amount: Number(l.amount) || 0, tax: Number(l.taxAmount) || 0, rate: l.taxRate, kkknt: Boolean(l.kkknt) }));
  const tenChinh = nhom.length === 1 || tc.gopDong === 'tong' ? nhom[0]!.ten : ls.length > 1 ? `${nhom[0]!.ten} và ${nhom.length - 1} mục khác` : nhom[0]!.ten;
  const thayThe = ((inv.data ?? {}) as { related?: { no?: string; series?: string; form?: string } }).related;
  const ghiThem = thayThe?.no && Number(((inv.data ?? {}) as { gdt?: { tthai?: number } }).gdt?.tthai) === 2 ? ` (thay thế cho hoá đơn ${thayThe.form ? `mẫu ${thayThe.form} ` : ''}${thayThe.series ? `ký hiệu ${thayThe.series} ` : ''}số ${thayThe.no})` : '';
  return {
    name: '', isActive: true, docType: kieu === 'chi' ? 'payment' : kieu === 'unc' ? 'bank_payment' : 'manual', branchCode: '',
    description: (dienGiaiTheoMau(tc.dienGiai, inv, tenChinh) + ghiThem).slice(0, 1000),
    counterparty: inv.sellerName || '', partnerCode: inv.partnerCode || undefined, reference: `HĐ ${[inv.series, soHd(inv)].filter(Boolean).join('-')}`,
    lines: nhom.filter((x) => x.amount || x.tax).map((x) => ({
      debitAccount: tc.tkChiPhi, creditAccount: tkCo,
      amount: r0(voChiPhi ? x.amount + x.tax : x.amount),
      description: dienGiaiTheoMau(tc.dienGiai, inv, x.ten).slice(0, 500),
      partnerCode: inv.partnerCode || undefined,
      taxCode: maThue(x.rate, x.kkknt), taxAmount: voChiPhi ? 0 : r0(x.tax), ...thongTinHd,
    })) as VoucherTemplateInput['lines'],
  } as VoucherTemplateInput;
}

/** Hộp "Tuỳ chọn lập chứng từ": lưu theo đơn vị. */
export function TuyChonLapChungTuHop({ onClose, onDone, nutDongY = 'Đồng ý' }: { onClose: () => void; onDone?: (tc: TuyChonLapChungTu) => void; nutDongY?: string }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['mua-hang', 'invoice-posting-options'], queryFn: () => invoiceApi.tuyChon() });
  const [f, setF] = useState<TuyChonLapChungTu | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const v = f ?? q.data ?? TUY_CHON_MAC_DINH;
  const set = (p: Partial<TuyChonLapChungTu>) => setF({ ...v, ...p });
  const r = <K extends keyof TuyChonLapChungTu>(k: K, val: TuyChonLapChungTu[K], chu: string) => (
    <label className="tc-radio"><input type="radio" checked={v[k] === val} onChange={() => set({ [k]: val } as Partial<TuyChonLapChungTu>)} /> {chu}</label>
  );
  const luu = async () => {
    setErr(''); setBusy(true);
    try { const kq = f ? await invoiceApi.luuTuyChon(v) : v; await qc.invalidateQueries({ queryKey: ['mua-hang', 'invoice-posting-options'] }); if (onDone) onDone(kq); else onClose(); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  return (
    <Modal small title="Tuỳ chọn lập chứng từ" onClose={onClose} footer={<>
      <button className="btn btn-primary" disabled={busy || q.isLoading} onClick={() => void luu()}>{busy ? 'Đang lưu…' : nutDongY}</button>
      <button className="btn" onClick={onClose}>Huỷ</button>
    </>}>
      <div className="full tc-lap">
        {q.isLoading ? <Loading /> : <>
          {err && <div className="alert alert-bad">{err}</div>}
          {/* [2026-12-04 03:00 PM Nguyễn Văn Thủy] MH22 — góp ý kế toán: mỗi nhóm lựa chọn nằm trên một dòng, thống nhất; bỏ dòng Chèn và dòng ví dụ (đóng góp) */}
          <section><h4>Cách lấy tên mặt hàng khi lập chứng từ</h4><div className="tc-hang">{r('tenDong', 'hoa_don', 'Theo tên hàng trên hoá đơn')}{r('tenDong', 'danh_muc', 'Theo tên hàng trên danh mục')}</div></section>
          {/* [2026-12-09 09:00 AM Nguyễn Văn Thủy] MH22 — như mẫu: gộp CHỈ các dòng giống hệt (cùng mã, tên, ĐVT, đơn giá, thuế suất) — cùng hàng khác ĐVT vẫn tách dòng;
              hạch toán thuế theo hoá đơn (mặc định) / theo danh mục; phương thức thanh toán mặc định Chưa thanh toán (đóng góp) */}
          <section><h4 title="Tổng tiền hàng: các dòng giống hệt nhau (cùng mã, tên, ĐVT, đơn giá, thuế suất) cộng thành một dòng. Cùng hàng mà khác ĐVT / giá / thuế vẫn để dòng riêng">Cộng gộp mặt hàng trên một hoá đơn</h4><div className="tc-hang">{r('gopDong', 'tung_dong', 'Hạch toán từng dòng chi tiết')}{r('gopDong', 'tong', 'Hạch toán tổng tiền hàng')}</div></section>
          <section><h4 title="Thuế suất GTGT điền lên từng dòng chứng từ">Hạch toán thuế GTGT</h4><div className="tc-hang">{r('thueTheo', 'hoa_don', 'Theo thuế suất trên hoá đơn')}{r('thueTheo', 'danh_muc', 'Theo thuế suất khai ở danh mục mặt hàng')}</div></section>
          <section><h4>Tiền thuế GTGT</h4><div className="tc-hang">{r('thue', 'khau_tru', 'Vào số thuế được khấu trừ')}{r('thue', 'vao_chi_phi', 'Vào chi phí, giá trị hàng nhập kho')}</div></section>
          <section><h4>Phương thức thanh toán</h4><div className="tc-hang">{r('thanhToan', 'chua', 'Chưa thanh toán')}{r('thanhToan', 'tien_mat', 'Thanh toán ngay — tiền mặt')}{r('thanhToan', 'chuyen_khoan', 'Thanh toán ngay — chuyển khoản')}</div></section>
          <section><h4>Lập hàng loạt</h4><div className="tc-hang">{r('gopHoaDon', 'tach', 'Mỗi hoá đơn thành 1 chứng từ')}{r('gopHoaDon', 'gop', 'Gộp các hoá đơn vào 1 chứng từ')}</div></section>
          <section><h4 title="Gõ các thẻ [Tên dịch vụ] [Tên NCC] [Số hoá đơn] [Ngày hoá đơn] — phần mềm thay bằng thông tin của hoá đơn">Diễn giải</h4>
            <input className="input" value={v.dienGiai} onChange={(e) => set({ dienGiai: e.target.value })} title="Thẻ dùng được: [Tên dịch vụ] [Tên NCC] [Số hoá đơn] [Ngày hoá đơn]" />
          </section>
          <label className="tc-radio" style={{ marginTop: 6 }} title="Bỏ chọn: bấm Lập chứng từ là lập luôn theo lựa chọn lần trước (thiếu thông tin mới hỏi)"><input type="checkbox" checked={v.hoiLai} onChange={(e) => set({ hoiLai: e.target.checked })} /> Hỏi lại mỗi khi lập chứng từ</label>
        </>}
      </div>
    </Modal>
  );
}

/**
 * Lập chứng từ từ một hoá đơn: (hỏi tuỳ chọn nếu bật) → mở chứng từ điền sẵn → Ghi xong báo màn MH22 tải lại.
 * Hoá đơn bị thay thế / bị huỷ trên cổng thuế: không lập.
 */
export function LapChungTuHoaDon({ id, kieu, onClose, onSaved }: { id: string; kieu: KieuLap; onClose: () => void; onSaved: () => void }) {
  const qc = useQueryClient();
  const ct = useQuery({ queryKey: ['mua-hang', 'invoice', id], queryFn: () => invoiceApi.get(id) });
  const tcQ = useQuery({ queryKey: ['mua-hang', 'invoice-posting-options'], queryFn: () => invoiceApi.tuyChon() });
  const [tc, setTc] = useState<TuyChonLapChungTu | null>(null);
  const [seq] = useState(() => Date.now());
  const [xemGoc, setXemGoc] = useState(true);
  if (ct.isLoading || tcQ.isLoading) return <Modal title={TEN_KIEU_LAP[kieu]} onClose={onClose} footer={null}><Loading /></Modal>;
  if (ct.isError) return <Modal title={TEN_KIEU_LAP[kieu]} onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng</button>}><div className="alert alert-bad">{errorText(ct.error)}</div></Modal>;
  const d = ct.data as InvoiceDetail;
  const t = Number(((d.invoice.data ?? {}) as { gdt?: { tthai?: number } }).gdt?.tthai);
  if (t === 4 || t === 6 || d.invoice.status === 'cancelled') return (
    <Modal title={TEN_KIEU_LAP[kieu]} onClose={onClose} footer={<button className="btn btn-primary" onClick={onClose}>Đóng</button>}>
      <div className="alert alert-warn">Hoá đơn {t === 4 ? 'đã bị thay thế' : 'đã bị huỷ'} — không dùng để hạch toán. {t === 4 ? 'Lập chứng từ từ hoá đơn thay thế.' : ''}</div>
    </Modal>
  );
  const dung = tc ?? (tcQ.data && !tcQ.data.hoiLai ? tcQ.data : null);
  if (!dung) return <TuyChonLapChungTuHop onClose={onClose} onDone={setTc} nutDongY="Đồng ý, lập chứng từ" />;
  const initial = chungTuTuHoaDon(d.invoice, kieu, dung, Object.fromEntries((d.reconcile?.rows ?? []).map((r) => [r.sku, r.name])));
  const xong = () => { void qc.invalidateQueries({ queryKey: ['mua-hang'] }); void qc.invalidateQueries({ queryKey: ['documents'] }); onSaved(); onClose(); };
  return (
    <Suspense fallback={<Modal title={TEN_KIEU_LAP[kieu]} onClose={onClose} footer={null}><Loading /></Modal>}>
      {xemGoc && <KhungHoaDonGoc id={id} onClose={() => setXemGoc(false)} />}
      {kieu === 'dich_vu'
        ? <ManualVoucherForm key={seq} initial={initial} onClose={onClose} onSaved={(_n, _d, them) => { if (!them) xong(); }} />
        : <CashVoucherForm key={seq} type={kieu === 'chi' ? 'payment' : 'bank_payment'} initial={initial} onClose={onClose} onSaved={(_n, _d, them) => { if (!them) xong(); }} />}
    </Suspense>
  );
}

/** Mở xem chứng từ đã lập (nghiệp vụ khác / phiếu chi / UNC) ngay trên MH22. */
export function XemChungTuGan({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useQuery({ queryKey: ['document', id], staleTime: 0, queryFn: async () => (await import('@/lib/api')).api.get<{ docType: string; payload: Record<string, unknown> } & Record<string, unknown>>(`/api/v1/documents/${id}`) });
  if (q.isLoading) return <Modal title="Chứng từ" onClose={onClose} footer={null}><Loading /></Modal>;
  if (q.isError || !q.data) return <Modal title="Chứng từ" onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng</button>}><div className="alert alert-bad">{errorText(q.error)}</div></Modal>;
  const ex = q.data as never;
  const dt = q.data.docType;
  return (
    <Suspense fallback={<Modal title="Chứng từ" onClose={onClose} footer={null}><Loading /></Modal>}>
      {dt === 'manual' ? <ManualVoucherForm existing={ex} onClose={onClose} onSaved={onClose} />
        : <CashVoucherForm existing={ex} type={dt as 'payment'} onClose={onClose} onSaved={onClose} />}
    </Suspense>
  );
}
