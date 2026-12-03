// [2026-12-03 06:30 PM Nguyễn Văn Thủy] HD — SỬA NHANH TỪ BÁO LỖI: lỗi do cấu hình danh mục (vd "tài khoản 11210016 bắt buộc phải chọn nguồn vốn")
// thì ngay dưới câu báo có nút mở đúng chỗ cấu hình đó để sửa — không bắt người dùng tự đi tìm màn. Dùng chung: ErrorBox, dòng lỗi của hộp chứng từ.
// Thêm loại lỗi mới: thêm một mục vào CACH_SUA (mẫu nhận câu báo + nhãn nút + hộp mở ra) (đóng góp)
import { createPortal } from 'react-dom';
import { lazy, Suspense, useState, type ComponentType } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Settings2 } from 'lucide-react';

const SuaTaiKhoan = lazy(() => import('@/features/catalog/AccountsPage').then((m) => ({ default: m.SuaTaiKhoanTheoSo })));

interface CachSua {
  /** Mẫu nhận câu báo; nhóm 1 = mã đối tượng cần sửa. Có cờ g để bắt mọi lần xuất hiện. */
  mau: RegExp;
  nhan: (ma: string) => string;
  goiY: string;
  Hop: ComponentType<{ code: string; onClose: () => void }>;
  /** Khoá đệm cần làm mới sau khi sửa (màn đang mở đọc lại cấu hình mới). */
  lamMoi: string[];
}

const CACH_SUA: CachSua[] = [
  {
    mau: /tài khoản (\w+) (?:bắt buộc phải chọn|phải chọn ít nhất một trong)/gi,
    nhan: (ma) => `Sửa cấu hình tài khoản ${ma}`,
    goiY: 'Mở Hệ thống tài khoản ngay tại đây: bỏ tích mục không dùng, hoặc đổi mức thành "Ít nhất một trong nhóm" / "Không bắt buộc". Ghi xong, phiếu đang mở dùng cấu hình mới',
    Hop: SuaTaiKhoan,
    lamMoi: ['accounts'],
  },
];

/** Các cách sửa nhận ra trong câu báo (không trùng mã). */
export function timCachSua(text: string | null | undefined): { cach: CachSua; ma: string }[] {
  if (!text) return [];
  const ra: { cach: CachSua; ma: string }[] = [];
  for (const cach of CACH_SUA) {
    for (const m of text.matchAll(cach.mau)) {
      const ma = m[1]!;
      if (!ra.some((x) => x.cach === cach && x.ma === ma)) ra.push({ cach, ma });
    }
  }
  return ra;
}

/** Nút "Sửa cấu hình …" cho câu báo lỗi; không nhận ra lỗi cấu hình nào thì không hiện gì. */
export function SuaNhanhLoi({ text }: { text: string | null | undefined }) {
  const qc = useQueryClient();
  const [mo, setMo] = useState<{ cach: CachSua; ma: string } | null>(null);
  const ds = timCachSua(text);
  if (!ds.length) return null;
  return (
    <span className="sua-nhanh-loi">
      {ds.map((x) => (
        <button key={`${x.cach.nhan('')}|${x.ma}`} type="button" className="btn btn-xs" title={x.cach.goiY} onClick={() => setMo(x)}>
          <Settings2 size={12} /> {x.cach.nhan(x.ma)}
        </button>
      ))}
      {/* hộp sửa đưa ra body: không kế thừa chữ đỏ / cỡ chữ của khung báo lỗi */}
      {mo && createPortal(<Suspense fallback={null}><mo.cach.Hop code={mo.ma} onClose={() => { for (const k of mo.cach.lamMoi) void qc.invalidateQueries({ queryKey: [k] }); setMo(null); }} /></Suspense>, document.body)}
    </span>
  );
}
