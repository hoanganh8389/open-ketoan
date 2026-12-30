// [2026-12-24 05:12 PM kiennt] NT-HT-007 — từ Chi tiết tồn tích chọn nơi còn hàng: lập đề nghị điều chuyển hàng về chi nhánh đang làm, mỗi nơi một đề nghị (đóng góp)
/**
 * ============================================================================================================================
 * ĐỀ NGHỊ ĐIỀU CHUYỂN HÀNG VỀ (/m/dieu-chuyen/xin-hang?sku=…&tu=A,B)
 * ----------------------------------------------------------------------------------------------------------------------------
 * Đề nghị KHO04 có bên xuất = nơi được tích, bên nhận = chi nhánh đang làm; cùng lệnh POST /api/v1/m/de-nghi-dieu-chuyen/phieu.
 * Máy chủ kiểm quyền lập đề nghị tại bên xuất và cơ cấu (cùng cấp trên / cấp trên) ⇒ đọc danh mục của từng nơi trước, nơi nào
 * không lập được thì báo ngay và bỏ qua. Gửi lần lượt; nơi nào lỗi thì giữ lại trên màn để sửa, nơi đã gửi không gửi lại.
 * ============================================================================================================================
 */
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query';
import { num } from '@/lib/format';
import { dnApi } from '@/phan-he/kho/de-nghi/api';
import { GOC_DI_DONG, useChuDiDong } from './khung';
import { DauMan, laKhongQuyen, useCauLoi, useTenChiNhanh, useTenCn } from './KhungMan';

const GOC = `${GOC_DI_DONG}/dieu-chuyen`;
const soNhap = (s: string) => { const n = Number(s.replace(/\s/g, '').replace(',', '.')); return s.trim() && Number.isFinite(n) ? n : NaN; };

export function XinHangDiDong() {
  const t = useChuDiDong();
  const nav = useNavigate();
  const qc = useQueryClient();
  const cauLoi = useCauLoi();
  const { cn } = useTenCn();
  const tenCua = useTenChiNhanh();
  const [tham] = useSearchParams();
  const sku = tham.get('sku') ?? '';
  const noi = [...new Set((tham.get('tu') ?? '').split(',').filter((x) => x && x !== cn))];
  const [go, setGo] = useState<Record<string, string>>({});
  const [ghiChu, setGhiChu] = useState('');
  const [daGui, setDaGui] = useState<Record<string, string>>({});
  const [loiGui, setLoiGui] = useState<Record<string, string>>({});
  const q = useQueries({
    queries: noi.map((b) => ({
      queryKey: ['dd-dn', 'xin', b, sku], enabled: !!sku, retry: false,
      queryFn: async () => { const [dm, hang] = await Promise.all([dnApi.danhMuc(b), dnApi.hang(b, [sku])]); return { dm, hang: hang[0] }; },
    })),
  });
  const ds = noi.map((b, i) => {
    const x = q[i]!;
    const n = soNhap(go[b] ?? '');
    const h = x.data?.hang;
    const chan = x.isError ? (laKhongQuyen(x.error) ? t('didong:xh.khong_quyen') : cauLoi(x.error))
      : x.data && !x.data.dm.receiveBranches.some((r) => r.code === cn) ? t('didong:xh.khong_cung_cap')
        : x.data && !h ? t('didong:dc.khong_co_ma') : '';
    return { b, h, chan, n, coSo: !!(go[b] ?? '').trim(), vuot: !!h && n > h.stock + 1e-9, dangTai: x.isLoading };
  });
  const ten = ds.find((x) => x.h)?.h?.name ?? sku;
  const gui = ds.filter((x) => !x.chan && !daGui[x.b] && x.coSo);
  const loi = ds.some((x) => x.dangTai) ? t('didong:dang_tai') : !gui.length ? t('didong:xh.chua_so') : gui.some((x) => !(x.n > 0)) ? t('didong:dc.loi_dn_so_luong') : gui.some((x) => x.vuot) ? t('didong:xh.vuot_ton') : undefined;
  const m = useMutation({
    mutationFn: async () => {
      const xong: Record<string, string> = {};
      const hong: Record<string, string> = {};
      for (const x of gui) {
        try {
          const p = await dnApi.save({ branchCode: x.b, toBranchCode: cn, note: ghiChu.trim() || undefined, source: 'ketoan', lines: [{ sku: x.h!.sku, name: x.h!.name, unit: x.h!.unit, qty: x.n }] });
          xong[x.b] = p.docNo;
        } catch (e) { hong[x.b] = cauLoi(e); } // lỗi của từng nơi hiện ngay dưới nơi đó
      }
      return { xong, hong };
    },
    onSuccess: ({ xong, hong }) => {
      void qc.invalidateQueries({ queryKey: ['dd-dn'] });
      const tatCa = { ...daGui, ...xong };
      setDaGui(tatCa); setLoiGui(hong);
      if (!Object.keys(hong).length) nav(`${GOC}?tab=de-nghi&ok=${encodeURIComponent(t('didong:dc.da_gui_de_nghi', { so: Object.values(tatCa).join(', ') }))}`, { replace: true });
    },
  });
  return (
    <div className="dd-trang">
      <DauMan tieuDe={t('didong:dc.de_nghi_tieu_de')} ve={`${GOC_DI_DONG}/xem-ton?ma=${encodeURIComponent(sku)}`} />
      <main className="dd-than">
        <section className="dd-khoi"><div className="dd-ten dd-ten-lon"><b>{ten}</b><span>{sku} · {t('didong:xh.chuyen_ve', { cn: tenCua(cn) })}</span></div></section>
        <ul className="dd-ds">
          {ds.map((x) => (
            <li key={x.b} className={`dd-the-hang${x.vuot || loiGui[x.b] ? ' dd-lech' : ''}`}>
              <span className="dd-ten">
                <b>{tenCua(x.b)}</b>
                <span>{x.dangTai ? t('didong:dang_tai') : daGui[x.b] ? t('didong:xh.da_gui', { so: daGui[x.b]! }) : x.chan || t('didong:xh.con', { n: num(x.h?.stock ?? 0), dvt: x.h?.unit ?? '' })}</span>
                {loiGui[x.b] && <span className="dd-do">{loiGui[x.b]}</span>}
              </span>
              {!x.chan && !x.dangTai && !daGui[x.b] && <label className="dd-thuc-nhan"><input inputMode="decimal" placeholder="0" aria-label={t('didong:xh.so_xin', { noi: tenCua(x.b) })} value={go[x.b] ?? ''} onChange={(e) => { const v = e.target.value; setGo((g) => ({ ...g, [x.b]: v })); }} /></label>}
            </li>
          ))}
        </ul>
        <label className="dd-o">{t('didong:dc.ghi_chu')}<input maxLength={500} value={ghiChu} onChange={(e) => setGhiChu(e.target.value)} /></label>
      </main>
      <footer className="dd-chan">
        <button type="button" className="dd-nut" disabled={!!loi || m.isPending} title={m.isPending ? t('didong:chung.dang_ghi') : loi} onClick={() => m.mutate()}>{t('didong:dc.gui_de_nghi')}</button>
      </footer>
    </div>
  );
}
