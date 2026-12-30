// [2026-12-26 10:55 AM Nguyễn Văn Thủy] HT12-CHUAN — thẻ Trình duyệt chứng từ (QT.KS.02): loại chứng từ đi qua những khâu nào trước khi ghi sổ, mỗi khâu cần quyền gì,
//   vai trò nào đang có quyền đó. Ai bấm được khâu = ai có quyền của khâu (từ vai trò nền hay biến thể đều được) (đóng góp)
// [2026-12-30 12:40 PM Nguyễn Văn Thủy] VONG-DOI — khâu duyệt của mọi loại đăng ký vòng đời (Mua hàng trước) đặt ở bảng Vòng đời chứng từ: tên khâu, mã quyền, bật,
//   ngưỡng tiền, chi nhánh, khâu tự thêm, Nhập / Xuất Excel — thay mục "Mua hàng — khâu kiểm thêm"; bảng dưới giữ cấp duyệt theo số tiền của các loại duyệt nhiều cấp (đóng góp)
/**
 * Trình duyệt chứng từ (HT12):
 *   Vòng đời chứng từ   GET/PUT /api/v1/vong-doi — danh sách khâu từng loại (VongDoiTab)
 *   Cấp duyệt theo tiền GET /api/v1/trinh-duyet + POST /api/v1/policies — loại duyệt nhiều cấp (TrinhDuyetChung)
 * Vai trò có quyền: ma trận /api/v1/roles/matrix.
 */
import { ErrorBox, Loading, errorText, useApi, useQuery } from '@ketoan/ui-kit';
import type { MatrixData } from '../lib/matrix';
import { TrinhDuyetChung } from './TrinhDuyetChung';
import { VongDoiTab } from './VongDoiTab';

export function TrinhDuyetTab() {
  const api = useApi();
  const matrix = useQuery({ queryKey: ['phan-quyen', 'matrix'], queryFn: () => api.get<MatrixData>('/api/v1/roles/matrix') });
  if (matrix.isLoading) return <Loading />;
  if (matrix.error) return <ErrorBox error={errorText(matrix.error)} />;
  return (
    <div>
      <VongDoiTab matrix={matrix.data} />
      <TrinhDuyetChung matrix={matrix.data} />
    </div>
  );
}
