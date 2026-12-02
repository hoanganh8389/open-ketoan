/**
 * [2026-12-02 12:00 PM Nguyễn Văn Thủy] HD — tài liệu 32: AI NHẬN DIỆN HỢP ĐỒNG — khoá API mã hoá (không lộ ở phản hồi / nhật ký), nhà cung cấp kiểu OpenAI
 * (giả lập fetch, không gọi AI thật), khớp đối tác theo MST / mã hàng theo mã vạch, tệp đã đọc dùng lại không gọi AI, JSON hỏng hỏi lại rồi ghi lỗi,
 * lịch sử JSONL che CCCD, mẫu học vào câu lệnh, JSON nhận diện lưu kèm hợp đồng và không mất khi ghi lại (đóng góp)
 */
import { randomBytes } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { sql } from 'kysely';
import { useSecretsMasterKey } from '@bizcity/platform/core/secrets';
import { db } from '../src/db/client.js';
import { layJson } from '../src/phan-he/mua-hang/ai/nha-cung-cap.js';
import { cheCaNhan, chuanHoa } from '../src/phan-he/mua-hang/ai/khung-hop-dong.js';
import { call, setupTenant, type TestCtx } from './helpers.js';

const MASTER = randomBytes(32).toString('base64');
const KHOA = 'sk-test-khoa-bi-mat-123456';
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF').toString('base64');
const KQ = {
  khung: 'hop_dong_ai@1',
  van_ban: { loai: 'phu_luc', loai_hop_dong_de_xuat: 'goods_supplier', tieu_de: 'PHỤ LỤC 03 – BẢNG BÁO GIÁ', so: 'HD-AI-01', ngay_ky: '07/03/2026', tom_tat: 'Bảng giá 2 mặt hàng' },
  cac_ben: [
    { vai_tro: 'ben_ban', phia: 'doi_tac', loai: 'doanh_nghiep', ten: 'CÔNG TY CỔ PHẦN PHÂN PHỐI VÀ LOGISTICS HÙNG CƯỜNG', mst: '0108613019', cccd: { so: '026065004243' }, dai_dien: { ho_ten: 'Nguyễn Hoàng Hùng', chuc_vu: 'Tổng Giám đốc' } },
    { vai_tro: 'ben_mua', phia: 'cong_ty_minh', loai: 'chi_nhanh', ten: 'Chi nhánh AI thử', ma_so_chi_nhanh: '0106933743 - 002' },
  ],
  gia_tri: { tong: '66.000.000', gom_thue: true, thue_suat: 8 },
  bang_gia: [{ stt: 1, ma: 'X', ma_vach: '8936142673081', ten: 'Sữa bột người lớn Nutricare Gold 850 Gram', dvt: 'Lon', gia_gom_thue: 506000 }, { stt: 2, ma: 'KHONG-CO', ten: 'Mặt hàng lạ' }],
  canh_bao: [{ muc: 'chu_y', noi_dung: 'Mã vạch dòng 32 và 35 trùng nhau', trang: 3 }],
};

let t: TestCtx;
let goi: { url: string; auth: string; body: string }[] = [];
const traVe = (content: string) => vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
  goi.push({ url, auth: String((init.headers as Record<string, string>).authorization ?? ''), body: String(init.body) });
  return new Response(JSON.stringify({ model: 'gpt-test', choices: [{ message: { content }, finish_reason: 'stop' }], usage: { prompt_tokens: 1200, completion_tokens: 300 } }), { status: 200, headers: { 'content-type': 'application/json' } });
}));
const nhanDien = (extra: Record<string, unknown> = {}) => call(t, 'POST', '/api/v1/ai/hop-dong/nhan-dien', { tep: [{ ten: 'phu-luc.pdf', mime: 'application/pdf', base64: PDF }], ...extra });

describe('Khung JSON (thuần)', () => {
  it('lấy JSON trong rào ```json và chữ thừa; chuẩn hoá khối thiếu thành rỗng; che CCCD', () => {
    expect(layJson('Đây là kết quả:\n```json\n{"van_ban":{"so":"1"}}\n```')).toEqual({ van_ban: { so: '1' } });
    expect(layJson('không có JSON')).toBeNull();
    const c = chuanHoa({ van_ban: { so: '1' }, bang_gia: 'sai kiểu' });
    expect(c.bang_gia).toEqual([]); expect(c.cac_ben).toEqual([]); expect(c.khung).toBe('hop_dong_ai@1');
    expect((cheCaNhan(chuanHoa(KQ)).cac_ben as { cccd: { so: string } }[])[0]!.cccd.so).toBe('••••4243');
  });
});

describe('AI nhận diện hợp đồng (qua API)', () => {
  beforeAll(async () => {
    useSecretsMasterKey(MASTER);
    t = await setupTenant();
    expect((await call(t, 'PUT', '/api/v1/partners/NCC-AI', { name: 'Hùng Cường', kind: 'supplier', taxCode: '0108613019' })).status).toBe(200);
    expect((await call(t, 'POST', '/api/v1/branches', { code: 'CN-AI', name: 'Chi nhánh AI thử', taxCode: '0106933743-002' })).status).toBe(201);
    const p = await call(t, 'PUT', '/api/v1/catalog/products/SP-AI?new=1', { name: 'Nutricare Gold 850g', unit: 'Lon', taxInCode: 'V08', barcode: '8936142673081' });
    expect(p.status, JSON.stringify(p.body)).toBe(200);
  });
  afterEach(() => { vi.unstubAllGlobals(); goi = []; });
  afterAll(() => { useSecretsMasterKey(undefined); });

  it('chưa bật → báo rõ, không gọi AI', async () => {
    const s = await call(t, 'GET', '/api/v1/ai/trang-thai');
    expect(s.body.data).toMatchObject({ batDat: false, coKhoa: false });
    traVe('{}');
    const r = await nhanDien();
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).toContain('Chưa bật AI');
    expect(goi.length).toBe(0);
  });

  it('lưu cấu hình + khoá: khoá mã hoá, không lộ ở phản hồi, nhật ký, CSDL bản rõ', async () => {
    const r = await call(t, 'PUT', '/api/v1/ai/cau-hinh', { cauHinh: { batDat: true, nhaCungCap: 'openai', moHinh: 'gpt-test', diaChi: 'https://ai.test/v1', mucSuyNghi: 'high', gioiHanThang: 10, gioiHanMb: 15 }, apiKey: KHOA });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const g = await call(t, 'GET', '/api/v1/ai/cau-hinh');
    expect(g.body.data.khoa.set).toBe(true);
    expect(JSON.stringify(g.body)).not.toContain(KHOA);
    const tid = (await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id;
    const dump = await db.transaction().execute(async (trx) => {
      await sql`SELECT set_config('bizcity.tenant_id', ${String(tid)}, true)`.execute(trx);
      return [(await sql<{ x: string }>`SELECT a::text AS x FROM audit_logs a WHERE tenant_id = ${tid}`.execute(trx)).rows.map((x) => x.x).join(''),
        (await sql<{ x: string }>`SELECT s::text AS x FROM tenant_secrets s WHERE tenant_id = ${tid}`.execute(trx)).rows.map((x) => x.x).join(''),
        (await sql<{ x: string }>`SELECT c::text AS x FROM ai_cau_hinh c WHERE tenant_id = ${tid}`.execute(trx)).rows.map((x) => x.x).join('')].join('\n');
    });
    expect(dump).not.toContain(KHOA);
  });

  it('nhận diện: gọi đúng nhà cung cấp với khoá; khớp NCC theo MST, đơn vị ký theo MST chi nhánh, mã hàng theo mã vạch; số tiền chữ → số', async () => {
    traVe(`Kết quả:\n\`\`\`json\n${JSON.stringify(KQ)}\n\`\`\``);
    const r = await nhanDien({ goiY: 'phụ lục của hợp đồng mua bán' });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(goi.length).toBe(1);
    expect(goi[0]!.url).toBe('https://ai.test/v1/chat/completions');
    expect(goi[0]!.auth).toBe(`Bearer ${KHOA}`);
    expect(goi[0]!.body).toContain('hop_dong_ai@1');
    expect(goi[0]!.body).toContain('phụ lục của hợp đồng mua bán');
    const d = r.body.data;
    expect(d.tuBoNho).toBe(false);
    expect(d.goiY.doiTac.khop).toMatchObject({ code: 'NCC-AI', theo: 'mst' });
    expect(d.goiY.donViKy.khop).toMatchObject({ code: 'CN-AI' });
    expect(d.goiY.loaiHopDong).toBe('goods_supplier');
    expect(d.goiY.maHang['1']).toMatchObject({ sku: 'SP-AI', theo: 'ma_vach' });
    expect(d.goiY.maHang['2']).toBeUndefined();
    expect(d.ketQua.cac_ben[0].cccd.so).toBe('026065004243'); // người dùng thấy đủ; nhật ký che
    expect(d.tokenVao).toBe(1200);
  });

  it('cùng tệp lần hai: dùng lại kết quả, KHÔNG gọi AI; Đọc lại thì gọi', async () => {
    traVe(JSON.stringify(KQ));
    const r = await nhanDien();
    expect(r.body.data.tuBoNho).toBe(true);
    expect(goi.length).toBe(0);
    const l = await nhanDien({ lamLai: true });
    expect(l.body.data.tuBoNho).toBe(false);
    expect(goi.length).toBe(1);
  });

  it('JSON hỏng: hỏi lại một lần, vẫn hỏng thì báo lỗi và ghi nhật ký lỗi', async () => {
    traVe('xin lỗi, tôi không đọc được');
    const r = await nhanDien({ lamLai: true });
    expect(r.status).toBe(400);
    expect(goi.length).toBe(2);
    const ls = (await call(t, 'GET', '/api/v1/ai/nhat-ky?trangThai=loi')).body.data;
    expect(ls.length).toBe(1);
    expect(ls[0].loi).toContain('JSON');
  });

  it('lịch sử: lượt đọc được, số lần dùng lại; chi tiết che CCCD; tệp khác loại bị chặn', async () => {
    const ls = (await call(t, 'GET', '/api/v1/ai/nhat-ky?trangThai=xong')).body.data;
    expect(ls.length).toBe(2);
    expect(ls.map((x: { dungLai: number }) => x.dungLai).sort()).toEqual([0, 1]);
    const ct = (await call(t, 'GET', `/api/v1/ai/nhat-ky/${encodeURIComponent(ls[0].id)}`)).body.data;
    expect(ct.ketQua.cac_ben[0].cccd.so).toBe('••••4243');
    traVe('{}');
    const bad = await call(t, 'POST', '/api/v1/ai/hop-dong/nhan-dien', { tep: [{ ten: 'a.heic', mime: 'image/heic', base64: PDF }] });
    expect(bad.status).toBe(400);
    expect(goi.length).toBe(0);
  });

  it('mẫu học: đưa vào câu lệnh, đếm số lần dùng khi MST khớp', async () => {
    const m = await call(t, 'PUT', '/api/v1/ai/mau-hoc', { ten: 'Phụ lục Hùng Cường', phamVi: { mst: '0108613019' }, goiY: 'Cột giá cuối là giá gồm VAT', suaLai: [{ truong: 'Hạn thanh toán (ngày)', aiDoc: '30', dungLa: '45' }] });
    expect(m.status, JSON.stringify(m.body)).toBe(200);
    traVe(JSON.stringify(KQ));
    await nhanDien({ lamLai: true });
    expect(goi[0]!.body).toContain('Phụ lục Hùng Cường');
    expect(goi[0]!.body).toContain('Cột giá cuối là giá gồm VAT');
    const ds = (await call(t, 'GET', '/api/v1/ai/mau-hoc')).body.data;
    expect(ds[0].soLanDung).toBe(1);
  });

  it('JSON nhận diện lưu kèm hợp đồng, ghi lại không mất; ghi nhận áp dụng vào lịch sử', async () => {
    const ls = (await call(t, 'GET', '/api/v1/ai/nhat-ky?trangThai=xong')).body.data;
    const id = ls[0].id;
    const body = { code: 'HD-AI-01', isNew: true, contract: { partnerCode: 'NCC-AI', status: 'draft', signedDate: '2026-03-07', startDate: '2026-03-07', aiScan: { id, luc: ls[0].luc, ketQua: chuanHoa(KQ) } } };
    expect((await call(t, 'PUT', '/api/v1/purchase/contracts', body)).status).toBe(200);
    const d1 = await call(t, 'GET', '/api/v1/purchase/contracts/detail?code=HD-AI-01');
    expect(d1.status, JSON.stringify(d1.body)).toBe(200);
    expect(d1.body.data.aiScan.ketQua.van_ban.so).toBe('HD-AI-01');
    expect((await call(t, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-AI-01', isNew: false, contract: { partnerCode: 'NCC-AI', status: 'draft', name: 'Đổi tên' } })).status).toBe(200);
    expect((await call(t, 'GET', '/api/v1/purchase/contracts/detail?code=HD-AI-01')).body.data.aiScan.id).toBe(id);
    expect((await call(t, 'POST', `/api/v1/ai/nhat-ky/${encodeURIComponent(id)}/ap-dung`, { hopDong: 'HD-AI-01', apVao: ['code', 'partnerCode'] })).status).toBe(200);
    const sau = (await call(t, 'GET', '/api/v1/ai/nhat-ky?trangThai=xong')).body.data.find((x: { id: string }) => x.id === id);
    expect(sau.apDung[0].hopDong).toBe('HD-AI-01');
  });

  // [2026-12-02 04:45 PM Nguyễn Văn Thủy] HD — tài liệu 32 GĐ2: gắn văn bản rời vào hợp đồng gốc, phụ lục scan → phụ lục nháp thật (sổ chứng từ), gợi ý mẫu học từ ô đã sửa (đóng góp)
  it('ô sửa khi áp dụng → gợi ý mẫu học theo MST × loại văn bản (mẫu cùng phạm vi đã có thì báo để cập nhật)', async () => {
    const ls = (await call(t, 'GET', '/api/v1/ai/nhat-ky?trangThai=xong')).body.data;
    const r = await call(t, 'POST', `/api/v1/ai/nhat-ky/${encodeURIComponent(ls[0].id)}/ap-dung`, { hopDong: 'HD-AI-01', apVao: ['value'], suaLai: [{ truong: 'Giá trị hợp đồng', aiDoc: '66000000', dungLa: '61111111' }] });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const g = (await call(t, 'GET', '/api/v1/ai/mau-hoc/goi-y')).body.data;
    const x = g.find((v: { mst: string }) => v.mst === '0108613019');
    expect(x).toMatchObject({ loaiVanBan: 'phu_luc', lan: 1 });
    expect(x.suaLai[0].dungLa).toBe('61111111');
    expect(x.mauCo).toBeTruthy();
  });

  it('gắn phụ lục vào hợp đồng NHÁP: gắn được, không lập phụ lục (nêu lý do); gắn lại bị chặn; hiện ở chi tiết hợp đồng', async () => {
    const id = (await call(t, 'GET', '/api/v1/ai/nhat-ky?trangThai=xong')).body.data[0].id;
    const r = await call(t, 'POST', '/api/v1/ai/hop-dong/gan', { id, hopDong: 'HD-AI-01' });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data.phuLuc).toBeNull();
    expect(r.body.data.phuLucLoi).toContain('chưa hiệu lực');
    expect((await call(t, 'POST', '/api/v1/ai/hop-dong/gan', { id, hopDong: 'HD-AI-01' })).status).toBe(409);
    const d = (await call(t, 'GET', '/api/v1/purchase/contracts/detail?code=HD-AI-01')).body.data;
    expect(d.aiPhuLuc.length).toBe(1);
    expect(d.aiPhuLuc[0]).toMatchObject({ loai: 'phu_luc', so: 'HD-AI-01' });
    expect(d.aiScan.id).toBeTruthy(); // JSON hợp đồng gốc không bị ghi đè
    expect((await call(t, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-AI-01', isNew: false, contract: { partnerCode: 'NCC-AI', status: 'draft', name: 'Sửa sau khi gắn' } })).status).toBe(200);
    expect((await call(t, 'GET', '/api/v1/purchase/contracts/detail?code=HD-AI-01')).body.data.aiPhuLuc.length).toBe(1); // sửa hợp đồng không mất văn bản đã gắn
  });

  it('gắn phụ lục vào hợp đồng ĐANG HIỆU LỰC: tự lập phụ lục nháp (giá trị quy chưa thuế), vào sổ chứng từ', async () => {
    expect((await call(t, 'PUT', '/api/v1/purchase/contracts', { code: 'HD-AI-02', isNew: true, contract: { partnerCode: 'NCC-AI', status: 'active', signedDate: '2026-01-01', startDate: '2026-01-01', value: 1000 } })).status).toBe(200);
    const id = (await call(t, 'GET', '/api/v1/ai/nhat-ky?trangThai=xong')).body.data[0].id;
    const r = await call(t, 'POST', '/api/v1/ai/hop-dong/gan', { id, hopDong: 'HD-AI-02' });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data.phuLuc).toMatchObject({ so: 'PL-01' });
    const pl = (await call(t, 'GET', '/api/v1/purchase/contracts/appendices?code=HD-AI-02')).body.data;
    const ds = Array.isArray(pl) ? pl : pl.rows ?? pl.appendices;
    expect(ds[0].status).toBe('draft');
    expect(ds[0].changes.find((c: { field: string }) => c.field === 'value').new).toBe(61111111);
    expect(ds[0].reason).toContain('nhận diện từ bản scan');
    const tid = (await db.selectFrom('tenants').select('id').where('code', '=', t.tenantCode).executeTakeFirstOrThrow()).id;
    const n = await db.transaction().execute(async (trx) => {
      await sql`SELECT set_config('bizcity.tenant_id', ${String(tid)}, true)`.execute(trx);
      return (await sql<{ n: string }>`SELECT COUNT(*) AS n FROM business_documents WHERE tenant_id = ${tid} AND doc_type = 'contract.appendix'`.execute(trx)).rows[0]!.n;
    });
    expect(Number(n)).toBe(1);
  });
});
