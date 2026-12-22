// [2026-12-22 Nguyễn Văn Thủy] KHUNG-ERP — trang phân hệ: bảng chức năng theo loại (Chứng từ · Danh mục · Báo cáo · Thiết lập) dựng từ src/screens, kèm số việc chờ (đóng góp)
/**
 * CHỨC NĂNG CỦA PHÂN HỆ — mọi màn người dùng mở được trong nhóm, xếp theo LOẠI màn (kind ở src/screens), mỗi màn kèm mã
 * và số việc đang chờ (GET /api/v1/workspace theo chi nhánh đang làm). Thêm màn / báo cáo: khai vào src/screens, tự hiện ở đây.
 */
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useWorkBranch } from '@/lib/workBranch';
import type { GonGroup } from '../../layout/menu-gon';
import { SCREENS, type ScreenKind } from '@/screens';

const COT: { ten: string; loai: ScreenKind[] }[] = [
  { ten: 'Chứng từ', loai: ['document'] },
  { ten: 'Danh mục', loai: ['catalog'] },
  { ten: 'Báo cáo', loai: ['report', 'chart'] },
  { ten: 'Thiết lập, tiện ích', loai: ['setting', 'utility'] },
];
interface Task { count: number; level: 'error' | 'warning' | 'info'; openAt: string; label: string }
const bare = (p: string) => p.split('?')[0]!;

export function ChucNangPhanHe({ g }: { g: GonGroup }) {
  const cn = useWorkBranch();
  const kg = useQuery({ queryKey: ['workspace', cn], queryFn: () => api.get<{ tasks: Task[] }>('/api/v1/workspace', cn ? { branch: cn } : {}), staleTime: 60_000, retry: false });
  const cot = useMemo(() => {
    const loaiCua = new Map(SCREENS.map((s) => [s.path, s.kind]));
    const items = [...new Map([...g.sections, ...g.reports].flatMap((s) => s.items).map((m) => [m.path!, m])).values()];
    return COT.map((c) => ({ ...c, items: items.filter((m) => c.loai.includes(loaiCua.get(bare(m.path!)) ?? 'document')) })).filter((c) => c.items.length);
  }, [g]);
  const viecCua = (path: string) => (kg.data?.tasks ?? []).filter((v) => bare(v.openAt) === bare(path));
  return (
    <div className="cnph">
      {cot.map((c) => (
        <section key={c.ten} className="card cnph-cot">
          <header style={{ borderColor: g.color }}>{c.ten} <span className="muted">{c.items.length}</span></header>
          {c.items.map((m) => {
            const v = viecCua(m.path!);
            const n = v.reduce((t, x) => t + x.count, 0);
            const muc = v.some((x) => x.level === 'error') ? 'loi' : v.some((x) => x.level === 'warning') ? 'canh-bao' : 'thong-tin';
            return (
              <Link key={m.key} to={m.path!} className="cnph-dong" title={v.map((x) => `${x.label}: ${x.count}`).join('\n') || m.label}>
                <small>{m.code ?? ''}</small><span>{m.label}</span>{n > 0 && <b className={`cnph-dem ${muc}`}>{n}</b>}
              </Link>
            );
          })}
        </section>
      ))}
    </div>
  );
}
