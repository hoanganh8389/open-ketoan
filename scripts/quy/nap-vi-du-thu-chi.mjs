#!/usr/bin/env node
// [2026-12-01 10:50 AM khanhtd] NGHIEM-THU — NT-QUY-002 · bộ ví dụ: nạp chứng từ mẫu thu chi vào đơn vị test MỚI qua API, tự kiểm mỗi ví dụ hiện ở màn nào (đóng góp)
/**
 * BỘ VÍ DỤ THU CHI — test chứng từ ↔ bút toán ở ACC51–54 và Sổ quỹ ACC55 / Tiền gửi ACC56 (phiếu NT-QUY-002 §10).
 *
 *   node scripts/quy/nap-vi-du-thu-chi.mjs                 XEM TRƯỚC: in danh sách ví dụ, không ghi gì
 *   VD_CHAY=1 node scripts/quy/nap-vi-du-thu-chi.mjs       nạp thật rồi kiểm
 *   VD_KIEM=1 node scripts/quy/nap-vi-du-thu-chi.mjs       chỉ kiểm lại (đơn vị đã nạp)
 *
 * Biến môi trường:
 *   VD_TENANT    mã đơn vị test MỚI (bắt buộc) — tạo bằng:
 *                SEED_TENANT_CODE=vdquy SEED_TENANT_NAME="Ví dụ thu chi" SEED_ADMIN_EMAIL=vd@ketoan.local SEED_ADMIN_PASSWORD=<mật khẩu> SEED_API_KEY= npm run db:seed
 *   VD_EMAIL     email quản trị của đơn vị đó          VD_PASSWORD  mật khẩu
 *   VD_API       địa chỉ API (mặc định http://127.0.0.1:4100 — npm run dev -- --api-only)
 *
 * Đơn vị phải MỚI (chưa có chứng từ): sổ chỉ thêm, không làm sạch sổ để nạp lại (R-LEDGER-1, R-REV-11) — muốn chạy lại thì tạo đơn vị mới.
 * Công cụ bật "định khoản ngay" cho đơn vị test (như bộ test) để chứng từ vào sổ ngay, không chờ trạm ACC14.
 * Số tài khoản ở cột "bút toán" là tài khoản mặc định của đơn vị mới (gói bizcity.vn-tt99.nen); 112x = tài khoản ngân hàng của hình thức CK.
 * Mọi chứng từ đi qua đúng API của giao diện / máy bán (cửa nạp, phiếu tay); công cụ không ghi thẳng CSDL.
 */

const TENANT = process.env.VD_TENANT;
const EMAIL = process.env.VD_EMAIL;
const PASSWORD = process.env.VD_PASSWORD;
const API = (process.env.VD_API || 'http://127.0.0.1:4100').replace(/\/$/, '');
const CHAY = process.env.VD_CHAY === '1';
const CHI_KIEM = process.env.VD_KIEM === '1';
const FROM = '2026-11-01';
const TO = '2026-11-30';

const vnd = (n) => Number(n).toLocaleString('vi-VN');

/** Đơn bán / trả hàng như máy bán gửi: một dòng sữa, thuế 8%, thanh toán theo hình thức. */
const ban = (docNo, docDate, total, methodCode, over = {}) => {
  const beforeTax = Math.round(total / 1.08);
  return {
    docType: 'sale', docKey: `vd-quy:CN01:${docNo}`, version: 1, branchCode: 'CN01', docNo, docDate,
    partner: { code: 'KH-VD01', name: 'Khách ví dụ 01' },
    lines: [{ lineKey: 'l1', sku: 'VD-SUA01', name: 'Sữa bột ví dụ 900g', unit: 'Hộp', qty: 1, amountBeforeTax: beforeTax, taxCode: 'R08', taxAmount: total - beforeTax }],
    payments: [{ methodCode, amount: total }],
    totals: { beforeTax, tax: total - beforeTax, total },
    ...over,
  };
};
const chuyen = (docNo, docDate, total, toBranchCode, toMethodCode, over = {}) => ({
  docType: 'cash_transfer', docKey: `vd-quy:${docNo}`, branchCode: 'CN01', toBranchCode, docNo, docDate,
  fromMethodCode: 'TM', toMethodCode, status: 'sent', totals: { total }, ...over,
});

/**
 * Ví dụ: chứng từ gửi lên + chỗ phải thấy. `buoc` gửi theo thứ tự; `thay` = dòng phải có ở khung "Tiền từ chứng từ khác"
 * (kind, chi nhánh, thu, chi); `list` = phiếu tay phải có ở danh sách chính; `khong` = không được hiện ở khung.
 */
const VI_DU = [
  { vd: 'VD01', ten: 'Bán hàng thu tiền mặt', man: 'ACC51 Thu, chi tiền · Phiếu thu (khung, tiền vào)', but: 'Nợ 1311 / Có 51111, 33311 (bán) + Nợ 1111 / Có 1311 (thu tiền)',
    buoc: [['doc', ban('HD-VD01', '2026-11-05', 200000, 'TM')]], thay: [['cash', 'CN01', 'HD-VD01', 200000, 0]] },
  { vd: 'VD02', ten: 'Bán hàng chuyển khoản', man: 'ACC54 Thu, chi tiền gửi · Giấy báo có (khung, tiền vào)', but: 'Nợ 1311 / Có 51111, 33311 (bán) + Nợ 112x / Có 1311 (thu tiền)',
    buoc: [['doc', ban('HD-VD02', '2026-11-05', 300000, 'CK')]], thay: [['bank', 'CN01', 'HD-VD02', 300000, 0]] },
  { vd: 'VD03', ten: 'Khách trả hàng, hoàn tiền mặt', man: 'ACC51 · Phiếu chi ACC52 (khung, tiền ra)', but: 'Nợ 52131, 33311 / Có 1311 (trả hàng) + Nợ 1311 / Có 1111 (hoàn tiền)',
    buoc: [['doc', ban('TH-VD01', '2026-11-06', 50000, 'TM', { docType: 'sale_return', docKey: 'vd-quy:CN01:TH-VD01' })]], thay: [['cash', 'CN01', 'TH-VD01', 0, 50000]] },
  { vd: 'VD04', ten: 'Thu tiền khách trả nợ (tiền mặt)', man: 'ACC51 · Phiếu thu (khung, tiền vào)', but: 'Nợ 1111 / Có 1311 (đối tượng KH-VD01)',
    buoc: [['doc', { docType: 'customer_payment', docKey: 'vd-quy:PT-VD01', branchCode: 'CN01', docNo: 'PT-VD01', docDate: '2026-11-07',
      partner: { code: 'KH-VD01', name: 'Khách ví dụ 01' }, methodCode: 'TM', lines: [{ lineKey: '1', amount: 500000 }], totals: { total: 500000 } }]],
    thay: [['cash', 'CN01', 'PT-VD01', 500000, 0]] },
  { vd: 'VD05', ten: 'Trả tiền nhà cung cấp (chuyển khoản)', man: 'ACC54 · Giấy báo nợ (khung, tiền ra)', but: 'Nợ 3312 / Có 112x (đối tượng NCC-VD01)',
    buoc: [['doc', { docType: 'supplier_payment', docKey: 'vd-quy:PC-VD01', branchCode: 'CN01', docNo: 'PC-VD01', docDate: '2026-11-08',
      partner: { code: 'NCC-VD01', name: 'Nhà cung cấp ví dụ 01' }, methodCode: 'CK', lines: [{ lineKey: '1', amount: 400000 }], totals: { total: 400000 } }]],
    thay: [['bank', 'CN01', 'PC-VD01', 0, 400000]] },
  { vd: 'VD06', ten: 'Chuyển tiền quỹ CN01 → quỹ CN02, kế toán xác nhận đã nhận', man: 'ACC51 lọc CN01 (chi) và lọc CN02 (thu) · Phiếu chuyển tiền Q2', but: 'CN01: Nợ 11319 / Có 1111 · CN02: Nợ 1111 / Có 11319',
    buoc: [['doc', chuyen('CT-VD01', '2026-11-10', 5000000, 'CN02', 'TM')], ['doc', chuyen('CT-VD01', '2026-11-10', 5000000, 'CN02', 'TM', { version: 2, status: 'received' })]],
    thay: [['cash', 'CN01', 'CT-VD01', 0, 5000000], ['cash', 'CN02', 'CT-VD01', 5000000, 0]] },
  { vd: 'VD07', ten: 'Nộp tiền mặt vào ngân hàng (cùng chi nhánh)', man: 'ACC51 (chi) và ACC54 (thu) — một chứng từ, hai màn', but: 'Nợ 112x / Có 1111',
    buoc: [['doc', chuyen('CT-VD02', '2026-11-12', 1000000, 'CN01', 'CK')]], thay: [['cash', 'CN01', 'CT-VD02', 0, 1000000], ['bank', 'CN01', 'CT-VD02', 1000000, 0]] },
  { vd: 'VD08', ten: 'Phiếu thu tay: thu khác', man: 'ACC51 danh sách chính · Phiếu thu (danh sách)', but: 'Nợ 1111 / Có 7118',
    buoc: [['voucher', { docType: 'receipt', branchCode: 'CN01', docDate: '2026-11-15', description: 'VD08 thu khác (ví dụ thu chi)', lines: [{ debitAccount: '1111', creditAccount: '7118', amount: 100000 }] }]],
    list: [['receipt', 'VD08 thu khác']] },
  { vd: 'VD09', ten: 'Phiếu chi tay: chi phí', man: 'ACC51 danh sách chính · Phiếu chi ACC52 (danh sách)', but: 'Nợ 64231 / Có 1111',
    buoc: [['voucher', { docType: 'payment', branchCode: 'CN01', docDate: '2026-11-16', description: 'VD09 chi phí (ví dụ thu chi)', lines: [{ debitAccount: '64231', creditAccount: '1111', amount: 80000 }] }]],
    list: [['payment', 'VD09 chi phí']] },
  { vd: 'VD10', ten: 'Bán tiền mặt rồi huỷ đơn', man: 'Không hiện ở khung (ròng 0); Sổ quỹ ACC55 có dòng thu và dòng đảo ghi số âm', but: 'Bán + thu tiền như VD01, rồi hai bút toán đảo ghi số âm',
    buoc: [['doc', ban('HD-VD03', '2026-11-18', 120000, 'TM')], ['cancel', { docKey: 'vd-quy:CN01:HD-VD03', reason: 'VD10 huỷ đơn (ví dụ thu chi)' }]], khong: [['cash', 'HD-VD03']] },
  { vd: 'VD11', ten: 'Bán tiền mặt rồi sửa số tiền (200.000 → 250.000)', man: 'Khung hiện 250.000; ACC55 có 200.000, −200.000 (đảo), 250.000; mở bút toán → "Lịch sử thay đổi"', but: 'Bản 1 (200.000) đảo ghi số âm, bản 2 ghi 250.000',
    buoc: [['doc', ban('HD-VD04', '2026-11-20', 200000, 'TM')], ['doc', ban('HD-VD04', '2026-11-20', 250000, 'TM', { version: 2 })]], thay: [['cash', 'CN01', 'HD-VD04', 250000, 0]] },
];

console.log(`Bộ ví dụ thu chi (NT-QUY-002 §10) — ${VI_DU.length} ví dụ, kỳ ${FROM} → ${TO}`);
for (const v of VI_DU) console.log(`  ${v.vd}  ${v.ten}\n        bút toán: ${v.but}\n        xem ở:    ${v.man}`);
if (!CHAY && !CHI_KIEM) {
  console.log('\nXEM TRƯỚC — không ghi gì. Nạp thật: VD_CHAY=1 (cần VD_TENANT, VD_EMAIL, VD_PASSWORD của đơn vị test MỚI).');
  process.exit(0);
}
if (!TENANT || !EMAIL || !PASSWORD) {
  console.error('Thiếu VD_TENANT / VD_EMAIL / VD_PASSWORD (đơn vị test mới — cách tạo ở đầu tệp).');
  process.exit(1);
}

// ---------- đăng nhập như giao diện
const login = await fetch(`${API}/api/v1/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tenantCode: TENANT, email: EMAIL, password: PASSWORD }) })
  .then((r) => r.json()).catch((err) => { throw new Error(`Không gọi được API ${API} — đã chạy "npm run dev -- --api-only" chưa?`, { cause: err }); });
const token = login?.data?.token;
if (!token) { console.error(`Đăng nhập đơn vị ${TENANT} không được: ${login?.error?.message ?? JSON.stringify(login).slice(0, 200)}`); process.exit(1); }

async function call(method, path, body) {
  const headers = { authorization: `Bearer ${token}` };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (method !== 'GET') headers['idempotency-key'] = `vd-quy-${crypto.randomUUID()}`;
  const res = await fetch(API + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data: json.data, error: json.error };
}
const must = async (method, path, body, what) => {
  const r = await call(method, path, body);
  if (!r.ok) throw new Error(`${what ?? `${method} ${path}`} → ${r.status} ${r.error?.code ?? ''} ${r.error?.message ?? ''}`);
  return r.data;
};

if (CHAY) {
  // ---------- đơn vị phải mới: không có chứng từ nào
  const docs = await must('GET', '/api/v1/documents?pageSize=1', undefined, 'Đọc danh sách chứng từ');
  if (Array.isArray(docs) && docs.length) {
    console.error(`Đơn vị ${TENANT} đã có chứng từ — bộ ví dụ chỉ nạp vào đơn vị MỚI (sổ chỉ thêm, không làm sạch để nạp lại). Tạo đơn vị mới rồi chạy lại.`);
    process.exit(1);
  }
  // ---------- khai báo trước: định khoản ngay, chi nhánh CN02, mặt hàng, đối tượng
  const settings = await must('GET', '/api/v1/settings/posting-modes', undefined, 'Đọc chế độ định khoản');
  await must('PUT', '/api/v1/settings/posting-modes', Object.fromEntries(Object.keys(settings ?? {}).map((t) => [t, 'auto'])), 'Bật định khoản ngay');
  const cn02 = await call('POST', '/api/v1/branches', { code: 'CN02', name: 'Chi nhánh 02 (ví dụ)' });
  if (!cn02.ok && cn02.status !== 409) throw new Error(`Tạo chi nhánh CN02 → ${cn02.status} ${cn02.error?.message ?? ''}`);
  await must('PUT', '/api/v1/products', { products: [{ sku: 'VD-SUA01', name: 'Sữa bột ví dụ 900g', unit: 'Hộp' }] }, 'Khai mặt hàng VD-SUA01');
  await must('PUT', '/api/v1/partners', { partners: [{ code: 'KH-VD01', name: 'Khách ví dụ 01', kind: 'customer' }, { code: 'NCC-VD01', name: 'Nhà cung cấp ví dụ 01', kind: 'supplier' }] }, 'Khai đối tượng');

  // ---------- nạp theo thứ tự
  for (const v of VI_DU) {
    for (const [op, body] of v.buoc) {
      const path = op === 'doc' ? '/api/v1/documents' : op === 'voucher' ? '/api/v1/vouchers' : '/api/v1/documents/cancel';
      const r = await call('POST', path, body);
      const status = r.data?.status;
      if (!r.ok || (op === 'doc' && status !== 'posted')) {
        console.error(`  ✘ ${v.vd} ${op} ${body.docNo ?? body.docKey ?? body.description}: ${r.status} ${r.error?.code ?? status ?? ''} ${r.error?.message ?? r.data?.error?.message ?? ''}`);
        process.exitCode = 1;
      } else console.log(`  ✔ ${v.vd} ${op} ${body.docNo ?? body.docKey ?? r.data?.docNo ?? ''}`);
    }
  }
}

// ---------- kiểm: mỗi ví dụ hiện đúng chỗ
const khung = {};
for (const kind of ['cash', 'bank']) khung[kind] = await must('GET', `/api/v1/cash-movements?kind=${kind}&from=${FROM}&to=${TO}`, undefined, `Đọc khung tiền ${kind}`);
const out = await must('GET', `/api/v1/cash-movements?kind=cash&direction=out&from=${FROM}&to=${TO}`, undefined, 'Đọc khung tiền ra');
let dat = 0, lech = 0;
const ket = (ok, vd, text) => { if (ok) dat++; else lech++; console.log(`  ${ok ? 'ĐẠT' : 'LỆCH'}  ${vd}  ${text}`); };
console.log('\nKiểm:');
for (const v of VI_DU) {
  for (const [kind, branch, docNo, thu, chi] of v.thay ?? []) {
    const row = khung[kind].find((r) => r.docNo === docNo && r.branchCode === branch);
    ket(Boolean(row) && row.thu === thu && row.chi === chi, v.vd,
      `${docNo} ở khung ${kind === 'cash' ? 'tiền mặt' : 'tiền gửi'}, ${branch}: mong đợi thu ${vnd(thu)} / chi ${vnd(chi)} — ${row ? `thấy thu ${vnd(row.thu)} / chi ${vnd(row.chi)}` : 'không thấy'}`);
  }
  for (const [kind, docNo] of v.khong ?? []) {
    const row = khung[kind].find((r) => r.docNo === docNo);
    ket(!row, v.vd, `${docNo} không hiện ở khung (đã huỷ, ròng 0) — ${row ? 'vẫn hiện' : 'đúng'}`);
  }
  for (const [docType, text] of v.list ?? []) {
    const rows = await must('GET', `/api/v1/documents?docType=${docType}&from=${FROM}&to=${TO}&status=posted&pageSize=200`, undefined, `Đọc phiếu ${docType}`);
    const row = (rows ?? []).find((r) => JSON.stringify(r).includes(text));
    ket(Boolean(row), v.vd, `phiếu ${docType} "${text}" ở danh sách chính — ${row ? `thấy ${row.docNo}` : 'không thấy'}`);
  }
}
ket(out.length > 0 && out.every((r) => r.chi > 0 && r.thu === 0), 'H1', `màn Phiếu chi (direction=out) chỉ có dòng tiền ra — ${out.length} dòng`);
console.log(`\nKẾT QUẢ: ${lech ? 'LỆCH' : 'ĐẠT'} — ${dat} đạt, ${lech} lệch. Bấm thử trên giao diện theo phiếu NT-QUY-002 §10.`);
if (lech) process.exitCode = 1;
