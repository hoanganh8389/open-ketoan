// [2026-11-25 Nguyễn Văn Thủy] UX TOÀN HỆ THỐNG — thanh lọc chuẩn luôn hiện ngoài màn, cùng thứ tự ở mọi màn (đóng góp)
/**
 * Thanh lọc chuẩn đầu mọi màn có bảng tham số:
 *   [Chi nhánh ▾ (cây cơ cấu trước, danh sách sau)]  [Kỳ ▾ | từ ngày – đến ngày]  [Nhóm hàng ▾]  · các tham số khác ·  [Chọn tham số]
 *  - Giá trị lấy từ ô lọc tương ứng trong bảng tham số (đăng ký qua locChuan) — hai nơi là MỘT, đổi bên nào bên kia theo.
 *  - Ô màn không dùng: hiện "Tất cả", mờ, rê chuột báo màn không lọc theo tiêu chí này.
 *  - Đổi ở thanh ngoài áp ngay (không cần bấm Tìm kiếm).
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CalendarDays, ChevronDown, FolderTree, Network } from 'lucide-react';
import { PERIOD_PRESETS, presetOf, rememberPeriod } from '@/lib/format';
import { useCayTheoLamViec, useGioiHanCn } from '@/lib/orgUnits';
import { workBranch } from '@/lib/workBranch';
import { useBranches } from './filters';
import { CayNhomHang, indexNhom, useNhomHang } from './CayNhomHang';
import type { LocChuan } from './locChuan';
import { NgayInput } from '@/components/NgayInput';
import { useT } from '@bizcity/web-shell/i18n';
import { ScopePanel, type ScopeAdapter, type ScopeValue } from './khung/LoiDung';
import { CN_NONE, chuoiTuPhamVi, dungCayPhamVi, phamViTuChuoi } from './phamViChuan';

function useDong(open: boolean, setOpen: (v: boolean) => void) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open, setOpen]);
  return box;
}

/** Một ô của thanh: nhãn nhỏ + nút tóm tắt; mờ khi màn không dùng. */
function O({ icon, nhan, tomTat, khongDung, children, rong = 420 }: { icon: ReactNode; nhan: string; tomTat: string; khongDung?: boolean; children?: (dong: () => void) => ReactNode; rong?: number }) {
  const [open, setOpen] = useState(false);
  const box = useDong(open, setOpen);
  return (
    <div className={`tlc-o${khongDung ? ' tlc-tat' : ''}`} ref={box}>
      <button type="button" className="tlc-nut" disabled={khongDung} onClick={() => setOpen((x) => !x)} aria-expanded={open}
        title={khongDung ? `Màn này không lọc theo ${nhan.toLowerCase()} — luôn là tất cả` : `${nhan}: ${tomTat}`}>
        {icon}<span className="tlc-nhan">{nhan}</span><span className="tlc-gt">{khongDung ? 'Tất cả' : tomTat}</span><ChevronDown size={13} />
      </button>
      {open && children && <div className="tlc-tha" style={{ width: rong }}>{children(() => setOpen(false))}</div>}
    </div>
  );
}

// [2026-12-02 11:31 AM kiennt] NT-MH-039 — xuất ra để MH11 (kiểu gọn) dùng đúng ô chi nhánh dạng cây này trên thanh nút (đóng góp)
// [2026-12-17 09:34 PM Võ Hoàng] PHASE-047 — S047-47: hộp chọn là ScopePanel của lõi — chỉ Áp dụng mới đổi (trước: mỗi lần tích là áp), Huỷ / Esc / bấm ra ngoài bỏ bản nháp; '-' ≠ rỗng; không nới phạm vi (đóng góp)
export function OChiNhanh({ nguon }: { nguon?: LocChuan['cn'] }) {
  const { t } = useT();
  // [2026-11-26 07:00 PM Nguyễn Văn Thủy] UX — cây / danh sách chỉ chi nhánh đang làm việc và con cháu (cấp cha không tích được) (đóng góp)
  const { data: raw = [] } = useBranches();
  const { tree: cay, allowed } = useCayTheoLamViec();
  const all = useMemo(() => (allowed ? raw.filter((b) => allowed.includes(b.code)) : raw), [raw, allowed]);
  const pv = useMemo(() => dungCayPhamVi(cay), [cay]);
  const v = nguon?.value ?? '';
  const khoV = nguon?.kho?.value ?? '';
  const picked = v === CN_NONE ? [] : v ? v.split(',') : all.map((b) => b.code);
  const kho = khoV ? khoV.split(',') : [];
  useGioiHanCn(v, nguon?.onChange, all.map((b) => b.code), allowed, CN_NONE);
  const tomTat = !nguon || !v || (allowed && picked.length === all.length) ? (allowed ? `Tất cả trong ${workBranch.get()}` : 'Tất cả chi nhánh') : v === CN_NONE ? 'Chưa chọn' : picked.length === 1
    ? `${picked[0]} · ${all.find((b) => b.code === picked[0])?.name ?? ''}` : `${picked.length} / ${all.length} chi nhánh`;
  // Màn không lọc riêng từng kho: không có thẻ Kho (số liệu gồm mọi kho của chi nhánh đã chọn).
  const adapter: ScopeAdapter = {
    loadTree: async () => pv.nut,
    ...(nguon?.kho ? { loadWarehouses: async (ids: string[]) => pv.kho.filter((k) => !ids.length || ids.includes(k.parentId ?? '')) } : {}),
  };
  const ap = (x: ScopeValue) => {
    const r = chuoiTuPhamVi(x, pv, allowed);
    nguon?.onChange(r.cn);
    if (nguon?.kho && r.kho !== khoV) nguon.kho.onChange(r.kho);
  };
  // [2026-12-30 11:04 AM Nguyễn Văn Thủy] VFER-D1 — Sao chép / Dán chi nhánh đã chọn dạng JSON {chiNhanh, kho}: chọn ở một màn, dán sang màn khác; mã ngoài phạm vi được phép bị bỏ (đóng góp)
  const [baoCn, setBaoCn] = useState('');
  const saoChep = async () => {
    const json = JSON.stringify({ chiNhanh: v && v !== CN_NONE ? v.split(',') : [], kho });
    try { await navigator.clipboard.writeText(json); setBaoCn(t('ketoan:branch.copied')); } catch { window.prompt(t('ketoan:branch.copy_manual'), json); }
  };
  const dan = async (dong: () => void) => {
    let txt = '';
    try { txt = await navigator.clipboard.readText(); } catch { txt = window.prompt(t('ketoan:branch.paste_manual'), '') ?? ''; }
    try {
      const o = JSON.parse(txt) as { chiNhanh?: unknown; kho?: unknown };
      const duoc = new Set(all.map((b) => b.code));
      const cn = (Array.isArray(o.chiNhanh) ? o.chiNhanh : []).map(String).filter((c) => duoc.has(c));
      nguon?.onChange(cn.join(','));
      if (nguon?.kho) nguon.kho.onChange((Array.isArray(o.kho) ? o.kho : []).map(String).join(','));
      setBaoCn(''); dong();
    } catch { setBaoCn(t('ketoan:branch.paste_invalid')); }
  };
  return (
    <O icon={<Network size={14} />} nhan="Chi nhánh" tomTat={tomTat + (kho.length ? ` · ${kho.length} kho` : '')} khongDung={!nguon} rong={520}>
      {(dong) => (
        <div className="tlc-cn tlc-pham-vi">
          <div className="tlc-cn-chep">
            <button type="button" className="lk" onClick={() => void saoChep()} title={t('ketoan:branch.copy_hint')}>{t('ketoan:branch.copy')}</button>
            <button type="button" className="lk" onClick={() => void dan(dong)} title={t('ketoan:branch.paste_hint')}>{t('ketoan:branch.paste')}</button>
            {baoCn ? <span className="muted">{baoCn}</span> : null}
          </div>
          {pv.nut.length ? (
            <ScopePanel adapter={adapter} initialNodes={pv.nut} value={phamViTuChuoi(v, khoV, pv)} allowNone
              onApply={(x) => { ap(x); dong(); }} onCancel={dong} />
          ) : <p className="muted">{t('state.loading')}</p>}
        </div>
      )}
    </O>
  );
}

const dmy = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}` : v || '…');

// [2026-12-15 10:23 AM Võ Hoàng] PHASE-047 — S047-39: xuất OKy cho thanh trên của báo cáo (khuôn MH11) (đóng góp)
export function OKy({ nguon }: { nguon?: LocChuan['ky'] }) {
  const { t } = useT();
  if (!nguon) return <O icon={<CalendarDays size={14} />} nhan="Kỳ" tomTat="Tất cả" khongDung />;
  const { from, to } = nguon;
  const doi = (a: string, b: string) => { rememberPeriod(a, b); nguon.onChange(a, b); };
  const p = presetOf(from, to);
  if (nguon.chiDen) return (
    <div className="tlc-o tlc-ky" title="Báo cáo số dư tại ngày">
      <CalendarDays size={14} /><span>{t('period.to')}</span>
      <NgayInput className="input" value={to} onChange={(e) => e.target.value && nguon.onChange('', e.target.value)} />
    </div>
  );
  return (
    <div className="tlc-o tlc-ky">
      <CalendarDays size={14} />
      <select className="select input chon-ky" value={p} title="Chọn nhanh kỳ xem" onChange={(e) => { const x = PERIOD_PRESETS.find((k) => k.key === e.target.value); if (x) doi(...x.range()); }}>
        {/* [2026-12-14 11:22 PM Johnny Chu - Chu Hoàng Anh] PHASE-047 — S047-19: dấu để dòng tóm tắt bỏ qua ô này */}
        <option value="" data-khong-tom-tat="">{t('period.custom')}</option>
        {PERIOD_PRESETS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
      </select>
      <NgayInput className="input" value={from} title={`Từ ngày ${dmy(from)}`} onChange={(e) => doi(e.target.value, to)} />
      <span className="muted">–</span>
      <NgayInput className="input" value={to} min={from} title={`Đến ngày ${dmy(to)}`} onChange={(e) => doi(from, e.target.value)} />
    </div>
  );
}

export function ONhom({ nguon }: { nguon?: LocChuan['nhom'] }) {
  const { t } = useT();
  const q = useNhomHang();
  const ix = useMemo(() => indexNhom(q.data), [q.data]);
  const codes = nguon?.value ? nguon.value.split(',').filter(Boolean) : [];
  const tomTat = codes.length === 0 ? 'Tất cả' : codes.length === 1 ? (ix.byCode.get(codes[0]!)?.name ?? codes[0]!) : `${codes.length} nhóm`;
  return (
    <O icon={<FolderTree size={14} />} nhan="Nhóm hàng" tomTat={tomTat} khongDung={!nguon} rong={380}>
      {(dong) => (
        <div className="tlc-cn">
          <CayNhomHang list={q.data} checkable picked={codes} onPick={(c) => nguon?.onChange(c.join(','))} height={320} hideInactive />
          <div className="row tlc-chan">
            <span className="muted">{tomTat}</span>
            <button type="button" className="btn btn-sm" onClick={() => nguon?.onChange('')}>{t('ketoan:choice.all')}</button>
            <button type="button" className="btn btn-sm btn-primary" onClick={dong}>{t('ketoan:action.done')}</button>
          </div>
        </div>
      )}
    </O>
  );
}

/** Thanh lọc chuẩn: ba ô cố định + phần tóm tắt tham số khác + nút mở bảng tham số. */
export function ThanhLocChuan({ loc, khac, nutThamSo }: { loc: LocChuan; khac?: ReactNode; nutThamSo?: ReactNode }) {
  return (
    <div className="tlc">
      <OChiNhanh nguon={loc.cn} />
      <OKy nguon={loc.ky} />
      <ONhom nguon={loc.nhom} />
      <div className="tlc-khac">{khac}</div>
      {nutThamSo}
    </div>
  );
}
