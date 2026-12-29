// [2026-12-16 09:30 AM Võ Hoàng] NGHIEM-THU — NT-DM-028 (góp ý 16/12): hộp KẾT QUẢ ghi giá bán tự động thay window.alert — theo chuẩn View Framework
// §9.3 (Modal: tiêu đề nói việc, thân cuộn, chân một nút chính) và §10.3 (thao tác hàng loạt báo kết quả theo từng bản ghi, tải báo cáo lỗi):
// tóm tắt (phạm vi, ô đổi, ô bỏ, số cảnh báo) · bảng từng bảng giá đã ghi · cảnh báo gom theo MÃ LÝ DO (máy chủ trả mã ổn định, không so chữ),
// bấm nhóm để lọc · bảng chi tiết (mã, tên, ĐVT, chi nhánh, lý do, cách xử lý, giá đang giữ) xuất Excel (đóng góp)
import { useMemo, useRef, useState } from 'react';
import { useT } from '@bizcity/web-shell/i18n';
import { Modal } from '@/components/ui';
import { BangNho } from '@/components/khung';
import type { Column } from '@/components/DataGrid';
import { money } from '@/lib/format';

export type PhamViGia = 'company' | 'branch';
export type MaCanhBaoGia = 'thieu-goc' | 'goc-0' | 'thieu-lai' | 'lai-am' | 'he-so' | 'chenh-ncc';
export interface CanhBaoGia {
  sku: string; name?: string; unit: string; reason: string; keptPrice: number | null; code: MaCanhBaoGia;
  list?: string; branchCode?: string; spread?: { pct: number; min: number; max: number; level: string };
}
/** Kết quả POST auto-refresh / PUT auto-scope (gia-ty-le-lai.ts capNhatGiaTuDong). */
export interface KetQuaGia {
  saved: number; removed: number; scope?: PhamViGia; /** NT-DM-030: cấp có bảng riêng (scope branch). */ levels?: string[]; warnings?: CanhBaoGia[];
  national?: { code: string; saved: number; removed: number };
  lists?: { code: string; branchCode: string; name: string; level?: string; saved: number; removed: number }[];
}
/** Thứ tự nhóm cảnh báo: chặn ghi trước, nhắc kiểm sau. */
export const MA_CANH_BAO: MaCanhBaoGia[] = ['thieu-goc', 'goc-0', 'thieu-lai', 'lai-am', 'he-so', 'chenh-ncc'];

type DongBang = { key: string; list: string; branch: string; saved: number; removed: number; warns: number };
type DongCanhBao = CanhBaoGia & { key: string; noiCN: string; lyDo: string; xuLy: string };

/** Gom cảnh báo theo mã lý do (giữ thứ tự MA_CANH_BAO; mã lạ xếp cuối). */
export function gomCanhBao(ds: CanhBaoGia[]): { code: MaCanhBaoGia; n: number }[] {
  const dem = new Map<MaCanhBaoGia, number>();
  for (const w of ds) dem.set(w.code, (dem.get(w.code) ?? 0) + 1);
  return [...dem].sort((a, b) => (MA_CANH_BAO.indexOf(a[0]) + 1 || 99) - (MA_CANH_BAO.indexOf(b[0]) + 1 || 99)).map(([code, n]) => ({ code, n }));
}

export function KetQuaGiaTuDong({ ketQua, tieuDe, onClose }: { ketQua: KetQuaGia; tieuDe: string; onClose: () => void }) {
  const { t } = useT();
  const [loc, setLoc] = useState<MaCanhBaoGia | ''>('');
  const xuat = useRef<(() => void) | null>(null);
  const warnings = useMemo(() => ketQua.warnings ?? [], [ketQua.warnings]);
  const nhom = useMemo(() => gomCanhBao(warnings), [warnings]);
  const tenCN = (bc?: string) => (bc ? ketQua.lists?.find((l) => l.branchCode === bc)?.name ?? bc : t('ketoan:price.result.national'));

  const bang: DongBang[] = [
    ...(ketQua.national ? [{ key: ketQua.national.code || 'national', list: ketQua.national.code, branch: t('ketoan:price.result.national'), saved: ketQua.national.saved, removed: ketQua.national.removed,
      warns: warnings.filter((w) => !w.branchCode).length }] : []),
    ...(ketQua.lists ?? []).map((l) => ({ key: l.code, list: l.code, branch: `${l.level ? `${l.level} ` : ''}${l.branchCode} · ${l.name}`, saved: l.saved, removed: l.removed, warns: warnings.filter((w) => w.branchCode === l.branchCode).length })),
  ];
  const cotBang: Column<DongBang>[] = [
    { key: 'branch', header: t('ketoan:org.branch'), width: 240 },
    { key: 'list', header: t('ketoan:price.auto_list'), type: 'code', width: 150 },
    { key: 'saved', header: t('ketoan:price.result.changed'), type: 'number', width: 90 },
    { key: 'removed', header: t('ketoan:price.result.removed'), type: 'number', width: 80 },
    { key: 'warns', header: t('ketoan:status.warning'), type: 'number', width: 90 },
  ];

  const chiTiet: DongCanhBao[] = warnings.filter((w) => !loc || w.code === loc).map((w, i) => ({
    ...w, key: `${w.list ?? ''}|${w.sku}|${w.unit}|${w.code}|${i}`, noiCN: tenCN(w.branchCode),
    lyDo: w.code === 'chenh-ncc' && w.spread
      ? `${t(`ketoan:price.warn.${w.code}`)} — ${t('ketoan:price.warn.chenh_detail', { level: w.spread.level, pct: w.spread.pct, min: money(w.spread.min), max: money(w.spread.max) })}`
      : t(`ketoan:price.warn.${w.code}`),
    xuLy: t(`ketoan:price.fix.${w.code}`),
  }));
  const cotChiTiet: Column<DongCanhBao>[] = [
    { key: 'sku', header: t('ketoan:item.code'), type: 'code', width: 120 },
    { key: 'name', header: t('ketoan:item.name'), width: 200 },
    { key: 'unit', header: t('ketoan:item.unit_short'), width: 70 },
    ...(ketQua.lists?.length ? [{ key: 'noiCN', header: t('ketoan:org.branch'), width: 150 } as Column<DongCanhBao>] : []),
    { key: 'lyDo', header: t('ketoan:status.warning'), width: 300 },
    { key: 'xuLy', header: t('ketoan:price.result.col_fix'), width: 260 },
    { key: 'keptPrice', header: t('ketoan:price.result.col_kept'), type: 'money', width: 110 },
  ];

  return (
    <Modal wide title={tieuDe} onClose={onClose} helpKey="bang-gia"
      footer={<>
        {warnings.length > 0 && <button type="button" className="btn" onClick={() => xuat.current?.()}>{t('grid.export')}</button>}
        <button type="button" className="btn btn-primary" autoFocus onClick={onClose}>{t('ui.close')}</button>
      </>}>
      {/* [2026-12-23 11:12 AM Võ Hoàng] NGHIEM-THU — NT-DM-030 (góp ý 23/12): thân Modal wide là lưới 4 cột → nội dung bị dồn vào cột đầu; .full chiếm cả hàng (đóng góp) */}
      <div className="ket-qua-gia full" style={{ display: 'grid', gap: 12, minWidth: 0 }}>
        <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
          {ketQua.scope && <div><div className="muted">{t('ketoan:field.scope')}</div><b>{t(`ketoan:price.scope.${ketQua.scope}`)}{ketQua.scope === 'branch' && ketQua.levels?.length ? ` — ${ketQua.levels.join(', ')}` : ''}</b></div>}
          <div><div className="muted">{t('ketoan:price.result.changed')}</div><b className="num">{ketQua.saved}</b></div>
          <div><div className="muted">{t('ketoan:price.result.removed')}</div><b className="num">{ketQua.removed}</b></div>
          <div><div className="muted">{t('ketoan:status.warning')}</div><b className={`num${warnings.length ? ' text-warning' : ''}`}>{warnings.length}</b></div>
        </div>

        {bang.length > 0 && (
          <section>
            <h4 style={{ margin: '0 0 4px' }}>{t('ketoan:price.result.lists')}</h4>
            <BangNho<DongBang> rows={bang} rowKey={(r) => r.key} columns={cotBang} storageKey="dm14-ket-qua-bang" />
          </section>
        )}

        <section>
          <h4 style={{ margin: '0 0 4px' }}>{t('ketoan:price.result.warnings')}</h4>
          {!warnings.length ? <div className="alert alert-success">{t('ketoan:price.result.no_warning')}</div> : <>
            <div role="group" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
              <button type="button" className={`btn btn-xs${loc === '' ? ' btn-primary' : ''}`} aria-pressed={loc === ''} onClick={() => setLoc('')}>
                {t('ketoan:choice.all')} ({warnings.length})
              </button>
              {nhom.map((g) => (
                <button key={g.code} type="button" className={`btn btn-xs${loc === g.code ? ' btn-primary' : ''}`} aria-pressed={loc === g.code}
                  title={t(`ketoan:price.fix.${g.code}`)} onClick={() => setLoc(loc === g.code ? '' : g.code)}>
                  {t(`ketoan:price.warn.${g.code}`)} ({g.n})
                </button>
              ))}
            </div>
            <BangNho<DongCanhBao> rows={chiTiet} rowKey={(r) => r.key} columns={cotChiTiet} storageKey="dm14-ket-qua-canh-bao" exportName="canh-bao-gia-tu-dong" exportRef={xuat} />
          </>}
        </section>
      </div>
    </Modal>
  );
}
