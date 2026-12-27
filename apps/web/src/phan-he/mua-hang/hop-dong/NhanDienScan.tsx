// [2026-11-30 11:00 AM Nguyễn Văn Thủy] HD — GĐ17: tải bản scan / ảnh / PDF hợp đồng để phần mềm nhận diện, điền sẵn thông tin (đóng góp)
// [2026-12-02 12:00 PM Nguyễn Văn Thủy] HD — tài liệu 32: nhận diện THẬT bằng AI — chọn tệp → AI đọc → HỘP XEM LẠI (sửa được từng ô, tích phần áp vào, cảnh báo,
// khớp đối tác / đơn vị ký) → Điền vào hợp đồng (chưa Ghi). Thông tin không có ô cố định giữ ở "Chi tiết nhận diện" của hợp đồng; ô đã sửa → Lưu thành mẫu học (đóng góp)
import { useT } from '@bizcity/web-shell/i18n';
import { createPortal } from 'react-dom';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, FileText, RefreshCw, ScanText, Upload, X } from 'lucide-react';
import { ErrorBox, Modal, NumInput } from '@/components/ui';
import { GoiY } from '@/components/GoiY';
import { PartnerPicker } from '@/components/pickers';
import { errorText } from '@/lib/api';
import { TienDoAi } from '@/components/TienDoAi';
import { LOAI_VAN_BAN, a, aiApi, d, n, o, s, taoMaTienDo, tepBase64, type KetQuaNhanDien, type SuaLai } from '@/lib/ai';
import { useCayDonVi } from '@/lib/cayDonVi';
import { useContractTypes } from '@/features/catalog/hop-dong/loaiHopDong';
import { purchaseApi, today, vnd, type ContractInput } from '../du-lieu';
import { api } from '@/lib/api';
import { XemJson } from './ChiTietNhanDien';
import { hopDongTrong } from './mau';
import { NgayInput } from '@/components/NgayInput';
import { num, dateTime } from '@/lib/format';
import { BangDong } from '@/components/khung';

type Form = ContractInput & { code: string };
export interface ApDungAi { patch: Partial<Form>; aiScan: { id: string; luc: string; ketQua: Record<string, unknown> }; tep: File[]; apVao: string[]; /** Ô đã sửa so với AI đọc — tự lưu vào nhật ký làm dữ liệu huấn luyện. */ suaLai: SuaLai[] }
const VAN_BAN_ROI = ['phu_luc', 'thong_bao_chuong_trinh', 'bao_gia', 'bien_ban'];
/** Loại văn bản AI đọc → nhóm tệp ở Hồ sơ đính kèm. */
const KIEU_TEP: Record<string, string> = { hop_dong: 'hop_dong', phu_luc: 'hop_dong', thong_bao_chuong_trinh: 'thong_bao', bao_gia: 'bao_gia', bien_ban: 'bien_ban' };

/** onApply: điền vào form hợp đồng đang lập / sửa. ganVao: hợp đồng đang xem — chỉ gắn văn bản rời (phụ lục, thông báo) vào hợp đồng này. */
export function NutNhanDienScan({ loaiHopDong, onApply, ganVao, onGan }: { loaiHopDong: string; onApply?: (x: ApDungAi) => void; ganVao?: string; onGan?: (hopDong: string, thongBao: string) => void }) {
  const [mo, setMo] = useState(false);
  return (
    <>
      <button type="button" className="btn" title={ganVao ? `Văn bản bổ sung của hợp đồng ${ganVao}: phụ lục → tự lập phụ lục nháp (điều chỉnh, chờ duyệt); thông báo chương trình / báo giá → gắn làm tài liệu, lập giá / chính sách nháp từ đó` : 'Tải bản scan, ảnh hoặc PDF hợp đồng — AI đọc và điền sẵn, bạn xem lại trước khi Ghi'} onClick={() => setMo(true)}><ScanText size={15} /> Nhận diện từ bản scan</button>
      {/* nút nằm trong thanh thao tác dính (tạo lớp xếp chồng riêng) — hộp kết quả đưa ra body để không bị thanh trên / thanh mép phải đè */}
      {mo && createPortal(<NhanDienScan loaiHopDong={loaiHopDong} ganVao={ganVao} onClose={() => setMo(false)} onApply={onApply ? (x) => { onApply(x); setMo(false); } : undefined} onGan={(c, tb) => { setMo(false); onGan?.(c, tb); }} />, document.body)}
    </>
  );
}

function NhanDienScan({ loaiHopDong, onClose, onApply, ganVao, onGan }: { loaiHopDong: string; onClose: () => void; onApply?: (x: ApDungAi) => void; ganVao?: string; onGan: (hopDong: string, thongBao: string) => void }) {
  const tt = useQuery({ queryKey: ['ai', 'trang-thai'], queryFn: aiApi.trangThai, staleTime: 10_000 });
  const [tep, setTep] = useState<File[]>([]);
  const [ghiChu, setGhiChu] = useState('');
  const [keo, setKeo] = useState(false);
  const [giay, setGiay] = useState(0);
  const [ma, setMa] = useState('');
  const chon = useRef<HTMLInputElement>(null);
  // FileList là đối tượng sống — chép ra mảng NGAY (ô chọn tệp bị xoá giá trị ngay sau đó thì danh sách rỗng)
  const them = (ds: FileList | null) => { const moi = ds ? [...ds].filter((f) => /^image\/|pdf$/i.test(f.type) || /\.(pdf|png|jpe?g|webp|gif)$/i.test(f.name)) : []; if (moi.length) setTep((x) => [...x, ...moi]); };
  const tongMb = tep.reduce((t, f) => t + f.size, 0) / 1024 / 1024;
  const run = useMutation({
    mutationFn: async (lamLai: boolean) => { const maTienDo = taoMaTienDo(); setMa(maTienDo); return aiApi.nhanDien({ maTienDo, tep: await Promise.all(tep.map(async (f) => ({ ten: f.name, mime: f.type || (/\.pdf$/i.test(f.name) ? 'application/pdf' : 'image/jpeg'), base64: await tepBase64(f) }))), goiY: ghiChu, loaiHopDong, lamLai }); },
  });
  useEffect(() => { if (!run.isPending) return; setGiay(0); const t = setInterval(() => setGiay((x) => x + 1), 1000); return () => clearInterval(t); }, [run.isPending]);
  const sanSang = tt.data?.batDat && tt.data.coKhoa;
  const quaCo = tt.data ? tongMb > tt.data.gioiHanMb : false;

  if (run.data) return <XemLai kq={run.data} tep={tep} loaiDangLap={loaiHopDong} onClose={onClose} onApply={onApply} ganVao={ganVao} onGan={onGan} onLamLai={() => run.mutate(true)} dangLamLai={run.isPending} />;
  return (
    <Modal title={ganVao ? `Nhận diện văn bản bổ sung — hợp đồng ${ganVao}` : 'Nhận diện hợp đồng từ bản scan'} onClose={onClose}
      footer={<>
        <button type="button" className="btn btn-primary" disabled={!tep.length || !sanSang || quaCo || run.isPending}
          title={!sanSang ? 'AI chưa bật / chưa có khoá — vào Hệ thống › Cấu hình AI' : !tep.length ? 'Chọn hoặc kéo thả ít nhất một tệp scan / ảnh / PDF' : quaCo ? `Tổng dung lượng vượt ${tt.data?.gioiHanMb} MB` : 'AI đọc tệp, trả về để bạn xem lại'}
          onClick={() => run.mutate(false)}>{run.isPending ? `Đang đọc… ${giay}s` : 'Nhận diện'}</button>
        <button type="button" className="btn" onClick={onClose}>Đóng</button>
      </>}>
      <div style={{ gridColumn: '1 / -1' }}>
        {tt.data && !sanSang && <GoiY style={{ marginBottom: 10 }}>AI nhận diện {tt.data.batDat ? 'chưa có khoá API' : 'chưa bật'}. Vào <Link to="/he-thong/ai">Hệ thống › Cấu hình AI (HT21)</Link> để bật và đặt khoá.</GoiY>}
        <div className={`scan-tha ${keo ? 'on' : ''}`} onClick={() => !run.isPending && chon.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setKeo(true); }} onDragLeave={() => setKeo(false)} onDrop={(e) => { e.preventDefault(); setKeo(false); them(e.dataTransfer.files); }}>
          <Upload size={28} />
          <b>Kéo thả hoặc bấm để chọn tệp</b>
          <span className="muted">PDF, ảnh chụp, bản scan (nhiều tệp = các trang của cùng một văn bản)</span>
          <input ref={chon} type="file" multiple hidden accept="image/png,image/jpeg,image/webp,image/gif,.pdf,application/pdf" onChange={(e) => { them(e.target.files); e.target.value = ''; }} />
        </div>
        {tep.length > 0 && <ul className="scan-ds">{tep.map((f, i) => (
          <li key={`${f.name}-${i}`}><FileText size={14} /> <span>{f.name}</span> <span className="muted">{num(f.size / 1024 / 1024, 1)} MB</span>
            <button type="button" className="btn btn-xs btn-ghost" disabled={run.isPending} title="Bỏ tệp" onClick={() => setTep((x) => x.filter((_, j) => j !== i))}><X size={12} /></button></li>
        ))}<li className="muted" style={{ fontSize: 12 }}>Tổng {num(tongMb, 1)} / {tt.data?.gioiHanMb ?? '…'} MB</li></ul>}
        <label className="muted" style={{ display: 'block', margin: '10px 0 4px', fontSize: 12.5 }}>Ghi chú cho AI (không bắt buộc)</label>
        <input className="input" style={{ width: '100%' }} value={ghiChu} maxLength={1000} placeholder="vd đây là phụ lục của hợp đồng 222; trang 3 bị mờ" onChange={(e) => setGhiChu(e.target.value)} />
        {run.isPending && <TienDoAi ma={ma} giay={giay} />}
        {!run.isPending && <GoiY style={{ marginTop: 10 }}>AI đọc tệp và điền sẵn: số, đối tác, ngày, hiệu lực, giá trị, điều khoản, bảng giá, chính sách… Bạn xem lại, sửa rồi mới Ghi hợp đồng.{tt.data ? ` Tháng này đã dùng ${tt.data.daDungThang}/${tt.data.gioiHanThang} lượt.` : ''}</GoiY>}
        <ErrorBox error={run.error ? errorText(run.error) : null} />
      </div>
    </Modal>
  );
}

// ---------------- Hộp xem lại
type Dong = { k: string; nhan: string; kieu: 'chu' | 'ngay' | 'so' | 'tien' | 'pct' | 'bool' | 'dai'; nguon: string };
const DONG: Dong[] = [
  { k: 'code', nhan: 'Số hợp đồng', kieu: 'chu', nguon: 'van_ban.so' },
  { k: 'name', nhan: 'Tên hợp đồng', kieu: 'chu', nguon: 'van_ban.ten_goi_y' },
  { k: 'signedDate', nhan: 'Ngày ký', kieu: 'ngay', nguon: 'van_ban.ngay_ky' },
  { k: 'startDate', nhan: 'Hiệu lực từ', kieu: 'ngay', nguon: 'hieu_luc.tu' },
  { k: 'endDate', nhan: 'Hiệu lực đến', kieu: 'ngay', nguon: 'hieu_luc.den' },
  { k: 'value', nhan: 'Giá trị hợp đồng', kieu: 'tien', nguon: 'gia_tri.tong' },
  { k: 'pricesIncludeVat', nhan: 'Giá ghi gồm thuế', kieu: 'bool', nguon: 'gia_tri.gom_thue' },
  { k: 'vatRate', nhan: 'Thuế suất %', kieu: 'pct', nguon: 'gia_tri.thue_suat' },
  { k: 'deposit', nhan: 'Đặt cọc / ký quỹ', kieu: 'tien', nguon: 'gia_tri.dat_coc' },
  { k: 'paymentTermDays', nhan: 'Hạn thanh toán (ngày)', kieu: 'so', nguon: 'thanh_toan.han_ngay' },
  { k: 'autoRenew', nhan: 'Tự gia hạn', kieu: 'bool', nguon: 'hieu_luc.tu_gia_han' },
  { k: 'renewNoticeDays', nhan: 'Báo trước gia hạn (ngày)', kieu: 'so', nguon: 'hieu_luc.bao_truoc_gia_han_ngay' },
  { k: 'penaltyPct', nhan: 'Phạt vi phạm %', kieu: 'pct', nguon: 'che_tai.phat_pct' },
  { k: 'lateInterestPct', nhan: 'Lãi chậm trả %/năm', kieu: 'pct', nguon: 'che_tai.lai_cham_tra_pct_nam' },
  { k: 'signerSeller', nhan: 'Người ký bên đối tác', kieu: 'chu', nguon: 'cac_ben[doi_tac].dai_dien' },
  { k: 'signerBuyer', nhan: 'Người ký bên công ty', kieu: 'chu', nguon: 'cac_ben[cong_ty_minh].dai_dien' },
  { k: 'deliveryPlace', nhan: 'Địa điểm giao hàng', kieu: 'chu', nguon: 'giao_hang.dia_diem' },
  { k: 'freightBy', nhan: 'Chi phí vận chuyển', kieu: 'chu', nguon: 'giao_hang.ben_chiu_phi' },
  { k: 'returnPct', nhan: 'Đổi trả tối đa %', kieu: 'pct', nguon: 'giao_hang.doi_tra.pct' },
  { k: 'returnDays', nhan: 'Đổi trả trong (ngày)', kieu: 'so', nguon: 'giao_hang.doi_tra.ngay' },
  { k: 'returnTerms', nhan: 'Điều kiện đổi trả', kieu: 'dai', nguon: 'giao_hang.doi_tra.mo_ta' },
  { k: 'note', nhan: 'Mô tả hợp đồng', kieu: 'dai', nguon: 'van_ban.tom_tat' },
];
type GiaTri = string | number | boolean | null;
const PHI_VC = { seller: 'Bên bán chịu', buyer: 'Bên mua chịu' } as const;
const lay = (kq: Record<string, unknown>, p: string): unknown => p.split('.').reduce<unknown>((x, k) => o(x)[k], kq);
const ky = (b: Record<string, unknown> | undefined) => { const dd = o(b?.dai_dien); return [s(dd.ho_ten), s(dd.chuc_vu)].filter(Boolean).join(' — '); };

function giaTriDau(kq: Record<string, unknown>): Record<string, GiaTri> {
  const ben = a(kq.cac_ben);
  const dt = ben.find((b) => b.phia === 'doi_tac') ?? ben.find((b) => b.phia !== 'cong_ty_minh');
  const cm = ben.find((b) => b.phia === 'cong_ty_minh');
  const vb = o(kq.van_ban);
  const soHd = s(vb.so).replace(/\s+/g, '');
  const r: Record<string, GiaTri> = {};
  for (const x of DONG) {
    const v = x.k === 'signerSeller' ? ky(dt) : x.k === 'signerBuyer' ? ky(cm) : x.k === 'code' ? (/^[.…/\-_]*$/.test(soHd) ? '' : soHd)
      : x.k === 'name' ? (s(vb.ten_goi_y) || s(vb.tieu_de)) : x.k === 'note' ? s(vb.tom_tat) : lay(kq, x.nguon);
    r[x.k] = x.kieu === 'ngay' ? d(v) : x.kieu === 'bool' ? (v === true ? true : v === false ? false : null) : x.kieu === 'chu' || x.kieu === 'dai' ? s(v) || null : n(v);
  }
  if (r.deposit === null) r.deposit = n(o(kq.gia_tri).ky_quy);
  r.freightBy = ({ ben_ban: PHI_VC.seller, ben_mua: PHI_VC.buyer } as Record<string, string>)[String(r.freightBy ?? '')] ?? null;
  return r;
}

function XemLai({ kq: res, tep, loaiDangLap, onClose, onApply, ganVao, onGan, onLamLai, dangLamLai }: { kq: KetQuaNhanDien; tep: File[]; loaiDangLap: string; onClose: () => void; onApply?: (x: ApDungAi) => void; ganVao?: string; onGan: (hopDong: string, thongBao: string) => void; onLamLai: () => void; dangLamLai: boolean }) {
  const { t } = useT();
  const kq = res.ketQua;
  const vb = o(kq.van_ban);
  const loaiHd = useContractTypes();
  const cay = useCayDonVi();
  const goc = useMemo(() => giaTriDau(kq), [kq]);
  const [gt, setGt] = useState<Record<string, GiaTri>>(goc);
  const [chon, setChon] = useState<Record<string, boolean>>(() => Object.fromEntries(DONG.map((x) => [x.k, goc[x.k] !== null && goc[x.k] !== ''])));
  const [loai, setLoai] = useState(res.goiY.loaiHopDong || loaiDangLap);
  const [doiTac, setDoiTac] = useState(res.goiY.doiTac?.khop?.code ?? '');
  const [donViKy, setDonViKy] = useState(res.goiY.donViKy?.khop?.code ?? '');
  const dieuKhoan = a(kq.dieu_khoan);
  const [layDk, setLayDk] = useState(dieuKhoan.length > 0);
  const loaiV = loaiHd.byCode.get(loai);
  const truongRieng = loaiV?.flags.fields ?? [];
  const tsThue = o(kq.tai_san_thue);
  const trKhac = o(o(kq.khac).truong_rieng);
  const [rieng, setRieng] = useState<Record<string, string>>(() => Object.fromEntries((loaiHd.byCode.get(res.goiY.loaiHopDong || loaiDangLap)?.flags.fields ?? []).map((f) => [f,
    s(trKhac[f]) || (/địa điểm/i.test(f) ? s(tsThue.dia_chi) : /diện tích/i.test(f) ? s(tsThue.dien_tich_thue_m2 ?? tsThue.dien_tich_gcn_m2) : '')])));
  const [mauHoc, setMauHoc] = useState(false);
  const [taoNcc, setTaoNcc] = useState(false);
  // Văn bản rời (phụ lục, thông báo chương trình, báo giá) → gắn vào hợp đồng gốc; đoán hợp đồng theo số hợp đồng gốc ghi trên văn bản, rồi theo đối tác.
  const laRoi = Boolean(ganVao) || VAN_BAN_ROI.includes(s(vb.loai));
  // [2026-12-03 02:00 PM Nguyễn Văn Thủy] HD — văn bản rời (phụ lục, thông báo) mở từ màn thêm hợp đồng: mặc định GẮN vào hợp đồng gốc; khung điền hợp đồng mới ẩn sau nút (không để thông báo thành hợp đồng mới do lỡ tay) (đóng góp)
  const [lapMoi, setLapMoi] = useState(false);
  const moForm = Boolean(onApply) && (!laRoi || lapMoi);
  const hdTheoDt = useQuery({ queryKey: ['mua-hang', 'contracts', doiTac || '*'], enabled: laRoi && !ganVao, queryFn: () => purchaseApi.contracts(doiTac || undefined) });
  const soGoc = s(o(vb.hop_dong_goc).so).replace(/\s+/g, '');
  const dsGan = (hdTheoDt.data ?? []).filter((x) => x.status !== 'cancelled' && x.status !== 'liquidated' && (!doiTac || x.partnerCode === doiTac));
  const [hdGan, setHdGan] = useState(ganVao ?? '');
  // [2026-12-03 03:00 PM Nguyễn Văn Thủy] HD — đối tác chưa có hợp đồng: lập nhanh hợp đồng nháp ngay tại hộp (số gợi ý, hiệu lực theo văn bản) rồi tự gắn văn bản vào (đóng góp)
  const hl = o(kq.hieu_luc);
  const [moiSo, setMoiSo] = useState('');
  const [moiTu, setMoiTu] = useState(() => d(hl.tu) || today());
  const lapNhanh = useMutation({
    mutationFn: async () => {
      const so = (moiSo.trim() || goiYSo).replace(/\s+/g, '');
      await purchaseApi.saveContract(so, true, { ...hopDongTrong(doiTac, 'goods_supplier'), status: 'draft', startDate: moiTu || today(), note: `Lập nhanh từ ${(LOAI_VAN_BAN[s(vb.loai)] ?? 'văn bản').toLowerCase()}${s(vb.so) ? ` số ${s(vb.so)}` : ''} — bổ sung số, hiệu lực, điều khoản theo hợp đồng giấy rồi Gửi duyệt.` });
      return so;
    },
    onSuccess: (so) => { setHdGan(so); gan.mutate(so); },
  });
  useEffect(() => { if (ganVao || hdGan || !dsGan.length) return; const k = dsGan.find((x) => soGoc && x.code === soGoc) ?? (dsGan.length === 1 ? dsGan[0] : undefined); if (k) setHdGan(k.code); }, [dsGan.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const gan = useMutation({
    mutationFn: async (hdGan: string) => {
      const kqGan = await aiApi.gan(res.id, hdGan);
      const ten = LOAI_VAN_BAN[s(vb.loai)] ?? 'Văn bản';
      const loi: string[] = [];
      for (const f of tep) { try { await purchaseApi.addAttachment({ ownerType: 'contract', ownerId: hdGan, kind: KIEU_TEP[s(vb.loai)] ?? 'khac', fileName: f.name, mime: f.type, dataBase64: await tepBase64(f), note: `${ten}${s(vb.so) ? ` số ${s(vb.so)}` : ''} — nhận diện bằng AI` }); } catch (e) { loi.push(`${f.name}: ${errorText(e)}`); } }
      return [`Đã gắn ${ten.toLowerCase()} vào hợp đồng ${hdGan}${loi.length < tep.length ? ', tệp scan đã vào hồ sơ đính kèm' : ''}.`,
        kqGan.phuLuc ? `Đã lập phụ lục nháp ${kqGan.phuLuc.so} (${kqGan.phuLuc.soThayDoi} thay đổi) — xem ở Lịch sử điều chỉnh rồi Gửi duyệt.` : kqGan.phuLucLoi ? `Chưa lập phụ lục: ${kqGan.phuLucLoi}.` : '',
        loi.length ? `Chưa đính kèm được: ${loi.join('; ')}.` : ''].filter(Boolean).join(' ');
    },
    onSuccess: (tb, ma) => onGan(ma, tb),
  });
  const [xemJson, setXemJson] = useState(false);
  const canhBao = a(kq.canh_bao);
  const ghiTay = a(kq.ghi_tay);
  const tin = o(kq.do_tin_cay);
  const trang = o(kq.nguon_trang);
  const suaLai: SuaLai[] = DONG.filter((x) => String(gt[x.k] ?? '') !== String(goc[x.k] ?? '')).map((x) => ({ truong: x.nhan, aiDoc: String(goc[x.k] ?? ''), dungLa: String(gt[x.k] ?? '') }));
  // chỉ tính là sửa khi AI có đề xuất loại và người dùng chọn khác (loại lấy mặc định theo form đang mở không phải sửa)
  if (onApply && res.goiY.loaiHopDong && res.goiY.loaiHopDong !== loai && loai) suaLai.push({ truong: 'Loại hợp đồng', aiDoc: res.goiY.loaiHopDong || '(không rõ)', dungLa: loai });
  if (res.goiY.doiTac && (res.goiY.doiTac.khop?.code ?? '') !== doiTac && doiTac) suaLai.push({ truong: 'Đối tác', aiDoc: res.goiY.doiTac.ten, dungLa: doiTac });

  const dem = (k: string) => a(kq[k]).length;
  const giuKem: [string, number | boolean][] = [
    ['Bảng giá', dem('bang_gia')], ['Giá theo giai đoạn', dem('gia_theo_giai_doan')], ['Chính sách', dem('chinh_sach')], ['Chương trình', dem('chuong_trinh')],
    ['Lịch thanh toán', a(o(kq.thanh_toan).lich).length], ['Chỉ tiêu', dem('chi_tieu')], ['Phụ lục', dem('phu_luc')], ['Ghi tay', ghiTay.length],
    ['Tài sản thuê', Object.keys(tsThue).length > 0], ['Các bên', dem('cac_ben')], ['Thông tin khác', Object.keys(o(kq.khac)).length > 0],
  ];
  const maKhop = Object.keys(res.goiY.maHang).length;

  // [2026-12-02 09:00 PM Nguyễn Văn Thủy] HD — đối tác chưa có trong danh mục: bấm Điền thì mở luôn hộp Tạo đối tác (điền sẵn), tạo xong tự điền vào hợp đồng (đóng góp)
  const [dienSau, setDienSau] = useState(false);
  const apDung = (maDt = doiTac) => {
    if (!maDt && dt && onApply) { setDienSau(true); setTaoNcc(true); return; }
    const patch: Partial<Form> = {};
    const apVao: string[] = [];
    for (const x of DONG) if (chon[x.k]) { (patch as Record<string, unknown>)[x.k] = x.k === 'freightBy' ? (/mua/i.test(String(gt[x.k] ?? '')) ? 'buyer' : /bán|ban/i.test(String(gt[x.k] ?? '')) ? 'seller' : '') : gt[x.k]; apVao.push(x.k); }
    // Giá trị lưu CHƯA THUẾ (chuẩn chung): văn bản ghi gồm thuế → quy về chưa thuế theo thuế suất.
    if (chon.value && typeof patch.value === 'number' && gt.pricesIncludeVat === true && typeof gt.vatRate === 'number' && gt.vatRate > 0) patch.value = Math.round(patch.value / (1 + gt.vatRate / 100));
    if (patch.penaltyPct !== undefined && typeof patch.penaltyPct === 'number' && patch.penaltyPct > 8) delete patch.penaltyPct;
    if (loai) { patch.type = loai; apVao.push('type'); }
    if (maDt) { patch.partnerCode = maDt; apVao.push('partnerCode'); }
    if (donViKy) { patch.signingUnit = donViKy; apVao.push('signingUnit'); }
    if (layDk && dieuKhoan.length) { patch.otherTerms = dieuKhoan.slice(0, 50).map((t) => ({ title: [s(t.so), s(t.tieu_de)].filter(Boolean).join(' — ').slice(0, 200) || 'Điều khoản', content: s(t.tom_tat).slice(0, 2000) })); apVao.push('otherTerms'); }
    const cs = Object.fromEntries(Object.entries(rieng).filter(([, v]) => v.trim()).map(([k2, v]) => [k2, v.trim().slice(0, 500)]));
    if (Object.keys(cs).length) { patch.custom = cs; apVao.push('custom'); }
    onApply?.({ patch, aiScan: { id: res.id, luc: res.luc, ketQua: kq }, tep, apVao, suaLai });
  };

  const o_ = (x: Dong) => {
    const v = gt[x.k];
    const setV = (y: GiaTri) => { setGt((p) => ({ ...p, [x.k]: y })); setChon((p) => ({ ...p, [x.k]: true })); };
    if (x.kieu === 'bool') return <select className="select input" value={v === null ? '' : v ? '1' : '0'} onChange={(e) => setV(e.target.value === '' ? null : e.target.value === '1')}><option value="">—</option><option value="1">Có</option><option value="0">Không</option></select>;
    if (x.kieu === 'ngay') return <NgayInput className="input" value={typeof v === 'string' ? v : ''} onChange={(e) => setV(e.target.value || null)} />;
    if (x.kieu === 'so' || x.kieu === 'tien' || x.kieu === 'pct') return <NumInput value={typeof v === 'number' ? v : null} onChange={(y) => setV(y)} />;
    if (x.kieu === 'dai') return <textarea className="input" rows={2} value={typeof v === 'string' ? v : ''} onChange={(e) => setV(e.target.value)} />;
    return <input className="input" value={typeof v === 'string' ? v : ''} onChange={(e) => setV(e.target.value)} />;
  };
  const diem = (p: string) => { const t = n(tin[p]); return t === null ? null : <span className={`nd-tin ${t >= 0.85 ? 'cao' : t >= 0.6 ? 'vua' : 'thap'}`} title="Độ tin cậy AI tự chấm">{Math.round(t * 100)}%</span>; };
  const dt = res.goiY.doiTac;
  const goiYSo = `${doiTac || 'HD'}-${(moiTu || today()).slice(0, 4)}`;

  return (
    <Modal wide title={`Kết quả nhận diện — ${LOAI_VAN_BAN[s(vb.loai)] ?? 'Văn bản'}`} onClose={onClose}
      footer={<>
        {laRoi && <button type="button" className={`btn${moForm ? '' : ' btn-primary'}`} disabled={!hdGan || gan.isPending} title={!hdGan ? 'Chọn hợp đồng gốc ở khung Gắn vào hợp đồng gốc' : `Gắn văn bản vào hợp đồng ${hdGan}, đính kèm tệp scan — rồi lập bảng giá / chính sách từ đó`} onClick={() => gan.mutate(hdGan)}>{gan.isPending ? 'Đang gắn…' : s(vb.loai) === 'phu_luc' ? `Gắn${hdGan ? ` vào ${hdGan}` : ''} và lập phụ lục nháp` : `Gắn vào hợp đồng${hdGan ? ` ${hdGan}` : ''}`}</button>}
        {moForm && <button type="button" className="btn btn-primary" onClick={() => apDung()} title="Điền các ô đã tích vào hợp đồng (chưa Ghi) — chi tiết đầy đủ giữ kèm hợp đồng">Điền vào hợp đồng</button>}
        <button type="button" className="btn" disabled={!suaLai.length} title={suaLai.length ? `Lưu ${suaLai.length} chỗ bạn đã sửa để lần sau AI đọc đúng` : 'Sửa một ô trong bảng thì lưu được thành mẫu học'} onClick={() => setMauHoc(true)}>Lưu thành mẫu học{suaLai.length ? ` (${suaLai.length})` : ''}</button>
        <button type="button" className="btn" onClick={() => setXemJson(true)}>Xem JSON</button>
        <button type="button" className="btn" onClick={onClose}>Đóng</button>
      </>}>
      <div style={{ gridColumn: '1 / -1', minWidth: 0 }}>
        <div className="nd-dau">
          <div><b>{s(vb.tieu_de) || '(không có tiêu đề)'}</b>{s(vb.so) && <span className="muted"> · số {s(vb.so)}</span>}{s(vb.ngay_ky) && <span className="muted"> · ký {s(vb.ngay_ky)}</span>}
            {s(vb.tom_tat) && <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>{s(vb.tom_tat)}</div>}</div>
          <div className="nd-meta">
            {res.tuBoNho ? <span title="Tệp này đã đọc trước đây — dùng lại kết quả, không tốn lượt AI">Kết quả đã đọc lúc {dateTime(res.luc)}</span>
              : <span>{res.moHinh} · {Math.round(res.ms / 1000)}s · {num(res.tokenVao + res.tokenRa)} token</span>}
            <span>Đã dùng {res.daDungThang}/{res.gioiHanThang} lượt tháng này</span>
            <button type="button" className="btn btn-xs" disabled={dangLamLai} title="Bỏ kết quả này, cho AI đọc lại tệp (tốn một lượt)" onClick={onLamLai}><RefreshCw size={12} /> {dangLamLai ? 'Đang đọc lại…' : 'Đọc lại bằng AI'}</button>
          </div>
        </div>
        {(canhBao.length > 0 || ghiTay.length > 0 || res.goiY.soTrung) && <div className="nd-canh">
          {res.goiY.soTrung && <div className="nd-cb loi"><AlertTriangle size={14} /> Số hợp đồng <b>{s(vb.so)}</b> đã có trong danh mục — kiểm tra trùng, hoặc đây là phụ lục của hợp đồng đó.</div>}
          {canhBao.map((c, i) => <div key={i} className={`nd-cb ${c.muc === 'loi' ? 'loi' : ''}`}><AlertTriangle size={14} /> {s(c.noi_dung)}{n(c.trang) ? <span className="muted"> (trang {n(c.trang)})</span> : null}</div>)}
          {ghiTay.length > 0 && <div className="nd-cb"><AlertTriangle size={14} /> Có {ghiTay.length} chỗ viết tay: {ghiTay.slice(0, 4).map((g) => `${n(g.trang) ? `tr.${n(g.trang)} ` : ''}"${s(g.noi_dung).replace(/"/g, '').slice(0, 60)}"`).join('; ')}{ghiTay.length > 4 ? '…' : ''} — đối chiếu bản gốc.</div>}
        </div>}

        {laRoi && <section className="nd-khoi nd-gan">
          <h4 className="mh-h4">Gắn vào hợp đồng gốc</h4>
          {ganVao ? <div>Văn bản gắn vào hợp đồng <b className="mono">{ganVao}</b>. Gắn xong, lập bảng giá / chính sách nháp từ văn bản này ở thẻ Giá và chính sách.</div> : <>
            <div className="muted" style={{ fontSize: 12.5, marginBottom: 6 }}>Đây là {(LOAI_VAN_BAN[s(vb.loai)] ?? 'văn bản').toLowerCase()}{soGoc ? <> của hợp đồng số <b>{soGoc}</b></> : ''}{s(o(vb.hop_dong_goc).ngay_ky) ? ` ký ${s(o(vb.hop_dong_goc).ngay_ky)}` : ''} — gắn vào hợp đồng gốc thay vì lập hợp đồng mới.</div>
            <div className="nd-o"><label>Hợp đồng gốc</label>
              <select className="select input" value={hdGan} onChange={(e) => setHdGan(e.target.value)}><option value="">— chọn hợp đồng{doiTac ? ` của ${doiTac}` : ''} —</option>{dsGan.map((x) => <option key={x.code} value={x.code}>{x.code} — {x.name} · {x.statusText}</option>)}</select></div>
            {!dsGan.length && !hdTheoDt.isLoading && (doiTac ? <div className="nd-lap-nhanh">
              <div className="mh-warn" style={{ fontSize: 12.5 }}>Đối tác <b>{doiTac}</b> chưa có hợp đồng đang dùng — lập nhanh hợp đồng nháp rồi gắn văn bản này vào:</div>
              <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 6 }}>
                <label className="muted" style={{ fontSize: 12.5 }}>Số hợp đồng</label>
                <input className="input mono" style={{ width: 220 }} value={moiSo} placeholder={goiYSo} title="Số in trên hợp đồng giấy; để trống thì dùng số gợi ý" onChange={(e) => setMoiSo(e.target.value)} />
                <label className="muted" style={{ fontSize: 12.5 }}>Hiệu lực từ</label>
                <NgayInput className="input" style={{ width: 150 }} value={moiTu} onChange={(e) => setMoiTu(e.target.value)} />
                <button type="button" className="btn btn-primary btn-sm" disabled={lapNhanh.isPending || gan.isPending} onClick={() => lapNhanh.mutate()}>{lapNhanh.isPending || gan.isPending ? 'Đang lập…' : `Lập hợp đồng với ${doiTac} và gắn`}</button>
              </div>
              <ErrorBox error={lapNhanh.error ? errorText(lapNhanh.error) : null} />
            </div> : <div className="mh-warn" style={{ fontSize: 12 }}>Chọn đối tác để lọc hợp đồng.</div>)}</>}
          <ErrorBox error={gan.error ? errorText(gan.error) : null} />
          {onApply && !ganVao && <div style={{ marginTop: 8 }}>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setLapMoi(!lapMoi)}>{lapMoi ? 'Thôi, chỉ gắn vào hợp đồng gốc' : 'Không có hợp đồng gốc — lập hợp đồng mới từ văn bản này'}</button></div>}
        </section>}
        <div className="nd-luoi">
          <section className="nd-khoi">
            <h4 className="mh-h4">{moForm ? 'Loại hợp đồng, đối tác, đơn vị ký' : 'Đối tác'}</h4>
            {moForm && <div className="nd-o"><label>Loại hợp đồng</label>
              <select className="select input" value={loai} onChange={(e) => setLoai(e.target.value)}><option value="">— chọn —</option>{loaiHd.active.map((t) => <option key={t.code} value={t.code}>{t.flags.ma} · {t.name}</option>)}</select></div>}
            <div className="nd-o"><label>Đối tác</label>
              <div style={{ flex: 1, minWidth: 0 }}>
                <PartnerPicker value={doiTac} onChange={setDoiTac} placeholder="Chọn đối tác trong danh mục" />
                {dt && <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>AI đọc: <b>{dt.ten || '—'}</b>{dt.mst ? ` · MST ${dt.mst}` : ''}
                  {dt.khop ? <span className="nd-ok"> · khớp {dt.khop.code} theo {dt.khop.theo === 'mst' ? 'MST' : 'tên'}</span> : dt.ungVien.length ? <> · gần giống: {dt.ungVien.map((u) => <button key={u.code} type="button" className="btn btn-xs" onClick={() => setDoiTac(u.code)}>{u.code} {u.name}</button>)}</> : <span className="mh-warn"> · chưa có trong danh mục</span>}</div>}
                {dt && !doiTac && <button type="button" className="btn btn-xs" style={{ marginTop: 4 }} title="Tạo đối tác mới, điền sẵn tên, MST, địa chỉ, tài khoản, người đại diện từ văn bản" onClick={() => setTaoNcc(true)}>+ Tạo đối tác từ bản scan</button>}
              </div></div>
            {moForm && <><div className="nd-o"><label>Đơn vị ký</label>
              <div style={{ flex: 1 }}>
                <select className="select input" value={donViKy} onChange={(e) => setDonViKy(e.target.value)}><option value="">Công ty</option>{cay.list.filter((u) => u.isActive).map((u) => <option key={u.code} value={u.code}>{'  '.repeat(u.depth)}{u.code} — {u.name}</option>)}</select>
                {res.goiY.donViKy?.ten && <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>AI đọc: {res.goiY.donViKy.ten}{res.goiY.donViKy.mst ? ` · MST ${res.goiY.donViKy.mst}` : ''}{res.goiY.donViKy.khop ? <span className="nd-ok"> · khớp {res.goiY.donViKy.khop.code}</span> : null}</div>}
              </div></div></>}
            {moForm && truongRieng.length > 0 && <>
              <h4 className="mh-h4" style={{ marginTop: 10 }}>Thông tin riêng — {loaiV?.name}</h4>
              {truongRieng.map((f) => <div key={f} className="nd-o"><label>{f}</label><input className="input" value={rieng[f] ?? ''} onChange={(e) => setRieng((x) => ({ ...x, [f]: e.target.value }))} /></div>)}
            </>}
          </section>

          {moForm && <section className="nd-khoi">
            <h4 className="mh-h4">Thông tin hợp đồng <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>— tích ô cần điền, sửa trực tiếp nếu AI đọc sai</span></h4>
            <BangDong
              className="nd-bang"
              rows={DONG}
              rowKey={(x) => x.k}
              rowClass={(x) => (chon[x.k] ? undefined : 'muted')}
              cot={[
                { key: 'chon', ten: "", rong: 28, o: (x) => <><input type="checkbox" aria-label={x.nhan} checked={Boolean(chon[x.k])} onChange={(e) => setChon((p) => ({ ...p, [x.k]: e.target.checked }))} /></> },
                { key: 'nhan', ten: t('bang:col.field'), rong: 170, o: (x) => x.nhan },
                { key: 'gt', ten: t('bang:col.value'), o: (x) => <div style={{ whiteSpace: 'normal' }}>{o_(x)}</div> },
                { key: 'nguon', ten: t('bang:col.source'), rong: 92, o: (x) => <span style={{ fontSize: 11.5 }}>{diem(x.nguon)}{n(trang[x.nguon]) ? <span className="muted"> tr.{n(trang[x.nguon])}</span> : null}{String(gt[x.k] ?? '') !== String(goc[x.k] ?? '') && <span className="nd-sua" title={`AI đọc: ${String(goc[x.k] ?? '—')}`}> đã sửa</span>}</span> },
              ]}
            />
            {gt.pricesIncludeVat === true && typeof gt.value === 'number' && <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Văn bản ghi giá gồm thuế: giá trị lưu quy về chưa thuế {typeof gt.vatRate === 'number' && gt.vatRate > 0 ? `≈ ${vnd(Math.round(gt.value / (1 + gt.vatRate / 100)))}` : '(nhập thuế suất để quy đổi)'}.</div>}
            {typeof gt.penaltyPct === 'number' && gt.penaltyPct > 8 && <div className="mh-warn" style={{ fontSize: 12 }}>Phạt {gt.penaltyPct}% vượt mức tối đa 8% (Điều 301 Luật Thương mại) — không điền ô này, giữ ở chi tiết.</div>}
          </section>}
        </div>

        {moForm && dieuKhoan.length > 0 && <section className="nd-khoi" style={{ marginTop: 10 }}>
          <label className="checkbox"><input type="checkbox" checked={layDk} onChange={(e) => setLayDk(e.target.checked)} /> <b>Điền {dieuKhoan.length} điều khoản</b> vào Điều khoản bổ sung</label>
          <details><summary className="muted" style={{ fontSize: 12.5 }}>Xem các điều</summary>
            <ol className="nd-dk">{dieuKhoan.map((t, i) => <li key={i}><b>{[s(t.so), s(t.tieu_de)].filter(Boolean).join(' — ')}</b>: {s(t.tom_tat)}</li>)}</ol></details>
        </section>}

        <section className="nd-khoi" style={{ marginTop: 10 }}>
          <h4 className="mh-h4">{onApply ? 'Giữ kèm hợp đồng (Chi tiết nhận diện)' : 'Nội dung đọc được — giữ kèm hợp đồng gốc'}</h4>
          <div className="nd-chip">{giuKem.filter(([, v]) => v).map(([t, v]) => <span key={t} className="badge badge-gray">{t}{typeof v === 'number' ? ` ${v}` : ''}</span>)}
            {dem('bang_gia') > 0 && <span className="badge badge-ok" title="Dòng bảng giá khớp được mã hàng trong danh mục (theo mã / mã vạch / tên)">khớp mã {maKhop}/{dem('bang_gia')}</span>}</div>
          <GoiY style={{ marginTop: 6 }}>{onApply
            ? 'Toàn bộ nội dung đọc được (bảng giá, chính sách, chương trình, lịch thanh toán, ghi tay…) lưu kèm hợp đồng khi Ghi, xem ở thẻ Thông tin hợp đồng; tệp scan đính kèm vào hồ sơ hợp đồng.'
            : 'Gắn xong: tệp scan vào Hồ sơ đính kèm; lập bảng giá / chính sách nháp từ văn bản này ở thẻ Giá và chính sách. Phụ lục của hợp đồng đang hiệu lực được lập sẵn thành phụ lục nháp chờ gửi duyệt.'}</GoiY>
        </section>
      </div>
      {mauHoc && <LuuMauHoc kq={kq} suaLai={suaLai} doiTac={doiTac} onClose={() => setMauHoc(false)} />}
      {taoNcc && <TaoDoiTac kq={kq} loai={loai} onClose={() => { setTaoNcc(false); setDienSau(false); }} onDone={(code) => { setTaoNcc(false); setDoiTac(code); if (dienSau) { setDienSau(false); apDung(code); } }} />}
      {xemJson && <Modal wide title="JSON nhận diện" onClose={() => setXemJson(false)} footer={<button type="button" className="btn" onClick={() => setXemJson(false)}>Đóng</button>}><div style={{ gridColumn: '1 / -1' }}><XemJson v={kq} /></div></Modal>}
    </Modal>
  );
}

function LuuMauHoc({ kq, suaLai, doiTac, onClose }: { kq: Record<string, unknown>; suaLai: SuaLai[]; doiTac: string; onClose: () => void }) {
  const { t } = useT();
  const vb = o(kq.van_ban);
  const dt = a(kq.cac_ben).find((b) => b.phia === 'doi_tac');
  const [ten, setTen] = useState([s(dt?.ten), LOAI_VAN_BAN[s(vb.loai)]].filter(Boolean).join(' — ').slice(0, 200) || 'Mẫu học');
  const [mst, setMst] = useState(s(dt?.mst));
  const [loaiVb, setLoaiVb] = useState(s(vb.loai));
  const [goiY, setGoiY] = useState('');
  const [xong, setXong] = useState('');
  const luu = useMutation({
    mutationFn: () => aiApi.luuMauHoc({ ten, phamVi: { mst, maDoiTac: doiTac, loaiVanBan: loaiVb, tuKhoa: [] }, goiY, suaLai, isActive: true }),
    onSuccess: () => setXong('Đã lưu mẫu học — lần sau văn bản giống thế này, AI sẽ đọc theo.'),
  });
  return (
    <Modal title="Lưu thành mẫu học" onClose={onClose} footer={<>
      {!xong && <button type="button" className="btn btn-primary" disabled={luu.isPending || !ten.trim()} title={!ten.trim() ? 'Nhập tên mẫu' : luu.isPending ? 'Đang ghi…' : undefined} onClick={() => luu.mutate()}>Ghi</button>}
      <button type="button" className="btn" onClick={onClose}>Đóng</button></>}>
      <div style={{ gridColumn: '1 / -1' }}>
        <div className="nd-o"><label>Tên mẫu</label><input className="input" value={ten} onChange={(e) => setTen(e.target.value)} /></div>
        <div className="nd-o"><label>Áp khi MST đối tác</label><input className="input" value={mst} placeholder="trống = mọi đối tác" onChange={(e) => setMst(e.target.value)} /></div>
        <div className="nd-o"><label>Loại văn bản</label><select className="select input" value={loaiVb} onChange={(e) => setLoaiVb(e.target.value)}><option value="">Mọi loại</option>{Object.entries(LOAI_VAN_BAN).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div className="nd-o"><label>Gợi ý cho AI</label><textarea className="input" rows={3} value={goiY} placeholder="vd Số hợp đồng ở góc trên phải; giá trong bảng là giá đã gồm VAT" onChange={(e) => setGoiY(e.target.value)} /></div>
        <BangDong
          style={{ marginTop: 6 }}
          rows={suaLai}
          rowKey={(_x, i) => String(i)}
          cot={[
            { key: 'truong', ten: t('bang:col.field'), o: (x) => x.truong },
            { key: 'ai', ten: "AI đọc", oClass: () => 'muted', o: (x) => x.aiDoc || '—' },
            { key: 'dung', ten: "Đúng là", o: (x) => <><b>{x.dungLa || '—'}</b></> },
          ]}
        />
        <ErrorBox error={luu.error ? errorText(luu.error) : null} />
        {xong && <div className="alert alert-ok" style={{ marginTop: 8 }}>{xong}</div>}
      </div>
    </Modal>
  );
}

// [2026-12-02 03:00 PM Nguyễn Văn Thủy] HD — tài liệu 32 GĐ2: TẠO ĐỐI TÁC TỪ BẢN SCAN — điền sẵn từ bên đối tác AI đọc được; mã gợi ý theo dãy mã (next-code); MST trùng thì máy chủ chặn như form thường (đóng góp)
export function TaoDoiTac({ kq, loai, onClose, onDone }: { kq: Record<string, unknown>; loai: string; onClose: () => void; onDone: (code: string) => void }) {
  const loaiHd = useContractTypes();
  const nhom = loaiHd.byCode.get(loai)?.flags.partnerKind;
  const b = a(kq.cac_ben).find((x) => x.phia === 'doi_tac') ?? {};
  const dd = o(b.dai_dien); const tk = a(b.tai_khoan)[0] ?? {};
  const [f, setF] = useState({ code: '', kind: nhom === 'customer' ? 'customer' : 'supplier', name: s(b.ten), taxCode: s(b.mst) || s(b.ma_so_chi_nhanh), address: s(b.dia_chi), phone: s(b.dien_thoai), email: s(b.email), fax: s(b.fax),
    contactName: s(dd.ho_ten), position: s(dd.chuc_vu), bankAccountNo: s(tk.so_tk), bankName: s(tk.ngan_hang), bankAccountHolder: s(tk.chu_tk) });
  const ma = useQuery({ queryKey: ['partners', 'next-code', f.kind, f.taxCode], queryFn: () => api.get<{ code: string }>('/api/v1/partners/next-code', { kind: f.kind, ...(f.taxCode ? { taxCode: f.taxCode } : {}) }) });
  useEffect(() => { if (ma.data?.code && !f.code) setF((x) => ({ ...x, code: ma.data!.code })); }, [ma.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const tao = useMutation({ mutationFn: () => api.post('/api/v1/partners', Object.fromEntries(Object.entries(f).filter(([, v]) => v !== ''))), onSuccess: () => onDone(f.code) });
  const o_ = (k: keyof typeof f, nhan: string) => <div className="nd-o" key={k}><label>{nhan}</label><input className="input" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></div>;
  return (
    <Modal title="Tạo đối tác từ bản scan" onClose={onClose} footer={<>
      <button type="button" className="btn btn-primary" disabled={!f.code.trim() || !f.name.trim() || tao.isPending} title={!f.code.trim() ? 'Nhập mã đối tác' : !f.name.trim() ? 'Nhập tên' : undefined} onClick={() => tao.mutate()}>Ghi</button>
      <button type="button" className="btn" onClick={onClose}>Đóng</button></>}>
      <div style={{ gridColumn: '1 / -1' }}>
        <div className="nd-o"><label>Loại</label><select className="select input" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value, code: '' })}><option value="supplier">Nhà cung cấp</option><option value="customer">Khách hàng</option></select></div>
        {o_('code', 'Mã đối tác')}{o_('name', 'Tên')}{o_('taxCode', 'Mã số thuế')}{o_('address', 'Địa chỉ')}{o_('phone', 'Điện thoại')}{o_('email', 'Email')}{o_('fax', 'Fax')}
        {o_('contactName', 'Người đại diện')}{o_('position', 'Chức vụ')}{o_('bankAccountNo', 'Số tài khoản')}{o_('bankName', 'Ngân hàng')}{o_('bankAccountHolder', 'Chủ tài khoản')}
        <ErrorBox error={tao.error ? errorText(tao.error) : null} />
      </div>
    </Modal>
  );
}
