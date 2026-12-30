/**
 * NSU17, thẻ Trả thay lương — đối chiếu tiền BHXH chuyển về với trợ cấp đã trả (PHASE-044 G12, NT-NS-006 quy tắc 10). Chỉ xem.
 * Tài khoản do người xem nhập (module không tự biết số tài khoản); khoảng tháng mặc định từ đầu năm tới kỳ đang chọn.
 */
// [2026-12-21 01:47 PM khanhtd] PHASE-044 — G12 / NT-NS-006: đối chiếu tiền BHXH chuyển về (đóng góp)
import { useState } from 'react';
import { DataGrid, ErrorBox, Money, errorText, useApi, useQuery, useT } from '@ketoan/ui-kit';
import { M, type BenefitReceipt, type BenefitRecon, type BenefitReconMonth } from '../lib';

export function TraThayDoiChieu({ period }: { period: string }) {
  const api = useApi();
  const { t } = useT();
  const [from, setFrom] = useState(`${period.slice(0, 4)}-01`);
  const [to, setTo] = useState(period);
  const [account, setAccount] = useState('');
  const [shown, setShown] = useState<{ from: string; to: string; account: string } | null>(null);
  const q = useQuery({ queryKey: ['nhan-su', 'nop-bh', 'tra-thay-doi-chieu', shown], enabled: !!shown, queryFn: () => api.get<BenefitRecon>(`${M}/tra-thay/doi-chieu`, shown!) });
  const v = q.data;
  const ready = !!from && !!to && from <= to && /^\d{3,10}$/.test(account);
  return (
    <div className="card card-body" style={{ marginTop: 12, display: 'grid', gap: 8 }}>
      <b>{t('nhan-su:bhxh_recon.title')}</b>
      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <label>{t('nhan-su:bhxh_recon.from')} <input className="input" type="month" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>{t('nhan-su:bhxh_recon.to')} <input className="input" type="month" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <label>{t('nhan-su:bhxh_recon.account')} <input className="input" value={account} onChange={(e) => setAccount(e.target.value.replace(/\D/g, ''))} placeholder={t('nhan-su:bhxh_recon.account_example')} style={{ width: 120 }}
          title={t('nhan-su:bhxh_recon.account_hint')} /></label>
        <button type="button" className="btn btn-sm" disabled={!ready} onClick={() => setShown({ from, to, account })} title={t('nhan-su:bhxh_recon.run_hint')}>{t('nhan-su:bhxh_recon.run')}</button>
      </div>
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {v && v.received !== null && v.diff !== null && <>
        {/* [2026-12-30 08:35 AM Nguyễn Văn Thủy] VFER-D1 — bỏ dải nhắc thuần (gây nhiễu), chỉ giữ báo lỗi / khoá / việc làm ngay (đóng góp) */}
        <div role="status">
          {t('nhan-su:bhxh_recon.received')}: <Money value={v.received} blankZero={false} /> đ · {t('nhan-su:bhxh_recon.paid')}: <Money value={v.paid} blankZero={false} /> đ · {v.diff === 0 ? t('nhan-su:bhxh_recon.matched')
            : <>{v.diff > 0 ? t('nhan-su:bhxh_recon.over') : t('nhan-su:bhxh_recon.advance')}: <Money value={Math.abs(v.diff)} bold /> đ</>}
          {v.pending > 0 && <> · {t('nhan-su:bhxh_recon.pending')}: <Money value={v.pending} /> đ</>}
        </div>
        <DataGrid<BenefitReconMonth> gon maxHeight="none" rows={v.months} rowKey={(r) => r.month} storageKey="nhan-su-tra-thay-doi-chieu" exportName={`doi-chieu-tro-cap-bhxh-${v.from}-${v.to}`}
          columns={[
            { key: 'month', header: t('nhan-su:bhxh_recon.month'), type: 'code', width: 100 },
            { key: 'received', header: t('nhan-su:bhxh_recon.received'), type: 'money', sum: true, width: 150 },
            { key: 'paid', header: t('nhan-su:bhxh_recon.paid'), type: 'money', sum: true, width: 150 },
            { key: 'diff', header: t('nhan-su:bhxh_recon.diff'), type: 'money', sum: true, width: 140 },
            { key: 'running', header: t('nhan-su:bhxh_recon.running'), type: 'money', bold: true, width: 160 },
          ]} />
        <b>{t('nhan-su:bhxh_recon.receipts')}</b>
        <DataGrid<BenefitReceipt> gon maxHeight="none" rows={v.receipts} rowKey={(r) => `${r.entryId}-${r.account}`} storageKey="nhan-su-tra-thay-phieu-thu" exportName={`phieu-thu-bhxh-${v.from}-${v.to}`}
          emptyText={t('nhan-su:bhxh_recon.empty', { account: v.account ?? '' })}
          columns={[
            { key: 'postingDate', header: t('nhan-su:bhxh_recon.posting_date'), type: 'date', width: 110 },
            { key: 'docNo', header: t('nhan-su:bhxh_recon.doc_no'), type: 'code', width: 170 },
            { key: 'partnerName', header: t('nhan-su:bhxh_recon.partner'), width: 200 },
            { key: 'account', header: t('nhan-su:bhxh_recon.credit_account'), type: 'code', width: 90 },
            { key: 'description', header: t('nhan-su:bhxh_recon.description'), width: 280 },
            { key: 'amount', header: t('nhan-su:bhxh_recon.amount'), type: 'money', sum: true, bold: true, width: 140 },
          ]} />
        <div className="muted">{t('nhan-su:bhxh_recon.note')}</div>
      </>}
    </div>
  );
}
