// [2026-11-06 03:40 AM Nguyễn Văn Thủy] MENU — gom tên, đổi mật khẩu, đăng xuất vào một avatar trên thanh trên cùng (đóng góp)
import { useEffect, useRef, useState } from 'react';
import { Bug, FileStack, KeyRound, Languages, LogOut, Palette, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { giaoDien, MAU_GOC } from '@/lib/giaoDien';
import { hienMaTraCuu, type CheDoMaTraCuu } from '@/lib/hienMaTraCuu';
import { ROLE_LABELS, type Role } from '@ketoan/contracts';
import { useAuth } from '@/lib/auth';
// [2026-12-19 11:30 PM Võ Hoàng] PHASE-047 — I18N đợt 1: chọn ngôn ngữ trong menu tài khoản, đổi ngay không tải lại trang, nhớ trên máy (VFER-015) (đóng góp)
import { useT } from '@bizcity/web-shell/i18n';
import { ChonNgonNgu } from '@/i18n/ngonNgu';
// [2026-12-22 11:39 AM Võ Hoàng] BL-24 — mục "Phiếu dở, bàn giao"; Đăng xuất mà còn phiếu dở thì mở hộp kết phiên (giao cho người khác / đẩy lên rồi xoá khỏi máy) (đóng góp)
import { BanGiaoPhieuDo } from './BanGiaoPhieuDo';
import { laPhieuDo, useBanGiu } from './WindowDock';
// [2026-12-24 02:10 PM kiennt] NT-HT-007 — mục "Cài app điện thoại": đường dẫn + mã QR mở trang /m/cai-dat trên điện thoại (đóng góp)
import { HopCaiApp, MucCaiApp } from '@/features/di-dong/HopCaiApp';

/** Hai chữ đầu của hai từ cuối trong tên, dùng chung cho avatar. */
export const initialsOf = (name: string) => name.trim().split(/\s+/).slice(-2).map((w) => w[0]).join('').toUpperCase() || 'ERP';

export function UserMenu({ onChangePassword }: { onChangePassword: () => void }) {
  const { user, logout } = useAuth();
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [phieuDo, setPhieuDo] = useState<'xem' | 'ket-phien' | null>(null);
  const [caiApp, setCaiApp] = useState(false);
  // [2026-12-23 09:00 PM Nguyễn Văn Thủy] LOI-HDSD-#35 — chỉ phiếu có nội dung chưa ghi mới hỏi Kết phiên / đếm phiếu dở (đóng góp)
  const ban = useBanGiu().filter(laPhieuDo);
  const dangXuat = () => { setOpen(false); if (ban.length) setPhieuDo('ket-phien'); else logout(); };
  const [mau, setMau] = useState(() => giaoDien.get().id);
  const [cheDo, setCheDo] = useState<CheDoMaTraCuu>(() => hienMaTraCuu.get());
  const box = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  const name = user?.fullName ?? '';
  const role = ROLE_LABELS[user?.role as Role] ?? user?.role;
  return (
    <div className="tk" ref={box}>
      <button type="button" className="tk-avatar" title={name} aria-label={`Tài khoản ${name}`} aria-expanded={open} onClick={() => setOpen((v) => !v)}>{initialsOf(name)}</button>
      {open && (
        <div className="tk-pop" role="menu">
          <div className="tk-info">
            <span className="tk-avatar big">{initialsOf(name)}</span>
            <div><b>{name}</b><small>{user?.email}</small><small>{role}</small></div>
          </div>
          {/* [2026-12-22 09:30 PM Nguyễn Văn Thủy] HT12-CHUAN — xem nhanh quyền của chính mình (phân hệ Phân quyền, chỉ đọc) (đóng góp) */}
          <button type="button" role="menuitem" onClick={() => { setOpen(false); navigate('/app/phan-quyen/cua-toi'); }}><ShieldCheck size={16} /> Quyền của tôi</button>
          <button type="button" role="menuitem" onClick={() => { setOpen(false); onChangePassword(); }}><KeyRound size={16} /> Đổi mật khẩu</button>
          {/* [2026-11-11 Nguyễn Văn Thủy] chọn màu gốc của giao diện (lib/giaoDien.ts MAU_GOC), nhớ trên máy (đóng góp) */}
          <div className="tk-mau" title="Màu giao diện, nhớ trên máy này">
            <Palette size={16} /> Màu
            {MAU_GOC.map((m) => (
              <button key={m.id} type="button" role="menuitemradio" aria-checked={mau === m.id} title={m.ten} className={mau === m.id ? 'on' : ''}
                style={{ background: `linear-gradient(135deg, ${m.nav} 50%, ${m.base} 50%)` }} onClick={() => { giaoDien.set(m.id); setMau(m.id); }} />
            ))}
          </div>
          {/* [2026-11-25 Nguyễn Văn Thủy] có hiện khay "Mã tra cứu" góc dưới trái không (đóng góp) */}
          <label className="tk-mau" title="Khay mã lỗi ở góc dưới trái màn hình (câu lỗi vẫn luôn hiện ngay tại màn). Nhớ trên máy này.">
            <Bug size={16} /> Khay lỗi
            <select className="select input" style={{ height: 26, fontSize: 12.5, flex: 1 }} value={cheDo} onChange={(e) => { const v = e.target.value as CheDoMaTraCuu; hienMaTraCuu.set(v); setCheDo(v); }}>
              <option value="ky-thuat">Chỉ lỗi kỹ thuật</option>
              <option value="tat-ca">Mọi lỗi (cả từ chối đúng luật)</option>
              <option value="tat">Không hiện</option>
            </select>
          </label>
          <label className="tk-mau">
            <Languages size={16} /> {t('locale.label')}
            <ChonNgonNgu className="select input" style={{ height: 26, fontSize: 12.5, flex: 1 }} />
          </label>
          <button type="button" role="menuitem" onClick={() => { setOpen(false); setPhieuDo('xem'); }}><FileStack size={16} /> {t('phieudo:menu')}{ban.length ? ` (${ban.length})` : ''}</button>
          <MucCaiApp onClick={() => { setOpen(false); setCaiApp(true); }} />
          <button type="button" role="menuitem" onClick={dangXuat}><LogOut size={16} /> Đăng xuất</button>
        </div>
      )}
      {caiApp && <HopCaiApp onClose={() => setCaiApp(false)} />}
      {phieuDo && <BanGiaoPhieuDo onClose={() => setPhieuDo(null)} ketPhien={phieuDo === 'ket-phien' ? () => { setPhieuDo(null); logout(); } : undefined} />}
    </div>
  );
}
