// [2026-12-24 11:12 AM kiennt] NT-HT-007 — GĐ3: Điều chuyển trên điện thoại /m/dieu-chuyen — chờ nhận / đã xuất / đề nghị; nhận hàng kiểm bằng quét mã; lập đề nghị (đóng góp)
/**
 * ============================================================================================================================
 * ĐIỀU CHUYỂN (/m/dieu-chuyen) — theo bản vẽ "Điều chuyển: nhận hàng"
 * ----------------------------------------------------------------------------------------------------------------------------
 * Chờ nhận: phiếu KHO01 đã xuất tới shop → mở, kiểm từng dòng (quét mã / chạm / Đánh dấu đủ các dòng chưa kiểm), sửa số thực nhận, Ghi nhận hàng
 *           = POST /api/v1/kho/transfers/:id/receive y như hộp Nhận hàng của KHO01 (luật ở dieuChuyen.ts).
 * Đã xuất:  phiếu shop đã xuất đi, bên nhận chưa nhận đủ; chạm để xem chi tiết và các lần nhận (chỉ xem).
 * Đề nghị:  đề nghị chuyển kho KHO04 của shop; "+ Đề nghị" lập mới (shop là bên xuất) = POST /api/v1/m/de-nghi-dieu-chuyen/phieu.
 * Quyền như bản máy tính: nhận hàng theo nút receive của KHO01; xem / lập đề nghị theo nút read / create của KHO04.
 * ============================================================================================================================
 */
// [2026-12-29 10:31 PM Nguyễn Văn Thủy] O-NGAY — ô gốc ngày / giờ → NgayInput / GioInput (dd/mm/yyyy, 24 giờ) theo rào o-ngay-goc (đóng góp)
import { NgayInput } from '@/components/NgayInput';
import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import { date, num, today } from '@/lib/format';
import { ckApi, conCho, STATUS_TEXT, type CkDoc } from '@/phan-he/kho/chuyen-kho/api';
import { dnApi, DN_STATUS, type DnStatus } from '@/phan-he/kho/de-nghi/api';
import { GOC_DI_DONG, quyenCua, useChuDiDong } from './khung';
import { BangTin, DauMan, ManCho, Tuyen, laKhongQuyen, useCauLoi, useTenChiNhanh, useTenCn } from './KhungMan';
import { HinhVe } from './HinhVe';
import { QuetCamera } from './QuetCamera';
import { daNhanTheoDong, dongCuaMa, kiemDeNghi, kiemNhan, ngayNhanMacDinh, ngayNhanSomNhat, phieuChoNhan, phieuDaXuat, thanNhan, themMaDeNghi, type DongDeNghi } from './dieuChuyen';

const GOC = `${GOC_DI_DONG}/dieu-chuyen`;
const soNhap = (s: string) => { const n = Number(s.replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : NaN; };
const truNgay = (iso: string, n: number) => { const d = new Date(`${iso}T00:00:00`); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

type Tab = 'cho' | 'xuat' | 'de-nghi';
// [2026-12-24 02:41 PM kiennt] NT-HT-007 — Điều chuyển đúng bản vẽ: tab nằm trong đầu màn, thẻ phiếu, kiểm hàng từng thẻ; xem chi tiết phiếu đã xuất và đề nghị (đóng góp)
const MAU_CK: Record<CkDoc['status'], string> = { draft: '', shipped: 'dd-tt-cam', receiving: 'dd-tt-cam', received: 'dd-tt-xanh', rejected: 'dd-tt-do', cancelled: 'dd-tt-do' };
const MAU_DN: Record<DnStatus, string> = { pending: 'dd-tt-cam', approved: 'dd-tt-lam', converted: 'dd-tt-xanh', rejected: 'dd-tt-do', cancelled: '' };
const Nhan = ({ mau, children }: { mau: string; children: string }) => <span className={`dd-nhan-tt ${mau}`}>{children}</span>;

/** Quyền xem / lập đề nghị chuyển kho như KHO04. */
function useQuyenDn() {
  const { can } = useAuth();
  const co = (nut: string) => { const q = quyenCua('de-nghi-dieu-chuyen.phieu', nut); return !!q && can(q); };
  return { xem: co('read'), lap: co('create') };
}
/** Đề nghị 60 ngày gần nhất của shop. */
function useDeNghi(bat: boolean) {
  const { cn } = useTenCn();
  const homNay = today();
  return useQuery({ queryKey: ['dd-dn', cn, homNay], enabled: !!cn && bat, queryFn: () => dnApi.list({ from: truNgay(homNay, 60), to: homNay, branchCodes: cn }) });
}

export function DieuChuyenDiDong() {
  const t = useChuDiDong();
  const { cn } = useTenCn();
  const tenCua = useTenChiNhanh();
  const [tham, setTham] = useSearchParams();
  const tab = (tham.get('tab') as Tab) || 'cho';
  const quyen = useQuyenDn();
  const q = useQuery({ queryKey: ['dd-ck', 'pending', cn], enabled: !!cn && tab !== 'de-nghi', queryFn: () => ckApi.list({ status: 'pending', branchCodes: cn }) });
  const qDn = useDeNghi(tab === 'de-nghi' && quyen.xem);
  const cauLoi = useCauLoi();
  const ds = tab === 'cho' ? phieuChoNhan(q.data ?? [], cn) : phieuDaXuat(q.data ?? [], cn);
  const thongBao = tham.get('ok');

  return (
    <div className="dd-trang">
      <DauMan tieuDe={t('didong:dc.tieu_de')} phai={quyen.lap && <Link className="dd-vien-nut dd-vien-chinh" to={`${GOC}/de-nghi-moi`}>{t('didong:dc.de_nghi_moi')}</Link>}>
        <div className="dd-tab" role="tablist">
          {(['cho', 'xuat', ...(quyen.xem ? ['de-nghi'] : [])] as Tab[]).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTham({ tab: k })}>{t(`didong:dc.tab_${k.replace('-', '_')}`)}</button>
          ))}
        </div>
      </DauMan>
      <main className="dd-than">
        {thongBao && <div className="dd-bao dd-bao-tot" role="status">{thongBao}</div>}
        {tab !== 'de-nghi' ? (
          <>
            {q.isLoading && <div className="dd-tai">{t('didong:dang_tai')}</div>}
            {q.isError && <div className="dd-bao dd-bao-loi">{cauLoi(q.error)}</div>}
            {q.isSuccess && !ds.length && <p className="dd-mo">{t(tab === 'cho' ? 'didong:dc.cho_rong' : 'didong:dc.xuat_rong')}</p>}
            <ul className="dd-ds">
              {ds.map((d) => {
                const cho = conCho(d);
                return (
                  <li key={d.id}>
                    <Link className="dd-the-phieu" to={`${GOC}/${tab === 'cho' ? 'nhan' : 'xuat'}/${d.id}`}>
                      <div><b>{d.docNo}</b><Nhan mau={MAU_CK[d.status]}>{STATUS_TEXT[d.status]}</Nhan></div>
                      <Tuyen tu={tenCua(d.fromBranchCode)} den={tenCua(d.toBranchCode)} />
                      <span className="dd-dong-phu">{t('didong:dc.xuat_ngay', { ngay: date(d.docDate), n: d.lines.filter((l) => (cho[l.lineKey] ?? 0) > 0).length })}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <>
            {qDn.isLoading && <div className="dd-tai">{t('didong:dang_tai')}</div>}
            {qDn.isError && <div className="dd-bao dd-bao-loi">{cauLoi(qDn.error)}</div>}
            {qDn.isSuccess && !qDn.data.length && <p className="dd-mo">{t('didong:dc.de_nghi_rong')}</p>}
            <ul className="dd-ds">
              {(qDn.data ?? []).map((p) => (
                <li key={p.id}>
                  <Link className="dd-the-phieu" to={`${GOC}/de-nghi/${p.id}`}>
                    <div><b>{p.docNo}</b><Nhan mau={MAU_DN[p.status]}>{DN_STATUS[p.status] ?? p.statusLabel}</Nhan></div>
                    <Tuyen tu={tenCua(p.branchCode)} den={p.toBranchName || p.toBranchCode} />
                    <span className="dd-dong-phu">{date(p.docDate)} · {t('didong:dc.so_dong', { n: p.totalItems })}{p.transfer ? ` · ${p.transfer.docNo}` : ''}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
    </div>
  );
}

/* ------------------------------------------------------------------ xem chi tiết */

/** Phiếu shop đã xuất: xuất / đã nhận / còn chờ từng dòng và các lần nhận. Chỉ xem. */
export function DaXuatDiDong() {
  const t = useChuDiDong();
  const { id = '' } = useParams<{ id: string }>();
  const ve = `${GOC}?tab=xuat`;
  const tenCua = useTenChiNhanh();
  const cauLoi = useCauLoi();
  const q = useQuery({ queryKey: ['dd-ck', 'mot', id], queryFn: () => ckApi.get(id) });
  const deNghi = useDeNghi(useQuyenDn().xem).data?.find((p) => p.transfer && String(p.transfer.id) === id);
  const d = q.data;
  if (!d) return <ManCho tieuDe={t('didong:dc.tieu_de')} ve={ve} loi={q.isError ? cauLoi(q.error) : undefined} />;
  const cho = conCho(d);
  const nhan = daNhanTheoDong(d);
  return (
    <div className="dd-trang">
      <DauMan tieuDe={d.docNo} ve={ve} phai={<Nhan mau={MAU_CK[d.status]}>{STATUS_TEXT[d.status]}</Nhan>} />
      <main className="dd-than">
        <section className="dd-khoi">
          <Tuyen tu={tenCua(d.fromBranchCode)} den={tenCua(d.toBranchCode)} />
          <BangTin dong={[[t('didong:dc.ngay_xuat'), date(d.docDate)], [t('didong:dc.kho_xuat'), d.fromWarehouse], [t('didong:dc.kho_nhan'), d.toWarehouse], [t('didong:dc.theo_de_nghi'), deNghi?.docNo], [t('didong:dc.ghi_chu'), d.note]]} />
        </section>
        <h2 className="dd-muc">{t('didong:dc.hang_chuyen', { n: d.lines.length })}</h2>
        <ul className="dd-ds">
          {d.lines.map((l) => {
            const lo = l.lotNo || (d.outLots?.[l.lineKey] ?? []).map((x) => x.lotNo).filter(Boolean).join(', ');
            const con = d.receipts?.length ? cho[l.lineKey] ?? 0 : Math.max(0, l.qty - (nhan[l.lineKey] ?? 0));
            return (
              <li key={l.lineKey} className="dd-the-hang dd-the-doc">
                <span className="dd-ten"><b>{l.name || l.sku}</b><span>{[l.sku, l.unit, lo && t('didong:nm.lo', { lo })].filter(Boolean).join(' · ')}</span></span>
                <span className="dd-ba">
                  <span>{t('didong:dc.xuat')}<b>{num(l.qty)}</b></span>
                  <span>{t('didong:dc.da_nhan_so')}<b className="dd-xanh">{num(nhan[l.lineKey] ?? 0)}</b></span>
                  <span>{t('didong:dc.con_cho_so')}<b className={con ? 'dd-cam' : undefined}>{num(con)}</b></span>
                </span>
              </li>
            );
          })}
        </ul>
        {!!d.receipts?.length && (
          <>
            <h2 className="dd-muc">{t('didong:dc.lan_nhan', { n: d.receipts.length })}</h2>
            <ul className="dd-ds">
              {d.receipts.map((r) => (
                <li key={r.n} className="dd-the-phieu">
                  <div><b>{date(r.date)}{r.kind === 'settle' ? ` · ${t('didong:dc.bien_ban')}` : ''}</b><span>{num(r.lines.reduce((a, l) => a + l.qty, 0))}</span></div>
                  <span className="dd-dong-phu">{[r.by, r.note].filter(Boolean).join(' · ')}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
    </div>
  );
}

/** Đề nghị chuyển kho của shop. Chỉ xem. */
export function DeNghiChiTietDiDong() {
  const t = useChuDiDong();
  const { id = '' } = useParams<{ id: string }>();
  const ve = `${GOC}?tab=de-nghi`;
  const tenCua = useTenChiNhanh();
  const cauLoi = useCauLoi();
  const quyen = useQuyenDn();
  const q = useDeNghi(quyen.xem);
  const p = q.data?.find((x) => String(x.id) === id);
  if (!p) return <ManCho tieuDe={t('didong:dc.de_nghi_tieu_de')} ve={ve} loi={!quyen.xem ? t('didong:chung.khong_quyen') : q.isError ? cauLoi(q.error) : q.isSuccess ? t('didong:dc.khong_thay_de_nghi') : undefined} />;
  return (
    <div className="dd-trang">
      <DauMan tieuDe={p.docNo} ve={ve} phai={<Nhan mau={MAU_DN[p.status]}>{DN_STATUS[p.status] ?? p.statusLabel}</Nhan>} />
      <main className="dd-than">
        <section className="dd-khoi">
          <Tuyen tu={tenCua(p.branchCode)} den={p.toBranchName || p.toBranchCode} />
          <BangTin dong={[
            [t('didong:dc.ngay_de_nghi'), date(p.docDate)], [t('didong:dc.kho_nhan'), p.toWarehouseCode], [t('didong:dc.nguoi_lap'), p.staffName || p.createdByName],
            [t('didong:dc.ghi_chu'), p.note], [t('didong:dc.ly_do'), p.rejectReason || p.cancelReason], [t('didong:dc.nguoi_duyet'), p.decidedByName],
            [t('didong:dc.phieu_chuyen'), p.transfer?.docNo ?? t('didong:dc.chua_lap')],
          ]} />
        </section>
        <h2 className="dd-muc">{t('didong:dc.hang_de_nghi_n', { n: p.lines.length })}</h2>
        <ul className="dd-ds">
          {p.lines.map((l) => (
            <li key={l.lineKey} className="dd-the-hang"><span className="dd-ten"><b>{l.name || l.sku}</b><span>{[l.sku, l.unit, l.lotNo && t('didong:nm.lo', { lo: l.lotNo }), l.note].filter(Boolean).join(' · ')}</span></span><span className="dd-so">{num(l.qty)}</span></li>
          ))}
        </ul>
      </main>
    </div>
  );
}

/* ------------------------------------------------------------------ nhận hàng */

export function NhanHangDiDong() {
  const t = useChuDiDong();
  const { id = '' } = useParams<{ id: string }>();
  const q = useQuery({ queryKey: ['dd-ck', 'mot', id], queryFn: () => ckApi.get(id) });
  const cauLoi = useCauLoi();
  if (!q.data) return <ManCho tieuDe={t('didong:dc.nhan_tieu_de')} ve={GOC} loi={q.isError ? cauLoi(q.error) : undefined} />;
  return <NhanHangForm key={q.data.rev ?? q.data.id} doc={q.data} />;
}

function NhanHangForm({ doc }: { doc: CkDoc }) {
  const t = useChuDiDong();
  const nav = useNavigate();
  const qc = useQueryClient();
  const cauLoi = useCauLoi();
  const tenCua = useTenChiNhanh();
  const cho = useMemo(() => conCho(doc), [doc]);
  const dong = doc.lines.filter((l) => (cho[l.lineKey] ?? 0) > 0);
  const [nhan, setNhan] = useState<Record<string, number>>(() => Object.fromEntries(doc.lines.map((l) => [l.lineKey, cho[l.lineKey] ?? 0])));
  const [go, setGo] = useState<Record<string, string>>({});
  const [daKiem, setDaKiem] = useState<Set<string>>(() => new Set());
  const [mo, setMo] = useState<string | null>(null);
  const [ghiChu, setGhiChu] = useState('');
  const [ngay, setNgay] = useState(() => ngayNhanMacDinh(doc, today()));
  const [quetMo, setQuetMo] = useState(false);
  const [baoQuet, setBaoQuet] = useState('');
  const kiem = kiemNhan(doc, nhan, daKiem, ghiChu, ngay);
  const m = useMutation({
    mutationFn: () => ckApi.receive(doc.id, thanNhan(doc, nhan, ghiChu, ngay)),
    onSuccess: (d) => { void qc.invalidateQueries({ queryKey: ['dd-ck'] }); nav(`${GOC}?ok=${encodeURIComponent(t('didong:dc.da_nhan', { so: d.docNo }))}`, { replace: true }); },
  });
  const kiemDong = (k: string) => setDaKiem((s) => new Set(s).add(k));
  const quet = (x: string) => {
    setQuetMo(false);
    const k = dongCuaMa(doc, x, daKiem);
    if (!k) { setBaoQuet(t('didong:dc.quet_khong_co', { ma: x })); return; }
    setBaoQuet('');
    setMo(k);
    kiemDong(k);
  };
  // [2026-12-24 05:12 PM kiennt] NT-HT-007 — dòng đã kiểm lên trước, nút "Đánh dấu đủ" chỉ cho dòng chưa kiểm, nút cuối màn báo còn mấy dòng (đóng góp)
  const chuaKiem = dong.filter((l) => !daKiem.has(l.lineKey));
  const oChua = useRef<HTMLDivElement>(null);
  const danhDau = () => setDaKiem(new Set(dong.map((l) => l.lineKey)));
  const conDong = kiem.loi === 'chua_kiem' || (kiem.loi === 'chua_co_so' && chuaKiem.length > 0);
  const lyDo = kiem.loi ? t(`didong:dc.loi_${kiem.loi}`) : undefined;

  return (
    <div className="dd-trang">
      <DauMan tieuDe={t('didong:dc.nhan_tieu_de')} ve={GOC} />
      <main className="dd-than">
        <section className="dd-khoi">
          <div className="dd-muc-hang"><b className="dd-so">{doc.docNo}</b><Nhan mau={MAU_CK[doc.status]}>{STATUS_TEXT[doc.status]}</Nhan></div>
          <Tuyen tu={tenCua(doc.fromBranchCode)} den={`${tenCua(doc.toBranchCode)}${doc.toWarehouse ? ` · ${doc.toWarehouse}` : ''}`} />
          <p className="dd-mo">{t('didong:dc.xuat_ngay', { ngay: date(doc.docDate), n: dong.length })}</p>
        </section>
        <div className="dd-muc-hang">
          <h2 className="dd-muc">{t('didong:dc.kiem_hang', { da: dong.filter((l) => daKiem.has(l.lineKey)).length, tong: dong.length })}</h2>
          <button type="button" className="dd-nut-nho dd-nut-kiem" onClick={() => setQuetMo(true)}><HinhVe k="quet" co={16} />{t('didong:dc.quet_kiem')}</button>
        </div>
        {baoQuet && <div className="dd-bao" role="status">{baoQuet}</div>}
        {[dong.filter((l) => daKiem.has(l.lineKey)), chuaKiem].map((nhom, i) => nhom.length > 0 && <div key={i} ref={i ? oChua : undefined} className="dd-nhom-kiem">
          {i === 1 && <div className="dd-muc-hang"><h3>{t('didong:dc.chua_kiem_n', { n: nhom.length })}</h3><button type="button" className="dd-nut-chu" onClick={danhDau}>{t('didong:dc.danh_dau_du', { n: nhom.length })}</button></div>}
        <ul className="dd-ds">
          {nhom.map((l) => {
            const c = cho[l.lineKey] ?? 0;
            const v = nhan[l.lineKey] ?? 0;
            const lech = Math.round((v - c) * 10000) / 10000;
            const da = daKiem.has(l.lineKey);
            const rong = da && (lech !== 0 || mo === l.lineKey);
            return (
              <li key={l.lineKey} className={`dd-the-hang dd-the-doc${da && lech ? ' dd-lech' : ''}`}>
                <button type="button" className="dd-nhan-dau" onClick={() => { kiemDong(l.lineKey); setMo(mo === l.lineKey ? null : l.lineKey); }} title={t('didong:dc.cham_kiem')}>
                  <span className={`dd-kiem${!da ? '' : lech ? ' dd-kiem-lech' : ' dd-kiem-du'}`} aria-hidden="true">{!da ? null : lech ? '!' : <HinhVe k="tich" co={16} net={3} />}</span>
                  <span className="dd-ten"><b>{l.name || l.sku}</b><span>{l.sku} · {t(doc.status === 'receiving' ? 'didong:dc.con_cho' : 'didong:dc.xuat_n', { n: num(c), dvt: l.unit })}</span></span>
                  {!da ? <span className="dd-mo">{t('didong:dc.chua_kiem')}</span> : !rong && <span className="dd-so">{num(v)}</span>}
                </button>
                {rong && (
                  <div className="dd-thuc-nhan">
                    <label>{t('didong:dc.thuc_nhan')}
                      <input inputMode="decimal" value={go[l.lineKey] ?? String(v)}
                        onChange={(e) => { const s = e.target.value; setGo((g) => ({ ...g, [l.lineKey]: s })); const n = soNhap(s); setNhan((x) => ({ ...x, [l.lineKey]: Number.isNaN(n) ? 0 : n })); setMo(l.lineKey); }} />
                    </label>
                    {lech !== 0 && <span>{t('didong:dc.chenh', { n: (lech > 0 ? '+' : '') + num(lech) })}</span>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        </div>)}
        <div className="dd-hai-lech">
          <label className="dd-o">{t('didong:dc.ngay_nhan')}<NgayInput value={ngay} min={ngayNhanSomNhat(doc)} onChange={(e) => setNgay(e.target.value)} /></label>
          <label className={kiem.thieu ? 'dd-o dd-o-can' : 'dd-o'}>{t(kiem.thieu ? 'didong:dc.ghi_chu_bat_buoc' : 'didong:dc.ghi_chu')}<input maxLength={500} value={ghiChu} onChange={(e) => setGhiChu(e.target.value)} /></label>
        </div>
        {m.isError && <div className="dd-bao dd-bao-loi">{cauLoi(m.error)}</div>}
      </main>
      <footer className="dd-chan">
        {conDong
          ? <button type="button" className="dd-nut dd-nut-xam" onClick={() => oChua.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>{t('didong:dc.con_chua_kiem', { n: chuaKiem.length })}</button>
          : <button type="button" className="dd-nut" disabled={!!kiem.loi || m.isPending} title={m.isPending ? t('didong:chung.dang_ghi') : lyDo} onClick={() => m.mutate()}>{t('didong:dc.ghi_nhan')}</button>}
        {!conDong && lyDo && <span className="dd-mo">{lyDo}</span>}
      </footer>
      {quetMo && <QuetCamera onDong={() => setQuetMo(false)} onMa={quet} />}
    </div>
  );
}

/* ------------------------------------------------------------------ lập đề nghị */

export function DeNghiMoiDiDong() {
  const t = useChuDiDong();
  const nav = useNavigate();
  const qc = useQueryClient();
  const cauLoi = useCauLoi();
  const { cn } = useTenCn();
  const dm = useQuery({ queryKey: ['dd-dn', 'danh-muc', cn], enabled: !!cn, queryFn: () => dnApi.danhMuc(cn) });
  const [benNhan, setBenNhan] = useState('');
  const [khoNhan, setKhoNhan] = useState('');
  const [ghiChu, setGhiChu] = useState('');
  const [dong, setDong] = useState<DongDeNghi[]>([]);
  const [go, setGo] = useState<Record<string, string>>({});
  const [quetMo, setQuetMo] = useState(false);
  const skus = dong.map((x) => x.sku);
  const hang = useQuery({ queryKey: ['dd-dn', 'hang', cn, skus.join(',')], enabled: !!cn && skus.length > 0, queryFn: () => dnApi.hang(cn, skus) });
  const info = new Map((hang.data ?? []).map((h) => [h.sku.toUpperCase(), h]));
  const dongDu = dong.map((x) => { const h = info.get(x.sku.toUpperCase()); return h ? { ...x, sku: h.sku, name: h.name, unit: h.unit, ton: h.stock } : x; });
  const khongCo = hang.isSuccess ? dongDu.filter((x) => !info.has(x.sku.toUpperCase())).map((x) => x.sku) : [];
  const loi = khongCo.length ? 'khong_co_ma' : kiemDeNghi(benNhan, dongDu);
  const khoCuaBen = (dm.data?.receiveWarehouses ?? []).filter((w) => w.branchCode === benNhan);
  const m = useMutation({
    mutationFn: () => dnApi.save({ branchCode: cn, toBranchCode: benNhan, toWarehouseCode: khoNhan || undefined, note: ghiChu.trim() || undefined, source: 'ketoan', lines: dongDu.map((x) => ({ sku: x.sku, name: x.name, unit: x.unit, qty: x.qty })) }),
    onSuccess: (p) => { void qc.invalidateQueries({ queryKey: ['dd-dn'] }); nav(`${GOC}?tab=de-nghi&ok=${encodeURIComponent(t('didong:dc.da_gui_de_nghi', { so: p.docNo }))}`, { replace: true }); },
  });
  return (
    <div className="dd-trang">
      <DauMan tieuDe={t('didong:dc.de_nghi_tieu_de')} ve={`${GOC}?tab=de-nghi`} />
      <main className="dd-than">
        {dm.isError && <div className="dd-bao dd-bao-loi">{laKhongQuyen(dm.error) ? t('didong:chung.khong_quyen') : cauLoi(dm.error)}</div>}
        <section className="dd-khoi">
          <label className="dd-o"><span>{t('didong:dc.chi_nhanh_nhan')} <span className="dd-sao">*</span></span>
            <select value={benNhan} onChange={(e) => { const c = e.target.value; setBenNhan(c); const ws = (dm.data?.receiveWarehouses ?? []).filter((w) => w.branchCode === c); setKhoNhan(ws.find((w) => w.isDefault)?.code ?? (ws.length === 1 ? ws[0]!.code : '')); }}>
              <option value="">{t('didong:dc.chon_chi_nhanh_nhan')}</option>
              {(dm.data?.receiveBranches ?? []).map((b) => <option key={b.code} value={b.code}>{b.code} · {b.name}</option>)}
            </select>
          </label>
          {khoCuaBen.length > 1 && (
            <label className="dd-o">{t('didong:dc.kho_nhap')}
              <select value={khoNhan} onChange={(e) => setKhoNhan(e.target.value)}>
                <option value="">{t('didong:dc.kho_mac_dinh')}</option>
                {khoCuaBen.map((w) => <option key={w.code} value={w.code}>{w.code} · {w.name}</option>)}
              </select>
            </label>
          )}
          <label className="dd-o">{t('didong:dc.ghi_chu')}<input maxLength={500} value={ghiChu} onChange={(e) => setGhiChu(e.target.value)} /></label>
        </section>
        <div className="dd-muc-hang">
          <h2 className="dd-muc">{t('didong:dc.hang_de_nghi_n', { n: dong.length })}</h2>
          <button type="button" className="dd-nut-nho dd-nut-kiem" onClick={() => setQuetMo(true)}><HinhVe k="quet" co={16} />{t('didong:chung.quet_them')}</button>
        </div>
        <ul className="dd-ds">
          {dongDu.map((x, k) => {
            const vuot = x.ton !== null && x.qty > x.ton;
            const sai = khongCo.includes(x.sku);
            return (
              <li key={`${x.sku}-${k}`} className={`dd-the-hang${vuot || sai ? ' dd-lech' : ''}`}>
                <span className="dd-ten"><b>{x.name || x.sku}</b><span>{x.sku}{x.ton !== null ? ` · ${t('didong:dc.ton_shop', { n: num(x.ton), dvt: x.unit })}` : ''}{sai ? ` · ${t('didong:dc.khong_co_ma')}` : ''}</span></span>
                <label className="dd-thuc-nhan">
                  <input inputMode="decimal" value={go[x.sku] ?? String(x.qty)} aria-label={t('didong:dc.so_luong')}
                    onChange={(e) => { const s = e.target.value; setGo((g) => ({ ...g, [x.sku]: s })); const n = soNhap(s); setDong((d) => d.map((y) => (y.sku === x.sku ? { ...y, qty: Number.isNaN(n) ? 0 : n } : y))); }} />
                </label>
                <button type="button" className="dd-bo" aria-label={t('didong:chung.bo')} title={t('didong:chung.bo')} onClick={() => setDong((d) => d.filter((y) => y.sku !== x.sku))}>×</button>
              </li>
            );
          })}
        </ul>
        {!dong.length && <button type="button" className="dd-trong" onClick={() => setQuetMo(true)}>{t('didong:chung.quet_hoac_go')}</button>}
        {m.isError && <div className="dd-bao dd-bao-loi">{cauLoi(m.error)}</div>}
      </main>
      <footer className="dd-chan">
        <button type="button" className="dd-nut" disabled={!!loi || m.isPending || hang.isFetching} title={m.isPending ? t('didong:chung.dang_ghi') : hang.isFetching ? t('didong:dang_tai') : loi ? t(`didong:dc.loi_dn_${loi}`) : undefined} onClick={() => m.mutate()}>{t('didong:dc.gui_de_nghi')}</button>
      </footer>
      {quetMo && <QuetCamera onDong={() => setQuetMo(false)} onMa={(x) => { setQuetMo(false); setGo((g) => { const { [x]: _bo, ...con } = g; return con; }); setDong((d) => themMaDeNghi(d, x)); }} />}
    </div>
  );
}
