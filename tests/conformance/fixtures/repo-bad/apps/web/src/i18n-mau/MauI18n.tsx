// [2026-12-15 12:35 AM Võ Hoàng] PHASE-047 — S047-22: ca tự kiểm SC-UI-5 (đóng góp)
export function MauI18n({ st }: { st: string }) {
  // i18n: miễn — mã kỹ thuật in cho dev, không dành cho người dùng
  const ma = 'MAU-KY-THUAT';
  return <code>{ma}{st}</code>;
}
