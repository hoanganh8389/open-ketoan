/**
 * TC02 — TRUNG TÂM KIỂM SOÁT NỘI BỘ. Hai việc kế toán phải theo tới cuối, mỗi việc một thẻ, KHÔNG cộng chung:
 *   A  hàng chuyển kho còn chờ nhận (số như HH01)
 *   B  công nợ nội bộ giữa các đơn vị: từng chiều (phải thu / phải trả) hai sổ có khớp không, chứng từ nào lệch, còn mở bao nhiêu
 *      [2026-12-20 09:15 PM Nguyễn Văn Thủy] BL-02 — số thuần bằng 0 không còn hiện là khớp; bấm cặp mở chi tiết hai chiều theo chứng từ
 * Chỉ đọc. Bấm dòng A mở hộp xem chứng từ ngay trên màn (bộ lọc giữ nguyên). Quyền: reports:read như hai API nó gọi.
 * [2026-12-21 10:30 PM kiennt] BL-14 — phần trên là trung tâm kiểm soát chuỗi (M01, TrungTamKiemSoat.tsx): tám chỉ số, năm số phải hành động,
 *   cây đơn vị. Bộ lọc (kỳ, chi nhánh, đơn vị thu hẹp, chỉ số đang mở, trang, thẻ, lọc A / B) nằm trên địa chỉ để Quay lại giữ nguyên (đóng góp)
 */
import { useMemo, useState } from 'react';
import { MAC_DINH, docThamSo, locCap, locHang, viThamSo, type ThamSo } from '../lib/trung-tam-kiem-soat';
import { TrungTamKiemSoat } from './TrungTamKiemSoat';
import { BranchCheckList, ChungTuKeToan, DataGrid, Empty, ErrorBox, FilterLayout, KpiCards, Loading, Modal, PageHeader, PeriodField, TheDanhSach, errorText, useApi, useQuery, type GridColumn } from '@ketoan/ui-kit';
import { CAN_CU, soNgayCho, tenDong, trangThaiCap, xepCap, xepCho, type CapDonVi, type ChiTietCap, type DoiSoatCap, type DongCho, type DongChungTu, type HangCho } from '../lib/kiem-soat-noi-bo';

type The = 'hang' | 'cap';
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
          <TheDanhSach<The> chon={the} onChon={setThe} ds={[['hang', `A · Hàng còn chờ nhận${a ? ` (${a.rows.length})` : ''}`], ['cap', `B · Công nợ nội bộ${b ? ` (${b.rows.length})` : ''}`]]} />
          {/* [2026-12-21 10:30 PM kiennt] BL-14 — lọc đích của "số phải hành động": dòng chưa có giá vốn (A), cặp lệch thật (B) (đóng góp) */}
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
        </div>
      </FilterLayout>
      {mo && <ChungTuKeToan docKey={mo} onClose={() => setMo(null)} />}
      {cap && <ChiTiet cap={cap} to={f.to} cot={cotCt} onClose={() => setCap(null)} />}
    </>
  );
}

/** Chi tiết một cặp: hai chiều, mỗi chiều một bảng chứng từ; chứng từ lệch ở cuối. */
function ChiTiet({ cap, to, cot, onClose }: { cap: CapDonVi; to: string; cot: GridColumn<DongChungTu>[]; onClose: () => void }) {
  const api = useApi();
  const q = useQuery({ queryKey: ['tra-cuu', 'ksnb', 'cap-ct', to, cap.unitCode, cap.counterUnitCode],
    queryFn: () => api.get<ChiTietCap>('/api/v1/reports/internal-pairs/detail', { to, unit: cap.unitCode, counter: cap.counterUnitCode }) });
  const ten = (c: string) => (c === cap.unitCode ? cap.unitName || c : cap.counterUnitName || c);
  const tien = (n: number) => n.toLocaleString('vi-VN');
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
    </Modal>
  );
}
