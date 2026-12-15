// [2026-12-13 Nguyễn Văn Thủy] UXMH — ô "Không có dữ liệu" có hình hộp rỗng, dùng chung cho bảng trống (đóng góp)
export function HinhTrong({ size = 72 }: { size?: number }) {
  return (
    <svg width={size} height={size * 0.75} viewBox="0 0 96 72" fill="none" aria-hidden>
      <ellipse cx="48" cy="64" rx="38" ry="6" fill="currentColor" opacity="0.08" />
      <path d="M18 30 L30 14 H66 L78 30 V56 a4 4 0 0 1 -4 4 H22 a4 4 0 0 1 -4 -4 Z" fill="#fff" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" />
      <path d="M18 30 H36 a4 4 0 0 1 4 4 v2 a4 4 0 0 0 4 4 h8 a4 4 0 0 0 4 -4 v-2 a4 4 0 0 1 4 -4 H78" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" fill="currentColor" fillOpacity="0.05" />
    </svg>
  );
}

/** Ô bảng trống: hình hộp + chữ. Dùng trong <td colSpan> hoặc khối riêng. */
export function KhongDuLieu({ chu = 'Không có dữ liệu', size }: { chu?: string; size?: number }) {
  return <div className="uxc-trong"><HinhTrong size={size} /><span>{chu}</span></div>;
}
