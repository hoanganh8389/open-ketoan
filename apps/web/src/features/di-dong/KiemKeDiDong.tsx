// [2026-12-31 11:45 AM kiennt] NT-HT-007 — màn Kiểm kê của app điện thoại: nhiệm vụ, quét và nhập số, danh sách, nộp, đếm lần hai (đóng góp)
// [2026-12-31 02:29 PM kiennt] NT-HT-007 — theo bản vẽ mới: bỏ chia khu vực, vào thẳng danh sách mặt hàng, thêm phiếu đã kiểm (đóng góp)
/**
 * ============================================================================================================================
 * KIỂM KÊ (/m/kiem-ke) — bản vẽ 10 đến 10m, nghiệp vụ KK03, KK04, KK05 (phiếu NT-KHO-020)
 * ----------------------------------------------------------------------------------------------------------------------------
 *   /m/kiem-ke?the=                 nhiệm vụ được giao ở chi nhánh đang làm: lần đầu, lần hai, đã kiểm (10, 10l)
 *   /m/kiem-ke/da-kiem/<mã>         số đã đếm của phiếu đã nộp, chỉ xem (10m)
 *   /m/kiem-ke/<mã>                 lần đầu: danh sách chưa đếm / đã đếm, tìm hoặc quét, nộp (10a, 10h) · lần hai: đếm từng mặt hàng, bắt buộc ảnh (10i)
 *   /m/kiem-ke/<mã>/dem?sku=        quét mã; có sku là phủ màn nhập số lên trên, camera vẫn mở (10b, 10c, 10e)
 *   /m/kiem-ke/<mã>/so?sku=         nhập số mở từ danh sách, không bật camera (10c)
 *   /m/kiem-ke/<mã>/con-lai         mặt hàng còn thiếu trước khi nộp (10g) · /cho-gui số đếm còn trên máy (10k) · /ngoai hàng ngoài danh sách (10f)
 * Mọi màn của một nhiệm vụ nằm dưới KiemKeNhiemVu nên dùng chung một hàng đợi số đếm. Không màn nào hiện tồn sổ.
 * ============================================================================================================================
 */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { num } from '@/lib/format';
import { M, compressPhoto, dueText, pendingCount, readQueue, uid } from '../../../../../modules/kiem-ke-ksnb/web/lib';
import { useChuDiDong } from './khung';
import { DauMan, ManCho, TamDuoi, useCauLoi, useTenCn } from './KhungMan';
import { HinhVe } from './HinhVe';
import { DaiQuet } from './QuetCamera';
import { GOC_KK, chanNop, docSo, gioNgay, locDong, traMa, trangThaiNop, type DongDem } from './kiemKe';
import { thietBi, useChiTietDaNop, useDaNop, useNhiemVu, useNhiemVuDem, useOnline, type HangNgoai, type LanDem, type NhiemVu, type NhiemVuDem, type PhieuDaNop } from './kiemKeHang';
import './kiem-ke.css';

export { useNhiemVuDem };

const so = (n: number) => num(n, 4);

/** Nhãn góc phải đầu màn: đã đồng bộ, còn số đếm chờ gửi, mất mạng. */
function NhanDongBo({ cho, online }: { cho: number; online: boolean }) {
  const t = useChuDiDong();
  return <span role="status" className={`dd-nhan-tt ${cho || !online ? 'dd-tt-cam' : 'dd-tt-xanh'}`}>{!online ? t('didong:kk.mat_mang') : cho ? t('didong:kk.cho_gui', { n: cho }) : t('didong:kk.dong_bo')}</span>;
}

function TienDo({ n, m }: { n: number; m: number }) {
  const t = useChuDiDong();
  return <div className="dd-kk-tien" role="progressbar" aria-label={t('didong:kk.nhan_tien_do')} aria-valuemin={0} aria-valuemax={m} aria-valuenow={n}><span style={{ width: `${m ? (n * 100) / m : 0}%` }} /></div>;
}

/** Hàng nút chuyển thẻ (Đếm lần đầu / Đếm lần hai / Đã kiểm, Chưa đếm / Đã đếm). */
function CacThe({ dang, chu, onDoi }: { dang: number; chu: string[]; onDoi: (x: number) => void }) {
  return <div className={`dd-kk-the2${chu.length > 2 ? ' dd-kk-the3' : ''}`}>{chu.map((c, i) => <button key={i} type="button" aria-pressed={dang === i} onClick={() => onDoi(i)}>{c}</button>)}</div>;
}

// ------------------------------------------------------------------ 10 · nhiệm vụ được giao, phiếu đã kiểm

const THE = ['1', '2', 'da-kiem'];

export function KiemKeDanhSach() {
  const t = useChuDiDong();
  const cauLoi = useCauLoi();
  const { tenCn } = useTenCn();
  const online = useOnline();
  const q = useNhiemVuDem();
  const bao = (useLocation().state as { bao?: string } | null)?.bao;
  const lan = (m: 1 | 2) => q.ds.filter((x) => x.mode === m);
  const daNop = useDaNop();
  const daKiem = (daNop.data?.items ?? []).filter((x) => x.status !== 'cho-dem-2' || !q.ds.some((y) => y.code === x.code));
  const [tham, setTham] = useSearchParams();
  // Chưa chọn thì mở thẻ đang có việc, ưu tiên lần đầu.
  const chon = THE.indexOf(tham.get('the') ?? '');
  const dang = chon >= 0 ? chon : !lan(1).length && lan(2).length ? 1 : 0;
  const ds = dang === 2 ? [] : lan(dang === 0 ? 1 : 2);
  const qq = dang === 2 ? daNop : q;
  const toi = q.data?.me.id;
  return (
    <div className="dd-trang">
      <DauMan tieuDe={t('didong:o.kiem_ke')} phu={tenCn} phai={<NhanDongBo cho={toi ? pendingCount(toi) : 0} online={online} />}>
        <CacThe dang={dang} onDoi={(i) => setTham({ the: THE[i]! }, { replace: true })} chu={[t('didong:kk.lan_1', { n: lan(1).length }), t('didong:kk.lan_2', { n: lan(2).length }), t('didong:kk.da_kiem', { n: daKiem.length })]} />
      </DauMan>
      <main className="dd-than">
        {bao && <div className="dd-bao dd-bao-tot" role="status">{bao}</div>}
        {qq.isError && <div className="dd-bao dd-bao-loi" role="alert">{cauLoi(qq.error)}</div>}
        {qq.isLoading && <div className="dd-tai">{t('didong:dang_tai')}</div>}
        {ds.map((x) => <TheNhiemVu key={x.code} x={x} cho={toi ? readQueue(toi, x.code).length : 0} />)}
        {dang === 2 && daKiem.map((x) => <TheDaKiem key={x.code} x={x} />)}
        {dang === 2 && daNop.isSuccess && <p className="dd-mo">{t(daKiem.length ? 'didong:kk.da_kiem_tip' : 'didong:kk.da_kiem_trong', { n: daNop.data.days })}</p>}
        {dang !== 2 && q.isSuccess && !ds.length && <div className="dd-bao dd-bao-tin">{t(dang === 0 ? 'didong:kk.trong_1' : 'didong:kk.trong_2')}</div>}
        {dang !== 2 && q.noiKhac > 0 && <p className="dd-mo">{t('didong:kk.noi_khac', { n: q.noiKhac })}</p>}
      </main>
    </div>
  );
}

function TheNhiemVu({ x, cho }: { x: NhiemVuDem; cho: number }) {
  const t = useChuDiDong();
  const tra = x.returned.length;
  const [nhan, mau] = x.mode === 2 ? ['kk.lan_hai', 'dd-tt-cam'] : tra ? ['kk.tra_lai', 'dd-tt-cam'] : x.late ? ['kk.tre_han', 'dd-tt-do'] : x.done || cho ? ['kk.dang_dem', 'dd-tt-lam'] : ['kk.da_giao', ''];
  const lyDo = [...new Set(x.returned.map((r) => `${r.reason} (${r.by})`))].join('; ');
  return (
    <section className="dd-khoi dd-kk-nv">
      <div className="dd-muc-hang"><b>{x.code}</b><span className={`dd-nhan-tt ${mau}`}>{t(`didong:${nhan}`)}</span></div>
      <p className="dd-mo">{t('didong:kk.han', { han: dueText(x.dueAt) })}{x.note ? ` · ${x.note}` : ''}</p>
      {tra > 0 && <p className="dd-mo dd-kk-ly-do">{t('didong:kk.ly_do', { ly_do: lyDo })}</p>}
      <div className="dd-muc-hang dd-kk-so"><b>{t('didong:kk.tien_do', { n: x.done, m: x.total })}</b><span>{cho ? t('didong:kk.cho_gui', { n: cho }) : t(x.mode === 2 ? 'didong:kk.can_anh' : 'didong:kk.mu')}</span></div>
      <TienDo n={x.done} m={x.total} />
      <Link className="dd-nut" to={`${GOC_KK}/${encodeURIComponent(x.code)}`}>{tra ? t('didong:kk.dem_lai_n', { n: x.total - x.done || tra }) : t(x.done || cho ? 'didong:kk.tiep_tuc' : 'didong:kk.bat_dau')}</Link>
    </section>
  );
}

function TheDaKiem({ x }: { x: PhieuDaNop }) {
  const t = useChuDiDong();
  const tt = trangThaiNop(x.status);
  return (
    <Link className="dd-khoi dd-kk-xong" to={`${GOC_KK}/da-kiem/${encodeURIComponent(x.code)}`}>
      <span className="dd-ten">
        <span className="dd-muc-hang"><b>{x.code}</b><span className={`dd-nhan-tt ${tt.mau}`}>{t(`didong:${tt.nhan}`)}</span></span>
        <b>{t('didong:kk.tien_do', { n: x.counted, m: x.total })}</b>
        <span>{t('didong:kk.nop_luc', gioNgay(x.submittedAt))}{x.submittedBy ? ` · ${x.submittedBy}` : ''}</span>
      </span>
      <HinhVe k="toi" co={18} />
    </Link>
  );
}

// ------------------------------------------------------------------ 10m · chi tiết phiếu đã kiểm

export function KiemKeDaKiem() {
  const { ma = '' } = useParams<{ ma: string }>();
  const t = useChuDiDong();
  const cauLoi = useCauLoi();
  const { tenCn } = useTenCn();
  const q = useChiTietDaNop(ma);
  const [tim, setTim] = useState('');
  const ve = `${GOC_KK}?the=da-kiem`;
  const d = q.data;
  if (!d) return <ManCho tieuDe={ma} ve={ve} loi={q.isError ? cauLoi(q.error) : undefined} />;
  const tt = trangThaiNop(d.status);
  const daDem = d.lines.filter((l) => l.counted !== null);
  const khongThay = d.lines.filter((l) => l.notFound).length;
  const ds = locDong(daDem.map((l) => ({ ...l, barcodes: [] })), tim);
  const { gio, ngay } = gioNgay(d.submittedAt);
  const dong: [string, string][] = [
    [t('didong:kk.ct_da_dem'), t('didong:kk.tien_do', { n: daDem.length, m: d.lines.length })],
    [t('didong:kk.khong_thay'), t('didong:kk.n_mat_hang', { n: khongThay })],
    [t('didong:kk.nguoi_dem'), d.first.join(', ') || d.submittedBy],
    ...(d.second.length ? [[t('didong:kk.lan_hai'), d.second.join(', ')] as [string, string]] : []),
    [t('didong:kk.nop_luc_nhan'), t('didong:kk.luc', { gio, ngay })],
  ];
  return (
    <div className="dd-trang">
      <DauMan tieuDe={d.code} phu={[tenCn, t('didong:kk.chi_xem')].filter(Boolean).join(' · ')} ve={ve} phai={<span className={`dd-nhan-tt ${tt.mau}`}>{t(`didong:${tt.nhan}`)}</span>} />
      <main className="dd-than">
        <dl className="dd-khoi dd-kk-ct">{dong.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
        <label className="dd-o dd-o-lon"><span>{t('didong:kk.ct_tim')}</span><input type="search" value={tim} placeholder={t('didong:kk.ds_tim_goi_y')} onChange={(e) => setTim(e.target.value)} /></label>
        <section className="dd-khoi dd-kk-luu">
          <h2>{t('didong:kk.ct_mat_hang', { n: daDem.length })}</h2>
          {ds.map((l) => <div key={l.sku} className="dd-kk-dong"><NoiDungDong l={l} so={l.counted ?? 0} /></div>)}
          {!ds.length && <p className="dd-mo">{t('didong:kk.ds_trong')}</p>}
        </section>
        <DsNgoai ds={d.outside} />
      </main>
    </div>
  );
}

// ------------------------------------------------------------------ một nhiệm vụ

interface BoiCanh {
  nv: NhiemVu; goc: string; daDem: number; bao: string; setBao: (s: string) => void;
  /** Ghi một lần đếm và nhớ mặt hàng cho mục Vừa đếm. */
  ghi: (x: LanDem) => void; vua: string[];
  /** Thẻ đang mở ở danh sách: đếm xong quay lại đúng thẻ. */
  the: number; setThe: (x: number) => void;
}
const Ctx = createContext<BoiCanh | null>(null);
const useKk = () => useContext(Ctx)!;

export function KiemKeNhiemVu() {
  const { ma = '' } = useParams<{ ma: string }>();
  return <MotNhiemVu key={ma} ma={ma} />;
}

function MotNhiemVu({ ma }: { ma: string }) {
  const t = useChuDiDong();
  const cauLoi = useCauLoi();
  const nv = useNhiemVu(ma);
  const [vua, setVua] = useState<string[]>([]);
  const [the, setThe] = useState(0);
  const [bao, setBao] = useState('');
  useEffect(() => { if (!bao) return; const h = setTimeout(() => setBao(''), 5000); return () => clearTimeout(h); }, [bao]);
  const goc = `${GOC_KK}/${encodeURIComponent(ma)}`;
  if (!nv.t) return <ManCho tieuDe={ma} ve={GOC_KK} loi={nv.q.isError ? cauLoi(nv.q.error) : !nv.online ? t('didong:mang.mat') : undefined} />;
  const lan1 = nv.t.mode === 1;
  const ctx: BoiCanh = { nv, goc, daDem: nv.lines.filter((l) => l.counted !== null).length, bao, setBao, vua, the, setThe,
    ghi: (x) => { nv.ghi(x); setVua((ds) => [x.sku, ...ds.filter((s) => s !== x.sku)]); } };
  return (
    <Ctx.Provider value={ctx}>
      <Routes>
        <Route path="" element={lan1 ? <ManDanhSach /> : <ManLanHai />} />
        <Route path="dem" element={lan1 ? <ManDem /> : <Navigate to={goc} replace />} />
        <Route path="so" element={lan1 ? <ManSo /> : <Navigate to={goc} replace />} />
        <Route path="ngoai" element={lan1 ? <ManNgoai /> : <Navigate to={goc} replace />} />
        <Route path="danh-sach" element={lan1 ? <Navigate to={goc} replace /> : <ManDanhSach />} />
        <Route path="con-lai" element={<ManConLai />} />
        <Route path="cho-gui" element={<ManChoGui />} />
        <Route path="*" element={<Navigate to={goc} replace />} />
      </Routes>
      <TamTuChoi />
    </Ctx.Provider>
  );
}

/** Đầu màn của nhiệm vụ: tên màn, tiến độ, nhãn đồng bộ. */
function DauKk({ tieuDe, phu, ve, onVe, thanh = true, children }: { tieuDe: string; phu?: string; ve?: string; onVe?: () => void; thanh?: boolean; children?: ReactNode }) {
  const { nv, daDem } = useKk();
  return (
    <DauMan tieuDe={tieuDe} phu={phu} ve={ve} onVe={onVe} phai={<NhanDongBo cho={nv.cho.length} online={nv.online} />}>
      {thanh && <TienDo n={daDem} m={nv.lines.length} />}
      {children}
    </DauMan>
  );
}

/** Lời báo chung: vừa lưu gì, gửi lỗi, máy đầy bộ nhớ. */
function LoiBao() {
  const t = useChuDiDong();
  const { nv, bao } = useKk();
  return (
    <>
      {nv.dayBoNho && <div className="dd-bao dd-bao-loi" role="alert">{t('didong:kk.day_bo_nho')}</div>}
      {nv.loiGui && nv.cho.length > 0 && <div className="dd-bao dd-bao-loi dd-kk-gui" role="alert"><span>{t('didong:kk.gui_loi', { loi: nv.loiGui })}</span><button type="button" className="dd-nut-nho" disabled={nv.dangGui} title={nv.dangGui ? t('didong:kk.nop_dang_gui') : undefined} onClick={() => void nv.gui()}>{t('didong:kk.gui_lai')}</button></div>}
      {bao && <div className="dd-bao dd-bao-tot" role="status">{bao}</div>}
    </>
  );
}

/** Máy chủ không nhận một số lần đếm (vd người khác vừa đếm mã đó): phải cho người đếm biết, vì số đó không được tính. */
function TamTuChoi() {
  const t = useChuDiDong();
  const { nv } = useKk();
  if (!nv.tuChoi.length) return null;
  return (
    <TamDuoi nhan={t('didong:kk.bi_tu_choi')}>
      <h2>{t('didong:kk.bi_tu_choi')}</h2>
      <ul className="dd-kk-tu-choi">{nv.tuChoi.map((x, i) => <li key={i}>{t('didong:kk.tu_choi_dong', { ten: nv.lines.find((l) => l.sku === x.sku)?.name ?? x.sku, sl: x.sl, loi: x.loi })}</li>)}</ul>
      <button type="button" className="dd-nut" onClick={nv.boTuChoi}>{t('didong:kk.da_hieu')}</button>
    </TamDuoi>
  );
}

/** Màn trước (danh sách, quét, còn thiếu): đếm xong hoặc bỏ thì về đúng chỗ đó. */
const useVe = (macDinh: string) => (useLocation().state as { ve?: string } | null)?.ve ?? macDinh;

// ------------------------------------------------------------------ 10h · nộp

/** Nộp kết quả: còn thiếu thì mở danh sách còn thiếu, đủ thì hỏi lại rồi nộp. */
function NutNop() {
  const t = useChuDiDong();
  const nav = useNavigate();
  const cauLoi = useCauLoi();
  const { nv, goc, daDem } = useKk();
  const [hoi, setHoi] = useState(false);
  const chuaDem = nv.lines.length - daDem;
  const chan = chanNop({ online: nv.online, cho: nv.cho.length, dangGui: nv.dangGui, chuaDem });
  const khoa = chan === 'mang' ? t('didong:kk.nop_cho_mang') : chan === 'dang_gui' ? t('didong:kk.nop_dang_gui') : chan === 'con_cho' ? t('didong:kk.nop_con_cho') : '';
  const m = useMutation({
    mutationFn: () => api.post<{ status: string; over: number }>(`${nv.duong}/nop`, { device: thietBi() }),
    onSuccess: (r) => {
      void nv.taiDanhSach();
      const ma = nv.t!.code;
      nav(GOC_KK, { replace: true, state: { bao: r.status === 'cho-dem-2' ? t('didong:kk.nop_xong_lan_2', { ma, n: r.over }) : t('didong:kk.nop_xong', { ma }) } });
    },
  });
  const n = nv.lines.length;
  return (
    <>
      <button type="button" className={khoa ? 'dd-nut dd-nut-xam' : 'dd-nut'} disabled={!!khoa} title={khoa || undefined} onClick={() => { if (chan === 'chua_dem') nav(`${goc}/con-lai`); else { m.reset(); setHoi(true); } }}>{khoa || t('didong:kk.nop')}</button>
      {hoi && (
        <TamDuoi nhan={t('didong:kk.xn_tieu_de')}>
          <h2>{t('didong:kk.xn_tieu_de')}</h2>
          <p className="dd-kk-loi-hoi">{t('didong:kk.xn_mo_ta', { n })}{nv.t!.mode === 1 ? ` ${t('didong:kk.xn_lan_2')}` : ''}</p>
          {m.isError && <div className="dd-bao dd-bao-loi" role="alert">{cauLoi(m.error)}</div>}
          <button type="button" className="dd-nut" disabled={m.isPending || !!khoa} title={khoa || undefined} onClick={() => m.mutate()}>{m.isPending ? t('didong:chung.dang_ghi') : t('didong:kk.nop')}</button>
          <button type="button" className="dd-nut dd-nut-phu" disabled={m.isPending} onClick={() => setHoi(false)}>{t('didong:kk.xem_lai')}</button>
        </TamDuoi>
      )}
    </>
  );
}

// ------------------------------------------------------------------ 10b, 10c, 10e · quét mã và nhập số

type TamQuet = { loai: 'da-dem'; l: DongDem } | { loai: 'nhieu'; q: string; ds: DongDem[] } | { loai: 'ngoai'; ma: string; ten: string } | { loai: 'la'; ma: string; mang: boolean };

/** Mặt hàng đã đếm rồi (10e): cộng thêm hay đếm lại. */
function TamDaDem({ l, onChon, onBo }: { l: DongDem; onChon: (cach: 'cong' | 'lai') => void; onBo: () => void }) {
  const t = useChuDiDong();
  return (
    <TamDuoi nhan={t('didong:kk.da_dem_roi')}>
      <h2>{t('didong:kk.da_dem_roi')}</h2>
      <div className="dd-ten dd-ten-lon"><b>{l.name}</b><span>{t('didong:kk.da_dem_so', { ma: l.sku })} <b>{so(l.counted ?? 0)} {l.baseUnit}</b></span></div>
      <div className="dd-kk-chon"><button type="button" className="dd-nut" onClick={() => onChon('cong')}>{t('didong:kk.cong_them')}</button><span>{t('didong:kk.cong_them_tip')}</span></div>
      <div className="dd-kk-chon"><button type="button" className="dd-nut dd-nut-phu dd-kk-vien" onClick={() => onChon('lai')}>{t('didong:kk.dem_lai')}</button><span>{t('didong:kk.dem_lai_tip')}</span></div>
      <button type="button" className="dd-nut-chu dd-kk-bo" onClick={onBo}>{t('didong:kk.bo_qua')}</button>
    </TamDuoi>
  );
}

/** Đã có số thì hỏi cộng thêm hay đếm lại; chưa đếm, hoặc đã ghi không tìm thấy mà nay thấy hàng, thì vào nhập số luôn. */
const canHoi = (l: DongDem) => l.counted !== null && !l.notFound;
const cachTu = (tham: URLSearchParams) => (tham.get('cach') === 'cong' ? 'cong' : tham.get('cach') === 'lai' ? 'lai' : undefined);

function ManDem() {
  const t = useChuDiDong();
  const nav = useNavigate();
  const cauLoi = useCauLoi();
  const { nv, goc, daDem, vua, setBao } = useKk();
  const [tham, setTham] = useSearchParams();
  const dangNhap = nv.lines.find((l) => l.sku === tham.get('sku'));
  const [go, setGo] = useState('');
  const [tam, setTam] = useState<TamQuet | null>(null);
  const [loi, setLoi] = useState('');
  const [dangTra, setDangTra] = useState(false);
  const vuaDem = vua.map((s) => nv.lines.find((l) => l.sku === s)).filter((l): l is DongDem => !!l && l.counted !== null);
  const moSo = (l: DongDem, cach?: 'cong' | 'lai') => { setTam(null); setGo(''); setTham({ sku: l.sku, ...(cach ? { cach } : {}) }); };
  const chon = (l: DongDem) => { if (canHoi(l)) setTam({ loai: 'da-dem', l }); else moSo(l); };
  const tra = async (raw: string) => {
    const ma = raw.trim();
    if (!ma || dangTra) return;
    setLoi(''); setBao('');
    const ds = traMa(nv.lines, ma);
    if (ds.length === 1) { chon(ds[0]!); return; }
    if (ds.length) { setTam({ loai: 'nhieu', q: ma, ds }); return; }
    if (!nv.online) { setTam({ loai: 'la', ma, mang: false }); return; }
    setDangTra(true);
    try {
      const r = await api.get<{ found: boolean; inTask: boolean; sku?: string; name?: string }>(`${nv.duong}/tra-ma`, { q: ma, branchCode: nv.t!.branchCode });
      const l = r.inTask ? nv.lines.find((x) => x.sku === r.sku) : undefined;
      if (l) chon(l); else setTam(r.found ? { loai: 'ngoai', ma: r.sku ?? ma, ten: r.name ?? '' } : { loai: 'la', ma, mang: true });
    } catch (e) { setLoi(cauLoi(e)); } finally { setDangTra(false); }
  };
  const veQuet = () => setTham({}, { replace: true });
  const ngoai = (ma = '', ten = '') => nav(`${goc}/ngoai?${new URLSearchParams({ ...(ma ? { ma } : {}), ...(ten ? { ten } : {}) })}`, { state: { ve: `${goc}/dem` } });
  return (
    <div className="dd-trang">
      <DauKk tieuDe={t('didong:kk.quet_ma')} phu={`${nv.t!.code} · ${t('didong:kk.tien_do', { n: daDem, m: nv.lines.length })}`} ve={goc} />
      <main className="dd-than dd-kk-quet">
        <DaiQuet bat tamDung={!!dangNhap || !!tam || dangTra} onMa={(ma) => void tra(ma)} chu={t('didong:kk.quet_goi_y')} />
        <form className="dd-khoi dd-kk-go" onSubmit={(e) => { e.preventDefault(); void tra(go); }}>
          <label className="dd-o dd-o-lon"><span>{t('didong:kk.nhap_ma')}</span><input value={go} placeholder={t('didong:kk.nhap_ma_goi_y')} autoComplete="off" autoCapitalize="characters" spellCheck={false} enterKeyHint="search" onChange={(e) => setGo(e.target.value)} /></label>
          <button type="submit" className="dd-nut dd-nut-phu dd-kk-vien" disabled={!go.trim() || dangTra} title={go.trim() ? undefined : t('didong:kk.nhap_ma_goi_y')}>{t('didong:kk.tim')}</button>
        </form>
        {loi && <div className="dd-bao dd-bao-loi" role="alert">{loi}</div>}
        <LoiBao />
        {vuaDem.length > 0 && (
          <section className="dd-khoi dd-kk-luu">
            <h2>{t('didong:kk.vua_dem', { n: vuaDem.length })}</h2>
            {vuaDem.map((l) => <DongDaDem key={l.sku} l={l} onMo={() => chon(l)} />)}
          </section>
        )}
        <button type="button" className="dd-nut dd-nut-phu dd-kk-ngoai" onClick={() => ngoai()}>{t('didong:kk.ngoai')}</button>
      </main>
      <footer className="dd-chan"><Link className="dd-nut" to={goc}>{t('didong:kk.ve_ds')}</Link></footer>
      {dangNhap && <NhapSo key={dangNhap.sku} l={dangNhap} phu cach={cachTu(tham)} onVe={veQuet} onXong={() => nav(goc)} onQuet={veQuet} />}
      {tam?.loai === 'da-dem' && <TamDaDem l={tam.l} onChon={(cach) => moSo(tam.l, cach)} onBo={() => setTam(null)} />}
      {tam && tam.loai !== 'da-dem' && (
        <TamDuoi nhan={t('didong:kk.nhap_ma')}>
          {tam.loai === 'nhieu' ? (
            <>
              <h2>{t('didong:kk.nhieu_ma', { n: tam.ds.length, q: tam.q })}</h2>
              <ul className="dd-tam-ds">{tam.ds.map((l) => <li key={l.sku}><button type="button" onClick={() => chon(l)}><span className="dd-ten"><b>{l.name}</b><span>{[l.sku, ...l.barcodes].join(' · ')}</span></span></button></li>)}</ul>
            </>
          ) : (
            <>
              <h2>{tam.loai === 'ngoai' ? t('didong:kk.ngoai_nv') : t('didong:kk.ma_la', { q: tam.ma })}</h2>
              <p className="dd-kk-loi-hoi">{tam.loai === 'ngoai' ? t('didong:kk.ngoai_nv_mo_ta', { ten: `${tam.ma} ${tam.ten}`.trim() }) : t(tam.mang ? 'didong:kk.ma_la_mo_ta' : 'didong:kk.ma_la_mat_mang')}</p>
              {(tam.loai === 'ngoai' || tam.mang) && <button type="button" className="dd-nut" onClick={() => ngoai(tam.ma, tam.loai === 'ngoai' ? tam.ten : '')}>{t('didong:kk.ghi_ngoai')}</button>}
            </>
          )}
          <button type="button" className="dd-nut-chu dd-kk-bo" onClick={() => setTam(null)}>{t('didong:kk.bo_qua')}</button>
        </TamDuoi>
      )}
    </div>
  );
}

/** Nhập số mở từ danh sách: không bật camera. */
function ManSo() {
  const nav = useNavigate();
  const { nv, goc } = useKk();
  const [tham] = useSearchParams();
  const ve = useVe(goc);
  const l = nv.lines.find((x) => x.sku === tham.get('sku'));
  if (!l) return <Navigate to={goc} replace />;
  return <NhapSo key={l.sku} l={l} cach={cachTu(tham)} onVe={() => nav(ve, { replace: true })} onXong={() => nav(ve, { replace: true })} onQuet={() => nav(`${goc}/dem`, { replace: true })} />;
}

/** Tên, mã, số đã đếm của một mặt hàng. */
function NoiDungDong({ l, so: n }: { l: Pick<DongDem, 'sku' | 'name' | 'baseUnit' | 'notFound'>; so: number }) {
  const t = useChuDiDong();
  return (
    <>
      <span className="dd-ten"><b>{l.name}</b><span>{l.sku}</span></span>
      {l.notFound && <span className="dd-nhan-tt dd-tt-cam">{t('didong:kk.khong_thay')}</span>}
      <b className="dd-so">{so(n)} {l.baseUnit}</b>
    </>
  );
}
const DongDaDem = ({ l, onMo }: { l: DongDem; onMo: () => void }) => <button type="button" onClick={onMo}><NoiDungDong l={l} so={l.counted ?? 0} /></button>;

function DsNgoai({ ds }: { ds: HangNgoai[] }) {
  const t = useChuDiDong();
  if (!ds.length) return null;
  return (
    <section className="dd-khoi dd-kk-luu"><h2>{t('didong:kk.ds_ngoai', { n: ds.length })}</h2>
      {ds.map((x, i) => <div key={i} className="dd-kk-dong"><span className="dd-ten"><b>{x.name || x.code}</b><span>{[x.name ? x.code : '', x.by, x.note].filter(Boolean).join(' · ')}</span></span><b className="dd-so">{x.qty === null ? '' : so(x.qty)}</b></div>)}
    </section>
  );
}

/** Ô đếm: nút bớt / thêm và ô gõ số. */
function OBuoc({ dvt, phu, v, onDoi }: { dvt: string; phu: string; v: string; onDoi: (s: string) => void }) {
  const t = useChuDiDong();
  const n = docSo(v);
  const buoc = (d: number) => onDoi(String(Math.max(0, Math.round(((Number.isNaN(n) ? 0 : n) + d) * 10000) / 10000)).replace('.', ','));
  return (
    <div className="dd-kk-buoc">
      <span className="dd-ten"><b>{dvt}</b><span>{phu}</span></span>
      <button type="button" aria-label={t('didong:kk.bot', { dvt })} title={t('didong:kk.bot', { dvt })} onClick={() => buoc(-1)}><HinhVe k="bot" co={20} /></button>
      <input inputMode="decimal" enterKeyHint="done" aria-label={dvt} aria-invalid={Number.isNaN(n)} value={v} placeholder="0" onChange={(e) => onDoi(e.target.value)} onFocus={(e) => e.target.select()} />
      <button type="button" aria-label={t('didong:kk.them', { dvt })} title={t('didong:kk.them', { dvt })} onClick={() => buoc(1)}><HinhVe k="them" co={20} /></button>
    </div>
  );
}

/** Ảnh chụp (thu nhỏ ngay trên máy), tối đa 3. */
function ChupAnh({ anh, onDoi, toiDa = 3 }: { anh: string[]; onDoi: (ds: string[]) => void; toiDa?: number }) {
  const t = useChuDiDong();
  const [loi, setLoi] = useState(false);
  const them = async (f: FileList | null) => {
    if (!f?.length) return;
    try { setLoi(false); const moi = await Promise.all([...f].slice(0, toiDa - anh.length).map(compressPhoto)); onDoi([...anh, ...moi].slice(0, toiDa)); } catch { setLoi(true); } // nuot-loi: tệp không phải ảnh ⇒ báo chụp lại
  };
  return (
    <>
      {anh.length > 0 && <div className="dd-kk-anh">{anh.map((p, i) => <span key={i}><img src={p} alt={t('didong:kk.anh_n', { n: i + 1 })} /><button type="button" aria-label={t('didong:kk.bo_anh', { n: i + 1 })} title={t('didong:kk.bo_anh', { n: i + 1 })} onClick={() => onDoi(anh.filter((_, j) => j !== i))}>×</button></span>)}<em>{t('didong:kk.da_chup', { n: anh.length })}</em></div>}
      {loi && <div className="dd-bao dd-bao-loi" role="alert">{t('didong:kk.anh_loi')}</div>}
      {anh.length < toiDa && <label className="dd-nut dd-nut-phu dd-kk-vien dd-kk-chup"><HinhVe k="may-anh" co={20} />{t(anh.length ? 'didong:kk.chup_them' : 'didong:kk.chup')}<input type="file" accept="image/*" capture="environment" onChange={(e) => { void them(e.target.files); e.target.value = ''; }} /></label>}
    </>
  );
}

/** Nhập số của một mặt hàng. Lần hai: bắt buộc ảnh ở lần ghi đầu. `phu` = phủ lên màn quét; `onQuet` = lưu rồi quét tiếp. */
function NhapSo({ l, cach, phu, onVe, onXong, onQuet }: { l: DongDem; cach?: 'cong' | 'lai'; phu?: boolean; onVe: () => void; onXong: () => void; onQuet?: () => void }) {
  const t = useChuDiDong();
  const { nv, daDem, setBao, ghi } = useKk();
  const lan2 = nv.t!.mode === 2;
  const [ngoai, setNgoai] = useState('');
  const [le, setLe] = useState('');
  const [ghiChu, setGhiChu] = useState('');
  const [anh, setAnh] = useState<string[]>([]);
  const nNgoai = docSo(ngoai), nLe = docSo(le);
  const hong = Number.isNaN(nNgoai) || Number.isNaN(nLe);
  const tong = hong ? 0 : Math.round((nNgoai * (l.outerRatio || 1) + nLe) * 10000) / 10000;
  const lyDo = hong || (!ngoai.trim() && !le.trim()) ? t('didong:kk.can_so') : lan2 && l.counted === null && !anh.length ? t('didong:kk.can_anh_luu') : '';
  const luu = (xong: () => void) => {
    if (lyDo) return;
    ghi({ sku: l.sku, how: cach ?? (l.counted !== null ? 'lai' : 'dem'), outer: nNgoai, loose: nLe, photos: anh, note: ghiChu.trim() });
    setBao(t('didong:kk.da_luu', { ten: l.name, n: so(cach === 'cong' ? tong + (l.counted ?? 0) : tong), dvt: l.baseUnit }));
    xong();
  };
  const khongThay = () => { ghi({ sku: l.sku, how: 'khong-thay', outer: 0, loose: 0, photos: [], note: ghiChu.trim() }); setBao(t('didong:kk.da_luu_0', { ten: l.name })); (onQuet && phu ? onQuet : onXong)(); };
  const dvt = l.baseUnit;
  const thong = l.counted === null || l.notFound ? '' : t(cach === 'cong' ? 'didong:kk.cong_vao' : 'didong:kk.thay_cho', { n: so(l.counted), dvt });
  const than = (
    <>
      <main className="dd-than">
        {lan2 && <LoiBao />}
        <section className="dd-khoi">
          <div className="dd-kk-hang"><span className="dd-kk-hinh"><HinhVe k="xem-ton" co={26} /></span><div className="dd-ten"><b>{l.name}</b><span>{l.sku}{l.outerUnit ? ` · ${t('didong:kk.quy_cach', { ngoai: l.outerUnit, n: so(l.outerRatio), dvt })}` : ''}</span></div></div>
          {l.outerUnit && <OBuoc dvt={l.outerUnit} phu={t('didong:kk.moi_thung', { n: so(l.outerRatio), dvt, ngoai: l.outerUnit })} v={ngoai} onDoi={setNgoai} />}
          <OBuoc dvt={dvt} phu={l.outerUnit ? t('didong:kk.so_le', { ngoai: l.outerUnit }) : t('didong:kk.so_luong')} v={le} onDoi={setLe} />
          <div className="dd-kk-tong"><span>{t('didong:kk.tong')}</span><b>{so(tong)} {dvt}</b></div>
          {thong && <p className="dd-mo">{thong}</p>}
        </section>
        {lan2 ? (
          <>
            <section className="dd-khoi"><div className="dd-muc-hang"><h2>{t('didong:kk.anh_ke')}{l.counted === null && <span className="dd-sao"> *</span>}</h2><span className="dd-mo">{t('didong:kk.toi_da_anh')}</span></div><ChupAnh anh={anh} onDoi={setAnh} /></section>
            <p className="dd-mo">{t('didong:kk.an_so')}</p>
          </>
        ) : (
          <>
            <section className="dd-khoi"><label className="dd-o dd-o-lon"><span>{t('didong:kk.ghi_chu')}</span><input value={ghiChu} maxLength={500} placeholder={t('didong:kk.ghi_chu_goi_y')} onChange={(e) => setGhiChu(e.target.value)} /></label><ChupAnh anh={anh} onDoi={setAnh} /></section>
            {l.counted === null && <button type="button" className="dd-nut dd-nut-phu" onClick={khongThay}>{t('didong:kk.khong_thay_0')}</button>}
          </>
        )}
      </main>
      <footer className="dd-chan"><div className="dd-chan-ngang dd-kk-chan">
        {!lan2 && <button type="button" className="dd-nut dd-nut-phu dd-kk-vien" disabled={!!lyDo} title={lyDo || undefined} onClick={() => luu(onXong)}>{t('didong:kk.luu')}</button>}
        <button type="button" className="dd-nut dd-lp-chinh dd-kk-luu-nut" disabled={!!lyDo} title={lyDo || undefined} onClick={() => luu(onQuet ?? onXong)}>{!lyDo && <HinhVe k="tich" co={20} />}{lyDo || t(lan2 ? 'didong:kk.luu_tiep' : 'didong:kk.luu_quet')}</button>
      </div></footer>
    </>
  );
  const man = <div className="dd-trang"><DauKk tieuDe={t(lan2 ? 'didong:kk.lan_hai' : 'didong:kk.nhap_so')} phu={`${nv.t!.code} · ${t('didong:kk.tien_do', { n: daDem, m: nv.lines.length })}`} onVe={onVe} />{than}</div>;
  // vf-ngoai-le: phủ lên màn quét thay vì đổi màn, để camera không phải mở lại sau mỗi mặt hàng
  return phu ? <div className="dd-kk-phu" role="dialog" aria-modal="true" aria-label={t('didong:kk.nhap_so')}>{man}</div> : man;
}

// ------------------------------------------------------------------ 10i · đếm lần hai

function ManLanHai() {
  const t = useChuDiDong();
  const nav = useNavigate();
  const { nv, goc, daDem } = useKk();
  const [tham, setTham] = useSearchParams();
  const l = nv.lines.find((x) => x.sku === tham.get('sku')) ?? nv.lines.find((x) => x.counted === null);
  if (l) return <NhapSo key={`${l.sku}:${l.counted === null}`} l={l} onVe={() => nav(tham.get('sku') ? `${goc}/danh-sach` : GOC_KK)} onXong={() => setTham({}, { replace: true })} />;
  return (
    <div className="dd-trang">
      <DauKk tieuDe={t('didong:kk.lan_hai')} phu={`${nv.t!.code} · ${t('didong:kk.tien_do', { n: daDem, m: nv.lines.length })}`} ve={GOC_KK} />
      <main className="dd-than">
        <LoiBao />
        <div className="dd-bao dd-bao-tin dd-kk-mang"><b>{t('didong:kk.du_tieu_de')}</b><span>{t('didong:kk.du_mo_ta')}</span></div>
        <section className="dd-khoi dd-kk-luu">{nv.lines.map((x) => <DongDaDem key={x.sku} l={x} onMo={() => setTham({ sku: x.sku })} />)}</section>
      </main>
      <footer className="dd-chan"><NutNop /></footer>
    </div>
  );
}

// ------------------------------------------------------------------ 10a, 10g, 10k · danh sách, còn thiếu, chờ gửi

/** Dòng chưa đếm: Đếm, Không tìm thấy. */
function DongChua({ ds, ve }: { ds: DongDem[]; ve: string }) {
  const t = useChuDiDong();
  const nav = useNavigate();
  const { nv, goc, ghi, setBao } = useKk();
  const lan1 = nv.t!.mode === 1;
  return (
    <ul className="dd-ds">
      {ds.map((l) => (
        <li key={l.sku} className="dd-khoi dd-kk-chua">
          <b>{l.name}</b>
          <div><span>{l.sku}</span>
            {lan1 && <button type="button" className="dd-nut-chu" onClick={() => { ghi({ sku: l.sku, how: 'khong-thay', outer: 0, loose: 0, photos: [], note: '' }); setBao(t('didong:kk.da_luu_0', { ten: l.name })); }}>{t('didong:kk.khong_thay')}</button>}
            <button type="button" className="dd-nut dd-nut-phu dd-kk-vien" onClick={() => nav(`${goc}${lan1 ? '/so' : ''}?${new URLSearchParams({ sku: l.sku })}`, { state: { ve } })}>{t('didong:kk.dem')}</button>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Đang mất mạng: số đếm giữ trên máy, chạm để xem những mặt hàng chưa gửi. */
function BaoMatMang({ xem }: { xem?: boolean }) {
  const t = useChuDiDong();
  const { nv, goc } = useKk();
  if (nv.online) return null;
  return (
    <div className="dd-bao dd-kk-mang" role="status">
      <b>{nv.cho.length ? t('didong:kk.cho_tieu_de', { n: nv.cho.length }) : t('didong:kk.mat_mang_tieu_de')}</b><span>{t('didong:kk.cho_mo_ta')}</span>
      {xem && nv.cho.length > 0 && <Link to={`${goc}/cho-gui`}>{t('didong:kk.xem_chua_gui')}</Link>}
    </div>
  );
}

function ManDanhSach() {
  const t = useChuDiDong();
  const nav = useNavigate();
  const { nv, goc, daDem, the, setThe } = useKk();
  const lan1 = nv.t!.mode === 1;
  const [tim, setTim] = useState('');
  const [hoi, setHoi] = useState<DongDem | null>(null);
  const ds = locDong(nv.lines.filter((l) => (the === 0 ? l.counted === null : l.counted !== null)), tim);
  const lyDo = [...new Set(nv.t!.returned.map((r) => `${r.reason} (${r.by})`))].join('; ');
  const moSo = (l: DongDem, cach?: 'cong' | 'lai') => nav(`${goc}/so?${new URLSearchParams({ sku: l.sku, ...(cach ? { cach } : {}) })}`, { state: { ve: goc } });
  const chon = (l: DongDem) => { if (!lan1) nav(`${goc}?${new URLSearchParams({ sku: l.sku })}`); else if (canHoi(l)) setHoi(l); else moSo(l); };
  return (
    <div className="dd-trang">
      <DauKk tieuDe={t('didong:kk.ds_tieu_de')} phu={nv.t!.code} ve={lan1 ? GOC_KK : goc} thanh={false}><CacThe dang={the} onDoi={setThe} chu={[t('didong:kk.chua_dem', { n: nv.lines.length - daDem }), t('didong:kk.da_dem', { n: daDem })]} /></DauKk>
      <main className="dd-than">
        <LoiBao />
        <BaoMatMang xem />
        {lyDo && <div className="dd-bao">{t('didong:kk.ly_do', { ly_do: lyDo })}</div>}
        {/* Gõ đủ mã, hoặc máy quét cầm tay bắn mã rồi Enter: mở thẳng mặt hàng, kể cả khi nó ở thẻ bên kia. */}
        <form className="dd-kk-tim" onSubmit={(e) => { e.preventDefault(); const trung = traMa(nv.lines, tim); if (trung.length === 1) chon(trung[0]!); }}>
          <label className="dd-o dd-o-lon"><span>{t(lan1 ? 'didong:kk.ds_tim_quet' : 'didong:kk.ds_tim')}</span><input type="search" value={tim} placeholder={t('didong:kk.ds_tim_goi_y')} autoComplete="off" enterKeyHint="search" onChange={(e) => setTim(e.target.value)} /></label>
          {lan1 && <Link className="dd-nut" to={`${goc}/dem`} aria-label={t('didong:kk.quet_nhan')} title={t('didong:kk.quet_nhan')}><HinhVe k="quet" co={20} />{t('didong:kk.quet')}</Link>}
        </form>
        {!ds.length && <div className="dd-bao dd-bao-tin">{t(the === 0 && !tim.trim() ? 'didong:kk.du_mo_ta' : 'didong:kk.ds_trong')}</div>}
        {the === 0 ? <DongChua ds={ds} ve={lan1 ? goc : `${goc}/danh-sach`} /> : ds.length > 0 && (
          <section className="dd-khoi dd-kk-luu">
            {ds.map((l) => <DongDaDem key={l.sku} l={l} onMo={() => chon(l)} />)}
            <p className="dd-mo">{t('didong:kk.ds_tip')}</p>
          </section>
        )}
        {the === 1 && <DsNgoai ds={nv.t!.outside} />}
      </main>
      <footer className="dd-chan">{lan1 ? (
        <div className="dd-chan-ngang dd-kk-chan"><Link className="dd-nut dd-nut-phu dd-kk-vien dd-kk-nut-ngoai" to={`${goc}/ngoai`}>{t('didong:kk.ngoai')}</Link><NutNop /></div>
      ) : <Link className="dd-nut" to={goc}>{t('didong:kk.tiep_tuc')}</Link>}</footer>
      {hoi && <TamDaDem l={hoi} onChon={(cach) => moSo(hoi, cach)} onBo={() => setHoi(null)} />}
    </div>
  );
}

function ManConLai() {
  const t = useChuDiDong();
  const { nv, goc, daDem } = useKk();
  const con = nv.lines.filter((l) => l.counted === null);
  const lan1 = nv.t!.mode === 1;
  return (
    <div className="dd-trang">
      <DauKk tieuDe={nv.t!.code} phu={t('didong:kk.da_dem_n', { n: daDem, m: nv.lines.length })} ve={goc} />
      <main className="dd-than">
        <LoiBao />
        <div className={`dd-bao dd-kk-mang${con.length ? '' : ' dd-bao-tot'}`} role="status"><b>{con.length ? t('didong:kk.con_tieu_de', { n: con.length }) : t('didong:kk.du_tieu_de')}</b><span>{t(con.length ? 'didong:kk.con_mo_ta' : 'didong:kk.du_mo_ta')}</span></div>
        <DongChua ds={con} ve={`${goc}/con-lai`} />
      </main>
      <footer className="dd-chan"><div className="dd-chan-ngang dd-kk-chan">
        <Link className="dd-nut dd-nut-phu dd-kk-vien" to={lan1 ? `${goc}/dem` : goc}><HinhVe k="quet" co={20} />{t('didong:kk.quet_tiep')}</Link>
        {con.length ? <button type="button" className="dd-nut dd-nut-xam" disabled title={t('didong:kk.con_nut_tip')}>{t('didong:kk.con_nut', { n: con.length })}</button> : <NutNop />}
      </div></footer>
    </div>
  );
}

/** 10k: các mặt hàng có số đếm còn trên máy. */
function ManChoGui() {
  const t = useChuDiDong();
  const { nv, goc, daDem } = useKk();
  const ds = [...new Set(nv.cho.map((x) => x.sku))].map((s) => nv.lines.find((l) => l.sku === s)).filter((l): l is DongDem => !!l);
  if (!ds.length) return <Navigate to={goc} replace />;
  return (
    <div className="dd-trang">
      <DauKk tieuDe={nv.t!.code} phu={t('didong:kk.da_dem_n', { n: daDem, m: nv.lines.length })} ve={goc} />
      <main className="dd-than">
        <LoiBao />
        <BaoMatMang />
        <section className="dd-khoi dd-kk-luu">
          <h2>{t('didong:kk.chua_gui', { n: ds.length })}</h2>
          {ds.map((l) => <div key={l.sku} className="dd-kk-dong"><NoiDungDong l={l} so={l.counted ?? 0} /></div>)}
          {nv.t!.mode === 1 && <Link className="dd-nut" to={`${goc}/dem`}>{t('didong:kk.quet_tiep')}</Link>}
        </section>
      </main>
      <footer className="dd-chan"><div className="dd-chan-ngang dd-kk-chan">
        <Link className="dd-nut dd-nut-phu dd-kk-vien" to={goc}><HinhVe k="danh-sach" co={20} />{t('didong:kk.danh_sach')}</Link>
        <NutNop />
      </div></footer>
    </div>
  );
}

// ------------------------------------------------------------------ 10f · hàng ngoài danh sách

function ManNgoai() {
  const t = useChuDiDong();
  const nav = useNavigate();
  const cauLoi = useCauLoi();
  const { nv, goc, setBao } = useKk();
  const [tham] = useSearchParams();
  const tenCo = tham.get('ten') ?? '';
  const [ma, setMa] = useState(tham.get('ma') ?? '');
  const [ten, setTen] = useState(tenCo);
  const [sl, setSl] = useState('');
  const [ghiChu, setGhiChu] = useState('');
  const [anh, setAnh] = useState<string[]>([]);
  const [khoaGui] = useState(uid); // một mã cho cả lần nhập: bấm gửi lại không ghi hai dòng
  const ve = useVe(goc);
  // Có tên trong danh mục (quét ra mã, chỉ là ngoài nhiệm vụ) thì không bắt chụp ảnh.
  const maLa = !tenCo || ma.trim() !== tham.get('ma');
  const n = docSo(sl);
  const lyDo = !ten.trim() ? t('didong:kk.ng_can_ten') : !(n > 0) ? t('didong:kk.ng_can_so') : maLa && !anh.length ? t('didong:kk.can_anh_luu') : !nv.online ? t('didong:kk.ng_can_mang') : '';
  const m = useMutation({
    mutationFn: () => api.post(`${M}/dem/${encodeURIComponent(nv.t!.code)}/ngoai`, { clientId: khoaGui, barcode: ma.trim(), name: ten.trim(), qty: n, note: ghiChu.trim(), photos: anh, device: thietBi() }),
    onSuccess: () => { void nv.taiLai(); setBao(t('didong:kk.ng_da_ghi', { ten: ten.trim() })); nav(ve, { replace: true }); },
  });
  return (
    <div className="dd-trang">
      <DauKk tieuDe={t('didong:kk.ngoai')} phu={t('didong:kk.ng_phu')} ve={ve} thanh={false} />
      <main className="dd-than">
        {m.isError && <div className="dd-bao dd-bao-loi" role="alert">{cauLoi(m.error)}</div>}
        <section className="dd-khoi">
          <label className="dd-o dd-o-lon"><span>{t('didong:kk.ng_ma')}</span><input value={ma} maxLength={64} autoComplete="off" onChange={(e) => setMa(e.target.value)} /></label>
          <label className="dd-o dd-o-lon"><span>{t('didong:kk.ng_ten')} <span className="dd-sao">*</span></span><input value={ten} maxLength={500} placeholder={t('didong:kk.ng_ten_goi_y')} onChange={(e) => setTen(e.target.value)} /></label>
          <label className="dd-o dd-o-lon"><span>{t('didong:kk.so_luong')} <span className="dd-sao">*</span></span><input inputMode="decimal" value={sl} placeholder="0" onChange={(e) => setSl(e.target.value)} /></label>
          <label className="dd-o dd-o-lon"><span>{t('didong:kk.ghi_chu')}</span><input value={ghiChu} maxLength={500} placeholder={t('didong:kk.ghi_chu_goi_y')} onChange={(e) => setGhiChu(e.target.value)} /></label>
        </section>
        <section className="dd-khoi"><div className="dd-muc-hang"><h2>{t('didong:kk.ng_anh')}{maLa && <span className="dd-sao"> *</span>}</h2><span className="dd-mo">{t('didong:kk.ng_anh_tip')}</span></div><ChupAnh anh={anh} onDoi={setAnh} /></section>
        <p className="dd-mo">{t('didong:kk.ng_xem')}</p>
      </main>
      <footer className="dd-chan"><div className="dd-chan-ngang dd-kk-chan">
        <Link className="dd-nut dd-nut-phu dd-kk-vien" to={ve}>{t('didong:chung.bo')}</Link>
        <button type="button" className="dd-nut dd-lp-chinh" disabled={!!lyDo || m.isPending} title={lyDo || undefined} onClick={() => m.mutate()}>{m.isPending ? t('didong:chung.dang_ghi') : lyDo || t('didong:kk.ng_luu')}</button>
      </div></footer>
    </div>
  );
}
