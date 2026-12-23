// [2026-12-23 08:00 AM Nguyễn Văn Thủy] BL-25 — Sơ đồ ERP: phần tính thuần (đếm chứng từ theo ô, đường đi mũi tên) tách khỏi màn (đóng góp)
import { FLOWS, STEPS } from './luong-erp';

export interface Flow { from: string; to: string; branches: string[] | null; nodes: { docType: string; status: string; count: number }[]; edges: { from: string; to: string; role: string; count: number }[] }
export interface Line { key: string; from: string; to: string; d: string; mx: number; my: number }

/** Loại chứng từ → ô; ô → làn. */
export const STEP_OF_TYPE = new Map(STEPS.flatMap((s) => (s.types ?? []).map((t) => [t, s.id] as const)));
export const LANE_OF = new Map(STEPS.map((s) => [s.id, s.lane]));
export const STEP_BY_ID = new Map(STEPS.map((s) => [s.id, s]));

/** Cạnh thực tế giữa hai ô khác nhau (bỏ loại chứng từ không thuộc ô nào). */
function canhO(data: Flow | undefined): { a: string; b: string; count: number }[] {
  return (data?.edges ?? []).flatMap((e) => {
    const a = STEP_OF_TYPE.get(e.from); const b = STEP_OF_TYPE.get(e.to);
    return a && b && a !== b ? [{ a, b, count: e.count }] : [];
  });
}

/** Số chứng từ theo ô × trạng thái; cạnh thực tế gộp theo cặp ô. */
export function demTheoBuoc(data: Flow | undefined) {
  const perStep = new Map<string, Record<string, number>>();
  for (const n of data?.nodes ?? []) {
    const id = STEP_OF_TYPE.get(n.docType);
    if (!id) continue;
    const r = perStep.get(id) ?? {};
    r[n.status] = (r[n.status] ?? 0) + n.count;
    perStep.set(id, r);
  }
  const stepEdges = new Map<string, number>();
  for (const { a, b, count } of canhO(data)) stepEdges.set(`${a}>${b}`, (stepEdges.get(`${a}>${b}`) ?? 0) + count);
  return { perStep, stepEdges };
}

/** Luồng thực tế vào / ra của một ô (kể cả luồng chưa vẽ trên sơ đồ), nhiều trước. */
export function luongVaoRa(data: Flow | undefined, id: string, dir: 'in' | 'out'): [string, number][] {
  const m = new Map<string, number>();
  for (const { a, b, count } of canhO(data)) {
    const other = dir === 'in' ? (b === id ? a : null) : (a === id ? b : null);
    if (other) m.set(other, (m.get(other) ?? 0) + count);
  }
  return [...m].sort((x, y) => y[1] - x[1]);
}

interface Hop { o: DOMRect; a: DOMRect; b: DOMRect; laneA: DOMRect; sameLane: boolean; i: number }

/** Đường đi không cắt qua ô: rời ô nguồn ở cạnh phải, đi theo ranh giới giữa hai làn, xuống / lên trong lề trái của cột đích rồi vào ô đích. */
export function duongDi({ o, a, b, laneA, sameLane, i }: Hop): { d: string; mx: number; my: number } {
  const X = (v: number) => v - o.left; const Y = (v: number) => v - o.top;
  const ay = Y(a.top + a.height / 2); const by = Y(b.top + b.height / 2);
  const inB = X(b.left) - 10; const outA = X(a.right) + 8; const end = X(b.left) - 2;
  if (sameLane && b.left >= a.right - 4) {
    const d = Math.abs(ay - by) < 2 ? `M${X(a.right)},${ay} H${end}` : `M${X(a.right)},${ay} H${inB} V${by} H${end}`;
    return { d, mx: (X(a.right) + inB) / 2, my: ay };
  }
  if (sameLane) {
    const x = X(a.left) - 8;
    return { d: `M${X(a.left)},${ay} H${x} V${by} H${end}`, mx: x, my: (ay + by) / 2 };
  }
  const down = b.top > a.top;
  const yb = Y(down ? laneA.bottom : laneA.top) + (down ? -1 : 1) * (3 + (i % 3) * 4);
  const xa = Math.abs(inB - outA) > 30;
  return { d: `M${X(a.right)},${ay} H${outA} V${yb} H${inB} V${by} H${end}`, mx: xa ? (outA + inB) / 2 : inB, my: xa ? yb : (yb + by) / 2 };
}

/** Mỗi luồng vẽ: có đếm được chứng từ không (cả hai đầu đều có loại chứng từ) và chữ gợi ý. */
export const FLOW_INFO = new Map<string, { measured: boolean; title: string }>(FLOWS.map((f) => {
  const a = STEP_BY_ID.get(f.from); const b = STEP_BY_ID.get(f.to);
  return [`${f.from}>${f.to}`, { measured: Boolean(a?.types?.length && b?.types?.length), title: `${a?.label ?? f.from} → ${b?.label ?? f.to}: ${f.label}` }];
}));
