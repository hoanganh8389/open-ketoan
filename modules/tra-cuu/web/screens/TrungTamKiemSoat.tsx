// [2026-12-21 10:30 PM kiennt] BL-14 — trung tâm kiểm soát chuỗi (M01) ở đầu TC02: dải độ đủ dữ liệu, tám chỉ số bấm tới chứng từ, năm số phải hành động, cây đơn vị (FR21–FR24) (đóng góp)
/**
 * Phần trên của TC02. Mọi số đọc từ sổ (GET /api/v1/reports/chain-control); bấm một chỉ số mở danh sách chứng từ cộng đúng bằng chỉ số,
 * bấm một số phải hành động mở thẻ dưới / màn đích với cùng bộ lọc, bấm một dòng cây thu hẹp phạm vi. Bộ lọc nằm trên địa chỉ (cha giữ).
 * Nguồn chưa có hoặc thiếu quyền thì nói rõ, không hiện 0 (giá trị hàng cần quyền xem giá vốn; hồ sơ ngoại lệ chờ BL-05).
 */
import { useState } from 'react';
import { DataGrid, Empty, ErrorBox, KpiCards, Loading, errorText, useApi, useQuery, type GridColumn } from '@ketoan/ui-kit';
import type { DoiSoatCap, HangCho } from '../lib/kiem-soat-noi-bo';
import { cayHien, daiDoDu, duLieuToi, ngayDoDu, soHanhDong, type CtKpi, type DoDuNgay, type DongCtKpi, type KiemSoatChuoi, type SoDonVi, type ThamSo } from '../lib/trung-tam-kiem-soat';

const homNayVn = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const maLoi = (e: unknown) => (e as { status?: number } | null)?.status;
const tien = (n: number | null | undefined) => (n === null || n === undefined ? '' : n.toLocaleString('vi-VN'));
const TRANG = 200;

export function TrungTamKiemSoat({ f, dat, hang, cap, onMoChungTu }: {
  f: ThamSo; dat: (p: Partial<ThamSo>) => void; hang: HangCho | undefined; cap: DoiSoatCap | undefined; onMoChungTu: (docKey: string) => void;
}) {
  const api = useApi();
  const q = { from: f.from, to: f.to, ...(f.branchCodes ? { branchCodes: f.branchCodes } : {}), ...(f.unit ? { unit: f.unit } : {}) };
  const qc = useQuery({ queryKey: ['tra-cuu', 'm01', q], queryFn: () => api.get<KiemSoatChuoi>('/api/v1/reports/chain-control', q) });
  const c = qc.data;
  // Độ đủ dữ liệu cửa hàng (BL-08) theo đúng các đơn vị đang xem; máy chủ không cài bán lẻ (404) thì bỏ ô này.
  const ngay = ngayDoDu(f.to, homNayVn());
  const maDangXem = f.unit && c ? c.units.map((u) => u.code).join(',') : f.branchCodes;
  const branches = maDangXem.length <= 3900 ? maDangXem : f.branchCodes;
  const qd = useQuery({ queryKey: ['tra-cuu', 'm01', 'do-du', ngay, branches], retry: false, staleTime: 120_000,
    queryFn: () => api.get<DoDuNgay>('/api/v1/m/pos/data-completeness', { date: ngay, ...(branches ? { branches } : {}) }) });
  const qk = useQuery({ queryKey: ['tra-cuu', 'm01', 'khong-ai-lam'], retry: false, staleTime: 120_000, queryFn: () => api.get<{ items: unknown[] }>('/api/v1/queue/unassigned') });
  const doDu = qd.data ?? (maLoi(qd.error) === 404 ? 'absent' : qd.error ? 'denied' : null);
  const so = soHanhDong({ doDu, hang: hang ?? null, cap: cap ?? null, khongAiLam: qk.data ?? (qk.error ? 'denied' : null) });
  const dai = daiDoDu(qd.data ?? null);

  return (
    <div style={{ marginBottom: 12 }}>
      {dai && <div className="alert alert-warn" role="status" data-testid="m01-do-du">{dai}</div>}
      <ErrorBox error={qc.error ? errorText(qc.error) : null} />
      {qc.isLoading ? <Loading /> : c && (
        <>
          <KpiCards items={c.kpis.map((k) => ({
            key: k.key, value: k.value,
            label: `${k.label} · TK ${k.accounts.join(', ')}${k.denied ? ' · không được cấp quyền xem giá vốn' : k.key === 'noiBo' ? ' · gộp từng chiều, bấm để xem thẻ B' : ''}`,
            tone: f.kpi === k.key ? 'info' : undefined,
            onClick: k.denied ? undefined : () => (k.key === 'noiBo' ? dat({ the: 'cap', kpi: '' }) : dat({ kpi: f.kpi === k.key ? '' : k.key, page: '1' })),
          }))} />
          {f.kpi && f.kpi !== 'noiBo' && <ChungTuCuaChiSo f={f} dat={dat} onMo={onMoChungTu} />}
        </>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8, margin: '8px 0' }}>
        {so.map((s) => {
          const di = () => { if (s.den) dat({ ...s.den, kpi: '' }); else if (s.href) window.location.assign(s.href); };
          return (
            <button key={s.key} type="button" className="card" style={{ textAlign: 'left', padding: 10 }} disabled={!s.den && !s.href} onClick={di} data-so={s.key}>
              <div className="muted">{s.label}</div>
              <b style={{ fontSize: 20, color: s.value ? 'var(--bad, #b42318)' : undefined }}>{s.value === null ? '—' : s.value}</b>
              <div className="muted" style={{ fontSize: 12 }}>{s.note}</div>
            </button>
          );
        })}
      </div>
      {c && <CayDonVi c={c} f={f} dat={dat} doDu={qd.data ?? null} />}
    </div>
  );
}

/** Danh sách chứng từ của chỉ số đang mở: dòng số dư đầu kỳ + từng chứng từ trong kỳ; cộng cả danh sách bằng đúng chỉ số. */
function ChungTuCuaChiSo({ f, dat, onMo }: { f: ThamSo; dat: (p: Partial<ThamSo>) => void; onMo: (docKey: string) => void }) {
  const api = useApi();
  const q = { kpi: f.kpi, from: f.from, to: f.to, page: f.page, pageSize: TRANG, ...(f.branchCodes ? { branchCodes: f.branchCodes } : {}), ...(f.unit ? { unit: f.unit } : {}) };
  const r = useQuery({ queryKey: ['tra-cuu', 'm01', 'ct', q], queryFn: () => api.get<CtKpi>('/api/v1/reports/chain-control/docs', q) });
  const d = r.data;
  const trang = Number(f.page);
  const soTrang = d && d.total > TRANG ? (d.total - (d.total % TRANG)) / TRANG + (d.total % TRANG ? 1 : 0) : 1; // số trang, không phải tiền
  const rows: DongCtKpi[] = d ? [
    ...(trang === 1 && d.opening ? [{ entryId: 'dau-ky', postingDate: f.from, docNo: 'Số dư đầu kỳ', docType: '', docKey: null, description: `Số dư tới hết ngày trước ${f.from.split('-').reverse().join('/')}`, branchCode: '', isReversal: false, amount: d.opening }] : []),
    ...d.rows,
  ] : [];
  const cot: GridColumn<DongCtKpi>[] = [
    { key: 'postingDate', header: 'Ngày ghi sổ', type: 'date', width: 95 },
    { key: 'docNo', header: 'Số chứng từ', type: 'code', width: 150, bold: true },
    { key: 'branchCode', header: 'Đơn vị', type: 'code', width: 90 },
    { key: 'description', header: 'Diễn giải', width: 300, value: (x) => `${x.isReversal ? '[Đảo] ' : ''}${x.description}` },
    { key: 'amount', header: 'Số tiền', type: 'money', width: 130, bold: true },
  ];
  return (
    <div className="card" style={{ padding: 8, margin: '8px 0' }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <b>{d?.label ?? 'Chứng từ'}{d ? `: ${d.total} chứng từ` : ''}</b>
        {d && <span className="muted">Đầu kỳ {tien(d.opening)} + phát sinh {tien(d.sum)} = {tien(d.value)}</span>}
        <span style={{ flex: 1 }} />
        {soTrang > 1 && <>
          <button type="button" className="btn btn-sm" disabled={trang <= 1} onClick={() => dat({ page: String(trang - 1) })}>Trang trước</button>
          <span>Trang {trang}/{soTrang}</span>
          <button type="button" className="btn btn-sm" disabled={trang >= soTrang} onClick={() => dat({ page: String(trang + 1) })}>Trang sau</button>
        </>}
        <button type="button" className="btn btn-sm" onClick={() => dat({ kpi: '', page: '1' })}>Đóng</button>
      </div>
      <ErrorBox error={r.error ? errorText(r.error) : null} />
      {r.isLoading ? <Loading /> : !rows.length ? <Empty text="Không có chứng từ trong kỳ" /> : (
        <DataGrid gon storageKey="tra-cuu.m01-ct" rows={rows} rowKey={(x) => x.entryId} columns={cot} footerLabel={false} maxHeight="40vh"
          onRowClick={(x) => x.docKey && onMo(x.docKey)} exportName={`chung-tu-${f.kpi}-${f.to}`} exportTitle={d?.label ?? ''} />
      )}
    </div>
  );
}

const SO: [keyof SoDonVi, string][] = [['tien', 'Tiền'], ['hang', 'Hàng tại kho'], ['diDuong', 'Hàng đi đường'], ['chiPhi', 'Chi phí'], ['noiBo', 'Nội bộ còn mở']];

/** Cây đơn vị: số cộng cả cấp con; bấm dòng thu hẹp phạm vi, bấm dấu +/− mở cấp con. */
function CayDonVi({ c, f, dat, doDu }: { c: KiemSoatChuoi; f: ThamSo; dat: (p: Partial<ThamSo>) => void; doDu: DoDuNgay | null }) {
  const [mo, setMo] = useState<Set<string>>(() => new Set(c.units.filter((u) => !u.parent).map((u) => u.code)));
  const rows = cayHien(c.units, mo);
  const doi = (code: string) => setMo((s) => { const n = new Set(s); if (n.has(code)) n.delete(code); else n.add(code); return n; });
  type Dong = (typeof rows)[number];
  const cot: GridColumn<Dong>[] = [
    { key: 'code', header: 'Đơn vị', width: 260, value: (r) => `${r.u.code} · ${r.u.name}`, render: (r) => (
      <span style={{ paddingLeft: r.depth * 16 }}>
        {r.coCon ? <button type="button" className="btn btn-sm" style={{ padding: '0 6px', marginRight: 4 }} onClick={(e) => { e.stopPropagation(); doi(r.u.code); }}>{mo.has(r.u.code) ? '−' : '+'}</button> : null}
        {r.u.name || r.u.code}
      </span>
    ) },
    { key: 'duLieu', header: 'Dữ liệu tới', width: 110, value: (r) => duLieuToi(r.u, c.units, doDu).text,
      render: (r) => { const x = duLieuToi(r.u, c.units, doDu); return x.warn ? <span className="badge badge-warn">{x.text}</span> : x.text; } },
    ...SO.map(([k, header]): GridColumn<Dong> => ({
      key: k, header, type: 'money', width: 125, value: (r) => r.u.total[k] ?? '',
      render: (r) => (r.u.total[k] === null ? <span className="muted">Không được cấp quyền</span> : tien(r.u.total[k])),
    })),
  ];
  return (
    <div className="card" style={{ padding: 8 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <b>Theo đơn vị</b>
        {f.unit && <><span className="badge badge-info">Đang thu hẹp: {f.unit}</span><button type="button" className="btn btn-sm" onClick={() => dat({ unit: '', page: '1' })}>Bỏ thu hẹp</button></>}
        <span style={{ flex: 1 }} />
        <span className="muted">Bấm dòng để thu hẹp phạm vi; bộ lọc nằm trên địa chỉ nên Quay lại giữ nguyên</span>
      </div>
      {!rows.length ? <Empty text="Không có đơn vị trong phạm vi" /> : (
        <DataGrid gon storageKey="tra-cuu.m01-cay" rows={rows} rowKey={(r) => r.u.code} columns={cot} footerLabel={false} maxHeight="50vh"
          onRowClick={(r) => r.u.code !== f.unit && dat({ unit: r.u.code, page: '1' })} exportName={`theo-don-vi-${f.to}`} exportTitle="TRUNG TÂM KIỂM SOÁT CHUỖI — THEO ĐƠN VỊ" />
      )}
      <p className="muted" style={{ margin: '6px 0 0', fontSize: 12 }}>
        Tiền, hàng tại kho, chi phí: cộng các cấp con và phần ghi tại chính đơn vị ra số của cấp cha. Hàng đi đường, công nợ nội bộ là số của cả nhánh, đọc theo sổ từng đơn vị.
      </p>
    </div>
  );
}
