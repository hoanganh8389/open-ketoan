// [2026-12-12 Nguyễn Văn Thủy] BIEU-DO — BH29 Biểu đồ bán hàng: "Tốc độ bán hàng toàn hệ thống" theo bản thiết kế, số lấy từ API /api/v1/bieu-do/ban-hang;
//   bộ lọc theo cây cơ cấu (DM16) + nhãn + nhóm hàng (DM11); mở màn tự thu gọn menu trái (đóng góp)
// [2026-12-22 03:23 PM Võ Hoàng] S047-20 — PR một: chữ trên màn đưa ra danh mục qua t() (công cụ i18n-convert, chữ vi trùng từng ký tự với khoá — màn vi không đổi) (đóng góp)
import { useMemo, useState } from 'react';
import '@/components/bieu-do/bieu-do.css';
import { HelpDrawer } from '@/components/HelpDrawer';
import { BlockedHint } from '@/components/BlockedHint';
import { errorText } from '@/lib/api';
import { luuExcel, type O } from '@/lib/excelChuan';
import { KY, useBoLoc, useKhoiBanHang, type ChiSo, type KhoiBanHang, type KyMa, type Loc, type TheoLuanChuyen } from './api';
import { BoLocCoCau, LOC_TRONG, type ChonLocCoCau } from '@/components/bieu-do/bo-loc';
import { OChiNhanh, ONhom } from '@/components/ThanhLocChuan';
import { DuongXuHuong } from '@/components/bieu-do/DuongXuHuong';
import { tien, so, ngayVN, ngayTon } from '@/components/bieu-do/dinh-dang';
import { ChipSoSanh, NhanMau, PhanDoan, TheSo } from '@/components/bieu-do/nho';
import { NgayInput } from '@/components/NgayInput';
import { TheCuaHang, TheHoanThanh, TheKenhBan, TheLuanChuyen, TheNhanHang, TheTomTat, TheVung } from './the';
import { useT } from '@bizcity/web-shell/i18n';
// [2026-12-23 10:08 AM Võ Hoàng] S047-20 — PR hai: chữ còn lại trên màn qua t() (vùng banhang), màn vi không đổi chữ; tệp Excel xuất ra chưa đổi (đóng góp)

const KHOI_CHINH: (keyof KhoiBanHang)[] = ['kpi', 'xuHuong', 'tomTat', 'nhanHang', 'kenhBan', 'hoanThanh', 'vung'];
const KHOA = 'ketoan.bieu-do.ban-hang';

// [2026-12-16 Nguyễn Văn Thủy] BIEU-DO — bỏ tự thu gọn menu trái khi mở màn (người dùng muốn giữ menu mở) (đóng góp)

export function BieuDoBanHangPage() {
  const { t } = useT();
  const [ky, setKy] = useState<KyMa>(() => (sessionStorage.getItem(`${KHOA}.ky`) as KyMa | null) ?? '28-ngay');
  // [2026-12-15 11:40 AM Nguyễn Văn Thủy] BIEU-DO — bộ lọc khoảng thời gian: kỳ 'Khoảng ngày' + hai ô từ ngày / đến ngày (mặc định 30 ngày gần nhất)
  const [khoang, setKhoang] = useState(() => { const den = new Date(Date.now() + 7 * 3_600_000); const tu = new Date(den); tu.setUTCDate(tu.getUTCDate() - 29); return { tu: tu.toISOString().slice(0, 10), den: den.toISOString().slice(0, 10) }; });
  const [chon, setChon] = useState<ChonLocCoCau>(LOC_TRONG);
  const [cn, setCn] = useState(''); // ô chi nhánh dạng cây chung: '' = tất cả
  const [chiSo, setChiSo] = useState<ChiSo>('doanh-thu');
  const [theo, setTheo] = useState<TheoLuanChuyen>('nhom');
  const [hienLoc, setHienLoc] = useState(() => window.innerWidth > 760);
  const [huongDan, setHuongDan] = useState(false);
  const bl = useBoLoc();
  const loc: Loc = { ky, tu: khoang.tu, den: khoang.den, chiNhanh: cn || undefined, nhan: chon.nhan || undefined, nhom: chon.nhom || undefined };
  const saiKhoang = ky === 'khoang' && (!khoang.tu || !khoang.den || khoang.tu > khoang.den);
  const chinh = useKhoiBanHang(loc, KHOI_CHINH);
  const ch = useKhoiBanHang(loc, ['cuaHang'], { chiSo });
  const lc = useKhoiBanHang(loc, ['luanChuyen'], { theo });
  const k = chinh.data?.khoi;
  const kyNhan = ky === 'khoang' && chinh.data ? `${ngayVN(chinh.data.ky.tu)} – ${ngayVN(chinh.data.ky.den)}` : KY.find((x) => x.ma === ky)!.nhan;
  const doiKy = (v: KyMa) => { setKy(v); sessionStorage.setItem(`${KHOA}.ky`, v); };

  // Dải phạm vi (như "● Scope" của mẫu): Công ty › Chi nhánh › Cửa hàng › Nhãn › Nhóm.
  const phamVi = useMemo(() => {
    if (!bl.data) return [];
    const p: string[] = !cn ? [] : cn === '-' ? [t('banhang:bd.scope_no_branch')] : cn.includes(',') ? [t('banhang:bd.scope_branches', { n: cn.split(',').length })] : [bl.data.donVi.find((d) => d.ma === cn)?.ten ?? cn];
    if (chon.nhan) p.push(t('banhang:bd.scope_brand', { name: bl.data.nhan.find((n) => n.ma === chon.nhan)?.ten ?? chon.nhan }));
    if (chon.nhom) p.push(chon.nhom.includes(',') ? t('banhang:bd.scope_groups', { n: chon.nhom.split(',').length }) : bl.data.nhom.find((n) => n.ma === chon.nhom)?.ten ?? chon.nhom);
    return p;
  }, [bl.data, chon, cn, t]);

  const xuat = () => void xuatExcel(chinh.data?.khoi, ch.data?.khoi.cuaHang, lc.data?.khoi.luanChuyen, chinh.data?.ky, phamVi.join(' › ') || t('banhang:bd.scope_all'));
  const loi = chinh.error ?? bl.error;

  return (
    <div>{/* khung .bd ở BieuDoBanHangTabs */}
      <div className="dau">
        <div>
          {/* [2026-12-14 11:30 AM Võ Hoàng] NT-BH-123: tên + mã BH29 lên tiêu đề chung của màn (BieuDoBanHangTabs); ở đây còn tên thẻ + Hướng dẫn (đóng góp) */}
          <h2>{t('banhang:bd.heading')}<button type="button" className="hd" onClick={() => setHuongDan(true)}>{t('ketoan:action.help_icon')}</button></h2>
        </div>
        <div className="dau-phai">
          <PhanDoan ds={KY} chon={ky} onChon={doiKy} />
          {ky === 'khoang' && (
            <span className="khoang-ngay">
              <NgayInput value={khoang.tu} max={khoang.den || undefined} onValueChange={(v) => setKhoang((k) => ({ ...k, tu: v }))} title={t('period.from')} aria-label={t('period.from')} />
              <span>–</span>
              <NgayInput value={khoang.den} min={khoang.tu || undefined} onValueChange={(v) => setKhoang((k) => ({ ...k, den: v }))} title={t('period.to')} aria-label={t('period.to')} />
            </span>
          )}
          <button type="button" className={`btn${hienLoc ? ' on' : ''}`} onClick={() => setHienLoc((v) => !v)} aria-expanded={hienLoc}>{t('banhang:bd.filter')}{phamVi.length ? ` (${phamVi.length})` : ''}</button>
          <BlockedHint blocked={chinh.data ? null : { why: t('banhang:bd.loading_why'), fix: t('banhang:bd.loading_fix') }}>
            <button type="button" className="btn btn-primary" onClick={xuat} disabled={!chinh.data}>{t('banhang:bd.export')}</button>
          </BlockedHint>
        </div>
      </div>

      {hienLoc && bl.data && <BoLocCoCau bl={bl.data} chon={chon} onDoi={setChon} coCau={<OChiNhanh nguon={{ value: cn, onChange: setCn }} />} nhomO={<ONhom nguon={{ value: chon.nhom, onChange: (v) => setChon((c) => ({ ...c, nhom: v })) }} />} />}
      {phamVi.length > 0 && (
        <div className="scope-banner"><span style={{ fontWeight: 600 }}>{t('banhang:bd.scope_label')}</span><span>{phamVi.join(' › ')}</span>
          {chinh.data?.phamVi.soDonVi !== null && chinh.data?.phamVi.soDonVi !== undefined && <span style={{ color: '#64748B' }}>{t('banhang:bd.scope_units', { n: so(chinh.data.phamVi.soDonVi) })}</span>}
        </div>
      )}
      {saiKhoang && <div className="card" style={{ padding: 14, marginBottom: 16, color: '#92400E', background: '#FFFBEB', borderColor: '#FDE68A' }}>{t('banhang:bd.bad_range')}</div>}
      {saiKhoang && <div className="card" style={{ padding: 14, marginBottom: 16, color: '#92400E', background: '#FFFBEB', borderColor: '#FDE68A' }}>{t('banhang:bd.bad_range')}</div>}
      {loi && <div className="card" style={{ padding: 14, marginBottom: 16, color: '#991B1B', background: '#FEF2F2', borderColor: '#FECACA' }}>{errorText(loi)}</div>}

      <div className={`hang-kpi${chinh.isFetching ? ' dang-tai' : ''}`}>
        <TheSo nhan={t('banhang:bd.kpi_revenue_day')} so={k ? tien(k.kpi.doanhThuNgay.giaTri) : '—'} title={t('banhang:bd.kpi_revenue_day_tip')}
          duoi={k && <><ChipSoSanh v={k.kpi.doanhThuNgay.tangGiam} /><span className="muted">{t('banhang:bd.vs_prev')}</span></>} />
        <TheSo nhan={t('banhang:bd.kpi_units_day')} so={k ? so(k.kpi.spNgay.giaTri, k.kpi.spNgay.giaTri < 100 ? 1 : 0) : '—'} title={t('banhang:bd.kpi_units_day_tip')} duoi={k && <ChipSoSanh v={k.kpi.spNgay.tangGiam} />} />
        <TheSo nhan={t('banhang:bd.kpi_turnover')} so={k ? so(k.kpi.vongQuay.giaTri, 1) : '—'} donVi={k?.kpi.vongQuay.giaTri !== null ? t('banhang:bd.kpi_turnover_unit') : undefined} title={t('banhang:bd.kpi_turnover_tip')}
          duoi={k && <ChipSoSanh v={k.kpi.vongQuay.chenh} donVi="×" />} />
        <TheSo nhan={t('banhang:bd.kpi_days')} so={k ? ngayTon(k.kpi.ngayTon.giaTri) : '—'} donVi={k?.kpi.ngayTon.giaTri !== null ? t('banhang:bd.unit_days') : undefined} title={t('banhang:bd.kpi_days_tip')}
          duoi={k && <ChipSoSanh v={k.kpi.ngayTon.giaTri !== null && k.kpi.ngayTon.giaTri > 999 ? null : k.kpi.ngayTon.chenh} donVi={t('banhang:bd.unit_days')} d={0} xauKhiTang />} />
        <TheSo nhan={t('banhang:bd.kpi_aov')} so={k ? tien(k.kpi.aov.giaTri) : '—'} title={t('banhang:bd.kpi_aov_tip')} duoi={k && <ChipSoSanh v={k.kpi.aov.tangGiam} />} />
      </div>

      <div className="hang-2">
        <div className="card dem" style={{ padding: 20, minWidth: 0 }}>
          <div className="the-dau" style={{ alignItems: 'flex-start', marginBottom: 16 }}>
            <div className="tieu-de-the">{t('banhang:bd.trend', { period: kyNhan })}{k?.xuHuong.theo === 'tuan' ? t('banhang:bd.trend_weekly') : k?.xuHuong.theo === 'gio' ? t('banhang:bd.trend_hourly') : ''}</div>
            <div className="xh-chu">
              <div><span style={{ width: 10, height: 10, background: '#0F766E', borderRadius: 2 }} /><span>{t('ketoan:time.this_period')}</span></div>
              <div><span style={{ width: 10, height: 2, background: '#94A3B8' }} /><span>{t('banhang:bd.prev_period')}</span></div>
              <div><span style={{ width: 10, height: 0, borderTop: '1px dashed #DC2626' }} /><span>{t('banhang:bd.target')}</span><NhanMau ly={t('banhang:bd.target_tip')} /></div>
            </div>
          </div>
          {k ? <DuongXuHuong diem={k.xuHuong.diem} mucTieu={k.xuHuong.mucTieu.giaTri} /> : <div className="trong" style={{ height: 280 }}>{t('state.loading')}</div>}
        </div>
        <TheTomTat t={k?.tomTat} kyNhan={kyNhan} />
      </div>

      <div className="hang-3">
        <TheCuaHang d={ch.data?.khoi.cuaHang} chiSo={chiSo} onChiSo={setChiSo} dangTai={ch.isFetching} />
        <TheNhanHang d={k?.nhanHang} />
      </div>

      <TheLuanChuyen d={lc.data?.khoi.luanChuyen} theo={theo} onTheo={setTheo} dangTai={lc.isFetching} />

      <div className="hang-5">
        <TheKenhBan d={k?.kenhBan} />
        <TheHoanThanh d={k?.hoanThanh} />
        <TheVung d={k?.vung} />
      </div>

      {huongDan && <HelpDrawer guideKey="bieu-do-ban-hang" onClose={() => setHuongDan(false)} />}
    </div>
  );
}

/** Xuất các khối đang xem ra Excel (mỗi thẻ một trang tính), định dạng chuẩn của phần mềm. */
async function xuatExcel(k: Partial<KhoiBanHang> | undefined, ch: KhoiBanHang['cuaHang'] | undefined, lc: KhoiBanHang['luanChuyen'] | undefined, ky: { tu: string; den: string; nhan: string } | undefined, phamVi: string) {
  if (!k || !ky) return;
  const dau = (ten: string): O[][] => [[ten], [`Kỳ ${ky.nhan}: ${ngayVN(ky.tu)} – ${ngayVN(ky.den)} · Phạm vi: ${phamVi}`], []];
  const sheets = [];
  if (k.kpi && k.tomTat) sheets.push({ name: 'Tổng quan', rows: [...dau('TỐC ĐỘ BÁN HÀNG TOÀN HỆ THỐNG'), ['Chỉ số', 'Giá trị', 'So kỳ trước'],
    ['Doanh thu / ngày', k.kpi.doanhThuNgay.giaTri, k.kpi.doanhThuNgay.tangGiam === null ? '' : `${k.kpi.doanhThuNgay.tangGiam}%`],
    ['SP bán / ngày', k.kpi.spNgay.giaTri, k.kpi.spNgay.tangGiam === null ? '' : `${k.kpi.spNgay.tangGiam}%`],
    ['Vòng quay tồn kho (lần / năm)', k.kpi.vongQuay.giaTri, k.kpi.vongQuay.chenh ?? ''], ['Ngày tồn kho TB', k.kpi.ngayTon.giaTri, k.kpi.ngayTon.chenh ?? ''],
    ['Giá trị TB / đơn', k.kpi.aov.giaTri, k.kpi.aov.tangGiam === null ? '' : `${k.kpi.aov.tangGiam}%`],
    ['Tổng doanh thu', k.tomTat.doanhThu, k.tomTat.tangGiam === null ? '' : `${k.tomTat.tangGiam}%`], ['Lợi nhuận gộp', k.tomTat.loiNhuan, ''], ['Biên lợi nhuận (%)', k.tomTat.bien, k.tomTat.chenhBien ?? ''], ['Giá vốn', k.tomTat.giaVon, '']] as O[][] });
  if (k.xuHuong) sheets.push({ name: 'Xu hướng', rows: [...dau('XU HƯỚNG TỐC ĐỘ BÁN (SỐ SẢN PHẨM)'), ['Mốc', 'Kỳ này', 'Kỳ trước', 'Mục tiêu (tạm)'], ...k.xuHuong.diem.map((d) => [d.nhan, d.nay, d.truoc, k.xuHuong!.mucTieu.giaTri])] as O[][] });
  if (ch) sheets.push({ name: 'Cửa hàng', rows: [...dau('TỐC ĐỘ BÁN THEO CỬA HÀNG'), ['Hạng', 'Mã', 'Cửa hàng', 'Thuộc', 'Doanh thu / ngày', 'Số lượng / ngày', 'YoY (%)'], ...[...ch.dau, ...ch.cham].map((r) => [r.hang, r.ma, r.ten, r.phu, r.dtNgay ?? r.giaTri, r.spNgay ?? null, r.yoy])] as O[][] });
  if (k.nhanHang) sheets.push({ name: 'Nhãn hàng', rows: [...dau('TỐC ĐỘ BÁN THEO NHÃN HÀNG'), ['Mã nhãn', 'Nhãn hàng', 'Số mã hàng', 'SP / ngày', 'Tỷ trọng DT (%)', 'YoY (%)'], ...k.nhanHang.dong.map((r) => [r.ma, r.ten, r.soMa, r.spNgay, r.tyTrong, r.yoy]),
    ...(k.nhanHang.khac ? [['', `${k.nhanHang.khac.soNhan} nhãn khác`, k.nhanHang.khac.soMa, k.nhanHang.khac.spNgay, k.nhanHang.khac.tyTrong, null]] : [])] as O[][] });
  if (lc) sheets.push({ name: 'Luân chuyển', rows: [...dau('TỐC ĐỘ LUÂN CHUYỂN HÀNG HOÁ'), ['Mã', 'Tên', 'Vòng quay / năm', 'Ngày tồn', 'Giá trị tồn', 'Số mã'], ...lc.o.map((o) => [o.ma, o.ten, o.vongQuay, o.ngayTon, o.tonGiaTri, o.soMa])] as O[][] });
  if (k.vung) sheets.push({ name: 'Vùng', rows: [...dau('TOP VÙNG'), ['Mã', 'Vùng', 'Doanh thu', 'Số cửa hàng', 'YoY (%)'], ...k.vung.dong.map((r) => [r.ma, r.ten, r.doanhThu, r.soCuaHang, r.yoy])] as O[][] });
  await luuExcel(`bieu-do-ban-hang-${ky.tu}-${ky.den}.xlsx`, sheets);
}
