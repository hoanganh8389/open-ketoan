/** Phân quyền (HT12): ba thẻ như mẫu tham khảo — Danh sách tài khoản, Phân quyền (nhóm quyền), Nhật ký. API Core /api/v1/roles, /api/v1/users/:id/roles (ADR-0027). */
// [2026-12-21 11:30 PM Nguyễn Văn Thủy] HT12-CHUAN — đổi tên / thứ tự thẻ theo ảnh 01–04, thêm thẻ Nhật ký thay đổi quyền (đóng góp)
// [2026-12-22 02:30 PM Nguyễn Văn Thủy] HT12-CHUAN — làm gọn: bỏ thẻ So sánh quyền, mở mặc định Danh sách tài khoản (đóng góp)
// [2026-12-22 08:20 PM Nguyễn Văn Thủy] HT12-CHUAN — ba thẻ dạng nút rõ, thẻ đang mở tô màu (đóng góp)
import { useState } from 'react';
import { PageHeader } from '@ketoan/ui-kit';
import { RolesTab } from './RolesTab';
import { UsersTab } from './UsersTab';
import { NhatKyTab } from './NhatKyTab';
import { DanhMucQuyenTab } from './DanhMucQuyenTab';
import { TrinhDuyetTab } from './TrinhDuyetTab'; // [2026-12-26 10:55 AM Nguyễn Văn Thủy] HT12-CHUAN — thẻ Trình duyệt chứng từ (đóng góp) // [2026-12-22 11:00 PM Nguyễn Văn Thủy] KHUNG-ERP — thẻ Danh mục quyền (đóng góp)

type Tab = 'nguoi-dung' | 'vai-tro' | 'trinh-duyet' | 'danh-muc-quyen' | 'nhat-ky';
const TABS: { key: Tab; label: string }[] = [
  { key: 'nguoi-dung', label: 'Danh sách tài khoản' },
  { key: 'vai-tro', label: 'Danh sách vai trò' },
  { key: 'trinh-duyet', label: 'Trình duyệt chứng từ' },
  { key: 'danh-muc-quyen', label: 'Danh mục quyền' },
  { key: 'nhat-ky', label: 'Nhật ký' },
];

/** Mở thẳng một thẻ / một người từ màn khác (HT01 → `?tab=nguoi-dung&user=<id>`) — đọc địa chỉ trình duyệt, không cần thư viện định tuyến. */
const urlParam = (k: string): string | null => (typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get(k));

export function PhanQuyenPage() {
  const [tab, setTab] = useState<Tab>(() => (TABS.some((t) => t.key === urlParam('tab')) ? (urlParam('tab') as Tab) : 'nguoi-dung'));
  return (
    <div>
      <PageHeader title="Quản lý tài khoản và phân quyền" code="HT12" />
      {/* Ba thẻ dạng nút rõ (thẻ đang mở tô màu) — người dùng nhìn là thấy có ba việc. */}
      <div style={{ display: 'flex', gap: 8, margin: '4px 0 12px' }}>
        {TABS.map((t) => (
          <button key={t.key} type="button" className={`btn${tab === t.key ? ' btn-primary' : ''}`} style={{ fontSize: 14.5, fontWeight: 600, padding: '7px 18px' }} onClick={() => setTab(t.key)}>{t.label}</button>
        ))}
      </div>
      {tab === 'vai-tro' ? <RolesTab /> : tab === 'trinh-duyet' ? <TrinhDuyetTab /> : tab === 'danh-muc-quyen' ? <DanhMucQuyenTab /> : tab === 'nhat-ky' ? <NhatKyTab /> : <UsersTab initialUserId={urlParam('user')} />}
    </div>
  );
}
