// [2026-12-04 06:40 PM Nguyễn Văn Thủy] MH22 — một nút "Lập chứng từ": hộp chọn MỤC ĐÍCH (trên phiếu, mọi dòng theo phiếu) → ghi thẳng chứng từ (đóng góp)
/**
 * LẬP CHỨNG TỪ TỪ HOÁ ĐƠN THEO MỤC ĐÍCH (docs/nghiep-vu/35 § F):
 *   Mục đích nhập kho (Hàng tồn kho)  → phiếu nhập mua (Mua hàng MH11, trạng thái nháp): Nợ TK theo loại kho của kho nhập, 1331 / Có 331.
 *   Mục đích không nhập kho            → chứng từ nghiệp vụ khác: Nợ TK của mục đích, 1331 / Có 331; khoản mục chi phí trên mọi dòng.
 * Một phiếu một mục đích. Thanh toán lập sau ở phiếu chi / uỷ nhiệm chi (không lập ở đây).
 * Gợi ý mục đích: lần trước của NCC → hoá đơn mua hàng: Hàng hóa; mua dịch vụ: Chi phí quản lý doanh nghiệp.
 */
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { PDoc } from '@bizcity/mua-hang-domain';
import { api, errorText } from '@/lib/api';
import { ErrorBox, Field, Loading, Modal } from '@/components/ui';
import { ListPicker } from '@/components/pickers';
import { BranchPicker } from '@/components/filters';
import { useCayDonVi } from '@/lib/cayDonVi';
import { useKhoanMucCay } from '@/lib/khoanMuc';
import { workBranch } from '@/lib/workBranch';
import { lastUsed, purchaseApi, vnd as fmt } from '../du-lieu';
import { invoiceApi, receiptPartsFromInvoice, type InvoiceDetail } from './api';
import { TUY_CHON_MAC_DINH, chungTuTuHoaDon } from './LapChungTuHoaDon';

interface MucDich { code: string; name: string; direction: string; accountCode: string | null; isActive: boolean; toStock?: boolean; followUp?: string; requireCost?: boolean }
const BUOC_TIEP: Record<string, [string, string]> = { tool: ['Ghi tăng CCDC', '/tai-san/cong-cu'], fixed_asset: ['Ghi tăng TSCĐ', '/tai-san'], prepaid: ['Phân bổ chi phí', '/tai-san/chi-phi-tra-truoc'] };
const KHOA_NHO = 'mh22.muc-dich.';
const doc = (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } }; // nuot-loi: trình duyệt chặn bộ nhớ thì không nhớ lựa chọn
const ghiNho = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* nuot-loi: như trên */ } };

export function LapTheoMucDich({ id, onClose, onSaved, onSua }: { id: string; onClose: () => void; onSaved: () => void; onSua: (id: string) => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const ct = useQuery({ queryKey: ['mua-hang', 'invoice', id], queryFn: () => invoiceApi.get(id) });
  const md = useQuery({ queryKey: ['posting-purposes'], queryFn: () => api.get<MucDich[]>('/api/v1/posting/purposes'), staleTime: 60_000 });
  const tcQ = useQuery({ queryKey: ['mua-hang', 'invoice-posting-options'], staleTime: 60_000, queryFn: () => invoiceApi.tuyChon() });
  const cay = useCayDonVi();
  const km = useKhoanMucCay();
  // TK phải trả theo Tài khoản ngầm định (ACC41) — đơn vị dùng TK chi tiết (3311 / 3312…), không gõ cứng 331.
  const tkMd = useQuery({ queryKey: ['posting-defaults'], staleTime: 300_000, queryFn: () => api.get<{ key: string; accountCode: string | null }[]>('/api/v1/posting/defaults') });
  const phaiTra = tkMd.data?.find((x) => x.key === 'payable')?.accountCode || '331';
  const cn = useQuery({ queryKey: ['branches', 'mst'], staleTime: 300_000, queryFn: () => api.get<{ code: string; taxCode: string | null; isActive: boolean }[]>('/api/v1/branches') });
  const [f, setF] = useState<{ mucDich?: string; ngay?: string; chiNhanh?: string; kho?: string; khoanMuc?: string; boPhan?: string }>({});
  const [thu, setThu] = useState(false);
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');
  const [xong, setXong] = useState<{ so: string; buoc?: [string, string]; moPhieu?: string } | null>(null);

  const d = ct.data as InvoiceDetail | undefined;
  const inv = d?.invoice;
  const dsMd = useMemo(() => (md.data ?? []).filter((x) => x.direction === 'purchase' && x.isActive), [md.data]);
  const goiY = (() => {
    if (!inv) return '';
    const nho = doc(KHOA_NHO + inv.partnerCode);
    if (dsMd.some((x) => x.code === nho)) return nho;
    const pl = d?.phanLoai.phanLoai;
    const mac = pl === 'dich_vu' ? 'MUA-DV-QL' : 'MUA-HH';
    return dsMd.find((x) => x.code === mac)?.code ?? dsMd.find((x) => (pl === 'dich_vu' ? !x.toStock : x.toStock))?.code ?? dsMd[0]?.code ?? '';
  })();
  const maMd = f.mucDich ?? goiY;
  const M = dsMd.find((x) => x.code === maMd);
  const nhapKho = Boolean(M?.toStock);
  const ngay = f.ngay ?? inv?.date ?? '';
  // Chi nhánh: đang làm việc → chi nhánh mang MST người mua (cấp cao nhất trong cây) → lần trước.
  const theoMst = (() => {
    const mst = inv?.buyerTaxCode ?? '';
    const ds = mst ? (cn.data ?? []).filter((b) => b.isActive && b.taxCode === mst) : [];
    return ds.sort((a, b) => (cay.index.get(a.code)?.depth ?? 99) - (cay.index.get(b.code)?.depth ?? 99))[0]?.code ?? '';
  })();
  const chiNhanh = f.chiNhanh ?? (workBranch.get() || theoMst || lastUsed.get().branchCode || '');
  const dsKho = chiNhanh ? cay.whOf(chiNhanh) : [];
  const kho = f.kho ?? (dsKho.find((w) => w.code === doc(`${KHOA_NHO}kho.${chiNhanh}`))?.code || (chiNhanh ? cay.khoMacDinh(chiNhanh) : ''));
  const khoanMuc = f.khoanMuc ?? doc(`${KHOA_NHO}km.${maMd}`);
  const dsBoPhan = chiNhanh ? cay.deptOf(chiNhanh) : [];
  const boPhan = f.boPhan ?? (chiNhanh ? cay.defaultDept(chiNhanh) : '');
  const set = (x: Partial<typeof f>) => setF((o) => ({ ...o, ...x }));

  const dong = (inv?.lines ?? []).filter((l) => !l.isGift && (l.amount || l.taxAmount));
  const chuaMa = nhapKho ? (inv?.lines ?? []).filter((l) => !l.sku).length : 0;
  const tien = inv?.totalBeforeTax ?? 0;
  const thue = inv?.totalTax ?? 0;
  const tkNo = nhapKho ? 'TK theo loại kho' : M?.accountCode ?? '';
  const loiO = {
    mucDich: !M ? 'Chọn mục đích' : null,
    ngay: !ngay ? 'Chọn ngày' : null,
    chiNhanh: !chiNhanh ? 'Chọn chi nhánh' : null,
    kho: nhapKho && !kho ? 'Chọn kho nhập' : null,
    khoanMuc: !nhapKho && M?.requireCost && !khoanMuc ? 'Chọn khoản mục chi phí' : null,
    taiKhoan: M && !nhapKho && !M.accountCode ? `Mục đích ${M.code} chưa khai TK Nợ (Tài khoản ngầm định ACC41)` : null,
  };
  const coLoi = Object.values(loiO).some(Boolean);

  const ghi = async () => {
    setThu(true); setLoi('');
    if (coLoi || !inv || !M) return;
    setDang(true);
    try {
      let so = '';
      let moPhieu: string | undefined;
      if (nhapKho) {
        const p = await receiptPartsFromInvoice(id, chuaMa ? await invoiceApi.maTam(id) : {});
        const phieu: PDoc = {
          id: `new-${Date.now()}`, kind: 'receipt', status: 'draft', docNo: '', docDate: ngay, branchCode: chiNhanh, partnerCode: inv.partnerCode,
          priceIncludesVat: false, warehouseCode: kho, invoice: p.invoice, lines: p.lines,
          // Nhập theo hoá đơn NCC (không qua đơn đặt): lý do nhập ngoài đơn ghi sẵn số hoá đơn — kế toán rà như mọi phiếu ngoài đơn.
          outsideOrder: { reason: `Nhập theo hoá đơn NCC số ${inv.no.replace(/^0+(?=\d)/, '')}` },
        };
        const kq = await purchaseApi.save(phieu);
        so = kq.docNo || '(nháp)'; moPhieu = kq.id;
        ghiNho(`${KHOA_NHO}kho.${chiNhanh}`, kho);
      } else {
        const tc = { ...TUY_CHON_MAC_DINH, ...(tcQ.data ?? {}), tkChiPhi: M.accountCode!, tkCongNo: phaiTra };
        const { name: _n, isActive: _a, ...v } = chungTuTuHoaDon(inv, 'dich_vu', tc) as unknown as Record<string, unknown> & { lines: Record<string, unknown>[] };
        const kq = await api.post<{ docNo: string }>('/api/v1/vouchers', {
          ...v, docType: 'manual', branchCode: chiNhanh, docDate: ngay,
          lines: v.lines.map((l) => ({ ...l, ...(khoanMuc ? { costItem: khoanMuc } : {}), ...(boPhan ? { department: boPhan } : {}) })),
        });
        so = kq.docNo;
        if (khoanMuc) ghiNho(`${KHOA_NHO}km.${M.code}`, khoanMuc);
      }
      ghiNho(KHOA_NHO + inv.partnerCode, M.code);
      void qc.invalidateQueries({ queryKey: ['mua-hang'] }); void qc.invalidateQueries({ queryKey: ['documents'] });
      onSaved();
      setXong({ so, buoc: M.followUp ? BUOC_TIEP[M.followUp] : undefined, moPhieu });
    } catch (e) { setLoi(errorText(e)); } finally { setDang(false); }
  };

  const tieuDe = inv ? `Lập chứng từ · HĐ ${inv.no.replace(/^0+(?=\d)/, '')}` : 'Lập chứng từ';
  if (ct.isLoading || md.isLoading) return <Modal small title={tieuDe} onClose={onClose} footer={null}><Loading /></Modal>;
  if (ct.isError || !inv) return <Modal small title={tieuDe} onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng</button>}><ErrorBox error={errorText(ct.error)} /></Modal>;

  if (xong) return (
    <Modal small title={tieuDe} onClose={onClose} footer={<>
      {xong.moPhieu && <button className="btn" onClick={() => navigate(`/mua-hang/chung-tu?mo=${encodeURIComponent(xong.moPhieu!)}`)}>Mở phiếu nhập</button>}
      {xong.buoc && <button className="btn" onClick={() => navigate(xong.buoc![1])}>{xong.buoc[0]}</button>}
      <button className="btn btn-primary" onClick={onClose}>Đóng</button>
    </>}>
      <div className="full alert alert-ok">Đã lập {nhapKho ? 'phiếu nhập mua' : 'chứng từ'} <b>{xong.so}</b> · {M?.name}.{nhapKho ? ' Phiếu ở trạng thái nháp: duyệt ở Chứng từ mua hàng (MH11) để ghi sổ.' : ''}</div>
    </Modal>
  );

  return (
    <Modal small title={tieuDe} onClose={onClose} helpKey="mua-hang-hoa-don-ncc" footer={<>
      <button className="btn" onClick={onClose}>Đóng</button>
      <button className="btn btn-primary" disabled={dang} title={dang ? 'Đang ghi…' : 'Ghi chứng từ'} onClick={() => void ghi()}>{dang ? 'Đang ghi…' : 'Ghi'}</button>
    </>}>
      <div className="full muted">{inv.sellerName || inv.partnerCode} · {inv.date.split('-').reverse().join('/')} · Tổng thanh toán <b>{fmt(inv.total)}</b></div>
      {loi && <div className="full"><ErrorBox error={loi} /></div>}
      <Field label="Mục đích (*)" error={thu ? loiO.mucDich : null} truong="mucDich">
        <select className="input" value={maMd} onChange={(e) => set({ mucDich: e.target.value })}>
          {!M && <option value="">— Chọn —</option>}
          {dsMd.map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}
        </select>
      </Field>
      <Field label="Ngày hạch toán (*)" error={thu ? loiO.ngay : null} truong="ngay">
        <input className="input" type="date" value={ngay} onChange={(e) => set({ ngay: e.target.value })} />
      </Field>
      <Field label="Chi nhánh (*)" error={thu ? loiO.chiNhanh : null} truong="chiNhanh">
        <BranchPicker activeOnly value={chiNhanh} onChange={(c) => set({ chiNhanh: c, kho: undefined, boPhan: undefined })} />
      </Field>
      {nhapKho ? (
        <Field label="Kho nhập (*)" error={thu ? loiO.kho : null} truong="kho">
          <ListPicker items={dsKho.filter((w) => w.isActive || w.code === kho).map((w) => ({ code: w.code, name: w.name }))} value={kho} onChange={(c) => set({ kho: c })} />
        </Field>
      ) : (
        <Field label={M?.requireCost ? 'Khoản mục chi phí (*)' : 'Khoản mục chi phí'} error={thu ? loiO.khoanMuc : null} truong="khoanMuc">
          <ListPicker items={km.items(khoanMuc).map((c) => ({ code: c.code, name: c.name, level: c.level, strong: c.strong }))} value={khoanMuc} onChange={(c) => set({ khoanMuc: c })} />
        </Field>
      )}
      {!nhapKho && (
        <Field label="Bộ phận" truong="boPhan">
          <ListPicker items={dsBoPhan.filter((x) => x.isActive || x.code === boPhan).map((x) => ({ code: x.code, name: x.name }))} value={boPhan} onChange={(c) => set({ boPhan: c })} />
        </Field>
      )}
      {chuaMa > 0 && (
        <div className="full muted">{chuaMa} dòng chưa ghép mã — nhập kho theo mã, tên hàng của NCC; ghép mã sau.
          <button type="button" className="btn btn-sm" style={{ marginLeft: 8 }} onClick={() => onSua(id)}>Ghép mã ngay</button></div>
      )}
      {thu && loiO.taiKhoan && <div className="full alert alert-bad">{loiO.taiKhoan}</div>}
      <table className="full table" style={{ fontSize: 13 }}>
        <thead><tr><th>Bút toán</th><th>TK Nợ</th><th>TK Có</th><th className="num">Số tiền</th></tr></thead>
        <tbody>
          <tr><td>{nhapKho ? `Nhập kho ${inv.lines.length} dòng hàng` : `${M?.name ?? 'Chi phí'} · ${dong.length} dòng`}</td><td className="mono">{tkNo || '…'}</td><td className="mono">{phaiTra}</td><td className="num">{fmt(tien)}</td></tr>
          {thue ? <tr><td>Thuế GTGT được khấu trừ</td><td className="mono">1331</td><td className="mono">{phaiTra}</td><td className="num">{fmt(thue)}</td></tr> : null}
        </tbody>
      </table>
      {M?.followUp && BUOC_TIEP[M.followUp] && <div className="full muted">Sau khi ghi: {BUOC_TIEP[M.followUp]![0]}.</div>}
    </Modal>
  );
}
