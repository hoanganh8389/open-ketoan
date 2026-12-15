// [2026-11-05 09:30 PM Nguyễn Văn Thủy] PHASE-026 — màn Công thức giá vốn: công thức của bản cài đang chạy, so hai dữ liệu, tính thử (đóng góp)
/**
 * CÔNG THỨC GIÁ VỐN (ACC49A). Chỉ đọc: BOOK_MODE của bản cài chọn sổ (nội bộ / thuế), không chọn trên màn hình.
 * Công thức đọc từ @ketoan/contracts, cùng nguồn với lúc tính giá vốn. Căn cứ tính theo nghiệp vụ, không theo lý do
 * (lý do chỉ là nhãn) — [2026-11-17 Nguyễn Văn Thủy] (đóng góp)
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { COST_BASIS, COST_FORMULAS, returnValueAtOpening, type CostBook, type CostFormula } from '@ketoan/contracts';
import { PageHeader } from '@/components/PageHeader';
import { ErrorBox, Loading } from '@/components/ui';
import { api, errorText } from '@/lib/api';
import { BangNho } from '@/components/khung';

interface FormulaInfo { book: CostBook; branches: number; withUnit: number; units: number }
const money = (v: number) => Math.round(v).toLocaleString('vi-VN');

function FormulaCard({ f, active }: { f: CostFormula; active: boolean }) {
  return (
    <div className="card card-body" style={active ? { borderColor: 'var(--primary, #2563eb)', borderWidth: 2 } : undefined}>
      <h3 style={{ marginTop: 0 }} title={f.scope}>{f.label}{active ? ' · bản cài đang chạy' : ''}</h3>
      <div className="muted" style={{ fontSize: 13, marginBottom: 8 }}>{f.scope}</div>
      <div className="mono" style={{ fontSize: 13 }} title="Đơn giá vốn của một mã hàng, một chi nhánh, một tháng">
        <div>{f.numerator}</div>
        <div style={{ borderTop: '1px solid currentColor', margin: '4px 0' }} />
        <div>{f.denominator}</div>
      </div>
      <p style={{ fontSize: 13, marginBottom: 4 }}><b>Hàng mua trả lại:</b> {f.returnRule}</p>
      <p style={{ fontSize: 13, marginTop: 0 }}><b>Nhập điều chỉnh:</b> {f.adjustRule}</p>
    </div>
  );
}

/** Căn cứ tính của từng nghiệp vụ ở hai sổ; cột của sổ đang chạy tô đậm. */
function CanCu({ book }: { book: CostBook }) {
  const on = (b: CostBook) => (b === book ? { fontWeight: 600 } : { color: 'var(--muted, #6b7686)' });
  return (
    <>
    {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
    <BangNho rows={COST_BASIS} rowKey={(r) => String(r.item)} columns={[
      { key: 'item', header: 'Nghiệp vụ' },
      { key: 'internal', header: <span style={on('internal')}>Nội bộ</span>, title: 'Nội bộ', render: (r) => <span style={on('internal')}>{r.internal}</span> },
      { key: 'tax', header: <span style={on('tax')}>Thuế</span>, title: 'Thuế', render: (r) => <span style={on('tax')}>{r.tax}</span> },
    ]} />
    </>
  );
}

/** Tính thử một phiếu trả nhà cung cấp theo hai công thức. */
function TinhThu() {
  const [v, setV] = useState({ oq: 10, ov: 1_000_000, q: 5, a: 400_000 });
  const num = (k: keyof typeof v, label: string, hint: string) => (
    <label style={{ display: 'grid', gap: 2, fontSize: 13 }} title={hint}>{label}
      <input className="input" type="number" min={0} value={v[k]} onChange={(e) => setV({ ...v, [k]: Math.max(0, Number(e.target.value)) })} />
    </label>
  );
  const unitLeft = (out: number) => (v.oq - v.q > 0 ? (v.ov - out) / (v.oq - v.q) : null);
  const noiBo = v.a;
  const thue = returnValueAtOpening(v.q, v.a, v.oq, v.ov);

  return (
    <div className="card card-body">
      <h3 style={{ marginTop: 0 }}>Tính thử hàng trả nhà cung cấp</h3>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8, marginBottom: 8 }}>
        {num('oq', 'Số lượng tồn đầu', 'Số lượng tồn cuối tháng trước')}
        {num('ov', 'Giá trị tồn đầu', 'Giá trị tồn cuối tháng trước (đồng)')}
        {num('q', 'Số lượng trả', 'Số lượng trên phiếu trả nhà cung cấp')}
        {num('a', 'Thành tiền − thuế', 'Tiền trên phiếu trả, đã trừ thuế (đồng)')}
      </div>
      {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
      <BangNho rows={[{ name: 'Nội bộ', out: noiBo, title: 'Thành tiền − thuế trên phiếu trả' }, { name: 'Thuế', out: thue, title: 'Đơn giá trả ≤ đơn giá tồn đầu: theo đơn giá tồn đầu. Tiền trả ≤ giá trị tồn đầu: theo tiền trả. Số lượng trả ≤ tồn đầu: giá trị tồn đầu. Còn lại: giá trị tồn đầu + phần vượt × đơn giá trả.' }]} rowKey={(r) => r.name} columns={[
        { key: 'name', header: 'Công thức', render: (r) => <span title={r.title}>{r.name}</span> },
        { key: 'out', header: <span title="Giá trị trừ khỏi tử số của công thức">Giá trị trừ</span>, title: 'Giá trị trừ', className: 'num', render: (r) => money(r.out) },
        { key: 'unit', header: <span title="(Giá trị tồn đầu − giá trị trừ) ÷ (số lượng tồn đầu − số lượng trả)">Đơn giá còn lại</span>, title: 'Đơn giá còn lại', className: 'num', value: (r) => unitLeft(r.out) ?? '', render: (r) => { const u = unitLeft(r.out); return u === null ? '—' : money(u); } },
      ]} />
    </div>
  );
}

export function CongThucGiaVonPage() {
  const info = useQuery({ queryKey: ['costing-formula'], queryFn: () => api.get<FormulaInfo>('/api/v1/inventory/costing/formula') });
  if (info.isLoading) return <Loading />;
  if (info.error) return <ErrorBox error={errorText(info.error)} />;
  const d = info.data!;
  return (
    <div>
      <PageHeader title="Công thức giá vốn" code="ACC49A" subtitle="Bình quân gia quyền theo tháng, theo từng mã hàng, từng chi nhánh" helpKey="cong-thuc-gia-von" />
      {d.withUnit < d.branches && (
        <div className="alert alert-warn" style={{ marginBottom: 12 }}>
          {d.branches - d.withUnit} / {d.branches} chi nhánh chưa gán đơn vị hạch toán. Các chi nhánh này đang dùng chung một đơn giá, chưa tính riêng theo chi nhánh.
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 12, marginBottom: 12 }}>
        {(['internal', 'tax'] as const).map((b) => <FormulaCard key={b} f={COST_FORMULAS[b]} active={b === d.book} />)}
      </div>
      <div style={{ marginBottom: 12 }}><TinhThu /></div>
      <div className="card card-body">
        <h3 style={{ marginTop: 0 }}>Căn cứ tính theo nghiệp vụ</h3>
        <CanCu book={d.book} />
      </div>
    </div>
  );
}
