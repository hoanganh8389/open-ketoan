// [2026-12-21 08:10 PM kiennt] BL-01 — trống thì ba câu khác nhau (hết việc / chưa có phân công / chưa đọc đủ nguồn) bằng State của lõi; khối Nguồn việc đã đọc (FR34, UAT34) (đóng góp)
// [2026-12-21 10:30 AM kiennt] BL-17 — năm thẻ việc theo ghế (Cần làm / Chờ duyệt / Chờ người khác / Bị trả lại / Quá hạn), số trên thẻ = số dòng (đóng góp)
// [2026-11-06 01:30 AM Nguyễn Văn Thủy] MENU — bảng Nghiệp vụ cần xử lý: việc của nhóm đang làm trước, nhóm khác sau (đóng góp)
import { useState } from 'react';
import { State } from '@bizcity/web-shell/ui-kit';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { money } from '@/lib/format';
import type { GonGroup } from '../menu-gon';
import { GHE_GROUPS, GROUPS_WITH_SOURCE, viecOf, type Ghe, type GheGroup, useGhe, useViec, type Viec, type ViecLevel } from './useViec';
import { NHAN, nghiaLa, viecTrong, type NguonViec, type Trong } from './nguonViec';
import { useT } from '@bizcity/web-shell/i18n';

const ICON: Record<ViecLevel, typeof Info> = { error: AlertCircle, warn: AlertTriangle, info: Info };

/** Một dòng việc, dùng chung cho bảng Nghiệp vụ cần xử lý và bảng Trợ lý. */
export function ViecRow({ v, onGo }: { v: Viec; onGo: () => void }) {
  const navigate = useNavigate();
  const Icon = ICON[v.level];
  return (
    <button type="button" className={`rail-viec ${v.level}`} title={`Mở màn xử lý: ${v.text}`} onClick={() => { navigate(v.path); onGo(); }}>
      <Icon size={16} />
      <span className="rail-viec-text">{v.text}{v.amount ? <small>{money(v.amount)}</small> : null}</span>
      <b>{v.count}</b>
    </button>
  );
}

/** Việc theo ghế: năm thẻ, số trên thẻ đúng bằng số dòng của thẻ; "Quá hạn" lọc từ các thẻ khác (hạn xử lý có sau L1-07). */
export function GheTabs({ ghe, onGo }: { ghe: Ghe; onGo: () => void }) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<GheGroup>(() => GHE_GROUPS.find((g) => ghe.counts[g.key] > 0)?.key ?? 'todo');
  const list = ghe.tasks[tab];
  return (
    <div>
      <div className="rail-sec-head" role="tablist" aria-label="Việc của tôi">
        {GHE_GROUPS.map((g) => (
          <button key={g.key} type="button" role="tab" className="rail-link" aria-selected={tab === g.key} aria-pressed={tab === g.key} onClick={() => setTab(g.key)}>
            {tab === g.key ? <b>{g.label} ({ghe.counts[g.key]})</b> : `${g.label} (${ghe.counts[g.key]})`}
          </button>
        ))}
      </div>
      {list.map((x) => (
        <button key={x.key} type="button" className={`rail-viec ${tab === 'overdue' || tab === 'returned' ? 'warn' : 'info'}`} title={`Mở màn xử lý: ${x.action} ${x.docNo}`} onClick={() => { navigate(x.path); onGo(); }}>
          <Info size={16} />
          <span className="rail-viec-text">{x.action} · {x.docNo}<small>Chi nhánh {x.branchCode || '—'}</small></span>
        </button>
      ))}
      {!list.length && <div className="rail-empty">Không có việc ở thẻ này</div>}
    </div>
  );
}

/** Danh sách việc trống: hết việc, chưa có phân công hiệu lực, hay chưa đọc đủ nguồn — không bao giờ gộp làm một câu "Không có việc". */
export function ViecTrong({ trong }: { trong: Trong }) {
  if (trong.kind === 'loading') return <State kind="loading" title={trong.title} />;
  return <div className="rail-empty"><State kind={trong.kind === 'partial' ? 'empty' : trong.kind} title={trong.title} desc={trong.desc} /></div>;
}

/** Bảng Nguồn việc đã đọc: từng nguồn, trạng thái, nghĩa là. Nguồn máy chủ không có (404) không hiện. */
export function NguonDaDoc({ nguon }: { nguon: NguonViec[] }) {
  const co = nguon.filter((n) => n.state !== 'absent');
  return (
    <div className="rail-nguon">
      <div className="rail-sec-head muted"><b>Nguồn việc đã đọc</b></div>
      {co.map((n) => {
        const nhan = NHAN[n.state as keyof typeof NHAN];
        return (
          <div key={n.key} className="rail-nguon-row" data-nguon={n.key} style={{ padding: '4px 8px' }}>
            <span>{n.label}</span> <span className={`badge badge-${nhan.tone}`}>{nhan.label}</span>
            <small className="muted"> {nghiaLa(n)}</small>
          </div>
        );
      })}
    </div>
  );
}

export function ViecPanel({ items, loading, group, groups, onRefresh, onGo }: { items: Viec[]; loading: boolean; group?: GonGroup; groups: GonGroup[]; onRefresh: () => void; onGo: () => void }) {
  // [2026-12-15 02:15 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-25: chữ trơn qua t() (máy đổi bằng i18n-convert; chữ vi không đổi)
  const { t } = useT();
  const ghe = useGhe();
  const { nguon, coQuyen } = useViec();
  const chuaDu = !coQuyen || nguon.some((n) => n.state !== 'ok' && n.state !== 'absent');
  // Nguồn chưa đủ thì bảng nguồn tự mở; bấm để ẩn / hiện.
  const [chonMo, setChonMo] = useState<boolean | null>(null);
  const moNguon = chonMo ?? chuaDu;
  const mine = viecOf(items, group?.key);
  const others = group ? groups.filter((g) => g.key !== group.key).map((g) => ({ g, list: viecOf(items, g.key).filter((v) => !v.groups.includes(group.key)) })).filter((x) => x.list.length) : [];
  const shown = new Set<string>();
  return (
    <div className="rail-scroll">
      <div className="rail-sec-head">
        <b>{group ? group.label : 'Tất cả nhóm'}</b>
        <button type="button" className="rail-mini" title={t('ketoan:action.reload')} onClick={onRefresh}><RefreshCw size={14} /></button>
      </div>
      {ghe && <GheTabs ghe={ghe} onGo={onGo} />}
      {mine.map((v) => <ViecRow key={v.key} v={v} onGo={onGo} />)}
      {!mine.length && !loading && (group && !GROUPS_WITH_SOURCE.has(group.key)
        ? <div className="rail-empty"><CheckCircle2 size={28} />{`Nhóm ${group.label} chưa có nhắc việc`}</div>
        : <ViecTrong trong={viecTrong({ coQuyen, nguon })} />)}
      {others.map(({ g, list }) => {
        const rest = list.filter((v) => !shown.has(v.key));
        rest.forEach((v) => shown.add(v.key));
        return rest.length > 0 && (
          <div key={g.key}>
            <div className="rail-sec-head muted"><b>{g.label}</b></div>
            {rest.map((v) => <ViecRow key={v.key} v={v} onGo={onGo} />)}
          </div>
        );
      })}
      <button type="button" className="rail-link" aria-expanded={moNguon} onClick={() => setChonMo(!moNguon)}>{moNguon ? 'Ẩn nguồn việc' : 'Xem nguồn việc đã đọc'}</button>
      {moNguon && <NguonDaDoc nguon={nguon} />}
    </div>
  );
}
