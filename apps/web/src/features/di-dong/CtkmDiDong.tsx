// [2026-12-24 11:32 AM kiennt] NT-HT-007 — GĐ3: CTKM trên điện thoại /m/ctkm — chương trình của shop + tạo mới 4 bước (8 loại BH18), ghi nháp / gửi duyệt / duyệt và phát hành (đóng góp)
/**
 * ============================================================================================================================
 * CTKM (/m/ctkm) — theo bản vẽ "Setup chương trình khuyến mại" bước 1–4 và 7 bảng cách tính
 * ----------------------------------------------------------------------------------------------------------------------------
 * Danh sách: bản nháp / chương trình của BH18 áp cho shop đang làm (mọi cửa hàng hoặc có chi nhánh này), chỉ xem.
 * Tạo mới: cùng form 8 loại của BH18 (old-types) chia 4 bước — 1 Loại, mã, tên · 2 Thời gian, điều kiện đơn · 3 Cửa hàng áp,
 * lượt mỗi khách · 4 Cách tính (bảng hàng / quà thêm bằng quét mã). Ô nâng cao của BH18 (hạng thẻ, nhóm hàng, khách bắt buộc,
 * hạch toán thủ công, ưu tiên, trần NĐ81, ĐVT khác đơn vị nhỏ nhất, nhiều combo, chọn kênh cụ thể) sửa trên máy tính.
 * Nút: Ghi nháp / Gửi duyệt cần settings:write như BH18 (luôn hiện, kể cả người có quyền duyệt); Duyệt và phát hành cần thêm nút Duyệt chương trình của BH18.
 * ============================================================================================================================
 */
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { date, today } from '@/lib/format';
import { useBranches } from '@/components/filters';
import { useMyBranches } from '@/components/ChiNhanhLamViec';
import { emptyCk, emptyFixed, emptyQty, emptyUnit, type UnitRow } from '../../../../../modules/pos/web/screens/khuyen-mai/old-types';
import { GOC_DI_DONG, quyenCua, useChuDiDong } from './khung';
import { DauMan, laKhongQuyen, useCauLoi, useTenCn } from './KhungMan';
import { OMaHang } from './OMaHang';
import { OLD_TYPES, banCuaShop, bangCua, dongBang, duyetPhatHanh, emptyOld, loiBuoc, nextPolicyCode, suaDongBang, tenLoai, thanCtkm, themMaBang, type BanNhap, type Bang, type Buoc, type OldForm, type OldType } from './ctkm';

const GOC = `${GOC_DI_DONG}/ctkm`;
const M = '/api/v1/m/pos';
const THU = [1, 2, 3, 4, 5, 6, 0] as const;

const mauDong = (t: OldType, b: Bang): (() => UnitRow) => (b === 'qua' || t === 'bxgy' ? emptyQty : t === 'ck' ? emptyCk : t === 'fixed' || t === 'batch' ? emptyFixed : emptyUnit);
/** Ô của một dòng theo loại: [khoá trong dòng, khoá chữ]. */
const oDong = (t: OldType, b: Bang): [string, string][] => {
  if (b === 'qua' || t === 'bxgy') return [['qty', 'ct.so_luong']];
  if (t === 'ck') return [['fromQty', 'ct.tu_sl'], ['pct', 'ct.ck_pct'], ['amount', 'ct.ck_tien'], ['maxDiscount', 'ct.toi_da']];
  if (t === 'fixed') return [['fromQty', 'ct.tu_sl'], ['price', 'ct.gia_moi']];
  if (t === 'batch') return [['hsdValue', 'ct.so_lo'], ['price', 'ct.gia_moi']];
  return [];
};

export function CtkmDiDong() {
  const t = useChuDiDong();
  const { can } = useAuth();
  const { cn, tenCn } = useTenCn();
  const cauLoi = useCauLoi();
  const [sp] = useSearchParams();
  const q = useQuery({ queryKey: ['dd-km', 'ds'], queryFn: () => api.get<BanNhap[]>(`${M}/promo/drafts`, {}) });
  const ds = banCuaShop(q.data ?? [], cn).slice(0, 50);
  const ok = sp.get('ok');
  return (
    <div className="dd-trang">
      <DauMan tieuDe={t('didong:ct.tieu_de')} phai={tenCn}><p>{t('didong:ct.mo_ta', { cn: tenCn })}</p></DauMan>
      <main className="dd-than">
        {ok && <div className="dd-bao dd-bao-tot" role="status">{ok}</div>}
        {can('settings:write') && <Link className="dd-nut" to={`${GOC}/moi`}>{t('didong:ct.tao_moi')}</Link>}
        {q.isLoading && <div className="dd-tai">{t('didong:dang_tai')}</div>}
        {q.isError && <div className="dd-bao dd-bao-loi">{laKhongQuyen(q.error) ? t('didong:chung.khong_quyen') : cauLoi(q.error)}</div>}
        {q.isSuccess && !ds.length && <p className="dd-mo">{t('didong:ct.rong')}</p>}
        <ul className="dd-ds-the">
          {ds.map((d) => (
            <li key={d.id}>
              <div className="dd-the-dong">
                <div className="dd-the-dau"><b>{d.key}</b><span className="dd-the">{t(`didong:ct.tt_${d.status}`)}</span></div>
                <div>{d.reason || '—'}</div>
                <div className="dd-mo">{t('didong:ct.ap_tu', { ngay: date(d.effectiveFrom) })} · {d.branchCodes.length ? d.branchCodes.join(', ') : t('didong:ct.moi_cua_hang')} · {d.createdByName}</div>
              </div>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}

export function CtkmMoiDiDong() {
  const t = useChuDiDong();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { can } = useAuth();
  const { cn, tenCn } = useTenCn();
  const cauLoi = useCauLoi();
  const cua = useMyBranches();
  const tenCnCua = new Map((useBranches().data ?? []).map((b) => [b.code, b.name]));
  const nay = today();
  const [f, setF] = useState<OldForm>(() => ({ ...emptyOld('ck', nay), branchCodes: cn ? [cn] : [] }));
  const [tatCa, setTatCa] = useState(false);
  const [buoc, setBuoc] = useState<Buoc>(1);
  const [ten, setTen] = useState<Record<string, string>>({});
  const [ma, setMa] = useState<Record<Bang, string>>({ mua: '', qua: '' });
  const [baoMa, setBaoMa] = useState('');
  const [id, setId] = useState<string | null>(null);
  const set = (p: Partial<OldForm>) => setF((x) => ({ ...x, ...p }));
  // Mã gợi ý TGS_<MMYY>_<NN>: từ bản nháp + chương trình đang có (như nút Thêm của BH18); người dùng vẫn sửa được.
  const qMa = useQuery({
    queryKey: ['dd-km', 'ma', nay], staleTime: 60_000,
    queryFn: async () => {
      const [nhap, cs] = await Promise.all([api.get<BanNhap[]>(`${M}/promo/drafts`, { q: 'TGS_' }).catch(() => [] as BanNhap[]), api.get<{ items: { key: string }[] }>('/api/v1/policies', { domain: 'sale' }).catch(() => ({ items: [] }))]);
      return nextPolicyCode([...nhap.map((d) => d.key), ...cs.items.map((p) => p.key)], nay);
    },
  });
  const key = f.key || qMa.data || '';
  const fx: OldForm = { ...f, key };
  const loi = loiBuoc(fx, tatCa);
  const quyenDuyet = quyenCua('pos.khuyen-mai', 'approve');
  const duocDuyet = !!quyenDuyet && can(quyenDuyet);
  const duocGhi = can('settings:write');

  const them = async (b: Bang, x: string) => {
    const sku = x.trim();
    if (!sku) return;
    setBaoMa('');
    try {
      const p = await api.get<{ sku: string; name: string }>(`/api/v1/catalog/products/${encodeURIComponent(sku)}`);
      const r = themMaBang(fx, b, p.sku, mauDong(f.type, b));
      setTen((m) => ({ ...m, [p.sku]: p.name }));
      if (r.trung) setBaoMa(t('didong:ct.da_co_ma', { ma: p.sku })); else { setF(r.f); setBaoMa(t('didong:ct.da_them', { ten: p.name })); }
    } catch (e) {
      setBaoMa(e instanceof ApiError && e.status === 404 ? t('didong:nm.khong_co_ma', { ma: sku }) : cauLoi(e));
    }
  };

  const ghi = useMutation({
    mutationFn: async (buocGhi: 'nhap' | 'gui' | 'duyet') => {
      const than = thanCtkm(fx, tatCa, buocGhi !== 'nhap');
      const r = id ? await api.put<{ draft: BanNhap }>(`${M}/promo/drafts/${id}`, than) : await api.post<{ draft: BanNhap }>(`${M}/promo/drafts`, than);
      setId(r.draft.id);
      const version = buocGhi === 'duyet' ? await duyetPhatHanh(api, r.draft) : null;
      return { buocGhi, version };
    },
    onSuccess: ({ buocGhi, version }) => {
      void qc.invalidateQueries({ queryKey: ['dd-km'] });
      const bao = buocGhi === 'duyet' ? t('didong:ct.da_phat_hanh', { ma: key, ban: version ?? '' }) : buocGhi === 'gui' ? t('didong:ct.da_gui', { ma: key }) : t('didong:ct.da_ghi', { ma: key });
      nav(`${GOC}?ok=${encodeURIComponent(bao)}`, { replace: true });
    },
  });
  const loiDau = (b: Buoc) => (loi[b][0] ? (b === 4 ? loi[4][0]! : t(`didong:ct.loi_${loi[b][0]}`)) : undefined);
  const chan = ghi.isPending ? t('didong:chung.dang_ghi') : loiDau(1) ?? loiDau(2) ?? loiDau(3) ?? loiDau(4);

  return (
    <div className="dd-trang">
      <DauMan tieuDe={t('didong:ct.moi_tieu_de')} ve={GOC} phai={tenCn}>
        <p>{tenLoai(f.type)} · {key}{id ? ` · ${t('didong:ct.da_luu_nhap')}` : ''}</p>
        <nav className="dd-tab dd-ct-buoc" aria-label={t('didong:ct.cac_buoc')}>
          {([1, 2, 3, 4] as Buoc[]).map((b) => (
            <button key={b} type="button" className={b === buoc ? 'dd-tab-chon' : undefined} aria-current={b === buoc ? 'step' : undefined} onClick={() => setBuoc(b)}>
              {b} {t(`didong:ct.buoc_${b}`)}{loi[b].length ? ' •' : ''}
            </button>
          ))}
        </nav>
      </DauMan>
      <main className="dd-than">
        {!duocGhi && <div className="dd-bao dd-bao-loi">{t('didong:ct.khong_quyen_ghi')}</div>}
        {buoc === 1 && (
          <section className="dd-khoi dd-form">
            <label><span>{t('didong:ct.loai')}</span>
              <select value={f.type} onChange={(e) => { const ty = e.target.value as OldType; setF((x) => ({ ...emptyOld(ty, nay), key: x.key, name: x.name, description: x.description, allowStack: x.allowStack, branchCodes: x.branchCodes })); }}>
                {OLD_TYPES.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </label>
            <p className="dd-mo">{OLD_TYPES.find((o) => o.id === f.type)?.hint}</p>
            <label><span>{t('didong:ct.ma')}</span><input value={key} maxLength={64} onChange={(e) => set({ key: e.target.value })} /></label>
            <label><span>{t('didong:ct.ten')}</span><input value={f.name} maxLength={200} onChange={(e) => set({ name: e.target.value })} /></label>
            <label><span>{t('didong:ct.mo_ta_ct')}</span><textarea rows={2} maxLength={300} value={f.description} onChange={(e) => set({ description: e.target.value })} /></label>
            <label className="dd-nm-chon"><input type="checkbox" checked={f.allowStack} onChange={(e) => set({ allowStack: e.target.checked })} /><span>{t('didong:ct.ap_dong_thoi')}</span></label>
          </section>
        )}
        {buoc === 2 && (
          <section className="dd-khoi dd-form">
            <label className="dd-nm-chon"><input type="checkbox" checked={f.dateOn} onChange={(e) => set({ dateOn: e.target.checked })} /><span>{t('didong:ct.khoang_ngay')}</span></label>
            {f.dateOn && (
              <div className="dd-ct-hai">
                <label><span>{t('didong:ct.tu_ngay')}</span><input type="date" value={f.validFrom} onChange={(e) => set({ validFrom: e.target.value })} /></label>
                <label><span>{t('didong:ct.den_ngay')}</span><input type="date" value={f.validTo} onChange={(e) => set({ validTo: e.target.value })} /></label>
              </div>
            )}
            <label className="dd-nm-chon"><input type="checkbox" checked={f.timeOn} onChange={(e) => set({ timeOn: e.target.checked })} /><span>{t('didong:ct.khung_gio')}</span></label>
            {f.timeOn && (
              <div className="dd-ct-hai">
                <label><span>{t('didong:ct.tu_gio')}</span><input type="time" value={f.timeFrom} onChange={(e) => set({ timeFrom: e.target.value })} /></label>
                <label><span>{t('didong:ct.den_gio')}</span><input type="time" value={f.timeTo} onChange={(e) => set({ timeTo: e.target.value })} /></label>
              </div>
            )}
            <label className="dd-nm-chon"><input type="checkbox" checked={f.weekdaysOn} onChange={(e) => set({ weekdaysOn: e.target.checked })} /><span>{t('didong:ct.ngay_tuan')}</span></label>
            {f.weekdaysOn && (
              <div className="dd-ct-thu">
                {THU.map((d) => (
                  <button key={d} type="button" className={f.weekdays.includes(d) ? 'dd-ct-thu-chon' : undefined} aria-pressed={f.weekdays.includes(d)}
                    onClick={() => set({ weekdays: f.weekdays.includes(d) ? f.weekdays.filter((x) => x !== d) : [...f.weekdays, d] })}>{t(`didong:ct.thu_${d}`)}</button>
                ))}
              </div>
            )}
            <h2>{t('didong:ct.don_thoa')}</h2>
            <label className="dd-nm-chon"><input type="checkbox" checked={f.retail} onChange={(e) => set({ retail: e.target.checked })} /><span>{t('didong:ct.ban_le')}</span></label>
            <label className="dd-nm-chon"><input type="checkbox" checked={f.wholesale} onChange={(e) => set({ wholesale: e.target.checked })} /><span>{t('didong:ct.ban_buon')}</span></label>
            <label className="dd-nm-chon"><input type="checkbox" checked={f.so} onChange={(e) => set({ so: e.target.checked })} /><span>{t('didong:ct.don_dat')}</span></label>
            <label><span>{t('didong:ct.kenh')}</span>
              <select value={f.channelMode} onChange={(e) => set({ channelMode: e.target.value as OldForm['channelMode'] })}>
                <option value="all">{t('didong:ct.kenh_tat_ca')}</option>
                <option value="offline">{t('didong:ct.kenh_offline')}</option>
                <option value="online">{t('didong:ct.kenh_online')}</option>
                {f.channelMode === 'pick' && <option value="pick">{t('didong:ct.kenh_chon')}</option>}
              </select>
            </label>
            {f.type !== 'order_gift' && <label><span>{t('didong:ct.don_toi_thieu')}</span><input inputMode="numeric" value={f.minOrderTotal} onChange={(e) => set({ minOrderTotal: e.target.value })} /></label>}
            <label><span>{t('didong:ct.so_don')}</span><input inputMode="numeric" value={f.maxUsage} onChange={(e) => set({ maxUsage: e.target.value })} /></label>
          </section>
        )}
        {buoc === 3 && (
          <section className="dd-khoi dd-form">
            <h2>{t('didong:ct.cua_hang_ap')}</h2>
            <label className="dd-nm-chon"><input type="checkbox" checked={tatCa} onChange={(e) => setTatCa(e.target.checked)} /><span>{t('didong:ct.moi_cua_hang')}</span></label>
            {!tatCa && (cua ?? [cn]).map((c) => (
              <label key={c} className="dd-nm-chon">
                <input type="checkbox" checked={f.branchCodes.includes(c)} onChange={(e) => set({ branchCodes: e.target.checked ? [...f.branchCodes, c] : f.branchCodes.filter((x) => x !== c) })} />
                <span>{c} · {tenCnCua.get(c) ?? c}</span>
              </label>
            ))}
            <p className="dd-mo">{t('didong:ct.cua_hang_goi_y')}</p>
            {f.type !== 'voucher' && <label><span>{t('didong:ct.moi_khach')}</span><input inputMode="numeric" value={f.perCustomer} onChange={(e) => set({ perCustomer: e.target.value })} /></label>}
            <p className="dd-mo">{t('didong:ct.nang_cao_may_tinh')}</p>
          </section>
        )}
        {buoc === 4 && (
          <>
            {f.type === 'voucher' && (
              <section className="dd-khoi dd-form">
                <label><span>{t('didong:ct.vc_ma')}</span><input value={f.vcCodes} placeholder={t('didong:ct.vc_ma_goi_y')} onChange={(e) => set({ vcCodes: e.target.value })} /></label>
                <label><span>{t('didong:ct.vc_kieu')}</span>
                  <select value={f.vcType} onChange={(e) => set({ vcType: e.target.value as OldForm['vcType'] })}>
                    <option value="percent">{t('didong:ct.vc_pct')}</option><option value="fixed">{t('didong:ct.vc_tien')}</option>
                  </select>
                </label>
                <label><span>{t('didong:ct.vc_gia_tri')}</span><input inputMode="decimal" value={f.vcValue} onChange={(e) => set({ vcValue: e.target.value })} /></label>
                {f.vcType === 'percent' && <label><span>{t('didong:ct.toi_da')}</span><input inputMode="numeric" value={f.vcMax} onChange={(e) => set({ vcMax: e.target.value })} /></label>}
                <label><span>{t('didong:ct.don_toi_thieu')}</span><input inputMode="numeric" value={f.vcMinOrder} onChange={(e) => set({ vcMinOrder: e.target.value })} /></label>
                <label><span>{t('didong:ct.moi_khach')}</span><input inputMode="numeric" value={f.vcPerCustomer} onChange={(e) => set({ vcPerCustomer: e.target.value })} /></label>
              </section>
            )}
            {f.type === 'order_gift' && (
              <section className="dd-khoi dd-form"><label><span>{t('didong:ct.nguong_don')}</span><input inputMode="numeric" value={f.minOrderTotal} onChange={(e) => set({ minOrderTotal: e.target.value })} /></label></section>
            )}
            {f.type === 'pool' && (
              <section className="dd-khoi dd-form">
                <div className="dd-ct-hai">
                  <label><span>{t('didong:ct.pool_so_ma')}</span><input inputMode="numeric" value={f.poolMinDistinct} onChange={(e) => set({ poolMinDistinct: e.target.value })} /></label>
                  <label><span>{t('didong:ct.pool_pct')}</span><input inputMode="decimal" value={f.poolPct} onChange={(e) => set({ poolPct: e.target.value })} /></label>
                </div>
                <div className="dd-ct-hai">
                  <label><span>{t('didong:ct.pool_bac_sl')}</span><input inputMode="numeric" value={f.poolTiers[0]?.minQty ?? ''} onChange={(e) => set({ poolTiers: [{ minQty: e.target.value, pct: f.poolTiers[0]?.pct ?? '' }, ...f.poolTiers.slice(1)] })} /></label>
                  <label><span>{t('didong:ct.pool_bac_pct')}</span><input inputMode="decimal" value={f.poolTiers[0]?.pct ?? ''} onChange={(e) => set({ poolTiers: [{ minQty: f.poolTiers[0]?.minQty ?? '', pct: e.target.value }, ...f.poolTiers.slice(1)] })} /></label>
                </div>
              </section>
            )}
            {f.type === 'lowest' && (
              <section className="dd-khoi dd-form">
                <div className="dd-ct-hai">
                  <label><span>{t('didong:ct.low_mua')}</span><input inputMode="numeric" value={f.lowRequired} onChange={(e) => set({ lowRequired: e.target.value })} /></label>
                  <label><span>{t('didong:ct.low_tang')}</span><input inputMode="numeric" value={f.lowGift} onChange={(e) => set({ lowGift: e.target.value })} /></label>
                </div>
              </section>
            )}
            {bangCua(f.type).map((b) => (
              <section key={b} className="dd-khoi">
                <h2>{t(`didong:ct.bang_${f.type}_${b}`)}</h2>
                <OMaHang giaTri={ma[b]} onDoi={(v) => setMa((m) => ({ ...m, [b]: v }))} onGui={(x) => void them(b, x)} nhanNut={t('didong:chung.them')} xoaSauKhiGui />
                <ul className="dd-ds-nhan">
                  {dongBang(fx, b).map((r) => (
                    <li key={r.sku} className="dd-nhan-du dd-ct-dong">
                      <div className="dd-nhan-ten"><b>{ten[r.sku] ?? r.sku}</b><span>{r.sku}</span></div>
                      <div className="dd-ct-o">
                        {oDong(f.type, b).map(([k, nhan]) => (
                          <label key={k} className="dd-nhan-so"><span>{t(`didong:${nhan}`)}</span>
                            <input inputMode={k === 'hsdValue' ? 'text' : 'decimal'} value={String(r[k] ?? '')} aria-label={t(`didong:${nhan}`)}
                              onChange={(e) => setF((x) => suaDongBang(x, b, r.sku, { [k]: e.target.value, ...(f.type === 'batch' && k === 'hsdValue' ? { hsdMode: 'lot' } : {}) }, mauDong(f.type, b)))} />
                          </label>
                        ))}
                      </div>
                      <button type="button" className="dd-nut-nho" onClick={() => setF((x) => suaDongBang(x, b, r.sku, null, mauDong(f.type, b)))}>{t('didong:chung.bo')}</button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {baoMa && <p className="dd-mo" role="status">{baoMa}</p>}
          </>
        )}
        {loi[buoc].length > 0 && (
          <div className="dd-bao"><ul className="dd-nm-loi">{loi[buoc].map((x) => <li key={x}>{buoc === 4 ? x : t(`didong:ct.loi_${x}`)}</li>)}</ul></div>
        )}
        {ghi.isError && <div className="dd-bao dd-bao-loi">{laKhongQuyen(ghi.error) ? t('didong:chung.khong_quyen') : cauLoi(ghi.error)}{id ? ` · ${t('didong:ct.van_nhap')}` : ''}</div>}
      </main>
      <footer className="dd-chan">
        {buoc < 4 ? (
          <div className="dd-chan-ngang">
            {buoc > 1 ? <button type="button" className="dd-nut dd-nut-phu" onClick={() => setBuoc((buoc - 1) as Buoc)}>{t('didong:chung.quay_lai')}</button>
              : <Link className="dd-nut dd-nut-phu" to={GOC}>{t('didong:gb.huy')}</Link>}
            <button type="button" className="dd-nut" disabled={!!loiDau(buoc)} title={loiDau(buoc)} onClick={() => setBuoc((buoc + 1) as Buoc)}>{t(`didong:ct.tiep_${buoc + 1}`)}</button>
          </div>
        ) : (
          <>
            {/* [2026-12-24 12:29 PM kiennt] NT-HT-007 — sửa sau GĐ3: như chân form BH18 — Gửi duyệt luôn có; người có quyền duyệt thêm Duyệt và phát hành (hàng trên, nút chính) (đóng góp) */}
            {duocDuyet && <button type="button" className="dd-nut" disabled={!duocGhi || !!chan} title={!duocGhi ? t('didong:ct.khong_quyen_ghi') : chan} onClick={() => ghi.mutate('duyet')}>{t('didong:ct.duyet_phat_hanh')}</button>}
            <div className="dd-chan-ngang">
              <button type="button" className="dd-nut dd-nut-phu" disabled={!duocGhi || !!chan} title={!duocGhi ? t('didong:ct.khong_quyen_ghi') : chan} onClick={() => ghi.mutate('nhap')}>{t('didong:nm.ghi_nhap')}</button>
              <button type="button" className={duocDuyet ? 'dd-nut dd-nut-phu' : 'dd-nut'} disabled={!duocGhi || !!chan} title={!duocGhi ? t('didong:ct.khong_quyen_ghi') : chan} onClick={() => ghi.mutate('gui')}>{t('didong:nm.gui_duyet')}</button>
            </div>
          </>
        )}
      </footer>
    </div>
  );
}
