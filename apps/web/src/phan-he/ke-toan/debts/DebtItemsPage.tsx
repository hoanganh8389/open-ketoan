/**
 * Khoản công nợ theo chứng từ và đối trừ (CN01).
 *  - Danh sách khoản: mỗi chứng từ ghi nợ / ghi có trên tài khoản công nợ của một đối tượng là một khoản, có hạn
 *    thanh toán, đã đối trừ, còn lại, số ngày quá hạn.
 *  - Bấm một khoản còn mở để đối trừ: chọn các khoản bên đối ứng (cùng đối tượng, cùng tài khoản) và số tiền;
 *    phần mềm gợi ý sẵn theo hạn cũ trước. Trong hộp này cũng gỡ được các đối trừ đã ghi.
 *  - "Tự đối trừ" ghép hàng loạt theo hạn cũ trước cho đối tượng / tài khoản đang lọc.
 */
import { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DOC_TYPE_LABELS, VOUCHER_PURPOSES, type DocType, type VoucherPurpose } from '@ketoan/contracts';
import { api, errorText, ALL_ROWS } from '@/lib/api';
import { date, money, today } from '@/lib/format';
import { useAuth, useQuyenMan } from '@/lib/auth';
// [2026-11-13 08:00 PM kiennt] NT-HT-003 — đối trừ / gỡ đối trừ theo thao tác màn CN01 (đóng góp)
import { useScreenActions } from '@/lib/screenActions';
import { PageHeader } from '@/components/PageHeader';
import { Empty, ErrorBox, Loading, Modal } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
import { AccountPicker, PartnerPicker } from '@/components/pickers';
import { DocumentDetail } from '../../../features/documents/DocumentDetail';
import type { DebtItem } from '@/lib/debts';
import { NgayInput } from '@/components/NgayInput';
// [2026-12-15 11:17 AM Võ Hoàng] PHASE-047 — S047-40: khuôn MH11 (§3g) cho CN01 — ThanhDanhSach: Thêm ▾ (Tự đối trừ (cũ trước), giữ quyền + hỏi lại) · Làm mới · Xuất · In
//   · Bộ lọc (Đối tượng, Tài khoản, Bên, Trạng thái, Hạn TT, Số chứng từ) · Cột · Hướng dẫn; nút Chứng từ trên dòng thành việc trên dòng đã tích (đóng góp)
import { useT } from '@bizcity/web-shell/i18n';
import { ThanhDanhSach, useBoLoc, useChonDong, useNutBang, BangDong } from '@/components/khung';

export type { DebtItem } from '@/lib/debts';
interface Meta { total: number; debitRemaining: number; creditRemaining: number; overdue: number }
interface Allocation { id: string; amount: number; date: string; isAuto: boolean; note: string; createdBy: string; docNo: string; docDate: string; documentId: string }
const SIDE: Record<string, string> = { debit: 'Ghi Nợ', credit: 'Ghi Có' };
export const docKindLabel = (i: { docType: string; purpose: string | null }) => (i.purpose ? VOUCHER_PURPOSES[i.purpose as VoucherPurpose] : undefined) ?? DOC_TYPE_LABELS[i.docType as DocType] ?? i.docType;
const parseAmount = (s: string): number => Number(s.replace(/[.,\s]/g, '')) || 0;

export function DebtItemsPage() {
  const { can } = useAuth();
  const tt = useScreenActions('ke-toan.doi-tru-cong-no');
  const qc = useQueryClient();
  const [f, setF] = useState({ partnerCode: '', account: '', side: '', status: 'open', dueTo: '', search: '', page: 1 });
  const [matching, setMatching] = useState<DebtItem | null>(null);
  const [docId, setDocId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch, page: patch.page ?? 1 }));
  const params = { ...Object.fromEntries(Object.entries(f).filter(([, v]) => v !== '')), pageSize: ALL_ROWS };
  const q = useQuery({ queryKey: ['debt-items', params], queryFn: () => api.getPage<DebtItem[]>('/api/v1/debt-items', params), placeholderData: keepPreviousData });
  const meta = q.data?.meta as unknown as Meta | undefined;
  const auto = useMutation({
    mutationFn: () => api.post<{ count: number }>('/api/v1/debt-allocations/auto', { partnerCode: f.partnerCode || undefined, account: f.account || undefined }),
    onSuccess: (r) => { setNotice(r.count ? `Đã tự đối trừ ${r.count} cặp theo hạn cũ trước.` : 'Không có cặp nào để đối trừ: mỗi đối tượng chỉ còn khoản một bên.'); void qc.invalidateQueries({ queryKey: ['debt-items'] }); },
  });
  const { t } = useT();
  const nb = useNutBang();
  const rows = q.data?.data ?? [];
  const ch = useChonDong(rows, (r) => r.id);
  const mot = ch.so === 1 ? ch.daChon[0] : undefined;
  const bl = useBoLoc({ partnerCode: f.partnerCode, account: f.account, side: f.side, status: f.status, dueTo: f.dueTo, search: f.search }, (v) => set(v),
    { partnerCode: '', account: '', side: '', status: 'open', dueTo: '', search: '' });
  const tuDoiTru = () => { if (!auto.isPending && window.confirm(f.partnerCode ? `Tự đối trừ theo hạn cũ trước cho đối tượng ${f.partnerCode}?` : 'Chưa chọn đối tượng: tự đối trừ cho MỌI đối tượng theo hạn cũ trước?')) auto.mutate(); };
  return (
    <>
      <PageHeader title="Khoản công nợ và đối trừ" code="CN01" subtitle="Công nợ theo từng chứng từ: hạn thanh toán, đã đối trừ, còn lại; thu / chi tiền trừ vào khoản nào" helpKey="khoan-cong-no" />
      {notice && <div className="alert alert-ok" style={{ marginBottom: 14 }}>{notice}</div>}
      <div className="card">
        <ThanhDanhSach huongDan="khoan-cong-no" bang={nb} lamMoi={() => void q.refetch()}
          them={{ quyen: 'ke-toan:debt-matching-create', luaChon: [{ key: 'tu-doi-tru', label: 'Tự đối trừ (cũ trước)', onClick: tuDoiTru }] }}
          boLoc={bl.boLoc(<>
            <div className="field"><label>Đối tượng</label><PartnerPicker value={bl.nhap.partnerCode} onChange={(partnerCode) => bl.dat('partnerCode', partnerCode)} placeholder="Tất cả" /></div>
            <div className="field"><label>Tài khoản</label><AccountPicker className="input w-md" value={bl.nhap.account} onChange={(account) => bl.dat('account', account)} placeholder="131, 331…" /></div>
            <div className="field">
              <label>Bên</label>
              <select className="select input" value={bl.nhap.side} onChange={(e) => bl.dat('side', e.target.value)}><option value="">Cả hai</option><option value="debit">Ghi Nợ</option><option value="credit">Ghi Có</option></select>
            </div>
            <div className="field">
              <label>Trạng thái</label>
              <select className="select input" value={bl.nhap.status} onChange={(e) => bl.dat('status', e.target.value)}><option value="open">Còn mở</option><option value="settled">Đã đối trừ hết</option><option value="all">Tất cả</option></select>
            </div>
            <div className="field"><label>Hạn thanh toán đến</label><NgayInput className="input" value={bl.nhap.dueTo} onChange={(e) => bl.dat('dueTo', e.target.value)} /></div>
            <div className="field"><label>Số chứng từ</label><input className="input w-md" value={bl.nhap.search} onChange={(e) => bl.dat('search', e.target.value)} /></div>
          </>)}
          chon={{ so: ch.so, boChon: ch.boChon, thaoTac: <button type="button" className="btn btn-sm" disabled={!mot} title={mot ? undefined : t('ketoan:hint.select_row')} onClick={() => mot && setDocId(mot.documentId)}>Chứng từ</button> }} />
        <ErrorBox error={q.error ? errorText(q.error) : auto.error ? errorText(auto.error) : null} />
        {meta && (
          <div className="row" style={{ padding: '0 16px 10px', gap: 24 }}>
            <span>Còn lại bên Nợ: <b>{money(meta.debitRemaining, { blankZero: false })}</b></span>
            <span>Còn lại bên Có: <b>{money(meta.creditRemaining, { blankZero: false })}</b></span>
            <span className={meta.overdue ? 'text-bad' : 'muted'}>Trong đó quá hạn: <b>{money(meta.overdue, { blankZero: false })}</b></span>
          </div>
        )}
        {q.isLoading ? <Loading /> : !q.data?.data.length ? <Empty text="Không có khoản công nợ nào khớp điều kiện lọc" /> : (
          <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="cn01" rows={rows} rowKey={(r) => r.id} footerLabel={false}
            onRowClick={(r) => setMatching(r)}
            columns={[
              ch.cot,
              { key: 'dueDate', header: 'Hạn TT', type: 'date' },
              { key: 'docDate', header: 'Ngày CT', type: 'date' },
              { key: 'docNo', header: 'Số chứng từ', type: 'code' },
              { key: 'kind', header: 'Loại', value: (r) => docKindLabel(r) },
              { key: 'partnerCode', header: 'Mã đối tượng', type: 'code' },
              { key: 'partnerName', header: 'Tên đối tượng' },
              { key: 'accountCode', header: 'TK', type: 'code' },
              { key: 'side', header: 'Bên', value: (r) => SIDE[r.side] },
              { key: 'amount', header: 'Số tiền', type: 'money', sum: true },
              { key: 'settled', header: 'Đã đối trừ', type: 'money', sum: true },
              { key: 'remaining', header: 'Còn lại', type: 'money', sum: true },
              { key: 'overdueDays', header: 'Quá hạn (ngày)', type: 'number', render: (r) => (r.overdueDays ? <span className="text-bad">{r.overdueDays}</span> : '') },
              { key: 'branchCode', header: 'Chi nhánh', type: 'code', hidden: true },
              { key: 'description', header: 'Diễn giải', hidden: true },
            ] satisfies Column<DebtItem>[]} />
        )}
      </div>
      {matching && <MatchDialog item={matching} onClose={() => { setMatching(null); void qc.invalidateQueries({ queryKey: ['debt-items'] }); }} />}
      {docId && <DocumentDetail id={docId} onClose={() => setDocId(null)} />}
    </>
  );
}

/** Đối trừ một khoản với các khoản bên đối ứng cùng đối tượng, cùng tài khoản. */
function MatchDialog({ item, onClose }: { item: DebtItem; onClose: () => void }) {
  const { t } = useT();
  // [2026-12-29 09:39 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút đối trừ / gỡ luôn hiện, thiếu quyền (đã gồm quyền gốc documents:write) thì khoá kèm lý do (đóng góp)
  const qm = useQuyenMan('ke-toan.doi-tru-cong-no');
  const khoaTao = qm.lyDo('create'); const khoaGo = qm.lyDo('undo');
  const qc = useQueryClient();
  const other = item.side === 'debit' ? 'credit' : 'debit';
  const cur = useQuery({ queryKey: ['debt-item', item.id], queryFn: () => api.get<DebtItem[]>('/api/v1/debt-items', { partnerCode: item.partnerCode, account: item.accountCode, status: 'all', search: item.docNo, pageSize: ALL_ROWS }).then((rows) => rows.find((r) => r.id === item.id) ?? item) });
  const me = cur.data ?? item;
  const open = useQuery({ queryKey: ['debt-items', 'match', item.id], queryFn: () => api.get<DebtItem[]>('/api/v1/debt-items', { partnerCode: item.partnerCode, account: item.accountCode, side: other, status: 'open', pageSize: 500 }) });
  const used = useQuery({ queryKey: ['debt-allocations', item.id], queryFn: () => api.get<Allocation[]>(`/api/v1/debt-items/${item.id}/allocations`) });
  const candidates = (open.data ?? []).filter((r) => r.accountCode === item.accountCode);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['debt-item', item.id] }); void qc.invalidateQueries({ queryKey: ['debt-items', 'match', item.id] }); void qc.invalidateQueries({ queryKey: ['debt-allocations', item.id] }); };
  /** Gợi ý theo hạn cũ trước cho tới khi hết phần còn lại của khoản đang xem. */
  const suggest = () => {
    let left = Math.round(me.remaining * 100);
    const next: Record<string, string> = {};
    for (const c of candidates) {
      if (left <= 0) break;
      const take = Math.min(left, Math.round(c.remaining * 100));
      next[c.id] = money(take / 100);
      left -= take;
    }
    setAmounts(next);
  };
  useEffect(() => { setAmounts({}); }, [me.remaining, open.dataUpdatedAt]);
  const picked = candidates.map((c) => ({ c, amount: parseAmount(amounts[c.id] ?? '') })).filter((x) => x.amount > 0);
  const total = picked.reduce((s, x) => s + x.amount, 0);
  const save = useMutation({
    mutationFn: () => api.post('/api/v1/debt-allocations', { date: today(), pairs: picked.map((x) => (item.side === 'debit' ? { debitItemId: item.id, creditItemId: x.c.id, amount: x.amount } : { debitItemId: x.c.id, creditItemId: item.id, amount: x.amount })) }),
    onSuccess: refresh,
  });
  const undo = useMutation({ mutationFn: (id: string) => api.delete(`/api/v1/debt-allocations/${id}`), onSuccess: refresh });
  const over = total > me.remaining + 0.001;
  return (
    <Modal wide title={`Đối trừ ${item.docNo} — ${item.partnerCode} ${item.partnerName}`} onClose={onClose}
      footer={<>
        <button className="btn" style={{ marginRight: 'auto' }} disabled={!candidates.length || me.remaining <= 0 || !!khoaTao} title={khoaTao ?? (!candidates.length ? t('bang:debt.no_candidate') : me.remaining <= 0 ? t('bang:debt.fully_offset') : undefined)} onClick={suggest}>Gợi ý theo hạn cũ trước</button>
        <button className="btn" onClick={onClose}>Đóng</button>
        <button className="btn btn-primary" disabled={!picked.length || over || save.isPending || !!khoaTao} title={khoaTao ?? (save.isPending ? t('bang:busy') : !picked.length ? t('bang:debt.need_amount') : over ? t('bang:debt.over') : undefined)} onClick={() => save.mutate()}>Ghi đối trừ {total ? money(total) : ''}</button>
      </>}>
      <div className="full row" style={{ gap: 24, flexWrap: 'wrap' }}>
        <span>{docKindLabel(item)} ngày {date(item.docDate)}, hạn {date(item.dueDate)}</span>
        <span>TK <b className="mono">{item.accountCode}</b> · {SIDE[item.side]}</span>
        <span>Số tiền <b>{money(me.amount)}</b> · Đã đối trừ <b>{money(me.settled, { blankZero: false })}</b> · Còn lại <b>{money(me.remaining, { blankZero: false })}</b></span>
      </div>
      <div className="full">
        <h3 style={{ fontSize: 14, margin: '6px 0' }}>Khoản {SIDE[other]!.toLowerCase()} còn mở của cùng đối tượng, cùng tài khoản</h3>
        {open.isLoading ? <Loading /> : !candidates.length ? <div className="muted">Không còn khoản bên đối ứng nào để đối trừ. Bù trừ khác tài khoản (131 với 331) dùng màn Cấn trừ công nợ.</div> : (
          <div style={{ maxHeight: '34vh', overflow: 'auto' }}>
            <BangDong
              rows={candidates}
              rowKey={(c) => c.id}
              khoa={khoaTao}
              cot={[
                { key: 'han', ten: 'Hạn TT', o: (c) => date(c.dueDate) },
                { key: 'ngay', ten: 'Ngày CT', o: (c) => date(c.docDate) },
                { key: 'so', ten: 'Số chứng từ', oClass: () => 'mono', o: (c) => c.docNo },
                { key: 'loai', ten: 'Loại', o: (c) => docKindLabel(c) },
                { key: 'con', ten: 'Còn lại', so: true, o: (c) => money(c.remaining) },
                { key: 'tru', ten: 'Đối trừ lần này', so: true, rong: 170, o: (c) => <input className="input num" inputMode="numeric" aria-label={t('bang:debt.offset_line', { docNo: c.docNo })} value={amounts[c.id] ?? ''} placeholder="0"
                  onChange={(e) => setAmounts((a) => ({ ...a, [c.id]: e.target.value }))}
                  onBlur={() => setAmounts((a) => ({ ...a, [c.id]: parseAmount(a[c.id] ?? '') ? money(Math.min(parseAmount(a[c.id] ?? ''), c.remaining)) : '' }))} /> },
              ]}
            />
          </div>
        )}
        {over && <div className="alert alert-warn" style={{ marginTop: 8 }}>Tổng đối trừ {money(total)} lớn hơn phần còn lại {money(me.remaining)} của chứng từ {item.docNo}.</div>}
      </div>
      {Boolean(used.data?.length) && (
        <div className="full">
          <h3 style={{ fontSize: 14, margin: '6px 0' }}>Đã đối trừ</h3>
          <BangDong
            rows={used.data!}
            rowKey={(a) => a.id}
            cot={[
              { key: 'ngay', ten: 'Ngày đối trừ', o: (a) => date(a.date) },
              { key: 'ct', ten: 'Với chứng từ', oClass: () => 'mono', o: (a) => a.docNo },
              { key: 'ngayct', ten: 'Ngày CT', o: (a) => date(a.docDate) },
              { key: 'tien', ten: 'Số tiền', so: true, o: (a) => money(a.amount) },
              { key: 'cach', ten: 'Cách ghép', o: (a) => (a.isAuto ? 'Tự động' : 'Chọn tay') },
              { key: 'nguoi', ten: 'Người ghép', o: (a) => a.createdBy },
              { key: 'cn', ten: '', o: (a) => <button className="btn btn-sm" disabled={undo.isPending || !!khoaGo} title={khoaGo ?? (undo.isPending ? t('bang:debt.undo_pending') : t('bang:debt.undo_tip'))} onClick={() => undo.mutate(a.id)}>Gỡ</button> },
            ]}
          />
        </div>
      )}
      {(save.error || undo.error) && <div className="alert alert-bad full">{errorText(save.error ?? undo.error)}</div>}
    </Modal>
  );
}
