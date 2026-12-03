// @bizcity-layer P ui-kit
// [2026-12-03 12:10 PM Võ Hoàng] NGHIEM-THU — NT-BH-082 (C3): ô chọn cửa hàng dùng chung BH18 / BH19 / BH21 — ô "Tất cả cửa hàng" + danh sách tích từng cửa hàng
// (luôn bấm được); logic ở hàm thuần chon-cua-hang.ts. Màn tự đổi giá trị sang khuôn gửi đi của mình (không đổi khuôn). Style nội tuyến (đóng góp)
import { useState } from 'react';
import { cuaHangDangTich, loiChonCuaHang, tichCuaHang, tichTatCa, type ChonCuaHangValue } from './chon-cua-hang';

export interface ChonCuaHangProps {
  /** Cửa hàng đang hoạt động để chọn. */
  branches: { code: string; name: string }[];
  value: ChonCuaHangValue;
  onChange: (v: ChonCuaHangValue) => void;
  disabled?: boolean;
  /** Ô tìm + "Chọn hết đang hiện" / "Bỏ chọn hết" (danh sách dài). */
  search?: boolean;
  /** Tên nhóm ô (form có nhiều ô chọn cửa hàng). */
  name?: string;
  /** Chiều cao tối đa danh sách (px). */
  maxHeight?: number;
  /** Hiện câu lỗi khi chưa chọn cửa hàng nào (mặc định có). */
  showError?: boolean;
  /** Đang tải danh sách cửa hàng. */
  loading?: boolean;
}

export function ChonCuaHang({ branches, value, onChange, disabled, search, name = 'cua-hang', maxHeight = 180, showError = true, loading }: ChonCuaHangProps) {
  const [q, setQ] = useState('');
  const all = branches.map((b) => b.code);
  const tich = new Set(cuaHangDangTich(value, all));
  const key = q.trim().toLowerCase();
  const shown = branches.filter((b) => !key || `${b.code} ${b.name}`.toLowerCase().includes(key));
  const soTich = all.filter((c) => tich.has(c)).length;
  const loi = loiChonCuaHang(value);
  const chk = { display: 'inline-flex', gap: 6, alignItems: 'center' } as const;
  return (
    <div style={{ display: 'grid', gap: 6, alignContent: 'start' }} data-field="target">
      <div className="row" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <label className="checkbox" style={chk} title="Tích = áp mọi cửa hàng (như cũ); bỏ tích một cửa hàng bên dưới thì chỉ áp các cửa hàng còn tích">
          <input type="checkbox" name={`${name}-tat-ca`} checked={value.all} disabled={disabled} onChange={(e) => onChange(tichTatCa(e.target.checked))} />
          <b>Tất cả cửa hàng</b>{branches.length ? ` (${branches.length})` : ''}
        </label>
        <span className="muted" style={{ fontSize: 12.5 }}>Đã chọn {value.all ? branches.length : soTich} / {branches.length}</span>
      </div>
      {search && (
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <input className="input" style={{ width: 240 }} placeholder="Tìm mã / tên cửa hàng…" value={q} disabled={disabled} onChange={(e) => setQ(e.target.value)} />
          <button type="button" className="btn btn-xs" disabled={disabled || !shown.length} title="Tích mọi cửa hàng đang hiện"
            onClick={() => onChange(tichCuaHang(value, shown.map((b) => b.code), true, all))}>Chọn hết đang hiện</button>
          <button type="button" className="btn btn-xs" disabled={disabled || (!value.all && !value.codes.length)} onClick={() => onChange(tichTatCa(false))}>Bỏ chọn hết</button>
        </div>
      )}
      <div style={{ maxHeight, overflow: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 2, padding: 6, border: '1px solid var(--line-soft, #e3e8ee)', borderRadius: 6 }}>
        {shown.map((b) => (
          <label key={b.code} className="checkbox" style={chk}>
            <input type="checkbox" name={`${name}-cn`} value={b.code} checked={tich.has(b.code)} disabled={disabled} onChange={(e) => onChange(tichCuaHang(value, [b.code], e.target.checked, all))} /> {b.code} {b.name}
          </label>
        ))}
        {!shown.length && <span className="muted">{loading ? 'Đang tải cửa hàng…' : branches.length ? 'Không có cửa hàng khớp.' : 'Chưa có cửa hàng.'}</span>}
      </div>
      {showError && loi && <span className="mh-bad" style={{ color: 'var(--bad, #dc2626)' }}>{loi}.</span>}
    </div>
  );
}
