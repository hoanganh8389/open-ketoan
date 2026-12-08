// [2026-12-08 kiennt] NT-KHO-009 — CHỨNG TỪ NGUỒN MỞ THẲNG FORM GỐC: định danh chứng từ ở sổ chứng từ (doc_ref) → đường dẫn màn của phân hệ,
//   kèm ?mo=<id> để màn đó tự mở phiếu. Loại chưa có màn mở theo đường dẫn → null (nơi gọi mở hộp xem của Sổ chứng từ) (đóng góp)
const MAN: [prefix: string, path: string][] = [
  ['mua-hang.document:', '/mua-hang/tong-hop'], // MH11 Chứng từ mua hàng (?mo=<id hoặc số phiếu>)
  ['kho.transfer:', '/kho/chuyen-kho'],         // KHO01 Phiếu chuyển kho
  ['kho.kiem-ke:', '/kho/kiem-ke'],             // KHO02 Biên bản kiểm kê
  ['kho.nhap:', '/kho/phieu-nhap'],             // KHO08 Phiếu nhập kho (?mo=<doc_ref>)
  ['kho.xuat:', '/kho/phieu-xuat'],             // KHO09 Phiếu xuất kho (?mo=<doc_ref>)
];

/** Đường dẫn mở thẳng form gốc của chứng từ; null = chưa có màn mở theo đường dẫn. */
export function duongDanChungTu(ref: string): string | null {
  const m = MAN.find(([p]) => ref.startsWith(p));
  if (!m) return null;
  const id = m[0].startsWith('kho.nhap') || m[0].startsWith('kho.xuat') ? ref : ref.slice(m[0].length);
  return id ? `${m[1]}?mo=${encodeURIComponent(id)}` : null;
}
