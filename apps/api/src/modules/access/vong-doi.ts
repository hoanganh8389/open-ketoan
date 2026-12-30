// @bizcity-layer P permissions
// [2026-12-30 12:25 PM Johnny Chu - Chu Hoàng Anh] VONG-DOI — động cơ vòng đời chứng từ dùng chung: mỗi loại chứng từ một danh sách khâu (tên tự đặt, mã quyền,
//   bật / tắt, ngưỡng tiền, chi nhánh) lưu bằng khung chính sách; phân hệ chỉ đăng ký loại + khâu mặc định + khâu cuối (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
/**
 * ============================================================================================================================
 * VÒNG ĐỜI CHỨNG TỪ — MỘT ĐỘNG CƠ CHO MỌI LOẠI
 * ----------------------------------------------------------------------------------------------------------------------------
 *   Luồng chung   Ghi nháp → Trình duyệt → các khâu đang áp (theo thứ tự) → Duyệt cuối (có hạch toán thì đồng thời ghi sổ).
 *                 Sửa phiếu chưa Duyệt cuối → về Nháp, quy trình chạy lại từ đầu (Gửi lại trình duyệt). Không Trả lại, không Huỷ sau Duyệt cuối.
 *   Khâu          { key, label, permission, enabled, minAmount?, branchCodes? } (approval.lifecycle@1). Ai làm = ai có `permission` tại chi nhánh
 *                 của phiếu (vai trò tích quyền ở HT12) — khâu chỉ là một chức năng được đặt vào vòng đời cho rành mạch.
 *   Cấu hình      chính sách VONGDOI.<LOẠI> (chung) / VONGDOI.<LOẠI>.<CHI NHÁNH> (riêng thắng chung), có bản + hiệu lực + lý do.
 *                 Chưa phát hành ⇒ khâu mặc định của phân hệ. Bật / tắt quy trình = bật / tắt dòng trong danh sách khâu.
 *   Phân hệ       gọi `dangKyVongDoi({...})` một lần lúc nạp mã; lúc chạy đọc `vongDoiCua(...)` rồi `khauApDung(...)` cho phiếu.
 *                 Phân hệ chưa có trạng thái riêng cho khâu dùng luôn bộ chạy theo vết: `khauDangCho(khau, vet)` (vết `data.duyet`).
 *   API           GET /api/v1/vong-doi (HT12 · Vòng đời chứng từ) · PUT /api/v1/vong-doi/:type (phát hành bản mới).
 * ============================================================================================================================
 */
import { z } from 'zod';
import { defineAction } from '@bizcity/platform/core/actions';
import { settingsToday } from '@bizcity/platform/core/settings';
import type { Db } from '../../db/client.js';
import { Errors } from '../../core/errors.js';
import { listPolicies, publishPolicy } from '../system/rule-contracts/policy-service.js';
import { approvalLifecycle, khauApCho, type ApprovalLifecycleParams, type KhauVongDoi } from '../system/rule-contracts/approval-lifecycle.js';
import { permissionDef, permissionFiles } from './permissions.js';

/** Một khâu của vòng đời. `coDinh` = khâu có sẵn của phân hệ: đổi tên / bật / ngưỡng được, không đổi mã quyền, không bỏ khỏi danh sách. */
export type Khau = KhauVongDoi & { coDinh?: boolean; ghiChu?: string };

export interface LoaiVongDoi {
  /** Mã loại, vd `mua-hang.order`. */
  type: string; label: string; module: string; moduleLabel: string;
  /** Khâu đầu: quyền lập & trình duyệt. */
  lap: { label: string; permission: string };
  /** Khâu cuối (luôn có): Duyệt cuối; `ghiSo` = Duyệt cuối đồng thời ghi sổ. */
  cuoi: { label: string; permission: string; ghiSo: boolean };
  /** Khâu giữa mặc định khi đơn vị chưa phát hành vòng đời (được đọc cài đặt cũ của phân hệ). */
  macDinh: (trx: Db, tenantId: string, branchCode?: string | null) => Promise<Khau[]> | Khau[];
  /** Cho thêm khâu tự đặt (mã quyền chọn trong quyền đã khai). */
  themKhau: boolean;
  /** Ghi chú hiện ở HT12 (vd thứ tự khâu có sẵn cố định). */
  ghiChu?: string;
}

const REG = new Map<string, LoaiVongDoi>();
// [2026-12-30 01:20 PM Johnny Chu - Chu Hoàng Anh] VONG-DOI — loại khai ở tệp quyền (groups[].vongDoi) tự đăng ký lần đầu đọc (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
let tuTepQuyen = false;
function napTepQuyen(): void {
  if (tuTepQuyen) return;
  tuTepQuyen = true;
  for (const f of permissionFiles()) for (const g of f.groups) for (const v of g.vongDoi ?? []) {
    if (REG.has(v.type)) continue;
    REG.set(v.type, {
      type: v.type, label: v.label, module: f.module, moduleLabel: f.label, themKhau: v.themKhau ?? true,
      lap: { label: 'Ghi nháp & trình duyệt', permission: v.lap },
      cuoi: { label: v.cuoi.label ?? (v.cuoi.ghiSo ? 'Duyệt cuối, ghi sổ' : 'Duyệt cuối'), permission: v.cuoi.permission, ghiSo: v.cuoi.ghiSo },
      macDinh: () => (v.khau ?? []).map((k) => ({ key: k.key, label: k.label, permission: k.permission, enabled: k.enabled ?? false })),
    });
  }
}
/** Phân hệ đăng ký một loại chứng từ (gọi lại cùng loại thì ghi đè — nạp lại mã khi chạy thử). */
export function dangKyVongDoi(l: LoaiVongDoi): void { REG.set(l.type, l); }
export const loaiVongDoi = (type: string): LoaiVongDoi | undefined => { napTepQuyen(); return REG.get(type); };
export const dsLoaiVongDoi = (): LoaiVongDoi[] => { napTepQuyen(); return [...REG.values()]; };

/** Mã chính sách vòng đời: chung hoặc riêng một chi nhánh. */
export const maVongDoi = (type: string, branchCode?: string | null): string => `VONGDOI.${type}${branchCode ? `.${branchCode}` : ''}`.toUpperCase();

export interface NguonVongDoi { policyKey: string; version: number; effectiveFrom: string | null; branchCode: string | null }
export interface VongDoi { loai: LoaiVongDoi; khau: Khau[]; cuoi: LoaiVongDoi['cuoi']; nguon: NguonVongDoi | null }

/** Ghép khâu mặc định với khâu đã phát hành: khâu có sẵn giữ mã quyền của phân hệ; khâu có sẵn chưa có trong bản phát hành thì thêm cuối (giữ mặc định). */
export function hopKhau(macDinh: Khau[], daPhatHanh: KhauVongDoi[] | null): Khau[] {
  if (!daPhatHanh) return macDinh.map((k) => ({ ...k }));
  const md = new Map(macDinh.map((k) => [k.key, k]));
  const ra: Khau[] = daPhatHanh.map((s) => {
    const g = md.get(s.key);
    return g?.coDinh ? { ...s, permission: g.permission, coDinh: true, ...(g.ghiChu ? { ghiChu: g.ghiChu } : {}) } : { ...(g?.ghiChu ? { ghiChu: g.ghiChu } : {}), ...s };
  });
  // [2026-12-30 01:45 PM Johnny Chu - Chu Hoàng Anh] VONG-DOI — khâu mặc định không cố định bỏ được hẳn; chỉ khâu cố định thiếu mới tự thêm lại (giao quyền: Nguyễn Văn Thủy đóng dấu thay)
  for (const g of macDinh) if (g.coDinh && !ra.some((k) => k.key === g.key)) ra.push({ ...g });
  return ra;
}

/** Vòng đời đang hiệu lực của một loại tại chi nhánh (riêng chi nhánh thắng chung). */
export async function vongDoiCua(trx: Db, tenantId: string, type: string, x: { branchCode?: string | null; at?: string } = {}): Promise<VongDoi> {
  const loai = loaiVongDoi(type);
  if (!loai) throw Errors.notFound(`vòng đời "${type}"`);
  const { items } = await listPolicies(trx, tenantId, { at: x.at, domain: 'approval' });
  const pick = (k: string) => items.find((p) => p.policyKey === k && p.ruleContract === approvalLifecycle.id && p.params);
  const rieng = x.branchCode ? pick(maVongDoi(type, x.branchCode)) : undefined;
  const p = rieng ?? pick(maVongDoi(type));
  const params = (p?.params ?? null) as ApprovalLifecycleParams | null;
  const md = await loai.macDinh(trx, tenantId, x.branchCode);
  return {
    loai, khau: hopKhau(md, params?.steps ?? null),
    cuoi: { ...loai.cuoi, ...(params?.finalLabel ? { label: params.finalLabel } : {}) },
    nguon: p ? { policyKey: p.policyKey, version: p.version, effectiveFrom: p.effectiveFrom, branchCode: rieng ? x.branchCode ?? null : null } : null,
  };
}

/** Các khâu giữa áp cho một phiếu (bật, đạt ngưỡng tiền, đúng chi nhánh), giữ thứ tự. */
export const khauApDung = (khau: Khau[], phieu: { amount: number; branchCode?: string | null }): Khau[] => khau.filter((k) => khauApCho(k, phieu));

// ── Bộ chạy theo vết (phân hệ không có trạng thái riêng cho từng khâu) ─────────────────────────────────────────────────────
/** Một dòng vết trên phiếu (`data.duyet`): `buoc` = mã khâu; 'trinh' = lần trình duyệt, 'sua' = sửa phiếu (quy trình chạy lại). */
export interface VetKhau { buoc: string; by?: string; at?: string }
/** Vết kể từ lần trình duyệt / sửa gần nhất. */
export function vetLanNay<T extends VetKhau>(vet: T[]): T[] {
  let i = -1;
  vet.forEach((v, j) => { if (v.buoc === 'trinh' || v.buoc === 'sua') i = j; });
  return vet.slice(i + 1);
}
/** Khâu đang chờ: khâu áp dụng đầu tiên chưa có vết lần này; null = tới khâu cuối (Duyệt cuối). */
export function khauDangCho(apDung: Khau[], vet: VetKhau[]): Khau | null {
  const xong = new Set(vetLanNay(vet).map((v) => v.buoc));
  return apDung.find((k) => !xong.has(k.key)) ?? null;
}

/** Trạng thái vòng đời của một phiếu theo vết (dùng cho phân hệ chạy theo vết và cổng APPROVAL của module). */
export async function tinhVongDoi(trx: Db, tenantId: string, type: string, x: { amount: number; branchCode?: string | null; vet: VetKhau[] }) {
  const v = await vongDoiCua(trx, tenantId, type, { branchCode: x.branchCode });
  const ap = khauApDung(v.khau, { amount: x.amount, branchCode: x.branchCode });
  const dangCho = khauDangCho(ap, x.vet);
  const xong = new Set(vetLanNay(x.vet).map((e) => e.buoc));
  let i = -1; x.vet.forEach((e, j) => { if (e.buoc === 'trinh' || e.buoc === 'sua') i = j; });
  return {
    dangTrinh: i >= 0 && x.vet[i]!.buoc === 'trinh',
    khau: ap.map((k) => ({ key: k.key, label: k.label, permission: k.permission, xong: xong.has(k.key) })),
    dangCho: dangCho ? { key: dangCho.key, label: dangCho.label, permission: dangCho.permission } : null,
    cuoi: v.cuoi, lap: v.loai.lap,
  };
}

// ── HT12 ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface DongVongDoi {
  type: string; label: string; module: string; moduleLabel: string; themKhau: boolean; ghiChu?: string;
  lap: LoaiVongDoi['lap']; cuoi: LoaiVongDoi['cuoi'];
  /** Bản chung + từng bản riêng chi nhánh đang hiệu lực (bản chung luôn có, branchCode null). */
  ban: { branchCode: string | null; khau: Khau[]; cuoi: LoaiVongDoi['cuoi']; nguon: NguonVongDoi | null }[];
}

export async function dsVongDoi(trx: Db, tenantId: string): Promise<DongVongDoi[]> {
  const { items } = await listPolicies(trx, tenantId, { domain: 'approval' });
  const out: DongVongDoi[] = [];
  for (const loai of dsLoaiVongDoi()) {
    const goc = maVongDoi(loai.type);
    const cn = items.filter((p) => p.ruleContract === approvalLifecycle.id && p.policyKey.startsWith(`${goc}.`)).map((p) => p.scope.branchCodes?.[0] ?? p.policyKey.slice(goc.length + 1));
    const ban = [];
    for (const b of [null, ...cn]) {
      const v = await vongDoiCua(trx, tenantId, loai.type, { branchCode: b });
      ban.push({ branchCode: b, khau: v.khau, cuoi: v.cuoi, nguon: v.nguon });
    }
    out.push({ type: loai.type, label: loai.label, module: loai.module, moduleLabel: loai.moduleLabel, themKhau: loai.themKhau, ...(loai.ghiChu ? { ghiChu: loai.ghiChu } : {}), lap: loai.lap, cuoi: loai.cuoi, ban });
  }
  // thứ tự trong một phân hệ = thứ tự đăng ký (phân hệ đăng ký loại hay dùng trước)
  return out.sort((a, b) => a.moduleLabel.localeCompare(b.moduleLabel));
}

/** Kiểm danh sách khâu trước khi phát hành: mã quyền đã khai, khâu có sẵn giữ mã quyền + không bị bỏ, loại không cho thêm thì không thêm. */
export async function kiemKhau(trx: Db, tenantId: string, type: string, khau: KhauVongDoi[], branchCode?: string | null): Promise<string[]> {
  const loai = loaiVongDoi(type);
  if (!loai) return [`Chưa có vòng đời "${type}"`];
  const md = await loai.macDinh(trx, tenantId, branchCode);
  const loi: string[] = [];
  khau.forEach((k, i) => {
    const g = md.find((x) => x.key === k.key);
    if (!permissionDef(k.permission)) loi.push(`Khâu ${i + 1} "${k.label}": mã quyền ${k.permission} chưa khai ở tệp quyền`);
    if (g?.coDinh && g.permission !== k.permission) loi.push(`Khâu ${i + 1} "${k.label}": khâu có sẵn của phân hệ — giữ mã quyền ${g.permission}`);
    if (!g && !loai.themKhau) loi.push(`Khâu ${i + 1} "${k.label}": ${loai.label} chưa cho thêm khâu tự đặt`);
  });
  for (const g of md) if (g.coDinh && !khau.some((k) => k.key === g.key)) loi.push(`Thiếu khâu có sẵn "${g.label}" — tắt thay vì bỏ`);
  return loi;
}

const khauIn = z.object({
  key: z.string().trim().regex(/^[a-z0-9][a-z0-9-]{0,39}$/), label: z.string().trim().min(1).max(80), permission: z.string().trim().min(1).max(64),
  enabled: z.boolean(), minAmount: z.number().finite().min(0).max(1e13).optional(), branchCodes: z.array(z.string().trim().min(1).max(40)).max(200).optional(),
});

export const vongDoiActions = [
  defineAction({
    id: 'access.vong-doi.list', title: 'Vòng đời chứng từ: các khâu trình duyệt của từng loại', tags: ['Phân quyền'],
    description: 'Mọi loại chứng từ đã đăng ký vòng đời: khâu đầu (lập & trình duyệt), các khâu giữa (tên, mã quyền, bật, ngưỡng tiền, chi nhánh), khâu cuối (Duyệt cuối / ghi sổ); bản chung và bản riêng từng chi nhánh (approval.lifecycle@1).',
    permission: 'catalog:read', effect: 'read', idempotency: 'none', input: z.object({}), output: z.record(z.string(), z.unknown()),
    expose: { http: { method: 'GET', path: '/api/v1/vong-doi' }, mcp: false, ai: 'deny' },
    handler: async (ctx) => ({ items: await dsVongDoi(ctx.data.tx, ctx.tenant.id) }),
  }),
  defineAction({
    id: 'access.vong-doi.publish', title: 'Lưu vòng đời một loại chứng từ (phát hành bản mới)', tags: ['Phân quyền'],
    description: 'Phát hành bản mới của vòng đời (approval.lifecycle@1, mã VONGDOI.<LOẠI>[.<CHI NHÁNH>]): khâu giữa theo thứ tự, tên khâu cuối. Bản đã phát hành không sửa; đổi = bản mới.',
    permission: 'settings:write', effect: 'write', sideEffects: ['settings'], idempotency: 'natural',
    input: z.object({
      type: z.string().trim().min(1).max(60), branchCode: z.string().trim().min(1).max(40).optional(),
      khau: z.array(khauIn).max(20), finalLabel: z.string().trim().min(1).max(80).optional(),
      effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), reason: z.string().trim().max(500).optional(),
    }),
    output: z.record(z.string(), z.unknown()),
    expose: { http: { method: 'PUT', path: '/api/v1/vong-doi/:type' }, mcp: false, ai: 'deny' },
    evidence: { objectType: 'policy', objectId: (input) => maVongDoi(input.type, input.branchCode) },
    handler: async (ctx, input) => {
      const trx = ctx.data.tx;
      const loi = await kiemKhau(trx, ctx.tenant.id, input.type, input.khau, input.branchCode);
      if (loi.length) throw Errors.validation(loi.join('; '));
      const loai = loaiVongDoi(input.type)!;
      const params: ApprovalLifecycleParams = {
        steps: input.khau.map((k) => ({ key: k.key, label: k.label, permission: k.permission, enabled: k.enabled, ...(k.minAmount ? { minAmount: k.minAmount } : {}), ...(k.branchCodes?.length ? { branchCodes: k.branchCodes } : {}) })),
        ...(input.finalLabel && input.finalLabel !== loai.cuoi.label ? { finalLabel: input.finalLabel } : {}),
      };
      return publishPolicy(trx, { tenantId: ctx.tenant.id, actor: ctx.legacyAuth.actor }, {
        key: maVongDoi(input.type, input.branchCode), ruleContract: approvalLifecycle.id, params,
        effectiveFrom: input.effectiveFrom ?? settingsToday(), reason: input.reason, ...(input.branchCode ? { scope: { branchCodes: [input.branchCode] } } : {}),
      });
    },
  }),
];
