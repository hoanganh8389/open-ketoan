// [2026-12-24 11:25 AM kiennt] NT-HT-007 — GĐ3: Nhập mua trên điện thoại /m/nhap-mua — chọn NCC, quét mã thêm dòng, ghi nháp / gửi duyệt / ghi sổ (đóng góp)
/**
 * ============================================================================================================================
 * NHẬP MUA — PHIẾU MỚI / SỬA NHÁP (/m/nhap-mua/moi, /m/nhap-mua/:id/sua) — theo bản vẽ "Phiếu nhập mới" + "Thông tin phiếu"
 * ----------------------------------------------------------------------------------------------------------------------------
 * Phiếu nhập mua (MH11, kind receipt) của chi nhánh đang làm, một màn cuộn: nhà cung cấp → chứng từ, hoá đơn → hàng → thanh toán →
 * giá, diễn giải. Chọn NCC trước (giá gợi ý theo NCC), rồi tìm hoặc quét mã: thêm lại cùng mã thì cộng 1. Chạm dòng để sửa số lượng,
 * lô, hạn dùng; chạm tên để sửa ĐVT, đơn giá, thuế. Nút cuối:
 *  - Ghi nháp: POST / PUT /api/v1/purchase/documents (quyền create / update của MH11); chưa đủ hoá đơn, lô vẫn ghi được;
 *  - Gửi duyệt (quyền submit): ghi nháp rồi gọi submit. Ghi sổ nằm ở chi tiết phiếu chờ duyệt.
 * Hàng nào phải nhập lô: hỏi máy chủ (POST …/analyze, cùng luật chính sách của bản máy tính); không hỏi được thì không chặn, máy chủ
 * còn chặn lúc ghi sổ. Tiền trên màn chỉ để xem; số ghi sổ do máy chủ tính. Thoát khi chưa lưu thì hỏi (roiMan).
 * ============================================================================================================================
 */
// [2026-12-29 10:31 PM Nguyễn Văn Thủy] O-NGAY — ô gốc ngày / giờ → NgayInput / GioInput (dd/mm/yyyy, 24 giờ) theo rào o-ngay-goc (đóng góp)
import { NgayInput } from '@/components/NgayInput';
import { useRef, useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { TAX_RATE, type ProductUnit, type SupplierProduct } from '@bizcity/mua-hang-domain';
import { api, ApiError } from '@/lib/api';
import { HoiRoiMan, useRoiMan } from './roiMan';
import { date, money, num, today } from '@/lib/format';
import { useCayDonVi } from '@/lib/cayDonVi';
import { ChonThue } from '@/lib/thueGtgt';
import { defaultKhoOf, useKho } from '@/components/phieu-hang/ChonKho';
import { P, lastUsed, purchaseApi, useNames, type StoredDoc } from '@/phan-he/mua-hang/du-lieu';
import { useChuDiDong } from './khung';
import { DauMan, ManCho, TamDuoi, laKhongQuyen, useCauLoi, useTenCn } from './KhungMan';
import { HinhVe } from './HinhVe';
import { TimHang } from './TimHang';
import { GOC_NHAP, TongTien, loiChanCua, useQuyenNhap } from './NhapMuaDanhSach';
import { boDong, dienDong, doiDong, dongCoSan, hangCanLo, hienNo, kiemGui, kiemNhap, noTheoHan, noTheoNgay, phaiCoLo, suaDuocTrenDt, thanHoiLo, thanNhap, themDong, thieuLo, tienDong, tongNhap, tuPhieu, type DauPhieu, type DongNhap, type MatHangDm } from './nhapMua';

interface Ncc { code: string; name: string; taxCode?: string | null; phone?: string | null }
type GiaMa = { p: MatHangDm; rows: SupplierProduct[]; units: Record<string, ProductUnit[]> };

const CHUA_BIET: ReadonlySet<string> = new Set();
const soNhap = (s: string) => { const n = Number(s.replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : NaN; };
let dem = 0;
const khoaMoi = () => `dd-${Date.now().toString(36)}-${(dem++).toString(36)}`;

// [2026-12-24 02:45 PM kiennt] NT-HT-007 — phiếu nhập đúng bản vẽ: dải camera quét liên tục, dòng vừa quét mở sẵn, Thông tin phiếu là một trang; sửa tiếp phiếu nháp (đóng góp)
export function NhapMuaMoi() {
  return <PhieuNhap />;
}

/** Sửa tiếp một phiếu nháp: đọc phiếu gốc, không sửa được trên điện thoại thì báo. */
export function NhapMuaSua() {
  const t = useChuDiDong();
  const { id = '' } = useParams<{ id: string }>();
  const cauLoi = useCauLoi();
  const ten = useNames();
  // gcTime 0: luôn lấy bản mới nhất làm phiếu gốc, tránh ghép phần sửa lên bản cũ còn trong bộ đệm
  const q = useQuery({ queryKey: ['dd-nm', 'sua', id], gcTime: 0, staleTime: Infinity, refetchOnWindowFocus: false, queryFn: () => purchaseApi.get(id) });
  const d = q.data?.doc;
  if (!d || !suaDuocTrenDt(d)) return <ManCho tieuDe={d?.docNo ?? t('didong:o.nhap_mua')} ve={`${GOC_NHAP}/${id}`} loi={q.isError ? cauLoi(q.error) : d ? t('didong:nm.sua_may_tinh') : undefined} />;
  return <PhieuNhap key={d.id} goc={d} tenNcc={ten.partnerName(d.partnerCode)} mst={ten.partner(d.partnerCode)?.taxCode} />;
}

function PhieuNhap({ goc: goc0, tenNcc, mst }: { goc?: StoredDoc; tenNcc?: string; mst?: string | null }) {
  const t = useChuDiDong();
  const qc = useQueryClient();
  const { cn: cnLam } = useTenCn();
  const cauLoi = useCauLoi();
  const cay = useCayDonVi();
  const kho = useKho();
  const quyen = useQuyenNhap();
  const [tuGoc] = useState(() => (goc0 ? tuPhieu(goc0) : null));
  const cn = goc0?.branchCode ?? cnLam;
  const [goc, setGoc] = useState<StoredDoc | undefined>(goc0);
  const [ncc, setNcc] = useState<Ncc | null>(goc0 ? { code: goc0.partnerCode, name: goc0.partnerCode } : null);
  const [dau, setDau] = useState<Omit<DauPhieu, 'branchCode' | 'partnerCode' | 'warehouseCode'> & { warehouseCode?: string }>(() => tuGoc?.dau ?? { docDate: today(), priceIncludesVat: lastUsed.get().priceIncludesVat ?? true });
  const [lines, setLinesState] = useState<DongNhap[]>(tuGoc?.lines ?? []);
  // quét liên tục: mã sau tới khi mã trước còn đang tra ⇒ luôn sửa trên bản mới nhất
  const dongNay = useRef(lines);
  const setLines = (f: (ls: DongNhap[]) => DongNhap[]) => { dongNay.current = f(dongNay.current); setLinesState(dongNay.current); };
  const [tra, setTra] = useState(0);
  const [baoMa, setBaoMa] = useState('');
  const [bao, setBao] = useState('');
  const [mo, setMo] = useState(false);
  const [vua, setVua] = useState<string | null>(null);
  const [moDong, setMoDong] = useState<string | null>(null);
  const [sua, setSua] = useState<string | null>(null);
  // phiếu nháp cũ chưa có hoá đơn = đã chọn nhận sau
  const [nhanSau, setNhanSau] = useState(!!goc0 && !tuGoc?.dau.invoice);
  const warehouseCode = dau.warehouseCode ?? defaultKhoOf(kho, cn)?.code ?? '';
  const d: DauPhieu = { ...dau, branchCode: cn, partnerCode: ncc?.code ?? '', warehouseCode };
  const ctx = { partnerCode: d.partnerCode, docDate: d.docDate, branchCodes: cay.upOf(cn), priceIncludesVat: d.priceIncludesVat };
  const nhieuHd = (goc?.invoices?.length ?? 0) > 1;
  const tenHien = ncc && ncc.code === goc0?.partnerCode ? tenNcc ?? ncc.name : ncc?.name;
  const mstHien = ncc && ncc.code === goc0?.partnerCode ? mst : ncc?.taxCode;
  const no = hienNo(d);
  const tong = tongNhap(lines, d.priceIncludesVat);
  const kiem = kiemNhap(d, lines);
  const thanLo = thanHoiLo(d, lines, goc);
  const hoiLo = useQuery({
    queryKey: ['dd-nm', 'lo', d.partnerCode, cn, d.docDate, d.ngayChungTu ?? '', thanLo.lines.map((l) => `${l.sku}|${l.lineType}`).sort().join(',')],
    enabled: !!d.partnerCode && thanLo.lines.length > 0 && !kiem.loi.includes('ngay'), staleTime: 60_000, retry: false, placeholderData: keepPreviousData,
    queryFn: async () => hangCanLo(thanLo, (await purchaseApi.analyze(thanLo as unknown as StoredDoc)).checks),
  });
  const canLo = hoiLo.data ?? CHUA_BIET;
  // phần chưa lưu: so thân phiếu với lần mở / lần ghi gần nhất (kho mặc định tự điền không tính)
  const anh = JSON.stringify([d.partnerCode, thanNhap({ ...d, warehouseCode: dau.warehouseCode ?? '' }, lines)]);
  const [daLuu, setDaLuu] = useState(anh);

  /** Mặt hàng + đơn giá + ĐVT của NCC (nhớ 5 phút). */
  const layGia = (sku: string) => qc.fetchQuery({
    queryKey: ['dd-nm', 'gia', d.partnerCode, sku.toUpperCase()], staleTime: 300_000,
    queryFn: async (): Promise<GiaMa> => {
      const [p, sp] = await Promise.all([
        api.get<MatHangDm>(`/api/v1/catalog/products/${encodeURIComponent(sku)}`),
        // nuot-loi: không đọc được bảng giá NCC thì dòng vẫn thêm với đơn giá 0 và có cảnh báo để nhập tay
        purchaseApi.supplierProducts({ sku, partnerCode: d.partnerCode, withGeneral: true }).catch(() => ({ rows: [] as SupplierProduct[], units: {} as Record<string, ProductUnit[]> })),
      ]);
      return { p, rows: sp.rows, units: sp.units };
    },
  });

  const quet = async (x: string) => {
    const sku = x.trim();
    if (!sku) return;
    setMo(false); setBaoMa(''); setBao('');
    const co = dongCoSan(dongNay.current, sku);
    if (co) { setLines((ls) => doiDong(ls, co.lineKey, { qty: co.qty + 1 })); setVua(co.lineKey); setMoDong(co.lineKey); return; }
    setTra((n) => n + 1);
    try {
      const g = await layGia(sku);
      const dong = dienDong(g.p, g, ctx, khoaMoi());
      setLines((ls) => themDong(ls, dong));
      const k = dongNay.current.find((l) => l.lineKey === dong.lineKey)?.lineKey ?? dongCoSan(dongNay.current, dong.sku)?.lineKey ?? dong.lineKey;
      setVua(k); setMoDong(k);
    } catch (e) {
      setBaoMa(e instanceof ApiError && e.status === 404 ? t('didong:nm.khong_co_ma', { ma: sku }) : cauLoi(e));
    } finally { setTra((n) => n - 1); }
  };

  const ve = goc0 ? `${GOC_NHAP}/${goc0.id}` : GOC_NHAP;
  const roi = useRoiMan(anh !== daLuu, ve);
  const ghi = useMutation({
    mutationFn: async (buoc: 'nhap' | 'gui' | 'nhap-roi') => {
      const than = thanNhap(d, lines, goc);
      const luu = goc ? await api.put<StoredDoc>(`${P}/documents/${goc.id}`, than) : await api.post<StoredDoc>(`${P}/documents`, than);
      setGoc(luu); setDaLuu(anh);
      lastUsed.set({ partnerCode: d.partnerCode, priceIncludesVat: d.priceIncludesVat });
      return { buoc, doc: buoc === 'gui' ? await purchaseApi.submit(luu.id) : luu };
    },
    onSettled: () => { void qc.invalidateQueries({ queryKey: ['dd-nm', 'ds'] }); void qc.invalidateQueries({ queryKey: ['dd-nm', 'mot'] }); },
    onSuccess: ({ buoc, doc }) => {
      if (buoc === 'nhap') { setBao(t('didong:nm.da_ghi_nhap', { so: doc.docNo })); return; }
      roi.di(`${GOC_NHAP}/${doc.id}?ok=${encodeURIComponent(t(buoc === 'gui' ? 'didong:nm.da_gui_duyet' : 'didong:nm.da_ghi_nhap', { so: doc.docNo }))}`);
    },
    onError: (_e, buoc) => { if (buoc === 'nhap-roi') roi.oLai(); },
  });
  const loiChan = loiChanCua(ghi.error);
  const duocGhi = goc ? quyen.sua : quyen.tao;
  const lyDo = !duocGhi ? quyen.lyDo(goc ? 'update' : 'create') : ghi.isPending ? t('didong:chung.dang_ghi') : tra ? t('didong:dang_tai') : kiem.loi[0] ? t(`didong:nm.loi_${kiem.loi[0]}`) : undefined;
  const thieuGui = kiemGui(d, lines, { nhanSau, nhieuHd, canLo })[0];
  const lyDoGui = lyDo ?? quyen.lyDo('submit') ?? (thieuGui ? t(`didong:nm.loi_${thieuGui}`) : hoiLo.isFetching ? t('didong:dang_tai') : undefined);
  const dongSua = lines.find((l) => l.lineKey === sua);
  const doiDau = (p: Partial<DauPhieu>) => setDau((x) => ({ ...x, ...p }));
  // dòng vừa quét lên đầu, còn lại mới thêm trước
  const hien = [...lines].reverse().sort((a, b) => Number(b.lineKey === vua) - Number(a.lineKey === vua));

  return (
    <div className="dd-trang">
      <DauMan tieuDe={goc ? goc.docNo : t('didong:nm.tieu_de')} phu={t('didong:nm.man_goc')} onVe={roi.onVe} />
      <main className="dd-than">
        {!duocGhi && <div className="dd-bao dd-bao-loi">{t('didong:chung.khong_quyen')}</div>}
        {bao && <div className="dd-bao dd-bao-tot" role="status">{bao}</div>}
        <button type="button" className="dd-the-hang dd-nm-mo" onClick={() => setMo(true)}>
          <span className="dd-ten"><span>{t('didong:nm.ncc')} {SAO}</span><b>{ncc ? tenHien : t('didong:nm.chon_ncc')}</b>{mstHien && <span>{t('didong:nm.mst', { mst: mstHien })}</span>}</span>
          <HinhVe k="toi" co={18} />
        </button>
        <ChungTu dau={d} nhieuHd={nhieuHd} nhanSau={nhanSau} onNhanSau={(x) => { setNhanSau(x); if (x) doiDau({ invoice: undefined }); }} khoCn={kho.filter((w) => w.branchCode === cn && w.isActive)} onDoi={doiDau} />
        <h2 className="dd-muc">{t('didong:nm.hang', { n: lines.length })} {SAO}</h2>
        <TimHang goiY={t('didong:nm.them_hang')} khoa={!duocGhi ? t('didong:chung.khong_quyen') : ncc ? undefined : t('didong:nm.chon_ncc_truoc')} tamDung={mo || !!sua || ghi.isPending || roi.dangHoi} onMa={(x) => void quet(x)} />
        {tra > 0 && <p className="dd-mo">{t('didong:dang_tai')}</p>}
        {baoMa && <div className="dd-bao" role="status">{baoMa}</div>}
        <ul className="dd-ds">
          {hien.map((l) => {
            const pt = TAX_RATE[l.taxCode];
            const gia = l.lineType === 'buy' ? [`${money(l.price)} / ${l.unit}`, l.taxCode ? pt !== undefined && t('didong:nm.thue_dong', { pt }) : t('didong:nm.chua_thue')].filter(Boolean).join(' · ') : `${l.unit} · ${t('didong:nm.hang_tang')}`;
            const thieu = !(l.qty > 0) || (l.lineType === 'buy' && (!(l.price > 0) || !l.taxCode)) || thieuLo(l, canLo);
            const batLo = phaiCoLo(l, canLo);
            const lo = [l.lotNo && t('didong:nm.lo', { lo: l.lotNo }), l.expDate && t('didong:nm.han', { han: date(l.expDate) })].filter(Boolean).join(' · ');
            if (l.lineKey !== moDong) {
              return (
                <li key={l.lineKey}>
                  <button type="button" className={`dd-the-hang${thieu ? ' dd-lech' : ''}`} onClick={() => setMoDong(l.lineKey)}>
                    <span className="dd-ten"><b>{l.name}</b><span>{l.sku} · {gia}</span>{lo && <span>{lo}</span>}{thieuLo(l, canLo) && <span className="dd-lp-loi">{t('didong:nm.can_lo')}</span>}</span>
                    <span className="dd-nm-phai"><b>{num(l.qty)}</b>{money(tienDong(l))}</span>
                  </button>
                </li>
              );
            }
            return (
              <li key={l.lineKey} className="dd-the-hang dd-the-doc dd-nm-dong">
                <button type="button" className="dd-nm-ten" onClick={() => setSua(l.lineKey)} title={t('didong:nm.sua_dong')}>
                  <span className="dd-ten"><b>{l.name}</b><span>{l.sku} · {gia}</span></span>
                  <span className="dd-dang-nhap-dong">{t('didong:nm.dang_nhap')}</span>
                </button>
                <div className="dd-nm-so">
                  <div className="dd-buoc-so">
                    <button type="button" aria-label={t('didong:nm.bot')} onClick={() => setLines((ls) => doiDong(ls, l.lineKey, { qty: Math.max(0, l.qty - 1) }))}>−</button>
                    <OSoLuong giaTri={l.qty} nhan={t('didong:dc.so_luong')} onDoi={(n) => setLines((ls) => doiDong(ls, l.lineKey, { qty: n }))} />
                    <button type="button" aria-label={t('didong:nm.them_1')} onClick={() => setLines((ls) => doiDong(ls, l.lineKey, { qty: l.qty + 1 }))}>+</button>
                  </div>
                  <b>{money(tienDong(l))}</b>
                </div>
                <div className="dd-hai">
                  <label className="dd-o"><span>{t('didong:nm.so_lo')} {batLo && SAO}</span><input value={l.lotNo ?? ''} maxLength={64} placeholder={t('didong:nm.so_lo_goi_y')} onChange={(e) => setLines((ls) => doiDong(ls, l.lineKey, { lotNo: e.target.value || undefined }))} /></label>
                  <label className="dd-o"><span>{t('didong:nm.han_dung')} {batLo && SAO}</span><NgayInput value={l.expDate ?? ''} onChange={(e) => setLines((ls) => doiDong(ls, l.lineKey, { expDate: e.target.value || undefined }))} /></label>
                </div>
              </li>
            );
          })}
        </ul>
        <section className="dd-khoi">
          <h2>{t('didong:nm.thanh_toan')}</h2>
          <div className="dd-hai">
            <label className="dd-o">{t('didong:nm.ngay_no')}<input inputMode="numeric" maxLength={3} value={no.ngay} placeholder={t('didong:nm.theo_ncc')} onChange={(e) => doiDau({ term: noTheoNgay(e.target.value) })} /></label>
            <label className="dd-o">{t('didong:nm.han_thanh_toan')}<NgayInput value={no.han} min={d.docDate} onChange={(e) => doiDau({ term: noTheoHan(d, e.target.value) })} /></label>
          </div>
        </section>
        <div className="dd-gap">
          <Gap ten={t('didong:nm.gia')} tomTat={t(d.priceIncludesVat ? 'didong:nm.gia_gom_thue_dai' : 'didong:nm.gia_chua_thue_dai')}>
            <label className="dd-o">{t('didong:nm.loai_gia')}
              <select value={d.priceIncludesVat ? '1' : '0'} disabled={lines.length > 0} title={lines.length ? t('didong:nm.khoa_loai_gia') : undefined} onChange={(e) => doiDau({ priceIncludesVat: e.target.value === '1' })}>
                <option value="0">{t('didong:nm.gia_chua_thue')}</option><option value="1">{t('didong:nm.gia_co_thue')}</option>
              </select>
              {lines.length > 0 && <span>{t('didong:nm.khoa_loai_gia')}</span>}
            </label>
          </Gap>
          <Gap ten={t('didong:nm.dien_giai_nguoi')} tomTat={[d.note, d.nguoiGiao, d.nvMua].filter(Boolean).join(' · ') || t('didong:nm.khong_bat_buoc')}>
            <label className="dd-o">{t('didong:nm.dien_giai')}<input maxLength={500} value={d.note ?? ''} onChange={(e) => doiDau({ note: e.target.value })} /></label>
            <div className="dd-hai">
              <label className="dd-o">{t('didong:nm.nguoi_giao')}<input maxLength={200} value={d.nguoiGiao ?? ''} onChange={(e) => doiDau({ nguoiGiao: e.target.value })} /></label>
              <label className="dd-o">{t('didong:nm.nv_mua')}<input maxLength={200} value={d.nvMua ?? ''} onChange={(e) => doiDau({ nvMua: e.target.value })} /></label>
            </div>
          </Gap>
        </div>
        {kiem.gia0.length > 0 && <div className="dd-bao">{t('didong:nm.canh_bao_gia0', { ma: kiem.gia0.join(', ') })}</div>}
        {ghi.isError && (
          <div className="dd-bao dd-bao-loi">
            {loiChan.length ? <ul>{loiChan.map((c, i) => <li key={i}>{c.text}</li>)}</ul> : laKhongQuyen(ghi.error) ? t('didong:chung.khong_quyen') : cauLoi(ghi.error)}
            {goc && <p>{t('didong:nm.van_la_nhap', { so: goc.docNo })}</p>}
          </div>
        )}
      </main>
      <footer className="dd-chan">
        <TongTien truoc={tong.truocThue} thue={tong.thue} tong={tong.tong} />
        <div className="dd-chan-tong"><span className="dd-lp-bat-buoc">{SAO} {t('didong:lp.bat_buoc')}</span>{lyDoGui && <span className="dd-lp-loi">{lyDoGui}</span>}</div>
        <div className="dd-chan-ngang">
          <button type="button" className="dd-nut dd-nut-phu" disabled={!!lyDo} title={lyDo} onClick={() => ghi.mutate('nhap')}>{t('didong:nm.ghi_nhap')}</button>
          <button type="button" className="dd-nut" disabled={!!lyDoGui} title={lyDoGui} onClick={() => ghi.mutate('gui')}>{t('didong:nm.gui_duyet')}</button>
        </div>
      </footer>
      <HoiRoiMan roi={roi} dangGhi={ghi.isPending} nhap={{ khoa: ghi.isPending ? undefined : lyDo, luu: () => ghi.mutate('nhap-roi') }} />
      {mo && <ChonNcc onChon={(x) => { setNcc(x); setMo(false); }} onDong={() => setMo(false)} />}
      {dongSua && (
        <SuaDong key={`${dongSua.lineKey}-${dongSua.unit}`} dong={dongSua} ngay={d.docDate} layGia={layGia} onDong={() => setSua(null)}
          onDoiDonVi={(g, u) => { const moi = dienDong(g.p, g, ctx, dongSua.lineKey, u); setLines((ls) => doiDong(ls, dongSua.lineKey, { unit: moi.unit, price: moi.price })); }}
          onLuu={(p) => { setLines((ls) => doiDong(ls, dongSua.lineKey, p)); setSua(null); }}
          onBo={() => { setLines((ls) => boDong(ls, dongSua.lineKey)); setSua(null); }} />
      )}
    </div>
  );
}

/** Ô số lượng: giữ chữ đang gõ (12, / rỗng) cho tới khi rời ô. */
function OSoLuong({ giaTri, nhan, onDoi }: { giaTri: number; nhan: string; onDoi: (n: number) => void }) {
  const [go, setGo] = useState<string | null>(null);
  return <input inputMode="decimal" aria-label={nhan} value={go ?? String(giaTri)} onFocus={(e) => e.target.select()} onBlur={() => setGo(null)}
    onChange={(e) => { setGo(e.target.value); const n = soNhap(e.target.value); onDoi(Number.isNaN(n) ? 0 : n); }} />;
}

function ChonNcc({ onChon, onDong }: { onChon: (x: Ncc) => void; onDong: () => void }) {
  const t = useChuDiDong();
  const cauLoi = useCauLoi();
  const [tim, setTim] = useState('');
  const q = useQuery({ queryKey: ['dd-nm', 'ncc', tim.trim()], queryFn: () => api.get<Ncc[]>('/api/v1/partners', { search: tim.trim(), kind: 'supplier', status: 'active', pageSize: 30 }), staleTime: 60_000 });
  return (
    <TamDuoi nhan={t('didong:nm.chon_ncc')}>
      <h2>{t('didong:nm.chon_ncc')}</h2>
      <div className="dd-tim"><HinhVe k="tim" co={20} /><input type="search" autoFocus value={tim} placeholder={t('didong:nm.tim_ncc')} aria-label={t('didong:nm.tim_ncc')} onChange={(e) => setTim(e.target.value)} /></div>
      {q.isLoading && <p className="dd-mo">{t('didong:dang_tai')}</p>}
      {q.isError && <div className="dd-bao dd-bao-loi">{cauLoi(q.error)}</div>}
      <ul className="dd-tam-ds">
        {(q.data ?? []).map((x) => (
          <li key={x.code}><button type="button" onClick={() => onChon(x)}><span className="dd-ten"><b>{x.name}</b><span>{[x.code, x.taxCode, x.phone].filter(Boolean).join(' · ')}</span></span></button></li>
        ))}
      </ul>
      {q.isSuccess && !q.data.length && <p className="dd-mo">{t('didong:nm.khong_thay_ncc')}</p>}
      <button type="button" className="dd-nut dd-nut-phu" onClick={onDong}>{t('didong:gb.huy')}</button>
    </TamDuoi>
  );
}

const SAO = <span className="dd-sao">*</span>;

/** Mục gấp: tên + tóm tắt, mở ra các ô. */
function Gap({ ten, tomTat, children }: { ten: string; tomTat: string; children: ReactNode }) {
  return (
    <details>
      <summary><span className="dd-ten"><b>{ten}</b><span>{tomTat}</span></span><HinhVe k="xuong" co={18} net={2.2} /></summary>
      <div>{children}</div>
    </details>
  );
}

function ChungTu({ dau: x, nhieuHd, nhanSau, onNhanSau, khoCn, onDoi }: { dau: DauPhieu; nhieuHd: boolean; nhanSau: boolean; onNhanSau: (x: boolean) => void; khoCn: { code: string; name: string }[]; onDoi: (p: Partial<DauPhieu>) => void }) {
  const t = useChuDiDong();
  const hd = x.invoice ?? { no: '', serial: '', date: x.docDate };
  // chưa gõ ký hiệu, số ⇒ coi như chưa có hoá đơn
  const doiHd = (p: Partial<typeof hd>) => { const m = { ...hd, ...p }; onDoi({ invoice: m.no || m.serial ? m : undefined }); };
  return (
    <section className="dd-khoi">
      <h2>{t('didong:nm.chung_tu')}</h2>
      <div className="dd-nm-ba dd-nm-ngay">
        <label className="dd-o"><span>{t('didong:nm.ngay_ht')} {SAO}</span><NgayInput value={x.docDate} onChange={(e) => onDoi({ docDate: e.target.value })} /></label>
        <label className="dd-o"><span>{t('didong:nm.ngay_ct')} {SAO}</span><NgayInput value={x.ngayChungTu ?? x.docDate} onChange={(e) => onDoi({ ngayChungTu: e.target.value || undefined })} /></label>
        <label className="dd-o"><span>{t('didong:nm.kho_ngan')} {SAO}</span>
          <select value={x.warehouseCode} onChange={(e) => onDoi({ warehouseCode: e.target.value })}>
            {!khoCn.some((w) => w.code === x.warehouseCode) && <option value={x.warehouseCode}>{x.warehouseCode || t('didong:nm.kho_mac_dinh')}</option>}
            {khoCn.map((w) => <option key={w.code} value={w.code}>{w.code} · {w.name}</option>)}
          </select>
        </label>
      </div>
      <div className="dd-muc-hang dd-nm-hd">
        <h3>{t('didong:nm.hoa_don')}</h3>
        {!nhieuHd && <label className="dd-chon-o dd-chon-vat"><input type="checkbox" checked={nhanSau} onChange={(e) => onNhanSau(e.target.checked)} /><span>{t('didong:nm.nhan_sau')}</span></label>}
      </div>
      {nhieuHd ? <p className="dd-mo">{t('didong:nm.nhieu_hd')}</p> : !nhanSau && (
        <div className="dd-nm-ba">
          <label className="dd-o"><span>{t('didong:nm.ky_hieu')} {SAO}</span><input value={hd.serial ?? ''} maxLength={32} placeholder="1C26TAA" autoCapitalize="characters" onChange={(e) => doiHd({ serial: e.target.value })} /></label>
          <label className="dd-o"><span>{t('didong:nm.so_hd')} {SAO}</span><input value={hd.no} maxLength={32} placeholder="0001234" onChange={(e) => doiHd({ no: e.target.value })} /></label>
          <label className="dd-o"><span>{t('didong:nm.ngay_hd')} {SAO}</span><NgayInput value={hd.date} disabled={!hd.no} title={hd.no ? undefined : t('didong:nm.so_hd_truoc')} onChange={(e) => doiHd({ date: e.target.value })} /></label>
        </div>
      )}
    </section>
  );
}

function SuaDong({ dong, ngay, layGia, onDong, onDoiDonVi, onLuu, onBo }: { dong: DongNhap; ngay: string; layGia: (sku: string) => Promise<GiaMa>; onDong: () => void; onDoiDonVi: (g: GiaMa, u: string) => void; onLuu: (p: Partial<DongNhap>) => void; onBo: () => void }) {
  const t = useChuDiDong();
  const [x, setX] = useState({ price: String(dong.price), taxCode: dong.taxCode });
  const gia = useQuery({ queryKey: ['dd-nm', 'gia-dong', dong.sku], gcTime: 0, retry: false, queryFn: () => layGia(dong.sku) }).data;
  const donVi = gia?.units[dong.sku] ?? [];
  const gia1 = soNhap(x.price);
  const loi = Number.isNaN(gia1) || gia1 < 0 ? t('didong:gb.loi_gia') : dong.lineType === 'buy' && !x.taxCode ? t('didong:nm.loi_chua_thue') : undefined;
  return (
    <TamDuoi nhan={dong.name}>
      <div className="dd-ten"><h2>{dong.name}</h2><span>{dong.sku}{dong.lineType !== 'buy' ? ` · ${t('didong:nm.hang_tang')}` : ''}</span></div>
      {donVi.length > 1 && gia && (
        <label className="dd-o dd-o-lon">{t('didong:gb.don_vi')}
          <select value={dong.unit} onChange={(e) => onDoiDonVi(gia, e.target.value)}>
            {donVi.map((u) => <option key={u.unit} value={u.unit}>{u.unit}{u.ratio !== 1 ? ` (×${num(u.ratio)})` : ''}</option>)}
          </select>
        </label>
      )}
      {dong.lineType === 'buy' && (
        <>
          <label className="dd-o dd-o-lon dd-gia-moi">{t('didong:nm.don_gia', { dvt: dong.unit })}<input inputMode="decimal" value={x.price} onChange={(e) => setX({ ...x, price: e.target.value })} /></label>
          <label className="dd-o dd-o-lon">{t('didong:nm.thue_suat')}<ChonThue className="" value={x.taxCode} ngay={ngay} onChange={(c) => setX({ ...x, taxCode: c })} title={t('didong:nm.thue_suat')} /></label>
        </>
      )}
      <button type="button" className="dd-nut-chu dd-chua-gia" onClick={onBo}>{t('didong:nm.bo_dong')}</button>
      <div className="dd-chan-ngang">
        <button type="button" className="dd-nut dd-nut-phu" onClick={onDong}>{t('didong:gb.huy')}</button>
        <button type="button" className="dd-nut" disabled={!!loi} title={loi} onClick={() => onLuu(dong.lineType === 'buy' ? { price: gia1, taxCode: x.taxCode } : {})}>{t('didong:nm.xong')}</button>
      </div>
    </TamDuoi>
  );
}
