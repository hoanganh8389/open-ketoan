// [2026-12-26 10:55 AM Nguyễn Văn Thủy] HT12-CHUAN — thẻ Trình duyệt chứng từ (QT.KS.02): loại chứng từ đi qua những khâu nào trước khi ghi sổ, mỗi khâu cần quyền gì,
//   vai trò nào đang có quyền đó. Ai bấm được khâu = ai có quyền của khâu (từ vai trò nền hay biến thể đều được) (đóng góp)
/**
 * Trình duyệt chứng từ: bật / tắt từng khâu của Đơn đặt hàng NCC và Phiếu nhập mua, kiểu duyệt thêm của GĐCN + ngưỡng (chung / từng chi nhánh).
 * Lưu: PUT /api/v1/purchase/settings/approval. Đọc: GET /api/v1/purchase/settings (approval đã chuẩn hoá). Vai trò có quyền: ma trận /api/v1/roles/matrix.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { DataGrid, ErrorBox, Loading, errorText, useApi, useQuery, useQueryClient } from '@ketoan/ui-kit';
import { laVaiTroNen, roleLabel, type MatrixData } from '../lib/matrix';
import type { DonVi } from '../lib/cay-phan-cong';

interface CaiDat {
  order: { check: boolean; final: 'off' | 'over' | 'all'; finalFrom: number; finalFromByBranch: Record<string, number> };
  receipt: { confirm: boolean; invoiceCheck: boolean };
}
const TAT: CaiDat = { order: { check: false, final: 'off', finalFrom: 0, finalFromByBranch: {} }, receipt: { confirm: false, invoiceCheck: false } };
const tien = (n: number) => n.toLocaleString('vi-VN');
/** Dấu ? nhỏ cạnh tiêu đề: rê chuột xem giải thích (thay đoạn chữ dài). */
const Hoi = ({ text }: { text: string }) => <span className="hoi-nho" title={text} aria-label={text}>?</span>;

/** Một khâu trong trình duyệt. `bat` = undefined ⇒ khâu luôn có. */
interface Khau { so: number; ten: string; ai: string; quyen: string | null; bat?: boolean; doi?: (v: boolean) => void; them?: ReactNode }

export function TrinhDuyetTab() {
  const api = useApi();
  const qc = useQueryClient();
  const st = useQuery({ queryKey: ['phan-quyen', 'trinh-duyet'], queryFn: () => api.get<{ approval: CaiDat }>('/api/v1/purchase/settings') });
  const matrix = useQuery({ queryKey: ['phan-quyen', 'matrix'], queryFn: () => api.get<MatrixData>('/api/v1/roles/matrix') });
  const branches = useQuery({ queryKey: ['phan-quyen', 'branches'], queryFn: () => api.get<DonVi[]>('/api/v1/branches') });
  const [c, setC] = useState<CaiDat>(TAT);
  const [goc, setGoc] = useState<string>('');
  const [loi, setLoi] = useState<string | null>(null);
  const [daLuu, setDaLuu] = useState(false);
  const [cnMoi, setCnMoi] = useState('');
  useEffect(() => { if (st.data?.approval) { setC(st.data.approval); setGoc(JSON.stringify(st.data.approval)); } }, [st.data]);
  if (st.isLoading || matrix.isLoading) return <Loading />;
  if (st.error) return <ErrorBox error={errorText(st.error)} />;
  const doi = JSON.stringify(c) !== goc;
  const sua = (f: (x: CaiDat) => CaiDat) => { setDaLuu(false); setC((x) => f(structuredClone(x))); };

  /** Vai trò (không tính Chủ đơn vị, quyền riêng) đang có quyền `k` — nền trước, biến thể sau. */
  const coQuyen = (k: string | null): ReactNode => {
    if (!k || !matrix.data) return null;
    const ds = matrix.data.roles.filter((r) => !r.system && r.isActive && !r.code.startsWith('r-rieng') && matrix.data!.cells[r.id]?.allow.includes(k));
    if (!ds.length) return <span style={{ color: '#b45309' }}>Chưa vai trò nào có — vào Danh sách vai trò tích quyền</span>;
    return ds.sort((a, b) => Number(laVaiTroNen(b.code)) - Number(laVaiTroNen(a.code))).map((r) => (
      <span key={r.id} className="badge" style={{ marginRight: 4, background: laVaiTroNen(r.code) ? '#e0f2fe' : '#f1f5f9', color: laVaiTroNen(r.code) ? '#075985' : '#334155' }}>{roleLabel(r)}</span>
    ));
  };
  const tenQuyen = (k: string | null) => (k ? matrix.data?.permissions.find((p) => p.key === k)?.label ?? k : '—');

  const donNhieuCap = c.order.check || c.order.final !== 'off';
  const nhapNhieuCap = c.receipt.confirm || c.receipt.invoiceCheck;
  const theoCN = Object.entries(c.order.finalFromByBranch);
  const tenCN = (code: string) => branches.data?.find((b) => b.code === code)?.name ?? '';

  const gdcn = (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <select className="input" value={c.order.final} onChange={(e) => sua((x) => { x.order.final = e.target.value as CaiDat['order']['final']; return x; })}>
        <option value="off">Không cần</option>
        <option value="over">Khi đơn từ ngưỡng</option>
        <option value="all">Mọi đơn</option>
      </select>
      {c.order.final === 'over' ? <>
        <input className="input" style={{ width: 150, textAlign: 'right' }} inputMode="numeric" value={c.order.finalFrom ? tien(c.order.finalFrom) : ''} placeholder="Ngưỡng chung (đ)"
          onChange={(e) => sua((x) => { x.order.finalFrom = Number(e.target.value.replace(/\D/g, '')) || 0; return x; })} />
        <span className="muted">đ, tổng tiền đơn gồm thuế</span>
      </> : null}
    </div>
  );
  const nguongCN = c.order.final === 'over' ? (
    <div style={{ marginTop: 6 }}>
      {theoCN.map(([code, n]) => (
        <div key={code} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4 }}>
          <span style={{ width: 220 }}><b>{code}</b> <span className="muted">{tenCN(code)}</span></span>
          <input className="input" style={{ width: 150, textAlign: 'right' }} inputMode="numeric" value={n ? tien(n) : ''}
            onChange={(e) => sua((x) => { x.order.finalFromByBranch[code] = Number(e.target.value.replace(/\D/g, '')) || 0; return x; })} />
          <button type="button" className="btn btn-xs" onClick={() => sua((x) => { delete x.order.finalFromByBranch[code]; return x; })}>Bỏ</button>
        </div>
      ))}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <select className="input" style={{ width: 220 }} value={cnMoi} onChange={(e) => setCnMoi(e.target.value)}>
          <option value="">Ngưỡng riêng cho chi nhánh…</option>
          {(branches.data ?? []).filter((b) => b.isActive && !(b.code in c.order.finalFromByBranch)).map((b) => <option key={b.code} value={b.code}>{b.code} · {b.name}</option>)}
        </select>
        <button type="button" className="btn btn-xs" disabled={!cnMoi} title={!cnMoi ? 'Chọn chi nhánh trước' : undefined} onClick={() => { sua((x) => { x.order.finalFromByBranch[cnMoi] = x.order.finalFrom || 0; return x; }); setCnMoi(''); }}>+ Thêm</button>
      </div>
    </div>
  ) : null;

  const don: Khau[] = [
    { so: 1, ten: 'Lập đơn, Gửi duyệt', ai: 'Bộ phận Mua hàng', quyen: 'mua-hang:document-submit' },
    { so: 2, ten: 'Kiểm đơn', ai: 'Kế toán công nợ (giá, chính sách, công nợ)', quyen: 'mua-hang:order-check', bat: c.order.check, doi: (v) => sua((x) => { x.order.check = v; return x; }) },
    { so: 3, ten: 'Duyệt đơn', ai: 'Kế toán trưởng', quyen: donNhieuCap ? 'mua-hang:order-approve' : 'mua-hang:document-approve' },
    { so: 4, ten: 'GĐCN duyệt thêm', ai: 'Giám đốc chi nhánh', quyen: 'mua-hang:order-approve-final', them: <>{gdcn}{nguongCN}</> },
  ];
  const nhap: Khau[] = [
    { so: 1, ten: 'Lập phiếu nhập, Gửi duyệt', ai: 'Kế toán hàng hoá (nhập – xuất)', quyen: 'mua-hang:document-submit' },
    { so: 2, ten: 'Xác nhận nhận hàng', ai: 'Quản lý kho / Thủ kho', quyen: 'mua-hang:receipt-confirm', bat: c.receipt.confirm, doi: (v) => sua((x) => { x.receipt.confirm = v; return x; }) },
    { so: 3, ten: 'Kiểm hoá đơn', ai: 'Kế toán hàng hoá (nhập – xuất)', quyen: 'mua-hang:receipt-invoice-check', bat: c.receipt.invoiceCheck, doi: (v) => sua((x) => { x.receipt.invoiceCheck = v; return x; }) },
    { so: 4, ten: 'Ghi sổ (ghi công nợ)', ai: 'Kế toán công nợ', quyen: nhapNhieuCap ? 'mua-hang:receipt-post' : 'mua-hang:document-approve' },
  ];
  const bang = (tieuDe: string, khau: Khau[], ghiChu: string) => (
    <div className="card card-body" style={{ marginBottom: 12 }}>
      <h3 style={{ margin: '0 0 4px' }}>{tieuDe}</h3>
      <div className="muted" style={{ marginBottom: 8 }}>{ghiChu}</div>
      <DataGrid<Khau> rows={khau} rowKey={(k) => String(k.so)} footerLabel={false} maxHeight="none" storageKey={`ht12-trinh-duyet-${tieuDe}`}
        rowClassName={(k) => (k.bat === false || (k.them && c.order.final === 'off') ? 'muted' : '')} columns={[
          { key: 'so', header: 'Khâu', width: 50, value: (k) => k.so },
          { key: 'bat', header: 'Áp dụng', width: 80, value: (k) => (k.doi ? (k.bat ? 'Bật' : 'Tắt') : k.them ? '' : 'Luôn'),
            render: (k) => (k.doi ? <input type="checkbox" checked={!!k.bat} onChange={(e) => k.doi!(e.target.checked)} title="Bật / tắt khâu này" /> : k.them ? null : <span className="muted" title="Khâu luôn có">Luôn</span>) },
          { key: 'ten', header: 'Việc', width: 360, value: (k) => k.ten,
            render: (k) => <><b>{k.ten}</b><div className="muted" style={{ fontSize: 12 }}>Thường do: {k.ai}</div>{k.them ? <div style={{ marginTop: 6 }}>{k.them}</div> : null}</> },
          { key: 'quyen', header: 'Quyền cần có', width: 220, value: (k) => tenQuyen(k.quyen),
            render: (k) => <>{tenQuyen(k.quyen)}<div className="muted" style={{ fontSize: 12 }}><code>{k.quyen}</code></div></> },
          { key: 'vai', header: 'Vai trò đang có quyền', value: () => '', render: (k) => coQuyen(k.quyen) },
        ]} />
    </div>
  );
  const luu = async () => {
    setLoi(null);
    try {
      const moi = await api.put<CaiDat>('/api/v1/purchase/settings/approval', c);
      setC(moi); setGoc(JSON.stringify(moi)); setDaLuu(true);
      await qc.invalidateQueries({ queryKey: ['phan-quyen', 'trinh-duyet'] });
    } catch (e) { setLoi(errorText(e)); }
  };
  return (
    <div>
      <div className="card card-body row" style={{ gap: 8, alignItems: 'center' }}>
        <h3 style={{ margin: 0, flex: 1 }}>Trình duyệt chứng từ <Hoi text={'Chứng từ đi qua các khâu đã bật theo thứ tự rồi mới ghi sổ.\nAi có quyền của khâu thì bấm được khâu đó tại chi nhánh mình làm việc — quyền từ vai trò nền hay biến thể đều được.\nMỗi lần bấm khâu / trả lại (kèm lý do) đều ghi vào nhật ký của chứng từ.'} /></h3>
        {daLuu && !doi ? <span style={{ color: '#15803d' }}>Đã lưu</span> : null}
        <button type="button" className="btn btn-sm" disabled={!doi} title={!doi ? 'Chưa đổi gì' : undefined} onClick={() => { setC(goc ? JSON.parse(goc) : TAT); setLoi(null); }}>Hoàn tác</button>
        <button type="button" className="btn btn-sm btn-primary" disabled={!doi} title={!doi ? 'Chưa đổi gì để lưu' : undefined} onClick={() => void luu()}>Lưu</button>
      </div>
      {loi ? <ErrorBox error={loi} /> : null}
      {bang('Đơn đặt hàng nhà cung cấp', don, donNhieuCap ? 'Đơn chỉ thành Đã duyệt sau khâu cuối đang bật.' : 'Đang tắt các khâu kiểm: Gửi duyệt → Duyệt như cũ.')}
      {bang('Phiếu nhập mua', nhap, nhapNhieuCap ? 'Phiếu chỉ ghi sổ (tăng tồn, ghi công nợ) ở khâu Ghi sổ.' : 'Đang tắt các khâu kiểm: Gửi duyệt → Duyệt = ghi sổ như cũ.')}
    </div>
  );
}
