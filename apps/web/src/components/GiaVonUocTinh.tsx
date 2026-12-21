// [2026-12-21 10:00 AM Nguyễn Văn Thủy] HT — giá vốn trên từng phiếu: xem / sửa / ước tính dòng giá vốn (đóng góp)
/**
 * Dòng giá vốn ước tính của phiếu đang lập / đang sửa: đơn giá lần tính giá vốn gần nhất (tháng của ngày phiếu trở về trước)
 * × số lượng. Đây là số sẽ ghi lên bút toán giá vốn của phiếu lúc ghi sổ; tính giá vốn (ACC49) sau đó ghi đè số đúng.
 */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useT } from '@bizcity/web-shell/i18n';
import { Hoi, Money } from '@/components/ui';

interface Est { sku: string; qty: number; unitCost: number; amount: number; fromPeriod: string | null }

export function GiaVonUocTinh({ branchCode, date, lines }: { branchCode: string; date: string; lines: { sku: string; qty: number }[] }) {
  const { t } = useT();
  const ls = lines.filter((l) => l.sku && l.qty);
  const q = useQuery({
    queryKey: ['cogs-estimate', branchCode, date, ls.map((l) => `${l.sku}:${l.qty}`).join(',')],
    enabled: Boolean(branchCode && date && ls.length),
    staleTime: 30_000,
    queryFn: () => api.post<Est[]>('/api/v1/inventory/cogs-estimate', { branchCode, date, lines: ls }),
  });
  if (!ls.length || !q.data) return null;
  const total = q.data.reduce((s, x) => s + x.amount, 0);
  const thieu = q.data.filter((x) => !x.fromPeriod).length;
  const ky = [...new Set(q.data.map((x) => x.fromPeriod).filter(Boolean))].sort().pop();
  return (
    <div className="muted" style={{ fontSize: 12, marginTop: 4, display: 'flex', gap: 6, alignItems: 'center' }}>
      {t('ketoan:cogs.estimate')} <b style={{ color: 'var(--text)' }}><Money value={total} blankZero={false} /></b>
      {ky && <span>{t('ketoan:cogs.estimate_period', { period: `${ky.slice(5)}/${ky.slice(0, 4)}` })}</span>}
      {thieu > 0 && <span>{t('ketoan:cogs.estimate_missing', { n: thieu })}</span>}
      <Hoi text={t('ketoan:cogs.estimate_help')} />
    </div>
  );
}
