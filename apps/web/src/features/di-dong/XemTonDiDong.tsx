// [2026-12-24 11:25 AM kiennt] NT-HT-007 — GĐ2: màn Xem tồn trên điện thoại /m/xem-ton — gõ mã, tồn tại chi nhánh đang làm, đang chuyển đến, lô gần hết hạn, nơi khác, cùng nhóm (đóng góp)
/**
 * ============================================================================================================================
 * XEM TỒN (/m/xem-ton) — theo bản thiết kế "Xem tồn" của canvas PWA
 * ----------------------------------------------------------------------------------------------------------------------------
 * Chỉ đọc, chỉ gọi API sẵn có (xem xemTon.ts). Mỗi mục lấy riêng: mục nào người dùng không có quyền thì mục đó báo
 * "không có quyền", các mục khác vẫn hiện. Mã đang xem nằm trên đường dẫn (?ma=) để Quay lại / gửi link vẫn đúng.
 * Quét bằng camera chờ nginx mở camera — tạm thời gõ hoặc dán mã (máy quét cầm tay cắm điện thoại gõ như bàn phím).
 * ============================================================================================================================
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, ApiError } from '@/lib/api';
import { useWorkBranch } from '@/lib/workBranch';
import { useBranches } from '@/components/filters';
import { date, firstDayOfMonth, num, today } from '@/lib/format';
import { ckApi } from '@/phan-he/kho/chuyen-kho/api';
import { GOC_DI_DONG, useChuDiDong } from './khung';
import { chuanMa, cungNhom, dangChuyenDen, loGanHetHan, maGanGiong, thongTinMa, tonNoiKhac, tonTaiChiNhanh, type DongTon, type GoiYLo } from './xemTon';

/** Màn máy tính có cùng số (ACC83). */
const MAN_MAY_TINH = '/bao-cao/nhap-xuat-ton';

const khongQuyen = (e: unknown) => e instanceof ApiError && e.status === 403;
const khongThay = (e: unknown) => e instanceof ApiError && e.status === 404;
/** 403 / 404 là câu trả lời, không thử lại. */
const thuLai = (lan: number, e: unknown) => lan < 1 && !khongQuyen(e) && !khongThay(e);

export function XemTonDiDong() {
  const t = useChuDiDong();
  const cn = useWorkBranch();
  const tenCn = useBranches().data?.find((b) => b.code === cn)?.name ?? cn;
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
    queryFn: () => api.get<{ rows: DongTon[] }>('/api/v1/inventory/stock-movement', { from: firstDayOfMonth(), to: homNay, search: ma }),
  });
  const rows = qTon.data?.rows ?? [];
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

  return (
    <div className="dd-trang">
      <header className="dd-dau dd-dau-man">
        <div className="dd-dau-hang">
          <Link to={GOC_DI_DONG} className="dd-nut-nho">{t('didong:xt.ve')}</Link>
          <h1>{t('didong:xt.tieu_de')}</h1>
          <span className="dd-nhan">{tenCn}</span>
        </div>
        <form className="dd-tim" onSubmit={(e) => { e.preventDefault(); xem(go); }}>
          <input className="dd-o-tim" inputMode="search" enterKeyHint="search" autoComplete="off" autoCapitalize="characters" spellCheck={false}
            aria-label={t('didong:xt.o_ma')} placeholder={t('didong:xt.o_ma_goi_y')} value={go} onChange={(e) => setGo(e.target.value)} autoFocus={!ma} />
          <button type="submit" className="dd-nut" disabled={!chuanMa(go)} title={chuanMa(go) ? undefined : t('didong:xt.xem_tip')}>{t('didong:xt.xem')}</button>
        </form>
        {!ma && <p>{t('didong:xt.quet_sau')}</p>}
      </header>
      <main className="dd-than">
        {ma && dangTai && <div className="dd-tai">{t('didong:xt.dang_tai')}</div>}
        {ma && qTon.isError && !khongQuyen(qTon.error) && <Loi onThuLai={() => void qTon.refetch()} />}
        {ma && qTon.isError && khongQuyen(qTon.error) && <div className="dd-bao">{t('didong:xt.khong_quyen_muc')}</div>}
        {ma && !dangTai && qTon.isSuccess && !coMa && (
          <div className="dd-bao">
            <p>{t('didong:xt.khong_thay', { ma })}</p>
            {ganGiong.length > 0 && (
              <>
                <p>{t('didong:xt.co_phai')}</p>
                <ul className="dd-ds-dong">
                  {ganGiong.map((g) => (
                    <li key={g.sku}><button type="button" className="dd-dong" onClick={() => xem(g.sku)}><b>{g.sku}</b><span>{g.name}</span></button></li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
        {ma && coMa && (
          <>
            <section className="dd-the-ton">
              <div className="dd-xt-ma">{sku}{dvt ? ` · ${dvt}` : ''}</div>
              <div className="dd-xt-ten">{ten}</div>
              <div className="dd-xt-so"><b>{num(tai?.ton ?? 0)}</b><span>{t('didong:xt.tai_cn', { dvt, cn: tenCn })}</span></div>
              <dl className="dd-xt-chi-tiet">
                <div><dt>{t('didong:xt.dau_thang', { thang: String(Number(homNay.slice(5, 7))) })}</dt><dd>{num(tai?.dauThang ?? 0)}</dd></div>
                <div><dt>{t('didong:xt.nhap_chuyen')}</dt><dd>{tai?.nhapChuyen ? `+${num(tai.nhapChuyen)}` : '0'}</dd></div>
                <div>
                  <dt>{t('didong:xt.dang_chuyen_den')}</dt>
                  <dd><Muc q={qCk}>{(d) => { const x = dangChuyenDen(d, sku, cn); return <>{num(x.soLuong)}{x.soPhieu > 0 && <small> · {t('didong:xt.so_phieu', { n: x.soPhieu })}</small>}</>; }}</Muc></dd>
                </div>
              </dl>
              <div className="dd-xt-lo">
                <span>{t('didong:xt.lo_gan')}</span>
                <Muc q={qLo}>{(d) => { const lo = loGanHetHan(d, sku); return lo ? <b>{lo.lotNo}{lo.expDate ? ` · ${t('didong:xt.hsd', { ngay: date(lo.expDate) })}` : ''} · {t('didong:xt.con_lai', { n: num(lo.conLai) })}</b> : <i>{t('didong:xt.khong_lo')}</i>; }}</Muc>
              </div>
            </section>

            <section className="dd-khoi">
              <h2>{t('didong:xt.noi_khac')}</h2>
              {(() => {
                const ds = tonNoiKhac(rows, sku, cn);
                return ds.length ? (
                  <ul className="dd-ds-so">
                    {ds.map((x) => <li key={x.branchCode}><span>{x.branchName && x.branchName !== x.branchCode ? `${x.branchName} · ${x.branchCode}` : x.branchCode}</span><b>{num(x.ton)}</b></li>)}
                  </ul>
                ) : <p className="dd-mo">{t('didong:xt.noi_khac_rong')}</p>;
              })()}
            </section>

            <section className="dd-khoi">
              <h2>{t('didong:xt.cung_nhom')}</h2>
              {nhom ? (
                <Muc q={qNhom}>{(d) => {
                  const ds = cungNhom(d.rows, sku, cn);
                  return ds.length ? (
                    <ul className="dd-ds-so">
                      {ds.map((x) => <li key={x.sku}><button type="button" className="dd-dong-so" onClick={() => xem(x.sku)}><span>{x.name}<small>{x.sku}</small></span><b>{num(x.ton)}</b></button></li>)}
                    </ul>
                  ) : <p className="dd-mo">{t('didong:xt.cung_nhom_rong')}</p>;
                }}</Muc>
              ) : qSp.isError && khongQuyen(qSp.error) ? <p className="dd-mo">{t('didong:xt.khong_quyen_muc')}</p> : <p className="dd-mo">{t('didong:xt.cung_nhom_rong')}</p>}
            </section>
            <p className="dd-mo dd-ghi-chu">{t('didong:xt.ghi_chu_so')} <a href={MAN_MAY_TINH}>{t('didong:xt.ban_may_tinh')}</a></p>
          </>
        )}
      </main>
    </div>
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
