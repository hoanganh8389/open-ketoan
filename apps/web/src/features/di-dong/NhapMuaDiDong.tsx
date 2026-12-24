// [2026-12-24 11:25 AM kiennt] NT-HT-007 — GĐ3: Nhập mua trên điện thoại /m/nhap-mua — chọn NCC, quét mã thêm dòng, ghi nháp / gửi duyệt / ghi sổ (đóng góp)
/**
 * ============================================================================================================================
 * NHẬP MUA (/m/nhap-mua) — theo bản vẽ "Phiếu nhập mới" + "Thông tin phiếu"
 * ----------------------------------------------------------------------------------------------------------------------------
 * Phiếu nhập mua (MH11, kind receipt) của chi nhánh đang làm. Chọn NCC trước (giá gợi ý theo NCC), rồi quét / gõ mã: quét lại
 * cùng mã cộng 1. Chạm dòng để sửa ĐVT, đơn giá, thuế, lô, hạn dùng. Nút cuối:
 *  - Ghi nháp: POST / PUT /api/v1/purchase/documents (quyền create / update của MH11);
 *  - Ghi sổ (có quyền approve) hoặc Gửi duyệt (có quyền submit): ghi nháp rồi gọi approve / submit — máy chủ kiểm chính sách,
 *    lỗi chặn (409) hiện ngay, phiếu vẫn là nháp để sửa tiếp.
 * Tiền trên màn chỉ để xem; số ghi sổ do máy chủ tính như bản máy tính.
 * ============================================================================================================================
 */
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import type { ProductUnit, SupplierProduct } from '@bizcity/mua-hang-domain';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { money, num, today } from '@/lib/format';
import { useCayDonVi } from '@/lib/cayDonVi';
import { ChonThue } from '@/lib/thueGtgt';
import { defaultKhoOf, useKho } from '@/components/phieu-hang/ChonKho';
import { P, lastUsed, purchaseApi, type StoredDoc } from '@/phan-he/mua-hang/du-lieu';
import { quyenCua, useChuDiDong } from './khung';
import { DauMan, laKhongQuyen, useCauLoi, useTenCn } from './KhungMan';
import { OMaHang } from './OMaHang';
import { boDong, dienDong, doiDong, dongCoSan, kiemNhap, thanNhap, themDong, tienDong, tongNhap, type DauPhieu, type DongNhap, type MatHangDm } from './nhapMua';

interface Ncc { code: string; name: string; taxCode?: string | null; phone?: string | null }
type GiaMa = { p: MatHangDm; rows: SupplierProduct[]; units: Record<string, ProductUnit[]> };

const soNhap = (s: string) => { const n = Number(s.replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : NaN; };
let dem = 0;
const khoaMoi = () => `dd-${Date.now().toString(36)}-${(dem++).toString(36)}`;

export function NhapMuaDiDong() {
  const t = useChuDiDong();
  const { can } = useAuth();
  const { cn, tenCn } = useTenCn();
  const cauLoi = useCauLoi();
  const cay = useCayDonVi();
  const kho = useKho();
  const khoCn = kho.filter((w) => w.branchCode === cn && w.isActive);
  const [ncc, setNcc] = useState<Ncc | null>(null);
  const [dau, setDau] = useState<Omit<DauPhieu, 'branchCode' | 'partnerCode' | 'warehouseCode'> & { warehouseCode?: string }>(() => ({ docDate: today(), priceIncludesVat: lastUsed.get().priceIncludesVat ?? true }));
  const [lines, setLines] = useState<DongNhap[]>([]);
  const [gia, setGia] = useState<Record<string, GiaMa>>({});
  const [phieu, setPhieu] = useState<{ id: string; docNo: string } | null>(null);
  const [ma, setMa] = useState('');
  const [tra, setTra] = useState(false);
  const [baoMa, setBaoMa] = useState('');
  const [bao, setBao] = useState('');
  const [mo, setMo] = useState<'ncc' | 'thong-tin' | null>(null);
  const [sua, setSua] = useState<string | null>(null);
  const warehouseCode = dau.warehouseCode ?? defaultKhoOf(kho, cn)?.code ?? '';
  const d: DauPhieu = { ...dau, branchCode: cn, partnerCode: ncc?.code ?? '', warehouseCode };
  const ctx = { partnerCode: d.partnerCode, docDate: d.docDate, branchCodes: cay.upOf(cn), priceIncludesVat: d.priceIncludesVat };
  const tong = tongNhap(lines, d.priceIncludesVat);
  const kiem = kiemNhap(d, lines);
  const qCreate = quyenCua('mua-hang.chung-tu', 'create');
  const qSubmit = quyenCua('mua-hang.chung-tu', 'submit');
  const qApprove = quyenCua('mua-hang.chung-tu', 'approve');
  const duocGhiSo = !!qApprove && can(qApprove);
  const duocGui = !!qSubmit && can(qSubmit);

  const quet = async (x: string) => {
    const sku = x.trim();
    if (!sku) return;
    setBaoMa(''); setBao('');
    const co = dongCoSan(lines, sku);
    if (co) { setLines((ls) => themDong(ls, { ...co, lineKey: khoaMoi(), qty: 1 })); setBaoMa(t('didong:nm.da_cong', { ten: co.name, n: num(co.qty + 1) })); return; }
    setTra(true);
    try {
      const [p, sp] = await Promise.all([
        api.get<MatHangDm>(`/api/v1/catalog/products/${encodeURIComponent(sku)}`),
        purchaseApi.supplierProducts({ sku, partnerCode: d.partnerCode, withGeneral: true }).catch(() => ({ rows: [] as SupplierProduct[], units: {} as Record<string, ProductUnit[]> })),
      ]);
      setGia((g) => ({ ...g, [p.sku]: { p, rows: sp.rows, units: sp.units } }));
      const dong = dienDong(p, sp, ctx, khoaMoi());
      setLines((ls) => themDong(ls, dong));
      setBaoMa(dong.lineType === 'buy' && !(dong.price > 0) ? t('didong:nm.chua_co_gia', { ten: p.name }) : t('didong:nm.da_them', { ten: p.name }));
    } catch (e) {
      setBaoMa(e instanceof ApiError && e.status === 404 ? t('didong:nm.khong_co_ma', { ma: sku }) : cauLoi(e));
    } finally { setTra(false); }
  };

  const ghi = useMutation({
    mutationFn: async (buoc: 'nhap' | 'gui' | 'ghi-so') => {
      const than = thanNhap(d, lines, phieu?.id);
      const luu = phieu ? await api.put<StoredDoc>(`${P}/documents/${phieu.id}`, than) : await api.post<StoredDoc>(`${P}/documents`, than);
      setPhieu({ id: luu.id, docNo: luu.docNo });
      lastUsed.set({ partnerCode: d.partnerCode, priceIncludesVat: d.priceIncludesVat });
      if (buoc === 'nhap') return { buoc, doc: luu };
      const xong = buoc === 'ghi-so' ? await purchaseApi.approve(luu.id) : await purchaseApi.submit(luu.id);
      return { buoc, doc: xong };
    },
    onSuccess: ({ buoc, doc }) => {
      if (buoc === 'nhap') { setBao(t('didong:nm.da_ghi_nhap', { so: doc.docNo })); return; }
      setBao(t(buoc === 'ghi-so' ? 'didong:nm.da_ghi_so' : 'didong:nm.da_gui_duyet', { so: doc.docNo }));
      setLines([]); setGia({}); setPhieu(null); setDau((x) => ({ ...x, invoice: undefined, note: undefined })); setBaoMa('');
    },
  });
  const loiChan = ghi.error instanceof ApiError ? ((ghi.error.details as { checks?: { text: string; blocking?: boolean }[] } | undefined)?.checks ?? []).filter((c) => c.blocking) : [];
  const lyDo = ghi.isPending ? t('didong:chung.dang_ghi') : tra ? t('didong:dang_tai') : kiem.loi[0] ? t(`didong:nm.loi_${kiem.loi[0]}`) : undefined;
  const dongSua = lines.find((l) => l.lineKey === sua);

  return (
    <div className="dd-trang">
      <DauMan tieuDe={t('didong:nm.tieu_de')} phai={tenCn}>
        <p>{phieu ? t('didong:nm.dang_sua', { so: phieu.docNo }) : t('didong:nm.mo_ta')}</p>
      </DauMan>
      <main className="dd-than">
        {qCreate && !can(qCreate) && <div className="dd-bao dd-bao-loi">{t('didong:chung.khong_quyen')}</div>}
        {bao && <div className="dd-bao dd-bao-tot" role="status">{bao}</div>}
        <section className="dd-khoi">
          <button type="button" className="dd-nm-hang" onClick={() => setMo('ncc')}>
            <span>{t('didong:nm.ncc')}<b>{ncc ? `${ncc.code} · ${ncc.name}` : t('didong:nm.chon_ncc')}</b></span><i aria-hidden>›</i>
          </button>
          <button type="button" className="dd-nm-hang" onClick={() => setMo('thong-tin')}>
            <span>{t('didong:nm.thong_tin')}<b>{[d.docDate.split('-').reverse().join('/'), warehouseCode || t('didong:nm.kho_mac_dinh'), d.priceIncludesVat ? t('didong:nm.gia_gom_thue') : t('didong:nm.gia_chua_thue'), d.invoice?.no ? t('didong:nm.co_hd', { so: d.invoice.no }) : t('didong:nm.hd_sau')].join(' · ')}</b></span><i aria-hidden>›</i>
          </button>
        </section>
        <section className="dd-khoi">
          <h2>{t('didong:nm.hang', { n: lines.length })}</h2>
          {ncc ? (
            <>
              <OMaHang giaTri={ma} onDoi={setMa} onGui={(x) => void quet(x)} nhanNut={t('didong:chung.them')} xoaSauKhiGui />
              {tra && <p className="dd-mo">{t('didong:dang_tai')}</p>}
              {baoMa && <p className="dd-mo" role="status">{baoMa}</p>}
            </>
          ) : <p className="dd-mo">{t('didong:nm.chon_ncc_truoc')}</p>}
          <ul className="dd-ds-nhan">
            {lines.map((l) => (
              <li key={l.lineKey} className={l.qty > 0 && (l.price > 0 || l.lineType !== 'buy') && (l.taxCode || l.lineType !== 'buy') ? 'dd-nhan-du' : 'dd-nhan-lech'}>
                <button type="button" className="dd-nhan-ten" onClick={() => setSua(l.lineKey)}>
                  <b>{l.name}</b>
                  <span>{l.sku} · {l.unit} · {l.lineType === 'buy' ? `${money(l.price)}${l.taxCode ? '' : ` · ${t('didong:nm.chua_thue')}`}` : t('didong:nm.hang_tang')}{l.lotNo ? ` · ${t('didong:nm.lo', { lo: l.lotNo })}` : ''}{l.expDate ? ` · ${t('didong:nm.han', { han: l.expDate.split('-').reverse().join('/') })}` : ''}</span>
                  <span>{t('didong:nm.thanh_tien', { tien: money(tienDong(l)) })}</span>
                </button>
                <div className="dd-nm-so">
                  <button type="button" className="dd-nut-nho" aria-label={t('didong:nm.bot')} onClick={() => setLines((ls) => doiDong(ls, l.lineKey, { qty: Math.max(0, l.qty - 1) }))}>−</button>
                  <input inputMode="decimal" value={String(l.qty)} aria-label={t('didong:dc.so_luong')} onChange={(e) => { const n = soNhap(e.target.value); setLines((ls) => doiDong(ls, l.lineKey, { qty: Number.isNaN(n) ? 0 : n })); }} />
                  <button type="button" className="dd-nut-nho" aria-label={t('didong:nm.them_1')} onClick={() => setLines((ls) => doiDong(ls, l.lineKey, { qty: l.qty + 1 }))}>+</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
        {kiem.gia0.length > 0 && <div className="dd-bao">{t('didong:nm.canh_bao_gia0', { ma: kiem.gia0.join(', ') })}</div>}
        {ghi.isError && (
          <div className="dd-bao dd-bao-loi">
            {loiChan.length ? <ul className="dd-nm-loi">{loiChan.map((c, i) => <li key={i}>{c.text}</li>)}</ul> : laKhongQuyen(ghi.error) ? t('didong:chung.khong_quyen') : cauLoi(ghi.error)}
            {phieu && <p>{t('didong:nm.van_la_nhap', { so: phieu.docNo })}</p>}
          </div>
        )}
      </main>
      <footer className="dd-chan">
        <div className="dd-nm-tong">
          <span>{t('didong:nm.tong_dong', { n: tong.soDong, sl: num(tong.soLuong) })}</span>
          <span>{t('didong:nm.tong_thue', { truoc: money(tong.truocThue), thue: money(tong.thue) })}</span>
          <b>{t('didong:nm.tong', { tien: money(tong.tong) })}</b>
        </div>
        <div className="dd-chan-ngang">
          <button type="button" className="dd-nut dd-nut-phu" disabled={!!lyDo} title={lyDo} onClick={() => ghi.mutate('nhap')}>{t('didong:nm.ghi_nhap')}</button>
          {duocGhiSo ? <button type="button" className="dd-nut" disabled={!!lyDo} title={lyDo} onClick={() => ghi.mutate('ghi-so')}>{t('didong:nm.ghi_so')}</button>
            : duocGui ? <button type="button" className="dd-nut" disabled={!!lyDo} title={lyDo} onClick={() => ghi.mutate('gui')}>{t('didong:nm.gui_duyet')}</button> : null}
        </div>
      </footer>
      {mo === 'ncc' && <ChonNcc onChon={(x) => { setNcc(x); setMo(null); }} onDong={() => setMo(null)} />}
      {mo === 'thong-tin' && (
        <ThongTin dau={d} khoCn={khoCn} coDong={lines.length > 0} onDong={() => setMo(null)}
          onLuu={(x) => { setDau({ docDate: x.docDate, warehouseCode: x.warehouseCode, priceIncludesVat: x.priceIncludesVat, invoice: x.invoice, note: x.note }); setMo(null); }} />
      )}
      {dongSua && (
        <SuaDong key={`${dongSua.lineKey}-${dongSua.unit}`} dong={dongSua} gia={gia[dongSua.sku]} ngay={d.docDate} onDong={() => setSua(null)}
          onDoiDonVi={(u) => { const g = gia[dongSua.sku]; if (!g) return; const moi = dienDong(g.p, g, ctx, dongSua.lineKey, u); setLines((ls) => doiDong(ls, dongSua.lineKey, { unit: moi.unit, price: moi.price })); }}
          onLuu={(p) => { setLines((ls) => doiDong(ls, dongSua.lineKey, p)); setSua(null); }}
          onBo={() => { setLines((ls) => boDong(ls, dongSua.lineKey)); setSua(null); }} />
      )}
    </div>
  );
}

function ChonNcc({ onChon, onDong }: { onChon: (x: Ncc) => void; onDong: () => void }) {
  const t = useChuDiDong();
  const cauLoi = useCauLoi();
  const [tim, setTim] = useState('');
  const q = useQuery({ queryKey: ['dd-nm', 'ncc', tim.trim()], queryFn: () => api.get<Ncc[]>('/api/v1/partners', { search: tim.trim(), kind: 'supplier', status: 'active', pageSize: 30 }), staleTime: 60_000 });
  return (
    <div className="dd-tam" role="dialog" aria-modal="true" aria-label={t('didong:nm.chon_ncc')}>
      <div className="dd-tam-than">
        <b className="dd-xt-ten">{t('didong:nm.chon_ncc')}</b>
        <div className="dd-form"><input autoFocus value={tim} placeholder={t('didong:nm.tim_ncc')} aria-label={t('didong:nm.tim_ncc')} onChange={(e) => setTim(e.target.value)} /></div>
        {q.isLoading && <p className="dd-mo">{t('didong:dang_tai')}</p>}
        {q.isError && <div className="dd-bao dd-bao-loi">{cauLoi(q.error)}</div>}
        <ul className="dd-ds-so">
          {(q.data ?? []).map((x) => (
            <li key={x.code}><button type="button" className="dd-dong-so" onClick={() => onChon(x)}><span>{x.name}<small>{[x.code, x.taxCode, x.phone].filter(Boolean).join(' · ')}</small></span></button></li>
          ))}
        </ul>
        {q.isSuccess && !q.data.length && <p className="dd-mo">{t('didong:nm.khong_thay_ncc')}</p>}
        <button type="button" className="dd-nut dd-nut-phu" onClick={onDong}>{t('didong:gb.huy')}</button>
      </div>
    </div>
  );
}

function ThongTin({ dau, khoCn, coDong, onDong, onLuu }: { dau: DauPhieu; khoCn: { code: string; name: string }[]; coDong: boolean; onDong: () => void; onLuu: (d: DauPhieu) => void }) {
  const t = useChuDiDong();
  const [x, setX] = useState<DauPhieu>(dau);
  const [coHd, setCoHd] = useState(!!dau.invoice);
  const hd = x.invoice ?? { no: '', serial: '', date: x.docDate };
  const ra: DauPhieu = { ...x, invoice: coHd ? hd : undefined };
  const loi = !/^\d{4}-\d{2}-\d{2}$/.test(x.docDate) ? t('didong:nm.loi_ngay') : coHd && (!hd.no.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(hd.date)) ? t('didong:nm.loi_hoa_don') : undefined;
  return (
    <div className="dd-tam" role="dialog" aria-modal="true" aria-label={t('didong:nm.thong_tin')}>
      <div className="dd-tam-than">
        <b className="dd-xt-ten">{t('didong:nm.thong_tin')}</b>
        <div className="dd-form">
          <label><span>{t('didong:nm.ngay_ht')}</span><input type="date" value={x.docDate} onChange={(e) => setX({ ...x, docDate: e.target.value })} /></label>
          <label><span>{t('didong:nm.kho')}</span>
            <select value={x.warehouseCode} onChange={(e) => setX({ ...x, warehouseCode: e.target.value })}>
              {!khoCn.length && <option value="">{t('didong:nm.kho_mac_dinh')}</option>}
              {khoCn.map((w) => <option key={w.code} value={w.code}>{w.code} · {w.name}</option>)}
            </select>
          </label>
          <label className="dd-nm-chon">
            <input type="checkbox" checked={x.priceIncludesVat} disabled={coDong} title={coDong ? t('didong:nm.khoa_loai_gia') : undefined} onChange={(e) => setX({ ...x, priceIncludesVat: e.target.checked })} />
            <span>{t('didong:nm.gia_gom_thue_dai')}{coDong ? ` · ${t('didong:nm.khoa_loai_gia')}` : ''}</span>
          </label>
          <label className="dd-nm-chon">
            <input type="checkbox" checked={coHd} onChange={(e) => setCoHd(e.target.checked)} />
            <span>{t('didong:nm.co_hd_cung_hang')}</span>
          </label>
          {coHd && (
            <>
              <label><span>{t('didong:nm.so_hd')}</span><input value={hd.no} maxLength={32} onChange={(e) => setX({ ...x, invoice: { ...hd, no: e.target.value } })} /></label>
              <label><span>{t('didong:nm.ky_hieu')}</span><input value={hd.serial ?? ''} maxLength={32} onChange={(e) => setX({ ...x, invoice: { ...hd, serial: e.target.value } })} /></label>
              <label><span>{t('didong:nm.ngay_hd')}</span><input type="date" value={hd.date} onChange={(e) => setX({ ...x, invoice: { ...hd, date: e.target.value } })} /></label>
            </>
          )}
          <label><span>{t('didong:nm.dien_giai')}</span><textarea rows={2} maxLength={500} value={x.note ?? ''} onChange={(e) => setX({ ...x, note: e.target.value })} /></label>
        </div>
        <div className="dd-chan-ngang">
          <button type="button" className="dd-nut dd-nut-phu" onClick={onDong}>{t('didong:gb.huy')}</button>
          <button type="button" className="dd-nut" disabled={!!loi} title={loi} onClick={() => onLuu(ra)}>{t('didong:nm.xong')}</button>
        </div>
      </div>
    </div>
  );
}

function SuaDong({ dong, gia, ngay, onDong, onDoiDonVi, onLuu, onBo }: { dong: DongNhap; gia?: GiaMa; ngay: string; onDong: () => void; onDoiDonVi: (u: string) => void; onLuu: (p: Partial<DongNhap>) => void; onBo: () => void }) {
  const t = useChuDiDong();
  const [x, setX] = useState({ price: String(dong.price), taxCode: dong.taxCode, lotNo: dong.lotNo ?? '', expDate: dong.expDate ?? '' });
  const donVi = gia?.units[dong.sku] ?? [];
  const gia1 = soNhap(x.price);
  const loi = Number.isNaN(gia1) || gia1 < 0 ? t('didong:gb.loi_gia') : dong.lineType === 'buy' && !x.taxCode ? t('didong:nm.loi_chua_thue') : undefined;
  return (
    <div className="dd-tam" role="dialog" aria-modal="true" aria-label={dong.name}>
      <div className="dd-tam-than">
        <b className="dd-xt-ten">{dong.name}</b>
        <p className="dd-mo">{dong.sku}{dong.lineType !== 'buy' ? ` · ${t('didong:nm.hang_tang')}` : ''}</p>
        <div className="dd-form">
          {donVi.length > 1 && (
            <label><span>{t('didong:gb.don_vi')}</span>
              <select value={dong.unit} onChange={(e) => { onDoiDonVi(e.target.value); }}>
                {donVi.map((u) => <option key={u.unit} value={u.unit}>{u.unit}{u.ratio !== 1 ? ` (×${num(u.ratio)})` : ''}</option>)}
              </select>
            </label>
          )}
          {dong.lineType === 'buy' && (
            <>
              <label><span>{t('didong:nm.don_gia', { dvt: dong.unit })}</span><input inputMode="decimal" value={x.price} onChange={(e) => setX({ ...x, price: e.target.value })} /></label>
              <label><span>{t('didong:nm.thue_suat')}</span><ChonThue className="" value={x.taxCode} ngay={ngay} onChange={(c) => setX({ ...x, taxCode: c })} title={t('didong:nm.thue_suat')} /></label>
            </>
          )}
          <label><span>{t('didong:nm.so_lo')}</span><input value={x.lotNo} maxLength={64} onChange={(e) => setX({ ...x, lotNo: e.target.value })} /></label>
          <label><span>{t('didong:nm.han_dung')}</span><input type="date" value={x.expDate} onChange={(e) => setX({ ...x, expDate: e.target.value })} /></label>
        </div>
        <div className="dd-chan-ngang">
          <button type="button" className="dd-nut dd-nut-phu" onClick={onBo}>{t('didong:chung.bo')}</button>
          <button type="button" className="dd-nut dd-nut-phu" onClick={onDong}>{t('didong:gb.huy')}</button>
          <button type="button" className="dd-nut" disabled={!!loi} title={loi} onClick={() => onLuu({ ...(dong.lineType === 'buy' ? { price: gia1, taxCode: x.taxCode } : {}), lotNo: x.lotNo.trim() || undefined, expDate: x.expDate || undefined })}>{t('didong:nm.xong')}</button>
        </div>
      </div>
    </div>
  );
}
