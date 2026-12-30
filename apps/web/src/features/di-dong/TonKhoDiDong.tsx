// [2026-12-24 05:12 PM kiennt] NT-HT-007 — Tồn kho: giá trị tồn của kỳ và danh sách mọi mặt hàng của chi nhánh, lọc Sắp hết hạn / Hết hàng (đóng góp)
/**
 * ============================================================================================================================
 * TỒN KHO (/m/xem-ton; ?loc=sap-het | het-hang) — chạm một mặt hàng mở Chi tiết tồn (?ma=)
 * ----------------------------------------------------------------------------------------------------------------------------
 * Số lượng, giá trị: GET /api/v1/inventory/stock-movement của chi nhánh, từ đầu tháng tới hôm nay (cùng số ACC83). Người không có
 * quyền xem giá trị tồn: máy chủ che ô tiền (masked) ⇒ bỏ thẻ giá trị và cột tiền. Hạn dùng: GET /api/v1/lots (≤ 30 ngày).
 * ============================================================================================================================
 */
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { date, firstDayOfMonth, money, num, today } from '@/lib/format';
import { GOC_DI_DONG, useChuDiDong } from './khung';
import { DauMan, useCauLoi, useTenCn } from './KhungMan';
import { OMaHang } from './OMaHang';
import { useLoSapHetHan } from './TrangChuDiDong';
import { danhSachTon, khopLoc, khopTim, tongGiaTri, type DongTon, type LocTon } from './xemTon';

const TOI_DA = 200;
const LOC: { k: LocTon; chu: string }[] = [{ k: 'tat-ca', chu: 'tk.tat_ca' }, { k: 'sap-het', chu: 'tk.sap_het' }, { k: 'het-hang', chu: 'tk.het_hang' }];

export function TonKhoDiDong() {
  const t = useChuDiDong();
  const nav = useNavigate();
  const { cn } = useTenCn();
  const cauLoi = useCauLoi();
  const [tham, setTham] = useSearchParams();
  const [tim, setTim] = useState('');
  const loc = LOC.find((x) => x.k === tham.get('loc'))?.k ?? 'tat-ca';
  const nay = today();
  const q = useQuery({ queryKey: ['dd-ton', cn, nay], enabled: !!cn, queryFn: () => api.get<{ rows: DongTon[]; masked?: unknown }>('/api/v1/inventory/stock-movement', { from: firstDayOfMonth(), to: nay, branchCodes: cn }) });
  const lo = useLoSapHetHan(true);
  const rows = q.data?.rows ?? [];
  const che = Array.isArray(q.data?.masked) ? q.data.masked.length > 0 : !!q.data?.masked;
  const tatCa = danhSachTon(rows, lo.ds);
  const ds = tatCa.filter((x) => khopLoc(x, loc) && khopTim(x, tim));
  if (loc === 'sap-het') ds.sort((a, b) => (a.conNgay ?? 0) - (b.conNgay ?? 0));
  const tien = tongGiaTri(rows);
  const mo = (ma: string) => nav(`${GOC_DI_DONG}/xem-ton?ma=${encodeURIComponent(ma)}`);
  const canhBao = (x: (typeof ds)[number]) => (x.ton <= 0 ? t('didong:tk.het_hang') : x.conNgay === null ? '' : x.conNgay < 0 ? t('didong:tk.qua_han', { ngay: date(x.hsd) }) : t('didong:xt.hsd', { ngay: date(x.hsd) }));
  return (
    <div className="dd-trang">
      <DauMan tieuDe={t('didong:o.xem_ton')}>
        <OMaHang giaTri={tim} onDoi={setTim} goiY={t('didong:xt.o_ma_goi_y')} onGui={(ma) => { if (tatCa.some((x) => x.sku.toUpperCase() === ma.toUpperCase()) || !tatCa.some((x) => khopTim(x, ma))) mo(ma); }} />
      </DauMan>
      <main className="dd-than">
        {q.isLoading && <div className="dd-tai">{t('didong:xt.dang_tai')}</div>}
        {q.isError && <div className="dd-bao dd-bao-loi">{cauLoi(q.error)}</div>}
        {q.isSuccess && (
          <>
            {!che && (
              <section className="dd-khoi dd-tk-tien">
                <div><h2>{t('didong:tk.gia_tri', { ky: `${nay.slice(5, 7)}/${nay.slice(0, 4)}` })}</h2><b>{money(tien.cuoi)}</b></div>
                <div className="dd-o-xam dd-ba-cot">
                  <div>{t('didong:tk.dau_ky')}<b>{money(tien.dau)}</b></div>
                  <div>{t('didong:tk.nhap')}<b>{money(tien.nhap)}</b></div>
                  <div>{t('didong:tk.xuat')}<b>{money(tien.xuat)}</b></div>
                </div>
              </section>
            )}
            <div className="dd-loc dd-loc-than" role="group" aria-label={t('didong:tk.loc')}>
              {LOC.map(({ k, chu }) => <button key={k} type="button" aria-pressed={loc === k} onClick={() => setTham(k === 'tat-ca' ? {} : { loc: k }, { replace: true })}>{t(`didong:${chu}`)} {num(tatCa.filter((x) => khopLoc(x, k)).length)}</button>)}
            </div>
            <section className="dd-tk-ds" aria-label={t('didong:tk.ds')}>
              {ds.slice(0, TOI_DA).map((x) => (
                <Link key={x.sku} to={`${GOC_DI_DONG}/xem-ton?ma=${encodeURIComponent(x.sku)}`}>
                  <span className="dd-ten"><b>{x.name}</b><span>{x.sku}{canhBao(x) && <em> · {canhBao(x)}</em>}</span></span>
                  <span className="dd-tk-so"><b className={x.ton <= 0 ? 'dd-do' : undefined}>{num(x.ton)} {x.unit}</b>{!che && <span>{money(x.giaTri)}</span>}</span>
                </Link>
              ))}
              {!ds.length && <p>{t('didong:tk.rong')}</p>}
              {ds.length > TOI_DA && <p>{t('didong:gb.con_nua', { n: num(ds.length - TOI_DA) })}</p>}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
