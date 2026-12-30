/**
 * NSU14 Đổi số tài khoản nhận lương (PHASE-044 G03): yêu cầu đổi số tài khoản gửi từ hồ sơ nhân viên (NSU02) — duyệt, từ chối, huỷ; lọc trạng thái
 * để xem lịch sử đổi. Người gửi không tự duyệt (máy chủ chặn NS_STK_SOD); duyệt xong hồ sơ mới đổi số và chi chuyển khoản bị chặn trong số ngày
 * cài đặt ở NSU09.
 */
// [2026-12-16 09:32 AM khanhtd] PHASE-044 — G03 (S044-16): yêu cầu đổi số tài khoản, duyệt / từ chối / huỷ (đóng góp)
// [2026-12-16 09:59 AM khanhtd] PHASE-044 — G03: tách khung trong NSU02 thành màn riêng NSU14 trên menu, thêm lọc trạng thái (đóng góp)
// [2026-12-16 02:17 PM khanhtd] PHASE-044 — khuôn MH11 (BIZCITY-EXTENSION §3g): ThanhDanhSach thay FilterLayout + catalog-toolbar; Trạng thái vào Bộ lọc;
//   Duyệt / Từ chối / Huỷ vào thanh "Đã chọn N" (useChonDong); bảng gọn sát mép (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, PageHeader, ThanhDanhSach, errorText, useApi, useBoLoc, useCan, useKhoaQuyen, useChonDong, useNutBang, useQuery, useQueryClient } from '@ketoan/ui-kit';
import { M, P, type BankChange } from '../lib';

type StatusFilter = BankChange['status'] | 'all';

export function DoiStkPage() {
  const api = useApi();
  const can = useCan();
  const khoa = useKhoaQuyen(); // [2026-12-29 09:38 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút luôn hiện, thiếu quyền thì khoá kèm lý do (đóng góp)
  const qc = useQueryClient();
  const [branches, setBranches] = useState('');
  const [status, setStatus] = useState<StatusFilter>('submitted');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const list = useQuery({
    queryKey: ['nhan-su', 'so-tai-khoan', branches, status],
    queryFn: () => api.get<{ items: BankChange[] }>(`${M}/so-tai-khoan`, { status: status === 'all' ? undefined : status, branchCodes: branches || undefined }),
  });
  const rows = list.data?.items ?? [];
  const nb = useNutBang();
  const ch = useChonDong(rows, (r) => r.id);
  const sel = ch.so === 1 ? ch.daChon[0]! : null;
  const pending = sel?.status === 'submitted';
  const bl = useBoLoc({ status }, (v) => { setStatus(v.status); ch.boChon(); }, { status: 'submitted' as StatusFilter });

  async function act(verb: 'duyet' | 'tu-choi' | 'huy') {
    if (!sel) return;
    let reason: string | undefined;
    if (verb !== 'duyet') {
      reason = window.prompt(verb === 'tu-choi' ? `Lý do từ chối đổi số tài khoản của ${sel.employeeCode}` : `Lý do huỷ yêu cầu của ${sel.employeeCode}`)?.trim();
      if (!reason) return;
    }
    setBusy(true); setError(null); setNotice(null);
    try {
      await api.post(`${M}/so-tai-khoan/${sel.id}/${verb}`, { version: sel.version, ...(reason ? { reason } : {}) });
      setNotice(verb === 'duyet' ? `Đã duyệt — hồ sơ ${sel.employeeCode} đổi sang số mới` : verb === 'tu-choi' ? `Đã từ chối — hồ sơ ${sel.employeeCode} giữ số cũ` : 'Đã huỷ yêu cầu');
      ch.boChon();
      await qc.invalidateQueries({ queryKey: ['nhan-su'] });
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }

  return (
    <div>
      <PageHeader title="Đổi số tài khoản nhận lương" code="NSU14"
        subtitle="Sửa số tài khoản ở hồ sơ nhân viên (NSU02) tạo yêu cầu ở đây; hồ sơ giữ số cũ tới khi người khác duyệt. Duyệt xong, chi chuyển khoản vào số mới bị chặn vài ngày (NSU09)." />
      <ErrorBox error={error ?? (list.error ? errorText(list.error) : null)} />
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      <div className="card">
        <ThanhDanhSach lamMoi={() => void list.refetch()} bang={nb}
          chiNhanh={{ value: branches, onChange: setBranches }}
          boLoc={bl.boLoc(
            <label>Trạng thái <select className="input" value={bl.nhap.status} onChange={(e) => bl.dat('status', e.target.value as StatusFilter)} title="Lọc theo trạng thái yêu cầu">
              <option value="submitted">Chờ duyệt</option><option value="approved">Đã duyệt</option><option value="rejected">Đã từ chối</option>
              <option value="cancelled">Đã huỷ</option><option value="all">Tất cả (lịch sử)</option>
            </select></label>,
          )}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm btn-primary" disabled={(!pending || busy) || !!khoa(P.stkDuyet)} title={khoa(P.stkDuyet) ?? "Duyệt: hồ sơ đổi sang số mới; người gửi không tự duyệt"} onClick={() => void act('duyet')}>Duyệt</button>
            <button type="button" className="btn btn-sm" disabled={(!pending || busy) || !!khoa(P.stkDuyet)} title={khoa(P.stkDuyet) ?? "Từ chối kèm lý do; hồ sơ giữ số cũ"} onClick={() => void act('tu-choi')}>Từ chối</button>
            <button type="button" className="btn btn-sm" disabled={(!pending || busy) || !!khoa(P.nvSua)} title={khoa(P.nvSua) ?? "Huỷ yêu cầu gửi nhầm"} onClick={() => void act('huy')}>Huỷ yêu cầu</button>
          </> }} />
        <DataGrid<BankChange> gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} rowKey={(r) => r.id} storageKey="nhan-su-doi-stk" exportName="doi-so-tai-khoan"
          emptyText="Không có yêu cầu."
          columns={[
            ch.cot,
            { key: 'employeeCode', header: 'Mã NV', type: 'code', width: 100 },
            { key: 'employeeName', header: 'Họ tên', width: 180 },
            { key: 'branchCode', header: 'Chi nhánh', type: 'code', width: 90 },
            { key: 'old', header: 'Số cũ', width: 200, value: (r) => [r.oldAccount, r.oldBank].filter(Boolean).join(' — ') },
            { key: 'new', header: 'Số mới', width: 200, value: (r) => [r.newAccount, r.newBank].filter(Boolean).join(' — ') || '(bỏ số tài khoản)' },
            { key: 'statusLabel', header: 'Trạng thái', width: 110 },
            { key: 'createdAt', header: 'Lúc gửi', type: 'date', width: 110 },
            { key: 'decidedReason', header: 'Lý do / ghi chú', width: 200 },
          ]} />
      </div>
    </div>
  );
}
