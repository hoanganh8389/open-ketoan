// [2026-12-24 02:43 PM kiennt] NT-HT-007 — Nhập mua: danh sách phiếu của shop theo tháng / trạng thái và chi tiết phiếu, mở đầu tiên khi vào ô Nhập mua (đóng góp)
/**
 * ============================================================================================================================
 * NHẬP MUA — DANH SÁCH VÀ CHI TIẾT (/m/nhap-mua, /m/nhap-mua/:id)
 * ----------------------------------------------------------------------------------------------------------------------------
 * Danh sách: GET /api/v1/purchase/documents?kind=receipt theo tháng; máy chủ không lọc chi nhánh nên lọc chi nhánh đang làm ở đây.
 * Chi tiết: GET …/documents/:id, tiền từng dòng lấy số máy chủ tính (analysis.calc). Phiếu nháp thường có nút Sửa tiếp.
 * ============================================================================================================================
 */
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { TAX_RATE } from '@bizcity/mua-hang-domain';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { date, money, num, today } from '@/lib/format';
import { P, purchaseApi, useNames, type StoredDoc } from '@/phan-he/mua-hang/du-lieu';
import { GOC_DI_DONG, quyenCua, useChuDiDong } from './khung';
import { BangTin, DauMan, ManCho, useCauLoi, useTenChiNhanh, useTenCn } from './KhungMan';
import { TRANG_THAI_PHIEU, khoangThang, phieuCuaCn, suaDuocTrenDt, thangGanDay, type TrangThaiPhieu } from './nhapMua';

export const GOC_NHAP = `${GOC_DI_DONG}/nhap-mua`;
const MAU: Record<TrangThaiPhieu, string> = { draft: '', pending_approval: 'dd-tt-cam', approved: 'dd-tt-xanh', cancelled: 'dd-tt-do' };
const nhanThang = (m: string) => `${m.slice(5, 7)}/${m.slice(0, 4)}`;

/** Quyền theo nút của MH11. */
export function useQuyenNhap() {
  const { can } = useAuth();
  const co = (nut: string) => { const q = quyenCua('mua-hang.chung-tu', nut); return !!q && can(q); };
  return { tao: co('create'), sua: co('update'), gui: co('submit'), ghiSo: co('approve') };
}

export function NhapMuaDanhSach() {
  const t = useChuDiDong();
  const { cn } = useTenCn();
  const cauLoi = useCauLoi();
  const ten = useNames();
  const quyen = useQuyenNhap();
  const [tham, setTham] = useSearchParams();
  const thangs = thangGanDay(today());
  const thang = thangs.includes(tham.get('thang') ?? '') ? tham.get('thang')! : thangs[0]!;
  const loc = tham.get('tt') as TrangThaiPhieu | null;
  const dat = (p: { thang?: string; tt?: string | null }) => {
    const m = p.thang ?? thang;
    const s = p.tt === undefined ? loc : p.tt;
    setTham({ ...(m !== thangs[0] ? { thang: m } : {}), ...(s ? { tt: s } : {}) }, { replace: true });
  };
  const q = useQuery({ queryKey: ['dd-nm', 'ds', thang], queryFn: () => api.get<StoredDoc[]>(`${P}/documents`, { kind: 'receipt', ...khoangThang(thang) }) });
  const tatCa = phieuCuaCn(q.data ?? [], cn);
  const ds = loc ? tatCa.filter((d) => d.status === loc) : tatCa;
  const dem = (k: TrangThaiPhieu) => tatCa.filter((d) => d.status === k).length;
  return (
    <div className="dd-trang">
      <DauMan tieuDe={t('didong:o.nhap_mua')} phai={quyen.tao && <Link className="dd-vien-nut dd-vien-chinh" to={`${GOC_NHAP}/moi`}>{t('didong:nm.phieu_moi')}</Link>}>
        <div className="dd-loc" role="group" aria-label={t('didong:nm.loc_tt')}>
          <button type="button" aria-pressed={!loc} onClick={() => dat({ tt: null })}>{t('didong:nm.tat_ca')}</button>
          {TRANG_THAI_PHIEU.map((k) => (
            <button key={k} type="button" aria-pressed={loc === k} onClick={() => dat({ tt: k })}>{t(`didong:nm.tt_${k}`)}{(k === 'draft' || k === 'pending_approval') && dem(k) ? ` ${dem(k)}` : ''}</button>
          ))}
        </div>
      </DauMan>
      <main className="dd-than">
        <div className="dd-ky">
          <span>{t('didong:nm.thang', { thang: nhanThang(thang), n: ds.length })}</span>
          <label>{t('didong:nm.doi_ky')}
            <select value={thang} aria-label={t('didong:nm.doi_ky')} onChange={(e) => dat({ thang: e.target.value })}>{thangs.map((m) => <option key={m} value={m}>{nhanThang(m)}</option>)}</select>
          </label>
        </div>
        {q.isLoading && <div className="dd-tai">{t('didong:dang_tai')}</div>}
        {q.isError && <div className="dd-bao dd-bao-loi">{cauLoi(q.error)}</div>}
        {q.isSuccess && !ds.length && <p className="dd-mo">{t('didong:nm.ds_rong')}</p>}
        <ul className="dd-ds">
          {ds.map((d) => {
            const hd = d.invoices?.[0]?.no ?? d.invoice?.no;
            const k = d.status as TrangThaiPhieu;
            return (
              <li key={d.id}>
                <Link className={k === 'cancelled' ? 'dd-the-phieu dd-the-huy' : 'dd-the-phieu'} to={`${GOC_NHAP}/${d.id}`}>
                  <div><b>{d.docNo}</b><span className={`dd-nhan-tt ${MAU[k]}`}>{t(`didong:nm.tt_${k}`)}</span></div>
                  <span>{ten.partnerName(d.partnerCode)}</span>
                  <div className="dd-dong-phu"><span>{[date(d.docDate), t('didong:dc.so_dong', { n: d.lines.length }), hd ? t('didong:nm.co_hd', { so: hd }) : k === 'approved' ? t('didong:nm.hd_sau') : ''].filter(Boolean).join(' · ')}</span><b>{money(d.totals.total)}</b></div>
                </Link>
              </li>
            );
          })}
        </ul>
      </main>
    </div>
  );
}

export function NhapMuaChiTiet() {
  const t = useChuDiDong();
  const { id = '' } = useParams<{ id: string }>();
  const [tham] = useSearchParams();
  const cauLoi = useCauLoi();
  const ten = useNames();
  const tenCua = useTenChiNhanh();
  const quyen = useQuyenNhap();
  const q = useQuery({ queryKey: ['dd-nm', 'mot', id], queryFn: () => purchaseApi.get(id) });
  if (!q.data) return <ManCho tieuDe={t('didong:o.nhap_mua')} ve={GOC_NHAP} loi={q.isError ? cauLoi(q.error) : undefined} />;
  const { doc: d, analysis } = q.data;
  const k = d.status as TrangThaiPhieu;
  const tien = new Map((analysis?.calc?.lines ?? []).map((l) => [l.lineKey, l.after]));
  const hds = d.invoices?.length ? d.invoices : d.invoice ? [d.invoice] : [];
  const mst = ten.partner(d.partnerCode)?.taxCode;
  const tra = d.debt?.owed ? (d.debt.owedPaid >= d.debt.owed ? t('didong:nm.da_tra') : d.debt.owedPaid ? t('didong:nm.da_tra_phan', { tien: money(d.debt.owedPaid) }) : t('didong:nm.chua_tra')) : '';
  const bao = tham.get('ok');
  const suaDuoc = suaDuocTrenDt(d);
  return (
    <div className="dd-trang">
      <DauMan tieuDe={d.docNo} ve={GOC_NHAP} phai={<span className={`dd-nhan-tt ${MAU[k]}`}>{t(`didong:nm.tt_${k}`)}</span>} />
      <main className="dd-than">
        {bao && <div className="dd-bao dd-bao-tot" role="status">{bao}</div>}
        <section className="dd-khoi">
          <div className="dd-ten dd-ten-lon"><b>{ten.partnerName(d.partnerCode)}</b>{mst && <span>{t('didong:nm.mst', { mst })}</span>}</div>
          <BangTin dong={[
            [t('didong:nm.ngay_ht_ngan'), date(d.docDate)],
            [t('didong:nm.kho_ngan'), [d.warehouseCode, tenCua(d.branchCode)].filter(Boolean).join(' · ')],
            [t('didong:nm.hoa_don'), hds.length ? hds.map((h) => [h.serial, h.no, date(h.date)].filter(Boolean).join(' · ')).join('; ') : t('didong:nm.hd_sau')],
            [t('didong:nm.thanh_toan'), [tra, d.dueDate && t('didong:nm.han_tt', { ngay: date(d.dueDate) })].filter(Boolean).join(' · ')],
            [t('didong:nm.nguoi_giao'), d.nguoiGiao],
            [t('didong:dc.nguoi_lap'), d.createdByName],
            [t('didong:dc.nguoi_duyet'), d.approvedBy],
            [t('didong:nm.dien_giai'), d.note],
          ]} />
        </section>
        <h2 className="dd-muc">{t('didong:nm.hang', { n: d.lines.length })}</h2>
        <ul className="dd-ds">
          {d.lines.map((l) => (
            <li key={l.lineKey} className="dd-the-hang dd-the-doc">
              <div className="dd-muc-hang"><span className="dd-ten"><b>{l.name || l.sku}</b></span><span className="dd-so">{money(tien.get(l.lineKey) ?? Math.round(l.qty * l.price))}</span></div>
              <span className="dd-ten">
                <span>{l.sku} · {num(l.qty)} {l.unit} × {money(l.price)}</span>
                <span>{[l.lotNo && t('didong:nm.lo', { lo: l.lotNo }), l.expDate && t('didong:nm.han', { han: date(l.expDate) }), l.lineType !== 'buy' ? t('didong:nm.hang_tang') : TAX_RATE[l.taxCode] !== undefined && t('didong:nm.thue_dong', { pt: TAX_RATE[l.taxCode]! })].filter(Boolean).join(' · ')}</span>
              </span>
            </li>
          ))}
        </ul>
        <section className="dd-khoi">
          <div className="dd-tong-dong"><span>{t('didong:nm.tien_hang')}</span><span>{money(d.totals.beforeTax)}</span></div>
          <div className="dd-tong-dong"><span>{t('didong:nm.thue_gtgt')}</span><span>{money(d.totals.tax)}</span></div>
          <div className="dd-tong-dong"><b>{t('didong:nm.tong_tt')}</b><b>{money(d.totals.total)}</b></div>
        </section>
        {k === 'draft' && !suaDuoc && <p className="dd-mo">{t('didong:nm.sua_may_tinh')}</p>}
      </main>
      {k === 'draft' && suaDuoc && quyen.sua && <footer className="dd-chan"><Link className="dd-nut" to={`${GOC_NHAP}/${d.id}/sua`}>{t('didong:chung.sua_tiep')}</Link></footer>}
    </div>
  );
}
