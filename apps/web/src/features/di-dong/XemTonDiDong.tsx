// [2026-12-24 11:25 AM kiennt] NT-HT-007 — GĐ2: màn Xem tồn trên điện thoại /m/xem-ton — gõ mã, tồn tại chi nhánh đang làm, đang chuyển đến, lô gần hết hạn, nơi khác, cùng nhóm (đóng góp)
/**
 * ============================================================================================================================
 * XEM TỒN (/m/xem-ton) — theo bản thiết kế "Xem tồn" của canvas PWA
 * ----------------------------------------------------------------------------------------------------------------------------
 * Chỉ đọc, chỉ gọi API sẵn có (xem xemTon.ts). Mỗi mục lấy riêng: mục nào người dùng không có quyền thì mục đó báo
 * "không có quyền", các mục khác vẫn hiện. Mã đang xem nằm trên đường dẫn (?ma=) để Quay lại / gửi link vẫn đúng.
 * Gõ / dán mã, hoặc bấm Quét (camera, GĐ3) — mã quét được tra như mã hàng.
 * ============================================================================================================================
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useWorkBranch } from '@/lib/workBranch';
import { date, firstDayOfMonth, money, num, today } from '@/lib/format';
import { ckApi } from '@/phan-he/kho/chuyen-kho/api';
import { GOC_DI_DONG, quyenCua, useChuDiDong } from './khung';
import { DauMan } from './KhungMan';
import { HinhVe } from './HinhVe';
// [2026-12-24 11:02 AM kiennt] NT-HT-007 — GĐ3: ô mã có nút Quét camera (đóng góp)
import { OMaHang } from './OMaHang';
import { chuanMa, cungNhom, dangChuyenDen, loGanHetHan, maGanGiong, thongTinMa, tonNoiKhac, tonTaiChiNhanh, type DongTon, type GoiYLo } from './xemTon';

// [2026-12-24 02:08 PM kiennt] NT-HT-007 — bổ sung: bỏ chú thích "cùng số ACC83" và gợi ý quét ở đầu màn (chữ giải thích thừa) (đóng góp)
const khongQuyen = (e: unknown) => e instanceof ApiError && e.status === 403;
const khongThay = (e: unknown) => e instanceof ApiError && e.status === 404;
/** 403 / 404 là câu trả lời, không thử lại. */
const thuLai = (lan: number, e: unknown) => lan < 1 && !khongQuyen(e) && !khongThay(e);

export function XemTonDiDong() {
  const t = useChuDiDong();
  const cn = useWorkBranch();
  const [tham, setTham] = useSearchParams();
  const ma = chuanMa(tham.get('ma') ?? '');
  const [go, setGo] = useState(ma);
  useEffect(() => setGo(ma), [ma]);
  const xem = (m: string) => { const x = chuanMa(m); if (x) setTham({ ma: x }); };
  const homNay = today();

  const qTon = useQuery({
    queryKey: ['dd-xem-ton', 'ton', ma, homNay],
    enabled: !!ma && !!cn,
    retry: thuLai,
    queryFn: () => api.get<{ rows: DongTon[]; masked?: unknown }>('/api/v1/inventory/stock-movement', { from: firstDayOfMonth(), to: homNay, search: ma }),
  });
  const rows = qTon.data?.rows ?? [];
  const che = Array.isArray(qTon.data?.masked) ? qTon.data.masked.length > 0 : !!qTon.data?.masked;
  const info = thongTinMa(rows, ma);
  const sku = info?.sku ?? ma;
  const qSp = useQuery({
    queryKey: ['dd-xem-ton', 'sp', sku],
    enabled: !!ma && qTon.isFetched,
    retry: thuLai,
    queryFn: () => api.get<{ sku: string; name: string; unit?: string; groupCode?: string | null }>(`/api/v1/catalog/products/${encodeURIComponent(sku)}`),
  });
  const coMa = !!info || !!qSp.data;
  const nhom = qSp.data?.groupCode ?? '';
  const qCk = useQuery({
    queryKey: ['dd-xem-ton', 'ck', sku, cn],
    enabled: coMa && !!cn,
    retry: thuLai,
    queryFn: () => ckApi.list({ status: 'pending', branchCodes: cn, search: sku }),
  });
  const qLo = useQuery({
    queryKey: ['dd-xem-ton', 'lo', sku, cn, homNay],
    enabled: coMa && !!cn,
    retry: thuLai,
    queryFn: () => api.get<GoiYLo[]>('/api/v1/lots/suggest', { branchCode: cn, date: homNay, items: `${sku}*999999` }),
  });
  const qNhom = useQuery({
    queryKey: ['dd-xem-ton', 'nhom', nhom, cn, homNay],
    enabled: !!nhom && !!cn,
    retry: thuLai,
    queryFn: () => api.get<{ rows: DongTon[] }>('/api/v1/inventory/stock-movement', { from: homNay, to: homNay, branchCodes: cn, groups: nhom }),
  });

  const tai = tonTaiChiNhanh(rows, sku, cn);
  const ten = info?.name ?? qSp.data?.name ?? '';
  const dvt = info?.unit ?? qSp.data?.unit ?? '';
  const ganGiong = info ? [] : maGanGiong(rows, ma);
  const dangTai = qTon.isLoading || (!info && qSp.isLoading);

  // [2026-12-24 02:39 PM kiennt] NT-HT-007 — Xem tồn đúng bản vẽ: ô tìm có nút quét, ba ô số, hàng cùng nhóm từng thẻ; gõ tên thì hiện danh sách để chọn (đóng góp)
  return (
    <div className="dd-trang">
      <DauMan tieuDe={t('didong:xt.tieu_de')} ve={`${GOC_DI_DONG}/xem-ton`}>
        <OMaHang giaTri={go} onDoi={setGo} onGui={xem} goiY={t('didong:xt.o_ma_goi_y')} />
      </DauMan>
      <main className="dd-than dd-xt-than">
        {ma && dangTai && <div className="dd-tai">{t('didong:xt.dang_tai')}</div>}
        {ma && qTon.isError && !khongQuyen(qTon.error) && <Loi onThuLai={() => void qTon.refetch()} />}
        {ma && qTon.isError && khongQuyen(qTon.error) && <div className="dd-bao">{t('didong:xt.khong_quyen_muc')}</div>}
        {ma && !dangTai && qTon.isSuccess && !coMa && (ganGiong.length ? (
          <ul className="dd-ds">
            {ganGiong.map((g) => (
              <li key={g.sku}><button type="button" className="dd-the-hang" onClick={() => xem(g.sku)}><span className="dd-ten"><b>{g.name}</b><span>{g.sku}</span></span><HinhVe k="toi" co={20} /></button></li>
            ))}
          </ul>
        ) : <div className="dd-bao">{t('didong:xt.khong_thay', { ma })}</div>)}
        {ma && coMa && (
          <>
            <section className="dd-khoi dd-xt-the">
              <div className="dd-ten"><span>{[sku, dvt, t('didong:xt.ky', { ky: `${homNay.slice(5, 7)}/${homNay.slice(0, 4)}` })].filter(Boolean).join(' · ')}</span><h2>{ten}</h2></div>
              <div className="dd-xt-so">
                <span><b>{num(tai?.ton ?? 0)}</b> {dvt}</span>
                {!che && <span className="dd-xt-tien">{t('didong:xt.gia_tri')}<b>{money(tai?.giaTri ?? 0)}</b></span>}
              </div>
              <div className="dd-o-xam dd-bon-deu">
                <div>{t('didong:tk.dau_ky')}<b>{num(tai?.dauKy ?? 0)}</b></div>
                <div>{t('didong:tk.nhap')}<b>{num(tai?.nhap ?? 0)}</b></div>
                <div>{t('didong:tk.xuat')}<b>{num(tai?.xuat ?? 0)}</b></div>
                <div>{t('didong:tk.cuoi_ky')}<b>{num(tai?.ton ?? 0)}</b></div>
              </div>
              <div className="dd-tong-dong dd-xt-den"><span>{t('didong:xt.dang_chuyen_den')}</span><b><Muc q={qCk}>{(d) => num(dangChuyenDen(d, sku, cn).soLuong)}</Muc></b></div>
              <div className="dd-xt-lo">
                <span>{t('didong:xt.lo_gan')}</span>
                <Muc q={qLo}>{(d) => { const lo = loGanHetHan(d, sku); return lo ? <b>{lo.lotNo}{lo.expDate ? ` · ${t('didong:xt.hsd', { ngay: date(lo.expDate) })}` : ''}</b> : <span>{t('didong:xt.khong_lo')}</span>; }}</Muc>
              </div>
            </section>

            <NoiKhac key={sku} sku={sku} ds={tonNoiKhac(rows, sku, cn)} />

            <h2 className="dd-muc">{t('didong:xt.cung_nhom')}</h2>
            {nhom ? (
              <Muc q={qNhom}>{(d) => {
                const ds = cungNhom(d.rows, sku, cn);
                return ds.length ? (
                  <ul className="dd-ds">
                    {ds.map((x) => <li key={x.sku}><button type="button" className="dd-the-hang" onClick={() => xem(x.sku)}><span className="dd-ten"><b>{x.name}</b><span>{x.sku}</span></span><span className="dd-so">{num(x.ton)}</span></button></li>)}
                  </ul>
                ) : <p className="dd-mo">{t('didong:xt.cung_nhom_rong')}</p>;
              }}</Muc>
            ) : <p className="dd-mo">{t(qSp.isError && khongQuyen(qSp.error) ? 'didong:xt.khong_quyen_muc' : 'didong:xt.cung_nhom_rong')}</p>}
          </>
        )}
      </main>
    </div>
  );
}

// [2026-12-24 05:12 PM kiennt] NT-HT-007 — tích chọn chi nhánh / kho khác còn hàng rồi lập đề nghị điều chuyển hàng về (đóng góp)
function NoiKhac({ sku, ds }: { sku: string; ds: { branchCode: string; branchName: string; ton: number }[] }) {
  const t = useChuDiDong();
  const { can } = useAuth();
  const quyen = quyenCua('de-nghi-dieu-chuyen.phieu', 'create');
  const duocLap = !!quyen && can(quyen);
  const [chon, setChon] = useState<string[]>([]);
  const ten = (x: (typeof ds)[number]) => (x.branchName && x.branchName !== x.branchCode ? `${x.branchName} · ${x.branchCode}` : x.branchCode);
  const mot = ds.find((x) => x.branchCode === chon[0]);
  return (
    <section className="dd-khoi dd-xt-khac">
      <h2>{t('didong:xt.noi_khac')}</h2>
      {!ds.length && <p className="dd-mo">{t('didong:xt.noi_khac_rong')}</p>}
      {ds.map((x) => (duocLap && x.ton > 0 ? (
        <label key={x.branchCode} className="dd-chon-o">
          <input type="checkbox" checked={chon.includes(x.branchCode)} onChange={(e) => setChon(e.target.checked ? [...chon, x.branchCode] : chon.filter((c) => c !== x.branchCode))} />
          <span>{ten(x)}</span><b>{num(x.ton)}</b>
        </label>
      ) : <div key={x.branchCode}><span>{ten(x)}</span><b>{num(x.ton)}</b></div>))}
      {duocLap && ds.some((x) => x.ton > 0) && (chon.length ? (
        /* [2026-12-30 04:10 PM kiennt] NT-HT-007 — tích một nơi: mở màn 3a chọn sẵn Xin hàng về, điền sẵn mã và nơi; nhiều nơi: mỗi nơi một đề nghị như cũ (đóng góp) */
        <Link className="dd-nut dd-nut-nhat" to={`${GOC_DI_DONG}/dieu-chuyen/${chon.length === 1 ? 'tao?kieu=ve&' : 'xin-hang?'}sku=${encodeURIComponent(sku)}&tu=${chon.map(encodeURIComponent).join(',')}`}>
          {chon.length === 1 ? t('didong:xt.de_nghi_tu', { noi: mot?.branchName || chon[0]! }) : t('didong:xt.de_nghi_tu_n', { n: chon.length })}
        </Link>
      ) : <button type="button" className="dd-nut dd-nut-nhat" disabled title={t('didong:xt.tich_noi')}>{t('didong:xt.tich_noi')}</button>)}
    </section>
  );
}

/** Một mục lấy riêng: đang tải "…", không có quyền thì báo, lỗi khác cho thử lại. */
function Muc<T>({ q, children }: { q: { data?: T; isLoading: boolean; isError: boolean; error: unknown; refetch: () => unknown }; children: (d: T) => ReactNode }) {
  const t = useChuDiDong();
  if (q.isLoading) return <span className="dd-mo">…</span>;
  if (q.isError) return khongQuyen(q.error)
    ? <span className="dd-mo">{t('didong:xt.khong_quyen_muc')}</span>
    : <button type="button" className="dd-nut-nho" onClick={() => void q.refetch()}>{t('didong:xt.thu_lai')}</button>;
  return q.data === undefined ? null : <>{children(q.data)}</>;
}

function Loi({ onThuLai }: { onThuLai: () => void }) {
  const t = useChuDiDong();
  return (
    <div className="dd-bao">
      <p>{t('didong:xt.loi')}</p>
      <button type="button" className="dd-nut" onClick={onThuLai}>{t('didong:xt.thu_lai')}</button>
    </div>
  );
}
