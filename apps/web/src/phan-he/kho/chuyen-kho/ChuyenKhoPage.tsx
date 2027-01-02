// [2026-11-10 08:30 PM Nguyễn Văn Thủy] PHASE-026 — KHO01 chạy API thật: lưu là xuất, thủ kho nhập xác nhận, từ chối, huỷ; bảng lọc trái như MH11 (đóng góp)
/**
 * Phiếu chuyển kho (KHO01) — lập trên phần mềm kế toán (phần mềm kế toán là gốc). API: /api/v1/kho/transfers.
 *   Bảng lọc bên trái: ngày, chi nhánh + mã kho (xuất hoặc nhập), trạng thái, tìm số phiếu / mã hàng / diễn giải.
 *   Thao tác: + Thêm (chi nhánh đang làm việc điền sẵn) · Xem / Sửa · Nhận hàng (thủ kho nhập) · Bỏ nhận · Từ chối · Huỷ · In.
 *   Ghi phiếu = xuất (tồn bên chuyển giảm ngay); nhận hàng = nhập (tồn bên nhận tăng theo số thực nhận).
 * Phiếu chuyển từ website bán hàng vẫn vào sổ qua cầu nối — xem ở Bảng kê chuyển kho (HH01).
 */
// [2026-12-08 kiennt] NT-KHO-009 — thanh nút một hàng (ThanhDanhSach: Chi nhánh + kho · Kỳ · chip Trạng thái ‖ Thêm · Nhận đủ phiếu đã tích · Làm mới · Xuất Excel · In · Thiết lập cột · Hướng dẫn);
//   bảng gọn, thao tác theo phiếu (Nhận hàng, Bỏ nhận, Từ chối, Huỷ, In) ở cột Chức năng ▾; hỏi bằng hoiXacNhan / hoiNhap; bỏ khung lọc trái, ô tìm chung,
//   lối tắt HH01, bảng chi tiết dưới (mở phiếu để xem dòng) (đóng góp)
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
// [2026-12-22 11:38 AM Võ Hoàng] BL-24 — UAT71: hộp nhận hàng lưu dở vào thanh phiếu dở (đi theo người qua máy chủ), mở lại đúng phiếu, ghi xong bỏ phiếu dở (đóng góp)
import { useT } from '@bizcity/web-shell/i18n';
import { boGiu, datGiu, layGiu, useMoLaiHopThoai, type GiuHopThoai } from '@/layout/WindowDock';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { today, num } from '@/lib/format';
import { workBranch } from '@/lib/workBranch';
import { dongChungTu } from '@/lib/trangThai';
import { useThemTuDiaChi } from '@/lib/themNhanh';
import { useScreenActions } from '@/lib/screenActions';
import { PageHeader } from '@/components/PageHeader';
import { DataGrid, type Column } from '@/components/DataGrid';
// [2026-12-31 10:26 AM Nguyễn Văn Thủy] MAU-2 — Nhập ▾ có thêm mẫu nhập theo file báo cáo kế toán gửi (đóng góp)
import { NhapExcelWizard } from '@/components/NhapExcelWizard';
import { nhapLoai } from '@/lib/nhapExcel';
import { ThanhDanhSach } from '@/components/khung/ThanhDanhSach';
// [2026-12-15 07:50 AM Võ Hoàng] PHASE-047 — S047-37: khuôn MH11 §3g: chip Trạng thái → Bộ lọc; cột tích + Nhận đủ / Nhận hàng / Bỏ nhận / Từ chối / Huỷ / In → thanh "Đã chọn N" (đóng góp)
import { useBoLoc } from '@/components/khung/LocGon';
import { useChonDong } from '@/components/khung/ChonDong';
import { useNutBang } from '@/components/khung/HopThoaiChung';
import { ChucNangDong } from '@/components/khung/NutMenu';
import { hoiNhap, hoiXacNhan } from '@/components/khung/HopXacNhan';
import { ErrorBox, Loading } from '@/components/ui';
import { PrintButton } from '@/components/print';
import { TRADE_TEMPLATES } from '@/components/phieu-hang/printTemplates';
import { ckApi, statusClass, statusText, toPrintDoc, viDate, type CkBuoc, type CkDoc, type CkInput, type CkViec, type NhanHangDo } from './api';
import { HopThoaiChung } from '@/components/khung/HopThoaiChung';
import { PhieuChuyenKhoForm } from './PhieuChuyenKhoForm';
import { NhanHangModal } from './NhanHangModal';
import { BienBanModal } from './BienBanModal'; // [2026-12-19 05:21 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4c
import './chuyen-kho.css';
import { laMaZ } from '@ketoan/contracts';

const monthStart = () => `${today().slice(0, 8)}01`;
/** Phiếu mới: chi nhánh xuất = chi nhánh đang làm việc; chưa chọn thì chi nhánh đầu tiên đang lọc. */
const emptyDoc = (filterBranches = ''): CkDoc => ({
  id: '', docNo: '', docDate: today(), fromBranchCode: workBranch.get() || (filterBranches !== '-' ? filterBranches.split(',')[0] ?? '' : ''), fromWarehouse: '', toBranchCode: '', toWarehouse: '', note: '',
  status: 'draft', lines: [], totalQty: 0, totalReceived: 0, short: false,
});

/** [2026-11-15 Nguyễn Văn Thủy] trạng thái từng đầu: [chữ, lớp nhãn, chú thích] (đóng góp) */
function dauXuat(r: CkDoc): [string, string, string] {
  if (r.adjust) return ['Đang điều chỉnh', 'badge-warn', `Lý do: ${r.adjust.reason} — sổ còn theo bản đã duyệt`];
  if (r.status === 'draft') return ['Nháp', 'badge-gray', 'Chưa trừ tồn, chưa vào sổ'];
  if (r.status === 'cancelled') return ['Đã huỷ', 'badge-bad', 'Đã đảo bút toán'];
  if (r.status === 'rejected') return ['Trả lại tồn', 'badge-bad', 'Bên nhận từ chối: đầu xuất đã huỷ'];
  return ['Đã duyệt xuất', 'badge-ok', r.adjustments?.some((h) => h.kind === 'adjust') ? 'Có điều chỉnh đã duyệt (xem lịch sử trên phiếu)' : 'Đã trừ tồn bên chuyển'];
}
function dauNhan(r: CkDoc): [string, string, string] {
  if (r.status === 'draft' || r.status === 'cancelled') return ['—', 'badge-gray', r.status === 'draft' ? 'Bên xuất chưa duyệt xuất' : 'Phiếu đã huỷ'];
  if (r.status === 'rejected') return ['Từ chối', 'badge-bad', r.receivedNote || ''];
  if (r.adjust) return r.adjust.both ? [r.adjust.confirmedBy ? 'Đã xác nhận điều chỉnh' : 'Chờ xác nhận điều chỉnh', 'badge-warn', 'Điều chỉnh hai đầu: bên nhận xác nhận rồi mới duyệt'] : ['Khoá nhận', 'badge-warn', 'Bên xuất đang điều chỉnh'];
  if (r.status === 'shipped') return ['Chờ nhận', 'badge-warn', 'Hàng đang chuyển'];
  // [2026-12-19 04:10 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4a (A1): nhận một phần, phần còn lại vẫn là hàng đang chuyển
  if (r.status === 'receiving') return ['Đang nhận', 'badge-warn', `Đã nhận ${r.receipts?.filter((x) => x.kind === 'receipt').length ?? 1} lần, còn chờ ${r.pendingQty ?? ''}`];
  // [2027-01-02 03:15 PM Nguyễn Văn Thủy] CK-2DAU — đã duyệt nhận đủ số phiếu; thực nhận lệch thì báo để lập phiếu chuyển bù (đóng góp)
  if (r.lines.some((l) => l.actualQty !== undefined && Math.abs(l.actualQty - l.qty) > 1e-9)) return ['Đã nhận · lệch thực nhận', 'badge-warn', 'Thực nhận khác số trên phiếu: mở phiếu › Tiện ích › Lập phiếu chuyển bù'];
  return r.short ? ['Nhận thiếu', 'badge-warn', r.receivedNote || ''] : ['Đã nhận', 'badge-ok', r.adjustments?.some((h) => h.kind === 'chenh_lech') ? 'Có biên bản chênh lệch' : ''];
}

// [2026-12-20 11:40 PM Nguyễn Văn Thủy] BL-19 — hộp Hành trình: các bước nối nét liền (sinh ra) / nét đứt (cùng giao dịch); việc làm được, việc không làm được ghi rõ vì sao (đóng góp)
const HT = {
  ds: { display: 'flex', flexDirection: 'column', gap: 6 },
  dong: { display: 'flex', alignItems: 'center' },
  buoc: { border: '1px solid #d0d5dd', borderRadius: 4, padding: '4px 8px', minWidth: 200, background: '#fff', fontSize: 12, lineHeight: 1.4 },
  noi: { minWidth: 110, textAlign: 'center', fontSize: 11, color: '#475467', paddingBottom: 2, margin: '0 4px' },
  viec: { display: 'flex', flexWrap: 'wrap', gap: '6px 14px', alignItems: 'center' },
} satisfies Record<string, CSSProperties>;
const TEN_BUOC: Record<CkBuoc['loai'], string> = { phieu: 'Phiếu chuyển', xuat: 'Xuất', nhan: 'Nhận', bien_ban: 'Biên bản', dieu_chinh: 'Điều chỉnh giảm', tra: 'Phiếu trả', gia_von: 'Tính giá vốn', cung_nhom: 'Cùng mã nhóm' };
function HanhTrinhModal({ doc, onClose, onViec }: { doc: CkDoc; onClose: () => void; onViec: (v: CkViec) => void }) {
  const h = useQuery({ queryKey: ['kho-transfer-hanh-trinh', doc.id], queryFn: () => ckApi.hanhTrinh(doc.id) });
  const v = useQuery({ queryKey: ['kho-transfer-viec', doc.id], queryFn: () => ckApi.viec(doc.id) });
  const [viSao, setViSao] = useState<string | null>(null);
  const buoc = new Map((h.data?.buoc ?? []).map((b) => [b.key, b]));
  const o = (b: CkBuoc) => (
    <span style={{ ...HT.buoc, ...(b.daHuy ? { opacity: 0.55, textDecoration: 'line-through' } : {}) }} title={b.daHuy ? 'Đã huỷ' : undefined}>
      <b className="mono">{b.soCt}</b> <span className="muted">{TEN_BUOC[b.loai]} · {viDate(b.ngay)}</span><br />{b.ghiChu}
    </span>
  );
  return (
    <HopThoaiChung onClose={onClose} title={<>Hành trình phiếu <span className="mono">{doc.docNo}</span></>} chanPhai={<button type="button" className="btn" onClick={onClose}>Đóng</button>}>
      <ErrorBox error={h.error ? errorText(h.error) : v.error ? errorText(v.error) : null} />
      {h.isLoading ? <Loading /> : (
        <div style={HT.ds}>
          {(h.data?.noi ?? []).map((n) => {
            const a = buoc.get(n.tu), b = buoc.get(n.den);
            if (!a || !b) return null;
            return (
              <div key={`${n.tu}>${n.den}`} style={HT.dong}>
                {o(a)}
                <span style={{ ...HT.noi, borderBottom: n.quanHe === 'sinh_ra' ? '2px solid #1570ef' : '2px dashed #98a2b3' }} title={n.viSao}>{n.quanHe === 'sinh_ra' ? 'sinh ra' : 'cùng giao dịch'}</span>
                {o(b)}
              </div>
            );
          })}
          {h.data && !h.data.noi.length && <div className="muted">Phiếu nháp: chưa có bước nào sau phiếu.</div>}
          <div className="muted" style={{ marginTop: 6 }}>Nét liền: chứng từ sau sinh ra từ chứng từ trước. Nét đứt: chỉ chung mã giao dịch hoặc chung lần tính giá, không phải nguyên nhân.</div>
        </div>
      )}
      <h4 style={{ margin: '12px 0 6px' }}>Việc làm được trên phiếu này</h4>
      {v.isLoading ? <Loading /> : (
        <div style={HT.viec}>
          {(v.data ?? []).map((x) => (
            <span key={x.ma}>
              <button type="button" className="btn btn-sm" disabled={!x.duoc} title={x.duoc ? undefined : x.lyDo} onClick={() => onViec(x)}>{x.ten}{x.ma === 'nhan' && x.conCho ? ` (còn chờ ${num(x.conCho)})` : ''}</button>
              {!x.duoc && <button type="button" className="btn-link" onClick={() => setViSao(viSao === x.ma ? null : x.ma)}>Vì sao?</button>}
              {viSao === x.ma && <span className="text-bad" style={{ marginLeft: 6 }}>{x.lyDo}</span>}
            </span>
          ))}
        </div>
      )}
    </HopThoaiChung>
  );
}

export function ChuyenKhoPage() {
  // [2026-12-19 09:19 PM Johnny Chu - Chu Hoàng Anh] PHASE-028 — S028-27: Từ chối theo tuChoi; phiếu nhận quyền từng nút (duyệt xuất, điều chỉnh, duyệt điều chỉnh) qua prop quyen
  const tt = useScreenActions('kho.chuyen-kho'); // [2026-11-13 05:30 PM kiennt] PHAN-QUYEN — bản thử: nút theo thao tác đã đăng ký của màn KHO01 (đóng góp)
  const qc = useQueryClient();
  const [f, setF] = useState({ from: monthStart(), to: today(), branchCodes: '', warehouses: '' });
  const set = (p: Partial<typeof f>) => setF((o) => ({ ...o, ...p }));
  const [trangThai, setTrangThai] = useState('');
  const [editing, setEditing] = useState<CkDoc | null>(null);
  const [mau2, setMau2] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [receiving, setReceiving] = useState<CkDoc | null>(null);
  const [phieuDo, setPhieuDo] = useState<NhanHangDo | undefined>(undefined); // BL-24: hộp nhận đang mở từ phiếu dở
  const { t } = useT();
  const duong = useLocation().pathname;
  const khoaDo = (id: string) => `ck-nhan:${id}`;
  // [2026-11-11 Nguyễn Văn Thủy] tích nhiều phiếu → Nhận đủ hàng loạt; nửa dưới hiện dòng hàng phiếu đang chọn (đóng góp)
  // [2026-12-15 07:50 AM Võ Hoàng] PHASE-047 — S047-37: ô tích dùng useChonDong (khai sau `rows`), Trạng thái là trường của ngăn Bộ lọc (đóng góp)
  const bl = useBoLoc({ trangThai }, (v) => setTrangThai(v.trangThai), { trangThai: '' });
  const [bao, setBao] = useState<string | null>(null);
  const [nhanLoat, setNhanLoat] = useState(false);
  const [hanhTrinh, setHanhTrinh] = useState<CkDoc | null>(null); // [2026-12-20 11:40 PM Nguyễn Văn Thủy] BL-19
  const [bienBan, setBienBan] = useState<CkDoc | null>(null); // [2026-12-19 05:21 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4c: phiếu đang lập biên bản chênh lệch
  const nb = useNutBang();
  // [2026-11-26 kiennt] NT-MH-019 — mở từ đề nghị chuyển hàng (MH19): ?tu-de-nghi=<id>&cn=<chi nhánh xuất> → phiếu mới điền sẵn;
  // phiếu đó duyệt xuất (trong lần mở này) thì đánh dấu đề nghị "Đã lên phiếu". Gọi thẳng API đề nghị, không import mã phân hệ Mua hàng (đóng góp)
  const [urlParams] = useSearchParams();
  const tuDeNghi = useRef<{ id: string; code: string; docId?: string } | null>(null);
  const daMo = useRef('');
  useEffect(() => {
    const id = urlParams.get('tu-de-nghi'); const cn = urlParams.get('cn') ?? '';
    if (!id || !tt.create || daMo.current === id) return;
    daMo.current = id;
    type DeNghi = { id: string; code: string; status: string; fromBranch: string; fromWarehouse: string; toBranch: string; toWarehouse: string; lines: { sku: string; name: string; unit: string; qty: number; note?: string }[] };
    void api.get<DeNghi[]>('/api/v1/stock/transfer-requests', { from: '2000-01-01', to: today(), status: 'open', branchCode: cn || undefined }).then((ds) => {
      const r = ds.find((x) => x.id === id);
      if (!r) { setBao('Không tìm thấy đề nghị chuyển hàng đang chờ lên phiếu (có thể đã lên phiếu / đã huỷ).'); return; }
      tuDeNghi.current = { id: r.id, code: r.code };
      save.reset();
      setEditing({ ...emptyDoc(), fromBranchCode: r.fromBranch, fromWarehouse: r.fromWarehouse, toBranchCode: r.toBranch, toWarehouse: r.toWarehouse, note: `Theo đề nghị chuyển ${r.code}`,
        lines: r.lines.map((l, i) => ({ lineKey: `dn${i + 1}`, sku: l.sku, name: l.name, unit: l.unit, qty: l.qty, ...(l.note ? { note: l.note } : {}) })) });
      setFormKey((k) => k + 1);
    }).catch((e) => setBao(`Không mở được đề nghị chuyển hàng: ${errorText(e)}`));
  }, [urlParams, tt.create]); // eslint-disable-line react-hooks/exhaustive-deps
  // [2026-12-08 kiennt] NT-KHO-009 — mở thẳng phiếu từ liên kết ?mo=<id> (vd chứng từ nguồn của phiếu nhập / xuất kho) (đóng góp)
  // [2026-12-10 kiennt] NT-KHO-013 — &sua=1 (từ đề nghị điều chuyển KHO04): phiếu còn nháp thì mở thẳng chế độ sửa (đóng góp)
  const daMoPhieu = useRef('');
  const [moSua, setMoSua] = useState(false);
  useEffect(() => {
    const id = urlParams.get('mo');
    if (!id || daMoPhieu.current === id) return;
    daMoPhieu.current = id;
    void ckApi.get(id).then((d) => { setMoSua(urlParams.get('sua') === '1' && d.status === 'draft'); setEditing(d); setFormKey((k) => k + 1); }).catch((e) => setBao(`Không mở được phiếu chuyển kho: ${errorText(e)}`));
  }, [urlParams]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Phiếu lập từ đề nghị đã duyệt xuất → đề nghị "Đã lên phiếu" (một lần). */
  const danhDauDeNghi = (d: CkDoc) => {
    const dn = tuDeNghi.current; if (!dn) return;
    if (!dn.docId) dn.docId = d.id;
    if (dn.docId !== d.id || d.status === 'draft' || d.status === 'cancelled') return;
    tuDeNghi.current = null;
    void api.post(`/api/v1/stock/transfer-requests/${encodeURIComponent(dn.id)}/done`)
      .then(() => { setBao(`Đề nghị ${dn.code} đã chuyển sang Đã lên phiếu (phiếu ${d.docNo}).`); void qc.invalidateQueries({ queryKey: ['ton-max'] }); })
      .catch((e) => setBao(`Phiếu ${d.docNo} đã ghi, nhưng chưa đánh dấu được đề nghị ${dn.code}: ${errorText(e)} — đánh dấu ở MH19.`));
  };
  const params = {
    from: f.from, to: f.to, ...(f.branchCodes && f.branchCodes !== '-' ? { branchCodes: f.branchCodes } : {}), ...(f.warehouses ? { warehouses: f.warehouses } : {}),
  };
  const q = useQuery({ queryKey: ['kho-transfers', params], queryFn: () => ckApi.list(params) });
  const refresh = () => qc.invalidateQueries({ queryKey: ['kho-transfers'] });
  const after = (_d: CkDoc) => { void refresh(); void qc.invalidateQueries({ queryKey: ['kho-transfer-stock'] }); };

  const save = useMutation({
    // [2026-12-12 03:30 PM Nguyễn Văn Thủy] TACHZ — đồng ý tách: lưu nháp → tách dòng Z sang phiếu chuyển kho Z → "Ghi và duyệt xuất" thì duyệt xuất cả hai (đóng góp)
    mutationFn: async ({ d }: { d: CkInput; close: boolean }) => {
      // [2026-12-24 04:56 PM kiennt] BL-04 — lập và xuất luôn: máy chủ tách và xuất cả hai trong một lệnh (đi qua phiếu nháp thì người lập bị chặn tự duyệt) (đóng góp)
      if (d.tachHangKhongXuatVat && d.mode === 'ship' && !editing?.id) {
        const p = await ckApi.create(d);
        setBao(p.reasonCode === 'KHONG-HD' ? `Phiếu đã thành phiếu chuyển kho Z ${p.docNo} — đã duyệt xuất.` : `Đã tách hàng không xuất VAT sang phiếu ${p.docNo}Z — đã duyệt xuất cả hai phiếu.`);
        return p;
      }
      if (!d.tachHangKhongXuatVat) return editing?.id ? ckApi.update(editing.id, d) : ckApi.create(d);
      const nhap = await (editing?.id ? ckApi.update(editing.id, { ...d, mode: 'draft' }) : ckApi.create({ ...d, mode: 'draft' }));
      const r = await ckApi.splitZ(nhap.id);
      setBao(r.main ? `Đã tách hàng không xuất VAT sang phiếu ${r.z.docNo}.` : `Phiếu đã thành phiếu chuyển kho Z ${r.z.docNo}.`);
      return ckApi.get((r.main ?? r.z).id);
    },
    onSuccess: (saved, { close }) => { after(saved); danhDauDeNghi(saved); if (close) setEditing(null); else { setEditing(saved); setFormKey((k) => k + 1); } },
  });
  const receive = useMutation({
    mutationFn: (b: Parameters<typeof ckApi.receive>[1]) => ckApi.receive(receiving!.id, b),
    onSuccess: (d) => {
      // [2026-12-10 kiennt] NT-KHO-014 — nhận thiếu → báo phiếu trả nháp vừa lập (đóng góp)
      if (d.lines.some((l) => l.actualQty !== undefined && Math.abs(l.actualQty - l.qty) > 1e-9)) setBao(`Phiếu ${d.docNo}: đã duyệt nhận đủ số trên phiếu; thực nhận lệch — mở phiếu › Tiện ích › Lập phiếu chuyển bù.`);
      boGiu(khoaDo(d.id)); setPhieuDo(undefined); // BL-24: ghi xong thì phiếu dở hết việc
      after(d); setReceiving(null); if (editing?.id === d.id) { setEditing(d); setFormKey((k) => k + 1); }
    },
  });
  // [2026-12-19 05:21 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — W4c: lập biên bản chênh lệch
  const settle = useMutation({
    mutationFn: (b: Parameters<typeof ckApi.settle>[1]) => ckApi.settle(bienBan!.id, b),
    onSuccess: (d) => { setBao(`Phiếu ${d.docNo}: đã lập biên bản chênh lệch${d.pendingQty ? ` — còn chờ ${d.pendingQty}` : ' — phiếu đã đóng đủ'}.`); after(d); setBienBan(null); if (editing?.id === d.id) { setEditing(d); setFormKey((k) => k + 1); } },
  });
  const openBienBan = async (row: CkDoc) => { settle.reset(); setBienBan(await ckApi.get(row.id)); };
  /** [2026-12-10 kiennt] NT-KHO-014 — mở phiếu khác (phiếu trả / phiếu gốc) từ phiếu đang xem (đóng góp) */
  const moPhieuKhac = (pid: string) => { void ckApi.get(pid).then((d) => { save.reset(); setMoSua(false); setEditing(d); setFormKey((k) => k + 1); }).catch((e) => setBao(`Không mở được phiếu chuyển kho: ${errorText(e)}`)); };
  const act = useMutation({
    mutationFn: (p: { kind: 'unreceive' | 'reject' | 'cancel'; id: string; reason?: string }) =>
      p.kind === 'unreceive' ? ckApi.unreceive(p.id) : p.kind === 'reject' ? ckApi.reject(p.id, p.reason ?? '') : ckApi.cancel(p.id, p.reason ?? ''),
    onSuccess: after,
  });
  // [2026-11-15 Nguyễn Văn Thủy] thao tác trên phiếu đang mở (duyệt xuất, điều chỉnh, xác nhận, phiếu điện tử): xong thì mở lại đúng phiếu (đóng góp)
  const run = useMutation({
    mutationFn: (fn: () => Promise<CkDoc>) => fn(),
    onSuccess: (d) => { after(d); danhDauDeNghi(d); setEditing(d); setFormKey((k) => k + 1); },
  });
  useThemTuDiaChi(() => { if (!tt.create) return; setEditing(emptyDoc(f.branchCodes)); setFormKey((k) => k + 1); });
  /** Nhận đủ hàng loạt: mỗi phiếu chờ nhận đã tích nhận đủ số lượng xuất; phiếu lỗi báo riêng. */
  const nhanDu = async () => {
    const list = ch.daChon.filter((r) => r.status === 'shipped' && !r.adjust);
    if (!list.length || !(await hoiXacNhan({ tieuDe: `Nhận đủ ${list.length} phiếu chuyển kho`, noiDung: 'Ngày nhận hôm nay, tồn bên nhận cộng đủ số xuất.', dongY: 'Nhận đủ' }))) return;
    setNhanLoat(true); setBao(null);
    const loi: string[] = [];
    let ok = 0;
    for (const r of list) {
      try { await ckApi.receive(r.id, { receivedDate: today(), lines: r.lines.map((l) => ({ lineKey: l.lineKey, receivedQty: l.qty })), note: '' }); ok++; } catch (e) { loi.push(`${r.docNo}: ${errorText(e)}`); }
    }
    setNhanLoat(false); ch.boChon();
    void qc.invalidateQueries({ queryKey: ['kho-transfers'] });
    setBao(`Đã nhận đủ ${ok} phiếu.${loi.length ? ` ${loi.length} phiếu chưa nhận được — ${loi.slice(0, 5).join('; ')}` : ''}`);
  };
  // [2026-12-27 10:38 PM Johnny Chu - Chu Hoàng Anh] BL-27 — lát 2: phiếu ở khung chứng từ chung tự giữ chế độ xem ⇒ nút Sửa báo bằng cờ batDauSua (thay openNextInEdit của hộp thoại cũ)
  const open = async (row: CkDoc, edit = false) => { const d = await ckApi.get(row.id); setMoSua(edit && d.status === 'draft'); setEditing(d); setFormKey((k) => k + 1); };
  /** Mở hộp nhận; có phiếu dở của phiếu này (trên máy / kéo từ máy chủ) thì mở từ phiếu dở — luôn đọc phiếu mới nhất để so gốc (UAT71). */
  const openReceive = async (row: Pick<CkDoc, 'id'>, pd?: NhanHangDo) => {
    receive.reset();
    const d = await ckApi.get(row.id);
    setPhieuDo(pd ?? (layGiu('ck-nhan', duong).find((x) => (x.draft as NhanHangDo | null)?.docId === row.id)?.draft as NhanHangDo | undefined));
    setReceiving(d);
  };
  /** Lưu dở hộp nhận: chưa cộng tồn, chưa vào sổ; nơi của phiếu = chi nhánh / kho nhận (giữ nguyên dù đổi ghế, FR68). */
  const luuDoNhan = async (doc: CkDoc, pd: NhanHangDo) => {
    // nuot-loi: không đọc được danh sách chi nhánh thì phiếu dở chỉ thiếu mã chi nhánh (máy chủ coi như phiếu không có nơi)
    const cn = await qc.fetchQuery({ queryKey: ['branches'], queryFn: () => api.get<{ id?: string | number; code: string }[]>('/api/v1/branches'), staleTime: 60_000 }).catch(() => []);
    const branchId = cn.find((b) => b.code === doc.toBranchCode)?.id;
    const ban: GiuHopThoai = { key: khoaDo(doc.id), kind: 'ck-nhan', tab: duong, label: `${t('phieudo:nhan.nhan_hang')} ${doc.docNo}`, dirty: true, minimized: true, draft: pd, at: Date.now(),
      baseRev: pd.baseRev, docRef: `ck:${doc.id}`, noi: { branchCode: doc.toBranchCode, warehouse: doc.toWarehouse, ...(branchId !== undefined ? { branchId: String(branchId) } : {}) } };
    datGiu(ban);
    setReceiving(null); setPhieuDo(undefined);
  };
  useMoLaiHopThoai('ck-nhan', duong, (list) => { const g = list[list.length - 1]?.draft as NhanHangDo | undefined; if (g?.docId) void openReceive({ id: g.docId }, g); });
  useEffect(() => {
    // Bấm ô phiếu dở ở thanh dưới khi đang ở màn này: mở lại hộp nhận của phiếu đó.
    const mo = (e: Event) => { const g = (e as CustomEvent<GiuHopThoai>).detail; const pd = g?.kind === 'ck-nhan' ? (g.draft as NhanHangDo | null) : null; if (pd?.docId) void openReceive({ id: pd.docId }, pd); };
    window.addEventListener('ketoan:mo-phieu-do', mo);
    return () => window.removeEventListener('ketoan:mo-phieu-do', mo);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  const boNhan = async (r: CkDoc) => { if (await hoiXacNhan({ tieuDe: `Bỏ nhận ${r.docNo}`, noiDung: r.receipts?.[r.receipts.length - 1]?.kind === 'settle' ? `Bỏ biên bản chênh lệch (lần ${r.receipts.length}): phần đó trở lại hàng đang chuyển, chứng từ của biên bản bị huỷ.` : r.receipts && r.receipts.length > 1 ? `Bỏ lần nhận cuối (lần ${r.receipts.length}): tồn bên nhận trừ lại phần của lần đó.` : 'Tồn bên nhận sẽ trừ lại, phiếu về chờ nhận.', dongY: 'Bỏ nhận', nguyHiem: true })) act.mutate({ kind: 'unreceive', id: r.id }); };
  const tuChoi = async (r: CkDoc) => { const l = await hoiNhap({ tieuDe: `Từ chối nhận ${r.docNo}`, noiDung: 'Huỷ phần xuất, tồn bên chuyển được trả lại.', nhan: 'Lý do', toiThieu: 1, dongY: 'Từ chối', nguyHiem: true }); if (l !== null) act.mutate({ kind: 'reject', id: r.id, reason: l }); };
  const huy = async (r: CkDoc) => { const l = await hoiNhap({ tieuDe: `Huỷ phiếu chuyển kho ${r.docNo}`, noiDung: 'Tồn hai bên trả lại như trước khi chuyển (đảo bút toán), phiếu giữ để tra cứu.', nhan: 'Lý do huỷ', dongY: 'Huỷ phiếu', nguyHiem: true }); if (l !== null) act.mutate({ kind: 'cancel', id: r.id, reason: l }); };

  const all = q.data ?? [];
  const TT: [string, string, (r: CkDoc) => boolean][] = [
    ['draft', 'Nháp', (r) => r.status === 'draft'], ['pending', 'Đã xuất, chờ nhận', (r) => r.status === 'shipped'], ['receiving', 'Đang nhận, còn chờ', (r) => r.status === 'receiving'], ['received', 'Đã nhận', (r) => r.status === 'received'],
    ['rejected', 'Bên nhận từ chối', (r) => r.status === 'rejected'], ['cancelled', 'Đã huỷ', (r) => r.status === 'cancelled'],
  ];
  const rows = trangThai ? all.filter(TT.find(([k]) => k === trangThai)![2]) : all;
  const ch = useChonDong(rows, (r) => r.id);
  const soTich = ch.daChon.filter((r) => r.status === 'shipped' && !r.adjust).length;
  const mot = ch.so === 1 ? ch.daChon[0] : undefined;
  const motLive = !!mot && mot.status !== 'cancelled' && mot.status !== 'rejected';
  const cols: Column<CkDoc>[] = [
    { key: 'docDate', header: 'Ngày chứng từ', title: 'Ngày xuất', type: 'date', width: 100 },
    { key: 'docNo', header: 'Số chứng từ', type: 'code', width: 115 },
    // [2026-11-15 Nguyễn Văn Thủy] hai đầu tách rõ: Xuất từ / Nhập vào gộp chi nhánh · kho; trạng thái riêng từng đầu; phiếu điện tử (đóng góp)
    { key: 'from', header: 'Xuất từ', title: 'Chi nhánh · phân kho giao hàng', type: 'code', width: 150, value: (r) => [r.fromBranchCode, r.fromWarehouse].filter(Boolean).join(' · ') },
    { key: 'to', header: 'Nhập vào', title: 'Chi nhánh · phân kho nhận hàng', type: 'code', width: 150, value: (r) => [r.toBranchCode, r.toWarehouse].filter(Boolean).join(' · ') },
    { key: 'outState', header: 'Đầu xuất', title: 'Nháp (chưa trừ tồn) · Đã duyệt xuất · Đang điều chỉnh · Đã huỷ', width: 130, value: (r) => dauXuat(r)[0], render: (r) => { const [t, c, tip] = dauXuat(r); return <span className={`badge ${c}`} title={tip}>{t}</span>; } },
    { key: 'inState', header: 'Đầu nhận', title: 'Chờ nhận · Khoá nhận (bên xuất đang điều chỉnh) · Đã nhận · Nhận thiếu · Từ chối', width: 140, value: (r) => dauNhan(r)[0], render: (r) => { const [t, c, tip] = dauNhan(r); return <span className={`badge ${c}`} title={tip}>{t}</span>; } },
    // Dòng Cộng không tính phiếu đã huỷ / bị từ chối.
    { key: 'totalQty', header: 'Số lượng xuất', title: 'Tổng số lượng xuất (đơn vị tính tồn kho)', type: 'number', width: 90, footerValue: (rs) => rs.reduce((t, r) => t + (r.status === 'cancelled' || r.status === 'rejected' ? 0 : r.totalQty), 0) },
    { key: 'totalReceived', header: 'Số lượng nhận', title: 'Tổng số thủ kho nhập xác nhận (mọi lần nhận); trống = chưa nhận', type: 'number', width: 90, sum: true, value: (r) => (r.status === 'received' || r.status === 'receiving' ? r.totalReceived : null) },
    { key: 'pendingQty', header: 'Còn chờ', title: 'Số xuất − đã nhận − biên bản: phần còn là hàng đang chuyển', type: 'number', width: 80, sum: true, value: (r) => (r.status === 'shipped' || r.status === 'receiving' ? r.pendingQty ?? null : null) },
    { key: 'einvoice', header: 'Phiếu điện tử', title: 'Số phiếu xuất kho kiêm vận chuyển nội bộ điện tử đã phát hành', type: 'code', width: 110, value: (r) => r.einvoice?.no ?? '' },
    { key: 'lines', header: 'Số dòng', type: 'number', width: 70, hidden: true, value: (r) => r.lines.length },
    { key: 'status', header: 'Trạng thái chung', width: 135, hidden: true, value: (r) => statusText(r), render: (r) => <span className={`badge ${statusClass(r)}`}>{statusText(r)}</span> },
    { key: 'receivedDate', header: 'Ngày nhận', title: 'Ngày thủ kho nhập xác nhận', type: 'date', width: 95 },
    { key: 'note', header: 'Diễn giải', title: 'Kèm ghi chú bên nhận khi nhận thiếu / từ chối', width: 220, value: (r) => [r.note, r.receivedNote].filter(Boolean).join(' · ') },
    { key: 'createdBy', header: 'Người lập', width: 120, hidden: true },
    { key: 'receivedBy', header: 'Người nhận', width: 120, hidden: true },
    { key: 'action', header: 'Chức năng', width: 90, ghim: 'phai', noFilter: true, noSort: true, noExport: true, value: () => '', render: (r) => {
      const live = r.status !== 'cancelled' && r.status !== 'rejected';
      const muc: ReactNode[] = [];
      if (tt.receive && (r.status === 'shipped' || r.status === 'receiving')) muc.push(<button key="nhan" type="button" className="ct-dong-muc" title="Duyệt nhận: cộng tồn bên nhận đủ số trên phiếu, thực nhận ghi chú" onClick={() => void openReceive(r)}>Duyệt nhận</button>);
      if (tt.receive && (r.status === 'received' || r.status === 'receiving')) muc.push(<button key="bo" type="button" className="ct-dong-muc" disabled={act.isPending} title="Huỷ lần nhận cuối (tồn bên nhận trả lại phần đó)" onClick={() => void boNhan(r)}>Bỏ nhận</button>);
      if (tt.reject && r.status === 'shipped') muc.push(<button key="tc" type="button" className="ct-dong-muc" disabled={act.isPending} title="Bên nhận không nhận: huỷ phần xuất, tồn bên chuyển được trả lại" onClick={() => void tuChoi(r)}>Từ chối</button>);
      if (tt.cancel && live) muc.push(<button key="huy" type="button" className="ct-dong-muc" disabled={act.isPending} title="Huỷ cả phần xuất và phần nhập (đảo bút toán), giữ phiếu để tra cứu" onClick={() => void huy(r)}>Huỷ phiếu</button>);
      muc.push(<button key="ht" type="button" className="ct-dong-muc" title="Các bước của phiếu (xuất, nhận, biên bản, giá vốn) và việc làm được" onClick={() => setHanhTrinh(r)}>Hành trình</button>);
      muc.push(<PrintButton key="in" small screen="KHO01" templates={TRADE_TEMPLATES.transfer!} title="In phiếu" getDocs={async () => [toPrintDoc(await ckApi.get(r.id))]} />);
      return <ChucNangDong chinh={live && tt.update ? 'Sửa' : 'Xem'} onChinh={() => void open(r, live && tt.update)} phu={<>{muc}</>} />;
    } },
  ];
  // [2027-01-02 05:15 PM Nguyễn Văn Thủy] CK-2DAU — xem theo dòng hàng (đủ thông tin như file BC chuyển kho chi tiết: mã, tên, ĐVT, lô, hạn dùng, SL xuất, thực nhận, đơn giá, thành tiền, Xuất VAT) hoặc theo phiếu (đóng góp)
  const [xem, setXem] = useState<'dong' | 'phieu'>(() => (localStorage.getItem('kho01.xem') === 'phieu' ? 'phieu' : 'dong'));
  const doiXem = (x: 'dong' | 'phieu') => { setXem(x); try { localStorage.setItem('kho01.xem', x); } catch { /* nuot-loi: trình duyệt chặn bộ nhớ — chỉ mất ghi nhớ cách xem */ } };
  type DongCk = { key: string; doc: CkDoc; l: CkDoc['lines'][number]; stt: number };
  const dongs: DongCk[] = rows.flatMap((r) => r.lines.map((l, i) => ({ key: `${r.id}:${l.lineKey}`, doc: r, l, stt: i + 1 })));
  const conHieuLuc = (d: DongCk) => d.doc.status !== 'cancelled' && d.doc.status !== 'rejected';
  const daNhan = (d: DongCk) => d.doc.status === 'received' || d.doc.status === 'receiving';
  const colsDong: Column<DongCk>[] = [
    { key: 'docDate', header: 'Ngày chứng từ', type: 'date', width: 95, value: (d) => d.doc.docDate },
    { key: 'docNo', header: 'Số chứng từ', type: 'code', width: 115, value: (d) => d.doc.docNo },
    { key: 'note', header: 'Diễn giải', width: 200, value: (d) => d.doc.note },
    { key: 'fromBranch', header: 'Chi nhánh xuất', type: 'code', width: 100, value: (d) => d.doc.fromBranchCode },
    { key: 'fromWh', header: 'Kho xuất', type: 'code', width: 80, value: (d) => d.doc.fromWarehouse },
    { key: 'toBranch', header: 'Chi nhánh nhập', type: 'code', width: 100, value: (d) => d.doc.toBranchCode },
    { key: 'toWh', header: 'Kho nhập', type: 'code', width: 80, value: (d) => d.doc.toWarehouse },
    { key: 'sku', header: 'Mã hàng', type: 'code', width: 110, value: (d) => d.l.sku },
    { key: 'name', header: 'Tên hàng', width: 220, value: (d) => d.l.name },
    { key: 'unit', header: 'ĐVT', width: 55, value: (d) => d.l.unit },
    { key: 'vat', header: 'Xuất VAT', title: 'Theo mã hàng: mã thường = có, mã đuôi Z = không (không chỉnh tay)', width: 65, value: (d) => (d.doc.reasonCode === 'KHONG-HD' || d.l.xuatVat === false || laMaZ(d.l.sku) ? 'Không' : 'Có') },
    { key: 'lotNo', header: 'Số lô', type: 'code', width: 90, value: (d) => d.l.lotNo ?? '' },
    { key: 'expDate', header: 'Hạn dùng', type: 'date', width: 90, value: (d) => d.l.expDate ?? '' },
    { key: 'qty', header: 'SL xuất', type: 'number', width: 75, value: (d) => d.l.qty, footerValue: (ds) => ds.reduce((t, d) => t + (conHieuLuc(d) ? d.l.qty : 0), 0) },
    { key: 'recv', header: 'SL nhập', title: 'Số vào tồn bên nhận (duyệt nhận cộng đủ số trên phiếu)', type: 'number', width: 75, value: (d) => (daNhan(d) ? d.l.receivedQty ?? d.l.qty : null), footerValue: (ds) => ds.reduce((t, d) => t + (daNhan(d) ? d.l.receivedQty ?? d.l.qty : 0), 0) },
    { key: 'actual', header: 'Thực nhận', title: 'Số bên nhận đếm được (ghi chú); lệch thì lập phiếu chuyển bù', type: 'number', width: 75, value: (d) => (daNhan(d) ? d.l.actualQty ?? d.l.qty : null),
      render: (d) => { if (!daNhan(d)) return ''; const a = d.l.actualQty ?? d.l.qty; return <span className={a !== d.l.qty ? 'ck-over' : undefined}>{num(a)}</span>; } },
    { key: 'unitCost', header: 'Đơn giá', title: 'Đơn giá vốn đầu xuất (tháng chưa tính giá vốn thì trống)', type: 'money', width: 95, value: (d) => d.l.unitCost ?? null },
    { key: 'amount', header: 'Thành tiền', title: 'Giá trị vốn đầu xuất của dòng', type: 'money', width: 110, value: (d) => d.l.amount ?? null, footerValue: (ds) => ds.reduce((t, d) => t + (conHieuLuc(d) ? d.l.amount ?? 0 : 0), 0) },
    { key: 'outState', header: 'Đầu xuất', width: 120, value: (d) => dauXuat(d.doc)[0], render: (d) => { const [t2, c, tip] = dauXuat(d.doc); return <span className={`badge ${c}`} title={tip}>{t2}</span>; } },
    { key: 'inState', header: 'Đầu nhận', width: 130, value: (d) => dauNhan(d.doc)[0], render: (d) => { const [t2, c, tip] = dauNhan(d.doc); return <span className={`badge ${c}`} title={tip}>{t2}</span>; } },
    { key: 'receivedDate', header: 'Ngày nhận', type: 'date', width: 95, value: (d) => d.doc.receivedDate ?? '' },
    { key: 'lineNote', header: 'Ghi chú dòng', width: 150, value: (d) => d.l.note ?? '' },
  ];
  return (
    <>
      <PageHeader title="Phiếu chuyển kho" code="KHO01" helpKey="kho-phieu-chuyen-kho" />
      {mau2 && <NhapExcelWizard loai={nhapLoai('chuyen-kho-file-ke-toan')!} onClose={() => { setMau2(false); void q.refetch(); }} />}
      <div className="card">
        <ThanhDanhSach huongDan="kho-phieu-chuyen-kho" lamMoi={() => void q.refetch()} bang={nb}
          nhapThem={tt.create ? [{ key: 'mau-2', label: t('ketoan:action.import_report_file'), onClick: () => setMau2(true) }] : undefined}
          chiNhanh={{ value: f.branchCodes, onChange: (branchCodes) => set({ branchCodes }), kho: { value: f.warehouses, onChange: (warehouses) => set({ warehouses }) } }}
          ky={{ from: f.from, to: f.to, onChange: (from, to) => set({ from, to }) }}
          /* [2026-12-15 07:50 AM Võ Hoàng] PHASE-047 — S047-37: chip Trạng thái → Bộ lọc; Nhận đủ phiếu đã tích (nutRieng) + việc trên phiếu chọn → thanh Đã chọn (đóng góp) */
          them={tt.create ? { chinh: { key: 'moi', label: 'Phiếu chuyển kho', onClick: () => { save.reset(); setEditing(emptyDoc(f.branchCodes)); setFormKey((k) => k + 1); } }, luaChon: [] } : undefined}
          boLoc={bl.boLoc(<div className="field"><label>Trạng thái</label>
            <select className="select input" value={bl.nhap.trangThai} onChange={(e) => bl.dat('trangThai', e.target.value)}>
              <option value="">Tất cả ({all.length})</option>
              {TT.map(([k, ten, khop]) => <option key={k} value={k}>{ten} ({all.filter(khop).length})</option>)}
            </select></div>)}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={!mot} title={mot ? undefined : 'Chọn đúng một phiếu'} onClick={() => mot && void open(mot, motLive && tt.update)}>{motLive && tt.update ? 'Sửa' : 'Xem'}</button>
            {tt.receive && <button type="button" className="btn btn-sm" disabled={mot?.status !== 'shipped' && mot?.status !== 'receiving'} title="Duyệt nhận: cộng tồn bên nhận đủ số trên phiếu, thực nhận ghi chú — chọn một phiếu chờ nhận" onClick={() => mot && void openReceive(mot)}>Duyệt nhận</button>}
            {tt.receive && <button type="button" className="btn btn-sm" disabled={nhanLoat || !soTich}
              title={nhanLoat ? 'Đang nhận…' : !soTich ? 'Chưa chọn phiếu chờ nhận nào' : 'Thủ kho nhập: nhận đủ số lượng các phiếu chờ nhận đã tích (ngày nhận = hôm nay). Thực nhận lệch thì mở từng phiếu, bấm Duyệt nhận.'}
              onClick={() => void nhanDu()}>{nhanLoat ? 'Đang nhận…' : `Duyệt nhận${soTich ? ` ${soTich}` : ''} phiếu đã tích`}</button>}
            {tt.receive && <button type="button" className="btn btn-sm" disabled={act.isPending || (mot?.status !== 'received' && mot?.status !== 'receiving')} title="Huỷ lần nhận cuối (tồn bên nhận trả lại phần đó) — chọn một phiếu đã nhận / đang nhận" onClick={() => mot && void boNhan(mot)}>Bỏ nhận</button>}
            {tt.reject && <button type="button" className="btn btn-sm" disabled={act.isPending || mot?.status !== 'shipped'} title="Bên nhận không nhận: huỷ phần xuất, tồn bên chuyển được trả lại — chọn một phiếu chờ nhận" onClick={() => mot && void tuChoi(mot)}>Từ chối</button>}
            {tt.cancel && <button type="button" className="btn btn-sm" disabled={act.isPending || !motLive} style={{ color: '#d92d20' }} title="Huỷ cả phần xuất và phần nhập (đảo bút toán), giữ phiếu để tra cứu — chọn một phiếu" onClick={() => mot && void huy(mot)}>Huỷ phiếu</button>}
            <button type="button" className="btn btn-sm" disabled={!mot} title={mot ? 'Các bước của phiếu và việc làm được' : 'Chọn đúng một phiếu'} onClick={() => mot && setHanhTrinh(mot)}>Hành trình</button>
            <PrintButton small screen="KHO01" templates={TRADE_TEMPLATES.transfer!} label="In phiếu" title="In các phiếu đã chọn" getDocs={() => Promise.all(ch.daChon.map(async (r) => toPrintDoc(await ckApi.get(r.id))))} />
          </>}} />
        {bao && <div className="alert alert-ok" style={{ margin: '6px 0' }}>{bao}</div>}
        <ErrorBox error={q.error ? errorText(q.error) : act.error ? errorText(act.error) : null} />
        <div className="tabs" role="tablist">
          <button type="button" role="tab" className={`tab ${xem === 'dong' ? 'active' : ''}`} onClick={() => doiXem('dong')} title="Mỗi dòng hàng một hàng: lô, hạn dùng, số lượng, thực nhận, đơn giá, thành tiền">Theo dòng hàng</button>
          <button type="button" role="tab" className={`tab ${xem === 'phieu' ? 'active' : ''}`} onClick={() => doiXem('phieu')} title="Mỗi phiếu một hàng; tích chọn để duyệt nhận, huỷ, in">Theo phiếu</button>
        </div>
        {q.isLoading ? <Loading /> : xem === 'dong' ? (
          <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="kho01-dong-hang-v1" exportName={`chuyen-kho-chi-tiet-${f.from}-${f.to}`} exportTitle={`Chuyển kho chi tiết từ ${f.from.split('-').reverse().join('/')} đến ${f.to.split('-').reverse().join('/')}`}
            rows={dongs} rowKey={(d) => d.key} onRowClick={(d) => void open(d.doc)} rowClassName={(d) => dongChungTu(d.doc.status)}
            emptyText="Chưa có phiếu chuyển kho trong khoảng này" columns={colsDong} />
        ) : (
          <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="kho01-phieu-chuyen-v3" exportName={`phieu-chuyen-kho-${f.from}-${f.to}`}
            rows={rows} rowKey={(r) => r.id} onRowDoubleClick={(r) => void open(r)} rowClassName={(r) => dongChungTu(r.status)}
            emptyText="Chưa có phiếu chuyển kho trong khoảng này" columns={[ch.cot, ...cols]} />
        )}
      </div>
      {editing && (
        <PhieuChuyenKhoForm key={formKey} value={editing} saving={save.isPending || run.isPending} error={save.error ?? run.error} onAction={(fn) => { save.reset(); run.mutate(fn); }}
          onSave={(d, close) => save.mutate({ d, close })} onClose={() => { setEditing(null); save.reset(); tuDeNghi.current = null; setMoSua(false); }}
          onReceive={editing.id ? () => void openReceive(editing) : undefined} batDauSua={moSua} onMoPhieu={moPhieuKhac} quyen={tt} />
      )}
      {hanhTrinh && <HanhTrinhModal doc={hanhTrinh} onClose={() => setHanhTrinh(null)} onViec={(x) => {
        const r = hanhTrinh; setHanhTrinh(null);
        if (x.ma === 'nhan') void openReceive(r); else if (x.ma === 'bien_ban') void openBienBan(r); else if (x.ma === 'bo_nhan') void boNhan(r); else if (x.ma === 'huy') void huy(r);
        else if (x.ma === 'tinh_gia') void (async () => { if (await hoiXacNhan({ tieuDe: x.ten, noiDung: 'Tính lại giá vốn cả tháng của phiếu (mọi mặt hàng). Giá xuất của phiếu đổi theo, không sinh phiếu mới.', dongY: 'Tính lại' })) { await api.post('/api/v1/inventory/costing', { period: r.docDate.slice(0, 7) }); setBao(`Đã tính lại giá vốn tháng ${r.docDate.slice(5, 7)}/${r.docDate.slice(0, 4)}.`); void refresh(); } })();
      }} />}
      {bienBan && <BienBanModal doc={bienBan} saving={settle.isPending} error={settle.error} onOk={(b) => settle.mutate(b)} onClose={() => setBienBan(null)} />}
      {receiving && <NhanHangModal key={`${receiving.id}:${receiving.rev ?? ''}:${phieuDo?.baseRev ?? ''}`} doc={receiving} phieuDo={phieuDo} saving={receive.isPending} error={receive.error} onOk={(b) => receive.mutate(b)}
        onLuuDo={(pd) => void luuDoNhan(receiving, pd)} onClose={() => { setReceiving(null); setPhieuDo(undefined); }} />}
    </>
  );
}
