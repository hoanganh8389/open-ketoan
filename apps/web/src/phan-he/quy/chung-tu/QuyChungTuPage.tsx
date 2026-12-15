// [2026-12-14 11:40 PM Nguyễn Văn Thủy] CHUNG-TU — màn Chứng từ quỹ dạng thẻ như MH11: tách rõ tiền mặt / tiền gửi, gom mọi thu chi (đóng góp)
/**
 * CHỨNG TỪ QUỸ — một màn cho mọi chứng từ tiền, mỗi loại một thẻ (như Tổng hợp mua hàng MH11):
 *   Tất cả · Thu tiền mặt · Chi tiền mặt · Thu tiền gửi · Uỷ nhiệm chi · Chuyển tiền nội bộ · Đề nghị chi.
 * Thẻ phiếu tiền: danh sách phiếu kế toán lập (Nháp / Đã ghi sổ) + khung "Tiền từ chứng từ khác" bên dưới — tiền bán hàng, thu tiền
 * khách, trả tiền NCC (Mua hàng)… ghi thẳng trong bút toán của chứng từ gốc, chỉ xem, bấm đúp mở chứng từ gốc.
 * Đề nghị chi không phát sinh kinh tế: chỉ Nháp / Duyệt, duyệt xong mới lập phiếu chi / uỷ nhiệm chi.
 * Thẻ đang mở nhớ trên đường dẫn (?the=…) để mở thẳng từ menu, sơ đồ.
 */
import { useSearchParams } from 'react-router-dom';
import { CashVouchersPage } from '@/features/vouchers/CashVouchersPage';
import { TienTuChungTu } from '@/features/vouchers/TienTuChungTu';
import { CashTransfersPage } from '@/features/documents/CashTransfersPage';
import { PaymentRequestsPage } from '../debts/PaymentRequestsPage';

const THE = [
  ['tat-ca', 'Tất cả'], ['thu-tm', 'Thu tiền mặt'], ['chi-tm', 'Chi tiền mặt'], ['thu-tg', 'Thu tiền gửi'], ['unc', 'Uỷ nhiệm chi'],
  ['chuyen-tien', 'Chuyển tiền nội bộ'], ['de-nghi', 'Đề nghị chi'],
] as const;
type The = (typeof THE)[number][0];

export function QuyChungTuPage() {
  const [sp, setSp] = useSearchParams();
  const the = (THE.find(([k]) => k === sp.get('the'))?.[0] ?? 'tat-ca') as The;
  const chon = (k: The) => { const n = new URLSearchParams(sp); if (k === 'tat-ca') n.delete('the'); else n.set('the', k); setSp(n, { replace: true }); };
  return (
    <>
      <div className="tabs quy-the" role="tablist" style={{ marginBottom: 8 }}>
        {THE.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={the === k} className={`tab ${the === k ? 'active' : ''}`} onClick={() => chon(k)}>{l}</button>)}
      </div>
      {the === 'tat-ca' && <><CashVouchersPage key="tat-ca" type="receipt" tatCa /><TienTuChungTu kind="cash" /><TienTuChungTu kind="bank" /></>}
      {the === 'thu-tm' && <><CashVouchersPage key="thu-tm" type="receipt" /><TienTuChungTu kind="cash" direction="in" /></>}
      {the === 'chi-tm' && <><CashVouchersPage key="chi-tm" type="payment" /><TienTuChungTu kind="cash" direction="out" /></>}
      {the === 'thu-tg' && <><CashVouchersPage key="thu-tg" type="bank_receipt" /><TienTuChungTu kind="bank" direction="in" /></>}
      {the === 'unc' && <><CashVouchersPage key="unc" type="bank_payment" /><TienTuChungTu kind="bank" direction="out" /></>}
      {the === 'chuyen-tien' && <CashTransfersPage />}
      {the === 'de-nghi' && <PaymentRequestsPage />}
    </>
  );
}
