/**
 * [2026-12-15 01:00 AM Nguyễn Văn Thủy] TIEN — bước 5 tài liệu 57: nút "Trả tiền" ở Mua hàng (danh sách, trong phiếu) dùng chung luồng của Quỹ (đóng góp)
 *   B1 màn Trả tiền theo hoá đơn (NCC + chứng từ tích sẵn, mặc định Uỷ nhiệm chi) → B2 Uỷ nhiệm chi / Phiếu chi điền sẵn, bấm Ghi sổ.
 *   Một lần trả = một chứng từ tiền (UNC… / PC…) nằm ở Tiền gửi / Tiền mặt, Tham chiếu về phiếu nhập; không lập chứng từ UC ở Mua nữa.
 */
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { TheoHoaDon, type KetQuaTheoHoaDon } from './TheoHoaDon';
import { CashVoucherForm } from './CashVoucherForm';

export function TraTienChung({ ncc, chonSan, onClose, onDone }: {
  ncc?: string;
  /** Số chứng từ mua tích sẵn. */
  chonSan?: string[];
  onClose: () => void;
  /** Ghi sổ xong: số chứng từ tiền vừa lập. */
  onDone?: (docNo: string) => void;
}) {
  const qc = useQueryClient();
  const [kq, setKq] = useState<KetQuaTheoHoaDon | null>(null);
  if (!kq) return <TheoHoaDon chieu="chi" phuongThuc="tien-gui" partnerCode={ncc} chonSan={chonSan} onClose={onClose} onTiep={setKq} />;
  return <CashVoucherForm type={kq.type as 'payment' | 'bank_payment'} initial={kq.initial} onClose={onClose}
    onSaved={(docNo) => { void qc.invalidateQueries(); onDone?.(docNo); onClose(); }} />;
}
