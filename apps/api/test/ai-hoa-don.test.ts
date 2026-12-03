/**
 * [2026-12-03 06:30 PM Nguyễn Văn Thủy] MH22 — ĐỌC HOÁ ĐƠN ĐẦU VÀO BẰNG AI (dùng chung Cấu hình AI HT21; AI giả lập qua fetch, không gọi thật):
 * chuẩn hoá kết quả (số kiểu Việt Nam, KKKNT, chiết khấu, hàng tặng), NCC theo MST (có / đề xuất tạo mới), cảnh báo hoá đơn đã có,
 * ghi → tạo NCC + đính tệp gốc + lưu bản AI đọc; đối chiếu khi XML cơ quan thuế về sau (đóng góp)
 */
import { randomBytes } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { useSecretsMasterKey } from '@bizcity/platform/core/secrets';
import { chuanHoaHoaDonAi, doiChieuAiXml } from '../src/phan-he/mua-hang/ai/hoa-don-ai.js';
import { db } from '../src/db/client.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

const MASTER = randomBytes(32).toString('base64');
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF hd-ai').toString('base64');
const KQ = {
  hoa_don: [{
    mau_so: '1', ky_hieu: 'c26taa', so: '000123', ngay: '28/11/2026', tien_te: 'VND',
    nguoi_ban: { ten: 'CÔNG TY TNHH THỬ AI', mst: '0109998887', dia_chi: 'Hà Nội' },
    nguoi_mua: { ten: 'Đơn vị thử', mst: '' },
    dong: [
      { ma: 'SP1', ten: 'Sữa bột thử 800g', dvt: 'Lon', so_luong: '10', don_gia: '100.000', thanh_tien: '1.000.000', thue_suat: '8%', tien_thue: '80.000', tinh_chat: 'hang' },
      { ten: 'Dầu Diezen', dvt: 'Lít', so_luong: 2, don_gia: 20000, thanh_tien: 40000, thue_suat: 'KKKNT', tinh_chat: 'hang' },
      { ten: 'Bình nước tặng', dvt: 'Cái', so_luong: 1, don_gia: 0, thanh_tien: 0, thue_suat: '8%', tinh_chat: 'khuyen_mai' },
      { ten: 'Chiết khấu thương mại', thanh_tien: 10000, thue_suat: '8%', tinh_chat: 'chiet_khau' },
      { ten: 'Ghi chú giao hàng', tinh_chat: 'ghi_chu' },
    ],
    tong: { tien_hang: '1.030.000', chiet_khau: '10.000', tien_thue: '79.200', tong_thanh_toan: '1.109.200' },
    do_tin_cay: 'trung_binh', ghi_chu: ['Số hoá đơn hơi mờ'],
  }],
};

describe('Chuẩn hoá kết quả AI đọc hoá đơn (thuần)', () => {
  it('số kiểu Việt Nam, ngày dd/mm/yyyy, ký hiệu viết hoa, KKKNT theo số dòng, chiết khấu tách riêng, bỏ dòng ghi chú', () => {
    const [d] = chuanHoaHoaDonAi(KQ);
    expect(d!.parsed).toMatchObject({ form: '1', series: 'C26TAA', no: '000123', date: '2026-11-28', sellerTaxCode: '0109998887', totalBeforeTax: 1030000, totalTax: 79200, total: 1109200, totalDiscount: 10000 });
    expect(d!.parsed.lines).toHaveLength(3);
    expect(d!.parsed.lines[0]).toMatchObject({ qty: 10, price: 100000, amount: 1000000, taxRate: 8, taxAmount: 80000 });
    expect(d!.parsed.lines[1]!.taxRate).toBeNull();
    expect(d!.kkknt).toEqual([2]);
    expect(d!.parsed.lines[2]!.isGift).toBe(true);
    expect(d!.chietKhau).toEqual([{ ten: 'Chiết khấu thương mại', tien: 10000, thueSuat: 8 }]);
    expect(d).toMatchObject({ doTinCay: 'trung_binh', ghiChu: ['Số hoá đơn hơi mờ'] });
    expect(chuanHoaHoaDonAi({ hoa_don: [] })).toEqual([]);
  });

  it('đối chiếu với XML: khớp / liệt kê chỗ lệch', () => {
    const cu = { series: 'C26TAA', no: '123', date: '2026-11-28', sellerTaxCode: '0109998887', totalBeforeTax: 1000, totalTax: 80, total: 1080, lines: [{} as never] };
    const xml = { series: 'C26TAA', no: '123', date: '2026-11-28', sellerTaxCode: '0109998887', totalBeforeTax: 1000, totalTax: 80, total: 1080, lines: [{ nccName: 'a', qty: 1, price: 1000, amount: 1000, taxRate: 8, taxAmount: 80 }] };
    expect(doiChieuAiXml(cu, xml).khop).toBe(true);
    const lech = doiChieuAiXml(cu, { ...xml, total: 1980, date: '2026-11-29' });
    expect(lech.khop).toBe(false);
    expect(lech.lech.join('; ')).toMatch(/ngày.*tổng thanh toán/);
  });
});

describe('Đọc hoá đơn bằng AI (qua API)', () => {
  let t: TestCtx;
  let soLanGoi = 0;
  const traVe = (kq: unknown) => vi.stubGlobal('fetch', vi.fn(async () => {
    soLanGoi++;
    return new Response(JSON.stringify({ model: 'gpt-test', choices: [{ message: { content: JSON.stringify(kq) }, finish_reason: 'stop' }], usage: { prompt_tokens: 900, completion_tokens: 200 } }), { status: 200, headers: { 'content-type': 'application/json' } });
  }));
  const doc = (base64 = PDF) => call(t, 'POST', '/api/v1/purchase/invoices/ai/doc', { ten: 'hd-email.pdf', mime: 'application/pdf', base64 });

  beforeAll(async () => {
    useSecretsMasterKey(MASTER);
    t = await setupTenant();
    const r = await call(t, 'PUT', '/api/v1/ai/cau-hinh', { cauHinh: { batDat: true, nhaCungCap: 'openai', moHinh: 'gpt-test', diaChi: 'https://ai.test/v1', mucSuyNghi: 'high', gioiHanThang: 10, gioiHanMb: 15 }, apiKey: 'sk-test-hoa-don' });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
  });
  afterEach(() => { vi.unstubAllGlobals(); });
  afterAll(() => { useSecretsMasterKey(undefined); });

  it('đã bật Cấu hình AI → nút đọc hoá đơn dùng được', async () => {
    expect((await call(t, 'GET', '/api/v1/purchase/invoices/scan/config')).body.data).toMatchObject({ configured: true, lyDo: '' });
  });

  it('NCC chưa có: đề xuất tạo mới; ghi → tạo NCC theo MST, nguồn AI, đính tệp gốc, lưu bản AI đọc; tệp đọc lại không gọi AI; lần sau báo đã có', async () => {
    traVe(KQ);
    const r = await doc();
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const hd = r.body.data.hoaDon[0];
    expect(hd.ncc).toBeNull();
    expect(hd.daCo).toBeNull();
    expect(hd.doc.nguoiBan).toMatchObject({ ten: 'CÔNG TY TNHH THỬ AI', mst: '0109998887' });
    expect(soLanGoi).toBe(1);

    const p = hd.prepared;
    const g = await call(t, 'POST', '/api/v1/purchase/invoices/ai/ghi', {
      ref: r.body.data.ref, bam: r.body.data.bam,
      invoice: { ...p, partnerCode: '', source: 'ai', note: '', data: { kkknt: hd.doc.kkknt } },
      nccMoi: { ten: hd.doc.nguoiBan.ten, mst: hd.doc.nguoiBan.mst, diaChi: hd.doc.nguoiBan.diaChi },
      tep: { ten: 'hd-email.pdf', mime: 'application/pdf', base64: PDF },
      banAiDoc: { so: p.no, tong: p.total },
    });
    expect(g.status, JSON.stringify(g.body)).toBe(200);
    expect(g.body.data).toMatchObject({ partnerCode: '0109998887', nccMoi: true });
    const ct = await call(t, 'GET', `/api/v1/purchase/invoices/${g.body.data.id}`);
    expect(ct.body.data.invoice).toMatchObject({ source: 'ai', partnerCode: '0109998887' });
    expect(ct.body.data.invoice.data.aiScan).toMatchObject({ khung: 'hoa_don_ai@1', ref: r.body.data.ref });
    expect(ct.body.data.invoice.lines[1].kkknt).toBe(true);
    const tep = await call(t, 'GET', `/api/v1/purchase/attachments?ownerType=invoice&ownerId=${g.body.data.id}`);
    expect(tep.status, JSON.stringify(tep.body)).toBe(200);
    expect(tep.body.data.files.map((f: { fileName: string; kind: string }) => [f.fileName, f.kind])).toEqual([['hd-email.pdf', 'hoa_don']]);

    // Cùng tệp: dùng lại kết quả, không gọi AI; nay đã có hoá đơn → cảnh báo, ghi lại bị chặn.
    const r2 = await doc();
    expect(soLanGoi).toBe(1);
    expect(r2.body.data.tuBoNho).toBe(true);
    expect(r2.body.data.hoaDon[0].daCo).toMatchObject({ id: g.body.data.id });
    expect(r2.body.data.hoaDon[0].ncc).toMatchObject({ code: '0109998887' });
    const g2 = await call(t, 'POST', '/api/v1/purchase/invoices/ai/ghi', { ref: '', invoice: { ...p, partnerCode: '0109998887', source: 'ai', note: '' }, tep: { ten: 'x.pdf', mime: 'application/pdf', base64: PDF } });
    expect(g2.status).toBe(409);
    // Đính tệp vào hoá đơn đã có.
    const gan = await call(t, 'POST', '/api/v1/purchase/invoices/ai/gan-tep', { invoiceId: g.body.data.id, tep: { ten: 'ban-2.pdf', mime: 'application/pdf', base64: PDF } });
    expect(gan.status, JSON.stringify(gan.body)).toBe(200);
  });

  // [2026-12-03 07:30 PM Nguyễn Văn Thủy] MH22 — Excel không chọn NCC: tìm NCC theo MST người bán, chưa có thì tạo khi ghi, trùng thì bỏ qua (đóng góp)
  it('Excel theo MST người bán: NCC đã có dùng luôn, NCC chưa có tạo khi ghi, hoá đơn đã có bỏ qua', async () => {
    const hd = (mst: string, no: string, ten = '') => ({ series: 'C26TEX', no, date: '2026-11-30', sellerTaxCode: mst, sellerName: ten, lines: [{ nccName: 'Hàng Excel', nccUnit: 'Cái', qty: 2, price: 1000 }] });
    const pr = await call(t, 'POST', '/api/v1/purchase/invoices/prepare-mst', { invoices: [hd('0109998887', '901'), hd('0105556667', '902', 'CÔNG TY EXCEL MỚI'), hd('0109998887', '123')] });
    expect(pr.status, JSON.stringify(pr.body)).toBe(200);
    const [a, b] = pr.body.data;
    expect(a).toMatchObject({ partnerCode: '0109998887', nccMoi: null });
    expect(b).toMatchObject({ partnerCode: '', nccMoi: { mst: '0105556667', ten: 'CÔNG TY EXCEL MỚI' } });
    const { duplicateOf: _d, warnings: _w, nccTen: _t, nccMoi: _m, ...ia } = a;
    const { duplicateOf: _d2, warnings: _w2, nccTen: _t2, nccMoi: _m2, ...ib } = b;
    const g = await call(t, 'POST', '/api/v1/purchase/invoices/import-mst', { list: [
      { invoice: { ...ia, source: 'excel', note: '' }, nccMoi: null },
      { invoice: { ...ib, source: 'excel', note: '' }, nccMoi: b.nccMoi },
    ] });
    expect(g.status, JSON.stringify(g.body)).toBe(200);
    expect(g.body.data.saved).toHaveLength(2);
    expect(g.body.data.nccTao).toEqual(['0105556667']);
    const ncc = await db.selectFrom('partners as p').innerJoin('tenants as tn', 'tn.id', 'p.tenant_id').select(['p.name', 'p.tax_code', 'p.kind']).where('tn.code', '=', t.tenantCode).where('p.code', '=', '0105556667').executeTakeFirst();
    expect(ncc).toMatchObject({ name: 'CÔNG TY EXCEL MỚI', tax_code: '0105556667', kind: 'supplier' });
  });

  it('tệp không phải PDF / ảnh: báo rõ, không gọi AI', async () => {
    traVe(KQ); const truoc = soLanGoi;
    const r = await call(t, 'POST', '/api/v1/purchase/invoices/ai/doc', { ten: 'hd.docx', mime: 'application/msword', base64: PDF });
    expect(r.status).toBe(400);
    expect(soLanGoi).toBe(truoc);
  });
});
