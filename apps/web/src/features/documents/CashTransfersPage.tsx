/**
 * Chuyển tiền nội bộ (Q2, phân hệ Quỹ) — như màn Q2 "Chuyển tiền nội bộ" / frmApproveChuyenTienShowroom của HTsoft.
 * Phiếu lập ở hệ thống bán hàng (POS), tới đây ở trạng thái "đã chuyển": nơi chuyển đã ghi Nợ 11319 / Có tiền.
 * Nhân viên cửa hàng KHÔNG xác nhận: kế toán đối chiếu quỹ / sao kê nơi nhận rồi tích chọn, bấm "Xác nhận đã nhận tiền"
 * → ghi bút toán nơi nhận (Nợ tiền nơi nhận / Có 11319). Xác nhận nhầm thì mở phiếu, bấm "Bỏ xác nhận".
 *   thẻ Chờ xác nhận : chưa xác nhận, hoặc xác nhận cũ hết hiệu lực (phiếu đổi số tiền / nơi nhận / ngân hàng nhận);
 *   thẻ Đã xác nhận : kế toán đã xác nhận (hoặc nguồn đã báo nhận);
 *   thẻ Tất cả.
 * Tổng tiền thẻ Chờ xác nhận = tiền đang trên đường (số dư 11319) của các phiếu trong kỳ.
 * In: tích các phiếu (thẻ nào cũng được), bấm In — phiếu chuyển tiền A5, uỷ nhiệm chi (CashTransferPrint.tsx).
 */
// [2026-12-15 11:47 AM Võ Hoàng] PHASE-047 — S047-42: khuôn MH11 (§3g) — bỏ bảng lọc trái + thanh nút tự dựng; thẻ TheDanhSach + một ThanhDanhSach: Kỳ · Chi nhánh (áp ngay) ‖ Làm mới · Xuất · In · Cột · Hướng dẫn;
//   Xác nhận đã nhận tiền / In phiếu trên thanh "Đã chọn N" (useChonDong); kỳ mặc định tháng này (đóng góp)
import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCheck } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { dateTime, defaultTo, periodFrom, num } from '@/lib/format';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Loading, StatusBadge } from '@/components/ui';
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
}
type Tab = 'waiting' | 'confirmed' | 'all';

const RECEIPT_TEXT: Record<Receipt, string> = {
  waiting: 'Chờ kế toán xác nhận',
  invalid: 'Cần xác nhận lại (phiếu đã đổi)',
  confirmed: 'Kế toán đã xác nhận',
  source: 'Nguồn đã báo nhận',
};

export function CashTransfersPage() {
  const { can } = useAuth();
  const canWrite = can('documents:write');
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('waiting');
  const [f, setF] = useState({ from: periodFrom(), to: defaultTo(), branchCodes: '' });
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const nb = useNutBang();
  const nut = useScreenActions('quy.cn-phieu-chuyen-tien');
  const [lap, setLap] = useState(false);

  const q = useQuery({
    queryKey: ['cash-transfers', f, tab],
    queryFn: () => api.get<Row[]>('/api/v1/documents/cash-transfers', { ...f, receipt: tab }),
    placeholderData: keepPreviousData,
  });
  const rows = q.data ?? [];
  const ch = useChonDong(rows, (r) => r.id);
  const set = (patch: Partial<typeof f>) => { setF((x) => ({ ...x, ...patch })); ch.boChon(); };
  const picked = ch.daChon.filter((r) => r.receipt === 'waiting' || r.receipt === 'invalid');
  const toPrint = ch.daChon;
  const banks = useBankAccounts().data ?? [];
  const sheetOf = (r: Row): CashTransferSheet => ({
    ...r, fromBank: r.fromBankCode ? banks.find((b) => b.code === r.fromBankCode) : undefined, toBank: r.toBankCode ? banks.find((b) => b.code === r.toBankCode) : undefined,
  });

  const confirm = useMutation({
    mutationFn: (ids: string[]) => api.post<{ confirmed: number; errors: { id: string; message: string }[] }>('/api/v1/documents/confirm-receipts', { ids }),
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
      confirm.mutate(picked.map((r) => r.id));
    }
  };

  const bank = (code: string, method: string) => (code ? `NH ${code}` : method === 'TM' ? 'Tiền mặt' : method);
  // Cột tích (ch.cot): tích để xác nhận (chỉ phiếu chờ / cần xác nhận lại được xác nhận) hoặc để in (phiếu nào cũng được).
  const columns: Column<Row>[] = [
    ch.cot,
    { key: 'docDate', header: 'Ngày chuyển', type: 'date' },
    { key: 'docNo', header: 'Số chứng từ', type: 'code', render: (r) => <>{r.docNo}{r.version > 1 ? <span className="muted"> (v{r.version})</span> : null}</> },
    { key: 'from', header: 'Chuyển từ', value: (r) => `${r.fromBranchCode} ${r.fromBranchName}` },
    { key: 'fromBank', header: 'Rút từ', value: (r) => bank(r.fromBankCode, r.fromMethodCode) },
    { key: 'to', header: 'Chuyển đến', value: (r) => `${r.toBranchCode} ${r.toBranchName}` },
    { key: 'toBank', header: 'Nộp vào', value: (r) => bank(r.toBankCode, r.toMethodCode) },
    { key: 'reasons', header: 'Lý do chi / thu', value: (r) => [r.reasonCode, r.toReasonCode].filter(Boolean).join(' / ') },
    { key: 'total', header: 'Số tiền', type: 'money', sum: true },
    {
      key: 'receipt', header: 'Nhận tiền', value: (r) => RECEIPT_TEXT[r.receipt],
      render: (r) => <span className={r.receipt === 'confirmed' || r.receipt === 'source' ? 'text-ok' : r.receipt === 'invalid' ? 'text-bad' : 'text-warn'}>{RECEIPT_TEXT[r.receipt]}</span>,
    },
    { key: 'confirmedBy', header: 'Kế toán xác nhận', value: (r) => (r.confirmedBy ? `${r.confirmedBy} · ${dateTime(r.confirmedAt)}` : '') },
    { key: 'status', header: 'Định khoản', value: (r) => r.status, render: (r) => <span title={r.errorMessage ?? ''}><StatusBadge status={r.status} /></span> },
    { key: 'description', header: 'Diễn giải' },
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
        {q.isLoading ? <Loading /> : (
          <DataGrid gon storageKey="q2-cash-transfers" rows={rows} rowKey={(r) => r.id} onRowClick={(r) => setOpenId(r.id)} columns={columns} exportName={`Q2-phieu-chuyen-tien-${f.from}-${f.to}`}
            exportRef={nb.xuat} columnsRef={nb.cot}
            emptyText={tab === 'waiting' ? 'Không có phiếu chuyển tiền nào chờ xác nhận trong kỳ' : 'Không có phiếu chuyển tiền trong kỳ'} />
        )}
      </div>
      {openId && <DocumentDetail id={openId} onClose={() => setOpenId(null)} />}
      {lap && <PhieuChuyenTienForm onClose={() => setLap(false)} onSaved={(docNo) => { setNotice(`Đã lập phiếu chuyển tiền ${docNo}.`); void qc.invalidateQueries({ queryKey: ['cash-transfers'] }); }} />}
    </>
  );
}
