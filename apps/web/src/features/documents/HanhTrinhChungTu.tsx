// [2026-12-06 10:00 PM Nguyễn Văn Thủy] VD — HÀNH TRÌNH CHỨNG TỪ: cây cha – con thụt lề, nhìn một chỗ thấy phiếu nào sinh từ phiếu nào (docs/nghiep-vu/41 §7) (đóng góp)
/**
 * Dữ liệu: GET /api/v1/business-documents/journey — chứng từ trong bộ lọc + mọi chứng từ cha / con nối với nó, kèm cạnh cha → con.
 * Một chứng từ có nhiều cha (phiếu chi trả cho hai hoá đơn) thì nằm dưới cha chính (thứ tự: lập từ → sinh từ → đính vào → thanh toán cho →
 * điều chỉnh → thay thế → đảo → áp hợp đồng), các cha còn lại ghi ở cột "Liên quan khác".
 * Chứng từ ngoài bộ lọc (kỳ, loại…) vẫn hiện để đủ hành trình, chữ nhạt.
 */
import { useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { api, errorText } from '@/lib/api';
import { Empty, ErrorBox, Loading } from '@/components/ui';
import { num } from '@/lib/format';

type Status = 'draft' | 'pending' | 'approved' | 'in_progress' | 'done' | 'cancelled';
interface Doc {
  docRef: string; docType: string; docNo: string; docDate: string | null; branchCode: string; partnerRef: string; partnerName: string;
  title: string; total: number; statusRaw: string; status: Status; createdBy: string;
}
export interface Journey { items: Doc[]; edges: { parent: string; child: string; role: string }[]; seeds: string[]; truncated: boolean }

// [2026-12-07 Nguyễn Văn Thủy] VD — tên loại chứng từ theo thuật ngữ chuẩn (docs/cap-nhat-ux/16); sổ lưu tên cũ, chỉ đổi lúc hiển thị (đóng góp)
const TEN_CHUAN: Record<string, string> = {
  'finance.bank_receipt': 'Thu tiền gửi', 'finance.bank_payment': 'Uỷ nhiệm chi', 'finance.transfer': 'Chuyển tiền nội bộ',
  'inventory.receipt': 'Mua hàng nhập kho', 'purchase.cost': 'Mua dịch vụ', 'asset.increase': 'Ghi tăng tài sản', 'asset.decrease': 'Ghi giảm tài sản',
  'stock.receipt': 'Phiếu nhập kho', 'stock.issue': 'Phiếu xuất kho', 'inventory.opening': 'Tồn kho đầu kỳ', // [2026-12-31 12:01 PM Nguyễn Văn Thủy] TON-DAU — 0281 (đóng góp) 'inventory.issue': 'Trả hàng / xuất kho khác',
};
/** Tên hiển thị của loại chứng từ: tên chuẩn nếu có, không thì tên sổ đang lưu. */
export const tenLoai = (d: { docType: string; title: string }) => TEN_CHUAN[d.docType] ?? d.title;
const STATUS_TEXT: Record<Status, string> = { draft: 'Nháp', pending: 'Chờ duyệt', approved: 'Đã duyệt', in_progress: 'Đang thực hiện', done: 'Hoàn tất', cancelled: 'Đã huỷ' };
const STATUS_CLASS: Record<Status, string> = { draft: 'muted', pending: 'text-warn', approved: 'text-ok', in_progress: 'text-warn', done: 'text-ok', cancelled: 'text-bad' };
/** Quan hệ nhìn từ chứng từ con tới cha. */
const ROLE_TEXT: Record<string, string> = {
  // [2026-12-19 11:23 PM Johnny Chu - Chu Hoàng Anh] PHASE-048 — S048-14: vai returns (phiếu trả phần nhận thiếu → phiếu chuyển gốc, 0255)
  returns: 'Trả hàng của',
  source: 'Lập từ', ledger: 'Sinh từ', attachesTo: 'Đính vào', settles: 'Thanh toán cho', adjusts: 'Điều chỉnh cho', replaces: 'Thay thế', reverses: 'Đảo', applies: 'Áp dụng',
};
const ROLE_ORDER = ['source', 'returns', 'ledger', 'attachesTo', 'settles', 'adjusts', 'replaces', 'reverses', 'applies'];
const rank = (role: string) => { const i = ROLE_ORDER.indexOf(role); return i < 0 ? 99 : i; };
const byDate = (a: Doc, b: Doc) => (a.docDate ?? '').localeCompare(b.docDate ?? '') || a.docNo.localeCompare(b.docNo);
/** Cây có nhiều hơn số con này thì mở ra mới thấy con. */
const GOM_TU = 8;

interface Node { doc: Doc; role: string | null; children: Node[]; others: { ref: string; role: string }[]; size: number; last: string }

export function buildForest(j: Journey): Node[] {
  const docs = new Map(j.items.map((d) => [d.docRef, d]));
  const parentsOf = new Map<string, { ref: string; role: string }[]>();
  for (const e of j.edges) parentsOf.set(e.child, [...(parentsOf.get(e.child) ?? []), { ref: e.parent, role: e.role }]);
  const primary = new Map<string, { ref: string; role: string }>();
  const isAncestor = (anc: string, of: string) => { // anc có phải tổ tiên (theo cha chính) của of không
    for (let x: string | undefined = of, n = 0; x && n < 50; x = primary.get(x)?.ref, n++) if (x === anc) return true;
    return false;
  };
  for (const [child, ps] of parentsOf) {
    const sorted = [...ps].sort((a, b) => rank(a.role) - rank(b.role) || byDate(docs.get(a.ref)!, docs.get(b.ref)!));
    const pick = sorted.find((p) => docs.has(p.ref) && !isAncestor(child, p.ref));
    if (pick) primary.set(child, pick);
  }
  const kids = new Map<string, string[]>();
  for (const [c, p] of primary) kids.set(p.ref, [...(kids.get(p.ref) ?? []), c]);
  const make = (ref: string, role: string | null): Node => {
    const children = (kids.get(ref) ?? []).map((c) => make(c, primary.get(c)!.role)).sort((a, b) => byDate(a.doc, b.doc));
    const doc = docs.get(ref)!;
    const others = (parentsOf.get(ref) ?? []).filter((p) => p.ref !== primary.get(ref)?.ref && docs.has(p.ref));
    return { doc, role, children, others, size: 1 + children.reduce((s, c) => s + c.size, 0),
      last: [doc.docDate ?? '', ...children.map((c) => c.last)].sort().at(-1)! };
  };
  return [...docs.keys()].filter((r) => !primary.has(r)).map((r) => make(r, null))
    .sort((a, b) => b.last.localeCompare(a.last) || b.doc.docNo.localeCompare(a.doc.docNo));
}

export function HanhTrinhChungTu({ params, onOpen }: { params: Record<string, string | number>; onOpen: (ref: string) => void }) {
  const q = useQuery({
    queryKey: ['business-documents-journey', params],
    queryFn: () => api.get<Journey>('/api/v1/business-documents/journey', params),
    placeholderData: keepPreviousData,
  });
  const [anRieng, setAnRieng] = useState(true);
  const [mo, setMo] = useState<Record<string, boolean>>({});
  const forest = useMemo(() => (q.data ? buildForest(q.data) : []), [q.data]);
  const seeds = useMemo(() => new Set(q.data?.seeds ?? []), [q.data]);
  const docs = useMemo(() => new Map((q.data?.items ?? []).map((d) => [d.docRef, d])), [q.data]);
  const coLienQuan = forest.filter((n) => n.size > 1);
  const rieng = forest.length - coLienQuan.length;
  const shown = anRieng ? coLienQuan : forest;
  const isOpen = (n: Node) => mo[n.doc.docRef] ?? n.children.length <= GOM_TU;
  const setAll = (v: boolean) => { const m: Record<string, boolean> = {}; const walk = (n: Node) => { if (n.children.length) { m[n.doc.docRef] = v; n.children.forEach(walk); } }; shown.forEach(walk); setMo(m); };

  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={errorText(q.error)} />;

  const rows: JSX.Element[] = [];
  const draw = (n: Node, depth: number, path: string) => {
    const d = n.doc;
    const ngoai = !seeds.has(d.docRef);
    const open = isOpen(n);
    rows.push(
      <tr key={path} className={`htct-row${ngoai ? ' htct-ngoai' : ''}${depth === 0 ? ' htct-goc' : ''}`} onClick={() => onOpen(d.docRef)}
        title={ngoai ? 'Ngoài bộ lọc — hiện để đủ hành trình' : 'Bấm để xem chi tiết chứng từ'}>
        <td>
          <div className="htct-cell" style={{ paddingLeft: depth * 22 }}>
            {n.children.length ? (
              <button type="button" className="htct-toggle" onClick={(e) => { e.stopPropagation(); setMo((m) => ({ ...m, [d.docRef]: !open })); }}
                title={open ? 'Thu gọn' : `Mở ${n.children.length} chứng từ con`}>{open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</button>
            ) : <span className="htct-toggle" />}
            {depth > 0 && n.role ? <span className="htct-role" title="Quan hệ với chứng từ ngay trên">{ROLE_TEXT[n.role] ?? n.role}</span> : null}
            <b>{tenLoai(d)}</b> <span className="mono">{d.docNo || '—'}</span>
            {!open && n.children.length ? <span className="muted"> · {n.size - 1} chứng từ con</span> : null}
          </div>
        </td>
        <td>{d.docDate ?? '—'}</td>
        <td className="htct-dt" title={d.partnerRef}>{d.partnerName || d.partnerRef || ''}</td>
        <td className="num">{d.total ? num(d.total) : ''}</td>
        <td><span className={STATUS_CLASS[d.status]} title={d.statusRaw}>{STATUS_TEXT[d.status]}</span></td>
        <td className="muted htct-khac">{n.others.map((o) => `${ROLE_TEXT[o.role] ?? o.role} ${docs.get(o.ref)?.docNo ?? ''}`).join(' · ')}</td>
      </tr>,
    );
    if (open) n.children.forEach((c, i) => draw(c, depth + 1, `${path}/${i}`));
  };
  shown.slice(0, 300).forEach((n, i) => draw(n, 0, String(i)));

  return (
    <>
      <style>{HTCT_CSS}</style>
      <div className="htct-bar">
        <span className="muted">{coLienQuan.length} hành trình · {rieng} chứng từ đứng riêng</span>
        <label title="Chứng từ không nối với chứng từ nào khác"><input type="checkbox" checked={anRieng} onChange={(e) => setAnRieng(e.target.checked)} /> Ẩn chứng từ đứng riêng</label>
        <button type="button" className="btn btn-sm" onClick={() => setAll(true)}>Mở hết</button>
        <button type="button" className="btn btn-sm" onClick={() => setAll(false)}>Thu gọn hết</button>
        {q.data?.truncated ? <span className="text-warn" title="Quá nhiều chứng từ nối nhau; thu hẹp kỳ hoặc loại để xem đủ">Đã cắt bớt — thu hẹp bộ lọc</span> : null}
      </div>
      {!shown.length ? <Empty text="Không có hành trình nào trong kỳ theo bộ lọc này" /> : (
        <div className="htct-wrap">
          {/* vf-ngoai-le: cây chứng từ thụt lề — dòng con dựng sẵn theo quan hệ lập từ / sinh từ / thanh toán (bảng cây) — [2026-12-14 09:05 PM Võ Hoàng] PHASE-047 S047-16 (đóng góp) */}
          <table className="grid htct">
            <thead><tr>
              <th title="Chứng từ; dòng thụt vào là chứng từ con — lập từ, sinh từ, thanh toán cho… chứng từ ngay trên">Chứng từ</th>
              <th title="Ngày chứng từ">Ngày</th><th title="Nhà cung cấp / khách hàng / đối tượng">Đối tượng</th>
              <th title="Tổng tiền của chứng từ" className="num">Tổng tiền</th><th title="Trạng thái chuẩn">Trạng thái</th>
              <th title="Chứng từ này còn nối với chứng từ khác ngoài dòng ngay trên">Liên quan khác</th>
            </tr></thead>
            <tbody>{rows}</tbody>
          </table>
          {shown.length > 300 ? <div className="muted" style={{ padding: 8 }}>Hiện 300 / {shown.length} hành trình — thu hẹp bộ lọc để xem phần còn lại.</div> : null}
        </div>
      )}
    </>
  );
}

const HTCT_CSS = `
.htct-bar { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; padding: 8px 10px; }
.htct-bar label { display: inline-flex; gap: 4px; align-items: center; cursor: pointer; }
.htct-wrap { max-height: calc(100vh - 300px); overflow: auto; }
.htct { width: 100%; }
.htct th { position: sticky; top: 0; z-index: 1; }
.htct-row { cursor: pointer; }
.htct-row:hover td { background: var(--hover, #eef4ff); }
.htct-goc td { border-top: 2px solid var(--line, #d0d7e2); }
.htct-goc b { color: var(--base, #1f5fae); }
.htct-ngoai td { color: #8a94a6; }
.htct-cell { display: flex; align-items: center; gap: 6px; white-space: nowrap; }
.htct-toggle { width: 18px; height: 18px; display: inline-flex; align-items: center; justify-content: center; border: 0; background: none; padding: 0; cursor: pointer; flex: none; }
.htct-role { font-size: 11px; padding: 1px 6px; border-radius: 9px; background: #eef2f7; color: #4a5568; border-left: 2px solid #9fb3cc; }
.htct-dt { max-width: 260px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.htct-khac { font-size: 12px; max-width: 260px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
`;

// [2026-12-07 Nguyễn Văn Thủy] VD — bước 6 lộ trình: cây chứng từ liên quan của MỘT chứng từ (cha – con thụt lề), dùng trong chi tiết chứng từ (đóng góp)
/** Cây gọn: cả họ chứng từ của docRef, dòng đang xem in đậm; bấm dòng khác để mở. */
export function CayChungTu({ docRef, onOpen }: { docRef: string; onOpen: (ref: string) => void }) {
  const q = useQuery({
    queryKey: ['business-documents-journey', { docRef }],
    queryFn: () => api.get<Journey>('/api/v1/business-documents/journey', { docRef, limit: 300 }),
  });
  const forest = useMemo(() => (q.data ? buildForest(q.data) : []), [q.data]);
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorBox error={errorText(q.error)} />;
  const goc = forest.filter((n) => n.size > 1 || n.doc.docRef === docRef);
  if (!goc.length || (goc.length === 1 && goc[0]!.size === 1)) return <div className="muted">Chưa có.</div>;
  const rows: JSX.Element[] = [];
  const draw = (n: Node, depth: number, path: string) => {
    const d = n.doc;
    const self = d.docRef === docRef;
    rows.push(
      <div key={path} className={`cct-row${self ? ' cct-self' : ''}`} style={{ paddingLeft: depth * 20 }}
        onClick={self ? undefined : () => onOpen(d.docRef)} title={self ? 'Chứng từ đang xem' : 'Mở chứng từ này'}>
        {depth > 0 && n.role ? <span className="htct-role">{ROLE_TEXT[n.role] ?? n.role}</span> : null}
        <span>{tenLoai(d)} <span className="mono">{d.docNo || '—'}</span></span>
        <span className="muted">{d.docDate ?? ''}</span>
        {d.total ? <span className="num">{num(d.total)}</span> : null}
        <span className={STATUS_CLASS[d.status]}>{STATUS_TEXT[d.status]}</span>
      </div>,
    );
    n.children.forEach((c, i) => draw(c, depth + 1, `${path}/${i}`));
  };
  goc.forEach((n, i) => draw(n, 0, String(i)));
  return <><style>{HTCT_CSS + CCT_CSS}</style><div className="cct">{rows}</div></>;
}

const CCT_CSS = `
.cct { display: grid; gap: 2px; }
.cct-row { display: flex; gap: 10px; align-items: center; padding: 3px 6px; border-radius: 4px; cursor: pointer; white-space: nowrap; }
.cct-row:hover { background: var(--hover, #eef4ff); }
.cct-self { font-weight: 600; background: #eef4ff; cursor: default; }
`;
