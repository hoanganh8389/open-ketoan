/**
 * Danh mục ngân hàng (DM09): Mã ngân hàng · Tên ngân hàng · Số TK · Ghi chú · Tài khoản hạch toán 112 chi tiết (Địa chỉ, Điện thoại, Chủ TK, Người liên lạc ẩn mặc định).
 * [2026-11-17 kiennt] "TK kế toán" → "Tài khoản hạch toán"; bốn cột liên hệ ẩn mặc định (đóng góp)
 * Hình thức thanh toán chuyển khoản trỏ về tài khoản ngân hàng; phiếu báo nợ / báo có hiện tên ngân hàng ở ô tài khoản tiền;
 * sổ tiền gửi (ACC56) lọc theo từng tài khoản ngân hàng.
 */
import { useMaTrung } from '@/lib/maTrung';
import { useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { useAuth, useQuyenMan } from '@/lib/auth';
import { useMaLoi } from '@/components/QuyTacDanhMuc';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Field, Loading, Modal, useViewAgain } from '@/components/ui';
// [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: khuôn MH11 (§3g) — ThanhDanhSach + cột tích chọn thay CatalogToolbar; Thùng rác vào Bộ lọc (đóng góp)
import { ThanhDanhSach, useBoLoc, useChonDong, useNutBang } from '@/components/khung';
import { nhapLoai } from '@/lib/nhapExcel';
import { NhapExcelWizard } from '@/components/NhapExcelWizard';
import { OXemThungRac, useThungRacDanhSach } from './thungRacDanhSach';
import { DataGrid, type Column } from '@/components/DataGrid';
import { AccountPicker } from '@/components/pickers';
import { useBranches, BranchPicker } from '@/components/filters';
import { useT } from '@bizcity/web-shell/i18n';

export interface BankAccount {
  code: string; bankName: string; bankBranch: string; accountNo: string; holder: string; accountCode: string; accountName: string; bankAddress: string; bankPhone: string; contact: string;
  branchCode: string | null; currency: string; note: string; isActive: boolean;
}

export const useBankAccounts = (enabled = true) =>
  useQuery({ queryKey: ['bank-accounts'], queryFn: () => api.get<BankAccount[]>('/api/v1/bank-accounts'), staleTime: 60_000, enabled });

export function BankAccountsPage() {
  // [2026-12-15 10:21 AM Võ Hoàng] PHASE-047 — S047-38: nút "Mã lỗi" rời dòng tiêu đề (bị ẩn theo §3g) thành mục "Mã lỗi…" của Thêm ▾ (useMaLoi); người chỉ xem vẫn mở được (đóng góp)
  const maLoi = useMaLoi({ entity: 'bank', logEntity: 'bank-accounts', ten: 'tài khoản ngân hàng' });
  const { can } = useAuth();
  const qm_canWrite = useQuyenMan(); const canWrite = qm_canWrite.co('update');
  const q = useBankAccounts();
  const [editing, setEditing] = useState<(Partial<BankAccount> & { isNew?: boolean }) | null>(null);
  const [nhapExcel, setNhapExcel] = useState(false);
  const nb = useNutBang();
  const rows = q.data ?? [];
  // [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: Sửa / Nhân bản / Sổ tiền gửi / Xoá thành việc trên dòng đã tích; Thùng rác = Bộ lọc "Đã xoá" (đóng góp)
  const ch = useChonDong(rows, (b) => b.code);
  const tr = useThungRacDanhSach('bank-accounts', 'Tài khoản ngân hàng');
  const bl = useBoLoc({ xem: tr.xem }, (v) => { tr.setXem(v.xem); ch.boChon(); }, { xem: 'dung' as const });
  const mot = ch.so === 1 ? ch.daChon[0]! : null;
  // [2026-11-26 11:20 AM Nguyễn Văn Thủy] DM — DM-007 danh mục ngân hàng liên kết tới báo cáo: chọn tài khoản → mở Sổ tiền gửi (ACC56) đúng TK hạch toán của nó (đóng góp)
  const nav = useNavigate();
  const moSo = (b: BankAccount | null) => b?.accountCode && nav(`/quy/so-tien-gui?account=${encodeURIComponent(b.accountCode)}`);
  return (
    <>
      <PageHeader title="Ngân hàng" code="DM09" subtitle="Tài khoản ngân hàng; mỗi tài khoản gắn một tài khoản hạch toán 112 chi tiết" helpKey="hinh-thuc-thanh-toan" />
      {maLoi.hop}
      <div className="card">
        {/* [2026-12-15 07:45 AM Võ Hoàng] PHASE-047 — S047-37: Thêm · Làm mới · Nhập Excel · Xuất Excel · In · Bộ lọc (Đang dùng / Đã xoá) · Cột · Hướng dẫn (đóng góp) */}
        <ThanhDanhSach huongDan="hinh-thuc-thanh-toan"
          them={{ chinh: { key: 'them', label: 'Thêm tài khoản ngân hàng', onClick: () => setEditing({ isNew: true, isActive: true, currency: 'VND' }) }, luaChon: [maLoi.luaChon] }}
          lamMoi={() => { void q.refetch(); void tr.refetch(); }}
          // [2026-11-18 10:40 AM kiennt] NT-DM-005 — nút Nhập Excel (khứ hồi với tệp Xuất) (đóng góp)
          nhapExcel={() => setNhapExcel(true)}
          bang={nb}
          boLoc={bl.boLoc(<OXemThungRac value={bl.nhap.xem} onChange={(v) => bl.dat('xem', v)} so={tr.so} />)}
          chon={tr.dangXoa ? tr.chon : { so: ch.so, boChon: ch.boChon, thaoTac: <>
            <button type="button" className="btn btn-sm" disabled={(!mot) || !!qm_canWrite.lyDo('update')} title={qm_canWrite.lyDo('update') ?? (mot ? 'Mở để sửa' : 'Chọn đúng một dòng để sửa')} onClick={() => mot && setEditing(mot)}>Sửa</button>
            {/* [2026-11-18 01:40 PM kiennt] NT-DM-006 — nút Nhân bản (đóng góp) */}
            <button type="button" className="btn btn-sm" disabled={(!mot) || !!qm_canWrite.lyDo('create')} title={qm_canWrite.lyDo('create') ?? (mot ? 'Nhân bản: thêm mục mới chép thông tin dòng đang chọn (mã để trống)' : 'Chọn đúng một dòng để nhân bản')}
              onClick={() => mot && setEditing({ ...mot, code: '', accountNo: '', accountCode: '', isNew: true, isActive: true })}>Nhân bản</button>
            <button type="button" className="btn btn-sm" disabled={!mot?.accountCode} onClick={() => moSo(mot)} title={mot ? `Mở Sổ tiền gửi ngân hàng (ACC56) của TK ${mot.accountCode} — ${mot.bankName}` : 'Chọn đúng một tài khoản ngân hàng để xem sổ tiền gửi'}>Sổ tiền gửi</button>
            {tr.nutXoa(ch.daChon.map((b) => ({ key: b.code, label: b.bankName })), ch.so === rows.length, ch.boChon)}
          </> }} />
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {tr.dangXoa ? tr.luoi(nb) : q.isLoading ? <Loading /> : (
          <DataGrid gon columnsRef={nb.cot} storageKey="dm09-v2" exportName="ngan-hang" groupable exportRef={nb.xuat} rows={rows} rowKey={(b) => b.code}
            onRowDoubleClick={(b) => canWrite && setEditing(b)} rowClassName={(b) => (b.isActive ? '' : 'muted')} footerLabel={false}
            columns={[
              ch.cot,
              { key: 'code', header: 'Mã ngân hàng', type: 'code', width: 120 },
              { key: 'bankName', header: 'Tên ngân hàng', width: 260 },
              { key: 'bankAddress', header: 'Địa chỉ', width: 200, hidden: true },
              { key: 'bankPhone', header: 'Điện thoại', type: 'code', width: 110, hidden: true },
              { key: 'holder', header: 'Chủ TK', width: 200, hidden: true },
              { key: 'accountNo', header: 'Số TK', type: 'code', width: 140 },
              { key: 'contact', header: 'Người liên lạc', width: 140, hidden: true },
              { key: 'note', header: 'Ghi chú', width: 200 },
              { key: 'accountCode', header: 'Tài khoản hạch toán', type: 'code', width: 140 },
              { key: 'so', header: 'Sổ tiền gửi', width: 110, value: (b) => b.accountCode, render: (b) => (b.accountCode ? <a href="#" onClick={(e) => { e.preventDefault(); e.stopPropagation(); moSo(b); }} title={`Mở Sổ tiền gửi của TK ${b.accountCode}`}>Xem sổ</a> : null) },
              { key: 'accountName', header: 'Tên tài khoản hạch toán', width: 200, hidden: true },
              { key: 'bankBranch', header: 'Chi nhánh ngân hàng', width: 150, hidden: true },
              { key: 'branchCode', header: 'Chi nhánh dùng', type: 'code', width: 110, hidden: true },
              { key: 'currency', header: 'Tiền tệ', type: 'code', width: 70, hidden: true },
              { key: 'active', header: 'Hoạt động', type: 'check', width: 85, value: (b) => b.isActive },
            ] satisfies Column<BankAccount>[]} />
        )}
      </div>
      {nhapExcel && <NhapExcelWizard loai={nhapLoai('tk-ngan-hang')!} onClose={() => setNhapExcel(false)} />}
      {editing && <BankForm value={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

// [2026-12-15 01:00 AM Nguyễn Văn Thủy] TIEN — dùng để thêm nhanh tài khoản ngân hàng ngay ở ô Tài khoản chi / Nộp vào tài khoản của phiếu tiền gửi (đóng góp)
export function BankForm({ value, onClose, onSaved }: { value: Partial<BankAccount> & { isNew?: boolean }; onClose: () => void; onSaved?: (code: string) => void }) {
  const { t } = useT(); // [2026-12-21 09:59 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt H: lý do khoá qua t() (đóng góp)
  const qc = useQueryClient();
  const branches = useBranches().data ?? [];
  const [v, setV] = useState(value);
  const set = (p: Partial<BankAccount>) => setV((x) => ({ ...x, ...p }));
  const viewAgain = useViewAgain();
  const save = useMutation({
    mutationFn: () => api.put(`/api/v1/bank-accounts/${encodeURIComponent(v.code ?? '')}`, {
      bankName: v.bankName ?? '', bankBranch: v.bankBranch ?? '', accountNo: v.accountNo ?? '', holder: v.holder ?? '', accountCode: v.accountCode ?? '',
      branchCode: v.branchCode || undefined, currency: v.currency ?? 'VND', note: v.note ?? '', isActive: v.isActive ?? true,
      bankAddress: v.bankAddress ?? '', bankPhone: v.bankPhone ?? '', contact: v.contact ?? '',
    }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['bank-accounts'] }); void qc.invalidateQueries({ queryKey: ['payment-methods'] }); onSaved?.(v.code ?? ''); if (value.isNew) onClose(); else viewAgain[1](); },
  });
  // [2026-11-17 07:29 PM kiennt] NT-DM-002 L01 — thêm mới trùng mã (cả mã trong thùng rác) thì báo, khoá Ghi; trước đây PUT ghi đè bản ghi cũ (đóng góp)
  const maTrung = useMaTrung({ isNew: value.isNew, code: v.code, list: useBankAccounts(Boolean(value.isNew)).data?.map((b) => ({ code: b.code, name: b.bankName })), catalog: 'bank-accounts' });
  return (
    <Modal viewAgain={viewAgain} viewFirst={!value.isNew} title={value.isNew ? 'Thêm tài khoản ngân hàng' : `Tài khoản ngân hàng ${value.code ?? ''}`} onClose={onClose}
      footer={<><button className="btn btn-primary" disabled={save.isPending || !v.code || !v.bankName || !v.accountNo || !v.accountCode || Boolean(maTrung)} title={maTrung || undefined} onClick={() => save.mutate()}>Ghi</button><button className="btn" onClick={onClose}>Thoát</button></>}>
      <Field label="Mã ngân hàng (*)" error={maTrung || null}><input className="input mono" value={v.code ?? ''} disabled={!value.isNew} title={!value.isNew ? t("bang:khoa.code_locked") : undefined} onChange={(e) => set({ code: e.target.value.trim() })} placeholder="VCB-HN" autoFocus /></Field>
      <Field label="Điện thoại"><input className="input" value={v.bankPhone ?? ''} onChange={(e) => set({ bankPhone: e.target.value })} /></Field>
      <Field label="Tên ngân hàng (*)" full><input className="input" value={v.bankName ?? ''} onChange={(e) => set({ bankName: e.target.value })} placeholder="Vietcombank - CN Thành Công" /></Field>
      <Field label="Địa chỉ" full><input className="input" value={v.bankAddress ?? ''} onChange={(e) => set({ bankAddress: e.target.value })} /></Field>
      <Field label="Tài khoản hạch toán (*)" hint="112 chi tiết; mỗi tài khoản hạch toán chỉ gắn một tài khoản ngân hàng đang dùng">
        <AccountPicker postingOnly value={v.accountCode ?? ''} onChange={(accountCode) => set({ accountCode })} placeholder="112…" />
      </Field>
      <Field label="Chủ TK"><input className="input" value={v.holder ?? ''} onChange={(e) => set({ holder: e.target.value })} /></Field>
      <Field label="Số TK (*)"><input className="input mono" value={v.accountNo ?? ''} onChange={(e) => set({ accountNo: e.target.value.trim() })} /></Field>
      <Field label="Người liên lạc"><input className="input" value={v.contact ?? ''} onChange={(e) => set({ contact: e.target.value })} /></Field>
      <Field label="Ghi chú" full><input className="input" value={v.note ?? ''} onChange={(e) => set({ note: e.target.value })} /></Field>
      <Field label="Chi nhánh ngân hàng"><input className="input" value={v.bankBranch ?? ''} onChange={(e) => set({ bankBranch: e.target.value })} /></Field>
      <Field label="Chi nhánh thường dùng">
        <BranchPicker value={v.branchCode ?? ''} onChange={(c) => set({ branchCode: c || null })} placeholder="Dùng chung" />
      </Field>
      <Field label="Trạng thái"><label className="checkbox"><input type="checkbox" checked={v.isActive ?? true} onChange={(e) => set({ isActive: e.target.checked })} /> Đang dùng</label></Field>
      {save.error && <div className="alert alert-bad full">{errorText(save.error)}</div>}
    </Modal>
  );
}
