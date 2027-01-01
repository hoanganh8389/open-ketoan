// [2026-12-14 11:00 PM Nguyễn Văn Thủy] CHUNG-TU — chân chứng từ dùng chung lấy từ phiếu mua hàng (MH): Quỹ, Kho, Mua cùng một bộ nút (đóng góp)
/**
 * CHÂN CHỨNG TỪ — một bộ nút cho mọi chứng từ, xếp như chân phiếu mua hàng:
 *   trái : công tắc "Hiển thị tài khoản" (khi có) + lời báo;
 *   phải : In · Tiện ích · Ghi · Ghi và đóng · Sửa · Ghi sổ · Bỏ ghi sổ · Xoá · Thoát.
 *
 * Hai lớp chứng từ:
 *   kinh-te : chứng từ phát sinh nghiệp vụ kinh tế (phiếu thu, chi, uỷ nhiệm chi, chuyển tiền, phiếu kho, phiếu mua…)
 *             Nháp ⇄ Ghi sổ ⇄ Bỏ ghi sổ (đảo bút toán, về nháp) · Xoá được khi còn nháp.
 *   duyet   : chứng từ không ghi sổ (đơn đặt hàng, đề nghị chi, đề nghị điều chuyển…) — chỉ Nháp ⇄ Duyệt / Bỏ duyệt, không có nút Ghi sổ.
 *
 * Trạng thái: moi (chưa lưu) · nhap · da-ghi (đã ghi sổ / đã duyệt) · da-huy.
 * Phiếu đã lưu mở ở chế độ xem (dangXem): bấm Sửa mới mở ô.
 * [2026-12-16 10:00 PM Nguyễn Văn Thủy] DIEUCHINH — lớp kinh-te: KHÔNG Bỏ ghi sổ, KHÔNG Xoá; phiếu đã ghi sổ chỉ Lập điều chỉnh (phiếu mới, số tiếp theo)
 *   hoặc Huỷ (đảo bút toán, khoá); phiếu điều chỉnh đang lập có Huỷ thao tác (bỏ, không ghi gì) (đóng góp)
 * [2027-01-01 09:55 AM Võ Hoàng] S047-49 — lát 5: nút nào hiện / khoá / lý do khoá do mô hình lệnh của lõi quyết (`ActionDef` + `resolveActions` của
 *   @bizcity/web-shell — cùng bộ não với `DocumentActionBar` của document-kit); chân chỉ vẽ lệnh đã giải bằng DOM của MH11 (`.ct-chan`, `button.btn`).
 *   Chưa dùng thẳng `DocumentActionBar`: nó vẽ `footer.bz-doc-actions` + nút `Btn` của lõi, khác DOM / lớp MH11 (đề xuất chỗ cắm ở lõi) (đóng góp)
 */
import type { ReactNode } from 'react';
import { resolveActions, type ActionDef } from '@bizcity/web-shell/list-actions';
import { NutMenu } from '@/components/NutMenu';
import './chung-tu.css';
import { useT } from '@bizcity/web-shell/i18n';

export type LopChungTu = 'kinh-te' | 'duyet';
export type TrangThaiChungTu = 'moi' | 'nhap' | 'da-ghi' | 'da-huy';
export interface MucTienIch { key: string; label: string; onClick: () => void }

/** Đổi trạng thái kho chứng từ về 4 trạng thái chung (posted / approved → da-ghi; pending / draft → nhap). */
export function trangThaiCua(status: string | undefined | null): TrangThaiChungTu {
  if (!status) return 'moi';
  if (status === 'cancelled') return 'da-huy';
  if (status === 'posted' || status === 'approved') return 'da-ghi';
  return 'nhap';
}

export const NHAN_TRANG_THAI: Record<LopChungTu, Record<TrangThaiChungTu, string>> = {
  'kinh-te': { moi: 'Mới', nhap: 'Nháp', 'da-ghi': 'Đã ghi sổ', 'da-huy': 'Đã huỷ' },
  duyet: { moi: 'Mới', nhap: 'Nháp', 'da-ghi': 'Đã duyệt', 'da-huy': 'Đã huỷ' },
};

/** Nhãn trạng thái gắn ở tiêu đề phiếu (chip nhỏ). */
export function ChipTrangThaiCt({ lop, tt }: { lop: LopChungTu; tt: TrangThaiChungTu }) {
  return <span className={`ct-chip ct-chip-${tt}`}>{NHAN_TRANG_THAI[lop][tt]}</span>;
}

/** Thuộc tính quyết định lệnh của chân (phần trạng thái + hàm của màn). */
export interface TrangThaiChan {
  lop: LopChungTu;
  tt: TrangThaiChungTu;
  dangXem?: boolean;
  ban?: boolean;
  chiXem?: string | null;
  chanGhi?: string | null;
  nhanGhiSo?: string;
  onGhi?: () => void;
  onGhiDong?: () => void;
  onSua?: () => void;
  onGhiSo?: () => void;
  onLapDieuChinh?: () => void;
  onHuy?: () => void;
  onBoGhiSo?: () => void;
  onXoa?: () => void;
}

/** Một lệnh của chân: `ActionDef` của lõi + lời gợi ý (title khi nút không khoá). */
export type LenhChan = ActionDef & { goiY?: string };

/**
 * Lệnh của chân chứng từ theo lớp × trạng thái, đúng thứ tự nút: Ghi · Ghi và đóng · Sửa · Ghi sổ / Duyệt · Lập điều chỉnh · Huỷ · Bỏ ghi sổ · Xoá.
 * Chỉ gồm lệnh màn truyền hàm; hiện (`visibleWhen`), khoá (`disabledWhen`) và lý do (`disabledReason`) để `resolveActions` của lõi giải.
 * Không tự đặt chuyển trạng thái: màn truyền trạng thái máy chủ (`tt`) và hàm gọi lệnh.
 */
export function lenhChanChungTu(p: TrangThaiChan, t: (k: string) => string): LenhChan[] {
  const { lop, tt, dangXem, ban, chiXem, chanGhi } = p;
  const coSua = !chiXem;
  const sua = tt === 'moi' || (tt === 'nhap' && !dangXem);
  const kinhTe = lop === 'kinh-te';
  const khoaGhi = () => Boolean(ban || chanGhi);
  const khoaBan = () => Boolean(ban);
  const lyDoGhi = chanGhi ?? undefined;
  const ds: (LenhChan | false | undefined)[] = [
    p.onGhi && { id: 'ghi', label: t('ketoan:action.save'), className: 'btn', visibleWhen: () => coSua && sua, disabledWhen: khoaGhi, disabledReason: lyDoGhi, goiY: t('chungtu:chan_ghi_tip'), run: p.onGhi },
    p.onGhiDong && { id: 'ghi-dong', label: t('chungtu:chan_ghi_dong'), className: 'btn', visibleWhen: () => coSua && sua, disabledWhen: khoaGhi, disabledReason: lyDoGhi, goiY: t('chungtu:chan_ghi_dong_tip'), run: p.onGhiDong },
    p.onSua && { id: 'sua', label: t('modal.edit'), className: 'btn', visibleWhen: () => coSua && tt === 'nhap' && Boolean(dangXem), goiY: t('chungtu:chan_sua_tip'), run: p.onSua },
    p.onGhiSo && { id: 'ghi-so', label: p.nhanGhiSo ?? t(kinhTe ? 'ketoan:action.post' : 'ketoan:action.approve'), className: 'btn btn-primary', variant: 'primary', visibleWhen: () => coSua && (tt === 'moi' || tt === 'nhap'),
      disabledWhen: khoaGhi, disabledReason: lyDoGhi, goiY: t(kinhTe ? 'chungtu:chan_ghi_so_tip' : 'chungtu:chan_duyet_tip'), run: p.onGhiSo },
    p.onLapDieuChinh && { id: 'lap-dieu-chinh', label: t('chungtu:chan_lap_dc'), className: 'btn', visibleWhen: () => coSua && tt === 'da-ghi' && kinhTe, disabledWhen: khoaBan,
      goiY: t('chungtu:chan_lap_dc_tip'), run: p.onLapDieuChinh },
    p.onHuy && { id: 'huy', label: t('ketoan:action.void'), className: 'btn', variant: 'danger', visibleWhen: () => coSua && (tt === 'da-ghi' || tt === 'nhap') && kinhTe, disabledWhen: khoaBan,
      goiY: t(tt === 'da-ghi' ? 'chungtu:chan_huy_da_ghi_tip' : 'chungtu:chan_huy_nhap_tip'), run: p.onHuy },
    p.onBoGhiSo && { id: 'bo-ghi-so', label: t(kinhTe ? 'chungtu:chan_bo_ghi_so' : 'chungtu:chan_bo_duyet'), className: 'btn', visibleWhen: () => coSua && tt === 'da-ghi' && !kinhTe, disabledWhen: khoaBan, goiY: t('chungtu:chan_bo_tip'), run: p.onBoGhiSo },
    p.onXoa && { id: 'xoa', label: t('ketoan:action.delete'), className: 'btn', visibleWhen: () => coSua && tt === 'nhap' && !kinhTe, disabledWhen: khoaBan, goiY: t('chungtu:chan_xoa_tip'), run: p.onXoa },
  ];
  return ds.filter((x): x is LenhChan => Boolean(x));
}

/** Màu chữ của lệnh nguy hiểm (Huỷ) — giữ như nút Huỷ của MH11. */
const MAU_NGUY = { color: '#d92d20' } as const;

export function ChanChungTu({
  lop, tt, dangXem, ban, chiXem, chanGhi, loi, hienTk, inSlot, tienIch, onGhi, onGhiDong, onSua, onGhiSo, onBoGhiSo, onXoa, onThoat, phai,
  onLapDieuChinh, onHuy, onHuyThaoTac, nhanGhiSo,
}: {
  /** DIEUCHINH — phiếu đã ghi sổ: lập phiếu điều chỉnh (kinh-te). */
  onLapDieuChinh?: () => void;
  /** DIEUCHINH — huỷ phiếu (đã ghi sổ: đảo bút toán rồi khoá). */
  onHuy?: () => void;
  /** DIEUCHINH — phiếu điều chỉnh đang lập chưa ghi: bỏ, phiếu cũ giữ nguyên (thay Thoát). */
  onHuyThaoTac?: () => void;
  /** Nhãn nút Ghi sổ (vd "Ghi sổ điều chỉnh"). */
  nhanGhiSo?: string;
  lop: LopChungTu;
  tt: TrangThaiChungTu;
  /** Phiếu đã lưu đang ở chế độ xem (ô khoá) — hiện nút Sửa. */
  dangXem?: boolean;
  /** Đang gửi máy chủ. */
  ban?: boolean;
  /** Không có quyền sửa / phiếu người khác lập: chỉ In, Tiện ích, Thoát. */
  chiXem?: string | null;
  /** Lý do chưa ghi được (ô bắt buộc trống…) — khoá Ghi / Ghi sổ, rê chuột xem. */
  chanGhi?: string | null;
  /** Lời báo / lỗi bên trái. */
  loi?: ReactNode;
  hienTk?: { value: boolean; onChange: (v: boolean) => void; title?: string };
  inSlot?: ReactNode;
  tienIch?: MucTienIch[];
  onGhi?: () => void;
  onGhiDong?: () => void;
  onSua?: () => void;
  onGhiSo?: () => void;
  onBoGhiSo?: () => void;
  onXoa?: () => void;
  onThoat: () => void;
  /** Nút riêng của loại phiếu, đứng trước Thoát. */
  phai?: ReactNode;
}) {
  // [2026-12-15 02:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-25: chữ trơn qua t() (máy đổi bằng i18n-convert; chữ vi không đổi)
  const { t } = useT();
  const lenh = resolveActions(lenhChanChungTu({ lop, tt, dangXem, ban, chiXem, chanGhi, nhanGhiSo, onGhi, onGhiDong, onSua, onGhiSo, onLapDieuChinh, onHuy, onBoGhiSo, onXoa }, t), undefined);
  return (
    <div className="ct-chan">
      {hienTk && <label className="uxc-cong-tac" data-view-ok title={hienTk.title ?? t('chungtu:chan_hien_tk_tip')}>
        <input type="checkbox" checked={hienTk.value} onChange={(e) => hienTk.onChange(e.target.checked)} /><span className="uxc-cong-tac-nut" />{t('chungtu:hien_tk')}</label>}
      <span className="grow">{loi}</span>
      {inSlot && <span data-view-ok>{inSlot}</span>}
      {tienIch && tienIch.length > 0 && <span data-view-ok><NutMenu className="btn" label={t('chungtu:chan_tien_ich')} title={t('chungtu:chan_tien_ich_tip')} items={tienIch} /></span>}
      {lenh.map(({ def, disabled, reason }) => {
        const l = def as LenhChan;
        return <button key={l.id} className={l.className} disabled={disabled} style={l.variant === 'danger' ? MAU_NGUY : undefined} title={(disabled ? reason : undefined) ?? l.goiY} onClick={() => l.run()}>{l.label}</button>;
      })}
      {phai}
      {onHuyThaoTac ? <button className="btn" onClick={onHuyThaoTac} title={t('chungtu:chan_huy_thao_tac_tip')}>{t('chungtu:chan_huy_thao_tac')}</button>
        : <button className="btn" onClick={onThoat}>{t('modal.exit')}</button>}
    </div>
  );
}
