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
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { today } from '@/lib/format';
import { workBranch } from '@/lib/workBranch';
import { dongChungTu } from '@/lib/trangThai';
import { useThemTuDiaChi } from '@/lib/themNhanh';
import { useThaoTac } from '@/lib/manHinh';
import { PageHeader } from '@/components/PageHeader';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ThanhDanhSach } from '@/components/khung/ThanhDanhSach';
// [2026-12-15 07:50 AM Võ Hoàng] PHASE-047 — S047-37: khuôn MH11 §3g: chip Trạng thái → Bộ lọc; cột tích + Nhận đủ / Nhận hàng / Bỏ nhận / Từ chối / Huỷ / In → thanh "Đã chọn N" (đóng góp)
import { useBoLoc } from '@/components/khung/LocGon';
import { useChonDong } from '@/components/khung/ChonDong';
import { useNutBang } from '@/components/khung/HopThoaiChung';
import { ChucNangDong } from '@/components/khung/NutMenu';
import { hoiNhap, hoiXacNhan } from '@/components/khung/HopXacNhan';
import { ErrorBox, Loading, openNextInEdit } from '@/components/ui';
import { PrintButton } from '@/components/print';
import { TRADE_TEMPLATES } from '@/components/phieu-hang/printTemplates';
import { ckApi, statusClass, statusText, toPrintDoc, type CkDoc, type CkInput } from './api';
import { PhieuChuyenKhoForm } from './PhieuChuyenKhoForm';
import { NhanHangModal } from './NhanHangModal';
import './chuyen-kho.css';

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
  return r.short ? ['Nhận thiếu', 'badge-warn', r.receivedNote || ''] : ['Đã nhận', 'badge-ok', r.adjustments?.some((h) => h.kind === 'chenh_lech') ? 'Có biên bản chênh lệch' : ''];
}

export function ChuyenKhoPage() {
  const tt = useThaoTac('kho.chuyen-kho'); // [2026-11-13 05:30 PM kiennt] PHAN-QUYEN — bản thử: nút theo thao tác đã đăng ký của màn KHO01 (đóng góp)
  const qc = useQueryClient();
  const [f, setF] = useState({ from: monthStart(), to: today(), branchCodes: '', warehouses: '' });
  const set = (p: Partial<typeof f>) => setF((o) => ({ ...o, ...p }));
  const [trangThai, setTrangThai] = useState('');
  const [editing, setEditing] = useState<CkDoc | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [receiving, setReceiving] = useState<CkDoc | null>(null);
  // [2026-11-11 Nguyễn Văn Thủy] tích nhiều phiếu → Nhận đủ hàng loạt; nửa dưới hiện dòng hàng phiếu đang chọn (đóng góp)
  // [2026-12-15 07:50 AM Võ Hoàng] PHASE-047 — S047-37: ô tích dùng useChonDong (khai sau `rows`), Trạng thái là trường của ngăn Bộ lọc (đóng góp)
  const bl = useBoLoc({ trangThai }, (v) => setTrangThai(v.trangThai), { trangThai: '' });
  const [bao, setBao] = useState<string | null>(null);
  const [nhanLoat, setNhanLoat] = useState(false);
  const nb = useNutBang();
  // [2026-11-26 kiennt] NT-MH-019 — mở từ đề nghị chuyển hàng (MH19): ?tu-de-nghi=<id>&cn=<chi nhánh xuất> → phiếu mới điền sẵn;
  // phiếu đó duyệt xuất (trong lần mở này) thì đánh dấu đề nghị "Đã lên phiếu". Gọi thẳng API đề nghị, không import mã phân hệ Mua hàng (đóng góp)
  const [urlParams] = useSearchParams();
  const tuDeNghi = useRef<{ id: string; code: string; docId?: string } | null>(null);
  const daMo = useRef('');
  useEffect(() => {
    const id = urlParams.get('tu-de-nghi'); const cn = urlParams.get('cn') ?? '';
    if (!id || !tt.them || daMo.current === id) return;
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
  }, [urlParams, tt.them]); // eslint-disable-line react-hooks/exhaustive-deps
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
      if (!d.tachHangKhongXuatVat) return editing?.id ? ckApi.update(editing.id, d) : ckApi.create(d);
      const nhap = await (editing?.id ? ckApi.update(editing.id, { ...d, mode: 'draft' }) : ckApi.create({ ...d, mode: 'draft' }));
      const r = await ckApi.splitZ(nhap.id);
      if (d.mode === 'ship') { for (const x of [r.main, r.z]) if (x) await ckApi.ship(x.id, d.receiveNow); }
      setBao(r.main ? `Đã tách hàng không xuất VAT sang phiếu ${r.z.docNo}${d.mode === 'ship' ? ' — đã duyệt xuất cả hai phiếu' : ''}.` : `Phiếu đã thành phiếu chuyển kho Z ${r.z.docNo}.`);
      return ckApi.get((r.main ?? r.z).id);
    },
    onSuccess: (saved, { close }) => { after(saved); danhDauDeNghi(saved); if (close) setEditing(null); else { setEditing(saved); setFormKey((k) => k + 1); } },
  });
  const receive = useMutation({
    mutationFn: (b: Parameters<typeof ckApi.receive>[1]) => ckApi.receive(receiving!.id, b),
    onSuccess: (d) => {
      // [2026-12-10 kiennt] NT-KHO-014 — nhận thiếu → báo phiếu trả nháp vừa lập (đóng góp)
      const moi = (d.returns ?? []).filter((x) => !(receiving?.returns ?? []).some((y) => y.id === x.id));
      if (moi.length) setBao(`Phiếu ${d.docNo}: nhận thiếu — đã lập phiếu chuyển trả nháp ${moi.map((x) => x.docNo).join(', ')} (${d.toBranchCode} → ${d.fromBranchCode}). Mở phiếu trả để duyệt xuất.`);
      after(d); setReceiving(null); if (editing?.id === d.id) { setEditing(d); setFormKey((k) => k + 1); }
    },
  });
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
  useThemTuDiaChi(() => { if (!tt.them) return; setEditing(emptyDoc(f.branchCodes)); setFormKey((k) => k + 1); });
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
  const open = async (row: CkDoc, edit = false) => { if (edit) openNextInEdit(); setEditing(await ckApi.get(row.id)); setFormKey((k) => k + 1); };
  const openReceive = async (row: CkDoc) => { receive.reset(); setReceiving(await ckApi.get(row.id)); };
  const boNhan = async (r: CkDoc) => { if (await hoiXacNhan({ tieuDe: `Bỏ nhận ${r.docNo}`, noiDung: 'Tồn bên nhận sẽ trừ lại, phiếu về chờ nhận.', dongY: 'Bỏ nhận', nguyHiem: true })) act.mutate({ kind: 'unreceive', id: r.id }); };
  const tuChoi = async (r: CkDoc) => { const l = await hoiNhap({ tieuDe: `Từ chối nhận ${r.docNo}`, noiDung: 'Huỷ phần xuất, tồn bên chuyển được trả lại.', nhan: 'Lý do', toiThieu: 1, dongY: 'Từ chối', nguyHiem: true }); if (l !== null) act.mutate({ kind: 'reject', id: r.id, reason: l }); };
  const huy = async (r: CkDoc) => { const l = await hoiNhap({ tieuDe: `Huỷ phiếu chuyển kho ${r.docNo}`, noiDung: 'Tồn hai bên trả lại như trước khi chuyển (đảo bút toán), phiếu giữ để tra cứu.', nhan: 'Lý do huỷ', dongY: 'Huỷ phiếu', nguyHiem: true }); if (l !== null) act.mutate({ kind: 'cancel', id: r.id, reason: l }); };

  const all = q.data ?? [];
  const TT: [string, string, (r: CkDoc) => boolean][] = [
    ['draft', 'Nháp', (r) => r.status === 'draft'], ['pending', 'Đã xuất, chờ nhận', (r) => r.status === 'shipped'], ['received', 'Đã nhận', (r) => r.status === 'received'],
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
    { key: 'totalReceived', header: 'Số lượng nhận', title: 'Tổng số thủ kho nhập xác nhận; trống = chưa nhận', type: 'number', width: 90, sum: true, value: (r) => (r.status === 'received' ? r.totalReceived : null) },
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
      if (tt.nhan && r.status === 'shipped') muc.push(<button key="nhan" type="button" className="ct-dong-muc" title="Thủ kho nhập xác nhận đã nhận hàng (nhận đủ hoặc ghi số thực nhận)" onClick={() => void openReceive(r)}>Nhận hàng</button>);
      if (tt.nhan && r.status === 'received') muc.push(<button key="bo" type="button" className="ct-dong-muc" disabled={act.isPending} title="Huỷ phần nhập (tồn bên nhận trả lại), phiếu về chờ nhận" onClick={() => void boNhan(r)}>Bỏ nhận</button>);
      if (tt.huy && r.status === 'shipped') muc.push(<button key="tc" type="button" className="ct-dong-muc" disabled={act.isPending} title="Bên nhận không nhận: huỷ phần xuất, tồn bên chuyển được trả lại" onClick={() => void tuChoi(r)}>Từ chối</button>);
      if (tt.huy && live) muc.push(<button key="huy" type="button" className="ct-dong-muc" disabled={act.isPending} title="Huỷ cả phần xuất và phần nhập (đảo bút toán), giữ phiếu để tra cứu" onClick={() => void huy(r)}>Huỷ phiếu</button>);
      muc.push(<PrintButton key="in" small screen="KHO01" templates={TRADE_TEMPLATES.transfer!} title="In phiếu" getDocs={async () => [toPrintDoc(await ckApi.get(r.id))]} />);
      return <ChucNangDong chinh={live && tt.sua ? 'Sửa' : 'Xem'} onChinh={() => void open(r, live && tt.sua)} phu={<>{muc}</>} />;
    } },
  ];
  return (
    <>
      <PageHeader title="Phiếu chuyển kho" code="KHO01" helpKey="kho-phieu-chuyen-kho" />
      <div className="card">
        <ThanhDanhSach huongDan="kho-phieu-chuyen-kho" lamMoi={() => void q.refetch()} bang={nb}
          chiNhanh={{ value: f.branchCodes, onChange: (branchCodes) => set({ branchCodes }), kho: { value: f.warehouses, onChange: (warehouses) => set({ warehouses }) } }}
          ky={{ from: f.from, to: f.to, onChange: (from, to) => set({ from, to }) }}
          /* [2026-12-15 07:50 AM Võ Hoàng] PHASE-047 — S047-37: chip Trạng thái → Bộ lọc; Nhận đủ phiếu đã tích (nutRieng) + việc trên phiếu chọn → thanh Đã chọn (đóng góp) */
          them={tt.them ? { chinh: { key: 'moi', label: 'Phiếu chuyển kho', onClick: () => { save.reset(); setEditing(emptyDoc(f.branchCodes)); setFormKey((k) => k + 1); } }, luaChon: [] } : undefined}
          boLoc={bl.boLoc(<div className="field"><label>Trạng thái</label>
            <select className="select input" value={bl.nhap.trangThai} onChange={(e) => bl.dat('trangThai', e.target.value)}>
              <option value="">Tất cả ({all.length})</option>
              {TT.map(([k, ten, khop]) => <option key={k} value={k}>{ten} ({all.filter(khop).length})</option>)}
            </select></div>)}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={!mot} title={mot ? undefined : 'Chọn đúng một phiếu'} onClick={() => mot && void open(mot, motLive && tt.sua)}>{motLive && tt.sua ? 'Sửa' : 'Xem'}</button>
            {tt.nhan && <button type="button" className="btn btn-sm" disabled={mot?.status !== 'shipped'} title="Thủ kho nhập xác nhận đã nhận hàng (nhận đủ hoặc ghi số thực nhận) — chọn một phiếu chờ nhận" onClick={() => mot && void openReceive(mot)}>Nhận hàng</button>}
            {tt.nhan && <button type="button" className="btn btn-sm" disabled={nhanLoat || !soTich}
              title={nhanLoat ? 'Đang nhận…' : !soTich ? 'Chưa chọn phiếu chờ nhận nào' : 'Thủ kho nhập: nhận đủ số lượng các phiếu chờ nhận đã tích (ngày nhận = hôm nay). Nhận thiếu thì mở từng phiếu, bấm Nhận hàng.'}
              onClick={() => void nhanDu()}>{nhanLoat ? 'Đang nhận…' : `Nhận đủ${soTich ? ` ${soTich}` : ''} phiếu đã tích`}</button>}
            {tt.nhan && <button type="button" className="btn btn-sm" disabled={act.isPending || mot?.status !== 'received'} title="Huỷ phần nhập (tồn bên nhận trả lại), phiếu về chờ nhận — chọn một phiếu đã nhận" onClick={() => mot && void boNhan(mot)}>Bỏ nhận</button>}
            {tt.huy && <button type="button" className="btn btn-sm" disabled={act.isPending || mot?.status !== 'shipped'} title="Bên nhận không nhận: huỷ phần xuất, tồn bên chuyển được trả lại — chọn một phiếu chờ nhận" onClick={() => mot && void tuChoi(mot)}>Từ chối</button>}
            {tt.huy && <button type="button" className="btn btn-sm" disabled={act.isPending || !motLive} style={{ color: '#d92d20' }} title="Huỷ cả phần xuất và phần nhập (đảo bút toán), giữ phiếu để tra cứu — chọn một phiếu" onClick={() => mot && void huy(mot)}>Huỷ phiếu</button>}
            <PrintButton small screen="KHO01" templates={TRADE_TEMPLATES.transfer!} label="In phiếu" title="In các phiếu đã chọn" getDocs={() => Promise.all(ch.daChon.map(async (r) => toPrintDoc(await ckApi.get(r.id))))} />
          </>}} />
        {bao && <div className="alert alert-ok" style={{ margin: '6px 0' }}>{bao}</div>}
        <ErrorBox error={q.error ? errorText(q.error) : act.error ? errorText(act.error) : null} />
        {q.isLoading ? <Loading /> : (
          <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="kho01-phieu-chuyen-v3" exportName={`phieu-chuyen-kho-${f.from}-${f.to}`}
            rows={rows} rowKey={(r) => r.id} onRowDoubleClick={(r) => void open(r)} rowClassName={(r) => dongChungTu(r.status)}
            emptyText="Chưa có phiếu chuyển kho trong khoảng này" columns={[ch.cot, ...cols]} />
        )}
      </div>
      {editing && (
        <PhieuChuyenKhoForm key={formKey} value={editing} saving={save.isPending || run.isPending} error={save.error ?? run.error} onAction={(fn) => { save.reset(); run.mutate(fn); }}
          onSave={(d, close) => save.mutate({ d, close })} onClose={() => { setEditing(null); save.reset(); tuDeNghi.current = null; setMoSua(false); }}
          onReceive={editing.id ? () => void openReceive(editing) : undefined} batDauSua={moSua} onMoPhieu={moPhieuKhac} />
      )}
      {receiving && <NhanHangModal doc={receiving} saving={receive.isPending} error={receive.error} onOk={(b) => receive.mutate(b)} onClose={() => setReceiving(null)} />}
    </>
  );
}
