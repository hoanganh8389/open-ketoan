// [2026-12-12 Nguyễn Văn Thủy] BIEU-DO — các thẻ của BH29 Biểu đồ bán hàng, mỗi thẻ một khối dữ liệu của API (đóng góp)
import { Link } from 'react-router-dom';
import type { KhoiBanHang, ChiSo, TheoLuanChuyen, OLuanChuyen } from './api';
import { chuDau, MAU, ngayTon, ngayVN, phanTram, so, tien, tienTach } from '@/components/bieu-do/dinh-dang';
import { ChipSoSanh, NhanMau, PhanDoan, ThanhTyLe, VongTyLe } from '@/components/bieu-do/nho';

const Tien = ({ v, co = 30, dv = 16 }: { v: number; co?: number; dv?: number }) => {
  const t = tienTach(v);
  return <span className="mono" style={{ fontSize: co, fontWeight: 700, letterSpacing: '-0.02em', color: '#0F172A', lineHeight: 1 }}>₫ {t.so}{t.dv && <span style={{ fontSize: dv, color: '#64748B', fontWeight: 500 }}> {t.dv}</span>}</span>;
};
const pt = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

// ── Tóm tắt kỳ ───────────────────────────────────────────────────────────────────────────────────────────────────────
export function TheTomTat({ t, kyNhan }: { t?: KhoiBanHang['tomTat']; kyNhan: string }) {
  if (!t) return <div className="card" style={{ padding: 20 }}><div className="tieu-de-the">Tóm tắt kỳ {kyNhan}</div><div className="trong">Đang tải…</div></div>;
  const khDt = pt(t.doanhThu, t.keHoachDoanhThu.giaTri), khLn = pt(t.loiNhuan, t.keHoachLoiNhuan.giaTri);
  const lnPt = t.doanhThu > 0 ? Math.max(0, Math.min(100, Math.round((t.loiNhuan / t.doanhThu) * 100))) : 0;
  return (
    <div className="card" style={{ padding: 20 }}>
      <div className="tieu-de-the" style={{ marginBottom: 4 }}>Tóm tắt kỳ {kyNhan}</div>
      <div style={{ fontSize: 12, color: '#64748B', marginBottom: 18 }}>{ngayVN(t.tu).slice(0, 5)} – {ngayVN(t.den)}</div>
      <div style={{ padding: 16, border: '1px solid #E5E7EB', borderRadius: 10, marginBottom: 12 }}>
        <div className="the-dau" style={{ marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><div style={{ width: 10, height: 10, background: '#0F766E', borderRadius: 2 }} /><span style={{ fontSize: 12, fontWeight: 600, color: '#475569' }}>Tổng doanh thu</span></div>
          <ChipSoSanh v={t.tangGiam} />
        </div>
        <Tien v={t.doanhThu} />
        <div style={{ marginTop: 12 }}>
          <ThanhTyLe pt={khDt} cao={8} />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#64748B', marginTop: 6, gap: 8 }}>
            <span><span style={{ color: '#0F766E', fontWeight: 600 }}>{khDt}%</span> kế hoạch kỳ<NhanMau ly="Kế hoạch tạm = kỳ trước × 1,08 — phần mềm chưa có màn khai kế hoạch bán" /></span>
            <span className="mono">Mục tiêu {tien(t.keHoachDoanhThu.giaTri)}</span>
          </div>
        </div>
      </div>
      <div style={{ padding: 16, border: '1px solid #E5E7EB', borderRadius: 10, marginBottom: 16 }}>
        <div className="the-dau" style={{ marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><div style={{ width: 10, height: 10, background: '#059669', borderRadius: 2 }} /><span style={{ fontSize: 12, fontWeight: 600, color: '#475569' }}>Lợi nhuận gộp</span></div>
          <ChipSoSanh v={t.chenhBien} donVi=" điểm biên" />
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
          <Tien v={t.loiNhuan} />
          <div style={{ textAlign: 'right' }}>
            <div className="nhan-o" style={{ fontSize: 10 }}>Biên LN</div>
            <div className="mono" style={{ fontSize: 20, fontWeight: 700, color: t.bien < 0 ? '#DC2626' : '#059669', lineHeight: 1, marginTop: 2 }}>{so(t.bien, 1)}%</div>
          </div>
        </div>
        <div style={{ marginTop: 12 }}>
          <ThanhTyLe pt={khLn} mau="#059669" cao={8} />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#64748B', marginTop: 6, gap: 8 }}>
            <span><span style={{ color: '#059669', fontWeight: 600 }}>{khLn}%</span> kế hoạch lợi nhuận<NhanMau ly="Kế hoạch tạm = kỳ trước × 1,08" /></span>
            <span className="mono">Mục tiêu {tien(t.keHoachLoiNhuan.giaTri)}</span>
          </div>
        </div>
      </div>
      <div style={{ padding: '14px 16px', background: '#F8FAFC', borderRadius: 10 }}>
        <div className="nhan-o" style={{ marginBottom: 10 }}>Cơ cấu doanh thu</div>
        <div style={{ display: 'flex', height: 28, borderRadius: 6, overflow: 'hidden', background: '#E2E8F0' }}>
          {lnPt > 0 && <div title={`Lợi nhuận ${lnPt}%`} style={{ width: `${lnPt}%`, background: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF', fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden' }}>{lnPt >= 12 ? `LN ${lnPt}%` : ''}</div>}
          {lnPt < 100 && <div title={`Giá vốn ${100 - lnPt}%`} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#475569', fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden' }}>{100 - lnPt >= 15 ? `Giá vốn ${100 - lnPt}%` : ''}</div>}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#64748B', marginTop: 8, gap: 8 }}>
          <span className="mono"><span style={{ color: '#059669', fontWeight: 600 }}>{tien(t.loiNhuan)}</span> lợi nhuận</span>
          <span className="mono">{tien(t.giaVon)} giá vốn</span>
        </div>
      </div>
    </div>
  );
}

// ── Cửa hàng ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const CHI_SO: { ma: ChiSo; nhan: string; cot: string }[] = [{ ma: 'doanh-thu', nhan: 'Doanh thu', cot: 'DT/ngày' }, { ma: 'so-sp', nhan: 'Số SP', cot: 'SP/ngày' }, { ma: 'lai-gop', nhan: 'LN gộp', cot: 'LN/ngày' }];
const chipKh = (v: number | null) => (v === null ? <span className="chip chip-flat">—</span> : <span className={`chip ${v >= 100 ? 'chip-up' : v >= 90 ? 'chip-flat' : 'chip-down'}`}>{v}%</span>);

export function TheCuaHang({ d, chiSo, onChiSo, dangTai }: { d?: KhoiBanHang['cuaHang']; chiSo: ChiSo; onChiSo: (v: ChiSo) => void; dangTai: boolean }) {
  const cot = CHI_SO.find((c) => c.ma === chiSo)!;
  const gt = (v: number) => (chiSo === 'so-sp' ? so(v) : tien(v));
  const dong = (r: KhoiBanHang['cuaHang']['dau'][number]) => (
    <tr key={r.ma}>
      <td className="mono muted">{r.hang}</td>
      <td><div style={{ fontWeight: 600 }}>{r.ten}</div>{r.phu && <div className="muted" style={{ fontSize: 11 }}>{r.phu}</div>}</td>
      <td className="mono r" style={{ fontWeight: 600 }}>{gt(r.giaTri)}</td>
      <td className="r">{chipKh(r.soKeHoach)}</td>
      <td className={`mono r an-hep ${r.yoy === null ? 'muted' : r.yoy < 0 ? 'neg' : 'pos'}`}>{phanTram(r.yoy)}</td>
    </tr>
  );
  return (
    <div className="card" style={{ overflow: 'hidden' }}>
      <div className="the-dau" style={{ padding: '18px 20px' }}>
        <div className="tieu-de-the">Tốc độ bán theo cửa hàng</div>
        <PhanDoan ds={CHI_SO} chon={chiSo} onChon={onChiSo} />
      </div>
      <div className={`bang-cuon${dangTai ? ' dang-tai' : ''}`}>
        {/* vf-ngoai-le: thẻ xếp hạng cửa hàng của bảng điều khiển — nhóm "chậm" tô nền theo điều kiện, kiểu thẻ biểu đồ riêng (đóng góp) */}
        <table>
          <thead><tr><th style={{ width: 28 }}>#</th><th>Cửa hàng</th><th className="r">{cot.cot}</th><th className="r" title="So với kế hoạch kỳ (tạm = kỳ trước × 1,08)">So KH<NhanMau ly="Kế hoạch tạm = kỳ trước × 1,08" /></th><th className="r an-hep" title="So với cùng kỳ năm trước">YoY</th></tr></thead>
          <tbody>
            {d?.dau.map(dong)}
            {!!d?.cham.length && <tr style={{ background: '#FEF3C7' }}><td colSpan={5} style={{ padding: '6px 12px', fontSize: 10, fontWeight: 600, color: '#92400E', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Cửa hàng chậm — cần can thiệp</td></tr>}
            {d?.cham.map(dong)}
            {d && !d.tong && <tr><td colSpan={5} className="trong">Chưa có cửa hàng bán trong kỳ</td></tr>}
            {!d && <tr><td colSpan={5} className="trong">Đang tải…</td></tr>}
          </tbody>
        </table>
      </div>
      <div style={{ padding: '12px 20px', borderTop: '1px solid #F1F5F9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
        <span className="muted">Hiển thị {(d?.dau.length ?? 0) + (d?.cham.length ?? 0)}/{d?.tong ?? 0} cửa hàng</span>
        <Link to="/ban-hang/tong-hop" style={{ color: '#0F766E', fontWeight: 500, textDecoration: 'none' }}>Xem tất cả →</Link>
      </div>
    </div>
  );
}

// ── Nhãn hàng ────────────────────────────────────────────────────────────────────────────────────────────────────────
export function TheNhanHang({ d }: { d?: KhoiBanHang['nhanHang'] }) {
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
      <div style={{ padding: '18px 20px' }}><div className="tieu-de-the">Tốc độ bán theo nhãn hàng</div></div>
      <div className="bang-cuon">
        {/* vf-ngoai-le: thẻ tỷ trọng nhãn hàng của bảng điều khiển — dòng "nhãn khác" gộp cuối, kiểu thẻ biểu đồ riêng (đóng góp) */}
        <table>
          <thead><tr><th>Nhãn hàng</th><th className="r">SP/ngày</th><th>Tỷ trọng DT</th><th className="r an-hep">YoY</th></tr></thead>
          <tbody>
            {d?.dong.map((r, i) => (
              <tr key={r.ma || '_'}>
                <td><div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>{o(r.ma ? chuDau(r.ten) : '?', r.ma ? MAU[i % MAU.length]! : '#94A3B8')}<div style={{ minWidth: 0 }}><div style={{ fontWeight: 600 }}>{r.ten}</div><div className="muted" style={{ fontSize: 11 }}>{so(r.soMa)} mã hàng</div></div></div></td>
                <td className="mono r" style={{ fontWeight: 600 }}>{so(r.spNgay, 1)}</td>
                <td style={{ minWidth: 140 }}>{thanh(r.tyTrong, r.ma ? MAU[i % MAU.length]! : '#CBD5E1')}</td>
                <td className={`mono r an-hep ${r.yoy === null ? 'muted' : r.yoy < 0 ? 'neg' : 'pos'}`}>{phanTram(r.yoy)}</td>
              </tr>
            ))}
            {d?.khac && (
              <tr>
                <td><div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>{o('+', '#94A3B8')}<div><div style={{ fontWeight: 600 }}>{d.khac.soNhan} nhãn khác</div><div className="muted" style={{ fontSize: 11 }}>{so(d.khac.soMa)} mã hàng</div></div></div></td>
                <td className="mono r" style={{ fontWeight: 600 }}>{so(d.khac.spNgay, 1)}</td>
                <td style={{ minWidth: 140 }}>{thanh(d.khac.tyTrong, '#CBD5E1')}</td>
                <td className="mono r muted an-hep">—</td>
              </tr>
            )}
            {d && !d.dong.length && <tr><td colSpan={4} className="trong">Chưa có hàng bán trong kỳ</td></tr>}
            {!d && <tr><td colSpan={4} className="trong">Đang tải…</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Luân chuyển ──────────────────────────────────────────────────────────────────────────────────────────────────────
const THEO: { ma: TheoLuanChuyen; nhan: string; chu: string }[] = [{ ma: 'nhom', nhan: 'Theo nhóm hàng', chu: 'nhóm' }, { ma: 'nhan', nhan: 'Theo nhãn', chu: 'nhãn hàng' }, { ma: 'cua-hang', nhan: 'Theo cửa hàng', chu: 'cửa hàng' }];
const KIEU: Record<OLuanChuyen['muc'], { mau: string; chip: string; chu: string }> = {
  tot: { mau: '#059669', chip: 'chip-ok', chu: 'Tốt' }, 'binh-thuong': { mau: '#0891B2', chip: 'chip-flat', chu: 'Bình thường' },
  'theo-doi': { mau: '#CA8A04', chip: 'chip-warn', chu: 'Theo dõi' }, 'nguy-cap': { mau: '#DC2626', chip: 'chip-crit', chu: 'Nguy cấp' }, 'ton-dong': { mau: '#991B1B', chip: 'chip-crit', chu: 'Tồn đọng' },
};
const LOAI: Record<OLuanChuyen['loai'], string> = { nhanh: 'Luân chuyển nhanh', on: 'Luân chuyển ổn', cham: 'Luân chuyển chậm', 'ton-dong': 'Hàng tồn đọng' };

export function TheLuanChuyen({ d, theo, onTheo, dangTai }: { d?: KhoiBanHang['luanChuyen']; theo: TheoLuanChuyen; onTheo: (v: TheoLuanChuyen) => void; dangTai: boolean }) {
  return (
    <div className="card dem" style={{ padding: 20, marginBottom: 20 }}>
      <div className="the-dau" style={{ marginBottom: 16 }}>
        <div className="tieu-de-the" title="Vòng quay / năm = giá vốn hàng bán trong kỳ quy ra năm ÷ giá trị tồn cuối kỳ. Ngày tồn = 365 ÷ vòng quay">Tốc độ luân chuyển hàng hóa theo {THEO.find((t) => t.ma === theo)!.chu}</div>
        <PhanDoan ds={THEO} chon={theo} onChon={onTheo} />
      </div>
      <div className={`luoi-lc${dangTai ? ' dang-tai' : ''}`}>
        {d?.o.map((o, i) => {
          const k = KIEU[o.muc]; const mauLoai = o.muc === 'tot' && i > 0 ? '#0F766E' : k.mau;
          return (
            <div key={o.ma || i} className="lc" style={{ borderLeftColor: mauLoai, ...(o.muc === 'ton-dong' ? { background: '#FEF2F2' } : {}) }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12, gap: 8 }}>
                <div style={{ minWidth: 0 }}><div className="nhan-o" style={{ color: mauLoai }}>{LOAI[o.loai]}</div><div className="lc-ten" title={o.ten}>{o.ten}</div></div>
                <span className={`chip ${k.chip}`}>{k.chu}</span>
              </div>
              <div style={{ display: 'flex', gap: 18, marginBottom: 12 }}>
                <div><div style={{ fontSize: 11, color: '#64748B' }}>Vòng quay</div><div className="mono lc-so">{so(o.vongQuay, 1)}<small>×</small></div></div>
                <div><div style={{ fontSize: 11, color: '#64748B' }}>Ngày tồn</div><div className="mono lc-so">{ngayTon(o.ngayTon)}<small>{o.ngayTon === null ? '' : ' ngày'}</small></div></div>
              </div>
              {o.muc === 'ton-dong'
                ? <div style={{ fontSize: 11, color: '#991B1B', fontWeight: 500 }}>Đề xuất xả hàng · <span className="mono">{tien(o.tonGiaTri)}</span> · {so(o.soMa)} mã</div>
                : <div style={{ fontSize: 11, color: '#64748B' }}>Tồn kho: <span className="mono" style={{ color: '#0F172A', fontWeight: 600 }}>{tien(o.tonGiaTri)}</span> · {so(o.soMa)} mã</div>}
            </div>
          );
        })}
      </div>
      {d && !d.o.length && <div className="trong">Không có hàng tồn trong phạm vi</div>}
      {!d && <div className="trong">Đang tải…</div>}
    </div>
  );
}

// ── Kênh bán ─────────────────────────────────────────────────────────────────────────────────────────────────────────
export function TheKenhBan({ d }: { d?: KhoiBanHang['kenhBan'] }) {
  return (
    <div className="card dem" style={{ padding: 20 }}>
      <div className="tieu-de-the" style={{ marginBottom: 16 }}>Tốc độ theo kênh bán</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {d?.dong.map((k, i) => (
          <div key={k.ma}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6, gap: 8 }}>
              <div><span style={{ fontWeight: 600 }}>{k.ten}</span>{k.phu && <span className="muted" style={{ fontSize: 12 }}> · {k.phu}</span>}{k.mau && <NhanMau ly="Kênh online chưa nối dữ liệu — số tạm theo tỉ lệ so với cửa hàng" />}</div>
              <div className="mono" style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{so(k.spNgay, 1)} SP/ngày</div>
            </div>
            <ThanhTyLe pt={k.tyTrong} mau={MAU[i % MAU.length]} />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#64748B', marginTop: 4 }}>
              <span>{k.cr === null ? '' : `CR ${so(k.cr, 1)}%`}</span><span>{k.tyTrong}% tổng SP</span>
            </div>
          </div>
        ))}
        {!d && <div className="trong">Đang tải…</div>}
      </div>
    </div>
  );
}

// ── Hoàn thành đơn ───────────────────────────────────────────────────────────────────────────────────────────────────
export function TheHoanThanh({ d }: { d?: KhoiBanHang['hoanThanh'] }) {
  const o = (nhan: string, gt: string, chenh: number | null, donVi: string, xauKhiTang: boolean, mau?: boolean) => {
    const tot = chenh === null || chenh === 0 ? null : xauKhiTang ? chenh < 0 : chenh > 0;
    return (
      <div style={{ padding: 12, background: '#F8FAFC', borderRadius: 8, minWidth: 0 }}>
        <div style={{ fontSize: 11, color: '#64748B' }}>{nhan}{mau && <NhanMau />}</div>
        <div className="mono" style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>{gt}</div>
        <div style={{ fontSize: 11 }} className={tot === null ? 'muted' : tot ? 'pos' : 'neg'}>{chenh === null ? 'Kỳ trước không có số' : `${chenh > 0 ? '↑' : chenh < 0 ? '↓' : '→'} ${so(Math.abs(chenh), 1)}${donVi}`}</div>
      </div>
    );
  };
  return (
    <div className="card dem" style={{ padding: 20 }}>
      <div className="tieu-de-the" style={{ marginBottom: 16 }}>Hoàn thành đơn hàng</div>
      {d ? <>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginBottom: 20 }}>
          <VongTyLe pt={d.otd.giaTri} chu={`${d.otd.giaTri}%`} phu="OTD" />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 12, color: '#64748B' }}>Giao đúng hạn<NhanMau ly="Phần mềm chưa theo dõi giao hàng — số tạm" /></div>
            <div style={{ fontSize: 11, color: '#64748B', marginTop: 10 }}>Mục tiêu: {d.otd.mucTieu}%</div>
            <div style={{ fontSize: 11, color: d.otd.chenh < 0 ? '#DC2626' : '#059669', marginTop: 2 }}>{d.otd.chenh < 0 ? '↓' : '↑'} {Math.abs(d.otd.chenh)} điểm so kỳ trước</div>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          {o('Tỷ lệ trả hàng', `${so(d.tyLeTra.giaTri, 1)}%`, d.tyLeTra.chenh, ' điểm', true)}
          {o('Chu kỳ bán', `${so(d.chuKy.giaTri, 1)} ngày`, d.chuKy.chenh, ' ngày', true, true)}
          {o('KH quay lại', `${so(d.khachQuayLai.giaTri, 1)}%`, d.khachQuayLai.chenh, ' điểm', false)}
          {o('NPS', `+${d.nps.giaTri}`, d.nps.chenh, '', false, true)}
        </div>
      </> : <div className="trong">Đang tải…</div>}
    </div>
  );
}

// ── Vùng ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
export function TheVung({ d }: { d?: KhoiBanHang['vung'] }) {
  const max = Math.max(1, ...(d?.dong.map((r) => r.doanhThu) ?? [1]));
  // i18n: miễn — capNhan là tên cấp đơn vị do người dùng đặt (branches.level_label), không phải chữ màn
  const tieuDe = !d?.capNhan || d.capNhan === 'Miền' ? 'Top vùng địa lý' : `Top ${d.capNhan.toLowerCase()}`;
  const mauV = ['#0F766E', '#0891B2', '#7C3AED', '#DC2626'];
  return (
    <div className="card dem" style={{ padding: 20 }}>
      <div className="tieu-de-the" style={{ marginBottom: 16 }}>{tieuDe}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {d?.dong.map((v, i) => (
          <div key={v.ma || '_'}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, gap: 8 }}><span style={{ fontWeight: 600, fontSize: 13 }}>{v.ten}</span><span className="mono" style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{tien(v.doanhThu)}</span></div>
            <ThanhTyLe pt={(Math.max(0, v.doanhThu) / max) * 88} mau={mauV[i]} />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#64748B', marginTop: 4 }}><span>{v.soCuaHang} cửa hàng</span><span className={v.yoy === null ? '' : v.yoy < 0 ? 'neg' : 'pos'}>{phanTram(v.yoy)}</span></div>
          </div>
        ))}
        {d && !d.dong.length && <div className="trong">Chưa có số bán trong kỳ</div>}
        {!d && <div className="trong">Đang tải…</div>}
      </div>
    </div>
  );
}
