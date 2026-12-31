/**
 * Chọn KHO của chi nhánh cho phiếu hàng (đầu phiếu, mọi dòng đi theo). Chỉ kho đang dùng của chi nhánh đang chọn; tự chọn kho
 * mặc định khi đổi chi nhánh / chưa chọn. Chi nhánh chưa thiết lập kho (DM12) → để trống = kho mặc định (sổ kho tự gán).
 */
import { lazy, Suspense, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useCayDonVi } from '@/lib/cayDonVi';
import { ListPicker } from '@/components/pickers';
import { useT } from '@bizcity/web-shell/i18n';

// [2026-11-11 12:00 AM Nguyễn Văn Thủy] MH — nút + cạnh ô kho: thêm kho cho chi nhánh ngay trên phiếu (đóng góp)
// [2026-11-26 12:40 AM Nguyễn Văn Thủy] MH-NHAN — nút + thêm phân kho bằng hộp Phân kho của sơ đồ tổ chức, gắn sẵn đơn vị (đóng góp)
const ThemKhoTheoCay = lazy(() => import('@/components/phieu-hang/ThemTheoCoCau').then((m) => ({ default: m.ThemKhoTheoCay })));

export interface KhoOption { code: string; branchCode: string; name: string; isActive: boolean; isDefault: boolean; isPromo?: boolean; typeCode?: string; typeName?: string }

/** [2026-11-13 Nguyễn Văn Thủy] Loại kho dùng được cho nghiệp vụ (Danh mục → Loại kho), theo thứ tự ưu tiên; null = mọi loại (đóng góp) */
export function useLoaiKhoCho(op?: string): string[] | null {
  const q = useQuery({ queryKey: ['warehouse-types'], queryFn: () => api.get<{ ops: { op: string; typeCodes: string[] }[] }>('/api/v1/warehouse-types'), staleTime: 60_000, enabled: Boolean(op) });
  const codes = op ? q.data?.ops.find((o) => o.op === op)?.typeCodes : undefined;
  return codes?.length ? codes : null;
}

export function useKho() {
  return useQuery({ queryKey: ['warehouses'], queryFn: () => api.get<KhoOption[]>('/api/v1/warehouses'), staleTime: 60_000 }).data ?? [];
}

/** Kho mặc định của chi nhánh — cùng luật với máy chủ (modules/warehouses/default-warehouse.ts): kho đánh dấu mặc định; chi nhánh
 *  chỉ có một kho đang dùng thì kho đó; chưa thiết lập kho → undefined. */
export const defaultKhoOf = (all: KhoOption[], branchCode?: string) => {
  const ws = all.filter((w) => w.branchCode === branchCode && w.isActive);
  return ws.find((w) => w.isDefault) ?? (ws.length === 1 ? ws[0] : undefined);
};
/** Mã kho THẬT của phiếu / dòng: có ghi → mã đó; trống → kho mặc định của chi nhánh; chi nhánh chưa thiết lập kho → ''. */
export const khoCodeOf = (all: KhoOption[], branchCode?: string, code?: string) => code || defaultKhoOf(all, branchCode)?.code || '';
/** "mã · tên" của kho thật (trống = kho mặc định của chi nhánh); chi nhánh chưa thiết lập kho → "mặc định (chưa thiết lập kho)". */
export const khoFullLabel = (all: KhoOption[], branchCode?: string, code?: string) => {
  const c = khoCodeOf(all, branchCode, code);
  const w = all.find((x) => x.code === c && x.branchCode === branchCode) ?? all.find((x) => x.code === c);
  return c ? `${c}${w ? ` · ${w.name}` : ''}` : 'mặc định (chưa thiết lập kho)';
};

export function ChonKho(props: { branchCode: string; value: string; onChange: (code: string, ownerBranch?: string) => void; disabled?: boolean; /** Lý do khoá ô (R-BLOCK), màn cha truyền khi `disabled`. */ title?: string; avoid?: string; /** Nghiệp vụ: chỉ hiện kho thuộc loại dùng được, tự chọn theo loại ưu tiên. */ op?: string; /** [2026-11-21 Nguyễn Văn Thủy] gồm cả kho của mọi chi nhánh con (đệ quy), nhóm theo chi nhánh; onChange trả thêm chi nhánh sở hữu kho (đóng góp) */ conCua?: boolean }) {
  const [adding, setAdding] = useState(false);
  const { can } = useAuth();
  const canAdd = !props.disabled && Boolean(props.branchCode) && can('catalog:write');
  if (!canAdd) return <ChonKhoO {...props} />;
  return (
    <span className="kho-add">
      <ChonKhoO {...props} />
      <button type="button" className="picker-add" title={`Thêm kho cho chi nhánh ${props.branchCode}`} onClick={() => setAdding(true)}>+</button>
      {adding && (
        <Suspense fallback={null}>
          <ThemKhoTheoCay donVi={props.branchCode || null} onSaved={(code) => code && props.onChange(code)} onClose={() => setAdding(false)} />
        </Suspense>
      )}
    </span>
  );
}

// [2026-12-21 09:59 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt H: nhận `title` (lý do khoá) từ màn cha, chuyển xuống ListPicker; ô chưa chọn chi nhánh nói lý do qua t() (đóng góp)
function ChonKhoO({ branchCode, value, onChange, disabled, title, avoid, op, conCua }: { branchCode: string; value: string; onChange: (code: string, ownerBranch?: string) => void; disabled?: boolean; title?: string; avoid?: string; op?: string; conCua?: boolean }) {
  const { t } = useT(); // [2026-12-21 09:59 AM Võ Hoàng] PHASE-047 — SC-UI-1 đợt H: lý do khoá qua t() (đóng góp)
  const all = useKho();
  const cay = useCayDonVi();
  // Chi nhánh con (đệ quy) theo cây cơ cấu, xếp theo cây — kho của chúng nhóm dưới tên chi nhánh.
  const con = conCua ? (() => { const i = cay.list.findIndex((u) => u.code === branchCode); if (i < 0) return []; const d = cay.list[i]!.depth; const out: { code: string; name: string; depth: number }[] = []; for (let j = i + 1; j < cay.list.length && cay.list[j]!.depth > d; j++) out.push(cay.list[j]!); return out; })() : [];
  const allowed = useLoaiKhoCho(op);
  const rank = (w: KhoOption) => (allowed ? allowed.indexOf(w.typeCode ?? 'KHH') : 0);
  // Có nghiệp vụ: chỉ kho thuộc loại dùng được, xếp theo loại ưu tiên (cùng loại thì kho mặc định trước); kho đầu = tự chọn.
  const list = all.filter((w) => w.branchCode === branchCode && w.isActive && rank(w) >= 0)
    .sort((a, b) => (allowed ? rank(a) - rank(b) || Number(b.isDefault) - Number(a.isDefault) : 0));
  // Kho mặc định của chính chi nhánh; không đánh dấu mặc định thì kho đầu tiên (luôn điền một kho thật, không để "mặc định" chung chung).
  const def = allowed ? list[0] : list.find((w) => w.isDefault) ?? list[0];
  const khoCon = con.map((u) => ({ u, ws: all.filter((w) => w.branchCode === u.code && w.isActive && rank(w) >= 0) })).filter((x) => x.ws.length);
  const coCon = khoCon.some((x) => x.ws.some((w) => w.code === value));
  // Chưa chọn / kho không thuộc chi nhánh mới → kho mặc định (hoặc kho đầu tiên khác `avoid` khi chuyển trong cùng chi nhánh).
  useEffect(() => {
    if (disabled || !branchCode || !all.length) return;
    // [2026-12-23 04:05 PM Nguyễn Văn Thủy] LOI-HDSD-#52 — hai ô kho cùng tự điền một lúc (kho kiểm / kho cách ly) dễ trùng kho mặc định:
    //   kho đang chọn trùng `avoid` mà còn kho khác thì đổi sang kho khác (đóng góp)
    const trungAvoid = Boolean(avoid) && value === avoid && list.some((w) => w.code !== avoid);
    if (value && !trungAvoid && (list.some((w) => w.code === value) || coCon)) return;
    const pick = avoid && def?.code === avoid ? list.find((w) => w.code !== avoid) : def;
    if ((pick?.code ?? '') !== value) onChange(pick?.code ?? '');
  }, [branchCode, all.length, avoid, allowed?.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!branchCode) return <select className="select input" disabled title={t("bang:khoa.need_branch")}><option>— chọn chi nhánh trước —</option></select>;
  // [2026-12-31 11:28 AM Nguyễn Văn Thủy] KHO01 — phiếu đã có kho: ô khoá (xem phiếu) hoặc danh sách kho chưa tải vẫn hiện kho đã lưu, không báo "chưa có phân kho" (đóng góp)
  if (value && (disabled || !all.length)) { const w = all.find((x) => x.code === value); return <select className="select input" disabled title={title}><option>{w ? `${value} · ${w.name}` : value}</option></select>; }
  if (!list.length && !khoCon.length) return <select className="select input" disabled title="Chi nhánh chưa có phân kho: bấm + bên cạnh để khai (hoặc ở Danh mục kho DM12)"><option>chưa có phân kho — bấm + để khai</option></select>;
  // [2026-11-21 12:00 AM Nguyễn Văn Thủy] MH — ô gõ tìm (mã kho, tên kho, mã / tên chi nhánh), kho xếp theo cây chi nhánh: chi nhánh đang chọn trước, chi nhánh con thụt vào (đóng góp)
  const items = [
    ...list.map((w) => ({ code: w.code, name: `${w.name}${allowed && w.typeCode ? ` (${w.typeCode})` : ''}`, hint: khoCon.length ? branchCode : (w.isDefault ? 'mặc định' : undefined), level: 1, strong: w.code === def?.code })),
    ...khoCon.flatMap(({ u, ws }) => ws.map((w) => ({ code: w.code, name: `${w.name}${allowed && w.typeCode ? ` (${w.typeCode})` : ''}`, hint: u.code, level: 2 }))),
  ];
  return (
    <ListPicker items={items} value={value} disabled={disabled} title={title} nameOnly style={{ width: '100%' }}
      placeholder={def ? `${def.code} · ${def.name}` : khoCon.length ? `${branchCode} chưa có kho riêng — chọn kho chi nhánh con` : 'chọn kho'}
      emptyText="Không có kho khớp" onChange={(c) => onChange(c, all.find((w) => w.code === c)?.branchCode)} />
  );
}

/** Phân kho ở danh sách / bảng hàng: chỉ MÃ kho (08-HH), không kèm tên; trống = kho mặc định của chi nhánh. */
export const khoLabel = (_all: KhoOption[], code?: string) => code || 'mặc định';
