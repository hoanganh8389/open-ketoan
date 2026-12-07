/**
 * BH18 thẻ Báo cáo (NT-BH-099 B5): ô chọn "Báo cáo" đầu bảng lọc bên trái; bộ lọc + số tổng đổi theo báo cáo đang chọn; bảng bên phải.
 * Gồm 4 báo cáo đã có (số liệu, cột, Excel không đổi): Theo chương trình × cửa hàng, Theo hạn mức, Chi phí khuyến mại, Quyết toán quà
 * (hai cái sau chỉ người có quyền báo cáo máy bán `pos:report`).
 */
// [2026-12-07 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-099 B5: thẻ Báo cáo — chọn báo cáo ở cột trái (đóng góp)
import { DauBangLoc } from '../../lib';
import { ChiPhiKmPage } from '../ChiPhiKmPage';
import { QuyetToanQuaPage } from '../QuyetToanQuaPage';
import { PromoReportTab } from './Drafts';
import { HanMucCtkmList, HanMucReport } from './HanMucTab';
import type { BaoCaoBh18, BaoCaoInfo } from './the-bh18';

export function BaoCaoTab({ today, baoCao, list, onChon, onOpenLimit }: {
  today: string; baoCao: BaoCaoBh18; list: readonly BaoCaoInfo[]; onChon: (b: BaoCaoBh18) => void; onOpenLimit: (key: string) => void;
}) {
  const info = list.find((b) => b.key === baoCao);
  const chon = (
    <label className="rp-field" title={info ? `${info.title}. Đổi báo cáo: bộ lọc và số tổng bên dưới đổi theo` : 'Chọn báo cáo'}>
      <span>Báo cáo</span>
      <select className="select input" value={baoCao} onChange={(e) => onChon(e.target.value as BaoCaoBh18)}>
        {list.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
      </select>
    </label>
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
