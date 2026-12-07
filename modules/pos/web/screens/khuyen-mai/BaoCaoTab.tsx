/**
 * BH18 thẻ Báo cáo (NT-BH-099 B5 / B7): ô chọn "Báo cáo" ở cột trái + số tổng của báo cáo dạng chữ; bộ lọc ở thanh ngang (ô riêng ở "Tất cả bộ lọc"); bảng bên phải.
 * Gồm 4 báo cáo đã có (số liệu, cột, Excel không đổi): Theo chương trình × cửa hàng, Theo hạn mức, Chi phí khuyến mại, Quyết toán quà
 * (hai cái sau chỉ người có quyền báo cáo máy bán `pos:report`).
 */
// [2026-12-07 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-099 B5: thẻ Báo cáo — chọn báo cáo ở cột trái (đóng góp)
import { ChonMuc, DauBangLoc } from '../../lib';
import { ChiPhiKmPage } from '../ChiPhiKmPage';
import { QuyetToanQuaPage } from '../QuyetToanQuaPage';
import { PromoReportTab } from './Drafts';
import { HanMucCtkmList, HanMucReport } from './HanMucTab';
import type { BaoCaoBh18, BaoCaoInfo } from './the-bh18';

export function BaoCaoTab({ today, baoCao, list, onChon, onOpenLimit }: {
  today: string; baoCao: BaoCaoBh18; list: readonly BaoCaoInfo[]; onChon: (b: BaoCaoBh18) => void; onOpenLimit: (key: string) => void;
}) {
  const info = list.find((b) => b.key === baoCao);
  // [2026-12-07 01:28 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B7: ô chọn báo cáo ở cột trái cùng kiểu ô chọn của thẻ Tổng quan / CTKM; bộ lọc ở thanh ngang (đóng góp)
  const chon = (
    <ChonMuc label="Báo cáo" value={baoCao} onChange={(k) => onChon(k as BaoCaoBh18)}
      title={info ? `${info.title}. Đổi báo cáo: số tổng bên dưới và bảng đổi theo; ô lọc riêng của báo cáo ở "Tất cả bộ lọc"` : 'Chọn báo cáo'}
      items={list.map((b) => ({ key: b.key, label: b.label, hint: b.title }))} />
  );
  return (
    <DauBangLoc.Provider value={chon}>
      {baoCao === 'theo-ct' && <PromoReportTab key="theo-ct" today={today} />}
      {baoCao === 'han-muc' && <HanMucReport key="han-muc" today={today} dauBang={<HanMucCtkmList onOpen={onOpenLimit} />} />}
      {baoCao === 'chi-phi-km' && <ChiPhiKmPage key="chi-phi-km" embedded />}
      {baoCao === 'quyet-toan-qua' && <QuyetToanQuaPage key="quyet-toan-qua" embedded />}
    </DauBangLoc.Provider>
  );
}
