// [2026-12-12 Nguyễn Văn Thủy] BIEU-DO — các thẻ của BH29 Biểu đồ bán hàng, mỗi thẻ một khối dữ liệu của API (đóng góp)
// [2026-12-22 03:23 PM Võ Hoàng] S047-20 — PR một: chữ trên màn đưa ra danh mục qua t() (công cụ i18n-convert, chữ vi trùng từng ký tự với khoá — màn vi không đổi) (đóng góp)
// [2026-12-23 10:08 AM Võ Hoàng] S047-20 — PR hai: chữ còn lại của các thẻ BH29 qua t() (vùng banhang); bảng hằng giữ khoá chữ, dịch lúc vẽ; màn vi không đổi chữ (đóng góp)
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useBranches } from '@/components/filters';
import type { KhoiBanHang, ChiSo, TheoLuanChuyen, OLuanChuyen } from './api';
import { chuDau, MAU, ngayTon, ngayVN, phanTram, so, tien, tienTach } from '@/components/bieu-do/dinh-dang';
import { ChipSoSanh, NhanMau, PhanDoan, ThanhTyLe, VongTyLe } from '@/components/bieu-do/nho';
import { useT } from '@bizcity/web-shell/i18n';

const Tien = ({ v, co = 30, dv = 16 }: { v: number; co?: number; dv?: number }) => {
  const t = tienTach(v);
  return <span className="mono" style={{ fontSize: co, fontWeight: 700, letterSpacing: '-0.02em', color: '#0F172A', lineHeight: 1 }}>₫ {t.so}{t.dv && <span style={{ fontSize: dv, color: '#64748B', fontWeight: 500 }}> {t.dv}</span>}</span>;
};
const pt = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

// ── Tóm tắt kỳ ───────────────────────────────────────────────────────────────────────────────────────────────────────
export function TheTomTat({ t, kyNhan }: { t?: KhoiBanHang['tomTat']; kyNhan: string }) {
  const { t: tr } = useT(); // prop `t` là số liệu của khối tóm tắt; bộ dịch đặt tên `tr`
  if (!t) return <div className="card" style={{ padding: 20 }}><div className="tieu-de-the">{tr('banhang:bd.summary', { period: kyNhan })}</div><div className="trong">{tr('state.loading')}</div></div>;
  const khDt = pt(t.doanhThu, t.keHoachDoanhThu.giaTri), khLn = pt(t.loiNhuan, t.keHoachLoiNhuan.giaTri);
  const lnPt = t.doanhThu > 0 ? Math.max(0, Math.min(100, Math.round((t.loiNhuan / t.doanhThu) * 100))) : 0;
  return (
    <div className="card" style={{ padding: 20 }}>
      <div className="tieu-de-the" style={{ marginBottom: 4 }}>{tr('banhang:bd.summary', { period: kyNhan })}</div>
      <div style={{ fontSize: 12, color: '#64748B', marginBottom: 18 }}>{ngayVN(t.tu).slice(0, 5)} – {ngayVN(t.den)}</div>
      <div style={{ padding: 16, border: '1px solid #E5E7EB', borderRadius: 10, marginBottom: 12 }}>
        <div className="the-dau" style={{ marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><div style={{ width: 10, height: 10, background: '#0F766E', borderRadius: 2 }} /><span style={{ fontSize: 12, fontWeight: 600, color: '#475569' }}>{tr('banhang:bd.total_revenue')}</span></div>
          <ChipSoSanh v={t.tangGiam} />
        </div>
        <Tien v={t.doanhThu} />
        <div style={{ marginTop: 12 }}>
          <ThanhTyLe pt={khDt} cao={8} />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#64748B', marginTop: 6, gap: 8 }}>
            <span><span style={{ color: '#0F766E', fontWeight: 600 }}>{khDt}%</span> {tr('banhang:bd.of_plan')}<NhanMau ly={tr('banhang:bd.plan_tip')} /></span>
            <span className="mono">{tr('banhang:bd.target_value', { value: tien(t.keHoachDoanhThu.giaTri) })}</span>
          </div>
        </div>
      </div>
      <div style={{ padding: 16, border: '1px solid #E5E7EB', borderRadius: 10, marginBottom: 16 }}>
        <div className="the-dau" style={{ marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><div style={{ width: 10, height: 10, background: '#059669', borderRadius: 2 }} /><span style={{ fontSize: 12, fontWeight: 600, color: '#475569' }}>{tr('banhang:bd.gross_profit')}</span></div>
          <ChipSoSanh v={t.chenhBien} donVi={tr('banhang:bd.unit_margin_points')} />
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
          <Tien v={t.loiNhuan} />
          <div style={{ textAlign: 'right' }}>
            <div className="nhan-o" style={{ fontSize: 10 }}>{tr('banhang:bd.margin')}</div>
            <div className="mono" style={{ fontSize: 20, fontWeight: 700, color: t.bien < 0 ? '#DC2626' : '#059669', lineHeight: 1, marginTop: 2 }}>{so(t.bien, 1)}%</div>
          </div>
        </div>
        <div style={{ marginTop: 12 }}>
          <ThanhTyLe pt={khLn} mau="#059669" cao={8} />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#64748B', marginTop: 6, gap: 8 }}>
            <span><span style={{ color: '#059669', fontWeight: 600 }}>{khLn}%</span> {tr('banhang:bd.of_profit_plan')}<NhanMau ly={tr('banhang:bd.profit_plan_tip')} /></span>
            <span className="mono">{tr('banhang:bd.target_value', { value: tien(t.keHoachLoiNhuan.giaTri) })}</span>
          </div>
        </div>
      </div>
      <div style={{ padding: '14px 16px', background: '#F8FAFC', borderRadius: 10 }}>
        <div className="nhan-o" style={{ marginBottom: 10 }}>{tr('banhang:bd.revenue_mix')}</div>
        <div style={{ display: 'flex', height: 28, borderRadius: 6, overflow: 'hidden', background: '#E2E8F0' }}>
          {lnPt > 0 && <div title={tr('banhang:bd.mix_profit_tip', { pct: lnPt })} style={{ width: `${lnPt}%`, background: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF', fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden' }}>{lnPt >= 12 ? tr('banhang:bd.mix_profit', { pct: lnPt }) : ''}</div>}
          {lnPt < 100 && <div title={tr('banhang:bd.mix_cost', { pct: 100 - lnPt })} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#475569', fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden' }}>{100 - lnPt >= 15 ? tr('banhang:bd.mix_cost', { pct: 100 - lnPt }) : ''}</div>}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#64748B', marginTop: 8, gap: 8 }}>
          <span className="mono"><span style={{ color: '#059669', fontWeight: 600 }}>{tien(t.loiNhuan)}</span> {tr('banhang:bd.profit_word')}</span>
          <span className="mono">{tien(t.giaVon)} {tr('banhang:bd.cost_word')}</span>
        </div>
      </div>
    </div>
  );
}

// ── Cửa hàng ─────────────────────────────────────────────────────────────────────────────────────────────────────────
/** `nhan`, `cot`: khoá chữ vùng `banhang`, dịch lúc vẽ. */
const CHI_SO: { ma: ChiSo; nhan: string; cot: string }[] = [{ ma: 'doanh-thu', nhan: 'bd.metric_revenue', cot: 'bd.col_revenue_day' }, { ma: 'so-sp', nhan: 'bd.metric_units', cot: 'bd.col_units_day' }, { ma: 'lai-gop', nhan: 'bd.metric_profit', cot: 'bd.col_profit_day' }];

export function TheCuaHang({ d, chiSo, onChiSo, dangTai }: { d?: KhoiBanHang['cuaHang']; chiSo: ChiSo; onChiSo: (v: ChiSo) => void; dangTai: boolean }) {
  const { t } = useT();
  const dong = (r: KhoiBanHang['cuaHang']['dau'][number]) => (
    <tr key={r.ma}>
      <td className="mono muted">{r.hang}</td>
      <td><div style={{ fontWeight: 600 }}>{r.ten}</div>{r.phu && <div className="muted" style={{ fontSize: 11 }}>{r.phu}</div>}</td>
      <td className="mono r" style={{ fontWeight: chiSo === 'so-sp' ? 400 : 600 }}>{chiSo === 'lai-gop' ? tien(r.giaTri) : tien(r.dtNgay ?? (chiSo === 'doanh-thu' ? r.giaTri : 0))}</td>
      <td className="mono r" style={{ fontWeight: chiSo === 'so-sp' ? 600 : 400 }}>{so(r.spNgay ?? (chiSo === 'so-sp' ? r.giaTri : 0), 1)}</td>
      <td className={`mono r an-hep ${r.yoy === null ? 'muted' : r.yoy < 0 ? 'neg' : 'pos'}`}>{phanTram(r.yoy)}</td>
    </tr>
  );
  return (
    <div className="card" style={{ overflow: 'hidden' }}>
      <div className="the-dau" style={{ padding: '18px 20px' }}>
        <div className="tieu-de-the">{t('banhang:bd.stores_title')}</div>
        <PhanDoan ds={CHI_SO.map((x) => ({ ...x, nhan: t(`banhang:${x.nhan}`) }))} chon={chiSo} onChon={onChiSo} />
      </div>
      <div className={`bang-cuon${dangTai ? ' dang-tai' : ''}`}>
        {/* vf-ngoai-le: thẻ xếp hạng cửa hàng của bảng điều khiển — nhóm "chậm" tô nền theo điều kiện, kiểu thẻ biểu đồ riêng (đóng góp) */}
        <table style={{ tableLayout: 'fixed', width: '100%' }}>
          {/* [2026-12-16 06:45 PM Nguyễn Văn Thủy] BIEU-DO — tốc độ bán cửa hàng thể hiện doanh thu và số lượng / ngày (bỏ cột So KH), cột cố định cho thẳng hàng (đóng góp) */}
          <colgroup><col style={{ width: 36 }} /><col /><col style={{ width: 120 }} /><col style={{ width: 96 }} /><col className="an-hep" style={{ width: 72 }} /></colgroup>
          <thead><tr><th>{t('banhang:bd.col_rank')}</th><th>{t('banhang:bd.col_store')}</th><th className="r" title={t('banhang:bd.col_revenue_day_tip')}>{chiSo === 'lai-gop' ? t('banhang:bd.col_profit_day') : t('banhang:bd.col_revenue_day')}</th><th className="r" title={t('banhang:bd.col_qty_day_tip')}>{t('banhang:bd.col_qty_day')}</th><th className="r an-hep" title={t('banhang:bd.col_yoy_tip')}>{t('banhang:bd.col_yoy')}</th></tr></thead>
          <tbody>
            {d?.dau.map(dong)}
            {!!d?.cham.length && <tr style={{ background: '#FEF3C7' }}><td colSpan={5} style={{ padding: '6px 12px', fontSize: 10, fontWeight: 600, color: '#92400E', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{t('banhang:bd.slow_stores')}</td></tr>}
            {d?.cham.map(dong)}
            {d && !d.tong && <tr><td colSpan={5} className="trong">{t('banhang:bd.no_store_sales')}</td></tr>}
            {!d && <tr><td colSpan={5} className="trong">{t('state.loading')}</td></tr>}
          </tbody>
        </table>
      </div>
      <div style={{ padding: '12px 20px', borderTop: '1px solid #F1F5F9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
        <span className="muted">{t('banhang:bd.showing_stores', { shown: (d?.dau.length ?? 0) + (d?.cham.length ?? 0), total: d?.tong ?? 0 })}</span>
        <Link to="/ban-hang/tong-hop" style={{ color: '#0F766E', fontWeight: 500, textDecoration: 'none' }}>{t('banhang:bd.see_all')}</Link>
      </div>
    </div>
  );
}

// ── Nhãn hàng ────────────────────────────────────────────────────────────────────────────────────────────────────────
export function TheNhanHang({ d }: { d?: KhoiBanHang['nhanHang'] }) {
  const { t } = useT();
  const max = Math.max(1, ...(d?.dong.map((r) => r.tyTrong) ?? [1]));
  const o = (chu: string, nen: string) => <div style={{ width: 28, height: 28, background: nen, borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFF', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{chu}</div>;
  const thanh = (v: number, mau: string) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div className="bar-track" style={{ flex: 1 }}><div className="bar-fill" style={{ width: `${(v / max) * 72}%`, background: mau }} /></div>
      <span className="mono muted" style={{ fontSize: 11, minWidth: 38, textAlign: 'right' }}>{so(v, 1)}%</span>
    </div>
  );
  return (
    <div className="card" style={{ overflow: 'hidden' }}>
      <div style={{ padding: '18px 20px' }}><div className="tieu-de-the">{t('banhang:bd.brands_title')}</div></div>
      <div className="bang-cuon">
        {/* vf-ngoai-le: thẻ tỷ trọng nhãn hàng của bảng điều khiển — dòng "nhãn khác" gộp cuối, kiểu thẻ biểu đồ riêng (đóng góp) */}
        <table>
          <thead><tr><th>{t('banhang:bd.col_brand')}</th><th className="r">{t('banhang:bd.col_units_day')}</th><th>{t('banhang:bd.col_share')}</th><th className="r an-hep">{t('banhang:bd.col_yoy')}</th></tr></thead>
          <tbody>
            {d?.dong.map((r, i) => (
              <tr key={r.ma || '_'}>
                <td><div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>{o(r.ma ? chuDau(r.ten) : '?', r.ma ? MAU[i % MAU.length]! : '#94A3B8')}<div style={{ minWidth: 0 }}><div style={{ fontWeight: 600 }}>{r.ten}</div><div className="muted" style={{ fontSize: 11 }}>{t('banhang:bd.n_item_codes', { n: so(r.soMa) })}</div></div></div></td>
                <td className="mono r" style={{ fontWeight: 600 }}>{so(r.spNgay, 1)}</td>
                <td style={{ minWidth: 140 }}>{thanh(r.tyTrong, r.ma ? MAU[i % MAU.length]! : '#CBD5E1')}</td>
                <td className={`mono r an-hep ${r.yoy === null ? 'muted' : r.yoy < 0 ? 'neg' : 'pos'}`}>{phanTram(r.yoy)}</td>
              </tr>
            ))}
            {d?.khac && (
              <tr>
                <td><div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>{o('+', '#94A3B8')}<div><div style={{ fontWeight: 600 }}>{t('banhang:bd.other_brands', { n: d.khac.soNhan })}</div><div className="muted" style={{ fontSize: 11 }}>{t('banhang:bd.n_item_codes', { n: so(d.khac.soMa) })}</div></div></div></td>
                <td className="mono r" style={{ fontWeight: 600 }}>{so(d.khac.spNgay, 1)}</td>
                <td style={{ minWidth: 140 }}>{thanh(d.khac.tyTrong, '#CBD5E1')}</td>
                <td className="mono r muted an-hep">—</td>
              </tr>
            )}
            {d && !d.dong.length && <tr><td colSpan={4} className="trong">{t('banhang:bd.no_item_sales')}</td></tr>}
            {!d && <tr><td colSpan={4} className="trong">{t('state.loading')}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Luân chuyển ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** `nhan`, `chu` (và `chu` của KIEU, giá trị của LOAI): khoá chữ vùng `banhang`, dịch lúc vẽ. */
const THEO: { ma: TheoLuanChuyen; nhan: string; chu: string }[] = [{ ma: 'nhom', nhan: 'bd.by_group', chu: 'bd.word_group' }, { ma: 'nhan', nhan: 'bd.by_brand', chu: 'bd.word_brand' }, { ma: 'cua-hang', nhan: 'bd.by_store', chu: 'bd.word_store' }];
const KIEU: Record<OLuanChuyen['muc'], { mau: string; chip: string; chu: string }> = {
  tot: { mau: '#059669', chip: 'chip-ok', chu: 'bd.level_good' }, 'binh-thuong': { mau: '#0891B2', chip: 'chip-flat', chu: 'bd.level_normal' },
  'theo-doi': { mau: '#CA8A04', chip: 'chip-warn', chu: 'bd.level_watch' }, 'nguy-cap': { mau: '#DC2626', chip: 'chip-crit', chu: 'bd.level_critical' }, 'ton-dong': { mau: '#991B1B', chip: 'chip-crit', chu: 'bd.level_dead' },
};
const LOAI: Record<OLuanChuyen['loai'], string> = { nhanh: 'bd.kind_fast', on: 'bd.kind_ok', cham: 'bd.kind_slow', 'ton-dong': 'bd.kind_dead' };

export function TheLuanChuyen({ d, theo, onTheo, dangTai }: { d?: KhoiBanHang['luanChuyen']; theo: TheoLuanChuyen; onTheo: (v: TheoLuanChuyen) => void; dangTai: boolean }) {
  const { t } = useT();
  // [2026-12-16 09:40 PM Nguyễn Văn Thủy] BIEU-DO — số luân chuyển còn đang rà (tồn trung bình, giá vốn): mặc định thu gọn, bấm nút nhỏ mới mở; nhớ lựa chọn trên máy (đóng góp)
  const [mo, setMo] = useState(() => localStorage.getItem('bh29.luan-chuyen.mo') === '1');
  const doiMo = () => { const v = !mo; setMo(v); localStorage.setItem('bh29.luan-chuyen.mo', v ? '1' : '0'); };
  return (
    <div className="card dem" style={{ padding: mo ? 20 : '12px 20px', marginBottom: 20 }}>
      <div className="the-dau" style={{ marginBottom: mo ? 16 : 0 }}>
        <div className="tieu-de-the" title={t('banhang:bd.turnover_formula')}><button type="button" className="lc-mo" onClick={doiMo} aria-expanded={mo} title={mo ? t('banhang:bd.turnover_collapse') : t('banhang:bd.turnover_expand')}>{mo ? '▾' : '▸'}</button>{t('banhang:bd.turnover_title', { by: t(`banhang:${THEO.find((x) => x.ma === theo)!.chu}`) })}</div>
        {mo ? <PhanDoan ds={THEO.map((x) => ({ ...x, nhan: t(`banhang:${x.nhan}`) }))} chon={theo} onChon={onTheo} /> : <span className="muted" style={{ fontSize: 12 }}>{t('banhang:bd.turnover_trial')}</span>}
      </div>
      {mo && <div className={`luoi-lc${dangTai ? ' dang-tai' : ''}`}>
        {d?.o.map((o, i) => {
          const k = KIEU[o.muc]; const mauLoai = o.muc === 'tot' && i > 0 ? '#0F766E' : k.mau;
          return (
            <div key={o.ma || i} className="lc" style={{ borderLeftColor: mauLoai, ...(o.muc === 'ton-dong' ? { background: '#FEF2F2' } : {}) }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12, gap: 8 }}>
                <div style={{ minWidth: 0 }}><div className="nhan-o" style={{ color: mauLoai }}>{t(`banhang:${LOAI[o.loai]}`)}</div><div className="lc-ten" title={o.ten}>{o.ten}</div></div>
                <span className={`chip ${k.chip}`}>{t(`banhang:${k.chu}`)}</span>
              </div>
              <div style={{ display: 'flex', gap: 18, marginBottom: 12 }}>
                <div><div style={{ fontSize: 11, color: '#64748B' }}>{t('banhang:bd.turnover')}</div><div className="mono lc-so">{so(o.vongQuay, 1)}<small>×</small></div></div>
                <div><div style={{ fontSize: 11, color: '#64748B' }}>{t('banhang:bd.days_in_stock')}</div><div className="mono lc-so">{ngayTon(o.ngayTon)}<small>{o.ngayTon === null ? '' : t('banhang:bd.unit_days')}</small></div></div>
              </div>
              {o.muc === 'ton-dong'
                ? <div style={{ fontSize: 11, color: '#991B1B', fontWeight: 500 }}>{t('banhang:bd.clearance')} · <span className="mono">{tien(o.tonGiaTri)}</span> · {t('banhang:bd.n_codes', { n: so(o.soMa) })}</div>
                : <div style={{ fontSize: 11, color: '#64748B' }}>{t('banhang:bd.stock_label')} <span className="mono" style={{ color: '#0F172A', fontWeight: 600 }}>{tien(o.tonGiaTri)}</span> · {t('banhang:bd.n_codes', { n: so(o.soMa) })}</div>}
            </div>
          );
        })}
      </div>}
      {mo && d && !d.o.length && <div className="trong">{t('banhang:bd.no_stock')}</div>}
      {mo && !d && <div className="trong">{t('state.loading')}</div>}
    </div>
  );
}

// ── Kênh bán ─────────────────────────────────────────────────────────────────────────────────────────────────────────
// [2026-12-16 Nguyễn Văn Thủy] BIEU-DO — công thức sửa đổi: từng cửa hàng chọn nguồn bán → đếm số đơn theo nguồn ở từng cửa hàng (đóng góp)
type DongKenh = { channelCode: string; channelName: string; kind: string; branchCode: string; orders: number; revenue: number };
export function TheKenhBan({ d }: { d?: KhoiBanHang['kenhBan'] }) {
  const { t } = useT();
  const [tatCa, setTatCa] = useState(false);
  const dsCn = useBranches(); const tenCn = (c: string) => dsCn.data?.find((b) => b.code === c)?.name ?? c;
  const q = useQuery({ queryKey: ['bh29-kenh', d?.tu, d?.den, d?.cuaHang?.join(',')], enabled: Boolean(d) && (d!.cuaHang === null || d!.cuaHang.length > 0),
    queryFn: () => api.get<DongKenh[]>('/api/v1/m/pos/reports/channels', { from: d!.tu, to: d!.den, ...(d!.cuaHang ? { branchCodes: d!.cuaHang.join(',') } : {}) }), staleTime: 60_000, retry: false });
  const rows = q.data ?? [];
  const kenh = [...new Map(rows.map((r) => [r.channelCode, r.channelName])).entries()].map(([ma, ten]) => ({ ma, ten, don: rows.filter((r) => r.channelCode === ma).reduce((s, r) => s + r.orders, 0) })).sort((a, b) => b.don - a.don);
  const tong = kenh.reduce((s, k) => s + k.don, 0) || 1;
  const ch = [...new Set(rows.map((r) => r.branchCode))].map((c) => ({ c, don: rows.filter((r) => r.branchCode === c).reduce((s, r) => s + r.orders, 0) })).sort((a, b) => b.don - a.don);
  const hien = tatCa ? ch : ch.slice(0, 6); const kenhCot = kenh.slice(0, 4);
  const o = (c: string, k: string) => rows.filter((r) => r.branchCode === c && r.channelCode === k).reduce((s, r) => s + r.orders, 0);
  return (
    <div className="card dem" style={{ padding: 20 }}>
      <div className="tieu-de-the" style={{ marginBottom: 4 }}>{t('banhang:bd.channels_title')}</div>
      <div className="muted" style={{ fontSize: 11.5, marginBottom: 14 }}>{t('banhang:bd.channels_sub')}</div>
      {!d || q.isLoading ? <div className="trong">{t('state.loading')}</div> : q.error ? <div className="trong">{t('banhang:bd.channels_denied')}</div> : !rows.length ? <div className="trong">{t('banhang:bd.channels_empty')}</div> : <>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
          {kenh.slice(0, 5).map((k, i) => <div key={k.ma}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}><span style={{ fontWeight: 600 }}>{k.ten}</span><span className="mono" style={{ fontWeight: 600 }}>{t('banhang:bd.channel_orders', { n: so(k.don), perDay: so(k.don / d.soNgay, 1) })}</span></div>
            <ThanhTyLe pt={(k.don / tong) * 100} mau={MAU[i % MAU.length]} />
          </div>)}
        </div>
        <table /* vf-ngoai-le: bảng kênh trong thẻ biểu đồ, cỡ chữ 12 theo mẫu */ className="bd-kenh" style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse' }}>
          <thead><tr><th style={{ textAlign: 'left', padding: '4px 6px', color: '#64748B', fontWeight: 500 }}>{t('banhang:bd.col_store')}</th>{kenhCot.map((k) => <th key={k.ma} title={k.ten} style={{ textAlign: 'right', padding: '4px 6px', color: '#64748B', fontWeight: 500, maxWidth: 80, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{k.ten}</th>)}<th style={{ textAlign: 'right', padding: '4px 6px', color: '#64748B', fontWeight: 500 }}>{t('doc.total')}</th></tr></thead>
          <tbody>{hien.map((x) => <tr key={x.c} style={{ borderTop: '1px solid #F1F5F9' }}><td style={{ padding: '5px 6px', maxWidth: 170, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={`${x.c} · ${tenCn(x.c)}`}>{tenCn(x.c)}</td>{kenhCot.map((k) => <td key={k.ma} className="mono" style={{ textAlign: 'right', padding: '5px 6px' }}>{so(o(x.c, k.ma)) || '·'}</td>)}<td className="mono" style={{ textAlign: 'right', padding: '5px 6px', fontWeight: 600 }}>{so(x.don)}</td></tr>)}</tbody>
        </table>
        {ch.length > 6 && <button type="button" className="btn btn-link" style={{ fontSize: 12, padding: '6px 0 0' }} onClick={() => setTatCa(!tatCa)}>{tatCa ? t('banhang:bd.collapse') : t('banhang:bd.see_all_stores', { n: ch.length })}</button>}
      </>}
    </div>
  );
}

// ── Hoàn thành đơn ───────────────────────────────────────────────────────────────────────────────────────────────────
export function TheHoanThanh({ d }: { d?: KhoiBanHang['hoanThanh'] }) {
  const { t } = useT();
  const o = (nhan: string, gt: string, chenh: number | null, donVi: string, xauKhiTang: boolean, mau?: boolean) => {
    const tot = chenh === null || chenh === 0 ? null : xauKhiTang ? chenh < 0 : chenh > 0;
    return (
      <div style={{ padding: 12, background: '#F8FAFC', borderRadius: 8, minWidth: 0 }}>
        <div style={{ fontSize: 11, color: '#64748B' }}>{nhan}{mau && <NhanMau />}</div>
        <div className="mono" style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>{gt}</div>
        <div style={{ fontSize: 11 }} className={tot === null ? 'muted' : tot ? 'pos' : 'neg'}>{chenh === null ? t('banhang:bd.prev_none') : `${chenh > 0 ? '↑' : chenh < 0 ? '↓' : '→'} ${so(Math.abs(chenh), 1)}${donVi}`}</div>
      </div>
    );
  };
  return (
    <div className="card dem" style={{ padding: 20 }}>
      <div className="tieu-de-the" style={{ marginBottom: 16 }}>{t('banhang:bd.fulfil_title')}</div>
      {d ? <>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginBottom: 20 }}>
          <VongTyLe pt={d.otd.giaTri} chu={`${d.otd.giaTri}%`} phu="OTD" />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 12, color: '#64748B' }}>{t('banhang:bd.on_time')}<NhanMau ly={t('banhang:bd.on_time_tip')} /></div>
            <div style={{ fontSize: 11, color: '#64748B', marginTop: 10 }}>{t('banhang:bd.target_pct', { n: d.otd.mucTieu })}</div>
            <div style={{ fontSize: 11, color: d.otd.chenh < 0 ? '#DC2626' : '#059669', marginTop: 2 }}>{d.otd.chenh < 0 ? '↓' : '↑'} {t('banhang:bd.points_vs_prev', { n: Math.abs(d.otd.chenh) })}</div>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          {o(t('banhang:bd.return_rate'), `${so(d.tyLeTra.giaTri, 1)}%`, d.tyLeTra.chenh, t('banhang:bd.unit_points'), true)}
          {o(t('banhang:bd.sales_cycle'), t('banhang:bd.n_days', { n: so(d.chuKy.giaTri, 1) }), d.chuKy.chenh, t('banhang:bd.unit_days'), true, true)}
          {o(t('banhang:bd.repeat_customers'), `${so(d.khachQuayLai.giaTri, 1)}%`, d.khachQuayLai.chenh, t('banhang:bd.unit_points'), false)}
          {o(t('banhang:bd.upt'), so(d.upt.giaTri, 2), d.upt.chenh, '', false)}
        </div>
      </> : <div className="trong">{t('state.loading')}</div>}
    </div>
  );
}

// ── Vùng ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
export function TheVung({ d }: { d?: KhoiBanHang['vung'] }) {
  const { t } = useT();
  const max = Math.max(1, ...(d?.dong.map((r) => r.doanhThu) ?? [1]));
  // i18n: miễn — capNhan là tên cấp đơn vị do người dùng đặt (branches.level_label), không phải chữ màn
  const tieuDe = !d?.capNhan || d.capNhan === 'Miền' ? t('banhang:bd.top_regions') : t('banhang:bd.top_level', { level: d.capNhan.toLowerCase() });
  const mauV = ['#0F766E', '#0891B2', '#7C3AED', '#DC2626'];
  return (
    <div className="card dem" style={{ padding: 20 }}>
      <div className="tieu-de-the" style={{ marginBottom: 16 }}>{tieuDe}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {d?.dong.map((v, i) => (
          <div key={v.ma || '_'}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, gap: 8 }}><span style={{ fontWeight: 600, fontSize: 13 }}>{v.ten}</span><span className="mono" style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{tien(v.doanhThu)}</span></div>
            <ThanhTyLe pt={(Math.max(0, v.doanhThu) / max) * 88} mau={mauV[i]} />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#64748B', marginTop: 4 }}><span>{t('banhang:bd.n_stores', { n: v.soCuaHang })}</span><span className={v.yoy === null ? '' : v.yoy < 0 ? 'neg' : 'pos'}>{phanTram(v.yoy)}</span></div>
          </div>
        ))}
        {d && !d.dong.length && <div className="trong">{t('banhang:bd.no_region_sales')}</div>}
        {!d && <div className="trong">{t('state.loading')}</div>}
      </div>
    </div>
  );
}
