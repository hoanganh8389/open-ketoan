// [2026-12-24 02:40 PM Johnny Chu - Chu Hoàng Anh] BL-30 — cổng ghi sổ Store Day ở Accounting Kernel: API + PostgreSQL thật (BL-30-CONG-GHI-SO.md)
/**
 * Mỗi ca đếm thật trong CSDL: trạng thái chứng từ, số bút toán, số dòng kho, doanh thu 511 trước / sau. Không mock Kernel, không mock CSDL.
 * Nguồn mẫu và hàm dùng chung: bl-30-khung.ts. Phạm vi: đăng ký đúng hàm phạm vi của app (posStoreDayScope — một cờ POS, chủ chốt 24/12).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { registerStoreDayScope } from '@ketoan/kernel';
import { db } from '../src/db/client.js';
import { posStoreDayScope } from '../src/phan-he/ke-toan/dong-ngay/pham-vi.js';
import { registerStoreDaySource } from '../src/phan-he/ke-toan/dong-ngay/nguon.js';
import type { SourceSlot } from '../src/phan-he/ke-toan/dong-ngay/store-day.js';
import { call, nguoiViTri, setupTenant, type TestCtx } from './helpers.js';
import { bill, chuanBi, close, ev, expected, findingsOf, k, NGAY, SD, so, tenantIdOf, transfer, view } from './bl-30-khung.js';

let A: TestCtx; let tenantA = '';
let B: TestCtx; let tenantB = '';

beforeAll(async () => {
  registerStoreDayScope(posStoreDayScope);
  A = await setupTenant(); tenantA = await tenantIdOf(A); await chuanBi(A, tenantA);
  B = await setupTenant(); tenantB = await tenantIdOf(B); await chuanBi(B, tenantB);
});
afterAll(async () => {
  registerStoreDayScope(undefined);
  registerStoreDaySource(undefined);
  await A?.app.close(); await B?.app.close();
});

describe('BL-30 cổng ghi sổ Store Day — trước khi đóng ngày', () => {
  it('POS bán trước chốt: ACC14 nhận pending (SD-HOLD), sổ cái, kho, bán hàng không đổi', async () => {
    const truoc = await so(tenantA);
    const r = await call(A, 'POST', '/api/v1/documents', bill(1));
    expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
    expect(r.body.data.status).toBe('pending');
    const e = await ev(tenantA, 'pos:CN01:HD00001');
    expect(e).toMatchObject({ status: 'pending', posted_version: null, error_code: 'SD-HOLD' });
    expect(await so(tenantA)).toEqual(truoc);
    const v = await view(A);
    expect(v).toMatchObject({ contract: 'store-day-transfer@0-nhap', state: 'chua-dong', canTransfer: false, inScope: true });
    expect(v.docs.pending.map((d: { docKey: string }) => d.docKey)).toEqual(['pos:CN01:HD00001']);
    expect(v.reasons.map((x: { code: string }) => x.code)).toContain('STORE_DAY_NOT_CLOSED');
  });

  it('gọi trực tiếp API ghi sổ (ACC14 một chứng từ) trước chốt: bị từ chối có lý do, không phát sinh bút toán', async () => {
    const truoc = await so(tenantA);
    const e = await ev(tenantA, 'pos:CN01:HD00001');
    const r = await call(A, 'POST', '/api/v1/documents/post', { ids: [e.id] });
    expect(r.status).toBe(200);
    expect(r.body.data.posted).toBe(0);
    expect(r.body.data.errors[0].message).toContain('STORE_DAY_TRANSFER_REQUIRED');
    expect((await ev(tenantA, 'pos:CN01:HD00001')).status).toBe('pending');
    expect(await so(tenantA)).toEqual(truoc);
  });

  it('ghi hàng loạt trước chốt (ACC14 nhiều chứng từ, ghi lại) không vượt được cổng', async () => {
    for (const n of [2, 3]) await call(A, 'POST', '/api/v1/documents', bill(n, { counter: 'Q02' }));
    const truoc = await so(tenantA);
    const ids = await Promise.all(['HD00001', 'HD00002', 'HD00003'].map(async (no) => (await ev(tenantA, `pos:CN01:${no}`)).id));
    for (const repost of [false, true]) {
      const r = await call(A, 'POST', '/api/v1/documents/post', { ids, repost });
      expect(r.body.data.posted, JSON.stringify(r.body)).toBe(0);
      expect(r.body.data.errors).toHaveLength(3);
    }
    expect(await so(tenantA)).toEqual(truoc);
  });

  it('auto-post / nhận theo lô trước chốt: mọi chứng từ giữ pending', async () => {
    const truoc = await so(tenantA);
    const r = await call(A, 'POST', '/api/v1/documents/batch', { documents: [bill(4, { counter: 'Q03' }), bill(5, { counter: 'Q03' })] });
    expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
    expect(r.body.data.map((x: { status: string }) => x.status)).toEqual(['pending', 'pending']);
    expect(await so(tenantA)).toEqual(truoc);
  });

  it('STORE-DAY §7 dòng 3: đơn ghi nợ và thu nợ tại quầy vẫn ghi sổ ngay', async () => {
    const truoc = await so(tenantA);
    const no = await call(A, 'POST', '/api/v1/documents', { ...bill(90, { counter: 'Q01' }), payments: [{ methodCode: 'CONGNO', amount: 200000 }] });
    expect(no.body.data?.status, JSON.stringify(no.body)).toBe('posted');
    const thieu = await call(A, 'POST', '/api/v1/documents', bill(92, { counter: 'Q01', paid: 50000 }));
    expect(thieu.body.data?.status, JSON.stringify(thieu.body)).not.toBe('pending');
    const thu = await call(A, 'POST', '/api/v1/documents', {
      docType: 'customer_payment', docKey: 'pos:CN01:TN001', version: 1, branchCode: 'CN01', docNo: 'TN001', docDate: NGAY,
      partner: { code: 'KHACHLE', name: 'Khách lẻ' }, methodCode: 'TM',
      lines: [{ lineKey: 'l1', amount: 150000, invoiceDocKey: 'pos:CN01:HD00090' }], totals: { total: 150000 },
    });
    expect(thu.body.data?.status, JSON.stringify(thu.body)).toBe('posted');
    expect((await so(tenantA)).entries).toBeGreaterThan(truoc.entries);
  });

  it('cửa hàng ngoại lệ ghi ngay (posting_now_shops) và đơn vị POS ghi ngay: không qua cổng (không hồi quy)', async () => {
    await sql`UPDATE tenants SET settings = jsonb_set(settings, '{pos}', coalesce(settings->'pos', '{}'::jsonb) || '{"posting_now_shops": ["CN02"]}'::jsonb) WHERE id = ${tenantA}`.execute(db);
    const r = await call(A, 'POST', '/api/v1/documents', bill(91, { branch: 'CN02' }));
    expect(r.body.data.status, JSON.stringify(r.body)).toBe('posted');
    await sql`UPDATE tenants SET settings = settings #- '{pos,posting_now_shops}' WHERE id = ${tenantA}`.execute(db);
    await sql`UPDATE tenants SET settings = jsonb_set(settings, '{pos}', coalesce(settings->'pos', '{}'::jsonb) || '{"posting_mode": "ngay"}'::jsonb) WHERE id = ${tenantB}`.execute(db);
    const b = await call(B, 'POST', '/api/v1/documents', bill(1));
    expect(b.body.data.status, JSON.stringify(b.body)).toBe('posted');
    await sql`UPDATE tenants SET settings = settings #- '{pos,posting_mode}' WHERE id = ${tenantB}`.execute(db);
  });

  it('chuyển sổ khi ngày chưa đóng: từ chối STORE_DAY_NOT_CLOSED, sổ không đổi', async () => {
    const truoc = await so(tenantA);
    const r = await transfer(A);
    expect(r.status).toBe(409);
    expect(r.body.error.details.storeDay).toMatchObject({ code: 'STORE_DAY_NOT_CLOSED', help_code: 'store_day_store_day_not_closed' });
    expect(await so(tenantA)).toEqual(truoc);
  });
});

describe('BL-30 đóng ngày → chuyển sổ', () => {
  it('U30-01 (nguồn mẫu, chờ BL-08) 99/100 quầy đã gửi: ba kết quả tách nhau (nguồn chưa đủ, kiểm khớp phần đã nhận, không đóng được), nêu đúng quầy thiếu; trạng thái ngày không đổi', async () => {
    const slots: SourceSlot[] = Array.from({ length: 100 }, (_, i) => ({ counter: `Q${String(i + 1).padStart(2, '0')}`, shift: 'CA1', method: 'TM' }));
    expected.set(k(tenantA, 'CN01', NGAY), slots);
    // đã có Q01, Q02, Q03; gửi thêm Q04…Q99 (thiếu Q100)
    const docs = Array.from({ length: 96 }, (_, i) => bill(100 + i, { counter: `Q${String(i + 4).padStart(2, '0')}` }));
    const r = await call(A, 'POST', '/api/v1/documents/batch', { documents: docs });
    expect(r.body.data.every((x: { status: string }) => x.status === 'pending')).toBe(true);
    const c = await close(A, 0);
    expect(c.status).toBe(409);
    expect(c.body.error.details.storeDay.code).toBe('SOURCE_MISSING');
    expect(c.body.error.details.storeDay.message).toContain('Q100|CA1|TM');
    const v = await view(A);
    expect(v).toMatchObject({ state: 'chua-dong', rev: 0, canClose: false, source: { state: 'thieu', missing: ['Q100|CA1|TM'] }, check: { state: 'khong-loi-chan', blocking: 0 } });
    expect(v.closeReasons.map((x: { code: string }) => x.code)).toEqual(['SOURCE_MISSING']);
  });

  it('U30-11 mốc dữ liệu đổi giữa lúc kiểm và lúc ký: từ chối EVIDENCE_STALE, buộc kiểm lại', async () => {
    const mark = (await view(A)).watermark;
    await call(A, 'POST', '/api/v1/documents', bill(200, { counter: 'Q100' })); // đủ 100 quầy, nhưng mốc đã đổi
    const c = await close(A, 0, { watermark: mark });
    expect(c.status).toBe(409);
    expect(c.body.error.details.storeDay.code).toBe('EVIDENCE_STALE');
    expect((await view(A)).state).toBe('chua-dong');
  });

  it('U30-10 người ký không có quyền đóng ngày lúc ký: từ chối tại máy chủ, ngày không đổi', async () => {
    const thuKho = await nguoiViTri(A, 'vitri_kiem_soat_noi_bo');
    const c = await close(thuKho, 0);
    expect(c.status).toBe(403);
    // Câu từ chối nêu quyền: ca ngay dưới (lõi 0.9.14 có open-silk #965)
    expect((await view(A)).state).toBe('chua-dong');
  });

  // [2026-12-24 11:10 PM Johnny Chu - Chu Hoàng Anh] BL-30-SB — L1-C23 phần câu từ chối: open-silk #965 (L-243) đã merge nhưng chưa có trong bản lõi đang ghim (0.9.13 cũng chưa có).
  // [2026-12-25 09:37 PM Johnny Chu - Chu Hoàng Anh] CORE-0.9.14 — lõi 0.9.14 có open-silk #965: it.fails thành it.
  it('L1-C23 U30-10 câu từ chối đóng ngày nêu đúng quyền còn thiếu (pos:close-day)', async () => {
    const thuKho = await nguoiViTri(A, 'vitri_kiem_soat_noi_bo');
    const c = await close(thuKho, 0);
    expect(c.status).toBe(403);
    expect(c.body.error.message).toContain('pos:close-day');
    expect(c.body.error.details).toMatchObject({ permission: 'pos:close-day' });
  });

  it('L1-C23 U30-07 hai người chốt đồng thời: đúng một quyết định có hiệu lực, người kia nhận xung đột; quyết định ghi người đóng, lúc đóng, phiên bản luật và kết quả kiểm', async () => {
    const [x, y] = await Promise.all([close(A, 0), close(A, 0)]);
    expect([x.status, y.status].sort()).toEqual([200, 409]);
    const lose = x.status === 409 ? x : y;
    expect(lose.body.error.details.storeDay.code).toBe('REV_CONFLICT');
    const v = await view(A);
    expect(v).toMatchObject({ state: 'da-dong', rev: 1 });
    expect(v.history.filter((d: { type: string }) => d.type === 'close')).toHaveLength(1);
    expect(v.history[0]).toMatchObject({ type: 'close', rev: 1, by: expect.any(String), at: expect.any(String), versions: { rule: 'store-day@0-nhap', dataWatermark: expect.stringMatching(/^w1:/) }, check: { source: 'du', check: 'khong-loi-chan', missing: 0 }, opensPeriod: false });
    // Đã đóng nhưng CHƯA ghi: không đồng nhất "đã đóng" với "đã ghi"
    expect(v.docs.posted.filter((d: { docKey: string }) => !['pos:CN01:HD00090', 'pos:CN01:HD00092', 'pos:CN01:TN001'].includes(d.docKey))).toEqual([]);
    expect(v.canTransfer).toBe(true);
  });

  it('ngày đã đóng: ghi lẻ ở ACC14 vẫn bị từ chối (chỉ ghi qua lần chuyển)', async () => {
    const e = await ev(tenantA, 'pos:CN01:HD00001');
    const r = await call(A, 'POST', '/api/v1/documents/post', { ids: [e.id] });
    expect(r.body.data.posted).toBe(0);
    expect(r.body.data.errors[0].message).toContain('STORE_DAY_TRANSFER_REQUIRED');
  });

  it('chuyển từ pending sang posted: ghi đủ đúng một lần, không nhân đôi doanh thu / tồn; đối soát sau ghi khớp; truy vết bút toán → chứng từ → lần chuyển → quyết định', async () => {
    const truoc = await so(tenantA);
    const pend = (await view(A)).docs.pending.length;
    const r = await transfer(A);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const t = r.body.data;
    expect(t).toMatchObject({ status: 'da-ghi-du', total: pend, posted: pend, failed: 0, pending: 0, decisionRev: 1 });
    expect(t.reconciledAt).not.toBeNull();
    expect(t.reconciliation).toMatchObject({ ok: true, docs: pend, matchedVersion: pend, withEntries: pend });
    const sau = await so(tenantA);
    expect(sau.sales - truoc.sales).toBe(pend);
    expect(sau.revenue - truoc.revenue).toBe(pend * Math.round(200000 / 1.08));
    // truy vết: mỗi chứng từ của lần chuyển có bút toán; lần chuyển trỏ về quyết định rev 1
    expect(t.docs.every((d: { entryIds: string[] }) => d.entryIds.length > 0)).toBe(true);
    const v = await view(A);
    expect(v.docs.pending).toEqual([]);
    expect(v.transfers[0]).toMatchObject({ id: t.id, decisionRev: 1, status: 'da-ghi-du' });
  }, 600_000);

  it('mất mạng sau khi ghi, gửi lại / tra theo mã: không ghi trùng', async () => {
    const truoc = await so(tenantA);
    const id = (await view(A)).transfers[0].id;
    const again = await transfer(A);
    expect(again.body.data).toMatchObject({ id, status: 'da-ghi-du' });
    const tra = await call(A, 'GET', `${SD}/transfer/${id}`);
    expect(tra.body.data).toMatchObject({ id, status: 'da-ghi-du', failed: 0 });
    expect(await so(tenantA)).toEqual(truoc);
  });

  it('U30-08 đóng lại lần hai cùng điều kiện: không tạo quyết định thứ hai, không lần chuyển mới, sổ không đổi', async () => {
    const truoc = await so(tenantA);
    const v0 = await view(A);
    const r = await close(A, v0.rev);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const v = await view(A);
    expect(v).toMatchObject({ state: 'da-dong', rev: v0.rev });
    expect(v.history.filter((d: { type: string }) => d.type === 'close')).toHaveLength(1);
    expect(v.transfers).toHaveLength(v0.transfers.length);
    expect(await so(tenantA)).toEqual(truoc);
  });

  it('U30-15 đơn vị khác cùng mã cửa hàng và ngày: hoàn toàn độc lập', async () => {
    const r = await call(B, 'POST', '/api/v1/documents', bill(2));
    expect(r.body.data.status).toBe('pending');
    expect(await view(B)).toMatchObject({ state: 'chua-dong', rev: 0 });
    expect((await view(B)).docs.pending.map((d: { docKey: string }) => d.docKey)).toEqual(['pos:CN01:HD00002']);
  });
});

describe('BL-30 dữ liệu đến muộn, phiên bản đổi, mở lại', () => {
  const D2 = '2026-10-06';
  it('ngày hôm qua chưa chốt: ngày mới vẫn nhận chứng từ (vẫn bán được)', async () => {
    expected.set(k(tenantA, 'CN01', D2), [{ counter: 'Q01', shift: 'CA1', method: 'TM' }]);
    const r = await call(A, 'POST', '/api/v1/documents', bill(300, { date: D2 }));
    expect(r.body.data.status).toBe('pending');
    const r2 = await call(A, 'POST', '/api/v1/documents', bill(301, { date: '2026-10-07' }));
    expect(r2.body.data.status).toBe('pending');
  });

  it('L1-C24 U30-05 bill sửa sau lần kiểm: phiên bản cũ không được chuyển sổ; phiên bản mới ghi ngay, ngày bắt đánh giá lại, lần kiểm cũ giữ nguyên; kiểm lại và đóng lại thì lần chuyển mới không ghi trùng', async () => {
    expect((await close(A, 0, { date: D2 })).status).toBe(200);
    const g = await transfer(A, { date: D2, run: false });
    expect(g.body.data).toMatchObject({ status: 'duoc-phep', total: 1, posted: 0 });
    expect(g.body.data.docs[0]).toMatchObject({ docKey: 'pos:CN01:HD00300', version: 1 });
    const truoc = await so(tenantA);
    const v2 = await call(A, 'POST', '/api/v1/documents', bill(300, { date: D2, version: 2, total: 300000 }));
    expect(v2.body.data.status, JSON.stringify(v2.body)).toBe('posted'); // STORE-DAY §7 dòng 4
    const v = await view(A, 'CN01', D2);
    expect(v).toMatchObject({ state: 'da-dong', needsReevaluation: true });
    expect(v.checks.map((c: { cause: string }) => c.cause)).toEqual(['dau', 'du-lieu-muon']);
    expect(v.transfers[0]).toMatchObject({ status: 'dung' });
    const run = await transfer(A, { date: D2 });
    expect(run.status).toBe(409);
    expect(run.body.error.details.storeDay.code).toBe('STORE_DAY_DECISION_STALE');
    const sau = await so(tenantA);
    expect(sau.revenue - truoc.revenue).toBe(Math.round(300000 / 1.08)); // chỉ phiên bản 2, một lần
    expect((await ev(tenantA, 'pos:CN01:HD00300')).posted_version).toBe(2);
    // kiểm lại và đóng lại: quyết định mới (rev 2), lần chuyển mới không ghi lại chứng từ đã ghi
    const re = await close(A, 1, { date: D2 });
    expect(re.status, JSON.stringify(re.body)).toBe(200);
    expect(await view(A, 'CN01', D2)).toMatchObject({ state: 'da-dong', rev: 2, needsReevaluation: false, canTransfer: true });
    const t2 = await transfer(A, { date: D2 });
    expect(t2.body.data).toMatchObject({ decisionRev: 2, status: 'da-ghi-du', total: 0 });
    expect(await so(tenantA)).toEqual(sau);
  });

  it('L1-C25 U30-06 mở lại: người không có quyền mở lại bị từ chối; kế toán trưởng mở lại cần lý do; mở lại không mở kỳ; chứng từ mới lại chờ', async () => {
    const D3 = '2026-10-07';
    expected.set(k(tenantA, 'CN01', D3), [{ counter: 'Q01', shift: 'CA1', method: 'TM' }]);
    expect((await close(A, 0, { date: D3 })).status).toBe(200);
    const nv = await nguoiViTri(A, 'vitri_ke_toan_tong_hop');
    const deny = await call(nv, 'POST', `${SD}/reopen`, { branchCode: 'CN01', date: D3, expectedRev: 1, reason: 'sai két' });
    expect(deny.status).toBe(403);
    const ktt = await nguoiViTri(A, 'vitri_ke_toan_truong');
    const noWhy = await call(ktt, 'POST', `${SD}/reopen`, { branchCode: 'CN01', date: D3, expectedRev: 1, reason: '' });
    expect([403, 409]).toContain(noWhy.status);
    if (noWhy.status === 409) expect(noWhy.body.error.details.storeDay.code).toBe('REOPEN_REASON_REQUIRED');
    const ok = await call(A, 'POST', `${SD}/reopen`, { branchCode: 'CN01', date: D3, expectedRev: 1, reason: 'Két lệch, kiểm lại' });
    expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    expect(ok.body.data).toMatchObject({ opensPeriod: false, view: { state: 'da-mo-lai', rev: 2 } });
    expect(ok.body.data.view.history.at(-1)).toMatchObject({ type: 'reopen', rev: 2, reason: 'Két lệch, kiểm lại', opensPeriod: false });
    const r = await call(A, 'POST', '/api/v1/documents', bill(302, { date: D3 }));
    expect(r.body.data.status).toBe('pending');
  });

  // [2026-12-24 05:10 PM Johnny Chu - Chu Hoàng Anh] BL-30 — S0 ĐG-13 (lane 2): huỷ chứng từ của ngày đã đóng
  it('huỷ chứng từ sau khi đóng ngày: lần chuyển đã cấp bị dừng, ngày bắt đánh giá lại; chứng từ huỷ không bị ghi, sổ không đổi', async () => {
    const D4 = '2026-10-08';
    expected.set(k(tenantA, 'CN01', D4), [{ counter: 'Q01', shift: 'CA1', method: 'TM' }]);
    for (const n of [400, 401]) expect((await call(A, 'POST', '/api/v1/documents', bill(n, { date: D4 }))).body.data.status).toBe('pending');
    expect((await close(A, 0, { date: D4 })).status).toBe(200);
    expect((await transfer(A, { date: D4, run: false })).body.data).toMatchObject({ status: 'duoc-phep', total: 2 });
    const truoc = await so(tenantA);
    const h = await call(A, 'POST', '/api/v1/documents/cancel', { docKey: 'pos:CN01:HD00401', reason: 'Khách trả lại (thử)' });
    expect(h.status, JSON.stringify(h.body)).toBeLessThan(300);
    const v = await view(A, 'CN01', D4);
    expect(v).toMatchObject({ state: 'da-dong', needsReevaluation: true });
    expect(v.checks.map((c: { cause: string }) => c.cause)).toEqual(['dau', 'huy-chung-tu']);
    expect(v.transfers[0]).toMatchObject({ status: 'dung' });
    const run = await transfer(A, { date: D4 });
    expect(run.status).toBe(409);
    expect(run.body.error.details.storeDay.code).toBe('STORE_DAY_DECISION_STALE');
    expect(await so(tenantA)).toEqual(truoc);
  });
});

// [2026-12-24 06:40 PM Johnny Chu - Chu Hoàng Anh] BL-30-SUA — giờ chờ QR theo cấu hình (STORE-DAY §7 dòng 6, chủ chốt 24/12)
describe('BL-30 giờ chờ QR — mặc định 24 giờ, quản trị đổi ở HT13 (bizcity.pos.qr_wait_hours)', () => {
  const NGAY_QR = '2026-10-09';
  const KEY = '/api/v1/settings/values/bizcity.pos.qr_wait_hours';
  afterAll(() => { findingsOf.delete(k(tenantB, 'CN01', NGAY_QR)); });

  it('khoản QR chờ 30 giờ: mặc định 24 giờ ⇒ phát hiện chặn; quản trị đặt 48 giờ ⇒ chỉ là chờ; giá trị ngoài 1–720 bị từ chối', async () => {
    const pendingSince = new Date(Date.now() - 30 * 3_600_000).toISOString();
    findingsOf.set(k(tenantB, 'CN01', NGAY_QR), [{ id: 'qr-1', code: 'QR_CHUA_BAO_CO', amount: 150_000, pendingSince }]);

    const mac = await view(B, 'CN01', NGAY_QR);
    expect(mac.qrWaitHours).toBe(24);
    expect(mac.check).toEqual({ state: 'co-loi-chan', blocking: 1, waiting: 0 });

    const dat = await call(B, 'PUT', KEY, { value: 48, reason: 'Ngân hàng báo có QR chậm cuối tuần' });
    expect(dat.status).toBe(200);
    const doi = await view(B, 'CN01', NGAY_QR);
    expect(doi.qrWaitHours).toBe(48);
    expect(doi.check).toEqual({ state: 'khong-loi-chan', blocking: 0, waiting: 1 });

    for (const value of [0, 721]) {
      const sai = await call(B, 'PUT', KEY, { value, reason: 'Thử giá trị ngoài khoảng' });
      expect(sai.status).toBe(400);
    }
    expect((await view(B, 'CN01', NGAY_QR)).qrWaitHours).toBe(48);
  });
});
