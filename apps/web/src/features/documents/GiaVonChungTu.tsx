// [2026-12-21 10:00 AM Nguyễn Văn Thủy] HT — giá vốn trên từng phiếu: xem / sửa / ước tính dòng giá vốn (đóng góp)
/**
 * Thẻ "Giá vốn" của chứng từ: dòng giá vốn nằm ngay trên phiếu (bút toán giá vốn gắn số phiếu), lần tính giá vốn cuối
 * và lịch sử ghi đè (tính giá vốn / sửa tay). Sửa = ghi đè số tiền, không đảo bút toán; lần tính giá vốn sau sẽ ghi đè lại.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { ErrorBox, Loading, NumInput, Hoi } from '@/components/ui';
import { BangNho } from '@/components/khung';
import { useQuyenMan } from '@/lib/auth';
import { useT } from '@bizcity/web-shell/i18n';

interface CogsLine { entryId: string; pairNo: number; branchCode: string; sku: string | null; name: string; debitAccount: string; creditAccount: string; amount: number; qty: number | null; unitCost: number | null }
interface CogsHist { runId: string | null; mode: string; before: number; after: number; actor: string; note: string; at: string; branchCode: string }

const MODE: Record<string, string> = { post: 'Ghi lần đầu', fill: 'Tính giá vốn (ghi đè)', repost: 'Tính giá vốn (lập lại)', manual: 'Sửa tay' };

export function GiaVonChungTu({ eventId }: { eventId: string }) {
  const { t } = useT();
  const qc = useQueryClient();
  // [2026-12-29 09:51 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — Sửa giá vốn luôn hiện, thiếu quyền periods:lock thì khoá kèm lý do (đóng góp)
  const khoaSua = useQuyenMan().lyDoMa('periods:lock');
  const q = useQuery({ queryKey: ['document-cogs', eventId], queryFn: () => api.get<{ lines: CogsLine[]; history: CogsHist[] }>(`/api/v1/inventory/document-cogs/${eventId}`) });
  const [sua, setSua] = useState<Record<string, number> | null>(null);
  const [note, setNote] = useState('');
  const key = (l: CogsLine) => `${l.entryId}:${l.pairNo}`;
  const save = useMutation({
    mutationFn: () => api.post('/api/v1/inventory/document-cogs', {
      eventId, note,
      lines: (q.data?.lines ?? []).filter((l) => sua && sua[key(l)] !== l.amount).map((l) => ({ entryId: l.entryId, pairNo: l.pairNo, amount: sua![key(l)] ?? l.amount })),
    }),
    onSuccess: () => { setSua(null); setNote(''); void qc.invalidateQueries(); },
  });
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={errorText(q.error)} />;
  const lines = q.data?.lines ?? [];
  const hist = q.data?.history ?? [];
  const total = lines.reduce((s, l) => s + (sua ? (sua[key(l)] ?? l.amount) : l.amount), 0);
  const last = hist.find((h) => h.runId);
  const changed = sua ? lines.some((l) => sua[key(l)] !== l.amount) : false;

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
        <span>Lần tính giá vốn cuối: <b>{last ? `#${last.runId} · ${dateTime(last.at)}` : 'chưa tính (giá vốn ước tính lúc ghi)'}</b></span>
        <Hoi text="Giá vốn ghi ngay trên phiếu: lúc ghi lấy đơn giá lần tính gần nhất (chưa có thì 0). Tính giá vốn (ACC49) ghi đè số tiền, không đảo bút toán." />
        <span style={{ flex: 1 }} />
        {lines.length > 0 && !sua && <button className="btn btn-sm" disabled={!!khoaSua} title={khoaSua} onClick={() => setSua(Object.fromEntries(lines.map((l) => [key(l), l.amount])))}>Sửa giá vốn</button>}
      </div>
      {lines.length === 0 ? <div className="muted">Phiếu không có dòng giá vốn.</div> : (
        <BangNho<CogsLine> rows={lines} rowKey={key} footerLabel="Cộng" columns={[
          { key: 'branchCode', header: 'Chi nhánh', type: 'code', width: 90 },
          { key: 'sku', header: 'Mã hàng', type: 'code', width: 120 },
          { key: 'name', header: 'Tên hàng', width: 220 },
          { key: 'debitAccount', header: 'TK Nợ', type: 'code', width: 70 },
          { key: 'creditAccount', header: 'TK Có', type: 'code', width: 70 },
          { key: 'qty', header: 'Số lượng', type: 'qty', width: 80 },
          { key: 'unitCost', header: 'Đơn giá vốn', type: 'money', width: 120, title: 'Giá vốn / số lượng',
            value: (l) => (sua && l.qty ? (sua[key(l)] ?? l.amount) / l.qty : l.unitCost ?? 0) },
          { key: 'amount', header: 'Giá vốn', type: 'money', width: 140, title: 'Số đang ghi trên bút toán giá vốn của phiếu', footerValue: () => total,
            value: (l) => (sua ? sua[key(l)] ?? l.amount : l.amount),
            render: sua ? (l) => <NumInput value={sua[key(l)] ?? l.amount} decimals={0} blankZero={false} onChange={(v) => setSua({ ...sua, [key(l)]: Number(v) || 0 })} /> : undefined },
        ]} />
      )}
      {sua && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6 }}>
          <input className="input" style={{ flex: 1 }} placeholder="Lý do sửa" value={note} onChange={(e) => setNote(e.target.value)} />
          <button className="btn btn-primary" disabled={!changed || save.isPending} title={!changed ? t('ketoan:cogs.save_blocked') : undefined} onClick={() => save.mutate()}>Ghi</button>
          <button className="btn" onClick={() => { setSua(null); save.reset(); }}>Huỷ</button>
        </div>
      )}
      {save.error && <ErrorBox error={errorText(save.error)} />}
      <div style={{ marginTop: 14, marginBottom: 4, fontWeight: 600 }}>Lịch sử giá vốn</div>
      {hist.length === 0 ? <div className="muted">Chưa có lần ghi đè nào.</div> : (
        <BangNho<CogsHist> rows={hist} rowKey={(h, i) => String(i)} footerLabel={false} columns={[
          { key: 'at', header: 'Lúc', width: 140, value: (h) => dateTime(h.at) },
          { key: 'branchCode', header: 'Chi nhánh', type: 'code', width: 90 },
          { key: 'runId', header: 'Lần tính', width: 80, value: (h) => (h.runId ? `#${h.runId}` : '') },
          { key: 'mode', header: 'Cách ghi', width: 160, value: (h) => MODE[h.mode] ?? h.mode },
          { key: 'before', header: 'Trước', type: 'money', width: 120 },
          { key: 'after', header: 'Sau', type: 'money', width: 120 },
          { key: 'actor', header: 'Người', width: 120 },
          { key: 'note', header: 'Lý do', width: 220 },
        ]} />
      )}
    </div>
  );
}
