// [2026-12-31 10:25 AM Nguyễn Văn Thủy] MAU-2 — mẫu nhập thứ hai: nhập thẳng file báo cáo kế toán gửi (BC bán hàng chi tiết, BC chuyển kho chi tiết)
//   thành phiếu thật; mẫu nhập cũ giữ nguyên (đóng góp)
/**
 * Mẫu nhập theo file kế toán gửi — cột đặt đúng tên cột của file nên tự ghép, không phải sửa tệp:
 *   - Bán hàng: "BC bán hàng chi tiết" — mỗi Số phiếu một phiếu bán (Lý do XBA) hoặc phiếu trả (Lý do NTH…). Đơn giá / chiết khấu là giá gồm thuế.
 *   - Chuyển kho: "BC chuyển kho chi tiết" — mỗi Số phiếu một phiếu chuyển kho nháp (chi nhánh / kho xuất → nhận).
 * Mã hàng đuôi Z = hàng không hoá đơn: phiếu thường có mã Z thì ghi xong tự tách sang phiếu số + "Z" (bill Z chỉ chứa mã Z).
 * Phiếu vào ở Nháp rồi Trình duyệt (phiếu bán) / Nháp (chuyển kho) — duyệt cuối theo quy trình duyệt như phiếu lập tay.
 * Ô "Chỉ nhập ngày": nhập một ngày của file cả tháng (trống = mọi ngày).
 */
import { laMaZ } from '@ketoan/contracts';
import { api } from './api';
import type { NhapDong, NhapKetQua } from './nhapExcel';
import type { NhapLoaiChan } from './nhapExcelChan';
import { soNgoaiLe } from './nhapExcelNgoaiLe';

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/\s+/g, ' ').trim();
const so = (v: string | undefined): number => {
  const s = (v ?? '').replace(/\s/g, '');
  if (!s) return 0;
  // File kế toán: số máy (1234.5) hoặc có dấu nghìn (1.234,5 / 1,234.5)
  const t = /^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};
/** Ngày trong file: yyyy-mm-dd[…giờ] hoặc dd/mm/yyyy[ giờ]. */
export function ngayFile(v: string | undefined): string {
  const s = (v ?? '').trim();
  const a = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (a) return `${a[1]}-${a[2]}-${a[3]}`;
  const b = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(s);
  return b ? `${b[3]}-${b[2]!.padStart(2, '0')}-${b[1]!.padStart(2, '0')}` : '';
}
const ten = (s: string | undefined) => (s ?? '').trim();
/** Trạng thái trong file → bước của mình: nháp / trình duyệt / đã duyệt (ghi sổ). Trống = theo ngầm định của mẫu. */
type Buoc = 'nhap' | 'trinh' | 'duyet';
export function buocCua(v: string | undefined, macDinh: Buoc): Buoc {
  const f = fold(v ?? '');
  if (!f) return macDinh;
  if (/^(nhap|draft|chua|false|0|khong)/.test(f)) return 'nhap';
  if (/(trinh|cho duyet|pending|submitted)/.test(f)) return 'trinh';
  if (/(duyet|ghi so|hoan thanh|xac nhan|true|^1$|^co$|approved|posted|done)/.test(f)) return 'duyet';
  return macDinh;
}
const chiNgayCua = (rows: Record<string, string>[]) => ngayFile(rows.find((r) => ten(r.chiNgay))?.chiNgay);
const CHI_NGAY = { key: 'chiNgay', header: 'Chỉ nhập ngày', aliases: ['chi nhap ngay'], note: 'Ghi một ngày (dd/mm/yyyy) để chỉ nhập phiếu của ngày đó trong file cả tháng; trống = mọi ngày.' };

/** Chạy lần lượt `n` việc một lúc (giữ thứ tự kết quả). */
async function chayDong<T, R>(ds: T[], n: number, f: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(ds.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, ds.length) }, async () => { while (i < ds.length) { const k = i++; out[k] = await f(ds[k]!); } }));
  return out;
}
const loiCua = (e: unknown) => (e instanceof Error ? e.message : String(e));
const daCo = (e: unknown) => /đã có|trùng|already|exists/i.test(loiCua(e));

/** Gom dòng theo số phiếu; dòng thiếu số phiếu / mã hàng bỏ qua (dòng tiêu đề nhóm "Trả lại : …" của file). */
function gom(rows: Record<string, string>[], ngayKey: string) {
  const chi = chiNgayCua(rows);
  const nhom = new Map<string, Record<string, string>[]>();
  for (const r of rows) {
    if (!ten(r.docNo) || !ten(r.sku)) continue;
    if (chi && ngayFile(r[ngayKey]) !== chi) continue;
    nhom.set(ten(r.docNo), [...(nhom.get(ten(r.docNo)) ?? []), r]);
  }
  return nhom;
}
const ketQua = (out: NhapDong[]): NhapKetQua => ({ created: out.filter((r) => r.action === 'create').length, updated: 0, failed: out.filter((r) => r.action === 'error').length, rows: out });

/** Mã hàng có trong danh mục (kiểm ở bước Kiểm tra dữ liệu). */
// [2026-12-31 11:38 AM Nguyễn Văn Thủy] MAU-2 — chi nhánh trong file phải có đúng mã trong Cơ cấu tổ chức (DM16) — không đoán theo 5 số đầu; thiếu thì khai ở DM16 (đóng góp)
async function chiNhanhCo(): Promise<Set<string>> {
  return new Set((await api.get<{ code: string }[]>('/api/v1/branches')).map((b) => b.code));
}
async function maCo(skus: string[]): Promise<Set<string>> {
  const co = new Set<string>();
  for (let i = 0; i < skus.length; i += 1500) {
    const r = await api.post<{ sku: string }[]>('/api/v1/purchase/products-lookup', { skus: skus.slice(i, i + 1500) });
    for (const x of r) co.add(x.sku);
  }
  return co;
}

/* ------------------------------------------------------------------ Bán hàng — BC bán hàng chi tiết */
type Httt = { code: string; name: string };
function timHttt(ds: Httt[], v: string): string | null {
  const f = fold(v);
  if (!f) return null;
  return ds.find((m) => fold(m.code) === f || fold(m.code) === f.replace(/ /g, '-') || fold(m.name) === f)?.code ?? null;
}

/** Băm ngắn (FNV-1a 32 bit) để gắn vào khoá chống trùng. */
const bam = (t: string) => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); };

const ngoaiLeBan = soNgoaiLe();
export const BAN_FILE_KE_TOAN: NhapLoaiChan = {
  canhBaoGhi: ngoaiLeBan.canhBaoGhi,
  id: 'ban-hang-file-ke-toan', nhom: 'Chứng từ', title: 'Bán hàng — theo BC bán hàng chi tiết',
  desc: 'Mẫu 2: nhập thẳng file "BC bán hàng chi tiết" kế toán gửi — mỗi Số phiếu một phiếu bán (Lý do XBA) hoặc phiếu trả (Lý do NTH…); mã đuôi Z tự tách bill Z',
  ghiChuNhap: 'Chọn đúng file "BC bán hàng chi tiết" (không cần sửa cột). Mỗi Số phiếu thành một phiếu bán nháp rồi Trình duyệt; phiếu thường có mã hàng đuôi Z tự tách sang bill số + "Z". Đơn giá, chiết khấu là giá gồm thuế. Ô "Chỉ nhập ngày" để nhập một ngày của file cả tháng.',
  keyField: 'docNo', listPath: '/ban-hang/phieu-ban', invalidate: ['phieu-ban', 'documents'], modes: false,
  fields: [
    { key: 'docNo', header: 'Số phiếu', required: true, example: '14002AA08223', note: 'Các dòng cùng số = một phiếu. Số đuôi Z = bill không hoá đơn (chỉ mã đuôi Z).' },
    { key: 'docDate', header: 'Ngày', required: true, example: '01/07/2026', note: 'Ngày hạch toán của phiếu.' },
    { key: 'branchCode', header: 'Chi nhánh', required: true, example: '14002Plus', note: 'Mã cửa hàng / chi nhánh trong Cơ cấu tổ chức.' },
    { key: 'kho', header: 'Kho', example: '14002', note: 'Mã kho bán; trống = kho mặc định của chi nhánh.' },
    { key: 'sku', header: 'Mã hàng', required: true, example: '130181003' },
    { key: 'name', header: 'Tên hàng', note: 'Chỉ để đối chiếu.' },
    { key: 'qty', header: 'Số lượng', required: true, example: '48', note: 'Theo đơn vị cơ bản (DVCB). Phiếu trả ghi số âm cũng được.' },
    { key: 'unitPrice', header: 'Đơn giá', example: '6500', note: 'Giá gồm thuế theo đơn vị cơ bản; 0 = hàng tặng.' },
    { key: 'discount', header: 'Chiết khấu($)', aliases: ['chiet khau', 'chiet khau $', 'tien chiet khau'], note: 'Tiền chiết khấu của dòng (gồm thuế).' },
    { key: 'amount', header: 'Thành tiền', note: 'Tiền dòng — cộng làm số tiền thanh toán của phiếu.' },
    { key: 'reason', header: 'Lý do', defaultValue: 'XBA', note: 'XBA = bán; NTH… = khách trả hàng; lý do khác không nhập ở mẫu này.' },
    { key: 'partnerCode', header: 'Mã KH', aliases: ['ma khach hang'], note: 'Mã khách hàng trong danh mục; KL = khách lẻ.' },
    { key: 'partnerName', header: 'Khách hàng', aliases: ['ten khach hang'] },
    { key: 'employeeCode', header: 'Mã NV', aliases: ['ma nhan vien'] },
    { key: 'employeeName', header: 'Nhân viên', aliases: ['ten nhan vien'] },
    { key: 'payment', header: 'Hình thức TT', aliases: ['hinh thuc thanh toan'], defaultValue: 'Tiền mặt', note: 'Mã hoặc tên hình thức thanh toán (Tiền mặt, QR MBB CT…); không khớp → Tiền mặt.' },
    { key: 'paymentSplit', header: 'Chi tiết TT', aliases: ['chi tiet thanh toan', 'tach thanh toan'], example: 'Tiền mặt:52000; QR MBB CT:328500', note: 'Phiếu nhiều hình thức (Đa HTTT): tên hoặc mã hình thức:số tiền, cách nhau bằng dấu ;. Mỗi khoản thành một khoản thu riêng của phiếu.' },
    { key: 'channel', header: 'Kênh bán hàng', aliases: ['kenh ban'] },
    { key: 'lotNo', header: 'Số Lô', aliases: ['so lo', 'lotno'] },
    { key: 'expDate', header: 'EXPDATE', aliases: ['han dung', 'hsd'] },
    { key: 'note', header: 'Ghi chú', aliases: ['dien giai'] },
    { key: 'status', header: 'Trạng thái', aliases: ['tinh trang', 'trang thai phieu', 'xac nhan'], defaultValue: 'Đã duyệt', note: 'Nháp = để nháp; Chờ duyệt = Trình duyệt; Đã duyệt / ghi sổ (mặc định — bill đã bán xong) = Trình duyệt rồi Duyệt cuối, phiếu vào sổ.' },
    CHI_NGAY,
  ],
  run: async (rows, { dryRun }) => {
    const nhom = gom(rows, 'docDate');
    const dsHttt = await api.get<Httt[]>('/api/v1/posting/payment-methods').catch(() => [] as Httt[]);
    // [2026-12-31 12:34 PM Nguyễn Văn Thủy] MAU-2 — kênh bán kiểm theo danh mục Kênh bán hàng (mã hoặc tên); không có → ngoại lệ, phiếu ghi kênh mặc định (đóng góp)
    const dsKenh = (await api.get<{ items?: { code: string; name: string }[] }>('/api/v1/m/pos/channels').catch(() => ({ items: [] }))).items ?? [];
    const coKenh = (v: string) => dsKenh.some((k) => fold(k.code) === fold(v) || fold(k.name) === fold(v));
    const [co, cnCo] = await Promise.all([maCo([...new Set([...nhom.values()].flat().map((r) => ten(r.sku)))]), chiNhanhCo()]);
    if (dryRun) ngoaiLeBan.lamMoi();
    type Phieu = { so: string; rows: Record<string, string>[]; loi: string[]; body: Record<string, unknown>; tach: boolean; buoc: Buoc; xuat?: boolean };
    const ds: Phieu[] = [];
    for (const [soPhieu, list] of nhom) {
      const h = list[0]!; const loi: string[] = [];
      const date = ngayFile(h.docDate);
      if (!date) loi.push(`Ngày "${h.docDate ?? ''}" không đọc được`);
      if (!cnCo.has(ten(h.branchCode))) loi.push(`Chi nhánh ${ten(h.branchCode)} chưa có trong Cơ cấu tổ chức — khai ở DM16`);
      const lyDo = ten(h.reason).toUpperCase() || 'XBA';
      const tra = lyDo.startsWith('NTH');
      // [2026-12-31 11:38 AM Nguyễn Văn Thủy] MAU-2 — ngoại lệ không chặn: nhập y hệt chứng từ gốc (cờ chuyenDoi), liệt kê để hỏi "Vẫn muốn nhập?" (đóng góp)
      // [2026-12-31 12:34 PM Nguyễn Văn Thủy] MAU-2 — lý do khác bán / trả (XSD… xuất sử dụng) → Phiếu xuất điều chỉnh đúng lý do (hạch toán chi phí theo lý do), không làm bill giá 0 (đóng góp)
      if (!tra && lyDo !== 'XBA') {
        ngoaiLeBan.them(`Lý do ${lyDo} (không phải bán) — lập Phiếu xuất điều chỉnh lý do ${lyDo}`, soPhieu);
        for (const r of list) if (!co.has(ten(r.sku))) loi.push(`Dòng ${r._row}: mã hàng ${ten(r.sku)} không có trong danh mục`);
        ds.push({ so: soPhieu, rows: list, loi, buoc: 'duyet', tach: false, xuat: true, body: {
          mode: 'post', branchCode: ten(h.branchCode), warehouseCode: ten(h.kho), docDate: date, reasonCode: lyDo,
          description: `${soPhieu}${ten(h.note) && ten(h.note) !== '-' ? ` — ${ten(h.note)}` : ''}`.slice(0, 1000),
          lines: list.map((r, i) => ({ lineKey: String(i + 1), sku: ten(r.sku), unitQty: Math.abs(so(r.qty)), ...(ten(r.lotNo) ? { lotNo: ten(r.lotNo) } : {}), ...(ngayFile(r.expDate) ? { expDate: ngayFile(r.expDate) } : {}) })),
        } });
        continue;
      }
      if (ten(h.channel) && !coKenh(ten(h.channel))) ngoaiLeBan.them(`Kênh "${ten(h.channel)}" không có trong danh mục Kênh bán hàng — ghi kênh mặc định`, soPhieu);
      if (tra) ngoaiLeBan.them('Phiếu trả hàng không có bill gốc trên hệ thống', soPhieu);
      // [2026-12-31 12:11 PM Nguyễn Văn Thủy] MAU-2 — Đa HTTT: tách theo cột Chi tiết TT thành nhiều khoản thu (tiền mặt / chuyển khoản…) (đóng góp)
      const tach = ten(h.paymentSplit).split(';').map((x) => x.trim()).filter(Boolean).map((x) => { const i = x.lastIndexOf(':'); return { ten: x.slice(0, i).trim(), tien: Math.abs(so(x.slice(i + 1))) }; });
      const tachHttt = tach.map((x) => ({ methodCode: timHttt(dsHttt, x.ten), ten: x.ten, amount: x.tien }));
      for (const x of tachHttt) if (!x.methodCode || Number.isNaN(x.amount)) loi.push(`Chi tiết TT "${x.ten}" — hình thức không có trong danh mục hoặc số tiền sai`);
      if (!tach.length && ten(h.payment) && !timHttt(dsHttt, ten(h.payment))) ngoaiLeBan.them(`Hình thức "${ten(h.payment)}" không có trong danh mục, chưa có Chi tiết TT — ghi Tiền mặt`, soPhieu);
      const zPhieu = soPhieu.toUpperCase().endsWith('Z');
      const dong = list.filter((r) => { const q = so(r.qty); if (q === 0 && !Number.isNaN(q)) { ngoaiLeBan.them('Dòng chỉ có tiền, số lượng 0 — bỏ dòng', `${soPhieu} dòng ${r._row}`); return false; } return true; });
      if (!dong.length) loi.push('Phiếu không còn dòng hàng (mọi dòng số lượng 0)');
      const lines = dong.map((r, i) => {
        const sku = ten(r.sku); const qty = Math.abs(so(r.qty)); const gia = Math.abs(so(r.unitPrice)); const ck = Math.abs(so(r.discount));
        if (!co.has(sku)) loi.push(`Dòng ${r._row}: mã hàng ${sku} không có trong danh mục`);
        if (Number.isNaN(qty)) loi.push(`Dòng ${r._row}: số lượng "${r.qty ?? ''}" không hợp lệ`);
        if (zPhieu && !laMaZ(sku)) ngoaiLeBan.them('Bill Z có mã hàng không đuôi Z', `${soPhieu} (${sku})`);
        return { lineKey: String(i + 1), sku, qty, unitPrice: gia, discount: ck, giaGomThue: true, ...(gia === 0 ? { isGift: true } : {}),
          ...(ten(r.lotNo) ? { lotNo: ten(r.lotNo) } : {}), ...(ngayFile(r.expDate) ? { expDate: ngayFile(r.expDate) } : {}), ...(ten(r.note) && ten(r.note) !== '-' ? { note: ten(r.note).slice(0, 500) } : {}) };
      });
      const tong = Math.abs(dong.reduce((s, r) => s + (so(r.amount) || 0), 0));
      const httt = timHttt(dsHttt, ten(h.payment)) ?? 'TM';
      if (tachHttt.length && Math.abs(tachHttt.reduce((s, x) => s + (x.amount || 0), 0) - tong) > 1) loi.push(`Chi tiết TT cộng ${tachHttt.reduce((s, x) => s + (x.amount || 0), 0)} khác tiền phiếu ${tong}`);
      ds.push({ so: soPhieu, rows: list, loi, buoc: buocCua(h.status, 'duyet'), tach: !zPhieu && lines.some((l) => laMaZ(l.sku)), body: {
        docType: tra ? 'sale_return' : 'sale', docNo: soPhieu, docDate: date, branchCode: ten(h.branchCode), ...(ten(h.kho) ? { warehouseCode: ten(h.kho) } : {}),
        ...(ten(h.partnerCode) ? { partner: { code: ten(h.partnerCode), ...(ten(h.partnerName) ? { name: ten(h.partnerName) } : {}) } } : {}),
        ...(ten(h.employeeCode) ? { employee: { code: ten(h.employeeCode), ...(ten(h.employeeName) ? { name: ten(h.employeeName) } : {}) } } : {}),
        ...(ten(h.channel) && coKenh(ten(h.channel)) ? { saleChannel: ten(h.channel) } : {}),
        chuyenDoi: true,
        payments: tong === 0 ? [] : tachHttt.length ? tachHttt.map((x) => ({ methodCode: x.methodCode!, amount: x.amount })) : [{ methodCode: httt, amount: tong }], lines,
      } });
    }
    const kq = new Map<string, { loi?: string; docNo?: string }>();
    if (!dryRun) {
      // [2026-12-31 11:04 AM Nguyễn Văn Thủy] MAU-2 — song song theo kho, trong một kho lần lượt từng bill: nhiều bill cùng kho ghi song song bị deadlock ở máy chủ (đóng góp)
      const theoKho = new Map<string, Phieu[]>();
      for (const p of ds.filter((x) => !x.loi.length)) { const k = String((p.body as { warehouseCode?: string; branchCode?: string }).warehouseCode ?? (p.body as { branchCode?: string }).branchCode ?? ''); theoKho.set(k, [...(theoKho.get(k) ?? []), p]); }
      await chayDong([...theoKho.values()], 4, async (nhomKho) => { for (const p of nhomKho) await motBill(p); });
      async function motBill(p: Phieu) {
        try {
          if (p.xuat) { const x = await api.post<{ docNo?: string }>('/api/v1/m/xuat-dieu-chinh/phieu', p.body, { idempotencyKey: `mau2-xdc-${p.so}` }); kq.set(p.so, { docNo: `${p.so} → ${x.docNo ?? 'phiếu xuất điều chỉnh'}` }); return; }
          let doc: { id: string; docNo: string };
          // [2026-12-31 12:55 PM Nguyễn Văn Thủy] MAU-2 — khoá chống trùng gắn băm nội dung: file sửa (hoặc cách quy đổi đổi) thì không trả lại kết quả cũ mà đi nhánh lưu lại phiếu (đóng góp)
          try { doc = await api.post<{ id: string; docNo: string }>('/api/v1/m/phieu-ban/docs', p.body, { idempotencyKey: `mau2-ban-${p.so}-${bam(JSON.stringify(p.body))}` }); } catch (e) {
            if (!daCo(e)) throw e;
            // [2026-12-31 12:35 PM Nguyễn Văn Thủy] MAU-2 — nhập lại: phiếu đã có mà chưa duyệt cuối (lần trước dừng giữa chừng) → lưu lại thân theo file rồi đi tiếp trình duyệt / duyệt (đóng góp)
            const cu = (await api.get<{ id: string; docNo: string; status: string }[]>('/api/v1/m/phieu-ban/docs', { search: p.so }).catch(() => [])).find((x) => x.docNo === p.so); // nuot-loi: không tra được phiếu cũ thì coi như đã có, báo "(đã có)" ở dòng kết quả
            if (!cu || cu.status !== 'draft' || p.tach) { kq.set(p.so, { docNo: `${p.so} (đã có)` }); return; }
            await api.put(`/api/v1/m/phieu-ban/docs/${cu.id}`, p.body, { idempotencyKey: `mau2-ban-sua-${cu.id}-${Date.now()}` });
            doc = cu;
          }
          const ids = [doc.id]; const nos = [doc.docNo];
          const hb = bam(JSON.stringify(p.body));
          if (p.tach) {
            const t = await api.post<{ main: { id: string; docNo: string } | null; z: { id: string; docNo: string } }>(`/api/v1/m/phieu-ban/docs/${doc.id}/split-z`, {}, { idempotencyKey: `mau2-ban-tach-${p.so}` });
            ids.length = 0; nos.length = 0;
            if (t.main) { ids.push(t.main.id); nos.push(t.main.docNo); }
            ids.push(t.z.id); nos.push(t.z.docNo);
          }
          // Đi đúng vòng đời của form: Nháp → Trình duyệt → Duyệt cuối (= ghi sổ). Duyệt bị chặn (quy trình nhiều cấp, thiếu quyền) thì phiếu dừng ở Trình duyệt, báo lý do.
          const chua: string[] = [];
          for (const [i, id] of ids.entries()) {
            if (p.buoc === 'nhap') continue;
            await api.post(`/api/v1/m/phieu-ban/docs/${id}/submit`, {}, { idempotencyKey: `mau2-ban-trinh-${id}-${hb}` }).catch((e) => { if (!daCo(e) && !/đã trình|đã nộp|CONFLICT/i.test(loiCua(e))) throw e; });
            if (p.buoc !== 'duyet') continue;
            // [2026-12-31 11:16 AM Nguyễn Văn Thủy] MAU-2 — phiếu vào quy trình nhiều cấp (theo giá trị): người nhập duyệt lần lượt từng cấp đang chờ nếu được giao quyền, rồi Duyệt cuối; không có quyền thì dừng ở cấp đó, báo lý do (đóng góp)
            const capLoi = await (async () => { for (let lan = 0; lan < 5; lan++) {
              const f = await api.get<{ buoc?: { trangThai: string; hanhDong?: string }[] }>(`/api/v1/m/phieu-ban/docs/${id}/approval`).catch(() => ({ buoc: [] }));
              if (!(f.buoc ?? []).some((b) => b.hanhDong === 'khau')) break;
              await api.post(`/api/v1/m/phieu-ban/docs/${id}/approve-step`, {}, { idempotencyKey: `mau2-ban-cap-${id}-${hb}-${lan}` });
            } return ''; })().catch((e) => loiCua(e));
            if (capLoi) { chua.push(`${nos[i]}: ${capLoi}`); continue; }
            await api.post(`/api/v1/m/phieu-ban/docs/${id}/approve`, {}, { idempotencyKey: `mau2-ban-duyet-${id}-${hb}` }).catch((e) => { chua.push(`${nos[i]}: ${loiCua(e)}`); });
          }
          kq.set(p.so, chua.length ? { loi: `Đã lập + trình duyệt nhưng chưa duyệt cuối — ${chua.join('; ')}` } : { docNo: nos.join(' + ') });
        } catch (e) { kq.set(p.so, { loi: loiCua(e) }); }
     }
    }
    const out: NhapDong[] = [];
    for (const p of ds) for (const r of p.rows) {
      const k = kq.get(p.so); const errors = p.loi.length ? p.loi : k?.loi ? [k.loi] : [];
      out.push({ row: Number(r._row), key: p.so, action: errors.length ? 'error' : 'create', errors, values: { ...r, docNo: k?.docNo ?? (p.tach ? `${p.so} (+ bill Z)` : p.so) } });
    }
    return ketQua(out);
  },
};

/* ------------------------------------------------------------------ Chuyển kho — BC chuyển kho chi tiết */
const ngoaiLeCk = soNgoaiLe();
export const CHUYEN_KHO_FILE_KE_TOAN: NhapLoaiChan = {
  canhBaoGhi: ngoaiLeCk.canhBaoGhi,
  id: 'chuyen-kho-file-ke-toan', nhom: 'Chứng từ', title: 'Chuyển kho — theo BC chuyển kho chi tiết',
  desc: 'Mẫu 2: nhập thẳng file "BC chuyển kho chi tiết" kế toán gửi — mỗi Số phiếu một phiếu chuyển kho nháp; mã đuôi Z tự tách phiếu số + "Z"',
  ghiChuNhap: 'Chọn đúng file "BC chuyển kho chi tiết" (không cần sửa cột). Mỗi Số phiếu thành một phiếu chuyển kho Nháp (chưa trừ tồn); phiếu có mã hàng đuôi Z tự tách sang phiếu số + "Z". Duyệt xuất / nhận theo quy trình ở KHO01. Ô "Chỉ nhập ngày" để nhập một ngày của file cả tháng.',
  keyField: 'docNo', listPath: '/kho/chuyen-kho', invalidate: ['kho', 'documents'], modes: false,
  fields: [
    { key: 'docNo', header: 'Số phiếu', required: true, example: '14--60701010', note: 'Các dòng cùng số = một phiếu.' },
    { key: 'docDate', header: 'Ngày chứng từ', required: true, example: '01/07/2026' },
    { key: 'note', header: 'Diễn giải' },
    { key: 'fromBranch', header: 'Chi nhánh xuất', required: true, example: '14000' },
    { key: 'fromWh', header: 'Kho xuất', example: '14-HH' },
    { key: 'toBranch', header: 'Chi nhánh nhập', required: true, example: '14041' },
    { key: 'toWh', header: 'Kho nhập', example: '14041' },
    { key: 'sku', header: 'Mã hàng', required: true },
    { key: 'name', header: 'Tên hàng' },
    { key: 'unit', header: 'ĐVT', aliases: ['dvt', 'don vi tinh'] },
    { key: 'qty', header: 'Số lượng xuất', required: true, aliases: ['so luong'] },
    { key: 'recv', header: 'Số lượng nhập', note: 'Số kho nhận xác nhận — dùng khi Nhận ở KHO01.' },
    { key: 'lotNo', header: 'Số Lô', aliases: ['so lo', 'lotno'] },
    { key: 'expDate', header: 'EXPDATE', aliases: ['han dung', 'hsd'] },
    { key: 'status', header: 'Xác nhận', aliases: ['trang thai', 'tinh trang', 'da nhan'], defaultValue: 'True', note: 'Kho nhận đã xác nhận (True, mặc định) = duyệt xuất rồi nhận theo Số lượng nhập, phiếu vào sổ; False / Chờ = duyệt xuất, chờ kho nhận; Nháp = để nháp.' },
    CHI_NGAY,
  ],
  run: async (rows, { dryRun }) => {
    const nhom = gom(rows, 'docDate');
    const [co, cnCo] = await Promise.all([maCo([...new Set([...nhom.values()].flat().map((r) => ten(r.sku)))]), chiNhanhCo()]);
    if (dryRun) ngoaiLeCk.lamMoi();
    type Phieu = { so: string; rows: Record<string, string>[]; loi: string[]; body: Record<string, unknown>; tach: boolean; buoc: Buoc; nhan: { lineKey: string; sku: string; receivedQty: number }[] };
    const ds: Phieu[] = [];
    for (const [soPhieu, list] of nhom) {
      const h = list[0]!; const loi: string[] = [];
      const date = ngayFile(h.docDate);
      if (!date) loi.push(`Ngày "${h.docDate ?? ''}" không đọc được`);
      for (const c of [ten(h.fromBranch), ten(h.toBranch)]) if (!cnCo.has(c)) loi.push(`Chi nhánh ${c} chưa có trong Cơ cấu tổ chức — khai ở DM16`);
      const lines = list.map((r, i) => {
        const sku = ten(r.sku); const qty = so(r.qty);
        if (!co.has(sku)) loi.push(`Dòng ${r._row}: mã hàng ${sku} không có trong danh mục`);
        if (Number.isNaN(qty) || qty <= 0) loi.push(`Dòng ${r._row}: số lượng xuất "${r.qty ?? ''}" không hợp lệ`);
        return { lineKey: String(i + 1), sku, name: ten(r.name).slice(0, 500), unit: ten(r.unit).slice(0, 32), qty,
          ...(ten(r.lotNo) ? { lotNo: ten(r.lotNo).slice(0, 64) } : {}), ...(ngayFile(r.expDate) ? { expDate: ngayFile(r.expDate) } : {}) };
      });
      // Trạng thái: Nháp = để nháp; còn lại lập và duyệt xuất luôn (dòng mã đuôi Z tách sang phiếu số + "Z" trong cùng giao dịch); Xác nhận = True thì nhận theo Số lượng nhập.
      const t = ten(h.status); const buoc: Buoc = /^(nhap|draft)/.test(fold(t)) ? 'nhap' : buocCua(t, 'duyet') === 'duyet' ? 'duyet' : 'trinh';
      const tach = lines.some((l) => laMaZ(l.sku)) && !lines.every((l) => laMaZ(l.sku));
      ds.push({ so: soPhieu, rows: list, loi, tach, buoc, nhan: list.map((r, i) => ({ lineKey: String(i + 1), sku: ten(r.sku), receivedQty: ten(r.recv) ? so(r.recv) : so(r.qty) })), body: {
        docNo: soPhieu, docDate: date, fromBranchCode: ten(h.fromBranch), fromWarehouse: ten(h.fromWh), toBranchCode: ten(h.toBranch), toWarehouse: ten(h.toWh),
        note: ten(h.note).slice(0, 1000), lines, ...(lines.every((l) => laMaZ(l.sku)) ? { reasonCode: 'KHONG-HD' } : {}),
        ...(buoc === 'nhap' ? { mode: 'draft' } : { mode: 'ship', receiveNow: false, ...(tach ? { tachKhongXuatVat: true } : {}) }),
      } });
    }
    const kq = new Map<string, { loi?: string; docNo?: string }>();
    if (!dryRun) {
      // [2026-12-31 10:59 AM Nguyễn Văn Thủy] MAU-2 — chuyển kho chạy lần lượt: nhiều phiếu cùng kho xuất ghi song song bị deadlock ở máy chủ; phiếu đã có vẫn làm tiếp bước nhận (nhập lại file để nhận nốt) (đóng góp)
      await chayDong(ds.filter((p) => !p.loi.length), 1, async (p) => {
        try {
          let doc: { id: string; docNo: string };
          try { doc = await api.post<{ id: string; docNo: string }>('/api/v1/kho/transfers', p.body, { idempotencyKey: `mau2-ck-${p.so}` }); } catch (e) { if (!daCo(e)) throw e; if (p.buoc !== 'duyet') { kq.set(p.so, { docNo: `${p.so} (đã có)` }); return; } doc = { id: '', docNo: p.so }; }
          if (p.buoc === 'nhap') {
            if (p.tach) await api.post(`/api/v1/kho/transfers/${doc.id}/split-z`, {}, { idempotencyKey: `mau2-ck-tach-${p.so}` });
            kq.set(p.so, { docNo: p.tach ? `${p.so} + ${p.so}Z (nháp)` : `${doc.docNo} (nháp)` }); return;
          }
          // Đã duyệt xuất (cả phiếu Z tách ra nếu có). Kho nhận đã xác nhận → Nhận theo Số lượng nhập của file, từng phiếu.
          const phieu = p.tach ? [p.so, `${p.so}Z`] : [doc.docNo];
          if (p.buoc === 'duyet') {
            const chua: string[] = [];
            for (const so of phieu) {
              const ds2 = await api.get<{ id: string; docNo: string }[]>('/api/v1/kho/transfers', { search: so, from: String(p.body.docDate), to: String(p.body.docDate) }).catch(() => [] as { id: string; docNo: string }[]);
              const id = ds2.find((x) => x.docNo === so)?.id ?? (so === doc.docNo ? doc.id : undefined);
              if (!id) { chua.push(`${so}: không tìm thấy phiếu để nhận`); continue; }
              const d = await api.get<{ id: string; status: string; lines: { lineKey: string; sku: string; qty: number }[] }>(`/api/v1/kho/transfers/${id}`);
              if (d.status === 'received') continue;
              const theoMa = new Map<string, number>(); for (const x of p.nhan) theoMa.set(x.sku, (theoMa.get(x.sku) ?? 0) + x.receivedQty);
              const lines = (d.lines ?? []).map((l) => ({ lineKey: l.lineKey, receivedQty: Math.min(l.qty, theoMa.get(l.sku) ?? l.qty) }));
              await api.post(`/api/v1/kho/transfers/${d.id}/receive`, { receivedDate: String(p.body.docDate), lines, note: '' }, { idempotencyKey: `mau2-ck-nhan-${so}` }).catch((e) => { chua.push(`${so}: ${loiCua(e)}`); });
            }
            kq.set(p.so, chua.length ? { loi: `Đã duyệt xuất nhưng chưa nhận — ${chua.join('; ')}` } : { docNo: `${phieu.join(' + ')} (đã nhận)` });
          } else kq.set(p.so, { docNo: `${phieu.join(' + ')} (chờ nhận)` });
        } catch (e) { kq.set(p.so, { loi: loiCua(e) }); }
      });
    }
    const out: NhapDong[] = [];
    for (const p of ds) for (const r of p.rows) {
      const k = kq.get(p.so); const errors = p.loi.length ? p.loi : k?.loi ? [k.loi] : [];
      out.push({ row: Number(r._row), key: p.so, action: errors.length ? 'error' : 'create', errors, values: { ...r, docNo: k?.docNo ?? (p.tach ? `${p.so} (+ phiếu Z)` : p.so) } });
    }
    return ketQua(out);
  },
};
