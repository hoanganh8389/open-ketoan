/**
 * PHASE-044 G06 — in Bảng thanh toán tiền lương (mẫu 02-LĐTL, TT 200 / TT 133) có cột ký nhận, và phiếu lương từng người (in / lưu PDF
 * bằng hộp in của trình duyệt để nhân sự gửi). Dựng trong module như `xuat-dieu-chinh/web/screens/In02VT.tsx` (module không import apps/web,
 * ui-kit chưa có khung in). Hàm dựng HTML là hàm thuần — test dùng lại; `inBangLuong` / `inPhieuLuong` mở cửa sổ in.
 * Dòng nhóm lương bảo mật mà người xem không có quyền (`masked`) không in, chỉ ghi số dòng đã ẩn.
 */
// [2026-12-16 04:07 PM khanhtd] PHASE-044 — G06 (S044-19): in 02-LĐTL có ký nhận + phiếu lương từng người (đóng góp)
// [2026-12-18 08:46 AM khanhtd] PHASE-044 — G16 / NT-NS-008: dùng chung esc / tien / moIn cho bản in chứng từ khấu trừ (in-ctkt.ts) (đóng góp)
import { BENEFIT_KIND, type PayLine, type PayResult, type Run } from './lib';

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
export const tien = (n: number) => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(Math.round(n));
const thang = (period: string) => `${period.slice(5, 7)}/${period.slice(0, 4)}`;

/** Bảng chưa duyệt thì in kèm dòng "BẢN TÍNH THỬ" — không dùng để ký nhận tiền. */
export const banNhap = (run: Pick<Run, 'status'>) => run.status === 'draft' || run.status === 'submitted' || run.status === 'cancelled';

/** Các cột tiền của một dòng 02-LĐTL; khấu trừ = BH người lao động + đoàn phí + thuế + thu hồi + khoản trừ khác; kỳ II = thực lĩnh − tạm ứng. */
export function cotLuong(l: PayLine): { days: number; gross: number; advance: number; bhxh: number; bhyt: number; bhtn: number; union: number; pit: number; other: number; deduct: number; net: number; transfer: number } | null {
  const r = l.result;
  if (!r || l.masked) return null;
  const other = (l.inputs?.recovery ?? 0) + (l.inputs?.otherDeductions ?? 0);
  return {
    days: l.inputs?.paidDays ?? 0, gross: r.gross, advance: r.advance, bhxh: r.employeeIns.bhxh, bhyt: r.employeeIns.bhyt, bhtn: r.employeeIns.bhtn,
    union: r.unionFee, pit: r.pit, other, deduct: r.employeeIns.total + r.unionFee + r.pit + other, net: r.net, transfer: r.transfer,
  };
}

const KHUNG = `body{font-family:'Times New Roman',serif;font-size:12px} .page{page-break-after:always;padding:12px} h2{text-align:center;margin:6px 0}
  .c{text-align:center} .r{text-align:right} .hd{display:flex;justify-content:space-between} table{width:100%;border-collapse:collapse;margin-top:8px}
  th,td{border:1px solid #333;padding:3px 4px} th{font-weight:bold} .ky{display:flex;justify-content:space-around;margin-top:28px;font-weight:bold;text-align:center}
  .ky small{display:block;font-weight:normal;font-style:italic} .nhap{color:#b00;text-align:center;font-weight:bold} .kyn{width:90px}
  @page{size:A4 landscape;margin:10mm} .phieu{max-width:620px;margin:0 auto} .phieu td{border:none;border-bottom:1px dotted #999}`;

/** HTML mẫu 02-LĐTL của một bảng lương (thuần). */
export function bang02LDTL(run: Run, donVi: string): string {
  const lines = run.lines ?? [];
  const rows = lines.map(cotLuong);
  const shown = rows.filter((x): x is NonNullable<typeof x> => x !== null);
  const hidden = rows.length - shown.length;
  const sum = (k: keyof (typeof shown)[number]) => shown.reduce((a, x) => a + x[k], 0);
  let stt = 0;
  const body = lines.map((l, i) => {
    const x = rows[i];
    if (!x) return '';
    stt += 1;
    return `<tr><td class="c">${stt}</td><td>${esc(l.employeeCode)}</td><td>${esc(l.employeeName)}</td><td class="r">${x.days}</td><td class="r">${tien(x.gross)}</td>
      <td class="r">${tien(x.advance)}</td><td class="r">${tien(x.bhxh)}</td><td class="r">${tien(x.bhyt)}</td><td class="r">${tien(x.bhtn)}</td><td class="r">${tien(x.union)}</td>
      <td class="r">${tien(x.pit)}</td><td class="r">${tien(x.other)}</td><td class="r">${tien(x.deduct)}</td><td class="r">${tien(x.transfer)}</td><td class="kyn"></td></tr>`;
  }).join('');
  const tong = (['gross', 'advance', 'bhxh', 'bhyt', 'bhtn', 'union', 'pit', 'other', 'deduct', 'transfer'] as const).map((k) => `<td class="r"><b>${tien(sum(k))}</b></td>`).join('');
  return `<section class="page">
    <div class="hd"><div><b>Đơn vị:</b> ${esc(donVi)}<br><b>Bộ phận:</b> Chi nhánh ${esc(run.branchCode)}</div><div class="r"><b>Mẫu số 02 - LĐTL</b></div></div>
    <h2>BẢNG THANH TOÁN TIỀN LƯƠNG</h2>
    <div class="c">Tháng ${esc(thang(run.period))}${run.docNo ? ` — Số: ${esc(run.docNo)}` : ''}</div>
    ${banNhap(run) ? '<p class="nhap">BẢN TÍNH THỬ — bảng chưa duyệt, không dùng để ký nhận tiền</p>' : ''}
    <!-- vf-ngoai-le: mẫu in Bảng thanh toán tiền lương 02-LĐTL (chuỗi HTML in, đúng mẫu chế độ kế toán) (đóng góp) -->
    <table><thead>
      <tr><th rowspan="2">STT</th><th rowspan="2">Mã NV</th><th rowspan="2">Họ và tên</th><th rowspan="2">Ngày công</th><th rowspan="2">Tổng thu nhập</th><th rowspan="2">Tạm ứng kỳ I</th>
        <th colspan="7">Các khoản phải khấu trừ</th><th colspan="2">Kỳ II được lĩnh</th></tr>
      <tr><th>BHXH</th><th>BHYT</th><th>BHTN</th><th>Đoàn phí</th><th>Thuế TNCN</th><th>Khác</th><th>Cộng</th><th>Số tiền</th><th>Ký nhận</th></tr>
    </thead><tbody>${body}</tbody>
    <tfoot><tr><td colspan="4" class="r"><b>Cộng</b></td>${tong}<td></td></tr></tfoot></table>
    ${hidden ? `<p><i>Có ${hidden} dòng thuộc nhóm lương bảo mật không in (người in không có quyền xem).</i></p>` : ''}
    <div class="ky"><div>Người lập biểu<small>(Ký, họ tên)</small></div><div>Kế toán trưởng<small>(Ký, họ tên)</small></div><div>Giám đốc<small>(Ký, họ tên, đóng dấu)</small></div></div>
  </section>`;
}

const dong = (nhan: string, so: number, dam = false) => `<tr><td>${dam ? `<b>${esc(nhan)}</b>` : esc(nhan)}</td><td class="r">${dam ? `<b>${tien(so)}</b>` : tien(so)}</td></tr>`;

/** HTML phiếu lương của một nhân viên (thuần); dòng bảo mật / chưa tính trả chuỗi rỗng. */
export function phieuLuong(run: Run, l: PayLine, donVi: string): string {
  const x = cotLuong(l);
  const r = l.result as PayResult | null;
  if (!x || !r) return '';
  const earn = r.earnings.map((e) => dong(e.label, e.amount)).join('');
  // [2026-12-21 11:09 AM khanhtd] PHASE-044 — G12 / NT-NS-006: khoản BHXH trả thay ghi riêng, ngoài thu nhập và thực lĩnh (đóng góp)
  const bhxh = (run.benefits ?? []).filter((b) => b.employeeId === l.employeeId);
  const troCap = bhxh.map((b) => dong(`Trợ cấp BHXH trả thay: ${BENEFIT_KIND[b.kind]} (quyết định ${b.decisionNo})`, b.amount)).join('');
  return `<section class="page phieu">
    <div class="hd"><div><b>${esc(donVi)}</b><br>Chi nhánh ${esc(run.branchCode)}</div><div class="r">Kỳ lương ${esc(thang(run.period))}</div></div>
    <h2>PHIẾU LƯƠNG</h2>
    ${banNhap(run) ? '<p class="nhap">BẢN TÍNH THỬ — bảng chưa duyệt</p>' : ''}
    <p><b>Nhân viên:</b> ${esc(l.employeeCode)} — ${esc(l.employeeName)}${l.contractNo ? ` · HĐ ${esc(l.contractNo)}` : ''}<br><b>Ngày công:</b> ${x.days}</p>
    <!-- vf-ngoai-le: phiếu lương in / PDF gửi nhân viên (chuỗi HTML in) (đóng góp) -->
    <table><tbody>
      ${earn}${dong('Tổng thu nhập', x.gross, true)}
      ${dong('BHXH (người lao động)', x.bhxh)}${dong('BHYT (người lao động)', x.bhyt)}${dong('BHTN (người lao động)', x.bhtn)}
      ${x.union ? dong('Đoàn phí', x.union) : ''}${dong('Thuế TNCN', x.pit)}${x.other ? dong('Thu hồi / khoản trừ khác', x.other) : ''}
      ${dong('Cộng khấu trừ', x.deduct, true)}${dong('Thực lĩnh', x.net, true)}${x.advance ? dong('Đã tạm ứng', x.advance) : ''}${dong('Còn được nhận', x.transfer, true)}
      ${troCap ? `${troCap}${dong('Tổng được nhận, gồm trợ cấp BHXH', x.transfer + bhxh.reduce((a, b) => a + b.amount, 0), true)}` : ''}
    </tbody></table>
    <p><i>Phiếu lương chỉ gửi riêng cho nhân viên có tên trên phiếu.</i></p>
  </section>`;
}

export function moIn(title: string, html: string, doc?: boolean): void {
  const w = window.open('', '_blank');
  if (!w) return;
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${KHUNG}${doc ? '@page{size:A4 portrait}' : ''}</style></head><body>${html}</body></html>`);
  w.document.close();
  w.focus();
  w.print();
}

export const inBangLuong = (run: Run, donVi: string) => moIn(`02-LĐTL ${run.period} ${run.branchCode}`, bang02LDTL(run, donVi));

/** Phiếu lương cả bảng (mỗi người một trang) hoặc một người (`employeeId`). */
export function inPhieuLuong(run: Run, donVi: string, employeeId?: string): void {
  const lines = (run.lines ?? []).filter((l) => !employeeId || l.employeeId === employeeId);
  moIn(`Phiếu lương ${run.period} ${run.branchCode}`, lines.map((l) => phieuLuong(run, l, donVi)).join(''), true);
}
