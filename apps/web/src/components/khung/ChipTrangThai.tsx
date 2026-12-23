// [2026-12-03 12:05 AM kiennt] NT-MH-040 — ô lọc trạng thái chung (người dùng: "nếu là trạng thái thì nên để input chứ đừng chia thành nhiều tab"):
//   một ô chip "Trạng thái: Tất cả (12) ▾" mở danh sách giá trị kèm số đếm; tách từ ô Trạng thái của danh sách hợp đồng để mọi màn dùng chung (đóng góp)
/**
 * `ChipTrangThai` — ô lọc theo trạng thái / tình trạng / tuổi nợ… đặt bên trái `ThanhDanhSach` (`trai`).
 *   Hàng thẻ (`TheDanhSach`) chỉ dùng cho KIỂU XEM / LOẠI CHỨNG TỪ (bảng khác nhau); lọc trạng thái luôn dùng ô này.
 *   <ChipTrangThai nhan="Tình trạng" chon={tt} onChon={setTt} ds={[{ key: '', ten: 'Tất cả', so: 12 }, { key: 'lech', ten: 'Lệch', so: 2, title: '…', canhBao: true }]} />
 */
import { Layers } from 'lucide-react';
import { ChipLoc } from '@/components/ChipLoc';
import '@/components/cay-don-vi.css';
import './khung.css';
import { num } from '@/lib/format';
import { useT } from '@bizcity/web-shell/i18n';
import { currentStatus, statusText, type StatusItem } from '@bizcity/web-shell/list-actions';

export interface MucTrangThai<K extends string> { key: K; ten: string; so?: number; title?: string; /** Chữ cam (cần chú ý). */ canhBao?: boolean }

// [2026-12-23 10:03 AM Võ Hoàng] S047-46 — Đợt 2: mục đang chọn và chữ "tên (số)" theo mô hình StatusChip của lõi 0.9.11 (currentStatus / statusText); vỏ giữ ô chip MH11 (ChipLoc) (đóng góp)
const muc = <K extends string>(m: MucTrangThai<K>): StatusItem<K> => ({ key: m.key, label: m.ten, count: m.so, warn: m.canhBao, title: m.title });
const chu = <K extends string>(m: MucTrangThai<K>) => statusText(muc(m), num);

// [2026-12-14 05:29 PM Võ Hoàng] PHASE-047 S047-14 — a11y: mục đang chọn trong danh sách báo aria-pressed (trước chỉ phân biệt bằng màu lớp `on`) (đóng góp)
// [2026-12-22 11:39 AM Võ Hoàng] S047-46 — nhãn mặc định qua t() (ketoan:status), không viết cứng (đóng góp)
export function ChipTrangThai<K extends string>({ nhan, ds, chon, onChon, rong = 280, title }: {
  nhan?: string; ds: MucTrangThai<K>[]; chon: K; onChon: (k: K) => void; rong?: number; title?: string;
}) {
  const { t } = useT();
  const k = currentStatus(ds.map(muc), chon)?.key;
  const cur = ds.find((m) => m.key === k);
  if (!cur) return null;
  return (
    <span className="ct-chi-nhanh">
      <ChipLoc icon={<Layers size={14} />} nhan={nhan ?? t('ketoan:status')} giaTri={chu(cur)} rong={rong} title={title ?? cur.title}>
        {(dong) => (
          <div className="tlc-ds">
            {ds.map((m) => (
              <button key={m.key} type="button" aria-pressed={chon === m.key} title={m.title} className={`dv-cay-dong ${chon === m.key ? 'on' : ''}${m.canhBao ? ' ct-canh-bao' : ''}`} onClick={() => { onChon(m.key); dong(); }}>
                {chu(m)}
              </button>
            ))}
          </div>
        )}
      </ChipLoc>
    </span>
  );
}
