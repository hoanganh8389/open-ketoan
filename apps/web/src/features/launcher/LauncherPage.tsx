// [2026-11-06 12:20 AM Nguyễn Văn Thủy] MENU — Tổng quan khớp menu trái: lưới theo nhóm việc, thêm trang chủ nhóm (đóng góp)
/**
 * Trang chủ nhóm (/nhom/<key>): sơ đồ ít chữ (layout/so-do-nhom.ts) và hàng Tiện ích; nhóm không có quy trình (Danh mục, Hệ thống…)
 * là các mục dạng thẻ. Sơ đồ đầy đủ (phan-he/flows.tsx) và Trụ cột mở từ hàng Tiện ích (?xem=chi-tiet, ?xem=tru-cot).
 * Trang chủ phân hệ (/app/<key>) chỉ còn dùng cho module SDK; phân hệ lõi tự chuyển sang trang chủ nhóm.
 */
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Columns3, HelpCircle, LayoutGrid, ListChecks, Workflow } from 'lucide-react';
import type { MenuItem } from '@ketoan/contracts';
import { PageHeader } from '@/components/PageHeader';
import { HelpDrawer } from '@/components/HelpDrawer';
import { CanXuLyCard, SoDoNhom } from './SoDoNhom';
import { SO_DO, SO_DO_V2 } from '../../layout/so-do-nhom';
import { AN_DANG_PHAT_TRIEN, DANG_PHAT_TRIEN, moDuocNgoaiMenu } from '../../layout/menu-gon';
import { MODULES, isSection, moduleMenu } from '../../layout/menu';
import { useAppMenu } from '../../layout/useAppMenu';
import { ModuleIcon } from '../../phan-he/icons';
import { GonIcon } from '../../layout/SideNav';
import { useGonGroups } from '../../layout/useGon';
import { ChucNangPhanHe } from './ChucNangPhanHe';
import { Loading } from '@ketoan/ui-kit';
import { GROUP_FLOWS, MODULE_FLOWS } from '../../phan-he/flows';
// [2026-11-04 02:00 AM Johnny Chu - Chu Hoàng Anh] PHASE-026 — thẻ "Trụ cột" cạnh "Quy trình": phân hệ này dựa vào trụ cột nào của Core, đạt tới đâu (training cho kế toán, kim chỉ nam cho dev)
import { PillarMatrix } from '../system/PillarsPage';
import '@/components/quy-trinh/quy-trinh.css';
import { BanLamViecMua } from '../../phan-he/mua-hang/ban-lam-viec/BanLamViecMua';

export function ModuleHomePage() {
  const { key = '' } = useParams();
  const menu = useAppMenu();
  const [sp, setSp] = useSearchParams();
  const mod = MODULES.find((m) => m.key === key);
  const Flow = MODULE_FLOWS[key];
  const xem = sp.get('xem');
  const view = xem === 'tru-cot' ? 'pillars' : Flow && xem !== 'chuc-nang' ? 'flow' : 'all';
  // [2026-12-23 09:00 PM Nguyễn Văn Thủy] LOI-HDSD-#30 — "/" nay là Bàn làm việc: chữ liên kết theo tên màn mới (đóng góp)
  if (!mod) return <div className="card card-body">Không có phân hệ "{key}". <Link to="/">Về Bàn làm việc</Link></div>;
  const own = moduleMenu(menu, mod.key).filter((g) => g.children?.some((c) => c.path) || g.path);
  // Phân hệ chỉ một nhóm có các mục con (vd Danh mục: Tài khoản · Đối tượng · Mặt hàng…): mỗi mục con một thẻ cho dễ nhìn.
  const groups = own.length === 1 && own[0]!.children?.some(isSection)
    ? own[0]!.children!.reduce<MenuItem[]>((acc, c) => { if (isSection(c)) acc.push({ key: c.key, label: c.label, children: [] }); else if (acc.length) acc[acc.length - 1]!.children!.push(c); else acc.push({ key: `${own[0]!.key}-dau`, label: own[0]!.label, children: [c] }); return acc; }, []).filter((g) => g.children?.length)
    : own;
  return (
    <>
      <div className="module-home-head">
        <span className="launcher-icon small" style={{ background: `linear-gradient(135deg, ${mod.color}, ${mod.color}cc)` }}><ModuleIcon name={mod.icon} size={22} color="#fff" /></span>
        <div style={{ flex: 1 }}>
          <PageHeader title={mod.label} subtitle={mod.description} helpKey={Flow ? `${mod.key}-quy-trinh` : 'trang-chu'} />
        </div>
      </div>
      <div className="tabs module-home-tabs" role="tablist">
        {Flow && <button role="tab" className={`tab ${view === 'flow' ? 'active' : ''}`} onClick={() => setSp({}, { replace: true })}><Workflow size={14} style={{ verticalAlign: -2 }} /> Quy trình</button>}
        <button role="tab" className={`tab ${view === 'all' ? 'active' : ''}`} onClick={() => setSp(Flow ? { xem: 'chuc-nang' } : {}, { replace: true })}><LayoutGrid size={14} style={{ verticalAlign: -2 }} /> Tất cả chức năng</button>
        <button role="tab" className={`tab ${view === 'pillars' ? 'active' : ''}`} onClick={() => setSp({ xem: 'tru-cot' }, { replace: true })} title="Phân hệ này dựa vào trụ cột nào của Core và hôm nay đạt tới đâu"><Columns3 size={14} style={{ verticalAlign: -2 }} /> Trụ cột</button>
      </div>
      {view === 'pillars' ? <PillarMatrix module={mod.key} compact /> : view === 'flow' && Flow ? <Flow /> : <>
      {!groups.length && <div className="card card-body muted">Bạn chưa được cấp chức năng nào trong phân hệ này.</div>}
      <div className="module-home-grid">
        {groups.map((g) => (
          <div key={g.key} className="card module-home-card">
            <div className="module-home-card-head" style={{ borderColor: mod.color }}>{g.path ? <Link to={g.path}>{g.label}</Link> : g.label}</div>
            <div className="module-home-card-body">
              {(g.children ?? []).map((c) => (isSection(c) ? <div key={c.key} className="module-home-section">{c.label}</div>
                : c.path ? (
                  <Link key={c.key} to={c.path} className="module-home-item"><span>{c.label}</span>{c.code && <small>{c.code}</small>}</Link>
                ) : null))}
            </div>
          </div>
        ))}
      </div>
      </>}
    </>
  );
}

/** Nhóm mở thẳng Luồng chi tiết khi vào trang Quy trình. */
// [2026-11-17 Nguyễn Văn Thủy] Mua hàng / Bán hàng vào mở sơ đồ rút gọn V2; Luồng chi tiết là nút phụ (đóng góp)
const FLOW_FIRST: string[] = [];
/** Nhóm còn giữ sơ đồ rút gọn V1 để mở lại (?xem=rut-gon-v1). */
const CO_V1 = ['mua-hang'];

export function GroupHomePage() {
  const { key = '' } = useParams();
  const menu = useAppMenu();
  const [sp, setSp] = useSearchParams();
  const [help, setHelp] = useState(false);
  const groups = useGonGroups(menu);
  const g = groups.find((x) => x.key === key);
  // [2026-12-23 09:00 PM Nguyễn Văn Thủy] LOI-HDSD-#30 — "/" nay là Bàn làm việc: chữ liên kết theo tên màn mới (đóng góp)
  if (!g) return <div className="card card-body">Không có nhóm "{key}" hoặc bạn chưa được cấp chức năng nào trong nhóm này. <Link to="/">Về Bàn làm việc</Link></div>;
  const seen = new Set([...groups.flatMap((x) => [...x.sections, ...x.reports].flatMap((s) => s.items.map((i) => i.path!.split('?')[0]))), ...moDuocNgoaiMenu(menu)]);
  // [2026-11-13 02:55 PM Võ Hoàng] UX-14 — luồng chi tiết khoá theo nhóm menu (chữ chốt cap-nhat-ux/14) (đóng góp)
  const Flow = GROUP_FLOWS[g.key];
  // [2026-11-15 Nguyễn Văn Thủy] Mua hàng / Bán hàng: vào là mở Luồng chi tiết; sơ đồ rút gọn là nút phụ (?xem=rut-gon) (đóng góp)
  const flowFirst = Boolean(Flow) && FLOW_FIRST.includes(g.key);
  const xem = sp.get('xem') ?? (flowFirst ? 'chi-tiet' : null);
  const soDo = xem === 'rut-gon-v1' ? SO_DO[g.key] : SO_DO_V2[g.key] ?? SO_DO[g.key];
  const laV1 = xem === 'rut-gon-v1';
  const helpKey = Flow ? `${g.key}-quy-trinh` : 'trang-chu';
  const nutPhu = (
    <>
      {Flow && !flowFirst && <button type="button" onClick={() => setSp({ xem: 'chi-tiet' }, { replace: true })} title="Sơ đồ đầy đủ: từng bước phần mềm tự làm gì, việc cần làm"><Workflow size={16} /> Luồng chi tiết</button>}
      {flowFirst && xem !== 'chi-tiet' && <button type="button" onClick={() => setSp({}, { replace: true })} title="Sơ đồ đầy đủ: từng bước phần mềm tự làm gì, việc cần làm"><Workflow size={16} /> Luồng chi tiết</button>}
      {CO_V1.includes(g.key) && SO_DO_V2[g.key] && <button type="button" onClick={() => setSp(laV1 ? {} : { xem: 'rut-gon-v1' }, { replace: true })} title={laV1 ? 'Sơ đồ thẻ theo bước (mặc định)' : 'Sơ đồ icon kiểu cũ'}><LayoutGrid size={16} /> {laV1 ? 'Sơ đồ rút gọn v2' : 'Sơ đồ rút gọn v1'}</button>}
      {g.module && <button type="button" onClick={() => setSp({ xem: 'tru-cot' }, { replace: true })} title="Nhóm này dựa vào trụ cột nào của Core và hôm nay đạt tới đâu"><Columns3 size={16} /> Trụ cột</button>}
      <button type="button" onClick={() => setSp({ xem: 'chuc-nang' }, { replace: true })} title="Mọi chức năng của nhóm theo loại: chứng từ, danh mục, báo cáo, thiết lập"><ListChecks size={16} /> Chức năng</button>
      <button type="button" onClick={() => setHelp(true)}><HelpCircle size={16} /> Hướng dẫn</button>
    </>
  );
  const veSoDo = flowFirst
    ? <button type="button" className="btn btn-sm" style={{ marginBottom: 10 }} onClick={() => setSp({}, { replace: true })}><ArrowLeft size={14} /> Về luồng chi tiết</button>
    : <button type="button" className="btn btn-sm" style={{ marginBottom: 10 }} onClick={() => setSp({}, { replace: true })}><ArrowLeft size={14} /> {g.key === 'mua-hang' ? 'Về bàn làm việc' : 'Về sơ đồ'}</button>;
  // Thanh nút trên luồng chi tiết (nhóm mở luồng trước): xem rút gọn, trụ cột, hướng dẫn.
  const thanhLuong = (
    <div className="row" style={{ gap: 6, marginBottom: 10, flexWrap: 'wrap' }}>
      {soDo && <button type="button" className="btn btn-sm" onClick={() => setSp({ xem: 'rut-gon' }, { replace: true })} title="Chỉ các bước chính và báo cáo hay dùng"><LayoutGrid size={14} /> Sơ đồ rút gọn</button>}
      {g.module && <button type="button" className="btn btn-sm" onClick={() => setSp({ xem: 'tru-cot' }, { replace: true })}><Columns3 size={14} /> Trụ cột</button>}
      <button type="button" className="btn btn-sm" onClick={() => setSp({ xem: 'chuc-nang' }, { replace: true })}><ListChecks size={14} /> Chức năng</button>
      <button type="button" className="btn btn-sm" onClick={() => setHelp(true)}><HelpCircle size={14} /> Hướng dẫn</button>
    </div>
  );
  // [2026-11-20 Nguyễn Văn Thủy] UX MUA HÀNG GỌN — Mua hàng vào là Bàn làm việc; sơ đồ quy trình mở bằng nút (?xem=chi-tiet / so-do) (đóng góp)
  if (g.key === 'mua-hang' && !xem) {
    return <><BanLamViecMua g={g} canOpen={(p) => seen.has(p.split('?')[0]!)} onHelp={() => setHelp(true)} />{help && <HelpDrawer guideKey={helpKey} onClose={() => setHelp(false)} />}</>;
  }
  return (
    <>
      {xem === 'chuc-nang' ? <>{veSoDo}<ChucNangPhanHe g={g} /></>
        : xem === 'tru-cot' && g.module ? <>{veSoDo}<PillarMatrix module={g.module} compact /></>
        : xem === 'chi-tiet' && Flow ? <>{flowFirst ? thanhLuong : veSoDo}<Flow /></>
        : soDo ? (
          // Sơ đồ bên trái, báo cáo hay dùng của nhóm bên phải (bố cục trang Quy trình phổ biến).
          <div className={`sd-layout${g.reports.length || soDo.reports?.length ? "" : " no-bc"}`}>
            <div className="sd-main"><SoDoNhom soDo={soDo} canOpen={(p) => seen.has(p.split('?')[0]!)} extra={nutPhu} sections={g.sections} /></div>
            {(soDo.reports?.length || g.reports.length > 0) && (
              <div className="sd-phai">
              <aside className="card sd-bc">
                <b>Báo cáo</b>
                {soDo.reports
                  ? soDo.reports.filter((r) => (r.path ? seen.has(r.path) : !AN_DANG_PHAT_TRIEN)).map((r) => (r.path
                    ? <Link key={r.label} to={r.path}>{r.label}</Link>
                    : <span key={r.label} className="sd-bc-soon" title="Đang phát triển, sẽ có ở bản sau">{r.label} <small>{DANG_PHAT_TRIEN}</small></span>))
                  : g.reports.flatMap((s) => s.items).slice(0, 7).map((m) => <Link key={m.key} to={m.path!} title={m.code ? `${m.label} (${m.code})` : m.label}>{m.label}</Link>)}
                <Link className="sd-bc-all" to={`/bao-cao?nhom=${g.key}`}>Tất cả báo cáo ›</Link>
              </aside>
              {/* [2026-12-07 03:40 AM Nguyễn Văn Thủy] VD — việc dở của nhóm, dưới Báo cáo; không có việc thì không hiện (đóng góp) */}
              <CanXuLyCard soDo={soDo} />
              </div>
            )}
          </div>
        )
        : (
          <>
            <ChucNangPhanHe g={g} />
            <div className="card sd-links"><div>{nutPhu}</div></div>
          </>
        )}
      {help && <HelpDrawer guideKey={helpKey} onClose={() => setHelp(false)} />}
    </>
  );
}
