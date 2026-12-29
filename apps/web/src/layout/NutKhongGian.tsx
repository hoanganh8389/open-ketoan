// [2026-12-26 11:54 AM Nguyễn Văn Thủy] HT12-CHUAN — nút KHÔNG GIAN LÀM VIỆC trên thanh trên cùng: người giữ nhiều vai trò (chủ đơn vị = mọi vai trò của đơn vị)
//   tích / bỏ tích vai trò để làm việc trong không gian đó — menu, Bàn làm việc, nút trên chứng từ đổi theo quyền của các vai trò đã tích. Chỉ đổi tạm trên máy
//   này (xem / thử), quyền thật do Phân quyền (HT12) quyết. Máy chủ chỉ thu hẹp, không nới (quyen-chi-nhanh.ts · HEADER_KHONG_GIAN) (đóng góp)
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Layers, Check } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { khongGian, useKhongGian } from '@/lib/khongGian';
import './khong-gian.css';

interface Vai { ma: string; ten: string; nen: boolean; soQuyen: number }

export function NutKhongGian() {
  const { user, reload } = useAuth();
  const qc = useQueryClient();
  const dang = useKhongGian();
  const q = useQuery({
    queryKey: ['khong-gian', user?.tenant.id, user?.id],
    queryFn: () => api.getQuiet<{ chuDonVi: boolean; vai: Vai[] }>('/api/v1/quyen-chi-nhanh/khong-gian').then((r) => r.data),
    enabled: !!user, staleTime: 60_000,
  });
  const [mo, setMo] = useState(false);
  const [chon, setChon] = useState<string[]>([]);
  const [tim, setTim] = useState('');
  const [dangDoi, setDangDoi] = useState(false);
  const hop = useRef<HTMLDivElement>(null);
  // [2026-12-26 12:58 PM Nguyễn Văn Thủy] HT12-CHUAN — phiên nạp quyền (/auth/me) trước khi biết người dùng nên chưa mang header không gian:
  //   biết người dùng rồi mà đang chọn không gian thì nạp lại quyền + mọi số liệu một lần (đóng góp)
  const daNap = useRef('');
  const khoaPhien = user ? `${user.tenant.id}:${user.id}:${dang.join(',')}` : '';
  useEffect(() => {
    if (!user || !dang.length || daNap.current === khoaPhien) return;
    daNap.current = khoaPhien;
    void reload().then(() => qc.invalidateQueries());
  }, [khoaPhien]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!mo) return;
    const ngoai = (e: MouseEvent) => { if (hop.current && !hop.current.contains(e.target as Node)) setMo(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMo(false); };
    document.addEventListener('mousedown', ngoai); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', ngoai); document.removeEventListener('keydown', esc); };
  }, [mo]);
  const vai = q.data?.vai ?? [];
  const coThat = dang.filter((m) => vai.some((v) => v.ma === m));
  const nhom = useMemo(() => {
    const s = tim.trim().toLowerCase();
    const loc = vai.filter((v) => !s || v.ten.toLowerCase().includes(s));
    return [{ ten: 'Vai trò nền', ds: loc.filter((v) => v.nen) }, { ten: 'Vai trò biến thể', ds: loc.filter((v) => !v.nen) }].filter((g) => g.ds.length);
  }, [vai, tim]);
  if (!user || vai.length < 2) return null;

  const tenDang = !coThat.length ? (q.data?.chuDonVi ? 'Đủ quyền' : 'Mọi vai trò')
    : coThat.length === 1 ? vai.find((v) => v.ma === coThat[0])?.ten ?? '1 vai trò' : `${coThat.length} vai trò`;
  const moHop = () => { setChon(coThat); setTim(''); setMo(true); };
  const doi = (ma: string) => setChon((c) => (c.includes(ma) ? c.filter((x) => x !== ma) : [...c, ma]));
  const apDung = async (ds: string[]) => {
    setDangDoi(true);
    try {
      khongGian.set(ds);
      if (user) daNap.current = `${user.tenant.id}:${user.id}:${ds.join(',')}`; // vừa nạp lại ở đây — móc trên không nạp lần nữa
      await reload();
      await qc.invalidateQueries();
      setMo(false);
    } finally { setDangDoi(false); }
  };

  return (
    <div className="kglv" ref={hop}>
      <button type="button" className={`cnlv-btn kglv-btn${coThat.length ? ' thu-hep' : ''}`} onClick={() => (mo ? setMo(false) : moHop())}
        title={coThat.length ? `Đang làm việc trong không gian: ${coThat.map((m) => vai.find((v) => v.ma === m)?.ten ?? m).join(', ')} — quyền, menu, bàn làm việc theo các vai trò này (tạm thời trên máy này)` : 'Không gian làm việc: chọn vai trò để làm việc / xem thử đúng màn hình của vai trò đó'}>
        <Layers size={15} /> <span>{tenDang}</span>
      </button>
      {mo && (
        <div className="kglv-hop" role="dialog" aria-label="Không gian làm việc">
          <div className="kglv-dau">
            <b>Không gian làm việc</b>
            <span>Tích vai trò để làm việc đúng phần của vai trò đó. Đổi tạm trên máy này; quyền thật không đổi.</span>
          </div>
          <button type="button" className={`kglv-du${!chon.length ? ' on' : ''}`} onClick={() => setChon([])} title="Bỏ mọi tích: làm việc với đủ quyền của tất cả vai trò bạn đang giữ">
            <span className="kglv-o">{!chon.length && <Check size={13} />}</span>
            {q.data?.chuDonVi ? 'Đủ quyền (chủ đơn vị)' : 'Mọi vai trò của tôi'}
          </button>
          {vai.length > 8 && <input className="kglv-tim" placeholder="Tìm vai trò…" value={tim} onChange={(e) => setTim(e.target.value)} />}
          <div className="kglv-ds">
            {nhom.map((g) => (
              <div key={g.ten}>
                <div className="kglv-nhom">{g.ten}</div>
                {g.ds.map((v) => (
                  <label key={v.ma} className={`kglv-vai${chon.includes(v.ma) ? ' on' : ''}`} title={`${v.ten}: ${v.soQuyen} quyền được tích`}>
                    <input type="checkbox" checked={chon.includes(v.ma)} onChange={() => doi(v.ma)} />
                    <span>{v.ten}</span>
                  </label>
                ))}
              </div>
            ))}
          </div>
          <div className="kglv-chan">
            <span>{chon.length ? `${chon.length} vai trò` : 'Đủ quyền'}</span>
            <button type="button" className="btn" onClick={() => setMo(false)} title="Đóng, không đổi không gian">Đóng</button>
            <button type="button" className="btn primary" disabled={dangDoi} onClick={() => void apDung(chon)} title="Làm việc trong không gian đã chọn">Áp dụng</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Tên các vai trò của không gian đang chọn ([] = đủ quyền) — Bàn làm việc ghi rõ đang xem theo vai trò nào. */
export function useTenKhongGian(): string[] {
  const { user } = useAuth();
  const dang = useKhongGian();
  const q = useQuery({
    queryKey: ['khong-gian', user?.tenant.id, user?.id],
    queryFn: () => api.getQuiet<{ chuDonVi: boolean; vai: Vai[] }>('/api/v1/quyen-chi-nhanh/khong-gian').then((r) => r.data),
    enabled: !!user && dang.length > 0, staleTime: 60_000,
  });
  const vai = q.data?.vai ?? [];
  return dang.map((m) => vai.find((v) => v.ma === m)?.ten).filter((x): x is string => !!x);
}
