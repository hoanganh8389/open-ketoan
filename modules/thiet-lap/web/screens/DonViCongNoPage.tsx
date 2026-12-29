/**
 * TI16 — ĐƠN VỊ CÔNG NỢ NỘI BỘ: mỗi chi nhánh, cửa hàng, kho thuộc đơn vị nào khi ghi phải thu, phải trả nội bộ, từ ngày nào.
 * Hệ thống điền đề xuất, người dùng chỉ sửa dòng sai. Màn KHÔNG bật cách ghi mới: việc đó ở HT13, sau khi kế toán trưởng xác nhận.
 */
import { useMemo, useState } from 'react';
import { DataGrid, Empty, ErrorBox, Field, KpiCards, Loading, Modal, NgayInput, PageHeader, errorText, useApi, useMutation, useQuery, useQueryClient, useT, type GridColumn } from '@ketoan/ui-kit';
import { NGAY_BAT_DAU, datDong, dienDeXuat, hieuLuc, khacDeXuat, locDong, luaChon, type DonViCongNo, type DongDonVi, type Loc, type Nhap } from '../lib/don-vi-cong-no';

const API = '/api/v1/co-cau/internal-units';
const KHONG_THUOC = '-';   // không trùng được với mã đơn vị đang chọn: giá trị của <option>, đổi ra null trước khi gửi
const ngayVN = (s: string) => s.split('-').reverse().join('/');
// [2026-12-27 12:15 PM Johnny Chu - Chu Hoàng Anh] BL-15 lát 2 — mở thẳng từ hồ sơ đơn vị DM16: ?loc=chua-khai&date=YYYY-MM-DD (FR27)
const LOC_HOP_LE: readonly Loc[] = ['tat-ca', 'chua-khai', 'khac-de-xuat', 'phat-hien', 'dang-sua'];
const thamSo = (k: string) => (typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get(k));

export function DonViCongNoPage() {
  const api = useApi();
  const { t } = useT();
  const qc = useQueryClient();
  const [date, setDate] = useState(() => { const d = thamSo('date'); return d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : NGAY_BAT_DAU; });
  const [nhap, setNhap] = useState<Nhap>({});
  const [loc, setLoc] = useState<Loc>(() => { const l = thamSo('loc') as Loc | null; return l && LOC_HOP_LE.includes(l) ? l : 'tat-ca'; });
  const [hoi, setHoi] = useState(false);
  const [lyDo, setLyDo] = useState('');
  const [xong, setXong] = useState('');
  const q = useQuery({ queryKey: ['thiet-lap', 'don-vi-cong-no', date], enabled: /^\d{4}-\d{2}-\d{2}$/.test(date), queryFn: () => api.get<DonViCongNo>(API, { date }) });
  const rows = useMemo(() => q.data?.rows ?? [], [q.data]);
  const hl = useMemo(() => hieuLuc(rows, nhap), [rows, nhap]);
  const ten = useMemo(() => new Map(rows.map((r) => [r.code, r.name])), [rows]);
  const dem = (l: Loc) => locDong(rows, l, nhap, hl).length;
  const soSua = Object.keys(nhap).length;
  const luu = useMutation({
    mutationFn: () => api.put<{ saved: number }>(API, { validFrom: date, reason: lyDo.trim(), items: Object.entries(nhap).map(([branchCode, unitCode]) => ({ branchCode, unitCode })) }),
    onSuccess: (r) => { setXong(t('thiet-lap:dvcn.saved', { n: r.saved, date: ngayVN(date) })); setNhap({}); setHoi(false); setLyDo(''); setLoc('tat-ca'); void qc.invalidateQueries({ queryKey: ['thiet-lap', 'don-vi-cong-no'] }); },
  });
  const doi = (r: DongDonVi, v: string) => { setXong(''); setNhap((n) => datDong(n, r, v === KHONG_THUOC ? null : v)); };
  const nhan = (v: string | null | undefined) => (v === undefined ? t('thiet-lap:dvcn.none') : v === null ? t('thiet-lap:dvcn.excluded') : `${v} · ${ten.get(v) ?? ''}`);

  const cot: GridColumn<DongDonVi>[] = [
    { key: 'code', header: t('thiet-lap:dvcn.col.code'), type: 'code', width: 100, bold: true },
    { key: 'name', header: t('thiet-lap:dvcn.col.name'), width: 210 },
    { key: 'levelLabel', header: t('thiet-lap:dvcn.col.level'), width: 90 },
    { key: 'parentCode', header: t('thiet-lap:dvcn.col.parent'), type: 'code', width: 90 },
    { key: 'chon', header: t('thiet-lap:dvcn.col.unit'), width: 250, value: (r) => nhan(hl.get(r.code)), title: t('thiet-lap:dvcn.col.unit_title'),
      render: (r) => {
        const v = hl.get(r.code);
        return (
          <select aria-label={t('thiet-lap:dvcn.col.unit_of', { code: r.code })} value={v === undefined ? '' : v ?? KHONG_THUOC} onChange={(e) => e.target.value && doi(r, e.target.value)} style={{ width: '100%', fontWeight: r.code in nhap ? 700 : undefined }}>
            {v === undefined && <option value="">{t('thiet-lap:dvcn.none')}</option>}
            {luaChon(r, hl).map((c) => <option key={c} value={c}>{nhan(c)}</option>)}
            <option value={KHONG_THUOC}>{t('thiet-lap:dvcn.excluded')}</option>
          </select>
        );
      } },
    { key: 'cach', header: t('thiet-lap:dvcn.col.basis'), width: 130, value: (r) => (r.code in nhap ? t('thiet-lap:dvcn.basis.editing') : r.basis === 'direct' || r.basis === 'unmapped' ? t('thiet-lap:dvcn.basis.own') : hl.get(r.code) === undefined ? t('thiet-lap:dvcn.none') : t('thiet-lap:dvcn.basis.inherited')) },
    { key: 'deXuat', header: t('thiet-lap:dvcn.col.suggested'), width: 110, type: 'code', value: (r) => r.suggestedUnitCode ?? '', render: (r) => <span className={khacDeXuat(r, hl.get(r.code)) ? 'badge badge-warn' : ''}>{r.suggestedUnitCode ?? '—'}</span> },
    { key: 'lyDo', header: t('thiet-lap:dvcn.col.reason'), width: 290, value: (r) => t(`thiet-lap:dvcn.reason.${r.suggestedReason}`) },
    { key: 'taxId', header: t('thiet-lap:dvcn.col.tax_id'), type: 'code', width: 130 },
    { key: 'warehouses', header: t('thiet-lap:dvcn.col.warehouses'), width: 200, value: (r) => r.warehouses.join(', '), title: t('thiet-lap:dvcn.col.warehouses_title') },
    { key: 'findings', header: t('thiet-lap:dvcn.col.findings'), width: 220, value: (r) => r.findings.filter((f) => f !== 'not-declared').map((f) => t(`thiet-lap:dvcn.finding.${f}`)).join('; ') },
    { key: 'versions', header: t('thiet-lap:dvcn.col.versions'), width: 260, value: (r) => r.versions.map((x) => `${ngayVN(x.validFrom)}: ${x.unitCode ?? t('thiet-lap:dvcn.excluded')}`).join('; ') },
  ];
  const ds = locDong(rows, loc, nhap, hl);

  return (
    <>
      <PageHeader title={t('thiet-lap:menu.cong_no')} code="TI16" helpKey="don-vi-cong-no-noi-bo"
        subtitle={t('thiet-lap:dvcn.subtitle')}
        actions={<>
          <button type="button" className="btn" disabled={!rows.length} onClick={() => { setXong(''); setNhap((n) => dienDeXuat(rows, n)); setLoc('dang-sua'); }}>{t('thiet-lap:dvcn.fill')}</button>
          <button type="button" className="btn" disabled={!soSua} onClick={() => { setNhap({}); setLoc('tat-ca'); }}>{t('thiet-lap:dvcn.discard')}</button>
          <button type="button" className="btn btn-primary" disabled={!soSua} onClick={() => { luu.reset(); setHoi(true); }}>{soSua ? t('thiet-lap:dvcn.save_n', { n: soSua }) : t('thiet-lap:dvcn.save')}</button>
        </>} />
      <div className="card" style={{ padding: 12, marginBottom: 8 }}>
        <Field label={t('thiet-lap:dvcn.date')} hint={soSua ? t('thiet-lap:dvcn.date_hint') : undefined}>
          <NgayInput value={date} disabled={!!soSua} onChange={(e) => { setXong(''); setDate(e.target.value); }} />
        </Field>
        <p className="muted">
          {q.data?.policy === 'mapping'
            ? t('thiet-lap:dvcn.policy_on')
            : t('thiet-lap:dvcn.policy_off')}
        </p>
        {!!q.data?.unresolvedMethods.length && (
          <p role="status"><span className="badge badge-warn">{t('thiet-lap:dvcn.methods_n', { n: q.data.unresolvedMethods.length })}</span>{' '}
            {t('thiet-lap:dvcn.methods_text', { list: q.data.unresolvedMethods.map((m) => `${m.code} (${m.partnerCode})`).join(', ') })}</p>
        )}
        {xong && <p role="status"><span className="badge badge-ok">{xong}</span></p>}
      </div>
      <KpiCards items={[
        { key: 'tat-ca', label: t('thiet-lap:dvcn.kpi.all'), value: rows.length, onClick: () => setLoc('tat-ca') },
        { key: 'chua-khai', label: t('thiet-lap:dvcn.kpi.undeclared'), value: q.data ? dem('chua-khai') : undefined, tone: !q.data ? undefined : dem('chua-khai') ? 'warn' : 'ok', onClick: () => setLoc('chua-khai') },
        { key: 'khac', label: t('thiet-lap:dvcn.kpi.differs'), value: q.data ? dem('khac-de-xuat') : undefined, tone: 'info', onClick: () => setLoc('khac-de-xuat') },
        { key: 'phat-hien', label: t('thiet-lap:dvcn.kpi.findings'), value: q.data ? dem('phat-hien') : undefined, tone: !q.data ? undefined : dem('phat-hien') ? 'bad' : 'ok', onClick: () => setLoc('phat-hien') },
      ]} />
      <div className="card">
        <ErrorBox error={q.error ? errorText(q.error) : null} />
        {q.isLoading ? <Loading /> : q.error ? null : !ds.length ? <Empty text={rows.length ? t('thiet-lap:dvcn.empty_filter') : t('thiet-lap:dvcn.empty')} /> : (
          <DataGrid storageKey="thiet-lap.don-vi-cong-no" rows={ds} rowKey={(r) => r.code} columns={cot} footerLabel={false}
            exportName={`don-vi-cong-no-${date}`} exportTitle={t('thiet-lap:dvcn.export_title')} />
        )}
      </div>
      {hoi && (
        <Modal title={t('thiet-lap:dvcn.dlg.title')} onClose={() => !luu.isPending && setHoi(false)}
          footer={<>
            <button type="button" className="btn" disabled={luu.isPending} onClick={() => setHoi(false)}>{t('thiet-lap:dvcn.dlg.back')}</button>
            <button type="button" className="btn btn-primary" disabled={luu.isPending || lyDo.trim().length < 5} onClick={() => luu.mutate()}>{luu.isPending ? t('thiet-lap:dvcn.dlg.saving') : t('thiet-lap:dvcn.save')}</button>
          </>}>
          <p>{t('thiet-lap:dvcn.dlg.text', { n: soSua, date: ngayVN(date) })}</p>
          <Field label={t('thiet-lap:dvcn.dlg.reason')} hint={t('thiet-lap:dvcn.dlg.reason_hint')}><input value={lyDo} maxLength={500} autoFocus onChange={(e) => setLyDo(e.target.value)} /></Field>
          <ErrorBox error={luu.error ? errorText(luu.error) : null} />
        </Modal>
      )}
    </>
  );
}
