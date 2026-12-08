// [2026-12-08 11:00 PM Nguyễn Văn Thủy] TS — KHAI THẺ NHANH TỪ PHIẾU MUA (tài liệu 48): chọn nhóm CCDC / nhóm tài sản MỘT LẦN cho cả phiếu (tài khoản, số tháng
//   lấy theo nhóm), mỗi dòng mua một hàng — tên, số lượng, nguyên giá điền sẵn; tích "Mỗi chiếc một thẻ" thì một dòng SL N ra N thẻ mã liên tiếp.
//   Bấm Ghi là có thẻ, không có hàng chờ khai. Người giữ, ảnh, thông số… sửa sau ở thẻ khi cần (đóng góp)
import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '@/lib/api';
import { money } from '@/lib/format';
import { ErrorBox, Field, Modal } from '@/components/ui';
import { ListPicker } from '@/components/pickers';
import type { AssetKind } from './AssetPages';

interface NhomTs { code: string; name: string; kind: AssetKind; assetAccount: string | null; depreciationAccount: string; expenseAccount: string; usefulLifeMonths: number | null; parentCode: string | null; isActive: boolean }
export interface DongKhaiThe { lineKey: string; name: string; unit: string; qty: number; cost: number; sku?: string | null; debitAccount?: string }

const TEN: Record<AssetKind, { the: string; nhom: string; thang: string }> = {
  tool: { the: 'công cụ dụng cụ', nhom: 'Nhóm CCDC', thang: 'Số tháng phân bổ' },
  fixed_asset: { the: 'tài sản cố định', nhom: 'Nhóm tài sản', thang: 'Số tháng khấu hao' },
  prepaid: { the: 'chi phí trả trước', nhom: 'Nhóm chi phí', thang: 'Số tháng phân bổ' },
};
const TIEN_TO: Record<AssetKind, string> = { tool: 'CC', fixed_asset: 'TS', prepaid: 'TT' };

export function KhaiTheNhanh({ kind, dong, branchCode, docDate, departmentCode, onXong, onClose }: {
  kind: AssetKind; dong: DongKhaiThe[]; branchCode: string; docDate: string; departmentCode?: string | null;
  /** Mã thẻ từng dòng + TK Nợ của dòng theo nhóm (thẻ và bút toán mua cùng một TK). */
  onXong: (codes: Record<string, string[]>, tkDong: Record<string, string>) => void; onClose: () => void;
}) {
  const t = TEN[kind];
  const cats = useQuery({ queryKey: ['asset-categories'], staleTime: 60_000, queryFn: () => api.get<NhomTs[]>('/api/v1/asset-categories') });
  const ds = (cats.data ?? []).filter((c) => c.kind === kind && c.isActive);
  const by = useMemo(() => new Map(ds.map((c) => [c.code, c])), [ds]);
  const [nhom, setNhom] = useState('');
  const [thang, setThang] = useState<number | ''>('');
  const [ten, setTen] = useState<Record<string, string>>(() => Object.fromEntries(dong.map((d) => [d.lineKey, d.name])));
  // Mặc định: TSCĐ, CCDC mỗi chiếc một thẻ (theo dõi từng cái); chi phí trả trước theo số lượng.
  const [tung, setTung] = useState<Record<string, boolean>>(() => Object.fromEntries(dong.map((d) => [d.lineKey, kind !== 'prepaid'])));
  const [batDau, setBatDau] = useState(0);
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');
  const [thu, setThu] = useState(false);

  // Mã kế tiếp: tiền tố theo loại + 5 số, nối tiếp mã lớn nhất đang có.
  useEffect(() => {
    void api.get<{ code: string }[]>('/api/v1/assets', { kind }).then((xs) => {
      const re = new RegExp(`^${TIEN_TO[kind]}([0-9]+)$`);
      setBatDau(xs.reduce((m, a) => { const x = re.exec(a.code); return x ? Math.max(m, Number(x[1])) : m; }, 0) + 1);
    }).catch(() => setBatDau(1)); // nuot-loi: không đọc được danh sách thẻ thì đánh số từ 1 (máy chủ báo trùng nếu có)
  }, [kind]);

  const cat = by.get(nhom);
  const cha = cat?.parentCode ? by.get(cat.parentCode) : undefined;
  const tk = (k: 'assetAccount' | 'depreciationAccount' | 'expenseAccount') => cat?.[k] || cha?.[k] || '';
  const chonNhom = (c: string) => { setNhom(c); const x = by.get(c); const p = x?.parentCode ? by.get(x.parentCode) : undefined; setThang(x?.usefulLifeMonths || p?.usefulLifeMonths || ''); };

  // Kế hoạch mã từng dòng.
  const keHoach = useMemo(() => {
    let n = batDau;
    return dong.map((d) => {
      const so = tung[d.lineKey] ? Math.max(1, Math.round(d.qty)) : 1;
      const ma = Array.from({ length: so }, (_, i) => `${TIEN_TO[kind]}${String(n + i).padStart(5, '0')}`);
      n += so;
      return { d, so, ma };
    });
  }, [dong, tung, batDau, kind]);
  const tongThe = keHoach.reduce((s, x) => s + x.so, 0);

  const thieu = {
    nhom: !nhom ? `Chọn ${t.nhom.toLowerCase()} — tài khoản và số tháng lấy theo nhóm` : '',
    thang: !thang ? `Nhập ${t.thang.toLowerCase()}` : '',
    tk: nhom && !tk('expenseAccount') ? `${t.nhom} "${cat?.name}" chưa khai TK chi phí (ACC37)` : '',
    ten: dong.some((d) => !ten[d.lineKey]?.trim()) ? 'Có dòng chưa có tên' : '',
  };
  const coLoi = Object.values(thieu).some(Boolean);

  const ghi = async () => {
    setThu(true);
    if (coLoi || !batDau) return;
    setDang(true); setLoi('');
    const xong: Record<string, string[]> = {};
    const tkDong: Record<string, string> = {};
    try {
      for (const { d, so, ma } of keHoach) {
        const moi = Math.round(d.cost / so);
        // TK Nợ theo nhóm (CCDC dài hạn 24228, TSCĐ 2112…); nhóm không khai thì giữ TK của dòng.
        const tkNo = (kind === 'fixed_asset' ? tk('assetAccount') : tk('depreciationAccount')) || d.debitAccount || '';
        if (tkNo) tkDong[d.lineKey] = tkNo;
        for (let i = 0; i < so; i++) {
          const gia = i === so - 1 ? d.cost - moi * (so - 1) : moi;
          await api.post('/api/v1/assets', {
            code: ma[i], name: ten[d.lineKey]!.trim(), kind, categoryCode: nhom, branchCode, unit: d.unit, quantity: so > 1 ? 1 : d.qty,
            acquiredDate: docDate, startDate: docDate, originalCost: gia, usefulLifeMonths: Number(thang),
            assetAccount: kind === 'fixed_asset' ? tkNo || null : null,
            depreciationAccount: kind === 'fixed_asset' ? tk('depreciationAccount') : tkNo,
            expenseAccount: tk('expenseAccount'), departmentCode: departmentCode || null, sku: d.sku || null, allocations: [], specs: [],
          });
          (xong[d.lineKey] ??= []).push(ma[i]!);
        }
      }
      onXong(xong, tkDong);
      onClose();
    } catch (e) {
      // Thẻ đã ghi vẫn gắn vào dòng; báo lỗi để khai tiếp phần còn lại.
      if (Object.keys(xong).length) onXong(xong, tkDong);
      setLoi(errorText(e));
    } finally { setDang(false); }
  };

  return (
    <Modal small title={`Khai ${t.the} từ phiếu mua`} helpKey="tai-san" onClose={onClose}
      footer={<>
        <button type="button" className="btn" onClick={onClose}>Đóng</button>
        <button type="button" className="btn btn-primary" disabled={dang} title={thu && coLoi ? Object.values(thieu).filter(Boolean).join(' · ') : undefined} onClick={() => void ghi()}>{dang ? 'Đang ghi…' : `Ghi (${tongThe} thẻ)`}</button>
      </>}>
      <Field label={`${t.nhom} (*)`} error={thu ? thieu.nhom || thieu.tk : null} hint="Chọn một lần cho cả phiếu: tài khoản hạch toán và số tháng lấy theo nhóm (khai nhóm ở ACC37)">
        <ListPicker items={ds.map((c) => ({ code: c.code, name: c.parentCode && by.get(c.parentCode) ? `${by.get(c.parentCode)!.name} › ${c.name}` : c.name }))} value={nhom} onChange={chonNhom} placeholder="Bấm để chọn" />
      </Field>
      <Field label={`${t.thang} (*)`} error={thu ? thieu.thang : null}>
        <input className="input num" style={{ width: 120 }} inputMode="numeric" value={thang} onChange={(e) => setThang(e.target.value ? Number(e.target.value.replace(/\D/g, '')) || '' : '')} />
      </Field>
      <div className="full">
        <table className="table" style={{ width: '100%' }}>
          <thead><tr><th>Tên</th><th className="num">SL</th><th className="num">Nguyên giá</th><th title="Tích: mỗi chiếc một thẻ, theo dõi / điều chuyển / thanh lý từng chiếc. Bỏ tích: một thẻ theo số lượng">Mỗi chiếc một thẻ</th><th>Mã thẻ</th></tr></thead>
          <tbody>
            {keHoach.map(({ d, so, ma }) => (
              <tr key={d.lineKey}>
                <td><input className={`input${thu && !ten[d.lineKey]?.trim() ? ' o-loi' : ''}`} style={{ width: '100%' }} value={ten[d.lineKey] ?? ''} onChange={(e) => setTen((x) => ({ ...x, [d.lineKey]: e.target.value }))} /></td>
                <td className="num">{d.qty} {d.unit}</td>
                <td className="num">{money(d.cost)}</td>
                <td style={{ textAlign: 'center' }}>{d.qty > 1 ? <input type="checkbox" checked={Boolean(tung[d.lineKey])} onChange={(e) => setTung((x) => ({ ...x, [d.lineKey]: e.target.checked }))} /> : <span className="muted">—</span>}</td>
                <td className="mono" style={{ whiteSpace: 'nowrap' }}>{so > 1 ? `${ma[0]} → ${ma[so - 1]} (${so})` : ma[0]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Chi nhánh, ngày, bộ phận theo phiếu mua. Người giữ, ảnh, thông số… sửa sau ở thẻ khi cần.</div>
      </div>
      {loi && <div className="full"><ErrorBox error={loi} /></div>}
    </Modal>
  );
}
