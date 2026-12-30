/**
 * BH31 Chốt ngày (docs/nghiep-vu/68): chứng từ máy bán chờ ghi sổ theo cửa hàng × ngày. Chọn một ngày → xem kiểm + chứng từ chờ → Chốt ngày
 * (nộp sổ từng chứng từ đúng thứ tự). Chứng từ lỗi giữ lại kèm người lập, sửa rồi chốt lại.
 */
// [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — màn chốt ngày cửa hàng (đóng góp)
// [2026-12-24 04:50 PM Võ Hoàng] STORE-DAY-RT — trạng thái "Đã chuyển kế toán, chờ ghi sổ" (chứng từ) / "Chờ kế toán ghi sổ" (ngày), tách số đã ghi và chờ ghi; chữ mới qua t() (đóng góp)
import { useMemo, useState } from 'react';
import { DataGrid, ErrorBox, KpiCards, Loading, PageHeader, ThanhDanhSach, errorText, useApi, useCan, useKhoaQuyen, useMutation, useNutBang, useQuery, useT, type GridColumn } from '@ketoan/ui-kit';
import { M, kyThang, useLocThanh, usePage, useRange, vnd } from '../lib';

type Ngay = { branch: string; date: string; cho: number; loi: number; daChuyen: number; daGhi: number; huy: number; trangThai: 'chua-chot' | 'chot-loi' | 'cho-ghi-so' | 'da-chot'; chotBoi: string; chotLuc: string | null; doanhThu: number | null };
type Kiem = { ma: string; muc: 'chan' | 'canh-bao'; noiDung: string; so: number };
type ChungTu = { docKey: string; loai: string; so: string; trangThai: string; loi: string; nguoiLap: string; tien: number | null; luc: string; soKeToan?: string };

type T = (key: string, vars?: Record<string, string | number>) => string;
const trangThaiNgay = (t: T): Record<Ngay['trangThai'], [string, string]> => ({
  'chua-chot': ['Chưa chốt', 'badge-warn'], 'chot-loi': ['Còn lỗi', 'badge-bad'], 'cho-ghi-so': [t('pos:cn.day_waiting'), 'badge-info'], 'da-chot': ['Đã chốt', 'badge-ok'],
});
const trangThaiCt = (t: T): Record<string, [string, string]> => ({
  cho: ['Chờ', 'badge-info'], 'da-chuyen': [t('pos:cn.doc_sent'), 'badge-warn'], 'da-ghi': ['Đã ghi sổ', 'badge-ok'], loi: ['Lỗi', 'badge-bad'], huy: ['Huỷ', ''],
});
const LOAI: Record<string, string> = { sale: 'Bán hàng', sale_return: 'Trả hàng', customer_payment: 'Thu / chi tiền', manual_journal: 'Phiếu kế toán' };
const badge = ([label, cls]: [string, string]) => <span className={`badge ${cls}`}>{label}</span>;

const ngayCols = (t: T): GridColumn<Ngay>[] => { const TT = trangThaiNgay(t); return [
  { key: 'date', header: 'Ngày', type: 'date', width: 100 },
  { key: 'branch', header: 'Cửa hàng', type: 'code', width: 90 },
  { key: 'trangThai', header: 'Trạng thái', width: 130, value: (r) => TT[r.trangThai][0], render: (r) => badge(TT[r.trangThai]) },
  { key: 'cho', header: 'Chờ ghi', type: 'number', sum: true, width: 80, title: 'Chứng từ chưa nộp sổ' },
  { key: 'loi', header: 'Lỗi', type: 'number', sum: true, width: 60, bold: (r) => r.loi > 0 },
  { key: 'daChuyen', header: t('pos:cn.col_sent'), type: 'number', sum: true, width: 90, title: t('pos:cn.col_sent_tip') },
  { key: 'daGhi', header: 'Đã ghi', type: 'number', sum: true, width: 70, title: t('pos:cn.col_posted_tip') },
  { key: 'huy', header: 'Huỷ', type: 'number', sum: true, width: 60, title: 'Huỷ trước khi ghi sổ — không phát sinh bút toán' },
  { key: 'doanhThu', header: 'Doanh thu', type: 'money', sum: true, width: 120, value: (r) => r.doanhThu ?? 0 },
  { key: 'chotBoi', header: 'Người chốt', width: 140 },
  { key: 'chotLuc', header: 'Lúc chốt', type: 'datetime', width: 130, value: (r) => r.chotLuc ?? '' },
]; };
const chungTuCols = (t: T): GridColumn<ChungTu>[] => { const CT = trangThaiCt(t); return [
  { key: 'so', header: 'Số chứng từ', type: 'code', width: 140 },
  { key: 'loai', header: 'Loại', width: 110, value: (r) => LOAI[r.loai] ?? r.loai },
  { key: 'tien', header: 'Tiền', type: 'money', sum: true, width: 110, value: (r) => r.tien ?? 0 },
  { key: 'trangThai', header: 'Trạng thái', width: 150, value: (r) => CT[r.trangThai]?.[0] ?? r.trangThai, render: (r) => badge(CT[r.trangThai] ?? [r.trangThai, '']) },
  { key: 'nguoiLap', header: 'Người lập', width: 120, title: 'Người chịu trách nhiệm sửa khi chứng từ lỗi' },
  // [2026-12-25 08:27 AM Võ Hoàng] BH31 — bước 3: dòng da-chuyen mà kế toán huỷ / ghi lỗi ở ACC14 thì nói rõ ở cột Lỗi (đóng góp)
  { key: 'loi', header: 'Lỗi / lý do huỷ', width: 320, value: (r) => (r.soKeToan === 'cancelled' ? t('pos:cn.doc_acc_cancelled') : r.soKeToan === 'error' ? t('pos:cn.doc_acc_error') : r.loi) },
]; };

export function ChotNgayPage() {
  const { t } = useT();
  const cols = useMemo(() => ngayCols(t), [t]);
  const ctCols = useMemo(() => chungTuCols(t), [t]);
  const r = useRange({ ...kyThang() });
  const loc = useLocThanh(r, {}); // [2026-12-24 07:40 PM Nguyễn Văn Thủy] DEV-MERGE — đổi tên khỏi trùng `t` của useT() (đóng góp)
  const nb = useNutBang();
  const api = useApi();
  const can = useCan();
  const khoa = useKhoaQuyen();
  // [2026-12-29 12:07 PM Johnny Chu - Chu Hoàng Anh] L2-02 — người có pos:close-day mà không có pos:report (Cửa hàng trưởng) đọc qua đường riêng gác bằng quyền đóng ngày (chủ chốt (b) 29/12)
  const goc = can('pos:report') ? '/chot-ngay' : '/chot-ngay/cua-hang';
  const q = usePage<Ngay[]>(goc === '/chot-ngay' ? 'chot-ngay' : 'chot-ngay-cua-hang', goc, r.applied);
  const rows = q.data?.data ?? [];
  const [pick, setPick] = useState<Ngay | null>(null);
  const [ghiChu, setGhiChu] = useState('');
  const d = useQuery({
    queryKey: ['pos-admin', 'chot-ngay-ct', goc, pick?.branch, pick?.date],
    enabled: !!pick,
    queryFn: () => api.get<{ kiem: Kiem[]; chungTu: ChungTu[] }>(`${M}${goc}/chi-tiet?${goc === '/chot-ngay' ? 'branch' : 'branchCode'}=${encodeURIComponent(pick!.branch)}&date=${pick!.date}`),
  });
  const chot = useMutation({
    mutationFn: () => api.post<{ ghi: number; choGhi: number; loi: number }>(`${M}/chot-ngay`, { branch: pick!.branch, date: pick!.date, ...(ghiChu.trim() ? { ghiChu: ghiChu.trim() } : {}) }),
    onSuccess: () => { setGhiChu(''); void q.refetch(); void d.refetch(); },
  });
  const chan = (d.data?.kiem ?? []).filter((k) => k.muc === 'chan');
  const conCho = !!pick && pick.cho + pick.loi > 0;
  return (
    <div>
      <PageHeader helpKey="pos-chot-ngay" title="Chốt ngày" code="BH31" subtitle="Chứng từ máy bán chờ ghi sổ theo cửa hàng và ngày. Chốt ngày = kiểm rồi nộp sổ; chứng từ lỗi giữ lại kèm người lập." />
      <div className="card">
        <ThanhDanhSach huongDan="pos-chot-ngay" lamMoi={() => void q.refetch()} bang={nb} ky={loc.ky} chiNhanh={loc.chiNhanh} />
        <KpiCards items={[
          { key: 'c', label: 'Ngày chưa chốt', value: rows.filter((x) => x.trangThai === 'chua-chot').length, tone: 'warn' },
          { key: 'l', label: 'Ngày còn lỗi', value: rows.filter((x) => x.trangThai === 'chot-loi').length, tone: 'bad' },
          { key: 'g', label: t('pos:cn.kpi_waiting'), value: rows.filter((x) => x.trangThai === 'cho-ghi-so').length, tone: 'info' },
          { key: 'd', label: 'Đã chốt', value: rows.filter((x) => x.trangThai === 'da-chot').length, tone: 'ok' },
        ]} />
        {q.isLoading ? <Loading /> : q.error ? <ErrorBox error={errorText(q.error)} /> : (
          <DataGrid gon exportRef={nb.xuat} columnsRef={nb.cot} rows={rows} columns={cols} rowKey={(x) => `${x.branch}|${x.date}`} storageKey="pos.chot-ngay"
            onRowClick={(x) => { setPick(x); chot.reset(); }} rowClassName={(x) => (pick && x.branch === pick.branch && x.date === pick.date ? 'selected' : '')}
            emptyText="Không có chứng từ chờ trong kỳ" maxHeight="40vh" exportName="chot-ngay" exportTitle="Chốt ngày" />
        )}
        <div className="card" style={{ marginTop: 8, padding: 8, display: 'grid', gap: 8 }}>
          <b>{pick ? `${pick.branch} · ${pick.date}` : 'Bấm một ngày ở trên'}</b>
          {pick && (d.isLoading ? <Loading /> : d.error ? <ErrorBox error={errorText(d.error)} /> : (
            <>
              {(d.data?.kiem ?? []).map((k) => (
                <div key={k.ma} className={`alert ${k.muc === 'chan' ? 'alert-bad' : 'alert-warn'}`}>{k.noiDung}: <b>{k.so}</b>{k.muc === 'chan' ? ' — phải xử lý trước khi chốt' : ''}</div>
              ))}
              {/* [2026-12-30 06:49 AM Nguyễn Văn Thủy] VFER-D2 — nút không giấu: thiếu quyền thì hiện mờ + lý do (đóng góp) */}
              {conCho && (
                <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                  <input className="input" style={{ maxWidth: 360 }} placeholder="Ghi chú (không bắt buộc)" value={ghiChu} disabled={!can('pos:close-day')} onChange={(e) => setGhiChu(e.target.value)} />
                  <button type="button" className="btn btn-primary" disabled={!can('pos:close-day') || chan.length > 0 || chot.isPending} title={khoa('pos:close-day')} onClick={() => chot.mutate()}>
                    {chot.isPending ? 'Đang chốt…' : `Chốt ngày (${pick.cho + pick.loi} chứng từ)`}
                  </button>
                </div>
              )}
              {chot.error && <ErrorBox error={errorText(chot.error)} />}
              {chot.data && (
                <div className={`alert ${chot.data.loi || chot.data.choGhi ? 'alert-warn' : 'alert-ok'}`}>
                  {t('pos:cn.result', { ghi: chot.data.ghi, choGhi: chot.data.choGhi ?? 0 })}{chot.data.loi ? `, ${chot.data.loi} lỗi — xem cột Lỗi` : ''}.
                </div>
              )}
              <DataGrid rows={d.data?.chungTu ?? []} columns={ctCols} rowKey={(x) => x.docKey} storageKey="pos.chot-ngay.ct" maxHeight="30vh" emptyText="Không có chứng từ" />
              {pick.doanhThu !== null && <div className="muted">Doanh thu ngày: {vnd(pick.doanhThu)}</div>}
            </>
          ))}
        </div>
      </div>
    </div>
  );
}
