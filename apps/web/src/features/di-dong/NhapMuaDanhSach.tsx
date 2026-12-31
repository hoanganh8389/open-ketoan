// [2026-12-24 02:43 PM kiennt] NT-HT-007 — Nhập mua: danh sách phiếu của shop theo tháng / trạng thái và chi tiết phiếu, mở đầu tiên khi vào ô Nhập mua (đóng góp)
/**
 * ============================================================================================================================
 * NHẬP MUA — DANH SÁCH VÀ CHI TIẾT (/m/nhap-mua, /m/nhap-mua/:id)
 * ----------------------------------------------------------------------------------------------------------------------------
 * Danh sách: GET /api/v1/purchase/documents?kind=receipt theo tháng; máy chủ không lọc chi nhánh nên lọc chi nhánh đang làm ở đây.
 * Chi tiết: GET …/documents/:id, tiền từng dòng lấy số máy chủ tính (analysis.calc). Phiếu nháp thường có nút Sửa tiếp; phiếu chờ
 * duyệt: người có nút Ghi sổ của MH11 ghi sổ ngay tại đây, máy chủ kiểm chính sách như bản máy tính. Đơn vị bật khâu duyệt trước
 * ghi sổ (Nhận hàng, Kiểm hoá đơn) thì nút Ghi sổ khoá tới khâu cuối, màn ghi rõ đang chờ khâu nào. Thiếu quyền: nút vẫn hiện, khoá kèm lý do.
 * ============================================================================================================================
 */
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '@/lib/api';
import { useAuth, useQuyenMan } from '@/lib/auth';
import { TAX_RATE } from '@bizcity/mua-hang-domain';
import { date, dateTime, money, num, today } from '@/lib/format';
import { P, purchaseApi, useNames, type StoredDoc } from '@/phan-he/mua-hang/du-lieu';
import { GOC_DI_DONG, useChuDiDong } from './khung';
import { BangTin, DauMan, ManCho, useCauLoi, useTenCn } from './KhungMan';
import { buocGhiSo, dangDuyet, KY_3_THANG, khoangKy, phieuCuaCn, suaDuocTrenDt, thangGanDay, type KhauTiep, type TrangThaiPhieu } from './nhapMua';
import { thieuHoaDon } from './trangChu';

export const GOC_NHAP = `${GOC_DI_DONG}/nhap-mua`;
const MAU: Record<string, string> = { draft: '', pending_approval: 'dd-tt-cam', received: 'dd-tt-cam', invoice_checked: 'dd-tt-cam', approved: 'dd-tt-xanh', cancelled: 'dd-tt-do' };
const nhanThang = (m: string) => `${m.slice(5, 7)}/${m.slice(0, 4)}`;

// [2026-12-31 08:46 AM kiennt] NT-HT-007 — thiếu quyền thì nút vẫn hiện, khoá và nêu lý do ngay trên màn (điện thoại không rê chuột) (đóng góp)
/** Quyền theo nút của MH11; `lyDo(nút)` = câu khoá chung khi thiếu quyền. */
export function useQuyenNhap() {
  const { co, lyDo } = useQuyenMan('mua-hang.chung-tu');
  return { tao: co('create'), sua: co('update'), gui: co('submit'), ghiSo: co('approve'), lyDo };
}

// [2026-12-24 05:12 PM kiennt] NT-HT-007 — phiếu nhập của chi nhánh theo kỳ, dùng chung cho danh sách và trang chủ; lọc phiếu thiếu hoá đơn (đóng góp)
export function usePhieuNhap(ky: string, bat = true) {
  const { cn } = useTenCn();
  const nay = today();
  const q = useQuery({ queryKey: ['dd-nm', 'ds', ky, nay], enabled: bat && !!cn, queryFn: () => api.get<StoredDoc[]>(`${P}/documents`, { kind: 'receipt', ...khoangKy(ky, nay) }) });
  return { ...q, ds: phieuCuaCn(q.data ?? [], cn) };
}
type LocPhieu = TrangThaiPhieu | 'thieu_hd';
const LOC: readonly LocPhieu[] = ['draft', 'pending_approval', 'thieu_hd', 'approved', 'cancelled'];
const khop = (d: StoredDoc, loc: LocPhieu) => (loc === 'thieu_hd' ? thieuHoaDon(d) : loc === 'pending_approval' ? dangDuyet(d.status) : d.status === loc);

export function NhapMuaDanhSach() {
  const t = useChuDiDong();
  const cauLoi = useCauLoi();
  const ten = useNames();
  const quyen = useQuyenNhap();
  const [tham, setTham] = useSearchParams();
  const thangs = thangGanDay(today());
  const kys = [thangs[0]!, KY_3_THANG, ...thangs.slice(1)];
  const ky = kys.find((x) => x === tham.get('ky')) ?? kys[0]!;
  const loc = LOC.find((x) => x === tham.get('tt')) ?? null;
  const dat = (p: { ky?: string; tt?: string | null }) => {
    const m = p.ky ?? ky;
    const s = p.tt === undefined ? loc : p.tt;
    setTham({ ...(m !== kys[0] ? { ky: m } : {}), ...(s ? { tt: s } : {}) }, { replace: true });
  };
  const tenKy = (x: string) => (x === KY_3_THANG ? t('didong:nm.3_thang') : nhanThang(x));
  const { ds: tatCa, ...q } = usePhieuNhap(ky);
  const ds = loc ? tatCa.filter((d) => khop(d, loc)) : tatCa;
  const dem = (k: LocPhieu) => (k === 'approved' || k === 'cancelled' ? 0 : tatCa.filter((d) => khop(d, k)).length);
  return (
    <div className="dd-trang">
      <DauMan tieuDe={t('didong:o.nhap_mua')} phai={quyen.tao ? <Link className="dd-vien-nut dd-vien-chinh" to={`${GOC_NHAP}/moi`}>{t('didong:nm.phieu_moi')}</Link>
        : <button type="button" className="dd-vien-nut dd-vien-chinh" disabled title={quyen.lyDo('create')}>{t('didong:nm.phieu_moi')}</button>}>
        <div className="dd-loc" role="group" aria-label={t('didong:nm.loc_tt')}>
          <button type="button" aria-pressed={!loc} onClick={() => dat({ tt: null })}>{t('didong:nm.tat_ca')}</button>
          {LOC.map((k) => (
            <button key={k} type="button" aria-pressed={loc === k} onClick={() => dat({ tt: k })}>{t(`didong:nm.tt_${k}`)}{dem(k) ? ` ${dem(k)}` : ''}</button>
          ))}
        </div>
      </DauMan>
      <main className="dd-than">
        {!quyen.tao && <p className="dd-mo">{quyen.lyDo('create')}</p>}
        <div className="dd-ky">
          <span>{ky === KY_3_THANG ? t('didong:nm.ky_3_thang', { n: ds.length }) : t('didong:nm.thang', { thang: nhanThang(ky), n: ds.length })}</span>
          <label>{t('didong:nm.doi_ky')}
            <select value={ky} aria-label={t('didong:nm.doi_ky')} onChange={(e) => dat({ ky: e.target.value })}>{kys.map((m) => <option key={m} value={m}>{tenKy(m)}</option>)}</select>
          </label>
        </div>
        {q.isLoading && <div className="dd-tai">{t('didong:dang_tai')}</div>}
        {q.isError && <div className="dd-bao dd-bao-loi">{cauLoi(q.error)}</div>}
        {q.isSuccess && !ds.length && <p className="dd-mo">{t('didong:nm.ds_rong')}</p>}
        <ul className="dd-ds">
          {ds.map((d) => {
            const hd = d.invoices?.[0]?.no ?? d.invoice?.no;
            const k: string = d.status;
            return (
              <li key={d.id}>
                <Link className={k === 'cancelled' ? 'dd-the-phieu dd-the-huy' : 'dd-the-phieu'} to={`${GOC_NHAP}/${d.id}`}>
                  <div><b>{d.docNo}</b><span className={`dd-nhan-tt ${MAU[k]}`}>{t(`didong:nm.tt_${k}`)}</span></div>
                  <span>{ten.partnerName(d.partnerCode)}</span>
                  <div className="dd-dong-phu"><span>{[date(d.docDate), t('didong:dc.so_dong', { n: d.lines.length }), hd && t('didong:nm.co_hd', { so: hd })].filter(Boolean).join(' · ')}{thieuHoaDon(d) && <em> · {t('didong:nm.chua_hd')}</em>}</span><b>{money(d.totals.total)}</b></div>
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
  const qc = useQueryClient();
  const quyen = useQuyenNhap();
  const { can } = useAuth();
  const q = useQuery({ queryKey: ['dd-nm', 'mot', id], queryFn: () => purchaseApi.get(id) });
  const ghi = useMutation({ mutationFn: () => purchaseApi.approve(id), onSettled: () => qc.invalidateQueries({ queryKey: ['dd-nm'] }) });
  if (!q.data) return <ManCho tieuDe={t('didong:o.nhap_mua')} ve={GOC_NHAP} loi={q.isError ? cauLoi(q.error) : undefined} />;
  const { doc: d, analysis } = q.data;
  const k: string = d.status;
  const tien = new Map((analysis?.calc?.lines ?? []).map((l) => [l.lineKey, l.after]));
  const hds = d.invoices?.length ? d.invoices : d.invoice ? [d.invoice] : [];
  const mst = ten.partner(d.partnerCode)?.taxCode;
  const tra = d.debt?.owed ? (d.debt.owedPaid >= d.debt.owed ? t('didong:nm.da_tra') : d.debt.owedPaid ? t('didong:nm.da_tra_phan', { tien: money(d.debt.owedPaid) }) : t('didong:nm.chua_tra')) : '';
  const bao = ghi.isSuccess ? t('didong:nm.da_ghi_so', { so: d.docNo }) : tham.get('ok');
  const loiChan = loiChanCua(ghi.error);
  const cho = dangDuyet(k);
  const tiep = (q.data as { duyet?: { tiep?: KhauTiep | null } }).duyet?.tiep;
  const buoc = buocGhiSo(tiep, can);
  const lyDoGhi = buoc === 'cho_khau' ? t('didong:nm.cho_khau', { ten: tiep?.ten ?? '' }) : buoc === 'thieu_quyen' ? t('didong:nm.khau_thieu_quyen', { ten: tiep?.ten ?? '' }) : quyen.lyDo('approve');
  const dangGhi = ghi.isPending ? t('didong:chung.dang_ghi') : undefined;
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
            [t('didong:nm.kho_ngan'), d.warehouseCode],
            [t('didong:nm.hoa_don'), hds.length ? hds.map((h) => [h.serial, h.no, date(h.date)].filter(Boolean).join(' · ')).join('; ') : d.invoicePlan?.mode === 'none' ? t('didong:nm.khong_hd') : <b className="dd-cam">{t('didong:nm.chua_co_hd')}</b>],
            [t('didong:nm.thanh_toan'), [tra, d.dueDate && t('didong:nm.han_tt', { ngay: date(d.dueDate) })].filter(Boolean).join(' · ')],
            [t('didong:nm.nguoi_giao'), d.nguoiGiao],
            [t('didong:dc.nguoi_lap'), [d.createdByName, d.createdAt && dateTime(d.createdAt)].filter(Boolean).join(' · ')],
            [t('didong:dc.nguoi_duyet'), d.approvedBy],
            [t('didong:nm.dien_giai'), d.note],
          ]} />
        </section>
        <h2 className="dd-muc">{t('didong:nm.hang', { n: d.lines.length })}</h2>
        <section className="dd-nm-ds">
          {d.lines.map((l) => (
            <div key={l.lineKey}>
              <span className="dd-ten">
                <b>{l.name || l.sku}</b>
                <span>{l.sku} · {num(l.qty)} {l.unit} × {money(l.price)}</span>
                <span>{[l.lotNo && t('didong:nm.lo', { lo: l.lotNo }), l.expDate && t('didong:nm.han', { han: date(l.expDate) }), l.lineType !== 'buy' ? t('didong:nm.hang_tang') : l.taxCode ? TAX_RATE[l.taxCode] !== undefined && t('didong:nm.thue_dong', { pt: TAX_RATE[l.taxCode]! }) : t('didong:nm.chua_thue')].filter(Boolean).join(' · ')}</span>
              </span>
              <b>{money(tien.get(l.lineKey) ?? Math.round(l.qty * l.price))}</b>
            </div>
          ))}
        </section>
        {!cho && <section className="dd-khoi"><TongTien truoc={d.totals.beforeTax} thue={d.totals.tax} tong={d.totals.total} /></section>}
        {ghi.isError && <div className="dd-bao dd-bao-loi" role="alert">{loiChan.length ? <ul>{loiChan.map((c, i) => <li key={i}>{c.text}</li>)}</ul> : cauLoi(ghi.error)}</div>}
        {(k === 'draft' || cho) && !suaDuoc && quyen.sua && <p className="dd-mo">{t('didong:nm.sua_may_tinh')}</p>}
      </main>
      {k === 'draft' && suaDuoc && (
        <footer className="dd-chan">
          {!quyen.sua && <span className="dd-mo">{quyen.lyDo('update')}</span>}
          <NutSua id={d.id} khoa={quyen.lyDo('update')}>{t('didong:chung.sua_tiep')}</NutSua>
        </footer>
      )}
      {cho && (
        <footer className="dd-chan">
          <TongTien truoc={d.totals.beforeTax} thue={d.totals.tax} tong={d.totals.total} />
          <span className="dd-mo">{lyDoGhi ?? t('didong:nm.ghi_so_tang', { kho: d.warehouseCode ?? '' }).trim()}</span>
          {suaDuoc && !quyen.sua && <span className="dd-mo">{quyen.lyDo('update')}</span>}
          <div className="dd-chan-ngang">
            {suaDuoc && <NutSua id={d.id} khoa={quyen.lyDo('update')} phu>{t('didong:nm.sua_phieu')}</NutSua>}
            <button type="button" className="dd-nut" disabled={!!(dangGhi ?? lyDoGhi)} title={dangGhi ?? lyDoGhi} onClick={() => ghi.mutate()}>{t('didong:nm.ghi_so')}</button>
          </div>
        </footer>
      )}
    </div>
  );
}

/** Nút mở phiếu để sửa; thiếu quyền thì khoá. */
function NutSua({ id, khoa, phu, children }: { id: string; khoa?: string; phu?: boolean; children: string }) {
  const lop = phu ? 'dd-nut dd-nut-phu' : 'dd-nut';
  return khoa ? <button type="button" className={lop} disabled title={khoa}>{children}</button> : <Link className={lop} to={`${GOC_NHAP}/${id}/sua`}>{children}</Link>;
}

/** Các điều máy chủ chặn khi ghi sổ (409 kèm danh sách kiểm). */
export const loiChanCua = (e: unknown): { text: string }[] =>
  (e instanceof ApiError ? ((e.details as { checks?: { text: string; blocking?: boolean }[] } | undefined)?.checks ?? []).filter((c) => c.blocking) : []);

/** Tiền hàng, thuế, tổng thanh toán. */
export function TongTien({ truoc, thue, tong }: { truoc: number; thue: number; tong: number }) {
  const t = useChuDiDong();
  return (
    <div className="dd-tong-ba">
      <span>{t('didong:nm.tien_hang')}</span><span>{money(truoc)}</span>
      <span>{t('didong:nm.thue_gtgt')}</span><span>{money(thue)}</span>
      <b>{t('didong:nm.tong_tt')}</b><b>{money(tong)}</b>
    </div>
  );
}
