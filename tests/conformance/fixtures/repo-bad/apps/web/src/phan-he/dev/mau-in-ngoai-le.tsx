// [2026-12-14 11:50 AM Võ Hoàng] PHASE-047 — S047-8: ca đúng SC-UI-4 / R-VF-3 — bảng có ghi ngoại lệ ngay dòng trên thì không bị bắt (đóng góp)
export function MauIn() {
  return (
    <div>
      {/* vf-ngoai-le: mẫu in theo mẫu nhà nước, bố cục cố định */}
      <table className="mau-in"><tbody><tr><td>Ký tên</td></tr></tbody></table>
      <table className="mau-in"><tbody><tr><td>Đóng dấu</td></tr></tbody></table>{/* vf-ngoai-le: cùng mẫu in */}
    </div>
  );
}
