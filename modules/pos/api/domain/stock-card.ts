/**
 * Thẻ kho chi tiết của máy POS (phiếu NT-BH-053) — phần tính thuần: diễn giải dòng, nhập / xuất, tồn lũy kế. Chỉ SỐ LƯỢNG
 * (máy bán không thấy giá vốn). Dữ liệu từ khung nhìn bizcity_read.stock_moves (0239), đã gom theo chứng từ × loại dòng.
 */
// [2026-11-28 10:00 AM Võ Hoàng] NGHIEM-THU — NT-BH-053: thẻ kho máy POS đọc sổ kho kế toán, chỉ số lượng (đóng góp)

/** Một dòng sổ kho đã gom theo chứng từ × loại dòng (qty có dấu: nhập dương, xuất âm). */
export interface MoveRow {
  docKey: string;
  docNo: string;
  docType: string;
  docDate: string;
  kind: string;
  sourceType: string | null;
  qty: number;
  partnerName: string | null;
  counterBranch: string | null;
  // [2026-12-12 05:20 PM Võ Hoàng] NGHIEM-THU — NT-BH-053: dòng hàng Z (không hoá đơn, tài liệu 53 / 54) — cả chứng từ × loại dòng đều cờ chờ / không hoá đơn (đóng góp)
  z?: boolean;
}

export interface CardRow {
  ngay: string;
  phieu: string;
  docKey: string;
  docType: string;
  loai: string;
  dien_giai: string;
  nhap: number;
  xuat: number;
  ton_luy_ke: number;
}

const r4 = (v: number): number => Math.round(v * 10000) / 10000;

/** Tên loại dòng như MH24 / thẻ kho cũ. Xuất bán từ phiếu xuất điều chỉnh (BH06) là "Xuất điều chỉnh". */
export function moveLabel(m: Pick<MoveRow, 'kind' | 'sourceType' | 'counterBranch' | 'qty'>): string {
  switch (m.kind) {
    case 'purchase': return 'Nhập mua';
    case 'purchase_return': return 'Xuất trả nhà cung cấp';
    case 'sale': return m.sourceType === 'export_adjust' ? 'Xuất điều chỉnh' : m.qty > 0 ? 'Huỷ xuất bán' : 'Xuất bán';
    case 'sale_return': return 'Khách trả hàng';
    case 'transfer_in': return m.counterBranch ? `Nhập chuyển kho từ ${m.counterBranch}` : 'Nhập chuyển kho';
    case 'transfer_out': return m.counterBranch ? `Xuất chuyển kho đến ${m.counterBranch}` : 'Xuất chuyển kho';
    case 'adjust_in': return 'Điều chỉnh tăng';
    case 'adjust_out': return 'Điều chỉnh giảm';
    default: return m.qty >= 0 ? 'Nhập khác' : 'Xuất khác';
  }
}

/** Dựng thẻ kho: dòng đã xếp theo ngày → nhập / xuất (số dương) và tồn lũy kế từ tồn đầu kỳ. */
export function buildCard(opening: number, moves: readonly MoveRow[]): { rows: CardRow[]; tonCuoi: number } {
  let ton = r4(opening);
  const rows = moves
    .filter((m) => r4(m.qty) !== 0)
    .map((m) => {
      ton = r4(ton + m.qty);
      const loai = moveLabel(m);
      return {
        ngay: m.docDate,
        phieu: m.docNo || m.docKey,
        docKey: m.docKey,
        docType: m.docType,
        loai,
        dien_giai: (m.partnerName ? `${loai} — ${m.partnerName}` : loai) + (m.z ? ' · Z (không hoá đơn)' : ''),
        nhap: m.qty > 0 ? r4(m.qty) : 0,
        xuat: m.qty < 0 ? r4(-m.qty) : 0,
        ton_luy_ke: ton,
      };
    });
  return { rows, tonCuoi: ton };
}

/** Kiểm khoảng ngày của thẻ kho: ngày đúng khuôn, từ ≤ đến, tối đa 366 ngày. */
export function cardRangeProblem(from: string, to: string): string | null {
  const re = /^\d{4}-\d{2}-\d{2}$/;
  if (!re.test(from) || !re.test(to)) return 'Ngày phải có dạng YYYY-MM-DD';
  if (from > to) return 'Từ ngày phải trước hoặc bằng đến ngày';
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
  if (days > 366) return 'Thẻ kho xem tối đa 366 ngày một lần';
  return null;
}
