// [2026-12-12 07:00 AM Nguyễn Văn Thủy] TQHD — yêu cầu 15: Tổng quan hiện tiến độ hợp đồng mua trong năm — tổng giá trị hợp đồng cả năm,
// giá trị phân bổ từng chi nhánh, giá trị chi nhánh đã thực hiện (phiếu nhập − trả, chưa thuế, đã duyệt). Số lấy từ MH35 › Tiến độ (đóng góp)
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FileSignature, RefreshCw, Target, Truck } from 'lucide-react';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import { useBranches } from '@/components/filters';
import { Tile } from './TongQuanPage';

interface DonVi { branchCode: string; phanBo: number | null; keHoachNam: number | null; thucHien: number }
interface Dong { code: string; keHoachNam: number; keHoachDen: number; thucHien: number; muc: string; donVi: DonVi[] }
interface CotCn { code: string; ten: string; phanBo: number; thucHien: number }

const LINK = '/mua-hang/thuc-hien-hop-dong?xem=tien-do';
const TOI_DA = 8;

export function TienDoHopDongMua() {
  const nam = new Date().getFullYear();
  const now = new Date();
  const to = `${nam}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const q = useQuery({ queryKey: ['tq', 'tien-do-hd', to], retry: false, staleTime: 60_000, queryFn: () => api.get<Dong[]>('/api/v1/purchase/contract-progress', { from: `${nam}-01-01`, to }) });
  const { data: dsCn = [] } = useBranches();
  const [hover, setHover] = useState<string | null>(null);
  const ds = q.data ?? [];
  const tong = useMemo(() => {
    const giaTri = ds.reduce((s, d) => s + d.keHoachNam, 0);
    const den = ds.reduce((s, d) => s + d.keHoachDen, 0);
    const th = ds.reduce((s, d) => s + d.thucHien, 0);
    const cham = ds.filter((d) => d.muc === 'cham').length;
    const m = new Map<string, CotCn>();
    for (const d of ds) for (const v of d.donVi) {
      const x = m.get(v.branchCode) ?? { code: v.branchCode, ten: dsCn.find((b) => b.code === v.branchCode)?.name ?? v.branchCode, phanBo: 0, thucHien: 0 };
      x.phanBo += v.keHoachNam ?? 0; x.thucHien += v.thucHien; m.set(v.branchCode, x);
    }
    const cn = [...m.values()].sort((a, b) => b.phanBo - a.phanBo || b.thucHien - a.thucHien);
    const daPhanBo = cn.reduce((s, c) => s + c.phanBo, 0);
    const hien = cn.slice(0, TOI_DA);
    const con = cn.slice(TOI_DA);
    if (con.length) hien.push({ code: '~khac', ten: `${con.length} chi nhánh khác`, phanBo: con.reduce((s, c) => s + c.phanBo, 0), thucHien: con.reduce((s, c) => s + c.thucHien, 0) });
    return { giaTri, den, th, cham, cn: hien, chuaPhanBo: Math.max(0, giaTri - daPhanBo) };
  }, [ds, dsCn]);
  // Không có quyền xem / chưa có hợp đồng có giá trị trong năm: không chiếm chỗ trên Tổng quan
  if (q.isError || (q.data && !ds.length)) return null;
  const max = Math.max(1, ...tong.cn.map((c) => Math.max(c.phanBo, c.thucHien)));
  const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 1000) / 10}%`.replace('.', ',') : '—');
  return (
    <section className="card tq-card">
      <div className="tq-head">
        <h3>Tiến độ hợp đồng mua <small>năm {nam} · {ds.length} hợp đồng · chưa thuế, VND</small></h3>
        <button type="button" className="tq-icon" title="Tải lại" onClick={() => void q.refetch()}><RefreshCw size={15} /></button>
      </div>
      <div className="tq-tiles">
        <Tile icon={FileSignature} label="Giá trị hợp đồng cả năm" value={q.data ? tong.giaTri : null} hint="Tổng kế hoạch trong năm của các hợp đồng mua còn hiệu lực (theo kỳ tháng / quý của hợp đồng)" path={LINK} />
        <Tile icon={Target} label="Kế hoạch đến nay" value={q.data ? tong.den : null} hint="Phần kế hoạch năm tính đến hôm nay" path={LINK} />
        <Tile icon={Truck} label={`Đã thực hiện · ${pct(tong.th, tong.den)}`} value={q.data ? tong.th : null} hint={`Phiếu nhập − trả theo hợp đồng, đã duyệt, chưa thuế · ${pct(tong.th, tong.den)} kế hoạch đến nay${tong.cham ? ` · ${tong.cham} hợp đồng chậm` : ''}`} path={LINK} strong />
      </div>
      {tong.cn.length > 0 && (
        <div className="tq-hd-cn">
          <div className="tq-chart-title"><b>Theo chi nhánh</b>
            <span className="tq-hd-chu"><i className="tq-hd-o pb" /> Phân bổ cả năm <i className="tq-hd-o th" /> Đã thực hiện{tong.chuaPhanBo > 0 ? ` · chưa phân bổ ${money(tong.chuaPhanBo)}` : ''}</span></div>
          {tong.cn.map((c) => (
            <div key={c.code} className={`tq-hd-dong${hover === c.code ? ' on' : ''}`} onMouseEnter={() => setHover(c.code)} onMouseLeave={() => setHover(null)}
              title={`${c.ten}\nPhân bổ cả năm: ${money(c.phanBo)}\nĐã thực hiện: ${money(c.thucHien)} (${pct(c.thucHien, c.phanBo)} phân bổ)`}>
              <span className="tq-hd-ten">{c.ten}</span>
              <span className="tq-hd-thanh">
                <i className="pb" style={{ width: `${(c.phanBo / max) * 100}%` }} />
                <i className="th" style={{ width: `${(c.thucHien / max) * 100}%` }} />
              </span>
              <span className="tq-hd-so">{money(c.thucHien)} <small>/ {c.phanBo ? money(c.phanBo) : 'chưa phân bổ'}</small></span>
              <span className="tq-hd-pct">{pct(c.thucHien, c.phanBo)}</span>
            </div>
          ))}
        </div>
      )}
      <Link to={LINK} className="tq-more"><FileSignature size={14} /> Xem tiến độ từng hợp đồng</Link>
    </section>
  );
}
