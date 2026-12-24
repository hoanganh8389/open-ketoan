/**
 * Xem chứng từ gốc ở trạm định khoản (ACC14): nội dung MỚI NHẤT của chứng từ, trạng thái định khoản, nút "Định khoản" /
 * "Định khoản lại" riêng chứng từ này, bút toán (kể cả bút toán đã đảo bằng ghi số âm) và nhật ký định khoản.
 * Không sửa bút toán ở đây: chứng từ sai thì sửa ở hệ thống bán hàng (lên phiên bản mới), rồi định khoản lại theo trình tự.
 * Ba thẻ: "Chứng từ" (mặc định — form phiếu có dòng hàng: bán, hoàn, mua, trả NCC, chuyển kho, điều chỉnh, xuất điều chỉnh;
 * chứng từ khác: thông tin phiếu), "Bút toán" (Nợ / Có, kể cả bút toán đã đảo), "Nhật ký định khoản".
 * Bấm một dòng ở sổ nhật ký chung, sổ cái, sổ chi tiết… mở thẳng modal này (EntryOpen), ai cần Nợ / Có thì bấm thẻ Bút toán.
 */
import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCheck } from 'lucide-react';
import { useAuth } from '@/lib/auth';
// [2026-12-17 07:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-130 P5: trạng thái + nút định khoản, bút toán, nhật ký tách sang DinhKhoanChungTu — form phiếu BH10 dùng chung (đóng góp)
import { DanhSachButToan, NhatKyDinhKhoan, TrangThaiDinhKhoan, timChungTuTheoKhoa, useChungTu, type DocDetail } from './DinhKhoanChungTu';
import { DOC_TYPE_LABELS, type DocType } from '@ketoan/contracts';
import { api, errorText } from '@/lib/api';
import { date, dateTime, money } from '@/lib/format';
import { Drawer, ErrorBox, Loading, Money, StatusBadge } from '@/components/ui';
import { canOpenSource, openSource } from '@/lib/sourceDoc';
import { FORM_DOC_TYPES, SaleDocumentForm, type FormDocType } from './SaleDocumentForm';
import { FormTabs } from '@/components/FormBlocks';
import { TepChungTu, docRefOf } from '@/components/dinh-kem/TepChungTu';
import { BangNho } from '@/components/khung';
import { GiaVonChungTu } from './GiaVonChungTu';

export { timChungTuTheoKhoa, type DocDetail };
/** Mục đích chuyển tiền giữa hai đơn vị (internalPurpose của phiếu; không gửi = cấp vốn). Tài khoản do Quy tắc hạch toán quyết. */
export const MUC_DICH_CHUYEN_TIEN = { nhan: 'Mục đích', funding: 'Cấp vốn', settlement: 'Trả nợ nội bộ' } as const;

// [2026-12-08 12:46 PM Võ Hoàng] NGHIEM-THU — NT-BH-104: actions — nút của màn gọi (vd "Mở phiếu" ở BH10 / BH11) cạnh nút Định khoản (đóng góp)
export function DocumentDetail({ id, onClose, actions }: { id: string; onClose: () => void; actions?: ReactNode }) {
  const q = useChungTu(id);
  const qc = useQueryClient();
  // Chứng từ liên quan đang mở chồng lên (hoá đơn ↔ phiếu thanh toán ↔ đối trừ).
  const [subId, setSubId] = useState<string | null>(null);
  const [tab, setTab] = useState<'doc' | 'entries' | 'cogs' | 'log'>('doc');
  const canPost = useAuth().can('documents:write');
  // Chuyển tiền nội bộ: kế toán xác nhận / bỏ xác nhận nơi nhận đã nhận tiền (định khoản ngay phía nơi nhận).
  const receipt = useMutation({
    mutationFn: (confirm: boolean) => (confirm ? api.post(`/api/v1/documents/${id}/confirm-receipt`, {}) : api.delete(`/api/v1/documents/${id}/confirm-receipt`)),
    onSettled: () => { void qc.invalidateQueries(); },
  });
  const d = q.data;
  const p = d?.payload ?? {};
  /** Chứng từ lập trong phần mềm (phiếu thu chi, báo nợ có, phiếu kế toán, số dư đầu, kết chuyển): không có dòng hàng. */
  const isVoucher = d ? !FORM_DOC_TYPES.includes(d.docType) : false;
  const entries = d?.entries.filter((e) => e.status === 'posted' && !e.isReversal) ?? [];
  // Phiếu kho: giá trị từng mặt hàng đã ghi sổ (sau tính giá vốn) — lấy theo bút toán còn hiệu lực có giá trị lớn nhất
  // (phiếu chuyển kho cả cặp có hai bút toán bằng nhau ở hai đầu).
  const valueBySku = new Map<string, number>();
  for (const e of entries) {
    const per = new Map<string, number>();
    for (const l of e.lines) if (l.productSku && l.debit > 0) per.set(l.productSku, (per.get(l.productSku) ?? 0) + l.debit);
    for (const [k, v] of per) valueBySku.set(k, Math.max(valueBySku.get(k) ?? 0, v));
  }

  return (
    <Drawer
      title={d ? `${d.docType === 'sale' ? (p.extra?.exportAdjust ? (p.sourceRef?.label ?? 'Phiếu xuất điều chỉnh') : 'Hoá đơn bán lẻ') : d.docType === 'sale_return' ? 'Hàng bán trả lại' : DOC_TYPE_LABELS[d.docType] ?? d.docType} ${d.docNo}` : 'Chứng từ'}
      onClose={onClose}
    >
      {q.isLoading && <Loading />}
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {d && (
        <>
          {/* Trạng thái định khoản + nút định khoản riêng chứng từ này */}
          <TrangThaiDinhKhoan d={d} actions={actions} />
          <FormTabs tabs={[['doc', 'Chứng từ'], ['entries', `Bút toán (${d.entries.length})`], ...(isVoucher ? [] : [['cogs', 'Giá vốn'] as ['cogs', string]]), ['log', 'Nhật ký định khoản']]} value={tab} onChange={setTab} />
          <div style={{ marginTop: 6 }}>
          {tab === 'doc' && <>
          {d.status === 'cancelled' && <div className="alert alert-warn" style={{ marginBottom: 12 }}>Chứng từ đã huỷ.</div>}
          {!isVoucher && <SaleDocumentForm docType={d.docType as FormDocType} docNo={d.docNo} docDate={d.docDate} branch={d.branch} p={p} linkedPayments={d.linkedPayments} offsets={d.offsets} offsetBy={d.offsetBy} onOpenDoc={setSubId} valueBySku={valueBySku} />}
          {isVoucher && <dl className="kv">
            <dt>Trạng thái</dt><dd><StatusBadge status={d.status} /></dd>
            <dt>Ngày chứng từ</dt><dd>{date(d.docDate)}</dd>
            <dt>Chi nhánh</dt><dd>{d.branch ? `${d.branch.code} — ${d.branch.name}` : ''}</dd>
            {d.docType === 'cash_transfer' ? (
              <>
                <dt>Chuyển từ</dt><dd>{p.branchCode} · {p.fromBankCode ? `ngân hàng ${p.fromBankCode}` : `hình thức ${p.fromMethodCode ?? 'TM'}`}{p.reasonCode ? ` · lý do chi ${p.reasonCode}` : ''}</dd>
                <dt>Chuyển đến</dt><dd>{p.toBranchCode} · {p.toBankCode ? `ngân hàng ${p.toBankCode}` : `hình thức ${p.toMethodCode ?? 'TM'}`}{p.toReasonCode ? ` · lý do thu ${p.toReasonCode}` : ''}</dd>
                <dt>Số tiền</dt><dd><Money value={d.total} /></dd>
                {/* [2026-12-24 05:01 AM Nguyễn Văn Thủy] S048-20 — mục đích chuyển tiền giữa hai đơn vị: cấp vốn (mặc định) hay trả nợ nội bộ (đóng góp) */}
                {p.toBranchCode !== p.branchCode && <><dt>{MUC_DICH_CHUYEN_TIEN.nhan}</dt><dd>{MUC_DICH_CHUYEN_TIEN[p.internalPurpose === 'settlement' ? 'settlement' : 'funding']}</dd></>}
                <dt>Nơi nhận</dt>
                <dd>
                  {p.status === 'received' || p.toBranchCode === p.branchCode ? 'Hệ thống nguồn đã báo nhận tiền'
                    : d.receiptConfirmation?.valid ? `Kế toán đã xác nhận nhận tiền — ${d.receiptConfirmation.confirmedBy}, ${dateTime(d.receiptConfirmation.confirmedAt)}`
                    : d.receiptConfirmation ? 'Xác nhận cũ không còn hiệu lực (phiếu đã đổi số tiền / nơi nhận / ngân hàng) — cần xác nhận lại'
                    : 'Chưa xác nhận (tiền đang chuyển, tài khoản 11319)'}
                  {p.status === 'sent' && p.toBranchCode !== p.branchCode && d.status !== 'cancelled' && !d.cancelRequestedAt && (
                    <span style={{ marginLeft: 8 }}>
                      {!d.receiptConfirmation?.valid
                        ? <button className="btn btn-sm btn-primary" disabled={!canPost || receipt.isPending} onClick={() => window.confirm(`Xác nhận chi nhánh ${p.toBranchCode} ĐÃ NHẬN ${money(d.total)}?\nĐã đối chiếu quỹ / sao kê ngân hàng nơi nhận. Phần mềm sẽ ghi bút toán nơi nhận.`) && receipt.mutate(true)}><CheckCheck size={14} /> Xác nhận đã nhận tiền</button>
                        : <button className="btn btn-sm" disabled={!canPost || receipt.isPending} onClick={() => window.confirm('Bỏ xác nhận đã nhận tiền? Bút toán nơi nhận sẽ bị ghi số âm.') && receipt.mutate(false)}>Bỏ xác nhận</button>}
                    </span>
                  )}
                  {receipt.error && <div className="alert alert-bad" style={{ marginTop: 6 }}>{errorText(receipt.error)}</div>}
                </dd>
                <dt>Diễn giải</dt><dd>{p.description}</dd>
              </>
            ) : isVoucher ? (
              <>
                <dt>Diễn giải</dt><dd>{p.description}</dd>
                {p.methodCode && <><dt>Hình thức</dt><dd>{p.methodLabel ? `${p.methodLabel} (${p.methodCode})` : p.methodCode}</dd></>}
                <dt>Người nộp / nhận</dt><dd>{p.counterparty}</dd>
                <dt>Đối tượng công nợ</dt><dd>{p.partnerCode ?? ''}</dd>
                <dt>Chứng từ kèm theo</dt><dd>{p.reference}</dd>
              </>
            ) : (
              <>
                <dt>Đối tượng</dt><dd>{p.partner ? `${p.partner.code} — ${p.partner.name}` : 'Khách lẻ'}</dd>
                <dt>Hoá đơn</dt><dd>{p.invoice ? `${p.invoice.form}/${p.invoice.serial} số ${p.invoice.no} ngày ${date(p.invoice.date)}` : 'Không có'}</dd>
              </>
            )}
            <dt>Mã chứng từ nguồn</dt><dd className="mono">{d.docKey} · phiên bản {d.version}
              {canOpenSource(d.docKey) && <button type="button" className="btn btn-sm" style={{ marginLeft: 8 }} onClick={() => openSource(d.docKey)}>Mở phiếu nhập kho (xem, sửa)</button>}</dd>
            <dt>Nhận lúc</dt><dd>{dateTime(d.receivedAt)}{d.postedAt ? ` · ghi sổ ${dateTime(d.postedAt)}` : ''}</dd>
          </dl>}
          {/* [2026-11-12 kiennt] NT-QUY-001 — phiếu chuyển tiền: đính kèm uỷ nhiệm chi / biên lai / sao kê (khoá ledger.event:<docKey>) */}
          {d.docType === 'cash_transfer' && <TepChungTu docRef={docRefOf(d.docKey)} defaultKind="uy_nhiem_chi" />}

          {(d.linkedInvoices ?? []).length > 0 && (
            <>
              <h3 style={{ fontSize: 14, margin: '6px 0 8px' }}>Thanh toán cho {d.docType === 'supplier_payment' ? 'chứng từ' : 'hoá đơn'}</h3>
              <div className="card" style={{ marginBottom: 14 }}>
                {/* // [2026-12-14 06:20 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
                <BangNho rows={d.linkedInvoices!} rowKey={(_x, i) => String(i)} onRowClick={(x) => { if (x.id) setSubId(x.id); }} columns={[
                  { key: 'docType', header: 'Loại', value: (x) => (x.docType === 'sale' ? 'Hoá đơn bán hàng' : x.docType === 'sale_return' ? 'Hàng bán trả lại' : x.docType ? DOC_TYPE_LABELS[x.docType as DocType] ?? x.docType : '—') },
                  { key: 'docNo', header: 'Số chứng từ', className: 'mono', value: (x) => (x.id ? x.docNo : x.docKey), render: (x) => <span title={x.id ? 'Bấm để mở phiếu' : 'Phiếu chưa có trong phần mềm kế toán'}>{x.id ? <u>{x.docNo}</u> : <span className="muted">{x.docKey}</span>}</span> },
                  { key: 'docDate', header: 'Ngày', render: (x) => (x.docDate ? date(x.docDate) : '') },
                  { key: 'invoiceNo', header: 'Số hoá đơn', className: 'mono', value: (x) => x.invoiceNo ?? '' },
                  { key: 'total', header: 'Tổng phiếu', className: 'num', render: (x) => (x.total !== null ? <Money value={x.total} /> : '') },
                  { key: 'amount', header: 'Phiếu này thanh toán', className: 'num', render: (x) => <Money value={x.amount} /> },
                  { key: 'status', header: 'Trạng thái phiếu', render: (x) => (x.status ? <StatusBadge status={x.status} /> : <span className="text-warn">Chưa nhận</span>) },
                ]} />
              </div>
            </>
          )}

          {isVoucher && (p.payments ?? []).length > 0 && (
            <>
              <h3 style={{ fontSize: 14, margin: '6px 0 8px' }}>Thanh toán</h3>
              <div className="card" style={{ marginBottom: 14 }}>
                {/* // [2026-12-14 06:20 PM Võ Hoàng] PHASE-047 — S047-15: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
                <BangNho<{ methodCode?: string; reference?: string; amount: number }> rows={p.payments} rowKey={(_x, i) => String(i)} columns={[
                  { key: 'methodCode', header: 'Hình thức' },
                  { key: 'reference', header: 'Tham chiếu' },
                  { key: 'amount', header: 'Số tiền', className: 'num', render: (x) => <Money value={x.amount} /> },
                ]} />
              </div>
            </>
          )}

          </>}

          {tab === 'entries' && <DanhSachButToan d={d} />}

          {tab === 'cogs' && <GiaVonChungTu eventId={id} />}

          {tab === 'log' && <NhatKyDinhKhoan id={id} />}
          </div>
        </>
      )}
      {subId && <DocumentDetail id={subId} onClose={() => setSubId(null)} />}
    </Drawer>
  );
}

// [2026-12-08 12:46 PM Võ Hoàng] NGHIEM-THU — NT-BH-104: mở chứng từ kế toán theo mã nguồn (docKey) — cùng modal BH01 (Chứng từ · Bút toán · Nhật ký định khoản) (đóng góp)
/**
 * Màn nào có danh sách phiếu (BH10, BH11, BH13, trả hàng máy bán, xuất điều chỉnh…) chỉ cần mã chứng từ nguồn (docKey) là mở được
 * đúng modal chứng từ của sổ chi tiết bán hàng BH01 (DocumentDetail): kế toán xem bút toán, nhật ký định khoản ở mọi màn.
 * Tra chứng từ bằng GET /api/v1/documents?search=<docKey> (khớp đúng doc_key). Chưa có (phiếu còn nháp, chưa gửi sổ, hoặc người dùng
 * không có quyền xem loại chứng từ này) → báo rõ, không lỗi.
 */
export function ChungTuTheoKhoa({ docKey, onClose, actions, title }: { docKey: string; onClose: () => void; actions?: ReactNode; title?: string }) {
  const q = useQuery({ queryKey: ['document-by-key', docKey], queryFn: () => timChungTuTheoKhoa(docKey) });
  if (q.data) return <DocumentDetail id={q.data} onClose={onClose} actions={actions} />;
  return (
    <Drawer title={title ?? 'Chứng từ'} onClose={onClose}>
      {q.isLoading && <Loading />}
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {q.isSuccess && (
        <>
          <div className="muted" style={{ marginBottom: 8 }}>Phiếu chưa có chứng từ trong sổ kế toán (còn nháp, chưa gửi sổ, hoặc bạn không có quyền xem loại chứng từ này) — chưa có bút toán.</div>
          {actions && <div className="row" style={{ gap: 8 }}>{actions}</div>}
        </>
      )}
    </Drawer>
  );
}
