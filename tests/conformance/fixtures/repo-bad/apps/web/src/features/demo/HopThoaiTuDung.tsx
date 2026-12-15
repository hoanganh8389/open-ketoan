// [2026-12-14 11:50 AM Võ Hoàng] PHASE-047 — S047-8: vi phạm mẫu SC-UI-4 / R-VF-1 — màn tự dựng hộp thoại thay vì dùng Modal chung (đóng góp)
export function HopThoaiTuDung({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal wide" role="dialog">Nội dung</div>
    </div>
  );
}
