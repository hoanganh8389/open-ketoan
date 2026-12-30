// [2026-12-15 06:00 PM kiennt] NT-KT-001 + NT-DM-029 — màn ACC11 Phân bổ chi phí chung: lần chạy (chạy thử, giải trình, gửi duyệt, duyệt / trả lại,
//   ghi sổ, huỷ – đảo), bảng kê; chi phí chưa gắn đơn vị (kế toán trưởng chấp nhận có lý do); chi phí theo đơn vị; P&L shop / chi nhánh, theo hạng (đóng góp)
import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useT } from '@bizcity/web-shell/i18n';
import { api, ApiError, errorText } from '@/lib/api';
import { useAuth, useQuyenMan } from '@/lib/auth';
import { dateTime, money, today } from '@/lib/format';
import { PageHeader } from '@/components/PageHeader';
import { DataGrid, type Column } from '@/components/DataGrid';
import { ErrorBox, Field, Loading, Modal } from '@/components/ui';
import { ThanhDanhSach, TheDanhSach, useChonDong, useNutBang } from '@/components/khung';
import { EntryOpen } from '@/features/ledger/EntriesPage';

export const Q_XEM = 'ke-toan:allocation-read';
export const Q_CHAY = 'ke-toan:allocation-run';
export const Q_DUYET = 'ke-toan:allocation-approve';
const P = '/api/v1/ke-toan/phan-bo-chi-phi';
const V = '/api/v1/ke-toan/chi-phi-chua-gan-don-vi';
// [2026-12-16 10:00 AM kiennt] NT-KT-001 — lỗi ghi 4xx đã hiện ở chân hộp thoại kèm mã tra cứu (useKiemLoi): không hiện lặp trong thân; chỉ còn lỗi chân không bắt (403, 5xx, mất kết nối) (đóng góp)
const loiNgoaiChan = (e: unknown) => (!e || (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 403) ? null : errorText(e));

// [2026-12-16 11:30 AM kiennt] NT-KT-001 — số chứng từ là link mở bút toán (thẻ Chi phí chưa gắn đơn vị, Nguồn chi phí) (đóng góp)
const lienKetCt = (so: string, mo: () => void, tieuDe: string) => (
  <a href="#" title={tieuDe} onClick={(e) => { e.preventDefault(); e.stopPropagation(); mo(); }}>{so}</a>
);

type TrangThai = 'draft' | 'pending' | 'approved' | 'posted' | 'reversed';
interface LanChay {
  id: string; code: string; period: string; status: TrangThai; threshold: number; total: number; runBy: string; runAt: string | null; approvedBy: string; approvedAt: string | null;
  returnedReason: string; postedBy: string; postedAt: string | null; reversedBy: string; reversedAt: string | null; reverseReason: string;
}
interface DongBangKe { source: string; sourceName: string; chiaTai: string; tuHo: boolean; shop: string; shopName: string; chiNhanh: string; account: string; costItem: string | null; tierCode: string | null; tierName: string | null; weight: number; weightEff: number; totalWeight: number; groupTotal: number; standard: number; amount: number; rounding: number }
// [2026-12-16 11:00 AM kiennt] NT-KT-001 — chứng từ tạo nên số nguồn của lần chạy, đã chia ở đâu / vì sao không chia (đóng góp)
interface ChungTuNguon {
  entryId: string; entryNo: string; docNo: string; docType: string; postingDate: string; unit: string; unitName: string; account: string; costItem: string | null;
  description: string; amount: number; chiaTai: string | null; khongChia: string | null;
}
// [2026-12-16 02:30 PM kiennt] NT-KT-001 — dòng bút toán của lần chạy đã ghi sổ (cả bút toán đảo) cho thẻ Hạch toán (đóng góp)
interface DongHachToan {
  entryId: string; entryNo: string; docNo: string; postingDate: string; status: string; isReversal: boolean; lineNo: number;
  account: string; accountName: string; unit: string | null; unitName: string; costItem: string | null; description: string; debit: number; credit: number;
}
interface ChiTiet extends LanChay {
  canhBao: string[]; boQua: { unit: string; account: string; costItem: string | null; amount: number; lyDo: string }[];
  bienDong: { shop: string; truoc: number; nay: number; pct: number; giaiTrinh: string }[]; soNgay: Record<string, number>; laNguoiChay?: boolean; chuSoHuu?: boolean; nguonDoi?: boolean; dong: DongBangKe[]; chungTuNguon: ChungTuNguon[]; hachToan: DongHachToan[];
  shop: { code: string; name: string; nhanPhanBo: boolean }[];
  /** Lần chạy chia theo tỷ lệ % (mã shop → %); null = theo trọng số hạng. */
  tyLe?: Record<string, number> | null;
}
interface DongViPham { lineId: string; entryId: string; entryNo: string; docNo: string; postingDate: string; unit: string; unitName: string; account: string; costItem: string | null; costItemAccount: string | null; amount: number; description: string; lyDo: string[]; chapNhan: { reason: string; by: string; at: string } | null }
interface PL { code: string; name: string; chiNhanh?: string; tierName?: string | null; soShop?: number; doanhThu: number; giaVon: number; laiGop: number; chiPhiTrucTiep: number; laiDongGop: number; nhanTuChiNhanh: number; nhanTuHo: number; laiThuan: number }
interface BaoCao { run: { id: string; code: string; status: string } | null; plShop: PL[]; plChiNhanh: PL[]; theoHang: { tierCode: string; tierName: string; soShop: number; tong: number; binhQuan: number }[] }

const kyMacDinh = () => {
  const [y, m] = today().slice(0, 7).split('-').map(Number) as [number, number];
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
};
// [2026-12-16 02:45 PM kiennt] NT-KT-001 — nhớ kỳ và thẻ đang chọn trong phiên (F5 không nhảy về kỳ mặc định); đóng trình duyệt thì về mặc định (đóng góp)
const KHOA_PHIEN = 'ketoan.acc11';
const docPhien = (): { ky?: string; the?: string } => {
  try { return JSON.parse(sessionStorage.getItem(KHOA_PHIEN) ?? 'null') ?? {}; } catch { return {}; /* nuot-loi: bộ nhớ phiên bị chặn / hỏng — dùng mặc định */ }
};
const ghiPhien = (v: { ky: string; the: string }) => {
  try { sessionStorage.setItem(KHOA_PHIEN, JSON.stringify(v)); } catch { /* nuot-loi: chế độ riêng tư / đầy — chỉ mất phần ghi nhớ giao diện */ }
};
const so = (x: number) => money(x);
const tron3 = (x: number) => String(Math.round(x * 1000) / 1000).replace('.', ',');

function useLamMoi() {
  const qc = useQueryClient();
  return () => { for (const k of ['pb-lan-chay', 'pb-chi-tiet', 'pb-chua-gan', 'pb-theo-don-vi', 'pb-bao-cao']) void qc.invalidateQueries({ queryKey: [k] }); };
}

type The = 'lan-chay' | 'chua-gan' | 'theo-don-vi' | 'bao-cao';

export function PhanBoChiPhiPage() {
  const { t } = useT();
  const { can } = useAuth();
  const [the, setThe] = useState<The>(() => { const v = docPhien().the; return v === 'chua-gan' || v === 'theo-don-vi' || v === 'bao-cao' ? v : 'lan-chay'; });
  const [ky, setKy] = useState(() => { const v = docPhien().ky; return v && /^\d{4}-\d{2}$/.test(v) ? v : kyMacDinh(); });
  useEffect(() => ghiPhien({ ky, the }), [ky, the]);
  const THE: readonly (readonly [The, string])[] = [
    ['lan-chay', t('ketoan:cost_alloc.tab_runs')], ['chua-gan', t('ketoan:cost_alloc.tab_unassigned')],
    ['theo-don-vi', t('ketoan:cost_alloc.tab_by_unit')], ['bao-cao', t('ketoan:cost_alloc.tab_reports')],
  ];
  if (!can(Q_XEM)) return <div className="page"><PageHeader title={t('ketoan:cost_alloc.title')} code="ACC11" /><div className="alert alert-bad">{t('ketoan:cost_alloc.no_access')}</div></div>;
  return (
    <div className="page">
      <PageHeader title={t('ketoan:cost_alloc.title')} code="ACC11" helpKey="phan-bo-chi-phi-chung" subtitle={t('ketoan:cost_alloc.subtitle')} />
      <div className="card">
        <div className="row" style={{ gap: 12, alignItems: 'center', marginBottom: 6 }}>
          <TheDanhSach ds={THE} chon={the} onChon={setThe} />
          <label className="row" style={{ gap: 6, alignItems: 'center', marginLeft: 'auto' }}>
            {t('period.label')}
            <input type="month" className="input" value={ky} onChange={(e) => e.target.value && setKy(e.target.value)} />
          </label>
        </div>
        {the === 'lan-chay' && <TheLanChay ky={ky} />}
        {the === 'chua-gan' && <TheChuaGan ky={ky} />}
        {the === 'theo-don-vi' && <TheTheoDonVi ky={ky} />}
        {the === 'bao-cao' && <TheBaoCao ky={ky} />}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ lần chạy */

function TheLanChay({ ky }: { ky: string }) {
  const { t } = useT();
  const { can } = useAuth();
  const nb = useNutBang();
  const lamMoi = useLamMoi();
  const q = useQuery({ queryKey: ['pb-lan-chay'], queryFn: () => api.get<{ items: LanChay[]; nguong: number }>(P) });
  const [mo, setMo] = useState<string | null>(null);
  const [chay, setChay] = useState(false);
  const [caiDat, setCaiDat] = useState(false);
  const TT: Record<TrangThai, string> = {
    draft: t('ketoan:cost_alloc.st_draft'), pending: t('ketoan:status.pending_approval'), approved: t('ketoan:status.approved'),
    posted: t('ketoan:status.posted'), reversed: t('ketoan:cost_alloc.st_reversed'),
  };
  const cols: Column<LanChay>[] = [
    { key: 'code', header: t('ketoan:cost_alloc.col_run'), type: 'code', width: 140 },
    { key: 'period', header: t('period.label'), type: 'code', width: 90 },
    { key: 'status', header: t('ketoan:status'), width: 110, value: (x) => TT[x.status] },
    { key: 'total', header: t('ketoan:cost_alloc.col_total'), type: 'money', width: 140 },
    { key: 'runBy', header: t('ketoan:cost_alloc.col_run_by'), width: 140 },
    { key: 'runAt', header: t('ketoan:cost_alloc.col_run_at'), width: 130, value: (x) => x.runAt ?? '', render: (x) => dateTime(x.runAt) },
    { key: 'approvedBy', header: t('ketoan:cost_alloc.col_approved_by'), width: 140 },
    { key: 'postedAt', header: t('ketoan:cost_alloc.col_posted_at'), width: 130, value: (x) => x.postedAt ?? '', render: (x) => dateTime(x.postedAt) },
    { key: 'reverseReason', header: t('ketoan:cost_alloc.col_reverse_reason'), width: 220 },
  ];
  return (
    <>
      <ThanhDanhSach huongDan="phan-bo-chi-phi-chung" lamMoi={() => void q.refetch()} bang={nb}
        // [2026-12-15 06:20 PM kiennt] NT-KT-001 — khuôn MH11 §3g: Thêm = chạy thử lần mới, ▾ = ngưỡng biến động (không dùng nutChinh) (đóng góp)
        them={{
          chinh: { key: 'chay', label: t('ketoan:cost_alloc.btn_run'), onClick: () => setChay(true), quyen: Q_CHAY },
          luaChon: [{ key: 'nguong', label: t('ketoan:cost_alloc.threshold_menu', { pct: q.data?.nguong ?? 20 }), onClick: () => setCaiDat(true), quyen: Q_DUYET }],
        }} />
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {q.isLoading ? <Loading /> : (
        <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="acc11-lan-chay" exportName="phan-bo-chi-phi-lan-chay" rows={q.data?.items ?? []} rowKey={(x) => x.id}
          onRowDoubleClick={(x) => setMo(x.id)} rowClassName={(x) => (x.status === 'reversed' ? 'muted' : '')} columns={cols} emptyText={t('ketoan:cost_alloc.empty_runs')} />
      )}
      {chay && <HopChayThu ky={ky} onClose={() => setChay(false)} onDone={(id) => { lamMoi(); setChay(false); setMo(id); }} />}
      {caiDat && <HopNguong nguong={q.data?.nguong ?? 20} onClose={() => setCaiDat(false)} onDone={() => { lamMoi(); setCaiDat(false); }} />}
      {mo && <ChiTietLanChay id={mo} tt={TT} onClose={() => setMo(null)} />}
    </>
  );
}

// [2026-12-24 06:40 AM Nguyễn Văn Thủy] BL-10 — Chạy thử chọn cách chia: theo trọng số hạng (như cũ) hoặc theo tỷ lệ % nhập cho từng shop nhận phân bổ;
//   tổng phải đúng 100% (báo lỗi tại ô Tổng trước khi gửi, máy chủ chặn lại); đổi tỷ lệ so với lần chạy thử đang có thì máy chủ lập bản mới (FR54) (đóng góp)
interface ShopNhan { code: string; name: string; parentCode: string | null; tierName: string | null; weight: number }
const tron2 = (x: number) => Math.round(x * 100) / 100;
/** Tỷ lệ gợi ý = trọng số hạng quy về 100% (dòng cuối nhận phần làm tròn) — form không trắng. */
const tyLeGoiY = (ds: ShopNhan[]): Record<string, string> => {
  const tong = ds.reduce((s, x) => s + (x.weight || 0), 0);
  if (!ds.length || !tong) return Object.fromEntries(ds.map((x) => [x.code, '']));
  const out: Record<string, string> = {};
  let da = 0;
  ds.forEach((x, i) => { const v = i === ds.length - 1 ? tron2(100 - da) : tron2((x.weight / tong) * 100); da = tron2(da + v); out[x.code] = String(v).replace('.', ','); });
  return out;
};
const soPct = (v: string) => (v.trim() === '' ? 0 : Number(v.replace(',', '.')));

function HopChayThu({ ky, onClose, onDone }: { ky: string; onClose: () => void; onDone: (id: string) => void }) {
  const { t } = useT();
  const [k, setK] = useState(ky);
  const [ngay, setNgay] = useState<{ shop: string; days: string }[]>([]);
  const [cach, setCach] = useState<'hang' | 'ty-le'>('hang');
  const shops = useQuery({ queryKey: ['pb-shop-nhan'], enabled: cach === 'ty-le', queryFn: () => api.get<ShopNhan[]>(`${P}/shop-nhan`) });
  const [pct, setPct] = useState<Record<string, string> | null>(null);
  useEffect(() => { if (shops.data && !pct) setPct(tyLeGoiY(shops.data)); }, [shops.data, pct]);
  const tongPct = tron2(Object.values(pct ?? {}).reduce((s, v) => s + (Number.isFinite(soPct(v)) ? soPct(v) : 0), 0));
  const oSai = Object.entries(pct ?? {}).filter(([, v]) => !Number.isFinite(soPct(v)) || soPct(v) < 0).map(([c]) => c);
  const [loiTong, setLoiTong] = useState<string | null>(null);
  const run = useMutation({
    mutationFn: () => api.post<ChiTiet>(`${P}/chay-thu`, {
      ky: k, soNgay: Object.fromEntries(ngay.filter((x) => x.shop.trim() && x.days !== '').map((x) => [x.shop.trim(), Number(x.days)])),
      ...(cach === 'ty-le' && pct ? { tyLe: Object.fromEntries(Object.entries(pct).filter(([, v]) => soPct(v) > 0).map(([c, v]) => [c, soPct(v)])) } : {}),
    }),
    onSuccess: (r) => onDone(r.id),
  });
  const chay = () => {
    if (cach === 'ty-le') {
      if (!pct || !shops.data?.length) { setLoiTong('Chưa có shop nhận phân bổ'); return; }
      if (oSai.length) { setLoiTong(`Tỷ lệ không hợp lệ: ${oSai.join(', ')}`); return; }
      if (Math.abs(tongPct - 100) > 0.001) { setLoiTong(`Tổng phải đúng 100% (đang ${String(tongPct).replace('.', ',')}%)`); return; }
    }
    setLoiTong(null);
    run.mutate();
  };
  return (
    <Modal small title={t('ketoan:cost_alloc.btn_run')} onClose={onClose} helpKey="phan-bo-chi-phi-chung"
      footer={<><button className="btn" onClick={onClose}>{t('ketoan:action.back')}</button><button className="btn btn-primary" disabled={run.isPending || !k} title={!k ? t('ketoan:cost_alloc.tip_choose_period') : undefined} onClick={chay}>{t('ketoan:cost_alloc.btn_run')}</button></>}>
      <Field label={t('period.label')}><input type="month" className="input" value={k} onChange={(e) => setK(e.target.value)} /></Field>
      <Field label="Cách chia" tip="Theo trọng số hạng: chia theo hạng shop (DM hạng shop). Theo tỷ lệ %: nhập % cho từng shop nhận phân bổ, cộng đúng 100%. Đổi tỷ lệ so với lần chạy thử đang có thì lập bản mới, bản cũ giữ lại.">
        <select className="select input" value={cach} onChange={(e) => { setCach(e.target.value as 'hang' | 'ty-le'); setLoiTong(null); }}>
          <option value="hang">Theo trọng số hạng</option>
          <option value="ty-le">Theo tỷ lệ %</option>
        </select>
      </Field>
      {cach === 'ty-le' && (
        <Field label="Tỷ lệ phân bổ (%)" full tip="Tỷ lệ % chi phí chung mỗi shop nhận; gợi ý sẵn theo trọng số hạng. Shop để 0 không nhận phân bổ." error={loiTong}>
          {shops.isLoading ? <Loading /> : (
            <div className="col" style={{ gap: 4 }}>
              {(shops.data ?? []).map((x) => (
                <div key={x.code} className="row" style={{ gap: 6, alignItems: 'center' }}>
                  <span className="mono" style={{ width: 90 }}>{x.code}</span>
                  <span style={{ flex: 1 }} title={x.tierName ?? undefined}>{x.name}</span>
                  <input className={`input num${oSai.includes(x.code) ? ' input-error' : ''}`} style={{ width: 90 }} inputMode="decimal" aria-label={`% ${x.code}`} value={pct?.[x.code] ?? ''}
                    onChange={(e) => { const v = e.target.value.replace(/[^0-9.,]/g, ''); setPct((o) => ({ ...(o ?? {}), [x.code]: v })); setLoiTong(null); }} />
                </div>
              ))}
              <div className="row" style={{ gap: 6, fontWeight: 600 }}>
                <span style={{ flex: 1 }}>Cộng</span>
                <span className={Math.abs(tongPct - 100) > 0.001 ? 'text-bad' : 'text-ok'} style={{ width: 90, textAlign: 'right' }}>{String(tongPct).replace('.', ',')}%</span>
              </div>
            </div>
          )}
        </Field>
      )}
      <Field label={t('ketoan:cost_alloc.days_label')} full tip={t('ketoan:cost_alloc.days_tip')}>
        <div className="col" style={{ gap: 4 }}>
          {ngay.map((x, i) => (
            <div key={i} className="row" style={{ gap: 6 }}>
              <input className="input mono" placeholder={t('ketoan:cost_alloc.shop_code')} value={x.shop} onChange={(e) => setNgay((xs) => xs.map((y, j) => (j === i ? { ...y, shop: e.target.value } : y)))} />
              <input className="input num" inputMode="numeric" placeholder={t('ketoan:cost_alloc.days')} value={x.days} onChange={(e) => setNgay((xs) => xs.map((y, j) => (j === i ? { ...y, days: e.target.value.replace(/\D/g, '') } : y)))} />
              <button type="button" className="btn btn-sm" onClick={() => setNgay((xs) => xs.filter((_, j) => j !== i))}>{t('ketoan:action.delete')}</button>
            </div>
          ))}
          <button type="button" className="btn btn-sm" onClick={() => setNgay((xs) => [...xs, { shop: '', days: '' }])}>{t('ketoan:action.add_line_plus')}</button>
        </div>
      </Field>
      {loiNgoaiChan(run.error) && <div className="alert alert-bad full">{loiNgoaiChan(run.error)}</div>}
    </Modal>
  );
}

function HopNguong({ nguong, onClose, onDone }: { nguong: number; onClose: () => void; onDone: () => void }) {
  const { t } = useT();
  const [v, setV] = useState(String(nguong));
  const luu = useMutation({ mutationFn: () => api.post(`${P}/cai-dat`, { nguong: Number(v.replace(',', '.')) || 0 }), onSuccess: onDone });
  return (
    <Modal small title={t('ketoan:cost_alloc.threshold_title')} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>{t('ketoan:action.back')}</button><button className="btn btn-primary" disabled={luu.isPending} onClick={() => luu.mutate()}>{t('ketoan:action.save')}</button></>}>
      <Field label={t('ketoan:cost_alloc.threshold_label')} tip={t('ketoan:cost_alloc.threshold_tip')}><input className="input num" inputMode="decimal" value={v} onChange={(e) => setV(e.target.value.replace(/[^0-9.,]/g, ''))} /></Field>
      {loiNgoaiChan(luu.error) && <div className="alert alert-bad full">{loiNgoaiChan(luu.error)}</div>}
    </Modal>
  );
}

function ChiTietLanChay({ id, tt, onClose }: { id: string; tt: Record<TrangThai, string>; onClose: () => void }) {
  const { t } = useT();
  // [2026-12-29 09:43 PM Nguyễn Văn Thủy] NUT-KHONG-GIAU — nút theo trạng thái luôn hiện, thiếu quyền thì khoá kèm lý do (đóng góp)
  const { lyDoMa } = useQuyenMan('ke-toan.phan-bo-chi-phi');
  const nb = useNutBang();
  const lamMoi = useLamMoi();
  const q = useQuery({ queryKey: ['pb-chi-tiet', id], queryFn: () => api.get<ChiTiet>(`${P}/${id}`) });
  const [hoi, setHoi] = useState<'tra-lai' | 'huy' | null>(null);
  const [lyDo, setLyDo] = useState('');
  const [gt, setGt] = useState<Record<string, string>>({});
  const [xem, setXem] = useState<'bang-ke' | 'nguon' | 'hach-toan'>('bang-ke');
  const [mo, setMo] = useState<string | null>(null);
  // [2026-12-15 05:45 PM kiennt] NT-KT-001 — Gửi duyệt lưu nốt giải trình đang gõ trước (bấm ngay khi con trỏ còn ở ô thì lưu và gửi không tranh nhau) (đóng góp)
  const viec = useMutation({
    mutationFn: async (v: { path: string; body: object; giaiTrinh?: [string, string][] }) => {
      for (const [shop, text] of v.giaiTrinh ?? []) await api.post(`${P}/giai-trinh`, { id, shop, text });
      return api.post(`${P}/${v.path}`, v.body);
    },
    onSuccess: () => { lamMoi(); setHoi(null); setLyDo(''); },
  });
  const luuGt = useMutation({ mutationFn: (v: { shop: string; text: string }) => api.post(`${P}/giai-trinh`, { id, ...v }), onSuccess: () => lamMoi() });
  const r = q.data;
  const gtChuaLuu = (): [string, string][] => (r?.bienDong ?? []).filter((v) => gt[v.shop] !== undefined && gt[v.shop] !== v.giaiTrinh).map((v) => [v.shop, gt[v.shop]!]);
  const cols: Column<DongBangKe>[] = [
    { key: 'source', header: t('ketoan:cost_alloc.col_source'), type: 'code', width: 100 },
    { key: 'chiNhanh', header: t('ketoan:org.branch'), type: 'code', width: 100, title: t('ketoan:cost_alloc.col_via_branch_tip') },
    { key: 'shop', header: t('ketoan:cost_alloc.col_shop'), type: 'code', width: 90 },
    { key: 'shopName', header: t('ketoan:cost_alloc.col_shop_name'), width: 160 },
    { key: 'tierName', header: t('ketoan:cost_alloc.col_tier'), width: 90, value: (x) => x.tierName ?? '' },
    { key: 'account', header: t('ketoan:account.short'), type: 'code', width: 80 },
    { key: 'costItem', header: t('ketoan:ledger.cost_item'), type: 'code', width: 120, value: (x) => x.costItem ?? '' },
    { key: 'weightEff', header: t('ketoan:cost_alloc.col_weight'), type: 'number', width: 80, value: (x) => x.weightEff, render: (x) => tron3(x.weightEff) },
    { key: 'totalWeight', header: t('ketoan:cost_alloc.col_total_weight'), type: 'number', width: 90, value: (x) => x.totalWeight, render: (x) => tron3(x.totalWeight) },
    { key: 'groupTotal', header: t('ketoan:cost_alloc.col_group_total'), type: 'money', width: 130, hidden: true },
    { key: 'standard', header: t('ketoan:cost_alloc.col_standard'), type: 'money', width: 130, render: (x) => money(x.standard, { decimals: true }) },
    { key: 'amount', header: t('ketoan:amount'), type: 'money', width: 130, sum: true },
    { key: 'rounding', header: t('ketoan:cost_alloc.col_rounding'), type: 'money', width: 90, render: (x) => (x.rounding ? so(x.rounding) : '') },
  ];
  const colsNguon: Column<ChungTuNguon>[] = [
    { key: 'unit', header: t('ketoan:cost_alloc.col_source'), type: 'code', width: 100 },
    { key: 'unitName', header: t('ketoan:cost_alloc.col_unit_name'), width: 160 },
    { key: 'postingDate', header: t('doc.date'), type: 'date', width: 95 },
    { key: 'docNo', header: t('ketoan:cost_alloc.col_doc_no'), type: 'code', width: 140, render: (x) => lienKetCt(x.docNo, () => setMo(x.entryId), t('ketoan:cost_alloc.tip_open_entry')) },
    { key: 'description', header: t('ketoan:voucher.description'), width: 240 },
    { key: 'account', header: t('ketoan:account.short'), type: 'code', width: 80 },
    { key: 'costItem', header: t('ketoan:ledger.cost_item'), type: 'code', width: 110, value: (x) => x.costItem ?? '' },
    { key: 'amount', header: t('ketoan:amount'), type: 'money', width: 130, sum: true },
    { key: 'chiaTai', header: t('ketoan:cost_alloc.col_alloc_state'), width: 240, value: (x) => (x.chiaTai ? t('ketoan:cost_alloc.alloc_at', { unit: x.chiaTai }) : x.khongChia ?? '') },
  ];
  const colsHachToan: Column<DongHachToan>[] = [
    { key: 'postingDate', header: t('doc.date'), type: 'date', width: 95 },
    { key: 'entryNo', header: t('ketoan:cost_alloc.col_entry_no'), type: 'code', width: 130, render: (x) => lienKetCt(x.entryNo, () => setMo(x.entryId), t('ketoan:cost_alloc.tip_open_entry')) },
    { key: 'docNo', header: t('ketoan:cost_alloc.col_doc_no'), type: 'code', width: 170 },
    { key: 'account', header: t('ketoan:account.short'), type: 'code', width: 80 },
    { key: 'accountName', header: t('ketoan:cost_alloc.col_account_name'), width: 180, hidden: true },
    { key: 'unit', header: t('ketoan:cost_alloc.col_cost_unit'), type: 'code', width: 100, value: (x) => x.unit ?? '' },
    { key: 'unitName', header: t('ketoan:cost_alloc.col_unit_name'), width: 160 },
    { key: 'costItem', header: t('ketoan:ledger.cost_item'), type: 'code', width: 110, value: (x) => x.costItem ?? '' },
    { key: 'debit', header: t('ketoan:ledger.debit'), type: 'money', width: 130, sum: true, render: (x) => (x.debit ? so(x.debit) : '') },
    { key: 'credit', header: t('ketoan:ledger.credit'), type: 'money', width: 130, sum: true, render: (x) => (x.credit ? so(x.credit) : '') },
    { key: 'status', header: t('ketoan:cost_alloc.col_entry_state'), width: 120, value: (x) => (x.isReversal ? t('ketoan:cost_alloc.entry_reversal') : x.status === 'posted' ? t('ketoan:cost_alloc.entry_posted') : t('ketoan:cost_alloc.entry_reversed')) },
    { key: 'description', header: t('ketoan:voucher.description'), width: 260, hidden: true },
  ];
  const coHachToan = r ? r.hachToan.length > 0 : false;
  const nut = r && (
    <>
      {/* [2026-12-15 06:00 PM kiennt] NT-KT-001 — chạy thử lại ngay trong hộp, giữ kỳ và số ngày hoạt động của lần trước (đóng góp) */}
      {r.status === 'draft' && <button className={r.nguonDoi ? 'btn btn-primary' : 'btn'} disabled={(viec.isPending) || !!lyDoMa(Q_CHAY)} title={lyDoMa(Q_CHAY) ?? (t('ketoan:cost_alloc.tip_rerun'))} onClick={() => viec.mutate({ path: 'chay-thu', body: { ky: r.period, soNgay: r.soNgay, ...(r.tyLe ? { tyLe: r.tyLe } : {}) } })}>{t('ketoan:cost_alloc.btn_rerun')}</button>}
      {r.status === 'draft' && <button className="btn btn-primary" disabled={(viec.isPending || r.nguonDoi) || !!lyDoMa(Q_CHAY)} title={lyDoMa(Q_CHAY) ?? (r.nguonDoi ? t('ketoan:cost_alloc.tip_source_changed') : undefined)} onClick={() => viec.mutate({ path: 'gui-duyet', body: { id }, giaiTrinh: gtChuaLuu() })}>{t('ketoan:cost_alloc.btn_submit')}</button>}
      {r.status === 'pending' && <button className="btn btn-primary" disabled={(viec.isPending || (r.laNguoiChay && !r.chuSoHuu) || r.nguonDoi) || !!lyDoMa(Q_DUYET)} title={lyDoMa(Q_DUYET) ?? (r.laNguoiChay && !r.chuSoHuu ? t('ketoan:cost_alloc.tip_self_approve') : r.nguonDoi ? t('ketoan:cost_alloc.tip_source_changed') : undefined)} onClick={() => viec.mutate({ path: 'duyet', body: { id } })}>{t('ketoan:action.approve')}</button>}
      {(r.status === 'pending' || r.status === 'approved') && <button title={lyDoMa(Q_DUYET)} disabled={!!lyDoMa(Q_DUYET)} className="btn" onClick={() => { viec.reset(); setHoi('tra-lai'); }}>{t('ketoan:cost_alloc.btn_return')}</button>}
      {r.status === 'approved' && <button className="btn btn-primary" disabled={(viec.isPending || r.nguonDoi) || !!lyDoMa(Q_DUYET)} title={lyDoMa(Q_DUYET) ?? (r.nguonDoi ? t('ketoan:cost_alloc.tip_source_changed') : undefined)} onClick={() => viec.mutate({ path: 'ghi-so', body: { id } })}>{t('ketoan:action.post')}</button>}
      {r.status !== 'reversed' && <button title={lyDoMa(Q_CHAY)} disabled={!!lyDoMa(Q_CHAY)} className="btn" onClick={() => { viec.reset(); setHoi('huy'); }}>{r.status === 'posted' ? t('ketoan:cost_alloc.btn_reverse') : t('ketoan:cost_alloc.btn_cancel_run')}</button>}
      <button className="btn" onClick={onClose}>{t('ketoan:action.back')}</button>
    </>
  );
  return (
    <Modal wide title={r ? t('ketoan:cost_alloc.detail_title', { code: r.code, status: tt[r.status] }) : t('ketoan:cost_alloc.title')} onClose={onClose} helpKey="phan-bo-chi-phi-chung" footer={nut ?? <button className="btn" onClick={onClose}>{t('ketoan:action.back')}</button>}>
      {q.isLoading ? <Loading /> : r && (
        <div className="full col" style={{ gap: 8 }}>
          {/* [2026-12-16 03:10 PM kiennt] NT-KT-001 — bỏ dòng tóm tắt và dòng "Không chia": người chạy / tổng có ở danh sách Lần chạy, lý do không chia có ở thẻ Nguồn chi phí (người dùng yêu cầu) (đóng góp) */}
          {r.returnedReason && r.status === 'draft' && <div className="alert alert-warn">{t('ketoan:cost_alloc.returned', { reason: r.returnedReason })}</div>}
          {r.status === 'reversed' && r.reverseReason && <div className="alert alert-warn">{t('ketoan:cost_alloc.reversed_note', { by: r.reversedBy, reason: r.reverseReason })}</div>}
          {r.canhBao.map((w) => <div key={w} className="alert alert-warn">{w}</div>)}
          {r.bienDong.length > 0 && (
            <div className="col" style={{ gap: 4 }}>
              <strong>{t('ketoan:cost_alloc.variance_head', { pct: r.threshold })}</strong>
              {r.bienDong.map((v) => (
                <div key={v.shop} className="row" style={{ gap: 8, alignItems: 'center' }}>
                  <span className="mono" style={{ width: 90 }}>{v.shop}</span>
                  <span style={{ width: 260 }}>{t('ketoan:cost_alloc.variance_line', { truoc: so(v.truoc), nay: so(v.nay), pct: v.pct })}</span>
                  <input className="input" style={{ flex: 1 }} disabled={r.status !== 'draft' || !!lyDoMa(Q_CHAY)} title={r.status !== 'draft' ? t('ketoan:cost_alloc.tip_explain_locked') : lyDoMa(Q_CHAY)} placeholder={t('ketoan:cost_alloc.explain_ph')} value={gt[v.shop] ?? v.giaiTrinh}
                    onChange={(e) => setGt((x) => ({ ...x, [v.shop]: e.target.value }))}
                    onBlur={() => gt[v.shop] !== undefined && gt[v.shop] !== v.giaiTrinh && luuGt.mutate({ shop: v.shop, text: gt[v.shop]! })} />
                </div>
              ))}
            </div>
          )}
          <ErrorBox error={loiNgoaiChan(viec.error) ?? loiNgoaiChan(luuGt.error)} />
          <TheDanhSach ds={[['bang-ke', t('ketoan:cost_alloc.tab_breakdown')], ['nguon', t('ketoan:cost_alloc.tab_sources')], ...(coHachToan ? [['hach-toan', t('ketoan:cost_alloc.tab_postings')] as const] : [])]} chon={xem} onChon={setXem} />
          <ThanhDanhSach bang={nb} inDs thayDauTrang={false} />
          {((xem === 'nguon' && r.chungTuNguon.length > 0) || xem === 'hach-toan') && <div className="muted">{t('ketoan:cost_alloc.tip_open_entry')}</div>}
          {xem === 'hach-toan' && coHachToan
            ? <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="acc11-hach-toan" exportName={`hach-toan-${r.code}`} rows={r.hachToan} rowKey={(x) => `${x.entryId}|${x.lineNo}`}
                onRowDoubleClick={(x) => setMo(x.entryId)} rowClassName={(x) => (x.status === 'posted' && !x.isReversal ? '' : 'muted')} columns={colsHachToan} />
            : xem === 'bang-ke' || xem === 'hach-toan'
            ? <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="acc11-bang-ke" exportName={`bang-ke-${r.code}`} rows={r.dong} rowKey={(x) => `${x.source}|${x.account}|${x.costItem ?? ''}|${x.shop}`} columns={cols} />
            : <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="acc11-nguon" exportName={`nguon-chi-phi-${r.code}`} rows={r.chungTuNguon} rowKey={(x) => `${x.entryId}|${x.unit}|${x.account}|${x.costItem ?? ''}|${x.description}`}
                onRowDoubleClick={(x) => setMo(x.entryId)} rowClassName={(x) => (x.chiaTai ? '' : 'muted')} columns={colsNguon} emptyText={t('ketoan:cost_alloc.empty_sources')} />}
        </div>
      )}
      {mo && <EntryOpen id={mo} onClose={() => setMo(null)} />}
      {hoi && (
        <Modal small title={hoi === 'huy' ? t('ketoan:cost_alloc.btn_reverse') : t('ketoan:cost_alloc.btn_return')} onClose={() => setHoi(null)}
          footer={<><button className="btn" onClick={() => setHoi(null)}>{t('ketoan:action.back')}</button><button className="btn btn-primary" disabled={!lyDo.trim() || viec.isPending} title={!lyDo.trim() ? t('ketoan:cost_alloc.tip_enter_reason') : undefined} onClick={() => viec.mutate({ path: hoi, body: { id, reason: lyDo.trim() } })}>{t('ui.confirm')}</button></>}>
          <Field label={t('doc.reason_dialog')} full><input className="input" autoFocus value={lyDo} onChange={(e) => setLyDo(e.target.value)} /></Field>
          {hoi === 'huy' && r?.status === 'posted' && <div className="muted full">{t('ketoan:cost_alloc.reverse_note')}</div>}
          {loiNgoaiChan(viec.error) && <div className="alert alert-bad full">{loiNgoaiChan(viec.error)}</div>}
        </Modal>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ chi phí chưa gắn đơn vị */

function TheChuaGan({ ky }: { ky: string }) {
  const { t } = useT();
  const { can } = useAuth();
  const nb = useNutBang();
  const lamMoi = useLamMoi();
  const q = useQuery({ queryKey: ['pb-chua-gan', ky], queryFn: () => api.get<{ dong: DongViPham[]; conLai: number; daChapNhan: number; lyDo: Record<string, string> }>(`${V}?ky=${ky}`) });
  const rows = q.data?.dong ?? [];
  const ch = useChonDong(rows, (x) => x.lineId);
  const [hoi, setHoi] = useState(false);
  const [lyDo, setLyDo] = useState('');
  const [mo, setMo] = useState<string | null>(null);
  const chapNhan = useMutation({ mutationFn: (v: { bo?: boolean }) => api.post(`${V}/${v.bo ? 'bo-chap-nhan' : 'chap-nhan'}`, v.bo ? { lineIds: ch.daChon.map((x) => x.lineId) } : { lineIds: ch.daChon.map((x) => x.lineId), reason: lyDo.trim() }),
    onSuccess: () => { lamMoi(); ch.boChon(); setHoi(false); setLyDo(''); } });
  const cols: Column<DongViPham>[] = [
    { key: 'postingDate', header: t('doc.date'), type: 'date', width: 95 },
    { key: 'docNo', header: t('ketoan:cost_alloc.col_doc_no'), type: 'code', width: 130, render: (x) => lienKetCt(x.docNo, () => setMo(x.entryId), t('ketoan:cost_alloc.tip_open_entry')) },
    { key: 'unit', header: t('ketoan:cost_alloc.col_unit'), type: 'code', width: 100 },
    { key: 'account', header: t('ketoan:account.short'), type: 'code', width: 80 },
    { key: 'costItem', header: t('ketoan:ledger.cost_item'), type: 'code', width: 120, value: (x) => x.costItem ?? '' },
    { key: 'costItemAccount', header: t('ketoan:cost_alloc.col_item_account'), type: 'code', width: 110, value: (x) => x.costItemAccount ?? '' },
    { key: 'amount', header: t('ketoan:amount'), type: 'money', width: 130, sum: true },
    { key: 'lyDo', header: t('ketoan:cost_alloc.col_problem'), width: 300, value: (x) => x.lyDo.map((l) => q.data?.lyDo[l] ?? l).join('; ') },
    { key: 'chapNhan', header: t('ketoan:cost_alloc.col_accepted'), width: 260, value: (x) => (x.chapNhan ? `${x.chapNhan.reason} — ${x.chapNhan.by}` : '') },
    { key: 'description', header: t('ketoan:voucher.description'), width: 220, hidden: true },
  ];
  return (
    <>
      <ThanhDanhSach huongDan="phan-bo-chi-phi-chung" lamMoi={() => void q.refetch()} bang={nb}
        chon={can(Q_DUYET) ? { so: ch.so, boChon: ch.boChon, thaoTac: <>
          <button type="button" className="btn btn-sm" onClick={() => setHoi(true)}>{t('ketoan:cost_alloc.btn_accept')}</button>
          <button type="button" className="btn btn-sm" disabled={!ch.daChon.some((x) => x.chapNhan) || chapNhan.isPending} title={!ch.daChon.some((x) => x.chapNhan) ? t('ketoan:cost_alloc.tip_choose_accepted') : undefined} onClick={() => chapNhan.mutate({ bo: true })}>{t('ketoan:cost_alloc.btn_unaccept')}</button>
        </> } : undefined} />
      {q.data && <div className={q.data.conLai ? 'alert alert-warn' : 'muted'} style={{ marginBottom: 6 }}>{t('ketoan:cost_alloc.unassigned_summary', { con: q.data.conLai, da: q.data.daChapNhan })}</div>}
      <ErrorBox error={q.error ? errorText(q.error) : chapNhan.error && !hoi ? errorText(chapNhan.error) : null} />
      {q.isLoading ? <Loading /> : (
        <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="acc11-chua-gan" exportName={`chi-phi-chua-gan-don-vi-${ky}`} rows={rows} rowKey={(x) => x.lineId}
          onRowDoubleClick={(x) => setMo(x.entryId)} rowClassName={(x) => (x.chapNhan ? 'muted' : '')} columns={can(Q_DUYET) ? [ch.cot, ...cols] : cols} emptyText={t('ketoan:cost_alloc.empty_unassigned')} />
      )}
      {hoi && (
        <Modal small title={t('ketoan:cost_alloc.btn_accept')} onClose={() => setHoi(false)}
          footer={<><button className="btn" onClick={() => setHoi(false)}>{t('ketoan:action.back')}</button><button className="btn btn-primary" disabled={!lyDo.trim() || chapNhan.isPending} title={!lyDo.trim() ? t('ketoan:cost_alloc.tip_enter_reason') : undefined} onClick={() => chapNhan.mutate({})}>{t('ui.confirm')}</button></>}>
          <div className="muted full">{t('ketoan:cost_alloc.accept_note', { n: ch.so })}</div>
          <Field label={t('doc.reason_dialog')} full><input className="input" autoFocus value={lyDo} onChange={(e) => setLyDo(e.target.value)} /></Field>
          {loiNgoaiChan(chapNhan.error) && <div className="alert alert-bad full">{loiNgoaiChan(chapNhan.error)}</div>}
        </Modal>
      )}
      {mo && <EntryOpen id={mo} onClose={() => setMo(null)} />}
    </>
  );
}

/* ------------------------------------------------------------------ chi phí theo đơn vị */

function TheTheoDonVi({ ky }: { ky: string }) {
  const { t } = useT();
  const nb = useNutBang();
  const q = useQuery({ queryKey: ['pb-theo-don-vi', ky], queryFn: () => api.get<{ tong: { unit: string; unitName: string; laShop: boolean; direct: number; shared: number; none: number }[] }>(`/api/v1/ke-toan/chi-phi-theo-don-vi?ky=${ky}`) });
  type R = { unit: string; unitName: string; laShop: boolean; direct: number; shared: number; none: number };
  const cols: Column<R>[] = [
    { key: 'unit', header: t('ketoan:cost_alloc.col_unit'), type: 'code', width: 110 },
    { key: 'unitName', header: t('ketoan:cost_alloc.col_unit_name'), width: 220 },
    { key: 'laShop', header: t('ketoan:cost_alloc.col_is_shop'), type: 'check', width: 80 },
    { key: 'direct', header: t('ketoan:cost_alloc.col_direct'), type: 'money', width: 140, sum: true },
    { key: 'shared', header: t('ketoan:cost_alloc.col_shared'), type: 'money', width: 140, sum: true },
    { key: 'none', header: t('ketoan:cost_alloc.col_none'), type: 'money', width: 140, sum: true },
  ];
  return (
    <>
      <ThanhDanhSach huongDan="phan-bo-chi-phi-chung" lamMoi={() => void q.refetch()} bang={nb} />
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {q.isLoading ? <Loading /> : <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="acc11-theo-don-vi" exportName={`chi-phi-theo-don-vi-${ky}`} rows={q.data?.tong ?? []} rowKey={(x) => x.unit} columns={cols} />}
    </>
  );
}

/* ------------------------------------------------------------------ báo cáo */

type BC = 'pl-shop' | 'pl-cn' | 'hang';
function TheBaoCao({ ky }: { ky: string }) {
  const { t } = useT();
  const nb = useNutBang();
  const [bc, setBc] = useState<BC>('pl-shop');
  const q = useQuery({ queryKey: ['pb-bao-cao', ky], queryFn: () => api.get<BaoCao>(`${P}/bao-cao?ky=${ky}`) });
  const plCols = (shop: boolean): Column<PL>[] => [
    { key: 'code', header: shop ? t('ketoan:cost_alloc.col_shop') : t('ketoan:org.branch'), type: 'code', width: 100 },
    { key: 'name', header: t('ketoan:cost_alloc.col_unit_name'), width: 180 },
    ...(shop ? [{ key: 'chiNhanh', header: t('ketoan:org.branch'), type: 'code', width: 100 } as Column<PL>, { key: 'tierName', header: t('ketoan:cost_alloc.col_tier'), width: 90, value: (x: PL) => x.tierName ?? '' } as Column<PL>]
      : [{ key: 'soShop', header: t('ketoan:cost_alloc.col_shop_count'), type: 'number', width: 80 } as Column<PL>]),
    { key: 'doanhThu', header: t('ketoan:cost_alloc.pl_revenue'), type: 'money', width: 130, sum: true },
    { key: 'giaVon', header: t('ketoan:amount.cost'), type: 'money', width: 130, sum: true },
    { key: 'laiGop', header: t('ketoan:cost_alloc.pl_gross'), type: 'money', width: 130, sum: true },
    { key: 'chiPhiTrucTiep', header: t('ketoan:cost_alloc.pl_direct'), type: 'money', width: 130, sum: true },
    { key: 'laiDongGop', header: t('ketoan:cost_alloc.pl_contribution'), type: 'money', width: 130, sum: true },
    { key: 'nhanTuChiNhanh', header: t('ketoan:cost_alloc.pl_from_branch'), type: 'money', width: 130, sum: true },
    { key: 'nhanTuHo', header: t('ketoan:cost_alloc.pl_from_ho'), type: 'money', width: 130, sum: true },
    { key: 'laiThuan', header: t('ketoan:cost_alloc.pl_net'), type: 'money', width: 130, sum: true },
  ];
  type H = BaoCao['theoHang'][number];
  const hangCols: Column<H>[] = [
    { key: 'tierCode', header: t('ketoan:cost_alloc.col_tier'), type: 'code', width: 110, value: (x) => x.tierCode || t('ketoan:cost_alloc.no_tier') },
    { key: 'tierName', header: t('ketoan:cost_alloc.col_tier_name'), width: 160 },
    { key: 'soShop', header: t('ketoan:cost_alloc.col_shop_count'), type: 'number', width: 90, sum: true },
    { key: 'tong', header: t('ketoan:cost_alloc.col_total_received'), type: 'money', width: 150, sum: true },
    { key: 'binhQuan', header: t('ketoan:cost_alloc.col_avg'), type: 'money', width: 150 },
  ];
  const BCS: readonly (readonly [BC, string])[] = [['pl-shop', t('ketoan:cost_alloc.rep_pl_shop')], ['pl-cn', t('ketoan:cost_alloc.rep_pl_branch')], ['hang', t('ketoan:cost_alloc.rep_by_tier')]];
  const d = q.data;
  return (
    <>
      <TheDanhSach ds={BCS} chon={bc} onChon={setBc} />
      <ThanhDanhSach huongDan="phan-bo-chi-phi-chung" lamMoi={() => void q.refetch()} bang={nb} />
      {/* [2026-12-30 08:35 AM Nguyễn Văn Thủy] VFER-D1 — bỏ dải nhắc thuần (gây nhiễu), chỉ giữ báo lỗi / khoá / việc làm ngay (đóng góp) */}
      {d?.run && <div className="muted" style={{ marginBottom: 6 }}>{t('ketoan:cost_alloc.rep_from_run', { code: d.run.code })}</div>}
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {q.isLoading ? <Loading /> : d && (
        bc === 'hang'
          ? <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey="acc11-theo-hang" exportName={`chi-phi-phan-bo-theo-hang-${ky}`} rows={d.theoHang} rowKey={(x) => x.tierCode} columns={hangCols} />
          : <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} storageKey={bc === 'pl-shop' ? 'acc11-pl-shop' : 'acc11-pl-cn'} exportName={`${bc}-${ky}`} rows={bc === 'pl-shop' ? d.plShop : d.plChiNhanh} rowKey={(x) => x.code} columns={plCols(bc === 'pl-shop')} />
      )}
    </>
  );
}
