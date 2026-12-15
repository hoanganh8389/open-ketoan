// [2026-12-14 12:02 PM Võ Hoàng] PHASE-047 — S047-13: vi phạm mẫu SC-UI-4 / R-VF-3 — ghi chú ngoại lệ không có lý do thì không được nhận (đóng góp)
export function NgoaiLeRong() {
  return (
    <div>
      {/* vf-ngoai-le: */}
      <table className="grid"><tbody><tr><td>x</td></tr></tbody></table>
    </div>
  );
}
