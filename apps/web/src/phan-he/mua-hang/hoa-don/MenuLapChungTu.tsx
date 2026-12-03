// [2026-12-03 06:30 PM Nguyễn Văn Thủy] MH22 — nút "Lập chứng từ ▾" của một hoá đơn: việc chính theo phân loại (mua hàng / dịch vụ), đã lập thì "Xem" (đóng góp)
import { useQuery } from '@tanstack/react-query';
import { NutMenu, type MucMenu } from '@/components/NutMenu';
import { invoiceApi, type InvoiceRow } from './api';

export type ViecHoaDon = 'mua-hang' | 'dich_vu' | 'chi' | 'unc' | 'danh-dau' | 'bo-danh-dau' | 'doi-dich-vu' | 'doi-hang' | 'xem' | 'xem-chung-tu' | 'lien-quan' | 'sua';

const khongDung = (r: InvoiceRow) => r.status === 'cancelled' || [4, 6].includes(Number(((r.data?.gdt ?? {}) as { tthai?: number }).tthai));

export function MenuLapChungTu({ row, onViec, primary }: { row: InvoiceRow; onViec: (v: ViecHoaDon, row: InvoiceRow) => void; primary?: boolean }) {
  const tc = useQuery({ queryKey: ['mua-hang', 'invoice-posting-options'], staleTime: 300_000, queryFn: () => invoiceApi.tuyChon() });
  const go = (v: ViecHoaDon) => () => onViec(v, row);
  const cls = `btn btn-sm${primary ? ' btn-primary' : ''}`;
  if (khongDung(row)) return <button type="button" className="btn btn-sm" onClick={go('lien-quan')} title="Hoá đơn bị thay thế / huỷ: không hạch toán. Xem chuỗi hoá đơn thay thế">Xem HĐ liên quan</button>;
  const dv = row.phanLoai === 'dich_vu';
  const tt = tc.data?.thanhToan ?? 'chua';
  const chinh: ViecHoaDon = dv ? (tt === 'tien_mat' ? 'chi' : tt === 'chuyen_khoan' ? 'unc' : 'dich_vu') : 'mua-hang';
  const items: MucMenu[] = [
    { key: 'mua-hang', label: 'Lập chứng từ mua hàng (nhập kho)', onClick: go('mua-hang'), title: row.unmatched ? `${row.unmatched} dòng chưa nhận diện mã — chọn mã trước` : 'Mở phiếu nhập điền sẵn dòng hàng, số / ngày hoá đơn' },
    { key: 'dich_vu', label: 'Lập chứng từ mua dịch vụ', onClick: go('dich_vu'), title: 'Nợ TK chi phí / Có 331, thuế vào 1331' },
    { key: 'chi', label: 'Lập phiếu chi tiền mặt', onClick: go('chi') },
    { key: 'unc', label: 'Lập uỷ nhiệm chi', onClick: go('unc') },
    row.hachToan ? { key: 'bo-danh-dau', label: 'Bỏ đánh dấu đã hạch toán', onClick: go('bo-danh-dau'), tach: true }
      : { key: 'danh-dau', label: 'Đánh dấu đã hạch toán', onClick: go('danh-dau'), tach: true, title: 'Hoá đơn đã hạch toán ở nơi khác: không nhắc lập chứng từ nữa' },
    dv ? { key: 'doi-hang', label: 'Chuyển thành hoá đơn mua hàng', onClick: go('doi-hang') } : { key: 'doi-dich-vu', label: 'Chuyển thành hoá đơn mua dịch vụ', onClick: go('doi-dich-vu') },
    { key: 'sua', label: 'Sửa hoá đơn / chọn mã hàng', onClick: go('sua') },
  ];
  if (row.daLap) return <NutMenu className={cls} label="Xem" onClick={go('xem')} items={items} title="Xem chứng từ đã lập từ hoá đơn này" />;
  const chu: Record<string, string> = { 'mua-hang': 'Lập chứng từ mua hàng', dich_vu: 'Lập chứng từ mua dịch vụ', chi: 'Lập phiếu chi', unc: 'Lập uỷ nhiệm chi' };
  return <NutMenu className={cls} label={chu[chinh]} onClick={go(chinh)} items={items.filter((m) => m.key !== chinh)} />;
}
