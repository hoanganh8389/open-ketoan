// [2026-12-15 12:35 AM Võ Hoàng] PHASE-047 — S047-22: ca tự kiểm SC-UI-5 — ba vi phạm: chữ JSX thẳng, so bằng chữ hiển thị, định dạng riêng (đóng góp)
export function MauI18nLoi({ st, n }: { st: string; n: number }) {
  const ok = st === 'Đã ghi sổ';
  return <div title={n.toLocaleString('vi-VN')}>Chứng từ mẫu chưa dịch {ok ? 1 : 0}</div>;
}
