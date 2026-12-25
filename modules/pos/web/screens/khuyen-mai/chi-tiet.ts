/**
 * Chi tiết một chương trình ở thẻ CTKM (NT-BH-099 B3) — phần thuần: đọc form chương trình (OldForm, như PolicyForm hiện) thành các dòng
 * "Mục — Giá trị" cho chế độ xem: thông tin chung, phạm vi cửa hàng, phạm vi hàng / quà / điều kiện. Không gọi API, không React.
 */
// [2026-12-07 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-099 B3: nội dung khai báo của chương trình ở chế độ xem (đóng góp)
import { num } from './model';
import { HSD_MODES, OLD_TYPE, type HsdCols, type OldForm, type UnitRow } from './old-types';

export type DongXem = { muc: string; giaTri: string };

const dmy = (v: string) => (/^\d{4}-\d{2}-\d{2}/.test(v) ? `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}` : v);
const THU = ['', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
// Đọc số như form (`num`): "1.000.000" / "1250,5" / "0.5" — trước đây bỏ mọi dấu chấm rồi Number nên "1250,5" thành 0đ.
const tien = (v: string) => (v.trim() === '' ? '' : `${new Intl.NumberFormat('vi-VN').format(num(v) || 0)}đ`);

const giam = (t: { pct: string; amount?: string }) => (t.pct.trim() ? `${t.pct} %` : `${tien(t.amount ?? '')} mỗi sản phẩm`);
const donVi = (r: UnitRow) => (r.unitName ? ` (${r.unitName}${r.unitRatio && r.unitRatio !== '1' ? ` × ${r.unitRatio}` : ''})` : '');
const hsd = (r: Partial<HsdCols>) => {
  if (!r.hsdMode) return '';
  const m = HSD_MODES.find((x) => x.v === r.hsdMode);
  return ` · ${m?.label ?? r.hsdMode}${r.hsdValue ? `: ${r.hsdValue}` : ''}`;
};

/** Thông tin chung: mã, tên, loại, thời gian, giờ / ngày trong tuần, loại đơn, kênh, điều kiện khách, áp đồng thời, lượt. */
export function thongTinChung(f: OldForm): DongXem[] {
  const out: DongXem[] = [
    { muc: 'Mã', giaTri: f.key },
    { muc: 'Tên', giaTri: f.name },
    ...(f.description ? [{ muc: 'Mô tả', giaTri: f.description }] : []),
    { muc: 'Loại', giaTri: OLD_TYPE[f.type].label },
    { muc: 'Thời gian', giaTri: f.dateOn ? `${f.validFrom ? dmy(f.validFrom) : '…'} → ${f.validTo ? dmy(f.validTo) : 'không hạn'}` : 'Không giới hạn ngày' },
  ];
  if (f.timeOn) out.push({ muc: 'Giờ trong ngày', giaTri: `${f.timeFrom || '…'} – ${f.timeTo || '…'}` });
  if (f.weekdaysOn) out.push({ muc: 'Ngày trong tuần', giaTri: f.weekdays.map((d) => THU[d] ?? String(d)).join(', ') || '—' });
  out.push({ muc: 'Loại đơn', giaTri: [f.retail && 'Bán lẻ', f.wholesale && 'Bán sỉ', f.so && 'Đặt hàng (SO)'].filter(Boolean).join(', ') || '—' });
  out.push({ muc: 'Kênh bán', giaTri: f.channelMode === 'all' ? 'Mọi kênh' : f.channelMode === 'offline' ? 'Chỉ offline' : f.channelMode === 'online' ? 'Chỉ online' : f.channels.join(', ') || '—' });
  if (f.memberLevels.trim()) out.push({ muc: 'Hạng thành viên', giaTri: f.memberLevels });
  if (f.birthday) out.push({ muc: 'Sinh nhật khách', giaTri: { day: 'Đúng ngày sinh', week: 'Tuần sinh nhật', month: 'Tháng sinh nhật' }[f.birthday] });
  if (f.minOrderTotal.trim()) out.push({ muc: 'Tổng giá trị đơn hàng ≥', giaTri: tien(f.minOrderTotal) });
  if (f.maxUsage.trim() && f.maxUsage.trim() !== '0') out.push({ muc: 'Số đơn được áp mỗi cửa hàng', giaTri: f.maxUsage });
  if (f.perCustomer.trim()) out.push({ muc: 'Lượt mỗi khách', giaTri: f.perCustomer });
  out.push({ muc: 'Áp đồng thời chương trình khác', giaTri: f.allowStack ? 'Có' : 'Không (áp riêng)' });
  return out;
}

/** Phạm vi cửa hàng. */
export const phamViCuaHang = (f: Pick<OldForm, 'branchCodes'>): string => (f.branchCodes.length ? f.branchCodes.join(', ') : 'Mọi cửa hàng');

/** Phạm vi hàng / quà / điều kiện theo loại chương trình — mỗi dòng một mặt hàng / một điều kiện. */
export function phamViHang(f: OldForm): DongXem[] {
  const out: DongXem[] = [];
  if (f.scopeMode === 'group' && f.groupCodes.length) out.push({ muc: 'Nhóm hàng', giaTri: f.groupCodes.join(', ') });
  switch (f.type) {
    case 'ck':
      for (const r of f.ckRows.filter((x) => x.sku.trim())) {
        const cach = r.pct.trim() ? `giảm ${r.pct} %` : `giảm ${tien(r.amount)} / đơn vị`;
        out.push({ muc: `${r.sku}${donVi(r)}`, giaTri: `từ ${r.fromQty || 1}: ${cach}${r.maxDiscount.trim() ? `, tối đa ${tien(r.maxDiscount)}` : ''}${hsd(r)}` });
      }
      break;
    case 'fixed':
    case 'batch':
      for (const r of f.fixedRows.filter((x) => x.sku.trim())) out.push({ muc: `${r.sku}${donVi(r)}`, giaTri: `từ ${r.fromQty || 1}: giá mới ${tien(r.price)}${hsd(r)}` });
      break;
    case 'bxgy': {
      const combos = [{ buyRows: f.buyRows, giftRows: f.giftRows }, ...f.moreCombos];
      combos.forEach((c, i) => {
        const mua = c.buyRows.filter((x) => x.sku.trim()).map((r) => `${r.qty} ${r.sku}${donVi(r)}${hsd(r)}`).join(' + ');
        const qua = c.giftRows.filter((x) => x.sku.trim()).map((r) => `${r.qty} ${r.sku}${donVi(r)}`).join(' hoặc ');
        out.push({ muc: combos.length > 1 ? `Combo ${i + 1}` : 'Mua → tặng', giaTri: `Mua ${mua || '…'} → tặng ${qua || '…'}` });
      });
      break;
    }
    case 'order_gift': {
      const qua = f.giftRows.filter((x) => x.sku.trim()).map((r) => `${r.qty} ${r.sku}${donVi(r)}`).join(' hoặc ');
      out.push({ muc: 'Quà theo đơn', giaTri: `Đơn ≥ ${tien(f.minOrderTotal)} tặng ${qua || '…'}${hsd(f.orderHsd)}` });
      break;
    }
    case 'voucher':
      out.push({ muc: 'Mã', giaTri: f.vcCodes || '—' });
      out.push({ muc: 'Giảm', giaTri: f.vcType === 'percent' ? `${f.vcValue} %${f.vcMax.trim() ? `, tối đa ${tien(f.vcMax)}` : ''}` : tien(f.vcValue) });
      if (f.vcMinOrder.trim()) out.push({ muc: 'Đơn tối thiểu', giaTri: tien(f.vcMinOrder) });
      if (f.vcPerCustomer.trim()) out.push({ muc: 'Tối đa mỗi khách', giaTri: f.vcPerCustomer });
      break;
    case 'pool':
      out.push({ muc: 'Hàng trong pool', giaTri: f.poolRows.filter((x) => x.sku.trim()).map((r) => `${r.sku}${donVi(r)}`).join(', ') || '—' });
      // [2026-12-24 04:40 PM Võ Hoàng] NGHIEM-THU — NT-BH-143: nhiều mức combo / số lượng, giảm % hoặc tiền mỗi sản phẩm; NT-BH-144: các bộ Combo giá cố định (đóng góp)
      if (f.poolOnly !== 'qty') for (const t of f.poolComboTiers.filter((x) => x.minDistinct.trim() && (x.pct.trim() || (x.amount ?? '').trim()))) out.push({ muc: `Đủ ${t.minDistinct} mã khác nhau`, giaTri: `giảm ${giam(t)}` });
      if (f.poolOnly !== 'combo') for (const t of f.poolTiers.filter((x) => x.minQty.trim())) out.push({ muc: `Từ ${t.minQty} sản phẩm`, giaTri: `giảm ${giam(t)}` });
      break;
    case 'combo_fixed':
      for (const b of f.bundles.filter((x) => x.code.trim() || x.rows.some((r) => r.sku.trim()))) {
        const hang = b.rows.filter((x) => x.sku.trim()).map((r) => `${r.qty} ${r.sku}${donVi(r)}`).join(' + ');
        out.push({ muc: `${b.code}${b.name ? ` — ${b.name}` : ''}`, giaTri: `${hang || '…'} = ${tien(b.price)}${b.maxTimes.trim() ? ` (tối đa ${b.maxTimes} bộ / đơn)` : ''}` });
      }
      break;
    case 'lowest':
      out.push({ muc: 'Hàng tính', giaTri: f.lowRows.filter((x) => x.sku.trim()).map((r) => `${r.sku}${donVi(r)}`).join(', ') || '—' });
      out.push({ muc: 'Điều kiện', giaTri: `Mua đủ ${f.lowRequired || '…'} sản phẩm, tặng ${f.lowGift || 1} sản phẩm giá thấp nhất` });
      break;
  }
  if (!out.length) out.push({ muc: 'Hàng', giaTri: '—' });
  return out;
}
