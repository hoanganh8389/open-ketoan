// [2026-12-24 02:49 PM kiennt] NT-HT-007 — Khuyến mại: danh sách chương trình theo trạng thái và chi tiết, mở đầu tiên khi vào ô Khuyến mại (đóng góp)
/**
 * ============================================================================================================================
 * KHUYẾN MẠI — DANH SÁCH VÀ CHI TIẾT (/m/ctkm, /m/ctkm/xem/:key, /m/ctkm/nhap/:id)
 * ----------------------------------------------------------------------------------------------------------------------------
 * Đang chạy / Sắp chạy / Đã hết: sổ chính sách (/api/v1/policy-registry + /api/v1/policies) như thẻ CTKM của BH18, lọc chi nhánh
 * đang làm. Chờ duyệt: bản đã gửi duyệt, đã duyệt chưa phát hành. Nháp: bản nháp, bị từ chối. Người có nút Duyệt của BH18 duyệt và
 * phát hành ngay ở chi tiết; từ chối phải ghi lý do, người lập không tự từ chối được (máy chủ chặn). Chi tiết đọc nội dung thành form 8 loại để hiện.
 * ============================================================================================================================
 */
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { date, money, today } from '@/lib/format';
import { STATUS_LABEL, num } from '../../../../../modules/pos/web/screens/khuyen-mai/model';
import { HSD_MODES, type HsdCols } from '../../../../../modules/pos/web/screens/khuyen-mai/old-types';
import { GOC_DI_DONG, quyenCua, useChuDiDong } from './khung';
import { BangTin, DauMan, ManCho, TamDuoi, useCauLoi, useTenChiNhanh, useTenCn } from './KhungMan';
import { banCuaShop, chuongTrinhCua, docHanMuc, dongBang, duyetPhatHanh, khoangNgay, maDocThem, maTrongForm, suaDuocNhap, tuNhap, type BanNhap, type Cho, type ChuongTrinh, type CtCs, type DongBang, type NhomCt, type OldForm, type OldType, type SoCs } from './ctkm';

export const GOC_KM = `${GOC_DI_DONG}/ctkm`;
export const M_KM = '/api/v1/m/pos/promo/drafts';
const CS = '/api/v1/policies';
// [2026-12-24 05:12 PM kiennt] NT-HT-007 — thêm nhóm Chờ duyệt, duyệt và từ chối tại chi tiết (đóng góp)
type Nhom = NhomCt | 'cho' | 'nhap';
const NHOM: Nhom[] = ['chay', 'cho', 'sap', 'nhap', 'het'];
const nhomNhap = (d: BanNhap): Nhom => (d.status === 'pending' || d.status === 'approved' ? 'cho' : 'nhap');
const MAU: Record<string, string> = { running: 'dd-tt-xanh', upcoming: 'dd-tt-lam', pending: 'dd-tt-cam', approved: 'dd-tt-lam', rejected: 'dd-tt-do' };
/** Thứ trong tuần theo khuôn: 1 = thứ 2 … 7 = chủ nhật. */
export const THU = [1, 2, 3, 4, 5, 6, 7] as const;

/** Tiền trong ô nhập ("850.000" / "850000") → chữ có đơn vị đ. */
export const tienO = (v: string | undefined) => `${money(num(v ?? '') || 0)} đ`;

/** Bản nháp của chi nhánh đang làm (chưa phát hành). */
export const useNhapKm = (bat = true) => useQuery({ queryKey: ['dd-km', 'nhap'], enabled: bat, queryFn: () => api.get<BanNhap[]>(M_KM, {}) });

/** Chương trình đã phát hành áp cho chi nhánh đang làm. */
function useChuongTrinh() {
  const { cn } = useTenCn();
  const nay = today();
  const q = useQuery({
    queryKey: ['dd-km', 'ct', nay], staleTime: 60_000,
    queryFn: async () => {
      const [so, coNay] = await Promise.all([api.get<{ items: SoCs[] }>('/api/v1/policy-registry'), api.get<{ items: CtCs[] }>(CS, { domain: 'sale' })]);
      const them = await Promise.all(maDocThem(so.items, coNay.items, nay).map((m) => api.get<{ items: CtCs[] }>(CS, { domain: 'sale', key: m.key, at: m.at })
        // nuot-loi: một mã đọc lỗi thì ẩn mã đó như BH18, các mã khác vẫn hiện
        .then((x) => x.items.filter((i) => i.policyKey === m.key)).catch(() => [] as CtCs[])));
      return { so: so.items, nd: [...coNay.items, ...them.flat()] };
    },
  });
  const ds = useMemo(() => (q.data ? chuongTrinhCua(q.data.so, q.data.nd, cn, nay) : []), [q.data, cn, nay]);
  return { q, ds };
}

/** Tên + ĐVT nhỏ nhất của các mã. */
export function useTenHang(skus: string[]) {
  const q = useQuery({
    queryKey: ['dd-km', 'ten', skus.join(',')], enabled: skus.length > 0, staleTime: 300_000, placeholderData: (x: unknown) => x as never,
    queryFn: () => api.get<{ sku: string; name: string; unit?: string }[]>('/api/v1/products', { skus: skus.join(','), pageSize: 1000 }),
  });
  return useMemo(() => new Map((q.data ?? []).map((p) => [p.sku, p])), [q.data]);
}

/** Lọc HSD / lô của dòng thành chữ; không lọc thì rỗng. */
export function chuHsd(r: Partial<HsdCols>): string {
  if (!r.hsdMode) return '';
  const m = HSD_MODES.find((x) => x.v === r.hsdMode)?.label ?? r.hsdMode;
  return r.hsdValue ? `${m}: ${r.hsdValue}` : m;
}

export function CtkmDanhSach() {
  const t = useChuDiDong();
  const { can } = useAuth();
  const { cn } = useTenCn();
  const cauLoi = useCauLoi();
  const tenCua = useTenChiNhanh();
  const [tham, setTham] = useSearchParams();
  const nhom = NHOM.find((x) => x === tham.get('tt')) ?? 'chay';
  const { q, ds } = useChuongTrinh();
  const qn = useNhapKm();
  const laNhap = nhom === 'nhap' || nhom === 'cho';
  const nhap = banCuaShop(qn.data ?? [], cn);
  const cua = (ma: string[]) => (ma.length === 0 ? t('didong:ct.moi_cua_hang_thuong') : ma.length === 1 ? tenCua(ma[0]!) : t('didong:ct.n_cua_hang', { n: ma.length }));
  const dem = (n: Nhom) => (n === 'nhap' || n === 'cho' ? nhap.filter((d) => nhomNhap(d) === n).length : n === 'het' ? 0 : ds.filter((x) => x.nhom === n).length);
  const dang = laNhap ? qn : q;
  const the = laNhap
    ? nhap.filter((d) => nhomNhap(d) === nhom).map((d) => {
      const f = tuNhap(d, today());
      return { key: d.id, to: `${GOC_KM}/nhap/${d.id}`, ten: f?.name || d.key, chip: t(`didong:ct.tt_${d.status}`), mau: MAU[d.status], ma: d.key, form: f, han: khoangNgay(f?.dateOn ? f.validFrom : d.effectiveFrom, f?.dateOn ? f.validTo : '', t('didong:ct.khong_han')), branchCodes: d.branchCodes };
    })
    : ds.filter((x) => x.nhom === nhom).map((x) => ({ key: x.key, to: `${GOC_KM}/xem/${encodeURIComponent(x.key)}`, ten: x.ten, chip: STATUS_LABEL[x.tt].label, mau: MAU[x.tt], ma: x.key, form: x.form as OldForm | null, han: khoangNgay(x.tu, x.den, t('didong:ct.khong_han')), branchCodes: x.branchCodes }));
  return (
    <div className="dd-trang">
      <DauMan tieuDe={t('didong:ct.tieu_de')} phai={can('settings:write') && <Link className="dd-vien-nut dd-vien-chinh" to={`${GOC_KM}/moi`}>{t('didong:ct.tao_moi')}</Link>}>
        <div className="dd-loc" role="group" aria-label={t('didong:nm.loc_tt')}>
          {NHOM.map((n) => <button key={n} type="button" aria-pressed={n === nhom} onClick={() => setTham(n === 'chay' ? {} : { tt: n }, { replace: true })}>{t(`didong:ct.nhom_${n}`)}{dem(n) ? ` ${dem(n)}` : ''}</button>)}
        </div>
      </DauMan>
      <main className="dd-than">
        {tham.get('ok') && <div className="dd-bao dd-bao-tot" role="status">{tham.get('ok')}</div>}
        {dang.isLoading && <div className="dd-tai">{t('didong:dang_tai')}</div>}
        {dang.isError && <div className="dd-bao dd-bao-loi">{cauLoi(dang.error)}</div>}
        {dang.isSuccess && !the.length && <p className="dd-mo">{t('didong:ct.rong')}</p>}
        <ul className="dd-ds">
          {the.map((x) => (
            <li key={x.key}>
              <Link className="dd-the-phieu dd-the-km" to={x.to}>
                <div><b>{x.ten}</b><span className={`dd-nhan-tt ${x.mau ?? ''}`}>{x.chip}</span></div>
                <span>{[x.ten !== x.ma && x.ma, x.form && t(`didong:ct.loai_${x.form.type}`)].filter(Boolean).join(' · ')}</span>
                <span>{[x.han, x.form?.weekdaysOn && x.form.weekdays.map((d) => t(`didong:ct.thu_${d}`)).join(', '), cua(x.branchCodes)].filter(Boolean).join(' · ')}</span>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}

/** Chương trình đã phát hành. */
export function CtkmXem() {
  const t = useChuDiDong();
  const { key = '' } = useParams<{ key: string }>();
  const cauLoi = useCauLoi();
  const { q, ds } = useChuongTrinh();
  const x: ChuongTrinh | undefined = ds.find((d) => d.key === key);
  // hạn mức lượt nằm ở bản nháp đã phát hành gần nhất, không có trong nội dung chính sách
  const qh = useQuery({ queryKey: ['dd-km', 'han-muc', key], enabled: !!x, retry: false, queryFn: () => api.get<BanNhap[]>(M_KM, { status: 'published', q: key }) });
  if (!x) return <ManCho tieuDe={key} ve={GOC_KM} loi={q.isError ? cauLoi(q.error) : q.isSuccess ? t('didong:ct.khong_thay') : undefined} />;
  const han = qh.data?.find((d) => d.key === key)?.quota;
  const hm = docHanMuc(han?.limits, x.form.type);
  const f: OldForm = { ...x.form, maxUsage: String(han?.perBranch ?? ''), perCustomer: String(han?.perCustomer ?? ''), vcPerCustomer: String(han?.perCustomer ?? '') };
  return (
    <Xem f={f} ve={x.nhom === 'chay' ? GOC_KM : `${GOC_KM}?tt=${x.nhom}`} chip={STATUS_LABEL[x.tt].label} mau={MAU[x.tt]} han={khoangNgay(x.tu, x.den, t('didong:ct.khong_han'))} branchCodes={x.branchCodes}
      them={[[t('didong:ct.han_muc_ngan'), chuHanMuc(t, hm)], [t('didong:ct.phien_ban'), x.duyetLuc ? t('didong:ct.ban_duyet', { ban: x.ban, ngay: date(x.duyetLuc) }) : String(x.ban)]]} />
  );
}

/** Hạn mức thành chữ; không đặt thì rỗng. */
const chuHanMuc = (t: ReturnType<typeof useChuDiDong>, hm: { sl: string; ns: string }) => [hm.sl && t('didong:ct.sl_n', { n: hm.sl }), hm.ns && t('didong:ct.ngan_sach_n', { n: money(Number(hm.ns)) })].filter(Boolean).join(' · ');

/** Bản nháp / chờ duyệt / bị từ chối. */
export function CtkmXemNhap() {
  const t = useChuDiDong();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { can, user } = useAuth();
  const { id = '' } = useParams<{ id: string }>();
  const [tham] = useSearchParams();
  const cauLoi = useCauLoi();
  const tenCua = useTenChiNhanh();
  const [tuChoi, setTuChoi] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['dd-km', 'mot', id], queryFn: () => api.get<BanNhap>(`${M_KM}/${id}`) });
  const d = q.data;
  const lamMoi = () => void qc.invalidateQueries({ queryKey: ['dd-km'] });
  const duyet = useMutation({
    mutationFn: () => duyetPhatHanh(api, d!),
    onSettled: lamMoi,
    onSuccess: (ban) => nav(`${GOC_KM}${d!.effectiveFrom > today() ? '?tt=sap&' : '?'}ok=${encodeURIComponent(t('didong:ct.da_phat_hanh', { ma: d!.key, ban }))}`, { replace: true }),
  });
  const boQua = useMutation({
    mutationFn: (reason: string) => api.post(`${M_KM}/${id}/reject`, { reason }),
    onSettled: lamMoi,
    onSuccess: () => nav(`${GOC_KM}?tt=cho&ok=${encodeURIComponent(t('didong:ct.da_tu_choi', { ma: d!.key }))}`, { replace: true }),
  });
  const f = d && tuNhap(d, today());
  const ve = `${GOC_KM}?tt=${d ? nhomNhap(d) : 'nhap'}`;
  if (!d || !f) return <ManCho tieuDe={d?.key ?? t('didong:ct.tieu_de')} ve={ve} loi={q.isError ? cauLoi(q.error) : d ? t('didong:ct.xem_may_tinh') : undefined} />;
  const cho = d.status === 'pending';
  const quyenDuyet = quyenCua('pos.khuyen-mai', 'approve');
  const duocDuyet = !!quyenDuyet && can(quyenDuyet) && (cho || d.status === 'approved');
  const dang = duyet.isPending || boQua.isPending ? t('didong:chung.dang_ghi') : undefined;
  const noi = !d.branchCodes.length ? t('didong:ct.moi_cua_hang_thuong') : d.branchCodes.length === 1 ? tenCua(d.branchCodes[0]!) : t('didong:ct.n_cua_hang', { n: d.branchCodes.length });
  const ngayGui = date(d.updatedAt);
  return (
    <>
      <Xem f={f} ve={ve} chip={t(`didong:ct.tt_${d.status}`)} mau={MAU[d.status]} han={khoangNgay(f.dateOn ? f.validFrom : d.effectiveFrom, f.dateOn ? f.validTo : '', t('didong:ct.khong_han'))} branchCodes={d.branchCodes}
        bao={tham.get('ok') ?? undefined} loi={duyet.isError ? cauLoi(duyet.error) : undefined}
        them={[[t('didong:ct.han_muc_ngan'), chuHanMuc(t, docHanMuc(d.quota?.limits, f.type))], [t('didong:dc.nguoi_lap'), cho ? t('didong:ct.nguoi_gui', { ten: d.createdByName, ngay: ngayGui }) : d.createdByName], [t('didong:ct.ly_do_tu_choi'), d.status === 'rejected' ? d.rejectReason : '']]}
        chan={duocDuyet ? (
          <footer className="dd-chan">
            <span className="dd-mo">{t('didong:ct.duyet_la_phat_hanh', { noi })}</span>
            <div className="dd-chan-ngang dd-chan-duyet">
              {d.createdBy !== `user:${user?.id}` && <button type="button" className="dd-nut dd-nut-do" disabled={!!dang} title={dang} onClick={() => setTuChoi('')}>{t('didong:ct.tu_choi')}</button>}
              <button type="button" className="dd-nut" disabled={!!dang} title={dang} onClick={() => duyet.mutate()}>{t('didong:ct.duyet_phat_hanh')}</button>
            </div>
          </footer>
        ) : suaDuocNhap(d) && can('settings:write') && <footer className="dd-chan"><Link className="dd-nut" to={`${GOC_KM}/nhap/${d.id}/sua`}>{t('didong:chung.sua_tiep')}</Link></footer>} />
      {tuChoi !== null && (
        <TamDuoi nhan={t('didong:ct.tu_choi_tieu_de', { ma: d.key })}>
          <h2>{t('didong:ct.tu_choi_tieu_de', { ma: d.key })}</h2>
          <label className="dd-o"><span>{t('didong:ct.ly_do_tu_choi')} <span className="dd-sao">*</span></span><textarea rows={3} maxLength={500} autoFocus value={tuChoi} onChange={(e) => setTuChoi(e.target.value)} /></label>
          {boQua.isError && <div className="dd-bao dd-bao-loi" role="alert">{cauLoi(boQua.error)}</div>}
          <div className="dd-chan-ngang">
            <button type="button" className="dd-nut dd-nut-phu" onClick={() => setTuChoi(null)}>{t('didong:gb.huy')}</button>
            <button type="button" className="dd-nut dd-nut-do" disabled={!tuChoi.trim() || !!dang} title={dang ?? (tuChoi.trim() ? undefined : t('didong:ct.can_ly_do'))} onClick={() => boQua.mutate(tuChoi.trim())}>{t('didong:ct.tu_choi')}</button>
          </div>
        </TamDuoi>
      )}
    </>
  );
}

function Xem({ f, ve, chip, mau, han, branchCodes, them, chan, bao, loi }: { bao?: string; loi?: string; f: OldForm; ve: string; chip: string; mau?: string; han: string; branchCodes: string[]; them: [string, ReactNode][]; chan?: ReactNode }) {
  const t = useChuDiDong();
  const tenCua = useTenChiNhanh();
  const loaiDon = [f.retail && 'ban_le', f.wholesale && 'ban_buon', f.so && 'don_dat'].filter(Boolean).map((k) => t(`didong:ct.${k}_ngan`)).join(', ');
  const kenh = f.channelMode === 'pick' ? f.channels.join(', ') : t(`didong:ct.xem_kenh_${f.channelMode}`);
  const khach = f.type === 'voucher' ? f.vcPerCustomer : f.perCustomer;
  const coSo = (v: string) => (num(v) ?? 0) > 0;
  return (
    <div className="dd-trang">
      <DauMan tieuDe={f.key} ve={ve} phai={<span className={`dd-nhan-tt ${mau ?? ''}`}>{chip}</span>} />
      <main className="dd-than">
        {bao && <div className="dd-bao dd-bao-tot" role="status">{bao}</div>}
        {loi && <div className="dd-bao dd-bao-loi" role="alert">{loi}</div>}
        <section className="dd-khoi dd-km-ten">
          <b>{f.name || f.key}</b>
          <span>{t(`didong:ct.loai_${f.type}`)} · {t(f.allowStack ? 'didong:ct.co_dong_thoi' : 'didong:ct.khong_dong_thoi')}</span>
          {f.description && <span>{f.description}</span>}
        </section>
        <section className="dd-khoi">
          <BangTin dong={[
            [t('didong:ct.buoc_2'), `${han} · ${f.timeOn ? `${f.timeFrom} – ${f.timeTo}` : t('didong:ct.ca_ngay').toLowerCase()}`],
            [t('didong:ct.ngay_ap'), f.weekdaysOn ? [...f.weekdays].sort().map((d) => t(`didong:ct.thu_${d}`)).join(', ') : 'T2 – CN'],
            [t('didong:ct.don_ap'), `${loaiDon} · ${kenh}`],
            [t('didong:ct.don_toi_thieu_ngan'), f.type !== 'order_gift' && coSo(f.minOrderTotal) ? tienO(f.minOrderTotal) : ''],
            [t('didong:ct.cua_hang'), branchCodes.length ? branchCodes.map((c) => (tenCua(c) === c ? c : `${c} ${tenCua(c)}`)).join(', ') : t('didong:ct.moi_cua_hang')],
            [t('didong:ct.hang_the'), f.memberLevels],
            [t('didong:ct.moi_khach_ngan'), coSo(khach) ? t('didong:ct.n_luot', { n: khach }) : ''],
            [t('didong:ct.so_don_ngan'), coSo(f.maxUsage) ? f.maxUsage : ''],
            ...them,
          ]} />
        </section>
        <h2 className="dd-muc">{t('didong:ct.buoc_4')}</h2>
        <CachTinh f={f} />
      </main>
      {chan}
    </div>
  );
}

/** Cách tính theo loại: nhóm dòng "tên, mã · điều kiện — số". */
function CachTinh({ f }: { f: OldForm }) {
  const t = useChuDiDong();
  const ten = useTenHang(maTrongForm(f));
  const dvt = (r: DongBang) => r.unitName || ten.get(r.sku)?.unit || '';
  const vat = (r: DongBang) => t(r.xuatVat === false ? 'didong:ct.khong_vat' : 'didong:ct.co_vat');
  const so: Record<OldType, (r: DongBang) => string> = {
    ck: (r) => (r.pct && num(r.pct) ? `−${r.pct}%` : `−${tienO(r.amount)}`), fixed: (r) => tienO(r.price), batch: (r) => tienO(r.price),
    bxgy: (r) => `${r.qty} ${dvt(r)}`, order_gift: (r) => `${r.qty} ${dvt(r)}`, voucher: () => '', pool: () => '', lowest: () => '', combo_fixed: () => '',
  };
  const phu = (r: DongBang, qua: boolean) => [
    r.sku, r.fromQty && num(r.fromQty) !== 1 && t('didong:ct.tu_n', { n: r.fromQty, dvt: dvt(r) }), chuHsd(r),
    r.maxDiscount && num(r.maxDiscount) ? t('didong:ct.toi_da_n', { n: tienO(r.maxDiscount) }) : '', qua || r.xuatVat === false ? vat(r) : '',
  ].filter(Boolean).join(' · ');
  const nhom = (cho: Cho, nhan: string) => {
    const ds = dongBang(f, cho);
    return ds.length > 0 && (
      <div key={`${cho.b}-${cho.c ?? 0}`} className="dd-cach-tinh">
        <span className={cho.b === 'qua' ? 'dd-xanh' : undefined}>{nhan}</span>
        {ds.map(({ r, i }) => <div key={i}><span className="dd-ten"><span>{ten.get(r.sku)?.name ?? r.sku}</span><span>{phu(r, cho.b === 'qua')}</span></span><b>{so[f.type](r)}</b></div>)}
      </div>
    );
  };
  const cap = (nhan: string, gia: string) => <div className="dd-tong-dong"><span>{nhan}</span><b>{gia}</b></div>;
  /** Mức giảm của combo bộ sản phẩm: % hoặc đ mỗi sản phẩm (NT-BH-143). */
  const giam = (x: { pct: string; amount?: string }) => (x.pct.trim() && num(x.pct) ? `−${x.pct}%` : t('didong:ct.giam_moi_sp', { n: tienO(x.amount) }));
  return (
    <section className="dd-khoi">
      {f.scopeMode === 'group' && cap(t('didong:ct.nhom_hang'), f.groupCodes.join(', '))}
      {f.type === 'bxgy' && [0, ...f.moreCombos.map((_, i) => i + 1)].map((c) => {
        const dau = f.moreCombos.length ? `${t('didong:ct.combo_so', { n: c + 1 })} · ` : '';
        return [nhom({ b: 'mua', c }, dau + t('didong:ct.bang_bxgy_mua')), nhom({ b: 'qua', c }, dau + t('didong:ct.bang_bxgy_qua'))];
      })}
      {(f.type === 'ck' || f.type === 'fixed' || f.type === 'batch') && nhom({ b: 'mua' }, t(`didong:ct.bang_${f.type}_mua`))}
      {f.type === 'order_gift' && <>{cap(t('didong:ct.don_toi_thieu'), tienO(f.minOrderTotal))}{chuHsd(f.orderHsd) && cap(t('didong:ct.hang_tinh_don'), chuHsd(f.orderHsd))}{nhom({ b: 'qua' }, t('didong:ct.bang_order_gift_qua'))}</>}
      {f.type === 'voucher' && (
        <>
          {cap(t('didong:ct.vc_ma_ngan'), f.vcCodes)}
          {cap(t('didong:ct.vc_gia_tri'), f.vcType === 'percent' ? `${f.vcValue}%` : tienO(f.vcValue))}
          {num(f.vcMax) ? cap(t('didong:ct.toi_da'), tienO(f.vcMax)) : null}
          {num(f.vcMinOrder) ? cap(t('didong:ct.don_toi_thieu_ngan'), tienO(f.vcMinOrder)) : null}
        </>
      )}
      {f.type === 'pool' && (
        <>
          {f.poolOnly !== 'combo' && f.poolTiers.filter((x) => x.minQty.trim()).map((x, i) => <div key={`sl-${i}`}>{cap(t('didong:ct.tu_n', { n: x.minQty, dvt: '' }).trim(), giam(x))}</div>)}
          {f.poolOnly !== 'qty' && f.poolComboTiers.filter((x) => x.minDistinct.trim() && (x.pct.trim() || (x.amount ?? '').trim())).map((x, i) => <div key={`cb-${i}`}>{cap(t('didong:ct.pool_du', { n: x.minDistinct }), giam(x))}</div>)}
          {nhom({ b: 'mua' }, t('didong:ct.bang_pool_mua'))}
        </>
      )}
      {f.type === 'combo_fixed' && f.bundles.filter((b) => b.rows.some((r) => r.sku.trim())).map((b, k) => (
        <div key={`bo-${k}`} className="dd-cach-tinh">
          <span>{[b.code, b.name, num(b.maxTimes) ? t('didong:ct.combo_toi_da', { n: b.maxTimes }) : ''].filter(Boolean).join(' · ')}</span>
          <div><span className="dd-ten"><span>{t('didong:ct.combo_dong', {
            hang: b.rows.filter((r) => r.sku.trim()).map((r) => `${r.qty || 1}${r.unitName ? ` ${r.unitName}` : ''} × ${ten.get(r.sku.trim())?.name ?? r.sku.trim()}`).join(' + '),
            gia: money(num(b.price) || 0),
          })}</span></span></div>
        </div>
      ))}
      {f.type === 'lowest' && <>{cap(t('didong:ct.low_mua'), f.lowRequired)}{cap(t('didong:ct.low_tang'), f.lowGift)}{nhom({ b: 'mua' }, t('didong:ct.bang_lowest_mua'))}</>}
    </section>
  );
}
