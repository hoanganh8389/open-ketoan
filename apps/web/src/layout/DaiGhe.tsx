// [2026-12-21 02:58 PM Võ Hoàng] BL-23 — dải ghế và hộp "Đổi nơi làm việc": ghế của tôi, báo trước từng thẻ trước khi chuyển (UAT66, UAT67; mockup W01, W02) (đóng góp)
/**
 * Hộp Đổi nơi làm việc (thay hộp Chuyển chi nhánh): trái là các ghế của tôi (ghế không ngồi được thì mờ, có lý do);
 * phải là "Nếu chuyển sang …": từng thẻ đang mở Dùng tiếp / Chỉ xem / Cần ghế khác / Khoá, tính bằng lib/ghe.ts.
 * Chuyển = nhớ ghế đã chọn + đặt chi nhánh làm việc; quyền ghi vẫn do máy chủ quyết theo chi nhánh của yêu cầu.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useT } from '@bizcity/web-shell/i18n';
import { useAuth } from '@/lib/auth';
import { date, dateTime } from '@/lib/format';
import { useManHinh } from '@/lib/manHinh';
import { useWorkBranch, workBranch } from '@/lib/workBranch';
import { denLucCoGio, gheChonDuoc, gheDangNgoi, gioMayChu, nhanGhe, nhoGheDaChon, phamViGhe, roiGhe, tenGhe, thongBaoRoiGhe, tinhTrangThe, useGheCuaToi, useGheDaChon, useTuRoiGheHetGio, type Chu, type GheDto, type TinhTrangThe } from '@/lib/ghe';
import { HopThoaiChung } from '@/components/khung/HopThoaiChung';
import { ChonChiNhanh, useMyBranches } from '@/components/ChiNhanhLamViec';
import { DockScope } from './WindowDock';
import { useTheDangMo } from './TabWorkspace';

// [2026-12-21 04:03 PM Võ Hoàng] BL-26 — tên ghế chuyển sang lib/ghe.ts (TabWorkspace dùng chung); ghế đã chọn đọc bằng useGheDaChon để đổi ghế giữ chi nhánh cũng vẽ lại (đóng góp)
const BADGE: Record<TinhTrangThe, string> = { 'dung-tiep': 'badge-ok', 'chi-xem': 'badge-warn', 'can-ghe-khac': 'badge-info', khoa: 'badge-bad' };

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

/** Hộp Đổi nơi làm việc (mockup W02). */
export function HopDoiNoiLamViec({ onClose }: { onClose: () => void }) {
  const { t } = useT();
  const { user } = useAuth();
  const q = useGheCuaToi();
  const man = useManHinh();
  const the = useTheDangMo();
  const mine = useMyBranches();
  const cnHienTai = useWorkBranch();
  const daChon = useGheDaChon();
  const ds = q.data?.ghe ?? [];
  const ngoi = gheDangNgoi(ds, cnHienTai, daChon);
  const [chon, setChon] = useState<string>('');
  const ghe = ds.find((g) => g.id === (chon || ngoi?.id)) ?? ngoi;
  // Chi nhánh đích: ghế một chi nhánh ⇒ chi nhánh đó; ghế nhiều chi nhánh / cả đơn vị ⇒ người dùng chọn trong phạm vi (mặc định: chi nhánh đang làm nếu thuộc phạm vi).
  const trongPhamVi = ghe ? (ghe.phamVi.chiNhanh ?? mine) : null;
  const [cnChon, setCnChon] = useState('');
  const cnDich = !ghe ? '' : ghe.phamVi.chiNhanh?.length === 1 ? ghe.phamVi.chiNhanh[0]! : [cnChon, cnHienTai].find((c) => c && (!trongPhamVi || trongPhamVi.includes(c))) ?? '';
  const nguoi = { permissions: user?.permissions ?? [], theoChiNhanh: user?.theoChiNhanh, camTheoChiNhanh: user?.camTheoChiNhanh };
  const gheKhac = ds.filter((g) => g.id !== ghe?.id && gheChonDuoc(g).duoc).map((g) => ({ ghe: g, nhan: nhanGhe(g, t) }));
  const dong = useMemo(() => (ghe && cnDich ? tinhTrangThe({ the, manHinh: man.data ?? [], nguoi, chiNhanhDich: cnDich, gheKhac }) : []),
    [ghe, cnDich, the, man.data, user, ds]); // eslint-disable-line react-hooks/exhaustive-deps
  const dem = (k: TinhTrangThe) => dong.filter((d) => d.tinhTrang === k).length;
  const daNgoiDay = ghe?.id === ngoi?.id && cnDich === cnHienTai;
  const chuaDuoc = !ghe || !gheChonDuoc(ghe).duoc ? t('bang:ghe.chua_chon_ghe') : !cnDich ? t('bang:ghe.chua_chon_chi_nhanh') : daNgoiDay ? t('bang:ghe.dang_ngoi_day') : '';
  const chuyen = () => {
    if (!ghe || chuaDuoc) return;
    nhoGheDaChon(ghe.id);
    workBranch.set(cnDich);
    onClose();
  };
  const nhanTrangThai = (g: GheDto) => g.id === ngoi?.id ? t('bang:ghe.tt_dang_ngoi') : g.loai === 'han-che' && g.trangThai === 'hieu-luc' ? t('bang:ghe.tt_han_che') : t(`bang:ghe.tt_${g.trangThai.replace(/-/g, '_')}`);

  return (
    <DockScope>
      <HopThoaiChung title={t('bang:ghe.title')} onClose={onClose}
        chanPhai={<>
          <button type="button" className="btn btn-primary" disabled={Boolean(chuaDuoc)} title={chuaDuoc || undefined} onClick={chuyen}>{t('bang:ghe.chuyen')}</button>
          <button type="button" className="btn" onClick={onClose}>{t('ui.close')}</button>
        </>}>
        <div className="doi-ghe">
          <div className="doi-ghe-trai">
            <h4>{t('bang:ghe.cua_toi', { ten: user?.fullName ?? user?.email ?? '' })}</h4>
            {q.isLoading && <div className="muted">{t('bang:ghe.dang_tai')}</div>}
            <div role="radiogroup" aria-label={t('bang:ghe.cua_toi', { ten: '' })} className="doi-ghe-ds">
              {ds.map((g) => {
                const ok = gheChonDuoc(g);
                const lyDo = !ok.lyDo ? undefined : t(ok.lyDo.key, { ...ok.lyDo.args, tu_ngay: date(g.tuNgay), den_ngay: date(g.denNgay) });
                return (
                  <label key={g.id} className={`doi-ghe-the${g.id === ghe?.id ? ' on' : ''}${ok.duoc ? '' : ' mo'}`} title={lyDo}>
                    <input type="radio" name="doi-ghe" disabled={!ok.duoc} title={lyDo} checked={g.id === ghe?.id} onChange={() => { setChon(g.id); setCnChon(''); }} />
                    <span className="doi-ghe-ten"><b>{tenGhe(g)}</b><span className="muted"> @ {phamViGhe(g, t)}</span></span>
                    <span className="muted doi-ghe-ngay">{g.tuNgay ? date(g.tuNgay) : ''}{g.denNgay ? ` → ${date(g.denNgay)}` : ''}</span>
                    <span className={`badge ${g.id === ngoi?.id ? 'badge-ok' : ok.duoc ? 'badge-info' : 'badge-gray'}`}>{nhanTrangThai(g)}</span>
                    {lyDo && <span className="doi-ghe-lydo">{lyDo}</span>}
                  </label>
                );
              })}
            </div>
            {ghe && gheChonDuoc(ghe).duoc && (ghe.phamVi.chiNhanh?.length ?? 2) > 1 && (
              <div className="doi-ghe-cn">
                <div className="muted">{t('bang:ghe.chon_chi_nhanh')}</div>
                <ChonChiNhanh autoFocus={false} chiTrong={ghe.phamVi.chiNhanh} chon={cnDich} onChon={setCnChon} />
              </div>
            )}
          </div>
          <div className="doi-ghe-phai">
            <h4>{ghe && cnDich ? t('bang:ghe.neu_chuyen', { ghe: nhanGhe(ghe, t), cn: cnDich }) : t('bang:ghe.chua_chon_chi_nhanh')}</h4>
            {dong.length > 0 && <div className="doi-ghe-dem">
              {(['dung-tiep', 'chi-xem', 'can-ghe-khac', 'khoa'] as const).map((k) => <span key={k} className={`badge ${BADGE[k]}`}>{t(`bang:ghe.tinh_trang_${k.replace(/-/g, '_')}`)}: {dem(k)}</span>)}
            </div>}
            {cnDich && !the.length && <div className="muted">{t('bang:ghe.khong_the')}</div>}
            {dong.length > 0 && (
              <table className="table doi-ghe-bang">
                <thead><tr><th>{t('bang:ghe.cot_the')}</th><th>{t('bang:ghe.cot_tinh_trang')}</th><th>{t('bang:ghe.cot_vi_sao')}</th></tr></thead>
                <tbody>
                  {dong.map((d) => (
                    <tr key={d.pathname}>
                      <td>{d.label}</td>
                      <td><span className={`badge ${BADGE[d.tinhTrang]}`}>{t(`bang:ghe.tinh_trang_${d.tinhTrang.replace(/-/g, '_')}`)}</span></td>
                      <td>{t(d.viSao.key, d.viSao.args)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="muted doi-ghe-chu">{t('bang:ghe.chu_may_chu')}</p>
          </div>
        </div>
      </HopThoaiChung>
    </DockScope>
  );
}
