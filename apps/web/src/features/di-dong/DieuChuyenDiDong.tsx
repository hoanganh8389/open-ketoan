// [2026-12-24 11:12 AM kiennt] NT-HT-007 — GĐ3: Điều chuyển trên điện thoại /m/dieu-chuyen — chờ nhận / đã xuất / đề nghị; nhận hàng kiểm bằng quét mã; lập đề nghị (đóng góp)
/**
 * ============================================================================================================================
 * ĐIỀU CHUYỂN (/m/dieu-chuyen) — theo bản vẽ "Điều chuyển: nhận hàng"
 * ----------------------------------------------------------------------------------------------------------------------------
 * Chờ nhận: phiếu KHO01 đã xuất tới shop → mở, kiểm từng dòng (quét mã / chạm / Nhận đủ), sửa số thực nhận, Ghi nhận hàng
 *           = POST /api/v1/kho/transfers/:id/receive y như hộp Nhận hàng của KHO01 (luật ở dieuChuyen.ts).
 * Đã xuất:  phiếu shop đã xuất đi, bên nhận chưa nhận đủ (chỉ xem).
 * Đề nghị:  đề nghị chuyển kho KHO04 của shop; "+ Đề nghị" lập mới (shop là bên xuất) = POST /api/v1/m/de-nghi-dieu-chuyen/phieu.
 * Quyền như bản máy tính: nhận hàng theo nút receive của KHO01; xem / lập đề nghị theo nút read / create của KHO04.
 * ============================================================================================================================
 */
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import { date, num, today } from '@/lib/format';
import { ckApi, conCho, STATUS_TEXT, type CkDoc } from '@/phan-he/kho/chuyen-kho/api';
import { dnApi, DN_STATUS } from '@/phan-he/kho/de-nghi/api';
import { GOC_DI_DONG, quyenCua, useChuDiDong } from './khung';
import { DauMan, laKhongQuyen, useCauLoi, useTenCn } from './KhungMan';
import { OMaHang } from './OMaHang';
// [2026-12-24 02:15 PM kiennt] NT-HT-007 — bổ sung: thanh dưới Trang chủ · Tồn · Quét · Phiếu · Tôi (đóng góp)
import { ThanhDuoi } from './TrangChuDiDong';
import { dongCuaMa, kiemDeNghi, kiemNhan, ngayNhanMacDinh, ngayNhanSomNhat, phieuChoNhan, phieuDaXuat, thanNhan, themMaDeNghi, type DongDeNghi } from './dieuChuyen';

const GOC = `${GOC_DI_DONG}/dieu-chuyen`;
const soNhap = (s: string) => { const n = Number(s.replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : NaN; };
const truNgay = (iso: string, n: number) => { const d = new Date(`${iso}T00:00:00`); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

type Tab = 'cho' | 'xuat' | 'de-nghi';

export function DieuChuyenDiDong() {
  const t = useChuDiDong();
  const { can } = useAuth();
  const { cn, tenCn } = useTenCn();
  const [tham, setTham] = useSearchParams();
  const tab = (tham.get('tab') as Tab) || 'cho';
  const xemDn = !!quyenCua('de-nghi-dieu-chuyen.phieu', 'read') && can(quyenCua('de-nghi-dieu-chuyen.phieu', 'read')!);
  const lapDn = !!quyenCua('de-nghi-dieu-chuyen.phieu', 'create') && can(quyenCua('de-nghi-dieu-chuyen.phieu', 'create')!);
  const q = useQuery({ queryKey: ['dd-ck', 'pending', cn], enabled: !!cn && tab !== 'de-nghi', queryFn: () => ckApi.list({ status: 'pending', branchCodes: cn }) });
  const homNay = today();
  const qDn = useQuery({ queryKey: ['dd-dn', cn, homNay], enabled: !!cn && tab === 'de-nghi' && xemDn, queryFn: () => dnApi.list({ from: truNgay(homNay, 60), to: homNay, branchCodes: cn }) });
  const cauLoi = useCauLoi();
  const ds = tab === 'cho' ? phieuChoNhan(q.data ?? [], cn) : phieuDaXuat(q.data ?? [], cn);
  const thongBao = tham.get('ok');

  return (
    <div className="dd-trang">
      <DauMan tieuDe={t('didong:dc.tieu_de')} phai={lapDn ? <Link className="dd-nut-nho" to={`${GOC}/de-nghi-moi`}>{t('didong:dc.de_nghi_moi')}</Link> : tenCn} />
      <nav className="dd-tab" role="tablist">
        {(['cho', 'xuat', ...(xemDn ? ['de-nghi'] : [])] as Tab[]).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'dd-tab-chon' : ''} onClick={() => setTham({ tab: k })}>{t(`didong:dc.tab_${k.replace('-', '_')}`)}</button>
        ))}
      </nav>
      <main className="dd-than">
        {thongBao && <div className="dd-bao dd-bao-tot" role="status">{thongBao}</div>}
        {tab !== 'de-nghi' && (
          <>
            {q.isLoading && <div className="dd-tai">{t('didong:dang_tai')}</div>}
            {q.isError && <div className="dd-bao dd-bao-loi">{cauLoi(q.error)}</div>}
            {q.isSuccess && !ds.length && <p className="dd-mo">{t(tab === 'cho' ? 'didong:dc.cho_rong' : 'didong:dc.xuat_rong')}</p>}
            <ul className="dd-ds-the">
              {ds.map((d) => {
                const cho = conCho(d);
                const con = d.lines.filter((l) => (cho[l.lineKey] ?? 0) > 0).length;
                const noiDung = (
                  <>
                    <div className="dd-the-dau"><b>{d.docNo}</b><span className="dd-the">{STATUS_TEXT[d.status]}</span></div>
                    <div>{d.fromBranchCode} → {d.toBranchCode}</div>
                    <div className="dd-mo">{t('didong:dc.xuat_ngay', { ngay: date(d.docDate), n: con })}</div>
                  </>
                );
                return <li key={d.id}>{tab === 'cho' ? <Link className="dd-the-dong" to={`${GOC}/nhan/${d.id}`}>{noiDung}</Link> : <div className="dd-the-dong">{noiDung}</div>}</li>;
              })}
            </ul>
          </>
        )}
        {tab === 'de-nghi' && (
          <>
            {qDn.isLoading && <div className="dd-tai">{t('didong:dang_tai')}</div>}
            {qDn.isError && <div className="dd-bao dd-bao-loi">{cauLoi(qDn.error)}</div>}
            {qDn.isSuccess && !qDn.data.length && <p className="dd-mo">{t('didong:dc.de_nghi_rong')}</p>}
            <ul className="dd-ds-the">
              {(qDn.data ?? []).map((p) => (
                <li key={p.id}>
                  <div className="dd-the-dong">
                    <div className="dd-the-dau"><b>{p.docNo}</b><span className="dd-the">{DN_STATUS[p.status] ?? p.statusLabel}</span></div>
                    <div>{p.branchCode} → {p.toBranchCode}{p.toBranchName ? ` · ${p.toBranchName}` : ''}</div>
                    <div className="dd-mo">{date(p.docDate)} · {t('didong:dc.so_dong', { n: p.totalItems })}{p.transfer ? ` · ${p.transfer.docNo}` : ''}</div>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
      <ThanhDuoi dang="phieu" />
    </div>
  );
}

/* ------------------------------------------------------------------ nhận hàng */

export function NhanHangDiDong() {
  const t = useChuDiDong();
  const { id = '' } = useParams<{ id: string }>();
  const q = useQuery({ queryKey: ['dd-ck', 'mot', id], queryFn: () => ckApi.get(id) });
  const cauLoi = useCauLoi();
  if (q.isLoading) return <div className="dd-trang"><DauMan tieuDe={t('didong:dc.nhan_tieu_de')} ve={GOC} /><div className="dd-tai">{t('didong:dang_tai')}</div></div>;
  if (q.isError || !q.data) return <div className="dd-trang"><DauMan tieuDe={t('didong:dc.nhan_tieu_de')} ve={GOC} /><main className="dd-than"><div className="dd-bao dd-bao-loi">{cauLoi(q.error)}</div></main></div>;
  return <NhanHangForm key={q.data.rev ?? q.data.id} doc={q.data} />;
}

function NhanHangForm({ doc }: { doc: CkDoc }) {
  const t = useChuDiDong();
  const nav = useNavigate();
  const qc = useQueryClient();
  const cauLoi = useCauLoi();
  const cho = useMemo(() => conCho(doc), [doc]);
  const dong = doc.lines.filter((l) => (cho[l.lineKey] ?? 0) > 0);
  const [nhan, setNhan] = useState<Record<string, number>>(() => Object.fromEntries(doc.lines.map((l) => [l.lineKey, cho[l.lineKey] ?? 0])));
  const [go, setGo] = useState<Record<string, string>>({});
  const [daKiem, setDaKiem] = useState<Set<string>>(() => new Set());
  const [ghiChu, setGhiChu] = useState('');
  const [ngay, setNgay] = useState(() => ngayNhanMacDinh(doc, today()));
  const [ma, setMa] = useState('');
  const [baoQuet, setBaoQuet] = useState('');
  const kiem = kiemNhan(doc, nhan, daKiem, ghiChu, ngay);
  const m = useMutation({
    mutationFn: () => ckApi.receive(doc.id, thanNhan(doc, nhan, ghiChu, ngay)),
    onSuccess: (d) => { void qc.invalidateQueries({ queryKey: ['dd-ck'] }); nav(`${GOC}?ok=${encodeURIComponent(t('didong:dc.da_nhan', { so: d.docNo }))}`, { replace: true }); },
  });
  const kiemDong = (k: string) => setDaKiem((s) => new Set(s).add(k));
  const quet = (x: string) => {
    const k = dongCuaMa(doc, x, daKiem);
    if (!k) { setBaoQuet(t('didong:dc.quet_khong_co', { ma: x })); return; }
    setBaoQuet('');
    kiemDong(k);
  };
  const nhanDu = () => { setNhan(Object.fromEntries(doc.lines.map((l) => [l.lineKey, cho[l.lineKey] ?? 0]))); setGo({}); setDaKiem(new Set(dong.map((l) => l.lineKey))); };
  const lyDo = kiem.loi ? t(`didong:dc.loi_${kiem.loi}`) : undefined;

  return (
    <div className="dd-trang">
      <DauMan tieuDe={doc.docNo} ve={GOC} phai={STATUS_TEXT[doc.status]}>
        <p>{doc.fromBranchCode} → {doc.toBranchCode} · {t('didong:dc.xuat_ngay', { ngay: date(doc.docDate), n: dong.length })}</p>
      </DauMan>
      <main className="dd-than">
        <section className="dd-khoi">
          <h2>{t('didong:dc.kiem_hang', { da: dong.filter((l) => daKiem.has(l.lineKey)).length, tong: dong.length })}</h2>
          <OMaHang giaTri={ma} onDoi={setMa} onGui={quet} nhanNut={t('didong:dc.kiem')} xoaSauKhiGui />
          {baoQuet && <p className="dd-bao">{baoQuet}</p>}
          <ul className="dd-ds-nhan">
            {dong.map((l) => {
              const c = cho[l.lineKey] ?? 0;
              const v = nhan[l.lineKey] ?? 0;
              const lech = Math.round((v - c) * 10000) / 10000;
              const da = daKiem.has(l.lineKey);
              return (
                <li key={l.lineKey} className={!da ? 'dd-nhan-chua' : lech ? 'dd-nhan-lech' : 'dd-nhan-du'}>
                  <button type="button" className="dd-nhan-ten" onClick={() => kiemDong(l.lineKey)} title={t('didong:dc.cham_kiem')}>
                    <b>{l.name || l.sku}</b>
                    <span>{l.sku} · {t('didong:dc.con_cho', { n: num(c), dvt: l.unit })}</span>
                  </button>
                  {da ? (
                    <label className="dd-nhan-so">
                      <span>{t('didong:dc.thuc_nhan')}</span>
                      <input inputMode="decimal" value={go[l.lineKey] ?? String(v)} aria-label={t('didong:dc.thuc_nhan')}
                        onChange={(e) => { const s = e.target.value; setGo((g) => ({ ...g, [l.lineKey]: s })); const n = soNhap(s); setNhan((x) => ({ ...x, [l.lineKey]: Number.isNaN(n) ? 0 : n })); }} />
                      {lech !== 0 && <small>{t('didong:dc.chenh', { n: (lech > 0 ? '+' : '') + num(lech) })}</small>}
                    </label>
                  ) : <span className="dd-mo">{t('didong:dc.chua_kiem')}</span>}
                </li>
              );
            })}
          </ul>
        </section>
        <section className="dd-khoi dd-form">
          <label><span>{t('didong:dc.ngay_nhan')}</span><input type="date" value={ngay} min={ngayNhanSomNhat(doc)} onChange={(e) => setNgay(e.target.value)} /></label>
          <label><span>{kiem.thieu ? t('didong:dc.ghi_chu_bat_buoc') : t('didong:dc.ghi_chu')}</span><textarea rows={2} maxLength={500} value={ghiChu} onChange={(e) => setGhiChu(e.target.value)} /></label>
        </section>
        {m.isError && <div className="dd-bao dd-bao-loi">{cauLoi(m.error)}</div>}
      </main>
      <footer className="dd-chan dd-chan-ngang">
        <button type="button" className="dd-nut dd-nut-phu" onClick={nhanDu} title={t('didong:dc.nhan_du_tip')}>{t('didong:dc.nhan_du')}</button>
        <button type="button" className="dd-nut" disabled={!!kiem.loi || m.isPending} title={m.isPending ? t('didong:chung.dang_ghi') : lyDo} onClick={() => m.mutate()}>{t('didong:dc.ghi_nhan')}</button>
      </footer>
    </div>
  );
}

/* ------------------------------------------------------------------ lập đề nghị */

export function DeNghiMoiDiDong() {
  const t = useChuDiDong();
  const nav = useNavigate();
  const qc = useQueryClient();
  const cauLoi = useCauLoi();
  const { cn, tenCn } = useTenCn();
  const dm = useQuery({ queryKey: ['dd-dn', 'danh-muc', cn], enabled: !!cn, queryFn: () => dnApi.danhMuc(cn) });
  const [benNhan, setBenNhan] = useState('');
  const [khoNhan, setKhoNhan] = useState('');
  const [ghiChu, setGhiChu] = useState('');
  const [dong, setDong] = useState<DongDeNghi[]>([]);
  const [go, setGo] = useState<Record<string, string>>({});
  const [ma, setMa] = useState('');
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
      {/* [2026-12-24 02:08 PM kiennt] NT-HT-007 — bổ sung: bỏ chữ giải thích thừa để rộng chỗ hiện số liệu (đóng góp) */}
      <DauMan tieuDe={t('didong:dc.de_nghi_tieu_de')} ve={`${GOC}?tab=de-nghi`} phai={tenCn} />
      <main className="dd-than">
        {dm.isError && <div className="dd-bao dd-bao-loi">{laKhongQuyen(dm.error) ? t('didong:chung.khong_quyen') : cauLoi(dm.error)}</div>}
        <section className="dd-khoi dd-form">
          <label><span>{t('didong:dc.chi_nhanh_nhan')}</span>
            <select value={benNhan} onChange={(e) => { const c = e.target.value; setBenNhan(c); const ws = (dm.data?.receiveWarehouses ?? []).filter((w) => w.branchCode === c); setKhoNhan(ws.find((w) => w.isDefault)?.code ?? (ws.length === 1 ? ws[0]!.code : '')); }}>
              <option value="">{t('didong:dc.chon_chi_nhanh_nhan')}</option>
              {(dm.data?.receiveBranches ?? []).map((b) => <option key={b.code} value={b.code}>{b.code} · {b.name}</option>)}
            </select>
          </label>
          {khoCuaBen.length > 1 && (
            <label><span>{t('didong:dc.kho_nhap')}</span>
              <select value={khoNhan} onChange={(e) => setKhoNhan(e.target.value)}>
                <option value="">{t('didong:dc.kho_mac_dinh')}</option>
                {khoCuaBen.map((w) => <option key={w.code} value={w.code}>{w.code} · {w.name}</option>)}
              </select>
            </label>
          )}
        </section>
        <section className="dd-khoi">
          <h2>{t('didong:dc.hang_de_nghi')}</h2>
          <OMaHang giaTri={ma} onDoi={setMa} onGui={(x) => setDong((d) => themMaDeNghi(d, x))} nhanNut={t('didong:chung.them')} xoaSauKhiGui />
          <ul className="dd-ds-nhan">
            {dongDu.map((x, k) => (
              <li key={`${x.sku}-${k}`} className={x.ton !== null && x.qty > x.ton ? 'dd-nhan-lech' : 'dd-nhan-du'}>
                <div className="dd-nhan-ten"><b>{x.name || x.sku}</b><span>{x.sku}{x.ton !== null ? ` · ${t('didong:dc.ton_shop', { n: num(x.ton), dvt: x.unit })}` : ''}{khongCo.includes(x.sku) ? ` · ${t('didong:dc.khong_co_ma')}` : ''}</span></div>
                <label className="dd-nhan-so"><span>{t('didong:dc.so_luong')}</span>
                  <input inputMode="decimal" value={go[x.sku] ?? String(x.qty)} aria-label={t('didong:dc.so_luong')}
                    onChange={(e) => { const s = e.target.value; setGo((g) => ({ ...g, [x.sku]: s })); const n = soNhap(s); setDong((d) => d.map((y) => (y.sku === x.sku ? { ...y, qty: Number.isNaN(n) ? 0 : n } : y))); }} />
                </label>
                <button type="button" className="dd-nut-nho" onClick={() => setDong((d) => d.filter((y) => y.sku !== x.sku))}>{t('didong:chung.bo')}</button>
              </li>
            ))}
          </ul>
        </section>
        <section className="dd-khoi dd-form">
          <label><span>{t('didong:dc.ghi_chu')}</span><textarea rows={2} maxLength={500} value={ghiChu} onChange={(e) => setGhiChu(e.target.value)} /></label>
        </section>
        {m.isError && <div className="dd-bao dd-bao-loi">{cauLoi(m.error)}</div>}
      </main>
      <footer className="dd-chan">
        <button type="button" className="dd-nut" disabled={!!loi || m.isPending || hang.isFetching} title={m.isPending ? t('didong:chung.dang_ghi') : hang.isFetching ? t('didong:dang_tai') : loi ? t(`didong:dc.loi_dn_${loi}`) : undefined} onClick={() => m.mutate()}>{t('didong:dc.gui_de_nghi')}</button>
      </footer>
    </div>
  );
}
