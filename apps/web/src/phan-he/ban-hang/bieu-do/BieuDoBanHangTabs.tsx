// [2026-12-14 09:35 AM Võ Hoàng] NGHIEM-THU — NT-BH-123: BH29 hai thẻ — "Tốc độ bán hàng" (sổ kế toán) và "Bán lẻ tại quầy" (BH16 của module pos, đơn máy bán) (đóng góp)
/**
 * BH29 Biểu đồ bán hàng: một màn, hai thẻ (Hoàng chốt 14/12 — gộp BH16 Tổng quan bán lẻ vào BH29).
 *   - Tốc độ bán hàng: BieuDoBanHangPage (sổ kế toán: doanh thu thuần, giá vốn, tồn, nhãn, vùng…).
 *   - Bán lẻ tại quầy: màn BH16 của module pos (đơn máy bán: gồm thuế, theo giờ, hình thức thanh toán, bill thiếu số, kênh × cửa hàng).
 *     Lấy thành phần qua sổ đăng ký module web (SDK_WEB, route /app/pos/tong-quan) — khung Core không import mã module; module pos tắt
 *     hoặc người xem không có quyền pos:report thì không có thẻ này. Số của thẻ giữ nguyên như màn Tổng quan trên máy bán (cùng cách tính).
 * Thẻ ghi trên địa chỉ (?the=ban-le) để ghim / gửi link mở đúng thẻ.
 */
import type { ComponentType } from 'react';
import { useSearchParams } from 'react-router-dom';
import '@/components/bieu-do/bieu-do.css';
import { PageHeader } from '@/components/PageHeader';
import { useAuth } from '@/lib/auth';
import { useEnabledModules } from '../../../layout/useAppMenu';
import { SDK_WEB } from '../../sdk-modules';
import { BieuDoBanHangPage } from './BieuDoBanHangPage';

const BH16_PATH = '/app/pos/tong-quan';

// [2026-12-14 11:30 AM Võ Hoàng] NGHIEM-THU — NT-BH-123 (góp ý 14/12): tiêu đề + mã BH29 như các màn khác; hai thẻ kiểu thẻ chính BH18 (tabs-chinh);
//   thẻ Bán lẻ tại quầy không còn tiêu đề BH16 (thành phần nhận `nhung`), nội dung cùng khung giao diện biểu đồ (.bd) với Tốc độ bán hàng (đóng góp)
type BanLeProps = { nhung?: boolean };

function banLeTaiQuay(): { component: ComponentType<BanLeProps>; permission?: string } | null {
  const pos = SDK_WEB.find((m) => m.meta.key === 'pos');
  return (pos?.routes.find((r) => r.path === BH16_PATH) as { component: ComponentType<BanLeProps>; permission?: string } | undefined) ?? null;
}

export function BieuDoBanHangTabs() {
  const [sp, setSp] = useSearchParams();
  const { can } = useAuth();
  const enabled = useEnabledModules();
  const banLe = banLeTaiQuay();
  const coBanLe = Boolean(banLe && (!enabled || enabled.has('pos')) && (!banLe.permission || can(banLe.permission)));
  const the = coBanLe && sp.get('the') === 'ban-le' ? 'ban-le' : 'toc-do';
  const chon = (k: 'toc-do' | 'ban-le') => setSp(k === 'ban-le' ? { the: 'ban-le' } : {}, { replace: true });
  const BanLe = banLe?.component;
  return (
    <div>
      <PageHeader helpKey={the === 'ban-le' ? 'pos-tong-quan' : 'bieu-do-ban-hang'} title="Biểu đồ bán hàng" code="BH29"
        subtitle="Tốc độ bán hàng: theo sổ kế toán (doanh thu thuần trước thuế, giá vốn, tồn, nhãn, vùng). Bán lẻ tại quầy: theo đơn máy bán (gồm thuế, theo giờ, hình thức thanh toán, kênh, bill thiếu số)." />
      {coBanLe && (
        <div className="tabs tabs-chinh" role="tablist" style={{ margin: '8px 0' }}>
          <button type="button" role="tab" aria-selected={the === 'toc-do'} className={`tab ${the === 'toc-do' ? 'active' : ''}`} onClick={() => chon('toc-do')}
            title="Theo sổ kế toán: doanh thu thuần (trước thuế, đã trừ trả lại), giá vốn, lợi nhuận gộp, vòng quay tồn, nhãn, vùng">Tốc độ bán hàng</button>
          <button type="button" role="tab" aria-selected={the === 'ban-le'} className={`tab ${the === 'ban-le' ? 'active' : ''}`} onClick={() => chon('ban-le')}
            title="Theo đơn máy bán: doanh thu gồm thuế, theo giờ, hình thức thanh toán, chi nhánh, mặt hàng, kênh, bill thiếu số — cùng số với Tổng quan trên máy bán">Bán lẻ tại quầy</button>
        </div>
      )}
      <div className="bd bd-trong">{the === 'ban-le' && BanLe ? <BanLe nhung /> : <BieuDoBanHangPage />}</div>
    </div>
  );
}
