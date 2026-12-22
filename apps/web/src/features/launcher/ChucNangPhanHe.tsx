// [2026-12-22 Nguyễn Văn Thủy] KHUNG-ERP — trang phân hệ: bảng chức năng theo loại (Chứng từ · Danh mục · Báo cáo · Thiết lập) dựng từ Sổ chức năng, kèm số việc chờ (đóng góp)
/**
 * CHỨC NĂNG CỦA PHÂN HỆ — mọi màn người dùng mở được trong nhóm, xếp theo LOẠI khai ở sổ (không theo mục menu), mỗi màn kèm mã
 * và số việc đang chờ (luật việc của sổ, GET /api/v1/khong-gian theo chi nhánh đang làm). Thêm màn / báo cáo: khai vào sổ, tự hiện ở đây.
 */
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useWorkBranch } from '@/lib/workBranch';
import type { GonGroup } from '../../layout/menu-gon';
import type { BoCuc, LoaiCN } from '../../layout/so-chuc-nang';

const COT: { ten: string; loai: LoaiCN[] }[] = [
  { ten: 'Chứng từ', loai: ['chung-tu'] },
  { ten: 'Danh mục', loai: ['danh-muc'] },
  { ten: 'Báo cáo', loai: ['bao-cao', 'bieu-do'] },
  { ten: 'Thiết lập, tiện ích', loai: ['thiet-lap', 'tien-ich'] },
];
interface Viec { so: number; muc: 'loi' | 'canh-bao' | 'thong-tin'; moTai: string; ten: string }
const bare = (p: string) => p.split('?')[0]!;

export function ChucNangPhanHe({ g, so }: { g: GonGroup; so: BoCuc }) {
  const cn = useWorkBranch();
  const kg = useQuery({ queryKey: ['khong-gian', cn], queryFn: () => api.get<{ viec: Viec[] }>('/api/v1/khong-gian', cn ? { cn } : {}), staleTime: 60_000, retry: false });
  const cot = useMemo(() => {
    const loaiCua = new Map(so.chucNang.map((c) => [c.duongDan, c.loai]));
    const items = [...new Map([...g.sections, ...g.reports].flatMap((s) => s.items).map((m) => [m.path!, m])).values()];
    return COT.map((c) => ({ ...c, items: items.filter((m) => c.loai.includes(loaiCua.get(bare(m.path!)) ?? 'chung-tu')) })).filter((c) => c.items.length);
  }, [g, so]);
  const viecCua = (path: string) => (kg.data?.viec ?? []).filter((v) => bare(v.moTai) === bare(path));
  return (
    <div className="cnph">
      {cot.map((c) => (
        <section key={c.ten} className="card cnph-cot">
          <header style={{ borderColor: g.color }}>{c.ten} <span className="muted">{c.items.length}</span></header>
          {c.items.map((m) => {
            const v = viecCua(m.path!);
            const n = v.reduce((t, x) => t + x.so, 0);
            const muc = v.some((x) => x.muc === 'loi') ? 'loi' : v.some((x) => x.muc === 'canh-bao') ? 'canh-bao' : 'thong-tin';
            return (
              <Link key={m.key} to={m.path!} className="cnph-dong" title={v.map((x) => `${x.ten}: ${x.so}`).join('\n') || m.label}>
                <small>{m.code ?? ''}</small><span>{m.label}</span>{n > 0 && <b className={`cnph-dem ${muc}`}>{n}</b>}
              </Link>
            );
          })}
        </section>
      ))}
    </div>
  );
}
