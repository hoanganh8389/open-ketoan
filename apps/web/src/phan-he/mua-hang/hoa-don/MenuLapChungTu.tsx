// [2026-12-03 06:30 PM Nguyễn Văn Thủy] MH22 — nút "Lập chứng từ ▾" của một hoá đơn: việc chính theo phân loại (mua hàng / dịch vụ), đã lập thì "Xem" (đóng góp)
import { useQuery } from '@tanstack/react-query';
import { NutMenu, type MucMenu } from '@/components/NutMenu';
import { api } from '@/lib/api';
import { LOAI_CHUNG_TU, type InvoiceRow } from './api';

export type ViecHoaDon = 'lap' | 'mua-hang' | 'dich_vu' | 'chi' | 'unc' | 'danh-dau' | 'bo-danh-dau' | 'doi-dich-vu' | 'doi-hang' | 'xem' | 'xem-chung-tu' | 'lien-quan' | 'sua' | 'nhan-hoa-don';

const khongDung = (r: InvoiceRow) => r.status === 'cancelled' || [4, 6].includes(Number(((r.data?.gdt ?? {}) as { tthai?: number }).tthai));

interface MdMua { code: string; name: string; direction: string; isActive: boolean; toStock?: boolean; followUp?: string; accountCode: string | null }
// [2026-12-09 09:00 AM Nguyễn Văn Thủy] MH22 — như mẫu: "Lập chứng từ mua hàng ▾" / "Lập chứng từ mua dịch vụ ▾" (hoá đơn dịch vụ tự gợi ý mua dịch vụ);
//   menu theo việc: mua hàng nhập kho · mua dịch vụ · mua CCDC, TSCĐ, chi phí trả trước · nhận hoá đơn · đánh dấu; không lập phiếu chi / UNC ở đây (đóng góp)
const NHOM_MD: { nhan: string; la: (m: MdMua) => boolean }[] = [
  { nhan: 'Lập chứng từ mua hàng (nhập kho)', la: (m) => m.toStock !== false },
  { nhan: 'Lập chứng từ mua dịch vụ', la: (m) => !m.toStock && (!m.followUp || m.followUp === 'none') },
  { nhan: 'Mua CCDC, TSCĐ, chi phí trả trước (không qua kho)', la: (m) => !m.toStock && Boolean(m.followUp) && m.followUp !== 'none' },
];

export function MenuLapChungTu({ row, onViec, primary }: { row: InvoiceRow; onViec: (v: ViecHoaDon, row: InvoiceRow, mucDich?: string) => void; primary?: boolean }) {
  const go = (v: ViecHoaDon) => () => onViec(v, row);
  const mdQ = useQuery({ queryKey: ['posting-purposes'], staleTime: 60_000, queryFn: () => api.get<MdMua[]>('/api/v1/posting/purposes') });
  const cls = `btn btn-sm${primary ? ' btn-primary' : ''}`;
  if (khongDung(row)) return <button type="button" className="btn btn-sm" onClick={go('lien-quan')} title="Hoá đơn bị thay thế / huỷ: không hạch toán. Xem chuỗi hoá đơn thay thế">Xem HĐ liên quan</button>;
  // [2026-12-04 06:40 PM Nguyễn Văn Thủy] MH22 — một việc chính "Lập chứng từ" (hộp chọn mục đích); bỏ phiếu chi / UNC / đổi loại ở đây — thanh toán lập ở Tiền mặt, Tiền gửi (đóng góp)
  const items: MucMenu[] = [
    { key: 'sua', label: 'Sửa hoá đơn / chọn mã hàng', onClick: go('sua') },
    // [2026-12-07 Nguyễn Văn Thủy] tài liệu 43 bước D — hàng về trước, hoá đơn về sau: gắn hoá đơn vào phiếu nhập đã có (đóng góp)
    ...(row.daLap ? [] : [{ key: 'nhan-hoa-don', label: 'Nhận hoá đơn cho phiếu nhập đã có', onClick: go('nhan-hoa-don'), title: 'Hàng đã nhập kho trước, nay hoá đơn về: chọn phiếu nhập để gắn hoá đơn' }]),
    row.hachToan ? { key: 'bo-danh-dau', label: 'Bỏ đánh dấu đã hạch toán', onClick: go('bo-danh-dau') }
      : { key: 'danh-dau', label: 'Đánh dấu đã hạch toán', onClick: go('danh-dau'), title: 'Hoá đơn đã hạch toán ở nơi khác: không nhắc lập chứng từ nữa' },
  ];
  // [2026-12-04 03:00 PM Nguyễn Văn Thủy] MH22 — đã lập: nút xanh ghi số chứng từ (thay hai cột Lập chứng từ / Chứng từ hạch toán), menu mở từng chứng từ (đóng góp)
  if (row.daLap) {
    const so = [...row.receipts.map((x) => x.docNo || '(nháp)'), ...row.chungTu.map((x) => x.docNo)];
    const moTung: MucMenu[] = [
      ...row.receipts.map((x) => ({ key: `p${x.id}`, label: `Mở chứng từ mua ${x.docNo || '(nháp)'}`, onClick: () => onViec('xem', { ...row, receipts: [x], chungTu: [] }) })),
      ...row.chungTu.map((x) => ({ key: `c${x.id}`, label: `Mở ${LOAI_CHUNG_TU[x.docType] ?? 'chứng từ'} ${x.docNo}`, onClick: () => onViec('xem-chung-tu', { ...row, receipts: [], chungTu: [x] }) })),
    ];
    return <NutMenu className={`${cls} nut-da-lap`} label={<>✓ {so.length ? `${so[0]}${so.length > 1 ? ` +${so.length - 1}` : ''}` : 'Đã hạch toán'}</>} onClick={go('xem')}
      items={[...moTung, ...items.map((m, k) => (k === 0 && moTung.length ? { ...m, tach: true } : m))]}
      title={so.length ? `Đã lập: ${so.join(', ')} — bấm để mở` : `Đã đánh dấu hạch toán${row.hachToan ? ` bởi ${row.hachToan.by}` : ''}`} />;
  }
  // [2026-12-08 08:00 PM Nguyễn Văn Thủy] MH22 — nút xổ chọn MỤC ĐÍCH ngay tại nút (không mở màn rà soát): bấm nút = mục đích gợi ý;
  //   chọn mục đích = mở thẳng phiếu mua (nhập kho, dịch vụ) hoặc thẻ CCDC / TSCĐ / chờ phân bổ (khai nhanh ở phân hệ đó) (đóng góp)
  const dsMd = (mdQ.data ?? []).filter((m) => m.direction === 'purchase' && m.isActive);
  const theoMd: MucMenu[] = NHOM_MD.flatMap((g) => dsMd.filter(g.la).map((m, i) => ({
    key: `md-${m.code}`, tach: i === 0, onClick: () => onViec('lap', row, m.code),
    label: <>{i === 0 && <div className="muted" style={{ fontSize: 11 }}>{g.nhan}</div>}{m.name}{!m.toStock && m.accountCode ? <span className="muted"> · Nợ {m.accountCode}</span> : null}</>,
  })));
  const dichVu = row.phanLoai === 'dich_vu';
  return <NutMenu className={cls} label={dichVu ? 'Lập chứng từ mua dịch vụ' : 'Lập chứng từ mua hàng'} onClick={go('lap')} title={`Bấm: lập ${dichVu ? 'chứng từ mua dịch vụ (hoá đơn nhận diện là dịch vụ)' : 'chứng từ mua hàng'} theo mục đích gợi ý · mũi tên: chọn loại chứng từ khác`} items={[...theoMd, ...items.map((m, k) => (k === 0 && theoMd.length ? { ...m, tach: true } : m))]} />;
}
