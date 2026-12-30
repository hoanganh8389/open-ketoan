/** Nguồn gốc và lịch sử của một VnUid (KHO19). */
// [2026-12-27 08:10 PM khanhtd] NGHIEM-THU — NT-KHO-019: chi tiết VnUid (đóng góp)
import { BangDong, ErrorBox, Loading, Modal, errorText, useApi, useQuery, useT, type CotDong } from '@ketoan/ui-kit';
import { M, dateText, labelOf, qtyText, type UidDetail, type UidEvent } from '../lib';

const timeFormat = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export function ChiTietUid({ code, onClose, onLot }: { code: string; onClose: () => void; onLot: (sku: string, lotNo: string) => void }) {
  const api = useApi();
  const { t } = useT();
  const q = useQuery({ queryKey: ['trace3', 'uid', code], staleTime: 0, retry: false, queryFn: () => api.get<UidDetail>(`${M}/uid/${encodeURIComponent(code)}`) });
  const u = q.data;
  const facts: [string, string][] = u ? [
    [t('trace3:lookup.goods'), `${u.sku} — ${u.itemName} (${t('trace3:lookup.contains', { unit: u.unit, ratio: qtyText(u.ratio), base: u.baseUnit })})`],
    [t('trace3:col.lot'), u.lotNo ? [u.lotNo, dateText(u.expDate)].filter(Boolean).join(' · ') : t('trace3:create.no_lot')],
    [t('trace3:lookup.origin'), u.receiptDocNo ? [u.receiptDocNo, u.supplierName].filter(Boolean).join(' · ') : t('trace3:lookup.no_receipt')],
    [t('trace3:col.status'), labelOf(t, 'status', u.status)],
    [t('trace3:col.remaining'), t('trace3:lookup.remaining', { left: qtyText(u.remaining), all: qtyText(u.ratio), base: u.baseUnit })],
    [t('trace3:lookup.where'), u.holdings.length ? u.holdings.map((h) => `${h.branchCode} · ${h.warehouseCode}: ${qtyText(h.qty)} ${u.baseUnit}`).join('; ')
      : u.status === 'out' && u.doc ? t('trace3:lookup.where_out', { no: u.doc.docNo, partner: u.doc.partnerName ?? t('trace3:lookup.partner_none') }) : t('trace3:lookup.where_none')],
  ] : [];
  const cols: CotDong<UidEvent>[] = [
    { key: 'at', ten: t('trace3:col.time'), rong: 130, o: (e) => timeFormat.format(new Date(e.at)) },
    { key: 'kind', ten: t('trace3:col.event'), rong: 110, o: (e) => labelOf(t, 'event', e.kind) },
    { key: 'doc', ten: t('trace3:col.doc_no'), rong: 130, o: (e) => e.docNo },
    { key: 'partner', ten: t('trace3:col.partner'), rong: 160, o: (e) => e.partnerName },
    { key: 'qty', ten: t('trace3:col.qty'), so: true, rong: 70, o: (e) => (e.qty === null ? '' : qtyText(e.qty)) },
    { key: 'wh', ten: t('trace3:col.warehouse'), rong: 130, o: (e) => [e.fromWarehouse, e.toWarehouse].filter(Boolean).join(' → ') },
    { key: 'reason', ten: t('trace3:col.note'), rong: 180, o: (e) => [e.reason, e.voided && t(`trace3:voided.${e.voided}`)].filter(Boolean).join(' · ') },
    { key: 'actor', ten: t('trace3:col.actor'), rong: 120, o: (e) => e.actorName },
  ];
  return (
    <Modal wide title={t('trace3:lookup.title', { code })} onClose={onClose} footer={<>
      {u?.lotNo && <button type="button" className="btn" onClick={() => onLot(u.sku, u.lotNo)}>{t('trace3:action.lot')}</button>}
      <button type="button" className="btn" onClick={onClose}>{t('trace3:action.close')}</button>
    </>}>
      <div className="full" style={{ display: 'grid', gap: 12 }}>
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading && <Loading />}
        {u && <>
          <dl style={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '6px 16px', margin: 0 }}>
            {facts.map(([k, v]) => [<dt key={k} className="muted">{k}</dt>, <dd key={`${k}-v`} style={{ margin: 0 }}>{v}</dd>])}
          </dl>
          {/* [2026-12-30 08:35 AM Nguyễn Văn Thủy] VFER-D1 — bỏ dải nhắc thuần (gây nhiễu), chỉ giữ báo lỗi / khoá / việc làm ngay (đóng góp) */}
          <b>{t('trace3:lookup.history')}</b>
          <BangDong rows={u.history} cot={cols} rowKey={(_e, i) => String(i)} rongToiThieu={900} />
        </>}
      </div>
    </Modal>
  );
}
