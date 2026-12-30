// [2026-12-07 Nguyễn Văn Thủy] PHIẾU NHẬP KHO (KHO08) / PHIẾU XUẤT KHO (KHO09) — một màn, hai hướng (docs/nghiep-vu/44) (đóng góp)
/**
 * Danh sách MỌI phiếu nhập / xuất kho: lập thẳng ở Kho và sinh từ mua hàng, bán hàng, chuyển kho, kiểm kê, xuất điều chỉnh…
 * Dòng hàng đọc từ sổ kho (một nguồn) — chứng từ cha chỉ tham chiếu. Bấm một phiếu: dòng, lô, chứng từ nguồn, truy vết lô, hành trình HT18.
 * Lập: Phiếu nhập kho khác / Phiếu xuất kho khác ngay tại Kho (lý do = danh mục Mục đích nhập xuất) — một form hai hướng; dòng có
 *   mã hàng (định danh mặt hàng lõi gắn), chi nhánh, phân kho từng dòng, lô. Nhập mua chưa có chứng từ → nút Lập chứng từ mua (nhập trước, mua sau).
 * API: /api/v1/kho/phieu, /api/v1/kho/phieu/chi-tiet, /api/v1/kho/truy-vet, /api/v1/kho/phieu-nhap, /api/v1/kho/phieu-xuat.
 */
// [2026-12-08 kiennt] NT-KHO-009 — giao diện khung chung như mua hàng: thanh nút một hàng (ThanhDanhSach), chip Trạng thái, bảng gọn có cột Chức năng;
//   chi tiết phiếu thành hộp xem toàn màn (Thông tin phiếu · Hàng hoá · Hành trình); form lập theo khung phiếu, bảng dòng BangDong; huỷ hỏi lý do bằng hoiNhap (đóng góp)
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { GiaVonUocTinh } from '@/components/GiaVonUocTinh';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { duongDanChungTu } from '../moChungTu';
import { api, errorText, newIdempotencyKey } from '@/lib/api';
import { today } from '@/lib/format';
import { workBranch } from '@/lib/workBranch';
import { useQuyenMan } from '@/lib/auth';
import { dongChungTu } from '@/lib/trangThai';
import { PageHeader } from '@/components/PageHeader';
import { BranchPicker } from '@/components/filters';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ErrorBox, Loading, NumInput } from '@/components/ui';
import { ChonKho } from '@/components/phieu-hang/ChonKho';
import { AccountPicker, ItemPicker, ListPicker, PartnerPicker } from '@/components/pickers';
import { HanhTrinhChungTu } from '@/features/documents/HanhTrinhChungTu';
import { ChiTiet as ChiTietChungTu } from '@/features/documents/SoChungTuPage';
import { NgayInput } from '@/components/NgayInput';
import { ThanhDanhSach } from '@/components/khung/ThanhDanhSach';
// [2026-12-15 08:02 AM Võ Hoàng] PHASE-047 — S047-37: khuôn MH11 §3g: chip Trạng thái → Bộ lọc; cột tích + Xem phiếu → thanh "Đã chọn N" (đóng góp)
import { useBoLoc } from '@/components/khung/LocGon';
import { useChonDong } from '@/components/khung/ChonDong';
import { HopThoaiChung, useNutBang } from '@/components/khung/HopThoaiChung';
import { KhungThongTin, NhomThongTin, PhanPhieu, ThanhBang } from '@/components/khung/DauPhieu';
import { BangDong } from '@/components/khung/BangDong';
import { ChucNangDong } from '@/components/khung/NutMenu';
import { hoiNhap, hoiXacNhan, thongBao } from '@/components/khung/HopXacNhan';
import { KhungXemNhanh, useCaoBangKeo } from '@/components/BangXemNhanh';
import { BangNho } from '@/components/khung';

type Huong = 'nhap' | 'xuat';
/** Màn chủ theo hướng phiếu (VFER-G4). */
const MAN_HUONG: Record<Huong, string> = { nhap: 'kho.cn-phieu-nhap', xuat: 'kho.cn-phieu-xuat' };
interface Parent { ref: string; type: string; no: string; title: string }
interface Phieu { ref: string; docKey: string; docNo: string; docDate: string; branchCode: string; partner: string; total: number; status: string; lines: number; source: string; reason: string; purposeCode: string | null; direct: boolean; parents: Parent[]; unpriced: number; parentNo: string;
  /** DIEUCHINH: phiếu này điều chỉnh cho phiếu số …; phiếu điều chỉnh của phiếu này (posted = đã ghi sổ). */ adjustOfNo?: string | null; adjustedBy?: { docNo: string; posted: boolean } | null;
  /** NT-KHO-016: chứng từ nghiệp vụ kiêm phiếu nhập (0227) — chỉ xem, mở chứng từ gốc. */ kiem?: boolean }
interface Lot { lotNo: string; expDate: string | null; qty: number }
interface Dong { movementId: string; lineNo: number; sku: string; itemId: string | null; branch: string; name: string; unit: string; warehouse: string; qty: number; amount: number | null; lots: Lot[] }
interface DieuChinhKho { docKey: string; docNo: string; rootKey: string; rootDocNo: string; reason: string }
interface DongLsKho { docKey: string; ref: string; docNo: string; docDate: string; trangThai: 'draft' | 'posted' | 'adjusting' | 'adjusted' | 'cancelled'; total: number; createdBy: string; at: string | null; truoc: { docKey: string; docNo: string } | null; reason: string; sau: { docKey: string; docNo: string; posted: boolean } | null; goc: boolean }
interface TonAm { sku: string; name: string; warehouseCode: string; truoc: number; thayDoi: number; sau: number }
interface ChiTiet extends Omit<Phieu, 'lines' | 'reason' | 'purposeCode' | 'direct' | 'unpriced' | 'parentNo' | 'kiem'> {
  type: string; lines: Dong[];
  /** BL-13: trường máy chủ đã che vì thiếu quyền xem giá (giá, thành tiền, tổng tiền là null) — bỏ hẳn cột tiền. */
  masked?: string[];
  /** NT-KHO-010 — phiếu lập ở Kho: người lập, trạng thái sổ, nội dung đã lưu (form sửa khi chờ duyệt). */
  createdBy?: string; eventStatus?: string; adjustOf?: DieuChinhKho | null;
  noiDung?: { purposeCode: string; partnerCode: string; receiver: string; counterAccount: string; description: string; warehouseCode: string; parentRef?: string;
    lines: { lineKey: string; sku: string; name: string; unit: string; qty: number; price: number | null; warehouseCode: string; lotNo: string; expDate: string }[] };
}
interface TruyVet { lotNo: string; expDate: string | null; sku: string; qty: number; traceable: boolean; note?: string; purchaseName?: string; moves: { date: string; kind: string; branch: string; warehouse: string; qty: number; docNo: string; ref: string }[] }
interface LyDo { code: string; name: string; account: string | null; doiTuong: string | null; loaiDoiTuong: 'supplier' | 'customer' | null }

// Phiếu kho chỉ có ba trạng thái (sinh từ sổ kho, docs/nghiep-vu/44): chờ ghi sổ · đã ghi sổ · đã huỷ.
// [2026-12-08 kiennt] NT-KHO-010 — phiếu lập ở Kho đang chờ = "Chờ duyệt" (Duyệt mới ghi sổ); phiếu sinh từ chứng từ khác giữ "Chờ ghi sổ" (đóng góp)
// [2026-12-14 11:55 PM Nguyễn Văn Thủy] CHUNG-TU — chữ như Mua / Quỹ: Nháp · Ghi sổ · Bỏ ghi sổ · Xoá (đóng góp)
// [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — không bỏ ghi sổ: phiếu đã ghi sổ sửa bằng Lập điều chỉnh (số mới), huỷ = đảo; phiếu bị điều chỉnh "Đã được điều chỉnh" (đóng góp)
const nhanTT = (r: { status: string; direct?: boolean; adjustedBy?: { posted: boolean } | null }): [string, string] => (r.direct && r.status === 'pending' ? ['Nháp', 'badge-warn']
  : r.status === 'cancelled' && r.adjustedBy?.posted ? ['Đã được điều chỉnh', 'badge-warn'] : r.status === 'done' && r.adjustedBy && !r.adjustedBy.posted ? ['Đang điều chỉnh', 'badge-warn'] : STATUS[r.status] ?? [r.status, '']);
const TEN_DC: Record<DongLsKho['trangThai'], [string, string]> = { draft: ['Nháp', 'badge-warn'], posted: ['Đã ghi sổ', 'badge-ok'], adjusting: ['Đang điều chỉnh', 'badge-warn'], adjusted: ['Đã được điều chỉnh', 'badge-warn'], cancelled: ['Đã huỷ', 'badge-muted'] };
/** Hỏi khi ghi sổ / huỷ làm tồn âm (chỉ cảnh báo). true = đi tiếp. */
async function hoiTonAm(docKey: string, viec: 'duyet' | 'huy', ten: string): Promise<boolean> {
  let am: TonAm[] = [];
  try { am = await api.get<TonAm[]>('/api/v1/kho/phieu/ton-am', { docKey, viec }); } catch { return true; } // nuot-loi: không lấy được cảnh báo thì không chặn thao tác
  if (!am.length) return true;
  return hoiXacNhan({ tieuDe: `${ten} sẽ làm tồn kho âm`, dongY: 'Vẫn tiếp tục', nguyHiem: true,
    noiDung: <><p>Các mã sau âm tồn sau khi {viec === 'huy' ? 'huỷ (đảo) phiếu' : 'ghi sổ (gồm đảo phiếu trước nếu là phiếu điều chỉnh)'}:</p>
      <ul>{am.map((x) => <li key={`${x.sku}|${x.warehouseCode}`}><span className="mono">{x.sku}</span> {x.name} — kho {x.warehouseCode || '(chung)'}: tồn {n0(x.truoc)} → <b className="text-bad">{n0(x.sau)}</b></li>)}</ul></> });
}
const STATUS: Record<string, [string, string]> = { done: ['Đã ghi sổ', 'badge-ok'], pending: ['Chờ ghi sổ', 'badge-warn'], cancelled: ['Đã huỷ', 'badge-muted'], approved: ['Đã duyệt', 'badge-info'], draft: ['Nháp', 'badge-muted'] };
const KIND: Record<string, string> = {
  purchase: 'Nhập mua', purchase_return: 'Xuất trả NCC', sale: 'Xuất bán', sale_return: 'Nhập hàng bán trả lại', transfer_out: 'Xuất chuyển kho',
  transfer_in: 'Nhập chuyển kho', adjust_in: 'Nhập khác', adjust_out: 'Xuất khác',
};
const n0 = (n: number | null | undefined) => (n === null || n === undefined ? '' : n.toLocaleString('vi-VN', { maximumFractionDigits: 4 }));
const vi = (d?: string | null) => (d ? d.split('-').reverse().join('/') : '');
const monthStart = () => `${today().slice(0, 8)}01`;
const loLine = (l: Dong) => l.lots.map((x) => `${x.lotNo || 'không số'}${x.expDate ? ` (HSD ${vi(x.expDate)})` : ''}: ${n0(x.qty)}`).join('; ');

export function PhieuKhoPage({ huong }: { huong: Huong }) {
  const nhap = huong === 'nhap';
  const nav = useNavigate();
  const qc = useQueryClient();
  const qm = useQuyenMan(MAN_HUONG[huong]); // [2026-12-29 06:51 PM Nguyễn Văn Thủy] VFER-G4 — nút theo khai báo màn KHO08 / KHO09 (đóng góp)
  const coLap = qm.co('create');
  const [f, setF] = useState({ from: monthStart(), to: today(), branchCodes: '' });
  const [tt, setTt] = useState('');
  const [sel, setSel] = useState<Phieu | null>(null);
  // [2026-12-09 11:00 AM Nguyễn Văn Thủy] KHO — như MH22: bấm một lần xem nhanh dòng phiếu ở khung dưới, bấm hai lần mở; kéo thanh đổi chiều cao bảng (đóng góp)
  const [xem, setXem] = useState<Phieu | null>(null);
  const xemNhanh = useCaoBangKeo(`kho-phieu-${huong}`);
  const [lap, setLap] = useState(false);
  const [xemCt, setXemCt] = useState<string | null>(null);
  /** Mở chứng từ nguồn: thẳng form gốc của phân hệ; loại chưa có màn mở theo đường dẫn → hộp xem của Sổ chứng từ. */
  const moCt = (ref: string) => { const u = duongDanChungTu(ref); if (u) nav(u); else setXemCt(ref); };
  // [2026-12-16 04:00 PM kiennt] NT-KHO-016 — dòng kiêm phiếu nhập (mua hàng, chuyển kho…): Xem / bấm đúp mở thẳng chứng từ gốc, không mở form phiếu kho (đóng góp)
  const moPhieu = (r: Phieu) => { const g = r.kiem ? r.parents[0] : undefined; if (g) moCt(g.ref); else setSel(r); };
  const nb = useNutBang();
  const params = { huong, from: f.from, to: f.to, ...(f.branchCodes && f.branchCodes !== '-' ? { branchCodes: f.branchCodes } : {}) };
  // [2026-12-24 07:20 AM Nguyễn Văn Thủy] BL-13 — thủ kho (thiếu quyền xem giá): máy chủ che Giá trị / Định giá, trả meta.masked → bỏ hẳn hai cột, không hiện 0 (đóng góp)
  const q = useQuery({ queryKey: ['kho-phieu', params], queryFn: () => api.getPage<Phieu[]>('/api/v1/kho/phieu', params) });
  const all = q.data?.data ?? [];
  const anGia = ((q.data?.meta?.masked as string[] | undefined) ?? []).length > 0;
  const rows = tt ? all.filter((r) => r.status === tt) : all;
  // [2026-12-08 kiennt] NT-KHO-009 — ?mo=<doc_ref>: mở thẳng phiếu (từ chứng từ nguồn / hành trình ở màn khác); ngoài kỳ đang xem → hộp xem Sổ chứng từ (đóng góp)
  const [sp] = useSearchParams();
  const daMo = useRef('');
  useEffect(() => {
    const ref = sp.get('mo');
    if (!ref || !q.data || daMo.current === ref) return;
    daMo.current = ref;
    const p = q.data.data.find((r) => r.ref === ref);
    if (p) setSel(p); else setXemCt(ref);
  }, [sp, q.data]);
  const dem = (s: string) => all.filter((r) => r.status === s).length;
  // [2026-12-15 08:02 AM Võ Hoàng] PHASE-047 — S047-37: Trạng thái trong ngăn Bộ lọc; ô tích chọn dòng (đóng góp)
  const bl = useBoLoc({ tt }, (v) => setTt(v.tt), { tt: '' });
  const ch = useChonDong(rows, (r) => r.ref);
  const title = nhap ? 'Phiếu nhập kho' : 'Phiếu xuất kho';
  const cols: Column<Phieu>[] = ([
    { key: 'docDate', header: 'Ngày hạch toán', type: 'date', width: 100 },
    { key: 'docNo', header: 'Số chứng từ', type: 'code', width: 130 },
    { key: 'reason', header: nhap ? 'Lý do nhập' : 'Lý do xuất', title: 'Theo chứng từ nguồn, hoặc Mục đích nhập xuất khi lập ở Kho', width: 210 },
    { key: 'parent', header: 'Chứng từ nguồn', title: 'Chứng từ sinh ra phiếu (bấm để mở); trống = lập ở Kho', width: 170, value: (r) => r.parents.map((p) => p.no || p.title).join(', '), render: (r) => <LinkNguon parents={r.parents} onOpen={moCt} trong="" /> },
    { key: 'branchCode', header: 'Chi nhánh', type: 'code', width: 100 },
    { key: 'partner', header: 'Đối tượng', width: 180, hidden: true },
    { key: 'lines', header: 'Số dòng', type: 'number', width: 70 },
    // Dòng Cộng không tính phiếu đã huỷ.
    { key: 'total', header: 'Giá trị', title: 'Giá trị hàng theo sổ kho', type: 'money', width: 120, footerValue: (rs) => rs.reduce((t, r) => t + (r.status === 'cancelled' ? 0 : Number(r.total) || 0), 0) },
    { key: 'unpriced', header: 'Định giá', title: 'Dòng chưa có giá trị: chờ Tính giá vốn định giá theo bình quân', width: 120,
      value: (r) => (r.unpriced ? `Chưa định giá ${r.unpriced} dòng` : ''), render: (r) => (r.unpriced ? <span className="text-warn">Chưa định giá ({r.unpriced})</span> : null) },
    { key: 'status', header: 'Trạng thái', width: 130, value: (r) => nhanTT(r)[0], render: (r) => <span className={`badge ${nhanTT(r)[1]}`} title={r.adjustedBy ? `Phiếu điều chỉnh: ${r.adjustedBy.docNo}` : r.adjustOfNo ? `Điều chỉnh cho phiếu ${r.adjustOfNo}` : undefined}>{nhanTT(r)[0]}</span> },
    { key: 'adjustOfNo', header: 'Điều chỉnh cho', title: 'Phiếu này là phiếu điều chỉnh của phiếu số…', width: 120, hidden: true, value: (r) => r.adjustOfNo ?? '' },
    { key: 'action', header: 'Chức năng', width: 80, ghim: 'phai', noFilter: true, noSort: true, noExport: true, value: () => '', render: (r) => <ChucNangDong chinh="Xem" onChinh={() => moPhieu(r)} /> },
  ] as Column<Phieu>[]).filter((c) => !anGia || (c.key !== 'total' && c.key !== 'unpriced'));
  const lapKhac = { key: 'khac', label: nhap ? 'Phiếu nhập kho khác' : 'Phiếu xuất kho khác', onClick: () => setLap(true) };
  const luaChon = nhap
    ? [{ key: 'mua', label: 'Mua hàng nhập kho', onClick: () => nav('/mua-hang/tong-hop?moi=receipt') }, { key: 'ck', label: 'Nhận hàng chuyển kho', onClick: () => nav('/kho/chuyen-kho') }, { key: 'kk', label: 'Thừa kiểm kê', onClick: () => nav('/kho/kiem-ke') }]
    : [{ key: 'gia', label: 'Xuất kho có giá (bán nội bộ, BH06)', onClick: () => nav('/app/xuat-dieu-chinh') }, { key: 'ck', label: 'Xuất chuyển kho', onClick: () => nav('/kho/chuyen-kho') }, { key: 'tra', label: 'Trả hàng nhà cung cấp', onClick: () => nav('/mua-hang/tong-hop?moi=return') }, { key: 'kk', label: 'Thiếu kiểm kê', onClick: () => nav('/kho/kiem-ke') }];
  return (
    <>
      <PageHeader title={title} code={nhap ? 'KHO08' : 'KHO09'} helpKey={nhap ? 'phieu-nhap-kho' : 'phieu-xuat-kho'} />
      <div className="card">
        <ThanhDanhSach huongDan={nhap ? 'phieu-nhap-kho' : 'phieu-xuat-kho'} lamMoi={() => void q.refetch()} bang={nb}
          chiNhanh={{ value: f.branchCodes, onChange: (branchCodes) => setF((o) => ({ ...o, branchCodes })) }}
          ky={{ from: f.from, to: f.to, onChange: (from, to) => setF((o) => ({ ...o, from, to })) }}
          // [2026-12-15 08:02 AM Võ Hoàng] PHASE-047 — S047-37: chip Trạng thái → Bộ lọc; Xem phiếu chọn → thanh Đã chọn (đóng góp)
          boLoc={bl.boLoc(<div className="field"><label>Trạng thái</label>
            <select className="select input" value={bl.nhap.tt} onChange={(e) => bl.dat('tt', e.target.value)}>
              <option value="">Tất cả ({all.length})</option>
              <option value="pending">Nháp ({dem('pending')})</option>
              <option value="done">Đã ghi sổ ({dem('done')})</option>
              <option value="cancelled">Đã huỷ ({dem('cancelled')})</option>
            </select></div>)}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac:
            <button type="button" className="btn btn-sm" disabled={ch.so !== 1} title={ch.so === 1 ? undefined : 'Chọn đúng một phiếu'} onClick={() => { const r = ch.daChon[0]; if (r) moPhieu(r); }}>Xem</button> }}
          // [2026-12-11 Nguyễn Văn Thủy] HOADONZ — tạm bỏ lập phiếu nhập kho riêng (KHO08): hàng nhập đi qua Nhập mua; nút Thêm mở Mua hàng nhập kho (đóng góp)
          them={{ chinh: nhap ? luaChon[0] : coLap ? lapKhac : undefined, luaChon: coLap && !nhap ? [lapKhac, ...luaChon] : luaChon }} />
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading /> : (<>
          <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey={`kho-phieu-${huong}-v2`} exportName={`${nhap ? 'phieu-nhap' : 'phieu-xuat'}-${f.from}-${f.to}`}
            rows={rows} rowKey={(r) => r.ref} onRowClick={setXem} onRowDoubleClick={moPhieu} rowClassName={(r) => dongChungTu(r.status)} maxHeight={xemNhanh.maxHeight}
            emptyText={`Chưa có ${title.toLowerCase()} trong khoảng này`} columns={[ch.cot, ...cols]} />
          {xemNhanh.vach}
          <XemNhanhPhieuKho phieu={xem && rows.some((r) => r.ref === xem.ref) ? xem : null} anGia={anGia} />
        </>)}
      </div>
      {sel && <PhieuKhoForm key={sel.ref} huong={huong} phieu={sel} anGia={anGia} onClose={() => setSel(null)} onSaved={() => { setSel(null); void qc.invalidateQueries({ queryKey: ['kho-phieu'] }); }} />}
      {xemCt && <ChiTietChungTu key={xemCt} docRef={xemCt} onClose={() => setXemCt(null)} onOpen={setXemCt} />}
      {lap && <PhieuKhoForm huong={huong} anGia={anGia} onClose={() => setLap(false)} onSaved={() => { setLap(false); void qc.invalidateQueries({ queryKey: ['kho-phieu'] }); }} />}
    </>
  );
}

// [2026-12-08 kiennt] NT-KHO-009 — tên đối tượng (nhà cung cấp / khách hàng) cạnh mã; dùng chung bộ nhớ đệm với ô chọn đối tượng (đóng góp)
function useTenDoiTuong(code: string | null | undefined): string {
  const q = useQuery({ queryKey: ['partners', 'picker-name', code], enabled: Boolean(code), staleTime: 5 * 60_000,
    queryFn: () => api.get<{ code: string; name: string }[]>('/api/v1/partners', { search: code ?? '', pageSize: 5 }) });
  return q.data?.find((x) => x.code === code)?.name ?? '';
}

// [2026-12-08 kiennt] NT-KHO-009 — Chứng từ nguồn bấm được: mỗi chứng từ cha là một liên kết mở hộp xem chứng từ (Sổ chứng từ) (đóng góp)
function LinkNguon({ parents, onOpen, trong = 'Lập ở Kho' }: { parents: Parent[]; onOpen: (ref: string) => void; trong?: string }) {
  if (!parents.length) return <span className="muted">{trong}</span>;
  return <>{parents.map((p, i) => (
    <Fragment key={p.ref}>{i > 0 && ', '}
      <a href="#" className="link-nguon" title="Mở xem chứng từ" onClick={(e) => { e.preventDefault(); e.stopPropagation(); onOpen(p.ref); }}>{`${p.title} ${p.no}`.trim()}</a>
    </Fragment>))}</>;
}

function TruyVetLo({ dong, onClose }: { dong: Dong; onClose: () => void }) {
  const q = useQuery({ queryKey: ['kho-truy-vet', dong.movementId], queryFn: () => api.get<TruyVet[]>('/api/v1/kho/truy-vet', { movementId: dong.movementId }) });
  type Mv = TruyVet['moves'][number];
  return (
    <HopThoaiChung title={`Truy vết ${dong.sku} — ${dong.name}`} onClose={onClose} chanPhai={<button className="btn" onClick={onClose}>Đóng</button>}>
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {q.isLoading ? <Loading /> : (q.data ?? []).map((l) => (
        <div key={`${l.lotNo}-${l.expDate}`} style={{ marginBottom: 12 }}>
          <div style={{ marginBottom: 4 }}><b>Lô {l.lotNo || 'không số'}</b>{l.expDate ? ` · HSD ${vi(l.expDate)}` : ''} · dòng này {n0(l.qty)}{l.purchaseName ? ` · tên lúc mua: ${l.purchaseName}` : ''}</div>
          {!l.traceable ? <div className="muted">{l.note}</div> : (
            <BangDong<Mv> rows={l.moves} rowKey={(_, i) => String(i)} cot={[
              { key: 'date', ten: 'Ngày', o: (m) => vi(m.date) },
              { key: 'kind', ten: 'Nghiệp vụ', o: (m) => KIND[m.kind] ?? m.kind },
              { key: 'branch', ten: 'Chi nhánh', oClass: () => 'mono', o: (m) => m.branch },
              { key: 'wh', ten: 'Phân kho', oClass: () => 'mono', o: (m) => m.warehouse },
              { key: 'qty', ten: 'Số lượng', so: true, title: 'Dương = vào kho, âm = ra kho', o: (m) => n0(m.qty) },
              { key: 'doc', ten: 'Số chứng từ', oClass: () => 'mono', o: (m) => m.docNo },
            ]} />
          )}
        </div>
      ))}
    </HopThoaiChung>
  );
}

// [2026-12-07 Nguyễn Văn Thủy] KHO08 / KHO09 — một form lập phiếu nhập kho khác / phiếu xuất kho khác: dòng có mã hàng, chi nhánh (của phiếu),
//   phân kho TỪNG DÒNG (trống = kho đầu phiếu), lô; lý do theo danh mục Mục đích nhập xuất; lý do nhập trước / xuất trước bắt buộc đối tượng (đóng góp)
interface DongPhieu { lineKey: string; sku: string; name: string; unit: string; qty: number; price: number; warehouseCode: string; lotNo: string; expDate: string }
const dongMoi = (): DongPhieu => ({ lineKey: newIdempotencyKey().slice(0, 12), sku: '', name: '', unit: '', qty: 1, price: 0, warehouseCode: '', lotNo: '', expDate: '' });

interface GoiYTk { counter: { code: string; name: string; source: string }; lines: { sku: string; debit: string; credit: string; debitName: string; creditName: string}[]; errors: string[] }

// [2026-12-08 kiennt] NT-KHO-009 — MỘT mẫu cho lập và xem phiếu nhập / xuất kho (người dùng: màn tạo, sửa, xem cùng một template):
//   cùng hộp toàn màn, cùng các ô đầu phiếu, cùng bảng dòng; `phieu` có giá trị = chế độ xem (ô khoá, dòng đọc từ sổ kho,
//   thêm Truy vết lô, Hành trình chứng từ, Huỷ phiếu / Lập chứng từ mua) (đóng góp)
// [2026-12-08 kiennt] NT-KHO-010 — phiếu lập ở Kho: Ghi = chờ duyệt; chờ duyệt thì Sửa (cùng form, cùng khoá phiếu) / Huỷ / Duyệt
//   (chỉ người được cấp quyền kho:adjustment-approve; chủ sở hữu toàn quyền); đã ghi sổ thì Bỏ duyệt rồi mới sửa / huỷ (đóng góp)
type DongHang = DongPhieu & { goc?: Dong; amount?: number | null };

function PhieuKhoForm({ huong, phieu, onClose, onSaved, anGia: anGiaDs = false }: { huong: Huong; /** Có = xem phiếu đã ghi. */ phieu?: Phieu; onClose: () => void; onSaved: () => void; /** BL-13: người xem không được xem giá. */ anGia?: boolean }) {
  const nhap = huong === 'nhap';
  const [dangSua, setDangSua] = useState(false);
  const xem = Boolean(phieu) && !dangSua;
  const tieuDe = nhap ? 'Phiếu nhập kho' : 'Phiếu xuất kho';
  const qm = useQuyenMan(MAN_HUONG[huong]); // [2026-12-29 06:51 PM Nguyễn Văn Thủy] VFER-G4 — nút theo khai báo màn KHO08 / KHO09 (đóng góp)
  const nav = useNavigate();
  const [key, setKey] = useState(() => (phieu?.direct ? phieu.docKey.replace(/^kho:(nk|xk):/, '') : `${nhap ? 'nk' : 'xk'}-${newIdempotencyKey()}`));
  /** DIEUCHINH: đang lập phiếu điều chỉnh cho phiếu đang xem (số mới, khoá mới). */
  const [dc, setDc] = useState<{ docKey: string; docNo: string; reason: string } | null>(null);
  const ly = useQuery({ queryKey: ['kho-ly-do', huong], queryFn: () => api.get<LyDo[]>('/api/v1/kho/phieu/ly-do', { huong }) });
  const ct = useQuery({ queryKey: ['kho-phieu-ct', phieu?.ref], enabled: xem, queryFn: () => api.get<ChiTiet>('/api/v1/kho/phieu/chi-tiet', { ref: phieu!.ref }) });
  const [v, setV] = useState(() => (phieu
    ? { docDate: phieu.docDate, branchCode: phieu.branchCode, warehouseCode: '', purposeCode: phieu.purposeCode ?? '', partnerCode: phieu.partner ?? '', partnerName: '', description: '', counterAccount: '' }
    : { docDate: today(), branchCode: workBranch.get() || '', warehouseCode: '', purposeCode: '', partnerCode: '', partnerName: '', description: '', counterAccount: '' }));
  const [moi, setLines] = useState<DongPhieu[]>([dongMoi()]);
  const [loi, setLoi] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tv, setTv] = useState<Dong | null>(null);
  const [xemCt, setXemCt] = useState<string | null>(null);
  const moCt = (ref: string) => { const u = duongDanChungTu(ref); if (u) nav(u); else setXemCt(ref); };
  // Phiếu lập ở Kho: đổ nội dung đã lưu (TK đối ứng, diễn giải, người giao / nhận) vào đầu phiếu khi xem.
  const nd = ct.data?.noiDung;
  // BL-13: không được xem giá → bỏ cột Đơn giá / Thành tiền; lưu lại thì máy chủ giữ giá đã lưu của từng dòng.
  const anGia = anGiaDs || (ct.data?.masked ?? []).length > 0;
  useEffect(() => {
    if (!nd) return;
    setV((o) => ({ ...o, purposeCode: nd.purposeCode || o.purposeCode, partnerCode: nd.partnerCode || o.partnerCode, partnerName: nd.receiver, description: nd.description, counterAccount: nd.counterAccount, warehouseCode: nd.warehouseCode }));
  }, [nd]);
  const lapDieuChinh = () => {
    if (!nd || !phieu) return;
    setLines(nd.lines.map((l) => ({ lineKey: l.lineKey, sku: l.sku, name: l.name, unit: l.unit, qty: l.qty, price: l.price ?? 0, warehouseCode: l.warehouseCode, lotNo: l.lotNo, expDate: l.expDate })));
    setKey(`${nhap ? 'nk' : 'xk'}-${newIdempotencyKey()}`);
    setDc({ docKey: phieu.docKey, docNo: phieu.docNo, reason: '' });
    setLoi({}); setErr(null); setDangSua(true);
  };
  const huyThaoTac = () => { if (dc) { setKey(phieu!.docKey.replace(/^kho:(nk|xk):/, '')); setDc(null); } setDangSua(false); };
  const batSua = () => {
    if (!nd) return;
    setLines(nd.lines.map((l) => ({ lineKey: l.lineKey, sku: l.sku, name: l.name, unit: l.unit, qty: l.qty, price: l.price ?? 0, warehouseCode: l.warehouseCode, lotNo: l.lotNo, expDate: l.expDate })));
    setLoi({}); setErr(null); setDangSua(true);
  };
  // Xem: dòng đọc từ sổ kho, quy về cùng dạng dòng của form.
  const lines: DongHang[] = useMemo(() => (xem
    ? (ct.data?.lines ?? []).map((l) => ({ lineKey: l.movementId, sku: l.sku, name: l.name, unit: l.unit, qty: l.qty, price: l.amount && l.qty ? l.amount / l.qty : 0,
      warehouseCode: l.warehouse, lotNo: '', expDate: '', goc: l, amount: l.amount }))
    : moi), [xem, ct.data, moi]);
  const khoChung = xem && lines.length > 0 && lines.every((l) => l.warehouseCode === lines[0]!.warehouseCode) ? lines[0]!.warehouseCode : '';
  const md = (ly.data ?? []).find((x) => x.code === v.purposeCode);
  const tenDt = useTenDoiTuong(v.partnerCode);
  const coMd = !xem || Boolean(phieu?.purposeCode);
  // [2026-12-07 06:00 PM Nguyễn Văn Thủy] HT — kế toán NHÌN THẤY Nợ / Có trên từng dòng: TK kho theo Quy tắc hạch toán (ACC41),
  // TK đối ứng theo mục đích, sửa được ở ô "TK đối ứng". Đổi lý do / mã hàng / TK là tính lại ngay (không lưu) (đóng góp)
  const skus = [...new Set(lines.map((l) => l.sku.trim()).filter(Boolean))].sort();
  const goiY = useQuery({
    queryKey: ['kho-goi-y-tk', huong, v.purposeCode, v.counterAccount, v.docDate, skus.join(',')], enabled: Boolean(v.purposeCode || v.counterAccount), placeholderData: keepPreviousData,
    queryFn: () => api.post<GoiYTk>('/api/v1/posting/goi-y-tai-khoan', { direction: nhap ? 'increase' : 'decrease', purposeCode: v.purposeCode || undefined, counterAccount: v.counterAccount || undefined, skus, docDate: v.docDate }),
  });
  const tkDong = (sku: string) => goiY.data?.lines.find((x) => x.sku === sku.trim());
  const setLine = (i: number, p: Partial<DongPhieu>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const chonMa = (i: number, sku: string) => { setLine(i, { sku }); setLoi((o) => ({ ...o, [`sku${i}`]: '', sku0: '' })); void theoMa(i, sku); };
  const theoMa = async (i: number, sku: string) => {
    if (!sku.trim()) return;
    try {
      const p = await api.get<{ name: string; unit: string }>(`/api/v1/catalog/products/${encodeURIComponent(sku.trim())}`);
      setLine(i, { name: p.name, unit: p.unit });
    } catch { setLoi((o) => ({ ...o, [`sku${i}`]: 'Không có mã hàng này' })); }
  };
  const ghi = async () => {
    const e: Record<string, string> = {};
    if (!v.branchCode) e.branchCode = 'Chọn đơn vị';
    if (!v.purposeCode) e.purposeCode = nhap ? 'Chọn lý do nhập' : 'Chọn lý do xuất';
    if (md?.doiTuong && !v.partnerCode) e.partnerCode = `Chọn ${md.doiTuong}`;
    const dung = moi.filter((l) => l.sku.trim());
    if (!dung.length) e.sku0 = 'Nhập ít nhất một mã hàng';
    moi.forEach((l, i) => { if (l.sku.trim() && !(l.qty > 0)) e[`qty${i}`] = 'Số lượng phải lớn hơn 0'; });
    setLoi(e);
    if (Object.keys(e).length) return;
    setBusy(true); setErr(null);
    try {
      const dau = { key, docDate: v.docDate, branchCode: v.branchCode, warehouseCode: v.warehouseCode || undefined, purposeCode: v.purposeCode, partnerCode: v.partnerCode || undefined, description: v.description, counterAccount: v.counterAccount || undefined };
      const ls = dung.map((l) => ({ lineKey: l.lineKey, sku: l.sku.trim(), name: l.name, unit: l.unit, qty: l.qty, lotNo: l.lotNo || undefined, expDate: l.expDate || undefined, warehouseCode: l.warehouseCode || undefined }));
      const r = nhap
        ? await api.post<{ docNo: string; duplicate: boolean }>('/api/v1/kho/phieu-nhap', { ...dau, sua: (dangSua && !dc) || undefined, adjustOf: dc ? { docKey: dc.docKey, reason: dc.reason } : undefined, partnerName: v.partnerName, lines: ls.map((l, i) => ({ ...l, price: dung[i]!.price })) })
        : await api.post<{ docNo: string; duplicate: boolean }>('/api/v1/kho/phieu-xuat', { ...dau, sua: (dangSua && !dc) || undefined, adjustOf: dc ? { docKey: dc.docKey, reason: dc.reason } : undefined, receiverName: v.partnerName, parentRef: (dangSua && nd?.parentRef) || undefined, lines: ls });
      onSaved();
      void thongBao({ tieuDe: dc ? `Đã ghi phiếu điều chỉnh ${r.docNo} cho ${dc.docNo} — nháp` : `${dangSua ? 'Đã sửa' : 'Đã ghi'} ${tieuDe.toLowerCase()} ${r.docNo} — nháp`,
        noiDung: dc ? `Phiếu ${dc.docNo} vẫn ghi sổ (Đang điều chỉnh) cho tới khi phiếu ${r.docNo} được Ghi sổ — lúc đó phiếu ${dc.docNo} bị đảo, tồn kho chỉ tính phiếu mới.`
          : 'Phiếu chưa vào sổ: tồn kho và bút toán chỉ ghi khi người được cấp quyền bấm Ghi sổ.' });
    } catch (x) { setErr(errorText(x)); } finally { setBusy(false); }
  };
  // Xem: phiếu lập ở Kho — chờ duyệt: Sửa / Huỷ / Duyệt; đã ghi sổ: Bỏ duyệt.
  const choDuyet = Boolean(phieu?.direct) && phieu?.status === 'pending';
  const daGhi = Boolean(phieu?.direct) && phieu?.status === 'done';
  const coHuy = choDuyet && qm.co('cancel');
  const coSua = choDuyet && qm.co('create') && Boolean(nd);
  const coDc = daGhi && !phieu?.adjustedBy && qm.co('create') && Boolean(nd);
  const coHuyGhi = daGhi && qm.co('cancel') && !(phieu?.adjustedBy && !phieu.adjustedBy.posted);
  const dcTruoc = ct.data?.adjustOf ?? null;
  const coQuyenDuyet = qm.co('approve');
  const lamVoi = async (duongDan: string, body: Record<string, unknown>, loiTieuDe: string) => {
    setBusy(true);
    try { await api.post(duongDan, body); onSaved(); }
    catch (e) { await thongBao({ tieuDe: loiTieuDe, noiDung: errorText(e) }); }
    finally { setBusy(false); }
  };
  const duyet = async () => {
    if (!(await hoiTonAm(phieu!.docKey, 'duyet', `Ghi sổ ${phieu!.docNo}`))) return;
    await lamVoi(nhap ? '/api/v1/kho/phieu-nhap/duyet' : '/api/v1/kho/phieu-xuat/duyet', { docKey: phieu!.docKey }, 'Chưa ghi sổ được phiếu');
  };
  const huy = async () => {
    if (!phieu) return;
    const ghiRoi = phieu.status === 'done';
    const lyDo = await hoiNhap({ tieuDe: `Huỷ ${tieuDe.toLowerCase()} ${phieu.docNo}`,
      noiDung: ghiRoi ? `Phiếu đã ghi sổ: huỷ sẽ đảo bút toán và ${nhap ? 'gỡ' : 'trả lại'} tồn kho; phiếu giữ trong danh sách với trạng thái Đã huỷ, không sửa lại được.` : 'Phiếu nháp chưa vào sổ — huỷ không sinh bút toán.',
      nhan: 'Lý do huỷ', toiThieu: 1, dongY: 'Huỷ phiếu', nguyHiem: true });
    if (lyDo === null) return;
    if (ghiRoi && !(await hoiTonAm(phieu.docKey, 'huy', `Huỷ ${phieu.docNo}`))) return;
    setBusy(true);
    try { await api.post(nhap ? '/api/v1/kho/phieu-nhap/huy' : '/api/v1/kho/phieu-xuat/huy', { docKey: phieu.docKey, reason: lyDo }); onSaved(); }
    catch (e) { await thongBao({ tieuDe: 'Chưa huỷ được phiếu', noiDung: errorText(e) }); }
    finally { setBusy(false); }
  };
  const choMua = phieu?.purposeCode === 'NHAP-CHO-MUA' && phieu.status === 'done';
  const daCoMua = Boolean(phieu?.parents.some((p) => p.ref.startsWith('mua-hang.')));
  // Phiếu xuất chờ duyệt: chưa có giá vốn (tính khi duyệt / cuối kỳ) — để trống, không hiện 0.
  const chuaGiaVon = xem && !nhap && phieu?.status === 'pending';
  const tien = (l: DongHang) => (xem ? Math.round(l.amount ?? 0) : Math.round(l.qty * l.price));
  // Dòng Cộng chỉ tính dòng đã có mã hàng (dòng trống chưa nhập không cộng số lượng).
  const coMa = lines.filter((l) => l.sku.trim());
  const soDong = coMa.length;
  const tong = coMa.reduce((s, l) => s + tien(l), 0);
  const tongSl = coMa.reduce((s, l) => s + (l.qty || 0), 0);
  const tkTitle = (sku: string, no: boolean) => { const t = tkDong(sku); return t ? (no ? `${t.debit} ${t.debitName}` : `${t.credit} ${t.creditName}`) : 'Chọn lý do và mã hàng để xem TK'; };
  const loiO = (k: string) => (loi[k] ? ' input-error' : '');
  // [2026-12-14 11:17 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-19: loại đối tượng theo mã của máy chủ; doiTuong chỉ để hiện
  const loaiDt = md?.loaiDoiTuong ?? null;
  const coDt = xem ? Boolean(phieu?.partner) || Boolean(loaiDt) : Boolean(loaiDt);
  const nhanDt = loaiDt === 'supplier' ? 'Nhà cung cấp' : loaiDt ? 'Khách hàng' : 'Đối tượng';
  const trangThai = dc ? 'Mới (điều chỉnh)' : phieu ? nhanTT(phieu)[0] : 'Mới';
  const nguon = phieu?.parents.length ? phieu.parents.map((p) => `${p.title} ${p.no}`.trim()).join(', ') : 'Lập ở Kho';
  return (
    <HopThoaiChung toanMan onClose={onClose} title={dc ? <>{tieuDe} điều chỉnh cho <span className="mono">{dc.docNo}</span></> : phieu ? <>{tieuDe} <span className="mono">{phieu.docNo}</span></> : tieuDe}
      chanTrai={phieu && !dangSua && <>
        {choDuyet && <button className="btn btn-primary" disabled={!coQuyenDuyet || busy}
          title={busy ? 'Đang xử lý…' : !coQuyenDuyet ? 'Chưa có quyền duyệt phiếu kho (kho:adjustment-approve)' : `Ghi sổ: ${nhap ? 'tăng' : 'giảm'} tồn kho, hạch toán theo lý do`}
          onClick={() => void duyet()}>Ghi sổ</button>}
        {choDuyet && <button className="btn" disabled={!coSua || busy} title={!qm.co('create') ? 'Chưa có quyền lập phiếu điều chỉnh kho (kho:adjustment-create)' : 'Sửa phiếu nháp (giữ số phiếu)'} onClick={batSua}>Sửa</button>}
        {choDuyet && <button className="btn btn-danger" disabled={!coHuy || busy} title={busy ? 'Đang huỷ…' : !coHuy ? 'Chưa có quyền huỷ phiếu kho (kho:adjustment-cancel)' : 'Huỷ phiếu nháp (chưa vào sổ)'} onClick={() => void huy()}>Huỷ</button>}
        {daGhi && <button className="btn" disabled={!coDc || busy}
          title={phieu.adjustedBy ? `Đã có phiếu điều chỉnh ${phieu.adjustedBy.docNo}` : !qm.co('create') ? 'Chưa có quyền lập phiếu kho (kho:adjustment-create)' : !nd ? 'Đang tải nội dung phiếu…' : 'Lập phiếu điều chỉnh (số mới, tham chiếu phiếu này) — ghi sổ phiếu mới thì phiếu này bị đảo'}
          onClick={lapDieuChinh}>Lập điều chỉnh</button>}
        {daGhi && <button className="btn btn-danger" disabled={!coHuyGhi || busy}
          title={phieu.adjustedBy && !phieu.adjustedBy.posted ? `Đang có phiếu điều chỉnh nháp ${phieu.adjustedBy.docNo} — huỷ phiếu đó trước` : !qm.co('cancel') ? 'Chưa có quyền huỷ phiếu kho (kho:adjustment-cancel)' : 'Huỷ: đảo bút toán và tồn kho của phiếu'}
          onClick={() => void huy()}>Huỷ</button>}
        {choMua && (daCoMua
          ? <span className="hop-tom-tat" title="Đã có chứng từ mua hoàn thiện phiếu (giá thực, hoá đơn, công nợ)">Đã có chứng từ mua</span>
          : <Link className="btn" to={`/mua-hang/tong-hop?tu-phieu-nhap=${encodeURIComponent(phieu.docKey)}`} title="Hàng về trước chứng từ: lập chứng từ mua từ phiếu này — ghi giá thực, hoá đơn, công nợ; không nhập kho lần hai">Lập chứng từ mua</Link>)}
      </>}
      chanPhai={xem
        ? null
        : <><button className="btn btn-primary" disabled={busy} title={busy ? 'Đang ghi…' : dc ? 'Lưu phiếu điều chỉnh nháp (số mới) — phiếu cũ chỉ bị đảo khi phiếu này được Ghi sổ' : 'Lưu nháp — tồn kho và bút toán chỉ ghi khi bấm Ghi sổ'} onClick={() => void ghi()}>Ghi</button>
          {dangSua && <button className="btn" title={dc ? 'Bỏ lập điều chỉnh — không có gì thay đổi' : 'Bỏ các thay đổi, về xem phiếu'} onClick={huyThaoTac}>Huỷ thao tác</button>}</>}>
      {err && <ErrorBox error={err} />}
      <ErrorBox error={ct.error ? errorText(ct.error) : null} />
      {dc && <div className="hop-tom-tat" style={{ marginBottom: 8, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <span>Phiếu điều chỉnh cho <b className="mono">{dc.docNo}</b> — số mới tự cấp khi Ghi; Ghi sổ phiếu này thì phiếu <span className="mono">{dc.docNo}</span> bị đảo, tồn kho chỉ tính phiếu mới.</span>
        <label style={{ display: 'flex', gap: 4, alignItems: 'center' }}>Lý do điều chỉnh <input className="input" style={{ width: 280 }} value={dc.reason} placeholder={`Điều chỉnh phiếu ${dc.docNo}`} onChange={(e) => setDc({ ...dc, reason: e.target.value })} /></label>
      </div>}
      {!dc && dcTruoc && <div className="hop-tom-tat" style={{ marginBottom: 8 }}>
        Phiếu điều chỉnh cho <button type="button" className="lk mono" title="Mở phiếu trước (tham khảo)" onClick={() => moCt(`${nhap ? 'kho.nhap' : 'kho.xuat'}:${dcTruoc.docKey}`)}>{dcTruoc.docNo}</button>
        {dcTruoc.rootDocNo !== dcTruoc.docNo && <> · phiếu gốc <button type="button" className="lk mono" title="Mở phiếu gốc (tham khảo)" onClick={() => moCt(`${nhap ? 'kho.nhap' : 'kho.xuat'}:${dcTruoc.rootKey}`)}>{dcTruoc.rootDocNo}</button></>}
        {dcTruoc.reason && <> · {dcTruoc.reason}</>}
      </div>}
      {!dc && phieu?.adjustedBy && <div className="hop-tom-tat" style={{ marginBottom: 8 }}>
        {phieu.adjustedBy.posted ? 'Đã được điều chỉnh' : 'Đang điều chỉnh'} bởi phiếu <b className="mono">{phieu.adjustedBy.docNo}</b>{phieu.adjustedBy.posted ? ' — phiếu này đã đảo, chỉ để tham chiếu (xem Lịch sử điều chỉnh).' : ' (nháp) — phiếu này vẫn ghi sổ tới khi phiếu điều chỉnh được Ghi sổ.'}
      </div>}
      <div className="ph-the-gop">
        <KhungThongTin khoa={xem} tomTat={[['Số', phieu?.docNo ?? ''], ['Lý do', md?.name ?? phieu?.reason ?? ''], ['Ngày', vi(v.docDate)], ['Chi nhánh', v.branchCode], ['Trạng thái', trangThai]]}>
          <NhomThongTin ten="Đối tượng" className="nhom-ncc">
            {/* [2026-12-08 kiennt] NT-KHO-009 — Lý do dùng ô chọn chung (ListPicker): gõ tìm, nút + trong ô (F9) mở Quy tắc hạch toán để thêm lý do; bỏ link dưới ô (đóng góp) */}
            <div className="field"><label title="Danh mục Mục đích nhập xuất (tài khoản đối ứng khai ở đó)">Lý do {nhap ? 'nhập' : 'xuất'}{xem ? '' : ' (*)'}</label>
              {coMd
                ? <div className={loi.purposeCode ? 'input-error' : ''} title={loi.purposeCode || undefined}>
                    <ListPicker nameFirst items={(ly.data ?? []).map((x) => ({ code: x.code, name: x.name }))} value={v.purposeCode} placeholder="Chọn lý do"
                      onChange={(c) => { setV({ ...v, purposeCode: c }); setLoi((o) => ({ ...o, purposeCode: '', partnerCode: '' })); }}
                      onAdd={() => window.open('/cau-hinh/quy-tac-hach-toan', '_blank')} addLabel="Thêm lý do (Quy tắc hạch toán → Mục đích nhập xuất)" />
                  </div>
                : <input className="input" readOnly value={phieu?.reason ?? ''} />}
            </div>
            {/* [2026-12-08 kiennt] NT-KHO-009 — TK đối ứng đứng liền sau Lý do (TK theo lý do) (đóng góp) */}
            {coMd && <div className="field"><label title={`TK ${nhap ? 'Có' : 'Nợ'} đối ứng với TK kho — trống thì theo lý do`}>TK đối ứng</label>
              <AccountPicker postingOnly value={v.counterAccount} onChange={(c) => setV({ ...v, counterAccount: c })} placeholder={goiY.data?.counter.code ? `${goiY.data.counter.code} — ${goiY.data.counter.source}` : 'Theo lý do'} />
              {goiY.data?.errors.length ? <small className="text-bad">{goiY.data.errors[0]}</small> : v.counterAccount && !xem ? <small><button type="button" className="btn btn-sm btn-link" title="Bỏ TK tự chọn, lấy lại TK theo lý do" onClick={() => setV({ ...v, counterAccount: '' })}>Lấy lại theo lý do</button></small> : null}
            </div>}
            {coDt
              ? <><div className="field"><label title={`Chứng từ ${nhap ? 'mua' : 'bán'} lập sau đối chiếu theo đối tượng này`}>{nhanDt}{xem ? '' : ' (*)'}</label>
                  <div className={loi.partnerCode ? 'input-error' : ''}><PartnerPicker kind={loaiDt ?? undefined} value={v.partnerCode} onChange={(c) => { setV({ ...v, partnerCode: c }); setLoi((o) => ({ ...o, partnerCode: '' })); }} placeholder={`Chọn ${loaiDt ?? 'đối tượng'}`} /></div>
                  {loi.partnerCode && <small className="text-bad">{loi.partnerCode}</small>}</div>
                <div className="field"><label>Tên {nhanDt.toLowerCase()}</label><input className="input" readOnly tabIndex={-1} value={tenDt} placeholder="Theo mã đã chọn" /></div></>
              : <div className="field"><label>{nhap ? 'Người giao' : 'Người nhận'}</label><input className="input" value={v.partnerName} onChange={(e) => setV({ ...v, partnerName: e.target.value })} /></div>}
            {(!xem || v.description) && <div className="field"><label>Diễn giải</label><input className="input" readOnly={xem} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} /></div>}
            <div className="field span4"><label title="Chứng từ sinh ra phiếu — bấm để mở xem">Chứng từ nguồn</label><div className="input o-nguon" title={nguon} style={{ display: 'flex', alignItems: 'center', gap: 4, overflow: 'hidden', whiteSpace: 'nowrap' }}><LinkNguon parents={phieu?.parents ?? []} onOpen={moCt} /></div></div>
          </NhomThongTin>
          <NhomThongTin ten="Chứng từ" className="nhom-ct">
            <div className="field"><label>Số chứng từ</label><input className="input" readOnly tabIndex={-1} value={dc ? '' : phieu?.docNo ?? ''} placeholder="Tự cấp khi ghi" /></div>
            <div className="field"><label>Ngày hạch toán</label><NgayInput className="input" value={v.docDate} onChange={(e) => setV({ ...v, docDate: e.target.value })} /></div>
            <div className="field"><label title="Mọi dòng thuộc chi nhánh này">Chi nhánh{xem ? '' : ' (*)'}</label><BranchPicker activeOnly={!xem} className={loi.branchCode ? 'input-error' : undefined} value={v.branchCode} onChange={(c) => { setV({ ...v, branchCode: c.trim(), warehouseCode: '' }); setLines((ls) => ls.map((l) => ({ ...l, warehouseCode: '' }))); setLoi((o) => ({ ...o, branchCode: '' })); }} />{loi.branchCode && <small className="text-bad">{loi.branchCode}</small>}</div>
            <div className="field"><label title="Dòng không chọn phân kho riêng thì theo kho này">Phân kho</label><ChonKho branchCode={v.branchCode} value={xem ? khoChung : v.warehouseCode} onChange={(c) => setV({ ...v, warehouseCode: c })} /></div>
            <div className="field"><label>Trạng thái</label><input className="input" readOnly tabIndex={-1} value={trangThai} /></div>
          </NhomThongTin>
        </KhungThongTin>
        {/* [2026-12-09 kiennt] NT-KHO-009 — thân phiếu nền trắng, không khung viền / vùng xám (như KHO01, KHO02); phần Hàng hoá có tiêu đề (số dòng có mã) (đóng góp) */}
        <PhanPhieu ten="Hàng hoá" so={soDong}>
          {!xem && <ThanhBang trai={<button type="button" className="btn btn-sm btn-primary" onClick={() => setLines((ls) => [...ls, dongMoi()])}><Plus size={13} /> Thêm dòng</button>}
            phai={v.purposeCode === 'NHAP-CHO-MUA' && <span className="muted" title="Có hoá đơn thì bấm Lập chứng từ mua ở phiếu này — giá thực cập nhật vào phiếu, không nhập kho lần hai">Hàng về trước chứng từ: giá tạm tính (để 0 nếu chưa biết)</span>} />}
          {phieu && (ct.isLoading || !ct.data) ? <Loading /> : (
            <BangDong<DongHang> className={xem ? undefined : 'o-co-dan'} rows={lines} rowKey={(l) => l.lineKey} dinhCotCuoi rongToiThieu={980} trong="Không có dòng nào" cot={[
              { key: 'sku', ten: 'Mã hàng', rong: 110, oClass: () => (xem ? 'mono' : undefined), oTitle: (l) => (l.goc ? (l.goc.itemId ? `Mã định danh mặt hàng: ${l.goc.itemId}` : 'Chưa gắn mã định danh') : undefined),
                // [2026-12-08 kiennt] NT-KHO-009 — mã / tên hàng dùng ô chọn hàng chung (ItemPicker: gõ tìm, chọn mới ghi mã, kèm tồn theo chi nhánh / phân kho)
                //   thay ô gõ tay — không gọi gợi ý TK theo từng ký tự (người dùng: ô TK đối ứng, TK Nợ / Có nháy khi gõ mã) (đóng góp)
                o: (l, i) => (xem ? l.sku : <span className={loiO(`sku${i}`).trim() || undefined} title={loi[`sku${i}`] || loi.sku0}><ItemPicker stockBranch={v.branchCode} stockWarehouse={l.warehouseCode || v.warehouseCode} value={l.sku} onChange={(c) => chonMa(i, c)} placeholder="Mã hàng" /></span>),
                cong: `Cộng — ${soDong} dòng` },
              { key: 'name', ten: 'Tên hàng', rong: 220, o: (l, i) => (xem || !l.sku ? (xem ? l.name : <ItemPicker nameFirst stockBranch={v.branchCode} stockWarehouse={l.warehouseCode || v.warehouseCode} value={l.sku} onChange={(c) => chonMa(i, c)} placeholder="Gõ tên để tìm" />) : <input className="input" value={l.name} onChange={(e) => setLine(i, { name: e.target.value })} />) },
              { key: 'unit', ten: 'ĐVT', rong: 60, o: (l, i) => (xem ? l.unit : <input className="input" value={l.unit} onChange={(e) => setLine(i, { unit: e.target.value })} />) },
              { key: 'wh', ten: 'Phân kho', title: 'Trống = phân kho đầu phiếu', rong: 120, oClass: () => (xem ? 'mono' : undefined), o: (l, i) => (xem ? l.warehouseCode : <ChonKho branchCode={v.branchCode} value={l.warehouseCode} onChange={(c) => setLine(i, { warehouseCode: c })} />) },
              { key: 'qty', ten: 'Số lượng', so: true, rong: 80, o: (l, i) => (xem ? n0(l.qty) : <NumInput className={`input num${loiO(`qty${i}`)}`} title={loi[`qty${i}`]} value={l.qty} onChange={(n) => setLine(i, { qty: n ?? 0 })} />), cong: n0(tongSl) },
              { key: 'price', ten: 'Đơn giá', so: true, an: !nhap || anGia, title: 'Đơn giá nhập (giá vốn) — để 0 nếu chưa biết, tính giá vốn sẽ định giá', rong: 100, o: (l, i) => (xem ? n0(Math.round(l.price * 100) / 100) : <NumInput value={l.price} decimals={2} onChange={(n) => setLine(i, { price: n ?? 0 })} />) },
              { key: 'amount', ten: nhap ? 'Thành tiền' : 'Giá trị', so: true, an: anGia || (!nhap && (!xem || chuaGiaVon)), title: nhap ? undefined : 'Giá vốn theo sổ kho', rong: 100, o: (l) => n0(tien(l)), cong: n0(tong) },
              { key: 'lot', ten: 'Số lô', title: xem ? 'Lô, hạn dùng và số lượng phân vào từng lô' : nhap ? 'Số lô hàng nhập' : 'Trống thì tự lấy lô hạn sớm nhất', rong: 100, o: (l, i) => (l.goc ? loLine(l.goc) : <input className="input" value={l.lotNo} onChange={(e) => setLine(i, { lotNo: e.target.value })} />) },
              { key: 'exp', ten: 'Hạn dùng', an: xem, rong: 115, o: (l, i) => <NgayInput className="input" value={l.expDate} onChange={(e) => setLine(i, { expDate: e.target.value })} /> },
              { key: 'no', ten: 'TK Nợ', an: !coMd, rong: 62, title: 'Nhập kho = TK kho (Quy tắc hạch toán); xuất kho = TK đối ứng', oClass: () => 'mono', oTitle: (l) => tkTitle(l.sku, true), o: (l) => tkDong(l.sku)?.debit ?? '' },
              { key: 'co', ten: 'TK Có', an: !coMd, rong: 62, title: 'Nhập kho = TK đối ứng; xuất kho = TK kho (Quy tắc hạch toán)', oClass: () => 'mono', oTitle: (l) => tkTitle(l.sku, false), o: (l) => tkDong(l.sku)?.credit ?? '' },
              { key: 'xoa', ten: '', an: xem, o: (_, i) => <button type="button" className="btn btn-sm btn-ghost" title={moi.length < 2 ? 'Phiếu cần ít nhất một dòng' : 'Xoá dòng'} disabled={moi.length < 2} onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}>✕</button> },
              { key: 'cn', ten: 'Chức năng', an: !xem, o: (l) => l.goc && <ChucNangDong chinh="Truy vết lô" onChinh={() => (l.goc!.movementId ? setTv(l.goc!) : void thongBao({ tieuDe: 'Chưa truy vết được', noiDung: 'Phiếu chưa duyệt — chưa vào sổ kho.' }))}
                phu={<button type="button" className="ct-dong-muc" title="Mọi chứng từ của mặt hàng này ở Sổ chứng từ" onClick={() => nav(`/he-thong/so-chung-tu?mat-hang=${encodeURIComponent(l.sku)}&xem=hanh-trinh`)}>Chứng từ mặt hàng</button>} /> },
            ]} />
          )}
          {!xem && !nhap && <GiaVonUocTinh branchCode={v.branchCode} date={v.docDate} lines={lines.map((l) => ({ sku: l.sku.trim(), qty: l.qty }))} />}
        </PhanPhieu>
      </div>
      {phieu?.direct && !dc && <PhanPhieu ten="Lịch sử điều chỉnh" moSan={Boolean(phieu.adjustedBy || dcTruoc)}>
        <LichSuDcKho docKey={phieu.docKey} onOpen={moCt} anGia={anGia} />
      </PhanPhieu>}
      {phieu && <PhanPhieu ten="Hành trình chứng từ" moSan={false}>
        <HanhTrinhChungTu params={{ docRef: phieu.ref, limit: 300 }} onOpen={(r) => { if (r !== phieu.ref) moCt(r); }} />
      </PhanPhieu>}
      {tv && <TruyVetLo dong={tv} onClose={() => setTv(null)} />}
      {xemCt && <ChiTietChungTu key={xemCt} docRef={xemCt} onClose={() => setXemCt(null)} onOpen={setXemCt} />}
    </HopThoaiChung>
  );
}

/** [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — chuỗi phiếu gốc → các lần điều chỉnh của phiếu kho lập ở Kho (đóng góp) */
function LichSuDcKho({ docKey, onOpen, anGia }: { docKey: string; onOpen: (ref: string) => void; anGia?: boolean }) {
  const q = useQuery({ queryKey: ['kho-ls-dc', docKey], queryFn: () => api.get<{ rootKey: string; rows: DongLsKho[] }>('/api/v1/kho/phieu/lich-su-dieu-chinh', { docKey }) });
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={errorText(q.error)} />;
  const rows = q.data?.rows ?? [];
  const cuoi = [...rows].reverse().find((r) => r.trangThai !== 'cancelled');
  return (<>
    <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>{rows.length <= 1 ? 'Phiếu chưa điều chỉnh lần nào. Phiếu đã ghi sổ muốn sửa: bấm Lập điều chỉnh.' : `Phiếu gốc ${rows[0]?.docNo} · ${rows.length - 1} lần điều chỉnh · tồn kho và bút toán chỉ tính phiếu cuối còn hiệu lực.`}</div>
    <BangNho rows={rows} rowKey={(r) => r.docKey} columns={[
      { key: 'stt', header: '#', value: (r) => rows.indexOf(r) + 1 },
      { key: 'docNo', header: 'Số chứng từ', className: 'mono', value: (r) => r.docNo, render: (r) => <>{r.docKey === docKey ? <b>{r.docNo}</b> : <button type="button" className="lk" title="Mở phiếu (tham khảo)" onClick={() => onOpen(r.ref)}>{r.docNo}</button>}
        {r.goc && <span className="badge badge-muted" style={{ marginLeft: 4 }}>Gốc</span>}{cuoi && r.docKey === cuoi.docKey && rows.length > 1 && <span className="badge badge-info" style={{ marginLeft: 4 }}>Cuối</span>}</> },
      { key: 'truoc', header: 'Điều chỉnh cho', className: 'mono', value: (r) => r.truoc?.docNo ?? '' },
      { key: 'docDate', header: 'Ngày hạch toán', value: (r) => vi(r.docDate) },
      { key: 'tt', header: 'Trạng thái', value: (r) => TEN_DC[r.trangThai][0], render: (r) => <span className={`badge ${TEN_DC[r.trangThai][1]}`}>{TEN_DC[r.trangThai][0]}</span> },
      ...(anGia ? [] : [{ key: 'total', header: 'Giá trị', type: 'money' as const, value: (r: DongLsKho) => r.total }]),
      { key: 'reason', header: 'Lý do điều chỉnh', value: (r) => r.reason },
      { key: 'by', header: 'Người lập', value: (r) => r.createdBy, render: (r) => <>{r.createdBy}{r.at && <><br /><small className="muted">{new Date(r.at).toLocaleString('vi-VN')}</small></>}</> },
    ]} />
  </>);
}

/** [2026-12-09 11:00 AM Nguyễn Văn Thủy] KHO — khung xem nhanh dưới bảng phiếu nhập / xuất kho: dòng hàng, kho, lô (đóng góp) */
function XemNhanhPhieuKho({ phieu, anGia: anGiaDs = false }: { phieu: Phieu | null; anGia?: boolean }) {
  const ct = useQuery({ queryKey: ['kho-phieu-ct', phieu?.ref], enabled: Boolean(phieu), queryFn: () => api.get<ChiTiet>('/api/v1/kho/phieu/chi-tiet', { ref: phieu!.ref }) });
  if (!phieu) return <KhungXemNhanh tieuDe="Xem nhanh" />;
  const so = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 4 });
  const ls = ct.data?.lines ?? [];
  const anGia = anGiaDs || (ct.data?.masked ?? []).length > 0;
  const phu = `${phieu.docNo || '(chưa số)'} · ${phieu.docDate.split('-').reverse().join('/')} · ${ls.length} dòng — bấm hai lần để mở`;
  return <KhungXemNhanh tieuDe="Xem nhanh" phu={phu}>
    {ct.isLoading ? <Loading /> : ct.error ? <ErrorBox error={errorText(ct.error)} /> : <div className="xn-cuon">
      {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
      <BangNho rows={ls.map((l, i) => ({ l, i }))} rowKey={({ l, i }) => l.movementId || String(i)} emptyText="Phiếu không có dòng hàng." columns={[
        { key: 'i', header: '#', value: ({ i }) => i + 1 },
        { key: 'sku', header: 'Mã hàng', className: 'mono', value: ({ l }) => l.sku },
        { key: 'name', header: 'Tên hàng', value: ({ l }) => l.name },
        { key: 'unit', header: 'ĐVT', value: ({ l }) => l.unit },
        { key: 'warehouse', header: 'Kho', className: 'mono', value: ({ l }) => l.warehouse },
        { key: 'qty', header: 'Số lượng', className: 'num', value: ({ l }) => l.qty, render: ({ l }) => so(l.qty) },
        ...(anGia ? [] : [{ key: 'amount', header: 'Giá trị', className: 'num', value: ({ l }: { l: Dong }) => l.amount ?? '', render: ({ l }: { l: Dong }) => (l.amount === null ? <span className="text-warn">chưa định giá</span> : Math.round(l.amount).toLocaleString('vi-VN')) }]),
        { key: 'lots', header: 'Lô · hạn dùng', value: ({ l }) => l.lots.map((x) => `${x.lotNo}${x.expDate ? ` · ${x.expDate.split('-').reverse().join('/')}` : ''}`).join('; ') },
      ]} /></div>}
  </KhungXemNhanh>;
}
