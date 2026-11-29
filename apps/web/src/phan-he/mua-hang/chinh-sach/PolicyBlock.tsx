// [2026-11-18 Nguyễn Văn Thủy] bảng chính sách của một NCC / một hợp đồng — dùng chung cho khung hợp đồng (tách từ hồ sơ NCC) (đóng góp)
import { useState, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { POLICY_LABEL, type Policy, type PolicyKind } from '@bizcity/mua-hang-domain';
import { scopeBranches } from '@bizcity/mua-hang-domain';
import { ruleText } from './quyTac';
import { today } from '../du-lieu';
import { dmy } from '../chung';

/** Nhóm loại chính sách theo thẻ của khung hợp đồng. */
/** Mọi loại khai được trong hợp đồng / ngoài hợp đồng. */
export const CONTRACT_KINDS: PolicyKind[] = ['trade_discount', 'item_discount', 'qty_tier', 'payment_discount', 'promo_gift', 'gift_budget', 'period_rebate', 'target_rebate', 'stage_rebate', 'supply_target', 'payment_term', 'credit_limit', 'lot_tracking'];
export const POLICY_GROUPS = {
  'chiet-khau': ['trade_discount', 'item_discount', 'qty_tier', 'payment_discount', 'promo_gift', 'gift_budget'],
  thuong: ['period_rebate', 'target_rebate', 'stage_rebate', 'supply_target'],
  'dieu-khoan': ['payment_term', 'credit_limit', 'lot_tracking'],
} satisfies Record<string, PolicyKind[]>;

export function PolicyBlock({ hint, policies, kinds, onAdd, onEdit }: { hint?: ReactNode; policies: Policy[]; kinds: PolicyKind[]; onAdd: (k: PolicyKind, kinds: PolicyKind[]) => void; onEdit: (p: Policy) => void }) {
  const [find, setFind] = useState('');
  // [2026-11-30 03:00 AM Nguyễn Văn Thủy] GĐ14 tài liệu 31 §2.1: nhiều chính sách — lọc theo loại + tình trạng (mặc định còn hiệu lực) (đóng góp)
  const [loai, setLoai] = useState<PolicyKind | ''>('');
  const [conHl, setConHl] = useState(true);
  const all = policies.filter((p) => kinds.includes(p.kind));
  const now0 = today();
  const het = (p: Policy) => !p.isActive || Boolean(p.validTo && p.validTo < now0);
  const soLoai = kinds.map((k) => [k, all.filter((p) => p.kind === k).length] as const).filter(([, n]) => n > 0);
  const rows = all.filter((p) => (!loai || p.kind === loai) && (!conHl || !het(p))).filter((p) => !find || `${POLICY_LABEL[p.kind]} ${ruleText(p)} ${p.code} ${p.name} ${p.scope.sku ?? ''}`.toLowerCase().includes(find.toLowerCase())).sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind) || (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  const now = today();
  return (
    <div style={{ marginBottom: 12 }}>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
        {/* Nhiều loại: một ô "+ Thêm chính sách" chọn loại (gọn); ít loại: mỗi loại một nút. */}
        {kinds.length > 4
          ? <select className="select input" style={{ width: 260 }} value="" onChange={(e) => e.target.value && onAdd(e.target.value as PolicyKind, kinds)}><option value="">+ Thêm chính sách…</option>{kinds.map((k) => <option key={k} value={k}>{POLICY_LABEL[k]}</option>)}</select>
          : kinds.map((k) => <button key={k} className="btn btn-sm" onClick={() => onAdd(k, kinds)}><Plus size={13} /> {POLICY_LABEL[k]}</button>)}
        {hint && <span className="muted" style={{ fontSize: 12 }}>{hint}</span>}
      </div>
      {all.length > 0 && <div className="row" style={{ gap: 6, marginBottom: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        {soLoai.length > 1 && <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>{[['', `Tất cả (${all.length})`] as const, ...soLoai.map(([k, n]) => [k, `${POLICY_LABEL[k]} (${n})`] as const)].map(([k, l]) => <button key={k || 'all'} type="button" className={`btn btn-xs ${loai === k ? 'btn-primary' : ''}`} onClick={() => setLoai(k)}>{l}</button>)}</div>}
        {all.some(het) && <label className="checkbox" style={{ fontSize: 12 }} title="Bỏ chọn để xem cả chính sách đã tắt / hết hiệu lực"><input type="checkbox" checked={conHl} onChange={(e) => setConHl(e.target.checked)} /> Chỉ chính sách còn hiệu lực</label>}
        {all.length > 5 && <input className="input" style={{ width: 240 }} placeholder="Tìm: nội dung, mã" value={find} onChange={(e) => setFind(e.target.value)} />}
        <span className="muted" style={{ fontSize: 12 }}>{rows.length} / {all.length} chính sách</span></div>}
      <div className="scroll-box" style={{ maxHeight: 460 }}>
      <table className="mh-mini">
        <thead><tr><th>STT</th><th>Loại</th><th>Nội dung</th><th>Phạm vi</th><th>Hiệu lực</th><th>Trạng thái</th><th>Mã</th><th>Người tạo · ngày giờ</th><th>Sửa lần cuối</th><th /></tr></thead>
        <tbody>
          {rows.map((p, i) => {
            const st = !p.isActive ? 'Tắt' : p.validTo && p.validTo < now ? 'Hết hiệu lực' : 'Đang áp dụng';
            return (
              <tr key={p.id} onDoubleClick={() => onEdit(p)} style={{ cursor: 'pointer' }} className={st === 'Đang áp dụng' ? '' : 'muted'}>
                <td>{i + 1}</td><td>{POLICY_LABEL[p.kind]}</td><td style={{ fontSize: 12.5 }}>{ruleText(p)}</td>
                <td>{[p.scope.sku && `Mã ${p.scope.sku}`, scopeBranches(p.scope).join(', '), p.scope.brandCode && `Nhãn ${p.scope.brandCode}`].filter(Boolean).join(' · ') || 'Mọi mã, mọi chi nhánh'}</td>
                <td>{dmy(p.validFrom) || '—'} → {dmy(p.validTo) || '…'}</td>
                <td><span className={`badge ${st === 'Đang áp dụng' ? 'badge-ok' : 'badge-gray'}`}>{st}</span></td>
                <td className="mono" style={{ fontSize: 11 }}>{p.code}</td>
                <td style={{ fontSize: 11.5 }}>{p.createdBy || '—'} · {p.createdAt ? new Date(p.createdAt).toLocaleString('vi-VN', { hour12: false }) : ''}</td>
                <td style={{ fontSize: 11.5 }}>{p.updatedBy || '—'} · {p.updatedAt ? new Date(p.updatedAt).toLocaleString('vi-VN', { hour12: false }) : ''}</td>
                <td><button className="btn btn-xs" onClick={() => onEdit(p)}>Sửa</button></td>
              </tr>
            );
          })}
          {!rows.length && <tr><td colSpan={9} className="muted">{all.length ? 'Không có chính sách khớp bộ lọc.' : 'Chưa thiết lập — chọn "+ Thêm chính sách" bên trên (có mẫu nhanh, mã tự đặt).'}</td></tr>}
        </tbody>
      </table>
      </div>
    </div>
  );
}

