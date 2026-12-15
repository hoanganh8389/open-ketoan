/**
 * BH18 thẻ Báo cáo (NT-BH-099 B5 / B7): ô chọn "Báo cáo" ở cột trái + số tổng của báo cáo dạng chữ; bộ lọc ở thanh ngang (ô riêng ở "Tất cả bộ lọc"); bảng bên phải.
 * Gồm 4 báo cáo đã có (số liệu, cột, Excel không đổi): Theo chương trình × cửa hàng, Theo hạn mức, Chi phí khuyến mại, Quyết toán quà
 * (hai cái sau chỉ người có quyền báo cáo máy bán `pos:report`).
 */
// [2026-12-07 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-099 B5: thẻ Báo cáo — chọn báo cáo ở cột trái (đóng góp)
import { useRef } from 'react';
import { ChonMuc, DauBangLoc } from '../../lib';
import { ChiPhiKmPage } from '../ChiPhiKmPage';
import { QuyetToanQuaPage } from '../QuyetToanQuaPage';
import { PromoReportTab } from './Drafts';
import { HanMucCtkmList, HanMucReport } from './HanMucTab';
// [2026-12-07 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-100 (D4): báo cáo Nhật ký thay đổi CTKM (đóng góp)
import { NhatKyCtkm } from './NhatKyCtkm';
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
  // [2026-12-07 03:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8: báo cáo đã mở giữ nguyên (chỉ ẩn) — đổi báo cáo rồi quay lại thấy đúng bộ lọc, bảng đang xem (đóng góp)
  const daMo = useRef(new Set<BaoCaoBh18>()).current;
  daMo.add(baoCao);
  const an = (b: BaoCaoBh18) => (b === baoCao ? undefined : { display: 'none' });
  return (
    <DauBangLoc.Provider value={chon}>
      {daMo.has('theo-ct') && <div style={an('theo-ct')}><PromoReportTab today={today} /></div>}
      {daMo.has('han-muc') && <div style={an('han-muc')}><HanMucReport today={today} dauBang={<HanMucCtkmList onOpen={onOpenLimit} />} /></div>}
      {daMo.has('chi-phi-km') && <div style={an('chi-phi-km')}><ChiPhiKmPage embedded /></div>}
      {daMo.has('quyet-toan-qua') && <div style={an('quyet-toan-qua')}><QuyetToanQuaPage embedded /></div>}
      {daMo.has('nhat-ky-ctkm') && <div style={an('nhat-ky-ctkm')}><NhatKyCtkm today={today} /></div>}
    </DauBangLoc.Provider>
  );
}
