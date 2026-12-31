// [2026-12-24 11:12 AM kiennt] NT-HT-007 — GĐ3: Điều chuyển trên điện thoại /m/dieu-chuyen — chờ nhận / đã xuất / đề nghị; nhận hàng kiểm bằng quét mã; lập đề nghị (đóng góp)
/**
 * ============================================================================================================================
 * ĐIỀU CHUYỂN (/m/dieu-chuyen) — theo bản vẽ "Điều chuyển: nhận hàng"
 * ----------------------------------------------------------------------------------------------------------------------------
 * Hai tab Phiếu chuyển · Đề nghị. Phiếu chuyển gồm cả phiếu đi và phiếu đến, 3 tháng gần đây cộng mọi phiếu chưa nhận xong; phiếu chờ mình nhận xếp trước.
 * Chờ nhận: phiếu KHO01 đã xuất tới shop → mở, kiểm từng dòng (quét mã / chạm / Đánh dấu đủ các dòng chưa kiểm), sửa số thực nhận, Ghi nhận hàng
 *           = POST /api/v1/kho/transfers/:id/receive y như hộp Nhận hàng của KHO01 (luật ở dieuChuyen.ts).
 * Phiếu khác: chạm để xem chi tiết và các lần nhận (chỉ xem); phiếu nháp duyệt xuất ở KHO01 trên máy tính.
 * Đề nghị:  đề nghị chuyển kho KHO04 của shop. "+ Tạo phiếu" mở màn 3a (LapPhieuDiDong): Chuyển hàng đi / Xin hàng về.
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
import { ckApi, conCho, type CkDoc } from '@/phan-he/kho/chuyen-kho/api';
import { dnApi, DN_STATUS, type DnStatus } from '@/phan-he/kho/de-nghi/api';
import { GOC_DI_DONG, quyenCua, useChuDiDong } from './khung';
import { BangTin, DauMan, ManCho, Tuyen, useCauLoi, useTenChiNhanh, useTenCn } from './KhungMan';
import { HinhVe } from './HinhVe';
import { QuetCamera } from './QuetCamera';
import { choCnNhan, daNhanTheoDong, dongCuaMa, kiemNhan, ngayNhanMacDinh, ngayNhanSomNhat, phieuCuaChiNhanh, thanNhan, thieuCua } from './dieuChuyen';
import { KY_3_THANG, khoangKy } from './nhapMua';

const GOC = `${GOC_DI_DONG}/dieu-chuyen`;
const soNhap = (s: string) => { const n = Number(s.replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : NaN; };
const truNgay = (iso: string, n: number) => { const d = new Date(`${iso}T00:00:00`); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

type Tab = 'phieu' | 'de-nghi';
// [2026-12-24 02:41 PM kiennt] NT-HT-007 — Điều chuyển đúng bản vẽ: tab nằm trong đầu màn, thẻ phiếu, kiểm hàng từng thẻ; xem chi tiết phiếu đã xuất và đề nghị (đóng góp)
const MAU_CK: Record<CkDoc['status'], string> = { draft: '', shipped: 'dd-tt-cam', receiving: 'dd-tt-cam', received: 'dd-tt-xanh', rejected: 'dd-tt-do', cancelled: 'dd-tt-do' };
const MAU_DN: Record<DnStatus, string> = { pending: 'dd-tt-cam', approved: 'dd-tt-lam', converted: 'dd-tt-xanh', rejected: 'dd-tt-do', cancelled: '' };
const Nhan = ({ mau, children }: { mau: string; children: string }) => <span className={`dd-nhan-tt ${mau}`}>{children}</span>;
/** Trạng thái phiếu chuyển, chữ ngắn vừa thẻ điện thoại; phiếu đã xuất: nơi nhận thấy "Chờ nhận", nơi gửi thấy "Đã xuất". */
function NhanCk({ d, cn }: { d: Pick<CkDoc, 'status' | 'toBranchCode' | 'adjust'>; cn: string }) {
  const t = useChuDiDong();
  return <Nhan mau={d.adjust ? 'dd-tt-cam' : MAU_CK[d.status]}>{t(d.adjust ? 'didong:dc.tt_adjust' : d.status === 'shipped' && d.toBranchCode === cn ? 'didong:dc.tt_cho_nhan' : `didong:dc.tt_${d.status}`)}</Nhan>;
}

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
  const quyen = useQuyenDn();
  const tab: Tab = tham.get('tab') === 'de-nghi' && quyen.xem ? 'de-nghi' : 'phieu';
  // [2026-12-30 04:28 PM kiennt] NT-HT-007 — "+ Tạo phiếu" mở màn 3a (thay "+ Đề nghị" lập ngược chiều): hiện khi lập được phiếu chuyển kho hoặc đề nghị (đóng góp)
  const { can } = useAuth();
  const ckTao = quyenCua('kho.chuyen-kho', 'create');
  const coTao = quyen.lap || (!!ckTao && can(ckTao));
  // [2026-12-30 04:28 PM kiennt] NT-HT-007 — sát bản vẽ đợt 1: hai tab Phiếu chuyển · Đề nghị; phiếu 3 tháng gần đây cộng mọi phiếu chưa nhận xong dù cũ hơn (đóng góp)
  const tu = khoangKy(KY_3_THANG, today()).from;
  const qCho = useQuery({ queryKey: ['dd-ck', 'pending', cn], enabled: !!cn && tab === 'phieu', queryFn: () => ckApi.list({ status: 'pending', branchCodes: cn }) });
  const qGan = useQuery({ queryKey: ['dd-ck', 'gan-day', cn, tu], enabled: !!cn && tab === 'phieu', queryFn: () => ckApi.list({ from: tu, branchCodes: cn }) });
  const qDn = useDeNghi(tab === 'de-nghi');
  const cauLoi = useCauLoi();
  const loi = qCho.error ?? qGan.error;
  const ds = phieuCuaChiNhanh([...(qGan.data ?? []), ...(qCho.data ?? [])], cn);
  const thongBao = tham.get('ok');

  return (
    <div className="dd-trang">
      <DauMan tieuDe={t('didong:dc.tieu_de')} phai={coTao && <Link className="dd-vien-nut dd-vien-chinh" to={`${GOC}/tao${tab === 'de-nghi' ? '?kieu=ve' : ''}`}>{t('didong:dc.tao_phieu')}</Link>}>
        <div className="dd-tab" role="tablist">
          {(['phieu', ...(quyen.xem ? ['de-nghi'] : [])] as Tab[]).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTham(k === 'phieu' ? {} : { tab: k })}>{t(`didong:dc.tab_${k.replace('-', '_')}`)}</button>
          ))}
        </div>
      </DauMan>
      <main className="dd-than">
        {thongBao && <div className="dd-bao dd-bao-tot" role="status">{thongBao}</div>}
        {tab === 'phieu' ? (
          <>
            {(qCho.isLoading || qGan.isLoading) && <div className="dd-tai">{t('didong:dang_tai')}</div>}
            {!!loi && <div className="dd-bao dd-bao-loi">{cauLoi(loi)}</div>}
            {qCho.isSuccess && qGan.isSuccess && !ds.length && <p className="dd-mo">{t('didong:dc.phieu_rong')}</p>}
            <ul className="dd-ds">
              {ds.map((d) => {
                const den = d.toBranchCode === cn;
                const thieu = thieuCua(d);
                return (
                  <li key={d.id}>
                    <Link className="dd-the-phieu" to={`${GOC}/${choCnNhan(d, cn) ? 'nhan' : 'xuat'}/${d.id}`}>
                      <div><b>{d.docNo}</b><NhanCk d={d} cn={cn} /></div>
                      <span>{t(den ? 'didong:dc.tu_noi' : 'didong:dc.den_noi', { noi: tenCua(den ? d.fromBranchCode : d.toBranchCode) })}</span>
                      <span className="dd-dong-phu">{date(d.docDate)} · {t('didong:dc.so_dong', { n: d.lines.length })}{thieu.n > 0 && <em> · {t('didong:dc.thieu_n', { n: num(thieu.n), dvt: thieu.dvt }).trim()}</em>}</span>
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
                    <span>{p.toBranchCode === cn ? t('didong:dc.tu_noi', { noi: tenCua(p.branchCode) }) : t('didong:dc.den_noi', { noi: p.toBranchName || p.toBranchCode })}</span>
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

/** Chi tiết một phiếu chuyển: xuất / đã nhận / còn chờ từng dòng và các lần nhận; phiếu chưa xuất hoặc đã bỏ chỉ có số lượng. Chỉ xem. */
export function DaXuatDiDong() {
  const t = useChuDiDong();
  const { id = '' } = useParams<{ id: string }>();
  const ve = GOC;
  const { cn } = useTenCn();
  const tenCua = useTenChiNhanh();
  const cauLoi = useCauLoi();
  const q = useQuery({ queryKey: ['dd-ck', 'mot', id], queryFn: () => ckApi.get(id) });
  const deNghi = useDeNghi(useQuyenDn().xem).data?.find((p) => p.transfer && String(p.transfer.id) === id);
  const d = q.data;
  if (!d) return <ManCho tieuDe={t('didong:dc.tieu_de')} ve={ve} loi={q.isError ? cauLoi(q.error) : undefined} />;
  const cho = conCho(d);
  const nhan = daNhanTheoDong(d);
  const coXuat = d.status === 'shipped' || d.status === 'receiving' || d.status === 'received';
  return (
    <div className="dd-trang">
      <DauMan tieuDe={d.docNo} ve={ve} phai={<NhanCk d={d} cn={cn} />} />
      <main className="dd-than">
        <section className="dd-khoi">
          <Tuyen tu={tenCua(d.fromBranchCode)} den={tenCua(d.toBranchCode)} />
          <BangTin dong={[[t('didong:dc.ngay_xuat'), date(d.docDate)], [t('didong:dc.kho_xuat'), d.fromWarehouse], [t('didong:dc.kho_nhan'), d.toWarehouse], [t('didong:dc.theo_de_nghi'), deNghi?.docNo], [t('didong:dc.ghi_chu'), d.note]]} />
        </section>
        {d.status === 'draft' && <div className="dd-bao">{t('didong:dc.nhap_may_tinh')}</div>}
        <h2 className="dd-muc">{t('didong:dc.hang_chuyen', { n: d.lines.length })}</h2>
        <ul className="dd-ds">
          {d.lines.map((l) => {
            const lo = l.lotNo || (d.outLots?.[l.lineKey] ?? []).map((x) => x.lotNo).filter(Boolean).join(', ');
            const con = d.receipts?.length ? cho[l.lineKey] ?? 0 : Math.max(0, l.qty - (nhan[l.lineKey] ?? 0));
            return (
              <li key={l.lineKey} className="dd-the-hang dd-the-doc">
                <span className="dd-ten"><b>{l.name || l.sku}</b><span>{[l.sku, l.unit, lo && t('didong:nm.lo', { lo })].filter(Boolean).join(' · ')}</span></span>
                {!coXuat ? <span className="dd-ba"><span>{t('didong:dc.so_luong')}<b>{num(l.qty)}</b></span></span> : <span className="dd-ba">
                  <span>{t('didong:dc.xuat')}<b>{num(l.qty)}</b></span>
                  <span>{t('didong:dc.da_nhan_so')}<b className="dd-xanh">{num(nhan[l.lineKey] ?? 0)}</b></span>
                  <span>{t('didong:dc.con_cho_so')}<b className={con ? 'dd-cam' : undefined}>{num(con)}</b></span>
                </span>}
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
          <div className="dd-muc-hang"><b className="dd-so">{doc.docNo}</b><NhanCk d={doc} cn={doc.toBranchCode} /></div>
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
