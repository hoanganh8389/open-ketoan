// [2026-12-22 11:39 AM Võ Hoàng] BL-24 — hộp "Phiếu dở và bàn giao" (W06): phiếu dở của tôi, giao cho người khác, phiếu được giao chờ nhận; kết phiên đẩy lên rồi xoá (UAT70, UAT82) (đóng góp)
/**
 * Mở từ menu tài khoản, từ ô "phiếu được giao" ở thanh dưới, hoặc khi bấm Đăng xuất mà còn phiếu dở (`ketPhien`).
 *  - Giao: chọn người (danh sách người dùng nếu được xem, không thì gõ mã người dùng); máy chủ kiểm người nhận làm được bước đó ở nơi của phiếu,
 *    không đủ quyền thì nói rõ. Phiếu đã lên máy chủ: danh sách chỉ gồm người làm được bước đó ở nơi của phiếu, lấy từ lệnh lõi `core.draft.candidates`
 *    (lõi 0.9.15, YC-L1-BL24-3); lõi cũ chưa có lệnh thì lùi về danh sách người dùng như trước.
 *  - Phiếu chỉ chuyển khi người nhận bấm Nhận; trước đó vẫn của người giao.
 */
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useT } from '@bizcity/web-shell/i18n';
import { api, ApiError, errorText } from '@/lib/api';
import { lyDoBanGiao, quyenBanGiao } from '@/lib/phieu-do-may-chu';
import { HopThoaiChung } from '@/components/khung/HopThoaiChung';
import { banGiaoPhieuDo, dongBoPhieuDo, laPhieuDo, mayChuCoPhieuDo, nhanPhieuDo, useBanGiu, useDuocGiao, type GiuHopThoai } from './WindowDock';

// [2026-12-26 10:18 AM Võ Hoàng] BL-24 — UAT82: người nhận lấy từ lệnh lõi `core.draft.candidates` theo đúng phiếu và quyền của bước (đóng góp)
export type NguoiNhan = { id: string; fullName: string };
/** Số người nhận tối đa hỏi lõi một lần (lõi cho tối đa 50). */
export const SO_NGUOI_NHAN = 50;
type GetFn = (path: string, query: { permission: string; limit: number }) => Promise<unknown>;
/**
 * Người nhận được phiếu dở `draftId` (đã lên máy chủ): người đang hoạt động, khác mình, làm được `quyen` ở nơi của phiếu — cùng phép kiểm với bàn giao.
 * Trả `null` khi máy chủ chưa có lệnh (lõi cũ, 404) để màn lùi về danh sách người dùng; lỗi khác ném lên để màn báo.
 * `conNua`: lõi chưa xét hết người dùng (danh sách bị cắt).
 */
export async function layNguoiNhan(draftId: string, quyen: string, get: GetFn = (p, q) => api.get(p, q)): Promise<{ ds: NguoiNhan[]; conNua: boolean } | null> {
  try {
    const r = (await get(`/api/v1/me/drafts/${draftId}/candidates`, { permission: quyen, limit: SO_NGUOI_NHAN })) as { items: { id: string; name: string }[]; truncated: boolean };
    return { ds: r.items.map((n) => ({ id: String(n.id), fullName: n.name })), conNua: r.truncated };
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null; // lõi chưa có core.draft.candidates — dùng danh sách người dùng như trước
    throw e;
  }
}

function DongCuaToi({ r, nguoi, giaoDuoc }: { r: GiuHopThoai; nguoi: NguoiNhan[]; giaoDuoc: boolean }) {
  const { t } = useT();
  const quyen = quyenBanGiao(r.kind);
  const draftId = r.may?.daLen ? r.may.id : undefined;
  const ungVien = useQuery({ queryKey: ['me', 'drafts', draftId, 'candidates', quyen], queryFn: () => layNguoiNhan(draftId!, quyen), enabled: giaoDuoc && !!draftId && !r.may?.choNhan, staleTime: 60_000, retry: false });
  const theoQuyen = ungVien.data ?? null;
  const ds = theoQuyen ? theoQuyen.ds : nguoi;
  const khongAi = !!theoQuyen && theoQuyen.ds.length === 0;
  const [to, setTo] = useState('');
  const [loi, setLoi] = useState<string | null>(null);
  const [dang, setDang] = useState(false);
  const giao = async () => {
    setDang(true); setLoi(null);
    try { await banGiaoPhieuDo(r.key, to.trim()); } catch (e) {
      const ly = lyDoBanGiao(e, quyenBanGiao(r.kind));
      setLoi(ly.ma === 'khong_du_quyen' ? t('phieudo:khong_du_quyen', { quyen: ly.quyen }) : ly.ma === 'khong_co_nguoi' ? t('phieudo:khong_co_nguoi') : ly.ma === 'chinh_minh' ? t('phieudo:chinh_minh') : errorText(ly.loi));
    } finally { setDang(false); }
  };
  return (
    // [2026-12-23 09:00 PM Nguyễn Văn Thủy] LOI-HDSD-#34 — tên phiếu, ô chọn người nhận, nút Giao cách nhau (đóng góp)
    <li className="bl24-dong" data-key={r.key} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, padding: '4px 0' }}>
      <b>{r.label}</b>
      {r.noi?.branchCode && <span className="muted"> · {t('phieudo:noi', { noi: `${r.noi.branchCode}${r.noi.warehouse ? ` / ${r.noi.warehouse}` : ''}` })}</span>}
      {r.may?.choNhan ? <span className="badge badge-warn"> {t('phieudo:cho_nhan')}</span> : !r.may?.daLen && <span className="badge badge-gray"> {t('phieudo:chua_len')}</span>}
      {giaoDuoc && !r.may?.choNhan && (
        <span className="bl24-giao" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginLeft: 'auto' }}>
          {khongAi
            ? <span className="muted" role="status">{t('phieudo:khong_ai_nhan', { quyen })}</span>
            : ds.length
            ? <select className="select input" style={{ width: 'auto', minWidth: 180 }} aria-label={t('phieudo:nguoi_nhan')} value={to} onChange={(e) => setTo(e.target.value)}>
              <option value="">{t('phieudo:chon_nguoi')}</option>
              {ds.map((n) => <option key={n.id} value={n.id}>{n.fullName}</option>)}
            </select>
            : <input className="input" style={{ width: 'auto', minWidth: 180 }} aria-label={t('phieudo:ma_nguoi')} placeholder={t('phieudo:ma_nguoi')} value={to} onChange={(e) => setTo(e.target.value)} />}
          {!khongAi && <button type="button" className="btn btn-sm" disabled={dang || !/^\d{1,18}$/.test(to.trim())} title={dang ? t('phieudo:dang_giao') : !/^\d{1,18}$/.test(to.trim()) ? t('phieudo:giao_tip') : undefined} onClick={() => void giao()}>{t('phieudo:giao')}</button>}
          {theoQuyen?.conNua && <span className="muted">{t('phieudo:con_nua')}</span>}
        </span>
      )}
      {ungVien.error && <div className="text-bad" role="alert" style={{ flexBasis: '100%' }}>{errorText(ungVien.error)}</div>}
      {loi && <div className="text-bad" role="alert" style={{ flexBasis: '100%' }}>{loi}</div>}
    </li>
  );
}

export function BanGiaoPhieuDo({ onClose, ketPhien }: { onClose: () => void; /** Mở khi bấm Đăng xuất: nút Kết phiên đẩy phiếu dở lên rồi đăng xuất. */ ketPhien?: () => void }) {
  const { t } = useT();
  // [2026-12-23 09:00 PM Nguyễn Văn Thủy] LOI-HDSD-#35 — phiếu chỉ mở xem (không sửa) không nằm trong danh sách phiếu dở (đóng góp)
  const ban = useBanGiu().filter(laPhieuDo);
  const giao = useDuocGiao();
  const [coMay, setCoMay] = useState(mayChuCoPhieuDo());
  const [loi, setLoi] = useState<string | null>(null);
  useEffect(() => { void dongBoPhieuDo().then((r) => setCoMay(r.coMayChu)); }, []);
  // nuot-loi: không có quyền xem người dùng — gõ mã người dùng
  const nguoi = useQuery({ queryKey: ['users', 'ten'], queryFn: () => api.get<{ id: string | number; fullName: string }[]>('/api/v1/users').catch(() => []), staleTime: 10 * 60_000 });
  const ds = (nguoi.data ?? []).map((n) => ({ id: String(n.id), fullName: n.fullName }));
  const nhan = async (id: string) => { setLoi(null); try { await nhanPhieuDo(id); } catch (e) { setLoi(errorText(e)); } };
  return (
    <HopThoaiChung hep onClose={onClose} title={ketPhien ? t('phieudo:tieu_de_ket_phien', { n: ban.length }) : t('phieudo:tieu_de')}
      chanPhai={<>
        {ketPhien && <button type="button" className="btn btn-primary" onClick={ketPhien}>{t('phieudo:ket_phien')}</button>}
        <button type="button" className="btn" onClick={onClose}>{t('phieudo:dong')}</button>
      </>}>
      {ketPhien && <p>{t('phieudo:ket_phien_giai_thich')}</p>}
      {/* [2026-12-30 08:35 AM Nguyễn Văn Thủy] VFER-D1 — bỏ dải nhắc thuần (gây nhiễu), chỉ giữ báo lỗi / khoá / việc làm ngay (đóng góp) */}
      {loi && <div className="alert alert-bad">{loi}</div>}
      <h4>{t('phieudo:cua_toi')}</h4>
      {ban.length ? <ul className="bl24-ds">{ban.map((r) => <DongCuaToi key={r.key} r={r} nguoi={ds} giaoDuoc={coMay !== false} />)}</ul> : <p className="muted">{t('phieudo:trong')}</p>}
      {coMay !== false && <p className="muted">{t('phieudo:kiem_quyen')}</p>}
      {giao.length > 0 && <>
        <h4>{t('phieudo:duoc_giao')}</h4>
        <ul className="bl24-ds">{giao.map((h) => (
          <li key={h.id} className="bl24-dong"><b>{h.title}</b> <button type="button" className="btn btn-sm btn-primary" onClick={() => void nhan(h.id)}>{t('phieudo:nhan')}</button></li>
        ))}</ul>
      </>}
    </HopThoaiChung>
  );
}
