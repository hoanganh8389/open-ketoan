// [2026-12-10 kiennt] NT-KHO-012 — KHO04 Đề nghị điều chuyển theo khung danh sách chung (như KHO01): ThanhDanhSach một hàng (Chi nhánh · Kỳ · chip Trạng thái ‖
//   Thêm · Làm mới · Xuất Excel · In · Thiết lập cột · Hướng dẫn), bảng gọn, thao tác theo dòng ở cột Chức năng ▾ (Duyệt, Từ chối, Huỷ), hỏi bằng hoiXacNhan / hoiNhap;
//   bỏ khung lọc trái, nút chữ, câu giải thích dưới tiêu đề. Máy chủ: module de-nghi-dieu-chuyen, không đổi (đóng góp)
// [2026-12-10 kiennt] NT-KHO-013 — thao tác dòng: Duyệt · Duyệt kiêm tạo phiếu chuyển kho · Tạo phiếu chuyển kho (Đã duyệt) — KHO01 nháp, mở ở Chuyển kho
//   để sửa; cột Kho nhập (đóng góp)
/**
 * KHO04 Đề nghị điều chuyển — cửa hàng đề nghị chuyển hàng của mình sang chi nhánh khác (lập ở máy bán hoặc ở đây);
 * người có quyền duyệt bấm Duyệt (Đã duyệt) rồi Tạo phiếu chuyển kho, hoặc Duyệt kiêm tạo phiếu — KHO01 lập nháp, mở ở Chuyển kho để sửa
 * rồi Duyệt xuất; hoặc Từ chối.
 */
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { errorText } from '@/lib/api';
import { firstDayOfMonth, today } from '@/lib/format';
import { dongChungTu } from '@/lib/trangThai';
import { useScreenActions } from '@/lib/screenActions';
import { PageHeader } from '@/components/PageHeader';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ThanhDanhSach } from '@/components/khung/ThanhDanhSach';
// [2026-12-15 07:58 AM Võ Hoàng] PHASE-047 — S047-37: khuôn MH11 §3g: chip Trạng thái → Bộ lọc; cột tích + Sửa / Duyệt / Tạo phiếu chuyển kho / Từ chối / Huỷ / Mở phiếu chuyển kho → thanh "Đã chọn N" (đóng góp)
import { useBoLoc } from '@/components/khung/LocGon';
import { useChonDong } from '@/components/khung/ChonDong';
import { useNutBang } from '@/components/khung/HopThoaiChung';
import { ChucNangDong } from '@/components/khung/NutMenu';
import { hoiNhap, hoiXacNhan } from '@/components/khung/HopXacNhan';
import { ErrorBox, Loading } from '@/components/ui';
import { DN_BADGE, DN_STATUS, chuyenKhoUrl, dnApi, hoiTaoPhieu, type DeNghi, type DnStatus } from './api';
import { DeNghiForm } from './DeNghiForm';

/** Lớp dòng: chờ duyệt chữ cam, đã lập chuyển kho thường, từ chối / huỷ mờ. */
const lopDong = (s: DnStatus) => dongChungTu(s === 'converted' ? 'done' : s);

export function DeNghiPage() {
  const tt = useScreenActions('de-nghi-dieu-chuyen.phieu');
  const nav = useNavigate();
  const qc = useQueryClient();
  const nb = useNutBang();
  const [f, setF] = useState({ from: firstDayOfMonth(), to: today(), branchCodes: '' });
  const [trangThai, setTrangThai] = useState<DnStatus | ''>('');
  const [mo, setMo] = useState<{ phieu: DeNghi | null; key: number } | null>(null);
  const [bao, setBao] = useState<string | null>(null);

  const params = { from: f.from, to: f.to, ...(f.branchCodes && f.branchCodes !== '-' ? { branchCodes: f.branchCodes } : {}) };
  const q = useQuery({ queryKey: ['dndc', 'list', params], queryFn: () => dnApi.list(params) });
  const all = q.data ?? [];
  const rows = trangThai ? all.filter((r) => r.status === trangThai) : all;
  const lamMoi = () => qc.invalidateQueries({ queryKey: ['dndc'] });
  // [2026-12-15 07:58 AM Võ Hoàng] PHASE-047 — S047-37: Trạng thái trong ngăn Bộ lọc; ô tích chọn dòng (đóng góp)
  const bl = useBoLoc<{ trangThai: DnStatus | '' }>({ trangThai }, (v) => setTrangThai(v.trangThai), { trangThai: '' });
  const ch = useChonDong(rows, (r) => r.id);

  const act = useMutation({
    mutationFn: async (p: { kind: 'duyet' | 'tao' | 'reject' | 'cancel'; r: DeNghi; reason?: string }) => {
      if (p.kind === 'duyet') { await dnApi.duyet(p.r); return `Đã duyệt đề nghị ${p.r.docNo} — chưa lập phiếu chuyển kho`; }
      if (p.kind === 'tao') {
        const daDuyet = p.r.status === 'approved';
        const x = await dnApi.taoPhieu(p.r);
        nav(chuyenKhoUrl(String(x.transfer.id))); // mở phiếu nháp ở KHO01 để sửa rồi Duyệt xuất
        return `${daDuyet ? '' : `Đã duyệt ${p.r.docNo}, `}lập phiếu chuyển kho nháp ${x.transfer.docNo}`;
      }
      if (p.kind === 'reject') { await dnApi.reject(p.r, p.reason ?? ''); return `Đã từ chối đề nghị ${p.r.docNo}`; }
      await dnApi.cancel(p.r); return `Đã huỷ đề nghị ${p.r.docNo}`;
    },
    onSuccess: (m) => { setBao(m); void lamMoi(); },
  });
  const duyet = async (r: DeNghi) => {
    if (await hoiXacNhan({ tieuDe: `Duyệt đề nghị ${r.docNo}`, noiDung: 'Đề nghị chuyển sang Đã duyệt, chưa lập phiếu chuyển kho. Người có quyền lập phiếu chuyển kho bấm Tạo phiếu chuyển kho sau.', dongY: 'Duyệt' }))
      act.mutate({ kind: 'duyet', r });
  };
  const taoPhieu = async (r: DeNghi) => { if (await hoiXacNhan(hoiTaoPhieu(r, r.status === 'pending'))) act.mutate({ kind: 'tao', r }); };
  const tuChoi = async (r: DeNghi) => {
    const l = await hoiNhap({ tieuDe: `Từ chối đề nghị ${r.docNo}`, nhan: 'Lý do (gửi lại người lập)', toiThieu: 5, dongY: 'Từ chối', nguyHiem: true });
    if (l !== null) act.mutate({ kind: 'reject', r, reason: l });
  };
  const huy = async (r: DeNghi) => {
    if (await hoiXacNhan({ tieuDe: `Huỷ đề nghị ${r.docNo}`, noiDung: 'Đề nghị đang chờ duyệt sẽ chuyển sang Đã huỷ, giữ để tra cứu.', dongY: 'Huỷ đề nghị', huy: 'Không', nguyHiem: true }))
      act.mutate({ kind: 'cancel', r });
  };
  const moPhieu = (phieu: DeNghi | null) => { act.reset(); setBao(null); setMo({ phieu, key: Date.now() }); };

  const mot = ch.so === 1 ? ch.daChon[0] : undefined;
  const motCho = mot?.status === 'pending';
  const motDaDuyet = mot?.status === 'approved' && !mot.transfer;
  const cols: Column<DeNghi>[] = [
    { key: 'docDate', header: 'Ngày đề nghị', type: 'date', width: 100 },
    { key: 'docNo', header: 'Số đề nghị', type: 'code', width: 165 },
    { key: 'from', header: 'Chi nhánh đề nghị', title: 'Chi nhánh · kho xuất hàng', type: 'code', width: 150, value: (r) => [r.branchCode, r.warehouseCode].filter(Boolean).join(' · ') },
    { key: 'to', header: 'Chi nhánh nhận', width: 190, value: (r) => [r.toBranchCode, r.toBranchName].filter(Boolean).join(' — ') },
    { key: 'toWarehouseCode', header: 'Kho nhập', title: 'Kho của chi nhánh nhận; trống = kho mặc định', type: 'code', width: 100 },
    { key: 'totalItems', header: 'Số mã', type: 'number', width: 70, sum: true },
    // Dòng Cộng không tính đề nghị đã huỷ / bị từ chối.
    { key: 'totalQty', header: 'Tổng số lượng', title: 'Đơn vị tính tồn kho', type: 'number', width: 100,
      footerValue: (rs) => rs.reduce((t, r) => t + (r.status === 'cancelled' || r.status === 'rejected' ? 0 : r.totalQty), 0) },
    { key: 'status', header: 'Trạng thái', width: 140, value: (r) => DN_STATUS[r.status] ?? r.status,
      render: (r) => <span className={`badge ${DN_BADGE[r.status] ?? 'badge-gray'}`} title={r.status === 'rejected' ? r.rejectReason ?? undefined : r.status === 'cancelled' ? r.cancelReason ?? undefined : undefined}>{DN_STATUS[r.status] ?? r.status}</span> },
    { key: 'transfer', header: 'Phiếu chuyển kho', title: 'Phiếu KHO01 lập khi duyệt', type: 'code', width: 125, value: (r) => r.transfer?.docNo ?? '' },
    { key: 'source', header: 'Nơi lập', width: 85, value: (r) => (r.source === 'pos' ? 'Máy bán' : 'Kế toán') },
    { key: 'createdByName', header: 'Người lập', width: 130 },
    { key: 'decidedByName', header: 'Người xử lý', title: 'Người duyệt / từ chối / huỷ', width: 130 },
    { key: 'note', header: 'Ghi chú', width: 220, value: (r) => [r.note, r.rejectReason && `Từ chối: ${r.rejectReason}`].filter(Boolean).join(' · ') },
    { key: 'staffName', header: 'Nhân viên', width: 120, hidden: true },
    { key: 'reasonCode', header: 'Lý do', type: 'code', width: 90, hidden: true },
    { key: 'action', header: 'Chức năng', width: 90, ghim: 'phai', noFilter: true, noSort: true, noExport: true, value: () => '', render: (r) => {
      const cho = r.status === 'pending';
      const muc: ReactNode[] = [];
      const daDuyet = r.status === 'approved' && !r.transfer;
      if (cho && tt.approve) muc.push(<button key="duyet" type="button" className="ct-dong-muc" disabled={act.isPending} title="Duyệt đề nghị — chưa lập phiếu chuyển kho" onClick={() => void duyet(r)}>Duyệt</button>);
      // Quyền Lập phiếu chuyển kho (KHO01) máy chủ kiểm khi bấm; thiếu thì báo lỗi rõ.
      if ((cho || daDuyet) && tt.approve) muc.push(<button key="tao" type="button" className="ct-dong-muc" disabled={act.isPending} title="Lập phiếu chuyển kho KHO01 nháp, mở ở Chuyển kho để sửa rồi Ghi và duyệt xuất" onClick={() => void taoPhieu(r)}>{cho ? 'Duyệt kiêm tạo phiếu chuyển kho' : 'Tạo phiếu chuyển kho'}</button>);
      if ((cho || daDuyet) && tt.approve) muc.push(<button key="tc" type="button" className="ct-dong-muc" disabled={act.isPending} title="Từ chối đề nghị (lý do bắt buộc)" onClick={() => void tuChoi(r)}>Từ chối</button>);
      if (cho && tt.create) muc.push(<button key="huy" type="button" className="ct-dong-muc" disabled={act.isPending} title="Huỷ đề nghị đang chờ duyệt" onClick={() => void huy(r)}>Huỷ đề nghị</button>);
      if (r.transfer) muc.push(<button key="ck" type="button" className="ct-dong-muc" title={`Mở phiếu chuyển kho ${r.transfer.docNo} ở KHO01 — nháp thì sửa / Duyệt xuất, đã xuất thì theo dõi nhận hàng`} onClick={() => nav(chuyenKhoUrl(r.transfer!.id))}>Mở phiếu chuyển kho</button>);
      return <ChucNangDong chinh={cho && tt.create ? 'Sửa' : 'Xem'} onChinh={() => moPhieu(r)} phu={muc.length ? <>{muc}</> : undefined} />;
    } },
  ];

  return (
    <>
      <PageHeader title="Đề nghị điều chuyển" code="KHO04" />
      <div className="card">
        <ThanhDanhSach lamMoi={() => void q.refetch()} bang={nb}
          chiNhanh={{ value: f.branchCodes, onChange: (branchCodes) => setF((o) => ({ ...o, branchCodes })) }}
          ky={{ from: f.from, to: f.to, onChange: (from, to) => setF((o) => ({ ...o, from, to })) }}
          /* [2026-12-15 07:58 AM Võ Hoàng] PHASE-047 — S047-37: chip Trạng thái → Bộ lọc; việc của cột Chức năng có thêm ở thanh Đã chọn (chọn một dòng) (đóng góp) */
          them={tt.create ? { chinh: { key: 'moi', label: 'Đề nghị điều chuyển', onClick: () => moPhieu(null) }, luaChon: [] } : undefined}
          boLoc={bl.boLoc(<div className="field"><label>Trạng thái</label>
            <select className="select input" value={bl.nhap.trangThai} onChange={(e) => bl.dat('trangThai', e.target.value as DnStatus | '')}>
              <option value="">Tất cả ({all.length})</option>
              {(Object.keys(DN_STATUS) as DnStatus[]).map((k) => <option key={k} value={k}>{DN_STATUS[k]} ({all.filter((r) => r.status === k).length})</option>)}
            </select></div>)}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={!mot} title={mot ? undefined : 'Chọn đúng một dòng'} onClick={() => mot && moPhieu(mot)}>{motCho && tt.create ? 'Sửa' : 'Xem'}</button>
            {tt.approve && <button type="button" className="btn btn-sm" disabled={act.isPending || !motCho} title="Duyệt đề nghị — chưa lập phiếu chuyển kho (chọn một đề nghị chờ duyệt)" onClick={() => mot && void duyet(mot)}>Duyệt</button>}
            {/* Quyền Lập phiếu chuyển kho (KHO01) máy chủ kiểm khi bấm; thiếu thì báo lỗi rõ. */}
            {tt.approve && <button type="button" className="btn btn-sm" disabled={act.isPending || !(motCho || motDaDuyet)} title="Lập phiếu chuyển kho KHO01 nháp, mở ở Chuyển kho để sửa rồi Ghi và duyệt xuất" onClick={() => mot && void taoPhieu(mot)}>{motCho ? 'Duyệt kiêm tạo phiếu chuyển kho' : 'Tạo phiếu chuyển kho'}</button>}
            {tt.approve && <button type="button" className="btn btn-sm" disabled={act.isPending || !(motCho || motDaDuyet)} title="Từ chối đề nghị (lý do bắt buộc)" onClick={() => mot && void tuChoi(mot)}>Từ chối</button>}
            {tt.create && <button type="button" className="btn btn-sm" disabled={act.isPending || !motCho} style={{ color: '#d92d20' }} title="Huỷ đề nghị đang chờ duyệt" onClick={() => mot && void huy(mot)}>Huỷ đề nghị</button>}
            {mot?.transfer && <button type="button" className="btn btn-sm" title={`Mở phiếu chuyển kho ${mot.transfer.docNo} ở KHO01 — nháp thì sửa / Duyệt xuất, đã xuất thì theo dõi nhận hàng`} onClick={() => nav(chuyenKhoUrl(mot.transfer!.id))}>Mở phiếu chuyển kho</button>}
          </>}} />
        {bao && <div className="alert alert-ok" role="status" style={{ margin: '6px 0' }}>{bao}</div>}
        <ErrorBox error={q.error ? errorText(q.error) : act.error ? errorText(act.error) : null} />
        {q.isLoading ? <Loading /> : (
          <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="kho04-de-nghi-v2" exportName={`de-nghi-dieu-chuyen-${f.from}-${f.to}`}
            rows={rows} rowKey={(r) => r.id} onRowDoubleClick={(r) => moPhieu(r)} rowClassName={(r) => lopDong(r.status)}
            emptyText="Chưa có đề nghị điều chuyển trong khoảng này" columns={[ch.cot, ...cols]} />
        )}
      </div>
      {mo && (
        <DeNghiForm key={mo.key} phieu={mo.phieu} chiNhanhLoc={f.branchCodes} onClose={() => setMo(null)}
          onDone={(p, m) => { setBao(m); void lamMoi(); setMo(p && (p.status === 'pending' || p.status === 'approved') ? { phieu: p, key: Date.now() } : null); }} />
      )}
    </>
  );
}
