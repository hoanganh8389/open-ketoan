// [2026-12-23 04:20 AM Nguyễn Văn Thủy] BL-25 — Bàn làm việc: "Bạn phụ trách trong luồng ERP" — bước của Sơ đồ ERP thuộc quyền tôi ở chi nhánh đang làm (đóng góp)
/**
 * Một dải gọn trên Bàn làm việc: mỗi bước của luồng ERP (luong-erp.ts) mà việc chính thuộc quyền của tôi, theo thứ tự làn × giai đoạn,
 * tô màu làn. Bấm bước để mở màn; "Sơ đồ ERP" mở cả luồng. Quyền tính tại chi nhánh đang làm (quyenTai), giống HT12.
 */
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Workflow } from 'lucide-react';
import { useT } from '@bizcity/web-shell/i18n';
import { useAuth } from '@/lib/auth';
import { quyenTai } from '@/lib/ghe';
import { useWorkBranch } from '@/lib/workBranch';
import { LANES, STEPS } from './luong-erp';
import './so-do-erp.css';

export function LuongCuaToi() {
  const { t } = useT();
  const { user } = useAuth();
  const cn = useWorkBranch();
  const buoc = useMemo(() => {
    if (!user) return [];
    const co = quyenTai({ permissions: user.permissions, theoChiNhanh: user.theoChiNhanh, camTheoChiNhanh: user.camTheoChiNhanh }, cn);
    const lane = new Map(LANES.map((l, i) => [l.id, { ...l, i }]));
    return STEPS.filter((s) => s.perm && s.path && co(s.perm))
      .map((s) => ({ ...s, color: lane.get(s.lane)!.color, order: lane.get(s.lane)!.i * 10 + s.stage }))
      .sort((a, b) => a.order - b.order);
  }, [user, cn]);
  return (
    <section className="blv-khoi blv-luong" title={t('ketoan:erp.my_flow_title')}>
      <h3><Workflow size={15} /> {t('ketoan:erp.my_flow')} <Link to="/so-do-erp" className="blv-luong-mo">{t('ketoan:erp.open_map')}</Link></h3>
      {!buoc.length ? <div className="muted">{t('ketoan:erp.my_flow_none')}</div> : (
        <div className="blv-luong-ds">
          {LANES.map((l) => ({ l, ds: buoc.filter((s) => s.lane === l.id) })).filter((x) => x.ds.length).map(({ l, ds }) => (
            <div key={l.id} className="blv-luong-lan" style={{ ['--lane' as string]: l.color }}>
              <b className="blv-luong-ten">{l.label}</b>
              {ds.map((s, i) => (
                <Link key={s.id} to={s.path!} className="blv-luong-buoc" title={s.desc}>{i > 0 ? <span className="blv-luong-mui" aria-hidden>›</span> : null}{s.label}</Link>
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
