// [2026-12-12 Nguyễn Văn Thủy] BIEU-DO — BH29 Biểu đồ bán hàng: "Tốc độ bán hàng toàn hệ thống" theo bản thiết kế, số lấy từ API /api/v1/bieu-do/ban-hang;
//   bộ lọc theo cây cơ cấu (DM16) + nhãn + nhóm hàng (DM11); mở màn tự thu gọn menu trái (đóng góp)
import { useMemo, useState } from 'react';
import '@/components/bieu-do/bieu-do.css';
import { HelpDrawer } from '@/components/HelpDrawer';
import { BlockedHint } from '@/components/BlockedHint';
import { errorText } from '@/lib/api';
import { luuExcel, type O } from '@/lib/excelChuan';
import { KY, useBoLoc, useKhoiBanHang, type ChiSo, type KhoiBanHang, type KyMa, type Loc, type TheoLuanChuyen } from './api';
import { BoLocCoCau, donViChon, LOC_TRONG, type ChonLocCoCau } from '@/components/bieu-do/bo-loc';
import { DuongXuHuong } from '@/components/bieu-do/DuongXuHuong';
import { tien, so, ngayVN, ngayTon } from '@/components/bieu-do/dinh-dang';
import { ChipSoSanh, NhanMau, PhanDoan, TheSo } from '@/components/bieu-do/nho';
import { manThuGon } from '@/layout/thuGonMenu';
import { NgayInput } from '@/components/NgayInput';
import { TheCuaHang, TheHoanThanh, TheKenhBan, TheLuanChuyen, TheNhanHang, TheTomTat, TheVung } from './the';

const KHOI_CHINH: (keyof KhoiBanHang)[] = ['kpi', 'xuHuong', 'tomTat', 'nhanHang', 'kenhBan', 'hoanThanh', 'vung'];
const KHOA = 'ketoan.bieu-do.ban-hang';
// Đang xem màn này thì menu trái tự thu gọn cho rộng chỗ.
manThuGon.them('/ban-hang/bieu-do');

export function BieuDoBanHangPage() {
  const [ky, setKy] = useState<KyMa>(() => (sessionStorage.getItem(`${KHOA}.ky`) as KyMa | null) ?? '28-ngay');
  // [2026-12-15 11:40 AM Nguyễn Văn Thủy] BIEU-DO — bộ lọc khoảng thời gian: kỳ 'Khoảng ngày' + hai ô từ ngày / đến ngày (mặc định 30 ngày gần nhất)
  const [khoang, setKhoang] = useState(() => { const den = new Date(Date.now() + 7 * 3_600_000); const tu = new Date(den); tu.setUTCDate(tu.getUTCDate() - 29); return { tu: tu.toISOString().slice(0, 10), den: den.toISOString().slice(0, 10) }; });
  const [chon, setChon] = useState<ChonLocCoCau>(LOC_TRONG);
  const [chiSo, setChiSo] = useState<ChiSo>('doanh-thu');
  const [theo, setTheo] = useState<TheoLuanChuyen>('nhom');
  const [hienLoc, setHienLoc] = useState(() => window.innerWidth > 760);
  const [huongDan, setHuongDan] = useState(false);
  const bl = useBoLoc();
  const dv = donViChon(bl.data, chon);
  const loc: Loc = { ky, tu: khoang.tu, den: khoang.den, donVi: dv?.ma, nhan: chon.nhan || undefined, nhom: chon.nhom || undefined };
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
    const p = bl.data.cap.map((c) => chon.cap[c]).filter(Boolean).map((m) => bl.data!.donVi.find((d) => d.ma === m)?.ten ?? m!);
    if (chon.nhan) p.push(`Nhãn ${bl.data.nhan.find((n) => n.ma === chon.nhan)?.ten ?? chon.nhan}`);
    if (chon.nhom) p.push(bl.data.nhom.find((n) => n.ma === chon.nhom)?.ten ?? chon.nhom);
    return p;
  }, [bl.data, chon]);

  const xuat = () => void xuatExcel(chinh.data?.khoi, ch.data?.khoi.cuaHang, lc.data?.khoi.luanChuyen, chinh.data?.ky, phamVi.join(' › ') || 'Toàn hệ thống');
  const loi = chinh.error ?? bl.error;

  return (
    <div>{/* khung .bd ở BieuDoBanHangTabs */}
      <div className="dau">
        <div>
          {/* [2026-12-14 11:30 AM Võ Hoàng] NT-BH-123: tên + mã BH29 lên tiêu đề chung của màn (BieuDoBanHangTabs); ở đây còn tên thẻ + Hướng dẫn (đóng góp) */}
          <h2>Tốc độ bán hàng toàn hệ thống<button type="button" className="hd" onClick={() => setHuongDan(true)}>? Hướng dẫn</button></h2>
        </div>
        <div className="dau-phai">
          <PhanDoan ds={KY} chon={ky} onChon={doiKy} />
          {ky === 'khoang' && (
            <span className="khoang-ngay">
              <NgayInput value={khoang.tu} max={khoang.den || undefined} onValueChange={(v) => setKhoang((k) => ({ ...k, tu: v }))} title="Từ ngày" aria-label="Từ ngày" />
              <span>–</span>
              <NgayInput value={khoang.den} min={khoang.tu || undefined} onValueChange={(v) => setKhoang((k) => ({ ...k, den: v }))} title="Đến ngày" aria-label="Đến ngày" />
            </span>
          )}
          <button type="button" className={`btn${hienLoc ? ' on' : ''}`} onClick={() => setHienLoc((v) => !v)} aria-expanded={hienLoc}>Bộ lọc{phamVi.length ? ` (${phamVi.length})` : ''}</button>
          <BlockedHint blocked={chinh.data ? null : { why: 'Số liệu đang tải', fix: 'Chờ biểu đồ hiện xong rồi bấm lại' }}>
            <button type="button" className="btn btn-primary" onClick={xuat} disabled={!chinh.data}>Xuất báo cáo</button>
          </BlockedHint>
        </div>
      </div>

      {hienLoc && bl.data && <BoLocCoCau bl={bl.data} chon={chon} onDoi={setChon} />}
      {phamVi.length > 0 && (
        <div className="scope-banner"><span style={{ fontWeight: 600 }}>● Phạm vi:</span><span>{phamVi.join(' › ')}</span>
          {chinh.data?.phamVi.soDonVi !== null && chinh.data?.phamVi.soDonVi !== undefined && <span style={{ color: '#64748B' }}>· {so(chinh.data.phamVi.soDonVi)} đơn vị trong nhánh</span>}
        </div>
      )}
      {saiKhoang && <div className="card" style={{ padding: 14, marginBottom: 16, color: '#92400E', background: '#FFFBEB', borderColor: '#FDE68A' }}>Chọn đủ từ ngày và đến ngày (từ ngày không sau đến ngày).</div>}
      {saiKhoang && <div className="card" style={{ padding: 14, marginBottom: 16, color: '#92400E', background: '#FFFBEB', borderColor: '#FDE68A' }}>Chọn đủ từ ngày và đến ngày (từ ngày không sau đến ngày).</div>}
      {loi && <div className="card" style={{ padding: 14, marginBottom: 16, color: '#991B1B', background: '#FEF2F2', borderColor: '#FECACA' }}>{errorText(loi)}</div>}

      <div className={`hang-kpi${chinh.isFetching ? ' dang-tai' : ''}`}>
        <TheSo nhan="Doanh thu / ngày" so={k ? tien(k.kpi.doanhThuNgay.giaTri) : '—'} title="Doanh thu thuần (sau chiết khấu, trước thuế, đã trừ trả lại) chia số ngày của kỳ"
          duoi={k && <><ChipSoSanh v={k.kpi.doanhThuNgay.tangGiam} /><span className="muted">so với kỳ trước</span></>} />
        <TheSo nhan="SP bán / ngày" so={k ? so(k.kpi.spNgay.giaTri, k.kpi.spNgay.giaTri < 100 ? 1 : 0) : '—'} title="Số lượng bán trừ trả lại, chia số ngày" duoi={k && <ChipSoSanh v={k.kpi.spNgay.tangGiam} />} />
        <TheSo nhan="Vòng quay tồn kho" so={k ? so(k.kpi.vongQuay.giaTri, 1) : '—'} donVi={k?.kpi.vongQuay.giaTri !== null ? '×/năm' : undefined} title="Giá vốn hàng bán quy năm ÷ giá trị tồn cuối kỳ"
          duoi={k && <ChipSoSanh v={k.kpi.vongQuay.chenh} donVi="×" />} />
        <TheSo nhan="Ngày tồn kho TB" so={k ? ngayTon(k.kpi.ngayTon.giaTri) : '—'} donVi={k?.kpi.ngayTon.giaTri !== null ? ' ngày' : undefined} title="365 ÷ vòng quay tồn kho"
          duoi={k && <ChipSoSanh v={k.kpi.ngayTon.giaTri !== null && k.kpi.ngayTon.giaTri > 999 ? null : k.kpi.ngayTon.chenh} donVi=" ngày" d={0} xauKhiTang />} />
        <TheSo nhan="Giá trị TB/đơn (AOV)" so={k ? tien(k.kpi.aov.giaTri) : '—'} title="Tiền hàng bán (trước thuế) ÷ số đơn bán" duoi={k && <ChipSoSanh v={k.kpi.aov.tangGiam} />} />
      </div>

      <div className="hang-2">
        <div className="card dem" style={{ padding: 20, minWidth: 0 }}>
          <div className="the-dau" style={{ alignItems: 'flex-start', marginBottom: 16 }}>
            <div className="tieu-de-the">Xu hướng tốc độ bán · {kyNhan}{k?.xuHuong.theo === 'tuan' ? ' (theo tuần)' : k?.xuHuong.theo === 'gio' ? ' (theo giờ)' : ''}</div>
            <div className="xh-chu">
              <div><span style={{ width: 10, height: 10, background: '#0F766E', borderRadius: 2 }} /><span>Kỳ này</span></div>
              <div><span style={{ width: 10, height: 2, background: '#94A3B8' }} /><span>Kỳ trước</span></div>
              <div><span style={{ width: 10, height: 0, borderTop: '1px dashed #DC2626' }} /><span>Mục tiêu</span><NhanMau ly="Mục tiêu tạm = trung bình kỳ trước × 1,08 — chưa có màn khai kế hoạch bán" /></div>
            </div>
          </div>
          {k ? <DuongXuHuong diem={k.xuHuong.diem} mucTieu={k.xuHuong.mucTieu.giaTri} /> : <div className="trong" style={{ height: 280 }}>Đang tải…</div>}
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
  if (ch) sheets.push({ name: 'Cửa hàng', rows: [...dau('TỐC ĐỘ BÁN THEO CỬA HÀNG'), ['Hạng', 'Mã', 'Cửa hàng', 'Thuộc', 'Giá trị / ngày', 'So KH (%) (tạm)', 'YoY (%)'], ...[...ch.dau, ...ch.cham].map((r) => [r.hang, r.ma, r.ten, r.phu, r.giaTri, r.soKeHoach, r.yoy])] as O[][] });
  if (k.nhanHang) sheets.push({ name: 'Nhãn hàng', rows: [...dau('TỐC ĐỘ BÁN THEO NHÃN HÀNG'), ['Mã nhãn', 'Nhãn hàng', 'Số mã hàng', 'SP / ngày', 'Tỷ trọng DT (%)', 'YoY (%)'], ...k.nhanHang.dong.map((r) => [r.ma, r.ten, r.soMa, r.spNgay, r.tyTrong, r.yoy]),
    ...(k.nhanHang.khac ? [['', `${k.nhanHang.khac.soNhan} nhãn khác`, k.nhanHang.khac.soMa, k.nhanHang.khac.spNgay, k.nhanHang.khac.tyTrong, null]] : [])] as O[][] });
  if (lc) sheets.push({ name: 'Luân chuyển', rows: [...dau('TỐC ĐỘ LUÂN CHUYỂN HÀNG HOÁ'), ['Mã', 'Tên', 'Vòng quay / năm', 'Ngày tồn', 'Giá trị tồn', 'Số mã'], ...lc.o.map((o) => [o.ma, o.ten, o.vongQuay, o.ngayTon, o.tonGiaTri, o.soMa])] as O[][] });
  if (k.kenhBan) sheets.push({ name: 'Kênh bán', rows: [...dau('TỐC ĐỘ THEO KÊNH BÁN'), ['Kênh', 'SP / ngày', 'Tỷ trọng (%)', 'Ghi chú'], ...k.kenhBan.dong.map((r) => [r.ten, r.spNgay, r.tyTrong, r.mau ? 'Số tạm' : ''])] as O[][] });
  if (k.vung) sheets.push({ name: 'Vùng', rows: [...dau('TOP VÙNG'), ['Mã', 'Vùng', 'Doanh thu', 'Số cửa hàng', 'YoY (%)'], ...k.vung.dong.map((r) => [r.ma, r.ten, r.doanhThu, r.soCuaHang, r.yoy])] as O[][] });
  await luuExcel(`bieu-do-ban-hang-${ky.tu}-${ky.den}.xlsx`, sheets);
}
