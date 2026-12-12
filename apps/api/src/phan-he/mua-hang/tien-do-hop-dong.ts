// @bizcity-layer D modules/mua-hang
// [2026-12-11 02:00 PM Nguyễn Văn Thủy] HDKH — TIẾN ĐỘ HỢP ĐỒNG THEO KẾ HOẠCH (MH35 › Tiến độ): mỗi hợp đồng mua có giá trị + hiệu lực giao năm chọn →
// kế hoạch năm (theo kỳ tháng / quý của hợp đồng), kế hoạch đến nay, thực hiện (phiếu nhập + đổi − trả, chưa thuế, đã duyệt), đánh giá Chậm / Đúng / Vượt;
// tách theo đơn vị theo tỷ lệ phân bổ ở đăng ký áp dụng (đóng góp)
import { sql } from 'kysely';
import { danhGiaTienDo, keHoachDenNgay, keHoachHopDong, type DanhGiaTienDo, type KieuKeHoach } from '@bizcity/mua-hang-domain';
import { roundMoney } from '@ketoan/contracts';
import type { Db } from '../../db/client.js';
import type { Ctx } from './analysis.js';
import type { StoredDoc } from './store.js';
import { purchaseContractTypes } from './hop-dong.js';

export interface TienDoKy { ky: string; nhan: string; keHoach: number; thucHien: number; suaTay: boolean; daQua: boolean }
export interface TienDoDonVi { branchCode: string; dangKy: boolean; phanBo: number | null; tyLe: number | null; keHoachNam: number | null; keHoachDen: number | null; thucHien: number; pct: number | null; muc: DanhGiaTienDo }
export interface TienDoHopDong {
  code: string; name: string; partnerCode: string; startDate: string; endDate: string; status: string; value: number; planMode: KieuKeHoach;
  keHoachNam: number; keHoachDen: number; thucHien: number; thucHienLuyKe: number; pct: number | null; muc: DanhGiaTienDo; conLai: number;
  ky: TienDoKy[]; donVi: TienDoDonVi[];
}

const giaTriDoc = (d: StoredDoc) => (d.kind === 'return' ? -1 : 1) * d.totals.beforeTax;
const laThucHien = (d: StoredDoc) => d.status === 'approved' && (d.kind === 'receipt' || d.kind === 'exchange' || d.kind === 'return');

export async function contractProgress(trx: Db, tenantId: string, ctx: Ctx, f: { nam: number; asOf: string; partnerCode?: string; contractCode?: string; branchCodes?: string[] }): Promise<TienDoHopDong[]> {
  const dauNam = `${f.nam}-01-01`, cuoiNam = `${f.nam}-12-31`;
  const den = f.asOf < dauNam ? dauNam : f.asOf > cuoiNam ? cuoiNam : f.asOf;
  const hds = (await trx.selectFrom('dimensions').select(['code', 'name', 'extra']).where('tenant_id', '=', tenantId).where('kind', '=', 'contract')
    .where(sql<boolean>`extra->>'type' = ANY(${(await purchaseContractTypes(trx, tenantId)).all}::text[])`).execute())
    .map((c) => ({ code: c.code, name: c.name, x: (c.extra ?? {}) as Record<string, unknown> }))
    .filter((c) => {
      const v = Number(c.x.value ?? 0), tu = String(c.x.startDate ?? '').slice(0, 10), het = String(c.x.endDate ?? '').slice(0, 10);
      return v > 0 && tu && het && tu <= cuoiNam && het >= dauNam && c.x.status !== 'draft' && c.x.status !== 'cancelled'
        && (!f.partnerCode || c.x.partnerCode === f.partnerCode) && (!f.contractCode || c.code === f.contractCode);
    });
  if (!hds.length) return [];
  const dks = await trx.selectFrom('contract_applications').select(['contract_code', 'branch_code', 'allocated_value']).where('tenant_id', '=', tenantId)
    .where('contract_code', 'in', hds.map((c) => c.code)).where('status', '<>', 'cancelled').execute();
  const cnOf = (d: StoredDoc) => d.workBranchCode ?? d.branchCode;
  const out: TienDoHopDong[] = [];
  for (const c of hds) {
    const value = Number(c.x.value), tu = String(c.x.startDate).slice(0, 10), het = String(c.x.endDate).slice(0, 10);
    const mode: KieuKeHoach = c.x.planMode === 'quarter' ? 'quarter' : c.x.planMode === 'month' ? 'month' : '';
    const kh = keHoachHopDong(value, tu, het, mode || 'month', mode ? ((c.x.planValues ?? {}) as Record<string, number>) : {});
    const khNam = kh.filter((k) => k.den >= dauNam && k.tu <= cuoiNam);
    const docs = ctx.docs.filter((d) => d.contractCode === c.code && laThucHien(d) && (!f.branchCodes?.length || f.branchCodes.includes(cnOf(d))));
    const tong = (ds: StoredDoc[]) => roundMoney(ds.reduce((s, d) => s + giaTriDoc(d), 0));
    const trongNam = docs.filter((d) => d.docDate >= dauNam && d.docDate <= den);
    const keHoachNam = roundMoney(khNam.reduce((s, k) => s + k.keHoach, 0));
    // kế hoạch đến nay của năm = lũy kế đến ngày − lũy kế đến hết năm trước (kỳ quý vắt năm không có: kỳ luôn nằm trong một năm dương lịch)
    const keHoachDen = roundMoney(keHoachDenNgay(kh, den) - keHoachDenNgay(kh, `${f.nam - 1}-12-31`));
    const thucHien = tong(trongNam);
    const dg = danhGiaTienDo(keHoachDen, thucHien);
    const ky: TienDoKy[] = khNam.map((k) => ({ ky: k.ky, nhan: k.nhan, keHoach: k.keHoach, suaTay: k.suaTay, daQua: k.den <= den,
      thucHien: tong(docs.filter((d) => d.docDate >= k.tu && d.docDate <= k.den && d.docDate <= den)) }));
    const dkCua = dks.filter((r) => r.contract_code === c.code);
    const cns = [...new Set([...dkCua.map((r) => r.branch_code), ...trongNam.map(cnOf)])].filter((b) => !f.branchCodes?.length || f.branchCodes.includes(b)).sort();
    const donVi: TienDoDonVi[] = cns.map((b) => {
      const r = dkCua.find((y) => y.branch_code === b);
      const phanBo = r?.allocated_value === null || r?.allocated_value === undefined ? null : Number(r.allocated_value);
      const tyLe = phanBo !== null ? phanBo / value : null;
      const th = tong(trongNam.filter((d) => cnOf(d) === b));
      const khD = tyLe !== null ? roundMoney(keHoachDen * tyLe) : null;
      const x = khD !== null ? danhGiaTienDo(khD, th) : { pct: null, muc: 'chua-den' as const };
      return { branchCode: b, dangKy: Boolean(r), phanBo, tyLe: tyLe === null ? null : Math.round(tyLe * 1000) / 10, keHoachNam: tyLe !== null ? roundMoney(keHoachNam * tyLe) : null, keHoachDen: khD, thucHien: th, pct: x.pct, muc: x.muc };
    });
    const luyKe = tong(docs.filter((d) => d.docDate <= den));
    out.push({ code: c.code, name: c.name, partnerCode: String(c.x.partnerCode ?? ''), startDate: tu, endDate: het, status: String(c.x.status ?? 'active'), value, planMode: mode,
      keHoachNam, keHoachDen, thucHien, thucHienLuyKe: luyKe, pct: dg.pct, muc: dg.muc, conLai: roundMoney(value - luyKe), ky, donVi });
  }
  return out.sort((a, b) => (a.muc === 'cham' ? 0 : 1) - (b.muc === 'cham' ? 0 : 1) || a.code.localeCompare(b.code));
}
