/**
 * Thẻ "Mua hàng" trong form Mặt hàng — 4 khối:
 *   ① Giá mua riêng của sản phẩm (tím, tham khảo): giá cố định riêng cho mã (supplier_products, NCC trống), đặt cạnh giá vốn bình quân
 *      và giá nhập gần nhất để so. NCC nào chưa thiết lập giá riêng thì phiếu nhập so với giá này. Đổi giá = thêm hiệu lực mới
 *      (giữ lịch sử).
 *   ② Giá mua theo từng nhà cung cấp (xanh lá): cùng bảng "Mặt hàng & giá mua" ở hồ sơ NCC (BangGiaMua).
 *   ④ Các lần nhập gần nhất.
 * ĐVT và tỉ lệ khai ở thẻ "Đơn vị tính"; giá bán ở thẻ "Giá bán".
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { TAX_RATE, ratioOf, type ProductUnit, type SupplierProduct } from '@bizcity/mua-hang-domain';
import { api, errorText } from '@/lib/api';
import { price as donGia, roundPrice } from '@/lib/format';
import { NumInput } from '@/components/ui';
import { P, purchaseApi, today, useMuaHang, useNames } from '../du-lieu';
import { dmy } from '../chung';
import { GiaNccTheoMa } from './GiaNccTheoMa';
import '../mua-hang.css';
import { BangNho } from '@/components/khung';

type Hist = { date: string; partnerCode: string; docNo: string; unitPrice: number; includesVat: boolean; unit?: string; qty?: number };
const pct = (a: number, b: number) => Math.round(((a - b) / b) * 1000) / 10;

export function GiaMuaMatHang({ sku, name }: { sku: string; name: string; units: string[] }) {
  const { data, refresh } = useMuaHang();
  const names = useNames();
  const hist = useQuery({ queryKey: ['mua-hang', 'price-history', sku], enabled: Boolean(sku), queryFn: () => api.get<Hist[]>(`${P}/price-history/${encodeURIComponent(sku)}`, { limit: 10 }) });
  if (!sku) return <div className="muted">Ghi mặt hàng trước rồi mới khai mua hàng.</div>;
  if (!data) return <div className="muted">Đang tải…</div>;

  // [2026-11-21 Nguyễn Văn Thủy] như mọi ô của form: đang xem thì chỉ xem (Lịch sử, Xem thêm vẫn bấm được), bấm Sửa mới thêm / sửa giá (đóng góp)
  return (
    <div className="full blk-stack">
      {/* [2026-11-12 Nguyễn Văn Thủy] bỏ khối Giá mua riêng của sản phẩm (đơn giản hoá) (đóng góp) */}
      <section className="blk blk-green">
        <header><div><b>Giá mua theo từng nhà cung cấp</b><span>Mỗi nhà cung cấp hiện 3 đợt giá gần nhất. Bấm một dòng để sửa.</span></div></header>
        <div className="blk-body"><GiaNccTheoMa sku={sku} name={name} onChanged={() => void refresh()} /></div>
      </section>
      {/* [2026-11-12 Nguyễn Văn Thủy] bỏ khối Tồn max ở form mặt hàng: cấu hình ở màn Tồn max (đóng góp) */}
      <section className="blk blk-blue">
        <header><div><b>Các lần nhập gần nhất</b><span>Đơn giá thực tế sau chiết khấu.</span></div></header>
        <div className="blk-body">
          <>
          {/* // [2026-12-14 08:05 PM Võ Hoàng] PHASE-047 — S047-16: bảng thô → bảng chung (R-VF-2, SC-UI-4); chữ từng ô giữ nguyên (đóng góp) */}
          <BangNho rows={(hist.data ?? [])} rowKey={(h, i) => String(i)} emptyText={!hist.isLoading ? 'Chưa nhập mã này lần nào.' : ''} columns={[
            { key: 'date', header: 'Ngày', render: (h) => dmy(h.date) },
            { key: 'docNo', header: 'Phiếu', className: 'mono' },
            { key: 'partnerCode', header: 'Nhà cung cấp', render: (h) => names.partnerName(h.partnerCode) },
            { key: 'unit', header: 'ĐVT', render: (h) => h.unit ?? '' },
            { key: 'qty', header: 'SL', className: 'num', render: (h) => h.qty?.toLocaleString('vi-VN') ?? '' },
            { key: 'unitPrice', header: 'Đơn giá thực tế', className: 'num', render: (h) => <>{donGia(h.unitPrice)} <span className="muted" style={{ fontSize: 11 }}>{h.includesVat ? 'gồm thuế' : 'chưa thuế'}</span></> },
          ]} />
          </>
        </div>
      </section>
    </div>
  );
}
