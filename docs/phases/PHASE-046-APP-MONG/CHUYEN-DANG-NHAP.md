# PHASE-046 · Chuyển đăng nhập, đổi mật khẩu, đăng xuất, người dùng sang lõi open-silk
<!-- [2026-12-07 11:00 PM Johnny Chu - Chu Hoàng Anh] S046-9 — chủ: "lưu ý để ko bị duplicate với open-ketoan, quá trình làm nên move từ open-ketoan sang"; chủ chọn (b): ghi checklist ở đây, đội open-ketoan làm -->

Thuộc S046-9 (gói UI web qua lõi, [Q046-1](40-MASTER-CHECKLIST.md)). Người làm phía open-ketoan: đội open-ketoan. Phía lõi: lane I của open-silk.

## Vì sao

Lõi open-silk đã có màn đăng nhập mặc định (`@bizcity/web-shell`, open-silk #485, mockup u1 · u9 chủ duyệt 2026-12-07) và đang làm tiếp màn người dùng u2…u9. open-ketoan có bản riêng của các màn này. Giữ cả hai là hai nơi sửa cùng một lỗi. Cách làm (chủ 2026-12-07): lõi **lấy màn của open-ketoan làm điểm xuất phát**, đưa đủ tính năng lên lõi; open-ketoan **xoá bản riêng** và dùng màn lõi. Một lần làm, hai việc xong.

## Lỗi tìm thấy khi đối chiếu

⚠ **Đăng xuất chỉ xoá vé ở trình duyệt.** `apps/web/src/layout/UserMenu.tsx` gọi `logout()` của `lib/auth.tsx`, chỉ `tokenStore.clear()`; máy chủ không có route `/api/v1/auth/logout`. Vé đã bị chép ra ngoài (máy dùng chung, tiện ích trình duyệt, nhật ký) vẫn dùng được tới khi hết hạn. Lõi thu hồi phiên ở máy chủ (`core.auth.logout`; sau đăng xuất, vé cũ ⇒ 401 — test `packages/web-shell/test/dang-nhap.test.mjs` của open-silk). Chuyển sang lõi là sửa lỗi này; nếu chuyển còn lâu, đội open-ketoan cân nhắc vá riêng trước.

## Bảng chuyển (tệp open-ketoan → thành phần lõi)

| Tệp open-ketoan (`main`) | Thành phần lõi | Phía lõi | Phía open-ketoan |
|---|---|---|---|
| `apps/web/src/features/auth/LoginPage.tsx` | `SignInScreen` | ✅ #485; ☐ nhớ mã đơn vị lần trước, ☐ chỗ cho nút "Đăng nhập bằng tài khoản trang quản trị", ☐ chỗ cho huy hiệu phiên bản (`PhienBanLoi`) | ☐ xoá tệp, dùng `SignInScreen` + truyền nút SSO |
| `apps/web/src/features/access/ChangePasswordModal.tsx` | sheet đổi mật khẩu tự phục vụ (+ "Đăng xuất các thiết bị khác" = `core.auth.logout {all}`) | ☐ (u9 ④ bắt đổi mật khẩu tạm đã có ở #485) | ☐ xoá tệp |
| `apps/web/src/layout/UserMenu.tsx` — mục Đổi mật khẩu, Đăng xuất | menu tài khoản + `SignOutButton` | ✅ `SignOutButton` #485; ☐ menu tài khoản | ☐ giữ phần riêng (màu giao diện, khay lỗi), thay hai mục bằng thành phần lõi |
| `apps/web/src/features/access/UsersPage.tsx` | màn Người dùng u2 · sheet mời / tạo u3 · chi tiết u4 | ☐ (lane I làm từ chính tệp này) | ☐ xoá tệp; nút "Phân quyền" (HT12, chi nhánh / kho) gắn vào chi tiết người dùng |
| `apps/web/src/lib/auth.tsx` | — | — | giữ: kho vé, vé SSO `#sso=`, quyền theo chi nhánh; bỏ `login`/`logout` tự viết, gọi lõi |
| `apps/api/src/modules/auth/auth.routes.ts` (`/login`, `/me`) | `core.auth.login`, `core.auth.me` | ✅ có | ☐ gỡ route riêng, gắn `AUTH_ACTIONS` của lõi (**trùng đường dẫn** `/api/v1/auth/login`, `/api/v1/auth/me` ⇒ không chạy song song được) |
| `apps/api/src/modules/access/access.routes.ts` (`/change-password`, `/logout-others`) | `core.auth.change-password`, `core.auth.logout {all}` | ✅ có | ☐ gỡ route riêng |
| `apps/api/src/modules/auth/wp-sso.ts` | — | — | giữ (đăng nhập qua trang quản trị là của app); vé SSO trả về phải là phiên của lõi |

## Điều kiện trước khi chuyển

1. ☐ Bản lõi có #485 và các màn ☐ ở trên (sau `0.8.0-beta.11`; #485 vào `main` open-silk sau beta.11).
2. ☐ S045-19 (lên lõi beta.11) xong, rồi lên tiếp bản ở điểm 1.
3. ☐ Kiểm bảng `users` của open-ketoan khớp chuẩn người dùng của lõi (`password_set_at`, `must_change_password`, khoá tạm, phiên) — **chưa kiểm**; lệch thì cần migration của open-ketoan.
4. ☐ `apps/web` thêm `@bizcity/web-shell` (peer React 18.3.1 — open-ketoan đang dùng 18.3.1) và chọn cách khớp token màu `bz-*` với giao diện `giaoDien`.

## Nghiệm thu sau khi chuyển

- Sau Đăng xuất, gửi lại vé cũ ⇒ 401.
- Sai mật khẩu và email không có ⇒ cùng một câu.
- Mật khẩu tạm ⇒ phải đổi trước khi làm việc khác.
- Không còn `LoginPage.tsx`, `ChangePasswordModal.tsx`, `UsersPage.tsx` và route `/login`, `/me`, `/change-password`, `/logout-others` riêng.
