/**
 * Danh mục vùng lương, đợt trả lương và việc cần làm (PHASE-044 G14, NT-NS-002).
 *
 * Việc cần làm = việc chưa xong có hạn trong N ngày tới hoặc đã quá hạn (N = cài đặt remind_days, mặc định 5):
 *   - nộp BH của đơn vị BHXH × kỳ (hạn cuối tháng của kỳ, G05);
 *   - tờ khai 05/KK-TNCN của quý có bảng đã ghi sổ mà chưa ghi nhận nộp (hạn cuối tháng đầu quý sau, G08);
 *   - đợt trả lương: tạm ứng (còn người có hợp đồng chưa có phiếu tạm ứng của kỳ) / chi lương (còn chi nhánh có bảng chưa "đã chi");
 *     chậm từ 15 ngày → phải trả lãi (BLLĐ 2019 Điều 97 khoản 4).
 *   - lệch thuế TNCN: phát sinh Có của tài khoản thuế trên sổ khác [42] đã khai, hai quý gần nhất đã nộp (`pitTodo`). Chỉ có trên màn:
 *     thông báo hằng ngày chạy ở subscriber, ngữ cảnh đó không có cổng đọc sổ.
 * Cùng một hàm `collectTodo` cho khối trên màn (theo phạm vi chi nhánh người xem) và thông báo hằng ngày (cả đơn vị).
 * Nội dung việc không có số tiền, không tên nhân viên (thông báo đi theo quyền).
 */
// [2026-12-17 11:20 AM khanhtd] PHASE-044 — G14 / NT-NS-002: danh mục vùng, đợt trả lương, việc cần làm (đóng góp)
import { Errors, type ActionContext } from '@bizcity/module-sdk';
import { unitDue } from './bao-hiem.js';
import { remindDays, settingText } from './cai-dat.js';
import { daysBetween, firstDayOf, lastDayOf } from './domain/bao-hiem.js';
import { bouncedOpen } from './store-lenh-chi.js';
import { checkRounds, payDateOf, periodsToCheck, prevQuarter, remindLevel, type PayRound, type RemindLevel } from './domain/nhac-han.js';
import { periodRange } from './domain/thue-tncn.js';
import { quarterDeadline, quarterOf } from './domain/to-khai.js';
import { quyLech3335 } from './to-khai.js';
import { P, chiNhanhHoi, oneBlock, regionWages, scopeOf, vnToday } from './service.js';
import { assertRegionWage } from './vung-luong.js';
import type { Tx } from './store.js';
import { lockOverdueList } from './store-cv.js';
import { USERS_WRITE } from './chuc-vu.js';
import { listUnits } from './store-bh.js';
import { listDeclarations } from './store-tk.js';
import {
  hasPostedRuns, insertZone, listRounds, listZones, replaceRounds, salaryRunsOf, syncZoneEmployees, toZone, updateZone, withoutAdvance,
  zoneByCode, zoneById,
} from './store-vh.js';

// ── Danh mục vùng lương ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function dsVung(ctx: ActionContext) {
  return ctx.data.module(async (tx) => {
    const items = (await listZones(tx)).map(toZone);
    return { items, count: items.length };
  });
}

export type ZoneInput = { id?: string; rowVersion?: number; code: string; name: string; legalRegion: number; isActive?: boolean; note?: string };

/** Thêm / sửa mục vùng. Mã không đổi sau khi lập. Sửa vùng pháp lý → hồ sơ gắn mục đổi theo (cần quyền mọi chi nhánh); còn hợp đồng thấp hơn lương tối thiểu vùng mới thì chặn. */
export async function luuVung(ctx: ActionContext, i: ZoneInput) {
  if (ctx.branchScope) throw Errors.forbidden('Danh mục vùng lương dùng cho cả đơn vị — cần quyền với mọi chi nhánh');
  if (!(Number.isInteger(i.legalRegion) && i.legalRegion >= 1 && i.legalRegion <= 4)) throw oneBlock('legalRegion', 'NS_VUNG_REGION', 'Vùng pháp lý phải là I, II, III hoặc IV');
  const values = { code: i.code.trim(), name: i.name.trim(), legalRegion: i.legalRegion, isActive: i.isActive ?? true, note: (i.note ?? '').trim() };
  const wages = i.id ? await regionWages(ctx, vnToday()) : [];
  return ctx.data.module(async (tx) => {
    let id: string;
    if (i.id) {
      const old = await zoneById(tx, i.id, true);
      if (!old) throw Errors.notFound(`vùng lương ${i.id}`);
      if (old.code !== values.code) throw oneBlock('code', 'NS_VUNG_CODE_FIXED', `Mã vùng ${old.code} không đổi được sau khi lập — ngừng dùng và lập mục mới`);
      if (i.rowVersion === undefined) throw oneBlock('rowVersion', 'VALIDATION_ERROR', 'Thiếu phiên bản bản ghi — tải lại rồi sửa');
      if (old.legal_region !== values.legalRegion) await assertRegionWage(tx, { zoneId: old.id }, values.legalRegion, wages, vnToday(), 'legalRegion');
      if (!(await updateZone(tx, old.id, i.rowVersion, values, ctx.actor.id))) throw Errors.conflict('Vùng lương vừa được người khác sửa — tải lại', { cause: 'version' });
      id = old.id;
    } else {
      if (await zoneByCode(tx, values.code)) throw oneBlock('code', 'NS_VUNG_DUP', `Mã vùng ${values.code} đã có`);
      id = await insertZone(tx, ctx.tenant.id, values, ctx.actor.id);
    }
    const synced = await syncZoneEmployees(tx, id, values.legalRegion, ctx.actor.id);
    return { ...toZone((await zoneById(tx, id))!), synced };
  });
}

// ── Đợt trả lương ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const toRound = (r: Awaited<ReturnType<typeof listRounds>>[number]): PayRound => ({ seq: r.seq, label: r.label, payDay: r.pay_day, monthOffset: r.month_offset, kind: r.kind });

export async function dsDotTra(ctx: ActionContext) {
  const within = await remindDays(ctx);
  return ctx.data.module(async (tx) => ({ items: (await listRounds(tx)).map(toRound), remindDays: within }));
}

/** Lưu cả danh sách đợt (tối đa 4). Danh sách rỗng = không nhắc trả lương. */
export async function luuDotTra(ctx: ActionContext, i: { rounds: PayRound[] }) {
  if (ctx.branchScope) throw Errors.forbidden('Đợt trả lương dùng cho cả đơn vị — cần quyền với mọi chi nhánh');
  const rounds = i.rounds.map((r) => ({ ...r, label: r.label.trim() }));
  const f = checkRounds(rounds);
  if (f.length) throw Errors.validation(f[0]!.title, { findings: f.map((x) => ({ ...x, level: 'block' })) });
  return ctx.data.module(async (tx) => {
    await replaceRounds(tx, ctx.tenant.id, rounds.map((r) => ({ seq: r.seq, label: r.label, pay_day: r.payDay, month_offset: r.monthOffset, kind: r.kind })), ctx.actor.id);
    return { items: (await listRounds(tx)).map(toRound) };
  });
}

// ── Việc cần làm ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type TodoKind = 'bh' | 'thue' | 'luong' | 'tk';
export type TodoItem = {
  key: string; kind: TodoKind; level: RemindLevel; title: string; detail: string; due: string; daysLeft: number; link: string; permission: string;
};

const vnDate = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const vnMonth = (p: string) => `${p.slice(5, 7)}/${p.slice(0, 4)}`;
const RUN_STATE: Record<string, string> = { draft: 'chưa gửi duyệt', submitted: 'chờ duyệt', approved: 'đã duyệt, chưa ghi sổ', posted: 'đã ghi sổ, còn phải chi' };

/** Câu mức nhắc: còn N ngày / quá hạn N ngày / chậm N ngày — phải trả lãi. */
export function levelText(level: RemindLevel, daysLeft: number): string {
  if (level === 'sap-han') return daysLeft === 0 ? 'hạn hôm nay' : `còn ${daysLeft} ngày`;
  if (level === 'qua-han') return `quá hạn ${-daysLeft} ngày`;
  return `chậm ${-daysLeft} ngày — phải trả lãi cho người lao động (BLLĐ Điều 97)`;
}

export type CollectOpts = { today: string; within: number; branches: readonly string[] | null; kinds: readonly TodoKind[] };

/** Gom việc cần làm ở ngày `today` trong phạm vi chi nhánh `branches` (null = cả đơn vị; tờ khai thuế chỉ khi null). */
export async function collectTodo(tx: Tx, o: CollectOpts): Promise<TodoItem[]> {
  const out: TodoItem[] = [];
  if (o.kinds.includes('bh')) {
    const units = (await listUnits(tx, false)).filter((u) => !o.branches || (u.branches ?? []).every((b) => o.branches!.includes(b)));
    for (const period of periodsToCheck(o.today, 2)) {
      for (const u of units) {
        if (!(u.branches ?? []).length) continue;
        const d = await unitDue(tx, u, period, o.today, o.within);
        if (d.state !== 'sap-han' && d.state !== 'qua-han') continue;
        out.push({
          key: `bh:${u.code}:${period}`, kind: 'bh', level: d.state, due: d.deadline, daysLeft: d.daysLeft, link: '/app/nhan-su/nop-bh', permission: P.chiXem,
          title: `Nộp BH đơn vị ${u.code} kỳ ${vnMonth(period)}`, detail: `Hạn ${vnDate(d.deadline)}, ${levelText(d.state, d.daysLeft)}`,
        });
      }
    }
  }
  if (o.kinds.includes('thue') && !o.branches) {
    const q1 = prevQuarter(quarterOf(o.today.slice(0, 7)));
    for (const q of [prevQuarter(q1), q1]) {
      const deadline = quarterDeadline(q);
      const { level, daysLeft } = remindLevel(deadline, o.today, o.within);
      if (!level) continue;
      if ((await listDeclarations(tx, q)).some((d) => d.status === 'submitted')) continue;
      const r = periodRange(q)!;
      if (!(await hasPostedRuns(tx, r.from, r.to))) continue;
      out.push({
        key: `thue:${q}`, kind: 'thue', level, due: deadline, daysLeft, link: '/app/nhan-su/thue-tncn', permission: P.tncnXem,
        title: `Tờ khai 05/KK-TNCN quý ${q.slice(6)}/${q.slice(0, 4)}`, detail: `Hạn ${vnDate(deadline)}, ${levelText(level, daysLeft)}`,
      });
    }
  }
  if (o.kinds.includes('luong')) {
    const rounds = (await listRounds(tx)).map(toRound);
    for (const period of periodsToCheck(o.today, 2)) {
      for (const r of rounds) {
        const due = payDateOf(period, r);
        const { level, daysLeft } = remindLevel(due, o.today, o.within, true);
        if (!level) continue;
        const from = firstDayOf(period), to = lastDayOf(period);
        let what: string;
        if (r.kind === 'advance') {
          const rows = await withoutAdvance(tx, period, from, to, o.branches);
          const people = rows.reduce((a, x) => a + x.people, 0);
          if (!people) continue;
          what = `${people} người chưa tạm ứng (${rows.map((x) => x.branch_code).join(', ')})`;
        } else {
          const rows = (await salaryRunsOf(tx, period, from, to, o.branches)).filter((x) => x.status !== 'paid');
          if (!rows.length) continue;
          what = `${rows.length} chi nhánh chưa chi xong: ${rows.map((x) => `${x.branch_code} (${x.status ? RUN_STATE[x.status] ?? x.status : 'chưa lập bảng'})`).join(', ')}`;
        }
        out.push({
          key: `luong:${r.seq}:${period}`, kind: 'luong', level, due, daysLeft, permission: P.chiXem,
          link: r.kind === 'advance' ? '/app/nhan-su/tam-ung' : '/app/nhan-su/lenh-chi',
          title: `Đợt ${r.seq} — ${r.label} kỳ ${vnMonth(period)}`, detail: `Ngày trả ${vnDate(due)}, ${levelText(level, daysLeft)}; ${what}`,
        });
      }
    }
  }
  // [2026-12-17 01:58 PM khanhtd] PHASE-044 — G13 / NT-NS-004: lương bị ngân hàng trả về chưa chi lại — luôn quá hạn, không ngưỡng ngày (đóng góp)
  if (o.kinds.includes('luong')) {
    for (const b of await bouncedOpen(tx, o.branches)) {
      const days = Math.max(0, daysBetween(b.bounced_on!, o.today));
      out.push({
        key: `treo:${b.id}`, kind: 'luong', level: 'qua-han', due: b.bounced_on!, daysLeft: -days, permission: P.chiXem, link: '/app/nhan-su/lenh-chi',
        title: `Lương bị ngân hàng trả về — lệnh ${b.doc_no}`,
        detail: `Kỳ ${vnMonth(b.period)}, chi nhánh ${b.branch_code}: ${b.line_count} người, treo ${days} ngày từ ${vnDate(b.bounced_on!)}; bấm Chi lại ở lệnh này`,
      });
    }
  }
  // [2026-12-22 01:57 PM khanhtd] PHASE-044 — NT-NS-017: tài khoản của nhân viên đã nghỉ việc / ngừng dùng tới ngày phải khoá mà chưa khoá — luôn quá hạn (đóng góp)
  if (o.kinds.includes('tk')) {
    for (const e of await lockOverdueList(tx, o.today, o.branches)) {
      const due = e.revoke_from ?? o.today;
      out.push({
        key: `tk:${e.id}`, kind: 'tk', level: 'qua-han', due, daysLeft: -Math.max(0, daysBetween(due, o.today)), permission: USERS_WRITE,
        link: `/app/nhan-su/nhan-vien?id=${e.id}`,
        title: `Tài khoản của ${e.code} ${e.full_name} chưa khoá`,
        detail: `Đã nghỉ việc / ngừng dùng hồ sơ, phải khoá từ ${vnDate(due)}; mở hồ sơ, bấm Thu hồi quyền và khoá tài khoản`,
      });
    }
  }
  return out.sort(byUrgency);
}

const RANK: Record<RemindLevel, number> = { 'tra-lai': 0, 'qua-han': 1, 'sap-han': 2 };
const byUrgency = (a: TodoItem, b: TodoItem) => RANK[a.level] - RANK[b.level] || a.due.localeCompare(b.due) || a.key.localeCompare(b.key);

// [2026-12-21 08:29 PM khanhtd] PHASE-044 — G08: kế toán chốt lệch 3335 với tờ khai hiện ở "Việc cần làm" (đóng góp)
/** Quý đã nộp mà sổ lệch [42] đã khai. Tài khoản do người dùng khai ở NSU09 (pit_account); chưa khai thì không nhắc. */
async function pitTodo(ctx: ActionContext, today: string): Promise<TodoItem[]> {
  const account = await settingText(ctx, 'pitAccount');
  if (!account) return [];
  const q1 = prevQuarter(quarterOf(today.slice(0, 7)));
  return (await quyLech3335(ctx, account, [prevQuarter(q1), q1])).map((d) => ({
    key: `lech-thue:${d.period}`, kind: 'thue', level: 'qua-han', due: d.submittedDate, daysLeft: -Math.max(0, daysBetween(d.submittedDate, today)),
    link: '/app/nhan-su/thue-tncn', permission: P.tncnXem,
    title: `Thuế TNCN quý ${d.period.slice(6)}/${d.period.slice(0, 4)}: sổ lệch tờ khai`,
    detail: `Phát sinh Có tài khoản ${account} trong quý khác chỉ tiêu [42] đã khai ngày ${vnDate(d.submittedDate)}; xem khối Đối chiếu ở thẻ Tờ khai 05/KK`,
  }));
}

const ALL_KINDS: readonly TodoKind[] = ['bh', 'thue', 'luong', 'tk'];

/** Việc cần làm cho người xem: BH, lương cần quyền xem chi lương; tờ khai cần quyền xem thuế và mọi chi nhánh. */
export async function viecCanLam(ctx: ActionContext, i: { kinds?: string; branchCodes?: string }) {
  const asked = i.kinds ? (i.kinds.split(',').map((k) => k.trim()).filter((k) => (ALL_KINDS as readonly string[]).includes(k)) as TodoKind[]) : [...ALL_KINDS];
  const kinds = asked.filter((k) => (k === 'thue' ? ctx.can(P.tncnXem) && !ctx.branchScope : k === 'tk' ? ctx.can(USERS_WRITE) : ctx.can(P.chiXem)));
  const within = await remindDays(ctx);
  const today = vnToday();
  const items = kinds.length ? await ctx.data.module((tx) => collectTodo(tx, { today, within, branches: scopeOf(ctx, chiNhanhHoi(i.branchCodes)), kinds })) : [];
  if (kinds.includes('thue')) items.push(...await pitTodo(ctx, today));
  items.sort(byUrgency);
  return { today, remindDays: within, items: items.map((x) => ({ key: x.key, kind: x.kind, level: x.level, title: x.title, detail: x.detail, due: x.due, daysLeft: x.daysLeft, link: x.link })), count: items.length };
}
