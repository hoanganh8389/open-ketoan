/**
 * BH18 các thẻ. NT-BH-084 gom mọi màn chính sách khuyến mại vào 8 thẻ; NT-BH-099 thu còn 3 thẻ:
 *   Tổng quan (thay Kiểm soát) · CTKM (danh sách + nháp / chờ duyệt / bị từ chối + chương trình có hạn mức cửa hàng cũ) · Báo cáo (ô chọn báo cáo).
 * Thẻ và báo cáo hiện theo quyền (không đổi quyền so với 8 thẻ cũ); địa chỉ cũ (?the=…, đường BH24 / BH25) mở đúng chỗ mới.
 * Hàm thuần — test ở modules/pos/test/nt-bh-084-bh18-the.test.ts và nt-bh-099-bh18-ba-the.test.ts.
 */
// [2026-12-03 08:45 PM Võ Hoàng] NGHIEM-THU — NT-BH-084: danh sách thẻ BH18 theo quyền, thẻ mở từ địa chỉ (?the= hoặc đường cũ BH24 / BH25) (đóng góp)
// [2026-12-07 11:50 AM Võ Hoàng] NGHIEM-THU — NT-BH-099 B1: BH18 còn 3 thẻ Tổng quan · CTKM · Báo cáo; báo cáo chọn trong thẻ Báo cáo theo quyền; địa chỉ cũ → thẻ / báo cáo / lọc mới (đóng góp)

export type TheBh18 = 'tong-quan' | 'ctkm' | 'bao-cao';
// [2026-12-07 11:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-100 (D4): thêm báo cáo Nhật ký thay đổi CTKM (đóng góp)
export type BaoCaoBh18 = 'theo-ct' | 'han-muc' | 'chi-phi-km' | 'quyet-toan-qua' | 'nhat-ky-ctkm';
/**
 * Lọc trạng thái ở thẻ CTKM: trạng thái chương trình đã phát hành (running / upcoming / stopped / ended), trạng thái bản chưa phát hành
 * (draft Nháp / pending Chờ duyệt / rejected Bị từ chối) hoặc `han-muc-cu` = chương trình có hạn mức cửa hàng (loại BH12 cũ). Trống = mọi chương trình.
 */
export type LocCtkm = '' | 'running' | 'upcoming' | 'stopped' | 'ended' | 'draft' | 'pending' | 'rejected' | 'han-muc-cu';
export const LOC_NHAP: readonly LocCtkm[] = ['draft', 'pending', 'rejected'];
const LOC_HOP_LE: readonly LocCtkm[] = ['running', 'upcoming', 'stopped', 'ended', ...LOC_NHAP, 'han-muc-cu'];

/** Quyền của BH18 cũ (đọc danh mục) và của BH24 / BH25 cũ (báo cáo máy bán) — không đổi (C5 NT-BH-084). */
export const QUYEN_KM = 'catalog:read';
export const QUYEN_BAO_CAO = 'pos:report';
// [2026-12-04 10:55 AM Võ Hoàng] NGHIEM-THU — NT-BH-085 K1 / K10: thẻ Kiểm soát theo quyền riêng (đóng góp)
/** Quyền thẻ Tổng quan (trước là thẻ Kiểm soát, NT-BH-085 K10). */
export const QUYEN_KIEM_SOAT = 'pos:promo-control';

export type TheInfo = { key: TheBh18; label: string; title: string; quyen: readonly string[] };
export type BaoCaoInfo = { key: BaoCaoBh18; label: string; title: string; quyen: string; path: string };
const BH18 = '/app/pos/khuyen-mai';

export const THE_BH18: readonly TheInfo[] = [
  { key: 'tong-quan', label: 'Tổng quan', title: 'Số liệu theo kỳ, số cảnh báo (lệch phạm vi, tặng thiếu quà, giảm / quà tay, hạn mức / ngân sách sắp hết / vượt…) bấm ra bảng, cảnh báo cần xử lý', quyen: [QUYEN_KIEM_SOAT] },
  { key: 'ctkm', label: 'CTKM', title: 'Danh sách chương trình khuyến mại (đang chạy, sắp chạy, đã ngừng, đã hết, nháp, chờ duyệt, bị từ chối); bấm đúp xem đủ khai báo; Thêm / Sửa / Duyệt', quyen: [QUYEN_KM] },
  { key: 'bao-cao', label: 'Báo cáo', title: 'Chọn báo cáo: theo chương trình × cửa hàng, theo hạn mức, chi phí khuyến mại, quyết toán quà, nhật ký thay đổi CTKM', quyen: [QUYEN_KM, QUYEN_BAO_CAO, QUYEN_KIEM_SOAT] },
];

export const BAO_CAO_BH18: readonly BaoCaoInfo[] = [
  { key: 'theo-ct', label: 'Theo chương trình × cửa hàng', title: 'Khuyến mại đã dùng theo chương trình × cửa hàng × kỳ: số đơn, tiền giảm, số quà, lượt / hạn mức; bấm xem đơn', quyen: QUYEN_KM, path: BH18 },
  { key: 'han-muc', label: 'Theo hạn mức', title: 'Hạn mức số lượng / ngân sách của chương trình (đã tặng, đã giảm, % ngân sách) và hạn mức theo cửa hàng của chương trình có hạn mức cửa hàng: đã dùng, còn lại, tốc độ', quyen: QUYEN_KM, path: BH18 },
  { key: 'chi-phi-km', label: 'Chi phí khuyến mại', title: 'Chi phí từng chương trình / đợt voucher / đổi điểm: tiền giảm, quà theo giá vốn, % chi phí / doanh thu', quyen: QUYEN_BAO_CAO, path: '/app/pos/chi-phi-km' },
  { key: 'quyet-toan-qua', label: 'Quyết toán quà', title: 'Quà khách đã nhận theo từng lần nhận, trừ quà trả lại; tổng hợp theo khách / chương trình / mã quà / cửa hàng', quyen: QUYEN_BAO_CAO, path: '/app/pos/quyet-toan-qua' },
  { key: 'nhat-ky-ctkm', label: 'Nhật ký thay đổi CTKM', title: 'Mỗi lần đổi chương trình đang chạy (bản mới, dừng, sửa hạn mức / ngân sách): lúc nào, ai, trường đổi cũ → mới, số chứng từ đã chạy theo bản cũ', quyen: QUYEN_KIEM_SOAT, path: BH18 },
];

/** Thẻ người dùng được xem: có ít nhất một quyền của thẻ. */
export const theDuocXem = (can: (p: string) => boolean): TheInfo[] => THE_BH18.filter((t) => t.quyen.some(can));
/** Báo cáo người dùng được chọn trong thẻ Báo cáo. */
export const baoCaoDuocXem = (can: (p: string) => boolean): BaoCaoInfo[] => BAO_CAO_BH18.filter((b) => can(b.quyen));

/** Vị trí trên màn: thẻ, báo cáo đang chọn (thẻ Báo cáo), lọc trạng thái (thẻ CTKM). */
export type ViTri = { the: TheBh18; baoCao: BaoCaoBh18 | null; loc: LocCtkm };

/** `?the=` của 8 thẻ cũ (NT-BH-084) → chỗ mới. */
const THE_CU: Record<string, Partial<ViTri>> = {
  km: { the: 'ctkm' }, 'han-muc': { the: 'ctkm', loc: 'han-muc-cu' }, nhap: { the: 'ctkm', loc: 'pending' }, 'kiem-soat': { the: 'tong-quan' },
  'bao-cao-km': { the: 'bao-cao', baoCao: 'theo-ct' }, 'bao-cao': { the: 'bao-cao', baoCao: 'han-muc' },
  'chi-phi-km': { the: 'bao-cao', baoCao: 'chi-phi-km' }, 'quyet-toan-qua': { the: 'bao-cao', baoCao: 'quyet-toan-qua' },
};

/**
 * Chỗ mở khi vào màn: đường cũ BH24 / BH25 → Báo cáo tương ứng; `?the=` (mới hoặc 8 thẻ cũ), `?bao-cao=`, `?trang-thai=`.
 * Thẻ / báo cáo không được xem → thẻ / báo cáo đầu tiên được xem. Không thẻ nào được xem → null.
 */
export function viTriTuDiaChi(pathname: string, search: string, can: (p: string) => boolean): ViTri | null {
  const xem = theDuocXem(can);
  if (!xem.length) return null;
  const bc = baoCaoDuocXem(can);
  const q = new URLSearchParams(search);
  let want: Partial<ViTri> = {};
  const path = pathname.replace(/\/+$/, '');
  const theoDuong = BAO_CAO_BH18.find((b) => b.path !== BH18 && path.endsWith(b.path));
  if (theoDuong) want = { the: 'bao-cao', baoCao: theoDuong.key };
  else {
    const t = q.get('the') ?? '';
    // `?the=bao-cao` không kèm `?bao-cao=` là địa chỉ cũ của thẻ Báo cáo hạn mức (địa chỉ mới của thẻ Báo cáo luôn ghi báo cáo đang chọn).
    if (t === 'bao-cao' && !q.has('bao-cao')) want = { ...THE_CU[t] };
    else if (THE_BH18.some((x) => x.key === t)) want = { the: t as TheBh18 };
    else if (THE_CU[t]) want = { ...THE_CU[t] };
  }
  const b = q.get('bao-cao');
  if (b && BAO_CAO_BH18.some((x) => x.key === b)) want.baoCao = b as BaoCaoBh18;
  const l = q.get('trang-thai');
  if (l && LOC_HOP_LE.includes(l as LocCtkm)) want.loc = l as LocCtkm;
  const the = xem.find((x) => x.key === want.the)?.key ?? xem[0]!.key;
  const baoCao = the === 'bao-cao' ? (bc.find((x) => x.key === want.baoCao) ?? bc[0])?.key ?? null : null;
  return { the, baoCao, loc: the === 'ctkm' ? want.loc ?? '' : '' };
}

/**
 * Địa chỉ của một chỗ: báo cáo Chi phí KM / Quyết toán quà giữ đường cũ BH24 / BH25 (tải lại vẫn qua đúng quyền báo cáo); còn lại
 * /app/pos/khuyen-mai?the=…(&bao-cao=…)(&trang-thai=…). Giữ các tham số khác (vd ?ct= của form, ?xem= của chi tiết).
 */
export function diaChiViTri(v: ViTri, search = ''): string {
  const q = new URLSearchParams(search);
  for (const k of ['the', 'bao-cao', 'trang-thai']) q.delete(k);
  const bc = v.the === 'bao-cao' && v.baoCao ? BAO_CAO_BH18.find((x) => x.key === v.baoCao) : undefined;
  const path = bc && bc.path !== BH18 ? bc.path : BH18;
  if (path === BH18) {
    q.set('the', v.the);
    if (v.the === 'bao-cao' && v.baoCao) q.set('bao-cao', v.baoCao);
    if (v.the === 'ctkm' && v.loc) q.set('trang-thai', v.loc);
  }
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}

// [2026-12-07 03:30 PM Võ Hoàng] NGHIEM-THU — NT-BH-099 B8: đổi thẻ giữ báo cáo / trạng thái đã chọn của thẻ kia; bấm đúp ở Tổng quan mở CTKM (đóng góp)
/**
 * Đổi sang thẻ `the`: giữ báo cáo đang chọn (thẻ Báo cáo) và trạng thái đang lọc (thẻ CTKM) để quay lại thấy như cũ — địa chỉ chỉ ghi phần
 * của thẻ đang xem (`diaChiViTri`). Vào thẻ Báo cáo lần đầu → `baoCaoMacDinh` (báo cáo đầu tiên được xem).
 */
export function chuyenThe(v: ViTri, the: TheBh18, baoCaoMacDinh: BaoCaoBh18 | null): ViTri {
  return { ...v, the, baoCao: the === 'bao-cao' ? v.baoCao ?? baoCaoMacDinh : v.baoCao };
}

/** Bấm đúp dòng có mã chương trình ở thẻ Tổng quan → thẻ CTKM (giữ lọc trạng thái, báo cáo); mã trống → null (không đổi gì). */
export function moCtkmTuTongQuan(v: ViTri, key: string | null | undefined): ViTri | null {
  return key && key.trim() ? chuyenThe(v, 'ctkm', null) : null;
}

/** Tên thẻ CTKM kèm số bản chờ duyệt, vd "CTKM (2 chờ duyệt)"; không có thì chỉ "CTKM". */
export const nhanTheCtkm = (choDuyet: number): string => (choDuyet > 0 ? `CTKM (${choDuyet} chờ duyệt)` : 'CTKM');
