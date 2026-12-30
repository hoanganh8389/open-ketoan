/**
 * Phiếu bán hàng (BH10) và hàng bán trả lại (BH11) — màn dùng chung components/phieu-hang, dữ liệu thật của module phieu-ban
 * (lib/tradeDocs.ts → /api/v1/m/phieu-ban/docs, phiếu NT-BH-015). Phiếu thử cũ lưu ở trình duyệt không chuyển sang sổ: báo một lần.
 */
// [2026-11-13 11:55 PM Võ Hoàng] NGHIEM-THU — NT-BH-015: BH10 / BH11 chạy API thật, bỏ dữ liệu mẫu, báo phiếu thử cũ (đóng góp)
// [2026-12-23 10:08 AM Võ Hoàng] S047-20 — PR hai: chữ còn lại qua t() (vùng banhang), màn vi không đổi chữ (đóng góp)
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { hasMockChanges, KIND_INFO, type TradeDoc, type TradeKind } from '@/lib/tradeDocs';
import { PageHeader } from '@/components/PageHeader';
import { TheDanhSach } from '@/components/khung/ThanhDanhSach';
import { useTheModule } from '../../the-module';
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

// [2026-12-29 08:25 PM Nguyễn Văn Thủy] POS-VAO-BAN-HANG — POS cùng phân hệ Bán hàng, chỉ khác nguồn: BH10 / BH11 một màn hai thẻ
//   Phiếu kế toán | Máy POS (đơn / phiếu trả từ máy bán, trước là BH13 / BH14). Thẻ ghi trên địa chỉ (?nguon=pos), quyền xem POS vẫn là pos:report (đóng góp)
type Nguon = 'ke-toan' | 'pos';

function TrangPhieuBan({ kind, code, posPath, subtitle }: { kind: TradeKind; code: string; posPath: string; subtitle: string }) {
  const { t } = useT();
  const [sp, setSp] = useSearchParams();
  const { C: Pos, co: coPos } = useTheModule('pos', posPath);
  const nguon: Nguon = coPos && sp.get('nguon') === 'pos' ? 'pos' : 'ke-toan';
  const the = coPos ? (
    <TheDanhSach ds={[['ke-toan', <span title={t('banhang:phieu.nguon_ke_toan_tip')}>{t('banhang:phieu.nguon_ke_toan')}</span>], ['pos', <span title={t('banhang:phieu.nguon_pos_tip')}>{t('banhang:phieu.nguon_pos')}</span>]] as const}
      chon={nguon} onChon={(k: Nguon) => setSp(k === 'pos' ? { nguon: 'pos' } : {}, { replace: true })} />
  ) : null;
  if (nguon === 'pos' && Pos) return (
    <>
      <PageHeader title={KIND_INFO[kind].label} code={code} helpKey={kind === 'sale' ? 'pos-don-ban' : 'pos-tra-hang'} subtitle={subtitle} />
      {the}
      <Pos nhung />
    </>
  );
  return (
    <>
      <OldMockNotice kind={kind} />
      {/* [2026-12-23 03:20 PM Nguyễn Văn Thủy] LOI-HDSD-#44 — màn không còn Bỏ duyệt: sửa bằng Lập điều chỉnh, huỷ bằng Huỷ (đảo) (đóng góp) */}
      <PhieuHangPage kind={kind} code={code} seed={NO_SEED} subtitle={subtitle} the={the} />
    </>
  );
}

export function PhieuBanPage() {
  const { t } = useT();
  return <TrangPhieuBan kind="sale" code="BH10" posPath="/app/pos/don-ban" subtitle={t('banhang:phieu.sale_subtitle')} />;
}

export function HangBanTraLaiPage() {
  const { t } = useT();
  return <TrangPhieuBan kind="sale_return" code="BH11" posPath="/app/pos/tra-hang" subtitle={t('banhang:phieu.return_subtitle')} />;
}
