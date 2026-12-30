/**
 * Chuyển tiền nội bộ (Q2, phân hệ Quỹ).
 * Phiếu lập ở hệ thống bán hàng (POS), tới đây ở trạng thái "đã chuyển": nơi chuyển đã ghi Nợ 11319 / Có tiền.
 * Nhân viên cửa hàng KHÔNG xác nhận: kế toán đối chiếu quỹ / sao kê nơi nhận rồi tích chọn, bấm "Xác nhận đã nhận tiền"
 * → ghi bút toán nơi nhận (Nợ tiền nơi nhận / Có 11319). Xác nhận nhầm thì mở phiếu, bấm "Bỏ xác nhận".
 *   thẻ Chờ xác nhận : chưa xác nhận, hoặc xác nhận cũ hết hiệu lực (phiếu đổi số tiền / nơi nhận / ngân hàng nhận);
 *   thẻ Đã xác nhận : kế toán đã xác nhận (hoặc nguồn đã báo nhận);
 *   thẻ Tất cả.
 * Tổng tiền thẻ Chờ xác nhận = tiền đang trên đường (số dư 11319) của các phiếu trong kỳ.
 * In: tích các phiếu (thẻ nào cũng được), bấm In — phiếu chuyển tiền A5, uỷ nhiệm chi (CashTransferPrint.tsx).
 */
// [2026-12-24 06:30 PM Nguyễn Văn Thủy] LOAI-TRU — Q2 chuẩn hoá: danh sách qua GET /api/v1/quy/chuyen-tien (mục đích, người chuyển, tìm nhanh, dòng tổng), cột theo nghiệp vụ,
//   dòng chờ xác nhận nền vàng nhạt + chú thích màu, nút "Xác nhận đã nhận" trên từng dòng (bên nhận) mở hộp có số tiền + ngày nhận (đóng góp)
// [2026-12-15 11:47 AM Võ Hoàng] PHASE-047 — S047-42: khuôn MH11 (§3g) — bỏ bảng lọc trái + thanh nút tự dựng; thẻ TheDanhSach + một ThanhDanhSach: Kỳ · Chi nhánh (áp ngay) ‖ Làm mới · Xuất · In · Cột · Hướng dẫn;
//   Xác nhận đã nhận tiền / In phiếu trên thanh "Đã chọn N" (useChonDong); kỳ mặc định tháng này (đóng góp)
import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCheck } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { date, defaultTo, periodFrom, num, today } from '@/lib/format';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Field, Loading, Modal, StatusBadge } from '@/components/ui';
import { NgayInput } from '@/components/NgayInput';
import { useBoLoc } from '@/components/khung/LocGon';
import '@/phan-he/mua-hang/mua-hang.css';
import { DataGrid, type Column } from '@/components/DataGrid';
import { TheDanhSach, ThanhDanhSach, useChonDong, useNutBang } from '@/components/khung';
import { DocumentDetail } from './DocumentDetail';
import { PrintButton } from '@/components/print';
import { useBankAccounts } from '../catalog/BankAccountsPage';
import { CASH_TRANSFER_TEMPLATES, type CashTransferSheet } from './CashTransferPrint';
// [2026-12-24 07:05 AM Nguyễn Văn Thủy] S048-20 — nút + Thêm lập phiếu chuyển tiền nội bộ (Cấp vốn / Trả nợ nội bộ); nút theo actions màn quy.cn-phieu-chuyen-tien (đóng góp)
import { useScreenActions } from '@/lib/screenActions';
import { PhieuChuyenTienForm } from './PhieuChuyenTienForm';

type Receipt = 'waiting' | 'confirmed' | 'invalid' | 'source';
interface Row {
  id: string; docKey: string; docNo: string; docDate: string; status: string; version: number; postedVersion: number | null; errorMessage: string | null;
  fromBranchCode: string; fromBranchName: string; toBranchCode: string; toBranchName: string;
  fromBankCode: string; toBankCode: string; fromMethodCode: string; toMethodCode: string;
  reasonCode: string; toReasonCode: string; description: string; total: number;
  receipt: Receipt; confirmedBy: string | null; confirmedAt: string | null; confirmNote: string | null;
  purpose: '' | 'funding' | 'settlement'; purposeName: string; creator: string;
}
interface DanhSach { rows: Row[]; totals: { count: number; total: number } }
const cho = (r: Row) => r.receipt === 'waiting' || r.receipt === 'invalid';
type Tab = 'waiting' | 'confirmed' | 'all';

const RECEIPT_TEXT: Record<Receipt, string> = {
  waiting: 'Chờ kế toán xác nhận',
  invalid: 'Cần xác nhận lại (phiếu đã đổi)',
  confirmed: 'Kế toán đã xác nhận',
  source: 'Nguồn đã báo nhận',
};

export function CashTransfersPage() {
  const { can, user } = useAuth();
  const canWrite = can('documents:write');
  /** Bên nhận: chi nhánh nhận nằm trong nơi làm việc của người dùng (null = mọi chi nhánh). */
  const benNhan = (r: Row) => !user?.branches || user.branches.includes(r.toBranchCode);
  const [tim, setTim] = useState('');
  const bl = useBoLoc({ tim }, (v) => setTim(v.tim.trim()), { tim: '' });
  const [xn, setXn] = useState<Row | null>(null);
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('waiting');
  const [f, setF] = useState({ from: periodFrom(), to: defaultTo(), branchCodes: '' });
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const nb = useNutBang();
  const nut = useScreenActions('quy.cn-phieu-chuyen-tien');
  const [lap, setLap] = useState(false);

  const q = useQuery({
    queryKey: ['cash-transfers', f, tab, tim],
    queryFn: () => api.get<DanhSach>('/api/v1/quy/chuyen-tien', { ...f, receipt: tab, ...(tim ? { search: tim } : {}) }),
    placeholderData: keepPreviousData,
  });
  const rows = q.data?.rows ?? [];
  const tong = q.data?.totals ?? { count: 0, total: 0 };
  const ch = useChonDong(rows, (r) => r.id);
  const set = (patch: Partial<typeof f>) => { setF((x) => ({ ...x, ...patch })); ch.boChon(); };
  const picked = ch.daChon.filter(cho);
  const toPrint = ch.daChon;
  const banks = useBankAccounts().data ?? [];
  const sheetOf = (r: Row): CashTransferSheet => ({
    ...r, fromBank: r.fromBankCode ? banks.find((b) => b.code === r.fromBankCode) : undefined, toBank: r.toBankCode ? banks.find((b) => b.code === r.toBankCode) : undefined,
  });

  const confirm = useMutation({
    mutationFn: ({ ids, note = '' }: { ids: string[]; note?: string }) => api.post<{ confirmed: number; errors: { id: string; message: string }[] }>('/api/v1/documents/confirm-receipts', { ids, note }),
    onSuccess: (r) => {
      ch.boChon();
      const bad = r.errors.map((e) => `${rows.find((x) => x.id === e.id)?.docNo ?? e.id}: ${e.message}`);
      setNotice(`Đã xác nhận ${r.confirmed} phiếu.${bad.length ? ` Không xác nhận được ${bad.length} phiếu — ${bad.join('; ')}` : ''}`);
    },
    onSettled: () => { void qc.invalidateQueries(); },
  });
  const doConfirm = () => {
    const sum = picked.reduce((s, r) => s + r.total, 0);
    if (window.confirm(`Xác nhận nơi nhận ĐÃ NHẬN TIỀN của ${picked.length} phiếu, tổng ${num(sum)} đ?\nĐã đối chiếu quỹ / sao kê ngân hàng nơi nhận. Phần mềm sẽ ghi bút toán nơi nhận (Nợ tiền / Có 11319).`)) {
      setNotice(null);
      confirm.mutate({ ids: picked.map((r) => r.id) });
    }
  };

  const bank = (code: string, method: string) => (code ? `NH ${code}` : method === 'TM' ? 'Tiền mặt' : method);
  // Cột tích (ch.cot): tích để xác nhận nhiều phiếu (chỉ phiếu chờ / cần xác nhận lại) hoặc để in (phiếu nào cũng được).
  const columns: Column<Row>[] = [
    ch.cot,
    { key: 'docNo', header: 'Số phiếu', type: 'code', width: 130, render: (r) => <>{r.docNo}{r.version > 1 ? <span className="muted"> (v{r.version})</span> : null}</> },
    { key: 'docDate', header: 'Ngày', type: 'date', width: 95 },
    { key: 'purposeName', header: 'Mục đích', width: 120, title: 'Cấp vốn / Trả nợ nội bộ / Chuyển tiền' },
    { key: 'total', header: 'Số tiền', type: 'money', sum: true, width: 130 },
    { key: 'from', header: 'Từ đơn vị', width: 170, value: (r) => `${r.fromBranchCode} ${r.fromBranchName}` },
    { key: 'to', header: 'Đến đơn vị', width: 170, value: (r) => `${r.toBranchCode} ${r.toBranchName}` },
    { key: 'fromBank', header: 'Từ TK/NH', width: 110, value: (r) => bank(r.fromBankCode, r.fromMethodCode) },
    { key: 'toBank', header: 'Đến TK/NH', width: 110, value: (r) => bank(r.toBankCode, r.toMethodCode) },
    { key: 'creator', header: 'Người chuyển', width: 140 },
    { key: 'confirmedBy', header: 'Người xác nhận', width: 140, value: (r) => r.confirmedBy ?? '' },
    { key: 'confirmedAt', header: 'Ngày xác nhận', width: 105, value: (r) => (r.confirmedAt ? date(r.confirmedAt.slice(0, 10)) : '') },
    { key: 'description', header: 'Diễn giải', width: 220 },
    {
      key: 'receipt', header: 'Nhận tiền', width: 150, value: (r) => RECEIPT_TEXT[r.receipt],
      render: (r) => cho(r) && canWrite && benNhan(r)
        ? <button type="button" className="btn btn-sm" onClick={(e) => { e.stopPropagation(); setNotice(null); setXn(r); }} title={r.receipt === 'invalid' ? RECEIPT_TEXT.invalid : 'Ghi bút toán nơi nhận (Nợ tiền / Có 11319)'}>
            <CheckCheck size={14} className="text-ok" /> Xác nhận đã nhận
          </button>
        : <span className={cho(r) ? (r.receipt === 'invalid' ? 'text-bad' : 'text-warn') : 'text-ok'}>{RECEIPT_TEXT[r.receipt]}</span>,
    },
    { key: 'reasons', header: 'Lý do chi / thu', hidden: true, value: (r) => [r.reasonCode, r.toReasonCode].filter(Boolean).join(' / ') },
    { key: 'status', header: 'Định khoản', hidden: true, value: (r) => r.status, render: (r) => <span title={r.errorMessage ?? ''}><StatusBadge status={r.status} /></span> },
  ];

  return (
    <>
      <PageHeader
        title="Chuyển tiền nội bộ" code="Q2" helpKey="phieu-chuyen-tien"
        subtitle="Chuyển tiền giữa chi nhánh lập ở hệ thống bán hàng; kế toán đối chiếu quỹ / sao kê rồi xác nhận nơi nhận đã nhận tiền"
      />
      <TheDanhSach<Tab>
        ds={[['waiting', 'Chờ xác nhận'], ['confirmed', 'Đã xác nhận'], ['all', 'Tất cả']]}
        chon={tab} onChon={(t) => { setTab(t); ch.boChon(); setNotice(null); }}
      />
      <div className="card" style={{ padding: 0 }}>
        <ThanhDanhSach huongDan="phieu-chuyen-tien"
          them={nut.create ? { chinh: { key: 'ct', label: 'Thêm', onClick: () => { setNotice(null); setLap(true); } }, luaChon: [] } : undefined}
          ky={{ from: f.from, to: f.to, onChange: (from, to) => set({ from, to }) }}
          chiNhanh={{ value: f.branchCodes, onChange: (branchCodes) => set({ branchCodes }) }}
          lamMoi={() => void q.refetch()}
          bang={nb}
          boLoc={bl.boLoc(
            <div className="field"><label>Tìm nhanh</label>
              <input className="input" value={bl.nhap.tim} onChange={(e) => bl.dat('tim', e.target.value)} placeholder="Số phiếu, đơn vị, diễn giải, người chuyển" /></div>,
          )}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
            {canWrite && tab !== 'confirmed' && picked.length > 0 && (
              <button type="button" className="btn btn-sm" disabled={confirm.isPending} onClick={doConfirm} title="Ghi bút toán nơi nhận (Nợ tiền / Có 11319) cho các phiếu đã tích (chờ xác nhận)">
                <CheckCheck size={15} className="text-ok" /> Xác nhận đã nhận tiền {`${picked.length} phiếu (${num(picked.reduce((s, r) => s + r.total, 0))} đ)`}
              </button>
            )}
            <PrintButton small screen="Q2" templates={CASH_TRANSFER_TEMPLATES} title="In các phiếu đã tích" getDocs={() => toPrint.map(sheetOf)} />
            {confirm.isPending && <span className="muted" style={{ marginLeft: 8, fontSize: 12 }}>Đang xác nhận…</span>}
          </> }} />
        {notice && <div className={notice.includes('Không xác nhận') ? 'alert alert-warn' : 'alert alert-ok'} style={{ margin: 8 }}>{notice}</div>}
        <ErrorBox error={q.error ? errorText(q.error) : confirm.error ? errorText(confirm.error) : null} />
        <div className="muted" style={{ display: 'flex', gap: 14, alignItems: 'center', padding: '4px 8px', fontSize: 12 }}>
          <span><span style={{ display: 'inline-block', width: 12, height: 12, background: '#fff8ec', border: '1px solid #f0d9a8', verticalAlign: 'middle', marginRight: 4 }} />Chờ bên nhận xác nhận (tiền đang chuyển, 11319)</span>
          <span>Dòng trắng: đã nhận</span>
          {tim && <span>Đang tìm: <b>{tim}</b></span>}
          <span style={{ marginLeft: 'auto' }}>{tong.count} phiếu · <b>{num(tong.total)}</b> đ</span>
        </div>
        {q.isLoading ? <Loading /> : (
          <DataGrid gon storageKey="q2-cash-transfers-v2" rows={rows} rowKey={(r) => r.id} onRowClick={(r) => setOpenId(r.id)} columns={columns} exportName={`Q2-phieu-chuyen-tien-${f.from}-${f.to}`}
            rowClassName={(r) => (cho(r) ? 'mh-row-warn' : '')} footerLabel={`Cộng ${tong.count} phiếu`}
            exportRef={nb.xuat} columnsRef={nb.cot}
            emptyText={tab === 'waiting' ? 'Không có phiếu chuyển tiền nào chờ xác nhận trong kỳ' : 'Không có phiếu chuyển tiền trong kỳ'} />
        )}
      </div>
      {openId && <DocumentDetail id={openId} onClose={() => setOpenId(null)} />}
      {xn && <XacNhanNhan row={xn} busy={confirm.isPending} onClose={() => setXn(null)}
        onOk={(ngay) => confirm.mutate({ ids: [xn.id], note: `Ngày nhận tiền ${date(ngay)}` }, { onSuccess: () => setXn(null) })} />}
      {lap && <PhieuChuyenTienForm onClose={() => setLap(false)} onSaved={(docNo) => { setNotice(`Đã lập phiếu chuyển tiền ${docNo}.`); void qc.invalidateQueries({ queryKey: ['cash-transfers'] }); }} />}
    </>
  );
}

/** Hộp xác nhận một phiếu: số tiền, nơi nhận, ngày nhận tiền (ghi vào ghi chú xác nhận). */
function XacNhanNhan({ row, busy, onClose, onOk }: { row: Row; busy: boolean; onClose: () => void; onOk: (ngay: string) => void }) {
  const [ngay, setNgay] = useState(today());
  const [loi, setLoi] = useState<string | null>(null);
  const ghi = () => {
    if (!ngay) { setLoi('Chọn ngày nhận tiền'); return; }
    if (ngay < row.docDate) { setLoi('Ngày nhận không trước ngày chuyển'); return; }
    onOk(ngay);
  };
  return (
    <Modal small title={`Xác nhận đã nhận tiền — ${row.docNo}`} onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>Huỷ</button><button type="button" className="btn btn-primary" disabled={busy} onClick={ghi}>Xác nhận đã nhận</button></>}>
      <div style={{ marginBottom: 8 }}>
        <div>Số tiền: <b>{num(row.total)} đ</b></div>
        <div>Từ {row.fromBranchCode} {row.fromBranchName} → <b>{row.toBranchCode} {row.toBranchName}</b></div>
        <div className="muted">Đã đối chiếu quỹ / sao kê nơi nhận. Phần mềm ghi bút toán nơi nhận (Nợ tiền / Có 11319).</div>
      </div>
      <Field label="Ngày nhận tiền" error={loi}><NgayInput className="input" value={ngay} onValueChange={(v) => { setNgay(v); setLoi(null); }} /></Field>
    </Modal>
  );
}
