/**
 * Phiếu bán hàng (BH10) và hàng bán trả lại (BH11) — màn dùng chung components/phieu-hang, dữ liệu thật của module phieu-ban
 * (lib/tradeDocs.ts → /api/v1/m/phieu-ban/docs, phiếu NT-BH-015). Phiếu thử cũ lưu ở trình duyệt không chuyển sang sổ: báo một lần.
 */
// [2026-11-13 11:55 PM Võ Hoàng] NGHIEM-THU — NT-BH-015: BH10 / BH11 chạy API thật, bỏ dữ liệu mẫu, báo phiếu thử cũ (đóng góp)
// [2026-12-23 10:08 AM Võ Hoàng] S047-20 — PR hai: chữ còn lại qua t() (vùng banhang), màn vi không đổi chữ (đóng góp)
import { useState } from 'react';
import { hasMockChanges, type TradeDoc, type TradeKind } from '@/lib/tradeDocs';
import { PhieuHangPage } from '@/components/phieu-hang/PhieuHangPage';
import { useT } from '@bizcity/web-shell/i18n';

/** Không còn dữ liệu mẫu: màn chạy API thật (giữ mảng cố định để tradeApi không dựng lại mỗi lần vẽ). */
const NO_SEED: TradeDoc[] = [];

/** Phiếu thử đã lập ở máy này khi màn còn chạy dữ liệu giả: không vào sổ, không chuyển — báo một lần rồi bỏ. */
function OldMockNotice({ kind }: { kind: TradeKind }) {
  const { t } = useT();
  const [show, setShow] = useState(() => hasMockChanges(kind));
  if (!show) return null;
  const dismiss = () => {
    try { localStorage.removeItem(`ketoan.mock.trade.${kind}`); } catch { /* bỏ qua */ }
    setShow(false);
  };
  return (
    <div className="alert alert-warn" style={{ margin: '0 0 8px', display: 'flex', gap: 8, alignItems: 'center' }}>
      <span>{t('banhang:phieu.mock_before')} <b>{t('banhang:phieu.mock_bold')}</b> {t('banhang:phieu.mock_after')}</span>
      <button type="button" className="btn btn-xs" onClick={dismiss}>{t('banhang:phieu.got_it')}</button>
    </div>
  );
}

export function PhieuBanPage() {
  const { t } = useT();
  return (
    <>
      <OldMockNotice kind="sale" />
      {/* [2026-12-23 03:20 PM Nguyễn Văn Thủy] LOI-HDSD-#44 — màn không còn Bỏ duyệt: sửa bằng Lập điều chỉnh, huỷ bằng Huỷ (đảo) (đóng góp) */}
      <PhieuHangPage kind="sale" code="BH10" seed={NO_SEED} subtitle={t('banhang:phieu.sale_subtitle')} />
    </>
  );
}

export function HangBanTraLaiPage() {
  const { t } = useT();
  return (
    <>
      <OldMockNotice kind="sale_return" />
      <PhieuHangPage kind="sale_return" code="BH11" seed={NO_SEED} subtitle={t('banhang:phieu.return_subtitle')} />
    </>
  );
}
