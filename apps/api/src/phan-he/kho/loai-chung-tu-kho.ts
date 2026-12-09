// @bizcity-layer D modules/kho
// [2026-12-09 03:00 PM Nguyễn Văn Thủy] KHO — KHUÔN LOẠI CHỨNG TỪ KHO (tài liệu docs/nghiep-vu/52): một nơi quy định chứng từ nào kiêm nhập / xuất kho,
//   cộng hay trừ tồn. Chứng từ nghiệp vụ tự kiêm nhập / xuất — không sinh phiếu nhập / xuất con (migration 0227) (đóng góp)
/**
 * NGUYÊN TẮC (đọc kỹ trước khi thêm nghiệp vụ có hàng):
 *  1. Tồn kho = tổng `inventory_movements.qty` (dương = vào kho, âm = ra kho) theo chi nhánh / kho / mã hàng. Không có nguồn tồn nào khác.
 *  2. Mỗi dòng hàng của CHÍNH chứng từ nghiệp vụ ghi một dòng `inventory_movements` (event_id = sự việc của chứng từ đó).
 *     Chứng từ mua hàng = kiêm phiếu nhập; bán hàng = kiêm phiếu xuất; chuyển kho = kiêm xuất kho đi + nhập kho đến…
 *  3. KHÔNG lập / đẩy thêm phiếu nhập kho, phiếu xuất kho cho chứng từ đã kiêm (trùng tồn, trùng sổ chứng từ).
 *     Phiếu nhập / xuất kho chỉ là chứng từ người dùng lập ở phân hệ Kho (doc_key `kho:nk:*` / `kho:xk:*`).
 *  4. Thêm loại chứng từ có hàng mới: khai một dòng ở LOAI_CHUNG_TU_KHO (kind phải nằm trong ràng buộc inventory_movements_kind_check).
 * Khuôn hệ thống (heThong) là nghiệp vụ đang chạy — không xoá, không đổi chiều; khuôn do đơn vị khai thêm tính sau.
 */

/** Chiều biến động tồn của một dòng sổ kho (`inventory_movements.kind`). */
export type KieuBienDong = 'purchase' | 'purchase_return' | 'sale' | 'sale_return' | 'transfer_out' | 'transfer_in' | 'adjust_in' | 'adjust_out';

export interface LoaiChungTuKho {
  /** Mã khuôn (ổn định, dùng trong tài liệu / báo cáo). */
  ma: string;
  /** Tên hiện ở thẻ kho, sổ chi tiết hàng hoá. */
  ten: string;
  /** `accounting_events.doc_type` của chứng từ (trừ phiếu lập ở Kho — nhận theo tiền tố doc_key). */
  docTypes: string[];
  /** Tiền tố `accounting_events.doc_key` (chỉ phiếu lập ở Kho); khớp tiền tố thì ưu tiên hơn docTypes. */
  docKeyPrefix?: string;
  /** Kiểu dòng sổ kho chứng từ ghi và chiều tồn của từng kiểu. */
  bienDong: Partial<Record<KieuBienDong, '+' | '-'>>;
  /** Chứng từ kiêm việc gì ở kho (null = bản thân là phiếu kho). */
  kiem: 'nhap' | 'xuat' | 'nhap-xuat' | null;
  /** Có dòng riêng ở sổ chứng từ dạng Phiếu nhập / xuất kho (KHO08 / KHO09) — chỉ phiếu lập ở Kho. */
  phieuKho: boolean;
  /** Khuôn hệ thống: không xoá, không đổi chiều. */
  heThong: true;
  ghiChu: string;
}

export const LOAI_CHUNG_TU_KHO: readonly LoaiChungTuKho[] = [
  { ma: 'PHIEU-NHAP-KHO', ten: 'Phiếu nhập kho', docTypes: [], docKeyPrefix: 'kho:nk:', bienDong: { purchase: '+', adjust_in: '+', sale_return: '+', transfer_in: '+' }, kiem: null, phieuKho: true, heThong: true,
    ghiChu: 'Lập ở Kho (KHO08): nhập khác, nhập trước – mua sau (hàng về trước chứng từ). Chứng từ mua lập sau từ phiếu này không nhập kho lần hai.' },
  { ma: 'PHIEU-XUAT-KHO', ten: 'Phiếu xuất kho', docTypes: [], docKeyPrefix: 'kho:xk:', bienDong: { sale: '-', adjust_out: '-', purchase_return: '-', transfer_out: '-' }, kiem: null, phieuKho: true, heThong: true,
    ghiChu: 'Lập ở Kho (KHO09): xuất dùng, xuất khác, xuất tại kho trước khi có chứng từ bán.' },
  { ma: 'MUA-HANG', ten: 'Mua hàng (kiêm nhập kho)', docTypes: ['purchase'], bienDong: { purchase: '+' }, kiem: 'nhap', phieuKho: false, heThong: true,
    ghiChu: 'Chứng từ mua hàng / nhận quà NCC (MH11) mục đích nhập kho. Mục đích không qua kho (dịch vụ, CCDC dùng ngay, TSCĐ) không có dòng sổ kho.' },
  { ma: 'TRA-NCC', ten: 'Trả hàng nhà cung cấp (kiêm xuất kho)', docTypes: ['purchase_return'], bienDong: { purchase_return: '-' }, kiem: 'xuat', phieuKho: false, heThong: true,
    ghiChu: 'Trả lại hàng mua (MH11).' },
  { ma: 'BAN-HANG', ten: 'Bán hàng (kiêm xuất kho)', docTypes: ['sale'], bienDong: { sale: '-' }, kiem: 'xuat', phieuKho: false, heThong: true,
    ghiChu: 'Hoá đơn / phiếu bán ở ERP và đơn bán POS đẩy sang (một sự việc sale, dòng hàng âm tồn) — POS KHÔNG đẩy thêm phiếu xuất kho.' },
  { ma: 'KHACH-TRA', ten: 'Khách trả lại (kiêm nhập kho)', docTypes: ['sale_return'], bienDong: { sale_return: '+' }, kiem: 'nhap', phieuKho: false, heThong: true,
    ghiChu: 'Hàng bán bị trả lại (ERP / POS).' },
  { ma: 'CHUYEN-KHO', ten: 'Chuyển kho', docTypes: ['transfer'], bienDong: { transfer_out: '-', transfer_in: '+' }, kiem: 'nhap-xuat', phieuKho: false, heThong: true,
    ghiChu: 'KHO01: một chứng từ kiêm xuất ở kho đi (transfer_out) và nhập ở kho đến (transfer_in).' },
  { ma: 'DIEU-CHINH', ten: 'Điều chỉnh tồn kho', docTypes: ['stock_adjustment'], bienDong: { adjust_in: '+', adjust_out: '-' }, kiem: 'nhap-xuat', phieuKho: false, heThong: true,
    ghiChu: 'Kiểm kê, điều chỉnh, đổi hàng: chính chứng từ điều chỉnh tăng / giảm tồn — không sinh phiếu xuất con.' },
];

/** Khuôn của một chứng từ có dòng sổ kho: tiền tố doc_key (phiếu lập ở Kho) trước, rồi doc_type. */
export function loaiChungTuKho(e: { docKey?: string | null; docType?: string | null }): LoaiChungTuKho | undefined {
  const key = e.docKey ?? '';
  return LOAI_CHUNG_TU_KHO.find((l) => l.docKeyPrefix && key.startsWith(l.docKeyPrefix))
    ?? LOAI_CHUNG_TU_KHO.find((l) => !l.docKeyPrefix && l.docTypes.includes(e.docType ?? ''));
}

const TEN_BIEN_DONG: Record<KieuBienDong, string> = {
  purchase: 'nhập', purchase_return: 'xuất trả', sale: 'xuất bán', sale_return: 'nhập trả lại',
  transfer_out: 'xuất chuyển đi', transfer_in: 'nhập chuyển đến', adjust_in: 'điều chỉnh tăng', adjust_out: 'điều chỉnh giảm',
};

/** Diễn giải một dòng thẻ kho / sổ chi tiết: tên loại chứng từ; chứng từ kiêm cả nhập lẫn xuất thì thêm chiều của dòng. */
export function dienGiaiTheKho(e: { docKey?: string | null; docType?: string | null; kind: string }): string {
  const l = loaiChungTuKho(e);
  const bd = TEN_BIEN_DONG[e.kind as KieuBienDong] ?? e.kind;
  if (!l) return bd;
  return l.kiem === 'nhap-xuat' ? `${l.ten} — ${bd}` : l.ten;
}
