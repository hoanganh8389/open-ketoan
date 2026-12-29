// [2026-12-23 11:00 PM Võ Hoàng] NT-DM-032 (chốt 23/12 mục 9b ②③) — hộp hỏi lại trước khi ghi giá khi có dòng thấp hơn giá nhập: liệt kê mã, ĐVT, giá mới,
//   mốc bị thấp hơn; "Vẫn ghi" ghi như thường, "Xem lại" quay về sửa. Dùng ở lưới sửa giá DM14 và trình nhập Excel đơn giá (đóng góp)
import { useT } from '@bizcity/web-shell/i18n';
import { Modal } from '@/components/ui';
import { DataGrid, type Column } from '@/components/DataGrid';
import { chuMoc, type DongDuoiGiaNhap } from './canhBaoGiaNhap';

export function HopDuoiGiaNhap({ dong, onGhi, onXemLai }: { dong: DongDuoiGiaNhap[]; onGhi: () => void; onXemLai: () => void }) {
  const { t } = useT();
  const columns: Column<DongDuoiGiaNhap>[] = [
    { key: 'sku', header: t('ketoan:item.code'), type: 'code', width: 120 },
    { key: 'unit', header: t('ketoan:item.unit_short'), width: 70 },
    { key: 'price', header: t('ketoan:price.below_cost.col_new'), type: 'money', width: 110, showZero: true },
    { key: 'refs', header: t('ketoan:price.below_cost.col_ref'), width: 360, value: (r) => chuMoc(t, r.moc, r.duoi) },
  ];
  return (
    <Modal small title={t('ketoan:price.below_cost.title', { n: dong.length })} onClose={onXemLai} helpKey="bang-gia"
      footer={<>
        <button type="button" className="btn btn-primary" onClick={onGhi}>{t('ketoan:price.below_cost.save_anyway')}</button>
        <button type="button" className="btn" autoFocus onClick={onXemLai}>{t('ketoan:price.below_cost.review')}</button>
      </>}>
      <div className="full" style={{ display: 'grid', gap: 8, minWidth: 0 }} data-no-dirty>
        <div className="alert alert-warning" style={{ margin: 0 }}>{t('ketoan:price.below_cost.note')}</div>
        <DataGrid gon storageKey="dm14-duoi-gia-nhap-v1" rows={dong} rowKey={(r) => `${r.sku}|${r.unit}`} maxHeight="45vh" footerLabel={false} columns={columns} />
      </div>
    </Modal>
  );
}

/** Dòng nhắc ở bước kiểm tra của trình nhập Excel. */
export function NhacDuoiGiaNhap({ so }: { so: number }) {
  const { t } = useT();
  return <div className="full alert alert-warning" style={{ margin: '6px 0' }}>{t('ketoan:price.below_cost.import_note', { n: so })}</div>;
}
