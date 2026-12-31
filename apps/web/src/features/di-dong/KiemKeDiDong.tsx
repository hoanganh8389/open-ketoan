// [2026-12-31 11:45 AM kiennt] NT-HT-007 — màn Kiểm kê của app điện thoại: nhiệm vụ, khu vực, quét và nhập số, danh sách, nộp, đếm lần hai (đóng góp)
/**
 * ============================================================================================================================
 * KIỂM KÊ (/m/kiem-ke) — bản vẽ 10 đến 10k, nghiệp vụ KK03, KK04, KK05 (phiếu NT-KHO-020)
 * ----------------------------------------------------------------------------------------------------------------------------
 *   /m/kiem-ke                      nhiệm vụ được giao ở chi nhánh đang làm (10)
 *   /m/kiem-ke/<mã>                 lần đầu: chọn khu vực, nộp (10a, 10h) · lần hai: đếm từng mặt hàng, bắt buộc ảnh (10i)
 *   /m/kiem-ke/<mã>/dem?kv=&sku=    quét ở một khu vực; có sku là phủ màn nhập số lên trên, camera vẫn mở (10b, 10c, 10e)
 *   /m/kiem-ke/<mã>/danh-sach       chưa đếm / đã đếm (10d) · /con-lai mặt hàng còn thiếu trước khi nộp (10g) · /ngoai hàng ngoài danh sách (10f)
 * Mọi màn của một nhiệm vụ nằm dưới KiemKeNhiemVu nên dùng chung một hàng đợi số đếm. Không màn nào hiện tồn sổ.
 * ============================================================================================================================
 */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { num } from '@/lib/format';
import { M, compressPhoto, dueText, pendingCount, readQueue, timeText, uid } from '../../../../../modules/kiem-ke-ksnb/web/lib';
import { useChuDiDong } from './khung';
import { DauMan, ManCho, TamDuoi, useCauLoi, useTenCn } from './KhungMan';
import { HinhVe } from './HinhVe';
import { DaiQuet } from './QuetCamera';
import { GOC_KK, KHU_VUC_SAN, chanNop, cungTen, docSo, dsKhuVuc, locDong, soOKhuVuc, traMa, type DongDem } from './kiemKe';
import { thietBi, useNhiemVu, useNhiemVuDem, useOnline, type NhiemVu, type NhiemVuDem } from './kiemKeHang';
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

/** Hai nút chuyển (Đếm lần đầu / Đếm lần hai, Chưa đếm / Đã đếm). */
function HaiThe({ dang, chu, onDoi }: { dang: 0 | 1; chu: [string, string]; onDoi: (x: 0 | 1) => void }) {
  return <div className="dd-kk-the2">{([0, 1] as const).map((i) => <button key={i} type="button" aria-pressed={dang === i} onClick={() => onDoi(i)}>{chu[i]}</button>)}</div>;
}

// ------------------------------------------------------------------ 10 · nhiệm vụ được giao

export function KiemKeDanhSach() {
  const t = useChuDiDong();
  const cauLoi = useCauLoi();
  const { tenCn } = useTenCn();
  const online = useOnline();
  const q = useNhiemVuDem();
  const bao = (useLocation().state as { bao?: string } | null)?.bao;
  const lan = (m: 1 | 2) => q.ds.filter((x) => x.mode === m);
  const [chon, setChon] = useState<0 | 1 | null>(null);
  // Chưa chọn thì mở thẻ đang có việc, ưu tiên lần đầu.
  const dang = chon ?? (!lan(1).length && lan(2).length ? 1 : 0);
  const ds = lan(dang === 0 ? 1 : 2);
  const toi = q.data?.me.id;
  return (
    <div className="dd-trang">
      <DauMan tieuDe={t('didong:o.kiem_ke')} phu={tenCn} phai={<NhanDongBo cho={toi ? pendingCount(toi) : 0} online={online} />}>
        <HaiThe dang={dang} onDoi={setChon} chu={[t('didong:kk.lan_1', { n: lan(1).length }), t('didong:kk.lan_2', { n: lan(2).length })]} />
      </DauMan>
      <main className="dd-than">
        {bao && <div className="dd-bao dd-bao-tot" role="status">{bao}</div>}
        {q.isError && <div className="dd-bao dd-bao-loi" role="alert">{cauLoi(q.error)}</div>}
        {q.isLoading && <div className="dd-tai">{t('didong:dang_tai')}</div>}
        {ds.map((x) => <TheNhiemVu key={x.code} x={x} cho={toi ? readQueue(toi, x.code).length : 0} />)}
        {q.isSuccess && !ds.length && <div className="dd-bao dd-bao-tin">{t(dang === 0 ? 'didong:kk.trong_1' : 'didong:kk.trong_2')}</div>}
        {q.noiKhac > 0 && <p className="dd-mo">{t('didong:kk.noi_khac', { n: q.noiKhac })}</p>}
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
      <Link className="dd-nut" to={`${GOC_KK}/${encodeURIComponent(x.code)}${tra ? '/danh-sach' : ''}`}>{tra ? t('didong:kk.dem_lai_n', { n: x.total - x.done || tra }) : t(x.done || cho ? 'didong:kk.tiep_tuc' : 'didong:kk.bat_dau')}</Link>
    </section>
  );
}

// ------------------------------------------------------------------ một nhiệm vụ

interface BoiCanh { nv: NhiemVu; goc: string; daDem: number; kvCuoi: string; nhoKv: (kv: string) => void; bao: string; setBao: (s: string) => void }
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
  const [kvCuoi, nhoKv] = useState('');
  const [bao, setBao] = useState('');
  useEffect(() => { if (!bao) return; const h = setTimeout(() => setBao(''), 5000); return () => clearTimeout(h); }, [bao]);
  const goc = `${GOC_KK}/${encodeURIComponent(ma)}`;
  if (!nv.t) return <ManCho tieuDe={ma} ve={GOC_KK} loi={nv.q.isError ? cauLoi(nv.q.error) : !nv.online ? t('didong:mang.mat') : undefined} />;
  const lan1 = nv.t.mode === 1;
  const ctx: BoiCanh = { nv, goc, daDem: nv.lines.filter((l) => l.counted !== null).length, kvCuoi, nhoKv, bao, setBao };
  return (
    <Ctx.Provider value={ctx}>
      <Routes>
        <Route path="" element={lan1 ? <ManKhuVuc /> : <ManLanHai />} />
        <Route path="dem" element={lan1 ? <ManDem /> : <Navigate to={goc} replace />} />
        <Route path="ngoai" element={lan1 ? <ManNgoai /> : <Navigate to={goc} replace />} />
        <Route path="danh-sach" element={<ManDanhSach />} />
        <Route path="con-lai" element={<ManConLai />} />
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

function OKhuVuc({ onChon, boQua }: { onChon: (kv: string) => void; boQua: readonly string[] }) {
  const t = useChuDiDong();
  const san = KHU_VUC_SAN.filter((x) => !boQua.some((y) => cungTen(x, y)));
  const [chon, setChon] = useState<string>(san[0] ?? '');
  const [khac, setKhac] = useState('');
  const kv = khac.trim().replace(/\s+/g, ' ') || chon;
  return (
    <form className="dd-kk-kv" onSubmit={(e) => { e.preventDefault(); if (kv) onChon(kv); }}>
      <div className="dd-chips">{san.map((x) => <button key={x} type="button" className="dd-kk-chip" aria-pressed={!khac.trim() && chon === x} onClick={() => { setChon(x); setKhac(''); }}>{x}</button>)}</div>
      <label className="dd-o dd-o-lon"><span>{t('didong:kk.kv_khac')}</span><input value={khac} maxLength={60} placeholder={t('didong:kk.kv_goi_y')} onChange={(e) => setKhac(e.target.value)} /></label>
      <button type="submit" className="dd-nut" disabled={!kv} title={kv ? undefined : t('didong:kk.kv_goi_y')}>{t('didong:kk.bat_dau')}</button>
    </form>
  );
}

const demO = (goc: string, kv: string, them: Record<string, string> = {}) => `${goc}/dem?${new URLSearchParams({ kv, ...them })}`;

// ------------------------------------------------------------------ 10a, 10k, 10h · khu vực và nộp

function ManKhuVuc() {
  const t = useChuDiDong();
  const nav = useNavigate();
  const { nv, goc, daDem, nhoKv, setBao } = useKk();
  const ds = dsKhuVuc(nv.lines, nv.t!.areas, nv.cho);
  const mo = (kv: string) => { nhoKv(kv); setBao(''); nav(demO(goc, kv)); };
  const lyDo = [...new Set(nv.t!.returned.map((r) => `${r.reason} (${r.by})`))].join('; ');
  return (
    <div className="dd-trang">
      <DauKk tieuDe={nv.t!.code} phu={t('didong:kk.da_dem_n', { n: daDem, m: nv.lines.length })} ve={GOC_KK} />
      <main className="dd-than">
        <LoiBao />
        {!nv.online && <div className="dd-bao dd-kk-mang" role="status"><b>{nv.cho.length ? t('didong:kk.cho_tieu_de', { n: nv.cho.length }) : t('didong:kk.mat_mang_tieu_de')}</b><span>{t('didong:kk.cho_mo_ta')}</span></div>}
        {lyDo && <div className="dd-bao">{t('didong:kk.ly_do', { ly_do: lyDo })}</div>}
        <section className="dd-khoi"><h2>{t('didong:kk.kv_moi')}</h2><OKhuVuc boQua={ds.map((x) => x.ten)} onChon={mo} /></section>
        {ds.length > 0 && (
          <section className="dd-khoi dd-kk-luu">
            <h2>{t('didong:kk.kv_da_luu', { n: ds.length })}</h2>
            {ds.map((x) => (
              <button key={x.ten} type="button" onClick={() => mo(x.ten)}>
                <span className="dd-ten"><b>{x.ten}</b><span>{x.luc ? t('didong:kk.kv_tin', { n: x.soHang, ai: x.ai.join(', '), luc: timeText(x.luc) }) : t('didong:kk.kv_tin_cho', { n: x.soHang })}</span></span>
                <span className={`dd-nhan-tt ${x.cho ? 'dd-tt-cam' : 'dd-tt-xanh'}`}>{t(x.cho ? 'didong:kk.kv_cho' : 'didong:kk.dong_bo')}</span>
              </button>
            ))}
            <p className="dd-mo">{t('didong:kk.kv_mo')}</p>
          </section>
        )}
      </main>
      <footer className="dd-chan"><div className="dd-chan-ngang dd-kk-chan">
        <Link className="dd-nut dd-nut-phu dd-kk-vien" to={`${goc}/danh-sach`}><HinhVe k="danh-sach" co={20} />{t('didong:kk.danh_sach')}</Link>
        <NutNop />
      </div></footer>
    </div>
  );
}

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

// ------------------------------------------------------------------ 10b, 10c, 10e · quét và nhập số ở một khu vực

type TamQuet = { loai: 'da-dem'; l: DongDem; n: number } | { loai: 'nhieu'; q: string; ds: DongDem[] } | { loai: 'ngoai'; ma: string; ten: string } | { loai: 'la'; ma: string; mang: boolean };

function ManDem() {
  const t = useChuDiDong();
  const nav = useNavigate();
  const cauLoi = useCauLoi();
  const { nv, goc, daDem, setBao } = useKk();
  const [tham, setTham] = useSearchParams();
  const kv = (tham.get('kv') ?? '').trim();
  const dangNhap = nv.lines.find((l) => l.sku === tham.get('sku'));
  const [go, setGo] = useState('');
  const [tam, setTam] = useState<TamQuet | null>(null);
  const [loi, setLoi] = useState('');
  const [dangTra, setDangTra] = useState(false);
  if (!kv) return <Navigate to={goc} replace />;
  const oDay = nv.lines.filter((l) => soOKhuVuc(l, kv).day !== null);
  const moSo = (l: DongDem, cach?: 'cong' | 'lai') => { setTam(null); setGo(''); setTham({ kv, sku: l.sku, ...(cach ? { cach } : {}) }); };
  /** Đã đếm ở khu vực này thì hỏi cộng thêm hay đếm lại trước. */
  const chon = (l: DongDem) => { const n = soOKhuVuc(l, kv).day; if (n === null) moSo(l); else setTam({ loai: 'da-dem', l, n }); };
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
  const veQuet = () => setTham({ kv }, { replace: true });
  const ngoai = (ma = '', ten = '') => nav(`${goc}/ngoai?${new URLSearchParams({ kv, ...(ma ? { ma } : {}), ...(ten ? { ten } : {}) })}`);
  return (
    <div className="dd-trang">
      <DauKk tieuDe={kv} phu={`${nv.t!.code} · ${t('didong:kk.tien_do', { n: daDem, m: nv.lines.length })}`} ve={goc} />
      <main className="dd-than dd-kk-quet">
        <DaiQuet bat tamDung={!!dangNhap || !!tam || dangTra} onMa={(ma) => void tra(ma)} chu={t('didong:kk.quet_goi_y')} />
        <form className="dd-khoi dd-kk-go" onSubmit={(e) => { e.preventDefault(); void tra(go); }}>
          <label className="dd-o dd-o-lon"><span>{t('didong:kk.nhap_ma')}</span><input value={go} placeholder={t('didong:kk.nhap_ma_goi_y')} autoComplete="off" autoCapitalize="characters" spellCheck={false} enterKeyHint="search" onChange={(e) => setGo(e.target.value)} /></label>
          <button type="submit" className="dd-nut dd-nut-phu dd-kk-vien" disabled={!go.trim() || dangTra} title={go.trim() ? undefined : t('didong:kk.nhap_ma_goi_y')}>{t('didong:kk.tim')}</button>
        </form>
        {loi && <div className="dd-bao dd-bao-loi" role="alert">{loi}</div>}
        <LoiBao />
        <section className="dd-khoi dd-kk-luu">
          <h2>{t('didong:kk.vua_dem', { n: oDay.length })}</h2>
          {oDay.map((l) => <DongDaDem key={l.sku} l={l} so={soOKhuVuc(l, kv).day!} phu={l.sku} onMo={() => chon(l)} />)}
          {!oDay.length && <p className="dd-mo">{t('didong:kk.chua_dem_kv')}</p>}
        </section>
        <button type="button" className="dd-nut dd-nut-phu dd-kk-ngoai" onClick={() => ngoai()}>{t('didong:kk.ngoai')}</button>
      </main>
      <footer className="dd-chan"><div className="dd-chan-ngang dd-kk-chan">
        <Link className="dd-nut dd-nut-phu dd-kk-vien" to={`${goc}/danh-sach?${new URLSearchParams({ kv })}`}><HinhVe k="danh-sach" co={20} />{t('didong:kk.danh_sach')}</Link>
        <Link className="dd-nut" to={goc}>{t('didong:kk.luu_kv')}</Link>
      </div></footer>
      {dangNhap && <NhapSo key={dangNhap.sku} l={dangNhap} kv={kv} cach={tham.get('cach') === 'cong' ? 'cong' : tham.get('cach') === 'lai' ? 'lai' : undefined} onVe={veQuet} onXong={veQuet} />}
      {tam && (
        <TamDuoi nhan={t('didong:kk.nhap_ma')}>
          {tam.loai === 'da-dem' && (
            <>
              <h2>{t('didong:kk.da_dem_roi')}</h2>
              <div className="dd-ten dd-ten-lon"><b>{tam.l.name}</b><span>{t('didong:kk.da_dem_kv', { ma: tam.l.sku, kv })} <b>{so(tam.n)} {tam.l.baseUnit}</b></span></div>
              <div className="dd-kk-chon"><button type="button" className="dd-nut" onClick={() => moSo(tam.l, 'cong')}>{t('didong:kk.cong_them')}</button><span>{t('didong:kk.cong_them_tip')}</span></div>
              <div className="dd-kk-chon"><button type="button" className="dd-nut dd-nut-phu dd-kk-vien" onClick={() => moSo(tam.l, 'lai')}>{t('didong:kk.dem_lai')}</button><span>{t('didong:kk.dem_lai_tip')}</span></div>
            </>
          )}
          {tam.loai === 'nhieu' && (
            <>
              <h2>{t('didong:kk.nhieu_ma', { n: tam.ds.length, q: tam.q })}</h2>
              <ul className="dd-tam-ds">{tam.ds.map((l) => <li key={l.sku}><button type="button" onClick={() => chon(l)}><span className="dd-ten"><b>{l.name}</b><span>{[l.sku, ...l.barcodes].join(' · ')}</span></span></button></li>)}</ul>
            </>
          )}
          {(tam.loai === 'ngoai' || tam.loai === 'la') && (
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

function DongDaDem({ l, so: n, phu, onMo }: { l: DongDem; so: number; phu: string; onMo: () => void }) {
  const t = useChuDiDong();
  return (
    <button type="button" onClick={onMo}>
      <span className="dd-ten"><b>{l.name}</b><span>{phu}</span></span>
      {l.notFound && <span className="dd-nhan-tt dd-tt-cam">{t('didong:kk.khong_thay')}</span>}
      <b className="dd-so">{so(n)} {l.baseUnit}</b>
    </button>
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

/** Nhập số của một mặt hàng. Lần đầu: theo khu vực `kv`. Lần hai: không có khu vực, bắt buộc ảnh ở lần ghi đầu. */
function NhapSo({ l, kv, cach, onVe, onXong }: { l: DongDem; kv?: string; cach?: 'cong' | 'lai'; onVe: () => void; onXong: () => void }) {
  const t = useChuDiDong();
  const { nv, daDem, setBao } = useKk();
  const lan2 = kv === undefined;
  const o = lan2 ? { day: l.counted, khac: 0, noi: [] as string[] } : soOKhuVuc(l, kv);
  const [ngoai, setNgoai] = useState('');
  const [le, setLe] = useState('');
  const [ghiChu, setGhiChu] = useState('');
  const [anh, setAnh] = useState<string[]>([]);
  const nNgoai = docSo(ngoai), nLe = docSo(le);
  const hong = Number.isNaN(nNgoai) || Number.isNaN(nLe);
  const tong = hong ? 0 : Math.round((nNgoai * (l.outerRatio || 1) + nLe) * 10000) / 10000;
  const lyDo = hong || (!ngoai.trim() && !le.trim()) ? t('didong:kk.can_so') : lan2 && l.counted === null && !anh.length ? t('didong:kk.can_anh_luu') : '';
  const luu = () => {
    if (lyDo) return;
    nv.ghi({ sku: l.sku, how: cach ?? (o.day !== null ? 'lai' : 'dem'), outer: nNgoai, loose: nLe, photos: anh, note: ghiChu.trim(), ...(kv ? { area: kv } : {}) });
    setBao(t('didong:kk.da_luu', { ten: l.name, n: so(tong), dvt: l.baseUnit }));
    onXong();
  };
  const khongThay = () => { nv.ghi({ sku: l.sku, how: 'khong-thay', outer: 0, loose: 0, photos: [], note: ghiChu.trim(), ...(kv ? { area: kv } : {}) }); setBao(t('didong:kk.da_luu_0', { ten: l.name })); onXong(); };
  const dvt = l.baseUnit;
  const thong = o.day === null ? '' : lan2 ? t('didong:kk.thay_lan_2', { n: so(o.day), dvt }) : t(cach === 'cong' ? 'didong:kk.cong_vao' : 'didong:kk.thay_cho', { n: so(o.day), dvt });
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
          {o.khac > 0 && <p className="dd-mo">{t('didong:kk.o_noi_khac', { n: so(o.khac), dvt, noi: o.noi.map((x) => x || t('didong:kk.khong_ghi_kv')).join(', ') })}</p>}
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
      <footer className="dd-chan"><button type="button" className="dd-nut dd-lp-chinh dd-kk-luu-nut" disabled={!!lyDo} title={lyDo || undefined} onClick={luu}>{!lyDo && <HinhVe k="tich" co={20} />}{lyDo || t(lan2 ? 'didong:kk.luu_tiep' : 'didong:kk.luu_quet')}</button></footer>
    </>
  );
  const tien = t('didong:kk.tien_do', { n: daDem, m: nv.lines.length });
  if (lan2) return <div className="dd-trang"><DauKk tieuDe={t('didong:kk.lan_hai')} phu={`${nv.t!.code} · ${tien}`} onVe={onVe} />{than}</div>;
  // vf-ngoai-le: phủ lên màn quét thay vì đổi màn, để camera không phải mở lại sau mỗi mặt hàng
  return <div className="dd-kk-phu" role="dialog" aria-modal="true" aria-label={t('didong:kk.nhap_so')}><div className="dd-trang"><DauKk tieuDe={t('didong:kk.nhap_so')} phu={`${kv} · ${tien}`} onVe={onVe} />{than}</div></div>;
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
        <section className="dd-khoi dd-kk-luu">{nv.lines.map((x) => <DongDaDem key={x.sku} l={x} so={x.counted ?? 0} phu={x.sku} onMo={() => setTham({ sku: x.sku })} />)}</section>
      </main>
      <footer className="dd-chan"><NutNop /></footer>
    </div>
  );
}

// ------------------------------------------------------------------ 10d, 10g · danh sách, còn thiếu

/** Dòng chưa đếm: Đếm (chưa biết khu vực thì hỏi trước), Không tìm thấy. */
function DongChua({ ds, kv }: { ds: DongDem[]; kv: string }) {
  const t = useChuDiDong();
  const nav = useNavigate();
  const { nv, goc, nhoKv, setBao } = useKk();
  const [hoiKv, setHoiKv] = useState<DongDem | null>(null);
  const lan1 = nv.t!.mode === 1;
  const dem = (l: DongDem, khu: string) => { nhoKv(khu); nav(demO(goc, khu, { sku: l.sku })); };
  return (
    <>
      <ul className="dd-ds">
        {ds.map((l) => (
          <li key={l.sku} className="dd-khoi dd-kk-chua">
            <b>{l.name}</b>
            <div><span>{l.sku}</span>
              {lan1 && <button type="button" className="dd-nut-chu" onClick={() => { nv.ghi({ sku: l.sku, how: 'khong-thay', outer: 0, loose: 0, photos: [], note: '', ...(kv ? { area: kv } : {}) }); setBao(t('didong:kk.da_luu_0', { ten: l.name })); }}>{t('didong:kk.khong_thay')}</button>}
              <button type="button" className="dd-nut dd-nut-phu dd-kk-vien" onClick={() => (!lan1 ? nav(`${goc}?${new URLSearchParams({ sku: l.sku })}`) : kv ? dem(l, kv) : setHoiKv(l))}>{t('didong:kk.dem')}</button>
            </div>
          </li>
        ))}
      </ul>
      {hoiKv && <TamDuoi nhan={t('didong:kk.kv_chon')}><h2>{t('didong:kk.kv_chon')}</h2><OKhuVuc boQua={[]} onChon={(x) => dem(hoiKv, x)} /><button type="button" className="dd-nut-chu dd-kk-bo" onClick={() => setHoiKv(null)}>{t('didong:kk.bo_qua')}</button></TamDuoi>}
    </>
  );
}

function ManDanhSach() {
  const t = useChuDiDong();
  const nav = useNavigate();
  const { nv, goc, daDem, kvCuoi } = useKk();
  const [tham] = useSearchParams();
  const kv = tham.get('kv') ?? kvCuoi;
  const lan1 = nv.t!.mode === 1;
  const [the, setThe] = useState<0 | 1>(0);
  const [tim, setTim] = useState('');
  const ds = locDong(nv.lines.filter((l) => (the === 0 ? l.counted === null : l.counted !== null)), tim);
  const ve = lan1 && kv ? demO(goc, kv) : goc;
  /** Mở lại dòng đã đếm: vào đúng khu vực đã đếm nếu chỉ có một. */
  const mo = (l: DongDem) => {
    if (!lan1) { nav(`${goc}?${new URLSearchParams({ sku: l.sku })}`); return; }
    const khu = l.areas.length === 1 ? l.areas[0]!.area : l.areas.find((a) => cungTen(a.area, kv))?.area ?? l.areas[0]?.area ?? kv;
    nav(khu ? demO(goc, khu, { sku: l.sku, ...(l.areas.length ? { cach: 'lai' } : {}) }) : goc);
  };
  return (
    <div className="dd-trang">
      <DauKk tieuDe={t('didong:kk.ds_tieu_de')} phu={nv.t!.code} ve={ve} thanh={false}><HaiThe dang={the} onDoi={setThe} chu={[t('didong:kk.chua_dem', { n: nv.lines.length - daDem }), t('didong:kk.da_dem', { n: daDem })]} /></DauKk>
      <main className="dd-than">
        <LoiBao />
        <label className="dd-o dd-o-lon"><span>{t('didong:kk.ds_tim')}</span><input type="search" value={tim} placeholder={t('didong:kk.ds_tim_goi_y')} onChange={(e) => setTim(e.target.value)} /></label>
        {!ds.length && <div className="dd-bao dd-bao-tin">{t('didong:kk.ds_trong')}</div>}
        {the === 0 ? <DongChua ds={ds} kv={kv} /> : ds.length > 0 && (
          <section className="dd-khoi dd-kk-luu">
            {ds.map((l) => <DongDaDem key={l.sku} l={l} so={l.counted!} phu={[l.sku, ...l.areas.map((a) => (l.areas.length > 1 ? `${a.area} ${so(a.qty)}` : a.area))].join(' · ')} onMo={() => mo(l)} />)}
            <p className="dd-mo">{t('didong:kk.ds_tip')}</p>
          </section>
        )}
        {the === 1 && nv.t!.outside.length > 0 && (
          <section className="dd-khoi dd-kk-luu"><h2>{t('didong:kk.ds_ngoai', { n: nv.t!.outside.length })}</h2>
            {nv.t!.outside.map((x, i) => <div key={i} className="dd-kk-ngoai-dong"><span className="dd-ten"><b>{x.name || x.code}</b><span>{[x.name ? x.code : '', x.by, x.note].filter(Boolean).join(' · ')}</span></span><b className="dd-so">{x.qty === null ? '' : so(x.qty)}</b></div>)}
          </section>
        )}
      </main>
      <footer className="dd-chan">{lan1 ? <Link className="dd-nut dd-kk-luu-nut" to={ve}><HinhVe k="quet" co={20} />{t('didong:kk.quet_tiep')}</Link> : <Link className="dd-nut" to={goc}>{t('didong:kk.tiep_tuc')}</Link>}</footer>
    </div>
  );
}

function ManConLai() {
  const t = useChuDiDong();
  const { nv, goc, daDem, kvCuoi } = useKk();
  const con = nv.lines.filter((l) => l.counted === null);
  const kv = nv.t!.mode === 1 ? kvCuoi : '';
  return (
    <div className="dd-trang">
      <DauKk tieuDe={nv.t!.code} phu={t('didong:kk.da_dem_n', { n: daDem, m: nv.lines.length })} ve={goc} />
      <main className="dd-than">
        <LoiBao />
        <div className={`dd-bao dd-kk-mang${con.length ? '' : ' dd-bao-tot'}`} role="status"><b>{con.length ? t('didong:kk.con_tieu_de', { n: con.length }) : t('didong:kk.du_tieu_de')}</b><span>{t(con.length ? 'didong:kk.con_mo_ta' : 'didong:kk.du_mo_ta')}</span></div>
        <DongChua ds={con} kv={kv} />
      </main>
      <footer className="dd-chan"><div className="dd-chan-ngang dd-kk-chan">
        <Link className="dd-nut dd-nut-phu dd-kk-vien" to={kv ? demO(goc, kv) : goc}><HinhVe k="quet" co={20} />{t('didong:kk.quet_tiep')}</Link>
        {con.length ? <button type="button" className="dd-nut dd-nut-xam" disabled title={t('didong:kk.con_nut_tip')}>{t('didong:kk.con_nut', { n: con.length })}</button> : <NutNop />}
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
  const kv = tham.get('kv') ?? '';
  const tenCo = tham.get('ten') ?? '';
  const [ma, setMa] = useState(tham.get('ma') ?? '');
  const [ten, setTen] = useState(tenCo);
  const [sl, setSl] = useState('');
  const [ghiChu, setGhiChu] = useState('');
  const [anh, setAnh] = useState<string[]>([]);
  const [khoaGui] = useState(uid); // một mã cho cả lần nhập: bấm gửi lại không ghi hai dòng
  const ve = kv ? demO(goc, kv) : goc;
  // Có tên trong danh mục (quét ra mã, chỉ là ngoài nhiệm vụ) thì không bắt chụp ảnh.
  const maLa = !tenCo || ma.trim() !== tham.get('ma');
  const n = docSo(sl);
  const lyDo = !ten.trim() ? t('didong:kk.ng_can_ten') : !(n > 0) ? t('didong:kk.ng_can_so') : maLa && !anh.length ? t('didong:kk.can_anh_luu') : !nv.online ? t('didong:kk.ng_can_mang') : '';
  const m = useMutation({
    mutationFn: () => api.post(`${M}/dem/${encodeURIComponent(nv.t!.code)}/ngoai`, { clientId: khoaGui, barcode: ma.trim(), name: ten.trim(), qty: n, note: [kv, ghiChu.trim()].filter(Boolean).join(' · '), photos: anh, device: thietBi() }),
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
          <label className="dd-o dd-o-lon"><span>{t('didong:kk.ghi_chu')}</span><input value={ghiChu} maxLength={400} placeholder={t('didong:kk.ghi_chu_goi_y')} onChange={(e) => setGhiChu(e.target.value)} /></label>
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
