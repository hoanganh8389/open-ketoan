// [2026-12-04 06:40 PM Nguyễn Văn Thủy] MH22 — một nút "Lập chứng từ": hộp chọn MỤC ĐÍCH (trên phiếu, mọi dòng theo phiếu) (đóng góp)
// [2026-12-04 08:50 PM Nguyễn Văn Thủy] MH22 — hộp TUỲ CHỌN LẬP CHỨNG TỪ ba vùng: thông tin lập · tuỳ chọn lấy dữ liệu (thu gọn) · bút toán dự kiến (thu gọn);
//   xác nhận hộp chỉ KHỞI TẠO chứng từ NHÁP, không ghi sổ; phương thức thanh toán lập kèm phiếu trả tiền / phiếu chi / UNC nháp (đóng góp)
/**
 * TUỲ CHỌN LẬP CHỨNG TỪ TỪ HOÁ ĐƠN ĐẦU VÀO (docs/nghiep-vu/35 § D):
 *   Hộp chỉ đặt thông tin MẶC ĐỊNH để khởi tạo chứng từ, không phải màn chứng từ. Bấm "Lập chứng từ":
 *   - Mục đích nhập kho  → phiếu nhập mua MH11 NHÁP (dòng chi tiết theo hoá đơn, dòng chưa ghép mã nhập theo mã tạm hàng NCC);
 *                          tiền mặt / chuyển khoản → kèm phiếu trả tiền NHÁP gắn phiếu nhập.
 *   - Mục đích chi phí   → chứng từ NHÁP chờ duyệt: chưa thanh toán = chứng từ nghiệp vụ khác (Có TK phải trả ACC41),
 *                          tiền mặt = phiếu chi, chuyển khoản = uỷ nhiệm chi (TK tiền theo DM05).
 *   Ghi sổ khi duyệt ở màn chứng từ; kiểm tra thiếu / sai hiện ở phần kiểm tra của chứng từ đó.
 *   Lựa chọn lưu theo người dùng (máy này); mục đích, kho, khoản mục nhớ theo NCC / chi nhánh / mục đích.
 *   Bỏ "Hỏi lại mỗi khi lập chứng từ": lần sau lập luôn khi đủ thông tin bắt buộc.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { PDoc } from '@bizcity/mua-hang-domain';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ErrorBox, Loading, Modal } from '@/components/ui';
import { AccountPicker, ListPicker, useAccountList } from '@/components/pickers';
import { BranchPicker } from '@/components/filters';
import { useCayDonVi } from '@/lib/cayDonVi';
import { useKhoanMucCay } from '@/lib/khoanMuc';
import { workBranch } from '@/lib/workBranch';
import { lastUsed, purchaseApi, vnd as fmt } from '../du-lieu';
import { invoiceApi, receiptPartsFromInvoice, type InvoiceDetail, type TuyChonLapChungTu } from './api';
import { TUY_CHON_MAC_DINH, chungTuTuHoaDon } from './LapChungTuHoaDon';

interface MucDich { code: string; name: string; direction: string; accountCode: string | null; isActive: boolean; toStock?: boolean; followUp?: string; requireCost?: boolean }
const BUOC_TIEP: Record<string, [string, string]> = { tool: ['Ghi tăng CCDC', '/tai-san/cong-cu'], fixed_asset: ['Ghi tăng TSCĐ', '/tai-san'], prepaid: ['Phân bổ chi phí', '/tai-san/chi-phi-tra-truoc'] };
const THANH_TOAN: Record<TuyChonLapChungTu['thanhToan'], string> = { chua: 'Chưa thanh toán', tien_mat: 'Tiền mặt', chuyen_khoan: 'Chuyển khoản' };
const KHOA_NHO = 'mh22.muc-dich.';
const doc = (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } }; // nuot-loi: trình duyệt chặn bộ nhớ thì không nhớ lựa chọn
const ghiNho = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* nuot-loi: như trên */ } };

export function LapTheoMucDich({ id, onClose, onSaved, onSua }: { id: string; onClose: () => void; onSaved: () => void; onSua: (id: string) => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { user } = useAuth();
  const khoaNguoi = `${KHOA_NHO}tuy-chon.${user?.id ?? ''}`;
  const ct = useQuery({ queryKey: ['mua-hang', 'invoice', id], queryFn: () => invoiceApi.get(id) });
  const md = useQuery({ queryKey: ['posting-purposes'], queryFn: () => api.get<MucDich[]>('/api/v1/posting/purposes'), staleTime: 60_000 });
  const tcQ = useQuery({ queryKey: ['mua-hang', 'invoice-posting-options'], staleTime: 60_000, queryFn: () => invoiceApi.tuyChon() });
  const cay = useCayDonVi();
  const km = useKhoanMucCay();
  // TK phải trả theo Tài khoản ngầm định (ACC41) — đơn vị dùng TK chi tiết (3311 / 3312…), không gõ cứng 331.
  const tkMd = useQuery({ queryKey: ['posting-defaults'], staleTime: 300_000, queryFn: () => api.get<{ key: string; accountCode: string | null }[]>('/api/v1/posting/defaults') });
  const phaiTra = tkMd.data?.find((x) => x.key === 'payable')?.accountCode || '331';
  const cn = useQuery({ queryKey: ['branches', 'mst'], staleTime: 300_000, queryFn: () => api.get<{ code: string; taxCode: string | null; isActive: boolean }[]>('/api/v1/branches') });
  const [f, setF] = useState<{ mucDich?: string; ngay?: string; chiNhanh?: string; kho?: string; khoanMuc?: string; boPhan?: string; tkTien?: string }>({});
  const tkList = useAccountList();
  const [thu, setThu] = useState(false);
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');
  const [xong, setXong] = useState<{ so: string[]; buoc?: [string, string]; moPhieu?: string } | null>(null);
  // Tuỳ chọn: mặc định của đơn vị (Thiết lập) ← lựa chọn riêng của người dùng trên máy này ← sửa trong hộp.
  const rieng = useMemo(() => { try { return JSON.parse(doc(khoaNguoi) || '{}') as Partial<TuyChonLapChungTu>; } catch { return {}; } }, [khoaNguoi]); // nuot-loi: bản lưu hỏng thì dùng mặc định đơn vị
  const [tcSua, setTcSua] = useState<Partial<TuyChonLapChungTu>>({});
  const tc: TuyChonLapChungTu = { ...TUY_CHON_MAC_DINH, ...(tcQ.data ?? {}), ...rieng, ...tcSua };
  const doiTc = (x: Partial<TuyChonLapChungTu>) => setTcSua((o) => ({ ...o, ...x }));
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
  // Quản lý tồn kho: dòng hàng chi tiết theo hoá đơn (không cộng gộp mất số lượng, ĐVT, thuế suất của từng dòng nguồn).
  const gopDong: TuyChonLapChungTu['gopDong'] = nhapKho ? 'tung_dong' : tc.gopDong;

  const dong = (inv?.lines ?? []).filter((l) => !l.isGift && (l.amount || l.taxAmount));
  const chuaMa = nhapKho ? (inv?.lines ?? []).filter((l) => !l.sku).length : 0;
  const tien = inv?.totalBeforeTax ?? 0;
  const thue = inv?.totalTax ?? 0;
  const voChiPhi = !nhapKho && tc.thue === 'vao_chi_phi';
  const tkNo = nhapKho ? 'TK theo loại kho (DM18)' : M?.accountCode ?? '';
  const dauTien = tc.thanhToan === 'tien_mat' ? '111' : '112';
  const tkTien = tc.thanhToan === 'chua' ? '' : f.tkTien ?? (doc(`${KHOA_NHO}tien.${dauTien}`) || (tkList.data ?? []).find((a) => a.isPosting && a.isActive !== false && a.code.startsWith(dauTien))?.code || '');
  const tkCo = tc.thanhToan === 'chua' ? phaiTra : tkTien || '…';
  const loiO = {
    mucDich: !M ? 'Chọn mục đích' : null,
    ngay: !ngay ? 'Chọn ngày' : null,
    chiNhanh: !chiNhanh ? 'Chọn chi nhánh' : null,
    kho: nhapKho && !kho ? 'Chọn kho nhập' : null,
    khoanMuc: !nhapKho && M?.requireCost && !khoanMuc ? 'Chọn khoản mục chi phí' : null,
    tkTien: tc.thanhToan !== 'chua' && !tkTien ? 'Chọn TK tiền' : null,
    taiKhoan: M && !nhapKho && !M.accountCode ? `Mục đích ${M.code} chưa khai TK Nợ (Tài khoản ngầm định ACC41)` : null,
  };
  const coLoi = Object.values(loiO).some(Boolean);

  const lap = async () => {
    setThu(true); setLoi('');
    if (coLoi || !inv || !M) return;
    setDang(true);
    try {
      // Tuỳ chọn đổi trong hộp → lưu cho người dùng này (không đổi mặc định của đơn vị ở Thiết lập).
      if (Object.keys(tcSua).length) ghiNho(khoaNguoi, JSON.stringify({ ...rieng, ...tcSua }));
      const so: string[] = [];
      let moPhieu: string | undefined;
      if (nhapKho) {
        const p = await receiptPartsFromInvoice(id, chuaMa ? await invoiceApi.maTam(id) : {}, { tenDong: tc.tenDong, gopDong });
        const phieu: PDoc = {
          id: `new-${Date.now()}`, kind: 'receipt', status: 'draft', docNo: '', docDate: ngay, branchCode: chiNhanh, partnerCode: inv.partnerCode,
          priceIncludesVat: false, warehouseCode: kho, invoice: p.invoice, lines: p.lines,
          // Nhập theo hoá đơn NCC (không qua đơn đặt): lý do nhập ngoài đơn ghi sẵn số hoá đơn — kế toán rà như mọi phiếu ngoài đơn.
          outsideOrder: { reason: `Nhập theo hoá đơn NCC số ${inv.no.replace(/^0+(?=\d)/, '')}` },
        };
        const kq = await purchaseApi.save(phieu);
        so.push(kq.docNo || '(nháp)'); moPhieu = kq.id;
        if (tc.thanhToan !== 'chua') {
          const tra = await purchaseApi.save({
            id: `new-${Date.now()}`, kind: 'payment', status: 'draft', docNo: '', docDate: ngay, branchCode: chiNhanh, partnerCode: inv.partnerCode,
            priceIncludesVat: false, lines: [], amount: inv.total, method: tc.thanhToan === 'tien_mat' ? 'cash' : 'bank', moneyAccount: tkTien, refIds: [kq.id],
          } as PDoc);
          so.push(tra.docNo || '(nháp)');
        }
        ghiNho(`${KHOA_NHO}kho.${chiNhanh}`, kho);
      } else {
        const kieu = tc.thanhToan === 'tien_mat' ? 'chi' : tc.thanhToan === 'chuyen_khoan' ? 'unc' : 'dich_vu';
        const { name: _n, isActive: _a, ...v } = chungTuTuHoaDon(inv, kieu, { ...tc, gopDong, tkChiPhi: M.accountCode!, tkCongNo: phaiTra }) as unknown as Record<string, unknown> & { lines: Record<string, unknown>[] };
        const voucher = {
          ...v, branchCode: chiNhanh, docDate: ngay,
          lines: v.lines.map((l) => ({ ...l, ...(kieu === 'dich_vu' ? {} : { creditAccount: tkTien }), ...(khoanMuc ? { costItem: khoanMuc } : {}), ...(boPhan ? { department: boPhan } : {}) })),
        };
        // Lưu NHÁP chờ duyệt (đường nhập phiếu có sẵn: kiểm như lúc ghi sổ rồi giữ số phiếu, chưa có bút toán).
        const kq = await api.post<{ vouchers: { ok: boolean; docNo?: string; error?: string }[] }>('/api/v1/vouchers/import', { dryRun: false, vouchers: [{ rows: [1], voucher }] });
        const r = kq.vouchers[0];
        if (!r?.ok) throw new Error(r?.error || 'Không lập được chứng từ');
        so.push(r.docNo || '(nháp)');
        if (khoanMuc) ghiNho(`${KHOA_NHO}km.${M.code}`, khoanMuc);
      }
      ghiNho(KHOA_NHO + inv.partnerCode, M.code);
      if (tkTien) ghiNho(`${KHOA_NHO}tien.${dauTien}`, tkTien);
      void qc.invalidateQueries({ queryKey: ['mua-hang'] }); void qc.invalidateQueries({ queryKey: ['documents'] });
      onSaved();
      setXong({ so, buoc: M.followUp ? BUOC_TIEP[M.followUp] : undefined, moPhieu });
    } catch (e) { setLoi(errorText(e)); } finally { setDang(false); }
  };

  // Đã bỏ "Hỏi lại mỗi khi lập chứng từ": đủ thông tin bắt buộc thì lập luôn theo lựa chọn đã lưu, thiếu mới hiện hộp.
  useEffect(() => {
    if (tuDong.current || !tcQ.data || tc.hoiLai || !inv || !M || coLoi || !cay.ready) return;
    tuDong.current = true;
    void lap();
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const tieuDe = 'Tuỳ chọn lập chứng từ';
  if (ct.isLoading || md.isLoading || (dang && !tc.hoiLai && !xong)) return <Modal small title={tieuDe} onClose={onClose} footer={null}><Loading /></Modal>;
  if (ct.isError || !inv) return <Modal small title={tieuDe} onClose={onClose} footer={<button className="btn" onClick={onClose}>Đóng</button>}><ErrorBox error={errorText(ct.error)} /></Modal>;

  if (xong) return (
    <Modal small title={tieuDe} onClose={onClose} footer={<>
      {xong.moPhieu && <button className="btn" onClick={() => navigate(`/mua-hang/chung-tu?mo=${encodeURIComponent(xong.moPhieu!)}`)}>Mở phiếu nhập</button>}
      {xong.buoc && <button className="btn" onClick={() => navigate(xong.buoc![1])}>{xong.buoc[0]}</button>}
      <button className="btn btn-primary" onClick={onClose}>Đóng</button>
    </>}>
      <div className="full alert alert-ok">Đã khởi tạo {xong.so.map((s, i) => <b key={i}>{i ? ', ' : ''}{s}</b>)} ở trạng thái <b>nháp</b> · {M?.name}.
        {' '}Kiểm tra, sửa (mục đích, kho, đối tượng chi phí…) và duyệt ở màn chứng từ để ghi sổ.</div>
    </Modal>
  );

  const r = <K extends keyof TuyChonLapChungTu>(k: K, val: TuyChonLapChungTu[K], chu: string, tat?: string) => (
    <label className="tc-radio" title={tat}><input type="radio" disabled={Boolean(tat)} checked={(k === 'gopDong' ? gopDong : tc[k]) === val} onChange={() => doiTc({ [k]: val } as Partial<TuyChonLapChungTu>)} /> {chu}</label>
  );
  const o = (label: string, el: React.ReactNode, err?: string | null) => (
    <label className={err && thu ? 'co-loi' : undefined}>{label}{el}{err && thu ? <small className="field-error">{err}</small> : null}</label>
  );
  return (
    <Modal title={tieuDe} onClose={onClose} helpKey="mua-hang-hoa-don-ncc" footer={<>
      <label className="tc-radio" style={{ marginRight: 'auto' }} title="Bỏ chọn: lần sau lập luôn theo lựa chọn này (thiếu thông tin mới hỏi)">
        <input type="checkbox" checked={tc.hoiLai} onChange={(e) => doiTc({ hoiLai: e.target.checked })} /> Hỏi lại mỗi khi lập chứng từ</label>
      <button className="btn" onClick={onClose}>Huỷ</button>
      <button className="btn btn-primary" disabled={dang} title={dang ? 'Đang lập…' : 'Lập chứng từ nháp'} onClick={() => void lap()}>{dang ? 'Đang lập…' : 'Lập chứng từ'}</button>
    </>}>
      <div className="full tc-lap">
        <div className="muted">HĐ {inv.no.replace(/^0+(?=\d)/, '')} · {inv.sellerName || inv.partnerCode} · {inv.date.split('-').reverse().join('/')} · <b>{fmt(inv.total)}</b></div>
        {loi && <ErrorBox error={loi} />}
        <section>
          <div className="tc-tk tc-rong">
            {o('Mục đích', <select className="input" value={maMd} title="Sửa được ở chứng từ sau khi lập" onChange={(e) => set({ mucDich: e.target.value })}>
              {!M && <option value="">— Chọn —</option>}
              {dsMd.map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}
            </select>, loiO.mucDich)}
            {o('Ngày hạch toán', <input className="input" type="date" value={ngay} onChange={(e) => set({ ngay: e.target.value })} />, loiO.ngay)}
            {o('Chi nhánh', <BranchPicker activeOnly value={chiNhanh} onChange={(c) => set({ chiNhanh: c, kho: undefined, boPhan: undefined })} />, loiO.chiNhanh)}
            {nhapKho
              ? o('Kho nhập', <ListPicker items={dsKho.filter((w) => w.isActive || w.code === kho).map((w) => ({ code: w.code, name: w.name }))} value={kho} onChange={(c) => set({ kho: c })} />, loiO.kho)
              : <>
                {o('Khoản mục chi phí', <ListPicker items={km.items(khoanMuc).map((c) => ({ code: c.code, name: c.name, level: c.level, strong: c.strong }))} value={khoanMuc} onChange={(c) => set({ khoanMuc: c })} />, loiO.khoanMuc)}
                {o('Bộ phận', <ListPicker items={dsBoPhan.filter((x) => x.isActive || x.code === boPhan).map((x) => ({ code: x.code, name: x.name }))} value={boPhan} onChange={(c) => set({ boPhan: c })} />)}
              </>}
            {o('Thanh toán', <select className="input" value={tc.thanhToan} onChange={(e) => doiTc({ thanhToan: e.target.value as TuyChonLapChungTu['thanhToan'] })}>
              {Object.entries(THANH_TOAN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>)}
            {tc.thanhToan !== 'chua' && o('TK tiền', <AccountPicker postingOnly prefixes={[dauTien]} value={tkTien} onChange={(c) => set({ tkTien: c })} />, loiO.tkTien)}
          </div>
          {chuaMa > 0 && <div className="muted">{chuaMa} dòng chưa ghép mã — nhập theo hàng NCC.
            <button type="button" className="btn btn-sm" style={{ marginLeft: 8 }} onClick={() => onSua(id)}>Ghép mã</button></div>}
        </section>
        <section>
          <div className="tc-nhom"><span>Tên hàng</span><div className="tc-hang">{r('tenDong', 'hoa_don', 'Theo hoá đơn')}{r('tenDong', 'danh_muc', 'Theo danh mục')}</div></div>
          <div className="tc-nhom"><span>Hạch toán</span><div className="tc-hang">{r('gopDong', 'tung_dong', 'Từng dòng')}{r('gopDong', 'tong', 'Tổng tiền hàng', nhapKho ? 'Hàng nhập kho giữ từng dòng theo hoá đơn' : undefined)}</div></div>
          {!nhapKho && <div className="tc-nhom"><span>Thuế GTGT</span><div className="tc-hang">{r('thue', 'khau_tru', 'Khấu trừ')}{r('thue', 'vao_chi_phi', 'Vào chi phí')}</div></div>}
        </section>
        <section>
          {thu && loiO.taiKhoan && <div className="alert alert-bad">{loiO.taiKhoan}</div>}
          <table className="table" style={{ fontSize: 13 }}>
            <thead><tr><th>Bút toán</th><th>TK Nợ</th><th>TK Có</th><th className="num">Số tiền</th></tr></thead>
            <tbody>
              <tr><td>{nhapKho ? `Nhập kho · ${inv.lines.length} dòng` : `${M?.name ?? 'Chi phí'} · ${dong.length} dòng`}</td><td className="mono">{tkNo || '…'}</td><td className="mono">{nhapKho ? phaiTra : tkCo}</td><td className="num">{fmt(tien + (voChiPhi ? thue : 0))}</td></tr>
              {thue && !voChiPhi ? <tr><td>Thuế GTGT</td><td className="mono">1331</td><td className="mono">{nhapKho ? phaiTra : tkCo}</td><td className="num">{fmt(thue)}</td></tr> : null}
              {nhapKho && tc.thanhToan !== 'chua' ? <tr><td>Trả tiền NCC</td><td className="mono">{phaiTra}</td><td className="mono">{tkCo}</td><td className="num">{fmt(inv.total)}</td></tr> : null}
            </tbody>
          </table>
          {M?.followUp && BUOC_TIEP[M.followUp] && <div className="muted">Sau khi duyệt: {BUOC_TIEP[M.followUp]![0]}.</div>}
        </section>
      </div>
    </Modal>
  );
}
