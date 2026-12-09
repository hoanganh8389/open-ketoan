// [2026-11-25 12:00 AM Nguyễn Văn Thủy] Ô chọn hợp đồng mua dùng chung: chọn hợp đồng của NCC + nút + thêm hợp đồng ngay tại chỗ (cùng bộ ô Thông tin hợp đồng của MH29) (đóng góp)
/**
 * CHỌN HỢP ĐỒNG — danh sách hợp đồng của một NCC (đang hiệu lực + hợp đồng đang chọn). Nút + mở hộp Thêm hợp đồng nhanh:
 * cùng các ô như bước "Thông tin hợp đồng" của MH29, NCC khoá theo phiếu; ghi xong ô tự chọn hợp đồng mới. Khai hàng hoá, giá,
 * điều khoản tiếp ở MH29 (liên kết trong hộp). Dùng ở mọi chỗ cần chọn hợp đồng mua để khai báo đồng nhất.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Modal } from '@/components/ui';
import { useBranches } from '@/components/filters';
import { errorText } from '@/lib/api';
import { P, purchaseApi, today, type ContractInput } from '../du-lieu';
import { dmy } from '../chung';
import { ThongTinHopDong, hopDongPath, hopDongTrong, loiHopDong } from './HopDongPage';

// [2026-11-29 07:00 PM Nguyễn Văn Thủy] HD — GĐ6 tài liệu 30: danh sách gồm hồ sơ mua hàng phát sinh; nút "Mua hàng phát sinh" lấy / tự lập hồ sơ mua hàng phát sinh của NCC trong năm;
// bật Bắt buộc theo hợp đồng thì bỏ dòng "ngoài hợp đồng" (phiếu cũ không hợp đồng hiện nhãn Lịch sử) (đóng góp)
/** Giá trị riêng của lựa chọn "Mua hàng phát sinh" khi NCC chưa có hồ sơ — chọn là lập / lấy hồ sơ. */
const PHAT_SINH = '__phat_sinh__';

export function ChonHopDong({ partnerCode, value, onChange, disabled, style, docDate, legacy, branchCode }: {
  partnerCode: string; value: string; onChange: (code: string) => void; disabled?: boolean; style?: CSSProperties;
  /** Ngày phiếu — chọn năm của hồ sơ mua hàng phát sinh. */ docDate?: string; /** Phiếu đã lưu trước đây không có hợp đồng (hiện nhãn Lịch sử). */ legacy?: boolean; /** Chi nhánh lập phiếu — chọn hồ sơ mua hàng phát sinh đúng phạm vi. */ branchCode?: string;
}) {
  const hds = useQuery({ queryKey: ['mua-hang', 'contracts', partnerCode, 'purchase'], enabled: Boolean(partnerCode), staleTime: 60_000, queryFn: () => purchaseApi.contracts(partnerCode, 'purchase') }).data ?? [];
  // [2026-11-29 11:30 PM Nguyễn Văn Thủy] HD — GĐ10: NCC nội bộ (chi nhánh cùng công ty) không bắt chọn hợp đồng (đóng góp)
  const noiBo = useQuery({ queryKey: ['mua-hang', 'internal-partner', partnerCode], enabled: Boolean(partnerCode), staleTime: 300_000, queryFn: () => api.get<{ internal: boolean }>(`${P}/internal-partner/${encodeURIComponent(partnerCode)}`) }).data?.internal ?? false;
  const batBuoc = !noiBo && Boolean(useQuery({ queryKey: ['mua-hang', 'settings'], queryFn: () => api.get<{ controls?: Record<string, string> }>(`${P}/settings`), staleTime: 300_000 }).data?.controls?.['hd.thieu'] === 'block');
  const qc = useQueryClient();
  const [ml, setMl] = useState(false);
  const muaLe = async () => {
    setMl(true);
    try {
      const r = await purchaseApi.retailRecord(partnerCode, docDate || today(), branchCode);
      await qc.invalidateQueries({ queryKey: ['mua-hang', 'contracts'] });
      // GĐ6.1: hồ sơ mua hàng phát sinh không bỏ duyệt — người không có quyền duyệt chờ duyệt rồi mới lập phiếu
      if (r.status === 'pending') window.alert(`Đã lập hồ sơ mua hàng phát sinh ${r.code} và gửi duyệt. Khi được duyệt, chọn lại hồ sơ này để lập phiếu.`);
      else onChange(r.code);
    }
    catch (e) { window.alert(errorText(e)); } finally { setMl(false); }
  };
  const [them, setThem] = useState(false);
  const hd = hds.find((c) => c.code === value);
  // [2026-11-30 02:30 AM Nguyễn Văn Thủy] HD — GĐ13: NCC chỉ có MỘT hợp đồng đang hiệu lực áp cho chi nhánh lập phiếu → tự chọn (mỗi NCC một lần; người dùng đổi / bỏ thì thôi) (đóng góp)
  const daTuChon = useRef('');
  const hop = hds.filter((c) => c.status === 'active' && c.type !== 'retail' && (!c.branchCodes.length || !branchCode || c.branchCodes.includes(branchCode)) && (!c.endDate || !docDate || c.endDate >= docDate));
  useEffect(() => {
    if (disabled || legacy || value || !partnerCode || daTuChon.current === partnerCode || !hds.length) return;
    daTuChon.current = partnerCode;
    if (hop.length === 1) onChange(hop[0]!.code);
  }, [partnerCode, hds.length, disabled, legacy, value]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div style={{ display: 'flex', gap: 4, ...style }}>
      {/* [2026-12-09 08:30 AM Nguyễn Văn Thủy] HD — lỗi 08/12: "ngoài hợp đồng" và nút "Mua hàng phát sinh" cùng nghĩa (mua không theo hợp đồng khung) gây nhầm →
          gộp thành MỘT lựa chọn trong ô: "Mua hàng phát sinh (không hợp đồng khung)" — chọn là lấy / tự lập hồ sơ mua hàng phát sinh của NCC (đóng góp) */}
      <select className="select input" style={{ flex: 1, minWidth: 0 }} value={value} disabled={disabled || ml} title={disabled ? 'Phiếu đang xem hoặc đã duyệt — bấm Sửa để đổi hợp đồng' : ml ? 'Đang lấy hồ sơ mua hàng phát sinh — chờ xong' : 'Hợp đồng khung với NCC, hoặc Mua hàng phát sinh khi không có hợp đồng khung'}
        onChange={(e) => { if (e.target.value === PHAT_SINH) void muaLe(); else onChange(e.target.value); }}>
        {(!value || legacy) && <option value="">{legacy && !value ? 'Lịch sử (trước chuyển đổi) — không hợp đồng' : noiBo && !hds.length ? 'Nội bộ — không cần hợp đồng' : batBuoc ? '— chọn hợp đồng (bắt buộc) —' : '— chọn hợp đồng —'}</option>}
        {hds.filter((c) => (c.status === 'active' && c.type !== 'retail') || (c.code === value && c.type !== 'retail')).map((c) => <option key={c.code} value={c.code}>{c.code} · {c.statusText}{c.endDate ? ` · đến ${dmy(c.endDate)}` : ''}</option>)}
        {(() => { const ps = hds.find((c) => c.type === 'retail' && (c.code === value || c.status === 'active'));
          return ps ? <option value={ps.code}>Mua hàng phát sinh (không hợp đồng khung) · {ps.code}</option> : <option value={PHAT_SINH}>Mua hàng phát sinh (không hợp đồng khung)</option>; })()}
        {value && !hd && <option value={value}>{value}</option>}
      </select>
      {!disabled && <button type="button" className="btn btn-sm" style={{ padding: '0 10px' }} disabled={!partnerCode} title={partnerCode ? 'Thêm hợp đồng mua mới với NCC này ngay tại đây (F9)' : 'Chọn nhà cung cấp trước'} onClick={() => setThem(true)}>+</button>}
      {them && <ThemHopDongNhanh partnerCode={partnerCode} onClose={() => setThem(false)} onSaved={(c) => { setThem(false); onChange(c); }} />}
    </div>
  );
}

/** Hộp Thêm hợp đồng nhanh: thông tin hợp đồng (NCC khoá), ghi xong trả số hợp đồng. */
export function ThemHopDongNhanh({ partnerCode, onClose, onSaved }: { partnerCode: string; onClose: () => void; onSaved: (code: string) => void }) {
  const qc = useQueryClient();
  const branchList = useBranches().data ?? [];
  const [v, setV] = useState<ContractInput & { code: string }>(() => hopDongTrong(partnerCode));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<ContractInput & { code: string }>) => setV((x) => ({ ...x, ...p }));
  // [2026-11-29 10:30 PM Nguyễn Văn Thủy] HD — GĐ6.2: lỗi tô đỏ tại ô như trang hợp đồng (đóng góp)
  const [daKiem, setDaKiem] = useState(false);
  const loi = loiHopDong(v, null);
  const ghi = async () => {
    if (Object.keys(loi).length) { setDaKiem(true); return; }
    setBusy(true); setErr('');
    try {
      const { code: so, ...body } = v;
      await purchaseApi.saveContract(so.trim(), true, { ...body, signedDate: body.signedDate || null, startDate: body.startDate || null, endDate: body.endDate || null, liquidatedDate: body.liquidatedDate || null });
      await qc.invalidateQueries({ queryKey: ['mua-hang', 'contracts'] });
      onSaved(so.trim());
    } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title="Thêm hợp đồng mua hàng" onClose={onClose} wide
      footer={<><button className="btn btn-primary" disabled={busy} title={busy ? 'Đang ghi…' : 'Ghi hợp đồng và chọn luôn ở phiếu'} onClick={() => void ghi()}>Ghi</button><button className="btn" onClick={onClose}>Thoát</button></>}>
      <div className="full">
        <ThongTinHopDong v={v} set={set} isNew khoaNcc branchList={branchList} loi={daKiem ? loi : undefined} />
        <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Ghi xong, khai hàng hoá, giá mua, điều khoản ở <Link to={v.code.trim() ? hopDongPath(v.code.trim(), 'hang-hoa') : '/mua-hang/hop-dong'} target="_blank">Hợp đồng mua hàng (MH29)</Link>.</div>
        {err && <div className="alert alert-bad" style={{ marginTop: 6 }}>{err}</div>}
      </div>
    </Modal>
  );
}
