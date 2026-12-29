// [2026-12-15 03:30 PM Võ Hoàng] NGHIEM-THU — NT-DM-028 (chốt 15/12): cài đặt chung "Phạm vi giá bán tự động" ở đầu DM14 — một giá toàn quốc (mặc định)
// hoặc giá theo chi nhánh (mỗi chi nhánh một bảng giá tự động; shop cùng chi nhánh chung giá). Đổi là ghi lại giá tự động ngay (đóng góp)
// [2026-12-16 09:30 AM Võ Hoàng] NGHIEM-THU — NT-DM-028 (góp ý 16/12): bỏ window.confirm / window.alert — hỏi bằng hoiXacNhan, kết quả bằng hộp KetQuaGiaTuDong;
//   chữ qua t() (từ điển ketoan, khoá price.scope.*) (đóng góp)
// [2026-12-23 10:38 AM Võ Hoàng] NGHIEM-THU — NT-DM-030 (chốt 23/12): "Giá theo chi nhánh" → "Giá theo đơn vị" + tích MỘT HAY NHIỀU cấp tổ chức (DM16: Miền,
//   Vùng, Tỉnh, Chi nhánh…), lồng nhau: shop dùng bảng của đơn vị gần nhất phía trên. Chọn là bản nháp, bấm Áp dụng (hỏi xác nhận) mới ghi.
//   ⓘ Ví dụ rê chuột giải thích hai cách (đóng góp)
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useT } from '@bizcity/web-shell/i18n';
import { api, errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useCayDonVi } from '@/lib/cayDonVi';
import { hoiXacNhan } from '@/components/khung';
import { KetQuaGiaTuDong, type KetQuaGia, type PhamViGia } from './KetQuaGiaTuDong';

const boDau = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').trim().toLowerCase();
const cungCap = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.some((y) => boDau(y) === boDau(x)));

/** Các cấp chọn được: tên cấp của đơn vị đang dùng có đơn vị con (cấp gom shop), không tính gốc cây; kèm số đơn vị mỗi cấp. */
export function capChonDuoc(list: readonly { levelLabel: string; isActive: boolean; hasKids: boolean; depth: number }[], daLuu: readonly string[]) {
  const dem = new Map<string, { ten: string; n: number }>();
  for (const u of list) {
    const ten = (u.levelLabel ?? '').trim();
    if (!ten || !u.isActive || !u.hasKids || u.depth === 0) continue;
    const k = boDau(ten);
    dem.set(k, { ten: dem.get(k)?.ten ?? ten, n: (dem.get(k)?.n ?? 0) + 1 });
  }
  for (const ten of daLuu) if (!dem.has(boDau(ten))) dem.set(boDau(ten), { ten, n: 0 });
  return [...dem.values()];
}

/** Ô chọn phạm vi giá bán tự động (cài đặt chung). scope / levels = giá trị đang lưu (đọc từ bảng tự động toàn công ty). */
export function PhamViGiaTuDong({ scope, levels }: { scope: PhamViGia; levels: string[] }) {
  const { t } = useT();
  const { can } = useAuth();
  const qc = useQueryClient();
  const cay = useCayDonVi();
  const [ketQua, setKetQua] = useState<KetQuaGia | null>(null);
  const [nhapScope, setNhapScope] = useState<PhamViGia>(scope);
  const [nhapCap, setNhapCap] = useState<string[]>(levels);
  useEffect(() => { setNhapScope(scope); setNhapCap(levels); }, [scope, levels.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const caps = useMemo(() => capChonDuoc(cay.list, levels), [cay.list, levels]);
  const doi = useMutation({
    mutationFn: (b: { scope: PhamViGia; levels?: string[] }) => api.put<KetQuaGia>('/api/v1/catalog/price-lists/auto-scope', b),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ['price-lists'] }); void qc.invalidateQueries({ queryKey: ['price-rows'] });
      setKetQua(r);
    },
  });
  const ghi = can('settings:write');
  const ten = (s: PhamViGia) => t(`ketoan:price.scope.${s}`);
  const giai = (s: PhamViGia) => t(`ketoan:price.scope.${s}_help`);
  const doiNhap = nhapScope !== scope || (nhapScope === 'branch' && !cungCap(nhapCap, levels));
  const thieuCap = nhapScope === 'branch' && !nhapCap.length;
  const apDung = async () => {
    if (!doiNhap || thieuCap || doi.isPending) return;
    const moTa = nhapScope === 'branch' ? `${ten('branch')} — ${nhapCap.join(', ')}` : ten('company');
    const ok = await hoiXacNhan({
      tieuDe: t('ketoan:price.scope.confirm_title'),
      noiDung: <><p style={{ marginTop: 0 }}>{t('ketoan:price.scope.confirm_body', { scope: moTa })}</p><p className="muted" style={{ marginBottom: 0 }}>{giai(nhapScope)}</p></>,
      dongY: t('ketoan:price.scope.confirm_btn'),
    });
    if (ok) doi.mutate(nhapScope === 'branch' ? { scope: 'branch', levels: nhapCap } : { scope: 'company' });
  };
  const khoa = !ghi || doi.isPending;
  const lyDoKhoa = !ghi ? t('ketoan:price.scope.need_perm') : doi.isPending ? t('ketoan:price.scope.pending') : '';
  return (
    <>
      <div className="alert alert-info" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
        <b>{t('ketoan:price.scope.label')}</b>
        {(['company', 'branch'] as const).map((s) => (
          <label key={s} style={{ display: 'flex', gap: 4, alignItems: 'center', cursor: khoa ? 'default' : 'pointer' }} title={lyDoKhoa || giai(s)}>
            <input type="radio" name="pham-vi-gia-tu-dong" checked={nhapScope === s} disabled={khoa} onChange={() => setNhapScope(s)} title={lyDoKhoa || giai(s)} /> {ten(s)}
          </label>
        ))}
        {nhapScope === 'branch' && (
          <span style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="muted">{t('ketoan:price.scope.levels_label')}</span>
            {!caps.length && <span className="text-danger">{t('ketoan:price.scope.levels_none')}</span>}
            {caps.map((c) => {
              const co = nhapCap.some((x) => boDau(x) === boDau(c.ten));
              return (
                <label key={c.ten} style={{ display: 'flex', gap: 4, alignItems: 'center', cursor: khoa ? 'default' : 'pointer' }}
                  title={lyDoKhoa || (c.n ? t('ketoan:price.scope.level_tip', { level: c.ten, n: c.n }) : t('ketoan:price.scope.level_empty', { level: c.ten }))}>
                  <input type="checkbox" checked={co} disabled={khoa} title={lyDoKhoa || undefined}
                    onChange={() => setNhapCap((x) => (co ? x.filter((y) => boDau(y) !== boDau(c.ten)) : [...x, c.ten]))} /> {c.ten} <span className="muted">({c.n})</span>
                </label>
              );
            })}
          </span>
        )}
        <span className="muted" style={{ cursor: 'help', fontSize: 12 }} title={`${t('ketoan:price.scope.company_help')}\n\n${t('ketoan:price.scope.branch_help')}`}>ⓘ {t('ketoan:price.scope.example')}</span>
        {doiNhap && (
          <span style={{ display: 'flex', gap: 6, alignItems: 'center', marginLeft: 'auto' }}>
            <button type="button" className="btn btn-sm btn-primary" disabled={khoa || thieuCap} onClick={() => void apDung()}
              title={lyDoKhoa || (thieuCap ? t('ketoan:price.scope.levels_need') : t('ketoan:price.scope.apply_tip'))}>{t('ketoan:price.scope.apply')}</button>
            <button type="button" className="btn btn-sm" disabled={doi.isPending} onClick={() => { setNhapScope(scope); setNhapCap(levels); }}>{t('ketoan:price.scope.reset')}</button>
          </span>
        )}
        {doi.isPending && <span className="muted">{t('ketoan:price.scope.saving')}</span>}
        {doi.error && <span className="text-danger">{errorText(doi.error)}</span>}
      </div>
      {ketQua && <KetQuaGiaTuDong ketQua={ketQua} tieuDe={t('ketoan:price.result.title_scope')} onClose={() => setKetQua(null)} />}
    </>
  );
}
