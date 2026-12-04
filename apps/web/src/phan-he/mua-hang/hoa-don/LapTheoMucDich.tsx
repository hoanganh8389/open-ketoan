// [2026-12-04 06:40 PM Nguyễn Văn Thủy] MH22 — một nút "Lập chứng từ": hộp chọn MỤC ĐÍCH (trên phiếu, mọi dòng theo phiếu) → ghi thẳng chứng từ (đóng góp)
/**
 * LẬP CHỨNG TỪ TỪ HOÁ ĐƠN THEO MỤC ĐÍCH (docs/nghiep-vu/35 § F):
 *   Mục đích nhập kho (Hàng tồn kho)  → phiếu nhập mua (Mua hàng MH11, trạng thái nháp): Nợ TK theo loại kho của kho nhập, 1331 / Có 331.
 *   Mục đích không nhập kho            → chứng từ nghiệp vụ khác: Nợ TK của mục đích, 1331 / Có 331; khoản mục chi phí trên mọi dòng.
 * Một phiếu một mục đích. Thanh toán lập sau ở phiếu chi / uỷ nhiệm chi (không lập ở đây).
 * Gợi ý mục đích: lần trước của NCC → hoá đơn mua hàng: Hàng hóa; mua dịch vụ: Chi phí quản lý doanh nghiệp.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { PDoc } from '@bizcity/mua-hang-domain';
import { api, errorText } from '@/lib/api';
import { ErrorBox, Loading, Modal } from '@/components/ui';
import { ListPicker } from '@/components/pickers';
import { BranchPicker } from '@/components/filters';
import { useCayDonVi } from '@/lib/cayDonVi';
import { useKhoanMucCay } from '@/lib/khoanMuc';
import { workBranch } from '@/lib/workBranch';
import { lastUsed, purchaseApi, vnd as fmt } from '../du-lieu';
import { invoiceApi, receiptPartsFromInvoice, type InvoiceDetail, type TuyChonLapChungTu } from './api';
import { TUY_CHON_MAC_DINH, chungTuTuHoaDon } from './LapChungTuHoaDon';

interface MucDich { code: string; name: string; direction: string; accountCode: string | null; isActive: boolean; toStock?: boolean; followUp?: string; requireCost?: boolean }
const BUOC_TIEP: Record<string, [string, string]> = { tool: ['Ghi tăng CCDC', '/tai-san/cong-cu'], fixed_asset: ['Ghi tăng TSCĐ', '/tai-san'], prepaid: ['Phân bổ chi phí', '/tai-san/chi-phi-tra-truoc'] };
const KHOA_NHO = 'mh22.muc-dich.';
const doc = (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } }; // nuot-loi: trình duyệt chặn bộ nhớ thì không nhớ lựa chọn
const ghiNho = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* nuot-loi: như trên */ } };

export function LapTheoMucDich({ id, onClose, onSaved, onSua }: { id: string; onClose: () => void; onSaved: () => void; onSua: (id: string) => void }) {
  // [2026-12-04 08:20 PM Nguyễn Văn Thủy] MH22 — hộp theo khuôn "Tuỳ chọn lập chứng từ" kế toán quen (mục có tiêu đề, lựa chọn trên một dòng): Mục đích · nơi ghi · tên hàng · cộng gộp · thuế · Hỏi lại (đóng góp)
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
  const [tcSua, setTcSua] = useState<Partial<TuyChonLapChungTu>>({});
  const tc: TuyChonLapChungTu = { ...TUY_CHON_MAC_DINH, ...(tcQ.data ?? {}), ...tcSua };
  const tuDong = useRef(false);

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
      // Lựa chọn tên hàng / cộng gộp / thuế / hỏi lại đổi trong hộp → lưu làm mặc định của đơn vị (phiếu nhập đọc tuỳ chọn khi dựng dòng).
      if (Object.keys(tcSua).length) { await invoiceApi.luuTuyChon(tc); await qc.invalidateQueries({ queryKey: ['mua-hang', 'invoice-posting-options'] }); }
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
        const { name: _n, isActive: _a, ...v } = chungTuTuHoaDon(inv, 'dich_vu', { ...tc, tkChiPhi: M.accountCode!, tkCongNo: phaiTra }) as unknown as Record<string, unknown> & { lines: Record<string, unknown>[] };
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

  // Đã bỏ "Hỏi lại mỗi khi lập chứng từ": đủ thông tin thì lập luôn theo lựa chọn lần trước, thiếu thì mới hiện hộp.
  useEffect(() => {
    if (tuDong.current || !tcQ.data || tcQ.data.hoiLai || !inv || !M || coLoi || !cay.ready) return;
    tuDong.current = true;
    void ghi();
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const tieuDe = inv ? `Lập chứng từ · HĐ ${inv.no.replace(/^0+(?=\d)/, '')}` : 'Lập chứng từ';
  if (ct.isLoading || md.isLoading || (dang && !tcQ.data?.hoiLai && !xong)) return <Modal small title={tieuDe} onClose={onClose} footer={null}><Loading /></Modal>;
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

  const r = <K extends keyof TuyChonLapChungTu>(k: K, val: TuyChonLapChungTu[K], chu: string) => (
    <label className="tc-radio"><input type="radio" checked={tc[k] === val} onChange={() => setTcSua((x) => ({ ...x, [k]: val }))} /> {chu}</label>
  );
  const o = (label: string, el: React.ReactNode, err?: string | null) => (
    <label className={err && thu ? 'co-loi' : undefined}>{label}{el}{err && thu ? <small className="field-error">{err}</small> : null}</label>
  );
  return (
    <Modal title={tieuDe} onClose={onClose} helpKey="mua-hang-hoa-don-ncc" footer={<>
      <button className="btn btn-primary" disabled={dang} title={dang ? 'Đang lập…' : 'Lập chứng từ theo lựa chọn'} onClick={() => void ghi()}>{dang ? 'Đang lập…' : 'Đồng ý, lập chứng từ'}</button>
      <button className="btn" onClick={onClose}>Huỷ</button>
    </>}>
      <div className="full tc-lap">
        <div className="muted">{inv.sellerName || inv.partnerCode} · {inv.date.split('-').reverse().join('/')} · Tổng thanh toán <b>{fmt(inv.total)}</b></div>
        {loi && <ErrorBox error={loi} />}
        <section><h4 title="Một phiếu một mục đích — mọi dòng hạch toán theo mục đích này">Mục đích</h4>
          <div className="tc-hang">
            {dsMd.map((x) => <label key={x.code} className="tc-radio"><input type="radio" checked={maMd === x.code} onChange={() => set({ mucDich: x.code })} /> {x.name}</label>)}
          </div>
          {thu && loiO.mucDich && <small className="field-error">{loiO.mucDich}</small>}
        </section>
        <section><h4>{nhapKho ? 'Nơi nhập kho' : 'Nơi ghi nhận chi phí'}</h4>
          <div className="tc-tk tc-rong">
            {o('Ngày hạch toán', <input className="input" type="date" value={ngay} onChange={(e) => set({ ngay: e.target.value })} />, loiO.ngay)}
            {o('Chi nhánh', <BranchPicker activeOnly value={chiNhanh} onChange={(c) => set({ chiNhanh: c, kho: undefined, boPhan: undefined })} />, loiO.chiNhanh)}
            {nhapKho
              ? o('Kho nhập', <ListPicker items={dsKho.filter((w) => w.isActive || w.code === kho).map((w) => ({ code: w.code, name: w.name }))} value={kho} onChange={(c) => set({ kho: c })} />, loiO.kho)
              : <>
                {o(M?.requireCost ? 'Khoản mục chi phí' : 'Khoản mục chi phí (nếu có)', <ListPicker items={km.items(khoanMuc).map((c) => ({ code: c.code, name: c.name, level: c.level, strong: c.strong }))} value={khoanMuc} onChange={(c) => set({ khoanMuc: c })} />, loiO.khoanMuc)}
                {o('Bộ phận', <ListPicker items={dsBoPhan.filter((x) => x.isActive || x.code === boPhan).map((x) => ({ code: x.code, name: x.name }))} value={boPhan} onChange={(c) => set({ boPhan: c })} />)}
              </>}
          </div>
          {chuaMa > 0 && <div className="muted">{chuaMa} dòng chưa ghép mã — nhập theo mã, tên hàng của NCC, ghép mã sau.
            <button type="button" className="btn btn-sm" style={{ marginLeft: 8 }} onClick={() => onSua(id)}>Ghép mã ngay</button></div>}
        </section>
        <section><h4>Cách lấy tên mặt hàng khi lập chứng từ</h4><div className="tc-hang">{r('tenDong', 'hoa_don', 'Theo tên hàng trên hoá đơn')}{r('tenDong', 'danh_muc', 'Theo tên hàng trên danh mục')}</div></section>
        <section><h4 title="Mua hàng: gộp các dòng cùng mã, giá, thuế. Chi phí: gộp theo thuế suất">Cộng gộp mặt hàng trên một hoá đơn</h4><div className="tc-hang">{r('gopDong', 'tung_dong', 'Hạch toán từng dòng chi tiết')}{r('gopDong', 'tong', 'Hạch toán tổng tiền hàng')}</div></section>
        {!nhapKho && <section><h4>Tiền thuế GTGT</h4><div className="tc-hang">{r('thue', 'khau_tru', 'Vào số thuế được khấu trừ')}{r('thue', 'vao_chi_phi', 'Vào chi phí')}</div></section>}
        <section><h4>Bút toán</h4>
          {thu && loiO.taiKhoan && <div className="alert alert-bad">{loiO.taiKhoan}</div>}
          <table className="table" style={{ fontSize: 13 }}>
            <thead><tr><th>Diễn giải</th><th>TK Nợ</th><th>TK Có</th><th className="num">Số tiền</th></tr></thead>
            <tbody>
              <tr><td>{nhapKho ? `Nhập kho ${inv.lines.length} dòng hàng` : `${M?.name ?? 'Chi phí'} · ${dong.length} dòng`}</td><td className="mono">{tkNo || '…'}</td><td className="mono">{phaiTra}</td><td className="num">{fmt(tien + (!nhapKho && tc.thue === 'vao_chi_phi' ? thue : 0))}</td></tr>
              {thue && (nhapKho || tc.thue === 'khau_tru') ? <tr><td>Thuế GTGT được khấu trừ</td><td className="mono">1331</td><td className="mono">{phaiTra}</td><td className="num">{fmt(thue)}</td></tr> : null}
            </tbody>
          </table>
          {M?.followUp && BUOC_TIEP[M.followUp] && <div className="muted">Sau khi lập: {BUOC_TIEP[M.followUp]![0]}.</div>}
        </section>
        <label className="tc-radio" style={{ marginTop: 6 }} title="Bỏ chọn: lần sau bấm Lập chứng từ là lập luôn theo lựa chọn này (thiếu thông tin mới hỏi)">
          <input type="checkbox" checked={tc.hoiLai} onChange={(e) => setTcSua((x) => ({ ...x, hoiLai: e.target.checked }))} /> Hỏi lại mỗi khi lập chứng từ</label>
      </div>
    </Modal>
  );
}
