// [2026-12-21 07:40 PM Johnny Chu - Chu Hoàng Anh] BL-30 — vector kiểm cho mô hình thuần Đóng ngày (ca U30-xx ở docs/dac-ta-nghiep-vu/van-hanh-chuoi/BL-30-UAT.md). Dữ liệu giả.
/**
 * Chỉ khoá LUẬT ở lớp thuần. Chưa phải nghiệm thu: không CSDL, không API, không đồng thời thật, không đồng hồ thật.
 * Ca cần lớp thật vẫn để mở trong BL-30-UAT.md: U30-09 (kỳ khoá thật), U30-14 (cây tổ chức theo ngày), U30-15 (hai tenant thật), và phần HTTP của U30-06/07.
 * [2026-12-23 01:27 PM Johnny Chu - Chu Hoàng Anh] BL-30 — mã L1-Cxx chỉ ghi trong chú thích, KHÔNG ghi trong tên test: test mô hình thuần không được nạp làm "đạt" vào scoreboard (ERP10K §5).
 */
import { describe, expect, it } from 'vitest';
import {
  apply, businessDateOf, CLOSE_PERMISSION, dayKey, decideClose, evaluateFindings, evaluateSources, newDay, nextRecheckAt, REOPEN_PERMISSION, slotKey,
  type CloseInput, type Finding, type SourceSlot, type Versions,
} from '../src/phan-he/ke-toan/dong-ngay/store-day.js';

const V: Versions = { rule: 'r1', authz: 'a1', dataWatermark: 'w1' };
const NOW = '2026-12-21T10:00:00.000Z';
const slots = (n: number): SourceSlot[] => Array.from({ length: n }, (_, i) => ({ counter: `Q${i + 1}`, shift: 'C1', method: 'tien-mat' }));
const all = (s: SourceSlot[]) => new Set(s.map(slotKey));
const base = (over: Partial<CloseInput> = {}): CloseInput => {
  const expected = slots(100);
  return { tenant: 'T1', store: 'CH01', businessDate: '2026-12-20', expected, receivedKeys: all(expected), findings: [], now: NOW,
    signer: { id: 'ketoan1', canClose: true }, checkedAt: V, signingAt: V, ...over };
};
const dup = (id: string, amount: number): Finding => ({ id, code: 'CHENH', amount });

describe('BL-30 mô hình Đóng ngày — nguồn · kiểm · quyết định', () => {
  it('đối chứng: đủ nguồn, không lỗi chặn, người ký đủ quyền ⇒ đóng được; không bao giờ mở kỳ', () => {
    const d = decideClose(base());
    expect(d.allowed).toBe(true);
    expect(d.reasons).toEqual([]);
    expect(d.opensPeriod).toBe(false);
  });

  it('U30-01: 99/100 quầy ⇒ không đóng; nêu đúng quầy thiếu', () => {
    const exp = slots(100);
    const got = all(exp); got.delete(slotKey(exp[41]!));
    const d = decideClose(base({ expected: exp, receivedKeys: got }));
    expect(d.allowed).toBe(false);
    expect(d.source).toEqual({ state: 'thieu', missing: ['Q42|C1|tien-mat'] });
    expect(d.reasons[0]).toMatchObject({ code: 'SOURCE_MISSING', help_code: 'store_day_source_missing' });
    expect(d.reasons[0]!.message.length).toBeLessThanOrEqual(120);
    // [2026-12-23 01:27 PM Johnny Chu - Chu Hoàng Anh] BL-30 — (L1-C19) phần đã nhận vẫn khớp: kiểm = không lỗi chặn, chỉ NGUỒN chặn — hai kết quả không gộp
    expect(d.check.state).toBe('khong-loi-chan');
    expect(d.reasons.map((r) => r.code)).toEqual(['SOURCE_MISSING']);
  });

  it('U30-12: cửa hàng KHÔNG gửi gì ⇒ mọi ô thiếu (không phải 0, không biến mất); tập kỳ vọng RỖNG cũng không được tô xanh', () => {
    const d = decideClose(base({ receivedKeys: new Set() }));
    expect(d.source.state).toBe('thieu');
    expect(d.source.missing).toHaveLength(100);
    expect(evaluateSources([], new Set()).state).toBe('thieu');
  });

  it('xác nhận không bán / huỷ hợp lệ thay cho ô thiếu ⇒ coi là đủ; thiếu xác nhận thì vẫn thiếu', () => {
    const exp: SourceSlot[] = [{ counter: 'Q1', shift: 'C1', method: 'qr' }, { counter: 'Q2', shift: 'C1', method: 'qr', noSaleConfirmed: true }];
    expect(evaluateSources(exp, new Set([slotKey(exp[0]!)])).state).toBe('du');
    expect(evaluateSources([{ ...exp[1]!, noSaleConfirmed: false }], new Set()).state).toBe('thieu');
  });

  it('U30-02: lỗi chặn (trùng thu D10) ⇒ không đóng; sau khi giải quyết ⇒ đóng được trên cùng dữ liệu', () => {
    const f: Finding = { id: 'f1', code: 'THU_TRUNG', amount: 400_000 };
    expect(decideClose(base({ findings: [f] }))).toMatchObject({ allowed: false, reasons: [{ code: 'CHECK_BLOCKING' }] });
    expect(decideClose(base({ findings: [{ ...f, resolved: true }] })).allowed).toBe(true);
  });

  it('U30-03/16: tiền QR chưa đến hạn báo có ⇒ chờ, không chặn; quá hạn ⇒ thành phát hiện chặn (cùng dữ liệu, chỉ đổi giờ)', () => {
    const qr: Finding = { id: 'qr1', code: 'QR_CHUA_VE', amount: 600_000, waitingUntil: '2026-12-21T12:00:00.000Z' };
    const truoc = evaluateFindings([qr], '2026-12-21T11:59:00.000Z');
    expect(truoc).toMatchObject({ state: 'khong-loi-chan', blocking: [] });
    expect(truoc.waiting).toHaveLength(1);
    const dung = evaluateFindings([qr], '2026-12-21T12:00:00.000Z');
    expect(dung.waiting).toHaveLength(0); // đúng mốc hạn: hết chờ
    expect(dung.state).toBe('co-loi-chan');
  });

  it('U30-04: chênh +200.000 và −200.000 ⇒ HAI phát hiện, không bù thành 0', () => {
    const r = evaluateFindings([dup('a', 200_000), dup('b', -200_000)], NOW);
    expect(r.blocking).toHaveLength(2);
    expect(r.blocking.reduce((s, f) => s + f.amount, 0)).toBe(0); // tổng bằng 0 mà vẫn chặn
    expect(r.state).toBe('co-loi-chan');
  });

  it('U30-10: hết ủy quyền đúng phút ký ⇒ chặn; trước 1 phút ⇒ được', () => {
    const hetHan = '2026-12-21T10:00:00.000Z';
    expect(decideClose(base({ now: '2026-12-21T09:59:00.000Z', signer: { id: 'u', canClose: true, authorizedUntil: hetHan } })).allowed).toBe(true);
    const sau = decideClose(base({ now: hetHan, signer: { id: 'u', canClose: true, authorizedUntil: hetHan } }));
    expect(sau.allowed).toBe(false);
    expect(sau.reasons.map((r) => r.code)).toContain('SIGNER_NOT_AUTHORIZED');
    expect(decideClose(base({ signer: { id: 'u', canClose: false } })).reasons.map((r) => r.code)).toContain('SIGNER_NOT_AUTHORIZED');
  });

  // [2026-12-23 01:27 PM Johnny Chu - Chu Hoàng Anh] BL-30 — (L1-C23) câu từ chối nêu ĐÚNG quyền còn thiếu, cả khi thiếu hẳn lẫn khi hết hạn lúc ký
  it('từ chối người ký nêu tên quyền đóng ngày còn thiếu', () => {
    const thieu = decideClose(base({ signer: { id: 'u', canClose: false } })).reasons.find((r) => r.code === 'SIGNER_NOT_AUTHORIZED');
    expect(CLOSE_PERMISSION).toBe('pos:close-day');
    expect(thieu?.message).toContain(CLOSE_PERMISSION);
    const het = decideClose(base({ signer: { id: 'u', canClose: true, authorizedUntil: NOW } })).reasons.find((r) => r.code === 'SIGNER_NOT_AUTHORIZED');
    expect(het?.message).toContain('hết hạn');
  });

  it('U30-11: phiên bản quy tắc / quyền / mốc dữ liệu lệch giữa lúc kiểm và lúc ký ⇒ buộc kiểm lại', () => {
    for (const k of ['rule', 'authz', 'dataWatermark'] as const) {
      const d = decideClose(base({ signingAt: { ...V, [k]: 'moi' } }));
      expect(d.allowed, k).toBe(false);
      expect(d.reasons.map((r) => r.code), k).toContain('EVIDENCE_STALE');
    }
  });

  it('mọi lý do từ chối có đủ code, message ≤ 120, hint bắt đầu bằng động từ (không rỗng), help_code', () => {
    const d = decideClose(base({ receivedKeys: new Set(), findings: [dup('a', 1)], signer: { id: 'u', canClose: false }, signingAt: { ...V, rule: 'x' } }));
    expect(d.reasons.map((r) => r.code).sort()).toEqual(['CHECK_BLOCKING', 'EVIDENCE_STALE', 'SIGNER_NOT_AUTHORIZED', 'SOURCE_MISSING']);
    for (const r of d.reasons) { expect(r.message.length).toBeLessThanOrEqual(120); expect(r.hint.length).toBeGreaterThan(5); expect(r.help_code).toMatch(/^store_day_/); }
  });
});

describe('BL-30 mô hình Đóng ngày — trạng thái bản ghi', () => {
  const ok = decideClose(base());
  const closed = () => { const r = apply(newDay(ok.key), { type: 'close', by: 'a', expectedRev: 0, decision: ok }); if (!r.ok) throw new Error('setup'); return r.record; };

  it('đóng ⇒ da-dong, rev tăng, có đúng một quyết định', () => {
    const rec = closed();
    expect(rec).toMatchObject({ state: 'da-dong', rev: 1 });
    expect(rec.decisions).toHaveLength(1);
  });

  it('U30-08: đóng lại lần hai cùng điều kiện ⇒ noop, không có quyết định thứ hai', () => {
    const rec = closed();
    const again = apply(rec, { type: 'close', by: 'a', expectedRev: 1, decision: ok });
    expect(again).toMatchObject({ ok: true, noop: true });
    expect(again.record.decisions).toHaveLength(1);
  });

  it('U30-07: hai người ký cùng lúc (cùng expectedRev) ⇒ đúng một quyết định hiệu lực, người kia REV_CONFLICT', () => {
    const start = newDay(ok.key);
    const a = apply(start, { type: 'close', by: 'a', expectedRev: 0, decision: ok });
    const b = apply(a.ok ? a.record : start, { type: 'close', by: 'b', expectedRev: 0, decision: ok });
    expect(a.ok).toBe(true);
    expect(b).toMatchObject({ ok: false, reason: { code: 'REV_CONFLICT' } });
    expect((a.ok ? a.record : start).decisions).toHaveLength(1);
  });

  it('không đóng khi quyết định không được phép; bản ghi giữ nguyên', () => {
    const bad = decideClose(base({ receivedKeys: new Set() }));
    const r = apply(newDay(bad.key), { type: 'close', by: 'a', expectedRev: 0, decision: bad });
    expect(r).toMatchObject({ ok: false, reason: { code: 'SOURCE_MISSING' } });
    expect(r.record.state).toBe('chua-dong');
  });

  it('U30-06: mở lại không đủ quyền ⇒ từ chối, trạng thái giữ nguyên; đủ quyền ⇒ da-mo-lai (có quyết định mở lại trong lịch sử)', () => {
    const rec = closed();
    expect(apply(rec, { type: 'reopen', by: 'x', expectedRev: 1, canReopen: false })).toMatchObject({ ok: false, reason: { code: 'REOPEN_NOT_AUTHORIZED' } });
    const r = apply(rec, { type: 'reopen', by: 'y', expectedRev: 1, canReopen: true, reason: 'nhận bù bill sai ca' });
    expect(r.ok && r.record).toMatchObject({ state: 'da-mo-lai', rev: 2 });
    expect(apply(newDay(ok.key), { type: 'reopen', by: 'y', expectedRev: 0, canReopen: true, reason: 'x' })).toMatchObject({ ok: false, reason: { code: 'NOT_CLOSED' } });
  });

  // [2026-12-23 01:27 PM Johnny Chu - Chu Hoàng Anh] BL-30 — (L1-C25) mở lại: quyền riêng, phải có lý do, lý do vào lịch sử, không mở kỳ
  it('mở lại cần quyền riêng và lý do; lý do vào lịch sử; không mở kỳ', () => {
    const rec = closed();
    const khongQuyen = apply(rec, { type: 'reopen', by: 'x', expectedRev: 1, canReopen: false, reason: 'x' });
    expect(!khongQuyen.ok && khongQuyen.reason.message).toContain(REOPEN_PERMISSION);
    for (const reason of [undefined, '', '   ']) {
      const r = apply(rec, { type: 'reopen', by: 'y', expectedRev: 1, canReopen: true, reason });
      expect(r).toMatchObject({ ok: false, reason: { code: 'REOPEN_REASON_REQUIRED', help_code: 'store_day_reopen_reason_required' } });
      expect(r.record).toBe(rec); // không đổi bản ghi
    }
    const r = apply(rec, { type: 'reopen', by: 'ktt', expectedRev: 1, canReopen: true, reason: '  sửa phiếu nộp tiền ca 2  ', at: '2026-12-21T11:00:00.000Z' });
    expect(r.ok && r.record.decisions[1]).toEqual({ rev: 2, type: 'reopen', by: 'ktt', reason: 'sửa phiếu nộp tiền ca 2', at: '2026-12-21T11:00:00.000Z', opensPeriod: false });
  });

  // [2026-12-23 01:27 PM Johnny Chu - Chu Hoàng Anh] BL-30 — (L1-C23) quyết định đóng ghi người đóng, lúc đóng, phiên bản chính sách và kết quả kiểm lúc đóng
  it('quyết định đóng lưu người, lúc ký, phiên bản và kết quả kiểm lúc ký', () => {
    expect(closed().decisions[0]).toEqual({ rev: 1, type: 'close', by: 'a', at: NOW, versions: V, opensPeriod: false,
      check: { source: 'du', check: 'khong-loi-chan', missing: 0, blocking: 0, waiting: 0 } });
  });

  // [2026-12-23 01:27 PM Johnny Chu - Chu Hoàng Anh] BL-30 — U30-16: hạn QR tới làm ngày đã đóng phải đánh giá lại dù KHÔNG có giao dịch mới
  it('U30-16: hạn QR tới ⇒ thêm lần kiểm, ngày đã đóng cần đánh giá lại; quá hạn chưa có tiền ⇒ không đóng lại được', () => {
    const qr: Finding = { id: 'qr1', code: 'QR_CHUA_VE', amount: 600_000, waitingUntil: '2026-12-21T12:00:00.000Z' };
    const luc = '2026-12-21T11:00:00.000Z';
    const d = decideClose(base({ findings: [qr], now: luc }));
    expect(d.allowed).toBe(true); // còn hạn: chờ, không chặn (chính sách đang chờ chủ chốt — U30-03)
    expect(nextRecheckAt([qr], luc)).toBe('2026-12-21T12:00:00.000Z');
    const r0 = apply(newDay(d.key), { type: 'close', by: 'a', expectedRev: 0, decision: d });
    if (!r0.ok) throw new Error('setup');
    expect(r0.record.decisions[0]?.check?.waiting).toBe(1);
    const due = apply(r0.record, { type: 'qr-due', at: '2026-12-21T12:00:00.000Z' });
    expect(due.record).toMatchObject({ state: 'da-dong', needsReevaluation: true });
    expect(due.record.checks.at(-1)).toEqual({ no: 2, cause: 'het-han-qr', at: '2026-12-21T12:00:00.000Z' });
    // đánh giá lại sau hạn, tiền chưa về ⇒ phát hiện chặn, không đóng lại
    const sau = decideClose(base({ findings: [qr], now: '2026-12-21T12:00:00.000Z' }));
    expect(apply(due.record, { type: 'close', by: 'a', expectedRev: 1, decision: sau })).toMatchObject({ ok: false, reason: { code: 'CHECK_BLOCKING' } });
    // không còn khoản chờ ⇒ không hẹn giờ; khoản đã giải quyết không tính
    expect(nextRecheckAt([{ ...qr, resolved: true }], luc)).toBeNull();
    expect(nextRecheckAt([qr], '2026-12-21T12:00:00.000Z')).toBeNull();
  });

  // [2026-12-23 01:27 PM Johnny Chu - Chu Hoàng Anh] BL-30 — (L1-C26) kết ca đủ không tự đóng ngày; đóng ngày không khoá, không mở kỳ
  it('đủ nguồn không tự đóng ngày; đóng ngày không khoá kỳ và không mở kỳ', () => {
    const d = decideClose(base());
    expect(d).toMatchObject({ allowed: true, locksPeriod: false, opensPeriod: false });
    const rec = newDay(d.key);
    const late = apply(rec, { type: 'late-data' }); // dữ liệu đến khi ngày chưa đóng: không đổi trạng thái
    expect(late.record).toMatchObject({ state: 'chua-dong', needsReevaluation: false });
  });

  it('U30-05: bill đến muộn sau khi đóng ⇒ thêm lần kiểm, GIỮ lần cũ, bắt đánh giá lại; không tự mở lại; đóng lại sau đánh giá tạo quyết định mới', () => {
    const rec = closed();
    const late = apply(rec, { type: 'late-data' });
    expect(late.ok && late.record).toMatchObject({ state: 'da-dong', needsReevaluation: true });
    // [2026-12-23 01:27 PM Johnny Chu - Chu Hoàng Anh] BL-30 — (L1-C24) lần kiểm cũ giữ nguyên làm bản cũ, lần mới thêm sau; quyết định cũ còn
    expect(late.record.checks).toEqual([{ no: 1, cause: 'dau' }, { no: 2, cause: 'du-lieu-muon' }]);
    expect(late.record.decisions).toHaveLength(1); // lần cũ còn
    const re = apply(late.record, { type: 'close', by: 'a', expectedRev: 1, decision: ok });
    expect(re.ok && !('noop' in re && re.noop)).toBe(true);
    expect(re.record).toMatchObject({ rev: 2, needsReevaluation: false });
    expect(re.record.decisions).toHaveLength(2);
  });
});

describe('BL-30 mô hình Đóng ngày — định danh và ngày kinh doanh', () => {
  it('U30-15: khoá ngày gồm tenant — hai đơn vị cùng mã cửa hàng + ngày không dùng chung', () => {
    expect(dayKey({ tenant: 'T1', store: 'CH01', businessDate: '2026-12-20' })).not.toBe(dayKey({ tenant: 'T2', store: 'CH01', businessDate: '2026-12-20' }));
  });

  it('U30-13: ngày theo múi giờ + mốc cắt của cửa hàng, không theo ngày máy chủ (UTC)', () => {
    // 23:30 giờ VN (UTC+7) = 16:30Z ⇒ ngày 20; 00:30 VN ngày sau = 17:30Z ⇒ ngày 21
    expect(businessDateOf('2026-12-20T16:30:00.000Z', 420)).toBe('2026-12-20');
    expect(businessDateOf('2026-12-20T17:30:00.000Z', 420)).toBe('2026-12-21');
    // cửa hàng mở khuya, mốc cắt 04:00: ca lúc 01:30 giờ VN vẫn thuộc ngày hôm trước
    expect(businessDateOf('2026-12-20T18:30:00.000Z', 420, 240)).toBe('2026-12-20');
    expect(businessDateOf('2026-12-20T21:00:00.000Z', 420, 240)).toBe('2026-12-21'); // 04:00 VN ⇒ ngày mới
  });

  // [2026-12-23 01:27 PM Johnny Chu - Chu Hoàng Anh] BL-30 — (L1-C18) ca 22:00 → 02:00 hôm sau là MỘT ngày theo mốc cắt cửa hàng (04:00), không bị chia theo ngày máy chủ
  it('ca 22:00 đến 02:00 hôm sau thuộc cùng một ngày kinh doanh khi mốc cắt là 04:00', () => {
    const batDau = '2026-12-20T15:00:00.000Z'; // 22:00 VN ngày 20
    const ketThuc = '2026-12-20T19:00:00.000Z'; // 02:00 VN ngày 21
    expect(businessDateOf(batDau, 420, 240)).toBe('2026-12-20');
    expect(businessDateOf(ketThuc, 420, 240)).toBe('2026-12-20');
    expect(businessDateOf(ketThuc, 420)).toBe('2026-12-21'); // không mốc cắt thì bị chia — vì vậy mốc cắt phải là của cửa hàng
  });
});
