// [2026-12-24 11:32 AM kiennt] NT-HT-007 — GĐ3: CTKM trên điện thoại /m/ctkm — chương trình của shop + tạo mới 4 bước (8 loại BH18), ghi nháp / gửi duyệt / duyệt và phát hành (đóng góp)
// [2026-12-24 05:12 PM kiennt] NT-HT-007 — form một màn cuộn thay 4 bước, ô tìm / quét trên từng bảng, hạn mức số lượng và ngân sách (đóng góp)
// [2026-12-24 02:52 PM kiennt] NT-HT-007 — form 4 bước đúng bản vẽ (đủ hạng thẻ, thông tin khách, hạch toán, ưu tiên / trần, kênh, nhóm hàng, ĐVT, lọc lô, Xuất VAT, nhiều combo, nhiều mức), sửa tiếp bản nháp (đóng góp)
/**
 * ============================================================================================================================
 * CTKM — TẠO MỚI / SỬA NHÁP (/m/ctkm/moi, /m/ctkm/nhap/:id/sua)
 * ----------------------------------------------------------------------------------------------------------------------------
 * Cùng form 8 loại của BH18 (old-types) trên MỘT màn cuộn: loại, chung → thời gian → đơn thoả mãn → đối tượng → hạch toán → ưu tiên,
 * hạn mức → dòng mở bảng cách tính (màn riêng, "Xong" thì quay lại). Ghi nháp / Gửi duyệt luôn ở chân màn; còn thiếu thì cuộn tới
 * phần thiếu và báo ngay tại đó. Gửi duyệt xong mở chi tiết bản chờ duyệt, người có quyền duyệt và phát hành ở đó.
 * Ghi cần settings:write như BH18.
 * ============================================================================================================================
 */
// [2026-12-29 10:31 PM Nguyễn Văn Thủy] O-NGAY — ô gốc ngày / giờ → NgayInput / GioInput (dd/mm/yyyy, 24 giờ) theo rào o-ngay-goc (đóng góp)
import { GioInput, NgayInput } from '@/components/NgayInput';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { num, today } from '@/lib/format';
import { useMyBranches } from '@/components/ChiNhanhLamViec';
import { HSD_MODES, KHACH_FIELDS, KHACH_FIELD_LABEL, MSG_XUAT_VAT_KHONG_QUYEN, XUAT_VAT_PERMISSION, type HsdCols, type HsdMode } from '../../../../../modules/pos/web/screens/khuyen-mai/old-types';
import { list } from '../../../../../modules/pos/web/screens/khuyen-mai/model';
import { useChuDiDong } from './khung';
import { DauMan, ManCho, TamDuoi, laKhongQuyen, useCauLoi, useTenChiNhanh, useTenCn } from './KhungMan';
import { HinhVe } from './HinhVe';
import { TimHang } from './TimHang';
import { HoiRoiMan, useRoiMan } from './roiMan';
import { GOC_KM, M_KM, THU, tienO, useTenHang } from './CtkmDanhSach';
import { OLD_TYPES, bangCua, boDong, docHanMuc, dongBang, emptyOld, ghepHanMuc, loiBuoc, maTrongForm, nextPolicyCode, suaDong, suaDuocNhap, thanCtkm, themMaBang, tuNhap, type BanNhap, type Buoc, type Cho, type DongBang, type HanMuc, type OldForm, type OldType } from './ctkm';

const BUOC: Buoc[] = [1, 2, 3, 5, 4];
/** Thứ tự ô loại trên bản vẽ. */
const LOAI: OldType[] = ['ck', 'bxgy', 'fixed', 'batch', 'voucher', 'pool', 'order_gift', 'lowest'];
const TOI_DA_COMBO = 19;
type DatForm = (p: Partial<OldForm>) => void;

export function CtkmMoi() {
  const { cn } = useTenCn();
  return <FormCtkm dau={{ ...emptyOld('ck', today()), branchCodes: cn ? [cn] : [] }} />;
}

/** Sửa tiếp bản nháp / bản bị từ chối. */
export function CtkmSua() {
  const t = useChuDiDong();
  const { id = '' } = useParams<{ id: string }>();
  const cauLoi = useCauLoi();
  // gcTime 0: luôn mở bản mới nhất, không lấy bản cũ còn trong bộ đệm để sửa
  const q = useQuery({ queryKey: ['dd-km', 'sua', id], gcTime: 0, staleTime: Infinity, refetchOnWindowFocus: false, queryFn: () => api.get<BanNhap>(`${M_KM}/${id}`) });
  const f = q.data && suaDuocNhap(q.data) ? tuNhap(q.data, today()) : null;
  // NT-BH-144: Combo giá cố định (nhiều bộ, nhiều dòng) chỉ xem trên điện thoại — sửa ở máy tính.
  if (!q.data || !f || f.type === 'combo_fixed') return <ManCho tieuDe={q.data?.key ?? t('didong:ct.tieu_de')} ve={`${GOC_KM}/nhap/${id}`} loi={q.isError ? cauLoi(q.error) : q.data ? t(f?.type === 'combo_fixed' ? 'didong:ct.combo_sua_may_tinh' : 'didong:ct.xem_may_tinh') : undefined} />;
  return <FormCtkm key={id} dau={f} idNhap={id} limits={q.data.quota?.limits} />;
}

function FormCtkm({ dau, idNhap, limits }: { dau: OldForm; idNhap?: string; limits?: Parameters<typeof ghepHanMuc>[0] }) {
  const t = useChuDiDong();
  const qc = useQueryClient();
  const { can } = useAuth();
  const cauLoi = useCauLoi();
  const nay = today();
  const [f, setF] = useState<OldForm>(dau);
  const [hm, setHm] = useState<HanMuc>(() => docHanMuc(limits, dau.type));
  const [moTinh, setMoTinh] = useState(false);
  const [soat, setSoat] = useState(false);
  const [id, setId] = useState<string | null>(idNhap ?? null);
  const set: DatForm = (p) => setF((x) => ({ ...x, ...p }));
  // Mã gợi ý TGS_<MMYY>_<NN>: từ bản nháp + chương trình đang có (như nút Thêm của BH18); người dùng vẫn sửa được.
  const qMa = useQuery({
    queryKey: ['dd-km', 'ma', nay], staleTime: 60_000, enabled: !idNhap,
    queryFn: async () => {
      // nuot-loi: không đọc được danh sách thì mã gợi ý có thể trùng, máy chủ báo khi ghi
      const [nhap, cs] = await Promise.all([api.get<BanNhap[]>(M_KM, { q: 'TGS_' }).catch(() => [] as BanNhap[]), api.get<{ items: { policyKey: string }[] }>('/api/v1/policy-registry').catch(() => ({ items: [] }))]);
      return nextPolicyCode([...nhap.map((d) => d.key), ...cs.items.map((p) => p.policyKey)], nay);
    },
  });
  const [goMa, setGoMa] = useState(!!idNhap);
  const key = goMa ? f.key : qMa.data ?? '';
  const fx: OldForm = { ...f, key };
  const loi = loiBuoc(fx, hm);
  const duocGhi = can('settings:write');
  const anh = JSON.stringify([f, hm]);
  const [dauTien] = useState(anh);
  const roi = useRoiMan(anh !== dauTien, idNhap ? `${GOC_KM}/nhap/${idNhap}` : GOC_KM);

  const ghi = useMutation({
    mutationFn: async (viec: 'nhap' | 'gui') => {
      // đổi sang loại khác thì mức số lượng của loại cũ không còn nghĩa, chỉ giữ ngân sách đang gõ
      const than = thanCtkm(fx, viec === 'gui', ghepHanMuc(fx.type === dau.type ? limits : undefined, fx.type, hm));
      const r = id ? await api.put<{ draft: BanNhap }>(`${M_KM}/${id}`, than) : await api.post<{ draft: BanNhap }>(M_KM, than);
      // đã có bản nháp thì mã không đổi được nữa
      setId(r.draft.id); setF((x) => ({ ...x, key })); setGoMa(true);
      return { viec, draft: r.draft };
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: ['dd-km'] }),
    onSuccess: ({ viec, draft }) => {
      const ok = encodeURIComponent(t(viec === 'gui' ? 'didong:ct.da_gui' : 'didong:ct.da_ghi', { ma: key }));
      roi.di(viec === 'gui' ? `${GOC_KM}/nhap/${draft.id}?ok=${ok}` : `${GOC_KM}?tt=nhap&ok=${ok}`);
    },
    onError: () => { if (roi.dangHoi) roi.oLai(); },
  });

  // mỗi phần một mốc để cuộn tới chỗ còn thiếu; mở bảng cách tính rồi quay lại thì về đúng chỗ đang đứng
  const o1 = useRef<HTMLDivElement>(null), o2 = useRef<HTMLDivElement>(null), o3 = useRef<HTMLDivElement>(null), o4 = useRef<HTMLDivElement>(null), o5 = useRef<HTMLDivElement>(null);
  const moc: Record<Buoc, RefObject<HTMLDivElement>> = { 1: o1, 2: o2, 3: o3, 4: o4, 5: o5 };
  const toi = useRef<Buoc | number | null>(null);
  useEffect(() => {
    const x = toi.current;
    if (moTinh) { window.scrollTo(0, 0); return; }
    if (x === null) return;
    toi.current = null;
    if (x === 2) o2.current?.scrollIntoView({ block: 'start' }); else window.scrollTo(0, x);
  }, [moTinh]);
  const dongTinh = (ve?: 2) => { if (ve) toi.current = ve; setMoTinh(false); };
  const moBang = () => { toi.current = Math.max(3, window.scrollY); setMoTinh(true); };
  const bamGhi = (viec: 'nhap' | 'gui') => {
    const sai = BUOC.find((b) => loi[b].length);
    if (sai) { setSoat(true); moc[sai].current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); } else ghi.mutate(viec);
  };
  const chanGhi = !duocGhi ? t('didong:ct.khong_quyen_ghi') : ghi.isPending ? t('didong:chung.dang_ghi') : undefined;
  const bao = (b: Buoc) => soat && loi[b].length > 0 && <div className="dd-bao dd-bao-loi" role="alert"><ul>{loi[b].map((x) => <li key={x}>{b < 4 || x === 'moi_khach' || x === 'han_muc' ? t(`didong:ct.loi_${x}`) : x}</li>)}</ul></div>;
  const daKhai = tomTatTinh(t, fx);

  const hoiRoi = <HoiRoiMan roi={roi} dangGhi={ghi.isPending} nhap={{ khoa: !duocGhi ? t('didong:ct.khong_quyen_ghi') : !ghi.isPending && BUOC.some((b) => loi[b].length) ? t('didong:roi.con_thieu') : undefined, luu: () => ghi.mutate('nhap') }} />;

  if (moTinh) return (
    <div className="dd-trang">
      <DauMan tieuDe={t(`didong:ct.b4_${f.type}`)} phu={`${t(`didong:ct.loai_${f.type}`)} · ${id ? key : t('didong:ct.tt_draft')}`} onVe={() => dongTinh()} />
      <main className="dd-than"><BuocCachTinh f={fx} setF={setF} set={set} veBuoc2={() => dongTinh(2)} /></main>
      <footer className="dd-chan"><button type="button" className="dd-nut" onClick={() => dongTinh()}>{t('didong:nm.xong')}</button></footer>
      {hoiRoi}
    </div>
  );
  return (
    <div className="dd-trang">
      <DauMan tieuDe={t(idNhap ? 'didong:ct.sua_ten' : 'didong:ct.b1_ten')} phu={`${t('didong:ct.man_goc')} · ${id ? key : t('didong:ct.tt_draft')}`} onVe={roi.onVe} />
      <main className="dd-than dd-km-form">
        {!duocGhi && <div className="dd-bao dd-bao-loi">{t('didong:ct.khong_quyen_ghi')}</div>}
        <div ref={o1}>{bao(1)}<BuocLoai f={f} ma={key} khoaMa={!!id} set={set} onMa={(v) => { setGoMa(true); set({ key: v }); }} onLoai={(ty) => setF((x) => ({ ...x, type: ty }))} /></div>
        <div ref={o2}>{bao(2)}<BuocThoiGian f={f} set={set} /></div>
        <div ref={o3}>{bao(3)}<BuocDoiTuong f={f} set={set} /></div>
        <div ref={o5}>{bao(5)}<HachToanHanMuc f={f} set={set} hm={hm} setHm={setHm} /></div>
        <div ref={o4}>
          <button type="button" className="dd-the-hang dd-nm-mo dd-km-tinh" onClick={moBang}>
            <span className="dd-ten"><b>{t(f.type === 'ck' ? 'didong:ct.hang_muc_ck' : `didong:ct.b4_${f.type}`)}</b><span>{daKhai}{loi[4].length > 0 && <em>{daKhai ? ' · ' : ''}{daKhai ? loi[4][0] : t('didong:ct.chua_khai')}</em>}</span></span>
            <HinhVe k="toi" co={18} />
          </button>
        </div>
        {ghi.isError && <div className="dd-bao dd-bao-loi" role="alert">{laKhongQuyen(ghi.error) ? t('didong:chung.khong_quyen') : cauLoi(ghi.error)}{id ? ` · ${t('didong:ct.van_nhap')}` : ''}</div>}
      </main>
      <footer className="dd-chan">
        <div className="dd-chan-ngang">
          <button type="button" className="dd-nut dd-nut-phu" disabled={!!chanGhi} title={chanGhi} onClick={() => bamGhi('nhap')}>{t('didong:nm.ghi_nhap')}</button>
          <button type="button" className="dd-nut" disabled={!!chanGhi} title={chanGhi} onClick={() => bamGhi('gui')}>{t('didong:nm.gui_duyet')}</button>
        </div>
      </footer>
      {hoiRoi}
    </div>
  );
}

/** Phần đã khai của bảng cách tính, hiện ở dòng mở bảng. */
function tomTatTinh(t: ReturnType<typeof useChuDiDong>, f: OldForm): string {
  if (f.type === 'voucher') return f.vcCodes.trim();
  return bangCua(f.type).map((b) => ({ b, n: dongBang(f, { b }).length + (f.type === 'bxgy' ? f.moreCombos.reduce((a, _, i) => a + dongBang(f, { b, c: i + 1 }).length, 0) : 0) }))
    .filter((x) => x.n).map((x) => t(x.b === 'qua' ? 'didong:ct.n_qua' : 'didong:dc.so_dong', { n: x.n })).join(' · ');
}

const Sao = () => <span className="dd-sao">*</span>;

/** Ô số: dấu chấm gõ từ bàn phím số đổi sang phẩy (form BH18 coi chấm là phân nhóm nghìn). */
function OSo({ nhan, v, on, ph, aria }: { nhan?: string; v: string; on: (v: string) => void; ph?: string; aria?: string }) {
  const o = <input className="dd-phai" inputMode="decimal" value={v} placeholder={ph} aria-label={aria} onChange={(e) => on(e.target.value.replace('.', ','))} />;
  return nhan ? <label className="dd-o">{nhan}{o}</label> : o;
}
/** Ô tiền: tự chấm phân nhóm nghìn, chỉ nhận chữ số. */
function OTien({ nhan, v, on, ph, aria }: { nhan?: string; v: string; on: (v: string) => void; ph?: string; aria?: string }) {
  const so = v.replace(/\D/g, '');
  const hien = /,/.test(v) ? v : so && Number(so) ? num(Number(so)) : '';
  const o = <input className="dd-phai" inputMode="numeric" value={hien} placeholder={ph} aria-label={aria} onChange={(e) => on(e.target.value.replace(/\D/g, ''))} />;
  return nhan ? <label className="dd-o">{nhan}{o}</label> : o;
}
function Tich({ nhan, v, on, lop = '' }: { nhan: ReactNode; v: boolean; on: (v: boolean) => void; lop?: string }) {
  return <label className={`dd-chon-o ${lop}`}><input type="checkbox" checked={v} onChange={(e) => on(e.target.checked)} /><span>{nhan}</span></label>;
}

function BuocLoai({ f, ma, khoaMa, set, onMa, onLoai }: { f: OldForm; ma: string; khoaMa: boolean; set: DatForm; onMa: (v: string) => void; onLoai: (x: OldType) => void }) {
  const t = useChuDiDong();
  return (
    <>
      <fieldset className="dd-loai">
        <legend>{t('didong:ct.loai')} <Sao /></legend>
        <div className="dd-hai">
          {LOAI.map((x) => <button key={x} type="button" aria-pressed={f.type === x} title={OLD_TYPES.find((o) => o.id === x)?.hint} onClick={() => onLoai(x)}>{t(`didong:ct.loai_${x}`)}</button>)}
        </div>
      </fieldset>
      <div className="dd-hai-lech">
        <label className="dd-o dd-o-lon"><span>{t('didong:ct.ma')} <Sao /></span><input value={ma} maxLength={64} disabled={khoaMa} title={khoaMa ? t('didong:ct.khoa_ma') : undefined} autoCapitalize="characters" onChange={(e) => onMa(e.target.value)} /></label>
        <label className="dd-o dd-o-lon"><span>{t('didong:ct.ten')} <Sao /></span><input value={f.name} maxLength={200} onChange={(e) => set({ name: e.target.value })} /></label>
      </div>
      <label className="dd-o dd-o-lon">{t('didong:ct.mo_ta_ct')}<input value={f.description} maxLength={300} onChange={(e) => set({ description: e.target.value })} /></label>
      <Tich lop="dd-chon-the dd-mot-dong" nhan={t('didong:ct.ap_dong_thoi')} v={f.allowStack} on={(v) => set({ allowStack: v })} />
    </>
  );
}

function BuocThoiGian({ f, set }: { f: OldForm; set: DatForm }) {
  const t = useChuDiDong();
  const kenh = useQuery({ queryKey: ['dd-km', 'kenh'], staleTime: 300_000, enabled: f.channelMode === 'pick', queryFn: () => api.get<{ items: { code: string; name: string; active: boolean }[] }>('/api/v1/m/pos/channels') });
  const doi = <T,>(ds: T[], x: T) => (ds.includes(x) ? ds.filter((y) => y !== x) : [...ds, x]);
  return (
    <>
      <section className="dd-khoi dd-tg">
        <h2>{t('didong:ct.buoc_2')}</h2>
        <div>
          <Tich lop="dd-chon-dam" nhan={t('didong:ct.khoang_ngay')} v={f.dateOn} on={(v) => set({ dateOn: v })} />
          {f.dateOn && (
            <div className="dd-hai">
              <label className="dd-o">{t('didong:ct.tu_ngay')}<NgayInput value={f.validFrom} onChange={(e) => set({ validFrom: e.target.value })} /></label>
              <label className="dd-o">{t('didong:ct.den_ngay')}<NgayInput value={f.validTo} onChange={(e) => set({ validTo: e.target.value })} /></label>
            </div>
          )}
        </div>
        <div>
          <Tich lop="dd-chon-dam" nhan={t('didong:ct.khung_gio')} v={f.timeOn} on={(v) => set({ timeOn: v })} />
          {f.timeOn ? (
            <div className="dd-hai">
              <label className="dd-o">{t('didong:ct.tu_gio')}<GioInput value={f.timeFrom} onChange={(e) => set({ timeFrom: e.target.value })} /></label>
              <label className="dd-o">{t('didong:ct.den_gio')}<GioInput value={f.timeTo} onChange={(e) => set({ timeTo: e.target.value })} /></label>
            </div>
          ) : <span className="dd-ca-ngay">{t('didong:ct.ca_ngay')}</span>}
        </div>
        <div>
          <Tich lop="dd-chon-dam" nhan={t('didong:ct.ngay_tuan')} v={f.weekdaysOn} on={(v) => set({ weekdaysOn: v })} />
          {f.weekdaysOn && (
            <div className="dd-thu" role="group" aria-label={t('didong:ct.ngay_tuan')}>
              {THU.map((d) => <button key={d} type="button" aria-pressed={f.weekdays.includes(d)} onClick={() => set({ weekdays: doi(f.weekdays, d) })}>{t(`didong:ct.thu_${d}`)}</button>)}
            </div>
          )}
        </div>
      </section>
      <section className="dd-khoi">
        <h2>{t('didong:ct.don_thoa')}</h2>
        <div role="group" aria-label={t('didong:ct.loai_don')}>
          <Tich nhan={t('didong:ct.ban_le')} v={f.retail} on={(v) => set({ retail: v })} />
          <Tich nhan={t('didong:ct.ban_buon')} v={f.wholesale} on={(v) => set({ wholesale: v })} />
          <Tich nhan={t('didong:ct.don_dat')} v={f.so} on={(v) => set({ so: v })} />
        </div>
        <label className="dd-o">{t('didong:ct.kenh')}
          <select value={f.channelMode} onChange={(e) => set({ channelMode: e.target.value as OldForm['channelMode'] })}>
            {(['all', 'offline', 'online', 'pick'] as const).map((k) => <option key={k} value={k}>{t(`didong:ct.kenh_${k}`)}</option>)}
          </select>
        </label>
        {f.channelMode === 'pick' && (
          <div className="dd-chips">
            {(kenh.data?.items ?? []).filter((k) => k.active || f.channels.includes(k.code)).map((k) => (
              <button key={k.code} type="button" className={`dd-chip dd-chip-nut${f.channels.includes(k.code) ? '' : ' dd-chip-tat'}`} aria-pressed={f.channels.includes(k.code)} onClick={() => set({ channels: doi(f.channels, k.code) })}>{k.name}</button>
            ))}
          </div>
        )}
        <div className="dd-hai">
          <OTien nhan={t('didong:ct.don_toi_thieu')} v={f.minOrderTotal} on={(v) => set({ minOrderTotal: v })} ph="0" />
          <OSo nhan={t('didong:ct.so_don')} v={f.maxUsage === '0' ? '' : f.maxUsage} on={(v) => set({ maxUsage: v })} ph={t('didong:ct.khong_gioi_han')} />
        </div>
      </section>
    </>
  );
}

function BuocDoiTuong({ f, set }: { f: OldForm; set: DatForm }) {
  const t = useChuDiDong();
  const cua = useMyBranches();
  const { cn } = useTenCn();
  const ten = useTenChiNhanh();
  const [chon, setChon] = useState(false);
  const hang = useQuery({ queryKey: ['dd-km', 'hang-the'], retry: false, staleTime: 300_000, queryFn: () => api.get<{ tiers?: { key: string; name: string }[]; content?: { tiers?: { key: string; name: string }[] } }>('/api/v1/m/loyalty/program') });
  const dsHang = hang.data?.tiers ?? hang.data?.content?.tiers ?? [];
  const nhan = (c: string) => (ten(c) === c ? c : `${c} ${ten(c)}`);
  const doiKhach = (k: OldForm['khachFields'][number], v: boolean) => set({ khachFields: v ? [...f.khachFields, k] : f.khachFields.filter((x) => x !== k) });
  return (
    <>
      <section className="dd-khoi">
        <h2>{t('didong:ct.doi_tuong')}</h2>
        <div className="dd-o">{t('didong:ct.chi_nhanh')}
          <button type="button" className="dd-o-cn" onClick={() => setChon(true)}>
            {f.branchCodes.map((c) => <span key={c} className="dd-chip">{nhan(c)}</span>)}
            <span>{t('didong:ct.them_cn')}</span>
          </button>
          <span>{t('didong:ct.trong_la_moi')}</span>
        </div>
        <label className="dd-o">{t('didong:ct.hang_the')}
          <select value={f.memberLevels} onChange={(e) => set({ memberLevels: e.target.value })}>
            <option value="">{t('didong:ct.moi_hang')}</option>
            {dsHang.map((h) => <option key={h.key} value={h.key}>{h.name || h.key}</option>)}
            {f.memberLevels && !dsHang.some((h) => h.key === f.memberLevels) && <option value={f.memberLevels}>{list(f.memberLevels).map((k) => dsHang.find((h) => h.key === k)?.name ?? k).join(', ')}</option>}
          </select>
        </label>
        <Tich nhan={t('didong:ct.khach_bat_buoc')} v={f.khachOn} on={(v) => set({ khachOn: v, ...(v && !f.khachFields.length ? { khachFields: ['phone'] } : {}) })} />
        {f.khachOn && <div className="dd-hai">{KHACH_FIELDS.map((k) => <Tich key={k} nhan={KHACH_FIELD_LABEL[k]} v={f.khachFields.includes(k)} on={(v) => doiKhach(k, v)} />)}</div>}
      </section>
      {chon && (
        <TamDuoi nhan={t('didong:ct.chi_nhanh')}>
          <h2>{t('didong:ct.chi_nhanh')}</h2>
          <div className="dd-tam-ds">
            {[...new Set([...(cua ?? [cn]), ...f.branchCodes])].map((c) => <Tich key={c} nhan={nhan(c)} v={f.branchCodes.includes(c)} on={(v) => set({ branchCodes: v ? [...f.branchCodes, c] : f.branchCodes.filter((x) => x !== c) })} />)}
          </div>
          <span className="dd-mo">{t('didong:ct.trong_la_moi')}</span>
          <button type="button" className="dd-nut" onClick={() => setChon(false)}>{t('didong:nm.xong')}</button>
        </TamDuoi>
      )}
    </>
  );
}

function HachToanHanMuc({ f, set, hm, setHm }: { f: OldForm; set: DatForm; hm: HanMuc; setHm: (x: HanMuc) => void }) {
  const t = useChuDiDong();
  return (
    <>
      <section className="dd-khoi">
        <div className="dd-muc-hang"><h2>{t('didong:ct.hach_toan')}</h2><Tich lop="dd-chon-vat" nhan={t('didong:ct.hach_toan_tay')} v={f.tkOn} on={(v) => set({ tkOn: v })} /></div>
        <div className={f.tkOn ? 'dd-hai' : 'dd-hai dd-tat'}>
          {([['tkDiscount', 'tk_giam'], ['tkGiftCogs', 'tk_qua']] as const).map(([k, chu]) => (
            <label key={k} className="dd-o">{t(`didong:ct.${chu}`)}<input inputMode="numeric" value={f.tkOn ? f[k] : ''} disabled={!f.tkOn} title={f.tkOn ? undefined : t('didong:ct.tk_tip')} placeholder={t('didong:ct.theo_cau_hinh')} onChange={(e) => set({ [k]: e.target.value })} /></label>
          ))}
        </div>
      </section>
      <section className="dd-gap">
        <details>
          <summary><span className="dd-km-gap">{t('didong:ct.nang_cao')}</span><span className="dd-mo">{f.legalCapPct.trim() ? t('didong:ct.tran_n', { n: f.legalCapPct }) : t('didong:ct.khong_gioi_han')}</span></summary>
          <div>
            <div className="dd-ba-cot">
              <OSo nhan={t('didong:ct.uu_tien')} v={f.priority ? String(f.priority) : ''} on={(v) => set({ priority: Number(v.replace(/\D/g, '')) || 0 })} ph="0" />
              <OSo nhan={t('didong:ct.tran')} v={f.legalCapPct} on={(v) => set({ legalCapPct: v })} ph={t('didong:ct.khong_gioi_han')} />
              {f.type !== 'voucher' && <OSo nhan={t('didong:ct.moi_khach')} v={f.perCustomer} on={(v) => set({ perCustomer: v })} ph={t('didong:ct.khong_gioi_han')} />}
            </div>
          </div>
        </details>
        <details>
          <summary><span className="dd-km-gap">{t('didong:ct.han_muc')}</span><span className="dd-mo">{hm.sl || hm.ns ? [hm.sl, hm.ns && tienO(hm.ns)].filter(Boolean).join(' · ') : t('didong:ct.khong_bat_buoc')}</span></summary>
          <div>
            <div className="dd-hai">
              <OSo nhan={t(f.type === 'bxgy' || f.type === 'order_gift' || f.type === 'lowest' ? 'didong:ct.sl_qua_toi_da' : 'didong:ct.sl_toi_da')} v={hm.sl} on={(v) => setHm({ ...hm, sl: v })} />
              <OTien nhan={t('didong:ct.ngan_sach')} v={hm.ns} on={(v) => setHm({ ...hm, ns: v })} />
            </div>
          </div>
        </details>
      </section>
    </>
  );
}

type Dvt = { unit: string; ratio: number };

function BuocCachTinh({ f, setF, set, veBuoc2 }: { f: OldForm; setF: (g: (x: OldForm) => OldForm) => void; set: DatForm; veBuoc2: () => void }) {
  const t = useChuDiDong();
  const { can } = useAuth();
  const cauLoi = useCauLoi();
  const [moQua, setMoQua] = useState<string | null>(null);
  const [moLoc, setMoLoc] = useState<string | null>(null);
  const [bao, setBao] = useState('');
  // tra mã xong mới thêm dòng: kiểm trùng trên form mới nhất, không phải form lúc bấm quét
  const moiNhat = useRef(f);
  moiNhat.current = f;
  const skus = maTrongForm(f);
  const ten = useTenHang(skus);
  const dv = useQuery({ queryKey: ['dd-km', 'dvt', skus.join(',')], enabled: skus.length > 0, staleTime: 60_000, placeholderData: (x: Record<string, Dvt[]> | undefined) => x, queryFn: () => api.get<Record<string, Dvt[]>>('/api/v1/purchase/units', { skus: skus.join(',') }) });
  const nhomQ = useQuery({ queryKey: ['dd-km', 'nhom'], enabled: f.scopeMode === 'group', staleTime: 300_000, queryFn: () => api.get<{ code: string; name: string; isActive: boolean }[]>('/api/v1/item-classes/group') });
  const duocVat = can(XUAT_VAT_PERMISSION);

  const them = async (cho: Cho, x: string) => {
    setBao('');
    const sku = x.trim();
    if (!sku) return;
    try {
      const p = await api.get<{ sku: string; name: string }>(`/api/v1/catalog/products/${encodeURIComponent(sku)}`);
      if (themMaBang(moiNhat.current, cho, p.sku).trung) setBao(t('didong:ct.da_co_ma', { ma: p.sku }));
      else setF((g) => themMaBang(g, cho, p.sku).f);
    } catch (e) {
      setBao(e instanceof ApiError && e.status === 404 ? t('didong:nm.khong_co_ma', { ma: sku }) : cauLoi(e));
    }
  };

  const chonDvt = (r: DongBang, doi: (p: Partial<DongBang>) => void) => {
    const us = dv.data?.[r.sku.trim()] ?? [];
    const goc = us.find((u) => u.ratio === 1)?.unit ?? ten.get(r.sku.trim())?.unit ?? '';
    const val = r.unitName && r.unitRatio && r.unitRatio !== '1' ? `${r.unitName}|${r.unitRatio}` : '';
    return (
      <select value={val} aria-label={t('didong:ct.dvt')} onChange={(e) => { const [n = '', k = ''] = e.target.value.split('|'); doi({ unitName: n, unitRatio: k }); }}>
        <option value="">{goc || t('didong:ct.dvt_nho')}</option>
        {us.filter((u) => u.ratio !== 1).map((u) => <option key={u.unit} value={`${u.unit}|${u.ratio}`}>{u.unit} (×{u.ratio})</option>)}
        {val && !us.some((u) => `${u.unit}|${u.ratio}` === val) && <option value={val}>{r.unitName} (×{r.unitRatio})</option>}
      </select>
    );
  };
  const vat = (r: DongBang, doi: (p: Partial<DongBang>) => void) => (
    <label className="dd-chon-o dd-chon-vat"><input type="checkbox" checked={r.xuatVat !== false} disabled={!duocVat} title={duocVat ? undefined : MSG_XUAT_VAT_KHONG_QUYEN} onChange={(e) => doi({ xuatVat: e.target.checked })} /><span>{t('didong:ct.xuat_vat')}</span></label>
  );
  const dau = (r: DongBang, bo: () => void) => (
    <div className="dd-km-dau"><span className="dd-ten"><b>{ten.get(r.sku)?.name ?? r.sku}</b><span>{r.sku}</span></span><button type="button" className="dd-bo" aria-label={t('didong:ct.bo_dong', { ma: r.sku })} title={t('didong:ct.bo_dong', { ma: r.sku })} onClick={bo}>×</button></div>
  );

  /** Một thẻ dòng theo loại. */
  const the = (cho: Cho, r: DongBang, i: number) => {
    const doi = (p: Partial<DongBang>) => setF((g) => suaDong(g, cho, i, p));
    const bo = () => setF((g) => boDong(g, cho, i));
    const o = `${cho.b}-${cho.c ?? 0}-${i}`;
    const dvt = <label className="dd-o">{t('didong:ct.dvt')}{chonDvt(r, doi)}</label>;
    const tuSl = <OSo nhan={t('didong:ct.tu_sl')} v={r.fromQty ?? ''} on={(v) => doi({ fromQty: v })} />;
    let than: ReactNode;
    if (cho.b === 'qua') than = <div className="dd-km-qua"><OSo nhan={t('didong:ct.sl_tang')} v={r.qty ?? ''} on={(v) => doi({ qty: v })} />{dvt}{vat(r, doi)}</div>;
    else if (f.type === 'bxgy') {
      const n = Number((r.qty ?? '').replace(',', '.')) || 0;
      than = (
        <>
          <div className="dd-km-so">
            <div className="dd-buoc-so">
              <button type="button" aria-label={t('didong:nm.bot')} onClick={() => doi({ qty: String(Math.max(1, n - 1)).replace('.', ',') })}>−</button>
              <OSo aria={t('didong:ct.so_luong')} v={r.qty ?? ''} on={(v) => doi({ qty: v })} />
              <button type="button" aria-label={t('didong:nm.them_1')} onClick={() => doi({ qty: String(n + 1).replace('.', ',') })}>+</button>
            </div>
            <div className="dd-o">{chonDvt(r, doi)}</div>
            {!r.hsdMode && moLoc !== o && <button type="button" className="dd-nut-loc" onClick={() => setMoLoc(o)}>{t('didong:ct.loc_hsd')}</button>}
          </div>
          {(r.hsdMode || moLoc === o) && <LocHsd r={r} on={doi} />}
          {r.xuatVat === false && vat(r, doi)}
        </>
      );
    } else if (f.type === 'ck') than = (
      <>
        <div className="dd-bon">{tuSl}{dvt}
          <OSo nhan={t('didong:ct.ck_pct')} v={r.pct ?? ''} on={(v) => doi({ pct: v, ...(v ? { amount: '' } : {}) })} />
          <OTien nhan={t('didong:ct.ck_tien')} v={r.amount ?? ''} on={(v) => doi({ amount: v, ...(v ? { pct: '' } : {}) })} ph="đ" />
        </div>
        <div className="dd-hai"><OTien nhan={t('didong:ct.toi_da')} v={r.maxDiscount ?? ''} on={(v) => doi({ maxDiscount: v })} ph={t('didong:ct.khong_tran')} /><LocHsd r={r} on={doi} /></div>
        {vat(r, doi)}
      </>
    );
    else than = (
      <>
        <div className="dd-km-gia">{dvt}{tuSl}<OTien nhan={t('didong:ct.gia_moi')} v={r.price ?? ''} on={(v) => doi({ price: v })} ph={t('didong:ct.gia_goi_y')} /></div>
        {f.type === 'batch' ? <label className="dd-o">{t('didong:ct.so_lo')}<input value={r.hsdValue ?? ''} placeholder={t('didong:ct.so_lo_goi_y')} onChange={(e) => doi({ hsdMode: 'lot', hsdValue: e.target.value })} /></label> : <LocHsd r={r} on={doi} />}
        {vat(r, doi)}
      </>
    );
    return <div key={i} className="dd-km-dong">{dau(r, bo)}{than}</div>;
  };

  /** Khối bảng: ô tìm hoặc quét mã ngay trên bảng (bảng quà mở bằng nút Thêm quà), các dòng. */
  const khoi = (cho: Cho, gon = false) => {
    const ds = dongBang(f, cho);
    const k = `${cho.b}-${cho.c ?? 0}`;
    const qua = cho.b === 'qua';
    const mo = !qua || moQua === k;
    return (
      <section key={k} className="dd-khoi">
        <div className="dd-muc-hang">
          <h2>{t(`didong:ct.bang_${f.type}_${cho.b}`)}</h2>
          {qua && <button type="button" className="dd-nut-nho" aria-expanded={mo} onClick={() => setMoQua(mo ? null : k)}>{t(mo ? 'didong:nm.xong' : 'didong:ct.them_qua')}</button>}
        </div>
        {mo && <TimHang goiY={t('didong:ct.tim_hang')} onMa={(x) => void them(cho, x)} />}
        {!mo && !ds.length && <button type="button" className="dd-trong" onClick={() => setMoQua(k)}>{t('didong:ct.trong_qua')}</button>}
        {gon ? ds.length > 0 && <div>{ds.map(({ r, i }) => (
          <div key={i} className="dd-km-ma"><span><b>{r.sku}</b> {ten.get(r.sku)?.name}</span><button type="button" className="dd-bo" aria-label={t('didong:ct.bo_dong', { ma: r.sku })} title={t('didong:ct.bo_dong', { ma: r.sku })} onClick={() => setF((g) => boDong(g, cho, i))}>×</button></div>
        ))}</div> : ds.map(({ r, i }) => the(cho, r, i))}
      </section>
    );
  };
  const boCombo = (c: number) => set({ moreCombos: f.moreCombos.filter((_, i) => i !== c - 1) });

  return (
    <>
      {['ck', 'fixed', 'batch', 'bxgy', 'order_gift'].includes(f.type) && (
        <>
          <div className="dd-pham-vi" role="group" aria-label={t('didong:ct.pham_vi')}>
            {(['all', 'group'] as const).map((k) => <button key={k} type="button" aria-pressed={f.scopeMode === k} onClick={() => set({ scopeMode: k })}>{t(`didong:ct.pham_vi_${k}`)}</button>)}
          </div>
          {f.scopeMode === 'group' && (
            <label className="dd-o dd-o-lon">{t('didong:ct.nhom_hang')}
              <select value={f.groupCodes[0] ?? ''} onChange={(e) => set({ groupCodes: e.target.value ? [e.target.value] : [] })}>
                <option value="">{t('didong:ct.chon_nhom')}</option>
                {(nhomQ.data ?? []).filter((g) => g.isActive || f.groupCodes.includes(g.code)).map((g) => <option key={g.code} value={g.code}>{g.code} · {g.name}</option>)}
              </select>
            </label>
          )}
        </>
      )}
      {f.type === 'order_gift' && <div className="dd-bao dd-bao-tin">{t('didong:ct.nguong_tu')} <button type="button" className="dd-lien" onClick={veBuoc2}>{tienO(f.minOrderTotal)}</button> {t('didong:ct.nguong_den')}</div>}
      {f.type === 'lowest' && <div className="dd-bao dd-bao-tin">{t('didong:ct.low_y')}</div>}
      {bao && <div className="dd-bao" role="status">{bao}</div>}

      {(f.type === 'ck' || f.type === 'fixed' || f.type === 'batch') && khoi({ b: 'mua' })}
      {f.type === 'bxgy' && (
        <>
          {[0, ...f.moreCombos.map((_, i) => i + 1)].map((c) => (
            <div key={c} className="dd-combo">
              {f.moreCombos.length > 0 && <div className="dd-muc-hang"><h2 className="dd-muc">{t('didong:ct.combo_so', { n: c + 1 })}</h2>{c > 0 && <button type="button" className="dd-nut-chu" onClick={() => boCombo(c)}>{t('didong:ct.bo_combo')}</button>}</div>}
              {khoi({ b: 'mua', c })}
              {khoi({ b: 'qua', c })}
            </div>
          ))}
          {f.moreCombos.length < TOI_DA_COMBO && <button type="button" className="dd-nut-gach" onClick={() => set({ moreCombos: [...f.moreCombos, { buyRows: [], giftRows: [] }] })}>{t('didong:ct.them_combo')}</button>}
        </>
      )}
      {f.type === 'order_gift' && (
        <>
          {khoi({ b: 'qua' })}
          <section className="dd-khoi"><h2>{t('didong:ct.hang_tinh_don')}</h2><LocHsd r={f.orderHsd} on={(p) => set({ orderHsd: { ...f.orderHsd, ...p } })} /></section>
        </>
      )}
      {f.type === 'voucher' && (
        <section className="dd-khoi">
          <h2>{t('didong:ct.vc_dau')}</h2>
          <label className="dd-o">{t('didong:ct.vc_ma')}<input value={f.vcCodes} autoCapitalize="characters" placeholder="KM50K, TET26" onChange={(e) => set({ vcCodes: e.target.value })} /></label>
          <div className="dd-hai">
            <label className="dd-o">{t('didong:ct.vc_kieu')}<select value={f.vcType} onChange={(e) => set({ vcType: e.target.value as OldForm['vcType'], vcValue: '' })}><option value="percent">%</option><option value="fixed">{t('didong:ct.vc_tien')}</option></select></label>
            {f.vcType === 'percent' ? <OSo nhan={t('didong:ct.vc_gia_tri')} v={f.vcValue} on={(v) => set({ vcValue: v })} /> : <OTien nhan={t('didong:ct.vc_gia_tri')} v={f.vcValue} on={(v) => set({ vcValue: v })} />}
            <OTien nhan={t('didong:ct.toi_da')} v={f.vcMax} on={(v) => set({ vcMax: v })} ph={t('didong:ct.khong_tran')} />
            <OTien nhan={t('didong:ct.don_toi_thieu_ngan')} v={f.vcMinOrder} on={(v) => set({ vcMinOrder: v })} ph="0" />
            <OSo nhan={t('didong:ct.vc_moi_khach')} v={f.vcPerCustomer} on={(v) => set({ vcPerCustomer: v })} />
          </div>
        </section>
      )}
      {f.type === 'pool' && (
        <>
          {khoi({ b: 'mua' }, true)}
          <section className="dd-khoi">
            <Tich lop="dd-chon-dam" nhan={t('didong:ct.pool_mot')} v={f.poolOnly !== ''} on={(v) => set({ poolOnly: v ? 'qty' : '' })} />
            <div className={f.poolOnly ? 'dd-kieu-tinh' : 'dd-kieu-tinh dd-tat'}>
              {(['qty', 'combo'] as const).map((k) => <label key={k}><input type="radio" name="dd-pool" disabled={!f.poolOnly} title={f.poolOnly ? undefined : t('didong:ct.pool_mot_tip')} checked={f.poolOnly === k} onChange={() => set({ poolOnly: k })} />{t(`didong:ct.pool_${k}`)}</label>)}
            </div>
          </section>
          {f.poolOnly !== 'combo' && (
            <MucGiam dau={t('didong:ct.pool_bac')} nhanMoc={t('didong:ct.tu_sl')} ds={f.poolTiers} moc={(x) => x.minQty} datMoc={(v) => ({ minQty: v })}
              moi={{ minQty: '', pct: '', amount: '' }} on={(poolTiers) => set({ poolTiers })} />
          )}
          {f.poolOnly !== 'qty' && (
            <MucGiam dau={t('didong:ct.pool_combo_dau')} nhanMoc={t('didong:ct.pool_so_ma')} ds={f.poolComboTiers} moc={(x) => x.minDistinct} datMoc={(v) => ({ minDistinct: v })}
              moi={{ minDistinct: '', pct: '', amount: '' }} on={(poolComboTiers) => set({ poolComboTiers })} />
          )}
        </>
      )}
      {f.type === 'lowest' && (
        <>
          <section className="dd-khoi"><div className="dd-hai"><OSo nhan={t('didong:ct.low_mua')} v={f.lowRequired} on={(v) => set({ lowRequired: v })} /><OSo nhan={t('didong:ct.low_tang')} v={f.lowGift} on={(v) => set({ lowGift: v })} /></div></section>
          {khoi({ b: 'mua' }, true)}
        </>
      )}
    </>
  );
}

// [2026-12-25 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-143: combo bộ sản phẩm trên điện thoại — nhiều mức combo và mức SL, mỗi mức % HOẶC đ mỗi sản phẩm (đóng góp)
type Muc = { pct: string; amount?: string };
/** Bảng mức giảm (mức SL / mức combo): mốc, % giảm hoặc giảm đ mỗi sản phẩm (nhập một ô thì xoá ô kia), thêm / bỏ mức. */
function MucGiam<T extends Muc>({ dau, nhanMoc, ds, moc, datMoc, moi, on }: { dau: string; nhanMoc: string; ds: T[]; moc: (x: T) => string; datMoc: (v: string) => Partial<T>; moi: T; on: (ds: T[]) => void }) {
  const t = useChuDiDong();
  return (
    <section className="dd-khoi">
      <div className="dd-muc-hang"><h2>{dau}</h2><button type="button" className="dd-nut-nho" onClick={() => on([...ds, { ...moi }])}>{t('didong:ct.them_muc')}</button></div>
      {ds.map((x, i) => {
        const doi = (p: Partial<T>) => on(ds.map((y, j) => (j === i ? { ...y, ...p } : y)));
        const bo = ds.length > 1 ? undefined : t('didong:ct.muc_cuoi');
        return (
          <div key={i} className="dd-muc-giam dd-muc-giam-ba">
            <OSo nhan={i ? undefined : nhanMoc} aria={nhanMoc} v={moc(x)} on={(v) => doi(datMoc(v))} />
            <OSo nhan={i ? undefined : t('didong:ct.pct_giam')} aria={t('didong:ct.pct_giam')} v={x.pct} on={(v) => doi({ pct: v, ...(v ? { amount: '' } : {}) } as Partial<T>)} />
            <OTien nhan={i ? undefined : t('didong:ct.giam_d_sp')} aria={t('didong:ct.giam_d_sp')} v={x.amount ?? ''} ph="đ" on={(v) => doi({ amount: v, ...(v ? { pct: '' } : {}) } as Partial<T>)} />
            <button type="button" className="dd-bo" aria-label={t('didong:ct.bo_muc')} title={bo ?? t('didong:ct.bo_muc')} disabled={!!bo} onClick={() => on(ds.filter((_, j) => j !== i))}>×</button>
          </div>
        );
      })}
    </section>
  );
}

/** Lọc HSD / lô: kiểu lọc, và ô giá trị khi đã chọn kiểu. */
function LocHsd({ r, on }: { r: Partial<HsdCols>; on: (p: Partial<HsdCols>) => void }) {
  const t = useChuDiDong();
  const m = HSD_MODES.find((x) => x.v === (r.hsdMode ?? ''));
  return (
    <div className="dd-loc-hsd">
      <label className="dd-o">{t('didong:ct.loc_hsd')}
        <select value={r.hsdMode ?? ''} onChange={(e) => on({ hsdMode: e.target.value as HsdMode, hsdValue: '' })}>{HSD_MODES.map((x) => <option key={x.v} value={x.v}>{x.label}</option>)}</select>
      </label>
      {r.hsdMode && <label className="dd-o"><input value={r.hsdValue ?? ''} placeholder={m?.ph} aria-label={m?.label} onChange={(e) => on({ hsdValue: e.target.value })} /></label>}
    </div>
  );
}
