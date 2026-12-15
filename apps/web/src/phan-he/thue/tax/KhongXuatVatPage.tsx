// [2026-12-15 12:03 AM Võ Hoàng] NGHIEM-THU — NT-BH-124: Báo cáo hàng không xuất VAT (THUE05) — US-HANG0-02, 05, 06 (đóng góp)
/**
 * Báo cáo hàng không xuất VAT (THUE05).
 *   Bộ lọc một hàng: Chi nhánh (chỉ chi nhánh trong phạm vi quyền), Từ ngày, Đến ngày (mặc định đầu tháng → hôm nay), Tiêu chí ngày
 *   (Ngày chứng từ / Ngày giao hàng / Ngày hạch toán — mặc định Ngày hạch toán). Từ ngày > Đến ngày: không chạy, báo lỗi.
 *   Bảng tổng hợp: Phân hệ, Mã chính sách, Mã hàng, ĐVT nhỏ nhất, Số lượng (quy đổi) — tích chọn một / nhiều dòng.
 *   Chi tiết bên dưới: mỗi dòng chọn một nhóm (tiêu đề = mã hàng), chứng từ giữ ĐVT theo chứng từ, có dòng cộng.
 */
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useT } from '@bizcity/web-shell/i18n';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { date as fmtDate, firstDayOfMonth, today } from '@/lib/format';
import { PageHeader } from '@/components/PageHeader';
import { BranchMultiSelect, useBranches } from '@/components/filters';
import { NgayInput } from '@/components/NgayInput';
import { Empty, ErrorBox, Loading } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';

type TieuChi = 'document' | 'delivery' | 'posting';
const TIEU_CHI: { value: TieuChi; label: string }[] = [
  { value: 'document', label: 'Ngày chứng từ' },
  { value: 'delivery', label: 'Ngày giao hàng' },
  { value: 'posting', label: 'Ngày hạch toán' },
];
const MSG_TU_NGAY = 'Từ ngày không được lớn hơn Đến ngày.';
const MSG_TRONG = 'Không có dữ liệu hàng không xuất VAT trong kỳ đã chọn.';

interface Row { key: string; module: 'purchase' | 'sale'; moduleLabel: string; policyCode: string; sku: string; name: string; baseUnit: string; qty: number }
interface Doc { docNo: string; docDate: string; branchCode: string; unit: string; qty: number; qtyBase: number; value: number }
interface Group extends Row { docs: Doc[]; total: { qtyBase: number; value: number } }
type Loc = { branchCodes: string; from: string; to: string; dateBasis: TieuChi };
type DetailRow = Partial<Doc> & { kind: 'group' | 'data' | 'subtotal'; key: string; label?: string; qtyBase?: number; value?: number };

export function KhongXuatVatPage() {
  const { t } = useT();
  const { user } = useAuth();
  const { data: branches = [] } = useBranches();
  const [f, setF] = useState<Loc>({ branchCodes: '', from: firstDayOfMonth(), to: today(), dateBasis: 'posting' });
  const [ap, setAp] = useState<Loc>(f);
  const [chon, setChon] = useState<string[]>([]);
  const loi = f.from && f.to && f.from > f.to ? MSG_TU_NGAY : null;
  const params = { from: ap.from, to: ap.to, dateBasis: ap.dateBasis, branchCodes: ap.branchCodes };

  const q = useQuery({
    queryKey: ['khong-xuat-vat', ap],
    queryFn: () => api.get<{ rows: Row[]; message?: string }>('/api/v1/reports/khong-xuat-vat', params),
  });
  const rows = useMemo(() => q.data?.rows ?? [], [q.data]);
  const keys = chon.filter((k) => rows.some((r) => r.key === k));
  const ct = useQuery({
    queryKey: ['khong-xuat-vat-chi-tiet', ap, keys],
    queryFn: () => api.get<{ groups: Group[] }>('/api/v1/reports/khong-xuat-vat/chi-tiet', { ...params, keys: keys.join(',') }),
    enabled: keys.length > 0,
  });

  const xem = () => { if (loi) return; setChon([]); setAp(f); };
  const tich = (key: string, on: boolean) => setChon((c) => (on ? [...c.filter((k) => k !== key), key] : c.filter((k) => k !== key)));
  const ky = `Từ ngày ${fmtDate(ap.from)} đến ngày ${fmtDate(ap.to)} — theo ${TIEU_CHI.find((t) => t.value === ap.dateBasis)?.label.toLowerCase()}`;

  const columns: Column<Row>[] = [
    { key: 'chon', header: '', width: 34, noFilter: true, noSort: true, noExport: true, title: 'Tích chọn để xem chứng từ của dòng ở phần chi tiết bên dưới',
      render: (r) => <input type="checkbox" aria-label={t('ketoan:novat.pick_row', { code: r.sku })} checked={keys.includes(r.key)} onClick={(e) => e.stopPropagation()} onChange={(e) => tich(r.key, e.target.checked)} /> },
    { key: 'moduleLabel', header: 'Phân hệ', width: 100, title: 'Mua hàng: phiếu nhập mua đã duyệt; Bán hàng: phiếu bán, đơn máy bán đã ghi sổ (không lấy chính sách, chứng từ đã huỷ)' },
    { key: 'policyCode', header: 'Mã chính sách', type: 'code', width: 120, title: 'Chính sách mua / bán áp trên dòng chứng từ; trống = dòng không áp chính sách' },
    { key: 'sku', header: 'Mã hàng', type: 'code', width: 120 },
    { key: 'name', header: 'Tên hàng', width: 240 },
    { key: 'baseUnit', header: 'ĐVT nhỏ nhất', width: 100, title: 'ĐVT có hệ số 1 trong Danh mục ĐVT của mặt hàng; mặt hàng chưa khai hệ số: ĐVT đã khai của mặt hàng' },
    { key: 'qty', header: 'Số lượng', type: 'qty', width: 110, title: 'Tổng số lượng các dòng không xuất VAT cùng Phân hệ, Mã chính sách, Mã hàng — quy về ĐVT nhỏ nhất (SL × hệ số ĐVT)' },
  ];

  const groups = ct.data?.groups ?? [];
  const detailRows: DetailRow[] = groups.flatMap((g) => [
    { kind: 'group' as const, key: `h-${g.key}`, label: `Mã hàng: ${g.sku} — ${g.name} (${g.moduleLabel}${g.policyCode ? `, chính sách ${g.policyCode}` : ', không chính sách'})` },
    ...g.docs.map((d, i) => ({ ...d, kind: 'data' as const, key: `${g.key}-${d.docNo}-${i}` })),
    { kind: 'subtotal' as const, key: `t-${g.key}`, label: `Cộng ${g.sku}`, unit: g.baseUnit, qtyBase: g.total.qtyBase, value: g.total.value },
  ]);
  const detailCols: Column<DetailRow>[] = [
    { key: 'docNo', header: 'Số chứng từ', type: 'code', width: 140, value: (r) => (r.kind === 'subtotal' ? r.label : r.kind === 'data' ? r.docNo : '') },
    { key: 'docDate', header: 'Ngày chứng từ', type: 'date', width: 105 },
    { key: 'branchCode', header: 'Chi nhánh', type: 'code', width: 90 },
    { key: 'unit', header: 'Đơn vị tính', width: 100, title: 'ĐVT ghi trên chứng từ (dòng cộng: ĐVT nhỏ nhất)' },
    { key: 'qty', header: 'Số lượng', type: 'qty', width: 100, title: 'Số lượng theo ĐVT của chứng từ' },
    { key: 'qtyBase', header: 'Số lượng quy đổi', type: 'qty', width: 120, title: 'Số lượng × hệ số ĐVT → ĐVT nhỏ nhất; dòng cộng khớp số lượng ở bảng tổng hợp' },
    { key: 'value', header: 'Giá trị', type: 'money', width: 130, showZero: true, title: 'Bán: thành tiền chưa thuế của dòng; Mua: số lượng × đơn giá trên phiếu − chiết khấu dòng' },
  ];

  return (
    <>
      <PageHeader title={t('ketoan:novat.title')} code="THUE05" helpKey="bao-cao-khong-xuat-vat"
        subtitle={t('ketoan:novat.subtitle')} />
      <div className="card">
        <div className="filters">
          <BranchMultiSelect label={t('ketoan:org.branch')} value={f.branchCodes} onChange={(branchCodes) => setF((x) => ({ ...x, branchCodes }))} branches={branches} chiGom={user?.branches ?? null} />
          <div className="field"><label>{t('period.from')}</label><NgayInput className="input w-md" value={f.from} onChange={(e) => setF((x) => ({ ...x, from: e.target.value }))} /></div>
          <div className="field"><label>{t('period.to')}</label><NgayInput className="input w-md" value={f.to} onChange={(e) => setF((x) => ({ ...x, to: e.target.value }))} /></div>
          <div className="field"><label title={t('ketoan:novat.date_basis_tip')}>{t('ketoan:novat.date_basis')}</label>
            <select className="select input" value={f.dateBasis} onChange={(e) => setF((x) => ({ ...x, dateBasis: e.target.value as TieuChi }))}>
              {TIEU_CHI.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </div>
          <div className="field">
            {/* i18n: miễn — khoảng trắng giữ chỗ cho nhãn để nút thẳng hàng ô lọc, không phải chữ */}
            <label>&nbsp;</label>
            <button className="btn btn-primary" onClick={xem} disabled={!!loi} title={loi ? t('ketoan:novat.fix_dates', { error: loi }) : t('ketoan:novat.run_tip')}>{t('ketoan:novat.view')}</button>
          </div>
        </div>
        {loi && <ErrorBox error={loi} />}
        <div className="rp-tieu-de">
          <h2>{t('ketoan:novat.heading')}</h2>
          <i>{ky}</i>
        </div>
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading /> : rows.length === 0 ? <Empty text={q.data?.message ?? MSG_TRONG} /> : (
          <DataGrid storageKey="thue05-tong-hop-v1" rows={rows} rowKey={(r) => r.key} columns={columns} footerLabel={false}
            onRowClick={(r) => tich(r.key, !keys.includes(r.key))}
            exportName="hang-khong-xuat-vat" exportTitle={t('ketoan:novat.export_title', { period: ky })} />
        )}
      </div>
      {keys.length > 0 && (
        <div className="card">
          <div className="rp-tieu-de"><h3>{t('ketoan:novat.detail_heading', { n: keys.length })}</h3></div>
          <ErrorBox error={ct.error ? errorText(ct.error) : null} />
          {ct.isLoading ? <Loading /> : (
            <DataGrid storageKey="thue05-chi-tiet-v1" rows={detailRows} rowKey={(r) => r.key} rowKind={(r) => r.kind} groupLabel={(r) => r.label}
              columns={detailCols} footerLabel={false}
              exportName="hang-khong-xuat-vat-chi-tiet" exportTitle={t('ketoan:novat.detail_export_title', { period: ky })} />
          )}
        </div>
      )}
    </>
  );
}
