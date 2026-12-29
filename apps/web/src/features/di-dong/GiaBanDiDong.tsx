// [2026-12-24 11:17 AM kiennt] NT-HT-007 — GĐ3: Giá bán trên điện thoại /m/gia-ban — bảng giá của shop, tìm / quét mã, sửa một giá (đóng góp)
/**
 * ============================================================================================================================
 * GIÁ BÁN (/m/gia-ban) — theo bản vẽ "Setup giá bán"
 * ----------------------------------------------------------------------------------------------------------------------------
 * Chọn bảng giá (mặc định bảng của shop), tìm hoặc quét mã, chạm một dòng để sửa giá theo đơn vị, Ghi giá = cùng lệnh với
 * DM14 (PUT /api/v1/catalog/price-lists/:code/prices). Sửa được khi có nút Sửa của DM14 (hoặc quyền ghi danh mục như bản
 * máy tính) và bảng không phải bảng tự động. Máy chủ vẫn kiểm quyền và giá đã bị người khác sửa (expected).
 * ============================================================================================================================
 */
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { money } from '@/lib/format';
import { quyenCua, useChuDiDong } from './khung';
import { DauMan, TamDuoi, useCauLoi, useTenCn } from './KhungMan';
import { OMaHang } from './OMaHang';
import { HinhVe } from './HinhVe';
import { bangCuaShop, docGia, dongTheoMa, donViCuaMa, locDongGia, thanGhiGia, type BangGia, type DongGia } from './giaBan';

const TOI_DA = 200;

export function GiaBanDiDong() {
  const t = useChuDiDong();
  const { can } = useAuth();
  const { cn } = useTenCn();
  const cauLoi = useCauLoi();
  const qBang = useQuery({ queryKey: ['dd-gia', 'bang'], queryFn: () => api.get<BangGia[]>('/api/v1/catalog/price-lists') });
  const [chon, setChon] = useState('');
  const bang = (qBang.data ?? []).find((b) => b.code === chon) ?? bangCuaShop(qBang.data ?? [], cn);
  const qDong = useQuery({ queryKey: ['dd-gia', 'dong', bang?.code], enabled: !!bang, queryFn: () => api.get<{ rows: DongGia[] }>(`/api/v1/catalog/price-lists/${encodeURIComponent(bang!.code)}/rows`) });
  const [tim, setTim] = useState('');
  const [sua, setSua] = useState<string | null>(null);
  const [bao, setBao] = useState('');
  const quyenSua = quyenCua('he-thong.bang-gia', 'update');
  const duocSua = !!bang && !bang.isAuto && ((!!quyenSua && can(quyenSua)) || can('catalog:write'));
  const tatCa = qDong.data?.rows ?? [];
  const theoMa = useMemo(() => dongTheoMa(tatCa), [tatCa]);
  const loc = locDongGia(theoMa, tim);
  const coGia = theoMa.filter((r) => r.price !== null).length;

  const tenBang = (b: BangGia) => `${b.name}${b.isCompany ? ` · ${t('didong:gb.cong_ty')}` : ''}${b.isAuto ? ` · ${t('didong:gb.tu_dong')}` : ''}`;

  // [2026-12-24 02:39 PM kiennt] NT-HT-007 — Giá bán đúng bản vẽ: nút chọn bảng giá, mỗi mặt hàng một thẻ, tấm sửa giá có ô giá lớn (đóng góp)
  return (
    <div className="dd-trang">
      <DauMan tieuDe={t('didong:gb.tieu_de')}>
        <label className="dd-chon-bang">
          <span>{t('didong:gb.bang_gia')}<b>{bang ? tenBang(bang) : '—'}</b></span>
          <HinhVe k="xuong" co={18} net={2.2} />
          <select value={bang?.code ?? ''} onChange={(e) => { setChon(e.target.value); setSua(null); setBao(''); }}>
            {(qBang.data ?? []).filter((b) => b.isActive).map((b) => <option key={b.code} value={b.code}>{tenBang(b)}</option>)}
          </select>
        </label>
        <OMaHang giaTri={tim} onDoi={setTim} goiY={t('didong:gb.tim')} onGui={(m) => { setTim(m); const r = theoMa.find((x) => x.sku.toUpperCase() === m.toUpperCase()); if (r && duocSua) setSua(r.sku); }} />
      </DauMan>
      <main className="dd-than">
        {bao && <div className="dd-bao dd-bao-tot" role="status">{bao}</div>}
        {bang?.isAuto && <div className="dd-bao">{t('didong:gb.bang_tu_dong')}</div>}
        {bang && !bang.isAuto && !duocSua && <div className="dd-bao">{t('didong:gb.chi_xem')}</div>}
        {(qBang.isLoading || qDong.isLoading) && <div className="dd-tai">{t('didong:dang_tai')}</div>}
        {(qBang.isError || qDong.isError) && <div className="dd-bao dd-bao-loi">{cauLoi(qBang.error ?? qDong.error)}</div>}
        {qBang.isSuccess && !bang && <div className="dd-bao">{t('didong:gb.khong_bang')}</div>}
        {qDong.isSuccess && (
          <>
            <p className="dd-mo">{t('didong:gb.dem', { co: coGia, tong: theoMa.length })}</p>
            <ul className="dd-ds">
              {loc.slice(0, TOI_DA).map((r) => (
                <li key={r.sku}>
                  <button type="button" className={sua === r.sku ? 'dd-the-hang dd-chon' : 'dd-the-hang'} disabled={!duocSua} title={duocSua ? undefined : t('didong:gb.chi_xem')} onClick={() => { setSua(r.sku); setBao(''); }}>
                    <span className="dd-ten"><b>{r.name}</b><span>{r.sku} · {r.unit}</span></span>
                    {r.price !== null ? <span className="dd-so">{money(r.price)}</span> : <span className="dd-chua-gia">{t('didong:gb.chua_co_gia')}</span>}
                  </button>
                </li>
              ))}
            </ul>
            {loc.length > TOI_DA && <p className="dd-mo">{t('didong:gb.con_nua', { n: loc.length - TOI_DA })}</p>}
            {!loc.length && <p className="dd-mo">{t('didong:gb.khong_thay', { q: tim })}</p>}
          </>
        )}
      </main>
      {sua && bang && <SuaGia bang={bang} donVi={donViCuaMa(tatCa, sua)} onDong={() => setSua(null)} onXong={(m) => { setSua(null); setBao(m); }} />}
    </div>
  );
}

function SuaGia({ bang, donVi, onDong, onXong }: { bang: BangGia; donVi: DongGia[]; onDong: () => void; onXong: (bao: string) => void }) {
  const t = useChuDiDong();
  const qc = useQueryClient();
  const cauLoi = useCauLoi();
  const [unit, setUnit] = useState(donVi[0]?.unit ?? '');
  const r = donVi.find((x) => x.unit === unit) ?? donVi[0];
  const [go, setGo] = useState(r?.price !== null && r?.price !== undefined ? String(r.price) : '');
  const gia = docGia(go);
  const m = useMutation({
    mutationFn: () => api.put(`/api/v1/catalog/price-lists/${encodeURIComponent(bang.code)}/prices`, thanGhiGia(r!, gia!)),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['dd-gia', 'dong', bang.code] }); onXong(t('didong:gb.da_ghi', { ten: r!.name, gia: money(gia!), dvt: r!.unit })); },
  });
  if (!r) return null;
  const lyDo = gia === null ? t('didong:gb.loi_gia') : gia === r.price ? t('didong:gb.loi_trung') : undefined;
  return (
    <TamDuoi nhan={r.name}>
        <div className="dd-ten">
          <h2>{r.name}</h2>
          <span>{r.sku} · {bang.name} · {r.price !== null ? t('didong:gb.gia_hien_tai', { gia: money(r.price), dvt: r.unit }) : t('didong:gb.chua_co_gia')}</span>
        </div>
        <label className="dd-o dd-o-lon dd-gia-moi">{t('didong:gb.gia_moi', { dvt: r.unit })}
          <input inputMode="numeric" autoFocus value={gia !== null ? money(gia) : go} onChange={(e) => setGo(e.target.value)} />
        </label>
        {donVi.length > 1 && (
          <label className="dd-o dd-o-lon">{t('didong:gb.don_vi')}
            <select value={unit} onChange={(e) => { const u = e.target.value; setUnit(u); const x = donVi.find((d) => d.unit === u); setGo(x?.price != null ? String(x.price) : ''); }}>
              {donVi.map((d) => <option key={d.unit} value={d.unit}>{d.unit}{d.isDefault ? ` (${t('didong:gb.don_vi_chinh')})` : ''}{d.price !== null ? ` · ${money(d.price)}` : ''}</option>)}
            </select>
          </label>
        )}
        <div className="dd-bao">{t('didong:gb.ap_ngay', { bang: bang.name })}</div>
        {m.isError && <div className="dd-bao dd-bao-loi">{cauLoi(m.error)}</div>}
        <div className="dd-chan-ngang">
          <button type="button" className="dd-nut dd-nut-phu" onClick={onDong}>{t('didong:gb.huy')}</button>
          <button type="button" className="dd-nut" disabled={!!lyDo || m.isPending} title={m.isPending ? t('didong:chung.dang_ghi') : lyDo} onClick={() => m.mutate()}>{t('didong:gb.ghi_gia')}</button>
        </div>
    </TamDuoi>
  );
}
