// [2026-12-30 03:50 PM kiennt] NT-HT-007 — màn 3a lập phiếu điều chuyển theo bản vẽ: Chuyển hàng đi (phiếu chuyển kho) / Xin hàng về (đề nghị) trên một màn (đóng góp)
/**
 * ============================================================================================================================
 * LẬP PHIẾU ĐIỀU CHUYỂN (/m/dieu-chuyen/tao?kieu=di|ve&sku=…&tu=…) — bảng vẽ "3a · Điều chuyển – lập phiếu"
 * ----------------------------------------------------------------------------------------------------------------------------
 * Chuyển hàng đi = phiếu chuyển kho KHO01, cùng lệnh POST /api/v1/kho/transfers: kho xuất = kho mặc định của chi nhánh đang làm,
 *   nơi nhận = chi nhánh đang dùng khác (kho mặc định của nơi đó). Có quyền Duyệt xuất (kho:transfer-approve-issue) thì có nút
 *   Xuất kho (mode ship: trừ tồn, lô máy chủ tự lấy); luôn có Ghi nháp (mode draft) khi có quyền Thêm (kho:transfer-create).
 *   Số lượng không vượt tồn có hoá đơn ở kho xuất tại ngày xuất (GET /api/v1/kho/transfers/stock — đúng số máy chủ dùng khi chặn xuất âm).
 * Xin hàng về = đề nghị KHO04 (POST /api/v1/m/de-nghi-dieu-chuyen/phieu) có bên xuất là nơi xin, bên nhận là chi nhánh đang làm.
 *   Nơi xin = các chi nhánh cùng cấp trên (danh mục của chi nhánh đang làm); chọn xong đọc danh mục của nơi đó để chắc nơi đó
 *   chuyển được về đây (máy chủ còn kiểm quyền lập đề nghị tại nơi xin). Đề nghị không có nháp, ngày là hôm nay (như KHO04).
 * Mở từ Xem tồn (tích một nơi): chọn sẵn Xin hàng về, điền sẵn mã và nơi.
 * ============================================================================================================================
 */
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { num, today } from '@/lib/format';
import { useBranches } from '@/components/filters';
import { NgayInput } from '@/components/NgayInput';
import { ckApi } from '@/phan-he/kho/chuyen-kho/api';
import { dnApi } from '@/phan-he/kho/de-nghi/api';
import { GOC_DI_DONG, quyenCua, useChuDiDong } from './khung';
import { DauMan, laKhongQuyen, useCauLoi, useTenCn } from './KhungMan';
import { TimHang } from './TimHang';
import { HoiRoiMan, useRoiMan } from './roiMan';
import { kiemLapPhieu, loiDongLap, thanPhieuChuyen, thanXinHang, themMaDeNghi, type DongDeNghi, type KieuLap } from './dieuChuyen';

const GOC = `${GOC_DI_DONG}/dieu-chuyen`;
const soNhap = (s: string) => { const n = Number(s.replace(/\s/g, '').replace(',', '.')); return s.trim() && Number.isFinite(n) ? n : NaN; };
const tron = (n: number) => Math.round(n * 10000) / 10000;
type SanPham = { sku: string; name: string; unit?: string };

/** Quyền lập theo hai màn máy tính: phiếu chuyển kho KHO01 (Thêm, Duyệt xuất), đề nghị KHO04 (Thêm). */
function useQuyenLap() {
  const { can } = useAuth();
  const co = (man: string, nut: string) => { const q = quyenCua(man, nut); return !!q && can(q); };
  return { di: co('kho.chuyen-kho', 'create'), xuat: co('kho.chuyen-kho', 'approveIssue'), ve: co('de-nghi-dieu-chuyen.phieu', 'create') };
}

export function LapPhieuDiDong() {
  const t = useChuDiDong();
  const qc = useQueryClient();
  const cauLoi = useCauLoi();
  const { cn, tenCn } = useTenCn();
  const quyen = useQuyenLap();
  const [tham] = useSearchParams();
  const chieuCo: KieuLap[] = [...(quyen.di ? ['di' as const] : []), ...(quyen.ve ? ['ve' as const] : [])];
  const muon = tham.get('kieu') === 've' ? 've' : tham.get('kieu') === 'di' ? 'di' : undefined;
  const [kieu, setKieu] = useState<KieuLap>(muon && chieuCo.includes(muon) ? muon : chieuCo[0] ?? 'di');
  const [noi, setNoi] = useState(() => { const tu = (tham.get('tu') ?? '').split(',').filter((x) => x && x !== cn); return tu.length === 1 ? tu[0]! : ''; });
  const [ngay, setNgay] = useState(today());
  const [ghiChu, setGhiChu] = useState('');
  const [dong, setDong] = useState<DongDeNghi[]>(() => { const s = tham.get('sku'); return s ? themMaDeNghi([], s) : []; });
  const [go, setGo] = useState<Record<string, string>>({});
  const di = kieu === 'di';
  const skus = dong.map((x) => x.sku);
  const homNay = today();

  // Chuyển hàng đi: nơi nhận = chi nhánh đang dùng khác chi nhánh đang làm; tồn có hoá đơn ở kho xuất. Tên / đơn vị tính theo danh mục mặt hàng (cả hai chiều)
  const chiNhanh = useBranches();
  const noiNhan = (chiNhanh.data ?? []).filter((b) => b.isActive && b.code !== cn);
  const sp = useQueries({
    queries: skus.map((s) => ({
      queryKey: ['dd-hang-ma', s], staleTime: 60_000,
      queryFn: () => api.get<SanPham[]>('/api/v1/products', { search: s, status: 'active', pageSize: 20 }).then((ds) => ds.find((x) => x.sku.toUpperCase() === s.toUpperCase()) ?? null),
    })),
  });
  const tonDi = useQuery({ queryKey: ['dd-lp', 'ton', cn, ngay, skus.join(',')], enabled: di && !!cn && skus.length > 0 && /^\d{4}-\d{2}-\d{2}$/.test(ngay), queryFn: () => ckApi.stock({ branchCode: cn, date: ngay, skus }) });

  // Xin hàng về: nơi xin = chi nhánh cùng cấp trên; nơi chọn phải nhận chi nhánh đang làm là nơi được chuyển tới; tên / tồn theo nơi xin
  const dmCn = useQuery({ queryKey: ['dd-dn', 'danh-muc', cn], enabled: !di && !!cn, queryFn: () => dnApi.danhMuc(cn) });
  const noiXin = (dmCn.data?.receiveBranches ?? []).filter((b) => !b.isParent && b.code !== cn);
  const dmNoi = useQuery({ queryKey: ['dd-dn', 'danh-muc', noi], enabled: !di && !!noi, retry: false, queryFn: () => dnApi.danhMuc(noi) });
  const hangVe = useQuery({ queryKey: ['dd-dn', 'hang', noi, skus.join(',')], enabled: !di && !!noi && skus.length > 0, queryFn: () => dnApi.hang(noi, skus) });
  const chanNoi = di || !noi ? '' : dmNoi.isError ? (laKhongQuyen(dmNoi.error) ? t('didong:lp.khong_quyen_noi') : cauLoi(dmNoi.error))
    : dmNoi.data && !dmNoi.data.receiveBranches.some((r) => r.code === cn) ? t('didong:lp.khong_cung_cap', { cn: tenCn }) : '';

  // dòng đủ tên, đơn vị, tồn theo chiều đang chọn
  const infoVe = new Map((hangVe.data ?? []).map((h) => [h.sku.toUpperCase(), h]));
  const dongDu: DongDeNghi[] = dong.map((x, i) => {
    if (di) {
      const p = sp[i]?.data;
      const s = tonDi.data;
      const ton = s && x.sku in s.stock ? tron((s.stock[x.sku] ?? 0) - (s.stockZ?.[x.sku] ?? 0)) : s ? 0 : null;
      return p ? { ...x, sku: p.sku, name: p.name, unit: p.unit ?? '', ton } : { ...x, ton };
    }
    const h = infoVe.get(x.sku.toUpperCase());
    const p = sp[i]?.data;
    // chưa chọn nơi xin: tên / đơn vị lấy theo danh mục mặt hàng
    return h ? { ...x, sku: h.sku, name: h.name, unit: h.unit, ton: h.stock } : p ? { ...x, sku: p.sku, name: p.name, unit: p.unit ?? '', ton: null } : { ...x, ton: null };
  });
  const khongCo = di ? dong.filter((_, i) => sp[i]?.isSuccess && !sp[i]!.data).map((x) => x.sku) : hangVe.isSuccess ? dong.filter((x) => !infoVe.has(x.sku.toUpperCase())).map((x) => x.sku) : [];
  const dangTai = di ? sp.some((x) => x.isLoading) || tonDi.isFetching : hangVe.isFetching || dmNoi.isFetching;
  const loi = kiemLapPhieu(noi, di ? ngay : homNay, dongDu, khongCo);
  const lyDo = chanNoi || (loi ? t(loi === 'chua_chon_noi' ? `didong:lp.loi_chua_chon_noi_${kieu}` : `didong:lp.loi_${loi}`) : '');
  const khoa = !!lyDo || dangTai;

  // chỉ đổi chiều chưa tính là nhập; mã, nơi mang từ Xem tồn sang cũng không
  const anh = JSON.stringify([noi, ngay, ghiChu.trim(), dong.map((x) => [x.sku, x.qty])]);
  const [dauTien, setDauTien] = useState(anh);
  const roi = useRoiMan(anh !== dauTien, `${GOC}${di ? '' : '?tab=de-nghi'}`);
  const m = useMutation({
    mutationFn: async (mode: 'draft' | 'ship' | 'de-nghi') => {
      if (mode === 'de-nghi') return { mode, so: (await dnApi.save(thanXinHang(cn, noi, ghiChu, dongDu))).docNo };
      return { mode, so: (await ckApi.create(thanPhieuChuyen(cn, noi, ngay, ghiChu, dongDu, mode))).docNo };
    },
    onSuccess: ({ mode, so }) => {
      void qc.invalidateQueries({ queryKey: mode === 'de-nghi' ? ['dd-dn'] : ['dd-ck'] });
      const bao = mode === 'de-nghi' ? t('didong:dc.da_gui_de_nghi', { so }) : t(mode === 'ship' ? 'didong:lp.da_xuat' : 'didong:lp.da_ghi_nhap', { so });
      roi.di(`${GOC}?${mode === 'de-nghi' ? 'tab=de-nghi&' : ''}ok=${encodeURIComponent(bao)}`);
    },
    onError: () => { if (roi.dangHoi) roi.oLai(); },
  });

  const doiKieu = (k: KieuLap) => { if (k === kieu) return; setKieu(k); setNoi(''); m.reset(); if (anh === dauTien) setDauTien(JSON.stringify(['', ngay, ghiChu.trim(), dong.map((x) => [x.sku, x.qty])])); };
  const doiSo = (sku: string, s: string) => { setGo((g) => ({ ...g, [sku]: s })); const n = soNhap(s); setDong((d) => d.map((y) => (y.sku === sku ? { ...y, qty: Number.isNaN(n) ? 0 : n } : y))); };
  const buoc = (sku: string, n: number) => { setGo((g) => { const { [sku]: _bo, ...con } = g; return con; }); setDong((d) => d.map((y) => (y.sku === sku ? { ...y, qty: tron(Math.max(0, n)) } : y))); };
  const them = (ma: string) => { setGo((g) => { const { [ma]: _bo, ...con } = g; return con; }); setDong((d) => themMaDeNghi(d, ma)); };

  if (!chieuCo.length) {
    return (
      <div className="dd-trang">
        <DauMan tieuDe={t('didong:lp.tieu_de_di')} ve={GOC} />
        <main className="dd-than"><div className="dd-bao dd-bao-loi">{t('didong:lp.khong_quyen')}</div></main>
      </div>
    );
  }
  const nhanNoi = t(di ? 'didong:lp.noi_nhan' : 'didong:lp.xin_tu');
  const dsNoi = di ? noiNhan.map((b) => ({ code: b.code, name: b.name })) : noiXin;
  const noiLa = noi && !dsNoi.some((b) => b.code === noi) ? [{ code: noi, name: noi }] : []; // nơi mang từ Xem tồn mà không nằm trong danh sách: vẫn hiện để báo
  return (
    <div className="dd-trang">
      <DauMan tieuDe={t(di ? 'didong:lp.tieu_de_di' : 'didong:lp.tieu_de_ve')} phu={t(di ? 'didong:lp.phu_di' : 'didong:lp.phu_ve')} onVe={roi.onVe} />
      <main className="dd-than">
        {chieuCo.length > 1 && (
          <div className="dd-pham-vi dd-chieu" role="group" aria-label={t('didong:lp.chieu')}>
            {chieuCo.map((k) => <button key={k} type="button" aria-pressed={kieu === k} onClick={() => doiKieu(k)}>{t(`didong:lp.kieu_${k}`)}</button>)}
          </div>
        )}
        <section className={`dd-khoi${di ? '' : ' dd-lp-ve'}`}>
          <div className="dd-o dd-lp-cua-toi"><span>{t(di ? 'didong:lp.kho_xuat' : 'didong:lp.kho_nhan')}</span><b>{tenCn} · {cn}</b></div>
          <label className="dd-o dd-lp-noi">
            <span>{nhanNoi} <span className="dd-sao">*</span></span>
            <select value={noi} onChange={(e) => setNoi(e.target.value)}>
              <option value="">{t('didong:lp.chon_noi')}</option>
              {[...noiLa, ...dsNoi].map((b) => <option key={b.code} value={b.code}>{b.name} · {b.code}</option>)}
            </select>
            {chanNoi && <span className="dd-lp-loi" role="alert">{chanNoi}</span>}
          </label>
          <div className="dd-hai-lech dd-lp-ngay">
            {di
              ? <label className="dd-o"><span>{t('didong:lp.ngay_xuat')} <span className="dd-sao">*</span></span><NgayInput required value={ngay} onChange={(e) => setNgay(e.target.value)} /></label>
              : <label className="dd-o"><span>{t('didong:lp.ngay_de_nghi')} <span className="dd-sao">*</span></span><NgayInput value={homNay} disabled title={t('didong:lp.ngay_de_nghi_tip')} /></label>}
            <label className="dd-o">{t('didong:dc.ghi_chu')}<input maxLength={500} value={ghiChu} placeholder={t('didong:lp.ghi_chu_goi_y')} onChange={(e) => setGhiChu(e.target.value)} /></label>
          </div>
        </section>
        <h2 className="dd-muc">{t('didong:lp.hang_chuyen', { n: dong.length })} <span className="dd-sao">*</span></h2>
        <TimHang goiY={t('didong:lp.tim')} tamDung={roi.dangHoi} onMa={them} />
        <ul className="dd-ds">
          {dongDu.map((x) => {
            const e = loiDongLap(x, !khongCo.includes(x.sku));
            const goiY = e === 'khong_co_ma' ? t('didong:lp.khong_co_ma') : e === 'so_luong' ? t('didong:lp.nhap_so') : e === 'vuot_ton' ? t('didong:lp.vuot_ton', { n: num(x.ton ?? 0) })
              : x.ton === null ? '' : t(di ? 'didong:lp.ton' : 'didong:lp.noi_con', { n: num(x.ton) });
            const ten = x.name || x.sku;
            return (
              <li key={x.sku} className="dd-the-hang dd-the-doc dd-lp-dong">
                <div className="dd-lp-dau">
                  <span className="dd-ten"><b>{ten}</b><span>{x.sku}</span></span>
                  <button type="button" className="dd-bo" aria-label={t('didong:lp.bo_dong', { ten })} title={t('didong:lp.bo_dong', { ten })} onClick={() => setDong((d) => d.filter((y) => y.sku !== x.sku))}>×</button>
                </div>
                <div className="dd-lp-so">
                  <div className={`dd-buoc-so${e ? ' dd-buoc-loi' : ''}`}>
                    <button type="button" aria-label={t('didong:lp.bot')} onClick={() => buoc(x.sku, x.qty - 1)}>−</button>
                    <input inputMode="decimal" aria-label={t('didong:lp.so_luong_cua', { ten })} value={go[x.sku] ?? String(x.qty).replace('.', ',')} onFocus={(ev) => ev.target.select()} onChange={(ev) => doiSo(x.sku, ev.target.value)} />
                    <button type="button" aria-label={t('didong:lp.them_1')} onClick={() => buoc(x.sku, x.qty + 1)}>+</button>
                  </div>
                  <span>{x.unit}</span>
                  <span className={e ? 'dd-lp-goi-y dd-lp-loi' : 'dd-lp-goi-y'}>{goiY}</span>
                </div>
              </li>
            );
          })}
        </ul>
        {m.isError && <div className="dd-bao dd-bao-loi" role="alert">{cauLoi(m.error)}</div>}
      </main>
      <footer className="dd-chan">
        <span className="dd-mo">{t(!di ? 'didong:lp.hieu_luc_ve' : quyen.xuat ? 'didong:lp.hieu_luc_di' : 'didong:lp.hieu_luc_di_nhap')}</span>
        <span className="dd-mo dd-lp-bat-buoc"><span className="dd-sao">*</span> {t('didong:lp.bat_buoc')}</span>
        <div className="dd-chan-ngang">
          {di && <button type="button" className="dd-nut dd-nut-phu" disabled={khoa || m.isPending} title={m.isPending ? t('didong:chung.dang_ghi') : dangTai ? t('didong:dang_tai') : lyDo || undefined} onClick={() => m.mutate('draft')}>{t('didong:lp.ghi_nhap')}</button>}
          {(!di || quyen.xuat) && (
            <button type="button" className="dd-nut dd-lp-chinh" disabled={khoa || m.isPending} title={m.isPending ? t('didong:chung.dang_ghi') : dangTai ? t('didong:dang_tai') : lyDo || undefined} onClick={() => m.mutate(di ? 'ship' : 'de-nghi')}>
              {lyDo || t(di ? 'didong:lp.xuat_kho' : 'didong:lp.gui_de_nghi')}
            </button>
          )}
        </div>
        {di && !quyen.xuat && lyDo && <span className="dd-mo dd-lp-loi">{lyDo}</span>}
      </footer>
      <HoiRoiMan roi={roi} dangGhi={m.isPending} nhap={di ? { khoa: m.isPending ? undefined : lyDo || (dangTai ? t('didong:dang_tai') : undefined), luu: () => m.mutate('draft') } : undefined} />
    </div>
  );
}
