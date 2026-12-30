/**
 * TC02 — TRUNG TÂM KIỂM SOÁT NỘI BỘ. Hai việc kế toán phải theo tới cuối, mỗi việc một thẻ, KHÔNG cộng chung:
 *   A  hàng chuyển kho còn chờ nhận (số như HH01)
 *   B  công nợ nội bộ giữa các đơn vị: từng chiều (phải thu / phải trả) hai sổ có khớp không, chứng từ nào lệch, còn mở bao nhiêu
 *      [2026-12-20 09:15 PM Nguyễn Văn Thủy] BL-02 — số thuần bằng 0 không còn hiện là khớp; bấm cặp mở chi tiết hai chiều theo chứng từ
 * Chỉ đọc. Bấm dòng A mở hộp xem chứng từ ngay trên màn (bộ lọc giữ nguyên). Quyền: reports:read như hai API nó gọi.
 * [2026-12-21 10:30 PM kiennt] BL-14 — phần trên là trung tâm kiểm soát chuỗi (M01, TrungTamKiemSoat.tsx): tám chỉ số, năm số phải hành động,
 *   cây đơn vị. Bộ lọc (kỳ, chi nhánh, đơn vị thu hẹp, chỉ số đang mở, trang, thẻ, lọc A / B) nằm trên địa chỉ để Quay lại giữ nguyên (đóng góp)
 */
// [2026-12-29 10:31 PM Nguyễn Văn Thủy] O-NGAY — ô gốc ngày / giờ → NgayInput / NgayGioInput theo rào o-ngay-goc (đóng góp)
import { useMemo, useState } from 'react';
import { MAC_DINH, docThamSo, locCap, locHang, viThamSo, type ThamSo } from '../lib/trung-tam-kiem-soat';
import { TrungTamKiemSoat } from './TrungTamKiemSoat';
import { BranchCheckList, BranchPicker, ChungTuKeToan, DataGrid, Empty, ErrorBox, Field, FilterLayout, KpiCards, Loading, Modal, PageHeader, PeriodField, TheDanhSach, errorText, useApi, useCan, useMutation, useQuery, useQueryClient, type GridColumn, NgayInput } from '@ketoan/ui-kit';
import { CAN_CU, soNgayCho, tenDong, trangThaiCap, xepCap, xepCho, type CapDonVi, type ChiTietCap, type DoiSoatCap, type DongCho, type DongChungTu, type HangCho } from '../lib/kiem-soat-noi-bo';

type The = 'hang' | 'cap' | 'von';
const ngay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Kỳ mặc định: tháng hiện tại (chỉ số chi phí theo kỳ). */
const macDinh = (): ThamSo => { const n = new Date(); return { ...MAC_DINH, from: ngay(new Date(n.getFullYear(), n.getMonth(), 1)), to: ngay(n) }; };
/** Hàng chờ có thể xuất từ lâu: thẻ A nhìn lại ít nhất 12 tháng tính tới cuối kỳ. */
const tuHangCho = (from: string, to: string) => { const lui = `${Number(to.slice(0, 4)) - 1}${to.slice(4, 8)}01`; return from < lui ? from : lui; };

export function KiemSoatNoiBoPage() {
  const api = useApi();
  // Bộ lọc đọc từ địa chỉ và ghi lại mỗi lần đổi (replaceState): mở màn khác rồi Quay lại vẫn đúng kỳ, phạm vi, chỉ số, trang.
  const [f, setF] = useState<ThamSo>(() => docThamSo(window.location.search, macDinh()));
  const ghi = (n: ThamSo) => { const s = viThamSo(n); window.history.replaceState(window.history.state, '', `${window.location.pathname}${s ? `?${s}` : ''}`); return n; };
  const set = (p: Partial<ThamSo>) => setF((x) => ghi({ ...x, ...p }));
  const the = f.the;
  const setThe = (t: The) => set({ the: t });
  const [mo, setMo] = useState<string | null>(null);
  const [cap, setCap] = useState<CapDonVi | null>(null);
  const loc = { from: tuHangCho(f.from, f.to), to: f.to, branchCodes: f.branchCodes };
  const qa = useQuery({ queryKey: ['tra-cuu', 'ksnb', 'hang', loc], queryFn: () => api.get<HangCho>('/api/v1/reports/stock-transfers', { ...loc, status: 'pending' }) });
  // Đối soát cặp cộng cả sổ nội bộ tới ngày xem, nặng ở đơn vị nhiều cửa hàng: giữ 5 phút; số "cặp lệch" ở phần trên cũng đọc từ đây.
  const qb = useQuery({ queryKey: ['tra-cuu', 'ksnb', 'cap', f.to], staleTime: 300_000, queryFn: () => api.get<DoiSoatCap>('/api/v1/reports/internal-pairs', { to: f.to }) });
  // [2026-12-24 05:40 AM Nguyễn Văn Thủy] BL-10 — thẻ C: vốn cấp, giá vốn hàng chuyển, chi phí kỳ, nghĩa vụ nội bộ trong kỳ; chỉ tải khi mở thẻ (đóng góp)
  const can = useCan();
  const xemVon = can('ke-toan:internal-capital-read');
  const qv = useQuery({ queryKey: ['tra-cuu', 'ksnb', 'von', f.from, f.to], enabled: the === 'von' && xemVon && !!f.from,
    queryFn: () => api.get<BonCot>('/api/v1/ke-toan/von-noi-bo', { from: f.from, to: f.to }) });
  const a = qa.data, b = qb.data;
  const dongA = useMemo(() => locHang(xepCho(a?.rows ?? []), f), [a, f]);
  const dongB = useMemo(() => locCap(xepCap(b?.rows ?? []), f), [b, f]);

  const cotA: GridColumn<DongCho>[] = [
    { key: 'outDate', header: 'Ngày xuất', type: 'date', width: 95 },
    { key: 'cho', header: 'Đã chờ (ngày)', type: 'number', width: 95, value: (r) => soNgayCho(r.outDate, f.to) },
    { key: 'docNo', header: 'Số chứng từ', type: 'code', width: 130, bold: true },
    { key: 'fromBranch', header: 'Nơi giao', type: 'code', width: 90 },
    { key: 'toBranch', header: 'Nơi nhận', type: 'code', width: 90 },
    { key: 'pendingQty', header: 'SL còn chờ', type: 'qty', sum: true, width: 85, bold: true },
    { key: 'pendingValue', header: 'Giá trị đang chờ', type: 'money', sum: true, width: 120, title: 'Để trống khi tháng chưa tính giá vốn' },
    { key: 'sku', header: 'Mã hàng', type: 'code', width: 110 },
    { key: 'name', header: 'Tên hàng', width: 230 },
    { key: 'unit', header: 'ĐVT', width: 60 },
    { key: 'outQty', header: 'SL xuất', type: 'qty', sum: true, width: 85 },
    { key: 'inQty', header: 'SL đã nhận', type: 'qty', sum: true, width: 85 },
  ];
  const cotB: GridColumn<CapDonVi>[] = [
    { key: 'status', header: 'Tình trạng', width: 170, value: (r) => trangThaiCap(r.status).text, render: (r) => <span className={`badge ${trangThaiCap(r.status).badge}`}>{trangThaiCap(r.status).text}</span> },
    { key: 'unitName', header: 'Đơn vị', width: 200, value: (r) => `${r.unitCode} · ${r.unitName}` },
    { key: 'counterUnitName', header: 'Đơn vị đối ứng', width: 200, value: (r) => `${r.counterUnitCode} · ${r.counterUnitName}` },
    { key: 'receivable', header: 'Đơn vị còn phải thu', type: 'money', width: 130, title: 'Sổ của đơn vị: còn phải thu đơn vị đối ứng' },
    { key: 'counterPayable', header: 'Đối ứng còn phải trả', type: 'money', width: 130, title: 'Sổ của đơn vị đối ứng: còn phải trả đơn vị; khớp thì bằng cột trước' },
    { key: 'payable', header: 'Đơn vị còn phải trả', type: 'money', width: 130, title: 'Sổ của đơn vị: còn phải trả đơn vị đối ứng' },
    { key: 'counterReceivable', header: 'Đối ứng còn phải thu', type: 'money', width: 130, title: 'Sổ của đơn vị đối ứng: còn phải thu đơn vị; khớp thì bằng cột trước' },
    { key: 'exceptionCount', header: 'Chứng từ lệch', type: 'number', width: 95, bold: true, title: 'Số chứng từ mà hai sổ ghi khác nhau, kể cả khi lệch ngược chiều bù nhau' },
    { key: 'mismatchAmount', header: 'Số tiền lệch', type: 'money', width: 120, bold: true, title: 'Cộng chênh từng chứng từ, không bù trừ lệch ngược chiều' },
  ];
  const cotCt: GridColumn<DongChungTu>[] = [
    { key: 'linkKey', header: 'Chứng từ', type: 'code', width: 200, bold: true, value: (r) => tenDong(r.linkKey) },
    { key: 'date', header: 'Ngày', type: 'date', width: 95 },
    { key: 'own', header: 'Bên thu ghi', type: 'money', sum: true, width: 125 },
    { key: 'counter', header: 'Bên trả ghi', type: 'money', sum: true, width: 125 },
    { key: 'diff', header: 'Chênh', type: 'money', sum: true, width: 110, bold: true },
    { key: 'remaining', header: 'Còn phải thu', type: 'money', sum: true, width: 125, bold: true, title: 'Phần đã tất toán trừ dần vào chứng từ cũ nhất' },
    { key: 'ageDays', header: 'Tuổi nợ (ngày)', type: 'number', width: 95 },
  ];

  return (
    <>
      <PageHeader title="Trung tâm kiểm soát nội bộ" code="TC02" helpKey="kiem-soat-noi-bo"
        subtitle="Tiền, hàng, vốn, chi phí, công nợ của chuỗi đọc từ sổ theo phạm vi và kỳ; số chưa đủ dữ liệu, sai ở đâu. Dưới: hàng chuyển kho còn chờ nhận và công nợ giữa các đơn vị — hai số khác bản chất nên không cộng với nhau." />
      <FilterLayout boThamSo={{ value: f, onApply: (v: ThamSo) => setF(ghi({ ...MAC_DINH, ...v })) }}
        filters={<>
          <PeriodField from={f.from} to={f.to} onChange={(from, to) => set({ from, to })} />
          <BranchCheckList value={f.branchCodes} onChange={(branchCodes) => set({ branchCodes, unit: '', page: '1' })} />
        </>}>
        <TrungTamKiemSoat f={f} dat={set} hang={a} cap={b} onMoChungTu={setMo} />
        <KpiCards items={[
          { key: 'a-dong', label: 'A · Dòng hàng còn chờ nhận', value: a?.totals.pendingLines, tone: !a ? undefined : a.totals.pendingLines ? 'warn' : 'ok', onClick: () => setThe('hang') },
          { key: 'a-tien', label: 'A · Giá trị đang chờ', value: a?.totals.pendingValue, onClick: () => setThe('hang') },
          { key: 'b-lech', label: b ? 'B · Cặp đơn vị chưa khớp' : 'B · Cặp chưa khớp (bấm để tải)', value: b?.totals.mismatched, tone: !b ? undefined : b.totals.mismatched ? 'bad' : 'ok', onClick: () => setThe('cap') },
          { key: 'b-mo', label: b ? 'B · Cặp khớp, còn mở' : 'B · Cặp khớp, còn mở (bấm để tải)', value: b?.totals.open, tone: 'info', onClick: () => setThe('cap') },
          ...(b?.totals.unresolved ? [{ key: 'b-chua', label: 'B · Chưa khai đơn vị công nợ', value: b.totals.unresolved, tone: 'warn' as const, onClick: () => setThe('cap') }] : []),
        ]} />
        <div className="card">
          <TheDanhSach<The> chon={the} onChon={setThe} ds={[['hang', `A · Hàng còn chờ nhận${a ? ` (${a.rows.length})` : ''}`], ['cap', `B · Công nợ nội bộ${b ? ` (${b.rows.length})` : ''}`], ...(xemVon ? [['von', 'C · Vốn, chi phí nội bộ'] as [The, string]] : [])]} />
          {/* [2026-12-21 10:30 PM kiennt] BL-14 — lọc đích của "số phải hành động": dòng chưa có giá vốn (A), cặp lệch thật (B) (đóng góp) */}
          {the === 'von' ? <TheVon q={qv} /> : <>
          <label className="muted" style={{ display: 'inline-flex', gap: 6, alignItems: 'center', margin: '6px 0' }}>
            {the === 'hang'
              ? <><input type="checkbox" checked={!!f.chuaGia} onChange={(e) => set({ chuaGia: e.target.checked ? '1' : '' })} /> Chỉ dòng chưa có giá vốn</>
              : <><input type="checkbox" checked={!!f.chiLech} onChange={(e) => set({ chiLech: e.target.checked ? '1' : '' })} /> Chỉ cặp lệch hai bên</>}
          </label>
          {the === 'hang' ? (
            <>
              <ErrorBox error={qa.error ? errorText(qa.error) : null} />
              {qa.isLoading ? <Loading /> : qa.error ? null : !dongA.length ? <Empty text="Mọi phiếu chuyển kho trong khoảng này đã nhận đủ" /> : (
                <DataGrid storageKey="tra-cuu.ksnb-hang" rows={dongA} rowKey={(r) => `${r.eventId}-${r.sku}`} columns={cotA} onRowClick={(r) => setMo(r.docKey)}
                  exportName={`hang-cho-nhan-${f.to}`} exportTitle="HÀNG CHUYỂN KHO CÒN CHỜ NHẬN" footerLabel="Cộng"
                  note={<span>{a?.totals.pendingUnvalued ? `${a.totals.pendingUnvalued} dòng chưa có giá vốn, chưa cộng vào giá trị. ` : ''}Bấm dòng để xem chứng từ và bút toán. Xem đủ cả phiếu đã nhận: <a href="/bao-cao/chuyen-kho" target="_blank" rel="noreferrer">Bảng kê chuyển kho (HH01)</a>.</span>} />
              )}
            </>
          ) : (
            <>
              <ErrorBox error={qb.error ? errorText(qb.error) : null} />
              {qb.isLoading ? <Loading /> : qb.error ? null : !dongB.length ? <Empty text="Chưa có công nợ nội bộ giữa hai đơn vị khác nhau" /> : (
                <DataGrid storageKey="tra-cuu.ksnb-cap" rows={dongB} rowKey={(r) => `${r.unitCode}|${r.counterUnitCode}`} columns={cotB} footerLabel={false} onRowClick={setCap}
                  exportName={`cong-no-noi-bo-${f.to}`} exportTitle="ĐỐI SOÁT CÔNG NỢ NỘI BỘ TỪNG CHIỀU"
                  note={<span>Số còn mở tới hết ngày {f.to.split('-').reverse().join('/')}, mọi chi nhánh, theo {CAN_CU[b?.basis ?? 'cost_group']}. Mỗi chiều so riêng, không lấy phải thu trừ phải trả. Bấm dòng để xem từng chứng từ.</span>} />
              )}
            </>
          )}
          </>}
        </div>
      </FilterLayout>
      {mo && <ChungTuKeToan docKey={mo} onClose={() => setMo(null)} />}
      {cap && <ChiTiet cap={cap} to={f.to} cot={cotCt} onClose={() => setCap(null)} />}
    </>
  );
}

// [2026-12-24 05:40 AM Nguyễn Văn Thủy] BL-10 — bốn bản chất, bốn cột: cấp vốn, chuyển hàng không vào chi phí; trả nợ chỉ ở nghĩa vụ; phân bổ nội bộ bị loại (đóng góp)
interface BonCot {
  from: string; to: string; capital: number; goods: number;
  expense: { recorded: number; eliminated: number; external: number };
  obligation: { settled: number; offset: number; open: number };
  docs: { column: 'capital' | 'goods' | 'expense' | 'obligation'; docNo: string; docType: string; branchCode: string; amount: number }[];
}
const COT_VON: Record<BonCot['docs'][number]['column'], string> = { capital: 'Vốn cấp', goods: 'Giá vốn hàng chuyển', expense: 'Chi phí kỳ', obligation: 'Nghĩa vụ' };
function TheVon({ q }: { q: { data?: BonCot; error: unknown; isLoading: boolean } }) {
  const d = q.data;
  const tien = (n: number) => n.toLocaleString('vi-VN');
  if (q.error) return <ErrorBox error={errorText(q.error)} />;
  if (q.isLoading || !d) return <Loading />;
  return (
    <>
      <KpiCards items={[
        { key: 'von', label: 'Vốn cấp', value: d.capital, tone: 'info' },
        { key: 'hang', label: 'Giá vốn hàng chuyển', value: d.goods, tone: 'info' },
        { key: 'cp', label: 'Chi phí kỳ (bên ngoài)', value: d.expense.external },
        { key: 'nv', label: 'Nghĩa vụ còn mở', value: d.obligation.open, tone: d.obligation.open ? 'warn' : 'ok' },
      ]} />
      <p className="muted" style={{ margin: '6px 0' }}>
        Chi phí: các đơn vị ghi {tien(d.expense.recorded)}, loại phân bổ nội bộ {tien(d.expense.eliminated)}, còn {tien(d.expense.external)}.
        {' '}Nghĩa vụ: đã trả {tien(d.obligation.settled)}, bù trừ có biên bản {tien(d.obligation.offset)}. Vốn cấp và hàng chuyển không phải chi phí.
      </p>
      {d.docs.length ? <DataGrid storageKey="tra-cuu.ksnb-von" rows={d.docs} rowKey={(r) => `${r.column}-${r.docNo}-${r.branchCode}`} footerLabel="Cộng"
        exportName={`von-noi-bo-${d.from}-${d.to}`} exportTitle="VỐN, GIÁ VỐN, NGHĨA VỤ NỘI BỘ"
        columns={[
          { key: 'column', header: 'Bản chất', width: 150, value: (r) => COT_VON[r.column] },
          { key: 'docNo', header: 'Chứng từ', type: 'code', width: 160, bold: true },
          { key: 'branchCode', header: 'Chi nhánh ghi', type: 'code', width: 110 },
          { key: 'amount', header: 'Số tiền', type: 'money', sum: true, width: 130 },
        ]} /> : <Empty text="Kỳ này không có cấp vốn, chuyển hàng hay trả nợ giữa hai đơn vị" />}
    </>
  );
}

// [2026-12-24 05:40 AM Nguyễn Văn Thủy] L3-01 — bù trừ hai chiều chỉ khi có số biên bản; mỗi bên một phiếu kế toán (đóng góp)
function BuTru({ onDone }: { onDone: () => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const homNay = ngay(new Date());
  const [v, setV] = useState({ branchCode: '', counterBranchCode: '', amount: '', docDate: homNay, minutesNo: '' });
  const m = useMutation({
    mutationFn: () => api.post<{ vouchers: { docNo: string }[] }>('/api/v1/ke-toan/cong-no-noi-bo/bu-tru', { ...v, amount: Number(v.amount) }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['tra-cuu', 'ksnb'] }); onDone(); },
  });
  return (
    <div className="card" style={{ padding: 8, marginTop: 8 }}>
      <h4 style={{ margin: '0 0 6px' }}>Bù trừ hai chiều theo biên bản</h4>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 8 }}>
        <Field label="Chi nhánh"><BranchPicker value={v.branchCode} onChange={(x) => setV({ ...v, branchCode: x })} /></Field>
        <Field label="Chi nhánh bên kia"><BranchPicker value={v.counterBranchCode} onChange={(x) => setV({ ...v, counterBranchCode: x })} /></Field>
        <Field label="Số tiền"><input className="input num" inputMode="numeric" value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value.replace(/[^\d]/g, '') })} /></Field>
        <Field label="Ngày"><NgayInput className="input" value={v.docDate} onChange={(e) => setV({ ...v, docDate: e.target.value })} /></Field>
        <Field label="Số biên bản (bắt buộc)"><input className="input" value={v.minutesNo} onChange={(e) => setV({ ...v, minutesNo: e.target.value })} /></Field>
      </div>
      <ErrorBox error={m.error ? errorText(m.error) : null} />
      <button className="btn btn-primary btn-sm" style={{ marginTop: 6 }} disabled={m.isPending || !v.minutesNo.trim() || !v.amount}
        onClick={() => window.confirm(`Bù trừ ${Number(v.amount).toLocaleString('vi-VN')} giữa ${v.branchCode} và ${v.counterBranchCode} theo biên bản ${v.minutesNo}? Mỗi bên ghi một phiếu kế toán.`) && m.mutate()}>Ghi bù trừ</button>
    </div>
  );
}

/** Chi tiết một cặp: hai chiều, mỗi chiều một bảng chứng từ; chứng từ lệch ở cuối. */
function ChiTiet({ cap, to, cot, onClose }: { cap: CapDonVi; to: string; cot: GridColumn<DongChungTu>[]; onClose: () => void }) {
  const api = useApi();
  const q = useQuery({ queryKey: ['tra-cuu', 'ksnb', 'cap-ct', to, cap.unitCode, cap.counterUnitCode],
    queryFn: () => api.get<ChiTietCap>('/api/v1/reports/internal-pairs/detail', { to, unit: cap.unitCode, counter: cap.counterUnitCode }) });
  const ten = (c: string) => (c === cap.unitCode ? cap.unitName || c : cap.counterUnitName || c);
  const tien = (n: number) => n.toLocaleString('vi-VN');
  const buTru = useCan()('ke-toan:internal-offset-create');
  return (
    <Modal wide title={`${cap.unitCode} ⇄ ${cap.counterUnitCode} · ${trangThaiCap(cap.status).text}`} onClose={onClose}>
      <ErrorBox error={q.error ? errorText(q.error) : null} />
      {q.isLoading ? <Loading /> : q.data?.directions.map((d) => (
        <div key={`${d.creditor}>${d.debtor}`} style={{ marginBottom: 16 }}>
          <h4 style={{ margin: '8px 0' }}>{ten(d.creditor)} phải thu {ten(d.debtor)}</h4>
          <p className="muted" style={{ margin: '0 0 6px' }}>
            Sổ bên thu còn {tien(d.remaining)} (phát sinh {tien(d.gross)}, đã tất toán {tien(d.settled)}) · sổ bên trả còn {tien(d.counterRemaining)}
            {d.diff ? <> · <b>chênh {tien(d.diff)}</b></> : null}
          </p>
          {d.docs.length ? <DataGrid storageKey="tra-cuu.ksnb-cap-ct" rows={d.docs} rowKey={(r) => r.linkKey} columns={cot} footerLabel="Cộng"
            exportName={`cong-no-noi-bo-${d.creditor}-${d.debtor}-${to}`} exportTitle={`${ten(d.creditor)} PHẢI THU ${ten(d.debtor)}`} /> : <Empty text="Chiều này không có số" />}
        </div>
      ))}
      {q.data?.exceptions.length ? <p><b>{q.data.exceptions.length} chứng từ lệch:</b> {q.data.exceptions.map((x) => `${tenDong(x.linkKey)} (${tien(x.diff)})`).join(', ')}</p> : null}
      {buTru && <BuTru onDone={onClose} />}
    </Modal>
  );
}
