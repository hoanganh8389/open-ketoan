// [2026-12-24 10:05 PM Nguyễn Văn Thủy] BAN-BUON — màn Bán buôn (BH32): chứng từ bán buôn kiêm xuất kho, cùng khung phiếu bán (module phieu-ban) (đóng góp)
/**
 * BÁN BUÔN (BH32) — một chứng từ: hoá đơn bán buôn kiêm xuất kho (không phiếu xuất con). Ghi sổ sinh trong cùng chứng từ bút toán doanh thu /
 * công nợ / thuế và xuất kho giá vốn; tồn kho trừ như phiếu bán. Lý do (*) ở đầu phiếu quyết định nhóm TK (thường / nội bộ) theo ACC41.
 * Dữ liệu: phiếu bán module phieu-ban Loại bán = Bán buôn (/api/v1/m/phieu-ban/docs?saleType=wholesale), số dải riêng BB + yyMM + 6 số.
 */
import { PhieuHangPage } from '@/components/phieu-hang/PhieuHangPage';
import type { TradeDoc } from '@/lib/tradeDocs';

/** Không có dữ liệu mẫu: màn chạy API thật (mảng cố định để tradeApi không dựng lại mỗi lần vẽ). */
const NO_SEED: TradeDoc[] = [];

export function BanBuonPage() {
  return <PhieuHangPage kind="sale" code="BH32" seed={NO_SEED} banBuon helpKey="ban-buon"
    subtitle="Hoá đơn bán buôn kiêm xuất kho: bán cho khách hàng, xuất bán chi nhánh khác MST, trả hàng nội bộ — chọn Lý do, ghi sổ là vào sổ và trừ tồn" />;
}
