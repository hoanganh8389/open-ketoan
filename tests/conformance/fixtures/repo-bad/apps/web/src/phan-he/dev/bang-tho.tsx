// [2026-12-14 11:50 AM Võ Hoàng] PHASE-047 — S047-8: vi phạm mẫu SC-UI-4 / R-VF-2 — bảng thô thay vì DataGrid (đóng góp)
export function BangTho({ rows }: { rows: { code: string }[] }) {
  return <table className="grid"><tbody>{rows.map((r) => <tr key={r.code}><td>{r.code}</td></tr>)}</tbody></table>;
}
