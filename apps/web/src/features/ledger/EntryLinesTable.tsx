/**
 * Bảng dòng định khoản của một bút toán (dùng ở chi tiết chứng từ và chi tiết bút toán).
 */
import { Money } from '@/components/ui';
import { BangNho } from '@/components/khung';

export interface EntryLine {
  lineNo: number;
  pairNo: number;
  accountCode: string;
  accountName: string;
  debit: number;
  credit: number;
  part: string;
  taxCode: string | null;
  description: string;
  partnerName?: string | null;
  productSku?: string | null;
}

const PART_LABEL: Record<string, string> = { goods: 'Tiền hàng', tax: 'Thuế', cogs: 'Giá vốn', discount: 'Chiết khấu', payment: 'Thanh toán', other: 'Khác' };

export function EntryLinesTable({ lines }: { lines: EntryLine[] }) {
  const debit = lines.reduce((s, l) => s + l.debit, 0);
  const credit = lines.reduce((s, l) => s + l.credit, 0);
  return (
    <>
    {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
    <BangNho rows={lines} rowKey={(l) => String(l.lineNo)} footerLabel={false} columns={[
      { key: 'pairNo', header: 'Cặp', className: 'muted', footer: () => 'Cộng' },
      { key: 'accountCode', header: 'Tài khoản', render: (l) => <><span className="mono">{l.accountCode}</span> <span className="muted">{l.accountName}</span></> },
      { key: 'description', header: 'Diễn giải', render: (l) => <>{l.description}{l.partnerName ? <span className="muted"> · {l.partnerName}</span> : null}</> },
      { key: 'part', header: 'Phần', render: (l) => PART_LABEL[l.part] ?? l.part },
      { key: 'taxCode', header: 'Thuế', className: 'mono' },
      { key: 'debit', header: 'Nợ', className: 'num', render: (l) => <><Money value={l.debit} /></>, footer: () => <><Money value={debit} /></> },
      { key: 'credit', header: 'Có', className: 'num', render: (l) => <><Money value={l.credit} /></>, footer: () => <><Money value={credit} /></> },
    ]} />
    </>
  );
}
