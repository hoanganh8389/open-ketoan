// [2026-12-21 02:58 PM Võ Hoàng] BL-23 — dải ghế và hộp "Đổi nơi làm việc": ghế của tôi, báo trước từng thẻ trước khi chuyển (UAT66, UAT67; mockup W01, W02) (đóng góp)
/**
 * Dải ghế dưới thanh thẻ: "Ghế: <vai trò> @ <phạm vi> · đến <ngày>", ghế khác còn hiệu lực, nút Đổi nơi làm việc.
 * Hộp Đổi nơi làm việc (thay hộp Chuyển chi nhánh): trái là các ghế của tôi (ghế không ngồi được thì mờ, có lý do);
 * phải là "Nếu chuyển sang …": từng thẻ đang mở Dùng tiếp / Chỉ xem / Cần ghế khác / Khoá, tính bằng lib/ghe.ts.
 * Chuyển = nhớ ghế đã chọn + đặt chi nhánh làm việc; quyền ghi vẫn do máy chủ quyết theo chi nhánh của yêu cầu.
 */
import { useMemo, useState } from 'react';
import { useT } from '@bizcity/web-shell/i18n';
import { useAuth } from '@/lib/auth';
import { date } from '@/lib/format';
import { useManHinh } from '@/lib/manHinh';
import { useWorkBranch, workBranch } from '@/lib/workBranch';
import { gheChonDuoc, gheDangNgoi, nhanGhe, nhoGheDaChon, phamViGhe, tenGhe, tinhTrangThe, useGheCuaToi, useGheDaChon, type GheDto, type TinhTrangThe } from '@/lib/ghe';
import { HopThoaiChung } from '@/components/khung/HopThoaiChung';
import { ChonChiNhanh, useMyBranches } from '@/components/ChiNhanhLamViec';
import { DockScope } from './WindowDock';
import { useTheDangMo } from './TabWorkspace';

// [2026-12-21 04:03 PM Võ Hoàng] BL-26 — tên ghế chuyển sang lib/ghe.ts (TabWorkspace dùng chung); ghế đã chọn đọc bằng useGheDaChon để đổi ghế giữ chi nhánh cũng vẽ lại (đóng góp)
const BADGE: Record<TinhTrangThe, string> = { 'dung-tiep': 'badge-ok', 'chi-xem': 'badge-warn', 'can-ghe-khac': 'badge-info', khoa: 'badge-bad' };

/** Dải ghế: ghế đang ngồi, ghế khác còn hiệu lực, nút mở hộp Đổi nơi làm việc. */
export function DaiGhe({ onDoi }: { onDoi: () => void }) {
  const { t } = useT();
  const q = useGheCuaToi();
  const cn = useWorkBranch();
  const daChon = useGheDaChon();
  const ds = q.data?.ghe ?? [];
  const ngoi = gheDangNgoi(ds, cn, daChon);
  if (!ngoi) return null;
  const khac = ds.filter((g) => g.id !== ngoi.id && g.id !== 'chinh' && gheChonDuoc(g).duoc);
  return (
    <div className="dai-ghe">
      <span>{t('bang:ghe.dai_nhan')}: <b>{nhanGhe(ngoi, t)}</b>{ngoi.denNgay && <> · {t('bang:ghe.den_ngay', { ngay: date(ngoi.denNgay) })}</>}</span>
      {cn && (ngoi.phamVi.chiNhanh?.length ?? 2) > 1 && <span className="muted">· {t('bang:ghe.chi_nhanh_dang_lam', { ma: cn })}</span>}
      {khac.length > 0 && <span className="muted">· {t('bang:ghe.ghe_khac', { ds: khac.map((g) => nhanGhe(g, t)).join('; ') })}</span>}
      <button type="button" className="btn btn-xs" title={t('bang:ghe.doi_title')} onClick={onDoi}>{t('bang:ghe.doi')}</button>
    </div>
  );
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
