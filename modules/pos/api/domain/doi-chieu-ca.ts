// [2026-12-24 05:00 AM Nguyễn Văn Thủy] BL-07 — đối chiếu ca bán với phiếu nộp tiền và số thực nhận, hàm thuần (đóng góp)
/**
 * BL-07 (FR41, FR42 · M07). Một ca đã chốt: tiền theo hình thức lấy từ BIÊN BẢN lúc chốt (hoàn sau chốt ca không sửa ca cũ, nêu riêng).
 * Phiếu nộp (cash_transfer) thuộc ca khi mang đúng mã ca (`shiftCode` = id ca, L1-13), hoặc là phiếu cũ không mã ca đã được kế toán nối
 * vào ca bằng lần ghi số thực nhận. Phiếu có mã ca của ca khác không bao giờ nối sang ca này.
 * Số thực nhận ghi một lần (không sửa đè); lệch so với số nộp thành một hồ sơ ngoại lệ riêng (EXC-xxxx), mỗi phiếu một hồ sơ — thiếu ở
 * phiếu này và thừa ở phiếu kia không bù nhau. Không ghi sổ: bút toán nơi nhận vẫn do Q2 xác nhận (lõi); điều chỉnh khoản treo cần lane 1.
 */
import { Errors, roundMoney } from '@bizcity/module-sdk';

export type PhieuNop = { docKey: string; docNo: string; docDate: string; shiftCode: string | null; amount: number; status: string };
export type ThucNhan = { amount: number; note: string; by: string; at: string; exceptionNo: string | null };
export type NgoaiLe = { no: string; kind: 'nhan-thieu' | 'nhan-thua'; docKey: string; amount: number };
export type HoanSauChot = { code: string; amount: number; businessDate: string };

/** Phiếu nộp của ca: đúng mã ca, hoặc phiếu cũ (không mã ca) đã nối bằng lần ghi thực nhận của chính ca này. */
export function phieuCuaCa(shiftId: string, list: readonly PhieuNop[], daGhi: Readonly<Record<string, ThucNhan>>) {
  const cuaCa: (PhieuNop & { linkedBy: 'shiftCode' | 'manual' })[] = [];
  for (const p of list) {
    if (p.shiftCode === shiftId) cuaCa.push({ ...p, linkedBy: 'shiftCode' });
    else if (!p.shiftCode && daGhi[p.docKey]) cuaCa.push({ ...p, linkedBy: 'manual' });
  }
  return cuaCa;
}

/** Kiểm trước khi ghi số thực nhận; trả bản ghi (kèm hồ sơ ngoại lệ khi lệch). `nextNo` chỉ dùng khi lệch. */
export function ghiThucNhan(shiftId: string, p: PhieuNop, daGhi: ThucNhan | undefined, linkedElsewhere: boolean,
  input: { amount: number; note: string; by: string; at: string }, nextNo: () => string): ThucNhan {
  if (p.shiftCode && p.shiftCode !== shiftId) throw Errors.conflict(`Phiếu ${p.docNo} thuộc ca ${p.shiftCode}, không nối sang ca này`);
  if (!p.shiftCode && linkedElsewhere) throw Errors.conflict(`Phiếu ${p.docNo} đã nối vào ca khác`);
  if (daGhi) throw Errors.conflict(`Phiếu ${p.docNo} đã ghi số thực nhận ${daGhi.amount.toLocaleString('vi-VN')} — không ghi đè`);
  if (p.status !== 'posted') throw Errors.validation(`Phiếu ${p.docNo} chưa ghi sổ (${p.status})`);
  if (!(input.amount >= 0)) throw Errors.validation('Số thực nhận không được âm');
  const amount = roundMoney(input.amount);
  return { amount, note: input.note, by: input.by, at: input.at, exceptionNo: amount !== roundMoney(p.amount) ? nextNo() : null };
}

/** Đối chiếu một ca: biên bản lúc chốt + phiếu nộp + thực nhận + hoàn sau chốt. */
export function doiChieuCa(input: {
  shiftId: string; report: { total?: number; byPayment?: { method: string; name?: string; amount: number }[] } | null;
  deposits: readonly PhieuNop[]; daGhi: Readonly<Record<string, ThucNhan>>; unlinked: readonly PhieuNop[]; refundsAfterClose: readonly HoanSauChot[];
}) {
  const cuaCa = phieuCuaCa(input.shiftId, input.deposits, input.daGhi);
  const exceptions: NgoaiLe[] = [];
  const deposits = cuaCa.map((p) => {
    const r = input.daGhi[p.docKey];
    const short = r ? roundMoney(p.amount - r.amount) : 0;
    if (r?.exceptionNo) exceptions.push({ no: r.exceptionNo, kind: short > 0 ? 'nhan-thieu' : 'nhan-thua', docKey: p.docKey, amount: Math.abs(short) });
    return { docKey: p.docKey, docNo: p.docNo, docDate: p.docDate, amount: p.amount, received: r ? r.amount : null, short, exceptionNo: r?.exceptionNo ?? null,
      note: r?.note ?? '', receivedBy: r?.by ?? null, receivedAt: r?.at ?? null, linkedBy: p.linkedBy };
  });
  const sum = (xs: number[]) => roundMoney(xs.reduce((s, x) => s + x, 0));
  return {
    shiftId: input.shiftId,
    total: Number(input.report?.total ?? 0),
    byPayment: (input.report?.byPayment ?? []).map((b) => ({ method: b.method, name: b.name ?? b.method, amount: Number(b.amount) })),
    deposits,
    unlinked: input.unlinked.map((p) => ({ docKey: p.docKey, docNo: p.docNo, docDate: p.docDate, amount: p.amount })),
    deposited: sum(deposits.map((d) => d.amount)),
    received: sum(deposits.map((d) => d.received ?? 0)),
    waiting: sum(deposits.filter((d) => d.received === null).map((d) => d.amount)),
    // Tiền đang treo: đã nộp mà nơi nhận báo thiếu (dương) — chưa tới HO / ngân hàng.
    hanging: sum(deposits.filter((d) => d.short > 0).map((d) => d.short)),
    exceptions,
    refundsAfterClose: [...input.refundsAfterClose],
  };
}
