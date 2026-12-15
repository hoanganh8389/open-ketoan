// [2026-12-11 02:00 PM Nguyễn Văn Thủy] HDKH — kế hoạch giá trị hợp đồng theo tháng / quý: bảng kỳ chia đều sẵn, gõ đè kỳ nào thì phần còn lại chia đều
// các kỳ khác; "Chia đều lại" bỏ mọi số sửa tay. MH35 › Tiến độ so thực hiện với kế hoạch này (đóng góp)
import { keHoachHopDong } from '@bizcity/mua-hang-domain';
import { Field, NumInput } from '@/components/ui';
import { vnd, type ContractInput } from '../du-lieu';

export function KeHoachGiaTri({ v, set, khoa }: { v: ContractInput; set: (p: Partial<ContractInput>) => void; khoa?: boolean }) {
  const giaTri = v.value ?? 0;
  const du = giaTri > 0 && v.startDate && v.endDate && v.endDate >= v.startDate;
  const kieu = v.planMode === 'quarter' ? 'quarter' : 'month';
  const sua = v.planValues ?? {};
  const kh = du ? keHoachHopDong(giaTri, v.startDate!, v.endDate!, kieu, v.planMode ? sua : {}) : [];
  const tong = kh.reduce((s, k) => s + k.keHoach, 0);
  const coSua = kh.some((k) => k.suaTay);
  const lech = Math.round(tong - giaTri);
  return (<>
    <Field label="Kế hoạch giá trị" tip="Giá trị hợp đồng chia theo kỳ trong hiệu lực — Tình hình thực hiện hợp đồng (MH35 › Tiến độ) so số đã nhận với kế hoạch đến ngày">
      <select className="select input" disabled={khoa} value={kieu} onChange={(e) => set({ planMode: e.target.value === 'quarter' ? 'quarter' : '', planValues: {} })}>
        <option value="month">Chia theo tháng</option><option value="quarter">Chia theo quý</option>
      </select>
    </Field>
    {du && <div className="full hd-kh">
      <div className="row" style={{ gap: 8, alignItems: 'center', marginBottom: 4, fontSize: 12.5 }}>
        <span className="muted">{kh.length} kỳ · chia đều theo số ngày; gõ đè số của kỳ nào thì phần còn lại chia đều cho các kỳ khác</span>
        <span style={{ flex: 1 }} />
        {lech !== 0 && <span className="mh-warn" title="Tổng các kỳ sửa tay khác giá trị hợp đồng">Tổng kỳ lệch {vnd(lech)}</span>}
        {coSua && !khoa && <button type="button" className="btn btn-xs" onClick={() => set({ planMode: v.planMode === 'quarter' ? 'quarter' : '', planValues: {} })}>Chia đều lại</button>}
      </div>
      <div className="hd-kh-luoi">
        {kh.map((k) => (
          <label key={k.ky} className={`hd-kh-o${k.suaTay ? ' sua' : ''}`} title={`${k.tu.split('-').reverse().join('/')} → ${k.den.split('-').reverse().join('/')}${k.suaTay ? ' · đã sửa tay' : ' · chia đều'}`}>
            <span>{k.nhan}</span>
            <NumInput value={k.keHoach} decimals={0} disabled={khoa} onChange={(n) => set({ planMode: v.planMode === 'quarter' ? 'quarter' : 'month', planValues: { ...sua, [k.ky]: Math.max(0, n ?? 0) } })} />
          </label>))}
      </div>
    </div>}
  </>);
}
