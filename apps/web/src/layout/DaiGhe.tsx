// [2026-12-21 02:58 PM Võ Hoàng] BL-23 — dải ghế và hộp "Đổi nơi làm việc": ghế của tôi, báo trước từng thẻ trước khi chuyển (UAT66, UAT67; mockup W01, W02) (đóng góp)
// [2026-12-22 09:10 PM Nguyễn Văn Thủy] HT12-CHUAN — gỡ hộp Đổi nơi làm việc (ghế + bảng thẻ): nút chi nhánh chỉ mở hộp chọn chi nhánh gọn; ghế tự theo chi nhánh (đóng góp)
import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useT } from '@bizcity/web-shell/i18n';
import { useAuth } from '@/lib/auth';
import { useWorkBranch } from '@/lib/workBranch';
import { gheDangNgoi, gioMayChu, nhanGhe, nhoGheDaChon, roiGhe, thongBaoRoiGhe, useGheCuaToi, useGheDaChon, useTuRoiGheHetGio, type Chu, type GheDto } from '@/lib/ghe';


// [2026-12-23 06:30 PM Nguyễn Văn Thủy] HT12-CHUAN — gộp main: giữ tự rời ghế hết giờ + dải vàng báo (L2-01), bỏ dải ghế thường trực (HT12 đã gỡ theo yêu cầu) (đóng góp)
/** Ghế hết giờ thì tự rời và báo dải vàng; không còn dải ghế thường trực. */
export function DaiGhe() {
  const { t } = useT();
  const { user } = useAuth();
  const q = useGheCuaToi();
  const cn = useWorkBranch();
  const daChon = useGheDaChon();
  const ds = q.data?.ghe ?? [];
  const ngoi = gheDangNgoi(ds, cn, daChon);
  // [2026-12-22 11:26 AM Võ Hoàng] L2-01 — ghế hết giờ thì tự rời: hẹn giờ + xét lại khi mở lại cửa sổ; ghế đang ngồi vừa thôi hiệu lực ⇒ về ghế kế tiếp
  //   (ghế theo chi nhánh, vd kế toán chi nhánh), báo bằng dải vàng dưới thanh thẻ tới khi người dùng đóng (UAT63, EX10; mockup W01) (đóng góp)
  useTuRoiGheHetGio();
  const [bao, setBao] = useState<Chu | null>(null);
  const truoc = useRef<{ chu: string; ghe?: GheDto }>({ chu: '' });
  const chu = `${user?.tenant.id ?? ''}:${user?.id ?? ''}`;
  useEffect(() => {
    if (!q.data) return;
    if (truoc.current.chu !== chu) { truoc.current = { chu, ghe: ngoi }; setBao(null); return; } // người khác đăng nhập: không báo ghế của người trước
    const r = roiGhe(truoc.current.ghe, ngoi, ds);
    if (r) {
      setBao(thongBaoRoiGhe(r, (g) => nhanGhe(g, t), gioMayChu(q.data.bayGio, q.dataUpdatedAt)));
      if (daChon === r.cu.id) nhoGheDaChon(r.moi.id); // nhớ ghế mới: ghế cũ được gia hạn sau cũng không tự nhảy về
    }
    truoc.current = { chu, ghe: ngoi };
  }, [q.data, ngoi?.id, chu]); // eslint-disable-line react-hooks/exhaustive-deps
  const daiBao = bao && (
    <div className="dai-roi-ghe" role="alert">
      <span>{t(bao.key, bao.args)}</span>
      <button type="button" className="dai-roi-ghe-dong" title={t('ui.close')} aria-label={t('ui.close')} onClick={() => setBao(null)}><X size={14} /></button>
    </div>
  );
  return daiBao || null;
}
