// [2026-12-22 11:10 AM Nguyễn Văn Thủy] HT12-CHUAN — P1-2: phân công một nhóm quyền theo cây đơn vị (ảnh 03): nút cha = theo vùng (gồm shop mới), lá = theo chi nhánh, loại trừ (đóng góp)
/**
 * Lõi thuần của màn Phân công theo cây. Dữ liệu lưu vẫn là dòng gán của lõi (user_role_assignments):
 *   - chọn NÚT CÓ CON  → một dòng scope org_unit (vùng: gồm mọi shop hiện có và shop mở sau trong nhánh);
 *   - chọn NÚT LÁ       → một dòng scope branch;
 *   - LOẠI TRỪ một nút đang được cha phủ → cha đổi thành chọn từng con còn lại (con có con giữ "gồm shop mới" ở cấp con).
 *     Bảng gán chưa có cột loại trừ nên cha mất "gồm shop mới" ở cấp đó — màn báo rõ.
 */
export interface DonVi { id: string; code: string; name: string; orgUnitCode: string | null; isActive: boolean }
export interface Nut { id: string; code: string; name: string; cha: string | null; con: string[]; cap: number }
export type CachChon = 'cay' | 'le';
export type BoChon = ReadonlyMap<string, CachChon>;

/** Dựng cây theo mã cha (orgUnitCode); nút mồ côi lên gốc. Thứ tự: gốc theo mã, con theo mã. */
export function dungCay(ds: readonly DonVi[]): { nut: Map<string, Nut>; goc: string[] } {
  const theoMa = new Map(ds.map((d) => [d.code, d]));
  const nut = new Map<string, Nut>();
  for (const d of ds) nut.set(d.id, { id: d.id, code: d.code, name: d.name, cha: d.orgUnitCode ? theoMa.get(d.orgUnitCode)?.id ?? null : null, con: [], cap: 0 });
  const goc: string[] = [];
  for (const n of [...nut.values()].sort((a, b) => a.code.localeCompare(b.code))) (n.cha && nut.has(n.cha) ? nut.get(n.cha)!.con : goc).push(n.id);
  const datCap = (id: string, cap: number) => { const n = nut.get(id)!; n.cap = cap; n.con.forEach((c) => datCap(c, cap + 1)); };
  goc.forEach((g) => datCap(g, 0));
  return { nut, goc };
}

/** Tổ tiên gần nhất đang chọn "cay" (phủ nút này), hoặc null. */
export function phuBoi(nut: ReadonlyMap<string, Nut>, chon: BoChon, id: string): string | null {
  for (let c = nut.get(id)?.cha ?? null; c; c = nut.get(c)?.cha ?? null) if (chon.get(c) === 'cay') return c;
  return null;
}

/** Trạng thái ô: chọn (trực tiếp hoặc được phủ) / một phần (có con cháu được chọn) / không. */
export function trangThaiNut(nut: ReadonlyMap<string, Nut>, chon: BoChon, id: string): 'chon' | 'mot-phan' | 'khong' {
  if (chon.has(id) || phuBoi(nut, chon, id)) return 'chon';
  const coChau = (x: string): boolean => nut.get(x)!.con.some((c) => chon.has(c) || coChau(c));
  return coChau(id) ? 'mot-phan' : 'khong';
}

const boChau = (nut: ReadonlyMap<string, Nut>, m: Map<string, CachChon>, id: string) => { for (const c of nut.get(id)!.con) { m.delete(c); boChau(nut, m, c); } };
const cachMacDinh = (n: Nut): CachChon => (n.con.length ? 'cay' : 'le');

/** Bấm ô một nút. Đang được cha phủ → loại trừ (tách cha). Đang chọn → bỏ. Chưa chọn → chọn (nút có con: gồm shop mới, bỏ chọn lẻ bên dưới). */
export function bam(nut: ReadonlyMap<string, Nut>, chon: BoChon, id: string): Map<string, CachChon> {
  const m = new Map(chon);
  const cha = phuBoi(nut, chon, id);
  if (cha) {
    // Tách từ cha xuống tới nút bị loại: mỗi cấp chọn các anh em còn lại.
    m.delete(cha);
    const duong: string[] = [];
    for (let x: string | null = id; x && x !== cha; x = nut.get(x)!.cha) duong.unshift(x);
    let cap = cha;
    for (const buoc of duong) {
      for (const c of nut.get(cap)!.con) if (c !== buoc) m.set(c, cachMacDinh(nut.get(c)!));
      cap = buoc;
    }
    return m;
  }
  if (m.has(id)) { m.delete(id); return m; }
  const n = nut.get(id)!;
  boChau(nut, m, id);
  m.set(id, cachMacDinh(n));
  return m;
}


/** Câu tóm tắt "Hà Nội (gồm shop mới), Shop 106". */
export function tomTat(nut: ReadonlyMap<string, Nut>, chon: BoChon): string {
  const ds = [...chon].map(([id, c]) => `${nut.get(id)?.name ?? id}${c === 'cay' ? ' (gồm shop mới)' : ''}`);
  return ds.length ? ds.join(', ') : 'Chưa chọn nơi nào';
}

export interface DongGan { id: string; scopeType: string; scopeId: string | null }
/** So dòng gán hiện có (của một nhóm quyền) với lựa chọn mới → dòng cần thu hồi, nơi cần gán thêm. Dòng "cả đơn vị" không đụng. */
export function keHoach(hienCo: readonly DongGan[], chon: BoChon): { thuHoi: string[]; gan: { type: 'org_unit' | 'branch'; id: string }[] } {
  const khoa = (t: string, id: string | null) => `${t}:${id}`;
  const muon = new Set([...chon].map(([id, c]) => khoa(c === 'cay' ? 'org_unit' : 'branch', id)));
  const co = new Set(hienCo.filter((d) => d.scopeType !== 'tenant').map((d) => khoa(d.scopeType, d.scopeId)));
  return {
    thuHoi: hienCo.filter((d) => d.scopeType !== 'tenant' && !muon.has(khoa(d.scopeType, d.scopeId))).map((d) => d.id),
    gan: [...chon].filter(([id, c]) => !co.has(khoa(c === 'cay' ? 'org_unit' : 'branch', id))).map(([id, c]) => ({ type: c === 'cay' ? 'org_unit' as const : 'branch' as const, id })),
  };
}

/** Lựa chọn ban đầu từ dòng gán hiện có (vùng → cay, chi nhánh → le). */
export const chonTuGan = (ds: readonly DongGan[]): Map<string, CachChon> =>
  new Map(ds.filter((d) => d.scopeId && (d.scopeType === 'org_unit' || d.scopeType === 'branch')).map((d) => [d.scopeId!, d.scopeType === 'org_unit' ? 'cay' : 'le']));
